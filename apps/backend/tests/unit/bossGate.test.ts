import { describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  RANKING_TIERS,
  SINGLE_SESSION_OVERLOAD_CAP,
  resolveBossDifficultyProfile,
  type BossConditionDTO,
} from '@pacelog/shared';
import {
  buildModerateInjuryTacticalNote,
  buildSportConditionOptions,
  drawActiveSportsForBoss,
  generateBossGateChallenge,
  type ActiveSportCandidate,
  type BossCalibrationSessionItem,
  type BossInjuryContextItem,
} from '../../src/modules/ranking/boss-gate.generator.js';
import {
  evaluateBossConditionsAgainstSessions,
  resolveRerollEligibility,
} from '../../src/modules/ranking/boss-gate.service.js';

const NOW = new Date('2026-12-08T18:00:00.000Z');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('Boss Gate Guardians — Sorteio, Calibração, Guardrail e Dano no HP', () => {
  it('sorteia estritamente entre atividades ativas (incluindo customizadas) e aplica anti-repetição', () => {
    const userSports: ActiveSportCandidate[] = [
      { sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
      { sportKey: 'crossfit_custom', displayName: 'CrossFit', isActive: true },
      { sportKey: 'running', displayName: 'Corrida', isActive: false },
      { sportKey: 'swimming', displayName: 'Natação', isActive: false },
    ];

    // 40 execuções determinísticas varrendo [0, 1): nunca pode sortear esportes inativos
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

    // Peso reduzido (0.15x) em 'strength' faz 'boxing' e 'crossfit_custom' vencerem com folga
    expect(counts.boxing ?? 0).toBeGreaterThan(counts.strength ?? 0);
    expect(counts.crossfit_custom ?? 0).toBeGreaterThan(counts.strength ?? 0);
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

  it('calibra baseline segura quando a atividade ativa sorteada ainda tem 0 sessões', async () => {
    const lockedTier = RANKING_TIERS[0]; // NV 1
    const targetTier = RANKING_TIERS[1]; // NV 2
    const userSports: ActiveSportCandidate[] = [
      { sportKey: 'running', displayName: 'Corrida', isActive: true },
    ];

    const spec = await generateBossGateChallenge({
      lockedTier,
      targetTier,
      userSports,
      sessions: [],
      allowAI: false,
      rng: () => 0.2,
    });

    expect(spec.drawnSports).toEqual(['running']);
    expect(spec.conditions.length).toBeGreaterThanOrEqual(1);
    expect(spec.conditions[0].targetValue).toBeGreaterThan(0);
    expect(spec.conditions[0].targetValue).toBeLessThanOrEqual(10);
  });

  it('escala dificuldade da Era 1 até a Era 5 respeitando trava fisiológica de +20% em sessão única e guardrail pós-IA', async () => {
    const era1 = resolveBossDifficultyProfile(3, 25);
    const era3 = resolveBossDifficultyProfile(13, 25);
    const era5 = resolveBossDifficultyProfile(25, 25);

    expect(era1.era).toBe(1);
    expect(era3.era).toBe(3);
    expect(era5.era).toBe(5);
    expect(era5.isEraMilestone).toBe(true);
    expect(era5.overloadMaxMultiplier).toBeGreaterThan(era1.overloadMaxMultiplier);
    expect(era5.minRpeGate).toBeGreaterThanOrEqual(era1.minRpeGate);

    // Trava fisiológica de +20% para metas single_session mesmo na Era 5
    const baselineVol = 5000;
    const strengthSessions: BossCalibrationSessionItem[] = [
      {
        id: 's1',
        sportKey: 'strength',
        startedAt: new Date(NOW.getTime() - 3 * MS_PER_DAY),
        durationSeconds: 3600,
        rpe: 8,
        metrics: { totalVolumeKg: baselineVol, completedSets: 18 },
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

    // Guardrail pós-IA: clampa targetValue absurdo (99999) e rejeita esporte não sorteado ('swimming')
    const fakeAiClient = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            bossName: 'Kurogane, o Sentinela do Ritmo',
            bossTitle: 'Guardião do Patamar Nv. 7 • Chunin',
            difficultyBadge: 'DIFÍCIL • ERA 2',
            drawnSports: ['boxing'],
            lore: 'Sustente o ritmo sob pressão.',
            tacticalTip: 'Mantenha a guarda alta e controle a respiração.',
            conditions: [
              {
                id: 'cond_boxing_rounds',
                type: 'BOXING_ROUNDS_SINGLE_SESSION',
                sportSlug: 'boxing',
                label: 'Fazer 99999 rounds impossíveis',
                targetValue: 99999,
                minRpe: 7.5,
                unit: 'rounds',
                mode: 'single_session',
              },
              {
                id: 'cond_rogue_sport',
                type: 'SWIMMING_DISTANCE_M',
                sportSlug: 'swimming',
                label: 'Nadar 5000m',
                targetValue: 5000,
                unit: 'm',
                mode: 'single_session',
              },
            ],
          }),
        }),
      },
    } as unknown as GoogleGenAI;

    const guarded = await generateBossGateChallenge({
      lockedTier: RANKING_TIERS[5], // NV 6
      targetTier: RANKING_TIERS[6], // NV 7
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
      aiClientOverride: fakeAiClient,
      allowAI: true,
      rng: () => 0.1,
    });

    expect(guarded.bossName).toBe('Kurogane, o Sentinela do Ritmo');
    expect(guarded.conditions.every((c) => c.sportSlug === 'boxing')).toBe(true);
    expect(guarded.conditions[0].targetValue).toBeLessThanOrEqual(
      guarded.conditions[0].maxAllowedTarget ?? 15
    );
    expect(guarded.conditions[0].targetValue).toBeGreaterThanOrEqual(
      guarded.conditions[0].minAllowedTarget ?? 10
    );
  });

  it('causa dano progressivo no HP, zera HP ao bater condições pós-spawn e aplica regras de Reroll', () => {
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

    // Sessão antes do spawn ou com RPE abaixo de 7.5 NÃO causa dano
    const ignoredEval = evaluateBossConditionsAgainstSessions({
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
    expect(ignoredEval.hpRemainingPercent).toBe(100);
    expect(ignoredEval.isDefeated).toBe(false);

    // 1 sessão válida com 10 rounds -> 50% de dano (HP 50%)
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

    // 2ª sessão válida com 12 rounds -> total 22/20 -> HP 0% e Vitória!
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

    // Reroll: em cooldown após 2 dias sem lesão
    const cooldownRes = resolveRerollEligibility({
      drawnSports: ['running'],
      injuries: [],
      lastRerolledAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
      now: NOW,
    });
    expect(cooldownRes.canReroll).toBe(false);
    expect(cooldownRes.rerollReason).toBe('cooldown');

    // Reroll: mesmo em cooldown, lesão conflitante (>= 5/10) libera adaptação gratuita imediata
    const injuryFreeRes = resolveRerollEligibility({
      drawnSports: ['running'],
      injuries: [{ region: 'joelho', severity: 6, status: 'active' }],
      lastRerolledAt: new Date(NOW.getTime() - 2 * MS_PER_DAY),
      now: NOW,
    });
    expect(injuryFreeRes.canReroll).toBe(true);
    expect(injuryFreeRes.rerollReason).toBe('injury_conflict');
  });
});
