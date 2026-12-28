import { sha256Hex } from './crypto';
import { ApiError } from './http';
import { nowIso } from './ids';

export interface CachedIdempotencyResponse {
  statusCode: number;
  responseJson: string;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

export async function hashRequestBody(body: unknown): Promise<string> {
  return sha256Hex(canonicalStringify(body));
}

export async function checkIdempotency(
  db: D1Database,
  scope: string,
  actorUserId: string,
  key: string,
  requestHash: string
): Promise<Response | null> {
  const row = await db
    .prepare(
      `SELECT request_hash, status_code, response_json
         FROM idempotency_keys
        WHERE scope = ? AND actor_user_id = ? AND key = ?`
    )
    .bind(scope, actorUserId, key)
    .first<{ request_hash: string; status_code: number; response_json: string }>();

  if (!row) return null;

  if (row.request_hash !== requestHash) {
    throw new ApiError(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key was already used with a different request payload');
  }

  return new Response(row.response_json, {
    status: row.status_code,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-idempotent-replay': 'true',
      'cache-control': 'no-store',
    },
  });
}

export function buildSaveIdempotencyStmt(
  db: D1Database,
  scope: string,
  actorUserId: string,
  key: string,
  requestHash: string,
  statusCode: number,
  responseBody: unknown
): D1PreparedStatement {
  const now = nowIso();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  return db
    .prepare(
      `INSERT OR IGNORE INTO idempotency_keys
         (scope, key, actor_user_id, request_hash, status_code, response_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(scope, key, actorUserId, requestHash, statusCode, JSON.stringify(responseBody), now, expiresAt);
}

export async function saveIdempotency(
  db: D1Database,
  scope: string,
  actorUserId: string,
  key: string,
  requestHash: string,
  statusCode: number,
  responseBody: unknown
): Promise<void> {
  await buildSaveIdempotencyStmt(db, scope, actorUserId, key, requestHash, statusCode, responseBody).run();
  // Opportunistic bounded prune of expired keys (best-effort)
  try {
    await db
      .prepare(
        `DELETE FROM idempotency_keys
          WHERE rowid IN (SELECT rowid FROM idempotency_keys WHERE expires_at < ? LIMIT 20)`
      )
      .bind(nowIso())
      .run();
  } catch {
    // Non-fatal
  }
}
