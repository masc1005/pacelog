import { useCallback, useEffect, useState } from 'react';
import type { InjuryDTO, InjuryStatus, CreateInjuryInput, UpdateInjuryInput } from '@pacelog/shared';
import { injuryApi } from '../../../services/injury.api';
import { enqueueOperation } from '../../../pwa/services/syncQueue.service';
import { useAuth } from '../../../contexts/AuthContext';

const INJURIES_UPDATED_EVENT = 'pacelog:injuries-updated';

function notifyInjuriesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(INJURIES_UPDATED_EVENT));
  }
}

export function useInjuries(initialStatus?: InjuryStatus) {
  const { user } = useAuth();
  const [injuries, setInjuries] = useState<InjuryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setInjuries(await injuryApi.list(initialStatus));
    } catch {
      // Silencioso em inicialização offline sem cache
    } finally {
      setLoading(false);
    }
  }, [initialStatus]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      void refresh();
    };
    window.addEventListener(INJURIES_UPDATED_EVENT, handleSync);
    return () => window.removeEventListener(INJURIES_UPDATED_EVENT, handleSync);
  }, [refresh]);

  const create = useCallback(async (payload: CreateInjuryInput) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!user?.id) throw new Error('Sessão offline sem usuário identificado.');
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const optimistic: InjuryDTO = {
        id,
        ...payload,
        status: 'active',
        occurredAt: payload.occurredAt ?? now,
        history: [{ severity: payload.severity, status: 'active', recordedAt: now }],
        createdAt: now,
        updatedAt: now,
      };
      await enqueueOperation('create_injury', payload as unknown as Record<string, unknown>, {
        userId: user.id,
        clientUuid: id,
        entityTable: 'injuries',
        apiEndpoint: '/api/injuries',
        method: 'POST',
      });
      setInjuries((current) => [optimistic, ...current]);
      notifyInjuriesUpdated();
      return optimistic;
    }
    const created = await injuryApi.create(payload);
    setInjuries((current) => [created, ...current]);
    notifyInjuriesUpdated();
    return created;
  }, [user?.id]);

  const update = useCallback(async (id: string, payload: UpdateInjuryInput) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!user?.id) throw new Error('Sessão offline sem usuário identificado.');
      await enqueueOperation('update_injury', payload as unknown as Record<string, unknown>, {
        userId: user.id,
        clientUuid: id,
        entityTable: 'injuries',
        apiEndpoint: `/api/injuries/${id}`,
        method: 'PATCH',
      });
      setInjuries((current) => current.map((item) =>
        item.id === id
          ? {
              ...item,
              ...payload,
              resolvedAt: payload.resolvedAt ?? item.resolvedAt,
              updatedAt: new Date().toISOString(),
            }
          : item
      ));
      notifyInjuriesUpdated();
      return;
    }
    const updated = await injuryApi.update(id, payload);
    setInjuries((current) => current.map((item) => item.id === id ? updated : item));
    notifyInjuriesUpdated();
  }, [user?.id]);

  const remove = useCallback(async (id: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!user?.id) throw new Error('Sessão offline sem usuário identificado.');
      await enqueueOperation('delete_injury', {}, {
        userId: user.id,
        clientUuid: id,
        entityTable: 'injuries',
        apiEndpoint: `/api/injuries/${id}`,
        method: 'DELETE',
      });
    } else {
      await injuryApi.remove(id);
    }
    setInjuries((current) => current.filter((item) => item.id !== id));
    notifyInjuriesUpdated();
  }, [user?.id]);

  return { injuries, loading, refresh, create, update, remove };
}
