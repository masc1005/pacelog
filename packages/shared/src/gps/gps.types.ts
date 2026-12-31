import type { RunningSplit } from '../running/running-splits.types.js';

export const GPS_SPORT_SLUGS = ['running', 'cycling'] as const;
export type GpsSportSlug = (typeof GPS_SPORT_SLUGS)[number];

export const GPS_SOURCES = ['pwa_live', 'gpx_import'] as const;
export type GpsSource = (typeof GPS_SOURCES)[number];

export interface GpsLatLng {
  lat: number;
  lng: number;
}

export interface GpsTrackPoint {
  lat: number;
  lng: number;
  timestampMs: number;
  altitudeM?: number | null;
  accuracyM?: number | null;
  speedMs?: number | null;
  heartRateBpm?: number | null;
  /** Marca retomada após perda de sinal ou background superior a 20 segundos */
  isGapStart?: boolean;
}

export interface GpsRouteBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * Resumo leve (< 4 KB) embutido opcionalmente em SessionDTO para listagens e cards.
 * Ausente em sessões de registro manual.
 */
export interface GpsRouteSummary {
  source: GpsSource;
  encodedPolyline: string;
  bounds: GpsRouteBounds;
  totalDistanceMeters: number;
  movingDurationSeconds: number;
  elapsedDurationSeconds: number;
  elevationGainMeters: number;
  elevationLossMeters: number;
  maxSpeedMs?: number | null;
  avgSpeedMs?: number | null;
  pointsCount: number;
  hasBackgroundGaps: boolean;
}

/**
 * Ponto compacto persistido na collection separada `session_routes` (máx. 2.500 pontos).
 */
export interface GpsRouteStreamPoint {
  elapsedSec: number;
  distanceM: number;
  lat: number;
  lng: number;
  eleM: number | null;
  speedMs: number | null;
  hrBpm?: number | null;
  isGap?: boolean;
}

export interface GpsRouteData {
  summary: GpsRouteSummary;
  stream: GpsRouteStreamPoint[];
}

export interface SessionRouteDTO {
  id?: string;
  sessionId: string;
  userId?: string;
  summary?: GpsRouteSummary;
  stream: GpsRouteStreamPoint[];
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export type GpsPaceSegmentTier = 'slow' | 'moderate' | 'fast' | 'gap';

export interface GpsPaceSegment {
  points: GpsLatLng[];
  tier: GpsPaceSegmentTier;
  color: string;
  dashed: boolean;
  avgSpeedMs: number | null;
}

export interface GpsElevationMetrics {
  elevationGainMeters: number;
  elevationLossMeters: number;
}

export interface GpsFilterResult {
  accepted: boolean;
  point?: GpsTrackPoint;
  reason?: 'invalid_coords' | 'low_accuracy' | 'non_monotonic_time' | 'micro_jitter' | 'teleport';
  distanceMeters?: number;
}

export interface BuiltGpsRouteArtifacts {
  routeSummary: GpsRouteSummary;
  streamPoints: GpsRouteStreamPoint[];
  splits: RunningSplit[];
  avgHeartRate?: number;
  maxHeartRate?: number;
}

export interface ParsedGpxResult extends BuiltGpsRouteArtifacts {
  startedAtIso: string | null;
  endedAtIso: string | null;
  name?: string;
}
