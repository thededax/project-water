import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, withApi } from '../../../../../lib/http';
import { nowIso } from '../../../../../lib/ids';
import { assertFound, requireStaff, resolveActor } from '../../../../../lib/rbac';

// #26 POST /api/v1/staff/orders/:id/start
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(`SELECT id, assigned_staff_id, status, quantity FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; assigned_staff_id: string | null; status: string; quantity: number }>(),
      'Order not found'
    );
    if (order.assigned_staff_id !== staffId) {
      assertFound(null, 'Order not found');
    }

    if (order.status !== 'Preparing' && order.status !== 'Accepted') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Cannot start delivery from status ${order.status}`);
    }

    const assignedRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM jar_assignments WHERE order_id = ? AND status = 'Active'`)
      .bind(id)
      .first<{ cnt: number }>();
    const assignedCount = Number(assignedRow?.cnt ?? 0);
    if (assignedCount < order.quantity) {
      throw new ApiError(422, 'JARS_NOT_READY', `Order requires ${order.quantity} assigned jars (${assignedCount} assigned).`);
    }

    const now = nowIso();
    const res = await db
      .prepare(
        `UPDATE orders
            SET status = 'Out for Delivery',
                delivery_started_at = ?,
                version = version + 1,
                updated_at = ?
          WHERE id = ? AND supplier_id = ? AND assigned_staff_id = ? AND status IN ('Accepted', 'Preparing')`
      )
      .bind(now, now, id, actor.supplierId, staffId)
      .run();

    if (Number(res.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Order state changed concurrently.');
    }

    const updated = await db
      .prepare(`SELECT id, order_code, status, delivery_started_at FROM orders WHERE id = ?`)
      .bind(id)
      .first();

    return okJson({ order: updated }, requestId);
  });
