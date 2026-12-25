import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  addExerciseInputSchema,
  addSetInputSchema,
  editSetInputSchema,
  type ActiveStrengthSession,
} from '@pacelog/shared';
import { createStrengthMutationController } from './useStrengthMutations';
import {
  normalizeActiveSession,
  fetchActiveSessionFromServer,
  bumpStrengthMutationVersion,
  __resetActiveStrengthSessionStoreForTests,
} from './useActiveStrengthSession';
import { parsePositiveReps, parseNonNegativeLoad } from '../components/SetRow';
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

  it('cliques rápidos em 3 checks seguidos atualizam em 0 ms sem sobrescrever estado local e sem re-fetch GET', async () => {
    const exId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const setIds = [
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
    ];

    let currentSession: ActiveStrengthSession | null = {
      ...makeBaseSession(),
      exercises: [
        {
          id: exId,
          exerciseKey: 'supino_reto',
          exerciseNameSnapshot: 'Supino Reto',
          primaryMuscleGroup: 'peito',
          order: 0,
          sets: setIds.map((id, i) => ({
            id,
            setNumber: i + 1,
            status: 'planned',
            type: 'working',
            reps: 10,
            load: 80,
            loadUnit: 'kg',
          })),
        },
      ],
    };

    const resolvers: Array<() => void> = [];
    vi.mocked(strengthApi.completeSet).mockImplementation(
      (_sessionId, input) =>
        new Promise<ActiveStrengthSession>((resolve) => {
          resolvers.push(() => {
            // Simula servidor retornando apenas a série atual marcada (sem as próximas da fila)
            resolve({
              ...makeBaseSession(),
              exercises: [
                {
                  id: exId,
                  exerciseKey: 'supino_reto',
                  exerciseNameSnapshot: 'Supino Reto',
                  primaryMuscleGroup: 'peito',
                  order: 0,
                  sets: setIds.map((id, i) => ({
                    id,
                    setNumber: i + 1,
                    status: id === input.setId ? 'completed' : 'planned',
                    type: 'working',
                    reps: 10,
                    load: 80,
                    loadUnit: 'kg',
                  })),
                },
              ],
            });
          });
        })
    );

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

    // Dispara 3 checks consecutivos antes de qualquer resposta voltar
    const p1 = controller.completeSet({ exerciseId: exId, setId: setIds[0], reps: 10, load: 80 });
    const p2 = controller.completeSet({ exerciseId: exId, setId: setIds[1], reps: 10, load: 80 });
    const p3 = controller.completeSet({ exerciseId: exId, setId: setIds[2], reps: 10, load: 80 });

    // Estado otimista já reflete os 3 checks no mesmo frame (0 ms)
    expect(currentSession?.exercises[0].sets.map((s) => s.status)).toEqual([
      'completed',
      'completed',
      'completed',
    ]);

    // Resolve cada requisição sequencialmente na fila
    for (let i = 0; i < 3; i++) {
      await Promise.resolve();
      await Promise.resolve();
      resolvers[i]();
      await Promise.resolve();
      await Promise.resolve();
    }
    await Promise.all([p1, p2, p3]);

    // Nenhum check foi desmarcado e nenhum GET /active foi disparado
    expect(currentSession?.exercises[0].sets.map((s) => s.status)).toEqual([
      'completed',
      'completed',
      'completed',
    ]);
    expect(strengthApi.getActiveSession).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('undo de check (status: planned) valida no Zod, limpa completedAt e coalescing agrupa editSets rápidos da mesma série', async () => {
    expect(editSetInputSchema.safeParse({ status: 'planned' }).success).toBe(true);

    const exId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const setId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

    let currentSession: ActiveStrengthSession | null = {
      ...makeBaseSession(),
      exercises: [
        {
          id: exId,
          exerciseKey: 'rosca_direta',
          exerciseNameSnapshot: 'Rosca Direta',
          primaryMuscleGroup: 'biceps',
          order: 0,
          sets: [
            {
              id: setId,
              setNumber: 1,
              status: 'planned',
              type: 'warmup',
              reps: 12,
              load: 30,
              loadUnit: 'kg',
            },
          ],
        },
      ],
    };

    let releaseFirstComplete!: () => void;
    vi.mocked(strengthApi.completeSet).mockImplementation(
      () =>
        new Promise<ActiveStrengthSession>((resolve) => {
          releaseFirstComplete = () => resolve(currentSession!);
        })
    );
    vi.mocked(strengthApi.editSet).mockImplementation(async () => currentSession!);

    const controller = createStrengthMutationController({
      getSessionId: () => currentSession?.id ?? null,
      getUserId: () => '22222222-2222-4222-8222-222222222222',
      getCurrentSession: () => currentSession,
      onUpdate: (updater) => {
        currentSession = typeof updater === 'function' ? updater(currentSession) : updater;
      },
    });

    // 1. Check inicial em voo
    const pComplete = controller.completeSet({ exerciseId: exId, setId, reps: 12, load: 30 });
    expect(currentSession?.exercises[0].sets[0].status).toBe('completed');
    expect(currentSession?.exercises[0].sets[0].completedAt).toBeDefined();

    // 2. Enquanto completeSet está em voo, usuário desfaz o check e alterna AQ -> PR -> VL
    const pUndo = controller.editSet(exId, setId, { status: 'planned' });
    const pType1 = controller.editSet(exId, setId, { type: 'prep' });
    const pType2 = controller.editSet(exId, setId, { type: 'working' });

    expect(currentSession?.exercises[0].sets[0].status).toBe('planned');
    expect(currentSession?.exercises[0].sets[0].completedAt).toBeUndefined();
    expect(currentSession?.exercises[0].sets[0].type).toBe('working');

    await Promise.resolve();
    await Promise.resolve();
    releaseFirstComplete();
    await Promise.all([pComplete, pUndo, pType1, pType2]);

    // Os 3 editSet rápidos foram coalescidos em 1 único PATCH com o estado final combinado
    expect(strengthApi.editSet).toHaveBeenCalledTimes(1);
    expect(strengthApi.editSet).toHaveBeenCalledWith(
      currentSession!.id,
      exId,
      setId,
      { status: 'planned', type: 'working' }
    );
  });

  it('erro no 1º clique da fila NÃO derruba o 2º clique em andamento e só ressincroniza ao drenar a fila', async () => {
    const exId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const set1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
    const set2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

    let currentSession: ActiveStrengthSession | null = {
      ...makeBaseSession(),
      exercises: [
        {
          id: exId,
          exerciseKey: 'leg_press',
          exerciseNameSnapshot: 'Leg Press',
          primaryMuscleGroup: 'quadriceps',
          order: 0,
          sets: [
            { id: set1, setNumber: 1, status: 'planned', type: 'working', reps: 10, load: 180, loadUnit: 'kg' },
            { id: set2, setNumber: 2, status: 'planned', type: 'working', reps: 10, load: 180, loadUnit: 'kg' },
          ],
        },
      ],
    };

    let rejectFirst!: (err: Error) => void;
    let resolveSecond!: (val: ActiveStrengthSession) => void;
    let callIdx = 0;

    vi.mocked(strengthApi.completeSet).mockImplementation(
      () =>
        new Promise<ActiveStrengthSession>((resolve, reject) => {
          callIdx += 1;
          if (callIdx === 1) {
            rejectFirst = reject;
          } else {
            resolveSecond = resolve;
          }
        })
    );

    const serverTruthAfterDrain: ActiveStrengthSession = {
      ...makeBaseSession(),
      exercises: [
        {
          id: exId,
          exerciseKey: 'leg_press',
          exerciseNameSnapshot: 'Leg Press',
          primaryMuscleGroup: 'quadriceps',
          order: 0,
          sets: [
            { id: set1, setNumber: 1, status: 'planned', type: 'working', reps: 10, load: 180, loadUnit: 'kg' },
            { id: set2, setNumber: 2, status: 'completed', type: 'working', reps: 10, load: 180, loadUnit: 'kg' },
          ],
        },
      ],
    };
    vi.mocked(strengthApi.getActiveSession).mockResolvedValue(serverTruthAfterDrain);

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

    const p1 = controller.completeSet({ exerciseId: exId, setId: set1, reps: 10, load: 180 });
    const p2 = controller.completeSet({ exerciseId: exId, setId: set2, reps: 10, load: 180 });

    await Promise.resolve();
    await Promise.resolve();
    rejectFirst(new Error('Timeout temporário'));
    await p1;

    // Ainda há p2 na fila: NÃO deve ter chamado getActiveSession ainda, nem apagado set2
    expect(strengthApi.getActiveSession).not.toHaveBeenCalled();
    expect(currentSession?.exercises[0].sets[1].status).toBe('completed');

    await Promise.resolve();
    await Promise.resolve();
    resolveSecond(serverTruthAfterDrain);
    await p2;

    // Agora que a fila drenou, ressincronizou 1 única vez preservando set2 concluída e set1 revertida
    expect(strengthApi.getActiveSession).toHaveBeenCalledTimes(1);
    expect(currentSession?.exercises[0].sets.map((s) => s.status)).toEqual([
      'planned',
      'completed',
    ]);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('GET /sessions/active atrasado em trânsito é descartado quando ocorre mutação otimista (mutationVersion)', async () => {
    __resetActiveStrengthSessionStoreForTests();

    let resolveGet!: (val: ActiveStrengthSession) => void;
    vi.mocked(strengthApi.getActiveSession).mockImplementation(
      () =>
        new Promise<ActiveStrengthSession>((resolve) => {
          resolveGet = resolve;
        })
    );

    const staleFromGet = makeBaseSession();
    const getPromise = fetchActiveSessionFromServer();

    // Enquanto o GET está em trânsito, ocorre uma mutação otimista (bump da versão)
    bumpStrengthMutationVersion();
    resolveGet(staleFromGet);

    const result = await getPromise;
    // GET obsoleto não substituiu o estado compartilhado (permanece null, não staleFromGet)
    expect(result).toBeNull();
  });

  it('parsePositiveReps e parseNonNegativeLoad protegem contra zero, vazio e vírgula decimal pt-BR', () => {
    expect(parsePositiveReps('')).toBeUndefined();
    expect(parsePositiveReps('0')).toBeUndefined();
    expect(parsePositiveReps('-3')).toBeUndefined();
    expect(parsePositiveReps('12')).toBe(12);
    expect(parseNonNegativeLoad('')).toBeUndefined();
    expect(parseNonNegativeLoad('0')).toBe(0);
    expect(parseNonNegativeLoad('12,5')).toBe(12.5);
    expect(parseNonNegativeLoad('82.5')).toBe(82.5);
    expect(parseNonNegativeLoad('-5')).toBeUndefined();
  });
});
