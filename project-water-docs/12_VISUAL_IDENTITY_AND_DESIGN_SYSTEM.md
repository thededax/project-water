# 12 — Visual Identity & Design System

> **Document Metadata**
> - **Date:** 2026-12-28
> - **Author:** Agent 05 — Brand Strategist & Creative Director
> - **Working Name in Visual Concepts:** `JalKram` *(जलक्रम — provisional shortlist #1, subject to Parent approval; zero changes made to `src/`)*
> - **Demo Implementation:** Static HTML/CSS/SVG previews live under [brand-concepts/](./brand-concepts/index.html)
> - **AI-Slop Guardrail Compliance:** Engineered specifically against every hard gate in [21_AI_SLOP_RESEARCH.md](./21_AI_SLOP_RESEARCH.md) — **zero purple/indigo gradients, zero glassmorphism, zero glossy water-drop clichés, solid flat operational surfaces, `tabular-nums`, WCAG 2.2 AA contrast verified mathematically, 44–48px mobile tap targets.**

---

## 1. Visual Design Principles (Operational Utility First)

1. **Flat & Solid Like a Clean Passbook:** Surfaces are opaque (`#FFFFFF` on `#F4F6F7`) separated by crisp `1px` structural hairlines — inspired by Stripe Dashboard / Shopify Polaris / GOV.UK utility clarity, not SaaS hype landing pages.
2. **High Sunlight Contrast (Bhagalpur Field Reality):** Delivery riders scan jars outside apartment gates and e-rickshaws under bright Bihar sun on budget LCD Android phones. Dark petrol chrome (`#1E3540`), crisp near-black ink (`#111C22`), and thick readable status pills survive glare.
3. **Honest Hierarchy Without Card-itis:** Use whitespace, `1px` dividers, bold tabular numerals, and left-accent status stripes — do not nest cards inside cards inside bento boxes.
4. **Disciplined Accent Usage:** Primary Mineral Petrol (`#0C4A5B`) drives *primary actions and brand identity*. Warm Amber (`#B45309` / `#92400E` text) is reserved *strictly* for pending money, unreturned jars, or attention cues — never decoration.
5. **Respect User Preferences:** Honor `prefers-reduced-motion: reduce` (max ≤200ms state transitions; zero decorative loops/GSAP inside app screens) and `prefers-reduced-transparency: reduce`.

---

## 2. Logo System (3 Minimal Geometric Concepts — Zero Droplet Clichés)

All 3 marks are drawn on strict integer **`64×64` grids** so strokes stay sharp at **16px favicon**, **60mm waterproof thermal jar stickers**, and **e-rickshaw vinyl side decals**.

| Concept | File | Visual Structure | Strengths | Risks / Tradeoff | Recommendation |
|---|---|---|---|---|---|
| **Concept 1 — The Indexed Vessel** ⭐ | [`logo-concept-1-vessel.svg`](./brand-concepts/assets/logo-concept-1-vessel.svg) | Clean geometric silhouette of a **20L polycarbonate jar** (cap + neck + shoulder + flat body) enclosing **two passbook/level bars + verification notch** | Instantly reads as *20L drinking water + ledger* with zero language barrier (works for Hindi & low-literacy riders); unmistakable even at 16px; avoids cartoon droplet cliché | Slightly taller aspect ratio — keep horizontal lockup balanced | **RECOMMENDED** |
| **Concept 2 — The Return Loop** | [`logo-concept-2-loop.svg`](./brand-concepts/assets/logo-concept-2-loop.svg) | Two interlocking 90° geometric exchange arrows encircling a central amber level bar | Strongly communicates *full delivered ↔ empty returned* closed loop; bold industrial symmetry | Less obviously "water/20L jar" without the wordmark beside it (could look like logistics/recycling) | Strong runner-up |
| **Concept 3 — The Water Seal Grid** | [`logo-concept-3-seal.svg`](./brand-concepts/assets/logo-concept-3-seal.svg) | Three QR-style alignment squares + three stepped water-level bars in the bottom-right quadrant | Directly signals **QR-verified custody & authenticity**; modern hardware feel | Slightly denser at 16px favicon size; visually close to a generic QR scanner icon | Best as secondary QR sticker badge |

### Variants Generated for Recommended Concept 1
| Variant | File | Intended Use |
|---|---|---|
| **Primary Mark (Icon only)** | [`logo-concept-1-vessel.svg`](./brand-concepts/assets/logo-concept-1-vessel.svg) | App icon, jar cap seal, delivery uniform pocket patch |
| **Horizontal Lockup — Light** | [`logo-concept-1-light.svg`](./brand-concepts/assets/logo-concept-1-light.svg) | Customer header, PDF bills, WhatsApp header, white e-rickshaw panel |
| **Horizontal Lockup — Dark** | [`logo-concept-1-dark.svg`](./brand-concepts/assets/logo-concept-1-dark.svg) | Delivery Staff dark header (`#1E3540`), Supplier sidebar header, dark signage |
| **Monochrome (1-Color)** | [`logo-concept-1-mono.svg`](./brand-concepts/assets/logo-concept-1-mono.svg) | **Thermal B&W waterproof 20L jar QR stickers**, rubber stamps, paper challans |
| **Favicon (`32×32` → `16px`)** | [`favicon-concept-1.svg`](./brand-concepts/assets/favicon-concept-1.svg) | Browser tab, PWA home-screen shortcut icon (thickened strokes for 16px legibility) |

### Clear Space & Minimum Size Rules
- **Clear space:** Minimum padding around the mark equal to **`1×` cap width** on all four sides.
- **Minimum size:** Mark `16px` digital (use favicon variant below `24px`); `12mm` physical print on waterproof jar stickers.
- **Never:** Add drop shadows, bevels, glossy water reflections, rainbow/indigo gradients, or stretch the aspect ratio.

---

## 3. Colour Direction Evaluation (3 Directions + Mathematical WCAG 2.2 AA Audit)

All contrast ratios below were **computed mathematically** using the W3C relative luminance formula ($L = 0.2126R + 0.7152G + 0.0722B$, ratio = $(L_1+0.05)/(L_2+0.05)$).

### Comparison Overview

| Direction | Palette Mood | Primary / Accent / Bg | Emotional Fit for Bhagalpur | Operational Clarity | Decision |
|---|---|---|---|---|---|
| **A. Trust & Freshness** *(Mineral Petrol & Porcelain)* | Clean RO plant steel + crisp laboratory porcelain + warm copper attention tag | `#0C4A5B` / `#B45309` / `#F4F6F7` | **High** — feels unmistakably clean, calm, honest, and water-native without cartoon cyan or AI indigo | **Highest** — Petrol primary clearly separates from green Success, amber Warning, and red Error | **RECOMMENDED** |
| **B. Local & Approachable** *(Terracotta Earth & River Blue)* | Matka clay warmth + Ganga river slate | `#1D4E68` / `#B83B0A` / `#F8F5F0` | **High** — culturally warm & grounded for households | **Medium** — terracotta accent visually competes with Warning/Error badges on dense supplier tables | Runner-up |
| **C. Modern Essential** *(Graphite & Utility Cobalt)* | Industrial Stripe/GOV.UK clarity | `#123B7A` / `#0F766E` / `#F6F7F8` | **Medium** — crisp and serious, but slightly cold/fintech-like for home drinking water | **High** — great table legibility, but cobalt sits closer to typical tech templates | Runner-up |

### Verified WCAG 2.2 Contrast Table — Direction A (Recommended)

| Foreground / Element | Hex | Background | Hex | Contrast Ratio | WCAG 2.2 Result |
|---|---|---|---|---|---|
| Primary text | `#111C22` | Surface | `#FFFFFF` | **17.31 : 1** | **AAA (PASS)** |
| Primary text | `#111C22` | App Background | `#F4F6F7` | **15.97 : 1** | **AAA (PASS)** |
| Muted / secondary text | `#465863` | Surface | `#FFFFFF` | **7.40 : 1** | **AAA (PASS)** |
| Muted / secondary text | `#465863` | App Background | `#F4F6F7` | **6.83 : 1** | **AA (PASS)** |
| Muted / secondary text | `#465863` | Surface Muted | `#EBF0F2` | **6.44 : 1** | **AA (PASS)** |
| Button text (white) | `#FFFFFF` | Primary | `#0C4A5B` | **9.78 : 1** | **AAA (PASS)** |
| Button text (white) | `#FFFFFF` | Primary Hover | `#083643` | **12.97 : 1** | **AAA (PASS)** |
| Primary link / label | `#0C4A5B` | Surface | `#FFFFFF` | **9.78 : 1** | **AAA (PASS)** |
| Primary text on tint | `#0C4A5B` | Primary Soft | `#E3F0F3` | **8.40 : 1** | **AAA (PASS)** |
| Primary text on bg | `#0C4A5B` | App Background | `#F4F6F7` | **9.03 : 1** | **AAA (PASS)** |
| Dark header text (white) | `#FFFFFF` | Secondary Chrome | `#1E3540` | **12.82 : 1** | **AAA (PASS)** |
| Dark header muted text | `#D2E3E8` | Secondary Chrome | `#1E3540` | **9.70 : 1** | **AAA (PASS)** |
| Accent text (dark amber) | `#92400E` | Surface | `#FFFFFF` | **7.09 : 1** | **AAA (PASS)** |
| Accent text (dark amber) | `#92400E` | Accent Soft | `#FEF3C7` | **6.37 : 1** | **AA (PASS)** |
| White on Accent solid | `#FFFFFF` | Accent Solid | `#B45309` | **5.02 : 1** | **AA (PASS)** |
| Success text | `#166534` | Surface | `#FFFFFF` | **7.13 : 1** | **AAA (PASS)** |
| Success text on pill | `#166534` | Success Soft | `#DCFCE7` | **6.49 : 1** | **AA (PASS)** |
| Error text | `#991B1B` | Surface | `#FFFFFF` | **8.31 : 1** | **AAA (PASS)** |
| Error text on pill | `#991B1B` | Error Soft | `#FEE2E2` | **6.80 : 1** | **AA (PASS)** |
| Disabled hint text | `#556670` | Disabled Surface | `#E2E8EC` | **4.82 : 1** | **AA (PASS)** |
| Input border (UI comp) | `#647984` | Surface | `#FFFFFF` | **4.56 : 1** | **AA (≥3:1 UI PASS)** |
| Focus ring outline | `#0C4A5B` | App Background | `#F4F6F7` | **9.03 : 1** | **AA (≥3:1 UI PASS)** |

*(Also checked Direction B: primary `#FFFFFF`/`#1D4E68` = 8.97:1, accent `#FFFFFF`/`#B83B0A` = 5.73:1; Direction C: primary `#FFFFFF`/`#123B7A` = 10.87:1, accent `#FFFFFF`/`#0F766E` = 5.47:1. All 3 pass AA mathematically — Direction A wins on semantic separation and water-utility fit.)*

---

## 4. Complete CSS & Tailwind v4 Design Tokens (Ready to Adopt Later)

> [!NOTE]
> The canonical preview stylesheet is at [`brand-concepts/tokens.css`](./brand-concepts/tokens.css). **Do NOT copy into `src/` until Phase 4+ / Parent approval.**

```css
:root {
  /* Brand */
  --color-primary: #0C4A5B;
  --color-primary-hover: #083643;
  --color-primary-soft: #E3F0F3;
  --color-primary-border: #9CC4CF;

  --color-secondary: #1E3540;
  --color-secondary-muted: #D2E3E8;

  --color-accent: #B45309;        /* Solid badge/bar fill; white text = 5.02:1 */
  --color-accent-hover: #92400E;
  --color-accent-text: #92400E;   /* Text on white / soft amber */
  --color-accent-soft: #FEF3C7;
  --color-accent-border: #FCD34D;

  /* Surfaces & Neutrals */
  --color-bg: #F4F6F7;
  --color-surface: #FFFFFF;
  --color-surface-muted: #EBF0F2;

  --color-text: #111C22;
  --color-text-muted: #465863;

  --color-border: #C7D3D9;        /* Structural hairline */
  --color-border-strong: #647984; /* Interactive inputs / checkboxes (4.56:1) */

  /* Semantic States */
  --color-success: #166534;
  --color-success-soft: #DCFCE7;
  --color-success-border: #86EFAC;

  --color-warning: #92400E;
  --color-warning-solid: #B45309;
  --color-warning-soft: #FEF3C7;
  --color-warning-border: #FCD34D;

  --color-error: #991B1B;
  --color-error-soft: #FEE2E2;
  --color-error-border: #FCA5A5;

  --color-disabled-bg: #E2E8EC;
  --color-disabled-text: #556670;

  /* Typography */
  --font-sans: 'Plus Jakarta Sans', 'Hind', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;

  /* Controlled Flat Radii (No bubbly rounded-3xl cards!) */
  --radius-control: 6px;
  --radius-card: 10px;
  --radius-pill: 9999px;

  /* Elevation: Flat-first; subtle hairline + tiny popover shadow only */
  --shadow-none: none;
  --shadow-popover: 0 2px 6px rgba(17, 28, 34, 0.08);

  /* Touch & Focus */
  --tap-min: 44px;
  --tap-staff: 48px;
  --focus-ring: 0 0 0 2px #FFFFFF, 0 0 0 4px #0C4A5B;
}
```

### Tailwind v4 `@theme` Mapping (For Future Migration)
```css
@import "tailwindcss";

@theme {
  --color-brand: #0C4A5B;
  --color-brand-hover: #083643;
  --color-brand-soft: #E3F0F3;
  --color-chrome: #1E3540;
  --color-copper: #B45309;
  --color-copper-text: #92400E;
  --color-copper-soft: #FEF3C7;
  --color-canvas: #F4F6F7;
  --color-ink: #111C22;
  --color-ink-muted: #465863;
  --color-line: #C7D3D9;
  --color-line-input: #647984;
  --font-sans: "Plus Jakarta Sans", "Hind", "Noto Sans Devanagari", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```

---

## 5. Typography System (Devanagari-Ready + `tabular-nums`, Anti-Slop)

### Font Evaluation (Free Google Fonts — Avoids Raw `Inter` / `Space Grotesk` Monoculture)

| Font | Role | Strengths | Weakness / Mitigation | Verdict |
|---|---|---|---|---|
| **Plus Jakarta Sans** *(400, 500, 600, 700)* | Latin headings & UI copy | Crisp open apertures, friendly geometric warmth without SaaS sterility, clean weights, solid `tnum` tabular figures | No Devanagari glyphs | **RECOMMENDED (Primary Latin)** |
| **Hind** *(400, 500, 600, 700)* | Devanagari + bilingual companion | Specifically engineered by Indian Type Foundry for crisp UI rendering in Devanagari alongside Latin at small mobile sizes; generous x-height | Slightly narrower numerals than Jakarta | **RECOMMENDED (Devanagari Primary)** |
| **Noto Sans Devanagari** *(400, 600, 700)* | Fallback Devanagari | Universal glyph coverage for rare conjuncts/matras | Larger file size if loaded eagerly | **Fallback only** |
| **JetBrains Mono** *(500, 600)* | QR IDs (`JAR-BGP-000124`), order IDs (`ORD-1005`), FSSAI numbers, tokens | Distinguishes `0` vs `O`, `1` vs `l` — critical for manual QR ID fallback when camera fails! | Reserve strictly for IDs/codes — never body prose | **RECOMMENDED (Codes & IDs)** |
| *Inter* *(current prototype)* | Rejected | Overused AI-default UI monoculture flagged in `21_AI_SLOP_RESEARCH.md` | No Devanagari support | **Retire** |
| *DM Sans* | Alternative | Clean minimal Latin | Slightly tighter stroke contrast on low-DPI screens vs Jakarta | Optional fallback |

> **Offline / Low-Bandwidth Performance Rule (Bhagalpur Reality):**
> Load only required weights (`400;500;600;700`) with `font-display: swap` (and self-host WOFF2 subsets in Phase 4+ so flaky 4G never blocks first paint!). Always include clean `system-ui, -apple-system, sans-serif` fallbacks.

### Type Scale & `tabular-nums` Rules
| Token / Role | Size / Line-Height | Weight | Notes |
|---|---|---|---|
| **Page Title** | `22px / 1.25` (Desktop `24px`) | `700` | Tight `-0.02em` tracking |
| **Section Title** | `16px / 1.35` | `700` | No decorative eyebrow labels above every title |
| **KPI / Hero Figure** | `26px–28px / 1.15` | `700` | **Mandatory `font-variant-numeric: tabular-nums`** |
| **Body / List Item** | `14px / 1.5` (Staff `15px`) | `400–500` | Readable at arm's length on 360px budget phones |
| **Button Label** | `14px–15px / 1.2` | `600` | 44px min height (48px in Delivery Staff app) |
| **Caption / Meta / Table Header** | `12px / 1.4` | `500–600` | Never shrink below `12px` for readable info |
| **QR / Jar / Order Code** | `12.5px–13px / 1.3` | `600` mono | `JetBrains Mono` + `tabular-nums` |

---

## 6. Spacing, Density, Iconography & Motion Rules

- **Spacing Grid:** Strict `4px` base (`4, 8, 12, 16, 20, 24, 32px`). Keep internal card padding (`14–16px`) tighter than section gaps (`20–24px`).
- **Role-Based Density:**
  - **Customer (360–430px mobile-first):** Calm single-column, generous `16px` outer gutters, `≥44px` tap targets, pinned 4–5 item bottom nav.
  - **Delivery Staff (360–430px one-handed mobile):** Extra-large `48px` primary buttons, high-contrast `#1E3540` header, outdoor-legible pills, immediate `tel:` call button, continuous QR scan + manual ID input.
  - **Supplier Admin (1024–1440px desktop-first + mobile drawer):** Compact operational tables, `1px` dividers, horizontal scroll wrapper on small screens, zero fake decorative charts.
- **Iconography:** Keep **`lucide-react`** (`1.75–2px` stroke, uniform size `16–20px`, `aria-hidden="true"` on decorative icons, `aria-label` on icon-only buttons). Never mix emojis into UI buttons or nav tabs.
- **Motion:** Only crisp state transitions (`120–180ms ease-out` for buttons, drawers, active tab borders). **Zero continuous animations, zero parallax, zero GSAP inside operational screens.** Respect:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
  ```

---

## 7. Interactive HTML/CSS Visual Concept Demos

All concept screens live under [`brand-concepts/`](./brand-concepts/) using shared [`tokens.css`](./brand-concepts/tokens.css) and [`concepts.css`](./brand-concepts/concepts.css). Every screen carries a visible **"Concept Demo — Sample Data"** bar and stays strictly inside our zero-slop, flat, WCAG-verified design system.

| File | View | Key Demonstrated Patterns |
|---|---|---|
| [`brand-concepts/index.html`](./brand-concepts/index.html) | **Brand System Hub** | All 3 SVG logo concepts, Concept 1 variants (light/dark/mono/favicon at 16px & 64px), 3 colour direction swatches, live WCAG ratios, typography + `tabular-nums`, links to all 6 screens |
| [`brand-concepts/screen-customer-home.html`](./brand-concepts/screen-customer-home.html) | **1. Customer Home** | Quick repeat order (`<10s`), upfront `₹40/20L` + `₹150` refundable deposit clarity, *"My Water Jars"* passbook summary, WhatsApp/call cue, landmark address |
| [`brand-concepts/screen-product-ordering.html`](./brand-concepts/screen-product-ordering.html) | **2. Product Ordering** | Qty stepper (`44px`), slot selector, upfront calculation (`qty × ₹40` + refundable deposit toggle), Cash / UPI choice, zero hidden fees (CCPA compliant) |
| [`brand-concepts/screen-weekly-subscription.html`](./brand-concepts/screen-weekly-subscription.html) | **3. Weekly Subscription** | Active Mon/Thu plan, Pause/Skip/Resume/Cancel controls, plain-language cutoff rule, transparent weekly total, upcoming scheduled deliveries list |
| [`brand-concepts/screen-order-tracking.html`](./brand-concepts/screen-order-tracking.html) | **4. Order Tracking** | Vertical flat status timeline, assigned rider `tel:` button, exact serialized jar IDs (`JAR-BGP-000124`) delivered & empty collected, payment status badge |
| [`brand-concepts/screen-supplier-dashboard.html`](./brand-concepts/screen-supplier-dashboard.html) | **5. Supplier Dashboard** | Desktop-first sidebar (`#1E3540`), honest today's operational counts (NO fake hardcoded weekly bar chart!), slot-grouped dispatch table, empty-jar custody strip |
| [`brand-concepts/screen-delivery-staff.html`](./brand-concepts/screen-delivery-staff.html) | **6. Delivery Staff Screen** | Dark high-sunlight header, `48px` thumb-zone buttons, offline queue status banner (honest *"Pending sync"*), FULL vs EMPTY QR scan mode + manual ID fallback, delivery note visibility + `tel:` tap-to-call |

---

## 8. Physical Print & Sticker Spec (Bhagalpur Pilot Readiness)

- **Jar QR Sticker:** `60mm × 45mm` waterproof vinyl/BOPP laminated thermal label using [`logo-concept-1-mono.svg`](./brand-concepts/assets/logo-concept-1-mono.svg) + high-contrast QR (Error Correction **M/Q**) + human-readable `JAR-BGP-000124` in `JetBrains Mono` underneath so staff can type the ID when the sticker is scratched or wet. *(Must physically field-test washing/scrubbing durability on 50–100 jars before bulk printing!)*
- **E-rickshaw / Auto Decal:** Horizontal lockup (`logo-concept-1-dark.svg` on dark `#1E3540` vinyl strip or `#0C4A5B` on white body) + supplier phone number + FSSAI number once live.
