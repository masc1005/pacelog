import type { ShareCardOptions, WorkoutShareCardData } from '../types/shareCard.types';
import {
  FONT_DISPLAY,
  FONT_MONO,
  FONT_SANS,
  createVelocityGradient,
  drawCardFooter,
  drawCardHeader,
  drawRoundRect,
  drawTelemetryBackground,
  truncateSingleLine,
} from './canvasPrimitives';

function formatKgPtBr(kg: number): string {
  return `${Math.round(kg).toLocaleString('pt-BR')} kg`;
}

export function renderWorkoutCard(
  ctx: CanvasRenderingContext2D,
  data: WorkoutShareCardData,
  options: ShareCardOptions
): void {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const bounds = drawTelemetryBackground(ctx, width, height, options, data.accentColor, '#00DFFC');
  const { contentX, contentWidth, isFeed } = bounds;

  // 1. Header
  drawCardHeader(ctx, bounds, {
    label: data.dateLabel,
    textColor: '#CBD5E1',
    bgColor: 'rgba(21, 30, 44, 0.9)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  });

  let cursorY = bounds.headerBottomY + (isFeed ? 28 : 54);

  // 2. Badge da Modalidade + Domínio
  const badgeText = `${data.sportBadgeLabel} • ${data.domainLabel}`;
  ctx.font = `700 20px ${FONT_MONO}`;
  const badgeW = Math.min(contentWidth, ctx.measureText(badgeText).width + 40);
  const badgeH = 42;
  drawRoundRect(ctx, contentX, cursorY, badgeW, badgeH, 21);
  ctx.fillStyle = `${data.accentColor}22`;
  ctx.fill();
  ctx.strokeStyle = `${data.accentColor}66`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = data.accentColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateSingleLine(ctx, badgeText, badgeW - 28), contentX + 20, cursorY + badgeH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  cursorY += badgeH + (isFeed ? 46 : 60);

  // 3. Título & Subtítulo
  ctx.font = `italic 700 ${isFeed ? 52 : 62}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillText(truncateSingleLine(ctx, data.title, contentWidth), contentX, cursorY);

  cursorY += isFeed ? 34 : 42;
  ctx.font = `500 ${isFeed ? 23 : 26}px ${FONT_SANS}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(truncateSingleLine(ctx, data.subtitle, contentWidth), contentX, cursorY);

  cursorY += isFeed ? 32 : 52;

  // 4. Hero Metric Box (barra vertical Velocity Gradient à esquerda + número gigante)
  const heroH = isFeed ? 200 : 254;
  drawRoundRect(ctx, contentX, cursorY, contentWidth, heroH, 28);
  ctx.fillStyle = 'rgba(14, 21, 32, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Barra vertical Velocity Gradient à esquerda
  drawRoundRect(ctx, contentX + 24, cursorY + 26, 10, heroH - 52, 5);
  ctx.fillStyle = createVelocityGradient(ctx, contentX + 24, cursorY + 26, contentX + 24, cursorY + heroH - 26);
  ctx.fill();

  const heroTextX = contentX + 58;
  ctx.font = `700 ${isFeed ? 19 : 21}px ${FONT_MONO}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(data.heroMetric.label, heroTextX, cursorY + (isFeed ? 56 : 68));

  const heroValueFontSize = isFeed ? 92 : 114;
  ctx.font = `700 ${heroValueFontSize}px ${FONT_MONO}`;
  ctx.fillStyle = '#F1F5F9';
  const heroValY = cursorY + (isFeed ? 156 : 192);
  ctx.fillText(data.heroMetric.value, heroTextX, heroValY);

  if (data.heroMetric.unit) {
    const valW = ctx.measureText(data.heroMetric.value).width;
    ctx.font = `700 ${isFeed ? 38 : 44}px ${FONT_MONO}`;
    ctx.fillStyle = '#C8FF47';
    ctx.fillText(` ${data.heroMetric.unit}`, heroTextX + valW + 6, heroValY - 4);
  }

  cursorY += heroH + (isFeed ? 24 : 36);

  // 5. Grid de KPIs (3 ou 4 colunas, filtrando telemetryOnly se showTelemetryDetails === false)
  const visibleKpis = data.kpis.filter(
    (kpi) => options.showTelemetryDetails || !kpi.telemetryOnly
  );
  const cols = Math.max(1, Math.min(4, visibleKpis.length));
  const gap = 18;
  const kpiW = (contentWidth - gap * (cols - 1)) / cols;
  const kpiH = isFeed ? 124 : 150;

  visibleKpis.slice(0, cols).forEach((kpi, idx) => {
    const kx = contentX + idx * (kpiW + gap);
    drawRoundRect(ctx, kx, cursorY, kpiW, kpiH, 22);
    ctx.fillStyle = 'rgba(21, 30, 44, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `600 17px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(truncateSingleLine(ctx, kpi.label, kpiW - 32), kx + 20, cursorY + (isFeed ? 42 : 48));

    ctx.font = `700 ${isFeed ? 32 : 38}px ${FONT_MONO}`;
    ctx.fillStyle = kpi.accentColor || '#F1F5F9';
    ctx.fillText(truncateSingleLine(ctx, kpi.value, kpiW - 32), kx + 20, cursorY + (isFeed ? 94 : 110));
  });

  cursorY += kpiH + (isFeed ? 24 : 38);

  // 6. Bloco Visual Específico da Modalidade (ocupa o espaço livre até o rodapé sem vazar)
  const availableH = Math.max(180, bounds.footerTopY - cursorY - (isFeed ? 22 : 34));
  drawRoundRect(ctx, contentX, cursorY, contentWidth, availableH, 28);
  ctx.fillStyle = 'rgba(14, 21, 32, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = contentX + 32;
  const innerW = contentWidth - 64;
  const block = data.visualBlock;

  if (block.type === 'strength_stimulus') {
    const titleY = cursorY + 46;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('DIVISÃO DE VOLUME • FOCO PRINCIPAL VS ⚡ ESTÍMULO', innerX, titleY);

    const totalVol = Math.max(1, block.primaryVolumeKg + block.stimulusVolumeKg);
    const primaryRatio = Math.max(0.14, Math.min(0.86, block.primaryVolumeKg / totalVol));
    const barY = titleY + (isFeed ? 34 : 52);
    const barH = isFeed ? 28 : 34;

    // Trilha da barra
    drawRoundRect(ctx, innerX, barY, innerW, barH, barH / 2);
    ctx.fillStyle = '#151E2C';
    ctx.fill();

    // Segmento Principal (#C8FF47)
    const primaryW = Math.max(40, innerW * primaryRatio - 4);
    drawRoundRect(ctx, innerX, barY, primaryW, barH, barH / 2);
    ctx.fillStyle = '#C8FF47';
    ctx.fill();

    // Segmento Estímulo (#00DFFC)
    const stimX = innerX + primaryW + 8;
    const stimW = Math.max(32, innerW - primaryW - 8);
    drawRoundRect(ctx, stimX, barY, stimW, barH, barH / 2);
    ctx.fillStyle = '#00DFFC';
    ctx.fill();

    // Legendas lado a lado
    const legY = barY + barH + (isFeed ? 44 : 58);
    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillStyle = '#C8FF47';
    ctx.fillText(`● ${block.primaryLabel}`, innerX, legY);
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText(
      `${formatKgPtBr(block.primaryVolumeKg)} • ${block.primaryValidSets} VL`,
      innerX,
      legY + 34
    );

    ctx.textAlign = 'right';
    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillStyle = '#00DFFC';
    ctx.fillText(`⚡ ${block.stimulusLabel}`, innerX + innerW, legY);
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText(
      `${formatKgPtBr(block.stimulusVolumeKg)} • ${block.stimulusValidSets} VL`,
      innerX + innerW,
      legY + 34
    );
    ctx.textAlign = 'left';

    if (block.topOneRepMax && availableH >= 240) {
      const rmY = cursorY + availableH - 58;
      drawRoundRect(ctx, innerX, rmY - 12, innerW, 50, 14);
      ctx.fillStyle = 'rgba(200, 255, 71, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 255, 71, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `700 18px ${FONT_MONO}`;
      ctx.fillStyle = '#C8FF47';
      ctx.fillText('1RM ESTIMADO', innerX + 18, rmY + 19);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#F1F5F9';
      ctx.fillText(
        truncateSingleLine(
          ctx,
          `${block.topOneRepMax.exerciseName} • ${block.topOneRepMax.valueKg} kg`,
          innerW - 210
        ),
        innerX + innerW - 18,
        rmY + 19
      );
      ctx.textAlign = 'left';
    }
  } else if (block.type === 'strength_exercises') {
    const titleY = cursorY + 46;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('DESTAQUES DE EXERCÍCIOS', innerX, titleY);

    const maxItems = isFeed ? 3 : 4;
    const rows = block.items.slice(0, maxItems);
    const hasRmBanner = Boolean(block.topOneRepMax && availableH >= 260);
    const rowsSpace = availableH - 76 - (hasRmBanner ? 74 : 20);
    const rowStep = rows.length > 0 ? Math.min(104, rowsSpace / rows.length) : 80;

    rows.forEach((item, idx) => {
      const ry = titleY + 36 + idx * rowStep;
      ctx.font = `600 22px ${FONT_SANS}`;
      ctx.fillStyle = '#F1F5F9';
      ctx.fillText(truncateSingleLine(ctx, item.name, innerW - 190), innerX, ry);

      ctx.textAlign = 'right';
      ctx.font = `700 21px ${FONT_MONO}`;
      ctx.fillStyle = idx === 0 ? '#C8FF47' : '#CBD5E1';
      ctx.fillText(item.metricLabel, innerX + innerW, ry);
      ctx.textAlign = 'left';

      const barY = ry + 14;
      drawRoundRect(ctx, innerX, barY, innerW, 12, 6);
      ctx.fillStyle = '#151E2C';
      ctx.fill();

      drawRoundRect(ctx, innerX, barY, Math.max(24, innerW * item.ratio), 12, 6);
      ctx.fillStyle =
        idx === 0
          ? createVelocityGradient(ctx, innerX, barY, innerX + innerW, barY)
          : '#38BDF8';
      ctx.fill();
    });

    if (hasRmBanner && block.topOneRepMax) {
      const rmY = cursorY + availableH - 58;
      drawRoundRect(ctx, innerX, rmY - 12, innerW, 50, 14);
      ctx.fillStyle = 'rgba(200, 255, 71, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 255, 71, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `700 18px ${FONT_MONO}`;
      ctx.fillStyle = '#C8FF47';
      ctx.fillText('MAIOR 1RM EST.', innerX + 18, rmY + 19);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#F1F5F9';
      ctx.fillText(
        truncateSingleLine(
          ctx,
          `${block.topOneRepMax.exerciseName} • ${block.topOneRepMax.valueKg} kg`,
          innerW - 220
        ),
        innerX + innerW - 18,
        rmY + 19
      );
      ctx.textAlign = 'left';
    }
  } else if (block.type === 'running_splits') {
    const titleY = cursorY + 46;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('PARCIAIS DA CORRIDA', innerX, titleY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#C8FF47';
    ctx.fillText(block.strategyLabel.toUpperCase(), innerX + innerW, titleY);
    ctx.textAlign = 'left';

    const maxVisible = isFeed ? 5 : 8;
    const visibleSplits = block.splits.slice(0, maxVisible);
    const hiddenCount = block.extraSplitsCount + Math.max(0, block.splits.length - visibleSplits.length);
    const listTop = titleY + 34;
    const listHeight = availableH - 92 - (hiddenCount > 0 ? 34 : 0);
    const rowStep = Math.min(64, listHeight / Math.max(1, visibleSplits.length));

    visibleSplits.forEach((split, idx) => {
      const sy = listTop + idx * rowStep;
      ctx.font = `700 19px ${FONT_MONO}`;
      ctx.fillStyle = split.isBest ? '#C8FF47' : '#CBD5E1';
      ctx.fillText(split.label, innerX, sy + 18);

      const barX = innerX + 132;
      const barW = innerW - 285;
      drawRoundRect(ctx, barX, sy + 4, barW, 18, 9);
      ctx.fillStyle = '#151E2C';
      ctx.fill();

      drawRoundRect(ctx, barX, sy + 4, Math.max(36, barW * split.ratio), 18, 9);
      ctx.fillStyle = split.isBest
        ? '#C8FF47'
        : createVelocityGradient(ctx, barX, sy, barX + barW, sy);
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.font = `700 19px ${FONT_MONO}`;
      ctx.fillStyle = split.isBest ? '#C8FF47' : '#F1F5F9';
      ctx.fillText(split.paceLabel, innerX + innerW, sy + 18);
      ctx.textAlign = 'left';
    });

    if (hiddenCount > 0) {
      ctx.font = `600 17px ${FONT_MONO}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(`+${hiddenCount} parciais registradas no PaceLog`, innerX, cursorY + availableH - 22);
    }
  } else {
    // Bloco highlights para demais modalidades
    const titleY = cursorY + 46;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(block.sectionLabel, innerX, titleY);

    const rows = block.items.slice(0, isFeed ? 3 : 4);
    const rowSpace = availableH - 76;
    const rowStep = Math.min(92, rowSpace / Math.max(1, rows.length));

    rows.forEach((item, idx) => {
      const ry = titleY + 34 + idx * rowStep;
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerX, ry - 18);
        ctx.lineTo(innerX + innerW, ry - 18);
        ctx.stroke();
      }
      ctx.font = `600 18px ${FONT_MONO}`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(item.label, innerX, ry + 18);

      ctx.textAlign = 'right';
      ctx.font = `700 24px ${FONT_SANS}`;
      ctx.fillStyle = item.accentColor || '#F1F5F9';
      ctx.fillText(truncateSingleLine(ctx, item.value, innerW * 0.62), innerX + innerW, ry + 20);
      ctx.textAlign = 'left';
    });
  }

  // 7. Footer
  drawCardFooter(ctx, bounds, data.athlete, options.showAthlete);
}
