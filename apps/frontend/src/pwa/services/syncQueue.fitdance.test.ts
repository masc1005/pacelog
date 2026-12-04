import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SyncQueueItem } from '../pwa.types';

const inMemoryQueue = new Map<string, SyncQueueItem>();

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
  dbGetQueueItem: vi.fn(async (id: string) => inMemoryQueue.get(id) ?? null),
}));

import { enqueueOperation, processQueue, getQueueSnapshot } from './syncQueue.service';

describe('FitDance Offline PWA Sync Queue Compatibility', () => {
  beforeEach(() => {
    inMemoryQueue.clear();
    vi.restoreAllMocks();
  });

  it('enfileira criação e edição offline de sessão de FitDance e sincroniza em ordem FIFO sem erro', async () => {
    const sentRequests: Array<{ url: string; method: string; body: any }> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        sentRequests.push({
          url: String(url),
          method: init?.method || 'GET',
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      })
    );

    const clientUuid = '550e8400-e29b-41d4-a716-446655440099';

    await enqueueOperation(
      'create_session',
      {
        clientUuid,
        sportKey: 'fitdance',
        startedAt: '2026-12-03T20:00:00.000Z',
        durationSeconds: 3000,
        rpe: 7,
        sessionalLoad: 350,
        status: 'completed',
        metrics: {
          classFormat: 'academy_class',
          durationSeconds: 3000,
          songsCount: 14,
          caloriesBurned: 420,
          kcalPerMinute: 8.4,
          avgMinutesPerSong: 3.6,
          intensityIndex: 'Moderada',
          choreographyMastery: 4,
        },
      },
      {
        userId: 'athlete-1',
        clientUuid,
        entityTable: 'sessions',
        apiEndpoint: '/api/sessions',
        method: 'POST',
      }
    );

    await enqueueOperation(
      'update_session',
      {
        sportKey: 'fitdance',
        durationSeconds: 3300,
        rpe: 8,
        metrics: {
          classFormat: 'masterclass_event',
          songsCount: 16,
          caloriesBurned: 495,
          choreographyMastery: 5,
        },
      },
      {
        userId: 'athlete-1',
        clientUuid,
        entityTable: 'sessions',
        apiEndpoint: '/api/sessions/session-fitdance-1',
        method: 'PUT',
      }
    );

    expect(await getQueueSnapshot('athlete-1')).toHaveLength(2);

    const result = await processQueue('athlete-1');
    expect(result).toMatchObject({ synced: 2, failed: 0, skipped: 0 });
    expect(await getQueueSnapshot('athlete-1')).toHaveLength(0);

    expect(sentRequests).toHaveLength(2);
    expect(sentRequests[0].method).toBe('POST');
    expect(sentRequests[0].body.sportKey).toBe('fitdance');
    expect(sentRequests[0].body.metrics.classFormat).toBe('academy_class');
    expect(sentRequests[1].method).toBe('PUT');
    expect(sentRequests[1].body.metrics.classFormat).toBe('masterclass_event');
  });
});
