# 09 — MVP Scope & Product Roadmap: Project Water

> **Document Metadata**
> - **Date:** 2026-12-28
> - **Author:** Agent 04 — Product Strategist & Business Analyst
> - **Companion PRD:** [08_PRODUCT_REQUIREMENTS_DOCUMENT.md](file:///home/thededax/Documents/project%20water/project-water-docs/08_PRODUCT_REQUIREMENTS_DOCUMENT.md)
> - **Constraint:** **STRICT ₹0 recurring infrastructure, NO payment card** during Pilot MVP (Cloudflare Pages + Pages Functions + D1 + Firebase Auth Spark Email/Google only).
> - **Core Philosophy:** Win **one Bhagalpur supplier + 1–2 dense localities** cleanly before building SaaS bloat, marketplace discovery, or paid integrations. Avoid the VOLIMY 8-module dilution trap and Difwa SMS OTP/commission trap ([07_COMPETITIVE_FEATURE_MATRIX.md](file:///home/thededax/Documents/project%20water/project-water-docs/07_COMPETITIVE_FEATURE_MATRIX.md)).

---

## 1. Three-Tier Scope Classification

Every feature discussed across existing docs, audits, competitor benchmarks, and Bhagalpur market research is strictly assigned to exactly **one** tier:

- **Tier 1 — `MVP REQUIRED`** — Ships for Bhagalpur Single-Supplier Pilot launch. Without this, operations break, trust fails, or critical audit bugs remain open.
- **Tier 2 — `POST-PILOT IMPROVEMENTS`** — Builds after **30–60 days of active Bhagalpur pilot usage** once real customer/staff feedback confirms demand and unit economics.
- **Tier 3 — `FUTURE PRODUCT`** — Explicitly **deferred / out of scope** until multi-supplier scale, revenue, or explicit product pivot justifies the complexity and recurring cost.

---

### Tier 1 — `MVP REQUIRED` (Pilot Launch Scope: 26 Features)

| ID | Feature | Primary Role | Pilot Rationale |
|---|---|---|---|
| `MVP-01` | Public Utility Landing + Locality Serviceability Check | Guest | Upfront ₹ price, deposit, slots & FSSAI disclosure (CCPA 2023) before login |
| `MVP-02` | Firebase Auth (Email/Pass + Google Sign-In) + JWKS API Verification | All | Real server-verified identity on ₹0 Spark plan; kills plaintext/spoofable demo auth |
| `MVP-03` | Customer Onboarding & Landmark-Friendly Profile Edit | Customer | Captures phone (non-OTP), locality, landmark & Maps link; enables edits |
| `MVP-04` | Customer Home Dashboard + Quick Repeat Order | Customer | <10s reorder, live jar passbook & honest Day-1 empty states |
| `MVP-05` | One-Time Order Placement + Transparent Price Breakdown | Customer | Server-priced orders, IST validation, non-colliding IDs, idempotency |
| `MVP-06` | Order Tracking, Details & Customer Cancel (`Pending`/`Accepted`) | Customer | Timeline, staff `tel:` link, delivered/collected jar IDs, self-cancel |
| `MVP-07` | Weekly Subscription Builder & Manage (Pause/Skip/Edit/Resume/Cancel) | Customer | Core retention wedge; fixes `editCans` validation & missing slot edit |
| `MVP-08` | Idempotent Subscription → Order Materialization (No Paid Cron) | System / Admin | Fixes prototype's dead `scheduledDeliveries`; runs on Pages free tier |
| `MVP-09` | Customer "My Water Jars" Passbook & Request Empty Pickup | Customer | Closes missing empty-pickup flow; aligns jar count with Admin |
| `MVP-10` | Customer Payment History + Expandable Entries + Free `upi://` Hint | Customer | Anti-Bisleri transparency; zero PG cost; no fake auto-confirmation |
| `MVP-11` | CSPRNG Opaque QR Token Registration + Batch Add + Safe `@media print` | Supplier Admin | Unlocks serialized per-jar wedge; fixes predictable tokens & `document.write` XSS |
| `MVP-12` | Strict 10-State Jar Machine + Inspection Check-In + Exception Reasons | Supplier Admin | Fixes `INSPECTION_PASSED` log bug & enables only valid next transitions |
| `MVP-13` | Delivery Staff Today Queue, Assigned Orders & Outdoor Cards | Delivery Staff | Shows `instructions`, `landmark`, `tel:`, `wa.me/`, Maps URL; fixes Today KPI |
| `MVP-14` | Continuous Camera QR Scanner + Manual Jar ID Fallback | Delivery Staff | Removes 1-scan camera stop friction; supports flaky budget Android cameras |
| `MVP-15` | Atomic Server-Side QR Scan Validation + Complete Delivery Gate | Delivery Staff | Fixes unlogged unknown QR bug; stops wrong-customer/duplicate/replay bugs |
| `MVP-16` | Honest Offline Scan Queue + Problem Reporting + Staff History/Profile | Delivery Staff | Jal Yantra-level dead-zone resilience with explicit `Pending Sync` honesty |
| `MVP-17` | Admin Order Management, Qty-Capped Assign Modal & Exception Complete | Supplier Admin | Fixes `ORD-1005` over-assign bug, auto-dispatch skip & dead exception path |
| `MVP-18` | Customer CRM, 4-Tab Profile Drawer & Walk-In Add Customer | Supplier Admin | Full order/jar/payment/sub visibility + onboard phone-only Bhagalpur customers |
| `MVP-19` | Append-Only Payment Ledger, Partial Pay, Deposit Ledger & Rider Reports | Supplier Admin | Fixes silent overpayment cap; verifies rider cash/UPI reports before posting |
| `MVP-20` | Admin Overview (100% Live Metrics) & Date-Filtered Slot Deliveries | Supplier Admin | Kills hardcoded chart & all-time KPI bug; adds real `Delivery Failed` filter |
| `MVP-21` | Notifications & Staff Issue Inbox | Admin / All | Renders orphaned `notifications` written by delivery problems & empty requests |
| `MVP-22` | Delivery Staff CRUD + Email Role Binding + Custody Check | Supplier Admin | Add/edit/deactivate riders safely without leaving orphaned custody jars |
| `MVP-23` | Supplier Settings (Price, Deposit, FSSAI, UPI ID, Areas, Slots) | Supplier Admin | Eliminates hardcoded `₹40`, `₹150`, and `BHAGALPUR_LOCALITIES` arrays |
| `MVP-24` | Admin Subscription Management & Create-for-Customer | Supplier Admin | Lets owner manage/edit plans on behalf of phone-calling customers |
| `MVP-25` | Immutable Audit Log View & Formula-Safe CSV Export (92-day cap) | Supplier Admin | Protects trust & exit-safety (lesson from WaterKard downtime) |
| `MVP-26` | React Router URLs, `React.lazy()` Split, Error Boundaries & WCAG 2.2 AA | Platform | Replaces `useState` tabs; cuts 1 MB bundle; removes unused `firebase/firestore` |

> **Explicitly Stripped From Pilot Build:** One-click Demo Role Switch buttons, hardcoded `Demo@1234` credentials, Demo Reset button, quick-pick QR test chips (`Wrong Cust` / `Unknown`), misleading `"Firebase Connected"` banner, and retired `firestore.rules` / `firestore.indexes.json`.

---

### Tier 2 — `POST-PILOT IMPROVEMENTS` (Phase 1.5 / Phase 2 — After 30–60 Days Active Use)

Build **only** the items validated by real Bhagalpur pilot pain points:

| Item | Why Wait Until Post-Pilot? | Competitor / Market Signal |
|---|---|---|
| **Hindi / Hinglish UI Toggle (i18n)** | Pilot runs with tight local onboarding; verify exact vocabulary Bhagalpur riders & elders prefer before translating all copy. *(Keep UI strings centralized for easy i18n later!)* | Jal Yantra (6 langs), PaniHisab (~10 langs) |
| **Printable Monthly PDF Bills / Receipts** | Plain HTML passbook + `wa.me/` summary + CSV export covers Month 1. Add formatted PDF bills & GST fields once offices/coaching centres request formal invoices. | SETU, Jal Yantra, PurePani |
| **Bulk A4 QR Label Sheet Printing (12–24 labels/page)** | Initial 50–100 jars print cleanly individually/small batches; bulk sticker sheet PDF speeds onboarding at 500+ jars. | Physical Bhagalpur sticker durability test |
| **Multi-Product Catalog UI (Chilled Camper / 1L Bottles / Dispenser)** | Schema supports `products[]` from Day 1, but pilot launches focused on **one hero SKU (20L normal jar)** to nail logistics before summer camper season. | Bhagalpur summer/marriage demand |
| **Enhanced Offline Background Sync (Service Worker PWA + Install Prompt)** | Pilot has honest IndexedDB/`localStorage` scan queue + manual `Sync Now` (`MVP-16`). Full Workbox/PWA manifest caching + background sync queue for reading full route offline comes next. | Jal Yantra & Mashqi Rider PWA |
| **FSSAI Lab-Test Date & Jar Fill/Wash Batch Log** | Massive local trust differentiator once partner plant consistently runs NABL monthly tests (Jan 2026 FSSAI rules) and adopts wash check-ins. | Bhagalpur arsenic/fluoride/TDS anxiety |
| **Customer-Level Quick QR Card** | Optional supplement to serialized *per-jar* QR for fast doorstep lookup of high-volume coaching accounts (never replaces per-jar tracking). | PurePani |
| **Static/Dynamic UPI QR Image Inside Customer Bill & Rider Screen** | Pilot ships free `upi://` URI + copyable UPI ID. Generating scannable offline SVG UPI QR (`qrcode` library already installed!) directly on rider screen is a fast Phase 1.5 win. | Jal Yantra offline UPI QR |
| **Prepaid Coupon Bundles / 10-Jar Pass & Simple Credit Advance** | Pilot proves reliability without forced prepayment; later, opt-in discounted 10/20-jar bundles boost cash flow for willing families/PGs (zero locked wallets!). | Refillr (Kottayam) |
| **Automated Daily Summary / Overdue Reminder Share Pack** | One-click batch screen listing customers with dues > ₹200 and pre-filled `wa.me/` buttons (still ₹0!). | Tier-2 partial-payment recovery |
| **Customer Referral Credit (Manual Approved)** | Worth testing after organic repeat rate proves product-market fit. | Refillr |

---

### Tier 3 — `FUTURE PRODUCT` (Explicitly Deferred — Out of Scope)

Do **NOT** build these during Pilot or Phase 1.5. Every deferral cites a concrete strategic, operational, or ₹0 constraint rationale:

| Deferred Feature | Rationale for Deferral | Unlock Trigger |
|---|---|---|
| **Multi-Vendor Marketplace UI (Browse/Compare Suppliers, Ratings, Commissions)** | High cold-start cost, splits trust, and commissions crush ₹30–₹60 jar margins (Difwa trap). D1 already carries `supplier_id`, so onboarding Supplier #2 requires **zero schema rewrite** later! | Pilot Supplier #1 hits profitable repeat ops & Supplier #2 commits in writing |
| **`SUPER_ADMIN` Multi-Tenant Web Portal** | Overkill for managing 1 supplier! Operator handles initial supplier provisioning via documented `wrangler d1 execute` CLI runbook (`10_USER_ROLES_AND_PERMISSIONS.md`). | Onboarding Supplier #2–#3 |
| **Online Payment Gateway (Razorpay / Cashfree / Auto-Debit)** | Adds ~2% fee + KYC + settlement lag + refund complexity + card/account setup. Bhagalpur customers prefer COD/UPI directly to supplier. | Customers strongly demand in-app card/auto-pay & volume justifies fees |
| **Phone / SMS OTP Authentication (Firebase Blaze / MSG91)** | **Violates strict ₹0 no-card rule** and adds recurring per-OTP cost + DLT compliance friction in India. Google 1-tap + Email/Password + non-OTP contact mobile solves pilot onboarding cleanly. | Verified drop-off data proves Google/Email blocks >25% of target customers & budget approved |
| **Paid WhatsApp Business Cloud API (Meta Templates)** | Requires Meta verification, paid per-conversation fees, and webhook infrastructure. Free `wa.me/` pre-filled links cover early volume cleanly. | >500 weekly orders where manual reminders consume >1 hr/day |
| **AI Chatbots, Voice Ordering Agents & ML Demand Forecasting** | Zero ROI at 1-supplier scale; risks hallucinations on pricing/delivery promises; burns paid LLM tokens. Plain button UI wins for daily utility. | >5 suppliers / >5,000 weekly orders with dedicated support bottleneck |
| **Live GPS Fleet Tracking & Automated Route Optimization** | High battery drain on budget Androids, paid Maps/Routes API cost, and unnecessary in 1–2 dense Bhagalpur localities. Slot-grouped checklists + timestamped QR scans capture 80% of value at ₹0. | Multi-vehicle fleet (>10 riders) across all 51 BMC wards |
| **Dynamic / Surge Pricing** | Destroys local trust and risks backlash during Bihar summer heatwaves; transparent flat pricing + clear volume tier rate cards are far healthier. | Never for core residential water; evaluate commercial peak booking separately |
| **Staff Attendance, Payroll, Salary & Expense Accounting (SETU Clone)** | Scope creep into generic HR/ERP software; distracts from core jar & cash reconciliation. | Explicit recurring paid SaaS demand from 10+ suppliers |
| **B2B Equipment Shop, Lab Marketplace & Compliance Consultancy (VOLIMY Clone)** | Massive operational distraction requiring physical supply-chain inventory & legal staff. | Established regional network across multiple Bihar cities |
| **Native iOS / Android Play Store Apps** | Triples maintenance cost & adds Play Store/App Store review fees (Apple $99/yr violates ₹0!). Responsive mobile-first web app / PWA covers Android & iOS via single deploy. | Post-PMF if Push Notifications / background camera reliability requires native wrapper |
| **10-Minute Dark-Store Express Delivery (Blinkit / Instamart Clone)** | Brutal CapEx and unit economics for heavy 20kg polycarbonate jars; our wedge is **predictable weekly morning/evening slots + low local pricing**. | Never core focus (partner only if emergency SKU makes margin later) |
| **Multi-City Expansion & Multi-State Compliance Engine** | Bhagalpur alone (~601K pop, 51 wards) has huge headroom. Expanding before dominating 2 localities spreads founder ops thin. | Sustained profitability & repeatable playbook in Bhagalpur |

---

## 2. Recommended Pilot Build Sequence (Execution Roadmap)

*Note: No calendar durations are fabricated — sequence is ordered strictly by technical dependency and pilot risk reduction.*

```mermaid
flowchart LR
    P0["Stage 0: Field Check + Env Auth"] --> P1["Stage 1: D1 Schema + Pages API + JWKS Auth"]
    P1 --> P2["Stage 2: Core Customer + Ordering + Subs"]
    P2 --> P3["Stage 3: QR Engine + Delivery Staff + Offline Queue"]
    P3 --> P4["Stage 4: Admin Ops, Ledger, Notifications, Settings"]
    P4 --> P5["Stage 5: Hardening, QA, Rubric Gate & Soft Launch"]
```

| Stage | Objective | Key Deliverables / Exit Gate |
|---|---|---|
| **Stage 0: Pre-Build Validation** | De-risk Bhagalpur street assumptions & free-tier tooling | Visit 5–8 plants + 20–30 customers; physical QR wash test; authenticate free Cloudflare + Firebase Spark (Email/Google only) accounts; remove `firebase/firestore` |
| **Stage 1: Foundation & Security** | Real backend replacing `localStorage` | D1 SQL migrations (`supplier_id` everywhere), Pages Functions `/api/**`, Web Crypto JWKS verification, React Router shell, Error Boundaries, clean seed (fix `ORD-1005`!) |
| **Stage 2: Consumer Value Loop** | Upfront pricing → Auth → Order → Weekly Plan | `MVP-01` through `MVP-10` incl. idempotent subscription materialization (`MVP-08`); zero client price tampering |
| **Stage 3: Serialized QR & Field Ops** | Unbreakable jar tracking on budget Androids | `MVP-11` through `MVP-16`: CSPRNG hashed tokens, 10-state machine, continuous camera + manual ID fallback, honest `Pending Sync` offline queue, problem reporting |
| **Stage 4: Supplier Control Tower** | Full daily ops & money/deposit accuracy | `MVP-17` through `MVP-25`: qty-capped assign modal, 4-tab CRM + walk-in customers, append-only payment/deposit ledger + rider reports, live KPIs, Inbox, Staff CRUD, Settings, CSV export |
| **Stage 5: Hardening, QA & Soft Launch** | Real-world pilot readiness | Automated unit + API + concurrency + RBAC negative tests, bundle split check, real Android camera test, **Phase 8 AI-Slop Rubric ≥ 48/58 with zero Hard Gate `0`s**, soft launch with **10–15 friendly households/PGs**, then expand to 50–150 customers |

---

## 3. Pilot Success Metrics & Go / No-Go Gates

Track **real D1 metrics only** (zero vanity/fabricated goals). Review weekly during the first 60 days in Bhagalpur:

| Category | Metric to Measure | Why It Decides Next Step |
|---|---|---|
| **Adoption & Habit** | Active Weekly Subscribers vs One-Time Reorder Rate (Day 30 retention) | Validates whether Bhagalpur users actually adopt web ordering/subscriptions vs reverting to phone calls |
| **Onboarding Friction** | `%` of Google/Email sign-in starts who complete Onboarding (`MVP-03`) | Directly tests whether lack of Phone/SMS OTP creates unacceptable drop-off |
| **Fulfillment Reliability** | `%` of orders delivered within selected slot; Delivery Failed rate & top reasons | Core anti-Bisleri trust metric |
| **QR Wedge Health** | `%` of scans via Camera vs Manual Jar ID fallback; `%` QR sticker survival after 30 days washing; `VALIDATION_FAILED` count (wrong-customer catches!) | Proves whether stickers & budget cameras work in the real world and quantifies prevented jar losses |
| **Financial Accuracy** | Ledger discrepancy (`₹0` target); avg days to settle COD/UPI dues; rider cash-report confirmation turnaround | Confirms partial-payment & deposit ledger saves owner time & disputes |
| **Free-Tier Headroom** | Peak daily Pages Functions requests, D1 rows read/written, D1 DB size vs free-tier cap | Triggers optimization before ever hitting quota limits |

---

## 4. Infrastructure & Expansion Upgrade Triggers

Remain on the **₹0 single-supplier architecture** until a concrete, revenue-backed trigger is hit:

| Trigger Threshold | Action Unlocked |
|---|---|
| **> 70% of Cloudflare D1 / Pages Functions daily free limit** for 7 consecutive days | First optimize SQL indexes/caching/polling; only then evaluate Cloudflare Workers Paid ($5/mo) |
| **Supplier #1 achieves steady weekly retention + confirms willingness to pay / revenue-share** | Decide monetization (flat SaaS anchored vs PaniHisab ₹99–₹399/Jal Yantra ₹149–₹899 OR jar-margin share) |
| **Supplier #2 commits in writing to pilot** | Build minimal `SUPER_ADMIN` onboarding UI & supplier switcher (**zero D1 schema rewrite** — `supplier_id` already exists everywhere!) |
| **Google/Email drop-off demonstrably blocks >25% of prospective Bhagalpur customers** | Budget check for Firebase Phone Auth / SMS OTP (or evaluate WhatsApp OTP link alternative) |
| **Manual `wa.me/` reminders take owner >1 hr/day** | Evaluate paid Meta WhatsApp Cloud API funded directly by subscription revenue |
