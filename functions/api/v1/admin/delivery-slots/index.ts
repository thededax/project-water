import type { Env } from '../../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../../lib/http';
import { newId, nowIso } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { createSlotSchema } from '../../../../lib/validation';

// #10 POST /api/v1/admin/delivery-slots
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const body = createSlotSchema.parse(await readJsonBody(context.request));
    const id = newId('slot');
    const now = nowIso();
    const sortOrder = body.sortOrder ?? 1;

    await context.env.DB.prepare(
      `INSERT INTO delivery_slots (id, supplier_id, code, label, time_range, sort_order, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?)`
    )
      .bind(id, actor.supplierId, body.code, body.label, body.timeRange, sortOrder, now, now)
      .run();

    return okJson(
      { slot: { id, code: body.code, label: body.label, timeRange: body.timeRange, sortOrder, status: 'Active' } },
      requestId,
      201
    );
  });
