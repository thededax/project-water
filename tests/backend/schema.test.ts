// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createSeededTestDb } from '../helpers/mockD1';

describe('D1 Schema, Triggers & Seed Integrity', () => {
  it('loads all 25 tables and enforces seed reconciliation invariants', async () => {
    const { db } = createSeededTestDb();

    const tables = await db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC`)
      .all<{ name: string }>();
    expect(tables.results.length).toBe(25);

    // Fix ISS-06: ORD-1005 (qty=2) must reserve EXACTLY 2 active jars
    const ord1005 = await db
      .prepare(`SELECT quantity FROM orders WHERE id = 'ORD-1005'`)
      .first<{ quantity: number }>();
    const ord1005Assign = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM jar_assignments WHERE order_id = 'ORD-1005' AND status = 'Active'`)
      .first<{ cnt: number }>();
    expect(ord1005?.quantity).toBe(2);
    expect(Number(ord1005Assign?.cnt)).toBe(2);

    // Zero deposit reconciliation mismatches
    const depMismatches = await db
      .prepare(
        `SELECT c.id, c.deposit_balance_paise, COALESCE(SUM(dl.signed_delta_paise), 0) AS ledger_sum
           FROM customers c
           LEFT JOIN deposit_ledger dl ON dl.customer_id = c.id
          GROUP BY c.id
         HAVING c.deposit_balance_paise != ledger_sum`
      )
      .all();
    expect(depMismatches.results.length).toBe(0);

    // Zero payment reconciliation mismatches
    const payMismatches = await db
      .prepare(
        `SELECT p.id, p.amount_paid_paise,
                COALESCE(SUM(CASE WHEN pe.verification_status='Verified' AND pe.entry_type='PAYMENT' THEN pe.amount_paise ELSE 0 END), 0) AS ver_sum
           FROM payments p
           LEFT JOIN payment_entries pe ON pe.payment_id = p.id
          GROUP BY p.id
         HAVING p.amount_paid_paise != ver_sum`
      )
      .all();
    expect(payMismatches.results.length).toBe(0);

    // Every jar's latest movement matches jars.status
    const statusMismatches = await db
      .prepare(
        `SELECT j.id, j.status, jm.new_status
           FROM jars j
           JOIN jar_movements jm ON jm.jar_id = j.id
          WHERE jm.new_status != j.status`
      )
      .all();
    expect(statusMismatches.results.length).toBe(0);

    // COLLECTION_REPORTED notification category accepted by CHECK constraint
    const colNotif = await db
      .prepare(`SELECT category FROM notifications WHERE category = 'COLLECTION_REPORTED'`)
      .first<{ category: string }>();
    expect(colNotif?.category).toBe('COLLECTION_REPORTED');
  });

  it('aborts UPDATE/DELETE on immutable ledgers via SQLite triggers', () => {
    const { raw } = createSeededTestDb();

    expect(() => raw.exec(`UPDATE jar_movements SET notes = 'tampered' WHERE id = 'mov_seed_JAR-000001'`)).toThrow(/append-only/);
    expect(() => raw.exec(`DELETE FROM jar_movements WHERE id = 'mov_seed_JAR-000001'`)).toThrow(/append-only/);

    expect(() => raw.exec(`UPDATE deposit_ledger SET signed_delta_paise = 999999`)).toThrow(/append-only/);
    expect(() => raw.exec(`DELETE FROM deposit_ledger`)).toThrow(/append-only/);

    raw.exec(
      `INSERT INTO qr_scan_logs (id, supplier_id, jar_id, order_id, staff_id, actor_user_id, scan_mode, code_sha256, code_preview, verification_result, source, message, created_at)
       VALUES ('qsl_t1', 'SUP-BGP-01', NULL, NULL, NULL, 'usr_admin_01', 'LOOKUP', 'abc', '****1234', 'UNREGISTERED_JAR', 'ONLINE', 'test', '2026-12-28T00:00:00Z')`
    );
    expect(() => raw.exec(`UPDATE qr_scan_logs SET message = 'hack' WHERE id = 'qsl_t1'`)).toThrow(/append-only/);
    expect(() => raw.exec(`DELETE FROM qr_scan_logs WHERE id = 'qsl_t1'`)).toThrow(/append-only/);

    raw.exec(
      `INSERT INTO audit_logs (id, supplier_id, actor_user_id, actor_role, action, entity_type, entity_id, request_id, created_at)
       VALUES ('aud_t1', 'SUP-BGP-01', 'usr_admin_01', 'SUPPLIER_ADMIN', 'TEST', 'test', '1', 'r1', '2026-12-28T00:00:00Z')`
    );
    expect(() => raw.exec(`UPDATE audit_logs SET action = 'FAKE' WHERE id = 'aud_t1'`)).toThrow(/append-only/);
    expect(() => raw.exec(`DELETE FROM audit_logs WHERE id = 'aud_t1'`)).toThrow(/append-only/);

    // payment_entries: cannot delete or modify amount_paise, and cannot modify once Verified
    expect(() => raw.exec(`DELETE FROM payment_entries WHERE id = 'pe_1001'`)).toThrow(/append-only/);
    expect(() => raw.exec(`UPDATE payment_entries SET amount_paise = 1 WHERE id = 'pe_1003'`)).toThrow(/immutable/);
    expect(() => raw.exec(`UPDATE payment_entries SET verification_status = 'Rejected' WHERE id = 'pe_1001'`)).toThrow(/immutable/);
  });

  it('enforces UNIQUE(supplier_id, upi_utr_ref) while allowing multiple NULLs', () => {
    const { raw } = createSeededTestDb();
    expect(() =>
      raw.exec(
        `INSERT INTO payment_entries (id, payment_id, supplier_id, customer_id, entry_type, amount_paise, method, verification_status, upi_utr_ref, recorded_by_user_id, created_at)
         VALUES ('pe_dup', 'PAY-2002', 'SUP-BGP-01', 'CUST-002', 'PAYMENT', 4000, 'UPI', 'Pending Verification', 'SEEDUTR100001', 'usr_cust_02', '2026-12-28T05:00:00Z')`
      )
    ).toThrow(/UNIQUE constraint failed/);
  });
});
