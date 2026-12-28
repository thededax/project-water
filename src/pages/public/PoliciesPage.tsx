import React from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { BRAND } from '../../config/brand';

export const PoliciesPage: React.FC = () => (
  <div className="min-h-screen bg-porcelain text-ink">
    <header className="border-b border-border-hair bg-surface">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/">
          <BrandMark withWordmark size={28} subtitle="Policies" />
        </Link>
        <Link to="/" className="tap-target inline-flex items-center gap-1 text-sm font-semibold text-petrol hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </Link>
      </div>
    </header>
    <main id="main-content" className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-ink">Transparent Pricing, Deposit &amp; Subscription Policies</h1>
      <p className="text-sm text-ink-muted">
        Plain-language terms aligned with India&apos;s Consumer Protection (E-Commerce) Rules and CCPA 2023 dark-pattern guidelines.
      </p>

      <section className="space-y-2 rounded-lg border border-border-hair bg-surface p-5">
        <h2 className="text-base font-bold text-ink">1. Refill Price &amp; Refundable Security Deposit</h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          Water refill prices and per-jar security deposits are displayed upfront on the home page and before confirming every order. Deposits are tracked separately in an append-only ledger — never mixed into water bills. Deposit refunds are processed upon return of undamaged jars.
        </p>
      </section>

      <section className="space-y-2 rounded-lg border border-border-hair bg-surface p-5">
        <h2 className="text-base font-bold text-ink">2. Subscriptions, Pause &amp; Cancellation</h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          Weekly subscriptions are opt-in only. You can edit quantities, change delivery slots, skip a single scheduled day, pause, or cancel directly inside your {BRAND.displayName} customer portal without calling support.
        </p>
      </section>

      <section className="space-y-2 rounded-lg border border-border-hair bg-surface p-5">
        <h2 className="text-base font-bold text-ink">3. Payments &amp; Overpayment Credits</h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          Payments made via Cash or manual UPI UTR transfer are verified by the water plant before updating your settled balance. Any excess payment above an order&apos;s amount due is transparently recorded as customer credit.
        </p>
      </section>

      <section className="space-y-2 rounded-lg border border-border-hair bg-surface p-5">
        <h2 className="text-base font-bold text-ink">4. QR Jar Responsibility &amp; Privacy</h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          Opaque QR labels identify each 20L jar without exposing personal data. Your mobile number is stored solely for delivery coordination. We never sell customer data.
        </p>
      </section>
    </main>
  </div>
);
