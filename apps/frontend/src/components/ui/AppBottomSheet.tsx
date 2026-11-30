import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { clsx } from 'clsx';

let activeScrollLocks = 0;
let previousBodyOverflow = '';

function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeScrollLocks === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeScrollLocks += 1;

  let released = false;
  return () => {
    if (released || typeof document === 'undefined') return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks === 0) {
      document.body.style.overflow = previousBodyOverflow;
    }
  };
}

export interface AppBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClassName?: string;
  closeLabel?: string;
  closeOnBackdropClick?: boolean;
  bodyClassName?: string;
}

export const AppBottomSheet: React.FC<AppBottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  headerActions,
  footer,
  children,
  maxWidthClassName = 'sm:max-w-lg',
  closeLabel = 'Fechar',
  closeOnBackdropClick = true,
  bodyClassName,
}) => {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    return lockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[6px] p-0 sm:p-4"
      onClick={closeOnBackdropClick ? onClose : undefined}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={clsx(
          'w-full max-h-[88dvh] flex flex-col rounded-t-[28px] sm:rounded-[24px] bg-[#0E1520] border-t sm:border border-white/[0.06] shadow-2xl overflow-hidden',
          maxWidthClassName
        )}
      >
        {/* Zona 1: Handle + Cabeçalho Fixo */}
        <div className="shrink-0 border-b border-white/[0.06] bg-[#0E1520]">
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="w-10 h-1 rounded-full bg-white/15" />
          </div>

          <header className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              {icon && <div className="shrink-0">{icon}</div>}
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-sans text-base font-bold text-[#F1F5F9] tracking-tight truncate"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="font-sans text-xs text-[#94A3B8] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="p-2 rounded-full text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>
        </div>

        {/* Zona 2: Corpo Rolável */}
        <div
          className={clsx(
            'flex-1 overflow-y-auto p-5',
            !footer && 'pb-safe',
            bodyClassName
          )}
        >
          {children}
        </div>

        {/* Zona 3: Rodapé Fixo Opcional */}
        {footer && (
          <footer className="shrink-0 border-t border-white/[0.06] bg-[#0E1520] px-5 py-3.5 pb-safe">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};
