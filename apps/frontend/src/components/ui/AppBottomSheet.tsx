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
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeOnBackdropClick ? onClose : undefined}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={clsx(
          'w-full max-h-[90dvh] flex flex-col bg-[#0D1C2D] border-t sm:border border-[#1F2937] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden',
          maxWidthClassName
        )}
      >
        {/* Indicador de arraste mobile */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden shrink-0 bg-[#0B1521]">
          <div className="w-10 h-1 rounded-full bg-[#1F2937]" />
        </div>

        {/* Cabeçalho fixo */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#1F2937] bg-[#0B1521]">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-sm sm:text-base font-bold text-[#D4E4FA] uppercase tracking-wider truncate"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="font-mono text-[10px] text-[#8F9380] uppercase tracking-wider truncate mt-0.5">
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
              className="p-1.5 rounded-lg text-[#8F9380] hover:text-[#D4E4FA] hover:bg-[#161C24] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Corpo rolável */}
        <div
          className={clsx(
            'flex-1 overflow-y-auto p-4 sm:p-5',
            !footer && 'pb-safe',
            bodyClassName
          )}
        >
          {children}
        </div>

        {/* Rodapé fixo opcional */}
        {footer && (
          <footer className="shrink-0 border-t border-[#1F2937] bg-[#0B1521] px-4 sm:px-5 py-3 pb-safe">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};
