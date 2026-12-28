import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso, todayDateIST, type DayOfWeek } from '../../../../lib/ids';
import { assertFound, requireRole, resolveActor } from '../../../../lib/rbac';
import { buildScheduledDeliveryInsertStmts } from '../../../../lib/subscriptions';
import { subscriptionStatusSchema } from '../../../../lib/validation';

// #34 POST /api/v1/subscriptions/:id/status
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const id = String(context.params.id ?? '').trim();
    const body = subscriptionStatusSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const sub = assertFound(
      await db
        .prepare(`SELECT id, customer_id, slot_id, cans_per_delivery, start_date, status FROM subscriptions WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; customer_id: string; slot_id: string; cans_per_delivery: number; start_date: string; status: string }>(),
      'Subscription not found'
    );
    if (actor.role === 'CUSTOMER' && sub.customer_id !== actor.customerId) {
      assertFound(null, 'Subscription not found');
    }
    if (sub.status === 'Cancelled') {
      throw new ApiError(422, 'SUBSCRIPTION_CANCELLED', 'Cancelled is a terminal status.');
    }

    const now = nowIso();
    const today = todayDateIST();
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(`UPDATE subscriptions SET status = ?, updated_at = ? WHERE id = ? AND supplier_id = ?`)
        .bind(body.status, now, id, actor.supplierId),
    ];

    if (body.status === 'Paused' || body.status === 'Cancelled') {
      stmts.push(
        db
          .prepare(
            `UPDATE scheduled_deliveries
                SET status = 'Cancelled', updated_at = ?
              WHERE subscription_id = ? AND supplier_id = ? AND scheduled_date >= ? AND status = 'Scheduled' AND order_id IS NULL`
          )
          .bind(now, id, actor.supplierId, today)
      );
    } else if (body.status === 'Active' && sub.status === 'Paused') {
      const daysRes = await db
        .prepare(`SELECT day_of_week FROM subscription_delivery_days WHERE subscription_id = ?`)
        .bind(id)
        .all<{ day_of_week: DayOfWeek }>();
      const days = daysRes.results.map((r) => r.day_of_week);
      const fromDate = sub.start_date > today ? sub.start_date : today;
      // Re-activate previously cancelled future rows if unlinked
      stmts.push(
        db
          .prepare(
            `DELETE FROM scheduled_deliveries
              WHERE subscription_id = ? AND supplier_id = ? AND scheduled_date >= ? AND status = 'Cancelled' AND order_id IS NULL`
          )
          .bind(id, actor.supplierId, fromDate)
      );
      const gen = buildScheduledDeliveryInsertStmts(db, {
        subscriptionId: id,
        supplierId: actor.supplierId,
        customerId: sub.customer_id,
        slotId: sub.slot_id,
        cansPerDelivery: sub.cans_per_delivery,
        deliveryDays: days,
        fromDate,
        horizonDays: 14,
      });
      stmts.push(...gen.stmts);
      stmts.push(
        db.prepare(`UPDATE subscriptions SET next_delivery_date = ?, updated_at = ? WHERE id = ?`).bind(gen.firstDate, now, id)
      );
    }

    await db.batch(stmts);
    const updated = await db.prepare(`SELECT * FROM subscriptions WHERE id = ?`).bind(id).first();
    return okJson({ subscription: updated }, requestId);
  });
