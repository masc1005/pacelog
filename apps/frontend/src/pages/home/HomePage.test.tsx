import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  markDailyReadinessAutoOpened,
  shouldAutoOpenDailyReadiness,
} from '../../components/readiness/readinessAutoPrompt';
import { HomePage } from './HomePage';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', name: 'Leoni' } }),
}));

vi.mock('../../hooks/useSettings', () => ({
  useSettings: () => ({
    settings: { weekStart: 'monday', timeFormat: '24h' },
    userSports: [],
    formatWeight: (v: number) => `${v} kg`,
  }),
}));

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('../../features/injuries/hooks/useInjuries', () => ({
  useInjuries: () => ({ injuries: [] }),
}));

vi.mock('../../features/ranking/hooks/useRankingSummary', () => ({
  useRankingSummary: () => ({ ranking: null }),
}));

vi.mock('../../lib/swrCache', () => ({
  syncSwrCacheUser: vi.fn(),
  getSwrEntry: (key: string) => {
    if (key === 'home:dashboard') {
      return {
        isFresh: true,
        data: { sessions: [], progressSummary: null, overview: { totalActiveDaysStreak: 4 } },
      };
    }
    if (key === 'schedule:card') {
      return {
        isFresh: true,
        data: {
          schedule: {
            days: [
              {
                weekday: 0,
                isRestDay: false,
                workouts: [
                  {
                    id: 'w-1',
                    sportKey: 'strength',
                    title: 'Treino A — Ombros',
                    targetDurationMinutes: 50,
                  },
                ],
              },
            ],
          },
          routines: [],
          todayReadiness: null,
          fatiguedRegions: [],
        },
      };
    }
    if (key === 'readiness:overview') {
      return {
        isFresh: true,
        data: { today: null, history: [] },
      };
    }
    return null;
  },
  dedupeSwrFetch: vi.fn(() => Promise.resolve(null)),
  invalidateSwrByPrefix: vi.fn(),
}));

vi.mock('../../components/ui/AICoachWidget', () => ({
  AICoachWidget: () => <div data-testid="ai-coach-widget">Coach IA Mock</div>,
}));

vi.mock('../../components/progress/LoadSummaryCard', () => ({
  LoadSummaryCard: () => <div data-testid="load-summary-card">Carga</div>,
}));

vi.mock('../../components/goals/GoalHighlightCard', () => ({
  GoalHighlightCard: () => <div data-testid="goal-highlight-card">Meta</div>,
}));

function createStorageMock() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

describe('HomePage — ordem dos cards, Agenda unificada com dropdown e auto-open de Prontidão', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock());
  });

  it('posiciona Coach IA logo abaixo de Prontidão/Lesão e acima da Agenda unificada com dropdown', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>
    );

    const readinessIdx = html.indexOf('Prontidão • Check-in do dia');
    const aiCoachIdx = html.indexOf('data-testid="ai-coach-widget"');
    const scheduleIdx = html.indexOf('Agenda da Semana');
    const dropdownToggleIdx = html.indexOf('data-testid="home-schedule-dropdown-toggle"');
    const dropdownPanelIdx = html.indexOf('id="home-schedule-dropdown-panel"');
    const summaryIdx = html.indexOf('data-testid="load-summary-card"');

    expect(readinessIdx).toBeGreaterThan(-1);
    expect(aiCoachIdx).toBeGreaterThan(readinessIdx);
    expect(scheduleIdx).toBeGreaterThan(aiCoachIdx);
    expect(dropdownToggleIdx).toBeGreaterThan(scheduleIdx);
    expect(dropdownPanelIdx).toBeGreaterThan(dropdownToggleIdx);
    expect(summaryIdx).toBeGreaterThan(dropdownPanelIdx);
    // Animação CSS grid-rows presente no dropdown
    expect(html).toContain('grid-rows-[0fr]');
  });

  it('auto-abre o check-in de prontidão apenas na primeira abertura do dia na janela 06:00–21:59', () => {
    const before6am = new Date(2026, 11, 23, 5, 59, 0);
    const at6am = new Date(2026, 11, 23, 6, 0, 0);
    const morning = new Date(2026, 11, 23, 9, 15, 0);
    const lateEveningAllowed = new Date(2026, 11, 23, 21, 59, 0);
    const after10pm = new Date(2026, 11, 23, 22, 0, 0);
    const nextDayLateNight = new Date(2026, 11, 24, 2, 15, 0);
    const nextDayMorning = new Date(2026, 11, 24, 7, 0, 0);

    // Antes das 6h: não abre
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: before6am,
      })
    ).toBe(false);

    // Às 06:00 e até 21:59 sem check-in: abre
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: at6am,
      })
    ).toBe(true);
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: lateEveningAllowed,
      })
    ).toBe(true);

    // A partir das 22:00 e na madrugada do dia seguinte: não abre automaticamente
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: after10pm,
      })
    ).toBe(false);
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: nextDayLateNight,
      })
    ).toBe(false);

    // Durante treino ativo: não interrompe
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        pathname: '/strength/active',
        now: morning,
      })
    ).toBe(false);

    // Se já preencheu prontidão hoje: não abre
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: true,
        now: morning,
      })
    ).toBe(false);

    // Após marcar que já abriu hoje: não reabre no mesmo dia
    markDailyReadinessAutoOpened('user-1', at6am);
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: morning,
      })
    ).toBe(false);

    // No dia seguinte após as 06:00: abre novamente e limpa chave do dia anterior ao marcar
    expect(
      shouldAutoOpenDailyReadiness({
        userId: 'user-1',
        hasTodayReadiness: false,
        now: nextDayMorning,
      })
    ).toBe(true);
    markDailyReadinessAutoOpened('user-1', nextDayMorning);
    expect(localStorage.getItem('pacelog:readiness-auto-opened:user-1:2026-12-23')).toBeNull();
    expect(localStorage.getItem('pacelog:readiness-auto-opened:user-1:2026-12-24')).toBe('1');
  });
});
