import { useState, useEffect, useRef, useCallback } from 'react';
import type { RestTimer } from '@pacelog/shared';

export const DEFAULT_REST_SECONDS = 90;
const REST_TIMER_STORAGE_KEY = 'pacelog:strength:rest-timer';
const TICK_INTERVAL_MS = 250;

export interface RestTimerPersistedState {
  restDurationSec: number;
  restEndAtMs: number | null;
  restRemainingMs: number;
  isRestRunning: boolean;
  isRestOpen: boolean;
  cycleId: number;
  exerciseId?: string;
  setId?: string;
}

export interface RestTimerViewModel extends RestTimer {
  isOpen: boolean;
  remainingMs: number;
  restEndAtMs: number | null;
}

export function createInitialRestTimerState(
  durationSec: number = DEFAULT_REST_SECONDS
): RestTimerPersistedState {
  const safeDur = Math.max(1, Math.round(durationSec));
  return {
    restDurationSec: safeDur,
    restEndAtMs: null,
    restRemainingMs: safeDur * 1000,
    isRestRunning: false,
    isRestOpen: false,
    cycleId: 0,
  };
}

export function loadRestTimerState(
  storageKey: string = REST_TIMER_STORAGE_KEY,
  nowMs: number = Date.now()
): RestTimerPersistedState {
  try {
    if (typeof localStorage === 'undefined') return createInitialRestTimerState();
    const raw = localStorage.getItem(storageKey);
    if (!raw) return createInitialRestTimerState();
    const parsed = JSON.parse(raw) as Partial<RestTimerPersistedState>;
    if (
      typeof parsed.restDurationSec !== 'number' ||
      !Number.isFinite(parsed.restDurationSec) ||
      typeof parsed.restRemainingMs !== 'number' ||
      !Number.isFinite(parsed.restRemainingMs) ||
      typeof parsed.isRestRunning !== 'boolean' ||
      typeof parsed.isRestOpen !== 'boolean'
    ) {
      return createInitialRestTimerState();
    }

    const hydrated: RestTimerPersistedState = {
      restDurationSec: Math.max(1, Math.round(parsed.restDurationSec)),
      restEndAtMs:
        typeof parsed.restEndAtMs === 'number' && Number.isFinite(parsed.restEndAtMs)
          ? parsed.restEndAtMs
          : null,
      restRemainingMs: Math.max(0, parsed.restRemainingMs),
      isRestRunning: parsed.isRestRunning,
      isRestOpen: parsed.isRestOpen,
      cycleId: typeof parsed.cycleId === 'number' && Number.isFinite(parsed.cycleId) ? parsed.cycleId : 0,
      exerciseId: typeof parsed.exerciseId === 'string' ? parsed.exerciseId : undefined,
      setId: typeof parsed.setId === 'string' ? parsed.setId : undefined,
    };

    // Reconcilia imediatamente se o descanso terminou enquanto a aba estava fechada
    return syncRestTimerState(hydrated, nowMs).state;
  } catch {
    return createInitialRestTimerState();
  }
}

export function saveRestTimerState(
  state: RestTimerPersistedState,
  storageKey: string = REST_TIMER_STORAGE_KEY
): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignora falha de storage
  }
}

export function clearRestTimerStorage(storageKey: string = REST_TIMER_STORAGE_KEY): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(storageKey);
  } catch {
    // Ignora falha de storage
  }
}

/**
 * Calcula o tempo restante em milissegundos de forma determinística via Date.now().
 */
export function computeRestRemainingMs(
  state: RestTimerPersistedState,
  nowMs: number = Date.now()
): number {
  if (state.isRestRunning && state.restEndAtMs !== null) {
    return Math.max(0, state.restEndAtMs - nowMs);
  }
  return Math.max(0, state.restRemainingMs);
}

/**
 * Sincroniza o estado do descanso com o relógio atual.
 * Retorna `justCompleted: true` exatamente na transição de rodando → 0ms.
 */
export function syncRestTimerState(
  state: RestTimerPersistedState,
  nowMs: number = Date.now()
): { state: RestTimerPersistedState; justCompleted: boolean } {
  if (!state.isRestRunning) {
    return { state, justCompleted: false };
  }

  const remainingMs = computeRestRemainingMs(state, nowMs);
  if (remainingMs <= 0) {
    return {
      state: {
        ...state,
        isRestRunning: false,
        restEndAtMs: null,
        restRemainingMs: 0,
      },
      justCompleted: true,
    };
  }

  return {
    state: {
      ...state,
      restRemainingMs: remainingMs,
    },
    justCompleted: false,
  };
}

export function startRestTimerState(
  prev: RestTimerPersistedState,
  durationSeconds: number = DEFAULT_REST_SECONDS,
  nowMs: number = Date.now(),
  context?: { exerciseId?: string; setId?: string }
): RestTimerPersistedState {
  const safeDur = Math.max(1, Math.round(durationSeconds));
  const durationMs = safeDur * 1000;
  return {
    restDurationSec: safeDur,
    restEndAtMs: nowMs + durationMs,
    restRemainingMs: durationMs,
    isRestRunning: true,
    isRestOpen: true,
    cycleId: prev.cycleId + 1,
    exerciseId: context?.exerciseId,
    setId: context?.setId,
  };
}

export function pauseRestTimerState(
  prev: RestTimerPersistedState,
  nowMs: number = Date.now()
): RestTimerPersistedState {
  if (!prev.isRestRunning) return prev;
  const remainingMs = computeRestRemainingMs(prev, nowMs);
  return {
    ...prev,
    isRestRunning: false,
    restEndAtMs: null,
    restRemainingMs: remainingMs,
  };
}

export function resumeRestTimerState(
  prev: RestTimerPersistedState,
  nowMs: number = Date.now()
): RestTimerPersistedState {
  if (prev.isRestRunning || prev.restRemainingMs <= 0) return prev;
  return {
    ...prev,
    isRestRunning: true,
    isRestOpen: true,
    restEndAtMs: nowMs + prev.restRemainingMs,
  };
}

/**
 * Ajusta o tempo restante em `deltaSeconds` (ex.: -15 ou +15),
 * funcionando tanto com o timer rodando quanto pausado, com piso em 0ms.
 */
export function adjustRestTimerState(
  prev: RestTimerPersistedState,
  deltaSeconds: number,
  nowMs: number = Date.now()
): { state: RestTimerPersistedState; justCompleted: boolean } {
  const deltaMs = Math.round(deltaSeconds * 1000);
  const currentRemainingMs = computeRestRemainingMs(prev, nowMs);
  const nextRemainingMs = Math.max(0, currentRemainingMs + deltaMs);

  if (prev.isRestRunning) {
    if (nextRemainingMs <= 0) {
      return {
        state: {
          ...prev,
          isRestRunning: false,
          restEndAtMs: null,
          restRemainingMs: 0,
        },
        justCompleted: currentRemainingMs > 0,
      };
    }

    return {
      state: {
        ...prev,
        restEndAtMs: nowMs + nextRemainingMs,
        restRemainingMs: nextRemainingMs,
        restDurationSec: Math.max(prev.restDurationSec, Math.ceil(nextRemainingMs / 1000)),
      },
      justCompleted: false,
    };
  }

  return {
    state: {
      ...prev,
      restRemainingMs: nextRemainingMs,
      restDurationSec: Math.max(prev.restDurationSec, Math.ceil(nextRemainingMs / 1000)),
    },
    justCompleted: false,
  };
}

export function resetRestTimerState(
  prev: RestTimerPersistedState,
  durationSeconds?: number,
  nowMs: number = Date.now()
): RestTimerPersistedState {
  const dur = Math.max(1, Math.round(durationSeconds ?? prev.restDurationSec));
  const durationMs = dur * 1000;
  return {
    ...prev,
    restDurationSec: dur,
    restEndAtMs: nowMs + durationMs,
    restRemainingMs: durationMs,
    isRestRunning: true,
    isRestOpen: true,
    cycleId: prev.cycleId + 1,
  };
}

export function dismissRestTimerState(
  prev: RestTimerPersistedState
): RestTimerPersistedState {
  return {
    ...prev,
    isRestRunning: false,
    isRestOpen: false,
    restEndAtMs: null,
    restRemainingMs: prev.restDurationSec * 1000,
  };
}

export interface UseRestTimerOptions {
  onComplete?: () => void;
  storageKey?: string;
}

/**
 * Hook de timer de descanso 100% baseado em timestamp futuro (`restEndAtMs`) + Date.now(),
 * com persistência em localStorage, sincronização em visibilitychange/focus,
 * controles -15s/+15s e garantia de disparo único de feedback ao chegar a 0.
 */
export function useRestTimer(options?: UseRestTimerOptions) {
  const storageKey = options?.storageKey ?? REST_TIMER_STORAGE_KEY;
  const onCompleteRef = useRef(options?.onComplete);
  onCompleteRef.current = options?.onComplete;

  const [state, setState] = useState<RestTimerPersistedState>(() =>
    loadRestTimerState(storageKey, Date.now())
  );
  const stateRef = useRef<RestTimerPersistedState>(state);
  const completedCycleRef = useRef<number>(
    state.isRestOpen && !state.isRestRunning && state.restRemainingMs === 0 ? state.cycleId : -1
  );

  const triggerCompletionOnce = useCallback((cycleId: number) => {
    if (completedCycleRef.current === cycleId) return;
    completedCycleRef.current = cycleId;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch {
        // Ignora bloqueio de vibração no navegador
      }
    }
    onCompleteRef.current?.();
  }, []);

  const commitState = useCallback(
    (next: RestTimerPersistedState, justCompleted = false) => {
      stateRef.current = next;
      saveRestTimerState(next, storageKey);
      setState(next);
      if (justCompleted) {
        triggerCompletionOnce(next.cycleId);
      }
    },
    [storageKey, triggerCompletionOnce]
  );

  const syncNow = useCallback(() => {
    const current = stateRef.current;
    if (!current.isRestRunning) return;

    const { state: next, justCompleted } = syncRestTimerState(current, Date.now());
    const prevSec = Math.ceil(current.restRemainingMs / 1000);
    const nextSec = Math.ceil(next.restRemainingMs / 1000);

    if (justCompleted || prevSec !== nextSec || current.isRestRunning !== next.isRestRunning) {
      commitState(next, justCompleted);
    }
  }, [commitState]);

  // Ticker único de 250ms (sem depender de remainingSeconds) + visibilitychange/focus
  useEffect(() => {
    if (!state.isRestRunning) return;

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
  }, [state.isRestRunning, syncNow]);

  const start = useCallback(
    (
      durationSeconds: number = DEFAULT_REST_SECONDS,
      context?: { exerciseId?: string; setId?: string }
    ) => {
      const next = startRestTimerState(stateRef.current, durationSeconds, Date.now(), context);
      commitState(next, false);
    },
    [commitState]
  );

  const pause = useCallback(() => {
    const next = pauseRestTimerState(stateRef.current, Date.now());
    commitState(next, false);
  }, [commitState]);

  const resume = useCallback(() => {
    const next = resumeRestTimerState(stateRef.current, Date.now());
    commitState(next, false);
  }, [commitState]);

  const adjustSeconds = useCallback(
    (deltaSeconds: number) => {
      const { state: next, justCompleted } = adjustRestTimerState(
        stateRef.current,
        deltaSeconds,
        Date.now()
      );
      commitState(next, justCompleted);
    },
    [commitState]
  );

  const reset = useCallback(
    (durationSeconds?: number) => {
      const next = resetRestTimerState(stateRef.current, durationSeconds, Date.now());
      commitState(next, false);
    },
    [commitState]
  );

  const dismiss = useCallback(() => {
    const next = dismissRestTimerState(stateRef.current);
    commitState(next, false);
  }, [commitState]);

  const setDuration = useCallback(
    (seconds: number) => {
      const safeDur = Math.max(1, Math.round(seconds));
      const prev = stateRef.current;
      const next: RestTimerPersistedState = {
        ...prev,
        restDurationSec: safeDur,
        restRemainingMs: prev.isRestRunning ? prev.restRemainingMs : safeDur * 1000,
      };
      commitState(next, false);
    },
    [commitState]
  );

  const clearStorage = useCallback(() => {
    clearRestTimerStorage(storageKey);
  }, [storageKey]);

  const remainingMs = computeRestRemainingMs(state, Date.now());
  const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));

  const timer: RestTimerViewModel = {
    isOpen: state.isRestOpen,
    isRunning: state.isRestRunning,
    durationSeconds: state.restDurationSec,
    remainingSeconds,
    remainingMs,
    restEndAtMs: state.restEndAtMs,
    startedAt:
      state.restEndAtMs !== null
        ? new Date(state.restEndAtMs - state.restDurationSec * 1000).toISOString()
        : undefined,
    exerciseId: state.exerciseId,
    setId: state.setId,
  };

  return {
    timer,
    start,
    pause,
    resume,
    adjustSeconds,
    reset,
    dismiss,
    setDuration,
    clearStorage,
    syncNow,
  };
}
