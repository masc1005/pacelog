import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  GitBranch,
  Lock,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { TalentNodeProgressDTO, TalentSportBranchDTO, TalentTreeDTO } from '@pacelog/shared';
import { SPORT_TALENT_META, TALENT_MAX_LEVEL } from '@pacelog/shared';
import { useTalentTree } from '../hooks/useTalentTree';
import { TalentNodeSheet } from './TalentNodeSheet';

interface TalentTreeViewProps {
  /** Permite injetar uma árvore já carregada (ex: Passo 5 do Onboarding) sem disparar novo fetch */
  externalTree?: TalentTreeDTO | null;
  compactHeader?: boolean;
}

const ACTIVE_LIME = '#C8FF47';

function getTonalNodeStyle(level: number) {
  if (level >= 4) {
    return {
      isUnlocked: true,
      cardClass: 'bg-[#151E2C] border-[#C8FF47]/45 shadow-[0_0_16px_rgba(200,255,71,0.08)]',
      iconClass: 'bg-[#C8FF47]/15 text-[#C8FF47]',
      badgeClass: 'text-[#C8FF47] bg-[#070B11]',
      barColor: ACTIVE_LIME,
    };
  }
  if (level >= 1) {
    return {
      isUnlocked: true,
      cardClass: 'bg-[#151E2C] border-[#C8FF47]/25',
      iconClass: 'bg-[#C8FF47]/10 text-[#C8FF47]',
      badgeClass: 'text-[#C8FF47] bg-[#070B11]',
      barColor: ACTIVE_LIME,
    };
  }
  return {
    isUnlocked: false,
    cardClass: 'bg-[#151E2C] border-white/[0.06]',
    iconClass: 'bg-[#0E1520] text-[#64748B]',
    badgeClass: 'text-[#64748B] bg-[#070B11]',
    barColor: '#64748B',
  };
}

const CoreNodePill: React.FC<{
  node: TalentNodeProgressDTO;
  isLast: boolean;
  onSelect: (n: TalentNodeProgressDTO) => void;
}> = ({ node, isLast, onSelect }) => {
  const vis = getTonalNodeStyle(node.level);
  const Icon = node.slot === 1 ? Flame : node.slot === 2 ? Shield : Zap;

  return (
    <div className="flex flex-col items-center w-full">
      <button
        type="button"
        onClick={() => onSelect(node)}
        className={`w-full max-w-md rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] hover:brightness-110 cursor-pointer flex items-center justify-between gap-3 ${vis.cardClass}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${vis.iconClass}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-sans text-sm font-bold text-[#F1F5F9] leading-snug">
              {node.title}
            </p>
            <p className="font-mono text-[11px] text-[#94A3B8] leading-snug mt-0.5">
              {node.progressLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-full ${vis.badgeClass}`}>
            Nv. {node.level}/{node.maxLevel}
          </span>
          <div className="w-14 h-1 rounded-full bg-[#070B11] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${node.level >= node.maxLevel ? 100 : node.progressPercent}%`,
                backgroundColor: vis.barColor,
              }}
            />
          </div>
        </div>
      </button>

      {!isLast && (
        <svg width="16" height="20" viewBox="0 0 16 20" className="shrink-0" aria-hidden="true">
          <line
            x1="8"
            y1="0"
            x2="8"
            y2="20"
            stroke={vis.isUnlocked ? 'rgba(200,255,71,0.5)' : 'rgba(255,255,255,0.10)'}
            strokeWidth={vis.isUnlocked ? '2' : '1.5'}
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
};

const BranchNodeButton: React.FC<{
  node: TalentNodeProgressDTO;
  isLast: boolean;
  onSelect: (n: TalentNodeProgressDTO) => void;
}> = ({ node, isLast, onSelect }) => {
  const vis = getTonalNodeStyle(node.level);

  return (
    <div className="flex flex-col items-center w-full">
      <button
        type="button"
        onClick={() => onSelect(node)}
        className={`w-full rounded-xl border p-3 text-left transition-all active:scale-[0.98] hover:brightness-110 cursor-pointer flex flex-col gap-1.5 ${vis.cardClass}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Nó {node.slot}
          </span>
          <span className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full ${vis.badgeClass}`}>
            {node.level > 0 ? `Nv.${node.level}/${node.maxLevel}` : 'Nv.0'}
          </span>
        </div>

        <p
          className={`font-sans text-xs font-bold leading-snug ${
            vis.isUnlocked ? 'text-[#F1F5F9]' : 'text-[#CBD5E1]'
          }`}
        >
          {node.title}
        </p>

        <div className="w-full h-1 rounded-full bg-[#070B11] overflow-hidden mt-0.5">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${node.level >= node.maxLevel ? 100 : node.progressPercent}%`,
              backgroundColor: vis.barColor,
            }}
          />
        </div>

        <span className="font-mono text-[10px] text-[#94A3B8] truncate">{node.progressLabel}</span>
      </button>

      {!isLast && (
        <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0" aria-hidden="true">
          <line
            x1="7"
            y1="0"
            x2="7"
            y2="14"
            stroke={vis.isUnlocked ? 'rgba(200,255,71,0.45)' : 'rgba(255,255,255,0.10)'}
            strokeWidth="1.5"
          />
        </svg>
      )}
    </div>
  );
};

const SportBranchCard: React.FC<{
  branch: TalentSportBranchDTO;
  useCarousel: boolean;
  onSelect: (n: TalentNodeProgressDTO) => void;
}> = ({ branch, useCarousel, onSelect }) => (
  <div
    className={`rounded-2xl bg-[#070B11]/60 border border-white/[0.06] p-3 flex flex-col gap-2 min-w-0 ${
      useCarousel ? 'min-w-[215px] snap-start shrink-0' : ''
    }`}
  >
    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.06]">
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={`h-2 w-2 rounded-full shrink-0 ${
            branch.unlockedLevels > 0 ? 'bg-[#C8FF47]' : 'bg-[#64748B]'
          }`}
        />
        <span className="font-sans text-xs font-bold text-[#F1F5F9] truncate">
          {branch.sportName}
        </span>
      </div>
      <span className="font-mono tabular-nums text-[10px] text-[#94A3B8] shrink-0">
        {branch.unlockedLevels}/{branch.maxLevels}
      </span>
    </div>

    <div className="flex flex-col items-center">
      {branch.nodes.map((node, idx) => (
        <BranchNodeButton
          key={node.id}
          node={node}
          isLast={idx === branch.nodes.length - 1}
          onSelect={onSelect}
        />
      ))}
    </div>
  </div>
);

export const TalentTreeView: React.FC<TalentTreeViewProps> = ({
  externalTree,
  compactHeader = false,
}) => {
  const hook = useTalentTree({
    enabled: externalTree === undefined,
    revalidateOnMount: externalTree === undefined,
  });

  const tree = externalTree !== undefined ? externalTree : hook.talentTree;
  const isLoading = externalTree !== undefined ? false : hook.isLoading;
  const error = externalTree !== undefined ? null : hook.error;
  const refresh = hook.refresh;

  const [selectedNode, setSelectedNode] = useState<TalentNodeProgressDTO | null>(null);
  const [showZeroBranches, setShowZeroBranches] = useState(false);

  const {
    primaryBranches,
    zeroBranches,
    breakdown,
    totalProgressPct,
  } = useMemo(() => {
    if (!tree) {
      return {
        primaryBranches: [] as TalentSportBranchDTO[],
        zeroBranches: [] as TalentSportBranchDTO[],
        breakdown: {
          coreLevels: 0,
          coreMaxLevels: 0,
          sportLevels: 0,
          sportMaxLevels: 0,
          synergyLevels: 0,
          synergyMaxLevels: 0,
        },
        totalProgressPct: 0,
      };
    }

    const withProgress = tree.activeBranches
      .filter((b) => b.unlockedLevels > 0 || b.earnedXp > 0)
      .sort((a, b) => b.unlockedLevels - a.unlockedLevels || b.earnedXp - a.earnedXp);

    const withoutProgress = tree.activeBranches.filter(
      (b) => b.unlockedLevels === 0 && b.earnedXp === 0
    );

    // Se nenhum esporte tem progresso ainda (ex.: Onboarding Passo 5), mantém todos visíveis
    const resolvedPrimary = withProgress.length > 0 ? withProgress : tree.activeBranches;
    const resolvedZero = withProgress.length > 0 ? withoutProgress : [];

    const computedBreakdown = tree.pointsBreakdown ?? {
      coreLevels: tree.coreNodes.reduce((acc, n) => acc + n.level, 0),
      coreMaxLevels: tree.coreNodes.length * TALENT_MAX_LEVEL,
      sportLevels: tree.activeBranches.reduce((acc, b) => acc + b.unlockedLevels, 0),
      sportMaxLevels: tree.activeBranches.reduce((acc, b) => acc + b.maxLevels, 0),
      synergyLevels:
        tree.synergyNodes.reduce((acc, n) => acc + n.level, 0) +
        (tree.capstoneNode ? tree.capstoneNode.level : 0),
      synergyMaxLevels:
        tree.synergyNodes.length * TALENT_MAX_LEVEL +
        (tree.capstoneNode ? TALENT_MAX_LEVEL : 0),
    };

    const pct =
      tree.maxActiveTalentLevels > 0
        ? Math.min(100, Math.round((tree.totalTalentLevels / tree.maxActiveTalentLevels) * 100))
        : 0;

    return {
      primaryBranches: resolvedPrimary,
      zeroBranches: resolvedZero,
      breakdown: computedBreakdown,
      totalProgressPct: pct,
    };
  }, [tree]);

  if (!externalTree && isLoading && !tree) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[36vh] gap-3">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#C8FF47]" />
        <span className="font-sans text-xs text-[#94A3B8]">
          Mapeando constelação da sua Build…
        </span>
      </div>
    );
  }

  if (!externalTree && error && !tree) {
    return (
      <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-6 flex flex-col items-center gap-3 text-center">
        <p className="font-sans text-xs text-[#FF6B4A]">{error}</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="px-3.5 py-2 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!tree) return null;

  const { build, coreNodes, activeBranches, synergyNodes, capstoneNode } = tree;
  const useCarousel = primaryBranches.length >= 4;

  return (
    <div className="flex flex-col gap-4 font-sans">
      {/* 1. Hero Card Full-Width da Classe & Pontos de Talento */}
      <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 relative overflow-hidden">
        <div className="relative flex flex-col gap-3.5">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#151E2C] border border-white/[0.06] font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8FF47]">
              <GitBranch className="h-3 w-3" />
              Classe de Atleta
            </div>
            <h2 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] tracking-tight">
              {build.name}
            </h2>
            {!compactHeader && (
              <p className="text-xs text-[#94A3B8] leading-relaxed">{build.tagline}</p>
            )}
          </div>

          {/* Card PONTOS DE TALENTO em largura total com soma auditável */}
          <div className="w-full rounded-xl bg-[#151E2C] border border-white/[0.06] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  Pontos de Talento
                </span>
                <span className="font-mono tabular-nums text-lg font-bold text-[#F1F5F9] leading-tight">
                  {tree.totalTalentLevels}
                  <span className="text-xs text-[#64748B] font-normal">
                    {' '}/ {tree.maxActiveTalentLevels}
                  </span>
                </span>
              </div>

              <div className="text-right">
                <span className="font-mono tabular-nums text-xs font-bold text-[#C8FF47] block">
                  +{tree.totalTalentXp.toLocaleString('pt-BR')} XP
                </span>
                <span className="font-mono text-[10px] text-[#94A3B8] block">
                  somado ao Rank Principal
                </span>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full bg-[#070B11] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#C8FF47] transition-all duration-500"
                style={{ width: `${totalProgressPct}%` }}
              />
            </div>

            {/* Breakdown explícito que fecha 100% a conta (Base + Esportes + Sinergias) */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] font-mono tabular-nums text-[10px]">
              <div className="flex flex-col">
                <span className="text-[#64748B] uppercase">Base Atlética</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {breakdown.coreLevels}
                  <span className="text-[#64748B]">/{breakdown.coreMaxLevels}</span>
                </span>
              </div>
              <div className="flex flex-col text-center">
                <span className="text-[#64748B] uppercase">Esportes</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {breakdown.sportLevels}
                  <span className="text-[#64748B]">/{breakdown.sportMaxLevels}</span>
                </span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[#64748B] uppercase">Sinergias</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {breakdown.synergyLevels}
                  <span className="text-[#64748B]">/{breakdown.synergyMaxLevels}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Chips apenas dos esportes com atividade (ou todos se nenhum tiver atividade ainda) */}
          {primaryBranches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {primaryBranches.map((branch) => (
                <span
                  key={branch.sportKey}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151E2C] border border-white/[0.06] text-xs font-medium text-[#CBD5E1]"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      branch.unlockedLevels > 0 ? 'bg-[#C8FF47]' : 'bg-[#64748B]'
                    }`}
                  />
                  {branch.sportName}
                  <span className="font-mono tabular-nums text-[10px] text-[#94A3B8]">
                    {branch.unlockedLevels}/{branch.maxLevels}
                  </span>
                </span>
              ))}
              {zeroBranches.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#070B11]/60 border border-white/[0.05] font-mono text-[10px] text-[#64748B]">
                  +{zeroBranches.length} sem registros ainda
                </span>
              )}
            </div>
          )}

          {tree.archivedBranchesCount > 0 && (
            <p className="font-mono text-[11px] text-[#94A3B8]">
              {tree.archivedBranchesCount}{' '}
              {tree.archivedBranchesCount === 1 ? 'ramo arquivado' : 'ramos arquivados'} preservando +
              {tree.archivedTalentXp} XP no seu Rank Principal.
            </p>
          )}
        </div>
      </section>

      {/* 2. Camada A — Tronco Central (Core) */}
      <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 flex flex-col items-center">
        <div className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 mb-3.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#CBD5E1]">
            Tronco Central · Base Atlética
          </span>
          <span className="font-mono text-[10px] text-[#64748B]">
            Toque em um nó para inspecionar
          </span>
        </div>

        <div className="w-full flex flex-col items-center">
          {coreNodes.map((node, idx) => (
            <CoreNodePill
              key={node.id}
              node={node}
              isLast={idx === coreNodes.length - 1}
              onSelect={setSelectedNode}
            />
          ))}
        </div>

        {/* Conector SVG bifurcando do Tronco para os Ramos Ativos */}
        {activeBranches.length > 0 && (
          <svg
            viewBox="0 0 300 28"
            className="w-full max-w-md h-7 mt-1 shrink-0"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M150 0 L150 12 M45 12 L255 12 M45 12 L45 28 M150 12 L150 28 M255 12 L255 28"
              fill="none"
              stroke="rgba(200,255,71,0.28)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* 3. Camada B — Ramos Ativos ordenados por atividade real */}
        {activeBranches.length === 0 ? (
          <div className="w-full mt-3 rounded-2xl bg-[#151E2C] p-5 text-center space-y-2.5">
            <p className="text-xs text-[#CBD5E1]">
              Ative pelo menos uma modalidade para acender os ramos da sua Árvore de Talentos.
            </p>
            <Link
              to="/settings?tab=sports"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8FF47] text-[#070B11] text-xs font-bold"
            >
              <Settings className="h-3.5 w-3.5" />
              Escolher modalidades
            </Link>
          </div>
        ) : (
          <div className="w-full flex flex-col gap-3">
            <div
              className={
                useCarousel
                  ? 'w-full flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory'
                  : `w-full grid gap-2.5 ${
                      primaryBranches.length === 1
                        ? 'grid-cols-1 max-w-md mx-auto'
                        : primaryBranches.length === 2
                          ? 'grid-cols-1 sm:grid-cols-2'
                          : 'grid-cols-1 sm:grid-cols-3'
                    }`
              }
            >
              {primaryBranches.map((branch) => (
                <SportBranchCard
                  key={branch.sportKey}
                  branch={branch}
                  useCarousel={useCarousel}
                  onSelect={setSelectedNode}
                />
              ))}
            </div>

            {/* Esportes ativos ainda sem sessões agrupados discretamente */}
            {zeroBranches.length > 0 && (
              <div className="w-full pt-1 border-t border-white/[0.06]">
                <button
                  type="button"
                  aria-expanded={showZeroBranches}
                  onClick={() => setShowZeroBranches((prev) => !prev)}
                  className="w-full py-2 px-3 rounded-xl bg-[#151E2C]/60 hover:bg-[#151E2C] border border-white/[0.05] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] font-semibold block">
                      Sem registros ainda ({zeroBranches.length})
                    </span>
                    <span className="font-sans text-[11px] text-[#64748B] truncate block">
                      {zeroBranches.map((b) => b.sportName).join(' · ')}
                    </span>
                  </div>
                  {showZeroBranches ? (
                    <ChevronUp className="h-4 w-4 text-[#94A3B8] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#94A3B8] shrink-0" />
                  )}
                </button>

                {showZeroBranches && (
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {zeroBranches.map((branch) => (
                      <SportBranchCard
                        key={branch.sportKey}
                        branch={branch}
                        useCarousel={false}
                        onSelect={setSelectedNode}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Camada C — Pontes de Sinergia & Nó Supremo da Build */}
      {(synergyNodes.length > 0 || capstoneNode) && (
        <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C8FF47]" />
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#CBD5E1]">
                Pontes de Sinergia da Build
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[#64748B]">XP reforçado (+75 a +500)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {synergyNodes.map((syn) => {
              const unlocked = syn.level > 0;
              const sportsLabel = (syn.connectedSports ?? [])
                .map((k) => SPORT_TALENT_META[k]?.name ?? k)
                .join(' ⇢ ');
              return (
                <button
                  key={syn.id}
                  type="button"
                  onClick={() => setSelectedNode(syn)}
                  className={`rounded-2xl p-3.5 text-left transition-all cursor-pointer active:scale-[0.99] border border-dashed ${
                    unlocked
                      ? 'bg-[#151E2C] border-[#C8FF47]/40'
                      : 'bg-[#151E2C]/70 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] truncate">
                      {sportsLabel}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#070B11] shrink-0 ${
                        unlocked ? 'text-[#C8FF47]' : 'text-[#64748B]'
                      }`}
                    >
                      Nv. {syn.level}/{syn.maxLevel}
                    </span>
                  </div>
                  <p className="font-sans text-sm font-bold text-[#F1F5F9] mt-1">{syn.title}</p>
                  <p className="font-mono text-[11px] text-[#94A3B8] mt-1">{syn.progressLabel}</p>
                </button>
              );
            })}
          </div>

          {capstoneNode && (
            <button
              type="button"
              onClick={() => setSelectedNode(capstoneNode)}
              className={`w-full rounded-2xl p-4 text-left transition-all cursor-pointer active:scale-[0.99] border ${
                capstoneNode.level > 0
                  ? 'bg-[#C8FF47]/[0.08] border-[#C8FF47]/45'
                  : 'bg-[#151E2C] border-dashed border-white/15 hover:border-[#C8FF47]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#C8FF47]/15 text-[#C8FF47] flex items-center justify-center shrink-0">
                    {capstoneNode.level > 0 ? (
                      <Crown className="h-5 w-5" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8FF47] block">
                      Nó Supremo · 3+ Ramos em Equilíbrio
                    </span>
                    <p className="font-sans text-sm font-bold text-[#F1F5F9]">
                      {capstoneNode.title}
                    </p>
                    <p className="font-mono text-[11px] text-[#CBD5E1]">
                      {capstoneNode.progressLabel}
                    </p>
                  </div>
                </div>

                <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded-full bg-[#070B11] text-[#C8FF47] shrink-0">
                  Nv. {capstoneNode.level}/{capstoneNode.maxLevel}
                </span>
              </div>
            </button>
          )}
        </section>
      )}

      <TalentNodeSheet node={selectedNode} onClose={() => setSelectedNode(null)} />
    </div>
  );
};
