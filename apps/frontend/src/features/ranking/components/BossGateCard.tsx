import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  RefreshCw,
  ShieldAlert,
  Swords,
  Trophy,
  Vault,
  Zap,
} from 'lucide-react';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';
import {
  RANK_UNIVERSE_LABELS,
  type ActiveBossGateDTO,
  type BossStatus,
  type ConvergenceRouteId,
  type DefeatedBossSummaryDTO,
} from '@pacelog/shared';
import {
  resolveBossHitTier,
  resolveClassStrikeProfile,
  type BossHitTier,
  type ClassStrikeProfile,
} from './bossHitEffects';

const BOSS_LAST_HP_STORAGE_PREFIX = 'pacelog:boss-last-hp:';

interface BossHitEffectState {
  key: number;
  damage: number;
  isPartial: boolean;
  tier: BossHitTier;
  shakeClass: string;
  drainMs: number;
  trailMs: number;
  flashAlpha: number;
  intensityLevel: 1 | 2 | 3 | 4;
  profile: ClassStrikeProfile;
}

function readStoredBossHp(bossId: string): number | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${BOSS_LAST_HP_STORAGE_PREFIX}${bossId}`);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredBossHp(bossId: string, hp: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${BOSS_LAST_HP_STORAGE_PREFIX}${bossId}`, String(hp));
  } catch {
    // Ignora falha de storage
  }
}

interface BossGateCardProps {
  boss: ActiveBossGateDTO | null;
  bossStatus?: BossStatus;
  currentLevelDefeatedBoss?: DefeatedBossSummaryDTO | null;
  pendingSpawnReason?: string | null;
  isPromotionLocked?: boolean;
  routeId?: ConvergenceRouteId | string | null;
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
  routeId,
  onReroll,
  isRerolling = false,
  onSpawn,
  isSpawning = false,
}) => {
  const bossId = boss?.id ?? null;
  const targetHp = boss?.hpRemainingPercent ?? 100;
  const hasAnyPartialHit = Boolean(
    boss?.conditions.some((c) => !c.completed && Boolean(c.partialHitNote))
  );

  const [displayHp, setDisplayHp] = useState<number>(targetHp);
  const [trailHp, setTrailHp] = useState<number>(targetHp);
  const [animatedLabelHp, setAnimatedLabelHp] = useState<number>(targetHp);
  const [hitEffect, setHitEffect] = useState<BossHitEffectState | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!bossId) return;

    const storedHp = readStoredBossHp(bossId);
    const baselineHp = storedHp !== null ? storedHp : targetHp < 100 ? 100 : targetHp;
    const damage = Math.max(0, Math.round(baselineHp - targetHp));

    writeStoredBossHp(bossId, targetHp);

    if (damage <= 0) {
      setDisplayHp(targetHp);
      setTrailHp(targetHp);
      setAnimatedLabelHp(targetHp);
      return;
    }

    const tierInfo = resolveBossHitTier(damage, targetHp);
    const profile = resolveClassStrikeProfile(routeId);

    // Inicia no HP anterior e dispara sequência RPG proporcional ao tier + classe do atleta
    setDisplayHp(baselineHp);
    setTrailHp(baselineHp);
    setAnimatedLabelHp(baselineHp);
    setHitEffect({
      key: Date.now(),
      damage,
      isPartial: hasAnyPartialHit,
      ...tierInfo,
      profile,
    });

    const startTimer = window.setTimeout(() => {
      setDisplayHp(targetHp);

      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / tierInfo.drainMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = Math.round(baselineHp - (baselineHp - targetHp) * eased);
        setAnimatedLabelHp(current);
        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        }
      };
      rafRef.current = window.requestAnimationFrame(step);
    }, 140);

    const trailTimer = window.setTimeout(() => {
      setTrailHp(targetHp);
    }, 480);

    const clearTimer = window.setTimeout(() => {
      setHitEffect(null);
    }, Math.max(1950, tierInfo.trailMs + 500));

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(trailTimer);
      window.clearTimeout(clearTimer);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [bossId, targetHp, hasAnyPartialHit, routeId]);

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
          <div className="w-10 h-10 rounded-xl bg-[#151E2C] border border-white/[0.06] flex items-center justify-center shrink-0">
            <VelocityAiIcon className="h-5 w-5" />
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
            <VelocityAiIcon className={`h-3.5 w-3.5 ${isSpawning ? 'animate-spin' : ''}`} variant="mono" />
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

  const strikeProfile = hitEffect?.profile ?? null;
  const slashHeightClass =
    hitEffect?.intensityLevel === 4
      ? 'h-2'
      : hitEffect?.intensityLevel === 3
        ? 'h-1.5'
        : hitEffect?.intensityLevel === 2
          ? 'h-1'
          : 'h-0.5';

  return (
    <section
      key={hitEffect ? `boss-card-hit-${hitEffect.key}` : 'boss-card'}
      aria-label="Desafio de Promoção — Guardião de Patamar"
      style={hitEffect && strikeProfile ? { borderColor: strikeProfile.borderColor } : undefined}
      className={`rounded-2xl bg-[#0E1520] border p-4 sm:p-5 flex flex-col gap-4 relative overflow-hidden ${
        isPromotionLocked ? 'border-[#FF6B4A]/50' : 'border-[#FF6B4A]/30'
      } ${hitEffect ? hitEffect.shakeClass : ''}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at top right, rgba(255,107,74,0.14), transparent 62%)',
        }}
      />

      {hitEffect && strikeProfile && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 boss-hit-flash z-10"
            style={{
              background: `radial-gradient(circle at 50% 45%, rgba(${strikeProfile.flashRgb}, ${hitEffect.flashAlpha}), transparent 72%)`,
            }}
          />

          {/* 1. FORÇA — Impacto Sísmico (onda vertical pesada + shockwave) */}
          {strikeProfile.style === 'smash' && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
              >
                <div
                  className="w-2/3 h-3 rounded-full boss-smash-slam"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${strikeProfile.secondaryColor}, ${strikeProfile.accentColor}, transparent)`,
                    boxShadow: `0 0 26px ${strikeProfile.accentColor}`,
                  }}
                />
              </div>
              {hitEffect.intensityLevel >= 2 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                >
                  <div
                    className="w-44 h-44 rounded-full border-2 boss-shockwave-ring"
                    style={{ borderColor: strikeProfile.accentColor }}
                  />
                </div>
              )}
            </>
          )}

          {/* 2. COMBATE — Rajada Marcial (anéis de impacto em combo) */}
          {strikeProfile.style === 'combo' && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
              <div
                className="absolute top-[36%] left-[32%] w-20 h-20 rounded-full border-2 boss-combo-burst-1"
                style={{ borderColor: strikeProfile.accentColor }}
              />
              {hitEffect.intensityLevel >= 2 && (
                <div
                  className="absolute top-[28%] left-[56%] w-24 h-24 rounded-full border-2 boss-combo-burst-2"
                  style={{ borderColor: strikeProfile.secondaryColor }}
                />
              )}
              {hitEffect.intensityLevel >= 3 && (
                <div
                  className="absolute top-[42%] left-[44%] w-28 h-28 rounded-full border-2 boss-combo-burst-3"
                  style={{ borderColor: '#FDE047' }}
                />
              )}
            </div>
          )}

          {/* 3. FÔLEGO — Corte de Vento / Respiração (lâmina ciano + X no crítico/final) */}
          {strikeProfile.style === 'wind_slash' && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
              >
                <div
                  className={`w-[145%] ${slashHeightClass} rounded-full boss-slash-sweep`}
                  style={{
                    background: `linear-gradient(90deg, transparent, #FFFFFF, ${strikeProfile.accentColor}, ${strikeProfile.secondaryColor}, transparent)`,
                    boxShadow: `0 0 22px ${strikeProfile.accentColor}`,
                  }}
                />
              </div>
              {hitEffect.intensityLevel >= 3 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                >
                  <div
                    className={`w-[145%] ${slashHeightClass} rounded-full boss-slash-sweep-reverse`}
                    style={{
                      background: `linear-gradient(90deg, transparent, #FFFFFF, ${strikeProfile.secondaryColor}, ${strikeProfile.accentColor}, transparent)`,
                      boxShadow: `0 0 24px ${strikeProfile.secondaryColor}`,
                    }}
                  />
                </div>
              )}
            </>
          )}

          {/* 4. AGILIDADE — Relâmpago SVG (raio elétrico + descarga) */}
          {strikeProfile.style === 'lightning' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center z-10 boss-lightning-flicker"
            >
              <svg
                viewBox="0 0 240 120"
                className="w-full h-full max-w-md"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M25 18 L92 48 L74 58 L148 84 L126 92 L215 110"
                  stroke={strikeProfile.accentColor}
                  strokeWidth={hitEffect.intensityLevel >= 3 ? 5 : 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: `drop-shadow(0 0 10px ${strikeProfile.accentColor})` }}
                />
                {hitEffect.intensityLevel >= 3 && (
                  <path
                    d="M205 14 L140 50 L158 60 L82 96"
                    stroke={strikeProfile.secondaryColor}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: `drop-shadow(0 0 10px ${strikeProfile.secondaryColor})` }}
                  />
                )}
              </svg>
            </div>
          )}

          {/* 5. POLIATLETA / AVATAR — Convergência Elemental Prismática */}
          {strikeProfile.style === 'cosmic' && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
              >
                <div
                  className="w-36 h-36 rounded-2xl border-2 boss-cosmic-prism"
                  style={{
                    borderColor: strikeProfile.accentColor,
                    boxShadow: `0 0 26px ${strikeProfile.secondaryColor}, inset 0 0 18px ${strikeProfile.accentColor}`,
                  }}
                />
              </div>
              {hitEffect.intensityLevel >= 2 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                >
                  <div
                    className={`w-[145%] ${slashHeightClass} rounded-full boss-slash-sweep`}
                    style={{
                      background:
                        'linear-gradient(90deg, transparent, #9B7BFF, #38BDF8, #C8FF47, transparent)',
                      boxShadow: '0 0 24px rgba(200,255,71,0.9)',
                    }}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}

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

      {/* Barra de HP do Guardião com rastro de dano estilo RPG */}
      <div className="relative flex flex-col gap-1.5 p-3 rounded-xl bg-[#151E2C] border border-white/[0.06]">
        {hitEffect && strikeProfile && (
          <div
            key={hitEffect.key}
            aria-live="polite"
            style={{
              backgroundColor:
                hitEffect.tier === 'finisher' ? '#C8FF47' : strikeProfile.accentColor,
              boxShadow: `0 0 ${hitEffect.intensityLevel * 7}px ${strikeProfile.accentColor}`,
            }}
            className={`pointer-events-none absolute -top-2.5 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-extrabold text-[#070B11] boss-damage-float ${
              hitEffect.intensityLevel >= 3 ? 'text-xs' : 'text-[11px]'
            }`}
          >
            {hitEffect.isPartial || hitEffect.intensityLevel >= 3 ? (
              <Zap className="h-3 w-3 shrink-0" />
            ) : (
              <Swords className="h-3 w-3 shrink-0" />
            )}
            <span>
              {strikeProfile.tierLabels[hitEffect.tier]}-{hitEffect.damage}% HP
              {hitEffect.isPartial && hitEffect.tier !== 'finisher' ? ' • PARCIAL' : ''}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between font-mono tabular-nums text-xs">
          <span className="uppercase tracking-wider text-[#94A3B8] text-[10px] font-semibold">
            HP do Guardião
          </span>
          <span
            className="font-bold transition-colors"
            style={{
              color: hitEffect
                ? hitEffect.tier === 'finisher'
                  ? '#C8FF47'
                  : strikeProfile?.accentColor ?? '#FDE047'
                : '#FF6B4A',
            }}
          >
            HP {animatedLabelHp}%
          </span>
        </div>
        <div className="relative w-full h-2.5 rounded-full bg-[#070B11] overflow-hidden">
          {/* Rastro luminoso de dano que derrete logo atrás do HP real */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${trailHp}%`,
              backgroundColor: strikeProfile?.trailColor ?? 'rgba(255, 255, 255, 0.72)',
              transition: `width ${hitEffect?.trailMs ?? 1500}ms cubic-bezier(0, 0, 0.2, 1)`,
            }}
          />
          {/* Barra principal de HP */}
          <div
            className="relative h-full rounded-full bg-[#FF6B4A]"
            style={{
              width: `${displayHp}%`,
              transition: `width ${hitEffect?.drainMs ?? 1300}ms cubic-bezier(0, 0, 0.2, 1)`,
            }}
          />
        </div>
      </div>

      {/* Condições Objetivas como Checklist de Tasks (sem segunda barra de progresso) */}
      <div className="relative flex flex-col gap-2">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
          {boss.conditions.length > 1 ? 'Checklist da Prova' : 'Checklist da Vitória'}
          {boss.windowDays ? ` • Janela deslizante de ${boss.windowDays} dias` : ''}
        </span>

        <div className="flex flex-col gap-2">
          {boss.conditions.map((cond) => {
            const hasPartialHit = Boolean(!cond.completed && cond.partialHitNote);
            const primaryMet = cond.completed
              ? true
              : cond.mode === 'pace_under'
                ? cond.currentValue > 0 && cond.currentValue <= cond.targetValue
                : cond.currentValue >= cond.targetValue;

            const missedRpeMatch = cond.partialHitNote?.match(/RPE\s+([\d.]+\/[\d.]+)/i);
            const rpeMet =
              cond.minRpe !== undefined
                ? cond.completed || (cond.currentValue > 0 && !missedRpeMatch)
                : true;

            const missedDistMatch = cond.partialHitNote?.match(/([\d.]+\/[\d.]+\s*km)/i);
            const distanceMet =
              cond.minDistanceKm !== undefined
                ? cond.completed || (cond.currentValue > 0 && !missedDistMatch)
                : true;

            const tasks: Array<{
              key: string;
              label: string;
              done: boolean;
              pendingAlert?: boolean;
              statusText: string;
            }> = [
              {
                key: `${cond.id}-primary`,
                label: cond.label,
                done: primaryMet,
                statusText:
                  cond.mode === 'pace_under'
                    ? primaryMet
                      ? 'Atingido'
                      : `${cond.progressPercent}%`
                    : `${cond.currentValue}/${cond.targetValue} ${cond.unit}`,
              },
            ];

            if (cond.minRpe !== undefined) {
              tasks.push({
                key: `${cond.id}-rpe`,
                label: `Manter intensidade mínima (RPE ≥ ${cond.minRpe})`,
                done: rpeMet,
                pendingAlert: Boolean(missedRpeMatch),
                statusText: rpeMet
                  ? `RPE ≥ ${cond.minRpe}`
                  : missedRpeMatch
                    ? `RPE ${missedRpeMatch[1]}`
                    : `RPE ≥ ${cond.minRpe}`,
              });
            }

            if (cond.minDistanceKm !== undefined) {
              tasks.push({
                key: `${cond.id}-dist`,
                label: `Percorrer distância mínima (≥ ${cond.minDistanceKm} km)`,
                done: distanceMet,
                pendingAlert: Boolean(missedDistMatch),
                statusText: distanceMet
                  ? `≥ ${cond.minDistanceKm} km`
                  : missedDistMatch
                    ? missedDistMatch[1]
                    : `≥ ${cond.minDistanceKm} km`,
              });
            }

            return (
              <div
                key={cond.id}
                className={`rounded-xl p-3 border flex flex-col gap-2 ${
                  cond.completed
                    ? 'bg-[#151E2C] border-[#C8FF47]/40'
                    : hasPartialHit
                      ? 'bg-[#151E2C]/90 border-[#F59E0B]/35'
                      : 'bg-[#151E2C]/80 border-white/[0.06]'
                }`}
              >
                <div className="flex flex-col gap-2">
                  {tasks.map((task) => (
                    <div
                      key={task.key}
                      className="flex items-start justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                            task.done
                              ? 'bg-[#C8FF47] border-[#C8FF47] text-[#070B11]'
                              : task.pendingAlert
                                ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
                                : 'bg-[#0E1520] border-white/20 text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                        <span
                          className={`font-sans text-xs leading-snug ${
                            task.done
                              ? 'font-semibold text-[#CBD5E1] line-through decoration-[#C8FF47]/60'
                              : task.pendingAlert
                                ? 'font-semibold text-[#FDE68A]'
                                : 'font-semibold text-[#F1F5F9]'
                          }`}
                        >
                          {task.label}
                        </span>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                          task.done
                            ? 'text-[#C8FF47]'
                            : task.pendingAlert
                              ? 'text-[#F59E0B]'
                              : 'text-[#94A3B8]'
                        }`}
                      >
                        {task.statusText}
                      </span>
                    </div>
                  ))}
                </div>

                {hasPartialHit && (
                  <div className="flex items-center gap-1.5 pt-1.5 border-t border-white/[0.06] text-[#F59E0B]">
                    <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-[10px] font-semibold leading-snug">
                      {cond.partialHitNote} — complete todas as tasks para finalizar o Guardião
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
          <VelocityAiIcon className="h-4 w-4 shrink-0 mt-0.5" />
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
