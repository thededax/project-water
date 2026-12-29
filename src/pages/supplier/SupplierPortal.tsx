import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  Copy,
  CreditCard,
  Download,
  LogOut,
  MessageCircle,
  Package,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { Modal } from '../../components/Modal';
import { OfflineBanner } from '../../components/OfflineBanner';
import { QrCodeDisplay } from '../../components/QrCodeDisplay';
import { StatusBadge } from '../../components/StatusBadge';
import { BRAND, buildWhatsAppLink, formatPaiseINR } from '../../config/brand';
import { useAuth } from '../../hooks/useAuth';
import { api, downloadCsv } from '../../services/api';

type AdminTab = 'overview' | 'orders' | 'customers' | 'jars' | 'payments' | 'staff' | 'settings' | 'audit';

export default function SupplierPortal() {
  const { profile, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.adminOverview>> | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [jars, setJars] = useState<Array<Record<string, unknown>>>([]);
  const [freshTokens, setFreshTokens] = useState<Array<{ id: string; labelCode: string; qrTokenOnce: string }>>([]);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, unknown>>>([]);
  const [scanLogs, setScanLogs] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [supplierMeta, setSupplierMeta] = useState<Awaited<ReturnType<typeof api.getSupplier>> | null>(null);

  // Payment detail verify modal
  const [payDetail, setPayDetail] = useState<{ payment: Record<string, unknown>; entries: Array<Record<string, unknown>> } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Assign order modal
  const [assignTarget, setAssignTarget] = useState<Record<string, unknown> | null>(null);
  const [assignStaffId, setAssignStaffId] = useState('');
  const [assignJarIds, setAssignJarIds] = useState<string[]>([]);

  // Batch jar create
  const [jarCount, setJarCount] = useState(2);

  // Add walk-in customer
  const [custOpen, setCustOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cAddr, setCAddr] = useState('');
  const [cArea, setCArea] = useState('');

  // Add delivery staff + personal invite link
  const [staffOpen, setStaffOpen] = useState(false);
  const [stName, setStName] = useState('');
  const [stMobile, setStMobile] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stVehicle, setStVehicle] = useState('');
  const [stAreas, setStAreas] = useState<string[]>([]);
  const [staffBusy, setStaffBusy] = useState(false);

  const staffLoginUrl = (staffId: string) =>
    `${window.location.origin}/login/delivery/${encodeURIComponent(staffId)}`;

  // Settings
  const [sPrice, setSPrice] = useState('');
  const [sDeposit, setSDeposit] = useState('');
  const [sUpi, setSUpi] = useState('');
  const [newAreaLoc, setNewAreaLoc] = useState('');
  const [newAreaPin, setNewAreaPin] = useState('');
  const [newSlotCode, setNewSlotCode] = useState('');
  const [newSlotLabel, setNewSlotLabel] = useState('');
  const [newSlotRange, setNewSlotRange] = useState('');

  // Order detail & exception modal
  const [orderDetail, setOrderDetail] = useState<Awaited<ReturnType<typeof api.getOrder>> | null>(null);
  const [exceptionOrder, setExceptionOrder] = useState<Record<string, unknown> | null>(null);
  const [exceptionReason, setExceptionReason] = useState('');

  // Customer detail & deposit modal
  const [custDetail, setCustDetail] = useState<Awaited<ReturnType<typeof api.adminGetCustomer>> | null>(null);
  const [depType, setDepType] = useState<'DEPOSIT_COLLECTED' | 'DEPOSIT_REFUNDED' | 'DAMAGE_DEDUCTION' | 'DEPOSIT_ADJUSTMENT'>('DEPOSIT_COLLECTED');
  const [depRupees, setDepRupees] = useState('150');
  const [depMethod, setDepMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Adjustment'>('Cash');
  const [depNote, setDepNote] = useState('');

  // Payment manual entry form inside payDetail modal
  const [payEntryType, setPayEntryType] = useState<'PAYMENT' | 'REFUND' | 'CREDIT_ADJUSTMENT'>('PAYMENT');
  const [payEntryMethod, setPayEntryMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Adjustment'>('Cash');
  const [payEntryRupees, setPayEntryRupees] = useState('');
  const [payEntryUtr, setPayEntryUtr] = useState('');
  const [payEntryNote, setPayEntryNote] = useState('');

  // Jar lifecycle transition modal
  const [jarActionTarget, setJarActionTarget] = useState<Record<string, unknown> | null>(null);
  const [jarNextStatus, setJarNextStatus] = useState('');
  const [jarActionNotes, setJarActionNotes] = useState('');

  // Edit staff modal
  const [editStaffTarget, setEditStaffTarget] = useState<Record<string, unknown> | null>(null);
  const [editStName, setEditStName] = useState('');
  const [editStMobile, setEditStMobile] = useState('');
  const [editStVehicle, setEditStVehicle] = useState('');
  const [editStStatus, setEditStStatus] = useState<'Active' | 'On Leave' | 'Inactive'>('Active');
  const [editStAreas, setEditStAreas] = useState<string[]>([]);

  const showError = useCallback((msg: string) => {
    setNotice(null);
    setError(msg);
  }, []);

  const flash = useCallback((msg: string) => {
    setError(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ord, cu, jr, py, st, sl, au, nt, sup] = await Promise.all([
        api.adminOverview(),
        api.listOrders('?limit=50'),
        api.adminListCustomers('?limit=50'),
        api.listJars('?limit=100'),
        api.listPayments('?limit=50'),
        api.adminListStaff(),
        api.adminScanLogs('?limit=30'),
        api.adminAuditLogs('?limit=30'),
        api.listNotifications('?limit=20'),
        api.getSupplier(),
      ]);
      setOverview(ov);
      setOrders(ord.items);
      setCustomers(cu.items);
      setJars(jr.items);
      setPayments(py.items);
      setStaff(st.items);
      setScanLogs(sl.items);
      setAuditLogs(au.items);
      setNotifications(nt.items);
      setSupplierMeta(sup);
      setSPrice(String(sup.supplier.pricePerCanPaise / 100));
      setSDeposit(String(sup.supplier.jarDepositPaise / 100));
      setSUpi(sup.settings.upiVpa ?? '');
      if (sup.serviceAreas[0]) {
        const defaultArea = sup.serviceAreas[0].id;
        setCArea((prev) => prev || defaultArea);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to load supplier console.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'jars', label: 'Jars & QR', icon: QrCode },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'staff', label: 'Staff', icon: Truck },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'audit', label: 'Audit & Logs', icon: Shield },
  ];

  const availableJars = jars.filter((j) => j.status === 'AVAILABLE_AT_PLANT' || j.status === 'RESERVED_FOR_DELIVERY');
  const maxWeekCans = Math.max(1, ...(overview?.weeklyOrderVolume.map((w) => w.cans) ?? [1]));

  return (
    <div className="min-h-screen bg-porcelain text-ink md:flex">
      <aside className="no-print border-b border-border-hair bg-surface md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between border-b border-border-hair px-4 py-3.5">
          <BrandMark withWordmark size={28} subtitle="Supplier Console" />
        </div>
        <nav aria-label="Supplier admin navigation" className="flex overflow-x-auto p-2 md:flex-col md:gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`tap-target flex shrink-0 items-center gap-2 rounded-md px-3 text-sm font-semibold ${
                  active ? 'bg-petrol-light text-petrol' : 'text-ink-muted hover:bg-porcelain hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="hidden border-t border-border-hair p-3 md:block">
          <div className="truncate text-xs font-semibold text-ink">{profile?.user.name}</div>
          <button
            type="button"
            onClick={() => void logout()}
            className="tap-target mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-border-hair px-3 text-xs font-semibold text-ink hover:bg-porcelain"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>

      <div className="flex-1">
        <OfflineBanner />
        <header className="no-print flex items-center justify-between border-b border-border-hair bg-surface px-4 py-3 sm:px-6">
          <h1 className="text-base font-extrabold text-ink">{supplierMeta?.supplier.name ?? BRAND.displayName}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh data"
              className="tap-target inline-flex items-center rounded-md border border-border-hair px-2.5 text-ink hover:bg-porcelain"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="tap-target inline-flex items-center rounded-md border border-border-hair px-3 text-xs font-semibold text-ink md:hidden"
            >
              Log out
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
          {notice && (
            <div role="status" aria-live="polite" className="no-print rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" aria-live="assertive" className="no-print rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-900">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-lg border border-border-hair bg-surface p-8 text-center text-sm text-ink-muted">
              Loading live SQL data…
            </div>
          ) : (
            <>
              {tab === 'overview' && overview && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Plant Overview ({overview.todayDateIST})</h2>
                      <p className="text-xs text-ink-muted">All metrics queried live from Cloudflare D1.</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.adminMaterialize();
                          flash(`Generated ${res.ordersCreated} order(s) from subscriptions (${res.skippedAlreadyCreated} already created).`);
                          await loadAll();
                        } catch (err) {
                          showError(err instanceof Error ? err.message : 'Materialization failed.');
                        }
                      }}
                      className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-xs font-semibold text-white hover:bg-petrol-dark"
                    >
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                      Generate Today&apos;s Orders
                    </button>
                  </div>

                  {overview.kpis.depositMismatchCount > 0 && (
                    <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">
                      Integrity alert: {overview.kpis.depositMismatchCount} customer deposit balance mismatch(es) detected.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Orders Today</div>
                      <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">{overview.kpis.totalOrdersToday}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Cans Delivered Today</div>
                      <div className="mt-1 text-2xl font-extrabold text-petrol tabular-nums">{overview.kpis.cansDeliveredToday}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Pending Verifications</div>
                      <div className="mt-1 text-2xl font-extrabold text-amber-text tabular-nums">{overview.kpis.pendingVerifications}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Outstanding Dues</div>
                      <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                        {formatPaiseINR(overview.paymentCollection.outstandingPaise)}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="rounded-lg border border-border-hair bg-surface p-5 lg:col-span-2">
                      <h3 className="text-sm font-bold text-ink">Weekly Jar Volume (Live IST Week)</h3>
                      <div className="mt-4 grid grid-cols-7 items-end gap-2" style={{ height: '160px' }}>
                        {overview.weeklyOrderVolume.map((d) => {
                          const pct = Math.max(4, Math.round((d.cans / maxWeekCans) * 100));
                          return (
                            <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1">
                              <span className="text-[11px] font-bold text-ink tabular-nums">{d.cans}</span>
                              <div className="w-full max-w-[36px] rounded-t bg-petrol" style={{ height: `${pct}%` }} title={`${d.date}: ${d.orders} orders, ${d.cans} jars`} />
                              <span className="text-[11px] font-medium text-ink-muted">{d.day}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-hair bg-surface p-5">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                        <Bell className="h-4 w-4 text-petrol" aria-hidden="true" />
                        Inbox ({overview.kpis.unreadNotifications} unread)
                      </h3>
                      {notifications.length === 0 ? (
                        <p className="mt-3 text-xs text-ink-muted">No notifications yet.</p>
                      ) : (
                        <ul className="mt-3 space-y-2 text-xs">
                          {notifications.slice(0, 5).map((n) => (
                            <li key={String(n.id)} className="flex items-start justify-between gap-2 rounded border border-border-hair bg-porcelain p-2.5">
                              <div>
                                <div className="font-semibold text-ink">{String(n.title)}</div>
                                <div className="mt-0.5 text-ink-muted">{String(n.message)}</div>
                              </div>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  aria-label={`Mark notification read: ${String(n.title)}`}
                                  onClick={async () => {
                                    try {
                                      await api.markNotificationRead(String(n.id));
                                      await loadAll();
                                    } catch (err) {
                                      showError(err instanceof Error ? err.message : 'Could not mark notification read.');
                                    }
                                  }}
                                  className="shrink-0 rounded border border-border-input bg-surface px-2 py-1 text-[11px] font-semibold text-petrol hover:bg-petrol-light"
                                >
                                  Mark read
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'orders' && (
                <div className="space-y-3">
                  <h2 className="text-lg font-extrabold text-ink">Orders ({orders.length})</h2>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[700px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Order</th>
                          <th className="px-3 py-2.5">Customer</th>
                          <th className="px-3 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Qty</th>
                          <th className="px-3 py-2.5">Amount</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {orders.map((o) => (
                          <tr key={String(o.id)}>
                            <td className="px-3 py-2.5 font-mono font-bold tabular-nums">{String(o.orderCode)}</td>
                            <td className="px-3 py-2.5">{String(o.customerName)}<div className="text-[11px] text-ink-muted">{String(o.customerLocality)}</div></td>
                            <td className="px-3 py-2.5 tabular-nums">{String(o.deliveryDate)}</td>
                            <td className="px-3 py-2.5 tabular-nums">{Number(o.assignedJarCount ?? 0)}/{Number(o.quantity)}</td>
                            <td className="px-3 py-2.5 font-semibold tabular-nums">{formatPaiseINR(Number(o.totalAmountPaise ?? 0))}</td>
                            <td className="px-3 py-2.5"><StatusBadge status={String(o.status)} /></td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`View details for order ${String(o.orderCode)}`}
                                  onClick={async () => {
                                    try {
                                      const det = await api.getOrder(String(o.id));
                                      setOrderDetail(det);
                                    } catch (err) {
                                      showError(err instanceof Error ? err.message : 'Unable to load order.');
                                    }
                                  }}
                                  className="rounded border border-border-input bg-porcelain px-2 py-1 text-[11px] font-semibold text-ink hover:bg-surface"
                                >
                                  Details
                                </button>
                                {o.status === 'Pending' && (
                                  <button
                                    type="button"
                                    aria-label={`Accept order ${String(o.orderCode)}`}
                                    onClick={async () => {
                                      try {
                                        await api.transitionOrder(String(o.id), 'Accepted');
                                        flash(`Order ${String(o.orderCode)} accepted.`);
                                        await loadAll();
                                      } catch (err) {
                                        showError(err instanceof Error ? err.message : 'Unable to accept order.');
                                      }
                                    }}
                                    className="rounded border border-emerald-700 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900"
                                  >
                                    Accept
                                  </button>
                                )}
                                {o.status !== 'Delivered' && o.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    aria-label={`Assign order ${String(o.orderCode)}`}
                                    onClick={() => {
                                      setModalError(null);
                                      setAssignTarget(o);
                                      setAssignStaffId(String(o.assignedStaffId ?? staff[0]?.id ?? ''));
                                      setAssignJarIds([]);
                                    }}
                                    className="rounded border border-petrol bg-petrol-light px-2.5 py-1 text-[11px] font-semibold text-petrol"
                                  >
                                    Assign
                                  </button>
                                )}
                                {o.status === 'Failed' && (
                                  <button
                                    type="button"
                                    aria-label={`Complete exception for order ${String(o.orderCode)}`}
                                    onClick={() => {
                                      setModalError(null);
                                      setExceptionReason('');
                                      setExceptionOrder(o);
                                    }}
                                    className="rounded border border-amber-600 bg-amber-soft px-2 py-1 text-[11px] font-semibold text-amber-text"
                                  >
                                    Resolve
                                  </button>
                                )}
                                {(o.status === 'Pending' || o.status === 'Accepted' || o.status === 'Preparing' || o.status === 'Failed') && (
                                  <button
                                    type="button"
                                    aria-label={`Cancel order ${String(o.orderCode)}`}
                                    onClick={async () => {
                                      try {
                                        await api.transitionOrder(String(o.id), 'Cancelled', 'Cancelled by supplier');
                                        flash(`Order ${String(o.orderCode)} cancelled.`);
                                        await loadAll();
                                      } catch (err) {
                                        showError(err instanceof Error ? err.message : 'Unable to cancel order.');
                                      }
                                    }}
                                    className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'customers' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-extrabold text-ink">Customers ({customers.length})</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setCustOpen(true);
                      }}
                      className="tap-target rounded-md bg-petrol px-3.5 text-xs font-semibold text-white"
                    >
                      + Add Walk-In
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Name</th>
                          <th className="px-3 py-2.5">Mobile</th>
                          <th className="px-3 py-2.5">Locality</th>
                          <th className="px-3 py-2.5">Jars Held</th>
                          <th className="px-3 py-2.5">Deposit</th>
                          <th className="px-3 py-2.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {customers.map((c) => {
                          const js = c.jarSummary as { totalWithCustomer?: number } | undefined;
                          return (
                            <tr key={String(c.id)}>
                              <td className="px-3 py-2.5 font-semibold">{String(c.name)}</td>
                              <td className="px-3 py-2.5 font-mono tabular-nums">{String(c.mobile)}</td>
                              <td className="px-3 py-2.5">{String(c.locality)}</td>
                              <td className="px-3 py-2.5 tabular-nums">{Number(js?.totalWithCustomer ?? 0)}</td>
                              <td className="px-3 py-2.5 font-semibold tabular-nums">{formatPaiseINR(Number(c.depositBalancePaise ?? 0))}</td>
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  aria-label={`Manage customer ${String(c.name)}`}
                                  onClick={async () => {
                                    try {
                                      setModalError(null);
                                      setDepType('DEPOSIT_COLLECTED');
                                      setDepRupees(String(Math.round((supplierMeta?.supplier.jarDepositPaise ?? 15000) / 100)));
                                      setDepMethod('Cash');
                                      setDepNote('');
                                      const det = await api.adminGetCustomer(String(c.id));
                                      setCustDetail(det);
                                    } catch (err) {
                                      showError(err instanceof Error ? err.message : 'Unable to load customer details.');
                                    }
                                  }}
                                  className="rounded border border-petrol bg-petrol-light px-2.5 py-1 text-[11px] font-semibold text-petrol"
                                >
                                  Details / Deposit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'jars' && (
                <div className="space-y-4">
                  <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hair bg-surface p-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Smart QR Jars ({jars.length})</h2>
                      <p className="text-xs text-ink-muted">Generates 128-bit opaque <span className="font-mono">OW1_</span> tokens shown once for printing.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="jar-batch-cnt" className="sr-only">Number of jars to generate</label>
                      <input id="jar-batch-cnt" type="number" min={1} max={50} value={jarCount} onChange={(e) => setJarCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className="tap-target w-20 rounded-md border border-border-hair px-2.5 text-sm tabular-nums" />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.adminCreateJars(jarCount, 'Batch generated from console');
                            setFreshTokens(res.jars);
                            flash(`Created ${res.jars.length} opaque QR jar(s). Print labels now — tokens are not stored in plaintext.`);
                            await loadAll();
                          } catch (err) {
                            showError(err instanceof Error ? err.message : 'Failed to create jars.');
                          }
                        }}
                        className="tap-target rounded-md bg-petrol px-3.5 text-xs font-semibold text-white hover:bg-petrol-dark"
                      >
                        Generate Batch
                      </button>
                    </div>
                  </div>

                  {freshTokens.length > 0 && (
                    <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-soft/50 p-4">
                      <div className="no-print flex items-center justify-between">
                        <h3 className="text-sm font-bold text-amber-text">Print New QR Labels Now (Shown Once)</h3>
                        <button type="button" onClick={() => setFreshTokens([])} className="text-xs font-semibold text-ink hover:underline">
                          Done &amp; Clear
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {freshTokens.map((j) => (
                          <QrCodeDisplay
                            key={j.id}
                            jarId={j.labelCode}
                            qrToken={j.qrTokenOnce}
                            supplierName={supplierMeta?.supplier.name ?? BRAND.displayName}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="no-print grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {jars.map((j) => {
                      const isTerminal = j.status === 'RETIRED' || j.status === 'DAMAGED' || j.status === 'MISSING';
                      return (
                        <div key={String(j.id)} className="flex flex-col justify-between rounded-lg border border-border-hair bg-surface p-3.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm font-bold tabular-nums">{String(j.label_code)}</span>
                            <StatusBadge status={String(j.status)} />
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {!isTerminal && (
                              <button
                                type="button"
                                aria-label={`Rotate QR for ${String(j.label_code)}`}
                                onClick={async () => {
                                  try {
                                    const res = await api.adminRotateJarToken(String(j.id), 'Label reprint rotation');
                                    setFreshTokens([{ id: res.jar.id, labelCode: res.jar.labelCode, qrTokenOnce: res.jar.qrTokenOnce }]);
                                    flash(`Rotated QR token for ${res.jar.labelCode}.`);
                                  } catch (err) {
                                    showError(err instanceof Error ? err.message : 'Rotate failed.');
                                  }
                                }}
                                className="rounded border border-border-hair px-2 py-1 font-semibold text-ink hover:bg-porcelain"
                              >
                                Rotate QR
                              </button>
                            )}
                            {j.status === 'UNDER_INSPECTION' && (
                              <button
                                type="button"
                                aria-label={`Pass QA for ${String(j.label_code)}`}
                                onClick={async () => {
                                  try {
                                    await api.adminTransitionJar(String(j.id), 'AVAILABLE_AT_PLANT', 'QA inspection passed');
                                    flash(`${String(j.label_code)} passed inspection.`);
                                    await loadAll();
                                  } catch (err) {
                                    showError(err instanceof Error ? err.message : 'QA transition failed.');
                                  }
                                }}
                                className="tap-target rounded bg-emerald-700 px-3 py-1 font-semibold text-white"
                              >
                                Pass QA
                              </button>
                            )}
                            {j.status !== 'RETIRED' && (
                              <button
                                type="button"
                                aria-label={`Update status for ${String(j.label_code)}`}
                                onClick={() => {
                                  setModalError(null);
                                  setJarNextStatus('');
                                  setJarActionNotes('');
                                  setJarActionTarget(j);
                                }}
                                className="rounded border border-border-input bg-porcelain px-2 py-1 font-semibold text-ink hover:bg-surface"
                              >
                                Status
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'payments' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-ink">Payments &amp; Verification Queue</h2>
                    <div className="flex gap-2">
                      {(['orders', 'payments', 'jars'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => void downloadCsv(t).catch((err) => showError(err instanceof Error ? err.message : 'CSV export failed.'))}
                            className="tap-target inline-flex items-center gap-1 rounded-md border border-border-input bg-surface px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" /> {t}.csv
                          </button>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Code</th>
                          <th className="px-3 py-2.5">Customer</th>
                          <th className="px-3 py-2.5">Due</th>
                          <th className="px-3 py-2.5">Paid</th>
                          <th className="px-3 py-2.5">Credit</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {payments.map((p) => {
                          const isOrderCancelled =
                            p.orderStatus === 'Cancelled' ||
                            (Boolean(p.orderId) && orders.some((o) => String(o.id) === String(p.orderId) && o.status === 'Cancelled'));
                          const pendingCnt = Number(p.pendingEntriesCount ?? 0);
                          return (
                            <tr key={String(p.id)}>
                              <td className="px-3 py-2.5 font-mono font-bold tabular-nums">
                                <div>{String(p.paymentCode)}</div>
                                {Boolean(p.orderCode) && (
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-normal text-ink-muted">
                                    <span>{String(p.orderCode)}</span>
                                    {isOrderCancelled && (
                                      <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                                        Cancelled
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5">{String(p.customerName)}</td>
                              <td className="px-3 py-2.5 tabular-nums">{formatPaiseINR(Number(p.amountDuePaise))}</td>
                              <td className="px-3 py-2.5 tabular-nums">{formatPaiseINR(Number(p.amountPaidPaise))}</td>
                              <td className="px-3 py-2.5 font-semibold text-emerald-700 tabular-nums">{formatPaiseINR(Number(p.creditPaise))}</td>
                              <td className="px-3 py-2.5"><StatusBadge status={isOrderCancelled ? 'Cancelled' : String(p.status)} /></td>
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  aria-label={`Review payment ${String(p.paymentCode)}`}
                                  onClick={async () => {
                                    try {
                                      setModalError(null);
                                      setRejectReason('');
                                      const det = await api.getPayment(String(p.id));
                                      setPayDetail(det);
                                    } catch (err) {
                                      showError(err instanceof Error ? err.message : 'Could not load payment details.');
                                    }
                                  }}
                                  className="tap-target rounded border border-petrol bg-petrol-light px-3 py-1 text-xs font-semibold text-petrol"
                                >
                                  {pendingCnt > 0 && !isOrderCancelled ? `Review (${pendingCnt})` : 'Entries'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'staff' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Delivery Staff ({staff.length})</h2>
                      <p className="text-xs text-ink-muted">
                        Each rider gets a personal login link bound strictly to their Gmail address.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setStAreas((supplierMeta?.serviceAreas ?? []).map((a) => a.id));
                        setStaffOpen(true);
                      }}
                      className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-xs font-semibold text-white hover:bg-petrol-dark"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Add Delivery Staff
                    </button>
                  </div>

                  {staff.length === 0 ? (
                    <div className="rounded-lg border border-border-hair bg-surface p-6 text-center text-sm text-ink-muted">
                      No delivery staff added yet. Add a rider to generate their personal login URL and WhatsApp invite.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {staff.map((st) => {
                        const sid = String(st.id);
                        const personalUrl = staffLoginUrl(sid);
                        const inviteMsg = `Hi ${String(st.name)}, open your ${BRAND.displayName} Delivery Staff portal using this personal link and tap "Continue with Google" with ${String(st.preAuthorizedEmail ?? 'your assigned Gmail')}:\n${personalUrl}`;
                        const linked = Boolean(st.userId);
                        return (
                          <div key={sid} className="rounded-lg border border-border-hair bg-surface p-4 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-ink">{String(st.name)}</div>
                                <div className="font-mono text-[11px] text-ink-muted">{sid}</div>
                              </div>
                              <StatusBadge status={String(st.status)} />
                            </div>
                            <div className="mt-2 space-y-1 text-ink-muted">
                              <div className="font-mono tabular-nums">{String(st.mobile)}</div>
                              {st.preAuthorizedEmail ? (
                                <div className="break-all">
                                  Gmail: <strong className="text-ink">{String(st.preAuthorizedEmail)}</strong>{' '}
                                  <span className={linked ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-text'}>
                                    ({linked ? 'Active' : 'Pending first login'})
                                  </span>
                                </div>
                              ) : null}
                              {st.vehicleNumber ? <div>Vehicle: {String(st.vehicleNumber)}</div> : null}
                              <div>Jars in custody: <strong className="tabular-nums text-ink">{Number(st.custodyCount ?? 0)}</strong></div>
                            </div>
                            <div className="mt-3 rounded border border-border-hair bg-porcelain px-2.5 py-1.5 font-mono text-[11px] text-ink break-all">
                              {personalUrl}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button
                                type="button"
                                aria-label={`Edit staff ${String(st.name)}`}
                                onClick={() => {
                                  setModalError(null);
                                  setEditStaffTarget(st);
                                  setEditStName(String(st.name ?? ''));
                                  setEditStMobile(String(st.mobile ?? ''));
                                  setEditStVehicle(String(st.vehicleNumber ?? ''));
                                  setEditStStatus((String(st.status ?? 'Active') as 'Active' | 'On Leave' | 'Inactive'));
                                  setEditStAreas(Array.isArray(st.serviceAreaIds) ? (st.serviceAreaIds as string[]) : []);
                                }}
                                className="tap-target rounded-md border border-border-input bg-porcelain px-3 text-xs font-semibold text-ink hover:bg-surface"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                aria-label={`Copy link for ${String(st.name)}`}
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(personalUrl);
                                    flash(`Copied personal link for ${String(st.name)}.`);
                                  } catch {
                                    showError(`Copy failed — link: ${personalUrl}`);
                                  }
                                }}
                                className="tap-target inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border-input bg-surface px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                Copy Link
                              </button>
                              <a
                                href={buildWhatsAppLink(String(st.mobile), inviteMsg)}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`WhatsApp invite to ${String(st.name)}`}
                                className="tap-target inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'settings' && (
                <div className="space-y-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await api.adminPatchSupplier({
                          pricePerCanPaise: Math.round(Number(sPrice) * 100),
                          jarDepositPaise: Math.round(Number(sDeposit) * 100),
                          upiVpa: sUpi.trim() || null,
                        });
                        flash('Supplier settings updated.');
                        await loadAll();
                      } catch (err) {
                        showError(err instanceof Error ? err.message : 'Update failed.');
                      }
                    }}
                    className="max-w-lg space-y-3 rounded-lg border border-border-hair bg-surface p-5"
                  >
                    <h2 className="text-lg font-extrabold text-ink">Pricing &amp; UPI Settings</h2>
                    <div>
                      <label htmlFor="st-price" className="block text-xs font-semibold text-ink">20L Jar Refill Price (₹)</label>
                      <input id="st-price" type="number" min={1} value={sPrice} onChange={(e) => setSPrice(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
                    </div>
                    <div>
                      <label htmlFor="st-dep" className="block text-xs font-semibold text-ink">Refundable Deposit per Jar (₹)</label>
                      <input id="st-dep" type="number" min={0} value={sDeposit} onChange={(e) => setSDeposit(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
                    </div>
                    <div>
                      <label htmlFor="st-upi" className="block text-xs font-semibold text-ink">Supplier UPI VPA</label>
                      <input id="st-upi" value={sUpi} onChange={(e) => setSUpi(e.target.value)} placeholder="plant@upi" className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono" />
                    </div>
                    <button type="submit" className="tap-target rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark">
                      Save Settings
                    </button>
                  </form>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-3 rounded-lg border border-border-hair bg-surface p-5">
                      <h3 className="text-sm font-bold text-ink">Service Areas ({supplierMeta?.serviceAreas.length ?? 0})</h3>
                      <ul className="divide-y divide-border-hair text-xs">
                        {(supplierMeta?.serviceAreas ?? []).map((a) => (
                          <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                            <div>
                              <span className="font-semibold text-ink">{a.locality}</span>{' '}
                              <span className="font-mono text-ink-muted">({a.pincode})</span>
                            </div>
                            <button
                              type="button"
                              aria-label={`Toggle area ${a.locality}`}
                              onClick={async () => {
                                try {
                                  const next = a.status === 'Active' ? 'Inactive' : 'Active';
                                  await api.adminPatchArea(a.id, { status: next });
                                  flash(`${a.locality} marked ${next}.`);
                                  await loadAll();
                                } catch (err) {
                                  showError(err instanceof Error ? err.message : 'Area update failed.');
                                }
                              }}
                              className="rounded border border-border-input bg-porcelain px-2.5 py-1 font-semibold text-ink"
                            >
                              {a.status === 'Active' ? 'Active' : 'Inactive'}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await api.adminCreateArea({ locality: newAreaLoc.trim(), pincode: newAreaPin.trim() });
                            setNewAreaLoc('');
                            setNewAreaPin('');
                            flash('Service area added.');
                            await loadAll();
                          } catch (err) {
                            showError(err instanceof Error ? err.message : 'Could not add service area.');
                          }
                        }}
                        className="flex flex-wrap gap-2 pt-2"
                      >
                        <input required placeholder="Locality" value={newAreaLoc} onChange={(e) => setNewAreaLoc(e.target.value)} className="tap-target flex-1 rounded border border-border-hair px-2.5 text-xs" />
                        <input required pattern="[0-9]{6}" placeholder="812001" value={newAreaPin} onChange={(e) => setNewAreaPin(e.target.value)} className="tap-target w-24 rounded border border-border-hair px-2.5 text-xs font-mono" />
                        <button type="submit" className="tap-target rounded bg-petrol px-3 text-xs font-semibold text-white">Add Area</button>
                      </form>
                    </div>

                    <div className="space-y-3 rounded-lg border border-border-hair bg-surface p-5">
                      <h3 className="text-sm font-bold text-ink">Delivery Slots ({supplierMeta?.deliverySlots.length ?? 0})</h3>
                      <ul className="divide-y divide-border-hair text-xs">
                        {(supplierMeta?.deliverySlots ?? []).map((sl) => (
                          <li key={sl.id} className="flex items-center justify-between gap-2 py-2">
                            <div>
                              <span className="font-semibold text-ink">{sl.label}</span>{' '}
                              <span className="font-mono text-ink-muted">({sl.timeRange})</span>
                            </div>
                            <button
                              type="button"
                              aria-label={`Toggle slot ${sl.label}`}
                              onClick={async () => {
                                try {
                                  const next = sl.status === 'Active' ? 'Inactive' : 'Active';
                                  await api.adminPatchSlot(sl.id, { status: next });
                                  flash(`${sl.label} marked ${next}.`);
                                  await loadAll();
                                } catch (err) {
                                  showError(err instanceof Error ? err.message : 'Slot update failed.');
                                }
                              }}
                              className="rounded border border-border-input bg-porcelain px-2.5 py-1 font-semibold text-ink"
                            >
                              {sl.status === 'Active' ? 'Active' : 'Inactive'}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          try {
                            await api.adminCreateSlot({
                              code: newSlotCode.trim().toUpperCase(),
                              label: newSlotLabel.trim(),
                              timeRange: newSlotRange.trim(),
                              sortOrder: (supplierMeta?.deliverySlots.length ?? 0) + 1,
                            });
                            setNewSlotCode('');
                            setNewSlotLabel('');
                            setNewSlotRange('');
                            flash('Delivery slot added.');
                            await loadAll();
                          } catch (err) {
                            showError(err instanceof Error ? err.message : 'Could not add delivery slot.');
                          }
                        }}
                        className="grid grid-cols-3 gap-2 pt-2"
                      >
                        <input required placeholder="CODE" value={newSlotCode} onChange={(e) => setNewSlotCode(e.target.value)} className="tap-target rounded border border-border-hair px-2 text-xs font-mono" />
                        <input required placeholder="Label" value={newSlotLabel} onChange={(e) => setNewSlotLabel(e.target.value)} className="tap-target rounded border border-border-hair px-2 text-xs" />
                        <div className="flex gap-1">
                          <input required placeholder="09:00-12:00" value={newSlotRange} onChange={(e) => setNewSlotRange(e.target.value)} className="tap-target w-full rounded border border-border-hair px-2 text-xs font-mono" />
                          <button type="submit" className="tap-target shrink-0 rounded bg-petrol px-2.5 text-xs font-semibold text-white">Add</button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'audit' && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <h2 className="mb-3 text-sm font-bold text-ink">QR Scan Logs ({scanLogs.length})</h2>
                    {scanLogs.length === 0 ? (
                      <p className="text-xs text-ink-muted">No QR scan logs recorded yet.</p>
                    ) : (
                      <ul className="divide-y divide-border-hair text-xs">
                        {scanLogs.map((l) => (
                          <li key={String(l.id)} className="py-2">
                            <div className="flex justify-between font-mono">
                              <span className="font-bold">{String(l.verification_result)}</span>
                              <span className="text-ink-muted">{String(l.source)}</span>
                            </div>
                            <div className="text-ink-muted">{String(l.code_preview)} — {String(l.message)}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <h2 className="mb-3 text-sm font-bold text-ink">Audit Trail ({auditLogs.length})</h2>
                    <ul className="divide-y divide-border-hair text-xs">
                      {auditLogs.map((a) => (
                        <li key={String(a.id)} className="py-2">
                          <div className="font-mono font-bold text-ink">{String(a.action)}</div>
                          <div className="text-ink-muted">{String(a.entity_type)}: {String(a.entity_id)} {a.reason ? `— ${String(a.reason)}` : ''}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <Modal
        open={Boolean(assignTarget)}
        title={`Assign Order ${String(assignTarget?.orderCode ?? '')}`}
        onClose={() => {
          setAssignTarget(null);
          setModalError(null);
        }}
      >
        <div className="space-y-3 text-xs">
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <div>
            <label htmlFor="as-staff" className="block font-semibold text-ink">Delivery Staff</label>
            <select id="as-staff" value={assignStaffId} onChange={(e) => setAssignStaffId(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {staff.map((s) => (
                <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="font-semibold text-ink">
              Select Jars ({assignJarIds.length + Number(assignTarget?.assignedJarCount ?? 0)} / {Number(assignTarget?.quantity ?? 0)} max)
            </div>
            <div className="mt-1.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {availableJars.map((j) => {
                const jId = String(j.id);
                const selected = assignJarIds.includes(jId);
                return (
                  <button
                    key={jId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAssignJarIds((prev) => (prev.includes(jId) ? prev.filter((x) => x !== jId) : [...prev, jId]))}
                    className={`rounded border px-2 py-1 font-mono font-semibold ${
                      selected ? 'border-petrol bg-petrol text-white' : 'border-border-hair bg-surface text-ink'
                    }`}
                  >
                    {String(j.label_code)}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!assignTarget) return;
              setModalError(null);
              try {
                await api.adminAssignOrder(String(assignTarget.id), { staffId: assignStaffId, jarIds: assignJarIds });
                setAssignTarget(null);
                setModalError(null);
                flash('Order assigned cleanly.');
                await loadAll();
              } catch (err) {
                setModalError(err instanceof Error ? err.message : 'Assignment failed.');
              }
            }}
            className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark"
          >
            Confirm Assignment
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(payDetail)}
        title={`Payment ${String(payDetail?.payment.payment_code ?? '')}`}
        onClose={() => {
          setPayDetail(null);
          setRejectReason('');
          setModalError(null);
        }}
      >
        {payDetail && (
          <div className="space-y-3 text-xs">
            {modalError && (
              <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
                {modalError}
              </div>
            )}
            <ul className="divide-y divide-border-hair">
              {payDetail.entries.map((en) => {
                const entryKey = String(en.upi_utr_ref || en.id);
                return (
                  <li key={String(en.id)} className="space-y-2 py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {String(en.method)} • {formatPaiseINR(Number(en.amount_paise))} {en.upi_utr_ref ? `(${String(en.upi_utr_ref)})` : ''}
                      </span>
                      <StatusBadge status={String(en.verification_status)} />
                    </div>
                    {en.verification_status === 'Pending Verification' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Verify entry ${entryKey}`}
                          onClick={async () => {
                            setModalError(null);
                            try {
                              await api.adminVerifyEntry(String(en.id), 'Verified');
                              setPayDetail(null);
                              setRejectReason('');
                              setModalError(null);
                              flash('Payment entry verified.');
                              await loadAll();
                            } catch (err) {
                              setModalError(err instanceof Error ? err.message : 'Verification failed.');
                            }
                          }}
                          className="tap-target rounded bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Verify
                        </button>
                        <input
                          aria-label={`Rejection reason for ${entryKey}`}
                          placeholder="Rejection reason"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          className="tap-target rounded border border-border-input px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          aria-label={`Reject entry ${entryKey}`}
                          onClick={async () => {
                            setModalError(null);
                            try {
                              await api.adminVerifyEntry(String(en.id), 'Rejected', rejectReason.trim() || 'Not received in bank statement');
                              setPayDetail(null);
                              setRejectReason('');
                              setModalError(null);
                              flash('Entry rejected.');
                              await loadAll();
                            } catch (err) {
                              setModalError(err instanceof Error ? err.message : 'Rejection failed.');
                            }
                          }}
                          className="tap-target rounded bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
              {payDetail.entries.length === 0 && (
                <li className="py-2 text-ink-muted">No entries recorded yet.</li>
              )}
            </ul>

            {payDetail.payment.status !== 'Void' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setModalError(null);
                  try {
                    const amountPaise = Math.round(Number(payEntryRupees) * 100);
                    await api.adminAddPaymentEntry(String(payDetail.payment.id), {
                      entryType: payEntryType,
                      method: payEntryMethod,
                      amountPaise,
                      ...(payEntryMethod === 'UPI' && payEntryUtr.trim() ? { upiUtrRef: payEntryUtr.trim() } : {}),
                      ...(payEntryNote.trim() ? { note: payEntryNote.trim() } : {}),
                    });
                    setPayEntryRupees('');
                    setPayEntryUtr('');
                    setPayEntryNote('');
                    const refreshed = await api.getPayment(String(payDetail.payment.id));
                    setPayDetail(refreshed);
                    flash('Payment entry recorded.');
                    await loadAll();
                  } catch (err) {
                    setModalError(err instanceof Error ? err.message : 'Could not record payment entry.');
                  }
                }}
                className="space-y-2 rounded-md border border-border-hair bg-porcelain p-3"
              >
                <div className="font-bold text-ink">Record Counter / Offline Entry</div>
                <div className="grid grid-cols-2 gap-2">
                  <select aria-label="Entry type" value={payEntryType} onChange={(e) => setPayEntryType(e.target.value as 'PAYMENT' | 'REFUND' | 'CREDIT_ADJUSTMENT')} className="tap-target rounded border border-border-hair bg-surface px-2 text-xs">
                    <option value="PAYMENT">Payment Received</option>
                    <option value="REFUND">Refund Issued</option>
                    <option value="CREDIT_ADJUSTMENT">Credit Adjustment</option>
                  </select>
                  <select aria-label="Payment method" value={payEntryMethod} onChange={(e) => setPayEntryMethod(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Adjustment')} className="tap-target rounded border border-border-hair bg-surface px-2 text-xs">
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Adjustment">Adjustment</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.01" min={1} required placeholder="Amount (₹)" value={payEntryRupees} onChange={(e) => setPayEntryRupees(e.target.value)} className="tap-target rounded border border-border-hair bg-surface px-2.5 text-xs tabular-nums" />
                  {payEntryMethod === 'UPI' ? (
                    <input minLength={8} maxLength={22} placeholder="UTR (8-22 chars)" value={payEntryUtr} onChange={(e) => setPayEntryUtr(e.target.value)} className="tap-target rounded border border-border-hair bg-surface px-2.5 text-xs font-mono" />
                  ) : (
                    <input maxLength={200} placeholder="Note (optional)" value={payEntryNote} onChange={(e) => setPayEntryNote(e.target.value)} className="tap-target rounded border border-border-hair bg-surface px-2.5 text-xs" />
                  )}
                </div>
                <button type="submit" className="tap-target w-full rounded bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark">
                  Record Entry
                </button>
              </form>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={custOpen}
        title="Add Walk-In Customer"
        onClose={() => {
          setCustOpen(false);
          setModalError(null);
        }}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setModalError(null);
            try {
              await api.adminCreateCustomer({ name: cName, mobile: cMobile, address: cAddr, serviceAreaId: cArea });
              setCustOpen(false);
              setCName('');
              setCMobile('');
              setCAddr('');
              setModalError(null);
              flash('Walk-in customer created.');
              await loadAll();
            } catch (err) {
              setModalError(err instanceof Error ? err.message : 'Could not add customer.');
            }
          }}
          className="space-y-3"
        >
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <div>
            <label htmlFor="wc-name" className="block text-xs font-semibold text-ink">Name</label>
            <input id="wc-name" required value={cName} onChange={(e) => setCName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="wc-mob" className="block text-xs font-semibold text-ink">Mobile</label>
            <input id="wc-mob" required pattern="[6-9][0-9]{9}" value={cMobile} onChange={(e) => setCMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label htmlFor="wc-area" className="block text-xs font-semibold text-ink">Locality</label>
            <select id="wc-area" required value={cArea} onChange={(e) => setCArea(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {(supplierMeta?.serviceAreas ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.locality} ({a.pincode})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wc-addr" className="block text-xs font-semibold text-ink">Address</label>
            <input id="wc-addr" required minLength={5} value={cAddr} onChange={(e) => setCAddr(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark">
            Save Customer
          </button>
        </form>
      </Modal>

      <Modal
        open={staffOpen}
        title="Add Delivery Staff"
        onClose={() => {
          setStaffOpen(false);
          setModalError(null);
        }}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (stAreas.length === 0) {
              setModalError('Select at least one locality for this rider.');
              return;
            }
            setModalError(null);
            setStaffBusy(true);
            try {
              const res = await api.adminCreateStaff({
                name: stName.trim(),
                mobile: stMobile.trim(),
                email: stEmail.trim().toLowerCase(),
                ...(stVehicle.trim() ? { vehicleNumber: stVehicle.trim() } : {}),
                serviceAreaIds: stAreas,
              });
              const createdId = String(res.staff.id ?? '');
              setStaffOpen(false);
              setStName('');
              setStMobile('');
              setStEmail('');
              setStVehicle('');
              setModalError(null);
              flash(`Delivery staff added! Share link: ${staffLoginUrl(createdId)}`);
              await loadAll();
            } catch (err) {
              setModalError(err instanceof Error ? err.message : 'Could not add delivery staff.');
            } finally {
              setStaffBusy(false);
            }
          }}
          className="space-y-3"
        >
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <div>
            <label htmlFor="ds-name" className="block text-xs font-semibold text-ink">Rider Full Name</label>
            <input id="ds-name" required minLength={2} value={stName} onChange={(e) => setStName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="ds-mob" className="block text-xs font-semibold text-ink">Mobile Number (for WhatsApp invite &amp; calls)</label>
            <input id="ds-mob" required pattern="[6-9][0-9]{9}" placeholder="9876543210" value={stMobile} onChange={(e) => setStMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label htmlFor="ds-email" className="block text-xs font-semibold text-ink">Rider Gmail / Email (only this account can log in)</label>
            <input id="ds-email" type="email" required placeholder="rider@gmail.com" value={stEmail} onChange={(e) => setStEmail(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="ds-veh" className="block text-xs font-semibold text-ink">Vehicle Number (optional)</label>
            <input id="ds-veh" value={stVehicle} onChange={(e) => setStVehicle(e.target.value)} placeholder="BR-10-AB-1234" className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm font-mono" />
          </div>
          <fieldset>
            <legend className="text-xs font-semibold text-ink">Assigned Localities</legend>
            <div className="mt-1.5 max-h-36 space-y-1 overflow-y-auto rounded-md border border-border-hair bg-porcelain p-2">
              {(supplierMeta?.serviceAreas ?? []).map((a) => {
                const checked = stAreas.includes(a.id);
                return (
                  <label key={a.id} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setStAreas((prev) =>
                          checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                        )
                      }
                    />
                    <span>{a.locality} ({a.pincode})</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <button
            type="submit"
            disabled={staffBusy}
            className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-100"
          >
            {staffBusy ? 'Adding…' : 'Create Rider & Personal Link'}
          </button>
        </form>
      </Modal>

      <Modal open={Boolean(orderDetail)} title={orderDetail ? `Order ${String(orderDetail.order.orderCode)}` : 'Order Details'} onClose={() => setOrderDetail(null)}>
        {orderDetail && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={String(orderDetail.order.status)} />
              {orderDetail.order.paymentStatus ? <StatusBadge status={String(orderDetail.order.paymentStatus)} /> : null}
            </div>
            <div className="rounded-md bg-porcelain p-3 space-y-1">
              <div><span className="font-semibold">Customer:</span> {String(orderDetail.order.customerName)} ({String(orderDetail.order.customerMobile)})</div>
              <div><span className="font-semibold">Address:</span> {String(orderDetail.order.customerAddress)}, {String(orderDetail.order.customerLocality)}</div>
              {orderDetail.order.customerLandmark ? <div><span className="font-semibold">Landmark:</span> {String(orderDetail.order.customerLandmark)}</div> : null}
              <div className="tabular-nums"><span className="font-semibold">Qty / Total:</span> {String(orderDetail.order.quantity)} jar(s) • {formatPaiseINR(Number(orderDetail.order.totalAmountPaise ?? 0))}</div>
              {orderDetail.order.staffName ? <div><span className="font-semibold">Rider:</span> {String(orderDetail.order.staffName)} ({String(orderDetail.order.staffMobile ?? '')})</div> : null}
              {orderDetail.order.instructions ? <div><span className="font-semibold">Instructions:</span> {String(orderDetail.order.instructions)}</div> : null}
              {orderDetail.order.failureReason ? <div className="text-rose-800"><span className="font-semibold">Failure Reason:</span> {String(orderDetail.order.failureReason)}</div> : null}
            </div>
            {orderDetail.assignedJars.length > 0 && (
              <div><span className="font-semibold">Assigned Jars:</span> {orderDetail.assignedJars.map((j) => j.label_code).join(', ')}</div>
            )}
            {orderDetail.deliveredJars.length > 0 && (
              <div><span className="font-semibold">Delivered Jars:</span> {orderDetail.deliveredJars.map((j) => j.label_code).join(', ')}</div>
            )}
            {orderDetail.collectedJars.length > 0 && (
              <div><span className="font-semibold">Collected Jars:</span> {orderDetail.collectedJars.map((j) => j.label_code).join(', ')}</div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(exceptionOrder)} title={`Resolve Order ${String(exceptionOrder?.orderCode ?? '')}`} onClose={() => { setExceptionOrder(null); setModalError(null); }}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!exceptionOrder) return;
            setModalError(null);
            try {
              await api.adminCompleteException(String(exceptionOrder.id), exceptionReason.trim());
              setExceptionOrder(null);
              setExceptionReason('');
              flash('Order exception resolved as Delivered.');
              await loadAll();
            } catch (err) {
              setModalError(err instanceof Error ? err.message : 'Could not resolve exception.');
            }
          }}
          className="space-y-3 text-xs"
        >
          {modalError && <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-900">{modalError}</div>}
          <div>
            <label htmlFor="ex-reason" className="block font-semibold text-ink">Exception Resolution Reason (min 10 chars)</label>
            <input id="ex-reason" required minLength={10} maxLength={300} value={exceptionReason} onChange={(e) => setExceptionReason(e.target.value)} placeholder="Delivered manually by plant supervisor" className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white">Mark Delivered (Exception)</button>
        </form>
      </Modal>

      <Modal open={Boolean(custDetail)} title={custDetail ? `${String(custDetail.customer.name)} — Customer & Deposit` : 'Customer'} onClose={() => { setCustDetail(null); setModalError(null); }}>
        {custDetail && (
          <div className="space-y-4 text-xs">
            {modalError && <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-900">{modalError}</div>}
            <div className="rounded-md bg-porcelain p-3 space-y-1">
              <div><span className="font-semibold">Mobile:</span> {String(custDetail.customer.mobile)}</div>
              <div><span className="font-semibold">Address:</span> {String(custDetail.customer.address)}, {String(custDetail.customer.locality)}</div>
              {custDetail.customer.landmark ? <div><span className="font-semibold">Landmark:</span> {String(custDetail.customer.landmark)}</div> : null}
              <div className="tabular-nums"><span className="font-semibold">Jars Held:</span> {custDetail.jarSummary.totalWithCustomer} • <span className="font-semibold">Deposit Balance:</span> {formatPaiseINR(Number(custDetail.customer.depositBalancePaise ?? 0))}</div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setModalError(null);
                try {
                  const amountPaise = Math.round(Number(depRupees) * 100);
                  await api.adminAddDeposit(String(custDetail.customer.id), {
                    entryType: depType,
                    amountPaise,
                    method: depMethod,
                    ...(depNote.trim() ? { note: depNote.trim() } : {}),
                  });
                  const refreshed = await api.adminGetCustomer(String(custDetail.customer.id));
                  setCustDetail(refreshed);
                  setDepNote('');
                  flash('Deposit ledger updated.');
                  await loadAll();
                } catch (err) {
                  setModalError(err instanceof Error ? err.message : 'Deposit update failed.');
                }
              }}
              className="space-y-2 rounded-md border border-border-hair bg-porcelain p-3"
            >
              <div className="font-bold text-ink">Adjust Security Deposit</div>
              <div className="grid grid-cols-2 gap-2">
                <select aria-label="Deposit entry type" value={depType} onChange={(e) => setDepType(e.target.value as 'DEPOSIT_COLLECTED' | 'DEPOSIT_REFUNDED' | 'DAMAGE_DEDUCTION' | 'DEPOSIT_ADJUSTMENT')} className="tap-target rounded border border-border-hair bg-surface px-2 text-xs">
                  <option value="DEPOSIT_COLLECTED">Collect Deposit (+)</option>
                  <option value="DEPOSIT_REFUNDED">Refund Deposit (-)</option>
                  <option value="DAMAGE_DEDUCTION">Damage Deduction (-)</option>
                  <option value="DEPOSIT_ADJUSTMENT">Adjustment</option>
                </select>
                <select aria-label="Deposit method" value={depMethod} onChange={(e) => setDepMethod(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Adjustment')} className="tap-target rounded border border-border-hair bg-surface px-2 text-xs">
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Adjustment">Adjustment</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.01" min={1} required placeholder="Amount (₹)" value={depRupees} onChange={(e) => setDepRupees(e.target.value)} className="tap-target rounded border border-border-hair bg-surface px-2.5 text-xs tabular-nums" />
                <input maxLength={200} placeholder="Note (e.g. 2 jars)" value={depNote} onChange={(e) => setDepNote(e.target.value)} className="tap-target rounded border border-border-hair bg-surface px-2.5 text-xs" />
              </div>
              <button type="submit" className="tap-target w-full rounded bg-petrol px-3 text-xs font-semibold text-white">Save Deposit Entry</button>
            </form>

            {custDetail.depositLedger.length > 0 && (
              <div>
                <div className="mb-1 font-semibold text-ink">Recent Deposit Entries</div>
                <ul className="max-h-36 divide-y divide-border-hair overflow-y-auto rounded border border-border-hair px-2">
                  {custDetail.depositLedger.slice(0, 8).map((d) => (
                    <li key={String(d.id)} className="flex justify-between py-1.5 tabular-nums">
                      <span>{String(d.entry_type).replace(/_/g, ' ')} ({String(d.method)})</span>
                      <span className="font-mono font-bold">{formatPaiseINR(Number(d.signed_delta_paise))}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(jarActionTarget)} title={`Manage Jar ${String(jarActionTarget?.label_code ?? '')}`} onClose={() => { setJarActionTarget(null); setModalError(null); }}>
        {jarActionTarget && (() => {
          const cur = String(jarActionTarget.status);
          const nextMap: Record<string, string[]> = {
            AVAILABLE_AT_PLANT: ['DAMAGED', 'MISSING', 'RETIRED'],
            RESERVED_FOR_DELIVERY: ['AVAILABLE_AT_PLANT', 'DAMAGED', 'MISSING'],
            ASSIGNED_TO_DELIVERY_STAFF: ['RETURNED_TO_PLANT', 'DAMAGED', 'MISSING'],
            WITH_CUSTOMER: ['EMPTY_AWAITING_COLLECTION', 'DAMAGED', 'MISSING'],
            EMPTY_AWAITING_COLLECTION: ['DAMAGED', 'MISSING'],
            RETURNED_TO_PLANT: ['UNDER_INSPECTION', 'DAMAGED', 'MISSING'],
            UNDER_INSPECTION: ['AVAILABLE_AT_PLANT', 'DAMAGED', 'RETIRED'],
            DAMAGED: ['UNDER_INSPECTION', 'RETIRED'],
            MISSING: ['RETURNED_TO_PLANT', 'RETIRED'],
            RETIRED: [],
          };
          const choices = nextMap[cur] ?? [];
          return (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!jarNextStatus) {
                  setModalError('Select a target status.');
                  return;
                }
                setModalError(null);
                try {
                  await api.adminTransitionJar(String(jarActionTarget.id), jarNextStatus, jarActionNotes.trim() || undefined);
                  setJarActionTarget(null);
                  flash(`Jar ${String(jarActionTarget.label_code)} updated to ${jarNextStatus.replace(/_/g, ' ')}.`);
                  await loadAll();
                } catch (err) {
                  setModalError(err instanceof Error ? err.message : 'Jar update failed.');
                }
              }}
              className="space-y-3 text-xs"
            >
              {modalError && <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-900">{modalError}</div>}
              <div>Current Status: <StatusBadge status={cur} /></div>
              <div>
                <label htmlFor="jar-next-st" className="block font-semibold text-ink">Next Status</label>
                <select id="jar-next-st" required value={jarNextStatus} onChange={(e) => setJarNextStatus(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
                  <option value="">Choose status…</option>
                  {choices.map((st) => (
                    <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="jar-notes" className="block font-semibold text-ink">Notes / Reason (required for Damaged, Missing, Retired)</label>
                <input id="jar-notes" required={jarNextStatus === 'DAMAGED' || jarNextStatus === 'MISSING' || jarNextStatus === 'RETIRED'} value={jarActionNotes} onChange={(e) => setJarActionNotes(e.target.value)} placeholder="e.g. Cracked neck at plant" className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
              </div>
              <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white">Update Jar Status</button>
            </form>
          );
        })()}
      </Modal>

      <Modal open={Boolean(editStaffTarget)} title={`Edit Rider — ${String(editStaffTarget?.name ?? '')}`} onClose={() => { setEditStaffTarget(null); setModalError(null); }}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editStaffTarget) return;
            setModalError(null);
            try {
              await api.adminPatchStaff(String(editStaffTarget.id), {
                name: editStName.trim(),
                mobile: editStMobile.trim(),
                vehicleNumber: editStVehicle.trim() || undefined,
                status: editStStatus,
                serviceAreaIds: editStAreas,
              });
              setEditStaffTarget(null);
              flash('Staff profile updated.');
              await loadAll();
            } catch (err) {
              setModalError(err instanceof Error ? err.message : 'Staff update failed.');
            }
          }}
          className="space-y-3 text-xs"
        >
          {modalError && <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-900">{modalError}</div>}
          <div>
            <label htmlFor="eds-name" className="block font-semibold text-ink">Name</label>
            <input id="eds-name" required value={editStName} onChange={(e) => setEditStName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="eds-mob" className="block font-semibold text-ink">Mobile</label>
            <input id="eds-mob" required pattern="[6-9][0-9]{9}" value={editStMobile} onChange={(e) => setEditStMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono" />
          </div>
          <div>
            <label htmlFor="eds-veh" className="block font-semibold text-ink">Vehicle Number</label>
            <input id="eds-veh" value={editStVehicle} onChange={(e) => setEditStVehicle(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono" />
          </div>
          <div>
            <label htmlFor="eds-stat" className="block font-semibold text-ink">Status</label>
            <select id="eds-stat" value={editStStatus} onChange={(e) => setEditStStatus(e.target.value as 'Active' | 'On Leave' | 'Inactive')} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              <option value="Active">Active</option>
              <option value="On Leave">On Leave</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <fieldset>
            <legend className="font-semibold text-ink">Assigned Localities</legend>
            <div className="mt-1 max-h-32 space-y-1 overflow-y-auto rounded border border-border-hair bg-porcelain p-2">
              {(supplierMeta?.serviceAreas ?? []).map((a) => {
                const checked = editStAreas.includes(a.id);
                return (
                  <label key={a.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={checked} onChange={() => setEditStAreas((prev) => (checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]))} />
                    <span>{a.locality} ({a.pincode})</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white">Save Rider Changes</button>
        </form>
      </Modal>
    </div>
  );
}
