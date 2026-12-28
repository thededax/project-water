# 18 — Security & Permission Model: Project Water

> **Date:** 2026-12-28 | **Author:** Agent 07 (`backend-architect`)
> **Security Posture:** Fail-closed · Server-enforced RBAC · Zero client trust · ₹0 defense-in-depth

---

## 1. Threat Model (STRIDE Summary for Project Water)

| Threat | Realistic Attack Scenario (Bhagalpur Pilot) | Mitigation in Target Architecture |
|---|---|---|
| **Spoofing** | Attacker edits `sessionStorage` or sends fake `X-User-Id` / `role: 'SUPPLIER_ADMIN'` header/body | Only verified RS256 Firebase ID token accepted; `role`, `supplier_id`, `customer_id`, `staff_id` resolved exclusively from D1 `users` row. |
| **Tampering** | Customer modifies `POST /orders` payload (`unitPrice: 1`, `totalAmount: 1`, `paymentStatus: 'Paid'`) | Strict Zod `.strict()` rejects unknown fields; server fetches authoritative `unit_price_paise` from `products`/`suppliers` and forces `status='Pending'`. |
| **Cross-Tenant Leak** | Admin of Supplier B queries `/api/v1/admin/customers` or `/orders/ord_A` | Every D1 SQL statement appends `WHERE supplier_id = ?` bound from `actor.supplierId`. Cross-tenant IDs return `404`. |
| **Repudiation** | Staff claims they didn't lose a jar; Admin denies altering a deposit or force-completing an order | Immutable SQLite-trigger-protected `jar_movements`, `qr_scan_logs`, `deposit_ledger`, and `audit_logs` capture `actor_user_id`, timestamp, reason, and `request_id`. |
| **QR Forgery / Replay** | Competitor scans one jar sticker (`OWJ-BGP-000001-XXXX`), guesses sequential tokens, or replays scan photo twice | CSPRNG 128-bit opaque tokens; SHA-256 hash stored only; atomic conditional `UPDATE` + `UNIQUE(order_id, jar_id, direction)` blocks replay; `rotate-token` revokes stolen labels. |
| **Fake UPI Payment** | Customer submits fake/reused 12-digit UTR claiming instant `Paid` | Manual verification required (`Pending Verification` → Admin checks bank app → `Verified`). `UNIQUE(supplier_id, upi_utr_ref)` blocks UTR reuse. |
| **XSS / Injection** | Malicious supplier name or customer instruction executes script in QR print popup or admin table | Remove `document.write()` completely (use React declarative print view or safe DOM `textContent`); strict CSP; 100% parameterized D1 SQL (zero string concat). |
| **CSV Formula Injection** | Customer enters `=HYPERLINK(...)` in name/instructions; Admin opens exported CSV in Excel | Neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters with leading `'` in `ledger.csv` export. |
| **Quota Exhaustion / DoS** | Bot floods `/api/v1/auth/register` or `/api/v1/scans/deliver` to burn 100K/day free quota | Body size cap (`64 KB`), strict JWT check before D1 reads, unknown-`kid` 60s refresh cooldown, lightweight D1 sliding-window throttle on sensitive routes, optional Cloudflare Turnstile (free) if abuse emerges. |

---

## 2. Fixing All 7 Flaws from Legacy `firestore.rules` (and Prototype Bugs)

| # | Legacy Flaw (`firestore.rules` / `src/`) | Severity | Exact Target Fix |
|---|---|---|---|
| 1 | `firestore.rules:26`: `/users/{uid}` create allowed attacker to claim arbitrary `customerId` & `supplierId` (account hijacking!) | **CRITICAL** | `POST /api/v1/auth/register` rejects `role`/`supplierId`/`customerId` fields; generates fresh `customer.id`, binds `supplier_id = env.PILOT_SUPPLIER_ID` (or validated public supplier slug), forces `role='CUSTOMER'`. Pre-authorized staff linking requires **`email_verified === true`**. |
| 2 | `firestore.rules:25`: `hasRole('SUPPLIER_ADMIN')` read lacked `sameSupplier(...)` (cross-tenant admin leak!) | **HIGH** | Every admin query binds `AND supplier_id = actor.supplierId` — enforced in shared `rbac.ts` helper, zero raw unscoped queries. |
| 3 | `firestore.rules:40-42`: Any signed-in user could create `/customers` & customers could edit `depositPaid` / `status` / `supplierId` | **CRITICAL** | Only `CUSTOMER` self-registration or `ADMIN` creates customers. `deposit_balance_paise` is **read-only** on all profile endpoints — mutable solely via `POST /admin/customers/:id/deposits` + `deposit_ledger`. |
| 4 | `firestore.rules:56-59`: Customers could tamper `unitPrice`, `totalAmount`, `paymentStatus`, `status`; Staff could edit price/quantity | **CRITICAL** | Server ignores client prices; Zod rejects financial fields on customer/staff endpoints; explicit state-machine transitions per role (`17_API_AND_DATA_FLOW_SPECIFICATION.md §3`). |
| 5 | `firestore.rules:63-66`: Customers had full write/delete on `/subscriptions` (including price tampering) | **HIGH** | Zero hard `DELETE` endpoint; server computes `weekly_amount_paise` from authoritative `products.unit_price_paise`; only allowed fields editable. |
| 6 | `firestore.rules:96-97`: Delivery staff could forge arbitrary `jarTransactions` without matching jar state | **HIGH** | Clients **never** write `jar_movements` directly; only atomic server-side `db.batch()` transitions create movements! |
| 7 | `QrCodeDisplay.tsx:55-80`: Unescaped `printWin.document.write(...)` HTML injection + `seedData.ts:75` predictable QR formula + plaintext `Demo@1234` + `sessionStorage` spoof | **CRITICAL** | Eliminate `document.write()` (render printable `@media print` DOM via React `textContent` escaping); CSPRNG opaque QR tokens; Firebase Auth replaces plaintext passwords; remove quick-role-switch buttons & Demo Reset from prod builds. |

*(Legacy `firestore.rules` and `firestore.indexes.json` will be retired/deleted during implementation.)*

---

## 3. Role-Based Access Control (RBAC) Matrix

| Resource / Action | `PUBLIC` | `CUSTOMER` | `DELIVERY_STAFF` | `SUPPLIER_ADMIN` |
|---|---|---|---|---|
| Public catalog (areas, slots, prices) | Read | Read | Read | Read |
| Own profile (`/me`) | — | Read / Edit limited | Read / Edit limited | Read / Edit limited |
| Supplier settings, areas, slots, prices | — | Read (`upiVpa` visible) | Read (no `upiVpa`) | Read / Write |
| Customers list & full drawer | — | **403** | **403** | Read / Write (own supplier) |
| Security deposit ledger | — | Read own | **403** | Read / Append (own supplier) |
| Delivery staff CRUD | — | **403** | Read own custody | Read / Write (own supplier) |
| Orders | — | Create / Read own / Cancel if `Pending` | Read assigned / Start / Complete / Report issue | Read all / Assign / Transition / Exception complete |
| Subscriptions & Scheduled Deliveries | — | Create / Read / Edit / Pause / Skip own | **403** | Full manage + Materialize |
| Payments & UPI entries | — | Read own / Submit UPI UTR (`Pending Verification`) | **403** *(strict!)* | Read all / Record / Verify / Reject / Refund |
| Jars & QR movements | — | Read own (`WITH_CUSTOMER` / `EMPTY_AWAITING_COLLECTION`) + Request pickup | Read assigned/custody + Deliver/Collect scan | Register / Rotate token / Transition / Audit logs |
| QR scan failure logs (`qr_scan_logs`) | — | **403** | **403** | Read (own supplier) |
| Dashboard analytics & CSV export | — | **403** | **403** | Read / Export (own supplier) |
| Notifications | — | Read / Mark own | Read / Mark own | Read / Mark supplier inbox |
| Audit logs | — | **403** | **403** | Read (own supplier) |

---

## 4. CORS, Security Headers & XSS Defense

### 4.1 CORS Policy (`functions/_middleware.ts`)
- **Strict allowlist** from `env.ALLOWED_ORIGINS` (comma-separated, e.g., `https://project-water.pages.dev,https://app.example.in`, plus `http://localhost:5173` & `http://127.0.0.1:8788` strictly in dev env).
- **Never** echo `Access-Control-Allow-Origin: *` on authenticated `/api/*` endpoints.
- Allowed methods: `GET, POST, PATCH, OPTIONS` (`DELETE` omitted — soft status transitions only).
- Allowed headers: `Authorization, Content-Type, Idempotency-Key`.
- Expose headers: `X-Request-Id`.
- `Vary: Origin` always set; `Access-Control-Max-Age: 86400`.
- Unknown origins receive **no** `Access-Control-Allow-Origin` header (browser blocks cross-origin read).

### 4.2 Security Headers (`public/_headers` + Pages Functions Middleware)
```text
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com; frame-src https://*.firebaseapp.com https://accounts.google.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```
*(Notes: `camera=(self)` allows `html5-qrcode` for Delivery Staff while denying iframes/microphone/geolocation! Self-host Inter/JetBrains Mono fonts later or use system stack so `fonts.googleapis.com` isn't even required on flaky Bihar 4G!)*

### 4.3 XSS Prevention Rules
1. **Replace `QrCodeDisplay.tsx:55-80` `printWin.document.write(...)`:** Render print-only QR labels via React JSX inside a dedicated `@media print` route/component (e.g., `/admin/jars/print`) — React automatically escapes all strings (`supplierName`, `labelCode`, `qrToken`).
2. **Never use `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`.**
3. **Validate `upi://` and `https://maps.google.com/?q=` links:** Build strictly from structured/encoded fields (`encodeURIComponent(...)`), never accept arbitrary user-supplied URLs.

---

## 5. Rate Limiting Strategy (Strict ₹0 — No Paid WAF / No Paid Add-Ons)

Cloudflare's free plan already absorbs L3/L4/basic L7 DDoS at the edge. For **application-level abuse** inside Pages Functions without paid KV/Durable Objects/Workers Rate Limiting:

1. **Pre-DB Authentication Gate:** Reject missing/invalid JWTs *before* querying D1 (saves D1 read quota under anonymous floods).
2. **Request Body Cap:** Reject bodies `> 64 KB` (`413 PAYLOAD_TOO_LARGE`) before `request.json()`.
3. **Per-User Scan & Mutation Guard (D1-backed, bounded):**
   - For high-risk endpoints (`POST /api/v1/staff/scans/*`, `POST /api/v1/auth/register`, `POST /api/v1/customer/payments/*/submit-upi`), enforce soft per-actor windows using indexed counts:
     - QR scans: max `60` scan attempts / minute / staff (`qr_scan_logs WHERE actor_user_id = ? AND created_at > ?`).
     - Failed `UNREGISTERED_JAR` scans: alert Admin notification if `>= 10` unregistered scans in 10 minutes (detects brute-force token guessing!).
     - UPI UTR submissions: max `5` pending entries per customer simultaneously.
     - Orders: max `10` open `Pending` orders per customer simultaneously.
4. **Cloudflare Free Turnstile (Optional Escalation):** If public `/api/v1/auth/register` or `/catalog` ever suffers automated bot signups, enable **Cloudflare Turnstile (Free tier, no card)** on signup only — zero UX friction for logged-in users!
5. **Cloudflare Free Edge Security Rules:** Enable Bot Fight Mode (free toggle in CF dashboard) and 1 free Rate Limiting rule if needed on `/api/v1/public/*`.

---

## 6. Secret Hygiene, Logging & Privacy

- **Zero Secrets in Git:** `.env*`, `.dev.vars`, `backups/`, and `*.sql` exports (except schema/synthetic seed) stay in `.gitignore`.
- **No Sensitive Data in Logs or Responses:**
  - Never return `qr_token_hash`, `firebase_uid` (to other users), or raw JWTs in API responses or logs.
  - Never store raw unknown QR codes in `qr_scan_logs` (store `code_sha256` + last-4 masked preview `****A7F2`).
  - Hash client IP addresses in `audit_logs.ip_hash` via `HMAC-SHA256(ip, env.AUDIT_IP_SALT)` (never raw IP retention).
  - Never leak SQL error text or stack traces to clients (log structured `{ requestId, code, errName }` internally via `console.error`).
- **Demo Artifacts Stripped from Prod Build:** Quick role-switch buttons, Demo Reset, pre-filled passwords, QR quick-pick test chips, and the misleading `"Firebase Connected"` banner MUST be removed (or strictly dead-code eliminated when `!import.meta.env.DEV`).
- **Production Admin Bootstrapping:** No self-signup as `SUPPLIER_ADMIN`. First admin row is inserted once via `wrangler d1 execute --remote` referencing the founder's verified Firebase UID.
- **Account Compromise / Offboarding:** Setting `users.status = 'Suspended'` and `delivery_staff.status = 'Inactive'` takes effect **on the very next API request** (because every request checks D1 `users.status = 'Active'` — instant revocation without waiting 1 hour for Firebase JWT expiry!).
- **Data Retention & DPDP Hygiene (India):**
  - Keep `idempotency_keys` 7 days (pruned opportunistically).
  - Keep `qr_scan_logs` 12–18 months before offline archive export + purge.
  - Keep `audit_logs`, `deposit_ledger`, `payment_entries`, and `jar_movements` permanently (or archived in encrypted yearly SQL dumps) for financial/tax disputes.
  - Provide customer profile erasure/anonymization playbook upon formal request (scrub PII on `customers`/`users`, preserve anonymized financial ledger totals as required by accounting rules).
