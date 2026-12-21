import React, { useEffect, useState } from 'react';
import {
  ROUTINE_SPLIT_LABELS,
  type StrengthRoutinePlanDTO,
} from '@pacelog/shared';
import { ArrowDown, ArrowUp, Calendar, Check, Layers, Trash2 } from 'lucide-react';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { Button } from '../../../components/ui/Button';
import { strengthApi } from '../../../services/strength.api';
import { useToast } from '../../../contexts/ToastContext';

interface RoutineManagerSheetProps {
  isOpen: boolean;
  plan: StrengthRoutinePlanDTO | null;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}

const WEEKDAYS = [
  { key: 0, label: 'Seg' },
  { key: 1, label: 'Ter' },
  { key: 2, label: 'Qua' },
  { key: 3, label: 'Qui' },
  { key: 4, label: 'Sex' },
  { key: 5, label: 'Sáb' },
  { key: 6, label: 'Dom' },
];

export const RoutineManagerSheet: React.FC<RoutineManagerSheetProps> = ({
  isOpen,
  plan,
  onClose,
  onUpdated,
}) => {
  const { success, error: toastError } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [scheduleMap, setScheduleMap] = useState<Record<number, string>>({});
  const [showScheduleSection, setShowScheduleSection] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteTemplatesToo, setDeleteTemplatesToo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen || !plan) return;
    setName(plan.name);
    setDescription(plan.description ?? '');
    setOrderedIds(plan.templateOrder ?? (plan.templates ?? []).map((t) => t.id));
    setScheduleMap({});
    setShowScheduleSection(false);
    setConfirmDelete(false);
    setDeleteTemplatesToo(false);
  }, [isOpen, plan]);

  if (!plan) return null;

  const templatesById = new Map((plan.templates ?? []).map((t) => [t.id, t]));

  const moveTemplate = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= orderedIds.length) return;
    setOrderedIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSave = async () => {
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await strengthApi.updateRoutinePlan(plan.id, {
        name: name.trim(),
        description: description.trim() || null,
        templateOrder: orderedIds,
      });

      const scheduleMapping = Object.entries(scheduleMap)
        .filter(([, tid]) => Boolean(tid))
        .map(([weekday, templateId]) => ({
          weekday: Number(weekday),
          templateId,
        }));

      if (scheduleMapping.length > 0) {
        await strengthApi.linkRoutineToSchedule(plan.id, { mapping: scheduleMapping });
      }

      success('Rotina atualizada!');
      await onUpdated();
      onClose();
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar rotina.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await strengthApi.deleteRoutinePlan(plan.id, deleteTemplatesToo);
      success(
        deleteTemplatesToo
          ? `Rotina "${plan.name}" e suas fichas foram excluídas.`
          : `Rotina "${plan.name}" removida. Suas fichas foram movidas para Fichas Avulsas.`
      );
      await onUpdated();
      onClose();
    } catch (err: any) {
      toastError(err?.message || 'Erro ao excluir rotina.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving && !isDeleting) onClose();
      }}
      title="Gerenciar Rotina"
      subtitle={`${ROUTINE_SPLIT_LABELS[plan.splitType]} • ${(plan.templates ?? []).length} ficha(s)`}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center text-[#C8FF47]">
          <Layers className="h-4 w-4" />
        </div>
      }
      footer={
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isSaving || isDeleting}
            onClick={onClose}
            className="flex-1 justify-center"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            isLoading={isSaving}
            disabled={name.trim().length < 2 || isDeleting}
            onClick={handleSave}
            leftIcon={<Check className="h-4 w-4" />}
            className="flex-1 justify-center"
          >
            Salvar Rotina
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
            Nome da Rotina
          </label>
          <input
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-sm rounded-xl px-3.5 py-2.5 outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
            Nota do Ciclo
          </label>
          <input
            type="text"
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Opcional"
            className="w-full bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-xl px-3.5 py-2.5 outline-none"
          />
        </div>

        {/* Ordem da fila de fichas */}
        {orderedIds.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Ordem da fila automática
            </span>
            <div className="flex flex-col gap-1.5">
              {orderedIds.map((tid, idx) => {
                const tpl = templatesById.get(tid);
                if (!tpl) return null;
                return (
                  <div
                    key={tid}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#151E2C] border border-white/[0.06]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-[#0E1520] font-mono text-[10px] font-bold text-[#C8FF47] flex items-center justify-center shrink-0">
                        {tpl.code || String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-sans text-xs font-semibold text-[#F1F5F9] truncate">
                        {tpl.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTemplate(idx, -1)}
                        className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                        aria-label="Mover para cima"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedIds.length - 1}
                        onClick={() => moveTemplate(idx, 1)}
                        className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                        aria-label="Mover para baixo"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Vincular à Agenda Semanal */}
        {orderedIds.length > 0 && (
          <div className="flex flex-col gap-2 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setShowScheduleSection((v) => !v)}
              className="flex items-center justify-between text-left font-sans text-xs font-semibold text-[#F1F5F9] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#C8FF47]" />
                <span>Vincular fichas à Agenda Semanal</span>
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8]">
                {showScheduleSection ? 'Ocultar' : 'Configurar'}
              </span>
            </button>

            {showScheduleSection && (
              <div className="flex flex-col gap-2 pt-1">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-mono text-[11px] text-[#94A3B8] w-10">
                      {day.label}
                    </span>
                    <select
                      value={scheduleMap[day.key] ?? ''}
                      onChange={(e) =>
                        setScheduleMap((prev) => ({ ...prev, [day.key]: e.target.value }))
                      }
                      className="flex-1 bg-[#151E2C] border border-white/[0.08] text-[#F1F5F9] font-sans text-xs rounded-lg px-2.5 py-1.5 outline-none"
                    >
                      <option value="">— Não alterar —</option>
                      {orderedIds.map((tid) => {
                        const tpl = templatesById.get(tid);
                        if (!tpl) return null;
                        return (
                          <option key={tid} value={tid}>
                            {tpl.code ? `${tpl.code} — ` : ''}
                            {tpl.name}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Excluir Rotina */}
        <div className="pt-3 border-t border-white/[0.06] flex flex-col gap-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-sans text-[#FF6B4A] hover:underline self-start cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Excluir rotina</span>
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-[#FF6B4A]/10 border border-[#FF6B4A]/30 flex flex-col gap-2.5">
              <p className="font-sans text-xs text-[#F1F5F9]">
                Excluir a rotina <strong>{plan.name}</strong>? Por padrão suas fichas são
                mantidas em Fichas Avulsas.
              </p>
              <label className="inline-flex items-center gap-2 font-sans text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteTemplatesToo}
                  onChange={(e) => setDeleteTemplatesToo(e.target.checked)}
                  className="accent-[#FF6B4A]"
                />
                <span>Apagar também todas as fichas desta rotina</span>
              </label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 justify-center"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={isDeleting}
                  onClick={handleDelete}
                  className="flex-1 justify-center border-[#FF6B4A]/40 text-[#FF6B4A] hover:bg-[#FF6B4A]/20"
                >
                  Confirmar Exclusão
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppBottomSheet>
  );
};
