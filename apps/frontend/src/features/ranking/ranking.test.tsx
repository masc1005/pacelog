import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { RANKING_TIERS, resolveTierByPoints } from '@pacelog/shared';
import type { RankingSummary } from '@pacelog/shared';
import { RankArchetypeEmblem } from './components/RankArchetypeEmblem';
import { RankingBadgePill } from './components/RankingBadgePill';
import { RankingTabView } from './components/RankingTabView';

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
});
