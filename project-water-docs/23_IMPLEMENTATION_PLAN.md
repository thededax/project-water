# 23 — Master Implementation Plan: Project Water (Pilot MVP)

> **Document Owner:** Agent 09 (`impl-planner` — Prompt Auditor & Implementation Planner)
> **Date:** 2026-12-28
> **Branch:** `pilot-mvp` (base commit `e4bb34e`)
> **Authority:** Strictly governed by [`29_PARENT_DECISION_LOG.md`](./29_PARENT_DECISION_LOG.md) (**DEC-01 through DEC-15**) and [`AGENTS.md`](../AGENTS.md). Whenever older specs (`10_*`, `15_*`, `16_*`, `17_*`, `18_*`) conflict on route prefixes, API paths, CSP fonts, or staff payment reporting, **this plan reflects the resolved Parent decision**.
> **Status:** Ready for **Phase 6 (Backend Foundation)** and **Phase 7 (Frontend Integration)** execution by `engineer`.

---

## 1. Executive Summary & Locked Decisions

| Dimension | Locked Pilot MVP Spec | Governing Decision |
|---|---|---|
| **Display Brand** | `"Organise Water"` centralized in `src/config/brand.ts` (1-line switch to `JalKram` / `SahiJal` / `JarPass` once owner approves) | DEC-07 |
| **Stack (STRICT ₹0, No Card)** | React 19 + Vite 6 + Tailwind v4 + React Router v7 on **Cloudflare Pages** (`dist/`); API on **Cloudflare Pages Functions** (`/api/v1/**`); DB on **Cloudflare D1** (SQLite); Auth on **Firebase Auth Spark** (**Email/Password + Google Sign-In ONLY**) | DEC-01, DEC-02 |
| **Product Model** | Single-supplier pilot (`SUP-BGP-01`, *Ganga Pure Waters — Bhagalpur*, synthetic demo seed locally; real plant bootstrapped in prod via CLI SQL) with `supplier_id NOT NULL` on every table | DEC-03, DEC-04 |
| **Active Portals & Routes** | Public (`/`, `/policies`, `/login`, `/signup`, `/forgot-password`, `/onboarding`, `/unauthorized`), Customer (`/app/*`), Delivery Staff (`/delivery/*`), Supplier Admin (`/supplier/*`), Dev-only (`/demo` gated to `import.meta.env.DEV`). **`/admin` (`SUPER_ADMIN` UI) deferred.** | DEC-04, DEC-05 |
| **Database** | **25 normalized tables**, integer **paise** (`100 paise = ₹1.00`), 5 immutable trigger-protected ledgers, **2 migrations**: `0001_initial_schema.sql`, `0002_seed_pilot_bhagalpur.sql` | DEC-01, Doc 16 |
| **API Surface** | **59 REST endpoints** under `/api/v1/**` (58 from Doc 17 + **#59** `POST /api/v1/staff/orders/:id/report-collection` per DEC-06) | DEC-06, Doc 17 |
| **Subscription Scheduling** | Dual-trigger idempotent materialization (lazy on `ADMIN`/`STAFF` `GET /api/v1/orders` & overview + explicit Admin button). **Zero paid Cron.** | DEC-10 |
| **QR Security & Offline** | 128-bit CSPRNG opaque token `OW1_<base64url>`, **SHA-256 hash stored only**, manual `label_code` fallback (`MANUAL_ENTRY`), `rotate-token`, continuous camera scan, IndexedDB offline queue (`ow_offline_scans_v1`) | DEC-11, Doc 20 |
| **Visual System** | Direction A (*Mineral Petrol & Porcelain* `#0C4A5B` / `#1E3540` / `#B45309` / `#F4F6F7` / `#111C22`), flat solid surfaces, zero gradients/glassmorphism, `tabular-nums`, `>=44–48px` tap targets, Plus Jakarta Sans + Hind + Noto Sans Devanagari + JetBrains Mono (system fallbacks), **NO GSAP** | DEC-08, DEC-09 |
| **Legacy Retirement** | Delete `firestore.rules`, `firestore.indexes.json`, and all `firebase/firestore` imports; remove `Demo@1234` plaintext auth, `sessionStorage` impersonation, misleading `"Firebase Connected"` banner, and `document.write()` XSS in `QrCodeDisplay.tsx` | DEC-12, ISS-01..ISS-13 |
| **Verification Strategy** | **100% local-first** using `wrangler` local D1 + Pages Functions + Node 24 `node:sqlite` Vitest DB tests + local RS256 test JWT fixture + `firebase/auth` real client wiring (cloud tokens unset in shell) | DEC-13 |

### Deferred (Out of Scope for Pilot MVP — DEC-15)
Multi-vendor marketplace, online payment gateways (Razorpay/Stripe), SMS/Phone OTP, paid WhatsApp API, Google Maps JS/Places SDK, live GPS, native mobile app, dynamic pricing, B2B shop, payroll, `SUPER_ADMIN` web portal, GSAP animations.

---

## 2. Reconciled Discrepancies Across Approved Docs

Before writing code, `engineer` MUST use the resolved values below (older doc lines are superseded):

| Topic | Conflicting Older Docs | Authoritative Value for Coding |
|---|---|---|
| Role Route Prefixes | Doc 10: `/app, /staff, /admin`; Doc 15: `/customer, /delivery, /admin` | **DEC-05:** `/app/*` (Customer), `/delivery/*` (Delivery Staff), `/supplier/*` (Supplier Admin). `/admin` reserved for future `SUPER_ADMIN`. `/demo` gated to `import.meta.env.DEV`. |
| API Base Path | Doc 10: `/api/orders`, `/api/auth/me` | **Doc 17 & AGENTS.md:** All endpoints strictly under `/api/v1/**`. |
| Staff Collection Reporting | Doc 17 blocked all staff payment routes | **DEC-06:** Keep `DELIVERY_STAFF` strictly **`403`** on `/payments`, `/deposits`, and verified `payment_entries` mutations; add endpoint **#59** `POST /api/v1/staff/orders/:id/report-collection` creating a `Pending Verification` row + Admin notification with **zero change to `amount_paid_paise`** until Admin verifies. |
| `notifications.category` CHECK | Doc 16 omitted collection report category | Add `'COLLECTION_REPORTED'` to `CHECK (category IN ('DELIVERY_ISSUE', 'PICKUP_REQUEST', 'UPI_SUBMITTED', 'COLLECTION_REPORTED', 'ORDER_UPDATE', 'SYSTEM'))` in `0001_initial_schema.sql`. |
| CSP Fonts Directive | Doc 18 omitted `fonts.gstatic.com` | **DEC-08 / Log §3.3:** `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:;` **plus** full system fallback stack so flaky 4G/offline never stalls rendering. |
| Seed Migration Filename | Doc 15: `0002_seed_bhagalpur_pilot.sql` | Standardize on **`migrations/0002_seed_pilot_bhagalpur.sql`**. |
| Revoked QR Token Response | Doc 20 mentions `REVOKED_TOKEN` | Without a separate token-history table, `jars` stores only the current `qr_token_hash`. Keep schema minimal (25 tables): rotated/old tokens return `422 UNREGISTERED_JAR` (optional `jar_revoked_tokens` hash table deferred post-pilot). |
| `payment_entries` UTR Uniqueness | Doc 16: `UNIQUE(supplier_id, upi_utr_ref)` | Store `upi_utr_ref` as `NULL` (never `""`) for Cash/Adjustment entries; uppercase & trim non-null UTRs before insert. |

---

## 3. Approved Packages & Verified Compatibility

Checked live against npm registry on 2026-12-28 against the existing workspace (`node v24.22.1`, `react 19.3.1`, `react-dom 19.3.1`, `@types/react 19.3.3`, `@types/react-dom 19.3.0`, `vite 6.4.6`, `tailwindcss 4.3.5`, `@tailwindcss/vite 4.3.5`, `typescript 5.7.3`, `vitest 3.2.7`).

### 3.1 Existing Dependencies — Status
- **KEEP:** `react` (`^19.3.1`), `react-dom` (`^19.3.1`), `firebase` (`^11.10.0` — **import `firebase/app` + `firebase/auth` ONLY**), `html5-qrcode` (`^2.3.8` — dynamic import inside `/delivery/.../scan` chunk only), `lucide-react` (`^0.475.0`), `qrcode` (`^1.5.4`), `tailwindcss` (`^4.0.9`), `@tailwindcss/vite` (`^4.0.9`), `@vitejs/plugin-react` (`^4.3.4`), `typescript` (`~5.7.2`), `vite` (`^6.1.1`), `vitest` (`^3.0.7` — **already installed**, do NOT reinstall), `@testing-library/react` (`^16.2.0`), `jsdom` (`^26.0.0`), `@types/qrcode`, `@types/react`, `@types/react-dom`.
- **DO NOT REMOVE `firebase`**, **DO REMOVE** all `firebase/firestore` imports (tree-shakes Firestore out of the Vite bundle).

### 3.2 Exact New Packages to Install (DEC-14)
| Package | Kind | Pinned Range | Registry Latest (2026-12-28) | Compatibility Notes |
|---|---|---|---|---|
| `react-router` | runtime | `^7.18.8` | `7.18.8` (v8 is `8.5.5`) | Pin **v7** (`react >=18`, `react-dom >=18`, `@types/react >=18`) to match Doc 13 APIs cleanly without v8 breaking churn. (v8.5.5 is also peer-compatible with React 19.3.1 if upgraded post-pilot.) |
| `zod` | runtime | `^3.25.76` | `3.25.76` (v4 is `4.6.7`) | Pin **v3.25.x** for rock-solid `.strict()`, `.regex()`, `.int()`, `.flatten()` behavior across existing specs; 100% edge/Workers safe, zero Node deps. |
| `jose` | runtime | `^6.3.1` | `6.3.1` | Pure WebCrypto (`crypto.subtle`) RS256 JWKS verification — zero Node APIs, works natively in Cloudflare Pages Functions. |
| `wrangler` | dev | `^4.177.0` | `4.177.0` | Requires `node >=22.19.0` — container runs `node v24.22.1` (**PASS**). Provides local D1, migrations, and `wrangler pages dev`. |
| `@cloudflare/workers-types` | dev | `^5.20261223.1` | `5.20261223.1` | Strict TS types for `D1Database`, `PagesFunction`, `EventContext`. Note `tsconfig.functions.json` separates Workers types from DOM types. |

**Install command for Phase 6 (run once by `engineer`):**
```bash
npm install react-router@^7.18.8 zod@^3.25.76 jose@^6.3.1 && npm install -D wrangler@^4.177.0 @cloudflare/workers-types@^5.20261223.1
```

**Explicitly FORBIDDEN packages:** `firebase-admin`, `gsap`, `@gsap/react`, `framer-motion`, `@googlemaps/*`, `@supabase/supabase-js`, `prisma`, `dotenv`, `netlify-cli`, paid SDKs, unused Radix bulk installs. *(Plain accessible Tailwind v4 components + `lucide-react` suffice for Pilot; no unapproved `shadcn` bulk install needed.)*

**Zero-Extra-Dep Local SQLite Testing:** Node `v24.22.1` ships built-in **`node:sqlite` (`DatabaseSync`)** (verified present). Phase 6 wraps `DatabaseSync` in a minimal D1 test shim inside `tests/helpers/mockD1.ts` so Vitest executes **real** `0001_initial_schema.sql`, triggers, `UNIQUE` constraints, foreign keys, and `db.batch()` semantics in <1s without installing `@cloudflare/vitest-pool-workers` or `better-sqlite3`.

---

## 4. Target File & Folder Layout

Preserves useful existing pure utilities/engines (`src/utils/format.ts`, `src/components/QrCodeDisplay.tsx` refactored, `src/components/QrScannerModal.tsx` refactored) and cleanly adds D1, Pages Functions, shared contracts, config, and lazy portals.

```text
/home/thededax/Documents/project water/
├── wrangler.jsonc                          # [NEW] Pages project config, D1 binding `DB`, compatibility_date
├── tsconfig.json                           # [MOD] Add project reference to tsconfig.functions.json
├── tsconfig.app.json                       # [MOD] Include ["src", "shared"]
├── tsconfig.functions.json                 # [NEW] Workers runtime types (@cloudflare/workers-types), no DOM lib
├── package.json                            # [MOD] Add scripts: api:dev, db:migrate:local, db:seed:local, typecheck
├── index.html                              # [MOD] Title from brand, Plus Jakarta Sans / Hind / JetBrains Mono, favicon SVG
├── .env.example                            # [MOD] Firebase Auth-only vars (drop STORAGE_BUCKET/SENDER_ID)
├── .dev.vars.example                       # [NEW] Local wrangler vars template (never commit .dev.vars)
├── .gitignore                              # [MOD] Add .dev.vars, .wrangler/, backups/
├── firestore.rules                         # [DELETE] DEC-12 (5+ critical flaws; Firestore retired)
├── firestore.indexes.json                  # [DELETE] DEC-12
│
├── public/
│   ├── _routes.json                        # [NEW] Route ONLY /api/* to Functions (static stays unlimited/free)
│   ├── _headers                            # [NEW] Security headers + CSP (incl. fonts.gstatic.com + camera=(self))
│   └── favicon.svg                         # [NEW] Copied from project-water-docs/brand-concepts/assets/favicon-concept-1.svg
│
├── migrations/
│   ├── 0001_initial_schema.sql             # [NEW] 25 normalized tables + indexes + immutability triggers
│   └── 0002_seed_pilot_bhagalpur.sql       # [NEW] Synthetic Bhagalpur demo/seed ONLY (labelled DEMO/SEED, ORD-1005 fixed!)
│
├── shared/                                 # [NEW] Pure TS shared by frontend AND Pages Functions (no DOM/Workers globals)
│   ├── domain.ts                           # Canonical enums, status types, API DTOs, paise types
│   ├── ist.ts                              # Ported Asia/Kolkata helpers from src/utils/format.ts (todayDateIST, addDaysIST, etc.)
│   ├── money.ts                            # Integer paise <-> INR display helpers (formatPaiseINR)
│   ├── stateMachines.ts                    # Order & Jar ALLOWED_TRANSITIONS + role edge guards
│   └── validation.ts                       # Shared Zod v3 .strict() schemas for forms & API bodies
│
├── functions/                              # [NEW] Cloudflare Pages Functions backend (/api/v1/**)
│   ├── _middleware.ts                      # Request ID, CORS allowlist, 64KB cap, security headers, error envelope
│   ├── lib/
│   │   ├── env.ts                          # Env interface (DB, FIREBASE_PROJECT_ID, ALLOWED_ORIGINS, PILOT_SUPPLIER_ID, AUDIT_IP_SALT)
│   │   ├── errors.ts                       # ApiError, okJson(), errorJson(), status mapping
│   │   ├── db.ts                           # UUIDv7/ID helpers, cursor encode/decode, D1 batch/error helpers
│   │   ├── auth.ts                         # Firebase RS256 JWKS verifier (jose + Cache-Control + 60s kid cooldown + test override hook)
│   │   ├── rbac.ts                         # resolveActor(db, jwt), requireRole(), assertTenant(), 404 anti-enum
│   │   ├── idempotency.ts                  # SHA-256 request hash + idempotency_keys read/save + opportunistic prune
│   │   ├── jar-crypto.ts                   # CSPRNG OW1_<base64url> token gen, SHA-256 hex digest, masked preview
│   │   ├── rate-limit.ts                   # Soft D1-backed sliding-window guards (scans, UPI, open orders, abuse alert)
│   │   ├── subscription-engine.ts          # Horizon extension + atomic dual-trigger idempotent materialization (<=50 rows/call)
│   │   ├── payment-engine.ts               # Recompute payments from verified entries (credit_paise, no silent cap!)
│   │   ├── audit.ts                        # audit_logs insert + HMAC-SHA256 IP hash helper
│   │   └── csv.ts                          # RFC 4180 CSV builder + formula-injection neutralization (' prefix)
│   └── api/
│       └── v1/                             # All 59 file-based REST routes (see §6)
│           ├── health.ts
│           ├── me.ts
│           ├── supplier.ts
│           ├── public/suppliers/[supplierId]/catalog.ts
│           ├── auth/register.ts
│           ├── orders/
│           │   ├── index.ts                # GET, POST
│           │   └── [id]/
│           │       ├── index.ts            # GET
│           │       └── transition.ts       # POST
│           ├── subscriptions/
│           │   ├── index.ts                # GET, POST
│           │   └── [id]/
│           │       ├── index.ts            # GET, PATCH
│           │       └── status.ts           # POST
│           ├── scheduled-deliveries/
│           │   ├── index.ts                # GET
│           │   └── [id]/skip.ts            # POST
│           ├── payments/
│           │   ├── index.ts                # GET
│           │   └── [id].ts                 # GET
│           ├── deposits/ledger.ts          # GET
│           ├── jars/
│           │   ├── index.ts                # GET
│           │   └── [id].ts                 # GET
│           ├── notifications/
│           │   ├── index.ts                # GET
│           │   └── [id]/read.ts            # PATCH
│           ├── customer/
│           │   ├── payments/[id]/submit-upi.ts     # POST
│           │   └── jars/[id]/request-pickup.ts     # POST
│           ├── staff/
│           │   ├── me/custody.ts                   # GET
│           │   ├── orders/[id]/
│           │   │   ├── start.ts                    # POST
│           │   │   ├── complete.ts                 # POST
│           │   │   ├── report-issue.ts             # POST
│           │   │   └── report-collection.ts        # POST (#59 DEC-06!)
│           │   └── scans/
│           │       ├── deliver.ts                  # POST
│           │       └── collect.ts                  # POST
│           ├── scans/sync.ts                       # POST
│           └── admin/
│               ├── supplier.ts                     # PATCH
│               ├── service-areas/
│               │   ├── index.ts                    # POST
│               │   └── [id].ts                     # PATCH
│               ├── delivery-slots/
│               │   ├── index.ts                    # POST
│               │   └── [id].ts                     # PATCH
│               ├── customers/
│               │   ├── index.ts                    # GET, POST
│               │   └── [id]/
│               │       ├── index.ts                # GET, PATCH
│               │       └── deposits.ts             # POST
│               ├── staff/
│               │   ├── index.ts                    # GET, POST
│               │   └── [id].ts                     # PATCH
│               ├── orders/[id]/
│               │   ├── assign.ts                   # POST
│               │   └── complete-exception.ts       # POST
│               ├── subscriptions/materialize.ts    # POST
│               ├── payments/[id]/entries.ts        # POST
│               ├── payment-entries/[entryId]/verify.ts # POST
│               ├── jars/
│               │   ├── index.ts                    # POST
│               │   └── [id]/
│               │       ├── rotate-token.ts         # POST
│               │       └── transition.ts           # POST
│               ├── qr-scan-logs.ts                 # GET
│               ├── dashboard/overview.ts           # GET
│               ├── audit-logs.ts                   # GET
│               └── exports/ledger[.]csv.ts         # GET (Pages Functions literal dot route; verify locally!)
│
├── tests/                                  # [NEW] Backend, schema, security & auth tests
│   ├── helpers/
│   │   ├── mockD1.ts                       # Lightweight D1Database adapter over Node 24 node:sqlite DatabaseSync
│   │   └── testJwt.ts                      # Ephemeral WebCrypto RS256 keypair + JWKS mock for auth/API tests
│   ├── schema.test.ts                      # Triggers, constraints, FK, seed integrity (ORD-1005 = 2 jars!), reconciliation
│   ├── auth.test.ts                        # RS256 verify, alg:none, exp, wrong aud/iss, unknown kid cooldown
│   ├── rbac-tenant.test.ts                 # Cross-tenant 404, staff 403 on payments/deposits, #59 unverified report, mass assignment
│   ├── qr-scans.test.ts                    # CSPRNG token entropy, hash-only, double-scan, qty cap, unregistered log, custody
│   ├── payments-deposits.test.ts           # Overpayment credit_paise, duplicate UTR 409, manual verify, deposit ledger sum
│   ├── subscriptions.test.ts               # Dual-trigger materialization idempotency, pause/skip/edit, horizon extension
│   └── csv-export.test.ts                  # Formula injection neutralization, row cap
│
└── src/
    ├── config/
    │   └── brand.ts                        # [NEW] Single source of truth for brand name, support WA/phone copy, tagline
    ├── index.css                           # [MOD] Direction A Tailwind v4 @theme tokens, tabular-nums, print CSS, reduced-motion
    ├── main.tsx                            # [MOD] Mount React Router BrowserRouter + root ErrorBoundary + AuthProvider
    ├── App.tsx                             # [MOD] Route definitions with React.lazy() per portal + RequireAuth/RequireRole
    ├── services/
    │   ├── firebase.ts                     # [NEW] Replaces src/lib/firebase.ts (firebase/app + firebase/auth ONLY; NO firestore!)
    │   ├── api.ts                          # [NEW] Typed fetch wrapper, attaches Bearer ID token & Idempotency-Key, error parser
    │   ├── offlineQueue.ts                 # [NEW] IndexedDB ow_offline_scans_v1 (per-user isolation, online sync, max 50 items)
    │   ├── jarLifecycle.ts                 # [KEEP/MIGRATE] Reuse logic in shared/stateMachines.ts; keep pure compat tests passing
    │   ├── paymentEngine.ts                # [KEEP/DEPRECATE] Replaced by functions/lib/payment-engine.ts
    │   ├── subscriptionEngine.ts           # [KEEP/DEPRECATE] Replaced by functions/lib/subscription-engine.ts
    │   └── demoStore.ts                    # [GATE/RETIRE] Moved behind import.meta.env.DEV (/demo only) or retired once /demo done
    ├── lib/
    │   └── firebase.ts                     # [DELETE] Once all imports switch to src/services/firebase.ts
    ├── components/
    │   ├── BrandMark.tsx                   # [NEW] Concept 1 Indexed Vessel SVG (light/dark/mono)
    │   ├── ErrorBoundary.tsx               # [NEW] Root & portal error boundary with reload/home/WA fallback
    │   ├── OfflineBanner.tsx               # [NEW] Honest online/offline/pending_sync/conflict banners
    │   ├── ConfirmDialog.tsx               # [NEW] Focus-trapped Escape-closable accessible modal/sheet (replaces window.confirm)
    │   ├── StatusBadge.tsx                 # [NEW] Color + icon + label semantic badges (WCAG SC 1.4.1)
    │   ├── QrCodeDisplay.tsx               # [MOD] Strip printWin.document.write XSS; use declarative React @media print
    │   ├── QrScannerModal.tsx              # [MOD] Lazy-import html5-qrcode, continuous scan + 1.5s debounce, manual fallback, remove demo chips in prod
    │   └── AuthScreen.tsx                  # [MOD] Google 1-tap + Email/Pass, remove Demo@1234 & fake "Firebase Connected" banner
    ├── context/
    │   └── AuthContext.tsx                 # [NEW] Firebase Auth state + /api/v1/me hydration + onboarding redirect + logout queue warning
    ├── utils/
    │   └── format.ts                       # [MOD] Re-export IST & paise helpers from shared/
    ├── pages/
    │   ├── public/                         # [NEW] LandingPage.tsx, PoliciesPage.tsx, LoginPage.tsx, SignupPage.tsx, ForgotPasswordPage.tsx, OnboardingPage.tsx, UnauthorizedPage.tsx
    │   ├── customer/                       # [NEW] Split CustomerApp (lazy chunk): CustomerLayout, Home, OrderNew, OrdersList, OrderDetail, Subscriptions, SubscriptionNew, SubscriptionDetail, MyJars, Payments, PaymentReceipt, Notifications, Profile
    │   ├── delivery/                       # [NEW] Split DeliveryStaffApp (lazy chunk): DeliveryLayout, TodayRun, StopDetail, ScanPage, AssignedList, History, ProfileCustody
    │   ├── supplier/                       # [NEW] Split SupplierAdminDashboard (lazy chunk): SupplierLayout, Overview, Orders, OrderDetail, Dispatch, Customers, CustomerDetail, Subscriptions, SubscriptionDetail, Jars, JarDetail, JarsPrintSheet, Payments, Staff, Notifications, Settings
    │   └── dev/
    │       └── DemoSandboxPage.tsx         # [NEW] Strictly lazy-loaded ONLY when import.meta.env.DEV === true
    └── tests/
        ├── setup.ts                        # [KEEP]
        └── acceptance.test.ts              # [MOD] Keep pure domain tests green + add UI component tests
```

*(Note on `src/interfaces/*`: Decompose legacy 968/1405/612-LOC monoliths into focused `src/pages/{customer,supplier,delivery}/*` modules during Phase 7 and remove the old files once every route is wired and tested.)*

---

## 5. Database Migrations (`migrations/`)

### `migrations/0001_initial_schema.sql`
Implement all **25 tables**, composite indexes, `CHECK` constraints, and **6 immutability triggers** from [`16_DATABASE_SCHEMA_AND_ERD.md`](./16_DATABASE_SCHEMA_AND_ERD.md) **with these exact locked adjustments:**
1. **`notifications.category`** CHECK includes `'COLLECTION_REPORTED'` (for DEC-06 endpoint #59).
2. **`payment_entries`**: Keep `UNIQUE(supplier_id, upi_utr_ref)` (multiple `NULL`s allowed in SQLite); `trg_payment_entries_no_delete` and `trg_payment_entries_immutable_core` protect financial core fields while allowing single transition `Pending Verification` → `Verified` / `Rejected`.
3. **Immutable Triggers** (`RAISE(ABORT, ...)`): `jar_movements` (no update/delete), `qr_scan_logs` (no update/delete), `deposit_ledger` (no update/delete), `audit_logs` (no update/delete), `payment_entries` (no delete; core fields immutable).
4. **No `PRAGMA foreign_keys = OFF;`** anywhere in D1 migrations.
5. **All money columns end in `_paise INTEGER NOT NULL`**. Zero floats.
6. **Unified jar count query** shared in backend helper: `WITH_CUSTOMER` + `EMPTY_AWAITING_COLLECTION` = `totalWithCustomer`, broken into `activeFull` and `emptyAwaiting`.

### `migrations/0002_seed_pilot_bhagalpur.sql` (**LOCAL & STAGING ONLY — NEVER PROD!**)
Synthetic realistic Bhagalpur dataset clearly labelled **`[DEMO/SEED]`**:
- **1 supplier:** `SUP-BGP-01` — `Ganga Pure Waters — Bhagalpur (Demo Seed)`, `price_per_can_paise = 4000` (₹40), `jar_deposit_paise = 15000` (₹150), `upi_vpa = 'gangapure.demo@upi'`, `fssai_license = 'DEMO-10000000000000'`.
- **10 Bhagalpur `service_areas`:** Tilkamanjhi (`812001`), Adampur (`812001`), Khanjarpur (`812001`), Barari (`812003`), Bhikhanpur (`812001`), Zero Mile (`812002`), Sabour (`813210`), Tatarpur (`812002`), Nathnagar (`812006`), Manik Sarkar (`812001`). *(Marked realistic locality names; verify exact pincodes during field launch.)*
- **3 `delivery_slots`:** `SLOT_MORNING` (`7:00 AM – 10:00 AM`), `SLOT_AFTERNOON` (`12:00 PM – 3:00 PM`), `SLOT_EVENING` (`5:00 PM – 8:00 PM`).
- **1 `product`:** `PROD-20L-RO` (`20L RO Drinking Water Jar`, `volume_litres = 20`, `unit_price_paise = 4000`, `deposit_paise = 15000`).
- **Users (zero passwords!):** Synthetic `firebase_uid` placeholders (`seed_uid_admin_01`, `seed_uid_staff_01..03`, `seed_uid_cust_01..03`) clearly labelled `@demo.invalid` / `*.demo`.
- **3 `delivery_staff`:** With normalized `staff_service_areas`.
- **20 `customers`:** 3 linked to demo users + 17 walk-in (`user_id = NULL`), matching `deposit_ledger` entries summing exactly to `customers.deposit_balance_paise`!
- **50 `jars`:** `JAR-000001`..`JAR-000050`, using **pre-computed SHA-256 hashes** of documented *synthetic dev-only tokens* (`OW1_SEED_...`), zero predictable math formulas! Distributed realistically across `AVAILABLE_AT_PLANT`, `RESERVED_FOR_DELIVERY`, `ASSIGNED_TO_DELIVERY_STAFF`, `WITH_CUSTOMER`, `EMPTY_AWAITING_COLLECTION`, `RETURNED_TO_PLANT`, `UNDER_INSPECTION`, `DAMAGED`, `MISSING`, `RETIRED`.
- **15 `orders` + `order_items` + `payments` + `payment_entries`:**
  - **FIX ISS-06:** `ORD-1005` (`quantity = 2`) reserves **EXACTLY 2 jars** (`JAR-000021`, `JAR-000022`) — never 3!
  - Includes 1 `Pending Verification` UPI UTR entry and 1 `Pending Verification` staff-reported collection entry so Admin verification UI can be tested locally.
- **10 Active + 5 Paused `subscriptions`** + normalized `subscription_delivery_days` + `scheduled_deliveries` due today (to test lazy materialization!).
- **Seed integrity rule:** Run `0002` against `tests/schema.test.ts` verifying **0 deposit reconciliation mismatches**, **0 payment sum mismatches**, **0 `assigned_jars > order.quantity` violations**, and **latest `jar_movements.new_status === jars.status`**.

### Production Bootstrap SQL Runbook (Phase 11 — Separate from `0002`)
`migrations/bootstrap_prod_example.sql` (commented template, NOT auto-applied by `d1 migrations apply`): founder inserts real Supplier #1 + real `service_areas` + real `delivery_slots` + real `product` + their own real Firebase Auth UID as `SUPPLIER_ADMIN`.

---

## 6. Complete Endpoint Inventory (**59 Endpoints** under `/api/v1/**`)

All **58 endpoints** from [`17_API_AND_DATA_FLOW_SPECIFICATION.md`](./17_API_AND_DATA_FLOW_SPECIFICATION.md) **plus #59** from **DEC-06**:

| Group | Count | Endpoints |
|---|---:|---|
| Health & Public Catalog | 2 | `#1 GET /health`, `#2 GET /public/suppliers/:supplierId/catalog` |
| Auth & Profile | 3 | `#3 POST /auth/register`, `#4 GET /me`, `#5 PATCH /me` |
| Supplier & Reference Data | 6 | `#6 GET /supplier`, `#7 PATCH /admin/supplier`, `#8–9 POST/PATCH /admin/service-areas`, `#10–11 POST/PATCH /admin/delivery-slots` |
| Customers & Deposits | 5 | `#12–15 GET/POST/GET:id/PATCH:id /admin/customers`, `#16 POST /admin/customers/:id/deposits` |
| Delivery Staff | 4 | `#17–19 GET/POST/PATCH:id /admin/staff`, `#20 GET /staff/me/custody` |
| Orders | 9 | `#21–24 GET/POST/GET:id/POST:id/transition /orders`, `#25 POST /admin/orders/:id/assign`, `#26–27 POST /staff/orders/:id/{start,complete}`, `#28 POST /admin/orders/:id/complete-exception`, `#29 POST /staff/orders/:id/report-issue` |
| Subscriptions & Materialization | 8 | `#30–34 /subscriptions*`, `#35–36 /scheduled-deliveries*`, `#37 POST /admin/subscriptions/materialize` |
| Payments & Deposit Ledger (`STAFF` = `403`!) | 6 | `#38–39 GET /payments*`, `#40 POST /customer/payments/:id/submit-upi`, `#41 POST /admin/payments/:id/entries`, `#42 POST /admin/payment-entries/:entryId/verify`, `#43 GET /deposits/ledger` |
| **Staff Collection Report (NEW — DEC-06)** | **1** | **`#59 POST /api/v1/staff/orders/:id/report-collection`** *(see exact contract below!)* |
| Smart QR Jars & Scans | 10 | `#44–46 GET/POST/GET:id /jars`, `#47–48 POST /admin/jars/:id/{rotate-token,transition}`, `#49 POST /customer/jars/:id/request-pickup`, `#50–51 POST /staff/scans/{deliver,collect}`, `#52 POST /scans/sync`, `#53 GET /admin/qr-scan-logs` |
| Analytics, Notifications, Audit, CSV | 5 | `#54 GET /admin/dashboard/overview`, `#55–56 GET/PATCH:id/read /notifications`, `#57 GET /admin/audit-logs`, `#58 GET /admin/exports/ledger.csv` |
| **TOTAL** | **59** | **100% mapped to D1 schema & role guards** |

### Exact Contract for Endpoint **#59** (`DEC-06`)
- **Route:** `POST /api/v1/staff/orders/:id/report-collection` (`functions/api/v1/staff/orders/[id]/report-collection.ts`)
- **Auth / Role:** `DELIVERY_STAFF` ONLY (`CUSTOMER` → `403`, `ADMIN` uses `#41` directly → `403`). Must satisfy `orders.assigned_staff_id = actor.staffId AND orders.supplier_id = actor.supplierId` (else `404`).
- **Headers:** `Authorization: Bearer <JWT>`, `Idempotency-Key: <UUIDv4>`.
- **Request Body (Zod `.strict()`):**
  ```ts
  z.object({
    method: z.enum(['Cash', 'UPI']),
    amountPaise: z.number().int().positive().max(10_000_000), // <= ₹1,00,000 sanity cap
    upiUtrRef: z.string().trim().regex(/^[A-Za-z0-9]{8,22}$/).optional(),
    note: z.string().trim().max(250).optional(),
  }).strict().refine(
    (d) => (d.method === 'Cash' ? !d.upiUtrRef : true),
    { message: 'UPI reference is only allowed when method is UPI', path: ['upiUtrRef'] }
  );
  ```
- **Atomic `db.batch()` Action:**
  1. Look up `payments` row for `order_id = :id AND supplier_id = :supplierId` (if missing, `404`). Verify order status is `Out for Delivery` or `Delivered` (else `422`).
  2. Insert into `payment_entries` with `entry_type = 'PAYMENT'`, `verification_status = 'Pending Verification'`, `recorded_by_user_id = actor.userId`, `upi_utr_ref = method === 'UPI' ? upiUtrRef?.toUpperCase() ?? null : null`, `idempotency_key = idemKey`.
  3. Insert Admin `notifications` row with `category = 'COLLECTION_REPORTED'`, `user_id = NULL`, `title = 'Rider reported collection'`, `entity_type = 'payment_entry'`, `entity_id = :entryId`.
  4. **CRITICAL INVARIANT:** Do **NOT** touch `payments.amount_paid_paise`, `payments.outstanding_paise`, `payments.status`, or `orders.payment_status`! Only `#42 POST /api/v1/admin/payment-entries/:entryId/verify` updates balances.
- **Response (`201`):** `{ ok: true, data: { report: { id, paymentId, method, amountPaise, verificationStatus: 'Pending Verification', upiUtrRef, createdAt }, orderCode } }`
- **Key Errors:** `400` validation, `403` wrong role, `404` unassigned/cross-tenant order, `409` duplicate `upi_utr_ref`, `422` invalid order status.
- **Note on CSV Route `#58`:** In Cloudflare Pages Functions, verify local routing of `functions/api/v1/admin/exports/ledger[.]csv.ts` (or `ledger-csv.ts` with alias / `csv.ts` — verify exact URL `/api/v1/admin/exports/ledger.csv` resolves cleanly under `wrangler pages dev` in Phase 6 Task B6.10!).

---

## 7. Phase 6 — Backend Foundation Task Breakdown (Owner: `engineer`)

Every task lists exact files, deliverables, and pass criteria. Do tasks in order B6.1 → B6.12.

| Task ID | Task & Exact Files | Acceptance Criteria |
|---|---|---|
| **B6.1** | **Install deps & Wrangler/TS configs:** `package.json`, `wrangler.jsonc`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.functions.json`, `public/_routes.json`, `public/_headers`, `.dev.vars.example`, `.gitignore`, delete `firestore.rules` & `firestore.indexes.json` | `npm install` succeeds cleanly; `tsc -p tsconfig.functions.json --noEmit` works; zero `firestore.rules` remain; `_routes.json` includes ONLY `["/api/*"]`; `_headers` includes `fonts.gstatic.com` + `camera=(self)`. |
| **B6.2** | **Shared domain contracts:** `shared/domain.ts`, `shared/ist.ts`, `shared/money.ts`, `shared/stateMachines.ts`, `shared/validation.ts` | Zero DOM/Workers imports; paise-only math; IST helpers pass existing `addDaysIST` DST/boundary tests; Zod `.strict()` rejects unknown fields (`role`, `supplierId`, `unitPrice`, `totalAmount`, `paymentStatus`). |
| **B6.3** | **D1 Schema & Pilot Seed:** `migrations/0001_initial_schema.sql`, `migrations/0002_seed_pilot_bhagalpur.sql` | `npx wrangler d1 migrations apply project-water-db --local` succeeds cleanly; `0002` loads cleanly; `COLLECTION_REPORTED` in `notifications.category`; all 6 triggers abort illegal updates/deletes; `ORD-1005` reserves exactly 2 jars; deposit & payment reconciliation return 0 mismatched rows. |
| **B6.4** | **Edge middleware & core libs:** `functions/_middleware.ts`, `functions/lib/{env,errors,db,audit,csv}.ts` | `x-request-id` attached; strict CORS allowlist (never `*` on auth routes); `>64KB` body returns `413`; CSV neutralizes `=`, `+`, `-`, `@`, `\t`, `\r`; no raw stack/SQL error leaks. |
| **B6.5** | **Firebase RS256 JWKS auth & RBAC:** `functions/lib/auth.ts`, `functions/lib/rbac.ts`, `functions/lib/idempotency.ts`, `functions/lib/rate-limit.ts` | Verifies `alg==='RS256'`, `kid`, sig, `iss`, `aud`, `exp`, `iat`, `auth_time`, `sub`; respects `Cache-Control max-age` + 60s unknown-`kid` cooldown; rejects missing/bad JWT **before** D1 read; resolves role/tenant strictly from D1 `users` (`status='Active'`); cross-tenant/unauthorized IDs return `404`. |
| **B6.6** | **Public, Auth & Supplier endpoints (#1–#11):** `health.ts`, `public/suppliers/[supplierId]/catalog.ts`, `auth/register.ts`, `me.ts`, `supplier.ts`, `admin/{supplier,service-areas/*,delivery-slots/*}.ts` | `/auth/register` rejects `role`/`supplierId`/`customerId`, links pre-authorized staff **only when `email_verified === true`**, creates `CUSTOMER` atomically otherwise. `upiVpa` hidden from `STAFF`. |
| **B6.7** | **Customers, Deposits & Staff endpoints (#12–#20):** `admin/customers/**`, `admin/staff/**`, `staff/me/custody.ts` | Unified `jarSummary` (`WITH_CUSTOMER + EMPTY_AWAITING_COLLECTION`) returned everywhere; walk-in customer `user_id = NULL` never auto-claimed by phone; deposit mutations atomic via `deposit_ledger` + `audit_logs`. |
| **B6.8** | **Orders & Subscriptions endpoints (#21–#37):** `orders/**`, `admin/orders/**`, `staff/orders/[id]/{start,complete,report-issue}.ts`, `subscriptions/**`, `scheduled-deliveries/**`, `admin/subscriptions/materialize.ts`, `functions/lib/subscription-engine.ts` | Server computes `unit_price_paise * qty`; `assign` enforces `assigned + new <= quantity`; dual-trigger materialization creates 0 duplicates under parallel calls (bounded `<=50`/call); order transitions use conditional `WHERE status IN (...)` returning `409` on race. |
| **B6.9** | **Payments, Deposits & #59 endpoint (#38–#43, #59):** `payments/**`, `deposits/ledger.ts`, `customer/payments/[id]/submit-upi.ts`, `admin/payments/[id]/entries.ts`, `admin/payment-entries/[entryId]/verify.ts`, `staff/orders/[id]/report-collection.ts`, `functions/lib/payment-engine.ts` | `STAFF` gets **`403`** on `#38–#43`; `#59` writes `Pending Verification` row + `COLLECTION_REPORTED` notification with **zero** balance mutation; `#41/#42` track excess in `credit_paise` (`status='Overpaid'`, zero silent cap!); duplicate UTR returns `409`. |
| **B6.10** | **QR Jars, Scans, Offline Sync & Analytics/Exports (#44–#58):** `jars/**`, `admin/jars/**`, `customer/jars/[id]/request-pickup.ts`, `staff/scans/{deliver,collect}.ts`, `scans/sync.ts`, `admin/qr-scan-logs.ts`, `admin/dashboard/overview.ts`, `notifications/**`, `admin/audit-logs.ts`, `admin/exports/ledger[.]csv.ts`, `functions/lib/jar-crypto.ts` | `OW1_<128-bit>` CSPRNG tokens returned **once**; only SHA-256 stored; `INSPECTION_PASSED` used (not `RETURNED_TO_PLANT`); deliver/collect use Doc 20 `INSERT...SELECT` + `EXISTS(:ojId)` atomic batch; catch `UNIQUE` rollback & log `ALREADY_SCANNED`; `!jar` logs `UNREGISTERED_JAR` (`jar_id=NULL`); dashboard overview uses **100% live SQL** (current IST week). |
| **B6.11** | **Backend Automated Test Suite (`tests/*.test.ts`):** `mockD1.ts` (`node:sqlite`), `testJwt.ts` (ephemeral RS256), plus all 7 test files | Every test passes via `npm test`: JWT spoofing/alg:none/kid cooldown, cross-tenant `404`, staff `403` on payments, `#59` unverified invariant, mass assignment rejection, double-scan & qty-cap races, unregistered scan logging, overpayment `credit_paise`, UTR uniqueness, materialization idempotency, deposit reconciliation, CSV injection neutralization. |
| **B6.12** | **Local Miniflare Verification:** `npm run build` (or stub `dist/`) + `npx wrangler pages dev dist --local` smoke test script | `GET /api/v1/health` returns `200 { ok: true, db: 'ok' }`; `GET /api/v1/admin/exports/ledger.csv` resolves at exact `.csv` path; unauth protected route returns `401` before D1 read; static assets bypass Functions. |

---

## 8. Phase 7 — Frontend Integration Task Breakdown (Owner: `engineer`)

| Task ID | Task & Exact Files | Error / Loading / Empty / Offline States & Acceptance Criteria |
|---|---|---|
| **F7.1** | **Brand config, design tokens & typography:** `src/config/brand.ts`, `src/index.css`, `index.html`, `public/favicon.svg`, `src/components/BrandMark.tsx` | Direction A tokens (`#0C4A5B`, `#1E3540`, `#B45309`/`#92400E`, `#F4F6F7`, `#111C22`), zero gradients/glassmorphism, `tabular-nums` utility, `prefers-reduced-motion` block, Plus Jakarta Sans + Hind + Noto Sans Devanagari + JetBrains Mono w/ system fallback, Concept 1 SVG mark. |
| **F7.2** | **Firebase Auth-only + API client + Offline Queue:** `src/services/firebase.ts`, delete `src/lib/firebase.ts`, `src/services/api.ts`, `src/services/offlineQueue.ts`, `src/context/AuthContext.tsx` | **Zero** `firebase/firestore` imports anywhere in `src/` (verify via `grep` and Vite build output!). `api.ts` attaches Firebase ID token + `Idempotency-Key` + maps `401/403/404/409/422/503` cleanly. `offlineQueue.ts` persists `ow_offline_scans_v1` in IndexedDB with per-`actorUserId` isolation, max 50 items, `pending_sync` / `syncing` / `conflict` / `failed` states, and logout warning if unsynced > 0. |
| **F7.3** | **Shared accessible UI shell:** `src/components/{ErrorBoundary,OfflineBanner,ConfirmDialog,StatusBadge}.tsx`, `src/components/QrCodeDisplay.tsx` | Root + per-portal ErrorBoundary (reload/home/WA link); `ConfirmDialog` traps focus & closes on `Escape` (zero `window.confirm`); `StatusBadge` pairs color + icon + text; **`QrCodeDisplay.tsx` completely removes `printWin.document.write()`** and uses declarative React `@media print`. |
| **F7.4** | **Router & Public / Auth pages:** `src/main.tsx`, `src/App.tsx`, `src/pages/public/*` | React Router v7 with `React.lazy()` chunks for `/app/*`, `/delivery/*`, `/supplier/*`, and dev-only `/demo`. Guest `/` shows live locality check (`#2 catalog`), upfront `₹40/20L` + `₹150` refundable deposit, slots, FSSAI (if verified). `/login` & `/signup` use Google 1-tap + Email/Pass (**NO prefilled `Demo@1234`, NO quick role-switch chips, NO `"Firebase Connected"` banner**). `/onboarding` collects mobile + landmark + locality (`<30s`). `/policies` shows CCPA plain-language rules. |
| **F7.5** | **Customer Portal (`/app/*`):** `src/pages/customer/*` | Mobile-first bottom nav (5 items max) + intentional `max-w-4xl` desktop layout. **Home:** repeat-last-order CTA (`<10s`), live jar & dues strip. **Order:** validated qty/date/slot, expected empties, live paise total, in-flight disabled submit. **Order Detail:** step timeline, rider `tel:`/`wa.me/`, delivered/collected jar IDs, cancel if `Pending`. **Subs:** CCPA-compliant builder, edit cans/days/**slot** inside `<form>`, pause/skip/resume/cancel w/ confirm. **My Jars:** unified count + **Request Empty Pickup** (`#49`) + history. **Payments:** expandable `entries[]` + manual `upi://pay` link + UTR submission (`#40`) + receipt view. **Notifications** (`#55–56`) & **Profile** edit (`#5`). |
| **F7.6** | **Delivery Staff Portal (`/delivery/*`):** `src/pages/delivery/*` | Outdoor high-contrast `#1E3540` header, `48px` primary thumb-zone buttons, **Today's Run** date-scoped KPIs (fixes all-date bug). **Stop Detail:** visible `instructions`, `tel:` + `wa.me/`, `Start Delivery` (`#26`), **Report Collection** (`#59`, labelled *Pending Admin Verification*), `Report Issue` (`#29`), `Complete` (`#27`). **Continuous QR Scanner:** lazy `html5-qrcode`, **stays open after success with 1.5s debounce**, big `DELIVER FULL`/`COLLECT EMPTY` toggle, always-visible manual `label_code` input, camera-denied Android Chrome guidance, **zero demo quick-pick chips in prod**. **History:** shows both delivered & collected IDs. **Profile:** custody jars + **Offline Queue Manager** (retry/inspect conflicts). |
| **F7.7** | **Supplier Admin Console (`/supplier/*`):** `src/pages/supplier/*` | Desktop-first `240px` sidebar + mobile drawer (focus-trapped, Escape close). **Overview:** **100% live SQL** (`#54`), real weekly volume chart + today's slot counts + deposit integrity warning if mismatch > 0 (**zero fake hardcoded arrays!**). **Orders:** search/status/date filters, detail drawer, `instructions` + issue logs, Assign Staff & Jars enforcing `X / Y required`, Admin Exception Complete (`#28`). **Dispatch:** date-scoped slot board + **"Generate Today's Subscription Orders"** button (`#37`). **Customers:** unified jar count, `+ Add Walk-In`, full 4-tab drawer (Orders, Subs, Jars & Deposit Ledger, Payments). **Subscriptions:** edit/pause/skip/resume/cancel. **Jars & QR:** all 10 statuses (incl. `RESERVED_FOR_DELIVERY` & `RETIRED`), register batch (`qrTokenOnce` shown once + instant print), **valid-only lifecycle transitions**, rotate token, React `@media print` bulk sheet (`/supplier/jars/print`), scan failure audit log (`#53`). **Payments:** expandable `entries[]`, **Pending Verification Queue** (verify/reject UTR & `#59` rider reports), record Cash/UPI/Refund/Deposit, `wa.me/` reminder, CSV export (`#58`). **Staff CRUD** (`#17–19`), **Notifications Inbox** (`#55–56`), **Settings** (`#7–11`). |
| **F7.8** | **Bundle, A11y & Dev-Only `/demo` Hygiene:** `src/pages/dev/DemoSandboxPage.tsx` (conditional import only when `import.meta.env.DEV`) | Run `npm run build`: **initial entry chunk `< 120 kB` gzip** (slashed from `278.66 kB` gzip / `1,001.54 kB` raw!); zero `firebase/firestore` in `dist/`; zero `Demo@1234` / `Demo Reset` / quick-pick chips in production bundle (`grep` check!). All forms use `<label htmlFor>`, icon buttons have `aria-label`, min text `12px`, `>=44–48px` targets. |

### Mandatory UI State Matrix (Every Async View in Phase 7)
| State | Required Implementation |
|---|---|
| **Loading** | Compact structural skeleton matching row height (zero layout shift); submit buttons show inline spinner + `disabled` + `"Saving…"` |
| **Empty** | Plain-language explanation of *why* empty + 1 concrete primary CTA (zero blank screens, zero sad mascots) |
| **Error** | Inline friendly error preserving user input; retry button; mapped `ApiError.code` messages (never raw JSON/stack traces) |
| **Offline (Customer/Supplier)** | Solid amber bar: read-only notice with last-loaded timestamp; mutating CTAs disabled with clear reason |
| **Offline (Delivery Rider)** | Amber `Saved Offline (Pending Sync)` badge + queue count chip; **never** shows green `Verified ✓` until server ACK; blocks force-complete while full-jar scans remain pending |

---

## 9. Local-First Verification Strategy (DEC-13)

Because `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `FIREBASE_TOKEN`, and `GOOGLE_APPLICATION_CREDENTIALS` are unset in this environment:

1. **Automated Unit + Real SQLite + Security Tests (`vitest run`):**
   - `tests/helpers/mockD1.ts` wraps Node 24 `node:sqlite` `DatabaseSync` enforcing `PRAGMA foreign_keys = ON`, running `migrations/0001_initial_schema.sql` and `0002_seed_pilot_bhagalpur.sql` verbatim.
   - `tests/helpers/testJwt.ts` generates an ephemeral WebCrypto RS256 keypair inside tests and serves a mocked JWKS response to `functions/lib/auth.ts` so every auth/RBAC/tenant/scan/payment/subscription endpoint handler is exercised end-to-end with **real cryptographic RS256 signatures** (zero auth bypass flags in production code!).
2. **Local Edge Runtime Smoke Test (`wrangler`):**
   - `npx wrangler d1 migrations apply project-water-db --local`
   - `npx wrangler d1 execute project-water-db --local --file=./migrations/0002_seed_pilot_bhagalpur.sql`
   - `npx wrangler pages dev dist --local --d1 DB=project-water-db --binding FIREBASE_PROJECT_ID=local-dev-project --binding PILOT_SUPPLIER_ID=SUP-BGP-01 --binding ALLOWED_ORIGINS=http://localhost:8788,http://localhost:5173`
3. **Real Firebase Auth Client Integration:**
   - Wire `src/services/firebase.ts` directly to real `firebase/auth` (`GoogleAuthProvider` + `EmailAuthProvider`, `browserLocalPersistence`).
   - When `VITE_FIREBASE_*` env vars are absent locally, `/login` shows an **honest** `"Auth not configured for this environment — see FIREBASE_SETUP.md"` message (never fake `"Firebase Connected"` and never silent fallback to `localStorage` in prod!).
4. **Live Browser Visual & A11y Audit (Phase 8):**
   - Inspect built SPA against local `wrangler pages dev` at `1440px`, `390px`, and `360px` using Chrome DevTools MCP (`127.0.0.1:9222`) or headless Chromium for screenshots, contrast, focus rings, bundle check, and the 25-point + W1–W4 AI-slop rubric (≥48/58, zero hard-gate `0`s).

---

## 10. End-to-End Acceptance Criteria & Test Cases (All Core Workflows)

| ID | Workflow | Automated Test / Verification | Pass Condition |
|---|---|---|---|
| **AC-01** | Auth & Role Binding | `tests/auth.test.ts`, `rbac-tenant.test.ts` | Missing/expired/wrong-`aud`/wrong-`iss`/`alg:none` JWT → `401` before D1 query. `/auth/register` with `{role:'SUPPLIER_ADMIN', customerId:'CUST-001'}` → `400` rejected. Suspended user w/ valid JWT → `403`. |
| **AC-02** | Cross-Tenant & Walk-In Isolation | `tests/rbac-tenant.test.ts` | Seed dummy `SUP-BGP-02`: Admin A reading/modifying B's resources → `404`. Customer A reading B's order/jar → `404`. New user with walk-in customer's phone → does NOT claim walk-in profile. |
| **AC-03** | One-Time Order & Price Integrity | `tests/rbac-tenant.test.ts`, UI | Client sending `unitPrice: 1, paymentStatus: 'Paid'` rejected by Zod `.strict()` (`400`). Valid order computes `qty * product.unit_price_paise` server-side; double-submit w/ same `Idempotency-Key` returns cached `201` (1 row created). Past date / qty 0 / qty > max → `400`/`422`. |
| **AC-04** | Staff Assignment & Qty Cap | `tests/qr-scans.test.ts` | Assigning 3 jars to 2-can order (`ORD-1005` regression) → `422`. Concurrent assign of same jar by 2 requests → 1 wins `200`, 1 gets `409`. Status stays `Preparing` (not premature `Out for Delivery`). |
| **AC-05** | Full Jar Deliver & Empty Collect Scans | `tests/qr-scans.test.ts` | Opaque `OW1_` token has 128-bit entropy; DB holds SHA-256 only. Deliver scan moves `ASSIGNED_TO_DELIVERY_STAFF → WITH_CUSTOMER` atomically; double-scan → `422 ALREADY_SCANNED` logged; 3rd jar on 2-can order → `422 ORDER_QUANTITY_MET` logged; unknown QR → `422 UNREGISTERED_JAR` (`jar_id=NULL`) logged; empty collect moves to `ASSIGNED_TO_DELIVERY_STAFF` (NOT plant). |
| **AC-06** | Complete Delivery & Exception | `tests/qr-scans.test.ts` | Staff calling `/complete` with `1/2` delivered → `422`. With `2/2` → `200 Delivered`. Admin `/complete-exception` requires `reason` (≥10 chars) and writes `audit_logs`. |
| **AC-07** | Subscriptions & Materialization | `tests/subscriptions.test.ts` | `2 cans × MWF × ₹40` = `24000` paise/wk. Pause cancels future `Scheduled` rows. Edit updates cans, days, **and slot**. Dual-trigger materialization called twice concurrently yields **exact 1 order per `scheduled_delivery`**, 0 duplicates. |
| **AC-08** | Payments, Overpayment & DEC-06 `#59` | `tests/payments-deposits.test.ts` | `STAFF` calling `#38–#43` → **`403`**. `STAFF` calling `#59 report-collection` creates `Pending Verification` + `COLLECTION_REPORTED` notification with **unchanged `amount_paid_paise`**. Duplicate UTR → `409`. Paying ₹250 on ₹200 due → `amount_paid_paise=25000`, `outstanding_paise=0`, `credit_paise=5000`, `status='Overpaid'`. |
| **AC-09** | Deposits & Ledger Immutability | `tests/schema.test.ts` | `UPDATE`/`DELETE` on `jar_movements`, `qr_scan_logs`, `deposit_ledger`, `audit_logs` throws SQLite `ABORT`. `deposit_ledger` sum === `customers.deposit_balance_paise` for all customers. |
| **AC-10** | Unified Jar Counts & Live Analytics | `tests/schema.test.ts`, UI | Customer & Admin report identical `totalWithCustomer` (`WITH_CUSTOMER + EMPTY_AWAITING_COLLECTION`). Overview `weeklyOrderVolume` matches live IST SQL orders (zero literal arrays). |
| **AC-11** | Offline Queue & Shared Phone Safety | Unit + UI check | Offline scan shows amber `Saved Offline` (never green). Logout warns if `pending_sync > 0`. User B logging in never replays User A's queued scans. Reconnect replays via `#52 /scans/sync` preserving `CONFLICT` items. |
| **AC-12** | XSS, CSV, Bundle & Prod Hygiene | `tests/csv-export.test.ts`, build | Zero `document.write`/`dangerouslySetInnerHTML`/`innerHTML`/`eval` in `src/`. CSV prefixes `=+-@\t\r` with `'`. Zero `firebase/firestore`, `Demo@1234`, `Demo Reset`, quick-pick chips in `dist/`. Initial entry chunk `< 120 kB` gzip. |

---

## 11. Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| **R-01** | `ledger[.]csv.ts` file-based route naming quirk in Pages Functions | Medium | Low | Verify exact `GET /api/v1/admin/exports/ledger.csv` route under `wrangler pages dev` in B6.12; fallback: route via `functions/api/v1/admin/exports/[file].ts` matching `file === 'ledger.csv'`. |
| **R-02** | `node:sqlite` vs Cloudflare D1 subtle SQL behavior delta | Low | Medium | Keep SQL standard SQLite 3.x (no exotic PRAGMAs); run **both** `node:sqlite` unit tests AND `wrangler d1 migrations apply --local` + `wrangler pages dev` smoke tests. |
| **R-03** | Zod v3 vs v4 accidental syntax mixing | Low | Low | Pin `zod@^3.25.76` explicitly in `package.json`; typecheck shared schemas across both `tsconfig.app.json` and `tsconfig.functions.json`. |
| **R-04** | `html5-qrcode` camera stream leak or poor focus on budget Android | Medium | High | Lazy-load only in `ScanPage`, clean up `stop()` in `useEffect` unmount, continuous scan w/ 1.5s debounce, always-visible manual `label_code` fallback. Test on real Android before field launch. |
| **R-05** | Thermal QR stickers peel/blur after washing 20L jars | High (field) | High | Waterproof laminated BOPP vinyl + `label_code` fallback + `rotate-token` flow; field-test 50–100 jars before bulk printing (Doc 12 §8). |
| **R-06** | Unverified Email/Password user trying to link pre-created staff account | Medium | High | Strictly enforce `email_verified === true` on Firebase JWT in `/auth/register` before linking `delivery_staff.pre_authorized_email`. |
| **R-07** | Pages Functions 10ms CPU or 100K/day quota spikes | Low | Medium | `_routes.json` excludes static assets; pre-DB JWT reject; bounded `LIMIT 50` materialization; in-isolate JWKS cache; composite indexes starting with `supplier_id`; soft D1 rate limits. |
| **R-08** | Live cloud deploy credentials unset (ISS-16) | Certain (now) | Medium (deploy only) | Local verification completes Phases 6–8; deliver step-by-step Spark + Pages + D1 deploy runbook for owner execution in Phase 11 (zero credit card). |
| **R-09** | Brand name finalization pending owner decision (DEC-07 / ISS-15) | Low | Low | Centralized `src/config/brand.ts` allows 1-line rename (`JalKram` / `SahiJal` / `JarPass`) prior to pilot launch without touching business logic or DB. |
| **R-10** | Bhagalpur field assumptions (₹40 price, ₹150 deposit, pincodes, COD habit) unverified | Medium | Medium | All prices/deposits/areas live in D1 (`supplier_settings`, `service_areas`, `products`) so Admin updates via `/supplier/settings` with zero redeploy. |

---

## 12. Rollback Plan

1. **Git / Frontend Rollback:** `main` branch remains untouched at `e4bb34e`. All Phase 6–8 work runs on `pilot-mvp`. Any bad frontend deploy on Cloudflare Pages rolls back instantaneously via **Pages Deployments → Rollback to previous deployment** (atomic static + Functions rollback).
2. **D1 Database Rollback (Local & Prod):**
   - **Local:** Delete `.wrangler/state/v3/d1/` and re-run `migrations/0001_initial_schema.sql` + `0002_seed_pilot_bhagalpur.sql`.
   - **Production (≤ 7 days):** Cloudflare D1 automatic Time Travel: `npx wrangler d1 time-travel restore project-water-db-prod --timestamp="<UTC>"`.
   - **Production (> 7 days):** Restore from founder's encrypted weekly `wrangler d1 export` SQL dump into fresh DB, verify ledger checksums (Doc 15 §9), then swap D1 binding.
3. **Migration Discipline:** Strictly expand-before-contract (never drop/rename columns in a single live release). Always keep `0001`+ immutable once applied to staging/prod.
4. **Incident Account Revocation:** Setting `users.status = 'Suspended'` in D1 revokes API access on the very next HTTP request (no waiting for 1-hour Firebase JWT expiry).

---

## 13. Clear Phase Ownership & Exit Gates

| Phase | Owner | Scope | Exit Gate |
|---|---|---|---|
| **Phase 6 — Backend Foundation** | `engineer` | Tasks B6.1–B6.12 (`wrangler.jsonc`, `shared/`, `migrations/`, `functions/api/v1/**` 59 routes, `tests/*.test.ts`) | `tsc` (app + functions) 0 errors, all Vitest backend/security tests PASS, local `wrangler d1` + `pages dev` smoke tests PASS |
| **Phase 7 — Frontend Integration** | `engineer` | Tasks F7.1–F7.8 (`src/config/brand.ts`, Direction A CSS, React Router lazy portals, Firebase Auth-only, API client, offline queue, XSS/slop fixes) | `npm run build` 0 errors, entry chunk `<120 kB` gzip, zero `firestore`/`Demo@1234`/`document.write` in `dist/`, all UI & service tests PASS |
| **Phase 8 — Independent Verification** | `qa-security` (functional/security/E2E/a11y) + `slop-researcher` (visual/anti-slop rubric) | Fresh QA report superseding `QA_REPORT.md` (ISS-14), negative security test execution, live desktop `1440px` + mobile `390px`/`360px` screenshots, 25-point + W1–W4 rubric | Zero Critical/High security findings, all AC-01..AC-12 verified, AI-slop score `>=48/58` with zero hard-gate `0`s |
| **Phase 11 — Owner Cloud Setup & Pilot Launch** | Project Owner | Confirm brand name (DEC-07), connect Firebase Spark (Email+Google only, no card), connect Cloudflare Pages + D1 (no card), run prod bootstrap SQL, field-test real Android QR camera + 50–100 waterproof stickers | Live `/api/v1/health` 200, real test login/order/scan cycle complete |
