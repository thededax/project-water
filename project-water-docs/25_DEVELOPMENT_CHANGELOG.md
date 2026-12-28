# 25 — Development Changelog: Project Water (Pilot MVP)

> **Branch:** `pilot-mvp`
> **Cost Rule:** Strict ₹0 / No-Card (Cloudflare Pages + Pages Functions + D1 + Firebase Auth Spark Email/Google ONLY)

---

## Phase 6 — Backend Foundation (2026-12-28) — Agent 10 (`engineer`)

### Summary
Implemented the full Cloudflare Pages Functions + D1 (SQLite) + Firebase Auth RS256 JWKS backend foundation per `23_IMPLEMENTATION_PLAN.md` (B6.1–B6.12), `29_PARENT_DECISION_LOG.md` (DEC-01..DEC-15), and Docs 16/17/18/20. Existing `src/` frontend UI remains untouched pending Phase 7 integration.

### Completed Changes

#### B6.1 — Packages & Repo Hygiene
- Installed approved runtime dependencies: `react-router@^7.18.8`, `zod@^3.25.76`, `jose@^6.3.1`.
- Installed approved dev dependencies: `wrangler@^4.177.0`, `@cloudflare/workers-types@^5.20261223.1`.
- Zero forbidden SDKs installed (`firebase-admin`, `gsap`, `supabase`, `dotenv`, paid gateways).
- Retired Firestore artifacts (`git rm firestore.rules firestore.indexes.json` — superseded per DEC-12).
- Updated `.gitignore` with `.dev.vars`, `.wrangler/`, `backups/`.
- Created:
  - `wrangler.toml` (Pages output `dist/`, `compatibility_date = "2026-12-01"`, D1 binding `DB`, placeholder vars for `FIREBASE_PROJECT_ID`, `PILOT_SUPPLIER_ID`, `ALLOWED_ORIGINS`).
  - `.dev.vars.example` (no real secrets).
  - `public/_routes.json` (routes **only** `/api/*` to Functions).
  - `public/_headers` (CSP incl. `fonts.googleapis.com`, `fonts.gstatic.com`, `camera=(self)`, Firebase auth origins, `X-Frame-Options: DENY`, `nosniff`, HSTS).
  - `tsconfig.functions.json` (strict Workers runtime types, no DOM lib).

#### B6.2 — D1 Migrations & Synthetic Pilot Seed
- `migrations/0001_initial_schema.sql`:
  - **25 normalized tables**, integer **paise** money columns (`*_paise`), `supplier_id NOT NULL` multi-tenant scoping, FKs enabled (no `PRAGMA foreign_keys = OFF`), CHECK constraints (incl. `'COLLECTION_REPORTED'` on `notifications.category` per DEC-06), composite indexes, and **10 SQLite immutability triggers** protecting `jar_movements`, `qr_scan_logs`, `deposit_ledger`, `audit_logs`, and `payment_entries` (no delete; core fields immutable; single `Pending Verification → Verified/Rejected` transition).
- `migrations/0002_seed_pilot_bhagalpur.sql`:
  - Synthetic Bhagalpur demo/seed dataset (`SUP-BGP-01`, *Ganga Pure Waters — Bhagalpur [DEMO/SEED]*, ₹40 = `4000` paise, ₹150 deposit = `15000` paise).
  - 10 service areas, 3 delivery slots, 1 `20L RO` product, 7 demo users (`@demo.invalid`, zero passwords), 3 delivery staff, 20 customers (3 linked + 17 walk-ins) with reconciled `deposit_ledger`.
  - 50 jars across all 10 statuses using **real CSPRNG SHA-256 hashes** (zero predictable jarId tokens) + matching `jar_movements`.
  - 15 orders (**ISS-06 fixed: `ORD-1005` qty=2 reserves exactly 2 jars `JAR-000021`, `JAR-000022`**), 10 Active + 5 Paused subscriptions, scheduled deliveries due `2026-12-28`, pending customer UPI UTR entry, pending rider collection report, and `COLLECTION_REPORTED` notification.

#### B6.3 — Shared Workers Backend Libraries (`functions/lib/**`)
- `env.ts`, `ids.ts` (IST helpers, cursor encode/decode, RFC 4180 CSV + formula-injection neutralization), `crypto.ts` (128-bit CSPRNG `OW1_<base64url>` tokens, SHA-256 hex, HMAC-SHA256 IP hash, masked preview), `http.ts` (canonical `{ ok, data/error, meta }` envelopes, `requestId`, 64 KB body cap, safe error masking), `auth.ts` (`jose` RS256 JWKS verification with `Cache-Control` caching, single-flight refresh, 60s unknown-`kid` cooldown, strict `iss`/`aud`/`exp`/`iat`/`sub` checks + injectable JWKS fetcher for real-crypto unit tests), `rbac.ts` (D1-authoritative `users` check for instant revocation, `404` anti-enumeration, unified `getUnifiedJarSummary`), `idempotency.ts`, `audit.ts`, `rate-limit.ts`, `validation.ts` (Zod v3 `.strict()` schemas), `ledger.ts` (`credit_paise` overpayment tracking — zero silent cap!), `subscriptions.ts` (dual-trigger idempotent materializer, bounded `LIMIT 50`), `jars.ts` (10-state machine, atomic `INSERT...SELECT` + `EXISTS` deliver/collect scan batches, `UNREGISTERED_JAR` `jar_id=NULL` logging, `MANUAL_ENTRY` fallback).

#### B6.4–B6.10 — Middleware & All 59 REST Endpoints (`functions/**`)
- `functions/_middleware.ts` (strict CORS allowlist, security headers, `OPTIONS`, `x-request-id`, global error handler).
- Implemented **all 58 endpoints** from `17_API_AND_DATA_FLOW_SPECIFICATION.md` **plus #59** `POST /api/v1/staff/orders/:id/report-collection` (DEC-06: creates unconfirmed `Pending Verification` report + Admin `COLLECTION_REPORTED` notification with zero mutation to `amount_paid_paise` until Admin verifies).
- CSV export route `#58` implemented via `functions/api/v1/admin/exports/[file].ts` matching `file === 'ledger.csv'` for reliable Wrangler v4 / Pages dot-path routing.
- **Bugs caught and fixed during Phase 6 testing:**
  - `functions/api/v1/admin/orders/[id]/assign.ts`: Moved `INSERT INTO jar_movements` before `UPDATE jars` inside `db.batch()` so `previous_status` records the true pre-assignment jar state instead of `'ASSIGNED_TO_DELIVERY_STAFF'`.
  - `functions/api/v1/scans/sync.ts`: Aligned `idempotency_keys` request hash payload shape with `staff/scans/{deliver,collect}.ts` so replaying an already-synced scan returns `DUPLICATE` instead of `CONFLICT`.

#### B6.11 — Automated Backend & Security Test Suite (`tests/**`)
- `tests/helpers/mockD1.ts`: Lightweight D1 adapter over Node 24 built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA foreign_keys = ON` and transactional `batch()`.
- `tests/helpers/testJwt.ts`: Real WebCrypto RS256 keypair + mocked JWKS fetcher exercising full `jose` cryptographic verification (zero auth bypass!).
- `tests/backend/schema.test.ts` (3 tests), `tests/backend/auth.test.ts` (4 tests), `tests/backend/api-security.test.ts` (7 tests), `tests/backend/qr-scans.test.ts` (1 comprehensive end-to-end lifecycle test).
- Existing `src/tests/acceptance.test.ts` (14 tests) preserved and green.

### Verification Status
- Local Wrangler D1 migrations: `npx wrangler d1 migrations apply project-water-db --local` — **PASS** (`0001`: 81 cmds ✅, `0002`: 301 cmds ✅).
- Backend + existing tests: `npm run test` — **29 / 29 PASS** (5 test files).
- Functions typecheck: `npx tsc -p tsconfig.functions.json --noEmit` — **0 errors**.
- App typecheck / Vite build / Wrangler Pages Functions bundle check: verified in Phase 6 exit command.

### Notes for Phase 7 (Frontend Integration)
- Phase 7 should connect `src/services/api.ts` directly to `/api/v1/**` with `Authorization: Bearer <Firebase ID Token>` and `Idempotency-Key` headers on mutating POSTs.
- Keep `src/` free of `firebase/firestore`, `Demo@1234`, `document.write()`, and hardcoded charts (`GET /api/v1/admin/dashboard/overview` returns live SQL data including `weeklyOrderVolume` and `depositMismatchCount`).
- CSV export URL is `GET /api/v1/admin/exports/ledger.csv?type=orders|payments|jars`.
- Rider unconfirmed payment report uses `POST /api/v1/staff/orders/:id/report-collection` (DEC-06); `/payments` and `/deposits` return `403` to `DELIVERY_STAFF`.
- Reminder: `0002_seed_pilot_bhagalpur.sql` is **local/staging only** — never apply to production.

---

## Phase 7 — Frontend & Application Integration (2026-12-28) — Agent 10 (`engineer`)

- Replaced legacy `localStorage` + `useState` monoliths with React Router v7 code-split portals (`/`, `/policies`, `/login`, `/signup`, `/forgot-password`, `/onboarding`, `/unauthorized`, `/app/*`, `/delivery/*`, `/supplier/*`, dev-only `/demo`).
- Firebase Auth Spark ONLY (`firebase/app` + `firebase/auth`, zero `firebase/firestore` imports), typed `src/services/api.ts` (`/api/v1/**`), per-user IndexedDB offline scan queue (`src/services/offlineQueue.ts`).
- Removed `printWin.document.write()` XSS from `QrCodeDisplay.tsx` (declarative React JSX + `@media print`), lazy-loaded `html5-qrcode` inside `QrScannerModal.tsx`, retired `AuthScreen.tsx`, `CustomerApp.tsx`, `DeliveryStaffApp.tsx`, `SupplierAdminDashboard.tsx`.
- Bundle dropped from `1,001.54 kB` raw / `278.66 kB` gzip monolith to `259.44 kB` raw / `78.66 kB` gzip entry chunk (lazy portals `5.8–17.1 kB` gz; `html5-qrcode` `110.5 kB` gz on scanner open only).

---

## Phase 9 — Parent-Approved Correction Pass (2026-12-29) — Agent 10 (`engineer`)

### Backend & Security Fixes
- **QA-01 / SEC-01 (High):** Added `functions/api/[[path]].ts` catch-all returning `404` JSON `{ ok: false, error: { code: 'NOT_FOUND', message: 'API route not found.' }, meta: { requestId } }` under `_middleware.ts`.
- **SEC-02 (Medium):** Added `Strict-Transport-Security`, `Permissions-Policy`, and `Content-Security-Policy` headers on API responses in `functions/_middleware.ts`.
- **QA-02 (Medium):** Pre-validated ALL selected jars exist, belong to `supplier_id`, and are assignable before building batch in `functions/api/v1/admin/orders/[id]/assign.ts`, plus SQL-level capacity guard `AND (SELECT COUNT(*) FROM jar_assignments ja WHERE ja.order_id = ? AND ja.status = 'Active') < ?`.
- **QA-03 (Medium):** In `functions/api/v1/orders/[id]/transition.ts`, cancelling an order atomically releases active `jar_assignments` (`status='Cancelled'`), returns assigned/reserved jars to `AVAILABLE_AT_PLANT`, and writes immutable `jar_movements` (`UNASSIGNED_TO_PLANT`).
- **SEC-03 (Low):** Validated optional `jarId` belongs to caller's `supplier_id` (`404` if missing/cross-tenant) in `functions/api/v1/admin/customers/[id]/deposits.ts`.
- **SEC-04 (Low):** Gated pre-authorized staff `INSERT INTO users` on `EXISTS (... user_id IS NULL)` and verified `meta.changes === 1` on both statements in `functions/api/v1/auth/register.ts`.
- Added `tests/backend/phase9-regressions.test.ts` (4 new tests covering QA-01, QA-03, SEC-03, SEC-04).

### Frontend, Accessibility & Design Fixes
- **DA-01 / A11Y-02:** Added `--color-border-input: #647984` in `src/index.css` and applied to `input`, `select`, `textarea` (meets WCAG 2.2 SC 1.4.11 >=3:1).
- **DA-02:** Wrapped all remaining async action buttons in `CustomerPortal.tsx` and `SupplierPortal.tsx` in `try/catch` with `role="status"` / `aria-live="polite"` feedback.
- **DA-03 / A11Y-03:** Raised `Dismiss` (`DeliveryPortal.tsx`) and inline `Verify`/`Reject`/`Review`/`Pass QA` (`SupplierPortal.tsx`) tap targets to `>=44px` (`48px` on Delivery primary actions) and replaced `border-amber-500` with `#92400E` (`border-accent-text`).
- **DA-04:** Made `Profile` directly reachable in `CustomerPortal.tsx` mobile bottom navigation (all 6 tabs visible).
- **A11Y-01:** Added skip-to-content link in `src/App.tsx`, `id="main-content"` landmarks on all pages, and Tab focus trap + focus restore on close in `Modal.tsx` and `QrScannerModal.tsx`.
- **DA-05:** Added separate refundable deposit note in Customer New Order modal and order jar context note in Delivery rider collection report modal.
- **DA-06:** Removed dead `indigo` classes from `src/utils/format.ts` (`grep -rn "indigo" src/` → 0 hits).
- **DA-07:** Added visible catalog error handling in `OnboardingPage` and Google Sign-In button in `SignupPage`.
- **DA-08:** Removed hardcoded `+919800000000` fallback from `src/config/brand.ts` and hardcoded `", Bhagalpur"` from `DeliveryPortal.tsx`.
- **DA-10 / DA-11:** Made mobile hero CTAs full-width stacked (`w-full sm:w-auto`) and raised disabled button contrast to `#556670` on `#E2E8EC` in `src/index.css`.

### Verification Results
- `npx tsc -p tsconfig.app.json --noEmit`: **0 errors**
- `npx tsc -p tsconfig.functions.json --noEmit`: **0 errors**
- `npm run test`: **33 / 33 PASS** (6 test files)
- `npm run build`: **PASS** (`index-D_8Qb8RA.js` `260.27 kB` raw / `79.01 kB` gzip; `CustomerPortal` `6.67 kB` gz; `DeliveryPortal` `6.10 kB` gz; `SupplierPortal` `17.41 kB` gz; `vendor-react` `18.24 kB` gz; `vendor-firebase` `36.12 kB` gz; `html5-qrcode` `110.58 kB` gz; CSS `7.10 kB` gz)
- Live `wrangler pages dev dist --ip 127.0.0.1 --port 8788 --local`:
  - `GET /api/v1/health` → **200** JSON `{ status: 'ok', db: 'ok' }` + HSTS/CSP/Permissions-Policy/X-Frame-Options/nosniff/Referrer-Policy/Vary: Origin
  - `GET /api/v1/nonexistent` → **404** JSON `{ ok: false, error: { code: 'NOT_FOUND', message: 'API route not found.' } }`
  - `OPTIONS /api/v1/orders` (`Origin: https://evil.example`) → **403** `CORS_ORIGIN_DENIED` (no ACAO header)
  - Port 8788 freed and verified cleanly.
