import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { House, ListChecks, ChartNoAxesCombined, CircleUserRound, Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { SessionCreatorSheet } from '../navigation/SessionCreatorSheet';

const NAV_DESTINATIONS = [
  {
    key: 'home',
    label: 'Início',
    href: '/',
    icon: House,
    exact: true,
  },
  {
    key: 'sessions',
    label: 'Sessões',
    href: '/sessions',
    icon: ListChecks,
    exact: false,
  },
  {
    key: 'progress',
    label: 'Progresso',
    href: '/progress',
    icon: ChartNoAxesCombined,
    exact: false,
  },
  {
    key: 'profile',
    label: 'Perfil',
    href: '/profile',
    icon: CircleUserRound,
    exact: false,
  },
];

interface BottomNavProps {
  onOpenSessionCreator?: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ onOpenSessionCreator }) => {
  const [internalSheetOpen, setInternalSheetOpen] = useState(false);
  const location = useLocation();

  const isActive = (href: string, exact: boolean) => {
    if (exact) return location.pathname === href;
    if (href === '/sessions') {
      return (
        location.pathname.startsWith('/sessions') ||
        location.pathname.startsWith('/strength') ||
        location.pathname.startsWith('/schedule')
      );
    }
    if (href === '/progress') {
      return (
        location.pathname.startsWith('/progress') ||
        location.pathname.startsWith('/goals') ||
        location.pathname.startsWith('/insights')
      );
    }
    if (href === '/profile') {
      return (
        location.pathname.startsWith('/profile') ||
        location.pathname.startsWith('/gear') ||
        location.pathname.startsWith('/settings')
      );
    }
    return location.pathname.startsWith(href);
  };

  const handleOpenCreator = () => {
    if (onOpenSessionCreator) {
      onOpenSessionCreator();
    } else {
      setInternalSheetOpen(true);
    }
  };

  const leftItems = NAV_DESTINATIONS.slice(0, 2);
  const rightItems = NAV_DESTINATIONS.slice(2);

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#051424]/95 backdrop-blur-md border-t border-[#1F2937] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] transform-gpu after:content-[''] after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-[#051424] after:pointer-events-none"
      >
        <div className="flex items-stretch justify-between px-1 pt-1">
          {/* Lado esquerdo */}
          {leftItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <NavLink
                key={item.key}
                to={item.href}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'flex flex-1 flex-col items-center justify-center gap-1 py-2.5 rounded-xl transition-all',
                  active
                    ? 'text-[#D4F684]'
                    : 'text-[#8F9380] hover:text-[#D4E4FA]'
                )}
              >
                <Icon
                  className={clsx(
                    'h-5 w-5 transition-transform',
                    active && 'scale-110'
                  )}
                  aria-hidden="true"
                />
                <span className="text-[9px] font-mono uppercase tracking-wider">
                  {item.label}
                </span>
                {active && (
                  <span className="absolute bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] w-4 h-0.5 rounded-full bg-[#D4F684]" />
                )}
              </NavLink>
            );
          })}

          {/* Botão + central */}
          <div className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={handleOpenCreator}
              aria-label="Registrar treino"
              aria-haspopup="dialog"
              className={clsx(
                'relative -top-3 flex items-center justify-center cursor-pointer',
                'w-14 h-14 rounded-full',
                'bg-[#D4F684] text-[#051424]',
                'shadow-[0_4px_20px_rgba(212,246,132,0.35)]',
                'hover:bg-[#c8f060] hover:shadow-[0_4px_28px_rgba(212,246,132,0.5)]',
                'active:scale-95 transition-all duration-150'
              )}
            >
              <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>

          {/* Lado direito */}
          {rightItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <NavLink
                key={item.key}
                to={item.href}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'flex flex-1 flex-col items-center justify-center gap-1 py-2.5 rounded-xl transition-all',
                  active
                    ? 'text-[#D4F684]'
                    : 'text-[#8F9380] hover:text-[#D4E4FA]'
                )}
              >
                <Icon
                  className={clsx(
                    'h-5 w-5 transition-transform',
                    active && 'scale-110'
                  )}
                  aria-hidden="true"
                />
                <span className="text-[9px] font-mono uppercase tracking-wider">
                  {item.label}
                </span>
                {active && (
                  <span className="absolute bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] w-4 h-0.5 rounded-full bg-[#D4F684]" />
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {!onOpenSessionCreator && (
        <SessionCreatorSheet
          isOpen={internalSheetOpen}
          onClose={() => setInternalSheetOpen(false)}
        />
      )}
    </>
  );
};
