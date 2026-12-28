# AGENTS.md — Project Water Working Rules

## Project Overview
Project Water (approved public brand: **SahiJal / सहीजल**, centralized in `src/config/brand.ts`) is a 20-litre drinking water jar delivery, weekly subscription, and opaque-QR jar tracking pilot MVP for Bhagalpur, Bihar, India.

## Mandatory Architecture & Cost Rule (STRICT ₹0, NO CARD)
- **Frontend:** React + Vite + TypeScript + Tailwind CSS v4 + React Router + `lucide-react` on **Cloudflare Pages** (`dist/`).
- **Backend API:** **Cloudflare Pages Functions** (`functions/api/v1/**`, TypeScript, Workers runtime).
- **Database:** **Cloudflare D1** (SQLite — single authoritative source of truth, integer **paise** money, `supplier_id` scoped everywhere).
- **Auth:** **Firebase Authentication** (Spark plan, **Email/Password + Google Sign-In ONLY**). Verified in Pages Functions via `jose` + Web Crypto + Google JWKS.
- **FORBIDDEN:** Firestore, Firebase Cloud Functions, Firebase Cloud Storage, Firebase Phone/SMS Auth, `firebase-admin`, R2, paid Workers/KV/Cron, Supabase, MongoDB, paid payment gateways, paid SMS/WhatsApp APIs, GSAP (deferred), billing-card services.

## Non-Negotiable Coding & Security Rules
1. Never trust client-supplied `userId`, `role`, `supplierId`, `unitPrice`, `totalAmount`, or `paymentStatus`. Derive identity strictly from verified Firebase JWT + D1 `users` row.
2. All database writes use parameterized SQL; multi-row mutations use atomic `db.batch()` with conditional `WHERE` checks (`meta.changes === 1`).
3. Financial & inventory ledgers (`jar_movements`, `qr_scan_logs`, `deposit_ledger`, `payment_entries`, `audit_logs`) are append-only / immutable.
4. All cross-tenant or unauthorized resource ID lookups return `404` (avoid ID enumeration).
5. Zero `document.write()`, `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or unescaped HTML strings.
6. Never expose secrets, `qr_token_hash`, or raw JWTs in frontend bundles, logs, or API responses.
7. Never ship fake KPIs, hardcoded charts, placeholder reviews, dead buttons, or misleading `"Firebase Connected"` banners. Gate demo utilities strictly behind `import.meta.env.DEV`.
8. Design tokens live in `src/index.css` (Direction A: Mineral Petrol `#0C4A5B`, Ink `#111C22`, Porcelain `#F4F6F7`, Amber `#B45309`/`#92400E`). Flat solid surfaces, zero gradients/glassmorphism, `tabular-nums` for all ₹/counts/IDs, `>=44–48px` tap targets, WCAG 2.2 AA contrast.

## Canonical Role Route Prefixes
- Public: `/`, `/policies`, `/login`, `/signup`, `/onboarding`
- Customer: `/app/*`
- Delivery Staff: `/delivery/*`
- Supplier Admin: `/supplier/*`
- Dev-only demo: `/demo` (`import.meta.env.DEV` only)

## Documentation Source of Truth
All approved architecture, PRD, brand, UX, security, and decision docs live in `/project-water-docs/`. Key anchor: `29_PARENT_DECISION_LOG.md`.
