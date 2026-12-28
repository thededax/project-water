// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as apiCatchAll } from '../../functions/api/[[path]]';
import { onRequestPost as transitionOrder } from '../../functions/api/v1/orders/[id]/transition';
import { onRequestPost as createDeposit } from '../../functions/api/v1/admin/customers/[id]/deposits';
import { onRequestPost as registerPost } from '../../functions/api/v1/auth/register';
import { createSeededTestDb } from '../helpers/mockD1';
import { createTestAuthFixture, jsonReq, makeContext, makeEnv, type TestAuthFixture } from '../helpers/testJwt';

describe('Phase 9 Backend & Security Regression Fixes', () => {
  let auth: TestAuthFixture;

  beforeEach(async () => {
    auth = await createTestAuthFixture();
  });

  afterEach(() => {
    auth.reset();
  });

  it('QA-01/SEC-01: catch-all returns 404 JSON envelope for unmatched /api/* routes', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const res = await apiCatchAll(makeContext(jsonReq('https://app.test/api/v1/nonexistent'), env));
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('QA-03: cancelling an order atomically releases assigned jars back to AVAILABLE_AT_PLANT', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });

    // ORD-1005 is Preparing with JAR-000021 & JAR-000022 actively assigned
    const res = await transitionOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/orders/ORD-1005/transition', {
          token: adminTok,
          body: { toStatus: 'Cancelled', reason: 'Customer cancelled delivery' },
        }),
        env,
        { id: 'ORD-1005' }
      )
    );
    expect(res.status).toBe(200);

    const jars = await db
      .prepare(`SELECT id, status, current_staff_id, current_order_id FROM jars WHERE id IN ('JAR-000021', 'JAR-000022') ORDER BY id`)
      .all<{ id: string; status: string; current_staff_id: string | null; current_order_id: string | null }>();
    expect(jars.results).toHaveLength(2);
    for (const j of jars.results) {
      expect(j.status).toBe('AVAILABLE_AT_PLANT');
      expect(j.current_staff_id).toBeNull();
      expect(j.current_order_id).toBeNull();
    }

    const activeAssign = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM jar_assignments WHERE order_id = 'ORD-1005' AND status = 'Active'`)
      .first<{ cnt: number }>();
    expect(Number(activeAssign?.cnt)).toBe(0);

    const movCount = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM jar_movements WHERE order_id = 'ORD-1005' AND movement_type = 'UNASSIGNED_TO_PLANT'`)
      .first<{ cnt: number }>();
    expect(Number(movCount?.cnt)).toBe(2);
  });

  it('SEC-03: deposit ledger rejects cross-tenant or nonexistent jarId with 404', async () => {
    const { db, raw } = createSeededTestDb();
    const env = makeEnv(db);
    raw.exec(`
      INSERT INTO suppliers (id, slug, name, city, state, address, phone, price_per_can_paise, jar_deposit_paise, status, created_at, updated_at)
      VALUES ('SUP-BGP-02', 'other-water', 'Other Waters', 'Bhagalpur', 'Bihar', 'Other Rd', '9999999999', 4500, 15000, 'Active', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z');
      INSERT INTO jars (id, label_code, qr_token_hash, qr_token_version, supplier_id, status, version, registered_at, last_movement_at, created_at, updated_at)
      VALUES ('JAR-OTHER-01', 'JAR-900001', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1, 'SUP-BGP-02', 'AVAILABLE_AT_PLANT', 1, '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z');
    `);

    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });
    const res = await createDeposit(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/customers/CUST-001/deposits', {
          token: adminTok,
          idemKey: 'idem-dep-cross-jar-1',
          body: { entryType: 'DAMAGE_DEDUCTION', amountPaise: 15000, method: 'Adjustment', jarId: 'JAR-OTHER-01', note: 'Foreign jar' },
        }),
        env,
        { id: 'CUST-001' }
      )
    );
    expect(res.status).toBe(404);
  });

  it('SEC-04: already-claimed pre-authorized staff email cannot be double-linked to a second UID', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    // STF-001 is already linked to rider1@demo.invalid -> second Firebase UID must NOT link to STF-001
    const secondUidTok = await auth.signToken({
      sub: 'uid_second_attacker',
      email: 'rider1@demo.invalid',
      email_verified: true,
    });
    const res = await registerPost(
      makeContext(
        jsonReq('https://app.test/api/v1/auth/register', {
          token: secondUidTok,
          body: { name: 'Second User', mobile: '9876543299', address: '123 Test Rd', serviceAreaId: 'AREA-01' },
        }),
        env
      )
    );
    // UNIQUE(supplier_id, lower(email)) blocks second user with 409
    expect(res.status).toBe(409);

    const staff = await db.prepare(`SELECT user_id FROM delivery_staff WHERE id = 'STF-001'`).first<{ user_id: string }>();
    expect(staff?.user_id).toBe('usr_staff_01');
  });
});
