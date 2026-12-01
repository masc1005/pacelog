import React, { useState } from 'react';
import { AlertTriangle, Check, Minus, Plus, ShieldCheck } from 'lucide-react';
import { useInjuries } from '../hooks/useInjuries';
import { InjuryTrackerModal } from './InjuryTrackerModal';

interface InjuryStatusCardProps {
  compact?: boolean;
  showEmpty?: boolean;
}

export const InjuryStatusCard: React.FC<InjuryStatusCardProps> = ({
  compact = false,
  showEmpty = false,
}) => {
  const { injuries, update } = useInjuries();
  const [open, setOpen] = useState(false);
  const active = injuries.filter(
    (item) => item.status === 'active' || item.status === 'recovering'
  );

  if (active.length === 0) {
    if (!showEmpty) return null;
    return (
      <>
        <div className="rounded-2xl border border-white/[0.06] bg-[#0E1520] px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#34D399]/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-[#34D399]" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                Monitor de Dores & Lesões
              </span>
              <span className="font-sans text-xs text-[#94A3B8] truncate">
                Nenhuma dor ou restrição articular ativa no momento
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] font-sans text-xs font-semibold text-[#F1F5F9] shrink-0 cursor-pointer transition-colors"
          >
            Reportar
          </button>
        </div>
        <InjuryTrackerModal open={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div
        className={`rounded-2xl border border-[#FF6B4A]/25 bg-[#0E1520] ${
          compact ? 'p-3' : 'p-4 sm:p-5'
        } flex flex-col gap-3`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#FF6B4A]/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4 text-[#FF6B4A]" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                Dores & Restrições Ativas
              </span>
              <span className="font-mono text-[11px] text-[#FF6B4A]">
                {active.length} ocorrência{active.length > 1 ? 's' : ''} em acompanhamento
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-[#FF6B4A]/15 hover:bg-[#FF6B4A]/25 font-sans text-xs font-semibold text-[#FF6B4A] shrink-0 cursor-pointer transition-colors"
          >
            + Reportar / Gerenciar
          </button>
        </div>

        <div className="flex flex-col divide-y divide-white/[0.05] rounded-xl bg-[#151E2C] overflow-hidden">
          {active.slice(0, compact ? 1 : 5).map((item) => (
            <div
              key={item.id}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-sans text-xs font-medium text-[#F1F5F9] capitalize truncate">
                  {item.region.replaceAll('_', ' ')}
                </span>
                <span className="font-mono text-[11px] text-[#FF6B4A] shrink-0">
                  {item.severity}/10
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Reduzir dor"
                  onClick={() =>
                    void update(item.id, { severity: Math.max(1, item.severity - 1) })
                  }
                  className="p-1.5 bg-[#0E1520] hover:bg-[#1C2738] rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Aumentar dor"
                  onClick={() =>
                    void update(item.id, { severity: Math.min(10, item.severity + 1) })
                  }
                  className="p-1.5 bg-[#0E1520] hover:bg-[#1C2738] rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Marcar resolvida"
                  onClick={() =>
                    void update(item.id, {
                      status: 'resolved',
                      resolvedAt: new Date().toISOString(),
                    })
                  }
                  className="ml-1 px-2 py-1 bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] font-sans text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  <span>Resolver</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <InjuryTrackerModal open={open} onClose={() => setOpen(false)} />
    </>
  );
};
