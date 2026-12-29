import { BRAND } from '../config/brand';
import { getIdToken } from '../lib/firebase';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  auth?: boolean;
  idempotencyKey?: string;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET');
  const headers = new Headers();

  if (opts.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  if (opts.auth !== false) {
    const token = await getIdToken();
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
  }
  if (opts.idempotencyKey) {
    headers.set('idempotency-key', opts.idempotencyKey);
  } else if (method === 'POST' && opts.body !== undefined) {
    // Callers requiring strict retry idempotency pass their own key; default UUID prevents accidental empty header.
    headers.set('idempotency-key', newIdempotencyKey());
  }

  let res: Response;
  try {
    res = await fetch(`${BRAND.apiBaseUrl}${path}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach server. Check your internet connection.');
  }

  const requestId = res.headers.get('x-request-id') ?? undefined;
  type Envelope = {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string; details?: unknown };
    meta?: { requestId?: string };
  };
  let json: Envelope | null = null;
  try {
    json = (await res.json()) as Envelope;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', 'Unexpected server response.', undefined, requestId);
  }

  if (!res.ok || !json?.ok) {
    throw new ApiError(
      res.status,
      json?.error?.code ?? 'REQUEST_FAILED',
      json?.error?.message ?? 'Something went wrong. Please try again.',
      json?.error?.details,
      json?.meta?.requestId ?? requestId
    );
  }

  return json.data as T;
}

export async function downloadCsv(type: 'orders' | 'payments' | 'jars'): Promise<void> {
  const token = await getIdToken();
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  const res = await fetch(`${BRAND.apiBaseUrl}/admin/exports/ledger.csv?type=${type}`, { headers });
  if (!res.ok) {
    throw new ApiError(res.status, 'EXPORT_FAILED', 'Unable to export CSV right now.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `organise-water-${type}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Shared API Types
// ---------------------------------------------------------------------------
export type UserRole = 'CUSTOMER' | 'DELIVERY_STAFF' | 'SUPPLIER_ADMIN' | 'SUPER_ADMIN';

export interface JarSummary {
  totalWithCustomer: number;
  activeFull: number;
  emptyAwaiting: number;
}

export interface CatalogResponse {
  supplier: {
    id: string;
    slug: string;
    name: string;
    city: string;
    state: string;
    phone: string;
    fssaiLicense: string | null;
    pricePerCanPaise: number;
    jarDepositPaise: number;
  };
  serviceAreas: Array<{ id: string; locality: string; pincode: string }>;
  deliverySlots: Array<{ id: string; code: string; label: string; timeRange: string; sortOrder: number }>;
  products: Array<{
    id: string;
    sku: string;
    name: string;
    volumeLitres: number;
    unitPricePaise: number;
    depositPaise: number;
    isReturnableJar: boolean;
  }>;
}

export interface MeResponse {
  user: {
    id: string;
    email: string;
    role: UserRole;
    name: string;
    phone: string | null;
    supplierId: string;
    emailVerified: boolean;
  };
  supplier: CatalogResponse['supplier'] | null;
  customer: {
    id: string;
    name: string;
    mobile: string;
    email: string | null;
    address: string;
    serviceAreaId: string | null;
    locality: string;
    landmark: string | null;
    depositBalancePaise: number;
    status: string;
    jarSummary: JarSummary;
  } | null;
  staff: {
    id: string;
    name: string;
    mobile: string;
    vehicleNumber: string | null;
    status: string;
    custodyCount: number;
  } | null;
}

export const api = {
  getHealth: () => request<{ status: string; db: string; serverTime: string }>('/health', { auth: false }),
  getCatalog: (supplierId: string) =>
    request<CatalogResponse>(`/public/suppliers/${encodeURIComponent(supplierId)}/catalog`, { auth: false }),

  register: (body: { name: string; mobile: string; address: string; serviceAreaId: string; landmark?: string }) =>
    request<{ user: MeResponse['user']; customer: MeResponse['customer']; staff?: MeResponse['staff'] }>('/auth/register', {
      method: 'POST',
      body,
    }),

  claimStaff: (staffId?: string) =>
    request<{ user: MeResponse['user']; customer: null; staff: MeResponse['staff'] }>('/auth/claim-staff', {
      method: 'POST',
      body: staffId ? { staffId } : {},
    }),
  getMe: () => request<MeResponse>('/me'),
  patchMe: (body: { name?: string; phone?: string; address?: string; serviceAreaId?: string; landmark?: string }) =>
    request<{ user: Record<string, unknown>; customer: Record<string, unknown> | null }>('/me', {
      method: 'PATCH',
      body,
    }),
  getSupplier: () =>
    request<{
      supplier: CatalogResponse['supplier'] & { address: string; status: string };
      settings: {
        timezone: string;
        currency: string;
        maxOrderQty: number;
        materializationHorizonDays: number;
        lastMaterializedDate: string | null;
        upiVpa?: string | null;
        upiPayeeName?: string | null;
      };
      serviceAreas: Array<{ id: string; locality: string; pincode: string; status: string }>;
      deliverySlots: Array<{ id: string; code: string; label: string; timeRange: string; sortOrder: number; status: string }>;
      products: CatalogResponse['products'];
    }>('/supplier'),

  // Orders
  listOrders: (qs = '') => request<{ items: Array<Record<string, unknown>>; nextCursor: string | null }>(`/orders${qs}`),
  getOrder: (id: string) =>
    request<{
      order: Record<string, unknown>;
      items: Array<Record<string, unknown>>;
      assignedJars: Array<{ id: string; label_code: string; status: string }>;
      deliveredJars: Array<{ id: string; label_code: string; status: string; created_at: string }>;
      collectedJars: Array<{ id: string; label_code: string; status: string; created_at: string }>;
      paymentSummary?: Record<string, unknown> | null;
    }>(`/orders/${encodeURIComponent(id)}`),
  createOrder: (
    body: {
      customerId?: string;
      quantity: number;
      deliveryDate: string;
      slotId: string;
      expectedEmptyJars?: number;
      instructions?: string;
    },
    idempotencyKey?: string
  ) =>
    request<{ order: Record<string, unknown>; payment: Record<string, unknown> }>('/orders', {
      method: 'POST',
      body,
      idempotencyKey: idempotencyKey ?? newIdempotencyKey(),
    }),
  transitionOrder: (id: string, toStatus: string, reason?: string) =>
    request<{ order: Record<string, unknown> }>(`/orders/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      body: { toStatus, ...(reason ? { reason } : {}) },
    }),

  // Subscriptions
  listSubscriptions: (qs = '') =>
    request<{ items: Array<Record<string, unknown>> }>(`/subscriptions${qs}`),
  createSubscription: (body: {
    customerId?: string;
    cansPerDelivery: number;
    deliveryDays: string[];
    slotId: string;
    startDate: string;
  }) =>
    request<{ subscription: Record<string, unknown>; generatedCount: number }>('/subscriptions', {
      method: 'POST',
      body,
      idempotencyKey: newIdempotencyKey(),
    }),
  patchSubscription: (id: string, body: { cansPerDelivery?: number; deliveryDays?: string[]; slotId?: string }) =>
    request<{ subscription: Record<string, unknown>; regeneratedCount: number }>(`/subscriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    }),
  setSubscriptionStatus: (id: string, status: 'Active' | 'Paused' | 'Cancelled') =>
    request<{ subscription: Record<string, unknown> }>(`/subscriptions/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: { status },
    }),
  listScheduled: (qs = '') =>
    request<{ items: Array<Record<string, unknown>> }>(`/scheduled-deliveries${qs}`),
  skipScheduled: (id: string) =>
    request<{ scheduledDelivery: Record<string, unknown> }>(`/scheduled-deliveries/${encodeURIComponent(id)}/skip`, {
      method: 'POST',
      body: {},
    }),

  // Payments & Deposits
  listPayments: (qs = '') =>
    request<{
      items: Array<Record<string, unknown>>;
      totals: { duePaise: number; paidPaise: number; outstandingPaise: number; creditPaise: number };
      nextCursor: string | null;
    }>(`/payments${qs}`),
  getPayment: (id: string) =>
    request<{ payment: Record<string, unknown>; entries: Array<Record<string, unknown>> }>(`/payments/${encodeURIComponent(id)}`),
  submitUpi: (paymentId: string, body: { amountPaise: number; upiUtrRef: string; note?: string }) =>
    request<{ entry: Record<string, unknown> }>(`/customer/payments/${encodeURIComponent(paymentId)}/submit-upi`, {
      method: 'POST',
      body,
      idempotencyKey: newIdempotencyKey(),
    }),
  getDepositLedger: (qs = '') =>
    request<{ depositBalancePaise: number; entries: Array<Record<string, unknown>>; nextCursor: string | null }>(`/deposits/ledger${qs}`),

  // Jars & Notifications
  listJars: (qs = '') =>
    request<{
      items: Array<Record<string, unknown>>;
      statusCounts?: Record<string, number>;
      jarSummary?: JarSummary;
      nextCursor: string | null;
    }>(`/jars${qs}`),
  getJar: (id: string) =>
    request<{ jar: Record<string, unknown>; movements: Array<Record<string, unknown>> }>(`/jars/${encodeURIComponent(id)}`),
  requestPickup: (jarId: string, note?: string) =>
    request<{ jar: Record<string, unknown> }>(`/customer/jars/${encodeURIComponent(jarId)}/request-pickup`, {
      method: 'POST',
      body: note ? { note } : {},
    }),
  listNotifications: (qs = '') =>
    request<{ items: Array<Record<string, unknown>>; unreadCount: number }>(`/notifications${qs}`),
  markNotificationRead: (id: string) =>
    request<{ notification: Record<string, unknown> }>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  // Delivery Staff
  getMyCustody: () =>
    request<{ jarsInCustody: Array<Record<string, unknown>>; recentMovements: Array<Record<string, unknown>> }>('/staff/me/custody'),
  staffStartOrder: (id: string) =>
    request<{ order: Record<string, unknown> }>(`/staff/orders/${encodeURIComponent(id)}/start`, { method: 'POST', body: {} }),
  staffCompleteOrder: (id: string) =>
    request<{ order: Record<string, unknown> }>(`/staff/orders/${encodeURIComponent(id)}/complete`, { method: 'POST', body: {} }),
  staffReportIssue: (id: string, body: { reason: string; markFailed?: boolean }) =>
    request<{ order: Record<string, unknown> }>(`/staff/orders/${encodeURIComponent(id)}/report-issue`, { method: 'POST', body }),
  staffReportCollection: (
    id: string,
    body: { method: 'Cash' | 'UPI'; amountPaise: number; upiUtrRef?: string; note?: string }
  ) =>
    request<{ report: Record<string, unknown>; orderCode: string }>(
      `/staff/orders/${encodeURIComponent(id)}/report-collection`,
      { method: 'POST', body, idempotencyKey: newIdempotencyKey() }
    ),
  scanDeliver: (body: { orderId: string; code: string; source?: 'ONLINE' | 'MANUAL_ENTRY' }, idempotencyKey?: string) =>
    request<{ valid: boolean; result: string; message: string; jar?: { id: string; labelCode: string; status: string }; orderProgress?: { scanned: number; required: number } }>(
      '/staff/scans/deliver',
      { method: 'POST', body, idempotencyKey: idempotencyKey ?? newIdempotencyKey() }
    ),
  scanCollect: (body: { orderId: string; code: string; source?: 'ONLINE' | 'MANUAL_ENTRY' }, idempotencyKey?: string) =>
    request<{ valid: boolean; result: string; message: string; jar?: { id: string; labelCode: string; status: string }; collectedCount?: number }>(
      '/staff/scans/collect',
      { method: 'POST', body, idempotencyKey: idempotencyKey ?? newIdempotencyKey() }
    ),
  syncScans: (
    items: Array<{ idempotencyKey: string; mode: 'DELIVER' | 'COLLECT'; orderId: string; code: string; source?: 'OFFLINE_SYNC' | 'MANUAL_ENTRY'; clientScannedAt: string }>
  ) =>
    request<{ results: Array<{ idempotencyKey: string; status: 'SYNCED' | 'DUPLICATE' | 'CONFLICT' | 'FAILED'; code: string; message: string }> }>(
      '/scans/sync',
      { method: 'POST', body: { items } }
    ),

  // Supplier Admin
  adminOverview: (weekStart?: string) =>
    request<{
      todayDateIST: string;
      weekStart: string;
      kpis: {
        totalOrdersToday: number;
        pendingToday: number;
        outForDeliveryToday: number;
        deliveredToday: number;
        cansDeliveredToday: number;
        pendingVerifications: number;
        unreadNotifications: number;
        depositMismatchCount: number;
      };
      weeklyOrderVolume: Array<{ date: string; day: string; orders: number; cans: number }>;
      todaySlotCounts: Array<{ slot_id: string; label: string; orders_count: number }>;
      subscriptionDist: Array<{ status: string; count: number }>;
      paymentCollection: { duePaise: number; paidPaise: number; outstandingPaise: number; creditPaise: number };
      jarStatusCounts: Record<string, number>;
    }>(`/admin/dashboard/overview${weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : ''}`),
  adminMaterialize: (targetDate?: string) =>
    request<{ targetDate: string; ordersCreated: number; scheduledExtended: number; skippedAlreadyCreated: number; remainingDue: number }>(
      '/admin/subscriptions/materialize',
      { method: 'POST', body: { ...(targetDate ? { targetDate } : {}), extendHorizon: true }, idempotencyKey: newIdempotencyKey() }
    ),
  adminPatchSupplier: (body: Record<string, unknown>) =>
    request<{ supplier: Record<string, unknown>; settings: Record<string, unknown> }>('/admin/supplier', { method: 'PATCH', body }),
  adminCreateArea: (body: { locality: string; pincode: string }) =>
    request<{ serviceArea: Record<string, unknown> }>('/admin/service-areas', { method: 'POST', body }),
  adminPatchArea: (id: string, body: { status?: 'Active' | 'Inactive'; locality?: string; pincode?: string }) =>
    request<{ serviceArea: Record<string, unknown> }>(`/admin/service-areas/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  adminCreateSlot: (body: { code: string; label: string; timeRange: string; sortOrder?: number }) =>
    request<{ slot: Record<string, unknown> }>('/admin/delivery-slots', { method: 'POST', body }),
  adminPatchSlot: (id: string, body: { label?: string; timeRange?: string; sortOrder?: number; status?: 'Active' | 'Inactive' }) =>
    request<{ slot: Record<string, unknown> }>(`/admin/delivery-slots/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  adminListCustomers: (qs = '') =>
    request<{ items: Array<Record<string, unknown>>; nextCursor: string | null }>(`/admin/customers${qs}`),
  adminCreateCustomer: (body: { name: string; mobile: string; email?: string; address: string; serviceAreaId: string; landmark?: string }) =>
    request<{ customer: Record<string, unknown> }>('/admin/customers', { method: 'POST', body }),
  adminGetCustomer: (id: string) =>
    request<{
      customer: Record<string, unknown>;
      jarSummary: JarSummary;
      jars: Array<Record<string, unknown>>;
      orders: Array<Record<string, unknown>>;
      payments: Array<Record<string, unknown>>;
      subscriptions: Array<Record<string, unknown>>;
      depositLedger: Array<Record<string, unknown>>;
    }>(`/admin/customers/${encodeURIComponent(id)}`),
  adminAddDeposit: (
    customerId: string,
    body: { entryType: string; amountPaise: number; method: string; jarId?: string; reference?: string; note?: string; signedNegative?: boolean }
  ) =>
    request<{ entry: Record<string, unknown>; depositBalancePaise: number }>(
      `/admin/customers/${encodeURIComponent(customerId)}/deposits`,
      { method: 'POST', body, idempotencyKey: newIdempotencyKey() }
    ),
  adminListStaff: () => request<{ items: Array<Record<string, unknown>> }>('/admin/staff'),
  adminCreateStaff: (body: { name: string; mobile: string; email: string; vehicleNumber?: string; serviceAreaIds: string[] }) =>
    request<{ staff: Record<string, unknown> }>('/admin/staff', { method: 'POST', body }),
  adminPatchStaff: (id: string, body: { name?: string; mobile?: string; vehicleNumber?: string; status?: 'Active' | 'On Leave' | 'Inactive'; serviceAreaIds?: string[] }) =>
    request<{ staff: Record<string, unknown> }>(`/admin/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  adminAssignOrder: (id: string, body: { staffId: string; jarIds?: string[]; startNow?: boolean }) =>
    request<{ order: Record<string, unknown>; assignedJars: Array<Record<string, unknown>> }>(
      `/admin/orders/${encodeURIComponent(id)}/assign`,
      { method: 'POST', body, idempotencyKey: newIdempotencyKey() }
    ),
  adminCompleteException: (id: string, reason: string) =>
    request<{ order: Record<string, unknown> }>(`/admin/orders/${encodeURIComponent(id)}/complete-exception`, {
      method: 'POST',
      body: { reason },
    }),
  adminAddPaymentEntry: (
    paymentId: string,
    body: { entryType: 'PAYMENT' | 'REFUND' | 'CREDIT_ADJUSTMENT'; amountPaise: number; method: string; note?: string; upiUtrRef?: string }
  ) =>
    request<{ entry: Record<string, unknown>; payment: Record<string, unknown> }>(
      `/admin/payments/${encodeURIComponent(paymentId)}/entries`,
      { method: 'POST', body, idempotencyKey: newIdempotencyKey() }
    ),
  adminVerifyEntry: (entryId: string, decision: 'Verified' | 'Rejected', rejectionReason?: string) =>
    request<{ entry: Record<string, unknown>; payment: Record<string, unknown> }>(
      `/admin/payment-entries/${encodeURIComponent(entryId)}/verify`,
      { method: 'POST', body: { decision, ...(rejectionReason ? { rejectionReason } : {}) } }
    ),
  adminCreateJars: (count: number, notes?: string) =>
    request<{ jars: Array<{ id: string; labelCode: string; qrTokenOnce: string; status: string }> }>('/admin/jars', {
      method: 'POST',
      body: { count, ...(notes ? { notes } : {}) },
      idempotencyKey: newIdempotencyKey(),
    }),
  adminRotateJarToken: (id: string, reason: string) =>
    request<{ jar: { id: string; labelCode: string; qrTokenVersion: number; qrTokenOnce: string } }>(
      `/admin/jars/${encodeURIComponent(id)}/rotate-token`,
      { method: 'POST', body: { reason } }
    ),
  adminTransitionJar: (id: string, toStatus: string, notes?: string) =>
    request<{ jar: Record<string, unknown>; movement: Record<string, unknown> }>(
      `/admin/jars/${encodeURIComponent(id)}/transition`,
      { method: 'POST', body: { toStatus, ...(notes ? { notes } : {}) } }
    ),
  adminScanLogs: (qs = '') => request<{ items: Array<Record<string, unknown>> }>(`/admin/qr-scan-logs${qs}`),
  adminAuditLogs: (qs = '') => request<{ items: Array<Record<string, unknown>> }>(`/admin/audit-logs${qs}`),
};
