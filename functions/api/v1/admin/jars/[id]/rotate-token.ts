import { buildAuditStmt, computeIpHash } from '../../../../../lib/audit';
import { generateOpaqueQrToken, sha256Hex } from '../../../../../lib/crypto';
import type { Env } from '../../../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { newId, nowIso } from '../../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { rotateJarTokenSchema } from '../../../../../lib/validation';

// #47 POST /api/v1/admin/jars/:id/rotate-token
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = rotateJarTokenSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const jar = assertFound(
      await db
        .prepare(`SELECT id, label_code, status, qr_token_version FROM jars WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; label_code: string; status: string; qr_token_version: number }>(),
      'Jar not found'
    );

    const newRawToken = generateOpaqueQrToken();
    const newHash = await sha256Hex(newRawToken);
    const nextVersion = jar.qr_token_version + 1;
    const now = nowIso();
    const ipHash = await computeIpHash(context.request, context.env);

    await db.batch([
      db
        .prepare(
          `UPDATE jars
              SET qr_token_hash = ?,
                  qr_token_version = ?,
                  version = version + 1,
                  last_movement_at = ?,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ?`
        )
        .bind(newHash, nextVersion, now, now, jar.id, actor.supplierId),
      db
        .prepare(
          `INSERT INTO jar_movements
             (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
              movement_type, previous_status, new_status, notes, created_at)
           VALUES (?, ?, ?, NULL, NULL, NULL, ?, 'TOKEN_ROTATED', ?, ?, ?, ?)`
        )
        .bind(newId('mov'), jar.id, actor.supplierId, actor.userId, jar.status, jar.status, body.reason, now),
      buildAuditStmt(db, {
        supplierId: actor.supplierId,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'QR_TOKEN_ROTATED',
        entityType: 'jar',
        entityId: jar.id,
        before: { qrTokenVersion: jar.qr_token_version },
        after: { qrTokenVersion: nextVersion },
        reason: body.reason,
        ipHash,
        requestId,
      }),
    ]);

    return okJson(
      {
        jar: {
          id: jar.id,
          labelCode: jar.label_code,
          qrTokenVersion: nextVersion,
          qrTokenOnce: newRawToken,
        },
      },
      requestId
    );
  });
