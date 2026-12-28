import { writeAudit } from '../../../../../lib/audit';
import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { nowIso } from '../../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { completeExceptionSchema } from '../../../../../lib/validation';

// #28 POST /api/v1/admin/orders/:id/complete-exception
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = completeExceptionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(`SELECT id, status, scheduled_delivery_id FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; status: string; scheduled_delivery_id: string | null }>(),
      'Order not found'
    );

    if (order.status === 'Delivered' || order.status === 'Cancelled') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Order is already ${order.status}.`);
    }

    const now = nowIso();
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE orders
              SET status = 'Delivered',
                  delivered_at = COALESCE(delivered_at, ?),
                  exception_reason = ?,
                  version = version + 1,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND status NOT IN ('Delivered', 'Cancelled')`
        )
        .bind(now, body.reason, now, id, actor.supplierId),
    ];
    if (order.scheduled_delivery_id) {
      stmts.push(
        db
          .prepare(`UPDATE scheduled_deliveries SET status = 'Completed', updated_at = ? WHERE id = ? AND supplier_id = ?`)
          .bind(now, order.scheduled_delivery_id, actor.supplierId)
      );
    }
    await db.batch(stmts);

    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: 'ORDER_EXCEPTION_COMPLETE',
      entityType: 'order',
      entityId: id,
      before: { status: order.status },
      after: { status: 'Delivered', exceptionReason: body.reason },
      reason: body.reason,
    });

    const updated = await db
      .prepare(`SELECT id, order_code, status, delivered_at, exception_reason FROM orders WHERE id = ?`)
      .bind(id)
      .first();

    return okJson({ order: updated }, requestId);
  });
