import { z } from 'zod';
import { GPS_SOURCES, GPS_SPORT_SLUGS } from './gps.types.js';

export const MAX_GPS_STREAM_POINTS = 2500;

export const GpsSportSlugSchema = z.enum(GPS_SPORT_SLUGS);
export const GpsSourceSchema = z.enum(GPS_SOURCES);

export const GpsTrackPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  timestampMs: z.number().finite().nonnegative(),
  altitudeM: z.number().finite().min(-500).max(10000).nullable().optional(),
  accuracyM: z.number().finite().nonnegative().max(10000).nullable().optional(),
  speedMs: z.number().finite().nonnegative().max(100).nullable().optional(),
  heartRateBpm: z.number().finite().min(30).max(250).nullable().optional(),
  isGapStart: z.boolean().optional(),
});

export const GpsRouteBoundsSchema = z
  .object({
    minLat: z.number().min(-90).max(90),
    maxLat: z.number().min(-90).max(90),
    minLng: z.number().min(-180).max(180),
    maxLng: z.number().min(-180).max(180),
  })
  .refine((b) => b.minLat <= b.maxLat && b.minLng <= b.maxLng, {
    message: 'Limites geográficos inválidos',
  });

export const GpsRouteSummarySchema = z.object({
  source: GpsSourceSchema,
  encodedPolyline: z.string().max(12000),
  bounds: GpsRouteBoundsSchema,
  totalDistanceMeters: z.number().finite().nonnegative(),
  movingDurationSeconds: z.number().finite().nonnegative(),
  elapsedDurationSeconds: z.number().finite().nonnegative(),
  elevationGainMeters: z.number().finite().nonnegative(),
  elevationLossMeters: z.number().finite().nonnegative(),
  maxSpeedMs: z.number().finite().nonnegative().max(100).nullable().optional(),
  avgSpeedMs: z.number().finite().nonnegative().max(100).nullable().optional(),
  pointsCount: z.number().int().nonnegative(),
  hasBackgroundGaps: z.boolean(),
});

export const GpsRouteStreamPointSchema = z.object({
  elapsedSec: z.number().finite().nonnegative(),
  distanceM: z.number().finite().nonnegative(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  eleM: z.number().finite().min(-500).max(10000).nullable(),
  speedMs: z.number().finite().nonnegative().max(100).nullable(),
  hrBpm: z.number().finite().min(30).max(250).nullable().optional(),
  isGap: z.boolean().optional(),
});

export const GpsRouteDataSchema = z.object({
  summary: GpsRouteSummarySchema,
  stream: z.array(GpsRouteStreamPointSchema).max(MAX_GPS_STREAM_POINTS),
});
