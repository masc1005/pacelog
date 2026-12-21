import React, { useEffect, useState } from 'react';
import {
  ROUTINE_GOALS,
  ROUTINE_GOAL_LABELS,
  ROUTINE_SPLIT_LABELS,
  ROUTINE_SPLIT_TYPES,
  SPLIT_DEFAULT_TEMPLATES,
  type RoutineGoal,
  type RoutineSplitType,
  type StrengthRoutinePlanDTO,
} from '@pacelog/shared';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { clsx } from 'clsx';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { Button } from '../../../components/ui/Button';
import { strengthApi } from '../../../services/strength.api';
import { useToast } from '../../../contexts/ToastContext';

interface RoutinePlanSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (plan: StrengthRoutinePlanDTO) => void;
}

interface TemplateStubDraft {
  code: string;
  name: string;
}

export const RoutinePlanSheet: React.FC<RoutinePlanSheetProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { success, error: toastError } = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [splitType, setSplitType] = useState<RoutineSplitType>('abc');
  const [goal, setGoal] = useState<RoutineGoal>('hypertrophy');
  const [isActive, setIsActive] = useState(true);
  const [stubs, setStubs] = useState<TemplateStubDraft[]>(SPLIT_DEFAULT_TEMPLATES.abc);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setName('');
    setDescription('');
    setSplitType('abc');
    setGoal('hypertrophy');
    setIsActive(true);
    setStubs(SPLIT_DEFAULT_TEMPLATES.abc.map((item) => ({ ...item })));
  }, [isOpen]);

  const handleSelectSplit = (nextSplit: RoutineSplitType) => {
    setSplitType(nextSplit);
    setStubs(SPLIT_DEFAULT_TEMPLATES[nextSplit].map((item) => ({ ...item })));
  };

  const handleAddStub = () => {
    if (stubs.length >= 10) return;
    const nextLetter = String.fromCharCode(65 + stubs.length);
    setStubs((prev) => [...prev, { code: nextLetter, name: `Treino ${nextLetter}` }]);
  };

  const handleRemoveStub = (idx: number) => {
    setStubs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = async () => {
    if (!name.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const validStubs = stubs
        .filter((s) => s.name.trim().length >= 2)
        .map((s) => ({
          code: s.code.trim().slice(0, 4) || undefined,
          name: s.name.trim(),
        }));

      const created = await strengthApi.createRoutinePlan({
        name: name.trim(),
        description: description.trim() || undefined,
        splitType,
        goal,
        isActive,
        initialTemplates: validStubs,
      });
      success(`Rotina "${created.name}" criada!`);
      onCreated(created);
      onClose();
    } catch (err: any) {
      toastError(err?.message || 'Não foi possível criar a rotina.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="Nova Rotina de Treino"
      subtitle={
        step === 1
          ? 'Passo 1 de 2 — Identidade e divisão do ciclo'
          : 'Passo 2 de 2 — Esqueleto de fichas da rotina'
      }
      icon={
        <div className="w-9 h-9 rounded-xl bg-[#C8FF47]/15 flex items-center justify-center text-[#C8FF47]">
          <Layers className="h-4 w-4" />
        </div>
      }
      footer={
        step === 1 ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              className="flex-1 justify-center"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={name.trim().length < 2}
              onClick={() => setStep(2)}
              className="flex-1 justify-center"
            >
              Próximo: Fichas
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={() => setStep(1)}
              className="flex-1 justify-center"
            >
              Voltar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              onClick={handleCreate}
              className="flex-1 justify-center"
            >
              Criar Rotina
            </Button>
          </div>
        )
      }
    >
      {step === 1 ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="routine-plan-name"
              className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]"
            >
              Nome da Rotina *
            </label>
            <input
              id="routine-plan-name"
              type="text"
              maxLength={60}
              placeholder="Ex: Hipertrofia ABCDE — Ciclo Dez/26"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-sm rounded-xl px-3.5 py-2.5 outline-none"
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="routine-plan-desc"
              className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]"
            >
              Nota do Ciclo (opcional)
            </label>
            <input
              id="routine-plan-desc"
              type="text"
              maxLength={200}
              placeholder="Ex: Foco em deltoide lateral e braços 2x/sem"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-xl px-3.5 py-2.5 outline-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Divisão rápida
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ROUTINE_SPLIT_TYPES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleSelectSplit(st)}
                  className={clsx(
                    'px-3 py-1.5 rounded-full font-mono text-xs transition-colors cursor-pointer border',
                    splitType === st
                      ? 'bg-[#C8FF47]/15 text-[#C8FF47] border-[#C8FF47]/40 font-bold'
                      : 'bg-[#151E2C] text-[#94A3B8] border-white/[0.06] hover:text-[#F1F5F9]'
                  )}
                >
                  {ROUTINE_SPLIT_LABELS[st]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Objetivo do ciclo
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ROUTINE_GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={clsx(
                    'px-3 py-1.5 rounded-full font-sans text-xs transition-colors cursor-pointer border',
                    goal === g
                      ? 'bg-[#F1F5F9]/15 text-[#F1F5F9] border-white/25 font-semibold'
                      : 'bg-[#151E2C] text-[#94A3B8] border-white/[0.06] hover:text-[#F1F5F9]'
                  )}
                >
                  {ROUTINE_GOAL_LABELS[g]}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#151E2C] border border-white/[0.06] cursor-pointer">
            <div className="flex flex-col">
              <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                Definir como Rotina Ativa
              </span>
              <span className="font-sans text-[11px] text-[#94A3B8]">
                Aparece em destaque no topo de Musculação com fila automática
              </span>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#C8FF47]"
            />
          </label>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="font-sans text-xs text-[#94A3B8]">
            Renomeie as fichas iniciais da divisão{' '}
            <strong className="text-[#F1F5F9]">{ROUTINE_SPLIT_LABELS[splitType]}</strong>.
            Depois você poderá montar os exercícios de cada ficha em 1 toque.
          </p>

          <div className="flex flex-col gap-2">
            {stubs.map((stub, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2 rounded-xl bg-[#151E2C] border border-white/[0.06]"
              >
                <input
                  type="text"
                  maxLength={4}
                  value={stub.code}
                  onChange={(e) =>
                    setStubs((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, code: e.target.value.toUpperCase() } : item
                      )
                    )
                  }
                  aria-label={`Código da ficha ${idx + 1}`}
                  className="w-12 text-center bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] text-[#C8FF47] font-mono text-xs font-bold rounded-lg py-2 outline-none"
                />
                <input
                  type="text"
                  maxLength={60}
                  value={stub.name}
                  onChange={(e) =>
                    setStubs((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  placeholder={`Treino ${idx + 1}`}
                  aria-label={`Nome da ficha ${idx + 1}`}
                  className="flex-1 bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-3 py-2 outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveStub(idx)}
                  className="p-2 text-[#64748B] hover:text-[#FF6B4A] rounded-lg transition-colors cursor-pointer"
                  aria-label={`Remover ficha ${idx + 1}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {stubs.length < 10 && (
            <button
              type="button"
              onClick={handleAddStub}
              className="w-full py-2.5 rounded-xl border border-dashed border-white/[0.14] hover:border-[#C8FF47]/50 bg-[#151E2C]/40 font-mono text-xs font-semibold text-[#CBD5E1] hover:text-[#C8FF47] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar ficha à divisão</span>
            </button>
          )}
        </div>
      )}
    </AppBottomSheet>
  );
};
