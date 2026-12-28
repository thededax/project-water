# 15 — Backend Architecture: Project Water

> **Document Status:** Target Production-Ready Pilot Architecture (Design Only — No Code Modified)
> **Date:** 2026-12-28
> **Author:** Agent 07 (`backend-architect`)
> **Constraint Mandate:** **₹0 / month strict budget · NO billing account · NO payment card required**

---

## 1. Mandatory Target Stack & Non-Negotiables

Project Water replaces the client-only `localStorage` prototype (`src/services/demoStore.ts`) with a real, serverless, relational, zero-cost edge architecture scoped for a **single-supplier Bhagalpur pilot (`SUP-BGP-01`)** with `supplier_id` tenant scoping on every table for zero-rewrite multi-supplier expansion.

| Layer | Mandatory Technology | Plan / Cost | Explicitly Forbidden |
|---|---|---|---|
| **Frontend Hosting** | **Cloudflare Pages** (`npm run build` → `dist/`) | Free (unlimited static requests) | Next.js SSR, Vercel Pro, Firebase Hosting (unnecessary split) |
| **Backend API** | **Cloudflare Pages Functions** (`functions/api/**`, TypeScript, Workers runtime) | Free (100,000 invocations/day) | Firebase Cloud Functions (Blaze), Node/Express VPS, Workers Paid |
| **Primary Database** | **Cloudflare D1** (managed SQLite edge database, single authoritative source of truth) | Free (5M reads/day, 100K writes/day, 5 GB total, 500 MB/DB) | Firestore, Supabase, Neon, Postgres, Hyperdrive, KV (deferred), R2 (card risk) |
| **Authentication** | **Firebase Authentication** (**Email/Password + Google Sign-In ONLY**) | Spark Plan (50K MAU, 3K DAU, ₹0) | Phone/SMS OTP Auth (requires Blaze), Identity Platform billing, `firebase-admin` |
| **Token Verification** | Web Crypto API + `jose` (`importJWK` + `jwtVerify`) verifying Google JWKS in Pages Functions | ₹0 (in-isolate CPU ~0.2–0.8 ms) | Client-supplied user IDs/roles, sessionStorage role spoofing |
| **QR Sticker Images** | Client-side `qrcode` PNG/SVG generation; server stores **SHA-256 hash only** | ₹0 (no object storage needed) | Firebase Storage, Cloudflare R2, S3 |
| **Payments** | COD + Manual UPI Intent (`upi://pay?...`) + Admin UTR verification | ₹0 (no gateway fees) | Razorpay/Stripe subscriptions, fake instant confirmations |
| **Maps / Directions** | Plain locality dropdown (`service_areas`) + free `https://maps.google.com/?q=` deep links | ₹0 | Google Maps Platform JS/Places/Routes API (requires billing card) |
| **Notifications** | In-app D1 `notifications` table + optional `tel:` / `wa.me/` manual tap links | ₹0 | Twilio/MSG91/Firebase Cloud Messaging paid gateways, paid SMTP |

### Why Zero Paid Add-ons Work for Pilot Scale
- **Target pilot:** 1 supplier plant (`SUP-BGP-01`), 3–10 delivery staff, 20–250 active households in Bhagalpur, ~60–300 orders/day, ~500–2,000 QR scans/day.
- **Total monthly recurring cost:** **₹0** (no credit card linked to either Cloudflare or Firebase).
- **Zero drift from existing frontend:** Reuses existing React 19 + Vite 6 + Tailwind v4 + `qrcode` + `html5-qrcode`, while **removing** unused `firebase/firestore` imports from `src/lib/firebase.ts` and retiring `firestore.rules` + `firestore.indexes.json`.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["User Devices (Android Mobile & Desktop Browser)"]
        SPA["React 19 SPA (Vite dist/)<br/>Customer · Delivery Staff · Supplier Admin"]
        FBSDK["Firebase JS SDK<br/>(firebase/app + firebase/auth ONLY)"]
        IDB["IndexedDB Offline Scan Queue<br/>(Pending delivery scans w/ idempotency_key)"]
        SPA --> FBSDK
        SPA --> IDB
    end

    subgraph Firebase["Firebase Auth (Spark Plan — ₹0, No Card)"]
        FAuth["Email/Password + Google Sign-In<br/>Issues RS256 ID Token JWT (1 hr TTL)"]
    end

    subgraph CF["Cloudflare Edge (Free Plan — ₹0, No Card)"]
        Pages["Cloudflare Pages CDN<br/>Static HTML/JS/CSS (_headers, _routes.json)<br/>UNLIMITED requests"]
        Func["Pages Functions (/functions/api/v1/**)<br/>Middleware: CORS · Security · Auth · RBAC · Zod"]
        JWKCache["In-Isolate JWKS Memory Cache<br/>(Respects Cache-Control max-age)"]
        D1[("Cloudflare D1 (SQLite)<br/>25 Normalized Tables · FKs ON<br/>Atomic db.batch() · 7-day Time Travel")]
    end

    GoogleJWKS["Google Public JWKS Endpoint<br/>securetoken@system.gserviceaccount.com"]

    FBSDK <-->|"Sign-In / Token Refresh"| FAuth
    SPA -->|"GET / (static assets)"| Pages
    SPA -->|"HTTPS /api/v1/**<br/>Authorization: Bearer <ID_TOKEN>"| Func
    Func <-->|"Lookup / Refresh on miss or expiry"| JWKCache
    JWKCache -->|"HTTPS fetch (rare; cached hours)"| GoogleJWKS
    Func <-->|"env.DB.prepare() / env.DB.batch()"| D1
```

### Static vs. Function Routing (`public/_routes.json`)
To ensure static asset traffic NEVER consumes the 100,000/day Pages Functions quota, deploy `public/_routes.json`:
```json
{
  "version": 1,
  "include": ["/api/*"],
  "exclude": []
}
```
Every HTML, JS, CSS, PNG, SVG, and SPA route (`/customer/*`, `/delivery/*`, `/admin/*`) is served free and unmetered from Cloudflare Pages' CDN; only `/api/*` invokes Pages Functions.

---

## 3. Repository Target Structure (Additive, Clean Separation)

```text
/home/thededax/Documents/project water/
├── public/
│   ├── _routes.json                  # Only /api/* invokes Functions
│   └── _headers                      # CSP, HSTS, X-Frame-Options, Referrer-Policy
├── migrations/
│   ├── 0001_initial_schema.sql       # All 25 tables, constraints, indexes
│   └── 0002_seed_bhagalpur_pilot.sql # Optional local/staging seed (NEVER prod passwords)
├── functions/
│   ├── _middleware.ts                # Request ID, security headers, CORS, error envelope
│   ├── lib/
│   │   ├── env.ts                    # Env bindings interface (DB, FIREBASE_PROJECT_ID, ALLOWED_ORIGINS)
│   │   ├── auth.ts                   # Firebase RS256 JWKS verifier + Cache-Control cache
│   │   ├── rbac.ts                   # Role/tenant guards + D1 user resolution
│   │   ├── db.ts                     # Batch helpers, ID generators (UUIDv7/CSPRNG), IST helpers
│   │   ├── errors.ts                 # Typed ApiError + canonical JSON envelope
│   │   ├── idempotency.ts            # Idempotency-Key check/store helpers
│   │   ├── jar-crypto.ts             # CSPRNG opaque QR token generation + SHA-256 hashing
│   │   ├── state-machines.ts         # Order & Jar transition matrices (ported from src/services/)
│   │   ├── subscription-engine.ts    # Idempotent schedule generation & lazy materialization
│   │   └── validation.ts             # Shared Zod schemas (imported by frontend too if in shared/)
│   └── api/
│       └── v1/                       # File-based Pages Functions routes (58 endpoints)
│           ├── health.ts
│           ├── auth/
│           ├── me.ts
│           ├── supplier.ts
│           ├── orders/
│           ├── subscriptions/
│           ├── scheduled-deliveries/
│           ├── payments/
│           ├── deposits/
│           ├── jars/
│           ├── staff/
│           ├── customer/
│           ├── admin/
│           ├── scans/
│           └── notifications/
├── shared/                           # Pure TS domain types & Zod schemas (frontend + Functions)
│   ├── domain.ts
│   └── ist.ts
├── wrangler.jsonc                    # D1 binding `DB`, compatibility_date, pages_build_output_dir
└── src/                              # React 19 SPA (firebase/auth only; drops firestore + demoStore)
```

---

## 4. End-to-End Request Lifecycle

Every request to `/api/v1/**` follows this deterministic 8-step pipeline:

```mermaid
sequenceDiagram
    participant C as Client SPA
    participant M as _middleware.ts
    participant A as auth.ts (JWKS)
    participant R as rbac.ts
    participant H as Route Handler
    participant D as Cloudflare D1

    C->>M: POST /api/v1/staff/scans/deliver<br/>Authorization: Bearer <JWT><br/>Idempotency-Key: <uuid>
    M->>M: 1. Attach x-request-id, check CORS origin,<br/>handle OPTIONS preflight, enforce JSON size limit (<= 64 KB)
    M->>A: 2. Extract Bearer token & verify RS256 via JWKS
    A->>A: Check alg=RS256, kid, signature, iss, aud, exp, iat, sub
    alt Invalid / Expired / Missing Token
        A-->>C: 401 UNAUTHENTICATED (no D1 read wasted!)
    end
    A->>R: 3. Lookup D1 users row by firebase_uid (+ staff/customer link)
    alt User inactive or missing (except /auth/register)
        R-->>C: 403 USER_NOT_PROVISIONED / ACCOUNT_DISABLED
    end
    R->>H: 4. Check role & tenant scope (supplier_id, staff_id, customer_id)
    H->>H: 5. Parse & validate JSON body via Zod strict schema
    H->>D: 6. Check idempotency_keys (for mutating POSTs)
    alt Replay with matching request_hash
        D-->>C: Return cached status_code & response_json
    end
    H->>D: 7. Execute atomic env.DB.batch([...]) with conditional SQL guards
    H->>D: 8. Record audit_logs / qr_scan_logs & return canonical JSON envelope
    M-->>C: HTTP 200/201 + security headers + x-request-id
```

### Canonical Error & Success Response Envelopes
Every endpoint returns JSON with a predictable contract (never raw stack traces or SQL errors):

**Success (`2xx`):**
```json
{
  "ok": true,
  "data": { ... },
  "meta": {
    "requestId": "req_01J...",
    "serverTime": "2026-12-28T16:45:00.000Z"
  }
}
```

**Error (`4xx`/`5xx`):**
```json
{
  "ok": false,
  "error": {
    "code": "INVALID_JAR_TRANSITION",
    "message": "Jar JAR-000014 is currently WITH_CUSTOMER and cannot be delivered.",
    "details": { "jarId": "JAR-000014", "currentStatus": "WITH_CUSTOMER" }
  },
  "meta": {
    "requestId": "req_01J..."
  }
}
```

**Standard HTTP Status Mapping:**
- `400` `VALIDATION_ERROR` — Zod parse failure, malformed JSON, invalid IST date
- `401` `UNAUTHENTICATED` — Missing/expired/invalid Firebase ID token
- `403` `FORBIDDEN` — Role mismatch, cross-tenant access, staff accessing `/payments`
- `404` `NOT_FOUND` — Entity missing **or** belongs to another supplier (prevents ID enumeration)
- `409` `STATE_CONFLICT` / `IDEMPOTENCY_CONFLICT` / `ALREADY_EXISTS` — Concurrent jar scan race, duplicate order/email, mismatched body on reused `Idempotency-Key`
- `422` `BUSINESS_RULE_VIOLATION` — Order qty met, past delivery date, deposit insufficient, invalid state transition
- `429` `RATE_LIMITED` — Soft D1-backed per-user/route throttle exceeded (see `18_SECURITY_AND_PERMISSION_MODEL.md`)
- `500` `INTERNAL_ERROR` — Unhandled error (logged with `requestId`, generic message returned)
- `503` `DB_QUOTA_OR_UNAVAILABLE` — D1 daily quota or upstream JWKS unreachable

---

## 5. Firebase ID Token Verification (Workers / Web Crypto — NO `firebase-admin`)

### Why NOT `firebase-admin`?
`firebase-admin` pulls in heavy Node.js dependencies (`grpc`, `http2`, `crypto`, `fs`) that fail or bloat cold starts on Cloudflare Pages Functions. Instead, we follow Google's official **third-party JWT verification specification**.

### Public JWKS Source & Caching Strategy
- **JWKS URL:** `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
- **Cache Behavior (respects `Cache-Control: max-age`):**
  1. Parse `max-age=(\d+)` from Google's HTTP `Cache-Control` response header (typically ~5–6 hours, e.g., `max-age=19000`–`24000`). Fall back to `300s` minimum if header is missing/malformed, clamp ceiling to `86400s`.
  2. Store `{ keysByKid: Map<string, CryptoKey>, expiresAtMs: number, fetchedAtMs: number }` in **module-scope isolate memory** (`jose`'s `importJWK` imports each RSA public key into a native `CryptoKey` once per cache refresh — fast and < 0.2 ms per subsequent verification!).
  3. **In-flight deduplication:** Keep a single `pendingRefresh: Promise<void> | null` so concurrent requests hitting a cold isolate make **one** `fetch()` to Google, not N.
  4. **Key rotation (`kid` miss):** If a valid-looking token arrives with an unknown `kid`, trigger a single refresh **only if** `Date.now() - fetchedAtMs > 60_000` (60-second cooldown prevents attackers from DoS-ing Google fetches with random `kid` headers!).
  5. **Workers Cache API Layer (Optional Zero-Cost Boost):** Optionally cache the raw JWKS JSON in `caches.default` using the parsed `Cache-Control` header so cold isolates in the same Cloudflare PoP avoid hitting Google on cold start.

### Exact Claims Validation Checklist (Fail-Closed)
Every single check must pass before accepting a token:
1. Header `alg === 'RS256'` (reject `none`, `HS256`, or anything else — prevents algorithm confusion).
2. Header `kid` is a non-empty string present in the Google JWKS map.
3. Cryptographic RSASSA-PKCS1-v1_5 + SHA-256 signature verifies via Web Crypto (`jose` `jwtVerify`).
4. `iss === "https://securetoken.google.com/" + env.FIREBASE_PROJECT_ID`.
5. `aud === env.FIREBASE_PROJECT_ID`.
6. `exp` is a finite integer `> nowSeconds` (allow max `30s` clock skew only; never negative/missing).
7. `iat` is a finite integer `<= nowSeconds + 30`.
8. `auth_time` (when present) is `<= nowSeconds + 30`.
9. `sub` is a non-empty string `<= 128` chars (treated as `firebase_uid`).
10. **Role & Tenant Resolution:** NEVER trust custom claims or request body for `role`, `supplierId`, `customerId`, or `staffId`. Always query D1 `users WHERE firebase_uid = ? AND status = 'Active'`.
11. **Google / Email Verification Check:** For `/auth/register` auto-linking a pre-created staff/customer email, require `email_verified === true` on the JWT (Google Sign-In sets this automatically; Email/Password requires verification link before email-based linking!).

### Reference Pseudocode (`functions/lib/auth.ts`)
```ts
import { importJWK, jwtVerify, decodeProtectedHeader, type JWK } from 'jose';

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MIN_CACHE_TTL_MS = 300_000;      // 5 min floor
const MAX_CACHE_TTL_MS = 86_400_000;   // 24 hr cap
const REFRESH_COOLDOWN_MS = 60_000;    // 60 s DoS guard on unknown kid

let cache: { keys: Map<string, CryptoKey>; expiresAt: number; fetchedAt: number } | null = null;
let inflight: Promise<void> | null = null;

function parseMaxAgeMs(cacheControl: string | null): number {
  const m = cacheControl?.match(/max-age=(\d+)/i);
  const seconds = m ? Number(m[1]) : 300;
  return Math.min(MAX_CACHE_TTL_MS, Math.max(MIN_CACHE_TTL_MS, seconds * 1000));
}

async function refreshKeys(): Promise<void> {
  if (!inflight) {
    inflight = (async () => {
      const res = await fetch(JWKS_URL, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
      const body = (await res.json()) as { keys: Array<JWK & { kid?: string }> };
      const keys = new Map<string, CryptoKey>();
      for (const jwk of body.keys ?? []) {
        if (jwk.kid && jwk.kty === 'RSA') {
          keys.set(jwk.kid, (await importJWK(jwk, 'RS256')) as CryptoKey);
        }
      }
      const now = Date.now();
      cache = { keys, fetchedAt: now, expiresAt: now + parseMaxAgeMs(res.headers.get('Cache-Control')) };
    })().finally(() => { inflight = null; });
  }
  await inflight;
}

export async function verifyFirebaseIdToken(token: string, projectId: string) {
  const header = decodeProtectedHeader(token);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Invalid token header');

  if (!cache || Date.now() >= cache.expiresAt) {
    await refreshKeys();
  }
  let key = cache?.keys.get(header.kid);
  if (!key && cache && Date.now() - cache.fetchedAt > REFRESH_COOLDOWN_MS) {
    await refreshKeys();
    key = cache.keys.get(header.kid);
  }
  if (!key) throw new Error('Unknown signing key');

  const { payload } = await jwtVerify(token, key, {
    algorithms: ['RS256'],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    clockTolerance: 30,
  });

  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Missing sub');
  return {
    firebaseUid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
    emailVerified: payload.email_verified === true,
    signInProvider: (payload.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider ?? 'unknown',
    authTime: typeof payload.auth_time === 'number' ? payload.auth_time : null,
  };
}
```
*Note: Checking `iat <= now + 30` and `auth_time <= now + 30` explicitly is added in the production implementation alongside `jose`'s `exp`/`nbf`/`iss`/`aud` checks.*

---

## 6. Verified Free-Tier Budget & Capacity Math (as of 2026-12-28)

### Official Free-Tier Quotas
| Service | Metric | Free Tier Limit | Reset Window |
|---|---|---|---|
| **Cloudflare Pages** | Static asset requests & bandwidth | Unlimited | — |
| **Cloudflare Pages Functions** | Invocations | **100,000 / day** | 00:00 UTC |
| **Cloudflare Pages Functions** | CPU time per invocation | **10 ms** (I/O wait excluded) | Per request |
| **Cloudflare Pages Functions** | Memory / Subrequests | **128 MB / 50 external** | Per request |
| **Cloudflare D1** | Rows read (rows *scanned*) | **5,000,000 / day** | 00:00 UTC |
| **Cloudflare D1** | Rows written (`INSERT`/`UPDATE`/`DELETE`) | **100,000 / day** | 00:00 UTC |
| **Cloudflare D1** | Storage | **5 GB total / 500 MB per DB** | Persistent |
| **Cloudflare D1** | Databases per account | **10 databases** | Persistent |
| **Cloudflare D1** | Queries per Worker invocation | **1,000** (`db.batch()` counts as **1**) | Per request |
| **Cloudflare D1** | Time Travel (automatic backup) | **7 days** (max 10 restores / 10 min) | Rolling |
| **Firebase Auth (Spark)** | MAU (Email + Google) | **50,000 / month** | Monthly |
| **Firebase Auth (Spark)** | DAU (Tier 1 providers) | **3,000 / day** | Daily |
| **Firebase Auth (Spark)** | Password reset emails | **150 / day** | Daily |
| **Firebase Auth (Spark)** | Verification emails | **1,000 / day** | Daily |
| **Firebase Auth (Spark)** | Email link sign-in | **5 / day** (do NOT enable) | Daily |

### Workload Projection: Pilot vs. Scale-Up (10× Growth)

| Scenario | Active Customers | Orders / Day | Scans / Day | API Invocations / Day | D1 Rows Read / Day* | D1 Rows Written / Day | DB Size / Year | % of Free Limit Used |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Bhagalpur Pilot (Day 1–90)** | 50 | 40 | 120 | ~1,200 | ~18,000 | ~1,100 | ~12 MB | **1.2%** API · **0.4%** reads · **1.1%** writes · **2.4%** DB |
| **Pilot Full (1 Plant)** | 250 | 180 | 550 | ~5,500 | ~85,000 | ~4,800 | ~55 MB | **5.5%** API · **1.7%** reads · **4.8%** writes · **11%** DB |
| **City Growth (5 Plants)** | 1,500 | 900 | 2,700 | ~28,000 | ~450,000 | ~24,000 | ~280 MB | **28%** API · **9%** reads · **24%** writes · **56%** DB |
| **Ceiling Before Paid** | ~4,500 | ~3,000 | ~9,000 | ~90,000 | ~1.5M | ~80,000 | ~500 MB (archive!) | **~90%** — time to upgrade ($5/mo Workers Paid) |

*\*Indexed queries assumption: average 15 rows scanned per API call. Unindexed full-table scans on `jar_movements` would blow the read budget — every hot query in Doc 16 has a covering composite index starting with `supplier_id`!*

### CPU Time Discipline (10 ms Limit)
- **What stays well under 10 ms:** JSON parse (< 64 KB), Zod validation (~0.3 ms), `jose` RSA verify on cached `CryptoKey` (~0.3 ms), SHA-256 hash (~0.05 ms), JSON serialize. Total active CPU per request: **~1–2 ms** (5–10× headroom).
- **What to avoid inside Functions:** Server-side QR PNG rendering (do in browser via `qrcode`), large CSV builds in memory (paginate/limit to 5,000 rows per export), `bcrypt`/`scrypt`/`argon2` (Firebase handles passwords!), heavy ORMs (Prisma/TypeORM).

### Daily Operational Quotas to Monitor
1. Firebase password-reset emails (150/day cap) — sufficient for pilot; alert if > 100/day.
2. D1 `idempotency_keys` & `qr_scan_logs` growth — prune expired `idempotency_keys` (`expires_at < now`, keep 7 days) opportunistically inside admin overview/materialization calls (bounded `DELETE ... LIMIT 200`).
3. D1 database size (`500 MB` per DB cap) — with ~55 MB/year for 1 full plant, **~9 years** of headroom before archiving old `qr_scan_logs`/`jar_movements`!

---

## 7. Local Development & Testing Workflow (₹0 Offline-Ready)

### Prerequisites (see `04_SKILL_AND_TOOL_SELECTION.md`)
- Install as devDeps (only once approved in implementation phase): `wrangler`, `@cloudflare/workers-types`
- Runtime deps: `react-router`, `zod`, `jose` (remove `firebase/firestore` imports)

### Local Dev Topology (Miniflare via `wrangler pages dev`)
```bash
# 1. Apply D1 schema locally (creates SQLite file in .wrangler/state/v3/d1/)
npx wrangler d1 migrations apply project-water-db --local

# 2. Seed synthetic Bhagalpur pilot data locally (optional)
npx wrangler d1 execute project-water-db --local --file=./migrations/0002_seed_bhagalpur_pilot.sql

# 3. Build React SPA (or proxy Vite HMR) and serve with Pages Functions + local D1
npm run build
npx wrangler pages dev dist --d1 DB=project-water-db --local --binding FIREBASE_PROJECT_ID=your-spark-project-id
```

### Automated Testing Strategy
1. **Unit Tests (Vitest):** Pure state machines (`state-machines.ts`), IST date math, paise arithmetic, subscription date generator, Zod schemas, QR token entropy & SHA-256 hashing.
2. **Integration Tests (Miniflare / D1 Local):** Run real SQLite migrations in Vitest (via `@cloudflare/vitest-pool-workers` or `better-sqlite3`/`node:sqlite` + local D1), testing:
   - Concurrent double-scan race (must produce exactly 1 success + 1 conflict)
   - Cross-tenant `supplier_id` isolation (`404`/`403`)
   - Delivery staff `403` on `/payments`
   - JWT verification with synthetic RSA keypair (valid, expired, wrong `aud`, wrong `iss`, `alg:none`, unknown `kid` cooldown)
   - Lazy subscription materialization idempotency (running twice yields zero duplicate orders)
3. **Manual/Playwright E2E:** Full browser flow against local `wrangler pages dev` + real Firebase Spark test project (or local Auth Emulator strictly for CI).

---

## 8. Deployment, Environments & Secret Management

### Environments
| Environment | Cloudflare Pages Branch | D1 Database | Firebase Project |
|---|---|---|---|
| **Local** | Dev machine | Local Miniflare SQLite (`--local`) | Dev Spark project (or emulator) |
| **Preview / Staging** | Non-`main` branches | `project-water-db-staging` | Staging Spark project |
| **Production** | `main` | `project-water-db-prod` | Prod Spark project (Email + Google only) |

### Environment Variables & Bindings (`wrangler.jsonc` + Pages Dashboard)
- **Non-secret bindings:**
  - `DB` → D1 database binding (`project-water-db-prod`)
  - `FIREBASE_PROJECT_ID` → Plain var (public identifier, needed for `iss`/`aud`)
  - `ALLOWED_ORIGINS` → e.g. `https://project-water.pages.dev,https://app.example.in`
  - `PILOT_SUPPLIER_ID` → `SUP-BGP-01`
- **Frontend build-time vars (`VITE_*`, public Firebase config only):**
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
  - *(Drop unused `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID` once Firestore/Storage removed.)*
- **Optional secrets (via `npx wrangler pages secret put` — NEVER committed):**
  - `AUDIT_IP_SALT` — HMAC salt for hashing client IP addresses in `audit_logs`
  - `QR_LABEL_HMAC_KEY` — Optional HMAC key if verifying external label print batches

### Zero-Downtime Deployment Runbook
```bash
# 1. Verify types, tests, and production build locally
npx tsc --noEmit && npm test && npm run build

# 2. Apply pending D1 migrations (expand-first, backward-compatible!)
npx wrangler d1 migrations apply project-water-db-prod --remote

# 3. Deploy static assets + Pages Functions atomically
npx wrangler pages deploy dist --project-name=project-water --branch=main

# 4. Smoke test live health endpoint
curl -sf https://project-water.pages.dev/api/v1/health | jq .
```

---

## 9. Backup, Export & Disaster Recovery Runbook

Cloudflare D1 Free includes **7-day automatic Time Travel** (point-in-time recovery to any minute, max 10 restores per 10 minutes). Because 7 days is short for financial/deposit ledgers, add a **free weekly/monthly SQL export** saved offline by the founder:

```bash
# Export full schema + data to timestamped SQL dump
mkdir -p backups
npx wrangler d1 export project-water-db-prod --remote --output="./backups/pw-$(date -u +%Y%m%dT%H%M%SZ).sql"

# Compress and encrypt locally before storing in private Google Drive / USB
gzip ./backups/pw-*.sql
# Store offsite (e.g. encrypted archive in founder's Google Drive) — NEVER commit to Git!
```

### Point-in-Time Recovery (Accidental Bad Write / Migration)
```bash
# Inspect bookmark or restore to specific UTC timestamp (within 7 days)
npx wrangler d1 time-travel info project-water-db-prod
npx wrangler d1 time-travel restore project-water-db-prod --timestamp="2026-12-28T10:00:00Z"
```

### Cold Restore from SQL Export (Beyond 7 Days)
```bash
# Restore into a fresh D1 database, verify row counts & ledger reconciliation, then swap binding
npx wrangler d1 create project-water-db-restore
npx wrangler d1 execute project-water-db-restore --remote --file=./backups/pw-20261228.sql
```

**Post-Restore Verification Checklist:**
1. Verify `SUM(deposit_ledger.signed_delta_paise) == customers.deposit_balance_paise` for every customer.
2. Verify `SUM(payment_entries verified) == payments.amount_paid_paise` for every payment.
3. Verify latest `jar_movements.new_status == jars.status` for every jar.
4. Confirm `audit_logs` contains no unexpected gap.

---

## 10. Key Differences from Legacy Prototype Audit (`01_*` & `02_*`)

| Legacy Prototype (`localStorage`) | Target Architecture (D1 + Pages Functions + Firebase Auth) |
|---|---|
| `localStorage` JSON blob + `BroadcastChannel` | Cloudflare D1 relational SQLite (single source of truth across all devices) |
| Plaintext `Demo@1234` + spoofable `sessionStorage` user ID | Firebase Auth RS256 JWT verified via Web Crypto/JWKS on every API call |
| Unused `firebase/firestore` bundled (+~300 KB bloat) | Removed; `firebase/app` + `firebase/auth` only |
| No URL routing / 1 MB single chunk | React Router + lazy route chunks + `/api/v1/*` Functions |
| Silent `localStorage` quota failures / unhandled throws | Typed error envelope + HTTP status + retry/offline queue UX |
| Zero backups / audit | 7-day D1 Time Travel + `wrangler d1 export` + immutable `audit_logs` |
