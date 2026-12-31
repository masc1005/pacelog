import React, { useEffect, useRef, useState } from 'react';
import type { GpsSportSlug } from '@pacelog/shared';

export interface GpsOledOverlayProps {
  isOpen: boolean;
  sportSlug: GpsSportSlug;
  movingDurationSeconds: number;
  totalDistanceMeters: number;
  primaryPaceOrSpeedLabel: string;
  onUnlock: () => void;
}

function formatTimerHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Modo OLED (#000000) otimizado para gravação no bolso com Acesso Guiado do iPhone.
 * Sem transform-gpu em container fixed (blindagem iOS Safari PWA).
 */
export const GpsOledOverlay: React.FC<GpsOledOverlayProps> = ({
  isOpen,
  sportSlug,
  movingDurationSeconds,
  totalDistanceMeters,
  primaryPaceOrSpeedLabel,
  onUnlock,
}) => {
  const [driftOffset, setDriftOffset] = useState({ x: 0, y: 0 });
  const [dragRatio, setDragRatio] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  // Deslocamento sutil anti-burn-in a cada 60 segundos
  useEffect(() => {
    if (!isOpen) return;
    let step = 0;
    const offsets = [
      { x: 0, y: 0 },
      { x: 4, y: -3 },
      { x: -4, y: 3 },
      { x: 3, y: 4 },
      { x: -3, y: -4 },
    ];
    const id = window.setInterval(() => {
      step = (step + 1) % offsets.length;
      setDriftOffset(offsets[step]);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setDragRatio(0);
      draggingRef.current = false;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const updateDragFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const usable = Math.max(1, rect.width - 56);
    const raw = (clientX - rect.left - 28) / usable;
    const clamped = Math.max(0, Math.min(1, raw));
    setDragRatio(clamped);
    if (clamped >= 0.85) {
      draggingRef.current = false;
      setDragRatio(0);
      onUnlock();
    }
  };

  const distanceKmText = (totalDistanceMeters / 1000).toFixed(2).replace('.', ',');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo OLED ativo"
      data-testid="gps-oled-overlay"
      className="fixed inset-0 z-[110] bg-black text-slate-400 flex flex-col justify-between px-6 pt-[max(2.5rem,env(safe-area-inset-top,0px))] pb-[max(2rem,env(safe-area-inset-bottom,0px))] select-none touch-none"
    >
      {/* Topo minimalista */}
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-slate-500 animate-pulse" />
          <span className="font-mono text-xs tracking-wider text-slate-400">
            Gravando • Modo OLED
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full border border-slate-800 bg-black font-mono text-[10px] tracking-widest text-slate-500 uppercase">
          TELA PROTEGIDA
        </span>
      </div>

      {/* Métricas essenciais em baixo brilho com anti-burn-in */}
      <div
        className="flex flex-col items-center gap-8 transition-all duration-700"
        style={{
          marginLeft: `${driftOffset.x}px`,
          marginTop: `${driftOffset.y}px`,
        }}
      >
        <div className="flex flex-col items-center gap-1">
          <span className="font-sans text-xs text-slate-500">Tempo em movimento</span>
          <span className="font-mono tabular-nums text-6xl font-bold tracking-tight text-slate-300">
            {formatTimerHms(movingDurationSeconds)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-10 w-full max-w-xs text-center">
          <div className="flex flex-col items-center gap-1">
            <span className="font-sans text-xs text-slate-500">Distância</span>
            <span className="font-mono tabular-nums text-3xl font-bold text-slate-300">
              {distanceKmText}
              <span className="text-sm font-normal text-slate-500 ml-1">km</span>
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <span className="font-sans text-xs text-slate-500">
              {sportSlug === 'cycling' ? 'Vel. média' : 'Ritmo médio'}
            </span>
            <span className="font-mono tabular-nums text-3xl font-bold text-slate-300">
              {primaryPaceOrSpeedLabel}
            </span>
          </div>
        </div>

        <span className="font-mono text-[10px] tracking-widest uppercase text-slate-600">
          ECONOMIA DE BATERIA ATIVA
        </span>
      </div>

      {/* Controle inferior Slide-to-Unlock (>= 85%) */}
      <div className="flex flex-col items-center gap-3 w-full max-w-sm mx-auto">
        <div
          ref={trackRef}
          data-testid="oled-unlock-track"
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            updateDragFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateDragFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
            setDragRatio(0);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            setDragRatio(0);
          }}
          className="relative w-full h-14 rounded-full bg-[#0A0A0A] border border-slate-800 flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing"
        >
          <div
            className="absolute inset-y-0 left-0 bg-slate-800/40 pointer-events-none"
            style={{ width: `${Math.round(dragRatio * 100)}%` }}
          />
          <span className="font-sans text-xs font-medium text-slate-500 pointer-events-none">
            Deslize para desbloquear ››
          </span>
          <div
            className="absolute left-1.5 top-1.5 h-11 w-11 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center font-mono text-sm text-slate-300 pointer-events-none"
            style={{
              left: `calc(6px + ${dragRatio} * (100% - 56px))`,
            }}
          >
            ››
          </div>
        </div>

        <p className="font-mono text-[10px] tracking-wider uppercase text-slate-600 text-center">
          3× BOTÃO LATERAL PARA ATIVAR OU SAIR DO ACESSO GUIADO
        </p>
      </div>
    </div>
  );
};
