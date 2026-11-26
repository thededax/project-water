# Database Architecture: Organise Water

## 1. Overview
The platform uses a shared relational document model designed for **Cloud Firestore** (and mirrored 1:1 by the **Local Demo Adapter** in `src/services/demoStore.ts` when Firebase credentials are not configured).

Every operational record includes:
- Unique document `id`
- `supplierId` (enabling future multi-supplier expansion)
- Relevant `customerId` / `staffId`
- `createdAt` and `updatedAt` timestamps (stored as ISO-8601, displayed in `Asia/Kolkata`)
- `status`

## 2. Firestore Collections (18 Collections)

1. `users`: Role-based user accounts (`CUSTOMER`, `SUPPLIER_ADMIN`, `DELIVERY_STAFF`) with `supplierId`, `customerId`, or `staffId`.
2. `suppliers`: Water plant profile (`Ganga Pure Waters — Bhagalpur`), FSSAI demo license, unit price (`₹40`), deposit (`₹150`).
3. `serviceAreas`: Localities & pincodes served (10 Bhagalpur localities).
4. `deliverySlots`: `SLOT_MORNING`, `SLOT_AFTERNOON`, `SLOT_EVENING`.
5. `products`: `PROD-20L-RO` (20L Packaged RO Drinking Water Jar).
6. `customers`: Household/business profiles, mobile, address, locality, landmark, deposit paid.
7. `deliveryStaff`: Staff profiles, vehicle number, assigned Bhagalpur areas.
8. `orders`: One-time and subscription-generated orders with `deliveredFullJarIds[]` and `collectedEmptyJarIds[]`.
9. `orderItems`: Line-item breakdown per order.
10. `subscriptions`: Weekly plans (`cansPerDelivery`, `deliveryDays[]`, `slotId`, `weeklyAmount`, `status`).
11. `scheduledDeliveries`: Future delivery records generated for `Active` subscriptions only; deduplicated by `(subscriptionId, scheduledDate)`.
12. `payments`: Billing records with append-only `entries[]` array for partial payments.
13. `jars`: Physical 20L jar registry (`JAR-000001`+) with permanent opaque `qrToken` and current lifecycle `status`.
14. `jarTransactions`: Append-only ledger of every QR scan, assignment, handover, collection, check-in, and failed validation.
15. `jarAssignments`: Active/Completed assignment links between `jarId`, `orderId`, `staffId`, and `customerId`.
16. `inventory`: Plant stock summary derived from `jars` lifecycle states.
17. `notifications`: Customer/staff operational notifications.
18. `systemSettings`: Demo mode flag, `Asia/Kolkata` timezone, `INR` currency.

## 3. Security & Atomicity Rules
- `firestore.rules` enforces strict role isolation: customers only read their own records, delivery staff cannot read `payments` or admin settings, and `jarTransactions` is append-only (`allow update, delete: if false;`).
- `firestore.indexes.json` defines composite indexes for `(supplierId, deliveryDate)`, `(assignedStaffId, deliveryDate)`, `(supplierId, status)` on `jars`, and `(jarId, timestamp)` on `jarTransactions`.
