import { useState, useEffect, useRef, useCallback } from 'react';
import type { ActiveStrengthSession } from '@pacelog/shared';

const SESSION_TIMER_STORAGE_PREFIX = 'pacelog:strength:session-timer:';
const TICK_INTERVAL_MS = 250;

export interface SessionTimerState {
  sessionId: string;
  startedAtMs: number;
  isPaused: boolean;
  pausedAtMs: number | null;
  accumulatedPausedMs: number;
}

function getStorageKey(sessionId: string): string {
  return `${SESSION_TIMER_STORAGE_PREFIX}${sessionId}`;
}

export function loadSessionTimerState(sessionId: string): SessionTimerState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(getStorageKey(sessionId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionTimerState>;
    if (
      parsed.sessionId !== sessionId ||
      typeof parsed.startedAtMs !== 'number' ||
      !Number.isFinite(parsed.startedAtMs) ||
      typeof parsed.isPaused !== 'boolean' ||
      typeof parsed.accumulatedPausedMs !== 'number' ||
      !Number.isFinite(parsed.accumulatedPausedMs)
    ) {
      return null;
    }
    return {
      sessionId,
      startedAtMs: parsed.startedAtMs,
      isPaused: parsed.isPaused,
      pausedAtMs:
        typeof parsed.pausedAtMs === 'number' && Number.isFinite(parsed.pausedAtMs)
          ? parsed.pausedAtMs
          : null,
      accumulatedPausedMs: Math.max(0, parsed.accumulatedPausedMs),
    };
  } catch {
    return null;
  }
}

export function saveSessionTimerState(state: SessionTimerState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getStorageKey(state.sessionId), JSON.stringify(state));
  } catch {
    // Ignora falha de quota/storage privado
  }
}

export function clearSessionTimerStorage(sessionId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (sessionId) {
      localStorage.removeItem(getStorageKey(sessionId));
      return;
    }
    // Remove chaves órfãs caso nenhum ID específico seja passado
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith(SESSION_TIMER_STORAGE_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignora falha de storage
  }
}

/**
 * Calcula o tempo decorrido líquido em milissegundos de forma 100% determinística
 * a partir de timestamps reais (Date.now()).
 */
export function computeSessionElapsedMs(
  state: SessionTimerState,
  nowMs: number = Date.now()
): number {
  const referenceMs = state.isPaused ? (state.pausedAtMs ?? nowMs) : nowMs;
  return Math.max(0, referenceMs - state.startedAtMs - state.accumulatedPausedMs);
}

/**
 * Transição pura de pausa do cronômetro da sessão.
 */
export function pauseSessionTimerState(
  state: SessionTimerState,
  nowMs: number = Date.now()
): SessionTimerState {
  if (state.isPaused) return state;
  return {
    ...state,
    isPaused: true,
    pausedAtMs: nowMs,
  };
}

/**
 * Transição pura de retomada do cronômetro da sessão, acumulando
 * exatamente o tempo que ficou pausado sem jamais somá-lo ao tempo ativo.
 */
export function resumeSessionTimerState(
  state: SessionTimerState,
  nowMs: number = Date.now()
): SessionTimerState {
  if (!state.isPaused) return state;
  const pausedDeltaMs = state.pausedAtMs !== null ? Math.max(0, nowMs - state.pausedAtMs) : 0;
  return {
    ...state,
    isPaused: false,
    pausedAtMs: null,
    accumulatedPausedMs: state.accumulatedPausedMs + pausedDeltaMs,
  };
}

/**
 * Reconcilia o estado vindo da sessão do backend com o estado persistido localmente
 * em localStorage, garantindo sobrevivência a reload/troca de aba sem saltos.
 */
export function reconcileSessionTimerState(
  session: ActiveStrengthSession,
  stored: SessionTimerState | null,
  nowMs: number = Date.now()
): SessionTimerState {
  const serverStartedAtMs = new Date(session.startedAt).getTime();
  const safeStartedAtMs = Number.isFinite(serverStartedAtMs) ? serverStartedAtMs : nowMs;
  const serverPaused = session.status === 'paused';
  const serverPausedAtMs = session.pausedAt ? new Date(session.pausedAt).getTime() : null;
  const safeServerPausedAtMs =
    serverPausedAtMs !== null && Number.isFinite(serverPausedAtMs) ? serverPausedAtMs : null;
  const serverAccumulatedPausedMs = Math.max(0, (session.totalPausedSeconds || 0) * 1000);

  if (!stored || stored.sessionId !== session.id) {
    return {
      sessionId: session.id,
      startedAtMs: safeStartedAtMs,
      isPaused: serverPaused,
      pausedAtMs: serverPaused ? (safeServerPausedAtMs ?? nowMs) : null,
      accumulatedPausedMs: serverAccumulatedPausedMs,
    };
  }

  let next: SessionTimerState = {
    ...stored,
    startedAtMs: safeStartedAtMs,
    accumulatedPausedMs: Math.max(stored.accumulatedPausedMs, serverAccumulatedPausedMs),
  };

  if (serverPaused && !next.isPaused) {
    next = pauseSessionTimerState(next, safeServerPausedAtMs ?? nowMs);
  } else if (!serverPaused && next.isPaused) {
    next = resumeSessionTimerState(next, nowMs);
    next = {
      ...next,
      accumulatedPausedMs: Math.max(next.accumulatedPausedMs, serverAccumulatedPausedMs),
    };
  } else if (serverPaused && next.isPaused && next.pausedAtMs === null) {
    next = { ...next, pausedAtMs: safeServerPausedAtMs ?? nowMs };
  }

  return next;
}

/**
 * Hook que calcula e atualiza a duração líquida da sessão em tempo real
 * usando 100% timestamps reais (Date.now()), persistência em localStorage
 * e sincronização instantânea em visibilitychange/focus.
 */
export function useSessionTimer(session: ActiveStrengthSession | null): number {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (!session) return 0;
    const initial = reconcileSessionTimerState(
      session,
      loadSessionTimerState(session.id),
      Date.now()
    );
    saveSessionTimerState(initial);
    return Math.floor(computeSessionElapsedMs(initial, Date.now()) / 1000);
  });

  const stateRef = useRef<SessionTimerState | null>(null);

  const syncNow = useCallback(() => {
    const current = stateRef.current;
    if (!current) {
      setElapsedSeconds((prev) => (prev === 0 ? prev : 0));
      return;
    }
    const nextSeconds = Math.floor(computeSessionElapsedMs(current, Date.now()) / 1000);
    setElapsedSeconds((prev) => (prev === nextSeconds ? prev : nextSeconds));
  }, []);

  // Reconcilia estado somente quando metadados temporais da sessão mudam
  // (nunca recria o intervalo ao editar séries/exercícios).
  const sessionId = session?.id ?? null;
  const sessionStatus = session?.status ?? null;
  const sessionStartedAt = session?.startedAt ?? null;
  const sessionPausedAt = session?.pausedAt ?? null;
  const sessionTotalPausedSeconds = session?.totalPausedSeconds ?? 0;

  useEffect(() => {
    if (!session || !sessionId) {
      stateRef.current = null;
      setElapsedSeconds(0);
      return;
    }

    const base =
      stateRef.current && stateRef.current.sessionId === sessionId
        ? stateRef.current
        : loadSessionTimerState(sessionId);

    const reconciled = reconcileSessionTimerState(session, base, Date.now());
    stateRef.current = reconciled;
    saveSessionTimerState(reconciled);
    syncNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, sessionStatus, sessionStartedAt, sessionPausedAt, sessionTotalPausedSeconds, syncNow]);

  // Ticker leve de 250ms + sincronização imediata ao voltar do background (iOS Safari / Android Chrome)
  useEffect(() => {
    if (!sessionId || sessionStatus !== 'active') {
      return;
    }

    syncNow();
    const intervalId = setInterval(syncNow, TICK_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        syncNow();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
    };
  }, [sessionId, sessionStatus, syncNow]);

  return elapsedSeconds;
}

/**
 * Formata segundos em MM:SS ou HH:MM:SS
 */
export function formatDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safeSeconds / 3600);
  const m = Math.floor((safeSeconds % 3600) / 60);
  const s = safeSeconds % 60;

  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
