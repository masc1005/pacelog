import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SyncQueueItem } from '../pwa.types';

const inMemoryQueue = new Map<string, SyncQueueItem>();
const invalidateFrontendRankingCacheSpy = vi.fn();

vi.mock('../../features/ranking/hooks/useRankingSummary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/ranking/hooks/useRankingSummary')>();
  return {
    ...actual,
    invalidateFrontendRankingCache: () => {
      invalidateFrontendRankingCacheSpy();
      return actual.invalidateFrontendRankingCache();
    },
  };
});

vi.mock('./indexedDb.service', () => ({
  dbPutQueueItem: vi.fn(async (item: SyncQueueItem) => {
    inMemoryQueue.set(item.id, { ...item });
  }),
  dbGetQueueItemsByUser: vi.fn(async (userId: string) =>
    Array.from(inMemoryQueue.values()).filter((i) => i.userId === userId)
  ),
  dbDeleteQueueItem: vi.fn(async (id: string) => {
    inMemoryQueue.delete(id);
  }),
  dbGetQueueItem: vi.fn(async (id: string) => inMemoryQueue.get(id) ?? undefined),
}));

import { enqueueOperation, processQueue, getQueueSnapshot } from './syncQueue.service';
import { getSwrEntry, setSwrEntry, clearAllSwrCache } from '../../lib/swrCache';

describe('SyncQueue Service — FIFO estrito, 401 vs 403, 409 conflict, lastError e SWR', () => {
  beforeEach(() => {
    inMemoryQueue.clear();
    clearAllSwrCache();
    invalidateFrontendRankingCacheSpy.mockClear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('aborta o restante do grupo em 400 (FIFO estrito) sem bloquear grupos de outras entidades e salva lastError como string', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const key = `${init?.method} ${url}`;
        calls.push(key);
        if (String(url).includes('/api/sessions') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              error: { code: 'VALIDATION_ERROR', message: 'Distância inválida' },
            }),
            { status: 400 }
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      })
    );

    const sameUuid = '11111111-1111-4111-8111-111111111111';
    const otherUuid = '22222222-2222-4222-8222-222222222222';

    const first = await enqueueOperation('create_session', { a: 1 }, {
      userId: 'u1',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    });
    const second = await enqueueOperation('update_session', { a: 2 }, {
      userId: 'u1',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions/1',
      method: 'PUT',
    });
    await enqueueOperation('create_goal', { title: 'Meta 10km' }, {
      userId: 'u1',
      clientUuid: otherUuid,
      entityTable: 'goals',
      apiEndpoint: '/api/goals',
      method: 'POST',
    });

    const result = await processQueue('u1');
    expect(result).toMatchObject({ failed: 1, synced: 1 });

    // O PUT do mesmo grupo NÃO pode ter sido enviado após o POST falhar com 400
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('POST');
    expect(calls[1]).toContain('/api/goals');

    const snapshot = await getQueueSnapshot('u1');
    const failedItem = snapshot.find((i) => i.id === first.id);
    const untouchedSecond = snapshot.find((i) => i.id === second.id);
    expect(failedItem?.status).toBe('failed');
    expect(failedItem?.lastError).toBe('Distância inválida');
    expect(failedItem?.lastError).not.toContain('[object Object]');
    expect(untouchedSecond?.status).toBe('pending');

    // 2ª execução da fila: o item #2 do mesmo clientUuid continua bloqueado enquanto o #1 estiver failed
    const result2 = await processQueue('u1');
    expect(result2).toMatchObject({ synced: 0, failed: 0, skipped: 1 });
    expect(calls).toHaveLength(2);
    const snapshot2 = await getQueueSnapshot('u1');
    expect(snapshot2.find((i) => i.id === second.id)?.status).toBe('pending');
  });

  it('aborta o grupo em 409, marca status como conflict e não reenvia em loop na próxima execução', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: { updatedAt: '2026-12-17T10:00:00.000Z', notes: 'remoto' },
        }),
        { status: 409 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const sameUuid = '33333333-3333-4333-8333-333333333333';
    const first = await enqueueOperation('update_session', { notes: 'local-1' }, {
      userId: 'u1',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions/1',
      method: 'PUT',
    });
    await enqueueOperation('update_session', { notes: 'local-2' }, {
      userId: 'u1',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions/1',
      method: 'PUT',
    });

    const onConflict = vi.fn();
    const res1 = await processQueue('u1', onConflict);
    expect(res1.conflicts).toHaveLength(1);
    expect(res1.conflicts[0].id).toBe(first.id);
    expect(res1.conflicts[0].status).toBe('conflict');
    expect(onConflict).toHaveBeenCalledTimes(1);
    // Segundo PUT do mesmo grupo abortado pelo break
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Na 2ª passagem, nem o item #1 em 'conflict' nem o item #2 do mesmo clientUuid são enviados
    const res2 = await processQueue('u1', onConflict);
    expect(res2).toMatchObject({ synced: 0, failed: 0, skipped: 1, conflicts: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onConflict).toHaveBeenCalledTimes(1);
    const snapshotAfter2 = await getQueueSnapshot('u1');
    expect(snapshotAfter2.find((i) => i.id === first.id)?.status).toBe('conflict');
    expect(snapshotAfter2.filter((i) => i.status === 'pending')).toHaveLength(1);
  });

  it('respeita FIFO durante janela de backoff (nextRetryAt futuro após 500) sem enviar o item #2 do mesmo clientUuid', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method} ${url}`);
        return new Response('Internal Server Error', { status: 500 });
      })
    );

    const sameUuid = '77777777-7777-4777-8777-777777777777';
    const first = await enqueueOperation('create_session', { step: 1 }, {
      userId: 'u-backoff',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    });
    const second = await enqueueOperation('update_session', { step: 2 }, {
      userId: 'u-backoff',
      clientUuid: sameUuid,
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions/1',
      method: 'PUT',
    });

    // 1ª execução: item #1 recebe 500 e ganha nextRetryAt no futuro; item #2 não é enviado
    const res1 = await processQueue('u-backoff');
    expect(res1).toMatchObject({ synced: 0, failed: 0, skipped: 1 });
    expect(calls).toHaveLength(1);

    const snap1 = await getQueueSnapshot('u-backoff');
    const firstAfter1 = snap1.find((i) => i.id === first.id);
    expect(firstAfter1?.status).toBe('pending');
    expect(firstAfter1?.nextRetryAt).toBeTruthy();
    expect(new Date(firstAfter1!.nextRetryAt!).getTime()).toBeGreaterThan(Date.now());

    // 2ª execução dentro da janela de backoff: item #2 continua bloqueado (break, não continue)
    const res2 = await processQueue('u-backoff');
    expect(res2).toMatchObject({ synced: 0, failed: 0, skipped: 1 });
    expect(calls).toHaveLength(1);
    const snap2 = await getQueueSnapshot('u-backoff');
    expect(snap2.find((i) => i.id === second.id)?.status).toBe('pending');
  });

  it('separa 401 (pausa fila inteira mantendo pending) de 403 (falha apenas o item/grupo sem travar a fila toda)', async () => {
    // Caso 401: pausa toda a fila
    const fetch401 = vi.fn(async () => new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), { status: 401 }));
    vi.stubGlobal('fetch', fetch401);

    await enqueueOperation('create_session', { a: 1 }, {
      userId: 'u-401',
      clientUuid: '44444444-4444-4444-8444-444444444441',
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    });
    await enqueueOperation('create_goal', { title: 'Meta' }, {
      userId: 'u-401',
      clientUuid: '44444444-4444-4444-8444-444444444442',
      entityTable: 'goals',
      apiEndpoint: '/api/goals',
      method: 'POST',
    });

    const res401 = await processQueue('u-401');
    expect(res401).toMatchObject({ synced: 0, failed: 0, skipped: 1 });
    expect(fetch401).toHaveBeenCalledTimes(1);
    const snap401 = await getQueueSnapshot('u-401');
    expect(snap401.every((i) => i.status === 'pending')).toBe(true);

    // Caso 403: não pausa a fila inteira; o próximo grupo continua sincronizando
    const fetch403 = vi.fn(async (url: string) => {
      if (String(url).includes('/api/sessions/forbidden')) {
        return new Response(
          JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Sem permissão' } }),
          { status: 403 }
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetch403);

    await enqueueOperation('update_session', { a: 1 }, {
      userId: 'u-403',
      clientUuid: '55555555-5555-4555-8555-555555555551',
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions/forbidden',
      method: 'PUT',
    });
    await enqueueOperation('create_goal', { title: 'Meta liberada' }, {
      userId: 'u-403',
      clientUuid: '55555555-5555-4555-8555-555555555552',
      entityTable: 'goals',
      apiEndpoint: '/api/goals',
      method: 'POST',
    });

    const res403 = await processQueue('u-403');
    expect(res403).toMatchObject({ failed: 1, synced: 1 });
    expect(fetch403).toHaveBeenCalledTimes(2);
    const snap403 = await getQueueSnapshot('u-403');
    expect(snap403).toHaveLength(1);
    expect(snap403[0].status).toBe('failed');
    expect(snap403[0].lastError).toBe('Sem permissão');
  });

  it('invalida prefixos SWR progress: e home: ao sincronizar sessions/strength e respeita navigator.locks', async () => {
    setSwrEntry('progress:overview', { ok: true });
    setSwrEntry('home:dashboard', { ok: true });
    setSwrEntry('other:entry', { keep: true });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    );

    const requestLock = vi.fn(async (_name: string, _opts: any, cb: (lock: any) => Promise<any>) =>
      cb({ name: 'pacelog_sync_queue' })
    );
    vi.stubGlobal('navigator', { locks: { request: requestLock } });

    await enqueueOperation('create_session', { sportKey: 'running' }, {
      userId: 'u-swr',
      clientUuid: '66666666-6666-4666-8666-666666666666',
      entityTable: 'sessions',
      apiEndpoint: '/api/sessions',
      method: 'POST',
    });

    const res = await processQueue('u-swr');
    expect(res.synced).toBe(1);
    expect(requestLock).toHaveBeenCalledWith(
      'pacelog_sync_queue',
      { ifAvailable: true },
      expect.any(Function)
    );
    expect(getSwrEntry('progress:overview')).toBeNull();
    expect(getSwrEntry('home:dashboard')).toBeNull();
    expect(getSwrEntry('other:entry')).not.toBeNull();

    // Se outra aba estiver segurando o lock (lock === null), retorna vazio sem chamar fetch
    const busyLock = vi.fn(async (_name: string, _opts: any, cb: (lock: any) => Promise<any>) =>
      cb(null)
    );
    vi.stubGlobal('navigator', { locks: { request: busyLock } });
    const skippedRes = await processQueue('u-swr');
    expect(skippedRes).toEqual({ synced: 0, failed: 0, skipped: 0, conflicts: [] });
  });

  it('invalida prefixos SWR e ranking para strength_sessions, goals, injuries, settings, readiness e schedule', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    );

    const cases: Array<{
      entityTable: string;
      expectRankingInvalidated: boolean;
      expectProgressCleared: boolean;
      expectHomeCleared: boolean;
    }> = [
      { entityTable: 'strength_sessions', expectRankingInvalidated: true, expectProgressCleared: true, expectHomeCleared: true },
      { entityTable: 'goals', expectRankingInvalidated: false, expectProgressCleared: true, expectHomeCleared: true },
      { entityTable: 'injuries', expectRankingInvalidated: true, expectProgressCleared: true, expectHomeCleared: true },
      { entityTable: 'settings', expectRankingInvalidated: true, expectProgressCleared: true, expectHomeCleared: true },
      { entityTable: 'readiness', expectRankingInvalidated: false, expectProgressCleared: true, expectHomeCleared: true },
      { entityTable: 'schedule', expectRankingInvalidated: false, expectProgressCleared: false, expectHomeCleared: true },
    ];

    for (const [idx, c] of cases.entries()) {
      clearAllSwrCache();
      invalidateFrontendRankingCacheSpy.mockClear();
      setSwrEntry('progress:overview', { ok: true });
      setSwrEntry('home:dashboard', { ok: true });
      setSwrEntry('other:entry', { keep: true });

      await enqueueOperation('update_settings', { idx }, {
        userId: `u-swr-${idx}`,
        clientUuid: `88888888-8888-4888-8888-88888888888${idx}`,
        entityTable: c.entityTable,
        apiEndpoint: `/api/${c.entityTable}`,
        method: 'POST',
      });

      const res = await processQueue(`u-swr-${idx}`);
      expect(res.synced).toBe(1);
      expect(invalidateFrontendRankingCacheSpy).toHaveBeenCalledTimes(
        c.expectRankingInvalidated ? 1 : 0
      );
      expect(getSwrEntry('home:dashboard') === null).toBe(c.expectHomeCleared);
      expect(getSwrEntry('progress:overview') === null).toBe(c.expectProgressCleared);
      expect(getSwrEntry('other:entry')).not.toBeNull();
    }
  });
});
