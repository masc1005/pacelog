import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ActiveStrengthSession, StrengthExerciseEntry } from '@pacelog/shared';
import { ExerciseEntryCard } from './ExerciseEntryCard';
import { replaceExerciseLocally } from '../utils/strengthOptimistic.utils';
import { createStrengthMutationController } from '../hooks/useStrengthMutations';
import { strengthApi } from '../../../services/strength.api';

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    addExercise: vi.fn(),
    patchExercise: vi.fn(),
    replaceExercise: vi.fn(),
    removeExercise: vi.fn(),
    addSet: vi.fn(),
    completeSet: vi.fn(),
    editSet: vi.fn(),
    removeSet: vi.fn(),
    pauseSession: vi.fn(),
    resumeSession: vi.fn(),
    finishSession: vi.fn(),
    patchSession: vi.fn(),
    cancelSession: vi.fn(),
    getActiveSession: vi.fn(),
  },
}));

function makeActiveSession(): ActiveStrengthSession {
  return {
    id: 'session-1',
    userId: 'user-1',
    sportKey: 'strength',
    status: 'active',
    startedAt: '2026-12-30T10:00:00.000Z',
    totalPausedSeconds: 0,
    lastActivityAt: '2026-12-30T10:00:00.000Z',
    clientVersion: 1,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    exercises: [
      {
        id: 'ex-1',
        exerciseKey: 'supino_inclinado_maquina',
        exerciseNameSnapshot: 'Supino Inclinado Máquina',
        primaryMuscleGroup: 'peito',
        equipment: 'maquina',
        order: 0,
        role: 'primary',
        sets: [
          {
            id: 'set-1',
            setNumber: 1,
            status: 'completed',
            type: 'warmup',
            reps: 15,
            load: 30,
            loadUnit: 'kg',
            restSeconds: 60,
            completedAt: '2026-12-30T10:05:00.000Z',
          },
          {
            id: 'set-2',
            setNumber: 2,
            status: 'completed',
            type: 'working',
            reps: 10,
            load: 70,
            loadUnit: 'kg',
            rpe: 9,
            restSeconds: 120,
            completedAt: '2026-12-30T10:08:00.000Z',
          },
        ],
      },
    ],
  };
}

describe('Substituição de Exercício — Frontend Optimistic, Controller e UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('replaceExerciseLocally zera todas as séries para planned, preserva estrutura e aplica ghost load preview', () => {
    const initial = makeActiveSession();
    let seq = 0;
    const replaced = replaceExerciseLocally(initial, 'ex-1', {
      newExerciseKey: 'supino_inclinado_halteres',
      newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
      primaryMuscleGroup: 'peito',
      equipment: 'halteres',
      reason: 'equipment_busy',
      previewLastPerformance: { load: 28, loadUnit: 'kg', reps: 10 },
      generateSetId: () => `new-set-${++seq}`,
    });

    const ex = replaced.exercises[0];
    expect(ex.id).toBe('ex-1');
    expect(ex.order).toBe(0);
    expect(ex.exerciseKey).toBe('supino_inclinado_halteres');
    expect(ex.substitutedFrom).toEqual({
      exerciseKey: 'supino_inclinado_maquina',
      exerciseNameSnapshot: 'Supino Inclinado Máquina',
      reason: 'equipment_busy',
    });
    expect(ex.sets).toHaveLength(2);
    expect(ex.sets[0]).toMatchObject({
      id: 'new-set-1',
      status: 'planned',
      type: 'warmup',
      load: undefined,
      restSeconds: 60,
    });
    expect(ex.sets[1]).toMatchObject({
      id: 'new-set-2',
      status: 'planned',
      type: 'working',
      load: 28,
      reps: 10,
      restSeconds: 120,
    });
    expect(ex.sets[1].rpe).toBeUndefined();
    expect(ex.sets[1].completedAt).toBeUndefined();

    // Reverter para o original limpa substitutedFrom
    const reverted = replaceExerciseLocally(replaced, 'ex-1', {
      newExerciseKey: 'supino_inclinado_maquina',
      newExerciseNameSnapshot: 'Supino Inclinado Máquina',
      generateSetId: () => `rev-set-${++seq}`,
    });
    expect(reverted.exercises[0].substitutedFrom).toBeUndefined();
  });

  it('createStrengthMutationController.replaceExercise aplica otimismo e reconcilia resposta do servidor', async () => {
    let current: ActiveStrengthSession | null = makeActiveSession();
    const serverResponse: ActiveStrengthSession = {
      ...current,
      clientVersion: 2,
      exercises: [
        {
          ...current.exercises[0],
          exerciseKey: 'supino_inclinado_halteres',
          exerciseNameSnapshot: 'Supino Inclinado com Halteres',
          equipment: 'halteres',
          substitutedFrom: {
            exerciseKey: 'supino_inclinado_maquina',
            exerciseNameSnapshot: 'Supino Inclinado Máquina',
            reason: 'equipment_busy',
          },
          sets: [
            {
              id: 'server-set-1',
              setNumber: 1,
              status: 'planned',
              type: 'warmup',
              reps: 15,
              loadUnit: 'kg',
              restSeconds: 60,
            },
            {
              id: 'server-set-2',
              setNumber: 2,
              status: 'planned',
              type: 'working',
              reps: 10,
              load: 32,
              loadUnit: 'kg',
              restSeconds: 120,
            },
          ],
        },
      ],
    };

    vi.mocked(strengthApi.replaceExercise).mockResolvedValueOnce(serverResponse);

    const controller = createStrengthMutationController({
      getSessionId: () => current?.id ?? null,
      getUserId: () => 'user-1',
      getCurrentSession: () => current,
      onUpdate: (updater) => {
        current = typeof updater === 'function' ? updater(current) : updater;
      },
    });

    await controller.replaceExercise(
      'ex-1',
      {
        newExerciseKey: 'supino_inclinado_halteres',
        newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
        primaryMuscleGroup: 'peito',
        equipment: 'halteres',
        reason: 'equipment_busy',
      },
      { load: 28, loadUnit: 'kg', reps: 10 }
    );

    expect(strengthApi.replaceExercise).toHaveBeenCalledTimes(1);
    expect(strengthApi.replaceExercise).toHaveBeenCalledWith(
      'session-1',
      'ex-1',
      expect.objectContaining({
        newExerciseKey: 'supino_inclinado_halteres',
        reason: 'equipment_busy',
        operationId: expect.any(String),
      })
    );
    expect(current?.exercises[0].sets[1].id).toBe('server-set-2');
    expect(current?.exercises[0].sets[1].load).toBe(32);
  });

  it('ExerciseEntryCard exibe badge discreto de rastreabilidade quando exercício foi substituído', () => {
    const substitutedExercise: StrengthExerciseEntry = {
      ...makeActiveSession().exercises[0],
      exerciseKey: 'supino_inclinado_halteres',
      exerciseNameSnapshot: 'Supino Inclinado com Halteres',
      substitutedFrom: {
        exerciseKey: 'supino_inclinado_maquina',
        exerciseNameSnapshot: 'Supino Inclinado Máquina',
        reason: 'equipment_busy',
      },
    };

    const html = renderToStaticMarkup(
      <ExerciseEntryCard
        exercise={substitutedExercise}
        onAddSet={vi.fn()}
        onCompleteSet={vi.fn()}
        onEditSet={vi.fn()}
        onRemoveSet={vi.fn()}
        onRemoveExercise={vi.fn()}
        onSubstituteExercise={vi.fn()}
      />
    );

    expect(html).toContain('Supino Inclinado com Halteres');
    expect(html).toContain('Substituiu: Supino Inclinado Máquina');
  });
});
