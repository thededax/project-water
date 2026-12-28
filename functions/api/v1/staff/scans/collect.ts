import type { Env } from '../../../../lib/env';
import { okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../lib/idempotency';
import { executeCollectScan } from '../../../../lib/jars';
import { enforceScanRateLimit } from '../../../../lib/rate-limit';
import { requireStaff, resolveActor } from '../../../../lib/rbac';
import { scanActionSchema } from '../../../../lib/validation';

// #51 POST /api/v1/staff/scans/collect
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const idemKey = requireIdempotencyKey(context.request);
    const body = scanActionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = 'POST:/api/v1/staff/scans/collect';
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    await enforceScanRateLimit(db, actor.userId);

    const outcome = await executeCollectScan(db, {
      supplierId: actor.supplierId,
      staffId,
      actorUserId: actor.userId,
      orderId: body.orderId,
      code: body.code,
      source: body.source ?? 'ONLINE',
      idempotencyKey: idemKey,
      clientScannedAt: body.clientScannedAt,
    });

    const payload = { ok: true, data: outcome, meta: { requestId } };
    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 200, payload);
    return okJson(outcome, requestId);
  });
