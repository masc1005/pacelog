import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getRankingTierByLevel, type RankingSummary } from '@pacelog/shared';
import {
  clearSuppressedLevelUpsForTests,
  evaluateRankingSummaryLevelUp,
  getStoredRankLevel,
  LevelUpModal,
  suppressLevelUpForPromotion,
  type LevelUpEventDTO,
} from './LevelUpModal';

function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function buildSummary(level: number, points = 1250): RankingSummary {
  const tier = getRankingTierByLevel(level);
  return {
    overall: {
      points,
      tier,
      nextTier: getRankingTierByLevel(level + 1),
      pointsToNextTier: 300,
      progressPercent: 18,
      breakdown: {
        consistencyPoints: 400,
        volumePoints: 500,
        progressionPoints: 350,
      },
      inactivityShieldDaysLeft: 7,
      routeName: 'Caminho do Guerreiro',
    },
    bySport: [],
  };
}

describe('LevelUpModal & detecção automática de Level Up', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageMock());
    clearSuppressedLevelUpsForTests();
  });

  it('renderiza a animação de Level Up com transição de níveis, título, tagline e XP', () => {
    const tier = getRankingTierByLevel(4);
    const event: LevelUpEventDTO = {
      userId: 'user-1',
      previousLevel: 3,
      previousTitle: getRankingTierByLevel(3).title,
      newLevel: 4,
      newTitle: tier.title,
      tagline: tier.tagline,
      accentColor: tier.accentColor,
      universe: tier.universe,
      points: 1840,
      eraName: 'Era I • Despertar',
      routeName: 'Caminho do Guerreiro',
      isAscension: false,
      levelsGained: 1,
    };

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <LevelUpModal event={event} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(html).toContain('data-testid="level-up-modal"');
    expect(html).toContain('Level Up • Novo Patamar');
    expect(html).toContain('NV 3');
    expect(html).toContain('NV 4');
    expect(html).toContain(tier.title);
    expect(html).toContain(tier.tagline);
    expect(html).toContain('1.840 pts');
    expect(html).toContain('level-up-emblem-pop');
    expect(html).toContain('level-up-shockwave-1');
    expect(html).toContain('Ver Patamar');
  });

  it('registra o nível inicial silenciosamente sem disparar falso Level Up na primeira carga', () => {
    const first = evaluateRankingSummaryLevelUp('user-1', buildSummary(5, 2200));

    expect(first).toBeNull();
    expect(getStoredRankLevel('user-1')).toBe(5);
  });

  it('dispara Level Up imediatamente ao detectar avanço de nível e evita repetição no mesmo nível', () => {
    const dispatched: LevelUpEventDTO[] = [];
    const dispatchEvent = vi.fn((ev: Event) => {
      dispatched.push((ev as CustomEvent<LevelUpEventDTO>).detail);
      return true;
    });
    vi.stubGlobal('window', { dispatchEvent });

    // Baseline inicial: NV 3
    expect(evaluateRankingSummaryLevelUp('user-1', buildSummary(3, 950))).toBeNull();

    // Avançou para NV 4!
    const levelUp = evaluateRankingSummaryLevelUp('user-1', buildSummary(4, 1420));
    expect(levelUp).not.toBeNull();
    expect(levelUp?.previousLevel).toBe(3);
    expect(levelUp?.newLevel).toBe(4);
    expect(levelUp?.levelsGained).toBe(1);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatched[0]?.newLevel).toBe(4);

    // Nova consulta no mesmo NV 4 não re-dispara
    expect(evaluateRankingSummaryLevelUp('user-1', buildSummary(4, 1500))).toBeNull();
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('suprime LevelUpModal duplicado quando BossDefeatedModal já celebrou a mesma promoção', () => {
    const dispatchEvent = vi.fn(() => true);
    vi.stubGlobal('window', { dispatchEvent });

    expect(evaluateRankingSummaryLevelUp('user-1', buildSummary(4, 1500))).toBeNull();

    // Boss derrotado acabou de promover o usuário para NV 5
    suppressLevelUpForPromotion(null, 5);

    const suppressed = evaluateRankingSummaryLevelUp('user-1', buildSummary(5, 2100));
    expect(suppressed).toBeNull();
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(getStoredRankLevel('user-1')).toBe(5);

    // Mas quando subir para NV 6 sem boss simultâneo, dispara normalmente
    const nextLevelUp = evaluateRankingSummaryLevelUp('user-1', buildSummary(6, 2800));
    expect(nextLevelUp?.newLevel).toBe(6);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });
});
