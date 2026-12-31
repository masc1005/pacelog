export type ShareCardFormat = 'story' | 'feed';

export type ShareCardBgMode = 'dark' | 'sticker';

export interface ShareCardOptions {
  format: ShareCardFormat;
  bgMode: ShareCardBgMode;
  showAthlete: boolean;
  showTelemetryDetails: boolean;
  showGrid: boolean;
  includeMap: boolean;
  hideEndpoints200m: boolean;
}

export const DEFAULT_SHARE_CARD_OPTIONS: ShareCardOptions = {
  format: 'story',
  bgMode: 'dark',
  showAthlete: true,
  showTelemetryDetails: true,
  showGrid: true,
  includeMap: true,
  hideEndpoints200m: false,
};

export const SHARE_CARD_DIMENSIONS: Record<ShareCardFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  feed: { width: 1080, height: 1350 },
};

export interface ShareCardAthleteSignature {
  name: string;
  initials: string;
  rankLevel?: number | null;
  rankTitle?: string | null;
  rankAccentColor?: string | null;
}

export interface ShareCardKpiItem {
  label: string;
  value: string;
  unit?: string;
  accentColor?: string;
  telemetryOnly?: boolean;
}

export type WorkoutVisualBlock =
  | {
      type: 'strength_stimulus';
      primaryLabel: string;
      primaryVolumeKg: number;
      primaryValidSets: number;
      stimulusLabel: string;
      stimulusVolumeKg: number;
      stimulusValidSets: number;
      topOneRepMax?: { exerciseName: string; valueKg: number } | null;
    }
  | {
      type: 'strength_exercises';
      items: Array<{
        name: string;
        metricLabel: string;
        ratio: number; // 0..1
      }>;
      topOneRepMax?: { exerciseName: string; valueKg: number } | null;
    }
  | {
      type: 'running_splits';
      strategyLabel: string;
      consistencyLabel?: string | null;
      extraSplitsCount: number;
      splits: Array<{
        label: string;
        paceLabel: string;
        ratio: number; // 0.35..1 (mais rápido = barra mais cheia)
        isBest: boolean;
      }>;
    }
  | {
      type: 'highlights';
      sectionLabel: string;
      items: Array<{
        label: string;
        value: string;
        accentColor?: string;
      }>;
    };

export interface WorkoutShareCardData {
  kind: 'workout';
  sportKey: string;
  sportBadgeLabel: string;
  domainLabel: string;
  accentColor: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  dateIso: string;
  heroMetric: {
    label: string;
    value: string;
    unit?: string;
  };
  kpis: ShareCardKpiItem[];
  visualBlock: WorkoutVisualBlock;
  gpsRoute?: {
    encodedPolyline: string;
    elevationGainMeters?: number;
  } | null;
  athlete?: ShareCardAthleteSignature | null;
}

export interface LevelUpShareCardData {
  kind: 'levelup';
  previousLevel: number;
  newLevel: number;
  ascensionLevel: number; // 0 para níveis 1..50; >= 1 para Ascensão Infinita ★1+
  eraLabel: string;
  newTitle: string;
  universeLabel: string;
  athleteClass: string;
  tagline: string;
  accentColor: string;
  chips: Array<{
    label: string;
    value: string;
  }>;
  athlete?: ShareCardAthleteSignature | null;
}

export interface BossChronicleShareCardData {
  kind: 'boss';
  bossName: string;
  bossTitle: string;
  sourceLevel: number;
  targetLevel: number;
  sportTags: string[];
  difficultyLabel: string;
  defeatedDateLabel: string;
  defeatedDateIso: string;
  chronicleText: string;
  isAiChronicle: boolean;
  decisiveStrikeLabel?: string | null;
  unlockedBankedXp?: number;
  accentColor: string;
  athlete?: ShareCardAthleteSignature | null;
}

export type ShareCardData =
  | WorkoutShareCardData
  | LevelUpShareCardData
  | BossChronicleShareCardData;
