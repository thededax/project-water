import type { Env } from '../../../../lib/env';
import { okJson, withApi } from '../../../../lib/http';
import { nowIso } from '../../../../lib/ids';
import { assertFound, resolveActor } from '../../../../lib/rbac';

// #56 PATCH /api/v1/notifications/:id/read
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const notif = assertFound(
      await db
        .prepare(`SELECT id, user_id FROM notifications WHERE id = ? AND supplier_id = ?`)
        .bind(id, actor.supplierId)
        .first<{ id: string; user_id: string | null }>(),
      'Notification not found'
    );

    const isAdmin = actor.role === 'SUPPLIER_ADMIN' || actor.role === 'SUPER_ADMIN';
    if (notif.user_id !== null && notif.user_id !== actor.userId) {
      assertFound(null, 'Notification not found');
    }
    if (notif.user_id === null && !isAdmin) {
      assertFound(null, 'Notification not found');
    }

    const now = nowIso();
    await db
      .prepare(`UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, ?) WHERE id = ? AND supplier_id = ?`)
      .bind(now, id, actor.supplierId)
      .run();

    const updated = await db
      .prepare(`SELECT id, category, title, message, is_read, read_at, created_at FROM notifications WHERE id = ?`)
      .bind(id)
      .first();

    return okJson({ notification: updated }, requestId);
  });
