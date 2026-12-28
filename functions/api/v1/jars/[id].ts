import type { Env } from '../../../lib/env';
import { okJson, withApi } from '../../../lib/http';
import { sanitizeJarRow } from '../../../lib/jars';
import { assertFound, resolveActor } from '../../../lib/rbac';

// #46 GET /api/v1/jars/:id (never exposes qr_token_hash!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const jar = assertFound(
      await db
        .prepare(
          `SELECT j.id, j.label_code, j.qr_token_version, j.supplier_id, j.status,
                  j.current_customer_id, c.name AS customer_name,
                  j.current_order_id, j.current_staff_id, ds.name AS staff_name,
                  j.version, j.notes, j.registered_at, j.last_movement_at, j.created_at, j.updated_at
             FROM jars j
             LEFT JOIN customers c ON c.id = j.current_customer_id
             LEFT JOIN delivery_staff ds ON ds.id = j.current_staff_id
            WHERE j.id = ? AND j.supplier_id = ?`
        )
        .bind(id, actor.supplierId)
        .first<Record<string, unknown>>(),
      'Jar not found'
    );

    if (actor.role === 'CUSTOMER' && jar.current_customer_id !== actor.customerId) {
      assertFound(null, 'Jar not found');
    }
    if (actor.role === 'DELIVERY_STAFF' && jar.current_staff_id !== actor.staffId) {
      assertFound(null, 'Jar not found');
    }

    const movRes = await db
      .prepare(
        `SELECT id, jar_id, customer_id, order_id, staff_id, actor_user_id, movement_type,
                previous_status, new_status, notes, exception_ref, created_at
           FROM jar_movements
          WHERE jar_id = ? AND supplier_id = ?
          ORDER BY created_at DESC
          LIMIT 50`
      )
      .bind(id, actor.supplierId)
      .all();

    return okJson({ jar: sanitizeJarRow(jar), movements: movRes.results }, requestId);
  });
