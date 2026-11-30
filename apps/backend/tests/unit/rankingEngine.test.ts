import { describe, expect, it } from 'vitest';
import { RANKING_TIERS, RankingSummarySchema } from '@pacelog/shared';
import {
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

describe('Ranking Deterministic Engine (Anime Archetypes)', () => {
  it('inicia no tier F (Figurante de Fundo) com 0 pontos para usuário novo', () => {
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
    expect(summary.overall.tier.code).toBe('F');
    expect(summary.overall.nextTier?.code).toBe('E');
    expect(summary.overall.pointsToNextTier).toBe(100);
    expect(summary.overall.progressPercent).toBe(0);
    expect(summary.overall.inactivityShieldDaysLeft).toBe(14);
    expect(summary.bySport).toHaveLength(2);
    expect(summary.bySport.every((s) => s.tier.code === 'F' && s.points === 0)).toBe(true);
  });

  it('protege contra inflação em um único dia (spam de treinos no mesmo dia não sobe para E)', () => {
    const twoSessionsToday: RankingSessionRecord[] = [
      makeRunningSession('s1', 0, { durationSeconds: 3600, rpe: 8 }),
      makeRunningSession('s2', 0, { durationSeconds: 3600, rpe: 8 }),
    ];

    const twentySessionsSameDay: RankingSessionRecord[] = Array.from({ length: 20 }, (_, i) => ({
      id: `spam-${i}`,
      sportKey: 'running',
      startedAt: new Date(BASE_REF.getTime() - i * 5 * 60 * 1000), // Mesmo dia calendário
      durationSeconds: 5400,
      rpe: 10,
      metrics: { distanceKm: 15, distanceMeters: 15000, paceSecondsPerKm: 280 },
    }));

    const honestSummary = computeRankingSummaryFromData({
      sessions: twoSessionsToday,
      referenceDate: BASE_REF,
    });
    const spamSummary = computeRankingSummaryFromData({
      sessions: twentySessionsSameDay,
      referenceDate: BASE_REF,
    });

    // Ambos permanecem estritamente no tier F (< 100 pts) e o spam bate exatamente no teto diário
    expect(spamSummary.overall.tier.code).toBe('F');
    expect(spamSummary.overall.points).toBeLessThan(100);
    expect(spamSummary.overall.points).toBe(honestSummary.overall.points);
    expect(spamSummary.overall.breakdown.progressionPoints).toBe(0);
  });

  it('progride deterministicamente ao longo dos patamares F -> E -> D -> C -> B -> A -> S', () => {
    // 1. Tier F (1 treino isolado)
    const tierF = computeRankingSummaryFromData({
      sessions: [makeRunningSession('f1', 0, { durationSeconds: 1800, rpe: 5 })],
      referenceDate: BASE_REF,
    });

    // 2. Tier E (~2 semanas, 3x/sem leve)
    const sessionsE: RankingSessionRecord[] = [];
    for (const d of [12, 10, 8, 5, 2, 0]) {
      sessionsE.push(makeRunningSession(`e-${d}`, d, { durationSeconds: 2100, rpe: 6, paceSecondsPerKm: 360 }));
    }
    const tierE = computeRankingSummaryFromData({ sessions: sessionsE, referenceDate: BASE_REF });

    // 3. Tier D (~4 semanas, 3x/sem moderado)
    const sessionsD: RankingSessionRecord[] = [];
    for (let w = 0; w < 4; w++) {
      for (const offset of [0, 2, 4]) {
        const daysAgo = w * 7 + offset;
        sessionsD.push(
          makeRunningSession(`d-${daysAgo}`, daysAgo, {
            durationSeconds: 2400,
            rpe: 6,
            paceSecondsPerKm: 350,
            distanceKm: 7,
          })
        );
      }
    }
    const tierD = computeRankingSummaryFromData({ sessions: sessionsD, referenceDate: BASE_REF });

    // 4. Tier C (~6 semanas, 3-4x/sem com evolução inicial)
    const sessionsC: RankingSessionRecord[] = [];
    for (let w = 0; w < 6; w++) {
      for (const offset of [0, 2, 4]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 3;
        sessionsC.push(
          makeRunningSession(`c-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 3000 : 2600,
            rpe: 7,
            paceSecondsPerKm: isRecent ? 330 : 345,
            distanceKm: isRecent ? 9 : 7.5,
          })
        );
      }
    }
    const tierC = computeRankingSummaryFromData({ sessions: sessionsC, referenceDate: BASE_REF });

    // 5. Tier B (~8 semanas, 4x/sem consistente + evolução clara)
    const sessionsB: RankingSessionRecord[] = [];
    for (let w = 0; w < 8; w++) {
      for (const offset of [0, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 4;
        sessionsB.push(
          makeRunningSession(`b-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 3400 : 2800,
            rpe: 7,
            paceSecondsPerKm: isRecent ? 315 : 345,
            distanceKm: isRecent ? 10 : 8,
          })
        );
      }
    }
    const tierB = computeRankingSummaryFromData({ sessions: sessionsB, referenceDate: BASE_REF });

    // 6. Tier A (~12 semanas, 4-5x/sem forte + evolução alta)
    const sessionsA: RankingSessionRecord[] = [];
    for (let w = 0; w < 12; w++) {
      for (const offset of [0, 1, 3, 4, 6]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 4;
        sessionsA.push(
          makeRunningSession(`a-${daysAgo}`, daysAgo, {
            durationSeconds: isRecent ? 3800 : 3200,
            rpe: 7,
            paceSecondsPerKm: isRecent ? 300 : 340,
            distanceKm: isRecent ? 12 : 9,
          })
        );
      }
    }
    const tierA = computeRankingSummaryFromData({ sessions: sessionsA, referenceDate: BASE_REF });

    // 7. Tier S (Lenda Absoluta: 20 semanas multi-esporte consistentes 5x/sem + evolução em 2 frentes)
    const sessionsS: RankingSessionRecord[] = [];
    for (let w = 0; w < 20; w++) {
      for (const offset of [0, 1, 2, 4, 5]) {
        const daysAgo = w * 7 + offset;
        const isRecent = w < 4;
        if (offset % 2 === 0) {
          sessionsS.push(
            makeRunningSession(`sr-${daysAgo}`, daysAgo, {
              durationSeconds: isRecent ? 4500 : 3600,
              rpe: 8,
              paceSecondsPerKm: isRecent ? 275 : 330,
              distanceKm: isRecent ? 15 : 10,
            })
          );
        } else {
          sessionsS.push({
            id: `ss-${daysAgo}`,
            sportKey: 'strength',
            startedAt: new Date(BASE_REF.getTime() - daysAgo * MS_PER_DAY),
            durationSeconds: isRecent ? 4200 : 3600,
            rpe: 8,
            metrics: {
              totalVolumeKg: isRecent ? 11500 : 8200,
              estimatedOneRepMax: isRecent ? 135 : 105,
              maxWeightKg: isRecent ? 115 : 90,
            },
          });
        }
      }
    }
    const tierS = computeRankingSummaryFromData({ sessions: sessionsS, referenceDate: BASE_REF });

    // Verifica ordem estrita de pontos e cobertura da escada F..S
    const ladder = [tierF, tierE, tierD, tierC, tierB, tierA, tierS];
    for (let i = 1; i < ladder.length; i++) {
      expect(ladder[i].overall.points).toBeGreaterThan(ladder[i - 1].overall.points);
    }

    expect(tierF.overall.tier.code).toBe('F');
    expect(['E', 'D']).toContain(tierE.overall.tier.code);
    expect(tierS.overall.tier.code).toBe('S');
    expect(tierS.overall.nextTier).toBeNull();
    expect(tierS.overall.pointsToNextTier).toBe(0);
    expect(tierS.overall.progressPercent).toBe(100);
    expect(RANKING_TIERS).toHaveLength(7);
  });

  it('respeita a janela de carência de 14 dias sem penalidade antes de decaimento suave', () => {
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

    const atDay0 = computeRankingSummaryFromData({
      sessions,
      referenceDate: BASE_REF,
    });
    const atDay7Deload = computeRankingSummaryFromData({
      sessions,
      referenceDate: new Date(BASE_REF.getTime() + 7 * MS_PER_DAY),
    });
    const atDay14Limit = computeRankingSummaryFromData({
      sessions,
      referenceDate: new Date(BASE_REF.getTime() + 14 * MS_PER_DAY),
    });
    const atDay24PostGrace = computeRankingSummaryFromData({
      sessions,
      referenceDate: new Date(BASE_REF.getTime() + 24 * MS_PER_DAY),
    });

    // Zero perda de pontos ou rebaixamento durante os 14 dias de carência!
    expect(atDay0.overall.inactivityShieldDaysLeft).toBe(14);
    expect(atDay7Deload.overall.inactivityShieldDaysLeft).toBe(7);
    expect(atDay14Limit.overall.inactivityShieldDaysLeft).toBe(0);

    expect(atDay7Deload.overall.points).toBe(atDay0.overall.points);
    expect(atDay7Deload.overall.tier.code).toBe(atDay0.overall.tier.code);
    expect(atDay14Limit.overall.points).toBe(atDay0.overall.points);
    expect(atDay14Limit.overall.tier.code).toBe(atDay0.overall.tier.code);

    // Após 14 dias (dia 24 = 10 dias além da carência), aplica decaimento suave
    expect(atDay24PostGrace.overall.inactivityShieldDaysLeft).toBe(0);
    expect(atDay24PostGrace.overall.points).toBeLessThan(atDay0.overall.points);
    expect(atDay24PostGrace.overall.points).toBeGreaterThan(Math.floor(atDay0.overall.points * 0.5));
  });

  it('calcula o ranking individual por esporte com contagem e tendência corretas', () => {
    const sessions: RankingSessionRecord[] = [
      // Corrida em evolução (6 sessões em dias distintos)
      makeRunningSession('r1', 35, { paceSecondsPerKm: 360, distanceKm: 6 }),
      makeRunningSession('r2', 32, { paceSecondsPerKm: 355, distanceKm: 6 }),
      makeRunningSession('r3', 29, { paceSecondsPerKm: 350, distanceKm: 7 }),
      makeRunningSession('r4', 10, { paceSecondsPerKm: 315, distanceKm: 9 }),
      makeRunningSession('r5', 5, { paceSecondsPerKm: 310, distanceKm: 10 }),
      makeRunningSession('r6', 1, { paceSecondsPerKm: 305, distanceKm: 10 }),
      // Boxe iniciante (1 sessão)
      {
        id: 'bx1',
        sportKey: 'boxing',
        startedAt: new Date(BASE_REF.getTime() - 2 * MS_PER_DAY),
        durationSeconds: 2400,
        rpe: 7,
        metrics: { roundsCount: 6, punchesThrownEstimate: 300 },
      },
    ];

    const summary = computeRankingSummaryFromData({
      sessions,
      userSports: [
        { sportKey: 'running', displayName: 'Corrida', isActive: true },
        { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
        { sportKey: 'swimming', displayName: 'Natação', isActive: true },
      ],
      referenceDate: BASE_REF,
    });

    const running = summary.bySport.find((s) => s.sportSlug === 'running')!;
    const boxing = summary.bySport.find((s) => s.sportSlug === 'boxing')!;
    const swimming = summary.bySport.find((s) => s.sportSlug === 'swimming')!;

    expect(running.sessionsCount).toBe(6);
    expect(running.trend).toBe('up');
    expect(running.points).toBeGreaterThan(boxing.points);

    expect(boxing.sessionsCount).toBe(1);
    expect(boxing.points).toBeGreaterThan(0);

    expect(swimming.sessionsCount).toBe(0);
    expect(swimming.points).toBe(0);
    expect(swimming.tier.code).toBe('F');
  });
});
