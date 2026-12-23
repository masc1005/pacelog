import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { GoalProgressBar } from './GoalProgressBar';
import { useSettings } from '../../hooks/useSettings';
import type { GoalDTO } from '@pacelog/shared';
import {
  CheckCircle2,
  PauseCircle,
  AlertCircle,
} from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityChronoIcon,
  VelocityRunningIcon,
  VelocityTargetIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';

const sportMeta: Record<string, { name: string; color: string; icon: VelocityIconComponent }> = {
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

interface GoalCardProps {
  goal: GoalDTO;
}

export const GoalCard: React.FC<GoalCardProps> = ({ goal }) => {
  const navigate = useNavigate();
  const { userSports } = useSettings();
  const meta = goal.sportKey ? sportMeta[goal.sportKey] : null;
  const customSport = goal.sportKey ? userSports.find((s) => s.sportKey === goal.sportKey) : null;
  const sportName = goal.sportKey
    ? customSport?.displayName || meta?.name || goal.sportKey
    : 'Geral';
  const Icon = meta ? meta.icon : goal.sportKey ? VelocityRunningIcon : VelocityTargetIcon;
  const barColor =
    goal.status === 'completed' || goal.status === 'achieved' || (goal.progressPercent || 0) >= 100
      ? '#34D399'
      : '#C8FF47';

  const progressPercent = Math.min(100, Math.max(0, Math.round(goal.progressPercent || 0)));
  const isCompleted =
    goal.status === 'completed' || goal.status === 'achieved' || progressPercent >= 100;
  const isPaused = goal.status === 'paused';
  const isExpired = goal.status === 'expired';

  const formatValue = (val: number) => {
    if (goal.metricType === 'average_pace_seconds_per_km') {
      const min = Math.floor(val / 60);
      const sec = Math.round(val % 60);
      return `${min}:${sec.toString().padStart(2, '0')}`;
    }
    return val;
  };

  return (
    <Card
      variant="simple"
      className="p-4 flex flex-col gap-2.5 bg-[#0E1520] hover:bg-[#151E2C] border-white/[0.06] cursor-pointer transition-colors rounded-2xl"
      onClick={() => navigate(`/progress/goals/${goal.id}`)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
          <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider truncate">
            {sportName}
            {goal.period
              ? ` • ${
                  goal.period === 'weekly'
                    ? 'Semanal'
                    : goal.period === 'monthly'
                      ? 'Mensal'
                      : 'Custom'
                }`
              : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {goal.daysRemaining !== undefined && goal.daysRemaining > 0 && !isCompleted && (
            <span className="font-mono text-[10px] text-[#94A3B8] inline-flex items-center gap-0.5">
              <VelocityChronoIcon className="w-3 h-3" variant="mono" />
              {goal.daysRemaining}d
            </span>
          )}
          {isCompleted ? (
            <Badge variant="emerald" size="sm">
              <CheckCircle2 className="w-2.5 h-2.5" /> Concluída
            </Badge>
          ) : isPaused ? (
            <Badge variant="neutral" size="sm">
              <PauseCircle className="w-2.5 h-2.5" /> Pausada
            </Badge>
          ) : isExpired ? (
            <Badge variant="coral" size="sm">
              <AlertCircle className="w-2.5 h-2.5" /> Expirada
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Título, meta e percentual alinhados */}
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-sans font-semibold text-sm text-[#F1F5F9] truncate flex-1 min-w-0">
          {goal.title}
        </span>

        <div className="flex items-baseline gap-2 shrink-0">
          <span className="font-mono text-xs text-[#94A3B8]">
            {formatValue(goal.currentValue)}/{formatValue(goal.targetValue)} {goal.unit}
          </span>
          <span
            className="font-mono text-xs font-bold"
            style={{ color: barColor }}
          >
            {progressPercent}%
          </span>
        </div>
      </div>

      <GoalProgressBar progressPercent={progressPercent} color={barColor} />
    </Card>
  );
};
