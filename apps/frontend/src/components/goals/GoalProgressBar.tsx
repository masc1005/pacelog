import React from 'react';

interface GoalProgressBarProps {
  progressPercent: number;
  color?: string;
  className?: string;
}

export const GoalProgressBar: React.FC<GoalProgressBarProps> = ({
  progressPercent,
  color = '#C8FF47',
  className = '',
}) => {
  const clamped = Math.min(100, Math.max(0, Math.round(progressPercent)));
  const useVelocityGradient = color.toLowerCase() === '#c8ff47';

  return (
    <div className={`w-full flex flex-col gap-1.5 ${className}`}>
      <div className="w-full h-1.5 bg-[#151E2C] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${
            useVelocityGradient ? 'bg-velocity-gradient' : ''
          }`}
          style={{
            width: `${clamped}%`,
            ...(useVelocityGradient ? {} : { backgroundColor: color }),
          }}
        />
      </div>
    </div>
  );
};
