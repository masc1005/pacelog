import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  addExerciseInputSchema,
  addSetInputSchema,
  type ActiveStrengthSession,
} from '@pacelog/shared';
import { createStrengthMutationController } from './useStrengthMutations';
import { normalizeActiveSession } from './useActiveStrengthSession';
import { strengthApi } from '../../../services/strength.api';

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    addExercise: vi.fn(),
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeBaseSession(): ActiveStrengthSession {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    userId: '22222222-2222-4222-8222-222222222222',
    sportKey: 'strength',
    status: 'active',
    startedAt: '2026-04-12T12:00:00.000Z',
    totalPausedSeconds: 0,
    lastActivityAt: '2026-04-12T12:00:00.000Z',
    clientVersion: 1,
    createdAt: '2026-04-12T12:00:00.000Z',
    updatedAt: '2026-04-12T12:00:00.000Z',
    exercises: [],
  };
}

describe('Strength Mutations & Session Normalization (Regression)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('usa UUIDs válidos (nunca temp_*) e serializa cliques rápidos em addExercise -> addSet -> completeSet sem VALIDATION_ERROR', async () => {
    const callOrder: string[] = [];
    let resolveAddExercise!: (value: ActiveStrengthSession) => void;

    vi.mocked(strengthApi.addExercise).mockImplementation(
      (_sessionId, input) =>
        new Promise<ActiveStrengthSession>((resolve) => {
          const parsed = addExerciseInputSchema.safeParse(input);
          expect(parsed.success).toBe(true);
          expect(input.id).toMatch(UUID_REGEX);
          callOrder.push(`addExercise:${input.id}`);
          resolveAddExercise = (val) => resolve(val);
        })
    );

    vi.mocked(strengthApi.addSet).mockImplementation(async (_sessionId, input) => {
      const parsed = addSetInputSchema.safeParse(input);
      expect(parsed.success).toBe(true);
      expect(input.exerciseId).toMatch(UUID_REGEX);
      expect(input.id).toMatch(UUID_REGEX);
      callOrder.push(`addSet:${input.exerciseId}:${input.id}:${input.type}`);

      return {
        ...makeBaseSession(),
        exercises: [
          {
            id: input.exerciseId,
            exerciseKey: 'bicycle_crunch',
            exerciseNameSnapshot: 'Abdominal Bicicleta',
            primaryMuscleGroup: 'abdomen',
            order: 0,
            sets: [
              {
                id: input.id!,
                setNumber: 1,
                status: 'planned',
                type: input.type ?? 'warmup',
                loadUnit: 'kg',
              },
            ],
          },
        ],
      };
    });

    let currentSession: ActiveStrengthSession | null = makeBaseSession();
    const onError = vi.fn();

    const controller = createStrengthMutationController({
      getSessionId: () => currentSession?.id ?? null,
      getUserId: () => '22222222-2222-4222-8222-222222222222',
      getCurrentSession: () => currentSession,
      onUpdate: (updater) => {
        currentSession = typeof updater === 'function' ? updater(currentSession) : updater;
      },
      onError,
    });

    // 1. Usuário adiciona exercício (requisição de rede fica pendente)
    const pEx = controller.addExercise({
      exerciseKey: 'bicycle_crunch',
      exerciseNameSnapshot: 'Abdominal Bicicleta',
      primaryMuscleGroup: 'abdomen',
    });

    // UI otimista já exibe o exercício com UUID v4 real
    const optimisticExercise = currentSession?.exercises[0];
    expect(optimisticExercise).toBeDefined();
    expect(optimisticExercise!.id).toMatch(UUID_REGEX);
    expect(optimisticExercise!.id.startsWith('temp_')).toBe(false);

    // 2. Usuário clica imediatamente em "+ AQUECIMENTO" enquanto POST /exercises ainda está em voo
    const pSet = controller.addSet({
      exerciseId: optimisticExercise!.id,
      type: 'warmup',
      loadUnit: 'kg',
    });

    expect(currentSession?.exercises[0]?.sets[0]?.type).toBe('warmup');
    expect(currentSession?.exercises[0]?.sets[0]?.id).toMatch(UUID_REGEX);
    expect(strengthApi.addSet).not.toHaveBeenCalled();

    // Avança microtasks da fila FIFO para iniciar a chamada de addExercise
    await Promise.resolve();
    await Promise.resolve();
    expect(strengthApi.addExercise).toHaveBeenCalledTimes(1);
    expect(strengthApi.addSet).not.toHaveBeenCalled();

    // 3. Mesmo se o servidor retornar um UUID distinto, o idMap traduz automaticamente para a fila pendente
    const serverExerciseId = '33333333-3333-4333-8333-333333333333';
    resolveAddExercise({
      ...makeBaseSession(),
      exercises: [
        {
          id: serverExerciseId,
          exerciseKey: 'bicycle_crunch',
          exerciseNameSnapshot: 'Abdominal Bicicleta',
          primaryMuscleGroup: 'abdomen',
          order: 0,
          sets: [],
        },
      ],
    });

    await Promise.all([pEx, pSet]);

    expect(onError).not.toHaveBeenCalled();
    expect(callOrder[0]).toBe(`addExercise:${optimisticExercise!.id}`);
    expect(callOrder[1]).toContain(`addSet:${serverExerciseId}:`);
    expect(callOrder[1]).toContain(':warmup');
  });

  it('cancel deve limpar a sessão ativa para null e normalizeActiveSession deve descartar sessões encerradas', async () => {
    vi.mocked(strengthApi.cancelSession).mockResolvedValue({
      ...makeBaseSession(),
      status: 'cancelled' as any,
    });

    let currentSession: ActiveStrengthSession | null = makeBaseSession();
    const controller = createStrengthMutationController({
      getSessionId: () => currentSession?.id ?? null,
      getUserId: () => '22222222-2222-4222-8222-222222222222',
      getCurrentSession: () => currentSession,
      onUpdate: (updater) => {
        const next = typeof updater === 'function' ? updater(currentSession) : updater;
        currentSession = normalizeActiveSession(next);
      },
    });

    await controller.cancel();
    expect(currentSession).toBeNull();
    expect(normalizeActiveSession({ status: 'cancelled' })).toBeNull();
    expect(normalizeActiveSession({ status: 'completed' })).toBeNull();
    expect(normalizeActiveSession(makeBaseSession())?.id).toBe(makeBaseSession().id);
  });
});
