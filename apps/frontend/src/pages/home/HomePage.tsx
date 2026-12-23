import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AICoachWidget } from '../../components/ui/AICoachWidget';
import { LoadSummaryCard } from '../../components/progress/LoadSummaryCard';
import { GoalHighlightCard } from '../../components/goals/GoalHighlightCard';
import { WeeklyScheduleCard } from '../../components/schedule/WeeklyScheduleCard';
import { DailyReadinessCard } from '../../components/readiness/DailyReadinessCard';
import { BossHomeStrip } from '../../features/ranking/components/BossHomeStrip';
import { useRankingSummary } from '../../features/ranking/hooks/useRankingSummary';
import { ChevronRight } from 'lucide-react';
import { VelocityChronoIcon, VelocityFlameIcon } from '../../components/brand/BrandIcons';
import type { ProgressSummaryDTO, ProgressOverviewDTO, LoadSummary } from '@pacelog/shared';
import { apiClient } from '../../lib/api';
import { SPORT_LABELS, formatDuration } from '../../lib/utils';
import { useSettings } from '../../hooks/useSettings';
import { useAuth } from '../../contexts/AuthContext';
import { dedupeSwrFetch, getSwrEntry, syncSwrCacheUser } from '../../lib/swrCache';

interface HomeDashboardCachePayload {
  sessions: any[];
  progressSummary: ProgressSummaryDTO | null;
  overview: ProgressOverviewDTO | null;
}

const HOME_CACHE_KEY = 'home:dashboard';
const HOME_STALE_MS = 30_000;

const FALLBACK_LOAD: LoadSummary = {
  currentSrpe: 0,
  baselineSrpe: 0,
  variationPercent: 0,
  windowLabel: '4 semanas',
  status: 'insufficient_data',
  statusLabel: 'Dados insuficientes',
  statusMessage: 'Sem dados recentes',
  confidence: 'low',
  unit: 'AU',
  disclaimer: '',
};

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { userSports } = useSettings();
  const { ranking } = useRankingSummary({ revalidateOnMount: true });
  syncSwrCacheUser(user?.id ?? null);
  const initialCache = getSwrEntry<HomeDashboardCachePayload>(HOME_CACHE_KEY, HOME_STALE_MS);

  const [sessions, setSessions] = useState<any[]>(initialCache?.data.sessions ?? []);
  const [isLoading, setIsLoading] = useState(!initialCache);
  const [progressSummary, setProgressSummary] = useState<ProgressSummaryDTO | null>(
    initialCache?.data.progressSummary ?? null
  );
  const [overview, setOverview] = useState<ProgressOverviewDTO | null>(
    initialCache?.data.overview ?? null
  );

  useEffect(() => {
    syncSwrCacheUser(user?.id ?? null);
    const cached = getSwrEntry<HomeDashboardCachePayload>(HOME_CACHE_KEY, HOME_STALE_MS);
    if (cached) {
      setSessions(cached.data.sessions);
      setProgressSummary(cached.data.progressSummary);
      setOverview(cached.data.overview);
      setIsLoading(false);
      if (cached.isFresh) return;
    }

    let cancelled = false;
    async function loadDashboardData() {
      try {
        const fresh = await dedupeSwrFetch<HomeDashboardCachePayload>(HOME_CACHE_KEY, async () => {
          const [sessionsData, progressData, overviewData] = await Promise.all([
            apiClient<any[]>('/api/sessions?limit=20').catch(() => []),
            apiClient<ProgressSummaryDTO>('/api/progress/summary?weekOffset=0').catch(() => null),
            apiClient<ProgressOverviewDTO>('/api/progress/overview').catch(() => null),
          ]);
          return {
            sessions: Array.isArray(sessionsData) ? sessionsData : [],
            progressSummary: progressData ?? null,
            overview: overviewData ?? null,
          };
        });

        if (!cancelled) {
          setSessions(fresh.sessions);
          if (fresh.progressSummary) setProgressSummary(fresh.progressSummary);
          if (fresh.overview) setOverview(fresh.overview);
        }
      } catch {
        // Silencioso em inicialização offline
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadDashboardData();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3.5 max-w-3xl mx-auto w-full animate-pulse">
        <div className="h-12 bg-[#0E1520] rounded-2xl" />
        <div className="h-20 bg-[#0E1520] rounded-2xl" />
        <div className="h-36 bg-[#0E1520] rounded-2xl" />
        <div className="grid grid-cols-3 gap-2.5">
          <div className="h-24 bg-[#0E1520] rounded-2xl" />
          <div className="h-24 bg-[#0E1520] rounded-2xl" />
          <div className="h-24 bg-[#0E1520] rounded-2xl" />
        </div>
        <div className="h-11 bg-[#0E1520] rounded-2xl" />
      </div>
    );
  }

  const streakDays = overview?.totalActiveDaysStreak ?? 0;
  const lastSession = sessions[0] ?? null;
  const lastSportName = lastSession
    ? userSports.find((s) => s.sportKey === lastSession.sportKey)?.displayName ||
      SPORT_LABELS[lastSession.sportKey] ||
      lastSession.sportKey
    : '';

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4 font-sans text-[#F1F5F9] max-w-3xl mx-auto w-full">
      {/* 1. Topo: Pílula compacta de Prontidão (score% • sono • peso) + micro-badge coral de dor/lesão ativa */}
      <DailyReadinessCard compact />

      {/* 2. Coach IA logo abaixo de Prontidão e Lesão, acima de todos os demais widgets */}
      <AICoachWidget compact />

      {/* 2.5. Modo Alerta do Guardião no topo apenas quando 100% do XP está bloqueado */}
      {ranking?.overall.isPromotionLocked && (
        <BossHomeStrip
          boss={ranking.activeBoss ?? null}
          bossStatus={ranking.bossStatus}
          isPromotionLocked
          bankedXp={ranking.bankedXp ?? ranking.overall.bankedXp ?? 0}
          targetLevel={ranking.overall.nextTier?.level}
        />
      )}

      {/* 3. Card Unificado: Agenda da Semana + Dropdown animado do Treino de Hoje / Dia Selecionado */}
      <WeeklyScheduleCard recentSessions={sessions} compact />

      {/* 4. Linha de 3 Minicards Tonais: Carga Sem. | Ofensiva | Meta Principal */}
      <section aria-label="Resumo rápido" className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <LoadSummaryCard load={progressSummary?.load ?? FALLBACK_LOAD} compact />

        <button
          type="button"
          onClick={() => navigate('/progress')}
          className="bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 text-left transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-1 min-w-0 w-full">
            <span className="font-sans text-xs font-medium text-[#94A3B8] truncate">
              Ofensiva
            </span>
            <VelocityFlameIcon
              className={`w-4 h-4 shrink-0 ${
                streakDays > 0 ? '' : 'text-[#64748B]'
              }`}
              variant={streakDays > 0 ? 'velocity' : 'mono'}
            />
          </div>

          <div className="flex items-baseline gap-1 min-w-0">
            <span className="font-mono text-lg sm:text-xl font-bold text-[#F1F5F9] leading-none">
              {streakDays}
            </span>
            <span className="font-mono text-[10px] text-[#64748B] shrink-0">
              {streakDays === 1 ? 'dia' : 'dias'}
            </span>
          </div>

          <span
            className={`font-mono text-[10px] truncate ${
              streakDays > 0 ? 'text-[#34D399]' : 'text-[#64748B]'
            }`}
          >
            {streakDays > 0 ? 'Sequência ativa' : 'Sem sequência'}
          </span>
        </button>

        <GoalHighlightCard compact />
      </section>

      {/* 4.5. Strip compacto de 2 linhas do Guardião enquanto XP < 100% e Boss ativo */}
      {!ranking?.overall.isPromotionLocked && ranking?.activeBoss && (
        <BossHomeStrip
          boss={ranking.activeBoss}
          bossStatus={ranking.bossStatus}
          isPromotionLocked={false}
        />
      )}

      {/* 5. Resumo discreto da última sessão no rodapé */}
      {lastSession && (
        <button
          type="button"
          onClick={() =>
            navigate(
              lastSession.sportKey === 'strength'
                ? `/strength/sessions/${lastSession.id}`
                : `/sessions/${lastSession.id}`
            )
          }
          className="px-4 py-3 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] shrink-0">
              Última sessão
            </span>
            <span className="font-sans text-xs font-semibold text-[#F1F5F9] truncate">
              {lastSportName}
            </span>
            <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
              {new Date(lastSession.startedAt).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
              })}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
              <VelocityChronoIcon className="h-3.5 w-3.5 text-[#64748B]" variant="mono" />
              {formatDuration(lastSession.durationSeconds || 0)}
            </span>
            {lastSession.rpe != null && (
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#151E2C] text-[#94A3B8]">
                RPE {lastSession.rpe}
              </span>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
          </div>
        </button>
      )}
    </div>
  );
};
