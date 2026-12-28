import type { Env } from './lib/env';
import { errorJson, handleError } from './lib/http';

function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const set = new Set<string>();
  if (!raw) return set;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed && trimmed !== '*') {
      set.add(trimmed);
    }
  }
  return set;
}

function applySecurityAndCorsHeaders(response: Response, request: Request, env: Env, requestId: string): Response {
  const headers = new Headers(response.headers);
  headers.set('x-request-id', requestId);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  headers.set('permissions-policy', 'camera=(self), geolocation=(), microphone=(), payment=()');
  headers.set(
    'content-security-policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  );
  headers.set('vary', 'Origin');

  const origin = request.headers.get('origin');
  if (origin) {
    const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    if (allowed.has(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-allow-methods', 'GET, POST, PATCH, OPTIONS');
      headers.set('access-control-allow-headers', 'Authorization, Content-Type, Idempotency-Key');
      headers.set('access-control-expose-headers', 'X-Request-Id, X-Idempotent-Replay');
      headers.set('access-control-max-age', '86400');
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const incomingId = request.headers.get('x-request-id');
  const requestId = incomingId && /^[A-Za-z0-9_-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
  context.data.requestId = requestId;
  context.data.startedAt = Date.now();

  if (request.method === 'OPTIONS') {
    const origin = request.headers.get('origin');
    const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    if (origin && !allowed.has(origin)) {
      return applySecurityAndCorsHeaders(
        errorJson(403, 'CORS_ORIGIN_DENIED', 'Origin is not allowed', requestId),
        request,
        env,
        requestId
      );
    }
    return applySecurityAndCorsHeaders(new Response(null, { status: 204 }), request, env, requestId);
  }

  try {
    const response = await context.next();
    return applySecurityAndCorsHeaders(response, request, env, requestId);
  } catch (err) {
    return applySecurityAndCorsHeaders(handleError(err, requestId), request, env, requestId);
  }
};
