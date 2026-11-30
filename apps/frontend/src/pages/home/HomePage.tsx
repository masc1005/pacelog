import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AICoachWidget } from '../../components/ui/AICoachWidget';
import { LoadSummaryCard } from '../../components/progress/LoadSummaryCard';
import { GoalHighlightCard } from '../../components/goals/GoalHighlightCard';
import { WeeklyScheduleCard } from '../../components/schedule/WeeklyScheduleCard';
import { DailyReadinessCard } from '../../components/readiness/DailyReadinessCard';
import { Flame } from 'lucide-react';
import type { ProgressSummaryDTO, ProgressOverviewDTO, LoadSummary } from '@pacelog/shared';
import { apiClient } from '../../lib/api';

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
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [progressSummary, setProgressSummary] = useState<ProgressSummaryDTO | null>(null);
  const [overview, setOverview] = useState<ProgressOverviewDTO | null>(null);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        const [sessionsData, progressData, overviewData] = await Promise.all([
          apiClient<any[]>('/api/sessions?limit=20').catch(() => []),
          apiClient<ProgressSummaryDTO>('/api/progress/summary?weekOffset=0').catch(() => null),
          apiClient<ProgressOverviewDTO>('/api/progress/overview').catch(() => null),
        ]);

        if (sessionsData && Array.isArray(sessionsData)) setSessions(sessionsData);
        if (progressData) setProgressSummary(progressData);
        if (overviewData) setOverview(overviewData);
      } catch {
        // Silencioso em caso de inicialização offline
      } finally {
        setIsLoading(false);
      }
    }
    loadDashboardData();
  }, []);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3.5 max-w-3xl mx-auto w-full animate-pulse">
        <div className="h-12 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
        <div className="h-24 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
        <div className="grid grid-cols-3 gap-2.5">
          <div className="h-20 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
          <div className="h-20 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
          <div className="h-20 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
        </div>
        <div className="h-10 bg-[#0D1C2D] rounded-xl border border-[#1F2937]" />
      </div>
    );
  }

  const streakDays = overview?.totalActiveDaysStreak ?? 0;

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4 font-sans text-[#D4E4FA] max-w-3xl mx-auto w-full">
      {/* Sub-header enxuto do atleta */}
      <div className="flex items-center justify-between border-b border-[#1F2937] pb-2">
        <span className="font-mono text-[11px] text-[#C5C8B4] uppercase tracking-widest flex items-center gap-2 truncate">
          <span className="w-1.5 h-1.5 bg-[#D4F684] rounded-full shrink-0" />
          ATLETA // {user?.name || 'SESSÃO PRINCIPAL'}
        </span>
      </div>

      {/* 1. Pílula de prontidão (com micro-indicador se houver lesão ativa) */}
      <DailyReadinessCard compact />

      {/* 2. Card único do treino de hoje */}
      <WeeklyScheduleCard recentSessions={sessions} compact />

      {/* 3. Linha de 3 minicards: Carga semanal | Streak | Meta principal */}
      <section aria-label="Resumo rápido" className="grid grid-cols-3 gap-2 sm:gap-3">
        <LoadSummaryCard load={progressSummary?.load ?? FALLBACK_LOAD} compact />

        <button
          type="button"
          onClick={() => navigate('/progress')}
          className="bg-[#0D1C2D] border border-[#1F2937] hover:border-[#D4F684]/40 rounded-xl p-3 flex flex-col justify-between gap-1.5 text-left transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-1 min-w-0 w-full">
            <span className="font-mono text-[9px] sm:text-[10px] text-[#8F9380] uppercase tracking-wider truncate">
              Streak
            </span>
            <Flame className="w-3 h-3 text-[#FF6B35] shrink-0" />
          </div>

          <div className="flex items-baseline gap-1 min-w-0">
            <span className="font-display text-lg sm:text-2xl font-bold text-[#D4E4FA] leading-none">
              {streakDays}
            </span>
            <span className="font-mono text-[9px] text-[#8F9380] shrink-0">
              {streakDays === 1 ? 'dia' : 'dias'}
            </span>
          </div>

          <span className="font-mono text-[10px] text-[#D4F684] truncate">
            {streakDays > 0 ? 'Sequência ativa' : 'Iniciar sequência'}
          </span>
        </button>

        <GoalHighlightCard compact />
      </section>

      {/* 4. Coach IA recolhido em 1 linha */}
      <AICoachWidget compact />
    </div>
  );
};
