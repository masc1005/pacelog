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

  it('rejeita a Promise de forma limpa quando tx.onabort é disparado', async () => {
    vi.stubGlobal('indexedDB', {
      open: vi.fn(() => {
        const req: any = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null };
        queueMicrotask(() => {
          req.result = {
            onclose: null,
            onversionchange: null,
            close: vi.fn(),
            objectStoreNames: { contains: () => true },
            transaction: vi.fn(() => {
              const tx: any = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                error: new Error('Safari aborted transaction in background'),
              };
              tx.objectStore = () => ({
                put: () => {
                  const putReq: any = { onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    tx.onabort?.();
                  });
                  return putReq;
                },
              });
              return tx;
            }),
          };
          req.onsuccess?.();
        });
        return req;
      }),
    });

    const sampleItem: SyncQueueItem = {
      id: 'item-abort',
      clientUuid: 'uuid-abort',
      operationType: 'create_session',
      payload: {},
      entityTable: 'sessions',
      createdAt: '2026-12-17T10:00:00.000Z',
      attempts: 0,
      status: 'pending',
      userId: 'user-abort',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    };

    await expect(dbPutQueueItem(sampleItem)).rejects.toThrow(
      'Safari aborted transaction in background'
    );
  });

  it('não invalida uma nova conexão recém-aberta quando duas chamadas concorrentes sofrem InvalidStateError', async () => {
    let openCalls = 0;

    const createDb = (id: number) => ({
      id,
      onclose: null,
      onversionchange: null,
      close: vi.fn(),
      objectStoreNames: { contains: () => true },
      transaction: vi.fn(() => {
        // A primeira conexão (id === 1) sempre lança InvalidStateError
        if (id === 1) {
          throw makeInvalidStateError();
        }
        const tx: any = { oncomplete: null, onerror: null, onabort: null, error: null };
        tx.objectStore = () => ({
          index: () => ({
            getAll: () => {
              const req: any = { onsuccess: null, onerror: null, result: [] };
              queueMicrotask(() => req.onsuccess?.());
              return req;
            },
          }),
        });
        return tx;
      }),
    });

    vi.stubGlobal('IDBKeyRange', { only: (v: unknown) => v });
    vi.stubGlobal('indexedDB', {
      open: vi.fn(() => {
        openCalls += 1;
        const currentId = openCalls;
        const req: any = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null };
        queueMicrotask(() => {
          req.result = createDb(currentId);
          req.onsuccess?.();
        });
        return req;
      }),
    });

    // Duas chamadas concorrentes pegam a mesma dbPromise #1, ambas falham com InvalidStateError,
    // mas apenas a primeira limpa dbPromise; a segunda reutiliza a conexão #2 sem forçar uma 3ª abertura.
    const [res1, res2] = await Promise.all([
      dbGetQueueItemsByUser('user-race'),
      dbGetQueueItemsByUser('user-race'),
    ]);

    expect(res1).toEqual([]);
    expect(res2).toEqual([]);
    expect(openCalls).toBe(2);
  });

  it('ignora onclose tardio de uma conexão antiga sem invalidar o handle da nova conexão', async () => {
    let openCalls = 0;
    let shouldFailNext = false;
    const openedDbs: Array<{ id: number; onclose: (() => void) | null }> = [];

    const createDb = (id: number) => {
      const db: any = {
        id,
        onclose: null,
        onversionchange: null,
        close: vi.fn(),
        objectStoreNames: { contains: () => true },
        transaction: vi.fn(() => {
          if (shouldFailNext) {
            shouldFailNext = false;
            throw makeInvalidStateError();
          }
          const tx: any = { oncomplete: null, onerror: null, onabort: null, error: null };
          tx.objectStore = () => ({
            index: () => ({
              getAll: () => {
                const req: any = { onsuccess: null, onerror: null, result: [] };
                queueMicrotask(() => req.onsuccess?.());
                return req;
              },
            }),
          });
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
        const id = openCalls;
        const req: any = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null, result: null };
        queueMicrotask(() => {
          req.result = createDb(id);
          req.onsuccess?.();
        });
        return req;
      }),
    });

    // Abre conexão #1
    await dbGetQueueItemsByUser('user-stale-close');
    expect(openCalls).toBe(1);

    // Força InvalidStateError para reabrir conexão #2
    shouldFailNext = true;
    await dbGetQueueItemsByUser('user-stale-close');
    expect(openCalls).toBe(2);

    // Evento tardio onclose da conexão antiga (#1) NÃO pode zerar dbPromise da conexão nova (#2)
    openedDbs[0].onclose?.();

    // Próxima leitura reutiliza conexão #2 sem chamar indexedDB.open uma 3ª vez
    await dbGetQueueItemsByUser('user-stale-close');
    expect(openCalls).toBe(2);
  });
});
