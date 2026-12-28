import { hmacSha256Hex } from './crypto';
import type { Env } from './env';
import { newId, nowIso } from './ids';
import type { Actor } from './rbac';

export async function computeIpHash(request: Request, env: Pick<Env, 'AUDIT_IP_SALT'>): Promise<string | null> {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const salt = env.AUDIT_IP_SALT?.trim();
  if (!ip || !salt) return null;
  return hmacSha256Hex(ip, salt);
}

export interface AuditEntryInput {
  supplierId: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ipHash?: string | null;
  requestId: string;
}

export function buildAuditStmt(db: D1Database, input: AuditEntryInput): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO audit_logs
         (id, supplier_id, actor_user_id, actor_role, action, entity_type, entity_id,
          before_json, after_json, reason, ip_hash, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      newId('aud'),
      input.supplierId,
      input.actorUserId,
      input.actorRole,
      input.action,
      input.entityType,
      input.entityId,
      input.before !== undefined ? JSON.stringify(input.before) : null,
      input.after !== undefined ? JSON.stringify(input.after) : null,
      input.reason ?? null,
      input.ipHash ?? null,
      input.requestId,
      nowIso()
    );
}

export async function writeAudit(
  db: D1Database,
  actor: Actor,
  request: Request,
  env: Pick<Env, 'AUDIT_IP_SALT'>,
  requestId: string,
  details: Omit<AuditEntryInput, 'supplierId' | 'actorUserId' | 'actorRole' | 'ipHash' | 'requestId'>
): Promise<void> {
  const ipHash = await computeIpHash(request, env);
  await buildAuditStmt(db, {
    ...details,
    supplierId: actor.supplierId,
    actorUserId: actor.userId,
    actorRole: actor.role,
    ipHash,
    requestId,
  }).run();
}
