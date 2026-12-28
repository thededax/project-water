# 32 — Post-Pilot Roadmap (Evidence-Gated)

> **Date:** 2026-12-28 | **Principle:** Build ONLY what real Bhagalpur pilot data proves is needed — never ship speculative complexity early.

---

## Phase A: Immediately After Pilot Proof (Months 4–6)
1. **Owner-Approved Public Rebrand:** Apply chosen brand name (`JalKram` / `SahiJal` / `JarPass`) in `src/config/brand.ts`, print durable bulk stickers, purchase custom domain (only after revenue/validation justifies spend).
2. **Hindi / Bilingual UI Toggle:** Leverage already-selected Hind + Noto Sans Devanagari typography for households and riders preferring Hindi labels.
3. **PWA Installability & Web Push:** Add lightweight manifest + service worker shell caching + free-tier FCM notifications (order out for delivery, empty pickup reminder) once free-tier quota & UX demand are verified.
4. **Supplier #2 Onboarding (`SUPER_ADMIN` Portal):** Activate reserved `/admin` route and `'SUPER_ADMIN'` RBAC role (zero schema rewrite — `supplier_id` is already everywhere!).
5. **Cloudflare Turnstile (Free):** Enable on `/signup` if bot registrations appear.

## Phase B: Operational Scale (Months 6–12, Only With Revenue)
1. **Automated UPI / Payment Gateway Reconciliation:** Razorpay/Cashfree/UPI AutoPay integration *only* when manual UTR verification exceeds 20 min/day and transaction volume covers MDR fees.
2. **WhatsApp Business Utility Alerts:** Only when paid template cost per order fits cleanly inside verified per-jar contribution margin.
3. **Route Batching & Zone Sequencing:** Simple Ward/Landmark clustering before attempting live GPS tracking or algorithmic route optimization.
4. **B2B Commercial Accounts:** Coaching centres, clinics, offices, restaurants (monthly GST invoice view, credit terms, multi-drop recurring plans).
5. **Dedicated Marketing Site (Optional GSAP):** Add subtle scroll motion strictly on a separate public marketing page — keep `/app`, `/delivery`, and `/supplier` fast and flat.

## Explicitly Rejected Until Proven Otherwise
- Native Play Store / App Store rewrites (PWA covers pilot riders & households)
- AI ordering chatbot / voice assistant (1-tap Repeat Order beats chat!)
- 10-minute dark-store inventory CapEx
- Multi-city expansion before Bhagalpur ward-level unit economics are positive
