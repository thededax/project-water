import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { newId, nowIso } from '../../../../../lib/ids';
import { sanitizeJarRow } from '../../../../../lib/jars';
import { assertFound, requireCustomer, resolveActor } from '../../../../../lib/rbac';
import { requestPickupSchema } from '../../../../../lib/validation';

// #49 POST /api/v1/customer/jars/:id/request-pickup
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const customerId = requireCustomer(actor);
    const id = String(context.params.id ?? '').trim();

    let body: { note?: string } = {};
    try {
      body = requestPickupSchema.parse(await readJsonBody(context.request));
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Request body is required')) throw e;
    }

    const db = context.env.DB;
    const jar = assertFound(
      await db
        .prepare(`SELECT id, label_code, status, current_customer_id FROM jars WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; label_code: string; status: string; current_customer_id: string | null }>(),
      'Jar not found'
    );
    if (jar.current_customer_id !== customerId) {
      assertFound(null, 'Jar not found');
    }
    if (jar.status !== 'WITH_CUSTOMER') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Only active jars with customer can request empty pickup (current: ${jar.status}).`);
    }

    const now = nowIso();
    const movId = newId('mov');
    const notifId = newId('notif');

    const results = await db.batch([
      db
        .prepare(
          `UPDATE jars
              SET status = 'EMPTY_AWAITING_COLLECTION',
                  version = version + 1,
                  last_movement_at = ?,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND current_customer_id = ? AND status = 'WITH_CUSTOMER'`
        )
        .bind(now, now, jar.id, actor.supplierId, customerId),
      db
        .prepare(
          `INSERT INTO jar_movements
             (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
              movement_type, previous_status, new_status, notes, created_at)
           VALUES (?, ?, ?, ?, NULL, NULL, ?, 'MARKED_EMPTY_AWAITING_PICKUP', 'WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION', ?, ?)`
        )
        .bind(movId, jar.id, actor.supplierId, customerId, actor.userId, body.note ?? 'Customer requested empty jar pickup', now),
      db
        .prepare(
          `INSERT INTO notifications
             (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
           VALUES (?, ?, NULL, ?, 'PICKUP_REQUEST', 'Empty jar pickup requested', ?, 'jar', ?, 0, ?)`
        )
        .bind(notifId, actor.supplierId, customerId, `${actor.name} marked ${jar.label_code} empty and ready for pickup.`, jar.id, now),
    ]);

    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Jar status changed concurrently.');
    }

    const updatedJar = await db
      .prepare(`SELECT id, label_code, status, last_movement_at FROM jars WHERE id = ?`)
      .bind(jar.id)
      .first<Record<string, unknown>>();

    return okJson(
      {
        jar: updatedJar ? sanitizeJarRow(updatedJar) : null,
        notification: { id: notifId, category: 'PICKUP_REQUEST', title: 'Empty jar pickup requested' },
      },
      requestId
    );
  });
