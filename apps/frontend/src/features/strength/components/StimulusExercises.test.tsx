import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ActiveStrengthSession, CompletedStrengthSession, StrengthExerciseEntry } from '@pacelog/shared';
import { ExerciseSearch } from './ExerciseSearch';
import { ExerciseEntryCard } from './ExerciseEntryCard';
import { SessionSummary } from './SessionSummary';
import { createStrengthMutationController } from '../hooks/useStrengthMutations';
import { strengthApi } from '../../../services/strength.api';

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    addExercise: vi.fn(),
    patchExercise: vi.fn(),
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
    createRoutine: vi.fn(),
    searchExercises: vi.fn().mockResolvedValue({ items: [] }),
  },
}));

vi.mock('../services/exerciseCache.service', () => ({
  getExerciseLibrary: vi.fn().mockResolvedValue([]),
  searchCachedExercises: vi.fn().mockReturnValue([]),
}));

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../../../hooks/useSettings', () => ({
  useSettings: () => ({
    formatWeight: (v: number) => `${Math.round(v)} kg`,
    formatTime: () => '18:00',
  }),
}));

function makeCompletedSession(withStimulus: boolean): CompletedStrengthSession {
  const exercises: StrengthExerciseEntry[] = [
    {
      id: 'ex-primary-1',
      exerciseKey: 'desenvolvimento_halteres',
      exerciseNameSnapshot: 'Desenvolvimento com Halteres',
      primaryMuscleGroup: 'ombros',
      order: 0,
      role: 'primary',
      sets: [
        {
          id: 's1',
          setNumber: 1,
          status: 'completed',
          type: 'working',
          reps: 10,
          load: 40,
          loadUnit: 'kg',
        },
      ],
    },
  ];

  if (withStimulus) {
    exercises.push({
      id: 'ex-stim-1',
      exerciseKey: 'triceps_corda',
      exerciseNameSnapshot: 'Tríceps Corda',
      primaryMuscleGroup: 'triceps',
      order: 1,
      role: 'stimulus',
      sets: [
        {
          id: 's2',
          setNumber: 1,
          status: 'completed',
          type: 'working',
          reps: 12,
          load: 25,
          loadUnit: 'kg',
        },
      ],
    });
  }

  return {
    id: 'session-1',
    userId: 'user-1',
    sportKey: 'strength',
    status: 'completed',
    startedAt: '2026-12-21T18:00:00.000Z',
    finishedAt: '2026-12-21T18:45:00.000Z',
    durationSeconds: 2700,
    totalPausedSeconds: 0,
    exercises,
    totalSets: exercises.length,
    completedSets: exercises.length,
    totalReps: withStimulus ? 22 : 10,
    totalVolumeKg: withStimulus ? 700 : 400,
    createdAt: '2026-12-21T18:00:00.000Z',
    updatedAt: '2026-12-21T18:45:00.000Z',
  };
}

describe('Exercícios de Estímulo — Frontend Components & Optimistic Mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza o toggle Principal | Estímulo no ExerciseSearch respeitando initialRole', () => {
    const htmlPrimary = renderToStaticMarkup(
      <ExerciseSearch onSelect={vi.fn()} onClose={vi.fn()} initialRole="primary" />
    );
    expect(htmlPrimary).toContain('Principal');
    expect(htmlPrimary).toContain('Estímulo');
    expect(htmlPrimary).toContain('Adicionar Exercício');

    const htmlStimulus = renderToStaticMarkup(
      <ExerciseSearch onSelect={vi.fn()} onClose={vi.fn()} initialRole="stimulus" />
    );
    expect(htmlStimulus).toContain('Adicionar Estímulo');
  });

  it('exibe a pílula ESTÍMULO no ExerciseEntryCard apenas quando role === stimulus', () => {
    const baseExercise: StrengthExerciseEntry = {
      id: 'ex-1',
      exerciseKey: 'triceps_corda',
      exerciseNameSnapshot: 'Tríceps Corda',
      primaryMuscleGroup: 'triceps',
      order: 0,
      role: 'stimulus',
      sets: [],
    };

    const stimulusHtml = renderToStaticMarkup(
      <ExerciseEntryCard
        exercise={baseExercise}
        onAddSet={vi.fn()}
        onCompleteSet={vi.fn()}
        onEditSet={vi.fn()}
        onRemoveSet={vi.fn()}
        onRemoveExercise={vi.fn()}
        onToggleRole={vi.fn()}
      />
    );
    expect(stimulusHtml).toContain('ESTÍMULO');

    const primaryHtml = renderToStaticMarkup(
      <ExerciseEntryCard
        exercise={{ ...baseExercise, role: 'primary' }}
        onAddSet={vi.fn()}
        onCompleteSet={vi.fn()}
        onEditSet={vi.fn()}
        onRemoveSet={vi.fn()}
        onRemoveExercise={vi.fn()}
        onToggleRole={vi.fn()}
      />
    );
    expect(primaryHtml).not.toContain('ESTÍMULO');
  });

  it('renderiza a seção Estímulos Complementares e breakdown de volume no SessionSummary quando houver estímulos', () => {
    const htmlWithStimulus = renderToStaticMarkup(
      <SessionSummary
        session={makeCompletedSession(true)}
        onSave={vi.fn()}
        onEdit={vi.fn()}
      />
    );
    expect(htmlWithStimulus).toContain('Estímulos Complementares');
    expect(htmlWithStimulus).toContain('Foco principal:');
    expect(htmlWithStimulus).toContain('400 kg');
    expect(htmlWithStimulus).toContain('300 kg');

    const htmlWithoutStimulus = renderToStaticMarkup(
      <SessionSummary
        session={makeCompletedSession(false)}
        onSave={vi.fn()}
        onEdit={vi.fn()}
      />
    );
    expect(htmlWithoutStimulus).not.toContain('Estímulos Complementares');
    expect(htmlWithoutStimulus).not.toContain('Foco principal:');
  });

  it('alterna primary <-> stimulus de forma otimista via controller.patchExercise', async () => {
    let currentSession: ActiveStrengthSession | null = {
      id: '11111111-1111-4111-8111-111111111111',
      userId: '22222222-2222-4222-8222-222222222222',
      sportKey: 'strength',
      status: 'active',
      startedAt: '2026-12-21T18:00:00.000Z',
      totalPausedSeconds: 0,
      lastActivityAt: '2026-12-21T18:00:00.000Z',
      clientVersion: 1,
      createdAt: '2026-12-21T18:00:00.000Z',
      updatedAt: '2026-12-21T18:00:00.000Z',
      exercises: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          exerciseKey: 'triceps_corda',
          exerciseNameSnapshot: 'Tríceps Corda',
          primaryMuscleGroup: 'triceps',
          order: 0,
          role: 'primary',
          sets: [],
        },
      ],
    };

    vi.mocked(strengthApi.patchExercise).mockImplementation(async (_sid, _eid, input) => ({
      ...currentSession!,
      exercises: currentSession!.exercises.map((e) => ({
        ...e,
        role: input.role ?? e.role,
      })),
    }));

    const controller = createStrengthMutationController({
      getSessionId: () => currentSession?.id ?? null,
      getUserId: () => currentSession?.userId ?? null,
      getCurrentSession: () => currentSession,
      onUpdate: (updater) => {
        currentSession = typeof updater === 'function' ? updater(currentSession) : updater;
      },
    });

    const promise = controller.patchExercise('33333333-3333-4333-8333-333333333333', {
      role: 'stimulus',
    });

    // Atualização otimista imediata antes da resposta da API
    expect(currentSession?.exercises[0].role).toBe('stimulus');

    await promise;
    expect(strengthApi.patchExercise).toHaveBeenCalledWith(
      '11111111-1111-4111-8111-111111111111',
      '33333333-3333-4333-8333-333333333333',
      { role: 'stimulus' }
    );
    expect(currentSession?.exercises[0].role).toBe('stimulus');
  });
});
