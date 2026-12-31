import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { BASE_RANKING_MAX_LEVEL, getRankingTierByLevel } from '@pacelog/shared';
import { app } from '../../src/app.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { BossGateProgressModel } from '../../src/modules/ranking/boss-gate.model.js';
import { DailyReadinessModel } from '../../src/modules/readiness/readiness.model.js';
import { rankingService } from '../../src/modules/ranking/ranking.service.js';
import { auth } from '../../src/config/auth.js';

function makeActiveBossDoc(params: {
  id?: string;
  drawnSports: string[];
  hpRemainingPercent: number;
  gateMinPoints?: number;
}) {
  const level2MinPoints = getRankingTierByLevel(2).minPoints;
  return {
    id: params.id ?? 'boss-gate-1',
    sourceTierLevel: 1,
    sourceTierTitle: 'Iniciante',
    sourceUniverse: 'base' as const,
    lockedLevel: 1,
    targetLevel: 2,
    targetTierTitle: getRankingTierByLevel(2).title,
    universe: 'base' as const,
    accentColor: '#C8FF47',
    era: 1 as const,
    difficultyTier: 'moderado' as const,
    difficultyBadge: 'Guardião',
    isEraMilestone: false,
    bossName: 'Colosso de Ferro',
    bossTitle: 'Sentinela da Forja',
    drawnSports: params.drawnSports,
    drawnSportNames: params.drawnSports.includes('strength') ? ['Musculação'] : ['Corrida'],
    lore: 'Forjado nas repetições pesadas.',
    tacticalTip: 'Mantenha volume consistente.',
    hpRemainingPercent: params.hpRemainingPercent,
    strikeHpDeltaPercent: params.hpRemainingPercent - 100,
    gateMinPoints: params.gateMinPoints ?? level2MinPoints,
    windowDays: 14,
    spawnedAt: new Date(Date.now() - 86400000),
    expiresAt: null,
    conditions: [
      {
        id: 'cond-1',
        type: params.drawnSports.includes('strength')
          ? 'STRENGTH_ACCUMULATED_VOLUME_KG'
          : 'RUNNING_DISTANCE_KM',
        sportSlug: params.drawnSports[0],
        sportName: params.drawnSports.includes('strength') ? 'Musculação' : 'Corrida',
        label: 'Meta de prova principal',
        targetValue: 999999, // Não completa pela condição principal nestes cenários
        currentValue: 0,
        progressPercent: 0,
        completed: false,
        unit: params.drawnSports.includes('strength') ? 'kg' : 'km',
        mode: 'accumulated' as const,
        minAllowedTarget: 1000,
        maxAllowedTarget: 1000000,
      },
    ],
  };
}

describe('Boss Strikes & Shadow Mode Integration Tests', () => {
  let mongoServer: MongoMemoryServer;
  let currentAuthUserId: string | null = null;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    vi.spyOn(auth.api, 'getSession').mockImplementation(async () => {
      if (!currentAuthUserId) return null;
      return {
        session: {
          id: 'test-session-id',
          userId: currentAuthUserId,
          expiresAt: new Date(Date.now() + 3600000),
          createdAt: new Date(),
          updatedAt: new Date(),
          token: 'test-token',
        },
        user: {
          id: currentAuthUserId,
          email: `${currentAuthUserId}@pacelog.app`,
          name: `Athlete ${currentAuthUserId}`,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as any;
    });
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await Promise.all([
      ActiveStrengthSessionModel.deleteMany({}),
      SessionModel.deleteMany({}),
      BossGateProgressModel.deleteMany({}),
      DailyReadinessModel.deleteMany({}),
    ]);
    currentAuthUserId = `user-battle-${randomUUID().slice(0, 8)}`;
  });

  it('aplica saldo líquido (dano -17% + cura +3% = -14% HP) em Boss Direto com idempotência no commit', async () => {
    const bossId = 'boss-direct-60';
    await BossGateProgressModel.create({
      userId: currentAuthUserId!,
      ladderVersion: BASE_RANKING_MAX_LEVEL,
      highestUnlockedLevel: 1,
      activeBoss: makeActiveBossDoc({
        id: bossId,
        drawnSports: ['strength'],
        hpRemainingPercent: 60,
      }),
    });

    const session = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(Date.now() - 3600000),
      exercises: [
        {
          id: 'ex-1',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino Reto',
          order: 0,
          role: 'primary',
          sets: [{ id: 's1', setNumber: 1, status: 'completed', type: 'working', load: 82.5, reps: 8, loadUnit: 'kg' }],
        },
        {
          id: 'ex-2',
          exerciseKey: 'remada_curvada_barra',
          exerciseNameSnapshot: 'Remada Curvada',
          order: 1,
          role: 'primary',
          sets: [{ id: 's2', setNumber: 1, status: 'completed', type: 'working', load: 60, reps: 12, loadUnit: 'kg' }],
        },
        {
          id: 'ex-3',
          exerciseKey: 'desenvolvimento_halteres',
          exerciseNameSnapshot: 'Desenvolvimento',
          order: 2,
          role: 'primary',
          sets: [{ id: 's3', setNumber: 1, status: 'planned', type: 'working', load: 24, reps: 10, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'direct',
        bossGateId: bossId,
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Sentinela da Forja',
        bossSportSlug: 'strength',
        initialHpPct: 60,
        maxSessionDamageCapPct: 25,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        readinessShieldActive: false,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 1000,
        shadowSourceLabel: 'Última vez (18/12)',
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          {
            id: 'st-1',
            exerciseEntryId: 'ex-1',
            exerciseName: 'Supino Reto',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Supino 82,5 kg',
            taunt: 'Força na barra!',
            targetWeightKg: 82.5,
            targetReps: 8,
            damagePct: 8,
            bonusXp: 0,
          },
          {
            id: 'st-2',
            exerciseEntryId: 'ex-2',
            exerciseName: 'Remada Curvada',
            conditionType: 'SET_REP_BREAKTHROUGH',
            title: 'Remada 12 reps',
            taunt: 'Puxe firme!',
            targetWeightKg: 60,
            targetReps: 12,
            damagePct: 9,
            bonusXp: 0,
          },
          {
            id: 'st-3',
            exerciseEntryId: 'ex-3',
            exerciseName: 'Desenvolvimento',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Desenvolvimento 24 kg',
            taunt: 'Acima da cabeça!',
            targetWeightKg: 24,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      },
    });

    // Finaliza sessão via POST /complete (alias de /finish)
    const finishRes = await request(app)
      .post(`/api/strength/sessions/${session.id}/complete`)
      .send({ durationMinutes: 50, rpe: 8 })
      .expect(200);

    const battleResult = finishRes.body.data.battleResult;
    expect(battleResult).toBeDefined();
    expect(battleResult.hitsLanded).toBe(2);
    expect(battleResult.missedStrikesCount).toBe(1);
    expect(battleResult.appliedDamagePct).toBe(17);
    expect(battleResult.appliedHealPct).toBe(3);
    expect(battleResult.appliedNetHpDeltaPct).toBe(-14);
    expect(battleResult.bossHpAfter).toBe(battleResult.bossHpBefore - 14);
    expect(battleResult.surpassedShadow).toBe(true); // 82.5*8 + 60*12 = 1380 > 1000

    const bossDocAfterFirst = await BossGateProgressModel.findOne({ userId: currentAuthUserId! }).lean();
    expect(bossDocAfterFirst?.activeBoss?.hpRemainingPercent).toBe(battleResult.bossHpAfter);

    // Idempotência: chamar /finish novamente não aplica dano/cura dobrados!
    await request(app)
      .post(`/api/strength/sessions/${session.id}/finish`)
      .send({ durationMinutes: 50, rpe: 8 })
      .expect(200);

    const bossDocAfterSecond = await BossGateProgressModel.findOne({ userId: currentAuthUserId! }).lean();
    expect(bossDocAfterSecond?.activeBoss?.hpRemainingPercent).toBe(battleResult.bossHpAfter);
  });

  it('Escudo de Prontidão < 50% bloqueia regeneração e cancelar sessão nunca regenera HP do Boss', async () => {
    const bossId = 'boss-shield-60';
    await BossGateProgressModel.create({
      userId: currentAuthUserId!,
      ladderVersion: BASE_RANKING_MAX_LEVEL,
      highestUnlockedLevel: 1,
      activeBoss: makeActiveBossDoc({
        id: bossId,
        drawnSports: ['strength'],
        hpRemainingPercent: 60,
      }),
    });

    // Sessão cancelada com 0/1 acertos -> NÃO regenera HP
    const cancelSession = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: [
        {
          id: 'ex-c',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino',
          order: 0,
          sets: [{ id: 'sc1', setNumber: 1, status: 'planned', type: 'working', load: 80, reps: 10, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'direct',
        bossGateId: bossId,
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Sentinela',
        bossSportSlug: 'strength',
        initialHpPct: 60,
        maxSessionDamageCapPct: 25,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        readinessShieldActive: false,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 0,
        shadowSourceLabel: null,
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          {
            id: 'st-c1',
            exerciseEntryId: 'ex-c',
            exerciseName: 'Supino',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Supino 82,5 kg',
            taunt: 'Firme!',
            targetWeightKg: 82.5,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      },
    });

    await request(app)
      .post(`/api/strength/sessions/${cancelSession.id}/cancel`)
      .expect(200);

    const bossAfterCancel = await BossGateProgressModel.findOne({ userId: currentAuthUserId! }).lean();
    expect(bossAfterCancel?.activeBoss?.hpRemainingPercent).toBe(60);

    // Agora sessão concluída com readinessShieldActive = true e 0/1 acertos -> cura bloqueada!
    const shieldSession = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: [
        {
          id: 'ex-sh',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino',
          order: 0,
          sets: [{ id: 'sh1', setNumber: 1, status: 'completed', type: 'working', load: 70, reps: 8, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'direct',
        bossGateId: bossId,
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Sentinela',
        bossSportSlug: 'strength',
        initialHpPct: 60,
        maxSessionDamageCapPct: 25,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        readinessShieldActive: true,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 0,
        shadowSourceLabel: null,
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          {
            id: 'st-sh1',
            exerciseEntryId: 'ex-sh',
            exerciseName: 'Supino',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Supino 82,5 kg',
            taunt: 'Firme!',
            targetWeightKg: 82.5,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      },
    });

    const shieldRes = await request(app)
      .post(`/api/strength/sessions/${shieldSession.id}/finish`)
      .send({ durationMinutes: 35, rpe: 7 })
      .expect(200);

    expect(shieldRes.body.data.battleResult.appliedHealPct).toBe(0);
    expect(shieldRes.body.data.battleResult.appliedNetHpDeltaPct).toBe(0);
    expect(shieldRes.body.data.battleResult.healBlockedByReadinessShield).toBe(true);
    expect(shieldRes.body.data.battleResult.bossHpAfter).toBe(
      shieldRes.body.data.battleResult.bossHpBefore
    );
  });

  it('Nocaute em Boss Direto (15% HP - 17% dano + 1 falha) anula cura, derrota Boss e gera Crônica', async () => {
    const bossId = 'boss-ko-15';
    await BossGateProgressModel.create({
      userId: currentAuthUserId!,
      ladderVersion: BASE_RANKING_MAX_LEVEL,
      highestUnlockedLevel: 1,
      activeBoss: makeActiveBossDoc({
        id: bossId,
        drawnSports: ['strength'],
        hpRemainingPercent: 15,
      }),
    });

    const session = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: [
        {
          id: 'ex-1',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino Reto',
          order: 0,
          sets: [{ id: 'k1', setNumber: 1, status: 'completed', type: 'working', load: 82.5, reps: 8, loadUnit: 'kg' }],
        },
        {
          id: 'ex-2',
          exerciseKey: 'remada_curvada_barra',
          exerciseNameSnapshot: 'Remada',
          order: 1,
          sets: [{ id: 'k2', setNumber: 1, status: 'completed', type: 'working', load: 60, reps: 12, loadUnit: 'kg' }],
        },
        {
          id: 'ex-3',
          exerciseKey: 'desenvolvimento_halteres',
          exerciseNameSnapshot: 'Desenvolvimento',
          order: 2,
          sets: [{ id: 'k3', setNumber: 1, status: 'planned', type: 'working', load: 24, reps: 10, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'direct',
        bossGateId: bossId,
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Sentinela',
        bossSportSlug: 'strength',
        initialHpPct: 15,
        maxSessionDamageCapPct: 25,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        readinessShieldActive: false,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 0,
        shadowSourceLabel: null,
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          {
            id: 'ko-1',
            exerciseEntryId: 'ex-1',
            exerciseName: 'Supino Reto',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Supino 82,5 kg',
            taunt: 'Firme!',
            targetWeightKg: 82.5,
            targetReps: 8,
            damagePct: 8,
            bonusXp: 0,
          },
          {
            id: 'ko-2',
            exerciseEntryId: 'ex-2',
            exerciseName: 'Remada',
            conditionType: 'SET_REP_BREAKTHROUGH',
            title: 'Remada 12 reps',
            taunt: 'Puxe!',
            targetWeightKg: 60,
            targetReps: 12,
            damagePct: 9,
            bonusXp: 0,
          },
          {
            id: 'ko-3',
            exerciseEntryId: 'ex-3',
            exerciseName: 'Desenvolvimento',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Desenvolvimento 24 kg',
            taunt: 'Sustente!',
            targetWeightKg: 24,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      },
    });

    const koRes = await request(app)
      .post(`/api/strength/sessions/${session.id}/finish`)
      .send({ durationMinutes: 45, rpe: 8 })
      .expect(200);

    expect(koRes.body.data.battleResult.bossDefeated).toBe(true);
    expect(koRes.body.data.battleResult.bossHpAfter).toBe(0);
    expect(koRes.body.data.battleResult.appliedHealPct).toBe(0);
    expect(koRes.body.data.bossDefeatedEvent).toBeDefined();
    expect(koRes.body.data.bossDefeatedEvent.bossName).toBe('Colosso de Ferro');

    const bossDoc = await BossGateProgressModel.findOne({ userId: currentAuthUserId! }).lean();
    expect(bossDoc?.activeBoss).toBeNull();
    expect(bossDoc?.defeatedBosses).toHaveLength(1);
    expect(bossDoc?.defeatedBosses[0].id).toBe(bossId);
  });

  it('modo xp_shadow credita bonusXp auditável no RankingDetails sem regenerar HP', async () => {
    const session = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(Date.now() - 2400000),
      exercises: [
        {
          id: 'ex-xp',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino Reto',
          order: 0,
          sets: [{ id: 'xp1', setNumber: 1, status: 'completed', type: 'working', load: 80, reps: 10, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'xp_shadow',
        bossGateId: null,
        bossName: 'Sombra de Treino',
        bossSubtitle: 'Desafios táticos de XP bônus',
        bossSportSlug: 'strength',
        initialHpPct: 0,
        maxSessionDamageCapPct: 0,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 0,
        maxSessionHealCapPct: 0,
        readinessShieldActive: false,
        maxSessionBonusXp: 40,
        shadowReferenceVolumeKg: 700,
        shadowSourceLabel: 'Histórico anterior',
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          {
            id: 'xp-st-1',
            exerciseEntryId: 'ex-xp',
            exerciseName: 'Supino Reto',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Supino 80 kg × 10',
            taunt: 'Supere a sombra!',
            targetWeightKg: 80,
            targetReps: 10,
            damagePct: 0,
            bonusXp: 15,
          },
        ],
      },
    });

    const res = await request(app)
      .post(`/api/strength/sessions/${session.id}/finish`)
      .send({ durationMinutes: 40, rpe: 8 })
      .expect(200);

    expect(res.body.data.battleResult.appliedBonusXp).toBe(15);
    expect(res.body.data.battleResult.appliedHealPct).toBe(0);

    const details = await rankingService.getRankingDetails(currentAuthUserId!, { bypassCache: true });
    expect(details.recentPointsTimeline.some((ev) => ev.id === `shadow-strike-${session.id}`)).toBe(true);
  });

  it('modo Flanco respeita trava de 1% HP e teto de 100% HP na regeneração', async () => {
    const bossId = 'boss-flank-98';
    await BossGateProgressModel.create({
      userId: currentAuthUserId!,
      ladderVersion: BASE_RANKING_MAX_LEVEL,
      highestUnlockedLevel: 1,
      activeBoss: makeActiveBossDoc({
        id: bossId,
        drawnSports: ['running'],
        hpRemainingPercent: 98,
      }),
    });

    // 98% HP, 0/3 acertos no Flanco -> +3% seria 101%, clamp em 100% (+2% efetivo)
    const capSession = await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: [
        {
          id: 'ex-f1',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino',
          order: 0,
          sets: [{ id: 'f1', setNumber: 1, status: 'completed', type: 'working', load: 50, reps: 8, loadUnit: 'kg' }],
        },
      ],
      battleSnapshot: {
        mode: 'flank',
        bossGateId: bossId,
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Sentinela',
        bossSportSlug: 'running',
        initialHpPct: 98,
        maxSessionDamageCapPct: 15,
        minFloorHpPct: 1,
        healPerMissedStrikePct: 1,
        maxSessionHealCapPct: 3,
        readinessShieldActive: false,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 0,
        shadowSourceLabel: null,
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: [
          { id: 'fl-1', exerciseEntryId: 'ex-f1', exerciseName: 'Supino', conditionType: 'SET_LOAD_AND_REPS', title: 'S1', taunt: 'T1', targetWeightKg: 80, targetReps: 10, damagePct: 5, bonusXp: 0 },
          { id: 'fl-2', exerciseEntryId: 'ex-f1', exerciseName: 'Supino', conditionType: 'SET_LOAD_AND_REPS', title: 'S2', taunt: 'T2', targetWeightKg: 82.5, targetReps: 10, damagePct: 5, bonusXp: 0 },
          { id: 'fl-3', exerciseEntryId: 'ex-f1', exerciseName: 'Supino', conditionType: 'SET_LOAD_AND_REPS', title: 'S3', taunt: 'T3', targetWeightKg: 85, targetReps: 10, damagePct: 5, bonusXp: 0 },
        ],
      },
    });

    const capRes = await request(app)
      .post(`/api/strength/sessions/${capSession.id}/finish`)
      .send({ durationMinutes: 30, rpe: 7 })
      .expect(200);

    expect(capRes.body.data.battleResult.appliedHealPct).toBe(2);
    expect(capRes.body.data.battleResult.bossHpAfter).toBe(100);
    expect(capRes.body.data.battleResult.bossDefeated).toBe(false);
  });
});
