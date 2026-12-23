import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScrollText,
  Swords,
  Trophy,
  Vault,
} from 'lucide-react';
import { VelocityAiIcon } from '../../../components/brand/BrandIcons';
import type { DefeatedBossSummaryDTO } from '@pacelog/shared';

interface BossBestiarySectionProps {
  defeatedBosses: readonly DefeatedBossSummaryDTO[];
  onGenerateNarrative?: (bossId: string) => Promise<void> | void;
  generatingBossId?: string | null;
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

export const BossBestiarySection: React.FC<BossBestiarySectionProps> = ({
  defeatedBosses,
  onGenerateNarrative,
  generatingBossId = null,
}) => {
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [selectedLevel, setSelectedLevel] = useState<number | 'all'>('all');

  const levels = useMemo(() => {
    const unique = Array.from(new Set(defeatedBosses.map((b) => b.lockedLevel)));
    return unique.sort((a, b) => a - b);
  }, [defeatedBosses]);

  const displayedBosses = useMemo(() => {
    const filtered =
      selectedLevel === 'all'
        ? [...defeatedBosses]
        : defeatedBosses.filter((b) => b.lockedLevel === selectedLevel);
    return filtered.sort((a, b) => {
      if (a.lockedLevel !== b.lockedLevel) {
        return sortOrder === 'desc'
          ? b.lockedLevel - a.lockedLevel
          : a.lockedLevel - b.lockedLevel;
      }
      return new Date(b.defeatedAt).getTime() - new Date(a.defeatedAt).getTime();
    });
  }, [defeatedBosses, selectedLevel, sortOrder]);

  return (
    <section aria-label="Bestiário de Guardiões Derrotados por Nível">
      <div className="mb-3 px-1 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Bestiário (Guardiões Derrotados)
          </h2>
          {defeatedBosses.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#C8FF47]/15 border border-[#C8FF47]/30 font-mono tabular-nums text-[10px] font-bold text-[#C8FF47]">
              {defeatedBosses.length}
            </span>
          )}
        </div>

        {defeatedBosses.length > 1 && (
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] hover:text-[#F1F5F9] px-2 py-1 rounded-lg bg-[#151E2C] border border-white/[0.06] cursor-pointer transition-colors"
          >
            {sortOrder === 'desc' ? 'Maior Nv. ↓' : 'Nv. 1 → ∞ ↑'}
          </button>
        )}
      </div>

      {/* Filtro rápido por nível derrotado */}
      {levels.length > 1 && (
        <div
          className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
          role="group"
          aria-label="Filtrar Guardiões derrotados por nível"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          <button
            type="button"
            onClick={() => setSelectedLevel('all')}
            aria-pressed={selectedLevel === 'all'}
            className={`shrink-0 px-2.5 py-1 rounded-full font-mono text-[10px] uppercase font-bold tracking-wider border transition-colors cursor-pointer ${
              selectedLevel === 'all'
                ? 'bg-[#C8FF47]/15 border-[#C8FF47]/40 text-[#C8FF47]'
                : 'bg-[#0E1520] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Todos ({defeatedBosses.length})
          </button>
          {levels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              aria-pressed={selectedLevel === lvl}
              className={`shrink-0 px-2.5 py-1 rounded-full font-mono tabular-nums text-[10px] uppercase font-bold tracking-wider border transition-colors cursor-pointer ${
                selectedLevel === lvl
                  ? 'bg-[#C8FF47]/15 border-[#C8FF47]/40 text-[#C8FF47]'
                  : 'bg-[#0E1520] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              Nv. {lvl}
            </button>
          ))}
        </div>
      )}

      {defeatedBosses.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#151E2C] flex items-center justify-center text-[#64748B] shrink-0">
            <Swords className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-sans text-xs font-semibold text-[#F1F5F9]">
              Nenhum Guardião derrotado ainda
            </p>
            <p className="font-sans text-xs text-[#94A3B8] mt-0.5">
              Ao concluir o desafio do Guardião do seu patamar atual, ele será registrado aqui por
              nível junto com a crônica da sua vitória.
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="defeated-bosses-list">
          {displayedBosses.map((boss) => {
            const isGeneratingThis = generatingBossId === boss.id;
            const hasNarrative = Boolean(boss.defeatNarrative && boss.defeatNarrative.trim());
            const hasConditions = Boolean(
              boss.completedConditions && boss.completedConditions.length > 0
            );

            return (
              <li
                key={boss.id}
                data-testid={`defeated-boss-nv-${boss.lockedLevel}`}
                className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4 flex flex-col gap-3"
              >
                {/* Cabeçalho: Nível, Nome do Boss, Data e XP */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-[#C8FF47]/10 border border-[#C8FF47]/25 flex flex-col items-center justify-center text-[#C8FF47] shrink-0">
                      <Trophy className="h-3.5 w-3.5" />
                      <span className="font-mono tabular-nums text-[9px] font-bold leading-none mt-0.5">
                        NV {boss.lockedLevel}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono tabular-nums text-[10px] font-bold uppercase tracking-wider text-[#C8FF47]">
                          NV {boss.lockedLevel} → NV {boss.targetLevel}
                        </span>
                        <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-[#151E2C] text-[#94A3B8]">
                          {boss.difficultyBadge}
                        </span>
                        <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-[#151E2C] text-[#CBD5E1]">
                          {boss.drawnSportNames.join(' + ')}
                        </span>
                      </div>

                      <p className="font-sans text-sm font-bold text-[#F1F5F9] mt-1">
                        {boss.bossName}
                      </p>
                      <p className="font-sans text-xs text-[#94A3B8]">
                        Enfrentado em Nv. {boss.sourceTierLevel} ({boss.sourceTierTitle}) ·
                        Desbloqueou: <span className="text-[#CBD5E1]">{boss.targetTierTitle}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                    <span className="font-mono tabular-nums text-[11px] text-[#94A3B8]">
                      {formatShortDate(boss.defeatedAt)}
                    </span>
                    {boss.unlockedBankedXp > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-[#C8FF47]">
                        <Vault className="h-3 w-3" />+{boss.unlockedBankedXp.toLocaleString('pt-BR')} XP
                      </span>
                    )}
                  </div>
                </div>

                {/* Condições / Feitos cumpridos para derrotar o Boss */}
                {hasConditions && (
                  <div className="flex flex-wrap gap-1.5">
                    {boss.completedConditions!.map((cond, idx) => (
                      <span
                        key={`${boss.id}-cond-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#151E2C] border border-[#34D399]/25 font-mono text-[10px] text-[#CBD5E1]"
                      >
                        <CheckCircle2 className="h-3 w-3 text-[#34D399] shrink-0" />
                        <span>{cond.label}:</span>
                        <strong className="tabular-nums text-[#34D399]">
                          {formatConditionMetric(cond.currentValue)} /{' '}
                          {formatConditionMetric(cond.targetValue)} {cond.unit}
                        </strong>
                      </span>
                    ))}
                  </div>
                )}

                {/* Crônica da Vitória gerada pela IA */}
                {hasNarrative ? (
                  <div
                    className="rounded-xl bg-[#151E2C]/85 border border-[#9B7BFF]/25 p-3 flex flex-col gap-1.5"
                    data-testid={`defeated-boss-narrative-${boss.id}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#9B7BFF]">
                        <ScrollText className="h-3 w-3" />
                        Crônica da Vitória
                      </span>
                      <div className="flex items-center gap-1.5">
                        {boss.defeatNarrativeModelUsed &&
                          boss.defeatNarrativeModelUsed !== 'deterministic-fallback' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#9B7BFF]/15 font-mono text-[9px] font-semibold uppercase text-[#C4B5FD]">
                              <VelocityAiIcon className="h-3 w-3" />
                              IA
                            </span>
                          )}
                        {onGenerateNarrative && (
                          <button
                            type="button"
                            disabled={isGeneratingThis || Boolean(generatingBossId)}
                            onClick={() => void onGenerateNarrative(boss.id)}
                            aria-label="Reescrever crônica da vitória com IA"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0E1520] hover:bg-[#1C2738] border border-[#9B7BFF]/25 font-mono text-[9px] font-semibold uppercase text-[#C4B5FD] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isGeneratingThis ? (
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
                    <p className="font-sans text-xs text-[#E2E8F0] leading-relaxed">
                      {boss.defeatNarrative}
                    </p>
                  </div>
                ) : onGenerateNarrative ? (
                  <div className="flex justify-start">
                    <button
                      type="button"
                      disabled={isGeneratingThis || Boolean(generatingBossId)}
                      onClick={() => void onGenerateNarrative(boss.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#9B7BFF]/12 hover:bg-[#9B7BFF]/20 border border-[#9B7BFF]/30 font-mono text-[10px] uppercase font-bold tracking-wider text-[#C4B5FD] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingThis ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Narrando vitória…</span>
                        </>
                      ) : (
                        <>
                          <VelocityAiIcon className="h-3.5 w-3.5" />
                          <span>Gerar crônica da vitória com IA</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
