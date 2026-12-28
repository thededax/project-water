import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { newId, nowIso } from '../../../../../lib/ids';
import { JAR_ALLOWED_TRANSITIONS, movementTypeForTransition, sanitizeJarRow, type JarStatus } from '../../../../../lib/jars';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { jarTransitionSchema } from '../../../../../lib/validation';

// #48 POST /api/v1/admin/jars/:id/transition
// Logs INSPECTION_PASSED (never mislabelled RETURNED_TO_PLANT) when UNDER_INSPECTION -> AVAILABLE_AT_PLANT!
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = jarTransitionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const jar = assertFound(
      await db
        .prepare(`SELECT * FROM jars WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{
          id: string;
          label_code: string;
          status: JarStatus;
          current_customer_id: string | null;
          current_order_id: string | null;
          current_staff_id: string | null;
        }>(),
      'Jar not found'
    );

    const allowed = JAR_ALLOWED_TRANSITIONS[jar.status] ?? [];
    if (!allowed.includes(body.toStatus)) {
      throw new ApiError(422, 'INVALID_TRANSITION', `Cannot transition jar from ${jar.status} to ${body.toStatus}.`);
    }

    if ((body.toStatus === 'DAMAGED' || body.toStatus === 'MISSING' || body.toStatus === 'RETIRED') && !body.notes) {
      throw new ApiError(400, 'REASON_REQUIRED', `Notes/reason is required when marking a jar ${body.toStatus}.`);
    }

    const movementType = movementTypeForTransition(jar.status, body.toStatus);
    const now = nowIso();
    const movId = newId('mov');
    const clearCustody = ['AVAILABLE_AT_PLANT', 'RETURNED_TO_PLANT', 'UNDER_INSPECTION', 'DAMAGED', 'RETIRED'].includes(body.toStatus);

    const results = await db.batch([
      db
        .prepare(
          `UPDATE jars
              SET status = ?,
                  current_customer_id = CASE WHEN ? THEN NULL ELSE current_customer_id END,
                  current_order_id = CASE WHEN ? THEN NULL ELSE current_order_id END,
                  current_staff_id = CASE WHEN ? THEN NULL ELSE current_staff_id END,
                  notes = COALESCE(?, notes),
                  version = version + 1,
                  last_movement_at = ?,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND status = ?`
        )
        .bind(
          body.toStatus,
          clearCustody ? 1 : 0,
          clearCustody ? 1 : 0,
          clearCustody ? 1 : 0,
          body.notes ?? null,
          now,
          now,
          jar.id,
          actor.supplierId,
          jar.status
        ),
      db
        .prepare(
          `INSERT INTO jar_movements
             (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
              movement_type, previous_status, new_status, notes, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE EXISTS (SELECT 1 FROM jars WHERE id = ? AND status = ?)`
        )
        .bind(
          movId,
          jar.id,
          actor.supplierId,
          jar.current_customer_id,
          jar.current_order_id,
          jar.current_staff_id,
          actor.userId,
          movementType,
          jar.status,
          body.toStatus,
          body.notes ?? null,
          now,
          jar.id,
          body.toStatus
        ),
      db
        .prepare(
          `UPDATE jar_assignments
              SET status = 'Cancelled', completed_at = ?, updated_at = ?
            WHERE jar_id = ? AND status = 'Active' AND ? = 1`
        )
        .bind(now, now, jar.id, clearCustody ? 1 : 0),
    ]);

    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Jar state changed concurrently. Refresh and retry.');
    }

    const [updatedJar, movement] = await Promise.all([
      db.prepare(`SELECT id, label_code, qr_token_version, status, current_customer_id, current_order_id, current_staff_id, notes, last_movement_at FROM jars WHERE id = ?`).bind(jar.id).first<Record<string, unknown>>(),
      db.prepare(`SELECT * FROM jar_movements WHERE id = ?`).bind(movId).first(),
    ]);

    return okJson({ jar: updatedJar ? sanitizeJarRow(updatedJar) : null, movement }, requestId);
  });
