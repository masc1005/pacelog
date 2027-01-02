import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import {
  generateBossStrikesForSession,
  selectEligibleStrikeExercises,
} from '../../src/modules/strength/boss-strikes.generator.js';

describe('Boss Strikes AI Generator (Unit / Mock Gemini)', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await ActiveStrengthSessionModel.deleteMany({});
  });

  it('filtra estritamente exercícios stimulus, establish_baseline e bloqueados por lesão (severity >= 4)', () => {
    const exercises = [
      {
        id: 'ex-ok',
        exerciseKey: 'supino_reto_barra',
        exerciseNameSnapshot: 'Supino Reto',
        role: 'primary',
      },
      {
        id: 'ex-stim',
        exerciseKey: 'rosca_direta_barra',
        exerciseNameSnapshot: 'Rosca Direta',
        role: 'stimulus',
      },
      {
        id: 'ex-base',
        exerciseKey: 'remada_curvada_barra',
        exerciseNameSnapshot: 'Remada Curvada',
        role: 'primary',
      },
      {
        id: 'ex-inj',
        exerciseKey: 'desenvolvimento_halteres',
        exerciseNameSnapshot: 'Desenvolvimento',
        role: 'primary',
      },
    ];
    const guides: any[] = [
      {
        exerciseId: 'ex-ok',
        exerciseKey: 'supino_reto_barra',
        action: 'increase_load',
        lastSummary: 'Última: 3×10 • 80 kg',
        targetSummary: 'Alvo hoje: subir p/ 82,5 kg',
        lastBestWeightKg: 80,
        lastAvgReps: 10,
        lastAvgRpe: 8,
        lastValidVolumeKg: 2400,
        suggestedWeightKg: 82.5,
        suggestedRepsMin: 8,
        suggestedRepsMax: 10,
        blockedByInjury: false,
        safeMaxWeightKg: 82.5,
        safeMaxReps: 12,
        safeTargetVolumeKg: 2592,
      },
      {
        exerciseId: 'ex-stim',
        exerciseKey: 'rosca_direta_barra',
        action: 'increase_load',
        lastSummary: 'Última: 3×12 • 30 kg',
        targetSummary: 'Alvo hoje: subir p/ 32,5 kg',
        lastBestWeightKg: 30,
        lastAvgReps: 12,
        lastAvgRpe: 8,
        lastValidVolumeKg: 1080,
        suggestedWeightKg: 32.5,
        suggestedRepsMin: 10,
        suggestedRepsMax: 12,
        blockedByInjury: false,
      },
      {
        exerciseId: 'ex-base',
        exerciseKey: 'remada_curvada_barra',
        action: 'establish_baseline',
        lastSummary: '1ª execução registrada',
        targetSummary: 'Defina sua linha de base',
        lastBestWeightKg: null,
        lastAvgReps: null,
        lastAvgRpe: null,
        lastValidVolumeKg: 0,
        suggestedWeightKg: null,
        suggestedRepsMin: null,
        suggestedRepsMax: null,
        blockedByInjury: false,
      },
      {
        exerciseId: 'ex-inj',
        exerciseKey: 'desenvolvimento_halteres',
        action: 'consolidate',
        lastSummary: 'Última: 3×10 • 20 kg',
        targetSummary: 'Proteção ativa',
        lastBestWeightKg: 20,
        lastAvgReps: 10,
        lastAvgRpe: 8,
        lastValidVolumeKg: 600,
        suggestedWeightKg: 20,
        suggestedRepsMin: 8,
        suggestedRepsMax: 10,
        blockedByInjury: true,
      },
    ];

    const eligible = selectEligibleStrikeExercises(exercises, guides);
    expect(eligible).toHaveLength(1);
    expect(eligible[0].exerciseEntryId).toBe('ex-ok');
  });

  it('aceita somente alvos dentro do cardápio, respeita idempotência e mantém o treino disponível quando a IA falha', async () => {
    const session = await ActiveStrengthSessionModel.create({
      userId: 'user-gen-1',
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: [
        {
          id: 'ex-1',
          exerciseKey: 'supino_reto_barra',
          exerciseNameSnapshot: 'Supino Reto Barra',
          primaryMuscleGroup: 'peito',
          equipment: 'barra',
          order: 0,
          role: 'primary',
          sets: [],
        },
        {
          id: 'ex-stim',
          exerciseKey: 'triceps_corda_polia',
          exerciseNameSnapshot: 'Tríceps Corda',
          primaryMuscleGroup: 'triceps',
          equipment: 'cabo',
          order: 1,
          role: 'stimulus',
          sets: [],
        },
      ],
      progressionGuides: [
        {
          exerciseId: 'ex-1',
          exerciseKey: 'supino_reto_barra',
          action: 'increase_load',
          lastSummary: 'Última: 3×10 • 80 kg (RPE 8,0)',
          targetSummary: 'Alvo hoje: subir p/ 82,5 kg (8–10 reps)',
          lastBestWeightKg: 80,
          lastAvgReps: 10,
          lastAvgRpe: 8,
          lastValidVolumeKg: 2400,
          suggestedWeightKg: 82.5,
          suggestedRepsMin: 8,
          suggestedRepsMax: 10,
          blockedByInjury: false,
          safeMaxWeightKg: 82.5,
          safeMaxReps: 12,
          safeTargetVolumeKg: 2592,
        },
      ],
      battleSnapshot: {
        mode: 'direct',
        bossGateId: 'boss-1',
        bossName: 'Colosso de Ferro',
        bossSubtitle: 'Guardião da Forja',
        bossSportSlug: 'strength',
        initialHpPct: 70,
        maxSessionDamageCapPct: 25,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 3,
        maxSessionHealCapPct: 9,
        readinessShieldActive: false,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg: 2400,
        shadowSourceLabel: 'Última vez (18/12)',
        strikesStatus: 'idle',
        generatedAt: null,
        strikes: [],
      },
    });

    // A IA seleciona um desafio dentro dos limites já calculados pelo backend.
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        strikes: [
          {
            exerciseEntryId: 'ex-1',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Golpe do Colosso',
            taunt: 'Mostre sua força na barra!',
            targetWeightKg: 82.5,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      }),
    });
    const mockClient = { models: { generateContent } } as any;

    const firstResult = await generateBossStrikesForSession('user-gen-1', session.id, {
      geminiClient: mockClient,
    });
    expect(firstResult.strikesStatus).toBe('ready');
    expect(firstResult.strikes).toHaveLength(1);
    expect(firstResult.strikes[0].exerciseEntryId).toBe('ex-1');
    expect(firstResult.strikes[0].targetWeightKg).toBe(82.5);
    expect(firstResult.strikes[0].targetReps).toBe(10);
    expect(firstResult.strikes[0].damagePct).toBe(8);
    expect(firstResult.strikes[0].bonusXp).toBe(0);
    expect(generateContent).toHaveBeenCalledTimes(1);

    // 2ª chamada é idempotente (não chama Gemini novamente)
    const secondResult = await generateBossStrikesForSession('user-gen-1', session.id, {
      geminiClient: mockClient,
    });
    expect(secondResult.strikes).toEqual(firstResult.strikes);
    expect(generateContent).toHaveBeenCalledTimes(1);

    const invalidSession = await ActiveStrengthSessionModel.create({
      userId: 'user-gen-1',
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: session.exercises.map((e: any) => e.toObject({ depopulate: true, virtuals: false })),
      progressionGuides: (session.progressionGuides ?? []).map((g: any) =>
        g.toObject({ depopulate: true, virtuals: false })
      ),
      battleSnapshot: {
        ...(session.battleSnapshot as any).toObject({
          depopulate: true,
          virtuals: false,
        }),
        strikesStatus: 'idle',
        strikes: [],
        generatedAt: null,
      },
    });
    const alteredNumbersClient = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            strikes: [
              {
                exerciseEntryId: 'ex-1',
                conditionType: 'SET_LOAD_AND_REPS',
                title: 'Carga fora da meta',
                taunt: 'Tente superar o desafio!',
                targetWeightKg: 250,
                targetReps: 10,
                damagePct: 8,
                bonusXp: 0,
              },
            ],
          }),
        }),
      },
    } as any;
    const invalidResult = await generateBossStrikesForSession('user-gen-1', invalidSession.id, {
      geminiClient: alteredNumbersClient,
    });
    expect(invalidResult.strikesStatus).toBe('unavailable');
    expect(invalidResult.strikes).toEqual([]);

    // Falha graciosa: sessão nova com erro do Gemini -> strikesStatus = 'unavailable' sem lançar 500
    const sessionFail = await ActiveStrengthSessionModel.create({
      userId: 'user-gen-1',
      sportKey: 'strength',
      status: 'active',
      startedAt: new Date(),
      exercises: session.exercises.map((e: any) => e.toObject({ depopulate: true, virtuals: false })),
      progressionGuides: (session.progressionGuides ?? []).map((g: any) =>
        g.toObject({ depopulate: true, virtuals: false })
      ),
      battleSnapshot: {
        ...(session.battleSnapshot as any).toObject({
          depopulate: true,
          virtuals: false,
        }),
        strikesStatus: 'idle',
        strikes: [],
        generatedAt: null,
      },
    });
    const failingClient = {
      models: {
        generateContent: vi.fn().mockRejectedValue(Object.assign(new Error('INVALID_ARGUMENT'), { status: 400 })),
      },
    } as any;

    const failResult = await generateBossStrikesForSession('user-gen-1', sessionFail.id, {
      geminiClient: failingClient,
    });
    expect(failResult.strikesStatus).toBe('unavailable');
    expect(failResult.strikes).toEqual([]);
  });
});
