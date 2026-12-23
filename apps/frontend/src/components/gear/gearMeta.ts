import { GEAR_CATEGORY_META, type GearCategory } from '@pacelog/shared';
import {
  VelocityBoxingIcon,
  VelocityCyclingIcon,
  VelocityJiuJitsuIcon,
  VelocityRashguardIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';

export interface GearVisualMeta {
  category: GearCategory;
  label: string;
  singular: string;
  icon: VelocityIconComponent;
  color: string;
  bgColor: string;
}

export const GEAR_VISUAL_META: Record<GearCategory, GearVisualMeta> = {
  running_shoe: {
    category: 'running_shoe',
    label: GEAR_CATEGORY_META.running_shoe.label,
    singular: GEAR_CATEGORY_META.running_shoe.singular,
    icon: VelocityRunningIcon,
    color: '#38BDF8',
    bgColor: 'rgba(56, 189, 248, 0.12)',
  },
  training_shoe: {
    category: 'training_shoe',
    label: GEAR_CATEGORY_META.training_shoe.label,
    singular: GEAR_CATEGORY_META.training_shoe.singular,
    icon: VelocityStrengthIcon,
    color: '#A78BFA',
    bgColor: 'rgba(167, 139, 250, 0.12)',
  },
  boxing_gloves: {
    category: 'boxing_gloves',
    label: GEAR_CATEGORY_META.boxing_gloves.label,
    singular: GEAR_CATEGORY_META.boxing_gloves.singular,
    icon: VelocityBoxingIcon,
    color: '#FF6B35',
    bgColor: 'rgba(255, 107, 53, 0.12)',
  },
  jiujitsu_gi: {
    category: 'jiujitsu_gi',
    label: GEAR_CATEGORY_META.jiujitsu_gi.label,
    singular: GEAR_CATEGORY_META.jiujitsu_gi.singular,
    icon: VelocityJiuJitsuIcon,
    color: '#E11D48',
    bgColor: 'rgba(225, 29, 72, 0.12)',
  },
  rashguard: {
    category: 'rashguard',
    label: GEAR_CATEGORY_META.rashguard.label,
    singular: GEAR_CATEGORY_META.rashguard.singular,
    icon: VelocityRashguardIcon,
    color: '#F59E0B',
    bgColor: 'rgba(245, 158, 11, 0.12)',
  },
  bike: {
    category: 'bike',
    label: GEAR_CATEGORY_META.bike.label,
    singular: GEAR_CATEGORY_META.bike.singular,
    icon: VelocityCyclingIcon,
    color: '#10B981',
    bgColor: 'rgba(16, 185, 129, 0.12)',
  },
};
