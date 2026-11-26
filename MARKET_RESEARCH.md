# Market Research: Organised 20L Drinking Water Supply Platform (India — Bhagalpur, Bihar)

> **Scope & Epistemic Note**: This document separates **Verified Information** (from public sources), **Industry Observations**, **Business Assumptions**, and **Proposed Features** for the Demo MVP. No statistics or market figures have been invented.

---

## 1. Verified Information (Competitors & Regulations)

### Comparable Indian Platforms
1. **Bisleri@Doorstep**
   - Official direct-to-consumer platform by Bisleri (web & mobile apps).
   - Offers 20-litre jar subscriptions across 1, 3, 6, and 12-month durations with scheduled delivery days (typically Monday–Saturday).
   - Charges a refundable security deposit (typically ~₹150/jar) if the customer does not have an empty Bisleri jar to exchange; requires returning empty jars with caps.
   - Requires online prepayment for app/subscription orders (COD generally not available for subscriptions).

2. **Difwa**
   - Multi-sided marketplace & SaaS platform connecting households/offices with local FSSAI-certified water suppliers (active in cities like Lucknow).
   - Operates three distinct interfaces: Customer App (ordering & refills), Partner/Vendor App (order/customer/billing management), and Rider App (delivery execution).
   - Supports Cash on Delivery (COD) and online payments, same-day slots, and one-tap refills.

3. **VOLIMY**
   - Dual-purpose water supply and agency management platform for local RO water agencies.
   - Replaces paper registers and WhatsApp logs with recurring subscriptions (daily, alternate days, weekly), staff assignment, empty jar balance/deposit tracking, and UPI/digital ledgers.

### Regulatory Framework (FSSAI & BIS)
- **IS 14543**: The Bureau of Indian Standards (BIS) specification for *Packaged Drinking Water (Other than Packaged Natural Mineral Water)*, governing 20L bulk jars (TDS limits, pH 6.5–8.5, microbiological safety).
- **FSSAI Licensing**: Packaged drinking water is classified as a **High-Risk Food Category** under FSSAI. Plants must hold a valid 14-digit FSSAI license, adhere to the Scheme of Testing (NABL-accredited lab tests), use food-grade polycarbonate/PET jars with hygienic washing/sanitization, and maintain batch/source traceability (where QR codes are increasingly used by organized suppliers).
- **BIS Shift**: While compulsory national BIS certification was formally withdrawn in favor of FSSAI-led regulation, water must still meet IS 14543 / IS 10500 quality benchmarks, and state food safety authorities may enforce local rules.

---

## 2. Industry Observations (Local 20L Water Delivery in Tier-2/3 Cities like Bhagalpur)

- **Fragmented Ordering**: Most local RO/packaged water plants in cities like Bhagalpur (e.g., serving Tilkamanjhi, Adampur, Khalifabagh, Sabour, Nathnagar, Zero Mile) rely on phone calls, missed-call rings, or WhatsApp messages.
- **Manual Ledgers ("Khata")**: Delivery boys carry physical notebooks or tally sheets. Weekly/monthly billing disputes are common because neither the customer nor the plant owner has an indisputable record of how many cans were delivered on which dates.
- **Jar Loss & Shrinkage**: Reusable 20L polycarbonate jars represent significant capital expenditure for local plants. Without per-jar tracking, jars get misplaced at customer sites, swapped with rival suppliers' jars, or lost during staff handovers.
- **Unpredictable Daily Demand**: Without structured weekly subscriptions, plant owners cannot accurately forecast morning vs. evening filling requirements.

---

## 3. Business Assumptions (For Demo MVP)

- **Single-Supplier Focus First**: While the data model uses `supplierId` for future multi-supplier expansion, the initial Bhagalpur MVP demonstrates one local supplier (*Ganga Pure Waters — Bhagalpur*) serving local neighborhoods.
- **Pricing & Deposit**: Demo unit price of ₹40 per 20L jar, with a ₹150 refundable security deposit per jar (when applicable) and ₹0 delivery fee.
- **Payment Behaviour**: Customers in Tier-2 cities strongly prefer **UPI** and **Cash** settled weekly or per-order, including **partial payments** (e.g., paying ₹200 against a ₹240 weekly bill).
- **Delivery Slots**: Three practical local slots:
  - Morning (`07:00 AM – 10:00 AM`)
  - Afternoon (`12:00 PM – 03:00 PM`)
  - Evening (`05:00 PM – 08:00 PM`)
- **Hardware Reality**: Delivery staff use budget Android smartphones; camera QR scanning may occasionally fail in low light or due to permissions, so a **manual Jar ID entry fallback** is mandatory.

---

## 4. Proposed MVP Features

1. **Three Role-Based Interfaces**:
   - **Customer App (Mobile-First)**: Simple one-time ordering, weekly subscription builder (days × qty × ₹40), order tracking, **My Water Jars** dashboard, and payment history.
   - **Supplier / Admin Dashboard (Desktop-First)**: Operations overview with charts, order workflow, customer CRM, subscription management, append-only payment ledger (supporting partial payments), slot-grouped delivery assignment, and full Jar Inventory & QR Label printing.
   - **Delivery Staff App (Mobile-First, One-Handed)**: Today's deliveries, camera + manual QR scanner, atomic full-jar delivery verification, empty-jar collection verification, and mismatch/duplicate rejection.
2. **Smart QR Jar Lifecycle**:
   - Permanent unique jar IDs (`JAR-000001`+) mapped to opaque QR tokens (`OWJ-...`).
   - Strict state machine (`AVAILABLE_AT_PLANT` → `RESERVED_FOR_DELIVERY` → `ASSIGNED_TO_DELIVERY_STAFF` → `WITH_CUSTOMER` → `EMPTY_AWAITING_COLLECTION` → `ASSIGNED_TO_DELIVERY_STAFF` → `RETURNED_TO_PLANT` → `UNDER_INSPECTION` → `AVAILABLE_AT_PLANT`, plus `DAMAGED`, `MISSING`, `RETIRED`).
   - Append-only `jarTransactions` ledger.
3. **Complete Demo Environment**:
   - Pre-seeded Bhagalpur dataset (1 supplier, 20 customers, 3 staff, 50 jars, 15 orders, 10 active + 5 paused subscriptions) with one-click **Demo Reset**.
