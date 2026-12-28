// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequestGet as getMe } from '../../functions/api/v1/me';
import { onRequestPost as registerPost } from '../../functions/api/v1/auth/register';
import { createSeededTestDb } from '../helpers/mockD1';
import { createTestAuthFixture, jsonReq, makeContext, makeEnv, type TestAuthFixture } from '../helpers/testJwt';

describe('Firebase RS256 JWKS Auth & Register Hardening', () => {
  let auth: TestAuthFixture;

  beforeEach(async () => {
    auth = await createTestAuthFixture();
  });

  afterEach(() => {
    auth.reset();
  });

  it('accepts valid RS256 token and resolves authoritative D1 user', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const token = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });
    const res = await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token }), env));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data: { user: { role: string } } };
    expect(body.ok).toBe(true);
    expect(body.data.user.role).toBe('SUPPLIER_ADMIN');
  });

  it('rejects expired, wrong-aud, wrong-iss, alg:none, and unknown-kid with cooldown', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);

    const expired = await auth.signToken({ sub: 'seed_uid_admin_01', expOffsetSec: -120, iatOffsetSec: -200 });
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: expired }), env))).status).toBe(401);

    const wrongAud = await auth.signToken({ sub: 'seed_uid_admin_01', aud: 'other-firebase-project' });
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: wrongAud }), env))).status).toBe(401);

    const wrongIss = await auth.signToken({ sub: 'seed_uid_admin_01', iss: 'https://evil.example.com' });
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: wrongIss }), env))).status).toBe(401);

    // alg:none forged token
    const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const noneJwt = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'seed_uid_admin_01', aud: env.FIREBASE_PROJECT_ID })}.`;
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: noneJwt }), env))).status).toBe(401);

    // Unknown kid triggers refresh once then obeys 60s cooldown
    const valid = await auth.signToken({ sub: 'seed_uid_admin_01' });
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: valid }), env))).status).toBe(200);
    const fetchesBefore = auth.getJwksFetchCount();

    const unknown1 = await auth.signToken({ sub: 'seed_uid_admin_01', kid: 'unknown-kid-A' });
    const unknown2 = await auth.signToken({ sub: 'seed_uid_admin_01', kid: 'unknown-kid-B' });
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: unknown1 }), env))).status).toBe(401);
    expect((await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token: unknown2 }), env))).status).toBe(401);
    expect(auth.getJwksFetchCount() - fetchesBefore).toBe(1);
  });

  it('revokes suspended D1 user immediately even with fresh valid JWT', async () => {
    const { db } = createSeededTestDb();
    await db.prepare(`UPDATE users SET status = 'Suspended' WHERE id = 'usr_cust_01'`).run();
    const env = makeEnv(db);
    const token = await auth.signToken({ sub: 'seed_uid_cust_01', email: 'cust1@demo.invalid' });
    const res = await getMe(makeContext(jsonReq('https://app.test/api/v1/me', { token }), env));
    expect(res.status).toBe(403);
  });

  it('blocks mass assignment on /auth/register and gates staff link on email_verified', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);

    const newUidToken = await auth.signToken({ sub: 'brand_new_uid_1', email: 'new@demo.invalid', email_verified: true });
    const evilRes = await registerPost(
      makeContext(
        jsonReq('https://app.test/api/v1/auth/register', {
          token: newUidToken,
          body: {
            name: 'Attacker',
            mobile: '9876543210',
            address: '123 Test Rd Bhagalpur',
            serviceAreaId: 'AREA-01',
            role: 'SUPPLIER_ADMIN',
            customerId: 'CUST-001',
          },
        }),
        env
      )
    );
    expect(evilRes.status).toBe(400);

    // Pre-authorize two staff member emails to test unverified vs verified separately
    await db
      .prepare(
        `INSERT INTO delivery_staff (id, supplier_id, user_id, pre_authorized_email, name, mobile, status, created_at, updated_at)
         VALUES
           ('STF-UNV', 'SUP-BGP-01', NULL, 'unvrider@demo.invalid', 'Unverified Rider', '9876500001', 'Active', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z'),
           ('STF-VER', 'SUP-BGP-01', NULL, 'verrider@demo.invalid', 'Verified Rider', '9876500003', 'Active', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z')`
      )
      .run();

    // Unverified email MUST NOT claim delivery staff role
    const unverifiedToken = await auth.signToken({ sub: 'uid_unverified_rider', email: 'unvrider@demo.invalid', email_verified: false });
    const unvRes = await registerPost(
      makeContext(
        jsonReq('https://app.test/api/v1/auth/register', {
          token: unverifiedToken,
          body: { name: 'Fake Rider', mobile: '9876500002', address: '123 Street Rd', serviceAreaId: 'AREA-01' },
        }),
        env
      )
    );
    expect(unvRes.status).toBe(201);
    const unvBody = (await unvRes.json()) as { data: { user: { role: string } } };
    expect(unvBody.data.user.role).toBe('CUSTOMER');

    // Verified email links to pre-authorized DELIVERY_STAFF
    const verifiedToken = await auth.signToken({ sub: 'uid_verified_rider', email: 'verrider@demo.invalid', email_verified: true });
    const verRes = await registerPost(
      makeContext(
        jsonReq('https://app.test/api/v1/auth/register', {
          token: verifiedToken,
          body: { name: 'Verified Rider', mobile: '9876500003', address: '123 Street Rd', serviceAreaId: 'AREA-01' },
        }),
        env
      )
    );
    expect(verRes.status).toBe(201);
    const verBody = (await verRes.json()) as { data: { user: { role: string }; staff: { id: string } } };
    expect(verBody.data.user.role).toBe('DELIVERY_STAFF');
    expect(verBody.data.staff.id).toBe('STF-VER');
  });
});
