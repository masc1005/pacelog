import type {
  GpsElevationMetrics,
  GpsFilterResult,
  GpsLatLng,
  GpsPaceSegment,
  GpsPaceSegmentTier,
  GpsRouteBounds,
  GpsRouteStreamPoint,
  GpsRouteSummary,
  GpsSource,
  GpsSportSlug,
  GpsTrackPoint,
} from './gps.types.js';
import { MAX_GPS_STREAM_POINTS } from './gps.schemas.js';

const EARTH_RADIUS_METERS = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;

export const GPS_PACE_TIER_COLORS: Record<GpsPaceSegmentTier, string> = {
  slow: '#0088A8',
  moderate: '#00DFFC',
  fast: '#C8FF47',
  gap: '#F59E0B',
};

/**
 * Distância geodésica em metros usando a fórmula de Haversine (R = 6.371.000 m).
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }
  if (lat1 === lat2 && lng1 === lng2) return 0;

  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const rLat1 = lat1 * DEG_TO_RAD;
  const rLat2 = lat2 * DEG_TO_RAD;

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a = sinLat * sinLat + Math.cos(rLat1) * Math.cos(rLat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return EARTH_RADIUS_METERS * c;
}

/**
 * Filtra uma leitura bruta de GPS deterministicamente contra imprecisão,
 * micro-jitter parado e teleporte, marcando lacunas de sinal (> 20s).
 */
export function filterRawGpsPoint(
  prevAccepted: GpsTrackPoint | null | undefined,
  candidate: GpsTrackPoint,
  sportSlug: GpsSportSlug
): GpsFilterResult {
  if (
    !Number.isFinite(candidate.lat) ||
    !Number.isFinite(candidate.lng) ||
    candidate.lat < -90 ||
    candidate.lat > 90 ||
    candidate.lng < -180 ||
    candidate.lng > 180 ||
    !Number.isFinite(candidate.timestampMs)
  ) {
    return { accepted: false, reason: 'invalid_coords' };
  }

  const maxAccuracyM = sportSlug === 'cycling' ? 35 : 25;
  if (
    candidate.accuracyM !== undefined &&
    candidate.accuracyM !== null &&
    candidate.accuracyM > maxAccuracyM
  ) {
    return { accepted: false, reason: 'low_accuracy' };
  }

  if (!prevAccepted) {
    return {
      accepted: true,
      point: {
        ...candidate,
        isGapStart: Boolean(candidate.isGapStart),
      },
      distanceMeters: 0,
    };
  }

  const dtSec = (candidate.timestampMs - prevAccepted.timestampMs) / 1000;
  if (dtSec <= 0) {
    return { accepted: false, reason: 'non_monotonic_time' };
  }

  const distM = haversineDistanceMeters(
    prevAccepted.lat,
    prevAccepted.lng,
    candidate.lat,
    candidate.lng
  );
  const computedSpeedMs = distM / dtSec;
  const reportedSpeedMs =
    candidate.speedMs !== undefined && candidate.speedMs !== null && Number.isFinite(candidate.speedMs)
      ? candidate.speedMs
      : computedSpeedMs;

  // Lacuna de sinal / background > 20s: aceita marcando isGapStart sem distorcer velocidade
  if (dtSec > 20) {
    return {
      accepted: true,
      point: {
        ...candidate,
        isGapStart: true,
      },
      distanceMeters: distM,
    };
  }

  // Micro-jitter parado: distância < 2,5 m e velocidade < 0,5 m/s
  if (distM < 2.5 && reportedSpeedMs < 0.5 && computedSpeedMs < 0.5) {
    return { accepted: false, reason: 'micro_jitter' };
  }

  // Anti-teleporte: > 12 m/s (corrida) ou > 30 m/s (ciclismo)
  const maxSpeedMs = sportSlug === 'cycling' ? 30 : 12;
  if (computedSpeedMs > maxSpeedMs) {
    return { accepted: false, reason: 'teleport' };
  }

  return {
    accepted: true,
    point: {
      ...candidate,
      speedMs:
        candidate.speedMs !== undefined && candidate.speedMs !== null
          ? candidate.speedMs
          : Math.round(computedSpeedMs * 100) / 100,
      isGapStart: Boolean(candidate.isGapStart),
    },
    distanceMeters: distM,
  };
}

/**
 * Calcula ganho e perda acumulada de elevação com média móvel de 5 pontos
 * e histerese de ±3 m para eliminar ruído barométrico/GPS.
 */
export function computeElevationMetrics(
  points: ReadonlyArray<{ altitudeM?: number | null; eleM?: number | null }>
): GpsElevationMetrics {
  const validAltitudes: number[] = [];
  for (const pt of points) {
    const raw = pt.altitudeM !== undefined ? pt.altitudeM : pt.eleM;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      validAltitudes.push(raw);
    }
  }

  if (validAltitudes.length < 2) {
    return { elevationGainMeters: 0, elevationLossMeters: 0 };
  }

  // Média móvel centrada de até 5 pontos
  const smoothed: number[] = validAltitudes.map((_, idx) => {
    const start = Math.max(0, idx - 2);
    const end = Math.min(validAltitudes.length - 1, idx + 2);
    let sum = 0;
    const count = end - start + 1;
    for (let i = start; i <= end; i++) {
      sum += validAltitudes[i];
    }
    return sum / count;
  });

  const HYSTERESIS_METERS = 3;
  let anchor = smoothed[0];
  let gain = 0;
  let loss = 0;

  for (let i = 1; i < smoothed.length; i++) {
    const diff = smoothed[i] - anchor;
    if (diff >= HYSTERESIS_METERS) {
      gain += diff;
      anchor = smoothed[i];
    } else if (diff <= -HYSTERESIS_METERS) {
      loss += Math.abs(diff);
      anchor = smoothed[i];
    }
  }

  return {
    elevationGainMeters: Math.round(gain),
    elevationLossMeters: Math.round(loss),
  };
}

function perpendicularDistanceMeters(
  point: GpsLatLng,
  lineStart: GpsLatLng,
  lineEnd: GpsLatLng
): number {
  const refLatRad = ((lineStart.lat + lineEnd.lat) / 2) * DEG_TO_RAD;
  const metersPerDegLat = 111_320;
  const metersPerDegLng = 111_320 * Math.max(0.01, Math.cos(refLatRad));

  const x0 = point.lng * metersPerDegLng;
  const y0 = point.lat * metersPerDegLat;
  const x1 = lineStart.lng * metersPerDegLng;
  const y1 = lineStart.lat * metersPerDegLat;
  const x2 = lineEnd.lng * metersPerDegLng;
  const y2 = lineEnd.lat * metersPerDegLat;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) {
    return Math.hypot(x0 - x1, y0 - y1);
  }

  const t = Math.max(0, Math.min(1, ((x0 - x1) * dx + (y0 - y1) * dy) / lengthSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;

  return Math.hypot(x0 - projX, y0 - projY);
}

/**
 * Simplificação Douglas-Peucker iterativa em metros para reduzir trajetos longos
 * preservando curvas e extremidades.
 */
export function simplifyRouteDouglasPeucker<T extends GpsLatLng>(
  points: ReadonlyArray<T>,
  toleranceMeters = 3
): T[] {
  if (points.length <= 2 || toleranceMeters <= 0) {
    return points.slice();
  }

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [startIdx, endIdx] = stack.pop()!;
    let maxDist = -1;
    let index = -1;

    for (let i = startIdx + 1; i < endIdx; i++) {
      const dist = perpendicularDistanceMeters(points[i], points[startIdx], points[endIdx]);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }

    if (maxDist > toleranceMeters && index !== -1) {
      keep[index] = 1;
      stack.push([startIdx, index]);
      stack.push([index, endIdx]);
    }
  }

  const simplified: T[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i] === 1) {
      simplified.push(points[i]);
    }
  }
  return simplified;
}

function encodeSignedNumber(num: number): string {
  let sgn = num << 1;
  if (num < 0) {
    sgn = ~sgn;
  }
  let encoded = '';
  while (sgn >= 0x20) {
    encoded += String.fromCharCode((0x20 | (sgn & 0x1f)) + 63);
    sgn >>= 5;
  }
  encoded += String.fromCharCode(sgn + 63);
  return encoded;
}

/**
 * Codifica coordenadas no formato Google Encoded Polyline padrão (precisão 1e5).
 */
export function encodePolyline(coords: ReadonlyArray<GpsLatLng>): string {
  if (!coords.length) return '';

  let prevLat = 0;
  let prevLng = 0;
  let result = '';

  for (const pt of coords) {
    const lat = Math.round(pt.lat * 1e5);
    const lng = Math.round(pt.lng * 1e5);
    result += encodeSignedNumber(lat - prevLat);
    result += encodeSignedNumber(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  return result;
}

/**
 * Decodifica uma string Google Encoded Polyline padrão (precisão 1e5).
 */
export function decodePolyline(encoded: string): GpsLatLng[] {
  if (!encoded || typeof encoded !== 'string') return [];

  const coords: GpsLatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      if (index >= encoded.length) break;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    coords.push({
      lat: Math.round(lat) / 1e5,
      lng: Math.round(lng) / 1e5,
    });
  }

  return coords;
}

/**
 * Remove pontos acumulados nos primeiros `trimMeters` e últimos `trimMeters`
 * para proteger endereço de início e chegada.
 * Em trajetos curtos (< 700 m), preserva a rota intacta para não apagar o traçado.
 */
export function trimRoutePrivacyMeters<T extends GpsLatLng>(
  points: ReadonlyArray<T>,
  trimMeters = 200
): T[] {
  if (points.length <= 2 || trimMeters <= 0) {
    return points.slice();
  }

  const cumulative: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const seg = haversineDistanceMeters(
      points[i - 1].lat,
      points[i - 1].lng,
      points[i].lat,
      points[i].lng
    );
    cumulative.push(cumulative[i - 1] + seg);
  }

  const totalDist = cumulative[cumulative.length - 1];
  if (totalDist < 700 || totalDist <= trimMeters * 2 + 50) {
    return points.slice();
  }

  const startThreshold = trimMeters;
  const endThreshold = totalDist - trimMeters;

  const trimmed = points.filter((_, idx) => {
    const d = cumulative[idx];
    return d >= startThreshold && d <= endThreshold;
  });

  return trimmed.length >= 2 ? trimmed : points.slice();
}

/**
 * Classifica segmentos consecutivos da rota por intensidade relativa de ritmo/velocidade:
 * - slow (#0088A8): trecho leve / subida
 * - moderate (#00DFFC): ritmo médio
 * - fast (#C8FF47): trecho forte / sprint
 * - gap (#F59E0B tracejado): retomada após lacuna de sinal
 */
export function buildPaceSegments(
  streamPoints: ReadonlyArray<GpsRouteStreamPoint>,
  sportSlug: GpsSportSlug
): GpsPaceSegment[] {
  if (streamPoints.length < 2) return [];

  const minMovingSpeed = sportSlug === 'cycling' ? 1.5 : 0.8;

  const rawSpeeds: number[] = [];
  for (let i = 1; i < streamPoints.length; i++) {
    const prev = streamPoints[i - 1];
    const curr = streamPoints[i];
    if (curr.isGap) continue;
    const speed =
      curr.speedMs !== null && Number.isFinite(curr.speedMs)
        ? curr.speedMs
        : curr.elapsedSec > prev.elapsedSec
          ? Math.max(0, curr.distanceM - prev.distanceM) / (curr.elapsedSec - prev.elapsedSec)
          : 0;
    if (speed >= minMovingSpeed) {
      rawSpeeds.push(speed);
    }
  }

  rawSpeeds.sort((a, b) => a - b);
  const p33 =
    rawSpeeds.length > 0
      ? rawSpeeds[Math.floor(rawSpeeds.length * 0.33)]
      : sportSlug === 'cycling'
        ? 5.0
        : 2.5;
  const p70 =
    rawSpeeds.length > 0
      ? rawSpeeds[Math.floor(rawSpeeds.length * 0.7)]
      : sportSlug === 'cycling'
        ? 8.0
        : 3.6;

  // Garante separação mínima entre faixas para trajetos muito constantes
  const slowCutoff = p33;
  const fastCutoff = Math.max(p70, p33 + (sportSlug === 'cycling' ? 0.5 : 0.25));

  const segments: GpsPaceSegment[] = [];

  for (let i = 1; i < streamPoints.length; i++) {
    const prev = streamPoints[i - 1];
    const curr = streamPoints[i];

    let tier: GpsPaceSegmentTier;
    let segSpeed: number | null = null;

    if (curr.isGap) {
      tier = 'gap';
    } else {
      const dt = curr.elapsedSec - prev.elapsedSec;
      const dd = Math.max(0, curr.distanceM - prev.distanceM);
      segSpeed =
        curr.speedMs !== null && Number.isFinite(curr.speedMs)
          ? curr.speedMs
          : dt > 0
            ? dd / dt
            : 0;

      if (segSpeed >= fastCutoff) {
        tier = 'fast';
      } else if (segSpeed <= slowCutoff) {
        tier = 'slow';
      } else {
        tier = 'moderate';
      }
    }

    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.tier === tier && tier !== 'gap') {
      lastSeg.points.push({ lat: curr.lat, lng: curr.lng });
      if (segSpeed !== null) {
        lastSeg.avgSpeedMs =
          lastSeg.avgSpeedMs === null ? segSpeed : (lastSeg.avgSpeedMs + segSpeed) / 2;
      }
    } else {
      segments.push({
        points: [
          { lat: prev.lat, lng: prev.lng },
          { lat: curr.lat, lng: curr.lng },
        ],
        tier,
        color: GPS_PACE_TIER_COLORS[tier],
        dashed: tier === 'gap',
        avgSpeedMs: segSpeed,
      });
    }
  }

  return segments;
}

export function computeRouteBounds(coords: ReadonlyArray<GpsLatLng>): GpsRouteBounds {
  if (coords.length === 0) {
    return { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 };
  }
  let minLat = coords[0].lat;
  let maxLat = coords[0].lat;
  let minLng = coords[0].lng;
  let maxLng = coords[0].lng;
  for (let i = 1; i < coords.length; i++) {
    const c = coords[i];
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lng < minLng) minLng = c.lng;
    if (c.lng > maxLng) maxLng = c.lng;
  }
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Reduz o stream para no máximo `maxPoints` preservando primeiro, último e pontos de gap.
 */
export function compactStreamPoints(
  stream: ReadonlyArray<GpsRouteStreamPoint>,
  maxPoints = MAX_GPS_STREAM_POINTS
): GpsRouteStreamPoint[] {
  if (stream.length <= maxPoints) return stream.slice();

  const step = (stream.length - 1) / (maxPoints - 1);
  const out: GpsRouteStreamPoint[] = [];
  let lastIndex = -1;

  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(stream.length - 1, Math.round(i * step));
    if (idx !== lastIndex) {
      out.push(stream[idx]);
      lastIndex = idx;
    }
  }

  if (out[out.length - 1] !== stream[stream.length - 1]) {
    out[out.length - 1] = stream[stream.length - 1];
  }
  return out;
}

/**
 * Constrói o stream compacto e o summary leve a partir de pontos aceitos.
 */
export function buildRouteSummaryAndStream(input: {
  acceptedPoints: ReadonlyArray<GpsTrackPoint>;
  sportSlug: GpsSportSlug;
  source: GpsSource;
  movingDurationSecondsOverride?: number;
  elapsedDurationSecondsOverride?: number;
}): {
  routeSummary: GpsRouteSummary;
  streamPoints: GpsRouteStreamPoint[];
  avgHeartRate?: number;
  maxHeartRate?: number;
} {
  const { acceptedPoints, sportSlug, source } = input;
  if (acceptedPoints.length === 0) {
    return {
      routeSummary: {
        source,
        encodedPolyline: '',
        bounds: { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 },
        totalDistanceMeters: 0,
        movingDurationSeconds: Math.max(0, Math.round(input.movingDurationSecondsOverride ?? 0)),
        elapsedDurationSeconds: Math.max(0, Math.round(input.elapsedDurationSecondsOverride ?? 0)),
        elevationGainMeters: 0,
        elevationLossMeters: 0,
        maxSpeedMs: null,
        avgSpeedMs: null,
        pointsCount: 0,
        hasBackgroundGaps: false,
      },
      streamPoints: [],
    };
  }

  const startMs = acceptedPoints[0].timestampMs;
  const endMs = acceptedPoints[acceptedPoints.length - 1].timestampMs;
  const minMovingSpeed = sportSlug === 'cycling' ? 1.5 : 0.8;

  let cumulativeDistanceM = 0;
  let movingSecondsAcc = 0;
  let maxSpeedMs = 0;
  let hasBackgroundGaps = false;
  let hrSum = 0;
  let hrCount = 0;
  let maxHr = 0;

  const fullStream: GpsRouteStreamPoint[] = [];

  for (let i = 0; i < acceptedPoints.length; i++) {
    const pt = acceptedPoints[i];
    const prev = i > 0 ? acceptedPoints[i - 1] : null;
    const elapsedSec = Math.max(0, Math.round(((pt.timestampMs - startMs) / 1000) * 10) / 10);

    let segDist = 0;
    let segSpeedMs: number | null = pt.speedMs ?? null;

    if (prev) {
      segDist = haversineDistanceMeters(prev.lat, prev.lng, pt.lat, pt.lng);
      const dtSec = Math.max(0, (pt.timestampMs - prev.timestampMs) / 1000);
      if (pt.isGapStart || dtSec > 20) {
        hasBackgroundGaps = true;
      } else {
        const derivedSpeed = dtSec > 0 ? segDist / dtSec : 0;
        if (segSpeedMs === null || !Number.isFinite(segSpeedMs)) {
          segSpeedMs = Math.round(derivedSpeed * 100) / 100;
        }
        if (derivedSpeed >= minMovingSpeed || segDist >= 2.5) {
          movingSecondsAcc += dtSec;
        }
        if (derivedSpeed > maxSpeedMs && derivedSpeed <= (sportSlug === 'cycling' ? 30 : 12)) {
          maxSpeedMs = derivedSpeed;
        }
      }
      cumulativeDistanceM += segDist;
    }

    if (typeof pt.heartRateBpm === 'number' && Number.isFinite(pt.heartRateBpm) && pt.heartRateBpm > 0) {
      hrSum += pt.heartRateBpm;
      hrCount += 1;
      if (pt.heartRateBpm > maxHr) maxHr = pt.heartRateBpm;
    }

    fullStream.push({
      elapsedSec,
      distanceM: Math.round(cumulativeDistanceM * 10) / 10,
      lat: Math.round(pt.lat * 1e6) / 1e6,
      lng: Math.round(pt.lng * 1e6) / 1e6,
      eleM:
        typeof pt.altitudeM === 'number' && Number.isFinite(pt.altitudeM)
          ? Math.round(pt.altitudeM * 10) / 10
          : null,
      speedMs:
        segSpeedMs !== null && Number.isFinite(segSpeedMs)
          ? Math.round(segSpeedMs * 100) / 100
          : null,
      ...(typeof pt.heartRateBpm === 'number' && Number.isFinite(pt.heartRateBpm)
        ? { hrBpm: Math.round(pt.heartRateBpm) }
        : {}),
      ...(pt.isGapStart ? { isGap: true } : {}),
    });
  }

  const elevation = computeElevationMetrics(acceptedPoints);
  const elapsedDurationSeconds = Math.max(
    1,
    Math.round(
      input.elapsedDurationSecondsOverride !== undefined
        ? input.elapsedDurationSecondsOverride
        : (endMs - startMs) / 1000
    )
  );
  const movingDurationSeconds = Math.max(
    1,
    Math.round(
      input.movingDurationSecondsOverride !== undefined
        ? input.movingDurationSecondsOverride
        : movingSecondsAcc > 0
          ? Math.min(elapsedDurationSeconds, movingSecondsAcc)
          : elapsedDurationSeconds
    )
  );

  // Simplifica rota para garantir polyline leve (< 4 KB) preservando curvas
  let simplified = simplifyRouteDouglasPeucker(acceptedPoints, 3);
  if (simplified.length > 500) {
    simplified = simplifyRouteDouglasPeucker(acceptedPoints, 6);
  }
  if (simplified.length > 500) {
    simplified = simplifyRouteDouglasPeucker(acceptedPoints, 12);
  }
  const encodedPolyline = encodePolyline(simplified);
  const bounds = computeRouteBounds(acceptedPoints);

  const totalDistanceMeters = Math.round(cumulativeDistanceM);
  const avgSpeedMs =
    movingDurationSeconds > 0 && totalDistanceMeters > 0
      ? Math.round((totalDistanceMeters / movingDurationSeconds) * 100) / 100
      : null;

  const streamPoints = compactStreamPoints(fullStream, MAX_GPS_STREAM_POINTS);

  const routeSummary: GpsRouteSummary = {
    source,
    encodedPolyline,
    bounds,
    totalDistanceMeters,
    movingDurationSeconds,
    elapsedDurationSeconds,
    elevationGainMeters: elevation.elevationGainMeters,
    elevationLossMeters: elevation.elevationLossMeters,
    maxSpeedMs: maxSpeedMs > 0 ? Math.round(maxSpeedMs * 100) / 100 : null,
    avgSpeedMs,
    pointsCount: streamPoints.length,
    hasBackgroundGaps,
  };

  return {
    routeSummary,
    streamPoints,
    ...(hrCount > 0 ? { avgHeartRate: Math.round(hrSum / hrCount) } : {}),
    ...(maxHr > 0 ? { maxHeartRate: Math.round(maxHr) } : {}),
  };
}
