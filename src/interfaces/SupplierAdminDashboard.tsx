import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  CreditCard,
  Droplets,
  LogOut,
  Menu,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  Customer,
  DeliverySlotId,
  DemoDatabaseState,
  Jar,
  JarStatus,
  PaymentMethod,
  PaymentRecord,
  UserAccount,
} from '../types/domain';
import { demoStore } from '../services/demoStore';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import {
  formatDateIST,
  formatDateTimeIST,
  formatINR,
  jarStatusBadgeClass,
  jarStatusLabel,
  orderStatusBadgeClass,
  paymentStatusBadgeClass,
  slotLabel,
  todayDateIST,
} from '../utils/format';

interface SupplierAdminDashboardProps {
  user: UserAccount;
  db: DemoDatabaseState;
  onLogout: () => void;
}

type AdminSection =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'subscriptions'
  | 'payments'
  | 'deliveries'
  | 'jars';

export const SupplierAdminDashboard: React.FC<SupplierAdminDashboardProps> = ({
  user,
  db,
  onLogout,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & search
  const [custSearch, setCustSearch] = useState('');
  const [jarSearch, setJarSearch] = useState('');
  const [jarStatusFilter, setJarStatusFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'OUTSTANDING'>('ALL');
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState<
    'ALL' | 'PENDING' | 'COMPLETED' | 'FAILED'
  >('ALL');

  // Modals / Drawers
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedJar, setSelectedJar] = useState<Jar | null>(null);
  const [assignOrderId, setAssignOrderId] = useState<string | null>(null);
  const [assignStaffId, setAssignStaffId] = useState<string>('STAFF-001');
  const [assignJarIds, setAssignJarIds] = useState<string[]>([]);

  const [payingRecord, setPayingRecord] = useState<PaymentRecord | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payNote, setPayNote] = useState<string>('');

  const supplier = useMemo(
    () => db.suppliers.find((s) => s.id === user.supplierId) ?? db.suppliers[0],
    [db.suppliers, user.supplierId]
  );

  // Scoped to supplierId
  const customers = useMemo(
    () => db.customers.filter((c) => c.supplierId === supplier.id),
    [db.customers, supplier.id]
  );
  const orders = useMemo(
    () => db.orders.filter((o) => o.supplierId === supplier.id),
    [db.orders, supplier.id]
  );
  const subscriptions = useMemo(
    () => db.subscriptions.filter((s) => s.supplierId === supplier.id),
    [db.subscriptions, supplier.id]
  );
  const payments = useMemo(
    () => db.payments.filter((p) => p.supplierId === supplier.id),
    [db.payments, supplier.id]
  );
  const jars = useMemo(
    () => db.jars.filter((j) => j.supplierId === supplier.id),
    [db.jars, supplier.id]
  );
  const staffList = useMemo(
    () => db.deliveryStaff.filter((s) => s.supplierId === supplier.id),
    [db.deliveryStaff, supplier.id]
  );

  const today = todayDateIST();

  // Overview KPIs
  const kpis = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === 'Active').length;
    const pausedSubs = subscriptions.filter((s) => s.status === 'Paused').length;
    const todaysOrders = orders.filter((o) => o.deliveryDate === today).length;
    const todaysDeliveries = orders.filter(
      (o) => o.deliveryDate === today && o.status !== 'Cancelled'
    ).length;
    const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
    const pendingPayments = payments.reduce((sum, p) => sum + p.outstandingAmount, 0);
    const totalCollected = payments.reduce((sum, p) => sum + p.amountPaid, 0);
    const cansDeliveredThisWeek = orders
      .filter((o) => o.status === 'Delivered')
      .reduce((sum, o) => sum + o.quantity, 0);

    const jarsWithCustomers = jars.filter((j) => j.status === 'WITH_CUSTOMER').length;
    const availableJars = jars.filter((j) => j.status === 'AVAILABLE_AT_PLANT').length;
    const jarsAwaitingReturn = jars.filter(
      (j) =>
        j.status === 'EMPTY_AWAITING_COLLECTION' ||
        j.status === 'RETURNED_TO_PLANT' ||
        j.status === 'UNDER_INSPECTION'
    ).length;
    const jarsWithStaff = jars.filter((j) => j.status === 'ASSIGNED_TO_DELIVERY_STAFF').length;
    const damagedJars = jars.filter((j) => j.status === 'DAMAGED').length;
    const missingJars = jars.filter((j) => j.status === 'MISSING').length;

    return {
      activeSubs,
      pausedSubs,
      todaysOrders,
      todaysDeliveries,
      pendingOrders,
      pendingPayments,
      totalCollected,
      cansDeliveredThisWeek,
      jarsWithCustomers,
      availableJars,
      jarsAwaitingReturn,
      jarsWithStaff,
      damagedJars,
      missingJars,
    };
  }, [subscriptions, orders, today, payments, jars]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleDemoReset = () => {
    if (
      window.confirm(
        'Reset all demo data back to the original seeded Bhagalpur dataset? Any changes made in this session will be replaced.'
      )
    ) {
      demoStore.resetDemoData();
      setSelectedCustomer(null);
      setSelectedJar(null);
      showToast('Demo environment reset to original seeded state.');
    }
  };

  const handleOpenAssignModal = (orderId: string) => {
    const ord = orders.find((o) => o.id === orderId);
    setAssignOrderId(orderId);
    setAssignStaffId(ord?.assignedStaffId ?? staffList[0]?.id ?? 'STAFF-001');
    setAssignJarIds([]);
  };

  const handleConfirmAssign = () => {
    if (!assignOrderId) return;
    const res = demoStore.assignStaffAndJarsToOrder(assignOrderId, assignStaffId, assignJarIds);
    if (!res.ok) {
      showToast(`Error: ${res.error}`);
      return;
    }
    setAssignOrderId(null);
    showToast(`Assigned ${assignStaffId} to ${assignOrderId} (${assignJarIds.length} jars).`);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord || payAmount <= 0) return;
    demoStore.recordPayment(payingRecord.id, payAmount, payMethod, user.id, payNote);
    setPayingRecord(null);
    setPayNote('');
    showToast(`Recorded ${formatINR(payAmount)} (${payMethod}) for ${payingRecord.id}.`);
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'subscriptions', label: 'Subscriptions', icon: Calendar },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'deliveries', label: 'Deliveries', icon: Truck },
    { id: 'jars', label: 'Jar Inventory & QR', icon: QrCode },
  ];

  const availableJarsForAssignment = jars.filter(
    (j) => j.status === 'AVAILABLE_AT_PLANT' || j.status === 'RESERVED_FOR_DELIVERY'
  );

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Sidebar (Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-200 bg-slate-900 text-slate-100 transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Organise Water</div>
              <div className="text-[11px] text-sky-300">Supplier Operations</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-slate-400 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 border-t border-slate-800 p-3 space-y-2">
          <button
            type="button"
            onClick={handleDemoReset}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Demo Reset
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Role
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900">{supplier.name}</h1>
              <div className="text-xs text-slate-500">
                FSSAI: {supplier.fssaiLicense} • Unit Price: {formatINR(supplier.pricePerCan)}
              </div>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            DEMO ENVIRONMENT • Asia/Kolkata
          </div>
        </header>

        {toast && (
          <div className="mx-6 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {toast}
          </div>
        )}

        <main className="flex-1 p-6 space-y-6">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: 'Total Customers', value: customers.length },
                  { label: 'Active Subscriptions', value: kpis.activeSubs },
                  { label: "Today's Orders", value: kpis.todaysOrders },
                  { label: 'Pending Orders', value: kpis.pendingOrders },
                  { label: 'Cans Delivered (Wk)', value: kpis.cansDeliveredThisWeek },
                  { label: 'Pending Payments', value: formatINR(kpis.pendingPayments) },
                  { label: 'Available Jars (Plant)', value: kpis.availableJars },
                  { label: 'Jars With Customers', value: kpis.jarsWithCustomers },
                  { label: 'Jars With Staff', value: kpis.jarsWithStaff },
                  { label: 'Awaiting Return/Insp', value: kpis.jarsAwaitingReturn },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="text-xs font-medium text-slate-500">{card.label}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900">{card.value}</div>
                  </div>
                ))}
              </div>

              {/* 3 Clean Operational Charts */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="text-sm font-bold text-slate-900">Weekly Order Volume</div>
                  <div className="mt-1 text-xs text-slate-500">Cans ordered across recent days</div>
                  <div className="mt-4 flex items-end gap-2 h-32">
                    {[
                      { day: 'Mon', val: 14 },
                      { day: 'Tue', val: 10 },
                      { day: 'Wed', val: 18 },
                      { day: 'Thu', val: 12 },
                      { day: 'Fri', val: 20 },
                      { day: 'Sat', val: 16 },
                      { day: 'Sun', val: 8 },
                    ].map((bar) => (
                      <div key={bar.day} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t-md bg-sky-600"
                          style={{ height: `${(bar.val / 22) * 100}%` }}
                          title={`${bar.val} cans`}
                        />
                        <span className="text-[10px] font-medium text-slate-500">{bar.day}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="text-sm font-bold text-slate-900">Subscription Distribution</div>
                  <div className="mt-1 text-xs text-slate-500">
                    Active vs Paused vs Cancelled plans
                  </div>
                  <div className="mt-5 space-y-3 text-xs">
                    {[
                      { label: 'Active', count: kpis.activeSubs, color: 'bg-emerald-600' },
                      { label: 'Paused', count: kpis.pausedSubs, color: 'bg-amber-500' },
                      {
                        label: 'Cancelled',
                        count: subscriptions.filter((s) => s.status === 'Cancelled').length,
                        color: 'bg-rose-500',
                      },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="mb-1 flex justify-between font-medium">
                          <span>{row.label}</span>
                          <span>{row.count}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full ${row.color}`}
                            style={{
                              width: `${
                                subscriptions.length > 0
                                  ? (row.count / subscriptions.length) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="text-sm font-bold text-slate-900">Payment Collection Overview</div>
                  <div className="mt-1 text-xs text-slate-500">Collected vs Outstanding</div>
                  <div className="mt-5 space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600">Collected</span>
                      <span className="font-bold text-emerald-700">
                        {formatINR(kpis.totalCollected)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600">Outstanding</span>
                      <span className="font-bold text-rose-600">
                        {formatINR(kpis.pendingPayments)}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-rose-100">
                      <div
                        className="h-full bg-emerald-600"
                        style={{
                          width: `${
                            kpis.totalCollected + kpis.pendingPayments > 0
                              ? (kpis.totalCollected /
                                  (kpis.totalCollected + kpis.pendingPayments)) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ORDERS */}
          {section === 'orders' && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Order Management ({orders.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Qty / Amt</th>
                      <th className="px-4 py-3">Date / Slot</th>
                      <th className="px-4 py-3">Staff</th>
                      <th className="px-4 py-3">Payment</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((ord) => {
                      const cust = customers.find((c) => c.id === ord.customerId);
                      const staff = staffList.find((s) => s.id === ord.assignedStaffId);
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">{ord.id}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{cust?.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {cust?.mobile} • {cust?.locality}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">{ord.quantity} cans</div>
                            <div className="text-slate-500">{formatINR(ord.totalAmount)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div>{formatDateIST(ord.deliveryDate)}</div>
                            <div className="text-[11px] text-slate-500">{slotLabel(ord.slotId)}</div>
                          </td>
                          <td className="px-4 py-3">{staff?.name ?? 'Unassigned'}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(
                                ord.paymentStatus
                              )}`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${orderStatusBadgeClass(
                                ord.status
                              )}`}
                            >
                              {ord.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {ord.status === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      demoStore.updateOrderStatus(ord.id, 'Accepted');
                                      showToast(`Order ${ord.id} accepted.`);
                                    }}
                                    className="rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      demoStore.updateOrderStatus(ord.id, 'Cancelled');
                                      showToast(`Order ${ord.id} rejected.`);
                                    }}
                                    className="rounded border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {ord.status === 'Accepted' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    demoStore.updateOrderStatus(ord.id, 'Preparing');
                                    showToast(`Order ${ord.id} preparing.`);
                                  }}
                                  className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Prepare
                                </button>
                              )}
                              {(ord.status === 'Accepted' ||
                                ord.status === 'Preparing' ||
                                ord.status === 'Out for Delivery') && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignModal(ord.id)}
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Assign Staff &amp; Jars
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CUSTOMERS */}
          {section === 'customers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Search customer name, mobile, or locality..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Locality</th>
                      <th className="px-4 py-3">Active Sub</th>
                      <th className="px-4 py-3">Cans Delivered</th>
                      <th className="px-4 py-3">Outstanding Bal</th>
                      <th className="px-4 py-3">Jars With Cust</th>
                      <th className="px-4 py-3">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers
                      .filter(
                        (c) =>
                          c.name.toLowerCase().includes(custSearch.toLowerCase()) ||
                          c.mobile.includes(custSearch) ||
                          c.locality.toLowerCase().includes(custSearch.toLowerCase())
                      )
                      .map((c) => {
                        const sub = subscriptions.find(
                          (s) => s.customerId === c.id && s.status === 'Active'
                        );
                        const cansDelivered = orders
                          .filter((o) => o.customerId === c.id && o.status === 'Delivered')
                          .reduce((s, o) => s + o.quantity, 0);
                        const bal = payments
                          .filter((p) => p.customerId === c.id)
                          .reduce((s, p) => s + p.outstandingAmount, 0);
                        const custJars = jars.filter(
                          (j) => j.currentCustomerId === c.id && j.status === 'WITH_CUSTOMER'
                        ).length;
                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{c.name}</div>
                              <div className="text-[11px] text-slate-500">{c.mobile}</div>
                            </td>
                            <td className="px-4 py-3">{c.locality}</td>
                            <td className="px-4 py-3">
                              {sub ? `${sub.cansPerDelivery}×${sub.deliveryDays.length}/wk` : '—'}
                            </td>
                            <td className="px-4 py-3">{cansDelivered}</td>
                            <td className="px-4 py-3 font-semibold text-rose-600">
                              {formatINR(bal)}
                            </td>
                            <td className="px-4 py-3 font-bold">{custJars}</td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomer(c)}
                                className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800"
                              >
                                View Profile
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBSCRIPTIONS */}
          {section === 'subscriptions' && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Subscription Management ({subscriptions.length})
                </h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Sub ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Weekly Amt</th>
                    <th className="px-4 py-3">Next Delivery</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subscriptions.map((sub) => {
                    const cust = customers.find((c) => c.id === sub.customerId);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-bold">{sub.id}</td>
                        <td className="px-4 py-3 font-semibold">{cust?.name}</td>
                        <td className="px-4 py-3">
                          {sub.cansPerDelivery} cans • {sub.deliveryDays.join(', ')}
                          <div className="text-[11px] text-slate-500">{slotLabel(sub.slotId)}</div>
                        </td>
                        <td className="px-4 py-3 font-bold text-sky-700">
                          {formatINR(sub.weeklyAmount)}
                        </td>
                        <td className="px-4 py-3">
                          {sub.nextDeliveryDate ? formatDateIST(sub.nextDeliveryDate) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              sub.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : sub.status === 'Paused'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            {sub.status === 'Active' && (
                              <button
                                type="button"
                                onClick={() => {
                                  demoStore.pauseSubscription(sub.id);
                                  showToast(`Paused ${sub.id}`);
                                }}
                                className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800"
                              >
                                Pause
                              </button>
                            )}
                            {sub.status === 'Paused' && (
                              <button
                                type="button"
                                onClick={() => {
                                  demoStore.resumeSubscription(sub.id);
                                  showToast(`Resumed ${sub.id}`);
                                }}
                                className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800"
                              >
                                Resume
                              </button>
                            )}
                            {sub.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => {
                                  demoStore.cancelSubscription(sub.id);
                                  showToast(`Cancelled ${sub.id}`);
                                }}
                                className="rounded border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* PAYMENTS */}
          {section === 'payments' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Payment Ledger (Append-Only)
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentFilter('ALL')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      paymentFilter === 'ALL'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    All ({payments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentFilter('OUTSTANDING')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      paymentFilter === 'OUTSTANDING'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Outstanding Only
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Billing Period</th>
                      <th className="px-4 py-3">Due</th>
                      <th className="px-4 py-3">Paid</th>
                      <th className="px-4 py-3">Outstanding</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments
                      .filter((p) =>
                        paymentFilter === 'OUTSTANDING' ? p.outstandingAmount > 0 : true
                      )
                      .map((p) => {
                        const cust = customers.find((c) => c.id === p.customerId);
                        return (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-semibold">{cust?.name}</td>
                            <td className="px-4 py-3">
                              {p.billingPeriod}
                              <div className="text-[11px] text-slate-400">
                                {p.entries.length} transaction(s)
                              </div>
                            </td>
                            <td className="px-4 py-3">{formatINR(p.amountDue)}</td>
                            <td className="px-4 py-3 text-emerald-700 font-semibold">
                              {formatINR(p.amountPaid)}
                            </td>
                            <td className="px-4 py-3 text-rose-600 font-bold">
                              {formatINR(p.outstandingAmount)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(
                                  p.status
                                )}`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {p.outstandingAmount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingRecord(p);
                                    setPayAmount(p.outstandingAmount);
                                  }}
                                  className="rounded-lg bg-sky-700 px-3 py-1.5 text-[11px] font-semibold text-white"
                                >
                                  Record Payment
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DELIVERIES (GROUPED BY TIME SLOT) */}
          {section === 'deliveries' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                <div className="text-xs font-semibold text-slate-600">
                  Filter by Delivery Status:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `All (${orders.length})` },
                      {
                        id: 'PENDING',
                        label: `Pending (${
                          orders.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled')
                            .length
                        })`,
                      },
                      {
                        id: 'COMPLETED',
                        label: `Completed (${
                          orders.filter((o) => o.status === 'Delivered').length
                        })`,
                      },
                      {
                        id: 'FAILED',
                        label: `Failed / Cancelled (${
                          orders.filter((o) => o.status === 'Cancelled').length
                        })`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDeliveryStatusFilter(f.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        deliveryStatusFilter === f.id
                          ? 'bg-sky-700 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {(['SLOT_MORNING', 'SLOT_AFTERNOON', 'SLOT_EVENING'] as DeliverySlotId[]).map(
                (slotId) => {
                  const slotOrders = orders.filter((o) => {
                    if (o.slotId !== slotId) return false;
                    if (deliveryStatusFilter === 'PENDING') {
                      return o.status !== 'Delivered' && o.status !== 'Cancelled';
                    }
                    if (deliveryStatusFilter === 'COMPLETED') {
                      return o.status === 'Delivered';
                    }
                    if (deliveryStatusFilter === 'FAILED') {
                      return o.status === 'Cancelled';
                    }
                    return true;
                  });
                  return (
                    <div
                      key={slotId}
                      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {slotLabel(slotId)}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {slotOrders.length} deliveries
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {slotOrders.map((ord) => {
                          const cust = customers.find((c) => c.id === ord.customerId);
                          const staff = staffList.find((s) => s.id === ord.assignedStaffId);
                          return (
                            <div
                              key={ord.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">
                                  <span className="font-mono">{ord.id}</span> • {cust?.name} (
                                  {cust?.locality}) •{' '}
                                  <span className="font-mono font-normal text-slate-600">
                                    {cust?.mobile}
                                  </span>
                                </div>
                                <div className="text-slate-500">
                                  {cust?.address} • Full req: {ord.quantity} | Empty exp:{' '}
                                  {ord.expectedEmptyJars} | Staff: {staff?.name ?? 'Unassigned'}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${orderStatusBadgeClass(
                                    ord.status
                                  )}`}
                                >
                                  {ord.status}
                                </span>
                                {ord.status !== 'Delivered' && ord.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAssignModal(ord.id)}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    Assign
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {slotOrders.length === 0 && (
                          <div className="px-5 py-4 text-xs text-slate-400">
                            No deliveries in this slot for the selected filter.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}

          {/* JAR INVENTORY & QR */}
          {section === 'jars' && (
            <div className="space-y-4">
              {/* Status summary strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {[
                  { label: 'Total Jars', val: jars.length },
                  { label: 'Available', val: kpis.availableJars },
                  { label: 'With Staff', val: kpis.jarsWithStaff },
                  { label: 'With Cust', val: kpis.jarsWithCustomers },
                  { label: 'Returned/Insp', val: kpis.jarsAwaitingReturn },
                  { label: 'Damaged', val: kpis.damagedJars },
                  { label: 'Missing', val: kpis.missingJars },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="text-[11px] text-slate-500">{s.label}</div>
                    <div className="text-xl font-bold text-slate-900">{s.val}</div>
                  </div>
                ))}
              </div>

              {/* Search & Register */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 flex-wrap gap-2">
                  <input
                    type="text"
                    value={jarSearch}
                    onChange={(e) => setJarSearch(e.target.value)}
                    placeholder="Search Jar ID or QR Token..."
                    className="w-64 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs"
                  />
                  <select
                    value={jarStatusFilter}
                    onChange={(e) => setJarStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="AVAILABLE_AT_PLANT">Available at Plant</option>
                    <option value="ASSIGNED_TO_DELIVERY_STAFF">With Delivery Staff</option>
                    <option value="WITH_CUSTOMER">With Customer</option>
                    <option value="EMPTY_AWAITING_COLLECTION">Empty Awaiting Collection</option>
                    <option value="RETURNED_TO_PLANT">Returned to Plant</option>
                    <option value="UNDER_INSPECTION">Under Inspection</option>
                    <option value="DAMAGED">Damaged</option>
                    <option value="MISSING">Missing</option>
                    <option value="RETIRED">Retired</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const jar = demoStore.registerNewJar(supplier.id);
                    setSelectedJar(jar);
                    showToast(`Registered ${jar.id} with unique QR token ${jar.qrToken}`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-800"
                >
                  <Plus className="h-4 w-4" />
                  Register New Jar
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Jar ID</th>
                      <th className="px-4 py-3">QR Token</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Assigned To</th>
                      <th className="px-4 py-3">Last Tx</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jars
                      .filter((j) => {
                        const matchQuery =
                          j.id.toLowerCase().includes(jarSearch.toLowerCase()) ||
                          j.qrToken.toLowerCase().includes(jarSearch.toLowerCase());
                        const matchStatus =
                          jarStatusFilter === 'ALL' || j.status === jarStatusFilter;
                        return matchQuery && matchStatus;
                      })
                      .map((jar) => {
                        const cust = customers.find((c) => c.id === jar.currentCustomerId);
                        const staff = staffList.find((s) => s.id === jar.currentStaffId);
                        return (
                          <tr key={jar.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">
                              {jar.id}
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                              {jar.qrToken}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${jarStatusBadgeClass(
                                  jar.status
                                )}`}
                              >
                                {jarStatusLabel(jar.status)}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {cust
                                ? `${cust.name} (${cust.id})`
                                : staff
                                  ? `${staff.name} (${staff.id})`
                                  : 'Plant'}
                            </td>
                            <td className="px-4 py-3 text-slate-500">
                              {formatDateTimeIST(jar.lastTransactionAt)}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setSelectedJar(jar)}
                                className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800"
                              >
                                QR &amp; Lifecycle
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: ASSIGN STAFF & JARS */}
      {assignOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Assign Staff &amp; Jars ({assignOrderId})
              </h3>
              <button
                type="button"
                onClick={() => setAssignOrderId(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Delivery Staff
              </label>
              <select
                value={assignStaffId}
                onChange={(e) => setAssignStaffId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.assignedAreas.join(', ')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Select Available Jars to Assign ({assignJarIds.length} selected)
              </label>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 p-2 space-y-1">
                {availableJarsForAssignment.map((j) => {
                  const checked = assignJarIds.includes(j.id);
                  return (
                    <label
                      key={j.id}
                      className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                    >
                      <span className="font-mono font-semibold">{j.id}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAssignJarIds((prev) =>
                            checked ? prev.filter((id) => id !== j.id) : [...prev, j.id]
                          )
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmAssign}
              className="w-full rounded-xl bg-sky-700 py-2.5 text-xs font-bold text-white"
            >
              Confirm Assignment
            </button>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PAYMENT */}
      {payingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Record Payment ({payingRecord.id})
              </h3>
              <button
                type="button"
                onClick={() => setPayingRecord(null)}
                className="text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              Outstanding: <span className="font-bold">{formatINR(payingRecord.outstandingAmount)}</span>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Amount Received (₹)</label>
              <input
                type="number"
                min={1}
                max={payingRecord.outstandingAmount}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Note</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="e.g. Partial UPI settlement"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white"
            >
              Append Payment Entry
            </button>
          </form>
        </div>
      )}

      {/* MODAL: JAR QR & LIFECYCLE */}
      {selectedJar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-base font-bold text-slate-900">{selectedJar.id}</h3>
              <button
                type="button"
                onClick={() => setSelectedJar(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <QrCodeDisplay
              jarId={selectedJar.id}
              qrToken={selectedJar.qrToken}
              supplierName={supplier.name}
            />

            {/* Plant Check-In & Admin Status Transitions */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Admin Plant Check-In &amp; Condition Actions
              </div>
              <div className="text-xs text-slate-600">
                Current Status:{' '}
                <span className="font-mono font-bold">{selectedJar.status}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { target: 'RETURNED_TO_PLANT', label: 'Check-In at Plant' },
                    { target: 'UNDER_INSPECTION', label: 'Start Inspection' },
                    { target: 'AVAILABLE_AT_PLANT', label: 'Mark Available' },
                    { target: 'DAMAGED', label: 'Mark Damaged' },
                    { target: 'MISSING', label: 'Mark Missing' },
                    { target: 'RETIRED', label: 'Retire Jar' },
                  ] as Array<{ target: JarStatus; label: string }>
                ).map((act) => (
                  <button
                    key={act.target}
                    type="button"
                    onClick={() => {
                      const res = demoStore.transitionJarByAdmin(
                        selectedJar.id,
                        act.target,
                        user.id
                      );
                      if (!res.ok) {
                        showToast(res.error);
                        return;
                      }
                      setSelectedJar(res.jar);
                      showToast(`${selectedJar.id} → ${act.target}`);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chronological Jar Timeline */}
            <div>
              <div className="mb-2 text-xs font-bold text-slate-900">
                Complete Jar Lifecycle Timeline
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {db.jarTransactions
                  .filter((t) => t.jarId === selectedJar.id)
                  .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs"
                    >
                      {t.verificationResult === 'SUCCESS' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                      )}
                      <div>
                        <div className="font-semibold text-slate-900">
                          {t.transactionType.replace(/_/g, ' ')} ({t.previousStatus} →{' '}
                          {t.newStatus})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateTimeIST(t.timestamp)} • {t.notes}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOMER PROFILE */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedCustomer.name}</h3>
                <div className="text-xs text-slate-500">
                  {selectedCustomer.id} • {selectedCustomer.mobile}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
              <div>Address: {selectedCustomer.address}</div>
              <div>Landmark: {selectedCustomer.landmark}</div>
              <div>Deposit Paid: {formatINR(selectedCustomer.depositPaid)}</div>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-bold text-slate-900">Recent Orders</div>
              <div className="space-y-1.5 text-xs">
                {orders
                  .filter((o) => o.customerId === selectedCustomer.id)
                  .map((o) => (
                    <div key={o.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span className="font-mono font-bold">{o.id}</span>
                      <span>
                        {o.quantity} cans • {o.status}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
