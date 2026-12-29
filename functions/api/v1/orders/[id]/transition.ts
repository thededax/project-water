import { writeAudit } from '../../../../lib/audit';
import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { newId, nowIso } from '../../../../lib/ids';
import { ORDER_ALLOWED_TRANSITIONS, type OrderStatus } from '../../../../lib/jars';
import { assertFound, resolveActor } from '../../../../lib/rbac';
import { orderTransitionSchema } from '../../../../lib/validation';

// #24 POST /api/v1/orders/:id/transition
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const id = String(context.params.id ?? '').trim();
    const body = orderTransitionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(`SELECT id, customer_id, assigned_staff_id, status FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; customer_id: string; assigned_staff_id: string | null; status: OrderStatus }>(),
      'Order not found'
    );

    if (actor.role === 'CUSTOMER') {
      if (order.customer_id !== actor.customerId) assertFound(null, 'Order not found');
      if (body.toStatus !== 'Cancelled') {
        throw new ApiError(403, 'FORBIDDEN', 'Customers can only cancel pending orders.');
      }
      if (order.status !== 'Pending') {
        throw new ApiError(422, 'INVALID_TRANSITION', 'Orders can only be cancelled while Pending. Please call the supplier.');
      }
    } else if (actor.role === 'DELIVERY_STAFF') {
      if (order.assigned_staff_id !== actor.staffId) assertFound(null, 'Order not found');
      if (body.toStatus !== 'Failed') {
        throw new ApiError(403, 'FORBIDDEN', 'Delivery staff can only mark assigned orders as Failed via report-issue.');
      }
    }

    const allowedFrom = Object.entries(ORDER_ALLOWED_TRANSITIONS)
      .filter(([, targets]) => targets.includes(body.toStatus))
      .map(([from]) => from as OrderStatus);

    if (!ORDER_ALLOWED_TRANSITIONS[order.status].includes(body.toStatus)) {
      throw new ApiError(422, 'INVALID_TRANSITION', `Cannot transition order from ${order.status} to ${body.toStatus}`);
    }

    const now = nowIso();
    const placeholders = allowedFrom.map(() => '?').join(', ');
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE orders
              SET status = ?,
                  failure_reason = CASE WHEN ? IN ('Failed','Cancelled') AND ? IS NOT NULL THEN ? ELSE failure_reason END,
                  version = version + 1,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND status IN (${placeholders})`
        )
        .bind(body.toStatus, body.toStatus, body.reason ?? null, body.reason ?? null, now, id, actor.supplierId, ...allowedFrom),
    ];

    // QA-03: Atomically release active jar assignments back to AVAILABLE_AT_PLANT when cancelling an order
    if (body.toStatus === 'Cancelled') {
      const activeJars = await db
        .prepare(
          `SELECT ja.id AS assignment_id, ja.jar_id, j.status AS jar_status, ja.staff_id, ja.customer_id
             FROM jar_assignments ja
             JOIN jars j ON j.id = ja.jar_id
            WHERE ja.order_id = ? AND ja.supplier_id = ? AND ja.status = 'Active'`
        )
        .bind(id, actor.supplierId)
        .all<{ assignment_id: string; jar_id: string; jar_status: string; staff_id: string; customer_id: string }>();

      for (const aj of activeJars.results) {
        if (aj.jar_status === 'ASSIGNED_TO_DELIVERY_STAFF' || aj.jar_status === 'RESERVED_FOR_DELIVERY') {
          stmts.push(
            db
              .prepare(
                `INSERT INTO jar_movements
                   (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
                    movement_type, previous_status, new_status, notes, created_at)
                 SELECT ?, ?, ?, ?, ?, ?, ?, 'UNASSIGNED_TO_PLANT', ?, 'AVAILABLE_AT_PLANT', ?, ?
                  WHERE EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'Cancelled')`
              )
              .bind(
                newId('mov'),
                aj.jar_id,
                actor.supplierId,
                aj.customer_id,
                id,
                aj.staff_id,
                actor.userId,
                aj.jar_status,
                body.reason ?? 'Released from cancelled order',
                now,
                id
              ),
            db
              .prepare(
                `UPDATE jars
                    SET status = 'AVAILABLE_AT_PLANT',
                        current_staff_id = NULL,
                        current_order_id = NULL,
                        current_customer_id = NULL,
                        version = version + 1,
                        last_movement_at = ?,
                        updated_at = ?
                  WHERE id = ? AND supplier_id = ? AND status = ?
                    AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'Cancelled')`
              )
              .bind(now, now, aj.jar_id, actor.supplierId, aj.jar_status, id)
          );
        }
        stmts.push(
          db
            .prepare(
              `UPDATE jar_assignments
                  SET status = 'Cancelled', completed_at = ?, updated_at = ?
                WHERE id = ? AND supplier_id = ? AND status = 'Active'
                  AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'Cancelled')`
            )
            .bind(now, now, aj.assignment_id, actor.supplierId, id)
        );
      }

      // Atomically void the cancelled order's payment row (and preserve any prior paid amount as credit)
      stmts.push(
        db
          .prepare(
            `UPDATE payments
                SET amount_due_paise = 0,
                    outstanding_paise = 0,
                    credit_paise = amount_paid_paise,
                    status = CASE WHEN amount_paid_paise > 0 THEN 'Overpaid' ELSE status END,
                    updated_at = ?
              WHERE order_id = ? AND supplier_id = ?
                AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'Cancelled')`
          )
          .bind(now, id, actor.supplierId, id),
        db
          .prepare(
            `UPDATE orders
                SET payment_status = 'Overpaid',
                    updated_at = ?
              WHERE id = ? AND supplier_id = ? AND status = 'Cancelled'
                AND EXISTS (SELECT 1 FROM payments WHERE order_id = ? AND supplier_id = ? AND amount_paid_paise > 0)`
          )
          .bind(now, id, actor.supplierId, id, actor.supplierId)
      );
    }

    const batchRes = await db.batch(stmts);
    if (Number(batchRes[0]?.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Order status was changed concurrently. Refresh and retry.');
    }

    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: 'ORDER_STATUS_TRANSITION',
      entityType: 'order',
      entityId: id,
      before: { status: order.status },
      after: { status: body.toStatus },
      reason: body.reason ?? null,
    });

    const updated = await db
      .prepare(`SELECT id, order_code, status, failure_reason, version, updated_at FROM orders WHERE id = ?`)
      .bind(id)
      .first();

    return okJson({ order: updated }, requestId);
  });
