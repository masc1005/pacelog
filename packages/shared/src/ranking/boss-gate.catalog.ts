import type { BossDifficultyProfile } from './boss-gate.types.js';

/** Teto fisiológico absoluto para sobrecarga em sessão única (+20% sobre a baseline) */
export const SINGLE_SESSION_OVERLOAD_CAP = 1.20;

/** Cooldown padrão do Reroll Tático quando não há conflito de lesão nova (7 dias) */
export const BOSS_TACTICAL_REROLL_COOLDOWN_DAYS = 7;

/**
 * Resolve o perfil progressivo de dificuldade (Era 1 → Era 5 + Ascensão Infinita) a partir do `currentLevel` do ranking atual.
 * - Na escada principal de 50 níveis (`maxLadderLevel = 50`), cada Era cobre 10 níveis
 *   (marcos de virada de Era ao promover para os Nv. 10, 20, 30, 40 e 50).
 * - Acima do teto fixo (`targetLevel > maxLadderLevel`, ex.: `Nv. 51+`), entra em modo
 *   **Guardião Cósmico de Ascensão (`★1, ★2...`)** recorrente a cada nível infinito.
 * - Mantém compatibilidade caso `maxLadderLevel <= 25` seja informado explicitamente.
 */
export function resolveBossDifficultyProfile(
  currentLevel: number,
  maxLadderLevel: number = 50
): BossDifficultyProfile {
  const safeCurrent = Math.max(1, Math.floor(currentLevel));
  const targetLevel = safeCurrent + 1;

  if (targetLevel > maxLadderLevel) {
    const ascensionStars = targetLevel - maxLadderLevel;
    return {
      era: 5,
      tier: 'lendario',
      label: `Ascensão ★${ascensionStars}`,
      badge: `GUARDIÃO CÓSMICO • ASCENSÃO ★${ascensionStars}`,
      isEraMilestone: true,
      overloadMinMultiplier: 1.20,
      overloadMaxMultiplier: 1.28,
      singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
      conditionsCount: 3,
      sportsToDrawCount: 2,
      minRpeGate: 8,
      windowDays: 14,
    };
  }

  const eraStep = maxLadderLevel > 25 ? 10 : 5;
  const rawEra = Math.ceil(safeCurrent / eraStep);
  const era = Math.max(1, Math.min(5, rawEra)) as 1 | 2 | 3 | 4 | 5;
  const isEraMilestone = targetLevel % eraStep === 0 && targetLevel <= eraStep * 5;

  switch (era) {
    case 1:
      return {
        era: 1,
        tier: 'moderado',
        label: 'Moderado',
        badge: isEraMilestone ? 'GUARDIÃO DE ERA • ERA 1' : 'MODERADO • ERA 1',
        isEraMilestone,
        overloadMinMultiplier: 1.08,
        overloadMaxMultiplier: 1.12,
        singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
        conditionsCount: isEraMilestone ? 2 : 1,
        sportsToDrawCount: 1,
        minRpeGate: 7,
        windowDays: isEraMilestone ? 7 : null,
      };
    case 2:
      return {
        era: 2,
        tier: 'dificil',
        label: 'Difícil',
        badge: isEraMilestone ? 'GUARDIÃO DE ERA • ERA 2' : 'DIFÍCIL • ERA 2',
        isEraMilestone,
        overloadMinMultiplier: 1.12,
        overloadMaxMultiplier: 1.16,
        singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
        conditionsCount: isEraMilestone ? 2 : 1,
        sportsToDrawCount: isEraMilestone ? 2 : 1,
        minRpeGate: 7.5,
        windowDays: isEraMilestone ? 8 : null,
      };
    case 3:
      return {
        era: 3,
        tier: 'elite',
        label: 'Elite',
        badge: isEraMilestone ? 'GUARDIÃO DE ERA • ERA 3' : 'ELITE • ERA 3',
        isEraMilestone,
        overloadMinMultiplier: 1.15,
        overloadMaxMultiplier: 1.20,
        singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
        conditionsCount: isEraMilestone ? 3 : 2,
        sportsToDrawCount: isEraMilestone ? 2 : 1,
        minRpeGate: 8,
        windowDays: isEraMilestone ? 10 : 7,
      };
    case 4:
      return {
        era: 4,
        tier: 'brutal',
        label: 'Brutal',
        badge: isEraMilestone ? 'GUARDIÃO DE ERA • ERA 4' : 'BRUTAL • ERA 4',
        isEraMilestone,
        overloadMinMultiplier: 1.18,
        overloadMaxMultiplier: 1.24,
        singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
        conditionsCount: isEraMilestone ? 3 : 2,
        sportsToDrawCount: isEraMilestone ? 2 : 1,
        minRpeGate: 8,
        windowDays: isEraMilestone ? 12 : 10,
      };
    case 5:
    default:
      return {
        era: 5,
        tier: 'lendario',
        label: 'Lendário',
        badge: isEraMilestone ? 'RAID FINAL • ERA 5' : 'LENDÁRIO • ERA 5',
        isEraMilestone,
        overloadMinMultiplier: 1.20,
        overloadMaxMultiplier: 1.28,
        singleSessionMaxCapMultiplier: SINGLE_SESSION_OVERLOAD_CAP,
        conditionsCount: 3,
        sportsToDrawCount: 2,
        minRpeGate: 8,
        windowDays: isEraMilestone ? 14 : 10,
      };
  }
}

/**
 * Baselines seguras para quando uma modalidade ativa é sorteada mas o atleta ainda tem 0 sessões nela.
 */
export interface ZeroHistorySportBaseline {
  durationMinutes: number;
  srpeLoadAu: number;
  runningDistanceKm: number;
  runningPaceSecPerKm: number;
  cyclingDistanceKm: number;
  swimmingDistanceM: number;
  boxingRounds: number;
  jiujitsuDurationMin: number;
  fitdanceDurationMin: number;
  fitdanceSongs: number;
  strengthVolumeKg: number;
  strengthDensityKgMin: number;
  strengthValidSets: number;
}

export function getSafeZeroSessionBaseline(era: 1 | 2 | 3 | 4 | 5): ZeroHistorySportBaseline {
  const scale = 1 + (era - 1) * 0.12;
  return {
    durationMinutes: Math.round(40 * scale),
    srpeLoadAu: Math.round(280 * scale),
    runningDistanceKm: Number((3.5 * scale).toFixed(1)),
    runningPaceSecPerKm: Math.max(270, Math.round(390 - (era - 1) * 18)),
    cyclingDistanceKm: Math.round(15 * scale),
    swimmingDistanceM: Math.round(800 * scale),
    boxingRounds: Math.round(8 * scale),
    jiujitsuDurationMin: Math.round(45 * scale),
    fitdanceDurationMin: Math.round(42 * scale),
    fitdanceSongs: Math.round(10 * scale),
    strengthVolumeKg: Math.round(2400 * scale),
    strengthDensityKgMin: Math.round(55 * scale),
    strengthValidSets: Math.round(12 * scale),
  };
}

/**
 * Regiões anatômicas que, quando em lesão grave (severidade >= 7/10 e ativa/em recuperação),
 * bloqueiam o sorteio direto daquela modalidade para proteger a integridade física do atleta.
 */
export const SPORT_SEVERE_INJURY_REGIONS: Record<string, readonly string[]> = {
  running: ['joelho', 'tornozelo', 'pe', 'panturrilha', 'posterior_coxa', 'quadril', 'canela'],
  football: ['joelho', 'tornozelo', 'pe', 'posterior_coxa', 'quadril', 'adutor'],
  futevolei: ['joelho', 'tornozelo', 'pe', 'lombar', 'posterior_coxa'],
  cycling: ['joelho', 'quadril', 'lombar'],
  swimming: ['ombro', 'cervical', 'cotovelo'],
  boxing: ['ombro', 'punho', 'mao', 'cotovelo'],
  jiujitsu: ['ombro', 'joelho', 'cervical', 'lombar', 'cotovelo', 'punho'],
  fitdance: ['joelho', 'tornozelo', 'pe'],
  strength: ['lombar'],
};

export function normalizeInjuryRegionToken(region: string): string {
  return region
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function doesSportConflictWithSevereInjury(
  sportKey: string,
  severeRegions: readonly string[]
): boolean {
  if (severeRegions.length === 0) return false;
  const blockedTokens = SPORT_SEVERE_INJURY_REGIONS[sportKey] ?? [];
  if (blockedTokens.length === 0) return false;

  const normalizedActive = severeRegions.map(normalizeInjuryRegionToken);
  return blockedTokens.some((blocked) =>
    normalizedActive.some((active) => active.includes(blocked) || blocked.includes(active))
  );
}
