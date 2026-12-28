import type { Env } from '../../../../lib/env';
import { ApiError, withApi } from '../../../../lib/http';
import { buildCsv, formatPaiseToInrPlain, isValidDateStr } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';

const MAX_EXPORT_ROWS = 5000;

// #58 GET /api/v1/admin/exports/ledger.csv
// Uses [file].ts so /api/v1/admin/exports/ledger.csv routes cleanly on all Wrangler versions!
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const file = String(context.params.file ?? '').trim();
    if (file !== 'ledger.csv') {
      throw new ApiError(404, 'NOT_FOUND', 'Export not found');
    }

    const url = new URL(context.request.url);
    const type = url.searchParams.get('type')?.trim() ?? 'orders';
    const from = url.searchParams.get('from')?.trim() ?? '';
    const to = url.searchParams.get('to')?.trim() ?? '';

    if (from && !isValidDateStr(from)) throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid from date');
    if (to && !isValidDateStr(to)) throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid to date');

    const db = context.env.DB;
    let csv = '';

    if (type === 'orders') {
      const where = ['o.supplier_id = ?'];
      const params: unknown[] = [actor.supplierId];
      if (from) { where.push('o.delivery_date >= ?'); params.push(from); }
      if (to) { where.push('o.delivery_date <= ?'); params.push(to); }

      const res = await db
        .prepare(
          `SELECT o.order_code, o.delivery_date, c.name AS customer_name, c.locality,
                  o.order_type, o.quantity, o.total_amount_paise, o.status, o.payment_status, o.instructions
             FROM orders o
             JOIN customers c ON c.id = o.customer_id
            WHERE ${where.join(' AND ')}
            ORDER BY o.delivery_date DESC, o.order_code DESC
            LIMIT ?`
        )
        .bind(...params, MAX_EXPORT_ROWS)
        .all<Record<string, unknown>>();

      csv = buildCsv(
        ['Order Code', 'Delivery Date', 'Customer', 'Locality', 'Type', 'Qty', 'Total INR', 'Status', 'Payment Status', 'Instructions'],
        res.results.map((r) => [
          r.order_code,
          r.delivery_date,
          r.customer_name,
          r.locality,
          r.order_type,
          r.quantity,
          formatPaiseToInrPlain(Number(r.total_amount_paise)),
          r.status,
          r.payment_status,
          r.instructions ?? '',
        ])
      );
    } else if (type === 'payments') {
      const where = ['p.supplier_id = ?'];
      const params: unknown[] = [actor.supplierId];
      if (from) { where.push('p.billing_period >= ?'); params.push(from); }
      if (to) { where.push('p.billing_period <= ?'); params.push(to); }

      const res = await db
        .prepare(
          `SELECT p.payment_code, p.billing_period, c.name AS customer_name, o.order_code,
                  p.amount_due_paise, p.amount_paid_paise, p.outstanding_paise, p.credit_paise, p.status
             FROM payments p
             JOIN customers c ON c.id = p.customer_id
             LEFT JOIN orders o ON o.id = p.order_id
            WHERE ${where.join(' AND ')}
            ORDER BY p.billing_period DESC, p.payment_code DESC
            LIMIT ?`
        )
        .bind(...params, MAX_EXPORT_ROWS)
        .all<Record<string, unknown>>();

      csv = buildCsv(
        ['Payment Code', 'Billing Period', 'Customer', 'Order Code', 'Due INR', 'Paid INR', 'Outstanding INR', 'Credit INR', 'Status'],
        res.results.map((r) => [
          r.payment_code,
          r.billing_period,
          r.customer_name,
          r.order_code ?? '',
          formatPaiseToInrPlain(Number(r.amount_due_paise)),
          formatPaiseToInrPlain(Number(r.amount_paid_paise)),
          formatPaiseToInrPlain(Number(r.outstanding_paise)),
          formatPaiseToInrPlain(Number(r.credit_paise)),
          r.status,
        ])
      );
    } else if (type === 'jars') {
      const res = await db
        .prepare(
          `SELECT j.label_code, j.status, c.name AS customer_name, ds.name AS staff_name,
                  j.qr_token_version, j.last_movement_at, j.notes
             FROM jars j
             LEFT JOIN customers c ON c.id = j.current_customer_id
             LEFT JOIN delivery_staff ds ON ds.id = j.current_staff_id
            WHERE j.supplier_id = ?
            ORDER BY j.label_code ASC
            LIMIT ?`
        )
        .bind(actor.supplierId, MAX_EXPORT_ROWS)
        .all<Record<string, unknown>>();

      csv = buildCsv(
        ['Label Code', 'Status', 'Customer', 'Staff', 'Token Version', 'Last Movement At', 'Notes'],
        res.results.map((r) => [
          r.label_code,
          r.status,
          r.customer_name ?? '',
          r.staff_name ?? '',
          r.qr_token_version,
          r.last_movement_at,
          r.notes ?? '',
        ])
      );
    } else {
      throw new ApiError(400, 'VALIDATION_ERROR', 'type must be orders, payments, or jars');
    }

    return new Response(csv, {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="organise-water-${type}.csv"`,
        'x-request-id': requestId,
        'cache-control': 'no-store',
      },
    });
  });
