import React from 'react';
import {
  SESSION_RPE_GLOBAL_SCALE,
  SESSION_RPE_LEVELS,
  getSessionRpeDescriptor,
  type SessionRpeTone,
} from '@pacelog/shared';

const RPE_TONE_HEX: Record<SessionRpeTone, string> = {
  emerald: '#34D399',
  sky: '#38BDF8',
  amber: '#F59E0B',
  coral: '#FF6B4A',
};

export function getRpeToneColor(tone: SessionRpeTone): string {
  return RPE_TONE_HEX[tone];
}

export function getRpeColor(val: number): string {
  const { tone } = getSessionRpeDescriptor(val);
  return RPE_TONE_HEX[tone];
}

export const RPE_LABELS: Record<number, string> = Object.fromEntries(
  SESSION_RPE_LEVELS.map((lvl) => [lvl, `${lvl} • ${SESSION_RPE_GLOBAL_SCALE[lvl].label}`])
);

interface RpeSelectorProps {
  rpe: number;
  onChangeRpe: (rpe: number) => void;
  durationMinutes: number;
  sportSlug?: string | null;
  notes: string;
  onChangeNotes: (notes: string) => void;
  notesPlaceholder?: string;
}

export const RpeSelector: React.FC<RpeSelectorProps> = ({
  rpe,
  onChangeRpe,
  durationMinutes,
  sportSlug,
  notes,
  onChangeNotes,
  notesPlaceholder = 'Como sentiu o treino? Ritmo, sensações, ajustes técnicos ou observações da sessão...',
}) => {
  const descriptor = getSessionRpeDescriptor(rpe, sportSlug);
  const effectiveDurationMinutes = Math.max(1, Math.round(durationMinutes || 0));
  const estimatedSrpe = Math.round(descriptor.level * effectiveDurationMinutes);
  const currentColor = getRpeToneColor(descriptor.tone);

  return (
    <div className="flex flex-col gap-6">
      {/* Percepção Subjetiva de Esforço (CR-10) */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
            Esforço Percebido (RPE)
          </label>
          <span
            className="font-mono tabular-nums text-2xl font-bold transition-colors"
            style={{ color: currentColor }}
          >
            {descriptor.level} / 10
          </span>
        </div>

        {/* Box tonal de destaque com rótulo global + descrição específica da modalidade */}
        <div
          data-testid="rpe-descriptor-box"
          className="px-4 py-3.5 rounded-xl bg-[#151E2C] border flex flex-col gap-1 transition-colors"
          style={{
            borderColor: `${currentColor}55`,
          }}
        >
          <span
            className="font-mono tabular-nums text-xs sm:text-sm font-bold tracking-tight"
            style={{ color: currentColor }}
          >
            {descriptor.level} • {descriptor.label}
          </span>
          <p className="font-sans text-xs sm:text-sm text-[#E2E8F0] leading-snug">
            {descriptor.description}
          </p>
        </div>

        {/* Grade tátil 5×2 (1–5 e 6–10) com alvo mínimo de 44px */}
        <div
          role="radiogroup"
          aria-label="Selecionar esforço percebido de 1 a 10"
          className="grid grid-cols-5 gap-2"
        >
          {SESSION_RPE_LEVELS.map((num) => {
            const isSelected = descriptor.level === num;
            const numDescriptor = getSessionRpeDescriptor(num, sportSlug);
            const btnColor = getRpeToneColor(numDescriptor.tone);
            return (
              <button
                key={num}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`RPE ${num} — ${numDescriptor.label}: ${numDescriptor.description}`}
                onClick={() => onChangeRpe(num)}
                className={`h-11 rounded-xl text-sm font-mono tabular-nums font-bold transition-all active:scale-95 touch-manipulation cursor-pointer ${
                  isSelected
                    ? 'text-[#070B11] font-black'
                    : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9] hover:border-white/[0.14]'
                }`}
                style={
                  isSelected
                    ? {
                        backgroundColor: btnColor,
                        boxShadow: `0 0 14px ${btnColor}45`,
                      }
                    : undefined
                }
              >
                {num}
              </button>
            );
          })}
        </div>

        {/* Card de Carga Interna Prevista (sRPE em AU) */}
        <div className="p-3.5 bg-[#0E1520] border border-white/[0.06] rounded-xl flex items-center justify-between gap-3 mt-1">
          <div className="flex flex-col min-w-0">
            <span className="font-mono text-[10px] text-[#CBD5E1] uppercase tracking-wider font-semibold">
              CARGA INTERNA PREVISTA
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#94A3B8] mt-0.5">
              sRPE ({effectiveDurationMinutes} min × RPE {descriptor.level})
            </span>
          </div>
          <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-[#C8FF47] shrink-0">
            {estimatedSrpe} AU
          </span>
        </div>
      </div>

      {/* Notas Táticas / Observações */}
      <div className="flex flex-col gap-2">
        <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
          Notas do Treino (Opcional)
        </label>
        <textarea
          className="w-full input-precision min-h-[85px] p-3 text-xs rounded-xl border border-white/[0.06] bg-[#0E1520] text-[#F1F5F9] placeholder-[#94A3B8] focus:border-[#C8FF47] outline-none resize-y"
          placeholder={notesPlaceholder}
          value={notes}
          onChange={(e) => onChangeNotes(e.target.value)}
        />
      </div>
    </div>
  );
};
