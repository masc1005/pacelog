import { describe, expect, it } from 'vitest';
import {
  computeDraftVolumeKg,
  parseDecimalInput,
  swapRepsAndLoadText,
} from './EditCompletedExerciseSetsSheet';

describe('EditCompletedExerciseSetsSheet helpers', () => {
  it('normaliza vírgula decimal do teclado pt-BR do iOS (2,5 -> 2.5) e aceita 0 para peso corporal', () => {
    expect(parseDecimalInput('2,5')).toBe(2.5);
    expect(parseDecimalInput('52,5')).toBe(52.5);
    expect(parseDecimalInput('12.5')).toBe(12.5);
    expect(parseDecimalInput('0')).toBe(0);
    expect(parseDecimalInput('')).toBeNull();
  });

  it('inverte reps e carga com 1 toque (40 reps × 4 kg -> 4 reps × 40 kg)', () => {
    const swapped = swapRepsAndLoadText('40', '4');
    expect(swapped).toEqual({ repsText: '4', loadText: '40' });
  });

  it('calcula volume em tempo real para o preview Antes -> Depois', () => {
    const vol = computeDraftVolumeKg([
      {
        id: 's1',
        isExisting: true,
        type: 'prep',
        repsText: '4',
        loadText: '40',
        loadUnit: 'kg',
        rpeText: '7',
      },
      {
        id: 's2',
        isExisting: true,
        type: 'working',
        repsText: '8',
        loadText: '52,5',
        loadUnit: 'kg',
        rpeText: '8',
      },
    ]);
    expect(vol).toBe(580);
  });
});
