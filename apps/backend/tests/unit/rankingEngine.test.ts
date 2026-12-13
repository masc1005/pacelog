import { describe, expect, it } from 'vitest';
import {
  BASE_RANKING_MAX_LEVEL,
  MULTIVERSE_UNIVERSES,
  RANKING_TIERS,
  RankingDetailsSchema,
  RankingSummarySchema,
  SPORT_RANK_SCALE,
  buildAscensionRankingTier,
  getRankingTierByLevel,
  getScaledRankingTiers,
  resolveTierByPoints,
} from '@pacelog/shared';
import {
  computeRankingDetailsFromData,
  computeRankingSummaryFromData,
  type RankingSessionRecord,
} from '../../src/modules/ranking/ranking.service.js';

const BASE_REF = new Date('2026-08-30T15:00:00.000Z');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function makeRunningSession(
  id: string,
  daysAgo: number,
  options?: {
    durationSeconds?: number;
    rpe?: number;
    distanceKm?: number;
    paceSecondsPerKm?: number;
  }
): RankingSessionRecord {
  const durationSeconds = options?.durationSeconds ?? 3600;
  const rpe = options?.rpe ?? 7;
  const distanceKm = options?.distanceKm ?? 10;
  const paceSecondsPerKm = options?.paceSecondsPerKm ?? 330;

  return {
    id,
    sportKey: 'running',
    startedAt: new Date(BASE_REF.getTime() - daysAgo * MS_PER_DAY),
    durationSeconds,
    rpe,
    metrics: {
      distanceKm,
      distanceMeters: distanceKm * 1000,
      paceSecondsPerKm,
    },
  };
}

describe('Ranking Deterministic Engine (50-Level Multiverse Ladder + Infinite Ascension)', () => {
  it('define os 50 patamares cobrindo todos os 18 universos em ordem estritamente crescente de minPoints e aplica SPORT_RANK_SCALE', () => {
    expect(BASE_RANKING_MAX_LEVEL).toBe(50);
    expect(RANKING_TIERS).toHaveLength(50);
    expect(RANKING_TIERS[0]).toMatchObject({
      level: 1,
      universe: 'base',
      title: 'Humano Comum',
      minPoints: 0,
    });
    expect(RANKING_TIERS[49]).toMatchObject({
      level: 50,
      universe: 'dragon_ball',
      title: 'Instinto Superior',
      minPoints: 86000,
    });

    const usedUniverses = new Set(RANKING_TIERS.map((t) => t.universe));
    for (const universe of MULTIVERSE_UNIVERSES) {
      expect(usedUniverses.has(universe)).toBe(true);
    }

    for (let i = 0; i < RANKING_TIERS.length; i++) {
      expect(RANKING_TIERS[i].level).toBe(i + 1);
      if (i > 0) {
        expect(RANKING_TIERS[i].minPoints).toBeGreaterThan(RANKING_TIERS[i - 1].minPoints);
        expect(RANKING_TIERS[i - 1].maxPoints).toBe(RANKING_TIERS[i].minPoints - 1);
      }
    }

    const level51 = buildAscensionRankingTier(51);
    expect(RANKING_TIERS[49].maxPoints).toBe(level51.minPoints - 1);

    const scaled = getScaledRankingTiers(SPORT_RANK_SCALE);
    expect(scaled).toHaveLength(50);
    expect(scaled[0].minPoints).toBe(0);
    for (let i = 1; i < scaled.length; i++) {
      expect(scaled[i].minPoints).toBeGreaterThan(scaled[i - 1].minPoints);
    }
  });

  it('inicia em Humano Comum (Nv. 1) com 0 pontos para usuário novo', () => {
    const summary = computeRankingSummaryFromData({
      sessions: [],
      userSports: [
        { sportKey: 'running', displayName: 'Corrida', isActive: true },
        { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      ],
      referenceDate: BASE_REF,
    });

    expect(RankingSummarySchema.safeParse(summary).success).toBe(true);
    expect(summary.overall.points).toBe(0);
    expect(summary.overall.maxLevel).toBe(50);
    expect(summary.overall.tier.level).toBe(1);
    expect(summary.overall.tier.title).toBe('Humano Comum');
    expect(summary.overall.nextTier?.level).toBe(2);
    expect(summary.overall.nextTier?.title).toBe('Caçador Rank E');
    expect(summary.overall.pointsToNextTier).toBe(150);
    expect(summary.overall.inactivityShieldDaysLeft).toBe(14);
    expect(summary.bySport).toHaveLength(2);
    expect(summary.bySport.every((s) => s.tier.level === 1 && s.points === 0)).toBe(true);
  });

  it('mantém usuários com poucos treinos ou spam em um único dia nos níveis iniciais da Era 1', () => {
    // Spam de 20 treinos pesados no mesmo dia não sai do Nv. 1 (< 150 pts)
    const twentySessionsSameDay: RankingSessionRecord[] = Array.from({ length: 20 }, (_, i) => ({
      id: `spam-${i}`,
      sportKey: 'running',
      startedAt: new Date(BASE_REF.getTime() - i * 5 * 60 * 1000),
      durationSeconds: 5400,
      rpe: 10,
      metrics: { distanceKm: 15, distanceMeters: 15000, paceSecondsPerKm: 280 },
    }));

    const spamSummary = computeRankingSummaryFromData({
      sessions: twentySessionsSameDay,
      referenceDate: BASE_REF,
    });
    expect(spamSummary.overall.tier.level).toBe(1);
    expect(spamSummary.overall.points).toBeLessThan(150);

    // 8 treinos distribuídos em ~3 semanas permanece nos níveis iniciais da Era 1 (2 a 6)
    const fewWorkouts = [18, 16, 13, 11, 8, 6, 3, 0].map((d) =>
      makeRunningSession(`few-${d}`, d, { durationSeconds: 2700, rpe: 7 })
    );
    const fewSummary = computeRankingSummaryFromData({
      sessions: fewWorkouts,
      referenceDate: BASE_REF,
    });
    expect(fewSummary.overall.tier.level).toBeGreaterThanOrEqual(2);
    expect(fewSummary.overall.tier.level).toBeLessThanOrEqual(6);
  });

  it('calibra curva realista de 50 níveis + Ascensão Infinita contínua pós-Nv. 50 (★1, ★2...)', () => {
    const sixWeeksSessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 6; w++) {
      for (const offset of [0, 1, 3, 5, 6]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 3;
        sixWeeksSessions.push(
          makeRunningSession(`m1-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 3600 : 3000,
            rpe: 7,
            paceSecondsPerKm: isRecent ? 315 : 340,
            distanceKm: isRecent ? 11 : 9,
          })
        );
      }
    }
    const oneAndHalfMonth = computeRankingSummaryFromData({
      sessions: sixWeeksSessions,
      referenceDate: BASE_REF,
    });
    expect(oneAndHalfMonth.overall.tier.level).toBeGreaterThanOrEqual(7);
    expect(oneAndHalfMonth.overall.tier.level).toBeLessThanOrEqual(12);

    const twoMonthsSessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 9; w++) {
      for (const offset of [0, 1, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 4;
        twoMonthsSessions.push(
          makeRunningSession(`m2-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 4200 : 3400,
            rpe: 8,
            paceSecondsPerKm: isRecent ? 300 : 335,
            distanceKm: isRecent ? 13 : 10,
          })
        );
      }
    }
    const twoMonths = computeRankingSummaryFromData({
      sessions: twoMonthsSessions,
      referenceDate: BASE_REF,
    });
    expect(twoMonths.overall.tier.level).toBeGreaterThanOrEqual(9);
    expect(twoMonths.overall.tier.level).toBeLessThanOrEqual(14);

    const sixMonthsSessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 26; w++) {
      for (const offset of [0, 1, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        sixMonthsSessions.push(
          makeRunningSession(`h6-${daysAgo}`, daysAgo, {
            durationSeconds: 3900,
            rpe: 8,
            paceSecondsPerKm: Math.max(250, 350 - Math.floor((26 - w) * 2)),
            distanceKm: 12,
          })
        );
      }
    }
    const sixMonths = computeRankingSummaryFromData({
      sessions: sixMonthsSessions,
      referenceDate: BASE_REF,
    });
    expect(sixMonths.overall.tier.level).toBeLessThan(26);

    const oneYearPlusSessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 56; w++) {
      const cycleIndex = Math.floor((55 - w) / 4);
      for (const offset of [0, 1, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        oneYearPlusSessions.push(
          makeRunningSession(`yr-${daysAgo}`, daysAgo, {
            durationSeconds: 4500,
            rpe: 8,
            paceSecondsPerKm: Math.max(225, 360 - cycleIndex * 8),
            distanceKm: 12 + cycleIndex * 0.4,
          })
        );
      }
    }
    const oneYearPlus = computeRankingSummaryFromData({
      sessions: oneYearPlusSessions,
      referenceDate: BASE_REF,
    });
    expect(oneYearPlus.overall.tier.level).toBeGreaterThanOrEqual(24);

    const ultraSessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 390; w++) {
      const progressStep = Math.floor((389 - w) / 8);
      for (const offset of [0, 1, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        if (offset % 2 === 0) {
          ultraSessions.push(
            makeRunningSession(`ui-r-${daysAgo}`, daysAgo, {
              durationSeconds: 4500,
              rpe: 9,
              paceSecondsPerKm: Math.max(200, 360 - progressStep * 3),
              distanceKm: 15,
            })
          );
        } else {
          ultraSessions.push({
            id: `ui-s-${daysAgo}`,
            sportKey: 'strength',
            startedAt: new Date(BASE_REF.getTime() - daysAgo * MS_PER_DAY),
            durationSeconds: 4500,
            rpe: 9,
            metrics: {
              totalVolumeKg: 7000 + progressStep * 250,
              estimatedOneRepMax: 90 + progressStep * 2,
              maxWeightKg: 80 + progressStep * 1.5,
            },
          });
        }
      }
    }
    const ultraSummary = computeRankingSummaryFromData({
      sessions: ultraSessions,
      referenceDate: BASE_REF,
    });
    expect(ultraSummary.overall.tier.level).toBeGreaterThanOrEqual(50);
    expect(ultraSummary.overall.tier.title).toContain('Instinto Superior');
    expect(ultraSummary.overall.nextTier).not.toBeNull();
    expect(ultraSummary.overall.nextTier!.level).toBe(ultraSummary.overall.tier.level + 1);
    expect(ultraSummary.overall.nextTier!.isAscension).toBe(true);

    // Valida progressão contínua na Ascensão Infinita até níveis elevados (ex.: 200.000+ pts)
    const highAscension = resolveTierByPoints(200_000);
    expect(highAscension.tier.level).toBeGreaterThan(60);
    expect(highAscension.tier.isAscension).toBe(true);
    expect(highAscension.tier.ascensionStars).toBe(highAscension.tier.level - 50);
    expect(highAscension.tier.title).toBe(`Instinto Superior ★${highAscension.tier.ascensionStars}`);
    expect(highAscension.nextTier.level).toBe(highAscension.tier.level + 1);
    expect(getRankingTierByLevel(highAscension.tier.level).minPoints).toBe(
      highAscension.tier.minPoints
    );
  });

  it('respeita a janela de carência de 14 dias sem penalidade antes do decaimento suave', () => {
    const sessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 8; w++) {
      for (const offset of [0, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        sessions.push(
          makeRunningSession(`g-${daysAgo}`, daysAgo, {
            durationSeconds: 3300,
            rpe: 7,
            paceSecondsPerKm: w < 4 ? 310 : 340,
            distanceKm: w < 4 ? 10 : 8,
          })
        );
      }
    }

    const atDay0 = computeRankingSummaryFromData({ sessions, referenceDate: BASE_REF });
    const atDay14Limit = computeRankingSummaryFromData({
      sessions,
      referenceDate: new Date(BASE_REF.getTime() + 14 * MS_PER_DAY),
    });
    const atDay25PostGrace = computeRankingSummaryFromData({
      sessions,
      referenceDate: new Date(BASE_REF.getTime() + 25 * MS_PER_DAY),
    });

    expect(atDay0.overall.inactivityShieldDaysLeft).toBe(14);
    expect(atDay14Limit.overall.inactivityShieldDaysLeft).toBe(0);
    expect(atDay14Limit.overall.points).toBe(atDay0.overall.points);
    expect(atDay25PostGrace.overall.points).toBeLessThan(atDay0.overall.points);
  });

  it('retorna em bySport estritamente os esportes ativos em userSports, ocultando desativados/não selecionados', () => {
    const sessions: RankingSessionRecord[] = [
      makeRunningSession('r1', 3),
      makeRunningSession('r2', 1),
      {
        id: 'box-old-1',
        sportKey: 'boxing',
        startedAt: new Date(BASE_REF.getTime() - 2 * MS_PER_DAY),
        durationSeconds: 3600,
        rpe: 8,
        metrics: { rounds: 10 },
      },
      {
        id: 'swim-unselected-1',
        sportKey: 'swimming',
        startedAt: new Date(BASE_REF.getTime() - 4 * MS_PER_DAY),
        durationSeconds: 2700,
        rpe: 7,
        metrics: { totalDistanceMeters: 1500 },
      },
    ];

    const summary = computeRankingSummaryFromData({
      sessions,
      userSports: [
        { sportKey: 'running', displayName: 'Corrida', isActive: true },
        { sportKey: 'strength', displayName: 'Musculação', isActive: true },
        { sportKey: 'boxing', displayName: 'Boxe', isActive: false },
      ],
      referenceDate: BASE_REF,
    });

    const slugs = summary.bySport.map((s) => s.sportSlug);
    expect(slugs).toEqual(['running', 'strength']);
    expect(slugs).not.toContain('boxing');
    expect(slugs).not.toContain('swimming');

    const onlyRunningSummary = computeRankingSummaryFromData({
      sessions: sessions.filter((s) => s.sportKey === 'running'),
      userSports: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
      referenceDate: BASE_REF,
    });
    expect(summary.overall.points).toBeGreaterThan(onlyRunningSummary.overall.points);
  });

  it('gera auditoria determinística em computeRankingDetailsFromData com soma exata de pilares, marcos cronológicos e filtro de esportes ativos', () => {
    const sessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 10; w++) {
      for (const offset of [0, 1, 3, 5]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 5;
        sessions.push(
          makeRunningSession(`aud-r-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 3900 : 3000,
            rpe: 8,
            paceSecondsPerKm: isRecent ? 305 : 345,
            distanceKm: isRecent ? 12 : 9,
          })
        );
      }
    }
    // Sessão antiga de modalidade desativada ('boxing')
    sessions.push({
      id: 'aud-box-inactive',
      sportKey: 'boxing',
      startedAt: new Date(BASE_REF.getTime() - 40 * MS_PER_DAY),
      durationSeconds: 3600,
      rpe: 7,
      metrics: { rounds: 8 },
    });

    const input = {
      sessions,
      userSports: [
        { sportKey: 'running', displayName: 'Corrida', isActive: true },
        { sportKey: 'strength', displayName: 'Musculação', isActive: true },
        { sportKey: 'boxing', displayName: 'Boxe', isActive: false },
      ],
      referenceDate: BASE_REF,
    };

    const summary = computeRankingSummaryFromData(input);
    const details = computeRankingDetailsFromData(input);

    expect(RankingDetailsSchema.safeParse(details).success).toBe(true);
    expect(details.summary.points).toBe(summary.overall.points);
    expect(details.summary.level).toBe(summary.overall.tier.level);

    // Soma dos 4 pilares bate 100% com overall.points (inclusive sob decaimento de inatividade)
    const sumPillars = details.pillarsBreakdown.reduce((acc, p) => acc + p.points, 0);
    expect(sumPillars).toBe(summary.overall.points);

    const decayedRef = new Date(BASE_REF.getTime() + 24 * MS_PER_DAY);
    const decayedSummary = computeRankingSummaryFromData({ ...input, referenceDate: decayedRef });
    const decayedDetails = computeRankingDetailsFromData({ ...input, referenceDate: decayedRef });
    const decayedSumPillars = decayedDetails.pillarsBreakdown.reduce(
      (acc, p) => acc + p.points,
      0
    );
    expect(decayedSumPillars).toBe(decayedSummary.overall.points);

    // unlockedMilestones cobre todos os níveis 1..currentLevel em ordem cronológica não-decrescente
    expect(details.unlockedMilestones).toHaveLength(details.summary.level);
    expect(details.unlockedMilestones[0].level).toBe(1);
    expect(
      details.unlockedMilestones[details.unlockedMilestones.length - 1].level
    ).toBe(details.summary.level);
    for (let i = 1; i < details.unlockedMilestones.length; i++) {
      const prevMs = new Date(details.unlockedMilestones[i - 1].reachedAt).getTime();
      const currMs = new Date(details.unlockedMilestones[i].reachedAt).getTime();
      expect(currMs).toBeGreaterThanOrEqual(prevMs);
    }

    // sportContributions respeita exclusivamente os esportes ativos em userSports
    expect(details.sportContributions.map((s) => s.sportSlug)).toEqual(['running', 'strength']);
    expect(details.sportContributions.map((s) => s.sportSlug)).not.toContain('boxing');
    expect(details.highlights.topContributingSport?.sportSlug).toBe('running');
    expect(details.highlights.baselineBreakthroughsCount).toBeGreaterThanOrEqual(1);

    // Extrato recente <= 20 eventos e plano concreto para próximo patamar preenchido
    expect(details.recentPointsTimeline.length).toBeGreaterThan(0);
    expect(details.recentPointsTimeline.length).toBeLessThanOrEqual(20);
    expect(details.nextTierPlan.nextLevel).toBe(details.summary.level + 1);
    expect(details.nextTierPlan.pointsRemaining).toBe(summary.overall.pointsToNextTier);
    expect(details.nextTierPlan.estimatedWeeksAtCurrentPace).toBeGreaterThanOrEqual(1);
    expect(details.nextTierPlan.actionableSteps.length).toBeGreaterThanOrEqual(3);
  });

  it('exibe FitDance em bySport apenas quando habilitado e concede bônus de evolução ao superar a linha de base', () => {
    const sessions: RankingSessionRecord[] = [];
    for (let w = 0; w < 8; w++) {
      for (const offset of [0, 2, 4]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 4;
        sessions.push({
          id: `fd-${daysAgo}`,
          sportKey: 'fitdance',
          startedAt: new Date(BASE_REF.getTime() - daysAgo * MS_PER_DAY),
          durationSeconds: isRecent ? 3300 : 2700,
          rpe: 7,
          metrics: {
            classFormat: 'academy_class',
            caloriesBurned: isRecent ? 495 : 315, // 9.0 vs 7.0 kcal/min
            songsCount: isRecent ? 16 : 11,
            choreographyMastery: isRecent ? 5 : 3,
          },
        });
      }
    }

    const disabledSummary = computeRankingSummaryFromData({
      sessions,
      userSports: [{ sportKey: 'fitdance', displayName: 'FitDance', isActive: false }],
      referenceDate: BASE_REF,
    });
    expect(disabledSummary.bySport.map((s) => s.sportSlug)).not.toContain('fitdance');
    expect(disabledSummary.overall.points).toBeGreaterThan(0);

    const enabledSummary = computeRankingSummaryFromData({
      sessions,
      userSports: [{ sportKey: 'fitdance', displayName: 'FitDance', isActive: true }],
      referenceDate: BASE_REF,
    });
    const fdRank = enabledSummary.bySport.find((s) => s.sportSlug === 'fitdance');
    expect(fdRank).toBeDefined();
    expect(fdRank!.sessionsCount).toBe(sessions.length);
    expect(enabledSummary.overall.breakdown.progressionPoints).toBeGreaterThanOrEqual(35);
    expect(fdRank!.trend).toBe('up');
  });
});
