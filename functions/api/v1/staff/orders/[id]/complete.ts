import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, withApi } from '../../../../../lib/http';
import { nowIso } from '../../../../../lib/ids';
import { assertFound, requireStaff, resolveActor } from '../../../../../lib/rbac';

// #27 POST /api/v1/staff/orders/:id/complete
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(`SELECT id, assigned_staff_id, status, quantity, scheduled_delivery_id FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; assigned_staff_id: string | null; status: string; quantity: number; scheduled_delivery_id: string | null }>(),
      'Order not found'
    );
    if (order.assigned_staff_id !== staffId) {
      assertFound(null, 'Order not found');
    }

    if (order.status !== 'Out for Delivery') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Order must be Out for Delivery to complete (current: ${order.status}).`);
    }

    const deliveredRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM order_jars WHERE order_id = ? AND direction = 'DELIVERED'`)
      .bind(id)
      .first<{ cnt: number }>();
    const deliveredCount = Number(deliveredRow?.cnt ?? 0);
    if (deliveredCount < order.quantity) {
      throw new ApiError(
        422,
        'INCOMPLETE_SCANS',
        `Scan all ${order.quantity} full jars before completing delivery (${deliveredCount}/${order.quantity} scanned).`
      );
    }

    const now = nowIso();
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE orders
              SET status = 'Delivered',
                  delivered_at = ?,
                  version = version + 1,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND assigned_staff_id = ? AND status = 'Out for Delivery'`
        )
        .bind(now, now, id, actor.supplierId, staffId),
    ];
    if (order.scheduled_delivery_id) {
      stmts.push(
        db
          .prepare(`UPDATE scheduled_deliveries SET status = 'Completed', updated_at = ? WHERE id = ? AND supplier_id = ?`)
          .bind(now, order.scheduled_delivery_id, actor.supplierId)
      );
    }
    const results = await db.batch(stmts);
    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Order status changed concurrently.');
    }

    const updated = await db
      .prepare(`SELECT id, order_code, status, delivered_at FROM orders WHERE id = ?`)
      .bind(id)
      .first();

    return okJson({ order: updated }, requestId);
  });
