import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Flame,
  Dumbbell,
  TrendingUp,
  TrendingDown,
  Minus,
  ShieldCheck,
  Lock,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Settings,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ArrowRight,
  GitBranch,
  Award,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  BASE_RANKING_MAX_LEVEL,
  RANKING_ERAS,
  RANKING_TIERS,
  RANK_UNIVERSE_LABELS,
  getRankingTierByLevel,
} from '@pacelog/shared';
import type {
  DefeatedBossSummaryDTO,
  DomainProgressDTO,
  RankingTier,
  SportRankTrend,
} from '@pacelog/shared';
import { Card } from '../../../components/ui/Card';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { TalentTreeView } from './TalentTreeView';
import { DomainDetailSheet } from './DomainDetailSheet';
import { BossGateCard } from './BossGateCard';
import { DefeatedBossDetailSheet } from './DefeatedBossDetailSheet';
import { useAuth } from '../../../contexts/AuthContext';
import { ShareCardButton } from '../../share-cards/components/ShareCardButton';
import { ShareCardSheet } from '../../share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildLevelUpShareCardData,
} from '../../share-cards/utils/shareCardMappers';
import { rankingApi } from '../../../services/ranking.api';
import { useRankingSummary } from '../hooks/useRankingSummary';

function renderTrendBadge(trend: SportRankTrend) {
  if (trend === 'up') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#34D399] bg-[#34D399]/10 px-2 py-0.5 rounded-full">
        <TrendingUp className="h-2.5 w-2.5" />
        Subindo
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#FF6B4A] bg-[#FF6B4A]/10 px-2 py-0.5 rounded-full">
        <TrendingDown className="h-2.5 w-2.5" />
        Queda
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#94A3B8] bg-[#151E2C] px-2 py-0.5 rounded-full">
      <Minus className="h-2.5 w-2.5" />
      Estável
    </span>
  );
}

interface LadderTierRowProps {
  tier: RankingTier;
  currentLevel: number;
  currentPoints: number;
  defeatedBoss?: DefeatedBossSummaryDTO | null;
  onSelectDefeatedBoss?: (boss: DefeatedBossSummaryDTO) => void;
}

const LadderTierRow: React.FC<LadderTierRowProps> = ({
  tier,
  currentLevel,
  currentPoints,
  defeatedBoss,
  onSelectDefeatedBoss,
}) => {
  const isCurrent = tier.level === currentLevel;
  const isUnlocked = tier.level <= currentLevel;
  const isBossGatedNext = tier.level === currentLevel + 1 && currentPoints >= tier.minPoints;
  const missingPoints = Math.max(0, tier.minPoints - currentPoints);
  const canOpenBossDetails = Boolean(defeatedBoss && onSelectDefeatedBoss);

  const rowContent = (
    <>
      <div className="flex items-center gap-3 min-w-0">
        <div
          style={{
            backgroundColor: isUnlocked ? `${tier.accentColor}16` : '#151E2C',
          }}
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        >
          <RankArchetypeEmblem
            universe={tier.universe}
            level={tier.level}
            accentColor={tier.accentColor}
            size="sm"
            locked={!isUnlocked}
          />
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              style={{ color: isUnlocked ? tier.accentColor : '#64748B' }}
              className="font-mono text-[10px] font-bold uppercase tracking-wider"
            >
              NV {tier.level}
            </span>
            <span
              className={`font-sans text-sm font-bold truncate ${
                isUnlocked ? 'text-[#F1F5F9]' : 'text-[#94A3B8]'
              }`}
            >
              {tier.title}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8] px-2 py-0.5 rounded-full bg-[#151E2C]">
              {RANK_UNIVERSE_LABELS[tier.universe]}
            </span>
            {isCurrent && (
              <span
                style={{
                  color: '#070B11',
                  backgroundColor: tier.accentColor,
                }}
                className="font-mono text-[9px] font-bold uppercase px-2 py-0.5 rounded-full"
              >
                Atual
              </span>
            )}
          </div>

          <p className="font-sans text-xs text-[#94A3B8] line-clamp-1">{tier.tagline}</p>
          {defeatedBoss && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#C8FF47] truncate mt-0.5">
              <Trophy className="h-3 w-3 shrink-0" />
              <span className="truncate">{defeatedBoss.bossName}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col items-end shrink-0 gap-0.5">
        {isCurrent ? (
          <span
            style={{ color: tier.accentColor }}
            className="font-mono text-xs font-bold uppercase"
          >
            {currentPoints.toLocaleString('pt-BR')} pts
          </span>
        ) : isUnlocked ? (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#34D399]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Superado
          </span>
        ) : isBossGatedNext ? (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#FF6B4A]">
            <Swords className="h-3 w-3" />
            Guardião Ativo
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#94A3B8]">
            <Lock className="h-3 w-3" />
            {tier.minPoints.toLocaleString('pt-BR')} pts
          </span>
        )}

        <span className="font-mono text-[10px] text-[#64748B]">
          {isBossGatedNext
            ? 'XP 100% • Derrote o Boss'
            : !isUnlocked
              ? `Faltam ${missingPoints.toLocaleString('pt-BR')} pts`
              : tier.maxPoints !== null
                ? `${tier.minPoints.toLocaleString('pt-BR')}–${tier.maxPoints.toLocaleString('pt-BR')} pts`
                : `${tier.minPoints.toLocaleString('pt-BR')}+ pts`}
        </span>

        {canOpenBossDetails && (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-[#C8FF47] mt-0.5">
            <span>Detalhes</span>
            <ChevronRight className="h-3 w-3 shrink-0" />
          </span>
        )}
      </div>
    </>
  );

  if (canOpenBossDetails && defeatedBoss) {
    return (
      <button
        type="button"
        onClick={() => onSelectDefeatedBoss?.(defeatedBoss)}
        style={
          isCurrent
            ? {
                backgroundColor: `${tier.accentColor}12`,
              }
            : undefined
        }
        className="w-full text-left p-4 flex items-center justify-between gap-3 transition-colors hover:bg-[#151E2C]/70 active:bg-[#151E2C] cursor-pointer"
        aria-label={`Ver detalhes do Guardião derrotado em NV ${tier.level}: ${defeatedBoss.bossName}`}
      >
        {rowContent}
      </button>
    );
  }

  return (
    <div
      style={
        isCurrent
          ? {
              backgroundColor: `${tier.accentColor}12`,
            }
          : undefined
      }
      className="p-4 flex items-center justify-between gap-3 transition-colors"
    >
      {rowContent}
    </div>
  );
};

export const RankingTabView: React.FC = () => {
  const { ranking, isLoading, error, refresh, spawnBoss, rerollBoss } = useRankingSummary({
    revalidateOnMount: true,
  });
  const { user } = useAuth();
  const [showRankShareSheet, setShowRankShareSheet] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get('view');
  const activeSubView: 'patamar' | 'tree' = viewParam === 'tree' ? 'tree' : 'patamar';
  const [showAllTiers, setShowAllTiers] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<DomainProgressDTO | null>(null);
  const [selectedDefeatedBossId, setSelectedDefeatedBossId] = useState<string | null>(null);
  const [isRerolling, setIsRerolling] = useState(false);
  const [isSpawning, setIsSpawning] = useState(false);
  const [generatingBossId, setGeneratingBossId] = useState<string | null>(null);
  const [rerollFeedback, setRerollFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleSpawnBoss = async () => {
    if (isSpawning) return;
    setIsSpawning(true);
    setRerollFeedback(null);
    try {
      await spawnBoss();
      setRerollFeedback({
        type: 'success',
        message: 'Guardião personalizado invocado pela IA!',
      });
    } catch (err: any) {
      setRerollFeedback({
        type: 'error',
        message: err?.message || 'A IA está temporariamente indisponível. Tente novamente em instantes.',
      });
    } finally {
      setIsSpawning(false);
    }
  };

  const handleGenerateBossNarrative = async (bossId: string) => {
    setGeneratingBossId(bossId);
    try {
      await rankingApi.generateBossDefeatNarrative(bossId);
      await refresh();
    } catch {
      // silencioso — estado permanece estável
    } finally {
      setGeneratingBossId(null);
    }
  };

  const handleRerollBoss = async () => {
    if (!ranking?.activeBoss || isRerolling) return;
    setIsRerolling(true);
    setRerollFeedback(null);
    try {
      const reason =
        ranking.activeBoss.rerollReason === 'injury_conflict'
          ? 'injury_conflict'
          : ranking.activeBoss.rerollReason === 'inactive_sport'
            ? 'inactive_sport'
            : 'tactical';
      await rerollBoss({ reason });
      setRerollFeedback({
        type: 'success',
        message: 'Prova adaptada pela IA para uma modalidade ativa compatível.',
      });
    } catch (err: any) {
      setRerollFeedback({
        type: 'error',
        message: err?.message || 'Não foi possível adaptar a prova no momento.',
      });
    } finally {
      setIsRerolling(false);
    }
  };

  const handleSelectSubView = (view: 'patamar' | 'tree') => {
    const next = new URLSearchParams(searchParams);
    if (view === 'patamar') {
      next.delete('view');
    } else {
      next.set('view', view);
    }
    setSearchParams(next, { replace: true });
  };

  const focusedTiers = useMemo(() => {
    const currentLevel = Math.max(1, ranking?.overall.tier.level ?? 1);
    const startLevel = Math.max(1, currentLevel - 1);
    const endLevel = Math.max(startLevel + 4, currentLevel + 3);
    const list: RankingTier[] = [];
    for (let lvl = startLevel; lvl <= endLevel; lvl++) {
      list.push(getRankingTierByLevel(lvl));
    }
    return list;
  }, [ranking?.overall.tier.level]);

  const ascensionLadderPreview = useMemo(() => {
    const currentLevel = Math.max(1, ranking?.overall.tier.level ?? 1);
    const maxAscLevel = Math.max(BASE_RANKING_MAX_LEVEL + 3, currentLevel + 2);
    const list: RankingTier[] = [];
    for (let lvl = BASE_RANKING_MAX_LEVEL + 1; lvl <= maxAscLevel; lvl++) {
      list.push(getRankingTierByLevel(lvl));
    }
    return list;
  }, [ranking?.overall.tier.level]);

  if (isLoading && !ranking) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] gap-3">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#C8FF47]" />
        <span className="font-sans text-xs text-[#94A3B8]">
          Calculando telemetria de patente…
        </span>
      </div>
    );
  }

  if (error && !ranking) {
    return (
      <Card className="p-6 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col items-center text-center gap-3">
        <p className="font-sans text-xs text-[#FF6B4A]">{error}</p>
        <button
          type="button"
          onClick={() => refresh()}
          className="px-3.5 py-2 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] font-sans text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
      </Card>
    );
  }

  if (!ranking) return null;

  const { overall, bySport, convergence } = ranking;
  const currentTier = overall.tier;
  const nextTier = overall.nextTier;
  const totalBaseForShare = Math.max(1, overall.points);
  const talentPoints = overall.breakdown.talentPoints ?? 0;
  const unifiedClassName = overall.routeName ?? convergence?.routeName ?? null;
  const activeDomains = (convergence?.domains ?? []).filter(
    (d) => d.xp > 0 || (d.isEnabled && (convergence?.domains.every((x) => x.xp === 0) ?? false))
  );

  const pillars = [
    {
      key: 'consistency',
      label: 'Consistência',
      hint: '+15 a +50 pts/sem ativa & streak',
      points: overall.breakdown.consistencyPoints,
      sharePct:
        overall.points > 0
          ? Math.min(100, Math.round((overall.breakdown.consistencyPoints / totalBaseForShare) * 100))
          : 0,
      color: '#34D399',
      icon: Flame,
    },
    {
      key: 'volume',
      label: 'Carga Sustentada',
      hint: 'Sessões + sRPE semanal controlado',
      points: overall.breakdown.volumePoints,
      sharePct:
        overall.points > 0
          ? Math.min(100, Math.round((overall.breakdown.volumePoints / totalBaseForShare) * 100))
          : 0,
      color: '#38BDF8',
      icon: Dumbbell,
    },
    {
      key: 'progression',
      label: 'Evolução Real',
      hint: '+35 a +70 pts ao superar baseline',
      points: overall.breakdown.progressionPoints,
      sharePct:
        overall.points > 0
          ? Math.min(100, Math.round((overall.breakdown.progressionPoints / totalBaseForShare) * 100))
          : 0,
      color: '#C8FF47',
      icon: TrendingUp,
    },
    ...(talentPoints > 0
      ? [
          {
            key: 'talents',
            label: 'Talentos',
            hint: 'Bônus dos nós desbloqueados',
            points: talentPoints,
            sharePct:
              overall.points > 0
                ? Math.min(100, Math.round((talentPoints / totalBaseForShare) * 100))
                : 0,
            color: '#9B7BFF',
            icon: Sparkles,
          },
        ]
      : []),
  ];

  const defeatedBosses = ranking.defeatedBosses ?? [];
  const defeatedBossByLevel = new Map(defeatedBosses.map((b) => [b.lockedLevel, b]));
  const selectedDefeatedBoss = selectedDefeatedBossId
    ? defeatedBosses.find((b) => b.id === selectedDefeatedBossId) ?? null
    : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Seletor interno unificado: Patamar | Talentos */}
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl bg-[#0E1520] border border-white/[0.06] p-1"
        role="tablist"
        aria-label="Modo de visualização do Rank"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubView === 'patamar'}
          onClick={() => handleSelectSubView('patamar')}
          className={`rounded-xl px-3 py-2 text-xs font-sans font-semibold transition-all cursor-pointer ${
            activeSubView === 'patamar'
              ? 'bg-[#1C2738] text-[#C8FF47]'
              : 'text-[#94A3B8] hover:text-[#F1F5F9]'
          }`}
        >
          Patamar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubView === 'tree'}
          onClick={() => handleSelectSubView('tree')}
          className={`rounded-xl px-3 py-2 text-xs font-sans font-semibold transition-all cursor-pointer ${
            activeSubView === 'tree'
              ? 'bg-[#1C2738] text-[#C8FF47]'
              : 'text-[#94A3B8] hover:text-[#F1F5F9]'
          }`}
        >
          Talentos
        </button>
      </div>

      {activeSubView === 'tree' ? (
        <TalentTreeView />
      ) : (
        <>
      {/* ==========================================
          1. HERO CARD DO PATAMAR ATUAL (NV X / 50 OU ASCENSÃO ★)
      ========================================== */}
      <Card className="p-5 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-4 relative overflow-hidden">
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at top right, ${currentTier.accentColor}1c, transparent 60%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              style={{
                backgroundColor: `${currentTier.accentColor}14`,
              }}
              className="w-20 h-20 rounded-2xl flex items-center justify-center shrink-0"
            >
              <RankArchetypeEmblem
                universe={currentTier.universe}
                level={currentTier.level}
                accentColor={currentTier.accentColor}
                size="lg"
              />
            </div>

            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{
                    color: currentTier.accentColor,
                    backgroundColor: `${currentTier.accentColor}18`,
                  }}
                  className="font-mono text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full"
                >
                  {currentTier.level > BASE_RANKING_MAX_LEVEL
                    ? `NV ${currentTier.level} • ASCENSÃO ★${currentTier.level - BASE_RANKING_MAX_LEVEL}`
                    : `NV ${currentTier.level} / ${BASE_RANKING_MAX_LEVEL}`}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] px-2.5 py-0.5 rounded-full bg-[#151E2C]">
                  {RANK_UNIVERSE_LABELS[currentTier.universe]}
                </span>
                {overall.isPromotionLocked ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6B4A] bg-[#FF6B4A]/15 border border-[#FF6B4A]/35 px-2.5 py-0.5 rounded-full">
                    <Swords className="h-3 w-3" />
                    ⚔ Portão Bloqueado
                  </span>
                ) : ranking.bossStatus === 'DEFEATED' ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#34D399] bg-[#34D399]/15 border border-[#34D399]/35 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="h-3 w-3" />
                    ✓ Portão Aberto
                  </span>
                ) : ranking.activeBoss ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#CBD5E1] bg-[#151E2C] border border-white/[0.08] px-2.5 py-0.5 rounded-full">
                    <Swords className="h-3 w-3 text-[#FF6B4A]" />
                    ⚔ Prova em Curso
                  </span>
                ) : null}
              </div>

              <h2 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] leading-tight">
                {currentTier.title}
              </h2>

              {unifiedClassName && (
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C8FF47] bg-[#151E2C] border border-white/[0.06] px-2.5 py-0.5 rounded-full">
                    <GitBranch className="h-3 w-3 shrink-0" />
                    {unifiedClassName}
                  </span>
                  {overall.equippedSynergyTitle && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#CBD5E1] bg-[#151E2C] border border-white/[0.06] px-2.5 py-0.5 rounded-full">
                      <Award className="h-3 w-3 shrink-0 text-[#9B7BFF]" />
                      {overall.equippedSynergyTitle.title}
                    </span>
                  )}
                </div>
              )}

              <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
                “{currentTier.tagline}”
              </p>
            </div>
          </div>

          <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/[0.06] shrink-0">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Índice Total
            </span>
            <div className="flex items-baseline gap-1">
              <span
                style={{ color: currentTier.accentColor }}
                className="font-mono text-2xl sm:text-3xl font-bold leading-none"
              >
                {overall.points.toLocaleString('pt-BR')}
              </span>
              <span className="font-mono text-[10px] uppercase text-[#64748B]">PTS</span>
            </div>
            <ShareCardButton
              variant="pill"
              label="Compartilhar Patamar"
              onClick={() => setShowRankShareSheet(true)}
              className="mt-1 sm:mt-2 text-[11px]"
            />
          </div>
        </div>

        {/* Barra de progresso para o próximo Patamar */}
        <div className="relative flex flex-col gap-2 pt-3 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {nextTier ? (
              <>
                <span className="font-sans text-[#94A3B8]">
                  Próximo:{' '}
                  <strong className="text-[#F1F5F9]">
                    NV {nextTier.level} • {nextTier.title}
                  </strong>
                </span>
                {overall.isPromotionLocked ? (
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[#FF6B4A]">
                    ⚔ Portão Bloqueado • +{(overall.bankedXp ?? 0).toLocaleString('pt-BR')} XP no cofre (100%)
                  </span>
                ) : (
                  <span style={{ color: currentTier.accentColor }} className="font-mono text-[11px] font-bold">
                    Faltam {overall.pointsToNextTier.toLocaleString('pt-BR')} pts ({overall.progressPercent}%)
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="text-[#C8FF47] inline-flex items-center gap-1 font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  Instinto Superior • Ascensão Infinita Ativa
                </span>
                <span className="font-mono text-[#C8FF47] font-bold">100%</span>
              </>
            )}
          </div>

          <div className="w-full h-2 rounded-full bg-[#151E2C] overflow-hidden">
            <div
              style={{
                width: `${overall.progressPercent}%`,
                backgroundColor: overall.isPromotionLocked ? '#FF6B4A' : currentTier.accentColor,
              }}
              className="h-full rounded-full transition-all duration-500"
            />
          </div>

          <div className="flex items-center justify-between gap-2 mt-0.5 text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
              {overall.inactivityShieldDaysLeft > 0
                ? `Proteção de patamar ativa: ${overall.inactivityShieldDaysLeft}d sem perda de pontos`
                : 'Janela de carência encerrada — registre um treino para restaurar os 14d de escudo'}
            </span>
          </div>
        </div>

        {/* Breakdown rápido dos pilares */}
        <div
          className={`relative grid grid-cols-1 ${
            pillars.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
          } gap-2.5 pt-3 border-t border-white/[0.06]`}
        >
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.key}
                className="p-3.5 rounded-xl bg-[#151E2C] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#F1F5F9]">
                    <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: pillar.color }} />
                    {pillar.label}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                    {pillar.points.toLocaleString('pt-BR')}
                    <span className="text-[10px] text-[#64748B]"> pts</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#070B11] overflow-hidden">
                  <div
                    style={{ width: `${pillar.sharePct}%`, backgroundColor: pillar.color }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
                <span className="font-sans text-[11px] text-[#94A3B8] leading-tight">
                  {pillar.hint}
                </span>
              </div>
            );
          })}
        </div>

        {/* CTA em destaque para a Tela de Auditoria */}
        <Link
          to="/progress/rank/details"
          className="relative w-full py-3 px-4 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff69] text-[#070B11] font-sans text-sm font-semibold flex items-center justify-between gap-2 transition-colors shadow-sm"
        >
          <span>Ver auditoria de pontos</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      </Card>

      {/* ==========================================
          1.5. CHAVE 2 — GUARDIÃO DO PATAMAR ATUAL (SEMPRE VISÍVEL EM PROGRESSO -> RANK)
      ========================================== */}
      {(ranking.activeBoss ||
        ranking.bossStatus === 'DEFEATED' ||
        ranking.bossStatus === 'PENDING_SPAWN') && (
        <div className="flex flex-col gap-2">
          <BossGateCard
            boss={ranking.activeBoss ?? null}
            bossStatus={ranking.bossStatus ?? (ranking.activeBoss ? 'ACTIVE' : undefined)}
            currentLevelDefeatedBoss={ranking.currentLevelDefeatedBoss ?? null}
            pendingSpawnReason={ranking.pendingSpawnReason ?? null}
            isPromotionLocked={Boolean(overall.isPromotionLocked)}
            routeId={ranking.convergence?.routeId ?? null}
            onReroll={handleRerollBoss}
            isRerolling={isRerolling}
            onSpawn={handleSpawnBoss}
            isSpawning={isSpawning}
          />
          {rerollFeedback && (
            <p
              role="status"
              className={`px-3 py-2 rounded-xl font-sans text-xs border ${
                rerollFeedback.type === 'success'
                  ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#34D399]'
                  : 'bg-[#FF6B4A]/10 border-[#FF6B4A]/30 text-[#FF6B4A]'
              }`}
            >
              {rerollFeedback.message}
            </p>
          )}
        </div>
      )}

      {/* ==========================================
          2. MAESTRIA POR DOMÍNIO (GRID 2×2)
      ========================================== */}
      {activeDomains.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
              Maestria por Domínio
            </h3>
            <span className="font-mono text-[10px] text-[#64748B]">
              Toque para detalhar
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {activeDomains.map((domain) => (
              <button
                key={domain.domain}
                type="button"
                onClick={() => setSelectedDomain(domain)}
                className="p-3.5 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] text-left flex flex-col gap-2 transition-colors cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#94A3B8] truncate">
                    {domain.name}
                  </span>
                  <span className="font-mono tabular-nums text-[10px] font-bold text-[#C8FF47] bg-[#151E2C] px-2 py-0.5 rounded-full shrink-0">
                    Nv. {domain.level}
                  </span>
                </div>

                <span className="font-sans text-xs font-bold text-[#F1F5F9] truncate">
                  {domain.tierTitle}
                </span>

                <div className="flex flex-col gap-1">
                  <div className="w-full h-1.5 rounded-full bg-[#151E2C] overflow-hidden">
                    <div
                      style={{ width: `${domain.progressPercent}%` }}
                      className="h-full rounded-full bg-[#C8FF47] transition-all"
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums text-[10px] text-[#64748B]">
                    <span>{domain.xp.toLocaleString('pt-BR')} XP</span>
                    <span>{domain.progressPercent}%</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ==========================================
          2. SUB-RANKS POR ESPORTE (APENAS ATIVOS)
      ========================================== */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
            Rank por Esporte Ativo
          </h3>
          <span className="font-mono text-[10px] text-[#64748B]">
            {bySport.length} {bySport.length === 1 ? 'modalidade ativa' : 'modalidades ativas'}
          </span>
        </div>

        {bySport.length === 0 ? (
          <Card className="p-4 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-sans text-xs text-[#94A3B8]">
              Nenhum esporte ativo selecionado. Habilite suas modalidades em Configurações para
              acompanhar os sub-ranks individuais.
            </p>
            <Link
              to="/settings"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] font-sans text-xs font-semibold text-[#F1F5F9] shrink-0 transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-[#C8FF47]" />
              Configurações
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {bySport.map((sport) => (
              <Card
                key={sport.sportSlug}
                className="p-4 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={{
                        backgroundColor: `${sport.tier.accentColor}14`,
                      }}
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <RankArchetypeEmblem
                        universe={sport.tier.universe}
                        level={sport.tier.level}
                        accentColor={sport.tier.accentColor}
                        size="sm"
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                        {sport.sportName}
                      </span>
                      <span
                        style={{ color: sport.tier.accentColor }}
                        className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
                      >
                        NV {sport.tier.level} • {sport.tier.title}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {renderTrendBadge(sport.trend)}
                    <span className="font-mono text-[10px] text-[#94A3B8]">
                      {sport.points.toLocaleString('pt-BR')} pts • {sport.sessionsCount} sess.
                    </span>
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#151E2C] overflow-hidden">
                  <div
                    style={{
                      width: `${sport.progressPercent}%`,
                      backgroundColor: sport.tier.accentColor,
                    }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ==========================================
          3. ESCADA DE EVOLUÇÃO (NV 1 -> NV 50 + ASCENSÃO INFINITA)
      ========================================== */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
            Escada de Evolução (1 → 50 + Ascensão ★)
          </h3>
          <span className="font-mono text-[10px] text-[#64748B]">
            {showAllTiers ? '50 patamares em 5 Eras + Ascensão Infinita' : 'Janela focada'}
          </span>
        </div>

        {!showAllTiers ? (
          <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
            {focusedTiers.map((tier) => (
              <LadderTierRow
                key={tier.level}
                tier={tier}
                currentLevel={currentTier.level}
                currentPoints={overall.points}
                defeatedBoss={defeatedBossByLevel.get(tier.level) ?? null}
                onSelectDefeatedBoss={(boss) => setSelectedDefeatedBossId(boss.id)}
              />
            ))}
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {RANKING_ERAS.map((bracket) => {
              const tiersInBracket = RANKING_TIERS.filter(
                (t) => t.level >= bracket.minLevel && t.level <= bracket.maxLevel
              );
              return (
                <div key={bracket.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                      {bracket.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#94A3B8]">
                      {bracket.rangeLabel}
                    </span>
                  </div>
                  <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
                    {tiersInBracket.map((tier) => (
                      <LadderTierRow
                        key={tier.level}
                        tier={tier}
                        currentLevel={currentTier.level}
                        currentPoints={overall.points}
                        defeatedBoss={defeatedBossByLevel.get(tier.level) ?? null}
                        onSelectDefeatedBoss={(boss) => setSelectedDefeatedBossId(boss.id)}
                      />
                    ))}
                  </Card>
                </div>
              );
            })}

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="font-sans text-xs font-semibold text-[#C8FF47] inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ascensão Infinita Contínua (Guardiões Cósmicos ★)
                </span>
                <span className="font-mono text-[10px] uppercase text-[#C8FF47]">
                  Nv. 51+ → ∞
                </span>
              </div>
              <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
                {ascensionLadderPreview.map((tier) => (
                  <LadderTierRow
                    key={tier.level}
                    tier={tier}
                    currentLevel={currentTier.level}
                    currentPoints={overall.points}
                    defeatedBoss={defeatedBossByLevel.get(tier.level) ?? null}
                    onSelectDefeatedBoss={(boss) => setSelectedDefeatedBossId(boss.id)}
                  />
                ))}
              </Card>
            </div>
          </div>
        )}

        <button
          type="button"
          aria-expanded={showAllTiers}
          onClick={() => setShowAllTiers((prev) => !prev)}
          className="w-full py-3 px-4 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] font-sans text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {showAllTiers ? (
            <>
              <ChevronUp className="h-4 w-4 text-[#C8FF47]" />
              Recolher para janela focada
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 text-[#C8FF47]" />
              Ver todos os 50 patamares
            </>
          )}
        </button>
      </section>

      <DomainDetailSheet domain={selectedDomain} onClose={() => setSelectedDomain(null)} />
      <DefeatedBossDetailSheet
        boss={selectedDefeatedBoss}
        onClose={() => setSelectedDefeatedBossId(null)}
        onGenerateNarrative={handleGenerateBossNarrative}
        athleteName={user?.name}
        isGeneratingNarrative={Boolean(
          selectedDefeatedBoss && generatingBossId === selectedDefeatedBoss.id
        )}
      />
      {showRankShareSheet && (
        <ShareCardSheet
          isOpen={showRankShareSheet}
          onClose={() => setShowRankShareSheet(false)}
          payload={buildLevelUpShareCardData({
            ranking,
            athlete: buildAthleteSignature({
              name: user?.name,
              ranking,
            }),
          })}
        />
      )}
        </>
      )}
    </div>
  );
};