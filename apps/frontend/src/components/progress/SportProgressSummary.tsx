import React from 'react';
import { TrendingUp, TrendingDown, Minus, AlertCircle } from 'lucide-react';
import type { SportProgressV2, ConfidenceLevel } from '@pacelog/shared';
import { useSettings } from '../../hooks/useSettings';
import { SPORT_LABELS } from '../../lib/utils';

function confidenceBadge(confidence: ConfidenceLevel): string {
  if (confidence === 'high') return 'text-[#34D399]';
  if (confidence === 'medium') return 'text-[#F59E0B]';
  return 'text-[#64748B]';
}

interface SportProgressCardProps {
  sport: SportProgressV2;
  onClick?: () => void;
}

const SportProgressCard: React.FC<SportProgressCardProps> = ({ sport, onClick }) => {
  const { userSports, formatPace, formatWeight, formatSpeed, formatDistance } = useSettings();
  const comparison = sport.comparison;
  const hasComparison = comparison !== null && sport.confidence !== 'low';

  const variationPercent = comparison?.relativeChangePercent ?? 0;
  const isImprovement = variationPercent > 0;
  const isNeutral = sport.primaryMetricDirection === 'neutral';

  const varColor = isNeutral
    ? 'text-[#F1F5F9]'
    : isImprovement
      ? 'text-[#34D399]'
      : 'text-[#FF6B4A]';
  const VarIcon = isNeutral ? Minus : isImprovement ? TrendingUp : TrendingDown;

  const currentValue = comparison?.currentValue ?? null;

  const sportName = React.useMemo(() => {
    const found = userSports.find((s) => s.sportKey === sport.sportKey);
    return found?.displayName || sport.sportLabel || SPORT_LABELS[sport.sportKey] || sport.sportKey;
  }, [userSports, sport.sportKey, sport.sportLabel]);

  const formatMetricValue = (value: number, unit: string, key: string): string => {
    if (key === 'paceSecondsPerKm') {
      return formatPace(value);
    }
    if (key === 'totalVolumeKg' || unit === 'kg') {
      return formatWeight(value, 0);
    }
    if (key === 'averageSpeedKmh' || unit === 'km/h') {
      return formatSpeed(value);
    }
    if (unit === 'km') {
      return formatDistance(value, 1);
    }
    if (unit === '%') return `${value.toFixed(0)}%`;
    if (unit === 'AU') return `${value} AU`;
    if (unit === 'kcal/min') return `${value.toFixed(1)} kcal/min`;
    if (unit === '/5') return `${value}/5`;
    return `${value} ${unit}`;
  };

  return (
    <div
      onClick={onClick}
      className={`bg-[#0E1520] border border-white/[0.06] rounded-2xl p-5 flex flex-col gap-3 transition-colors ${
        onClick ? 'cursor-pointer hover:bg-[#151E2C]' : ''
      }`}
    >
      <div className="flex justify-between items-start gap-2">
        <div>
          <p className="font-sans text-base font-bold text-[#F1F5F9]">{sportName}</p>
          <p className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider mt-0.5">
            {sport.primaryMetricLabel}
          </p>
        </div>
        <span className={`font-mono text-[11px] ${confidenceBadge(sport.confidence)}`}>
          {sport.sessionsCount} sess.
        </span>
      </div>

      {currentValue !== null ? (
        <div className="flex items-end gap-2">
          <span className="font-mono text-2xl font-bold text-[#F1F5F9]">
            {formatMetricValue(currentValue, sport.primaryMetricUnit, sport.primaryMetricKey)}
          </span>
        </div>
      ) : (
        <span className="font-mono text-sm text-[#64748B]">—</span>
      )}

      {hasComparison && comparison && (
        <div className="flex items-center gap-1.5">
          <VarIcon className={`h-3.5 w-3.5 ${varColor}`} />
          <span className={`font-mono text-xs font-bold ${varColor}`}>
            {variationPercent > 0 ? '+' : ''}
            {variationPercent.toFixed(1)}% vs base
          </span>
        </div>
      )}

      {sport.confidence === 'low' && (
        <div className="flex items-center gap-1.5 text-[#64748B]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="font-sans text-xs">Dados insuficientes para comparação</span>
        </div>
      )}
    </div>
  );
};

interface SportProgressSummaryProps {
  sports: SportProgressV2[];
  onSportClick?: (sportKey: string) => void;
}

export const SportProgressSummary: React.FC<SportProgressSummaryProps> = ({
  sports,
  onSportClick,
}) => {
  if (sports.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-2.5">
        <AlertCircle className="h-7 w-7 text-[#64748B]" />
        <p className="font-sans text-xs text-[#94A3B8]">
          Nenhum esporte registrado neste período
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {sports.map((sport) => (
        <SportProgressCard
          key={sport.sportKey}
          sport={sport}
          onClick={onSportClick ? () => onSportClick(sport.sportKey) : undefined}
        />
      ))}
    </div>
  );
};
