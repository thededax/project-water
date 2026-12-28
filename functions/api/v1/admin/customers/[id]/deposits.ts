import { buildAuditStmt, computeIpHash } from '../../../../../lib/audit';
import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../../lib/idempotency';
import { newId, nowIso } from '../../../../../lib/ids';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { createDepositEntrySchema } from '../../../../../lib/validation';

// #16 POST /api/v1/admin/customers/:id/deposits
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const idemKey = requireIdempotencyKey(context.request);
    const rawBody = await readJsonBody(context.request);
    const body = createDepositEntrySchema.parse(rawBody);
    const db = context.env.DB;

    const scope = `POST:/api/v1/admin/customers/${id}/deposits`;
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const cust = assertFound(
      await db
        .prepare(`SELECT id, deposit_balance_paise FROM customers WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; deposit_balance_paise: number }>(),
      'Customer not found'
    );

    // SEC-03: Verify optional jarId belongs to the same supplier tenant
    if (body.jarId) {
      assertFound(
        await db.prepare(`SELECT id FROM jars WHERE id = ? AND supplier_id = ?`).bind(body.jarId, actor.supplierId).first(),
        'Jar not found'
      );
    }

    let signedDelta = body.amountPaise;
    if (body.entryType === 'DEPOSIT_REFUNDED' || body.entryType === 'DAMAGE_DEDUCTION') {
      signedDelta = -body.amountPaise;
    } else if (body.entryType === 'DEPOSIT_ADJUSTMENT' && body.signedNegative) {
      signedDelta = -body.amountPaise;
    }

    if (signedDelta < 0 && cust.deposit_balance_paise + signedDelta < 0) {
      throw new ApiError(422, 'INSUFFICIENT_DEPOSIT_BALANCE', 'Refund/deduction exceeds customer deposit balance.');
    }

    const entryId = newId('dep');
    const now = nowIso();
    const ipHash = await computeIpHash(context.request, context.env);

    const results = await db.batch([
      db
        .prepare(
          `UPDATE customers
              SET deposit_balance_paise = deposit_balance_paise + ?,
                  updated_at = ?
            WHERE id = ? AND supplier_id = ? AND (deposit_balance_paise + ?) >= 0`
        )
        .bind(signedDelta, now, id, actor.supplierId, signedDelta),
      db
        .prepare(
          `INSERT INTO deposit_ledger
             (id, supplier_id, customer_id, jar_id, entry_type, signed_delta_paise, method, reference, note,
              recorded_by_user_id, idempotency_key, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE EXISTS (SELECT 1 FROM customers WHERE id = ? AND supplier_id = ?)`
        )
        .bind(
          entryId,
          actor.supplierId,
          id,
          body.jarId ?? null,
          body.entryType,
          signedDelta,
          body.method,
          body.reference ?? null,
          body.note ?? null,
          actor.userId,
          idemKey,
          now,
          id,
          actor.supplierId
        ),
      buildAuditStmt(db, {
        supplierId: actor.supplierId,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: `DEPOSIT_${body.entryType}`,
        entityType: 'customer',
        entityId: id,
        before: { depositBalancePaise: cust.deposit_balance_paise },
        after: { entryId, signedDeltaPaise: signedDelta, method: body.method, reference: body.reference ?? null },
        reason: body.note ?? null,
        ipHash,
        requestId,
      }),
    ]);

    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      throw new ApiError(422, 'INSUFFICIENT_DEPOSIT_BALANCE', 'Could not apply deposit mutation due to balance constraint.');
    }

    const updated = await db
      .prepare(`SELECT deposit_balance_paise FROM customers WHERE id = ? AND supplier_id = ?`)
      .bind(id, actor.supplierId)
      .first<{ deposit_balance_paise: number }>();

    const payload = {
      ok: true,
      data: {
        entry: {
          id: entryId,
          customerId: id,
          jarId: body.jarId ?? null,
          entryType: body.entryType,
          signedDeltaPaise: signedDelta,
          method: body.method,
          reference: body.reference ?? null,
          note: body.note ?? null,
          createdAt: now,
        },
        depositBalancePaise: Number(updated?.deposit_balance_paise ?? cust.deposit_balance_paise + signedDelta),
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
