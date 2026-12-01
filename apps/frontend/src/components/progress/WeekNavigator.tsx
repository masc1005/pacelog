import React from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

interface WeekNavigatorProps {
  weekOffset: number;
  periodLabel?: string;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetWeek?: () => void;
  isLoading?: boolean;
  className?: string;
}

export const WeekNavigator: React.FC<WeekNavigatorProps> = ({
  weekOffset,
  periodLabel,
  onPrevWeek,
  onNextWeek,
  onResetWeek,
  isLoading = false,
  className = '',
}) => {
  const isCurrentWeek = weekOffset === 0;

  const weekDescription = isCurrentWeek
    ? 'Esta semana'
    : weekOffset === -1
      ? 'Semana passada'
      : `${Math.abs(weekOffset)} sem. atrás`;

  return (
    <div
      className={`flex items-center justify-between gap-2 bg-[#0E1520] border border-white/[0.06] rounded-2xl px-3 py-2 ${className}`}
    >
      <button
        type="button"
        onClick={onPrevWeek}
        disabled={isLoading}
        aria-label="Semana anterior"
        className="p-1.5 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] text-[#F1F5F9] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center justify-center gap-2 text-center min-w-0">
        {isCurrentWeek && (
          <span className="w-2 h-2 rounded-full bg-[#C8FF47] shrink-0" />
        )}
        <span className="font-sans text-xs font-semibold text-[#F1F5F9] truncate">
          {weekDescription}
        </span>
        {periodLabel && (
          <span className="font-mono text-[11px] text-[#64748B] shrink-0">
            • {periodLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isCurrentWeek && onResetWeek && (
          <button
            type="button"
            onClick={onResetWeek}
            disabled={isLoading}
            title="Voltar para a semana atual"
            aria-label="Voltar para a semana atual"
            className="p-1.5 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] text-[#94A3B8] hover:text-[#C8FF47] transition-colors cursor-pointer flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onNextWeek}
          disabled={isCurrentWeek || isLoading}
          aria-label="Próxima semana"
          className="p-1.5 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] text-[#F1F5F9] transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
