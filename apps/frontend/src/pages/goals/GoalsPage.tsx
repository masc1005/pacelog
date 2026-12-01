import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { GoalCard } from '../../components/goals/GoalCard';
import { GoalFilters, type GoalStatusFilter } from '../../components/goals/GoalFilters';
import { EmptyGoals } from '../../components/goals/EmptyGoals';
import { apiClient } from '../../lib/api';
import type { GoalDTO, SportKey } from '@pacelog/shared';
import { Plus, Target, CheckCircle2, TrendingUp } from 'lucide-react';

interface GoalsPageProps {
  embedded?: boolean;
}

export const GoalsPage: React.FC<GoalsPageProps> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const [goals, setGoals] = useState<GoalDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<GoalStatusFilter>('active');
  const [sportFilter, setSportFilter] = useState<SportKey | 'all'>('all');

  const loadGoals = async () => {
    try {
      const data = await apiClient<GoalDTO[]>('/api/goals');
      setGoals(data);
    } catch (err) {
      console.error('Erro ao carregar metas:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadGoals();
  }, []);

  const counts = useMemo(() => {
    const active = goals.filter(
      (g) => g.status === 'active' && (g.progressPercent || 0) < 100
    ).length;
    const paused = goals.filter((g) => g.status === 'paused').length;
    const completed = goals.filter(
      (g) => g.status === 'completed' || g.status === 'achieved' || (g.progressPercent || 0) >= 100
    ).length;
    return {
      all: goals.length,
      active,
      paused,
      completed,
    };
  }, [goals]);

  const filteredGoals = useMemo(() => {
    return goals.filter((goal) => {
      if (statusFilter === 'active') {
        if (goal.status !== 'active' || (goal.progressPercent || 0) >= 100) return false;
      } else if (statusFilter === 'paused') {
        if (goal.status !== 'paused') return false;
      } else if (statusFilter === 'completed') {
        if (
          goal.status !== 'completed' &&
          goal.status !== 'achieved' &&
          (goal.progressPercent || 0) < 100
        )
          return false;
      }

      if (sportFilter !== 'all') {
        if (goal.sportKey !== sportFilter) return false;
      }

      return true;
    });
  }, [goals, statusFilter, sportFilter]);

  return (
    <div
      className={`flex flex-col gap-4 font-sans ${
        embedded ? 'w-full' : 'max-w-5xl mx-auto w-full'
      }`}
    >
      {!embedded ? (
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#C8FF47]" />
            <h1 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9]">Metas</h1>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/progress/goals/new')}
            leftIcon={<Plus className="h-4 w-4" />}
            className="shrink-0"
          >
            Nova Meta
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 font-mono text-[11px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#C8FF47]" />
              <strong className="text-[#F1F5F9]">{counts.active}</strong> ativas
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
              <strong className="text-[#34D399]">{counts.completed}</strong> concluídas
            </span>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/progress/goals/new')}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            className="shrink-0"
          >
            Nova Meta
          </Button>
        </div>
      )}

      <GoalFilters
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sportFilter={sportFilter}
        onSportChange={setSportFilter}
        counts={counts}
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 bg-[#0E1520] rounded-2xl" />
          ))}
        </div>
      ) : goals.length === 0 ? (
        <EmptyGoals variant="no-goals" />
      ) : filteredGoals.length === 0 ? (
        <EmptyGoals
          variant="no-results"
          onResetFilters={() => {
            setStatusFilter('all');
            setSportFilter('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredGoals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} />
          ))}
        </div>
      )}
    </div>
  );
};
