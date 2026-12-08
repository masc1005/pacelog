import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ActiveStrengthSession } from '@pacelog/shared';
import {
  computeSessionElapsedMs,
  pauseSessionTimerState,
  resumeSessionTimerState,
  reconcileSessionTimerState,
  saveSessionTimerState,
  loadSessionTimerState,
  clearSessionTimerStorage,
  formatDuration,
  type SessionTimerState,
} from './useSessionTimer';
import {
  createInitialRestTimerState,
  startRestTimerState,
  pauseRestTimerState,
  resumeRestTimerState,
  adjustRestTimerState,
  resetRestTimerState,
  syncRestTimerState,
  computeRestRemainingMs,
  saveRestTimerState,
  loadRestTimerState,
  clearRestTimerStorage,
} from './useRestTimer';
import { SessionTimer } from '../components/ActiveSessionHeader';
import { RestTimer } from '../components/RestTimer';

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

function makeSession(overrides: Partial<ActiveStrengthSession> = {}): ActiveStrengthSession {
  return {
    id: 'session-timer-test-1',
    userId: 'user-1',
    sportKey: 'strength',
    status: 'active',
    startedAt: new Date('2026-12-08T18:00:00.000Z').toISOString(),
    totalPausedSeconds: 0,
    lastActivityAt: new Date('2026-12-08T18:00:00.000Z').toISOString(),
    clientVersion: 1,
    createdAt: new Date('2026-12-08T18:00:00.000Z').toISOString(),
    updatedAt: new Date('2026-12-08T18:00:00.000Z').toISOString(),
    exercises: [],
    ...overrides,
  };
}

describe('Strength Timers — Timestamp Real (Date.now())', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T18:00:00.000Z'));
    vi.stubGlobal('localStorage', makeLocalStorageMock());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('1. avança o cronômetro da sessão corretamente após salto de 5 minutos em background (vi.setSystemTime)', () => {
    const startMs = Date.now();
    const state: SessionTimerState = {
      sessionId: 'session-timer-test-1',
      startedAtMs: startMs,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
    };

    expect(computeSessionElapsedMs(state, Date.now())).toBe(0);

    // Simula celular bloqueado / aba suspensa por 5 minutos inteiros sem ticks
    vi.setSystemTime(startMs + 5 * 60 * 1000);

    const elapsedMs = computeSessionElapsedMs(state, Date.now());
    expect(elapsedMs).toBe(300_000);
    expect(formatDuration(Math.floor(elapsedMs / 1000))).toBe('05:00');
  });

  it('2. ciclo pausar -> esperar 3 minutos -> retomar não soma tempo pausado e sobrevive a reload', () => {
    const startMs = Date.now();
    const session = makeSession({ startedAt: new Date(startMs).toISOString() });
    let state = reconcileSessionTimerState(session, null, startMs);

    // Roda 2 minutos (120s)
    vi.setSystemTime(startMs + 120_000);
    expect(computeSessionElapsedMs(state, Date.now())).toBe(120_000);

    // Pausa aos 2 minutos
    state = pauseSessionTimerState(state, Date.now());
    saveSessionTimerState(state);

    // Fica pausado por 3 minutos (180s)
    vi.setSystemTime(startMs + 120_000 + 180_000);
    expect(computeSessionElapsedMs(state, Date.now())).toBe(120_000);

    // Simula reload da aba carregando do localStorage antes de retomar
    const reloaded = loadSessionTimerState(session.id);
    expect(reloaded).not.toBeNull();
    expect(computeSessionElapsedMs(reloaded!, Date.now())).toBe(120_000);

    // Retoma após os 3 minutos de pausa
    state = resumeSessionTimerState(reloaded!, Date.now());
    expect(state.isPaused).toBe(false);
    expect(state.pausedAtMs).toBeNull();
    expect(state.accumulatedPausedMs).toBe(180_000);
    expect(computeSessionElapsedMs(state, Date.now())).toBe(120_000);

    // Roda mais 45 segundos -> total líquido deve ser exatamente 02:45 (165s), nunca 05:45
    vi.setSystemTime(startMs + 120_000 + 180_000 + 45_000);
    const finalElapsedMs = computeSessionElapsedMs(state, Date.now());
    expect(finalElapsedMs).toBe(165_000);
    expect(formatDuration(Math.floor(finalElapsedMs / 1000))).toBe('02:45');

    clearSessionTimerStorage(session.id);
    expect(loadSessionTimerState(session.id)).toBeNull();
  });

  it('3. timer de descanso chega exatamente a 00:00 sem ficar negativo e dispara conclusão apenas uma vez', () => {
    const t0 = Date.now();
    let rest = startRestTimerState(createInitialRestTimerState(90), 90, t0);
    saveRestTimerState(rest);

    expect(rest.isRestRunning).toBe(true);
    expect(rest.isRestOpen).toBe(true);
    expect(computeRestRemainingMs(rest, t0)).toBe(90_000);

    // Avança 45s
    vi.setSystemTime(t0 + 45_000);
    const mid = syncRestTimerState(rest, Date.now());
    rest = mid.state;
    expect(mid.justCompleted).toBe(false);
    expect(rest.restRemainingMs).toBe(45_000);

    // Simula background passando 20s além do fim (110s no total)
    vi.setSystemTime(t0 + 110_000);
    const done = syncRestTimerState(rest, Date.now());
    rest = done.state;

    expect(done.justCompleted).toBe(true);
    expect(rest.isRestRunning).toBe(false);
    expect(rest.restEndAtMs).toBeNull();
    expect(rest.restRemainingMs).toBe(0);
    expect(computeRestRemainingMs(rest, Date.now())).toBe(0);
    expect(formatDuration(Math.ceil(rest.restRemainingMs / 1000))).toBe('00:00');

    // Sincronizações subsequentes NÃO podem disparar conclusão novamente
    vi.setSystemTime(t0 + 120_000);
    const afterDone = syncRestTimerState(rest, Date.now());
    expect(afterDone.justCompleted).toBe(false);
    expect(afterDone.state.restRemainingMs).toBe(0);

    // Persistência ao recarregar página com descanso expirado também reconcilia para 00:00
    const hydrated = loadRestTimerState(undefined, Date.now());
    expect(hydrated.isRestRunning).toBe(false);
    expect(hydrated.restRemainingMs).toBe(0);

    clearRestTimerStorage();
  });

  it('4. ajustes de +15s / -15s e reset funcionam tanto rodando quanto pausado', () => {
    const t0 = Date.now();
    let rest = startRestTimerState(createInitialRestTimerState(90), 90, t0);

    // Rodando após 30s (restam 60s) -> +15s = 75s
    vi.setSystemTime(t0 + 30_000);
    let adj = adjustRestTimerState(rest, 15, Date.now());
    rest = adj.state;
    expect(adj.justCompleted).toBe(false);
    expect(rest.isRestRunning).toBe(true);
    expect(computeRestRemainingMs(rest, Date.now())).toBe(75_000);

    // Rodando -> -15s = 60s
    adj = adjustRestTimerState(rest, -15, Date.now());
    rest = adj.state;
    expect(computeRestRemainingMs(rest, Date.now())).toBe(60_000);

    // Pausa aos 60s restantes, espera 2 minutos (deve continuar 60s)
    rest = pauseRestTimerState(rest, Date.now());
    vi.setSystemTime(t0 + 30_000 + 120_000);
    expect(computeRestRemainingMs(rest, Date.now())).toBe(60_000);

    // Pausado -> +15s = 75s, depois -15s = 60s
    rest = adjustRestTimerState(rest, 15, Date.now()).state;
    expect(rest.isRestRunning).toBe(false);
    expect(rest.restRemainingMs).toBe(75_000);

    rest = adjustRestTimerState(rest, -15, Date.now()).state;
    expect(rest.restRemainingMs).toBe(60_000);

    // Piso em 0s (nunca negativo)
    rest = adjustRestTimerState(rest, -120, Date.now()).state;
    expect(rest.restRemainingMs).toBe(0);

    // Retomar com 0s não religa o timer
    expect(resumeRestTimerState(rest, Date.now()).isRestRunning).toBe(false);

    // Reset (↻) volta para restDurationSec completo e já roda imediatamente
    const resetTime = Date.now();
    rest = resetRestTimerState(rest, 90, resetTime);
    expect(rest.isRestRunning).toBe(true);
    expect(rest.isRestOpen).toBe(true);
    expect(rest.restEndAtMs).toBe(resetTime + 90_000);
    expect(computeRestRemainingMs(rest, resetTime)).toBe(90_000);

    // Retomar após pausa preserva exatamente o restante
    vi.setSystemTime(resetTime + 20_000);
    rest = pauseRestTimerState(rest, Date.now());
    expect(rest.restRemainingMs).toBe(70_000);
    vi.setSystemTime(resetTime + 80_000);
    rest = resumeRestTimerState(rest, Date.now());
    expect(rest.isRestRunning).toBe(true);
    expect(computeRestRemainingMs(rest, Date.now())).toBe(70_000);
  });

  it('5. renderiza tabular-nums, badge PAUSADO em âmbar e card DESCANSO com -15s/+15s acima da BottomNav', () => {
    const pausedHeaderHtml = renderToStaticMarkup(<SessionTimer seconds={112} isPaused={true} />);
    expect(pausedHeaderHtml).toContain('tabular-nums');
    expect(pausedHeaderHtml).toContain('01:52');
    expect(pausedHeaderHtml).toContain('PAUSADO');
    expect(pausedHeaderHtml).toContain('#F59E0B');

    const restHtml = renderToStaticMarkup(
      <RestTimer
        timer={{
          isOpen: true,
          isRunning: true,
          durationSeconds: 90,
          remainingSeconds: 89,
          remainingMs: 89_000,
          restEndAtMs: Date.now() + 89_000,
        }}
        onPause={() => {}}
        onResume={() => {}}
        onAdjust={() => {}}
        onReset={() => {}}
        onDismiss={() => {}}
      />
    );
    expect(restHtml).toContain('tabular-nums');
    expect(restHtml).toContain('01:29');
    expect(restHtml).toContain('-15s');
    expect(restHtml).toContain('+15s');
    expect(restHtml).toContain('bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]');
  });
});
