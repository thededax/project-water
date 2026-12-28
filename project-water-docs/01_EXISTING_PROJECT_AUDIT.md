# 01 — Existing Project Audit: Organise Water (Project Water)

> **Audit Metadata**
> - **Workspace**: `/home/thededax/Documents/project water`
> - **Branch / Commit**: `pilot-mvp` @ `e4bb34e` (*Initial commit: Organise Water 20L supply, subscription & smart QR jar tracking MVP*)
> - **Audit Date**: 2026-12-28
> - **Auditor**: Agent 01 — Project Archaeologist & Codebase Analyst
> - **Scope**: 100% of files in repo (all configs, Firebase rules/indexes, 9 root markdown docs, all 16 files in `src/`). No source files modified.

---

## Executive Reality Check

**Bottom line**: This repository is a **well-structured, single-browser client-side interactive prototype** built with React 19 + TypeScript + Vite + Tailwind CSS v4. It compiles cleanly and passes 14 in-memory service unit tests. **It has ZERO live backend, ZERO database connection, ZERO real authentication, ZERO server-side validation, ZERO URL routing, and ZERO deployment configuration.**

Key discrepancies between existing docs and actual code:

| Claim in Existing Docs | Actual Reality in Code | Evidence |
|---|---|---|
| `MVP_IMPLEMENTATION_PLAN.md:11` claims a `FirestoreAdapter` connects to live Auth + Cloud Firestore when env vars are set | **Does not exist.** Only `src/lib/firebase.ts` initializes `auth` and `db`; **nothing** in `src/` imports `auth` or `db`. Only `isFirebaseConfigured` is imported to change a banner string. | `src/lib/firebase.ts:14-28`, `src/components/AuthScreen.tsx:5,87` |
| `MVP_IMPLEMENTATION_PLAN.md:24` claims `functions/src/index.ts` was authored | **Does not exist.** No `functions/` directory exists anywhere in the repo. | Repo root listing |
| `DATABASE_ARCHITECTURE.md:13-32` claims 18 Firestore collections mirrored 1:1 | Only **17** arrays exist in `DemoDatabaseState`; the `inventory` collection is absent. Several of the 17 (`serviceAreas`, `deliverySlots`, `products`, `orderItems`, `jarAssignments`, `notifications`, `systemSettings`) are seeded but never or barely used in UI. | `src/types/domain.ts:314-334` |
| `FIREBASE_SETUP.md:4` implies configuring `.env.local` connects to a Firebase project | Setting `VITE_FIREBASE_*` switches the amber login banner text to `"Firebase Connected"`, **while 100% of reads/writes still hit `localStorage`**. Actively misleading. | `src/components/AuthScreen.tsx:86-87`, `src/services/demoStore.ts:31-87` |
| `QA_REPORT.md:5` reports `10 / 10` tests passed | **14 / 14** tests exist and pass (4 regression tests added after doc was written). Zero React UI / component tests exist despite `@testing-library/react` being installed. | `src/tests/acceptance.test.ts:1-233`, `package.json:23` |
| `PRODUCT_REQUIREMENTS.md:36` specifies 3 charts from real data | The "Weekly Order Volume" chart renders a **hardcoded literal array** (`Mon: 14, Tue: 10, Wed: 18, ...`), not live order data. | `src/interfaces/SupplierAdminDashboard.tsx:359-368` |
| `PRODUCT_REQUIREMENTS.md:36` specifies "Cans Delivered This Week" KPI | Sums **all** delivered orders of **all time**, with no date filter. | `src/interfaces/SupplierAdminDashboard.tsx:133-135` |
| `QR_TRACKING_WORKFLOW.md:6` specifies "opaque QR token" | Deterministically derived from sequential jar number (`(num * 7919 + 104729) % 0xffff`) and embeds the `jarId` (`OWJ-BGP-000001-XXXX`). Trivially enumerable/forgeable. | `src/data/seedData.ts:74-77`, `src/services/demoStore.ts:620-621` |

---

## 1. Apps, Portals & Roles Inside the Repo

There is **one single-page React app** (`src/App.tsx`) that conditionally renders one of **four** UI views based on `sessionStorage` user ID and `currentUser.role`. There is **no URL routing** (`react-router` is not installed).

| Portal / View | Role Code | File & LOC | Target User | Layout |
|---|---|---|---|---|
| **Auth / Role Switcher** | Unauthenticated | `src/components/AuthScreen.tsx` (341 LOC) | Demo evaluators / new customer sign-up | Centered mobile card (`max-w-md`) |
| **Customer App** | `CUSTOMER` | `src/interfaces/CustomerApp.tsx` (968 LOC) | Household / local customer | Mobile-first centered column (`max-w-md`) + fixed bottom nav |
| **Supplier / Admin Dashboard** | `SUPPLIER_ADMIN` | `src/interfaces/SupplierAdminDashboard.tsx` (1,405 LOC) | Water plant owner / operator | Desktop-first sidebar (`lg:static`) + collapsible mobile drawer |
| **Delivery Staff App** | `DELIVERY_STAFF` | `src/interfaces/DeliveryStaffApp.tsx` (612 LOC) | Delivery rider (e-rickshaw / auto) | Mobile-first centered column (`max-w-md`) + fixed bottom nav |
| **Marketing / Landing Page** | Public | **MISSING** | Prospective customers / suppliers | Opens directly into Demo Login card |
| **Platform / Super Admin** | `SUPER_ADMIN` | **MISSING** | Project Water operator | No multi-supplier onboarding/approval UI |

### 1.1 AuthScreen (`src/components/AuthScreen.tsx`)
- **Screens**: Two-tab toggle (`Demo Login`, `New Customer`).
- **Pre-filled credentials**: Defaults to `customer@waterdemo.in` / `Demo@1234` (`AuthScreen.tsx:26-27`).
- **Quick-login role switcher**: One-click buttons for Customer (`Rahul Kumar`), Supplier Admin (`Ganga Pure Waters`), and Delivery Staff (`Ramesh Yadav`) using hardcoded `'Demo@1234'` (`AuthScreen.tsx:50-56,176-235`).
- **Registration**: Collects name, mobile, Bhagalpur locality (from **hardcoded array** `BHAGALPUR_LOCALITIES` at lines 11–22 instead of `db.serviceAreas`), address, optional landmark (defaults to `Near ${regLocality} Chowk`), email, password (defaults to `'Demo@1234'`). No email format validation beyond HTML `type="email"`, no phone regex, no password strength check, no consent/terms checkbox.
- **Misleading banner**: Displays `'Firebase Connected'` when `isFirebaseConfigured` is true (`AuthScreen.tsx:87`), even though auth and data never touch Firebase.

### 1.2 Customer App (`src/interfaces/CustomerApp.tsx`)
- **Navigation**: 5 bottom-nav tabs (`home`, `order`, `subscriptions`, `jars`, `payments`) stored in local `useState<CustomerTab>('home')` (`CustomerApp.tsx:44,49`).
- **Screens & Features**:
  - **Home**: Greeting (`Namaste, {customer.name}`), supplier header, `₹40 / can` card with "Order Water" CTA, summary tiles (`My Water Jars` count + deposit, `Pending Payment` total), active subscription summary, last 3 recent orders.
  - **Order**: Quantity stepper (1–20), delivery date picker (`min={todayDateIST()}` HTML-only), slot dropdown, optional instructions, live total (`qty * pricePerCan`), submit button (`Confirm Order`), and Order Tracking list (all customer orders with status & payment badges).
  - **Subs**: `+ New Plan` collapsible builder (cans 1–10, day-of-week pills Mon–Sun, start date, slot, live weekly formula calculation), list of existing subscriptions with `Pause`, `Resume`, `Edit` (cans + days only; **cannot edit slot**), `Cancel`, and `Upcoming Scheduled Deliveries` (first 6 non-cancelled rows).
  - **My Jars**: Summary grid (Currently Assigned, Jar Deposit, Full Jars Delivered, Empty Returned, Empty Jars Awaiting Collection), list of jars currently assigned (`WITH_CUSTOMER` or `EMPTY_AWAITING_COLLECTION`), read-only chronological history of `SUCCESS` transactions for this customer. **No UI exists for a customer to mark a jar empty or request empty-jar pickup.**
  - **Payments**: Total outstanding balance banner + list of `PaymentRecord` cards (billing period, due, paid, balance, method, date, status). **Does not show individual append-only `entries[]` history, and has no payment/UPI intent button.**
- **Profile / Address editing**: **Missing.** Customers cannot view or edit their own name, mobile, address, or landmark after registration.

### 1.3 Supplier / Admin Dashboard (`src/interfaces/SupplierAdminDashboard.tsx`)
- **Navigation**: 7 sidebar sections (`overview`, `orders`, `customers`, `subscriptions`, `payments`, `deliveries`, `jars`) + bottom `Demo Reset` and `Switch Role` buttons (`SupplierAdminDashboard.tsx:50-57,212-220,278-295`).
- **Screens & Features**:
  - **Overview**: 10 KPI cards + 3 CSS/HTML bar visualizations (`Weekly Order Volume` — **HARDCODED FAKE DATA** lines 359–368; `Subscription Distribution` — computed live; `Payment Collection Overview` — computed live).
  - **Orders**: Table of all orders with `Accept`, `Reject`, `Prepare`, `Assign Staff & Jars` actions. **Missing**: search, status filter, date filter, pagination, "View Details" modal, display of `instructions` (including staff-reported issues), display of `deliveredFullJarIds` / `collectedEmptyJarIds`, admin exception completion button (`allowAdminException`).
  - **Customers**: Searchable table (name/mobile/locality) + `View Profile` modal. **Gap**: Modal (lines 1362–1402) only shows Address, Landmark, Deposit Paid, and Recent Orders — missing **payments**, **jars**, and **subscription** promised in `PRODUCT_REQUIREMENTS.md:38`. Also missing: registration date, edit customer, add customer manually.
  - **Subscriptions**: Table with `Pause`, `Resume`, `Cancel`. **Missing**: Edit schedule button (PRD 3.2), view upcoming `scheduledDeliveries`, create subscription on behalf of customer.
  - **Payments**: Filter toggle (`All` / `Outstanding Only`), table with `Record Payment` modal (amount, method `Cash`/`UPI`, note). **Missing**: Ability to view individual append-only `entries[]` rows (only shows `{p.entries.length} transaction(s)` count at line 816), record a standalone/advance payment or deposit, edit/export/receipt.
  - **Deliveries**: Status filter (`All` / `Pending` / `Completed` / `Failed / Cancelled`) + orders grouped by 3 slots (`Morning`, `Afternoon`, `Evening`) with `Assign` button. **Gaps**: Mixes ALL dates together (no date selector); `"Failed / Cancelled"` only filters `status === 'Cancelled'` (there is no `Failed` status in `OrderStatus`); does not include `scheduledDeliveries` from subscriptions.
  - **Jar Inventory & QR**: 7-card status strip (omits `Reserved`, `Retired` counts), search by ID/token, status filter dropdown (omits `RESERVED_FOR_DELIVERY` option!), `Register New Jar` button, table with `QR & Lifecycle` modal showing `QrCodeDisplay` (PNG download + print popup), 6 admin transition buttons (**all 6 always enabled regardless of current state**), and chronological `jarTransactions` timeline.
- **Completely Missing Admin Sections**:
  - **Notifications / Staff Issue Inbox** (`db.notifications` is written by `reportDeliveryProblem` at `demoStore.ts:917` and **never rendered anywhere in the entire app**!).
  - **Staff Management CRUD** (add/edit/deactivate delivery staff, assign localities, view jars in each staff member's custody).
  - **Supplier / Settings Management** (edit unit price, deposit amount, FSSAI license, delivery slots, service areas).
  - **Subscription → Order Materialization** (`scheduledDeliveries` are generated on creation/resume but there is **no job, trigger, or button** to turn a `ScheduledDelivery` into an actionable `Order` for staff!).
  - **Bulk QR label printing** (one jar at a time only).
  - **CSV/Report export**.

### 1.4 Delivery Staff App (`src/interfaces/DeliveryStaffApp.tsx`)
- **Navigation**: 5 bottom-nav tabs (`today`, `orders`, `scanner`, `history`, `profile`) (`DeliveryStaffApp.tsx:32,585-591`).
- **Screens & Features**:
  - **Today**: 4 KPI cards (**inconsistency**: KPI cards count ALL `pendingOrders`/`completedOrders` across ALL dates, while the list below renders `todaysOrders` only — lines 53–66, 356–391).
  - **Assigned**: All orders assigned to logged-in staff across all dates.
  - **QR Scan**: Active order banner with `DELIVER FULL JAR` / `COLLECT EMPTY JAR` toggle, validation feedback banner, and `QrScannerPanel` (`src/components/QrScannerModal.tsx`). Includes hardcoded demo quick-pick chips (`Wrong Cust`, `Unknown`) — lines 121–157.
  - **History**: Delivered orders with `deliveredFullJarIds`. (Omits `collectedEmptyJarIds`.)
  - **Profile**: Staff metadata, `Jars Currently in Your Custody` list, last 6 `jarTransactions` by this staff member.
- **Workflow Gaps**:
  - Order cards **do not render `ord.instructions`**, so delivery notes like `"Ring bell twice, keep near gate"` are invisible to the rider (`DeliveryStaffApp.tsx:188-316`).
  - `Start Delivery` calls `updateOrderStatus(order.id, 'Out for Delivery')` without setting `deliveryStartedAt` (`DeliveryStaffApp.tsx:159-163`).
  - No `tel:` link on customer mobile number (`DeliveryStaffApp.tsx:219`) — staff can't tap to call.
  - No cash/UPI collection recording hook for riders (intentional per PRD privacy rule, though worth confirming in Bhagalpur field research whether riders report cash collected).
  - No offline indicator or queue.
  - Camera stops immediately after a single successful scan (`QrScannerModal.tsx:55-56`), forcing riders to tap `Start Camera Scan` again for every subsequent jar in a multi-jar order.

---

## 2. Technology Stack, Dependencies & Build Health

### 2.1 Framework & Tooling (`package.json`, `vite.config.ts`, `tsconfig*.json`)
- **Runtime**: React `^19.3.1`, React DOM `^19.3.1`
- **Build tool**: Vite `^6.1.1` (resolved `v6.4.6` in build log) with `@vitejs/plugin-react` `^4.3.4`
- **Styling**: Tailwind CSS `^4.0.9` via `@tailwindcss/vite` `^4.0.9` (CSS-first `@import "tailwindcss";` in `src/index.css`)
- **Language**: TypeScript `~5.7.2` with `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true` (`tsconfig.app.json:14-17`)
- **Icons**: `lucide-react` `^0.475.0`
- **QR**: `qrcode` `^1.5.4` (generation), `html5-qrcode` `^2.3.8` (camera decoding)
- **Unused / Dead Production Dependency**: `firebase` `^11.10.0` — installed and bundled into production JS (`firebase/firestore` and `@firebase/auth` appear in Vite transform log), **never executed**.
- **Testing**: `vitest` `^3.0.7` (resolved `v3.2.7`), `jsdom` `^26.0.0`, `@testing-library/react` `^16.2.0` (installed, **never imported**).
- **Missing Tooling**: No ESLint, no Prettier, no router, no form validation library (`zod`/`react-hook-form`), no Cloudflare `wrangler`, no PWA plugin, no CI/CD workflow (`.github/` absent).

### 2.2 Verification Results (Executed 2026-12-28)
```text
npx tsc --noEmit -p tsconfig.app.json   -> OK (0 errors)
npx tsc --noEmit -p tsconfig.node.json  -> OK (0 errors)
npm run build (tsc -b && vite build)    -> OK (built in 9.11s, 1694 modules)
  dist/index.html                         0.80 kB │ gzip:   0.46 kB
  dist/assets/index-BDsHM2d3.css         27.56 kB │ gzip:   5.95 kB
  dist/assets/index-Bs9TgemR.js       1,001.54 kB │ gzip: 278.66 kB  [WARNING: > 500 kB!]
npm test (vitest run)                   -> OK (1 file, 14/14 tests passed in 498ms)
git status -sb                          -> ## pilot-mvp (clean)
```

### 2.3 Performance Notes
- **Monolithic JS Bundle (1,001.54 kB minified / 278.66 kB gzip)**: Triggers Vite's >500 kB chunk warning. Two major causes:
  1. Unused `firebase/firestore` + `@firebase/auth` bundled statically via `src/lib/firebase.ts` import in `AuthScreen.tsx`.
  2. `html5-qrcode`, `qrcode`, and all 3 role portals eagerly loaded in a single chunk instead of route-level `React.lazy()` code splitting.
- **External Font Dependency**: `index.html:7-9` loads `Inter` and `JetBrains Mono` from `fonts.googleapis.com` — slows first paint or falls back on flaky Bhagalpur mobile networks / offline.
- **Re-render Scope**: `App.tsx:21-23` stores the entire `DemoDatabaseState` in top-level React state and passes `db` down; every single mutation (e.g., logging a failed scan) re-clones and re-serializes the **entire DB JSON** into `localStorage` and posts it over `BroadcastChannel` (`demoStore.ts:73-96`).
- **Missing Cleanup**: `setTimeout(() => setToast(null), 3500)` in both `CustomerApp.tsx:131` and `SupplierAdminDashboard.tsx:169` and `DeliveryStaffApp.tsx:110,114,162,171,177` never clears prior timers or cancels on unmount.

---

## 3. State Management, Data Layer & Error Handling

### 3.1 State Management
- **Singleton Event Store**: `src/services/demoStore.ts` (1,004 LOC) exports `demoStore`, holding `DemoDatabaseState` in memory, persisting JSON to `localStorage['organise_water_demo_db_v1']`, and broadcasting full state snapshots over `BroadcastChannel('organise_water_sync')`.
- **Session Persistence**: `src/App.tsx:9-42` persists `currentUserId` in `sessionStorage['organise_water_session_user_id']`.
- **No Optimistic/Server Sync State**: No loading flags, no error states for fetches, no conflict resolution (last `BroadcastChannel` message blindly overwrites `this.state`).

### 3.2 Pure Service Modules (Strongest Part of the Repo)
The business logic in `src/services/` is clean, readable, and reasonably well-tested — good reference material when porting to Cloudflare Pages Functions + D1:
- `src/services/jarLifecycle.ts` (268 LOC): Strict `ALLOWED_JAR_TRANSITIONS` state machine, `validateFullJarDelivery`, `validateEmptyJarCollection`, `findJarByCode`, `createJarTransaction`.
- `src/services/subscriptionEngine.ts` (78 LOC): `calculateWeeklyAmount`, `generateScheduledDeliveriesForSubscription` (deduped by `subscriptionId::scheduledDate`, skips non-Active), `getNextDeliveryDate`.
- `src/services/paymentEngine.ts` (48 LOC): `computePaymentStatus`, `appendPaymentEntry`.
- `src/utils/format.ts` (135 LOC): `formatINR`, `formatDateIST`, `formatDateTimeIST`, `todayDateIST`, `addDaysIST`, `getDayOfWeekIST`, badge class helpers.

### 3.3 Error Handling
- **No React Error Boundary** anywhere in `src/`. A runtime render exception crashes the whole page to white screen.
- **Silent Storage Failures**: `demoStore.ts:64-66,77-79` swallows all `localStorage` parse and quota errors silently (re-seeds on corrupt JSON without warning user).
- **Unhandled Throws in UI**: `demoStore.createOneTimeOrder`, `updateOrderStatus`, `createSubscription`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `updateSubscriptionSchedule`, and `recordPayment` `throw new Error(...)`, and UI callers (`CustomerApp.tsx`, `SupplierAdminDashboard.tsx`, `DeliveryStaffApp.tsx`) **do not wrap them in `try/catch`**.
- **No Camera Permission Recovery Guidance**: `QrScannerModal.tsx:62-69` displays raw `err.message` text if camera fails.

---

## 4. Security & Firestore Rules Review

### 4.1 Client-Side Demo Auth Vulnerabilities (Current Runtime)
1. **Plaintext passwords**: `UserAccount.password` stored as cleartext in `src/data/seedData.ts` (`'Demo@1234'`) and `localStorage`.
2. **Client-side role impersonation**: Changing `sessionStorage.setItem('organise_water_session_user_id', 'USR-ADMIN-001')` in DevTools grants instant full Supplier Admin access (`src/App.tsx:13-28`).
3. **No RBAC enforcement in `demoStore` mutations**: `updateOrderStatus`, `assignStaffAndJarsToOrder`, `recordPayment`, `registerNewJar`, `transitionJarByAdmin`, `resetDemoData` do **not** accept or verify the caller's role (`canViewCustomer` / `canAccessAdminFinancials` are only tested in `acceptance.test.ts`, never enforced inside mutation methods or UI guards beyond conditional rendering).
4. **HTML Injection / XSS vector in QR Print**: `src/components/QrCodeDisplay.tsx:55-80` interpolates `supplierName`, `jarId`, `qrToken`, and `dataUrl` directly into `printWin.document.write(...)` without HTML escaping. Low risk with hardcoded data, real risk with user-entered supplier names.
5. **Predictable QR tokens**: `(num * 7919 + 104729) % 0xffff` (`seedData.ts:75`, `demoStore.ts:620`) is reversible and leaks sequential numbering — anyone can guess/forge valid jar tokens.
6. **Hardcoded Demo Credentials in UI**: `AuthScreen.tsx:174-235` exposes Admin/Staff emails & password in production bundle.

### 4.2 `firestore.rules` Review (Even Though Target Drops Firestore)
Audited all 101 lines of `firestore.rules`. Multiple **critical** vulnerabilities exist if these rules were ever deployed as-is:

| Line(s) | Severity | Vulnerability |
|---|---|---|
| `firestore.rules:26` | **CRITICAL** | `/users/{uid}` `allow create` enforces `role == 'CUSTOMER'` but **does NOT restrict `supplierId` or `customerId`**. An attacker can register and set `customerId: "CUST-001"`, passing `isOwnCustomer("CUST-001")` and hijacking another customer's orders, jars, payments, and subscriptions! |
| `firestore.rules:25` | **HIGH** | `hasRole('SUPPLIER_ADMIN')` on `/users/{uid}` read lacks `sameSupplier(...)` check — any supplier admin can read user docs of **all other suppliers** (cross-tenant leak). |
| `firestore.rules:40-42` | **CRITICAL** | `/customers/{customerId}` allows **any** signed-in user to `create`, and allows customers to `update` ANY field on their doc (including `depositPaid`, `supplierId`, `status`, `userId`). |
| `firestore.rules:56-59` | **CRITICAL** | `/orders/{orderId}` lets customers set arbitrary `unitPrice`, `totalAmount`, `paymentStatus: 'Paid'`, `status: 'Delivered'`. Lets `DELIVERY_STAFF` update **any** field (including `totalAmount`, `paymentStatus`, `quantity`). |
| `firestore.rules:63-66` | **HIGH** | `/subscriptions/{subId}` grants `allow read, write` to customers (including `delete`, price tampering via `unitPrice`/`weeklyAmount`, and changing `supplierId`). |
| `firestore.rules:88` | **MEDIUM** | Comment admits `"Only Cloud Functions / Admin should mutate jar status in production"`, yet no Cloud Functions exist. |
| `firestore.rules:96-97` | **HIGH** | Delivery staff can forge arbitrary `jarTransactions` documents (no validation against actual `jars` state or `order` assignment). |

*(Note: Under the target Cloudflare D1 + Pages Functions + Firebase Auth architecture, `firestore.rules` and `firestore.indexes.json` will be retired completely because Firestore is not used.)*

---

## 5. Responsive Behaviour Review

- **CustomerApp (`max-w-md` centered)**: Mobile-first, clean bottom nav. On desktop, renders as a phone-width strip in the middle of a `bg-slate-100` background. Fixed bottom nav uses `left-1/2 max-w-md -translate-x-1/2`.
- **DeliveryStaffApp (`max-w-md` centered)**: Same mobile column shell with dark header (`bg-slate-900`) and 44px+ action buttons (`py-3`) for thumb friendliness. Bottom nav stays pinned.
- **SupplierAdminDashboard**: Desktop-first sidebar (`w-64`, `lg:static`), collapses off-canvas on `< 1024px` with hamburger menu button. Tables wrap in `overflow-x-auto`. Modals use `p-4 max-h-[90vh] overflow-y-auto`. Header demo badge hidden on `< sm`.
- **Accessibility Gaps**:
  - Several icon-only buttons lack `aria-label` (e.g., hamburger menu `SupplierAdminDashboard.tsx:303`, modal close `X` buttons lines 1134, 1207, 1267, 1373, Customer qty `Minus`/`Plus` buttons `CustomerApp.tsx:380-394`, `QrScannerModal` has `aria-label="Close scanner"` properly).
  - Form `<label>` elements lack `htmlFor` / matching input `id` across all forms.
  - No focus trap or `Escape` key close on any modal.
  - Color-only cues in a few status/balance contexts, small `text-[10px]` / `text-[11px]` badges on mobile.

---

## 6. Concrete Logic Bugs & Data Inconsistencies Discovered

1. **ID Collision Risk**: `demoStore.ts:214` (`1001 + orders.length`), `:252` (`2001 + payments.length`), `:418` (`subscriptions.length + 1`) — fragile if records are ever removed/filtered.
2. **Overpayment Silent Cap**: `paymentEngine.ts:34-35` caps `amountPaid` at `amountDue` while appending the **full** `amount` to `entries[]` (line 27). Sum of `entries[].amount` can exceed `amountPaid`.
3. **Unregistered QR Failures Not Logged**: `demoStore.ts:681,776` skips logging `VALIDATION_FAILED` when `!jar`, contradicting `QR_TRACKING_WORKFLOW.md:26`.
4. **Admin vs Customer Jar Count Mismatch**: `SupplierAdminDashboard.tsx:623-625` counts only `status === 'WITH_CUSTOMER'`; `CustomerApp.tsx:98-105` counts `WITH_CUSTOMER` **+** `EMPTY_AWAITING_COLLECTION`. Different totals for customers `CUST-006..008`.
5. **Seeded `ORD-1005` Over-Reserved**: `seedData.ts:437-439` reserves **3** jars (`JAR-000021..23`) for `ORD-1005` whose quantity is **2** (`seedData.ts:277`).
6. **17 of 20 Seeded Customers Cannot Log In**: `seedData.ts:242` creates `UserAccount` records only for `customers.slice(0, 3)`.
7. **Admin Jar Transition Transaction Type Mislabelled**: `demoStore.ts:943` logs `AVAILABLE_AT_PLANT` transition as `'RETURNED_TO_PLANT'` instead of a distinct inspection-passed/available event.
8. **Assign Modal Ignores Order Quantity Cap**: `SupplierAdminDashboard.tsx:1162-1182` lets admin check unlimited jars (e.g., 5 jars for a 1-can order) and shows no `"X / Y required"` indicator.
9. **Assigning Staff Skips `'Preparing'` & Auto-Marks `'Out for Delivery'`**: `demoStore.ts:387-389` unconditionally promotes `Pending`/`Accepted`/`Preparing` directly to `Out for Delivery` even if 0 jars were assigned!
10. **No Input Validation on Customer Edit Subscription Cans**: `CustomerApp.tsx:650-657` uses an `<input type="number">` outside a `<form>`, so clicking `Save` can persist `0`, negative numbers, or `NaN`.
11. **No Server/JS Date Validation on Order Creation**: `demoStore.ts:201-207` does not reject past dates or `quantity <= 0` or `quantity > 20`.
12. **Dead `completeDelivery` Admin Exception Path**: `demoStore.ts:849` supports `allowAdminException = false`, never exposed anywhere in UI.
13. **Orphaned Notifications**: `demoStore.ts:904-918` writes delivery issues to `db.notifications`, never read or rendered in any component.
14. **Hardcoded Locality List Duplication**: `AuthScreen.tsx:11-22` hardcodes 10 localities instead of reading `db.serviceAreas`.
15. **Double-clicking Submit / Rapid Actions**: No disabled/in-flight state on order creation, payment recording, or scan buttons; rapid double-click creates duplicate orders/payments.
16. **Minor Seed Typo / Inconsistency**: `seedData.ts:200` maps `CUST-018..020` cleanly, `seedData.ts:418` comment says `JAR-000013` assigned to `ORD-1001` whereas code assigns `JAR-000013` to `ORD-1002` (line 421).

---

## 7. Summary of Existing Documentation Files

| File | Lines | Purpose | Status / Accuracy |
|---|---|---|---|
| `README.md` | 29 | Quick start & doc index | Accurate for local dev; links to outdated `DATABASE_ARCHITECTURE.md` & `QA_REPORT.md`. |
| `MARKET_RESEARCH.md` | 65 | Bisleri@Doorstep, Difwa, VOLIMY, FSSAI/IS 14543 notes | Surface-level baseline; to be verified/expanded by Agent 03 (`05_*`–`07_*`). |
| `PRODUCT_REQUIREMENTS.md` | 65 | Role-based PRD for Demo MVP | Several features listed (Customer profile drawer tabs, Edit subscription by admin, notifications, QR failure logs, failed deliveries) are incomplete or missing. |
| `MVP_IMPLEMENTATION_PLAN.md` | 37 | Phase plan | **Outdated/Inaccurate**: claims `FirestoreAdapter` and `functions/src/index.ts` exist when neither does. |
| `DATABASE_ARCHITECTURE.md` | 36 | 18-collection Firestore schema | **Superseded** by target Cloudflare D1 relational SQL schema; omits that `inventory` is not implemented. |
| `FIREBASE_SETUP.md` | 22 | Firebase setup guide | **Misleading**: implies `.env.local` enables live Firestore backend. |
| `QR_TRACKING_WORKFLOW.md` | 26 | Jar state machine & verification rules | Matches `jarLifecycle.ts` well, except token opacity claim & unregistered scan logging gap. |
| `DEMO_ACCOUNTS.md` | 25 | Seeded credentials & counts | Accurate (note: only 3 of 20 customers actually have user logins, matching the doc's 3 listed + 2 extra staff). |
| `QA_REPORT.md` | 23 | Automated QA report | **Outdated**: says 10/10 tests (actually 14/14). Correctly discloses unverified Firebase/webcam/browser rendering. |
