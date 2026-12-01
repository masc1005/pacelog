import React, { HTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'sage'
    | 'lime'
    | 'emerald'
    | 'coral'
    | 'orange'
    | 'blue'
    | 'cyan'
    | 'green'
    | 'amber'
    | 'crimson'
    | 'purple'
    | 'ai'
    | 'neutral';
  size?: 'sm' | 'md';
  pulse?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'neutral',
  size = 'md',
  pulse = false,
  children,
  ...props
}) => {
  const variants = {
    lime: 'bg-[#C8FF47]/14 text-[#C8FF47]',
    emerald: 'bg-[#34D399]/14 text-[#34D399]',
    sage: 'bg-[#34D399]/14 text-[#34D399]',
    green: 'bg-[#34D399]/14 text-[#34D399]',
    coral: 'bg-[#FF6B4A]/14 text-[#FF6B4A]',
    orange: 'bg-[#FF6B4A]/14 text-[#FF6B4A]',
    crimson: 'bg-[#FF6B4A]/14 text-[#FF6B4A]',
    amber: 'bg-[#F59E0B]/14 text-[#F59E0B]',
    purple: 'bg-[#9B7BFF]/15 text-[#9B7BFF]',
    ai: 'bg-[#9B7BFF]/15 text-[#9B7BFF]',
    blue: 'bg-[#151E2C] text-[#94A3B8]',
    cyan: 'bg-[#151E2C] text-[#CBD5E1]',
    neutral: 'bg-[#151E2C] text-[#94A3B8]',
  };

  const sizes = {
    sm: 'text-[10px] px-2 py-0.5 font-mono font-medium tracking-wider',
    md: 'text-[11px] px-2.5 py-0.5 font-mono font-semibold tracking-wider',
  };

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center gap-1.5 rounded-full uppercase select-none transition-colors',
          variants[variant],
          sizes[size],
          className
        )
      )}
      {...props}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-current" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-current" />
        </span>
      )}
      {children}
    </span>
  );
};
