import type { Env } from '../../lib/env';
import { errorJson, getRequestId, okJson } from '../../lib/http';
import { nowIso } from '../../lib/ids';

// #1 GET /api/v1/health
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const requestId = getRequestId(context, context.request);
  try {
    await context.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return okJson({ status: 'ok', db: 'ok', serverTime: nowIso() }, requestId, 200);
  } catch {
    return errorJson(503, 'DB_UNAVAILABLE', 'Database health check failed', requestId);
  }
};
