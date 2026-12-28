-- ============================================================================
-- PROJECT WATER — CLOUDFLARE D1 INITIAL SCHEMA (25 NORMALIZED TABLES)
-- All money in integer PAISE (100 paise = ₹1.00).
-- All timestamps in ISO-8601 UTC; business dates in YYYY-MM-DD (Asia/Kolkata).
-- Note: Cloudflare D1 enforces PRAGMA foreign_keys = ON automatically.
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

-- 2. SUPPLIER SETTINGS
CREATE TABLE supplier_settings (
  supplier_id                   TEXT PRIMARY KEY REFERENCES suppliers(id),
  timezone                      TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency                      TEXT NOT NULL DEFAULT 'INR',
  upi_vpa                       TEXT,
  upi_payee_name                TEXT,
  max_order_qty                 INTEGER NOT NULL DEFAULT 20 CHECK (max_order_qty BETWEEN 1 AND 100),
  materialization_horizon_days  INTEGER NOT NULL DEFAULT 14 CHECK (materialization_horizon_days BETWEEN 7 AND 31),
  last_materialized_date        TEXT,
  next_order_seq                INTEGER NOT NULL DEFAULT 1001 CHECK (next_order_seq > 0),
  next_jar_seq                  INTEGER NOT NULL DEFAULT 1 CHECK (next_jar_seq > 0),
  next_payment_seq              INTEGER NOT NULL DEFAULT 2001 CHECK (next_payment_seq > 0),
  updated_at                    TEXT NOT NULL
);

-- 3. SERVICE AREAS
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

-- 6. USERS (Firebase UID -> Authoritative Role & Tenant Link; NO passwords stored)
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

-- 7. CUSTOMERS (user_id nullable for admin-added walk-ins until explicitly linked)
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
  deposit_balance_paise  INTEGER NOT NULL DEFAULT 0,
  status                 TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);
CREATE INDEX idx_customers_supplier_status ON customers(supplier_id, status, name);
CREATE INDEX idx_customers_supplier_mobile ON customers(supplier_id, mobile);
CREATE INDEX idx_customers_supplier_email  ON customers(supplier_id, lower(email)) WHERE email IS NOT NULL;

-- 8. DELIVERY STAFF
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

-- 9. STAFF SERVICE AREAS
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
  start_date          TEXT NOT NULL,
  unit_price_paise    INTEGER NOT NULL CHECK (unit_price_paise > 0),
  weekly_amount_paise INTEGER NOT NULL CHECK (weekly_amount_paise > 0),
  status              TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Paused', 'Cancelled')),
  next_delivery_date  TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX idx_subs_supplier_status ON subscriptions(supplier_id, status);
CREATE INDEX idx_subs_customer ON subscriptions(customer_id, status);

-- 11. SUBSCRIPTION DELIVERY DAYS
CREATE TABLE subscription_delivery_days (
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  day_of_week     TEXT NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')),
  PRIMARY KEY (subscription_id, day_of_week)
);

-- 12. ORDERS
CREATE TABLE orders (
  id                      TEXT PRIMARY KEY,
  order_code              TEXT NOT NULL,
  supplier_id             TEXT NOT NULL REFERENCES suppliers(id),
  customer_id             TEXT NOT NULL REFERENCES customers(id),
  order_type              TEXT NOT NULL CHECK (order_type IN ('ONE_TIME', 'SUBSCRIPTION')),
  subscription_id         TEXT REFERENCES subscriptions(id),
  scheduled_delivery_id   TEXT UNIQUE,
  quantity                INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  unit_price_paise        INTEGER NOT NULL CHECK (unit_price_paise > 0),
  total_amount_paise      INTEGER NOT NULL CHECK (total_amount_paise = quantity * unit_price_paise),
  delivery_date           TEXT NOT NULL,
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
  version                 INTEGER NOT NULL DEFAULT 1,
  created_by_user_id      TEXT REFERENCES users(id),
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  UNIQUE (supplier_id, order_code)
);
CREATE INDEX idx_orders_supplier_date_status ON orders(supplier_id, delivery_date, status);
CREATE INDEX idx_orders_supplier_status_created ON orders(supplier_id, status, created_at DESC);
CREATE INDEX idx_orders_customer_created ON orders(customer_id, created_at DESC);
CREATE INDEX idx_orders_staff_date_status ON orders(assigned_staff_id, delivery_date, status) WHERE assigned_staff_id IS NOT NULL;

-- 13. SCHEDULED DELIVERIES
CREATE TABLE scheduled_deliveries (
  id              TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  supplier_id     TEXT NOT NULL REFERENCES suppliers(id),
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  scheduled_date  TEXT NOT NULL,
  slot_id         TEXT NOT NULL REFERENCES delivery_slots(id),
  quantity        INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  order_id        TEXT UNIQUE REFERENCES orders(id),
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

-- 15. PAYMENTS
CREATE TABLE payments (
  id                  TEXT PRIMARY KEY,
  payment_code        TEXT NOT NULL,
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  customer_id         TEXT NOT NULL REFERENCES customers(id),
  order_id            TEXT REFERENCES orders(id),
  subscription_id     TEXT REFERENCES subscriptions(id),
  billing_period      TEXT NOT NULL,
  amount_due_paise    INTEGER NOT NULL CHECK (amount_due_paise >= 0),
  amount_paid_paise   INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
  outstanding_paise   INTEGER NOT NULL CHECK (outstanding_paise >= 0),
  credit_paise        INTEGER NOT NULL DEFAULT 0 CHECK (credit_paise >= 0),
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

-- 16. PAYMENT ENTRIES (Append-only Cash / Manual UPI / Refund / Rider-Report ledger)
CREATE TABLE payment_entries (
  id                  TEXT PRIMARY KEY,
  payment_id          TEXT NOT NULL REFERENCES payments(id),
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  customer_id         TEXT NOT NULL REFERENCES customers(id),
  entry_type          TEXT NOT NULL CHECK (entry_type IN ('PAYMENT', 'REFUND', 'CREDIT_ADJUSTMENT')),
  amount_paise        INTEGER NOT NULL CHECK (amount_paise > 0),
  method              TEXT NOT NULL CHECK (method IN ('Cash', 'UPI', 'Bank Transfer', 'Adjustment')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('Pending Verification', 'Verified', 'Rejected')),
  upi_utr_ref         TEXT,
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id),
  verified_by_user_id TEXT REFERENCES users(id),
  verified_at         TEXT,
  rejection_reason    TEXT,
  note                TEXT,
  idempotency_key     TEXT,
  created_at          TEXT NOT NULL,
  UNIQUE (supplier_id, upi_utr_ref),
  UNIQUE (supplier_id, idempotency_key)
);
CREATE INDEX idx_payment_entries_payment ON payment_entries(payment_id, created_at DESC);
CREATE INDEX idx_payment_entries_pending ON payment_entries(supplier_id, verification_status, created_at DESC);

-- 17. DEPOSIT LEDGER (Append-only security deposit ledger)
CREATE TABLE deposit_ledger (
  id                   TEXT PRIMARY KEY,
  supplier_id          TEXT NOT NULL REFERENCES suppliers(id),
  customer_id          TEXT NOT NULL REFERENCES customers(id),
  jar_id               TEXT,
  entry_type           TEXT NOT NULL CHECK (entry_type IN ('DEPOSIT_COLLECTED', 'DEPOSIT_REFUNDED', 'DAMAGE_DEDUCTION', 'DEPOSIT_ADJUSTMENT')),
  signed_delta_paise   INTEGER NOT NULL CHECK (signed_delta_paise != 0),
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

-- 18. JARS (SHA-256 hash of opaque QR token ONLY)
CREATE TABLE jars (
  id                    TEXT PRIMARY KEY,
  label_code            TEXT NOT NULL,
  qr_token_hash         TEXT NOT NULL UNIQUE,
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
  version               INTEGER NOT NULL DEFAULT 1,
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

-- 19. JAR ASSIGNMENTS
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

-- 20. ORDER JARS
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

-- 21. JAR MOVEMENTS (Immutable append-only state-transition event ledger)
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
                     'INSPECTION_PASSED',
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

-- 22. QR SCAN LOGS (Immutable audit of ALL scan attempts — including UNREGISTERED_JAR)
CREATE TABLE qr_scan_logs (
  id                  TEXT PRIMARY KEY,
  supplier_id         TEXT NOT NULL REFERENCES suppliers(id),
  jar_id              TEXT REFERENCES jars(id),
  order_id            TEXT REFERENCES orders(id),
  staff_id            TEXT REFERENCES delivery_staff(id),
  actor_user_id       TEXT NOT NULL REFERENCES users(id),
  scan_mode           TEXT NOT NULL CHECK (scan_mode IN ('DELIVER', 'COLLECT', 'LOOKUP')),
  code_sha256         TEXT NOT NULL,
  code_preview        TEXT NOT NULL,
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

-- 23. NOTIFICATIONS (Includes COLLECTION_REPORTED per DEC-06!)
CREATE TABLE notifications (
  id           TEXT PRIMARY KEY,
  supplier_id  TEXT NOT NULL REFERENCES suppliers(id),
  user_id      TEXT REFERENCES users(id),
  customer_id  TEXT REFERENCES customers(id),
  category     TEXT NOT NULL CHECK (category IN (
                 'DELIVERY_ISSUE',
                 'PICKUP_REQUEST',
                 'UPI_SUBMITTED',
                 'COLLECTION_REPORTED',
                 'ORDER_UPDATE',
                 'SYSTEM'
               )),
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
  action         TEXT NOT NULL,
  entity_type    TEXT NOT NULL,
  entity_id      TEXT NOT NULL,
  before_json    TEXT,
  after_json     TEXT,
  reason         TEXT,
  ip_hash        TEXT,
  request_id     TEXT NOT NULL,
  created_at     TEXT NOT NULL
);
CREATE INDEX idx_audit_supplier_time ON audit_logs(supplier_id, created_at DESC);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);

-- 25. IDEMPOTENCY KEYS
CREATE TABLE idempotency_keys (
  scope          TEXT NOT NULL,
  key            TEXT NOT NULL,
  actor_user_id  TEXT NOT NULL,
  request_hash   TEXT NOT NULL,
  status_code    INTEGER NOT NULL,
  response_json  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  expires_at     TEXT NOT NULL,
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

CREATE TRIGGER trg_payment_entries_no_delete BEFORE DELETE ON payment_entries
BEGIN SELECT RAISE(ABORT, 'payment_entries is append-only'); END;
CREATE TRIGGER trg_payment_entries_immutable_core BEFORE UPDATE ON payment_entries
WHEN NEW.amount_paise != OLD.amount_paise
  OR NEW.entry_type != OLD.entry_type
  OR NEW.method != OLD.method
  OR NEW.payment_id != OLD.payment_id
  OR NEW.supplier_id != OLD.supplier_id
  OR NEW.customer_id != OLD.customer_id
  OR COALESCE(NEW.upi_utr_ref, '') != COALESCE(OLD.upi_utr_ref, '')
  OR NEW.recorded_by_user_id != OLD.recorded_by_user_id
  OR OLD.verification_status != 'Pending Verification'
BEGIN SELECT RAISE(ABORT, 'payment_entries core fields are immutable'); END;
