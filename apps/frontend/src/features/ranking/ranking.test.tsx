import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  ATHLETIC_DOMAINS,
  CONVERGENCE_ROUTES,
  DOMAIN_LADDERS,
  MULTIVERSE_UNIVERSES,
  RANKING_TIERS,
  getRankingTierByLevel,
  resolveConvergenceStep,
  resolveTierByPoints,
} from '@pacelog/shared';
import type {
  ConvergenceStateDTO,
  RankingSummary,
  RankingDetails,
  TalentTreeDTO,
} from '@pacelog/shared';
import { RankArchetypeEmblem } from './components/RankArchetypeEmblem';
import { RankingBadgePill } from './components/RankingBadgePill';
import { RankingTabView } from './components/RankingTabView';
import { BossHomeStrip } from './components/BossHomeStrip';
import { RankDetailsPage } from './pages/RankDetailsPage';
import { TalentTreeView } from './components/TalentTreeView';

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
    updatePreferences: vi.fn(),
    spawnBoss: vi.fn(),
    rerollBoss: vi.fn(),
  }),
  invalidateFrontendRankingCache: vi.fn(),
}));

const mockDetailsState: { details: RankingDetails | null } = { details: null };
const mockTreeState: { talentTree: TalentTreeDTO | null } = { talentTree: null };

function makeConvergence(): ConvergenceStateDTO {
  const route = CONVERGENCE_ROUTES.caminho_taijutsu;
  const currentStep = resolveConvergenceStep(route, 3);
  const nextStep = resolveConvergenceStep(route, 4);
  return {
    routeId: route.id,
    routeName: route.name,
    routeTagline: route.tagline,
    buildMode: 'hybrid',
    isManualFocus: false,
    manualFocusDomains: [],
    level: 3,
    maxLevel: route.maxLevel,
    era: currentStep.era,
    eraName: currentStep.eraName,
    classTitle: currentStep.fullTitle,
    baseClassTitle: currentStep.baseTitle,
    degreeRoman: currentStep.degreeRoman,
    universe: currentStep.universe,
    universeLabel: currentStep.universeLabel,
    accentColor: currentStep.accentColor,
    progressPercent: 55,
    nextClassTitle: nextStep.fullTitle,
    xpToNextConvergenceLevel: 250,
    guidingDomains: ['strength', 'combat'],
    activeDomainsCount: 2,
    versatilityBonusPercent: 0,
    transcendenceBonusLevels: 0,
    balanceNotice: null,
    fastestNextStepHint: null,
    domains: ATHLETIC_DOMAINS.map((domain) => {
      const tier = DOMAIN_LADDERS[domain][0];
      const enabled = domain === 'strength' || domain === 'combat';
      return {
        domain,
        name: domain,
        shortName: domain,
        accentColor: tier.accentColor,
        isEnabled: enabled,
        isGuiding: enabled,
        xp: enabled ? 300 : 0,
        recent60dXp: enabled ? 120 : 0,
        recent60dSharePercent: enabled ? 50 : 0,
        level: enabled ? 3 : 1,
        effectiveLevel: enabled ? 3 : 1,
        isCappedByBalance: false,
        era: tier.era,
        tierTitle: tier.title,
        universe: tier.universe,
        universeLabel: tier.universeLabel,
        progressPercent: 55,
        xpRemainingToNextLevel: 250,
        nextTierTitle: DOMAIN_LADDERS[domain][1].title,
        sportBreakdown: [],
      };
    }),
    synergyTitles: [
      {
        id: 'syn_demo',
        title: 'Demônio da Arena',
        subtitle: 'Força Nv. 12 + Combate Nv. 12',
        universe: 'baki',
        accentColor: '#FF6B4A',
        unlocked: false,
        equipped: false,
        progressPercent: 25,
      },
    ],
    equippedSynergyTitle: null,
  };
}

vi.mock('./hooks/useTalentTree', () => ({
  useTalentTree: () => ({
    talentTree: mockTreeState.talentTree,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
  invalidateFrontendTalentTreeCache: vi.fn(),
}));

vi.mock('./hooks/useRankingDetails', () => ({
  useRankingDetails: () => ({
    details: mockDetailsState.details,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
  invalidateFrontendRankingDetailsCache: vi.fn(),
}));

describe('Ranking Frontend Components (50-Level Multiverse Ladder + Infinite Ascension)', () => {
  it('renderiza emblemas SVG vetoriais únicos para todos os 50 patamares, 18 universos e Ascensão Infinita (★)', () => {
    expect(RANKING_TIERS).toHaveLength(50);

    const seenUniverses = new Set<string>();
    for (const tier of [...RANKING_TIERS, getRankingTierByLevel(52)]) {
      seenUniverses.add(tier.universe);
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

    for (const u of MULTIVERSE_UNIVERSES) {
      expect(seenUniverses.has(u)).toBe(true);
    }
  });

  it('renderiza a micro-pílula RankingBadgePill com NV {level} • {title} (e ★k na Ascensão) apontando para /progress?tab=rank', () => {
    const { tier } = resolveTierByPoints(1800); // NV 9 • Genin
    const html = renderToString(
      <MemoryRouter>
        <RankingBadgePill tier={tier} points={1800} />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('href="/progress?tab=rank"');
    expect(html).toContain('NV 9');
    expect(html).toContain('Genin');

    const asc52 = getRankingTierByLevel(52);
    const ascHtml = renderToString(
      <MemoryRouter>
        <RankingBadgePill tier={asc52} points={asc52.minPoints} />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(ascHtml).toContain('NV 52 ★2');
    expect(ascHtml).toContain('Instinto Superior ★2');
  });

  it('renderiza janela focada por padrão em RankingTabView (NV X / 50) e empty state apontando para /settings quando não há esportes ativos', () => {
    const resolved = resolveTierByPoints(3400); // NV 13 • Chunin
    mockRankingState.ranking = {
      overall: {
        points: 3400,
        tier: resolved.tier,
        nextTier: resolved.nextTier,
        pointsToNextTier: resolved.pointsToNextTier,
        progressPercent: resolved.progressPercent,
        breakdown: {
          consistencyPoints: 720,
          volumePoints: 2460,
          progressionPoints: 220,
        },
        inactivityShieldDaysLeft: 12,
      },
      bySport: [],
    };

    const html = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank&view=ladder']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('NV 13 / 50');
    expect(html).toContain('Chunin');
    expect(html).toContain('Naruto');
    expect(html).toContain('Ver todos os 50 patamares');
    expect(html).toContain('href="/settings"');
    // Janela focada exibe patamar anterior (12), atual (13) e próximos 3 (14, 15, 16), ocultando inicialmente Nv. 50
    expect(html).toContain('Guerreiro de Escudos');
    expect(html).toContain('Respiração Constante');
    expect(html).not.toContain('Monarca das Sombras');
  });

  it('abre por padrão a convergência e mostra a rota, os domínios ativos e a coleção de sinergias', () => {
    const resolved = resolveTierByPoints(1200);
    mockRankingState.ranking = {
      overall: {
        points: 1200,
        tier: resolved.tier,
        nextTier: resolved.nextTier,
        pointsToNextTier: resolved.pointsToNextTier,
        progressPercent: resolved.progressPercent,
        breakdown: {
          consistencyPoints: 300,
          volumePoints: 800,
          progressionPoints: 100,
        },
        inactivityShieldDaysLeft: 10,
      },
      bySport: [],
      convergence: makeConvergence(),
    };

    const html = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('Patamar');
    expect(html).toContain('Talentos');
    expect(html).toContain('Caminho do Taijutsu');
    expect(html).toContain('Maestria por Domínio');
    expect(html).toContain('Ver auditoria de pontos');
  });

  it('RankingTabView expõe link para a auditoria /progress/rank/details', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank&view=ladder']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('href="/progress/rank/details"');
    expect(html).toContain('Ver auditoria de pontos');
    expect(html).toContain('Maestria por Domínio');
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

  it('renderiza o seletor unificado Patamar | Talentos e a Constelação Vertical com Build e Breakdown', () => {
    const ladderHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(ladderHtml).toContain('Patamar');
    expect(ladderHtml).toContain('Talentos');
    expect(ladderHtml).not.toContain('Índice Geral');

    mockTreeState.talentTree = {
      build: {
        id: 'hybrid_combat',
        name: 'Combate Híbrido',
        tagline: 'Potência de nocaute, carcaça blindada e gás para o último round.',
        accentColor: '#C8FF47',
        activeSports: ['boxing', 'strength', 'running'],
        branchesCount: 3,
        synergyCount: 4,
        hasCapstone: true,
      },
      totalTalentLevels: 6,
      maxActiveTalentLevels: 95,
      totalTalentXp: 390,
      archivedTalentXp: 0,
      archivedBranchesCount: 0,
      coreNodes: [
        {
          id: 'core_consistency',
          layer: 'core',
          slot: 1,
          title: 'Chama da Constância',
          subtitle: 'Semanas seguidas',
          description: 'Desc',
          metricUnit: 'semanas',
          accentColor: '#C8FF47',
          level: 2,
          maxLevel: 5,
          currentValue: 9,
          nextTargetValue: 16,
          progressPercent: 12,
          progressLabel: '9 / 16 semanas',
          earnedXp: 120,
          nextLevelXp: 140,
          levels: [
            { level: 1, targetValue: 3, xpReward: 40, requirementLabel: '3 sem' },
            { level: 2, targetValue: 8, xpReward: 80, requirementLabel: '8 sem' },
            { level: 3, targetValue: 16, xpReward: 140, requirementLabel: '16 sem' },
            { level: 4, targetValue: 32, xpReward: 220, requirementLabel: '32 sem' },
            { level: 5, targetValue: 52, xpReward: 350, requirementLabel: '52 sem' },
          ],
        },
      ],
      activeBranches: [],
      synergyNodes: [
        {
          id: 'syn_strength_boxing',
          layer: 'synergy',
          connectedSports: ['strength', 'boxing'],
          slot: 1,
          title: 'Poder de Nocaute',
          subtitle: 'Musculação + Boxe',
          description: 'Desc',
          metricUnit: 'semanas',
          accentColor: '#FF6B4A',
          level: 1,
          maxLevel: 5,
          currentValue: 3,
          nextTargetValue: 5,
          progressPercent: 33,
          progressLabel: '3 / 5 semanas',
          earnedXp: 75,
          nextLevelXp: 140,
          levels: [
            { level: 1, targetValue: 2, xpReward: 75, requirementLabel: '2 sem' },
            { level: 2, targetValue: 5, xpReward: 140, requirementLabel: '5 sem' },
            { level: 3, targetValue: 12, xpReward: 225, requirementLabel: '12 sem' },
            { level: 4, targetValue: 24, xpReward: 340, requirementLabel: '24 sem' },
            { level: 5, targetValue: 42, xpReward: 500, requirementLabel: '42 sem' },
          ],
        },
      ],
      capstoneNode: {
        id: 'capstone_total_synergy',
        layer: 'capstone',
        connectedSports: ['boxing', 'strength', 'running'],
        slot: 4,
        title: 'Sinergia Total',
        subtitle: 'Nó Supremo',
        description: 'Desc',
        metricUnit: 'semanas',
        accentColor: '#C8FF47',
        level: 1,
        maxLevel: 5,
        currentValue: 2,
        nextTargetValue: 4,
        progressPercent: 33,
        progressLabel: '2 / 4 semanas',
        earnedXp: 75,
        nextLevelXp: 140,
        levels: [
          { level: 1, targetValue: 1, xpReward: 75, requirementLabel: '1 sem' },
          { level: 2, targetValue: 4, xpReward: 140, requirementLabel: '4 sem' },
          { level: 3, targetValue: 10, xpReward: 225, requirementLabel: '10 sem' },
          { level: 4, targetValue: 20, xpReward: 340, requirementLabel: '20 sem' },
          { level: 5, targetValue: 36, xpReward: 500, requirementLabel: '36 sem' },
        ],
      },
    };

    const treeHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank&view=tree']}>
        <TalentTreeView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(treeHtml).toContain('Combate Híbrido');
    expect(treeHtml).toContain('Chama da Constância');
    expect(treeHtml).toContain('Poder de Nocaute');
    expect(treeHtml).toContain('Sinergia Total');
    expect(treeHtml).toContain('Base Atlética');
    expect(treeHtml).toContain('Esportes');
    expect(treeHtml).toContain('Sinergias');
    expect(treeHtml).toContain('somado ao Rank Principal');
  });

  it('exibe 2 Chaves (ACTIVE, DEFEATED, PENDING_SPAWN), BossHomeStrip, selos ⚔/✓ na RankingBadgePill e Bestiário', () => {
    const t6 = RANKING_TIERS.find((t) => t.level === 6)!;
    const t7 = RANKING_TIERS.find((t) => t.level === 7)!;

    const demoActiveBoss = {
      id: 'boss_lv6_to_7_demo',
      status: 'ACTIVE' as const,
      sourceTierLevel: t6.level,
      sourceTierTitle: t6.title,
      sourceUniverse: t6.universe,
      lockedLevel: 6,
      targetLevel: 7,
      targetTierTitle: t7.title,
      universe: t6.universe,
      accentColor: t6.accentColor,
      era: 2 as const,
      difficultyTier: 'dificil' as const,
      difficultyBadge: 'DIFÍCIL • ERA 2',
      isEraMilestone: false,
      bossName: 'Mestre Marin — Prova da Urna de Bronze',
      bossTitle: 'Provação de Aspirante do Santuário • Rumo a Nv. 7',
      drawnSports: ['boxing'],
      drawnSportNames: ['Boxe'],
      lore: 'Sustente o ritmo sob pressão sem baixar a guarda.',
      tacticalTip: 'Priorize deslocamento e jabs retos nos rounds finais.',
      hpRemainingPercent: 45,
      bankedXp: 150,
      gateMinPoints: t7.minPoints,
      windowDays: null,
      spawnedAt: '2026-12-08T10:00:00.000Z',
      expiresAt: null,
      canReroll: true,
      rerollReason: 'weekly_tactical' as const,
      nextRerollAvailableAt: null,
      conditions: [
        {
          id: 'cond_1',
          type: 'BOXING_ROUNDS_SINGLE_SESSION' as const,
          sportSlug: 'boxing',
          sportName: 'Boxe',
          label: 'Fechar 1 sessão de Boxe com >= 18 rounds e RPE >= 7.5',
          targetValue: 18,
          minAllowedTarget: 15,
          maxAllowedTarget: 20,
          currentValue: 10,
          minRpe: 7.5,
          unit: 'rounds',
          mode: 'single_session' as const,
          progressPercent: 55,
          completed: false,
        },
      ],
    };

    mockRankingState.ranking = {
      overall: {
        points: 2050,
        tier: t6,
        nextTier: t7,
        pointsToNextTier: 0,
        progressPercent: 100,
        isPromotionLocked: true,
        bossStatus: 'ACTIVE',
        gateStatus: 'GATE_LOCKED',
        bankedXp: 150,
        breakdown: {
          consistencyPoints: 500,
          volumePoints: 1350,
          progressionPoints: 200,
        },
        inactivityShieldDaysLeft: 14,
      },
      bySport: [],
      bossStatus: 'ACTIVE',
      gateStatus: 'GATE_LOCKED',
      activeBoss: demoActiveBoss,
    };

    const pillLockedHtml = renderToString(
      <MemoryRouter>
        <RankingBadgePill />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(pillLockedHtml).toContain('NV 6');
    expect(pillLockedHtml).toContain('⚔');

    const tabActiveHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(tabActiveHtml).toContain('Mestre Marin — Prova da Urna de Bronze');
    expect(tabActiveHtml).toContain('HP 45%');
    expect(tabActiveHtml).toContain('150 XP no cofre');
    expect(tabActiveHtml).toContain('Adaptar Prova');

    // BossHomeStrip em modo compacto (<100% XP) vs modo PORTÃO BLOQUEADO (100% XP)
    const homeCompactHtml = renderToString(
      <MemoryRouter>
        <BossHomeStrip boss={demoActiveBoss} bossStatus="ACTIVE" isPromotionLocked={false} />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(homeCompactHtml).toContain('Mestre Marin — Prova da Urna de Bronze');
    expect(homeCompactHtml).toContain('HP 45%');

    const homeLockedHtml = renderToString(
      <MemoryRouter>
        <BossHomeStrip
          boss={demoActiveBoss}
          bossStatus="ACTIVE"
          isPromotionLocked
          bankedXp={150}
        />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(homeLockedHtml).toContain('PORTÃO BLOQUEADO');
    expect(homeLockedHtml).toContain('+150 XP no cofre');

    // Estado DEFEATED (PORTÃO ABERTO): selo ✓ na RankingBadgePill e card verde na RankingTabView
    const defeatedDemo = {
      id: 'boss_lv6_defeated',
      sourceTierLevel: t6.level,
      sourceTierTitle: t6.title,
      sourceUniverse: t6.universe,
      lockedLevel: 6,
      targetLevel: 7,
      targetTierTitle: t7.title,
      universe: t6.universe,
      bossName: 'Mestre Marin — Prova da Urna de Bronze',
      bossTitle: 'Provação de Aspirante do Santuário • Rumo a Nv. 7',
      difficultyTier: 'dificil' as const,
      difficultyBadge: 'DIFÍCIL • ERA 2',
      isEraMilestone: false,
      drawnSports: ['boxing'],
      drawnSportNames: ['Boxe'],
      defeatedAt: '2026-12-08T14:00:00.000Z',
      unlockedBankedXp: 120,
      decisiveSessionIds: ['sess-1'],
    };

    mockRankingState.ranking = {
      ...mockRankingState.ranking,
      overall: {
        ...mockRankingState.ranking.overall,
        isPromotionLocked: false,
        bossStatus: 'DEFEATED',
        gateStatus: 'GATE_OPEN',
        progressPercent: 68,
        pointsToNextTier: 120,
      },
      bossStatus: 'DEFEATED',
      gateStatus: 'GATE_OPEN',
      activeBoss: null,
      currentLevelDefeatedBoss: defeatedDemo,
    };

    const pillOpenHtml = renderToString(
      <MemoryRouter>
        <RankingBadgePill />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(pillOpenHtml).toContain('✓');

    const tabOpenHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(tabOpenHtml).toContain('DERROTADO ✓ • PORTÃO ABERTO');

    // Estado PENDING_SPAWN: aviso discreto + botão Invocar Guardião
    mockRankingState.ranking = {
      ...mockRankingState.ranking,
      bossStatus: 'PENDING_SPAWN',
      gateStatus: 'IN_PROGRESS',
      activeBoss: null,
      currentLevelDefeatedBoss: null,
      pendingSpawnReason: 'A IA está sincronizando.',
    };
    const tabPendingHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(tabPendingHtml).toContain('Guardião aguardando invocação pela IA');
    expect(tabPendingHtml).toContain('Invocar Guardião');

    // Bestiário na RankDetailsPage
    mockDetailsState.details = {
      ...(mockDetailsState.details as RankingDetails),
      defeatedBosses: [defeatedDemo],
    };

    const detailsHtml = renderToString(
      <MemoryRouter>
        <RankDetailsPage />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(detailsHtml).toContain('Bestiário (Guardiões Derrotados)');
    expect(detailsHtml).toContain('Mestre Marin — Prova da Urna de Bronze');
    expect(detailsHtml).toContain('+120 XP');

    // Regressão Bug #1: Boss ativo desde o 1º dia do nível com XP < 100% NÃO deve exibir "Portão Bloqueado"
    mockRankingState.ranking = {
      overall: {
        points: 2500,
        tier: t6,
        nextTier: t7,
        pointsToNextTier: 290,
        progressPercent: 35,
        isPromotionLocked: false,
        bossStatus: 'ACTIVE',
        gateStatus: 'IN_PROGRESS',
        bankedXp: 0,
        breakdown: {
          consistencyPoints: 500,
          volumePoints: 1800,
          progressionPoints: 200,
        },
        inactivityShieldDaysLeft: 14,
      },
      bySport: [],
      bossStatus: 'ACTIVE',
      gateStatus: 'IN_PROGRESS',
      activeBoss: { ...demoActiveBoss, bankedXp: 0 },
    };

    const inProgressHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(inProgressHtml).toContain('Faltam 290 pts (35%)');
    expect(inProgressHtml).toContain('Prova em Curso');
    expect(inProgressHtml).not.toContain('Portão Bloqueado');

    // Na Escada de Evolução da RankingTabView: sem seção duplicada de Bestiário abaixo,
    // linha do nível superado exibe apenas o nome do Guardião + botão "Detalhes"
    const t12 = RANKING_TIERS.find((t) => t.level === 12)!;
    const t11 = RANKING_TIERS.find((t) => t.level === 11)!;
    mockRankingState.ranking = {
      overall: {
        points: t12.minPoints + 120,
        tier: t12,
        nextTier: RANKING_TIERS.find((t) => t.level === 13)!,
        pointsToNextTier: 300,
        progressPercent: 30,
        breakdown: { consistencyPoints: 600, volumePoints: 1800, progressionPoints: 500 },
        inactivityShieldDaysLeft: 14,
      },
      bySport: [],
      defeatedBosses: [
        {
          ...defeatedDemo,
          id: 'boss_lv11_misty',
          sourceTierLevel: 11,
          sourceTierTitle: t11.title,
          lockedLevel: 11,
          targetLevel: 12,
          targetTierTitle: t12.title,
          bossName: 'Misty de Lagarto',
        },
      ],
    };

    const ladderCompactHtml = renderToString(
      <MemoryRouter initialEntries={['/progress?tab=rank']}>
        <RankingTabView />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');
    expect(ladderCompactHtml).not.toContain('Bestiário (Guardiões Derrotados)');
    expect(ladderCompactHtml).not.toContain('Guardião derrotado:');
    expect(ladderCompactHtml).toContain('Misty de Lagarto');
    expect(ladderCompactHtml).toContain('Detalhes');
  });
});
