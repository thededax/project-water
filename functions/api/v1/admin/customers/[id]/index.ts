import { writeAudit } from '../../../../../lib/audit';
import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../../../lib/http';
import { nowIso } from '../../../../../lib/ids';
import { sanitizeJarRow } from '../../../../../lib/jars';
import { assertFound, getUnifiedJarSummary, requireAdmin, resolveActor } from '../../../../../lib/rbac';
import { patchCustomerSchema } from '../../../../../lib/validation';

// #14 GET /api/v1/admin/customers/:id
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const db = context.env.DB;

    const customer = assertFound(
      await db
        .prepare(
          `SELECT id, user_id, service_area_id, name, mobile, email, address, locality, landmark,
                  deposit_balance_paise, status, created_at, updated_at
             FROM customers
            WHERE id = ? AND supplier_id = ?`
        )
        .bind(id, actor.supplierId)
        .first<Record<string, unknown>>(),
      'Customer not found'
    );

    const [jarSummary, jarsRes, ordersRes, paymentsRes, subsRes, depositsRes] = await Promise.all([
      getUnifiedJarSummary(db, actor.supplierId, id),
      db
        .prepare(
          `SELECT id, label_code, status, current_order_id, last_movement_at
             FROM jars WHERE supplier_id = ? AND current_customer_id = ?
             ORDER BY label_code ASC LIMIT 100`
        )
        .bind(actor.supplierId, id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT id, order_code, order_type, quantity, total_amount_paise, delivery_date, slot_id, status, payment_status, created_at
             FROM orders WHERE supplier_id = ? AND customer_id = ?
             ORDER BY created_at DESC LIMIT 50`
        )
        .bind(actor.supplierId, id)
        .all(),
      db
        .prepare(
          `SELECT id, payment_code, order_id, billing_period, amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status, created_at
             FROM payments WHERE supplier_id = ? AND customer_id = ?
             ORDER BY created_at DESC LIMIT 50`
        )
        .bind(actor.supplierId, id)
        .all(),
      db
        .prepare(
          `SELECT id, slot_id, cans_per_delivery, start_date, unit_price_paise, weekly_amount_paise, status, next_delivery_date
             FROM subscriptions WHERE supplier_id = ? AND customer_id = ?
             ORDER BY created_at DESC LIMIT 20`
        )
        .bind(actor.supplierId, id)
        .all(),
      db
        .prepare(
          `SELECT id, jar_id, entry_type, signed_delta_paise, method, reference, note, recorded_by_user_id, created_at
             FROM deposit_ledger WHERE supplier_id = ? AND customer_id = ?
             ORDER BY created_at DESC LIMIT 100`
        )
        .bind(actor.supplierId, id)
        .all(),
    ]);

    return okJson(
      {
        customer,
        jarSummary,
        jars: jarsRes.results.map(sanitizeJarRow),
        orders: ordersRes.results,
        payments: paymentsRes.results,
        subscriptions: subsRes.results,
        depositLedger: depositsRes.results,
      },
      requestId
    );
  });

// #15 PATCH /api/v1/admin/customers/:id
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const id = String(context.params.id ?? '').trim();
    const body = patchCustomerSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;

    const before = assertFound(
      await db.prepare(`SELECT * FROM customers WHERE id = ? AND supplier_id = ?`).bind(id, actor.supplierId).first(),
      'Customer not found'
    );

    let locality: string | null = null;
    if (body.serviceAreaId) {
      const area = await db
        .prepare(`SELECT id, locality FROM service_areas WHERE id = ? AND supplier_id = ?`)
        .bind(body.serviceAreaId, actor.supplierId)
        .first<{ id: string; locality: string }>();
      if (!area) throw new ApiError(400, 'INVALID_SERVICE_AREA', 'Service area not found');
      locality = area.locality;
    }

    await db
      .prepare(
        `UPDATE customers
            SET name = COALESCE(?, name),
                mobile = COALESCE(?, mobile),
                email = CASE WHEN ? THEN ? ELSE email END,
                address = COALESCE(?, address),
                service_area_id = COALESCE(?, service_area_id),
                locality = COALESCE(?, locality),
                landmark = CASE WHEN ? THEN ? ELSE landmark END,
                status = COALESCE(?, status),
                updated_at = ?
          WHERE id = ? AND supplier_id = ?`
      )
      .bind(
        body.name ?? null,
        body.mobile ?? null,
        body.email !== undefined ? 1 : 0,
        body.email ? body.email.toLowerCase() : null,
        body.address ?? null,
        body.serviceAreaId ?? null,
        locality,
        body.landmark !== undefined ? 1 : 0,
        body.landmark ?? null,
        body.status ?? null,
        nowIso(),
        id,
        actor.supplierId
      )
      .run();

    await writeAudit(db, actor, context.request, context.env, requestId, {
      action: 'CUSTOMER_UPDATED',
      entityType: 'customer',
      entityId: id,
      before,
      after: body,
    });

    const updated = await db
      .prepare(
        `SELECT id, user_id, service_area_id, name, mobile, email, address, locality, landmark, deposit_balance_paise, status
           FROM customers WHERE id = ? AND supplier_id = ?`
      )
      .bind(id, actor.supplierId)
      .first();

    return okJson({ customer: updated }, requestId);
  });
