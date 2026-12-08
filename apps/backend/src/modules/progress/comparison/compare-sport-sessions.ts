import type { ProgressMetric, SportKey } from '@pacelog/shared';
import type { ISessionDocument } from '../../sessions/session.model.js';
import { compareBoxing } from './compare-boxing.js';
import { compareCycling } from './compare-cycling.js';
import { compareFitDance } from './compare-fitdance.js';
import { compareFootball } from './compare-football.js';
import { compareFutevolei } from './compare-futevolei.js';
import { compareJiuJitsu } from './compare-jiujitsu.js';
import { compareRunning } from './compare-running.js';
import { compareStrength } from './compare-strength.js';
import { compareSwimming } from './compare-swimming.js';

export function compareSportSessions(
  sportKey: SportKey | string,
  currentSessions: ISessionDocument[],
  previousSessions: ISessionDocument[]
): ProgressMetric[] {
  let result:
    | ReturnType<typeof compareBoxing>
    | ReturnType<typeof compareCycling>
    | ReturnType<typeof compareFitDance>
    | ReturnType<typeof compareFootball>
    | ReturnType<typeof compareFutevolei>
    | ReturnType<typeof compareJiuJitsu>
    | ReturnType<typeof compareRunning>
    | ReturnType<typeof compareStrength>
    | ReturnType<typeof compareSwimming>;

  switch (sportKey) {
    case 'boxing':
      result = compareBoxing(currentSessions, previousSessions);
      break;
    case 'cycling':
      result = compareCycling(currentSessions, previousSessions);
      break;
    case 'fitdance':
      result = compareFitDance(currentSessions, previousSessions);
      break;
    case 'football':
      result = compareFootball(currentSessions, previousSessions);
      break;
    case 'futevolei':
      result = compareFutevolei(currentSessions, previousSessions);
      break;
    case 'jiujitsu':
      result = compareJiuJitsu(currentSessions, previousSessions);
      break;
    case 'running':
      result = compareRunning(currentSessions, previousSessions);
      break;
    case 'strength':
      result = compareStrength(currentSessions, previousSessions);
      break;
    case 'swimming':
      result = compareSwimming(currentSessions, previousSessions);
      break;
    default:
      return [...(currentSessions.at(-1)?.metrics ? Object.entries(currentSessions.at(-1)!.metrics!) : [])]
        .flatMap(([key, currentValue]) => {
          const previousValue = previousSessions.at(-1)?.metrics?.[key];
          if (
            typeof currentValue !== 'number' ||
            !Number.isFinite(currentValue) ||
            typeof previousValue !== 'number' ||
            !Number.isFinite(previousValue)
          ) {
            return [];
          }
          const relativeChangePercent =
            previousValue === 0
              ? 0
              : Math.round(((currentValue - previousValue) / Math.abs(previousValue)) * 1000) / 10;
          return [{
            key,
            label: key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '),
            currentValue,
            baselineValue: previousValue,
            relativeChangePercent,
            unit: '',
            direction: 'neutral' as const,
            status: currentValue === previousValue ? 'stable' as const : 'changed' as const,
          }];
        });
  }

  return [result.primaryMetric, ...result.secondaryMetrics].filter(
    (metric): metric is ProgressMetric => metric !== null
  );
}
