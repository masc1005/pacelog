import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { BossDefeatedEventDTO, DefeatedBossSummaryDTO } from '@pacelog/shared';
import { BossBestiarySection } from './BossBestiarySection';
import { BossDefeatedModal } from './BossDefeatedModal';
import { DefeatedBossDetailSheet } from './DefeatedBossDetailSheet';

vi.mock('../../../components/ui/AppBottomSheet', () => ({
  AppBottomSheet: ({ isOpen, title, subtitle, children }: any) =>
    isOpen ? (
      <div data-testid="mock-bottom-sheet">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
        {children}
      </div>
    ) : null,
}));

const bossLv1: DefeatedBossSummaryDTO = {
  id: 'boss-1',
  sourceTierLevel: 1,
  sourceTierTitle: 'Iniciante',
  sourceUniverse: 'base',
  lockedLevel: 1,
  targetLevel: 2,
  targetTierTitle: 'Aprendiz',
  universe: 'base',
  bossName: 'Sentinela do Pátio',
  bossTitle: 'Provação de Iniciante • Rumo a Nv. 2',
  difficultyTier: 'moderado',
  difficultyBadge: 'MODERADO • ERA 1',
  isEraMilestone: false,
  drawnSports: ['strength'],
  drawnSportNames: ['Musculação'],
  defeatNarrative:
    'Você derrubou a Sentinela do Pátio acumulando 5.200 kg em 45 minutos de musculação firme, abrindo caminho para o Nv. 2.',
  defeatNarrativeModelUsed: 'GEMINI 2.5 FLASH',
  completedConditions: [
    {
      label: 'Volume total na sessão',
      sportName: 'Musculação',
      targetValue: 5000,
      currentValue: 5200,
      unit: 'kg',
    },
  ],
  defeatedAt: '2026-12-20T18:00:00.000Z',
  decisiveSessionIds: ['s-1'],
  unlockedBankedXp: 80,
};

const bossLv2Legacy: DefeatedBossSummaryDTO = {
  ...bossLv1,
  id: 'boss-2',
  sourceTierLevel: 2,
  sourceTierTitle: 'Aprendiz',
  lockedLevel: 2,
  targetLevel: 3,
  targetTierTitle: 'Praticante',
  bossName: 'Guardião do Ritmo',
  drawnSports: ['running'],
  drawnSportNames: ['Corrida'],
  defeatNarrative: null,
  defeatNarrativeModelUsed: null,
  completedConditions: undefined,
  defeatedAt: '2026-12-22T18:00:00.000Z',
};

describe('BossBestiarySection & BossDefeatedModal — Guardiões por Nível + Narrativa IA', () => {
  it('exibe cada boss derrotado por nível com filtros, metas cumpridas, crônica IA e botão de gerar para legados', () => {
    const html = renderToStaticMarkup(
      <BossBestiarySection
        defeatedBosses={[bossLv2Legacy, bossLv1]}
        onGenerateNarrative={vi.fn()}
      />
    );

    expect(html).toContain('Bestiário (Guardiões Derrotados)');
    expect(html).toContain('Nv. 1');
    expect(html).toContain('Nv. 2');
    expect(html).toContain('NV 1 → NV 2');
    expect(html).toContain('NV 2 → NV 3');
    expect(html).toContain('Sentinela do Pátio');
    expect(html).toContain('Guardião do Ritmo');
    expect(html).toContain('Crônica da Vitória');
    expect(html).toContain('5.200 kg');
    expect(html).toContain('Gerar crônica da vitória com IA');
  });

  it('exibe a Crônica da Vitória dentro do BossDefeatedModal quando presente no evento', () => {
    const event: BossDefeatedEventDTO = {
      bossId: 'boss-1',
      bossName: 'Sentinela do Pátio',
      bossTitle: 'Provação de Iniciante • Rumo a Nv. 2',
      difficultyBadge: 'MODERADO • ERA 1',
      drawnSportNames: ['Musculação'],
      promoted: true,
      previousLevel: 1,
      previousTitle: 'Iniciante',
      newLevel: 2,
      newTitle: 'Aprendiz',
      accentColor: '#C8FF47',
      universe: 'base',
      unlockedBankedXp: 80,
      defeatNarrative: 'Você superou a Sentinela do Pátio com 5.200 kg de volume total!',
      defeatedAt: '2026-12-22T18:00:00.000Z',
    };

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <BossDefeatedModal event={event} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(html).toContain('boss-defeated-modal-narrative');
    expect(html).toContain('Crônica da Vitória');
    expect(html).toContain('Você superou a Sentinela do Pátio com 5.200 kg de volume total!');
  });

  it('renderiza o DefeatedBossDetailSheet com metas cumpridas, crônica IA e botão de geração para legados', () => {
    const htmlWithNarrative = renderToStaticMarkup(
      <DefeatedBossDetailSheet
        boss={bossLv1}
        onClose={vi.fn()}
        onGenerateNarrative={vi.fn()}
      />
    );
    expect(htmlWithNarrative).toContain('Sentinela do Pátio');
    expect(htmlWithNarrative).toContain('NV 1 Superado');
    expect(htmlWithNarrative).toContain('Crônica da Vitória');
    expect(htmlWithNarrative).toContain('Reescrever');
    expect(htmlWithNarrative).toContain('5.200 / 5.000 kg');

    const htmlLegacy = renderToStaticMarkup(
      <DefeatedBossDetailSheet
        boss={bossLv2Legacy}
        onClose={vi.fn()}
        onGenerateNarrative={vi.fn()}
      />
    );
    expect(htmlLegacy).toContain('Guardião do Ritmo');
    expect(htmlLegacy).toContain('Gerar crônica da vitória com IA');
  });
});
