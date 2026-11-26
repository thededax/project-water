# Smart QR Jar Tracking Workflow

## 1. Permanent Jar Identity
Every physical 20L jar is registered with:
- **Unique Jar ID**: e.g., `JAR-000001`
- **Opaque QR Token**: e.g., `OWJ-BGP-000001-3B57` (contains **no** customer PII)
- **QR Labels**: Generated via `qrcode`, viewable, downloadable as PNG, and printable from the Supplier Admin Dashboard.

## 2. Strict Jar Lifecycle State Machine
```
AVAILABLE_AT_PLANT
  → RESERVED_FOR_DELIVERY
  → ASSIGNED_TO_DELIVERY_STAFF
  → WITH_CUSTOMER
  → EMPTY_AWAITING_COLLECTION
  → ASSIGNED_TO_DELIVERY_STAFF (collected empty, in staff custody)
  → RETURNED_TO_PLANT
  → UNDER_INSPECTION
  → AVAILABLE_AT_PLANT
```
Exception states: `DAMAGED`, `MISSING`, `RETIRED`.

## 3. Delivery Staff Verification Rules
- **Full Jar Delivery**: Verifies jar exists, belongs to the order's supplier, is not `DAMAGED`/`MISSING`/`RETIRED`, is not already scanned, is not `WITH_CUSTOMER` elsewhere, and is `ASSIGNED_TO_DELIVERY_STAFF` for the current staff & order.
- **Empty Jar Collection**: Verifies jar is `WITH_CUSTOMER` or `EMPTY_AWAITING_COLLECTION` and `currentCustomerId === order.customerId`. Moves jar to `ASSIGNED_TO_DELIVERY_STAFF` (staff custody) — **never** directly to `AVAILABLE_AT_PLANT` until checked in at the plant.
- **Rejected Scans**: `WRONG_CUSTOMER`, `UNREGISTERED_JAR`, `ALREADY_SCANNED`, `WRONG_SUPPLIER`, `DAMAGED_OR_MISSING`, `NOT_ASSIGNED_TO_DELIVERY` — logged as `VALIDATION_FAILED` in `jarTransactions` without mutating `jar.status`.
