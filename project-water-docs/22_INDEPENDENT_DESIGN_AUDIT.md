# 22 — Independent Design & AI-Slop Audit (Phase 8B)

- **Audit Date:** 2026-12-28 (workspace `pilot-mvp`)
- **Auditor:** Agent 08B (`design-auditor`) — Independent Design & AI-Slop Auditor
- **Rubric Used:** [`21_AI_SLOP_RESEARCH.md`](./21_AI_SLOP_RESEARCH.md) (25-point AI-slop rubric + 4 water-delivery hard gates = **58 pts max**)
- **Design Benchmark:** [`12_VISUAL_IDENTITY_AND_DESIGN_SYSTEM.md`](./12_VISUAL_IDENTITY_AND_DESIGN_SYSTEM.md) (Direction A: *Mineral Petrol & Porcelain*)
- **Source Files Audited:** `index.html`, `public/favicon.svg`, `src/index.css`, `src/config/brand.ts`, `src/App.tsx`, `src/utils/format.ts`, `src/components/*` (all 7 files), `src/pages/public/*` (`LandingPage.tsx`, `PoliciesPage.tsx`, `AuthPages.tsx`), `src/pages/dev/DemoSandboxPage.tsx`, `src/pages/customer/CustomerPortal.tsx`, `src/pages/delivery/DeliveryPortal.tsx`, `src/pages/supplier/SupplierPortal.tsx`, `src/hooks/useAuth.tsx`, and built `dist/`.
- **Source Changes Made:** **None** (read-only audit; only this report and screenshots in the auditor's artifact directory were created).

---

## 1. Executive Summary & Pilot Verdict

| Metric | Result |
|---|---|
| **Base 25-Point Rubric Score** | **43 / 50** (18× `2`, 7× `1`, 0× `0`) |
| **Water-Delivery Mandatory Checks (W1–W4)** | **5 / 8** (1× `2`, 3× `1`, 0× `0`) |
| **Total Score** | **48 / 58** |
| **Hard Gate Failures (`0` on 4\*, 6\*, 18–21, 23, W1–W4)** | **None (0 hard-gate zeros)** |
| **Pilot Release Gate (`≥ 48/58` + zero hard-gate `0`s)** | **PASSES AT THRESHOLD (Conditional Pass — Polish Recommended Before Field Pilot)** |
| **Background Servers Left Running** | **None** (temporary `wrangler pages dev` on `:8789` exited cleanly via `trap`) |

**Plain-language verdict:** The rebuilt *Organise Water* app genuinely **does not look like AI slop**. Zero gradients, zero glassmorphism, zero indigo in rendered UI, zero stock photos, zero droplet clichés, zero fake metrics, zero fabricated reviews, crisp *Indexed Vessel* brand mark, genuine `Plus Jakarta Sans` + `Hind` + `JetBrains Mono` typography, upfront `₹40` refill / `₹150` refundable deposit clarity, and honest `[DEMO/SEED]` + unconfigured-Firebase notices.

However, it clears the `48/58` pilot gate **right on the line** due to concrete, fixable **objective defects** (primarily **input border contrast `1.37:1`** vs WCAG 2.2 SC 1.4.11 `3:1`, **small touch targets** down to ~22px on `Dismiss`, **10 uncaught async action buttons** with zero `try/catch` UI error feedback, **missing `Profile` tab in mobile bottom nav**, and **omitted ₹150 deposit policy note in the Customer New Order modal**). Fixing the High and Medium items below will easily lift this app into the **54–56/58** range.

---

## 2. Verification Coverage & Screenshot Disclosure

| Route / Portal | Viewport(s) | Audit Method | Evidence Location |
|---|---|---|---|
| `/` (Landing + live D1 catalog) | `1280×800`, `390×844` | **LIVE rendered screenshot** (headless Chrome vs `wrangler pages dev dist --local`) | `landing-desktop-1280x800.png`, `landing-mobile-390x844.png` |
| `/policies` (CCPA 2023 terms) | `1280×800`, `390×844` | **LIVE rendered screenshot** | `policies-desktop-1280x800.png`, `policies-mobile-390x844.png` |
| `/login` | `1280×800`, `390×844` | **LIVE rendered screenshot** | `login-desktop-1280x800.png`, `login-mobile-390x844.png` |
| `/signup` | `1280×800`, `390×844` | **LIVE rendered screenshot** | `signup-desktop-1280x800.png`, `signup-mobile-390x844.png` |
| `/app/*` (CustomerPortal) | — | **Code-level audit (auth-gated)** — live Firebase Auth not configured in local env | `src/pages/customer/CustomerPortal.tsx` |
| `/delivery/*` (DeliveryPortal) | — | **Code-level audit (auth-gated)** — live Firebase Auth not configured in local env | `src/pages/delivery/DeliveryPortal.tsx` |
| `/supplier/*` (SupplierPortal) | — | **Code-level audit (auth-gated)** — live Firebase Auth not configured in local env | `src/pages/supplier/SupplierPortal.tsx` |
| `/forgot-password`, `/onboarding`, `/unauthorized` | — | **Code-level audit** | `src/pages/public/AuthPages.tsx` |

*Screenshot directory:* `/home/thededax/.gemini/antigravity/brain/ff89a349-34c3-4135-941d-881b196f14f3/` (8 PNG files, captured 2026-12-29 against `wrangler pages dev dist --ip 127.0.0.1 --port 8789 --local` serving live local D1 `SUP-BGP-01` catalog data). **No screenshots are claimed for auth-gated portals (`/app`, `/delivery`, `/supplier`).**

---

## 3. Complete 25-Point AI-Slop Rubric Scoring

*Scale: `0` = Fail, `1` = Partial, `2` = Pass. Bold items are **[HARD GATE]**.*

| # | Criterion | Class | Applies To | Score | Evidence / Notes |
|---|---|---|---|---|---|
| 1 | Generic hero layouts | Aesthetic / Efficiency | Landing, Customer | **2 / 2** | **Live screenshots:** Direct utility-first split showing `₹40` refill, `₹150` refundable deposit, Bhagalpur locality dropdown, live delivery slots, `Create Account`, and `Ask on WhatsApp` above the fold. No giant mockup or hero billboard bloat. |
| 2 | Repeated card grids | Usability / Hierarchy | All | **1 / 2** | Good restraint using `divide-y` lists and flat tables inside portals. **Deduction:** `LandingPage.tsx:196-215` wraps 3 short trust points in boxed cards; `CustomerPortal.tsx:306` uses a tight `grid-cols-3` card strip on 390px mobile; `SupplierPortal.tsx:432` renders every jar as a boxed grid card instead of a scannable table/list as inventory grows. |
| 3 | Excessive rounded corners | Aesthetic / Density | All | **2 / 2** | Controlled flat radii (`rounded-md` 6px controls, `rounded-lg` 8px cards, `rounded` 4px badges). Zero `rounded-2xl` / `rounded-3xl` / pill cards (`grep`: 0 hits). |
| 4 | Unnecessary gradients **\*** | **Hard Gate (a11y)\*** / Aesthetic | All | **2 / 2** | **Zero gradients** across active `src/` (`grep`: 0 hits) and all 8 live screenshots. Flat solid operational surfaces throughout. |
| 5 | Generic purple/blue AI palettes | Aesthetic / Brand | All | **1 / 2** | Rendered UI strictly uses Direction A *Mineral Petrol* (`#0C4A5B`), *Deep Slate* (`#1E3540`), *Porcelain* (`#F4F6F7`), and *Copper/Amber* (`#B45309`/`#92400E`). Zero indigo in `dist/assets/*.js`. **Deduction:** Dead legacy badge helpers in `src/utils/format.ts:97,124` still contain `bg-indigo-50 text-indigo-700 border-indigo-200`, causing Tailwind v4 to emit an unused `indigo` utility into `dist/assets/index-XZskc2Ns.css` (1 match). |
| 6 | Overused glassmorphism **\*** | **Hard Gate (a11y)\*** | All | **2 / 2** | **Zero `backdrop-blur`** or translucent glass fills (`grep`: 0 hits). All cards/modals/headers are solid opaque surfaces. *(Advisory: add `@media (prefers-reduced-transparency: reduce)` rule if translucency is ever introduced.)* |
| 7 | Default typography combinations | Aesthetic / Usability | All | **2 / 2** | `Plus Jakarta Sans` + `Hind` (Devanagari-ready) + `JetBrains Mono` loaded in `index.html:12` and wired in `src/index.css:18-19`. Visually verified sharp & distinct from default `Inter`. `tabular-nums` applied on ₹, counts, codes, and dates. |
| 8 | Generic stock photography | Trust / Usability | Landing, Customer | **2 / 2** | Zero stock photos, smiling models, or bottled-water banners. |
| 9 | Unnecessary water-drop illustrations | Aesthetic / Brand | All | **2 / 2** | Zero cartoon droplets, glossy splashes, or wave dividers. Uses minimal geometric *Indexed Vessel* SVG (`BrandMark.tsx`, `public/favicon.svg`) and uniform `lucide-react` icons. |
| 10 | Excessive decorative shapes | Usability / Noise | All | **2 / 2** | Zero floating orbs, mesh grids, sparkles, confetti, or emoji-as-UI-icons. |
| 11 | Inconsistent spacing | Usability | All | **1 / 2** | Clean 4px/8px grid overall. **Deduction:** (a) On `landing-mobile-390x844.png`, `Create Account →` and `Ask on WhatsApp` wrap into ragged, unequal-width stacked buttons (`flex-wrap` instead of full-width mobile stack). (b) 20+ labels use `text-[10px]`/`text-[11px]`, below Doc 12's `12px` minimum readable text floor (`CustomerPortal.tsx:218,566-578,708`, `DeliveryPortal.tsx:231`, `SupplierPortal.tsx:269-271,301,316,330,354,494,521`, `QrCodeDisplay.tsx:55,72-73`). |
| 12 | Repeated component structures | Usability / Hierarchy | Supplier, Admin, Customer | **2 / 2** | Each role gets a genuinely distinct workflow layout: Landing = utility + locality check; Customer = mobile passbook + bottom nav; Delivery = high-contrast `#1E3540` stop queue + QR scanner + offline queue; Supplier = desktop sidebar + live SQL chart + tabular verification/dispatch. |
| 13 | Vague marketing copy | Trust / Usability | Landing, Customer | **2 / 2** | Plain, concrete English everywhere (*"20L drinking water jars with transparent pricing and QR tracking"*, *"Cash or Verified UPI"*, *"Pause or Skip Anytime"*, *"unconfirmed collection report"*). Zero hype filler. |
| 14 | Artificial promotional claims | Trust / Compliance | Landing, Customer | **2 / 2** | Zero invented household counts, fake urgency, countdowns, or unverified purity claims. Transparently shows `Single-Plant Pilot • Bhagalpur, Bihar` and live DB `[DEMO/SEED]` label. |
| 15 | Unnecessary animated backgrounds | Performance / a11y | All | **2 / 2** | Zero animated backgrounds, shaders, or marquees (`grep`: 0 `animate-*` classes). Static calm UI. |
| 16 | Excessive GSAP animations | Performance / a11y | All | **2 / 2** | Zero GSAP, zero `transition-all`. `prefers-reduced-motion: reduce` enforced in `src/index.css:59-66`. |
| 17 | Meaningless hover interactions | Usability / Mobile | All | **2 / 2** | Hover styles only on interactive buttons/links/nav items; zero lift/glow on static cards; zero hover-only actions. |
| 18 | Fake dashboard metrics | **Hard Gate (Trust)** | Supplier, Admin | **2 / 2** | **Code-level audit (auth-gated):** `SupplierPortal.tsx:209-292` binds every KPI and the 7-day `weeklyOrderVolume` bar chart directly to live `GET /api/v1/admin/dashboard/overview` D1 queries. Zero hardcoded chart arrays. |
| 19 | Fake customer reviews | **Hard Gate (CCPA/BIS)** | Landing, Customer | **2 / 2** | Zero fabricated testimonials, avatars, or star ratings anywhere (live + code-level). |
| 20 | Buttons that do nothing | **Hard Gate (Functional)** | All | **1 / 2** | Every visible control is wired to a real API call/modal/route (zero dead stub buttons). **Deduction:** **10 async action buttons lack `try/catch` error handling** (`CustomerPortal.tsx:460,472,503,544,679`; `SupplierPortal.tsx:458,484,517,693,712`), producing silent unhandled promise rejections on network/API failure, and `AuthPages.tsx:291` swallows catalog fetch errors with `.catch(() => {})`. |
| 21 | Placeholder data shown as actual business data | **Hard Gate (Trust)** | All | **1 / 2** | Zero lorem ipsum, `$`, or US addresses. Local D1 seed clearly renders `Ganga Pure Waters — Bhagalpur [DEMO/SEED]` and `FSSAI: DEMO-10000000000000` (live screenshot verified). **Deduction:** `src/config/brand.ts:11` hardcodes `supportPhoneFallback: '+919800000000'` used in WhatsApp/Call links when catalog fetch fails or before load — risk of dialing a placeholder number if unconfigured. |
| 22 | Generic empty states | Usability / Activation | All | **1 / 2** | `CustomerPortal` and `DeliveryPortal` show helpful plain-English empty states. **Deduction:** `SupplierPortal.tsx` tabs (`orders`, `customers`, `jars`, `payments`, `staff`, `scanLogs`, `auditLogs`) render empty tables/grids with zero empty-state explanation or primary CTA when `length === 0`. |
| 23 | Poor mobile hierarchy | **Hard Gate (Usability)** | Customer, Staff (360–390px) | **1 / 2** | Live `390×844` screenshots (`/`, `/policies`, `/login`, `/signup`) confirm clean single-column layout, zero horizontal overflow, and `≥44px` primary CTAs. **Deduction (multiple real defects):** (a) All `<input>/<select>/<textarea>` use `border-border-hair` (`#D5DEE2` = **1.37:1** on `#FFFFFF`), failing WCAG 2.2 SC 1.4.11 (`≥3:1` UI border contrast). (b) `DeliveryPortal.tsx:231` `Dismiss` (`py-0.5`, ~22px) fails WCAG 2.2 SC 2.5.8 (`24×24px` min); secondary action buttons (`Skip`, `Mark read`, `Assign`, `Rotate QR`, `Pass QA`, `Review`, `Verify`, `Reject`) are ~24–28px tall. (c) Delivery Staff buttons use `tap-target` (`44px`) rather than Doc 12's `48px` (`tap-target-lg`). (d) `CustomerPortal.tsx:699` slices mobile bottom nav to `navItems.slice(0, 5)`, **dropping `Profile`** (only reachable via the top-right Bell icon labeled `"Notifications"`). |
| 24 | Unnecessary onboarding steps | Efficiency / Drop-off | Customer, Staff | **2 / 2** | Zero swipe carousels, zero forced opt-ins, upfront pricing before signup, clean 2-step onboarding (Auth → Delivery details w/ landmark). *(Minor polish: add `"Continue with Google"` parity to `SignupPage`.)* |
| 25 | Lack of brand & product identity | Brand / Trust | All | **2 / 2** | Unmistakably a Bhagalpur 20L drinking water & smart-jar supply service: *Indexed Vessel* mark, Direction A Mineral Petrol palette, QR custody states, append-only deposit ledger, UPI UTR verification, FSSAI slot, locality checker, WhatsApp/`tel:`. |

**Base Subtotal: `43 / 50`**

---

## 4. Water-Delivery Mandatory Workflow Checks (**Hard Gates**)

| ID | Workflow Check | Applies To | Score | Evidence / Reasoning |
|---|---|---|---|---|
| **W1** | **Quick Repeat Order** | Customer | **1 / 2** | **Code-level audit (auth-gated):** `CustomerPortal.tsx:287-294` surfaces a `tap-target-lg` `Order Water` CTA directly on Home (<10s path). **Deduction:** No true 1-tap `"Repeat Last Order"` shortcut prefilled with last quantity/slot, and modal uses raw `<input type="number">` instead of `44px` `− / +` stepper buttons. |
| **W2** | **Today's Jar Count Clarity** | Customer, Supplier, Staff | **1 / 2** | **Code-level audit (auth-gated):** Per-stop `Full scanned: X / Y • Empty collected: Z` is clear in `DeliveryPortal.tsx:270-272`, and `SupplierPortal.tsx:242-248` displays `Orders Today` + `Cans Delivered Today`. **Deduction:** Delivery Staff top summary shows `Assigned Stops / Jars In Custody / Pending Sync` rather than route-wide today's `Required / Scanned / Pending` full jars; Supplier Overview omits `Pending Cans Today` beside `Delivered Today`. |
| **W3** | **Empty Jar Return Clarity** | Customer, Supplier, Staff | **2 / 2** | **Code-level audit (auth-gated):** Clean reverse-logistics separation across all roles: Customer `Jars` tab splits `activeFull` vs `emptyAwaiting` with per-jar `Request Empty Pickup` (`CustomerPortal.tsx:524-557`); Delivery distinguishes `Jars In Custody`, `Scan Full`, and `Collect Empty` (`DeliveryPortal.tsx:196-199,311-333`); Supplier enforces explicit QA transitions (`Pass QA` for `UNDER_INSPECTION`, `SupplierPortal.tsx:455-467`). Deposit ledger stays cleanly append-only and separate. |
| **W4** | **₹ Pricing & Deposit Clarity** | Landing, Customer, Supplier | **1 / 2** | **Live (`/` & `/policies`) + code-level (`/app`, `/supplier`):** `landing-desktop-1280x800.png` displays `₹40` refill and `₹150` refundable deposit separately upfront; Customer `Payments` separates `Deposit Held`, `Outstanding`, `Credit`; UPI UTR & rider collection reports stay honestly `Pending Verification`. **Deduction:** `CustomerPortal.tsx:741-743` (`Order 20L Water Jars` modal) shows `Total payable: ₹80` **without reminding the customer of the separate ₹150/jar refundable security deposit rule** when requesting additional jars beyond held deposit. Also `DeliveryPortal` collection report modal (`lines 385-415`) omits the order's remaining due `₹` amount. |

**Water-Delivery Subtotal: `5 / 8`**
**GRAND TOTAL: `48 / 58`**

---

## 5. Mathematical WCAG 2.2 AA Contrast Audit (Actual `src/index.css` Tokens)

Computed with W3C relative luminance formula against the exact hex tokens shipped in `src/index.css` and `src/components/*`:

| Foreground / Element | Bg | Ratio | WCAG 2.2 Result |
|---|---|---|---|
| `ink #111C22` on `surface #FFFFFF` | `#FFFFFF` | **17.31 : 1** | AAA (PASS) |
| `ink #111C22` on `porcelain #F4F6F7` | `#F4F6F7` | **15.97 : 1** | AAA (PASS) |
| `ink-muted #4A5B65` on `surface #FFFFFF` | `#FFFFFF` | **7.06 : 1** | AAA (PASS) |
| `ink-muted #4A5B65` on `porcelain #F4F6F7` | `#F4F6F7` | **6.51 : 1** | AA (PASS) |
| `ink-muted #4A5B65` on `petrol-light #E6F0F3` | `#E6F0F3` | **6.09 : 1** | AA (PASS) |
| `#FFFFFF` on `petrol #0C4A5B` | `#0C4A5B` | **9.78 : 1** | AAA (PASS) |
| `#FFFFFF` on `petrol-dark #083542` | `#083542` | **13.14 : 1** | AAA (PASS) |
| `petrol #0C4A5B` on `petrol-light #E6F0F3` | `#E6F0F3` | **8.44 : 1** | AAA (PASS) |
| `#FFFFFF` on `slate-deep #1E3540` | `#1E3540` | **12.82 : 1** | AAA (PASS) |
| `amber-text #92400E` on `amber-soft #FEF3C7` | `#FEF3C7` | **6.37 : 1** | AA (PASS) |
| `#FFFFFF` on `amber-solid #B45309` | `#B45309` | **5.02 : 1** | AA (PASS) |
| `emerald-800 #065F46` on `emerald-50 #ECFDF5` | `#ECFDF5` | **7.29 : 1** | AAA (PASS) |
| `sky-900 #0C4A6E` on `sky-50 #F0F9FF` | `#F0F9FF` | **8.87 : 1** | AAA (PASS) |
| `rose-800 #9F1239` on `rose-50 #FFF1F2` | `#FFF1F2` | **7.30 : 1** | AAA (PASS) |
| **`border-hair #D5DEE2` on `#FFFFFF` (inputs/selects)** | `#FFFFFF` | **1.37 : 1** | **FAIL (SC 1.4.11 requires ≥ 3:1!)** |
| **`border-hair #D5DEE2` on `#F4F6F7`** | `#F4F6F7` | **1.26 : 1** | **FAIL (if interactive border)** |
| **`amber-300 #FCD34D` on `amber-soft #FEF3C7`** | `#FEF3C7` | **1.29 : 1** | Decorative border (noticeable faintness) |
| **`border-amber-500 #F59E0B` on `amber-soft #FEF3C7`** | `#FEF3C7` | **1.93 : 1** | **FAIL (SC 1.4.11 on `Dismiss` button border)** |
| **Disabled `bg-petrol` @ `opacity-50` (`#86A4AD`), white text** | `#86A4AD` | **2.65 : 1** | Exempt under SC 1.4.3, visually washed out *(Doc 12 specifies `#556670` on `#E2E8EC` = **4.82:1**)* |
| **Favicon/dark-mark `#F59E0B` on `#0C4A5B`** | `#0C4A5B` | **4.56 : 1** | AA (PASS) |
| **Doc 12 reference `#647984` input border on `#FFFFFF`** | `#FFFFFF` | **4.56 : 1** | AA (PASS — missing from `src/index.css`) |

*Minor token drift note:* `src/index.css` uses `#4A5B65` (vs Doc 12 `#465863`), `#E6F0F3` (vs `#E3F0F3`), `#D5DEE2` (vs `#C7D3D9`), and completely omits `--color-line-input: #647984` and `--color-disabled-bg/#E2E8EC` + `--color-disabled-text/#556670`.

---

## 6. Prioritized Findings Register

| ID | Screen / Component | Actual Problem | Severity | Class | Evidence | Recommended Fix |
|---|---|---|---|---|---|---|
| **DA-01** | All forms (`AuthPages`, `CustomerPortal`, `DeliveryPortal`, `SupplierPortal`, `QrScannerModal`) | Every `<input>`, `<select>`, and `<textarea>` uses `border-border-hair` (`#D5DEE2` = **1.37:1** on white) instead of Doc 12's `#647984` (**4.56:1**). Input boundaries are visually faint on budget LCDs in bright sunlight. | **High** | **Objective (WCAG 2.2 SC 1.4.11)** | Live screenshots `landing-desktop-1280x800.png`, `login-desktop-1280x800.png`; `src/index.css:16` | Add `--color-line-input: #647984;` to `src/index.css` `@theme` and switch all interactive inputs/selects/textareas to `border-line-input`. |
| **DA-02** | `CustomerPortal.tsx`, `SupplierPortal.tsx` | 10 async button `onClick` handlers call `api.*` or `downloadCsv` with zero `try/catch`, producing silent unhandled promise rejections instead of visible inline error alerts. | **High** | **Objective (Functional / Trust)** | `CustomerPortal.tsx:460,472,503,544,679`; `SupplierPortal.tsx:458,484,517,693,712` | Wrap every async click handler in `try { ... } catch (err) { setError(...) }` (with disabled/loading state to prevent double-clicks). |
| **DA-03** | `DeliveryPortal.tsx:231` (+ secondary actions across portals) | Offline queue `Dismiss` button (`px-2 py-0.5 text-[11px]`, ~22px tall) fails **WCAG 2.2 SC 2.5.8 (24×24px min)** and its `border-amber-500` on `amber-soft` is `1.93:1`. Inline actions (`Skip`, `Mark read`, `Assign`, `Rotate QR`, `Pass QA`, `Review`, `Verify`, `Reject`) are ~24–28px instead of `44px`. Delivery Staff primary actions use `44px` instead of Doc 12's `48px` (`tap-target-lg`). | **High** | **Objective (WCAG 2.2 SC 2.5.8 / Usability)** | `DeliveryPortal.tsx:231,278-367`; `CustomerPortal.tsx:508,683`; `SupplierPortal.tsx:330,451,463,521,647,699,720` | Add `tap-target` (`min-h-[44px] min-w-[44px]`) to all interactive buttons; upgrade Delivery Staff action buttons to `tap-target-lg` (`48px`); darken `Dismiss` border to `border-amber-text`. |
| **DA-04** | `CustomerPortal.tsx:699-717` | Mobile bottom navigation renders `navItems.slice(0, 5)`, **omitting `Profile` completely**. Mobile customers can only reach address/profile settings by tapping the top-right Bell icon (`aria-label="Notifications"`). | **High** | **Objective (Usability / Navigation)** | `CustomerPortal.tsx:192-199,210-216,699` | Include `Profile` explicitly (e.g., 5-item bar `Home / Orders / Schedule / Jars / Profile` with `Payments` tab linked from Home Due Balance, OR add a dedicated user avatar/profile button in the header distinct from the Notifications bell). |
| **DA-05** | `CustomerPortal.tsx:741-743` & `DeliveryPortal.tsx:385-415` | Customer New Order modal shows `Total payable: ₹80` without mentioning the separate refundable `₹150/jar` deposit policy for extra/new jars. Rider collection report modal omits the order's remaining due `₹` amount. | **Medium** | **Objective (CCPA / W4 Clarity)** | `CustomerPortal.tsx:741-743`; `DeliveryPortal.tsx:385-415` | Add a clear 1-line note in the Order modal showing per-jar refill price (`qty × ₹40`) and separate refundable deposit policy (`₹150/jar` if additional jar issued). Display `Order Due: ₹X` inside the rider report modal. |
| **DA-06** | `src/utils/format.ts:97,124` | Unused legacy badge helpers still contain `bg-indigo-50 text-indigo-700 border-indigo-200`, causing Tailwind v4 to emit an unused indigo utility into `dist/assets/index-XZskc2Ns.css`. | **Medium** | **Objective (Hygiene / Brand)** | `src/utils/format.ts:89-135`; `dist/assets/index-XZskc2Ns.css` (1 match) | Remove unused `orderStatusBadgeClass`, `paymentStatusBadgeClass`, and `jarStatusBadgeClass` (superseded by `StatusBadge.tsx`). |
| **DA-07** | `AuthPages.tsx:291` & `AuthPages.tsx:142-213` | `OnboardingPage` swallows catalog errors silently (`.catch(() => {})`), leaving the locality `<select>` empty with no error cue. `SignupPage` omits `"Continue with Google"` parity with `LoginPage`. | **Medium** | **Objective (Reliability / UX)** | `src/pages/public/AuthPages.tsx:142-213,291` | Show an inline alert with Retry if catalog fetch fails during onboarding; add `"Continue with Google"` on `SignupPage` (with clean monochrome/official Google mark). |
| **DA-08** | `src/config/brand.ts:11` & `DeliveryPortal.tsx:254` | Hardcoded `supportPhoneFallback: '+919800000000'` risks generating clickable `wa.me`/`tel:` links to a placeholder number if catalog fails. `DeliveryPortal.tsx:254` hardcodes `", Bhagalpur"` in address text. | **Medium** | **Objective (Trust / Multi-City Readiness)** | `src/config/brand.ts:11`; `DeliveryPortal.tsx:254`; `LandingPage.tsx:33` | Only render WhatsApp/Call links when a real server-supplied `supplier.phone` is present (or show "Support contact unavailable"). Pull city dynamically from `profile?.supplier?.city`. |
| **DA-09** | `SupplierPortal.tsx` (empty states & missing actions) | `orders`, `customers`, `jars`, `payments`, `staff`, `scanLogs`, `auditLogs` render blank tables/grids with no empty state message/CTA when empty. Destructive actions (`Cancel Pending Order`, `Cancel Subscription`, `Rotate QR`) execute on 1 click with no confirmation modal. Also missing Admin `Subscriptions` tab & `Add Staff` modal (even though `api.adminCreateStaff` exists). | **Medium** | **Objective (Usability / Safety)** | `SupplierPortal.tsx:296-617`; `CustomerPortal.tsx:403,471` | Add crisp empty-state rows/cards with a single CTA; require `<Modal>` confirmation before cancelling orders/subscriptions or rotating printed QR stickers; expose Subscriptions/Scheduled view and Add Staff UI for Supplier Admin. |
| **DA-10** | `LandingPage.tsx:103-120` (mobile) | On `390×844` mobile, `Create Account →` and `Ask on WhatsApp` wrap into ragged, unequal-width left-aligned buttons. | **Low** | **Subjective / Polish** | Live screenshot `landing-mobile-390x844.png` | Use `flex flex-col sm:flex-row gap-3` with `w-full sm:w-auto` on both buttons for clean visual balance on phones. |
| **DA-11** | `AuthPages.tsx:90,129,203,261` | Disabled primary buttons use `opacity-50` over `bg-petrol` (`#86A4AD` with `#FFFFFF` = **2.65:1**), looking washed out instead of using Doc 12's explicit `--color-disabled-bg: #E2E8EC` / `--color-disabled-text: #556670` (**4.82:1**). | **Low** | **Objective (Polish / Doc 12 Alignment)** | Live screenshots `login-desktop-1280x800.png`, `signup-desktop-1280x800.png` | Define `--color-disabled-bg` and `--color-disabled-text` in `src/index.css` and apply `disabled:bg-disabled-bg disabled:text-disabled-text`. |
| **DA-12** | Micro-text (`text-[10px]`/`text-[11px]`) & `QrCodeDisplay.tsx:72` | 20+ labels render at `10–11px` (below Doc 12's `12px` floor). `QrCodeDisplay.tsx:72` prints the full opaque `OW1_...` token string on the printable label face, creating visual noise next to the clean `JAR-XXXXXX` code. | **Low** | **Subjective / Print & Legibility** | `CustomerPortal.tsx:218,566-578,708`; `QrCodeDisplay.tsx:55,72-73` | Raise readable UI captions/headers to `text-xs` (`12px`); keep `jarId` (`label_code`) prominent on stickers and omit raw `OW1_...` text from the label face (the QR matrix already encodes it). |
| **DA-13** | `CustomerPortal.tsx:306,723` & `DeliveryPortal.tsx:191` & `SupplierPortal.tsx:240` | Minor workflow polish: (a) 1-tap `"Repeat Last Order"` + `− / +` `44px` qty stepper on Customer Home/Modal; (b) route-level `Required / Scanned / Pending` full-jar KPI on Delivery Staff top strip; (c) compact 2-col KPI layout on `<400px` mobile instead of tight `grid-cols-3`; (d) hide raw `q.code.slice(0,14)` token prefix in `DeliveryPortal.tsx:223` offline list. | **Low** | **Subjective / Product Fit (W1/W2)** | `CustomerPortal.tsx:287,306,723`; `DeliveryPortal.tsx:191,223` | Implement during Phase 9 polish to bring W1 & W2 to `2/2` and total score to `≥ 54/58`. |
| **DA-14** | `src/pages/public/LandingPage.tsx:196-215` & `AuthPages.tsx:16-36` | Minor polish: 3 bottom trust points on `/` could be clean borderless columns on Porcelain/Surface to reduce card count; `LoginPage` / `SignupPage` can include an explicit `"← Back to home"` link below the brand mark. | **Low** | **Subjective Aesthetic** | Live screenshots `landing-desktop-1280x800.png`, `login-desktop-1280x800.png` | Optional cleanup during Phase 9. |

---

## 7. Quick Pre-Pilot Visual Remediation Checklist (Fastest Path from `48/58` → `56/58`)

1. Add `--color-line-input: #647984`, `--color-disabled-bg: #E2E8EC`, `--color-disabled-text: #556670` to `src/index.css`; swap all input/select/textarea borders from `border-border-hair` to `border-line-input`. *(Fixes DA-01, DA-11)*
2. Wrap all 10 bare async click handlers in `try/catch` + surface errors in `role="alert"`; surface catalog error in `OnboardingPage`. *(Fixes DA-02, DA-07)*
3. Enforce `min-h-[44px]` on all inline action buttons (`Dismiss`, `Skip`, `Mark read`, `Assign`, `Rotate QR`, `Pass QA`, `Review`, `Verify`, `Reject`) and `48px` on Delivery Staff primary actions. *(Fixes DA-03)*
4. Make `Profile` directly reachable from Customer mobile navigation (distinct from the Notifications bell). *(Fixes DA-04)*
5. Add separate refundable `₹150/jar` deposit note in Customer New Order modal and `Order Due` display in Rider Collection Report modal. *(Fixes DA-05)*
6. Delete dead `indigo` badge helpers from `src/utils/format.ts:89-135` and rebuild CSS. *(Fixes DA-06)*
7. Replace hardcoded `'+919800000000'` fallback with server-only phone guard; add empty states + confirmation modals in Supplier/Customer portals. *(Fixes DA-08, DA-09)*
8. Stack mobile landing buttons full-width (`flex-col sm:flex-row`) and add 1-tap Repeat Order + route-wide `Required/Scanned/Pending` KPI strip. *(Fixes DA-10, DA-13)*

---

## 8. Final Verdict

- **Score:** **48 / 58** (Base `43/50` + Water-Delivery Hard Gates `5/8`)
- **Hard Gates:** **PASS** (zero `0` scores on `4*`, `6*`, `18–21`, `23`, `W1–W4`)
- **Visual Identity & Anti-Slop Quality:** **Strong Pass** — unmistakably Bhagalpur 20L water utility infrastructure, zero AI-slop clichés, honest `[DEMO/SEED]` & Firebase setup states.
- **Pilot Recommendation:** **Conditional Visual Go** — safe to proceed to live Firebase staging test, **fix DA-01 through DA-06 before real Bhagalpur customer/rider field rollout**.
