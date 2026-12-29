import type { Env } from '../../../lib/env';
import { ApiError, okJson, parseLimit, readJsonBody, requireIdempotencyKey, withApi } from '../../../lib/http';
import { checkIdempotency, hashRequestBody, saveIdempotency } from '../../../lib/idempotency';
import { decodeCursor, encodeCursor, newId, nowIso, todayDateIST } from '../../../lib/ids';
import { enforceOpenOrderCap } from '../../../lib/rate-limit';
import { requireRole, resolveActor } from '../../../lib/rbac';
import { maybeLazyMaterialize } from '../../../lib/subscriptions';
import { createOrderSchema } from '../../../lib/validation';

// #21 GET /api/v1/orders (triggers lazy materialization for ADMIN/STAFF!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const db = context.env.DB;

    if (actor.role === 'SUPPLIER_ADMIN' || actor.role === 'SUPER_ADMIN' || actor.role === 'DELIVERY_STAFF') {
      await maybeLazyMaterialize(db, actor.supplierId);
    }

    const url = new URL(context.request.url);
    const status = url.searchParams.get('status')?.trim() ?? '';
    const date = url.searchParams.get('date')?.trim() ?? '';
    const slotId = url.searchParams.get('slotId')?.trim() ?? '';
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const limit = parseLimit(url.searchParams.get('limit'), 25, 100);
    const cursor = decodeCursor(url.searchParams.get('cursor'));

    const where: string[] = ['o.supplier_id = ?'];
    const params: unknown[] = [actor.supplierId];

    if (actor.role === 'CUSTOMER') {
      if (!actor.customerId) return okJson({ items: [], nextCursor: null }, requestId);
      where.push('o.customer_id = ?');
      params.push(actor.customerId);
    } else if (actor.role === 'DELIVERY_STAFF') {
      if (!actor.staffId) return okJson({ items: [], nextCursor: null }, requestId);
      where.push('o.assigned_staff_id = ?');
      params.push(actor.staffId);
    }

    if (status) {
      where.push('o.status = ?');
      params.push(status);
    }
    if (date) {
      where.push('o.delivery_date = ?');
      params.push(date);
    }
    if (slotId) {
      where.push('o.slot_id = ?');
      params.push(slotId);
    }
    if (q) {
      where.push('(lower(o.order_code) LIKE ? OR lower(c.name) LIKE ? OR lower(c.locality) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (cursor) {
      where.push('o.created_at < ?');
      params.push(cursor);
    }

    const isStaff = actor.role === 'DELIVERY_STAFF';

    const res = await db
      .prepare(
        `SELECT o.id, o.order_code, o.customer_id, o.order_type, o.subscription_id, o.quantity,
                o.unit_price_paise, o.total_amount_paise, o.delivery_date, o.slot_id,
                o.instructions, o.status, o.payment_status, o.assigned_staff_id,
                o.expected_empty_jars, o.delivery_started_at, o.delivered_at,
                o.failure_reason, o.created_at, o.updated_at,
                c.name AS customer_name, c.mobile AS customer_mobile, c.address AS customer_address,
                c.locality AS customer_locality, c.landmark AS customer_landmark,
                ds.name AS staff_name, ds.mobile AS staff_mobile,
                sl.label AS slot_label, sl.time_range AS slot_time_range,
                (SELECT COUNT(*) FROM jar_assignments ja WHERE ja.order_id = o.id AND ja.status = 'Active') AS assigned_jar_count,
                (SELECT GROUP_CONCAT(j.label_code, ', ')
                   FROM jar_assignments ja
                   JOIN jars j ON j.id = ja.jar_id
                  WHERE ja.order_id = o.id AND ja.status = 'Active') AS assigned_jar_labels,
                (SELECT COUNT(*) FROM order_jars oj WHERE oj.order_id = o.id AND oj.direction = 'DELIVERED') AS delivered_jar_count,
                (SELECT COUNT(*) FROM order_jars oj WHERE oj.order_id = o.id AND oj.direction = 'COLLECTED') AS collected_jar_count,
                (SELECT COUNT(*)
                   FROM payment_entries pe
                   JOIN payments p ON p.id = pe.payment_id
                  WHERE p.order_id = o.id AND pe.verification_status = 'Pending Verification') AS pending_collection_count
           FROM orders o
           JOIN customers c ON c.id = o.customer_id
           LEFT JOIN delivery_staff ds ON ds.id = o.assigned_staff_id
           LEFT JOIN delivery_slots sl ON sl.id = o.slot_id
          WHERE ${where.join(' AND ')}
          ORDER BY o.created_at DESC, o.id DESC
          LIMIT ?`
      )
      .bind(...params, limit + 1)
      .all<Record<string, unknown>>();

    const rows = res.results;
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items = page.map((r) => {
      const base: Record<string, unknown> = {
        id: r.id,
        orderCode: r.order_code,
        customerId: r.customer_id,
        customerName: r.customer_name,
        customerMobile: r.customer_mobile,
        customerAddress: r.customer_address,
        customerLocality: r.customer_locality,
        customerLandmark: r.customer_landmark ?? null,
        orderType: r.order_type,
        subscriptionId: r.subscription_id,
        quantity: Number(r.quantity),
        deliveryDate: r.delivery_date,
        slotId: r.slot_id,
        slotLabel: r.slot_label ?? null,
        slotTimeRange: r.slot_time_range ?? null,
        instructions: r.instructions,
        status: r.status,
        assignedStaffId: r.assigned_staff_id,
        staffName: r.staff_name,
        staffMobile: r.staff_mobile,
        expectedEmptyJars: Number(r.expected_empty_jars ?? 0),
        assignedJarCount: Number(r.assigned_jar_count ?? 0),
        assignedJarLabels: r.assigned_jar_labels ? String(r.assigned_jar_labels).split(', ').filter(Boolean) : [],
        deliveredJarCount: Number(r.delivered_jar_count ?? 0),
        collectedJarCount: Number(r.collected_jar_count ?? 0),
        pendingCollectionCount: Number(r.pending_collection_count ?? 0),
        deliveryStartedAt: r.delivery_started_at,
        deliveredAt: r.delivered_at,
        failureReason: r.failure_reason,
        createdAt: r.created_at,
      };
      if (!isStaff) {
        base.unitPricePaise = Number(r.unit_price_paise);
        base.totalAmountPaise = Number(r.total_amount_paise);
        base.paymentStatus = r.payment_status;
      }
      return base;
    });

    const nextCursor = hasMore ? encodeCursor(String(page[page.length - 1].created_at)) : null;
    return okJson({ items, nextCursor }, requestId);
  });

// #22 POST /api/v1/orders (server computes authoritative unit_price_paise * qty!)
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireRole(actor, ['CUSTOMER', 'SUPPLIER_ADMIN', 'SUPER_ADMIN']);
    const idemKey = requireIdempotencyKey(context.request);
    const rawBody = await readJsonBody(context.request);
    const body = createOrderSchema.parse(rawBody);
    const db = context.env.DB;

    const scope = 'POST:/api/v1/orders';
    const reqHash = await hashRequestBody(body);
    const cached = await checkIdempotency(db, scope, actor.userId, idemKey, reqHash);
    if (cached) return cached;

    if (actor.role === 'CUSTOMER' && body.customerId && body.customerId !== actor.customerId) {
      throw new ApiError(403, 'FORBIDDEN', 'Customers can only place orders for their own account.');
    }

    const customerId = actor.role === 'CUSTOMER' ? actor.customerId : body.customerId;
    if (!customerId) {
      throw new ApiError(400, 'CUSTOMER_REQUIRED', 'customerId is required');
    }

    const cust = await db
      .prepare(`SELECT id, name FROM customers WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(customerId, actor.supplierId)
      .first<{ id: string; name: string }>();
    if (!cust) {
      throw new ApiError(404, 'NOT_FOUND', 'Customer not found');
    }

    if (body.deliveryDate < todayDateIST()) {
      throw new ApiError(422, 'INVALID_DELIVERY_DATE', 'Delivery date cannot be in the past.');
    }

    const settings = await db
      .prepare(`SELECT max_order_qty FROM supplier_settings WHERE supplier_id = ?`)
      .bind(actor.supplierId)
      .first<{ max_order_qty: number }>();
    const maxQty = settings?.max_order_qty ?? 20;
    if (body.quantity > maxQty) {
      throw new ApiError(422, 'MAX_QUANTITY_EXCEEDED', `Maximum order quantity is ${maxQty} jars.`);
    }

    if (actor.role === 'CUSTOMER') {
      await enforceOpenOrderCap(db, actor.supplierId, customerId);
    }

    const slot = await db
      .prepare(`SELECT id FROM delivery_slots WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(body.slotId, actor.supplierId)
      .first();
    if (!slot) {
      throw new ApiError(400, 'INVALID_SLOT', 'Selected delivery slot is not available.');
    }

    const product = body.productId
      ? await db
          .prepare(`SELECT id, name, unit_price_paise FROM products WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
          .bind(body.productId, actor.supplierId)
          .first<{ id: string; name: string; unit_price_paise: number }>()
      : await db
          .prepare(`SELECT id, name, unit_price_paise FROM products WHERE supplier_id = ? AND status = 'Active' AND is_returnable_jar = 1 LIMIT 1`)
          .bind(actor.supplierId)
          .first<{ id: string; name: string; unit_price_paise: number }>();

    if (!product) {
      throw new ApiError(400, 'INVALID_PRODUCT', 'Product not found');
    }

    const unitPricePaise = product.unit_price_paise;
    const totalAmountPaise = unitPricePaise * body.quantity;
    const expectedEmptyJars = body.expectedEmptyJars ?? body.quantity;
    const orderId = newId('ord');
    const itemId = newId('oi');
    const paymentId = newId('pay');
    const now = nowIso();

    await db.batch([
      db
        .prepare(
          `UPDATE supplier_settings
              SET next_order_seq = next_order_seq + 1,
                  next_payment_seq = next_payment_seq + 1,
                  updated_at = ?
            WHERE supplier_id = ?`
        )
        .bind(now, actor.supplierId),
      db
        .prepare(
          `INSERT INTO orders
             (id, order_code, supplier_id, customer_id, order_type, subscription_id, scheduled_delivery_id,
              quantity, unit_price_paise, total_amount_paise, delivery_date, slot_id, instructions,
              status, payment_status, assigned_staff_id, expected_empty_jars, version, created_by_user_id, created_at, updated_at)
           SELECT ?, 'OW-' || (ss.next_order_seq - 1), ?, ?, 'ONE_TIME', NULL, NULL,
                  ?, ?, ?, ?, ?, ?, 'Pending', 'Pending', NULL, ?, 1, ?, ?, ?
             FROM supplier_settings ss
            WHERE ss.supplier_id = ?`
        )
        .bind(
          orderId,
          actor.supplierId,
          customerId,
          body.quantity,
          unitPricePaise,
          totalAmountPaise,
          body.deliveryDate,
          body.slotId,
          body.instructions ?? null,
          expectedEmptyJars,
          actor.userId,
          now,
          now,
          actor.supplierId
        ),
      db
        .prepare(
          `INSERT INTO order_items
             (id, order_id, supplier_id, product_id, product_name, quantity, unit_price_paise, line_total_paise, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(itemId, orderId, actor.supplierId, product.id, product.name, body.quantity, unitPricePaise, totalAmountPaise, now),
      db
        .prepare(
          `INSERT INTO payments
             (id, payment_code, supplier_id, customer_id, order_id, subscription_id, billing_period,
              amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status, created_at, updated_at)
           SELECT ?, 'PAY-' || (ss.next_payment_seq - 1), ?, ?, ?, NULL, ?, ?, 0, ?, 0, 'Pending', ?, ?
             FROM supplier_settings ss
            WHERE ss.supplier_id = ?`
        )
        .bind(paymentId, actor.supplierId, customerId, orderId, body.deliveryDate, totalAmountPaise, totalAmountPaise, now, now, actor.supplierId),
    ]);

    const [createdOrder, createdPayment] = await Promise.all([
      db.prepare(`SELECT id, order_code, status, payment_status FROM orders WHERE id = ?`).bind(orderId).first<{ id: string; order_code: string; status: string; payment_status: string }>(),
      db.prepare(`SELECT id, payment_code, status FROM payments WHERE id = ?`).bind(paymentId).first<{ id: string; payment_code: string; status: string }>(),
    ]);

    const payload = {
      ok: true,
      data: {
        order: {
          id: orderId,
          orderCode: createdOrder?.order_code ?? orderId,
          customerId,
          orderType: 'ONE_TIME',
          quantity: body.quantity,
          unitPricePaise,
          totalAmountPaise,
          deliveryDate: body.deliveryDate,
          slotId: body.slotId,
          expectedEmptyJars,
          instructions: body.instructions ?? null,
          status: 'Pending',
          paymentStatus: 'Pending',
          createdAt: now,
        },
        items: [
          {
            id: itemId,
            productId: product.id,
            productName: product.name,
            quantity: body.quantity,
            unitPricePaise,
            lineTotalPaise: totalAmountPaise,
          },
        ],
        payment: {
          id: paymentId,
          paymentCode: createdPayment?.payment_code ?? paymentId,
          amountDuePaise: totalAmountPaise,
          amountPaidPaise: 0,
          outstandingPaise: totalAmountPaise,
          creditPaise: 0,
          status: 'Pending',
        },
      },
      meta: { requestId },
    };

    await saveIdempotency(db, scope, actor.userId, idemKey, reqHash, 201, payload);
    return okJson(payload.data, requestId, 201);
  });
