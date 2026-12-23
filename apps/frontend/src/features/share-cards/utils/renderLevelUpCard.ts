import type { LevelUpShareCardData, ShareCardOptions } from '../types/shareCard.types';
import {
  FONT_DISPLAY,
  FONT_MONO,
  FONT_SANS,
  createAiGradient,
  createVelocityGradient,
  drawCardFooter,
  drawCardHeader,
  drawRoundRect,
  drawTelemetryBackground,
  truncateSingleLine,
  wrapCanvasText,
} from './canvasPrimitives';

function drawHexagonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function renderLevelUpCard(
  ctx: CanvasRenderingContext2D,
  data: LevelUpShareCardData,
  options: ShareCardOptions
): void {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const isAscension = data.ascensionLevel > 0;
  const primaryGlow = isAscension ? '#9B7BFF' : '#C8FF47';
  const secondaryGlow = isAscension ? '#00DFFC' : '#00DFFC';

  const bounds = drawTelemetryBackground(ctx, width, height, options, primaryGlow, secondaryGlow);
  const { contentX, contentWidth, isFeed } = bounds;
  const centerX = width / 2;

  // 1. Header
  drawCardHeader(ctx, bounds, {
    label: isAscension ? `ASCENSÃO ★${data.ascensionLevel}` : 'LEVEL UP',
    textColor: isAscension ? '#E9D5FF' : '#C8FF47',
    bgColor: isAscension ? 'rgba(155, 123, 255, 0.18)' : 'rgba(200, 255, 71, 0.14)',
    borderColor: isAscension ? 'rgba(155, 123, 255, 0.45)' : 'rgba(200, 255, 71, 0.45)',
  });

  // 2. Emblema Central (Anéis concêntricos de telemetria + Hexágono central)
  const emblemCenterY = bounds.headerBottomY + (isFeed ? 245 : 395);
  const hexRadius = isFeed ? 148 : 196;

  // Aura radial central
  const emblemGlow = ctx.createRadialGradient(
    centerX,
    emblemCenterY,
    hexRadius * 0.25,
    centerX,
    emblemCenterY,
    hexRadius * 1.95
  );
  emblemGlow.addColorStop(0, isAscension ? 'rgba(155, 123, 255, 0.36)' : 'rgba(200, 255, 71, 0.28)');
  emblemGlow.addColorStop(0.55, 'rgba(0, 223, 252, 0.1)');
  emblemGlow.addColorStop(1, 'rgba(7, 11, 17, 0)');
  ctx.fillStyle = emblemGlow;
  ctx.beginPath();
  ctx.arc(centerX, emblemCenterY, hexRadius * 1.95, 0, Math.PI * 2);
  ctx.fill();

  // Anel externo pontilhado
  ctx.save();
  ctx.setLineDash([12, 14]);
  ctx.strokeStyle = isAscension ? 'rgba(233, 213, 255, 0.28)' : 'rgba(0, 223, 252, 0.26)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(centerX, emblemCenterY, hexRadius + 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Anel médio sólido
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(centerX, emblemCenterY, hexRadius + 24, 0, Math.PI * 2);
  ctx.stroke();

  // Hexágono principal
  const hexGrad = isAscension
    ? createAiGradient(ctx, centerX - hexRadius, emblemCenterY - hexRadius, centerX + hexRadius, emblemCenterY + hexRadius)
    : createVelocityGradient(ctx, centerX - hexRadius, emblemCenterY - hexRadius, centerX + hexRadius, emblemCenterY + hexRadius);

  drawHexagonPath(ctx, centerX, emblemCenterY, hexRadius);
  ctx.fillStyle = '#0E1520';
  ctx.fill();
  ctx.strokeStyle = hexGrad;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Hexágono interno sutil
  drawHexagonPath(ctx, centerX, emblemCenterY, hexRadius - 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Texto dentro do hexágono
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${isFeed ? 20 : 24}px ${FONT_MONO}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(isAscension ? 'ASCENSÃO' : 'PATAMAR', centerX, emblemCenterY - (isFeed ? 46 : 62));

  ctx.font = `italic 800 ${isFeed ? 76 : 98}px ${FONT_DISPLAY}`;
  ctx.fillStyle = hexGrad;
  ctx.fillText(
    isAscension ? `★${data.ascensionLevel}` : `NV ${data.newLevel}`,
    centerX,
    emblemCenterY + (isFeed ? 16 : 20)
  );

  // 3. Pílula de Transição
  let cursorY = emblemCenterY + hexRadius + (isFeed ? 68 : 96);
  const transitionLabel = isAscension
    ? `ASCENSÃO INFINITA • NV ${data.newLevel} (★${data.ascensionLevel})`
    : `${data.eraLabel} • NV ${data.previousLevel} → NV ${data.newLevel}`;

  ctx.font = `700 ${isFeed ? 19 : 21}px ${FONT_MONO}`;
  const pillW = Math.min(contentWidth, ctx.measureText(transitionLabel).width + 52);
  const pillH = 46;
  drawRoundRect(ctx, centerX - pillW / 2, cursorY, pillW, pillH, 23);
  ctx.fillStyle = '#151E2C';
  ctx.fill();
  ctx.strokeStyle = isAscension ? 'rgba(155, 123, 255, 0.45)' : 'rgba(200, 255, 71, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isAscension ? '#E9D5FF' : '#C8FF47';
  ctx.fillText(truncateSingleLine(ctx, transitionLabel, pillW - 30), centerX, cursorY + pillH / 2 + 1);

  // 4. Título Épico do Novo Patamar (Chakra Petch display itálico)
  cursorY += pillH + (isFeed ? 52 : 76);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 700 ${isFeed ? 56 : 70}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F1F5F9';
  const titleWrapped = wrapCanvasText(ctx, data.newTitle, contentWidth - 24, 2);
  const titleLineH = isFeed ? 64 : 78;
  titleWrapped.lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, cursorY + idx * titleLineH);
  });

  cursorY += (titleWrapped.lines.length - 1) * titleLineH + (isFeed ? 40 : 48);

  // Linha Universo • Classe
  ctx.font = `700 ${isFeed ? 19 : 22}px ${FONT_MONO}`;
  ctx.fillStyle = '#00DFFC';
  const metaLine = `${data.universeLabel} • CLASSE: ${data.athleteClass}`;
  ctx.fillText(truncateSingleLine(ctx, metaLine, contentWidth), centerX, cursorY);

  // Tagline entre aspas
  cursorY += isFeed ? 40 : 52;
  ctx.font = `italic 500 ${isFeed ? 24 : 28}px ${FONT_SANS}`;
  ctx.fillStyle = '#CBD5E1';
  const taglineWrapped = wrapCanvasText(ctx, `“${data.tagline}”`, contentWidth - 80, 2);
  taglineWrapped.lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, cursorY + idx * (isFeed ? 34 : 40));
  });

  // 5. 3 Chips de Jornada (exibidos quando showTelemetryDetails === true)
  if (options.showTelemetryDetails && data.chips.length > 0) {
    const chips = data.chips.slice(0, 3);
    const chipH = isFeed ? 104 : 130;
    const chipsY = Math.min(
      bounds.footerTopY - chipH - (isFeed ? 28 : 48),
      cursorY + taglineWrapped.lines.length * (isFeed ? 34 : 40) + (isFeed ? 36 : 72)
    );
    const gap = 18;
    const chipW = (contentWidth - gap * (chips.length - 1)) / chips.length;

    chips.forEach((chip, idx) => {
      const cx = contentX + idx * (chipW + gap);
      drawRoundRect(ctx, cx, chipsY, chipW, chipH, 22);
      ctx.fillStyle = 'rgba(21, 30, 44, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `600 17px ${FONT_MONO}`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(chip.label, cx + chipW / 2, chipsY + (isFeed ? 38 : 44));

      ctx.font = `700 ${isFeed ? 30 : 36}px ${FONT_MONO}`;
      ctx.fillStyle = idx === 0 ? (isAscension ? '#E9D5FF' : '#C8FF47') : '#F1F5F9';
      ctx.fillText(truncateSingleLine(ctx, chip.value, chipW - 24), cx + chipW / 2, chipsY + (isFeed ? 80 : 96));
    });
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 6. Footer
  drawCardFooter(ctx, bounds, data.athlete, options.showAthlete);
}
