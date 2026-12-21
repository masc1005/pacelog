import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  calcTemplatePlannedVolumeByMuscle,
  estimateTemplateMinutes,
  isStimulusExercise,
  type Exercise,
  type ExerciseEntryRole,
  type StrengthRoutineExerciseTemplate,
  type StrengthRoutinePlanDTO,
  type StrengthRoutineSetTemplate,
  type StrengthSetType,
} from '@pacelog/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Clock,
  Minus,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { strengthApi } from '../../../services/strength.api';
import { useToast } from '../../../contexts/ToastContext';
import { Button } from '../../../components/ui/Button';
import { ExerciseSearch } from '../components/ExerciseSearch';
import { SET_TYPE_META, normalizePrimarySetType } from '../components/SetRow';

const REST_PRESETS = [60, 90, 120, 150];
const SET_TYPE_CYCLE: readonly ('warmup' | 'prep' | 'working')[] = ['warmup', 'prep', 'working'];

function buildDefaultSets(
  workingCount = 3,
  targetRepsMin = 8,
  targetRepsMax = 12,
  restSeconds = 90
): StrengthRoutineSetTemplate[] {
  return Array.from({ length: workingCount }, (_, idx) => ({
    setNumber: idx + 1,
    type: 'working',
    reps: targetRepsMin,
    targetRepsMin,
    targetRepsMax,
    loadUnit: 'kg',
    restSeconds,
  }));
}

export const TemplateEditorPage: React.FC = () => {
  const { templateId } = useParams<{ templateId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();

  const isEditing = Boolean(templateId);
  const initialPlanId = searchParams.get('planId') || '';

  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const [plans, setPlans] = useState<StrengthRoutinePlanDTO[]>([]);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [routinePlanId, setRoutinePlanId] = useState<string>(initialPlanId);
  const [exercises, setExercises] = useState<StrengthRoutineExerciseTemplate[]>([]);
  const [expandedIndices, setExpandedIndices] = useState<Record<number, boolean>>({});

  const [showExerciseSearch, setShowExerciseSearch] = useState(false);
  const [searchInitialRole, setSearchInitialRole] = useState<ExerciseEntryRole>('primary');

  useEffect(() => {
    strengthApi
      .getRoutinePlansOverview()
      .then((res) => setPlans(res?.plans ?? []))
      .catch(() => setPlans([]));
  }, []);

  useEffect(() => {
    if (!templateId) return;
    setIsLoading(true);
    strengthApi
      .getTemplateById(templateId)
      .then((tpl) => {
        setName(tpl.name);
        setCode(tpl.code ?? '');
        setRoutinePlanId(tpl.routinePlanId ?? '');
        setExercises(
          (tpl.exercises ?? []).map((ex, idx) => ({
            ...ex,
            order: idx,
            role: ex.role ?? 'primary',
            defaultRestSeconds: ex.defaultRestSeconds ?? ex.sets?.[0]?.restSeconds ?? 90,
            sets: (ex.sets ?? []).length > 0 ? ex.sets : buildDefaultSets(3),
          }))
        );
      })
      .catch(() => {
        toastError('Ficha não encontrada.');
        navigate('/sessions?tab=strength', { replace: true });
      })
      .finally(() => setIsLoading(false));
  }, [templateId, navigate, toastError]);

  const volumeByMuscle = useMemo(
    () => calcTemplatePlannedVolumeByMuscle(exercises),
    [exercises]
  );

  const estimatedMinutes = useMemo(
    () => estimateTemplateMinutes(exercises),
    [exercises]
  );

  const handleSelectExercise = (exercise: Exercise, role: ExerciseEntryRole) => {
    setShowExerciseSearch(false);
    const defaultRest = role === 'stimulus' ? 60 : 90;
    const defaultSetsCount = role === 'stimulus' ? 4 : 3;
    setExercises((prev) => [
      ...prev,
      {
        exerciseKey: exercise.key,
        exerciseNameSnapshot: exercise.name,
        primaryMuscleGroup: exercise.primaryMuscleGroup,
        equipment: exercise.equipment,
        order: prev.length,
        role,
        defaultRestSeconds: defaultRest,
        sets: buildDefaultSets(defaultSetsCount, role === 'stimulus' ? 10 : 8, 12, defaultRest),
      },
    ]);
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((ex, i) => ({ ...ex, order: i }));
    });
  };

  const toggleRole = (idx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i === idx
          ? { ...ex, role: isStimulusExercise(ex) ? 'primary' : 'stimulus' }
          : ex
      )
    );
  };

  const removeExercise = (idx: number) => {
    setExercises((prev) =>
      prev.filter((_, i) => i !== idx).map((ex, i) => ({ ...ex, order: i }))
    );
  };

  const adjustValidSetsCount = (idx: number, delta: -1 | 1) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== idx) return ex;
        const sets = [...(ex.sets ?? [])];
        if (delta > 0) {
          if (sets.length >= 15) return ex;
          const last = sets[sets.length - 1];
          sets.push({
            setNumber: sets.length + 1,
            type: 'working',
            reps: last?.reps ?? last?.targetRepsMin ?? 10,
            targetRepsMin: last?.targetRepsMin ?? last?.reps ?? 10,
            targetRepsMax: last?.targetRepsMax ?? 12,
            load: last?.load,
            loadUnit: last?.loadUnit ?? 'kg',
            restSeconds: ex.defaultRestSeconds ?? 90,
          });
        } else {
          if (sets.length <= 1) return ex;
          // Remove preferencialmente a última série válida
          const lastWorkingIdx = [...sets]
            .map((s, sIdx) => ({ s, sIdx }))
            .reverse()
            .find((x) => x.s.type !== 'warmup' && x.s.type !== 'prep')?.sIdx;
          sets.splice(lastWorkingIdx ?? sets.length - 1, 1);
        }
        return {
          ...ex,
          sets: sets.map((s, sIdx) => ({ ...s, setNumber: sIdx + 1 })),
        };
      })
    );
  };

  const updateExerciseRest = (idx: number, restSeconds: number) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i === idx
          ? {
              ...ex,
              defaultRestSeconds: restSeconds,
              sets: ex.sets.map((s) => ({ ...s, restSeconds })),
            }
          : ex
      )
    );
  };

  const updateExerciseRepsRange = (
    idx: number,
    field: 'targetRepsMin' | 'targetRepsMax',
    val: number | undefined
  ) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i === idx
          ? {
              ...ex,
              sets: ex.sets.map((s) => ({
                ...s,
                [field]: val,
                ...(field === 'targetRepsMin' && val ? { reps: val } : {}),
              })),
            }
          : ex
      )
    );
  };

  const updateExerciseNotes = (idx: number, notes: string) => {
    setExercises((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, notes: notes || undefined } : ex))
    );
  };

  const cycleSetType = (exIdx: number, setIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, si) => {
            if (si !== setIdx) return s;
            const curr = normalizePrimarySetType(s.type);
            const nextType: StrengthSetType =
              SET_TYPE_CYCLE[(SET_TYPE_CYCLE.indexOf(curr) + 1) % SET_TYPE_CYCLE.length];
            return { ...s, type: nextType };
          }),
        };
      })
    );
  };

  const handleSave = async () => {
    if (name.trim().length < 2 || isSaving) return;
    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        routinePlanId: routinePlanId || null,
        estimatedMinutes: exercises.length > 0 ? estimatedMinutes : undefined,
        exercises: exercises.map((ex, idx) => ({ ...ex, order: idx })),
      };

      if (isEditing && templateId) {
        await strengthApi.updateTemplate(templateId, payload);
        success(`Ficha "${payload.name}" atualizada!`);
      } else {
        await strengthApi.createTemplate(payload);
        success(`Ficha "${payload.name}" criada!`);
      }
      navigate('/sessions?tab=strength');
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar ficha.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <span className="font-mono text-xs text-[#94A3B8] uppercase tracking-widest animate-pulse">
          Carregando ficha…
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col max-w-2xl mx-auto w-full pb-28 font-sans">
      {/* Topo fixo */}
      <div className="sticky top-0 z-20 bg-[#0A0F18]/95 backdrop-blur-md border-b border-white/[0.06] px-4 py-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/sessions?tab=strength')}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar</span>
          </button>

          <Button
            variant="primary"
            size="sm"
            isLoading={isSaving}
            disabled={name.trim().length < 2}
            onClick={handleSave}
            leftIcon={<Check className="h-3.5 w-3.5" />}
          >
            Salvar Ficha
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="template-code-input"
            type="text"
            maxLength={4}
            placeholder="A"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label="Código da ficha"
            className="w-14 text-center bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#C8FF47] font-mono text-sm font-bold rounded-xl py-2 outline-none"
          />
          <input
            id="template-name-input"
            type="text"
            maxLength={60}
            placeholder="Nome da ficha (ex: Ombros + Estímulo Braços)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Nome da ficha"
            className="flex-1 bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-sm font-semibold rounded-xl px-3 py-2 outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="template-routine-select"
            className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] shrink-0"
          >
            Rotina:
          </label>
          <select
            id="template-routine-select"
            value={routinePlanId}
            onChange={(e) => setRoutinePlanId(e.target.value)}
            className="flex-1 bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-2.5 py-1.5 outline-none"
          >
            <option value="">Fichas Avulsas</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.isActive ? ' (Ativa)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Resumo ao vivo de volume por músculo */}
      {exercises.length > 0 && (
        <div
          className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-[#0E1520] border border-white/[0.06] flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px]"
          data-testid="template-live-volume-summary"
        >
          {volumeByMuscle.map((item) => (
            <span key={item.muscleGroup} className="text-[#CBD5E1]">
              <span className="capitalize">{item.muscleGroup}</span>:{' '}
              <strong className="text-[#C8FF47]">{item.totalValidSets} VL</strong>
            </span>
          ))}
          <span className="text-[#334155]">•</span>
          <span className="inline-flex items-center gap-1 text-[#94A3B8]">
            <Clock className="h-3 w-3" />~{estimatedMinutes} min
          </span>
        </div>
      )}

      {/* Lista de exercícios */}
      <div className="flex flex-col gap-3 p-4">
        {exercises.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-white/[0.1] text-center flex flex-col gap-1.5">
            <span className="font-mono text-xs uppercase tracking-wider text-[#F1F5F9]">
              Nenhum exercício nesta ficha
            </span>
            <span className="font-sans text-xs text-[#94A3B8]">
              Adicione exercícios principais e, se desejar, estímulos complementares abaixo.
            </span>
          </div>
        ) : (
          exercises.map((ex, idx) => {
            const isStimulus = isStimulusExercise(ex);
            const validCount = (ex.sets ?? []).filter(
              (s) => s.type !== 'warmup' && s.type !== 'prep'
            ).length;
            const firstSet = ex.sets?.[0];
            const rest = ex.defaultRestSeconds ?? firstSet?.restSeconds ?? 90;
            const isExpanded = Boolean(expandedIndices[idx]);

            return (
              <div
                key={`${ex.exerciseKey}-${idx}`}
                className="rounded-2xl bg-[#0E1520] border border-white/[0.06] overflow-hidden"
              >
                <div className="p-3.5 flex items-start justify-between gap-2 border-b border-white/[0.05]">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs text-[#64748B] font-bold">
                        #{idx + 1}
                      </span>
                      <h3 className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                        {ex.exerciseNameSnapshot}
                      </h3>
                      {ex.primaryMuscleGroup && (
                        <span className="px-1.5 py-0.5 rounded bg-[#151E2C] font-mono text-[9px] uppercase text-[#94A3B8]">
                          {ex.primaryMuscleGroup}
                        </span>
                      )}
                      {isStimulus && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-400/10 border border-sky-400/25 text-sky-300 font-mono text-[9px] uppercase font-bold">
                          <Zap className="h-2.5 w-2.5" />
                          ESTÍMULO
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleRole(idx)}
                      title={
                        isStimulus
                          ? 'Mover para Foco Principal'
                          : 'Marcar como Estímulo Complementar'
                      }
                      className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold border transition-colors cursor-pointer ${
                        isStimulus
                          ? 'bg-sky-400/15 border-sky-400/35 text-sky-300'
                          : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-sky-300'
                      }`}
                    >
                      <Zap className="h-3 w-3 inline mr-0.5" />
                      {isStimulus ? 'Estímulo' : 'Principal'}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveExercise(idx, -1)}
                      className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                      aria-label="Mover exercício para cima"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === exercises.length - 1}
                      onClick={() => moveExercise(idx, 1)}
                      className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                      aria-label="Mover exercício para baixo"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeExercise(idx)}
                      className="p-1 text-[#64748B] hover:text-[#FF6B4A] cursor-pointer"
                      aria-label={`Remover ${ex.exerciseNameSnapshot}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Controles rápidos: séries, faixa de reps e descanso */}
                <div className="p-3.5 flex flex-col gap-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                        Séries ({validCount} VL)
                      </span>
                      <div className="flex items-center justify-between bg-[#151E2C] border border-white/[0.06] rounded-lg px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => adjustValidSetsCount(idx, -1)}
                          className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                          aria-label="Diminuir séries"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                          {ex.sets.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustValidSetsCount(idx, 1)}
                          className="p-1 text-[#94A3B8] hover:text-[#C8FF47] cursor-pointer"
                          aria-label="Aumentar séries"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                        Faixa Reps
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={firstSet?.targetRepsMin ?? firstSet?.reps ?? 8}
                          onChange={(e) =>
                            updateExerciseRepsRange(
                              idx,
                              'targetRepsMin',
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          aria-label="Reps mínimas"
                          className="w-full bg-[#151E2C] border border-white/[0.06] rounded-lg px-2 py-1.5 font-mono text-xs text-[#F1F5F9] text-center outline-none"
                        />
                        <span className="text-[#64748B] text-xs">-</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={firstSet?.targetRepsMax ?? 12}
                          onChange={(e) =>
                            updateExerciseRepsRange(
                              idx,
                              'targetRepsMax',
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          aria-label="Reps máximas"
                          className="w-full bg-[#151E2C] border border-white/[0.06] rounded-lg px-2 py-1.5 font-mono text-xs text-[#F1F5F9] text-center outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                        Descanso
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {REST_PRESETS.slice(0, 2).map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => updateExerciseRest(idx, sec)}
                            className={`py-1.5 rounded-lg font-mono text-[10px] font-bold border transition-colors cursor-pointer ${
                              rest === sec
                                ? 'bg-[#C8FF47]/15 border-[#C8FF47]/40 text-[#C8FF47]'
                                : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8]'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Mais opções de descanso + nota + expandir séries */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1">
                      {REST_PRESETS.slice(2).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => updateExerciseRest(idx, sec)}
                          className={`px-2 py-0.5 rounded font-mono text-[10px] border transition-colors cursor-pointer ${
                            rest === sec
                              ? 'bg-[#C8FF47]/15 border-[#C8FF47]/40 text-[#C8FF47] font-bold'
                              : 'bg-[#151E2C] border-white/[0.06] text-[#64748B]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIndices((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <span>{isExpanded ? 'Ocultar séries' : 'Customizar AQ / PR / VL'}</span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={140}
                    placeholder="Dica de execução (ex: Banco a 30°, pausa 1s embaixo)"
                    value={ex.notes ?? ''}
                    onChange={(e) => updateExerciseNotes(idx, e.target.value)}
                    className="w-full bg-[#151E2C]/70 border border-white/[0.06] focus:border-[#C8FF47]/60 text-[#CBD5E1] font-sans text-xs rounded-lg px-2.5 py-1.5 outline-none placeholder:text-[#64748B]"
                  />

                  {isExpanded && (
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/[0.05]">
                      {ex.sets.map((set, sIdx) => {
                        const typeMeta = SET_TYPE_META[normalizePrimarySetType(set.type)];
                        return (
                          <div
                            key={sIdx}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#151E2C]"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-[#94A3B8]">
                                #{set.setNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => cycleSetType(idx, sIdx)}
                                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase cursor-pointer ${typeMeta.badgeClass}`}
                              >
                                {typeMeta.shortLabel}
                              </button>
                            </div>
                            <span className="font-mono text-[11px] text-[#CBD5E1]">
                              {set.targetRepsMin ?? set.reps ?? 10}
                              {set.targetRepsMax ? `–${set.targetRepsMax}` : ''} reps •{' '}
                              {set.restSeconds ?? rest}s
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Botões adicionar exercício */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 mt-1">
          <button
            type="button"
            id="btn-template-add-exercise"
            onClick={() => {
              setSearchInitialRole('primary');
              setShowExerciseSearch(true);
            }}
            className="w-full py-3.5 px-4 border border-[#9B7BFF]/35 text-[#9B7BFF] hover:bg-[#9B7BFF]/10 font-mono text-xs uppercase font-bold tracking-widest rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Adicionar Exercício</span>
          </button>
          <button
            type="button"
            id="btn-template-add-stimulus"
            onClick={() => {
              setSearchInitialRole('stimulus');
              setShowExerciseSearch(true);
            }}
            className="py-3.5 px-4 border border-sky-400/30 bg-sky-400/10 text-sky-300 hover:bg-sky-400/15 font-mono text-xs uppercase font-bold tracking-widest rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>+ Estímulo</span>
          </button>
        </div>
      </div>

      {/* Modal de busca de exercícios */}
      {showExerciseSearch &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowExerciseSearch(false);
            }}
          >
            <ExerciseSearch
              initialRole={searchInitialRole}
              existingExercises={exercises.map((e, i) => ({
                id: `${e.exerciseKey}-${i}`,
                exerciseKey: e.exerciseKey,
                exerciseNameSnapshot: e.exerciseNameSnapshot,
                primaryMuscleGroup: e.primaryMuscleGroup,
                order: i,
                role: e.role,
                sets: [],
              }))}
              onSelect={handleSelectExercise}
              onClose={() => setShowExerciseSearch(false)}
            />
          </div>,
          document.body
        )}
    </div>
  );
};
