import React from 'react';
import { ArrowRight, Check, Shield } from 'lucide-react';
import type {
  BossStrikeMode,
  EvaluatedBossStrikeItem,
  ExerciseProgressionGuide,
} from '@pacelog/shared';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';

export interface ExerciseProgressionBannerProps {
  guide?: ExerciseProgressionGuide | null;
  evaluatedStrike?: EvaluatedBossStrikeItem | null;
  battleMode?: BossStrikeMode;
  justCompletedStrike?: boolean;
}

export const ExerciseProgressionBanner: React.FC<ExerciseProgressionBannerProps> = ({
  guide,
  evaluatedStrike,
  battleMode = 'direct',
  justCompletedStrike = false,
}) => {
  if (!guide && !evaluatedStrike) return null;

  const targetAccentClass =
    guide?.blockedByInjury
      ? 'text-[#34D399]'
      : guide?.action === 'increase_load'
        ? 'text-[#C8FF47]'
        : guide?.action === 'increase_reps'
          ? 'text-[#38BDF8]'
          : 'text-[#CBD5E1]';

  const strike = evaluatedStrike?.strike ?? null;
  const strikeCompleted = evaluatedStrike?.completed === true;
  const impactLabel = strike
    ? battleMode === 'xp_shadow'
      ? `+${strike.bonusXp} XP`
      : `-${strike.damagePct}% HP`
    : '';

  return (
    <div className="flex flex-col gap-1.5 px-3 pt-2.5 pb-1 bg-[#151E2C]">
      {/* Bloco 1: Guia Determinístico de Sobrecarga Progressiva */}
      {guide && (
        <div className="px-2.5 py-2 rounded-[4px] bg-[#070B11]/75 border border-white/[0.06] flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono tabular-nums text-[10px] text-[#94A3B8]">
              {guide.lastSummary}
            </span>
            {guide.blockedByInjury && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#34D399]/10 border border-[#34D399]/30 text-[#34D399] font-mono text-[9px] uppercase font-bold tracking-wider">
                <Shield className="w-2.5 h-2.5 shrink-0" />
                Proteção ativa
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <ArrowRight className={`w-3 h-3 shrink-0 ${targetAccentClass}`} />
            <span className={`font-sans text-xs font-semibold leading-snug ${targetAccentClass}`}>
              {guide.targetSummary}
            </span>
          </div>
        </div>
      )}

      {/* Bloco 2: Card de Desafio IA (Boss Strike — apenas quando existe strike para este exercício) */}
      {strike && evaluatedStrike && (
        <div
          className={`px-2.5 py-2 rounded-[4px] border transition-colors ${
            strikeCompleted
              ? 'bg-[#34D399]/[0.11] border-[#34D399]/35'
              : 'bg-[#9B7BFF]/[0.08] border-[#9B7BFF]/30'
          } ${justCompletedStrike ? 'boss-strike-card-flash' : ''}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {strikeCompleted ? (
                <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              ) : (
                <VelocityAiIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span
                className={`font-sans text-xs font-bold leading-snug ${
                  strikeCompleted ? 'text-[#34D399]' : 'text-[#F1F5F9]'
                }`}
              >
                {strike.title}
              </span>
            </div>

            <span
              className={`shrink-0 px-1.5 py-0.5 rounded-[3px] font-mono tabular-nums text-[10px] font-bold uppercase tracking-wider ${
                strikeCompleted
                  ? 'bg-[#34D399]/20 text-[#34D399]'
                  : battleMode === 'xp_shadow'
                    ? 'bg-[#9B7BFF]/20 text-[#C4B5FD]'
                    : battleMode === 'flank'
                      ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                      : 'bg-[#FF6B4A]/20 text-[#FF6B4A]'
              }`}
            >
              {strikeCompleted ? `✓ GOLPE ACERTADO` : impactLabel}
            </span>
          </div>

          <p className="font-sans text-[11px] italic text-[#94A3B8] mt-1 leading-snug">
            &ldquo;{strike.taunt}&rdquo;
          </p>

          <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-white/[0.06]">
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1]">
              {evaluatedStrike.progressText}
            </span>
            {strikeCompleted && (
              <span className="font-mono tabular-nums text-[10px] font-bold text-[#34D399]">
                {impactLabel}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
