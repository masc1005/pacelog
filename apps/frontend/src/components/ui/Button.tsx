import React, { ButtonHTMLAttributes, forwardRef } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'tactile'
    | 'primary'
    | 'sage'
    | 'ai'
    | 'secondary'
    | 'outline'
    | 'ghost'
    | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'relative inline-flex items-center justify-center whitespace-nowrap font-sans font-semibold tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B11] disabled:opacity-50 disabled:cursor-not-allowed select-none rounded-xl cursor-pointer active:scale-[0.98]';

    const variants = {
      primary:
        'bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-bold shadow-[0_4px_18px_rgba(200,255,71,0.18)] focus-visible:ring-[#C8FF47]',
      tactile:
        'bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-bold shadow-[0_4px_18px_rgba(200,255,71,0.18)] focus-visible:ring-[#C8FF47]',
      sage:
        'bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-bold shadow-[0_4px_18px_rgba(200,255,71,0.18)] focus-visible:ring-[#C8FF47]',
      ai:
        'bg-[#9B7BFF]/15 text-[#C4B5FD] hover:bg-[#9B7BFF]/25 hover:text-white border border-[#9B7BFF]/30 focus-visible:ring-[#9B7BFF]',
      secondary:
        'bg-[#151E2C] text-[#F1F5F9] hover:bg-[#1C2738] border border-white/[0.06] focus-visible:ring-white/30',
      outline:
        'bg-transparent text-[#F1F5F9] hover:bg-[#151E2C] border border-white/10 hover:border-white/20 focus-visible:ring-white/30',
      ghost:
        'bg-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] focus-visible:ring-white/25',
      danger:
        'bg-[#FF6B4A]/15 text-[#FF6B4A] hover:bg-[#FF6B4A]/25 border border-[#FF6B4A]/30 focus-visible:ring-[#FF6B4A]',
    };

    const sizes = {
      sm: 'text-xs px-3 py-1.5 gap-1.5 h-8',
      md: 'text-sm px-4 py-2.5 gap-2 h-10',
      lg: 'text-sm px-6 py-3.5 gap-2.5 h-12',
      icon: 'p-2 h-10 w-10 justify-center',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={twMerge(clsx(baseStyles, variants[variant], sizes[size], className))}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span className="text-xs font-medium">Processando…</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
