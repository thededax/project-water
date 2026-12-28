import { buildAuditStmt, computeIpHash } from '../../../lib/audit';
import type { Env } from '../../../lib/env';
import { okJson, readJsonBody, withApi } from '../../../lib/http';
import { nowIso } from '../../../lib/ids';
import { requireAdmin, resolveActor } from '../../../lib/rbac';
import { patchSupplierSchema } from '../../../lib/validation';

// #7 PATCH /api/v1/admin/supplier
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    requireAdmin(actor);
    const body = patchSupplierSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;
    const now = nowIso();

    const beforeSup = await db.prepare(`SELECT * FROM suppliers WHERE id = ?`).bind(actor.supplierId).first();
    const beforeSet = await db.prepare(`SELECT * FROM supplier_settings WHERE supplier_id = ?`).bind(actor.supplierId).first();
    const ipHash = await computeIpHash(context.request, context.env);

    const stmts: D1PreparedStatement[] = [];
    stmts.push(
      db
        .prepare(
          `UPDATE suppliers
              SET name = COALESCE(?, name),
                  phone = COALESCE(?, phone),
                  address = COALESCE(?, address),
                  fssai_license = CASE WHEN ? THEN ? ELSE fssai_license END,
                  price_per_can_paise = COALESCE(?, price_per_can_paise),
                  jar_deposit_paise = COALESCE(?, jar_deposit_paise),
                  updated_at = ?
            WHERE id = ?`
        )
        .bind(
          body.name ?? null,
          body.phone ?? null,
          body.address ?? null,
          body.fssaiLicense !== undefined ? 1 : 0,
          body.fssaiLicense ?? null,
          body.pricePerCanPaise ?? null,
          body.jarDepositPaise ?? null,
          now,
          actor.supplierId
        )
    );

    if (body.pricePerCanPaise !== undefined || body.jarDepositPaise !== undefined) {
      stmts.push(
        db
          .prepare(
            `UPDATE products
                SET unit_price_paise = COALESCE(?, unit_price_paise),
                    deposit_paise = COALESCE(?, deposit_paise),
                    updated_at = ?
              WHERE supplier_id = ? AND is_returnable_jar = 1`
          )
          .bind(body.pricePerCanPaise ?? null, body.jarDepositPaise ?? null, now, actor.supplierId)
      );
    }

    stmts.push(
      db
        .prepare(
          `UPDATE supplier_settings
              SET upi_vpa = CASE WHEN ? THEN ? ELSE upi_vpa END,
                  upi_payee_name = CASE WHEN ? THEN ? ELSE upi_payee_name END,
                  max_order_qty = COALESCE(?, max_order_qty),
                  updated_at = ?
            WHERE supplier_id = ?`
        )
        .bind(
          body.upiVpa !== undefined ? 1 : 0,
          body.upiVpa ?? null,
          body.upiPayeeName !== undefined ? 1 : 0,
          body.upiPayeeName ?? null,
          body.maxOrderQty ?? null,
          now,
          actor.supplierId
        )
    );

    stmts.push(
      buildAuditStmt(db, {
        supplierId: actor.supplierId,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SUPPLIER_SETTINGS_UPDATED',
        entityType: 'supplier',
        entityId: actor.supplierId,
        before: { supplier: beforeSup, settings: beforeSet },
        after: body,
        ipHash,
        requestId,
      })
    );

    await db.batch(stmts);

    const [supplier, settings] = await Promise.all([
      db.prepare(`SELECT id, slug, name, city, state, address, phone, fssai_license, price_per_can_paise, jar_deposit_paise, status FROM suppliers WHERE id = ?`).bind(actor.supplierId).first(),
      db.prepare(`SELECT timezone, currency, upi_vpa, upi_payee_name, max_order_qty, materialization_horizon_days, last_materialized_date FROM supplier_settings WHERE supplier_id = ?`).bind(actor.supplierId).first(),
    ]);

    return okJson({ supplier, settings }, requestId);
  });
