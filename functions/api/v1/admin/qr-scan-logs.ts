import type { Env } from '../../../lib/env';
import { okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../lib/rbac';

// #53 GET /api/v1/admin/qr-scan-logs
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const url = new URL(context.request.url);
    const result = url.searchParams.get('result')?.trim() ?? '';
    const orderId = url.searchParams.get('orderId')?.trim() ?? '';
    const jarId = url.searchParams.get('jarId')?.trim() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 50, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));

    const where = ['q.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (result) {
      where.push('q.verification_result = ?');
      params.push(result);
    }
    if (orderId) {
      where.push('q.order_id = ?');
      params.push(orderId);
    }
    if (jarId) {
      where.push('q.jar_id = ?');
      params.push(jarId);
    }
    if (cursor) {
      where.push('q.created_at < ?');
      params.push(cursor);
    }

    const res = await context.env.DB.prepare(
      `SELECT q.id, q.jar_id, j.label_code, q.order_id, o.order_code, q.staff_id, ds.name AS staff_name,
              q.scan_mode, q.code_preview, q.verification_result, q.source, q.message,
              q.client_scanned_at, q.created_at
         FROM qr_scan_logs q
         LEFT JOIN jars j ON j.id = q.jar_id
         LEFT JOIN orders o ON o.id = q.order_id
         LEFT JOIN delivery_staff ds ON ds.id = q.staff_id
        WHERE ${where.join(' AND ')}
        ORDER BY q.created_at DESC, q.id DESC
        LIMIT ?`
    )
      .bind(...params, limit + 1)
      .all<Record<string, unknown>>();

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].created_at)) : null;

    return okJson({ items: page, nextCursor }, requestId);
  });
