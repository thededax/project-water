import { writeAudit } from '../../../../../lib/audit';
import type { Env } from '../../../../../lib/env';
import { ApiError, isUniqueConstraintError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../../lib/idempotency';
import { newId, normalizeUtr, nowIso } from '../../../../../lib/ids';
import { recomputePaymentAndSyncOrder } from '../../../../../lib/ledger';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { createPaymentEntrySchema } from '../../../../../lib/validation';

// #41 POST /api/v1/admin/payments/:id/entries
// Immediately Verified by Admin; recomputes balance keeping credit_paise on overpayment!
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const idemKey = requireIdempotencyKey(context.request);
    const body = createPaymentEntrySchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = `POST:/api/v1/admin/payments/${id}/entries`;
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const payment = assertFound(
      await db
        .prepare(`SELECT id, customer_id FROM payments WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; customer_id: string }>(),
      'Payment not found'
    );

    const entryId = newId('pe');
    const now = nowIso();
    const utr = normalizeUtr(body.upiUtrRef);

    try {
      await db
        .prepare(
          `INSERT INTO payment_entries
             (id, payment_id, supplier_id, customer_id, entry_type, amount_paise, method, verification_status,
              upi_utr_ref, recorded_by_user_id, verified_by_user_id, verified_at, rejection_reason, note, idempotency_key, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Verified', ?, ?, ?, ?, NULL, ?, ?, ?)`
        )
        .bind(
          entryId,
          payment.id,
          actor.supplierId,
          payment.customer_id,
          body.entryType,
          body.amountPaise,
          body.method,
          utr,
          actor.userId,
          actor.userId,
          now,
          body.note ?? null,
          idemKey,
          now
        )
        .run();
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'UTR_ALREADY_USED', 'This UPI UTR reference is already recorded.');
      }
      throw err;
    }

    const updatedPayment = await recomputePaymentAndSyncOrder(db, actor.supplierId, payment.id);

    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: `PAYMENT_${body.entryType}_RECORDED`,
      entityType: 'payment',
      entityId: payment.id,
      after: { entryId, amountPaise: body.amountPaise, method: body.method, upiUtrRef: utr, paymentStatus: updatedPayment.status },
      reason: body.note ?? null,
    });

    const payload = {
      ok: true,
      data: {
        entry: {
          id: entryId,
          paymentId: payment.id,
          entryType: body.entryType,
          amountPaise: body.amountPaise,
          method: body.method,
          verificationStatus: 'Verified',
          upiUtrRef: utr,
          note: body.note ?? null,
          createdAt: now,
        },
        payment: updatedPayment,
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
