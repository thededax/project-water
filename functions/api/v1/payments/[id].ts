import type { Env } from '../../../lib/env';
import { okJson, withApi } from '../../../lib/http';
import { assertFound, requireRole, resolveActor } from '../../../lib/rbac';

// #39 GET /api/v1/payments/:id (DELIVERY_STAFF strictly 403!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const payment = assertFound(
      await db
        .prepare(
          `SELECT p.*, c.name AS customer_name, c.mobile AS customer_mobile, o.order_code
             FROM payments p
             JOIN customers c ON c.id = p.customer_id
             LEFT JOIN orders o ON o.id = p.order_id
            WHERE p.id = ? AND p.supplier_id = ?`
        )
        .bind(id, actor.supplierId)
        .first<Record<string, unknown>>(),
      'Payment not found'
    );

    if (actor.role === 'CUSTOMER' && payment.customer_id !== actor.customerId) {
      assertFound(null, 'Payment not found');
    }

    const entriesRes = await db
      .prepare(
        `SELECT id, entry_type, amount_paise, method, verification_status, upi_utr_ref,
                recorded_by_user_id, verified_by_user_id, verified_at, rejection_reason, note, created_at
           FROM payment_entries
          WHERE payment_id = ? AND supplier_id = ?
          ORDER BY created_at DESC`
      )
      .bind(id, actor.supplierId)
      .all();

    return okJson({ payment, entries: entriesRes.results }, requestId);
  });
