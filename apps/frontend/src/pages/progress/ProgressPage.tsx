import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import {
  AlertTriangle,
  ScanLine,
} from 'lucide-react';
import {
  VelocityAiIcon,
  VelocityHeartIcon,
  VelocityProgressIcon,
  VelocityRunningIcon,
  VelocityScaleIcon,
  VelocityTargetIcon,
  VelocityTrophyIcon,
  type VelocityIconComponent,
} from '../../components/brand/BrandIcons';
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
import { useAuth } from '../../contexts/AuthContext';
import { dedupeSwrFetch, getSwrEntry, syncSwrCacheUser } from '../../lib/swrCache';
import { LoadSummaryCard } from '../../components/progress/LoadSummaryCard';
import { SportDistributionCard } from '../../components/progress/SportDistributionCard';
import { SportProgressSummary } from '../../components/progress/SportProgressSummary';
import { WeekNavigator } from '../../components/progress/WeekNavigator';
import { MuscleFatigueTelemetry } from '../../components/progress/MuscleFatigueTelemetry';
import { AIProgressInsight } from '../../components/ui/AIProgressInsight';
import { InjuryStatusCard } from '../../features/injuries/components/InjuryStatusCard';
import { PhysiqueAssessmentModal } from '../../features/physique/components/PhysiqueAssessmentModal';
import { RankingTabView } from '../../features/ranking/components/RankingTabView';
import { GoalsPage } from '../goals/GoalsPage';

type ProgressSubTab = 'general' | 'body' | 'goals' | 'rank';

type WeightHistory = {
  points: Array<{ dateKey: string; weightKg: number }>;
  currentWeightKg: number | null;
  deltaKg: number;
};

const TABS: { key: ProgressSubTab; label: string; icon: VelocityIconComponent }[] = [
  { key: 'general', label: 'Geral', icon: VelocityProgressIcon },
  { key: 'body', label: 'Corpo', icon: VelocityHeartIcon },
  { key: 'goals', label: 'Metas', icon: VelocityTargetIcon },
  { key: 'rank', label: 'Rank', icon: VelocityTrophyIcon },
];

function parseTabParam(raw: string | null): ProgressSubTab {
  if (raw === 'body' || raw === 'goals' || raw === 'rank') return raw;
  return 'general';
}

export const ProgressPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTabParam(searchParams.get('tab'));

  const { user } = useAuth();
  const { settings, userSports, formatWeight } = useSettings();
  syncSwrCacheUser(user?.id ?? null);

  interface ProgressGeneralCachePayload {
    overview: ProgressOverviewDTO | null;
    summary: ProgressSummaryDTO | null;
    weightHistory: WeightHistory | null;
    deloadNeed: { needed: boolean; reasons: string[] } | null;
    sportProgressList: SportProgressV2[];
  }

  const PROGRESS_CACHE_KEY = 'progress:general';
  const PROGRESS_STALE_MS = 30_000;
  const initialCache = getSwrEntry<ProgressGeneralCachePayload>(
    PROGRESS_CACHE_KEY,
    PROGRESS_STALE_MS
  );

  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [isWeekLoading, setIsWeekLoading] = useState<boolean>(false);
  const [showPhysiqueModal, setShowPhysiqueModal] = useState(false);

  const [data, setData] = useState<ProgressOverviewDTO | null>(initialCache?.data.overview ?? null);
  const [summary, setSummary] = useState<ProgressSummaryDTO | null>(
    initialCache?.data.summary ?? null
  );
  const [sportProgressList, setSportProgressList] = useState<SportProgressV2[]>(
    initialCache?.data.sportProgressList ?? []
  );
  const [weightHistory, setWeightHistory] = useState<WeightHistory | null>(
    initialCache?.data.weightHistory ?? null
  );
  const [deloadNeed, setDeloadNeed] = useState<{ needed: boolean; reasons: string[] } | null>(
    initialCache?.data.deloadNeed ?? null
  );
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState<string | null>(null);

  const handleSelectTab = (tab: ProgressSubTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'general') {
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
    // Evita disparar 10+ requests de telemetria quando o usuário abre direto a aba de Patamar / Ranking
    if (activeTab !== 'general') return;

    syncSwrCacheUser(user?.id ?? null);
    const cached = getSwrEntry<ProgressGeneralCachePayload>(PROGRESS_CACHE_KEY, PROGRESS_STALE_MS);
    if (cached) {
      setData(cached.data.overview);
      setSummary(cached.data.summary);
      setWeightHistory(cached.data.weightHistory);
      setDeloadNeed(cached.data.deloadNeed);
      setSportProgressList(cached.data.sportProgressList);
      setLoading(false);
      if (cached.isFresh) return;
    }

    let cancelled = false;
    async function fetchData() {
      try {
        const fresh = await dedupeSwrFetch<ProgressGeneralCachePayload>(
          PROGRESS_CACHE_KEY,
          async () => {
            const [overviewData, summaryData, compData, weightData, deloadData] =
              await Promise.all([
                apiClient<ProgressOverviewDTO>('/api/progress/overview').catch(() => null),
                apiClient<ProgressSummaryDTO>('/api/progress/summary?weekOffset=0').catch(
                  () => null
                ),
                apiClient<ProgressComparisonDTO>('/api/progress/comparison?period=30').catch(
                  () => null
                ),
                apiClient<WeightHistory>('/api/progress/weight-history').catch(() => null),
                apiClient<{ needed: boolean; reasons: string[] }>('/api/progress/deload').catch(
                  () => null
                ),
              ]);

            const sportKeysSet = new Set<SportKey>();
            summaryData?.distribution?.forEach((d) => sportKeysSet.add(d.sportKey));
            overviewData?.sportsBreakdown?.forEach((s) => sportKeysSet.add(s.sportKey));
            compData?.sports?.forEach((s) => sportKeysSet.add(s.sportKey));

            let loadedSports: SportProgressV2[] = [];
            if (sportKeysSet.size > 0) {
              const results = await Promise.allSettled(
                Array.from(sportKeysSet).map((key) =>
                  apiClient<ProgressBySportDTO>(`/api/progress/by-sport/${key}`)
                )
              );
              loadedSports = results
                .filter(
                  (r): r is PromiseFulfilledResult<ProgressBySportDTO> =>
                    r.status === 'fulfilled' && Boolean(r.value)
                )
                .map((r) => r.value)
                .sort((a, b) => b.sessionsCount - a.sessionsCount);
            }

            return {
              overview: overviewData ?? null,
              summary: summaryData ?? null,
              weightHistory: weightData ?? null,
              deloadNeed: deloadData ?? null,
              sportProgressList: loadedSports,
            };
          }
        );

        if (!cancelled) {
          if (fresh.overview) setData(fresh.overview);
          if (fresh.summary) setSummary(fresh.summary);
          if (fresh.weightHistory) setWeightHistory(fresh.weightHistory);
          if (fresh.deloadNeed) setDeloadNeed(fresh.deloadNeed);
          setSportProgressList(fresh.sportProgressList);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Erro ao carregar telemetria');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => {
      cancelled = true;
    };
  }, [activeTab, user?.id]);

  if (loading && activeTab === 'general') {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#C8FF47]" />
      </div>
    );
  }

  if (error && !data && !summary && activeTab === 'general') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
        <AlertTriangle className="h-10 w-10 text-[#FF6B4A]" />
        <p className="font-sans text-sm text-[#94A3B8]">{error || 'Dados indisponíveis'}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 font-sans max-w-4xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] tracking-tight">
          Progresso
        </h1>
      </div>

      {/* Controle Segmentado (4 visões: Geral | Corpo | Metas | Rank) */}
      <div
        role="tablist"
        aria-label="Seções de progresso"
        className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#0E1520] border border-white/[0.06]"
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
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-sans font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#C8FF47] text-[#070B11] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Icon
                className="h-3.5 w-3.5 shrink-0"
                variant={active ? 'mono' : 'velocity'}
                aria-hidden="true"
              />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==========================================
          ABA 1: GERAL
      ========================================== */}
      {activeTab === 'general' && (
        <div className="flex flex-col gap-4">
          <WeekNavigator
            weekOffset={weekOffset}
            periodLabel={summary?.period?.label}
            onPrevWeek={handlePrevWeek}
            onNextWeek={handleNextWeek}
            onResetWeek={handleResetWeek}
            isLoading={isWeekLoading}
          />

          <AIProgressInsight showHistoryLink />

          {summary && (
            <LoadSummaryCard load={summary.load} deloadNeed={deloadNeed ?? undefined} />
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
                  className="p-4 border-white/[0.06] bg-[#0E1520] hover:bg-[#151E2C] cursor-pointer transition-colors rounded-2xl"
                  onClick={() => navigate(`/progress/sports/${sport.sportKey}`)}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-sans text-base font-bold text-[#F1F5F9]">
                        {resolveSportName(sport.sportKey)}
                      </span>
                      <div className="flex gap-3 mt-1 font-mono text-[11px] text-[#94A3B8]">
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
              <div className="flex flex-col items-center justify-center py-10 gap-2.5">
                <VelocityRunningIcon className="h-7 w-7" />
                <p className="font-sans text-xs text-[#94A3B8]">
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
          <Card className="p-5 border-white/[0.06] bg-[#0E1520] rounded-2xl flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center shrink-0">
                  <VelocityScaleIcon className="h-4 w-4" />
                </div>
                <div className="flex flex-col">
                  <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">
                    Peso Corporal
                  </h2>
                  <span className="font-sans text-xs text-[#64748B]">
                    Registrado no check-in de prontidão diária
                  </span>
                </div>
              </div>

              {weightHistory && weightHistory.currentWeightKg !== null && (
                <div className="flex items-baseline gap-1.5 shrink-0">
                  <span className="font-mono text-xl font-bold text-[#F1F5F9]">
                    {formatWeight(weightHistory.currentWeightKg, 1)}
                  </span>
                  {weightHistory.deltaKg !== 0 && (
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        weightHistory.deltaKg <= 0 ? 'text-[#34D399]' : 'text-[#F59E0B]'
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {weightHistory.points.slice(-8).map((point) => {
                  const formattedDate = point.dateKey.includes('-')
                    ? point.dateKey.split('-').slice(1).reverse().join('/')
                    : point.dateKey;
                  return (
                    <div
                      key={point.dateKey}
                      className="px-3 py-2 rounded-xl bg-[#151E2C] flex items-center justify-between gap-2"
                    >
                      <span className="font-mono text-[11px] text-[#94A3B8]">{formattedDate}</span>
                      <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                        {formatWeight(point.weightKg, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="font-sans text-xs text-[#64748B]">
                Registre o peso corporal na prontidão diária para acompanhar sua curva.
              </p>
            )}
          </Card>

          {/* Card da Avaliação Física IA (5 poses) — cor exclusiva #9B7BFF */}
          <Card className="p-4 sm:p-5 border-[#9B7BFF]/25 bg-[#0E1520] rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#9B7BFF]/15 flex items-center justify-center text-[#9B7BFF] shrink-0">
                <ScanLine className="h-5 w-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                  Avaliação Física IA (5 poses)
                </span>
                <span className="font-sans text-xs text-[#94A3B8]">
                  Simetria muscular, BF% estimado e plano de correção
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPhysiqueModal(true)}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-[#9B7BFF]/15 hover:bg-[#9B7BFF]/25 text-[#9B7BFF] font-sans text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <VelocityAiIcon className="h-3.5 w-3.5" />
              <span>Avaliar</span>
            </button>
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
      {activeTab === 'goals' && <GoalsPage />}

      {/* ==========================================
          ABA 4: RANK
      ========================================== */}
      {activeTab === 'rank' && <RankingTabView />}
    </div>
  );
};
