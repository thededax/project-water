import { ApiError } from './http';
import { newId, nowIso } from './ids';

export async function enforceScanRateLimit(db: D1Database, actorUserId: string): Promise<void> {
  const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM qr_scan_logs
        WHERE actor_user_id = ? AND created_at >= ?`
    )
    .bind(actorUserId, oneMinAgo)
    .first<{ cnt: number }>();
  if (Number(row?.cnt ?? 0) >= 60) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many scan attempts per minute. Please wait briefly.');
  }
}

export async function maybeAlertUnregisteredBurst(db: D1Database, supplierId: string, staffId: string | null): Promise<void> {
  const tenMinAgo = new Date(Date.now() - 10 * 60_000).toISOString();
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM qr_scan_logs
        WHERE supplier_id = ? AND verification_result = 'UNREGISTERED_JAR' AND created_at >= ?`
    )
    .bind(supplierId, tenMinAgo)
    .first<{ cnt: number }>();
  const cnt = Number(row?.cnt ?? 0);
  if (cnt === 10) {
    await db
      .prepare(
        `INSERT INTO notifications
           (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
         VALUES (?, ?, NULL, NULL, 'SYSTEM', ?, ?, 'staff', ?, 0, ?)`
      )
      .bind(
        newId('notif'),
        supplierId,
        'Unregistered QR scan spike detected',
        `${cnt} unregistered QR codes were scanned in the last 10 minutes. Review QR Scan Logs.`,
        staffId,
        nowIso()
      )
      .run();
  }
}

export async function enforcePendingUpiCap(db: D1Database, supplierId: string, customerId: string): Promise<void> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM payment_entries
        WHERE supplier_id = ? AND customer_id = ? AND verification_status = 'Pending Verification'`
    )
    .bind(supplierId, customerId)
    .first<{ cnt: number }>();
  if (Number(row?.cnt ?? 0) >= 5) {
    throw new ApiError(429, 'TOO_MANY_PENDING_PAYMENTS', 'You already have 5 payments awaiting verification. Please wait for supplier review.');
  }
}

export async function enforceOpenOrderCap(db: D1Database, supplierId: string, customerId: string): Promise<void> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM orders
        WHERE supplier_id = ? AND customer_id = ? AND status = 'Pending'`
    )
    .bind(supplierId, customerId)
    .first<{ cnt: number }>();
  if (Number(row?.cnt ?? 0) >= 10) {
    throw new ApiError(429, 'TOO_MANY_OPEN_ORDERS', 'Maximum 10 pending orders allowed at once.');
  }
}
