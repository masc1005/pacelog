import React from 'react';
import { Shield, Swords, Zap } from 'lucide-react';
import type { BossStrikeMode } from '@pacelog/shared';

export interface BossStrikeHitBannerEvent {
  id: string;
  mode: BossStrikeMode;
  damagePct: number;
  bonusXp: number;
  isKnockout: boolean;
  flankFloorClamped: boolean;
  projectedHpPct: number;
  title: string;
}

export interface BossStrikeHitBannerProps {
  event: BossStrikeHitBannerEvent | null;
}

export const BossStrikeHitBanner: React.FC<BossStrikeHitBannerProps> = ({ event }) => {
  if (!event) return null;

  let headline = '';
  let containerClass = '';
  let iconNode: React.ReactNode = <Swords className="w-4 h-4 shrink-0" />;

  if (event.mode === 'xp_shadow') {
    headline = `ACERTO NA SOMBRA! +${event.bonusXp} XP`;
    containerClass =
      'bg-[#0E1520]/95 border-[#34D399]/60 text-[#34D399] shadow-[0_8px_28px_rgba(52,211,153,0.22)]';
    iconNode = <Zap className="w-4 h-4 shrink-0 text-[#34D399]" />;
  } else if (event.isKnockout) {
    headline = 'NOCAUTE PROJETADO! HP 0%';
    containerClass =
      'bg-[#0E1520]/95 border-[#C8FF47]/70 text-[#C8FF47] shadow-[0_8px_28px_rgba(200,255,71,0.25)]';
    iconNode = <Swords className="w-4 h-4 shrink-0 text-[#C8FF47]" />;
  } else if (event.flankFloorClamped) {
    headline = 'GOLPE DE FLANCO! BOSS EM 1% HP';
    containerClass =
      'bg-[#0E1520]/95 border-[#F59E0B]/60 text-[#F59E0B] shadow-[0_8px_28px_rgba(245,158,11,0.22)]';
    iconNode = <Shield className="w-4 h-4 shrink-0 text-[#F59E0B]" />;
  } else {
    headline = `ACERTO CRÍTICO! -${event.damagePct}% HP`;
    containerClass =
      'bg-[#0E1520]/95 border-[#34D399]/60 text-[#34D399] shadow-[0_8px_28px_rgba(52,211,153,0.22)]';
    iconNode = <Swords className="w-4 h-4 shrink-0 text-[#34D399]" />;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-4 right-4 z-[95] pointer-events-none flex justify-center"
    >
      <div
        className={`w-full max-w-md px-4 py-3 rounded-lg border backdrop-blur-md flex items-center gap-3 ${containerClass}`}
      >
        {iconNode}
        <div className="min-w-0 flex-1">
          <p className="font-mono tabular-nums text-xs font-extrabold uppercase tracking-wider truncate">
            {headline}
          </p>
          <p className="font-sans text-[11px] text-[#CBD5E1] truncate mt-0.5">
            {event.title}
          </p>
        </div>
      </div>
    </div>
  );
};
