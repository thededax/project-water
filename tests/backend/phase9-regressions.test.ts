// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as apiCatchAll } from '../../functions/api/[[path]]';
import { onRequestGet as adminOverviewGet } from '../../functions/api/v1/admin/dashboard/overview';
import { onRequestPost as createDeposit } from '../../functions/api/v1/admin/customers/[id]/deposits';
import { onRequestPost as registerPost } from '../../functions/api/v1/auth/register';
import { onRequestPost as submitUpiPost } from '../../functions/api/v1/customer/payments/[id]/submit-upi';
import { onRequestPost as transitionOrder } from '../../functions/api/v1/orders/[id]/transition';
import { onRequestGet as paymentsGet } from '../../functions/api/v1/payments/index';
import { todayDateIST } from '../../functions/lib/ids';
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

  it('cancelling an order voids payment dues, excludes cancelled orders from payments & overview totals, and rejects customer UPI submit with 422', async () => {
    const { db, raw } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });
    const custTok = await auth.signToken({ sub: 'seed_uid_cust_01', email: 'cust1@demo.invalid' });
    const today = todayDateIST();

    // Baseline totals (seeded ORD-1012 is Cancelled with unvoided PAY-2012 = 4000p, must already be excluded)
    const baseOverviewRes = await adminOverviewGet(
      makeContext(jsonReq('https://app.test/api/v1/admin/dashboard/overview', { token: adminTok }), env)
    );
    expect(baseOverviewRes.status).toBe(200);
    const baseOverview = (await baseOverviewRes.json()) as {
      data: {
        kpis: { totalOrdersToday: number; pendingVerifications: number };
        paymentCollection: { duePaise: number; outstandingPaise: number };
      };
    };

    const basePaymentsRes = await paymentsGet(
      makeContext(jsonReq('https://app.test/api/v1/payments?limit=50', { token: adminTok }), env)
    );
    expect(basePaymentsRes.status).toBe(200);
    const basePayments = (await basePaymentsRes.json()) as {
      data: {
        items: Array<{ id: string; orderId: string | null; orderStatus: string | null }>;
        totals: { duePaise: number; outstandingPaise: number; creditPaise: number };
      };
    };
    const seededCancelledPay = basePayments.data.items.find((p) => p.id === 'PAY-2012');
    expect(seededCancelledPay?.orderStatus).toBe('Cancelled');

    // Insert a today order (unpaid) and a partially-paid order to test both voiding paths
    raw.exec(`
      INSERT INTO orders (id, order_code, supplier_id, customer_id, order_type, quantity, unit_price_paise, total_amount_paise, delivery_date, slot_id, status, payment_status, expected_empty_jars, version, created_by_user_id, created_at, updated_at)
      VALUES
        ('ORD-TEST-CANCEL-1', 'OW-9001', 'SUP-BGP-01', 'CUST-001', 'ONE_TIME', 2, 4000, 8000, '${today}', 'SLOT_MORNING', 'Pending', 'Pending', 0, 1, 'usr_admin_01', '2026-12-29T01:00:00.000Z', '2026-12-29T01:00:00.000Z'),
        ('ORD-TEST-CANCEL-2', 'OW-9002', 'SUP-BGP-01', 'CUST-001', 'ONE_TIME', 3, 4000, 12000, '${today}', 'SLOT_EVENING', 'Pending', 'Partially Paid', 0, 1, 'usr_admin_01', '2026-12-29T01:05:00.000Z', '2026-12-29T01:05:00.000Z');
      INSERT INTO payments (id, payment_code, supplier_id, customer_id, order_id, billing_period, amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status, created_at, updated_at)
      VALUES
        ('PAY-TEST-CANCEL-1', 'PAY-9001', 'SUP-BGP-01', 'CUST-001', 'ORD-TEST-CANCEL-1', '${today}', 8000, 0, 8000, 0, 'Pending', '2026-12-29T01:00:00.000Z', '2026-12-29T01:00:00.000Z'),
        ('PAY-TEST-CANCEL-2', 'PAY-9002', 'SUP-BGP-01', 'CUST-001', 'ORD-TEST-CANCEL-2', '${today}', 12000, 4000, 8000, 0, 'Partially Paid', '2026-12-29T01:05:00.000Z', '2026-12-29T01:05:00.000Z');
    `);

    const beforeCancelOverviewRes = await adminOverviewGet(
      makeContext(jsonReq('https://app.test/api/v1/admin/dashboard/overview', { token: adminTok }), env)
    );
    const beforeCancelOverview = (await beforeCancelOverviewRes.json()) as {
      data: {
        kpis: { totalOrdersToday: number };
        paymentCollection: { outstandingPaise: number };
      };
    };
    expect(beforeCancelOverview.data.kpis.totalOrdersToday).toBe(baseOverview.data.kpis.totalOrdersToday + 2);
    expect(beforeCancelOverview.data.paymentCollection.outstandingPaise).toBe(
      baseOverview.data.paymentCollection.outstandingPaise + 16000
    );

    // Cancel both orders
    for (const orderId of ['ORD-TEST-CANCEL-1', 'ORD-TEST-CANCEL-2']) {
      const cancelRes = await transitionOrder(
        makeContext(
          jsonReq(`https://app.test/api/v1/orders/${orderId}/transition`, {
            token: adminTok,
            body: { toStatus: 'Cancelled', reason: 'Cancelled in test' },
          }),
          env,
          { id: orderId }
        )
      );
      expect(cancelRes.status).toBe(200);
    }

    // Verify payments rows were atomically voided
    const pay1 = await db
      .prepare(`SELECT amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status FROM payments WHERE id = 'PAY-TEST-CANCEL-1'`)
      .first<{ amount_due_paise: number; amount_paid_paise: number; outstanding_paise: number; credit_paise: number; status: string }>();
    expect(pay1).toEqual({
      amount_due_paise: 0,
      amount_paid_paise: 0,
      outstanding_paise: 0,
      credit_paise: 0,
      status: 'Pending',
    });

    const pay2 = await db
      .prepare(`SELECT amount_due_paise, amount_paid_paise, outstanding_paise, credit_paise, status FROM payments WHERE id = 'PAY-TEST-CANCEL-2'`)
      .first<{ amount_due_paise: number; amount_paid_paise: number; outstanding_paise: number; credit_paise: number; status: string }>();
    expect(pay2).toEqual({
      amount_due_paise: 0,
      amount_paid_paise: 4000,
      outstanding_paise: 0,
      credit_paise: 4000,
      status: 'Overpaid',
    });

    const ord2 = await db.prepare(`SELECT payment_status FROM orders WHERE id = 'ORD-TEST-CANCEL-2'`).first<{ payment_status: string }>();
    expect(ord2?.payment_status).toBe('Overpaid');

    // GET /api/v1/payments totals exclude cancelled orders
    const afterPaymentsRes = await paymentsGet(
      makeContext(jsonReq('https://app.test/api/v1/payments?limit=50', { token: adminTok }), env)
    );
    expect(afterPaymentsRes.status).toBe(200);
    const afterPayments = (await afterPaymentsRes.json()) as {
      data: {
        items: Array<{ id: string; orderStatus: string | null }>;
        totals: { duePaise: number; outstandingPaise: number; creditPaise: number };
      };
    };
    expect(afterPayments.data.totals.duePaise).toBe(basePayments.data.totals.duePaise);
    expect(afterPayments.data.totals.outstandingPaise).toBe(basePayments.data.totals.outstandingPaise);
    expect(afterPayments.data.totals.creditPaise).toBe(basePayments.data.totals.creditPaise);
    expect(afterPayments.data.items.find((p) => p.id === 'PAY-TEST-CANCEL-1')?.orderStatus).toBe('Cancelled');

    // GET /api/v1/admin/dashboard/overview excludes cancelled orders from totalOrdersToday & outstandingPaise
    const afterOverviewRes = await adminOverviewGet(
      makeContext(jsonReq('https://app.test/api/v1/admin/dashboard/overview', { token: adminTok }), env)
    );
    expect(afterOverviewRes.status).toBe(200);
    const afterOverview = (await afterOverviewRes.json()) as {
      data: {
        kpis: { totalOrdersToday: number };
        paymentCollection: { duePaise: number; outstandingPaise: number };
      };
    };
    expect(afterOverview.data.kpis.totalOrdersToday).toBe(baseOverview.data.kpis.totalOrdersToday);
    expect(afterOverview.data.paymentCollection.duePaise).toBe(baseOverview.data.paymentCollection.duePaise);
    expect(afterOverview.data.paymentCollection.outstandingPaise).toBe(baseOverview.data.paymentCollection.outstandingPaise);

    // Cancelling ORD-1005 also excludes its pending verification entry pe_1005 from pendingVerifications
    const cancel1005Res = await transitionOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/orders/ORD-1005/transition', {
          token: adminTok,
          body: { toStatus: 'Cancelled', reason: 'Exclude pending verification test' },
        }),
        env,
        { id: 'ORD-1005' }
      )
    );
    expect(cancel1005Res.status).toBe(200);
    const after1005OverviewRes = await adminOverviewGet(
      makeContext(jsonReq('https://app.test/api/v1/admin/dashboard/overview', { token: adminTok }), env)
    );
    const after1005Overview = (await after1005OverviewRes.json()) as {
      data: { kpis: { pendingVerifications: number } };
    };
    expect(after1005Overview.data.kpis.pendingVerifications).toBe(baseOverview.data.kpis.pendingVerifications - 1);

    // Customer cannot submit UPI payment for a cancelled order (422)
    const submitRes = await submitUpiPost(
      makeContext(
        jsonReq('https://app.test/api/v1/customer/payments/PAY-TEST-CANCEL-1/submit-upi', {
          token: custTok,
          idemKey: 'idem-cancel-upi-1',
          body: { amountPaise: 8000, upiUtrRef: 'UTR9999999991' },
        }),
        env,
        { id: 'PAY-TEST-CANCEL-1' }
      )
    );
    expect(submitRes.status).toBe(422);
    const submitBody = (await submitRes.json()) as { ok: boolean; error: { code: string } };
    expect(submitBody.ok).toBe(false);
    expect(submitBody.error.code).toBe('ORDER_CANCELLED');
  });
});
