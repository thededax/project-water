import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  History,
  LogOut,
  MapPin,
  Phone,
  QrCode,
  Truck,
  User,
} from 'lucide-react';
import type { DemoDatabaseState, Order, UserAccount } from '../types/domain';
import { demoStore } from '../services/demoStore';
import type { ScanValidationResponse } from '../services/jarLifecycle';
import { QrScannerPanel } from '../components/QrScannerModal';
import {
  formatDateIST,
  formatDateTimeIST,
  orderStatusBadgeClass,
  slotLabel,
  todayDateIST,
} from '../utils/format';

interface DeliveryStaffAppProps {
  user: UserAccount;
  db: DemoDatabaseState;
  onLogout: () => void;
}

type StaffTab = 'today' | 'orders' | 'scanner' | 'history' | 'profile';
type ScanMode = 'DELIVER_FULL' | 'COLLECT_EMPTY';

export const DeliveryStaffApp: React.FC<DeliveryStaffAppProps> = ({ user, db, onLogout }) => {
  const [tab, setTab] = useState<StaffTab>('today');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [scanMode, setScanMode] = useState<ScanMode>('DELIVER_FULL');
  const [scanFeedback, setScanFeedback] = useState<ScanValidationResponse | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const staff = useMemo(
    () => db.deliveryStaff.find((s) => s.id === user.staffId),
    [db.deliveryStaff, user.staffId]
  );

  const assignedOrders = useMemo(
    () => db.orders.filter((o) => o.assignedStaffId === staff?.id),
    [db.orders, staff?.id]
  );

  const today = todayDateIST();
  const todaysOrders = assignedOrders.filter((o) => o.deliveryDate === today);
  const pendingOrders = assignedOrders.filter(
    (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
  );
  const completedOrders = assignedOrders.filter((o) => o.status === 'Delivered');

  const jarsToDeliverCount = pendingOrders.reduce(
    (sum, o) => sum + Math.max(0, o.quantity - o.deliveredFullJarIds.length),
    0
  );
  const emptyJarsToCollectCount = pendingOrders.reduce(
    (sum, o) => sum + Math.max(0, o.expectedEmptyJars - o.collectedEmptyJarIds.length),
    0
  );

  const activeOrder: Order | undefined = useMemo(
    () =>
      assignedOrders.find((o) => o.id === activeOrderId) ??
      pendingOrders[0] ??
      assignedOrders[0],
    [assignedOrders, activeOrderId, pendingOrders]
  );

  const activeCustomer = useMemo(
    () => db.customers.find((c) => c.id === activeOrder?.customerId),
    [db.customers, activeOrder?.customerId]
  );

  const jarsInMyCustody = useMemo(
    () =>
      db.jars.filter(
        (j) => j.status === 'ASSIGNED_TO_DELIVERY_STAFF' && j.currentStaffId === staff?.id
      ),
    [db.jars, staff?.id]
  );

  const handleOpenScannerForOrder = (orderId: string, mode: ScanMode) => {
    setActiveOrderId(orderId);
    setScanMode(mode);
    setScanFeedback(null);
    setTab('scanner');
  };

  const handleScanCode = (code: string) => {
    if (!activeOrder || !staff) return;
    const res =
      scanMode === 'DELIVER_FULL'
        ? demoStore.scanDeliverFullJar(activeOrder.id, staff.id, code)
        : demoStore.scanCollectEmptyJar(activeOrder.id, staff.id, code);
    setScanFeedback(res);
  };

  const handleCompleteDelivery = (order: Order) => {
    if (!staff) return;
    const res = demoStore.completeDelivery(order.id, staff.id);
    if (!res.ok) {
      setActionMsg(res.error);
      setTimeout(() => setActionMsg(null), 4000);
      return;
    }
    setActionMsg(`Order ${order.id} marked Delivered!`);
    setTimeout(() => setActionMsg(null), 3500);
  };

  const [problemOrderId, setProblemOrderId] = useState<string | null>(null);
  const [problemReason, setProblemReason] = useState('');

  // Helpful quick-pick jars for testing without a physical camera
  const quickPickJars = useMemo(() => {
    if (!activeOrder || !staff) return [];
    if (scanMode === 'DELIVER_FULL') {
      const assignedToOrder = db.jars
        .filter(
          (j) =>
            j.status === 'ASSIGNED_TO_DELIVERY_STAFF' &&
            j.currentStaffId === staff.id &&
            j.currentOrderId === activeOrder.id
        )
        .map((j) => ({ id: j.id, label: `${j.id} (Assigned)` }));
      const wrongCust = db.jars.find(
        (j) => j.status === 'WITH_CUSTOMER' && j.currentCustomerId !== activeOrder.customerId
      );
      return [
        ...assignedToOrder,
        ...(wrongCust ? [{ id: wrongCust.id, label: `${wrongCust.id} (Wrong Cust)` }] : []),
        { id: 'JAR-999999', label: 'JAR-999999 (Unknown)' },
      ];
    } else {
      const custJars = db.jars
        .filter(
          (j) =>
            (j.status === 'WITH_CUSTOMER' || j.status === 'EMPTY_AWAITING_COLLECTION') &&
            j.currentCustomerId === activeOrder.customerId
        )
        .map((j) => ({ id: j.id, label: `${j.id} (Cust Empty)` }));
      const otherCustJar = db.jars.find(
        (j) => j.status === 'WITH_CUSTOMER' && j.currentCustomerId !== activeOrder.customerId
      );
      return [
        ...custJars,
        ...(otherCustJar ? [{ id: otherCustJar.id, label: `${otherCustJar.id} (Wrong Cust)` }] : []),
        { id: 'JAR-999999', label: 'JAR-999999 (Unknown)' },
      ];
    }
  }, [activeOrder, db.jars, scanMode, staff]);

  const handleStartDelivery = (order: Order) => {
    demoStore.updateOrderStatus(order.id, 'Out for Delivery');
    setActionMsg(`Started delivery for ${order.id}.`);
    setTimeout(() => setActionMsg(null), 3500);
  };

  const handleSubmitProblem = (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    if (!staff) return;
    const res = demoStore.reportDeliveryProblem(orderId, staff.id, problemReason);
    if (!res.ok) {
      setActionMsg(res.error);
      setTimeout(() => setActionMsg(null), 4000);
      return;
    }
    setProblemOrderId(null);
    setProblemReason('');
    setActionMsg(`Problem reported for ${orderId}. Admin notified.`);
    setTimeout(() => setActionMsg(null), 3500);
  };

  if (!staff) {
    return (
      <div className="p-6 text-center text-sm text-rose-600">
        Delivery staff profile not found.
      </div>
    );
  }

  const renderOrderCard = (ord: Order) => {
    const cust = db.customers.find((c) => c.id === ord.customerId);
    return (
      <div
        key={ord.id}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between">
          <div>
            <span className="font-mono text-sm font-bold text-slate-900">{ord.id}</span>
            <span className="ml-2 text-xs text-slate-500">{slotLabel(ord.slotId)}</span>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${orderStatusBadgeClass(
              ord.status
            )}`}
          >
            {ord.status}
          </span>
        </div>

        <div className="space-y-1 text-xs">
          <div className="text-sm font-bold text-slate-900">{cust?.name ?? ord.customerId}</div>
          <div className="flex items-start gap-1.5 text-slate-600">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              {cust?.address} ({cust?.landmark})
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="font-mono">{cust?.mobile}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
          <div>
            <div className="text-[11px] text-slate-500">Full Jars Scanned</div>
            <div className="font-bold text-sky-800">
              {ord.deliveredFullJarIds.length} / {ord.quantity}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Empty Jars Collected</div>
            <div className="font-bold text-amber-800">
              {ord.collectedEmptyJarIds.length} / {ord.expectedEmptyJars}
            </div>
          </div>
        </div>

        {ord.status !== 'Delivered' && ord.status !== 'Cancelled' && (
          <div className="space-y-2">
            {(ord.status === 'Accepted' || ord.status === 'Preparing') && (
              <button
                type="button"
                onClick={() => handleStartDelivery(ord)}
                className="w-full rounded-xl bg-indigo-600 py-3 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Start Delivery
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleOpenScannerForOrder(ord.id, 'DELIVER_FULL')}
                className="rounded-xl bg-sky-700 py-3 text-xs font-bold text-white hover:bg-sky-800"
              >
                Scan Full Jar
              </button>
              <button
                type="button"
                onClick={() => handleOpenScannerForOrder(ord.id, 'COLLECT_EMPTY')}
                className="rounded-xl border border-amber-300 bg-amber-50 py-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                Collect Empty Jar
              </button>
              <button
                type="button"
                onClick={() => handleCompleteDelivery(ord)}
                className="rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Complete Delivery
              </button>
              <button
                type="button"
                onClick={() => {
                  setProblemOrderId(problemOrderId === ord.id ? null : ord.id);
                  setProblemReason('');
                }}
                className="rounded-xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                Report Problem
              </button>
            </div>
            {problemOrderId === ord.id && (
              <form
                onSubmit={(e) => handleSubmitProblem(e, ord.id)}
                className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2"
              >
                <input
                  type="text"
                  value={problemReason}
                  onChange={(e) => setProblemReason(e.target.value)}
                  placeholder="e.g. Missing empty jar / Customer unavailable"
                  className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs"
                  required
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    Submit Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setProblemOrderId(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-24">
      <div className="mx-auto max-w-md min-h-screen bg-slate-50 border-x border-slate-200">
        {/* Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold">{staff.name}</div>
                <div className="text-[11px] text-slate-300">
                  STAFF DEMO • {staff.vehicleNumber}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch
            </button>
          </div>
        </header>

        {actionMsg && (
          <div className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            {actionMsg}
          </div>
        )}

        <main className="p-4 space-y-4">
          {/* TAB: TODAY */}
          {tab === 'today' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Pending Deliveries</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {pendingOrders.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Completed</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700">
                    {completedOrders.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Jars to Deliver</div>
                  <div className="mt-1 text-2xl font-bold text-sky-700">{jarsToDeliverCount}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Empty to Collect</div>
                  <div className="mt-1 text-2xl font-bold text-amber-700">
                    {emptyJarsToCollectCount}
                  </div>
                </div>
              </div>

              <div className="text-sm font-bold text-slate-900">
                Today&apos;s Assigned Deliveries ({todaysOrders.length})
              </div>
              <div className="space-y-3">
                {todaysOrders.map(renderOrderCard)}
                {todaysOrders.length === 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    No deliveries scheduled for today.
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB: ALL ASSIGNED ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-3">
              <div className="text-sm font-bold text-slate-900">
                All Assigned Orders ({assignedOrders.length})
              </div>
              {assignedOrders.map(renderOrderCard)}
            </div>
          )}

          {/* TAB: QR SCANNER */}
          {tab === 'scanner' && (
            <div className="space-y-3">
              {activeOrder ? (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {activeOrder.id}
                      </span>
                      <span className="text-xs font-semibold text-sky-700">
                        {activeCustomer?.name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Full: {activeOrder.deliveredFullJarIds.length}/{activeOrder.quantity} • Empty:{' '}
                      {activeOrder.collectedEmptyJarIds.length}/{activeOrder.expectedEmptyJars}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setScanMode('DELIVER_FULL');
                          setScanFeedback(null);
                        }}
                        className={`rounded-xl py-2.5 text-xs font-bold ${
                          scanMode === 'DELIVER_FULL'
                            ? 'bg-sky-700 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        DELIVER FULL JAR
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScanMode('COLLECT_EMPTY');
                          setScanFeedback(null);
                        }}
                        className={`rounded-xl py-2.5 text-xs font-bold ${
                          scanMode === 'COLLECT_EMPTY'
                            ? 'bg-amber-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        COLLECT EMPTY JAR
                      </button>
                    </div>
                  </div>

                  {scanFeedback && (
                    <div
                      className={`rounded-2xl border p-4 ${
                        scanFeedback.valid
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : 'border-rose-300 bg-rose-50 text-rose-950'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {scanFeedback.valid ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                        )}
                        <div>
                          <div className="text-sm font-bold">{scanFeedback.title}</div>
                          <div className="mt-0.5 text-xs">{scanFeedback.message}</div>
                          {scanFeedback.jar && (
                            <div className="mt-1.5 font-mono text-[11px] opacity-80">
                              Jar: {scanFeedback.jar.id} • Status: {scanFeedback.jar.status}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <QrScannerPanel
                    modeLabel={
                      scanMode === 'DELIVER_FULL'
                        ? 'Scan Full Jar for Handover'
                        : 'Scan Empty Jar for Collection'
                    }
                    onScanCode={handleScanCode}
                    quickPickJars={quickPickJars}
                  />
                </>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  No active order selected for scanning.
                </div>
              )}
            </div>
          )}

          {/* TAB: DELIVERY HISTORY */}
          {tab === 'history' && (
            <div className="space-y-3">
              <div className="text-sm font-bold text-slate-900">
                Completed Deliveries ({completedOrders.length})
              </div>
              {completedOrders.map((ord) => {
                const cust = db.customers.find((c) => c.id === ord.customerId);
                return (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-bold text-slate-900">
                      <span className="font-mono">{ord.id}</span>
                      <span className="text-emerald-700">Delivered</span>
                    </div>
                    <div className="text-slate-700">
                      {cust?.name} • {ord.quantity} cans
                    </div>
                    <div className="text-slate-500">
                      {formatDateIST(ord.deliveryDate)} • Full Jars:{' '}
                      {ord.deliveredFullJarIds.join(', ') || '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB: PROFILE */}
          {tab === 'profile' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                <div className="text-base font-bold text-slate-900">{staff.name}</div>
                <div className="text-slate-600">Staff ID: {staff.id}</div>
                <div className="text-slate-600">Mobile: {staff.mobile}</div>
                <div className="text-slate-600">Vehicle: {staff.vehicleNumber}</div>
                <div className="text-slate-600">
                  Assigned Areas: {staff.assignedAreas.join(', ')}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2 text-sm font-bold text-slate-900">
                  Jars Currently in Your Custody ({jarsInMyCustody.length})
                </div>
                <div className="space-y-1.5">
                  {jarsInMyCustody.map((j) => (
                    <div
                      key={j.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-bold">{j.id}</span>
                      <span className="text-slate-500">
                        {j.currentOrderId ? `For ${j.currentOrderId}` : 'Empty — Return to Plant'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2 text-sm font-bold text-slate-900">Recent Jar Scans</div>
                <div className="space-y-2 text-xs">
                  {db.jarTransactions
                    .filter((t) => t.staffId === staff.id)
                    .slice(0, 6)
                    .map((t) => (
                      <div key={t.id} className="border-b border-slate-100 pb-1.5">
                        <span className="font-mono font-bold">{t.jarId}</span> —{' '}
                        {t.transactionType.replace(/_/g, ' ')} ({t.verificationResult})
                        <div className="text-[10px] text-slate-400">
                          {formatDateTimeIST(t.timestamp)}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-md -translate-x-1/2 border-t border-slate-200 bg-white">
          {[
            { id: 'today', label: 'Today', icon: Truck },
            { id: 'orders', label: 'Assigned', icon: ClipboardList },
            { id: 'scanner', label: 'QR Scan', icon: QrCode },
            { id: 'history', label: 'History', icon: History },
            { id: 'profile', label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as StaffTab)}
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
