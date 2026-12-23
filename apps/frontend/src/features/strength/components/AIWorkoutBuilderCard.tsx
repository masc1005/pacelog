import React, { useEffect, useState } from 'react';
import {
  Play,
  Bookmark,
  RefreshCw,
  Trash2,
  Clock,
  Target,
  ChevronRight,
  ChevronDown,
  Zap,
} from 'lucide-react';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';
import { clsx } from 'clsx';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { strengthApi } from '../../../services/strength.api';
import { readinessApi } from '../../../services/readiness.api';
import { useToast } from '../../../contexts/ToastContext';
import type {
  GeneratedStrengthWorkoutDTO,
  StrengthRoutineDTO,
  StrengthRoutinePlanDTO,
  StrengthWorkoutGoal,
} from '@pacelog/shared';
import { formatAiModelLabel } from '@pacelog/shared';
import { useInjuries } from '../../injuries/hooks/useInjuries';

interface AIWorkoutBuilderCardProps {
  onStartGeneratedWorkout: (workout: GeneratedStrengthWorkoutDTO) => Promise<void>;
  onRoutineSaved: (routine: StrengthRoutineDTO) => void;
  disabled?: boolean;
}

const MUSCLE_PRESETS = [
  { key: 'peito', label: 'Peito' },
  { key: 'costas', label: 'Costas' },
  { key: 'ombros', label: 'Ombros' },
  { key: 'biceps', label: 'Bíceps' },
  { key: 'triceps', label: 'Tríceps' },
  { key: 'quadriceps', label: 'Quadríceps' },
  { key: 'posteriores', label: 'Posteriores' },
  { key: 'gluteos', label: 'Glúteos' },
  { key: 'panturrilhas', label: 'Panturrilhas' },
  { key: 'abdomen', label: 'Abdômen' },
];

const STIMULUS_PRESETS = [
  { key: 'biceps', label: 'Bíceps' },
  { key: 'triceps', label: 'Tríceps' },
  { key: 'panturrilhas', label: 'Panturrilha' },
  { key: 'abdomen', label: 'Abdômen' },
  { key: 'antebracos', label: 'Antebraço' },
  { key: 'ombros', label: 'Posterior de Ombro' },
];

const QUICK_SPLITS = [
  { label: 'Sugerir p/ Hoje', muscles: [] as string[], hint: 'IA analisa suas atividades dos últimos 7 dias' },
  { label: 'Push (Empurrar)', muscles: ['peito', 'ombros', 'triceps'], hint: 'Peito, Ombros e Tríceps' },
  { label: 'Pull (Puxar)', muscles: ['costas', 'biceps'], hint: 'Costas, Dorsal e Bíceps' },
  { label: 'Legs (Pernas)', muscles: ['quadriceps', 'posteriores', 'gluteos', 'panturrilhas'], hint: 'Inferiores completo' },
  { label: 'Upper Body', muscles: ['peito', 'costas', 'ombros', 'biceps', 'triceps'], hint: 'Superiores completo' },
];

const DURATION_OPTIONS = [30, 45, 60, 75];

const GOAL_OPTIONS: Array<{ key: StrengthWorkoutGoal; label: string }> = [
  { key: 'hypertrophy', label: 'Hipertrofia' },
  { key: 'strength', label: 'Força' },
  { key: 'endurance', label: 'Resistência' },
  { key: 'full_body', label: 'Funcional / Geral' },
];

export const AIWorkoutBuilderCard: React.FC<AIWorkoutBuilderCardProps> = ({
  onStartGeneratedWorkout,
  onRoutineSaved,
  disabled = false,
}) => {
  const { success, error: toastError } = useToast();
  const { injuries } = useInjuries();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [showStimulusSection, setShowStimulusSection] = useState(false);
  const [selectedStimulusMuscles, setSelectedStimulusMuscles] = useState<string[]>([]);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [goal, setGoal] = useState<StrengthWorkoutGoal>('hypertrophy');
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isSavingRoutine, setIsSavingRoutine] = useState(false);
  const [generatedWorkout, setGeneratedWorkout] = useState<GeneratedStrengthWorkoutDTO | null>(null);
  const [protectedRegions, setProtectedRegions] = useState<string[]>([]);
  const [availablePlans, setAvailablePlans] = useState<StrengthRoutinePlanDTO[]>([]);
  const [targetPlanId, setTargetPlanId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    readinessApi
      .getOverview()
      .then((res) => {
        if (res?.today?.soreRegions?.length) {
          setProtectedRegions(res.today.soreRegions);
        }
      })
      .catch(() => {});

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
  }, [isOpen]);

  const toggleMuscle = (muscleKey: string) => {
    setSelectedMuscles((prev) =>
      prev.includes(muscleKey)
        ? prev.filter((m) => m !== muscleKey)
        : [...prev, muscleKey]
    );
  };

  const toggleStimulusMuscle = (muscleKey: string) => {
    setSelectedStimulusMuscles((prev) =>
      prev.includes(muscleKey)
        ? prev.filter((m) => m !== muscleKey)
        : [...prev, muscleKey]
    );
  };

  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const readiness = await readinessApi.getOverview().catch(() => null);
      setProtectedRegions(readiness?.today?.soreRegions ?? []);
      const result = await strengthApi.generateWorkoutWithAI({
        prompt: customPrompt.trim() || undefined,
        muscleGroups: selectedMuscles.length > 0 ? selectedMuscles : undefined,
        stimulusMuscleGroups:
          selectedStimulusMuscles.length > 0 ? selectedStimulusMuscles : undefined,
        durationMinutes,
        goal,
        readinessScore: readiness?.today?.readinessScore,
        muscleRecovery: readiness?.today?.muscleRecovery,
        soreRegions: readiness?.today?.soreRegions,
      });
      setGeneratedWorkout(result);
    } catch (err: any) {
      toastError(err?.message || 'Não foi possível gerar o treino com a IA Personal.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRemoveGeneratedExercise = (indexToRemove: number) => {
    if (!generatedWorkout) return;
    const updatedExercises = generatedWorkout.exercises
      .filter((_, idx) => idx !== indexToRemove)
      .map((ex, idx) => ({ ...ex, order: idx }));

    setGeneratedWorkout({
      ...generatedWorkout,
      exercises: updatedExercises,
    });
  };

  const handleStartNow = async () => {
    if (!generatedWorkout || generatedWorkout.exercises.length === 0) return;
    setIsStarting(true);
    try {
      await onStartGeneratedWorkout(generatedWorkout);
      setIsOpen(false);
    } finally {
      setIsStarting(false);
    }
  };

  const handleSaveAsRoutine = async () => {
    if (!generatedWorkout || generatedWorkout.exercises.length === 0 || isSavingRoutine) return;
    setIsSavingRoutine(true);
    try {
      const saved =
        typeof strengthApi.createTemplate === 'function'
          ? await strengthApi.createTemplate({
              name: generatedWorkout.name,
              description: generatedWorkout.description,
              routinePlanId: targetPlanId || null,
              exercises: generatedWorkout.exercises,
            })
          : await strengthApi.createRoutine({
              name: generatedWorkout.name,
              description: generatedWorkout.description,
              exercises: generatedWorkout.exercises,
            });
      onRoutineSaved(saved as StrengthRoutineDTO);
      success(
        targetPlanId
          ? `Ficha "${saved.name}" salva na sua rotina!`
          : `Ficha "${saved.name}" salva nas suas fichas!`
      );
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar ficha gerada.');
    } finally {
      setIsSavingRoutine(false);
    }
  };

  const hasActiveInjury = injuries.some(
    (item) => item.status === 'active' || item.status === 'recovering'
  );

  return (
    <>
      {/* Banner compacto em #9B7BFF (cor exclusiva de IA, sem texto truncado) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={disabled}
        className="w-full px-4 py-3 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-[#9B7BFF]/25 hover:border-[#9B7BFF]/45 flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-50 cursor-pointer group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#9B7BFF]/15 flex items-center justify-center shrink-0">
            <VelocityAiIcon className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                Montar Treino com IA
              </span>
              <Badge variant="ai" size="sm">
                IA
              </Badge>
              {hasActiveInjury && (
                <Badge variant="amber" size="sm">
                  Dor protegida
                </Badge>
              )}
            </div>
            <span className="font-sans text-xs text-[#94A3B8]">
              Prescrição por foco muscular, tempo disponível e prontidão
            </span>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-[#9B7BFF] shrink-0 transition-transform group-hover:translate-x-0.5" />
      </button>

      <AppBottomSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Montar Treino com IA"
        subtitle="Prescrição adaptativa por grupamento, tempo e prontidão"
        closeLabel="Fechar gerador de treino"
        icon={
          <div className="w-9 h-9 rounded-xl bg-[#9B7BFF]/15 flex items-center justify-center">
            <VelocityAiIcon className="h-4 w-4" />
          </div>
        }
        footer={
          generatedWorkout && generatedWorkout.exercises.length > 0 ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                variant="primary"
                size="md"
                isLoading={isStarting}
                disabled={disabled || isSavingRoutine}
                onClick={handleStartNow}
                leftIcon={<Play className="h-4 w-4 fill-current" />}
                className="flex-1 justify-center"
              >
                Iniciar Este Treino
              </Button>
              <Button
                variant="secondary"
                size="md"
                isLoading={isSavingRoutine}
                disabled={disabled || isStarting}
                onClick={handleSaveAsRoutine}
                leftIcon={<Bookmark className="h-4 w-4 text-[#9B7BFF]" />}
                className="flex-1 justify-center"
              >
                {targetPlanId ? 'Salvar na Rotina' : 'Salvar nas Fichas'}
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-4">
          {/* Atalhos rápidos de divisão */}
          <div className="flex flex-col gap-2">
            <span className="font-sans text-xs font-medium text-[#94A3B8]">
              Divisão rápida
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SPLITS.map((split) => {
                const isSelected =
                  split.muscles.length === selectedMuscles.length &&
                  split.muscles.every((m) => selectedMuscles.includes(m));
                return (
                  <button
                    key={split.label}
                    type="button"
                    onClick={() => setSelectedMuscles(split.muscles)}
                    title={split.hint}
                    className={clsx(
                      'px-3 py-1.5 rounded-full font-sans text-xs font-medium transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[#9B7BFF]/20 text-[#C4B5FD] font-semibold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                    )}
                  >
                    {split.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seleção fina por grupamento muscular */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-medium text-[#94A3B8]">
                Foco muscular {selectedMuscles.length === 0 && '(automático pelos últimos 7 dias)'}
              </span>
              {selectedMuscles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedMuscles([])}
                  className="font-sans text-xs text-[#9B7BFF] hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLE_PRESETS.map((m) => {
                const active = selectedMuscles.includes(m.key);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleMuscle(m.key)}
                    className={clsx(
                      'px-2.5 py-1 rounded-full text-xs font-sans transition-colors cursor-pointer',
                      active
                        ? 'bg-[#9B7BFF]/20 text-[#C4B5FD] font-semibold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                    )}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seção recolhível discreta: + Estímulo complementar (opcional) */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowStimulusSection((prev) => !prev)}
              className="flex items-center justify-between text-left font-sans text-xs font-medium text-sky-300/90 hover:text-sky-300 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                <span>
                  + Estímulo complementar (opcional)
                  {selectedStimulusMuscles.length > 0 && ` (${selectedStimulusMuscles.length})`}
                </span>
              </span>
              <ChevronDown
                className={clsx(
                  'h-3.5 w-3.5 transition-transform',
                  showStimulusSection && 'rotate-180'
                )}
              />
            </button>
            {showStimulusSection && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {STIMULUS_PRESETS.map((m) => {
                  const active = selectedStimulusMuscles.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleStimulusMuscle(m.key)}
                      className={clsx(
                        'px-2.5 py-1 rounded-full text-xs font-sans transition-colors cursor-pointer border',
                        active
                          ? 'bg-sky-400/15 text-sky-300 border-sky-400/35 font-semibold'
                          : 'bg-[#151E2C] text-[#94A3B8] border-transparent hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tempo disponível e Objetivo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <span className="font-sans text-xs font-medium text-[#94A3B8] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Tempo disponível
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {DURATION_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={clsx(
                      'py-2 rounded-xl font-mono text-xs transition-colors cursor-pointer',
                      durationMinutes === mins
                        ? 'bg-[#9B7BFF]/20 text-[#C4B5FD] font-bold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:bg-[#1C2738]'
                    )}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-sans text-xs font-medium text-[#94A3B8] flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5" /> Objetivo
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {GOAL_OPTIONS.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => setGoal(g.key)}
                    className={clsx(
                      'py-2 px-2.5 rounded-xl font-sans text-xs transition-colors truncate cursor-pointer',
                      goal === g.key
                        ? 'bg-[#9B7BFF]/20 text-[#C4B5FD] font-semibold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:bg-[#1C2738]'
                    )}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pedido personalizado livre */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="ai-personal-prompt"
              className="font-sans text-xs font-medium text-[#94A3B8]"
            >
              Instruções para a IA (opcional)
            </label>
            <input
              id="ai-personal-prompt"
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Ex: Priorizar halteres e polia, evitar agachamento livre…"
              maxLength={300}
              className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#9B7BFF]/60 text-[#F1F5F9] font-sans text-xs rounded-xl px-3.5 py-2.5 outline-none placeholder:text-[#64748B]"
            />
          </div>

          {protectedRegions.length > 0 && (
            <div className="rounded-xl bg-[#FF6B4A]/12 px-3.5 py-2.5 font-sans text-xs text-[#FF6B4A]">
              IA protegendo hoje: <strong>{protectedRegions.join(', ')}</strong>. Exercícios que sobrecarregam essas regiões serão evitados.
            </div>
          )}

          <Button
            variant="ai"
            size="md"
            isLoading={isGenerating}
            disabled={disabled || isStarting}
            onClick={handleGenerate}
            leftIcon={
              generatedWorkout ? (
                <RefreshCw className="h-4 w-4" />
              ) : (
                <VelocityAiIcon className="h-4 w-4" variant="mono" />
              )
            }
            className="w-full justify-center"
          >
            {generatedWorkout ? 'Gerar Outra Sugestão' : 'Sugerir Treino com IA'}
          </Button>

          {/* Preview do treino gerado */}
          {generatedWorkout && (
            <div className="p-4 rounded-2xl bg-[#151E2C] flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-sans text-base font-bold text-[#F1F5F9]">
                      {generatedWorkout.name}
                    </h3>
                    {generatedWorkout.modelUsed && (
                      <Badge variant="ai" size="sm">
                        {formatAiModelLabel(generatedWorkout.modelUsed)}
                      </Badge>
                    )}
                  </div>
                  <p className="font-sans text-xs text-[#94A3B8]">
                    {generatedWorkout.description}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#0E1520] font-sans text-xs text-[#CBD5E1] leading-relaxed">
                <strong className="font-sans text-[11px] font-semibold text-[#9B7BFF] block mb-0.5">
                  Racional da IA:
                </strong>
                {generatedWorkout.rationale}
              </div>

              {availablePlans.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="ai-builder-plan-select"
                    className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] shrink-0"
                  >
                    Salvar em:
                  </label>
                  <select
                    id="ai-builder-plan-select"
                    value={targetPlanId}
                    onChange={(e) => setTargetPlanId(e.target.value)}
                    className="flex-1 bg-[#0E1520] border border-white/[0.08] text-[#F1F5F9] font-sans text-xs rounded-lg px-2.5 py-1.5 outline-none"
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

              <div className="flex flex-col gap-2">
                <span className="font-sans text-xs font-medium text-[#94A3B8]">
                  Exercícios selecionados ({generatedWorkout.exercises.length})
                </span>
                <div className="divide-y divide-white/[0.05] rounded-xl bg-[#0E1520] overflow-hidden">
                  {generatedWorkout.exercises.map((ex, idx) => {
                    const firstSet = ex.sets?.[0];
                    return (
                      <div
                        key={`${ex.exerciseKey}-${idx}`}
                        className="p-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs text-[#9B7BFF] font-bold">
                              #{idx + 1}
                            </span>
                            <span className="font-sans text-xs text-[#F1F5F9] font-semibold truncate">
                              {ex.exerciseNameSnapshot}
                            </span>
                            {ex.role === 'stimulus' && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-400/10 text-sky-300 border border-sky-400/25 font-mono text-[9px] uppercase font-bold tracking-wider">
                                <Zap className="h-2.5 w-2.5" />
                                ESTÍMULO
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[11px] text-[#94A3B8]">
                            <span>
                              {ex.sets?.length || 3}×{firstSet?.reps || 10}
                            </span>
                            {firstSet?.load != null && firstSet.load > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-[#34D399]">
                                  {firstSet.load} {firstSet.loadUnit || 'kg'}
                                </span>
                              </>
                            )}
                            {firstSet?.restSeconds && (
                              <>
                                <span>•</span>
                                <span>{firstSet.restSeconds}s</span>
                              </>
                            )}
                          </div>
                          {ex.notes && (
                            <span className="font-sans text-[11px] text-[#64748B]">
                              {ex.notes}
                            </span>
                          )}
                        </div>

                        {generatedWorkout.exercises.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGeneratedExercise(idx)}
                            className="p-1.5 text-[#64748B] hover:text-[#FF6B4A] rounded-lg transition-colors shrink-0 cursor-pointer"
                            title="Remover exercício da sugestão"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </AppBottomSheet>
    </>
  );
};
