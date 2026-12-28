// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onRequestPost as createJars } from '../../functions/api/v1/admin/jars/index';
import { onRequestPost as rotateToken } from '../../functions/api/v1/admin/jars/[id]/rotate-token';
import { onRequestPost as jarTransition } from '../../functions/api/v1/admin/jars/[id]/transition';
import { onRequestPost as assignOrder } from '../../functions/api/v1/admin/orders/[id]/assign';
import { onRequestPost as startOrder } from '../../functions/api/v1/staff/orders/[id]/start';
import { onRequestPost as completeOrder } from '../../functions/api/v1/staff/orders/[id]/complete';
import { onRequestPost as deliverScan } from '../../functions/api/v1/staff/scans/deliver';
import { onRequestPost as collectScan } from '../../functions/api/v1/staff/scans/collect';
import { onRequestPost as syncScans } from '../../functions/api/v1/scans/sync';
import { createSeededTestDb } from '../helpers/mockD1';
import { createTestAuthFixture, jsonReq, makeContext, makeEnv, type TestAuthFixture } from '../helpers/testJwt';

describe('Opaque QR Tokens, Atomic Scans, Replay Block, Rotation & Offline Sync', () => {
  let auth: TestAuthFixture;

  beforeEach(async () => {
    auth = await createTestAuthFixture();
  });

  afterEach(() => {
    auth.reset();
  });

  it('creates CSPRNG opaque QR tokens (hash-only at rest), delivers, blocks replay, logs UNREGISTERED_JAR, rotates token, and syncs offline conflicts', async () => {
    const { db } = createSeededTestDb();
    const env = makeEnv(db);
    const adminTok = await auth.signToken({ sub: 'seed_uid_admin_01', email: 'admin@demo.invalid' });
    const staffTok = await auth.signToken({ sub: 'seed_uid_staff_01', email: 'rider1@demo.invalid' });

    // 1. Create 2 new jars with opaque OW1_ CSPRNG tokens
    const createRes = await createJars(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/jars', {
          token: adminTok,
          idemKey: 'idem-create-jars-1',
          body: { count: 2, notes: 'Fresh batch' },
        }),
        env
      )
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { data: { jars: Array<{ id: string; labelCode: string; qrTokenOnce: string }> } };
    const [j1, j2] = created.data.jars;
    expect(j1.qrTokenOnce).toMatch(/^OW1_[A-Za-z0-9_-]{22}$/);
    expect(j1.qrTokenOnce).not.toContain(j1.labelCode);

    // Ensure DB stores SHA-256 hash ONLY (not raw token!)
    const stored = await db.prepare(`SELECT qr_token_hash FROM jars WHERE id = ?`).bind(j1.id).first<{ qr_token_hash: string }>();
    expect(stored?.qr_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored?.qr_token_hash).not.toBe(j1.qrTokenOnce);

    // 2. Assign the 2 new jars to ORD-1008 (qty=1) -> 2 jars rejected with 422!
    const overAssign = await assignOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/orders/ORD-1008/assign', {
          token: adminTok,
          idemKey: 'idem-assign-over-8',
          body: { staffId: 'STF-001', jarIds: [j1.id, j2.id] },
        }),
        env,
        { id: 'ORD-1008' }
      )
    );
    expect(overAssign.status).toBe(422);

    // Valid assign 1 jar to ORD-1008
    const okAssign = await assignOrder(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/orders/ORD-1008/assign', {
          token: adminTok,
          idemKey: 'idem-assign-ok-8',
          body: { staffId: 'STF-001', jarIds: [j1.id] },
        }),
        env,
        { id: 'ORD-1008' }
      )
    );
    expect(okAssign.status).toBe(200);

    // Start delivery
    const startRes = await startOrder(
      makeContext(jsonReq('https://app.test/api/v1/staff/orders/ORD-1008/start', { token: staffTok }), env, { id: 'ORD-1008' })
    );
    expect(startRes.status).toBe(200);

    // Complete BEFORE scan -> 422
    const prematureComplete = await completeOrder(
      makeContext(jsonReq('https://app.test/api/v1/staff/orders/ORD-1008/complete', { token: staffTok }), env, { id: 'ORD-1008' })
    );
    expect(prematureComplete.status).toBe(422);

    // 3. Unknown QR logged with jar_id = NULL
    const badScan = await deliverScan(
      makeContext(
        jsonReq('https://app.test/api/v1/staff/scans/deliver', {
          token: staffTok,
          idemKey: 'idem-scan-bad-1',
          body: { orderId: 'ORD-1008', code: 'OW1_COMPLETELY_FAKE_TOKEN_123' },
        }),
        env
      )
    );
    expect(badScan.status).toBe(422);
    const badLog = await db
      .prepare(`SELECT jar_id, verification_result FROM qr_scan_logs WHERE order_id = 'ORD-1008' AND verification_result = 'UNREGISTERED_JAR'`)
      .first<{ jar_id: string | null; verification_result: string }>();
    expect(badLog?.jar_id).toBeNull();
    expect(badLog?.verification_result).toBe('UNREGISTERED_JAR');

    // 4. Valid deliver scan using opaque token
    const okScan = await deliverScan(
      makeContext(
        jsonReq('https://app.test/api/v1/staff/scans/deliver', {
          token: staffTok,
          idemKey: 'idem-scan-ok-1',
          body: { orderId: 'ORD-1008', code: j1.qrTokenOnce },
        }),
        env
      )
    );
    expect(okScan.status).toBe(200);

    // 5. Double-scan replay with NEW idempotency key -> 422 ALREADY_SCANNED
    const replayScan = await deliverScan(
      makeContext(
        jsonReq('https://app.test/api/v1/staff/scans/deliver', {
          token: staffTok,
          idemKey: 'idem-scan-replay-2',
          body: { orderId: 'ORD-1008', code: j1.qrTokenOnce },
        }),
        env
      )
    );
    expect(replayScan.status).toBe(422);

    // Complete delivery now succeeds
    const doneRes = await completeOrder(
      makeContext(jsonReq('https://app.test/api/v1/staff/orders/ORD-1008/complete', { token: staffTok }), env, { id: 'ORD-1008' })
    );
    expect(doneRes.status).toBe(200);

    // 6. Manual label_code fallback collects empty jar back to ASSIGNED_TO_DELIVERY_STAFF (flagged MANUAL_ENTRY)
    const collectRes = await collectScan(
      makeContext(
        jsonReq('https://app.test/api/v1/staff/scans/collect', {
          token: staffTok,
          idemKey: 'idem-collect-manual-1',
          body: { orderId: 'ORD-1008', code: j1.labelCode },
        }),
        env
      )
    );
    expect(collectRes.status).toBe(200);
    const collectData = (await collectRes.json()) as { data: { jar: { status: string } } };
    expect(collectData.data.jar.status).toBe('ASSIGNED_TO_DELIVERY_STAFF');
    const manualLog = await db
      .prepare(`SELECT source FROM qr_scan_logs WHERE jar_id = ? AND scan_mode = 'COLLECT'`)
      .bind(j1.id)
      .first<{ source: string }>();
    expect(manualLog?.source).toBe('MANUAL_ENTRY');

    // 7. Token rotation invalidates old token
    const rotRes = await rotateToken(
      makeContext(
        jsonReq(`https://app.test/api/v1/admin/jars/${j2.id}/rotate-token`, {
          token: adminTok,
          body: { reason: 'Damaged waterproof sticker' },
        }),
        env,
        { id: j2.id }
      )
    );
    expect(rotRes.status).toBe(200);
    const rotData = (await rotRes.json()) as { data: { jar: { qrTokenOnce: string; qrTokenVersion: number } } };
    expect(rotData.data.jar.qrTokenVersion).toBe(2);
    expect(rotData.data.jar.qrTokenOnce).not.toBe(j2.qrTokenOnce);

    // 8. Admin QA pass logs INSPECTION_PASSED (not RETURNED_TO_PLANT!)
    const qaRes = await jarTransition(
      makeContext(
        jsonReq('https://app.test/api/v1/admin/jars/JAR-000043/transition', {
          token: adminTok,
          body: { toStatus: 'AVAILABLE_AT_PLANT', notes: 'Passed wash & leak check' },
        }),
        env,
        { id: 'JAR-000043' }
      )
    );
    expect(qaRes.status).toBe(200);
    const qaBody = (await qaRes.json()) as { data: { movement: { movement_type: string } } };
    expect(qaBody.data.movement.movement_type).toBe('INSPECTION_PASSED');

    // 9. Offline sync reports DUPLICATE and CONFLICT cleanly without losing failures
    const syncRes = await syncScans(
      makeContext(
        jsonReq('https://app.test/api/v1/scans/sync', {
          token: staffTok,
          body: {
            items: [
              { idempotencyKey: 'idem-scan-ok-1', mode: 'DELIVER', orderId: 'ORD-1008', code: j1.qrTokenOnce },
              { idempotencyKey: 'idem-sync-old-tok', mode: 'DELIVER', orderId: 'ORD-1008', code: j2.qrTokenOnce },
            ],
          },
        }),
        env
      )
    );
    expect(syncRes.status).toBe(200);
    const syncData = (await syncRes.json()) as { data: { results: Array<{ status: string }> } };
    expect(syncData.data.results[0].status).toBe('DUPLICATE');
    expect(syncData.data.results[1].status).toBe('CONFLICT');
  });
});
