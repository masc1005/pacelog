import { describe, it, expect } from 'vitest';
import {
  resolveExerciseMovementPattern,
  rankExerciseSubstitutes,
  replaceExerciseInputSchema,
  type SubstituteCatalogExercise,
} from '@pacelog/shared';

const SAMPLE_CATALOG: SubstituteCatalogExercise[] = [
  {
    id: '1',
    key: 'supino_inclinado_maquina',
    name: 'Supino Inclinado Máquina',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros', 'triceps'],
    equipment: 'maquina',
    type: 'compound',
  },
  {
    id: '2',
    key: 'supino_inclinado_halteres',
    name: 'Supino Inclinado com Halteres',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros', 'triceps'],
    equipment: 'halteres',
    type: 'compound',
  },
  {
    id: '3',
    key: 'supino_inclinado_barra',
    name: 'Supino Inclinado com Barra',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros', 'triceps'],
    equipment: 'barra',
    type: 'compound',
  },
  {
    id: '4',
    key: 'supino_reto_halteres',
    name: 'Supino Reto com Halteres',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros', 'triceps'],
    equipment: 'halteres',
    type: 'compound',
  },
  {
    id: '5',
    key: 'crucifixo_maquina',
    name: 'Crucifixo Máquina (Peck Deck)',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros'],
    equipment: 'maquina',
    type: 'isolation',
  },
  {
    id: '6',
    key: 'crossover_polia_alta',
    name: 'Crossover Polia Alta',
    primaryMuscleGroup: 'peito',
    secondaryMuscleGroups: ['ombros'],
    equipment: 'cabo',
    type: 'isolation',
  },
  {
    id: '7',
    key: 'puxada_frente_polia',
    name: 'Puxada Frente na Polia',
    primaryMuscleGroup: 'costas',
    secondaryMuscleGroups: ['biceps'],
    equipment: 'cabo',
    type: 'compound',
  },
];

describe('Engine Determinística de Substituição de Exercícios', () => {
  it('resolve padrão biomecânico para chaves do sistema e heurística para exercícios customizados', () => {
    expect(resolveExerciseMovementPattern({ key: 'supino_inclinado_maquina' })).toBe(
      'horizontal_press_incline'
    );
    expect(resolveExerciseMovementPattern({ key: 'leg_press_45' })).toBe('quad_leg_press');
    expect(
      resolveExerciseMovementPattern({
        key: 'custom_supino_inclinado_convergente',
        name: 'Supino Inclinado Convergente',
        primaryMuscleGroup: 'peito',
      })
    ).toBe('horizontal_press_incline');
    expect(
      resolveExerciseMovementPattern({
        key: 'custom_puxada_aberta',
        name: 'Puxada Aberta Pegada Neutra',
        primaryMuscleGroup: 'costas',
      })
    ).toBe('vertical_pull');
  });

  it('prioriza equivalentes diretos com equipamento diferente e histórico prévio do atleta', () => {
    const lastPerf = new Map([
      ['supino_inclinado_halteres', { load: 30, loadUnit: 'kg' as const, reps: 10 }],
    ]);

    const ranked = rankExerciseSubstitutes({
      source: {
        key: 'supino_inclinado_maquina',
        name: 'Supino Inclinado Máquina',
        primaryMuscleGroup: 'peito',
        equipment: 'maquina',
      },
      catalog: SAMPLE_CATALOG,
      lastPerformanceByKey: lastPerf,
      strictAvoidEquipment: true,
    });

    // Não retorna o próprio exercício, nem de outro músculo, nem outra máquina (strictAvoidEquipment)
    expect(ranked.some((c) => c.exercise.key === 'supino_inclinado_maquina')).toBe(false);
    expect(ranked.some((c) => c.exercise.key === 'puxada_frente_polia')).toBe(false);
    expect(ranked.some((c) => c.exercise.equipment === 'maquina')).toBe(false);

    // Topo deve ser Supino Inclinado com Halteres (direct + outro equip + compound + histórico)
    expect(ranked[0].exercise.key).toBe('supino_inclinado_halteres');
    expect(ranked[0].matchTier).toBe('direct');
    expect(ranked[0].lastPerformance).toEqual({ load: 30, loadUnit: 'kg', reps: 10 });

    // Segundo deve ser Supino Inclinado com Barra (direct)
    expect(ranked[1].exercise.key).toBe('supino_inclinado_barra');
    expect(ranked[1].matchTier).toBe('direct');

    // Terceiro deve ser Supino Reto com Halteres (related pattern, same_muscle)
    expect(ranked[2].exercise.key).toBe('supino_reto_halteres');
    expect(ranked[2].matchTier).toBe('same_muscle');
  });

  it('exclui exercícios já presentes na sessão ativa via excludeKeys', () => {
    const ranked = rankExerciseSubstitutes({
      source: {
        key: 'supino_inclinado_maquina',
        primaryMuscleGroup: 'peito',
        equipment: 'maquina',
      },
      catalog: SAMPLE_CATALOG,
      excludeKeys: ['supino_inclinado_halteres'],
    });

    expect(ranked.some((c) => c.exercise.key === 'supino_inclinado_halteres')).toBe(false);
    expect(ranked[0].exercise.key).toBe('supino_inclinado_barra');
  });

  it('sinaliza e desprioriza candidatos com conflito de lesão ativa', () => {
    const ranked = rankExerciseSubstitutes({
      source: {
        key: 'supino_inclinado_maquina',
        primaryMuscleGroup: 'peito',
        equipment: 'maquina',
      },
      catalog: SAMPLE_CATALOG,
      blockedMuscleGroups: new Set(['triceps']),
    });

    const withTriceps = ranked.find((c) => c.exercise.key === 'supino_inclinado_halteres');
    const withoutTriceps = ranked.find((c) => c.exercise.key === 'crossover_polia_alta');

    expect(withTriceps?.hasInjuryConflict).toBe(true);
    expect(withoutTriceps?.hasInjuryConflict).toBe(false);
    // Sem conflito de lesão deve aparecer antes dos que têm conflito
    expect(ranked.indexOf(withoutTriceps!)).toBeLessThan(ranked.indexOf(withTriceps!));
  });

  it('valida payload de replaceExerciseInputSchema corretamente', () => {
    const parsed = replaceExerciseInputSchema.parse({
      operationId: '11111111-1111-4111-8111-111111111111',
      newExerciseKey: 'supino_inclinado_halteres',
      newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
      primaryMuscleGroup: 'peito',
      equipment: 'halteres',
      reason: 'equipment_busy',
    });

    expect(parsed.newExerciseKey).toBe('supino_inclinado_halteres');
    expect(parsed.reason).toBe('equipment_busy');
  });
});
