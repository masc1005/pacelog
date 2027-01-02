import { describe, it, expect } from 'vitest';
import {
  computeExerciseProgressionTarget,
  computeShadowDelta,
  evaluateBossStrikes,
  buildStrikeCandidatePool,
  evaluateStrikeProgress,
  settleSessionBossStrikes,
  type BossStrike,
  type SessionBattleSnapshot,
} from '@pacelog/shared';

function makeSnapshot(overrides: Partial<SessionBattleSnapshot> = {}): SessionBattleSnapshot {
  return {
    mode: 'direct',
    bossGateId: 'boss-1',
    bossName: 'Colosso de Ferro',
    bossSubtitle: 'Guardião da Forja',
    bossSportSlug: 'strength',
    initialHpPct: 60,
    maxSessionDamageCapPct: 25,
    minFloorHpPct: 0,
    healPerMissedStrikePct: 3,
    maxSessionHealCapPct: 9,
    readinessShieldActive: false,
    maxSessionBonusXp: 0,
    shadowReferenceVolumeKg: 4000,
    shadowSourceLabel: 'Última vez (18/12)',
    strikesStatus: 'ready',
    generatedAt: '2026-12-30T10:00:00.000Z',
    strikes: [],
    ...overrides,
  };
}

describe('Motor Determinístico — Sobrecarga Progressiva, Modo Sombra e Boss Strikes', () => {
  describe('computeExerciseProgressionTarget', () => {
    it('retorna establish_baseline quando não há histórico anterior', () => {
      const guide = computeExerciseProgressionTarget({
        exerciseId: 'ex-1',
        exerciseKey: 'supino_reto_halteres',
        equipment: 'halteres',
        primaryMuscleGroup: 'peito',
        lastValidSets: [],
      });

      expect(guide.action).toBe('establish_baseline');
      expect(guide.progressionAction).toBe('first_time');
      expect(guide.rationaleTag).toBe('historico_insuficiente');
      expect(guide.lastSummary).toBe('1ª execução registrada');
      expect(guide.lastBestWeightKg).toBeNull();
      expect(guide.lastValidVolumeKg).toBe(0);
    });

    it('sugere increase_load com incremento seguro por equipamento/músculo quando todas as séries VL bateram o teto com RPE <= 8.5', () => {
      const halterGuide = computeExerciseProgressionTarget({
        exerciseId: 'ex-halter',
        exerciseKey: 'supino_reto_halteres',
        equipment: 'halteres',
        primaryMuscleGroup: 'peito',
        targetRepsMin: 8,
        targetRepsMax: 10,
        lastValidSets: [
          { status: 'completed', type: 'working', load: 24, reps: 10, rpe: 8 },
          { status: 'completed', type: 'working', load: 24, reps: 10, rpe: 8 },
          {
            status: 'completed',
            type: 'working',
            load: 24,
            reps: 10,
            rpe: 8.5,
          },
        ],
      });

      expect(halterGuide.action).toBe('increase_load');
      expect(halterGuide.suggestedWeightKg).toBe(26); // +2 kg halteres
      expect(halterGuide.lastBestWeightKg).toBe(24);
      expect(halterGuide.lastValidVolumeKg).toBe(720);
      expect(halterGuide.targetSummary).toContain('26 kg');

      const squatGuide = computeExerciseProgressionTarget({
        exerciseId: 'ex-squat',
        exerciseKey: 'agachamento_livre_barra',
        exerciseName: 'Agachamento Livre com Barra',
        equipment: 'barra',
        primaryMuscleGroup: 'quadriceps',
        targetRepsMin: 6,
        targetRepsMax: 8,
        lastValidSets: [
          { status: 'completed', type: 'working', load: 100, reps: 8, rpe: 8 },
          { status: 'completed', type: 'working', load: 100, reps: 8, rpe: 8 },
        ],
      });

      expect(squatGuide.action).toBe('increase_load');
      expect(squatGuide.suggestedWeightKg).toBe(105); // +5 kg composto de perna
    });

    it('mantém estímulos conservadores e ignora séries AQ/PR na promoção de carga', () => {
      const stimulus = computeExerciseProgressionTarget({
        exerciseId: 'stim-1',
        exerciseRole: 'stimulus',
        targetRepsMin: 8,
        targetRepsMax: 10,
        lastValidSets: [
          { status: 'completed', type: 'warmup', load: 100, reps: 15 },
          { status: 'completed', type: 'prep', load: 100, reps: 15 },
          { status: 'completed', type: 'working', load: 20, reps: 10, rpe: 7 },
        ],
      });
      expect(stimulus.progressionAction).toBe('consolidate');
      expect(stimulus.targetLoadKg).toBe(20);
      expect(stimulus.rationaleTag).toBe('estimulo_conservador');
      expect(stimulus.lastValidVolumeKg).toBe(200);
    });

    it('sugere increase_reps quando nem todas as séries bateram o teto de repetições', () => {
      const guide = computeExerciseProgressionTarget({
        exerciseId: 'ex-2',
        exerciseKey: 'remada_baixa_triangulo',
        equipment: 'cabo',
        primaryMuscleGroup: 'costas',
        targetRepsMin: 8,
        targetRepsMax: 12,
        lastValidSets: [
          { status: 'completed', type: 'working', load: 55, reps: 12, rpe: 8 },
          {
            status: 'completed',
            type: 'working',
            load: 55,
            reps: 10,
            rpe: 8.5,
          },
        ],
      });

      expect(guide.action).toBe('increase_reps');
      expect(guide.suggestedWeightKg).toBe(55);
      expect(guide.targetSummary).toContain('55 kg');
      expect(guide.targetLoadKg).toBe(55);
      expect(guide.progressionAction).toBe('increase_reps');
    });

    it('sugere consolidate quando RPE médio >= 9.5, prontidão < 50 ou proteção ativa no músculo (severidade >= 4)', () => {
      const highRpe = computeExerciseProgressionTarget({
        exerciseId: 'ex-rpe',
        targetRepsMin: 8,
        targetRepsMax: 10,
        lastValidSets: [
          {
            status: 'completed',
            type: 'working',
            load: 80,
            reps: 10,
            rpe: 9.5,
          },
          { status: 'completed', type: 'working', load: 80, reps: 10, rpe: 10 },
        ],
      });
      expect(highRpe.action).toBe('consolidate');
      expect(highRpe.blockedByInjury).toBe(false);

      const lowReadiness = computeExerciseProgressionTarget({
        exerciseId: 'ex-ready',
        targetRepsMin: 8,
        targetRepsMax: 10,
        readinessScore: 42,
        lastValidSets: [
          {
            status: 'completed',
            type: 'working',
            load: 80,
            reps: 10,
            rpe: 7.5,
          },
        ],
      });
      expect(lowReadiness.action).toBe('consolidate');
      expect(lowReadiness.targetSummary).toContain('Escudo de Recuperação');

      const injuryBlocked = computeExerciseProgressionTarget({
        exerciseId: 'ex-inj',
        targetRepsMin: 8,
        targetRepsMax: 10,
        hasActiveInjuryOnMuscle: true,
        injuryReason: 'Proteção ativa na região (Ombro)',
        lastValidSets: [
          {
            status: 'completed',
            type: 'working',
            load: 40,
            reps: 10,
            rpe: 7.5,
          },
        ],
      });
      expect(injuryBlocked.action).toBe('consolidate');
      expect(injuryBlocked.blockedByInjury).toBe(true);
      expect(injuryBlocked.targetSummary).not.toMatch(/risco de les[aã]o|zona de perigo|overtraining/i);
    });
  });

  describe('computeShadowDelta', () => {
    it('soma apenas séries VL concluídas (ignorando AQ, PR e planejadas) e detecta abaixo, igual e acima da sombra', () => {
      const makeEx = (validVolLoad: number, reps: number) => [
        {
          id: 'ex-1',
          role: 'primary',
          sets: [
            {
              status: 'completed',
              type: 'warmup',
              load: 20,
              reps: 15,
              loadUnit: 'kg',
            }, // ignorado
            {
              status: 'completed',
              type: 'prep',
              load: 40,
              reps: 6,
              loadUnit: 'kg',
            }, // ignorado
            {
              status: 'planned',
              type: 'working',
              load: 100,
              reps: 10,
              loadUnit: 'kg',
            }, // ignorado
            {
              status: 'completed',
              type: 'working',
              load: validVolLoad,
              reps,
              loadUnit: 'kg',
            },
          ],
        },
        {
          id: 'ex-stim',
          role: 'stimulus',
          sets: [
            // Estímulo VL concluído soma no volume válido total
            {
              status: 'completed',
              type: 'working',
              load: 20,
              reps: 10,
              loadUnit: 'kg',
            }, // +200 kg
          ],
        },
      ];

      // 80*10 + 200 = 1000 vs 1500 (abaixo)
      const below = computeShadowDelta(makeEx(80, 10), 1500);
      expect(below.currentValidVolumeKg).toBe(1000);
      expect(below.deltaKg).toBe(-500);
      expect(below.surpassedShadow).toBe(false);
      expect(below.progressPercent).toBe(67);

      // 130*10 + 200 = 1500 vs 1500 (igual)
      const equal = computeShadowDelta(makeEx(130, 10), 1500);
      expect(equal.currentValidVolumeKg).toBe(1500);
      expect(equal.deltaKg).toBe(0);
      expect(equal.surpassedShadow).toBe(false);
      expect(equal.progressPercent).toBe(100);

      // 150*10 + 200 = 1700 vs 1500 (acima)
      const above = computeShadowDelta(makeEx(150, 10), 1500);
      expect(above.currentValidVolumeKg).toBe(1700);
      expect(above.deltaKg).toBe(200);
      expect(above.surpassedShadow).toBe(true);
      expect(above.progressPercent).toBe(100);
    });
  });

  describe('evaluateBossStrikes', () => {
    const fourConditionStrikes: BossStrike[] = [
      {
        id: 's1',
        exerciseEntryId: 'ex-1',
        exerciseName: 'Supino Reto',
        conditionType: 'SET_LOAD_AND_REPS',
        title: 'Romper 82,5 kg',
        taunt: 'Prove sua força no supino.',
        targetWeightKg: 82.5,
        targetReps: 8,
        damagePct: 8,
        bonusXp: 0,
      },
      {
        id: 's2',
        exerciseEntryId: 'ex-2',
        exerciseName: 'Remada Curvada',
        conditionType: 'SET_REP_BREAKTHROUGH',
        title: '12 reps firmes',
        taunt: 'Sustente o ritmo até o fim.',
        targetWeightKg: 60,
        targetReps: 12,
        damagePct: 7,
        bonusXp: 0,
      },
      {
        id: 's3',
        exerciseEntryId: 'ex-3',
        exerciseName: 'Desenvolvimento',
        conditionType: 'SET_CONTROLLED_RPE',
        title: 'Controle cirúrgico',
        taunt: 'Domine a carga sem perder a postura.',
        targetWeightKg: 24,
        targetReps: 10,
        maxRpe: 8.5,
        damagePct: 6,
        bonusXp: 0,
      },
      {
        id: 's4',
        exerciseEntryId: 'ex-4',
        exerciseName: 'Leg Press',
        conditionType: 'EXERCISE_VOLUME_TARGET',
        title: 'Volume de Titã',
        taunt: 'Empurre a plataforma sem ceder.',
        targetVolumeKg: 3000,
        damagePct: 9,
        bonusXp: 0,
      },
    ];

    it('valida os 4 conditionTypes e reversão ao desmarcar ✓', () => {
      const snapshot = makeSnapshot({
        strikes: fourConditionStrikes,
        initialHpPct: 80,
      });
      const exercises = [
        {
          id: 'ex-1',
          sets: [
            // AQ com peso alto não conta!
            {
              status: 'completed',
              type: 'warmup',
              load: 90,
              reps: 10,
              loadUnit: 'kg',
            },
            {
              status: 'completed',
              type: 'working',
              load: 82.5,
              reps: 8,
              loadUnit: 'kg',
            },
          ],
        },
        {
          id: 'ex-2',
          sets: [
            {
              status: 'completed',
              type: 'working',
              load: 60,
              reps: 12,
              loadUnit: 'kg',
            },
          ],
        },
        {
          id: 'ex-3',
          sets: [
            {
              status: 'completed',
              type: 'working',
              load: 24,
              reps: 10,
              rpe: 8,
              loadUnit: 'kg',
            },
          ],
        },
        {
          id: 'ex-4',
          sets: [
            {
              status: 'completed',
              type: 'working',
              load: 150,
              reps: 10,
              loadUnit: 'kg',
            },
            {
              status: 'completed',
              type: 'working',
              load: 150,
              reps: 10,
              loadUnit: 'kg',
            },
          ],
        },
      ];

      const evalAll = evaluateBossStrikes(exercises, snapshot, {
        includeMissedHeal: false,
      });
      expect(evalAll.hitsLanded).toBe(4);
      // Soma bruta = 30%, cap da sessão direct = 25%
      expect(evalAll.effectiveDamagePct).toBe(25);
      expect(evalAll.projectedHpPct).toBe(55);

      // Reverte ex-1 para planned -> volta para 3 acertos (7 + 6 + 9 = 22%)
      exercises[0].sets[1].status = 'planned';
      const evalReverted = evaluateBossStrikes(exercises, snapshot, {
        includeMissedHeal: false,
      });
      expect(evalReverted.hitsLanded).toBe(3);
      expect(evalReverted.effectiveDamagePct).toBe(22);
      expect(evalReverted.projectedHpPct).toBe(58);
    });

    it('Opção 2 — Regeneração Direta (60% HP): 2/3 acertos (-17%) + 1 falha (+3%) = -14% líquido (46% HP); 0/3 e 4 falhas respeitam teto +9%', () => {
      const threeStrikes: BossStrike[] = [
        { ...fourConditionStrikes[0], id: 'd1', damagePct: 8 },
        { ...fourConditionStrikes[1], id: 'd2', damagePct: 9 },
        { ...fourConditionStrikes[2], id: 'd3', damagePct: 8 },
      ];
      const snapshot = makeSnapshot({
        mode: 'direct',
        initialHpPct: 60,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        strikes: threeStrikes,
      });

      const twoHitsExercises = [
        {
          id: 'ex-1',
          sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }],
        },
        {
          id: 'ex-2',
          sets: [{ status: 'completed', type: 'working', load: 60, reps: 12 }],
        },
        {
          id: 'ex-3',
          sets: [
            {
              status: 'completed',
              type: 'working',
              load: 24,
              reps: 10,
              rpe: 9.5,
            },
          ],
        }, // falha RPE
      ];

      // Durante treino ativo (includeMissedHeal: false): não penaliza pendentes, mas expõe potentialMissedHealPct
      const liveEval = evaluateBossStrikes(twoHitsExercises, snapshot, {
        includeMissedHeal: false,
      });
      expect(liveEval.hitsLanded).toBe(2);
      expect(liveEval.effectiveDamagePct).toBe(17);
      expect(liveEval.effectiveHealPct).toBe(0);
      expect(liveEval.potentialMissedHealPct).toBe(3);
      expect(liveEval.projectedHpPct).toBe(43);

      // No fechamento (includeMissedHeal: true): -17% + 3% = -14% -> 46% HP
      const finalEval = evaluateBossStrikes(twoHitsExercises, snapshot, {
        includeMissedHeal: true,
      });
      expect(finalEval.effectiveDamagePct).toBe(17);
      expect(finalEval.effectiveHealPct).toBe(3);
      expect(finalEval.netHpDeltaPct).toBe(-14);
      expect(finalEval.projectedHpPct).toBe(46);

      // 0/3 acertos -> +9% (69% HP)
      const zeroHits = evaluateBossStrikes([], snapshot, {
        includeMissedHeal: true,
      });
      expect(zeroHits.effectiveHealPct).toBe(9);
      expect(zeroHits.netHpDeltaPct).toBe(9);
      expect(zeroHits.projectedHpPct).toBe(69);

      // 4 falhas respeita teto de +9% (nunca +12%)
      const fourMissSnapshot = makeSnapshot({
        ...snapshot,
        strikes: [...threeStrikes, { ...fourConditionStrikes[3], id: 'd4', damagePct: 8 }],
      });
      const fourMisses = evaluateBossStrikes([], fourMissSnapshot, {
        includeMissedHeal: true,
      });
      expect(fourMisses.missedStrikesCount).toBe(4);
      expect(fourMisses.effectiveHealPct).toBe(9);
      expect(fourMisses.projectedHpPct).toBe(69);
    });

    it('Opção 2 — Modo Flanco: +1% por falha (teto +3%) e trava de dano em 1% HP', () => {
      const flankStrikes: BossStrike[] = [
        { ...fourConditionStrikes[0], id: 'f1', damagePct: 5 },
        { ...fourConditionStrikes[1], id: 'f2', damagePct: 5 },
        { ...fourConditionStrikes[2], id: 'f3', damagePct: 5 },
        { ...fourConditionStrikes[3], id: 'f4', damagePct: 5 },
      ];

      // 50% HP, 0/4 acertos -> +3% (teto) -> 53% HP
      const flankRegen = evaluateBossStrikes(
        [],
        makeSnapshot({
          mode: 'flank',
          initialHpPct: 50,
          maxSessionDamageCapPct: 15,
          minFloorHpPct: 1,
          healPerMissedStrikePct: 1,
          maxSessionHealCapPct: 3,
          strikes: flankStrikes,
        }),
        { includeMissedHeal: true }
      );
      expect(flankRegen.effectiveHealPct).toBe(3);
      expect(flankRegen.projectedHpPct).toBe(53);

      // 6% HP, 2 acertos (-10%) -> clamp rígido em 1% HP (flankFloorClamped: true, isKnockout: false)
      const flankFloor = evaluateBossStrikes(
        [
          {
            id: 'ex-1',
            sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }],
          },
          {
            id: 'ex-2',
            sets: [{ status: 'completed', type: 'working', load: 60, reps: 12 }],
          },
        ],
        makeSnapshot({
          mode: 'flank',
          initialHpPct: 6,
          maxSessionDamageCapPct: 15,
          minFloorHpPct: 1,
          healPerMissedStrikePct: 1,
          maxSessionHealCapPct: 3,
          strikes: flankStrikes.slice(0, 2),
        }),
        { includeMissedHeal: true }
      );
      expect(flankFloor.flankFloorClamped).toBe(true);
      expect(flankFloor.isKnockout).toBe(false);
      expect(flankFloor.projectedHpPct).toBe(1);
      expect(flankFloor.effectiveDamagePct).toBe(5);
    });

    it('Trava 1 (Teto 100% HP), Trava 2 (Nocaute vence a cura) e Trava 3 (Escudo de Prontidão < 50%)', () => {
      const threeStrikes: BossStrike[] = [
        { ...fourConditionStrikes[0], id: 't1', damagePct: 8 },
        { ...fourConditionStrikes[1], id: 't2', damagePct: 9 },
        { ...fourConditionStrikes[2], id: 't3', damagePct: 8 },
      ];

      // Trava 1a: Boss em 100% HP com 0/3 -> heal = 0 (100% HP)
      const fullHp = evaluateBossStrikes([], makeSnapshot({ initialHpPct: 100, strikes: threeStrikes }), {
        includeMissedHeal: true,
      });
      expect(fullHp.healBlockedByFullHp).toBe(true);
      expect(fullHp.effectiveHealPct).toBe(0);
      expect(fullHp.projectedHpPct).toBe(100);

      // Trava 1b: Boss em 98% HP com 0/3 -> heal clamped em +2% (100% HP, nunca 107%)
      const nearFull = evaluateBossStrikes([], makeSnapshot({ initialHpPct: 98, strikes: threeStrikes }), {
        includeMissedHeal: true,
      });
      expect(nearFull.effectiveHealPct).toBe(2);
      expect(nearFull.projectedHpPct).toBe(100);

      // Trava 2: Boss em 15% HP, 2/3 acertos (-17%), 1 falha -> NOCAUTE vence a cura!
      const knockout = evaluateBossStrikes(
        [
          {
            id: 'ex-1',
            sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }],
          },
          {
            id: 'ex-2',
            sets: [{ status: 'completed', type: 'working', load: 60, reps: 12 }],
          },
        ],
        makeSnapshot({ initialHpPct: 15, strikes: threeStrikes }),
        { includeMissedHeal: true }
      );
      expect(knockout.isKnockout).toBe(true);
      expect(knockout.projectedHpPct).toBe(0);
      expect(knockout.effectiveHealPct).toBe(0);
      expect(knockout.netHpDeltaPct).toBe(-15);

      // Trava 3: Escudo de Prontidão < 50% bloqueia regeneração
      const shield = evaluateBossStrikes(
        [],
        makeSnapshot({
          initialHpPct: 60,
          readinessShieldActive: true,
          strikes: threeStrikes,
        }),
        { includeMissedHeal: true }
      );
      expect(shield.healBlockedByReadinessShield).toBe(true);
      expect(shield.effectiveHealPct).toBe(0);
      expect(shield.projectedHpPct).toBe(60);
    });

    it('modo xp_shadow aplica teto +40 XP e effectiveHealPct = 0', () => {
      const xpStrikes: BossStrike[] = [
        { ...fourConditionStrikes[0], id: 'x1', damagePct: 0, bonusXp: 15 },
        { ...fourConditionStrikes[1], id: 'x2', damagePct: 0, bonusXp: 15 },
        { ...fourConditionStrikes[2], id: 'x3', damagePct: 0, bonusXp: 15 },
      ];
      const exercises = [
        {
          id: 'ex-1',
          sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }],
        },
        {
          id: 'ex-2',
          sets: [{ status: 'completed', type: 'working', load: 60, reps: 12 }],
        },
        {
          id: 'ex-3',
          sets: [
            {
              status: 'completed',
              type: 'working',
              load: 24,
              reps: 10,
              rpe: 8,
            },
          ],
        },
      ];
      const res = evaluateBossStrikes(
        exercises,
        makeSnapshot({
          mode: 'xp_shadow',
          initialHpPct: 0,
          maxSessionDamageCapPct: 0,
          healPerMissedStrikePct: 0,
          maxSessionHealCapPct: 0,
          maxSessionBonusXp: 40,
          strikes: xpStrikes,
        }),
        { includeMissedHeal: true }
      );

      expect(res.effectiveBonusXp).toBe(40); // 45 -> clamped a 40
      expect(res.effectiveDamagePct).toBe(0);
      expect(res.effectiveHealPct).toBe(0);
    });

    describe('motor unificado de Boss Strikes', () => {
      it('avalia critérios de musculação, GPS e agenda usando valores atuais', () => {
        for (const activity of ['strength', 'running', 'cycling', 'agenda'] as const) {
          const candidates = buildStrikeCandidatePool({
            activity,
            mode: 'direct',
            metrics: [
              {
                metricKey: 'target',
                currentValue: 0,
                targetValue: 5,
                unit: 'un',
              },
            ],
          });
          const evaluation = evaluateStrikeProgress(candidates, { target: 5 });
          expect(evaluation.hitsLanded).toBe(1);
          expect(evaluation.strikes[0].candidate.activity).toBe(activity);
        }
      });

      it('aplica tetos diretos, flanco, XP sombra e as três travas de justiça', () => {
        const direct = buildStrikeCandidatePool({
          activity: 'strength',
          mode: 'direct',
          metrics: Array.from({ length: 4 }, (_, index) => ({
            metricKey: `m${index}`,
            currentValue: 0,
            targetValue: 1,
            unit: 'un',
          })),
        });
        const hitAll = direct.map((strike) => strike.id);
        const directSettlement = settleSessionBossStrikes({
          mode: 'direct',
          initialBossHpPct: 60,
          readinessAtStart: 70,
          strikes: direct,
          completedCandidateIds: hitAll,
        });
        expect(directSettlement.appliedDamagePct).toBe(25);
        expect(directSettlement.finalBossHpPct).toBe(35);

        const fullHp = settleSessionBossStrikes({
          mode: 'direct',
          initialBossHpPct: 100,
          readinessAtStart: 70,
          strikes: direct,
          completedCandidateIds: [],
        });
        expect(fullHp.appliedHealPct).toBe(0);
        expect(fullHp.finalBossHpPct).toBe(100);

        const knockout = settleSessionBossStrikes({
          mode: 'direct',
          initialBossHpPct: 15,
          readinessAtStart: 70,
          strikes: direct.slice(0, 2),
          completedCandidateIds: direct.slice(0, 2).map((strike) => strike.id),
          baseDamagePct: 5,
        });
        expect(knockout.bossDefeated).toBe(true);
        expect(knockout.finalBossHpPct).toBe(0);
        expect(knockout.healBlockedByKnockout).toBe(true);

        const shield = settleSessionBossStrikes({
          mode: 'direct',
          initialBossHpPct: 50,
          readinessAtStart: 49,
          strikes: direct,
          completedCandidateIds: [],
        });
        expect(shield.healBlockedByReadinessShield).toBe(true);
        expect(shield.appliedHealPct).toBe(0);

        const flank = buildStrikeCandidatePool({
          activity: 'cycling',
          mode: 'flank',
          metrics: Array.from({ length: 4 }, (_, index) => ({
            metricKey: `f${index}`,
            currentValue: 0,
            targetValue: 1,
            unit: 'un',
          })),
        });
        const flankSettlement = settleSessionBossStrikes({
          mode: 'flank',
          initialBossHpPct: 8,
          readinessAtStart: 70,
          strikes: flank,
          completedCandidateIds: flank.map((strike) => strike.id),
        });
        expect(flankSettlement.appliedDamagePct).toBe(7);
        expect(flankSettlement.finalBossHpPct).toBe(1);
        expect(flankSettlement.flankFloorClamped).toBe(true);

        const shadow = buildStrikeCandidatePool({
          activity: 'agenda',
          mode: 'xp_shadow',
          metrics: Array.from({ length: 4 }, (_, index) => ({
            metricKey: `x${index}`,
            currentValue: 0,
            targetValue: 1,
            unit: 'un',
          })),
        });
        const xpSettlement = settleSessionBossStrikes({
          mode: 'xp_shadow',
          initialBossHpPct: 0,
          readinessAtStart: 70,
          strikes: shadow,
          completedCandidateIds: shadow.map((strike) => strike.id),
        });
        expect(xpSettlement.appliedBonusXp).toBe(40);
        expect(xpSettlement.appliedHealPct).toBe(0);
      });
    });
  });
});
