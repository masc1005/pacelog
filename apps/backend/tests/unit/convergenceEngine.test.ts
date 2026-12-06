import { describe, expect, it } from 'vitest';
import {
  ATHLETIC_DOMAINS,
  CONVERGENCE_ROUTES,
  DOMAIN_LADDERS,
  listAllRouteSteps,
  resolveSportDomain,
} from '@pacelog/shared';
import { computeConvergenceState } from '../../src/modules/ranking/convergence.engine.js';

const sport = (sportKey: string, domain: string, xp: number, isActive = true, recent = xp) => ({
  sportKey,
  sportName: sportKey,
  domain,
  isActive,
  xp,
  recent60dXp: recent,
  sessionsCount: 5,
});

describe('Convergence Engine — catálogos', () => {
  it('4 domínios com 25 patamares estritamente crescentes (100 níveis)', () => {
    let total = 0;
    for (const d of ATHLETIC_DOMAINS) {
      const ladder = DOMAIN_LADDERS[d];
      expect(ladder).toHaveLength(25);
      for (let i = 1; i < ladder.length; i++) {
        expect(ladder[i].minXp).toBeGreaterThan(ladder[i - 1].minXp);
      }
      total += ladder.length;
    }
    expect(total).toBe(100);
  });

  it('todas as rotas resolvem passos 1..50 (e 1..60 para trilha_avatar)', () => {
    for (const route of Object.values(CONVERGENCE_ROUTES)) {
      const steps = listAllRouteSteps(route);
      expect(steps).toHaveLength(route.id === 'trilha_avatar' ? 60 : 50);
    }
  });

  it('mapeia esportes oficiais para domínios', () => {
    expect(resolveSportDomain('strength')).toBe('strength');
    expect(resolveSportDomain('boxing')).toBe('combat');
    expect(resolveSportDomain('swimming')).toBe('endurance');
    expect(resolveSportDomain('fitdance')).toBe('agility');
    expect(resolveSportDomain('custom_x', 'combat')).toBe('combat');
  });
});

describe('Convergence Engine — builds', () => {
  it('Especialista com 1 domínio ativo (1..50)', () => {
    const r = computeConvergenceState({ sportStats: [sport('strength', 'strength', 0)] });
    expect(r.buildMode).toBe('specialist');
    expect(r.level).toBe(1);
    expect(r.maxLevel).toBe(50);
    expect(r.activeDomainsCount).toBe(1);
  });

  it('Híbrida com 2 domínios: Caminho do Taijutsu e nível = A + B - 1', () => {
    const base = computeConvergenceState({
      sportStats: [sport('strength', 'strength', 0), sport('boxing', 'combat', 0)],
    });
    expect(base.buildMode).toBe('hybrid');
    expect(base.routeName).toBe('Caminho do Taijutsu');
    expect(base.maxLevel).toBe(50);
    expect(base.level).toBe(1);

    const mid = computeConvergenceState({
      sportStats: [sport('strength', 'strength', 3000), sport('boxing', 'combat', 3000)],
    });
    expect(mid.level).toBe(17);
  });

  it('Híbrida desbalanceada aplica teto suave e avisa', () => {
    const r = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 200000, true, 1000),
        sport('boxing', 'combat', 3000, true, 1000),
      ],
    });
    const lvls = r.domains.filter((d) => d.isEnabled).map((d) => d.level);
    const [hi, lo] = [Math.max(...lvls), Math.min(...lvls)];
    expect(hi - lo).toBeGreaterThan(3);
    expect(r.level).toBe(Math.min(hi, lo + 3) + lo - 1);
    expect(r.balanceNotice).toBeTruthy();
  });

  it('Poliatleta com 4 domínios ativos usa Trilha do Avatar até 60', () => {
    const r = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 3000),
        sport('boxing', 'combat', 3000),
        sport('running', 'endurance', 3000),
        sport('fitdance', 'agility', 3000),
      ],
    });
    expect(r.buildMode).toBe('polyathlete');
    expect(r.routeName).toBe('Trilha do Avatar');
    expect(r.maxLevel).toBe(60);
    expect(r.activeDomainsCount).toBe(4);
  });

  it('detecta especialista automaticamente quando um domínio concentra >= 70% do XP dos 60 dias', () => {
    const r = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 5000, true, 5000),
        sport('running', 'endurance', 300, true, 300),
        sport('boxing', 'combat', 100, true, 100),
      ],
    });
    expect(r.buildMode).toBe('specialist');
    expect(r.maxLevel).toBe(50);
  });

  it('foco manual fixa os domínios guia', () => {
    const r = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 3000),
        sport('boxing', 'combat', 3000),
        sport('running', 'endurance', 3000),
        sport('fitdance', 'agility', 3000),
      ],
      manualFocusDomains: ['strength', 'combat'],
    });
    expect(r.isManualFocus).toBe(true);
    expect(r.buildMode).toBe('hybrid');
    expect(r.maxLevel).toBe(50);
    expect(r.routeName).toBe('Caminho do Taijutsu');
  });
});

describe('Convergence Engine — filtro estrito de esportes ativos', () => {
  it('desativar remove XP/domínio e reativar restaura', () => {
    const off = computeConvergenceState({
      sportStats: [sport('strength', 'strength', 3000), sport('boxing', 'combat', 3000, false)],
    });
    expect(off.activeDomainsCount).toBe(1);
    expect(off.domains.find((d) => d.isEnabled === false)).toBeTruthy();

    const on = computeConvergenceState({
      sportStats: [sport('strength', 'strength', 3000), sport('boxing', 'combat', 3000, true)],
    });
    expect(on.activeDomainsCount).toBe(2);
    expect(on.buildMode).toBe('hybrid');
  });
});

describe('Convergence Engine — títulos de sinergia', () => {
  it('lista títulos e equipa título desbloqueado quando existir', () => {
    const r = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 200000, true, 1000),
        sport('boxing', 'combat', 200000, true, 1000),
      ],
    });
    expect(r.synergyTitles.length).toBeGreaterThan(0);
    const unlocked = r.synergyTitles.find((t: any) => t.unlocked);
    expect(unlocked).toBeTruthy();

    const equipped = computeConvergenceState({
      sportStats: [
        sport('strength', 'strength', 200000, true, 1000),
        sport('boxing', 'combat', 200000, true, 1000),
      ],
      equippedSynergyTitleId: (unlocked as any).id,
    });
    expect(equipped.equippedSynergyTitle).toBeTruthy();
  });
});
