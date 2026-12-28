import type { Env } from '../../../lib/env';
import { okJson, parseLimit, withApi } from '../../../lib/http';
import { decodeCursor, encodeCursor } from '../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../lib/rbac';

// #57 GET /api/v1/admin/audit-logs
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const url = new URL(context.request.url);
    const action = url.searchParams.get('action')?.trim() ?? '';
    const entityType = url.searchParams.get('entityType')?.trim() ?? '';
    const entityId = url.searchParams.get('entityId')?.trim() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 50, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));

    const where = ['supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (action) {
      where.push('action = ?');
      params.push(action);
    }
    if (entityType) {
      where.push('entity_type = ?');
      params.push(entityType);
    }
    if (entityId) {
      where.push('entity_id = ?');
      params.push(entityId);
    }
    if (cursor) {
      where.push('created_at < ?');
      params.push(cursor);
    }

    const res = await context.env.DB.prepare(
      `SELECT id, actor_user_id, actor_role, action, entity_type, entity_id,
              before_json, after_json, reason, request_id, created_at
         FROM audit_logs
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

    return okJson({ items: page, nextCursor }, requestId);
  });
