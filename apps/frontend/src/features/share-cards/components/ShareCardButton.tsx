import React from 'react';
import { Share2 } from 'lucide-react';
import { clsx } from 'clsx';

export type ShareCardButtonVariant = 'icon' | 'pill' | 'primary';

export interface ShareCardButtonProps {
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  variant?: ShareCardButtonVariant;
  label?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

export const ShareCardButton: React.FC<ShareCardButtonProps> = ({
  onClick,
  variant = 'pill',
  label = 'Compartilhar',
  ariaLabel,
  className,
  disabled = false,
}) => {
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel || label}
        title={label}
        className={clsx(
          'inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] text-[#CBD5E1] hover:text-[#C8FF47] transition-colors cursor-pointer disabled:opacity-50 shrink-0',
          className
        )}
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  }

  if (variant === 'primary') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel || label}
        className={clsx(
          'inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] text-[#070B11] font-sans text-xs font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-50',
          className
        )}
      >
        <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel || label}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] hover:border-[#C8FF47]/40 text-[#E2E8F0] hover:text-[#C8FF47] font-sans text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0',
        className
      )}
    >
      <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
};
