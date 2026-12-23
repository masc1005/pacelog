import type { SportKey, UserSportDTO } from '@pacelog/shared';
import {
  VELOCITY_SPORT_ICONS,
  VelocityRunningIcon,
  type VelocityIconComponent,
} from '../components/brand/BrandIcons';

export type SportBadgeVariant = 'cyan' | 'amber' | 'crimson' | 'purple' | 'green' | 'blue';

export interface SportMetaItem {
  name: string;
  color: string;
  icon: VelocityIconComponent;
  badge: SportBadgeVariant;
}

export const SPORT_META: Record<SportKey, SportMetaItem> = {
  running: { name: 'Corrida', color: '#5CA9E6', icon: VELOCITY_SPORT_ICONS.running, badge: 'cyan' },
  football: { name: 'Futebol', color: '#C8FF47', icon: VELOCITY_SPORT_ICONS.football, badge: 'green' },
  futevolei: { name: 'Futevôlei', color: '#FFB800', icon: VELOCITY_SPORT_ICONS.futevolei, badge: 'amber' },
  boxing: { name: 'Boxe', color: '#FF6B35', icon: VELOCITY_SPORT_ICONS.boxing, badge: 'crimson' },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#E11D48', icon: VELOCITY_SPORT_ICONS.jiujitsu, badge: 'crimson' },
  strength: { name: 'Musculação', color: '#9B7BFF', icon: VELOCITY_SPORT_ICONS.strength, badge: 'purple' },
  swimming: { name: 'Natação', color: '#38BDF8', icon: VELOCITY_SPORT_ICONS.swimming, badge: 'blue' },
  cycling: { name: 'Ciclismo', color: '#10B981', icon: VELOCITY_SPORT_ICONS.cycling, badge: 'green' },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: VELOCITY_SPORT_ICONS.fitdance, badge: 'purple' },
};

const DEFAULT_SPORT_META: SportMetaItem = {
  name: 'Treino',
  color: '#38BDF8',
  icon: VelocityRunningIcon,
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
