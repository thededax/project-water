import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Droplets,
  Home,
  LogOut,
  Minus,
  Package,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import type {
  DayOfWeek,
  DeliverySlotId,
  DemoDatabaseState,
  UserAccount,
} from '../types/domain';
import { demoStore } from '../services/demoStore';
import { calculateWeeklyAmount } from '../services/subscriptionEngine';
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

interface CustomerAppProps {
  user: UserAccount;
  db: DemoDatabaseState;
  onLogout: () => void;
}

type CustomerTab = 'home' | 'order' | 'subscriptions' | 'jars' | 'payments';

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const CustomerApp: React.FC<CustomerAppProps> = ({ user, db, onLogout }) => {
  const [tab, setTab] = useState<CustomerTab>('home');
  const [toast, setToast] = useState<string | null>(null);

  // Order form state
  const [qty, setQty] = useState(2);
  const [orderDate, setOrderDate] = useState(todayDateIST());
  const [orderSlot, setOrderSlot] = useState<DeliverySlotId>('SLOT_MORNING');
  const [instructions, setInstructions] = useState('');

  // Subscription builder state
  const [showSubForm, setShowSubForm] = useState(false);
  const [subCans, setSubCans] = useState(2);
  const [subDays, setSubDays] = useState<DayOfWeek[]>(['Mon', 'Wed', 'Fri']);
  const [subSlot, setSubSlot] = useState<DeliverySlotId>('SLOT_MORNING');
  const [subStart, setSubStart] = useState(todayDateIST());

  // Edit subscription modal state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editCans, setEditCans] = useState(2);
  const [editDays, setEditDays] = useState<DayOfWeek[]>(['Mon', 'Wed', 'Fri']);

  const customer = useMemo(
    () => db.customers.find((c) => c.id === user.customerId),
    [db.customers, user.customerId]
  );
  const supplier = useMemo(
    () => db.suppliers.find((s) => s.id === (customer?.supplierId ?? user.supplierId)),
    [db.suppliers, customer, user.supplierId]
  );

  const myOrders = useMemo(
    () => db.orders.filter((o) => o.customerId === customer?.id),
    [db.orders, customer?.id]
  );
  const mySubscriptions = useMemo(
    () => db.subscriptions.filter((s) => s.customerId === customer?.id),
    [db.subscriptions, customer?.id]
  );
  const myScheduled = useMemo(
    () =>
      db.scheduledDeliveries
        .filter((d) => d.customerId === customer?.id && d.status !== 'Cancelled')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [db.scheduledDeliveries, customer?.id]
  );
  const myPayments = useMemo(
    () => db.payments.filter((p) => p.customerId === customer?.id),
    [db.payments, customer?.id]
  );
  const myCurrentJars = useMemo(
    () =>
      db.jars.filter(
        (j) =>
          j.currentCustomerId === customer?.id &&
          (j.status === 'WITH_CUSTOMER' || j.status === 'EMPTY_AWAITING_COLLECTION')
      ),
    [db.jars, customer?.id]
  );
  const myJarTransactions = useMemo(
    () =>
      db.jarTransactions
        .filter((t) => t.customerId === customer?.id && t.verificationResult === 'SUCCESS')
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [db.jarTransactions, customer?.id]
  );

  const pricePerCan = supplier?.pricePerCan ?? 40;
  const activeSub = mySubscriptions.find((s) => s.status === 'Active');
  const pendingBalance = myPayments.reduce((sum, p) => sum + p.outstandingAmount, 0);

  const fullJarsDeliveredCount = myJarTransactions.filter(
    (t) => t.transactionType === 'DELIVERED_TO_CUSTOMER'
  ).length;
  const emptyJarsReturnedCount = myJarTransactions.filter(
    (t) => t.transactionType === 'COLLECTED_FROM_CUSTOMER'
  ).length;
  const awaitingCollectionCount = myCurrentJars.filter(
    (j) => j.status === 'EMPTY_AWAITING_COLLECTION'
  ).length;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    const order = demoStore.createOneTimeOrder({
      customerId: customer.id,
      quantity: qty,
      deliveryDate: orderDate,
      slotId: orderSlot,
      instructions,
    });
    setInstructions('');
    showToast(`Order ${order.id} placed for ${qty} cans (${formatINR(order.totalAmount)})!`);
  };

  const handleCreateSub = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || subDays.length === 0) return;
    const sub = demoStore.createSubscription({
      customerId: customer.id,
      cansPerDelivery: subCans,
      deliveryDays: subDays,
      slotId: subSlot,
      startDate: subStart,
    });
    setShowSubForm(false);
    showToast(`Weekly subscription ${sub.id} activated (${formatINR(sub.weeklyAmount)}/week)!`);
  };

  const toggleDay = (day: DayOfWeek, list: DayOfWeek[], setter: (d: DayOfWeek[]) => void) => {
    if (list.includes(day)) {
      if (list.length === 1) return;
      setter(list.filter((d) => d !== day));
    } else {
      setter([...list, day]);
    }
  };

  if (!customer) {
    return (
      <div className="p-6 text-center text-sm text-rose-600">
        Customer profile not found for this account.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      <div className="mx-auto max-w-md bg-slate-50 min-h-screen shadow-sm border-x border-slate-200">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-700 text-white">
                <Droplets className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Organise Water</div>
                <div className="text-[11px] font-medium text-amber-700">
                  DEMO • {customer.locality}, Bhagalpur
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch
            </button>
          </div>
        </header>

        {toast && (
          <div className="mx-4 mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            {toast}
          </div>
        )}

        <main className="p-4 space-y-4">
          {/* TAB: HOME */}
          {tab === 'home' && (
            <>
              <div className="rounded-2xl bg-sky-700 p-4 text-white shadow-sm">
                <div className="text-xs font-medium text-sky-100">Namaste, {customer.name}</div>
                <div className="mt-1 text-lg font-bold">{supplier?.name}</div>
                <div className="mt-0.5 text-xs text-sky-100">
                  {customer.address} • {customer.landmark}
                </div>
                <div className="mt-4 flex items-center justify-between rounded-xl bg-white/15 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] text-sky-100">20L RO Water Jar</div>
                    <div className="text-xl font-bold">{formatINR(pricePerCan)} / can</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('order')}
                    className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-sky-800 shadow-xs hover:bg-sky-50"
                  >
                    Order Water
                  </button>
                </div>
              </div>

              {/* Quick Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTab('jars')}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left hover:border-sky-300"
                >
                  <div className="text-xs font-medium text-slate-500">My Water Jars</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {myCurrentJars.length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-sky-700">
                    Deposit: {formatINR(customer.depositPaid)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payments')}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left hover:border-sky-300"
                >
                  <div className="text-xs font-medium text-slate-500">Pending Payment</div>
                  <div
                    className={`mt-1 text-2xl font-bold ${
                      pendingBalance > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(pendingBalance)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">View ledger →</div>
                </button>
              </div>

              {/* Active Subscription Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-slate-900">Active Subscription</div>
                  <button
                    type="button"
                    onClick={() => setTab('subscriptions')}
                    className="text-xs font-semibold text-sky-700"
                  >
                    Manage →
                  </button>
                </div>
                {activeSub ? (
                  <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span>Plan</span>
                      <span className="font-semibold text-slate-900">
                        {activeSub.cansPerDelivery} cans × {activeSub.deliveryDays.join(', ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Weekly Amount</span>
                      <span className="font-bold text-sky-700">
                        {formatINR(activeSub.weeklyAmount)} / week
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Next Delivery</span>
                      <span className="font-semibold text-slate-900">
                        {activeSub.nextDeliveryDate
                          ? `${formatDateIST(activeSub.nextDeliveryDate)} • ${slotLabel(activeSub.slotId)}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-slate-500">
                    No active weekly subscription.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setTab('subscriptions');
                        setShowSubForm(true);
                      }}
                      className="font-semibold text-sky-700 underline"
                    >
                      Start weekly plan
                    </button>
                  </div>
                )}
              </div>

              {/* Recent Orders */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-sm font-bold text-slate-900">Recent Orders</div>
                  <button
                    type="button"
                    onClick={() => setTab('order')}
                    className="text-xs font-semibold text-sky-700"
                  >
                    All Orders →
                  </button>
                </div>
                <div className="space-y-2.5">
                  {myOrders.slice(0, 3).map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div>
                        <div className="font-mono text-xs font-bold text-slate-900">
                          {ord.id} • {ord.quantity} cans
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateIST(ord.deliveryDate)} • {slotLabel(ord.slotId)}
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${orderStatusBadgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  ))}
                  {myOrders.length === 0 && (
                    <div className="text-xs text-slate-500">No orders placed yet.</div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB: ORDER & TRACK */}
          {tab === 'order' && (
            <>
              <form
                onSubmit={handlePlaceOrder}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4"
              >
                <div className="text-base font-bold text-slate-900">Order 20L Water Cans</div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Quantity (20L Cans)</div>
                    <div className="text-xs text-slate-500">{formatINR(pricePerCan)} per can</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-6 text-center text-lg font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(20, q + 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Delivery Date
                    </label>
                    <input
                      type="date"
                      value={orderDate}
                      min={todayDateIST()}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Time Slot
                    </label>
                    <select
                      value={orderSlot}
                      onChange={(e) => setOrderSlot(e.target.value as DeliverySlotId)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="SLOT_MORNING">Morning (7–10 AM)</option>
                      <option value="SLOT_AFTERNOON">Afternoon (12–3 PM)</option>
                      <option value="SLOT_EVENING">Evening (5–8 PM)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Delivery Instructions (Optional)
                  </label>
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g. Keep on 1st floor veranda"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <div>
                    <div className="text-xs text-slate-500">Total Amount</div>
                    <div className="text-xl font-bold text-slate-900">
                      {formatINR(qty * pricePerCan)}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-sky-700 px-6 py-3 text-sm font-bold text-white hover:bg-sky-800"
                  >
                    Confirm Order
                  </button>
                </div>
              </form>

              {/* Order Tracking List */}
              <div className="space-y-3">
                <div className="text-sm font-bold text-slate-900">Order Tracking</div>
                {myOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-slate-900">{ord.id}</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${orderStatusBadgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {supplier?.name} • {ord.quantity} cans ({formatINR(ord.totalAmount)})
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {formatDateIST(ord.deliveryDate)} • {slotLabel(ord.slotId)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(
                          ord.paymentStatus
                        )}`}
                      >
                        {ord.paymentStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* TAB: SUBSCRIPTIONS */}
          {tab === 'subscriptions' && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-base font-bold text-slate-900">Weekly Subscriptions</div>
                <button
                  type="button"
                  onClick={() => setShowSubForm((v) => !v)}
                  className="rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white"
                >
                  {showSubForm ? 'Close' : '+ New Plan'}
                </button>
              </div>

              {showSubForm && (
                <form
                  onSubmit={handleCreateSub}
                  className="rounded-2xl border border-sky-200 bg-white p-4 space-y-4"
                >
                  <div className="text-sm font-bold text-slate-900">Configure Weekly Plan</div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Cans per delivery</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSubCans((c) => Math.max(1, c - 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-bold">{subCans}</span>
                      <button
                        type="button"
                        onClick={() => setSubCans((c) => Math.min(10, c + 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-700">
                      Preferred Delivery Days
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_DAYS.map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day, subDays, setSubDays)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                            subDays.includes(day)
                              ? 'bg-sky-700 text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={subStart}
                        min={todayDateIST()}
                        onChange={(e) => setSubStart(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Time Slot
                      </label>
                      <select
                        value={subSlot}
                        onChange={(e) => setSubSlot(e.target.value as DeliverySlotId)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      >
                        <option value="SLOT_MORNING">Morning</option>
                        <option value="SLOT_AFTERNOON">Afternoon</option>
                        <option value="SLOT_EVENING">Evening</option>
                      </select>
                    </div>
                  </div>

                  {/* Live Weekly Calculation */}
                  <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
                    <div className="font-semibold">Weekly Calculation</div>
                    <div className="mt-1 font-mono">
                      {subCans} cans × {subDays.length} days = {subCans * subDays.length} cans ×{' '}
                      {formatINR(pricePerCan)} ={' '}
                      <span className="font-bold">
                        {formatINR(calculateWeeklyAmount(subCans, subDays, pricePerCan))} / week
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-sky-700 py-3 text-sm font-bold text-white"
                  >
                    Confirm Weekly Subscription
                  </button>
                </form>
              )}

              <div className="space-y-3">
                {mySubscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">{sub.id}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          sub.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : sub.status === 'Paused'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div>
                        <span className="font-semibold text-slate-900">
                          {sub.cansPerDelivery} cans/delivery
                        </span>{' '}
                        on {sub.deliveryDays.join(', ')}
                      </div>
                      <div>
                        Weekly Total:{' '}
                        <span className="font-bold text-sky-700">
                          {formatINR(sub.weeklyAmount)}/week
                        </span>
                      </div>
                      <div>Slot: {slotLabel(sub.slotId)}</div>
                    </div>

                    {editingSubId === sub.id && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">Edit Cans/Delivery</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={editCans}
                            onChange={(e) => setEditCans(Number(e.target.value))}
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ALL_DAYS.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => toggleDay(d, editDays, setEditDays)}
                              className={`rounded px-2 py-1 text-[11px] font-semibold ${
                                editDays.includes(d)
                                  ? 'bg-sky-700 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              demoStore.updateSubscriptionSchedule(sub.id, {
                                cansPerDelivery: editCans,
                                deliveryDays: editDays,
                              });
                              setEditingSubId(null);
                              showToast(`Subscription ${sub.id} updated.`);
                            }}
                            className="flex-1 rounded-lg bg-sky-700 py-1.5 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubId(null)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {sub.status !== 'Cancelled' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {sub.status === 'Active' ? (
                          <button
                            type="button"
                            onClick={() => {
                              demoStore.pauseSubscription(sub.id);
                              showToast(`Subscription ${sub.id} paused.`);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"
                          >
                            <Pause className="h-3.5 w-3.5" />
                            Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              demoStore.resumeSubscription(sub.id);
                              showToast(`Subscription ${sub.id} resumed.`);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Resume
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubId(sub.id);
                            setEditCans(sub.cansPerDelivery);
                            setEditDays(sub.deliveryDays);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            demoStore.cancelSubscription(sub.id);
                            showToast(`Subscription ${sub.id} cancelled.`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Upcoming Scheduled Deliveries */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2 text-sm font-bold text-slate-900">
                  Upcoming Scheduled Deliveries
                </div>
                <div className="space-y-2">
                  {myScheduled.slice(0, 6).map((sched) => (
                    <div
                      key={sched.id}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {formatDateIST(sched.scheduledDate)}
                        </span>{' '}
                        • {sched.quantity} cans
                      </div>
                      <span className="text-[11px] font-medium text-sky-700">{sched.status}</span>
                    </div>
                  ))}
                  {myScheduled.length === 0 && (
                    <div className="text-xs text-slate-500">
                      No upcoming scheduled deliveries (active subscription required).
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB: MY WATER JARS */}
          {tab === 'jars' && (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-base font-bold text-slate-900">MY WATER JARS</div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Verified jar custody record. Only authorised delivery staff &amp; plant admins
                  can scan physical jar movements.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-sky-50 p-3">
                    <div className="text-[11px] font-medium text-sky-700">Currently Assigned</div>
                    <div className="text-2xl font-bold text-sky-950">{myCurrentJars.length}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-[11px] font-medium text-slate-600">Jar Deposit</div>
                    <div className="text-2xl font-bold text-slate-900">
                      {formatINR(customer.depositPaid)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <div className="text-[11px] font-medium text-emerald-700">
                      Full Jars Delivered
                    </div>
                    <div className="text-xl font-bold text-emerald-900">
                      {fullJarsDeliveredCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3">
                    <div className="text-[11px] font-medium text-amber-700">Empty Returned</div>
                    <div className="text-xl font-bold text-amber-900">
                      {emptyJarsReturnedCount}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-600">Empty Jars Awaiting Collection</span>
                  <span className="font-bold text-slate-900">{awaitingCollectionCount}</span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2.5 text-sm font-bold text-slate-900">
                  Jars Currently With You
                </div>
                <div className="space-y-2">
                  {myCurrentJars.map((jar) => (
                    <div
                      key={jar.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                    >
                      <div>
                        <div className="font-mono text-xs font-bold text-slate-900">{jar.id}</div>
                        <div className="text-[11px] text-slate-500">
                          Updated {formatDateTimeIST(jar.lastTransactionAt)}
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${jarStatusBadgeClass(
                          jar.status
                        )}`}
                      >
                        {jarStatusLabel(jar.status)}
                      </span>
                    </div>
                  ))}
                  {myCurrentJars.length === 0 && (
                    <div className="text-xs text-slate-500">No jars currently assigned.</div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2.5 text-sm font-bold text-slate-900">
                  Jar Delivery &amp; Collection History
                </div>
                <div className="space-y-2.5">
                  {myJarTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="flex-1">
                        <div className="font-semibold text-slate-900">
                          <span className="font-mono">{tx.jarId}</span> —{' '}
                          {tx.transactionType.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateTimeIST(tx.timestamp)}
                          {tx.orderId ? ` • ${tx.orderId}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                  {myJarTransactions.length === 0 && (
                    <div className="text-xs text-slate-500">No jar transactions recorded yet.</div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB: PAYMENTS */}
          {tab === 'payments' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">Total Outstanding Balance</div>
                <div
                  className={`mt-1 text-2xl font-bold ${
                    pendingBalance > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {formatINR(pendingBalance)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Simulated billing ledger • Cash &amp; UPI supported
                </div>
              </div>

              <div className="text-sm font-bold text-slate-900">Payment History</div>
              {myPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{pay.billingPeriod}</span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${paymentStatusBadgeClass(
                        pay.status
                      )}`}
                    >
                      {pay.status}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Due: {formatINR(pay.amountDue)}</span>
                    <span>Paid: {formatINR(pay.amountPaid)}</span>
                    <span className="font-semibold text-rose-600">
                      Bal: {formatINR(pay.outstandingAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Method: {pay.method}</span>
                    <span>{formatDateIST(pay.paymentDate)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-md -translate-x-1/2 border-t border-slate-200 bg-white">
          {[
            { id: 'home', label: 'Home', icon: Home },
            { id: 'order', label: 'Order', icon: ShoppingBag },
            { id: 'subscriptions', label: 'Subs', icon: Calendar },
            { id: 'jars', label: 'My Jars', icon: Package },
            { id: 'payments', label: 'Payments', icon: CreditCard },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as CustomerTab)}
                className={`flex flex-1 flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
                  active ? 'text-sky-700' : 'text-slate-500'
                }`}
              >
                <Icon className="mb-0.5 h-5 w-5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
