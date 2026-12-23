import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaceLogLogo, PaceLogMark } from './PaceLogBrand';
import {
  VelocityChronoIcon,
  VelocityHeartIcon,
  VelocityLoadIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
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

  it('renderiza todos os ícones funcionais com gradiente linear Velocity', () => {
    const iconsHtml = renderToStaticMarkup(
      <div>
        <VelocityRunningIcon />
        <VelocityStrengthIcon />
        <VelocityHeartIcon />
        <VelocityChronoIcon />
        <VelocityLoadIcon />
      </div>
    );
    expect(iconsHtml).toContain('#A6F61A');
    expect(iconsHtml).toContain('#00DFFC');
    expect(iconsHtml).toContain('#0088A8');
  });
});
