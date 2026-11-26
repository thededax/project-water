# QA Report: Organise Water (Demo MVP)

## 1. Automated Verification Summary
- **TypeScript & Production Build**: `npm run build` (`tsc -b && vite build`) — **PASSED** (0 TypeScript errors, 1694 modules transformed, `dist/` generated).
- **Acceptance Test Suite**: `npm test` (`vitest run`) — **PASSED (10 / 10)** in `src/tests/acceptance.test.ts`.

| Test | Scenario | Result |
|---|---|---|
| TEST 1 | Customer Order → Supplier Accepts → Staff Assignment | PASS |
| TEST 2 | Full Jar Delivery (2 unique QR scans → `WITH_CUSTOMER`) | PASS |
| TEST 3 | Empty Jar Collection (staff custody → plant check-in → `AVAILABLE_AT_PLANT`) | PASS |
| TEST 4 | Wrong Customer Jar Rejection (`WRONG_CUSTOMER`, status unchanged) | PASS |
| TEST 5 | Duplicate QR Scan Prevention (`ALREADY_SCANNED`) | PASS |
| TEST 6 | Weekly Subscription (MWF ₹240/wk calculation, upcoming deliveries, pause stops generation) | PASS |
| TEST 7 | Partial Payment & Append-Only Ledger | PASS |
| TEST 8 | Inventory Counts Match Actual Jar Records (50 jars) | PASS |
| TEST 9 | Role-Based Access Control (Customer, Staff, Admin isolation) | PASS |
| TEST 10 | Demo Reset Restores Original Seeded State | PASS |

## 2. Known Limitations & Unverified Aspects
- **Live Firebase / Emulator**: `firestore.rules`, `firestore.indexes.json`, and `src/lib/firebase.ts` are implemented, but were not executed against a live Firebase project or Firebase Emulator (`firebase-tools` CLI is not installed in this environment). The app runs on the **Local Demo Adapter** (`localStorage` + `BroadcastChannel`).
- **Physical Webcam QR Scanning**: `html5-qrcode` camera scanning is integrated in `QrScannerPanel` with on-demand permission and manual Jar ID fallback, but live physical webcam/Android camera hardware was not tested in this headless environment.
- **Browser Visual Rendering**: React UI components were verified via TypeScript compilation and Vite bundling; interactive DOM rendering in a live browser was not automated with Playwright/Puppeteer.
