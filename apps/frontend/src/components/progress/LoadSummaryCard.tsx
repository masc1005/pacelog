import React from 'react';
import type { LoadSummary, ConfidenceLevel, LoadVariationStatus } from '@pacelog/shared';
import { VelocityLoadIcon } from '../brand/BrandIcons';

function formatAU(value: number): string {
  if (value >= 10000) return `${(value / 1000).toFixed(1)}k`;
  return Math.round(value).toLocaleString('pt-BR');
}

function variationColor(status: LoadVariationStatus): string {
  if (status === 'insufficient_data') return 'text-[#64748B]';
  if (status === 'stable') return 'text-[#34D399]';
  if (status === 'elevated_vs_baseline') return 'text-[#F59E0B]';
  if (status === 'below_baseline') return 'text-[#94A3B8]';
  return 'text-[#F1F5F9]';
}

function confidenceLabel(confidence: ConfidenceLevel): { label: string; color: string } {
  const map: Record<ConfidenceLevel, { label: string; color: string }> = {
    low: { label: 'Base inicial', color: 'text-[#64748B] bg-[#151E2C]' },
    medium: { label: 'Confiança média', color: 'text-[#F59E0B] bg-[#F59E0B]/10' },
    high: { label: 'Confiança alta', color: 'text-[#34D399] bg-[#34D399]/10' },
  };
  return map[confidence];
}

interface LoadSummaryCardProps {
  load: LoadSummary;
  className?: string;
  compact?: boolean;
  deloadNeed?: { needed: boolean; reasons: string[] };
}

/**
 * Card de carga percebida (Precision Telemetry v2).
 * No modo `compact` (minicard da Home), omite selos para leitura limpa.
 */
export const LoadSummaryCard: React.FC<LoadSummaryCardProps> = ({
  load,
  className = '',
  compact = false,
  deloadNeed,
}) => {
  const varColor = variationColor(load.status);
  const badge = confidenceLabel(load.confidence);

  if (compact) {
    return (
      <div
        className={`bg-[#0E1520] border border-white/[0.06] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 min-w-0 ${className}`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0 w-full">
          <span className="font-sans text-xs font-medium text-[#94A3B8] truncate">
            Carga Sem.
          </span>
          <VelocityLoadIcon className="w-4 h-4 shrink-0" />
        </div>

        <div className="flex items-baseline gap-1 min-w-0">
          <span className="font-mono text-lg sm:text-xl font-bold text-[#F1F5F9] leading-none truncate">
            {formatAU(load.currentSrpe)}
          </span>
          <span className="font-mono text-[10px] text-[#64748B] shrink-0">{load.unit}</span>
        </div>

        {load.confidence !== 'low' && load.baselineSrpe > 0 ? (
          <span className={`font-mono text-[10px] font-medium truncate ${varColor}`}>
            {load.variationPercent > 0 ? '+' : ''}
            {load.variationPercent.toFixed(0)}% vs base
          </span>
        ) : (
          <span className="font-mono text-[10px] text-[#64748B] truncate">sRPE semanal</span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`bg-[#0E1520] border border-white/[0.06] rounded-2xl p-5 gap-4 flex flex-col ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#151E2C] flex items-center justify-center shrink-0">
            <VelocityLoadIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-sans text-sm font-semibold text-[#F1F5F9]">Carga Semanal</h3>
            <p className="font-mono text-[10px] text-[#64748B] uppercase tracking-wider mt-0.5">
              sRPE-TL • {load.unit}
            </p>
          </div>
        </div>
        <span
          className={`font-mono text-[10px] rounded-full px-2.5 py-0.5 shrink-0 ${badge.color}`}
        >
          {badge.label}
        </span>
      </div>

      <div className="flex items-end gap-2">
        <span className="font-mono text-3xl sm:text-4xl font-bold text-[#F1F5F9] leading-none">
          {formatAU(load.currentSrpe)}
        </span>
        <span className="font-mono text-xs text-[#94A3B8] mb-0.5">{load.unit}</span>
      </div>

      {load.confidence !== 'low' && load.baselineSrpe > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`font-mono text-sm font-bold ${varColor}`}>
            {load.variationPercent > 0 ? '+' : ''}
            {load.variationPercent.toFixed(1)}%
          </span>
          <span className="font-sans text-xs text-[#94A3B8]">
            vs{' '}
            {load.windowLabel
              ? load.windowLabel.includes('semana')
                ? load.windowLabel
                : `média de ${load.windowLabel}`
              : 'semana anterior'}{' '}
            <span className="font-mono text-[11px] text-[#64748B]">
              ({formatAU(load.baselineSrpe)} {load.unit})
            </span>
          </span>
        </div>
      )}

      {deloadNeed?.needed && (
        <div className="rounded-xl bg-[#F59E0B]/10 px-3.5 py-2.5 font-sans text-xs text-[#F59E0B]">
          Deload recomendado: {deloadNeed.reasons.join('; ')}.
        </div>
      )}

      <p className="font-sans text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
        {load.statusMessage}
      </p>

      {load.disclaimer && (
        <p className="font-sans text-[11px] text-[#64748B] leading-relaxed border-t border-white/[0.06] pt-3">
          {load.disclaimer}
        </p>
      )}
    </div>
  );
};
