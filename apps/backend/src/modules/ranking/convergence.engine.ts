import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  CONVERGENCE_ROUTES,
  SYNERGY_TITLES_CATALOG,
  resolveConvergenceStep,
  resolveDomainProgressByXp,
  resolveHybridRouteForPair,
  resolveSpecialistRoute,
  resolveSportDomain,
  type AthleticDomainId,
  type ConvergenceBuildMode,
  type ConvergenceRouteDefinition,
  type ConvergenceStateDTO,
  type DomainProgressDTO,
  type DomainSportBreakdownItem,
  type EquippedSynergyTitleBadge,
  type FastestConvergenceStepHint,
  type ResolvedDomainLevelProgress,
  type SynergyTitleStatusDTO,
} from '@pacelog/shared';

export interface ConvergenceSportStatInput {
  sportKey: string;
  sportName: string;
  domain?: string | null;
  isActive: boolean;
  xp: number;
  recent60dXp: number;
  sessionsCount: number;
}

export interface ComputeConvergenceEngineInput {
  sportStats: ConvergenceSportStatInput[];
  manualFocusDomains?: AthleticDomainId[];
  equippedSynergyTitleId?: string | null;
  /** Permite injetar XP direto por domínio em testes unitários matemáticos */
  overrideDomainXp?: Partial<Record<AthleticDomainId, number>>;
  overrideRecent60dDomainXp?: Partial<Record<AthleticDomainId, number>>;
}

export function computeConvergenceState(
  input: ComputeConvergenceEngineInput
): ConvergenceStateDTO {
  // 1. Filtra ESTRITAMENTE esportes ativos
  const activeSportStats = input.sportStats.filter((s) => s.isActive);

  // Agrupa estatísticas por domínio
  const domainRawXp: Record<AthleticDomainId, number> = {
    strength: 0,
    combat: 0,
    endurance: 0,
    agility: 0,
  };
  const domainRecentXp: Record<AthleticDomainId, number> = {
    strength: 0,
    combat: 0,
    endurance: 0,
    agility: 0,
  };
  const domainEnabled: Record<AthleticDomainId, boolean> = {
    strength: false,
    combat: false,
    endurance: false,
    agility: false,
  };
  const domainSportsMap: Record<AthleticDomainId, ConvergenceSportStatInput[]> = {
    strength: [],
    combat: [],
    endurance: [],
    agility: [],
  };

  for (const stat of activeSportStats) {
    const dom = resolveSportDomain(stat.sportKey, stat.domain, stat.sportName);
    domainEnabled[dom] = true;
    domainRawXp[dom] += Math.max(0, Math.round(stat.xp));
    domainRecentXp[dom] += Math.max(0, Math.round(stat.recent60dXp));
    domainSportsMap[dom].push(stat);
  }

  // Overrides opcionais para testes puros
  if (input.overrideDomainXp) {
    for (const dom of ATHLETIC_DOMAINS) {
      const val = input.overrideDomainXp[dom];
      if (typeof val === 'number') {
        domainRawXp[dom] = Math.max(0, Math.round(val));
        domainEnabled[dom] = true;
      }
    }
  }
  if (input.overrideRecent60dDomainXp) {
    for (const dom of ATHLETIC_DOMAINS) {
      const val = input.overrideRecent60dDomainXp[dom];
      if (typeof val === 'number') {
        domainRecentXp[dom] = Math.max(0, Math.round(val));
      }
    }
  }

  let enabledDomains = ATHLETIC_DOMAINS.filter((d) => domainEnabled[d]);
  if (enabledDomains.length === 0) {
    // Fallback seguro caso o usuário ainda não tenha nenhum esporte marcado
    domainEnabled.strength = true;
    enabledDomains = ['strength'];
  }

  // 2. Distribuição de XP recente (60 dias) com fallback para XP acumulado total
  const sumRecent60d = enabledDomains.reduce((acc, d) => acc + domainRecentXp[d], 0);
  const sumAllTime = enabledDomains.reduce((acc, d) => acc + domainRawXp[d], 0);
  const useRecentWindow = sumRecent60d > 0;
  const totalWindowXp = useRecentWindow ? sumRecent60d : sumAllTime;

  const windowShare: Record<AthleticDomainId, number> = {
    strength: 0,
    combat: 0,
    endurance: 0,
    agility: 0,
  };
  for (const dom of enabledDomains) {
    const num = useRecentWindow ? domainRecentXp[dom] : domainRawXp[dom];
    windowShare[dom] = totalWindowXp > 0 ? num / totalWindowXp : 0;
  }

  // Ordena domínios ativos por relevância (XP recente -> XP total -> ordem canônica)
  const rankedEnabledDomains = [...enabledDomains].sort((a, b) => {
    const diffRecent = domainRecentXp[b] - domainRecentXp[a];
    if (diffRecent !== 0) return diffRecent;
    const diffTotal = domainRawXp[b] - domainRawXp[a];
    if (diffTotal !== 0) return diffTotal;
    return ATHLETIC_DOMAINS.indexOf(a) - ATHLETIC_DOMAINS.indexOf(b);
  });

  // 3. Detecção da Build Efetiva (ou aplicação de Foco Manual)
  const validManualFocus = (input.manualFocusDomains ?? [])
    .filter((d, idx, arr) => domainEnabled[d] && arr.indexOf(d) === idx)
    .slice(0, 2);

  const isManualFocus = validManualFocus.length > 0;
  let buildMode: ConvergenceBuildMode;
  let route: ConvergenceRouteDefinition;
  let guidingDomains: AthleticDomainId[];

  if (isManualFocus) {
    if (validManualFocus.length === 1) {
      buildMode = 'specialist';
      guidingDomains = [validManualFocus[0]];
      route = resolveSpecialistRoute(validManualFocus[0]);
    } else {
      buildMode = 'hybrid';
      guidingDomains = [validManualFocus[0], validManualFocus[1]];
      route = resolveHybridRouteForPair(validManualFocus[0], validManualFocus[1]);
    }
  } else if (totalWindowXp === 0) {
    // Atleta recém-chegado (0 XP): define pela quantidade de domínios com esportes habilitados
    if (enabledDomains.length === 1) {
      buildMode = 'specialist';
      guidingDomains = [enabledDomains[0]];
      route = resolveSpecialistRoute(enabledDomains[0]);
    } else if (enabledDomains.length === 2) {
      buildMode = 'hybrid';
      guidingDomains = [enabledDomains[0], enabledDomains[1]];
      route = resolveHybridRouteForPair(enabledDomains[0], enabledDomains[1]);
    } else {
      buildMode = 'polyathlete';
      guidingDomains = [...rankedEnabledDomains];
      route = CONVERGENCE_ROUTES.trilha_avatar;
    }
  } else {
    const relevantPolyDomains = rankedEnabledDomains.filter((d) => windowShare[d] >= 0.15);
    const top1 = rankedEnabledDomains[0];
    const top2 = rankedEnabledDomains[1];

    if (relevantPolyDomains.length >= 3) {
      buildMode = 'polyathlete';
      guidingDomains = [...rankedEnabledDomains];
      route = CONVERGENCE_ROUTES.trilha_avatar;
    } else if (rankedEnabledDomains.length === 1 || windowShare[top1] >= 0.7 || !top2) {
      buildMode = 'specialist';
      guidingDomains = [top1];
      route = resolveSpecialistRoute(top1);
    } else {
      buildMode = 'hybrid';
      guidingDomains = [top1, top2];
      route = resolveHybridRouteForPair(top1, top2);
    }
  }

  // 4. Bônus de Versatilidade (+5% para 1 domínio extra com XP, +10% para 2+ domínios extras com XP)
  const guidingPrimaryPair =
    buildMode === 'specialist' ? guidingDomains.slice(0, 1) : guidingDomains.slice(0, 2);
  const extraDomainsWithXp = enabledDomains.filter(
    (d) => !guidingPrimaryPair.includes(d) && domainRawXp[d] > 0
  );
  const versatilityBonusPercent =
    extraDomainsWithXp.length >= 2 ? 10 : extraDomainsWithXp.length === 1 ? 5 : 0;
  const versatilityMultiplier = 1 + versatilityBonusPercent / 100;

  // Resolve progresso 1..25 de cada um dos 4 domínios (aplicando bônus de versatilidade nos domínios principais)
  const resolvedByDomain = {} as Record<AthleticDomainId, ResolvedDomainLevelProgress>;
  for (const dom of ATHLETIC_DOMAINS) {
    const effectiveXp = guidingPrimaryPair.includes(dom)
      ? Math.round(domainRawXp[dom] * versatilityMultiplier)
      : domainRawXp[dom];
    resolvedByDomain[dom] = resolveDomainProgressByXp(dom, effectiveXp);
  }

  // 5. Matemática de Convergência (Zero Travas Injustas)
  const effectiveDomainLevel: Record<AthleticDomainId, number> = {
    strength: resolvedByDomain.strength.level,
    combat: resolvedByDomain.combat.level,
    endurance: resolvedByDomain.endurance.level,
    agility: resolvedByDomain.agility.level,
  };
  const cappedByBalance: Record<AthleticDomainId, boolean> = {
    strength: false,
    combat: false,
    endurance: false,
    agility: false,
  };

  let convergenceLevel = 1;
  let convergenceProgressPct = 0;
  let xpToNextConvergenceLevel = 0;
  let balanceNotice: string | null = null;
  let fastestNextStepHint: FastestConvergenceStepHint | null = null;
  let transcendenceBonusLevels = 0;

  if (buildMode === 'specialist') {
    const dA = guidingDomains[0];
    const progA = resolvedByDomain[dA];
    const metaA = ATHLETIC_DOMAIN_META[dA];

    if (progA.progressPercent < 50) {
      convergenceLevel = progA.level * 2 - 1;
      convergenceProgressPct = Math.min(99, progA.progressPercent * 2);
      const halfSpan = Math.max(1, Math.ceil(progA.xpForNextLevel / 2));
      xpToNextConvergenceLevel = Math.max(1, halfSpan - progA.xpIntoLevel);
      fastestNextStepHint = {
        domain: dA,
        domainName: metaA.name,
        xpNeeded: xpToNextConvergenceLevel,
        summary: `+${xpToNextConvergenceLevel} XP em ${metaA.name} para avançar à Fase II`,
      };
    } else {
      convergenceLevel = progA.level * 2;
      if (progA.isMastered25) {
        convergenceProgressPct = 100;
        xpToNextConvergenceLevel = 0;
      } else {
        convergenceProgressPct = Math.min(99, (progA.progressPercent - 50) * 2);
        xpToNextConvergenceLevel = Math.max(1, progA.xpRemainingToNextLevel);
        fastestNextStepHint = {
          domain: dA,
          domainName: metaA.name,
          xpNeeded: xpToNextConvergenceLevel,
          summary: `+${xpToNextConvergenceLevel} XP em ${metaA.name} para alcançar Nv. ${progA.level + 1} (${progA.nextTier?.title ?? 'Ápice'})`,
        };
      }
    }
  } else {
    // Híbrida (2 domínios) ou Poliatleta (Top 2 domínios + Bônus de Transcendência do 3º e 4º)
    const dA = guidingDomains[0];
    const dB = guidingDomains[1] ?? guidingDomains[0];
    const progA = resolvedByDomain[dA];
    const progB = resolvedByDomain[dB];
    const metaA = ATHLETIC_DOMAIN_META[dA];
    const metaB = ATHLETIC_DOMAIN_META[dB];

    const effA = Math.min(progA.level, progB.level + 3);
    const effB = Math.min(progB.level, progA.level + 3);
    effectiveDomainLevel[dA] = effA;
    effectiveDomainLevel[dB] = effB;
    cappedByBalance[dA] = effA < progA.level;
    cappedByBalance[dB] = effB < progB.level;

    const bothMastered25 = progA.isMastered25 && progB.isMastered25;
    const baseLevel = bothMastered25 ? 50 : Math.min(49, effA + effB - 1);

    if (progA.level > progB.level + 3) {
      balanceNotice = `Suba ${metaB.name} para Nv. ${progB.level + 1} para liberar o restante do seu potencial de ${metaA.name} em ${route.name}.`;
    } else if (progB.level > progA.level + 3) {
      balanceNotice = `Suba ${metaA.name} para Nv. ${progA.level + 1} para liberar o restante do seu potencial de ${metaB.name} em ${route.name}.`;
    }

    if (buildMode === 'polyathlete') {
      const dC = rankedEnabledDomains[2];
      const dD = rankedEnabledDomains[3];
      const lvlC = dC ? resolvedByDomain[dC].level : 0;
      const lvlD = dD ? resolvedByDomain[dD].level : 0;
      transcendenceBonusLevels = Math.min(10, Math.floor((lvlC + lvlD) / 5));
      convergenceLevel = Math.min(60, baseLevel + transcendenceBonusLevels);
    } else {
      convergenceLevel = baseLevel;
    }

    // Cálculo de progresso e próximo passo mais rápido
    if (convergenceLevel >= route.maxLevel) {
      convergenceProgressPct = 100;
      xpToNextConvergenceLevel = 0;
    } else if (cappedByBalance[dA]) {
      convergenceProgressPct = progB.progressPercent;
      xpToNextConvergenceLevel = Math.max(1, progB.xpRemainingToNextLevel);
      fastestNextStepHint = {
        domain: dB,
        domainName: metaB.name,
        xpNeeded: xpToNextConvergenceLevel,
        summary: `Suba ${metaB.name} (+${xpToNextConvergenceLevel} XP) para Nv. ${progB.level + 1} e destrave +2 níveis na rota`,
      };
    } else if (cappedByBalance[dB]) {
      convergenceProgressPct = progA.progressPercent;
      xpToNextConvergenceLevel = Math.max(1, progA.xpRemainingToNextLevel);
      fastestNextStepHint = {
        domain: dA,
        domainName: metaA.name,
        xpNeeded: xpToNextConvergenceLevel,
        summary: `Suba ${metaA.name} (+${xpToNextConvergenceLevel} XP) para Nv. ${progA.level + 1} e destrave +2 níveis na rota`,
      };
    } else if (progA.level === 25 && progB.level === 25 && !bothMastered25) {
      convergenceProgressPct = Math.round((progA.progressPercent + progB.progressPercent) / 2);
      xpToNextConvergenceLevel = Math.max(
        1,
        progA.xpRemainingToNextLevel + progB.xpRemainingToNextLevel
      );
      const targetProg =
        !progA.isMastered25 && progA.xpRemainingToNextLevel <= progB.xpRemainingToNextLevel
          ? progA
          : progB;
      const targetMeta = ATHLETIC_DOMAIN_META[targetProg.domain];
      fastestNextStepHint = {
        domain: targetProg.domain,
        domainName: targetMeta.name,
        xpNeeded: xpToNextConvergenceLevel,
        summary: `Complete 100% da barra do Nv. 25 em ${metaA.name} e ${metaB.name} para selar o Nv. 50`,
      };
    } else {
      const candidates = [progA, progB].filter((p) => p.level < 25);
      if (candidates.length > 0) {
        candidates.sort((x, y) => x.xpRemainingToNextLevel - y.xpRemainingToNextLevel);
        const fastest = candidates[0];
        const fastestMeta = ATHLETIC_DOMAIN_META[fastest.domain];
        convergenceProgressPct = Math.max(...candidates.map((c) => c.progressPercent));
        xpToNextConvergenceLevel = Math.max(1, fastest.xpRemainingToNextLevel);
        fastestNextStepHint = {
          domain: fastest.domain,
          domainName: fastestMeta.name,
          xpNeeded: xpToNextConvergenceLevel,
          summary: `Caminho mais rápido: +${xpToNextConvergenceLevel} XP em ${fastestMeta.name} (rumo a ${fastest.nextTier?.title ?? `Nv. ${fastest.level + 1}`})`,
        };
      } else if (buildMode === 'polyathlete') {
        // Base 50 concluída; avanço restante vem dos domínios 3 e 4 (Era 6)
        const extraCands = rankedEnabledDomains
          .slice(2)
          .map((d) => resolvedByDomain[d])
          .filter((p) => p.level < 25);
        if (extraCands.length > 0) {
          extraCands.sort((x, y) => x.xpRemainingToNextLevel - y.xpRemainingToNextLevel);
          const fastest = extraCands[0];
          const fastestMeta = ATHLETIC_DOMAIN_META[fastest.domain];
          convergenceProgressPct = fastest.progressPercent;
          xpToNextConvergenceLevel = Math.max(1, fastest.xpRemainingToNextLevel);
          fastestNextStepHint = {
            domain: fastest.domain,
            domainName: fastestMeta.name,
            xpNeeded: xpToNextConvergenceLevel,
            summary: `Era 6: evolua ${fastestMeta.name} (+${xpToNextConvergenceLevel} XP) para ampliar o Bônus de Transcendência`,
          };
        }
      }
    }
  }

  const currentStep = resolveConvergenceStep(route, convergenceLevel);
  const nextStep =
    convergenceLevel < route.maxLevel
      ? resolveConvergenceStep(route, convergenceLevel + 1)
      : null;

  // 6. Monta DTO dos 4 Domínios (com breakdown percentual por esporte ativo)
  const guidingSetForTag = new Set<AthleticDomainId>(
    buildMode === 'polyathlete' ? rankedEnabledDomains : guidingPrimaryPair
  );

  const domains: DomainProgressDTO[] = ATHLETIC_DOMAINS.map((dom) => {
    const meta = ATHLETIC_DOMAIN_META[dom];
    const prog = resolvedByDomain[dom];
    const sportsInDomain = domainSportsMap[dom];
    const sumSportXp = sportsInDomain.reduce((acc, s) => acc + Math.max(0, s.xp), 0);

    const sportBreakdown: DomainSportBreakdownItem[] = sportsInDomain
      .map((s) => ({
        sportKey: s.sportKey,
        sportName: s.sportName,
        xp: Math.max(0, Math.round(s.xp)),
        sharePercent:
          sumSportXp > 0
            ? Math.min(100, Math.max(0, Math.round((Math.max(0, s.xp) / sumSportXp) * 100)))
            : sportsInDomain.length > 0
              ? Math.round(100 / sportsInDomain.length)
              : 0,
        sessionsCount: s.sessionsCount,
      }))
      .sort((a, b) => b.xp - a.xp || b.sessionsCount - a.sessionsCount);

    return {
      domain: dom,
      name: meta.name,
      shortName: meta.shortName,
      accentColor: meta.accentColor,
      isEnabled: domainEnabled[dom],
      isGuiding: domainEnabled[dom] && guidingSetForTag.has(dom),
      xp: prog.xp,
      recent60dXp: domainRecentXp[dom],
      recent60dSharePercent: Math.min(100, Math.max(0, Math.round(windowShare[dom] * 100))),
      level: prog.level,
      effectiveLevel: effectiveDomainLevel[dom],
      isCappedByBalance: cappedByBalance[dom],
      era: prog.era,
      tierTitle: prog.tier.title,
      universe: prog.tier.universe,
      universeLabel: prog.tier.universeLabel,
      progressPercent: prog.progressPercent,
      xpRemainingToNextLevel: prog.xpRemainingToNextLevel,
      nextTierTitle: prog.nextTier ? prog.nextTier.title : null,
      sportBreakdown,
    };
  });

  // 7. Avalia Coleção de Títulos de Sinergia
  let equippedSynergyTitle: EquippedSynergyTitleBadge | null = null;
  const synergyTitles: SynergyTitleStatusDTO[] = SYNERGY_TITLES_CATALOG.map((spec) => {
    let unlocked = false;
    let progressPercent = 0;

    if (spec.anyDomainsCount) {
      const { count, minLevel } = spec.anyDomainsCount;
      const sortedLvls = ATHLETIC_DOMAINS.map((d) =>
        domainEnabled[d] ? resolvedByDomain[d].level : 0
      ).sort((a, b) => b - a);
      const topN = sortedLvls.slice(0, count);
      unlocked = topN.every((lvl) => lvl >= minLevel);
      const sumRatios = topN.reduce((acc, lvl) => acc + Math.min(1, lvl / minLevel), 0);
      progressPercent = Math.round((sumRatios / count) * 100);
    } else {
      unlocked = spec.requirements.every(
        (req) => domainEnabled[req.domain] && resolvedByDomain[req.domain].level >= req.minLevel
      );
      const sumRatios = spec.requirements.reduce((acc, req) => {
        const curr = domainEnabled[req.domain] ? resolvedByDomain[req.domain].level : 0;
        return acc + Math.min(1, curr / req.minLevel);
      }, 0);
      progressPercent =
        spec.requirements.length > 0
          ? Math.round((sumRatios / spec.requirements.length) * 100)
          : 0;
    }

    const isEquipped = unlocked && input.equippedSynergyTitleId === spec.id;
    if (isEquipped) {
      equippedSynergyTitle = {
        id: spec.id,
        title: spec.title,
        accentColor: spec.accentColor,
      };
    }

    return {
      id: spec.id,
      title: spec.title,
      subtitle: spec.subtitle,
      universe: spec.universe,
      accentColor: spec.accentColor,
      unlocked,
      equipped: isEquipped,
      progressPercent: unlocked ? 100 : Math.min(99, progressPercent),
    };
  });

  return {
    routeId: route.id,
    routeName: route.name,
    routeTagline: route.tagline,
    buildMode,
    isManualFocus,
    manualFocusDomains: validManualFocus,
    level: convergenceLevel,
    maxLevel: route.maxLevel,
    era: currentStep.era,
    eraName: currentStep.eraName,
    classTitle: currentStep.fullTitle,
    baseClassTitle: currentStep.baseTitle,
    degreeRoman: currentStep.degreeRoman,
    universe: currentStep.universe,
    universeLabel: currentStep.universeLabel,
    accentColor: currentStep.accentColor,
    progressPercent: Math.max(0, Math.min(100, convergenceProgressPct)),
    nextClassTitle: nextStep ? nextStep.fullTitle : null,
    xpToNextConvergenceLevel,
    guidingDomains:
      buildMode === 'polyathlete' ? rankedEnabledDomains : guidingPrimaryPair,
    activeDomainsCount: enabledDomains.length,
    versatilityBonusPercent,
    transcendenceBonusLevels,
    balanceNotice,
    fastestNextStepHint,
    domains,
    synergyTitles,
    equippedSynergyTitle,
  };
}
