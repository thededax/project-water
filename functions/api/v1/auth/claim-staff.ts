import { z } from 'zod';
import { buildAuditStmt, computeIpHash } from '../../../lib/audit';
import type { Env } from '../../../lib/env';
import { ApiError, okJson, readJsonBody, withApi } from '../../../lib/http';
import { newId, nowIso } from '../../../lib/ids';
import { authenticateJwt } from '../../../lib/rbac';

const claimStaffSchema = z
  .object({
    staffId: z.string().trim().min(3).max(80).optional(),
  })
  .strict();

// POST /api/v1/auth/claim-staff
// Secure 1-tap onboarding for a pre-authorized delivery rider opening their personal /login/delivery/:staffId link.
// NEVER creates a Customer row, requires email_verified === true, and enforces exact staffId match when supplied.
export const onRequestPost: PagesFunction<Env> = async (context) =>
  withApi(context.request, context, async (requestId) => {
    const jwt = await authenticateJwt(context.request, context.env);
    const body = claimStaffSchema.parse(await readJsonBody(context.request));
    const supplierId = context.env.PILOT_SUPPLIER_ID;
    const db = context.env.DB;

    if (!jwt.email || !jwt.emailVerified) {
      throw new ApiError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please sign in with Google or verify your email address before activating a delivery staff account.'
      );
    }

    const existing = await db
      .prepare(`SELECT id, role FROM users WHERE firebase_uid = ?`)
      .bind(jwt.uid)
      .first<{ id: string; role: string }>();
    if (existing) {
      throw new ApiError(409, 'ALREADY_REGISTERED', 'This account is already registered.');
    }

    const preStaff = body.staffId
      ? await db
          .prepare(
            `SELECT id, name, mobile, vehicle_number, status
               FROM delivery_staff
              WHERE supplier_id = ? AND id = ? AND lower(pre_authorized_email) = lower(?) AND user_id IS NULL`
          )
          .bind(supplierId, body.staffId, jwt.email)
          .first<{ id: string; name: string; mobile: string; vehicle_number: string | null; status: string }>()
      : await db
          .prepare(
            `SELECT id, name, mobile, vehicle_number, status
               FROM delivery_staff
              WHERE supplier_id = ? AND lower(pre_authorized_email) = lower(?) AND user_id IS NULL`
          )
          .bind(supplierId, jwt.email)
          .first<{ id: string; name: string; mobile: string; vehicle_number: string | null; status: string }>();

    if (!preStaff) {
      throw new ApiError(
        403,
        'STAFF_NOT_AUTHORIZED',
        'This email is not pre-authorized for this delivery staff link. Ask your plant owner to verify your Gmail address in Supplier CRM → Staff.'
      );
    }

    const userId = newId('usr');
    const now = nowIso();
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

    const ipHash = await computeIpHash(context.request, context.env);
    await buildAuditStmt(db, {
      supplierId,
      actorUserId: userId,
      actorRole: 'DELIVERY_STAFF',
      action: 'STAFF_ACCOUNT_CLAIMED',
      entityType: 'delivery_staff',
      entityId: preStaff.id,
      after: { userId, email: jwt.email },
      ipHash,
      requestId,
    }).run();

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
  });
