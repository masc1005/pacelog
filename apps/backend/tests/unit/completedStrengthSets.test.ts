import { describe, expect, it } from 'vitest';
import {
  updateCompletedExerciseSetsSchema,
  calcSessionVolume,
  calcSessionBestOneRepMax,
} from '@pacelog/shared';
import { computeFinalMetrics } from '../../src/modules/strength/strength-session.metrics.js';

describe('Edição Pós-Treino de Séries (Schema + Recálculo de Métricas)', () => {
  it('valida payload em lote aceitando decimais e carga 0 (peso corporal) e rejeitando reps <= 0', () => {
    const valid = updateCompletedExerciseSetsSchema.safeParse({
      sets: [
        { type: 'warmup', reps: 12, load: 0, loadUnit: 'kg', rpe: null },
        { type: 'prep', reps: 4, load: 40, loadUnit: 'kg', rpe: 7 },
        { type: 'working', reps: 10, load: 12.5, loadUnit: 'kg', rpe: 8.5 },
      ],
    });
    expect(valid.success).toBe(true);

    const invalidZeroReps = updateCompletedExerciseSetsSchema.safeParse({
      sets: [{ type: 'working', reps: 0, load: 40, loadUnit: 'kg' }],
    });
    expect(invalidZeroReps.success).toBe(false);

    const invalidEmpty = updateCompletedExerciseSetsSchema.safeParse({ sets: [] });
    expect(invalidEmpty.success).toBe(false);
  });

  it('recalcula corretamente volume e 1RM ao corrigir 40 reps × 4 kg para 4 reps × 40 kg e ajustar carga', () => {
    const startedAt = new Date('2026-12-15T12:00:00.000Z');
    const finishedAt = new Date('2026-12-15T12:50:00.000Z');

    const beforeSession = {
      startedAt,
      totalPausedSeconds: 0,
      exercises: [
        {
          id: 'ex-1',
          exerciseKey: 'smith_squat',
          exerciseNameSnapshot: 'Agachamento no Smith',
          order: 0,
          sets: [
            { id: 's1', setNumber: 1, status: 'completed', type: 'prep', reps: 40, load: 4, loadUnit: 'kg' },
          ],
        },
      ],
    } as any;

    const beforeMetrics = computeFinalMetrics(beforeSession, finishedAt);
    expect(beforeMetrics.totalVolumeKg).toBe(160);
    // 40 reps > 12 -> não gera 1RM estimado válido
    expect(beforeMetrics.estimatedOneRepMax).toBeNull();

    const afterSwapSession = {
      ...beforeSession,
      exercises: [
        {
          ...beforeSession.exercises[0],
          sets: [
            { id: 's1', setNumber: 1, status: 'completed', type: 'prep', reps: 4, load: 40, loadUnit: 'kg' },
            { id: 's2', setNumber: 2, status: 'completed', type: 'working', reps: 8, load: 60, loadUnit: 'kg' },
          ],
        },
      ],
    } as any;

    const afterMetrics = computeFinalMetrics(afterSwapSession, finishedAt);
    expect(afterMetrics.totalVolumeKg).toBe(640);
    expect(afterMetrics.completedSets).toBe(2);
    expect(afterMetrics.totalReps).toBe(12);
    expect(afterMetrics.estimatedOneRepMax).toBe(
      calcSessionBestOneRepMax(afterSwapSession.exercises)
    );
    expect(afterMetrics.estimatedOneRepMax).toBeGreaterThan(70);
    expect(calcSessionVolume(afterSwapSession.exercises)).toBe(640);
  });
});
