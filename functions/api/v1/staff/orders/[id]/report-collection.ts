import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../../../lib/idempotency';
import { newId, normalizeUtr, nowIso } from '../../../../../lib/ids';
import { assertFound, requireStaff, resolveActor } from '../../../../../lib/rbac';
import { reportCollectionSchema } from '../../../../../lib/validation';

// #59 POST /api/v1/staff/orders/:id/report-collection (DEC-06)
// CRITICAL INVARIANT: Creates a Pending Verification entry + Admin COLLECTION_REPORTED notification
// with ZERO change to payments.amount_paid_paise, outstanding_paise, status, or orders.payment_status!
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const staffId = requireStaff(actor); // CUSTOMER and ADMIN strictly 403
    const id = String(context.params.id ?? '').trim();
    const idemKey = requireIdempotencyKey(context.request);
    const body = reportCollectionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = `POST:/api/v1/staff/orders/${id}/report-collection`;
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    const order = assertFound(
      await db
        .prepare(`SELECT id, order_code, customer_id, assigned_staff_id, status FROM orders WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; order_code: string; customer_id: string; assigned_staff_id: string | null; status: string }>(),
      'Order not found'
    );
    if (order.assigned_staff_id !== staffId) {
      assertFound(null, 'Order not found');
    }

    if (order.status !== 'Out for Delivery' && order.status !== 'Delivered') {
      throw new ApiError(422, 'INVALID_ORDER_STATUS', 'Collection can only be reported for Out for Delivery or Delivered orders.');
    }

    const payment = assertFound(
      await db
        .prepare(`SELECT id FROM payments WHERE order_id = ? AND supplier_id = ? LIMIT 1`)
        .bind(order.id, actor.supplierId)
        .first<{ id: string }>(),
      'Payment record not found for order'
    );

    const upiUtrRef = body.method === 'UPI' ? normalizeUtr(body.upiUtrRef) : null;
    const entryId = newId('pe');
    const notifId = newId('notif');
    const now = nowIso();
    const inr = (body.amountPaise / 100).toFixed(0);

    await db.batch([
      db
        .prepare(
          `INSERT INTO payment_entries
             (id, payment_id, supplier_id, customer_id, entry_type, amount_paise, method, verification_status,
              upi_utr_ref, recorded_by_user_id, verified_by_user_id, verified_at, rejection_reason, note, idempotency_key, created_at)
           VALUES (?, ?, ?, ?, 'PAYMENT', ?, ?, 'Pending Verification', ?, ?, NULL, NULL, NULL, ?, ?, ?)`
        )
        .bind(
          entryId,
          payment.id,
          actor.supplierId,
          order.customer_id,
          body.amountPaise,
          body.method,
          upiUtrRef,
          actor.userId,
          body.note ?? `Rider reported ${body.method} collection`,
          idemKey,
          now
        ),
      db
        .prepare(
          `INSERT INTO notifications
             (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
           VALUES (?, ?, NULL, ?, 'COLLECTION_REPORTED', 'Rider reported collection', ?, 'payment_entry', ?, 0, ?)`
        )
        .bind(
          notifId,
          actor.supplierId,
          order.customer_id,
          `${actor.name} reported ${body.method} ₹${inr} for ${order.order_code}${upiUtrRef ? ` (UTR: ${upiUtrRef})` : ''} — awaiting verification.`,
          entryId,
          now
        ),
    ]);

    const payload = {
      ok: true,
      data: {
        report: {
          id: entryId,
          paymentId: payment.id,
          method: body.method,
          amountPaise: body.amountPaise,
          verificationStatus: 'Pending Verification',
          upiUtrRef,
          createdAt: now,
        },
        orderCode: order.order_code,
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
