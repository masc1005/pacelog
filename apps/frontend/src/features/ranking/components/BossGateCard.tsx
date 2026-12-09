import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Vault,
} from 'lucide-react';
import type { ActiveBossGateDTO } from '@pacelog/shared';

interface BossGateCardProps {
  boss: ActiveBossGateDTO;
  compact?: boolean;
  onReroll?: () => void;
  isRerolling?: boolean;
}

export const BossGateCard: React.FC<BossGateCardProps> = ({
  boss,
  compact = false,
  onReroll,
  isRerolling = false,
}) => {
  const navigate = useNavigate();
  const sportsHeader = boss.drawnSportNames.join(' / ').toUpperCase();
  const primaryCondition = boss.conditions[0];

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => navigate('/progress?tab=rank')}
        className="w-full rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-[#FF6B4A]/35 p-4 text-left flex flex-col gap-2.5 transition-all cursor-pointer relative overflow-hidden active:scale-[0.99]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at top right, rgba(255,107,74,0.14), transparent 65%)',
          }}
        />

        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A] truncate">
            <Swords className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              ⚔ GUARDIÃO DE NV. {boss.targetLevel} • {boss.difficultyBadge} • {sportsHeader}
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

        {/* Barra de HP */}
        <div className="relative w-full h-2 rounded-full bg-[#151E2C] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#FF6B4A] transition-all duration-500"
            style={{ width: `${boss.hpRemainingPercent}%` }}
          />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {primaryCondition && (
            <span className="font-sans text-xs text-[#CBD5E1] line-clamp-1 flex-1 min-w-0">
              {primaryCondition.label}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] font-semibold text-[#C8FF47] bg-[#151E2C] border border-white/[0.06] px-2 py-0.5 rounded-full shrink-0">
            <Vault className="h-3 w-3" />
            +{boss.bankedXp.toLocaleString('pt-BR')} XP no cofre
          </span>
        </div>
      </button>
    );
  }

  return (
    <section
      aria-label="Desafio de Promoção — Guardião de Patamar"
      className="rounded-2xl bg-[#0E1520] border border-[#FF6B4A]/40 p-4 sm:p-5 flex flex-col gap-4 relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at top right, rgba(255,107,74,0.16), transparent 62%)',
        }}
      />

      {/* Topo: Selo de dificuldade + Esporte(s) sorteado(s) */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF6B4A]/15 border border-[#FF6B4A]/35 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A]">
            <Swords className="h-3 w-3" />
            ⚔ PROVA NV. {boss.targetLevel} • {boss.difficultyBadge}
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

        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold text-[#C8FF47] bg-[#151E2C] border border-white/[0.06] px-2.5 py-0.5 rounded-full">
          <Vault className="h-3 w-3" />
          +{boss.bankedXp.toLocaleString('pt-BR')} XP no cofre
        </span>
      </div>

      {/* Identidade do Boss & Lore */}
      <div className="relative flex flex-col gap-1">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
          {boss.bossTitle}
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
          {boss.windowDays ? ` • Janela de ${boss.windowDays} dias` : ''}
        </span>

        <div className="flex flex-col gap-2">
          {boss.conditions.map((cond) => (
            <div
              key={cond.id}
              className={`rounded-xl p-3 border flex flex-col gap-1.5 ${
                cond.completed
                  ? 'bg-[#151E2C] border-[#C8FF47]/40'
                  : 'bg-[#151E2C]/80 border-white/[0.06]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2
                    className={`h-4 w-4 mt-0.5 shrink-0 ${
                      cond.completed ? 'text-[#C8FF47]' : 'text-[#64748B]'
                    }`}
                  />
                  <span className="font-sans text-xs font-semibold text-[#F1F5F9] leading-snug">
                    {cond.label}
                  </span>
                </div>
                <span
                  className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                    cond.completed ? 'text-[#C8FF47]' : 'text-[#94A3B8]'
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
                    backgroundColor: cond.completed ? '#C8FF47' : '#FF6B4A',
                  }}
                />
              </div>
            </div>
          ))}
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
                : boss.canReroll
                  ? 'Sortear nova prova entre suas modalidades ativas (1x a cada 7 dias)'
                  : 'Adaptação tática em recarga (disponível 1x a cada 7 dias ou em caso de lesão)'
            }
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-mono text-[11px] font-semibold shrink-0 transition-colors ${
              boss.rerollReason === 'injury_conflict'
                ? 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/35 hover:bg-[#F59E0B]/25 cursor-pointer'
                : boss.canReroll
                  ? 'bg-[#151E2C] hover:bg-[#1C2738] text-[#CBD5E1] border border-white/[0.08] cursor-pointer'
                  : 'bg-[#151E2C]/50 text-[#64748B] border border-white/[0.04] cursor-not-allowed'
            }`}
          >
            {boss.rerollReason === 'injury_conflict' ? (
              <ShieldAlert className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className={`h-3.5 w-3.5 ${isRerolling ? 'animate-spin' : ''}`} />
            )}
            <span>
              {isRerolling
                ? 'Adaptando…'
                : boss.rerollReason === 'injury_conflict'
                  ? 'Adaptar (Proteção)'
                  : boss.canReroll
                    ? 'Adaptar Prova'
                    : 'Prova Fixada (7d)'}
            </span>
          </button>
        )}
      </div>
    </section>
  );
};
