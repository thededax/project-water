import type { Env } from '../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../lib/http';
import { nowIso } from '../../lib/ids';
import { getUnifiedJarSummary, resolveActor } from '../../lib/rbac';
import { patchMeSchema } from '../../lib/validation';

// #4 GET /api/v1/me
export const onRequestGet: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const db = context.env.DB;

    const supplier = await db
      .prepare(
        `SELECT id, slug, name, city, state, phone, fssai_license, price_per_can_paise, jar_deposit_paise
           FROM suppliers WHERE id = ?`
      )
      .bind(actor.supplierId)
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

    let customer: Record<string, unknown> | null = null;
    if (actor.customerId) {
      const c = await db
        .prepare(
          `SELECT id, name, mobile, email, address, service_area_id, locality, landmark, deposit_balance_paise, status
             FROM customers WHERE id = ? AND supplier_id = ?`
        )
        .bind(actor.customerId, actor.supplierId)
        .first<{
          id: string;
          name: string;
          mobile: string;
          email: string | null;
          address: string;
          service_area_id: string | null;
          locality: string;
          landmark: string | null;
          deposit_balance_paise: number;
          status: string;
        }>();
      if (c) {
        const jarSummary = await getUnifiedJarSummary(db, actor.supplierId, c.id);
        customer = {
          id: c.id,
          name: c.name,
          mobile: c.mobile,
          email: c.email,
          address: c.address,
          serviceAreaId: c.service_area_id,
          locality: c.locality,
          landmark: c.landmark,
          depositBalancePaise: c.deposit_balance_paise,
          status: c.status,
          jarSummary,
        };
      }
    }

    let staff: Record<string, unknown> | null = null;
    if (actor.staffId) {
      const s = await db
        .prepare(
          `SELECT id, name, mobile, vehicle_number, status
             FROM delivery_staff WHERE id = ? AND supplier_id = ?`
        )
        .bind(actor.staffId, actor.supplierId)
        .first<{ id: string; name: string; mobile: string; vehicle_number: string | null; status: string }>();
      if (s) {
        const custody = await db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM jars
              WHERE supplier_id = ? AND current_staff_id = ? AND status = 'ASSIGNED_TO_DELIVERY_STAFF'`
          )
          .bind(actor.supplierId, s.id)
          .first<{ cnt: number }>();
        staff = {
          id: s.id,
          name: s.name,
          mobile: s.mobile,
          vehicleNumber: s.vehicle_number,
          status: s.status,
          custodyCount: Number(custody?.cnt ?? 0),
        };
      }
    }

    return okJson(
      {
        user: {
          id: actor.userId,
          email: actor.email,
          role: actor.role,
          name: actor.name,
          phone: actor.phone,
          supplierId: actor.supplierId,
          emailVerified: actor.emailVerified,
        },
        supplier: supplier
          ? {
              id: supplier.id,
              slug: supplier.slug,
              name: supplier.name,
              city: supplier.city,
              state: supplier.state,
              phone: supplier.phone,
              fssaiLicense: supplier.fssai_license,
              pricePerCanPaise: supplier.price_per_can_paise,
              jarDepositPaise: supplier.jar_deposit_paise,
            }
          : null,
        customer,
        staff,
      },
      requestId
    );
  });

// #5 PATCH /api/v1/me
export const onRequestPatch: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const actor = await resolveActor(context.request, context.env);
    const body = patchMeSchema.parse(await readJsonBody(context.request));
    const db = context.env.DB;
    const now = nowIso();

    const wantsCustomerFields =
      body.address !== undefined || body.serviceAreaId !== undefined || body.landmark !== undefined;
    if (wantsCustomerFields && actor.role !== 'CUSTOMER') {
      throw new ApiError(403, 'FORBIDDEN', 'Address fields can only be updated on customer profiles.');
    }

    const stmts: D1PreparedStatement[] = [];
    if (body.name !== undefined || body.phone !== undefined) {
      stmts.push(
        db
          .prepare(
            `UPDATE users
                SET name = COALESCE(?, name),
                    phone = COALESCE(?, phone),
                    updated_at = ?
              WHERE id = ? AND supplier_id = ?`
          )
          .bind(body.name ?? null, body.phone ?? null, now, actor.userId, actor.supplierId)
      );
    }

    if (actor.customerId && (body.name !== undefined || body.phone !== undefined || wantsCustomerFields)) {
      let locality: string | null = null;
      if (body.serviceAreaId) {
        const area = await db
          .prepare(`SELECT id, locality FROM service_areas WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
          .bind(body.serviceAreaId, actor.supplierId)
          .first<{ id: string; locality: string }>();
        if (!area) {
          throw new ApiError(400, 'INVALID_SERVICE_AREA', 'Selected service area is invalid.');
        }
        locality = area.locality;
      }
      stmts.push(
        db
          .prepare(
            `UPDATE customers
                SET name = COALESCE(?, name),
                    mobile = COALESCE(?, mobile),
                    address = COALESCE(?, address),
                    service_area_id = COALESCE(?, service_area_id),
                    locality = COALESCE(?, locality),
                    landmark = COALESCE(?, landmark),
                    updated_at = ?
              WHERE id = ? AND supplier_id = ?`
          )
          .bind(
            body.name ?? null,
            body.phone ?? null,
            body.address ?? null,
            body.serviceAreaId ?? null,
            locality,
            body.landmark ?? null,
            now,
            actor.customerId,
            actor.supplierId
          )
      );
    }

    if (actor.staffId && (body.name !== undefined || body.phone !== undefined)) {
      stmts.push(
        db
          .prepare(
            `UPDATE delivery_staff
                SET name = COALESCE(?, name),
                    mobile = COALESCE(?, mobile),
                    updated_at = ?
              WHERE id = ? AND supplier_id = ?`
          )
          .bind(body.name ?? null, body.phone ?? null, now, actor.staffId, actor.supplierId)
      );
    }

    if (stmts.length > 0) {
      await db.batch(stmts);
    }

    const updatedUser = await db
      .prepare(`SELECT id, email, role, name, phone, supplier_id, email_verified FROM users WHERE id = ?`)
      .bind(actor.userId)
      .first();
    const updatedCustomer = actor.customerId
      ? await db
          .prepare(
            `SELECT id, name, mobile, email, address, service_area_id, locality, landmark, deposit_balance_paise, status
               FROM customers WHERE id = ? AND supplier_id = ?`
          )
          .bind(actor.customerId, actor.supplierId)
          .first()
      : null;

    return okJson({ user: updatedUser, customer: updatedCustomer }, requestId);
  });
