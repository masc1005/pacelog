import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  ChevronUp,
} from 'lucide-react';
import { RANKING_TIERS, RANK_UNIVERSE_LABELS } from '@pacelog/shared';
import type { RankingTier, SportRankTrend } from '@pacelog/shared';
import { Card } from '../../../components/ui/Card';
import { RankArchetypeEmblem } from './RankArchetypeEmblem';
import { useRankingSummary } from '../hooks/useRankingSummary';

interface PowerBracketGroup {
  id: string;
  label: string;
  rangeLabel: string;
  minLevel: number;
  maxLevel: number;
}

const POWER_BRACKETS: readonly PowerBracketGroup[] = [
  {
    id: 'mortal_walls',
    label: 'Mortal & Muralhas',
    rangeLabel: 'Nv. 1–5',
    minLevel: 1,
    maxLevel: 5,
  },
  {
    id: 'ninja_sanctuary',
    label: 'Ninja & Santuário',
    rangeLabel: 'Nv. 6–12',
    minLevel: 6,
    maxLevel: 12,
  },
  {
    id: 'cosmos_saiyans',
    label: 'Cosmos & Saiyajins',
    rangeLabel: 'Nv. 13–18',
    minLevel: 13,
    maxLevel: 18,
  },
  {
    id: 'divine_realm',
    label: 'Patamar Divino',
    rangeLabel: 'Nv. 19–25',
    minLevel: 19,
    maxLevel: 25,
  },
] as const;

function renderTrendBadge(trend: SportRankTrend) {
  if (trend === 'up') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase text-[#D4F684] bg-[#D4F684]/10 border border-[#D4F684]/30 px-1.5 py-0.5 rounded">
        <TrendingUp className="h-2.5 w-2.5" />
        Subindo
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-1.5 py-0.5 rounded">
        <TrendingDown className="h-2.5 w-2.5" />
        Queda
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase text-[#8F9380] bg-[#161C24] border border-[#1F2937] px-1.5 py-0.5 rounded">
      <Minus className="h-2.5 w-2.5" />
      Estável
    </span>
  );
}

interface LadderTierRowProps {
  tier: RankingTier;
  currentLevel: number;
  currentPoints: number;
}

const LadderTierRow: React.FC<LadderTierRowProps> = ({
  tier,
  currentLevel,
  currentPoints,
}) => {
  const isCurrent = tier.level === currentLevel;
  const isUnlocked = currentPoints >= tier.minPoints;
  const missingPoints = Math.max(0, tier.minPoints - currentPoints);

  return (
    <div
      style={
        isCurrent
          ? {
              backgroundColor: `${tier.accentColor}12`,
            }
          : undefined
      }
      className="p-3.5 flex items-center justify-between gap-3 transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          style={{
            borderColor: isUnlocked ? `${tier.accentColor}66` : '#1F2937',
            backgroundColor: isUnlocked ? `${tier.accentColor}14` : '#161C24',
          }}
          className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0"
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
              style={{ color: isUnlocked ? tier.accentColor : '#6B7280' }}
              className="font-mono text-[10px] font-bold uppercase tracking-wider"
            >
              NV {tier.level}
            </span>
            <span
              className={`font-display text-sm font-bold uppercase truncate ${
                isUnlocked ? 'text-[#D4E4FA]' : 'text-[#8F9380]'
              }`}
            >
              {tier.title}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#8F9380] px-1.5 py-0.5 rounded bg-[#161C24] border border-[#1F2937]">
              {RANK_UNIVERSE_LABELS[tier.universe]}
            </span>
            {isCurrent && (
              <span
                style={{
                  color: '#051424',
                  backgroundColor: tier.accentColor,
                }}
                className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
              >
                Atual
              </span>
            )}
          </div>

          <p className="font-sans text-[11px] text-[#8F9380] line-clamp-1">
            {tier.tagline}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-end shrink-0 gap-0.5">
        {isCurrent ? (
          <span
            style={{ color: tier.accentColor }}
            className="font-mono text-[10px] font-bold uppercase"
          >
            {currentPoints.toLocaleString('pt-BR')} pts
          </span>
        ) : isUnlocked ? (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#D4F684]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Superado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#8F9380]">
            <Lock className="h-3 w-3" />
            {tier.minPoints.toLocaleString('pt-BR')} pts
          </span>
        )}

        <span className="font-mono text-[9px] text-[#8F9380]">
          {!isUnlocked
            ? `Faltam ${missingPoints.toLocaleString('pt-BR')} pts`
            : tier.maxPoints !== null
              ? `${tier.minPoints.toLocaleString('pt-BR')}–${tier.maxPoints.toLocaleString('pt-BR')} pts`
              : `${tier.minPoints.toLocaleString('pt-BR')}+ pts`}
        </span>
      </div>
    </div>
  );
};

export const RankingTabView: React.FC = () => {
  const { ranking, isLoading, error, refresh } = useRankingSummary({ revalidateOnMount: true });
  const [showAllTiers, setShowAllTiers] = useState(false);

  const focusedTiers = useMemo(() => {
    const currentIdx = Math.max(0, (ranking?.overall.tier.level ?? 1) - 1);
    const startIdx = Math.max(0, Math.min(RANKING_TIERS.length - 5, currentIdx - 1));
    const endIdx = Math.min(RANKING_TIERS.length, Math.max(startIdx + 5, currentIdx + 4));
    return RANKING_TIERS.slice(startIdx, endIdx);
  }, [ranking?.overall.tier.level]);

  if (isLoading && !ranking) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] gap-3">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#D4F684]" />
        <span className="font-mono text-xs uppercase tracking-widest text-[#8F9380]">
          Calculando telemetria de patente…
        </span>
      </div>
    );
  }

  if (error && !ranking) {
    return (
      <Card className="p-6 bg-[#0D1C2D] border-[#1F2937] rounded-xl flex flex-col items-center text-center gap-3">
        <p className="font-mono text-xs text-[#FFB4AB] uppercase">{error}</p>
        <button
          type="button"
          onClick={() => refresh()}
          className="px-3 py-1.5 rounded-lg bg-[#161C24] border border-[#1F2937] hover:border-[#D4F684] font-mono text-xs uppercase text-[#D4E4FA] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
      </Card>
    );
  }

  if (!ranking) return null;

  const { overall, bySport } = ranking;
  const currentTier = overall.tier;
  const nextTier = overall.nextTier;
  const totalBaseForShare = Math.max(1, overall.points);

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
      color: '#22D3EE',
      icon: Flame,
    },
    {
      key: 'volume',
      label: 'Carga Sustentada',
      hint: 'Sessões (teto 120/sem) + sRPE log (teto 60/sem)',
      points: overall.breakdown.volumePoints,
      sharePct:
        overall.points > 0
          ? Math.min(100, Math.round((overall.breakdown.volumePoints / totalBaseForShare) * 100))
          : 0,
      color: '#A855F7',
      icon: Dumbbell,
    },
    {
      key: 'progression',
      label: 'Evolução Real',
      hint: '+35 a +70 pts ao superar baseline histórica',
      points: overall.breakdown.progressionPoints,
      sharePct:
        overall.points > 0
          ? Math.min(100, Math.round((overall.breakdown.progressionPoints / totalBaseForShare) * 100))
          : 0,
      color: '#D4F684',
      icon: TrendingUp,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* ==========================================
          1. HERO CARD DO PATAMAR ATUAL (NV X / 25)
      ========================================== */}
      <Card
        variant="watch"
        className="p-5 bg-[#0D1C2D] border-[#1F2937] rounded-xl flex flex-col gap-4 relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at top right, ${currentTier.accentColor}1f, transparent 60%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              style={{
                borderColor: `${currentTier.accentColor}55`,
                backgroundColor: `${currentTier.accentColor}12`,
              }}
              className="w-20 h-20 rounded-2xl border flex items-center justify-center shrink-0"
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
                    borderColor: `${currentTier.accentColor}66`,
                    backgroundColor: `${currentTier.accentColor}18`,
                  }}
                  className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border"
                >
                  NV {currentTier.level} / 25
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#C5C8B4] px-2 py-0.5 rounded bg-[#161C24] border border-[#1F2937]">
                  {RANK_UNIVERSE_LABELS[currentTier.universe]}
                </span>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#D4E4FA] uppercase tracking-wide leading-tight">
                {currentTier.title}
              </h2>

              <p className="font-sans text-xs text-[#C5C8B4] leading-relaxed">
                “{currentTier.tagline}”
              </p>
            </div>
          </div>

          <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#1F2937] shrink-0">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380]">
              Índice Total
            </span>
            <div className="flex items-baseline gap-1">
              <span
                style={{ color: currentTier.accentColor }}
                className="font-display text-2xl sm:text-3xl font-bold leading-none"
              >
                {overall.points.toLocaleString('pt-BR')}
              </span>
              <span className="font-mono text-[10px] uppercase text-[#8F9380]">PTS</span>
            </div>
          </div>
        </div>

        {/* Barra de progresso para o próximo Patamar */}
        <div className="relative flex flex-col gap-1.5 pt-3 border-t border-[#1F2937]">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase">
            {nextTier ? (
              <>
                <span className="text-[#C5C8B4]">
                  Próximo:{' '}
                  <strong className="text-[#D4E4FA]">
                    NV {nextTier.level} • {nextTier.title}
                  </strong>
                </span>
                <span style={{ color: currentTier.accentColor }} className="font-bold">
                  Faltam {overall.pointsToNextTier.toLocaleString('pt-BR')} pts ({overall.progressPercent}%)
                </span>
              </>
            ) : (
              <>
                <span className="text-[#D4F684] inline-flex items-center gap-1 font-bold">
                  <Sparkles className="h-3 w-3" />
                  Instinto Superior • Topo Absoluto Alcançado
                </span>
                <span className="text-[#D4F684] font-bold">100%</span>
              </>
            )}
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#161C24] border border-[#1F2937] overflow-hidden">
            <div
              style={{
                width: `${overall.progressPercent}%`,
                backgroundColor: currentTier.accentColor,
              }}
              className="h-full rounded-full transition-all duration-500"
            />
          </div>

          {/* Escudo de proteção de patamar (14 dias de carência) */}
          <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-[#8F9380]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5CA9E6] shrink-0" />
              {overall.inactivityShieldDaysLeft > 0
                ? `Escudo de descanso ativo: ${overall.inactivityShieldDaysLeft}d sem perda de pontos (deload protegido)`
                : 'Janela de carência encerrada — registre um treino para restaurar os 14d de escudo'}
            </span>
          </div>
        </div>

        {/* Breakdown dos 3 Pilares */}
        <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[#1F2937]">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.key}
                className="p-3 rounded-lg bg-[#161C24] border border-[#1F2937] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#C5C8B4]">
                    <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: pillar.color }} />
                    {pillar.label}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#D4E4FA]">
                    {pillar.points.toLocaleString('pt-BR')}
                    <span className="text-[9px] text-[#8F9380]"> pts</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#0B1117] overflow-hidden">
                  <div
                    style={{ width: `${pillar.sharePct}%`, backgroundColor: pillar.color }}
                    className="h-full rounded-full transition-all"
                  />
                </div>
                <span className="font-mono text-[9px] text-[#8F9380] leading-tight">
                  {pillar.hint}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* ==========================================
          2. SUB-RANKS POR ESPORTE (APENAS ATIVOS)
      ========================================== */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380]">
            Rank por Esporte Ativo
          </h3>
          <span className="font-mono text-[10px] text-[#8F9380]">
            {bySport.length} {bySport.length === 1 ? 'modalidade ativa' : 'modalidades ativas'}
          </span>
        </div>

        {bySport.length === 0 ? (
          <Card className="p-4 bg-[#0D1C2D] border-[#1F2937] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="font-mono text-xs text-[#8F9380]">
              Nenhum esporte ativo selecionado. Habilite suas modalidades em Configurações para acompanhar os sub-ranks individuais.
            </p>
            <Link
              to="/settings"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#161C24] border border-[#1F2937] hover:border-[#D4F684] font-mono text-[11px] font-bold uppercase text-[#D4E4FA] shrink-0 transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-[#D4F684]" />
              Configurações
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {bySport.map((sport) => (
              <Card
                key={sport.sportSlug}
                className="p-3.5 bg-[#0D1C2D] border-[#1F2937] rounded-xl flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={{
                        borderColor: `${sport.tier.accentColor}44`,
                        backgroundColor: `${sport.tier.accentColor}12`,
                      }}
                      className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
                    >
                      <RankArchetypeEmblem
                        universe={sport.tier.universe}
                        level={sport.tier.level}
                        accentColor={sport.tier.accentColor}
                        size="sm"
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-display text-sm font-bold text-[#D4E4FA] uppercase truncate">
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
                    <span className="font-mono text-[10px] text-[#8F9380]">
                      {sport.points.toLocaleString('pt-BR')} pts • {sport.sessionsCount} sess.
                    </span>
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#161C24] overflow-hidden">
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
          3. ESCADA DE EVOLUÇÃO (NV 1 -> NV 25)
      ========================================== */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380]">
            Escada de Evolução (1 → 25)
          </h3>
          <span className="font-mono text-[10px] text-[#8F9380]">
            {showAllTiers ? '25 patamares por faixa de poder' : 'Janela focada'}
          </span>
        </div>

        {!showAllTiers ? (
          <Card className="bg-[#0D1C2D] border-[#1F2937] rounded-xl divide-y divide-[#1F2937] overflow-hidden">
            {focusedTiers.map((tier) => (
              <LadderTierRow
                key={tier.level}
                tier={tier}
                currentLevel={currentTier.level}
                currentPoints={overall.points}
              />
            ))}
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {POWER_BRACKETS.map((bracket) => {
              const tiersInBracket = RANKING_TIERS.filter(
                (t) => t.level >= bracket.minLevel && t.level <= bracket.maxLevel
              );
              return (
                <div key={bracket.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C5C8B4]">
                      {bracket.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#8F9380]">
                      {bracket.rangeLabel}
                    </span>
                  </div>
                  <Card className="bg-[#0D1C2D] border-[#1F2937] rounded-xl divide-y divide-[#1F2937] overflow-hidden">
                    {tiersInBracket.map((tier) => (
                      <LadderTierRow
                        key={tier.level}
                        tier={tier}
                        currentLevel={currentTier.level}
                        currentPoints={overall.points}
                      />
                    ))}
                  </Card>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          aria-expanded={showAllTiers}
          onClick={() => setShowAllTiers((prev) => !prev)}
          className="w-full py-2.5 px-4 rounded-xl bg-[#0D1C2D] border border-[#1F2937] hover:border-[#5CA9E6] font-mono text-xs font-bold uppercase tracking-wider text-[#D4E4FA] flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {showAllTiers ? (
            <>
              <ChevronUp className="h-4 w-4 text-[#D4F684]" />
              Recolher para janela focada
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 text-[#D4F684]" />
              Ver todos os 25 patamares
            </>
          )}
        </button>
      </section>
    </div>
  );
};
