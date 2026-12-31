import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Shield, Swords, RotateCw, Check } from 'lucide-react';
import type {
  BossStrikesEvaluation,
  SessionBattleSnapshot,
  ShadowDeltaEvaluation,
} from '@pacelog/shared';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';

export interface ShadowBossBarProps {
  battleSnapshot: SessionBattleSnapshot | null | undefined;
  shadowDelta: ShadowDeltaEvaluation;
  evaluation: BossStrikesEvaluation;
  eligibleForFreeSummonCount?: number;
  isGeneratingStrikes?: boolean;
  hitShakeKey?: number;
  defaultExpanded?: boolean;
  onGenerateStrikes?: () => void;
}

function formatSignedKg(deltaKg: number): string {
  const rounded = Math.round(deltaKg);
  const abs = Math.abs(rounded).toLocaleString('pt-BR');
  if (rounded > 0) return `+${abs} kg`;
  if (rounded < 0) return `-${abs} kg`;
  return '0 kg';
}

export const ShadowBossBar: React.FC<ShadowBossBarProps> = ({
  battleSnapshot,
  shadowDelta,
  evaluation,
  eligibleForFreeSummonCount = 0,
  isGeneratingStrikes = false,
  hitShakeKey = 0,
  defaultExpanded = false,
  onGenerateStrikes,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!battleSnapshot) return null;

  const mode = battleSnapshot.mode;
  const hasShadowRef = shadowDelta.shadowReferenceVolumeKg > 0;
  const shadowText = hasShadowRef
    ? `${formatSignedKg(shadowDelta.deltaKg)} vs última`
    : shadowDelta.currentValidVolumeKg > 0
      ? `${shadowDelta.currentValidVolumeKg.toLocaleString('pt-BR')} kg VL`
      : 'Linha de base';

  const modeBadge =
    mode === 'direct'
      ? {
          label: 'GOLPE DIRETO',
          cls: 'bg-[#FF6B4A]/15 text-[#FF6B4A] border-[#FF6B4A]/35',
        }
      : mode === 'flank'
        ? {
            label: 'GOLPE DE FLANCO',
            cls: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35',
          }
        : {
            label: 'ACERTO NA SOMBRA',
            cls: 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/35',
          };

  const bossPillText =
    mode === 'xp_shadow'
      ? `+${evaluation.effectiveBonusXp} XP`
      : evaluation.isKnockout
        ? 'NOCAUTE 0%'
        : `HP ${evaluation.projectedHpPct}%`;

  const bossPillColor =
    evaluation.isKnockout
      ? 'border-[#C8FF47]/40 bg-[#C8FF47]/15 text-[#C8FF47]'
      : mode === 'direct'
        ? 'border-[#FF6B4A]/35 bg-[#FF6B4A]/10 text-[#FF6B4A]'
        : mode === 'flank'
          ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]'
          : 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399]';

  const showCounterAttackInfo =
    mode !== 'xp_shadow' && battleSnapshot.initialHpPct < 100;
  const pendingStrikesCount = Math.max(0, evaluation.totalStrikes - evaluation.hitsLanded);

  const canSummonFreeWorkout =
    battleSnapshot.strikesStatus === 'idle' &&
    evaluation.totalStrikes === 0 &&
    eligibleForFreeSummonCount >= 2 &&
    Boolean(onGenerateStrikes);

  const canRetryUnavailable =
    battleSnapshot.strikesStatus === 'unavailable' && Boolean(onGenerateStrikes);

  return (
    <section
      key={hitShakeKey > 0 ? `shadow-bar-${hitShakeKey}` : 'shadow-bar'}
      aria-label="Modo Sombra e Batalha do Guardião"
      className={`border-b border-white/[0.06] bg-[#070B11]/95 px-4 py-2.5 transition-colors ${
        hitShakeKey > 0 ? 'boss-hit-shake' : ''
      }`}
    >
      {/* Linha compacta de 1 faixa */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full max-w-2xl mx-auto flex items-center justify-between gap-2.5 text-left cursor-pointer"
      >
        {/* Esquerda: Modo Sombra + micro-barra de progresso */}
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span aria-hidden="true" className="text-xs leading-none shrink-0">
              👻
            </span>
            <span
              className={`font-mono tabular-nums text-[11px] font-bold truncate ${
                shadowDelta.surpassedShadow
                  ? 'text-[#C8FF47]'
                  : hasShadowRef
                    ? 'text-[#38BDF8]'
                    : 'text-[#CBD5E1]'
              }`}
            >
              {shadowText}
            </span>
          </div>
          {hasShadowRef && (
            <div className="h-1 w-full max-w-[170px] rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  shadowDelta.surpassedShadow ? 'bg-[#C8FF47]' : 'bg-[#38BDF8]'
                }`}
                style={{ width: `${Math.min(100, Math.max(2, shadowDelta.progressPercent))}%` }}
              />
            </div>
          )}
        </div>

        {/* Direita: Pílula do Boss + chevron */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border font-mono tabular-nums text-[11px] font-bold ${bossPillColor}`}
          >
            <Swords className="w-3 h-3 shrink-0" />
            <span>
              {evaluation.hitsLanded}/{evaluation.totalStrikes} • {bossPillText}
            </span>
          </span>
          <span className="text-[#94A3B8]">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {/* Painel expansível com detalhes do Boss e desafios */}
      {expanded && (
        <div className="max-w-2xl mx-auto mt-3 pt-3 border-t border-white/[0.06] flex flex-col gap-3">
          {/* Cabeçalho do Guardião */}
          <div className="p-3 rounded-[6px] bg-[#0E1520] border border-white/[0.06] flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                    {battleSnapshot.bossName}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[3px] border font-mono text-[9px] font-bold uppercase tracking-wider ${modeBadge.cls}`}
                  >
                    {modeBadge.label}
                  </span>
                </div>
                {battleSnapshot.bossSubtitle && (
                  <p className="font-sans text-xs text-[#94A3B8] truncate mt-0.5">
                    {battleSnapshot.bossSubtitle}
                  </p>
                )}
              </div>

              {hasShadowRef && (
                <div className="text-right shrink-0">
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                    {battleSnapshot.shadowSourceLabel ?? 'Referência'}
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#F1F5F9]">
                    {shadowDelta.currentValidVolumeKg.toLocaleString('pt-BR')} /{' '}
                    {shadowDelta.shadowReferenceVolumeKg.toLocaleString('pt-BR')} kg
                  </span>
                </div>
              )}
            </div>

            {/* Barra dupla de HP (rastro âmbar do HP inicial vs HP projetado atual) */}
            {mode !== 'xp_shadow' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between font-mono tabular-nums text-[10px]">
                  <span className="text-[#94A3B8] uppercase tracking-wider">
                    HP Projetado
                  </span>
                  <span className="text-[#F1F5F9] font-bold">
                    {battleSnapshot.initialHpPct}% →{' '}
                    <span
                      className={
                        evaluation.isKnockout
                          ? 'text-[#C8FF47]'
                          : evaluation.effectiveDamagePct > 0
                            ? 'text-[#34D399]'
                            : 'text-[#F1F5F9]'
                      }
                    >
                      {evaluation.projectedHpPct}%
                    </span>
                    {evaluation.effectiveDamagePct > 0 && (
                      <span className="text-[#34D399] ml-1">
                        (-{evaluation.effectiveDamagePct}%)
                      </span>
                    )}
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-[#151E2C] overflow-hidden border border-white/[0.06]">
                  {/* Rastro âmbar do HP inicial */}
                  <div
                    className="absolute inset-y-0 left-0 bg-[#F59E0B]/40 transition-all duration-300"
                    style={{ width: `${battleSnapshot.initialHpPct}%` }}
                  />
                  {/* Barra atual de HP projetado */}
                  <div
                    className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                      mode === 'direct' ? 'bg-[#FF6B4A]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${evaluation.projectedHpPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Trava de 1% HP no Modo Flanco */}
            {evaluation.flankFloorClamped && (
              <p className="font-mono text-[10px] text-[#F59E0B] leading-relaxed">
                🛡 Trava de Flanco ativa: o golpe na musculação reduz até 1% HP — o golpe final pertence à modalidade do Guardião.
              </p>
            )}

            {/* Micro-aviso discreto de Escudo de Recuperação / Contra-ataque no fechamento */}
            {showCounterAttackInfo && (
              battleSnapshot.readinessShieldActive ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[#34D399]/10 border border-[#34D399]/30 text-[#34D399] font-mono text-[10px] leading-snug">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Escudo de Recuperação ativo (Prontidão &lt; 50%): sem regeneração hoje.
                  </span>
                </div>
              ) : pendingStrikesCount > 0 ? (
                <p className="font-mono text-[10px] text-[#94A3B8] leading-snug">
                  Contra-ataque no fechamento: +{battleSnapshot.healPerMissedStrikePct}% HP por desafio não cumprido (teto +{battleSnapshot.maxSessionHealCapPct}%).
                </p>
              ) : null
            )}
          </div>

          {/* Lista compacta dos desafios IA */}
          {evaluation.strikes.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[#9B7BFF]">
                <VelocityAiIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Desafios Táticos do Guardião</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {evaluation.strikes.map(({ strike, completed, progressText }) => (
                  <div
                    key={strike.id}
                    className={`px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 ${
                      completed
                        ? 'bg-[#34D399]/[0.11] border-[#34D399]/35'
                        : 'bg-[#151E2C]/80 border-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {completed && <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" />}
                        <span
                          className={`font-sans text-xs font-semibold truncate ${
                            completed ? 'text-[#34D399]' : 'text-[#F1F5F9]'
                          }`}
                        >
                          {strike.title}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-[#94A3B8] truncate mt-0.5">
                        {strike.exerciseName} • {progressText}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-[10px] font-bold shrink-0 px-1.5 py-0.5 rounded-[3px] ${
                        completed
                          ? 'bg-[#34D399]/20 text-[#34D399]'
                          : mode === 'xp_shadow'
                            ? 'bg-[#9B7BFF]/15 text-[#9B7BFF]'
                            : 'bg-[#FF6B4A]/15 text-[#FF6B4A]'
                      }`}
                    >
                      {mode === 'xp_shadow' ? `+${strike.bonusXp} XP` : `-${strike.damagePct}% HP`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ação discreta de invocar / tentar novamente desafios IA */}
          {(canSummonFreeWorkout || canRetryUnavailable) && (
            <button
              type="button"
              onClick={onGenerateStrikes}
              disabled={isGeneratingStrikes}
              className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#9B7BFF]/40 bg-[#9B7BFF]/15 text-[#C4B5FD] hover:bg-[#9B7BFF]/25 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
            >
              {canRetryUnavailable ? (
                <RotateCw className={`w-3 h-3 ${isGeneratingStrikes ? 'animate-spin' : ''}`} />
              ) : (
                <VelocityAiIcon className={`w-3.5 h-3.5 ${isGeneratingStrikes ? 'animate-pulse' : ''}`} />
              )}
              <span>
                {isGeneratingStrikes
                  ? 'Invocando desafios…'
                  : canRetryUnavailable
                    ? 'Tentar desafios IA'
                    : 'Invocar Desafios IA'}
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
};
