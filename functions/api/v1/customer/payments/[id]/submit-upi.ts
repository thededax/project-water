import type { Env } from '../../../../../lib/env';
import { ApiError, isUniqueConstraintError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../../lib/idempotency';
import { newId, normalizeUtr, nowIso } from '../../../../../lib/ids';
import { enforcePendingUpiCap } from '../../../../../lib/rate-limit';
import { assertFound, requireCustomer, resolveActor } from '../../../../../lib/rbac';
import { submitUpiSchema } from '../../../../../lib/validation';

// #40 POST /api/v1/customer/payments/:id/submit-upi
// ZERO change to amount_paid_paise until Admin verifies! Duplicate UTR returns 409 UTR_ALREADY_USED.
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const customerId = requireCustomer(actor);
    const id = String(context.params.id ?? '').trim();
    const idemKey = requireIdempotencyKey(context.request);
    const body = submitUpiSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = `POST:/api/v1/customer/payments/${id}/submit-upi`;
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const payment = assertFound(
      await db
        .prepare(
          `SELECT p.id, p.payment_code, p.customer_id, o.status AS order_status
             FROM payments p
             LEFT JOIN orders o ON o.id = p.order_id
            WHERE p.id = ? AND p.supplier_id = ?`
        )
        .bind(id, actor.supplierId)
        .first<{ id: string; payment_code: string; customer_id: string; order_status: string | null }>(),
      'Payment not found'
    );
    if (payment.customer_id !== customerId) {
      assertFound(null, 'Payment not found');
    }
    if (payment.order_status === 'Cancelled') {
      throw new ApiError(422, 'ORDER_CANCELLED', 'Cannot submit payment for a cancelled order.');
    }

    await enforcePendingUpiCap(db, actor.supplierId, customerId);

    const utr = normalizeUtr(body.upiUtrRef)!;
    const entryId = newId('pe');
    const notifId = newId('notif');
    const now = nowIso();
    const inr = (body.amountPaise / 100).toFixed(0);

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO payment_entries
               (id, payment_id, supplier_id, customer_id, entry_type, amount_paise, method, verification_status,
                upi_utr_ref, recorded_by_user_id, verified_by_user_id, verified_at, rejection_reason, note, idempotency_key, created_at)
             VALUES (?, ?, ?, ?, 'PAYMENT', ?, 'UPI', 'Pending Verification', ?, ?, NULL, NULL, NULL, ?, ?, ?)`
          )
          .bind(entryId, payment.id, actor.supplierId, customerId, body.amountPaise, utr, actor.userId, body.note ?? null, idemKey, now),
        db
          .prepare(
            `INSERT INTO notifications
               (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
             VALUES (?, ?, NULL, ?, 'UPI_SUBMITTED', 'UPI payment submitted for verification', ?, 'payment_entry', ?, 0, ?)`
          )
          .bind(notifId, actor.supplierId, customerId, `${actor.name} submitted UTR ${utr} for ₹${inr} (${payment.payment_code}).`, entryId, now),
      ]);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ApiError(409, 'UTR_ALREADY_USED', 'This UPI UTR reference has already been submitted.');
      }
      throw err;
    }

    const payload = {
      ok: true,
      data: {
        entry: {
          id: entryId,
          paymentId: payment.id,
          entryType: 'PAYMENT',
          amountPaise: body.amountPaise,
          method: 'UPI',
          verificationStatus: 'Pending Verification',
          upiUtrRef: utr,
          note: body.note ?? null,
          createdAt: now,
        },
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
