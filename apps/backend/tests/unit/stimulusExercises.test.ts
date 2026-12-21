import { describe, it, expect } from 'vitest';
import {
  ExerciseEntryRole,
  calcSessionVolumeBreakdown,
  calcValidSetsBreakdown,
  getExerciseRole,
  getPrimaryMuscleGroups,
  isStimulusOnlySession,
  partitionExercisesByRole,
  type StrengthExerciseEntry,
} from '@pacelog/shared';
import { computeMuscleFatigueRegions } from '../../src/modules/progress/muscle-fatigue.js';
import { insightService } from '../../src/modules/insights/insight.service.js';

const NOW_MS = new Date('2026-12-21T12:00:00.000Z').getTime();
const hoursAgoMs = (h: number) => new Date(NOW_MS - h * 60 * 60 * 1000);

function makeCompletedSets(count: number, load: number, reps: number, type: 'working' | 'warmup' = 'working') {
  return Array.from({ length: count }, (_, idx) => ({
    id: `set-${type}-${idx + 1}`,
    setNumber: idx + 1,
    status: 'completed' as const,
    type,
    reps,
    load,
    loadUnit: 'kg' as const,
  }));
}

describe('Exercícios de Estímulo — Métricas, Fadiga 72h e Foco da Sessão', () => {
  it('calcula primaryVolumeKg + stimulusVolumeKg === totalVolumeKg e isola primaryMuscleGroups em Ombros', () => {
    const exercises: StrengthExerciseEntry[] = [
      {
        id: 'ex-ombro-1',
        exerciseKey: 'desenvolvimento_halteres',
        exerciseNameSnapshot: 'Desenvolvimento com Halteres',
        primaryMuscleGroup: 'Ombros',
        order: 0,
        role: ExerciseEntryRole.PRIMARY,
        sets: [
          ...makeCompletedSets(1, 12, 12, 'warmup'),
          ...makeCompletedSets(4, 24, 10, 'working'),
        ],
      },
      {
        id: 'ex-ombro-2',
        exerciseKey: 'elevacao_lateral',
        exerciseNameSnapshot: 'Elevação Lateral',
        primaryMuscleGroup: 'Ombros',
        order: 1,
        // Legado sem role explícito -> tratado como primary
        sets: makeCompletedSets(4, 12, 12, 'working'),
      },
      {
        id: 'ex-triceps',
        exerciseKey: 'triceps_corda',
        exerciseNameSnapshot: 'Tríceps Corda',
        primaryMuscleGroup: 'Tríceps',
        order: 2,
        role: ExerciseEntryRole.STIMULUS,
        stimulusGoal: 'frequency',
        sets: makeCompletedSets(4, 25, 10, 'working'),
      },
      {
        id: 'ex-biceps',
        exerciseKey: 'rosca_direta_barra_w',
        exerciseNameSnapshot: 'Rosca Direta Barra W',
        primaryMuscleGroup: 'Bíceps',
        order: 3,
        role: ExerciseEntryRole.STIMULUS,
        stimulusGoal: 'weak_point',
        sets: makeCompletedSets(4, 30, 10, 'working'),
      },
    ];

    const volume = calcSessionVolumeBreakdown(exercises);
    expect(volume.primaryVolumeKg).toBe(12 * 12 + 4 * 24 * 10 + 4 * 12 * 12);
    expect(volume.stimulusVolumeKg).toBe(4 * 25 * 10 + 4 * 30 * 10);
    expect(volume.totalVolumeKg).toBe(volume.primaryVolumeKg! + volume.stimulusVolumeKg!);

    const validSets = calcValidSetsBreakdown(exercises);
    expect(validSets.primaryValidSets).toBe(8);
    expect(validSets.stimulusValidSets).toBe(8);
    expect(validSets.totalValidSets).toBe(16);

    expect(getPrimaryMuscleGroups(exercises)).toEqual(['Ombros']);
    expect(isStimulusOnlySession(exercises)).toBe(false);
    expect(getExerciseRole(exercises[1])).toBe('primary');

    const partitioned = partitionExercisesByRole(exercises);
    expect(partitioned.primary).toHaveLength(2);
    expect(partitioned.stimulus).toHaveLength(2);
  });

  it('permite sessão composta 100% por exercícios de estímulo com fallback de grupos e rótulo Sessão de Estímulo', () => {
    const stimulusOnlyExercises: StrengthExerciseEntry[] = [
      {
        id: 'ex-1',
        exerciseKey: 'triceps_corda',
        exerciseNameSnapshot: 'Tríceps Corda',
        primaryMuscleGroup: 'triceps',
        order: 0,
        role: 'stimulus',
        sets: makeCompletedSets(4, 20, 12, 'working'),
      },
      {
        id: 'ex-2',
        exerciseKey: 'abdominal_supra',
        exerciseNameSnapshot: 'Abdominal Supra',
        primaryMuscleGroup: 'abdomen',
        order: 1,
        role: 'stimulus',
        sets: makeCompletedSets(3, 10, 15, 'working'),
      },
    ];

    expect(isStimulusOnlySession(stimulusOnlyExercises)).toBe(true);
    expect(getPrimaryMuscleGroups(stimulusOnlyExercises)).toEqual(['triceps', 'abdomen']);

    const focus = insightService.getMuscleGroupsFromSession({
      exercises: stimulusOnlyExercises,
    });
    expect(focus.groups).toEqual(['triceps', 'abdomen']);
    expect(focus.label).toContain('Sessão de Estímulo');
  });

  it('ignora estímulos ao nomear o foco muscular da sessão na Análise IA', () => {
    const focus = insightService.getMuscleGroupsFromSession({
      exercises: [
        { exerciseKey: 'desenvolvimento', primaryMuscleGroup: 'ombros', role: 'primary' },
        { exerciseKey: 'elevacao_lateral', primaryMuscleGroup: 'ombros', role: 'primary' },
        { exerciseKey: 'triceps_corda', primaryMuscleGroup: 'triceps', role: 'stimulus' },
        { exerciseKey: 'rosca_direta_w', primaryMuscleGroup: 'biceps', role: 'stimulus' },
      ],
    });

    expect(focus.groups).toEqual(['ombros']);
    expect(focus.label).toBe('Ombros');
  });

  it('contabiliza 100% da fadiga 72h para Tríceps Corda e Rosca Direta marcados como stimulus', () => {
    const regions = computeMuscleFatigueRegions({
      strengthSessions: [
        {
          startedAt: hoursAgoMs(4),
          finishedAt: hoursAgoMs(3),
          exercises: [
            {
              exerciseKey: 'elevacao_lateral',
              primaryMuscleGroup: 'ombros',
              sets: makeCompletedSets(4, 12, 12),
            },
            {
              exerciseKey: 'triceps_corda',
              primaryMuscleGroup: 'triceps',
              // Exercício de estímulo com 4 séries concluídas
              sets: makeCompletedSets(4, 25, 10),
            } as any,
            {
              exerciseKey: 'rosca_direta_barra_w',
              primaryMuscleGroup: 'biceps',
              sets: makeCompletedSets(4, 30, 10),
            } as any,
          ],
        },
      ],
      generalSessions: [],
      readinessEntries: [],
      exerciseDefinitions: [
        { key: 'elevacao_lateral', primaryMuscleGroup: 'ombros', type: 'isolation' },
        { key: 'triceps_corda', primaryMuscleGroup: 'triceps', type: 'isolation' },
        { key: 'rosca_direta_barra_w', primaryMuscleGroup: 'biceps', type: 'isolation' },
      ],
      nowMs: NOW_MS,
    });

    const byRegion = new Map(regions.map((r) => [r.region, r]));
    expect(byRegion.get('ombros')!.recoveryPercent).toBeLessThan(100);
    expect(byRegion.get('triceps')!.fatigueScore).toBeGreaterThan(0);
    expect(byRegion.get('triceps')!.recoveryPercent).toBeLessThan(100);
    expect(byRegion.get('biceps')!.fatigueScore).toBeGreaterThan(0);
    expect(byRegion.get('biceps')!.recoveryPercent).toBeLessThan(100);
  });
});
