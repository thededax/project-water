import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  Copy,
  CreditCard,
  Download,
  LogOut,
  MessageCircle,
  Package,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { Modal } from '../../components/Modal';
import { OfflineBanner } from '../../components/OfflineBanner';
import { QrCodeDisplay } from '../../components/QrCodeDisplay';
import { StatusBadge } from '../../components/StatusBadge';
import { BRAND, buildWhatsAppLink, formatPaiseINR } from '../../config/brand';
import { useAuth } from '../../hooks/useAuth';
import { api, downloadCsv } from '../../services/api';

type AdminTab = 'overview' | 'orders' | 'customers' | 'jars' | 'payments' | 'staff' | 'settings' | 'audit';

export default function SupplierPortal() {
  const { profile, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.adminOverview>> | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [jars, setJars] = useState<Array<Record<string, unknown>>>([]);
  const [freshTokens, setFreshTokens] = useState<Array<{ id: string; labelCode: string; qrTokenOnce: string }>>([]);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, unknown>>>([]);
  const [scanLogs, setScanLogs] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [supplierMeta, setSupplierMeta] = useState<Awaited<ReturnType<typeof api.getSupplier>> | null>(null);

  // Payment detail verify modal
  const [payDetail, setPayDetail] = useState<{ payment: Record<string, unknown>; entries: Array<Record<string, unknown>> } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Assign order modal
  const [assignTarget, setAssignTarget] = useState<Record<string, unknown> | null>(null);
  const [assignStaffId, setAssignStaffId] = useState('');
  const [assignJarIds, setAssignJarIds] = useState<string[]>([]);

  // Batch jar create
  const [jarCount, setJarCount] = useState(2);

  // Add walk-in customer
  const [custOpen, setCustOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cAddr, setCAddr] = useState('');
  const [cArea, setCArea] = useState('');

  // Add delivery staff + personal invite link
  const [staffOpen, setStaffOpen] = useState(false);
  const [stName, setStName] = useState('');
  const [stMobile, setStMobile] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stVehicle, setStVehicle] = useState('');
  const [stAreas, setStAreas] = useState<string[]>([]);
  const [staffBusy, setStaffBusy] = useState(false);

  const staffLoginUrl = (staffId: string) =>
    `${window.location.origin}/login/delivery/${encodeURIComponent(staffId)}`;

  // Settings
  const [sPrice, setSPrice] = useState('');
  const [sDeposit, setSDeposit] = useState('');
  const [sUpi, setSUpi] = useState('');

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, ord, cu, jr, py, st, sl, au, nt, sup] = await Promise.all([
        api.adminOverview(),
        api.listOrders('?limit=50'),
        api.adminListCustomers('?limit=50'),
        api.listJars('?limit=100'),
        api.listPayments('?limit=50'),
        api.adminListStaff(),
        api.adminScanLogs('?limit=30'),
        api.adminAuditLogs('?limit=30'),
        api.listNotifications('?limit=20'),
        api.getSupplier(),
      ]);
      setOverview(ov);
      setOrders(ord.items);
      setCustomers(cu.items);
      setJars(jr.items);
      setPayments(py.items);
      setStaff(st.items);
      setScanLogs(sl.items);
      setAuditLogs(au.items);
      setNotifications(nt.items);
      setSupplierMeta(sup);
      setSPrice(String(sup.supplier.pricePerCanPaise / 100));
      setSDeposit(String(sup.supplier.jarDepositPaise / 100));
      setSUpi(sup.settings.upiVpa ?? '');
      if (sup.serviceAreas[0] && !cArea) setCArea(sup.serviceAreas[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load supplier console.');
    } finally {
      setLoading(false);
    }
  }, [cArea]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'jars', label: 'Jars & QR', icon: QrCode },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'staff', label: 'Staff', icon: Truck },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'audit', label: 'Audit & Logs', icon: Shield },
  ];

  const availableJars = jars.filter((j) => j.status === 'AVAILABLE_AT_PLANT' || j.status === 'RESERVED_FOR_DELIVERY');
  const maxWeekCans = Math.max(1, ...(overview?.weeklyOrderVolume.map((w) => w.cans) ?? [1]));

  return (
    <div className="min-h-screen bg-porcelain text-ink md:flex">
      <aside className="no-print border-b border-border-hair bg-surface md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between border-b border-border-hair px-4 py-3.5">
          <BrandMark withWordmark size={28} subtitle="Supplier Console" />
        </div>
        <nav aria-label="Supplier admin navigation" className="flex overflow-x-auto p-2 md:flex-col md:gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`tap-target flex shrink-0 items-center gap-2 rounded-md px-3 text-sm font-semibold ${
                  active ? 'bg-petrol-light text-petrol' : 'text-ink-muted hover:bg-porcelain hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="hidden border-t border-border-hair p-3 md:block">
          <div className="truncate text-xs font-semibold text-ink">{profile?.user.name}</div>
          <button
            type="button"
            onClick={() => void logout()}
            className="tap-target mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-border-hair px-3 text-xs font-semibold text-ink hover:bg-porcelain"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>

      <div className="flex-1">
        <OfflineBanner />
        <header className="no-print flex items-center justify-between border-b border-border-hair bg-surface px-4 py-3 sm:px-6">
          <h1 className="text-base font-extrabold text-ink">{supplierMeta?.supplier.name ?? BRAND.displayName}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh data"
              className="tap-target inline-flex items-center rounded-md border border-border-hair px-2.5 text-ink hover:bg-porcelain"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="tap-target inline-flex items-center rounded-md border border-border-hair px-3 text-xs font-semibold text-ink md:hidden"
            >
              Log out
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
          {notice && (
            <div role="status" aria-live="polite" className="no-print rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" aria-live="assertive" className="no-print rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-900">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-lg border border-border-hair bg-surface p-8 text-center text-sm text-ink-muted">
              Loading live SQL data…
            </div>
          ) : (
            <>
              {tab === 'overview' && overview && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Plant Overview ({overview.todayDateIST})</h2>
                      <p className="text-xs text-ink-muted">All metrics queried live from Cloudflare D1.</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.adminMaterialize();
                          flash(`Generated ${res.ordersCreated} order(s) from subscriptions (${res.skippedAlreadyCreated} already created).`);
                          await loadAll();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Materialization failed.');
                        }
                      }}
                      className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-xs font-semibold text-white hover:bg-petrol-dark"
                    >
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                      Generate Today&apos;s Orders
                    </button>
                  </div>

                  {overview.kpis.depositMismatchCount > 0 && (
                    <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">
                      Integrity alert: {overview.kpis.depositMismatchCount} customer deposit balance mismatch(es) detected.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Orders Today</div>
                      <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">{overview.kpis.totalOrdersToday}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Cans Delivered Today</div>
                      <div className="mt-1 text-2xl font-extrabold text-petrol tabular-nums">{overview.kpis.cansDeliveredToday}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Pending Verifications</div>
                      <div className="mt-1 text-2xl font-extrabold text-amber-text tabular-nums">{overview.kpis.pendingVerifications}</div>
                    </div>
                    <div className="rounded-lg border border-border-hair bg-surface p-4">
                      <div className="text-xs font-semibold text-ink-muted">Outstanding Dues</div>
                      <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                        {formatPaiseINR(overview.paymentCollection.outstandingPaise)}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="rounded-lg border border-border-hair bg-surface p-5 lg:col-span-2">
                      <h3 className="text-sm font-bold text-ink">Weekly Jar Volume (Live IST Week)</h3>
                      <div className="mt-4 grid grid-cols-7 items-end gap-2" style={{ height: '160px' }}>
                        {overview.weeklyOrderVolume.map((d) => {
                          const pct = Math.max(4, Math.round((d.cans / maxWeekCans) * 100));
                          return (
                            <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1">
                              <span className="text-[11px] font-bold text-ink tabular-nums">{d.cans}</span>
                              <div className="w-full max-w-[36px] rounded-t bg-petrol" style={{ height: `${pct}%` }} title={`${d.date}: ${d.orders} orders, ${d.cans} jars`} />
                              <span className="text-[11px] font-medium text-ink-muted">{d.day}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-hair bg-surface p-5">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                        <Bell className="h-4 w-4 text-petrol" aria-hidden="true" />
                        Inbox ({overview.kpis.unreadNotifications} unread)
                      </h3>
                      <ul className="mt-3 space-y-2 text-xs">
                        {notifications.slice(0, 5).map((n) => (
                          <li key={String(n.id)} className="rounded border border-border-hair bg-porcelain p-2.5">
                            <div className="font-semibold text-ink">{String(n.title)}</div>
                            <div className="mt-0.5 text-ink-muted">{String(n.message)}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'orders' && (
                <div className="space-y-3">
                  <h2 className="text-lg font-extrabold text-ink">Orders ({orders.length})</h2>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[700px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Order</th>
                          <th className="px-3 py-2.5">Customer</th>
                          <th className="px-3 py-2.5">Date</th>
                          <th className="px-3 py-2.5">Qty</th>
                          <th className="px-3 py-2.5">Amount</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {orders.map((o) => (
                          <tr key={String(o.id)}>
                            <td className="px-3 py-2.5 font-mono font-bold tabular-nums">{String(o.orderCode)}</td>
                            <td className="px-3 py-2.5">{String(o.customerName)}<div className="text-[11px] text-ink-muted">{String(o.customerLocality)}</div></td>
                            <td className="px-3 py-2.5 tabular-nums">{String(o.deliveryDate)}</td>
                            <td className="px-3 py-2.5 tabular-nums">{Number(o.assignedJarCount ?? 0)}/{Number(o.quantity)}</td>
                            <td className="px-3 py-2.5 font-semibold tabular-nums">{formatPaiseINR(Number(o.totalAmountPaise ?? 0))}</td>
                            <td className="px-3 py-2.5"><StatusBadge status={String(o.status)} /></td>
                            <td className="px-3 py-2.5">
                              {o.status !== 'Delivered' && o.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignTarget(o);
                                    setAssignStaffId(String(o.assignedStaffId ?? staff[0]?.id ?? ''));
                                    setAssignJarIds([]);
                                  }}
                                  className="rounded border border-petrol bg-petrol-light px-2.5 py-1 text-[11px] font-semibold text-petrol"
                                >
                                  Assign
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'customers' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-extrabold text-ink">Customers ({customers.length})</h2>
                    <button type="button" onClick={() => setCustOpen(true)} className="tap-target rounded-md bg-petrol px-3.5 text-xs font-semibold text-white">
                      + Add Walk-In
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Name</th>
                          <th className="px-3 py-2.5">Mobile</th>
                          <th className="px-3 py-2.5">Locality</th>
                          <th className="px-3 py-2.5">Jars Held</th>
                          <th className="px-3 py-2.5">Deposit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {customers.map((c) => {
                          const js = c.jarSummary as { totalWithCustomer?: number } | undefined;
                          return (
                            <tr key={String(c.id)}>
                              <td className="px-3 py-2.5 font-semibold">{String(c.name)}</td>
                              <td className="px-3 py-2.5 font-mono tabular-nums">{String(c.mobile)}</td>
                              <td className="px-3 py-2.5">{String(c.locality)}</td>
                              <td className="px-3 py-2.5 tabular-nums">{Number(js?.totalWithCustomer ?? 0)}</td>
                              <td className="px-3 py-2.5 font-semibold tabular-nums">{formatPaiseINR(Number(c.depositBalancePaise ?? 0))}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'jars' && (
                <div className="space-y-4">
                  <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hair bg-surface p-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Smart QR Jars ({jars.length})</h2>
                      <p className="text-xs text-ink-muted">Generates 128-bit opaque <span className="font-mono">OW1_</span> tokens shown once for printing.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="jar-batch-cnt" className="sr-only">Number of jars to generate</label>
                      <input id="jar-batch-cnt" type="number" min={1} max={50} value={jarCount} onChange={(e) => setJarCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className="tap-target w-20 rounded-md border border-border-hair px-2.5 text-sm tabular-nums" />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.adminCreateJars(jarCount, 'Batch generated from console');
                            setFreshTokens(res.jars);
                            flash(`Created ${res.jars.length} opaque QR jar(s). Print labels now — tokens are not stored in plaintext.`);
                            await loadAll();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Failed to create jars.');
                          }
                        }}
                        className="tap-target rounded-md bg-petrol px-3.5 text-xs font-semibold text-white hover:bg-petrol-dark"
                      >
                        Generate Batch
                      </button>
                    </div>
                  </div>

                  {freshTokens.length > 0 && (
                    <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-soft/50 p-4">
                      <div className="no-print flex items-center justify-between">
                        <h3 className="text-sm font-bold text-amber-text">Print New QR Labels Now (Shown Once)</h3>
                        <button type="button" onClick={() => setFreshTokens([])} className="text-xs font-semibold text-ink hover:underline">
                          Done &amp; Clear
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {freshTokens.map((j) => (
                          <QrCodeDisplay
                            key={j.id}
                            jarId={j.labelCode}
                            qrToken={j.qrTokenOnce}
                            supplierName={supplierMeta?.supplier.name ?? BRAND.displayName}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="no-print grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {jars.map((j) => (
                      <div key={String(j.id)} className="flex flex-col justify-between rounded-lg border border-border-hair bg-surface p-3.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-bold tabular-nums">{String(j.label_code)}</span>
                          <StatusBadge status={String(j.status)} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await api.adminRotateJarToken(String(j.id), 'Label reprint rotation');
                                setFreshTokens([{ id: res.jar.id, labelCode: res.jar.labelCode, qrTokenOnce: res.jar.qrTokenOnce }]);
                                flash(`Rotated QR token for ${res.jar.labelCode}.`);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Rotate failed.');
                              }
                            }}
                            className="rounded border border-border-hair px-2 py-1 font-semibold text-ink hover:bg-porcelain"
                          >
                            Rotate QR
                          </button>
                          {j.status === 'UNDER_INSPECTION' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.adminTransitionJar(String(j.id), 'AVAILABLE_AT_PLANT', 'QA inspection passed');
                                  flash(`${String(j.label_code)} passed inspection.`);
                                  await loadAll();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'QA transition failed.');
                                }
                              }}
                              className="tap-target rounded bg-emerald-700 px-3 py-1 font-semibold text-white"
                            >
                              Pass QA
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'payments' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-ink">Payments &amp; Verification Queue</h2>
                    <div className="flex gap-2">
                      {(['orders', 'payments', 'jars'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => void downloadCsv(t).catch((err) => setError(err instanceof Error ? err.message : 'CSV export failed.'))}
                            className="tap-target inline-flex items-center gap-1 rounded-md border border-border-input bg-surface px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" /> {t}.csv
                          </button>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border-hair bg-surface">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-border-hair bg-porcelain text-[11px] font-bold text-ink-muted uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Code</th>
                          <th className="px-3 py-2.5">Customer</th>
                          <th className="px-3 py-2.5">Due</th>
                          <th className="px-3 py-2.5">Paid</th>
                          <th className="px-3 py-2.5">Credit</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-hair">
                        {payments.map((p) => (
                          <tr key={String(p.id)}>
                            <td className="px-3 py-2.5 font-mono font-bold tabular-nums">{String(p.paymentCode)}</td>
                            <td className="px-3 py-2.5">{String(p.customerName)}</td>
                            <td className="px-3 py-2.5 tabular-nums">{formatPaiseINR(Number(p.amountDuePaise))}</td>
                            <td className="px-3 py-2.5 tabular-nums">{formatPaiseINR(Number(p.amountPaidPaise))}</td>
                            <td className="px-3 py-2.5 font-semibold text-emerald-700 tabular-nums">{formatPaiseINR(Number(p.creditPaise))}</td>
                            <td className="px-3 py-2.5"><StatusBadge status={String(p.status)} /></td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const det = await api.getPayment(String(p.id));
                                    setPayDetail(det);
                                  } catch (err) {
                                    setError(err instanceof Error ? err.message : 'Could not load payment details.');
                                  }
                                }}
                                className="tap-target rounded border border-petrol bg-petrol-light px-3 py-1 text-xs font-semibold text-petrol"
                              >
                                {Number(p.pendingEntriesCount ?? 0) > 0 ? `Review (${Number(p.pendingEntriesCount)})` : 'Entries'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'staff' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-extrabold text-ink">Delivery Staff ({staff.length})</h2>
                      <p className="text-xs text-ink-muted">
                        Each rider gets a personal login link bound strictly to their Gmail address.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStAreas((supplierMeta?.serviceAreas ?? []).map((a) => a.id));
                        setStaffOpen(true);
                      }}
                      className="tap-target inline-flex items-center gap-1.5 rounded-md bg-petrol px-4 text-xs font-semibold text-white hover:bg-petrol-dark"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Add Delivery Staff
                    </button>
                  </div>

                  {staff.length === 0 ? (
                    <div className="rounded-lg border border-border-hair bg-surface p-6 text-center text-sm text-ink-muted">
                      No delivery staff added yet. Add a rider to generate their personal login URL and WhatsApp invite.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {staff.map((st) => {
                        const sid = String(st.id);
                        const personalUrl = staffLoginUrl(sid);
                        const inviteMsg = `Hi ${String(st.name)}, open your ${BRAND.displayName} Delivery Staff portal using this personal link and tap "Continue with Google" with ${String(st.preAuthorizedEmail ?? 'your assigned Gmail')}:\n${personalUrl}`;
                        const linked = Boolean(st.userId);
                        return (
                          <div key={sid} className="rounded-lg border border-border-hair bg-surface p-4 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-ink">{String(st.name)}</div>
                                <div className="font-mono text-[11px] text-ink-muted">{sid}</div>
                              </div>
                              <StatusBadge status={String(st.status)} />
                            </div>
                            <div className="mt-2 space-y-1 text-ink-muted">
                              <div className="font-mono tabular-nums">{String(st.mobile)}</div>
                              {st.preAuthorizedEmail ? (
                                <div className="break-all">
                                  Gmail: <strong className="text-ink">{String(st.preAuthorizedEmail)}</strong>{' '}
                                  <span className={linked ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-text'}>
                                    ({linked ? 'Active' : 'Pending first login'})
                                  </span>
                                </div>
                              ) : null}
                              {st.vehicleNumber ? <div>Vehicle: {String(st.vehicleNumber)}</div> : null}
                              <div>Jars in custody: <strong className="tabular-nums text-ink">{Number(st.custodyCount ?? 0)}</strong></div>
                            </div>
                            <div className="mt-3 rounded border border-border-hair bg-porcelain px-2.5 py-1.5 font-mono text-[11px] text-ink break-all">
                              {personalUrl}
                            </div>
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(personalUrl);
                                    flash(`Copied personal link for ${String(st.name)}.`);
                                  } catch {
                                    setError(`Copy failed — link: ${personalUrl}`);
                                  }
                                }}
                                className="tap-target inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border-input bg-surface px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                Copy Link
                              </button>
                              <a
                                href={buildWhatsAppLink(String(st.mobile), inviteMsg)}
                                target="_blank"
                                rel="noreferrer"
                                className="tap-target inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-petrol px-3 text-xs font-semibold text-white hover:bg-petrol-dark"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'settings' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.adminPatchSupplier({
                        pricePerCanPaise: Math.round(Number(sPrice) * 100),
                        jarDepositPaise: Math.round(Number(sDeposit) * 100),
                        upiVpa: sUpi.trim() || null,
                      });
                      flash('Supplier settings updated.');
                      await loadAll();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Update failed.');
                    }
                  }}
                  className="max-w-lg space-y-3 rounded-lg border border-border-hair bg-surface p-5"
                >
                  <h2 className="text-lg font-extrabold text-ink">Pricing &amp; UPI Settings</h2>
                  <div>
                    <label htmlFor="st-price" className="block text-xs font-semibold text-ink">20L Jar Refill Price (₹)</label>
                    <input id="st-price" type="number" min={1} value={sPrice} onChange={(e) => setSPrice(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor="st-dep" className="block text-xs font-semibold text-ink">Refundable Deposit per Jar (₹)</label>
                    <input id="st-dep" type="number" min={0} value={sDeposit} onChange={(e) => setSDeposit(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor="st-upi" className="block text-xs font-semibold text-ink">Supplier UPI VPA</label>
                    <input id="st-upi" value={sUpi} onChange={(e) => setSUpi(e.target.value)} placeholder="plant@upi" className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono" />
                  </div>
                  <button type="submit" className="tap-target rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark">
                    Save Settings
                  </button>
                </form>
              )}

              {tab === 'audit' && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <h2 className="mb-3 text-sm font-bold text-ink">QR Scan Logs ({scanLogs.length})</h2>
                    <ul className="divide-y divide-border-hair text-xs">
                      {scanLogs.map((l) => (
                        <li key={String(l.id)} className="py-2">
                          <div className="flex justify-between font-mono">
                            <span className="font-bold">{String(l.verification_result)}</span>
                            <span className="text-ink-muted">{String(l.source)}</span>
                          </div>
                          <div className="text-ink-muted">{String(l.code_preview)} — {String(l.message)}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border border-border-hair bg-surface p-4">
                    <h2 className="mb-3 text-sm font-bold text-ink">Audit Trail ({auditLogs.length})</h2>
                    <ul className="divide-y divide-border-hair text-xs">
                      {auditLogs.map((a) => (
                        <li key={String(a.id)} className="py-2">
                          <div className="font-mono font-bold text-ink">{String(a.action)}</div>
                          <div className="text-ink-muted">{String(a.entity_type)}: {String(a.entity_id)} {a.reason ? `— ${String(a.reason)}` : ''}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <Modal open={Boolean(assignTarget)} title={`Assign Order ${String(assignTarget?.orderCode ?? '')}`} onClose={() => setAssignTarget(null)}>
        <div className="space-y-3 text-xs">
          <div>
            <label htmlFor="as-staff" className="block font-semibold text-ink">Delivery Staff</label>
            <select id="as-staff" value={assignStaffId} onChange={(e) => setAssignStaffId(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {staff.map((s) => (
                <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="font-semibold text-ink">
              Select Jars ({assignJarIds.length + Number(assignTarget?.assignedJarCount ?? 0)} / {Number(assignTarget?.quantity ?? 0)} max)
            </div>
            <div className="mt-1.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {availableJars.map((j) => {
                const jId = String(j.id);
                const selected = assignJarIds.includes(jId);
                return (
                  <button
                    key={jId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAssignJarIds((prev) => (prev.includes(jId) ? prev.filter((x) => x !== jId) : [...prev, jId]))}
                    className={`rounded border px-2 py-1 font-mono font-semibold ${
                      selected ? 'border-petrol bg-petrol text-white' : 'border-border-hair bg-surface text-ink'
                    }`}
                  >
                    {String(j.label_code)}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!assignTarget) return;
              try {
                await api.adminAssignOrder(String(assignTarget.id), { staffId: assignStaffId, jarIds: assignJarIds });
                setAssignTarget(null);
                flash('Order assigned cleanly.');
                await loadAll();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Assignment failed.');
              }
            }}
            className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark"
          >
            Confirm Assignment
          </button>
        </div>
      </Modal>

      <Modal open={Boolean(payDetail)} title={`Payment ${String(payDetail?.payment.payment_code ?? '')}`} onClose={() => setPayDetail(null)}>
        {payDetail && (
          <div className="space-y-3 text-xs">
            <ul className="divide-y divide-border-hair">
              {payDetail.entries.map((en) => (
                <li key={String(en.id)} className="space-y-2 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {String(en.method)} • {formatPaiseINR(Number(en.amount_paise))} {en.upi_utr_ref ? `(${String(en.upi_utr_ref)})` : ''}
                    </span>
                    <StatusBadge status={String(en.verification_status)} />
                  </div>
                  {en.verification_status === 'Pending Verification' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.adminVerifyEntry(String(en.id), 'Verified');
                            setPayDetail(null);
                            flash('Payment entry verified.');
                            await loadAll();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Verification failed.');
                          }
                        }}
                        className="tap-target rounded bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Verify
                      </button>
                      <input
                        aria-label="Rejection reason"
                        placeholder="Rejection reason"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="tap-target rounded border border-border-input px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.adminVerifyEntry(String(en.id), 'Rejected', rejectReason.trim() || 'Not received in bank statement');
                            setPayDetail(null);
                            setRejectReason('');
                            flash('Entry rejected.');
                            await loadAll();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Rejection failed.');
                          }
                        }}
                        className="tap-target rounded bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      <Modal open={custOpen} title="Add Walk-In Customer" onClose={() => setCustOpen(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.adminCreateCustomer({ name: cName, mobile: cMobile, address: cAddr, serviceAreaId: cArea });
              setCustOpen(false);
              setCName('');
              setCMobile('');
              setCAddr('');
              flash('Walk-in customer created.');
              await loadAll();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Could not add customer.');
            }
          }}
          className="space-y-3"
        >
          <div>
            <label htmlFor="wc-name" className="block text-xs font-semibold text-ink">Name</label>
            <input id="wc-name" required value={cName} onChange={(e) => setCName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="wc-mob" className="block text-xs font-semibold text-ink">Mobile</label>
            <input id="wc-mob" required pattern="[6-9][0-9]{9}" value={cMobile} onChange={(e) => setCMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label htmlFor="wc-area" className="block text-xs font-semibold text-ink">Locality</label>
            <select id="wc-area" required value={cArea} onChange={(e) => setCArea(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              {(supplierMeta?.serviceAreas ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.locality} ({a.pincode})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wc-addr" className="block text-xs font-semibold text-ink">Address</label>
            <input id="wc-addr" required minLength={5} value={cAddr} onChange={(e) => setCAddr(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark">
            Save Customer
          </button>
        </form>
      </Modal>

      <Modal open={staffOpen} title="Add Delivery Staff" onClose={() => setStaffOpen(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (stAreas.length === 0) {
              setError('Select at least one locality for this rider.');
              return;
            }
            setStaffBusy(true);
            try {
              const res = await api.adminCreateStaff({
                name: stName.trim(),
                mobile: stMobile.trim(),
                email: stEmail.trim().toLowerCase(),
                ...(stVehicle.trim() ? { vehicleNumber: stVehicle.trim() } : {}),
                serviceAreaIds: stAreas,
              });
              const createdId = String(res.staff.id ?? '');
              setStaffOpen(false);
              setStName('');
              setStMobile('');
              setStEmail('');
              setStVehicle('');
              flash(`Delivery staff added! Share link: ${staffLoginUrl(createdId)}`);
              await loadAll();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Could not add delivery staff.');
            } finally {
              setStaffBusy(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label htmlFor="ds-name" className="block text-xs font-semibold text-ink">Rider Full Name</label>
            <input id="ds-name" required minLength={2} value={stName} onChange={(e) => setStName(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="ds-mob" className="block text-xs font-semibold text-ink">Mobile Number (for WhatsApp invite &amp; calls)</label>
            <input id="ds-mob" required pattern="[6-9][0-9]{9}" placeholder="9876543210" value={stMobile} onChange={(e) => setStMobile(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label htmlFor="ds-email" className="block text-xs font-semibold text-ink">Rider Gmail / Email (only this account can log in)</label>
            <input id="ds-email" type="email" required placeholder="rider@gmail.com" value={stEmail} onChange={(e) => setStEmail(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="ds-veh" className="block text-xs font-semibold text-ink">Vehicle Number (optional)</label>
            <input id="ds-veh" value={stVehicle} onChange={(e) => setStVehicle(e.target.value)} placeholder="BR-10-AB-1234" className="tap-target mt-1 w-full rounded-md border border-border-input px-3 text-sm font-mono" />
          </div>
          <fieldset>
            <legend className="text-xs font-semibold text-ink">Assigned Localities</legend>
            <div className="mt-1.5 max-h-36 space-y-1 overflow-y-auto rounded-md border border-border-hair bg-porcelain p-2">
              {(supplierMeta?.serviceAreas ?? []).map((a) => {
                const checked = stAreas.includes(a.id);
                return (
                  <label key={a.id} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setStAreas((prev) =>
                          checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                        )
                      }
                    />
                    <span>{a.locality} ({a.pincode})</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <button
            type="submit"
            disabled={staffBusy}
            className="tap-target-lg w-full rounded-md bg-petrol text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-100"
          >
            {staffBusy ? 'Adding…' : 'Create Rider & Personal Link'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
