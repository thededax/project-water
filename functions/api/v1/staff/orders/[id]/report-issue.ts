import type { Env } from '../../../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { newId, nowIso } from '../../../../../lib/ids';
import { assertFound, requireStaff, resolveActor } from '../../../../../lib/rbac';
import { reportIssueSchema } from '../../../../../lib/validation';

// #29 POST /api/v1/staff/orders/:id/report-issue
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const id = String(context.params.id ?? '').trim();
    const body = reportIssueSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(`SELECT id, order_code, customer_id, assigned_staff_id, status FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; order_code: string; customer_id: string; assigned_staff_id: string | null; status: string }>(),
      'Order not found'
    );
    if (order.assigned_staff_id !== staffId) {
      assertFound(null, 'Order not found');
    }

    const notifId = newId('notif');
    const now = nowIso();
    const nextStatus = body.markFailed && order.status === 'Out for Delivery' ? 'Failed' : order.status;

    await db.batch([
      db
        .prepare(
          `UPDATE orders
              SET failure_reason = ?,
                  status = ?,
                  version = version + 1,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND assigned_staff_id = ?`
        )
        .bind(body.reason, nextStatus, now, id, actor.supplierId, staffId),
      db
        .prepare(
          `INSERT INTO notifications
             (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
           VALUES (?, ?, NULL, ?, 'DELIVERY_ISSUE', ?, ?, 'order', ?, 0, ?)`
        )
        .bind(
          notifId,
          actor.supplierId,
          order.customer_id,
          `Delivery issue on ${order.order_code}`,
          `${actor.name}: ${body.reason}`,
          id,
          now
        ),
    ]);

    const updatedOrder = await db
      .prepare(`SELECT id, order_code, status, failure_reason, updated_at FROM orders WHERE id = ?`)
      .bind(id)
      .first();

    return okJson(
      {
        order: updatedOrder,
        notification: { id: notifId, category: 'DELIVERY_ISSUE', title: `Delivery issue on ${order.order_code}` },
      },
      requestId
    );
  });
