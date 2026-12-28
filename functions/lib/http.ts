import type { ZodError } from 'zod';

export const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getRequestId(context: { data?: Record<string, unknown> }, request?: Request): string {
  const fromData = context.data?.requestId;
  if (typeof fromData === 'string' && fromData.length > 0) return fromData;
  const fromHeader = request?.headers.get('x-request-id');
  if (fromHeader && /^[A-Za-z0-9_-]{8,64}$/.test(fromHeader)) return fromHeader;
  return crypto.randomUUID();
}

export function okJson(data: unknown, requestId: string, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
    'cache-control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  }
  return new Response(JSON.stringify({ ok: true, data, meta: { requestId } }), { status, headers });
}

export function errorJson(
  status: number,
  code: string,
  message: string,
  requestId: string,
  details?: unknown
): Response {
  const errPayload: Record<string, unknown> = { code, message };
  if (details !== undefined) errPayload.details = details;
  return new Response(
    JSON.stringify({ ok: false, error: errPayload, meta: { requestId } }),
    {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'x-request-id': requestId,
        'cache-control': 'no-store',
      },
    }
  );
}

export function handleError(err: unknown, requestId: string): Response {
  if (err instanceof ApiError) {
    return errorJson(err.status, err.code, err.message, requestId, err.details);
  }
  if (isZodError(err)) {
    return errorJson(400, 'VALIDATION_ERROR', 'Invalid request payload', requestId, err.flatten());
  }
  if (isUniqueConstraintError(err)) {
    return errorJson(409, 'CONFLICT', 'Resource already exists or violates a unique constraint', requestId);
  }
  const errName = err instanceof Error ? err.name : 'UnknownError';
  console.error(JSON.stringify({ level: 'error', requestId, errName }));
  return errorJson(500, 'INTERNAL_ERROR', 'An unexpected error occurred', requestId);
}

function isZodError(err: unknown): err is ZodError {
  return Boolean(err && typeof err === 'object' && 'flatten' in err && (err as { name?: string }).name === 'ZodError');
}

export function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('UNIQUE constraint failed') || msg.includes('SQLITE_CONSTRAINT_UNIQUE');
}

export function isConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('CONSTRAINT') || msg.includes('append-only') || msg.includes('immutable');
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_BODY_BYTES) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 64 KB limit');
    }
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 64 KB limit');
  }
  if (!text.trim()) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Request body is required');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }
}

export function requireIdempotencyKey(request: Request): string {
  const key = request.headers.get('idempotency-key')?.trim();
  if (!key || key.length < 8 || key.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new ApiError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'A valid Idempotency-Key header is required');
  }
  return key;
}

export function getOptionalIdempotencyKey(request: Request): string | null {
  const key = request.headers.get('idempotency-key')?.trim();
  if (!key) return null;
  if (key.length < 8 || key.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Invalid Idempotency-Key header format');
  }
  return key;
}

export function parseLimit(raw: string | null, defaultLimit = 25, maxLimit = 100): number {
  if (!raw) return defaultLimit;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'limit must be a positive integer');
  }
  return Math.min(n, maxLimit);
}

export async function withApi<E extends Record<string, unknown>>(
  request: Request,
  context: { data?: Record<string, unknown> },
  handler: (requestId: string) => Promise<Response>,
  _env?: E
): Promise<Response> {
  const requestId = getRequestId(context, request);
  try {
    return await handler(requestId);
  } catch (err) {
    return handleError(err, requestId);
  }
}
