import React, { InputHTMLAttributes, forwardRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Eye, EyeOff } from 'lucide-react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  errorCode?: string;
  leftIcon?: React.ReactNode;
  isPassword?: boolean;
  variant?: 'precision' | 'boxed';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      helperText,
      error,
      errorCode,
      leftIcon,
      isPassword = false,
      variant = 'precision',
      type = 'text',
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    const [showPassword, setShowPassword] = useState(false);
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
      <div className="w-full min-w-0 flex flex-col gap-1.5 text-left font-sans">
        {label && (
          <label
            htmlFor={inputId}
            className={clsx(
              'text-xs font-sans font-medium select-none flex items-center justify-between',
              error ? 'text-[#FF6B4A]' : 'text-[#CBD5E1]'
            )}
          >
            <span>{label}</span>
            {error && errorCode && (
              <span className="font-mono text-[10px] text-[#FF6B4A]">{errorCode}</span>
            )}
          </label>
        )}

        <div className="relative flex items-center min-w-0 w-full">
          {leftIcon && (
            <div
              className={clsx(
                'absolute left-3.5 inset-y-0 flex items-center justify-center pointer-events-none',
                error ? 'text-[#FF6B4A]' : 'text-[#94A3B8]'
              )}
            >
              {leftIcon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            type={inputType}
            disabled={disabled}
            className={twMerge(
              clsx(
                variant === 'precision'
                  ? 'input-precision w-full min-w-0 max-w-full box-border h-11 text-sm text-[#F1F5F9] placeholder-[#64748B]'
                  : 'w-full min-w-0 max-w-full box-border h-11 bg-[#151E2C] text-[#F1F5F9] placeholder-[#64748B] rounded-xl px-3.5 py-2.5 text-sm border border-white/[0.06] focus:outline-none focus:border-[#C8FF47]/60 focus:bg-[#1C2738]',
                leftIcon && 'pl-10',
                isPassword && 'pr-10',
                error && 'error border-[#FF6B4A]',
                className
              )
            )}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-2.5 inset-y-0 my-auto h-8 w-8 flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] focus:outline-none transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>

        {error && (
          <p className="text-xs font-sans text-[#FF6B4A] flex items-center gap-1 mt-0.5">
            <span>•</span> {error}
          </p>
        )}

        {!error && helperText && (
          <p className="text-xs font-sans text-[#94A3B8] mt-0.5">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
