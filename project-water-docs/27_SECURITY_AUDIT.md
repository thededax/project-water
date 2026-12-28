# 27 — Security Audit Report (Phase 8A)

- **Workspace:** `/home/thededax/Documents/project water` (branch: `pilot-mvp`)
- **Auditor:** Agent 11 (`@qa-auditor`)
- **Scope:** Auth & JWT verification, RBAC & cross-tenant isolation, SQL injection, XSS / HTML sinks, CSV formula injection, CORS & HTTP security headers, secret/hash exposure, forbidden stack enforcement, and rate limiting.

---

## 1. Executive Security Summary

| Control Domain | Verdict | Evidence Summary |
| --- | --- | --- |
| Firebase RS256 JWT + JWKS | **PASS** | `functions/lib/auth.ts` verifies `RS256` alg, `iss`, `aud`, `exp`, `iat`, `auth_time`, `sub`, caches JWKS, and enforces 60s unknown-`kid` cooldown. Verified by `tests/backend/auth.test.ts` (4/4). |
| Mass Assignment & Role Derivation | **PASS** | `registerSchema` uses `.strict()`, rejects `role`/`supplierId`/`customerId`; identity resolved strictly from D1 `users` (`status='Active'`). Pre-authorized staff link gated on `jwt.emailVerified === true`. |
| Server-Side Pricing & Idempotency | **PASS** | `POST /api/v1/orders` rejects `unitPrice`/`totalAmount`/`paymentStatus` via Zod `.strict()` and computes `unit_price_paise * quantity` server-side. Verified in `tests/backend/api-security.test.ts`. |
| RBAC & Endpoint Protection | **PASS** | Every single non-public route under `functions/api/v1/**` invokes `resolveActor` or `authenticateJwt`; only `health.ts` and `public/suppliers/[supplierId]/catalog.ts` are public. `DELIVERY_STAFF` strictly returns `403` on payments/deposits. |
| Cross-Tenant Isolation (`supplier_id`) | **PASS (with 2 Low notes)** | Queries scope by `actor.supplierId` and return `404` on unauthorized/cross-tenant ID lookups (avoids enumeration). Minor reference check gaps noted in **SEC-03** & **SEC-05**. |
| SQL Injection | **PASS** | Zero raw `request.json()` calls; all SQL uses parameterized `.bind()`. Only two template interpolations inside `prepare()` (`notifications/index.ts:48` static clause builder, `subscriptions/index.ts:56` `?` placeholders). |
| XSS & Unsafe DOM Sinks | **PASS** | Zero `document.write()`, `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval()`, `new Function()`, or `insertAdjacentHTML` in `src/` or `functions/`. `QrCodeDisplay.tsx` uses declarative React JSX + data URL. |
| CSV Formula Injection | **PASS** | `sanitizeCsvCell()` (`functions/lib/ids.ts:85-94`) prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'` and RFC-4180 quotes special chars. Verified by `tests/backend/api-security.test.ts`. |
| Secret & QR Token Hash Exposure | **PASS** | `qr_token_hash` never appears in `src/` or API responses (`sanitizeJarRow()` strips it). Opaque QR tokens are 128-bit CSPRNG (`OW1_<22-char-base64url>`); raw token shown once only. |
| Forbidden Stack / `dist/` Cleanliness | **PASS** | Zero `getFirestore`, `firebase/firestore` imports, `firebase-admin`, `signInWithPhoneNumber`, `supabase`, `mongodb`, `gsap`, `Demo@1234`, or `Firebase Connected` runtime code in `dist/`. |
| CORS & Security Headers | **PARTIAL PASS** | CORS strictly blocks disallowed origins (`403 CORS_ORIGIN_DENIED`, zero `ACAO: *`). API responses missing `HSTS`, `Permissions-Policy`, `CSP` (**SEC-02**); unmatched `/api/v1/*` falls through to SPA (**SEC-01**). |
| Rate Limiting & Abuse Controls | **PASS** | `enforceScanRateLimit` (60/min), `maybeAlertUnregisteredBurst` (10/10m alert), `enforcePendingUpiCap` (5 pending), `enforceOpenOrderCap` (10 pending), 64 KB body cap (`MAX_BODY_BYTES`). |

---

## 2. Issue List (Ranked by Severity)

### SEC-01 — **High** — Unmatched `/api/v1/*` returns `200 OK` HTML SPA fallback
- **Cross-ref:** `QA-01`
- **Evidence:** Live `GET /api/v1/nonexistent` returned `HTTP/1.1 200 OK`, `Content-Type: text/html; charset=utf-8`, `Access-Control-Allow-Origin: *` (from local wrangler static asset server), body `index.html`.
- **Risk:** Masks missing API routes as HTTP 200 responses, confuses clients/scanners/monitoring, and unexpectedly attaches static asset headers to API paths.
- **Fix:** Add catch-all `functions/api/[[path]].ts` returning `errorJson(404, 'NOT_FOUND', 'API endpoint not found', requestId)`.

### SEC-02 — **Medium** — Missing `Strict-Transport-Security`, `Permissions-Policy`, and `Content-Security-Policy` on API Functions responses
- **Evidence:**
  - Live `HEAD /` (static asset via `public/_headers`) includes all 6 headers: `Strict-Transport-Security`, `Content-Security-Policy`, `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`.
  - Live `GET /api/v1/health` (via `functions/_middleware.ts:16-35`) includes `x-request-id`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin`, `vary: Origin`, **but omits `Strict-Transport-Security`, `Permissions-Policy`, and `Content-Security-Policy`**.
- **Risk:** API endpoints (especially `/api/v1/admin/exports/ledger.csv` and JSON responses) lack HSTS/CSP/Permissions-Policy defense-in-depth headers.
- **Fix:** Set `strict-transport-security: max-age=31536000; includeSubDomains`, `permissions-policy: camera=(), geolocation=(), microphone=(), payment=()`, and `content-security-policy: default-src 'none'; frame-ancestors 'none'` inside `applySecurityAndCorsHeaders()` in `functions/_middleware.ts`.

### SEC-03 — **Low** — Optional `jarId` in `POST /api/v1/admin/customers/:id/deposits` is not tenant-verified
- **Evidence:** `functions/api/v1/admin/customers/[id]/deposits.ts:69` inserts `body.jarId ?? null` into `deposit_ledger.jar_id` without checking `SELECT id FROM jars WHERE id = ? AND supplier_id = ?`. Schema `migrations/0001_initial_schema.sql:298` defines `jar_id TEXT` with no FK constraint.
- **Risk:** Low (admin-only, does not expose data), but allows a typoed or cross-tenant jar ID reference to be stored in an immutable ledger.
- **Fix:** If `body.jarId` is provided, verify it exists with `supplier_id = actor.supplierId` (returning `404` otherwise).

### SEC-04 — **Low** — Pre-authorized staff registration does not assert `meta.changes === 1`
- **Evidence:** `functions/api/v1/auth/register.ts:44-59`.
- **Details:** Two concurrent registrations sharing the same verified email could both pass the initial `SELECT` check on `delivery_staff WHERE user_id IS NULL`. The second `UPDATE delivery_staff ... WHERE user_id IS NULL` would update 0 rows while still inserting a `users` row with `role = 'DELIVERY_STAFF'` and returning `201`. (Low real-world risk since Firebase Auth enforces unique email per project.)
- **Fix:** Gate the `INSERT INTO users` on `EXISTS (SELECT 1 FROM delivery_staff WHERE id = ? AND supplier_id = ? AND user_id IS NULL)` or check `meta.changes === 1` and verify `staff.user_id`.

### SEC-05 — **Low** — Defense-in-depth `supplier_id` omission on post-check queries & one join
- **Evidence:**
  - `functions/api/v1/admin/payment-entries/[entryId]/verify.ts:101`: `SELECT * FROM payment_entries WHERE id = ?`
  - `functions/api/v1/admin/orders/[id]/assign.ts:141`: `SELECT ... FROM orders WHERE id = ?`
  - `functions/api/v1/orders/[id]/transition.ts:76`: `SELECT ... FROM orders WHERE id = ?`
  - `functions/api/v1/admin/jars/[id]/transition.ts:112`: `SELECT * FROM jar_movements WHERE id = ?`
  - `functions/api/v1/admin/dashboard/overview.ts:88`: `LEFT JOIN deposit_ledger dl ON dl.customer_id = c.id` (missing `AND dl.supplier_id = c.supplier_id`)
- **Risk:** Not currently exploitable because preceding statements verify `supplier_id = actor.supplierId`. Adding explicit `supplier_id` predicates hardens against future refactors.

### INFO-01 — **Informational** — Static asset `Access-Control-Allow-Origin: *` under `wrangler pages dev`
- **Evidence:** Live responses for `HEAD /`, `GET /policies`, `GET /login`, and `GET /api/v1/nonexistent` showed `Access-Control-Allow-Origin: *` and `x-server-env: dev`.
- **Note:** This header is injected by Wrangler's local dev asset server, **not** by `functions/_middleware.ts`. Disallowed cross-origin requests to API endpoints (`GET /api/v1/health` and `OPTIONS /api/v1/orders` with `Origin: https://evil.example`) returned zero `Access-Control-Allow-Origin` header and `403 CORS_ORIGIN_DENIED` on preflight. Re-verify static headers after production Cloudflare Pages deploy.

---

## 3. Static Verification Details

### 3.1 `dist/` Firestore String Explanation
A grep for `firestore` in `dist/assets/*.js` matched **one** line in `dist/assets/vendor-firebase-D2VyhrEs.js:240` inside Firebase v11.10.0's internal package registry constant list (`ti="@firebase/firestore"`, `ri="@firebase/firestore-compat"`). Grep for `getFirestore|collection(` across `dist/assets/*.js` returned **zero** matches, confirming zero Firestore SDK code or runtime calls ship in the bundle.

### 3.2 `Demo@1234` Isolation Verification
Source grep found `Demo@1234` **only** in `src/data/seedData.ts` (dev-only sandbox) and `src/tests/acceptance.test.ts`. Production `dist/` grep for `Demo@1234|Firebase Connected|waterdemo\.in|localhost:8788` returned **NONE FOUND**.

### 3.3 Endpoint Auth Coverage Matrix (All 50 API Route Files)
- **Public (2):** `health.ts`, `public/suppliers/[supplierId]/catalog.ts`
- **JWT-only pre-onboarding (1):** `auth/register.ts` (`authenticateJwt`)
- **Admin-only (`requireAdmin`, 22):** all routes under `functions/api/v1/admin/**`
- **Staff-only (`requireStaff`, 8):** `scans/sync.ts`, `staff/me/custody.ts`, `staff/orders/[id]/{complete,report-collection,report-issue,start}.ts`, `staff/scans/{collect,deliver}.ts`
- **Customer-only (`requireCustomer`, 2):** `customer/jars/[id]/request-pickup.ts`, `customer/payments/[id]/submit-upi.ts`
- **Authenticated multi-role (15):** `me.ts`, `supplier.ts`, `orders/**`, `subscriptions/**`, `scheduled-deliveries/**`, `payments/**`, `deposits/ledger.ts`, `jars/**`, `notifications/**` (all invoke `resolveActor` and role/ownership filters).

### 3.4 Logging Hygiene
Only two `console.error` calls exist in the entire repo:
- `functions/lib/http.ts:72`: logs `{ level: 'error', requestId, errName }` (zero PII, zero tokens, zero stack traces).
- `src/components/ErrorBoundary.tsx:17`: logs `error.name, error.message` on uncaught React crash.
Zero `console.log`, `console.warn`, or `console.debug` statements exist.

### 3.5 Financial & QR Invariants Confirmed
- **Append-only triggers:** `migrations/0001_initial_schema.sql:512-544` aborts `UPDATE`/`DELETE` on `jar_movements`, `qr_scan_logs`, `deposit_ledger`, `audit_logs`, and `DELETE`/core mutations on `payment_entries` (verified in `tests/backend/schema.test.ts`).
- **DEC-06 rider cash/UPI reporting:** `POST /api/v1/staff/orders/:id/report-collection` creates a `Pending Verification` row + admin `COLLECTION_REPORTED` notification with zero balance mutation until admin verifies (`tests/backend/api-security.test.ts`).
- **Opaque QR token hygiene:** `functions/lib/crypto.ts:20-24` generates `OW1_<16-byte CSPRNG base64url>`; only SHA-256 hex digest is persisted in `jars.qr_token_hash`.
- **Zod validation parity:** Every mutating route parses body with `readJsonBody()` (enforcing 64 KB cap) + Zod `.strict()` schema.
