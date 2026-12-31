import { useMemo, useRef, useEffect } from 'react';
import { randomUUID } from '../../../lib/utils';
import { strengthApi } from '../../../services/strength.api';
import { ApiError } from '../../../lib/api';
import { enqueueOperation } from '../../../pwa/services/syncQueue.service';
import {
  adjustStrengthPendingMutations,
  bumpStrengthMutationVersion,
} from './useActiveStrengthSession';
import {
  patchSetLocally,
  addSetLocally,
  removeSetLocally,
  addExerciseLocally,
  patchExerciseLocally,
  replaceExerciseLocally,
  removeExerciseLocally,
  patchSessionStatusLocally,
} from '../utils/strengthOptimistic.utils';
import type {
  ActiveStrengthSession,
  AddExerciseInput,
  PatchExerciseInput,
  ReplaceExerciseInput,
  ExerciseSubstituteLastPerformance,
  AddSetInput,
  CompleteSetInput,
  EditSetInput,
  FinishSessionInput,
  PatchSessionInput,
  StrengthExerciseEntry,
  StrengthSet,
} from '@pacelog/shared';

export type SessionUpdater =
  | ActiveStrengthSession
  | null
  | ((prev: ActiveStrengthSession | null) => ActiveStrengthSession | null);

function toFriendlyMutationError(err: unknown): Error {
  if (err instanceof ApiError) {
    const detailMsg = (err.details as any)?.message;
    if (typeof detailMsg === 'string' && detailMsg.trim()) {
      return new Error(detailMsg);
    }
    if (err.code === 'VALIDATION_ERROR') {
      return new Error('Não foi possível sincronizar esta ação. Tente novamente.');
    }
    return new Error(err.message);
  }
  return err instanceof Error ? err : new Error(String(err));
}

export interface StrengthMutationControllerDeps {
  getSessionId: () => string | null;
  getUserId: () => string | null | undefined;
  getCurrentSession: () => ActiveStrengthSession | null;
  onUpdate: (updater: SessionUpdater) => void;
  onError?: (err: Error) => void;
}

export function createStrengthMutationController(deps: StrengthMutationControllerDeps) {
  let queue: Promise<unknown> = Promise.resolve();
  let pendingCount = 0;
  let localVersion = 0;
  let needsResyncAfterDrain = false;
  let resyncFallbackSnapshot: ActiveStrengthSession | null = null;
  const idMap = new Map<string, string>();
  const pendingSetEdits = new Map<
    string,
    {
      patch: EditSetInput;
      cancelled: boolean;
      promise: Promise<ActiveStrengthSession | undefined>;
    }
  >();
  let latestOptimisticSession: ActiveStrengthSession | null = deps.getCurrentSession();

  function syncExternalSession(session: ActiveStrengthSession | null) {
    if (pendingCount === 0) {
      latestOptimisticSession = session;
    }
  }

  function applyUpdate(
    updater: SessionUpdater,
    options?: { markMutation?: boolean }
  ) {
    if (options?.markMutation !== false) {
      localVersion += 1;
      bumpStrengthMutationVersion();
    }
    deps.onUpdate((prev) => {
      const base = prev ?? latestOptimisticSession;
      const next = typeof updater === 'function' ? updater(base) : updater;
      latestOptimisticSession = next;
      return next;
    });
  }

  function resolveEntityId(id: string): string {
    let current = id;
    const visited = new Set<string>();
    while (idMap.has(current) && !visited.has(current)) {
      visited.add(current);
      current = idMap.get(current)!;
    }
    return current;
  }

  async function resyncFromServer(
    versionBeforeResync: number,
    fallback: ActiveStrengthSession | null
  ) {
    try {
      const fresh = await strengthApi.getActiveSession();
      // Se o usuário clicou novamente enquanto o resync estava em voo, nunca sobrescrever
      if (localVersion !== versionBeforeResync || pendingCount > 0) {
        return;
      }
      applyUpdate(fresh, { markMutation: false });
    } catch {
      if (localVersion === versionBeforeResync && pendingCount === 0 && fallback) {
        applyUpdate(fallback, { markMutation: false });
      }
    }
  }

  function enqueueMutation<T>(
    task: () => Promise<T>,
    options?: {
      applyServerSession?: (result: T) => ActiveStrengthSession | null | undefined;
      fallbackSnapshot?: ActiveStrengthSession | null;
    }
  ): Promise<T | undefined> {
    const versionAtEnqueue = localVersion;
    pendingCount += 1;
    adjustStrengthPendingMutations(1);

    const run = queue
      .catch(() => undefined)
      .then(async () => {
        let taskFailed = false;
        let result: T | undefined;
        try {
          result = await task();
        } catch (err) {
          taskFailed = true;
          needsResyncAfterDrain = true;
          if (!resyncFallbackSnapshot && options?.fallbackSnapshot) {
            resyncFallbackSnapshot = options.fallbackSnapshot;
          }
          deps.onError?.(toFriendlyMutationError(err));
        } finally {
          pendingCount = Math.max(0, pendingCount - 1);
          adjustStrengthPendingMutations(-1);
        }

        if (pendingCount === 0) {
          if (needsResyncAfterDrain) {
            const fallback = resyncFallbackSnapshot;
            needsResyncAfterDrain = false;
            resyncFallbackSnapshot = null;
            await resyncFromServer(localVersion, fallback);
          } else if (
            !taskFailed &&
            result !== undefined &&
            options?.applyServerSession &&
            localVersion === versionAtEnqueue
          ) {
            const serverSession = options.applyServerSession(result);
            if (serverSession !== undefined) {
              applyUpdate(serverSession, { markMutation: false });
            }
          }
        }

        return result;
      });

    queue = run;
    return run;
  }

  async function pause() {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    if (snapshot) {
      applyUpdate((prev) => (prev ? patchSessionStatusLocally(prev, 'paused') : prev));
    }

    await enqueueMutation(() => strengthApi.pauseSession(sessionId), {
      applyServerSession: (updated) => updated,
      fallbackSnapshot: snapshot,
    });
  }

  async function resume() {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    if (snapshot) {
      applyUpdate((prev) => (prev ? patchSessionStatusLocally(prev, 'active') : prev));
    }

    await enqueueMutation(() => strengthApi.resumeSession(sessionId), {
      applyServerSession: (updated) => updated,
      fallbackSnapshot: snapshot,
    });
  }

  async function addExercise(input: Omit<AddExerciseInput, 'operationId'>) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();
    const operationId = randomUUID();
    const optimisticId = input.id ?? randomUUID();

    const optimisticExercise: StrengthExerciseEntry = {
      id: optimisticId,
      exerciseKey: input.exerciseKey,
      exerciseNameSnapshot: input.exerciseNameSnapshot,
      primaryMuscleGroup: input.primaryMuscleGroup,
      equipment: input.equipment,
      order: snapshot ? snapshot.exercises.length : 0,
      role: input.role ?? 'primary',
      stimulusGoal: input.stimulusGoal,
      sets: [],
    };

    applyUpdate((prev) => (prev ? addExerciseLocally(prev, optimisticExercise) : prev));

    await enqueueMutation(
      async () => {
        const knownIdsBefore = new Set(
          (snapshot?.exercises ?? []).map((e) => resolveEntityId(e.id))
        );
        const updated = await strengthApi.addExercise(sessionId, {
          ...input,
          id: optimisticId,
          operationId,
        });

        const exactMatch = updated.exercises.find((e) => e.id === optimisticId);
        if (!exactMatch) {
          const createdOnServer = [...updated.exercises]
            .reverse()
            .find((e) => e.exerciseKey === input.exerciseKey && !knownIdsBefore.has(e.id));
          if (createdOnServer) {
            idMap.set(optimisticId, createdOnServer.id);
          }
        }
        return updated;
      },
      {
        applyServerSession: (updated) => updated,
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function patchExercise(exerciseId: string, input: PatchExerciseInput) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    const localChanges: Partial<StrengthExerciseEntry> = {};
    if (input.role !== undefined) {
      localChanges.role = input.role;
      if (input.role === 'primary' && input.stimulusGoal === undefined) {
        localChanges.stimulusGoal = undefined;
      }
    }
    if (input.stimulusGoal !== undefined) {
      localChanges.stimulusGoal = input.stimulusGoal ?? undefined;
    }
    if (input.notes !== undefined) {
      localChanges.notes = input.notes;
    }

    applyUpdate((prev) => (prev ? patchExerciseLocally(prev, exerciseId, localChanges) : prev));

    await enqueueMutation(
      () =>
        strengthApi.patchExercise(sessionId, resolveEntityId(exerciseId), input) as Promise<ActiveStrengthSession>,
      {
        applyServerSession: (updated) => updated,
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function replaceExercise(
    exerciseId: string,
    input: Omit<ReplaceExerciseInput, 'operationId'>,
    previewLastPerformance?: ExerciseSubstituteLastPerformance | null
  ) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();
    const operationId = randomUUID();

    // Cancela qualquer editSet pendente das séries antigas deste exercício
    const prefix = `${exerciseId}:`;
    for (const [key, entry] of pendingSetEdits.entries()) {
      if (key.startsWith(prefix)) {
        entry.cancelled = true;
        pendingSetEdits.delete(key);
      }
    }

    const optimisticSetIds: string[] = [];
    applyUpdate((prev) =>
      prev
        ? replaceExerciseLocally(prev, exerciseId, {
            ...input,
            previewLastPerformance,
            generateSetId: () => {
              const id = randomUUID();
              optimisticSetIds.push(id);
              return id;
            },
          })
        : prev
    );

    await enqueueMutation(
      async () => {
        const resolvedExerciseId = resolveEntityId(exerciseId);
        const updated = await strengthApi.replaceExercise(sessionId, resolvedExerciseId, {
          ...input,
          operationId,
        });

        // Mapeia IDs otimistas das séries zeradas para os UUIDs gerados pelo servidor
        const serverExercise = updated.exercises.find((e) => e.id === resolvedExerciseId);
        if (serverExercise && serverExercise.sets.length === optimisticSetIds.length) {
          optimisticSetIds.forEach((optId, idx) => {
            const serverSet = serverExercise.sets[idx];
            if (serverSet && serverSet.id !== optId) {
              idMap.set(optId, serverSet.id);
            }
          });
        }

        return updated;
      },
      {
        applyServerSession: (updated) => updated,
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function removeExercise(exerciseId: string) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    applyUpdate((prev) => (prev ? removeExerciseLocally(prev, exerciseId) : prev));

    await enqueueMutation(
      () => strengthApi.removeExercise(sessionId, resolveEntityId(exerciseId)),
      {
        applyServerSession: (updated) => updated,
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function addSet(input: Omit<AddSetInput, 'operationId'>) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();
    const operationId = randomUUID();
    const optimisticSetId = input.id ?? randomUUID();

    const targetExercise = snapshot?.exercises.find((e) => e.id === input.exerciseId);
    const nextSetNumber = (targetExercise?.sets.length ?? 0) + 1;

    const optimisticSet: StrengthSet = {
      id: optimisticSetId,
      setNumber: nextSetNumber,
      status: 'planned',
      type: input.type ?? 'working',
      reps: input.reps,
      load: input.load,
      loadUnit: input.loadUnit ?? 'kg',
      restSeconds: input.restSeconds,
      rir: input.rir,
      rpe: input.rpe ?? undefined,
    };

    applyUpdate((prev) => (prev ? addSetLocally(prev, input.exerciseId, optimisticSet) : prev));

    await enqueueMutation(
      async () => {
        const resolvedExerciseId = resolveEntityId(input.exerciseId);
        const knownSetIdsBefore = new Set(
          (targetExercise?.sets ?? []).map((s) => resolveEntityId(s.id))
        );

        const updated = await strengthApi.addSet(sessionId, {
          ...input,
          id: optimisticSetId,
          exerciseId: resolvedExerciseId,
          operationId,
        });

        const serverEx = updated.exercises.find((e) => e.id === resolvedExerciseId);
        const exactSet = serverEx?.sets.find((s) => s.id === optimisticSetId);
        if (!exactSet && serverEx) {
          const createdSet = [...serverEx.sets]
            .reverse()
            .find((s) => !knownSetIdsBefore.has(s.id));
          if (createdSet) {
            idMap.set(optimisticSetId, createdSet.id);
          }
        }
        return updated;
      },
      {
        applyServerSession: (updated) => updated,
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function completeSet(input: Omit<CompleteSetInput, 'operationId'>) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();
    const operationId = randomUUID();

    // Desanexa qualquer editSet ainda não iniciado para esta série,
    // preservando ordem FIFO caso um editSet posterior (ex.: undo) chegue após este check
    pendingSetEdits.delete(`${input.exerciseId}:${input.setId}`);

    applyUpdate((prev) =>
      prev
        ? patchSetLocally(prev, input.exerciseId, input.setId, {
            status: 'completed',
            reps: input.reps,
            load: input.load,
            rpe: input.rpe ?? undefined,
            rir: input.rir,
            completedAt: new Date().toISOString(),
          })
        : prev
    );

    await enqueueMutation(
      () =>
        strengthApi.completeSet(sessionId, {
          ...input,
          exerciseId: resolveEntityId(input.exerciseId),
          setId: resolveEntityId(input.setId),
          operationId,
        }),
      {
        // Estado otimista local permanece aquecido sem reescrever a sessão inteira em sucesso
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function editSet(exerciseId: string, setId: string, input: EditSetInput) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    const optimisticPatch: Partial<StrengthSet> = {
      ...(input as Partial<StrengthSet>),
      ...(input.rpe === null ? { rpe: undefined } : {}),
      ...(input.status === 'planned' || input.status === 'skipped'
        ? { completedAt: undefined }
        : input.status === 'completed'
          ? { completedAt: new Date().toISOString() }
          : {}),
    };

    applyUpdate((prev) =>
      prev ? patchSetLocally(prev, exerciseId, setId, optimisticPatch) : prev
    );

    const editKey = `${exerciseId}:${setId}`;
    const existingPending = pendingSetEdits.get(editKey);
    if (existingPending && !existingPending.cancelled) {
      // Coalescing: combina cliques rápidos na mesma série em 1 único PATCH
      existingPending.patch = {
        ...existingPending.patch,
        ...input,
      };
      await existingPending.promise;
      return;
    }

    const entry: {
      patch: EditSetInput;
      cancelled: boolean;
      promise: Promise<ActiveStrengthSession | undefined>;
    } = {
      patch: { ...input },
      cancelled: false,
      promise: Promise.resolve(undefined),
    };
    pendingSetEdits.set(editKey, entry);

    const promise = enqueueMutation(
      () => {
        if (pendingSetEdits.get(editKey) === entry) {
          pendingSetEdits.delete(editKey);
        }
        if (entry.cancelled) {
          return Promise.resolve(latestOptimisticSession as ActiveStrengthSession);
        }
        return strengthApi.editSet(
          sessionId,
          resolveEntityId(exerciseId),
          resolveEntityId(setId),
          entry.patch
        );
      },
      {
        // Estado otimista local permanece aquecido sem reescrever a sessão inteira em sucesso
        fallbackSnapshot: snapshot,
      }
    );
    entry.promise = promise;
    await promise;
  }

  async function removeSet(exerciseId: string, setId: string) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();

    const editKey = `${exerciseId}:${setId}`;
    const pendingEdit = pendingSetEdits.get(editKey);
    if (pendingEdit) {
      pendingEdit.cancelled = true;
      pendingSetEdits.delete(editKey);
    }

    applyUpdate((prev) => (prev ? removeSetLocally(prev, exerciseId, setId) : prev));

    await enqueueMutation(
      () =>
        strengthApi.removeSet(
          sessionId,
          resolveEntityId(exerciseId),
          resolveEntityId(setId)
        ),
      {
        fallbackSnapshot: snapshot,
      }
    );
  }

  async function finish(input?: FinishSessionInput) {
    const sessionId = deps.getSessionId();
    const userId = deps.getUserId();
    if (!sessionId) return;
    await queue.catch(() => undefined);
    try {
      const completed = await strengthApi.finishSession(sessionId, input ?? {});
      applyUpdate(null);
      return completed;
    } catch (err) {
      const isNetworkError = err instanceof ApiError && err.status === 0;
      if (isNetworkError && userId) {
        const clientUuid = randomUUID();
        await enqueueOperation(
          'strength_finish_session',
          { sessionId, ...(input ?? {}) } as Record<string, unknown>,
          {
            userId,
            clientUuid,
            entityTable: 'strength_sessions',
            apiEndpoint: `/api/strength/sessions/${sessionId}/finish`,
            method: 'POST',
          }
        );
        applyUpdate(null);
        return null;
      }
      throw err;
    }
  }

  async function patchSession(input: PatchSessionInput) {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    await queue.catch(() => undefined);
    const snapshot = latestOptimisticSession ?? deps.getCurrentSession();
    try {
      const updated = await strengthApi.patchSession(sessionId, input);
      if (updated && 'exercises' in updated) {
        applyUpdate(updated as ActiveStrengthSession);
      }
      return updated;
    } catch (err) {
      if (snapshot) applyUpdate(snapshot);
      deps.onError?.(toFriendlyMutationError(err));
      throw err;
    }
  }

  async function cancel() {
    const sessionId = deps.getSessionId();
    if (!sessionId) return;
    await queue.catch(() => undefined);
    try {
      await strengthApi.cancelSession(sessionId);
      applyUpdate(null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 409 || err.status === 400)) {
        applyUpdate(null);
        return;
      }
      deps.onError?.(toFriendlyMutationError(err));
    }
  }

  return {
    syncExternalSession,
    pause,
    resume,
    addExercise,
    patchExercise,
    replaceExercise,
    removeExercise,
    addSet,
    completeSet,
    editSet,
    removeSet,
    finish,
    patchSession,
    cancel,
  };
}

/**
 * Hook de mutações otimistas da sessão ativa de musculação.
 * - Usa UUIDs reais desde o clique otimista (zero IDs temporários inválidos `temp_*`)
 * - Serializa chamadas de rede em fila FIFO para evitar corridas entre criar exercício -> criar/editar série
 * - Faz mapeamento automático de IDs caso o servidor atribua um UUID distinto
 * - Em caso de erro, ressincroniza com o estado real do servidor sem sobrescrever com snapshots obsoletos
 */
export function useStrengthMutations(
  sessionId: string | null,
  onUpdate: (updater: SessionUpdater) => void,
  onError?: (err: Error) => void,
  userId?: string | null,
  currentSession?: ActiveStrengthSession | null
) {
  const depsRef = useRef<StrengthMutationControllerDeps>({
    getSessionId: () => sessionId,
    getUserId: () => userId,
    getCurrentSession: () => currentSession ?? null,
    onUpdate,
    onError,
  });

  depsRef.current = {
    getSessionId: () => sessionId,
    getUserId: () => userId,
    getCurrentSession: () => currentSession ?? null,
    onUpdate,
    onError,
  };

  const controller = useMemo(
    () =>
      createStrengthMutationController({
        getSessionId: () => depsRef.current.getSessionId(),
        getUserId: () => depsRef.current.getUserId(),
        getCurrentSession: () => depsRef.current.getCurrentSession(),
        onUpdate: (updater) => depsRef.current.onUpdate(updater),
        onError: (err) => depsRef.current.onError?.(err),
      }),
    // Recria a fila e mapa de IDs sempre que o ID da sessão mudar
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionId]
  );

  useEffect(() => {
    controller.syncExternalSession(currentSession ?? null);
  }, [controller, currentSession]);

  return {
    pause: controller.pause,
    resume: controller.resume,
    addExercise: controller.addExercise,
    patchExercise: controller.patchExercise,
    replaceExercise: controller.replaceExercise,
    removeExercise: controller.removeExercise,
    addSet: controller.addSet,
    completeSet: controller.completeSet,
    editSet: controller.editSet,
    removeSet: controller.removeSet,
    finish: controller.finish,
    patchSession: controller.patchSession,
    cancel: controller.cancel,
  };
}
