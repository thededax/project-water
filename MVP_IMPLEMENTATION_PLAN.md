# MVP Implementation Plan: Organise Water

## Phase 1 & 2: Environment & Research (Completed)
- Verified Node.js v24.22.1 & npm 11.19.1.
- Researched Indian 20L water platforms (Bisleri@Doorstep, Difwa, VOLIMY) & FSSAI / BIS IS 14543 standards → `MARKET_RESEARCH.md`.
- Defined functional & role-based requirements → `PRODUCT_REQUIREMENTS.md`.

## Phase 3: Architecture & Design System
- **Stack**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide Icons + `qrcode` + `html5-qrcode` + Firebase SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`).
- **Dual Backend Adapter**:
  - `FirestoreAdapter`: Connects to real Firebase Auth + Cloud Firestore when `VITE_FIREBASE_API_KEY` and project config are provided.
  - `LocalDemoAdapter`: Fully functional in-browser persistence (`localStorage` + `BroadcastChannel` for real-time cross-tab sync) when Firebase config is absent, clearly badged as `DEMO ENVIRONMENT • LOCAL DEMO ADAPTER`.
- **Design System**:
  - Crisp, utilitarian Indian consumer & operations aesthetic: Slate/Zinc neutrals, Deep Aqua (`#0369A1` / `#0EA5E9`) primary, Emerald (`#059669`) for verified/delivered, Amber (`#D97706`) for pending/inspection, Rose (`#E11D48`) for mismatch/damaged/overdue.
  - `Asia/Kolkata` (IST) date/time formatting and `₹` INR currency formatting (`en-IN`).

## Phase 4: Data Layer, Security Rules & Seed Data
- Implement TypeScript domain models (`src/types/domain.ts`) covering all 18 Firestore collections.
- Implement strict Jar State Machine & QR validation engine (`src/services/jarLifecycle.ts`).
- Implement Subscription scheduler (`src/services/subscriptionEngine.ts`) with duplicate-delivery prevention.
- Implement Payment ledger (`src/services/paymentEngine.ts`) with append-only partial payments.
- Implement Bhagalpur Demo Seed (`src/data/seedData.ts`):
  - 1 supplier (*Ganga Pure Waters — Bhagalpur*), 20 customers across Bhagalpur localities, 3 delivery staff, 50 jars (`JAR-000001`..`JAR-000050`), 15 one-time orders, 10 active subscriptions, 5 paused subscriptions, realistic payments, scheduled deliveries, and jar transaction histories.
- Author `firestore.rules`, `firestore.indexes.json`, and `functions/src/index.ts`.

## Phase 5 & 6: Three Interfaces + Smart QR System
- **Interface A — Customer App** (Mobile-first max-w-md shell on mobile/desktop preview):
  - Home, Order Water, Subscriptions (Weekly builder + Pause/Resume/Edit/Cancel), Order Tracking, My Water Jars, Payment History.
- **Interface B — Supplier / Admin Dashboard** (Desktop-first responsive sidebar layout):
  - Overview (KPIs + SVG charts), Orders, Customers (with profile drawer), Subscriptions, Payments (record full/partial payment), Deliveries (grouped by slot + staff assignment), Jar Inventory & QR Labels (register, view/download/print QR, plant check-in/inspection, damage/missing/retire, timeline), Demo Reset.
- **Interface C — Delivery Staff App** (Mobile-first one-handed bottom-nav UI):
  - Today's Deliveries, Assigned Orders, QR Scanner (`html5-qrcode` camera + manual Jar ID fallback, Deliver Full Jar, Collect Empty Jar, Wrong Customer / Duplicate / Unregistered / Damaged rejection), Delivery History, Profile.

## Phase 7 & 8: Integration & Automated Acceptance Testing
- Write Vitest test suite (`src/tests/acceptance.test.ts`) covering all 10 Acceptance Tests + edge cases (state transitions, wrong customer, duplicate scan, subscription pause/resume, partial payments, access control, demo reset).
- Run `npm run build` and `npm test` and verify UI in browser.
- Document `FIREBASE_SETUP.md`, `QR_TRACKING_WORKFLOW.md`, `DEMO_ACCOUNTS.md`, `QA_REPORT.md`, and `README.md`.
