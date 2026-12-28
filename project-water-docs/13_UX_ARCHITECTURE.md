# 13 — UX Architecture & Conversion Strategy: Project Water

> **Document Metadata**
> - **Date:** 2026-12-28
> - **Author:** Agent 06 — UX Architect & Conversion Strategist
> - **Target Market:** Bhagalpur, Bihar, India (initial pilot zones: Tilkamanjhi, Adampur, Bhikhanpur, Khanjarpur, Barari, Tatarpur, Zero Mile, Sabour, Nathnagar)
> - **Brand Note:** `"Project Water"` is the internal codename (current prototype displays `"Organise Water"`; final customer-facing name pending approval via Agent 05). Supplier references use `{SupplierName}` (e.g., demo plant *Ganga Pure Waters*).
> - **Hard Stack & Cost Constraints:** Strict ₹0 / no-card stack — React 19 + Vite + React Router (lazy-loaded SPA on Cloudflare Pages), Pages Functions + D1, **Firebase Auth (Email/Password + Google Sign-In ONLY — zero Phone/SMS OTP)**. Zero paid WhatsApp Cloud API (use zero-cost `wa.me/` deep links). Zero paid Google Maps SDK (use plain landmark-friendly addresses + external Maps links).
> - **Compliance & Quality Grounding:** Aligns with [21_AI_SLOP_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/21_AI_SLOP_RESEARCH.md) (≥48/58 gate, zero hard-gate failures), India CCPA *Dark Patterns Guidelines 2023*, BIS IS 19000:2022, and WCAG 2.2 AA.

---

## 1. UX Design Principles (Anti-Slop, High-Trust Tier-2 Utility)

Every layout decision derives from four realities of Bhagalpur 20L water delivery and the audit findings in [01_EXISTING_PROJECT_AUDIT.md](file:///home/thededax/Documents/project%20water/project-water-docs/01_EXISTING_PROJECT_AUDIT.md) and [06_BHAGALPUR_MARKET_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/06_BHAGALPUR_MARKET_RESEARCH.md):

1. **Utility Before Story (Zero Marketing Bloat):** Customers open the app to reorder a 20L jar in under 10 seconds, check today's slot, or verify how many empty jars they owe. Suppliers open it to dispatch today's run and reconcile jars/cash. Riders open it with one hand in outdoor sunlight to scan jars and finish drops.
2. **Digital Passbook Trust (Anti-Bisleri Playbook):** Competitors like Bisleri@Doorstep draw severe backlash (~2.0–2.3★) for prepaid-only checkout, ₹100 pricing, and locked wallet refunds ([07_COMPETITIVE_FEATURE_MATRIX.md](file:///home/thededax/Documents/project%20water/project-water-docs/07_COMPETITIVE_FEATURE_MATRIX.md)). Our UX shows **exact unit price (`₹40/20L jar`), separate refundable deposit (`₹150/jar`), COD + UPI + partial-payment balances, and append-only jar/payment passbooks** up front — zero drip pricing.
3. **Honest System State (Never Lie to the User):** Unlike the current prototype (which displays `"Firebase Connected"` while reading `localStorage`, plots a hardcoded `Weekly Order Volume` chart, and ignores `db.notifications`), every screen distinguishes **live server-confirmed**, **demo/seeded data**, **cached read-only**, and **`pending_sync` offline-queued** states explicitly.
4. **One SPA, Role-Shaped Workspaces (No Separate Native App for Pilot):** Customer, Supplier Admin, Delivery Personnel, and minimal Platform Admin share one React SPA with **route-level `React.lazy()` code splitting** so a delivery rider on a 2 GB RAM Android device never downloads the supplier dashboard or unused Firebase Firestore code (cutting today's `1,001.54 kB` monolithic bundle dramatically).

---

## 2. Information Architecture (IA)

```text
Project Water SPA (Cloudflare Pages)
├── Public / Guest (no login required — builds trust & checks serviceability first)
│   ├── Landing + Serviceability Check + Upfront ₹ Pricing & Deposit Rules
│   ├── Deposit, Refund & Cancellation Policy (CCPA plain-language sheet)
│   └── Auth (Google 1-tap + Email/Password Sign-In / Sign-Up)
│
├── Customer Portal (/app/*) — Mobile-first passbook & <10s reorder
│   ├── Home (Repeat last order, today's slot, jar/balance strip, WhatsApp help)
│   ├── Order (One-time 20L jar order, slot picker, empty-return count, upfront ₹)
│   │   └── Order Detail (/app/orders/:orderId — step timeline, rider tel/wa, jar IDs, cancel pending)
│   ├── Subscriptions (/app/subscriptions — Weekly plans, pause/skip/edit/resume/cancel)
│   │   └── New Plan (/app/subscriptions/new — CCPA-compliant transparent builder)
│   ├── My Jars (/app/jars — Assigned full/empty counts, Request Empty Pickup, deposit, scan history)
│   ├── Payments (/app/payments — Outstanding due, append-only entries[], manual UPI info, receipt view)
│   └── Profile & Settings (/app/profile — Phone/WhatsApp, landmark address, notifications, help)
│
├── Supplier Admin Console (/supplier/*) — Desktop-first operational dispatch & ledger
│   ├── Today / Overview (Live dispatch counters, exceptions queue, pending approvals — NO fake charts)
│   ├── Orders (Filter/search/date, accept/prepare/reject, order details, admin exception complete)
│   ├── Dispatch & Deliveries (By date & slot, materialize subscription runs, assign staff & X/Y jars)
│   ├── Customers (Search, add/edit manual customer, full profile: orders + jars + subs + payments)
│   ├── Subscriptions (Active/paused/cancelled, edit/skip, materialize scheduled deliveries, create for cust)
│   ├── Jars & QR Inventory (All 10 statuses incl. Reserved/Retired, register jar, valid-only transitions, bulk QR print)
│   ├── Payments Ledger (Passbook entries[], record Cash/UPI/partial/deposit/refund, CSV export, wa.me bill link)
│   ├── Staff Management (Add/edit/leave status, assigned areas, jars currently in rider custody)
│   ├── Notifications / Issues (Renders staff-reported delivery problems — resolves orphaned db.notifications!)
│   └── Settings (Unit price, deposit amount, FSSAI license, slots, active Bhagalpur service areas)
│
├── Delivery Staff Portal (/delivery/*) — One-handed mobile-first route runner
│   ├── Today's Run (Date-matched KPIs ONLY, slot-ordered stops, offline queue banner)
│   ├── Stop Detail (/delivery/orders/:orderId — gate instructions, tel:/wa.me/, start, scan, collect, fail/complete)
│   ├── QR Scanner (/delivery/scan & /delivery/orders/:orderId/scan — continuous scan + manual Jar ID fallback)
│   ├── All Assigned (/delivery/assigned — upcoming/other dates filter)
│   ├── History (/delivery/history — completed drops showing BOTH delivered full & collected empty IDs)
│   └── Profile & Custody (/delivery/profile — active rider custody jars, recent scans, offline queue manager)
│
└── Minimal Pilot Admin (/admin/*) — Deferred multi-supplier UI; minimal read/bootstrap guard only
    ├── Suppliers (Single-pilot plant status, FSSAI verification toggle, onboarding readiness)
    └── System Health & Audit (Pilot error logs, demo-data flag indicator — gated to SUPER_ADMIN)
```

---

## 3. Concrete React Router URL Architecture

Replaces `useState` tabs in `CustomerApp.tsx`, `SupplierAdminDashboard.tsx`, `DeliveryStaffApp.tsx`, and the `sessionStorage` conditional switch in `App.tsx`. Uses **React Router v7 (`react-router`)** with browser history, protected role guards (`RequireAuth`, `RequireRole`), and a **single fallback route (`*`)**.

### 3.1 Public & Auth Routes (Eager + Tiny Chunk)

| Route Path | View / Purpose | Auth Guard | Notes |
|---|---|---|---|
| `/` | Guest Landing & Serviceability Check | Public (redirects authenticated users to role home, or offers "Go to App") | Shows Bhagalpur pin/locality check, upfront `₹40`/20L + `₹150` refundable deposit, slot times, FSSAI badge (only if verified!), and CTA to sign in / order. |
| `/policies` | Pricing, Deposit, Refund & Cancellation Policy | Public | Single plain-language page linked from footer, checkout, and weekly subscription builder (CCPA 2023 compliance). |
| `/login` | Sign In (Google 1-tap + Email/Password) | Public (redirects if signed in) | Supports `?redirect=/app/order&locality=Adampur` to preserve guest intent across login. |
| `/signup` | Create Customer Account (Google or Email/Password) | Public | Minimal fields only. Password reset lives at `/forgot-password`. |
| `/forgot-password` | Firebase Auth Password Reset Email | Public | Zero-cost built-in Firebase email reset; clear spam-folder hint. |
| `/onboarding` | Post-Auth Delivery Details (Optional skip-later phone + locality + landmark) | `CUSTOMER` (incomplete profile) | Only shown if customer has not saved delivery address/locality yet. Keeps signup to 1 tap for Google users. |
| `/unauthorized` | Wrong-Role Guard Page | Any auth | Shows current role + one button back to their own portal home. |
| `/demo` | *(Dev/Staging Build Flag Only)* | Public when `VITE_DEMO_MODE=true` | **Hard-gated out of production pilot bundles.** Houses any quick role preview so prod login stays clean. |

### 3.2 Customer Routes (`/app/*` — Lazy Chunk: `customer`)

| Route Path | Replaces Legacy Tab / Modal | Purpose |
|---|---|---|
| `/app` | `tab === 'home'` | Greeting, quick repeat last order, next delivery status, live jar balance + dues strip, WhatsApp help link. |
| `/app/order` | `tab === 'order'` (top) | New one-time 20L order form (qty, date, slot, expected empty return count, instructions, live `₹` breakdown). |
| `/app/orders` | `tab === 'order'` (bottom list) | Customer's order history & active tracking list with status filters (`Active`, `Delivered`, `Cancelled`). |
| `/app/orders/:orderId` | *New (was missing)* | Dedicated Order Detail: visual step timeline, assigned rider name + `tel:` / `wa.me/`, delivered/collected jar IDs, Cancel button while `Pending`. |
| `/app/subscriptions` | `tab === 'subscriptions'` | Active / Paused / Cancelled weekly plans + upcoming `scheduledDeliveries` list. |
| `/app/subscriptions/new` | `showNewSub` toggle | Transparent CCPA-compliant weekly subscription builder (live weekly total, days, slot, deposit policy, pause/cancel rules). |
| `/app/subscriptions/:subId` | Inline `editId` panel | Edit cans/days/**slot** (fixes missing slot editor & validation bug), Pause, Skip Next Date, Resume, Cancel (with confirmation sheet). |
| `/app/jars` | `tab === 'jars'` | "My Water Jars" passbook summary + assigned jars list + **"Request Empty Pickup"** action + read-only transaction history. |
| `/app/payments` | `tab === 'payments'` | Total outstanding banner, billing records, **expandable append-only `entries[]`**, manual UPI copy/info (`upi://` link optional if supplier configured), receipt view. |
| `/app/payments/:paymentId` | *New (was missing)* | Printable/shareable INR payment receipt detail. |
| `/app/notifications` | *New (orphaned `db.notifications`)* | Order updates, missed delivery alerts, subscription reminders. |
| `/app/profile` | *New (was missing)* | Edit name, optional mobile (for call/WhatsApp), locality (from live `serviceAreas`), landmark address, delivery note, language toggle placeholder (Phase 2: Hindi), Sign Out. |

### 3.3 Supplier Admin Routes (`/supplier/*` — Lazy Chunk: `supplier`)

| Route Path | Replaces Legacy Tab / Modal | Purpose |
|---|---|---|
| `/supplier` | `section === 'overview'` | Today's operational command view: Today's Drops (By Slot), Pending Acceptance queue, Unresolved Issues badge, Full/Empty Jar Reconciliation strip, Today's Cash/UPI Collected vs Due. **Zero fake charts.** |
| `/supplier/orders` | `section === 'orders'` | Filterable/searchable order queue (`?status=Pending&date=YYYY-MM-DD&slot=SLOT_MORNING`). |
| `/supplier/orders/:orderId` | *New (was missing)* | Full Order Detail: customer address/landmark, `instructions` + staff issue logs, jar IDs, Accept/Prepare/Reject/Cancel/Admin-Exception-Complete actions. |
| `/supplier/dispatch` | `section === 'deliveries'` | Date-scoped slot dispatch board (`Morning` / `Afternoon` / `Evening`), **Materialize Today's Subscription Runs** button (idempotent server call), quick Assign Staff & Jars drawer (`?date=YYYY-MM-DD`). |
| `/supplier/customers` | `section === 'customers'` | Searchable customer directory + `+ Add Customer` (phone-order households without app accounts!). Consistent jar count (`WITH_CUSTOMER + EMPTY_AWAITING_COLLECTION`). |
| `/supplier/customers/:customerId` | Truncated Profile modal | Full tabbed/sectioned profile: Address/Landmark, **Orders**, **Subscriptions**, **Assigned Jars & Deposit**, **Payments Ledger**, `wa.me/` quick-message link. |
| `/supplier/subscriptions` | `section === 'subscriptions'` | All subscriptions + status filter + upcoming `scheduledDeliveries` tab + create plan on behalf of customer. |
| `/supplier/subscriptions/:subId` | *New (missing admin edit)* | Edit cans/days/slot, Pause, Skip date, Resume, Cancel. |
| `/supplier/jars` | `section === 'jars'` | Jar Inventory covering **all 10 `JarStatus` states** (incl. `RESERVED_FOR_DELIVERY` and `RETIRED`), search by ID/token, Register New Jar, Bulk QR Print selection (`/supplier/jars/print`). |
| `/supplier/jars/print` | Single-jar popup | Safe React printable A4/sticker sheet (fixes `printWin.document.write` XSS vector!) for 1 or batch QR labels. |
| `/supplier/jars/:jarId` | QR & Lifecycle modal | Valid-transitions-only lifecycle controls (disables invalid states; confirmation for Damaged/Missing/Retired) + full audit trail. |
| `/supplier/payments` | `section === 'payments'` | Passbook-style ledger (`All` / `Outstanding` / `Paid`), **expandable `entries[]`**, record full/partial/deposit/refund payment, `wa.me/` bill share link, CSV export. |
| `/supplier/staff` | *New (was missing)* | Delivery Staff CRUD: add/edit/toggle `Active`/`On Leave`, assigned Bhagalpur localities, vehicle info, live jars in each rider's custody. |
| `/supplier/notifications` | *New (orphaned `db.notifications`)* | Delivery problem reports, failed delivery alerts, empty-jar pickup requests, unread count badge in nav. |
| `/supplier/settings` | *New (was missing)* | Plant profile, 14-digit FSSAI license, ₹/can price, ₹/jar deposit, static UPI ID (for manual verification), slot windows, active `serviceAreas` (replaces hardcoded `BHAGALPUR_LOCALITIES`). |

### 3.4 Delivery Personnel Routes (`/delivery/*` — Lazy Chunk: `delivery`)

| Route Path | Replaces Legacy Tab | Purpose |
|---|---|---|
| `/delivery` | `tab === 'today'` | Today's Run ONLY (date-scoped KPIs match list — fixes prototype mismatch!). Slot-grouped cards, persistent offline queue bar, quick `Scan` FAB/bar. |
| `/delivery/orders/:orderId` | Card buttons only | Full Stop Detail: customer name, landmark, **visible `instructions`**, big `Call` (`tel:`) & `WhatsApp` (`wa.me/`) buttons, `Start Delivery`, Full Jar Scan progress (`1 / 2`), Empty Return count/scan, `Confirm COD/UPI Collected`, `Report Problem / Mark Failed`, `Complete Delivery`. |
| `/delivery/scan` | `tab === 'scanner'` | General QR Scanner (with order context selector) or deep-linked `/delivery/orders/:orderId/scan?mode=deliver|collect`. Lazy-loads `html5-qrcode` inside **this chunk only**. |
| `/delivery/orders/:orderId/scan` | Toggle inside scanner | **Continuous camera scan** (does NOT stop after 1 jar!) + huge `DELIVER FULL` / `COLLECT EMPTY` mode toggle + always-visible manual Jar ID input + honest offline-queue toggle when disconnected. |
| `/delivery/assigned` | `tab === 'orders'` | All assigned orders across dates (with date chips: `Today`, `Tomorrow`, `All`). |
| `/delivery/history` | `tab === 'history'` | Delivered & Failed stops showing **both** `deliveredFullJarIds` AND `collectedEmptyJarIds` + collection confirmation status. |
| `/delivery/profile` | `tab === 'profile'` | Rider info, `Jars Currently in Your Custody` list, recent scan logs, **Offline Queue Manager** (retry/inspect failed syncs), Sign Out. |

### 3.5 Minimal Admin / Pilot Routes (`/admin/*` — Lazy Chunk: `admin`)

> **Pilot Scope Decision:** For the single-supplier Bhagalpur pilot, `/admin/*` stays deliberately minimal — gated strictly behind `SUPER_ADMIN` (or handled via Wrangler/D1 admin runbook until multi-supplier onboarding launches). Do **not** build a bloated multi-vendor marketplace UI for pilot.

| Route Path | Purpose |
|---|---|
| `/admin` | Single-pilot supplier status, FSSAI license check status, aggregate active jars/orders/errors. |
| `/admin/suppliers` | Approve/pause supplier tenants (future multi-supplier readiness). |

---

## 4. Role-Based Navigation System

| Role | Mobile (`360px–767px`) | Tablet (`768px–1023px`) | Desktop (`≥1024px`) |
|---|---|---|---|
| **Guest** | Compact top bar (`Logo` + `Sign In`), single-column content, sticky bottom primary CTA if serviceable. | Centered `max-w-3xl` container. | Clean top header (`Logo`, `Pricing & Policy`, `Sign In`), `max-w-5xl` layout — zero clutter. |
| **Customer** | Fixed bottom nav (**5 items max**, `56–64px` tall + `env(safe-area-inset-bottom)`): `Home`, `Order`, `Subs`, `Jars`, `Pay`. Profile & Notifications icons in `52px` top header. | Centered `max-w-lg` or `max-w-2xl` column with bottom nav (avoids awkward narrow phone strip wasting desktop). | Left rail or top nav bar inside `max-w-4xl` shell with clean 2-column Order/Subs & Passbook layout so desktop feels intentional (not a stretched mobile card!). |
| **Supplier Admin** | Top bar with hamburger (`48×48px` target, `aria-label="Open menu"`), Notifications bell with live badge, page title. Slide-over drawer with Escape/backdrop close + focus trap. | Collapsible rail or slide-over drawer + responsive 2-col KPI strip & horizontal-scroll tables with sticky first column. | Fixed `240px` left sidebar grouped operationally: **Daily Ops** (`Today`, `Orders`, `Dispatch`, `Issues`), **Accounts** (`Customers`, `Subscriptions`, `Payments`), **Assets** (`Jars & QR`, `Staff`), **System** (`Settings`). |
| **Delivery Staff** | **One-handed thumb-zone bottom nav (4 items max, `64px` tall):** `Today`, `Scan` (high-contrast central action), `Assigned`, `History`. Profile & Offline Queue pill in top dark high-contrast header. | Constrained `max-w-md` centered (riders overwhelmingly use 360–412px phones; keeps tap reach consistent). | Same `max-w-md` utility preview frame with hint for admins reviewing rider layout. |

**Navigation Rules:**
- **Zero hidden critical actions:** Never hide edit/cancel/call actions behind hover-only states (breaks touch).
- **Badge honesty:** Notification/issue badges in Supplier nav show live unread count from API (`0` = hidden, never hardcoded).
- **Back-button predictability:** Every modal/sheet on mobile that represents a resource or multi-step flow (e.g., Order Detail, QR Scanner, Assign Staff) uses a real URL or `useSearchParams` so Android hardware Back closes the step cleanly instead of exiting the PWA.

---

## 5. Conversion & Onboarding Strategy (₹0 Firebase Auth — ZERO SMS OTP!)

### 5.1 Why We Do NOT Force Login First (Guest-First Conversion)
Current prototype flaw: Unauthenticated visitors hit a raw login box (`AuthScreen.tsx`) with zero price, locality, or service explanation.
**New Funnel:**
```text
[Shared WhatsApp / Pamphlet / QR Link]
   │
   ▼
1. / (Guest Landing — <10 KB, instant load on 3G/4G)
   • Clear headline: "20L RO Water Jar Delivery in Bhagalpur"
   • Instant upfront pricing: "₹40 / 20L jar · ₹150 refundable deposit · Cash or UPI"
   • Locality Serviceability Check (dropdown from live /api/public/service-areas: Tilkamanjhi, Adampur, Bhikhanpur, etc.)
   • Shows available delivery slots & plain-language deposit rule
   • Primary CTA: "Order Water" or "Start Weekly Plan" (passes ?locality=... to /signup or /login)
   │
   ▼
2. /login or /signup (Zero SMS OTP!)
   • Option A (Recommended, 1-tap): "Continue with Google" (pre-installed on ~99% of Indian Android phones!)
   • Option B (Fallback): Email + Password (with "Show password" toggle, clear inline validation, NO default pre-filled demo creds!)
   • Zero phone verification screen, zero OTP wait, zero ₹ SMS cost
   • Plain-language link: "Need help ordering? Message us on WhatsApp" (wa.me/...)
   │
   ▼
3. /onboarding (1 single screen, <30 seconds — ONLY for first-time customers)
   • Locality (pre-filled from step 1!) + Pin Code (auto-suggested)
   • House/Flat/Shop No. & Street + **Mandatory Landmark** ("Near Manik Sarkar Chowk, Blue Gate")
   • Mobile / WhatsApp Number (optional for browsing, **required before placing first order** so rider can call at gate — labeled clearly: *"Used only by your delivery rider — no OTP or spam"*)
   • Primary CTA: "Save & Continue to Order" (returns directly to `?redirect=` target!)
```

### 5.2 Addressing the "Phone-First India User Without SMS OTP" Friction
- **Problem:** Many Bhagalpur households/riders are used to phone numbers, not remembering email passwords.
- **₹0 Solution:**
  1. **Lead with Google Sign-In** (already logged in on Android Chrome — zero typing, zero password to remember).
  2. **Accept Mobile Number in Profile** (no SMS OTP needed!) and use it strictly for: `tel:` rider calls, `wa.me/` receipts/support, and supplier phone-order lookup.
  3. **WhatsApp-Assisted Onboarding for Non-Tech Customers:** A household can message the supplier on WhatsApp via `wa.me/`. The supplier can create/log their customer profile + phone order inside `/supplier/customers` immediately — **zero lost conversion even if the household never creates a login**.
  4. **Delivery Rider Accounts:** Supplier admin sets up each rider's Google email (or managed email/password) during plant onboarding; riders stay signed in persistently via Firebase Auth IndexedDB persistence (so they do not re-login daily).

---

## 6. CCPA 2023 Compliant Weekly Subscription UX Rules

India's *Guidelines for Prevention and Regulation of Dark Patterns (2023)* explicitly ban **drip pricing**, **subscription traps**, **forced action**, and **basket sneaking**. Every subscription screen MUST enforce:

1. **Zero Hidden Auto-Renewal / Auto-Charge:** Because the pilot uses COD / manual UPI (no auto-debit e-mandate), explicitly state: *"No automatic bank deduction. Pay Cash or UPI on delivery / weekly bill."*
2. **All-In Transparent Formula Visible Live:**
   - `Cans per delivery × Delivery days/week × ₹40/jar = ₹X / week`
   - Separately labeled one-time refundable deposit: *"`+ ₹150 × new jars` refundable deposit (only if you do not have empty jars to swap)"*
   - Delivery charge explicitly stated: *"Delivery fee: ₹0 (included)"* (or exact value from supplier settings).
3. **Explicit Cancellation & Pause Rules Shown Before Confirming:**
   - One-tap **Pause** (indefinite or date-range vacation mode).
   - One-tap **Skip next delivery** (respects slot cut-off time displayed plainly, e.g., *"Edit/skip before 9:00 PM previous evening"*).
   - **Symmetric Cancel:** Cancel button is as easy to find and use as Subscribe (2 taps max: `Cancel Plan` → confirmation bottom sheet showing what happens to future scheduled deliveries and refundable deposit return process — zero guilt-tripping copy!).
4. **Input Validation (Fixes Audit Bug #10):** Cans per delivery strictly stepper-bounded (`1–20` integers, validated client + server). Editing **cans, days, AND slot** works cleanly inside a `<form>` with dirty-state indicator.

---

## 7. Delivery Personnel UX (Same SPA, One-Handed Outdoor Ergonomics)

- **NO separate native app for pilot.** Served at `/delivery/*` as an installable PWA ("Add to Home Screen").
- **Outdoor Sunlight Contrast:** High-contrast `#0F172A` header, solid white cards with crisp `1.5px` slate borders, `≥7:1` primary text contrast, bold `#047857` (emerald) / `#B91C1C` (red) / `#B45309` (amber) scan feedback with **icon + text + optional vibration (`navigator.vibrate`)** — never color alone.
- **Huge Tap Targets:** Primary actions (`Start Delivery`, `Scan Full Jar`, `Scan Empty Jar`, `Complete Drop`, `Call Customer`) are **`48px–56px` tall** full-width or 2-column bottom-thumb buttons.
- **Continuous QR Scan + Manual Fallback:**
  - Fixes current bug (`QrScannerModal.tsx:55-56` stops camera after 1 jar): Keep camera stream alive in **continuous mode** with a `1,200ms` duplicate-scan cooldown and immediate counter update (`Scanned 1 of 2 full jars`).
  - Always show a pinned **"Type Jar ID instead"** input right below the viewfinder for wet/scratched stickers, dark staircases, or budget Android cameras without autofocus.
  - **Strip demo quick-pick chips** (`Wrong Cust`, `Unknown`) completely in production builds.
- **Empty Jar Return Entry:** Supports **both** QR-scanned empty jars AND (when a sticker is damaged/unreadable) a flagged exception note (`manual_empty_count` requiring supplier reconciliation — never silently overwrites serialized jar ledger!).
- **COD / UPI Collection Confirmation:** Riders record **`Cash Received` / `UPI Received (Manual Ref / Check)` / `Pay Later (Unpaid)`** for the stop — clearly tagged **`Rider Reported — Pending Plant Settlement`** until supplier reconciles end-of-day cash/UPI (honest accounting, no fake auto-settled state!).
- **Failed Delivery Reasons (Structured List):** `Customer Unavailable`, `Premises Locked`, `Refused Delivery`, `Wrong / Unreachable Address`, `Damaged Jar — No Spare`, `Payment Issue`, `Other (note)`. Creates an immediate Notification + marks order appropriately instead of dumping raw text into `order.instructions`.

---

## 8. Supplier Dashboard Philosophy (Operational Clarity First)

Replaces the prototype's 10 flat KPI cards + fake `Weekly Order Volume` bar chart with an **exception-and-dispatch-first console**:

1. **Above the Fold (`/supplier`):**
   - **Action Needed Strip** (clickable counts to filtered queues): `Pending Orders (3)`, `Unassigned Today (2)`, `Empty Pickups Requested (1)`, `Open Issues (1)`.
   - **Today's Dispatch Summary by Slot** (`Morning 7–10 AM`, `Afternoon 12–3 PM`, `Evening 5–8 PM`): `Required Cans | Assigned | Delivered | Pending` in crisp `tabular-nums`.
   - **Full / Empty Jar Reconciliation Bar** (replaces mismatched counts!): `At Plant Ready | Reserved | With Staff | With Customers (Full + Empty Awaiting) | Returned (Needs Check) | Damaged / Missing`.
   - **Passbook Cash/UPI Summary:** `Today Billed | Rider-Reported Cash | UPI | Unpaid Balance | Refundable Deposits Held` — strictly computed from real DB rows (zero hardcoded graphs!).
2. **NO Decorative Fake Charts:** Bar charts appear **only** in later post-pilot analytics once real multi-week history exists. Every number on `/supplier` is clickable and traces to real D1 rows.
3. **Demo Data Banner:** If running in staging/demo mode, a persistent non-dismissible slim banner states: `"Demo Workspace — Sample Bhagalpur Data"` (never `"Firebase Connected"`).

---

## 9. Responsive Specifications (Budget Android First)

| Breakpoint | Target Devices | Design Constraints |
|---|---|---|
| **`360px × 640px` (Primary Mobile Floor)** | Budget Redmi / Realme / Samsung A-series Android | **Zero horizontal overflow.** Single-column priority. Min font `13px` body (`14–16px` primary), min `12px` metadata badges (eliminates prototype `text-[10px]`!). Touch targets `≥48×48px` for primary CTAs, `≥44×44px` for nav/icons. Compact header (`52px`) + bottom nav (`60px` + safe area). |
| **`390px–430px` (Standard Mobile)** | Mainstream Android / iPhone | Comfortable `16px` horizontal padding, 2-col compact summary strips where labels fit cleanly without wrapping/truncating `₹` amounts. |
| **`768px` (Tablet / Small Laptop)** | Plant counter tablet | 2-col card/detail splits, collapsible sidebar rail, sticky action footer for forms. |
| **`1280px–1440px` (Desktop)** | Supplier plant office PC | Sidebar `240px` + clean dense tables (`44px` rows, right-aligned `tabular-nums` numeric columns, sticky header, max content `1440px`). Customer portal widens cleanly to `max-w-4xl` with 2-col layout (never narrow phone strip!). |

**Low-Bandwidth & Budget Android Performance Rules:**
- Remove external blocking Google Fonts flash? Use `font-display: swap` + clean system fallback stack so text renders immediately on slow Jio/Airtel 4G. (Prefer self-hosted subset WOFF2 if font is bundled later.)
- Route-level `React.lazy()` + dynamic `import('html5-qrcode')` inside `/delivery/.../scan` only.
- Target initial JS for `/` + `/login` **<120 kB gzip** (down from `278.66 kB` gzip today).
- Zero continuous background animations, zero `backdrop-blur` glassmorphism (GPU lag + contrast risk on budget Android).

---

## 10. Accessibility Specification (WCAG 2.2 AA)

| Standard / Criterion | Concrete Requirement Across Project Water |
|---|---|
| **SC 1.4.3 Contrast (Minimum)** | Body text `≥4.5:1`; large text (`≥18px` bold / `≥24px`) & UI borders/icons `≥3:1`. Solid opaque backgrounds ONLY (no glassmorphism). Delivery Staff aims for `≥7:1` outdoor contrast on key statuses. |
| **SC 1.4.1 Use of Color** | Statuses NEVER use color alone. Always pair **color + icon + text label** (e.g., `[✓] Paid`, `[!] Pending`, `[×] Wrong Customer`, `[↻] Syncing`). |
| **SC 2.5.8 Target Size** | Minimum `24×24px` everywhere; **pilot floor `44×44px`**, primary mobile/rider buttons **`48–56px` tall** with `≥8px` spacing between adjacent destructive/confirm actions. |
| **SC 2.4.7 / 2.4.11 / 2.4.13 Focus** | Visible `2px` high-contrast `focus-visible:outline` ring on every interactive control; sticky headers/bottom nav MUST add `scroll-margin-top`/`scroll-padding-bottom` so focused elements are never obscured. |
| **Keyboard & Modals** | Every modal/drawer supports **`Escape` to close**, initial focus placement, **focus trap** while open, and returns focus to trigger element on close. (Fixes audit §5 gap.) |
| **Forms & Icon Buttons** | Every `<input>`, `<select>`, `<textarea>` paired with `<label htmlFor={id}>`. Every icon-only button (`X`, hamburger, `Minus`, `Plus`, bell, back arrow) has explicit `aria-label`. Inline error messages linked via `aria-describedby` + `aria-invalid="true"`. |
| **Live Announcements** | `role="status"` (`aria-live="polite"`) for offline queue changes, form saves, and successful QR scans. `role="alert"` (`aria-live="assertive"`) for QR validation failures (wrong customer / unregistered jar / already scanned). |
| **SC 2.3.3 Motion & Transparency** | Transitions `≤200ms` (state feedback only). Respect `@media (prefers-reduced-motion: reduce)` and `prefers-reduced-transparency: reduce`. Zero GSAP in operational portals. |
| **Typography & Numerals** | `font-variant-numeric: tabular-nums` on **every** `₹` price, jar count, phone number, order ID, date, and KPI. Ready for Devanagari (`lang="hi"`) line-height (`1.6`) expansion in Phase 2. |

---

## 11. Error, Loading, Empty & Offline State Patterns

### 11.1 Honest Offline Queue States (CRITICAL — Never Falsely Say "Synced"!)

Delivery riders lose signal in Bhagalpur basements, lift shafts, and dense Tatarpur/Khanjarpur lanes. Customer/Supplier actions that require authoritative inventory checks behave honestly:

| State Badge | Visual Treatment | Copy Rule | Allowed Actions |
|---|---|---|---|
| **Online (Idle)** | Subtle dot or hidden (clean chrome) | No intrusive banner when healthy. | All live actions. |
| **Offline — Read-Only (Customer / Supplier)** | Solid amber top bar (`#FEF3C7`, dark `#78350F` text) | *"No internet. Showing last loaded data from {time}. New orders and edits need connection."* | Browse cached info, call/WhatsApp, retry. Order submit button disabled with clear reason. |
| **Queued Locally (`pending_sync`) (Delivery Rider)** | Solid amber bar + count chip + item badge | *"Offline — {N} action(s) saved on phone (NOT synced yet). Will sync when online."* | Rider can continue scanning / recording empty counts / logging COD with client `idempotency_key`. **NEVER show "Delivered ✓" green server badge until server ACK!** Show amber clock **`Saved Offline`**. |
| **Syncing (`syncing`)** | Solid slate/blue-tint bar with crisp static/subtle spinner | *"Syncing {N} saved action(s) with server…"* | Queue locks duplicate retries; shows per-item progress. |
| **Conflict / Sync Failed (`conflict` / `failed`)** | Solid red bar (`#FEE2E2`, `#7F1D1D` text) + badge on Profile | *"{N} action(s) need attention — server rejected (e.g., jar already reassigned). Do NOT clear app data."* | Opens Offline Queue Manager with exact server error, `Retry`, or `Flag for Admin` (copies/sends `wa.me/` summary). |
| **Server Confirmed (`synced`)** | Transient green toast (`3.5s`, dismissible) + green checkmark on row | *"Synced with server at {time}."* | Normal state. |

### 11.2 Loading, Error & Actionable Empty States
- **Loading:**
  - Initial page load: compact structural skeleton rows matching final layout height (prevents layout shift / CLS).
  - Submit actions (`Confirm Order`, `Save Plan`, `Record Payment`, `Accept Order`, `Verify Scan`): button shows inline spinner + `disabled` + `"Saving…"` to **eliminate double-submit duplicates** (fixes audit bug #15!).
- **Error States:**
  - **React Error Boundary** wraps root + each lazy role portal (shows plain-language recovery: `"Something went wrong loading this screen."` + `Reload` + `Go Home` + WhatsApp support link).
  - **Inline API Errors:** Preserve user form input; explain exact cause (*"Could not save order — today's Morning slot closed at 9:30 AM. Choose Afternoon or Tomorrow."*). Never swallow errors silently or show raw JSON/stack traces.
  - **Camera Permission Denied (QR):** Plain-language step-by-step Android Chrome fix (*"Tap lock icon in address bar → Permissions → Camera → Allow"*) + instant focus on **Manual Jar ID input** so rider is never blocked.
- **Empty States (Actionable Day-1 — Zero Sad Mascots):**
  - Never show blank screens or raw `"No data"`. Every empty state states **(1) why empty** + **(2) one concrete primary CTA**.
  - Example: Customer Orders empty → *"No orders yet. Place your first 20L jar order — ₹40/jar, Cash or UPI."* + `[Order Water]`.
  - Example: Supplier Issues empty → *"All caught up. No open delivery issues reported by riders."*

---

## 12. Zero-Cost WhatsApp-Assisted Workflows (`wa.me/` — NO Paid API!)

WhatsApp is the real trust backbone in Bhagalpur ([06_BHAGALPUR_MARKET_RESEARCH.md](file:///home/thededax/Documents/project%20water/project-water-docs/06_BHAGALPUR_MARKET_RESEARCH.md)). Every link uses standard free `https://wa.me/91{10digitPhone}?text={encodeURIComponent(msg)}` — **₹0 cost, zero Meta approval delay**.

| Trigger Point | Actor | Pre-Filled Message Intent |
|---|---|---|
| Guest `/signup` Help | Prospective Customer | *"Namaste, I want to check 20L water jar delivery in {locality}, Bhagalpur."* |
| Order Detail Support | Customer → Supplier | *"Hi {SupplierName}, help with Order #{orderId} ({qty} jars, {date} {slot})."* |
| Rider Approaching Gate | Delivery Staff → Customer | *"Namaste {name}, I am outside/arriving with {qty} 20L water jar(s) for Order #{orderId}. Please keep empty jar(s) ready."* |
| Failed Delivery Escalation | Delivery Staff → Supplier | *"Issue on Order #{orderId} ({locality}): {reason}. Notes: {note}."* |
| Bill / Payment Reminder | Supplier → Customer | *"Namaste {name}, your water bill with {SupplierName} has ₹{outstanding} pending ({period}). Empty jars with you: {jarCount}. Pay Cash/UPI on next delivery."* |
| Deposit Refund Request | Customer → Supplier | *"Hi {SupplierName}, I want to pause/cancel and return {jarCount} empty jar(s) for my ₹{deposit} refundable deposit."* |

> **Privacy Rule:** Phone numbers displayed as `tel:` / `wa.me/` only to **authorized participants** (assigned rider sees customer's phone ONLY while assigned to active order; hidden once completed/cancelled if policy requires).

---

## 13. Key UX Improvements Over Current Prototype

| Audit Defect (`01` / `03`) | Prototype Behavior | New UX Architecture Fix |
|---|---|---|
| No URL routing | `useState` tabs; Back button breaks app | React Router paths for every view/detail/modal; deep-linkable & lazy-loaded. |
| Auth barrier & `"Firebase Connected"` lie | Forces login screen first; misleading banner | Guest-first `/` with locality/price check; Google 1-tap + Email/Pass; honest state badges; `/demo` isolated from prod. |
| Monolithic 1 MB JS bundle | Eagerly loads Firebase Firestore + `html5-qrcode` + all 3 portals | Role-level `React.lazy()` + scanner-only dynamic import; drops unused Firestore. |
| Orphaned `db.notifications` & hidden `instructions` | Riders report issues, nobody sees them | Dedicated `/supplier/notifications` with live badge; `ord.instructions` prominently displayed on Delivery Stop Card & Admin Order Detail. |
| Broken weekly sub edit & hidden rules | Missing slot editor; allows `0`/`NaN`; no cancel confirm | Full `<form>` validation (cans, days, slot); CCPA-compliant pricing/deposit/pause/skip/cancel sheet. |
| Fake KPIs & mismatched jar counts | Hardcoded weekly chart; all-time weekly KPI; Admin vs Customer jar mismatch | Date-scoped KPIs only; zero fake charts; unified jar reconciliation (`WITH_CUSTOMER + EMPTY_AWAITING_COLLECTION`). |
| Multi-jar scan friction | Camera stops after 1 jar; demo quick-pick chips in prod | Continuous scan with cooldown + manual ID fallback + `X / Y` progress; demo chips stripped. |
| Missing Customer core flows | No repeat order, no empty-pickup request, no order cancel, no profile edit, no `entries[]` | `<10s` repeat button on Home; Request Empty Pickup; Cancel Pending; Profile edit; expandable append-only payment entries. |
| Silent offline / double-submit | No network state; rapid click creates duplicate orders | Honest `pending_sync` queue for riders (never fake-synced!); in-flight disabled buttons + server `idempotency_key`. |
| Accessibility gaps | Missing `aria-label`, `htmlFor`, focus traps, `text-[10px]`, no Error Boundary | Full WCAG 2.2 AA baseline, `≥12px` min text, `48px` primary buttons, `Escape`/focus-trapped modals, route Error Boundaries. |
