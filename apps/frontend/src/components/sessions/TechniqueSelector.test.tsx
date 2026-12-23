import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { TechniqueSelector } from './TechniqueSelector';
import { ActiveStrengthFloatingBar } from '../layout/ActiveStrengthFloatingBar';

vi.mock('../../features/strength/hooks/useActiveStrengthSession', () => ({
  useActiveStrengthSession: () => ({
    session: {
      id: 'sess-1',
      status: 'active',
      startedAt: new Date().toISOString(),
      exercises: [{ id: 'ex-1' }, { id: 'ex-2' }],
    },
    setSession: vi.fn(),
  }),
}));

vi.mock('../../features/strength/hooks/useSessionTimer', () => ({
  useSessionTimer: () => 125,
  formatDuration: () => '02:05',
}));

describe('TechniqueSelector & ActiveStrengthFloatingBar — blindagem visual mobile', () => {
  it('renderiza o Diário Técnico com container e input protegidos contra overflow em Boxe, Futevôlei e Jiu-Jitsu', () => {
    for (const sportKey of ['boxing', 'futevolei', 'jiujitsu'] as const) {
      const html = renderToStaticMarkup(
        <TechniqueSelector
          sportKey={sportKey}
          selected={[]}
          onChange={vi.fn()}
          accentColor="#C8FF47"
        />
      );

      expect(html).toContain('Diário Técnico • Fundamentos Praticados');
      expect(html).toContain('overflow-hidden');
      expect(html).toContain('min-w-0');
      expect(html).toContain('shrink-0');
      expect(html).toContain('Adicionar');
    }
  });

  it('posiciona o widget flutuante acima da BottomNav com safe-area, exibe ao sair para /sessions?tab=strength e oculta dentro de /strength/*', () => {
    const htmlSessionsStrength = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/sessions?tab=strength']}>
        <ActiveStrengthFloatingBar />
      </MemoryRouter>
    );
    expect(htmlSessionsStrength).toContain('Treino em Andamento');
    expect(htmlSessionsStrength).toContain('safe-area-inset-bottom');
    expect(htmlSessionsStrength).toContain('z-[45]');

    const htmlInsideActive = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/strength/active']}>
        <ActiveStrengthFloatingBar />
      </MemoryRouter>
    );
    expect(htmlInsideActive).toBe('');
  });
});
