# 20 — QR Inventory & Transaction Design: Project Water

> **Date:** 2026-12-28 | **Author:** Agent 07 (`backend-architect`)
> **Goal:** Make serialized 20L jar tracking tamper-resistant, double-scan-proof, offline-resilient, and atomically reconciled in Cloudflare D1 — fixing every flaw found in the legacy prototype (`01_EXISTING_PROJECT_AUDIT.md`).

---

## 1. Opaque QR Token Security Design (Replaces Predictable Formula!)

### Legacy Vulnerability (`seedData.ts:74-77`, `demoStore.ts:620-621`)
The prototype generated tokens using:
```ts
const hex = ((nextNum * 7919 + 104729) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
const qrToken = `OWJ-BGP-${String(nextNum).padStart(6, '0')}-${hex}`; // INSECURE!
```
**Why broken:** Embeds sequential `jarId` (`000001`), uses a trivially reversible linear formula, and reveals supplier fleet size to competitors.

### New Opaque Token Specification
1. **Entropy Generation (Server-Side Only in Pages Functions):**
   ```ts
   // 16 random bytes (128 bits entropy) -> 22-char base64url string (NO jarId embedded!)
   const bytes = crypto.getRandomValues(new Uint8Array(16));
   const rawToken = `OW1_${base64url(bytes)}`; // e.g. OW1_8kQp3mVx9nLr2tWc5zHd7A
   ```
   - `OW1_` is a version prefix (`1` = current token format) allowing future key/format upgrades without breaking printed stickers.
   - **128 bits of CSPRNG entropy** → probability of guessing a valid token across 10,000 jars is `< 10^-34`.
   - **No `jar_id`, no `supplier_id`, no sequence number** appears anywhere inside the QR payload!
2. **At-Rest Storage (Hash-Only — Zero Plaintext in D1):**
   - Server computes `qr_token_hash = sha256Hex(rawToken)` (lowercase 64-char hex via `crypto.subtle.digest('SHA-256', ...)`).
   - **Only `qr_token_hash` is stored in `jars.qr_token_hash` (`UNIQUE`).**
   - `rawToken` is returned **exactly once** in the HTTP response of `POST /api/v1/admin/jars` (or `POST /api/v1/admin/jars/:id/rotate-token`) so the browser immediately renders the printable QR label PNG/PDF via `qrcode`.
   - **If a D1 SQL export ever leaks**, attackers still cannot clone a single valid QR sticker!
3. **Damaged Sticker Fallback (`label_code` e.g. `JAR-000011`):**
   - Reality of Bhagalpur water delivery: jars get wet, scraped, and banged on e-rickshaws. Every physical label prints the QR code **plus** a small human-readable fallback `label_code` (`JAR-000011`) below it.
   - Manual entry rules:
     - Tagged `source = 'MANUAL_ENTRY'` in `qr_scan_logs` (distinct from camera `ONLINE`).
     - Still runs **every single** state-machine, supplier, staff-assignment, and customer-ownership validation!
     - Admin can monitor high manual-entry rates per rider (anti-shortcut fraud signal — e.g., rider typing IDs from memory without actually being at the doorstep!).
4. **Sticker Lost / Re-Print = Token Rotation (`POST /api/v1/admin/jars/:id/rotate-token`):**
   - Generates a brand-new `OW1_<128-bit>` token, increments `jars.qr_token_version`, overwrites `jars.qr_token_hash` atomically, logs `TOKEN_ROTATED` in `jar_movements` + `audit_logs`.
   - Any old copied/stolen sticker immediately fails with `UNREGISTERED_JAR` / `REVOKED_TOKEN`!

---

## 2. Jar Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE_AT_PLANT : Register jar (REGISTERED)
    AVAILABLE_AT_PLANT --> RESERVED_FOR_DELIVERY : Admin reserve (RESERVED)
    AVAILABLE_AT_PLANT --> ASSIGNED_TO_DELIVERY_STAFF : Admin assign to order (ASSIGNED_TO_STAFF)
    RESERVED_FOR_DELIVERY --> ASSIGNED_TO_DELIVERY_STAFF : Admin assign (ASSIGNED_TO_STAFF)
    RESERVED_FOR_DELIVERY --> AVAILABLE_AT_PLANT : Unreserve (UNASSIGNED_TO_PLANT)

    ASSIGNED_TO_DELIVERY_STAFF --> WITH_CUSTOMER : Staff deliver scan (DELIVERED_TO_CUSTOMER)
    ASSIGNED_TO_DELIVERY_STAFF --> RETURNED_TO_PLANT : Admin check-in from rider (RETURNED_TO_PLANT)

    WITH_CUSTOMER --> EMPTY_AWAITING_COLLECTION : Customer request pickup (MARKED_EMPTY_AWAITING_PICKUP)
    WITH_CUSTOMER --> ASSIGNED_TO_DELIVERY_STAFF : Staff empty collect scan (COLLECTED_FROM_CUSTOMER)
    EMPTY_AWAITING_COLLECTION --> ASSIGNED_TO_DELIVERY_STAFF : Staff empty collect scan (COLLECTED_FROM_CUSTOMER)

    RETURNED_TO_PLANT --> UNDER_INSPECTION : Admin start wash/QC (INSPECTION_STARTED)
    UNDER_INSPECTION --> AVAILABLE_AT_PLANT : Admin pass QC (INSPECTION_PASSED)
    UNDER_INSPECTION --> DAMAGED : Admin fail QC (MARKED_DAMAGED)
    UNDER_INSPECTION --> RETIRED : Admin retire (RETIRED)

    DAMAGED --> UNDER_INSPECTION : Re-inspect / repair
    DAMAGED --> RETIRED : Scrap jar (RETIRED)
    MISSING --> RETURNED_TO_PLANT : Found & returned
    MISSING --> RETIRED : Write off
    RETIRED --> [*]
```

*Note: Any active state (`AVAILABLE_AT_PLANT`, `RESERVED_FOR_DELIVERY`, `ASSIGNED_TO_DELIVERY_STAFF`, `WITH_CUSTOMER`, `EMPTY_AWAITING_COLLECTION`, `RETURNED_TO_PLANT`) may transition to `DAMAGED` or `MISSING` strictly by `SUPPLIER_ADMIN` with a mandatory `notes` reason.*

**Fixes Legacy Bug (`demoStore.ts:943`):** `UNDER_INSPECTION → AVAILABLE_AT_PLANT` now records `movement_type = 'INSPECTION_PASSED'` (distinct from `'RETURNED_TO_PLANT'`).

**Unified Jar Count Rule (Fixes `CustomerApp` vs `SupplierAdminDashboard` Mismatch):**
```sql
SELECT
  COUNT(*) AS total_with_customer,
  SUM(CASE WHEN status = 'WITH_CUSTOMER' THEN 1 ELSE 0 END) AS active_full,
  SUM(CASE WHEN status = 'EMPTY_AWAITING_COLLECTION' THEN 1 ELSE 0 END) AS empty_awaiting
FROM jars
WHERE supplier_id = ? AND current_customer_id = ?
  AND status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION');
```

---

## 3. Atomic Scan Execution & Concurrency Safety (`env.DB.batch()`)

### Why Naive `UPDATE` Is NOT Enough in SQLite/D1
In SQLite, `UPDATE jars SET ... WHERE status = 'ASSIGNED_TO_DELIVERY_STAFF'` matching **0 rows** does **NOT** throw an error — it succeeds with `meta.changes === 0`! If you blindly follow it with `INSERT INTO jar_movements`, you corrupt your ledger by logging a movement that never happened.

### Airtight Atomic Pattern: `INSERT...SELECT` Gate + `EXISTS(...)` Coupling

Every deliver scan (`POST /api/v1/staff/scans/deliver`) executes inside **one single atomic `env.DB.batch([...])` transaction** (counts as 1 D1 query against invocation limit, serialized single-writer by SQLite!):

```sql
-- 1. Lookup jar by SHA-256 hash (if QR) or label_code (if manual fallback),
--    done immediately before batch so we can classify exact error codes on miss.

-- 2. ATOMIC BATCH (all 5 statements succeed together or commit zero state changes):

-- Stmt 0: Gate insert into order_jars (UNIQUE(order_id, jar_id, direction) blocks double-scan!)
--         Checks supplier, staff, order status, jar status, jar custody, AND order quantity cap!
INSERT INTO order_jars (id, supplier_id, order_id, jar_id, direction, scanned_by_staff_id, idempotency_key, created_at)
SELECT :ojId, o.supplier_id, o.id, j.id, 'DELIVERED', :staffId, :idemKey, :now
  FROM jars j
  JOIN orders o ON o.id = :orderId
 WHERE j.id = :jarId
   AND j.supplier_id = :supplierId
   AND o.supplier_id = :supplierId
   AND o.assigned_staff_id = :staffId
   AND o.status = 'Out for Delivery'
   AND j.status = 'ASSIGNED_TO_DELIVERY_STAFF'
   AND j.current_staff_id = :staffId
   AND j.current_order_id = o.id
   AND (SELECT COUNT(*) FROM order_jars x WHERE x.order_id = o.id AND x.direction = 'DELIVERED') < o.quantity;

-- Stmt 1: Update jar ONLY if Stmt 0 actually inserted :ojId!
UPDATE jars
   SET status = 'WITH_CUSTOMER',
       current_customer_id = (SELECT customer_id FROM orders WHERE id = :orderId),
       current_staff_id = NULL,
       version = version + 1,
       last_movement_at = :now,
       updated_at = :now
 WHERE id = :jarId
   AND status = 'ASSIGNED_TO_DELIVERY_STAFF'
   AND EXISTS (SELECT 1 FROM order_jars WHERE id = :ojId);

-- Stmt 2: Immutable jar_movements entry ONLY if Stmt 0 inserted :ojId!
INSERT INTO jar_movements (id, jar_id, supplier_id, customer_id, order_id, staff_id, actor_user_id,
                           movement_type, previous_status, new_status, notes, idempotency_key, created_at)
SELECT :movId, oj.jar_id, oj.supplier_id, o.customer_id, oj.order_id, :staffId, :actorUserId,
       'DELIVERED_TO_CUSTOMER', 'ASSIGNED_TO_DELIVERY_STAFF', 'WITH_CUSTOMER',
       'Full jar handover verified by scan', :idemKey, :now
  FROM order_jars oj
  JOIN orders o ON o.id = oj.order_id
 WHERE oj.id = :ojId;

-- Stmt 3: Complete active jar_assignment ONLY if Stmt 0 inserted :ojId!
UPDATE jar_assignments
   SET status = 'Completed', completed_at = :now, updated_at = :now
 WHERE jar_id = :jarId AND order_id = :orderId AND status = 'Active'
   AND EXISTS (SELECT 1 FROM order_jars WHERE id = :ojId);

-- Stmt 4: Append SUCCESS audit row to qr_scan_logs ONLY if Stmt 0 inserted :ojId!
INSERT INTO qr_scan_logs (id, supplier_id, jar_id, order_id, staff_id, actor_user_id,
                          scan_mode, code_sha256, code_preview, verification_result, source, message, client_scanned_at, created_at)
SELECT :logId, :supplierId, :jarId, :orderId, :staffId, :actorUserId,
       'DELIVER', :codeSha256, :codePreview, 'SUCCESS', :source, 'Verified full jar handover', :clientScannedAt, :now
 WHERE EXISTS (SELECT 1 FROM order_jars WHERE id = :ojId);
```

### Handling Double-Scan / Concurrent Assignment Races
| Race Scenario | What Happens in D1 | Client Result |
|---|---|---|
| **Same rider double-taps Scan** (identical `Idempotency-Key`) | `idempotency_keys` lookup hits cached response before batch | `200 OK` cached `SUCCESS` (no duplicate row!) |
| **Same jar scanned twice on same order** (new `Idempotency-Key`) | `Stmt 0` throws `UNIQUE constraint failed: order_jars(order_id, jar_id, direction)` → **entire batch rolls back atomically!** | `422 ALREADY_SCANNED` + row logged in `qr_scan_logs` |
| **Two admins assign same jar simultaneously** | Partial unique index `idx_jar_assign_active_jar` (`WHERE status = 'Active'`) + `WHERE status IN ('AVAILABLE_AT_PLANT','RESERVED_FOR_DELIVERY')` allows **at most 1 winner** | Winner `200`, loser `409 STATE_CONFLICT` |
| **Rider scans 3rd jar on 2-can order** | `(SELECT COUNT(*) ...) < o.quantity` evaluates `false` → `Stmt 0` inserts 0 rows → `Stmt 1..4` are guaranteed no-ops | `422 ORDER_QUANTITY_MET` + logged in `qr_scan_logs` |
| **Unknown / revoked QR scanned** | Pre-batch lookup returns `null` → **still logs `UNREGISTERED_JAR` row with `jar_id = NULL`** | `422 UNREGISTERED_JAR` + Admin abuse alert if ≥10 in 10 min |

**Collect Empty Scan (`POST /api/v1/staff/scans/collect`)** uses the exact same `INSERT...SELECT` + `EXISTS(:ojId)` atomic batch pattern with:
- Precondition: `j.status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION') AND j.current_customer_id = o.customer_id AND o.assigned_staff_id = :staffId AND o.status != 'Cancelled'`
- Target state: `status = 'ASSIGNED_TO_DELIVERY_STAFF'`, `current_customer_id = NULL`, `current_staff_id = :staffId` (**staff custody — NEVER directly `AVAILABLE_AT_PLANT`!**)
- Movement type: `'COLLECTED_FROM_CUSTOMER'`

---

## 4. Failed-Scan Logging Matrix (`qr_scan_logs`)

Every single scan attempt — **100% including `!jar` unregistered codes** — produces an immutable row in `qr_scan_logs`:

| `verification_result` | Logged `jar_id` | Trigger Condition | UX Guidance Shown to Rider |
|---|---|---|---|
| `SUCCESS` | `jar.id` | Valid atomic handover/collection | Green banner + soft chime + auto-keep camera open for next jar! |
| `UNREGISTERED_JAR` | **`NULL`** | No jar matches `qr_token_hash` or `label_code` | Red: "Unknown QR. Do not hand over. Check sticker or contact plant." |
| `REVOKED_TOKEN` | `jar.id` (if matched via audit) | Scanned previously rotated token | Red: "Old revoked sticker. Request fresh label from plant." |
| `WRONG_SUPPLIER` | `NULL` (no cross-tenant leak!) | Belongs to another supplier | Red: "Foreign jar. Do not scan into our order." |
| `WRONG_CUSTOMER` | `jar.id` | Registered to different `customer_id` | Amber/Red: "Belongs to another household. Require admin exception." |
| `ALREADY_SCANNED` | `jar.id` | Already in `order_jars` for this order & direction | Amber: "Already scanned for this order." |
| `NOT_ASSIGNED_TO_DELIVERY` | `jar.id` | Wrong staff custody or wrong order | Red: "Not assigned to you for this order." |
| `DAMAGED_OR_MISSING` | `jar.id` | Status is `DAMAGED`, `MISSING`, or `RETIRED` | Red: "Jar flagged damaged/missing. Return to plant." |
| `ORDER_QUANTITY_MET` | `jar.id` | `delivered_count >= order.quantity` | Amber: "All required jars already scanned. Tap Complete Delivery." |
| `INVALID_TRANSITION` | `jar.id` | Jar or order in ineligible state | Red: "Invalid state for this scan mode." |
| `CONFLICT_RETRY` | `jar.id` | Concurrent modification detected (`changes === 0`) | Amber: "State updated elsewhere. Refresh order & retry." |

*(Camera UX improvement over `QrScannerModal.tsx:55-56`: keep camera running after a successful scan with a `1.5s` duplicate-frame debounce so riders delivering 4 jars don't tap "Start Camera" 4 times!)*

---

## 5. Deposit Ledger Reconciliation

Security deposits tie directly to physical jar custody without fragile mutable math:
- **Issue deposit:** When a new customer pays ₹150/jar deposit (e.g., 2 jars = ₹300), Admin records `DEPOSIT_COLLECTED` (`+30000` paise) in `deposit_ledger` → atomically updates `customers.deposit_balance_paise`.
- **Reconciliation check** (exposed in Admin Customer drawer & post-restore check):
  ```sql
  SELECT c.id, c.deposit_balance_paise,
         COALESCE(SUM(dl.signed_delta_paise), 0) AS ledger_sum_paise,
         COUNT(DISTINCT j.id) AS jars_held
    FROM customers c
    LEFT JOIN deposit_ledger dl ON dl.customer_id = c.id
    LEFT JOIN jars j ON j.current_customer_id = c.id
      AND j.status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')
   WHERE c.supplier_id = ?
   GROUP BY c.id
  HAVING c.deposit_balance_paise != ledger_sum_paise;
  ```
  - **Expected result:** **0 rows!** Any mismatch triggers an immediate integrity warning banner in Admin Overview.
- **Exit / Damage Settlement:**
  - Customer returns empty jars (`jars_held === 0`) → Admin posts `DEPOSIT_REFUNDED` (`-amount_paise`).
  - Jar marked `DAMAGED`/`MISSING` due to customer negligence → Admin posts `DAMAGE_DEDUCTION` (`-amount_paise`, linked `jar_id`) with mandatory note.
  - Refunds are **never** automatic or silent.

---

## 6. Safe Offline Scan Queue (Bhagalpur Patchy-Network Reality)

Delivery riders frequently operate inside stairwells, basements, or weak-4G lanes in Bhagalpur. Completely blocking scanning when offline frustrates riders; blindly faking "Delivered ✓" causes lost jars!

### Architecture: Honest Pending Queue (IndexedDB — ₹0)

```mermaid
flowchart LR
    Scan["Rider scans QR"] --> Net{"navigator.onLine &<br/>API reachable?"}
    Net -->|"Yes"| Online["POST /api/v1/staff/scans/{deliver|collect}<br/>w/ Idempotency-Key"]
    Online -->|"200 / 422"| LiveBadge["Authoritative Badge:<br/>Verified ✓ / Blocked ✕"]
    Online -->|"Network timeout / 5xx"| Enqueue["Save to IndexedDB<br/>ow_offline_scans_v1"]
    Net -->|"No"| Enqueue
    Enqueue --> PendingUI["HONEST Amber Badge:<br/>PENDING SYNC (Queued Offline)<br/>NEVER shows 'Verified'!"]
    PendingUI -->|"online event / Sync Now tap"| Replay["POST /api/v1/scans/sync<br/>(chronological, max 25/batch)"]
    Replay --> Resolve{"Per-item server status"}
    Resolve -->|"SYNCED / DUPLICATE"| MarkDone["Remove from queue;<br/>update UI to Verified ✓"]
    Resolve -->|"CONFLICT / FAILED"| FlagReview["Keep in 'Needs Attention' tab<br/>for rider/admin resolution"]
```

### Offline Queue Item Schema (IndexedDB `ow_offline_scans_v1`)
```ts
interface OfflineScanQueueItem {
  idempotencyKey: string;            // crypto.randomUUID() generated at scan time!
  mode: 'DELIVER' | 'COLLECT';
  orderId: string;
  code: string;                      // Scanned opaque token or manual label_code
  source: 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
  clientScannedAt: string;           // ISO-8601 UTC timestamp when rider scanned
  actorUserId: string;               // Scoped — never replays across different logged-in user!
  syncState: 'pending_sync' | 'syncing' | 'conflict' | 'failed';
  attempts: number;
  lastError?: string;
}
```

### Safety Rules for Offline Sync
1. **Honest UI Language:** Queued items show an unmistakable amber **`Pending Sync`** badge (count chip pinned in Delivery header). Riders **cannot** silently force-mark an order `Delivered` while queued full-jar scans remain unresolved.
2. **Idempotent Replay:** Each item carries its client-generated `idempotencyKey`. Retrying `POST /api/v1/scans/sync` after a flaky response never double-records a jar!
3. **User Isolation on Shared Phones:** If Rider A logs out and Rider B logs in on the same phone, pending items tagged with Rider A's `actorUserId` are **NOT** replayed under Rider B's token — UI warns *"N unsynced scans belong to another user"*.
4. **Server Authority Wins:** On reconnect, the server validates every queued scan against the **current** D1 jar state. If Admin reassigned a jar while Rider A was offline, the server returns `status: 'CONFLICT'` (never overwrites D1!) and surfaces it cleanly in the rider's *"Needs Attention"* list + Admin `qr_scan_logs`.
5. **Logout Warning:** Warn before logging out if `pending_sync` count `> 0`.
6. **Zero Plaintext Persistence Risk:** Queue clears synced items immediately and stores only transient codes needed for retry (bounded max 50 items).
