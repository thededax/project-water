# 03 — Feature Completion Matrix: Organise Water

> **Date**: 2026-12-28 | **Branch / Commit**: `pilot-mvp` @ `e4bb34e`
> **Honesty Rule**: A button or UI screen backed only by `localStorage`, hardcoded arrays, or unvalidated state is **NOT** classified as "Fully implemented and verified". Every classification cites exact file paths and line numbers.

## Classification Key

- **Fully implemented and verified** — Real end-to-end persistence, validation, RBAC, and verified runtime. *(Note: **0** features reach this bar for production because there is NO backend/database/real auth yet!)*
- **Implemented but not verified** — Complete client-side demo logic & tests pass, or library wired, but unverified on real hardware/browser/backend.
- **Partially implemented** — Core UI or pure logic exists, but missing key sub-flows, server persistence, validation, or doc-promised details.
- **Visual prototype only** — Renders UI or hardcoded/fake numbers with no real underlying data or action.
- **Not implemented** — Absent from codebase.
- **Broken** — Contains a concrete bug, mismatch, or actively misleading behavior.
- **Unnecessary for pilot** — Out of scope / demo-only helper to keep out of pilot launch.
- **Requires redesign** — Works in demo form but structurally unsuitable for pilot (security, UX, or D1/Firebase Auth target).

---

## Summary Counts

| Classification | Count | Takeaway |
|---|---:|---|
| Fully implemented and verified | 0 | Zero real backend persistence/auth exists yet |
| Implemented but not verified | 6 | Pure engines (state machine, IST/INR, QR PNG) + unit-tested demo logic |
| Partially implemented | 23 | Most Customer, Admin, Staff workflows work in `localStorage` with real UI gaps |
| Visual prototype only | 3 | Hardcoded chart, static "Firebase Connected" label, demo quick-pick chips |
| Not implemented | 21 | Backend API, D1, real Auth, Router, Landing, Notifications UI, Staff CRUD, etc. |
| Broken | 7 | Misleading Firebase banner, KPI date bug, jar count mismatch, over-reserved seed, overpayment cap, missing edit validation, unlogged unknown QR |
| Unnecessary for pilot | 4 | Demo Reset, quick role-switch buttons, quick-pick QR test chips, Firestore rules/indexes |
| Requires redesign | 6 | Auth/session model, `demoStore` → API/D1, predictable QR tokens, `AuthScreen`, tab routing, monolithic UI files |

---

## A. Platform, Auth & Security

| Feature | Classification | Evidence (File & Lines) | Notes |
|---|---|---|---|
| Firebase Auth (Email/Password + Google) | **Not implemented** | `src/lib/firebase.ts:18-26` (unused `auth` export) | SDK installed & initialized, never called anywhere in `src/` |
| Login UI & Demo Authentication | **Requires redesign** | `src/components/AuthScreen.tsx:24-56`, `src/services/demoStore.ts:112-119` | Plaintext password comparison against in-memory array |
| "Firebase Connected" status banner | **Broken** | `src/components/AuthScreen.tsx:86-87` | Shows `"Firebase Connected"` if env vars exist while STILL using `localStorage` |
| Customer self-registration | **Partially implemented** | `src/components/AuthScreen.tsx:58-79`, `src/services/demoStore.ts:121-177` | Creates `localStorage` user+customer with plaintext password; no phone/email/password validation |
| Session persistence & role routing | **Requires redesign** | `src/App.tsx:9-56` | Stores raw user ID in `sessionStorage`; trivially spoofable in DevTools |
| One-click Demo Role Switch buttons | **Unnecessary for pilot** | `src/components/AuthScreen.tsx:172-236` | Must be removed or strictly gated behind dev mode before pilot |
| Role-Based Access Control (RBAC) | **Partially implemented** | `src/services/demoStore.ts:179-197`, `src/App.tsx:48-55` | Helper functions exist & pass unit test, **never enforced** inside mutation methods or backend |
| Backend API (Cloudflare Pages Functions) | **Not implemented** | Repo root (no `functions/` dir) | Zero server endpoints exist |
| Database (Cloudflare D1) | **Not implemented** | Repo root (no `wrangler.*`, no SQL migrations) | Entire DB is a single JSON string in `localStorage` |
| Firestore Rules & Indexes | **Unnecessary for pilot** | `firestore.rules:1-101`, `firestore.indexes.json:1-37` | Target stack drops Firestore; rules also contain 5+ critical security flaws |
| URL Routing (`react-router`) | **Not implemented** | `package.json:13-20`, `src/App.tsx:44-55` | Zero URL routing; browser back button breaks navigation |
| React Error Boundary | **Not implemented** | `src/main.tsx`, `src/App.tsx` | Any render throw whitescreens the app |
| Public Marketing / Landing Page | **Not implemented** | `src/App.tsx:44-46` | Unauthenticated users land straight on Demo Login card |
| Platform Super Admin Portal | **Not implemented** | `src/types/domain.ts:1` | Only 3 roles exist; no supplier onboarding/approval portal |
| Offline detection / retry queue | **Not implemented** | `src/services/demoStore.ts` | Only works offline because data is local; no network layer |
| `DemoStore` (`localStorage` + `BroadcastChannel`) | **Requires redesign** | `src/services/demoStore.ts:31-108` | Good prototype UX for multi-tab demo; must be replaced by typed HTTP API client |
| Demo Reset button & action | **Unnecessary for pilot** | `src/interfaces/SupplierAdminDashboard.tsx:172-183,279-286` | Demo-only helper; uses native `window.confirm` |

---

## B. Customer App (`src/interfaces/CustomerApp.tsx`)

| Feature | Classification | Evidence (File & Lines) | Notes |
|---|---|---|---|
| Home dashboard (greeting, price, summary cards) | **Partially implemented** | `CustomerApp.tsx:215-363` | Clean UI backed by `localStorage`; no repeat-last-order quick button |
| One-time order placement | **Partially implemented** | `CustomerApp.tsx:134-146,368-454`, `demoStore.ts:201-276` | Works in `localStorage` + creates pending `PaymentRecord`; **no JS/server validation** of qty/past date, no double-submit guard, no empty-jar return count input |
| Order ID generation | **Requires redesign** | `demoStore.ts:214-215` | `1001 + orders.length` collides if rows are ever deleted |
| Order tracking list | **Partially implemented** | `CustomerApp.tsx:457-491` | Shows status & payment badges; no step timeline, no assigned staff name/contact, no delivered/collected jar IDs |
| Customer order cancellation | **Not implemented** | `CustomerApp.tsx:457-491` | Customers cannot cancel a `Pending` order |
| Weekly subscription builder (live ₹ calc) | **Partially implemented** | `CustomerApp.tsx:148-160,509-607`, `subscriptionEngine.ts:4-10` | Calc works (`cans × days × ₹40`); persists in `localStorage` only; no billing cycle choice |
| Subscription Pause / Resume / Cancel | **Partially implemented** | `CustomerApp.tsx:701-752`, `demoStore.ts:453-536` | Works in `localStorage` & cancels future `Scheduled` rows; no confirmation dialog on Cancel |
| Subscription Edit (cans / days / slot) | **Broken** | `CustomerApp.tsx:646-699` | Missing `slotId` editor; `editCans` `<input type="number">` is outside `<form>` — allows saving `0`, negative, or `NaN` |
| Upcoming scheduled deliveries list | **Partially implemented** | `CustomerApp.tsx:758-783` | Lists next 6 records; never materialized into actual orders |
| My Water Jars summary & custody list | **Partially implemented** | `CustomerApp.tsx:788-859` | Shows assigned jars, deposit, counts; **no "Request Empty Pickup" / mark empty button** |
| Customer jar history (read-only) | **Partially implemented** | `CustomerApp.tsx:861-885` | Filters `SUCCESS` transactions for customer in `localStorage` |
| Payment history list | **Partially implemented** | `CustomerApp.tsx:889-936` | Shows summary records; **cannot expand append-only `entries[]`**, no UPI payment link/intent, no receipt download |
| Customer profile / address edit | **Not implemented** | `CustomerApp.tsx:44` | No Profile tab at all |
| Customer notifications view | **Not implemented** | `demoStore.ts:904-918`, `CustomerApp.tsx` | `db.notifications` never rendered |

---

## C. Supplier / Admin Dashboard (`src/interfaces/SupplierAdminDashboard.tsx`)

| Feature | Classification | Evidence (File & Lines) | Notes |
|---|---|---|---|
| Overview KPI cards (10 cards) | **Partially implemented** | `SupplierAdminDashboard.tsx:123-165,331-352` | Computed from `localStorage`; 1 card has wrong timeframe (see next row) |
| KPI: "Cans Delivered (Wk)" | **Broken** | `SupplierAdminDashboard.tsx:133-135` | Sums **ALL** delivered orders of **ALL time** instead of current week |
| Chart: Weekly Order Volume | **Visual prototype only** | `SupplierAdminDashboard.tsx:356-379` | **Hardcoded literal array** (`Mon:14, Tue:10, Wed:18, Thu:12, Fri:20, Sat:16, Sun:8`) |
| Chart: Subscription Distribution | **Partially implemented** | `SupplierAdminDashboard.tsx:381-416` | Live percentage bars from `localStorage` |
| Chart: Payment Collection Overview | **Partially implemented** | `SupplierAdminDashboard.tsx:418-449` | Live bar from `localStorage` |
| Order Management table (Accept/Reject/Prepare) | **Partially implemented** | `SupplierAdminDashboard.tsx:455-574` | Missing search, filters, pagination, Order Details modal, `instructions` display, reject confirmation |
| Assign Staff & Jars modal | **Partially implemented** | `SupplierAdminDashboard.tsx:185-201,1126-1193` | Atomic in `localStorage`, **but** allows picking unlimited jars (> `order.quantity`), auto-skips straight to `'Out for Delivery'` even with 0 jars, no unassign |
| Admin Exception Order Completion | **Not implemented** (dead fn) | `demoStore.ts:849` | `allowAdminException = true` exists in `demoStore`, **never called in UI** |
| Customer Management table + search | **Partially implemented** | `SupplierAdminDashboard.tsx:577-657` | Search works; missing registration date, add/edit customer, deactivate |
| Customer "Jars With Cust" count column | **Broken** | `SupplierAdminDashboard.tsx:623-625` | Counts only `WITH_CUSTOMER` (excludes `EMPTY_AWAITING_COLLECTION`), disagreeing with CustomerApp (`CustomerApp.tsx:98-105`) |
| Customer Profile modal | **Partially implemented** | `SupplierAdminDashboard.tsx:1362-1402` | Only shows address/landmark/deposit/orders — missing **payments, jars, subscription** promised in PRD 3.2 |
| Subscription Management (Pause/Resume/Cancel) | **Partially implemented** | `SupplierAdminDashboard.tsx:660-755` | Missing **Edit schedule**, view upcoming deliveries, create sub for customer |
| Subscription → Order generation job/button | **Not implemented** | `src/services/subscriptionEngine.ts` | `scheduledDeliveries` are never converted into real `orders` |
| Payment ledger table & filter | **Partially implemented** | `SupplierAdminDashboard.tsx:758-856` | Filter works; **cannot inspect individual `entries[]` rows**; no create standalone invoice/deposit; no export |
| Record Full / Partial Payment | **Partially implemented** | `SupplierAdminDashboard.tsx:203-210,1196-1258` | Works in `localStorage`; UI sets HTML `max={outstandingAmount}` |
| `appendPaymentEntry` overpayment handling | **Broken** | `src/services/paymentEngine.ts:24-47` | Silently caps `amountPaid` at `amountDue` while appending full uncapped `amount` to `entries[]` |
| Deliveries view (grouped by slot) | **Partially implemented** | `SupplierAdminDashboard.tsx:859-988` | Mixes **all dates** together; no date picker; `"Failed / Cancelled"` only filters `Cancelled` (no `Failed` status or reason UI) |
| Jar inventory status strip (7 cards) | **Partially implemented** | `SupplierAdminDashboard.tsx:994-1009` | Omits `RESERVED_FOR_DELIVERY` and `RETIRED` counts & filter option |
| Register New Jar | **Partially implemented** | `SupplierAdminDashboard.tsx:1039-1050`, `demoStore.ts:612-654` | Works in `localStorage`; uses predictable token formula |
| QR Label view, PNG download, Print popup | **Implemented but not verified** | `src/components/QrCodeDisplay.tsx:1-128` | Uses `qrcode` library; **minor XSS risk** in unescaped `printWin.document.write` (lines 55–80); no bulk sheet print |
| Jar plant check-in / admin status transitions | **Partially implemented** | `SupplierAdminDashboard.tsx:1282-1323`, `demoStore.ts:923-993` | Shows all 6 buttons regardless of valid transitions; no confirmation on Damaged/Missing/Retire; logs `AVAILABLE_AT_PLANT` as `'RETURNED_TO_PLANT'` (`demoStore.ts:943`) |
| Jar lifecycle chronological timeline | **Partially implemented** | `SupplierAdminDashboard.tsx:1326-1356` | Renders `jarTransactions` for selected jar |
| Notifications / Staff Issue Inbox | **Not implemented** | `demoStore.ts:904-918` | `notifications[]` written, **never rendered** anywhere |
| Staff Management CRUD | **Not implemented** | `SupplierAdminDashboard.tsx` | Staff list is static seed data; no add/edit/area/custody page |
| Supplier Profile / Settings / Pricing / Areas | **Not implemented** | `SupplierAdminDashboard.tsx` | Cannot edit ₹40 price, ₹150 deposit, slots, or service areas |
| Reports / CSV export | **Not implemented** | `SupplierAdminDashboard.tsx` | No exports anywhere |

---

## D. Delivery Staff App & Smart QR Tracking

| Feature | Classification | Evidence (File & Lines) | Notes |
|---|---|---|---|
| Today's Deliveries screen & KPIs | **Partially implemented** | `DeliveryStaffApp.tsx:52-66,354-393` | KPI cards sum **all dates** while list shows `todaysOrders` only |
| Assigned Orders list | **Partially implemented** | `DeliveryStaffApp.tsx:396-403` | Does **not** display `ord.instructions` (gate notes/issues) or clickable `tel:` link (`DeliveryStaffApp.tsx:219`) |
| Start Delivery button | **Partially implemented** | `DeliveryStaffApp.tsx:159-163,240-248` | Updates status to `Out for Delivery` but does not populate `deliveryStartedAt` |
| Camera QR Scanner (`html5-qrcode`) | **Implemented but not verified** | `src/components/QrScannerModal.tsx:45-70` | Wired with on-demand permission; untested on real Android hardware; stops camera after 1 scan (friction for multi-jar orders) |
| Manual Jar ID / QR Token Entry Fallback | **Implemented but not verified** | `src/components/QrScannerModal.tsx:72-77,146-166` | Works against `localStorage` |
| Quick Demo Jar Tap chips | **Unnecessary for pilot** | `src/components/QrScannerModal.tsx:168-186`, `DeliveryStaffApp.tsx:121-157` | Testing helper showing `(Wrong Cust)` / `(Unknown)` buttons; must remove for pilot |
| Full Jar Delivery validation engine | **Implemented but not verified** | `src/services/jarLifecycle.ts:43-139` | Strict checks (order status, qty met, supplier, damaged, duplicate, customer, assignment); unit tested only |
| Empty Jar Collection validation engine | **Implemented but not verified** | `src/services/jarLifecycle.ts:141-233` | Enforces staff custody (not plant available); unit tested only |
| Unregistered QR failed-scan logging | **Broken** | `src/services/demoStore.ts:681,776` | Skips `VALIDATION_FAILED` transaction insert when `!jar`, contradicting `QR_TRACKING_WORKFLOW.md:26` |
| Opaque / non-forgeable QR token generation | **Requires redesign** | `src/data/seedData.ts:74-77`, `src/services/demoStore.ts:620-621` | Deterministic math formula exposing sequential `jarId` |
| Complete Delivery gate (all full jars scanned) | **Partially implemented** | `DeliveryStaffApp.tsx:105-115`, `demoStore.ts:846-878` | Enforced in `demoStore`; needs server-side enforcement in D1 |
| Report Problem action | **Partially implemented** | `DeliveryStaffApp.tsx:165-178,271-311`, `demoStore.ts:880-921` | Appends to `order.instructions` & adds `notification`, **neither of which Admin UI renders!** |
| Delivery History tab | **Partially implemented** | `DeliveryStaffApp.tsx:501-528` | Shows delivered orders & full jars; omits collected empty jars |
| Staff Profile & Jars in Custody | **Partially implemented** | `DeliveryStaffApp.tsx:531-580` | Shows profile, assigned jars, last 6 scans |
| Hindi / Hinglish UI localization | **Not implemented** | All UI files | English-only; relevant for Bhagalpur riders/households |

---

## E. Seed Data, Utilities & Quality Infrastructure

| Feature | Classification | Evidence (File & Lines) | Notes |
|---|---|---|---|
| IST (`Asia/Kolkata`) & INR (`en-IN`) formatting | **Implemented but not verified** | `src/utils/format.ts:3-72` | Clean `Intl` helpers; `addDaysIST` regression tested |
| Bhagalpur seed dataset (`ORD-1005` jar count) | **Broken** | `src/data/seedData.ts:277,437-439` | Reserves **3** jars (`JAR-000021..23`) for a **2**-can order; only 3 of 20 customers have `UserAccount` logins (`seedData.ts:242`) |
| Monolithic UI files & bundle size | **Requires redesign** | `SupplierAdminDashboard.tsx` (1,405 LOC), `CustomerApp.tsx` (968 LOC), `dist/assets/*.js` (1,001 kB) | Extract feature modules, lazy-load portals & `html5-qrcode`, remove unused `firebase/firestore` |
| Automated unit/service tests (Vitest) | **Partially implemented** | `src/tests/acceptance.test.ts` (14/14 pass) | Strong service-level coverage, **0** component/API/E2E tests |
| CI/CD, Deployment Config, Linter | **Not implemented** | Repo root | No ESLint, no Prettier, no `wrangler.*`, no GitHub Actions |
