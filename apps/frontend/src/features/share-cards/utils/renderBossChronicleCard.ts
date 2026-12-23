import type { BossChronicleShareCardData, ShareCardOptions } from '../types/shareCard.types';
import {
  FONT_DISPLAY,
  FONT_MONO,
  FONT_SANS,
  FONT_SERIF,
  createAiGradient,
  drawCardFooter,
  drawCardHeader,
  drawRoundRect,
  drawTelemetryBackground,
  drawVelocityAiIcon,
  truncateSingleLine,
  wrapCanvasText,
} from './canvasPrimitives';

export function renderBossChronicleCard(
  ctx: CanvasRenderingContext2D,
  data: BossChronicleShareCardData,
  options: ShareCardOptions
): void {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const bounds = drawTelemetryBackground(ctx, width, height, options, '#FF6B4A', '#9B7BFF');
  const { contentX, contentWidth, isFeed } = bounds;

  // 1. Header
  drawCardHeader(ctx, bounds, {
    label: 'BOSS GATE ✓',
    textColor: '#FF6B4A',
    bgColor: 'rgba(255, 107, 74, 0.14)',
    borderColor: 'rgba(255, 107, 74, 0.45)',
  });

  let cursorY = bounds.headerBottomY + (isFeed ? 24 : 46);

  // 2. Badge coral GUARDIÃO DERROTADO
  const badgeText = `GUARDIÃO DERROTADO • NV ${data.sourceLevel} → NV ${data.targetLevel}`;
  ctx.font = `700 19px ${FONT_MONO}`;
  const badgeW = Math.min(contentWidth, ctx.measureText(badgeText).width + 40);
  const badgeH = 42;
  drawRoundRect(ctx, contentX, cursorY, badgeW, badgeH, 21);
  ctx.fillStyle = 'rgba(255, 107, 74, 0.15)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 107, 74, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#FF6B4A';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateSingleLine(ctx, badgeText, badgeW - 24), contentX + 20, cursorY + badgeH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  cursorY += badgeH + (isFeed ? 46 : 58);

  // 3. Nome do Boss + subtítulo
  ctx.font = `italic 700 ${isFeed ? 52 : 64}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillText(truncateSingleLine(ctx, data.bossName, contentWidth), contentX, cursorY);

  cursorY += isFeed ? 32 : 38;
  ctx.font = `500 ${isFeed ? 22 : 25}px ${FONT_SANS}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(truncateSingleLine(ctx, data.bossTitle, contentWidth), contentX, cursorY);

  cursorY += isFeed ? 26 : 38;

  // 4. Caixa de Barra de HP Zerada
  const hpBoxH = isFeed ? 104 : 118;
  drawRoundRect(ctx, contentX, cursorY, contentWidth, hpBoxH, 22);
  ctx.fillStyle = 'rgba(14, 21, 32, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 107, 74, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const hpPadX = contentX + 28;
  const hpInnerW = contentWidth - 56;
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = '#FF6B4A';
  ctx.fillText('HP DO GUARDIÃO • 0 / 100%', hpPadX, cursorY + 42);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#34D399';
  ctx.fillText('DERROTADO ✓', hpPadX + hpInnerW, cursorY + 42);
  ctx.textAlign = 'left';

  // Trilha esvaziada de HP
  const trackY = cursorY + (isFeed ? 64 : 74);
  drawRoundRect(ctx, hpPadX, trackY, hpInnerW, 16, 8);
  ctx.fillStyle = '#151E2C';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  cursorY += hpBoxH + (isFeed ? 18 : 24);

  // 5. Micro-tags da batalha (Modalidades + Dificuldade + Data)
  const tags = [
    ...data.sportTags.slice(0, 2),
    data.difficultyLabel,
    data.defeatedDateLabel.toUpperCase(),
  ];
  let tagX = contentX;
  const tagH = 36;
  ctx.font = `700 16px ${FONT_MONO}`;
  for (const tag of tags) {
    const tw = ctx.measureText(tag).width + 28;
    if (tagX + tw > contentX + contentWidth) break;
    drawRoundRect(ctx, tagX, cursorY, tw, tagH, 18);
    ctx.fillStyle = 'rgba(21, 30, 44, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, tagX + 14, cursorY + tagH / 2 + 1);
    tagX += tw + 12;
  }
  ctx.textBaseline = 'alphabetic';

  cursorY += tagH + (isFeed ? 22 : 34);

  // 6. Bloco Editorial da Crônica da Vitória IA (ocupa espaço restante até o rodapé)
  const chronicleH = Math.max(240, bounds.footerTopY - cursorY - (isFeed ? 22 : 34));
  drawRoundRect(ctx, contentX, cursorY, contentWidth, chronicleH, 28);
  ctx.fillStyle = 'rgba(14, 21, 32, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(155, 123, 255, 0.35)';
  ctx.lineWidth = 1.75;
  ctx.stroke();

  // Barra vertical esquerda no gradiente IA (#E9D5FF -> #9B7BFF -> #6366F1)
  drawRoundRect(ctx, contentX + 24, cursorY + 26, 8, chronicleH - 52, 4);
  ctx.fillStyle = createAiGradient(ctx, contentX + 24, cursorY + 26, contentX + 24, cursorY + chronicleH - 26);
  ctx.fill();

  const textX = contentX + 56;
  const textMaxW = contentWidth - 88;

  // Cabeçalho do bloco IA com VelocityAiIcon (Reator Arc)
  const headerCy = cursorY + 46;
  drawVelocityAiIcon(ctx, textX + 14, headerCy, 15);
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = '#C4B5FD';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    data.isAiChronicle ? 'CRÔNICA DA VITÓRIA • NARRAÇÃO IA' : 'CRÔNICA DO CONFRONTO',
    textX + 42,
    headerCy + 1
  );
  ctx.textBaseline = 'alphabetic';

  // Reserva espaço inferior para o golpe decisivo (se showTelemetryDetails === true)
  const showStrikeLine = Boolean(options.showTelemetryDetails && data.decisiveStrikeLabel);
  const strikeAreaH = showStrikeLine ? 62 : 22;
  const bodyTopY = cursorY + 94;
  const bodyAvailableH = Math.max(100, chronicleH - 94 - strikeAreaH - 16);

  // Auto-ajuste progressivo da fonte da Crônica (34px -> 28px -> 24px -> 21px)
  const fontCandidates = isFeed ? [28, 24, 21, 19] : [34, 28, 24, 21];
  const quotedText = `“${data.chronicleText.replace(/^[“"]|[”"]$/g, '')}”`;

  let chosenFontSize = fontCandidates[fontCandidates.length - 1];
  let chosenLineH = Math.round(chosenFontSize * 1.44);
  let chosenLines: string[] = [];

  for (const size of fontCandidates) {
    const lineH = Math.round(size * 1.44);
    const maxLines = Math.max(2, Math.floor(bodyAvailableH / lineH));
    ctx.font = `italic 400 ${size}px ${FONT_SERIF}`;
    const attempt = wrapCanvasText(ctx, quotedText, textMaxW);
    if (attempt.lines.length <= maxLines) {
      chosenFontSize = size;
      chosenLineH = lineH;
      chosenLines = attempt.lines;
      break;
    }
    if (size === fontCandidates[fontCandidates.length - 1]) {
      chosenFontSize = size;
      chosenLineH = lineH;
      const clamped = wrapCanvasText(ctx, quotedText, textMaxW, maxLines);
      if (clamped.truncated && clamped.lines.length > 0) {
        const lastIdx = clamped.lines.length - 1;
        clamped.lines[lastIdx] = `${clamped.lines[lastIdx].replace(/[”"]+$/, '')}”`;
      }
      chosenLines = clamped.lines;
    }
  }

  ctx.font = `italic 400 ${chosenFontSize}px ${FONT_SERIF}`;
  ctx.fillStyle = '#E2E8F0';
  chosenLines.forEach((line, idx) => {
    ctx.fillText(line, textX, bodyTopY + idx * chosenLineH);
  });

  // Linha inferior em #C8FF47 com golpe decisivo / prova superada
  if (showStrikeLine && data.decisiveStrikeLabel) {
    const strikeY = cursorY + chronicleH - 34;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(textX, strikeY - 26);
    ctx.lineTo(textX + textMaxW, strikeY - 26);
    ctx.stroke();

    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillStyle = '#C8FF47';
    ctx.fillText(truncateSingleLine(ctx, data.decisiveStrikeLabel, textMaxW), textX, strikeY);
  }

  // 7. Footer
  drawCardFooter(ctx, bounds, data.athlete, options.showAthlete);
}
