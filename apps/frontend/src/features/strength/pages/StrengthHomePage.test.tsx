import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  StrengthHomePage,
  resolveStrengthStartIso,
  resetStrengthStartTimeToNow,
} from './StrengthHomePage';
import { toLocalInputDateTime } from '../../../lib/utils';

vi.mock('../hooks/useActiveStrengthSession', () => ({
  useActiveStrengthSession: () => ({
    session: null,
    isLoading: false,
    setSession: vi.fn(),
    refreshSession: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Leo', email: 'leo@pacelog.app' },
  }),
}));

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../../../hooks/useSettings', () => ({
  useSettings: () => ({
    formatWeight: (v: number) => `${v} kg`,
    formatTime: () => '21:17',
  }),
}));

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    listRoutines: vi.fn().mockResolvedValue([]),
    listSessions: vi.fn().mockResolvedValue([]),
  },
}));

describe('StrengthHomePage — Início Rápido & botão Agora', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T21:17:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('usa o timestamp atual real quando está no modo automático (isCustomStartedAt = false)', () => {
    const initialInput = toLocalInputDateTime(new Date('2026-12-08T21:00:00.000Z'));
    const clickTime = new Date('2026-12-08T21:17:00.000Z');

    const iso = resolveStrengthStartIso(
      { isCustomStartedAt: false, customStartedAt: initialInput },
      clickTime
    );

    expect(iso).toBe(clickTime.toISOString());
  });

  it('respeita data/hora customizada e restaura para o horário atual ao acionar reset ("Agora")', () => {
    const customLocal = '2026-12-08T18:30';
    const customIso = resolveStrengthStartIso(
      { isCustomStartedAt: true, customStartedAt: customLocal },
      new Date('2026-12-08T21:17:00.000Z')
    );

    expect(customIso).toBe(new Date(customLocal).toISOString());

    // Simula clique no botão "Agora" / "Usar agora" 5 minutos depois
    const resetMoment = new Date('2026-12-08T21:22:00.000Z');
    const resetState = resetStrengthStartTimeToNow(resetMoment);

    expect(resetState.isCustomStartedAt).toBe(false);
    expect(resetState.customStartedAt).toBe(toLocalInputDateTime(resetMoment));

    // Ao iniciar após o reset, volta a usar o timestamp real do clique
    const startAfterReset = new Date('2026-12-08T21:25:00.000Z');
    expect(resolveStrengthStartIso(resetState, startAfterReset)).toBe(
      startAfterReset.toISOString()
    );
  });

  it('renderiza o bloco de início em 2 linhas com classes anti-overflow para iOS Safari', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <StrengthHomePage embedded />
      </MemoryRouter>
    );

    expect(html).toContain('Início Rápido');
    expect(html).toContain('id="btn-strength-start-now"');
    expect(html).toContain('Agora');
    expect(html).toContain('shrink-0 whitespace-nowrap');
    expect(html).toContain('id="strength-start-time"');
    expect(html).toContain('w-full min-w-0 max-w-full box-border');
    expect(html).toContain('text-[13px]');
  });
});
