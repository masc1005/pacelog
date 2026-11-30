import React from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import type { RankingTier } from '@pacelog/shared';
import { RANKING_TIERS } from '@pacelog/shared';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { useRankingSummary } from '../hooks/useRankingSummary';

export interface RankingBadgePillProps {
  /** Se informado, renderiza diretamente sem depender do hook */
  tier?: RankingTier;
  points?: number;
  /** Modo ultra-compacto para o Header e cabeçalhos mobile */
  compact?: boolean;
  className?: string;
}

/**
 * Micro-pílula técnica discreta (`NV {level} • {title}`) que abre `/progress?tab=rank`.
 */
export const RankingBadgePill: React.FC<RankingBadgePillProps> = ({
  tier: tierProp,
  points: pointsProp,
  compact = false,
  className,
}) => {
  const { ranking, isLoading } = useRankingSummary();
  const resolvedTier = tierProp ?? ranking?.overall.tier ?? RANKING_TIERS[0];
  const resolvedPoints = pointsProp ?? ranking?.overall.points ?? 0;

  if (isLoading && !tierProp && !ranking) {
    return (
      <div
        aria-hidden="true"
        className={clsx(
          'h-7 rounded-full bg-[#161C24] border border-[#1F2937] animate-pulse shrink-0',
          compact ? 'w-16 sm:w-24' : 'w-24',
          className
        )}
      />
    );
  }

  const displayTitle =
    compact && resolvedTier.title.length > 16 ? resolvedTier.shortLabel : resolvedTier.title;

  return (
    <Link
      to="/progress?tab=rank"
      title={`NV ${resolvedTier.level} • ${resolvedTier.title} (${resolvedPoints.toLocaleString('pt-BR')} pts) — Ver Ranking`}
      aria-label={`Patente atual Nível ${resolvedTier.level} ${resolvedTier.title}, ${resolvedPoints} pontos. Abrir aba de Rank`}
      style={{
        borderColor: `${resolvedTier.accentColor}55`,
      }}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full bg-[#121922] hover:bg-[#161F2B] border px-2 sm:px-2.5 py-1 transition-all shrink-0 whitespace-nowrap group',
        className
      )}
    >
      <RankArchetypeEmblem
        universe={resolvedTier.universe}
        level={resolvedTier.level}
        accentColor={resolvedTier.accentColor}
        size="xs"
      />
      <span
        style={{ color: resolvedTier.accentColor }}
        className="font-mono text-[10px] font-bold uppercase tracking-wider leading-none shrink-0"
      >
        NV {resolvedTier.level}
      </span>
      <span
        className={clsx(
          'font-mono text-[10px] text-[#C5C8B4] group-hover:text-[#D4E4FA] uppercase tracking-wide leading-none truncate',
          compact ? 'hidden sm:inline max-w-[120px]' : 'max-w-[140px]'
        )}
      >
        • {displayTitle}
      </span>
    </Link>
  );
};
