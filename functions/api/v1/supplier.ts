import type { Env } from '../../lib/env';
import { okJson, withApi } from '../../lib/http';
import { resolveActor } from '../../lib/rbac';

// #6 GET /api/v1/supplier (omits upiVpa & upiPayeeName for DELIVERY_STAFF!)
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const db = context.env.DB;

    const [supplier, settings, areas, slots, products] = await Promise.all([
      db
        .prepare(
          `SELECT id, slug, name, city, state, address, phone, fssai_license, price_per_can_paise, jar_deposit_paise, status
             FROM suppliers WHERE id = ?`
        )
        .bind(actor.supplierId)
        .first<{
          id: string;
          slug: string;
          name: string;
          city: string;
          state: string;
          address: string;
          phone: string;
          fssai_license: string | null;
          price_per_can_paise: number;
          jar_deposit_paise: number;
          status: string;
        }>(),
      db
        .prepare(
          `SELECT timezone, currency, upi_vpa, upi_payee_name, max_order_qty, materialization_horizon_days, last_materialized_date
             FROM supplier_settings WHERE supplier_id = ?`
        )
        .bind(actor.supplierId)
        .first<{
          timezone: string;
          currency: string;
          upi_vpa: string | null;
          upi_payee_name: string | null;
          max_order_qty: number;
          materialization_horizon_days: number;
          last_materialized_date: string | null;
        }>(),
      db
        .prepare(`SELECT id, locality, pincode, status FROM service_areas WHERE supplier_id = ? ORDER BY locality ASC`)
        .bind(actor.supplierId)
        .all(),
      db
        .prepare(`SELECT id, code, label, time_range, sort_order, status FROM delivery_slots WHERE supplier_id = ? ORDER BY sort_order ASC`)
        .bind(actor.supplierId)
        .all(),
      db
        .prepare(
          `SELECT id, sku, name, volume_litres, unit_price_paise, deposit_paise, is_returnable_jar, status
             FROM products WHERE supplier_id = ? ORDER BY name ASC`
        )
        .bind(actor.supplierId)
        .all(),
    ]);

    const showUpi = actor.role !== 'DELIVERY_STAFF';

    return okJson(
      {
        supplier: supplier
          ? {
              id: supplier.id,
              slug: supplier.slug,
              name: supplier.name,
              city: supplier.city,
              state: supplier.state,
              address: supplier.address,
              phone: supplier.phone,
              fssaiLicense: supplier.fssai_license,
              pricePerCanPaise: supplier.price_per_can_paise,
              jarDepositPaise: supplier.jar_deposit_paise,
              status: supplier.status,
            }
          : null,
        settings: settings
          ? {
              timezone: settings.timezone,
              currency: settings.currency,
              maxOrderQty: settings.max_order_qty,
              materializationHorizonDays: settings.materialization_horizon_days,
              lastMaterializedDate: settings.last_materialized_date,
              ...(showUpi
                ? { upiVpa: settings.upi_vpa, upiPayeeName: settings.upi_payee_name }
                : {}),
            }
          : null,
        serviceAreas: areas.results.map((a) => ({
          id: a.id,
          locality: a.locality,
          pincode: a.pincode,
          status: a.status,
        })),
        deliverySlots: slots.results.map((s) => ({
          id: s.id,
          code: s.code,
          label: s.label,
          timeRange: s.time_range,
          sortOrder: s.sort_order,
          status: s.status,
        })),
        products: products.results.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          volumeLitres: p.volume_litres,
          unitPricePaise: p.unit_price_paise,
          depositPaise: p.deposit_paise,
          isReturnableJar: p.is_returnable_jar === 1,
          status: p.status,
        })),
      },
      requestId
    );
  });
