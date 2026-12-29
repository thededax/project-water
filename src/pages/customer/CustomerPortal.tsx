import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Calendar, CreditCard, Home, LogOut, Package, QrCode, User, Plus, RefreshCw } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { OfflineBanner } from '../../components/OfflineBanner';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { BRAND, buildTelLink, buildUpiDeepLink, buildWhatsAppLink, formatPaiseINR } from '../../config/brand';
import { useAuth } from '../../hooks/useAuth';
import { api, type JarSummary } from '../../services/api';
import { todayDateIST } from '../../utils/format';

type Tab = 'home' | 'orders' | 'subs' | 'jars' | 'payments' | 'profile';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export default function CustomerPortal() {
  const { profile, refreshProfile, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('home');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [supplierInfo, setSupplierInfo] = useState<Awaited<ReturnType<typeof api.getSupplier>> | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [subs, setSubs] = useState<Array<Record<string, unknown>>>([]);
  const [scheduled, setScheduled] = useState<Array<Record<string, unknown>>>([]);
  const [jars, setJars] = useState<Array<Record<string, unknown>>>([]);
  const [jarSummaryState, setJarSummaryState] = useState<JarSummary | null>(null);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [payTotals, setPayTotals] = useState({ duePaise: 0, paidPaise: 0, outstandingPaise: 0, creditPaise: 0 });
  const [depositLedger, setDepositLedger] = useState<{ depositBalancePaise: number; entries: Array<Record<string, unknown>> }>({ depositBalancePaise: 0, entries: [] });
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Order form
  const [orderOpen, setOrderOpen] = useState(false);
  const [qty, setQty] = useState(2);
  const [deliveryDate, setDeliveryDate] = useState(todayDateIST());
  const [slotId, setSlotId] = useState('SLOT_MORNING');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sub form (create or edit)
  const [subOpen, setSubOpen] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subCans, setSubCans] = useState(2);
  const [subDays, setSubDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [subSlot, setSubSlot] = useState('SLOT_MORNING');

  // Order detail modal
  const [detailOrder, setDetailOrder] = useState<Awaited<ReturnType<typeof api.getOrder>> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // UPI Modal
  const [upiPayment, setUpiPayment] = useState<Record<string, unknown> | null>(null);
  const [upiAmt, setUpiAmt] = useState('');
  const [upiUtr, setUpiUtr] = useState('');

  // Profile form
  const [pName, setPName] = useState(profile?.customer?.name ?? '');
  const [pPhone, setPPhone] = useState(profile?.customer?.mobile ?? '');
  const [pAddr, setPAddr] = useState(profile?.customer?.address ?? '');
  const [pAreaId, setPAreaId] = useState(profile?.customer?.serviceAreaId ?? '');
  const [pLandmark, setPLandmark] = useState(profile?.customer?.landmark ?? '');

  useEffect(() => {
    if (profile?.customer) {
      setPName(profile.customer.name ?? '');
      setPPhone(profile.customer.mobile ?? '');
      setPAddr(profile.customer.address ?? '');
      setPAreaId(profile.customer.serviceAreaId ?? '');
      setPLandmark(profile.customer.landmark ?? '');
    }
  }, [profile?.customer]);

  const showError = useCallback((msg: string) => {
    setNotice(null);
    setError(msg);
  }, []);

  const flash = useCallback((msg: string) => {
    setError(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sup, ord, sb, sch, jr, py, dep, nt] = await Promise.all([
        api.getSupplier(),
        api.listOrders('?limit=50'),
        api.listSubscriptions(),
        api.listScheduled(),
        api.listJars('?limit=50'),
        api.listPayments('?limit=50'),
        api.getDepositLedger('?limit=50'),
        api.listNotifications('?limit=30'),
      ]);
      setSupplierInfo(sup);
      setOrders(ord.items);
      setSubs(sb.items);
      setScheduled(sch.items);
      setJars(jr.items);
      if (jr.jarSummary) setJarSummaryState(jr.jarSummary);
      setPayments(py.items);
      setPayTotals(py.totals);
      setDepositLedger({ depositBalancePaise: dep.depositBalancePaise, entries: dep.entries });
      setNotifications(nt.items);
      setUnreadCount(nt.unreadCount);
      if (sup.deliverySlots[0]) {
        const slots = sup.deliverySlots;
        setSlotId((prev) => (prev && slots.some((s) => s.id === prev) ? prev : slots[0].id));
        setSubSlot((prev) => (prev && slots.some((s) => s.id === prev) ? prev : slots[0].id));
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to load account data.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pricePerCan = supplierInfo?.supplier.pricePerCanPaise ?? 4000;
  const depositPerJar = supplierInfo?.supplier.jarDepositPaise ?? 15000;
  const supPhone = supplierInfo?.supplier.phone ?? '';
  const upiVpa = supplierInfo?.settings.upiVpa ?? '';
  const upiPayee = supplierInfo?.settings.upiPayeeName ?? supplierInfo?.supplier.name ?? BRAND.displayName;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);
    try {
      await api.createOrder({
        quantity: qty,
        deliveryDate,
        slotId,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      });
      setOrderOpen(false);
      setInstructions('');
      setModalError(null);
      flash('Order placed successfully.');
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subDays.length === 0) {
      setModalError('Select at least one delivery day.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      if (editingSubId) {
        await api.patchSubscription(editingSubId, {
          cansPerDelivery: subCans,
          deliveryDays: subDays,
          slotId: subSlot,
        });
        flash('Subscription updated.');
      } else {
        await api.createSubscription({
          cansPerDelivery: subCans,
          deliveryDays: subDays,
          slotId: subSlot,
          startDate: todayDateIST(),
        });
        flash('Weekly subscription created.');
      }
      setSubOpen(false);
      setEditingSubId(null);
      setModalError(null);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Could not save subscription.');
    } finally {
      setSubmitting(false);
    }
  };

  const openOrderDetail = async (orderId: string) => {
    setDetailLoading(true);
    try {
      const data = await api.getOrder(orderId);
      setDetailOrder(data);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to load order details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiPayment) return;
    setSubmitting(true);
    setModalError(null);
    try {
      const amountPaise = Math.round(Number(upiAmt) * 100);
      await api.submitUpi(String(upiPayment.id), { amountPaise, upiUtrRef: upiUtr.trim() });
      setUpiPayment(null);
      setUpiUtr('');
      setModalError(null);
      flash('UPI reference submitted — awaiting supplier verification.');
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Could not submit UTR.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.patchMe({
        name: pName.trim(),
        phone: pPhone.trim(),
        address: pAddr.trim(),
        ...(pAreaId ? { serviceAreaId: pAreaId } : {}),
        landmark: pLandmark.trim(),
      });
      await refreshProfile();
      flash('Profile updated.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const navItems: Array<{ id: Tab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'subs', label: 'Schedule', icon: Calendar },
    { id: 'jars', label: 'Jars', icon: QrCode },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const jarSummary = jarSummaryState ?? profile?.customer?.jarSummary ?? { totalWithCustomer: jars.length, activeFull: 0, emptyAwaiting: 0 };

  return (
    <div className="min-h-screen bg-porcelain pb-20 text-ink md:pb-8">
      <OfflineBanner />
      <header className="border-b border-border-hair bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <BrandMark withWordmark size={28} subtitle={profile?.customer?.locality ?? BRAND.city} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('profile')}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="tap-target relative inline-flex items-center justify-center rounded-md border border-border-hair px-2.5 text-ink hover:bg-porcelain"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="ml-1 rounded bg-amber-solid px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Log out"
              className="tap-target inline-flex items-center gap-1 rounded-md border border-border-hair px-3 text-xs font-semibold text-ink hover:bg-porcelain"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Customer sections" className="no-print hidden border-b border-border-hair bg-surface md:block">
        <div className="mx-auto flex max-w-4xl gap-1 px-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.id === 'home' ? 'Customer Home' : undefined}
                onClick={() => setTab(item.id)}
                className={`tap-target inline-flex items-center gap-1.5 border-b-2 px-3.5 text-sm font-semibold ${
                  active ? 'border-petrol text-petrol' : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main id="main-content" className="mx-auto max-w-4xl space-y-5 px-4 py-5">
        {notice && (
          <div role="status" aria-live="polite" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-900">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-lg border border-border-hair bg-surface p-8 text-center text-sm text-ink-muted">
            Loading your account…
          </div>
        ) : (
          <>
            {tab === 'home' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hair bg-surface p-5">
                  <div>
                    <h1 className="text-lg font-extrabold text-ink">Namaste, {profile?.customer?.name ?? profile?.user.name}</h1>
                    <p className="text-xs text-ink-muted">
                      20L Jar Refill: <strong className="tabular-nums">{formatPaiseINR(pricePerCan)}</strong> each • Deposit held:{' '}
                      <strong className="tabular-nums">{formatPaiseINR(depositLedger.depositBalancePaise)}</strong>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setOrderOpen(true);
                      }}
                      className="tap-target-lg inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Order Water
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadAll()}
                      aria-label="Refresh"
                      className="tap-target-lg inline-flex items-center rounded-md border border-border-hair px-3 text-ink hover:bg-porcelain"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">Jars With You</div>
                    <div className="mt-1 text-2xl font-extrabold text-petrol tabular-nums">{jarSummary.totalWithCustomer}</div>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">Due Balance</div>
                    <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                      {formatPaiseINR(payTotals.outstandingPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <div className="text-xs font-semibold text-ink-muted">Credit</div>
                    <div className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
                      {formatPaiseINR(payTotals.creditPaise)}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-border-hair bg-surface p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-ink">Recent Orders</h2>
                    <button type="button" onClick={() => setTab('orders')} className="text-xs font-semibold text-petrol hover:underline">
                      View all
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-sm text-ink-muted">No orders yet. Tap Order Water to schedule your first 20L jar delivery.</p>
                  ) : (
                    <ul className="divide-y divide-border-hair">
                      {orders.slice(0, 4).map((o) => (
                        <li key={String(o.id)} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                          <div>
                            <span className="font-mono font-bold text-ink tabular-nums">{String(o.orderCode)}</span>
                            <span className="ml-2 text-xs text-ink-muted tabular-nums">
                              {String(o.quantity)} jar(s) • {String(o.deliveryDate)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold tabular-nums">{formatPaiseINR(Number(o.totalAmountPaise ?? 0))}</span>
                            <StatusBadge status={String(o.status)} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {supPhone && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    <a href={buildTelLink(supPhone)} className="tap-target inline-flex items-center rounded-md border border-border-input bg-surface px-3 font-semibold text-ink hover:bg-porcelain">
                      Call Supplier
                    </a>
                    <a
                      href={buildWhatsAppLink(supPhone, `Hi, I am ${profile?.customer?.name ?? 'a customer'} requesting support.`)}
                      target="_blank"
                      rel="noreferrer"
                      className="tap-target inline-flex items-center rounded-md border border-border-input bg-surface px-3 font-semibold text-petrol hover:bg-porcelain"
                    >
                      WhatsApp Supplier
                    </a>
                  </div>
                )}
              </div>
            )}

            {tab === 'orders' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-lg font-extrabold text-ink">Orders</h1>
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setOrderOpen(true);
                    }}
                    className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-3.5 text-sm font-semibold text-white hover:bg-petrol-dark"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> New Order
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="rounded-lg border border-border-hair bg-surface p-6 text-sm text-ink-muted">
                    No orders found yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((o) => (
                      <div key={String(o.id)} className="rounded-lg border border-border-hair bg-surface p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-sm font-bold text-ink tabular-nums">{String(o.orderCode)}</div>
                            <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                              {String(o.deliveryDate)}{o.slotLabel ? ` • ${String(o.slotLabel)}` : ''} • {String(o.quantity)} jar(s) • {formatPaiseINR(Number(o.totalAmountPaise ?? 0))}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge status={String(o.status)} />
                            <StatusBadge status={String(o.paymentStatus)} />
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={detailLoading}
                            aria-label={`View details for order ${String(o.orderCode)}`}
                            onClick={() => void openOrderDetail(String(o.id))}
                            className="tap-target rounded-md border border-border-input bg-porcelain px-3 text-xs font-semibold text-ink hover:bg-surface disabled:opacity-50"
                          >
                            Details
                          </button>
                          {o.status === 'Pending' && (
                            <button
                              type="button"
                              aria-label={`Cancel pending order ${String(o.orderCode)}`}
                              onClick={async () => {
                                try {
                                  await api.transitionOrder(String(o.id), 'Cancelled', 'Cancelled by customer');
                                  flash(`Order ${String(o.orderCode)} cancelled.`);
                                  await loadAll();
                                } catch (err) {
                                  showError(err instanceof Error ? err.message : 'Unable to cancel order.');
                                }
                              }}
                              className="tap-target rounded-md border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                            >
                              Cancel Pending Order
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'subs' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-lg font-extrabold text-ink">Weekly Subscriptions</h1>
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setEditingSubId(null);
                      setSubCans(2);
                      setSubDays(['Mon', 'Wed', 'Fri']);
                      setSubOpen(true);
                    }}
                    className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-3.5 text-sm font-semibold text-white hover:bg-petrol-dark"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> New Schedule
                  </button>
                </div>
                {subs.length === 0 ? (
                  <div className="rounded-lg border border-border-hair bg-surface p-6 text-sm text-ink-muted">
                    No active weekly subscription. Set recurring delivery days and pause anytime.
                  </div>
                ) : (
                  subs.map((s) => (
                    <div key={String(s.id)} className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-ink">
                            {String(s.cansPerDelivery)} jar(s) • {((s.deliveryDays as string[]) ?? []).join(', ')}
                          </div>
                          <div className="text-xs text-ink-muted tabular-nums">
                            {String(s.slotLabel)} • Weekly est. {formatPaiseINR(Number(s.weeklyAmountPaise ?? 0))}
                          </div>
                        </div>
                        <StatusBadge status={String(s.status)} />
                      </div>
                      {s.status !== 'Cancelled' && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            aria-label={`Edit subscription ${String(s.id)}`}
                            onClick={() => {
                              setModalError(null);
                              setEditingSubId(String(s.id));
                              setSubCans(Number(s.cansPerDelivery ?? 2));
                              setSubDays(Array.isArray(s.deliveryDays) ? (s.deliveryDays as string[]) : ['Mon', 'Wed', 'Fri']);
                              setSubSlot(String(s.slotId ?? supplierInfo?.deliverySlots[0]?.id ?? 'SLOT_MORNING'));
                              setSubOpen(true);
                            }}
                            className="tap-target rounded-md border border-border-input bg-porcelain px-3 text-xs font-semibold text-ink hover:bg-surface"
                          >
                            Edit Schedule
                          </button>
                          <button
                            type="button"
                            aria-label={`${s.status === 'Active' ? 'Pause' : 'Resume'} subscription ${String(s.id)}`}
                            onClick={async () => {
                              try {
                                const next = s.status === 'Active' ? 'Paused' : 'Active';
                                await api.setSubscriptionStatus(String(s.id), next);
                                flash(`Subscription ${next.toLowerCase()}.`);
                                await loadAll();
                              } catch (err) {
                                showError(err instanceof Error ? err.message : 'Could not update subscription.');
                              }
                            }}
                            className="tap-target rounded-md border border-border-input bg-porcelain px-3 text-xs font-semibold text-ink"
                          >
                            {s.status === 'Active' ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Cancel subscription ${String(s.id)}`}
                            onClick={async () => {
                              try {
                                await api.setSubscriptionStatus(String(s.id), 'Cancelled');
                                flash('Subscription cancelled.');
                                await loadAll();
                              } catch (err) {
                                showError(err instanceof Error ? err.message : 'Could not cancel subscription.');
                              }
                            }}
                            className="tap-target rounded-md border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}

                <div className="rounded-lg border border-border-hair bg-surface p-4">
                  <h2 className="mb-2 text-sm font-bold text-ink">Upcoming Scheduled Deliveries</h2>
                  {scheduled.length === 0 ? (
                    <p className="text-xs text-ink-muted">No upcoming deliveries queued.</p>
                  ) : (
                    <ul className="divide-y divide-border-hair text-sm">
                      {scheduled.slice(0, 10).map((sd) => (
                        <li key={String(sd.id)} className="flex flex-wrap items-center justify-between gap-2 py-2">
                          <span className="font-mono text-xs tabular-nums">
                            {String(sd.scheduled_date)} • {String(sd.quantity)} jar(s)
                          </span>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={String(sd.status)} />
                            {sd.status === 'Scheduled' && (
                              <button
                                type="button"
                                aria-label={`Skip scheduled delivery ${String(sd.scheduled_date)}`}
                                onClick={async () => {
                                  try {
                                    await api.skipScheduled(String(sd.id));
                                    flash('Delivery skipped.');
                                    await loadAll();
                                  } catch (err) {
                                    showError(err instanceof Error ? err.message : 'Could not skip delivery.');
                                  }
                                }}
                                className="tap-target rounded border border-border-input px-2.5 py-1 text-xs font-semibold text-ink hover:bg-porcelain"
                              >
                                Skip
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {tab === 'jars' && (
              <div className="space-y-4">
                <h1 className="text-lg font-extrabold text-ink">My QR Jars ({jarSummary.totalWithCustomer})</h1>
                <p className="text-xs text-ink-muted">
                  Active: <strong className="tabular-nums">{jarSummary.activeFull}</strong> • Empty awaiting pickup:{' '}
                  <strong className="tabular-nums">{jarSummary.emptyAwaiting}</strong>
                </p>
                {jars.length === 0 ? (
                  <div className="rounded-lg border border-border-hair bg-surface p-6 text-sm text-ink-muted">
                    You currently hold 0 jars.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {jars.map((j) => (
                      <div key={String(j.id)} className="flex flex-col justify-between rounded-lg border border-border-hair bg-surface p-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-base font-bold text-ink tabular-nums">{String(j.label_code)}</span>
                          <StatusBadge status={String(j.status)} />
                        </div>
                        {j.status === 'WITH_CUSTOMER' && (
                          <button
                            type="button"
                            aria-label={`Request empty pickup for ${String(j.label_code)}`}
                            onClick={async () => {
                              try {
                                await api.requestPickup(String(j.id));
                                flash(`Pickup requested for ${String(j.label_code)}.`);
                                await loadAll();
                              } catch (err) {
                                showError(err instanceof Error ? err.message : 'Could not request empty pickup.');
                              }
                            }}
                            className="tap-target mt-3 rounded-md bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark"
                          >
                            Request Empty Pickup
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'payments' && (
              <div className="space-y-4">
                <h1 className="text-lg font-extrabold text-ink">Payments &amp; Security Deposit</h1>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border-hair bg-surface p-3">
                    <div className="text-[11px] font-semibold text-ink-muted">Total Paid</div>
                    <div className="mt-1 text-lg font-extrabold tabular-nums">{formatPaiseINR(payTotals.paidPaise)}</div>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-3">
                    <div className="text-[11px] font-semibold text-ink-muted">Outstanding</div>
                    <div className="mt-1 text-lg font-extrabold text-amber-text tabular-nums">{formatPaiseINR(payTotals.outstandingPaise)}</div>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-3">
                    <div className="text-[11px] font-semibold text-ink-muted">Credit</div>
                    <div className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">{formatPaiseINR(payTotals.creditPaise)}</div>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-3">
                    <div className="text-[11px] font-semibold text-ink-muted">Deposit Held</div>
                    <div className="mt-1 text-lg font-extrabold text-petrol tabular-nums">{formatPaiseINR(depositLedger.depositBalancePaise)}</div>
                  </div>
                </div>

                <div className="space-y-3">
                  {payments.map((p) => {
                    const out = Number(p.outstandingPaise ?? 0);
                    const isOrderCancelled =
                      p.orderStatus === 'Cancelled' ||
                      (Boolean(p.orderId) && orders.some((o) => String(o.id) === String(p.orderId) && o.status === 'Cancelled'));
                    return (
                      <div key={String(p.id)} className="rounded-lg border border-border-hair bg-surface p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-mono text-sm font-bold tabular-nums">
                              {String(p.paymentCode)}
                              {p.orderCode ? ` • ${String(p.orderCode)}` : ''}
                            </div>
                            <div className="text-xs text-ink-muted tabular-nums">
                              Due: {formatPaiseINR(Number(p.amountDuePaise))} • Paid: {formatPaiseINR(Number(p.amountPaidPaise))}
                              {Number(p.creditPaise) > 0 && ` • Credit: ${formatPaiseINR(Number(p.creditPaise))}`}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isOrderCancelled && (
                              <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
                                Order Cancelled
                              </span>
                            )}
                            <StatusBadge status={String(p.status)} />
                          </div>
                        </div>
                        {out > 0 && !isOrderCancelled && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {upiVpa && (
                              <a
                                href={buildUpiDeepLink(upiVpa, upiPayee, out, String(p.paymentCode))}
                                aria-label={`Pay via UPI app for ${String(p.paymentCode)}`}
                                className="tap-target inline-flex items-center rounded-md border border-petrol/30 bg-petrol-light px-3 text-xs font-semibold text-petrol"
                              >
                                Pay via UPI App
                              </a>
                            )}
                            <button
                              type="button"
                              aria-label={`Submit UPI UTR for ${String(p.paymentCode)}`}
                              onClick={() => {
                                setModalError(null);
                                setUpiPayment(p);
                                setUpiAmt((out / 100).toFixed(2).replace(/\.00$/, ''));
                              }}
                              className="tap-target rounded-md bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark"
                            >
                              Submit UPI UTR
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-lg border border-border-hair bg-surface p-4">
                  <h2 className="mb-2 text-sm font-bold text-ink">Deposit Ledger (Append-Only)</h2>
                  {depositLedger.entries.length === 0 ? (
                    <p className="text-xs text-ink-muted">No security deposit entries recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-border-hair text-xs">
                      {depositLedger.entries.map((d) => (
                        <li key={String(d.id)} className="flex items-center justify-between py-2">
                          <span>{String(d.entry_type).replace(/_/g, ' ')} • {String(d.method)}</span>
                          <span className="font-mono font-bold tabular-nums">{formatPaiseINR(Number(d.signed_delta_paise))}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {tab === 'profile' && (
              <div className="space-y-4">
                <form onSubmit={handleSaveProfile} className="space-y-3 rounded-lg border border-border-hair bg-surface p-5">
                  <h1 className="text-lg font-extrabold text-ink">Profile &amp; Delivery Address</h1>
                  <div>
                    <label htmlFor="cp-name" className="block text-xs font-semibold text-ink">Name</label>
                    <input id="cp-name" required value={pName} onChange={(e) => setPName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="cp-phone" className="block text-xs font-semibold text-ink">Mobile</label>
                    <input id="cp-phone" required value={pPhone} onChange={(e) => setPPhone(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor="cp-area" className="block text-xs font-semibold text-ink">Locality / Service Area</label>
                    <select id="cp-area" value={pAreaId} onChange={(e) => setPAreaId(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
                      <option value="">Select locality…</option>
                      {(supplierInfo?.serviceAreas ?? [])
                        .filter((a) => a.status === 'Active' || a.id === pAreaId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.locality} ({a.pincode})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cp-addr" className="block text-xs font-semibold text-ink">Address</label>
                    <input id="cp-addr" required value={pAddr} onChange={(e) => setPAddr(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="cp-lm" className="block text-xs font-semibold text-ink">Landmark</label>
                    <input id="cp-lm" value={pLandmark} onChange={(e) => setPLandmark(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
                  </div>
                  <button type="submit" disabled={submitting} className="tap-target rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50">
                    {submitting ? 'Saving…' : 'Save Profile'}
                  </button>
                </form>

                <div className="rounded-lg border border-border-hair bg-surface p-5">
                  <h2 className="mb-3 text-sm font-bold text-ink">Notifications ({unreadCount} unread)</h2>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-ink-muted">No notifications yet.</p>
                  ) : (
                    <ul className="divide-y divide-border-hair text-sm">
                      {notifications.map((n) => (
                        <li key={String(n.id)} className="flex items-start justify-between gap-3 py-2.5">
                          <div>
                            <div className="font-semibold text-ink">{String(n.title)}</div>
                            <div className="text-xs text-ink-muted">{String(n.message)}</div>
                          </div>
                          {!n.isRead && (
                            <button
                              type="button"
                              aria-label={`Mark notification read: ${String(n.title)}`}
                              onClick={async () => {
                                try {
                                  await api.markNotificationRead(String(n.id));
                                  await loadAll();
                                } catch (err) {
                                  showError(err instanceof Error ? err.message : 'Could not mark notification as read.');
                                }
                              }}
                              className="tap-target shrink-0 rounded border border-border-input px-2.5 py-1 text-xs font-semibold text-petrol"
                            >
                              Mark read
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <nav aria-label="Mobile navigation" className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-border-hair bg-surface md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.id === 'home' ? 'Customer Home' : undefined}
              onClick={() => setTab(item.id)}
              className={`tap-target flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold ${
                active ? 'text-petrol' : 'text-ink-muted'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <Modal
        open={orderOpen}
        title="Order 20L Water Jars"
        onClose={() => {
          setOrderOpen(false);
          setModalError(null);
        }}
      >
        <form onSubmit={handlePlaceOrder} className="space-y-3">
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <div>
            <label htmlFor="ord-qty" className="block text-xs font-semibold text-ink">Quantity (20L Jars)</label>
            <input id="ord-qty" type="number" min={1} max={supplierInfo?.settings.maxOrderQty ?? 20} required value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label htmlFor="ord-date" className="block text-xs font-semibold text-ink">Delivery Date</label>
            <input id="ord-date" type="date" min={todayDateIST()} required value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label htmlFor="ord-slot" className="block text-xs font-semibold text-ink">Delivery Slot</label>
            <select id="ord-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {(supplierInfo?.deliverySlots ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.label} ({s.timeRange})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ord-note" className="block text-xs font-semibold text-ink">Instructions (optional)</label>
            <input id="ord-note" maxLength={300} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Call before arriving" className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <div className="space-y-1 rounded-md bg-porcelain px-3 py-2 text-sm tabular-nums">
            <div className="font-semibold text-ink">
              Water refill total: {formatPaiseINR(qty * pricePerCan)} ({formatPaiseINR(pricePerCan)}/jar, Cash / UPI verified by plant)
            </div>
            <div className="text-xs text-ink-muted">
              + {formatPaiseINR(depositPerJar)}/jar refundable security deposit if a new jar is required (tracked separately from water charges).
            </div>
          </div>
          <button type="submit" disabled={submitting} className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50">
            {submitting ? 'Placing order…' : 'Confirm Order'}
          </button>
        </form>
      </Modal>

      <Modal
        open={subOpen}
        title={editingSubId ? 'Edit Weekly Subscription' : 'Create Weekly Subscription'}
        onClose={() => {
          setSubOpen(false);
          setEditingSubId(null);
          setModalError(null);
        }}
      >
        <form onSubmit={handleSaveSub} className="space-y-3">
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <div>
            <label htmlFor="sub-cans" className="block text-xs font-semibold text-ink">Jars per delivery</label>
            <input id="sub-cans" type="number" min={1} max={10} value={subCans} onChange={(e) => setSubCans(Math.max(1, Number(e.target.value) || 1))} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
          </div>
          <fieldset>
            <legend className="text-xs font-semibold text-ink">Delivery Days</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DAYS.map((d) => {
                const checked = subDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => setSubDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))}
                    className={`tap-target rounded-md border px-3 text-xs font-semibold ${
                      checked ? 'border-petrol bg-petrol text-white' : 'border-border-hair bg-surface text-ink'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div>
            <label htmlFor="sub-slot" className="block text-xs font-semibold text-ink">Slot</label>
            <select id="sub-slot" value={subSlot} onChange={(e) => setSubSlot(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {(supplierInfo?.deliverySlots ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.label} ({s.timeRange})</option>
              ))}
            </select>
          </div>
          <div className="rounded-md bg-porcelain px-3 py-2 text-xs font-semibold tabular-nums">
            Estimated weekly: {formatPaiseINR(subCans * subDays.length * pricePerCan)} (pause/skip anytime)
          </div>
          <button type="submit" disabled={submitting} className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50">
            {submitting ? 'Saving…' : editingSubId ? 'Save Changes' : 'Start Subscription'}
          </button>
        </form>
      </Modal>

      <Modal
        open={!!detailOrder}
        title={detailOrder ? `Order ${String(detailOrder.order.orderCode)}` : 'Order Details'}
        onClose={() => setDetailOrder(null)}
      >
        {detailOrder && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={String(detailOrder.order.status)} />
              {detailOrder.order.paymentStatus ? <StatusBadge status={String(detailOrder.order.paymentStatus)} /> : null}
            </div>
            <div className="rounded-md bg-porcelain p-3 space-y-1 tabular-nums">
              <div><span className="font-semibold">Date:</span> {String(detailOrder.order.deliveryDate)} • <span className="font-semibold">Qty:</span> {String(detailOrder.order.quantity)} jar(s)</div>
              <div><span className="font-semibold">Total:</span> {formatPaiseINR(Number(detailOrder.order.totalAmountPaise ?? 0))}</div>
              {detailOrder.order.staffName ? (
                <div><span className="font-semibold">Rider:</span> {String(detailOrder.order.staffName)} ({String(detailOrder.order.staffMobile ?? '')})</div>
              ) : null}
              {detailOrder.order.instructions ? (
                <div><span className="font-semibold">Instructions:</span> {String(detailOrder.order.instructions)}</div>
              ) : null}
              {detailOrder.order.failureReason ? (
                <div className="text-rose-800"><span className="font-semibold">Issue:</span> {String(detailOrder.order.failureReason)}</div>
              ) : null}
              {detailOrder.order.exceptionReason ? (
                <div className="text-amber-800"><span className="font-semibold">Exception Note:</span> {String(detailOrder.order.exceptionReason)}</div>
              ) : null}
            </div>
            {detailOrder.assignedJars.length > 0 && (
              <div>
                <div className="font-semibold text-ink mb-1">Assigned Jars</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailOrder.assignedJars.map((j) => (
                    <span key={j.id} className="rounded border border-border-hair bg-surface px-2 py-0.5 font-mono font-semibold">{j.label_code}</span>
                  ))}
                </div>
              </div>
            )}
            {detailOrder.deliveredJars.length > 0 && (
              <div>
                <div className="font-semibold text-ink mb-1">Delivered Jars</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailOrder.deliveredJars.map((j) => (
                    <span key={j.id} className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-900">{j.label_code}</span>
                  ))}
                </div>
              </div>
            )}
            {detailOrder.collectedJars.length > 0 && (
              <div>
                <div className="font-semibold text-ink mb-1">Empty Jars Collected</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailOrder.collectedJars.map((j) => (
                    <span key={j.id} className="rounded border border-border-hair bg-porcelain px-2 py-0.5 font-mono font-semibold">{j.label_code}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(upiPayment)}
        title="Submit Manual UPI Reference (UTR)"
        onClose={() => {
          setUpiPayment(null);
          setModalError(null);
        }}
      >
        <form onSubmit={handleSubmitUpi} className="space-y-3">
          {modalError && (
            <div role="alert" aria-live="assertive" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
              {modalError}
            </div>
          )}
          <p className="rounded-md border border-amber-300 bg-amber-soft px-3 py-2 text-xs text-amber-text">
            Submitting a UTR marks the payment <strong>Pending Verification</strong>. Your balance updates only after the plant confirms receipt in its bank/UPI app.
          </p>
          <div>
            <label htmlFor="upi-amt" className="block text-xs font-semibold text-ink">Amount Paid (₹)</label>
            <input id="upi-amt" type="number" min={1} step="0.01" required value={upiAmt} onChange={(e) => setUpiAmt(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label htmlFor="upi-utr" className="block text-xs font-semibold text-ink">UPI UTR Reference (8–22 chars)</label>
            <input id="upi-utr" required pattern="[A-Za-z0-9]{8,22}" placeholder="412345678901" value={upiUtr} onChange={(e) => setUpiUtr(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono uppercase tabular-nums" />
          </div>
          <button type="submit" disabled={submitting} className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50">
            {submitting ? 'Submitting…' : 'Submit for Verification'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
