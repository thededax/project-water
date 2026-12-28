import type { Env } from '../../../lib/env';
import { okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { resolveActor } from '../../../lib/rbac';

// #55 GET /api/v1/notifications
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const url = new URL(context.request.url);
    const unreadOnly = url.searchParams.get('unreadOnly') === 'true';
    const limit = parseLimit(url.searchParams.get('limit'), 30, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));
    const db = context.env.DB;

    const where = ['supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'SUPPLIER_ADMIN' || actor.role === 'SUPER_ADMIN') {
      where.push('(user_id IS NULL OR user_id = ?)');
      params.push(actor.userId);
    } else {
      where.push('user_id = ?');
      params.push(actor.userId);
    }

    const baseWhere = where.join(' AND ');
    const baseParams = [...params];

    if (unreadOnly) where.push('is_read = 0');
    if (cursor) {
      where.push('created_at < ?');
      params.push(cursor);
    }

    const [res, unreadRow] = await Promise.all([
      db
        .prepare(
          `SELECT id, category, title, message, entity_type, entity_id, is_read, read_at, created_at
             FROM notifications
            WHERE ${where.join(' AND ')}
            ORDER BY created_at DESC, id DESC
            LIMIT ?`
        )
        .bind(...params, limit + 1)
        .all<Record<string, unknown>>(),
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE ${baseWhere} AND is_read = 0`)
        .bind(...baseParams)
        .first<{ cnt: number }>(),
    ]);

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].created_at)) : null;

    return okJson(
      {
        items: page.map((r) => ({ ...r, isRead: r.is_read === 1 })),
        unreadCount: Number(unreadRow?.cnt ?? 0),
        nextCursor,
      },
      requestId
    );
  });
