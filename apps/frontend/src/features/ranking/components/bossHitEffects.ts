import type { ConvergenceRouteId } from '@pacelog/shared';

export type BossHitTier = 'light' | 'heavy' | 'critical' | 'finisher';
export type ClassStrikeStyle = 'smash' | 'combo' | 'wind_slash' | 'lightning' | 'cosmic';

export interface ClassStrikeProfile {
  style: ClassStrikeStyle;
  accentColor: string;
  secondaryColor: string;
  trailColor: string;
  flashRgb: string;
  borderColor: string;
  tierLabels: Record<BossHitTier, string>;
}

const ROUTE_TO_STRIKE_STYLE: Record<ConvergenceRouteId, ClassStrikeStyle> = {
  // Força / Impacto Sísmico
  specialist_strength: 'smash',
  vanguarda_hibrida: 'smash',
  forca_fluxo: 'smash',
  // Combate / Rajada Marcial
  specialist_combat: 'combo',
  caminho_taijutsu: 'combo',
  reflexo_dominio: 'combo',
  // Fôlego / Corte de Vento & Respiração
  specialist_endurance: 'wind_slash',
  trilha_shinobi: 'wind_slash',
  respiracao_fluidez: 'wind_slash',
  // Agilidade & Ritmo / Relâmpago
  specialist_agility: 'lightning',
  // Poliatleta / Convergência Elemental
  trilha_avatar: 'cosmic',
};

export const CLASS_STRIKE_PROFILES: Record<ClassStrikeStyle, ClassStrikeProfile> = {
  smash: {
    style: 'smash',
    accentColor: '#9B7BFF',
    secondaryColor: '#C4B5FD',
    trailColor: '#C4B5FD',
    flashRgb: '155, 123, 255',
    borderColor: 'rgba(155, 123, 255, 0.75)',
    tierLabels: {
      light: 'IMPACTO • ',
      heavy: 'ESMAGAMENTO • ',
      critical: 'TERREMOTO! ',
      finisher: 'COLAPSO TOTAL! ',
    },
  },
  combo: {
    style: 'combo',
    accentColor: '#FF6B4A',
    secondaryColor: '#FB923C',
    trailColor: '#FDBA74',
    flashRgb: '255, 107, 74',
    borderColor: 'rgba(255, 107, 74, 0.8)',
    tierLabels: {
      light: 'GOLPE • ',
      heavy: 'COMBO MARCIAL • ',
      critical: 'DEVASTADOR! ',
      finisher: 'NOCAUTE! ',
    },
  },
  wind_slash: {
    style: 'wind_slash',
    accentColor: '#38BDF8',
    secondaryColor: '#22D3EE',
    trailColor: '#7DD3FC',
    flashRgb: '56, 189, 248',
    borderColor: 'rgba(56, 189, 248, 0.8)',
    tierLabels: {
      light: 'CORTE • ',
      heavy: 'RAJADA • ',
      critical: 'RESPIRAÇÃO TOTAL! ',
      finisher: 'CORTE SUPERSÔNICO! ',
    },
  },
  lightning: {
    style: 'lightning',
    accentColor: '#C8FF47',
    secondaryColor: '#FDE047',
    trailColor: '#FDE047',
    flashRgb: '200, 255, 71',
    borderColor: 'rgba(200, 255, 71, 0.85)',
    tierLabels: {
      light: 'FAÍSCA • ',
      heavy: 'DESCARGA • ',
      critical: 'TROVÃO! ',
      finisher: 'TEMPESTADE! ',
    },
  },
  cosmic: {
    style: 'cosmic',
    accentColor: '#E879F9',
    secondaryColor: '#38BDF8',
    trailColor: '#C8FF47',
    flashRgb: '168, 85, 247',
    borderColor: 'rgba(200, 255, 71, 0.85)',
    tierLabels: {
      light: 'PULSO • ',
      heavy: 'CONVERGÊNCIA • ',
      critical: 'ESTADO AVATAR! ',
      finisher: 'SUPERNOVA! ',
    },
  },
};

export function resolveClassStrikeProfile(
  routeId?: ConvergenceRouteId | string | null
): ClassStrikeProfile {
  if (routeId && routeId in ROUTE_TO_STRIKE_STYLE) {
    return CLASS_STRIKE_PROFILES[ROUTE_TO_STRIKE_STYLE[routeId as ConvergenceRouteId]];
  }
  return CLASS_STRIKE_PROFILES.combo;
}

export function resolveBossHitTier(damage: number, targetHp: number): {
  tier: BossHitTier;
  shakeClass: string;
  drainMs: number;
  trailMs: number;
  flashAlpha: number;
  intensityLevel: 1 | 2 | 3 | 4;
} {
  if (targetHp <= 0) {
    return {
      tier: 'finisher',
      shakeClass: 'boss-hit-shake-finisher',
      drainMs: 1800,
      trailMs: 2200,
      flashAlpha: 0.54,
      intensityLevel: 4,
    };
  }
  if (damage >= 65) {
    return {
      tier: 'critical',
      shakeClass: 'boss-hit-shake-critical',
      drainMs: 1600,
      trailMs: 1950,
      flashAlpha: 0.44,
      intensityLevel: 3,
    };
  }
  if (damage >= 30) {
    return {
      tier: 'heavy',
      shakeClass: 'boss-hit-shake-heavy',
      drainMs: 1350,
      trailMs: 1650,
      flashAlpha: 0.32,
      intensityLevel: 2,
    };
  }
  return {
    tier: 'light',
    shakeClass: 'boss-hit-shake-light',
    drainMs: 1100,
    trailMs: 1350,
    flashAlpha: 0.2,
    intensityLevel: 1,
  };
}
