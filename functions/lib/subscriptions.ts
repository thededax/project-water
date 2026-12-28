import { addDaysIST, getDayOfWeekIST, newId, nowIso, todayDateIST, type DayOfWeek } from './ids';

const MAX_MATERIALIZE_BATCH = 50;

export function buildScheduledDeliveryInsertStmts(
  db: D1Database,
  params: {
    subscriptionId: string;
    supplierId: string;
    customerId: string;
    slotId: string;
    cansPerDelivery: number;
    deliveryDays: DayOfWeek[];
    fromDate: string;
    horizonDays: number;
  }
): { stmts: D1PreparedStatement[]; count: number; firstDate: string | null } {
  const daySet = new Set<DayOfWeek>(params.deliveryDays);
  const now = nowIso();
  const stmts: D1PreparedStatement[] = [];
  let firstDate: string | null = null;

  for (let offset = 0; offset < params.horizonDays; offset++) {
    const d = addDaysIST(params.fromDate, offset);
    if (!daySet.has(getDayOfWeekIST(d))) continue;
    if (!firstDate) firstDate = d;
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO scheduled_deliveries
             (id, subscription_id, supplier_id, customer_id, scheduled_date, slot_id, quantity, order_id, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'Scheduled', ?, ?)`
        )
        .bind(
          newId('sched'),
          params.subscriptionId,
          params.supplierId,
          params.customerId,
          d,
          params.slotId,
          params.cansPerDelivery,
          now,
          now
        )
    );
  }

  return { stmts, count: stmts.length, firstDate };
}

export async function extendActiveSubscriptionHorizons(
  db: D1Database,
  supplierId: string,
  targetDate: string
): Promise<number> {
  const settings = await db
    .prepare(`SELECT materialization_horizon_days FROM supplier_settings WHERE supplier_id = ?`)
    .bind(supplierId)
    .first<{ materialization_horizon_days: number }>();
  const horizonDays = settings?.materialization_horizon_days ?? 14;

  const subs = await db
    .prepare(
      `SELECT id, customer_id, slot_id, cans_per_delivery, start_date
         FROM subscriptions
        WHERE supplier_id = ? AND status = 'Active'
        LIMIT 100`
    )
    .bind(supplierId)
    .all<{
      id: string;
      customer_id: string;
      slot_id: string;
      cans_per_delivery: number;
      start_date: string;
    }>();

  let inserted = 0;
  for (const sub of subs.results) {
    const daysRes = await db
      .prepare(`SELECT day_of_week FROM subscription_delivery_days WHERE subscription_id = ?`)
      .bind(sub.id)
      .all<{ day_of_week: DayOfWeek }>();
    const days = daysRes.results.map((r) => r.day_of_week);
    if (days.length === 0) continue;

    const fromDate = sub.start_date > targetDate ? sub.start_date : targetDate;
    const { stmts } = buildScheduledDeliveryInsertStmts(db, {
      subscriptionId: sub.id,
      supplierId,
      customerId: sub.customer_id,
      slotId: sub.slot_id,
      cansPerDelivery: sub.cans_per_delivery,
      deliveryDays: days,
      fromDate,
      horizonDays,
    });
    if (stmts.length > 0) {
      const results = await db.batch(stmts);
      for (const r of results) {
        inserted += Number(r.meta?.changes ?? 0);
      }
    }
  }
  return inserted;
}

export interface MaterializeResult {
  targetDate: string;
  ordersCreated: number;
  scheduledExtended: number;
  skippedAlreadyCreated: number;
  remainingDue: number;
}

/**
 * Dual-trigger idempotent subscription materialization (DEC-10).
 * Protected by UNIQUE(scheduled_delivery_id) on orders + UNIQUE(order_id) on scheduled_deliveries
 * + INSERT OR IGNORE + conditional EXISTS inside atomic db.batch().
 */
export async function materializeDueDeliveries(
  db: D1Database,
  supplierId: string,
  targetDate: string = todayDateIST(),
  extendHorizon = false
): Promise<MaterializeResult> {
  let scheduledExtended = 0;
  if (extendHorizon) {
    scheduledExtended = await extendActiveSubscriptionHorizons(db, supplierId, targetDate);
  }

  const due = await db
    .prepare(
      `SELECT sd.id, sd.subscription_id, sd.customer_id, sd.scheduled_date, sd.slot_id, sd.quantity,
              sub.product_id, sub.unit_price_paise, p.name AS product_name
         FROM scheduled_deliveries sd
         JOIN subscriptions sub ON sub.id = sd.subscription_id
         JOIN products p ON p.id = sub.product_id
        WHERE sd.supplier_id = ?
          AND sd.scheduled_date <= ?
          AND sd.status = 'Scheduled'
          AND sd.order_id IS NULL
          AND sub.status = 'Active'
        ORDER BY sd.scheduled_date ASC, sd.id ASC
        LIMIT ?`
    )
    .bind(supplierId, targetDate, MAX_MATERIALIZE_BATCH)
    .all<{
      id: string;
      subscription_id: string;
      customer_id: string;
      scheduled_date: string;
      slot_id: string;
      quantity: number;
      product_id: string;
      unit_price_paise: number;
      product_name: string;
    }>();

  let ordersCreated = 0;
  let skippedAlreadyCreated = 0;
  const now = nowIso();

  for (const sched of due.results) {
    const orderId = newId('ord');
    const itemId = newId('oi');
    const paymentId = newId('pay');

    const results = await db.batch([
      // 0: increment sequences only if sched row is still unlinked and Scheduled
      db
        .prepare(
          `UPDATE supplier_settings
              SET next_order_seq = next_order_seq + 1,
                  next_payment_seq = next_payment_seq + 1,
                  updated_at = ?
            WHERE supplier_id = ?
              AND EXISTS (
                SELECT 1 FROM scheduled_deliveries
                 WHERE id = ? AND status = 'Scheduled' AND order_id IS NULL
              )`
        )
        .bind(now, supplierId, sched.id),
      // 1: insert order (UNIQUE scheduled_delivery_id blocks duplicates!)
      db
        .prepare(
          `INSERT OR IGNORE INTO orders
             (id, order_code, supplier_id, customer_id, order_type, subscription_id, scheduled_delivery_id,
              quantity, unit_price_paise, total_amount_paise, delivery_date, slot_id, instructions,
              status, payment_status, assigned_staff_id, expected_empty_jars, version, created_at, updated_at)
           SELECT ?, 'OW-' || (ss.next_order_seq - 1), s.supplier_id, s.customer_id, 'SUBSCRIPTION',
                  s.subscription_id, s.id, s.quantity, sub.unit_price_paise, s.quantity * sub.unit_price_paise,
                  s.scheduled_date, s.slot_id, 'Auto-generated from weekly subscription',
                  'Accepted', 'Pending', NULL, s.quantity, 1, ?, ?
             FROM scheduled_deliveries s
             JOIN subscriptions sub ON sub.id = s.subscription_id
             JOIN supplier_settings ss ON ss.supplier_id = s.supplier_id
            WHERE s.id = ? AND s.status = 'Scheduled' AND s.order_id IS NULL AND sub.status = 'Active'`
        )
        .bind(orderId, now, now, sched.id),
      // 2: order item gated on order existence
      db
        .prepare(
          `INSERT INTO order_items
             (id, order_id, supplier_id, product_id, product_name, quantity, unit_price_paise, line_total_paise, created_at)
           SELECT ?, o.id, o.supplier_id, ?, ?, o.quantity, o.unit_price_paise, o.total_amount_paise, ?
             FROM orders o
            WHERE o.id = ?`
        )
        .bind(itemId, sched.product_id, sched.product_name, now, orderId),
      // 3: payment summary row gated on order existence
      db
        .prepare(
          `INSERT INTO payments
             (id, payment_code, supplier_id, customer_id, order_id, subscription_id, billing_period,
              amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status, created_at, updated_at)
           SELECT ?, 'PAY-' || (ss.next_payment_seq - 1), o.supplier_id, o.customer_id, o.id, o.subscription_id,
                  o.delivery_date, o.total_amount_paise, 0, o.total_amount_paise, 0, 'Pending', ?, ?
             FROM orders o
             JOIN supplier_settings ss ON ss.supplier_id = o.supplier_id
            WHERE o.id = ?`
        )
        .bind(paymentId, now, now, orderId),
      // 4: link scheduled delivery
      db
        .prepare(
          `UPDATE scheduled_deliveries
              SET status = 'Order Created', order_id = ?, updated_at = ?
            WHERE id = ? AND status = 'Scheduled'
              AND EXISTS (SELECT 1 FROM orders WHERE id = ?)`
        )
        .bind(orderId, now, sched.id, orderId),
    ]);

    const insertedOrder = Number(results[1]?.meta?.changes ?? 0);
    if (insertedOrder === 1) {
      ordersCreated++;
    } else {
      skippedAlreadyCreated++;
    }
  }

  const remainingRow = await db
    .prepare(
      `SELECT COUNT(*) AS cnt
         FROM scheduled_deliveries sd
         JOIN subscriptions sub ON sub.id = sd.subscription_id
        WHERE sd.supplier_id = ? AND sd.scheduled_date <= ?
          AND sd.status = 'Scheduled' AND sd.order_id IS NULL AND sub.status = 'Active'`
    )
    .bind(supplierId, targetDate)
    .first<{ cnt: number }>();

  const remainingDue = Number(remainingRow?.cnt ?? 0);
  if (remainingDue === 0) {
    await db
      .prepare(
        `UPDATE supplier_settings
            SET last_materialized_date = ?, updated_at = ?
          WHERE supplier_id = ? AND (last_materialized_date IS NULL OR last_materialized_date < ?)`
      )
      .bind(targetDate, now, supplierId, targetDate)
      .run();
  }

  return {
    targetDate,
    ordersCreated,
    scheduledExtended,
    skippedAlreadyCreated,
    remainingDue,
  };
}

/**
 * Cheap lazy check invoked by ADMIN/STAFF on GET /orders or dashboard overview.
 * Zero extra writes once todayIST is already materialized!
 */
export async function maybeLazyMaterialize(db: D1Database, supplierId: string): Promise<void> {
  const today = todayDateIST();
  const row = await db
    .prepare(`SELECT last_materialized_date FROM supplier_settings WHERE supplier_id = ?`)
    .bind(supplierId)
    .first<{ last_materialized_date: string | null }>();

  if (row?.last_materialized_date && row.last_materialized_date >= today) {
    return;
  }
  await materializeDueDeliveries(db, supplierId, today, true);
}
