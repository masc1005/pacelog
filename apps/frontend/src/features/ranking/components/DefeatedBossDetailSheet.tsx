import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScrollText,
  Share2,
  Trophy,
  Vault,
} from 'lucide-react';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';
import type { DefeatedBossSummaryDTO } from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { ShareCardSheet } from '../../share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildBossChronicleShareCardData,
} from '../../share-cards/utils/shareCardMappers';

interface DefeatedBossDetailSheetProps {
  boss: DefeatedBossSummaryDTO | null;
  onClose: () => void;
  onGenerateNarrative?: (bossId: string) => Promise<void> | void;
  isGeneratingNarrative?: boolean;
  athleteName?: string | null;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

function formatConditionMetric(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value)
    ? value.toLocaleString('pt-BR')
    : value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export const DefeatedBossDetailSheet: React.FC<DefeatedBossDetailSheetProps> = ({
  boss,
  onClose,
  onGenerateNarrative,
  isGeneratingNarrative = false,
  athleteName,
}) => {
  const [showShareSheet, setShowShareSheet] = useState(false);

  if (!boss) return null;

  const hasNarrative = Boolean(boss.defeatNarrative && boss.defeatNarrative.trim());
  const hasConditions = Boolean(boss.completedConditions && boss.completedConditions.length > 0);

  return (
    <AppBottomSheet
      isOpen={Boolean(boss)}
      onClose={onClose}
      title={boss.bossName}
      subtitle={`NV ${boss.lockedLevel} → NV ${boss.targetLevel} · ${boss.sourceTierTitle} → ${boss.targetTierTitle}`}
      maxWidthClassName="sm:max-w-lg"
    >
      <div className="flex flex-col gap-4" data-testid="defeated-boss-detail-sheet">
        {/* Resumo do combate */}
        <div className="rounded-2xl bg-[#151E2C] border border-white/[0.06] p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#C8FF47]/15 border border-[#C8FF47]/35 font-mono text-[10px] font-bold uppercase tracking-wider text-[#C8FF47]">
                <Trophy className="h-3 w-3" />
                NV {boss.lockedLevel} Superado
              </span>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#0E1520] text-[#94A3B8]">
                {boss.difficultyBadge}
              </span>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#0E1520] text-[#CBD5E1]">
                {boss.drawnSportNames.join(' + ')}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-[#94A3B8] shrink-0">
              <Calendar className="h-3 w-3" />
              {formatShortDate(boss.defeatedAt)}
            </span>
          </div>

          {boss.lore && (
            <p className="font-sans text-xs text-[#CBD5E1] italic leading-relaxed">
              “{boss.lore}”
            </p>
          )}

          {boss.unlockedBankedXp > 0 && (
            <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-[#0E1520] border border-[#C8FF47]/25 font-mono tabular-nums text-[11px] font-semibold text-[#C8FF47]">
              <Vault className="h-3.5 w-3.5 shrink-0" />
              <span>+{boss.unlockedBankedXp.toLocaleString('pt-BR')} XP liberados do cofre</span>
            </div>
          )}
        </div>

        {/* Feitos / Condições cumpridas */}
        {hasConditions && (
          <section className="flex flex-col gap-2">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold px-0.5">
              Metas cumpridas no confronto
            </h3>
            <div className="flex flex-col gap-2">
              {boss.completedConditions!.map((cond, idx) => (
                <div
                  key={`${boss.id}-detail-cond-${idx}`}
                  className="rounded-xl bg-[#151E2C] border border-[#34D399]/25 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-4 w-4 text-[#34D399] shrink-0" />
                    <span className="font-sans text-xs text-[#E2E8F0] leading-snug">
                      {cond.label}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#34D399] shrink-0">
                    {formatConditionMetric(cond.currentValue)} /{' '}
                    {formatConditionMetric(cond.targetValue)} {cond.unit}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Crônica da Vitória (IA) */}
        {hasNarrative ? (
          <section
            className="rounded-2xl bg-[#151E2C]/90 border border-[#9B7BFF]/30 p-4 flex flex-col gap-2"
            data-testid={`defeated-boss-sheet-narrative-${boss.id}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#9B7BFF]">
                <ScrollText className="h-3.5 w-3.5" />
                Crônica da Vitória
              </span>
              <div className="flex items-center gap-1.5">
                {boss.defeatNarrativeModelUsed &&
                  boss.defeatNarrativeModelUsed !== 'deterministic-fallback' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9B7BFF]/15 font-mono text-[9px] font-semibold uppercase text-[#C4B5FD]">
                      <VelocityAiIcon className="h-3 w-3" />
                      IA
                    </span>
                  )}
                <button
                  type="button"
                  onClick={() => setShowShareSheet(true)}
                  aria-label="Compartilhar crônica da vitória"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#C8FF47]/15 hover:bg-[#C8FF47]/25 border border-[#C8FF47]/35 font-mono text-[9px] font-bold uppercase text-[#C8FF47] transition-colors cursor-pointer"
                >
                  <Share2 className="h-2.5 w-2.5" />
                  <span>Compartilhar Crônica</span>
                </button>
                {onGenerateNarrative && (
                  <button
                    type="button"
                    disabled={isGeneratingNarrative}
                    onClick={() => void onGenerateNarrative(boss.id)}
                    aria-label="Reescrever crônica da vitória com IA"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0E1520] hover:bg-[#1C2738] border border-[#9B7BFF]/25 font-mono text-[9px] font-semibold uppercase text-[#C4B5FD] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingNarrative ? (
                      <>
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        <span>Reescrevendo…</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-2.5 w-2.5" />
                        <span>Reescrever</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
            <p className="font-sans text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">
              {boss.defeatNarrative}
            </p>
          </section>
        ) : onGenerateNarrative ? (
          <button
            type="button"
            disabled={isGeneratingNarrative}
            onClick={() => void onGenerateNarrative(boss.id)}
            className="w-full py-3 px-4 rounded-xl bg-[#9B7BFF]/15 hover:bg-[#9B7BFF]/25 border border-[#9B7BFF]/35 font-mono text-xs uppercase font-bold tracking-wider text-[#C4B5FD] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isGeneratingNarrative ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Narrando vitória com IA…</span>
              </>
            ) : (
              <>
                <VelocityAiIcon className="h-4 w-4" />
                <span>Gerar crônica da vitória com IA</span>
              </>
            )}
          </button>
        ) : null}

        {!hasNarrative && (
          <button
            type="button"
            onClick={() => setShowShareSheet(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] hover:border-[#C8FF47]/40 font-mono text-xs uppercase font-bold tracking-wider text-[#E2E8F0] hover:text-[#C8FF47] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Compartilhar Crônica</span>
          </button>
        )}
      </div>

      {showShareSheet && (
        <ShareCardSheet
          isOpen={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          payload={buildBossChronicleShareCardData(
            boss,
            buildAthleteSignature({
              name: athleteName,
              rankLevel: boss.targetLevel,
              rankTitle: boss.targetTierTitle,
              rankAccentColor: '#C8FF47',
            })
          )}
        />
      )}
    </AppBottomSheet>
  );
};
