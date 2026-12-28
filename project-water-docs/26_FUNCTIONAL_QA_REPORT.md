# 26 — Functional QA Report (Phase 8A)

- **Workspace:** `/home/thededax/Documents/project water` (branch: `pilot-mvp`)
- **Auditor:** Agent 11 (`@qa-auditor`) — Independent Technical QA, Security & Accessibility Engineer
- **Audit Scope:** TypeScript compilation, Vitest unit/integration suite, production Vite build, live local Cloudflare Pages Functions + D1 HTTP verification (`wrangler pages dev`), and code-level functional review of `functions/`, `migrations/`, and `src/`.
- **Test Integrity Rule:** Zero source, function, migration, or config files were modified. All results below are directly observed from commands executed during this audit.

---

## 1. Executive Summary & Pilot Verdict

| Check Category | Result | Summary |
| --- | --- | --- |
| TypeScript (`tsconfig.app.json`) | **PASS** | Exit code `0`, zero errors |
| TypeScript (`tsconfig.functions.json`) | **PASS** | Exit code `0`, zero errors |
| Automated Tests (`npm run test`) | **PASS** | **5 / 5** test files, **29 / 29** tests passed in `4.71s` |
| Production Build (`npm run build`) | **PASS** | `tsc -b && vite build` succeeded in `8.75s`; initial JS `483.72 kB` (`133.22 kB` gzip) vs legacy `1,001.54 kB` monolith (`-51.7%`) |
| Live Local Server (`wrangler pages dev`) | **PARTIAL PASS (1 High fail)** | 12 of 13 HTTP checks passed; **`GET /api/v1/nonexistent` returned `200 OK` HTML instead of `404` JSON** |
| Background Server Cleanup | **PASS** | Port `8788` verified free (`Port 8788 is FREE`) |

### Pilot Go / No-Go Verdict: **CONDITIONAL GO (Fix QA-01 + QA-04 before live traffic)**
The core MVP implementation is functionally strong and well-tested across auth, RBAC, opaque QR lifecycle, offline scan conflict replay, manual UPI/cash verification (`#59` DEC-06), deposit overdraft protection, subscription materialization, and live SQL dashboard KPIs. **Two items must be completed before opening to live Bhagalpur pilot households:**
1. **QA-01 (High):** Add a catch-all API handler under `functions/api/[[path]].ts` (or `functions/api/v1/[[path]].ts`) so unknown `/api/*` paths return `404` JSON instead of the `index.html` SPA fallback.
2. **QA-04 (Medium / Deploy Gate):** Replace placeholder `wrangler.toml` values (`database_id`, `FIREBASE_PROJECT_ID`, and production `ALLOWED_ORIGINS`).

Recommended before scaling beyond 1 admin / 1st week: **QA-02** (atomic/rollback-safe multi-jar assignment) and **QA-03** (release assigned jars when cancelling an order).

---

## 2. Typecheck, Automated Tests & Build Output

### 2.1 Exact Command
```bash
npx tsc -p tsconfig.app.json --noEmit && npx tsc -p tsconfig.functions.json --noEmit && npm run test && npm run build
```
- **Exit Code:** `0`
- **Duration:** `35s`

### 2.2 Vitest Summary (29 / 29 Passed)
```text
 ✓ tests/backend/qr-scans.test.ts (1 test) 342ms
   ✓ Opaque QR Tokens, Atomic Scans, Replay Block, Rotation & Offline Sync > creates CSPRNG opaque QR tokens (hash-only at rest), delivers, blocks replay, logs UNREGISTERED_JAR, rotates token, and syncs offline conflicts  338ms
 ✓ tests/backend/auth.test.ts (4 tests) 784ms
 ✓ tests/backend/schema.test.ts (3 tests) 113ms
 ✓ tests/backend/api-security.test.ts (7 tests) 1371ms
   ✓ RBAC, Cross-Tenant Isolation, Orders, Payments, #59 DEC-06 & CSV > enforces deposit overdraft guard, writes immutable deposit_ledger, and returns live SQL dashboard overview  317ms
 ✓ src/tests/acceptance.test.ts (14 tests) 583ms

 Test Files  5 passed (5)
      Tests  29 passed (29)
   Duration  4.71s (transform 1.26s, setup 349ms, collect 2.35s, tests 3.19s, environment 974ms, prepare 1.00s)
```

### 2.3 Production Build Summary (`tsc -b && vite build`)
```text
✓ 1706 modules transformed.
dist/index.html                            1.26 kB │ gzip:   0.63 kB
dist/assets/index-XZskc2Ns.css            31.93 kB │ gzip:   6.77 kB
dist/assets/package-CjsKTzKw.js            1.67 kB │ gzip:   0.65 kB
dist/assets/Modal-DYh2tLMh.js              7.20 kB │ gzip:   2.40 kB
dist/assets/DeliveryPortal-nWAUpHXR.js    19.63 kB │ gzip:   5.75 kB
dist/assets/CustomerPortal-xpES10AY.js    29.26 kB │ gzip:   6.51 kB
dist/assets/vendor-react-Cqvxdos6.js      51.93 kB │ gzip:  18.24 kB
dist/assets/SupplierPortal-CW-vHqQN.js    57.23 kB │ gzip:  17.31 kB
dist/assets/vendor-firebase-D2VyhrEs.js  172.35 kB │ gzip:  36.12 kB
dist/assets/index-CgHAFYek.js            259.44 kB │ gzip:  78.86 kB
dist/assets/esm-C_mRkJ9W.js              375.19 kB │ gzip: 110.58 kB
✓ built in 8.75s
```

---

## 3. Live Local Cloudflare Pages Functions + D1 Verification

Server command (auto-killed via subshell `trap 'kill $PID 2>/dev/null || true; wait $PID 2>/dev/null || true' EXIT`):
```bash
npx wrangler pages dev dist --ip 127.0.0.1 --port 8788 --local
```

| # | Request | Expected | Observed | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | `GET /api/v1/health` | `200`, `{ ok: true, data: { db: 'ok' } }` | `200`, `{"ok":true,"data":{"status":"ok","db":"ok","serverTime":"2026-12-28T20:49:16.498Z"},...}` | **PASS** | Live D1 bound & healthy |
| 2 | `GET /api/v1/public/suppliers/SUP-BGP-01/catalog` | `200`, zero PII, zero `qr_token_hash` | `200`, supplier catalog + 10 Bhagalpur areas + 3 slots + 1 product (`20L-RO-STD`) | **PASS** | Only public business fields returned (`phone` is supplier business line); zero customer PII or QR hashes |
| 3 | `GET /api/v1/orders` (unauth) | `401` | `401`, `{"ok":false,"error":{"code":"UNAUTHORIZED",...}}` | **PASS** | Rejected before D1 |
| 4 | `POST /api/v1/auth/register` (unauth) | `401` | `401`, `{"ok":false,"error":{"code":"UNAUTHORIZED",...}}` | **PASS** | Rejected before D1 |
| 5 | `GET /api/v1/admin/customers` (unauth) | `401` | `401`, `{"ok":false,"error":{"code":"UNAUTHORIZED",...}}` | **PASS** | Rejected before D1 |
| 6 | `GET /api/v1/admin/exports/ledger.csv?type=orders` (unauth) | `401` | `401`, `{"ok":false,"error":{"code":"UNAUTHORIZED",...}}` | **PASS** | Rejected before D1 |
| 7 | `OPTIONS /api/v1/orders` (`Origin: https://evil.example`) | No `ACAO: https://evil.example` and no `*` | `403`, `CORS_ORIGIN_DENIED`, zero `Access-Control-Allow-Origin` header, `Vary: Origin` | **PASS** | Strictly blocked |
| 8 | `OPTIONS /api/v1/orders` (`Origin: http://localhost:5173`) | `204` allowed CORS | `204 No Content` (wrangler log confirmed) | **PASS** | Local dev origin allowed |
| 9 | `HEAD /` | `200` + security headers | `200 OK` with `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Content-Security-Policy` | **PASS** | Note: `wrangler pages dev` adds `Access-Control-Allow-Origin: *` & `x-server-env: dev` on static assets |
| 10 | `GET /policies` | `200` HTML SPA fallback | `HTTP_STATUS=200 CONTENT_TYPE=text/html; charset=utf-8`, `FIRST_LINE=<!doctype html>` | **PASS** | Client routing works |
| 11 | `GET /login` | `200` HTML SPA fallback | `HTTP_STATUS=200 CONTENT_TYPE=text/html; charset=utf-8`, `FIRST_LINE=<!doctype html>` | **PASS** | Client routing works |
| 12 | `GET /api/v1/nonexistent` | `404` JSON | **`HTTP/1.1 200 OK`**, `Content-Type: text/html; charset=utf-8`, full `index.html` body | **FAIL (QA-01 High)** | Missing catch-all API function |
| 13 | `GET /api/v1/health` (`Origin: https://evil.example`) | `200`, no evil ACAO / no `*` | `200`, zero `Access-Control-Allow-Origin`, `Vary: Origin` | **PASS** | Correctly omitted |

> **Port 8788 verification:** `ss -tlnp 2>/dev/null | grep 8788 || echo "Port 8788 is FREE"` → `Port 8788 is FREE`.

---

## 4. Functional Findings & Edge-Case Review

### QA-01 — **High** — Unknown `/api/v1/*` routes return `200 OK` HTML instead of `404` JSON
- **Evidence:** Live request `GET http://127.0.0.1:8788/api/v1/nonexistent` returned `HTTP/1.1 200 OK`, `Content-Type: text/html; charset=utf-8`, body `<!doctype html>...`.
- **Root Cause:** No catch-all Pages Function exists under `functions/api/` to return `errorJson(404, 'NOT_FOUND', ...)`. Because `public/_routes.json` routes `/api/*` into Functions, unmatched paths fall through to Cloudflare Pages static SPA fallback (`index.html`).
- **Impact:** Typoed or deprecated API calls return `200 OK` HTML (breaking monitoring, health checks, and clients expecting JSON error envelopes; frontend `api.ts` catches JSON parse failure and turns it into `BAD_RESPONSE` with status `200`).
- **Fix:** Add `functions/api/[[path]].ts` (or `functions/api/v1/[[path]].ts`) exporting `onRequest` that returns `errorJson(404, 'NOT_FOUND', 'API endpoint not found', getRequestId(context, context.request))`.

### QA-02 — **Medium** — Non-atomic jar count check & partial-commit hazard in `POST /api/v1/admin/orders/:id/assign`
- **Evidence:** `functions/api/v1/admin/orders/[id]/assign.ts:48-131`.
- **Details:**
  1. `existingActive` is queried **before** `db.batch(stmts)` (lines 48–52) and not enforced inside the `INSERT INTO jar_assignments` SQL `WHERE` clause (unlike `executeDeliverScan` in `functions/lib/jars.ts:310`, which enforces `(SELECT COUNT(*) ...) < o.quantity` atomically). Concurrent admin requests could over-assign jars past `order.quantity`.
  2. When `newJarIds.length > 1`, if jar #2 fails (`insertRes.meta.changes !== 1` on line 127), throwing `ApiError(409, 'STATE_CONFLICT')` does **not** roll back `UPDATE orders` (stmt 0) or jar #1's already-executed statements inside D1 `db.batch()`, because D1 only rolls back on SQLite errors/aborts, not post-batch JS exceptions.
- **Fix:** Include the capacity check subquery directly inside `INSERT INTO jar_assignments`, gate dependent `jar_movements`/`UPDATE jars` rows on `EXISTS (SELECT 1 FROM jar_assignments WHERE id = ?)`, and validate all requested jars' availability upfront or trigger atomic rollback before updating `orders`.

### QA-03 — **Medium** — Cancelling an assigned order strands active jars
- **Evidence:** `functions/api/v1/orders/[id]/transition.ts:48-65`.
- **Details:** `ORDER_ALLOWED_TRANSITIONS` allows `Accepted`, `Preparing`, and `Failed` orders to transition to `Cancelled`. The transition handler updates `orders.status` only; it does not cancel active rows in `jar_assignments` or revert `jars.status` from `ASSIGNED_TO_DELIVERY_STAFF` back to `AVAILABLE_AT_PLANT`.
- **Fix:** Inside the same `db.batch()`, cancel active `jar_assignments` for that order and transition assigned full jars back to `AVAILABLE_AT_PLANT` with a `UNASSIGNED_TO_PLANT` row in `jar_movements` (or reject cancellation while jars are actively assigned until admin unassigns them).

### QA-04 — **Medium** — Placeholder production values in `wrangler.toml` (Pre-Deploy Gate)
- **Evidence:** `wrangler.toml:8,12,14`:
  - `database_id = "00000000-0000-0000-0000-000000000000"`
  - `FIREBASE_PROJECT_ID = "replace-with-firebase-project-id"`
  - `ALLOWED_ORIGINS = "http://localhost:8788,http://127.0.0.1:8788,http://localhost:5173"`
- **Fix:** Configure real D1 ID, Firebase project ID, and production Pages origin(s) prior to live deployment.

### QA-05 — **Low** — Cursor pagination tie-breaker omission in `GET /api/v1/orders`
- **Evidence:** `functions/api/v1/orders/index.ts:58-60,81`.
- **Details:** Query orders by `o.created_at DESC, o.id DESC`, while cursor predicate filters only `o.created_at < ?`. If two orders share the exact same ISO millisecond (e.g., during subscription materialization in `functions/lib/subscriptions.ts:162`), the second row on a page boundary can be skipped.
- **Fix:** Encode `{ createdAt, id }` in the cursor and filter `(o.created_at < ? OR (o.created_at = ? AND o.id < ?))`.

---

## 5. Additional Positive Verification Highlights
- **Zero dead buttons / placeholder code:** Repo-wide grep across `src/` and `functions/` found zero `onClick={() => {}}`, `TODO`, `FIXME`, `console.log`, `alert()`, or `prompt()`. Only one `window.confirm()` exists (`src/hooks/useAuth.tsx:91`) to guard against losing unsynced offline QR scans on logout.
- **Zero fake KPIs / hardcoded charts:** `functions/api/v1/admin/dashboard/overview.ts` computes all KPIs, weekly order volume, slot counts, subscription distribution, payment collection totals, deposit mismatches, and jar status counts directly from live D1 SQL queries.
- **Dev sandbox strictly isolated:** `DemoSandboxPage` is lazy-loaded only when `import.meta.env.DEV` is true (`src/App.tsx:19-21,105-107`). Zero `Demo@1234`, `waterdemo.in`, or `Firebase Connected` strings exist in `dist/`.
- **Database schema invariants verified:** All 25 normalized tables, integer-paise money checks, `UNIQUE(supplier_id, upi_utr_ref)`, `UNIQUE(scheduled_delivery_id)`, and append-only immutability triggers (`jar_movements`, `qr_scan_logs`, `deposit_ledger`, `audit_logs`, `payment_entries`) pass automated tests.
