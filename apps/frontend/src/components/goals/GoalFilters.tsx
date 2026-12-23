import React, { useMemo } from 'react';
import { SPORT_KEYS, type SportKey } from '@pacelog/shared';
import { useSettings } from '../../hooks/useSettings';
import { Layers } from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityRunningIcon,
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

export type GoalStatusFilter = 'all' | 'active' | 'paused' | 'completed';

interface GoalFiltersProps {
  statusFilter: GoalStatusFilter;
  onStatusChange: (status: GoalStatusFilter) => void;
  sportFilter: SportKey | 'all';
  onSportChange: (sport: SportKey | 'all') => void;
  counts: {
    all: number;
    active: number;
    paused: number;
    completed: number;
  };
}

export const GoalFilters: React.FC<GoalFiltersProps> = ({
  statusFilter,
  onStatusChange,
  sportFilter,
  onSportChange,
  counts,
}) => {
  const { userSports } = useSettings();

  const statusTabs: Array<{ id: GoalStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'Todas', count: counts.all },
    { id: 'active', label: 'Ativas', count: counts.active },
    { id: 'paused', label: 'Pausadas', count: counts.paused },
    { id: 'completed', label: 'Concluídas', count: counts.completed },
  ];

  const sportFilterKeys = useMemo(() => {
    const keys = new Set<string>(SPORT_KEYS);
    for (const s of userSports) {
      if (s.isActive) keys.add(s.sportKey);
    }
    return Array.from(keys);
  }, [userSports]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-0.5">
        {statusTabs.map((tab) => {
          const isSelected = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusChange(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full font-sans text-xs font-semibold transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#C8FF47] text-[#070B11]'
                  : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[10px] ${
                  isSelected ? 'text-[#070B11]/75' : 'text-[#64748B]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-0.5">
        <button
          type="button"
          onClick={() => onSportChange('all')}
          className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full font-sans text-xs font-medium transition-all cursor-pointer ${
            sportFilter === 'all'
              ? 'bg-[#1C2738] text-[#F1F5F9] ring-1 ring-[#C8FF47]/50'
              : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Todas</span>
        </button>

        {sportFilterKeys.map((key) => {
          const base = sportMeta[key];
          const found = userSports.find((s) => s.sportKey === key);
          const name = found?.displayName || base?.name || key;
          const Icon = base?.icon || VelocityRunningIcon;
          const isSelected = sportFilter === key;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSportChange(isSelected ? 'all' : (key as SportKey))}
              className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full font-sans text-xs font-medium transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#1C2738] text-[#F1F5F9] ring-1 ring-[#C8FF47]/50'
                  : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" variant={isSelected ? 'velocity' : 'mono'} />
              <span>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
