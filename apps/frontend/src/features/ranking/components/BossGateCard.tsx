import React from 'react';
import {
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Vault,
  Zap,
} from 'lucide-react';
import {
  RANK_UNIVERSE_LABELS,
  type ActiveBossGateDTO,
  type BossStatus,
  type DefeatedBossSummaryDTO,
} from '@pacelog/shared';

interface BossGateCardProps {
  boss: ActiveBossGateDTO | null;
  bossStatus?: BossStatus;
  currentLevelDefeatedBoss?: DefeatedBossSummaryDTO | null;
  pendingSpawnReason?: string | null;
  isPromotionLocked?: boolean;
  onReroll?: () => void;
  isRerolling?: boolean;
  onSpawn?: () => void;
  isSpawning?: boolean;
}

export const BossGateCard: React.FC<BossGateCardProps> = ({
  boss,
  bossStatus,
  currentLevelDefeatedBoss,
  pendingSpawnReason,
  isPromotionLocked = false,
  onReroll,
  isRerolling = false,
  onSpawn,
  isSpawning = false,
}) => {
  // 1. Estado DEFEATED (Boss já derrotado neste nível -> PORTÃO ABERTO aguardando 100% XP)
  if (bossStatus === 'DEFEATED' && currentLevelDefeatedBoss) {
    return (
      <section
        aria-label="Guardião Derrotado — Portão Aberto"
        className="rounded-2xl bg-[#0E1520] border border-[#34D399]/35 p-4 sm:p-5 flex flex-col gap-3 relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at top right, rgba(52,211,153,0.12), transparent 62%)',
          }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#34D399]/15 border border-[#34D399]/35 font-mono text-[10px] font-bold uppercase tracking-wider text-[#34D399]">
            <Trophy className="h-3 w-3" />
            DERROTADO ✓ • PORTÃO ABERTO
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
            Chave 2 Concluída
          </span>
        </div>

        <div className="relative flex flex-col gap-1">
          <h3 className="font-sans text-base sm:text-lg font-bold text-[#F1F5F9]">
            {currentLevelDefeatedBoss.bossName}
          </h3>
          <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
            A barreira do Nv. {currentLevelDefeatedBoss.targetLevel} já foi quebrada em{' '}
            <strong className="text-[#CBD5E1]">
              {currentLevelDefeatedBoss.drawnSportNames.join(' & ')}
            </strong>
            . Complete 100% da barra de XP para avançar automaticamente para{' '}
            <strong className="text-[#C8FF47]">{currentLevelDefeatedBoss.targetTierTitle}</strong>.
          </p>
        </div>
      </section>
    );
  }

  // 2. Estado PENDING_SPAWN (IA indisponível — sem fallback estático, com recuperação limpa)
  if (!boss && bossStatus === 'PENDING_SPAWN') {
    return (
      <section
        aria-label="Guardião aguardando invocação pela IA"
        className={`rounded-2xl bg-[#0E1520] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isPromotionLocked ? 'border-[#F59E0B]/45' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#151E2C] border border-white/[0.06] flex items-center justify-center text-[#9B7BFF] shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9B7BFF]">
              Chave 2 • Guardião de Patamar
            </span>
            <h3 className="font-sans text-sm font-bold text-[#F1F5F9] mt-0.5">
              Guardião aguardando invocação pela IA
            </h3>
            <p className="font-sans text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
              {pendingSpawnReason ||
                'A IA está sincronizando a provação personalizada do seu patamar atual.'}
            </p>
          </div>
        </div>

        {onSpawn && (
          <button
            type="button"
            onClick={onSpawn}
            disabled={isSpawning}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] text-[#070B11] font-sans text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isSpawning ? 'animate-spin' : ''}`} />
            <span>{isSpawning ? 'Invocando…' : 'Invocar Guardião'}</span>
          </button>
        )}
      </section>
    );
  }

  if (!boss) return null;

  const sourceUniverseLabel =
    RANK_UNIVERSE_LABELS[boss.sourceUniverse] ?? RANK_UNIVERSE_LABELS[boss.universe] ?? '';

  const rerollLabel = isRerolling
    ? 'Adaptando…'
    : boss.rerollReason === 'injury_conflict'
      ? 'Adaptar (Proteção)'
      : boss.rerollReason === 'inactive_sport'
        ? 'Adaptar (Esporte Inativo)'
        : boss.canReroll
          ? 'Adaptar Prova'
          : 'Prova Fixada (7d)';

  const isFreeAdaptation =
    boss.rerollReason === 'injury_conflict' || boss.rerollReason === 'inactive_sport';

  return (
    <section
      aria-label="Desafio de Promoção — Guardião de Patamar"
      className={`rounded-2xl bg-[#0E1520] border p-4 sm:p-5 flex flex-col gap-4 relative overflow-hidden ${
        isPromotionLocked ? 'border-[#FF6B4A]/50' : 'border-[#FF6B4A]/30'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at top right, rgba(255,107,74,0.14), transparent 62%)',
        }}
      />

      {/* Topo: Chave 2 + Universo/Dificuldade + Esporte(s) sorteado(s) */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF6B4A]/15 border border-[#FF6B4A]/35 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A]">
            <Swords className="h-3 w-3" />
            {isPromotionLocked ? 'PORTÃO BLOQUEADO' : `CHAVE 2 • NV. ${boss.targetLevel}`} •{' '}
            {boss.difficultyBadge}
          </span>
          {boss.drawnSportNames.map((sportName) => (
            <span
              key={sportName}
              className="px-2.5 py-0.5 rounded-full bg-[#151E2C] border border-white/[0.08] font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F1F5F9]"
            >
              {sportName}
            </span>
          ))}
        </div>

        {boss.bankedXp > 0 && (
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold text-[#C8FF47] bg-[#151E2C] border border-white/[0.06] px-2.5 py-0.5 rounded-full">
            <Vault className="h-3 w-3" />+{boss.bankedXp.toLocaleString('pt-BR')} XP no cofre
          </span>
        )}
      </div>

      {/* Identidade do Boss Personalizado pelo Patamar Atual & Lore */}
      <div className="relative flex flex-col gap-1">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
          {boss.bossTitle}
          {sourceUniverseLabel ? ` · ${sourceUniverseLabel}` : ''}
        </p>
        <h3 className="font-sans text-lg sm:text-xl font-bold text-[#F1F5F9] leading-tight">
          {boss.bossName}
        </h3>
        <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">“{boss.lore}”</p>
      </div>

      {/* Barra de HP do Guardião */}
      <div className="relative flex flex-col gap-1.5 p-3 rounded-xl bg-[#151E2C] border border-white/[0.06]">
        <div className="flex items-center justify-between font-mono tabular-nums text-xs">
          <span className="uppercase tracking-wider text-[#94A3B8] text-[10px] font-semibold">
            HP do Guardião
          </span>
          <span className="font-bold text-[#FF6B4A]">HP {boss.hpRemainingPercent}%</span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[#070B11] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#FF6B4A] transition-all duration-500"
            style={{ width: `${boss.hpRemainingPercent}%` }}
          />
        </div>
      </div>

      {/* Condições Objetivas Verificáveis */}
      <div className="relative flex flex-col gap-2">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
          {boss.conditions.length > 1 ? 'Fases da Prova' : 'Condição da Vitória'}
          {boss.windowDays ? ` • Janela deslizante de ${boss.windowDays} dias` : ''}
        </span>

        <div className="flex flex-col gap-2">
          {boss.conditions.map((cond) => {
            const hasPartialHit = Boolean(!cond.completed && cond.partialHitNote);
            const criteriaBadges: string[] = [];
            if (cond.minRpe !== undefined) {
              criteriaBadges.push(`RPE ≥ ${cond.minRpe}`);
            }
            if (cond.minDistanceKm !== undefined) {
              criteriaBadges.push(`Distância ≥ ${cond.minDistanceKm} km`);
            }

            return (
              <div
                key={cond.id}
                className={`rounded-xl p-3 border flex flex-col gap-1.5 ${
                  cond.completed
                    ? 'bg-[#151E2C] border-[#C8FF47]/40'
                    : hasPartialHit
                      ? 'bg-[#151E2C]/90 border-[#F59E0B]/35'
                      : 'bg-[#151E2C]/80 border-white/[0.06]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <CheckCircle2
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        cond.completed
                          ? 'text-[#C8FF47]'
                          : hasPartialHit
                            ? 'text-[#F59E0B]'
                            : 'text-[#64748B]'
                      }`}
                    />
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-sans text-xs font-semibold text-[#F1F5F9] leading-snug">
                        {cond.label}
                      </span>
                      {criteriaBadges.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {criteriaBadges.map((badge) => (
                            <span
                              key={badge}
                              className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border ${
                                cond.completed
                                  ? 'bg-[#C8FF47]/10 border-[#C8FF47]/30 text-[#C8FF47]'
                                  : hasPartialHit
                                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]'
                                    : 'bg-[#0E1520] border-white/[0.08] text-[#CBD5E1]'
                              }`}
                            >
                              Critério: {badge}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                      cond.completed
                        ? 'text-[#C8FF47]'
                        : hasPartialHit
                          ? 'text-[#F59E0B]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {cond.mode === 'pace_under'
                      ? cond.completed
                        ? '100%'
                        : `${cond.progressPercent}%`
                      : `${cond.currentValue}/${cond.targetValue} ${cond.unit}`}
                  </span>
                </div>

                <div className="w-full h-1 rounded-full bg-[#070B11] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${cond.progressPercent}%`,
                      backgroundColor: cond.completed
                        ? '#C8FF47'
                        : hasPartialHit
                          ? '#F59E0B'
                          : '#FF6B4A',
                    }}
                  />
                </div>

                {hasPartialHit && (
                  <div className="flex items-center gap-1.5 pt-0.5 text-[#F59E0B]">
                    <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-[10px] font-semibold leading-snug">
                      {cond.partialHitNote} — cumpra todos os critérios para finalizar o Guardião
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Dica Tática da IA + Botão Adaptar Prova */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Sparkles className="h-4 w-4 text-[#9B7BFF] shrink-0 mt-0.5" />
          <p className="font-sans text-xs text-[#CBD5E1] leading-relaxed">{boss.tacticalTip}</p>
        </div>

        {onReroll && (
          <button
            type="button"
            onClick={onReroll}
            disabled={!boss.canReroll || isRerolling}
            title={
              boss.rerollReason === 'injury_conflict'
                ? 'Conflito articular detectado — adapte a prova gratuitamente'
                : boss.rerollReason === 'inactive_sport'
                  ? 'Modalidade desativada nas configurações — adapte gratuitamente'
                  : boss.canReroll
                    ? 'Solicitar nova prova à IA entre suas modalidades ativas (1x a cada 7 dias)'
                    : 'Adaptação tática em recarga (disponível 1x a cada 7 dias, em caso de lesão ou esporte desativado)'
            }
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-mono text-[11px] font-semibold shrink-0 transition-colors ${
              isFreeAdaptation
                ? 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/35 hover:bg-[#F59E0B]/25 cursor-pointer'
                : boss.canReroll
                  ? 'bg-[#151E2C] hover:bg-[#1C2738] text-[#CBD5E1] border border-white/[0.08] cursor-pointer'
                  : 'bg-[#151E2C]/50 text-[#64748B] border border-white/[0.04] cursor-not-allowed'
            }`}
          >
            {isFreeAdaptation ? (
              <ShieldAlert className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className={`h-3.5 w-3.5 ${isRerolling ? 'animate-spin' : ''}`} />
            )}
            <span>{rerollLabel}</span>
          </button>
        )}
      </div>
    </section>
  );
};
