import React from 'react';
import { CheckCircle2, Lock, Sparkles, Zap } from 'lucide-react';
import type { TalentNodeProgressDTO } from '@pacelog/shared';
import { SPORT_TALENT_META } from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';

interface TalentNodeSheetProps {
  node: TalentNodeProgressDTO | null;
  onClose: () => void;
}

const LAYER_LABELS: Record<TalentNodeProgressDTO['layer'], string> = {
  core: 'Tronco Central',
  sport: 'Ramo de Modalidade',
  synergy: 'Ponte de Sinergia',
  capstone: 'Nó Supremo da Build',
};

export const TalentNodeSheet: React.FC<TalentNodeSheetProps> = ({ node, onClose }) => {
  if (!node) {
    return null;
  }

  const isMaxed = node.level >= node.maxLevel;
  const connectedNames = (node.connectedSports ?? [])
    .map((k) => SPORT_TALENT_META[k]?.name ?? k)
    .join(' + ');

  return (
    <AppBottomSheet
      isOpen={Boolean(node)}
      onClose={onClose}
      title={node.title}
      subtitle={`${LAYER_LABELS[node.layer]}${connectedNames ? ` · ${connectedNames}` : ''}`}
    >
      <div className="flex flex-col gap-4 pb-2 font-sans">
        {/* Cabeçalho de Nível & XP Concedido */}
        <div className="rounded-2xl bg-[#151E2C] p-4 flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
              Maestria Atual
            </span>
            <div className="flex items-baseline gap-2">
              <span
                className="font-mono text-2xl font-bold"
                style={{ color: node.level > 0 ? node.accentColor : '#94A3B8' }}
              >
                Nv. {node.level}
                <span className="text-sm text-[#64748B]"> / {node.maxLevel}</span>
              </span>
              {isMaxed && (
                <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#C8FF47]/15 text-[#C8FF47] font-bold">
                  Dominado
                </span>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8] block">
              XP no Rank Geral
            </span>
            <span className="font-mono text-lg font-bold text-[#C8FF47]">
              +{node.earnedXp} pts
            </span>
          </div>
        </div>

        {/* O que este nó mede */}
        <div className="space-y-1.5 px-0.5">
          <p className="text-xs font-semibold text-[#F1F5F9]">{node.subtitle}</p>
          <p className="text-xs text-[#94A3B8] leading-relaxed">{node.description}</p>
        </div>

        {/* Barra de Progresso para o Próximo Nível */}
        <div className="rounded-2xl bg-[#151E2C] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[#CBD5E1]">
              {node.progressLabel}
            </span>
            {node.nextLevelXp !== null && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#C8FF47]">
                <Zap className="h-3 w-3" />+{node.nextLevelXp} pts no Nv. {node.level + 1}
              </span>
            )}
          </div>
          <div className="h-2 w-full rounded-full bg-[#070B11] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(0, Math.min(100, node.progressPercent))}%`,
                backgroundColor: node.level > 0 ? node.accentColor : '#C8FF47',
              }}
            />
          </div>
        </div>

        {/* Escada dos 5 Níveis de Maestria */}
        <div className="space-y-2">
          <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#94A3B8] px-1">
            Marcos de Maestria (Nv. 1 a Nv. 5)
          </h3>
          <ul className="divide-y divide-white/[0.05] rounded-2xl bg-[#151E2C] overflow-hidden">
            {node.levels.map((lvl) => {
              const unlocked = node.level >= lvl.level;
              const isNext = node.level + 1 === lvl.level;
              return (
                <li
                  key={lvl.level}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                    isNext ? 'bg-[#1C2738]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {unlocked ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0"
                        style={{ color: node.accentColor }}
                      />
                    ) : isNext ? (
                      <Sparkles className="h-4 w-4 shrink-0 text-[#C8FF47]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                    )}
                    <div className="min-w-0">
                      <span
                        className={`font-mono font-bold mr-2 ${
                          unlocked
                            ? 'text-[#F1F5F9]'
                            : isNext
                              ? 'text-[#C8FF47]'
                              : 'text-[#64748B]'
                        }`}
                      >
                        Nv. {lvl.level}
                      </span>
                      <span
                        className={`truncate ${
                          unlocked || isNext ? 'text-[#CBD5E1]' : 'text-[#64748B]'
                        }`}
                      >
                        {lvl.requirementLabel}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-bold shrink-0 ${
                      unlocked ? 'text-[#34D399]' : 'text-[#94A3B8]'
                    }`}
                  >
                    +{lvl.xpReward} pts
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </AppBottomSheet>
  );
};
