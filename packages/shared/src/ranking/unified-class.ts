import type { SportKey } from '../index.js';
import type { ConvergenceStateDTO } from './ranking.types.js';
import { resolveAthleteBuild } from './talent-tree.catalog.js';

export interface UnifiedAthleteClass {
  id: string;
  name: string;
  tagline: string;
  accentColor: string;
}

/**
 * Fonte única de verdade para a Classe / Build do atleta, compartilhada entre
 * Patamar (RankingSummary), Auditoria (RankDetailsPage) e Árvore de Talentos (TalentTree).
 *
 * - Quando o atleta já possui XP real nos domínios ou definiu foco manual, usa a rota
 *   detectada pelo motor de domínios (ex.: Vanguarda Híbrida, Caminho do Taijutsu).
 * - Quando ainda está no onboarding / sem sessões registradas, usa a composição inicial
 *   dos esportes ativos (ex.: Combate Híbrido, Forjador de Ferro).
 */
export function resolveUnifiedAthleteClass(params: {
  convergence?: ConvergenceStateDTO | null;
  activeSports: readonly SportKey[];
}): UnifiedAthleteClass {
  const { convergence, activeSports } = params;
  const hasRealDomainActivity = Boolean(
    convergence?.domains.some((d) => d.xp > 0)
  );

  if (convergence && (convergence.isManualFocus || hasRealDomainActivity)) {
    return {
      id: convergence.routeId,
      name: convergence.routeName,
      tagline: convergence.routeTagline,
      accentColor: convergence.accentColor,
    };
  }

  const fallbackBuild = resolveAthleteBuild([...activeSports]);
  return {
    id: fallbackBuild.id,
    name: fallbackBuild.name,
    tagline: fallbackBuild.tagline,
    accentColor: fallbackBuild.accentColor,
  };
}
