import React, { Suspense, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';

import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { ActiveStrengthFloatingBar } from './ActiveStrengthFloatingBar';
import { House, ListChecks, ChartNoAxesCombined, CircleUserRound, Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { SessionCreatorSheet } from '../navigation/SessionCreatorSheet';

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
    <div className="w-9 h-9 rounded-lg bg-[#A855F7]/10 border border-[#A855F7]/30 flex items-center justify-center animate-pulse">
      <div className="w-3.5 h-3.5 rounded-full bg-[#A855F7]" />
    </div>
    <span className="font-mono text-xs text-[#8F9380] uppercase tracking-widest animate-pulse">
      Carregando módulo…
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
    <div className="flex-1 min-h-dvh bg-[#0B1117] text-white flex flex-col font-sans selection:bg-[#D4F684]/30 selection:text-[#D4F684]">
      <Header onOpenSessionCreator={() => setSheetOpen(true)} />

      {/* Desktop Sub-Nav */}
      <div className="hidden md:block border-b border-[#1F2937] bg-[#0B1117]/90 backdrop-blur-sm px-8">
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
                      'flex items-center gap-2 px-3.5 py-2.5 text-xs font-mono font-medium uppercase tracking-wider border-b-2 transition-all',
                      active
                        ? 'border-[#D4F684] text-[#D4F684] bg-[#D4F684]/5'
                        : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-[#1E232E]'
                    );
                  }}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label="Registrar ação rápida"
            className="inline-flex items-center gap-2 bg-[#D4F684] text-[#051424] hover:bg-[#c8f060] px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold uppercase tracking-wider shadow-[0_0_15px_rgba(212,246,132,0.25)] transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Registrar</span>
          </button>
        </div>
      </div>

      {/* Conteúdo da página com espaçamento inferior seguro centralizado */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8 pb-24 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-12 animate-fadeIn">
        <Suspense fallback={<OutletModuleLoader />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Widget flutuante de treino ativo em segundo plano */}
      <ActiveStrengthFloatingBar />

      <BottomNav onOpenSessionCreator={() => setSheetOpen(true)} />

      <SessionCreatorSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  );
};
