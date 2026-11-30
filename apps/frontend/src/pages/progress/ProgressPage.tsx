import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import {
  Activity,
  BarChart2,
  Target,
  Trophy,
  AlertTriangle,
  Scale,
  HeartPulse,
  ScanLine,
  Shield,
} from 'lucide-react';
import { apiClient } from '../../lib/api';
import type {
  ProgressOverviewDTO,
  ProgressSummaryDTO,
  ProgressComparisonDTO,
  ProgressBySportDTO,
  SportProgressV2,
  SportKey,
} from '@pacelog/shared';
import { SPORT_LABELS } from '../../lib/utils';
import { useSettings } from '../../hooks/useSettings';
import { LoadSummaryCard } from '../../components/progress/LoadSummaryCard';
import { SportDistributionCard } from '../../components/progress/SportDistributionCard';
import { SportProgressSummary } from '../../components/progress/SportProgressSummary';
import { WeekNavigator } from '../../components/progress/WeekNavigator';
import { MuscleFatigueTelemetry } from '../../components/progress/MuscleFatigueTelemetry';
import { AIProgressInsight } from '../../components/ui/AIProgressInsight';
import { InjuryStatusCard } from '../../features/injuries/components/InjuryStatusCard';
import { PhysiqueAssessmentModal } from '../../features/physique/components/PhysiqueAssessmentModal';
import { GoalsPage } from '../goals/GoalsPage';

// ==========================================
// ABAS SEGMENTADAS DA PÁGINA (4 VISÕES)
// ==========================================

type ProgressSubTab = 'overview' | 'body' | 'goals' | 'rank';

type WeightHistory = {
  points: Array<{ dateKey: string; weightKg: number }>;
  currentWeightKg: number | null;
  deltaKg: number;
};

const TABS: { key: ProgressSubTab; label: string; icon: React.ElementType }[] = [
  { key: 'overview', label: 'Geral', icon: BarChart2 },
  { key: 'body', label: 'Corpo', icon: HeartPulse },
  { key: 'goals', label: 'Metas', icon: Target },
  { key: 'rank', label: 'Rank', icon: Trophy },
];

function parseTabParam(raw: string | null): ProgressSubTab {
  if (raw === 'body' || raw === 'goals' || raw === 'rank') return raw;
  return 'overview';
}

// ==========================================
// PÁGINA
// ==========================================

export const ProgressPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTabParam(searchParams.get('tab'));

  const { settings, userSports, formatWeight } = useSettings();
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [isWeekLoading, setIsWeekLoading] = useState<boolean>(false);
  const [showPhysiqueModal, setShowPhysiqueModal] = useState(false);

  const [data, setData] = useState<ProgressOverviewDTO | null>(null);
  const [summary, setSummary] = useState<ProgressSummaryDTO | null>(null);
  const [sportProgressList, setSportProgressList] = useState<SportProgressV2[]>([]);
  const [weightHistory, setWeightHistory] = useState<WeightHistory | null>(null);
  const [deloadNeed, setDeloadNeed] = useState<{ needed: boolean; reasons: string[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSelectTab = (tab: ProgressSubTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  const resolveSportName = (key: string, fallback?: string) => {
    const found = userSports.find((s) => s.sportKey === key);
    return found?.displayName || SPORT_LABELS[key] || fallback || key;
  };

  const loadWeekSummary = async (offset: number) => {
    setIsWeekLoading(true);
    try {
      const nextSummary = await apiClient<ProgressSummaryDTO>(
        `/api/progress/summary?weekOffset=${offset}`
      ).catch(() => null);
      if (nextSummary) setSummary(nextSummary);
    } finally {
      setIsWeekLoading(false);
    }
  };

  const handlePrevWeek = () => {
    const next = weekOffset - 1;
    setWeekOffset(next);
    loadWeekSummary(next);
  };

  const handleNextWeek = () => {
    if (weekOffset >= 0) return;
    const next = weekOffset + 1;
    setWeekOffset(next);
    loadWeekSummary(next);
  };

  const handleResetWeek = () => {
    setWeekOffset(0);
    loadWeekSummary(0);
  };

  useEffect(() => {
    async function fetchData() {
      try {
        const [overviewData, summaryData, compData, weightData, deloadData] =
          await Promise.all([
            apiClient<ProgressOverviewDTO>('/api/progress/overview').catch(() => null),
            apiClient<ProgressSummaryDTO>('/api/progress/summary?weekOffset=0').catch(() => null),
            apiClient<ProgressComparisonDTO>('/api/progress/comparison?period=30').catch(() => null),
            apiClient<WeightHistory>('/api/progress/weight-history').catch(() => null),
            apiClient<{ needed: boolean; reasons: string[] }>('/api/progress/deload').catch(() => null),
          ]);

        if (overviewData) setData(overviewData);
        if (summaryData) setSummary(summaryData);
        if (weightData) setWeightHistory(weightData);
        if (deloadData) setDeloadNeed(deloadData);

        const sportKeysSet = new Set<SportKey>();
        summaryData?.distribution?.forEach((d) => sportKeysSet.add(d.sportKey));
        overviewData?.sportsBreakdown?.forEach((s) => sportKeysSet.add(s.sportKey));
        compData?.sports?.forEach((s) => sportKeysSet.add(s.sportKey));

        if (sportKeysSet.size > 0) {
          const results = await Promise.allSettled(
            Array.from(sportKeysSet).map((key) =>
              apiClient<ProgressBySportDTO>(`/api/progress/by-sport/${key}`)
            )
          );
          const loaded = results
            .filter(
              (r): r is PromiseFulfilledResult<ProgressBySportDTO> =>
                r.status === 'fulfilled' && Boolean(r.value)
            )
            .map((r) => r.value)
            .sort((a, b) => b.sessionsCount - a.sessionsCount);
          setSportProgressList(loaded);
        }
      } catch (err: any) {
        setError(err.message || 'Erro ao carregar telemetria');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (loading && activeTab === 'overview') {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#D4F684]" />
      </div>
    );
  }

  if (error && !data && !summary && activeTab === 'overview') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
        <AlertTriangle className="h-10 w-10 text-[#FF6B35]" />
        <p className="font-mono text-sm text-[#8F9380] uppercase">{error || 'Dados indisponíveis'}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 font-sans max-w-4xl mx-auto w-full">
      {/* Header limpo */}
      <div className="flex items-center justify-between gap-3 border-b border-[#1F2937] pb-3">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#D4E4FA] uppercase tracking-wide">
          Progresso
        </h1>
      </div>

      {/* Controle Segmentado (4 visões: Geral | Corpo | Metas | Rank) */}
      <div
        role="tablist"
        aria-label="Seções de progresso"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B1521] border border-[#1F2937]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => handleSelectTab(tab.key)}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                active
                  ? 'bg-[#D4F684] text-[#051424] shadow-sm'
                  : 'text-[#8F9380] hover:text-[#D4E4FA]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==========================================
          ABA 1: GERAL
      ========================================== */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-4">
          <WeekNavigator
            weekOffset={weekOffset}
            periodLabel={summary?.period?.label}
            onPrevWeek={handlePrevWeek}
            onNextWeek={handleNextWeek}
            onResetWeek={handleResetWeek}
            isLoading={isWeekLoading}
          />

          {/* Banner de IA recolhido em 1 linha com parse seguro de JSON */}
          <AIProgressInsight showHistoryLink />

          {summary && (
            <LoadSummaryCard
              load={summary.load}
              deloadNeed={deloadNeed ?? undefined}
            />
          )}

          {summary && (
            <SportDistributionCard
              distribution={summary.distribution}
              totalSrpe={summary.load.currentSrpe}
            />
          )}

          {sportProgressList.length > 0 ? (
            <SportProgressSummary
              sports={sportProgressList}
              onSportClick={(sportKey) => navigate(`/progress/sports/${sportKey}`)}
            />
          ) : data && data.sportsBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.sportsBreakdown.map((sport) => (
                <Card
                  key={sport.sportKey}
                  className="p-4 border-[#1F2937] bg-[#0D1C2D] hover:border-[#5CA9E6] cursor-pointer transition-colors rounded-2xl"
                  onClick={() => navigate(`/progress/sports/${sport.sportKey}`)}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-display text-base font-bold text-[#D4E4FA]">
                        {resolveSportName(sport.sportKey)}
                      </span>
                      <div className="flex gap-3 mt-1 font-mono text-[10px] text-[#8F9380] uppercase">
                        <span>{sport.totalSessions} sessões</span>
                        <span>{Math.round(sport.totalDurationSeconds / 60)} min</span>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            !summary && (
              <div className="flex flex-col items-center justify-center py-10 gap-3">
                <Activity className="h-7 w-7 text-[#8F9380]" />
                <p className="font-mono text-xs text-[#8F9380]">
                  Nenhum dado de progresso disponível para o período.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* ==========================================
          ABA 2: CORPO
      ========================================== */}
      {activeTab === 'body' && (
        <div className="flex flex-col gap-4">
          <MuscleFatigueTelemetry />

          <InjuryStatusCard showEmpty />

          {/* Histórico de Peso Corporal */}
          <Card className="p-4 border-[#1F2937] bg-[#0D1C2D] rounded-xl flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[4px] bg-[#5CA9E6]/10 border border-[#5CA9E6]/30 flex items-center justify-center text-[#5CA9E6] shrink-0">
                  <Scale className="h-4 w-4" />
                </div>
                <div className="flex flex-col">
                  <h2 className="font-mono text-[10px] font-bold text-[#C5C8B4] uppercase tracking-widest">
                    Histórico de Peso Corporal
                  </h2>
                  <span className="font-mono text-[10px] text-[#8F9380]">
                    Telemetria registrada na prontidão diária
                  </span>
                </div>
              </div>

              {weightHistory && weightHistory.currentWeightKg !== null && (
                <div className="flex items-baseline gap-1.5 shrink-0">
                  <span className="font-display text-xl font-bold text-[#D4E4FA]">
                    {formatWeight(weightHistory.currentWeightKg, 1)}
                  </span>
                  {weightHistory.deltaKg !== 0 && (
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        weightHistory.deltaKg <= 0 ? 'text-[#D4F684]' : 'text-[#FFB800]'
                      }`}
                    >
                      {weightHistory.deltaKg > 0 ? '+' : ''}
                      {(settings?.weightUnit === 'lb'
                        ? weightHistory.deltaKg * 2.20462262
                        : weightHistory.deltaKg
                      ).toFixed(1)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {weightHistory && weightHistory.points.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#1F2937]">
                {weightHistory.points.slice(-8).map((point) => {
                  const formattedDate = point.dateKey.includes('-')
                    ? point.dateKey.split('-').slice(1).reverse().join('/')
                    : point.dateKey;
                  return (
                    <div
                      key={point.dateKey}
                      className="px-2.5 py-2 rounded-[4px] bg-[#161C24] border border-[#1F2937] flex items-center justify-between gap-2"
                    >
                      <span className="font-mono text-[10px] text-[#8F9380]">{formattedDate}</span>
                      <span className="font-mono text-xs font-bold text-[#D4E4FA]">
                        {formatWeight(point.weightKg, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="font-mono text-[11px] text-[#8F9380] pt-2 border-t border-[#1F2937]">
                Registre o peso corporal no check-in de prontidão para acompanhar a curva.
              </p>
            )}
          </Card>

          {/* Card compacto da Avaliação Física IA */}
          <Card className="p-4 border-[#A855F7]/30 bg-[#0D1C2D] rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[4px] bg-[#A855F7]/15 border border-[#A855F7]/40 flex items-center justify-center text-[#A855F7] shrink-0">
                <ScanLine className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-display text-sm font-bold text-[#D4E4FA] uppercase tracking-wide truncate">
                  Avaliação Física IA
                </span>
                <span className="font-mono text-[10px] text-[#8F9380] truncate">
                  Simetria muscular, BF% estimado e plano para pontos fracos
                </span>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowPhysiqueModal(true)}
              className="shrink-0 border-[#A855F7]/40 hover:border-[#A855F7] text-[#D4E4FA] font-mono text-[10px] uppercase"
            >
              Avaliar
            </Button>
          </Card>

          <PhysiqueAssessmentModal
            isOpen={showPhysiqueModal}
            onClose={() => setShowPhysiqueModal(false)}
            onPlanGenerated={() => {
              setShowPhysiqueModal(false);
              navigate('/sessions?tab=strength');
            }}
          />
        </div>
      )}

      {/* ==========================================
          ABA 3: METAS
      ========================================== */}
      {activeTab === 'goals' && <GoalsPage embedded />}

      {/* ==========================================
          ABA 4: RANK (Placeholder Estruturado)
      ========================================== */}
      {activeTab === 'rank' && (
        <Card className="p-8 bg-[#0D1C2D] border-[#1F2937] rounded-xl flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#161C24] border border-[#D4F684]/30 flex items-center justify-center text-[#D4F684]">
            <Shield className="h-6 w-6" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#D4F684] px-2.5 py-0.5 rounded-full bg-[#D4F684]/10 border border-[#D4F684]/30">
            TELEMETRIA COMPETITIVA // PRÓXIMA ETAPA
          </span>
          <h2 className="font-display text-lg font-bold text-[#D4E4FA] uppercase tracking-wide">
            Ranking & Patentes Atléticas
          </h2>
          <p className="font-sans text-xs text-[#8F9380] max-w-md leading-relaxed">
            Estrutura reservada para o sistema de classificação por índice de performance,
            consistência e evolução multi-esporte.
          </p>
        </Card>
      )}
    </div>
  );
};
