import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, LogOut, MapPin, Phone, QrCode, RefreshCw, Truck, UploadCloud, AlertTriangle } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { Modal } from '../../components/Modal';
import { OfflineBanner } from '../../components/OfflineBanner';
import { QrScannerModal } from '../../components/QrScannerModal';
import { StatusBadge } from '../../components/StatusBadge';
import { buildMapsSearchLink, buildTelLink } from '../../config/brand';
import { useAuth } from '../../hooks/useAuth';
import { api, ApiError } from '../../services/api';
import {
  enqueueOfflineScan,
  flushOfflineQueue,
  listQueuedScansForUser,
  removeQueuedScan,
  type OfflineScanItem,
} from '../../services/offlineQueue';

export default function DeliveryPortal() {
  const { profile, logout } = useAuth();
  const userId = profile?.user.id ?? '';
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [custody, setCustody] = useState<Array<Record<string, unknown>>>([]);
  const [queue, setQueue] = useState<OfflineScanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Active scan modal
  const [scanOrder, setScanOrder] = useState<Record<string, unknown> | null>(null);
  const [scanMode, setScanMode] = useState<'DELIVER' | 'COLLECT'>('DELIVER');
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Rider unconfirmed collection report (#59 DEC-06)
  const [reportOrder, setReportOrder] = useState<Record<string, unknown> | null>(null);
  const [repMethod, setRepMethod] = useState<'Cash' | 'UPI'>('Cash');
  const [repRupees, setRepRupees] = useState('');
  const [repUtr, setRepUtr] = useState('');
  const [repNote, setRepNote] = useState('');

  // Report issue modal
  const [issueOrder, setIssueOrder] = useState<Record<string, unknown> | null>(null);
  const [issueReason, setIssueReason] = useState('');
  const [markFailed, setMarkFailed] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ord, cu, q] = await Promise.all([
        api.listOrders('?limit=50'),
        api.getMyCustody(),
        userId ? listQueuedScansForUser(userId) : Promise.resolve([]),
      ]);
      setOrders(ord.items);
      setCustody(cu.jarsInCustody);
      setQueue(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deliveries.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSyncQueue = async () => {
    if (!userId) return;
    try {
      const res = await flushOfflineQueue(userId);
      setNotice(`Synced ${res.synced}, Conflicts ${res.conflicts}, Failed ${res.failed}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed — stay online and retry.');
    }
  };

  const handleScan = useCallback(
    async (code: string, source: 'CAMERA' | 'MANUAL_ENTRY') => {
      if (!scanOrder || !userId) return;
      const orderId = String(scanOrder.id);
      const apiSource = source === 'MANUAL_ENTRY' ? 'MANUAL_ENTRY' : 'ONLINE';

      if (!navigator.onLine) {
        await enqueueOfflineScan({ actorUserId: userId, mode: scanMode, orderId, code, source: source === 'MANUAL_ENTRY' ? 'MANUAL_ENTRY' : 'OFFLINE_SYNC' });
        setScanFeedback({ ok: true, message: `Saved offline (pending_sync). Connect to sync.` });
        setQueue(await listQueuedScansForUser(userId));
        return;
      }

      try {
        const res =
          scanMode === 'DELIVER'
            ? await api.scanDeliver({ orderId, code, source: apiSource })
            : await api.scanCollect({ orderId, code, source: apiSource });
        setScanFeedback({ ok: true, message: res.message });
        await loadAll();
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          await enqueueOfflineScan({ actorUserId: userId, mode: scanMode, orderId, code, source: source === 'MANUAL_ENTRY' ? 'MANUAL_ENTRY' : 'OFFLINE_SYNC' });
          setScanFeedback({ ok: true, message: `Network dropped — saved offline (pending_sync).` });
          setQueue(await listQueuedScansForUser(userId));
        } else {
          setScanFeedback({ ok: false, message: err instanceof Error ? err.message : 'Scan rejected.' });
        }
      }
    },
    [scanOrder, scanMode, userId, loadAll]
  );

  const handleReportCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportOrder) return;
    setError(null);
    try {
      const amountPaise = Math.round(Number(repRupees) * 100);
      await api.staffReportCollection(String(reportOrder.id), {
        method: repMethod,
        amountPaise,
        ...(repMethod === 'UPI' && repUtr.trim() ? { upiUtrRef: repUtr.trim() } : {}),
        ...(repNote.trim() ? { note: repNote.trim() } : {}),
      });
      setReportOrder(null);
      setRepRupees('');
      setRepUtr('');
      setRepNote('');
      setNotice('Collection reported — marked Pending Admin Verification (balance unchanged until plant verifies).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not report collection.');
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueOrder) return;
    try {
      await api.staffReportIssue(String(issueOrder.id), { reason: issueReason.trim(), markFailed });
      setIssueOrder(null);
      setIssueReason('');
      setMarkFailed(false);
      setNotice('Issue reported to plant admin.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not report issue.');
    }
  };

  const pendingCount = queue.filter((q) => q.status !== 'synced').length;

  return (
    <div className="min-h-screen bg-porcelain text-ink">
      <OfflineBanner pendingCount={pendingCount} note="Offline mode: QR scans queue locally as pending_sync until reconnected." />
      <header className="bg-slate-deep text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <BrandMark variant="dark" withWordmark size={28} subtitle={`Delivery • ${profile?.staff?.name ?? profile?.user.name}`} />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh deliveries"
              className="tap-target inline-flex items-center rounded-md border border-white/25 px-2.5 text-white hover:bg-white/10"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="tap-target inline-flex items-center gap-1 rounded-md border border-white/25 px-3 text-xs font-semibold text-white hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Exit
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl space-y-5 px-4 py-5">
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

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-border-hair bg-surface p-3.5">
            <div className="text-xs font-semibold text-ink-muted">Assigned Stops</div>
            <div className="mt-1 text-2xl font-extrabold text-petrol tabular-nums">{orders.length}</div>
          </div>
          <div className="rounded-lg border border-border-hair bg-surface p-3.5">
            <div className="text-xs font-semibold text-ink-muted">Jars In Custody</div>
            <div className="mt-1 text-2xl font-extrabold text-ink tabular-nums">{custody.length}</div>
          </div>
          <div className="rounded-lg border border-border-hair bg-surface p-3.5">
            <div className="text-xs font-semibold text-ink-muted">Pending Sync</div>
            <div className="mt-1 text-2xl font-extrabold text-amber-text tabular-nums">{pendingCount}</div>
          </div>
        </div>

        {pendingCount > 0 && (
          <section className="rounded-lg border border-amber-300 bg-amber-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-amber-text">Offline Scan Queue ({pendingCount})</div>
              <button
                type="button"
                onClick={() => void handleSyncQueue()}
                className="tap-target inline-flex items-center gap-1.5 rounded-md bg-amber-solid px-3 text-xs font-semibold text-white"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                Sync Now
              </button>
            </div>
            <ul className="mt-2 divide-y divide-amber-300/60 text-xs">
              {queue.map((q) => (
                <li key={q.idempotencyKey} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="font-mono">
                    {q.mode} • {q.code.slice(0, 14)} ({q.status}) {q.lastError ? `— ${q.lastError}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await removeQueuedScan(q.idempotencyKey);
                        setQueue(await listQueuedScansForUser(userId));
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Could not dismiss queued scan.');
                      }
                    }}
                    className="tap-target rounded border border-accent-text px-3 py-1 text-xs font-semibold text-accent-text hover:bg-amber-100"
                  >
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-3">
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <Truck className="h-5 w-5 text-petrol" aria-hidden="true" />
            Delivery Queue
          </h1>
          {loading ? (
            <div className="rounded-lg border border-border-hair bg-surface p-6 text-center text-sm text-ink-muted">Loading…</div>
          ) : orders.length === 0 ? (
            <div className="rounded-lg border border-border-hair bg-surface p-6 text-sm text-ink-muted">
              No deliveries assigned yet.
            </div>
          ) : (
            orders.map((o) => {
              const addr = [String(o.customerAddress ?? ''), String(o.customerLocality ?? '')].filter(Boolean).join(', ');
              const deliveredCnt = Number(o.deliveredJarCount ?? 0);
              const reqQty = Number(o.quantity ?? 0);
              return (
                <article key={String(o.id)} className="rounded-lg border border-border-hair bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-sm font-bold text-ink tabular-nums">
                        {String(o.orderCode)} — {String(o.customerName)}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-muted">{addr}</div>
                      {Boolean(o.instructions) && (
                        <div className="mt-1 rounded bg-porcelain px-2 py-1 text-xs font-medium text-ink">
                          Note: {String(o.instructions)}
                        </div>
                      )}
                      <div className="mt-1.5 text-xs font-semibold text-ink tabular-nums">
                        Full scanned: {deliveredCnt} / {reqQty} • Empty collected: {Number(o.collectedJarCount ?? 0)}
                      </div>
                    </div>
                    <StatusBadge status={String(o.status)} />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={buildTelLink(String(o.customerMobile ?? ''))}
                      className="tap-target inline-flex items-center gap-1 rounded-md border border-border-hair px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Call
                    </a>
                    <a
                      href={buildMapsSearchLink(addr)}
                      target="_blank"
                      rel="noreferrer"
                      className="tap-target inline-flex items-center gap-1 rounded-md border border-border-hair px-3 text-xs font-semibold text-ink hover:bg-porcelain"
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Map
                    </a>
                    {(o.status === 'Preparing' || o.status === 'Accepted') && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.staffStartOrder(String(o.id));
                            setNotice(`Started delivery for ${String(o.orderCode)}.`);
                            await loadAll();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Could not start delivery.');
                          }
                        }}
                        className="tap-target-lg min-w-[48px] rounded-md bg-petrol px-3.5 text-xs font-semibold text-white hover:bg-petrol-dark"
                      >
                        Start Delivery
                      </button>
                    )}
                    {o.status === 'Out for Delivery' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setScanOrder(o);
                            setScanMode('DELIVER');
                            setScanFeedback(null);
                          }}
                          className="tap-target-lg inline-flex items-center gap-1 rounded-md bg-petrol px-3.5 text-xs font-semibold text-white hover:bg-petrol-dark"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Scan Full
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScanOrder(o);
                            setScanMode('COLLECT');
                            setScanFeedback(null);
                          }}
                          className="tap-target-lg inline-flex items-center gap-1 rounded-md border border-petrol bg-petrol-light px-3.5 text-xs font-semibold text-petrol"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Collect Empty
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.staffCompleteOrder(String(o.id));
                              setNotice(`Order ${String(o.orderCode)} completed.`);
                              await loadAll();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Cannot complete yet.');
                            }
                          }}
                          className="tap-target-lg rounded-md bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Complete
                        </button>
                      </>
                    )}
                    {(o.status === 'Out for Delivery' || o.status === 'Delivered') && (
                      <button
                        type="button"
                        onClick={() => setReportOrder(o)}
                        className="tap-target inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-soft px-3 text-xs font-semibold text-amber-text"
                      >
                        <Banknote className="h-3.5 w-3.5" aria-hidden="true" /> Report Collection
                      </button>
                    )}
                    {o.status !== 'Delivered' && o.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => setIssueOrder(o)}
                        className="tap-target inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Issue
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      <QrScannerModal
        open={Boolean(scanOrder)}
        title={`${scanMode === 'DELIVER' ? 'Scan Full Jar Handover' : 'Scan Empty Jar Pickup'} — ${String(scanOrder?.orderCode ?? '')}`}
        onClose={() => setScanOrder(null)}
        onScan={handleScan}
        continuous
        lastFeedback={scanFeedback}
      />

      <Modal open={Boolean(reportOrder)} title="Report Collection (Pending Admin Verification)" onClose={() => setReportOrder(null)}>
        <form onSubmit={handleReportCollection} className="space-y-3">
          <p className="rounded-md border border-amber-300 bg-amber-soft px-3 py-2 text-xs text-amber-text">
            This records an <strong>unconfirmed collection report</strong> for {String(reportOrder?.orderCode ?? '')} ({Number(reportOrder?.quantity ?? 0)} jar(s)). Enter the exact amount received — confirm payable ₹ with the customer or supplier plant. The customer&apos;s balance will not change until the supplier admin verifies it.
          </p>
          <div>
            <label htmlFor="rc-method" className="block text-xs font-semibold text-ink">Method</label>
            <select id="rc-method" value={repMethod} onChange={(e) => setRepMethod(e.target.value as 'Cash' | 'UPI')} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm">
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
            </select>
          </div>
          <div>
            <label htmlFor="rc-amt" className="block text-xs font-semibold text-ink">Amount Collected (₹)</label>
            <input id="rc-amt" type="number" min={1} required value={repRupees} onChange={(e) => setRepRupees(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm tabular-nums" />
          </div>
          {repMethod === 'UPI' && (
            <div>
              <label htmlFor="rc-utr" className="block text-xs font-semibold text-ink">UPI UTR Reference (optional)</label>
              <input id="rc-utr" pattern="[A-Za-z0-9]{8,22}" value={repUtr} onChange={(e) => setRepUtr(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm font-mono uppercase" />
            </div>
          )}
          <div>
            <label htmlFor="rc-note" className="block text-xs font-semibold text-ink">Note (optional)</label>
            <input id="rc-note" maxLength={250} value={repNote} onChange={(e) => setRepNote(e.target.value)} className="tap-target mt-1 w-full rounded-md border border-border-hair px-3 text-sm" />
          </div>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-petrol px-4 text-sm font-semibold text-white hover:bg-petrol-dark">
            Send Report to Admin
          </button>
        </form>
      </Modal>

      <Modal open={Boolean(issueOrder)} title={`Report Issue — ${String(issueOrder?.orderCode ?? '')}`} onClose={() => setIssueOrder(null)}>
        <form onSubmit={handleReportIssue} className="space-y-3">
          <div>
            <label htmlFor="iss-reason" className="block text-xs font-semibold text-ink">Issue Reason</label>
            <textarea id="iss-reason" required minLength={5} rows={3} value={issueReason} onChange={(e) => setIssueReason(e.target.value)} className="mt-1 w-full rounded-md border border-border-hair p-3 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-ink">
            <input type="checkbox" checked={markFailed} onChange={(e) => setMarkFailed(e.target.checked)} />
            Mark order as Failed
          </label>
          <button type="submit" className="tap-target-lg w-full rounded-md bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800">
            Submit Issue Report
          </button>
        </form>
      </Modal>
    </div>
  );
}
