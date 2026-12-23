import React, { Suspense, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';

import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { ActiveStrengthFloatingBar } from './ActiveStrengthFloatingBar';
import { House, ListChecks, ChartNoAxesCombined, CircleUserRound, Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { SessionCreatorSheet } from '../navigation/SessionCreatorSheet';
import { BossVictoryHost } from '../../features/ranking/components/BossDefeatedModal';
import { LevelUpHost } from '../../features/ranking/components/LevelUpHost';
import { ReadinessAutoPromptHost } from '../readiness/ReadinessAutoPromptHost';

const DESKTOP_NAV = [
  { to: '/', label: 'Início', icon: House, end: true },
  { to: '/sessions', label: 'Sessões', icon: ListChecks, end: false },
  { to: '/progress', label: 'Progresso', icon: ChartNoAxesCombined, end: false },
  { to: '/profile', label: 'Perfil', icon: CircleUserRound, end: false },
];

const OutletModuleLoader: React.FC = () => (
  <div
    className="flex flex-col items-center justify-center min-h-[50vh] w-full gap-3 p-8"
    aria-busy="true"
  >
    <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center animate-pulse">
      <div className="w-3 h-3 rounded-full bg-[#C8FF47]" />
    </div>
    <span className="font-mono text-[11px] text-[#94A3B8] uppercase tracking-widest animate-pulse">
      Carregando telemetria…
    </span>
  </div>
);

export const MainLayout: React.FC = () => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const location = useLocation();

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
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col font-sans selection:bg-[#C8FF47]/25 selection:text-[#C8FF47]">
      <Header onOpenSessionCreator={() => setSheetOpen(true)} />

      {/* Desktop Sub-Nav */}
      <div className="hidden md:block border-b border-white/[0.06] bg-[#070B11]/95 backdrop-blur-sm px-8">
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
                  <Icon
                    className="h-4 w-4"
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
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
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-4 sm:p-6 lg:p-8 pb-28 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:pb-12 animate-fadeIn">
        <Suspense fallback={<OutletModuleLoader />}>
          <Outlet />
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
