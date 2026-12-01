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

  return (
    <div className={`w-full flex flex-col gap-1.5 ${className}`}>
      <div className="w-full h-1.5 bg-[#151E2C] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${clamped}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
};
