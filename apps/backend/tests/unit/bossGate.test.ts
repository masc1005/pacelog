import { describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  ActiveBossGateSchema,
  DefeatedBossSummarySchema,
  RANKING_TIERS,
  SINGLE_SESSION_OVERLOAD_CAP,
  getRankingTierByLevel,
  resolveBossDifficultyProfile,
  type BossConditionDTO,
} from '@pacelog/shared';
import { BossGateProgressModel } from '../../src/modules/ranking/boss-gate.model.js';
import {
  BossAISpawnUnavailableError,
  buildModerateInjuryTacticalNote,
  buildSportConditionOptions,
  drawActiveSportsForBoss,
  generateBossGateChallenge,
  type ActiveSportCandidate,
  type BossCalibrationSessionItem,
  type BossInjuryContextItem,
} from '../../src/modules/ranking/boss-gate.generator.js';
import {
  BossGateService,
  buildRecentBossSportsCooldownHistory,
  evaluateBossConditionsAgainstSessions,
  normalizeDefeatedSummary,
  resolveRerollEligibility,
  toActiveBossDTO,
} from '../../src/modules/ranking/boss-gate.service.js';
import { InjuryModel } from '../../src/modules/injuries/injury.model.js';

const NOW = new Date('2026-12-08T18:00:00.000Z');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('Boss Gate Guardians v2 — 2 Chaves, 100% IA, Retry Corretivo e Dano no HP', () => {
  it('sorteia estritamente entre atividades ativas (incluindo customizadas) e aplica anti-repetição', () => {
    const userSports: ActiveSportCandidate[] = [
      { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
      { sportKey: 'crossfit_custom', displayName: 'CrossFit', isActive: true },
      { sportKey: 'running', displayName: 'Corrida', isActive: false },
      { sportKey: 'swimming', displayName: 'Natação', isActive: false },
    ];

    const counts: Record<string, number> = {};
    for (let i = 0; i < 40; i++) {
      const r = i / 40;
      const { drawn } = drawActiveSportsForBoss({
        userSports,
        lastDrawnSports: ['strength'],
        count: 1,
        rng: () => r,
      });
      expect(drawn).toHaveLength(1);
      expect(['strength', 'boxing', 'crossfit_custom']).toContain(drawn[0].sportKey);
      expect(['running', 'swimming']).not.toContain(drawn[0].sportKey);
      counts[drawn[0].sportKey] = (counts[drawn[0].sportKey] ?? 0) + 1;
    }

    expect(counts.boxing ?? 0).toBeGreaterThan(counts.strength ?? 0);
    expect(counts.crossfit_custom ?? 0).toBeGreaterThan(counts.strength ?? 0);
    expect(counts.strength ?? 0).toBe(0);
  });

  it('aplica cooldown de 2 bosses: não repete a modalidade do último nem do penúltimo boss quando há 3+ modalidades ativas', () => {
    const userSports: ActiveSportCandidate[] = [
      { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { sportKey: 'futevolei', displayName: 'Futevôlei', isActive: true },
      { sportKey: 'running', displayName: 'Corrida', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
    ];

    // Penúltimo boss = musculação, último boss = futevôlei -> próximo só pode ser corrida ou boxe
    const recentHistory = buildRecentBossSportsCooldownHistory({
      defeatedBosses: [
        { drawnSports: ['futevolei'] },
        { drawnSports: ['strength'] },
        { drawnSports: ['boxing'] },
      ],
    });
    expect(recentHistory).toEqual([['futevolei'], ['strength']]);

    for (let i = 0; i < 40; i++) {
      const { drawn } = drawActiveSportsForBoss({
        userSports,
        recentBossSportsHistory: recentHistory,
        count: 1,
        rng: () => i / 40,
      });
      expect(drawn).toHaveLength(1);
      expect(['running', 'boxing']).toContain(drawn[0].sportKey);
      expect(['strength', 'futevolei']).not.toContain(drawn[0].sportKey);
    }

    // Fallback elegante quando o usuário possui apenas 2 modalidades ativas: alterna evitando o último boss
    const twoSports: ActiveSportCandidate[] = [
      { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { sportKey: 'futevolei', displayName: 'Futevôlei', isActive: true },
    ];
    for (let i = 0; i < 10; i++) {
      const { drawn } = drawActiveSportsForBoss({
        userSports: twoSports,
        recentBossSportsHistory: [['futevolei'], ['strength']],
        count: 1,
        rng: () => i / 10,
      });
      expect(drawn[0].sportKey).toBe('strength');
    }

    // Reroll inclui o boss atual + último derrotado no histórico de cooldown
    const rerollHistory = buildRecentBossSportsCooldownHistory({
      defeatedBosses: [{ drawnSports: ['futevolei'] }, { drawnSports: ['boxing'] }],
      extraMostRecentSports: ['strength'],
    });
    expect(rerollHistory).toEqual([['strength'], ['futevolei']]);
  });

  it('filtra modalidades conflitantes com lesão grave (>= 7/10) e gera nota tática para lesão moderada (3–6/10)', () => {
    const userSports: ActiveSportCandidate[] = [
      { sportKey: 'running', displayName: 'Corrida', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
    ];
    const severeKneeInjury: BossInjuryContextItem[] = [
      { region: 'joelho', side: 'right', severity: 8, status: 'active' },
    ];

    for (let i = 0; i < 10; i++) {
      const { drawn, hadSevereFallback } = drawActiveSportsForBoss({
        userSports,
        injuries: severeKneeInjury,
        count: 1,
        rng: () => i / 10,
      });
      expect(hadSevereFallback).toBe(false);
      expect(drawn[0].sportKey).toBe('boxing');
    }

    const moderateShoulder: BossInjuryContextItem[] = [
      { region: 'ombro', side: 'right', severity: 4, status: 'active' },
    ];
    const note = buildModerateInjuryTacticalNote(moderateShoulder, ['Boxe']);
    expect(note).toBeTruthy();
    expect(note).toContain('ombro');
    expect(note).toContain('4/10');
  });

  it('não utiliza fallback determinístico: lança BossAISpawnUnavailableError (PENDING_SPAWN) quando a IA está indisponível', async () => {
    const lockedTier = RANKING_TIERS[0]; // NV 1
    const targetTier = RANKING_TIERS[1]; // NV 2

    await expect(
      generateBossGateChallenge({
        lockedTier,
        targetTier,
        userSports: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
        sessions: [],
        aiClientOverride: null,
        allowAI: false,
      })
    ).rejects.toThrow(BossAISpawnUnavailableError);
  });

  it('executa 1 retry corretivo automático na IA quando a 1ª resposta falha validação e aplica clamp numérico no guardrail', async () => {
    const lockedTier = RANKING_TIERS[5]; // NV 6 • Aspirante do Santuário (saint_seiya)
    const targetTier = RANKING_TIERS[6]; // NV 7

    const generateContent = vi
      .fn()
      // Tentativa 1: retorna esporte não sorteado ('swimming') -> deve disparar retry corretivo
      .mockResolvedValueOnce({
        text: JSON.stringify({
          sourceTierLevel: lockedTier.level,
          sourceUniverse: lockedTier.universe,
          bossName: 'Boss Inválido',
          bossTitle: 'Provação Inválida',
          drawnSports: ['boxing'],
          lore: 'Lore de teste inválida.',
          tacticalTip: 'Dica tática de teste.',
          conditions: [
            {
              id: 'cond_rogue',
              type: 'SWIMMING_DISTANCE_M',
              sportSlug: 'swimming',
              label: 'Nadar 3000m',
              targetValue: 3000,
              unit: 'm',
              mode: 'single_session',
            },
          ],
        }),
      })
      // Tentativa 2 (retry corretivo): esporte correto + target absurdo (99999) que deve sofrer clamp
      .mockResolvedValueOnce({
        text: JSON.stringify({
          sourceTierLevel: lockedTier.level,
          sourceUniverse: lockedTier.universe,
          bossName: 'Mestre Marin — Prova da Urna de Bronze',
          bossTitle: 'Provação de Aspirante do Santuário • Rumo a Nv. 7',
          difficultyBadge: 'DIFÍCIL • ERA 2',
          drawnSports: ['boxing'],
          lore: 'O Santuário exige ritmo sob pressão real antes de liberar a próxima casa.',
          tacticalTip: 'Sustente o ritmo nos rounds finais mantendo a guarda alta.',
          conditions: [
            {
              id: 'cond_boxing_rounds',
              type: 'BOXING_ROUNDS_SINGLE_SESSION',
              sportSlug: 'boxing',
              label: 'Fechar 99999 rounds impossíveis',
              targetValue: 99999,
              minRpe: 7.5,
              unit: 'rounds',
              mode: 'single_session',
            },
          ],
        }),
      });

    const fakeAiClient = {
      models: { generateContent },
    } as unknown as GoogleGenAI;

    const generated = await generateBossGateChallenge({
      lockedTier,
      targetTier,
      userSports: [{ sportKey: 'boxing', displayName: 'Boxe', isActive: true }],
      sessions: [
        {
          id: 'bx1',
          sportKey: 'boxing',
          startedAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
          durationSeconds: 3000,
          rpe: 8,
          metrics: { roundsCount: 10 },
        },
      ],
      rankingContext: {
        athleteClassName: 'Combate Híbrido',
        pillarsSummary: { consistencyPoints: 400, volumePoints: 1000, progressionPoints: 150 },
        sportSubRanks: [
          { sportSlug: 'boxing', sportName: 'Boxe', level: 4, title: 'Lutador', sessionsCount: 12 },
        ],
      },
      aiClientOverride: fakeAiClient,
      allowAI: true,
      rng: () => 0.1,
    });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generated.sourceTierLevel).toBe(lockedTier.level);
    expect(generated.sourceUniverse).toBe(lockedTier.universe);
    expect(generated.bossName).toBe('Mestre Marin — Prova da Urna de Bronze');
    expect(generated.conditions.every((c) => c.sportSlug === 'boxing')).toBe(true);
    expect(generated.conditions[0].targetValue).toBeLessThanOrEqual(
      generated.conditions[0].maxAllowedTarget
    );
    expect(generated.conditions[0].targetValue).toBeGreaterThanOrEqual(
      generated.conditions[0].minAllowedTarget
    );
  });

  it('escala dificuldade da Era 1 até a Era 5 (50 níveis) e Guardiões Cósmicos na Ascensão Infinita (Nv. 51+), respeitando trava fisiológica de +20% em sessão única', () => {
    const era1 = resolveBossDifficultyProfile(4, 50);
    const era3 = resolveBossDifficultyProfile(24, 50);
    const era5 = resolveBossDifficultyProfile(49, 50);
    const cosmicAscension1 = resolveBossDifficultyProfile(50, 50);
    const cosmicAscension7 = resolveBossDifficultyProfile(56, 50);

    expect(era1.era).toBe(1);
    expect(era3.era).toBe(3);
    expect(era5.era).toBe(5);
    expect(era5.isEraMilestone).toBe(true);
    expect(cosmicAscension1.badge).toBe('GUARDIÃO CÓSMICO • ASCENSÃO ★1');
    expect(cosmicAscension7.badge).toBe('GUARDIÃO CÓSMICO • ASCENSÃO ★7');
    expect(getRankingTierByLevel(51).title).toBe('Instinto Superior ★1');
    expect(era5.overloadMaxMultiplier).toBeGreaterThan(era1.overloadMaxMultiplier);
    expect(era5.minRpeGate).toBeGreaterThanOrEqual(era1.minRpeGate);

    const strengthSessions: BossCalibrationSessionItem[] = [
      {
        id: 's1',
        sportKey: 'strength',
        startedAt: new Date(NOW.getTime() - 3 * MS_PER_DAY),
        durationSeconds: 3600,
        rpe: 8,
        metrics: { totalVolumeKg: 5000, completedSets: 18 },
      },
    ];
    const era5Options = buildSportConditionOptions({
      sport: { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      sessions: strengthSessions,
      profile: era5,
    });
    const singleSessionOpt = era5Options.find((o) => o.mode === 'single_session');
    expect(singleSessionOpt).toBeDefined();
    expect(singleSessionOpt!.maxAllowedTarget).toBeLessThanOrEqual(
      Math.ceil(singleSessionOpt!.baselineValue * SINGLE_SESSION_OVERLOAD_CAP) + 1
    );
  });

  it('causa dano progressivo no HP, zera HP pós-spawn e aplica regras de Reroll (inactive_sport, injury_conflict, cooldown)', () => {
    const spawnedAt = new Date(NOW.getTime() - 2 * MS_PER_DAY);

    const conditions: BossConditionDTO[] = [
      {
        id: 'c1',
        type: 'BOXING_ROUNDS_ACCUMULATED',
        sportSlug: 'boxing',
        sportName: 'Boxe',
        label: 'Acumular >= 20 rounds de Boxe em até 7 dias (RPE >= 7.5)',
        targetValue: 20,
        minAllowedTarget: 16,
        maxAllowedTarget: 24,
        currentValue: 0,
        minRpe: 7.5,
        unit: 'rounds',
        mode: 'accumulated',
        progressPercent: 0,
        completed: false,
      },
    ];

    const ignoredPreSpawnEval = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'old-session',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() - MS_PER_DAY),
          durationSeconds: 3600,
          rpe: 9,
          metrics: { roundsCount: 25 },
        },
      ],
    });
    expect(ignoredPreSpawnEval.hpRemainingPercent).toBe(100);
    expect(ignoredPreSpawnEval.isDefeated).toBe(false);

    // Sessão pós-spawn com RPE abaixo do mínimo causa hit parcial proporcional (sem derrotar o Boss)
    const lowRpePartialHitEval = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'low-rpe',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() + 60_000),
          durationSeconds: 3600,
          rpe: 6,
          metrics: { roundsCount: 15 },
        },
      ],
    });
    expect(lowRpePartialHitEval.hpRemainingPercent).toBe(40);
    expect(lowRpePartialHitEval.isDefeated).toBe(false);
    expect(lowRpePartialHitEval.conditions[0].partialHitNote).toContain('RPE 6/7.5');

    // Sessão única de musculação que bate volume (6806/5200 kg) mas com RPE 6 < 7: hit parcial de 86% (HP 14%)
    const strengthCond: BossConditionDTO[] = [
      {
        id: 'c_str_vol',
        type: 'STRENGTH_SESSION_VOLUME_KG',
        sportSlug: 'strength',
        sportName: 'Musculação / Força',
        label: 'Acumular volume total de 5200 kg em uma única sessão de Musculação / Força',
        targetValue: 5200,
        minAllowedTarget: 4800,
        maxAllowedTarget: 5600,
        currentValue: 0,
        minRpe: 7,
        unit: 'kg',
        mode: 'single_session',
        progressPercent: 0,
        completed: false,
      },
    ];
    const strengthPartialEval = evaluateBossConditionsAgainstSessions({
      conditions: strengthCond,
      windowDays: null,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'str-rpe6',
          sportKey: 'strength',
          startedAt: new Date(spawnedAt.getTime() + 120_000),
          durationSeconds: 3480,
          rpe: 6,
          metrics: { totalVolumeKg: 6806 },
        },
      ],
    });
    expect(strengthPartialEval.isDefeated).toBe(false);
    expect(strengthPartialEval.hpRemainingPercent).toBe(14);
    expect(strengthPartialEval.conditions[0].currentValue).toBe(6806);
    expect(strengthPartialEval.conditions[0].progressPercent).toBe(86);
    expect(strengthPartialEval.conditions[0].partialHitNote).toContain('RPE 6/7');

    // Cumprindo o RPE >= 7, derrota o Boss normalmente
    const strengthKillEval = evaluateBossConditionsAgainstSessions({
      conditions: strengthCond,
      windowDays: null,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'str-rpe7',
          sportKey: 'strength',
          startedAt: new Date(spawnedAt.getTime() + 120_000),
          durationSeconds: 3480,
          rpe: 7,
          metrics: { totalVolumeKg: 6806 },
        },
      ],
    });
    expect(strengthKillEval.isDefeated).toBe(true);
    expect(strengthKillEval.hpRemainingPercent).toBe(0);
    expect(strengthKillEval.conditions[0].partialHitNote).toBeNull();

    const partialEval = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'bx-hit-1',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() + 2 * 60_000),
          durationSeconds: 3000,
          rpe: 8,
          metrics: { roundsCount: 10 },
        },
      ],
    });
    expect(partialEval.hpRemainingPercent).toBe(50);
    expect(partialEval.isDefeated).toBe(false);

    const knockoutEval = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'bx-hit-1',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() + 2 * 60_000),
          durationSeconds: 3000,
          rpe: 8,
          metrics: { roundsCount: 10 },
        },
        {
          id: 'bx-hit-2',
          sportKey: 'boxing',
          startedAt: new Date(NOW.getTime() - 60_000),
          durationSeconds: 3200,
          rpe: 8.5,
          metrics: { roundsCount: 12 },
        },
      ],
    });
    expect(knockoutEval.hpRemainingPercent).toBe(0);
    expect(knockoutEval.isDefeated).toBe(true);
    expect(knockoutEval.decisiveSessionIds).toEqual(['bx-hit-1', 'bx-hit-2']);

    // Reroll em cooldown após 2 dias sem lesão e com esporte ativo
    const cooldownRes = resolveRerollEligibility({
      drawnSports: ['running'],
      activeSportKeys: ['running', 'boxing'],
      injuries: [],
      lastRerolledAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
      now: NOW,
    });
    expect(cooldownRes.canReroll).toBe(false);
    expect(cooldownRes.rerollReason).toBe('cooldown');

    // Reroll gratuito imediato quando o usuário desativa o esporte sorteado ('inactive_sport')
    const inactiveSportRes = resolveRerollEligibility({
      drawnSports: ['running'],
      activeSportKeys: ['boxing', 'strength'],
      injuries: [],
      lastRerolledAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
      now: NOW,
    });
    expect(inactiveSportRes.canReroll).toBe(true);
    expect(inactiveSportRes.rerollReason).toBe('inactive_sport');

    // Reroll gratuito imediato quando há lesão conflitante ('injury_conflict')
    const injuryFreeRes = resolveRerollEligibility({
      drawnSports: ['running'],
      activeSportKeys: ['running', 'boxing'],
      injuries: [{ region: 'joelho', severity: 6, status: 'active' }],
      lastRerolledAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
      now: NOW,
    });
    expect(injuryFreeRes.canReroll).toBe(true);
    expect(injuryFreeRes.rerollReason).toBe('injury_conflict');
  });

  it('serializa subdocumentos Mongoose reais de defeatedBosses e activeBoss sem perder campos no spread (regressão Nv. 10 -> 11)', () => {
    const doc = new BossGateProgressModel({
      userId: '6af139df2816e827d3368f86',
      highestUnlockedLevel: 11,
      defeatedBosses: [
        {
          id: 'boss-lvl10-11',
          sourceTierLevel: 10,
          sourceTierTitle: 'Caçador Mizunoto',
          sourceUniverse: 'demon_slayer',
          lockedLevel: 10,
          targetLevel: 11,
          targetTierTitle: 'Aspirante do Santuário',
          universe: 'saint_seiya',
          bossName: 'Guardião da Seleção Final',
          bossTitle: 'Sentinela da Era 1',
          difficultyTier: 'dificil',
          difficultyBadge: 'Guardião de Era',
          isEraMilestone: true,
          drawnSports: ['running'],
          drawnSportNames: ['Corrida'],
          defeatedAt: NOW.toISOString(),
          decisiveSessionIds: ['sess-1'],
          unlockedBankedXp: 120,
        },
      ],
      activeBoss: {
        id: 'boss-lvl11-12',
        sourceTierLevel: 11,
        sourceTierTitle: 'Aspirante do Santuário',
        sourceUniverse: 'saint_seiya',
        lockedLevel: 11,
        targetLevel: 12,
        targetTierTitle: 'Guerreiro de Escudos',
        universe: 'vikings',
        accentColor: '#10B981',
        era: 2,
        difficultyTier: 'moderado',
        difficultyBadge: 'Duelo de Patamar',
        isEraMilestone: false,
        bossName: 'Cavaleiro Negro do Pátio',
        bossTitle: 'Prova da Forja',
        drawnSports: ['running'],
        drawnSportNames: ['Corrida'],
        lore: 'Prova de consistência na transição para a Era 2.',
        tacticalTip: 'Mantenha cadência firme e ritmo progressivo.',
        hpRemainingPercent: 100,
        gateMinPoints: 2780,
        windowDays: 7,
        spawnedAt: new Date(NOW.getTime() - MS_PER_DAY),
        expiresAt: null,
        conditions: [
          {
            id: 'cond-run-1',
            type: 'RUNNING_DISTANCE_KM',
            sportSlug: 'running',
            sportName: 'Corrida',
            label: 'Correr 5 km em uma sessão',
            targetValue: 5,
            currentValue: 0,
            progressPercent: 0,
            completed: false,
            unit: 'km',
            mode: 'single_session',
            minAllowedTarget: 3,
            maxAllowedTarget: 15,
          },
        ],
      },
    });

    const normalizedDefeated = doc.defeatedBosses.map(normalizeDefeatedSummary);
    expect(() => DefeatedBossSummarySchema.parse(normalizedDefeated[0])).not.toThrow();
    expect(normalizedDefeated[0]).toMatchObject({
      id: 'boss-lvl10-11',
      lockedLevel: 10,
      targetLevel: 11,
      bossName: 'Guardião da Seleção Final',
      unlockedBankedXp: 120,
    });

    const evaluated = evaluateBossConditionsAgainstSessions({
      conditions: doc.activeBoss!.conditions,
      windowDays: doc.activeBoss!.windowDays,
      spawnedAt: doc.activeBoss!.spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'sess-run-2',
          sportKey: 'running',
          startedAt: new Date(NOW.getTime() - 60_000),
          durationSeconds: 1800,
          rpe: 7,
          metrics: { distanceMeters: 5200 },
        },
      ],
    });
    expect(evaluated.isDefeated).toBe(true);
    expect(evaluated.conditions[0].id).toBe('cond-run-1');

    const activeDto = toActiveBossDTO({
      stored: doc.activeBoss!,
      bankedXp: 0,
      activeSportKeys: ['running'],
      injuries: [],
      lastRerolledAt: null,
    });
    expect(() => ActiveBossGateSchema.parse(activeDto)).not.toThrow();
  });

  it('limita currentValue abaixo de targetValue quando hits parciais acumulados excedem a meta sem completar o critério', () => {
    const spawnedAt = new Date(NOW.getTime() - 3 * MS_PER_DAY);
    const conditions: BossConditionDTO[] = [
      {
        id: 'c_accum_partial',
        type: 'BOXING_ROUNDS_ACCUMULATED',
        sportSlug: 'boxing',
        sportName: 'Boxe',
        label: 'Acumular 20 rounds de Boxe (RPE >= 8)',
        targetValue: 20,
        minAllowedTarget: 16,
        maxAllowedTarget: 24,
        currentValue: 0,
        minRpe: 8,
        unit: 'rounds',
        mode: 'accumulated',
        progressPercent: 0,
        completed: false,
      },
    ];

    // 10 rounds válidos + 20 rounds com RPE 6/8 (parcial = 15) => soma efetiva 25 >= 20, mas fullSum = 10 < 20
    const evaluated = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'bx-full',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() + 60_000),
          durationSeconds: 2400,
          rpe: 8,
          metrics: { roundsCount: 10 },
        },
        {
          id: 'bx-partial-1',
          sportKey: 'boxing',
          startedAt: new Date(spawnedAt.getTime() + 120_000),
          durationSeconds: 3600,
          rpe: 6,
          metrics: { roundsCount: 20 },
        },
      ],
    });

    expect(evaluated.isDefeated).toBe(false);
    expect(evaluated.conditions[0].completed).toBe(false);
    expect(evaluated.conditions[0].progressPercent).toBeLessThanOrEqual(95);
    expect(evaluated.conditions[0].currentValue).toBeLessThan(20);
    expect(evaluated.conditions[0].partialHitNote).toContain('Hit parcial');
  });

  it('retorna currentValue inteiro estritamente menor que targetValue em sessions_count com hit parcial acima da meta', () => {
    const spawnedAt = new Date(NOW.getTime() - 4 * MS_PER_DAY);
    const conditions: BossConditionDTO[] = [
      {
        id: 'c_sessions_count_partial',
        type: 'SPORT_SESSIONS_IN_WINDOW',
        sportSlug: 'running',
        sportName: 'Corrida',
        label: 'Completar 3 sessões de Corrida com RPE >= 8',
        targetValue: 3,
        minAllowedTarget: 2,
        maxAllowedTarget: 5,
        currentValue: 0,
        minRpe: 8,
        unit: 'sessões',
        mode: 'sessions_count',
        progressPercent: 0,
        completed: false,
      },
    ];

    // 2 sessões válidas + 2 sessões parciais (RPE 6/8 = 0.75 cada => effectiveSum = 3.5 >= 3)
    const evaluated = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'run-full-1',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 60_000),
          durationSeconds: 2400,
          rpe: 8,
          metrics: { distanceKm: 5 },
        },
        {
          id: 'run-full-2',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 120_000),
          durationSeconds: 2400,
          rpe: 8.5,
          metrics: { distanceKm: 5 },
        },
        {
          id: 'run-partial-1',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 180_000),
          durationSeconds: 2400,
          rpe: 6,
          metrics: { distanceKm: 5 },
        },
        {
          id: 'run-partial-2',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 240_000),
          durationSeconds: 2400,
          rpe: 6,
          metrics: { distanceKm: 5 },
        },
      ],
    });

    expect(evaluated.isDefeated).toBe(false);
    expect(evaluated.conditions[0].completed).toBe(false);
    expect(evaluated.conditions[0].progressPercent).toBeLessThanOrEqual(95);
    expect(Number.isInteger(evaluated.conditions[0].currentValue)).toBe(true);
    expect(evaluated.conditions[0].currentValue).toBeLessThan(3);
    expect(evaluated.conditions[0].currentValue).toBe(2);
  });

  it('retorna currentValue inteiro (contagem de sessões completas) em sessions_count com 1 sessão completa + 1 hit parcial abaixo da meta', () => {
    const spawnedAt = new Date(NOW.getTime() - 4 * MS_PER_DAY);
    const conditions: BossConditionDTO[] = [
      {
        id: 'c_sessions_count_below_target',
        type: 'SPORT_SESSIONS_IN_WINDOW',
        sportSlug: 'running',
        sportName: 'Corrida',
        label: 'Completar 3 sessões de Corrida com RPE >= 8',
        targetValue: 3,
        minAllowedTarget: 2,
        maxAllowedTarget: 5,
        currentValue: 0,
        minRpe: 8,
        unit: 'sessões',
        mode: 'sessions_count',
        progressPercent: 0,
        completed: false,
      },
    ];

    // 1 sessão válida + 1 sessão parcial (RPE 6/8 = 0.75 => effectiveSum = 1.75 < 3)
    const evaluated = evaluateBossConditionsAgainstSessions({
      conditions,
      windowDays: 7,
      spawnedAt,
      referenceDate: NOW,
      sessions: [
        {
          id: 'run-full-1',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 60_000),
          durationSeconds: 2400,
          rpe: 8,
          metrics: { distanceKm: 5 },
        },
        {
          id: 'run-partial-1',
          sportKey: 'running',
          startedAt: new Date(spawnedAt.getTime() + 120_000),
          durationSeconds: 2400,
          rpe: 6,
          metrics: { distanceKm: 5 },
        },
      ],
    });

    expect(evaluated.isDefeated).toBe(false);
    expect(evaluated.conditions[0].completed).toBe(false);
    expect(Number.isInteger(evaluated.conditions[0].currentValue)).toBe(true);
    expect(evaluated.conditions[0].currentValue).toBe(1);
    expect(evaluated.conditions[0].progressPercent).toBe(58);
    expect(evaluated.conditions[0].partialHitNote).toContain('Hit parcial (58%)');
  });

  it('não chama doc.save() em reconcileForUser quando o progresso do Boss ativo não sofreu alteração', async () => {
    const service = new BossGateService();
    const userId = '507f1f77bcf86cd799439011';
    const spawnedAt = new Date(NOW.getTime() - MS_PER_DAY);

    const doc = new BossGateProgressModel({
      userId,
      ladderVersion: 50,
      highestUnlockedLevel: 11,
      defeatedBosses: [],
      activeBoss: {
        id: 'boss-no-write',
        sourceTierLevel: 11,
        sourceTierTitle: 'Aspirante do Santuário',
        sourceUniverse: 'saint_seiya',
        lockedLevel: 11,
        targetLevel: 12,
        targetTierTitle: 'Guerreiro de Escudos',
        universe: 'vikings',
        accentColor: '#10B981',
        era: 2,
        difficultyTier: 'moderado',
        difficultyBadge: 'Duelo de Patamar',
        isEraMilestone: false,
        bossName: 'Guardião Imutável',
        bossTitle: 'Prova Estável',
        drawnSports: ['running'],
        drawnSportNames: ['Corrida'],
        lore: 'Lore de estabilidade.',
        tacticalTip: 'Mantenha o ritmo.',
        hpRemainingPercent: 100,
        gateMinPoints: 2780,
        windowDays: 7,
        spawnedAt,
        expiresAt: null,
        conditions: [
          {
            id: 'cond-run-stable',
            type: 'RUNNING_DISTANCE_KM',
            sportSlug: 'running',
            sportName: 'Corrida',
            label: 'Correr 5 km em uma sessão',
            targetValue: 5,
            currentValue: 0,
            progressPercent: 0,
            completed: false,
            unit: 'km',
            mode: 'single_session',
            minAllowedTarget: 3,
            maxAllowedTarget: 15,
            partialHitNote: null,
          },
        ],
      },
    });

    const saveSpy = vi.spyOn(doc, 'save').mockResolvedValue(doc);
    const findOneSpy = vi.spyOn(BossGateProgressModel, 'findOne').mockResolvedValue(doc as any);
    const injuryFindSpy = vi.spyOn(InjuryModel, 'find').mockReturnValue({
      select: () => ({
        lean: () => Promise.resolve([]),
      }),
    } as any);

    try {
      const result = await service.reconcileForUser({
        userId,
        totalOverallPoints: 2400,
        earnedTier: getRankingTierByLevel(11),
        earnedNextTier: getRankingTierByLevel(12),
        earnedPointsToNextTier: 380,
        earnedProgressPercent: 60,
        userSports: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
        sessions: [],
      });

      expect(result.bossStatus).toBe('ACTIVE');
      expect(result.activeBoss?.hpRemainingPercent).toBe(100);
      expect(saveSpy).not.toHaveBeenCalled();
    } finally {
      saveSpy.mockRestore();
      findOneSpy.mockRestore();
      injuryFindSpy.mockRestore();
    }
  });

  it('serializa reconcileForUser e rerollActiveBoss concorrentes para o mesmo userId', async () => {
    const service = new BossGateService();
    const userId = '507f1f77bcf86cd799439022';
    const order: string[] = [];

    let releaseReconcile!: () => void;
    const reconcileGate = new Promise<void>((resolve) => {
      releaseReconcile = resolve;
    });

    const reconcileExecSpy = vi
      .spyOn(service as any, 'executeReconcileForUser')
      .mockImplementation(async () => {
        order.push('reconcile:start');
        await reconcileGate;
        order.push('reconcile:end');
        return {
          effectiveTier: getRankingTierByLevel(1),
          effectiveNextTier: getRankingTierByLevel(2),
          effectivePointsToNextTier: 100,
          effectiveProgressPercent: 50,
          isPromotionLocked: false,
          bossStatus: 'ACTIVE',
          gateStatus: 'IN_PROGRESS',
          bankedXp: 0,
          activeBoss: null,
          currentLevelDefeatedBoss: null,
          pendingSpawnReason: null,
          defeatedBosses: [],
          recentDefeatedBoss: null,
          bossDefeatedEvent: null,
        };
      });

    const rerollExecSpy = vi
      .spyOn(service as any, 'executeRerollActiveBoss')
      .mockImplementation(async () => {
        order.push('reroll:start');
        order.push('reroll:end');
      });

    try {
      const pReconcile = service.reconcileForUser({
        userId,
        totalOverallPoints: 100,
        earnedTier: getRankingTierByLevel(1),
        earnedNextTier: getRankingTierByLevel(2),
        earnedPointsToNextTier: 100,
        earnedProgressPercent: 50,
        userSports: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
        sessions: [],
      });

      const pReroll = service.rerollActiveBoss({
        userId,
        userSports: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
        sessions: [],
      });

      // Aguarda microtasks para confirmar que reroll ainda não iniciou enquanto reconcile segura o lock
      await Promise.resolve();
      await Promise.resolve();
      expect(order).toEqual(['reconcile:start']);

      releaseReconcile();
      await Promise.all([pReconcile, pReroll]);

      expect(order).toEqual(['reconcile:start', 'reconcile:end', 'reroll:start', 'reroll:end']);
    } finally {
      reconcileExecSpy.mockRestore();
      rerollExecSpy.mockRestore();
    }
  });
});
