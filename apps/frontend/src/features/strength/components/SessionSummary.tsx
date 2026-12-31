import React, { useEffect, useMemo, useState } from 'react';
import {
  calcSessionVolumeBreakdown,
  calcValidSetsBreakdown,
  computeStrengthSessionRpeMetrics,
  detectTemplateSessionDiff,
  formatRpePtBr,
  partitionExercisesByRole,
  type CompletedStrengthSession,
  type StrengthExerciseEntry,
  type StrengthRoutinePlanDTO,
  type StrengthTemplateDTO,
} from '@pacelog/shared';
import { formatDuration } from '../hooks/useSessionTimer';
import { strengthApi } from '../../../services/strength.api';
import { useToast } from '../../../contexts/ToastContext';
import { useSettings } from '../../../hooks/useSettings';
import { Bookmark, Check, Clock, Zap } from 'lucide-react';
import { detectForgottenTimer } from '../utils/strengthOptimistic.utils';
import { normalizePrimarySetType } from './SetRow';
import { SessionRpeCard } from './SessionRpeCard';
import { BattleSummaryCard } from './BattleSummaryCard';

interface SessionSummaryProps {
  session: CompletedStrengthSession;
  onSave: (customDurationMinutes?: number, fallbackRpe?: number | null) => void;
  onEdit: () => void;
  isSaving?: boolean;
}

export const SessionSummary: React.FC<SessionSummaryProps> = ({
  session,
  onSave,
  onEdit,
  isSaving = false,
}) => {
  const { success, error: toastError } = useToast();
  const { formatWeight, formatTime } = useSettings();
  const [showRoutineInput, setShowRoutineInput] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [targetPlanId, setTargetPlanId] = useState<string>('');
  const [availablePlans, setAvailablePlans] = useState<StrengthRoutinePlanDTO[]>([]);
  const [includeStimulusInRoutine, setIncludeStimulusInRoutine] = useState(false);
  const [isCreatingRoutine, setIsCreatingRoutine] = useState(false);
  const [routineSaved, setRoutineSaved] = useState(false);

  // Detecção de alterações na ficha original (Fluxo 3)
  const [sourceTemplate, setSourceTemplate] = useState<StrengthTemplateDTO | null>(null);
  const [templateDiffState, setTemplateDiffState] = useState<'pending' | 'updated' | 'dismissed'>('pending');
  const [isUpdatingSourceTemplate, setIsUpdatingSourceTemplate] = useState(false);

  useEffect(() => {
    if (typeof strengthApi.getRoutinePlansOverview === 'function') {
      strengthApi
        .getRoutinePlansOverview()
        .then((res) => {
          const plans = res?.plans ?? [];
          setAvailablePlans(plans);
          if (res?.activePlan?.id) {
            setTargetPlanId(res.activePlan.id);
          }
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!session.templateId || typeof strengthApi.getTemplateById !== 'function') return;
    strengthApi
      .getTemplateById(session.templateId)
      .then((tpl) => setSourceTemplate(tpl))
      .catch(() => setSourceTemplate(null));
  }, [session.templateId]);

  const templateDiff = useMemo(() => {
    if (!sourceTemplate) return { hasDiff: false, addedStimulusOnly: false };
    return detectTemplateSessionDiff(sourceTemplate.exercises ?? [], session.exercises ?? []);
  }, [sourceTemplate, session.exercises]);

  const handleUpdateSourceTemplate = async () => {
    if (!sourceTemplate || isUpdatingSourceTemplate) return;
    setIsUpdatingSourceTemplate(true);
    try {
      const updatedExercises = session.exercises.map((ex, idx) => {
        const completed = (ex.sets ?? []).filter((s) => s.status === 'completed');
        const setsSource = completed.length > 0 ? completed : ex.sets ?? [];
        return {
          exerciseKey: ex.exerciseKey,
          exerciseNameSnapshot: ex.exerciseNameSnapshot,
          primaryMuscleGroup: ex.primaryMuscleGroup,
          equipment: ex.equipment,
          order: idx,
          role: ex.role ?? 'primary',
          stimulusGoal: ex.stimulusGoal,
          defaultRestSeconds: setsSource[0]?.restSeconds ?? 90,
          notes: ex.notes,
          sets: setsSource.map((s, sIdx) => ({
            setNumber: sIdx + 1,
            type: s.type ?? 'working',
            reps: s.reps,
            load: s.load,
            loadUnit: s.loadUnit ?? 'kg',
            restSeconds: s.restSeconds,
          })),
        };
      });
      await strengthApi.updateTemplate(sourceTemplate.id, { exercises: updatedExercises });
      setTemplateDiffState('updated');
      success(`Ficha "${sourceTemplate.name}" atualizada com os ajustes deste treino!`);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar ficha original.');
    } finally {
      setIsUpdatingSourceTemplate(false);
    }
  };
  const [durationMinutes, setDurationMinutes] = useState<number>(() =>
    Math.max(1, Math.round(session.durationSeconds / 60))
  );
  const [fallbackRpe, setFallbackRpe] = useState<number | null>(() => {
    if (session.rpeSource === 'manual_fallback') {
      return session.rpe ?? null;
    }
    if (!session.rpeSource && session.rpe != null) {
      return session.rpe;
    }
    return null;
  });

  const rpeMetrics = useMemo(
    () => computeStrengthSessionRpeMetrics(session.exercises, durationMinutes, fallbackRpe),
    [session.exercises, durationMinutes, fallbackRpe]
  );

  const { primary: primaryExercises, stimulus: stimulusExercises } = useMemo(
    () => partitionExercisesByRole(session.exercises),
    [session.exercises]
  );
  const volumeBreakdown = useMemo(
    () => calcSessionVolumeBreakdown(session.exercises),
    [session.exercises]
  );
  const validSetsBreakdown = useMemo(
    () => calcValidSetsBreakdown(session.exercises),
    [session.exercises]
  );
  const hasStimulus = stimulusExercises.length > 0;

  const forgottenCheck = React.useMemo(() => {
    const refTime = session.finishedAt ? new Date(session.finishedAt).getTime() : Date.now();
    return detectForgottenTimer(session, refTime) || detectForgottenTimer(session, Date.now());
  }, [session]);

  const startTime = formatTime(session.startedAt);
  const endTime = formatTime(session.finishedAt);

  const handleCreateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routineName.trim() || isCreatingRoutine) return;
    setIsCreatingRoutine(true);
    try {
      if (typeof strengthApi.createTemplate === 'function') {
        await strengthApi.createTemplate({
          name: routineName.trim(),
          routinePlanId: targetPlanId || null,
          sessionId: session.id,
          includeStimulus: hasStimulus ? includeStimulusInRoutine : true,
        });
      } else {
        await strengthApi.createRoutine({
          name: routineName.trim(),
          sessionId: session.id,
          includeStimulus: hasStimulus ? includeStimulusInRoutine : true,
        });
      }
      setRoutineSaved(true);
      setShowRoutineInput(false);
      success(`Ficha "${routineName.trim()}" salva para seus próximos treinos!`);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar ficha.');
    } finally {
      setIsCreatingRoutine(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto w-full" aria-label="Resumo da sessão">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="font-sans text-2xl font-bold text-[#F1F5F9] ">
          Resumo da sessão
        </h2>

        {!routineSaved ? (
          <button
            type="button"
            onClick={() => setShowRoutineInput((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#9B7BFF]/15 border border-[#9B7BFF]/40 text-[#9B7BFF] hover:bg-[#9B7BFF]/25 font-mono text-xs uppercase tracking-wider transition-colors"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Salvar como Ficha</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#C8FF47]/15 border border-[#C8FF47]/40 text-[#C8FF47] font-mono text-xs uppercase tracking-wider">
            <Check className="h-3.5 w-3.5" />
            <span>Ficha Salva</span>
          </span>
        )}
      </div>

      <BattleSummaryCard
        battleSnapshot={session.battleSnapshot}
        battleResult={session.battleResult ?? session.battleSnapshot?.battleResult}
      />

      {sourceTemplate && templateDiff.hasDiff && templateDiffState === 'pending' && (
        <div
          className="p-4 rounded-[4px] bg-[#0E1520] border border-[#C8FF47]/35 flex flex-col gap-2.5"
          data-testid="template-diff-prompt"
        >
          <p className="font-sans text-xs text-[#F1F5F9]">
            Você ajustou <strong>{sourceTemplate.name}</strong> durante o treino
            {templateDiff.addedStimulusOnly ? ' (estímulos complementares adicionados)' : ''}.
            Deseja atualizar a ficha fixa?
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setTemplateDiffState('dismissed')}
              disabled={isUpdatingSourceTemplate}
              className="px-3 py-1.5 rounded-[4px] border border-white/[0.08] text-[#94A3B8] hover:text-[#F1F5F9] font-mono text-[11px] uppercase cursor-pointer"
            >
              Manter ficha original
            </button>
            <button
              type="button"
              onClick={handleUpdateSourceTemplate}
              disabled={isUpdatingSourceTemplate}
              className="px-3.5 py-1.5 rounded-[4px] bg-[#C8FF47] text-[#0A0D14] hover:bg-[#bce65c] font-mono text-[11px] uppercase font-bold cursor-pointer disabled:opacity-50"
            >
              {isUpdatingSourceTemplate ? 'Atualizando…' : `Atualizar ${sourceTemplate.name}`}
            </button>
          </div>
        </div>
      )}

      {showRoutineInput && (
        <form
          onSubmit={handleCreateRoutine}
          className="flex flex-col gap-3 p-4 bg-[#0E1520] border border-[#9B7BFF]/40 rounded-[4px]"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              placeholder="Nome da Ficha (ex: Ficha A - Superiores)"
              value={routineName}
              onChange={(e) => setRoutineName(e.target.value)}
              className="flex-1 bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF] text-[#F1F5F9] font-sans text-sm rounded-[4px] px-3 py-2 outline-none"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowRoutineInput(false)}
                className="px-3 py-2 border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] font-mono text-xs uppercase rounded-[4px]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isCreatingRoutine}
                className="px-4 py-2 bg-[#9B7BFF] text-white hover:bg-[#9333EA] font-mono text-xs uppercase font-bold rounded-[4px] disabled:opacity-50"
              >
                {isCreatingRoutine ? 'Salvando…' : 'Confirmar'}
              </button>
            </div>
          </div>
          {availablePlans.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="summary-save-plan-select"
                className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] shrink-0"
              >
                Salvar em:
              </label>
              <select
                id="summary-save-plan-select"
                value={targetPlanId}
                onChange={(e) => setTargetPlanId(e.target.value)}
                className="flex-1 bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] font-sans text-xs rounded-[4px] px-2.5 py-1.5 outline-none"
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
        </form>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="flex flex-col p-4 bg-[#151E2C] border border-white/[0.06] rounded-[4px] col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">Duração</span>
            <span className="font-mono text-[10px] text-[#9B7BFF]">
              {formatDuration(durationMinutes * 60)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="summary-duration-input"
              type="number"
              min={1}
              max={1440}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Math.max(1, Math.min(1440, Number(e.target.value) || 1)))}
              className="w-20 bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-lg font-bold rounded px-2 py-0.5 outline-none"
              aria-label="Duração em minutos"
            />
            <span className="font-mono text-xs text-[#94A3B8]">min</span>
          </div>
          {forgottenCheck && durationMinutes !== forgottenCheck.durationUntilLastSetMinutes && (
            <button
              type="button"
              onClick={() => setDurationMinutes(forgottenCheck.durationUntilLastSetMinutes)}
              className="mt-2 text-left font-mono text-[10px] text-[#FFB800] bg-[#FFB800]/10 border border-[#FFB800]/30 hover:bg-[#FFB800]/20 p-1.5 rounded transition-colors flex items-center gap-1.5 leading-tight"
            >
              <Clock className="h-3 w-3 shrink-0 text-[#FFB800]" />
              <span>Esqueceu o timer aberto? Usar tempo até a última série ({forgottenCheck.durationUntilLastSetMinutes} min)</span>
            </button>
          )}
        </div>
        <SummaryStat
          label="Exercícios"
          value={String(session.exercises.length)}
        />
        <SummaryStat
          label="Séries"
          value={`${session.completedSets}/${session.totalSets}`}
        />
        <SummaryStat
          label="Repetições"
          value={String(session.totalReps)}
        />
        {session.totalVolumeKg != null && (
          <SummaryStat
            label="Volume"
            value={formatWeight(session.totalVolumeKg, 0)}
          />
        )}
        {session.estimatedOneRepMax != null && (
          <SummaryStat
            label="1RM estimado"
            value={formatWeight(session.estimatedOneRepMax, 1)}
          />
        )}
        <SummaryStat label="Início" value={startTime} />
        <SummaryStat label="Término" value={endTime} />
      </div>

      {/* RPE Automático da Sessão (média VL) ou Fallback 1-10 */}
      <SessionRpeCard
        metrics={rpeMetrics}
        durationMinutes={durationMinutes}
        fallbackRpe={fallbackRpe}
        onChangeFallbackRpe={setFallbackRpe}
        onBackToSets={onEdit}
      />

      {hasStimulus && (
        <div className="px-3.5 py-2 rounded-[4px] bg-[#0E1520] border border-white/[0.06] font-mono text-[11px] text-[#94A3B8] flex flex-wrap items-center gap-x-2 gap-y-1">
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

      <div className="flex flex-col gap-2 mt-4">
        {primaryExercises.length > 0 && (
          <>
            <h3 className="font-mono text-xs uppercase tracking-widest text-[#94A3B8] mb-2">
              {hasStimulus ? 'Exercícios do Treino' : 'Exercícios Concluídos'}
            </h3>
            {primaryExercises.map((exercise) => (
              <SummaryExerciseRow key={exercise.id} exercise={exercise} />
            ))}
          </>
        )}

        {hasStimulus && (
          <div className="flex flex-col gap-2 mt-3">
            <div className="flex items-center gap-2 py-1.5 border-b border-sky-400/20">
              <Zap className="h-3.5 w-3.5 text-sky-300 shrink-0" />
              <h3 className="font-mono text-[11px] uppercase tracking-widest text-sky-300 font-bold">
                Estímulos Complementares ({stimulusExercises.length}{' '}
                {stimulusExercises.length === 1 ? 'exercício' : 'exercícios'} •{' '}
                {validSetsBreakdown.stimulusValidSets}{' '}
                {validSetsBreakdown.stimulusValidSets === 1 ? 'série' : 'séries'})
              </h3>
            </div>
            {stimulusExercises.map((exercise) => (
              <SummaryExerciseRow key={exercise.id} exercise={exercise} isStimulus />
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
        <button
          id="btn-edit-session"
          className="flex items-center justify-center gap-2 py-4 px-4 bg-[#0E1520] border border-white/[0.06] text-[#CBD5E1] hover:bg-[#1C2738] hover:text-[#F1F5F9] font-mono text-sm uppercase font-bold tracking-widest rounded-[2px] transition-colors"
          onClick={onEdit}
          disabled={isSaving}
        >
          Voltar e editar
        </button>
        <button
          id="btn-save-session"
          className="flex items-center justify-center gap-2 py-4 px-4 bg-[#C8FF47] text-[#0A0D14] hover:bg-[#bce65c] font-mono text-xs sm:text-sm uppercase font-bold tracking-wider rounded-[2px] transition-colors shadow-[0_0_20px_rgba(212,246,132,0.2)] hover:shadow-[0_0_30px_rgba(212,246,132,0.4)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          onClick={() =>
            onSave(
              durationMinutes,
              rpeMetrics.rpeSource === 'manual_fallback' ? fallbackRpe : undefined
            )
          }
          disabled={isSaving}
        >
          {isSaving
            ? 'Salvando…'
            : rpeMetrics.calculatedSrpe !== null && rpeMetrics.effectiveSessionRpe !== null
              ? `Salvar Sessão • ${rpeMetrics.calculatedSrpe} AU (RPE ${formatRpePtBr(rpeMetrics.effectiveSessionRpe, rpeMetrics.rpeSource === 'valid_sets_avg')})`
              : 'Salvar Sessão'}
        </button>
      </div>
    </div>
  );
};

function SummaryExerciseRow({
  exercise,
  isStimulus = false,
}: {
  exercise: StrengthExerciseEntry;
  isStimulus?: boolean;
}) {
  const completedSets = exercise.sets.filter((s) => s.status === 'completed');
  const warmupCount = completedSets.filter((s) => normalizePrimarySetType(s.type) === 'warmup').length;
  const prepCount = completedSets.filter((s) => normalizePrimarySetType(s.type) === 'prep').length;
  const workingCount = completedSets.filter((s) => normalizePrimarySetType(s.type) === 'working').length;

  return (
    <div className="flex items-center justify-between p-4 bg-[#0E1520] border border-white/[0.06] rounded-[4px] flex-wrap gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-sans font-bold text-[#F1F5F9]">
          {exercise.exerciseNameSnapshot}
        </span>
        {isStimulus && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-sky-400/10 text-sky-300 border border-sky-400/25 font-mono text-[9px] uppercase font-bold tracking-widest">
            <Zap className="h-2.5 w-2.5" />
            ESTÍMULO
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 font-mono text-xs">
        {warmupCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#FFB800]/15 text-[#FFB800] border border-[#FFB800]/40 text-[10px]">
            {warmupCount} AQ
          </span>
        )}
        {prepCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#5CA9E6]/15 text-[#5CA9E6] border border-[#5CA9E6]/40 text-[10px]">
            {prepCount} PR
          </span>
        )}
        {workingCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#C8FF47]/15 text-[#C8FF47] border border-[#C8FF47]/40 text-[10px]">
            {workingCount} VL
          </span>
        )}
        <span className="text-[#C8FF47] font-bold">
          {completedSets.length} séries
        </span>
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col p-4 bg-[#151E2C] border border-white/[0.06] rounded-[4px]">
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] mb-1">{label}</span>
      <span className="font-sans text-lg font-bold text-[#F1F5F9]">{value}</span>
    </div>
  );
}
