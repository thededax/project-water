import type { Env } from '../../../lib/env';
import { ApiError, okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { requireRole, resolveActor } from '../../../lib/rbac';

// #43 GET /api/v1/deposits/ledger (DELIVERY_STAFF strictly 403!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const url = new URL(context.request.url);
    const customerIdParam = url.searchParams.get('customerId')?.trim() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 25, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));
    const db = context.env.DB;

    let customerId: string;
    if (actor.role === 'CUSTOMER') {
      customerId = actor.customerId ?? '';
    } else {
      customerId = customerIdParam;
      if (!customerId) {
        throw new ApiError(400, 'CUSTOMER_REQUIRED', 'customerId query parameter is required for admin.');
      }
    }

    const cust = await db
      .prepare(`SELECT id, deposit_balance_paise FROM customers WHERE id = ? AND supplier_id = ?`)
      .bind(customerId, actor.supplierId)
      .first<{ id: string; deposit_balance_paise: number }>();
    if (!cust) {
      throw new ApiError(404, 'NOT_FOUND', 'Customer not found');
    }

    const where = ['supplier_id = ?', 'customer_id = ?'];
    const params: unknown[] = [actor.supplierId, customerId];
    if (cursor) {
      where.push('created_at < ?');
      params.push(cursor);
    }

    const res = await db
      .prepare(
        `SELECT id, jar_id, entry_type, signed_delta_paise, method, reference, note, recorded_by_user_id, created_at
           FROM deposit_ledger
          WHERE ${where.join(' AND ')}
          ORDER BY created_at DESC, id DESC
          LIMIT ?`
      )
      .bind(...params, limit + 1)
      .all<Record<string, unknown>>();

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].created_at)) : null;

    return okJson(
      {
        depositBalancePaise: cust.deposit_balance_paise,
        entries: page,
        nextCursor,
      },
      requestId
    );
  });
