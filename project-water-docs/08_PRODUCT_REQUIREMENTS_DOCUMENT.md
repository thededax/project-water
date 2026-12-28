# 08 — Product Requirements Document (PRD): Project Water (Pilot MVP)

> **Document Metadata**
> - **Status:** Pilot MVP Baseline Specification (docs only — no source code modified)
> - **Date:** 2026-12-28
> - **Author:** Agent 04 — Product Strategist & Business Analyst
> - **Internal Codename:** Project Water *(existing prototype UI label: "Organise Water"; customer-facing brand decision tracked separately in `11_BRAND_STRATEGY.md`)*
> - **Initial Pilot Market:** Bhagalpur, Bihar, India (BMC 51 wards; initial dense focus on 1–2 clusters such as **Adampur / Tilkamanjhi** and **Bhikhanpur / Khanjarpur**)
> - **Supersedes:** [PRODUCT_REQUIREMENTS.md](file:///home/thededax/Documents/project%20water/PRODUCT_REQUIREMENTS.md) (Demo MVP) and outdated backend claims in [MVP_IMPLEMENTATION_PLAN.md](file:///home/thededax/Documents/project%20water/MVP_IMPLEMENTATION_PLAN.md)
> - **Hard Technical Constraint:** **STRICT ₹0 recurring infrastructure, NO payment card / billing account** — Cloudflare Pages + Cloudflare Pages Functions (Workers runtime) + Cloudflare D1 (SQLite) + Firebase Authentication (**Spark plan: Email/Password + Google Sign-In ONLY**). No Phone/SMS OTP, no Firestore, no Firebase Cloud Functions, no Cloud Storage, no paid Payment Gateway, no paid WhatsApp Cloud API, no `firebase-admin`.

---

## 0. Executive Summary & Strategic Grounding

**Project Water** is a mobile-first 20-litre drinking water jar delivery, weekly subscription, and **serialized per-jar QR asset tracking** platform built for Tier-2 Indian realities in Bhagalpur, Bihar.

Live audit and market research ([01_EXISTING_PROJECT_AUDIT.md](file:///home/thededax/Documents/project%20water/project-water-docs/01_EXISTING_PROJECT_AUDIT.md), [05_COMPETITOR_ANALYSIS.md](file:///home/thededax/Documents/project%20water/project-water-docs/05_COMPETITOR_ANALYSIS.md), [06_BHAGALPUR_MARKET_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/06_BHAGALPUR_MARKET_RESEARCH.md), [07_COMPETITIVE_FEATURE_MATRIX.md](file:///home/thededax/Documents/project%20water/project-water-docs/07_COMPETITIVE_FEATURE_MATRIX.md)) confirm three decisive facts:

1. **The existing repository is a clean client-side prototype with zero live backend.** All 17 collections sit in browser `localStorage`, `src/lib/firebase.ts` is unused, `AuthScreen.tsx:87` misleadingly says `"Firebase Connected"`, and 16 concrete logic/security defects exist (including `ORD-1005` over-reservation, silent overpayment capping, unlogged unknown QR scans, customer/admin jar count mismatch, and non-materializing `scheduledDeliveries`).
2. **A clear white-space wedge exists in India's 20L water market.** Supplier apps (Jal Yantra, PaniHisab, PurePani, SETU, WaterKard) track jar *quantities* (or household QRs), **not** serialized individual jar lifecycles (`JAR-xxxxxx` → opaque QR token → strict state machine + manual fallback). National D2C brand Bisleri@Doorstep suffers poor execution (~2.0–2.3★ reviews) driven by missed drops, forced prepayment, high price (~₹100/jar), extra fees, and wallet-trapped refunds.
3. **Bhagalpur's structural demand is real, but street economics are razor-thin.** Groundwater TDS/hardness/arsenic/fluoride challenges drive steady jar consumption across ~601K projected city residents, universities (TMBU, BAU Sabour, IIIT Bhagalpur), coaching hubs (Bhikhanpur/Khanjarpur), and households. Indicative local web ranges are **₹30–₹60/jar refill**, **₹150–₹300 deposit**, and **₹100–₹150 empty jar CapEx** — exact figures **must be field-verified** with 5–8 Bhagalpur plants before launch.

> **Epistemic Rule:** Prototype demo defaults (`₹40/can`, `₹150 deposit`, 3 slots `Morning/Afternoon/Evening`) are treated as **configurable pilot assumptions** stored in D1 (`products`, `suppliers`, `delivery_slots`), never hardcoded as immutable facts.

---

## 1. Product Model Decision & Reasoning

We evaluated four candidate operating models for Bhagalpur Pilot Launch:

| Criterion | Option A: Pure Multi-Vendor Marketplace *(Difwa-style)* | Option B: Centralized Dark-Store / Own Fleet *(Wateriia-style)* | Option C: Pure B2B Supplier SaaS *(Jal Yantra / PaniHisab)* | **Option D: Single-Supplier Pilot, Multi-Tenant-Ready Hybrid *(CHOSEN)*** |
|---|---|---|---|---|
| **Cold-Start Risk** | **High** — needs simultaneous onboarding of multiple plants + consumers + riders | **High** — capital-intensive plant/warehouse lease + full fleet payroll | **Low–Medium** — needs one plant owner willing to change habits | **Lowest** — onboard **1 trusted Bhagalpur plant** and migrate/acquire its first 50–150 households, PGs & coaching rooms |
| **Margin Feasibility on ₹30–₹60 Jars** | **Weak** — marketplace commissions squeeze thin local margins | **CapEx Heavy** — requires upfront jar/vehicle/dark-store investment | **Hard Early** — PaniHisab anchors at ₹99/mo & SETU markets "free entry"; skeptical plants won't pay before seeing proof | **Strong** — proves jar-loss savings (each saved ₹100–₹150 jar matters!) + repeat weekly order lift before setting SaaS/revenue-share pricing |
| **Operational Reliability Control** | **Low** — fragmented fulfillment ruins trust (Bisleri/marketplace trap) | **High** — full vertical control | **Low** — consumer has zero ordering portal or delivery accountability | **High** — tight owner + rider + customer feedback loop in 1–2 dense localities |
| **₹0 Infrastructure Fit** | **Poor** — needs search, vendor payouts, disputes, discovery SEO, OTP | **Neutral** — software is small, ops CapEx is huge | **Good** — simple CRUD | **Excellent** — fits comfortably inside Cloudflare Pages + Functions + D1 + Firebase Spark free tiers |
| **Customer Experience Advantage** | Fragmented pricing/deposit rules per vendor | Great UX, too expensive for Tier-2 | **None** (supplier-only register) | **Full consumer self-ordering + weekly subscriptions + transparent jar passbook + human WhatsApp support** |
| **Future Expansion Path** | Already complex from Day 1 | Hard to scale city-by-city | Hard to add consumer marketplace later | **Clean** — every table carries `supplier_id` from Day 1; adding Supplier #2 later requires UI/onboarding, **zero D1 schema rewrite** |

### Final Product Model Decision
**Adopt Option D — Single-Supplier Pilot, Multi-Tenant-Ready Hybrid.**

- **Day 1 Reality (Pilot):** One verified Bhagalpur partner supplier (with valid 14-digit FSSAI license verified offline by founder) serving 1–2 dense zones (e.g., Tilkamanjhi/Adampur + Bhikhanpur/Khanjarpur) across Households, PGs/Students, Coaching Centres, and Offices.
- **Data Architecture Guarantee:** Every tenant-scoped D1 table (`users` binding, `customers`, `delivery_staff`, `service_areas`, `delivery_slots`, `products`, `orders`, `subscriptions`, `scheduled_deliveries`, `payments`, `jars`, `jar_movements`, `qr_scan_logs`, `notifications`, `audit_logs`, `system_settings`) includes `supplier_id NOT NULL` enforced on every query and mutation.
- **Commercial Posture During Pilot:** ₹0 software infra; focus on proving repeat weekly subscriptions, delivery reliability, and empty-jar loss reduction. Do **not** prematurely build marketplace comparison UIs, commissions, split payouts, or multi-vendor discovery.

---

## 2. Core Product Principles & Compliance Guardrails

1. **Anti-Bisleri Trust Model:** No forced prepaid wallets, no locked refunds, no hidden "platform/service fee", no drip pricing. Support **Cash on Delivery (COD)**, **Manual UPI** (direct to supplier UPI ID/QR, verified by admin), **partial payments** via strict append-only ledger, and a transparent refundable jar deposit policy.
2. **CCPA Dark Patterns (2023) & AI-Slop Compliance ([21_AI_SLOP_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/21_AI_SLOP_RESEARCH.md)):**
   - Every `₹` price, quantity calculation, and refundable deposit (`₹150/jar` or supplier-configured amount) is disclosed **upfront before login/checkout** — never added silently at the last step.
   - Weekly subscriptions show exact formula (`cans × days × ₹unitPrice = ₹weeklyTotal`), delivery schedule, and clear pause/resume/cancel rules. Zero hidden auto-debit, zero fake urgency, zero fabricated reviews/testimonials, zero hardcoded charts.
   - Operational screens use solid, flat, high-contrast surfaces, `tabular-nums` on every rupee amount, count, date, and ID, and plain English ready for future Hindi/Hinglish localization.
3. **Serialized Per-Jar QR Wedge + Real-World Fallback:**
   - Every jar receives a permanent `jar_id` (e.g., `JAR-000001`) and an **opaque, cryptographically random QR token** (stored hashed in D1 — **never** embedding `jar_id` or sequential formulas).
   - Because budget Android cameras struggle in low light and stickers get wet/scratched, **manual Jar ID / short code entry fallback** is a first-class workflow.
4. **Honest Offline & Sync Behaviour:**
   - No paid sync engine; for Delivery Staff operating in basements/narrow Tatarpur/Khanjarpur lanes, failed network scans queue safely with a client-generated `idempotency_key` and an **unmistakable `"Pending Sync — Not Saved on Server"` status badge**. Never claim `"Delivered"` or `"Synced"` until Cloudflare D1 confirms HTTP 200.
5. **Zero-Cost WhatsApp-Assisted Workflows:**
   - No paid Meta WhatsApp Business Cloud API in pilot. Support contact, payment reminders, and order inquiries use free `wa.me/<phone>?text=<urlEncodedMessage>` deep links and `tel:` tap-to-call links.
6. **Zero Demo Leakage in Production:**
   - Production builds must **strip** quick role-switch buttons, hardcoded `Demo@1234` credentials, quick-pick QR test chips, `"Demo Reset"`, and misleading `"Firebase Connected"` banners. Seed/demo mode may exist only in local dev / staging clearly flagged with `"DEMO DATA"`.

---

## 3. Detailed Functional Specifications (Pilot MVP — 26 Features)

Each MVP feature (`MVP-01` through `MVP-26`) specifies all 10 required dimensions. Exact D1 table names and API contracts will be finalized by Agent 07 (`16_DATABASE_SCHEMA_AND_ERD.md`, `17_API_AND_DATA_FLOW_SPECIFICATION.md`), and exact UI routes/wireframes by Agent 06 (`13_UX_ARCHITECTURE.md`, `14_USER_JOURNEYS_AND_WIREFRAMES.md`).

---

### Domain A — Public Entry, Authentication & Onboarding

#### `MVP-01` — Public Utility Landing & Locality Serviceability Check
- **User:** Unauthenticated Bhagalpur resident / PG student / coaching operator / shopkeeper.
- **Problem:** Current prototype dumps visitors straight onto a Demo Login card (`src/App.tsx:44-46`) with no upfront price, deposit disclosure, locality check, or supplier FSSAI trust cue.
- **Expected Behaviour:** Lightweight mobile-first page showing plain utility value proposition, active supplier name & FSSAI license number, upfront per-jar price (`₹unitPrice / 20L jar`), refundable deposit policy (`₹deposit / jar` if no empty swap), delivery slot windows, interactive Bhagalpur locality/PIN check against active `service_areas`, and clear `Sign In` / `Get Started` CTAs plus free `wa.me/` & `tel:` support links.
- **User Flow:** Visit `/` → see price, deposit, slots, FSSAI info → pick/type Bhagalpur locality or PIN → see `"Serving <Locality>"` or `"Not serving yet — request on WhatsApp"` → click `Order / Sign In` (takes user to `/login` preserving selected locality in query/state).
- **Data Required:** Public projection of `suppliers` (name, city, phone, FSSAI license, status), active `products` (name, volume_litres, unit_price, deposit_per_jar), active `service_areas` (locality, pincode), active `delivery_slots` (label, time_range). **Zero PII or customer counts.**
- **Backend Operations:** `GET /api/public/catalog?supplier=<slug>` returning cached non-sensitive catalog projection; zero auth required. Cache-Control short TTL (e.g., 60s) to stay well within D1 read budget.
- **Permissions:** Public (`GUEST`), read-only.
- **Error Cases:** API timeout/offline → show clean retry state (never fake hardcoded ₹40 if DB disagrees); unsupported locality → honest `"Not yet serviceable"` + pre-filled `wa.me/` inquiry link; inactive supplier → `"Temporarily not accepting orders"` message.
- **Acceptance Criteria:** (1) Price, deposit, and slots render before login; (2) zero fake reviews, fake customer counts, or placeholder text; (3) locality check reflects live D1 `service_areas` (no hardcoded `BHAGALPUR_LOCALITIES` array); (4) loads cleanly on 360px mobile with primary CTA above fold.
- **Testing Requirements:** Unit test locality/PIN matcher; API test ensuring zero PII leaks; E2E check on 360px + 1440px viewports; AI-slop rubric check (items 1, 13, 14, 19, W4).

#### `MVP-02` — Authentication (Firebase Auth Spark: Email/Password + Google Sign-In)
- **User:** All authenticated roles (`CUSTOMER`, `DELIVERY_STAFF`, `SUPPLIER_ADMIN`).
- **Problem:** Prototype uses plaintext passwords (`Demo@1234`), spoofable `sessionStorage` user IDs, no real auth, and no Phone/SMS budget (strict ₹0 rule).
- **Expected Behaviour:** Users authenticate via Firebase Auth (Spark plan) using **Google Sign-In (1-tap recommended on Android)** OR **Email/Password** (plus Forgot Password email reset via Firebase). On every API call, client sends `Authorization: Bearer <Firebase ID Token>`. Server verifies signature via Google JWKS + Web Crypto API (`iss`, `aud`, `exp`, `iat`, `sub`), resolves authoritative user role & `supplier_id` from D1 — **never** trusting client-supplied role/user IDs.
- **User Flow:** Open `/login` → choose `Continue with Google` or Email/Password → Firebase issues ID token → client calls `GET /api/auth/me` → if registered in D1, route to role home (`/app`, `/staff`, `/admin`); if new Firebase user, route to `MVP-03` Onboarding Profile completion.
- **Data Required:** Firebase UID (`sub`), verified email, display name; D1 `users` record (`id`, `firebase_uid`, `email`, `role`, `supplier_id`, `customer_id`, `staff_id`, `status`). **No password column in D1.**
- **Backend Operations:** `GET /api/auth/me` (verifies JWT, returns profile/role/onboarding flag); `POST /api/auth/logout` (optional client token clear + audit log). JWKS cached in memory respecting `Cache-Control max-age`.
- **Permissions:** Valid Firebase JWT required. Disabled (`status = 'Inactive'`) accounts receive `403 ACCOUNT_DISABLED`.
- **Error Cases:** Expired token → automatic `getIdToken(true)` silent refresh + single retry; invalid/tampered JWT → `401`; popup blocked on mobile webview → fallback to `signInWithRedirect` or Email/Password; network error → show retry banner (do not wipe auth session blindly).
- **Acceptance Criteria:** (1) Changing `localStorage`/`sessionStorage` cannot elevate role or read another user's data; (2) zero plaintext passwords anywhere in repo or DB; (3) no Phone/SMS OTP UI or SDK calls; (4) `firebase/firestore` removed from bundle; (5) misleading `"Firebase Connected"` banner eliminated.
- **Testing Requirements:** Backend unit tests for JWT verification (valid, expired, wrong `aud`, wrong `iss`, bad signature, cached JWKS rotation); negative RBAC tests; E2E login/logout/refresh flows for all 3 roles + disabled account.

#### `MVP-03` — Customer Onboarding & Landmark-Friendly Address Profile
- **User:** Newly signed-in `CUSTOMER` (first login after Google/Email auth) and returning `CUSTOMER` editing profile.
- **Problem:** Existing `CustomerApp` has **no Profile/Address edit screen** (`CustomerApp.tsx:44`), no phone regex or email validation, and hardcodes Bhagalpur localities instead of reading `service_areas`.
- **Expected Behaviour:** Short, single-screen onboarding collecting: Full Name, 10-digit Indian Mobile Number (for delivery calls & WhatsApp — **not** SMS OTP verified!), Service Area/Locality dropdown (live from D1 `service_areas`), House/Flat/Shop Address, **Landmark** (required/prominent — e.g., *"Opposite Tilkamanjhi Chowk Petrol Pump, Near Gate 2"*), optional Delivery Note (e.g., *"Ring bell twice / leave at guard"*), and optional Google Maps share link/pin URL (plain text URL, **zero paid Maps API**). Returning customers can edit profile/address/landmark anytime from Profile.
- **User Flow:** Post-auth redirect to `/onboarding` (if no D1 `customers` record exists for `firebase_uid`) → fill fields → submit → server creates `users` (`role='CUSTOMER'`, server-forced!) + `customers` inside D1 `db.batch()` → redirect to `/app`. Later: `/app/profile` → edit & save.
- **Data Required:** `name`, `mobile` (`^[6-9]\d{9}$`), `locality_id` / `locality`, `pincode`, `address_line`, `landmark`, `default_instructions`, optional `maps_link` (validated `https://` allowlist), consent acknowledgement checkbox.
- **Backend Operations:** `POST /api/customers/onboard` (atomic `db.batch()`: inserts `users` with hardcoded `role='CUSTOMER'` + `supplier_id` from active pilot config + `customers` + `audit_logs`; rejects duplicate `firebase_uid` or hijacked `customer_id`). `PATCH /api/customers/me` (allowlist strictly limited to `name`, `mobile`, `address_line`, `landmark`, `service_area_id`, `default_instructions`, `maps_link` — **blocks** `deposit_paid`, `supplier_id`, `status`, `role`).
- **Permissions:** `CUSTOMER` (own record only).
- **Error Cases:** Invalid Indian mobile number → inline error; unserviceable locality → reject with WhatsApp request link; duplicate onboarding click → idempotent return of existing profile (`409` or `200` idempotent replay); malicious payload injecting `role: 'SUPPLIER_ADMIN'` or `deposit_paid: 5000` → silently stripped/rejected (`400`).
- **Acceptance Criteria:** (1) Customer cannot hijack an existing `customer_id` (fixes `firestore.rules:26` flaw); (2) profile edits persist across reloads & devices; (3) landmark is required and visibly shown on Delivery Staff order cards; (4) completed in <45 seconds on mobile.
- **Testing Requirements:** Validation unit tests (mobile regex, URL allowlist, rejected protected fields); API concurrency test on duplicate onboard POST; E2E onboarding + profile edit + verify updated landmark appears on Staff view.

---

### Domain B — Customer Experience (`CUSTOMER` Mobile-First App)

#### `MVP-04` — Customer Home Dashboard (Utility-First, Quick Repeat Order)
- **User:** `CUSTOMER`.
- **Problem:** Home needs fast reordering (<10s), crystal-clear jar balance, upfront pricing, and honest empty states for Day-1 new users (no fake data).
- **Expected Behaviour:** Displays greeting, supplier name + FSSAI badge, live `₹unitPrice / 20L jar` & refundable deposit summary, **primary `"Order Water"` CTA** + **1-tap `"Repeat Last Order"`** (when a past order exists), compact passbook strip (`Jars With You`, `Empties Awaiting Pickup`, `Deposit Paid`, `Pending Balance` — all `tabular-nums`), active subscription card (next delivery date & slot + quick Pause), recent 3 orders with status pills, and direct WhatsApp/Call supplier support link.
- **User Flow:** Open `/app` → see today's state & jar balance immediately above the fold → tap `"Repeat Last Order"` (pre-fills `/app/order` with last qty/slot/note) OR `"Order Water"` OR `"My Jars"`.
- **Data Required:** Customer profile, active supplier catalog price/deposit/phone, aggregated jar counts (`WITH_CUSTOMER` + `EMPTY_AWAITING_COLLECTION` clearly separated — fixes audit bug #4!), active subscription summary, last 3 orders, total outstanding payment balance, unread customer notifications count.
- **Backend Operations:** `GET /api/customer/dashboard` (single batched D1 read returning computed server-side metrics — avoids multiple round-trips on flaky 4G).
- **Permissions:** `CUSTOMER` (strictly own `customer_id` + `supplier_id`).
- **Error Cases:** Network error → cached last-read view with stale timestamp banner + retry; Day-1 user with 0 orders/jars → honest empty state + `"Place First Order"` / `"Set Up Weekly Plan"` CTA.
- **Acceptance Criteria:** (1) Primary order CTA visible above fold at `360×800`; (2) Jar counts **match** Supplier Admin Dashboard exactly (same canonical query definition); (3) zero hardcoded numbers; (4) `tabular-nums` on every rupee/jar/date value.
- **Testing Requirements:** Integration test comparing Customer vs Admin jar counts for the same customer across all jar states; visual check at 360px/390px; Rubric checks W1, W2, W3, W4.

#### `MVP-05` — One-Time 20L Water Order Placement & Pricing Breakdown
- **User:** `CUSTOMER`.
- **Problem:** Prototype lacks server/JS validation for `qty <= 0`, `qty > 20`, past dates (`demoStore.ts:201-207`), lacks double-submit guard (audit bug #15), collides Order IDs via `orders.length` (bug #1), and doesn't ask how many empty jars the customer will hand back.
- **Expected Behaviour:** Customer chooses quantity (1–20 jars; >20 directs to WhatsApp bulk inquiry), delivery date (today or up to +14 days in IST — cutoff rules enforced server-side if ordering for same-day past slot), delivery slot (active slots from D1), **expected empty jars to return** (default `min(qty, customer.jarsWithCustomer)`), payment preference (`COD` or `Manual UPI`), and optional delivery instructions. Live itemized breakdown displays `qty × ₹unitPrice = ₹total` AND separate note if extra deposit applies (new jars exceeding empty swap — **no drip pricing!**). Submit button disables in-flight and carries `idempotency_key`.
- **User Flow:** `/app/order` → adjust qty/date/slot/empties → review transparent breakdown (no hidden fees) → tap `Confirm Order` → server validates, creates order (`ORD-<seq or Crockford short code>`) + pending `payment_record` atomically → shows confirmation card with Order ID & tracking link + `"Share on WhatsApp"` link.
- **Data Required:** `product_id`, `quantity` (int 1–20), `expected_empty_jars` (int 0–20), `delivery_date` (`YYYY-MM-DD` IST), `slot_id`, `payment_preference` (`Cash` | `UPI`), `instructions` (max 300 chars), `idempotency_key`.
- **Backend Operations:** `POST /api/orders` (server fetches authoritative `unit_price` & `deposit_per_jar` from D1 — **never** accepts client `unitPrice`, `totalAmount`, `status`, or `paymentStatus`!). Inside atomic `db.batch()`: checks `idempotency_keys`, inserts `orders` (`status='Pending'`, `payment_status='Pending'`), `order_items`, `payments` (pending invoice record), `notifications` (alerts supplier admin), `audit_logs`. Uses SQL sequence / `AUTOINCREMENT` or random collision-free code — never `COUNT(*) + 1001`.
- **Permissions:** `CUSTOMER` (own account) or `SUPPLIER_ADMIN` (create on behalf of customer within own `supplier_id`, covered in `MVP-18`).
- **Error Cases:** Past date or closed same-day slot → `400 INVALID_DELIVERY_DATE` / `SLOT_CUTOFF_PASSED`; qty out of range → `400`; inactive customer or unserviceable area → `403`; duplicate double-click with same `idempotency_key` → returns original `201`/`200` order without duplicating; DB error → rollback & user-friendly retry.
- **Acceptance Criteria:** (1) Client tampering of `unitPrice=1` or `paymentStatus='Paid'` is ignored/rejected; (2) double-click creates exactly **1** order & **1** payment record; (3) deposit notice clearly explains refundable deposit vs jar price; (4) past dates rejected by both UI and API; (5) unique non-colliding Order IDs even if rows are deleted/archived.
- **Testing Requirements:** API tests for price tampering, past date, qty 0/21, cutoff, and idempotent double POST; E2E order placement + admin visibility verification.

#### `MVP-06` — Order Tracking, Details & Customer Cancellation
- **User:** `CUSTOMER`.
- **Problem:** Prototype shows only status/payment badges with no progress timeline, no assigned staff name/call link, no delivered/collected jar IDs, and **zero customer cancel flow** (`CustomerApp.tsx:457-491`).
- **Expected Behaviour:** List + detail view (`/app/orders`, `/app/orders/:id`) displaying order step timeline (`Pending` → `Accepted` → `Preparing` → `Out for Delivery` → `Delivered` or `Cancelled` / `Delivery Failed`), scheduled date & slot, itemized total & payment status, assigned delivery staff **first name + tap-to-call (`tel:`)** once assigned, **delivered full jar IDs & collected empty jar IDs**, failure reason (if failed), instructions, and **`Cancel Order`** button **only while `status === 'Pending'` or `'Accepted'`** (with confirmation dialog; once `Preparing` / `Out for Delivery`, show `"Call / WhatsApp supplier to cancel"`).
- **User Flow:** Tap order from Home/Orders → inspect timeline, jars, payment & staff → optionally tap `Cancel Order` → enter optional reason → confirm → status transitions to `Cancelled`, linked pending payment record voided/cancelled, supplier notified.
- **Data Required:** `orders`, `order_items`, `payments` summary, assigned `delivery_staff` (public subset: `name`, `mobile` — no staff email/address), delivered/collected `jar_id` list, `scheduled_delivery_id` if subscription-generated.
- **Backend Operations:** `GET /api/orders` (scoped to customer), `GET /api/orders/:id`, `POST /api/orders/:id/cancel` (conditional `UPDATE orders SET status='Cancelled' WHERE id=? AND customer_id=? AND status IN ('Pending','Accepted')`, `changes === 1` check, releases any reserved jars if applicable, voids unpaid invoice, logs `audit_logs` + `notifications`).
- **Permissions:** `CUSTOMER` (strictly own orders).
- **Error Cases:** Accessing another customer's order ID → `404` (prevents IDOR); race condition where Admin marks `Out for Delivery` while Customer taps `Cancel` → `409 ORDER_NOT_CANCELLABLE` with clear message & WhatsApp link.
- **Acceptance Criteria:** (1) Customer can cancel `Pending`/`Accepted` order with confirmation; (2) cannot cancel `Out for Delivery`/`Delivered`; (3) sees exact delivered & collected jar IDs post-delivery; (4) sees failure reason if delivery fails; (5) IDOR attempt returns `404`.
- **Testing Requirements:** Unit/API state-transition & race condition test; IDOR negative test; E2E cancel + verify supplier sees cancelled order.

#### `MVP-07` — Weekly Subscription Builder & Lifecycle Management (Pause / Skip / Edit / Resume / Cancel)
- **User:** `CUSTOMER` (and `SUPPLIER_ADMIN` on customer's behalf).
- **Problem:** Prototype `editCans` input lacks validation (allows `0`, negative, `NaN`), cannot edit `slotId`, lacks Cancel confirmation, has no "Skip single date", and never converts `scheduledDeliveries` into orders.
- **Expected Behaviour:** Guided builder (`/app/subscriptions`) where customer picks: cans per delivery (`1–10`), delivery days (`Mon–Sun`, at least 1), preferred slot, start date (`>= today IST`). Shows **transparent live formula**: `cans × daysCount × ₹unitPrice = ₹weeklyTotal / week`, refundable deposit notice (if applicable), and **explicit non-auto-debit disclosure** (*"No automatic bank charge — pay Cash or UPI per delivery / weekly"*). Manage existing plans: **Pause** (indefinite or until date), **Skip** a single upcoming date, **Edit** (cans, days, AND slot — validated!), **Resume**, **Cancel** (with explicit confirmation dialog, no dark patterns!).
- **User Flow:** `/app/subscriptions` → `+ New Weekly Plan` → choose qty/days/slot/start → review live total + terms → `Start Weekly Plan` → creates `subscriptions` + next 14 days of `scheduled_deliveries` → manage upcoming dates (Skip single drop / Pause / Edit / Cancel).
- **Data Required:** `subscriptions` (`id`, `supplier_id`, `customer_id`, `product_id`, `cans_per_delivery`, `delivery_days_json`, `slot_id`, `start_date`, `unit_price`, `weekly_amount`, `status`, `paused_until`, `next_delivery_date`), `scheduled_deliveries` (`id`, `subscription_id`, `scheduled_date`, `slot_id`, `quantity`, `status`, `order_id`).
- **Backend Operations:** `POST /api/subscriptions`, `PATCH /api/subscriptions/:id` (edit validated server-side; recomputes `weekly_amount` from D1 price; reconciles future un-ordered `Scheduled` rows), `POST /api/subscriptions/:id/pause`, `POST /api/subscriptions/:id/resume`, `POST /api/subscriptions/:id/cancel` (cancels future `'Scheduled'` rows; leaves `'Order Created'`/`'Completed'` untouched), `POST /api/scheduled-deliveries/:id/skip`. Unique DB constraint `UNIQUE(subscription_id, scheduled_date)` guarantees zero duplicates.
- **Permissions:** `CUSTOMER` (own subscriptions only) & `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** 0 days selected → `400`; `cans < 1 || cans > 10 || NaN` → `400`; past start date → `400`; skipping an already dispatched/completed delivery → `409`; double-submit → `idempotency_key` deduplication.
- **Acceptance Criteria:** (1) Cannot save `0`, `-1`, or `NaN` cans (fixes audit bug #10); (2) Slot is editable; (3) Cancel requires explicit confirmation and works in 1 dialog (no maze!); (4) Paused/Cancelled plans never generate new orders; (5) Skipping a single date marks only that row `'Skipped'` without pausing the whole plan.
- **Testing Requirements:** Unit tests for IST date math (`addDaysIST`, day-of-week matching), duplicate prevention, edit recalculation, pause/resume/skip/cancel; E2E lifecycle test.

#### `MVP-08` — Idempotent Subscription-to-Order Materialization (Zero Paid Cron!)
- **User:** System (lazy trigger on dashboard/order fetch) + `SUPPLIER_ADMIN` (explicit 1-click `"Generate Today's / Tomorrow's Orders"` action).
- **Problem:** **Critical prototype gap:** `scheduledDeliveries` are created, **never materialized into actionable `orders`!** Also, **Cloudflare Pages free tier does NOT include Cron Triggers** (only standalone Workers do), so relying on paid/separate cron would violate the single-deploy Pages simplicity constraint.
- **Expected Behaviour:** A deterministic, **strictly idempotent** server materialization function converts eligible `scheduled_deliveries` (`status='Scheduled'`, `scheduled_date <= today + 1 day IST`, parent `subscription.status = 'Active'`) into real `orders` (`order_type='SUBSCRIPTION'`, linked `subscription_id` & `scheduled_delivery_id`), `order_items`, and pending `payments` rows. Triggered automatically (throttled via `system_settings.last_materialized_at` check) when Supplier Admin loads Overview/Orders/Deliveries AND explicitly via a `"Generate Upcoming Orders"` button on Admin Deliveries/Subscriptions (with summary toast: *"Created X new orders; Y already existed"*).
- **User Flow:** Admin opens `/admin` or clicks `Generate Orders` (date picker: Today / Tomorrow) → server materializes due `scheduled_deliveries` (and rolls forward `scheduled_deliveries` window to always cover next 14 days for active subscriptions) → shows exact created/skipped counts → newly created orders immediately appear in Orders & Slot-Grouped Deliveries queue for assignment.
- **Data Required:** `subscriptions` (`Active`), `scheduled_deliveries`, `orders` (`UNIQUE(scheduled_delivery_id)`!), `payments`, `system_settings` (`last_materialized_date` / `last_materialized_at`), `audit_logs`.
- **Backend Operations:** `POST /api/admin/subscriptions/materialize` (and internal helper invoked opportunistically on `GET /api/admin/dashboard` if `last_materialized_at` > 15 min ago for today+tomorrow IST). Uses `INSERT OR IGNORE` / `UNIQUE(scheduled_delivery_id)` + conditional `UPDATE scheduled_deliveries SET status='Order Created', order_id=? WHERE id=? AND status='Scheduled'` inside D1 `db.batch()`. **Running it 10 times produces the exact same orders with zero duplicates.**
- **Permissions:** Explicit endpoint = `SUPPLIER_ADMIN` (own `supplier_id`). Opportunistic internal call runs scoped strictly to `supplier_id`.
- **Error Cases:** Customer skipped a delivery → stays `'Skipped'`, no order created; subscription paused before materialization → stays excluded; concurrent admin clicks → DB `UNIQUE(scheduled_delivery_id)` prevents duplicate orders/payments cleanly; inactive customer → flagged & skipped with admin notification.
- **Acceptance Criteria:** (1) Clicking `"Generate Orders"` twice (or concurrently from 2 browser tabs) produces **zero** duplicate orders or duplicate payment records; (2) paused, skipped, and cancelled deliveries never generate orders; (3) newly generated subscription orders behave identically to one-time orders for staff assignment, QR scanning, delivery completion, and payment ledger; (4) runs 100% on Cloudflare Pages Functions free tier (no paid cron).
- **Testing Requirements:** Concurrency/idempotency API tests (10× repeated calls, parallel Promise.all calls); unit tests covering Active/Paused/Skipped/Cancelled/rolling-14-day window; IST midnight boundary test (23:55 IST vs 00:05 IST).

#### `MVP-09` — Customer "My Water Jars" Passbook & Request Empty Pickup
- **User:** `CUSTOMER`.
- **Problem:** Customers can see assigned jars but **cannot mark a jar empty or request pickup** (`CustomerApp.tsx:788-859`), and prototype Customer vs Admin jar counts disagree (audit bug #4).
- **Expected Behaviour:** Passbook-style view (`/app/jars`) clearly separating: (1) **Full / Active Jars With You** (`WITH_CUSTOMER`), (2) **Empty Jars Awaiting Return** (`EMPTY_AWAITING_COLLECTION`), (3) **Lifetime Delivered**, (4) **Lifetime Returned**, (5) **Total Custody** (`WITH_CUSTOMER + EMPTY_AWAITING_COLLECTION` — matching Admin!), (6) **Refundable Deposit Held (`₹`)**. Lists each jar in custody (`JAR-xxxxxx`, delivered date, status badge). For any `WITH_CUSTOMER` jar, customer can tap **`Mark Empty / Request Pickup`** (selects optional preferred date/slot note; transitions jar to `EMPTY_AWAITING_COLLECTION` and notifies Supplier Admin / surfaces on Deliveries). Shows read-only chronological `jar_movements` history for this customer (`SUCCESS` events only; **no** internal staff validation failures leaked).
- **User Flow:** Open `/app/jars` → see exact custody passbook & deposit → tap `Mark Empty` on jar → confirm → jar badge changes to `Empty — Awaiting Pickup`, Admin notified → staff later scans empty jar during next drop or pickup visit.
- **Data Required:** `jars` (own `current_customer_id`), `jar_movements` (filtered to own `customer_id`, excluding raw internal failure noise), customer `deposit_balance` (computed from deposit ledger!), `notifications`.
- **Backend Operations:** `GET /api/customer/jars`; `POST /api/customer/jars/:jarId/mark-empty` (conditional `UPDATE jars SET status='EMPTY_AWAITING_COLLECTION' WHERE id=? AND current_customer_id=? AND supplier_id=? AND status='WITH_CUSTOMER'`, `changes === 1`, appends `jar_movements` event `CUSTOMER_MARKED_EMPTY` + notifies admin).
- **Permissions:** `CUSTOMER` (strictly own jars; cannot mark plant/other-customer jars or mutate directly to `RETURNED_TO_PLANT` / `AVAILABLE_AT_PLANT`).
- **Error Cases:** Double-tap or already marked empty → `409 INVALID_TRANSITION`; jar belongs to another customer → `404`; customer tries to mark damaged/available → `403`.
- **Acceptance Criteria:** (1) Customer custody count **always equals** Admin custody count (both show breakdown: `Full` / `Empty Awaiting`); (2) marking empty is atomic & logged; (3) deposit amount matches deposit ledger; (4) zero customer ability to forge returns.
- **Testing Requirements:** State-machine transition unit test; cross-customer IDOR test; E2E flow: Customer marks empty → Admin sees awaiting pickup → Staff collects empty via QR.

#### `MVP-10` — Customer Payment History & Manual UPI Payment Hint
- **User:** `CUSTOMER`.
- **Problem:** Prototype hides individual append-only `entries[]` rows (`CustomerApp.tsx:889-936`) and gives no easy way to pay outstanding balance via UPI without a paid Payment Gateway.
- **Expected Behaviour:** Transparent billing passbook (`/app/payments`): Total Outstanding Balance banner (`tabular-nums`), Deposit Held summary (separate from water-bill dues!), chronological list of `payment_records` (Order ID / billing period, Due, Paid, Balance, Status badge: `Paid` / `Partially Paid` / `Pending` / `Voided`). Each record **expands to show individual append-only payment entries** (amount, method `Cash`/`UPI`, date/time, reference/note). If supplier has configured a `upi_id`, displays a **free `upi://pay?pa=...&am=...&tn=...` button / Supplier UPI ID copy button** plus clear honesty note: *"Paid via UPI? Share screenshot/UTR on WhatsApp — supplier verifies and updates your ledger (no instant auto-confirmation)."* **Zero fake `"Payment Successful!"` screen without admin verification!**
- **User Flow:** `/app/payments` → review balance → expand bill to check partial payments → tap `Pay via UPI` (opens phone's GPay/PhonePe/Paytm via standard UPI URI) or `Copy UPI ID` → tap `"Send UTR on WhatsApp"` (`wa.me/` pre-filled with Order ID & amount) → Supplier Admin verifies in bank app & records entry (`MVP-19`).
- **Data Required:** `payments` (own `customer_id`), `payment_entries` (append-only), `deposit_ledger` entries, supplier `upi_id` & `phone` (non-sensitive public payment handle).
- **Backend Operations:** `GET /api/customer/payments` (returns records + nested `entries[]` + deposit balance summary + supplier UPI handle). **Zero customer write endpoints to mark payments Paid.**
- **Permissions:** `CUSTOMER` (read-only on own payments/deposits).
- **Error Cases:** Supplier UPI ID not configured → show `"Pay Cash or UPI on delivery — contact supplier on WhatsApp"`; trying to hit admin payment record endpoint → `403`.
- **Acceptance Criteria:** (1) Customer sees every partial payment entry transparently; (2) deposit balance is visibly separated from water refill dues; (3) no fake payment confirmation or paid PG dependency; (4) `upi://` link & `wa.me/` UTR share work with zero transaction fees.
- **Testing Requirements:** Unit test verifying `amount_paid === SUM(entries.amount)` and `outstanding === max(0, amount_due - amount_paid)`; E2E check expanding partial-payment history.

---

### Domain C — Smart QR Jar Lifecycle & Tracking Engine

#### `MVP-11` — Opaque QR Token Generation, Jar Registration & Safe Label Printing
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype QR formula `(num * 7919 + 104729) % 0xffff` embeds sequential `jarId` (trivially forgeable/enumerable — `seedData.ts:74-77`), and `QrCodeDisplay.tsx:55-80` has an unescaped `printWin.document.write` XSS vector.
- **Expected Behaviour:** Admin registers 1 jar or a small batch (e.g., 1–50 jars at once for onboarding a plant's starter fleet!). System assigns sequential human-readable `jar_id` (`JAR-000001` — for manual fallback!) and generates a **cryptographically random opaque QR token** (`crypto.getRandomValues`, e.g., 128-bit base64url, **no** `jar_id`, **no** supplier name, **no** PII embedded). Stores **SHA-256 hash** (`qr_token_hash`) in D1 for lookup (or encrypted/masked preview only at print/label generation time — exact design in `20_QR_INVENTORY_AND_TRANSACTION_DESIGN.md`). QR label view renders scannable PNG download & **XSS-safe printable view** (using React print stylesheet `@media print` / `window.print()`, **never** `document.write()` with raw string interpolation!). Label shows: Brand/Supplier Name, Jar ID (large bold fallback!), QR code, short `"Scan or quote Jar ID"` hint.
- **User Flow:** `/admin/jars` → `Register Jar(s)` (single or batch count + optional initial note) → server creates jars in `AVAILABLE_AT_PLANT` with `REGISTERED` event → Admin downloads PNG or prints label via `@media print` modal.
- **Data Required:** `jars` (`id`, `supplier_id`, `qr_token_hash`, `qr_token_display` / printable token strategy per Agent 07 security spec, `status`, `notes`, `registered_at`, `last_movement_at`), `jar_movements` (`REGISTERED`).
- **Backend Operations:** `POST /api/admin/jars` (supports `count` 1–50, atomic `db.batch()`, CSPRNG token generation in Workers runtime, `REGISTERED` movement, `audit_logs`); `POST /api/admin/jars/:id/reissue-token` (if sticker damaged/lost — invalidates old QR token immediately!).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Malicious supplier name `<script>alert(1)</script>` → safely React-escaped, zero XSS; invalid batch count (`0` or `>50`) → `400`; duplicate `jar_id` → prevented by sequence/PK constraint.
- **Acceptance Criteria:** (1) QR payload reveals **zero** sequential ID, customer info, or predictable pattern; (2) zero `document.write()` calls remain in codebase; (3) damaged sticker token reissue invalidates old sticker on scan; (4) label clearly prints human-readable `JAR-XXXXXX` for manual camera-free fallback.
- **Testing Requirements:** Unit test verifying CSPRNG uniqueness across 1,000 tokens & zero `jarId` substring match; XSS regression test on print view; physical wash/scrub test in Bhagalpur plant (field checklist).

#### `MVP-12` — Strict Server-Side Jar State Machine & Exception Management
- **User:** `SUPPLIER_ADMIN` (plant check-in, inspection, damage/missing/retire, custody exception) & `DELIVERY_STAFF` (restricted to handover & collection only via `MVP-15`).
- **Problem:** Prototype Admin modal shows **all 6 buttons enabled regardless of current state** (`SupplierAdminDashboard.tsx:1282-1323`), logs `AVAILABLE_AT_PLANT` check-in as `'RETURNED_TO_PLANT'` instead of inspection-passed (audit bug #7), omits `RESERVED_FOR_DELIVERY`/`RETIRED` counts in the status strip, and lacks confirmation on destructive transitions.
- **Expected Behaviour:** Canonical 10-state machine enforced **server-side** in D1:
  `AVAILABLE_AT_PLANT` → `RESERVED_FOR_DELIVERY` → `ASSIGNED_TO_DELIVERY_STAFF` → `WITH_CUSTOMER` → `EMPTY_AWAITING_COLLECTION` → `ASSIGNED_TO_DELIVERY_STAFF` (empty in staff custody) → `RETURNED_TO_PLANT` → `UNDER_INSPECTION` → `AVAILABLE_AT_PLANT`.
  Exception states: `DAMAGED`, `MISSING`, `RETIRED`.
  Admin UI renders **only valid next transitions** for the selected jar's current status, displays confirmation dialogs (with mandatory reason note) for `DAMAGED`, `MISSING`, and `RETIRED`, and displays complete status strip covering **all 10 states** + immutable chronological `jar_movements` timeline. Distinct event types: `INSPECTION_PASSED` when returning to `AVAILABLE_AT_PLANT` (fixes audit bug #7!).
- **User Flow:** `/admin/jars` → click jar → see current status, holder (plant / staff / customer), allowed next actions → e.g. `Receive at Plant` (`RETURNED_TO_PLANT`) → `Start Inspection` (`UNDER_INSPECTION`) → `Mark Clean & Available` (`AVAILABLE_AT_PLANT` with `INSPECTION_PASSED`) OR `Mark Damaged` (requires reason).
- **Data Required:** `jars`, `jar_movements` (immutable append-only event ledger: `previous_status`, `new_status`, `event_type`, `actor_user_id`, `customer_id`, `order_id`, `staff_id`, `notes`, `timestamp`).
- **Backend Operations:** `POST /api/admin/jars/:id/transition` (validates `ALLOWED_JAR_TRANSITIONS[current][target]`, executes conditional `UPDATE jars SET status=?, ... WHERE id=? AND supplier_id=? AND status=?` + verifies `changes === 1` inside `db.batch()`, appends `jar_movements` + `audit_logs`).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`). `DELIVERY_STAFF` and `CUSTOMER` cannot call plant check-in/inspection/retire endpoints.
- **Error Cases:** Invalid jump (e.g., `WITH_CUSTOMER` directly to `AVAILABLE_AT_PLANT` bypassing return & inspection) → `409 INVALID_TRANSITION`; concurrent transition from two tabs → `changes === 0` returns `409 CONFLICT_STALE_STATE`; missing mandatory reason on `DAMAGED`/`MISSING`/`RETIRED` → `400`.
- **Acceptance Criteria:** (1) All 10 statuses visible in inventory strip & filter; (2) only valid next buttons enabled; (3) `AVAILABLE_AT_PLANT` inspection logs distinct `INSPECTION_PASSED` event; (4) zero silent state overwrites; (5) empty jar collected by staff **never** shows as `AVAILABLE_AT_PLANT` until Admin checks it in.
- **Testing Requirements:** Exhaustive state-transition matrix unit test (every valid & invalid pair); concurrent `db.batch()` conflict test; E2E plant check-in flow.

---

### Domain D — Delivery Staff Operations (`DELIVERY_STAFF` Mobile-First Role View)

*(Same React SPA under `/staff/**` — **NO** separate native app for Pilot MVP!)*

#### `MVP-13` — Staff Today's Queue, Assigned Orders & Sunlight-Ready Order Cards
- **User:** `DELIVERY_STAFF`.
- **Problem:** Prototype KPI cards mix ALL dates while list shows `todaysOrders` only (`DeliveryStaffApp.tsx:52-66`), cards hide `ord.instructions` (gate notes!), have no `tel:` tap-to-call link, no free Maps navigation link, and `Start Delivery` fails to record `deliveryStartedAt`.
- **Expected Behaviour:** One-handed mobile view (`/staff`, `/staff/orders`) with high-contrast outdoor legibility and ≥44–48px touch targets. KPI strip counts **strictly today (IST)** (`Pending`, `Out for Delivery`, `Completed`, `Failed`). Each order card shows: Customer Name, Locality + **prominent Landmark** + House Address, **Delivery Instructions / Gate Notes**, **Tap-to-Call (`tel:`)** + **WhatsApp (`wa.me/`)** + optional **Open in Google Maps** external link (free URL, zero API cost!), Full Jars Required (`scanned / qty`), Expected Empty Jars (`collected / expected`), `Start Delivery` button (sets `delivery_started_at`!), `Scan Jars` button, `Report Problem` button, and `Cash/UPI Status` indicator (*order-level COD amount due to collect if instructed — **zero** supplier revenue/profit dashboards!*).
- **User Flow:** Open `/staff` → see today's assigned drops grouped by slot (`Morning`/`Afternoon`/`Evening`) → tap `Call` if needed → tap `Start Delivery` → tap `Scan Jars`.
- **Data Required:** Assigned `orders` (strictly `assigned_staff_id = caller.staffId` & `supplier_id`), customer contact subset (`name`, `mobile`, `address_line`, `locality`, `landmark`, `maps_link`), assigned full jar IDs, already-scanned full/empty jar IDs, `payment_status` + `outstanding_amount` on **that assigned order only** (no full ledger/revenue access).
- **Backend Operations:** `GET /api/staff/orders?scope=today|all&date=YYYY-MM-DD`; `POST /api/staff/orders/:id/start` (conditional `status IN ('Accepted','Preparing')` → `'Out for Delivery'`, sets `delivery_started_at`, checks `assigned_staff_id = caller`).
- **Permissions:** `DELIVERY_STAFF` (strictly own assigned orders; zero access to other staff's orders, other customers, supplier KPIs, or full payment history).
- **Error Cases:** Trying to start/view unassigned order → `404`/`403`; offline network → shows clearly labeled cached queue banner with last-fetched timestamp.
- **Acceptance Criteria:** (1) Today KPIs match Today's list count exactly; (2) `instructions`, `landmark`, `tel:`, and `wa.me/` links are visible on every card; (3) `delivery_started_at` is persisted server-side; (4) zero supplier revenue/all-customer data returned by API payload.
- **Testing Requirements:** API payload audit verifying no sensitive supplier financial fields leak; date-filter unit test (IST); mobile viewport test (360×800).

#### `MVP-14` — Continuous Camera QR Scanner + Manual Jar ID Fallback
- **User:** `DELIVERY_STAFF`.
- **Problem:** Prototype camera stops immediately after **1 single scan** (`QrScannerModal.tsx:55-56`), forcing riders to tap `Start Camera Scan` repeatedly on 3–5 jar orders; shows raw `err.message` on camera denial; embeds hardcoded demo quick-pick chips (`Wrong Cust`, `Unknown`).
- **Expected Behaviour:** Dedicated `/staff/scan/:orderId` view with clear segmented mode toggle: **`DELIVER FULL JAR (X/Y)`** vs **`COLLECT EMPTY JAR (A/B)`**. On-demand `html5-qrcode` camera (requests permission only when user taps `Start Camera`), **continuous scanning mode** with short scan cooldown (~1.5s debounce to prevent accidental double-fire) + audio/haptic/high-contrast visual confirmation banner (`GREEN = ACCEPTED`, `RED = REJECTED + clear reason`). Always displays a **large Manual Jar ID Input (`JAR-000001` or short code) + Submit** right below/above for wet labels, dim stairwells, or budget Android camera failures. **Zero demo quick-pick chips in production.**
- **User Flow:** Tap `Scan Jars` on order → choose `Deliver Full` or `Collect Empty` → scan jar #1 (beep/green flash, counter increments `1/2`, camera stays active!) → scan jar #2 (`2/2`, green complete prompt) → switch to `Collect Empty` → scan returned empty jar → tap `Complete Delivery`.
- **Data Required:** `order_id`, `mode` (`DELIVER_FULL` | `COLLECT_EMPTY`), scanned `qr_token` OR manual `jar_id`, client-generated `idempotency_key`, `scanned_at_client`.
- **Backend Operations:** Delegates to `MVP-15` scan verification endpoints.
- **Permissions:** `DELIVERY_STAFF` (assigned to `:orderId`) or `SUPPLIER_ADMIN`.
- **Error Cases:** Camera permission denied / no rear camera → clear human-readable guide (*"Allow camera in browser settings, OR type Jar ID below"*); blurry/scratched sticker → rider types `JAR-XXXXXX`; offline during scan → delegates to `MVP-16` Honest Offline Scan Queue.
- **Acceptance Criteria:** (1) Camera stays open across multi-jar scans with debounce; (2) manual Jar ID fallback works end-to-end without opening camera; (3) zero demo chips in production build; (4) `html5-qrcode` is **lazy-loaded** (doesn't bloat Customer/Landing bundles!).
- **Testing Requirements:** Real Android device camera check across Chrome Android (dim light + wet/curved sticker); permission-denied UX test; bundle chunk size verification.

#### `MVP-15` — Atomic QR Verification Rules & Complete Delivery Gate
- **User:** `DELIVERY_STAFF` (and `SUPPLIER_ADMIN` for exception completion in `MVP-17`).
- **Problem:** Prototype **skips logging `VALIDATION_FAILED` when `!jar`** (`demoStore.ts:681,776`), violating `QR_TRACKING_WORKFLOW.md:26`, and lacks server-side concurrency/replay protection.
- **Expected Behaviour:**
  - **Deliver Full Jar:** Server validates in order: (1) order exists, assigned to caller, status `Out for Delivery` (or `Preparing` auto-promoted on exception? No — require `Out for Delivery`!); (2) jar exists (`UNREGISTERED_JAR` if not — **still logged in `qr_scan_logs`!**); (3) same `supplier_id` (`WRONG_SUPPLIER`); (4) not `DAMAGED`/`MISSING`/`RETIRED` (`DAMAGED_OR_MISSING`); (5) not already scanned for this order (`ALREADY_SCANNED`); (6) not `WITH_CUSTOMER` elsewhere (`WRONG_CUSTOMER`); (7) status is `ASSIGNED_TO_DELIVERY_STAFF` and assigned to **this** staff & order (`NOT_ASSIGNED_TO_DELIVERY`); (8) `delivered_count < order.quantity` (`QUANTITY_EXCEEDED`). On PASS: atomically updates `jars` (`WITH_CUSTOMER`, `current_customer_id`, `current_order_id`, `current_staff_id=NULL`), appends `jar_movements` (`DELIVERED_TO_CUSTOMER`), inserts `qr_scan_logs` (`SUCCESS`), updates `jar_assignments` (`Completed`).
  - **Collect Empty Jar:** Validates jar exists, same `supplier_id`, not `DAMAGED`/`MISSING`/`RETIRED`, `status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')`, `current_customer_id === order.customer_id` (`WRONG_CUSTOMER` if another household's jar!), not already collected on this order. On PASS: atomically updates `jars` (`ASSIGNED_TO_DELIVERY_STAFF`, `current_staff_id=caller`, `current_customer_id=NULL`), appends `jar_movements` (`COLLECTED_FROM_CUSTOMER`), inserts `qr_scan_logs` (`SUCCESS`). **Never moves empty jar straight to `AVAILABLE_AT_PLANT`!**
  - **Complete Delivery Gate:** `POST /api/staff/orders/:id/complete` **blocks** marking `Delivered` unless `delivered_full_count === order.quantity`. (Optional cash/UPI collected note can be logged as *rider-reported collection pending admin confirmation* — see `MVP-19` — never silently marking ledger `Paid` without admin sign-off!)
- **User Flow:** Scan full/empty jars → once `scanned === required`, `Complete Delivery` button activates → optional `"Customer handed ₹80 Cash / paid UPI"` report toggle → confirm → order transitions to `Delivered`, `delivered_at` recorded, linked `scheduled_delivery` marked `Completed`, customer notified.
- **Data Required:** `jars`, `jar_movements`, `qr_scan_logs` (nullable `jar_id` so **unregistered/unknown** QR scans are **ALWAYS logged**!), `orders`, `jar_assignments`, `idempotency_keys`, optional `rider_collection_reports`.
- **Backend Operations:** `POST /api/staff/orders/:id/scan-full`, `POST /api/staff/orders/:id/scan-empty`, `POST /api/staff/orders/:id/complete` — all using conditional `UPDATE ... WHERE status = ?` + `changes === 1` inside D1 `db.batch()`.
- **Permissions:** `DELIVERY_STAFF` (assigned order only).
- **Error Cases:** All 7 rejection codes return HTTP `409`/`422` with structured `{ code, message, jarId }` **and still persist `qr_scan_logs` row** (zero state mutation on `jars`!). Replayed `idempotency_key` returns cached result without double-counting.
- **Acceptance Criteria:** (1) Unknown QR **is** logged in `qr_scan_logs` (fixes audit bug #3); (2) wrong-customer jar rejected without mutating jar; (3) duplicate scan rejected; (4) concurrent double-scan from 2 phones allows only 1 winner; (5) cannot mark `Delivered` short of required qty without Admin exception.
- **Testing Requirements:** Full matrix of API tests covering every rejection code (`WRONG_CUSTOMER`, `UNREGISTERED_JAR`, `ALREADY_SCANNED`, `WRONG_SUPPLIER`, `DAMAGED_OR_MISSING`, `NOT_ASSIGNED_TO_DELIVERY`, `QUANTITY_EXCEEDED`), concurrency test, and complete-gate test.

#### `MVP-16` — Honest Offline Scan Queue (Weak-Signal Basements & Lanes) + Report Problem + Staff History/Profile
- **User:** `DELIVERY_STAFF`.
- **Problem:** Bhagalpur basement apartments and narrow lanes (Tatarpur/Khanjarpur) lose mobile data mid-delivery (Jal Yantra's biggest competitive edge!). Prototype has no offline queue, drops `collectedEmptyJarIds` in Staff History, and hides reported problems from Admin.
- **Expected Behaviour:**
  - **Honest Offline Queue:** When a scan fails due to *network loss / offline* (never HTTP `4xx` business errors!), rider can save the scan locally in IndexedDB/`localStorage` with a client-generated `idempotency_key`, timestamp, and order ID. UI shows a prominent amber banner: **`"1 scan Pending Sync — Not yet saved on server"`** (never fake green `"Synced"`!). When connectivity returns (or rider taps `Sync Now`), queue replays scans sequentially against `MVP-15` endpoints. Accepted items clear; **conflict/rejection items** (e.g., jar reassigned while offline) stay visibly highlighted in red for rider/admin resolution.
  - **Report Delivery Problem / Mark Failed Attempt:** Structured reason dropdown (`Customer Unavailable`, `Phone Unreachable`, `Gate Locked`, `Wrong Address`, `Refused Delivery`, `Vehicle Breakdown`, `Other`) + short note. Appends `order.failure_reason` / note, optionally marks order `'Delivery Failed'` (releasing/keeping assigned jars explicitly shown to Admin!), and inserts `notifications` row rendered in Admin Inbox (`MVP-21`).
  - **History & Profile:** `/staff/history` lists delivered & failed orders **including BOTH `deliveredFullJarIds` AND `collectedEmptyJarIds`** (fixes gap in `DeliveryStaffApp.tsx:501-528`). `/staff/profile` shows staff details, vehicle number, **Jars Currently in Your Custody** (full & empty separately), and recent scans.
- **User Flow:** Lose signal in basement → scan jar → `"Offline — Queued (Pending Sync)"` → walk outside → tap `Sync Now` (or auto-online event) → server confirms → badge turns `"Synced"`. If customer absent → `Report Problem` → pick `Customer Unavailable` → Admin immediately sees alert.
- **Data Required:** Client queue (`queue_id`, `order_id`, `mode`, `code`, `idempotency_key`, `queued_at`, `sync_state`), `orders` (`failure_reason`, `status`), `notifications`, `delivery_staff`.
- **Backend Operations:** `POST /api/staff/orders/:id/report-issue` (supports optional `markFailed: boolean`, writes `notifications` + `orders` + `audit_logs`); offline sync reuses `MVP-15` idempotent scan endpoints!
- **Permissions:** `DELIVERY_STAFF` (own assigned orders/custody only).
- **Error Cases:** Server rejects queued scan on reconnect (`WRONG_CUSTOMER` etc.) → keep visibly in `"Sync Failed — Needs Attention"` drawer (never silently discard!); logout blocked/warned if `pendingSyncCount > 0`.
- **Acceptance Criteria:** (1) App **never** claims `"Synced"`/`"Delivered"` while offline; (2) replaying queued scans with same `idempotency_key` never duplicates transactions; (3) Staff History displays both full & empty jars; (4) Admin receives structured problem alert in Notification Inbox.
- **Testing Requirements:** Playwright offline/online network-toggle E2E test; conflict-on-reconnect test; verify `report-issue` surfaces in Admin Inbox.

---

### Domain E — Supplier Admin Dashboard (`SUPPLIER_ADMIN` Desktop-First + Responsive)

#### `MVP-17` — Order Management, Search/Filters, Staff+Jar Assignment & Admin Exception Completion
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype Order table lacks search/filters/pagination/details modal/instructions; Assign modal allows picking **unlimited jars** (> `order.quantity`, audit bug #8) and unconditionally jumps straight to `'Out for Delivery'` even with 0 jars (bug #9); `allowAdminException` is dead code (bug #12); `ORD-1005` seed over-reserves 3 jars for qty 2 (bug #5).
- **Expected Behaviour:** Full operational table (`/admin/orders`) with search (Order ID, Customer, Mobile), filters (Status incl. `Delivery Failed`, Date range, Slot, Order Type `ONE_TIME`/`SUBSCRIPTION`, Payment Status), pagination, Order Details drawer (showing instructions, customer landmark, staff, assigned/delivered/collected jars, failure reason, payment summary), and lifecycle actions: `Accept`, `Reject` (with reason + confirmation), `Mark Preparing`, **`Assign Staff & Jars` modal**, `Unassign / Reassign`, `Retry Failed Delivery`, and **`Complete with Admin Exception`** (mandatory written reason — e.g., damaged sticker fallback verified by phone — logged to `audit_logs` + `jar_movements`!).
  - **Strict Assign Modal Fix:** Shows **`"X / Y jars selected"`** live counter, **caps selection at `order.quantity`** (blocks selecting 3 jars for a 2-jar order!), allows assigning staff *before* picking jars (keeps order in `'Preparing'` until jars are assigned & admin explicitly clicks `'Dispatch / Mark Ready'`), or assigns staff + exact `qty` jars together (atomically moves jars `AVAILABLE_AT_PLANT` → `ASSIGNED_TO_DELIVERY_STAFF` and creates `jar_assignments`).
- **User Flow:** Open `/admin/orders` → filter `Pending` → Accept → Prepare → Assign Staff + exact `qty` available jars → Dispatch → track delivery / resolve exception if reported.
- **Data Required:** `orders`, `order_items`, `customers`, `delivery_staff`, `jars` (`AVAILABLE_AT_PLANT`), `jar_assignments`, `jar_movements`, `payments`, `audit_logs`.
- **Backend Operations:** `GET /api/admin/orders` (paginated, server-filtered), `POST /api/admin/orders/:id/status` (valid transitions only), `POST /api/admin/orders/:id/assign` (enforces `jarIds.length <= order.quantity`, checks every jar is `AVAILABLE_AT_PLANT` & same `supplier_id`, conditional `UPDATE` + `changes === 1` inside `db.batch()`, prevents double-assigning same jar to 2 orders!), `POST /api/admin/orders/:id/complete-exception` (requires `reason >= 10 chars`, writes `audit_logs`).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Selecting 3 jars for 2-jar order → `400 JAR_COUNT_EXCEEDS_QUANTITY`; two admins assign same jar simultaneously → `409 JAR_NOT_AVAILABLE`; rejecting an already delivered order → `409`; empty exception reason → `400`.
- **Acceptance Criteria:** (1) Assign modal strictly enforces `selected <= order.quantity` (fixes bug #8); (2) assigning 0 jars keeps status `'Preparing'`, never skips straight to `'Out for Delivery'` (fixes bug #9); (3) Admin exception completion works with audit trail (fixes bug #12); (4) Seed fixes `ORD-1005` (2 jars for qty 2, fixes bug #5).
- **Testing Requirements:** API race-condition test assigning same jar to 2 orders; qty cap validation test; E2E accept → prepare → assign → dispatch → exception flow.

#### `MVP-18` — Customer CRM, Full Profile Drawer & Add Customer Manually (Phone/Walk-In)
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype Customer Profile modal omits **payments, jars, and subscription** promised in PRD 3.2 (`SupplierAdminDashboard.tsx:1362-1402`), customer jar count disagrees with CustomerApp (bug #4), and Bhagalpur plant owners need to add **phone/walk-in customers** who haven't downloaded/logged in yet!
- **Expected Behaviour:** Searchable/filterable table (`/admin/customers`) showing Name, Mobile, Locality, Status, Active Subscription (weekly qty), **Total Jars Held** (`Full` / `Empty Awaiting`), Deposit Held (`₹`), Outstanding Balance (`₹`), Last/Next Delivery, Registration Date. Full **Customer Profile Drawer** with 4 tabs: `Overview & Address` (editable + landmark + Maps link + WhatsApp link), `Orders`, `Jars & Deposit` (exact custody list + deposit ledger), `Payments & Subscriptions` (full append-only entries + pause/resume/edit sub). **`+ Add Customer` action** lets Supplier Admin onboard a walk-in/phone customer without requiring Firebase Auth first (`user_id = NULL` placeholder; when that customer later signs up with the same email/Google, admin can link the account safely — **no automatic unverified mobile hijack!**).
- **User Flow:** `/admin/customers` → search `"Bhikhanpur"` → click customer → switch across Overview / Orders / Jars / Payments tabs → click `WhatsApp` for reminder or `+ Record Payment` or `+ Create Order for Customer`.
- **Data Required:** `customers`, `orders`, `subscriptions`, `jars`, `payments`, `payment_entries`, `deposit_ledger`, `service_areas`.
- **Backend Operations:** `GET /api/admin/customers`, `GET /api/admin/customers/:id` (4-tab full detail payload), `POST /api/admin/customers` (manual walk-in creation, `user_id = NULL`), `PATCH /api/admin/customers/:id` (edit info/status/landmark; deposit changes only via `MVP-19` ledger!), `POST /api/admin/customers/:id/link-account` (explicit admin linking by verified email).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Duplicate mobile within supplier → warning/conflict (`409` or clear confirm); linking an already-linked Firebase UID → `409`; attempting to edit another tenant's customer → `404`.
- **Acceptance Criteria:** (1) Customer Profile Drawer shows all 4 promised sections (Overview, Orders, Jars, Payments/Subs); (2) Jar count matches CustomerApp exactly; (3) Admin can add walk-in Bhagalpur customer + place order / assign jars on their behalf; (4) zero automatic hijacking by unverified phone match.
- **Testing Requirements:** API consistency test (Customer vs Admin jar counts); tenant isolation test; E2E walk-in customer creation + order creation.

#### `MVP-19` — Append-Only Payment Ledger, Partial Payments, Deposits & Rider Collection Confirmation
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype `appendPaymentEntry` **silently caps `amountPaid` at `amountDue` while appending full uncapped `amount` to `entries[]`** (audit bug #2!), UI cannot inspect individual `entries[]` rows, has no standalone/advance payment or refundable deposit ledger, and no way to verify COD/UPI collections reported by riders.
- **Expected Behaviour:** Dedicated `/admin/payments` console with 3 clean tabs: (1) **Order & Billing Ledger** (`All` / `Outstanding Only` / `Paid` / `Voided`, expandable rows showing **every append-only `payment_entries` row**, Record Full/Partial Payment modal with `Cash`/`UPI`/UTR reference/note, strictly **rejecting overpayment > `outstanding_amount`** with clear error — OR optionally booking excess explicitly as separate credit/advance in future), (2) **Rider-Reported Collections** (pending queue of `"Ramesh collected ₹80 Cash on ORD-1012"` reported by staff in `MVP-15`; Admin clicks `Confirm & Post to Ledger` or `Flag Discrepancy` — **rider reports never silently mark bills Paid!**), (3) **Jar Deposit Ledger** (append-only `DEPOSIT_COLLECTED`, `DEPOSIT_REFUNDED`, `DEPOSIT_FORFEITED_DAMAGE` entries tied to customer & jar, computing exact refundable deposit balance!). Free `wa.me/` pre-filled payment reminder button per outstanding customer.
- **User Flow:** Open `/admin/payments` → review Rider Reports → confirm cash handed over at end of shift → ledger appends entry & updates balance → expand invoice to audit history → record partial UPI payment (₹200 of ₹240 → balance ₹40, status `Partially Paid`) → click `Remind on WhatsApp`.
- **Data Required:** `payments`, `payment_entries` (immutable append-only!), `rider_collection_reports` (`Pending`/`Confirmed`/`Rejected`), `deposit_ledger` (immutable append-only!).
- **Backend Operations:** `GET /api/admin/payments`, `POST /api/admin/payments/:id/entries` (rejects `amount <= 0` OR `amount > outstanding_amount` with `400 OVERPAYMENT_NOT_ALLOWED` — fixes bug #2! Runs atomic `db.batch()`: inserts `payment_entries`, recalculates `amount_paid = SUM(entries)`, `outstanding_amount = amount_due - amount_paid`, updates `status` & linked `orders.payment_status`, writes `audit_logs`), `POST /api/admin/rider-collections/:id/confirm`, `POST /api/admin/deposits` (append-only deposit collect/refund/forfeit).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`). Riders can only submit unconfirmed reports on assigned orders; Customers are read-only.
- **Error Cases:** Overpayment (`₹300` against `₹240` due) → `400 OVERPAYMENT_NOT_ALLOWED` (never silently caps!); negative/zero amount → `400`; double-click submit → `idempotency_key`; refund exceeding held deposit → `400 INSUFFICIENT_DEPOSIT_BALANCE`.
- **Acceptance Criteria:** (1) `amount_paid === SUM(entries.amount)` invariant holds 100% of the time; (2) overpayment rejected explicitly (fixes bug #2); (3) individual `entries[]` visible in expandable ledger; (4) rider collection reports require explicit Admin verification; (5) deposit refunds are transparent & auditable.
- **Testing Requirements:** Property/unit test enforcing ledger sum invariant across partial, exact, overpayment, and void flows; concurrency double-payment test; E2E deposit collect + refund test.

#### `MVP-20` — Admin Overview Dashboard (Real Live Metrics Only) & Slot-Grouped Deliveries
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype `Weekly Order Volume` chart is a **hardcoded literal array** (`Mon:14, Tue:10...`, `SupplierAdminDashboard.tsx:359-368`), `"Cans Delivered (Wk)"` sums **all orders of all time** (lines 133–135), and Deliveries view mixes **all dates** together without a date picker or real `Delivery Failed` filter!
- **Expected Behaviour:**
  - **Overview (`/admin`):** Clean, flat operational cockpit showing **100% live D1-computed metrics** (zero hardcoded arrays!): Today's Orders, Today's Jars Required / Delivered / Pending, Pending Approvals, Open Staff Issues (clickable to Inbox!), Unconfirmed Rider Cash, Cans Delivered This Week (strictly Mon–Sun IST current week!), Outstanding Dues (`₹`), Available Jars at Plant, Jars With Customers, Empties Awaiting Pickup. Compact live **7-day Order Volume** chart (computed from D1 `GROUP BY delivery_date`), Subscription Distribution, and Payment Collection breakdown. Prominent **`Generate Today's / Tomorrow's Subscription Orders`** button.
  - **Deliveries (`/admin/deliveries`):** Date picker (default Today IST), status filter (`All` / `Pending` / `Out for Delivery` / `Completed` / `Failed` / `Cancelled`), grouped cleanly by active slots (`Morning`, `Afternoon`, `Evening`) with slot totals (`Full Required`, `Empties Expected`, `Staff Assigned`), showing quick `Assign` and `Empty Pickups Requested` section (`EMPTY_AWAITING_COLLECTION` jars!).
- **User Flow:** Morning 6:30 AM routine → open `/admin` → see live orders & subscription count → click `Generate Today's Orders` (idempotent) → jump to `/admin/deliveries` for Today → review Morning slot loads → assign riders & jars → monitor completion & exceptions.
- **Data Required:** Live SQL aggregates over `orders`, `subscriptions`, `scheduled_deliveries`, `payments`, `jars`, `notifications`, `rider_collection_reports`.
- **Backend Operations:** `GET /api/admin/dashboard?date=YYYY-MM-DD` (triggers opportunistic idempotent subscription check if stale); `GET /api/admin/deliveries?date=YYYY-MM-DD&status=...` (includes empty-pickup requests!).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Empty DB / Day-1 pilot → crisp `0` metrics + helpful empty-state setup checklist (*"1. Configure price/UPI → 2. Register jars → 3. Add staff → 4. Share booking link"*); never display dummy sample numbers.
- **Acceptance Criteria:** (1) Zero hardcoded chart arrays remain (fixes `SupplierAdminDashboard.tsx:359`); (2) `"Cans Delivered (Wk)"` strictly filters current IST week (fixes lines 133–135); (3) Deliveries view filters by exact date & includes real `'Delivery Failed'` status; (4) Empty-pickup requests surface cleanly alongside scheduled drops.
- **Testing Requirements:** Integration test seeding orders across 2 different weeks & asserting weekly KPI excludes last week's orders; IST timezone boundary test; Rubric check 18 (Hard Gate: zero fake metrics).

#### `MVP-21` — Notifications & Staff Issue Inbox
- **User:** `SUPPLIER_ADMIN` (and concise in-app notice list for `CUSTOMER`).
- **Problem:** Prototype `demoStore.ts:904-918` writes delivery issues to `db.notifications`, **which is never read or rendered anywhere in the entire app** (audit bug #13)!
- **Expected Behaviour:** Bell badge + dedicated `/admin/notifications` inbox showing unread alerts: Staff delivery problems/failed attempts, New orders & cancellations, Customer `"Empty Jar Pickup Requested"` alerts, Unconfirmed rider cash/UPI reports, Offline sync conflict flags. Actions: `Mark Read`, `Mark All Read`, `Open Related Order / Jar`. Customer app gets a clean compact notification sheet showing order accepted/dispatched/delivered/failed/payment-recorded updates.
- **User Flow:** Staff reports `"Gate Locked"` on `ORD-1012` → Admin sidebar/header bell increments → Admin opens `/admin/notifications` → clicks `View ORD-1012` → calls customer via `tel:` / reschedules slot → marks notification read.
- **Data Required:** `notifications` (`id`, `supplier_id`, `target_role`, `user_id`, `customer_id`, `type`, `entity_type`, `entity_id`, `title`, `message`, `read_at`, `created_at`).
- **Backend Operations:** `GET /api/notifications` (role/tenant-scoped + unread count), `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`.
- **Permissions:** `SUPPLIER_ADMIN` (supplier ops alerts); `CUSTOMER` (own `customer_id` alerts only); `DELIVERY_STAFF` (reassignment/urgent dispatch alerts for own `staff_id`).
- **Error Cases:** Clicking deleted/stale entity link → graceful fallback toast; cross-tenant notification read → `404`.
- **Acceptance Criteria:** (1) Every `reportDeliveryProblem`, `mark-empty`, new order, and cancellation creates a **visible, clickable** notification; (2) unread count accurately updates after `Mark Read`.
- **Testing Requirements:** End-to-end test from Staff problem report → Admin bell badge → Inbox view → Mark Read.

#### `MVP-22` — Delivery Staff Management CRUD
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype has **zero Staff CRUD** — delivery staff are frozen in seed data; Admin cannot add/edit/deactivate riders or see jars currently held by each rider.
- **Expected Behaviour:** `/admin/staff` page listing all riders (`Active` / `On Leave` / `Inactive`), mobile, email, vehicle number, assigned Bhagalpur localities, **Today's Assigned Orders**, **Full & Empty Jars Currently in Custody**, and `Pending Sync / Issue` alerts. Actions: `Add Delivery Staff` (creates `delivery_staff` record + binds `users.role='DELIVERY_STAFF'` for their Google/Email login address — server-side invite/pre-bind!), `Edit` (name, mobile, vehicle, assigned areas, status), `Deactivate` (revokes API access cleanly while preserving historical orders/movements — **blocks deactivation warning if rider still holds jars!**).
- **User Flow:** Admin opens `/admin/staff` → `+ Add Staff` (Name, Email for Google/Email login, 10-digit Mobile, Vehicle No., Localities) → rider signs in with that email via Firebase Auth → automatically enters `/staff` role view!
- **Data Required:** `delivery_staff`, `users` (role binding `DELIVERY_STAFF`), `jars` (custody count per `current_staff_id`), `orders` (today count).
- **Backend Operations:** `GET /api/admin/staff`, `POST /api/admin/staff` (creates `delivery_staff` + pre-bound `users` email record), `PATCH /api/admin/staff/:id`, `POST /api/admin/staff/:id/status` (checks active custody jars & returns warning/list before deactivation; revoking sets `users.status='Inactive'`).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Duplicate staff email already bound to another role/tenant → `409`; deactivating staff with 4 assigned jars without acknowledgement → `409 STAFF_HOLDS_JARS` (returns jar list for handover/reassignment first).
- **Acceptance Criteria:** (1) New rider added by Admin gains `/staff` access strictly after Firebase Auth matches bound email; (2) deactivated rider receives `403` on next API call; (3) jars in rider custody are clearly visible before deactivation.
- **Testing Requirements:** Auth binding test (pre-bound email → Google/Email login → gets `DELIVERY_STAFF`, not `CUSTOMER`); deactivation custody-guard test.

#### `MVP-23` — Supplier Settings, Pricing, Service Areas & Delivery Slots
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype has **no Settings screen** (`₹40`, `₹150`, FSSAI, slots, and localities are hardcoded/seeded). `AuthScreen.tsx:11-22` duplicates a hardcoded `BHAGALPUR_LOCALITIES` array (audit bug #14).
- **Expected Behaviour:** `/admin/settings` with 4 clean tabs: (1) **Business & Quality** (Supplier name, address, support phone, WhatsApp number, **14-digit FSSAI license**, **UPI ID** for free `upi://` customer payments, deposit refund policy summary text), (2) **Product & Pricing** (20L jar unit price `₹`, refundable deposit `₹`, max one-time order qty, price change notice: *applies to NEW orders only — never retroactively alters past orders/invoices!*), (3) **Service Areas** (add/toggle Bhagalpur localities & PIN codes — feeds Public Landing & Onboarding live!), (4) **Delivery Slots** (label, start/end time, same-day cutoff time, Active/Inactive).
- **User Flow:** Admin opens `/admin/settings` → updates FSSAI number, UPI ID, unit price `₹45`, toggles `Sabour` locality Active → Public Landing, Onboarding, and new Orders immediately reflect updates.
- **Data Required:** `suppliers`, `products`, `service_areas`, `delivery_slots`, `system_settings`, `audit_logs`.
- **Backend Operations:** `GET /api/admin/settings`, `PATCH /api/admin/settings/supplier`, `PATCH /api/admin/settings/product/:id`, `POST/PATCH /api/admin/settings/service-areas`, `POST/PATCH /api/admin/settings/slots`. Every price change writes an `audit_logs` entry; existing `orders`/`subscriptions` retain snapshot `unit_price`.
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Negative price or deposit → `400`; invalid UPI ID format → `400`; invalid 14-digit FSSAI format → `400`; disabling the last remaining active slot or area → `400`.
- **Acceptance Criteria:** (1) Changing `unit_price` updates **new** orders & Public Landing immediately while **preserving** historical order totals; (2) toggling a locality removes it from Onboarding dropdown immediately (no hardcoded list, fixes bug #14); (3) all edits logged to `audit_logs`.
- **Testing Requirements:** Historical price-immutability test (place order at ₹40 → change price to ₹45 → verify old order still ₹40, new order ₹45); validation unit tests.

#### `MVP-24` — Subscription Admin View & Schedule Management
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** Prototype Admin Subscriptions table lacks **Edit schedule**, upcoming deliveries inspection, and creating a plan for a walk-in/phone customer (`SupplierAdminDashboard.tsx:660-755`).
- **Expected Behaviour:** `/admin/subscriptions` showing all customer plans (filter `Active`/`Paused`/`Cancelled`, search customer/locality), next delivery date, cans/day, weekly total, actions: `Create for Customer`, `Edit Schedule` (cans, days, slot), `Pause`, `Resume`, `Cancel` (with confirm), and `View Upcoming Schedule` (shows next 14 days with status `Scheduled`/`Order Created`/`Completed`/`Skipped`/`Cancelled`).
- **User Flow:** Walk-in customer calls `"Make it 3 jars Mon/Wed/Fri Morning"` → Admin opens `/admin/subscriptions` → `Edit` → updates → future un-ordered `scheduled_deliveries` update cleanly & customer sees change immediately.
- **Data Required:** `subscriptions`, `scheduled_deliveries`, `customers`, `delivery_slots`.
- **Backend Operations:** `GET /api/admin/subscriptions`, reuses `MVP-07` subscription create/edit/pause/resume/cancel endpoints scoped to `supplier_id`.
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id`).
- **Error Cases:** Same validation rules as `MVP-07` (no `0`/`NaN`/empty days).
- **Acceptance Criteria:** (1) Admin can create/edit/pause/resume/cancel plans for customers; (2) upcoming 14-day schedule is inspectable; (3) edits never mutate already-created/completed `orders`.
- **Testing Requirements:** API test verifying edit updates future `Scheduled` rows without modifying existing `Order Created` rows.

---

### Domain F — Reliability, Safety, Audit & Export

#### `MVP-25` — Minimal Audit Log & CSV Operational Export (Trust & Exit-Safety)
- **User:** `SUPPLIER_ADMIN`.
- **Problem:** WaterKard's downtime cautionary tale ([05_COMPETITOR_ANALYSIS.md](file:///home/thededax/Documents/project%20water/project-water-docs/05_COMPETITOR_ANALYSIS.md)) shows suppliers fear vendor lock-in and disappearing data. Also financial/jar disputes require an immutable audit trail.
- **Expected Behaviour:** Admin can view recent critical actions inside `/admin/audit` (or tab in Settings: price changes, payment entries, deposit refunds, jar exceptions, admin order exception completions, staff deactivation, cancellations) and export **clean CSVs** (RFC 4180 escaped, formula-injection sanitized!) for: Orders (date range), Payments/Ledger, Customers, and Jar Inventory.
- **User Flow:** Month-end review → Admin opens `/admin/payments` → clicks `Export CSV` → downloads UTF-8 BOM CSV (Excel/Google Sheets friendly in India).
- **Data Required:** `audit_logs` (immutable insert-only), read projections over `orders`, `payments`, `customers`, `jars`.
- **Backend Operations:** `GET /api/admin/audit-logs?limit=50&cursor=...`, `GET /api/admin/export/:entity?from=&to=` (CSV streamed with `Content-Disposition: attachment`, formula neutralization prefixing `=,+,-,@`).
- **Permissions:** `SUPPLIER_ADMIN` (own `supplier_id` only).
- **Error Cases:** Date range > 92 days on export → `400` (protects D1 free-tier read rows!); zero rows → header-only CSV.
- **Acceptance Criteria:** (1) CSV opens cleanly in Excel/Sheets with `₹` / UTF-8 names preserved and spreadsheet formulas neutralized; (2) `audit_logs` has zero UPDATE/DELETE API endpoints; (3) export capped to 92-day windows to protect D1 free tier.
- **Testing Requirements:** CSV formula-injection unit test (`=CMD|...`); pagination & tenant-isolation test on `audit_logs`.

#### `MVP-26` — URL Routing, Code Splitting, Error Boundaries & Accessibility Baseline
- **User:** All users across all views.
- **Problem:** Prototype uses `useState` tabs (broken browser Back/Forward & deep links), has **no Error Boundary**, eagerly bundles unused `firebase/firestore` + `html5-qrcode` into a **1,001.54 kB single JS chunk** (`dist/assets/index-Bs9TgemR.js`), misses `aria-label` / `htmlFor` / modal `Escape` traps, and relies on external Google Fonts that slow flaky 4G first paint.
- **Expected Behaviour:** Proper React Router URL routes (`/`, `/login`, `/onboarding`, `/app/**`, `/staff/**`, `/admin/**`) with role guards; `React.lazy()` code splitting per role portal + `html5-qrcode` scanner chunk; top-level + route-level Error Boundaries with human-readable recovery (`Reload` / `Go Home`); clean toast timer cleanup on unmount; WCAG 2.2 AA basics (`4.5:1` text / `3:1` UI contrast, visible focus rings, `aria-label` on icon buttons, `htmlFor` labels, `Escape` close & focus restore on modals, `prefers-reduced-motion`).
- **User Flow:** Browser Back button returns to previous view; Customer opening `/` never downloads Admin dashboard or `html5-qrcode` bytes; runtime error shows clean fallback screen instead of white page.
- **Data Required:** N/A (frontend architecture & quality requirement).
- **Backend Operations:** Cloudflare Pages SPA fallback (`_redirects` or Pages auto-fallback excluding `/api/*`) so direct refreshes on `/admin/orders` or `/staff/history` work cleanly.
- **Permissions:** Client route guards mirror (never replace!) server-side RBAC.
- **Error Cases:** Direct navigation to `/admin` by `CUSTOMER` redirects cleanly to `/app` (and any API call returns `403`); unknown route shows clean 404 page with role-home link.
- **Acceptance Criteria:** (1) Initial Landing/Customer JS bundle `< 250 kB` gzip target (down from 278 kB gzip / 1,001 kB raw; **zero** Vite >500 kB chunk warning on entry!); (2) `firebase/firestore` completely absent from build graph; (3) Error Boundary catches forced render throw; (4) `Escape` closes modals & icon buttons have `aria-label`.
- **Testing Requirements:** Vite bundle stats audit; React Error Boundary unit test; keyboard/a11y check via Chrome DevTools (`a11y-debugging`).

---

## 4. Concrete Audit Defect Closure Matrix

Every single bug uncovered in [01_EXISTING_PROJECT_AUDIT.md](file:///home/thededax/Documents/project%20water/project-water-docs/01_EXISTING_PROJECT_AUDIT.md) §6 and §4 is explicitly closed by an MVP requirement:

| Audit Defect | File Reference | Closed By |
|---|---|---|
| ID collision risk (`1001 + orders.length`) | `demoStore.ts:214,252,418` | `MVP-05`, `MVP-07`, `MVP-19` (non-colliding IDs/PKs) |
| Silent overpayment cap vs full `entries[]` | `paymentEngine.ts:24-47` | `MVP-19` (`400 OVERPAYMENT_NOT_ALLOWED` + sum invariant) |
| Unregistered QR `!jar` failures not logged | `demoStore.ts:681,776` | `MVP-15` (nullable `jar_id` in `qr_scan_logs`) |
| Admin vs Customer jar count mismatch | `SupplierAdminDashboard.tsx:623`, `CustomerApp.tsx:98` | `MVP-04`, `MVP-09`, `MVP-18` (canonical custody SQL query) |
| Seeded `ORD-1005` reserves 3 jars for qty 2 | `seedData.ts:277,437-439` | `MVP-17` (seed fix + server `<= order.quantity` cap) |
| 17/20 seeded customers lack logins | `seedData.ts:242` | `MVP-18` (honest walk-in `user_id=NULL` model + link flow) |
| `AVAILABLE_AT_PLANT` logged as `RETURNED_TO_PLANT` | `demoStore.ts:943` | `MVP-12` (distinct `INSPECTION_PASSED` event) |
| Assign modal ignores order qty cap | `SupplierAdminDashboard.tsx:1162-1182` | `MVP-17` (`X / Y` counter + server validation) |
| Assign staff auto-skips to `Out for Delivery` | `demoStore.ts:387-389` | `MVP-17` (stays `Preparing` until explicit dispatch) |
| No validation on `editCans` (`0`, `-1`, `NaN`) | `CustomerApp.tsx:650-657` | `MVP-07` & `MVP-24` (Zod + server checks) |
| No JS/server date/qty check on order create | `demoStore.ts:201-207` | `MVP-05` (server IST date + qty 1–20 + slot cutoff) |
| Dead `allowAdminException` path | `demoStore.ts:849` | `MVP-17` (exposed with mandatory reason + audit log) |
| Orphaned `notifications[]` never rendered | `demoStore.ts:904-918` | `MVP-21` (Admin Inbox + Customer notices) |
| Hardcoded `BHAGALPUR_LOCALITIES` duplication | `AuthScreen.tsx:11-22` | `MVP-01`, `MVP-03`, `MVP-23` (live D1 `service_areas`) |
| No double-submit / in-flight guard | All mutation forms | `MVP-05`, `MVP-07`, `MVP-15`, `MVP-19` (`disabled` + `idempotency_key`) |
| Hardcoded `Weekly Order Volume` chart | `SupplierAdminDashboard.tsx:359-368` | `MVP-20` (live D1 aggregation) |
| `"Cans Delivered (Wk)"` counts all time | `SupplierAdminDashboard.tsx:133-135` | `MVP-20` (strict current IST week filter) |
| Predictable QR tokens + `document.write` XSS | `seedData.ts:74`, `QrCodeDisplay.tsx:55` | `MVP-11` (CSPRNG hashed tokens + `@media print`) |
| Misleading `"Firebase Connected"` banner | `AuthScreen.tsx:86-87` | `MVP-02` (removed; real JWT auth!) |
| All 5+ `firestore.rules` critical flaws | `firestore.rules:25-97` | Retired completely; replaced by server-side RBAC (`10_USER_ROLES_AND_PERMISSIONS.md`) |

---

## 5. Non-Functional Requirements & Free-Tier Guardrails

- **Infrastructure Cost:** Strictly **₹0 / month**, zero billing card attached.
  - Cloudflare Pages (static hosting + unlimited bandwidth for normal pilot scale)
  - Cloudflare Pages Functions (stay comfortably below free **100,000 requests/day** budget — pilot with 150 active customers + 3 staff + 1 admin generates roughly **1,000–5,000 req/day**, leaving >95% headroom!)
  - Cloudflare D1 (SQLite free tier — exact current limits verified by Agent 07 in `15_BACKEND_ARCHITECTURE.md`; bounded pagination, indexed queries, 92-day CSV export cap, avoiding `SELECT *` unbounded scans)
  - Firebase Auth Spark plan (Email/Password + Google Sign-In only; zero SMS/Phone quota usage)
- **Performance (Budget Android / Flaky 4G in Bhagalpur):** Entry JS chunk split via `React.lazy()`; `html5-qrcode` loaded only inside `/staff/scan/*`; `firebase/firestore` removed completely; compact image/SVG footprint.
- **Timezone & Currency:** All dates/cutoffs/KPIs strictly **`Asia/Kolkata` (IST)**; all money strictly **INR (`₹`, `en-IN` grouping, integer paise or validated integer rupees in D1 — no float drift!)**; `font-variant-numeric: tabular-nums` on every price, count, date, and ID.
- **Accessibility & Ergonomics:** WCAG 2.2 AA contrast (`≥ 4.5:1` text, `≥ 3:1` controls/borders), mobile tap targets `≥ 44–48px` on Customer & Delivery Staff apps, visible focus rings, `prefers-reduced-motion` honored, zero decorative GSAP in ops views.
- **Security & Privacy:** HTTPS-only, server-side JWKS JWT verification, parameterized D1 prepared statements (zero SQL string interpolation), strict Zod allowlists, `audit_logs` immutability, no PII inside QR tokens, minimal customer PII exposed to riders (only assigned orders).
- **Observability:** Structured JSON error logs inside Pages Functions (zero PII/tokens logged); human-readable request/error codes surfaced cleanly to users.

---

## 6. Open Field-Validation Assumptions (Must Verify Before Pilot Launch)

No product doc should pretend web research replaces talking to real plants and households in Bhagalpur. Execute the checklist in [06_BHAGALPUR_MARKET_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/06_BHAGALPUR_MARKET_RESEARCH.md) §8 before turning on live orders:

1. Exact street jar price (normal 20L vs chilled camper vs bulk coaching rate) and actual security deposit practices (₹0 vs ₹150 vs ₹200).
2. Exact monthly jar loss/swap rate & replacement cost (quantifies the ROI pitch for serialized QR!).
3. **Physical QR sticker wash/scrub/sunlight durability test** on 20–50 real polycarbonate jars.
4. Partner supplier's valid 14-digit FSSAI license, NABL testing status (Jan 2026 rules), and Bihar Food Safety stance on BIS IS 14543:2024.
5. Exact Bhagalpur delivery slot times (e.g., 6–9 AM vs 7–10 AM) and rider vehicle/smartphone literacy (Hindi vs English).
6. Live Jio/Airtel signal test inside representative Tilkamanjhi/Khanjarpur apartments and Tatarpur narrow lanes.
7. Whether Bisleri@Doorstep / Blinkit / Swiggy Instamart currently stock 20L jars across pin codes `812001`–`812007`.
