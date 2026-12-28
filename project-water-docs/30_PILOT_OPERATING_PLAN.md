# 30 — Pilot Operating Plan: Bhagalpur 20L Water Delivery MVP

> **Date:** 2026-12-28 | **Owner:** Parent Agent & Project Founder
> **Status:** Operational Runbook (Ready for Pilot Launch once Field Validation & Cloud Auth Complete)

---

## 1. Pilot Scope & Service Area Recommendation

Do NOT launch city-wide on Day 1. Start with the **smallest dense zone** serviceable by **1 verified water plant + 1–2 delivery riders**:
- **Primary Zone (Week 1–2):** **Tilkamanjhi + Adampur** (dense mix of households, apartments, coaching centres, and small offices — short e-rickshaw hops, fast empty-jar returns).
- **Expansion Zone (Week 3–6, only if on-time rate ≥ 90%):** **Bhikhanpur / Barari / Khanjarpur**.
- **Target Initial Cohort (to validate, NOT fabricated revenue target):** Start with **15–30 existing loyal customers** migrated from the partner plant's register, then add **20–40 new households** via WhatsApp/local flyers only after 2 clean delivery cycles.

## 2. Pre-Launch Owner Checklist (Manual Steps — Zero Card Required)

### A. Cloud Setup (₹0 Spark + Cloudflare Free Plan)
1. **Firebase Spark Project** (NO Blaze upgrade, NO card):
   - Create project at https://console.firebase.google.com/
   - Enable **Authentication → Email/Password** and **Google Sign-In**.
   - Add authorized domains: `localhost` and `<project>.pages.dev`.
   - Copy public web config into Cloudflare Pages **build-time env vars**: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_PILOT_SUPPLIER_ID=SUP-BGP-01`.
2. **Cloudflare Pages + D1** (NO card):
   - Create D1 database: `npx wrangler d1 create project-water-db` → paste `database_id` into `wrangler.toml`.
   - Apply **schema only** to production: `npx wrangler d1 migrations apply project-water-db --remote` *(do NOT load `0002_seed_pilot_bhagalpur.sql` into production!)*.
   - Set Pages **runtime variables/secrets** in Cloudflare Dashboard:
     - `FIREBASE_PROJECT_ID=<your-firebase-project-id>`
     - `PILOT_SUPPLIER_ID=SUP-BGP-01`
     - `ALLOWED_ORIGINS=https://<project>.pages.dev`
     - `AUDIT_IP_SALT=<random-32-byte-hex-secret>`
   - Connect GitHub repo (`thededax/project-water`) → build command `npm run build`, output directory `dist`.
3. **Bootstrap Supplier #1 & First `SUPPLIER_ADMIN`:**
   - Sign in once via Google/Email on the live site to obtain the owner's `firebase_uid`.
   - Run a one-time `npx wrangler d1 execute project-water-db --remote` SQL statement inserting the real `suppliers` row (with verified FSSAI license, real ₹ jar price, real ₹ deposit, real UPI VPA, phone) and promoting the owner's `users` row to `role = 'SUPPLIER_ADMIN'`.
4. **Backup Schedule (Manual Free Weekly):**
   - Run weekly: `npx wrangler d1 export project-water-db --remote --output=backups/pw-$(date +%F).sql` (store encrypted off-repo; `backups/` is gitignored). Cloudflare D1 Free also retains 7-day Time Travel.

### B. Physical Field Validation (Before Accepting Real Money)
- Confirm actual 20L jar price, refundable deposit, plant daily capacity, FSSAI/BIS status, and delivery cut-off slots with the partner supplier.
- Print & test **10 waterproof laminated/vinyl thermal QR labels** (`60×45mm`, Indexed Vessel mark + `label_code` fallback) on wet, scrubbed, sun-exposed jars for 7 days.
- Confirm real owner brand name choice (**`Organise Water`** vs shortlist **`JalKram`** / **`SahiJal`** / **`JarPass`**) before printing bulk stickers!

## 3. Daily Operating Rhythm

| Time (IST) | Role | Action |
|---|---|---|
| **06:30** | `SUPPLIER_ADMIN` | Open `/supplier`, click **`Generate Today's Orders`** (materializes due subscription deliveries idempotently), verify stock of filled jars, assign riders & scan/bind full jars (`<= order.quantity`). |
| **07:00–11:00** | `DELIVERY_STAFF` | Open `/delivery` on mobile; tap **Start Delivery**, scan full jar QR (or enter `label_code` manually if sticker wet/torn), scan collected empty jars, submit **Report Collection** for Cash/UPI collected (unconfirmed until admin verifies), log failed attempts with reason. Sync any `pending_sync` offline scans when back on signal. |
| **12:00** | `SUPPLIER_ADMIN` | Reconcile empty jars returned by riders (`RETURNED_TO_PLANT → UNDER_INSPECTION → AVAILABLE_AT_PLANT`), verify/reject pending rider collection reports & customer UPI UTR submissions against real bank app. |
| **17:00–20:00** | Both | Evening slot dispatch & repeat reconciliation. |
| **Weekly (Sun)** | Founder + Admin | Export `orders`, `payments`, `jars` CSV from `/supplier`, review `qr_scan_logs` failures/unregistered scans, run `wrangler d1 export` backup, log pilot metrics (`31_PILOT_METRICS_AND_FEEDBACK.md`). |

## 4. Incident & Rollback Runbook
- **Compromised Staff/Customer Account:** Toggle status to `Inactive` / `Suspended` in `/supplier` → takes effect on the **very next API call** (D1-authoritative revocation).
- **Damaged/Copied QR Sticker:** Use **Rotate Token** in `/supplier/jars` → immediately invalidates old SHA-256 hash and prints replacement sticker.
- **Bad Deployment:** Cloudflare Pages → Deployments → **Rollback** to previous green deployment in 1 click. Keep D1 migrations additive (`0003_*.sql`, never destructive drops).
- **Free-Tier Limit Approach:** Check Cloudflare Dashboard (Pages Functions requests/day, D1 reads/writes) weekly; notify owner before any paid upgrade (never auto-enable billing).
