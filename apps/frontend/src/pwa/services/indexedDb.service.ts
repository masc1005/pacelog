// ────────────────────────────────────────────────────────────────────────────
// IndexedDB Service
// Abstração leve sobre IndexedDB, sem dependências externas.
// Banco: pacelog_offline  — versão 1
// Object stores: sync_queue
// ────────────────────────────────────────────────────────────────────────────

import type { GpsSportSlug, GpsTrackPoint } from '@pacelog/shared';
import type { SyncQueueItem } from '../pwa.types';

const DB_NAME = 'pacelog_offline';
const DB_VERSION = 2;
const STORE_SYNC_QUEUE = 'sync_queue';
const STORE_ACTIVE_GPS = 'activeGpsSession';

export interface ActiveGpsSessionDraft {
  id: string; // chave fixa por usuário: `gps:${userId}`
  userId: string;
  sportSlug: GpsSportSlug;
  startedAtMs: number;
  accumulatedPausedMs: number;
  movingDurationSeconds: number;
  isPaused: boolean;
  pausedAtMs: number | null;
  autoPauseEnabled: boolean;
  audioSplitsEnabled: boolean;
  lastAnnouncedKm: number;
  points: GpsTrackPoint[];
  updatedAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function isInvalidStateError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: string }).name === 'InvalidStateError';
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  let currentPromise: Promise<IDBDatabase>;
  currentPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        const store = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('entityTable_clientUuid', ['entityTable', 'clientUuid'], {
          unique: false,
        });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_ACTIVE_GPS)) {
        const gpsStore = db.createObjectStore(STORE_ACTIVE_GPS, { keyPath: 'id' });
        gpsStore.createIndex('userId', 'userId', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        if (dbPromise === currentPromise) {
          dbPromise = null;
        }
      };
      db.onversionchange = () => {
        db.close();
        if (dbPromise === currentPromise) {
          dbPromise = null;
        }
      };
      resolve(db);
    };
    request.onerror = () => {
      if (dbPromise === currentPromise) {
        dbPromise = null;
      }
      reject(request.error);
    };
    request.onblocked = () => {
      if (dbPromise === currentPromise) {
        dbPromise = null;
      }
      reject(new Error('IndexedDB blocked — feche outras abas do PACELOG e tente novamente.'));
    };
  });

  dbPromise = currentPromise;
  return currentPromise;
}

async function withDbRetry<T>(operation: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const attemptPromise = openDb();
  try {
    const db = await attemptPromise;
    return await operation(db);
  } catch (err) {
    if (!isInvalidStateError(err)) {
      throw err;
    }
    if (dbPromise === attemptPromise) {
      dbPromise = null;
    }
    const reopenedDb = await openDb();
    return operation(reopenedDb);
  }
}

/** Utilitário interno para testes resetarem o handle em cache do IndexedDB. */
export function _resetIndexedDbConnectionForTests(): void {
  dbPromise = null;
}

function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return withDbRetry(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const request = fn(store);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      })
  );
}

// ────────────────────────────────────────────────────────────────────────────
// API pública — sync_queue
// ────────────────────────────────────────────────────────────────────────────

/** Insere ou substitui um item na fila */
export async function dbPutQueueItem(item: SyncQueueItem): Promise<void> {
  await runTransaction<IDBValidKey>(STORE_SYNC_QUEUE, 'readwrite', (store) =>
    store.put(item)
  );
}

/** Lê um item da fila pelo id */
export async function dbGetQueueItem(id: string): Promise<SyncQueueItem | undefined> {
  return runTransaction<SyncQueueItem | undefined>(STORE_SYNC_QUEUE, 'readonly', (store) =>
    store.get(id)
  );
}

/** Remove um item da fila pelo id */
export async function dbDeleteQueueItem(id: string): Promise<void> {
  await runTransaction<undefined>(STORE_SYNC_QUEUE, 'readwrite', (store) =>
    store.delete(id)
  );
}

/** Lista todos os itens da fila para um usuário específico, ordenados por createdAt */
export function dbGetQueueItemsByUser(userId: string): Promise<SyncQueueItem[]> {
  return withDbRetry(
    (db) =>
      new Promise<SyncQueueItem[]>((resolve, reject) => {
        const tx = db.transaction(STORE_SYNC_QUEUE, 'readonly');
        const store = tx.objectStore(STORE_SYNC_QUEUE);
        const index = store.index('userId');
        const request = index.getAll(IDBKeyRange.only(userId));
        request.onsuccess = () => {
          const items = (request.result as SyncQueueItem[]).sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
          resolve(items);
        };
        request.onerror = () => reject(request.error);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      })
  );
}

/**
 * Purga todos os dados de um usuário do IndexedDB.
 * Chamado no logout para evitar vazamento de dados entre atletas.
 */
export function dbPurgeUser(userId: string): Promise<void> {
  return withDbRetry(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
        const store = tx.objectStore(STORE_SYNC_QUEUE);
        const index = store.index('userId');
        const cursorRequest = index.openCursor(IDBKeyRange.only(userId));

        cursorRequest.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };
        cursorRequest.onerror = () => reject(cursorRequest.error);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      })
  );
}

// ────────────────────────────────────────────────────────────────────────────
// API pública — activeGpsSession (recuperação offline de gravação GPS)
// ────────────────────────────────────────────────────────────────────────────

export async function dbSaveActiveGpsSession(draft: ActiveGpsSessionDraft): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await runTransaction<IDBValidKey>(STORE_ACTIVE_GPS, 'readwrite', (store) =>
    store.put(draft)
  );
}

export async function dbGetActiveGpsSession(
  userId: string
): Promise<ActiveGpsSessionDraft | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  return runTransaction<ActiveGpsSessionDraft | undefined>(
    STORE_ACTIVE_GPS,
    'readonly',
    (store) => store.get(`gps:${userId}`)
  );
}

export async function dbClearActiveGpsSession(userId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await runTransaction<undefined>(STORE_ACTIVE_GPS, 'readwrite', (store) =>
    store.delete(`gps:${userId}`)
  );
}
