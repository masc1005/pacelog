import {
  Activity,
  Bike,
  Dumbbell,
  Flame,
  Music,
  Shield,
  Sun,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { SportKey, UserSportDTO } from '@pacelog/shared';

export type SportBadgeVariant = 'cyan' | 'amber' | 'crimson' | 'purple' | 'green' | 'blue';

export interface SportMetaItem {
  name: string;
  color: string;
  icon: LucideIcon;
  badge: SportBadgeVariant;
}

export const SPORT_META: Record<SportKey, SportMetaItem> = {
  running: { name: 'Corrida', color: '#5CA9E6', icon: Activity, badge: 'cyan' },
  football: { name: 'Futebol', color: '#C8FF47', icon: Flame, badge: 'green' },
  futevolei: { name: 'Futevôlei', color: '#FFB800', icon: Sun, badge: 'amber' },
  boxing: { name: 'Boxe', color: '#FF6B35', icon: Zap, badge: 'crimson' },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#E11D48', icon: Shield, badge: 'crimson' },
  strength: { name: 'Musculação', color: '#9B7BFF', icon: Dumbbell, badge: 'purple' },
  swimming: { name: 'Natação', color: '#38BDF8', icon: Waves, badge: 'blue' },
  cycling: { name: 'Ciclismo', color: '#10B981', icon: Bike, badge: 'green' },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: Music, badge: 'purple' },
};

const DEFAULT_SPORT_META: SportMetaItem = {
  name: 'Treino',
  color: '#38BDF8',
  icon: Activity,
  badge: 'cyan',
};

export function getSportMeta(
  sportKey: string,
  userSports?: UserSportDTO[]
): SportMetaItem {
  const base = SPORT_META[sportKey as SportKey];
  const custom = userSports?.find((s) => s.sportKey === sportKey);
  return {
    name: custom?.displayName || base?.name || sportKey || DEFAULT_SPORT_META.name,
    color: custom?.color || base?.color || DEFAULT_SPORT_META.color,
    icon: base?.icon || DEFAULT_SPORT_META.icon,
    badge: base?.badge || DEFAULT_SPORT_META.badge,
  };
}
