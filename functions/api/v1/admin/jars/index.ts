import { generateOpaqueQrToken, sha256Hex } from '../../../../lib/crypto';
import type { Env } from '../../../../lib/env';
import { okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../lib/idempotency';
import { newId, nowIso } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { createJarsSchema } from '../../../../lib/validation';

// #45 POST /api/v1/admin/jars
// Generates 128-bit CSPRNG opaque tokens returned ONCE; stores SHA-256 hash ONLY in D1!
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const idemKey = requireIdempotencyKey(context.request);
    const body = createJarsSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = 'POST:/api/v1/admin/jars';
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const now = nowIso();
    const settings = await db
      .prepare(`SELECT next_jar_seq FROM supplier_settings WHERE supplier_id = ?`)
      .bind(actor.supplierId)
      .first<{ next_jar_seq: number }>();
    const startSeq = Number(settings?.next_jar_seq ?? 1);

    const stmts: D1PreparedStatement[] = [
      db
        .prepare(`UPDATE supplier_settings SET next_jar_seq = next_jar_seq + ?, updated_at = ? WHERE supplier_id = ?`)
        .bind(body.count, now, actor.supplierId),
    ];

    const created: Array<{ id: string; labelCode: string; qrTokenOnce: string; status: string }> = [];

    for (let i = 0; i < body.count; i++) {
      const seqNum = startSeq + i;
      const labelCode = `JAR-${String(seqNum).padStart(6, '0')}`;
      const jarId = newId('jar');
      const rawToken = generateOpaqueQrToken();
      const tokenHash = await sha256Hex(rawToken);
      const movId = newId('mov');

      stmts.push(
        db
          .prepare(
            `INSERT INTO jars
               (id, label_code, qr_token_hash, qr_token_version, supplier_id, status,
                current_customer_id, current_order_id, current_staff_id, version, notes,
                registered_at, last_movement_at, created_at, updated_at)
             VALUES (?, ?, ?, 1, ?, 'AVAILABLE_AT_PLANT', NULL, NULL, NULL, 1, ?, ?, ?, ?, ?)`
          )
          .bind(jarId, labelCode, tokenHash, actor.supplierId, body.notes ?? null, now, now, now, now),
        db
          .prepare(
            `INSERT INTO jar_movements
               (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
                movement_type, previous_status, new_status, notes, idempotency_key, created_at)
             VALUES (?, ?, ?, NULL, NULL, NULL, ?, 'REGISTERED', 'AVAILABLE_AT_PLANT', 'AVAILABLE_AT_PLANT', ?, ?, ?)`
          )
          .bind(movId, jarId, actor.supplierId, actor.userId, body.notes ?? 'New jar registered', `${idemKey}:${i}`, now)
      );

      created.push({ id: jarId, labelCode, qrTokenOnce: rawToken, status: 'AVAILABLE_AT_PLANT' });
    }

    await db.batch(stmts);

    const payload = { ok: true, data: { jars: created }, meta: { requestId } };
    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
