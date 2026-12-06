import React from 'react';
import { Crown, GitBranch, Sparkles } from 'lucide-react';
import {
  previewTalentTreeStructure,
  SPORT_TALENT_META,
  TALENT_MAX_LEVEL,
  type SportKey,
  type TalentNodeCatalogItem,
  type TalentNodeProgressDTO,
  type TalentTreeDTO,
} from '@pacelog/shared';

interface BuildPreviewCardProps {
  selectedSports: SportKey[];
}

function catalogNodeToInitialProgress(item: TalentNodeCatalogItem): TalentNodeProgressDTO {
  const firstLvl = item.levels[0];
  return {
    id: item.id,
    layer: item.layer,
    sportKey: item.sportKey,
    connectedSports: item.connectedSports,
    slot: item.slot,
    title: item.title,
    subtitle: item.subtitle,
    description: item.description,
    metricUnit: item.metricUnit,
    accentColor: item.accentColor,
    level: 0,
    maxLevel: TALENT_MAX_LEVEL,
    currentValue: 0,
    nextTargetValue: firstLvl?.targetValue ?? null,
    progressPercent: 0,
    progressLabel: firstLvl
      ? `0 / ${firstLvl.targetValue} ${item.metricUnit} para Nv. 1`
      : 'Pronto para iniciar',
    earnedXp: 0,
    nextLevelXp: firstLvl?.xpReward ?? null,
    levels: item.levels,
  };
}

/**
 * Monta uma estrutura inicial Nv. 0 da Árvore de Talentos no cliente para preview imediato
 * ou fallback offline no Passo 5 do Onboarding.
 */
export function buildInitialClientTalentTree(selectedSports: SportKey[]): TalentTreeDTO {
  const preview = previewTalentTreeStructure(selectedSports);
  const coreNodes = preview.coreNodes.map(catalogNodeToInitialProgress);
  const activeBranches = preview.branches.map((branch) => ({
    sportKey: branch.sportKey,
    sportName: branch.sportName,
    accentColor: branch.accentColor,
    domain: branch.domain,
    isActive: true,
    unlockedLevels: 0,
    maxLevels: branch.nodes.length * TALENT_MAX_LEVEL,
    earnedXp: 0,
    nodes: branch.nodes.map(catalogNodeToInitialProgress),
  }));
  const synergyNodes = preview.synergies.map(catalogNodeToInitialProgress);
  const capstoneNode = preview.capstone ? catalogNodeToInitialProgress(preview.capstone) : null;

  const totalNodes =
    coreNodes.length +
    activeBranches.reduce((acc, b) => acc + b.nodes.length, 0) +
    synergyNodes.length +
    (capstoneNode ? 1 : 0);

  return {
    build: preview.build,
    totalTalentLevels: 0,
    maxActiveTalentLevels: totalNodes * TALENT_MAX_LEVEL,
    totalTalentXp: 0,
    archivedTalentXp: 0,
    archivedBranchesCount: 0,
    coreNodes,
    activeBranches,
    synergyNodes,
    capstoneNode,
  };
}

export const BuildPreviewCard: React.FC<BuildPreviewCardProps> = ({ selectedSports }) => {
  if (selectedSports.length === 0) {
    return (
      <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-3.5 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center shrink-0 text-[#64748B]">
          <GitBranch className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
            Árvore de Talentos Aguardando
          </p>
          <p className="font-sans text-xs text-[#CBD5E1] mt-0.5">
            Marque suas modalidades acima para forjar sua Build e ver sinergias ao vivo.
          </p>
        </div>
      </div>
    );
  }

  const { build } = previewTalentTreeStructure(selectedSports);
  const branchesLabel = build.branchesCount === 1 ? '1 Ramo' : `${build.branchesCount} Ramos`;
  const synergiesLabel =
    build.synergyCount === 1
      ? '1 Sinergia Desbloqueável'
      : `${build.synergyCount} Sinergias Desbloqueáveis`;

  return (
    <div
      className="rounded-2xl bg-[#0E1520] border p-3.5 flex flex-col gap-2 transition-all"
      style={{ borderColor: `${build.accentColor}40` }}
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: `${build.accentColor}1A`,
              color: build.accentColor,
            }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="font-mono text-[11px] font-bold uppercase tracking-wider"
                style={{ color: build.accentColor }}
              >
                BUILD: {build.name.toUpperCase()}
              </span>
              {build.hasCapstone && (
                <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#C8FF47]/15 text-[#C8FF47]">
                  <Crown className="h-2.5 w-2.5" />
                  Sinergia Total
                </span>
              )}
            </div>
            <p className="font-mono text-[10px] text-[#CBD5E1] mt-0.5">
              {branchesLabel} + {synergiesLabel}
            </p>
          </div>
        </div>
      </div>

      <p className="font-sans text-xs text-[#94A3B8] leading-snug">{build.tagline}</p>

      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {selectedSports.map((sportKey) => {
          const meta = SPORT_TALENT_META[sportKey];
          return (
            <span
              key={sportKey}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#151E2C] font-sans text-[11px] font-medium text-[#E2E8F0]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: meta.accentColor }}
              />
              {meta.name}
            </span>
          );
        })}
      </div>
    </div>
  );
};
