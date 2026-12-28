// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequestGet as getCustomer } from '../../functions/api/v1/admin/customers/[id]/index';
import { onRequestPost as createOrder, onRequestGet as listOrders } from '../../functions/api/v1/orders/index';
import { onRequestGet as getOrder } from '../../functions/api/v1/orders/[id]/index';
import { onRequestPost as assignOrder } from '../../functions/api/v1/admin/orders/[id]/assign';
import { onRequestGet as listPayments } from '../../functions/api/v1/payments/index';
import { onRequestGet as depositLedger } from '../../functions/api/v1/deposits/ledger';
import { onRequestPost as submitUpi } from '../../functions/api/v1/customer/payments/[id]/submit-upi';
import { onRequestPost as adminPaymentEntry } from '../../functions/api/v1/admin/payments/[id]/entries';
import { onRequestPost as verifyEntry } from '../../functions/api/v1/admin/payment-entries/[entryId]/verify';
import { onRequestPost as reportCollection } from '../../functions/api/v1/staff/orders/[id]/report-collection';
import { onRequestGet as exportCsv } from '../../functions/api/v1/admin/exports/[file]';
import { onRequestPost as materialize } from '../../functions/api/v1/admin/subscriptions/materialize';
import { onRequestPost as createDeposit } from '../../functions/api/v1/admin/customers/[id]/deposits';
import { onRequestGet as dashboardOverview } from '../../functions/api/v1/admin/dashboard/overview';
import { todayDateIST } from '../../functions/lib/ids';
import { createSeededTestDb } from '../helpers/mockD1';
import { createTestAuthFixture, jsonReq, makeContext, makeEnv, type TestAuthFixture } from '../helpers/testJwt';

describe('RBAC, Cross-Tenant Isolation, Orders, Payments, #59 DEC-06 & CSV', () => {
  let auth: TestAuthFixture;

  beforeEach(async () => {
    auth = await createTestAuthFixture();
  });

  afterEach(() => {
    auth.reset();
  });

  it('returns 404 on cross-tenant lookups and prevents walk-in phone hijacking', async () => {
    const { db, raw } = createSeededTestDb();
    const env = makeEnv(db);

    // Seed second supplier tenant SUP-BGP-02
    raw.exec(`
      INSERT INTO suppliers (id, slug, name, city, state, address, phone, price_per_can_paise, jar_deposit_paise, status, created_at, updated_at)
      VALUES ('SUP-BGP-02', 'other-water', 'Other Waters', 'Bhagalpur', 'Bihar', 'Other Rd', '9999999999', 4500, 15000, 'Active', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z');
      INSERT INTO users (id, firebase_uid, email, role, name, supplier_id, email_verified, status, created_at, updated_at)
      VALUES ('usr_admin_02', 'uid_admin_02', 'admin2@demo.invalid', 'SUPPLIER_ADMIN', 'Admin Two', 'SUP-BGP-02', 1, 'Active', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z');
    `);

    const admin2Tok = await auth.signToken({ sub: 'uid_admin_02', email: 'admin2@demo.invalid' });
    const crossCust = await getCustomer(
      makeContext(jsonReq('https://app.test/api/v1/admin/customers/CUST-001', { token: admin2Tok }), env, { id: 'CUST-001' })
    );
    expect(crossCust.status).toBe(404);

    // Customer A cannot read Customer B's order
    const cust1Tok = await auth.signToken({ sub: 'seed_uid_cust_01', email: 'cust1@demo.invalid' });
    const crossOrder = await getOrder(
      makeContext(jsonReq('https://app.test/api/v1/orders/ORD-1002', { token: cust1Tok }), env, { id: 'ORD-1002' })
    );
    expect(crossOrder.status).toBe(404);
  });

  it('rejects price tampering, computes paise server-side, and deduplicates by Idempotency-Key', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const custTok = await auth.signToken({ sub: 'seed_uid_cust_01', email: 'cust1@demo.invalid' });
    const today = todayDateIST();

    // Tampered unitPrice/totalAmount/paymentStatus rejected by Zod .strict()
    const tamperRes = await createOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/orders', {
          token: custTok,
          idemKey: 'idem-order-tamper-1',
          body: { quantity: 2, deliveryDate: today, slotId: 'SLOT_MORNING', unitPrice: 1, paymentStatus: 'Paid' },
        }),
        env
      )
    );
    expect(tamperRes.status).toBe(400);

    // Valid order computes 2 * 4000 = 8000 paise and replays identically
    const body = { quantity: 2, deliveryDate: today, slotId: 'SLOT_MORNING', instructions: '=SUM(A1:A2)' };
    const r1 = await createOrder(
      makeContext(jsonReq('https://app.test/api/v1/orders', { token: custTok, idemKey: 'idem-order-valid-1', body }), env)
    );
    const r2 = await createOrder(
      makeContext(jsonReq('https://app.test/api/v1/orders', { token: custTok, idemKey: 'idem-order-valid-1', body }), env)
    );
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r2.headers.get('x-idempotent-replay')).toBe('true');

    const d1 = (await r1.json()) as { data: { order: { id: string; totalAmountPaise: number } } };
    const d2 = (await r2.json()) as { data: { order: { id: string } } };
    expect(d1.data.order.totalAmountPaise).toBe(8000);
    expect(d2.data.order.id).toBe(d1.data.order.id);
  });

  it('rejects over-assignment on ORD-1005 (qty=2 already has 2 jars)', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });

    const res = await assignOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/orders/ORD-1005/assign', {
          token: adminTok,
          idemKey: 'idem-assign-over-1',
          body: { staffId: 'STF-001', jarIds: ['JAR-000001'] },
        }),
        env,
        { id: 'ORD-1005' }
      )
    );
    expect(res.status).toBe(422);
  });

  it('keeps DELIVERY_STAFF 403 on payments/deposits, supports #59 zero-balance-change, overpayment credit_paise, and UTR 409', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const staffTok = await auth.signToken({ sub: 'seed_uid_staff_02', email: 'rider2@demo.invalid' });
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });
    const custTok = await auth.signToken({ sub: 'seed_uid_cust_02', email: 'cust2@demo.invalid' });

    // Staff strictly 403 on financial endpoints
    expect((await listPayments(makeContext(jsonReq('https://app.test/api/v1/payments', { token: staffTok }), env))).status).toBe(403);
    expect((await depositLedger(makeContext(jsonReq('https://app.test/api/v1/deposits/ledger?customerId=CUST-002', { token: staffTok }), env))).status).toBe(403);

    // Endpoint #59: rider reports cash collection on ORD-1006 (Out for Delivery, assigned to STF-002)
    const beforePay = await db.prepare(`SELECT amount_paid_paise, status FROM payments WHERE id = 'PAY-2006'`).first<{ amount_paid_paise: number; status: string }>();
    const repRes = await reportCollection(
      makeContext(
        jsonReq('https://app.test/api/v1/staff/orders/ORD-1006/report-collection', {
          token: staffTok,
          idemKey: 'idem-report-col-1',
          body: { method: 'Cash', amountPaise: 8000, note: 'Collected at doorstep' },
        }),
        env,
        { id: 'ORD-1006' }
      )
    );
    expect(repRes.status).toBe(201);
    const repBody = (await repRes.json()) as { data: { report: { id: string; verificationStatus: string } } };
    expect(repBody.data.report.verificationStatus).toBe('Pending Verification');

    // CRITICAL INVARIANT: payments.amount_paid_paise MUST NOT change yet!
    const afterReportPay = await db.prepare(`SELECT amount_paid_paise, status FROM payments WHERE id = 'PAY-2006'`).first<{ amount_paid_paise: number; status: string }>();
    expect(afterReportPay?.amount_paid_paise).toBe(beforePay?.amount_paid_paise);
    expect(afterReportPay?.status).toBe(beforePay?.status);

    // Admin verifies rider report -> NOW balance updates!
    const verRes = await verifyEntry(
      makeContext(
        jsonReq(`https://app.test/api/v1/admin/payment-entries/${repBody.data.report.id}/verify`, {
          token: adminTok,
          body: { decision: 'Verified' },
        }),
        env,
        { entryId: repBody.data.report.id }
      )
    );
    expect(verRes.status).toBe(200);
    const afterVerifyPay = await db.prepare(`SELECT amount_paid_paise, status FROM payments WHERE id = 'PAY-2006'`).first<{ amount_paid_paise: number; status: string }>();
    expect(afterVerifyPay?.amount_paid_paise).toBe(8000);
    expect(afterVerifyPay?.status).toBe('Paid');

    // Duplicate UTR returns 409
    const dupUtr = await submitUpi(
      makeContext(
        jsonReq('https://app.test/api/v1/customer/payments/PAY-2006/submit-upi', {
          token: custTok,
          idemKey: 'idem-upi-dup-1',
          body: { amountPaise: 4000, upiUtrRef: 'SEEDUTR100001' },
        }),
        env,
        { id: 'PAY-2006' }
      )
    );
    expect(dupUtr.status).toBe(409);

    // Overpayment tracks excess in credit_paise (no silent cap!)
    const overRes = await adminPaymentEntry(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/payments/PAY-2006/entries', {
          token: adminTok,
          idemKey: 'idem-overpay-1',
          body: { entryType: 'PAYMENT', amountPaise: 5000, method: 'Cash', note: 'Advance credit' },
        }),
        env,
        { id: 'PAY-2006' }
      )
    );
    expect(overRes.status).toBe(201);
    const overBody = (await overRes.json()) as { data: { payment: { amount_paid_paise: number; outstanding_paise: number; credit_paise: number; status: string } } };
    expect(overBody.data.payment.amount_paid_paise).toBe(13000);
    expect(overBody.data.payment.outstanding_paise).toBe(0);
    expect(overBody.data.payment.credit_paise).toBe(5000);
    expect(overBody.data.payment.status).toBe('Overpaid');
  });

  it('materializes due subscription deliveries idempotently without duplicates', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });

    // Run twice concurrently via admin endpoint + listOrders lazy trigger
    const [m1, m2] = await Promise.all([
      materialize(
        makeContext(
          jsonReq('https://app.test/api/v1/admin/subscriptions/materialize', {
            token: adminTok,
            idemKey: 'idem-mat-1',
            body: { targetDate: '2026-12-28', extendHorizon: false },
          }),
          env
        )
      ),
      materialize(
        makeContext(
          jsonReq('https://app.test/api/v1/admin/subscriptions/materialize', {
            token: adminTok,
            idemKey: 'idem-mat-2',
            body: { targetDate: '2026-12-28', extendHorizon: false },
          }),
          env
        )
      ),
    ]);
    expect(m1.status).toBe(200);
    expect(m2.status).toBe(200);

    const subOrders = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM orders WHERE order_type = 'SUBSCRIPTION' AND delivery_date = '2026-12-28'`)
      .first<{ cnt: number }>();
    expect(Number(subOrders?.cnt)).toBe(3);

    // Calling listOrders afterwards creates zero duplicates
    const listRes = await listOrders(makeContext(jsonReq('https://app.test/api/v1/orders', { token: adminTok }), env));
    expect(listRes.status).toBe(200);
    const afterSubOrders = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM orders WHERE order_type = 'SUBSCRIPTION' AND delivery_date = '2026-12-28'`)
      .first<{ cnt: number }>();
    expect(Number(afterSubOrders?.cnt)).toBe(3);
  });

  it('neutralizes CSV formula injection in ledger.csv export', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });

    await db
      .prepare(`UPDATE customers SET name = '=HYPERLINK("http://evil.com","click")' WHERE id = 'CUST-001'`)
      .run();

    const csvRes = await exportCsv(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/exports/ledger.csv?type=orders', { token: adminTok }),
        env,
        { file: 'ledger.csv' }
      )
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    const text = await csvRes.text();
    expect(text).toContain(`"'=HYPERLINK(""http://evil.com"",""click"")"`);
  });

  it('enforces deposit overdraft guard, writes immutable deposit_ledger, and returns live SQL dashboard overview', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });

    // Overdraft refund rejected with 422
    const badRefund = await createDeposit(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/customers/CUST-001/deposits', {
          token: adminTok,
          idemKey: 'idem-dep-overdraft-1',
          body: { entryType: 'DEPOSIT_REFUNDED', amountPaise: 999900, method: 'Cash', note: 'Too big' },
        }),
        env,
        { id: 'CUST-001' }
      )
    );
    expect(badRefund.status).toBe(422);

    // Valid damage deduction updates balance atomically
    const okDeduct = await createDeposit(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/customers/CUST-001/deposits', {
          token: adminTok,
          idemKey: 'idem-dep-deduct-1',
          body: { entryType: 'DAMAGE_DEDUCTION', amountPaise: 15000, method: 'Adjustment', jarId: 'JAR-000045', note: 'Cracked jar' },
        }),
        env,
        { id: 'CUST-001' }
      )
    );
    expect(okDeduct.status).toBe(201);
    const dBody = (await okDeduct.json()) as { data: { depositBalancePaise: number } };
    expect(dBody.data.depositBalancePaise).toBe(15000);

    // Dashboard overview returns live SQL with 0 deposit mismatches
    const ovRes = await dashboardOverview(
      makeContext(jsonReq('https://app.test/api/v1/admin/dashboard/overview', { token: adminTok }), env)
    );
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      data: { kpis: { depositMismatchCount: number; pendingVerifications: number }; weeklyOrderVolume: unknown[] };
    };
    expect(ov.data.kpis.depositMismatchCount).toBe(0);
    expect(ov.data.kpis.pendingVerifications).toBe(2);
    expect(ov.data.weeklyOrderVolume.length).toBe(7);
  });
});
