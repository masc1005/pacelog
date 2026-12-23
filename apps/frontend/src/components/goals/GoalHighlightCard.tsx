import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../ui/Card';
import { GoalProgressBar } from './GoalProgressBar';
import { apiClient } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { dedupeSwrFetch, getSwrEntry, syncSwrCacheUser } from '../../lib/swrCache';
import type { GoalDTO, SportKey } from '@pacelog/shared';
import { ChevronRight, Plus } from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityChronoIcon,
  VelocityTargetIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';

const sportMeta: Record<SportKey, { name: string; color: string; icon: VelocityIconComponent }> = {
  running: { name: 'Corrida', color: '#38BDF8', icon: VELOCITY_SPORT_ICONS.running },
  football: { name: 'Futebol', color: '#34D399', icon: VELOCITY_SPORT_ICONS.football },
  futevolei: { name: 'Futevôlei', color: '#F59E0B', icon: VELOCITY_SPORT_ICONS.futevolei },
  boxing: { name: 'Boxe', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.boxing },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.jiujitsu },
  strength: { name: 'Musculação', color: '#C8FF47', icon: VELOCITY_SPORT_ICONS.strength },
  swimming: { name: 'Natação', color: '#22D3EE', icon: VELOCITY_SPORT_ICONS.swimming },
  cycling: { name: 'Ciclismo', color: '#34D399', icon: VELOCITY_SPORT_ICONS.cycling },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: VELOCITY_SPORT_ICONS.fitdance },
};

interface GoalHighlightCardProps {
  compact?: boolean;
}

const GOALS_ACTIVE_CACHE_KEY = 'goals:active';
const GOALS_STALE_MS = 30_000;

function pickHighlightGoal(goals: GoalDTO[]): GoalDTO | null {
  if (!goals || goals.length === 0) return null;
  const sorted = [...goals].sort((a, b) => {
    if (a.deadline && b.deadline) {
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    }
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return (b.progressPercent || 0) - (a.progressPercent || 0);
  });
  return sorted[0] ?? null;
}

export const GoalHighlightCard: React.FC<GoalHighlightCardProps> = ({ compact = false }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  syncSwrCacheUser(user?.id ?? null);
  const initialCache = getSwrEntry<GoalDTO[]>(GOALS_ACTIVE_CACHE_KEY, GOALS_STALE_MS);

  const [highlightGoal, setHighlightGoal] = useState<GoalDTO | null>(() =>
    initialCache ? pickHighlightGoal(initialCache.data) : null
  );
  const [isLoading, setIsLoading] = useState(!initialCache);

  useEffect(() => {
    syncSwrCacheUser(user?.id ?? null);
    const cached = getSwrEntry<GoalDTO[]>(GOALS_ACTIVE_CACHE_KEY, GOALS_STALE_MS);
    if (cached) {
      setHighlightGoal(pickHighlightGoal(cached.data));
      setIsLoading(false);
      if (cached.isFresh) return;
    }

    let cancelled = false;
    async function loadFeaturedGoal() {
      try {
        const goals = await dedupeSwrFetch<GoalDTO[]>(GOALS_ACTIVE_CACHE_KEY, () =>
          apiClient<GoalDTO[]>('/api/goals?status=active')
        );
        if (!cancelled) {
          setHighlightGoal(pickHighlightGoal(goals));
        }
      } catch {
        // Silencioso em inicialização offline
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadFeaturedGoal();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (isLoading) {
    if (compact) {
      return (
        <div className="bg-[#0E1520] border border-white/[0.06] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 animate-pulse min-w-0">
          <div className="h-3 w-16 bg-[#151E2C] rounded" />
          <div className="h-5 w-12 bg-[#151E2C] rounded" />
          <div className="h-1.5 w-full bg-[#151E2C] rounded" />
        </div>
      );
    }
    return null;
  }

  if (!highlightGoal) {
    if (compact) {
      return (
        <button
          type="button"
          onClick={() => navigate('/progress/goals/new')}
          className="bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 text-left transition-colors cursor-pointer min-w-0"
        >
          <span className="font-sans text-xs font-medium text-[#94A3B8] truncate">
            Meta Principal
          </span>
          <span className="font-mono text-base font-bold text-[#F1F5F9] leading-tight truncate">
            —
          </span>
          <span className="font-sans text-[11px] text-[#C8FF47] font-semibold inline-flex items-center gap-0.5 truncate">
            <Plus className="w-3 h-3 shrink-0" /> Definir
          </span>
        </button>
      );
    }

    return (
      <Card
        className="p-4 bg-[#0E1520] hover:bg-[#151E2C] border-white/[0.06] cursor-pointer transition-colors flex items-center justify-between"
        onClick={() => navigate('/progress/goals/new')}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center">
            <VelocityTargetIcon className="w-4 h-4" />
          </div>
          <div className="flex flex-col">
            <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
              Definir Meta Principal
            </span>
            <span className="font-sans text-xs text-[#94A3B8]">
              Estabeleça um alvo de volume, ritmo ou consistência
            </span>
          </div>
        </div>
        <span className="font-sans text-xs font-semibold text-[#C8FF47] inline-flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Criar
        </span>
      </Card>
    );
  }

  const meta = highlightGoal.sportKey ? sportMeta[highlightGoal.sportKey] : null;
  const Icon = meta ? meta.icon : VelocityTargetIcon;
  const color = '#C8FF47';
  const progressPercent = Math.min(100, Math.max(0, Math.round(highlightGoal.progressPercent || 0)));

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => navigate(`/progress/goals/${highlightGoal.id}`)}
        className="bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 text-left transition-colors cursor-pointer min-w-0"
      >
        <span className="font-sans text-xs font-medium text-[#94A3B8] truncate">
          Meta Principal
        </span>

        <span className="font-mono text-lg sm:text-xl font-bold text-[#F1F5F9] leading-none">
          {progressPercent}%
        </span>

        <div className="flex flex-col gap-1 w-full min-w-0">
          <GoalProgressBar progressPercent={progressPercent} color={color} />
        </div>
      </button>
    );
  }

  return (
    <Card
      className="p-4 gap-3 bg-[#0E1520] hover:bg-[#151E2C] border-white/[0.06] cursor-pointer transition-colors flex flex-col"
      onClick={() => navigate(`/progress/goals/${highlightGoal.id}`)}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest font-semibold">
          Meta Principal
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate('/progress?tab=goals');
          }}
          className="flex items-center gap-1 font-sans text-xs text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
        >
          <span>Ver todas</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4 text-[#C8FF47]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
              {highlightGoal.title}
            </span>
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8]">
              <span>
                {highlightGoal.currentValue} / {highlightGoal.targetValue} {highlightGoal.unit}
              </span>
              {highlightGoal.daysRemaining !== undefined && highlightGoal.daysRemaining > 0 && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-0.5">
                    <VelocityChronoIcon className="w-3 h-3" variant="mono" /> {highlightGoal.daysRemaining}d
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="font-mono text-sm font-bold text-[#C8FF47] shrink-0">
          {progressPercent}%
        </div>
      </div>

      <GoalProgressBar progressPercent={progressPercent} color={color} />
    </Card>
  );
};
