import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { RANKING_TIERS, resolveTierByPoints } from '@pacelog/shared';
import type { RankingSummary, RankingDetails } from '@pacelog/shared';
import { RankArchetypeEmblem } from './components/RankArchetypeEmblem';
import { RankingBadgePill } from './components/RankingBadgePill';
import { RankingTabView } from './components/RankingTabView';
import { RankDetailsPage } from './pages/RankDetailsPage';

const mockRankingState: { ranking: RankingSummary | null } = {
  ranking: null,
};

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock('./hooks/useRankingSummary', () => ({
  useRankingSummary: () => ({
    ranking: mockRankingState.ranking,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
  invalidateFrontendRankingCache: vi.fn(),
}));

const mockDetailsState: { details: RankingDetails | null } = { details: null };

vi.mock('./hooks/useRankingDetails', () => ({
  useRankingDetails: () => ({
    details: mockDetailsState.details,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
  invalidateFrontendRankingDetailsCache: vi.fn(),
}));

describe('Ranking Frontend Components (25-Level Anime Ladder)', () => {
  it('renderiza todos os 25 emblemas SVG vetoriais (base, aot, naruto, saint_seiya e dragon_ball)', () => {
    expect(RANKING_TIERS).toHaveLength(25);

    for (const tier of RANKING_TIERS) {
      const unlockedHtml = renderToString(
        <RankArchetypeEmblem
          universe={tier.universe}
          level={tier.level}
          accentColor={tier.accentColor}
          size="md"
        />
      );
      expect(unlockedHtml).toContain('<svg');
      expect(unlockedHtml).toContain(tier.accentColor);

      const lockedHtml = renderToString(
        <RankArchetypeEmblem
          universe={tier.universe}
          level={tier.level}
          accentColor={tier.accentColor}
          size="sm"
          locked
        />
      );
      expect(lockedHtml).toContain('<svg');
      expect(lockedHtml).toContain('#4B5563');
    }
  });

  it('renderiza a micro-pílula RankingBadgePill com NV {level} • {title} apontando para /progress?tab=rank', () => {
    const { tier } = resolveTierByPoints(1200); // NV 5 • Genin
    const html = renderToString(
      <MemoryRouter>
        <RankingBadgePill tier={tier} points={1200} />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('href="/progress?tab=rank"');
    expect(html).toContain('NV 5');
    expect(html).toContain('Genin');
  });

  it('renderiza janela focada por padrão em RankingTabView e empty state apontando para /settings quando não há esportes ativos', () => {
    const resolved = resolveTierByPoints(2400); // NV 7 • Chunin
    mockRankingState.ranking = {
      overall: {
        points: 2400,
        tier: resolved.tier,
        nextTier: resolved.nextTier,
        pointsToNextTier: resolved.pointsToNextTier,
        progressPercent: resolved.progressPercent,
        breakdown: {
          consistencyPoints: 520,
          volumePoints: 1760,
          progressionPoints: 120,
        },
        inactivityShieldDaysLeft: 12,
      },
      bySport: [],
    };

    const html = renderToString(
      <MemoryRouter>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('NV 7 / 25');
    expect(html).toContain('Chunin');
    expect(html).toContain('Naruto');
    expect(html).toContain('Ver todos os 25 patamares');
    expect(html).toContain('href="/settings"');
    // Janela focada exibe patamar anterior (6), atual (7) e próximos 3 (8, 9, 10), ocultando inicialmente Nv. 25
    expect(html).toContain('Aspirante do Santuário');
    expect(html).toContain('Ackerman');
    expect(html).not.toContain('Deus do Olimpo');
  });

  it('RankingTabView expõe link para a auditoria /progress/rank/details', () => {
    const html = renderToString(
      <MemoryRouter>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('href="/progress/rank/details"');
    expect(html).toContain('Ver o que me trouxe até aqui');
  });

  it('renderiza RankDetailsPage com pilares, fatos, plano do próximo nível, esportes e linha do tempo', () => {
    const t7 = RANKING_TIERS.find((t) => t.level === 7)!;
    mockDetailsState.details = {
      summary: {
        level: 7,
        title: t7.title,
        universe: t7.universe,
        tagline: t7.tagline,
        accentColor: t7.accentColor,
        tier: t7,
        points: 2400,
        nextTier: RANKING_TIERS.find((t) => t.level === 8)!,
        pointsToNextTier: 600,
        progressPercent: 25,
        inactivityShieldDaysLeft: 12,
      },
      pillarsBreakdown: [
        { key: 'sessions', label: 'Sessões', points: 900, sharePercent: 38, metricSummary: '40 sessões válidas', explanation: 'Cada sessão concluída soma pontos.' },
        { key: 'consistency', label: 'Consistência', points: 500, sharePercent: 21, metricSummary: '8 semanas ativas', explanation: 'Regularidade semanal.' },
        { key: 'load', label: 'Carga Sustentada', points: 800, sharePercent: 33, metricSummary: '5000 AU', explanation: 'Carga acumulada.' },
        { key: 'progression', label: 'Evolução vs. Base', points: 200, sharePercent: 8, metricSummary: '3 superações', explanation: 'Métricas acima da base.' },
      ],
      highlights: {
        totalValidSessions: 40,
        activeWeeksCount: 8,
        longestStreakWeeks: 6,
        totalLoadAu: 5000,
        baselineBreakthroughsCount: 3,
        topContributingSport: { sportSlug: 'running', sportName: 'Corrida', points: 900 },
      },
      sportContributions: [],
      recentPointsTimeline: [
        { id: 'e1', date: '2025-01-10T10:00:00.000Z', type: 'session', title: 'Corrida leve', subtitle: '45 min', pointsAwarded: 24 },
      ],
      unlockedMilestones: [
        { level: 6, title: 'Aspirante do Santuário', universe: 'saint_seiya', minPoints: 1550, accentColor: '#fff', reachedAt: '2025-01-05T10:00:00.000Z' },
      ],
      nextTierPlan: {
        nextLevel: 8,
        nextTitle: 'Ackerman',
        pointsRemaining: 600,
        estimatedWeeksAtCurrentPace: 5,
        actionableSteps: ['Treine 4x por semana'],
      },
    } as unknown as RankingDetails;

    const html = renderToString(
      <MemoryRouter>
        <RankDetailsPage />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('De Onde Vieram Seus Pontos');
    expect(html).toContain('Carga Sustentada');
    expect(html).toContain('Evolução vs. Base');
    expect(html).toContain('Fatos que Construíram Seu Nível');
    expect(html).toContain('Total de Sessões Válidas');
    expect(html).toContain('Corrida');
    expect(html).toContain('Como Chegar ao Próximo Patamar');
    expect(html).toContain('Ackerman');
    expect(html).toContain('Treine 4x por semana');
    expect(html).toContain('~5 semanas');
    expect(html).toContain('href="/settings?tab=sports"');
    expect(html).toContain('Extrato Recente');
    expect(html).toContain('Patamares Conquistados');
    expect(html).toContain('+24 pts');
  });
});
