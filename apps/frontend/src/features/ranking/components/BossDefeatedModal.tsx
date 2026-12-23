import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { ArrowRight, ScrollText, Swords, Trophy, Vault, X } from 'lucide-react';
import type { BossDefeatedEventDTO } from '@pacelog/shared';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { suppressLevelUpForPromotion } from './LevelUpModal';
import { getCachedUser } from '../../../contexts/AuthContext';
import { ShareCardButton } from '../../share-cards/components/ShareCardButton';
import { ShareCardSheet } from '../../share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildBossChronicleShareCardData,
} from '../../share-cards/utils/shareCardMappers';

const BOSS_VICTORY_CUSTOM_EVENT = 'pacelog:boss-defeated';
const SEEN_BOSS_STORAGE_PREFIX = 'pacelog:seen-boss-victory:';

export function hasSeenBossVictory(bossId: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(`${SEEN_BOSS_STORAGE_PREFIX}${bossId}`) === '1';
  } catch {
    return false;
  }
}

export function markBossVictorySeen(bossId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${SEEN_BOSS_STORAGE_PREFIX}${bossId}`, '1');
  } catch {
    // Ignora falha de storage
  }
}

export function emitBossDefeatedEvent(event: BossDefeatedEventDTO): void {
  if (!event?.bossId || hasSeenBossVictory(event.bossId)) return;
  markBossVictorySeen(event.bossId);
  if (event.promoted && Number.isFinite(event.newLevel)) {
    suppressLevelUpForPromotion(null, event.newLevel);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOSS_VICTORY_CUSTOM_EVENT, { detail: event }));
  }
}

interface BossDefeatedModalProps {
  event: BossDefeatedEventDTO | null;
  onClose: () => void;
}

export const BossDefeatedModal: React.FC<BossDefeatedModalProps> = ({ event, onClose }) => {
  const navigate = useNavigate();
  const [showShareSheet, setShowShareSheet] = useState(false);

  useEffect(() => {
    if (!event || typeof window === 'undefined') return;
    try {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.65 },
        colors: ['#C8FF47', '#34D399', '#9B7BFF', '#F59E0B'],
      });
    } catch {
      // Ignora em ambientes sem canvas
    }
  }, [event]);

  if (!event) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Guardião derrotado: ${event.bossName}`}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0E1520] border border-[#C8FF47]/45 p-5 sm:p-6 flex flex-col gap-4 shadow-[0_0_40px_rgba(200,255,71,0.16)] relative overflow-hidden level-up-card-enter">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at top, ${event.accentColor}26, transparent 65%)`,
          }}
        />

        <div className="relative flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C8FF47]/15 border border-[#C8FF47]/35 font-mono text-[10px] font-bold uppercase tracking-widest text-[#C8FF47]">
            <Swords className="h-3 w-3" />
            Guardião Derrotado • HP 0%
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar celebração"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex flex-col items-center text-center gap-3 py-1">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center border border-white/[0.08] level-up-emblem-pop"
            style={{ backgroundColor: `${event.accentColor}18` }}
          >
            <RankArchetypeEmblem
              universe={event.universe}
              level={event.newLevel}
              accentColor={event.accentColor}
              size="lg"
            />
          </div>

          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
              {event.bossName} caiu em {event.drawnSportNames.join(' & ')}
            </p>
            {event.promoted ? (
              <>
                <div className="inline-flex items-center gap-2 font-mono tabular-nums text-xs font-bold text-[#C8FF47]">
                  <span>NV {event.previousLevel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>NV {event.newLevel}</span>
                </div>
                <h2 className="font-sans text-2xl font-bold text-[#F1F5F9] leading-tight">
                  {event.newTitle}
                </h2>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-2 font-mono tabular-nums text-xs font-bold text-[#34D399]">
                  <span>PORTÃO DO NV {event.newLevel} ABERTO ✓</span>
                </div>
                <h2 className="font-sans text-xl font-bold text-[#F1F5F9] leading-tight">
                  Guardião Derrotado!
                </h2>
                <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
                  A barreira foi quebrada. Complete 100% da barra de XP para avançar automaticamente
                  para <strong className="text-[#F1F5F9]">NV {event.newLevel} • {event.newTitle}</strong>.
                </p>
              </>
            )}
          </div>

          {event.defeatNarrative && (
            <div
              className="w-full rounded-xl bg-[#151E2C]/90 border border-[#9B7BFF]/30 px-3.5 py-3 text-left flex flex-col gap-1"
              data-testid="boss-defeated-modal-narrative"
            >
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#9B7BFF]">
                <ScrollText className="h-3 w-3" />
                Crônica da Vitória
              </span>
              <p className="font-sans text-xs text-[#E2E8F0] leading-relaxed">
                {event.defeatNarrative}
              </p>
            </div>
          )}

          {event.promoted && event.unlockedBankedXp > 0 && (
            <div className="w-full rounded-xl bg-[#151E2C] border border-[#C8FF47]/25 px-3.5 py-2.5 flex items-center justify-center gap-2">
              <Vault className="h-4 w-4 text-[#C8FF47] shrink-0" />
              <span className="font-mono tabular-nums text-xs font-semibold text-[#F1F5F9]">
                +{event.unlockedBankedXp.toLocaleString('pt-BR')} XP liberados do Cofre de Espera
              </span>
            </div>
          )}
        </div>

        <div className="relative flex flex-col gap-2 pt-1">
          <ShareCardButton
            variant="pill"
            label="Compartilhar Crônica"
            onClick={() => setShowShareSheet(true)}
            className="w-full py-2.5 border-[#9B7BFF]/40 text-[#E9D5FF] hover:border-[#9B7BFF]"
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
          payload={buildBossChronicleShareCardData(
            event,
            buildAthleteSignature({
              name: getCachedUser()?.name,
              rankLevel: event.newLevel,
              rankTitle: event.newTitle,
              rankAccentColor: event.accentColor,
            })
          )}
        />
      )}
    </div>
  );
};

/**
 * Host global montado no MainLayout para exibir o modal de vitória imediatamente
 * ao concluir qualquer sessão que derrote o Guardião de Patamar.
 */
export const BossVictoryHost: React.FC = () => {
  const [activeEvent, setActiveEvent] = useState<BossDefeatedEventDTO | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<BossDefeatedEventDTO>).detail;
      if (detail) setActiveEvent(detail);
    };
    window.addEventListener(BOSS_VICTORY_CUSTOM_EVENT, handler);
    return () => window.removeEventListener(BOSS_VICTORY_CUSTOM_EVENT, handler);
  }, []);

  return <BossDefeatedModal event={activeEvent} onClose={() => setActiveEvent(null)} />;
};
