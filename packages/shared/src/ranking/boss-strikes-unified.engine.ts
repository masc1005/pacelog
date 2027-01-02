import type {
  EvaluatedUnifiedStrike,
  SessionStrikeSettlement,
  SessionStrikeSettlementInput,
  StrikeCandidatePoolInput,
  UnifiedStrikeCandidate,
  UnifiedStrikeProgress,
} from './boss-strikes-unified.types.js';

const EFFECTS = {
  direct: { min: 5, max: 10, cap: 25, heal: 3, healCap: 9 },
  flank: { min: 3, max: 5, cap: 15, heal: 1, healCap: 3 },
  xp_shadow: { min: 10, max: 15, cap: 40, heal: 0, healCap: 0 },
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function defaultEffect(mode: StrikeCandidatePoolInput['mode'], index: number): number {
  const rules = EFFECTS[mode];
  return Math.min(rules.max, rules.min + (index % (rules.max - rules.min + 1)));
}

/** Constrói alvos e efeitos determinísticos para a IA apenas selecionar e narrar. */
export function buildStrikeCandidatePool(input: StrikeCandidatePoolInput): UnifiedStrikeCandidate[] {
  const seenMetrics = new Set<string>();
  const candidates: UnifiedStrikeCandidate[] = [];
  for (const metric of input.metrics) {
    if (
      !metric.metricKey.trim() ||
      !Number.isFinite(metric.targetValue) ||
      metric.targetValue < 0 ||
      seenMetrics.has(metric.metricKey)
    ) {
      continue;
    }
    seenMetrics.add(metric.metricKey);
    const index = candidates.length;
    candidates.push({
      id: `${input.activity}:${metric.metricKey}`,
      activity: input.activity,
      metricKey: metric.metricKey,
      targetValue: metric.targetValue,
      comparator: metric.comparator ?? 'gte',
      unit: metric.unit,
      effectPct: input.mode === 'xp_shadow' ? 0 : defaultEffect(input.mode, index),
      effectXp: input.mode === 'xp_shadow' ? defaultEffect(input.mode, index) : 0,
    });
  }
  return candidates;
}

/** Avalia desafios já selecionados usando apenas os valores atuais da sessão. */
export function evaluateStrikeProgress(
  candidates: readonly UnifiedStrikeCandidate[],
  metrics: Readonly<Record<string, number | null | undefined>>
): UnifiedStrikeProgress {
  const strikes: EvaluatedUnifiedStrike[] = candidates.map((candidate) => {
    const rawValue = metrics[candidate.metricKey];
    const currentValue = typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : 0;
    const completed =
      candidate.comparator === 'lte'
        ? currentValue > 0 && currentValue <= candidate.targetValue
        : currentValue >= candidate.targetValue;
    return { candidate, completed, currentValue };
  });
  const hitsLanded = strikes.filter((strike) => strike.completed).length;
  return {
    strikes,
    hitsLanded,
    missedStrikesCount: strikes.length - hitsLanded,
    totalStrikes: strikes.length,
  };
}

/** Liquida dano, cura ou XP uma única vez a partir do snapshot da sessão. */
export function settleSessionBossStrikes(input: SessionStrikeSettlementInput): SessionStrikeSettlement {
  const rules = EFFECTS[input.mode];
  const initialBossHpPct = clamp(input.initialBossHpPct, 0, 100);
  const completed = new Set(input.completedCandidateIds);
  const hitsLanded = input.strikes.filter((strike) => completed.has(strike.id)).length;
  const missedStrikesCount = input.strikes.length - hitsLanded;

  if (input.mode === 'xp_shadow') {
    const appliedBonusXp = Math.min(
      40,
      input.strikes.reduce(
        (total, strike) => total + (completed.has(strike.id) ? clamp(strike.effectXp, rules.min, rules.max) : 0),
        0
      )
    );
    return {
      mode: input.mode,
      hitsLanded,
      missedStrikesCount,
      appliedDamagePct: 0,
      appliedHealPct: 0,
      appliedBonusXp,
      initialBossHpPct,
      finalBossHpPct: initialBossHpPct,
      healBlockedByFullHp: false,
      healBlockedByKnockout: false,
      healBlockedByReadinessShield: false,
      flankFloorClamped: false,
      bossDefeated: false,
    };
  }

  const rawDamage = input.strikes.reduce(
    (total, strike) => total + (completed.has(strike.id) ? clamp(strike.effectPct, rules.min, rules.max) : 0),
    Math.max(0, input.baseDamagePct ?? 0)
  );
  const damage = Math.min(rules.cap, rawDamage);
  const hpAfterDamage = Math.max(0, initialBossHpPct - damage);
  const bossDefeated = input.mode === 'direct' && initialBossHpPct > 0 && hpAfterDamage === 0;
  const flankFloorClamped = input.mode === 'flank' && initialBossHpPct >= 1 && hpAfterDamage < 1;
  const finalHpAfterDamage = flankFloorClamped ? 1 : hpAfterDamage;
  const healBlockedByFullHp = initialBossHpPct >= 100;
  const healBlockedByKnockout = bossDefeated;
  const healBlockedByReadinessShield = input.readinessAtStart !== null && input.readinessAtStart < 50;
  const rawHeal = Math.min(rules.healCap, missedStrikesCount * rules.heal);
  const appliedHealPct =
    healBlockedByFullHp || healBlockedByKnockout || healBlockedByReadinessShield
      ? 0
      : Math.min(rawHeal, 100 - finalHpAfterDamage);
  const finalBossHpPct = clamp(finalHpAfterDamage + appliedHealPct, 0, 100);

  return {
    mode: input.mode,
    hitsLanded,
    missedStrikesCount,
    appliedDamagePct: initialBossHpPct - finalHpAfterDamage,
    appliedHealPct,
    appliedBonusXp: 0,
    initialBossHpPct,
    finalBossHpPct,
    healBlockedByFullHp,
    healBlockedByKnockout,
    healBlockedByReadinessShield,
    flankFloorClamped,
    bossDefeated,
  };
}
