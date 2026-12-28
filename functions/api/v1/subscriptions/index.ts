import type { Env } from '../../../lib/env';
import { ApiError, okJson, readJsonBody, requireIdempotencyKey, withApi } from '../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../lib/idempotency';
import { newId, nowIso, todayDateIST, type DayOfWeek } from '../../../lib/ids';
import { requireRole, resolveActor } from '../../../lib/rbac';
import { buildScheduledDeliveryInsertStmts } from '../../../lib/subscriptions';
import { createSubscriptionSchema } from '../../../lib/validation';

// #30 GET /api/v1/subscriptions
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const url = new URL(context.request.url);
    const status = url.searchParams.get('status')?.trim() ?? '';
    const customerIdParam = url.searchParams.get('customerId')?.trim() ?? '';
    const db = context.env.DB;

    const where = ['s.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'CUSTOMER') {
      where.push('s.customer_id = ?');
      params.push(actor.customerId ?? '');
    } else if (customerIdParam) {
      where.push('s.customer_id = ?');
      params.push(customerIdParam);
    }
    if (status) {
      where.push('s.status = ?');
      params.push(status);
    }

    const res = await db
      .prepare(
        `SELECT s.id, s.customer_id, c.name AS customer_name, c.locality AS customer_locality,
                s.product_id, p.name AS product_name, s.slot_id, sl.label AS slot_label, sl.time_range AS slot_time_range,
                s.cans_per_delivery, s.start_date, s.unit_price_paise, s.weekly_amount_paise,
                s.status, s.next_delivery_date, s.created_at, s.updated_at
           FROM subscriptions s
           JOIN customers c ON c.id = s.customer_id
           JOIN products p ON p.id = s.product_id
           JOIN delivery_slots sl ON sl.id = s.slot_id
          WHERE ${where.join(' AND ')}
          ORDER BY s.created_at DESC
          LIMIT 100`
      )
      .bind(...params)
      .all<Record<string, unknown>>();

    const subIds = res.results.map((r) => String(r.id));
    const daysMap = new Map<string, DayOfWeek[]>();
    if (subIds.length > 0) {
      const ph = subIds.map(() => '?').join(', ');
      const daysRes = await db
        .prepare(`SELECT subscription_id, day_of_week FROM subscription_delivery_days WHERE subscription_id IN (${ph})`)
        .bind(...subIds)
        .all<{ subscription_id: string; day_of_week: DayOfWeek }>();
      for (const d of daysRes.results) {
        const list = daysMap.get(d.subscription_id) ?? [];
        list.push(d.day_of_week);
        daysMap.set(d.subscription_id, list);
      }
    }

    const items = res.results.map((r) => ({
      id: r.id,
      customerId: r.customer_id,
      customerName: r.customer_name,
      customerLocality: r.customer_locality,
      productId: r.product_id,
      productName: r.product_name,
      slotId: r.slot_id,
      slotLabel: r.slot_label,
      slotTimeRange: r.slot_time_range,
      cansPerDelivery: Number(r.cans_per_delivery),
      deliveryDays: daysMap.get(String(r.id)) ?? [],
      startDate: r.start_date,
      unitPricePaise: Number(r.unit_price_paise),
      weeklyAmountPaise: Number(r.weekly_amount_paise),
      status: r.status,
      nextDeliveryDate: r.next_delivery_date,
      createdAt: r.created_at,
    }));

    return okJson({ items }, requestId);
  });

// #31 POST /api/v1/subscriptions
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const idemKey = requireIdempotencyKey(context.request);
    const body = createSubscriptionSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const scope = 'POST:/api/v1/subscriptions';
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    if (actor.role === 'CUSTOMER' && body.customerId && body.customerId !== actor.customerId) {
      throw new ApiError(403, 'FORBIDDEN', 'Customers can only create subscriptions for themselves.');
    }
    const customerId = actor.role === 'CUSTOMER' ? actor.customerId : body.customerId;
    if (!customerId) throw new ApiError(400, 'CUSTOMER_REQUIRED', 'customerId is required');

    const cust = await db
      .prepare(`SELECT id FROM customers WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(customerId, actor.supplierId)
      .first();
    if (!cust) throw new ApiError(404, 'NOT_FOUND', 'Customer not found');

    if (body.startDate < todayDateIST()) {
      throw new ApiError(422, 'INVALID_START_DATE', 'Subscription start date cannot be in the past.');
    }

    const slot = await db
      .prepare(`SELECT id FROM delivery_slots WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(body.slotId, actor.supplierId)
      .first();
    if (!slot) throw new ApiError(400, 'INVALID_SLOT', 'Delivery slot not found.');

    const product = body.productId
      ? await db
          .prepare(`SELECT id, unit_price_paise FROM products WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
          .bind(body.productId, actor.supplierId)
          .first<{ id: string; unit_price_paise: number }>()
      : await db
          .prepare(`SELECT id, unit_price_paise FROM products WHERE supplier_id = ? AND status = 'Active' AND is_returnable_jar = 1 LIMIT 1`)
          .bind(actor.supplierId)
          .first<{ id: string; unit_price_paise: number }>();
    if (!product) throw new ApiError(400, 'INVALID_PRODUCT', 'Product not found.');

    const settings = await db
      .prepare(`SELECT materialization_horizon_days FROM supplier_settings WHERE supplier_id = ?`)
      .bind(actor.supplierId)
      .first<{ materialization_horizon_days: number }>();
    const horizonDays = settings?.materialization_horizon_days ?? 14;

    const uniqueDays = [...new Set(body.deliveryDays)] as DayOfWeek[];
    const weeklyAmountPaise = body.cansPerDelivery * uniqueDays.length * product.unit_price_paise;
    const subId = newId('sub');
    const now = nowIso();

    const { stmts: schedStmts, count: generatedCount, firstDate } = buildScheduledDeliveryInsertStmts(db, {
      subscriptionId: subId,
      supplierId: actor.supplierId,
      customerId,
      slotId: body.slotId,
      cansPerDelivery: body.cansPerDelivery,
      deliveryDays: uniqueDays,
      fromDate: body.startDate,
      horizonDays,
    });

    const stmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO subscriptions
             (id, supplier_id, customer_id, product_id, slot_id, cans_per_delivery, start_date,
              unit_price_paise, weekly_amount_paise, status, next_delivery_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)`
        )
        .bind(
          subId,
          actor.supplierId,
          customerId,
          product.id,
          body.slotId,
          body.cansPerDelivery,
          body.startDate,
          product.unit_price_paise,
          weeklyAmountPaise,
          firstDate,
          now,
          now
        ),
      ...uniqueDays.map((d) =>
        db
          .prepare(`INSERT INTO subscription_delivery_days (subscription_id, day_of_week) VALUES (?, ?)`)
          .bind(subId, d)
      ),
      ...schedStmts,
    ];

    await db.batch(stmts);

    const payload = {
      ok: true,
      data: {
        subscription: {
          id: subId,
          customerId,
          productId: product.id,
          slotId: body.slotId,
          cansPerDelivery: body.cansPerDelivery,
          deliveryDays: uniqueDays,
          startDate: body.startDate,
          unitPricePaise: product.unit_price_paise,
          weeklyAmountPaise,
          status: 'Active',
          nextDeliveryDate: firstDate,
        },
        generatedCount,
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
