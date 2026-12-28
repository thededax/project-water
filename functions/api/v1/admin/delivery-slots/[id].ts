import type { Env } from '../../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso } from '../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../lib/rbac';
import { patchSlotSchema } from '../../../../lib/validation';

// #11 PATCH /api/v1/admin/delivery-slots/:id
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = patchSlotSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    assertFound(
      await db.prepare(`SELECT id FROM delivery_slots WHERE id = ? AND supplier_id = ?`).bind(id, actor.supplierId).first(),
      'Delivery slot not found'
    );

    await db
      .prepare(
        `UPDATE delivery_slots
            SET label = COALESCE(?, label),
                time_range = COALESCE(?, time_range),
                sort_order = COALESCE(?, sort_order),
                status = COALESCE(?, status),
                updated_at = ?
          WHERE id = ? AND supplier_id = ?`
      )
      .bind(body.label ?? null, body.timeRange ?? null, body.sortOrder ?? null, body.status ?? null, nowIso(), id, actor.supplierId)
      .run();

    const updated = await db
      .prepare(`SELECT id, code, label, time_range, sort_order, status FROM delivery_slots WHERE id = ? AND supplier_id = ?`)
      .bind(id, actor.supplierId)
      .first();

    return okJson({ slot: updated }, requestId);
  });
