import React from 'react';
import { formatRpePtBr, type StrengthSet } from '@pacelog/shared';
import { Gauge, X } from 'lucide-react';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { normalizePrimarySetType, SET_TYPE_META } from './SetRow';

const RPE_QUICK_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const;

const RPE_RIR_HINTS: Array<{ value: string; label: string }> = [
  { value: '6–7', label: '~3–4 reps na reserva (firme)' },
  { value: '8', label: '~2 reps na reserva (pesado)' },
  { value: '9', label: '~1 rep na reserva (muito pesado)' },
  { value: '10', label: 'Falha concêntrica (0 RIR)' },
];

export function getSetRpeBadgeStyle(rpe: number, isNonValidSet: boolean): string {
  if (isNonValidSet) {
    return 'bg-white/[0.04] text-[#94A3B8] border-white/[0.1]';
  }
  if (rpe <= 6.5) {
    return 'bg-emerald-400/15 text-emerald-300 border-emerald-400/35';
  }
  if (rpe <= 7.5) {
    return 'bg-sky-400/15 text-sky-300 border-sky-400/35';
  }
  if (rpe <= 8.5) {
    return 'bg-[#C8FF47]/15 text-[#C8FF47] border-[#C8FF47]/40';
  }
  if (rpe < 9.5) {
    return 'bg-amber-400/15 text-amber-300 border-amber-400/40';
  }
  return 'bg-[#FF6B4A]/15 text-[#FF6B4A] border-[#FF6B4A]/40';
}

export function blurActiveInput(): void {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

interface SetRpePickerSheetProps {
  isOpen: boolean;
  exerciseName: string;
  set: StrengthSet | null;
  onSelectRpe: (rpe: number | null) => void;
  onClose: () => void;
}

export const SetRpePickerSheet: React.FC<SetRpePickerSheetProps> = ({
  isOpen,
  exerciseName,
  set,
  onSelectRpe,
  onClose,
}) => {
  if (!set) return null;

  const typeKey = normalizePrimarySetType(set.type);
  const typeMeta = SET_TYPE_META[typeKey];
  const isNonValid = typeKey !== 'working';

  const handlePick = (value: number | null) => {
    blurActiveInput();
    onSelectRpe(value);
    onClose();
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={() => {
        blurActiveInput();
        onClose();
      }}
      title={`RPE • Série ${set.setNumber} (${typeMeta.shortLabel})`}
      subtitle={exerciseName}
      icon={
        <div className="w-8 h-8 rounded-xl bg-[#151E2C] border border-white/[0.08] flex items-center justify-center text-[#C8FF47]">
          <Gauge className="h-4 w-4" />
        </div>
      }
      maxWidthClassName="sm:max-w-sm"
    >
      <div className="flex flex-col gap-3.5">
        {isNonValid && (
          <div className="px-3 py-2 rounded-xl bg-sky-400/10 border border-sky-400/25 font-sans text-[11px] text-sky-200 leading-snug">
            Série de <strong>{typeMeta.label}</strong>: o RPE fica registrado como histórico,
            mas apenas séries válidas (VL) entram na média do sRPE.
          </div>
        )}

        {/* Grade rápida 1 mão: 6 a 10 em incrementos de 0,5 */}
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Selecionar RPE da série">
          {RPE_QUICK_VALUES.map((val) => {
            const isSelected = set.rpe === val;
            const zoneClass = getSetRpeBadgeStyle(val, false);
            return (
              <button
                key={val}
                type="button"
                onClick={() => handlePick(val)}
                aria-pressed={isSelected}
                className={`py-3 rounded-xl font-mono tabular-nums text-base font-bold border transition-all cursor-pointer active:scale-95 ${
                  isSelected
                    ? `${zoneClass} ring-2 ring-white/30`
                    : 'bg-[#151E2C] border-white/[0.08] text-[#F1F5F9] hover:border-white/20'
                }`}
              >
                {formatRpePtBr(val)}
              </button>
            );
          })}
        </div>

        {/* Legenda curta de Reps na Reserva (RIR) */}
        <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-1">
          {RPE_RIR_HINTS.map((hint) => (
            <div
              key={hint.value}
              className="flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="font-mono tabular-nums font-bold text-[#CBD5E1]">
                RPE {hint.value}
              </span>
              <span className="font-sans text-[#94A3B8]">{hint.label}</span>
            </div>
          ))}
        </div>

        {/* Ação Limpar */}
        {set.rpe != null && (
          <button
            type="button"
            onClick={() => handlePick(null)}
            className="w-full py-2.5 rounded-xl border border-white/[0.08] bg-[#0E1520] hover:bg-[#151E2C] text-[#94A3B8] hover:text-[#FF6B4A] font-mono text-xs uppercase font-bold tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Limpar RPE</span>
          </button>
        )}
      </div>
    </AppBottomSheet>
  );
};
