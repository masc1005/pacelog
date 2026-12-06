import React from 'react';
import { CheckCircle2, Lock, Sparkles } from 'lucide-react';
import {
  DOMAIN_ERAS,
  DOMAIN_LADDERS,
  type DomainProgressDTO,
} from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';

interface DomainDetailSheetProps {
  domain: DomainProgressDTO | null;
  onClose: () => void;
}

export const DomainDetailSheet: React.FC<DomainDetailSheetProps> = ({ domain, onClose }) => {
  if (!domain) return null;

  const ladder = DOMAIN_LADDERS[domain.domain];

  return (
    <AppBottomSheet
      isOpen={Boolean(domain)}
      onClose={onClose}
      title={`${domain.name} · Nv. ${domain.level}`}
      subtitle={`${domain.tierTitle} · ${domain.xp.toLocaleString('pt-BR')} XP`}
      maxWidthClassName="sm:max-w-2xl"
    >
      <div className="flex flex-col gap-5">
        <section className="rounded-2xl bg-[#151E2C] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
                Próximo patamar
              </p>
              <p className="font-sans text-sm font-bold text-[#F1F5F9] mt-1">
                {domain.nextTierTitle ?? 'Maestria completa'}
              </p>
            </div>
            <span className="font-mono text-xs font-bold" style={{ color: domain.accentColor }}>
              {domain.progressPercent}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#070B11] overflow-hidden mt-3">
            <div
              className="h-full rounded-full"
              style={{ width: `${domain.progressPercent}%`, backgroundColor: domain.accentColor }}
            />
          </div>
          <p className="font-mono text-[10px] text-[#94A3B8] mt-2">
            {domain.xpRemainingToNextLevel > 0
              ? `Faltam ${domain.xpRemainingToNextLevel.toLocaleString('pt-BR')} XP`
              : 'Domínio no ápice'}
          </p>
        </section>

        {domain.sportBreakdown.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Contribuição por modalidade ativa
            </h3>
            <div className="rounded-2xl bg-[#151E2C] divide-y divide-white/[0.05]">
              {domain.sportBreakdown.map((sport) => (
                <div
                  key={sport.sportKey}
                  className="flex items-center justify-between gap-3 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-sans text-xs font-semibold text-[#F1F5F9] truncate">
                      {sport.sportName}
                    </p>
                    <p className="font-mono text-[10px] text-[#64748B]">
                      {sport.sessionsCount} sessões · {sport.xp.toLocaleString('pt-BR')} XP
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#CBD5E1] shrink-0">
                    {sport.sharePercent}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
            Escada de domínio · 25 patamares
          </h3>
          {DOMAIN_ERAS.map((era) => (
            <details
              key={era.era}
              open={domain.era === era.era}
              className="rounded-2xl bg-[#151E2C] overflow-hidden"
            >
              <summary className="cursor-pointer list-none flex items-center justify-between gap-2 px-4 py-3">
                <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                  Era {era.era} · {era.name}
                </span>
                <span className="font-mono text-[10px] text-[#94A3B8]">
                  Nv. {era.minLevel}–{era.maxLevel}
                </span>
              </summary>
              <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
                {ladder
                  .filter((tier) => tier.era === era.era)
                  .map((tier) => {
                    const unlocked = domain.level >= tier.level;
                    const current = domain.level === tier.level;
                    return (
                      <div
                        key={tier.level}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                          current ? 'bg-[#0E1520]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {unlocked ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0"
                              style={{ color: tier.accentColor }}
                            />
                          ) : current ? (
                            <Sparkles className="h-4 w-4 shrink-0 text-[#C8FF47]" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                          )}
                          <span className="font-mono text-[10px] text-[#94A3B8] shrink-0">
                            Nv. {tier.level}
                          </span>
                          <span
                            className={`font-sans text-xs truncate ${
                              unlocked ? 'text-[#F1F5F9]' : 'text-[#64748B]'
                            }`}
                          >
                            {tier.title}
                          </span>
                        </div>
                        {current && (
                          <span className="font-mono text-[9px] uppercase text-[#C8FF47] shrink-0">
                            Atual
                          </span>
                        )}
                      </div>
                    );
                  })}
              </div>
            </details>
          ))}
        </section>
      </div>
    </AppBottomSheet>
  );
};
