import type { Env } from '../../../../../lib/env';
import { ApiError, isUniqueConstraintError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../../lib/idempotency';
import { newId, nowIso } from '../../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { assignOrderSchema } from '../../../../../lib/validation';

// #25 POST /api/v1/admin/orders/:id/assign
// STRICT: Enforces existingActive + newJarIds <= order.quantity (fixes ORD-1005 3-for-2 bug!).
// Keeps status at 'Preparing' unless startNow === true.
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const idemKey = requireIdempotencyKey(context.request);
    const body = assignOrderSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = `POST:/api/v1/admin/orders/${id}/assign`;
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const order = assertFound(
      await db
        .prepare(`SELECT id, customer_id, quantity, status FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; customer_id: string; quantity: number; status: string }>(),
      'Order not found'
    );

    if (order.status === 'Delivered' || order.status === 'Cancelled') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Cannot assign staff/jars to a ${order.status} order.`);
    }

    const staff = assertFound(
      await db
        .prepare(`SELECT id, name, status FROM delivery_staff WHERE id = ? AND supplier_id = ?`)
        .bind(body.staffId, actor.supplierId)
        .first<{ id: string; name: string; status: string }>(),
      'Delivery staff member not found'
    );
    if (staff.status !== 'Active') {
      throw new ApiError(422, 'STAFF_INACTIVE', 'Cannot assign orders to inactive/on-leave staff.');
    }

    const existingAssignRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM jar_assignments WHERE order_id = ? AND status = 'Active'`)
      .bind(id)
      .first<{ cnt: number }>();
    const existingActive = Number(existingAssignRow?.cnt ?? 0);
    const newJarIds = [...new Set(body.jarIds ?? [])];

    if (existingActive + newJarIds.length > order.quantity) {
      throw new ApiError(
        422,
        'OVER_ASSIGNMENT',
        `Cannot assign ${existingActive + newJarIds.length} jars to an order requiring ${order.quantity}.`
      );
    }

    // QA-02: Pre-validate ALL selected jars exist, belong to supplier, and are assignable BEFORE building batch
    if (newJarIds.length > 0) {
      const ph = newJarIds.map(() => '?').join(', ');
      const foundJars = await db
        .prepare(`SELECT id, status FROM jars WHERE supplier_id = ? AND id IN (${ph})`)
        .bind(actor.supplierId, ...newJarIds)
        .all<{ id: string; status: string }>();

      const jarMap = new Map(foundJars.results.map((j) => [j.id, j.status]));
      for (const jId of newJarIds) {
        const st = jarMap.get(jId);
        if (!st) {
          throw new ApiError(404, 'NOT_FOUND', `Jar ${jId} not found.`);
        }
        if (st !== 'AVAILABLE_AT_PLANT' && st !== 'RESERVED_FOR_DELIVERY') {
          throw new ApiError(409, 'STATE_CONFLICT', `Jar ${jId} is not available for assignment (status: ${st}).`);
        }
      }
    }

    const now = nowIso();
    const targetOrderStatus = body.startNow && existingActive + newJarIds.length === order.quantity ? 'Out for Delivery' : 'Preparing';
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE orders
              SET assigned_staff_id = ?,
                  status = ?,
                  delivery_started_at = CASE WHEN ? = 'Out for Delivery' THEN COALESCE(delivery_started_at, ?) ELSE delivery_started_at END,
                  version = version + 1,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND status NOT IN ('Delivered', 'Cancelled')`
        )
        .bind(body.staffId, targetOrderStatus, targetOrderStatus, now, now, id, actor.supplierId),
    ];

    for (const jarId of newJarIds) {
      const jaId = newId('ja');
      const movId = newId('mov');
      stmts.push(
        db
          .prepare(
            `INSERT INTO jar_assignments (id, jar_id, supplier_id, order_id, staff_id, customer_id, status, assigned_at, updated_at)
             SELECT ?, j.id, j.supplier_id, ?, ?, ?, 'Active', ?, ?
               FROM jars j
              WHERE j.id = ? AND j.supplier_id = ?
                AND j.status IN ('AVAILABLE_AT_PLANT', 'RESERVED_FOR_DELIVERY')
                AND (SELECT COUNT(*) FROM jar_assignments ja WHERE ja.order_id = ? AND ja.status = 'Active') < ?`
          )
          .bind(jaId, id, body.staffId, order.customer_id, now, now, jarId, actor.supplierId, id, order.quantity),
        db
          .prepare(
            `INSERT INTO jar_movements
               (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
                movement_type, previous_status, new_status, notes, idempotency_key, created_at)
             SELECT ?, ja.jar_id, ja.supplier_id, ja.customer_id, ja.order_id, ja.staff_id, ?,
                    'ASSIGNED_TO_STAFF', j.status, 'ASSIGNED_TO_DELIVERY_STAFF', 'Assigned to delivery order', ?, ?
               FROM jar_assignments ja
               JOIN jars j ON j.id = ja.jar_id
              WHERE ja.id = ?`
          )
          .bind(movId, actor.userId, `${idemKey}:${jarId}`, now, jaId),
        db
          .prepare(
            `UPDATE jars
                SET status = 'ASSIGNED_TO_DELIVERY_STAFF',
                    current_staff_id = ?,
                    current_order_id = ?,
                    current_customer_id = ?,
                    version = version + 1,
                    last_movement_at = ?,
                    updated_at = ?
              WHERE id = ? AND supplier_id = ?
                AND status IN ('AVAILABLE_AT_PLANT', 'RESERVED_FOR_DELIVERY')
                AND EXISTS (SELECT 1 FROM jar_assignments WHERE id = ?)`
          )
          .bind(body.staffId, id, order.customer_id, now, now, jarId, actor.supplierId, jaId)
      );
    }

    try {
      const results = await db.batch(stmts);
      if (newJarIds.length > 0) {
        for (let i = 0; i < newJarIds.length; i++) {
          const insertRes = results[1 + i * 3];
          if (Number(insertRes?.meta?.changes ?? 0) !== 1) {
            throw new ApiError(409, 'STATE_CONFLICT', `Jar ${newJarIds[i]} is not available for assignment.`);
          }
        }
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'STATE_CONFLICT', 'One or more jars are already actively assigned to another order.');
      }
      throw err;
    }

    const [updatedOrder, assignedJars] = await Promise.all([
      db.prepare(`SELECT id, order_code, status, assigned_staff_id, quantity, delivery_started_at, updated_at FROM orders WHERE id = ?`).bind(id).first(),
      db
        .prepare(
          `SELECT j.id, j.label_code, j.status
             FROM jar_assignments ja JOIN jars j ON j.id = ja.jar_id
            WHERE ja.order_id = ? AND ja.status = 'Active'
            ORDER BY j.label_code ASC`
        )
        .bind(id)
        .all(),
    ]);

    const payload = { ok: true, data: { order: updatedOrder, assignedJars: assignedJars.results }, meta: { requestId } };
    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 200, payload);
    return okJson(payload.data, requestId, 200);
  });
