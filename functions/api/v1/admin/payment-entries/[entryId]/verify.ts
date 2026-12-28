import { writeAudit } from '../../../../../lib/audit';
import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { newId, nowIso } from '../../../../../lib/ids';
import { recomputePaymentAndSyncOrder } from '../../../../../lib/ledger';
import { assertFound, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { verifyPaymentEntrySchema } from '../../../../../lib/validation';

// #42 POST /api/v1/admin/payment-entries/:entryId/verify
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const entryId = String(context.params.entryId ?? '').trim();
    const body = verifyPaymentEntrySchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const entry = assertFound(
      await db
        .prepare(
          `SELECT pe.id, pe.payment_id, pe.customer_id, pe.amount_paise, pe.method, pe.verification_status,
                  c.user_id AS customer_user_id
             FROM payment_entries pe
             JOIN customers c ON c.id = pe.customer_id
            WHERE pe.id = ? AND pe.supplier_id = ?`
        )
        .bind(entryId, actor.supplierId)
        .first<{
          id: string;
          payment_id: string;
          customer_id: string;
          amount_paise: number;
          method: string;
          verification_status: string;
          customer_user_id: string | null;
        }>(),
      'Payment entry not found'
    );

    if (entry.verification_status !== 'Pending Verification') {
      throw new ApiError(409, 'ALREADY_REVIEWED', `Entry is already ${entry.verification_status}.`);
    }

    const now = nowIso();
    const res = await db
      .prepare(
        `UPDATE payment_entries
            SET verification_status = ?,
                verified_by_user_id = ?,
                verified_at = ?,
                rejection_reason = ?
          WHERE id = ? AND supplier_id = ? AND verification_status = 'Pending Verification'`
      )
      .bind(
        body.decision,
        actor.userId,
        now,
        body.decision === 'Rejected' ? (body.rejectionReason ?? null) : null,
        entryId,
        actor.supplierId
      )
      .run();

    if (Number(res.meta?.changes ?? 0) !== 1) {
      throw new ApiError(409, 'ALREADY_REVIEWED', 'Entry was reviewed concurrently.');
    }

    const updatedPayment = await recomputePaymentAndSyncOrder(db, actor.supplierId, entry.payment_id);

    if (entry.customer_user_id) {
      await db
        .prepare(
          `INSERT INTO notifications
             (id, supplier_id, user_id, customer_id, category, title, message, entity_type, entity_id, is_read, created_at)
           VALUES (?, ?, ?, ?, 'ORDER_UPDATE', ?, ?, 'payment', ?, 0, ?)`
        )
        .bind(
          newId('notif'),
          actor.supplierId,
          entry.customer_user_id,
          entry.customer_id,
          body.decision === 'Verified' ? 'Payment verified' : 'Payment entry rejected',
          body.decision === 'Verified'
            ? `Your ${entry.method} payment of ₹${(entry.amount_paise / 100).toFixed(0)} has been verified.`
            : `Your ${entry.method} payment entry was rejected: ${body.rejectionReason}`,
          entry.payment_id,
          now
        )
        .run();
    }

    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: body.decision === 'Verified' ? 'PAYMENT_ENTRY_VERIFIED' : 'PAYMENT_ENTRY_REJECTED',
      entityType: 'payment_entry',
      entityId: entryId,
      before: { verificationStatus: 'Pending Verification' },
      after: { verificationStatus: body.decision, paymentStatus: updatedPayment.status },
      reason: body.rejectionReason ?? null,
    });

    const updatedEntry = await db.prepare(`SELECT * FROM payment_entries WHERE id = ?`).bind(entryId).first();
    return okJson({ entry: updatedEntry, payment: updatedPayment }, requestId);
  });
