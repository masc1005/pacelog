import React, { HTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'watch' | 'module' | 'simple' | 'elevated';
  glow?: 'sage' | 'orange' | 'blue' | 'ai' | 'none';
  interactive?: boolean;
  cornerTagTopLeft?: string;
  cornerTagBottomRight?: string;
}

export const Card: React.FC<CardProps> = ({
  className,
  variant = 'watch',
  glow = 'none',
  interactive = false,
  cornerTagTopLeft,
  cornerTagBottomRight,
  children,
  ...props
}) => {
  const glows = {
    none: 'border-white/[0.06]',
    sage: 'border-[#C8FF47]/30 shadow-[0_0_24px_rgba(200,255,71,0.06)]',
    orange: 'border-[#FF6B4A]/30 shadow-[0_0_24px_rgba(255,107,74,0.06)]',
    blue: 'border-white/10',
    ai: 'border-[#9B7BFF]/30 shadow-[0_0_24px_rgba(155,123,255,0.08)]',
  };

  return (
    <div
      className={twMerge(
        clsx(
          'relative text-[#F1F5F9] p-4 sm:p-5 rounded-2xl border transition-all duration-200',
          variant === 'elevated' ? 'bg-[#151E2C]' : 'bg-[#0E1520]',
          glows[glow],
          interactive &&
            'hover:bg-[#151E2C] hover:border-white/12 active:scale-[0.99] cursor-pointer',
          className
        )
      )}
      {...props}
    >
      {cornerTagTopLeft && (
        <div className="mb-2 inline-flex items-center px-2 py-0.5 rounded-full bg-[#151E2C] font-mono text-[10px] text-[#94A3B8] tracking-wider uppercase select-none">
          {cornerTagTopLeft}
        </div>
      )}

      {children}

      {cornerTagBottomRight && (
        <div className="mt-2 flex justify-end">
          <span className="px-2 py-0.5 rounded-full bg-[#151E2C] font-mono text-[10px] text-[#C8FF47] tracking-wider uppercase select-none">
            {cornerTagBottomRight}
          </span>
        </div>
      )}
    </div>
  );
};
