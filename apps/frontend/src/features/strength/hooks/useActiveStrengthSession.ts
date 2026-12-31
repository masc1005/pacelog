import { useState, useEffect, useCallback, useRef } from 'react';
import type { ActiveStrengthSession } from '@pacelog/shared';
import { strengthApi } from '../../../services/strength.api';
import { useAuth } from '../../../contexts/AuthContext';

type SessionState = {
  session: ActiveStrengthSession | null;
  isLoading: boolean;
  error: string | null;
};

const RECOVERY_KEY = 'pacelog_strength_session_id';
const ACTIVE_SESSION_CACHE_KEY = 'pacelog_strength_active_session_snapshot';

export function normalizeActiveSession(
  candidate: ActiveStrengthSession | { status?: string } | null | undefined
): ActiveStrengthSession | null {
  if (!candidate || typeof candidate.status !== 'string') return null;
  if (!['active', 'paused', 'finishing'].includes(candidate.status)) {
    return null;
  }
  return candidate as ActiveStrengthSession;
}

// Estado compartilhado em nível de módulo para sincronizar múltiplos consumidores
// (ex.: ActiveStrengthSessionPage, StrengthHomePage e ActiveStrengthFloatingBar no MainLayout)
let sharedState: SessionState = {
  session: null,
  isLoading: true,
  error: null,
};
let activeUserId: string | null = null;
let hasFetchedInitial = false;
let fetchPromise: Promise<ActiveStrengthSession | null> | null = null;
let mutationVersion = 0;
let pendingMutationsCount = 0;
const listeners = new Set<(state: SessionState) => void>();

export function bumpStrengthMutationVersion(): number {
  mutationVersion += 1;
  return mutationVersion;
}

export function getStrengthMutationVersion(): number {
  return mutationVersion;
}

export function adjustStrengthPendingMutations(delta: number): void {
  pendingMutationsCount = Math.max(0, pendingMutationsCount + delta);
}

export function getStrengthPendingMutationsCount(): number {
  return pendingMutationsCount;
}

export function __resetActiveStrengthSessionStoreForTests(): void {
  sharedState = { session: null, isLoading: true, error: null };
  activeUserId = null;
  hasFetchedInitial = false;
  fetchPromise = null;
  mutationVersion = 0;
  pendingMutationsCount = 0;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener(sharedState);
  }
}

function updateSharedState(next: SessionState) {
  sharedState = next;
  notifyListeners();
}

function persistRecoveryId(session: ActiveStrengthSession | null) {
  try {
    if (session) {
      localStorage.setItem(RECOVERY_KEY, session.id);
      localStorage.setItem(
        ACTIVE_SESSION_CACHE_KEY,
        JSON.stringify({
          userId: session.userId,
          session,
        })
      );
    } else {
      localStorage.removeItem(RECOVERY_KEY);
      localStorage.removeItem(ACTIVE_SESSION_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function loadCachedActiveSession(userId: string | null): ActiveStrengthSession | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; session?: ActiveStrengthSession };
    if (parsed?.userId !== userId) return null;
    return normalizeActiveSession(parsed.session);
  } catch {
    return null;
  }
}

export async function fetchActiveSessionFromServer(): Promise<ActiveStrengthSession | null> {
  if (fetchPromise) {
    return fetchPromise;
  }

  const versionAtStart = mutationVersion;
  const userAtStart = activeUserId;

  fetchPromise = (async () => {
    try {
      const rawSession = await strengthApi.getActiveSession();
      const session = normalizeActiveSession(rawSession);
      hasFetchedInitial = true;

      // Descarta resposta de GET atrasada se houve mutação otimista ou troca de usuário em trânsito
      if (
        activeUserId !== userAtStart ||
        mutationVersion !== versionAtStart ||
        pendingMutationsCount > 0
      ) {
        return sharedState.session;
      }

      persistRecoveryId(session);
      updateSharedState({ session, isLoading: false, error: null });
      return session;
    } catch {
      hasFetchedInitial = true;
      if (activeUserId !== userAtStart || mutationVersion !== versionAtStart) {
        return sharedState.session;
      }
      // Fallback offline PWA: preserva sessão ativa + progressionGuides + battleSnapshot do cache local
      const cachedOffline = sharedState.session ?? loadCachedActiveSession(userAtStart);
      if (cachedOffline) {
        updateSharedState({
          session: cachedOffline,
          isLoading: false,
          error: null,
        });
        return cachedOffline;
      }
      updateSharedState({
        ...sharedState,
        isLoading: false,
        error: 'Não foi possível verificar a sessão ativa.',
      });
      return null;
    } finally {
      fetchPromise = null;
    }
  })();

  return fetchPromise;
}

/**
 * Hook principal de gerenciamento da sessão ativa de musculação.
 * - Recupera sessão ao montar (verificando backend)
 * - Ignora/limpa automaticamente sessões com status completed/cancelled/abandoned
 * - Reseta cache em memória caso o usuário autenticado mude (logout/login)
 * - Compartilha estado reativo entre todas as instâncias montadas
 */
export function useActiveStrengthSession() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<SessionState>(sharedState);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    const listener = (nextState: SessionState) => {
      if (isMounted.current) {
        setState(nextState);
      }
    };
    listeners.add(listener);
    setState(sharedState);

    return () => {
      isMounted.current = false;
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (activeUserId !== userId) {
      activeUserId = userId;
      hasFetchedInitial = false;
      fetchPromise = null;
      if (!userId) {
        persistRecoveryId(null);
        updateSharedState({ session: null, isLoading: false, error: null });
        return;
      }
      updateSharedState({ session: null, isLoading: true, error: null });
    }

    if (!userId || hasFetchedInitial || fetchPromise) return;
    fetchActiveSessionFromServer();
  }, [userId]);

  const setSession = useCallback(
    (
      updater:
        | ActiveStrengthSession
        | null
        | ((prev: ActiveStrengthSession | null) => ActiveStrengthSession | null)
    ) => {
      bumpStrengthMutationVersion();
      const rawNext =
        typeof updater === 'function' ? updater(sharedState.session) : updater;
      const newSession = normalizeActiveSession(rawNext);
      hasFetchedInitial = true;
      persistRecoveryId(newSession);
      updateSharedState({ session: newSession, isLoading: false, error: null });
    },
    []
  );

  const refreshSession = useCallback(async (): Promise<ActiveStrengthSession | null> => {
    if (!userId) {
      persistRecoveryId(null);
      updateSharedState({ session: null, isLoading: false, error: null });
      return null;
    }
    return fetchActiveSessionFromServer();
  }, [userId]);

  const clearError = useCallback(() => {
    updateSharedState({ ...sharedState, error: null });
  }, []);

  return {
    session: state.session,
    isLoading: state.isLoading,
    error: state.error,
    setSession,
    refreshSession,
    clearError,
  };
}
