import type { SportKey } from '@pacelog/shared';

export const SPORT_DISPLAY_NAMES: Record<SportKey, string> = {
  running: 'Corrida',
  football: 'Futebol',
  futevolei: 'Futevôlei',
  boxing: 'Boxe',
  jiujitsu: 'Jiu-Jitsu',
  strength: 'Musculação',
  swimming: 'Natação',
  cycling: 'Ciclismo',
  fitdance: 'FitDance',
};

export interface AthleteBuildPreview {
  className: string;
  sportKeys: SportKey[];
  synergyCount: number;
}

export function createAthleteBuildPreview(selectedSports: readonly SportKey[]): AthleteBuildPreview {
  const sportKeys = Array.from(new Set(selectedSports));
  const sports = new Set(sportKeys);
  const hasSports = (...keys: SportKey[]) => keys.every((key) => sports.has(key));

  let className = 'Build em formação';

  if (sportKeys.length === 1) {
    const singleSportBuilds: Record<SportKey, string> = {
      running: 'Corredor de Endurance',
      football: 'Atleta de Campo',
      futevolei: 'Atleta de Areia',
      boxing: 'Guerreiro do Ringue',
      jiujitsu: 'Guerreiro do Tatame',
      strength: 'Forjador de Ferro',
      swimming: 'Atleta Aquático',
      cycling: 'Ciclista de Endurance',
      fitdance: 'Ritmo & Estética',
    };
    className = singleSportBuilds[sportKeys[0]];
  } else if (hasSports('boxing', 'strength', 'running')) {
    className = 'Combate Híbrido';
  } else if (hasSports('running', 'cycling', 'swimming')) {
    className = 'Triatleta / Iron Engine';
  } else if (hasSports('boxing', 'jiujitsu')) {
    className = 'Artista Marcial / MMA';
  } else if (hasSports('strength', 'running')) {
    className = 'Atleta Híbrido';
  } else if (hasSports('strength', 'fitdance')) {
    className = 'Ritmo & Estética';
  } else if (sportKeys.length >= 3) {
    className = 'Poliatleta';
  } else if (sportKeys.length === 2) {
    className = 'Atleta Multiesportivo';
  }

  return {
    className,
    sportKeys,
    synergyCount: (sportKeys.length * (sportKeys.length - 1)) / 2,
  };
}
