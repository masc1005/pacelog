import { describe, expect, it } from 'vitest';
import { createAthleteBuildPreview } from './onboardingBuild';

describe('createAthleteBuildPreview', () => {
  it('creates the combat hybrid build and one synergy per sport pair', () => {
    const build = createAthleteBuildPreview(['boxing', 'strength', 'running']);

    expect(build.className).toBe('Combate Híbrido');
    expect(build.synergyCount).toBe(3);
    expect(build.sportKeys).toEqual(['boxing', 'strength', 'running']);
  });

  it('uses the specific build for strength and running', () => {
    const build = createAthleteBuildPreview(['strength', 'running']);

    expect(build.className).toBe('Atleta Híbrido');
    expect(build.synergyCount).toBe(1);
  });

  it('removes duplicate sports before calculating the build', () => {
    const build = createAthleteBuildPreview(['strength', 'strength']);

    expect(build.className).toBe('Forjador de Ferro');
    expect(build.synergyCount).toBe(0);
    expect(build.sportKeys).toEqual(['strength']);
  });
});
