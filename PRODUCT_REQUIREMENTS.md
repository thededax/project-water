# Product Requirements Document (PRD): Organise Water (Demo MVP)

## 1. Product Overview
**Organise Water** is a Demo MVP platform for local 20-litre drinking water supply, weekly subscriptions, and QR-based smart jar asset tracking in Bhagalpur, Bihar, India.

> **Demo Disclaimer**: Every workflow, payment, and notification operates on demo data. No real payments, SMS OTPs, or production deliveries are implied.

---

## 2. User Roles & Access Control

| Role | Code | Interface | Access Scope |
|---|---|---|---|
| **Customer** | `CUSTOMER` | Mobile-First Customer App | Own profile, own orders, own subscriptions, own **My Water Jars** & payment history. Cannot view other customers or modify jar transactions. |
| **Supplier Admin** | `SUPPLIER_ADMIN` | Desktop-First Management Dashboard | Full operations for their `supplierId`: overview metrics, orders, customers, subscriptions, payments, deliveries, staff assignment, jar inventory, QR labels, plant check-in, and Demo Reset. |
| **Delivery Staff** | `DELIVERY_STAFF` | Mobile-First One-Handed Staff App | Only deliveries assigned to them, QR scanner (full delivery / empty collection), delivery history, profile. Cannot access supplier revenue, full payment DB, or admin settings. |

---

## 3. Core Functional Requirements

### 3.1 Customer Application
- **Auth**: Demo login (seeded credentials + quick-switch demo role selector) & demo registration (mobile, name, address, Bhagalpur locality, landmark).
- **Home Screen**: Greeting, supplier info (*Ganga Pure Waters*), price per 20L can (`₹40`), prominent "Order Water" CTA, active subscription summary, next delivery, recent orders, pending payment amount.
- **One-Time Ordering**: Quantity selector, live total (`qty × ₹40`), delivery date, delivery slot (`Morning`, `Afternoon`, `Evening`), delivery instructions, unique Order ID (`ORD-XXXX`). Statuses: `Pending`, `Accepted`, `Preparing`, `Out for Delivery`, `Delivered`, `Cancelled`.
- **Weekly Subscriptions**:
  - Configure cans/delivery, delivery days (Mon–Sun), time slot, start date.
  - Live weekly calculation: e.g., `2 cans × 3 days (Mon, Wed, Fri) = 6 cans × ₹40 = ₹240/week`.
  - Manage: Create, View, Pause, Resume, Edit days/quantity, Cancel, View upcoming scheduled deliveries & history.
  - **Rule**: Generates actual `scheduledDeliveries` records; prevents duplicate deliveries; paused/cancelled subscriptions do not generate future deliveries.
- **Order Tracking**: Order ID, supplier, date, slot, cans, payment status, delivery status (no live GPS).
- **My Water Jars**: Total jars currently with customer, full jars delivered, empty jars returned, empty jars awaiting collection, outstanding jar count, refundable deposit (`₹150/jar` if applicable), chronological jar movement history (read-only for customer).
- **Payment History**: Date, amount, related order/subscription, method (`Cash` / `UPI`), status (`Paid` / `Pending` / `Partially Paid`).

### 3.2 Supplier / Admin Dashboard
- **Overview**: KPI cards (Total Customers, Active Subscriptions, Today's Orders, Today's Deliveries, Pending Orders, Pending Payments, Cans Delivered This Week, Jars With Customers, Available Jars at Plant, Jars Awaiting Return) + 3 clean charts (Weekly Order Volume, Subscription Distribution, Payment Collection Overview).
- **Order Management**: Table with Order ID, Customer, Contact, Address, Qty, Amount, Date, Slot, Payment Status, Delivery Status. Actions: Accept, Reject, Prepare, Assign Delivery Staff, Mark Ready for Delivery, View Details.
- **Customer Management**: Searchable/filterable table with registration date, active subscription, weekly qty, total cans delivered, total payments, outstanding balance, outstanding jars, last/next delivery, and full customer profile drawer (orders, payments, jars, subscription).
- **Subscription Management**: Pause, Resume, Edit schedule, Cancel, View upcoming deliveries.
- **Payment Management**: Dedicated page showing billing period, amount due, amount paid, outstanding amount, method, date, status. Actions: Record Payment, Mark as Paid, Record Partial Payment (append-only transaction records — never overwrite old transactions).
- **Delivery Management**: Deliveries grouped by time slot (`Morning`, `Afternoon`, `Evening`), showing full jars required, empty jars expected, assigned staff, status, and separate views for Pending / Completed / Failed.
- **Jar Inventory & QR Management**:
  - Counts by lifecycle status (Available, Reserved, Assigned to Staff, With Customer, Empty Awaiting Collection, Returned to Plant, Under Inspection, Damaged, Missing, Retired).
  - Searchable jar database, Register New Jar (unique ID + opaque QR token), View/Download/Print QR Label, Plant Check-In (`RETURNED_TO_PLANT` → `UNDER_INSPECTION` → `AVAILABLE_AT_PLANT`), Mark Damaged/Missing/Retire, full chronological Jar Timeline.

### 3.3 Delivery Staff Application & Smart QR Tracking
- **One-Handed Mobile UI**: Bottom nav (`Today's Deliveries`, `Assigned Orders`, `QR Scanner`, `Delivery History`, `Profile`).
- **QR Scanner**: Camera scanning via `html5-qrcode` (requests camera permission only when started) + Manual Jar ID / QR Token entry fallback.
- **Full Jar Delivery Workflow**:
  - Select assigned delivery → `DELIVER FULL JAR` → Scan/enter QR → Verify supplier match, assigned to this delivery, not damaged/missing, not already with another customer, not already scanned → Confirm physical handover → Atomic update (`WITH_CUSTOMER`, `customerId`, `orderId`, `staffId`, `timestamp`, append `jarTransactions`).
  - Tracks scanned count vs required count; order cannot be marked `Delivered` until all required full jars are scanned (or admin records exception).
- **Empty Jar Collection Workflow**:
  - Select assigned delivery → `COLLECT EMPTY JAR` → Scan/enter QR → Verify registered jar, belongs to supplier, previously `WITH_CUSTOMER` (or `EMPTY_AWAITING_COLLECTION`) for *this* customer, not already collected → Confirm collection → Jar moves to `ASSIGNED_TO_DELIVERY_STAFF` (staff custody, NOT `AVAILABLE_AT_PLANT` until plant admin checks it in!).
- **Wrong Jar / Edge Case Detection**:
  - `WRONG CUSTOMER`: Jar assigned to Customer B scanned for Customer A → Reject & log failed validation without changing jar status.
  - `UNREGISTERED JAR`: Unknown QR → Reject without creating transaction.
  - `ALREADY SCANNED`: Duplicate scan in same operation → Reject.
  - `WRONG SUPPLIER`: Belongs to another supplier → Reject.
  - `DAMAGED / MISSING`: Reject normal transition.
  - `NOT ASSIGNED TO DELIVERY`: Reject delivering unassigned jar.

---

## 4. Non-Goals (Strictly Out of Scope)
AI chatbots/voice agents, live GPS tracking, route optimization, loyalty points, referrals, complex GST accounting, real payment gateways, real SMS OTP, multi-city marketplace.
