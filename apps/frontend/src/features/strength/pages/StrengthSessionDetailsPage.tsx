import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { strengthApi } from '../../../services/strength.api';
import { apiClient } from '../../../lib/api';
import { useToast } from '../../../contexts/ToastContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useSettings } from '../../../hooks/useSettings';
import { useRankingSummary } from '../../ranking/hooks/useRankingSummary';
import { ShareCardButton } from '../../share-cards/components/ShareCardButton';
import { ShareCardSheet } from '../../share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildWorkoutShareCardData,
} from '../../share-cards/utils/shareCardMappers';
import { useActiveStrengthSession } from '../hooks/useActiveStrengthSession';
import { formatDuration } from '../hooks/useSessionTimer';
import { StrengthInsightCard } from '../components/StrengthInsightCard';
import { EditCompletedExerciseSetsSheet } from '../components/EditCompletedExerciseSetsSheet';
import { BattleSummaryCard } from '../components/BattleSummaryCard';
import { SET_TYPE_META, normalizePrimarySetType } from '../components/SetRow';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Trash2, ArrowLeft, Pencil, Bookmark, Play, Check, Zap } from 'lucide-react';
import { randomUUID, toLocalInputDateTime } from '../../../lib/utils';
import {
  calcSessionVolumeBreakdown,
  calcValidSetsBreakdown,
  computeStrengthSessionRpeMetrics,
  formatRpePtBr,
  isStimulusOnlySession,
  partitionExercisesByRole,
  type CompletedStrengthSession,
  type StrengthExerciseEntry,
  type StrengthRoutinePlanDTO,
  type UpdateCompletedExerciseSetsInput,
} from '@pacelog/shared';

export const StrengthSessionDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const { user } = useAuth();
  const { ranking } = useRankingSummary();
  const { formatWeight, formatTime } = useSettings();
  const [showShareSheet, setShowShareSheet] = useState(false);
  const { setSession: setActiveSession, refreshSession } = useActiveStrengthSession();
  const [session, setSession] = useState<CompletedStrengthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [editStartedAt, setEditStartedAt] = useState('');
  const [isSavingDate, setIsSavingDate] = useState(false);
  const [isEditingDuration, setIsEditingDuration] = useState(false);
  const [editDurationMinutes, setEditDurationMinutes] = useState(0);
  const [isSavingDuration, setIsSavingDuration] = useState(false);

  // Estado para salvar como ficha
  const [showSaveRoutineModal, setShowSaveRoutineModal] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [routineDescription, setRoutineDescription] = useState('');
  const [targetPlanId, setTargetPlanId] = useState('');
  const [availablePlans, setAvailablePlans] = useState<StrengthRoutinePlanDTO[]>([]);
  const [includeStimulusInRoutine, setIncludeStimulusInRoutine] = useState(false);
  const [isSavingRoutine, setIsSavingRoutine] = useState(false);
  const [routineSaved, setRoutineSaved] = useState(false);
  const [isRepeatingWorkout, setIsRepeatingWorkout] = useState(false);

  // Edição pós-treino de séries por exercício
  const [editingExercise, setEditingExercise] = useState<StrengthExerciseEntry | null>(null);
  const [focusSetId, setFocusSetId] = useState<string | null>(null);
  const [isSavingExerciseSets, setIsSavingExerciseSets] = useState(false);
  const [isInsightStale, setIsInsightStale] = useState(false);

  useEffect(() => {
    if (!id) return;

    strengthApi
      .getSessionById(id)
      .then((s) => setSession(s as CompletedStrengthSession))
      .catch(() => setSession(null))
      .finally(() => setIsLoading(false));

    if (typeof strengthApi.getRoutinePlansOverview === 'function') {
      strengthApi
        .getRoutinePlansOverview()
        .then((res) => {
          setAvailablePlans(res?.plans ?? []);
          if (res?.activePlan?.id) {
            setTargetPlanId(res.activePlan.id);
          }
        })
        .catch(() => {});
    }
  }, [id]);

  const handleDelete = async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await apiClient(`/api/sessions/${id}`, { method: 'DELETE' });
      success('Sessão excluída com sucesso.');
      navigate('/sessions', { replace: true });
    } catch {
      toastError('Erro ao excluir sessão.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveDuration = async () => {
    if (!id || editDurationMinutes <= 0) return;
    setIsSavingDuration(true);
    try {
      const updated = await strengthApi.patchSession(id, {
        durationMinutes: editDurationMinutes,
      });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              durationSeconds: (updated as CompletedStrengthSession).durationSeconds ?? prev.durationSeconds,
              finishedAt: (updated as any).finishedAt ?? prev.finishedAt,
              rpe: (updated as any).rpe ?? prev.rpe,
              rpeSource: (updated as any).rpeSource ?? prev.rpeSource,
              sRPE: (updated as any).sRPE ?? prev.sRPE,
            }
          : null
      );
      setIsEditingDuration(false);
      success("Duração atualizada com sucesso! Carga recalculada.");
    } catch (err: any) {
      toastError(err?.message || "Erro ao atualizar duração.");
    } finally {
      setIsSavingDuration(false);
    }
  };

  const handleSaveDate = async () => {
    if (!id || !editStartedAt) return;
    setIsSavingDate(true);
    try {
      const newStartedAtIso = new Date(editStartedAt).toISOString();
      const updated = await strengthApi.patchSession(id, {
        startedAt: newStartedAtIso,
      });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              startedAt: updated.startedAt,
              finishedAt: (updated as any).finishedAt ?? prev.finishedAt,
            }
          : null
      );
      setIsEditingDate(false);
      success('Data e hora atualizadas com sucesso.');
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar data e hora.');
    } finally {
      setIsSavingDate(false);
    }
  };

  const handleSaveAsRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !routineName.trim()) return;
    setIsSavingRoutine(true);
    try {
      if (typeof strengthApi.createTemplate === 'function') {
        await strengthApi.createTemplate({
          name: routineName.trim(),
          description: routineDescription.trim() || undefined,
          routinePlanId: targetPlanId || null,
          sessionId: id,
          includeStimulus: hasStimulus ? includeStimulusInRoutine : true,
        });
      } else {
        await strengthApi.createRoutine({
          name: routineName.trim(),
          description: routineDescription.trim() || undefined,
          sessionId: id,
          includeStimulus: hasStimulus ? includeStimulusInRoutine : true,
        });
      }
      setRoutineSaved(true);
      setShowSaveRoutineModal(false);
      success(`Ficha "${routineName.trim()}" salva com sucesso!`);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar ficha de treino.');
    } finally {
      setIsSavingRoutine(false);
    }
  };

  const handleSaveExerciseSets = async (input: UpdateCompletedExerciseSetsInput) => {
    if (!id || !editingExercise) return;
    setIsSavingExerciseSets(true);
    try {
      const updated = await strengthApi.updateCompletedExerciseSets(id, editingExercise.id, input);
      setSession(updated);
      setIsInsightStale(true);
      success(`${editingExercise.exerciseNameSnapshot} atualizado • Volume da sessão recalculado`);
      setEditingExercise(null);
      setFocusSetId(null);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar alterações das séries.');
    } finally {
      setIsSavingExerciseSets(false);
    }
  };

  const handleRepeatWorkout = async () => {
    if (!id || !session || isRepeatingWorkout) return;
    setIsRepeatingWorkout(true);
    try {
      // Cria ficha temporária ou usa sessão para iniciar
      const tempRoutine = await strengthApi.createRoutine({
        name: `Treino de ${new Date(session.startedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`,
        sessionId: id,
      });
      const created = await strengthApi.startSession({
        operationId: randomUUID(),
        startedAt: new Date().toISOString(),
        routineId: tempRoutine.id,
      });
      // Remove a ficha temporária para não poluir a lista do usuário
      await strengthApi.deleteRoutine(tempRoutine.id).catch(() => {});
      setActiveSession(created);
      navigate('/strength/active');
    } catch (err: any) {
      if (err?.code === 'STRENGTH_SESSION_ALREADY_ACTIVE') {
        const active = await refreshSession().catch(() => null);
        if (active) {
          toastError('Você já tem um treino de musculação em andamento.');
          setIsRepeatingWorkout(false);
          return;
        }
      }
      toastError((err?.details as any)?.message || err?.message || 'Não foi possível iniciar o treino (verifique se já há um treino em andamento).');
      setIsRepeatingWorkout(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]" aria-busy="true">
        <p className="font-mono text-sm text-[#94A3B8] animate-pulse uppercase tracking-widest">
          Carregando…
        </p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4" role="alert">
        <p className="font-mono text-sm text-[#FF6B35] bg-[#FF6B35]/10 px-4 py-2 rounded-[4px] border border-[#FF6B35]/50">
          Sessão não encontrada no módulo de musculação.
        </p>
        <div className="flex gap-3">
          <button
            className="px-4 py-2 border border-white/[0.06] text-[#CBD5E1] hover:bg-[#0E1520] font-mono text-xs uppercase tracking-widest rounded-[2px]"
            onClick={() => navigate('/sessions')}
          >
            Voltar para Treinos
          </button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            className="text-[#FF6B4A] border-[#FF6B4A]/20 hover:bg-[#FF6B4A]/10 hover:border-[#FF6B4A]"
            isLoading={isDeleting}
            onClick={handleDelete}
          >
            Excluir Registro
          </Button>
        </div>
      </div>
    );
  }

  const date = `${new Date(session.startedAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })} às ${formatTime(session.startedAt)}`;

  const { primary: primaryExercises, stimulus: stimulusExercises } = partitionExercisesByRole(
    session.exercises
  );
  const hasStimulus = stimulusExercises.length > 0;
  const stimulusOnly = isStimulusOnlySession(session.exercises);
  const volumeBreakdown = calcSessionVolumeBreakdown(session.exercises);
  const validSetsBreakdown = calcValidSetsBreakdown(session.exercises);
  const detailsRpeMetrics = computeStrengthSessionRpeMetrics(
    session.exercises,
    session.durationSeconds / 60,
    session.rpe
  );
  const effectiveDetailsRpe = detailsRpeMetrics.effectiveSessionRpe ?? session.rpe ?? null;
  const effectiveDetailsSrpe =
    session.sRPE ??
    detailsRpeMetrics.calculatedSrpe ??
    (effectiveDetailsRpe != null
      ? Math.round(effectiveDetailsRpe * (session.durationSeconds / 60))
      : null);
  const effectiveDetailsRpeSource = session.rpeSource ?? detailsRpeMetrics.rpeSource;

  const renderExerciseCard = (exercise: StrengthExerciseEntry, isStimulus = false) => (
    <div
      key={exercise.id}
      className="flex flex-col bg-[#0E1520] border border-white/[0.06] rounded-[4px] overflow-hidden"
    >
      <div className="p-4 bg-[#0E1520] border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-sans font-bold text-[#F1F5F9]">
            {exercise.exerciseNameSnapshot}
          </h3>
          {isStimulus && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-sky-400/10 text-sky-300 border border-sky-400/25 font-mono text-[10px] uppercase font-bold tracking-widest">
              <Zap className="h-2.5 w-2.5" />
              ESTÍMULO
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setFocusSetId(null);
            setEditingExercise(exercise);
          }}
          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8] hover:text-[#C8FF47] px-2 py-1 rounded border border-white/[0.06] hover:border-[#C8FF47]/40 bg-[#151E2C]/60 transition-colors cursor-pointer shrink-0"
          aria-label={`Editar séries de ${exercise.exerciseNameSnapshot}`}
        >
          <Pencil className="h-3 w-3" />
          <span>Editar</span>
        </button>
      </div>

      <div className="flex flex-col">
        <div
          className="grid grid-cols-4 px-4 py-2 bg-[#0E1520] border-b border-white/[0.06] font-mono text-[10px] uppercase text-[#94A3B8] tracking-widest"
          aria-hidden="true"
        >
          <span>Série</span>
          <span>Reps</span>
          <span>Carga</span>
          <span>RPE</span>
        </div>

        {exercise.sets
          .filter((s) => s.status === 'completed')
          .map((set) => {
            const typeKey = normalizePrimarySetType(set.type);
            const typeMeta = SET_TYPE_META[typeKey];
            return (
              <button
                type="button"
                key={set.id}
                onClick={() => {
                  setFocusSetId(set.id);
                  setEditingExercise(exercise);
                }}
                title="Toque para editar esta série"
                className="w-full text-left grid grid-cols-4 items-center px-4 py-3 bg-[#0E1520] hover:bg-[#151E2C]/70 active:bg-[#1C2738] border-b border-white/[0.06]/50 font-mono text-sm text-[#F1F5F9] last:border-0 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[#94A3B8]">{set.setNumber}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9px] font-bold uppercase ${typeMeta.badgeClass}`}
                  >
                    {typeMeta.shortLabel}
                  </span>
                </div>
                <span>{set.reps ?? '—'}</span>
                <span>
                  {set.loadUnit === 'bodyweight'
                    ? 'Peso corp.'
                    : set.load != null
                    ? `${set.load} ${set.loadUnit}`
                    : '—'}
                </span>
                <span>{set.rpe ?? '—'}</span>
              </button>
            );
          })}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col max-w-2xl mx-auto w-full p-4 sm:p-0 gap-6 pb-24">
      <header className="flex items-center justify-between border-b border-white/[0.06] pb-4 flex-wrap gap-2">
        <button
          className="flex items-center gap-2 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
          onClick={() => navigate('/sessions')}
          aria-label="Voltar para Histórico"
        >
          <ArrowLeft className="h-4 w-4" />
          Histórico
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <ShareCardButton
            variant="pill"
            label="Compartilhar"
            onClick={() => setShowShareSheet(true)}
          />

          <Button
            variant="secondary"
            size="sm"
            leftIcon={routineSaved ? <Check className="h-3.5 w-3.5 text-[#C8FF47]" /> : <Bookmark className="h-3.5 w-3.5 text-[#9B7BFF]" />}
            onClick={() => {
              setRoutineName('');
              setRoutineDescription('');
              setIncludeStimulusInRoutine(false);
              setShowSaveRoutineModal(true);
            }}
            className="border-[#9B7BFF]/30 hover:border-[#9B7BFF]"
          >
            {routineSaved ? 'Ficha Salva' : 'Salvar como Ficha'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            isLoading={isRepeatingWorkout}
            leftIcon={<Play className="h-3.5 w-3.5 text-[#C8FF47]" />}
            onClick={handleRepeatWorkout}
            className="border-[#C8FF47]/30 hover:border-[#C8FF47] text-[#C8FF47]"
          >
            Repetir Treino
          </Button>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            className="text-[#FF6B4A] border-[#FF6B4A]/20 hover:bg-[#FF6B4A]/10 hover:border-[#FF6B4A]"
            onClick={() => setShowDeleteConfirm(true)}
          >
            Excluir
          </Button>
        </div>
      </header>

      <section className="flex flex-col p-4 bg-[#151E2C] border border-white/[0.06] rounded-[4px]">
        {!isEditingDate ? (
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="font-mono text-sm text-[#C8FF47]">{date}</p>
            <button
              type="button"
              onClick={() => {
                setEditStartedAt(toLocalInputDateTime(session.startedAt));
                setIsEditingDate(true);
              }}
              className="flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8] hover:text-[#C8FF47] px-2 py-1 rounded border border-white/[0.06] hover:border-[#C8FF47]/40 bg-[#0E1520] transition-colors"
              title="Editar data e hora"
            >
              <Pencil className="h-3 w-3" />
              <span>Editar</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 mb-3 p-3 bg-[#0E1520] border border-[#C8FF47]/30 rounded-[4px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Alterar Data e Hora do Treino
            </span>
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center min-w-0 overflow-hidden">
              <input
                type="datetime-local"
                value={editStartedAt}
                onChange={(e) => setEditStartedAt(e.target.value)}
                className="w-full min-w-0 max-w-full box-border flex-1 bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-sm rounded-[4px] px-3 py-2 outline-none"
              />
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsEditingDate(false)}
                  disabled={isSavingDate}
                >
                  Cancelar
                </Button>
                <Button
                  variant="tactile"
                  size="sm"
                  isLoading={isSavingDate}
                  onClick={handleSaveDate}
                >
                  Salvar
                </Button>
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#94A3B8] uppercase tracking-widest">
          {!isEditingDuration ? (
            <span className="inline-flex items-center gap-1.5 text-[#F1F5F9] font-bold">
              <span>{formatDuration(session.durationSeconds)}</span>
              <button
                type="button"
                onClick={() => {
                  setEditDurationMinutes(Math.max(1, Math.round(session.durationSeconds / 60)));
                  setIsEditingDuration(true);
                }}
                className="text-[#94A3B8] hover:text-[#C8FF47] p-0.5 rounded transition-colors"
                title="Editar duração"
                aria-label="Editar duração do treino"
              >
                <Pencil className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 bg-[#0E1520] p-1 rounded border border-[#C8FF47]/40 normal-case">
              <input
                id="edit-session-duration-input"
                type="number"
                min={1}
                max={1440}
                value={editDurationMinutes}
                onChange={(e) => setEditDurationMinutes(Number(e.target.value))}
                className="w-16 bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] font-mono text-xs rounded px-1.5 py-0.5 outline-none focus:border-[#C8FF47]"
                autoFocus
              />
              <span className="text-[#94A3B8] text-[10px]">min</span>
              <button
                type="button"
                disabled={isSavingDuration}
                onClick={handleSaveDuration}
                className="px-2 py-0.5 bg-[#C8FF47] text-[#0A0D14] font-mono text-[10px] font-bold rounded uppercase hover:bg-[#bce65c] disabled:opacity-50"
              >
                {isSavingDuration ? "..." : "Salvar"}
              </button>
              <button
                type="button"
                onClick={() => setIsEditingDuration(false)}
                className="px-1.5 py-0.5 text-[#94A3B8] hover:text-[#F1F5F9] font-mono text-[10px] rounded"
              >
                Cancelar
              </button>
            </span>
          )}
          <span className="text-[#1C2738]">/</span>
          <span>{session.exercises.length} exercícios</span>
          <span className="text-[#1C2738]">/</span>
          <span>{session.completedSets} séries</span>
          {session.totalVolumeKg != null && (
            <>
              <span className="text-[#1C2738]">/</span>
              <span>
                {formatWeight(session.totalVolumeKg, 0)}
              </span>
            </>
          )}
          {effectiveDetailsRpe != null && effectiveDetailsSrpe != null && (
            <>
              <span className="text-[#1C2738]">/</span>
              <span className="text-[#9B7BFF] font-semibold normal-case tabular-nums">
                Carga: {effectiveDetailsSrpe} AU (RPE{' '}
                {formatRpePtBr(
                  effectiveDetailsRpe,
                  effectiveDetailsRpeSource === 'valid_sets_avg'
                )}
                {effectiveDetailsRpeSource === 'valid_sets_avg'
                  ? ' • média VL'
                  : effectiveDetailsRpeSource === 'manual_fallback'
                    ? ' • manual'
                    : ''}
                )
              </span>
            </>
          )}
        </div>
        {stimulusOnly && (
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-sky-400/10 text-sky-300 border border-sky-400/25 font-mono text-[10px] uppercase font-bold tracking-widest">
              <Zap className="h-3 w-3" />
              Sessão de Estímulo
            </span>
          </div>
        )}
        {hasStimulus && !stimulusOnly && (
          <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] font-mono text-[11px] text-[#94A3B8] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Foco principal:{' '}
              <strong className="text-[#F1F5F9]">
                {volumeBreakdown.primaryVolumeKg != null
                  ? formatWeight(volumeBreakdown.primaryVolumeKg, 0)
                  : '—'}
              </strong>{' '}
              ({validSetsBreakdown.primaryValidSets} séries)
            </span>
            <span className="text-[#334155]">•</span>
            <span className="text-sky-300">
              Estímulo:{' '}
              <strong>
                {volumeBreakdown.stimulusVolumeKg != null
                  ? formatWeight(volumeBreakdown.stimulusVolumeKg, 0)
                  : '—'}
              </strong>{' '}
              ({validSetsBreakdown.stimulusValidSets} séries)
            </span>
          </div>
        )}
      </section>

      {/* Balanço de Batalha & Modo Sombra */}
      <BattleSummaryCard
        battleSnapshot={session.battleSnapshot}
        battleResult={session.battleResult ?? session.battleSnapshot?.battleResult}
      />

      {/* Insight de IA */}
      <StrengthInsightCard
        sessionId={id!}
        isDataStale={isInsightStale}
        onRegenerated={() => setIsInsightStale(false)}
      />

      <section className="flex flex-col gap-6">
        {primaryExercises.map((exercise) => renderExerciseCard(exercise, false))}

        {hasStimulus && (
          <div className="flex flex-col gap-4" data-testid="stimulus-exercises-section">
            <div className="flex items-center gap-2 pt-2 pb-1.5 border-b border-sky-400/20">
              <Zap className="h-3.5 w-3.5 text-sky-300 shrink-0" />
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-sky-300 font-bold">
                Estímulos Complementares ({stimulusExercises.length}{' '}
                {stimulusExercises.length === 1 ? 'exercício' : 'exercícios'} •{' '}
                {validSetsBreakdown.stimulusValidSets}{' '}
                {validSetsBreakdown.stimulusValidSets === 1 ? 'série' : 'séries'})
              </h2>
            </div>
            {stimulusExercises.map((exercise) => renderExerciseCard(exercise, true))}
          </div>
        )}
      </section>

      <EditCompletedExerciseSetsSheet
        isOpen={Boolean(editingExercise)}
        exercise={editingExercise}
        focusSetId={focusSetId}
        isSaving={isSavingExerciseSets}
        onClose={() => {
          if (!isSavingExerciseSets) {
            setEditingExercise(null);
            setFocusSetId(null);
          }
        }}
        onSave={handleSaveExerciseSets}
      />

      {session.notes && (
        <section className="flex flex-col gap-2 p-4 bg-[#0E1520] border border-white/[0.06] rounded-[4px]">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">Observações</h3>
          <p className="text-sm text-[#CBD5E1] text-pre-wrap">{session.notes}</p>
        </section>
      )}

      {/* Modal Salvar como Ficha */}
      {showSaveRoutineModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="p-6 max-w-md w-full bg-[#0E1520] border-[#9B7BFF]/40 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Bookmark className="h-5 w-5 text-[#9B7BFF]" />
              <h3 className="font-sans text-lg font-bold text-[#F1F5F9] ">
                Salvar como Ficha de Treino
              </h3>
            </div>
            <p className="font-mono text-xs text-[#94A3B8]">
              Os {session.exercises.length} exercícios e suas séries servirão de modelo para iniciar treinos futuros com 1 clique.
            </p>
            <form onSubmit={handleSaveAsRoutine} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-mono text-[10px] uppercase tracking-widest text-[#CBD5E1]">
                  Nome da Ficha *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Ex: Ficha A - Peito e Tríceps"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF] text-[#F1F5F9] font-sans text-sm rounded-[4px] px-3 py-2.5 outline-none"
                  autoFocus
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-mono text-[10px] uppercase tracking-widest text-[#CBD5E1]">
                  Descrição (Opcional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Ex: Foco em hipertrofia e progressão de carga"
                  value={routineDescription}
                  onChange={(e) => setRoutineDescription(e.target.value)}
                  className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF] text-[#F1F5F9] font-sans text-sm rounded-[4px] px-3 py-2.5 outline-none"
                />
              </div>
              {availablePlans.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <label className="font-mono text-[10px] uppercase tracking-widest text-[#CBD5E1]">
                    Salvar em
                  </label>
                  <select
                    value={targetPlanId}
                    onChange={(e) => setTargetPlanId(e.target.value)}
                    className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF] text-[#F1F5F9] font-sans text-sm rounded-[4px] px-3 py-2.5 outline-none"
                  >
                    <option value="">Fichas Avulsas</option>
                    {availablePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.isActive ? ' (Rotina Ativa)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {hasStimulus && (
                <label className="inline-flex items-center gap-2 font-sans text-xs text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeStimulusInRoutine}
                    onChange={(e) => setIncludeStimulusInRoutine(e.target.checked)}
                    className="rounded border-white/20 bg-[#151E2C] accent-sky-400"
                  />
                  <span>
                    Incluir exercícios de estímulo nesta ficha ({stimulusExercises.length})
                  </span>
                </label>
              )}
              <div className="flex gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowSaveRoutineModal(false)}
                  className="flex-1 justify-center"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="tactile"
                  isLoading={isSavingRoutine}
                  className="flex-1 justify-center"
                >
                  Salvar Ficha
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="p-6 max-w-sm w-full bg-[#0E1520] border-[#FF6B4A]/30 flex flex-col gap-4">
            <h3 className="font-sans text-lg font-bold text-[#FF6B4A] ">Excluir Sessão?</h3>
            <p className="font-mono text-xs text-[#CBD5E1]">Esta ação é irreversível. Os dados de telemetria desta sessão serão permanentemente removidos.</p>
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={() => setShowDeleteConfirm(false)} className="flex-1">Cancelar</Button>
              <Button
                variant="tactile"
                isLoading={isDeleting}
                onClick={handleDelete}
                className="flex-1 bg-[#FF6B4A]/20 text-[#FF6B4A] border-[#FF6B4A]/30 hover:bg-[#FF6B4A]/30"
              >
                Confirmar Exclusão
              </Button>
            </div>
          </Card>
        </div>
      )}

      {showShareSheet && (
        <ShareCardSheet
          isOpen={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          payload={buildWorkoutShareCardData(session, {
            athlete: buildAthleteSignature({ name: user?.name, ranking }),
          })}
        />
      )}
    </div>
  );
};
