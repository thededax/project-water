import type { Env } from '../../../../lib/env';
import { okJson, withApi } from '../../../../lib/http';
import { assertFound, resolveActor } from '../../../../lib/rbac';

// #23 GET /api/v1/orders/:id
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const order = assertFound(
      await db
        .prepare(
          `SELECT o.*, c.name AS customer_name, c.mobile AS customer_mobile, c.address AS customer_address,
                  c.locality AS customer_locality, c.landmark AS customer_landmark,
                  ds.name AS staff_name, ds.mobile AS staff_mobile, ds.vehicle_number AS staff_vehicle
             FROM orders o
             JOIN customers c ON c.id = o.customer_id
             LEFT JOIN delivery_staff ds ON ds.id = o.assigned_staff_id
            WHERE o.id = ? AND o.supplier_id = ?`
        )
        .bind(id, actor.supplierId)
        .first<Record<string, unknown>>(),
      'Order not found'
    );

    if (actor.role === 'CUSTOMER' && order.customer_id !== actor.customerId) {
      assertFound(null, 'Order not found');
    }
    if (actor.role === 'DELIVERY_STAFF' && order.assigned_staff_id !== actor.staffId) {
      assertFound(null, 'Order not found');
    }

    const isStaff = actor.role === 'DELIVERY_STAFF';

    const [itemsRes, assignedRes, orderJarsRes, paymentRow] = await Promise.all([
      db.prepare(`SELECT id, product_id, product_name, quantity, unit_price_paise, line_total_paise FROM order_items WHERE order_id = ?`).bind(id).all(),
      db
        .prepare(
          `SELECT j.id, j.label_code, j.status
             FROM jar_assignments ja
             JOIN jars j ON j.id = ja.jar_id
            WHERE ja.order_id = ? AND ja.status = 'Active'
            ORDER BY j.label_code ASC`
        )
        .bind(id)
        .all(),
      db
        .prepare(
          `SELECT oj.direction, j.id, j.label_code, j.status, oj.created_at
             FROM order_jars oj
             JOIN jars j ON j.id = oj.jar_id
            WHERE oj.order_id = ?
            ORDER BY oj.created_at ASC`
        )
        .bind(id)
        .all<{ direction: string; id: string; label_code: string; status: string; created_at: string }>(),
      isStaff
        ? Promise.resolve(null)
        : db
            .prepare(
              `SELECT id, payment_code, amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status
                 FROM payments WHERE order_id = ? AND supplier_id = ? LIMIT 1`
            )
            .bind(id, actor.supplierId)
            .first(),
    ]);

    const deliveredJars = orderJarsRes.results.filter((r) => r.direction === 'DELIVERED');
    const collectedJars = orderJarsRes.results.filter((r) => r.direction === 'COLLECTED');

    const safeOrder: Record<string, unknown> = {
      id: order.id,
      orderCode: order.order_code,
      customerId: order.customer_id,
      customerName: order.customer_name,
      customerMobile: order.customer_mobile,
      customerAddress: order.customer_address,
      customerLocality: order.customer_locality,
      customerLandmark: order.customer_landmark,
      orderType: order.order_type,
      subscriptionId: order.subscription_id,
      quantity: Number(order.quantity),
      deliveryDate: order.delivery_date,
      slotId: order.slot_id,
      instructions: order.instructions,
      status: order.status,
      assignedStaffId: order.assigned_staff_id,
      staffName: order.staff_name,
      staffMobile: order.staff_mobile,
      staffVehicle: order.staff_vehicle,
      expectedEmptyJars: Number(order.expected_empty_jars ?? 0),
      deliveryStartedAt: order.delivery_started_at,
      deliveredAt: order.delivered_at,
      failureReason: order.failure_reason,
      exceptionReason: order.exception_reason,
      version: Number(order.version ?? 1),
      createdAt: order.created_at,
      updatedAt: order.updated_at,
    };

    if (!isStaff) {
      safeOrder.unitPricePaise = Number(order.unit_price_paise);
      safeOrder.totalAmountPaise = Number(order.total_amount_paise);
      safeOrder.paymentStatus = order.payment_status;
    }

    return okJson(
      {
        order: safeOrder,
        items: itemsRes.results,
        assignedJars: assignedRes.results,
        deliveredJars,
        collectedJars,
        ...(isStaff ? {} : { paymentSummary: paymentRow }),
      },
      requestId
    );
  });
