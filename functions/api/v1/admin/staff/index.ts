import { writeAudit } from '../../../../lib/audit';
import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { newId, nowIso } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { createStaffSchema } from '../../../../lib/validation';

// #17 GET /api/v1/admin/staff
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const url = new URL(context.request.url);
    const status = url.searchParams.get('status')?.trim() ?? '';
    const db = context.env.DB;

    const where = ['ds.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];
    if (status) {
      where.push('ds.status = ?');
      params.push(status);
    }

    const res = await db
      .prepare(
        `SELECT ds.id, ds.user_id, ds.pre_authorized_email, ds.name, ds.mobile, ds.vehicle_number, ds.status, ds.created_at,
                (SELECT COUNT(*) FROM jars j WHERE j.supplier_id = ds.supplier_id AND j.current_staff_id = ds.id AND j.status = 'ASSIGNED_TO_DELIVERY_STAFF') AS custody_count
           FROM delivery_staff ds
          WHERE ${where.join(' AND ')}
          ORDER BY ds.name ASC`
      )
      .bind(...params)
      .all<Record<string, unknown>>();

    const areaRows = await db
      .prepare(
        `SELECT ssa.staff_id, sa.id AS area_id, sa.locality, sa.pincode
           FROM staff_service_areas ssa
           JOIN service_areas sa ON sa.id = ssa.service_area_id
          WHERE ssa.supplier_id = ?`
      )
      .bind(actor.supplierId)
      .all<{ staff_id: string; area_id: string; locality: string; pincode: string }>();

    const areasByStaff = new Map<string, Array<{ id: string; locality: string; pincode: string }>>();
    for (const row of areaRows.results) {
      const list = areasByStaff.get(row.staff_id) ?? [];
      list.push({ id: row.area_id, locality: row.locality, pincode: row.pincode });
      areasByStaff.set(row.staff_id, list);
    }

    const items = res.results.map((r) => ({
      id: r.id,
      userId: r.user_id,
      preAuthorizedEmail: r.pre_authorized_email,
      name: r.name,
      mobile: r.mobile,
      vehicleNumber: r.vehicle_number,
      status: r.status,
      custodyCount: Number(r.custody_count ?? 0),
      serviceAreas: areasByStaff.get(String(r.id)) ?? [],
      createdAt: r.created_at,
    }));

    return okJson({ items }, requestId);
  });

// #18 POST /api/v1/admin/staff
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const body = createStaffSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;
    const email = body.email.toLowerCase();

    for (const areaId of body.serviceAreaIds) {
      const exists = await db
        .prepare(`SELECT id FROM service_areas WHERE id = ? AND supplier_id = ?`)
        .bind(areaId, actor.supplierId)
        .first();
      if (!exists) {
        throw new ApiError(400, 'INVALID_SERVICE_AREA', `Invalid service area: ${areaId}`);
      }
    }

    const id = newId('stf');
    const now = nowIso();
    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO delivery_staff
             (id, supplier_id, user_id, pre_authorized_email, name, mobile, vehicle_number, status, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?, ?, ?, 'Active', ?, ?)`
        )
        .bind(id, actor.supplierId, email, body.name, body.mobile, body.vehicleNumber ?? null, now, now),
    ];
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

    await db.batch(stmts);
    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: 'STAFF_CREATED',
      entityType: 'delivery_staff',
      entityId: id,
      after: { ...body, email },
    });

    return okJson(
      {
        staff: {
          id,
          preAuthorizedEmail: email,
          name: body.name,
          mobile: body.mobile,
          vehicleNumber: body.vehicleNumber ?? null,
          serviceAreaIds: [...new Set(body.serviceAreaIds)],
          status: 'Active',
        },
      },
      requestId,
      201
    );
  });
