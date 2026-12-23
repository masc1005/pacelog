import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { ArrowRight, Sparkles, Trophy, X, Zap } from 'lucide-react';
import {
  getRankingTierByLevel,
  type RankUniverse,
  type RankingSummary,
} from '@pacelog/shared';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { getCachedUser } from '../../../contexts/AuthContext';
import { ShareCardButton } from '../../share-cards/components/ShareCardButton';
import { ShareCardSheet } from '../../share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildLevelUpShareCardData,
} from '../../share-cards/utils/shareCardMappers';

const LEVEL_UP_CUSTOM_EVENT = 'pacelog:level-up';
const LAST_KNOWN_LEVEL_PREFIX = 'pacelog:last-known-rank-level:';
const SEEN_LEVEL_UP_PREFIX = 'pacelog:seen-level-up:';

export interface LevelUpEventDTO {
  userId: string;
  previousLevel: number;
  previousTitle: string;
  newLevel: number;
  newTitle: string;
  tagline: string;
  accentColor: string;
  universe: RankUniverse;
  points: number;
  eraName?: string | null;
  routeName?: string | null;
  isAscension?: boolean;
  levelsGained: number;
}

/**
 * Evita pop-up duplicado quando o BossDefeatedModal acabou de celebrar a mesma promoção
 * (ex.: ao derrotar o Guardião com a barra de XP já cheia).
 */
const suppressedPromotionLevels = new Map<number, number>();
const SUPPRESSION_WINDOW_MS = 30_000;

export function suppressLevelUpForPromotion(userId: string | null, newLevel: number): void {
  if (!Number.isFinite(newLevel) || newLevel < 2) return;
  suppressedPromotionLevels.set(newLevel, Date.now());
  if (userId) {
    markLevelUpSeen(userId, newLevel);
    const currentStored = getStoredRankLevel(userId);
    if (currentStored === null || newLevel > currentStored) {
      setStoredRankLevel(userId, newLevel);
    }
  }
}

export function isLevelUpSuppressedByBossModal(level: number): boolean {
  const ts = suppressedPromotionLevels.get(level);
  if (ts === undefined) return false;
  if (Date.now() - ts > SUPPRESSION_WINDOW_MS) {
    suppressedPromotionLevels.delete(level);
    return false;
  }
  return true;
}

export function clearSuppressedLevelUpsForTests(): void {
  suppressedPromotionLevels.clear();
}

export function getStoredRankLevel(userId: string): number | null {
  try {
    if (!userId || typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${LAST_KNOWN_LEVEL_PREFIX}${userId}`);
    if (raw === null) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
  } catch {
    return null;
  }
}

export function setStoredRankLevel(userId: string, level: number): void {
  try {
    if (!userId || !Number.isFinite(level) || level < 1 || typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(`${LAST_KNOWN_LEVEL_PREFIX}${userId}`, String(Math.floor(level)));
  } catch {
    // Ignora falha de storage
  }
}

export function hasSeenLevelUp(userId: string, level: number): boolean {
  try {
    if (!userId || typeof localStorage === 'undefined') return false;
    return localStorage.getItem(`${SEEN_LEVEL_UP_PREFIX}${userId}:${level}`) === '1';
  } catch {
    return false;
  }
}

export function markLevelUpSeen(userId: string, level: number): void {
  try {
    if (!userId || !Number.isFinite(level) || typeof localStorage === 'undefined') return;
    localStorage.setItem(`${SEEN_LEVEL_UP_PREFIX}${userId}:${Math.floor(level)}`, '1');
  } catch {
    // Ignora falha de storage
  }
}

export function emitLevelUpEvent(event: LevelUpEventDTO): boolean {
  if (!event?.userId || !Number.isFinite(event.newLevel) || event.newLevel <= event.previousLevel) {
    return false;
  }
  if (hasSeenLevelUp(event.userId, event.newLevel)) {
    return false;
  }
  markLevelUpSeen(event.userId, event.newLevel);
  setStoredRankLevel(event.userId, event.newLevel);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LEVEL_UP_CUSTOM_EVENT, { detail: event }));
  }
  return true;
}

/**
 * Avalia um RankingSummary recém-carregado contra o último nível conhecido do usuário.
 * - Na primeira carga sem histórico local, registra o nível atual silenciosamente (sem falso positivo).
 * - Quando detecta subida de nível real, dispara a animação de Level Up imediatamente.
 */
export function evaluateRankingSummaryLevelUp(
  userId: string,
  summary: RankingSummary,
  options?: { suppressLevel?: number | null }
): LevelUpEventDTO | null {
  if (!userId || !summary?.overall?.tier) return null;

  const currentTier = summary.overall.tier;
  const currentLevel = currentTier.level;
  const storedLevel = getStoredRankLevel(userId);

  if (storedLevel === null) {
    setStoredRankLevel(userId, currentLevel);
    return null;
  }

  if (currentLevel <= storedLevel) {
    if (currentLevel !== storedLevel) {
      setStoredRankLevel(userId, currentLevel);
    }
    return null;
  }

  setStoredRankLevel(userId, currentLevel);

  if (
    options?.suppressLevel === currentLevel ||
    isLevelUpSuppressedByBossModal(currentLevel)
  ) {
    markLevelUpSeen(userId, currentLevel);
    return null;
  }

  if (hasSeenLevelUp(userId, currentLevel)) {
    return null;
  }

  const prevTier = getRankingTierByLevel(Math.max(1, storedLevel));
  const event: LevelUpEventDTO = {
    userId,
    previousLevel: storedLevel,
    previousTitle: prevTier.title,
    newLevel: currentLevel,
    newTitle: currentTier.title,
    tagline: currentTier.tagline,
    accentColor: currentTier.accentColor,
    universe: currentTier.universe,
    points: summary.overall.points,
    eraName: summary.convergence?.eraName ?? null,
    routeName: summary.overall.routeName ?? summary.convergence?.routeName ?? null,
    isAscension: currentTier.isAscension ?? currentLevel > 50,
    levelsGained: currentLevel - storedLevel,
  };

  const emitted = emitLevelUpEvent(event);
  return emitted ? event : null;
}

interface LevelUpModalProps {
  event: LevelUpEventDTO | null;
  onClose: () => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({ event, onClose }) => {
  const navigate = useNavigate();
  const [showShareSheet, setShowShareSheet] = useState(false);

  useEffect(() => {
    if (!event || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let timerId: number | undefined;

    if (!prefersReducedMotion) {
      const palette = [event.accentColor, '#C8FF47', '#34D399', '#F1F5F9'];
      try {
        confetti({
          particleCount: 80,
          spread: 74,
          startVelocity: 42,
          origin: { y: 0.58 },
          colors: palette,
        });

        timerId = window.setTimeout(() => {
          try {
            confetti({
              particleCount: 38,
              angle: 62,
              spread: 52,
              origin: { x: 0.14, y: 0.68 },
              colors: palette,
            });
            confetti({
              particleCount: 38,
              angle: 118,
              spread: 52,
              origin: { x: 0.86, y: 0.68 },
              colors: palette,
            });
          } catch {
            // Ignora em ambientes sem canvas
          }
        }, 230);
      } catch {
        // Ignora em ambientes sem canvas
      }
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [event, onClose]);

  if (!event) return null;

  return (
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center bg-[#04070C]/85 backdrop-blur-md p-4 level-up-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Subiu para o nível ${event.newLevel}: ${event.newTitle}`}
      data-testid="level-up-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0E1520] border p-5 sm:p-6 flex flex-col gap-4 relative overflow-hidden level-up-card-enter"
        style={{
          borderColor: `${event.accentColor}75`,
          boxShadow: `0 0 56px ${event.accentColor}2e, 0 0 24px rgba(200,255,71,0.14)`,
        }}
      >
        {/* Brilho radial temático */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 18%, ${event.accentColor}30, transparent 62%)`,
          }}
        />

        {/* Feixe luminoso diagonal */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-24 level-up-sheen"
          style={{
            background: `linear-gradient(90deg, transparent, ${event.accentColor}26, rgba(200,255,71,0.22), transparent)`,
          }}
        />

        {/* Cabeçalho */}
        <div className="relative flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C8FF47]/15 border border-[#C8FF47]/40 font-mono text-[10px] font-bold uppercase tracking-widest text-[#C8FF47]">
            <Sparkles className="h-3 w-3" />
            {event.isAscension ? 'Ascensão Alcançada' : 'Level Up • Novo Patamar'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar animação de nível"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Palco animado do Emblema */}
        <div className="relative flex flex-col items-center text-center gap-3.5 pt-2 pb-1">
          <div className="relative w-28 h-28 flex items-center justify-center">
            {/* Anéis de onda de choque */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full border-2 level-up-shockwave-1"
              style={{ borderColor: event.accentColor }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full border border-[#C8FF47]/80 level-up-shockwave-2"
            />

            {/* Halo orbital rotativo */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full opacity-55 blur-[1px] level-up-aura-spin"
              style={{
                background: `conic-gradient(from 0deg, transparent 0deg, ${event.accentColor}90 75deg, transparent 150deg, #C8FF4780 245deg, transparent 360deg)`,
              }}
            />

            {/* Centelhas ascendentes */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 left-3 w-1.5 h-1.5 rounded-full bg-[#C8FF47] level-up-spark-1"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 right-2 w-1.5 h-1.5 rounded-full level-up-spark-2"
              style={{ backgroundColor: event.accentColor }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 right-4 w-1 h-1 rounded-full bg-[#F1F5F9] level-up-spark-3"
            />

            {/* Moldura do emblema */}
            <div
              className="relative w-24 h-24 rounded-2xl bg-[#070B11] border flex items-center justify-center level-up-emblem-pop"
              style={{
                borderColor: `${event.accentColor}65`,
                boxShadow: `inset 0 0 24px ${event.accentColor}24, 0 0 28px ${event.accentColor}30`,
              }}
            >
              <RankArchetypeEmblem
                universe={event.universe}
                level={event.newLevel}
                accentColor={event.accentColor}
                size="xl"
              />
            </div>
          </div>

          {/* Transição de Nível e Título */}
          <div className="space-y-1.5 level-up-number-rise">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#151E2C] border border-white/[0.08] font-mono tabular-nums text-xs font-bold">
              <span className="text-[#94A3B8]">NV {event.previousLevel}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#C8FF47]" />
              <span className="text-[#C8FF47] text-sm">NV {event.newLevel}</span>
              {event.levelsGained > 1 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded bg-[#C8FF47]/15 text-[10px] text-[#C8FF47]">
                  +{event.levelsGained}
                </span>
              )}
            </div>

            <h2 className="font-sans text-2xl sm:text-[26px] font-bold text-[#F1F5F9] leading-tight tracking-tight">
              {event.newTitle}
            </h2>

            {(event.eraName || event.routeName) && (
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                {[event.eraName, event.routeName].filter(Boolean).join(' • ')}
              </p>
            )}

            <p className="font-sans text-xs text-[#CBD5E1] leading-relaxed max-w-xs mx-auto pt-0.5">
              “{event.tagline}”
            </p>
          </div>

          {/* Métricas de telemetria da promoção */}
          <div className="w-full rounded-xl bg-[#151E2C]/90 border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left level-up-details-rise">
            <div className="min-w-0">
              <span className="block font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
                Patamar anterior
              </span>
              <span className="block font-sans text-xs font-medium text-[#CBD5E1] truncate">
                NV {event.previousLevel} • {event.previousTitle}
              </span>
            </div>
            <div className="shrink-0 text-right">
              <span className="block font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
                XP acumulado
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold text-[#C8FF47]">
                <Zap className="h-3 w-3" />
                {event.points.toLocaleString('pt-BR')} pts
              </span>
            </div>
          </div>
        </div>

        {/* Ações */}
        <div className="relative flex flex-col gap-2 pt-1 level-up-details-rise">
          <ShareCardButton
            variant="pill"
            label="Compartilhar Conquista"
            onClick={() => setShowShareSheet(true)}
            className="w-full py-2.5 border-[#C8FF47]/35 text-[#C8FF47]"
          />
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.06] font-sans text-xs font-semibold text-[#CBD5E1] cursor-pointer"
            >
              Continuar
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/progress?tab=rank');
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] font-sans text-xs font-bold text-[#070B11] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5" />
              Ver Patamar
            </button>
          </div>
        </div>
      </div>

      {showShareSheet && (
        <ShareCardSheet
          isOpen={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          payload={buildLevelUpShareCardData({
            event,
            athlete: buildAthleteSignature({
              name: getCachedUser()?.name,
              rankLevel: event.newLevel,
              rankTitle: event.newTitle,
              rankAccentColor: event.accentColor,
            }),
          })}
        />
      )}
    </div>
  );
};
