import type { Env } from '../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../lib/http';
import { newId, nowIso } from '../../../lib/ids';
import { authenticateJwt } from '../../../lib/rbac';
import { registerSchema } from '../../../lib/validation';

// #3 POST /api/v1/auth/register
// STRICT: Rejects role, supplierId, customerId via Zod .strict().
// Links pre-authorized delivery staff ONLY when jwt.emailVerified === true.
// Otherwise ALWAYS creates a brand-new CUSTOMER row atomically (never claims walk-in by phone!).
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const jwt = await authenticateJwt(context.request, context.env);
    const body = registerSchema.parse(await readJsonBody(context.request));
    const supplierId = context.env.PILOT_SUPPLIER_ID;
    const db = context.env.DB;

    const existing = await db
      .prepare(`SELECT id FROM users WHERE firebase_uid = ?`)
      .bind(jwt.uid)
      .first<{ id: string }>();
    if (existing) {
      throw new ApiError(409, 'ALREADY_REGISTERED', 'This account is already registered.');
    }

    if (!jwt.email) {
      throw new ApiError(400, 'EMAIL_REQUIRED', 'Verified email address is required to register.');
    }

    // Check pre-authorized delivery staff ONLY if email_verified === true
    if (jwt.emailVerified) {
      const preStaff = await db
        .prepare(
          `SELECT id, name, mobile, vehicle_number, status
             FROM delivery_staff
            WHERE supplier_id = ? AND lower(pre_authorized_email) = lower(?) AND user_id IS NULL`
        )
        .bind(supplierId, jwt.email)
        .first<{ id: string; name: string; mobile: string; vehicle_number: string | null; status: string }>();

      if (preStaff) {
        const userId = newId('usr');
        const now = nowIso();
        // SEC-04: Verify staff link succeeded atomically (prevents double-claim race)
        const results = await db.batch([
          db
            .prepare(
              `INSERT INTO users
                 (id, firebase_uid, email, role, name, phone, supplier_id, email_verified, status, created_at, updated_at)
               SELECT ?, ?, ?, 'DELIVERY_STAFF', ?, ?, ?, 1, 'Active', ?, ?
                WHERE EXISTS (
                  SELECT 1 FROM delivery_staff WHERE id = ? AND supplier_id = ? AND user_id IS NULL
                )`
            )
            .bind(userId, jwt.uid, jwt.email, preStaff.name, preStaff.mobile, supplierId, now, now, preStaff.id, supplierId),
          db
            .prepare(
              `UPDATE delivery_staff
                  SET user_id = ?, updated_at = ?
                WHERE id = ? AND supplier_id = ? AND user_id IS NULL
                  AND EXISTS (SELECT 1 FROM users WHERE id = ?)`
            )
            .bind(userId, now, preStaff.id, supplierId, userId),
        ]);
        if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[1]?.meta?.changes ?? 0) !== 1) {
          throw new ApiError(409, 'STAFF_ALREADY_LINKED', 'This staff account has already been linked.');
        }

        return okJson(
          {
            user: {
              id: userId,
              email: jwt.email,
              role: 'DELIVERY_STAFF',
              name: preStaff.name,
              phone: preStaff.mobile,
              supplierId,
              emailVerified: true,
              status: 'Active',
            },
            customer: null,
            staff: {
              id: preStaff.id,
              name: preStaff.name,
              mobile: preStaff.mobile,
              vehicleNumber: preStaff.vehicle_number,
              status: preStaff.status,
            },
          },
          requestId,
          201
        );
      }
    }

    const area = await db
      .prepare(`SELECT id, locality FROM service_areas WHERE id = ? AND supplier_id = ? AND status = 'Active'`)
      .bind(body.serviceAreaId, supplierId)
      .first<{ id: string; locality: string }>();
    if (!area) {
      throw new ApiError(400, 'INVALID_SERVICE_AREA', 'Selected service area is not available.');
    }

    const userId = newId('usr');
    const customerId = newId('cust');
    const now = nowIso();

    await db.batch([
      db
        .prepare(
          `INSERT INTO users
             (id, firebase_uid, email, role, name, phone, supplier_id, email_verified, status, created_at, updated_at)
           VALUES (?, ?, ?, 'CUSTOMER', ?, ?, ?, ?, 'Active', ?, ?)`
        )
        .bind(userId, jwt.uid, jwt.email, body.name, body.mobile, supplierId, jwt.emailVerified ? 1 : 0, now, now),
      db
        .prepare(
          `INSERT INTO customers
             (id, supplier_id, user_id, service_area_id, name, mobile, email, address, locality, landmark,
              deposit_balance_paise, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'Active', ?, ?)`
        )
        .bind(
          customerId,
          supplierId,
          userId,
          area.id,
          body.name,
          body.mobile,
          jwt.email,
          body.address,
          area.locality,
          body.landmark ?? null,
          now,
          now
        ),
    ]);

    return okJson(
      {
        user: {
          id: userId,
          email: jwt.email,
          role: 'CUSTOMER',
          name: body.name,
          phone: body.mobile,
          supplierId,
          emailVerified: jwt.emailVerified,
          status: 'Active',
        },
        customer: {
          id: customerId,
          name: body.name,
          mobile: body.mobile,
          email: jwt.email,
          address: body.address,
          serviceAreaId: area.id,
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
