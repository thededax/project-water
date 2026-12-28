import type { Env } from '../../../../../lib/env';
import { ApiError, okJson, withApi } from '../../../../../lib/http';

// #2 GET /api/v1/public/suppliers/:supplierId/catalog
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const supplierId = String(context.params.supplierId ?? '').trim();
    if (!supplierId) {
      throw new ApiError(404, 'NOT_FOUND', 'Supplier not found');
    }

    const supplier = await context.env.DB.prepare(
      `SELECT id, slug, name, city, state, phone, fssai_license, price_per_can_paise, jar_deposit_paise
         FROM suppliers
        WHERE id = ? AND status = 'Active'`
    )
      .bind(supplierId)
      .first<{
        id: string;
        slug: string;
        name: string;
        city: string;
        state: string;
        phone: string;
        fssai_license: string | null;
        price_per_can_paise: number;
        jar_deposit_paise: number;
      }>();

    if (!supplier) {
      throw new ApiError(404, 'NOT_FOUND', 'Supplier not found');
    }

    const [areas, slots, products] = await Promise.all([
      context.env.DB.prepare(
        `SELECT id, locality, pincode
           FROM service_areas
          WHERE supplier_id = ? AND status = 'Active'
          ORDER BY locality ASC`
      )
        .bind(supplier.id)
        .all(),
      context.env.DB.prepare(
        `SELECT id, code, label, time_range, sort_order
           FROM delivery_slots
          WHERE supplier_id = ? AND status = 'Active'
          ORDER BY sort_order ASC`
      )
        .bind(supplier.id)
        .all(),
      context.env.DB.prepare(
        `SELECT id, sku, name, volume_litres, unit_price_paise, deposit_paise, is_returnable_jar
           FROM products
          WHERE supplier_id = ? AND status = 'Active'
          ORDER BY name ASC`
      )
        .bind(supplier.id)
        .all(),
    ]);

    return okJson(
      {
        supplier: {
          id: supplier.id,
          slug: supplier.slug,
          name: supplier.name,
          city: supplier.city,
          state: supplier.state,
          phone: supplier.phone,
          fssaiLicense: supplier.fssai_license,
          pricePerCanPaise: supplier.price_per_can_paise,
          jarDepositPaise: supplier.jar_deposit_paise,
        },
        serviceAreas: areas.results.map((a) => ({
          id: a.id,
          locality: a.locality,
          pincode: a.pincode,
        })),
        deliverySlots: slots.results.map((s) => ({
          id: s.id,
          code: s.code,
          label: s.label,
          timeRange: s.time_range,
          sortOrder: s.sort_order,
        })),
        products: products.results.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          volumeLitres: p.volume_litres,
          unitPricePaise: p.unit_price_paise,
          depositPaise: p.deposit_paise,
          isReturnableJar: p.is_returnable_jar === 1,
        })),
      },
      requestId
    );
  });
