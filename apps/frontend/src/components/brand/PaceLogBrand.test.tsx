import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SPORT_KEYS } from '@pacelog/shared';
import { PaceLogLogo, PaceLogMark } from './PaceLogBrand';
import {
  VELOCITY_SPORT_ICONS,
  VelocityAiIcon,
  VelocityCalendarIcon,
  VelocityChronoIcon,
  VelocityDeviceIcon,
  VelocityFlameIcon,
  VelocityGearIcon,
  VelocityGpsIcon,
  VelocityHeartIcon,
  VelocityHistoryIcon,
  VelocityHomeIcon,
  VelocityLoadIcon,
  VelocityProfileIcon,
  VelocityProgressIcon,
  VelocityRashguardIcon,
  VelocityRunningIcon,
  VelocityScaleIcon,
  VelocitySessionsIcon,
  VelocityShieldIcon,
  VelocityStrengthIcon,
  VelocityTargetIcon,
  VelocityTrophyIcon,
  getVelocitySportIcon,
} from './BrandIcons';

describe('PaceLog Brand System V1.0 — vetores e iconografia Velocity Gradient', () => {
  it('renderiza PaceLogMark e PaceLogLogo com Velocity Gradient e subtítulo Precision Telemetry', () => {
    const markHtml = renderToStaticMarkup(<PaceLogMark title="PaceLog" />);
    expect(markHtml).toContain('<svg');
    expect(markHtml).toContain('#A6F61A');
    expect(markHtml).toContain('#00DFFC');
    expect(markHtml).toContain('#2563EB');

    const logoHtml = renderToStaticMarkup(<PaceLogLogo size="md" />);
    expect(logoHtml).toContain('PACEL');
    expect(logoHtml).toContain('text-velocity-gradient');
    expect(logoHtml).toContain('PRECISION TELEMETRY');
  });

  it('cobre todas as 9 modalidades esportivas oficiais com ícones Velocity dedicados', () => {
    for (const sportKey of SPORT_KEYS) {
      const Icon = VELOCITY_SPORT_ICONS[sportKey];
      expect(Icon).toBeDefined();
      const html = renderToStaticMarkup(<Icon />);
      expect(html).toContain('<svg');
      expect(html).toContain('#A6F61A');
      expect(html).toContain('#00DFFC');
      expect(html).toContain('#0088A8');
    }

    const FallbackIcon = getVelocitySportIcon('esporte_custom_desconhecido');
    expect(FallbackIcon).toBe(VelocityRunningIcon);
  });

  it('renderiza todos os ícones funcionais, de navegação e equipamentos com variante velocity e mono', () => {
    const velocityHtml = renderToStaticMarkup(
      <div>
        <VelocityHomeIcon />
        <VelocitySessionsIcon />
        <VelocityProgressIcon />
        <VelocityProfileIcon />
        <VelocityRunningIcon />
        <VelocityStrengthIcon />
        <VelocityHeartIcon />
        <VelocityChronoIcon />
        <VelocityLoadIcon />
        <VelocityGpsIcon />
        <VelocityTargetIcon />
        <VelocityFlameIcon />
        <VelocityCalendarIcon />
        <VelocityTrophyIcon />
        <VelocityHistoryIcon />
        <VelocityGearIcon />
        <VelocityRashguardIcon />
        <VelocityScaleIcon />
        <VelocityShieldIcon />
        <VelocityDeviceIcon />
      </div>
    );
    expect(velocityHtml).toContain('#A6F61A');
    expect(velocityHtml).toContain('#00DFFC');
    expect(velocityHtml).toContain('#0088A8');

    const monoHtml = renderToStaticMarkup(
      <div>
        <VelocityHomeIcon variant="mono" />
        <VelocityStrengthIcon variant="mono" />
        <VelocityTargetIcon variant="mono" />
        <VelocityTrophyIcon variant="mono" />
      </div>
    );
    expect(monoHtml).toContain('currentColor');
    expect(monoHtml).not.toContain('linearGradient');
  });

  it('renderiza VelocityAiIcon com gradiente violeta exclusivo de IA e variante mono', () => {
    const aiHtml = renderToStaticMarkup(<VelocityAiIcon />);
    expect(aiHtml).toContain('<svg');
    expect(aiHtml).toContain('#E9D5FF');
    expect(aiHtml).toContain('#9B7BFF');
    expect(aiHtml).toContain('#6366F1');

    const aiMonoHtml = renderToStaticMarkup(<VelocityAiIcon variant="mono" />);
    expect(aiMonoHtml).toContain('currentColor');
    expect(aiMonoHtml).not.toContain('linearGradient');
  });
});
