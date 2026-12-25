import React, { useState, useEffect, useRef } from 'react';
import { formatRpePtBr, type StrengthSet, type StrengthSetType } from '@pacelog/shared';
import { blurActiveInput, getSetRpeBadgeStyle } from './SetRpePickerSheet';

export function parsePositiveReps(val: string): number | undefined {
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  const parsed = Math.round(Number(trimmed.replace(',', '.')));
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
}

export function parseNonNegativeLoad(val: string): number | undefined {
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

interface SetRowProps {
  set: StrengthSet;
  exerciseId: string;
  previousSet?: StrengthSet;
  onComplete: (setId: string, data: { reps?: number; load?: number; rpe?: number }) => void;
  onEdit: (setId: string, data: Partial<StrengthSet>) => void;
  onRemove: (setId: string) => void;
  onOpenRpePicker?: (set: StrengthSet) => void;
}

export const SET_TYPE_META: Record<
  'warmup' | 'prep' | 'working',
  {
    shortLabel: string;
    label: string;
    badgeClass: string;
    next: 'warmup' | 'prep' | 'working';
  }
> = {
  warmup: {
    shortLabel: 'AQ',
    label: 'Aquecimento',
    badgeClass:
      'bg-[#FFB800]/15 text-[#FFB800] border-[#FFB800]/40 hover:bg-[#FFB800]/25',
    next: 'prep',
  },
  prep: {
    shortLabel: 'PR',
    label: 'Preparação',
    badgeClass:
      'bg-[#5CA9E6]/15 text-[#5CA9E6] border-[#5CA9E6]/40 hover:bg-[#5CA9E6]/25',
    next: 'working',
  },
  working: {
    shortLabel: 'VL',
    label: 'Série Válida',
    badgeClass:
      'bg-[#C8FF47]/15 text-[#C8FF47] border-[#C8FF47]/40 hover:bg-[#C8FF47]/25',
    next: 'warmup',
  },
};

export function normalizePrimarySetType(
  type?: StrengthSetType
): 'warmup' | 'prep' | 'working' {
  if (type === 'warmup') return 'warmup';
  if (type === 'prep') return 'prep';
  return 'working';
}

export const SetRow: React.FC<SetRowProps> = React.memo(({
  set,
  previousSet,
  onComplete,
  onEdit,
  onRemove,
  onOpenRpePicker,
}) => {
  const [reps, setReps] = useState<string>(
    String(set.reps ?? previousSet?.reps ?? '')
  );
  const [load, setLoad] = useState<string>(
    String(set.load ?? previousSet?.load ?? '')
  );
  const repsFocusedRef = useRef(false);
  const loadFocusedRef = useRef(false);

  useEffect(() => {
    if (!repsFocusedRef.current && set.reps != null) {
      setReps(String(set.reps));
    }
    if (!loadFocusedRef.current && set.load != null) {
      setLoad(String(set.load));
    }
  }, [set.reps, set.load]);

  const isCompleted = set.status === 'completed';
  const isSkipped = set.status === 'skipped';

  const currentTypeKey = normalizePrimarySetType(set.type);
  const typeMeta = SET_TYPE_META[currentTypeKey];

  function handleCycleType() {
    const nextType = typeMeta.next;
    onEdit(set.id, { type: nextType });
  }

  function handleComplete() {
    blurActiveInput();
    onComplete(set.id, {
      reps: parsePositiveReps(reps),
      load: parseNonNegativeLoad(load),
      rpe: set.rpe,
    });
  }

  function handleUndo() {
    blurActiveInput();
    onEdit(set.id, { status: 'planned' });
  }

  const isNonValid = currentTypeKey !== 'working';

  return (
    <div
      className={`grid grid-cols-[4.2rem_1fr_1fr_3rem_3.4rem] gap-1.5 items-center px-2 py-1.5 rounded-[4px] transition-colors ${
        isCompleted ? 'bg-[#C8FF47]/10' : isSkipped ? 'opacity-50' : ''
      }`}
      id={`set-${set.id}`}
      role="row"
    >
      {/* Número e Tipo da Série (clicável para alternar Aquecimento / Preparação / Válida) */}
      <div className="flex items-center justify-center">
        <button
          type="button"
          id={`btn-set-type-${set.id}`}
          onClick={handleCycleType}
          title={`Tipo: ${typeMeta.label} — Toque para alternar (Aquecimento → Preparação → Válida)`}
          aria-label={`Série ${set.setNumber}, tipo ${typeMeta.label}. Toque para alternar tipo de série`}
          className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded-[3px] border font-mono text-[10px] font-bold uppercase tracking-wider transition-all select-none touch-manipulation active:scale-95 w-full ${typeMeta.badgeClass}`}
        >
          <span className="opacity-75">{set.setNumber}</span>
          <span>•</span>
          <span>{typeMeta.shortLabel}</span>
        </button>
      </div>

      {/* Repetições */}
      <div className="flex justify-center">
        <input
          id={`reps-${set.id}`}
          type="number"
          className={`w-full max-w-[60px] text-center font-sans text-lg font-bold bg-transparent border-b-2 outline-none transition-colors ${
            isCompleted ? 'text-[#C8FF47] border-transparent' : 'text-[#F1F5F9] border-white/[0.06] focus:border-[#C8FF47]'
          }`}
          placeholder={String(previousSet?.reps ?? '—')}
          value={reps}
          onFocus={() => {
            repsFocusedRef.current = true;
          }}
          onChange={(e) => setReps(e.target.value)}
          onBlur={() => {
            repsFocusedRef.current = false;
            if (isCompleted) {
              const parsed = parsePositiveReps(reps);
              if (parsed !== undefined && parsed !== set.reps) {
                onEdit(set.id, { reps: parsed });
              }
            }
          }}
          min={1}
          aria-label={`Repetições, série ${set.setNumber}`}
          inputMode="numeric"
        />
      </div>

      {/* Carga */}
      <div className="flex justify-center">
        {set.loadUnit === 'bodyweight' ? (
          <span className="font-mono text-[10px] uppercase text-[#94A3B8] text-center">Peso<br/>Corporal</span>
        ) : (
          <input
            id={`load-${set.id}`}
            type="number"
            className={`w-full max-w-[60px] text-center font-sans text-lg font-bold bg-transparent border-b-2 outline-none transition-colors ${
              isCompleted ? 'text-[#C8FF47] border-transparent' : 'text-[#F1F5F9] border-white/[0.06] focus:border-[#C8FF47]'
            }`}
            placeholder={String(previousSet?.load ?? '—')}
            value={load}
            onFocus={() => {
              loadFocusedRef.current = true;
            }}
            onChange={(e) => setLoad(e.target.value)}
            onBlur={() => {
              loadFocusedRef.current = false;
              if (isCompleted) {
                const parsed = parseNonNegativeLoad(load);
                if (parsed !== undefined && parsed !== set.load) {
                  onEdit(set.id, { load: parsed });
                }
              }
            }}
            step={0.5}
            min={0}
            aria-label={`Carga em ${set.loadUnit}, série ${set.setNumber}`}
            inputMode="decimal"
          />
        )}
      </div>

      {/* Pílula compacta de RPE */}
      <div className="flex justify-center">
        <button
          type="button"
          id={`btn-rpe-${set.id}`}
          onClick={() => {
            blurActiveInput();
            onOpenRpePicker?.(set);
          }}
          title={
            isNonValid && set.rpe != null
              ? `RPE ${formatRpePtBr(set.rpe)} (série ${typeMeta.shortLabel} não entra na média do sRPE)`
              : 'Toque para informar RPE da série'
          }
          aria-label={`RPE da série ${set.setNumber}: ${set.rpe != null ? formatRpePtBr(set.rpe) : 'vazio'}`}
          className={`w-full py-1 px-1 rounded-[3px] border font-mono tabular-nums text-[11px] font-bold transition-colors cursor-pointer touch-manipulation active:scale-95 ${
            set.rpe != null
              ? getSetRpeBadgeStyle(set.rpe, isNonValid)
              : 'bg-[#0E1520] border-white/[0.08] text-[#64748B] hover:text-[#CBD5E1] hover:border-white/20'
          }`}
        >
          {set.rpe != null ? formatRpePtBr(set.rpe) : '—'}
        </button>
      </div>

      {/* Ação principal */}
      <div className="flex items-center justify-center gap-1">
        {isCompleted ? (
          <button
            type="button"
            id={`btn-undo-${set.id}`}
            className="flex items-center justify-center w-7 h-7 rounded-[2px] bg-[#C8FF47] text-[#0A0D14] font-bold shadow-[0_0_10px_rgba(212,246,132,0.3)] transition-all touch-manipulation active:scale-95"
            onClick={handleUndo}
            aria-label={`Desfazer conclusão da série ${set.setNumber}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
          </button>
        ) : (
          <button
            type="button"
            id={`btn-complete-${set.id}`}
            className="flex items-center justify-center w-7 h-7 rounded-[2px] bg-[#0E1520] border border-white/[0.06] text-[#94A3B8] hover:text-[#C8FF47] hover:border-[#C8FF47] transition-all touch-manipulation active:scale-95"
            onClick={handleComplete}
            aria-label={`Concluir série ${set.setNumber}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
          </button>
        )}
        <button
          type="button"
          id={`btn-remove-set-${set.id}`}
          className="flex items-center justify-center w-7 h-7 rounded-[2px] text-[#94A3B8] hover:bg-red-500/10 hover:text-red-500 transition-colors touch-manipulation active:scale-95"
          onClick={() => onRemove(set.id)}
          aria-label={`Remover série ${set.setNumber}`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>
    </div>
  );
});
