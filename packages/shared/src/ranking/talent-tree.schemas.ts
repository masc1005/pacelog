import { z } from 'zod';
import { PHYSIOLOGICAL_DOMAINS, TALENT_LAYERS } from './talent-tree.types.js';

const TALENT_SPORT_KEYS = [
  'running',
  'football',
  'futevolei',
  'boxing',
  'strength',
  'swimming',
  'cycling',
  'jiujitsu',
  'fitdance',
] as const;

const sportKeySchema = z.enum(TALENT_SPORT_KEYS);

export const TalentLevelThresholdSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  targetValue: z.number().positive(),
  xpReward: z.number().int().positive(),
  requirementLabel: z.string().min(1),
});

export const TalentNodeProgressSchema = z.object({
  id: z.string().min(1),
  layer: z.enum(TALENT_LAYERS),
  sportKey: sportKeySchema.optional(),
  connectedSports: z.array(sportKeySchema).optional(),
  slot: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  description: z.string().min(1),
  metricUnit: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  level: z.number().int().min(0).max(5),
  maxLevel: z.number().int().min(1).max(5),
  currentValue: z.number().nonnegative(),
  nextTargetValue: z.number().positive().nullable(),
  progressPercent: z.number().min(0).max(100),
  progressLabel: z.string().min(1),
  earnedXp: z.number().int().nonnegative(),
  nextLevelXp: z.number().int().positive().nullable(),
  levels: z.array(TalentLevelThresholdSchema).length(5),
});

export const TalentSportBranchSchema = z.object({
  sportKey: sportKeySchema,
  sportName: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  domain: z.enum(PHYSIOLOGICAL_DOMAINS),
  isActive: z.boolean(),
  unlockedLevels: z.number().int().min(0),
  maxLevels: z.number().int().positive(),
  earnedXp: z.number().int().nonnegative(),
  nodes: z.array(TalentNodeProgressSchema).length(4),
});

export const AthleteBuildSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tagline: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  activeSports: z.array(sportKeySchema),
  branchesCount: z.number().int().nonnegative(),
  synergyCount: z.number().int().nonnegative(),
  hasCapstone: z.boolean(),
});

export const TalentPointsBreakdownSchema = z.object({
  coreLevels: z.number().int().nonnegative(),
  coreMaxLevels: z.number().int().nonnegative(),
  sportLevels: z.number().int().nonnegative(),
  sportMaxLevels: z.number().int().nonnegative(),
  synergyLevels: z.number().int().nonnegative(),
  synergyMaxLevels: z.number().int().nonnegative(),
});

export const TalentTreeSchema = z.object({
  build: AthleteBuildSchema,
  totalTalentLevels: z.number().int().nonnegative(),
  maxActiveTalentLevels: z.number().int().nonnegative(),
  pointsBreakdown: TalentPointsBreakdownSchema.optional(),
  totalTalentXp: z.number().int().nonnegative(),
  archivedTalentXp: z.number().int().nonnegative(),
  archivedBranchesCount: z.number().int().nonnegative(),
  coreNodes: z.array(TalentNodeProgressSchema).length(3),
  activeBranches: z.array(TalentSportBranchSchema),
  synergyNodes: z.array(TalentNodeProgressSchema),
  capstoneNode: TalentNodeProgressSchema.nullable(),
});
