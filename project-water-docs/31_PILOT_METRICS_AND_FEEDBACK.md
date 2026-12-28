# 31 — Pilot Metrics, Formulas & Feedback Framework

> **Date:** 2026-12-28 | **Status:** Measurement Plan (No Fabricated Baseline Numbers — Measure From Day 1 of Live Pilot)

---

## 1. Core Metric Definitions & Exact Formulas

Every metric below maps directly to real D1 queries (zero vanity metrics, zero guesses):

### A. Acquisition & Onboarding
- **Registrations:** `COUNT(users WHERE role='CUSTOMER' AND created_at IN window)`
- **First-Order Conversion:** `COUNT(DISTINCT customer_id WITH >=1 non-cancelled order) / COUNT(customers created in cohort)`
- **Acquisition Source:** Track manually via onboarding/WhatsApp note during pilot (`Plant Referral` | `WhatsApp Share` | `Flyer/Sticker` | `Walk-in`).

### B. Retention & Subscriptions
- **Repeat Order Rate (30d):** `Customers with >=2 Delivered orders in 30d / Customers with >=1 Delivered order in 30d`
- **Subscription Adoption:** `Customers with Active subscription / Total active customers`
- **Skip Rate:** `COUNT(scheduled_deliveries WHERE status='Skipped') / COUNT(scheduled_deliveries WHERE status IN ('Completed','Skipped','Cancelled'))`
- **Cancellation Rate:** `Subscriptions moved to Cancelled in month / Active subscriptions at month start`

### C. Delivery Operations
- **Delivery Success Rate:** `Orders Delivered / (Orders Delivered + Orders Failed)` *(target pilot floor: **≥ 92%**)*
- **On-Time Slot Rate:** `Delivered within slot time window / Total Delivered` *(target: **≥ 85%**)*
- **Avg Delivery Completion Time:** `AVG(delivered_at - delivery_started_at)` *(measured in minutes)*
- **Empty-Jar Return Ratio:** `COUNT(jar_movements WHERE movement_type='EMPTY_COLLECTED') / COUNT(jar_movements WHERE movement_type='DELIVERED_TO_CUSTOMER')`

### D. Inventory & QR Accuracy
- **Shrinkage Rate:** `COUNT(jars WHERE status IN ('MISSING','DAMAGED','RETIRED')) / Total registered jars` *(target: **< 3% / quarter**)*
- **QR Scan Success Rate:** `SUCCESS scans / Total qr_scan_logs`
- **Manual Fallback Share:** `MANUAL_ENTRY scans / Total SUCCESS scans` *(>15% signals sticker durability failure!)*
- **Offline Queue Conflict Rate:** `CONFLICT items in /scans/sync / Total synced offline items`

### E. Financial Hygiene
- **Collection Efficiency:** `Verified amount_paid_paise / Total non-cancelled order total_paise` *(target: **≥ 95% within 7 days**)*
- **Pending Verification Backlog:** `COUNT(payment_entries WHERE verification_status='Pending Verification')` + age in hours *(target: **< 24h**)*
- **Refundable Deposit Liability:** `SUM(customers.deposit_balance_paise)` (kept strictly separate from jar-sale revenue!)
- **Unit Contribution (manual weekly calc):** `Avg Jar Revenue - Plant Cost - Rider Cost - Sticker/Ops Loss` *(to validate real margin on ₹30–₹50 jars before scaling)*

## 2. Structured Weekly Feedback Questions

| Stakeholder | Key Questions (Record Verbatim — Do Not Lead) |
|---|---|
| **Customers** | 1. Was anything confusing when placing or repeating an order? 2. Did you trust the ₹40 jar / ₹150 deposit display? 3. Was pausing/skipping a weekly delivery easy? 4. How did you pay and get confirmation? |
| **Delivery Riders** | 1. How many seconds did QR scanning take in sunlight/wet hands? 2. How often did stickers fail and force manual ID entry? 3. Did the offline queue accurately match what actually synced? |
| **Supplier Owner** | 1. Did today's jar counts match physical plant counts at 12:00 and 20:00? 2. How many minutes did verifying rider cash/UPI take? 3. Did any empty jars go missing or get double-returned? |

## 3. Pilot Go / No-Go Criteria (End of 90-Day Pilot)
- **GO (Expand to Supplier #2 / Post-Pilot):** ≥ 50 active households OR ≥ 150 delivered jars/week consistently for 4 weeks, ≥ 90% delivery success, < 3% jar shrinkage, ≥ 95% 7-day payment reconciliation, positive unit economics, **0 unresolved security/ledger discrepancies**.
- **ITERATE (Fix Workflow Before Scaling):** Manual fallback > 15%, high failed-delivery rate, or admin reconciliation taking longer than paper register.
- **STOP / PIVOT:** Customers refuse to reorder via app after 2 nudges, or plant owner reverts to phone/paper despite training.
