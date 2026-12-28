import type { Env } from '../../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../../lib/http';
import { newId, nowIso } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { createServiceAreaSchema } from '../../../../lib/validation';

// #8 POST /api/v1/admin/service-areas
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const body = createServiceAreaSchema.parse(await readJsonBody(context.request));
    const id = newId('area');
    const now = nowIso();

    await context.env.DB.prepare(
      `INSERT INTO service_areas (id, supplier_id, locality, pincode, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'Active', ?, ?)`
    )
      .bind(id, actor.supplierId, body.locality, body.pincode, now, now)
      .run();

    return okJson(
      { serviceArea: { id, locality: body.locality, pincode: body.pincode, status: 'Active' } },
      requestId,
      201
    );
  });
