import type { Env } from '../../../../lib/env';
import { okJson, parseLimit, readJsonBody, withApi } from '../../../../lib/http';
import { decodeCursor, encodeCursor, newId, nowIso } from '../../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../../lib/rbac';
import { createCustomerSchema } from '../../../../lib/validation';
import { ApiError } from '../../../../lib/http';

// #12 GET /api/v1/admin/customers
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const url = new URL(context.request.url);
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const serviceAreaId = url.searchParams.get('serviceAreaId')?.trim() ?? '';
    const status = url.searchParams.get('status')?.trim() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 25, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));

    const where: string[] = ['c.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (serviceAreaId) {
      where.push('c.service_area_id = ?');
      params.push(serviceAreaId);
    }
    if (status) {
      where.push('c.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(lower(c.name) LIKE ? OR c.mobile LIKE ? OR lower(c.locality) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (cursor) {
      where.push('c.id > ?');
      params.push(cursor);
    }

    const res = await context.env.DB.prepare(
      `SELECT c.id, c.user_id, c.service_area_id, c.name, c.mobile, c.email, c.address,
              c.locality, c.landmark, c.deposit_balance_paise, c.status, c.created_at,
              COALESCE(SUM(CASE WHEN j.status = 'WITH_CUSTOMER' THEN 1 ELSE 0 END), 0) AS active_full,
              COALESCE(SUM(CASE WHEN j.status = 'EMPTY_AWAITING_COLLECTION' THEN 1 ELSE 0 END), 0) AS empty_awaiting
         FROM customers c
         LEFT JOIN jars j ON j.current_customer_id = c.id AND j.supplier_id = c.supplier_id
           AND j.status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')
        WHERE ${where.join(' AND ')}
        GROUP BY c.id
        ORDER BY c.id ASC
        LIMIT ?`
    )
      .bind(...params, limit + 1)
      .all<Record<string, unknown>>();

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items = page.map((r) => {
      const activeFull = Number(r.active_full ?? 0);
      const emptyAwaiting = Number(r.empty_awaiting ?? 0);
      return {
        id: r.id,
        userId: r.user_id,
        serviceAreaId: r.service_area_id,
        name: r.name,
        mobile: r.mobile,
        email: r.email,
        address: r.address,
        locality: r.locality,
        landmark: r.landmark,
        depositBalancePaise: Number(r.deposit_balance_paise ?? 0),
        status: r.status,
        createdAt: r.created_at,
        jarSummary: {
          totalWithCustomer: activeFull + emptyAwaiting,
          activeFull,
          emptyAwaiting,
        },
      };
    });

    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].id)) : null;
    return okJson({ items, nextCursor }, requestId);
  });

// #13 POST /api/v1/admin/customers (walk-in customer, user_id = NULL)
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const body = createCustomerSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const area = await db
      .prepare(`SELECT id, locality FROM service_areas WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(body.serviceAreaId, actor.supplierId)
      .first<{ id: string; locality: string }>();
    if (!area) {
      throw new ApiError(400, 'INVALID_SERVICE_AREA', 'Service area not found');
    }

    const id = newId('cust');
    const now = nowIso();
    await db
      .prepare(
        `INSERT INTO customers
           (id, supplier_id, user_id, service_area_id, name, mobile, email, address, locality, landmark,
            deposit_balance_paise, status, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, 'Active', ?, ?)`
      )
      .bind(
        id,
        actor.supplierId,
        area.id,
        body.name,
        body.mobile,
        body.email ? body.email.toLowerCase() : null,
        body.address,
        area.locality,
        body.landmark ?? null,
        now,
        now
      )
      .run();

    return okJson(
      {
        customer: {
          id,
          userId: null,
          serviceAreaId: area.id,
          name: body.name,
          mobile: body.mobile,
          email: body.email ? body.email.toLowerCase() : null,
          address: body.address,
          locality: area.locality,
          landmark: body.landmark ?? null,
          depositBalancePaise: 0,
          status: 'Active',
        },
      },
      requestId,
      201
    );
  });
