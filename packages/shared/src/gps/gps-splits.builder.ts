import type { RunningSplit } from '../running/running-splits.types.js';
import type { GpsRouteStreamPoint } from './gps.types.js';

const MIN_FINAL_SPLIT_METERS = 50;
const MAX_SPLITS_COUNT = 100;

/**
 * Gera parciais (splits) automáticas via interpolação linear a cada `splitLengthMeters` (padrão 1.000 m),
 * incluindo parcial final fracionada se >= 50 m.
 * 100% compatível com RunningSplitSchema (PR #29).
 */
export function buildSplitsFromGpsStream(
  streamPoints: ReadonlyArray<GpsRouteStreamPoint>,
  splitLengthMeters = 1000
): RunningSplit[] {
  if (streamPoints.length < 2 || splitLengthMeters < 50) {
    return [];
  }

  const totalDistanceM = streamPoints[streamPoints.length - 1].distanceM;
  if (!Number.isFinite(totalDistanceM) || totalDistanceM < MIN_FINAL_SPLIT_METERS) {
    return [];
  }

  const splits: RunningSplit[] = [];
  let prevSplitDistM = 0;
  let prevSplitTimeSec = streamPoints[0].elapsedSec;
  let prevSplitEleM: number | null = streamPoints[0].eleM;
  let nextBoundaryM = splitLengthMeters;
  let hrSum = 0;
  let hrCount = 0;

  const pushSplit = (
    endDistM: number,
    endTimeSec: number,
    endEleM: number | null,
    avgHr?: number
  ) => {
    if (splits.length >= MAX_SPLITS_COUNT) return;
    const distanceMeters = Math.round(endDistM - prevSplitDistM);
    const rawDuration = Math.round(endTimeSec - prevSplitTimeSec);
    if (distanceMeters < MIN_FINAL_SPLIT_METERS || rawDuration < 5) {
      return;
    }

    const clampedDistance = Math.min(50000, Math.max(50, distanceMeters));
    const clampedDuration = Math.min(36000, Math.max(5, rawDuration));
    const paceSecondsPerKm = Math.max(
      1,
      Math.round((clampedDuration / clampedDistance) * 1000)
    );

    const split: RunningSplit = {
      order: splits.length + 1,
      distanceMeters: clampedDistance,
      durationSeconds: clampedDuration,
      paceSecondsPerKm,
      splitType: 'normal',
    };

    if (prevSplitEleM !== null && endEleM !== null) {
      const deltaEle = Math.round(endEleM - prevSplitEleM);
      if (deltaEle >= -500 && deltaEle <= 2000) {
        split.elevationGainM = deltaEle;
      }
    }

    if (avgHr !== undefined && avgHr >= 60 && avgHr <= 230) {
      split.avgHeartRate = Math.round(avgHr);
    }

    splits.push(split);
  };

  for (let i = 1; i < streamPoints.length; i++) {
    const p0 = streamPoints[i - 1];
    const p1 = streamPoints[i];

    if (typeof p1.hrBpm === 'number' && Number.isFinite(p1.hrBpm) && p1.hrBpm > 0) {
      hrSum += p1.hrBpm;
      hrCount += 1;
    }

    const segDist = p1.distanceM - p0.distanceM;
    while (p1.distanceM >= nextBoundaryM && splits.length < MAX_SPLITS_COUNT) {
      const ratio =
        segDist > 0
          ? Math.max(0, Math.min(1, (nextBoundaryM - p0.distanceM) / segDist))
          : 1;
      const interpTimeSec = p0.elapsedSec + ratio * (p1.elapsedSec - p0.elapsedSec);
      const interpEleM =
        p0.eleM !== null && p1.eleM !== null
          ? p0.eleM + ratio * (p1.eleM - p0.eleM)
          : p1.eleM ?? p0.eleM;

      const avgHr = hrCount > 0 ? hrSum / hrCount : undefined;
      pushSplit(nextBoundaryM, interpTimeSec, interpEleM, avgHr);

      prevSplitDistM = nextBoundaryM;
      prevSplitTimeSec = interpTimeSec;
      prevSplitEleM = interpEleM;
      hrSum = 0;
      hrCount = 0;
      nextBoundaryM += splitLengthMeters;
    }
  }

  // Parcial final fracionada >= 50 m
  const lastPoint = streamPoints[streamPoints.length - 1];
  const remainingM = lastPoint.distanceM - prevSplitDistM;
  if (remainingM >= MIN_FINAL_SPLIT_METERS && splits.length < MAX_SPLITS_COUNT) {
    const avgHr = hrCount > 0 ? hrSum / hrCount : undefined;
    pushSplit(lastPoint.distanceM, lastPoint.elapsedSec, lastPoint.eleM, avgHr);
  }

  return splits;
}
