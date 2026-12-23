import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { User, Settings, LogOut, Wrench } from 'lucide-react';
import { SyncStatusIndicator } from '../../pwa/components/SyncStatusIndicator';
import { RankingBadgePill } from '../../features/ranking/components/RankingBadgePill';
import { detectDynamicIslandIphoneRuntime } from '../../lib/device';
import { PaceLogMark } from '../brand/PaceLogBrand';

interface HeaderProps {
  onOpenSessionCreator?: () => void;
}

export const Header: React.FC<HeaderProps> = () => {
  const { user, signOut } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [hasDynamicIsland, setHasDynamicIsland] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => setHasDynamicIsland(detectDynamicIslandIphoneRuntime());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const getInitials = (name?: string) => {
    if (!name) return 'AT';
    return name
      .split(' ')
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="fixed top-0 inset-x-0 z-40 w-full bg-[#070B11]/95 backdrop-blur-md border-b border-white/[0.06] px-4 lg:px-8 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 transition-all transform-gpu">
      {/* Ponte visual preta que funde a Dynamic Island diretamente à pílula de ranking no iPhone */}
      {user && hasDynamicIsland && (
        <div
          aria-hidden="true"
          data-testid="dynamic-island-bridge"
          className="pointer-events-none absolute top-[11px] left-1/2 -translate-x-1/2 w-[126px] h-[54px] rounded-t-[19px] bg-black z-0"
        />
      )}

      <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-w-0">
        {/* Esquerda: Marca minimalista (apenas ícone) + status de sync */}
        <div className="flex items-center gap-2 justify-self-start min-w-0">
          <Link
            to="/"
            aria-label="PaceLog — Início"
            className="flex items-center justify-center group shrink-0"
          >
            <div className="h-8 w-8 rounded-xl bg-[#0E1629] border border-white/[0.08] flex items-center justify-center group-hover:bg-[#151E2C] transition-colors shrink-0">
              <PaceLogMark className="h-5 w-5" />
            </div>
          </Link>
          <SyncStatusIndicator />
        </div>

        {/* Centro: Pílula de Ranking centralizada (conectada à Dynamic Island no iPhone) */}
        <div
          className={
            hasDynamicIsland
              ? 'justify-self-center -mt-3.5 relative z-10'
              : 'justify-self-center min-w-0'
          }
        >
          {user && (
            <RankingBadgePill
              compact
              dockedToDynamicIsland={hasDynamicIsland}
            />
          )}
        </div>

        {/* Direita: Avatar Circular + menu da conta */}
        <div className="flex items-center gap-2 justify-self-end min-w-0">
          {user && (
            <div className="relative shrink-0" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={dropdownOpen}
                aria-label="Menu da conta"
                className="flex items-center gap-2 rounded-full p-0.5 hover:bg-[#151E2C] transition-colors cursor-pointer"
              >
                <div className="h-8 w-8 rounded-full bg-[#151E2C] border border-white/10 flex items-center justify-center text-xs font-sans font-bold text-[#F1F5F9]">
                  {getInitials(user.name)}
                </div>
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  aria-label="Opções da conta"
                  className="absolute right-0 top-full mt-2 w-52 bg-[#0E1520] border border-white/[0.08] rounded-2xl shadow-2xl z-50 overflow-hidden divide-y divide-white/[0.05]"
                >
                  <div className="py-1">
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-sans text-[#F1F5F9] hover:bg-[#151E2C] transition-colors"
                    >
                      <User className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                      Ver perfil
                    </Link>
                    <Link
                      to="/gear"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-sans text-[#F1F5F9] hover:bg-[#151E2C] transition-colors"
                    >
                      <Wrench className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                      Equipamentos
                    </Link>
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-sans text-[#F1F5F9] hover:bg-[#151E2C] transition-colors"
                    >
                      <Settings className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                      Configurações
                    </Link>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDropdownOpen(false);
                        signOut();
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-sans text-[#FF6B4A] hover:bg-[#FF6B4A]/10 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Sair
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
