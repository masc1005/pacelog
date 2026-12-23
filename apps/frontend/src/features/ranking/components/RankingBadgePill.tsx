import React from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import type { RankingTier } from '@pacelog/shared';
import { BASE_RANKING_MAX_LEVEL, getRankingTierByLevel } from '@pacelog/shared';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { useRankingSummary } from '../hooks/useRankingSummary';

export interface RankingBadgePillProps {
  /** Se informado, renderiza diretamente sem depender do hook */
  tier?: RankingTier;
  points?: number;
  /** Modo compacto para o Header e cabeçalhos mobile */
  compact?: boolean;
  /** Conecta visualmente a pílula à Dynamic Island em iPhones compatíveis */
  dockedToDynamicIsland?: boolean;
  className?: string;
}

/**
 * Pílula técnica discreta (`NV {level} • {title}`) clicável levando para `/progress?tab=rank`.
 */
export const RankingBadgePill: React.FC<RankingBadgePillProps> = ({
  tier: tierProp,
  points: pointsProp,
  compact = false,
  dockedToDynamicIsland = false,
  className,
}) => {
  const { ranking, isLoading } = useRankingSummary();
  const resolvedTier = tierProp ?? ranking?.overall.tier ?? getRankingTierByLevel(1);
  const resolvedPoints = pointsProp ?? ranking?.overall.points ?? 0;
  const ascensionStars =
    resolvedTier.ascensionStars ??
    (resolvedTier.level > BASE_RANKING_MAX_LEVEL
      ? resolvedTier.level - BASE_RANKING_MAX_LEVEL
      : 0);
  const isPromotionLocked = !tierProp && Boolean(ranking?.overall.isPromotionLocked);
  const isGateOpen =
    !tierProp &&
    !isPromotionLocked &&
    (ranking?.bossStatus === 'DEFEATED' || ranking?.overall.bossStatus === 'DEFEATED');

  if (isLoading && !tierProp && !ranking) {
    return (
      <div
        aria-hidden="true"
        className={clsx(
          'h-7 rounded-full bg-[#0E1520] border border-white/[0.06] animate-pulse shrink-0',
          compact ? 'w-24' : 'w-32',
          className
        )}
      />
    );
  }

  return (
    <Link
      to="/progress?tab=rank"
      title={`NV ${resolvedTier.level}${isPromotionLocked ? ' ⚔ Portão bloqueado pelo Guardião' : isGateOpen ? ' ✓ Guardião derrotado — portão aberto' : ''} • ${resolvedTier.title} (${resolvedPoints.toLocaleString('pt-BR')} pts) — Ver Ranking`}
      aria-label={`Patente atual Nível ${resolvedTier.level} ${resolvedTier.title}, ${resolvedPoints} pontos${isPromotionLocked ? ', portão bloqueado aguardando derrotar o Guardião' : isGateOpen ? ', Guardião derrotado e portão aberto' : ''}. Abrir aba de Rank`}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 border transition-all min-w-0 group',
        dockedToDynamicIsland
          ? 'rounded-b-[20px] rounded-t-[14px] bg-black hover:bg-[#0B0F17] border-t-0 px-3.5 pt-2 pb-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.75)]'
          : 'rounded-full bg-[#0E1520] hover:bg-[#151E2C] px-3 py-1.5',
        isPromotionLocked
          ? 'border-[#FF6B4A]/50'
          : isGateOpen
            ? 'border-[#34D399]/40'
            : dockedToDynamicIsland
              ? 'border-white/[0.12]'
              : 'border-white/[0.08]',
        compact ? 'max-w-[204px] shrink' : 'shrink-0',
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
        className="font-mono text-[10px] font-bold uppercase tracking-wider leading-none shrink-0 inline-flex items-center gap-1"
      >
        <span>
          NV {resolvedTier.level}
          {ascensionStars > 0 ? ` ★${ascensionStars}` : ''}
        </span>
        {isPromotionLocked && (
          <span className="text-[#FF6B4A]" aria-hidden="true">
            ⚔
          </span>
        )}
        {isGateOpen && (
          <span className="text-[#34D399]" aria-hidden="true">
            ✓
          </span>
        )}
      </span>
      <span className="font-sans text-[11px] font-medium text-[#94A3B8] group-hover:text-[#F1F5F9] leading-none truncate max-w-[140px]">
        • {resolvedTier.title}
      </span>
    </Link>
  );
};
