import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Dumbbell,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  getExerciseRole,
  type CompletedExerciseSetItemInput,
  type ExerciseEntryRole,
  type LoadUnit,
  type StrengthExerciseEntry,
  type StrengthSetType,
  type UpdateCompletedExerciseSetsInput,
} from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { Button } from '../../../components/ui/Button';
import { SET_TYPE_META, normalizePrimarySetType } from './SetRow';
import { randomUUID } from '../../../lib/utils';

interface EditableSetDraft {
  id: string;
  isExisting: boolean;
  type: StrengthSetType;
  repsText: string;
  loadText: string;
  loadUnit: LoadUnit;
  rpeText: string;
}

const SET_TYPE_CYCLE: readonly ('warmup' | 'prep' | 'working')[] = ['warmup', 'prep', 'working'];

export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function parseIntInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (cleaned === '') return null;
  const num = Number(cleaned);
  return Number.isInteger(num) ? num : null;
}

export function swapRepsAndLoadText(
  repsText: string,
  loadText: string
): { repsText: string; loadText: string } {
  const parsedReps = parseIntInput(repsText);
  const parsedLoad = parseDecimalInput(loadText);
  return {
    repsText: parsedLoad != null ? String(Math.max(1, Math.round(parsedLoad))) : loadText,
    loadText: parsedReps != null ? String(parsedReps) : repsText,
  };
}

export function computeDraftVolumeKg(drafts: EditableSetDraft[]): number {
  let total = 0;
  for (const d of drafts) {
    if (d.loadUnit === 'bodyweight' || d.loadUnit === 'assisted' || d.loadUnit === 'none') continue;
    const reps = parseIntInput(d.repsText);
    const load = parseDecimalInput(d.loadText);
    if (reps == null || reps <= 0 || load == null || load < 0) continue;
    const kg = d.loadUnit === 'lb' ? load * 0.453592 : load;
    total += kg * reps;
  }
  return Math.round(total * 10) / 10;
}

function toInitialDrafts(exercise: StrengthExerciseEntry): EditableSetDraft[] {
  const completedSets = exercise.sets.filter((s) => s.status === 'completed');
  const source = completedSets.length > 0 ? completedSets : exercise.sets;
  return source.map((s) => ({
    id: s.id,
    isExisting: true,
    type: normalizePrimarySetType(s.type),
    repsText: s.reps != null ? String(s.reps) : '',
    loadText: s.load != null ? String(s.load) : '0',
    loadUnit: s.loadUnit ?? 'kg',
    rpeText: s.rpe != null ? String(s.rpe) : '',
  }));
}

export interface EditCompletedExerciseSetsSheetProps {
  isOpen: boolean;
  exercise: StrengthExerciseEntry | null;
  focusSetId?: string | null;
  isSaving?: boolean;
  onClose: () => void;
  onSave: (input: UpdateCompletedExerciseSetsInput) => Promise<void>;
}

export const EditCompletedExerciseSetsSheet: React.FC<EditCompletedExerciseSetsSheetProps> = ({
  isOpen,
  exercise,
  focusSetId,
  isSaving = false,
  onClose,
  onSave,
}) => {
  const [drafts, setDrafts] = useState<EditableSetDraft[]>([]);
  const [draftRole, setDraftRole] = useState<ExerciseEntryRole>('primary');
  const [initialSignature, setInitialSignature] = useState<string>('');
  const [initialVolumeKg, setInitialVolumeKg] = useState<number>(0);
  const focusInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !exercise) return;
    const nextDrafts = toInitialDrafts(exercise);
    const nextRole = getExerciseRole(exercise);
    setDrafts(nextDrafts);
    setDraftRole(nextRole);
    setInitialSignature(JSON.stringify({ drafts: nextDrafts, role: nextRole }));
    setInitialVolumeKg(computeDraftVolumeKg(nextDrafts));
  }, [isOpen, exercise]);

  useEffect(() => {
    if (!isOpen || !focusSetId) return;
    const timer = window.setTimeout(() => {
      focusInputRef.current?.focus();
      focusInputRef.current?.select();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, focusSetId]);

  const currentVolumeKg = useMemo(() => computeDraftVolumeKg(drafts), [drafts]);
  const hasChanges = useMemo(
    () => JSON.stringify({ drafts, role: draftRole }) !== initialSignature,
    [drafts, draftRole, initialSignature]
  );

  const maxLoadInExercise = useMemo(() => {
    let max = 0;
    for (const d of drafts) {
      const val = parseDecimalInput(d.loadText);
      if (val != null && val > max) max = val;
    }
    return max;
  }, [drafts]);

  const validationError = useMemo(() => {
    if (drafts.length === 0) return 'Mantenha pelo menos 1 série no exercício.';
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      const reps = parseIntInput(d.repsText);
      if (reps == null || reps < 1 || reps > 200) {
        return `Série ${i + 1}: informe repetições inteiras entre 1 e 200.`;
      }
      const load = parseDecimalInput(d.loadText);
      if (load == null || load < 0 || load > 1000) {
        return `Série ${i + 1}: informe carga entre 0 e 1000 ${d.loadUnit}.`;
      }
      if (d.rpeText.trim() !== '') {
        const rpe = parseDecimalInput(d.rpeText);
        if (rpe == null || rpe < 1 || rpe > 10) {
          return `Série ${i + 1}: RPE deve estar entre 1 e 10.`;
        }
      }
    }
    return null;
  }, [drafts]);

  const handleCycleType = (id: string) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const curr = normalizePrimarySetType(item.type);
        const nextIdx = (SET_TYPE_CYCLE.indexOf(curr) + 1) % SET_TYPE_CYCLE.length;
        return { ...item, type: SET_TYPE_CYCLE[nextIdx] };
      })
    );
  };

  const handleUpdateField = (
    id: string,
    field: 'repsText' | 'loadText' | 'rpeText',
    value: string
  ) => {
    setDrafts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSwapRepsAndLoad = (id: string) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          ...swapRepsAndLoadText(item.repsText, item.loadText),
        };
      })
    );
  };

  const handleRemoveSet = (id: string) => {
    setDrafts((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleAddSet = () => {
    setDrafts((prev) => {
      const last = prev[prev.length - 1];
      return [
        ...prev,
        {
          id: randomUUID(),
          isExisting: false,
          type: last?.type ?? 'working',
          repsText: last?.repsText || '10',
          loadText: last?.loadText || '0',
          loadUnit: last?.loadUnit ?? 'kg',
          rpeText: last?.rpeText ?? '',
        },
      ];
    });
  };

  const handleSubmit = async () => {
    if (validationError || !hasChanges || isSaving) return;

    const payloadSets: CompletedExerciseSetItemInput[] = drafts.map((d) => {
      const reps = parseIntInput(d.repsText)!;
      const load = parseDecimalInput(d.loadText)!;
      const rpe = d.rpeText.trim() !== '' ? parseDecimalInput(d.rpeText) : null;
      return {
        ...(d.isExisting ? { id: d.id } : {}),
        type: d.type,
        reps,
        load,
        loadUnit: d.loadUnit,
        rpe: rpe ?? null,
        completed: true,
      };
    });

    await onSave({ sets: payloadSets, role: draftRole });
  };

  if (!exercise) return null;

  const volumeChanged = Math.abs(currentVolumeKg - initialVolumeKg) >= 0.1;

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={exercise.exerciseNameSnapshot}
      subtitle={`Volume: ${initialVolumeKg.toLocaleString('pt-BR')} kg → ${currentVolumeKg.toLocaleString('pt-BR')} kg`}
      icon={<Dumbbell className="h-4 w-4 text-[#C8FF47]" />}
      maxWidthClassName="sm:max-w-xl"
      footer={
        <div className="flex flex-col gap-2">
          {validationError && (
            <p className="font-mono text-[11px] text-[#FF6B4A]" role="alert">
              {validationError}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-[11px] text-[#94A3B8]">
              {volumeChanged ? (
                <span>
                  Novo volume:{' '}
                  <strong className="text-[#C8FF47]">
                    {currentVolumeKg.toLocaleString('pt-BR')} kg
                  </strong>
                </span>
              ) : (
                <span>Toque em AQ/PR/VL ou use ⇄ para inverter</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onClose}
                disabled={isSaving}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="tactile"
                size="sm"
                isLoading={isSaving}
                disabled={!hasChanges || Boolean(validationError) || isSaving}
                onClick={() => void handleSubmit()}
                className="bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] disabled:opacity-40"
              >
                Salvar alterações
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-2.5">
        {/* Toggle Foco Principal ↔ Estímulo */}
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
            Papel no treino
          </span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#151E2C] border border-white/[0.06]" role="group" aria-label="Papel do exercício no treino">
            <button
              type="button"
              onClick={() => setDraftRole('primary')}
              aria-pressed={draftRole === 'primary'}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase font-bold tracking-wider transition-colors cursor-pointer ${
                draftRole === 'primary'
                  ? 'bg-[#0E1520] text-[#F1F5F9] border border-white/[0.1]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              Foco Principal
            </button>
            <button
              type="button"
              onClick={() => setDraftRole('stimulus')}
              aria-pressed={draftRole === 'stimulus'}
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase font-bold tracking-wider transition-colors inline-flex items-center gap-1 cursor-pointer ${
                draftRole === 'stimulus'
                  ? 'bg-sky-400/15 text-sky-300 border border-sky-400/30'
                  : 'text-[#94A3B8] hover:text-sky-300'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>Estímulo</span>
            </button>
          </div>
        </div>

        {drafts.map((draft, idx) => {
          const typeKey = normalizePrimarySetType(draft.type);
          const typeMeta = SET_TYPE_META[typeKey];
          const repsVal = parseIntInput(draft.repsText);
          const loadVal = parseDecimalInput(draft.loadText);
          const looksSwapped =
            repsVal != null &&
            loadVal != null &&
            repsVal >= 30 &&
            loadVal > 0 &&
            loadVal < 10 &&
            maxLoadInExercise >= 20;

          return (
            <div
              key={draft.id}
              className={`rounded-xl p-3 border flex flex-col gap-2 transition-colors ${
                draft.id === focusSetId
                  ? 'bg-[#151E2C] border-[#C8FF47]/45'
                  : looksSwapped
                    ? 'bg-[#151E2C]/90 border-[#F59E0B]/40'
                    : 'bg-[#151E2C]/80 border-white/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#94A3B8]">
                    Série {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCycleType(draft.id)}
                    title="Toque para alternar AQ ↔ PR ↔ VL"
                    className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase cursor-pointer transition-opacity hover:opacity-85 ${typeMeta.badgeClass}`}
                  >
                    {typeMeta.shortLabel}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSwapRepsAndLoad(draft.id)}
                    title="Inverter Reps ↔ Carga"
                    aria-label={`Inverter reps e carga da série ${idx + 1}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.08] font-mono text-[10px] font-semibold text-[#CBD5E1] hover:text-[#C8FF47] transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    <span>Inverter</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveSet(draft.id)}
                    disabled={drafts.length <= 1}
                    title={
                      drafts.length <= 1
                        ? 'O exercício precisa ter pelo menos 1 série'
                        : `Remover série ${idx + 1}`
                    }
                    aria-label={`Remover série ${idx + 1}`}
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#FF6B4A] hover:bg-[#FF6B4A]/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Reps
                  </span>
                  <input
                    ref={draft.id === focusSetId ? focusInputRef : undefined}
                    type="text"
                    inputMode="numeric"
                    aria-label={`Repetições da série ${idx + 1}`}
                    value={draft.repsText}
                    onChange={(e) => handleUpdateField(draft.id, 'repsText', e.target.value)}
                    className="w-full rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2.5 py-2 font-mono text-sm text-[#F1F5F9] outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    Carga ({draft.loadUnit === 'bodyweight' ? 'kg' : draft.loadUnit})
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Carga da série ${idx + 1}`}
                    value={draft.loadText}
                    onChange={(e) => handleUpdateField(draft.id, 'loadText', e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2.5 py-2 font-mono text-sm text-[#F1F5F9] outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    RPE
                  </span>
                  <select
                    aria-label={`RPE da série ${idx + 1}`}
                    value={draft.rpeText}
                    onChange={(e) => handleUpdateField(draft.id, 'rpeText', e.target.value)}
                    className="w-full rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2 py-2 font-mono text-sm text-[#F1F5F9] outline-none"
                  >
                    <option value="">—</option>
                    <option value="6">6</option>
                    <option value="6.5">6,5</option>
                    <option value="7">7</option>
                    <option value="7.5">7,5</option>
                    <option value="8">8</option>
                    <option value="8.5">8,5</option>
                    <option value="9">9</option>
                    <option value="9.5">9,5</option>
                    <option value="10">10</option>
                  </select>
                </label>
              </div>

              {looksSwapped && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[#F59E0B]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] leading-snug">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>
                      Parece invertido ({repsVal} reps × {loadVal} kg). Deseja inverter?
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSwapRepsAndLoad(draft.id)}
                    className="px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 font-mono text-[10px] font-bold text-[#F59E0B] hover:bg-[#F59E0B]/25 shrink-0 cursor-pointer"
                  >
                    ⇄ Inverter
                  </button>
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleAddSet}
          disabled={drafts.length >= 30}
          className="w-full py-2.5 rounded-xl border border-dashed border-white/[0.14] hover:border-[#C8FF47]/50 bg-[#151E2C]/40 hover:bg-[#151E2C] font-mono text-xs font-semibold text-[#CBD5E1] hover:text-[#C8FF47] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar série</span>
        </button>
      </div>
    </AppBottomSheet>
  );
};
