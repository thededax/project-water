# 10 — User Roles, Permissions & Tenant Isolation (RBAC Matrix)

> **Document Metadata**
> - **Date:** 2026-12-28
> - **Author:** Agent 04 — Product Strategist & Business Analyst
> - **Enforcement Principle:** **Server-Side Only (Cloudflare Pages Functions + D1).** Client-side route guards and hidden buttons are UX conveniences ONLY — never security boundaries.
> - **Supersedes:** Retired [firestore.rules](file:///home/thededax/Documents/project%20water/firestore.rules) (contained 5+ critical vulnerabilities — see §7) and client-only checks in `src/services/demoStore.ts:179-197`.
> - **Auth Identity Source:** Firebase Authentication (**Spark plan: Email/Password + Google Sign-In ONLY**). Role and tenant bindings live authoritatively in **Cloudflare D1 `users` table** — never trusted from client request bodies, `sessionStorage`, `localStorage`, or unverified claims.

---

## 1. Role Definitions & `SUPER_ADMIN` Justification

### 1.1 Pilot Active Roles (3 Authenticated + 1 Unauthenticated)

| Role Code | Who They Are | Portal Route | Tenant Scope |
|---|---|---|---|
| `GUEST` *(unauthenticated)* | Prospective Bhagalpur customer visiting landing page | `/`, `/login` | Public non-PII catalog of active pilot supplier only |
| `CUSTOMER` | Household, PG/student, coaching centre, office, or shop buying 20L jars | `/app/**` | Strictly own `customer_id` within `supplier_id` |
| `DELIVERY_STAFF` | Supplier's delivery rider (e-rickshaw / bike / van) | `/staff/**` | Strictly own `staff_id` & assigned orders/custody jars within `supplier_id` |
| `SUPPLIER_ADMIN` | Water plant owner / designated office manager | `/admin/**` | Full operations strictly within their own `supplier_id` |

### 1.2 Explicit Decision on `SUPER_ADMIN` for Single-Supplier Pilot

**Decision: DEFER `SUPER_ADMIN` Web Portal & UI. Keep a minimal CLI-only `PLATFORM_OPERATOR` procedure for Pilot.**

| Question | Assessment |
|---|---|
| Is a `SUPER_ADMIN` UI needed for **1 supplier** in Bhagalpur? | **NO.** Building a separate multi-tenant admin portal, impersonation controls, supplier approval workflows, and billing switches adds attack surface and dev time with zero pilot value. |
| Who creates/provisions Supplier #1 and its first `SUPPLIER_ADMIN` account? | The founder/operator runs a **one-time idempotent seed/bootstrap SQL script** via `wrangler d1 execute` (documented runbook), binding the verified plant owner's email to `users.role = 'SUPPLIER_ADMIN'` and `supplier_id`. |
| What about multi-supplier readiness later? | Keep `supplier_id NOT NULL` on every tenant table and allow `'SUPER_ADMIN'` as a reserved enum value (inactive in API routing during pilot — **no API endpoint grants it over HTTP**!). When Supplier #2 signs, enable the `SUPER_ADMIN` portal behind strict MFA/allowlist without rewriting D1. |
| Can the founder impersonate users in production? | **NO** for Pilot MVP (avoids silent audit tampering). Support debugging happens via read-only operator D1 inspection and explicit `audit_logs` checks. |

---

## 2. Role Hierarchy & Security Invariants

Roles are **strictly non-hierarchical for privacy** — except that `SUPPLIER_ADMIN` manages operations within their `supplier_id`:

1. **Zero Self-Promotion:** Public onboarding (`POST /api/customers/onboard`) hardcodes `role = 'CUSTOMER'` and derives `supplier_id` from the server's active pilot config. Any client payload sending `role`, `supplierId`, `customerId`, `staffId`, or `depositPaid` is **rejected (`400`) or ignored by strict Zod allowlist**.
2. **Pre-Bound Privileged Accounts:** `SUPPLIER_ADMIN` and `DELIVERY_STAFF` roles can **only** be granted by pre-inserting their verified email in D1 (`users` row created by CLI bootstrap for `SUPPLIER_ADMIN`, or by `SUPPLIER_ADMIN` via `POST /api/admin/staff` for `DELIVERY_STAFF`). Signing in with Firebase Auth Email/Password or Google binds `firebase_uid` to that pre-created row **only when `email_verified === true`** (or matched first-time password email — security nuance detailed by Agent 07 in `18_SECURITY_AND_PERMISSION_MODEL.md`).
3. **Cross-Tenant Invisibility (`404`, not `403`):** Whenever an actor requests a resource ID belonging to another `supplier_id`, another `customer_id`, or an unassigned `staff_id`, return **`404 NOT_FOUND`** so attackers cannot enumerate valid IDs across tenants.
4. **Immediate Revocation:** Setting `users.status = 'Inactive'` in D1 **immediately blocks** all subsequent API calls (`403 ACCOUNT_DISABLED`), even if the Firebase ID token hasn't expired yet (checked on every authenticated request via D1 lookup).
5. **No Automatic Unverified Mobile Account Linking:** Walk-in customers added manually by `SUPPLIER_ADMIN` (`user_id = NULL`) are **never** auto-claimed by a new user typing the same mobile number (mobile is not OTP-verified!). Linking happens only via explicit verified email match or Admin action (`MVP-18`).

---

## 3. Formal RBAC Action / Resource Permission Matrix

**Legend:**
- `✅ ALLOW` — Allowed unconditionally (still validated by business rules & `supplier_id` scope)
- `🔒 OWN` — Allowed **only** on records owned by/assigned to the caller (`customer_id === caller.customerId` OR `staff_id === caller.staffId`)
- `🏢 TENANT` — Allowed **only** within caller's `supplier_id`
- `⚙️ CLI` — Allowed **only** via operator `wrangler d1 execute` runbook (no HTTP endpoint in Pilot)
- `❌ DENY` — Strictly forbidden (returns `403` or `404` for cross-resource IDs)

### 3.1 Auth, Users & Tenant Configuration

| Resource / Action | `GUEST` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` | `PLATFORM_OP` *(CLI)* |
|---|---|---|---|---|---|
| View public catalog (name, FSSAI, ₹price, deposit, areas, slots) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ⚙️ CLI |
| Check locality / PIN serviceability | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ⚙️ CLI |
| Authenticate via Firebase Email/Pass or Google | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | — |
| Read own session/profile (`GET /api/auth/me`) | ❌ DENY | 🔒 OWN | 🔒 OWN | 🔒 OWN | — |
| Self-onboard as `CUSTOMER` | ❌ *(needs JWT)* | 🔒 OWN *(once)* | ❌ DENY | ❌ DENY | — |
| Edit own customer profile / address / landmark / mobile | ❌ DENY | 🔒 OWN *(allowlist)* | ❌ DENY | 🏢 TENANT | ⚙️ CLI |
| Provision / create new Supplier tenant | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | ⚙️ CLI |
| Provision / deactivate `SUPPLIER_ADMIN` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | ⚙️ CLI |
| Edit supplier settings (FSSAI, phone, UPI ID, deposit policy) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT | ⚙️ CLI |
| Edit product `unit_price` / `deposit_per_jar` *(new orders only)* | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT | ⚙️ CLI |
| Create / toggle `service_areas` & `delivery_slots` | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT | ⚙️ CLI |
| View Supplier Overview KPIs & analytics charts | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT | ⚙️ CLI |

### 3.2 Customers & Delivery Staff Management

| Resource / Action | `GUEST` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` |
|---|---|---|---|---|
| List / search all customers | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| View customer full 4-tab profile (orders, jars, payments, subs) | ❌ DENY | 🔒 OWN *(via `/app`)* | ❌ DENY | 🏢 TENANT |
| View minimal assigned delivery contact (`name`, `mobile`, `address`, `landmark`, `maps_link`) | ❌ DENY | 🔒 OWN | 🔒 OWN *(assigned orders only)* | 🏢 TENANT |
| Add manual walk-in customer (`user_id = NULL`) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Link walk-in customer to Firebase account | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Deactivate / reactivate customer | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| List / add / edit / deactivate `DELIVERY_STAFF` | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(custody check on deactivate)* |
| View own staff profile & jars in own custody | ❌ DENY | ❌ DENY | 🔒 OWN | 🏢 TENANT |
| View another staff member's profile / custody / history | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |

### 3.3 Orders & Subscriptions

| Resource / Action | `GUEST` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` |
|---|---|---|---|---|
| Place one-time order *(server-computed price!)* | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT *(for customer)* |
| List / view orders | ❌ DENY | 🔒 OWN | 🔒 OWN *(assigned)* | 🏢 TENANT |
| Cancel `Pending` / `Accepted` order | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT |
| Accept / Reject / Mark `Preparing` order | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Assign / Unassign staff & jars *(capped `<= qty`)* | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Start delivery (`Out for Delivery` + `delivery_started_at`) | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned)* | 🏢 TENANT |
| Complete delivery *(strict full-jar scan gate)* | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned)* | 🏢 TENANT |
| Complete delivery with Admin Exception *(mandatory reason)* | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(audited)* |
| Report delivery issue / mark `Delivery Failed` | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned)* | 🏢 TENANT |
| Create / Edit / Pause / Resume / Cancel subscription | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT |
| Skip single upcoming `scheduled_delivery` | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT |
| Trigger idempotent subscription → order materialization | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(+ internal throttled hook)* |

### 3.4 Smart QR Jar Inventory & Lifecycle

| Resource / Action | `GUEST` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` |
|---|---|---|---|---|
| View full jar inventory & 10-state counts | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| View own custody jars & `SUCCESS` movement history | ❌ DENY | 🔒 OWN | 🔒 OWN *(custody)* | 🏢 TENANT |
| Mark `WITH_CUSTOMER` jar as `EMPTY_AWAITING_COLLECTION` | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT |
| Register new jar(s) & generate CSPRNG opaque QR token | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Reissue QR token (damaged/lost sticker) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Print / download QR label | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Scan/enter **Full Jar Delivery** (`→ WITH_CUSTOMER`) | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned order)* | 🏢 TENANT |
| Scan/enter **Empty Jar Collection** (`→ ASSIGNED_TO_DELIVERY_STAFF`) | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned order)* | 🏢 TENANT |
| Plant Check-In (`RETURNED_TO_PLANT` → `UNDER_INSPECTION` → `AVAILABLE_AT_PLANT`) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Mark jar `DAMAGED` / `MISSING` / `RETIRED` *(reason required)* | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| View `qr_scan_logs` (incl. `UNREGISTERED_JAR` & failures) | ❌ DENY | ❌ DENY | ❌ DENY *(own last feedback only)* | 🏢 TENANT |
| Delete or mutate historical `jar_movements` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ **IMMUTABLE** |

### 3.5 Payments, Deposits, Notifications, Audit & Exports

| Resource / Action | `GUEST` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` |
|---|---|---|---|---|
| View own order-level payment history + `entries[]` + deposit balance | ❌ DENY | 🔒 OWN | ❌ DENY | 🏢 TENANT |
| View order `payment_status` / COD amount due *for assigned order only* | ❌ DENY | 🔒 OWN | 🔒 OWN *(assigned order)* | 🏢 TENANT |
| View supplier total revenue / full payment DB / profit | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Submit unconfirmed rider cash/UPI collection report | ❌ DENY | ❌ DENY | 🔒 OWN *(assigned order)* | 🏢 TENANT |
| Confirm/Reject rider report & post `payment_entries` | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Record full / partial payment (`amount <= outstanding`) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |
| Void / cancel unpaid payment record | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(audited)* |
| Record append-only deposit collect / refund / damage-forfeit | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(audited)* |
| Mark payment `Paid` directly without ledger entry | ❌ DENY | ❌ DENY | ❌ DENY | ❌ **IMMUTABLE RULE** |
| Edit or delete existing `payment_entries` / `deposit_ledger` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ **IMMUTABLE** |
| View / mark read own notifications | ❌ DENY | 🔒 OWN | 🔒 OWN | 🏢 TENANT *(ops inbox)* |
| View `audit_logs` | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT *(read-only)* |
| Delete or edit `audit_logs` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ **IMMUTABLE** |
| Export CSV (Orders / Payments / Customers / Jars, ≤92 days) | ❌ DENY | ❌ DENY | ❌ DENY | 🏢 TENANT |

---

## 4. Field-Level Write Allowlists (Mass-Assignment Protection)

Every `POST` / `PATCH` endpoint must parse strictly through Zod (`.strict()` or explicit field picking) — never spreading `await req.json()` into SQL:

| Endpoint | Explicitly Allowed Client Fields | Explicitly Forbidden / Server-Derived Fields |
|---|---|---|
| `POST /api/customers/onboard` | `name`, `mobile`, `service_area_id`, `address_line`, `landmark`, `default_instructions`, `maps_link` | `role`, `supplier_id`, `customer_id`, `user_id`, `deposit_paid`, `status` |
| `PATCH /api/customers/me` | `name`, `mobile`, `service_area_id`, `address_line`, `landmark`, `default_instructions`, `maps_link` | `role`, `supplier_id`, `customer_id`, `deposit_paid`, `status`, `email` |
| `POST /api/orders` | `product_id`, `quantity`, `expected_empty_jars`, `delivery_date`, `slot_id`, `payment_preference`, `instructions`, `idempotency_key` | `unit_price`, `total_amount`, `status`, `payment_status`, `assigned_staff_id`, `supplier_id`, `customer_id` |
| `POST /api/subscriptions` / `PATCH` | `product_id`, `cans_per_delivery`, `delivery_days`, `slot_id`, `start_date`, `idempotency_key` | `unit_price`, `weekly_amount`, `status` *(use action endpoints)*, `supplier_id`, `customer_id` |
| `POST /api/staff/orders/:id/scan-*` | `code` (QR token or Jar ID), `idempotency_key`, `scanned_at_client` | `supplier_id`, `staff_id`, `customer_id`, `jar_status`, `previous_status`, `verification_result` |
| `POST /api/admin/payments/:id/entries` | `amount`, `method`, `reference_no`, `note`, `idempotency_key` | `amount_paid`, `outstanding_amount`, `status`, `recorded_by` *(server derives)* |

---

## 5. Tenant Isolation & D1 Query Predicate Rules

Every single D1 query executed in Cloudflare Pages Functions MUST bind `authContext.supplierId` (and actor ID where applicable) as parameterized SQL `?` arguments:

```sql
-- CUSTOMER read/write pattern (never omit customer_id OR supplier_id!)
SELECT * FROM orders
WHERE id = ?1 AND supplier_id = ?2 AND customer_id = ?3;

-- DELIVERY_STAFF read/write pattern (strictly assigned orders only!)
SELECT * FROM orders
WHERE id = ?1 AND supplier_id = ?2 AND assigned_staff_id = ?3;

-- SUPPLIER_ADMIN read/write pattern (never omit supplier_id!)
SELECT * FROM customers
WHERE id = ?1 AND supplier_id = ?2;

-- Conditional atomic jar state transition (prevents race/double-scan!)
UPDATE jars
SET status = ?1, current_customer_id = ?2, current_order_id = ?3,
    current_staff_id = ?4, last_movement_at = ?5, updated_at = ?5
WHERE id = ?6 AND supplier_id = ?7 AND status = ?8;
-- Require meta.changes === 1 inside db.batch(); else abort/conflict 409!
```

> **Note for Future Multi-Supplier Expansion:** Because `supplier_id` is **mandatory in every WHERE clause and composite index** from Day 1, adding Supplier #2 later requires zero table redesign and zero retrofit security audit.

---

## 6. Account Lifecycle: Provisioning, Binding & Revocation

| Role | Provisioning Path | Deactivation / Revocation |
|---|---|---|
| **`CUSTOMER`** | Self-service via Firebase Auth (Google / Email) → `POST /api/customers/onboard` (atomic `users` + `customers`). **OR** Walk-in created by `SUPPLIER_ADMIN` (`user_id = NULL`), later linked by verified email via Admin action. | Admin sets `customers.status='Inactive'` / `users.status='Inactive'`; future orders blocked immediately while preserving historical ledger & jar custody audit. |
| **`DELIVERY_STAFF`** | `SUPPLIER_ADMIN` creates rider via `POST /api/admin/staff` with verified login email → pre-creates `users` row (`role='DELIVERY_STAFF'`, `firebase_uid=NULL`, `supplier_id=admin.supplierId`). Rider signs in via Firebase Auth matching that email → server binds `firebase_uid` once. | Admin checks custody jars (warning if `> 0`) → sets `delivery_staff.status='Inactive'` + `users.status='Inactive'` → next API call immediately returns `403`. |
| **`SUPPLIER_ADMIN`** | Founder runs one-time operator SQL script via `wrangler d1 execute` inserting `suppliers` + pre-bound `users` (`role='SUPPLIER_ADMIN'`, verified owner email). | Operator updates `users.status='Inactive'` via `wrangler d1 execute` (no HTTP self-delete or peer-admin escalation in Pilot). |

---

## 7. Closure of Retired `firestore.rules` Vulnerabilities

| Old Flaw (`firestore.rules`) | Severity | How Pilot RBAC Eliminates It |
|---|---|---|
| `/users/{uid}` `create` allowed setting arbitrary `customerId` / `supplierId` (line 26) | **CRITICAL** | Server ignores client IDs; creates new `customer_id` + hardcodes `role='CUSTOMER'` & pilot `supplier_id` |
| `SUPPLIER_ADMIN` read `/users` lacked `sameSupplier` check (line 25) | **HIGH** | Every admin query binds `AND supplier_id = auth.supplierId` |
| `/customers` allowed any user to create or edit `depositPaid` / `status` (lines 40–42) | **CRITICAL** | `PATCH /api/customers/me` uses strict allowlist; `deposit_paid` only derived from immutable `deposit_ledger` |
| `/orders` allowed customer price/status tampering & staff arbitrary edits (lines 56–59) | **CRITICAL** | Server computes price from D1; strict per-role action endpoints (`cancel`, `start`, `complete`) |
| `/subscriptions` granted unrestricted write/delete/price edits (lines 63–66) | **HIGH** | Action-based endpoints only; no DELETE endpoint; server computes `weekly_amount` |
| `DELIVERY_STAFF` could forge arbitrary `jarTransactions` (lines 96–97) | **HIGH** | Zero direct insert endpoint; `jar_movements` created **only** inside atomic server scan/transition batch |

---

## 8. Security & Negative-Test Checklist (Mandatory Before Pilot Go-Live)

1. **Unauthenticated Access:** Every `/api/**` route except `/api/public/**` returns `401` with no/expired/tampered JWT.
2. **Privilege Escalation:** `CUSTOMER` calling `/api/admin/**` or `/api/staff/**` returns `403`. `DELIVERY_STAFF` calling `/api/admin/**` returns `403`.
3. **Role Self-Promotion:** `POST /api/customers/onboard` containing `{ "role": "SUPPLIER_ADMIN" }` fails or ignores and creates `CUSTOMER`.
4. **Customer Hijack / IDOR:** Customer A calling `GET /api/orders/<CustomerB_orderId>` or `POST /api/customer/jars/<CustomerB_jarId>/mark-empty` returns `404`.
5. **Staff Isolation:** Staff A calling `GET/POST` on an order assigned to Staff B returns `404`. Staff A cannot view supplier revenue/KPIs (`403`).
6. **Cross-Tenant Isolation:** Seed a dummy Supplier B in test DB; verify Supplier A Admin cannot read/modify/assign Supplier B's customers, orders, jars, staff, or payments (`404` on every resource).
7. **Field Tampering:** Order create with `unitPrice: 1, paymentStatus: 'Paid'` computes real D1 price & stores `Pending`. Payment entry with `amount > outstanding` returns `400`.
8. **Revocation:** Deactivated `DELIVERY_STAFF` or `CUSTOMER` reusing an unexpired valid Firebase JWT immediately gets `403 ACCOUNT_DISABLED`.
9. **Immutability:** Verify no HTTP endpoint exists to `PUT`/`PATCH`/`DELETE` rows in `jar_movements`, `qr_scan_logs`, `payment_entries`, `deposit_ledger`, or `audit_logs`.
10. **Walk-In Hijack Protection:** New Firebase user registering with a walk-in customer's mobile number does **not** gain access to that customer's history/deposit.
