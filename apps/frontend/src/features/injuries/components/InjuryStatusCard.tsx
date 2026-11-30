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
        <div className="rounded-xl border border-[#1F2937] bg-[#0D1C2D] px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-4 w-4 text-[#D4F684] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#D4F684] font-bold">
                Monitor de Lesões
              </span>
              <span className="text-xs text-[#C5C8B4] truncate">
                Nenhuma dor ou restrição articular ativa no momento.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="font-mono text-[10px] uppercase tracking-wider text-[#8F9380] hover:text-[#D4E4FA] shrink-0 cursor-pointer"
          >
            Histórico
          </button>
        </div>
        <InjuryTrackerModal open={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div
        className={`rounded-xl border border-[#FF6B35]/30 bg-[#FF6B35]/5 ${
          compact ? 'p-2.5' : 'p-3.5'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="h-4 w-4 text-[#FF6B35] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-left cursor-pointer"
              >
                <span className="font-mono text-[10px] uppercase tracking-widest font-bold text-[#FF6B35]">
                  {active.length} ocorrência{active.length > 1 ? 's' : ''} ativa
                  {active.length > 1 ? 's' : ''}
                </span>
                {!compact && (
                  <div className="mt-1 text-xs text-[#D4E4FA] capitalize">
                    {active
                      .slice(0, 3)
                      .map((item) => `${item.region.replaceAll('_', ' ')} (${item.severity}/10)`)
                      .join(' • ')}
                  </div>
                )}
              </button>

              <div className="mt-2 flex flex-wrap gap-2">
                {active.slice(0, compact ? 1 : 3).map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1 bg-[#051424]/80 border border-[#1F2937] rounded px-2 py-1"
                  >
                    <span className="font-mono text-[10px] text-[#C5C8B4] capitalize mr-1">
                      {item.region.replaceAll('_', ' ')} {item.severity}/10
                    </span>
                    <button
                      type="button"
                      aria-label="Reduzir dor"
                      onClick={() =>
                        void update(item.id, { severity: Math.max(1, item.severity - 1) })
                      }
                      className="p-1 border border-[#1F2937] hover:border-[#8F9380] rounded text-[#C5C8B4]"
                    >
                      <Minus className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Aumentar dor"
                      onClick={() =>
                        void update(item.id, { severity: Math.min(10, item.severity + 1) })
                      }
                      className="p-1 border border-[#1F2937] hover:border-[#8F9380] rounded text-[#C5C8B4]"
                    >
                      <Plus className="h-2.5 w-2.5" />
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
                      className="ml-0.5 p-1 border border-[#D4F684]/30 hover:bg-[#D4F684]/10 text-[#D4F684] rounded"
                    >
                      <Check className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="font-mono text-[10px] uppercase tracking-wider text-[#FF6B35] hover:underline shrink-0 cursor-pointer"
          >
            Gerenciar
          </button>
        </div>
      </div>
      <InjuryTrackerModal open={open} onClose={() => setOpen(false)} />
    </>
  );
};
