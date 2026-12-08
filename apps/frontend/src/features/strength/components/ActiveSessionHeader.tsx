import React from 'react';
import { formatDuration } from '../hooks/useSessionTimer';
import type { ActiveStrengthSession } from '@pacelog/shared';
import { X, ArrowLeft } from 'lucide-react';

interface ActiveSessionHeaderProps {
  session: ActiveStrengthSession;
  elapsedSeconds: number;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onCancel?: () => void;
  onMinimize?: () => void;
  isLoading?: boolean;
}

export const ActiveSessionHeader: React.FC<ActiveSessionHeaderProps> = ({
  session,
  elapsedSeconds,
  onPause,
  onResume,
  onFinish,
  onCancel,
  onMinimize,
  isLoading = false,
}) => {
  const isPaused = session.status === 'paused';

  return (
    <div className="flex items-center justify-between p-4 bg-[#0E1520] border-b border-white/[0.06]">
      <div className="flex items-center gap-3">
        {onMinimize && (
          <button
            id="btn-minimize-session"
            type="button"
            className="flex items-center justify-center w-9 h-9 rounded-full bg-[#1C2738]/70 text-[#F1F5F9] hover:bg-[#1C2738] hover:text-white border border-white/[0.06] transition-colors"
            onClick={onMinimize}
            title="Minimizar treino e voltar ao app"
            aria-label="Minimizar treino"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="flex flex-col gap-0.5">
          <h1 className="font-sans text-base sm:text-lg font-bold text-[#F1F5F9] ">
            Sessão de Musculação
          </h1>
          <SessionTimer seconds={elapsedSeconds} isPaused={isPaused} />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {onCancel && (
          <button
            id="btn-cancel-session"
            type="button"
            className="flex items-center justify-center w-9 h-9 rounded-full bg-[#FF6B35]/10 text-[#FF6B35] hover:bg-[#FF6B35]/20 border border-[#FF6B35]/30 transition-colors"
            onClick={onCancel}
            disabled={isLoading}
            title="Desistir / Descartar sessão"
            aria-label="Desistir da sessão"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {isPaused ? (
          <button
            id="btn-resume-session"
            className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#C8FF47]/10 text-[#C8FF47] hover:bg-[#C8FF47]/20 transition-colors"
            onClick={onResume}
            disabled={isLoading}
            aria-label="Retomar sessão"
          >
            <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 20 20"><path d="M4 4l12 6-12 6z" /></svg>
          </button>
        ) : (
          <button
            id="btn-pause-session"
            className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FFB800]/10 text-[#FFB800] hover:bg-[#FFB800]/20 transition-colors"
            onClick={onPause}
            disabled={isLoading}
            aria-label="Pausar sessão"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M5 4h3v12H5zm7 0h3v12h-3z" /></svg>
          </button>
        )}

        <button
          id="btn-finish-session"
          className="py-2 px-3 sm:px-4 bg-[#C8FF47] text-[#0A0D14] hover:bg-[#bce65c] font-mono text-xs uppercase font-bold tracking-widest rounded-[2px] transition-colors shadow-[0_0_10px_rgba(212,246,132,0.2)]"
          onClick={onFinish}
          disabled={isLoading}
        >
          Finalizar
        </button>
      </div>
    </div>
  );
};

interface SessionTimerProps {
  seconds: number;
  isPaused: boolean;
}

export const SessionTimer: React.FC<SessionTimerProps> = ({
  seconds,
  isPaused,
}) => {
  return (
    <div
      className={`flex items-center gap-2 font-mono tabular-nums text-sm tracking-wider ${isPaused ? 'text-[#94A3B8]' : 'text-[#C8FF47]'}`}
      aria-label={`Duração da sessão: ${formatDuration(seconds)}${isPaused ? ' — pausado' : ''}`}
      aria-live="polite"
    >
      <span className="font-mono tabular-nums font-bold">{formatDuration(seconds)}</span>
      {isPaused && (
        <span
          className="text-[10px] uppercase bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 px-2 py-0.5 rounded-[2px] font-bold tracking-widest"
          aria-hidden="true"
        >
          PAUSADO
        </span>
      )}
    </div>
  );
};
