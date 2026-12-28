import type { Env } from '../../../../lib/env';
import { okJson, withApi } from '../../../../lib/http';
import { sanitizeJarRow } from '../../../../lib/jars';
import { requireStaff, resolveActor } from '../../../../lib/rbac';

// #20 GET /api/v1/staff/me/custody
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const db = context.env.DB;

    const [jarsRes, movRes] = await Promise.all([
      db
        .prepare(
          `SELECT id, label_code, status, current_order_id, last_movement_at
             FROM jars
            WHERE supplier_id = ? AND current_staff_id = ? AND status = 'ASSIGNED_TO_DELIVERY_STAFF'
            ORDER BY label_code ASC`
        )
        .bind(actor.supplierId, staffId)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, jar_id, order_id, movement_type, previous_status, new_status, notes, created_at
             FROM jar_movements
            WHERE supplier_id = ? AND staff_id = ?
            ORDER BY created_at DESC LIMIT 30`
        )
        .bind(actor.supplierId, staffId)
        .all(),
    ]);

    return okJson(
      {
        jarsInCustody: jarsRes.results.map(sanitizeJarRow),
        recentMovements: movRes.results,
      },
      requestId
    );
  });
