import React, { useId } from 'react';
import { clsx } from 'clsx';

export interface VelocityIconProps {
  className?: string;
}

function useVelocityStrokeId(prefix: string) {
  const uid = useId().replace(/:/g, '');
  return `${prefix}-${uid}`;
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

/** Ícone funcional de Corrida / Splits (Velocity Gradient) */
export const VelocityRunningIcon: React.FC<VelocityIconProps> = ({ className = 'h-4 w-4' }) => {
  const id = useVelocityStrokeId('vr');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={clsx('shrink-0', className)} aria-hidden="true">
      <VelocityStrokeDefs id={id} />
      <path
        d="M3 16.5H19.5C20.6 16.5 21.5 15.6 21.5 14.5C21.5 13.6 20.9 12.8 20 12.6L15.5 11.4L12.6 7.5C12.2 7 11.4 6.9 10.9 7.3L8.8 9.2L6.2 8.2L4.2 12.2C3.4 13.8 3 15.2 3 16.5Z"
        stroke={`url(#${id})`}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 19.5H20.5M9.5 11.5L11.5 12.5M12.5 10.5L14 11.5"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Ícone funcional de Força / Musculação (Velocity Gradient) */
export const VelocityStrengthIcon: React.FC<VelocityIconProps> = ({ className = 'h-4 w-4' }) => {
  const id = useVelocityStrokeId('vs');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={clsx('shrink-0', className)} aria-hidden="true">
      <VelocityStrokeDefs id={id} />
      <path
        d="M14.5 9.5L9.5 14.5M17 4.5L19.5 7M4.5 17L7 19.5M13.5 5.5L18.5 10.5L16.5 12.5L11.5 7.5L13.5 5.5ZM7.5 11.5L12.5 16.5L10.5 18.5L5.5 13.5L7.5 11.5Z"
        stroke={`url(#${id})`}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Ícone funcional de Prontidão / Coração ECG (Velocity Gradient) */
export const VelocityHeartIcon: React.FC<VelocityIconProps> = ({ className = 'h-4 w-4' }) => {
  const id = useVelocityStrokeId('vh');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={clsx('shrink-0', className)} aria-hidden="true">
      <VelocityStrokeDefs id={id} />
      <path
        d="M12 20.2C12 20.2 4 15.2 4 9.3C4 6.6 6.1 4.5 8.7 4.5C10.2 4.5 11.4 5.2 12 6.3C12.6 5.2 13.8 4.5 15.3 4.5C17.9 4.5 20 6.6 20 9.3C20 15.2 12 20.2 12 20.2Z"
        stroke={`url(#${id})`}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 11.8H9.4L10.8 9.2L13.1 14.2L14.5 11.8H17.2"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Ícone funcional de Cronômetro / Telemetria (Velocity Gradient) */
export const VelocityChronoIcon: React.FC<VelocityIconProps> = ({ className = 'h-4 w-4' }) => {
  const id = useVelocityStrokeId('vc');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={clsx('shrink-0', className)} aria-hidden="true">
      <VelocityStrokeDefs id={id} />
      <circle cx="12" cy="13.5" r="7.5" stroke={`url(#${id})`} strokeWidth="1.75" />
      <path
        d="M9.5 3H14.5M12 3V6M12 13.5L15.2 10.3M17.5 7.5L19 6"
        stroke={`url(#${id})`}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};

/** Ícone funcional de Carga / Load Battery (Velocity Gradient) */
export const VelocityLoadIcon: React.FC<VelocityIconProps> = ({ className = 'h-4 w-4' }) => {
  const id = useVelocityStrokeId('vl');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={clsx('shrink-0', className)} aria-hidden="true">
      <VelocityStrokeDefs id={id} />
      <rect
        x="2.5"
        y="7"
        width="16.5"
        height="10"
        rx="2.2"
        stroke={`url(#${id})`}
        strokeWidth="1.75"
      />
      <path
        d="M21 10.2V13.8"
        stroke={`url(#${id})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="5" y="9.5" width="2.5" height="5" rx="0.6" fill={`url(#${id})`} />
      <rect x="9" y="9.5" width="2.5" height="5" rx="0.6" fill={`url(#${id})`} />
      <rect x="13" y="9.5" width="2.5" height="5" rx="0.6" fill={`url(#${id})`} />
    </svg>
  );
};
