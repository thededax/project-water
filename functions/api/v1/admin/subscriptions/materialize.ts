import type { Env } from '../../../../lib/env';
import { ApiError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../lib/idempotency';
import { todayDateIST } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { materializeDueDeliveries } from '../../../../lib/subscriptions';
import { materializeSchema } from '../../../../lib/validation';

// #37 POST /api/v1/admin/subscriptions/materialize
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const idemKey = requireIdempotencyKey(context.request);

    let body: { targetDate?: string; extendHorizon?: boolean } = {};
    try {
      body = materializeSchema.parse(await readJsonBody(context.request));
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Request body is required')) throw e;
    }

    const db = context.env.DB;
    const scope = 'POST:/api/v1/admin/subscriptions/materialize';
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const targetDate = body.targetDate ?? todayDateIST();
    const result = await materializeDueDeliveries(db, actor.supplierId, targetDate, body.extendHorizon ?? true);
    const payload = { ok: true, data: result, meta: { requestId } };
    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 200, payload);
    return okJson(result, requestId);
  });
