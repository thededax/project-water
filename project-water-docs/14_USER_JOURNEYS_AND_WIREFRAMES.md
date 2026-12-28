# 14 — User Journeys & Wireframes: Project Water

> **Document Metadata**
> - **Date:** 2026-12-28
> - **Author:** Agent 06 — UX Architect & Conversion Strategist
> - **Companion Doc:** [13_UX_ARCHITECTURE.md](file:///home/thededax/Documents/project%20water/project-water-docs/13_UX_ARCHITECTURE.md)
> - **Viewport Conventions:** Mobile wireframes designed at **`360px` width** (budget Android baseline); Desktop Supplier wireframes designed at **`1280px` width**. All `₹` amounts, counts, dates, and IDs use **`tabular-nums`**. Tap targets denoted `[>=48px]`.
> - **Brand Note:** `{BrandName}` = pending final customer-facing brand approval (prototype: *Organise Water*; internal codename: *Project Water*). `{SupplierName}` = pilot plant (demo: *Ganga Pure Waters*). All names/prices in wireframes are illustrative Bhagalpur pilot examples.

---

## PART A — END-TO-END USER JOURNEY DIAGRAMS (MERMAID)

### 1. Customer Journey (Guest Check → Onboarding → Order / Sub → Jar Return → Payment)

```mermaid
flowchart TD
    Start["Opens link (WhatsApp / QR / Browser)"] --> Land["/ Guest Landing: Price ₹40/jar, Deposit ₹150, Localities"]
    Land --> Check{"Locality serviceable?"}
    Check -->|No| Wait["Show honest notice + WhatsApp inquiry link"]
    Check -->|Yes| NeedAuth{"Signed in?"}

    NeedAuth -->|No| Auth["/login or /signup: Google 1-Tap OR Email/Password (NO SMS OTP)"]
    Auth --> Onboard["/onboarding: Address, Mandatory Landmark, Rider Phone"]
    NeedAuth -->|Yes| Home["/app Customer Home"]
    Onboard --> Home

    Home --> Path{"Customer Goal"}
    Path -->|Quick Repeat| OneTap["Pre-filled Order Confirm (1 tap to /app/order)"]
    Path -->|New Order| Order["/app/order: Qty, Date, Slot, Empty Return Count"]
    Path -->|Weekly Plan| SubNew["/app/subscriptions/new: Live Weekly ₹ + Deposit + Pause/Cancel Rules"]
    Path -->|Return Empty| Jars["/app/jars: Request Empty Pickup"]
    Path -->|Check Bill| Pay["/app/payments: Passbook entries[] + Cash/UPI status"]

    OneTap --> OrderSubmit["POST order (idempotency_key) → Button disabled while saving"]
    Order --> OrderSubmit
    OrderSubmit --> Track["/app/orders/:id Timeline + Rider tel:/wa.me/"]
    Track --> CancelCheck{"Pending & Cancel?"}
    CancelCheck -->|Yes| Cancelled["Cancel confirmed → No charge"]
    CancelCheck -->|No| Delivered["Rider scans full jar(s) + empty return → Delivered"]
    Delivered --> Pay

    SubNew --> SubManage["/app/subscriptions/:id: Pause / Skip / Edit Slot & Qty / Cancel"]
    SubManage --> Track
    Jars --> PickupQueued["Pickup request sent → Supplier sees in /supplier/notifications"]
```

---

### 2. Supplier Admin Daily Operations Journey

```mermaid
flowchart TD
    Open["/supplier Daily Ops Console (06:00 AM IST)"] --> Alerts["Check Action Needed Strip: Pending, Unassigned, Empty Pickups, Issues"]
    Alerts --> Mat["Click 'Materialize Subscriptions' for Today (idempotent server call)"]
    Mat --> Triage["/supplier/orders: Filter Pending → Check Landmark/Notes → Accept or Reject"]
    Triage --> Dispatch["/supplier/dispatch?date=today: Group by Morning / Afternoon / Evening"]
    Dispatch --> Assign["Assign Staff & Exact X / Y Available Jars (blocks over-assignment!)"]
    Assign --> Live["Monitor Today's Slot Counters (Required / Assigned / Delivered / Failed)"]

    Live --> IssueCheck{"Rider reported issue or failed drop?"}
    IssueCheck -->|Yes| Inbox["/supplier/notifications: Call customer / Reassign / Admin Exception Complete"]
    Inbox --> Live
    IssueCheck -->|No| EndDay["End-of-Day Reconciliation"]

    EndDay --> JarRec["/supplier/jars: Check-in Returned Empties → Inspect → Available OR Damaged/Missing"]
    EndDay --> PayRec["/supplier/payments: Verify Rider-Reported Cash / Manual UPI → Append Entry"]
    PayRec --> Share["Optional: Click wa.me/ Bill Reminder or Export CSV"]
```

---

### 3. Delivery Personnel Journey (Single-SPA Role View + Honest Offline Queue)

```mermaid
flowchart TD
    Start["/delivery Today's Run (Date-scoped KPIs + Persistent Offline Bar)"] --> Stop["Tap Next Stop → /delivery/orders/:id"]
    Stop --> ReadNote["Read Landmark & Delivery Instructions + Call (tel:) / WhatsApp (wa.me/)"]
    ReadNote --> StartBtn["Tap 'Start Delivery' (sets deliveryStartedAt)"]
    StartBtn --> ScanFull["/delivery/orders/:id/scan?mode=deliver (Continuous Camera OR Manual Jar ID)"]

    ScanFull --> Net1{"Online?"}
    Net1 -->|Yes| Valid1{"Server Validation"}
    Valid1 -->|SUCCESS| IncFull["Scanned X/Y incremented + vibrate + green banner"]
    Valid1 -->|FAIL: Wrong Cust / Unreg / Dup| LogFail["Red alert + sound/vibrate + logged to qr_scan_logs"]
    LogFail --> ScanFull
    Net1 -->|No| Queue1["Save to Offline Queue (idempotency_key) → Amber 'Saved Offline (NOT synced)'"]
    Queue1 --> IncFull

    IncFull --> AllDone{"All X/Y full jars scanned?"}
    AllDone -->|No| ScanFull
    AllDone -->|Yes| EmptyStep["Collect Empty Jars: QR Scan mode=collect OR Flag Damaged Sticker Count"]

    EmptyStep --> Outcome{"Delivery Outcome"}
    Outcome -->|Handed Over| PayStep["Record Payment State: Cash Collected / UPI Ref / Pay Later"]
    PayStep --> Complete["Complete Stop (Server Confirmed ✓ OR Pending Sync ◷)"]
    Outcome -->|Cannot Complete| FailSheet["Select Failed Reason + Note → Alert Supplier"]
    FailSheet --> Complete

    Complete --> Reconnect{"When signal returns"}
    Reconnect --> Sync["Auto/Manual Sync Offline Queue → Server validates each idempotency_key"]
    Sync --> Conflict{"Any server conflict?"}
    Conflict -->|Yes| Resolve["Red Banner → /delivery/profile Queue Manager → Retry or Flag Admin"]
    Conflict -->|No| Synced["Green toast: 'Synced with server at HH:MM'"]
```

---

### 4. Minimal Platform / Super Admin Journey (Pilot Readiness Boundary)

```mermaid
flowchart LR
    Pilot["Single-Supplier Pilot Launch"] --> Setup["Bootstrap Pilot Plant via D1 Migration + Wrangler"]
    Setup --> Check["/admin (SUPER_ADMIN only): Verify Plant Active & 14-digit FSSAI Status"]
    Check --> Health["Review /admin Audit Logs & Error Count (zero multi-vendor clutter)"]
    Health --> Gate{"Pilot Proven? (Retention + Unit Econ)"}
    Gate -->|No| Iterate["Refine Bhagalpur single-plant ops"]
    Gate -->|Yes — Post-Pilot| Multi["Unlock /admin/suppliers: Approve 2nd Bhagalpur Plant"]
```

---

## PART B — DETAILED ASCII / TEXT WIREFRAMES

---

### Wireframe 1: Guest Landing & Serviceability Check (`/`) — `360px` Mobile

```text
┌────────────────────────────────────┐
│ [PW] {BrandName}         [Sign In] │ 52px header
├────────────────────────────────────┤
│ Bhagalpur · 20L RO Water Delivery  │
│                                    │
│ Fresh 20L jars on your morning or  │
│ evening slot. Clear jar passbook.  │
│                                    │
│ ┌────────────────────────────────┐ │
│ │ ₹40 / 20L jar    Cash or UPI   │ │ tabular-nums
│ │ ₹150 deposit/jar (refundable)* │ │ zero drip pricing
│ │ Delivery fee: ₹0               │ │
│ └────────────────────────────────┘ │
│                                    │
│ Check your area in Bhagalpur       │
│ ┌────────────────────────────────┐ │
│ │ Select locality…            [v]│ │ 48px dropdown
│ └────────────────────────────────┘ │ (live serviceAreas)
│  ✓ Tilkamanjhi (812001) available! │
│    Slots: 7–10 AM · 12–3 PM · 5–8 PM
│                                    │
│ ┌────────────────────────────────┐ │
│ │       Order Water Now  [>=48px]│ │ primary solid btn
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │   See Weekly Plan Prices       │ │ secondary outline
│ └────────────────────────────────┘ │
│                                    │
│ Plant: {SupplierName}              │
│ FSSAI: [Verified # or Pending Demo]│ honest — no fake #
│ *No deposit if swapping empty jar. │
│                                    │
│ Need help? [WhatsApp Us (wa.me)]   │
│ ────────────────────────────────── │
│ Deposit, Refund & Cancel Policy    │ -> /policies
└────────────────────────────────────┘
```

### Wireframe 1B: Auth (`/login` & `/signup`) + Onboarding (`/onboarding`) — `360px`

```text
=== /login (NO SMS OTP, NO DEMO ROLE BUTTONS IN PROD) ===
┌────────────────────────────────────┐
│ [<]  Sign in to {BrandName}        │ 52px
├────────────────────────────────────┤
│                                    │
│ ┌────────────────────────────────┐ │
│ │ [G]  Continue with Google [48] │ │ Recommended 1-tap
│ └────────────────────────────────┘ │
│         Fastest on Android         │
│                                    │
│ ─────────────── or ─────────────── │
│                                    │
│ Email address                      │ <label htmlFor="email">
│ ┌────────────────────────────────┐ │
│ │ name@example.com               │ │ 48px
│ └────────────────────────────────┘ │
│ Password                           │ <label htmlFor="pw">
│ ┌────────────────────────────────┐ │
│ │ •••••••••••••           [Show] │ │ 48px
│ └────────────────────────────────┘ │
│                   Forgot password? │ -> /forgot-password
│                                    │
│ ┌────────────────────────────────┐ │
│ │            Sign In     [>=48px]│ │ disabled w/ spinner
│ └────────────────────────────────┘ │ while authenticating
│                                    │
│ New here?  Create account          │ -> /signup
│                                    │
│ Prefer WhatsApp?                   │
│ [Message {SupplierName} to order]  │ -> wa.me/91...
└────────────────────────────────────┘

=== /onboarding (First-time Google/Email user only — <30s) ===
┌────────────────────────────────────┐
│ Where should we deliver?           │ 52px
├────────────────────────────────────┤
│ Locality (pre-filled)              │
│ ┌────────────────────────────────┐ │
│ │ Adampur (812001)            [v]│ │ 48px
│ └────────────────────────────────┘ │
│ House / Flat / Shop & Street *     │
│ ┌────────────────────────────────┐ │
│ │ Flat 2B, Shanti Niketan Apts   │ │ 48px
│ └────────────────────────────────┘ │
│ Nearby Landmark * (helps rider)    │
│ ┌────────────────────────────────┐ │
│ │ Near Manik Sarkar Chowk, Blue  │ │ 48px
│ └────────────────────────────────┘ │
│ Mobile / WhatsApp Number *         │
│ ┌────────────────────────────────┐ │
│ │ +91  98765 43210               │ │ 48px, inputMode=tel
│ └────────────────────────────────┘ │
│ Only used by your delivery rider.  │
│ No OTP. No spam calls.             │
│                                    │
│ ┌────────────────────────────────┐ │
│ │     Save & Order Water  [48px] │ │ -> ?redirect=/app/order
│ └────────────────────────────────┘ │
└────────────────────────────────────┘
```

---

### Wireframe 2: Customer Home & Quick Repeat Order (`/app`) — `360px`

```text
┌────────────────────────────────────┐
│ Namaste, Rahul       [Bell(1)] [P] │ 52px (P=Profile)
│ Adampur · {SupplierName}           │
├────────────────────────────────────┤
│ ┌────────────────────────────────┐ │
│ │ REPEAT LAST ORDER              │ │ W1: <10s path!
│ │ 2 × 20L Jars · Morning 7–10 AM │ │ tabular-nums
│ │ Total: ₹80  (Cash / UPI)       │ │
│ │ ┌────────────────────────────┐ │ │
│ │ │  Order Again — ₹80  [48px] │ │ │ primary CTA
│ │ └────────────────────────────┘ │ │
│ └────────────────────────────────┘ │
│                                    │
│ ┌───────────────┬────────────────┐ │
│ │ JARS WITH YOU │ PENDING DUE    │ │ unified count!
│ │   2 jars      │    ₹120        │ │ tabular-nums
│ │ Dep: ₹300     │ [View Pay >]   │ │
│ └───────────────┴────────────────┘ │
│                                    │
│ TODAY / ACTIVE ORDER               │
│ ┌────────────────────────────────┐ │
│ │ #ORD-1008 · Out for Delivery   │ │ -> /app/orders/ORD-1008
│ │ 2 jars · Morning 7–10 AM       │ │
│ │ Rider: Ramesh Y.    [Call][WA] │ │ 44px icon btns
│ └────────────────────────────────┘ │
│                                    │
│ WEEKLY PLAN                        │
│ Mon, Thu · 2 jars · ₹160/wk        │
│ [Manage]   [Skip Next: Thu 31 Dec] │
│                                    │
│ Need help? [WhatsApp {Supplier}]   │
├────────────────────────────────────┤
│ Home  Order  Subs   Jars    Pay    │ 60px fixed bottom nav
│ [●]   [ ]    [ ]    [ ]     [ ]    │ >=44px each + safe area
└────────────────────────────────────┘
```

---

### Wireframe 3: Weekly Subscription Setup & Manage (`/app/subscriptions/new` & `/:subId`) — `360px`

```text
=== /app/subscriptions/new (CCPA 2023 Compliant — Zero Hidden Fees) ===
┌────────────────────────────────────┐
│ [<]  New Weekly Plan               │ 52px
├────────────────────────────────────┤
│ 20L Jars per delivery              │
│   [ − ]      2 jars       [ + ]    │ 48×48px steppers
│                                    │
│ Delivery days (pick 1 or more)     │
│ [Mon][Tue][Wed][Thu][Fri][Sat][Sun]│ 44×44px pills
│  ✓    ·    ·    ✓    ·    ·    ·   │ (border+check, not color only)
│                                    │
│ Delivery slot                      │
│ (●) Morning   7:00 AM – 10:00 AM   │ 48px radio rows
│ ( ) Afternoon 12:00 PM – 3:00 PM   │
│ ( ) Evening   5:00 PM – 8:00 PM    │
│                                    │
│ Start date: [ 29 Dec 2026 ]        │ native date picker
│                                    │
│ ┌────────────────────────────────┐ │
│ │ TRANSPARENT COST SUMMARY       │ │ tabular-nums
│ │ 2 jars × 2 days/wk × ₹40 = ₹160│ │
│ │ Delivery fee:               ₹0 │ │
│ │ Refundable deposit*:   ₹150/jar│ │
│ │ Payment: Cash or UPI (NO auto- │ │
│ │ debit or hidden renewals)      │ │
│ └────────────────────────────────┘ │
│ *Waived if you return empty jars.  │
│                                    │
│ Pause / Skip / Cancel rules:       │
│ • Skip/edit before 9 PM prev. day  │
│ • Pause anytime — zero fee         │
│ • Cancel in 2 taps anytime         │
│ [Read Deposit & Refund Policy]     │
│                                    │
│ ┌────────────────────────────────┐ │
│ │  Start Plan · ₹160/week [48px] │ │
│ └────────────────────────────────┘ │
└────────────────────────────────────┘

=== /app/subscriptions/:subId (Manage Plan) ===
┌────────────────────────────────────┐
│ [<]  Weekly Plan #SUB-004          │
├────────────────────────────────────┤
│ Status: [✓ Active]   ₹160 / week   │
│ 2 jars · Mon, Thu · Morning 7–10AM │
│ Next drop: Thu, 31 Dec 2026        │
│                                    │
│ ┌────────────────────────────────┐ │
│ │   Skip Thu, 31 Dec Only [48px] │ │ single-date skip
│ └────────────────────────────────┘ │
│ [ Edit Qty / Days / Slot ] [Pause] │ fixes missing slot edit!
│                                    │
│ UPCOMING SCHEDULED                 │
│ 31 Dec · Morning · 2 jars [Sched]  │
│ 04 Jan · Morning · 2 jars [Sched]  │
│ 07 Jan · Morning · 2 jars [Sched]  │
│ ────────────────────────────────── │
│ [Cancel This Plan]                 │ opens 2-tap confirm sheet
│ (Stops future drops; shows deposit │ with ZERO guilt-trip copy
│  return steps for your 2 jars.)    │
└────────────────────────────────────┘
```

---

### Wireframe 4: Order Tracking Detail (`/app/orders/:orderId`) — `360px`

```text
┌────────────────────────────────────┐
│ [<]  Order #ORD-1008               │ 52px
├────────────────────────────────────┤
│ Out for Delivery · Morning 7–10 AM │
│ Thu, 29 Dec 2026 · One-time        │
│                                    │
│ STATUS TIMELINE                    │
│  ● Placed            08:12 AM      │
│  ● Accepted          08:18 AM      │
│  ● Preparing         08:25 AM      │
│  ◉ Out for Delivery  08:40 AM      │ current (bold + icon)
│  ○ Delivered         —             │
│                                    │
│ ASSIGNED RIDER                     │
│ ┌────────────────────────────────┐ │
│ │ Ramesh Yadav · BR-10-ER-4412   │ │
│ │ [ Call Rider ]  [ WhatsApp ]   │ │ 48px tel: / wa.me/
│ └────────────────────────────────┘ │
│                                    │
│ ITEMS & JARS                       │
│ 2 × 20L RO Jar @ ₹40  =    ₹80     │ tabular-nums
│ Expected empty return:      2      │
│ Full jars scanned:  [1 of 2]       │
│  • JAR-000014 (verified 08:42 AM)  │
│                                    │
│ PAYMENT: Pending (Cash or UPI)     │
│ Delivery note: "Near blue gate"    │
│                                    │
│ [ Only shown if status=Pending: ]  │
│ [    Cancel Order     [>=48px]  ]  │
└────────────────────────────────────┘
```

---

### Wireframe 5: Empty Jar Return & Passbook (`/app/jars`) — `360px`

```text
┌────────────────────────────────────┐
│ My Water Jars          [Bell] [P]  │ 52px
├────────────────────────────────────┤
│ ┌──────────┬──────────┬──────────┐ │
│ │ WITH YOU │ AWAITING │ DEPOSIT  │ │ tabular-nums
│ │    2     │    1     │   ₹300   │ │ refundable clearly shown
│ └──────────┴──────────┴──────────┘ │
│ Full delivered total: 14 · Ret: 12 │
│                                    │
│ ┌────────────────────────────────┐ │
│ │  Request Empty Pickup  [48px]  │ │ NEW (was missing!)
│ └────────────────────────────────┘ │
│ (Mark empty jars so rider picks    │
│  them up on next slot or run.)     │
│                                    │
│ JARS IN YOUR CUSTODY (2)           │
│ ┌────────────────────────────────┐ │
│ │ JAR-000014                     │ │
│ │ Status: [● With You (Full)]    │ │
│ │ Delivered: 22 Dec · #ORD-1002  │ │
│ │ [ Mark Empty / Ready to Return]│ │ 44px btn
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ JAR-000019                     │ │
│ │ Status: [◷ Empty — Awaiting]   │ │
│ │ Requested: 28 Dec · Next drop  │ │
│ └────────────────────────────────┘ │
│                                    │
│ RECENT JAR HISTORY                 │
│ 22 Dec · Delivered JAR-000014      │
│ 22 Dec · Returned  JAR-000008      │
│ 15 Dec · Delivered JAR-000019      │
├────────────────────────────────────┤
│ Home  Order  Subs   Jars    Pay    │
│ [ ]   [ ]    [ ]    [●]     [ ]    │
└────────────────────────────────────┘
```

---

### Wireframe 6: Supplier Daily Ops Dashboard (`/supplier`) — `1280px` Desktop

> **Zero decorative fake charts.** Every counter is live from D1 and clicks through to its filtered operational table.

```text
┌───────────────────┬─────────────────────────────────────────────────────────────────┐
│ [PW] {BrandName}  │ Today: Thu, 29 Dec 2026      [Materialize Subs]  [Bell(1)] Admin│
│ {SupplierName}    ├─────────────────────────────────────────────────────────────────┤
│ ───────────────── │ ACTION NEEDED                                                   │
│ DAILY OPS         │ ┌──────────────┬──────────────┬──────────────┬────────────────┐ │
│ > Today           │ │ PENDING      │ UNASSIGNED   │ EMPTY PICKUP │ OPEN ISSUES    │ │
│   Orders      (3) │ │     3        │      2       │      1       │       1        │ │
│   Dispatch        │ │ [Review ->]  │ [Assign ->]  │ [View ->]    │ [Resolve ->]   │ │
│   Issues      (1) │ └──────────────┴──────────────┴──────────────┴────────────────┘ │
│ ACCOUNTS          │                                                                 │
│   Customers       │ TODAY'S DISPATCH BY SLOT (tabular-nums — 29 Dec ONLY)           │
│   Subscriptions   │ ┌────────────────┬──────────┬──────────┬───────────┬──────────┐ │
│   Payments        │ │ Slot           │ Required │ Assigned │ Delivered │ Pending  │ │
│ ASSETS            │ ├────────────────┼──────────┼──────────┼───────────┼──────────┤ │
│   Jars & QR       │ │ Morning 7–10AM │   28     │   24     │    14     │    14    │ │
│   Staff           │ │ Afternoon 12–3 │   12     │    8     │     0     │    12    │ │
│ SYSTEM            │ │ Evening 5–8 PM │   18     │    0     │     0     │    18    │ │
│   Settings        │ └────────────────┴──────────┴──────────┴───────────┴──────────┘ │
│                   │                                                                 │
│                   │ JAR RECONCILIATION (All 10 Statuses — Single Source of Truth)   │
│                   │ At Plant: 42 | Reserved: 8 | W/ Staff: 16 | W/ Cust (Full+Emp): │
│                   │ 34 | Ret. Check: 5 | Inspect: 3 | Damaged: 2 | Missing: 1       │
│                   │                                                                 │
│                   │ PASSBOOK BALANCES (Today & Outstanding — Real D1 Rows Only)     │
│                   │ Today Billed: ₹2,320 | Rider Cash (Pending Settle): ₹1,120      │
│                   │ UPI Logged:     ₹640 | Total Unpaid Balance:        ₹4,860      │
│                   │ Refundable Deposits Held: ₹18,450       [Go to Payments ->]     │
│                   │                                                                 │
│                   │ RECENT DISPATCH EXCEPTIONS                                      │
│                   │ • #ORD-1009 · Bhikhanpur · Premises Locked · Ramesh Y. [Handle] │
│ ───────────────── │                                                                 │
│ [Sign Out]        │                                                                 │
└───────────────────┴─────────────────────────────────────────────────────────────────┘
```

#### Wireframe 6B: Assign Staff & Jars Drawer (`/supplier/dispatch`) — Enforces `X / Y Required`

```text
┌─────────────────────────────────────────────┐
│ Assign #ORD-1005 · 2 × 20L Jars        [X]  │ aria-label="Close"
├─────────────────────────────────────────────┤
│ Customer: Amit Verma · Tilkamanjhi          │
│ Slot: Morning 7–10 AM · Note: "2nd floor"   │
│                                             │
│ 1. Delivery Staff *                         │
│ ┌─────────────────────────────────────────┐ │
│ │ Ramesh Yadav (4 jars in custody)     [v]│ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ 2. Select Available Jars:  2 / 2 required   │ BLOCKS picking 3!
│ [x] JAR-000021 (AVAILABLE_AT_PLANT)         │ (fixes ORD-1005 bug)
│ [x] JAR-000022 (AVAILABLE_AT_PLANT)         │
│ [ ] JAR-000023  (disabled — 2/2 reached)    │
│                                             │
│ ┌─────────────────────────────────────────┐ │
│ │   Confirm Assignment (2 Jars)   [48px]  │ │ stays 'Preparing' or
│ └─────────────────────────────────────────┘ │ 'Assigned' until Start
└─────────────────────────────────────────────┘
```

---

### Wireframe 7: Delivery Staff Run, Continuous QR Scan & Outcome — `360px` Mobile

#### 7A. Today's Run (`/delivery`)

```text
┌────────────────────────────────────┐
│ {BrandName} · Rider     [Q:2] [P]  │ Dark #0F172A header
│ Ramesh Yadav · Thu, 29 Dec         │ (Q:2 = offline queue)
├────────────────────────────────────┤
│ ◷ Offline — 2 actions saved on     │ Solid amber bar
│   phone (NOT synced yet)  [View]   │
├────────────────────────────────────┤
│ TODAY ONLY (29 Dec)                │ matches list below!
│  Total: 8  |  Left: 5  |  Done: 3  │ tabular-nums
├────────────────────────────────────┤
│ MORNING 7:00 – 10:00 AM            │
│ ┌────────────────────────────────┐ │
│ │ #ORD-1005 · 2 full · 2 empty   │ │
│ │ Amit Verma · Tilkamanjhi       │ │
│ │ "Near SBI ATM, 2nd floor gate" │ │ instructions VISIBLE!
│ │ [Call 98..21]  [Start & Scan]  │ │ 48px high-contrast btns
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ #ORD-1002 · 1 full · ◷ Offline │ │ honest amber badge!
│ │ Priya Singh · Adampur          │ │ (NOT green "Synced"!)
│ │ Saved offline at 08:41 AM      │ │
│ └────────────────────────────────┘ │
├────────────────────────────────────┤
│ Today    [SCAN]   Assigned History │ 64px thumb bottom nav
└────────────────────────────────────┘
```

#### 7B. Continuous QR Scanner (`/delivery/orders/:orderId/scan`)

```text
┌────────────────────────────────────┐
│ [<] #ORD-1005 · Amit V.      [X]   │
├────────────────────────────────────┤
│ ┌────────────────┬───────────────┐ │
│ │ [●] DELIVER    │ [ ] COLLECT   │ │ 48px mode toggle
│ │  FULL (1 / 2)  │  EMPTY (0/2)  │ │
│ └────────────────┴───────────────┘ │
│ ┌────────────────────────────────┐ │
│ │                                │ │ Camera stays ON for
│ │    [   QR Viewfinder   ]       │ │ continuous scanning!
│ │                                │ │ (1.2s dup cooldown)
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ ✓ VERIFIED: JAR-000021         │ │ role="status" / alert
│ │   Scan jar 2 of 2 next…        │ │ + vibrate feedback
│ └────────────────────────────────┘ │
│                                    │
│ Damaged sticker? Type Jar ID:      │ always visible fallback
│ ┌──────────────────────┬─────────┐ │
│ │ JAR-000022           │ [Check] │ │ 48px input + btn
│ └──────────────────────┴─────────┘ │
│                                    │
│ (If camera blocked: tap lock icon  │
│  in Chrome → Camera → Allow)       │
│                                    │
│ [Next: Collect Empty / Payment ->] │ enabled when 2/2
└────────────────────────────────────┘
```

#### 7C. Stop Completion: COD / UPI & Failed Delivery Sheet

```text
=== Complete Handover (#ORD-1005) ===
┌────────────────────────────────────┐
│ Full delivered:  2 / 2 jars (QR)   │
│ Empty collected: 1 QR + 1 noted*   │ *flagged for plant check
│                                    │
│ Payment due for order:  ₹80        │
│ ┌────────────────────────────────┐ │
│ │ (●) Cash Collected — ₹80       │ │ 48px radio cards
│ │ ( ) UPI Paid (mark ref below)  │ │
│ │ ( ) Pay Later (leave Unpaid)   │ │
│ └────────────────────────────────┘ │
│ UPI ref / note (optional):         │
│ ┌────────────────────────────────┐ │
│ │ e.g. last 4 digits / paid ₹50  │ │ 48px
│ └────────────────────────────────┘ │
│ *Tagged "Pending Plant Settlement" │ honest accounting!
│                                    │
│ ┌────────────────────────────────┐ │
│ │    Complete Delivery    [52px] │ │ primary emerald btn
│ └────────────────────────────────┘ │
│ [ Couldn't deliver? Report Issue ] │ -> opens sheet below
└────────────────────────────────────┘

=== Failed Delivery Reason Sheet ===
┌────────────────────────────────────┐
│ Why couldn't #ORD-1005 finish? [X] │
├────────────────────────────────────┤
│ ( ) Customer unavailable / no reply│ 48px options
│ ( ) Premises locked                │
│ ( ) Refused delivery               │
│ ( ) Wrong / unreachable address    │
│ ( ) Damaged jar — no spare         │
│ ( ) Payment issue                  │
│ ( ) Other                          │
│ Note (optional): [_______________] │
│ ┌────────────────────────────────┐ │
│ │ Submit & Notify Plant   [48px] │ │ -> supplier inbox +
│ └────────────────────────────────┘ │    optional wa.me/ link
└────────────────────────────────────┘
```

---

### Wireframe 8: Honest Offline Queue Manager (`/delivery/profile` section) — `360px`

```text
┌────────────────────────────────────┐
│ Offline Sync Queue (3 items)       │
├────────────────────────────────────┤
│ Status: ◷ Offline — waiting signal │
│ Do NOT clear browser data.         │
│                                    │
│ ┌────────────────────────────────┐ │
│ │ [◷ Pending] #ORD-1002          │ │
│ │ Deliver JAR-000013 · 08:41 AM  │ │
│ │ Cash ₹40 · Key: idemp_8f2a...  │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ [× Conflict] #ORD-1004         │ │ server rejected!
│ │ Collect JAR-000009 · 08:30 AM  │ │
│ │ Reason: Registered to another  │ │
│ │ customer on server.            │ │
│ │ [Retry]   [WA Admin w/ Details]│ │ 44px buttons
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ [✓ Synced] #ORD-1001 · 08:15AM │ │ server ACK only!
│ └────────────────────────────────┘ │
│                                    │
│ ┌────────────────────────────────┐ │
│ │      Sync Now (1 pending) [48] │ │ disabled if offline
│ └────────────────────────────────┘ │
└────────────────────────────────────┘
```

---

### Wireframe 9: Error, Loading & Actionable Empty States

```text
=== Route Error Boundary (Any Role) ===
┌────────────────────────────────────┐
│ Something went wrong               │
│ We could not load this screen.     │
│ Your saved offline actions are safe│ (reassuring & honest)
│                                    │
│ [   Reload Screen   ]  [ Go Home ] │ 48px
│ [ Report on WhatsApp (wa.me)     ] │
└────────────────────────────────────┘

=== Empty State: Customer Orders (/app/orders) ===
┌────────────────────────────────────┐
│ No orders yet                      │
│ Your first 20L RO jar is ₹40       │
│ (+₹150 refundable deposit if new). │
│                                    │
│ ┌────────────────────────────────┐ │
│ │       Order Water       [48px] │ │ single clear CTA
│ └────────────────────────────────┘ │
└────────────────────────────────────┘

=== Empty State: Supplier Notifications (/supplier/notifications) ===
┌────────────────────────────────────┐
│ All caught up                      │
│ No open delivery issues or pickup  │
│ requests from riders/customers.    │
│                                    │
│ [ View Today's Dispatch ]          │
└────────────────────────────────────┘

=== Loading Button State (Double-Submit Prevention) ===
┌────────────────────────────────────┐
│   [↻] Saving order…   (disabled)   │ ignores rapid double-tap
└────────────────────────────────────┘
```

---

## Cross-Check Against UX & Compliance Gates

| Gate | Covered In |
|---|---|
| Strict ₹0 auth (Google + Email/Pass, **no SMS OTP**) | WF 1B (`13` §5) |
| Guest serviceability & pricing before login | WF 1 (`13` §5.1) |
| Quick repeat order (`<10s`, W1) | WF 2 |
| Today's jar counts (`tabular-nums`, W2) | WF 2, WF 6, WF 7A |
| Empty jar return passbook & deposit clarity (W3, W4) | WF 5, WF 6, WF 7C |
| CCPA 2023 transparent weekly subscription (pause/skip/cancel) | WF 3 (`13` §6) |
| Same-SPA Delivery Staff, continuous QR + manual fallback, failed reasons | WF 7A–7C (`13` §7) |
| Honest offline queue (never falsely says "synced") | WF 7A, WF 8 (`13` §11.1) |
| Operational Supplier console (zero fake charts, `X / Y` assign guard) | WF 6, WF 6B (`13` §8) |
| Zero-cost `wa.me/` flows across all roles | WF 1, 1B, 2, 4, 8, 9 (`13` §12) |
