import type { Env } from '../lib/env';
import { errorJson, getRequestId } from '../lib/http';

// QA-01 / SEC-01: Catch-all for unmatched /api/* routes so they return 404 JSON instead of SPA index.html
export const onRequest: PagesFunction<Env> = async (context) => {
  const requestId = getRequestId(context, context.request);
  return errorJson(404, 'NOT_FOUND', 'API route not found.', requestId);
};
