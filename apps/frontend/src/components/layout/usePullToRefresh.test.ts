import { describe, expect, it } from 'vitest';
import {
  computeDampedPullDistance,
  isPullToRefreshEnabledPath,
  PULL_TO_REFRESH_MAX_PX,
} from './usePullToRefresh';

describe('usePullToRefresh — regras de rota e física do gesto', () => {
  it('habilita pull-to-refresh em todas as abas principais e desabilita em treinos ativos e formulários', () => {
    expect(isPullToRefreshEnabledPath('/')).toBe(true);
    expect(isPullToRefreshEnabledPath('/sessions')).toBe(true);
    expect(isPullToRefreshEnabledPath('/progress')).toBe(true);
    expect(isPullToRefreshEnabledPath('/profile')).toBe(true);
    expect(isPullToRefreshEnabledPath('/progress/rank/details')).toBe(true);
    expect(isPullToRefreshEnabledPath('/gear')).toBe(true);

    expect(isPullToRefreshEnabledPath('/strength/active')).toBe(false);
    expect(isPullToRefreshEnabledPath('/strength/review')).toBe(false);
    expect(isPullToRefreshEnabledPath('/strength/templates/new')).toBe(false);
    expect(isPullToRefreshEnabledPath('/sessions/new')).toBe(false);
    expect(isPullToRefreshEnabledPath('/sessions/abc-123/edit')).toBe(false);
    expect(isPullToRefreshEnabledPath('/progress/goals/new')).toBe(false);
    expect(isPullToRefreshEnabledPath('/gear/new')).toBe(false);
    expect(isPullToRefreshEnabledPath('/gear/g1/edit')).toBe(false);
  });

  it('aplica amortecimento elástico respeitando o limite máximo de arraste', () => {
    expect(computeDampedPullDistance(0)).toBe(0);
    expect(computeDampedPullDistance(-40)).toBe(0);
    expect(computeDampedPullDistance(60)).toBeGreaterThan(20);
    expect(computeDampedPullDistance(60)).toBeLessThan(60);
    expect(computeDampedPullDistance(800)).toBe(PULL_TO_REFRESH_MAX_PX);
  });
});
