import { useEffect, useRef, useState } from 'react';

export const PULL_TO_REFRESH_THRESHOLD_PX = 72;
export const PULL_TO_REFRESH_MAX_PX = 112;

const DISABLED_ROUTE_PATTERNS = [
  /^\/gps(?:\/|$)/,
  /^\/strength\/active(?:\/|$)/,
  /^\/strength\/review(?:\/|$)/,
  /^\/strength\/templates(?:\/|$)/,
  /^\/sessions\/new(?:\/|$)/,
  /^\/sessions\/[^/]+\/edit(?:\/|$)/,
  /^\/progress\/goals\/new(?:\/|$)/,
  /^\/gear\/new(?:\/|$)/,
  /^\/gear\/[^/]+\/edit(?:\/|$)/,
];

/**
 * Pull-to-refresh fica ativo em todas as abas e telas de consulta,
 * e desativado apenas em telas de treino ativo ou formulários para evitar perder dados não salvos.
 */
export function isPullToRefreshEnabledPath(pathname: string): boolean {
  return !DISABLED_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname));
}

export function computeDampedPullDistance(rawDeltaY: number): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0) return 0;
  return Math.min(PULL_TO_REFRESH_MAX_PX, Math.round(Math.pow(rawDeltaY, 0.85) * 1.1));
}

function hasScrolledAncestor(target: EventTarget | null): boolean {
  if (typeof window === 'undefined' || !(target instanceof Element)) return false;
  let el: Element | null = target;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.getAttribute('role') === 'dialog' || el.getAttribute('aria-modal') === 'true') {
      return true;
    }
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface UsePullToRefreshOptions {
  enabled: boolean;
  onRefresh: () => Promise<void> | void;
}

export function usePullToRefresh({ enabled, onRefresh }: UsePullToRefreshOptions) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const isPullingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const isRefreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      startYRef.current = null;
      startXRef.current = null;
      isPullingRef.current = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
      return;
    }

    const getScrollTop = () =>
      window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;

    const handleTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current || e.touches.length !== 1) return;
      if (getScrollTop() > 2) return;
      if (hasScrolledAncestor(e.target)) return;

      const touch = e.touches[0];
      startYRef.current = touch.clientY;
      startXRef.current = touch.clientX;
      isPullingRef.current = false;
      pullDistanceRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        isRefreshingRef.current ||
        startYRef.current === null ||
        startXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }

      if (getScrollTop() > 2 && !isPullingRef.current) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = touch.clientX - startXRef.current;

      if (!isPullingRef.current) {
        if (deltaY <= 8) return;
        // Se o gesto for mais horizontal que vertical, deixa o scroll horizontal fluir livremente
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
          startYRef.current = null;
          startXRef.current = null;
          return;
        }
        isPullingRef.current = true;
      }

      if (deltaY <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = computeDampedPullDistance(deltaY);
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const handleTouchEnd = () => {
      const distance = pullDistanceRef.current;
      startYRef.current = null;
      startXRef.current = null;
      isPullingRef.current = false;

      if (isRefreshingRef.current) return;

      if (distance >= PULL_TO_REFRESH_THRESHOLD_PX) {
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        setPullDistance(56);
        pullDistanceRef.current = 56;

        Promise.resolve(onRefreshRef.current())
          .catch(() => {})
          .finally(() => {
            window.setTimeout(() => {
              isRefreshingRef.current = false;
              setIsRefreshing(false);
              pullDistanceRef.current = 0;
              setPullDistance(0);
            }, 600);
          });
      } else if (distance > 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [enabled]);

  const progress = Math.min(1, pullDistance / PULL_TO_REFRESH_THRESHOLD_PX);
  const isReadyToRelease = !isRefreshing && pullDistance >= PULL_TO_REFRESH_THRESHOLD_PX;

  return {
    pullDistance,
    isRefreshing,
    isReadyToRelease,
    progress,
  };
}
