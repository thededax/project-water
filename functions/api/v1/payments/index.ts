import type { Env } from '../../../lib/env';
import { okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { requireRole, resolveActor } from '../../../lib/rbac';

// #38 GET /api/v1/payments (DELIVERY_STAFF strictly 403!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const url = new URL(context.request.url);
    const status = url.searchParams.get('status')?.trim() ?? '';
    const customerIdParam = url.searchParams.get('customerId')?.trim() ?? '';
    const outstandingOnly = url.searchParams.get('outstandingOnly') === 'true';
    const limit = parseLimit(url.searchParams.get('limit'), 25, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));
    const db = context.env.DB;

    const where = ['p.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'CUSTOMER') {
      where.push('p.customer_id = ?');
      params.push(actor.customerId ?? '');
    } else if (customerIdParam) {
      where.push('p.customer_id = ?');
      params.push(customerIdParam);
    }
    if (status) {
      where.push('p.status = ?');
      params.push(status);
    }
    if (outstandingOnly) {
      where.push('p.outstanding_paise > 0');
    }

    const baseWhere = where.join(' AND ');
    const baseParams = [...params];

    if (cursor) {
      where.push('p.created_at < ?');
      params.push(cursor);
    }

    const [res, totalsRow] = await Promise.all([
      db
        .prepare(
          `SELECT p.id, p.payment_code, p.customer_id, c.name AS customer_name, c.mobile AS customer_mobile,
                  p.order_id, o.order_code, o.status AS order_status, p.subscription_id, p.billing_period,
                  p.amount_due_paise, p.amount_paid_paise, p.outstanding_paise, p.credit_paise,
                  p.status, p.last_payment_at, p.created_at,
                  (SELECT COUNT(*) FROM payment_entries pe WHERE pe.payment_id = p.id AND pe.verification_status = 'Pending Verification') AS pending_entries_count
             FROM payments p
             JOIN customers c ON c.id = p.customer_id
             LEFT JOIN orders o ON o.id = p.order_id
            WHERE ${where.join(' AND ')}
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT ?`
        )
        .bind(...params, limit + 1)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT
             COALESCE(SUM(p.amount_due_paise), 0) AS due_paise,
             COALESCE(SUM(p.amount_paid_paise), 0) AS paid_paise,
             COALESCE(SUM(p.outstanding_paise), 0) AS outstanding_paise,
             COALESCE(SUM(p.credit_paise), 0) AS credit_paise
           FROM payments p
           LEFT JOIN orders o ON o.id = p.order_id
          WHERE ${baseWhere} AND (o.id IS NULL OR o.status != 'Cancelled')`
        )
        .bind(...baseParams)
        .first<{ due_paise: number; paid_paise: number; outstanding_paise: number; credit_paise: number }>(),
    ]);

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].created_at)) : null;

    return okJson(
      {
        items: page.map((r) => ({
          id: r.id,
          paymentCode: r.payment_code,
          customerId: r.customer_id,
          customerName: r.customer_name,
          customerMobile: r.customer_mobile,
          orderId: r.order_id,
          orderCode: r.order_code,
          orderStatus: r.order_status ?? null,
          subscriptionId: r.subscription_id,
          billingPeriod: r.billing_period,
          amountDuePaise: Number(r.amount_due_paise),
          amountPaidPaise: Number(r.amount_paid_paise),
          outstandingPaise: Number(r.outstanding_paise),
          creditPaise: Number(r.credit_paise),
          status: r.status,
          pendingEntriesCount: Number(r.pending_entries_count ?? 0),
          lastPaymentAt: r.last_payment_at,
          createdAt: r.created_at,
        })),
        totals: {
          duePaise: Number(totalsRow?.due_paise ?? 0),
          paidPaise: Number(totalsRow?.paid_paise ?? 0),
          outstandingPaise: Number(totalsRow?.outstanding_paise ?? 0),
          creditPaise: Number(totalsRow?.credit_paise ?? 0),
        },
        nextCursor,
      },
      requestId
    );
  });
