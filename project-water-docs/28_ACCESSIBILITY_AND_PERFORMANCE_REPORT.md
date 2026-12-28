# 28 — Accessibility & Performance Report (Phase 8A)

- **Workspace:** `/home/thededax/Documents/project water` (branch: `pilot-mvp`)
- **Auditor:** Agent 11 (`@qa-auditor`)
- **Scope:** WCAG 2.2 AA code-level & mathematical contrast audit, keyboard/focus/ARIA checks, touch targets, reduced-motion handling, production bundle chunk analysis, font/image overhead, and offline resilience.

---

## 1. Accessibility Audit (WCAG 2.2 AA)

### 1.1 Automated Color Contrast Verification (`src/index.css`)
Calculated using WCAG 2.1/2.2 relative luminance formula:

| Token Pair | Foreground | Background | Ratio | WCAG 2.2 AA Result |
| --- | --- | --- | --- | --- |
| Ink on Porcelain | `#111C22` | `#F4F6F7` | **15.97:1** | **PASS (AAA)** |
| Ink on Surface | `#111C22` | `#FFFFFF` | **17.31:1** | **PASS (AAA)** |
| Ink-Muted on Porcelain | `#4A5B65` | `#F4F6F7` | **6.51:1** | **PASS (AA)** |
| Ink-Muted on Surface | `#4A5B65` | `#FFFFFF` | **7.06:1** | **PASS (AAA)** |
| White on Petrol | `#FFFFFF` | `#0C4A5B` | **9.78:1** | **PASS (AAA)** |
| White on Petrol-Dark | `#FFFFFF` | `#083542` | **13.14:1** | **PASS (AAA)** |
| White on Slate-Deep | `#FFFFFF` | `#1E3540` | **12.82:1** | **PASS (AAA)** |
| Petrol on Porcelain | `#0C4A5B` | `#F4F6F7` | **9.03:1** | **PASS (AAA)** |
| Petrol on Petrol-Light | `#0C4A5B` | `#E6F0F3` | **8.44:1** | **PASS (AAA)** |
| Amber-Text on Amber-Soft | `#92400E` | `#FEF3C7` | **6.37:1** | **PASS (AA)** |
| White on Amber-Solid | `#FFFFFF` | `#B45309` | **5.02:1** | **PASS (AA)** |
| Amber-Solid on White | `#B45309` | `#FFFFFF` | **5.02:1** | **PASS (AA)** |
| Border-Hair on Surface (UI boundary) | `#D5DEE2` | `#FFFFFF` | **1.37:1** | **NOTE (A11Y-02)** — fine for decorative dividers, below `3:1` SC 1.4.11 for input borders |
| Border-Hair on Porcelain (UI boundary) | `#D5DEE2` | `#F4F6F7` | **1.26:1** | **NOTE (A11Y-02)** |

**All text foreground/background pairs exceed WCAG 2.2 AA (`>=4.5:1`), with minimum ratio `5.02:1`.**

### 1.2 Semantics, Form Labels, ARIA & Keyboard Controls
| File | `<label>` | `htmlFor` | Inputs/Selects/Textareas | `aria-live` | `tap-target` / Tall Controls | Notes |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| `src/components/OfflineBanner.tsx` | 0 | 0 | 0 | 1 | 0 | `role="status" aria-live="polite"` |
| `src/components/QrScannerModal.tsx` | 1 | 1 | 1 | 1 | 4 | `role="dialog" aria-modal="true"`, `Escape` closes, `aria-live="assertive"` scan feedback |
| `src/components/Modal.tsx` | 0 | 0 | 0 | 0 | 2 | `role="dialog" aria-modal="true"`, `Escape` & backdrop click close |
| `src/pages/public/AuthPages.tsx` | 10 | 10 | 10 | 3 | 17 | Full explicit labels & live error/status announcements |
| `src/pages/public/LandingPage.tsx` | 1 | 1 | 1 | 0 | 7 | Semantic structure |
| `src/pages/customer/CustomerPortal.tsx` | 12 | 12 | 12 | 0 | 34 | All 12 controls explicitly labeled |
| `src/pages/delivery/DeliveryPortal.tsx` | 6 | 5 | 6 | 0 | 18 | Line 423 wraps checkbox implicitly inside `<label>` (valid HTML) |
| `src/pages/supplier/SupplierPortal.tsx` | 9 | 9 | 10 | 0 | 23 | Line 703 input uses `aria-label="Rejection reason"` (accessible) |

- **Semantic landmarks count** across `src/pages` and `src/components`: **29** (`<main>`, `<nav>`, `<header>`, `<footer>`, `<aside>`, `<h1>`).
- **Visible focus rings:** PASS — `src/index.css:40-43` sets `:focus-visible { outline: 2px solid #0C4A5B; outline-offset: 2px; }` globally.
- **Reduced motion:** PASS — `src/index.css:59-66` clamps all animation/transition durations and disables smooth scroll under `@media (prefers-reduced-motion: reduce)`.
- **Tabular numerals:** PASS — `.tabular-nums` utility (`src/index.css:46-48`) used for prices, mobiles, codes, and counts.
- **Language & viewport:** PASS — `index.html:2,5` sets `<html lang="en">` and responsive viewport without disabling user zoom (`maximum-scale`/`user-scalable=no` absent).

### 1.3 Accessibility Findings
- **A11Y-01 — Medium — Missing skip link & modal focus trap/restore:**
  - Zero "Skip to main content" links exist in `src/`.
  - `src/components/Modal.tsx` and `src/components/QrScannerModal.tsx` close on `Escape` and declare `role="dialog" aria-modal="true"`, but do not trap `Tab` focus inside the open dialog or restore focus to the invoking button upon close.
- **A11Y-02 — Low — Input border non-text contrast:**
  - `--color-border-hair` (`#D5DEE2`) is `1.37:1` on white. Acceptable for layout dividers, below WCAG 2.2 SC 1.4.11 (`>=3:1`) for form input borders. Using a darker border token (e.g., `#7A8D96`) on `<input>`/`<select>`/`<textarea>` would improve low-vision clarity in bright sunlight.
- **A11Y-03 — Low — Inline payment verify controls <44px & missing portal `aria-live`:**
  - `src/pages/supplier/SupplierPortal.tsx:699-719`: `Verify` / `Reject` buttons (`py-1.5`) and `Rejection reason` input (`py-1`) are below the `44px` tap-target guideline.
  - Portal flash/toast notices in `CustomerPortal.tsx`, `DeliveryPortal.tsx`, and `SupplierPortal.tsx` have `0` `aria-live` attributes (unlike `AuthPages.tsx`, `OfflineBanner.tsx`, and `QrScannerModal.tsx`).
- **A11Y-04 — Low — Native `window.confirm()` on logout with pending scans:**
  - `src/hooks/useAuth.tsx:91` uses `window.confirm()`. Safe functionally, though replacing with `Modal` improves screen-reader and mobile PWA consistency.

---

## 2. Performance & Bundle Analysis

### 2.1 Bundle Size Comparison vs Legacy Monolith (`1,001.54 kB`)

| Chunk | Raw Size | Gzipped | Loading Strategy |
| --- | ---: | ---: | --- |
| `dist/index.html` | `1.26 kB` | `0.63 kB` | Entry HTML |
| `dist/assets/index-XZskc2Ns.css` | `31.93 kB` | `6.77 kB` | Render-blocking CSS (Tailwind v4) |
| `dist/assets/vendor-react-Cqvxdos6.js` | `51.93 kB` | `18.24 kB` | Initial (modulepreload) |
| `dist/assets/vendor-firebase-D2VyhrEs.js` | `172.35 kB` | `36.12 kB` | Initial (modulepreload — Auth only, zero Firestore) |
| `dist/assets/index-CgHAFYek.js` | `259.44 kB` | `78.86 kB` | Initial entry JS |
| **Total Initial JS Payload** | **`483.72 kB`** | **`133.22 kB`** | **-51.7% vs legacy `1,001.54 kB` monolith** |
| `dist/assets/Modal-DYh2tLMh.js` | `7.20 kB` | `2.40 kB` | Lazy shared chunk |
| `dist/assets/package-CjsKTzKw.js` | `1.67 kB` | `0.65 kB` | Lazy shared chunk |
| `dist/assets/DeliveryPortal-nWAUpHXR.js` | `19.63 kB` | `5.75 kB` | Lazy route (`/delivery/*`) |
| `dist/assets/CustomerPortal-xpES10AY.js` | `29.26 kB` | `6.51 kB` | Lazy route (`/app/*`) |
| `dist/assets/SupplierPortal-CW-vHqQN.js` | `57.23 kB` | `17.31 kB` | Lazy route (`/supplier/*`) |
| `dist/assets/esm-C_mRkJ9W.js` (`html5-qrcode`) | `375.19 kB` | `110.58 kB` | **Lazy on-demand** (`import('html5-qrcode')` inside `QrScannerModal.tsx:40`) |
| **Total All JS Chunks** | **`973.90 kB`** | **`276.42 kB`** | Never loaded all at once |

### 2.2 Static Assets, Fonts & Images
- `public/favicon.svg`: **512 bytes** (clean vector icon, zero raster bloat).
- Zero oversized hero PNG/JPG images shipped in `public/` or `dist/`.
- **PERF-01 — Low — External Google Fonts & Entry Chunk Notes:**
  - `index.html:10-12` loads `Hind`, `JetBrains Mono`, and `Plus Jakarta Sans` from `fonts.googleapis.com` with `preconnect`. On congested mobile networks in Bhagalpur, external font CSS adds a network round-trip (system-ui fallback keeps content readable). Self-hosting subsetted WOFF2 files can eliminate the external dependency post-pilot.
  - `index-CgHAFYek.js` (`259.44 kB` raw / `78.86 kB` gzip) is acceptable for pilot launch. Splitting `firebase/auth` away from landing `/` until user navigates to `/login` or `/signup` could further cut public landing JS by `~172 kB` raw (`~36 kB` gzip) post-pilot.

### 2.3 Offline Resilience
- **Offline Banner:** `src/components/OfflineBanner.tsx` listens to `online`/`offline` browser events and warns clearly when disconnected or when scans await sync.
- **Offline QR Scan Queue:** `src/services/offlineQueue.ts` persists up to `50` queued scans per authenticated `actorUserId` in IndexedDB (`ow_offline_scans_v1`, with in-memory fallback), replays up to `25` per batch via `POST /api/v1/scans/sync`, deduplicates by `idempotencyKey`, and preserves `conflict`/`failed` items for manual review instead of silently discarding them.
- **Logout Protection:** `src/hooks/useAuth.tsx:89-93` warns before signing out with unsynced scans.
- **Gap (Post-Pilot):** No Service Worker / Workbox app-shell precaching is present yet, so full cold reloads while completely offline cannot boot the React app shell. Acceptable for pilot; documented in post-pilot enhancements.

### 2.4 Local Server Response Latency (Reference — Local Miniflare/D1)
Observed from `wrangler pages dev` log:
- `GET /api/v1/health` (cold first hit): `669ms`; warm: `14ms–17ms`
- `GET /api/v1/public/suppliers/SUP-BGP-01/catalog`: `23ms`
- Unauthenticated `401` rejections (`orders`, `register`, `customers`, `ledger.csv`): `12ms–22ms`
- Static SPA routes (`/`, `/policies`, `/login`): `6ms–19ms`
