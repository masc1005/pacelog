import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, Navigate } from 'react-router-dom';
import { useActiveStrengthSession } from '../hooks/useActiveStrengthSession';
import {
  useSessionTimer,
  formatDuration,
  clearSessionTimerStorage,
} from '../hooks/useSessionTimer';
import { useRestTimer } from '../hooks/useRestTimer';
import { useStrengthMutations } from '../hooks/useStrengthMutations';
import { ActiveSessionHeader } from '../components/ActiveSessionHeader';
import { ExerciseEntryCard } from '../components/ExerciseEntryCard';
import { ExerciseSearch } from '../components/ExerciseSearch';
import { RestTimer } from '../components/RestTimer';
import { AIWorkoutBuilderCard } from '../components/AIWorkoutBuilderCard';
import { SetRpePickerSheet } from '../components/SetRpePickerSheet';
import { SessionRpeCard } from '../components/SessionRpeCard';
import { ShadowBossBar } from '../components/ShadowBossBar';
import {
  BossStrikeHitBanner,
  type BossStrikeHitBannerEvent,
} from '../components/BossStrikeHitBanner';
import { BattleSummaryCard } from '../components/BattleSummaryCard';
import {
  SubstituteExerciseSheet,
  type SubstituteExerciseSelection,
} from '../components/SubstituteExerciseSheet';
import { strengthApi } from '../../../services/strength.api';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { toLocalInputDateTime } from '../../../lib/utils';
import { Clock, Zap } from 'lucide-react';
import { detectForgottenTimer } from '../utils/strengthOptimistic.utils';
import {
  computeShadowDelta,
  computeStrengthSessionRpeMetrics,
  evaluateBossStrikes,
  formatRpePtBr,
  isStimulusExercise,
  type EvaluatedBossStrikeItem,
  type Exercise,
  type ExerciseEntryRole,
  type ExerciseProgressionGuide,
  type StrengthExerciseEntry,
  type StrengthSet,
  type StrengthSetType,
  type GeneratedStrengthWorkoutDTO,
} from '@pacelog/shared';

function blurActiveElementSafely() {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export const ActiveStrengthSessionPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { info: toastInfo } = useToast();
  const { session, isLoading, error, setSession } = useActiveStrengthSession();
  const elapsedSeconds = useSessionTimer(session);
  const restTimerHook = useRestTimer();

  const [showExerciseSearch, setShowExerciseSearch] = useState(false);
  const [searchInitialRole, setSearchInitialRole] = useState<ExerciseEntryRole>('primary');
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [isGeneratingStrikes, setIsGeneratingStrikes] = useState(false);
  const [activeHitBanner, setActiveHitBanner] = useState<BossStrikeHitBannerEvent | null>(null);
  const [hitShakeKey, setHitShakeKey] = useState(0);
  const [recentlyCompletedStrikeId, setRecentlyCompletedStrikeId] = useState<string | null>(null);
  const [substituteTarget, setSubstituteTarget] = useState<StrengthExerciseEntry | null>(null);
  const [substitutionToast, setSubstitutionToast] = useState<string | null>(null);

  const autoTriggeredSessionsRef = useRef<Set<string>>(new Set());
  const completedStrikeIdsRef = useRef<Set<string> | null>(null);
  const trackedSessionIdRef = useRef<string | null>(null);
  const hitBannerTimerRef = useRef<number | null>(null);
  const cardFlashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!substitutionToast) return;
    const timer = window.setTimeout(() => setSubstitutionToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [substitutionToast]);

  // Modal de Finalização (RPE Automático + Notas)
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [fallbackSessionRpe, setFallbackSessionRpe] = useState<number | null>(null);
  const [finishNotes, setFinishNotes] = useState<string>('');
  const [finishStartedAt, setFinishStartedAt] = useState<string>('');
  const [finishDurationMinutes, setFinishDurationMinutes] = useState<number>(1);
  const [isFinishing, setIsFinishing] = useState(false);

  // Picker rápido de RPE por série (1 mão)
  const [rpePickerTarget, setRpePickerTarget] = useState<{
    exerciseId: string;
    exerciseName: string;
    setId: string;
  } | null>(null);

  const handleMutationError = useCallback((err: Error) => {
    setMutationError(err.message);
  }, []);

  const mutations = useStrengthMutations(
    session?.id ?? null,
    setSession,
    handleMutationError,
    user?.id,
    session
  );

  const durationMinutes = useMemo(
    () => Math.max(1, Math.round(elapsedSeconds / 60)),
    [elapsedSeconds]
  );

  const forgottenTimerCheck = useMemo(() => {
    if (!session) return null;
    return detectForgottenTimer(session, Date.now());
  }, [session]);

  const completedSetsCount = useMemo(() => {
    if (!session?.exercises) return 0;
    return session.exercises.reduce(
      (acc, ex) => acc + (ex.sets || []).filter((s) => s.status === 'completed').length,
      0
    );
  }, [session?.exercises]);

  const totalVolumeKg = useMemo(() => {
    if (!session?.exercises) return 0;
    return session.exercises.reduce(
      (acc, ex) =>
        acc +
        (ex.sets || [])
          .filter((s) => s.status === 'completed')
          .reduce((sum, s) => sum + (s.load || 0) * (s.reps || 0), 0),
      0
    );
  }, [session?.exercises]);

  const finishRpeMetrics = useMemo(
    () =>
      computeStrengthSessionRpeMetrics(
        session?.exercises ?? [],
        finishDurationMinutes,
        fallbackSessionRpe
      ),
    [session?.exercises, finishDurationMinutes, fallbackSessionRpe]
  );

  // Modo Sombra (delta ao vivo de volume válido) e avaliação ao vivo dos Boss Strikes
  const shadowDelta = useMemo(
    () =>
      computeShadowDelta(
        session?.exercises ?? [],
        session?.battleSnapshot?.shadowReferenceVolumeKg ?? 0
      ),
    [session?.exercises, session?.battleSnapshot?.shadowReferenceVolumeKg]
  );

  const liveBattleEvaluation = useMemo(
    () =>
      evaluateBossStrikes(session?.exercises ?? [], session?.battleSnapshot, {
        includeMissedHeal: false,
      }),
    [session?.exercises, session?.battleSnapshot]
  );

  const finishBattleEvaluation = useMemo(
    () =>
      evaluateBossStrikes(session?.exercises ?? [], session?.battleSnapshot, {
        includeMissedHeal: true,
      }),
    [session?.exercises, session?.battleSnapshot]
  );

  const guideByExerciseId = useMemo(() => {
    const map = new Map<string, ExerciseProgressionGuide>();
    for (const g of session?.progressionGuides ?? []) {
      map.set(g.exerciseId, g);
      if (g.exerciseKey && !map.has(g.exerciseKey)) {
        map.set(g.exerciseKey, g);
      }
    }
    return map;
  }, [session?.progressionGuides]);

  const strikeByExerciseId = useMemo(() => {
    const map = new Map<string, EvaluatedBossStrikeItem>();
    for (const item of liveBattleEvaluation.strikes) {
      map.set(item.strike.exerciseEntryId, item);
      if (item.strike.exerciseId) map.set(item.strike.exerciseId, item);
      if (item.strike.exerciseKey && !map.has(item.strike.exerciseKey)) {
        map.set(item.strike.exerciseKey, item);
      }
    }
    return map;
  }, [liveBattleEvaluation.strikes]);

  const eligibleForStrikesCount = useMemo(() => {
    if (!session?.exercises?.length) return 0;
    let count = 0;
    for (const ex of session.exercises) {
      if (isStimulusExercise(ex)) continue;
      const g = guideByExerciseId.get(ex.id) ?? guideByExerciseId.get(ex.exerciseKey);
      if (
        g &&
        g.action !== 'establish_baseline' &&
        !g.blockedByInjury &&
        g.lastBestWeightKg != null &&
        g.lastBestWeightKg > 0
      ) {
        count += 1;
      }
    }
    return count;
  }, [session?.exercises, guideByExerciseId]);

  const handleGenerateBossStrikes = useCallback(async () => {
    if (!session?.id || isGeneratingStrikes) return;
    setIsGeneratingStrikes(true);
    try {
      const updatedSnapshot = await strengthApi.generateBossStrikes(session.id);
      if (updatedSnapshot) {
        setSession((prev) =>
          prev && prev.id === session.id
            ? { ...prev, battleSnapshot: updatedSnapshot }
            : prev
        );
      }
    } catch {
      // Silencioso: Guia Determinístico e Modo Sombra seguem 100% funcionais
    } finally {
      setIsGeneratingStrikes(false);
    }
  }, [session?.id, isGeneratingStrikes, setSession]);

  // Auto-disparo em background (1 chamada) ao abrir sessão de ficha com strikesStatus === 'idle'
  useEffect(() => {
    if (!session?.id || !session.templateId) return;
    if (session.battleSnapshot?.strikesStatus !== 'idle') return;
    if (eligibleForStrikesCount < 1) return;
    if (autoTriggeredSessionsRef.current.has(session.id)) return;

    autoTriggeredSessionsRef.current.add(session.id);
    void handleGenerateBossStrikes();
  }, [
    session?.id,
    session?.templateId,
    session?.battleSnapshot?.strikesStatus,
    eligibleForStrikesCount,
    handleGenerateBossStrikes,
  ]);

  // Detecção de transições de Boss Strikes (false -> true = HIT animado; true -> false = reversão discreta)
  useEffect(() => {
    const currentSessionId = session?.id ?? null;
    if (!currentSessionId || !session?.battleSnapshot) {
      trackedSessionIdRef.current = null;
      completedStrikeIdsRef.current = null;
      return;
    }

    const currentCompleted = new Set(
      liveBattleEvaluation.strikes
        .filter((item) => item.completed)
        .map((item) => item.strike.id)
    );

    if (
      trackedSessionIdRef.current !== currentSessionId ||
      completedStrikeIdsRef.current === null
    ) {
      trackedSessionIdRef.current = currentSessionId;
      completedStrikeIdsRef.current = currentCompleted;
      return;
    }

    const prevCompleted = completedStrikeIdsRef.current;
    const newlyCompleted = liveBattleEvaluation.strikes.filter(
      (item) => item.completed && !prevCompleted.has(item.strike.id)
    );
    const newlyReverted = Array.from(prevCompleted).filter(
      (id) => !currentCompleted.has(id)
    );

    completedStrikeIdsRef.current = currentCompleted;

    if (newlyCompleted.length > 0) {
      const hit = newlyCompleted[0].strike;
      setHitShakeKey((k) => k + 1);
      setRecentlyCompletedStrikeId(hit.id);
      setActiveHitBanner({
        id: `${hit.id}-${Date.now()}`,
        mode: session.battleSnapshot.mode,
        damagePct: hit.damagePct,
        bonusXp: hit.bonusXp,
        isKnockout: liveBattleEvaluation.isKnockout,
        flankFloorClamped: liveBattleEvaluation.flankFloorClamped,
        projectedHpPct: liveBattleEvaluation.projectedHpPct,
        title: hit.title,
      });

      if (hitBannerTimerRef.current !== null) {
        window.clearTimeout(hitBannerTimerRef.current);
      }
      hitBannerTimerRef.current = window.setTimeout(() => {
        setActiveHitBanner(null);
        hitBannerTimerRef.current = null;
      }, 2400);

      if (cardFlashTimerRef.current !== null) {
        window.clearTimeout(cardFlashTimerRef.current);
      }
      cardFlashTimerRef.current = window.setTimeout(() => {
        setRecentlyCompletedStrikeId(null);
        cardFlashTimerRef.current = null;
      }, 850);
    } else if (newlyReverted.length > 0) {
      toastInfo('Golpe revertido — HP projetado do Guardião restaurado.');
    }
  }, [session?.id, session?.battleSnapshot, liveBattleEvaluation, toastInfo]);

  useEffect(() => {
    return () => {
      if (hitBannerTimerRef.current !== null) {
        window.clearTimeout(hitBannerTimerRef.current);
      }
      if (cardFlashTimerRef.current !== null) {
        window.clearTimeout(cardFlashTimerRef.current);
      }
    };
  }, []);

  const activeRpePickerSet = useMemo(() => {
    if (!rpePickerTarget || !session) return null;
    const ex = session.exercises.find((e) => e.id === rpePickerTarget.exerciseId);
    return ex?.sets.find((s) => s.id === rpePickerTarget.setId) ?? null;
  }, [rpePickerTarget, session]);

  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[60vh] w-full gap-4 p-8"
        aria-busy="true"
      >
        <div className="w-10 h-10 rounded-xl bg-[#9B7BFF]/10 border border-[#9B7BFF]/30 flex items-center justify-center animate-pulse">
          <div className="w-4 h-4 rounded-full bg-[#9B7BFF]" />
        </div>
        <span className="font-mono text-xs text-[#94A3B8] uppercase tracking-widest animate-pulse">
          Carregando treino ativo…
        </span>
      </div>
    );
  }

  // Redireciona de forma declarativa para /strength caso não haja treino ativo
  if (!session) {
    return <Navigate to="/sessions?tab=strength" replace />;
  }

  async function handleSelectExercise(exercise: Exercise, role: ExerciseEntryRole = 'primary') {
    blurActiveElementSafely();
    setShowExerciseSearch(false);
    setMutationError(null);
    await mutations.addExercise({
      exerciseKey: exercise.key,
      exerciseNameSnapshot: exercise.name,
      primaryMuscleGroup: exercise.primaryMuscleGroup,
      equipment: exercise.equipment,
      role,
    });
  }

  async function handleConfirmSubstitute(selection: SubstituteExerciseSelection) {
    if (!substituteTarget) return;
    const targetId = substituteTarget.id;
    setSubstituteTarget(null);
    setMutationError(null);
    setSubstitutionToast(`Substituído por ${selection.newExerciseNameSnapshot}`);
    await mutations.replaceExercise(
      targetId,
      {
        newExerciseKey: selection.newExerciseKey,
        newExerciseNameSnapshot: selection.newExerciseNameSnapshot,
        primaryMuscleGroup: selection.primaryMuscleGroup,
        equipment: selection.equipment,
        reason: selection.reason,
      },
      selection.previewLastPerformance
    );
  }

  async function handleApplyAIWorkoutToActiveSession(workout: GeneratedStrengthWorkoutDTO) {
    if (!session) return;
    setMutationError(null);
    try {
      const updated = await strengthApi.applyWorkoutTemplate(session.id, {
        exercises: workout.exercises,
        notes: `IA Personal: ${workout.name}`,
      });
      setSession(updated);
    } catch (err: any) {
      setMutationError(err?.message || 'Erro ao aplicar sugestão da IA Personal.');
    }
  }

  async function handleAddSet(exerciseId: string, setType: StrengthSetType = 'working') {
    setMutationError(null);
    const exercise = session?.exercises.find((e) => e.id === exerciseId);
    const lastSet = exercise?.sets.filter((s) => s.status === 'completed').at(-1);

    await mutations.addSet({
      exerciseId,
      type: setType,
      reps: lastSet?.reps,
      load: lastSet?.load,
      loadUnit: lastSet?.loadUnit ?? 'kg',
    });
  }

  function handleCompleteSet(
    exerciseId: string,
    setId: string,
    data: { reps?: number; load?: number; rpe?: number }
  ) {
    blurActiveElementSafely();
    setMutationError(null);
    const targetExercise = session?.exercises.find((e) => e.id === exerciseId);
    const targetSet = targetExercise?.sets.find((s) => s.id === setId);
    const configuredRestSeconds = targetSet?.restSeconds ?? 90;

    // Inicia o timer de descanso no mesmo frame do clique (0 ms), sem esperar a fila de rede
    restTimerHook.start(configuredRestSeconds, { exerciseId, setId });

    void mutations.completeSet({
      exerciseId,
      setId,
      ...data,
    });
  }

  function handleFinish() {
    blurActiveElementSafely();
    if (!session || session.exercises.length === 0) {
      setShowDiscardModal(true);
      return;
    }

    setFallbackSessionRpe(null);
    setFinishStartedAt(toLocalInputDateTime(session.startedAt));
    setFinishDurationMinutes(durationMinutes);
    setShowFinishModal(true);
  }

  async function handleConfirmFinish() {
    if (!session) return;
    const finishedSessionId = session.id;
    setIsFinishing(true);
    try {
      if (finishStartedAt) {
        const newStartedAtIso = new Date(finishStartedAt).toISOString();
        if (newStartedAtIso !== session.startedAt) {
          await mutations.patchSession({ startedAt: newStartedAtIso });
        }
      }

      const currentFinishRpeMetrics = computeStrengthSessionRpeMetrics(
        session.exercises,
        finishDurationMinutes,
        fallbackSessionRpe
      );

      const completed = await mutations.finish({
        rpe:
          currentFinishRpeMetrics.rpeSource === 'valid_sets_avg'
            ? currentFinishRpeMetrics.effectiveSessionRpe ?? undefined
            : fallbackSessionRpe ?? undefined,
        rpeSource: currentFinishRpeMetrics.rpeSource,
        durationMinutes: finishDurationMinutes,
        notes: finishNotes.trim() || undefined,
      });

      clearSessionTimerStorage(finishedSessionId);
      restTimerHook.dismiss();
      restTimerHook.clearStorage();

      setShowFinishModal(false);
      if (completed) {
        navigate('/strength/review', {
          replace: true,
          state: { sessionId: finishedSessionId, completedSession: completed },
        });
      } else {
        navigate('/sessions?tab=strength', { replace: true });
      }
    } catch (err: any) {
      setMutationError(err?.message || 'Erro ao finalizar treino.');
      setShowFinishModal(false);
    } finally {
      setIsFinishing(false);
    }
  }

  async function handleConfirmDiscard() {
    if (!session) return;
    const discardedSessionId = session.id;
    setIsDiscarding(true);
    try {
      await mutations.cancel();
      clearSessionTimerStorage(discardedSessionId);
      restTimerHook.dismiss();
      restTimerHook.clearStorage();
      navigate('/sessions?tab=strength', { replace: true });
    } catch (err) {
      console.error('Erro ao descartar sessão:', err);
      clearSessionTimerStorage(discardedSessionId);
      restTimerHook.dismiss();
      restTimerHook.clearStorage();
      setSession(null);
      navigate('/sessions?tab=strength', { replace: true });
    } finally {
      setIsDiscarding(false);
      setShowDiscardModal(false);
    }
  }

  const exercisesList = session?.exercises || [];

  return (
    <div className="flex flex-col bg-[#0E1520] rounded-xl border border-white/[0.06] relative">
      {/* Header fixo + Modo Sombra / Boss Bar */}
      <div className="sticky top-0 z-10 bg-[#0E1520] border-b border-white/[0.06] rounded-t-xl">
        <ActiveSessionHeader
          session={session}
          elapsedSeconds={elapsedSeconds}
          onPause={mutations.pause}
          onResume={mutations.resume}
          onFinish={handleFinish}
          onCancel={() => setShowDiscardModal(true)}
          onMinimize={() => navigate('/sessions?tab=strength')}
        />
        <ShadowBossBar
          battleSnapshot={session.battleSnapshot}
          shadowDelta={shadowDelta}
          evaluation={liveBattleEvaluation}
          eligibleForFreeSummonCount={eligibleForStrikesCount}
          isGeneratingStrikes={isGeneratingStrikes}
          hitShakeKey={hitShakeKey}
          onGenerateStrikes={handleGenerateBossStrikes}
        />
      </div>

      {/* Feedback animado de HIT em Boss Strike (sem transform-gpu em fixed) */}
      <BossStrikeHitBanner event={activeHitBanner} />

      {/* Timer de descanso (sobreposto acima da BottomNav quando ativo) */}
      <RestTimer
        timer={restTimerHook.timer}
        onPause={restTimerHook.pause}
        onResume={restTimerHook.resume}
        onAdjust={restTimerHook.adjustSeconds}
        onReset={() => restTimerHook.reset()}
        onDismiss={restTimerHook.dismiss}
      />

      {/* Erros */}
      {(error || mutationError) && (
        <div
          className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 m-4 rounded-[4px] flex justify-between items-center gap-3 text-xs font-mono"
          role="alert"
        >
          <span>{error || mutationError}</span>
          <button
            type="button"
            onClick={() => setMutationError(null)}
            className="text-lg leading-none shrink-0 px-1"
            aria-label="Fechar alerta"
          >
            &times;
          </button>
        </div>
      )}

      {/* Confirmação discreta de substituição */}
      {substitutionToast && (
        <div
          className="bg-[#C8FF47]/10 border border-[#C8FF47]/40 text-[#C8FF47] p-3 mx-4 mt-4 rounded-[4px] flex justify-between items-center gap-3 text-xs font-mono"
          role="status"
        >
          <span>{substitutionToast}</span>
          <button
            type="button"
            onClick={() => setSubstitutionToast(null)}
            className="text-lg leading-none shrink-0 px-1"
            aria-label="Fechar aviso"
          >
            &times;
          </button>
        </div>
      )}

      {/* Lista de exercícios */}
      <div
        className={`flex flex-col gap-4 p-4 max-w-2xl mx-auto w-full ${
          restTimerHook.timer.isOpen ? 'pb-40 md:pb-28' : 'pb-16 md:pb-8'
        }`}
      >
        {exercisesList.length === 0 && (
          <>
            <div className="flex flex-col items-center justify-center p-6 border border-dashed border-white/[0.06] rounded-[4px] gap-1.5 text-center text-[#94A3B8]">
              <p className="font-mono text-sm uppercase">Nenhum exercício adicionado</p>
              <p className="text-xs">
                Adicione exercícios manualmente abaixo ou peça uma sugestão opcional à{' '}
                <strong className="text-[#C8FF47]">IA Personal</strong>.
              </p>
            </div>

            <AIWorkoutBuilderCard
              onStartGeneratedWorkout={handleApplyAIWorkoutToActiveSession}
              onRoutineSaved={() => {}}
            />
          </>
        )}

        {exercisesList
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((exercise) => {
            const guide =
              guideByExerciseId.get(exercise.id) ??
              guideByExerciseId.get(exercise.exerciseKey) ??
              null;
            const evaluatedStrike =
              strikeByExerciseId.get(exercise.id) ??
              strikeByExerciseId.get(exercise.exerciseKey) ??
              null;
            return (
              <ExerciseEntryCard
                key={exercise.id}
                exercise={exercise}
                progressionGuide={guide}
                evaluatedStrike={evaluatedStrike}
                battleMode={session.battleSnapshot?.mode}
                justCompletedStrike={
                  Boolean(
                    evaluatedStrike &&
                      recentlyCompletedStrikeId === evaluatedStrike.strike.id
                  )
                }
                onAddSet={handleAddSet}
                onCompleteSet={handleCompleteSet}
                onEditSet={(exerciseId, setId, data) =>
                  mutations.editSet(exerciseId, setId, data as Partial<StrengthSet>)
                }
                onRemoveSet={(exerciseId, setId) => mutations.removeSet(exerciseId, setId)}
                onRemoveExercise={mutations.removeExercise}
                onSubstituteExercise={setSubstituteTarget}
                onToggleRole={(exerciseId, nextRole) =>
                  mutations.patchExercise(exerciseId, { role: nextRole })
                }
                onOpenRpePicker={(exerciseId, exerciseName, targetSet) =>
                  setRpePickerTarget({
                    exerciseId,
                    exerciseName,
                    setId: targetSet.id,
                  })
                }
              />
            );
          })}

        {/* Adicionar exercício (Principal / Estímulo) */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 mt-2">
          <button
            id="btn-add-exercise"
            type="button"
            className="w-full py-4 px-4 border border-[#9B7BFF]/30 text-[#9B7BFF] hover:bg-[#9B7BFF]/10 font-mono text-xs uppercase font-bold tracking-widest rounded-[4px] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            onClick={() => {
              setSearchInitialRole('primary');
              setShowExerciseSearch(true);
            }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Adicionar Exercício
          </button>
          <button
            id="btn-add-stimulus-exercise"
            type="button"
            className="py-3.5 sm:py-4 px-4 border border-sky-400/25 bg-sky-400/10 text-sky-300 hover:bg-sky-400/15 font-mono text-xs uppercase font-bold tracking-widest rounded-[4px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            onClick={() => {
              setSearchInitialRole('stimulus');
              setShowExerciseSearch(true);
            }}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>+ Adicionar Estímulo</span>
          </button>
        </div>
      </div>

      {/* Modal de busca de exercícios acima da BottomNav */}
      {showExerciseSearch &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                blurActiveElementSafely();
                setShowExerciseSearch(false);
              }
            }}
          >
            <ExerciseSearch
              initialRole={searchInitialRole}
              existingExercises={exercisesList}
              onSelect={handleSelectExercise}
              onClose={() => {
                blurActiveElementSafely();
                setShowExerciseSearch(false);
              }}
            />
          </div>,
          document.body
        )}

      {/* Sheet de substituição de exercício (máquina ocupada / variação equivalente) */}
      <SubstituteExerciseSheet
        isOpen={Boolean(substituteTarget)}
        exercise={substituteTarget}
        existingExercises={exercisesList}
        onConfirm={handleConfirmSubstitute}
        onClose={() => {
          blurActiveElementSafely();
          setSubstituteTarget(null);
        }}
      />

      {/* Picker rápido de RPE por série */}
      <SetRpePickerSheet
        isOpen={Boolean(rpePickerTarget && activeRpePickerSet)}
        exerciseName={rpePickerTarget?.exerciseName ?? ''}
        set={activeRpePickerSet}
        onSelectRpe={(nextRpe) => {
          if (!rpePickerTarget) return;
          void mutations.editSet(rpePickerTarget.exerciseId, rpePickerTarget.setId, {
            rpe: nextRpe,
          });
        }}
        onClose={() => {
          blurActiveElementSafely();
          setRpePickerTarget(null);
        }}
      />

      {/* Modal de Finalização do Treino padronizado no AppBottomSheet */}
      <AppBottomSheet
        isOpen={showFinishModal}
        onClose={() => {
          if (!isFinishing) {
            blurActiveElementSafely();
            setShowFinishModal(false);
          }
        }}
        title="Finalizar Treino"
        subtitle="Revise a duração, o balanço de batalha e o sRPE calculado"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              className="py-2.5 px-4 border border-white/[0.06] text-[#CBD5E1] hover:bg-[#0E1520] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors"
              onClick={() => {
                blurActiveElementSafely();
                setShowFinishModal(false);
              }}
              disabled={isFinishing}
            >
              Voltar
            </button>
            <button
              type="button"
              className="flex-1 py-2.5 px-3 bg-[#C8FF47] text-[#0A0D14] hover:bg-[#bce65c] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-all shadow-[0_0_15px_rgba(200,255,71,0.2)] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              onClick={handleConfirmFinish}
              disabled={isFinishing}
            >
              {isFinishing ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-[#0A0D14] border-t-transparent rounded-full animate-spin" />
                  Salvando…
                </>
              ) : finishRpeMetrics.calculatedSrpe !== null &&
                finishRpeMetrics.effectiveSessionRpe !== null ? (
                `Salvar Sessão • ${finishRpeMetrics.calculatedSrpe} AU (RPE ${formatRpePtBr(finishRpeMetrics.effectiveSessionRpe, finishRpeMetrics.rpeSource === 'valid_sets_avg')})`
              ) : (
                'Salvar Sessão'
              )}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2 p-3 bg-[#0E1520] border border-white/[0.06] rounded-lg">
            <div className="flex flex-col items-center">
              <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Tempo</span>
              <span className="font-mono tabular-nums text-base font-bold text-[#F1F5F9]">
                {formatDuration(elapsedSeconds)}
              </span>
            </div>
            <div className="flex flex-col items-center border-x border-white/[0.06]">
              <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Séries Feitas</span>
              <span className="font-sans text-base font-bold text-[#9B7BFF]">
                {completedSetsCount} sets
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Volume</span>
              <span className="font-sans text-base font-bold text-[#C8FF47]">
                {Math.round(totalVolumeKg)} kg
              </span>
            </div>
          </div>

          <BattleSummaryCard
            battleSnapshot={session.battleSnapshot}
            liveEvaluation={finishBattleEvaluation}
            liveShadowDelta={shadowDelta}
            onBackToSets={() => {
              blurActiveElementSafely();
              setShowFinishModal(false);
            }}
          />

          <div className="flex flex-col gap-1.5 p-3 bg-[#0E1520] border border-white/[0.06] rounded-lg min-w-0 overflow-hidden">
            <label
              htmlFor="finish-started-at"
              className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest"
            >
              Data e Hora de Início
            </label>
            <input
              id="finish-started-at"
              type="datetime-local"
              value={finishStartedAt}
              onChange={(e) => setFinishStartedAt(e.target.value)}
              className="w-full min-w-0 max-w-full box-border bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF] text-[#F1F5F9] font-mono text-xs rounded px-2.5 py-2 outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5 p-3 bg-[#0E1520] border border-white/[0.06] rounded-lg">
            <div className="flex items-center justify-between">
              <label
                htmlFor="finish-duration"
                className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest"
              >
                Duração do Treino
              </label>
              <span className="font-mono text-[10px] text-[#9B7BFF]">
                {formatDuration(finishDurationMinutes * 60)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="finish-duration"
                type="number"
                min={1}
                max={1440}
                value={finishDurationMinutes}
                onChange={(e) =>
                  setFinishDurationMinutes(Math.max(1, Math.min(1440, Number(e.target.value) || 1)))
                }
                className="w-24 bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-sm font-bold rounded px-2.5 py-1.5 outline-none"
              />
              <span className="font-mono text-xs text-[#94A3B8]">minutos</span>
            </div>
            {forgottenTimerCheck &&
              finishDurationMinutes !== forgottenTimerCheck.durationUntilLastSetMinutes && (
                <button
                  type="button"
                  onClick={() =>
                    setFinishDurationMinutes(forgottenTimerCheck.durationUntilLastSetMinutes)
                  }
                  className="mt-1 text-left font-mono text-[11px] text-[#FFB800] bg-[#FFB800]/10 border border-[#FFB800]/30 hover:bg-[#FFB800]/20 p-2 rounded transition-colors flex items-center gap-1.5 leading-tight"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#FFB800]" />
                  <span>
                    Esqueceu o timer aberto? Usar tempo até a última série (
                    {forgottenTimerCheck.durationUntilLastSetMinutes} min)
                  </span>
                </button>
              )}
          </div>

          <SessionRpeCard
            metrics={finishRpeMetrics}
            durationMinutes={finishDurationMinutes}
            fallbackRpe={fallbackSessionRpe}
            onChangeFallbackRpe={setFallbackSessionRpe}
            onBackToSets={() => {
              blurActiveElementSafely();
              setShowFinishModal(false);
            }}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="finish-session-notes"
              className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest"
            >
              Observações (opcional)
            </label>
            <textarea
              id="finish-session-notes"
              rows={2}
              maxLength={1000}
              value={finishNotes}
              onChange={(e) => setFinishNotes(e.target.value)}
              placeholder="Como sentiu o treino? Bom pump, ajuste de carga, técnica..."
              className="w-full bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-3 py-2 outline-none resize-none placeholder:text-[#64748B]"
            />
          </div>
        </div>
      </AppBottomSheet>

      {/* Modal de confirmação para Descartar / Cancelar Sessão padronizado no AppBottomSheet */}
      <AppBottomSheet
        isOpen={showDiscardModal}
        onClose={() => {
          if (!isDiscarding) setShowDiscardModal(false);
        }}
        title={session?.exercises.length === 0 ? 'Nenhum Exercício Registrado' : 'Descartar Treino?'}
        maxWidthClassName="sm:max-w-sm"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              className="flex-1 py-2.5 px-3 border border-white/[0.06] text-[#CBD5E1] hover:bg-[#0E1520] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors"
              onClick={() => setShowDiscardModal(false)}
              disabled={isDiscarding}
            >
              Voltar
            </button>
            <button
              type="button"
              className="flex-1 py-2.5 px-3 bg-[#FF6B35] text-[#0A0D14] hover:bg-[#e05a2b] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors disabled:opacity-50"
              onClick={handleConfirmDiscard}
              disabled={isDiscarding}
            >
              {isDiscarding ? 'Descartando…' : 'Descartar'}
            </button>
          </div>
        }
      >
        <p className="font-mono text-xs text-[#CBD5E1] leading-relaxed">
          {session?.exercises.length === 0
            ? 'Você ainda não adicionou nenhum exercício nesta sessão. Deseja desistir e descartar este treino?'
            : 'Tem certeza que deseja desistir desta sessão? O progresso deste treino não será salvo no histórico.'}
        </p>
      </AppBottomSheet>
    </div>
  );
};
