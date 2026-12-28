import { verifyFirebaseRequest, type VerifiedFirebaseToken } from './auth';
import type { Env } from './env';
import { ApiError } from './http';

export type UserRole = 'CUSTOMER' | 'DELIVERY_STAFF' | 'SUPPLIER_ADMIN' | 'SUPER_ADMIN';

export interface Actor {
  userId: string;
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  phone: string | null;
  role: UserRole;
  supplierId: string;
  customerId: string | null;
  staffId: string | null;
}

export interface JarSummary {
  totalWithCustomer: number;
  activeFull: number;
  emptyAwaiting: number;
}

export async function authenticateJwt(request: Request, env: Pick<Env, 'FIREBASE_PROJECT_ID'>): Promise<VerifiedFirebaseToken> {
  return verifyFirebaseRequest(request, env);
}

/**
 * Verifies Firebase RS256 ID token BEFORE hitting D1, then resolves authoritative
 * role/supplier_id/customerId/staffId strictly from D1 `users` row (`status='Active'`).
 */
export async function resolveActor(request: Request, env: Pick<Env, 'DB' | 'FIREBASE_PROJECT_ID'>): Promise<Actor> {
  const jwt = await verifyFirebaseRequest(request, env);

  const user = await env.DB.prepare(
    `SELECT id, firebase_uid, email, role, name, phone, supplier_id, email_verified, status
       FROM users
      WHERE firebase_uid = ?`
  )
    .bind(jwt.uid)
    .first<{
      id: string;
      firebase_uid: string;
      email: string;
      role: UserRole;
      name: string;
      phone: string | null;
      supplier_id: string;
      email_verified: number;
      status: string;
    }>();

  if (!user) {
    throw new ApiError(403, 'USER_NOT_PROVISIONED', 'Account is not registered yet. Complete onboarding first.');
  }
  if (user.status !== 'Active') {
    throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended. Contact your water supplier.');
  }

  let customerId: string | null = null;
  let staffId: string | null = null;

  if (user.role === 'CUSTOMER') {
    const cust = await env.DB.prepare(
      `SELECT id FROM customers WHERE user_id = ? AND supplier_id = ?`
    )
      .bind(user.id, user.supplier_id)
      .first<{ id: string }>();
    customerId = cust?.id ?? null;
  } else if (user.role === 'DELIVERY_STAFF') {
    const staff = await env.DB.prepare(
      `SELECT id, status FROM delivery_staff WHERE user_id = ? AND supplier_id = ?`
    )
      .bind(user.id, user.supplier_id)
      .first<{ id: string; status: string }>();
    if (!staff || staff.status === 'Inactive') {
      throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'Delivery staff profile is inactive.');
    }
    staffId = staff.id;
  }

  return {
    userId: user.id,
    firebaseUid: user.firebase_uid,
    email: user.email,
    emailVerified: jwt.emailVerified || user.email_verified === 1,
    name: user.name,
    phone: user.phone,
    role: user.role,
    supplierId: user.supplier_id,
    customerId,
    staffId,
  };
}

export function requireRole(actor: Actor, allowed: readonly UserRole[]): void {
  if (!allowed.includes(actor.role)) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
  }
}

export function requireAdmin(actor: Actor): void {
  requireRole(actor, ['SUPPLIER_ADMIN', 'SUPER_ADMIN']);
}

export function requireStaff(actor: Actor): string {
  requireRole(actor, ['DELIVERY_STAFF']);
  if (!actor.staffId) {
    throw new ApiError(403, 'STAFF_PROFILE_MISSING', 'No delivery staff profile linked to this account.');
  }
  return actor.staffId;
}

export function requireCustomer(actor: Actor): string {
  requireRole(actor, ['CUSTOMER']);
  if (!actor.customerId) {
    throw new ApiError(403, 'CUSTOMER_PROFILE_MISSING', 'No customer profile linked to this account.');
  }
  return actor.customerId;
}

export function assertFound<T>(row: T | null | undefined, message = 'Resource not found'): T {
  if (row === null || row === undefined) {
    throw new ApiError(404, 'NOT_FOUND', message);
  }
  return row;
}

export async function getUnifiedJarSummary(db: D1Database, supplierId: string, customerId: string): Promise<JarSummary> {
  const row = await db
    .prepare(
      `SELECT
         COUNT(*) AS total_with_customer,
         COALESCE(SUM(CASE WHEN status = 'WITH_CUSTOMER' THEN 1 ELSE 0 END), 0) AS active_full,
         COALESCE(SUM(CASE WHEN status = 'EMPTY_AWAITING_COLLECTION' THEN 1 ELSE 0 END), 0) AS empty_awaiting
       FROM jars
      WHERE supplier_id = ? AND current_customer_id = ?
        AND status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')`
    )
    .bind(supplierId, customerId)
    .first<{
      total_with_customer: number;
      active_full: number;
      empty_awaiting: number;
    }>();

  return {
    totalWithCustomer: Number(row?.total_with_customer ?? 0),
    activeFull: Number(row?.active_full ?? 0),
    emptyAwaiting: Number(row?.empty_awaiting ?? 0),
  };
}
