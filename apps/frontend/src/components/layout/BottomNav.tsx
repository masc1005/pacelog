import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { SessionCreatorSheet } from '../navigation/SessionCreatorSheet';
import {
  VelocityHomeIcon,
  VelocitySessionsIcon,
  VelocityProgressIcon,
  VelocityProfileIcon,
} from '../brand/BrandIcons';

const NAV_DESTINATIONS = [
  {
    key: 'home',
    label: 'Início',
    href: '/',
    icon: VelocityHomeIcon,
    exact: true,
  },
  {
    key: 'sessions',
    label: 'Sessões',
    href: '/sessions',
    icon: VelocitySessionsIcon,
    exact: false,
  },
  {
    key: 'progress',
    label: 'Progresso',
    href: '/progress',
    icon: VelocityProgressIcon,
    exact: false,
  },
  {
    key: 'profile',
    label: 'Perfil',
    href: '/profile',
    icon: VelocityProfileIcon,
    exact: false,
  },
];

export function isBottomNavRouteActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  if (href === '/sessions') {
    return (
      pathname.startsWith('/sessions') ||
      pathname.startsWith('/strength') ||
      pathname.startsWith('/schedule')
    );
  }
  if (href === '/progress') {
    return (
      pathname.startsWith('/progress') ||
      pathname.startsWith('/goals') ||
      pathname.startsWith('/insights')
    );
  }
  if (href === '/profile') {
    return (
      pathname.startsWith('/profile') ||
      pathname.startsWith('/gear') ||
      pathname.startsWith('/settings')
    );
  }
  return pathname.startsWith(href);
}

/**
 * Detecta se o teclado virtual mobile está aberto (quando a altura do visualViewport
 * cai significativamente em relação à janela e/ou um campo editável está focado).
 */
export function isVirtualKeyboardViewport(params: {
  windowInnerHeight: number;
  visualViewportHeight: number;
  hasEditableFocus: boolean;
}): boolean {
  const { windowInnerHeight, visualViewportHeight, hasEditableFocus } = params;
  if (windowInnerHeight <= 0 || visualViewportHeight <= 0) return false;
  const heightDiff = windowInnerHeight - visualViewportHeight;
  return hasEditableFocus && heightDiff >= 140;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    const nonKeyboardTypes = new Set([
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ]);
    return !nonKeyboardTypes.has(el.type);
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

interface BottomNavProps {
  onOpenSessionCreator?: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ onOpenSessionCreator }) => {
  const [internalSheetOpen, setInternalSheetOpen] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const evaluateKeyboardState = () => {
      const vv = window.visualViewport;
      const hasFocus = isEditableElement(document.activeElement);
      if (!vv) {
        setIsKeyboardOpen(false);
        return;
      }
      setIsKeyboardOpen(
        isVirtualKeyboardViewport({
          windowInnerHeight: window.innerHeight,
          visualViewportHeight: vv.height,
          hasEditableFocus: hasFocus,
        })
      );
    };

    const handleFocusOut = () => {
      // Aguarda um frame porque o foco pode saltar direto para outro input
      window.setTimeout(evaluateKeyboardState, 60);
    };

    window.visualViewport?.addEventListener('resize', evaluateKeyboardState);
    document.addEventListener('focusin', evaluateKeyboardState);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      window.visualViewport?.removeEventListener('resize', evaluateKeyboardState);
      document.removeEventListener('focusin', evaluateKeyboardState);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  const handleOpenCreator = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (onOpenSessionCreator) {
      onOpenSessionCreator();
    } else {
      setInternalSheetOpen(true);
    }
  };

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string, active: boolean) => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    // Comportamento nativo iOS: tocar na aba já ativa rola suavemente para o topo
    if (active && location.pathname === href && typeof window !== 'undefined') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const leftItems = NAV_DESTINATIONS.slice(0, 2);
  const rightItems = NAV_DESTINATIONS.slice(2);

  const navMarkup = (
    <nav
      aria-label="Navegação principal"
      aria-hidden={isKeyboardOpen || undefined}
      className={clsx(
        'md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0E1520]/96 backdrop-blur-md border-t border-white/[0.06] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] touch-manipulation select-none',
        // Extensão sólida abaixo da safe-area para evitar vazamento visual no bounce elástico do iOS
        "after:content-[''] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-16 after:bg-[#0E1520]",
        'transition-[opacity,transform] duration-150 ease-out',
        isKeyboardOpen && 'opacity-0 translate-y-full pointer-events-none'
      )}
    >
      <div className="flex items-stretch justify-between px-1 pt-1">
        {/* Lado esquerdo */}
        {leftItems.map((item) => {
          const Icon = item.icon;
          const active = isBottomNavRouteActive(location.pathname, item.href, item.exact);
          return (
            <NavLink
              key={item.key}
              to={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => handleNavClick(event, item.href, active)}
              className={clsx(
                'relative flex flex-1 flex-col items-center justify-center gap-1 py-2 rounded-xl transition-colors touch-manipulation',
                active ? 'text-[#C8FF47]' : 'text-[#64748B] hover:text-[#F1F5F9]'
              )}
            >
              <Icon
                className="h-5 w-5"
                variant={active ? 'velocity' : 'mono'}
                aria-hidden="true"
              />
              <span className="text-[11px] font-sans font-medium tracking-tight leading-none">
                {item.label}
              </span>
              {active && (
                <span className="absolute bottom-0.5 w-4 h-0.5 rounded-full bg-[#C8FF47]" />
              )}
            </NavLink>
          );
        })}

        {/* Botão + central (Ação Primária Única #C8FF47) */}
        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={handleOpenCreator}
            aria-label="Registrar treino"
            aria-haspopup="dialog"
            className={clsx(
              'relative -top-3 flex items-center justify-center cursor-pointer touch-manipulation',
              'w-14 h-14 rounded-full',
              'bg-[#C8FF47] text-[#070B11]',
              'shadow-[0_6px_24px_rgba(200,255,71,0.3)]',
              'hover:bg-[#d4ff6b] hover:shadow-[0_6px_28px_rgba(200,255,71,0.42)]',
              'active:scale-95 transition-transform duration-150'
            )}
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>

        {/* Lado direito */}
        {rightItems.map((item) => {
          const Icon = item.icon;
          const active = isBottomNavRouteActive(location.pathname, item.href, item.exact);
          return (
            <NavLink
              key={item.key}
              to={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => handleNavClick(event, item.href, active)}
              className={clsx(
                'relative flex flex-1 flex-col items-center justify-center gap-1 py-2 rounded-xl transition-colors touch-manipulation',
                active ? 'text-[#C8FF47]' : 'text-[#64748B] hover:text-[#F1F5F9]'
              )}
            >
              <Icon
                className="h-5 w-5"
                variant={active ? 'velocity' : 'mono'}
                aria-hidden="true"
              />
              <span className="text-[11px] font-sans font-medium tracking-tight leading-none">
                {item.label}
              </span>
              {active && (
                <span className="absolute bottom-0.5 w-4 h-0.5 rounded-full bg-[#C8FF47]" />
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(navMarkup, document.body) : navMarkup}

      {!onOpenSessionCreator && (
        <SessionCreatorSheet
          isOpen={internalSheetOpen}
          onClose={() => setInternalSheetOpen(false)}
        />
      )}
    </>
  );
};
