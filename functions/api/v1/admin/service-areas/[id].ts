import type { Env } from '../../../../lib/env';
import { assertFound, requireAdmin, resolveActor } from '../../../../lib/rbac';
import { okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso } from '../../../../lib/ids';
import { patchServiceAreaSchema } from '../../../../lib/validation';

// #9 PATCH /api/v1/admin/service-areas/:id
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = patchServiceAreaSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const existing = assertFound(
      await db.prepare(`SELECT id FROM service_areas WHERE id = ? AND supplier_id = ?`).bind(id, actor.supplierId).first(),
      'Service area not found'
    );
    void existing;

    await db
      .prepare(
        `UPDATE service_areas
            SET locality = COALESCE(?, locality),
                pincode = COALESCE(?, pincode),
                status = COALESCE(?, status),
                updated_at = ?
          WHERE id = ? AND supplier_id = ?`
      )
      .bind(body.locality ?? null, body.pincode ?? null, body.status ?? null, nowIso(), id, actor.supplierId)
      .run();

    const updated = await db
      .prepare(`SELECT id, locality, pincode, status FROM service_areas WHERE id = ? AND supplier_id = ?`)
      .bind(id, actor.supplierId)
      .first();

    return okJson({ serviceArea: updated }, requestId);
  });
