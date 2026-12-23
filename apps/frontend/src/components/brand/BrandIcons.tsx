import React, { useId } from 'react';
import { clsx } from 'clsx';
import type { SportKey } from '@pacelog/shared';

export type VelocityIconVariant = 'velocity' | 'mono' | 'ai';

export interface VelocityIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  /** 'velocity' usa o gradiente assinatura (#A6F61A -> #00DFFC -> #0088A8); 'ai' usa o gradiente exclusivo IA (#E9D5FF -> #9B7BFF -> #6366F1); 'mono' usa currentColor */
  variant?: VelocityIconVariant;
}

export type VelocityIconComponent = React.FC<VelocityIconProps>;

function useVelocityPaint(prefix: string, variant: VelocityIconVariant = 'velocity') {
  const uid = useId().replace(/:/g, '');
  const id = `${prefix}-${uid}`;
  const useGradient = variant === 'velocity' || variant === 'ai';
  return {
    id,
    variant,
    useGradient,
    stroke: useGradient ? `url(#${id})` : 'currentColor',
    fill: useGradient ? `url(#${id})` : 'currentColor',
  };
}

const VelocityStrokeDefs: React.FC<{ id: string }> = ({ id }) => (
  <defs>
    <linearGradient id={id} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stopColor="#A6F61A" />
      <stop offset="55%" stopColor="#00DFFC" />
      <stop offset="100%" stopColor="#0088A8" />
    </linearGradient>
  </defs>
);

const AiStrokeDefs: React.FC<{ id: string }> = ({ id }) => (
  <defs>
    <linearGradient id={id} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stopColor="#E9D5FF" />
      <stop offset="52%" stopColor="#9B7BFF" />
      <stop offset="100%" stopColor="#6366F1" />
    </linearGradient>
  </defs>
);

// ==========================================
// 1. NAVEGAÇÃO PRINCIPAL (BottomNav / Desktop)
// ==========================================

/** Navegação: Início (Hub de Telemetria) */
export const VelocityHomeIcon: VelocityIconComponent = ({
  className = 'h-5 w-5',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vnav-home', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M3.5 10.8L12 3.8L20.5 10.8V19C20.5 19.8 19.8 20.5 19 20.5H5C4.2 20.5 3.5 19.8 3.5 19V10.8Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 20.5V14.5C9.5 13.9 9.9 13.5 10.5 13.5H13.5C14.1 13.5 14.5 13.9 14.5 14.5V20.5"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Navegação: Sessões (Checklist de Telemetria) */
export const VelocitySessionsIcon: VelocityIconComponent = ({
  className = 'h-5 w-5',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vnav-sess', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M3.8 7L5.6 8.8L8.8 5.2M3.8 13L5.6 14.8L8.8 11.2M4.5 18.5H7.8"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 7H20.2M12 13H20.2M12 18.5H17.5"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Navegação: Progresso (Barras + Seta de Evolução Velocity) */
export const VelocityProgressIcon: VelocityIconComponent = ({
  className = 'h-5 w-5',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vnav-prog', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M4.5 19.5V15.5M9.5 19.5V12.5M14.5 19.5V13.8M19.5 19.5V9.5"
        stroke={paint.stroke}
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path
        d="M4.5 11.2L9.5 7.2L14 9.5L19.5 4.5M16 4.5H19.5V8"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Navegação: Perfil (Insígnia do Atleta) */
export const VelocityProfileIcon: VelocityIconComponent = ({
  className = 'h-5 w-5',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vnav-prof', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="12" cy="12" r="9" stroke={paint.stroke} strokeWidth="1.75" />
      <circle cx="12" cy="9.4" r="2.9" stroke={paint.stroke} strokeWidth="1.65" />
      <path
        d="M6.8 18.8C7.9 16.3 9.8 15 12 15C14.2 15 16.1 16.3 17.2 18.8"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
};

// ==========================================
// 2. MODALIDADES ESPORTIVAS (9 Esportes Oficiais)
// ==========================================

/** Esporte: Corrida / Splits (Brand Sheet V1.0) */
export const VelocityRunningIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-run', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M3 16.5H19.5C20.6 16.5 21.5 15.6 21.5 14.5C21.5 13.6 20.9 12.8 20 12.6L15.5 11.4L12.6 7.5C12.2 7 11.4 6.9 10.9 7.3L8.8 9.2L6.2 8.2L4.2 12.2C3.4 13.8 3 15.2 3 16.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 19.5H20.5M9.5 11.5L11.5 12.5M12.5 10.5L14 11.5"
        stroke={paint.stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Esporte: Força / Musculação (Brand Sheet V1.0) */
export const VelocityStrengthIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-str', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M14.5 9.5L9.5 14.5M17 4.5L19.5 7M4.5 17L7 19.5M13.5 5.5L18.5 10.5L16.5 12.5L11.5 7.5L13.5 5.5ZM7.5 11.5L12.5 16.5L10.5 18.5L5.5 13.5L7.5 11.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Esporte: Boxe (Luva geométrica + arco de impacto) */
export const VelocityBoxingIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-box', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M7.5 15.5V9.2C7.5 6.3 9.7 4.5 13 4.5H15.2C18.1 4.5 20 6.5 20 9.4V11.2C20 13.8 18.2 15.5 15.5 15.5H7.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 10.2H6C4.8 10.2 4 11.1 4 12.2C4 13.4 4.8 14.2 6 14.2H7.5M8.5 15.5L9.2 19.5H16.8L17.5 15.5M12.5 8.2H16"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Esporte: Jiu-Jitsu (Lapela de Kimono + Nó da Faixa) */
export const VelocityJiuJitsuIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-bjj', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M6.5 4.5L3.5 7.5L5.8 10.5L7.5 9.2V19.5H16.5V9.2L18.2 10.5L20.5 7.5L17.5 4.5L14.5 5.5L12 10.5L9.5 5.5L6.5 4.5Z"
        stroke={paint.stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 14H16.5M12 14L9.8 18.5M12 14L14.2 18.5"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Esporte: Futevôlei (Rede de praia + trajetória de bola) */
export const VelocityFutevoleiIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-ftv', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="16.5" cy="7" r="3" stroke={paint.stroke} strokeWidth="1.75" />
      <path
        d="M4.5 9.5C6.8 6.8 9.8 5.5 12.2 6"
        stroke={paint.stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M4 13.5H20M4 19.5V12.5M20 19.5V12.5M4 16.5H20M9.3 13.5V16.5M14.7 13.5V16.5"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Esporte: Futebol (Bola geométrica de telemetria) */
export const VelocityFootballIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-fut', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="12" cy="12" r="8.8" stroke={paint.stroke} strokeWidth="1.75" />
      <polygon
        points="12,8.2 15.5,10.8 14.2,14.8 9.8,14.8 8.5,10.8"
        stroke={paint.stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M12 8.2V3.4M15.5 10.8L20.1 9.3M14.2 14.8L17.1 18.8M9.8 14.8L6.9 18.8M8.5 10.8L3.9 9.3"
        stroke={paint.stroke}
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Esporte: Natação (Braçada + ondas paralelas de precisão) */
export const VelocitySwimmingIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-swim', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="16.8" cy="7.2" r="2" stroke={paint.stroke} strokeWidth="1.7" />
      <path
        d="M5.5 12.2L10.5 8.5L14.2 11.2L12.5 13.5"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 16C4.5 14.8 6 14.8 7.5 16C9 17.2 10.5 17.2 12 16C13.5 14.8 15 14.8 16.5 16C18 17.2 19.5 17.2 21 16"
        stroke={paint.stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M3.5 19.5C5 18.4 6.5 18.4 8 19.5C9.5 20.6 11 20.6 12.5 19.5C14 18.4 15.5 18.4 17 19.5C18.5 20.6 19.8 20.6 20.8 19.5"
        stroke={paint.stroke}
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Esporte: Ciclismo (Quadro road geométrico + rodas) */
export const VelocityCyclingIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-cyc', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="6.2" cy="16.2" r="3.4" stroke={paint.stroke} strokeWidth="1.75" />
      <circle cx="17.8" cy="16.2" r="3.4" stroke={paint.stroke} strokeWidth="1.75" />
      <path
        d="M6.2 16.2L10.5 9.8H15.5L17.8 16.2M10.5 9.8L12.2 16.2H6.2M14.2 6.8H17.2L15.5 9.8M8.8 7.6H11.5"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Esporte: FitDance (Pulso rítmico cinético) */
export const VelocityFitDanceIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vs-fit', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M9.5 17.2V6.5L19 4.5V15.2"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.5 10.2L19 8.2" stroke={paint.stroke} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="7" cy="17.5" r="2.5" stroke={paint.stroke} strokeWidth="1.75" />
      <circle cx="16.5" cy="15.5" r="2.5" stroke={paint.stroke} strokeWidth="1.75" />
    </svg>
  );
};

// ==========================================
// 3. TELEMETRIA, METAS, AGENDA & EQUIPAMENTOS
// ==========================================

/** Telemetria: Prontidão / Coração ECG (Brand Sheet V1.0) */
export const VelocityHeartIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-heart', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M12 20.2C12 20.2 4 15.2 4 9.3C4 6.6 6.1 4.5 8.7 4.5C10.2 4.5 11.4 5.2 12 6.3C12.6 5.2 13.8 4.5 15.3 4.5C17.9 4.5 20 6.6 20 9.3C20 15.2 12 20.2 12 20.2Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 11.8H9.4L10.8 9.2L13.1 14.2L14.5 11.8H17.2"
        stroke={paint.stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Telemetria: Cronômetro / Duração (Brand Sheet V1.0) */
export const VelocityChronoIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-chrono', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="12" cy="13.5" r="7.5" stroke={paint.stroke} strokeWidth="1.75" />
      <path
        d="M9.5 3H14.5M12 3V6M12 13.5L15.2 10.3M17.5 7.5L19 6"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Telemetria: Carga / Load Battery (Brand Sheet V1.0) */
export const VelocityLoadIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-load', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <rect
        x="2.5"
        y="7"
        width="16.5"
        height="10"
        rx="2.2"
        stroke={paint.stroke}
        strokeWidth="1.75"
      />
      <path
        d="M21 10.2V13.8"
        stroke={paint.stroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="5" y="9.5" width="2.5" height="5" rx="0.6" fill={paint.fill} />
      <rect x="9" y="9.5" width="2.5" height="5" rx="0.6" fill={paint.fill} />
      <rect x="13" y="9.5" width="2.5" height="5" rx="0.6" fill={paint.fill} />
    </svg>
  );
};

/** Telemetria: GPS / Percurso & Distância (Brand Sheet V1.0) */
export const VelocityGpsIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-gps', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M17.5 3.5C15.5 3.5 14 5 14 7C14 9.5 17.5 13 17.5 13C17.5 13 21 9.5 21 7C21 5 19.5 3.5 17.5 3.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="7" r="1.2" fill={paint.fill} />
      <circle cx="6.5" cy="15.5" r="2.5" stroke={paint.stroke} strokeWidth="1.75" />
      <path
        d="M6.5 18C6.5 19.6 7.8 20.5 9.5 20.5H13.5C15.4 20.5 17 19.1 17 17.3C17 15.7 15.6 14.5 13.8 14.5H11.8"
        stroke={paint.stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Telemetria: Alvo / Metas (Brand Sheet UI Patterns) */
export const VelocityTargetIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-target', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="12" cy="12" r="7.5" stroke={paint.stroke} strokeWidth="1.75" />
      <circle cx="12" cy="12" r="3.4" stroke={paint.stroke} strokeWidth="1.6" />
      <path
        d="M12 2.5V5.8M12 18.2V21.5M2.5 12H5.8M18.2 12H21.5"
        stroke={paint.stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Telemetria: Ofensiva / Sequência (Chama Aerodinâmica) */
export const VelocityFlameIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-flame', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M12.5 3.2C14.8 6.4 18.2 8.7 18.2 13.4C18.2 17.2 15.4 20.5 11.8 20.5C8.2 20.5 5.8 17.6 5.8 14C5.8 11.4 7.1 9.2 8.6 7.8C8.8 9.4 9.7 10.3 10.6 10.5C10.2 7.5 11.1 5 12.5 3.2Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 13.2C13.3 14.4 13.8 15.5 13.8 16.5C13.8 17.7 12.9 18.6 11.8 18.6C10.7 18.6 9.8 17.7 9.8 16.5C9.8 15.4 10.7 14.3 12.2 13.2Z"
        stroke={paint.stroke}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Telemetria: Agenda Semanal */
export const VelocityCalendarIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-cal', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <rect
        x="3.5"
        y="5.2"
        width="17"
        height="15.3"
        rx="2.6"
        stroke={paint.stroke}
        strokeWidth="1.75"
      />
      <path
        d="M8 3V6.8M16 3V6.8M3.5 10H20.5"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect x="7.5" y="13.2" width="2.4" height="2.4" rx="0.6" fill={paint.fill} />
      <rect x="11.2" y="13.2" width="2.4" height="2.4" rx="0.6" fill={paint.fill} />
      <rect x="14.9" y="13.2" width="2.4" height="2.4" rx="0.6" fill={paint.fill} />
    </svg>
  );
};

/** Telemetria: Rank / Troféu de Conquista */
export const VelocityTrophyIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-trophy', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M7.5 4.5H16.5V10.5C16.5 13 14.5 15 12 15C9.5 15 7.5 13 7.5 10.5V4.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 6.5H4.5V8.8C4.5 10.4 5.8 11.7 7.5 11.8M16.5 6.5H19.5V8.8C19.5 10.4 18.2 11.7 16.5 11.8M12 15V19.5M8.5 19.5H15.5"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Telemetria: Histórico (Cronômetro Reverso) */
export const VelocityHistoryIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-hist', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M4.2 12A7.8 7.8 0 1 0 6.5 6.5L4 8.8M4 5V8.8H7.8"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 8.2V12.2L14.8 14"
        stroke={paint.stroke}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Equipamentos: Engrenagem / Gear de Precisão */
export const VelocityGearIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-gear', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <circle cx="12" cy="12" r="3" stroke={paint.stroke} strokeWidth="1.75" />
      <path
        d="M12 3.2L13.7 5.5L16.6 5.2L17.3 8L19.8 9.5L19 12.3L20.5 14.8L18.2 16.5L18.4 19.3L15.6 19.6L14 21.8L11.4 20.6L8.8 21.8L7.2 19.6L4.4 19.3L4.6 16.5L2.3 14.8L3.8 12.3L3 9.5L5.5 8L6.2 5.2L9.1 5.5L12 3.2Z"
        stroke={paint.stroke}
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Equipamentos: Rashguard / Camiseta de Compressão */
export const VelocityRashguardIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-rash', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M8.5 4.5C9.4 5.7 10.6 6.3 12 6.3C13.4 6.3 14.6 5.7 15.5 4.5L20.2 7.5L18.4 11.4L16.2 10.3V19.5H7.8V10.3L5.6 11.4L3.8 7.5L8.5 4.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 12.5H14"
        stroke={paint.stroke}
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Corpo: Balança Biométrica */
export const VelocityScaleIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-scale', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="3.2"
        stroke={paint.stroke}
        strokeWidth="1.75"
      />
      <path
        d="M8.2 10.5A4.2 4.2 0 0 1 15.8 10.5M12 10.5L13.8 8.2M8.5 16H15.5"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Conta: Escudo de Privacidade & Backup */
export const VelocityShieldIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-shield', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <path
        d="M12 3.5L19 6.3V11.8C19 16.2 16 19.3 12 20.7C8 19.3 5 16.2 5 11.8V6.3L12 3.5Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M9.2 12.1L11.1 14L15 10.1"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** App: Dispositivo / PWA */
export const VelocityDeviceIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'velocity',
  ...props
}) => {
  const paint = useVelocityPaint('vt-dev', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient && <VelocityStrokeDefs id={paint.id} />}
      <rect
        x="6.5"
        y="3"
        width="11"
        height="18"
        rx="2.4"
        stroke={paint.stroke}
        strokeWidth="1.75"
      />
      <path
        d="M10.5 17.8H13.5M10 6.2H14"
        stroke={paint.stroke}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Inteligência Artificial: Sparkle Neural de Telemetria (exclusivo IA #9B7BFF) */
export const VelocityAiIcon: VelocityIconComponent = ({
  className = 'h-4 w-4',
  variant = 'ai',
  ...props
}) => {
  const paint = useVelocityPaint('vt-ai', variant);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={clsx('shrink-0', className)}
      aria-hidden="true"
      {...props}
    >
      {paint.useGradient &&
        (paint.variant === 'velocity' ? (
          <VelocityStrokeDefs id={paint.id} />
        ) : (
          <AiStrokeDefs id={paint.id} />
        ))}
      {/* Estrela neural principal com contorno geométrico de telemetria */}
      <path
        d="M10.4 3.6C11.1 8.4 12.4 11.1 17.2 12C12.4 12.9 11.1 15.6 10.4 20.4C9.7 15.6 8.4 12.9 3.6 12C8.4 11.1 9.7 8.4 10.4 3.6Z"
        stroke={paint.stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Núcleo diamante interno (assinatura neural PaceLog) */}
      <path d="M10.4 10.3L12.1 12L10.4 13.7L8.7 12L10.4 10.3Z" fill={paint.fill} />
      {/* Centelha orbital superior direita */}
      <path
        d="M18.3 2.8C18.6 4.5 19.3 5.2 21 5.5C19.3 5.8 18.6 6.5 18.3 8.2C18 6.5 17.3 5.8 15.6 5.5C17.3 5.2 18 4.5 18.3 2.8Z"
        stroke={paint.stroke}
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Micro-pulso orbital inferior direito */}
      <circle cx="18.4" cy="17.8" r="1.25" fill={paint.fill} />
    </svg>
  );
};

// ==========================================
// 4. MAPA CENTRAL DE ÍCONES POR MODALIDADE
// ==========================================

export const VELOCITY_SPORT_ICONS: Record<SportKey, VelocityIconComponent> = {
  running: VelocityRunningIcon,
  strength: VelocityStrengthIcon,
  boxing: VelocityBoxingIcon,
  jiujitsu: VelocityJiuJitsuIcon,
  futevolei: VelocityFutevoleiIcon,
  football: VelocityFootballIcon,
  swimming: VelocitySwimmingIcon,
  cycling: VelocityCyclingIcon,
  fitdance: VelocityFitDanceIcon,
};

export function getVelocitySportIcon(sportKey: string): VelocityIconComponent {
  return VELOCITY_SPORT_ICONS[sportKey as SportKey] ?? VelocityRunningIcon;
}
