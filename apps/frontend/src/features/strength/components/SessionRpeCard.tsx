import React from 'react';
import {
  formatRpePtBr,
  getStrengthRpeIntensityLabel,
  type StrengthSessionRpeMetrics,
} from '@pacelog/shared';
import { ArrowLeft, ArrowRight, Gauge, Info } from 'lucide-react';

interface SessionRpeCardProps {
  metrics: StrengthSessionRpeMetrics;
  durationMinutes: number;
  fallbackRpe: number | null;
  onChangeFallbackRpe: (rpe: number) => void;
  onBackToSets?: () => void;
}

const FALLBACK_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const SessionRpeCard: React.FC<SessionRpeCardProps> = ({
  metrics,
  durationMinutes,
  fallbackRpe,
  onChangeFallbackRpe,
  onBackToSets,
}) => {
  const isAutomatic = metrics.validSetsWithRpeCount > 0 && metrics.avgValidSetRpe !== null;

  if (isAutomatic) {
    const avg = metrics.avgValidSetRpe!;
    const intensityLabel = getStrengthRpeIntensityLabel(avg);
    const formattedAvg = formatRpePtBr(avg, true);

    return (
      <div
        className="flex flex-col gap-3 p-4 rounded-xl bg-[#0E1520] border border-white/[0.08]"
        data-testid="session-rpe-automatic-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[#C8FF47]" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#CBD5E1] font-bold">
              RPE da Sessão
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#C8FF47]/15 border border-[#C8FF47]/35 font-mono text-[9px] uppercase font-bold tracking-widest text-[#C8FF47]">
            AUTOMÁTICO
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-bold text-[#F1F5F9]">
              {formattedAvg}
            </span>
            <span className="font-mono text-xs text-[#64748B]">/ 10</span>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#151E2C] border border-white/[0.06] font-sans text-xs font-semibold text-[#F1F5F9]">
            {intensityLabel}
          </span>
        </div>

        <div className="flex flex-col gap-1 pt-2.5 border-t border-white/[0.06] font-mono text-[11px] text-[#94A3B8]">
          <div className="flex items-center justify-between gap-2">
            <span>Base do cálculo:</span>
            <strong className="text-[#CBD5E1] tabular-nums">
              {metrics.validSetsWithRpeCount} de {metrics.totalValidCompletedSetsCount} séries VL
            </strong>
          </div>

          {metrics.ignoredNonValidSetsWithRpeCount > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span>Ignoradas (AQ / PR):</span>
              <span className="text-[#64748B] tabular-nums">
                {metrics.ignoredNonValidSetsWithRpeCount}{' '}
                {metrics.ignoredNonValidSetsWithRpeCount === 1 ? 'série' : 'séries'}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1 text-[#F1F5F9]">
            <span className="text-[#94A3B8]">Fórmula sRPE:</span>
            <span className="tabular-nums font-bold">
              {formattedAvg} × {durationMinutes} min ={' '}
              <span className="text-[#C8FF47]">
                {metrics.calculatedSrpe != null ? `${metrics.calculatedSrpe} AU` : '—'}
              </span>
            </span>
          </div>
        </div>

        {onBackToSets && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onBackToSets}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors cursor-pointer"
            >
              <span>Editar séries</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // Fallback somente quando validSetsWithRpeCount === 0
  return (
    <div
      className="flex flex-col gap-3 p-4 rounded-xl bg-[#0E1520] border border-sky-400/25"
      data-testid="session-rpe-fallback-card"
    >
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-sky-300">
          <Info className="h-4 w-4 shrink-0" />
          <span className="font-sans text-xs font-semibold">
            Sem RPE nas séries válidas
          </span>
        </div>
        {onBackToSets && (
          <button
            type="button"
            onClick={onBackToSets}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-400/10 border border-sky-400/25 text-sky-200 hover:bg-sky-400/20 font-mono text-[10px] uppercase font-bold tracking-wider transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Anotar RPE nas séries</span>
          </button>
        )}
      </div>

      <p className="font-sans text-[11px] text-[#94A3B8] leading-snug">
        Informe uma nota única de esforço (1 a 10) apenas para este fechamento e manter o sRPE calculado:
      </p>

      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5" role="group" aria-label="Selecionar RPE manual de fallback">
        {FALLBACK_SCALE.map((num) => {
          const isSelected = fallbackRpe === num;
          return (
            <button
              key={num}
              type="button"
              onClick={() => onChangeFallbackRpe(num)}
              aria-pressed={isSelected}
              className={`py-2 rounded-lg font-mono tabular-nums text-xs font-bold border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-sky-400/20 border-sky-300 text-sky-200'
                  : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>

      {fallbackRpe != null && (
        <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.06] font-mono text-[11px] text-[#CBD5E1]">
          <span>
            {getStrengthRpeIntensityLabel(fallbackRpe)} (fallback manual)
          </span>
          <span className="tabular-nums font-bold">
            {formatRpePtBr(fallbackRpe)} × {durationMinutes} min ={' '}
            <span className="text-[#C8FF47]">
              {Math.round(fallbackRpe * Math.max(1, durationMinutes))} AU
            </span>
          </span>
        </div>
      )}
    </div>
  );
};
