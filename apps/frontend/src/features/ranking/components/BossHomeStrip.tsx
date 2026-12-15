import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Sparkles, Swords, Vault } from 'lucide-react';
import type { ActiveBossGateDTO, BossStatus } from '@pacelog/shared';

interface BossHomeStripProps {
  boss: ActiveBossGateDTO | null;
  bossStatus?: BossStatus;
  isPromotionLocked?: boolean;
  bankedXp?: number;
  targetLevel?: number;
}

/**
 * Strip dedicado do Guardião na HomePage (sem poluir nem misturar com Metas):
 * - XP < 100% e Boss vivo (`ACTIVE`): strip compacto de 2 linhas abaixo dos minicards.
 * - Boss derrotado (`DEFEATED`): oculto na Home para manter o foco limpo.
 * - XP === 100% e Boss bloqueando (`isPromotionLocked`): card em destaque coral/âmbar
 *   (`PORTÃO BLOQUEADO • +X XP no cofre`).
 */
export const BossHomeStrip: React.FC<BossHomeStripProps> = ({
  boss,
  bossStatus,
  isPromotionLocked = false,
  bankedXp = 0,
  targetLevel,
}) => {
  const navigate = useNavigate();

  // Quando já foi derrotado (faltando só XP) ou no nível máximo, não polui a Home
  if (bossStatus === 'DEFEATED' || bossStatus === 'NONE') {
    return null;
  }

  // Estado PENDING_SPAWN enquanto trava em 100% XP: alerta discreto para invocar
  if (!boss && bossStatus === 'PENDING_SPAWN' && isPromotionLocked) {
    return (
      <button
        type="button"
        onClick={() => navigate('/progress?tab=rank')}
        className="w-full rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-[#F59E0B]/40 px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-4 w-4 text-[#F59E0B] shrink-0" />
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F59E0B] truncate">
              PORTÃO BLOQUEADO{targetLevel ? ` • NV. ${targetLevel}` : ''} • +{bankedXp.toLocaleString('pt-BR')} XP no cofre
            </p>
            <p className="font-sans text-xs text-[#CBD5E1] truncate">
              Guardião aguardando invocação pela IA — toque para invocar
            </p>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-[#94A3B8] shrink-0" />
      </button>
    );
  }

  if (!boss) return null;

  const primaryCondition = boss.conditions[0];
  const sportsLabel = boss.drawnSportNames.join(' / ');
  const primaryCriteriaParts: string[] = [];
  if (primaryCondition?.minRpe !== undefined && !/rpe/i.test(primaryCondition.label)) {
    primaryCriteriaParts.push(`RPE ≥ ${primaryCondition.minRpe}`);
  }
  if (
    primaryCondition?.minDistanceKm !== undefined &&
    !/km/i.test(primaryCondition.label)
  ) {
    primaryCriteriaParts.push(`≥ ${primaryCondition.minDistanceKm} km`);
  }
  const primaryConditionText = primaryCondition
    ? primaryCriteriaParts.length > 0
      ? `${primaryCondition.label} (${primaryCriteriaParts.join(' • ')})`
      : primaryCondition.label
    : '';

  // Modo Alerta Coral/Âmbar: XP bateu 100% e o Boss ainda está bloqueando a subida
  if (isPromotionLocked) {
    return (
      <button
        type="button"
        onClick={() => navigate('/progress?tab=rank')}
        className="w-full rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-[#FF6B4A]/45 p-4 text-left flex flex-col gap-2.5 transition-all cursor-pointer relative overflow-hidden active:scale-[0.99]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at top right, rgba(255,107,74,0.16), transparent 65%)',
          }}
        />

        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A] truncate">
            <Swords className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              PORTÃO BLOQUEADO • NV. {boss.targetLevel} • {sportsLabel.toUpperCase()}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 text-[#94A3B8] shrink-0" />
        </div>

        <div className="relative flex items-baseline justify-between gap-2">
          <h3 className="font-sans text-sm sm:text-base font-bold text-[#F1F5F9] truncate">
            {boss.bossName}
          </h3>
          <span className="font-mono tabular-nums text-xs font-bold text-[#FF6B4A] shrink-0">
            HP {boss.hpRemainingPercent}%
          </span>
        </div>

        <div className="relative w-full h-2 rounded-full bg-[#151E2C] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#FF6B4A] transition-all duration-500"
            style={{ width: `${boss.hpRemainingPercent}%` }}
          />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {primaryCondition && (
            <span className="font-sans text-xs text-[#CBD5E1] line-clamp-1 flex-1 min-w-0">
              {primaryConditionText}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] font-semibold text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-2 py-0.5 rounded-full shrink-0">
            <Vault className="h-3 w-3" />+{bankedXp.toLocaleString('pt-BR')} XP no cofre
          </span>
        </div>
      </button>
    );
  }

  // Modo Strip Compacto de 2 linhas (XP < 100% e Boss vivo, sem roubar foco do Treino de Hoje)
  return (
    <button
      type="button"
      onClick={() => navigate('/progress?tab=rank')}
      className="w-full rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
    >
      <div className="flex flex-col gap-1 min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A] truncate">
            ⚔ {boss.bossName} • {sportsLabel} • HP {boss.hpRemainingPercent}%
          </span>
        </div>
        {primaryCondition && (
          <p className="font-sans text-xs text-[#94A3B8] truncate">
            “{primaryConditionText}”
          </p>
        )}
      </div>
      <ChevronRight className="h-4 w-4 text-[#64748B] shrink-0" />
    </button>
  );
};
