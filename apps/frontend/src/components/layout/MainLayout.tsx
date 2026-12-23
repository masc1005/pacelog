import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';

import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { ActiveStrengthFloatingBar } from './ActiveStrengthFloatingBar';
import { Plus, RefreshCw } from 'lucide-react';
import { clsx } from 'clsx';
import { SessionCreatorSheet } from '../navigation/SessionCreatorSheet';
import { BossVictoryHost } from '../../features/ranking/components/BossDefeatedModal';
import { LevelUpHost } from '../../features/ranking/components/LevelUpHost';
import { ReadinessAutoPromptHost } from '../readiness/ReadinessAutoPromptHost';
import { clearAllSwrCache } from '../../lib/swrCache';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';
import { isPullToRefreshEnabledPath, usePullToRefresh } from './usePullToRefresh';
import { PaceLogMark } from '../brand/PaceLogBrand';
import {
  VelocityHomeIcon,
  VelocitySessionsIcon,
  VelocityProgressIcon,
  VelocityProfileIcon,
} from '../brand/BrandIcons';

const DESKTOP_NAV = [
  { to: '/', label: 'Início', icon: VelocityHomeIcon, end: true },
  { to: '/sessions', label: 'Sessões', icon: VelocitySessionsIcon, end: false },
  { to: '/progress', label: 'Progresso', icon: VelocityProgressIcon, end: false },
  { to: '/profile', label: 'Perfil', icon: VelocityProfileIcon, end: false },
];

const OutletModuleLoader: React.FC = () => (
  <div
    className="flex flex-col items-center justify-center min-h-[50vh] w-full gap-3 p-8"
    aria-busy="true"
  >
    <div className="w-10 h-10 rounded-xl bg-[#0E1629] border border-white/[0.08] flex items-center justify-center animate-pulse">
      <PaceLogMark className="h-6 w-6" />
    </div>
    <span className="font-mono text-[11px] text-[#94A3B8] uppercase tracking-widest animate-pulse">
      Carregando telemetria…
    </span>
  </div>
);

export const MainLayout: React.FC = () => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const location = useLocation();

  // Garante que trocar de rota/aba sempre comece no topo (evita herdar scroll antigo no iOS)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [location.pathname]);

  const pullToRefreshEnabled = isPullToRefreshEnabledPath(location.pathname);

  const handlePullRefresh = useCallback(async () => {
    clearAllSwrCache();
    invalidateFrontendRankingCache();
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => {});
    }
    setRefreshKey((prev) => prev + 1);
  }, []);

  const { pullDistance, isRefreshing, isReadyToRelease, progress } = usePullToRefresh({
    enabled: pullToRefreshEnabled,
    onRefresh: handlePullRefresh,
  });

  const showPullIndicator = pullDistance > 6 || isRefreshing;

  const isDesktopItemActive = (to: string, isNavActive: boolean) => {
    if (isNavActive) return true;
    if (to === '/sessions') {
      return location.pathname.startsWith('/strength') || location.pathname.startsWith('/schedule');
    }
    if (to === '/progress') {
      return location.pathname.startsWith('/goals') || location.pathname.startsWith('/insights');
    }
    if (to === '/profile') {
      return location.pathname.startsWith('/gear') || location.pathname.startsWith('/settings');
    }
    return false;
  };

  return (
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col font-sans selection:bg-[#C8FF47]/25 selection:text-[#C8FF47] pt-[calc(2.75rem+1px+max(0.75rem,env(safe-area-inset-top,0px)))]">
      <Header onOpenSessionCreator={() => setSheetOpen(true)} />

      {/* Indicador visual de Pull-to-Refresh logo abaixo do Header fixo */}
      <div
        aria-live="polite"
        aria-hidden={!showPullIndicator}
        className="fixed top-[calc(2.75rem+1px+max(0.75rem,env(safe-area-inset-top,0px)))] inset-x-0 z-30 flex justify-center pointer-events-none transition-opacity duration-200"
        style={{
          opacity: showPullIndicator ? Math.min(1, Math.max(0.25, progress)) : 0,
          transform: `translate3d(0, ${Math.min(52, Math.max(6, pullDistance * 0.55))}px, 0)`,
        }}
      >
        <div
          className={clsx(
            'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0E1520]/95 backdrop-blur-md border shadow-xl transition-colors',
            isReadyToRelease || isRefreshing
              ? 'border-[#C8FF47]/45 text-[#C8FF47]'
              : 'border-white/[0.08] text-[#94A3B8]'
          )}
        >
          <RefreshCw
            className={clsx('h-3.5 w-3.5 shrink-0', isRefreshing && 'animate-spin')}
            style={
              isRefreshing
                ? undefined
                : { transform: `rotate(${Math.round(progress * 210)}deg)` }
            }
          />
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider">
            {isRefreshing
              ? 'Atualizando…'
              : isReadyToRelease
                ? 'Solte para atualizar'
                : 'Puxe para atualizar'}
          </span>
        </div>
      </div>

      {/* Desktop Sub-Nav */}
      <div className="hidden md:block sticky top-[calc(2.75rem+1px+max(0.75rem,env(safe-area-inset-top,0px)))] z-30 border-b border-white/[0.06] bg-[#070B11]/95 backdrop-blur-sm px-8">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <nav className="flex items-center gap-1" aria-label="Navegação principal">
            {DESKTOP_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => {
                    const active = isDesktopItemActive(item.to, isActive);
                    return clsx(
                      'flex items-center gap-2 px-4 py-3 text-sm font-sans font-medium border-b-2 transition-all',
                      active
                        ? 'border-[#C8FF47] text-[#F1F5F9]'
                        : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9]'
                    );
                  }}
                >
                  {({ isActive }) => {
                    const active = isDesktopItemActive(item.to, isActive);
                    return (
                      <>
                        <Icon
                          className="h-4 w-4"
                          variant={active ? 'velocity' : 'mono'}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label="Registrar ação rápida"
            className="inline-flex items-center gap-1.5 bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] px-4 py-2 rounded-xl text-xs font-sans font-bold shadow-[0_4px_18px_rgba(200,255,71,0.18)] transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            <span>Registrar</span>
          </button>
        </div>
      </div>

      {/* Conteúdo da página com espaçamento inferior seguro centralizado (pb-28 + safe-area) */}
      <main
        className={clsx(
          'flex-1 max-w-6xl w-full mx-auto px-4 py-4 sm:p-6 lg:p-8 pb-28 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:pb-12 animate-fadeIn',
          (pullDistance === 0 || isRefreshing) && 'transition-transform duration-200 ease-out'
        )}
        style={
          pullDistance > 0
            ? { transform: `translate3d(0, ${Math.round(pullDistance * 0.45)}px, 0)` }
            : undefined
        }
      >
        <Suspense fallback={<OutletModuleLoader />}>
          <React.Fragment key={refreshKey}>
            <Outlet />
          </React.Fragment>
        </Suspense>
      </main>

      {/* Widget flutuante de treino ativo em segundo plano */}
      <ActiveStrengthFloatingBar />

      <BottomNav onOpenSessionCreator={() => setSheetOpen(true)} />

      <SessionCreatorSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
      <BossVictoryHost />
      <LevelUpHost />
      <ReadinessAutoPromptHost />
    </div>
  );
};
