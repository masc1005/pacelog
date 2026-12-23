import { describe, it, expect } from 'vitest';
import {
  computeStrengthSessionRpeMetrics,
  editSetInputSchema,
  finishSessionInputSchema,
  patchSessionInputSchema,
  completedExerciseSetItemSchema,
} from '@pacelog/shared';

describe('RPE Automático da Sessão — computeStrengthSessionRpeMetrics & Zod Schemas', () => {
  it('calcula média exata com 1 casa decimal usando apenas séries VL concluídas e ignora AQ, PR e séries não concluídas', () => {
    const exercises = [
      {
        sets: [
          // AQ concluída com RPE -> ignorada e contabilizada
          { status: 'completed', type: 'warmup', rpe: 5 },
          // PR concluída com RPE -> ignorada e contabilizada
          { status: 'completed', type: 'prep', rpe: 6.5 },
          // VL planejada (não concluída) com RPE -> ignorada
          { status: 'planned', type: 'working', rpe: 9.5 },
          // VL concluída sem RPE -> entra no denominador totalValidCompletedSetsCount, mas não na média
          { status: 'completed', type: 'working', rpe: null },
          // 4 séries VL concluídas com RPE: (8 + 8.5 + 8.5 + 8.5) / 4 = 8.375 -> 8.4
          { status: 'completed', type: 'working', rpe: 8 },
          { status: 'completed', type: 'working', rpe: 8.5 },
          { status: 'completed', type: 'working', rpe: 8.5 },
          { status: 'completed', type: 'working', rpe: 8.5 },
        ],
      },
    ];

    // Mesmo passando fallbackSessionRpe = 5, média VL tem precedência absoluta!
    const metrics = computeStrengthSessionRpeMetrics(exercises, 48, 5);

    expect(metrics.avgValidSetRpe).toBe(8.4);
    expect(metrics.effectiveSessionRpe).toBe(8.4);
    expect(metrics.rpeSource).toBe('valid_sets_avg');
    expect(metrics.calculatedSrpe).toBe(Math.round(8.4 * 48)); // 403 AU
    expect(metrics.validSetsWithRpeCount).toBe(4);
    expect(metrics.totalValidCompletedSetsCount).toBe(5);
    expect(metrics.ignoredNonValidSetsWithRpeCount).toBe(2);
  });

  it('arredonda médias decimais para 1 casa (ex: 8.333 -> 8.3) e calcula sRPE corretamente', () => {
    const exercises = [
      {
        sets: [
          { status: 'completed', type: 'working', rpe: 8 },
          { status: 'completed', type: 'working', rpe: 8 },
          { status: 'completed', type: 'working', rpe: 9 },
        ],
      },
    ];

    const metrics = computeStrengthSessionRpeMetrics(exercises, 50);
    expect(metrics.avgValidSetRpe).toBe(8.3);
    expect(metrics.calculatedSrpe).toBe(415); // Math.round(8.3 * 50)
  });

  it('usa fallback manual apenas quando validSetsWithRpeCount === 0 e retorna none sem fallback', () => {
    const exercisesWithoutValidRpe = [
      {
        sets: [
          { status: 'completed', type: 'warmup', rpe: 5 },
          { status: 'completed', type: 'working', rpe: null },
          { status: 'completed', type: 'working' },
        ],
      },
    ];

    const withFallback = computeStrengthSessionRpeMetrics(exercisesWithoutValidRpe, 45, 7);
    expect(withFallback.avgValidSetRpe).toBeNull();
    expect(withFallback.effectiveSessionRpe).toBe(7);
    expect(withFallback.rpeSource).toBe('manual_fallback');
    expect(withFallback.calculatedSrpe).toBe(315);
    expect(withFallback.ignoredNonValidSetsWithRpeCount).toBe(1);

    const withoutFallback = computeStrengthSessionRpeMetrics(exercisesWithoutValidRpe, 45, null);
    expect(withoutFallback.avgValidSetRpe).toBeNull();
    expect(withoutFallback.effectiveSessionRpe).toBeNull();
    expect(withoutFallback.rpeSource).toBe('none');
    expect(withoutFallback.calculatedSrpe).toBeNull();
  });

  it('valida RPE decimal (1 casa) nos schemas da sessão e incrementos de 0,5 nas séries', () => {
    // Sessão aceita 8.3, 8.4, 8.7 e rpeSource
    expect(
      finishSessionInputSchema.safeParse({ rpe: 8.3, rpeSource: 'valid_sets_avg', durationMinutes: 48 })
        .success
    ).toBe(true);
    expect(
      patchSessionInputSchema.safeParse({ rpe: 8.7, rpeSource: 'manual_fallback' }).success
    ).toBe(true);

    // Série aceita incrementos de 0.5 e null (limpar)
    expect(editSetInputSchema.safeParse({ rpe: 8.5 }).success).toBe(true);
    expect(editSetInputSchema.safeParse({ rpe: null }).success).toBe(true);
    expect(editSetInputSchema.safeParse({ rpe: 8.3 }).success).toBe(false);

    expect(
      completedExerciseSetItemSchema.safeParse({
        type: 'working',
        reps: 10,
        load: 60,
        loadUnit: 'kg',
        rpe: 7.5,
      }).success
    ).toBe(true);
  });
});
