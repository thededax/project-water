# 17 — API & Data Flow Specification: Project Water (`/api/v1/**`)

> **Total Endpoints:** **58 REST endpoints** (all under `/api/v1/**` inside Cloudflare Pages Functions)
> **Validation:** Strict Zod schemas (reject unknown fields with `.strict()`, enforce integer paise & IST `YYYY-MM-DD`)
> **Auth:** `Authorization: Bearer <Firebase ID Token>` (except #1 & #2 public endpoints)
> **Idempotency:** Required header `Idempotency-Key: <UUIDv4>` on all order/payment/deposit/scan/materialization POSTs
> **Date:** 2026-12-28 | **Author:** Agent 07 (`backend-architect`)

---

## 1. Role Legend & Global Rules

| Code | Meaning | Scope Rule |
|---|---|---|
| `PUBLIC` | Unauthenticated | Zero PII returned; rate-limited softly |
| `ANY` | Any active authenticated user | Scoped strictly to own `user_id` + `supplier_id` |
| `CUSTOMER` | Customer role | `customer_id = actor.customerId` AND `supplier_id = actor.supplierId` |
| `STAFF` | Delivery Staff role | `assigned_staff_id = actor.staffId` AND `supplier_id = actor.supplierId` (**NO access to `/payments` or `/deposits`!**) |
| `ADMIN` | Supplier Admin role | `supplier_id = actor.supplierId` (cannot read/write any other supplier!) |

**Global API Conventions:**
- All money fields are integer **paise** (`*_paise`), never floats.
- Pagination: keyset cursor (`?cursor=<opaque>&limit=<1..100>`, default `25`).
- Error envelope: `{ ok: false, error: { code, message, details? }, meta: { requestId } }`.
- Unknown/cross-tenant resource IDs return `404 NOT_FOUND` (prevents enumeration).

---

## 2. Complete Endpoint Inventory (**58 Endpoints**)

### 2.1 Health & Public Catalog (2)

| # | Method | Path | Roles | Request (Query/Body Zod) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 1 | `GET` | `/api/v1/health` | `PUBLIC` | — | `{ status: 'ok', db: 'ok', serverTime }` | `503` |
| 2 | `GET` | `/api/v1/public/suppliers/:supplierId/catalog` | `PUBLIC` | — | `{ supplier: { id, name, city, fssaiLicense, phone, pricePerCanPaise, jarDepositPaise }, serviceAreas[], deliverySlots[], products[] }` | `404` |

### 2.2 Auth & Profile (3)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 3 | `POST` | `/api/v1/auth/register` | Verified Firebase JWT (unprovisioned) | `{ name: str(2..80), mobile: /^[6-9]\d{9}$/, address: str(5..200), serviceAreaId: str, landmark?: str(0..100) }` *(Note: `role`, `supplierId`, `customerId` REJECTED if sent!)* | `{ user, customer, staff? }` — if verified email matches `delivery_staff.pre_authorized_email`, links as `DELIVERY_STAFF` (requires `email_verified === true`); otherwise ALWAYS creates `CUSTOMER` atomically in `db.batch()`! | `400`, `401`, `409` |
| 4 | `GET` | `/api/v1/me` | `ANY` | — | `{ user, supplier, customer?: { ...profile, jarSummary }, staff?: { ...profile, custodyCount } }` | `401`, `403` |
| 5 | `PATCH` | `/api/v1/me` | `ANY` | `{ name?, phone?, address?, serviceAreaId?, landmark? }` *(address/serviceAreaId/landmark only for `CUSTOMER`)* | `{ user, customer? }` | `400`, `403` |

### 2.3 Supplier, Settings & Reference Data (6)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 6 | `GET` | `/api/v1/supplier` | `ANY` | — | `{ supplier, settings (non-sensitive), serviceAreas[], deliverySlots[], products[] }` (`upiVpa`/`upiPayeeName` included for `CUSTOMER`/`ADMIN`; omitted for `STAFF`) | `401` |
| 7 | `PATCH` | `/api/v1/admin/supplier` | `ADMIN` | `{ name?, phone?, address?, fssaiLicense?, pricePerCanPaise?, jarDepositPaise?, upiVpa?, upiPayeeName?, maxOrderQty? }` | `{ supplier, settings }` + writes `audit_logs` | `400`, `403` |
| 8 | `POST` | `/api/v1/admin/service-areas` | `ADMIN` | `{ locality: str(2..80), pincode: /^\d{6}$/ }` | `{ serviceArea }` | `400`, `409` |
| 9 | `PATCH` | `/api/v1/admin/service-areas/:id` | `ADMIN` | `{ locality?, pincode?, status?: 'Active'\|'Inactive' }` | `{ serviceArea }` | `404`, `409` |
| 10 | `POST` | `/api/v1/admin/delivery-slots` | `ADMIN` | `{ code, label, timeRange, sortOrder? }` | `{ slot }` | `400`, `409` |
| 11 | `PATCH` | `/api/v1/admin/delivery-slots/:id` | `ADMIN` | `{ label?, timeRange?, sortOrder?, status? }` | `{ slot }` | `404` |

### 2.4 Customers & Deposits (5)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 12 | `GET` | `/api/v1/admin/customers` | `ADMIN` | `?q=&serviceAreaId=&status=&cursor=&limit=` | `{ items: CustomerSummary[], nextCursor }` (includes **unified** `jarSummary: { totalWithCustomer, activeFull, emptyAwaiting }`) | `403` |
| 13 | `POST` | `/api/v1/admin/customers` | `ADMIN` | `{ name, mobile, email?, address, serviceAreaId, landmark? }` | `{ customer }` (walk-in, `user_id = NULL`) | `400`, `409` |
| 14 | `GET` | `/api/v1/admin/customers/:id` | `ADMIN` | — | `{ customer, jarSummary, jars[], orders[], payments[], subscriptions[], depositLedger[] }` | `404` |
| 15 | `PATCH` | `/api/v1/admin/customers/:id` | `ADMIN` | `{ name?, mobile?, email?, address?, serviceAreaId?, landmark?, status? }` *(NO direct deposit edits!)* | `{ customer }` + `audit_logs` | `400`, `404` |
| 16 | `POST` | `/api/v1/admin/customers/:id/deposits` | `ADMIN` + IdemKey | `{ entryType: 'DEPOSIT_COLLECTED'\|'DEPOSIT_REFUNDED'\|'DAMAGE_DEDUCTION'\|'DEPOSIT_ADJUSTMENT', amountPaise: int>0, method, jarId?, reference?, note? }` | `{ entry, depositBalancePaise }` (atomic `db.batch()`: insert `deposit_ledger` + update `customers.deposit_balance_paise` + `audit_logs`) | `400`, `404`, `422` |

### 2.5 Delivery Staff (4)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 17 | `GET` | `/api/v1/admin/staff` | `ADMIN` | `?status=` | `{ items: StaffWithAreasAndCustodyCount[] }` | `403` |
| 18 | `POST` | `/api/v1/admin/staff` | `ADMIN` | `{ name, mobile, email, vehicleNumber?, serviceAreaIds: str[] }` | `{ staff }` + `audit_logs` (pre-authorizes verified email for `DELIVERY_STAFF`) | `400`, `409` |
| 19 | `PATCH` | `/api/v1/admin/staff/:id` | `ADMIN` | `{ name?, mobile?, vehicleNumber?, serviceAreaIds?, status?: 'Active'\|'On Leave'\|'Inactive' }` | `{ staff }` + `audit_logs` | `400`, `404` |
| 20 | `GET` | `/api/v1/staff/me/custody` | `STAFF` | — | `{ jarsInCustody[], recentMovements[] }` | `403` |

### 2.6 Orders (9)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 21 | `GET` | `/api/v1/orders` | `ANY` | `?status=&date=&slotId=&q=&cursor=&limit=` *(triggers lazy materialization if `last_materialized_date < todayIST` for `ADMIN`/`STAFF`!)* | `{ items: OrderSummary[], nextCursor }` (role-scoped; `STAFF` never receives payment internals) | `400`, `401` |
| 22 | `POST` | `/api/v1/orders` | `CUSTOMER` / `ADMIN` + IdemKey | `{ customerId? (ADMIN only), productId?, quantity: int(1..maxOrderQty), deliveryDate: YYYY-MM-DD >= todayIST, slotId, instructions?: str(<=300) }` | `{ order, items[], payment }` (atomic `db.batch()`: increments `next_order_seq`/`next_payment_seq`, server computes `unit_price_paise * qty`) | `400`, `409`, `422` |
| 23 | `GET` | `/api/v1/orders/:id` | `ANY` (scoped) | — | `{ order, items[], deliveredJars[], collectedJars[], assignedJars[], paymentSummary? (hidden from STAFF) }` | `404` |
| 24 | `POST` | `/api/v1/orders/:id/transition` | `ANY` (role-gated per edge) | `{ toStatus: 'Accepted'\|'Preparing'\|'Cancelled'\|'Failed', reason?: str }` | `{ order }` (enforces §3 Order State Machine atomically via `WHERE status = :expected`) | `403`, `409`, `422` |
| 25 | `POST` | `/api/v1/admin/orders/:id/assign` | `ADMIN` + IdemKey | `{ staffId: str, jarIds?: str[] }` | `{ order, assignedJars[] }` — **enforces `jarIds.length + existingActive <= order.quantity`!** Keeps status at `Preparing` unless `startNow: true` or staff taps Start (fixes `ORD-1005` & premature `Out for Delivery` bugs!) | `404`, `409`, `422` |
| 26 | `POST` | `/api/v1/staff/orders/:id/start` | `STAFF` | — | `{ order }` (sets `status='Out for Delivery'`, `delivery_started_at = now`; requires assigned jars == `quantity`) | `403`, `409`, `422` |
| 27 | `POST` | `/api/v1/staff/orders/:id/complete` | `STAFF` | — | `{ order }` (requires `COUNT(order_jars DELIVERED) >= order.quantity`; sets `status='Delivered'`, `delivered_at = now`, updates linked `scheduled_deliveries` → `Completed`) | `403`, `422` |
| 28 | `POST` | `/api/v1/admin/orders/:id/complete-exception` | `ADMIN` | `{ reason: str(10..300) }` | `{ order }` + `audit_logs` (`ORDER_EXCEPTION_COMPLETE`) | `400`, `404`, `422` |
| 29 | `POST` | `/api/v1/staff/orders/:id/report-issue` | `STAFF` | `{ reason: str(5..300), markFailed?: bool }` | `{ order, notification }` (updates `failure_reason`, optionally sets `status='Failed'`, inserts `notifications` row for Admin!) | `403`, `404` |

### 2.7 Subscriptions & Schedule Materialization (8)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 30 | `GET` | `/api/v1/subscriptions` | `CUSTOMER` / `ADMIN` | `?status=&customerId=` | `{ items: Subscription[] }` | `403` |
| 31 | `POST` | `/api/v1/subscriptions` | `CUSTOMER` / `ADMIN` + IdemKey | `{ customerId? (ADMIN), productId?, cansPerDelivery: int(1..10), deliveryDays: DayOfWeek[](1..7), slotId, startDate: >= todayIST }` | `{ subscription, generatedCount }` (server computes `weekly_amount_paise` + 14-day `scheduled_deliveries` atomically) | `400`, `422` |
| 32 | `GET` | `/api/v1/subscriptions/:id` | `CUSTOMER` own / `ADMIN` | — | `{ subscription, deliveryDays[], upcomingDeliveries[] }` | `404` |
| 33 | `PATCH` | `/api/v1/subscriptions/:id` | `CUSTOMER` own / `ADMIN` | `{ cansPerDelivery?: int(1..10), deliveryDays?: DayOfWeek[], slotId? }` | `{ subscription, regeneratedCount }` (cancels future `Scheduled` rows, regenerates atomically; preserves already-created orders!) | `400`, `404`, `422` |
| 34 | `POST` | `/api/v1/subscriptions/:id/status` | `CUSTOMER` own / `ADMIN` | `{ status: 'Active'\|'Paused'\|'Cancelled' }` | `{ subscription }` (Cancelled is terminal; Pause/Cancel cancels future `Scheduled` rows; Resume regenerates 14d horizon) | `404`, `422` |
| 35 | `GET` | `/api/v1/scheduled-deliveries` | `CUSTOMER` / `ADMIN` | `?from=&to=&status=` | `{ items: ScheduledDelivery[] }` | `403` |
| 36 | `POST` | `/api/v1/scheduled-deliveries/:id/skip` | `CUSTOMER` own / `ADMIN` | `{ reason?: str }` | `{ scheduledDelivery }` (only when `status = 'Scheduled'`) | `404`, `422` |
| 37 | `POST` | `/api/v1/admin/subscriptions/materialize` | `ADMIN` + IdemKey | `{ targetDate?: YYYY-MM-DD (default todayIST), extendHorizon?: bool }` | `{ targetDate, ordersCreated, scheduledExtended, skippedAlreadyCreated }` (100% idempotent — see §4!) | `403`, `422` |

### 2.8 Payments & Deposit Ledger (6) — **`DELIVERY_STAFF` BLOCKED (`403`)**

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 38 | `GET` | `/api/v1/payments` | `CUSTOMER` / `ADMIN` | `?status=&customerId=&outstandingOnly=&cursor=&limit=` | `{ items: PaymentSummary[], totals: { duePaise, paidPaise, outstandingPaise, creditPaise }, nextCursor }` | `403` |
| 39 | `GET` | `/api/v1/payments/:id` | `CUSTOMER` own / `ADMIN` | — | `{ payment, entries[] }` | `403`, `404` |
| 40 | `POST` | `/api/v1/customer/payments/:id/submit-upi` | `CUSTOMER` own + IdemKey | `{ amountPaise: int>0, upiUtrRef: /^[A-Za-z0-9]{8,22}$/, note?: str }` | `{ entry }` (`verification_status = 'Pending Verification'`; **NO change to `amount_paid_paise` until Admin verifies!** + creates Admin `notifications` row) | `400`, `403`, `409` (`UTR_ALREADY_USED`) |
| 41 | `POST` | `/api/v1/admin/payments/:id/entries` | `ADMIN` + IdemKey | `{ entryType: 'PAYMENT'\|'REFUND'\|'CREDIT_ADJUSTMENT', amountPaise: int>0, method, note?, upiUtrRef? }` | `{ entry, payment }` (atomic recompute: sum verified entries; excess goes to `credit_paise`, `status = 'Overpaid'` — **zero silent cap!** + syncs `orders.payment_status`) | `400`, `403`, `404`, `409` |
| 42 | `POST` | `/api/v1/admin/payment-entries/:entryId/verify` | `ADMIN` | `{ decision: 'Verified'\|'Rejected', rejectionReason?: str }` | `{ entry, payment }` (conditional `WHERE verification_status = 'Pending Verification'`, atomic balance recompute + `audit_logs` + customer notification!) | `400`, `403`, `409`, `422` |
| 43 | `GET` | `/api/v1/deposits/ledger` | `CUSTOMER` own / `ADMIN` | `?customerId=&cursor=&limit=` | `{ depositBalancePaise, entries[], nextCursor }` | `403` |

### 2.9 Smart QR Jars & Scans (10)

| # | Method | Path | Roles | Request (Zod `.strict()`) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 44 | `GET` | `/api/v1/jars` | `ANY` | `?status=&q=&customerId=&cursor=&limit=` | `{ items: Jar[], statusCounts? (ADMIN), jarSummary? (CUSTOMER) }` (never exposes `qr_token_hash`!) | `401` |
| 45 | `POST` | `/api/v1/admin/jars` | `ADMIN` + IdemKey | `{ count: int(1..50), notes?: str }` | `{ jars: Array<{ id, labelCode, qrTokenOnce, status }> }` — **raw `qrTokenOnce` returned ONCE for printing; only SHA-256 hash saved in D1!** | `400`, `403` |
| 46 | `GET` | `/api/v1/jars/:id` | `ANY` (scoped) | — | `{ jar, movements[] }` | `404` |
| 47 | `POST` | `/api/v1/admin/jars/:id/rotate-token` | `ADMIN` | `{ reason: str(5..200) }` | `{ jar: { id, labelCode, qrTokenVersion, qrTokenOnce } }` + `jar_movements` (`TOKEN_ROTATED`) + `audit_logs` | `404` |
| 48 | `POST` | `/api/v1/admin/jars/:id/transition` | `ADMIN` | `{ toStatus: JarStatus, notes?: str }` | `{ jar, movement }` (strict state machine; QA pass logs `INSPECTION_PASSED`, NOT `RETURNED_TO_PLANT`!) | `404`, `409`, `422` |
| 49 | `POST` | `/api/v1/customer/jars/:id/request-pickup` | `CUSTOMER` own | `{ note?: str }` | `{ jar, notification }` (`WITH_CUSTOMER` → `EMPTY_AWAITING_COLLECTION` + notifies Admin!) | `403`, `404`, `422` |
| 50 | `POST` | `/api/v1/staff/scans/deliver` | `STAFF` + IdemKey | `{ orderId: str, code: str(3..128), source?: 'ONLINE'\|'MANUAL_ENTRY', clientScannedAt?: iso }` | `{ valid, result, jar?, orderProgress: { scanned, required } }` (atomic `db.batch()` — Doc 20 §3; **logs ALL outcomes including unregistered!**) | `409`, `422` |
| 51 | `POST` | `/api/v1/staff/scans/collect` | `STAFF` + IdemKey | `{ orderId: str, code: str(3..128), source?: 'ONLINE'\|'MANUAL_ENTRY', clientScannedAt?: iso }` | `{ valid, result, jar?, collectedCount }` (moves to `ASSIGNED_TO_DELIVERY_STAFF` custody, NOT plant!) | `409`, `422` |
| 52 | `POST` | `/api/v1/scans/sync` | `STAFF` | `{ items: Array<{ idempotencyKey, mode: 'DELIVER'\|'COLLECT', orderId, code, clientScannedAt }> (1..25) }` | `{ results: Array<{ idempotencyKey, status: 'SYNCED'\|'DUPLICATE'\|'CONFLICT'\|'FAILED', code, message }> }` (replays offline queue sequentially, never loses a conflict!) | `400`, `403` |
| 53 | `GET` | `/api/v1/admin/qr-scan-logs` | `ADMIN` | `?result=&orderId=&jarId=&cursor=&limit=` | `{ items: QrScanLog[], nextCursor }` | `403` |

### 2.10 Analytics, Notifications, Audit & Exports (5)

| # | Method | Path | Roles | Request (Query/Body Zod) | Response `data` | Key Errors |
|---|---|---|---|---|---|---|
| 54 | `GET` | `/api/v1/admin/dashboard/overview` | `ADMIN` | `?weekStart=YYYY-MM-DD` (defaults current IST week) | `{ kpis, weeklyOrderVolume: [{ date, day, orders, cans }], subscriptionDist[], paymentCollection, jarStatusCounts }` — **100% live SQL**, fixes hardcoded chart & all-time KPI bugs! | `403` |
| 55 | `GET` | `/api/v1/notifications` | `ANY` | `?unreadOnly=&cursor=&limit=` | `{ items: Notification[], unreadCount }` | `401` |
| 56 | `PATCH` | `/api/v1/notifications/:id/read` | `ANY` | — | `{ notification }` | `404` |
| 57 | `GET` | `/api/v1/admin/audit-logs` | `ADMIN` | `?action=&entityType=&entityId=&cursor=&limit=` | `{ items: AuditLog[], nextCursor }` | `403` |
| 58 | `GET` | `/api/v1/admin/exports/ledger.csv` | `ADMIN` | `?type=orders\|payments\|jars&from=&to=` | `text/csv` (max 5,000 rows, RFC 4180 + **CSV formula-injection neutralized** by prefixing `=`, `+`, `-`, `@` cells with `'`) | `400`, `403` |

---

## 3. Order State Machine (Server-Enforced)

```mermaid
stateDiagram-v2
    [*] --> Pending : Customer/Admin creates order\nor Materialized from subscription
    Pending --> Accepted : ADMIN
    Pending --> Cancelled : CUSTOMER (own) / ADMIN
    Accepted --> Preparing : ADMIN
    Accepted --> OutForDelivery : ADMIN (assign staff + full jars)
    Accepted --> Cancelled : ADMIN
    Preparing --> OutForDelivery : ADMIN (assign complete) / STAFF (start)
    Preparing --> Cancelled : ADMIN
    OutForDelivery --> Delivered : STAFF (all qty jars scanned)\nor ADMIN (exception w/ reason)
    OutForDelivery --> Failed : STAFF (report issue) / ADMIN
    Failed --> Preparing : ADMIN (reschedule/reassign)
    Failed --> Cancelled : ADMIN
    Delivered --> [*]
    Cancelled --> [*]
```

**Strict Enforcement Rule:** Every status mutation runs:
```sql
UPDATE orders
   SET status = ?, version = version + 1, updated_at = ?
 WHERE id = ? AND supplier_id = ? AND status IN (<allowed_from_states>);
```
If `meta.changes !== 1`, return `409 STATE_CONFLICT` with current state — **never blindly overwrite!**

**Forbidden / Blocked Transitions:**
- `Delivered` → anything (terminal!)
- `Cancelled` → anything (terminal!)
- `CUSTOMER` setting `Accepted`, `Preparing`, `Out for Delivery`, `Delivered`, or `Failed` (`403`)
- `CUSTOMER` cancelling after `Accepted` (`422` — must call supplier!)
- `STAFF` setting `Delivered` when `delivered_count < order.quantity` (`422` — only `ADMIN` via `/complete-exception` with mandatory `reason`!)
- Assigning `> order.quantity` jars (`422` — fixes `ORD-1005` bug!)

---

## 4. Subscription Schedule Materialization (No Paid Cron Triggers!)

### The Problem
Cloudflare Pages Free plan does **NOT** include scheduled Cron Triggers (Workers Paid or separate Worker cron is outside our pure Pages target). Yet `scheduled_deliveries` must reliably materialize into real actionable `orders` each morning!

### Zero-Cost, 100% Idempotent Solution: **Dual-Trigger Materialization**
1. **Trigger A — Lazy / On-Demand Automatic Trigger:**
   - Whenever an authenticated `ADMIN` or `STAFF` calls `GET /api/v1/orders` or `GET /api/v1/admin/dashboard/overview`, check `supplier_settings.last_materialized_date`.
   - **If `last_materialized_date < todayIST`:** run `materializeDueDeliveries(env.DB, supplierId, todayIST)` inside the request (bounded to max `50` due rows per call so CPU stays well under 10 ms!).
   - Fast path on every subsequent request that day: 1 indexed read sees `last_materialized_date === todayIST` → **0 ms overhead!**
2. **Trigger B — Explicit Admin Manual Button:**
   - `POST /api/v1/admin/subscriptions/materialize` lets the plant operator click **"Generate Today's Subscription Orders"** (or pre-generate tomorrow's orders the evening before).
3. **Optional Post-Pilot Upgrade (Still ₹0):** A tiny standalone Cloudflare Worker (free tier allows 5 cron triggers/account) calling the idempotent endpoint daily at `05:30 IST` (`00:00 UTC`) — zero schema/API changes required later!

### Exact Atomic Idempotency Guarantee (Even Under Concurrent Requests!)
Suppose two admins open the dashboard at `07:00:01 IST` simultaneously:
- Both fetch `scheduled_deliveries WHERE supplier_id = ? AND scheduled_date <= ? AND status = 'Scheduled' LIMIT 50`.
- For each due `sched` row, execute ONE atomic `env.DB.batch()`:
  ```sql
  -- 1. Increment order sequence ONLY if sched row is still Scheduled & unlinked
  UPDATE supplier_settings
     SET next_order_seq = next_order_seq + 1,
         next_payment_seq = next_payment_seq + 1,
         updated_at = :now
   WHERE supplier_id = :supplierId
     AND EXISTS (SELECT 1 FROM scheduled_deliveries WHERE id = :schedId AND status = 'Scheduled' AND order_id IS NULL);

  -- 2. Insert order (UNIQUE constraint on scheduled_delivery_id guarantees at-most-one!)
  INSERT OR IGNORE INTO orders (id, order_code, supplier_id, customer_id, order_type, subscription_id, scheduled_delivery_id,
    quantity, unit_price_paise, total_amount_paise, delivery_date, slot_id, status, payment_status, expected_empty_jars, created_at, updated_at)
  SELECT :orderId, 'OW-' || (ss.next_order_seq - 1), s.supplier_id, s.customer_id, 'SUBSCRIPTION', s.subscription_id, s.id,
         s.quantity, sub.unit_price_paise, s.quantity * sub.unit_price_paise, s.scheduled_date, s.slot_id,
         'Accepted', 'Pending', s.quantity, :now, :now
    FROM scheduled_deliveries s
    JOIN subscriptions sub ON sub.id = s.subscription_id
    JOIN supplier_settings ss ON ss.supplier_id = s.supplier_id
   WHERE s.id = :schedId AND s.status = 'Scheduled' AND s.order_id IS NULL AND sub.status = 'Active';

  -- 3. Insert order_items + payments gated on EXISTS(SELECT 1 FROM orders WHERE id = :orderId)
  INSERT INTO order_items (...) SELECT ... FROM orders o WHERE o.id = :orderId;
  INSERT INTO payments (...)    SELECT ... FROM orders o WHERE o.id = :orderId;

  -- 4. Mark scheduled_delivery linked
  UPDATE scheduled_deliveries
     SET status = 'Order Created', order_id = :orderId, updated_at = :now
   WHERE id = :schedId AND status = 'Scheduled' AND EXISTS (SELECT 1 FROM orders WHERE id = :orderId);
  ```
- **Guarantee:** `scheduled_deliveries.order_id UNIQUE` + `orders.scheduled_delivery_id UNIQUE` make duplicate orders mathematically impossible at the SQLite engine level!
- **Horizon extension:** When materializing, also insert missing `scheduled_deliveries` up to `todayIST + 14 days` using `INSERT OR IGNORE` (protected by `UNIQUE(subscription_id, scheduled_date)`), ensuring active subscriptions never run dry.
- **Final marker:** Once `remainingDueCount === 0`, update `supplier_settings.last_materialized_date = todayIST` (so if >50 subs exist, the next request finishes the rest!).

---

## 5. Payment, Deposit & Refund Lifecycle (NO Fake Confirmations!)

```mermaid
flowchart LR
    Order["Order Created<br/>(amount_due = qty × unit_price)"] --> PayRec["payments row<br/>status: Pending"]

    PayRec -->|"Path A: COD / Plant Cash"| AdminEntry["Admin records Cash/UPI<br/>POST /admin/payments/:id/entries<br/>(status: Verified immediately)"]
    PayRec -->|"Path B: Manual UPI Intent"| UPILink["Customer taps upi://pay link<br/>(opens GPay/PhonePe/Paytm)"]
    UPILink --> SubmitUTR["Customer submits 12-digit UTR<br/>POST /customer/payments/:id/submit-upi<br/>(status: Pending Verification)"]
    SubmitUTR --> AdminVerify{"Admin checks bank/UPI app<br/>POST /admin/payment-entries/:id/verify"}
    AdminVerify -->|"Verified"| Recompute["Atomic Recompute payments:<br/>paid = SUM(Verified PAYMENT) - SUM(Verified REFUND)"]
    AdminVerify -->|"Rejected (w/ reason)"| NotifyCust["Notify Customer<br/>(balance UNCHANGED!)"]

    AdminEntry --> Recompute
    Recompute -->|"paid == 0"| S1["Pending"]
    Recompute -->|"0 < paid < due"| S2["Partially Paid"]
    Recompute -->|"paid == due"| S3["Paid"]
    Recompute -->|"paid > due"| S4["Overpaid (credit_paise = paid - due)"]
    Recompute -->|"net refunded"| S5["Refunded"]
```

### Critical Financial Integrity Rules
1. **ZERO Fake Payment Confirmations:** Clicking "I Paid via UPI" or launching a `upi://pay?...` deep link **NEVER** marks an order `Paid`. It only inserts a `payment_entries` row with `verification_status = 'Pending Verification'` and notifies the admin.
2. **Duplicate UTR Prevention:** `UNIQUE(supplier_id, upi_utr_ref)` blocks a customer from submitting the same bank UTR for two orders.
3. **No Silent Overpayment Cap:** Unlike legacy `paymentEngine.ts:34-35`, `amount_paid_paise` ALWAYS equals the true net sum of verified entries. Excess payment is tracked in `credit_paise` with `status = 'Overpaid'`.
4. **Deposits Separate from Water Bills:** Security deposits live in `deposit_ledger` (`+collected`, `-refunded`, `-damage_deduction`) reconciled atomically against `customers.deposit_balance_paise`. Refunding a deposit on customer exit requires explicit `ADMIN` action with method & reference, writing `audit_logs`.
5. **Delivery Staff Privacy:** Every `/api/v1/payments/**`, `/api/v1/deposits/**`, and `/api/v1/admin/**` endpoint returns **`403 FORBIDDEN`** to `DELIVERY_STAFF` (preserving PRD privacy requirement).
