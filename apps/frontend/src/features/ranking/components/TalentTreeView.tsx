import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
import type { TalentNodeProgressDTO, TalentTreeDTO } from '@pacelog/shared';
import { SPORT_TALENT_META } from '@pacelog/shared';
import { useTalentTree } from '../hooks/useTalentTree';
import { TalentNodeSheet } from './TalentNodeSheet';

interface TalentTreeViewProps {
  /** Permite injetar uma árvore já carregada (ex: Passo 5 do Onboarding) sem disparar novo fetch */
  externalTree?: TalentTreeDTO | null;
  compactHeader?: boolean;
}

function getNodeVisualState(level: number, accentColor: string) {
  if (level >= 4) {
    return {
      isUnlocked: true,
      isNeon: true,
      ringStyle: {
        borderColor: accentColor,
        boxShadow: `0 0 18px ${accentColor}35`,
        backgroundColor: `${accentColor}16`,
      },
      badgeColor: accentColor,
    };
  }
  if (level >= 1) {
    return {
      isUnlocked: true,
      isNeon: false,
      ringStyle: {
        borderColor: `${accentColor}66`,
        backgroundColor: '#151E2C',
      },
      badgeColor: accentColor,
    };
  }
  return {
    isUnlocked: false,
    isNeon: false,
    ringStyle: {
      borderColor: 'rgba(255,255,255,0.06)',
      backgroundColor: '#151E2C',
    },
    badgeColor: '#64748B',
  };
}

const CoreNodePill: React.FC<{
  node: TalentNodeProgressDTO;
  isLast: boolean;
  onSelect: (n: TalentNodeProgressDTO) => void;
}> = ({ node, isLast, onSelect }) => {
  const vis = getNodeVisualState(node.level, node.accentColor);
  const Icon = node.slot === 1 ? Flame : node.slot === 2 ? Shield : Zap;

  return (
    <div className="flex flex-col items-center w-full">
      <button
        type="button"
        onClick={() => onSelect(node)}
        style={vis.ringStyle}
        className="w-full max-w-md rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: vis.isUnlocked ? `${node.accentColor}20` : '#0E1520',
              color: vis.isUnlocked ? node.accentColor : '#64748B',
            }}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                {node.title}
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#94A3B8] truncate">{node.progressLabel}</p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#070B11]"
            style={{ color: vis.badgeColor }}
          >
            Nv. {node.level}/{node.maxLevel}
          </span>
          <div className="w-14 h-1 rounded-full bg-[#070B11] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${node.level >= node.maxLevel ? 100 : node.progressPercent}%`,
                backgroundColor: vis.isUnlocked ? node.accentColor : '#64748B',
              }}
            />
          </div>
        </div>
      </button>

      {!isLast && (
        <svg width="16" height="22" viewBox="0 0 16 22" className="shrink-0" aria-hidden="true">
          <line
            x1="8"
            y1="0"
            x2="8"
            y2="22"
            stroke={vis.isUnlocked ? '#C8FF47' : 'rgba(255,255,255,0.12)'}
            strokeWidth={vis.isUnlocked ? '2.5' : '1.5'}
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
  const vis = getNodeVisualState(node.level, node.accentColor);

  return (
    <div className="flex flex-col items-center w-full">
      <button
        type="button"
        onClick={() => onSelect(node)}
        style={vis.ringStyle}
        className="w-full rounded-xl border p-3 text-left transition-all active:scale-[0.98] hover:brightness-110 cursor-pointer flex flex-col gap-1.5"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Nó {node.slot}
          </span>
          <span
            className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#070B11]"
            style={{ color: vis.badgeColor }}
          >
            {node.level > 0 ? `Nv.${node.level}/${node.maxLevel}` : 'Nv.0'}
          </span>
        </div>

        <p
          className={`font-sans text-xs font-bold leading-snug line-clamp-2 ${
            vis.isUnlocked ? 'text-[#F1F5F9]' : 'text-[#CBD5E1]'
          }`}
        >
          {node.title}
        </p>

        <div className="w-full h-1 rounded-full bg-[#070B11] overflow-hidden mt-0.5">
          <div
            className="h-full rounded-full"
            style={{
              width: `${node.level >= node.maxLevel ? 100 : node.progressPercent}%`,
              backgroundColor: vis.isUnlocked ? node.accentColor : '#64748B',
            }}
          />
        </div>

        <span className="font-mono text-[10px] text-[#94A3B8] truncate">{node.progressLabel}</span>
      </button>

      {!isLast && (
        <svg width="12" height="16" viewBox="0 0 12 16" className="shrink-0" aria-hidden="true">
          <line
            x1="6"
            y1="0"
            x2="6"
            y2="16"
            stroke={vis.isUnlocked ? node.accentColor : 'rgba(255,255,255,0.1)'}
            strokeWidth={vis.isUnlocked ? '2' : '1.25'}
          />
        </svg>
      )}
    </div>
  );
};

export const TalentTreeView: React.FC<TalentTreeViewProps> = ({
  externalTree,
  compactHeader = false,
}) => {
  const { talentTree: fetchedTree, isLoading, error, refresh } = useTalentTree();
  const [selectedNode, setSelectedNode] = useState<TalentNodeProgressDTO | null>(null);

  const tree = externalTree ?? fetchedTree;

  if (!externalTree && isLoading && !tree) {
    return (
      <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-8 flex flex-col items-center justify-center gap-3 text-center">
        <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#C8FF47]" />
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
  const useCarousel = activeBranches.length >= 4;

  return (
    <div className="flex flex-col gap-4 font-sans">
      {/* 1. Card da Build do Atleta */}
      <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 relative overflow-hidden">
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at top right, ${build.accentColor}1c, transparent 65%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />
        <div className="relative flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#151E2C] font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8FF47]">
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

            <div className="rounded-xl bg-[#151E2C] px-3.5 py-2 text-right shrink-0">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] block">
                Pontos de Talento
              </span>
              <span className="font-mono text-base font-bold text-[#F1F5F9]">
                {tree.totalTalentLevels}
                <span className="text-xs text-[#64748B]"> / {tree.maxActiveTalentLevels}</span>
              </span>
              <span className="font-mono text-[10px] text-[#C8FF47] block">
                +{tree.totalTalentXp.toLocaleString('pt-BR')} XP no Rank
              </span>
            </div>
          </div>

          {activeBranches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeBranches.map((branch) => (
                <span
                  key={branch.sportKey}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151E2C] text-xs font-medium text-[#CBD5E1]"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: branch.accentColor }}
                  />
                  {branch.sportName}
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    {branch.unlockedLevels}/{branch.maxLevels}
                  </span>
                </span>
              ))}
            </div>
          )}

          {tree.archivedBranchesCount > 0 && (
            <p className="font-mono text-[11px] text-[#94A3B8] pt-1">
              {tree.archivedBranchesCount}{' '}
              {tree.archivedBranchesCount === 1 ? 'ramo arquivado' : 'ramos arquivados'} preservando +
              {tree.archivedTalentXp} XP no seu Rank Geral.
            </p>
          )}
        </div>
      </section>

      {/* 2. Camada A — Tronco Central (Core) */}
      <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-3">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#94A3B8]">
            Tronco Central · Base Atlética
          </span>
          <span className="font-mono text-[10px] text-[#64748B]">Toque em um nó para inspecionar</span>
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
            viewBox="0 0 300 32"
            className="w-full max-w-md h-8 mt-1 shrink-0"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M150 0 L150 14 M45 14 L255 14 M45 14 L45 32 M150 14 L150 32 M255 14 L255 32"
              fill="none"
              stroke="rgba(200,255,71,0.35)"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* 3. Camada B — Ramos Ativos Conectados */}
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
          <div
            className={
              useCarousel
                ? 'w-full flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory'
                : `w-full grid gap-2.5 ${
                    activeBranches.length === 1
                      ? 'grid-cols-1 max-w-md'
                      : activeBranches.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-3'
                  }`
            }
          >
            {activeBranches.map((branch) => (
              <div
                key={branch.sportKey}
                className={`rounded-2xl bg-[#070B11]/70 border border-white/[0.05] p-3 flex flex-col gap-2 min-w-0 ${
                  useCarousel ? 'min-w-[210px] snap-start shrink-0' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.05]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: branch.accentColor }}
                    />
                    <span className="font-sans text-xs font-bold text-[#F1F5F9] truncate">
                      {branch.sportName}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#94A3B8] shrink-0">
                    {branch.unlockedLevels}/{branch.maxLevels}
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  {branch.nodes.map((node, idx) => (
                    <BranchNodeButton
                      key={node.id}
                      node={node}
                      isLast={idx === branch.nodes.length - 1}
                      onSelect={setSelectedNode}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Camada C — Pontes de Sinergia & Nó Supremo da Build */}
      {(synergyNodes.length > 0 || capstoneNode) && (
        <section className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#9B7BFF]" />
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#CBD5E1]">
                Pontes de Sinergia da Build
              </h3>
            </div>
            <span className="font-mono text-[10px] text-[#94A3B8]">XP reforçado (+75 a +500)</span>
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
                      ? 'bg-[#151E2C] border-[#9B7BFF]/60 shadow-[0_0_18px_rgba(155,123,255,0.12)]'
                      : 'bg-[#151E2C]/70 border-white/15 hover:border-[#9B7BFF]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#9B7BFF] truncate">
                      {sportsLabel}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#070B11] shrink-0 ${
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
                  ? 'bg-[#C8FF47]/[0.08] border-[#C8FF47]/45 shadow-[0_0_24px_rgba(200,255,71,0.12)]'
                  : 'bg-[#151E2C] border-dashed border-[#C8FF47]/25 hover:border-[#C8FF47]/50'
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
                    <p className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                      {capstoneNode.title}
                    </p>
                    <p className="font-mono text-[11px] text-[#CBD5E1] truncate">
                      {capstoneNode.progressLabel}
                    </p>
                  </div>
                </div>

                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-[#070B11] text-[#C8FF47] shrink-0">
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
