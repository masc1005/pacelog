import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SyncQueueItem } from '../pwa.types';
import {
  _resetIndexedDbConnectionForTests,
  dbGetQueueItemsByUser,
  dbPurgeUser,
  dbPutQueueItem,
} from './indexedDb.service';

function makeInvalidStateError(): Error {
  const err = new Error('The database connection is closing.');
  err.name = 'InvalidStateError';
  return err;
}

describe('IndexedDB Service — resiliência a conexão morta no iOS Safari', () => {
  beforeEach(() => {
    _resetIndexedDbConnectionForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reabre o banco uma única vez após InvalidStateError em runTransaction, dbGetQueueItemsByUser e dbPurgeUser e limpa handle em onclose/onversionchange', async () => {
    const itemsStore = new Map<string, SyncQueueItem>();
    let openCalls = 0;
    let shouldFailNextTransaction = false;
    const openedDbs: Array<{ onclose: (() => void) | null; onversionchange: (() => void) | null; close: ReturnType<typeof vi.fn> }> = [];

    const createFakeDb = () => {
      const db: any = {
        onclose: null,
        onversionchange: null,
        close: vi.fn(),
        objectStoreNames: { contains: () => true },
        transaction: vi.fn(() => {
          if (shouldFailNextTransaction) {
            shouldFailNextTransaction = false;
            throw makeInvalidStateError();
          }

          const tx: any = { oncomplete: null, onerror: null, error: null };
          const store: any = {
            put: (item: SyncQueueItem) => {
              const req: any = { onsuccess: null, onerror: null, result: item.id };
              queueMicrotask(() => {
                itemsStore.set(item.id, item);
                req.onsuccess?.();
              });
              return req;
            },
            index: () => ({
              getAll: () => {
                const req: any = { onsuccess: null, onerror: null, result: [] };
                queueMicrotask(() => {
                  req.result = Array.from(itemsStore.values());
                  req.onsuccess?.();
                });
                return req;
              },
              openCursor: () => {
                const req: any = { onsuccess: null, onerror: null, result: null };
                queueMicrotask(() => {
                  itemsStore.clear();
                  req.onsuccess?.({ target: { result: null } });
                  tx.oncomplete?.();
                });
                return req;
              },
            }),
          };

          tx.objectStore = () => store;
          return tx;
        }),
      };
      openedDbs.push(db);
      return db;
    };

    vi.stubGlobal('IDBKeyRange', { only: (v: unknown) => v });
    vi.stubGlobal('indexedDB', {
      open: vi.fn(() => {
        openCalls += 1;
        const req: any = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null };
        queueMicrotask(() => {
          req.result = createFakeDb();
          req.onsuccess?.();
        });
        return req;
      }),
    });

    const sampleItem: SyncQueueItem = {
      id: 'item-1',
      clientUuid: 'uuid-1',
      operationType: 'create_session',
      payload: {},
      entityTable: 'sessions',
      createdAt: '2026-12-17T10:00:00.000Z',
      attempts: 0,
      status: 'pending',
      userId: 'user-ios',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    };

    // 1. Primeira abertura normal
    await dbPutQueueItem(sampleItem);
    expect(openCalls).toBe(1);
    expect(typeof openedDbs[0].onclose).toBe('function');
    expect(typeof openedDbs[0].onversionchange).toBe('function');

    // 2. Simula InvalidStateError (conexão fechada pelo iOS em background) -> reabre 1x e completa
    shouldFailNextTransaction = true;
    const listed = await dbGetQueueItemsByUser('user-ios');
    expect(listed).toHaveLength(1);
    expect(openCalls).toBe(2);

    // 3. Simula onversionchange -> fecha handle e reabre na próxima operação
    openedDbs[1].onversionchange?.();
    expect(openedDbs[1].close).toHaveBeenCalledTimes(1);

    // 4. Simula InvalidStateError também em dbPurgeUser
    await dbPurgeUser('user-ios');
    expect(openCalls).toBe(3);

    shouldFailNextTransaction = true;
    await dbPurgeUser('user-ios');
    expect(openCalls).toBe(4);
  });
});
