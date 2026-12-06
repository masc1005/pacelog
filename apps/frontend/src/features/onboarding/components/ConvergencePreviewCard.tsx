import React from 'react';
import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  previewOnboardingConvergence,
  type AthleticDomainId,
  type SportKey,
} from '@pacelog/shared';

interface ConvergencePreviewCardProps {
  selectedSports: SportKey[];
  manualFocusDomains?: AthleticDomainId[];
}

export const ConvergencePreviewCard: React.FC<ConvergencePreviewCardProps> = ({
  selectedSports,
  manualFocusDomains,
}) => {
  const preview = previewOnboardingConvergence(selectedSports, manualFocusDomains);

  return (
    <div
      className="rounded-2xl border bg-[#0E1520] p-3.5 flex flex-col gap-2"
      style={{ borderColor: `${preview.route.accentColor}55` }}
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
            Rota de convergência
          </p>
          <p
            className="font-sans text-sm font-bold mt-0.5"
            style={{ color: preview.route.accentColor }}
          >
            {preview.route.name}
          </p>
        </div>
        <span className="font-mono text-[10px] text-[#CBD5E1] shrink-0">
          Nv. 1 / {preview.route.maxLevel}
        </span>
      </div>
      <p className="font-sans text-xs text-[#94A3B8]">{preview.initialStep.fullTitle}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {ATHLETIC_DOMAINS.map((domain) => {
          const active = preview.activeDomains.includes(domain);
          const guiding = preview.guidingDomains.includes(domain);
          const meta = ATHLETIC_DOMAIN_META[domain];
          return (
            <span
              key={domain}
              className={`rounded-lg px-2 py-1.5 font-mono text-[10px] ${
                active ? 'text-[#F1F5F9] bg-[#151E2C]' : 'text-[#64748B] bg-[#0A1018]'
              }`}
              style={active ? { borderLeft: `2px solid ${meta.accentColor}` } : undefined}
            >
              {meta.shortName}
              {guiding ? ' · guia' : ''}
              {!active ? ' · inativo' : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
};
