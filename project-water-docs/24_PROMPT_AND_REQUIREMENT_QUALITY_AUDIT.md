# 24 — Prompt & Requirement Quality Audit: Project Water

> **Auditor:** Agent 09 (`impl-planner` — Prompt Auditor & Implementation Planner)
> **Date:** 2026-12-28
> **Scope:** Audits (1) the original project brief / legacy root documentation (`PRODUCT_REQUIREMENTS.md`, `MVP_IMPLEMENTATION_PLAN.md`, `QA_REPORT.md`, `DATABASE_ARCHITECTURE.md`), and (2) checks the consolidated approved target docs (`08_PRD`, `10_RBAC`, `13_UX`, `15_Backend`, `16_Schema`, `17_API`, `18_Security`, `20_QR`, `29_PARENT_DECISION_LOG`, `23_IMPLEMENTATION_PLAN`) across all **20 plan-quality dimensions**.
> **Purpose:** Eliminate vague, ambiguous, contradictory, or unverifiable statements *before* Phase 6 coding begins.

---

## 1. Executive Summary

- **Legacy Root Docs Quality Score (Pre-Replan Baseline):** **7 / 40** (`17.5%`) — structurally clear for a browser prototype, **but fatally misleading or underspecified for a real pilot** (fictional `FirestoreAdapter` / `functions/src/index.ts` claims, 0 backend/API/offline/error/a11y/perf/rollback specs, insecure QR token claim, outdated `10/10` QA report).
- **Target Specification Quality Score (Post-Phase 4/5 + `23_IMPLEMENTATION_PLAN.md`):** **39 / 40** (`97.5%`) — **1 dimension at `1/2`** (*Live Cloud Deploy Credentials*, externally blocked by owner action ISS-16; all other 19 dimensions fully crisp, testable, and locked).

---

## 2. Audit of Vague, Ambiguous, Fictional & Contradictory Statements (Legacy Docs & Original Prompt)

Every weak statement below is converted into a crisp, testable requirement anchored to `23_IMPLEMENTATION_PLAN.md` and `29_PARENT_DECISION_LOG.md`.

### 2.1 `PRODUCT_REQUIREMENTS.md` (Legacy Root Doc)

| Location | Weak / Ambiguous Statement | Defect Type | Crisp, Testable Replacement Requirement |
|---|---|---|---|
| `L6` | *"Every workflow, payment, and notification operates on demo data."* | **Ambiguous / Conflicting** (mixed with real auth/DB setup docs) | Demo seed (`0002_seed_pilot_bhagalpur.sql`) runs strictly in `--local`/staging and is labelled `[DEMO/SEED]`. Production runs on Cloudflare D1 with real Firebase Auth Spark (Email + Google) and zero demo credentials/resets. |
| `L16` | *"Cannot access supplier revenue, full payment DB, or admin settings."* | **Incomplete** (unclear whether staff can report cash/UPI collected at doorstep) | **DEC-06:** `DELIVERY_STAFF` receives **`403`** on `#38–#43` (`/payments/**`, `/deposits/**`) and `/admin/**`. Staff may ONLY call `#59 POST /api/v1/staff/orders/:id/report-collection`, inserting a `Pending Verification` row + Admin notification without modifying `amount_paid_paise`. |
| `L23` | *"demo registration (mobile, name, address, Bhagalpur locality, landmark)."* | **Vague** (no validation rules, auth method, or hijack guard) | Firebase Auth (Email/Pass or Google) → `POST /api/v1/auth/register` with Zod `.strict()`: `name` 2..80 chars, `mobile` `/^[6-9]\d{9}$/`, `address` 5..200 chars, valid active `serviceAreaId` from D1, optional `landmark` ≤100 chars. Rejects `role`/`supplierId`/`customerId`; never auto-links unverified phone to walk-in customer. |
| `L30` | *"Generates actual `scheduledDeliveries` records; prevents duplicate deliveries"* | **Missing Mechanism** (never specifies *how* scheduled rows become actionable `orders`) | **DEC-10:** Dual-trigger idempotent materialization (lazy bounded `LIMIT 50` on `ADMIN`/`STAFF` `GET /orders` or dashboard overview + explicit Admin button `#37`), enforced at SQL engine level via `UNIQUE(subscription_id, scheduled_date)` + `orders.scheduled_delivery_id UNIQUE`. |
| `L32` | *"My Water Jars: Total jars currently with customer... refundable deposit (`₹150/jar` if applicable)"* | **Ambiguous Math** (caused Customer vs Admin count mismatch bug!) | Single SQL definition everywhere: `totalWithCustomer = COUNT(*) WHERE status IN ('WITH_CUSTOMER', 'EMPTY_AWAITING_COLLECTION')`, split into `activeFull` and `emptyAwaiting`. Deposit computed strictly from append-only `deposit_ledger` (`SUM(signed_delta_paise) == customers.deposit_balance_paise`). |
| `L33` | *"Payment History: ... method (`Cash` / `UPI`), status (`Paid` / `Pending` / `Partially Paid`)."* | **Missing Edge Cases** (overpayment, unverified UPI UTR, refunds) | Integer **paise** arithmetic. Excess above `amount_due_paise` recorded transparently in `credit_paise` (`status='Overpaid'`, zero silent cap). Manual UPI submissions carry `upiUtrRef` (`UNIQUE(supplier_id, upi_utr_ref)`) and stay `Pending Verification` until Admin verifies bank credit. |
| `L36` | *"Overview: KPI cards ... Cans Delivered This Week ... + 3 clean charts"* | **Unverified / Became Fake** (chart hardcoded literal array; KPI summed all time!) | All KPIs and `weeklyOrderVolume` returned by `#54 GET /api/v1/admin/dashboard/overview` using **100% live SQL** filtered strictly to the current `Asia/Kolkata` week (`weekStart..weekStart+6`). Zero literal arrays permitted. |
| `L37–L38` | *"full customer profile drawer... View Details... Edit schedule"* | **Incomplete** (no pagination, error states, exception completion, or missing-feature guard) | Every list uses keyset cursor pagination (`?cursor=&limit=1..100`). Customer profile drawer `#14` returns `{ customer, jarSummary, jars[], orders[], payments[], subscriptions[], depositLedger[] }`. Admin order detail supports `#28 complete-exception` with mandatory `reason` (10..300 chars) + `audit_logs`. |
| `L40` | *"append-only transaction records — never overwrite old transactions."* | **Not Enforced** | Enforced by SQLite triggers `trg_payment_entries_no_delete`, `trg_payment_entries_immutable_core`, `trg_deposit_ledger_no_update/delete`, `trg_jar_movements_no_update/delete`, `trg_qr_scan_logs_no_update/delete`, `trg_audit_logs_no_update/delete` raising `ABORT`. |
| `L44` | *"opaque QR token"* | **Contradicted by Code** (`seedData.ts:75` deterministic formula exposing `jarId`) | **DEC-11:** 128-bit CSPRNG token `OW1_<base64url>` generated server-side only; returned once in `#45`/`#47`; only lowercase hex SHA-256 stored in `jars.qr_token_hash`. Human-readable `label_code` fallback logged with `source='MANUAL_ENTRY'`. |
| `L56` | *"UNREGISTERED JAR: Unknown QR → Reject without creating transaction."* | **Ambiguous** (confused `jar_movements` vs `qr_scan_logs` — led to zero audit of unknown scans!) | Do NOT insert into `jar_movements`, **DO** always insert into `qr_scan_logs` with `jar_id = NULL`, `verification_result = 'UNREGISTERED_JAR'`, `code_sha256`, and masked `code_preview` (`****A7F2`). Trigger Admin alert if ≥10 unregistered scans occur in 10 minutes. |
| `L64–L65` | *"Non-Goals: ... real payment gateways, real SMS OTP"* | **Good** — reinforced | Also explicitly forbid Firestore, Blaze plan, Cloud Functions, Storage, R2, `firebase-admin`, paid Maps SDK, paid WhatsApp API, GSAP for Pilot MVP. |

### 2.2 `MVP_IMPLEMENTATION_PLAN.md` (Legacy Root Doc)

| Location | Weak / Fictional Statement | Defect Type | Crisp, Testable Replacement Requirement |
|---|---|---|---|
| `L9` | *"Firebase SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`)"* | **Violates ₹0 Target** | **DEC-01 / DEC-12:** Remove all `firebase/firestore` imports; keep `firebase/app` + `firebase/auth` only (Spark plan). Backend is Cloudflare Pages Functions + D1. |
| `L11` | *"`FirestoreAdapter`: Connects to real Firebase Auth + Cloud Firestore when `VITE_FIREBASE_API_KEY`..."* | **Fictional / False** | Delete claim. Single real HTTP client `src/services/api.ts` talking to `/api/v1/**` with Firebase RS256 Bearer ID token. Never silently fall back to `localStorage` when unconfigured. |
| `L23` | *"15 one-time orders... 50 jars"* | **Contradicts Seed Bug** | `0002_seed_pilot_bhagalpur.sql` fixes `ORD-1005` (`quantity=2` → exactly 2 jars reserved) and links zero plaintext passwords. Verified by `tests/schema.test.ts`. |
| `L24` | *"Author `firestore.rules`, `firestore.indexes.json`, and `functions/src/index.ts`."* | **Fictional + Insecure** | `functions/src/index.ts` never existed; `firestore.rules` has 5+ critical flaws. Both Firestore files deleted; real Pages Functions live in `functions/api/v1/**` (**59 endpoints**). |
| `L36` | *"verify UI in browser."* | **Unverifiable / Incomplete** | Explicit verification matrix: `tsc` (app + functions), Vitest unit + `node:sqlite` + RS256 API/security tests, `wrangler pages dev` local smoke test, and Phase 8 Chrome DevTools MCP screenshots at `1440px`, `390px`, `360px` + 25-point/W1–W4 rubric (`≥48/58`). |

### 2.3 `DATABASE_ARCHITECTURE.md` (Legacy Root Doc)

| Location | Weak / Inaccurate Statement | Defect Type | Crisp, Testable Replacement Requirement |
|---|---|---|---|
| `L13` | *"18 Collections ... mirrored 1:1"* | **Inaccurate + Wrong DB** | Only 17 arrays existed in `demoStore.ts` (`inventory` missing). Replaced by **25 normalized Cloudflare D1 SQLite tables** in `migrations/0001_initial_schema.sql` with `PRAGMA foreign_keys = ON`, `CHECK` constraints, covering indexes, and immutable triggers. |
| `L22, L26, L10` | Arrays `deliveredFullJarIds[]`, `entries[]`, `deliveryDays[]`, `assignedAreas[]` | **Poor Data Model** | Normalized into `order_jars`, `payment_entries`, `subscription_delivery_days`, `staff_service_areas` with `UNIQUE` & `FK` integrity. |
| `L35` | *"`firestore.rules` enforces strict role isolation"* | **False / Critical Risk** | Audit `01` §4.2 proved 7 severe flaws (hijacking, cross-tenant read, price/deposit tamper, forgeable movements). Replaced by server-side RBAC in `functions/lib/rbac.ts` + automated negative tests in `tests/rbac-tenant.test.ts`. |

### 2.4 `QA_REPORT.md` (Legacy Root Doc)

| Location | Weak / Outdated Statement | Defect Type | Crisp, Testable Replacement Requirement |
|---|---|---|---|
| `L5` | *"`PASSED (10 / 10)` in `src/tests/acceptance.test.ts`."* | **Outdated** | Codebase actually has 14/14 passing pure demo-store tests. Phase 8 `qa-security` produces a **fresh QA Report** covering all 12 acceptance criteria (`AC-01`–`AC-12`), negative security tests, real SQLite batch races, bundle size, and live browser checks (ISS-14). |
| `L21` | *"`firestore.rules`... implemented, but were not executed"* | **Obsolete** | Firestore retired. Local D1 + Pages Functions + ephemeral RS256 JWKS auth tests **are executed** in CI/local Vitest & `wrangler pages dev` — zero untested backend claims. |
| `L22–L23` | *"camera hardware not tested... browser rendering not automated"* | **Honest — Keep Bar High** | Document explicitly what is verified headlessly (Chrome DevTools screenshots, simulated scan API, a11y tree) vs what still requires physical Android field test before launch (real camera autofocus + waterproof sticker wash durability). |

### 2.5 Original Prompt & Cross-Doc Ambiguities Caught & Resolved

| Ambiguity | Source | Resolution |
|---|---|---|
| *"Keep it simple, free, no card"* — vague quota boundaries | Original prompt | Quantified exact free-tier ceilings in Doc 15 §6 (1.2%–5.5% of limits at 50–250 households; 0 paid add-ons; exact forbidden list in `AGENTS.md`). |
| *"Brand rename?"* — unspecified whether to rename now | Original prompt vs Agent 05 | **DEC-07:** Kept `"Organise Water"` centralized in `src/config/brand.ts` until owner approves rename (`JalKram` / `SahiJal` / `JarPass`). |
| Route prefix mismatch (`/staff` vs `/delivery`, `/admin` vs `/supplier`) | Doc 10 vs Doc 13 vs Doc 15 | **DEC-05:** Standardized on `/app/*`, `/delivery/*`, `/supplier/*`; `/admin` reserved for future `SUPER_ADMIN`. |
| Staff cash/UPI collection visibility | Doc 10/13 vs Doc 17 | **DEC-06:** Strict `403` on financial ledgers + single `#59 report-collection` unverified report endpoint. |
| Google Fonts CSP conflict on flaky 4G | Doc 12 vs Doc 18 | **DEC-08 / Log §3.3:** Allow `fonts.googleapis.com` / `fonts.gstatic.com` in CSP + full system fallback stack + `font-display: swap`. |
| `zod` v3 vs v4 and `react-router` v7 vs v8 version drift | Doc 04/13/15 (`react-router` v7, unversioned `zod`) | Checked live npm registry: pinned **`react-router@^7.18.8`** and **`zod@^3.25.76`** explicitly to avoid breaking major-version churn in Phase 6. |

---

## 3. 20-Dimension Plan-Quality Scoring Checklist

**Scale:** `0` = Missing / Contradictory · `1` = Partial / Vague · `2` = Crisp, Complete, Testable & Enforced. **Max: `40 / 40`.**

| # | Dimension | Legacy Docs | Target Plan (`23_*` + Approved Docs) | Evidence / Concrete Verification Anchor |
|---:|---|---:|---:|---|
| 1 | **Project Context & Market Grounding** | 1 | **2** | Bhagalpur 20L RO pilot, localities, competitors (`05_*`–`07_*`), ₹40/jar & ₹150 deposit grounded (field-check flags marked). |
| 2 | **Scope & Non-Goals** | 1 | **2** | 26 pilot features (`08_PRD`) + explicit deferrals (`DEC-15`) + strict ₹0 no-card forbidden list (`AGENTS.md`). |
| 3 | **Users & Roles** | 1 | **2** | 3 active roles (`CUSTOMER`, `DELIVERY_STAFF`, `SUPPLIER_ADMIN`) + CLI bootstrap; `SUPER_ADMIN` web UI explicitly deferred (`DEC-04`). |
| 4 | **Core Workflows (End-to-End)** | 1 | **2** | Every workflow mapped: order, subscription + materialization, assign, QR deliver/collect, empty pickup, UPI UTR + `#59` rider report, deposit refund, print/rotate. |
| 5 | **Backend Architecture** | 0 | **2** | Cloudflare Pages Functions (`/api/v1/**`), `_routes.json`, `_middleware.ts`, `jose` JWKS caching, CPU 10ms budget, free-tier math (`15_*`, `23_* §4, §7`). |
| 6 | **Database Schema & Integrity** | 1 | **2** | 25 normalized D1 SQLite tables, integer paise, FKs, `CHECK` constraints, covering indexes, 6 immutability triggers, `0002` seed bug fixes (`16_*`, `23_* §5`). |
| 7 | **API Specification & Contracts** | 0 | **2** | Exact **59 endpoints** with role gates, Zod `.strict()` schemas, `Idempotency-Key`, keyset pagination, canonical JSON envelopes (`17_*`, `23_* §6`). |
| 8 | **Authentication & Authorization (RBAC)** | 0 | **2** | Firebase RS256 JWKS verification (fail-closed, `alg=RS256`, 60s `kid` cooldown, pre-DB reject), D1 role/tenant lookup, `404` anti-enum, instant suspension revocation (`10_*`, `18_*`). |
| 9 | **Failure / Error States** | 0 | **2** | Standard HTTP codes (`400/401/403/404/409/413/422/429/500/503`), React Error Boundaries, form-preserving inline errors, camera-denied Android guidance (`23_* §8`). |
| 10 | **Loading States** | 0 | **2** | Structural skeletons matching height + disabled `"Saving…"` buttons preventing double-submit (`13_* §11.2`, `23_* §8`). |
| 11 | **Empty States** | 0 | **2** | Actionable empty states (why empty + 1 concrete primary CTA; zero sad mascots or fake sample rows) (`13_* §11.2`, `21_* #22`). |
| 12 | **Offline & Sync States** | 0 | **2** | IndexedDB `ow_offline_scans_v1`, honest amber `Saved Offline` badge, per-user shared-phone isolation, logout warning, server-wins `#52 /scans/sync` (`20_* §6`, `23_* §8`). |
| 13 | **Input Validation & Hygiene** | 0 | **2** | Shared Zod `.strict()` schemas (`shared/validation.ts`), phone/UTR/date/qty/paise bounds, mass-assignment rejection, CSV formula neutralization (`23_* §6–7`). |
| 14 | **Testing Strategy** | 1 | **2** | Vitest unit + real SQLite (`node:sqlite`) trigger/batch/race tests + ephemeral RS256 JWT API tests + `wrangler pages dev` local smoke + Phase 8 Chrome DevTools E2E (`23_* §9–10`). |
| 15 | **Performance & Bundle Budget** | 0 | **2** | `_routes.json` static bypass, route-level `React.lazy()`, dynamic `html5-qrcode`, zero `firebase/firestore`, target entry `<120 kB` gzip (down from `278.66 kB`), composite SQL indexes. |
| 16 | **Accessibility (WCAG 2.2 AA)** | 0 | **2** | Mathematically verified Direction A contrast (`12_* §3`), `>=44–48px` targets, color+icon+text badges, `htmlFor`/`aria-label`, Escape/focus-trapped `ConfirmDialog`, `prefers-reduced-motion`. |
| 17 | **Deployment & Environment Readiness** | 0 | **1** | Local-first setup & prod runbook fully written (`15_* §8`, `23_* §5, §9`), **minus 1 pt solely because live cloud CLI credentials (`CLOUDFLARE_API_TOKEN`, `FIREBASE_TOKEN`) are unset** (owner action ISS-16). |
| 18 | **Security & Threat Model** | 0 | **2** | STRIDE model, all 7 `firestore.rules` flaws closed, opaque CSPRNG SHA-256 QR tokens, XSS (`document.write`) eliminated, soft D1 rate limits, IP HMAC hashing, secret hygiene (`18_*`, `20_*`). |
| 19 | **Rollback & Disaster Recovery** | 0 | **2** | Branch isolation (`pilot-mvp` vs `main`), Pages deployment rollback, D1 7-day Time Travel, encrypted SQL export cold restore, expand-before-contract migrations (`23_* §12`). |
| 20 | **Acceptance Criteria** | 1 | **2** | 12 explicit, binary pass/fail acceptance criteria (`AC-01`–`AC-12`) mapped to exact test files + Phase 8 AI-slop gate (`≥48/58`, zero hard-gate `0`s) (`23_* §10, §13`). |
| | **TOTAL SCORE** | **7 / 40** | **39 / 40** | Legacy `17.5%` (prototype-only sketch); Target `97.5%` (sole deduction: external cloud credentials `ISS-16`). |

---

## 4. Residual Pre-Coding Checklist (Confirming Readiness for Phase 6)

- [x] `DEC-01` through `DEC-15` respected with zero contradictions
- [x] All 58 + **#59** (`DEC-06`) API endpoints accounted for
- [x] `notifications.category` updated to include `'COLLECTION_REPORTED'`
- [x] CSP updated to include `https://fonts.gstatic.com` + `https://fonts.googleapis.com` + `camera=(self)`
- [x] Package versions verified live against npm registry (`react-router@^7.18.8`, `zod@^3.25.76`, `jose@^6.3.1`, `wrangler@^4.177.0`, `@cloudflare/workers-types@^5.20261223.1`)
- [x] Node 24 built-in `node:sqlite` (`DatabaseSync`) verified available for real SQLite Vitest tests
- [x] `0002_seed_pilot_bhagalpur.sql` fixes `ORD-1005` 3-for-2 jar bug & uses synthetic hash-only QR tokens
- [x] Zero source code (`src/`), `package.json`, or config files modified during Phase 5 planning
- [ ] **Owner Action (non-blocking for Phase 6–8, required for Phase 11 launch):** Approve brand name (`DEC-07`), provide Firebase Spark + Cloudflare Free credentials (`ISS-16`), and physically field-test waterproof QR stickers & Android camera autofocus.

**Verdict: READY TO START PHASE 6 (BACKEND FOUNDATION).**
