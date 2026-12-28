import { api } from './api';

export type OfflineScanStatus = 'pending_sync' | 'synced' | 'conflict' | 'failed';

export interface OfflineScanItem {
  idempotencyKey: string;
  actorUserId: string;
  mode: 'DELIVER' | 'COLLECT';
  orderId: string;
  code: string;
  source: 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
  clientScannedAt: string;
  status: OfflineScanStatus;
  attempts: number;
  lastError?: string;
}

const DB_NAME = 'ow_offline_scans_v1';
const STORE_NAME = 'scans';
const MAX_ITEMS = 50;

const memoryFallback: OfflineScanItem[] = [];

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'idempotencyKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readAllRaw(): Promise<OfflineScanItem[]> {
  const db = await openDb();
  if (!db) return [...memoryFallback];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflineScanItem[]) ?? []);
    req.onerror = () => resolve([]);
  });
}

async function putRaw(item: OfflineScanItem): Promise<void> {
  const db = await openDb();
  if (!db) {
    const idx = memoryFallback.findIndex((i) => i.idempotencyKey === item.idempotencyKey);
    if (idx >= 0) memoryFallback[idx] = item;
    else memoryFallback.push(item);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function deleteRaw(key: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    const idx = memoryFallback.findIndex((i) => i.idempotencyKey === key);
    if (idx >= 0) memoryFallback.splice(idx, 1);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function listQueuedScansForUser(actorUserId: string): Promise<OfflineScanItem[]> {
  const all = await readAllRaw();
  return all
    .filter((i) => i.actorUserId === actorUserId)
    .sort((a, b) => a.clientScannedAt.localeCompare(b.clientScannedAt));
}

export async function countPendingForUser(actorUserId: string): Promise<number> {
  const items = await listQueuedScansForUser(actorUserId);
  return items.filter((i) => i.status === 'pending_sync' || i.status === 'conflict' || i.status === 'failed').length;
}

export async function countOtherUsersPending(actorUserId: string): Promise<number> {
  const all = await readAllRaw();
  return all.filter((i) => i.actorUserId !== actorUserId && i.status === 'pending_sync').length;
}

export async function enqueueOfflineScan(params: {
  actorUserId: string;
  mode: 'DELIVER' | 'COLLECT';
  orderId: string;
  code: string;
  source?: 'OFFLINE_SYNC' | 'MANUAL_ENTRY';
  idempotencyKey?: string;
}): Promise<OfflineScanItem> {
  const existing = await listQueuedScansForUser(params.actorUserId);
  if (existing.length >= MAX_ITEMS) {
    throw new Error('Offline scan queue is full (max 50). Connect to internet to sync first.');
  }
  const item: OfflineScanItem = {
    idempotencyKey: params.idempotencyKey ?? crypto.randomUUID(),
    actorUserId: params.actorUserId,
    mode: params.mode,
    orderId: params.orderId,
    code: params.code,
    source: params.source ?? 'OFFLINE_SYNC',
    clientScannedAt: new Date().toISOString(),
    status: 'pending_sync',
    attempts: 0,
  };
  await putRaw(item);
  return item;
}

export async function removeQueuedScan(idempotencyKey: string): Promise<void> {
  await deleteRaw(idempotencyKey);
}

/**
 * Replays pending scans strictly for the currently authenticated user via POST /api/v1/scans/sync.
 * Preserves CONFLICT / FAILED items for manual rider/admin review.
 */
export async function flushOfflineQueue(actorUserId: string): Promise<{
  synced: number;
  conflicts: number;
  failed: number;
}> {
  const items = await listQueuedScansForUser(actorUserId);
  const pending = items.filter((i) => i.status === 'pending_sync' || i.status === 'failed').slice(0, 25);
  if (pending.length === 0) return { synced: 0, conflicts: 0, failed: 0 };

  const res = await api.syncScans(
    pending.map((i) => ({
      idempotencyKey: i.idempotencyKey,
      mode: i.mode,
      orderId: i.orderId,
      code: i.code,
      source: i.source,
      clientScannedAt: i.clientScannedAt,
    }))
  );

  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  for (const r of res.results) {
    const orig = pending.find((p) => p.idempotencyKey === r.idempotencyKey);
    if (!orig) continue;
    if (r.status === 'SYNCED' || r.status === 'DUPLICATE') {
      await deleteRaw(orig.idempotencyKey);
      synced++;
    } else if (r.status === 'CONFLICT') {
      await putRaw({ ...orig, status: 'conflict', attempts: orig.attempts + 1, lastError: r.message });
      conflicts++;
    } else {
      await putRaw({ ...orig, status: 'failed', attempts: orig.attempts + 1, lastError: r.message });
      failed++;
    }
  }

  return { synced, conflicts, failed };
}
