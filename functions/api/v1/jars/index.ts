import type { Env } from '../../../lib/env';
import { okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { sanitizeJarRow } from '../../../lib/jars';
import { getUnifiedJarSummary, resolveActor } from '../../../lib/rbac';

// #44 GET /api/v1/jars (never exposes qr_token_hash!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const url = new URL(context.request.url);
    const status = url.searchParams.get('status')?.trim() ?? '';
    const q = url.searchParams.get('q')?.trim().toUpperCase() ?? '';
    const customerIdParam = url.searchParams.get('customerId')?.trim() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 50, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));
    const db = context.env.DB;

    const where = ['j.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'CUSTOMER') {
      where.push('j.current_customer_id = ?');
      where.push("j.status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')");
      params.push(actor.customerId ?? '');
    } else if (actor.role === 'DELIVERY_STAFF') {
      where.push('j.current_staff_id = ?');
      where.push("j.status = 'ASSIGNED_TO_DELIVERY_STAFF'");
      params.push(actor.staffId ?? '');
    } else if (customerIdParam) {
      where.push('j.current_customer_id = ?');
      params.push(customerIdParam);
    }

    if (status) {
      where.push('j.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('upper(j.label_code) LIKE ?');
      params.push(`%${q}%`);
    }
    if (cursor) {
      where.push('j.label_code > ?');
      params.push(cursor);
    }

    const res = await db
      .prepare(
        `SELECT j.id, j.label_code, j.qr_token_version, j.status,
                j.current_customer_id, c.name AS customer_name,
                j.current_order_id, j.current_staff_id, ds.name AS staff_name,
                j.notes, j.registered_at, j.last_movement_at, j.created_at, j.updated_at
           FROM jars j
           LEFT JOIN customers c ON c.id = j.current_customer_id
           LEFT JOIN delivery_staff ds ON ds.id = j.current_staff_id
          WHERE ${where.join(' AND ')}
          ORDER BY j.label_code ASC
          LIMIT ?`
      )
      .bind(...params, limit + 1)
      .all<Record<string, unknown>>();

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].label_code)) : null;

    let statusCounts: Record<string, number> | undefined;
    if (actor.role === 'SUPPLIER_ADMIN' || actor.role === 'SUPER_ADMIN') {
      const countsRes = await db
        .prepare(`SELECT status, COUNT(*) AS cnt FROM jars WHERE supplier_id = ? GROUP BY status`)
        .bind(actor.supplierId)
        .all<{ status: string; cnt: number }>();
      statusCounts = {};
      for (const r of countsRes.results) statusCounts[r.status] = Number(r.cnt);
    }

    let jarSummary: unknown;
    if (actor.role === 'CUSTOMER' && actor.customerId) {
      jarSummary = await getUnifiedJarSummary(db, actor.supplierId, actor.customerId);
    }

    return okJson(
      {
        items: page.map(sanitizeJarRow),
        ...(statusCounts ? { statusCounts } : {}),
        ...(jarSummary ? { jarSummary } : {}),
        nextCursor,
      },
      requestId
    );
  });
