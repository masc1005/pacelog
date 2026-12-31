import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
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

/**
 * Converte o deslocamento vertical do dedo em deslocamento visual do sheet:
 * - Para baixo (deltaY >= 0): acompanha o dedo 1:1.
 * - Para cima (deltaY < 0): resistência elástica suave (rubber-band), dando resposta tátil imediata.
 */
export function computeBottomSheetDragOffset(deltaY: number): number {
  if (!Number.isFinite(deltaY)) return 0;
  if (deltaY >= 0) return deltaY;
  return -Math.min(18, Math.pow(Math.abs(deltaY), 0.62));
}

/**
 * Decide se o sheet deve fechar ao soltar o dedo (por distância ou flick rápido para baixo).
 */
export function shouldDismissBottomSheet(params: {
  offsetY: number;
  velocityY: number;
  sheetHeight: number;
}): boolean {
  const { offsetY, velocityY, sheetHeight } = params;
  if (offsetY <= 0) return false;
  const distanceThreshold = Math.max(88, Math.min(148, sheetHeight * 0.28));
  const isFastFlick = velocityY >= 0.55 && offsetY >= 24;
  return offsetY >= distanceThreshold || isFastFlick;
}

/**
 * Calcula a opacidade relativa (0.15..1) do backdrop acompanhando o arraste para baixo.
 */
export function computeBackdropOpacity(offsetY: number, sheetHeight: number): number {
  if (offsetY <= 0 || sheetHeight <= 0) return 1;
  const progress = Math.min(1, offsetY / Math.max(sheetHeight, 240));
  return Number(Math.max(0.15, 1 - progress * 0.85).toFixed(3));
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('button, a, input, select, textarea, [role="button"], [data-no-sheet-drag]')
  );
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
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    source: 'handle' | 'body' | null;
    pointerId: number | null;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    offsetY: number;
  }>({
    active: false,
    source: null,
    pointerId: null,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
    offsetY: 0,
  });

  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);

  const resetDrag = useCallback(() => {
    dragStateRef.current.active = false;
    dragStateRef.current.source = null;
    dragStateRef.current.pointerId = null;
    dragStateRef.current.velocityY = 0;
    dragStateRef.current.offsetY = 0;
    setIsDragging(false);
    setDragOffsetY(0);
  }, []);

  const triggerAnimatedDismiss = useCallback(() => {
    if (isDismissing) return;
    const sheetHeight = sheetRef.current?.getBoundingClientRect().height ?? 480;
    setIsDragging(false);
    setIsDismissing(true);
    setDragOffsetY(Math.max(sheetHeight + 40, 420));

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 185);
  }, [isDismissing, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setIsDismissing(false);
      setHasEntered(false);
      resetDrag();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      setHasEntered(true);
    });
    const releaseLock = lockBodyScroll();

    return () => {
      window.cancelAnimationFrame(rafId);
      releaseLock();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, resetDrag]);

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

  const blurActiveElement = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const finishDrag = useCallback(() => {
    const state = dragStateRef.current;
    if (!state.active) return;

    const sheetHeight = sheetRef.current?.getBoundingClientRect().height ?? 440;
    const shouldClose = shouldDismissBottomSheet({
      offsetY: state.offsetY,
      velocityY: state.velocityY,
      sheetHeight,
    });

    state.active = false;
    state.source = null;
    state.pointerId = null;

    if (shouldClose) {
      triggerAnimatedDismiss();
    } else {
      setIsDragging(false);
      setDragOffsetY(0);
      state.offsetY = 0;
      state.velocityY = 0;
    }
  }, [triggerAnimatedDismiss]);

  // Arraste direto na barrinha e zona do cabeçalho (Pointer Events: iOS, Android e Mouse)
  const handleHeaderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isInteractiveTarget(event.target)) return;

    event.stopPropagation();
    blurActiveElement();

    const now = performance.now();
    dragStateRef.current = {
      active: true,
      source: 'handle',
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: now,
      velocityY: 0,
      offsetY: 0,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Alguns navegadores não suportam capture em certos alvos sintéticos
    }
    setIsDragging(true);
  };

  const handleHeaderPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.source !== 'handle') return;
    if (state.pointerId !== null && event.pointerId !== state.pointerId) return;

    event.stopPropagation();
    const now = performance.now();
    const deltaY = event.clientY - state.startY;
    const dt = Math.max(1, now - state.lastTime);
    const instantVelocity = (event.clientY - state.lastY) / dt;

    state.velocityY = state.velocityY * 0.4 + instantVelocity * 0.6;
    state.lastY = event.clientY;
    state.lastTime = now;

    const nextOffset = computeBottomSheetDragOffset(deltaY);
    state.offsetY = nextOffset;
    setDragOffsetY(nextOffset);
  };

  const handleHeaderPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.source !== 'handle') return;
    event.stopPropagation();
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignora se já liberado
    }
    finishDrag();
  };

  // Pull-to-dismiss natural no corpo rolável quando scrollTop === 0 e puxando para baixo
  const handleBodyTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (isDismissing || event.touches.length !== 1) return;
    const bodyEl = bodyRef.current;
    if (!bodyEl || bodyEl.scrollTop > 0) return;

    const touch = event.touches[0];
    const now = performance.now();
    dragStateRef.current = {
      active: false, // Só ativa quando confirmar gesto descendente
      source: 'body',
      pointerId: null,
      startY: touch.clientY,
      lastY: touch.clientY,
      lastTime: now,
      velocityY: 0,
      offsetY: 0,
    };
  };

  const handleBodyTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (state.source !== 'body' || event.touches.length !== 1) return;

    const bodyEl = bodyRef.current;
    const touch = event.touches[0];
    const deltaY = touch.clientY - state.startY;

    // Se ainda não engajou o drag, só engaja se o scroll estiver no topo e o dedo descer
    if (!state.active) {
      if (!bodyEl || bodyEl.scrollTop > 0 || deltaY <= 8) {
        if (deltaY < -4) {
          state.source = null;
        }
        return;
      }
      state.active = true;
      state.startY = touch.clientY;
      state.lastY = touch.clientY;
      state.lastTime = performance.now();
      blurActiveElement();
      setIsDragging(true);
      return;
    }

    event.stopPropagation();
    const now = performance.now();
    const adjustedDelta = Math.max(0, touch.clientY - state.startY);
    const dt = Math.max(1, now - state.lastTime);
    const instantVelocity = (touch.clientY - state.lastY) / dt;

    state.velocityY = state.velocityY * 0.4 + instantVelocity * 0.6;
    state.lastY = touch.clientY;
    state.lastTime = now;
    state.offsetY = adjustedDelta;
    setDragOffsetY(adjustedDelta);
  };

  const handleBodyTouchEnd = () => {
    const state = dragStateRef.current;
    if (state.source !== 'body') return;
    if (state.active) {
      finishDrag();
    } else {
      state.source = null;
    }
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const sheetHeight = sheetRef.current?.getBoundingClientRect().height ?? 440;
  const backdropOpacity = isDismissing
    ? 0
    : hasEntered
      ? computeBackdropOpacity(dragOffsetY, sheetHeight)
      : 0;

  const sheetTransform = !hasEntered
    ? 'translate3d(0, 32px, 0)'
    : `translate3d(0, ${dragOffsetY}px, 0)`;

  const sheetTransition = isDragging
    ? 'none'
    : isDismissing
      ? 'transform 185ms cubic-bezier(0.32, 0.72, 0, 1)'
      : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{
        backgroundColor: `rgba(0, 0, 0, ${(0.7 * backdropOpacity).toFixed(3)})`,
        backdropFilter: `blur(${(6 * backdropOpacity).toFixed(1)}px)`,
        WebkitBackdropFilter: `blur(${(6 * backdropOpacity).toFixed(1)}px)`,
        transition: isDragging
          ? 'none'
          : 'background-color 220ms ease-out, backdrop-filter 220ms ease-out',
      }}
      onClick={closeOnBackdropClick ? triggerAnimatedDismiss : undefined}
    >
      <div
        ref={sheetRef}
        onClick={(event) => event.stopPropagation()}
        style={{
          transform: sheetTransform,
          transition: sheetTransition,
          willChange: 'transform',
        }}
        className={clsx(
          'w-full max-h-[88dvh] flex flex-col rounded-t-[28px] sm:rounded-[24px] bg-[#0E1520] border-t sm:border border-white/[0.06] shadow-surface-lg overflow-hidden',
          maxWidthClassName
        )}
      >
        {/* Zona 1: Handle Arrastável + Cabeçalho Fixo */}
        <div
          data-testid="bottom-sheet-drag-zone"
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerUp}
          className="shrink-0 border-b border-white/[0.06] bg-[#0E1520] touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div
            data-testid="bottom-sheet-drag-handle"
            className="flex justify-center pt-3 pb-2 sm:hidden"
          >
            <div
              className={clsx(
                'h-1.5 rounded-full transition-all duration-200',
                isDragging ? 'w-14 bg-white/45' : 'w-10 bg-white/20'
              )}
            />
          </div>

          <header className="flex items-center justify-between gap-3 px-5 py-3 sm:py-3.5">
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
                onClick={triggerAnimatedDismiss}
                aria-label={closeLabel}
                className="p-2 rounded-full text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>
        </div>

        {/* Zona 2: Corpo Rolável (com pull-to-dismiss natural no topo) */}
        <div
          ref={bodyRef}
          onTouchStart={handleBodyTouchStart}
          onTouchMove={handleBodyTouchMove}
          onTouchEnd={handleBodyTouchEnd}
          onTouchCancel={handleBodyTouchEnd}
          className={clsx(
            'flex-1 overflow-y-auto overscroll-contain p-5',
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
