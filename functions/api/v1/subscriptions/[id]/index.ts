import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso, todayDateIST, type DayOfWeek } from '../../../../lib/ids';
import { assertFound, requireRole, resolveActor } from '../../../../lib/rbac';
import { buildScheduledDeliveryInsertStmts } from '../../../../lib/subscriptions';
import { patchSubscriptionSchema } from '../../../../lib/validation';

// #32 GET /api/v1/subscriptions/:id
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const sub = assertFound(
      await db
        .prepare(`SELECT * FROM subscriptions WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<Record<string, unknown>>(),
      'Subscription not found'
    );
    if (actor.role === 'CUSTOMER' && sub.customer_id !== actor.customerId) {
      assertFound(null, 'Subscription not found');
    }

    const [daysRes, upcomingRes] = await Promise.all([
      db.prepare(`SELECT day_of_week FROM subscription_delivery_days WHERE subscription_id = ?`).bind(id).all<{ day_of_week: DayOfWeek }>(),
      db
        .prepare(
          `SELECT id, scheduled_date, slot_id, quantity, order_id, status
             FROM scheduled_deliveries
            WHERE subscription_id = ? AND supplier_id = ?
            ORDER BY scheduled_date ASC
            LIMIT 30`
        )
        .bind(id, actor.supplierId)
        .all(),
    ]);

    return okJson(
      {
        subscription: sub,
        deliveryDays: daysRes.results.map((r) => r.day_of_week),
        upcomingDeliveries: upcomingRes.results,
      },
      requestId
    );
  });

// #33 PATCH /api/v1/subscriptions/:id (edits cans, days, AND slot!)
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const id = String(context.params.id ?? '').trim();
    const body = patchSubscriptionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const sub = assertFound(
      await db
        .prepare(`SELECT * FROM subscriptions WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{
          id: string;
          customer_id: string;
          slot_id: string;
          cans_per_delivery: number;
          unit_price_paise: number;
          status: string;
          start_date: string;
        }>(),
      'Subscription not found'
    );
    if (actor.role === 'CUSTOMER' && sub.customer_id !== actor.customerId) {
      assertFound(null, 'Subscription not found');
    }
    if (sub.status === 'Cancelled') {
      throw new ApiError(422, 'SUBSCRIPTION_CANCELLED', 'Cancelled subscriptions cannot be edited.');
    }

    const nextSlotId = body.slotId ?? sub.slot_id;
    if (body.slotId) {
      const slot = await db
        .prepare(`SELECT id FROM delivery_slots WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
        .bind(body.slotId, actor.supplierId)
        .first();
      if (!slot) throw new ApiError(400, 'INVALID_SLOT', 'Delivery slot not found.');
    }

    const existingDaysRes = await db
      .prepare(`SELECT day_of_week FROM subscription_delivery_days WHERE subscription_id = ?`)
      .bind(id)
      .all<{ day_of_week: DayOfWeek }>();
    const nextDays = (body.deliveryDays ? [...new Set(body.deliveryDays)] : existingDaysRes.results.map((r) => r.day_of_week)) as DayOfWeek[];
    const nextCans = body.cansPerDelivery ?? sub.cans_per_delivery;
    const weeklyAmountPaise = nextCans * nextDays.length * sub.unit_price_paise;
    const now = nowIso();
    const today = todayDateIST();

    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE subscriptions
              SET cans_per_delivery = ?,
                  slot_id = ?,
                  weekly_amount_paise = ?,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ?`
        )
        .bind(nextCans, nextSlotId, weeklyAmountPaise, now, id, actor.supplierId),
    ];

    if (body.deliveryDays) {
      stmts.push(db.prepare(`DELETE FROM subscription_delivery_days WHERE subscription_id = ?`).bind(id));
      for (const d of nextDays) {
        stmts.push(
          db.prepare(`INSERT INTO subscription_delivery_days (subscription_id, day_of_week) VALUES (?, ?)`).bind(id, d)
        );
      }
    }

    let regeneratedCount = 0;
    if (sub.status === 'Active') {
      // Cancel future un-materialized Scheduled rows, then regenerate cleanly
      stmts.push(
        db
          .prepare(
            `DELETE FROM scheduled_deliveries
              WHERE subscription_id = ? AND supplier_id = ? AND scheduled_date >= ? AND status = 'Scheduled' AND order_id IS NULL`
          )
          .bind(id, actor.supplierId, today)
      );
      const fromDate = sub.start_date > today ? sub.start_date : today;
      const settings = await db
        .prepare(`SELECT materialization_horizon_days FROM supplier_settings WHERE supplier_id = ?`)
        .bind(actor.supplierId)
        .first<{ materialization_horizon_days: number }>();
      const horizonDays = settings?.materialization_horizon_days ?? 14;
      const gen = buildScheduledDeliveryInsertStmts(db, {
        subscriptionId: id,
        supplierId: actor.supplierId,
        customerId: sub.customer_id,
        slotId: nextSlotId,
        cansPerDelivery: nextCans,
        deliveryDays: nextDays,
        fromDate,
        horizonDays,
      });
      stmts.push(...gen.stmts);
      regeneratedCount = gen.count;
      stmts.push(
        db
          .prepare(`UPDATE subscriptions SET next_delivery_date = ?, updated_at = ? WHERE id = ?`)
          .bind(gen.firstDate, now, id)
      );
    }

    await db.batch(stmts);
    const updated = await db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).bind(id).first();

    return okJson({ subscription: updated, deliveryDays: nextDays, regeneratedCount }, requestId);
  });
