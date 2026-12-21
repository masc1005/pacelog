import React, { useState } from 'react';
import {
  ROUTINE_SPLIT_LABELS,
  isStimulusExercise,
  type RoutinePlansOverviewDTO,
  type StrengthRoutinePlanDTO,
  type StrengthTemplateDTO,
} from '@pacelog/shared';
import {
  AlertTriangle,
  ChevronDown,
  Copy,
  FolderInput,
  Layers,
  Pencil,
  Play,
  Plus,
  Settings2,
  Trash2,
  Zap,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';

interface ActiveInjuryLite {
  region: string;
  severity: number;
  status: string;
}

interface ActiveRoutineSectionProps {
  overview: RoutinePlansOverviewDTO | null;
  isLoading: boolean;
  startingTemplateId: string | null;
  isGlobalStarting: boolean;
  activeInjuries?: ActiveInjuryLite[];
  onStartTemplate: (templateId: string) => void;
  onEditTemplate: (templateId: string) => void;
  onCreateTemplate: (routinePlanId?: string | null) => void;
  onDuplicateTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string, name: string) => void;
  onMoveTemplateToPlan: (templateId: string, planId: string) => void;
  onCreatePlan: () => void;
  onManagePlan: (plan: StrengthRoutinePlanDTO) => void;
  onActivatePlan: (planId: string) => void;
}

function summarizeTemplate(tpl: StrengthTemplateDTO) {
  const exercises = tpl.exercises ?? [];
  const primaryCount = exercises.filter((e) => !isStimulusExercise(e)).length;
  const stimulusCount = exercises.filter((e) => isStimulusExercise(e)).length;
  const validSets = exercises.reduce(
    (sum, ex) =>
      sum + (ex.sets ?? []).filter((s) => s.type !== 'warmup' && s.type !== 'prep').length,
    0
  );
  return {
    totalExercises: exercises.length,
    primaryCount,
    stimulusCount,
    validSets,
  };
}

function findInjuryWarning(
  tpl: StrengthTemplateDTO,
  activeInjuries: ActiveInjuryLite[]
): ActiveInjuryLite | null {
  if (!activeInjuries.length || !tpl.exercises?.length) return null;
  const muscles = new Set(
    tpl.exercises.map((e) => (e.primaryMuscleGroup || '').toLowerCase())
  );
  for (const inj of activeInjuries) {
    if (inj.severity < 4) continue;
    const reg = (inj.region || '').toLowerCase();
    for (const m of muscles) {
      if (m && (reg.includes(m) || m.includes(reg))) {
        return inj;
      }
    }
  }
  return null;
}

export const ActiveRoutineSection: React.FC<ActiveRoutineSectionProps> = ({
  overview,
  isLoading,
  startingTemplateId,
  isGlobalStarting,
  activeInjuries = [],
  onStartTemplate,
  onEditTemplate,
  onCreateTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onMoveTemplateToPlan,
  onCreatePlan,
  onManagePlan,
  onActivatePlan,
}) => {
  const [showOtherPlans, setShowOtherPlans] = useState(false);
  const [showStandalone, setShowStandalone] = useState(true);

  if (isLoading) {
    return (
      <Card className="p-4 bg-[#0E1520] border-white/[0.06] flex justify-center">
        <span className="font-sans text-xs text-[#94A3B8] animate-pulse">
          Carregando rotinas e fichas…
        </span>
      </Card>
    );
  }

  const activePlan = overview?.activePlan ?? null;
  const otherPlans = (overview?.plans ?? []).filter((p) => p.id !== activePlan?.id);
  const standaloneTemplates = overview?.standaloneTemplates ?? [];

  const renderTemplateRow = (
    tpl: StrengthTemplateDTO,
    index: number,
    options: { isNext?: boolean; isStandalone?: boolean } = {}
  ) => {
    const summary = summarizeTemplate(tpl);
    const isStartingThis = startingTemplateId === tpl.id;
    const isDisabled =
      isGlobalStarting || (!!startingTemplateId && !isStartingThis);
    const injuryWarning = findInjuryWarning(tpl, activeInjuries);
    const codeLabel = tpl.code || String.fromCharCode(65 + index);

    return (
      <div key={tpl.id} className="px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onEditTemplate(tpl.id)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <span
              className={`w-8 h-8 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 border ${
                options.isNext
                  ? 'bg-[#C8FF47]/15 text-[#C8FF47] border-[#C8FF47]/40'
                  : 'bg-[#151E2C] text-[#CBD5E1] border-white/[0.06]'
              }`}
            >
              {codeLabel}
            </span>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="font-sans text-sm font-semibold text-[#F1F5F9] group-hover:text-[#C8FF47] transition-colors truncate leading-tight">
                  {tpl.name}
                </h4>
                {options.isNext && (
                  <span className="px-1.5 py-0.5 rounded bg-[#C8FF47]/15 border border-[#C8FF47]/35 font-mono text-[9px] uppercase font-bold tracking-wider text-[#C8FF47]">
                    PRÓXIMO
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8] mt-0.5 flex-wrap">
                {summary.totalExercises === 0 ? (
                  <span className="text-[#64748B]">Sem exercícios — toque para montar</span>
                ) : summary.stimulusCount > 0 ? (
                  <>
                    <span>{summary.primaryCount} princ.</span>
                    <span>+</span>
                    <span className="text-sky-300 inline-flex items-center gap-0.5">
                      <Zap className="h-2.5 w-2.5" />
                      {summary.stimulusCount} estím.
                    </span>
                    <span>•</span>
                    <span>{summary.validSets} VL</span>
                  </>
                ) : (
                  <>
                    <span>{summary.totalExercises} exerc.</span>
                    <span>•</span>
                    <span>{summary.validSets} VL</span>
                  </>
                )}
                {tpl.estimatedMinutes ? (
                  <>
                    <span>•</span>
                    <span>~{tpl.estimatedMinutes} min</span>
                  </>
                ) : null}
              </div>
              {injuryWarning && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#FF6B4A] mt-0.5">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>
                    {injuryWarning.region} {injuryWarning.severity}/10
                  </span>
                </span>
              )}
            </div>
          </button>

          <Button
            variant={options.isNext ? 'primary' : 'secondary'}
            size="sm"
            isLoading={isStartingThis}
            disabled={isDisabled || summary.totalExercises === 0}
            onClick={() => onStartTemplate(tpl.id)}
            leftIcon={<Play className="h-3 w-3" />}
            className="shrink-0"
          >
            Iniciar
          </Button>
        </div>

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => onEditTemplate(tpl.id)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] transition-colors cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            <span>Editar</span>
          </button>
          <button
            type="button"
            onClick={() => onDuplicateTemplate(tpl.id)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] transition-colors cursor-pointer"
          >
            <Copy className="h-3 w-3" />
            <span>Duplicar</span>
          </button>
          {options.isStandalone && activePlan && (
            <button
              type="button"
              onClick={() => onMoveTemplateToPlan(tpl.id, activePlan.id)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans text-sky-300 hover:bg-sky-400/10 transition-colors cursor-pointer"
            >
              <FolderInput className="h-3 w-3" />
              <span>Mover p/ ativa</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteTemplate(tpl.id, tpl.name)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans text-[#64748B] hover:text-[#FF6B4A] hover:bg-[#FF6B4A]/10 transition-colors cursor-pointer"
            aria-label={`Excluir ficha ${tpl.name}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Minhas Rotinas e Fichas">
      {/* 1. Rotina Ativa */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="h-4 w-4 text-[#C8FF47] shrink-0" />
          <h3 className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
            {activePlan ? activePlan.name : 'Minhas Rotinas & Fichas'}
          </h3>
          {activePlan && (
            <span className="px-1.5 py-0.5 rounded bg-[#C8FF47]/15 border border-[#C8FF47]/35 font-mono text-[9px] uppercase font-bold tracking-wider text-[#C8FF47] shrink-0">
              ATIVA
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {activePlan && (
            <button
              type="button"
              onClick={() => onManagePlan(activePlan)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#151E2C] border border-white/[0.06] text-[11px] font-sans text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors cursor-pointer"
            >
              <Settings2 className="h-3 w-3" />
              <span>Gerenciar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreatePlan}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C8FF47]/10 border border-[#C8FF47]/30 text-[11px] font-mono font-bold text-[#C8FF47] hover:bg-[#C8FF47]/20 transition-colors cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Nova Rotina</span>
          </button>
        </div>
      </div>

      {activePlan ? (
        <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
          {(activePlan.templates ?? []).length === 0 ? (
            <div className="p-4 flex items-center justify-between gap-3">
              <span className="font-sans text-xs text-[#94A3B8]">
                Nenhuma ficha nesta rotina ainda.
              </span>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => onCreateTemplate(activePlan.id)}
              >
                Adicionar Ficha
              </Button>
            </div>
          ) : (
            <>
              {(activePlan.templates ?? []).map((tpl, idx) =>
                renderTemplateRow(tpl, idx, {
                  isNext: tpl.id === activePlan.nextSuggestedTemplateId,
                })
              )}
              <div className="px-4 py-2.5 bg-[#0E1520]/80 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                  {ROUTINE_SPLIT_LABELS[activePlan.splitType]}
                </span>
                <button
                  type="button"
                  onClick={() => onCreateTemplate(activePlan.id)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#C8FF47] hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Adicionar ficha</span>
                </button>
              </div>
            </>
          )}
        </Card>
      ) : (
        <Card className="p-4 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-3">
          <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
            Organize sua divisão semanal (ABC, Upper/Lower, PPL, ABCDE) com fila automática
            de próximo treino ou crie uma ficha avulsa do zero.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={onCreatePlan}
            >
              Criar Rotina
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => onCreateTemplate(null)}
            >
              Nova Ficha Avulsa
            </Button>
          </div>
        </Card>
      )}

      {/* 2. Outras Rotinas */}
      {otherPlans.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setShowOtherPlans((v) => !v)}
            className="flex items-center justify-between px-1 py-1 text-left cursor-pointer"
          >
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
              Outras Rotinas ({otherPlans.length})
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#64748B] transition-transform ${
                showOtherPlans ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>
          {showOtherPlans && (
            <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
              {otherPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
                      {plan.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {ROUTINE_SPLIT_LABELS[plan.splitType]} • {(plan.templates ?? []).length}{' '}
                      ficha(s)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onActivatePlan(plan.id)}
                    >
                      Ativar
                    </Button>
                    <button
                      type="button"
                      onClick={() => onManagePlan(plan)}
                      className="p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg cursor-pointer"
                      aria-label={`Gerenciar rotina ${plan.name}`}
                    >
                      <Settings2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* 3. Fichas Avulsas */}
      {standaloneTemplates.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1 py-1">
            <button
              type="button"
              onClick={() => setShowStandalone((v) => !v)}
              className="flex items-center gap-1.5 text-left cursor-pointer"
            >
              <ChevronDown
                className={`h-4 w-4 text-[#64748B] transition-transform ${
                  showStandalone ? 'rotate-0' : '-rotate-90'
                }`}
              />
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                Fichas Avulsas ({standaloneTemplates.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => onCreateTemplate(null)}
              className="font-mono text-[11px] text-[#94A3B8] hover:text-[#C8FF47] cursor-pointer"
            >
              + Nova Ficha
            </button>
          </div>
          {showStandalone && (
            <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
              {standaloneTemplates.map((tpl, idx) =>
                renderTemplateRow(tpl, idx, { isStandalone: true })
              )}
            </Card>
          )}
        </div>
      )}
    </section>
  );
};
