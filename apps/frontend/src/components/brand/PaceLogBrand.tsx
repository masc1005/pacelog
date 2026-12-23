import React, { useId } from 'react';
import { clsx } from 'clsx';

export interface PaceLogMarkProps {
  className?: string;
  title?: string;
}

/**
 * PaceLog Brand Mark (V1.0):
 * - Ângulo aerodinâmico do "P"
 * - 7 barras horizontais de telemetria de velocidade
 * - Seta diagonal ascendente de progressão
 * - Velocity Gradient: Neon Lime (#A6F61A) → Electric Cyan (#00DFFC) → Royal Blue (#2563EB)
 */
export const PaceLogMark: React.FC<PaceLogMarkProps> = ({ className = 'h-6 w-6', title }) => {
  const uid = useId().replace(/:/g, '');
  const bowlGradId = `pl-bowl-${uid}`;
  const arrowGradId = `pl-arrow-${uid}`;
  const barsGradId = `pl-bars-${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx('shrink-0 select-none', className)}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={bowlGradId} x1="15%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#A6F61A" />
          <stop offset="52%" stopColor="#00DFFC" />
          <stop offset="100%" stopColor="#0088A8" />
        </linearGradient>
        <linearGradient id={arrowGradId} x1="15%" y1="100%" x2="85%" y2="0%">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="48%" stopColor="#00DFFC" />
          <stop offset="100%" stopColor="#A6F61A" />
        </linearGradient>
        <linearGradient id={barsGradId} x1="20%" y1="0%" x2="40%" y2="100%">
          <stop offset="0%" stopColor="#A6F61A" />
          <stop offset="50%" stopColor="#00DFFC" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* 7 barras de telemetria de velocidade com gradiente contínuo (Lime → Cyan → Royal Blue) */}
      <path
        d="M28 36 H74 L70 44.5 H25 Z M24 48 H63 L59 56 H21 Z M20 59.5 H49 L46 66.5 H18 Z M17 70 H40 L37 76.5 H15 Z M14 80 H34 L31 86 H12 Z M11 89.5 H29 L26 95 H9 Z M8 98.5 H24 L21 104 H6 Z"
        fill={`url(#${barsGradId})`}
      />

      {/* Arco aerodinâmico superior do "P" */}
      <path
        d="M17 16 L76 16 C100 16 112 31 108 53 C104 74 87 86 64 86 L55 86 L61 71 C77 71 88 64 91 52 C94 40 87 31 73 31 L27 31 L17 16 Z"
        fill={`url(#${bowlGradId})`}
      />

      {/* Seta de progressão ascendente atravessando o núcleo do "P" */}
      <path
        d="M32 106 C38 82 50 66 66 56 L58 49 L86 44 L78 70 L70 63 C58 72 50 86 46 106 Z"
        fill={`url(#${arrowGradId})`}
      />

      {/* Brilho sutil na ponta da seta */}
      <path
        d="M60 49.5 L85 44.5 L78 68"
        fill="none"
        stroke="#F0F4F8"
        strokeOpacity="0.55"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export interface PaceLogLogoProps {
  showSubtitle?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const LOGO_SIZES = {
  sm: { mark: 'h-7 w-7', word: 'text-lg', sub: 'text-[8px]' },
  md: { mark: 'h-9 w-9', word: 'text-2xl', sub: 'text-[9px]' },
  lg: { mark: 'h-11 w-11', word: 'text-3xl', sub: 'text-[10px]' },
};

/**
 * Logo Principal PaceLog V1.0:
 * Símbolo aerodinâmico "P" + wordmark itálico "PACELOG" (OG em Velocity Gradient) + "PRECISION TELEMETRY"
 */
export const PaceLogLogo: React.FC<PaceLogLogoProps> = ({
  showSubtitle = true,
  size = 'md',
  className,
}) => {
  const s = LOGO_SIZES[size];

  return (
    <div className={clsx('inline-flex items-center gap-2.5 select-none', className)}>
      <PaceLogMark className={s.mark} />
      <div className="flex flex-col leading-none">
        <span
          className={clsx(
            'font-sans font-extrabold italic tracking-[0.06em] uppercase leading-none text-[#F0F4F8]',
            s.word
          )}
        >
          PACEL
          <span className="text-velocity-gradient">OG</span>
        </span>
        {showSubtitle && (
          <span
            className={clsx(
              'font-mono tracking-[0.24em] uppercase text-[#94A3B8] mt-1 leading-none',
              s.sub
            )}
          >
            PRECISION TELEMETRY
          </span>
        )}
      </div>
    </div>
  );
};
