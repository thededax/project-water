import type { Env } from '../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../lib/idempotency';
import { executeCollectScan, executeDeliverScan } from '../../../lib/jars';
import { requireStaff, resolveActor } from '../../../lib/rbac';
import { syncScansSchema } from '../../../lib/validation';

// #52 POST /api/v1/scans/sync (sequential replay preserving CONFLICT / DUPLICATE / FAILED per item!)
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor);
    const body = syncScansSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const results: Array<{
      idempotencyKey: string;
      status: 'SYNCED' | 'DUPLICATE' | 'CONFLICT' | 'FAILED';
      code: string;
      message: string;
    }> = [];

    for (const item of body.items) {
      const scope = item.mode === 'DELIVER' ? 'POST:/api/v1/staff/scans/deliver' : 'POST:/api/v1/staff/scans/collect';
      const reqHash = await hashRequestBody({
        orderId: item.orderId,
        code: item.code,
        ...(item.source ? { source: item.source } : {}),
        ...(item.clientScannedAt ? { clientScannedAt: item.clientScannedAt } : {}),
      });
      try {
        const cached = await checkIdempotency(db, scope, actor.userId, item.idempotencyKey, reqHash);
        if (cached) {
          results.push({
            idempotencyKey: item.idempotencyKey,
            status: 'DUPLICATE',
            code: 'ALREADY_SYNCED',
            message: 'Scan was already synced previously.',
          });
          continue;
        }

        const outcome =
          item.mode === 'DELIVER'
            ? await executeDeliverScan(db, {
                supplierId: actor.supplierId,
                staffId,
                actorUserId: actor.userId,
                orderId: item.orderId,
                code: item.code,
                source: item.source ?? 'OFFLINE_SYNC',
                idempotencyKey: item.idempotencyKey,
                clientScannedAt: item.clientScannedAt,
              })
            : await executeCollectScan(db, {
                supplierId: actor.supplierId,
                staffId,
                actorUserId: actor.userId,
                orderId: item.orderId,
                code: item.code,
                source: item.source ?? 'OFFLINE_SYNC',
                idempotencyKey: item.idempotencyKey,
                clientScannedAt: item.clientScannedAt,
              });

        await saveIdempotency(db, scope, actor.userId, item.idempotencyKey, reqHash, 200, {
          ok: true,
          data: outcome,
          meta: { requestId },
        });
        results.push({
          idempotencyKey: item.idempotencyKey,
          status: 'SYNCED',
          code: outcome.result,
          message: outcome.message,
        });
      } catch (err) {
        if (err instanceof ApiError) {
          const isConflict = err.status === 409 || err.status === 422;
          results.push({
            idempotencyKey: item.idempotencyKey,
            status: isConflict ? 'CONFLICT' : 'FAILED',
            code: err.code,
            message: err.message,
          });
        } else {
          results.push({
            idempotencyKey: item.idempotencyKey,
            status: 'FAILED',
            code: 'INTERNAL_ERROR',
            message: 'Failed to sync scan item.',
          });
        }
      }
    }

    return okJson({ results }, requestId);
  });
