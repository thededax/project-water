import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../lib/http';
import { nowIso } from '../../../../lib/ids';
import { assertFound, requireRole, resolveActor } from '../../../../lib/rbac';
import { skipDeliverySchema } from '../../../../lib/validation';

// #36 POST /api/v1/scheduled-deliveries/:id/skip
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const id = String(context.params.id ?? '').trim();
    try {
      skipDeliverySchema.parse(await readJsonBody(context.request));
    } catch (e) {
      // Allow empty body for convenience
      if (e instanceof ApiError && e.message === 'Request body is required') {
        // ok
      } else {
        throw e;
      }
    }
    const db = context.env.DB;

    const sd = assertFound(
      await db
        .prepare(`SELECT id, customer_id, status FROM scheduled_deliveries WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; customer_id: string; status: string }>(),
      'Scheduled delivery not found'
    );
    if (actor.role === 'CUSTOMER' && sd.customer_id !== actor.customerId) {
      assertFound(null, 'Scheduled delivery not found');
    }
    if (sd.status !== 'Scheduled') {
      throw new ApiError(422, 'INVALID_TRANSITION', `Cannot skip delivery with status ${sd.status}.`);
    }

    const res = await db
      .prepare(
        `UPDATE scheduled_deliveries
            SET status = 'Skipped', updated_at = ?
          WHERE id = ? AND supplier_id = ? AND status = 'Scheduled'`
      )
      .bind(nowIso(), id, actor.supplierId)
      .run();
    if (Number(res.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'STATE_CONFLICT', 'Delivery status changed concurrently.');
    }

    const updated = await db.prepare(`SELECT * FROM scheduled_deliveries WHERE id = ?`).bind(id).first();
    return okJson({ scheduledDelivery: updated }, requestId);
  });
