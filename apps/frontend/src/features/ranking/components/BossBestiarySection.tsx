import React from 'react';
import { Swords, Trophy, Vault } from 'lucide-react';
import type { DefeatedBossSummaryDTO } from '@pacelog/shared';

interface BossBestiarySectionProps {
  defeatedBosses: readonly DefeatedBossSummaryDTO[];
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

export const BossBestiarySection: React.FC<BossBestiarySectionProps> = ({ defeatedBosses }) => {
  return (
    <section>
      <h2 className="mb-3 px-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
        Bestiário (Guardiões Derrotados)
      </h2>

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
              Ao atingir 100% da barra do seu patamar atual, um Guardião de Promoção surgirá em uma
              das suas modalidades ativas.
            </p>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.06] bg-[#0E1520]">
          {defeatedBosses.map((boss) => (
            <li key={boss.id} className="p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#C8FF47]/10 border border-[#C8FF47]/25 flex items-center justify-center text-[#C8FF47] shrink-0 mt-0.5">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C8FF47]">
                      NV {boss.lockedLevel} → NV {boss.targetLevel}
                    </span>
                    <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-[#151E2C] text-[#94A3B8]">
                      {boss.difficultyBadge}
                    </span>
                    <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-[#151E2C] text-[#CBD5E1]">
                      {boss.drawnSportNames.join(' + ')}
                    </span>
                  </div>

                  <p className="font-sans text-sm font-bold text-[#F1F5F9] mt-1 truncate">
                    {boss.bossName}
                  </p>
                  <p className="font-sans text-xs text-[#94A3B8] truncate">
                    Enfrentado em Nv. {boss.sourceTierLevel} ({boss.sourceTierTitle}) · Desbloqueou:{' '}
                    {boss.targetTierTitle}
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
