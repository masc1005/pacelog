import React from 'react';
import { ArrowLeft, Shield, Swords, Zap } from 'lucide-react';
import type {
  BossStrikesEvaluation,
  SessionBattleResultSummary,
  SessionBattleSnapshot,
  ShadowDeltaEvaluation,
} from '@pacelog/shared';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';

export interface BattleSummaryCardProps {
  battleSnapshot?: SessionBattleSnapshot | null;
  battleResult?: SessionBattleResultSummary | null;
  /** Avaliação pré-commit (usada no modal de finalização antes de salvar) */
  liveEvaluation?: BossStrikesEvaluation | null;
  liveShadowDelta?: ShadowDeltaEvaluation | null;
  onBackToSets?: () => void;
}

function formatSignedKg(deltaKg: number): string {
  const rounded = Math.round(deltaKg);
  const abs = Math.abs(rounded).toLocaleString('pt-BR');
  if (rounded > 0) return `+${abs} kg`;
  if (rounded < 0) return `-${abs} kg`;
  return '0 kg';
}

export const BattleSummaryCard: React.FC<BattleSummaryCardProps> = ({
  battleSnapshot,
  battleResult,
  liveEvaluation,
  liveShadowDelta,
  onBackToSets,
}) => {
  if (!battleSnapshot && !battleResult) return null;

  const mode = battleResult?.mode ?? battleSnapshot?.mode ?? 'xp_shadow';
  const bossName = battleResult?.bossName ?? battleSnapshot?.bossName ?? 'Guardião';

  const shadowRefKg =
    battleResult?.shadowReferenceVolumeKg ??
    liveShadowDelta?.shadowReferenceVolumeKg ??
    battleSnapshot?.shadowReferenceVolumeKg ??
    0;
  const shadowDeltaKg =
    battleResult?.shadowDeltaKg ??
    liveShadowDelta?.deltaKg ??
    battleSnapshot?.shadowDeltaKg ??
    0;
  const surpassedShadow =
    battleResult?.surpassedShadow ??
    liveShadowDelta?.surpassedShadow ??
    (shadowRefKg > 0 && shadowDeltaKg > 0);

  const hitsLanded = battleResult?.hitsLanded ?? liveEvaluation?.hitsLanded ?? 0;
  const missedStrikesCount =
    battleResult?.missedStrikesCount ?? liveEvaluation?.missedStrikesCount ?? 0;
  const totalStrikes = battleResult?.totalStrikes ?? liveEvaluation?.totalStrikes ?? 0;
  const damagePct =
    battleResult?.appliedDamagePct ?? liveEvaluation?.effectiveDamagePct ?? 0;
  const healPct =
    battleResult?.appliedHealPct ?? liveEvaluation?.effectiveHealPct ?? 0;
  const netHpDeltaPct =
    battleResult?.appliedNetHpDeltaPct ?? liveEvaluation?.netHpDeltaPct ?? 0;
  const bonusXp =
    battleResult?.appliedBonusXp ?? liveEvaluation?.effectiveBonusXp ?? 0;
  const hpBefore =
    battleResult?.bossHpBefore ?? battleSnapshot?.initialHpPct ?? 0;
  const hpAfter =
    battleResult?.bossHpAfter ?? liveEvaluation?.projectedHpPct ?? hpBefore;
  const isKnockout =
    battleResult?.bossDefeated ?? liveEvaluation?.isKnockout ?? false;
  const healBlockedByReadinessShield =
    battleResult?.healBlockedByReadinessShield ??
    liveEvaluation?.healBlockedByReadinessShield ??
    false;
  const flankFloorClamped =
    battleResult?.flankFloorClamped ?? liveEvaluation?.flankFloorClamped ?? false;

  const hasShadowContent = shadowRefKg > 0;
  const hasStrikesContent = totalStrikes > 0;

  if (!hasShadowContent && !hasStrikesContent) return null;

  const isZeroHitCounterAttack =
    mode !== 'xp_shadow' &&
    totalStrikes > 0 &&
    hitsLanded === 0 &&
    healPct > 0;

  const netLabel =
    netHpDeltaPct < 0
      ? `${netHpDeltaPct}% HP líquido`
      : netHpDeltaPct > 0
        ? `+${netHpDeltaPct}% HP líquido`
        : '0% HP líquido';

  return (
    <div className="p-3.5 rounded-lg bg-[#0E1520] border border-white/[0.06] flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <VelocityAiIcon className="w-4 h-4 shrink-0" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9B7BFF] truncate">
            Balanço de Batalha • {bossName}
          </span>
        </div>
        {mode === 'xp_shadow' && bonusXp > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#34D399]/15 border border-[#34D399]/35 font-mono tabular-nums text-[10px] font-bold text-[#34D399] shrink-0">
            <Zap className="w-3 h-3" />+{bonusXp} XP
          </span>
        )}
      </div>

      {/* Modo Sombra */}
      {hasShadowContent && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[#070B11]/80 border border-white/[0.06]">
          <span className="font-mono text-[11px] text-[#94A3B8]">
            👻 Modo Sombra
          </span>
          <span
            className={`font-mono tabular-nums text-xs font-bold ${
              surpassedShadow ? 'text-[#C8FF47]' : 'text-[#38BDF8]'
            }`}
          >
            {surpassedShadow
              ? `Sombra Superada (${formatSignedKg(shadowDeltaKg)})`
              : `${formatSignedKg(shadowDeltaKg)} vs última`}
          </span>
        </div>
      )}

      {/* Resultado dos Golpes de Série */}
      {hasStrikesContent && (
        <div className="flex flex-col gap-2">
          {isKnockout ? (
            <div className="p-2.5 rounded-[4px] bg-[#C8FF47]/10 border border-[#C8FF47]/40 text-[#C8FF47] flex items-center gap-2">
              <Swords className="w-4 h-4 shrink-0" />
              <span className="font-mono tabular-nums text-xs font-bold">
                💥 Nocaute no Guardião! (0% HP — cura anulada)
              </span>
            </div>
          ) : mode === 'xp_shadow' ? (
            <div className="px-3 py-2 rounded-[4px] bg-[#151E2C] border border-white/[0.06] font-mono tabular-nums text-xs text-[#CBD5E1]">
              {hitsLanded}/{totalStrikes} desafios cumpridos •{' '}
              <span className="text-[#34D399] font-bold">+{bonusXp} XP bônus</span>
            </div>
          ) : isZeroHitCounterAttack ? (
            <div className="p-2.5 rounded-[4px] bg-[#FF6B4A]/10 border border-[#FF6B4A]/35 flex flex-col gap-2">
              <p className="font-mono tabular-nums text-xs font-bold text-[#FF6B4A]">
                0/{totalStrikes} golpes • Contra-ataque do Guardião: +{healPct}% HP ({hpBefore}% → {hpAfter}% HP)
              </p>
              {onBackToSets && (
                <button
                  type="button"
                  onClick={onBackToSets}
                  className="self-start inline-flex items-center gap-1.5 font-mono text-[10px] uppercase font-bold tracking-wider text-[#F1F5F9] hover:text-[#C8FF47] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Voltar às séries</span>
                </button>
              )}
            </div>
          ) : (
            <div className="px-3 py-2 rounded-[4px] bg-[#151E2C] border border-white/[0.06] flex flex-col gap-1">
              <p className="font-mono tabular-nums text-xs text-[#F1F5F9]">
                <span className="text-[#34D399] font-bold">
                  {hitsLanded}/{totalStrikes} golpes (-{damagePct}% HP)
                </span>
                {missedStrikesCount > 0 && healPct > 0 && (
                  <>
                    {' • '}
                    <span className="text-[#FF6B4A]">
                      {missedStrikesCount} não {missedStrikesCount === 1 ? 'cumprido' : 'cumpridos'} (+{healPct}% HP)
                    </span>
                  </>
                )}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[#CBD5E1]">
                Resultado:{' '}
                <strong
                  className={
                    netHpDeltaPct < 0
                      ? 'text-[#34D399]'
                      : netHpDeltaPct > 0
                        ? 'text-[#FF6B4A]'
                        : 'text-[#CBD5E1]'
                  }
                >
                  {netLabel}
                </strong>{' '}
                ({hpBefore}% → {hpAfter}% HP)
              </p>
            </div>
          )}

          {/* Selo Escudo de Recuperação */}
          {healBlockedByReadinessShield && mode !== 'xp_shadow' && !isKnockout && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#34D399]/10 border border-[#34D399]/30 text-[#34D399] font-mono text-[10px]">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Escudo de Recuperação bloqueou a cura do Boss hoje.</span>
            </div>
          )}

          {flankFloorClamped && !isKnockout && (
            <p className="font-mono text-[10px] text-[#F59E0B]">
              🛡 Modo Flanco manteve a trava em 1% HP — finalize o Guardião na modalidade principal.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
