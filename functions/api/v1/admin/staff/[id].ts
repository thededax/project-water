import { writeAudit } from '../../../../lib/audit';
import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso } from '../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../lib/rbac';
import { patchStaffSchema } from '../../../../lib/validation';

// #19 PATCH /api/v1/admin/staff/:id
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = patchStaffSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const before = assertFound(
      await db.prepare(`SELECT * FROM delivery_staff WHERE id = ? AND supplier_id = ?`).bind(id, actor.supplierId).first(),
      'Delivery staff member not found'
    );

    const now = nowIso();
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE delivery_staff
              SET name = COALESCE(?, name),
                  mobile = COALESCE(?, mobile),
                  vehicle_number = CASE WHEN ? THEN ? ELSE vehicle_number END,
                  status = COALESCE(?, status),
                  updated_at = ?
            WHERE id = ? AND supplier_id = ?`
        )
        .bind(
          body.name ?? null,
          body.mobile ?? null,
          body.vehicleNumber !== undefined ? 1 : 0,
          body.vehicleNumber ?? null,
          body.status ?? null,
          now,
          id,
          actor.supplierId
        ),
    ];

    if (body.serviceAreaIds !== undefined) {
      for (const areaId of body.serviceAreaIds) {
        const exists = await db
          .prepare(`SELECT id FROM service_areas WHERE id = ? AND supplier_id = ?`)
          .bind(areaId, actor.supplierId)
          .first();
        if (!exists) throw new ApiError(400, 'INVALID_SERVICE_AREA', `Invalid service area: ${areaId}`);
      }
      stmts.push(
        db.prepare(`DELETE FROM staff_service_areas WHERE staff_id = ? AND supplier_id = ?`).bind(id, actor.supplierId)
      );
      for (const areaId of new Set(body.serviceAreaIds)) {
        stmts.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO staff_service_areas (staff_id, service_area_id, supplier_id, created_at)
               VALUES (?, ?, ?, ?)`
            )
            .bind(id, areaId, actor.supplierId, now)
        );
      }
    }

    await db.batch(stmts);
    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: 'STAFF_UPDATED',
      entityType: 'delivery_staff',
      entityId: id,
      before,
      after: body,
    });

    const updated = await db
      .prepare(`SELECT id, user_id, pre_authorized_email, name, mobile, vehicle_number, status FROM delivery_staff WHERE id = ? AND supplier_id = ?`)
      .bind(id, actor.supplierId)
      .first();

    return okJson({ staff: updated }, requestId);
  });
