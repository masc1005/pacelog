import React from 'react';
import type { LoadSummary, ConfidenceLevel, LoadVariationStatus } from '@pacelog/shared';

// ==========================================
// HELPERS DE FORMATAÇÃO
// ==========================================

function formatAU(value: number): string {
  if (value >= 10000) return `${(value / 1000).toFixed(1)}k`;
  return Math.round(value).toLocaleString('pt-BR');
}

function variationColor(status: LoadVariationStatus): string {
  if (status === 'insufficient_data') return 'text-[#8F9380]';
  if (status === 'stable') return 'text-[#D4E4FA]';
  if (status === 'elevated_vs_baseline') return 'text-[#F59E0B]';
  if (status === 'below_baseline') return 'text-[#5CA9E6]';
  return 'text-[#D4E4FA]';
}

function confidenceBadge(confidence: ConfidenceLevel): { label: string; color: string } {
  const map: Record<ConfidenceLevel, { label: string; color: string }> = {
    low: { label: 'Confiança baixa', color: 'text-[#8F9380] border-[#8F9380]' },
    medium: { label: 'Confiança média', color: 'text-[#F59E0B] border-[#F59E0B]' },
    high: { label: 'Confiança alta', color: 'text-[#D4F684] border-[#D4F684]' },
  };
  return map[confidence];
}

// ==========================================
// COMPONENTE
// ==========================================

interface LoadSummaryCardProps {
  load: LoadSummary;
  className?: string;
  compact?: boolean;
  deloadNeed?: { needed: boolean; reasons: string[] };
}

/**
 * Card de carga percebida.
 * No modo `compact` (minicard da Home), omite o selo de confiança para evitar aperto visual.
 */
export const LoadSummaryCard: React.FC<LoadSummaryCardProps> = ({
  load,
  className = '',
  compact = false,
  deloadNeed,
}) => {
  const varColor = variationColor(load.status);
  const badge = confidenceBadge(load.confidence);

  if (compact) {
    return (
      <div
        className={`bg-[#0D1C2D] border border-[#1F2937] rounded-xl p-3 flex flex-col justify-between gap-1.5 min-w-0 ${className}`}
      >
        <span className="font-mono text-[9px] sm:text-[10px] text-[#8F9380] uppercase tracking-wider truncate">
          Carga Semanal
        </span>

        <div className="flex items-baseline gap-1 min-w-0">
          <span className="font-display text-lg sm:text-2xl font-bold text-[#D4E4FA] leading-none truncate">
            {formatAU(load.currentSrpe)}
          </span>
          <span className="font-mono text-[9px] text-[#8F9380] shrink-0">{load.unit}</span>
        </div>

        {load.confidence !== 'low' && load.baselineSrpe > 0 ? (
          <span className={`font-mono text-[10px] font-bold truncate ${varColor}`}>
            {load.variationPercent > 0 ? '+' : ''}
            {load.variationPercent.toFixed(0)}% vs média
          </span>
        ) : (
          <span className="font-mono text-[10px] text-[#4A5568] truncate">sRPE-TL</span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`bg-[#0D1C2D] border border-[#1F2937] rounded-2xl p-5 sm:p-6 gap-4 flex flex-col ${className}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-[#8F9380] uppercase tracking-widest">
            Carga percebida
          </p>
          <p className="font-mono text-[10px] text-[#4A5568] mt-0.5">
            sRPE-TL · {load.unit}
          </p>
        </div>
        <span
          className={`font-mono text-[10px] border rounded-full px-2 py-0.5 shrink-0 ${badge.color}`}
        >
          {badge.label}
        </span>
      </div>

      {/* Valor principal */}
      <div className="flex items-end gap-2">
        <span className="font-display text-4xl sm:text-5xl font-bold text-[#D4E4FA] leading-none">
          {formatAU(load.currentSrpe)}
        </span>
        <span className="font-mono text-[10px] text-[#8F9380] mb-1">{load.unit}</span>
      </div>

      {/* Variação vs baseline */}
      {load.confidence !== 'low' && load.baselineSrpe > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`font-display text-xl font-bold ${varColor}`}>
            {load.variationPercent > 0 ? '+' : ''}
            {load.variationPercent.toFixed(1)}%
          </span>
          <span className="font-mono text-xs text-[#8F9380]">
            versus{' '}
            {load.windowLabel
              ? load.windowLabel.includes('semana')
                ? load.windowLabel
                : `sua média ${load.windowLabel}`
              : 'semana passada'}{' '}
            ({formatAU(load.baselineSrpe)} {load.unit})
          </span>
        </div>
      )}

      {/* Status message */}
      {deloadNeed?.needed && (
        <div className="rounded border border-[#FFB800]/40 bg-[#FFB800]/10 px-3 py-2 font-mono text-[10px] text-[#FFB800]">
          Semana de deload recomendada: {deloadNeed.reasons.join('; ')}.
        </div>
      )}

      <p className="font-sans text-sm text-[#8F9380] leading-relaxed">{load.statusMessage}</p>

      {/* Disclaimer */}
      <p className="font-mono text-[9px] text-[#4A5568] leading-relaxed border-t border-[#1F2937] pt-3">
        {load.disclaimer}
      </p>
    </div>
  );
};
