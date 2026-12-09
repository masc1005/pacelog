import type { SportKey } from '../index.js';

export const TALENT_MAX_LEVEL = 5;

export const TALENT_LAYERS = ['core', 'sport', 'synergy', 'capstone'] as const;
export type TalentLayer = (typeof TALENT_LAYERS)[number];

export const PHYSIOLOGICAL_DOMAINS = [
  'strength',
  'endurance',
  'combat',
  'skill_team',
  'rhythm',
] as const;
export type PhysiologicalDomain = (typeof PHYSIOLOGICAL_DOMAINS)[number];

export const SPORT_TALENT_XP_BY_LEVEL: readonly [number, number, number, number, number] = [
  40, 80, 140, 220, 350,
];

export const SYNERGY_TALENT_XP_BY_LEVEL: readonly [number, number, number, number, number] = [
  75, 140, 225, 340, 500,
];

export interface TalentLevelThreshold {
  level: 1 | 2 | 3 | 4 | 5;
  targetValue: number;
  xpReward: number;
  requirementLabel: string;
}

export interface TalentNodeCatalogItem {
  id: string;
  layer: TalentLayer;
  sportKey?: SportKey;
  connectedSports?: SportKey[];
  slot: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  description: string;
  metricKey: string;
  metricUnit: string;
  accentColor: string;
  levels: TalentLevelThreshold[];
}

export interface TalentNodeProgressDTO {
  id: string;
  layer: TalentLayer;
  sportKey?: SportKey;
  connectedSports?: SportKey[];
  slot: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  description: string;
  metricUnit: string;
  accentColor: string;
  level: number; // 0..5
  maxLevel: number; // 5
  currentValue: number;
  nextTargetValue: number | null;
  progressPercent: number; // 0..100
  progressLabel: string;
  earnedXp: number;
  nextLevelXp: number | null;
  levels: TalentLevelThreshold[];
}

export interface TalentSportBranchDTO {
  sportKey: SportKey;
  sportName: string;
  accentColor: string;
  domain: PhysiologicalDomain;
  isActive: boolean;
  unlockedLevels: number;
  maxLevels: number;
  earnedXp: number;
  nodes: TalentNodeProgressDTO[];
}

export interface AthleteBuildDTO {
  id: string;
  name: string;
  tagline: string;
  accentColor: string;
  activeSports: SportKey[];
  branchesCount: number;
  synergyCount: number;
  hasCapstone: boolean;
}

export interface TalentPointsBreakdownDTO {
  coreLevels: number;
  coreMaxLevels: number;
  sportLevels: number;
  sportMaxLevels: number;
  synergyLevels: number;
  synergyMaxLevels: number;
}

export interface TalentTreeDTO {
  build: AthleteBuildDTO;
  totalTalentLevels: number;
  maxActiveTalentLevels: number;
  pointsBreakdown?: TalentPointsBreakdownDTO;
  totalTalentXp: number;
  archivedTalentXp: number;
  archivedBranchesCount: number;
  coreNodes: TalentNodeProgressDTO[];
  activeBranches: TalentSportBranchDTO[];
  synergyNodes: TalentNodeProgressDTO[];
  capstoneNode: TalentNodeProgressDTO | null;
}
