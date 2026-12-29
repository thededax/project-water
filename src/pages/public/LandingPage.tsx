import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Clock, MapPin, MessageCircle, QrCode, ShieldCheck, ArrowRight } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { BRAND, buildWhatsAppLink, formatPaiseINR } from '../../config/brand';
import { api, type CatalogResponse } from '../../services/api';
import { homePathForRole, useAuth } from '../../hooks/useAuth';

export const LandingPage: React.FC = () => {
  const { profile } = useAuth();
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedArea, setSelectedArea] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getCatalog(BRAND.pilotSupplierId)
      .then((res) => {
        if (active) setCatalog(res);
      })
      .catch(() => {
        if (active) setCatalogError('Live pricing and locality list are temporarily unavailable.');
      });
    return () => {
      active = false;
    };
  }, []);

  const supplier = catalog?.supplier;
  const pricePaise = supplier?.pricePerCanPaise ?? 4000;
  const depositPaise = supplier?.jarDepositPaise ?? 15000;
  const supportPhone = supplier?.phone ?? '';
  const matchedArea = catalog?.serviceAreas.find((a) => a.id === selectedArea);

  return (
    <div className="min-h-screen bg-porcelain text-ink">
      <header className="border-b border-border-hair bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="focus-visible:outline-petrol">
            <BrandMark withWordmark size={32} subtitle={BRAND.city} />
          </Link>
          <div className="flex items-center gap-2">
            {profile ? (
              <Link
                to={homePathForRole(profile.user.role)}
                className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark"
              >
                Open Portal
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login/customer"
                  className="tap-target inline-flex items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-porcelain"
                >
                  Customer Login
                </Link>
                <Link
                  to="/login/supplier"
                  className="tap-target hidden items-center rounded-md border border-border-input px-3 text-sm font-semibold text-ink hover:bg-porcelain sm:inline-flex"
                >
                  Supplier Login
                </Link>
                <Link
                  to="/signup"
                  className="tap-target inline-flex items-center rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-1.5 rounded border border-petrol/20 bg-petrol-light px-2.5 py-1 text-xs font-semibold text-petrol">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Single-Plant Pilot • {BRAND.city}
            </p>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              20L drinking water jars with transparent pricing and QR tracking.
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-muted">
              Know exactly how many jars you hold, your refundable security deposit, and your delivery slot. Order one-time or set a weekly schedule you can pause anytime.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
              <div className="rounded-lg border border-border-hair bg-surface p-4">
                <div className="text-xs font-semibold text-ink-muted uppercase">Per 20L Refill</div>
                <div className="mt-1 text-2xl font-extrabold text-petrol tabular-nums">
                  {formatPaiseINR(pricePaise)}
                </div>
                <div className="mt-0.5 text-xs text-ink-muted">Delivered to your door</div>
              </div>
              <div className="rounded-lg border border-border-hair bg-surface p-4">
                <div className="text-xs font-semibold text-ink-muted uppercase">Jar Deposit</div>
                <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                  {formatPaiseINR(depositPaise)}
                </div>
                <div className="mt-0.5 text-xs text-ink-muted">Refundable per jar</div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                to="/signup"
                className="tap-target-lg inline-flex w-full items-center justify-center gap-2 rounded-md bg-petrol px-5 text-sm font-semibold text-white hover:bg-petrol-dark sm:w-auto"
              >
                Create Account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {supportPhone && (
                <a
                  href={buildWhatsAppLink(supportPhone, `Hi, I want to check 20L water delivery availability in ${BRAND.city}.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="tap-target-lg inline-flex w-full items-center justify-center gap-2 rounded-md border border-border-input bg-surface px-5 text-sm font-semibold text-ink hover:bg-porcelain sm:w-auto"
                >
                  <MessageCircle className="h-4 w-4 text-petrol" aria-hidden="true" />
                  Ask on WhatsApp
                </a>
              )}
            </div>
          </div>

          <aside className="rounded-lg border border-border-hair bg-surface p-5 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <MapPin className="h-4 w-4 text-petrol" aria-hidden="true" />
              Check locality serviceability
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Select your Bhagalpur locality to confirm active delivery slots before signing up.
            </p>

            {catalogError && (
              <p className="mt-3 rounded border border-amber-300 bg-amber-soft px-3 py-2 text-xs text-amber-text">
                {catalogError}
              </p>
            )}

            <div className="mt-4">
              <label htmlFor="locality-check" className="block text-xs font-semibold text-ink">
                Locality
              </label>
              <select
                id="locality-check"
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                className="tap-target mt-1 w-full rounded-md border border-border-hair bg-surface px-3 text-sm text-ink"
              >
                <option value="">Choose a locality…</option>
                {(catalog?.serviceAreas ?? []).map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.locality} ({area.pincode})
                  </option>
                ))}
              </select>
            </div>

            {matchedArea && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <strong>We deliver to {matchedArea.locality} ({matchedArea.pincode}).</strong>
                  <div className="mt-0.5">Sign up to place your first order in under 30 seconds.</div>
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-border-hair pt-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink uppercase">
                <Clock className="h-3.5 w-3.5 text-petrol" aria-hidden="true" />
                Daily Delivery Slots
              </h3>
              <ul className="mt-2.5 space-y-2 text-sm">
                {(catalog?.deliverySlots ?? []).map((slot) => (
                  <li key={slot.id} className="flex items-center justify-between rounded border border-border-hair bg-porcelain px-3 py-2">
                    <span className="font-semibold text-ink">{slot.label}</span>
                    <span className="text-xs font-mono text-ink-muted tabular-nums">{slot.timeRange}</span>
                  </li>
                ))}
              </ul>
            </div>

            {supplier && (
              <div className="mt-4 border-t border-border-hair pt-3 text-xs text-ink-muted">
                <div className="flex items-center gap-1.5 font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 text-petrol" aria-hidden="true" />
                  {supplier.name}
                </div>
                {supplier.fssaiLicense && (
                  <div className="mt-0.5 font-mono tabular-nums">FSSAI: {supplier.fssaiLicense}</div>
                )}
              </div>
            )}
          </aside>
        </section>

        <section className="mt-10 grid gap-4 border-t border-border-hair pt-8 sm:grid-cols-3">
          <div className="rounded-lg border border-border-hair bg-surface p-4">
            <h3 className="text-sm font-bold text-ink">QR Jar Passbook</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Every 20L jar carries an opaque QR sticker scanned at delivery and pickup so jar counts stay dispute-free.
            </p>
          </div>
          <div className="rounded-lg border border-border-hair bg-surface p-4">
            <h3 className="text-sm font-bold text-ink">Cash or Verified UPI</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Pay cash on delivery or submit your 12-digit UPI UTR. Your ledger updates only after plant verification — zero fake confirmations.
            </p>
          </div>
          <div className="rounded-lg border border-border-hair bg-surface p-4">
            <h3 className="text-sm font-bold text-ink">Pause or Skip Anytime</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Going out of town? Skip one delivery or pause your weekly schedule with a single tap. Full transparency under CCPA 2023 rules.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-hair bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-ink-muted sm:px-6">
          <span>{BRAND.displayName} • {BRAND.city}</span>
          <div className="flex items-center gap-4">
            <Link to="/policies" className="font-semibold text-petrol hover:underline">
              Pricing &amp; Deposit Policies
            </Link>
            <Link to="/login/customer" aria-label="Customer Login (Footer)" className="hover:underline">
              Customer Login
            </Link>
            <Link to="/login/delivery" className="hover:underline">
              Delivery Login
            </Link>
            <Link to="/login/supplier" aria-label="Supplier Login (Footer)" className="font-semibold text-ink hover:underline">
              Supplier Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
