import React from 'react';
import type { SportKey } from '@pacelog/shared';
import { SPORT_LABELS } from '../../lib/utils';
import { useSettings } from '../../hooks/useSettings';

export type SportDistributionItem = {
  sportKey: SportKey;
  sportLabel: string;
  srpe: number;
  sharePercent: number;
};

const SPORT_COLORS: Record<string, string> = {
  running: '#38BDF8',
  football: '#34D399',
  futevolei: '#F59E0B',
  boxing: '#FF6B4A',
  strength: '#C8FF47',
  swimming: '#22D3EE',
  cycling: '#34D399',
  jiujitsu: '#FF6B4A',
  fitdance: '#A78BFA',
};

interface SportDistributionCardProps {
  distribution: SportDistributionItem[];
  totalSrpe: number;
  className?: string;
}

export const SportDistributionCard: React.FC<SportDistributionCardProps> = ({
  distribution,
  totalSrpe,
  className = '',
}) => {
  const { userSports } = useSettings();

  const resolveSportName = (key: string, fallback?: string) => {
    const found = userSports.find((s) => s.sportKey === key);
    return found?.displayName || SPORT_LABELS[key] || fallback || key;
  };

  if (distribution.length === 0) {
    return (
      <div className={`bg-[#0E1520] border border-white/[0.06] rounded-2xl p-5 ${className}`}>
        <h3 className="font-sans text-sm font-semibold text-[#F1F5F9] mb-1">
          Distribuição por Modalidade
        </h3>
        <p className="font-sans text-xs text-[#64748B]">
          Nenhuma sessão registrada neste período.
        </p>
      </div>
    );
  }

  const sorted = [...distribution].sort((a, b) => b.srpe - a.srpe);

  return (
    <div
      className={`bg-[#0E1520] border border-white/[0.06] rounded-2xl p-5 flex flex-col gap-4 ${className}`}
    >
      <div>
        <h3 className="font-sans text-sm font-semibold text-[#F1F5F9]">
          Distribuição por Modalidade
        </h3>
        <p className="font-sans text-xs text-[#64748B] mt-0.5">
          Participação proporcional na carga percebida
        </p>
      </div>

      <div className="flex h-2 rounded-full bg-[#151E2C] overflow-hidden gap-0.5">
        {sorted.map((s) => (
          <div
            key={s.sportKey}
            style={{
              width: `${s.sharePercent}%`,
              backgroundColor: SPORT_COLORS[s.sportKey] ?? '#94A3B8',
            }}
            className="h-full"
            title={`${resolveSportName(s.sportKey, s.sportLabel)}: ${s.sharePercent}%`}
          />
        ))}
      </div>

      <div className="flex flex-col divide-y divide-white/[0.05]">
        {sorted.map((s) => {
          const color = SPORT_COLORS[s.sportKey] ?? '#94A3B8';
          return (
            <div key={s.sportKey} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span className="font-sans text-sm font-medium text-[#F1F5F9] flex-1 truncate">
                {resolveSportName(s.sportKey, s.sportLabel)}
              </span>
              <span className="font-mono text-xs text-[#F1F5F9]">{s.srpe} AU</span>
              <span className="font-mono text-xs text-[#94A3B8] w-10 text-right">
                {s.sharePercent}%
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex justify-between items-center border-t border-white/[0.06] pt-3">
        <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider">Total</span>
        <span className="font-mono text-sm font-bold text-[#F1F5F9]">{totalSrpe} AU</span>
      </div>
    </div>
  );
};
