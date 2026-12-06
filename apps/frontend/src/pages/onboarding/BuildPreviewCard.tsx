import React from 'react';
import { Activity, GitBranch, Sparkles } from 'lucide-react';
import type { SportKey } from '@pacelog/shared';
import { Card } from '../../components/ui/Card';
import { createAthleteBuildPreview, SPORT_DISPLAY_NAMES } from './onboardingBuild';

interface BuildPreviewCardProps {
  selectedSports: readonly SportKey[];
  showTreePreview?: boolean;
}

export const BuildPreviewCard: React.FC<BuildPreviewCardProps> = ({
  selectedSports,
  showTreePreview = false,
}) => {
  const build = createAthleteBuildPreview(selectedSports);

  return (
    <Card className="p-4 bg-[#0D1C2D] border-[#C8FF47]/25 shadow-[0_0_18px_rgba(200,255,71,0.06)]">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-[#C8FF47]/10 p-2 text-[#C8FF47]">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#94A3B8]">
            {showTreePreview ? 'Prévia da sua Build' : 'Build sendo formada'}
          </p>
          <h3 className="mt-1 font-sans text-base font-bold text-[#F1F5F9]">
            {build.className}
          </h3>
          <p className="mt-1 font-mono text-[10px] text-[#C8FF47]">
            {build.sportKeys.length} {build.sportKeys.length === 1 ? 'ramo' : 'ramos'}
            {' + '}
            {build.synergyCount} sinergias desbloqueáveis
          </p>
        </div>
      </div>

      {build.sportKeys.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {build.sportKeys.map((sportKey) => (
            <span
              key={sportKey}
              className="rounded-full border border-white/[0.08] bg-[#070B11]/60 px-2.5 py-1 font-mono text-[9px] text-[#CBD5E1]"
            >
              {SPORT_DISPLAY_NAMES[sportKey]}
            </span>
          ))}
        </div>
      )}

      {showTreePreview && (
        <div className="mt-4 grid gap-2 border-t border-white/[0.06] pt-3">
          <div className="flex items-center gap-2 text-[10px] text-[#CBD5E1]">
            <Activity className="h-3.5 w-3.5 text-[#C8FF47]" />
            <span><strong className="text-[#F1F5F9]">Tronco central:</strong> constância, recuperação e carga.</span>
          </div>
          <div className="flex items-start gap-2 text-[10px] text-[#CBD5E1]">
            <GitBranch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9B7BFF]" />
            <span>A evolução dos nós será ativada em uma próxima etapa. Seu ranking começa em Humano Comum.</span>
          </div>
        </div>
      )}
    </Card>
  );
};
