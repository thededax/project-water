# 16 — Database Schema & ERD: Project Water (Cloudflare D1 / SQLite)

> **Database Engine:** Cloudflare D1 (SQLite 3.4x, `PRAGMA foreign_keys = ON` enforced by default on every transaction)
> **Total Tables:** **25 normalized tables** (multi-supplier ready via `supplier_id` everywhere)
> **Monetary Precision:** **Integer paise** (`100 paise = ₹1.00`) — zero floating-point rounding drift!
> **Timestamps:** ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`) for instants; `YYYY-MM-DD` (in `Asia/Kolkata`) for business delivery dates.
> **Date:** 2026-12-28 | **Author:** Agent 07 (`backend-architect`)

---

## 1. Design Principles & Invariants

1. **Single-Supplier Pilot, Multi-Supplier Ready:** Every operational table includes `supplier_id TEXT NOT NULL REFERENCES suppliers(id)` and composite indexes beginning with `supplier_id`. Adding a 2nd–50th Bhagalpur supplier requires **zero schema rewrite**.
2. **Integer Paise Money:** All monetary columns end in `_paise INTEGER NOT NULL` (e.g., ₹40 = `4000`, ₹150 deposit = `15000`). Avoids IEEE-754 float errors and supports future GST/fractional discounts cleanly.
3. **Immutable Event Ledgers:** Physical assets (`jar_movements`), scan attempts (`qr_scan_logs`), cash/UPI transactions (`payment_entries`), security deposits (`deposit_ledger`), and admin/security events (`audit_logs`) are **append-only** (no `UPDATE`/`DELETE` in API handlers, enforced further by SQLite triggers where appropriate).
4. **No Plaintext QR Secrets in DB:** `jars.qr_token_hash` stores only the lowercase hex SHA-256 digest of the opaque random QR token. Even a leaked SQL backup cannot clone stickers.
5. **No JSON Arrays for Relational Data:** Legacy arrays (`deliveryStaff.assignedAreas[]`, `subscriptions.deliveryDays[]`, `orders.deliveredFullJarIds[]`, `orders.collectedEmptyJarIds[]`, `payments.entries[]`) are properly normalized into child tables with `UNIQUE` and `FOREIGN KEY` constraints.
6. **Unified Inventory Count Definition:** Resolves the prototype bug (`CustomerApp.tsx:98-105` vs `SupplierAdminDashboard.tsx:623-625`):
   - **Total Jars With Customer** = `COUNT(*) WHERE status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')`
   - Broken out explicitly as `full_or_active_count` (`WITH_CUSTOMER`) and `empty_awaiting_count` (`EMPTY_AWAITING_COLLECTION`).
7. **Collision-Free IDs:** Replaces fragile `1001 + array.length` IDs (`demoStore.ts:214`) with CSPRNG UUIDv7/ULID primary keys (e.g. `ord_01J...`, `jar_01J...`) plus human-friendly unique display codes (`order_code` like `OW-1001`, `label_code` like `JAR-000001`) backed by a monotonic sequence or atomic supplier counter.

---

## 2. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    suppliers ||--|| supplier_settings : "configures"
    suppliers ||--o{ service_areas : "serves"
    suppliers ||--o{ delivery_slots : "offers"
    suppliers ||--o{ products : "sells"
    suppliers ||--o{ users : "scopes"
    suppliers ||--o{ customers : "owns"
    suppliers ||--o{ delivery_staff : "employs"
    suppliers ||--o{ jars : "owns"

    users ||--o| customers : "links"
    users ||--o| delivery_staff : "links"
    delivery_staff ||--o{ staff_service_areas : "covers"
    service_areas ||--o{ staff_service_areas : "assigned_to"

    customers ||--o{ orders : "places"
    customers ||--o{ subscriptions : "holds"
    customers ||--o{ payments : "owes"
    customers ||--o{ deposit_ledger : "tracks"

    subscriptions ||--o{ subscription_delivery_days : "schedules_on"
    subscriptions ||--o{ scheduled_deliveries : "generates"
    scheduled_deliveries ||--o| orders : "materializes_to"

    orders ||--o{ order_items : "contains"
    products ||--o{ order_items : "referenced_by"
    orders ||--o{ payments : "billed_by"
    orders ||--o{ jar_assignments : "assigns"
    orders ||--o{ order_jars : "records"

    payments ||--o{ payment_entries : "append_only"

    jars ||--o{ jar_assignments : "assigned_via"
    jars ||--o{ order_jars : "moved_in"
    jars ||--o{ jar_movements : "immutable_ledger"
    jars ||--o{ qr_scan_logs : "audited_by"

    suppliers ||--o{ notifications : "receives"
    suppliers ||--o{ audit_logs : "logs"
```

---

## 3. Complete D1 SQLite Schema (`migrations/0001_initial_schema.sql`)

> **D1 Migration Note:** Cloudflare D1 enforces `PRAGMA foreign_keys = ON` automatically on every statement/transaction. Do NOT use `PRAGMA foreign_keys = OFF;`. If a future migration needs table rebuilds, use `PRAGMA defer_foreign_keys = on;` inside that single migration.

```sql
-- ============================================================================
-- PROJECT WATER — CLOUDFLARE D1 INITIAL SCHEMA (25 NORMALIZED TABLES)
-- All money in integer PAISE (100 paise = ₹1.00).
-- All timestamps in ISO-8601 UTC; business dates in YYYY-MM-DD (Asia/Kolkata).
-- ============================================================================

-- 1. SUPPLIERS (Tenant Root)
CREATE TABLE suppliers (
  id                     TEXT PRIMARY KEY,
  slug                   TEXT NOT NULL UNIQUE,
  name                   TEXT NOT NULL,
  city                   TEXT NOT NULL,
  state                  TEXT NOT NULL,
  address                TEXT NOT NULL,
  phone                  TEXT NOT NULL,
  fssai_license          TEXT,
  price_per_can_paise    INTEGER NOT NULL CHECK (price_per_can_paise > 0),
  jar_deposit_paise      INTEGER NOT NULL CHECK (jar_deposit_paise >= 0),
  status                 TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);

-- 2. SUPPLIER SETTINGS (Replaces demo SystemSettings; zero demoMode flag in prod)
CREATE TABLE supplier_settings (
  supplier_id                   TEXT PRIMARY KEY REFERENCES suppliers(id),
  timezone                      TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency                      TEXT NOT NULL DEFAULT 'INR',
  upi_vpa                       TEXT,                      -- e.g. gangapure@upi (manual UPI intent)
  upi_payee_name                TEXT,
  max_order_qty                 INTEGER NOT NULL DEFAULT 20 CHECK (max_order_qty BETWEEN 1 AND 100),
  materialization_horizon_days  INTEGER NOT NULL DEFAULT 14 CHECK (materialization_horizon_days BETWEEN 7 AND 31),
  last_materialized_date        TEXT,                      -- YYYY-MM-DD IST
  next_order_seq                INTEGER NOT NULL DEFAULT 1001 CHECK (next_order_seq > 0),
  next_jar_seq                  INTEGER NOT NULL DEFAULT 1 CHECK (next_jar_seq > 0),
  next_payment_seq              INTEGER NOT NULL DEFAULT 2001 CHECK (next_payment_seq > 0),
  updated_at                    TEXT NOT NULL
);

-- 3. SERVICE AREAS (Replaces hardcoded BHAGALPUR_LOCALITIES array)
CREATE TABLE service_areas (
  id          TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  locality    TEXT NOT NULL,
  pincode     TEXT NOT NULL CHECK (length(pincode) = 6),
  status      TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (supplier_id, locality)
);
CREATE INDEX idx_service_areas_supplier ON service_areas(supplier_id, status);

-- 4. DELIVERY SLOTS
CREATE TABLE delivery_slots (
  id          TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  code        TEXT NOT NULL CHECK (code IN ('SLOT_MORNING', 'SLOT_AFTERNOON', 'SLOT_EVENING')),
  label       TEXT NOT NULL,
  time_range  TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (supplier_id, code)
);
CREATE INDEX idx_delivery_slots_supplier ON delivery_slots(supplier_id, status, sort_order);

-- 5. PRODUCTS
CREATE TABLE products (
  id                 TEXT PRIMARY KEY,
  supplier_id        TEXT NOT NULL REFERENCES suppliers(id),
  sku                TEXT NOT NULL,
  name               TEXT NOT NULL,
  volume_litres      INTEGER NOT NULL CHECK (volume_litres > 0),
  unit_price_paise   INTEGER NOT NULL CHECK (unit_price_paise > 0),
  deposit_paise      INTEGER NOT NULL CHECK (deposit_paise >= 0),
  is_returnable_jar  INTEGER NOT NULL DEFAULT 1 CHECK (is_returnable_jar IN (0, 1)),
  status             TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  UNIQUE (supplier_id, sku)
);
CREATE INDEX idx_products_supplier ON products(supplier_id, status);

-- 6. USERS (Firebase UID -> Authoritative Role & Tenant Link; NO passwords stored!)
CREATE TABLE users (
  id              TEXT PRIMARY KEY,
  firebase_uid    TEXT NOT NULL UNIQUE,
  email           TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('CUSTOMER', 'SUPPLIER_ADMIN', 'DELIVERY_STAFF', 'SUPER_ADMIN')),
  name            TEXT NOT NULL,
  phone           TEXT,
  supplier_id     TEXT NOT NULL REFERENCES suppliers(id),
  email_verified  INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  status          TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Suspended')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_users_supplier_email ON users(supplier_id, lower(email));
CREATE INDEX idx_users_supplier_role ON users(supplier_id, role, status);

-- 7. CUSTOMERS (user_id nullable for admin-added walk-ins until email-verified claim)
CREATE TABLE customers (
  id                     TEXT PRIMARY KEY,
  supplier_id            TEXT NOT NULL REFERENCES suppliers(id),
  user_id                TEXT UNIQUE REFERENCES users(id),
  service_area_id        TEXT REFERENCES service_areas(id),
  name                   TEXT NOT NULL,
  mobile                 TEXT NOT NULL,
  email                  TEXT,
  address                TEXT NOT NULL,
  locality               TEXT NOT NULL,
  landmark               TEXT,
  deposit_balance_paise  INTEGER NOT NULL DEFAULT 0, -- Reconciled checksum of deposit_ledger
  status                 TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);
CREATE INDEX idx_customers_supplier_status ON customers(supplier_id, status, name);
CREATE INDEX idx_customers_supplier_mobile ON customers(supplier_id, mobile);
CREATE INDEX idx_customers_supplier_email  ON customers(supplier_id, lower(email)) WHERE email IS NOT NULL;

-- 8. DELIVERY STAFF (pre_authorized_email supports safe first-login role binding)
CREATE TABLE delivery_staff (
  id                    TEXT PRIMARY KEY,
  supplier_id           TEXT NOT NULL REFERENCES suppliers(id),
  user_id               TEXT UNIQUE REFERENCES users(id),
  pre_authorized_email  TEXT NOT NULL,
  name                  TEXT NOT NULL,
  mobile                TEXT NOT NULL,
  vehicle_number        TEXT,
  status                TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'On Leave', 'Inactive')),
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  UNIQUE (supplier_id, pre_authorized_email)
);
CREATE INDEX idx_staff_supplier_status ON delivery_staff(supplier_id, status);

-- 9. STAFF SERVICE AREAS (Normalized M:N replacing JSON assignedAreas[])
CREATE TABLE staff_service_areas (
  staff_id         TEXT NOT NULL REFERENCES delivery_staff(id) ON DELETE CASCADE,
  service_area_id  TEXT NOT NULL REFERENCES service_areas(id) ON DELETE CASCADE,
  supplier_id      TEXT NOT NULL REFERENCES suppliers(id),
  created_at       TEXT NOT NULL,
  PRIMARY KEY (staff_id, service_area_id)
);
CREATE INDEX idx_staff_areas_area ON staff_service_areas(supplier_id, service_area_id);

-- 10. SUBSCRIPTIONS
CREATE TABLE subscriptions (
  id                  TEXT PRIMARY KEY,
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  customer_id         TEXT NOT NULL REFERENCES customers(id),
  product_id          TEXT NOT NULL REFERENCES products(id),
  slot_id             TEXT NOT NULL REFERENCES delivery_slots(id),
  cans_per_delivery   INTEGER NOT NULL CHECK (cans_per_delivery BETWEEN 1 AND 20),
  start_date          TEXT NOT NULL,                  -- YYYY-MM-DD IST
  unit_price_paise    INTEGER NOT NULL CHECK (unit_price_paise > 0),
  weekly_amount_paise INTEGER NOT NULL CHECK (weekly_amount_paise > 0),
  status              TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Paused', 'Cancelled')),
  next_delivery_date  TEXT,                           -- YYYY-MM-DD IST
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX idx_subs_supplier_status ON subscriptions(supplier_id, status);
CREATE INDEX idx_subs_customer ON subscriptions(customer_id, status);

-- 11. SUBSCRIPTION DELIVERY DAYS (Normalized replacing deliveryDays[])
CREATE TABLE subscription_delivery_days (
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  day_of_week     TEXT NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')),
  PRIMARY KEY (subscription_id, day_of_week)
);

-- 12. ORDERS
CREATE TABLE orders (
  id                      TEXT PRIMARY KEY,
  order_code              TEXT NOT NULL,               -- e.g. OW-1001
  supplier_id             TEXT NOT NULL REFERENCES suppliers(id),
  customer_id             TEXT NOT NULL REFERENCES customers(id),
  order_type              TEXT NOT NULL CHECK (order_type IN ('ONE_TIME', 'SUBSCRIPTION')),
  subscription_id         TEXT REFERENCES subscriptions(id),
  scheduled_delivery_id   TEXT UNIQUE,                 -- Prevents double materialization
  quantity                INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  unit_price_paise        INTEGER NOT NULL CHECK (unit_price_paise > 0),
  total_amount_paise      INTEGER NOT NULL CHECK (total_amount_paise = quantity * unit_price_paise),
  delivery_date           TEXT NOT NULL,               -- YYYY-MM-DD IST
  slot_id                 TEXT NOT NULL REFERENCES delivery_slots(id),
  instructions            TEXT,
  status                  TEXT NOT NULL DEFAULT 'Pending'
                          CHECK (status IN ('Pending', 'Accepted', 'Preparing', 'Out for Delivery', 'Delivered', 'Failed', 'Cancelled')),
  payment_status          TEXT NOT NULL DEFAULT 'Pending'
                          CHECK (payment_status IN ('Pending', 'Partially Paid', 'Paid', 'Overpaid', 'Refunded')),
  assigned_staff_id       TEXT REFERENCES delivery_staff(id),
  expected_empty_jars     INTEGER NOT NULL DEFAULT 0 CHECK (expected_empty_jars >= 0),
  delivery_started_at     TEXT,
  delivered_at            TEXT,
  failure_reason          TEXT,
  exception_reason        TEXT,
  version                 INTEGER NOT NULL DEFAULT 1,  -- Optimistic concurrency token
  created_by_user_id      TEXT REFERENCES users(id),
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  UNIQUE (supplier_id, order_code)
);
CREATE INDEX idx_orders_supplier_date_status ON orders(supplier_id, delivery_date, status);
CREATE INDEX idx_orders_supplier_status_created ON orders(supplier_id, status, created_at DESC);
CREATE INDEX idx_orders_customer_created ON orders(customer_id, created_at DESC);
CREATE INDEX idx_orders_staff_date_status ON orders(assigned_staff_id, delivery_date, status) WHERE assigned_staff_id IS NOT NULL;

-- 13. SCHEDULED DELIVERIES (Materialized calendar dates from active subscriptions)
CREATE TABLE scheduled_deliveries (
  id              TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  supplier_id     TEXT NOT NULL REFERENCES suppliers(id),
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  scheduled_date  TEXT NOT NULL,                       -- YYYY-MM-DD IST
  slot_id         TEXT NOT NULL REFERENCES delivery_slots(id),
  quantity        INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  order_id        TEXT UNIQUE REFERENCES orders(id),   -- Exactly 0 or 1 materialized order
  status          TEXT NOT NULL DEFAULT 'Scheduled'
                  CHECK (status IN ('Scheduled', 'Order Created', 'Completed', 'Skipped', 'Cancelled')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  UNIQUE (subscription_id, scheduled_date)
);
CREATE INDEX idx_sched_due ON scheduled_deliveries(supplier_id, scheduled_date, status);
CREATE INDEX idx_sched_customer ON scheduled_deliveries(customer_id, scheduled_date);

-- 14. ORDER ITEMS
CREATE TABLE order_items (
  id                TEXT PRIMARY KEY,
  order_id          TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  supplier_id       TEXT NOT NULL REFERENCES suppliers(id),
  product_id        TEXT NOT NULL REFERENCES products(id),
  product_name      TEXT NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise  INTEGER NOT NULL CHECK (unit_price_paise > 0),
  line_total_paise  INTEGER NOT NULL CHECK (line_total_paise = quantity * unit_price_paise),
  created_at        TEXT NOT NULL
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- 15. PAYMENTS (Summary projection reconciled strictly from verified payment_entries)
CREATE TABLE payments (
  id                  TEXT PRIMARY KEY,
  payment_code        TEXT NOT NULL,                   -- e.g. PAY-2001
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  customer_id         TEXT NOT NULL REFERENCES customers(id),
  order_id            TEXT REFERENCES orders(id),
  subscription_id     TEXT REFERENCES subscriptions(id),
  billing_period      TEXT NOT NULL,
  amount_due_paise    INTEGER NOT NULL CHECK (amount_due_paise >= 0),
  amount_paid_paise   INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
  outstanding_paise   INTEGER NOT NULL CHECK (outstanding_paise >= 0),
  credit_paise        INTEGER NOT NULL DEFAULT 0 CHECK (credit_paise >= 0), -- Fixes silent overpayment cap!
  status              TEXT NOT NULL DEFAULT 'Pending'
                      CHECK (status IN ('Pending', 'Partially Paid', 'Paid', 'Overpaid', 'Refunded')),
  last_payment_at     TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  UNIQUE (supplier_id, payment_code)
);
CREATE INDEX idx_payments_supplier_status ON payments(supplier_id, status, created_at DESC);
CREATE INDEX idx_payments_customer ON payments(customer_id, created_at DESC);
CREATE INDEX idx_payments_order ON payments(order_id) WHERE order_id IS NOT NULL;

-- 16. PAYMENT ENTRIES (Append-only Cash / Manual UPI / Refund ledger; NO fake confirmations!)
CREATE TABLE payment_entries (
  id                  TEXT PRIMARY KEY,
  payment_id          TEXT NOT NULL REFERENCES payments(id),
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  customer_id         TEXT NOT NULL REFERENCES customers(id),
  entry_type          TEXT NOT NULL CHECK (entry_type IN ('PAYMENT', 'REFUND', 'CREDIT_ADJUSTMENT')),
  amount_paise        INTEGER NOT NULL CHECK (amount_paise > 0),
  method              TEXT NOT NULL CHECK (method IN ('Cash', 'UPI', 'Bank Transfer', 'Adjustment')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('Pending Verification', 'Verified', 'Rejected')),
  upi_utr_ref         TEXT,                            -- Customer-submitted 12-digit UTR for manual verification
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id),
  verified_by_user_id TEXT REFERENCES users(id),
  verified_at         TEXT,
  rejection_reason    TEXT,
  note                TEXT,
  idempotency_key     TEXT,
  created_at          TEXT NOT NULL,
  UNIQUE (supplier_id, upi_utr_ref),                   -- Prevents reusing same UTR twice!
  UNIQUE (supplier_id, idempotency_key)
);
CREATE INDEX idx_payment_entries_payment ON payment_entries(payment_id, created_at DESC);
CREATE INDEX idx_payment_entries_pending ON payment_entries(supplier_id, verification_status, created_at DESC);

-- 17. DEPOSIT LEDGER (Append-only security deposit ledger)
CREATE TABLE deposit_ledger (
  id                   TEXT PRIMARY KEY,
  supplier_id          TEXT NOT NULL REFERENCES suppliers(id),
  customer_id          TEXT NOT NULL REFERENCES customers(id),
  jar_id               TEXT,                           -- Optional link for damage deductions
  entry_type           TEXT NOT NULL CHECK (entry_type IN ('DEPOSIT_COLLECTED', 'DEPOSIT_REFUNDED', 'DAMAGE_DEDUCTION', 'DEPOSIT_ADJUSTMENT')),
  signed_delta_paise   INTEGER NOT NULL CHECK (signed_delta_paise != 0), -- +collected, -refund/-deduction
  method               TEXT NOT NULL CHECK (method IN ('Cash', 'UPI', 'Bank Transfer', 'Adjustment')),
  reference            TEXT,
  note                 TEXT,
  recorded_by_user_id  TEXT NOT NULL REFERENCES users(id),
  idempotency_key      TEXT,
  created_at           TEXT NOT NULL,
  UNIQUE (supplier_id, idempotency_key)
);
CREATE INDEX idx_deposit_ledger_customer ON deposit_ledger(customer_id, created_at DESC);
CREATE INDEX idx_deposit_ledger_supplier ON deposit_ledger(supplier_id, created_at DESC);

-- 18. JARS (Physical 20L Assets — stores SHA-256 hash of opaque QR token ONLY!)
CREATE TABLE jars (
  id                    TEXT PRIMARY KEY,
  label_code            TEXT NOT NULL,                 -- Human printed ID e.g. JAR-000001
  qr_token_hash         TEXT NOT NULL UNIQUE,          -- lowercase SHA-256 hex of opaque random token
  qr_token_version      INTEGER NOT NULL DEFAULT 1 CHECK (qr_token_version >= 1),
  supplier_id           TEXT NOT NULL REFERENCES suppliers(id),
  status                TEXT NOT NULL DEFAULT 'AVAILABLE_AT_PLANT'
                        CHECK (status IN (
                          'AVAILABLE_AT_PLANT',
                          'RESERVED_FOR_DELIVERY',
                          'ASSIGNED_TO_DELIVERY_STAFF',
                          'WITH_CUSTOMER',
                          'EMPTY_AWAITING_COLLECTION',
                          'RETURNED_TO_PLANT',
                          'UNDER_INSPECTION',
                          'DAMAGED',
                          'MISSING',
                          'RETIRED'
                        )),
  current_customer_id   TEXT REFERENCES customers(id),
  current_order_id      TEXT REFERENCES orders(id),
  current_staff_id      TEXT REFERENCES delivery_staff(id),
  version               INTEGER NOT NULL DEFAULT 1,    -- Optimistic lock counter
  notes                 TEXT,
  registered_at         TEXT NOT NULL,
  last_movement_at      TEXT NOT NULL,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  UNIQUE (supplier_id, label_code)
);
CREATE INDEX idx_jars_supplier_status ON jars(supplier_id, status);
CREATE INDEX idx_jars_customer ON jars(current_customer_id, status) WHERE current_customer_id IS NOT NULL;
CREATE INDEX idx_jars_staff ON jars(current_staff_id, status) WHERE current_staff_id IS NOT NULL;
CREATE INDEX idx_jars_order ON jars(current_order_id) WHERE current_order_id IS NOT NULL;

-- 19. JAR ASSIGNMENTS (Active/Historical assignment to order + staff)
CREATE TABLE jar_assignments (
  id           TEXT PRIMARY KEY,
  jar_id       TEXT NOT NULL REFERENCES jars(id),
  supplier_id  TEXT NOT NULL REFERENCES suppliers(id),
  order_id     TEXT NOT NULL REFERENCES orders(id),
  staff_id     TEXT NOT NULL REFERENCES delivery_staff(id),
  customer_id  TEXT NOT NULL REFERENCES customers(id),
  status       TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Cancelled')),
  assigned_at  TEXT NOT NULL,
  completed_at TEXT,
  updated_at   TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_jar_assign_active_jar ON jar_assignments(jar_id) WHERE status = 'Active';
CREATE INDEX idx_jar_assign_order ON jar_assignments(order_id, status);

-- 20. ORDER JARS (Normalized link replacing deliveredFullJarIds[] / collectedEmptyJarIds[])
CREATE TABLE order_jars (
  id                  TEXT PRIMARY KEY,
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  order_id            TEXT NOT NULL REFERENCES orders(id),
  jar_id              TEXT NOT NULL REFERENCES jars(id),
  direction           TEXT NOT NULL CHECK (direction IN ('DELIVERED', 'COLLECTED')),
  scanned_by_staff_id TEXT REFERENCES delivery_staff(id),
  idempotency_key     TEXT,
  created_at          TEXT NOT NULL,
  UNIQUE (order_id, jar_id, direction),
  UNIQUE (supplier_id, idempotency_key)
);
CREATE INDEX idx_order_jars_order_dir ON order_jars(order_id, direction);

-- 21. JAR MOVEMENTS (Immutable append-only state-transition event ledger!)
CREATE TABLE jar_movements (
  id               TEXT PRIMARY KEY,
  jar_id           TEXT NOT NULL REFERENCES jars(id),
  supplier_id      TEXT NOT NULL REFERENCES suppliers(id),
  customer_id      TEXT REFERENCES customers(id),
  order_id         TEXT REFERENCES orders(id),
  staff_id         TEXT REFERENCES delivery_staff(id),
  actor_user_id    TEXT NOT NULL REFERENCES users(id),
  movement_type    TEXT NOT NULL CHECK (movement_type IN (
                     'REGISTERED',
                     'RESERVED',
                     'ASSIGNED_TO_STAFF',
                     'UNASSIGNED_TO_PLANT',
                     'DELIVERED_TO_CUSTOMER',
                     'MARKED_EMPTY_AWAITING_PICKUP',
                     'COLLECTED_FROM_CUSTOMER',
                     'RETURNED_TO_PLANT',
                     'INSPECTION_STARTED',
                     'INSPECTION_PASSED',   -- Fixes demoStore.ts:943 mislabelled RETURNED_TO_PLANT!
                     'MARKED_DAMAGED',
                     'MARKED_MISSING',
                     'RETIRED',
                     'TOKEN_ROTATED',
                     'ADMIN_EXCEPTION'
                   )),
  previous_status  TEXT NOT NULL,
  new_status       TEXT NOT NULL,
  notes            TEXT,
  exception_ref    TEXT,
  idempotency_key  TEXT,
  created_at       TEXT NOT NULL,
  UNIQUE (supplier_id, idempotency_key)
);
CREATE INDEX idx_jar_mov_jar_time ON jar_movements(jar_id, created_at DESC);
CREATE INDEX idx_jar_mov_supplier_time ON jar_movements(supplier_id, created_at DESC);
CREATE INDEX idx_jar_mov_customer_time ON jar_movements(customer_id, created_at DESC) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_jar_mov_staff_time ON jar_movements(staff_id, created_at DESC) WHERE staff_id IS NOT NULL;

-- 22. QR SCAN LOGS (Immutable audit of ALL scan attempts — INCLUDING unregistered jars!)
CREATE TABLE qr_scan_logs (
  id                  TEXT PRIMARY KEY,
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  jar_id              TEXT REFERENCES jars(id),        -- NULL when UNREGISTERED_JAR!
  order_id            TEXT REFERENCES orders(id),
  staff_id            TEXT REFERENCES delivery_staff(id),
  actor_user_id       TEXT NOT NULL REFERENCES users(id),
  scan_mode           TEXT NOT NULL CHECK (scan_mode IN ('DELIVER', 'COLLECT', 'LOOKUP')),
  code_sha256         TEXT NOT NULL,                   -- Hash of scanned string (never logs raw secret!)
  code_preview        TEXT NOT NULL,                   -- Masked e.g. "****A7F2" or "JAR-000011"
  verification_result TEXT NOT NULL CHECK (verification_result IN (
                        'SUCCESS',
                        'WRONG_CUSTOMER',
                        'UNREGISTERED_JAR',
                        'ALREADY_SCANNED',
                        'WRONG_SUPPLIER',
                        'DAMAGED_OR_MISSING',
                        'NOT_ASSIGNED_TO_DELIVERY',
                        'INVALID_TRANSITION',
                        'ORDER_QUANTITY_MET',
                        'CONFLICT_RETRY',
                        'REVOKED_TOKEN'
                      )),
  source              TEXT NOT NULL DEFAULT 'ONLINE' CHECK (source IN ('ONLINE', 'OFFLINE_SYNC', 'MANUAL_ENTRY')),
  message             TEXT NOT NULL,
  client_scanned_at   TEXT,
  created_at          TEXT NOT NULL
);
CREATE INDEX idx_qr_logs_supplier_time ON qr_scan_logs(supplier_id, created_at DESC);
CREATE INDEX idx_qr_logs_result ON qr_scan_logs(supplier_id, verification_result, created_at DESC);
CREATE INDEX idx_qr_logs_order ON qr_scan_logs(order_id, created_at DESC) WHERE order_id IS NOT NULL;

-- 23. NOTIFICATIONS (Fixes orphaned db.notifications never rendered in UI!)
CREATE TABLE notifications (
  id           TEXT PRIMARY KEY,
  supplier_id  TEXT NOT NULL REFERENCES suppliers(id),
  user_id      TEXT REFERENCES users(id),              -- Target user (NULL = all supplier admins)
  customer_id  TEXT REFERENCES customers(id),
  category     TEXT NOT NULL CHECK (category IN ('DELIVERY_ISSUE', 'PICKUP_REQUEST', 'UPI_SUBMITTED', 'ORDER_UPDATE', 'SYSTEM')),
  title        TEXT NOT NULL,
  message      TEXT NOT NULL,
  entity_type  TEXT,
  entity_id    TEXT,
  is_read      INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  read_at      TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_notif_user_unread ON notifications(supplier_id, is_read, created_at DESC);
CREATE INDEX idx_notif_target_user ON notifications(user_id, is_read, created_at DESC) WHERE user_id IS NOT NULL;

-- 24. AUDIT LOGS (Immutable security & admin accountability trail)
CREATE TABLE audit_logs (
  id             TEXT PRIMARY KEY,
  supplier_id    TEXT NOT NULL REFERENCES suppliers(id),
  actor_user_id  TEXT NOT NULL,
  actor_role     TEXT NOT NULL,
  action         TEXT NOT NULL,                        -- e.g. 'ORDER_EXCEPTION_COMPLETE', 'QR_TOKEN_ROTATED', 'UPI_VERIFIED'
  entity_type    TEXT NOT NULL,
  entity_id      TEXT NOT NULL,
  before_json    TEXT,                                 -- Redacted JSON snapshot
  after_json     TEXT,
  reason         TEXT,
  ip_hash        TEXT,                                 -- HMAC-SHA256(IP, AUDIT_IP_SALT) — PII-minimized
  request_id     TEXT NOT NULL,
  created_at     TEXT NOT NULL
);
CREATE INDEX idx_audit_supplier_time ON audit_logs(supplier_id, created_at DESC);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);

-- 25. IDEMPOTENCY KEYS (Safe retries for orders, payments, scans, materialization)
CREATE TABLE idempotency_keys (
  scope          TEXT NOT NULL,                        -- e.g. 'POST:/api/v1/orders'
  key            TEXT NOT NULL,
  actor_user_id  TEXT NOT NULL,
  request_hash   TEXT NOT NULL,                        -- SHA-256 of canonical request JSON
  status_code    INTEGER NOT NULL,
  response_json  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  expires_at     TEXT NOT NULL,                        -- +7 days TTL (pruned in bounded batches)
  PRIMARY KEY (scope, actor_user_id, key)
);
CREATE INDEX idx_idem_expires ON idempotency_keys(expires_at);

-- ============================================================================
-- IMMUTABILITY TRIGGERS (Defense-in-depth on append-only ledgers)
-- ============================================================================
CREATE TRIGGER trg_jar_movements_no_update BEFORE UPDATE ON jar_movements
BEGIN SELECT RAISE(ABORT, 'jar_movements is append-only'); END;
CREATE TRIGGER trg_jar_movements_no_delete BEFORE DELETE ON jar_movements
BEGIN SELECT RAISE(ABORT, 'jar_movements is append-only'); END;

CREATE TRIGGER trg_qr_scan_logs_no_update BEFORE UPDATE ON qr_scan_logs
BEGIN SELECT RAISE(ABORT, 'qr_scan_logs is append-only'); END;
CREATE TRIGGER trg_qr_scan_logs_no_delete BEFORE DELETE ON qr_scan_logs
BEGIN SELECT RAISE(ABORT, 'qr_scan_logs is append-only'); END;

CREATE TRIGGER trg_deposit_ledger_no_update BEFORE UPDATE ON deposit_ledger
BEGIN SELECT RAISE(ABORT, 'deposit_ledger is append-only'); END;
CREATE TRIGGER trg_deposit_ledger_no_delete BEFORE DELETE ON deposit_ledger
BEGIN SELECT RAISE(ABORT, 'deposit_ledger is append-only'); END;

CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit_logs is append-only'); END;
CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit_logs is append-only'); END;

-- Note: payment_entries allows ONLY Pending Verification -> Verified/Rejected transition
-- (never changing amount_paise, entry_type, method, or deleting rows!)
CREATE TRIGGER trg_payment_entries_no_delete BEFORE DELETE ON payment_entries
BEGIN SELECT RAISE(ABORT, 'payment_entries is append-only'); END;
CREATE TRIGGER trg_payment_entries_immutable_core BEFORE UPDATE ON payment_entries
WHEN NEW.amount_paise != OLD.amount_paise
  OR NEW.entry_type != OLD.entry_type
  OR NEW.method != OLD.method
  OR NEW.payment_id != OLD.payment_id
  OR OLD.verification_status != 'Pending Verification'
BEGIN SELECT RAISE(ABORT, 'payment_entries core fields are immutable'); END;
```

---

## 4. Prototype-to-D1 Mapping & Bug Fixes

| Legacy Prototype Type / Issue | New D1 Table(s) / Column(s) | Exact Fix |
|---|---|---|
| `UserAccount.password` (plaintext) | `users.firebase_uid` | **Deleted.** Firebase Auth handles credentials & password hashing. |
| `ORD-1005` 3-for-2 seed bug (`seedData.ts:437-439`) | `jar_assignments` + `order_jars` + `assign` SQL guard | Server enforces `COUNT(active_assignments) + new_jars <= orders.quantity`. Seed corrected to reserve exactly 2 jars for `ORD-1005`. |
| Customer vs Admin jar count mismatch (`CustomerApp:98-105` vs `Admin:623-625`) | `jars` index `(current_customer_id, status)` | Single SQL view/helper returns `{ totalWithCustomer, activeFull, emptyAwaiting }` using `status IN ('WITH_CUSTOMER','EMPTY_AWAITING_COLLECTION')` identically across Customer & Admin portals. |
| `paymentEngine.ts:34-35` silent overpayment cap | `payments.credit_paise` + `status='Overpaid'` | Sum of verified `payment_entries` ALWAYS equals `amount_paid_paise`; excess above `amount_due_paise` is tracked transparently in `credit_paise` (never silently discarded!). |
| `demoStore.ts:681,776` unlogged `!jar` failed scans | `qr_scan_logs.jar_id NULL` + `code_sha256` | Every failed scan — including completely unknown QR strings — writes an immutable row in `qr_scan_logs`. |
| `demoStore.ts:943` `AVAILABLE_AT_PLANT` logged as `RETURNED_TO_PLANT` | `jar_movements.movement_type = 'INSPECTION_PASSED'` | Distinct semantic movement type separates physical return from QA pass. |
| `seedData.ts:242` 17/20 customers have no login | `customers.user_id NULLABLE` + email-verified claim | Walk-in customers can be managed by Admin immediately; when they register with verified matching email, Admin can link or they claim seamlessly. |
| Hardcoded `BHAGALPUR_LOCALITIES` (`AuthScreen.tsx:11-22`) | `service_areas` | Served from `GET /api/v1/public/suppliers/:supplierId/catalog`. |
| `demoStore.ts:214` `1001 + orders.length` ID collision | UUIDv7 `id` + atomic `supplier_settings.next_order_seq` | Collision-free PKs + monotonic display codes inside `db.batch()`. |
| `deliveredFullJarIds[]` & `collectedEmptyJarIds[]` arrays | `order_jars` with `UNIQUE(order_id, jar_id, direction)` | Prevents double-scanning at the database engine level. |
| `deliveryStaff.assignedAreas[]` array | `staff_service_areas` | Queryable M:N join table with FK integrity. |
| `subscriptions.deliveryDays[]` array | `subscription_delivery_days` | Normalized PK `(subscription_id, day_of_week)`. |
| `demoStore.ts:917` orphaned `notifications[]` | `notifications` table + API inbox | Surfaces staff delivery issues, customer empty-pickup requests, and UPI UTR submissions in Admin UI. |
| `depositPaid` mutable integer field on `Customer` | `deposit_ledger` (append-only) + `customers.deposit_balance_paise` | Every ₹ collected/refunded/deducted is auditable and reconcilable. |

---

## 5. Migration & Seeding Strategy

1. **Naming Convention:** `migrations/NNNN_description.sql` (strictly monotonic, immutable once applied to staging/prod).
2. **Expand-Before-Contract:** For any live schema evolution:
   - Step 1: Add nullable column or new table (`0003_add_x.sql`).
   - Step 2: Deploy Pages Functions writing both old and new fields.
   - Step 3: Backfill rows in bounded batches.
   - Step 4: Drop legacy column via `PRAGMA defer_foreign_keys = on;` table rebuild in a later migration.
3. **Seed Separation:**
   - `0002_seed_bhagalpur_pilot.sql` runs on `--local` and staging **only**.
   - Production initializes only the real plant row (`SUP-BGP-01`), `supplier_settings`, 3 `delivery_slots`, 10 verified Bhagalpur `service_areas`, 1 `20L RO Jar` product, and the founder's real `SUPPLIER_ADMIN` row linked to their verified Firebase UID (via a one-time `wrangler d1 execute --remote` command, never with hardcoded demo passwords!).
4. **D1 Row-Read Optimization Rules:**
   - Never run `SELECT * FROM jar_movements` without `LIMIT` and `WHERE supplier_id = ?` / `WHERE jar_id = ?`.
   - Use keyset/cursor pagination (`created_at < ? LIMIT 50`) for ledgers and orders.
   - Always check query plans locally via `EXPLAIN QUERY PLAN SELECT ...` during PR review.
