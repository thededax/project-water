import type { Env } from '../../../lib/env';
import { okJson, withApi } from '../../../lib/http';
import { requireRole, resolveActor } from '../../../lib/rbac';

// #35 GET /api/v1/scheduled-deliveries
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const url = new URL(context.request.url);
    const from = url.searchParams.get('from')?.trim() ?? '';
    const to = url.searchParams.get('to')?.trim() ?? '';
    const status = url.searchParams.get('status')?.trim() ?? '';

    const where = ['sd.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'CUSTOMER') {
      where.push('sd.customer_id = ?');
      params.push(actor.customerId ?? '');
    }
    if (from) {
      where.push('sd.scheduled_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('sd.scheduled_date <= ?');
      params.push(to);
    }
    if (status) {
      where.push('sd.status = ?');
      params.push(status);
    }

    const res = await context.env.DB.prepare(
      `SELECT sd.id, sd.subscription_id, sd.customer_id, c.name AS customer_name,
              sd.scheduled_date, sd.slot_id, sd.quantity, sd.order_id, sd.status, sd.created_at
         FROM scheduled_deliveries sd
         JOIN customers c ON c.id = sd.customer_id
        WHERE ${where.join(' AND ')}
        ORDER BY sd.scheduled_date ASC, sd.id ASC
        LIMIT 200`
    )
      .bind(...params)
      .all();

    return okJson({ items: res.results }, requestId);
  });
