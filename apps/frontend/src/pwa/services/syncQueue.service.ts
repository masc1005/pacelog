// ────────────────────────────────────────────────────────────────────────────
// Sync Queue Service
// Gerencia a fila de sincronização offline: enqueue, processamento FIFO,
// backoff exponencial, idempotência por clientUuid.
// ────────────────────────────────────────────────────────────────────────────

import type { SyncQueueItem, SyncOperationType } from '../pwa.types';
import {
  dbPutQueueItem,
  dbGetQueueItemsByUser,
  dbDeleteQueueItem,
  dbGetQueueItem,
} from './indexedDb.service';
import { API_BASE_URL } from '../../lib/api';
import { invalidateSwrByPrefix } from '../../lib/swrCache';
import { emitBossDefeatedEvent } from '../../features/ranking/components/BossDefeatedModal';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';

// ──────────────────────────────────────────────────────
// Configuração de backoff
// ──────────────────────────────────────────────────────
const BASE_DELAY_MS = 3_000;       // 3 segundos
const MAX_DELAY_MS = 5 * 60_000;   // 5 minutos
const MAX_AUTO_RETRIES = 10;        // após 10 tentativas vira "failed"

function backoffDelay(attempts: number): number {
  return Math.min(BASE_DELAY_MS * Math.pow(2, attempts), MAX_DELAY_MS);
}

// ──────────────────────────────────────────────────────
// Coordenação entre abas e componentes
// ──────────────────────────────────────────────────────
let isProcessingLocked = false;
export const SYNC_QUEUE_UPDATED_EVENT = 'pacelog:sync-queue-updated';

const broadcastChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('pacelog_sync_queue')
    : null;

function notifyQueueUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_QUEUE_UPDATED_EVENT));
  }
  try {
    broadcastChannel?.postMessage({ type: SYNC_QUEUE_UPDATED_EVENT });
  } catch {
    // Silencioso se BroadcastChannel não estiver disponível
  }
}

if (broadcastChannel && typeof window !== 'undefined') {
  broadcastChannel.onmessage = (event) => {
    if (event.data?.type === SYNC_QUEUE_UPDATED_EVENT) {
      window.dispatchEvent(new CustomEvent(SYNC_QUEUE_UPDATED_EVENT));
    }
  };
}

function resolveEndpointUrl(apiEndpoint: string): string {
  if (apiEndpoint.startsWith('http://') || apiEndpoint.startsWith('https://')) {
    return apiEndpoint;
  }
  const normalized = apiEndpoint.startsWith('/') ? apiEndpoint : `/${apiEndpoint}`;
  return `${API_BASE_URL}${normalized}`;
}

// ──────────────────────────────────────────────────────
// Enqueue
// ──────────────────────────────────────────────────────

interface EnqueueOptions {
  userId: string;
  clientUuid: string;
  entityTable: string;
  apiEndpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
}

export async function enqueueOperation(
  operationType: SyncOperationType,
  payload: Record<string, unknown>,
  options: EnqueueOptions
): Promise<SyncQueueItem> {
  const item: SyncQueueItem = {
    id: crypto.randomUUID(),
    clientUuid: options.clientUuid,
    operationType,
    payload,
    entityTable: options.entityTable,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastAttemptAt: undefined,
    lastError: undefined,
    status: 'pending',
    userId: options.userId,
    apiEndpoint: options.apiEndpoint,
    method: options.method,
  };

  await dbPutQueueItem(item);
  notifyQueueUpdated();
  return item;
}

// ──────────────────────────────────────────────────────
// Processamento da fila
// ──────────────────────────────────────────────────────

export type ProcessResult = {
  synced: number;
  failed: number;
  skipped: number;
  conflicts: SyncQueueItem[];
};

function extractReadableHttpError(data: any, status: number): string {
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message.trim();
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }
  if (typeof data?.error?.code === 'string' && data.error.code.trim()) {
    return data.error.code.trim();
  }
  return `HTTP ${status}`;
}

function invalidateCachesForSyncedEntity(entityTable: string): void {
  switch (entityTable) {
    case 'sessions':
    case 'strength_sessions':
    case 'strength':
    case 'settings':
      invalidateFrontendRankingCache();
      invalidateSwrByPrefix('progress:');
      invalidateSwrByPrefix('home:');
      break;
    case 'goals':
    case 'injuries':
    case 'readiness':
      invalidateSwrByPrefix('progress:');
      invalidateSwrByPrefix('home:');
      break;
    case 'schedule':
      invalidateSwrByPrefix('home:');
      break;
    default:
      break;
  }
}

async function executeProcessQueue(
  userId: string,
  onConflict?: (item: SyncQueueItem, remoteUpdatedAt: string, remoteData: Record<string, unknown>) => void
): Promise<ProcessResult> {
  const result: ProcessResult = { synced: 0, failed: 0, skipped: 0, conflicts: [] };

  const allItems = await dbGetQueueItemsByUser(userId);

  // Agrupar todos os itens (já ordenados por createdAt) por entityTable+clientUuid
  // ANTES de filtrar por status, para que um item anterior em failed/conflict bloqueie
  // o restante do grupo também em execuções subsequentes da fila.
  const groups = new Map<string, SyncQueueItem[]>();
  for (const item of allItems) {
    const key = `${item.entityTable}::${item.clientUuid}`;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  // Processar cada grupo sequencialmente
  let authPaused = false;
  for (const [, group] of groups) {
    if (authPaused) break;

    for (const item of group) {
      const latestItem = await dbGetQueueItem(item.id);
      if (!latestItem || latestItem.status === 'synced') {
        continue;
      }

      if (latestItem.status === 'failed' || latestItem.status === 'conflict') {
        result.skipped++;
        // Bloqueia operações posteriores do mesmo (entityTable, clientUuid) até resolução/descarte
        break;
      }

      if (latestItem.status !== 'pending' && latestItem.status !== 'syncing') {
        continue;
      }

      // Respeitar janela de backoff antes de reenviar (break para preservar FIFO estrito)
      if (latestItem.nextRetryAt && Date.now() < new Date(latestItem.nextRetryAt).getTime()) {
        result.skipped++;
        break;
      }

      // Marcar como syncing
      await dbPutQueueItem({ ...latestItem, status: 'syncing' });

      try {
        const url = resolveEndpointUrl(latestItem.apiEndpoint);
        const response = await fetch(url, {
          method: latestItem.method,
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: latestItem.method === 'DELETE' ? undefined : JSON.stringify(latestItem.payload),
        });

        if (response.ok || response.status === 204) {
          if (response.status !== 204) {
            const payloadData = await response.json().catch(() => null);
            const defeatedEvent =
              payloadData?.bossDefeatedEvent ?? payloadData?.data?.bossDefeatedEvent;
            if (defeatedEvent) {
              emitBossDefeatedEvent(defeatedEvent);
            }
          }
          invalidateCachesForSyncedEntity(latestItem.entityTable);
          // Sucesso — remover da fila
          await dbDeleteQueueItem(latestItem.id);
          result.synced++;
        } else if (response.status === 401) {
          // Sessão expirada offline — preservar item como pending para sincronizar após re-login
          await dbPutQueueItem({
            ...latestItem,
            status: 'pending',
            lastError: 'AUTH_REQUIRED',
            lastAttemptAt: new Date().toISOString(),
          });
          result.skipped++;
          authPaused = true;
          break;
        } else if (response.status === 409) {
          // Conflito — marcar como conflict para impedir loop infinito até resolução do usuário
          const data = await response.json().catch(() => ({}));
          const remoteUpdatedAt = data?.data?.updatedAt ?? data?.updatedAt ?? new Date().toISOString();
          const remoteData = data?.data ?? data ?? {};
          const conflictItem: SyncQueueItem = {
            ...latestItem,
            status: 'conflict',
            lastError: 'CONFLICT',
            lastAttemptAt: new Date().toISOString(),
          };
          result.conflicts.push(conflictItem);
          await dbPutQueueItem(conflictItem);
          onConflict?.(conflictItem, remoteUpdatedAt, remoteData);
          // Aborta o restante do grupo para preservar FIFO estrito
          break;
        } else if (response.status >= 400 && response.status < 500) {
          // Falha de validação/permissão (400, 403, 404, 422, etc.) — não retentar automaticamente
          const data = await response.json().catch(() => ({}));
          await dbPutQueueItem({
            ...latestItem,
            status: 'failed',
            lastError: extractReadableHttpError(data, response.status),
            lastAttemptAt: new Date().toISOString(),
            attempts: (latestItem.attempts ?? 0) + 1,
          });
          result.failed++;
          // Aborta o restante do grupo para preservar FIFO estrito (sem travar outros grupos)
          break;
        } else {
          // Falha de servidor (5xx) — retentar com backoff
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (err) {
        const newAttempts = (latestItem.attempts ?? 0) + 1;
        const lastError = err instanceof Error ? err.message : String(err);

        if (newAttempts >= MAX_AUTO_RETRIES) {
          // Excedeu tentativas — marcar como failed
          await dbPutQueueItem({
            ...latestItem,
            status: 'failed',
            attempts: newAttempts,
            lastError,
            lastAttemptAt: new Date().toISOString(),
            nextRetryAt: undefined,
          });
          result.failed++;
          break;
        } else {
          // Devolver para pending com backoff exponencial real via nextRetryAt
          const delay = backoffDelay(newAttempts);
          const now = Date.now();
          await dbPutQueueItem({
            ...latestItem,
            status: 'pending',
            attempts: newAttempts,
            lastError,
            lastAttemptAt: new Date(now).toISOString(),
            nextRetryAt: new Date(now + delay).toISOString(),
          });
          result.skipped++;
          // Encerra o grupo atual para preservar ordem FIFO até a janela de backoff expirar
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Processa todos os itens pendentes da fila para um usuário.
 * Respeita FIFO por (entityTable, clientUuid) e coordena entre abas via Web Locks API.
 * Retorna um resumo dos resultados.
 */
export async function processQueue(
  userId: string,
  onConflict?: (item: SyncQueueItem, remoteUpdatedAt: string, remoteData: Record<string, unknown>) => void
): Promise<ProcessResult> {
  const emptyResult: ProcessResult = { synced: 0, failed: 0, skipped: 0, conflicts: [] };

  const runWithLocalLock = async (): Promise<ProcessResult> => {
    if (isProcessingLocked) {
      return emptyResult;
    }

    isProcessingLocked = true;
    try {
      return await executeProcessQueue(userId, onConflict);
    } finally {
      isProcessingLocked = false;
      notifyQueueUpdated();
    }
  };

  const navLocks =
    typeof navigator !== 'undefined' &&
    navigator?.locks &&
    typeof navigator.locks.request === 'function'
      ? navigator.locks
      : null;

  if (navLocks) {
    const lockResult = await navLocks.request(
      'pacelog_sync_queue',
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          return emptyResult;
        }
        return runWithLocalLock();
      }
    );
    return lockResult ?? emptyResult;
  }

  return runWithLocalLock();
}

/** Remove item permanentemente da fila (dismiss de falhas pelo usuário) */
export async function dismissQueueItem(itemId: string): Promise<void> {
  await dbDeleteQueueItem(itemId);
  notifyQueueUpdated();
}

/** Obtém todos os itens da fila de um usuário (para exibição no indicador) */
export async function getQueueSnapshot(userId: string): Promise<SyncQueueItem[]> {
  return dbGetQueueItemsByUser(userId);
}
