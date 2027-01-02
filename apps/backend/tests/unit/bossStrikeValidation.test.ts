import { describe, expect, it } from 'vitest';
import type { ExerciseProgressionGuide } from '@pacelog/shared';
import {
  validateGeneratedBossStrikeSelection,
  type EligibleStrikeExercise,
} from '../../src/modules/strength/boss-strikes.generator.js';

const eligible: EligibleStrikeExercise = {
  exerciseEntryId: 'entry-1',
  exerciseKey: 'bench_press',
  exerciseName: 'Supino',
  guide: {
    exerciseId: 'entry-1',
    action: 'increase_load',
    lastSummary: 'Última execução',
    targetSummary: 'Aumente a carga',
    lastBestWeightKg: 80,
    lastAvgReps: 10,
    lastAvgRpe: 8,
    lastValidVolumeKg: 2400,
    suggestedWeightKg: 82.5,
    suggestedRepsMin: 8,
    suggestedRepsMax: 10,
    blockedByInjury: false,
  } satisfies ExerciseProgressionGuide,
  bounds: {
    minWeightKg: 80,
    maxWeightKg: 82.5,
    minReps: 8,
    maxReps: 12,
    minVolumeKg: 2000,
    maxVolumeKg: 2600,
  },
};

function generatedStrike(overrides: Record<string, unknown> = {}) {
  return {
    strikes: [
      {
        exerciseEntryId: 'entry-1',
        conditionType: 'SET_LOAD_AND_REPS',
        title: 'Supino firme',
        taunt: 'Mantenha o ritmo!',
        targetWeightKg: 82.5,
        targetReps: 10,
        damagePct: 8,
        bonusXp: 0,
        ...overrides,
      },
    ],
  };
}

describe('validação do cardápio fechado de desafios', () => {
  it('aceita seleção válida e rejeita IDs ou números fora dos limites por Zod', () => {
    expect(validateGeneratedBossStrikeSelection(generatedStrike(), [eligible], 'direct').strikes).toHaveLength(1);

    expect(() =>
      validateGeneratedBossStrikeSelection(generatedStrike({ targetWeightKg: 250 }), [eligible], 'direct')
    ).toThrow();

    expect(() =>
      validateGeneratedBossStrikeSelection(generatedStrike({ exerciseEntryId: 'not-in-menu' }), [eligible], 'direct')
    ).toThrow();
  });
});
