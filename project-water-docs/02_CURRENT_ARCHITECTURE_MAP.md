# 02 — Current Architecture Map: Organise Water

> **Date**: 2026-12-28 | **Branch / Commit**: `pilot-mvp` @ `e4bb34e`
> **Purpose**: Document the **actual** current runtime architecture (not aspirational docs) and map exact gaps vs. the target pilot stack (**Cloudflare Pages + Pages Functions + D1 + Firebase Auth Spark ₹0**).

---

## 1. Current Tech Stack

| Layer | Actual Implementation | Notes |
|---|---|---|
| **Frontend Framework** | React `19.3.1` + TypeScript `~5.7.2` | SPA mounted in `index.html` → `src/main.tsx` |
| **Build Tool** | Vite `6.4.6` (`@vitejs/plugin-react` `4.3.4`) | Single JS bundle: `1,001.54 kB` (`278.66 kB` gzip) |
| **Styling** | Tailwind CSS `4.0.9` (`@tailwindcss/vite`) | Inter + JetBrains Mono via Google Fonts CDN |
| **Routing** | **None** (`useState` tab/section switches) | No URL routes, no deep links, no browser back support |
| **Icons** | `lucide-react` `0.475.0` | Tree-shaken icons |
| **QR Generation / Scan** | `qrcode` `1.5.4` / `html5-qrcode` `2.3.8` | PNG data URL + popup print; webcam + manual input |
| **State Management** | Custom singleton `DemoStore` (`src/services/demoStore.ts`) | Pub/sub listeners + full-state React `useState` in `App.tsx` |
| **Persistence (ACTUAL)** | Browser `localStorage` (`organise_water_demo_db_v1`) | Synced across same-origin tabs via `BroadcastChannel` |
| **Session Storage** | Browser `sessionStorage` (`organise_water_session_user_id`) | Plain string ID, no token, no signature |
| **Backend / API** | **NONE** | No HTTP API, no Functions, no Workers, no Express |
| **Database (ACTUAL)** | **NONE** (JSON blob in `localStorage`) | `firebase/firestore` installed & imported in unused `db` export |
| **Auth (ACTUAL)** | Plaintext email/password match against in-memory array | `firebase/auth` installed & imported in unused `auth` export |
| **Deployment Config** | **NONE** | No `wrangler.*`, `firebase.json`, `.firebaserc`, `Dockerfile`, or CI |
| **Testing** | Vitest `3.2.7` + jsdom `26.0.0` | 14/14 pure service tests; 0 component/E2E tests |

---

## 2. Actual Repository File Tree

```text
/home/thededax/Documents/project water/
├── .env.example                 # 7 unused VITE_FIREBASE_* vars (only checked for banner text)
├── .gitignore                   # Ignores node_modules, dist, .env*, *.tsbuildinfo, .DS_Store
├── index.html                   # SPA root, Google Fonts (Inter, JetBrains Mono), DEMO title
├── package.json                 # organise-water v0.1.0 (includes unused firebase dep)
├── package-lock.json
├── vite.config.ts               # Vitest + React + Tailwind v4 plugin
├── tsconfig.json                # Project references (app + node)
├── tsconfig.app.json            # Strict TS config for src/
├── tsconfig.node.json           # Strict TS config for vite.config.ts
├── firestore.rules              # 101 lines — UNUSED, contains critical RBAC flaws (to retire)
├── firestore.indexes.json       # 4 composite indexes — UNUSED (to retire)
├── [9 existing root *.md docs]  # README, PRD, MARKET_RESEARCH, MVP_PLAN, DB_ARCH, FIREBASE, QR, DEMO, QA
├── project-water-docs/          # New multi-agent docs directory (this audit lives here)
└── src/
    ├── main.tsx                 # StrictMode ReactDOM root
    ├── App.tsx                  # Session check + role switch (58 LOC)
    ├── index.css                # @import "tailwindcss", fonts, @media print rule
    ├── vite-env.d.ts            # Vite client types
    ├── lib/
    │   └── firebase.ts          # Initializes app/auth/db — auth & db UNUSED everywhere (28 LOC)
    ├── types/
    │   └── domain.ts            # All TypeScript interfaces & DemoDatabaseState (334 LOC)
    ├── utils/
    │   └── format.ts            # IST dates, INR formatting, badge classes (135 LOC)
    ├── data/
    │   └── seedData.ts          # Bhagalpur demo dataset generator (728 LOC)
    ├── services/
    │   ├── demoStore.ts         # localStorage + BroadcastChannel store & all mutations (1,004 LOC)
    │   ├── jarLifecycle.ts      # State machine & QR scan validation logic (268 LOC)
    │   ├── subscriptionEngine.ts# Weekly calc & scheduledDelivery generator (78 LOC)
    │   └── paymentEngine.ts     # Append-only PaymentEntry helper (48 LOC)
    ├── components/
    │   ├── AuthScreen.tsx       # Demo login, quick-switch buttons, customer signup (341 LOC)
    │   ├── QrCodeDisplay.tsx    # QR PNG renderer + download/print popup (128 LOC)
    │   └── QrScannerModal.tsx   # html5-qrcode camera + manual input + quick-pick (189 LOC)
    ├── interfaces/
    │   ├── CustomerApp.tsx      # Customer mobile UI — 5 tabs (968 LOC)
    │   ├── DeliveryStaffApp.tsx # Staff mobile UI — 5 tabs (612 LOC)
    │   └── SupplierAdminDashboard.tsx # Admin desktop UI — 7 sections + 4 modals (1,405 LOC)
    └── tests/
        ├── setup.ts             # Clears localStorage beforeEach
        └── acceptance.test.ts   # 14 Vitest tests against demoStore (233 LOC)
```

*(Note: NO `functions/`, NO `migrations/`, NO `public/`, NO `wrangler.toml`, NO `firebase.json` exist.)*

---

## 3. Current Data Flow Diagram (Actual Runtime)

```mermaid
flowchart TD
    subgraph Browser["Single Browser (Client-Only — ZERO Backend)"]
        direction TB
        SS["sessionStorage<br/>organise_water_session_user_id"]
        LS["localStorage<br/>organise_water_demo_db_v1 (JSON blob)"]
        BC["BroadcastChannel<br/>organise_water_sync"]

        Seed["src/data/seedData.ts<br/>createSeedDatabaseState()"]
        Store["src/services/demoStore.ts<br/>Singleton DemoStore"]
        Engines["Pure Engines<br/>jarLifecycle.ts<br/>subscriptionEngine.ts<br/>paymentEngine.ts"]

        App["src/App.tsx<br/>Role Switch (no URL router)"]
        Auth["AuthScreen.tsx"]
        Cust["CustomerApp.tsx<br/>(5 tabs)"]
        Admin["SupplierAdminDashboard.tsx<br/>(7 sections, 4 modals)"]
        Staff["DeliveryStaffApp.tsx<br/>(5 tabs + QrScannerPanel)"]

        LS -->|"loadInitialState()"| Store
        Seed -.->|"if empty/corrupt"| Store
        Store <-->|"commit() / persist()"| LS
        Store <-->|"full JSON snapshot"| BC
        Store --> Engines
        Store -->|"subscribe()"| App
        SS -->|"currentUserId"| App

        App -->|"no user"| Auth
        App -->|"CUSTOMER"| Cust
        App -->|"SUPPLIER_ADMIN"| Admin
        App -->|"DELIVERY_STAFF"| Staff

        Auth -->|"authenticate / registerDemoCustomer"| Store
        Cust -->|"orders, subs"| Store
        Admin -->|"accept, assign, pay, jars, reset"| Store
        Staff -->|"scanDeliver, scanCollect, complete, report"| Store
    end

    FB["src/lib/firebase.ts<br/>initializeApp / getAuth / getFirestore"]
    Auth -.->|"imports isFirebaseConfigured ONLY<br/>(banner text — NO API calls!)"| FB
```

---

## 4. Current Authentication & Role Definition Flow

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant A as AuthScreen.tsx
    participant D as demoStore.ts
    participant S as sessionStorage
    participant R as App.tsx

    U->>A: Enter email + password OR click Quick Role Button
    A->>D: demoStore.authenticate(email, password)
    D->>D: users.find(u.email === email && u.password === password)
    D-->>A: UserAccount (plaintext password field included!)
    A->>R: onAuthenticated(user)
    R->>S: setItem('organise_water_session_user_id', user.id)
    R->>R: switch (currentUser.role) → render portal
    Note over S,R: SECURITY GAP: Editing sessionStorage ID<br/>impersonates ANY role without password!
```

### How Roles Are Defined Today
In `src/types/domain.ts:1`:
```ts
export type UserRole = 'CUSTOMER' | 'SUPPLIER_ADMIN' | 'DELIVERY_STAFF';
```
- **Role records** live inside `DemoDatabaseState.users[]` (`src/data/seedData.ts:218-254`).
- **Role scoping keys**: `supplierId` (always `'SUP-BGP-01'`), optional `customerId` (for `CUSTOMER`), optional `staffId` (for `DELIVERY_STAFF`).
- **Seeded accounts**: 1 `SUPPLIER_ADMIN`, 3 `DELIVERY_STAFF`, 3 `CUSTOMER` logins (note: **17 of 20 seeded customers have no `UserAccount` and cannot log in**).
- **Enforcement**: Strictly conditional UI rendering in `App.tsx:48-55`. `demoStore.ts` defines `canViewCustomer()` and `canAccessAdminFinancials()` (lines 179–197), **neither of which is called by any UI component or mutation method**.

---

## 5. `firestore.rules` & Schema vs. Actual Local State

| Collection in `DATABASE_ARCHITECTURE.md` | In `DemoDatabaseState` (`domain.ts`) | In `firestore.rules` | Actually Read/Written in UI? |
|---|---|---|---|
| `users` | Yes (7 seeded) | Yes (flawed create/read) | Read on login/session; write on signup |
| `suppliers` | Yes (1 seeded) | Yes | Read-only header/pricing |
| `serviceAreas` | Yes (10 seeded) | **No** | **Never read** (hardcoded in `AuthScreen.tsx:11-22`) |
| `deliverySlots` | Yes (3 seeded) | **No** | **Never read** (hardcoded in `format.ts:74-83` & dropdowns) |
| `products` | Yes (1 seeded) | **No** | **Never read** (hardcoded `'PROD-20L-RO'`) |
| `customers` | Yes (20 seeded) | Yes (flawed create/update) | Read in Customer & Admin; write on signup |
| `deliveryStaff` | Yes (3 seeded) | Yes | Read-only in Staff & Admin (no CRUD) |
| `orders` | Yes (15 seeded) | Yes (flawed create/update) | Read/Write across all 3 portals |
| `orderItems` | Yes (15 seeded) | **No** | Written on order create; **never read** in UI |
| `subscriptions` | Yes (15 seeded) | Yes (flawed write) | Read/Write in Customer & Admin |
| `scheduledDeliveries` | Yes (active subs × 14d) | Yes | Read in Customer only; **never turned into Orders** |
| `payments` | Yes (6 seeded) | Yes (blocks staff) | Read in Customer & Admin; write in Admin |
| `jars` | Yes (50 seeded) | Yes (admin write only) | Read/Write in Admin & Staff; read in Customer |
| `jarTransactions` | Yes (seeded history) | Yes (append-only; staff forgeable) | Read/Write across all 3 portals |
| `jarAssignments` | Yes (active assignments) | **No** | Written on assign/deliver; **never read** in UI |
| `inventory` | **NO (missing)** | **No** | Derived via `.filter()` in Admin KPIs |
| `notifications` | Yes (1 seeded) | **No** | Written by `reportDeliveryProblem`; **never read in UI** |
| `systemSettings` | Yes (1 seeded) | **No** | **Never read** in UI |

*(Composite indexes in `firestore.indexes.json`: 4 defined for `orders` ×2, `jars`, `jarTransactions` — completely unused.)*

---

## 6. Deployment Setup & Environment Variables

- **Deployment config**: **None.** No `wrangler.toml`, `wrangler.jsonc`, `firebase.json`, `.firebaserc`, `_redirects`, `_headers`, or GitHub Actions workflow.
- **Environment variables** (`.env.example:1-7`):
  - `VITE_FIREBASE_API_KEY` (empty)
  - `VITE_FIREBASE_AUTH_DOMAIN` (empty)
  - `VITE_FIREBASE_PROJECT_ID` (empty)
  - `VITE_FIREBASE_STORAGE_BUCKET` (empty)
  - `VITE_FIREBASE_MESSAGING_SENDER_ID` (empty)
  - `VITE_FIREBASE_APP_ID` (empty)
  - *(Plus unused `VITE_FIREBASE_MEASUREMENT_ID` absent.)*
- **No `.env` or `.env.local` exists** in the workspace.
- **Target API base URL / Cloudflare D1 binding vars**: **None exist yet.**

---

## 7. Gap Analysis: Current Repo vs. Target Architecture

**Target Pilot Architecture (₹0 No-Card)**:
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + React Router on **Cloudflare Pages**
- **Backend / API**: **Cloudflare Pages Functions** (`/functions/api/**`)
- **Database**: **Cloudflare D1** (SQLite relational schema, foreign keys, atomic batch/transactions)
- **Auth**: **Firebase Authentication (Spark plan, ₹0)** — Email/Password + Google Sign-In **ONLY** (NO Firestore, NO Cloud Functions, NO Firebase Storage, NO Phone/SMS OTP, NO R2, NO paid plans)

```mermaid
flowchart LR
    subgraph Current["CURRENT (Demo Prototype)"]
        C1["Monolithic SPA<br/>(no router, 1 MB JS)"]
        C2["Plaintext Auth<br/>sessionStorage ID"]
        C3["localStorage JSON<br/>+ BroadcastChannel"]
        C4["Client-only checks<br/>(easily bypassed)"]
        C5["Unused firebase/firestore<br/>+ flawed firestore.rules"]
    end

    subgraph Target["TARGET (Pilot ₹0 Architecture)"]
        T1["Code-split React SPA<br/>+ React Router + shadcn/ui<br/>on Cloudflare Pages"]
        T2["Firebase Auth (Spark ₹0)<br/>Email/Password + Google<br/>ID Token JWT verified in Functions"]
        T3["Cloudflare Pages Functions<br/>REST API (/api/*)<br/>Server-side RBAC & state machine"]
        T4["Cloudflare D1 (SQLite)<br/>Normalized tables + constraints<br/>+ atomic batch() updates"]
        T5["NO Firestore / NO CF Functions<br/>NO Storage / NO R2 / NO SMS"]
    end

    C1 -.->|"Add Router, lazy split,<br/>remove firestore"| T1
    C2 -.->|"Verify RS256 Firebase JWT<br/>via JWKS in Web Crypto"| T2
    C3 -.->|"Replace demoStore calls<br/>with typed API client"| T3
    C4 -.->|"Enforce RBAC + transitions<br/>server-side on every write"| T3
    C5 -.->|"Retire firestore.rules,<br/>port model to D1 SQL"| T4
```

### Concrete Architectural Gaps

| Area | Current State | Required for Pilot Target |
|---|---|---|
| **Auth & Identity** | Plaintext passwords + `sessionStorage` user ID | Firebase Auth SDK (`firebase/auth` only — **drop `firebase/firestore`**); verify Firebase ID JWT via Google public JWKS inside Cloudflare Pages Functions (Web Crypto API, zero Node deps). Map `firebase_uid` → `users` table row in D1. |
| **Role Assignment** | Hardcoded in `seedData.ts`, self-editable via DevTools | Role stored server-side in D1 `users.role`; public signup creates `CUSTOMER` only; `SUPPLIER_ADMIN` & `DELIVERY_STAFF` provisioned/approved by trusted admin/seed script only. |
| **Multi-tenancy** | `supplierId` filtered client-side | Every D1 query parameterized by authenticated actor's `supplier_id` (and `customer_id` / `staff_id` as applicable). Zero trust in client-supplied IDs or prices. |
| **Database & Atomicity** | Whole-DB JSON rewrite in `localStorage` | Normalized D1 SQL schema with `FOREIGN KEY`, `CHECK`, `UNIQUE` constraints; `env.DB.batch([...])` for atomic jar handover + order update + immutable `jar_transactions` insert; atomic payment entry insert + balance recompute. |
| **QR Token Security** | Deterministic formula embedding `jarId` | Cryptographically random opaque token (`crypto.getRandomValues` / UUIDv4 / HMAC-signed) generated server-side; never reveals `jar_id` sequence. |
| **Routing & UX Shell** | `useState` tabs, no landing page, no URLs | React Router (`/` public landing, `/login`, `/customer/*`, `/supplier/*`, `/delivery/*`, `/admin/*`), route-level `React.lazy()` splitting, Error Boundaries, loading/error/empty states. |
| **Subscription Engine** | `scheduledDeliveries` generated client-side, never converted to `orders` | Server-side idempotent generation endpoint / manual "Generate Today's Subscription Orders" trigger (since Pages Functions don't run cron natively without a free Worker cron or admin trigger — evaluate during Backend Design). |
| **Bundle Cleanup** | 1,001 kB single chunk (includes unused Firestore!) | Removing `firebase/firestore` import + lazy-loading portals & `html5-qrcode` should cut initial load dramatically. |
| **UI System** | Ad-hoc Tailwind classes, native `window.confirm`, no a11y labels | shadcn/ui primitives (accessible dialogs, drawers, tables, forms, toasts) + consistent design tokens. |
| **Deployment / Config** | Zero config | `wrangler.toml` / `wrangler.jsonc`, `migrations/0001_init.sql`, `_routes.json`, `_headers` (CSP/security headers), Cloudflare Pages env vars (`FIREBASE_PROJECT_ID`, D1 binding `DB`). |
| **Offline / Field Reality** | Works offline only because it's `localStorage` | Explicit network error/retry handling + clear offline banner (optional lightweight IndexedDB queue later for delivery scans). |
| **Observability & Audit** | None (`notifications` unrendered, `!jar` scans unlogged) | Server-side audit log (`jar_transactions` including unregistered/failed scans, `notifications` inbox, structured error responses). |

### Recommended Disposal of Existing Firebase Artifacts
- **Keep & reuse (stripped)**: `src/lib/firebase.ts` — keep `firebase/app` + `firebase/auth` (`EmailAuthProvider` + `GoogleAuthProvider`), **remove** `firebase/firestore` import and `db` export.
- **Retire / archive**: `firestore.rules`, `firestore.indexes.json`, `DATABASE_ARCHITECTURE.md` (Firestore version), `FIREBASE_SETUP.md` (Firestore instructions).
