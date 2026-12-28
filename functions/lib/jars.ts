import { maskCodePreview, sha256Hex } from './crypto';
import { ApiError, isUniqueConstraintError } from './http';
import { newId, nowIso } from './ids';
import { maybeAlertUnregisteredBurst } from './rate-limit';

export type JarStatus =
  | 'AVAILABLE_AT_PLANT'
  | 'RESERVED_FOR_DELIVERY'
  | 'ASSIGNED_TO_DELIVERY_STAFF'
  | 'WITH_CUSTOMER'
  | 'EMPTY_AWAITING_COLLECTION'
  | 'RETURNED_TO_PLANT'
  | 'UNDER_INSPECTION'
  | 'DAMAGED'
  | 'MISSING'
  | 'RETIRED';

export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Failed'
  | 'Cancelled';

export type ScanResultCode =
  | 'SUCCESS'
  | 'WRONG_CUSTOMER'
  | 'UNREGISTERED_JAR'
  | 'ALREADY_SCANNED'
  | 'WRONG_SUPPLIER'
  | 'DAMAGED_OR_MISSING'
  | 'NOT_ASSIGNED_TO_DELIVERY'
  | 'INVALID_TRANSITION'
  | 'ORDER_QUANTITY_MET'
  | 'CONFLICT_RETRY'
  | 'REVOKED_TOKEN';

export const JAR_ALLOWED_TRANSITIONS: Record<JarStatus, JarStatus[]> = {
  AVAILABLE_AT_PLANT: ['RESERVED_FOR_DELIVERY', 'ASSIGNED_TO_DELIVERY_STAFF', 'DAMAGED', 'MISSING', 'RETIRED'],
  RESERVED_FOR_DELIVERY: ['ASSIGNED_TO_DELIVERY_STAFF', 'AVAILABLE_AT_PLANT', 'DAMAGED', 'MISSING'],
  ASSIGNED_TO_DELIVERY_STAFF: ['WITH_CUSTOMER', 'RETURNED_TO_PLANT', 'DAMAGED', 'MISSING'],
  WITH_CUSTOMER: ['EMPTY_AWAITING_COLLECTION', 'ASSIGNED_TO_DELIVERY_STAFF', 'DAMAGED', 'MISSING'],
  EMPTY_AWAITING_COLLECTION: ['ASSIGNED_TO_DELIVERY_STAFF', 'DAMAGED', 'MISSING'],
  RETURNED_TO_PLANT: ['UNDER_INSPECTION', 'DAMAGED', 'MISSING'],
  UNDER_INSPECTION: ['AVAILABLE_AT_PLANT', 'DAMAGED', 'RETIRED'],
  DAMAGED: ['UNDER_INSPECTION', 'RETIRED'],
  MISSING: ['RETURNED_TO_PLANT', 'RETIRED'],
  RETIRED: [],
};

export function movementTypeForTransition(from: JarStatus, to: JarStatus): string {
  if (to === 'RESERVED_FOR_DELIVERY') return 'RESERVED';
  if (to === 'ASSIGNED_TO_DELIVERY_STAFF') {
    return from === 'WITH_CUSTOMER' || from === 'EMPTY_AWAITING_COLLECTION'
      ? 'COLLECTED_FROM_CUSTOMER'
      : 'ASSIGNED_TO_STAFF';
  }
  if (to === 'WITH_CUSTOMER') return 'DELIVERED_TO_CUSTOMER';
  if (to === 'EMPTY_AWAITING_COLLECTION') return 'MARKED_EMPTY_AWAITING_PICKUP';
  if (to === 'RETURNED_TO_PLANT') return 'RETURNED_TO_PLANT';
  if (to === 'UNDER_INSPECTION') return 'INSPECTION_STARTED';
  if (to === 'AVAILABLE_AT_PLANT') {
    return from === 'UNDER_INSPECTION' ? 'INSPECTION_PASSED' : 'UNASSIGNED_TO_PLANT';
  }
  if (to === 'DAMAGED') return 'MARKED_DAMAGED';
  if (to === 'MISSING') return 'MARKED_MISSING';
  if (to === 'RETIRED') return 'RETIRED';
  return 'ADMIN_EXCEPTION';
}

export const ORDER_ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Accepted', 'Cancelled'],
  Accepted: ['Preparing', 'Out for Delivery', 'Cancelled'],
  Preparing: ['Out for Delivery', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Failed'],
  Failed: ['Preparing', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

export function sanitizeJarRow<T extends Record<string, unknown>>(row: T): Omit<T, 'qr_token_hash'> {
  const copy = { ...row };
  delete (copy as { qr_token_hash?: unknown }).qr_token_hash;
  return copy;
}

export async function logScanAttempt(
  db: D1Database,
  params: {
    supplierId: string;
    jarId: string | null;
    orderId: string | null;
    staffId: string | null;
    actorUserId: string;
    scanMode: 'DELIVER' | 'COLLECT' | 'LOOKUP';
    codeSha256: string;
    codePreview: string;
    result: ScanResultCode;
    source: 'ONLINE' | 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
    message: string;
    clientScannedAt?: string | null;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO qr_scan_logs
         (id, supplier_id, jar_id, order_id, staff_id, actor_user_id, scan_mode,
          code_sha256, code_preview, verification_result, source, message, client_scanned_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      newId('qsl'),
      params.supplierId,
      params.jarId,
      params.orderId,
      params.staffId,
      params.actorUserId,
      params.scanMode,
      params.codeSha256,
      params.codePreview,
      params.result,
      params.source,
      params.message,
      params.clientScannedAt ?? null,
      nowIso()
    )
    .run();

  if (params.result === 'UNREGISTERED_JAR') {
    await maybeAlertUnregisteredBurst(db, params.supplierId, params.staffId);
  }
}

interface LookupJarRow {
  id: string;
  label_code: string;
  supplier_id: string;
  status: JarStatus;
  current_customer_id: string | null;
  current_order_id: string | null;
  current_staff_id: string | null;
  qr_token_version: number;
}

async function lookupJarByCode(
  db: D1Database,
  supplierId: string,
  code: string
): Promise<{ jar: LookupJarRow | null; isManualLabel: boolean; codeSha256: string; codePreview: string }> {
  const trimmed = code.trim();
  const codeSha256 = await sha256Hex(trimmed);
  const codePreview = maskCodePreview(trimmed);
  const isLabel = /^JAR-\d{4,}$/i.test(trimmed);

  if (isLabel) {
    const byLabel = await db
      .prepare(
        `SELECT id, label_code, supplier_id, status, current_customer_id, current_order_id, current_staff_id, qr_token_version
           FROM jars
          WHERE supplier_id = ? AND upper(label_code) = upper(?)`
      )
      .bind(supplierId, trimmed)
      .first<LookupJarRow>();
    return { jar: byLabel ?? null, isManualLabel: true, codeSha256, codePreview };
  }

  // Lookup by SHA-256 hash globally first so we can distinguish WRONG_SUPPLIER (still jar_id=NULL in log!)
  const byHash = await db
    .prepare(
      `SELECT id, label_code, supplier_id, status, current_customer_id, current_order_id, current_staff_id, qr_token_version
         FROM jars
        WHERE qr_token_hash = ?`
    )
    .bind(codeSha256)
    .first<LookupJarRow>();

  return { jar: byHash ?? null, isManualLabel: false, codeSha256, codePreview };
}

export interface ScanOutcome {
  valid: boolean;
  result: ScanResultCode;
  message: string;
  jar?: {
    id: string;
    labelCode: string;
    status: JarStatus;
  };
  orderProgress?: {
    scanned: number;
    required: number;
  };
  collectedCount?: number;
}

export async function executeDeliverScan(
  db: D1Database,
  params: {
    supplierId: string;
    staffId: string;
    actorUserId: string;
    orderId: string;
    code: string;
    source: 'ONLINE' | 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
    idempotencyKey: string;
    clientScannedAt?: string | null;
  }
): Promise<ScanOutcome> {
  const order = await db
    .prepare(
      `SELECT id, supplier_id, customer_id, assigned_staff_id, status, quantity
         FROM orders
        WHERE id = ? AND supplier_id = ?`
    )
    .bind(params.orderId, params.supplierId)
    .first<{
      id: string;
      supplier_id: string;
      customer_id: string;
      assigned_staff_id: string | null;
      status: OrderStatus;
      quantity: number;
    }>();

  if (!order || order.assigned_staff_id !== params.staffId) {
    throw new ApiError(404, 'NOT_FOUND', 'Order not found or not assigned to you');
  }

  const { jar, isManualLabel, codeSha256, codePreview } = await lookupJarByCode(db, params.supplierId, params.code);
  const effectiveSource: 'ONLINE' | 'OFFLINE_SYNC' | 'MANUAL_ENTRY' = isManualLabel ? 'MANUAL_ENTRY' : params.source;

  const failAndLog = async (result: ScanResultCode, message: string, jarId: string | null): Promise<never> => {
    await logScanAttempt(db, {
      supplierId: params.supplierId,
      jarId,
      orderId: order.id,
      staffId: params.staffId,
      actorUserId: params.actorUserId,
      scanMode: 'DELIVER',
      codeSha256,
      codePreview,
      result,
      source: effectiveSource,
      message,
      clientScannedAt: params.clientScannedAt,
    });
    throw new ApiError(422, result, message, { result });
  };

  if (!jar) {
    await failAndLog('UNREGISTERED_JAR', 'Unknown QR code. Do not hand over this jar.', null);
  }
  const foundJar = jar!;
  if (foundJar.supplier_id !== params.supplierId) {
    // Log jar_id=NULL to avoid leaking cross-tenant jar references
    await failAndLog('WRONG_SUPPLIER', 'This jar belongs to another supplier.', null);
  }
  if (order.status !== 'Out for Delivery') {
    await failAndLog('INVALID_TRANSITION', `Order must be Out for Delivery to scan (current: ${order.status}).`, foundJar.id);
  }
  if (foundJar.status === 'DAMAGED' || foundJar.status === 'MISSING' || foundJar.status === 'RETIRED') {
    await failAndLog('DAMAGED_OR_MISSING', `Jar ${foundJar.label_code} is flagged ${foundJar.status}. Return to plant.`, foundJar.id);
  }

  const alreadyRow = await db
    .prepare(`SELECT id FROM order_jars WHERE order_id = ? AND jar_id = ? AND direction = 'DELIVERED'`)
    .bind(order.id, foundJar.id)
    .first<{ id: string }>();
  if (alreadyRow) {
    await failAndLog('ALREADY_SCANNED', `Jar ${foundJar.label_code} was already scanned for this order.`, foundJar.id);
  }

  const deliveredCountRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM order_jars WHERE order_id = ? AND direction = 'DELIVERED'`)
    .bind(order.id)
    .first<{ cnt: number }>();
  const deliveredSoFar = Number(deliveredCountRow?.cnt ?? 0);
  if (deliveredSoFar >= order.quantity) {
    await failAndLog('ORDER_QUANTITY_MET', `All ${order.quantity} required jars are already scanned. Tap Complete Delivery.`, foundJar.id);
  }

  if (foundJar.status !== 'ASSIGNED_TO_DELIVERY_STAFF' || foundJar.current_staff_id !== params.staffId || foundJar.current_order_id !== order.id) {
    await failAndLog('NOT_ASSIGNED_TO_DELIVERY', `Jar ${foundJar.label_code} is not assigned to you for this order.`, foundJar.id);
  }

  const ojId = newId('oj');
  const movId = newId('mov');
  const logId = newId('qsl');
  const now = nowIso();

  try {
    const results = await db.batch([
      // Stmt 0: Atomic gate insert into order_jars
      db
        .prepare(
          `INSERT INTO order_jars (id, supplier_id, order_id, jar_id, direction, scanned_by_staff_id, idempotency_key, created_at)
           SELECT ?, o.supplier_id, o.id, j.id, 'DELIVERED', ?, ?, ?
             FROM jars j
             JOIN orders o ON o.id = ?
            WHERE j.id = ?
              AND j.supplier_id = ?
              AND o.supplier_id = ?
              AND o.assigned_staff_id = ?
              AND o.status = 'Out for Delivery'
              AND j.status = 'ASSIGNED_TO_DELIVERY_STAFF'
              AND j.current_staff_id = ?
              AND j.current_order_id = o.id
              AND (SELECT COUNT(*) FROM order_jars x WHERE x.order_id = o.id AND x.direction = 'DELIVERED') < o.quantity`
        )
        .bind(ojId, params.staffId, params.idempotencyKey, now, order.id, foundJar.id, params.supplierId, params.supplierId, params.staffId, params.staffId),
      // Stmt 1: Update jar status
      db
        .prepare(
          `UPDATE jars
              SET status = 'WITH_CUSTOMER',
                  current_customer_id = (SELECT customer_id FROM orders WHERE id = ?),
                  current_staff_id = NULL,
                  version = version + 1,
                  last_movement_at = ?,
                  updated_at = ?
            WHERE id = ?
              AND status = 'ASSIGNED_TO_DELIVERY_STAFF'
              AND EXISTS (SELECT 1 FROM order_jars WHERE id = ?)`
        )
        .bind(order.id, now, now, foundJar.id, ojId),
      // Stmt 2: Immutable jar_movements row
      db
        .prepare(
          `INSERT INTO jar_movements
             (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
              movement_type, previous_status, new_status, notes, idempotency_key, created_at)
           SELECT ?, oj.jar_id, oj.supplier_id, o.customer_id, oj.order_id, ?, ?,
                  'DELIVERED_TO_CUSTOMER', 'ASSIGNED_TO_DELIVERY_STAFF', 'WITH_CUSTOMER',
                  'Full jar handover verified by scan', ?, ?
             FROM order_jars oj
             JOIN orders o ON o.id = oj.order_id
            WHERE oj.id = ?`
        )
        .bind(movId, params.staffId, params.actorUserId, params.idempotencyKey, now, ojId),
      // Stmt 3: Complete active jar_assignment
      db
        .prepare(
          `UPDATE jar_assignments
              SET status = 'Completed', completed_at = ?, updated_at = ?
            WHERE jar_id = ? AND order_id = ? AND status = 'Active'
              AND EXISTS (SELECT 1 FROM order_jars WHERE id = ?)`
        )
        .bind(now, now, foundJar.id, order.id, ojId),
      // Stmt 4: Append SUCCESS scan log
      db
        .prepare(
          `INSERT INTO qr_scan_logs
             (id, supplier_id, jar_id, order_id, staff_id, actor_user_id, scan_mode,
              code_sha256, code_preview, verification_result, source, message, client_scanned_at, created_at)
           SELECT ?, ?, ?, ?, ?, ?, 'DELIVER', ?, ?, 'SUCCESS', ?, 'Verified full jar handover', ?, ?
            WHERE EXISTS (SELECT 1 FROM order_jars WHERE id = ?)`
        )
        .bind(logId, params.supplierId, foundJar.id, order.id, params.staffId, params.actorUserId, codeSha256, codePreview, effectiveSource, params.clientScannedAt ?? null, now, ojId),
    ]);

    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      await failAndLog('CONFLICT_RETRY', 'State updated elsewhere. Refresh order and retry.', foundJar.id);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isUniqueConstraintError(err)) {
      await failAndLog('ALREADY_SCANNED', `Jar ${foundJar.label_code} was already scanned for this order.`, foundJar.id);
    }
    throw err;
  }

  return {
    valid: true,
    result: 'SUCCESS',
    message: `Verified full jar ${foundJar.label_code}`,
    jar: {
      id: foundJar.id,
      labelCode: foundJar.label_code,
      status: 'WITH_CUSTOMER',
    },
    orderProgress: {
      scanned: deliveredSoFar + 1,
      required: order.quantity,
    },
  };
}

export async function executeCollectScan(
  db: D1Database,
  params: {
    supplierId: string;
    staffId: string;
    actorUserId: string;
    orderId: string;
    code: string;
    source: 'ONLINE' | 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
    idempotencyKey: string;
    clientScannedAt?: string | null;
  }
): Promise<ScanOutcome> {
  const order = await db
    .prepare(
      `SELECT id, supplier_id, customer_id, assigned_staff_id, status
         FROM orders
        WHERE id = ? AND supplier_id = ?`
    )
    .bind(params.orderId, params.supplierId)
    .first<{
      id: string;
      supplier_id: string;
      customer_id: string;
      assigned_staff_id: string | null;
      status: OrderStatus;
    }>();

  if (!order || order.assigned_staff_id !== params.staffId) {
    throw new ApiError(404, 'NOT_FOUND', 'Order not found or not assigned to you');
  }

  const { jar, isManualLabel, codeSha256, codePreview } = await lookupJarByCode(db, params.supplierId, params.code);
  const effectiveSource: 'ONLINE' | 'OFFLINE_SYNC' | 'MANUAL_ENTRY' = isManualLabel ? 'MANUAL_ENTRY' : params.source;

  const failAndLog = async (result: ScanResultCode, message: string, jarId: string | null): Promise<never> => {
    await logScanAttempt(db, {
      supplierId: params.supplierId,
      jarId,
      orderId: order.id,
      staffId: params.staffId,
      actorUserId: params.actorUserId,
      scanMode: 'COLLECT',
      codeSha256,
      codePreview,
      result,
      source: effectiveSource,
      message,
      clientScannedAt: params.clientScannedAt,
    });
    throw new ApiError(422, result, message, { result });
  };

  if (!jar) {
    await failAndLog('UNREGISTERED_JAR', 'Unknown QR code. Do not accept this empty jar.', null);
  }
  const foundJar = jar!;
  if (foundJar.supplier_id !== params.supplierId) {
    await failAndLog('WRONG_SUPPLIER', 'This jar belongs to another supplier.', null);
  }
  if (order.status === 'Cancelled') {
    await failAndLog('INVALID_TRANSITION', 'Cannot collect empty jars on a Cancelled order.', foundJar.id);
  }
  if (foundJar.status === 'DAMAGED' || foundJar.status === 'MISSING' || foundJar.status === 'RETIRED') {
    await failAndLog('DAMAGED_OR_MISSING', `Jar ${foundJar.label_code} is flagged ${foundJar.status}.`, foundJar.id);
  }

  const alreadyRow = await db
    .prepare(`SELECT id FROM order_jars WHERE order_id = ? AND jar_id = ? AND direction = 'COLLECTED'`)
    .bind(order.id, foundJar.id)
    .first<{ id: string }>();
  if (alreadyRow) {
    await failAndLog('ALREADY_SCANNED', `Empty jar ${foundJar.label_code} was already collected on this order.`, foundJar.id);
  }

  if (foundJar.status !== 'WITH_CUSTOMER' && foundJar.status !== 'EMPTY_AWAITING_COLLECTION') {
    await failAndLog('INVALID_TRANSITION', `Jar ${foundJar.label_code} is not currently with a customer (status: ${foundJar.status}).`, foundJar.id);
  }
  if (foundJar.current_customer_id !== order.customer_id) {
    await failAndLog('WRONG_CUSTOMER', `Jar ${foundJar.label_code} is registered to a different household.`, foundJar.id);
  }

  const ojId = newId('oj');
  const movId = newId('mov');
  const logId = newId('qsl');
  const now = nowIso();
  const prevStatus = foundJar.status;

  try {
    const results = await db.batch([
      db
        .prepare(
          `INSERT INTO order_jars (id, supplier_id, order_id, jar_id, direction, scanned_by_staff_id, idempotency_key, created_at)
           SELECT ?, o.supplier_id, o.id, j.id, 'COLLECTED', ?, ?, ?
             FROM jars j
             JOIN orders o ON o.id = ?
            WHERE j.id = ?
              AND j.supplier_id = ?
              AND o.supplier_id = ?
              AND o.assigned_staff_id = ?
              AND o.status != 'Cancelled'
              AND j.status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')
              AND j.current_customer_id = o.customer_id`
        )
        .bind(ojId, params.staffId, params.idempotencyKey, now, order.id, foundJar.id, params.supplierId, params.supplierId, params.staffId),
      // Target state is ASSIGNED_TO_DELIVERY_STAFF (staff custody — NEVER directly AVAILABLE_AT_PLANT!)
      db
        .prepare(
          `UPDATE jars
              SET status = 'ASSIGNED_TO_DELIVERY_STAFF',
                  current_customer_id = NULL,
                  current_order_id = ?,
                  current_staff_id = ?,
                  version = version + 1,
                  last_movement_at = ?,
                  updated_at = ?
            WHERE id = ?
              AND status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')
              AND EXISTS (SELECT 1 FROM order_jars WHERE id = ?)`
        )
        .bind(order.id, params.staffId, now, now, foundJar.id, ojId),
      db
        .prepare(
          `INSERT INTO jar_movements
             (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
              movement_type, previous_status, new_status, notes, idempotency_key, created_at)
           SELECT ?, oj.jar_id, oj.supplier_id, o.customer_id, oj.order_id, ?, ?,
                  'COLLECTED_FROM_CUSTOMER', ?, 'ASSIGNED_TO_DELIVERY_STAFF',
                  'Empty jar collected into staff custody', ?, ?
             FROM order_jars oj
             JOIN orders o ON o.id = oj.order_id
            WHERE oj.id = ?`
        )
        .bind(movId, params.staffId, params.actorUserId, prevStatus, params.idempotencyKey, now, ojId),
      db
        .prepare(
          `INSERT INTO qr_scan_logs
             (id, supplier_id, jar_id, order_id, staff_id, actor_user_id, scan_mode,
              code_sha256, code_preview, verification_result, source, message, client_scanned_at, created_at)
           SELECT ?, ?, ?, ?, ?, ?, 'COLLECT', ?, ?, 'SUCCESS', ?, 'Empty jar collected into staff custody', ?, ?
            WHERE EXISTS (SELECT 1 FROM order_jars WHERE id = ?)`
        )
        .bind(logId, params.supplierId, foundJar.id, order.id, params.staffId, params.actorUserId, codeSha256, codePreview, effectiveSource, params.clientScannedAt ?? null, now, ojId),
    ]);

    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      await failAndLog('CONFLICT_RETRY', 'State updated elsewhere. Refresh order and retry.', foundJar.id);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isUniqueConstraintError(err)) {
      await failAndLog('ALREADY_SCANNED', `Empty jar ${foundJar.label_code} was already collected.`, foundJar.id);
    }
    throw err;
  }

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM order_jars WHERE order_id = ? AND direction = 'COLLECTED'`)
    .bind(order.id)
    .first<{ cnt: number }>();

  return {
    valid: true,
    result: 'SUCCESS',
    message: `Collected empty jar ${foundJar.label_code} into your custody`,
    jar: {
      id: foundJar.id,
      labelCode: foundJar.label_code,
      status: 'ASSIGNED_TO_DELIVERY_STAFF',
    },
    collectedCount: Number(countRow?.cnt ?? 1),
  };
}
