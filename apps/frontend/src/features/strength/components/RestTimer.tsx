import React from 'react';
import { formatDuration } from '../hooks/useSessionTimer';
import type { RestTimerViewModel } from '../hooks/useRestTimer';

interface RestTimerProps {
  timer: RestTimerViewModel;
  onPause: () => void;
  onResume: () => void;
  onAdjust: (deltaSeconds: number) => void;
  onReset: () => void;
  onDismiss: () => void;
}

export const RestTimer: React.FC<RestTimerProps> = ({
  timer,
  onPause,
  onResume,
  onAdjust,
  onReset,
  onDismiss,
}) => {
  if (!timer.isOpen) {
    return null;
  }

  const progress =
    timer.durationSeconds > 0
      ? Math.min(100, Math.max(0, (timer.remainingMs / (timer.durationSeconds * 1000)) * 100))
      : 0;

  const isFinished = timer.remainingSeconds === 0;
  const isRunning = timer.isRunning;

  return (
    <div
      className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-0 right-0 z-40 mx-auto max-w-2xl px-4 transition-all transform ${isFinished ? 'animate-bounce' : ''}`}
      role="timer"
      aria-label={
        isFinished
          ? 'Descanso finalizado'
          : `Descanso: ${formatDuration(timer.remainingSeconds)} restantes`
      }
      aria-live={isFinished ? 'assertive' : 'polite'}
    >
      <div
        className={`flex flex-col bg-[#0E1520]/95 backdrop-blur-md border rounded-[6px] shadow-[0_-6px_24px_rgba(0,0,0,0.6)] overflow-hidden transition-colors ${isFinished ? 'border-[#C8FF47]' : 'border-white/[0.08]'}`}
      >
        <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06] bg-[#0E1520]">
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-[10px] uppercase font-bold tracking-widest ${isFinished ? 'text-[#C8FF47]' : 'text-[#94A3B8]'}`}
            >
              {isFinished ? '✓ Pronto para próxima série!' : 'DESCANSO'}
            </span>
            {!isRunning && !isFinished && (
              <span className="font-mono text-[9px] uppercase bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 px-1.5 py-0.5 rounded-[2px] font-bold tracking-wider">
                PAUSADO
              </span>
            )}
          </div>
          <button
            id="btn-dismiss-rest"
            type="button"
            className="flex items-center justify-center w-6 h-6 rounded-[2px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.06] transition-colors"
            onClick={onDismiss}
            aria-label="Dispensar timer de descanso"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-3.5 py-3">
          <div className="flex items-center">
            <span
              className={`font-mono tabular-nums text-3xl font-bold tracking-wider transition-colors ${isFinished ? 'text-[#C8FF47]' : 'text-[#F1F5F9]'}`}
            >
              {formatDuration(timer.remainingSeconds)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              id="btn-rest-minus-15"
              type="button"
              className="h-9 px-2 rounded-[4px] bg-[#151E2C] border border-white/[0.06] text-[#CBD5E1] hover:bg-[#1C2738] hover:text-[#F1F5F9] font-mono tabular-nums text-[11px] font-bold transition-colors disabled:opacity-40"
              onClick={() => onAdjust(-15)}
              disabled={isFinished}
              aria-label="Diminuir 15 segundos do descanso"
            >
              -15s
            </button>

            <button
              id="btn-rest-plus-15"
              type="button"
              className="h-9 px-2 rounded-[4px] bg-[#151E2C] border border-white/[0.06] text-[#CBD5E1] hover:bg-[#1C2738] hover:text-[#F1F5F9] font-mono tabular-nums text-[11px] font-bold transition-colors"
              onClick={() => onAdjust(15)}
              aria-label="Adicionar 15 segundos ao descanso"
            >
              +15s
            </button>

            {isRunning ? (
              <button
                id="btn-pause-rest"
                type="button"
                className="flex items-center justify-center w-9 h-9 rounded-[4px] bg-[#F59E0B]/15 text-[#F59E0B] hover:bg-[#F59E0B]/25 transition-colors"
                onClick={onPause}
                aria-label="Pausar descanso"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M5 4h3v12H5zm7 0h3v12h-3z" />
                </svg>
              </button>
            ) : (
              <button
                id="btn-resume-rest"
                type="button"
                className="flex items-center justify-center w-9 h-9 rounded-[4px] bg-[#C8FF47]/15 text-[#C8FF47] hover:bg-[#C8FF47]/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                onClick={onResume}
                aria-label="Retomar descanso"
                disabled={isFinished}
              >
                <svg className="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M4 4l12 6-12 6z" />
                </svg>
              </button>
            )}

            <button
              id="btn-reset-rest"
              type="button"
              className="flex items-center justify-center w-9 h-9 rounded-[4px] bg-[#151E2C] border border-white/[0.06] text-[#CBD5E1] hover:bg-[#1C2738] hover:text-[#F1F5F9] transition-colors"
              onClick={() => onReset()}
              aria-label={`Reiniciar descanso (${formatDuration(timer.durationSeconds)})`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Barra de progresso */}
        <div
          className="w-full h-1 bg-[#151E2C]"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full transition-[width] duration-200 linear ${isFinished ? 'bg-[#C8FF47]' : 'bg-[#38BDF8]'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
