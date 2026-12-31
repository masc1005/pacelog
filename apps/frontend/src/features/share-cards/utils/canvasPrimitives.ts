import type {
  ShareCardAthleteSignature,
  ShareCardOptions,
} from '../types/shareCard.types';

export interface CardLayoutBounds {
  width: number;
  height: number;
  padX: number;
  padTop: number;
  padBottom: number;
  contentX: number;
  contentWidth: number;
  headerBottomY: number;
  footerTopY: number;
  isFeed: boolean;
  isSticker: boolean;
}

export const FONT_SANS = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
export const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
export const FONT_DISPLAY = "'Chakra Petch', 'Inter', -apple-system, sans-serif";
export const FONT_SERIF = "'Newsreader', Georgia, 'Times New Roman', serif";

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function createVelocityGradient(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): CanvasGradient {
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, '#A6F61A');
  grad.addColorStop(0.55, '#00DFFC');
  grad.addColorStop(1, '#0088A8');
  return grad;
}

export function createAiGradient(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): CanvasGradient {
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, '#E9D5FF');
  grad.addColorStop(0.52, '#9B7BFF');
  grad.addColorStop(1, '#6366F1');
  return grad;
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): { lines: string[]; truncated: boolean } {
  const normalized = (text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return { lines: [], truncated: false };

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Palavra única maior que maxWidth: quebra com reticências
      let sliced = word;
      while (sliced.length > 1 && ctx.measureText(`${sliced}…`).width > maxWidth) {
        sliced = sliced.slice(0, -1);
      }
      lines.push(`${sliced}…`);
      current = '';
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (maxLines && lines.length > maxLines) {
    const clamped = lines.slice(0, maxLines);
    let last = clamped[maxLines - 1].replace(/[.,;:!?]+$/, '');
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    clamped[maxLines - 1] = `${last}…`;
    return { lines: clamped, truncated: true };
  }

  return { lines, truncated: false };
}

export function truncateSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

/**
 * Desenha o PaceLogMark V1.0 em Canvas 2D (barras de telemetria + seta de progressão em "P").
 */
export function drawPaceLogMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 64;
  ctx.scale(scale, scale);

  const grad = ctx.createLinearGradient(6, 6, 58, 58);
  grad.addColorStop(0, '#A6F61A');
  grad.addColorStop(0.52, '#00DFFC');
  grad.addColorStop(1, '#2563EB');

  // 7 barras horizontais de velocidade à esquerda
  const bars = [
    { bx: 8, by: 12, bw: 24, bh: 4.4 },
    { bx: 11, by: 19, bw: 22, bh: 4.2 },
    { bx: 14, by: 26, bw: 18, bh: 4.0 },
    { bx: 12, by: 33, bw: 16, bh: 3.8 },
    { bx: 10, by: 40, bw: 14, bh: 3.6 },
    { bx: 8, by: 47, bw: 12, bh: 3.4 },
    { bx: 7, by: 53.5, bw: 10, bh: 3.2 },
  ];
  ctx.fillStyle = grad;
  for (const bar of bars) {
    drawRoundRect(ctx, bar.bx, bar.by, bar.bw, bar.bh, 2);
    ctx.fill();
  }

  // Arco superior "P" aerodinâmico + seta ascendente de progressão
  ctx.beginPath();
  ctx.moveTo(22, 12);
  ctx.lineTo(40, 12);
  ctx.bezierCurveTo(54, 12, 57, 22, 54, 32);
  ctx.bezierCurveTo(51, 41, 43, 44, 34, 44);
  ctx.lineTo(27, 44);
  ctx.lineTo(22, 56);
  ctx.lineTo(15.5, 56);
  ctx.lineTo(23.5, 37);
  ctx.lineTo(35, 37);
  ctx.bezierCurveTo(42, 37, 46, 33.5, 47, 28);
  ctx.bezierCurveTo(48, 22.5, 44, 19, 37, 19);
  ctx.lineTo(22, 19);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Seta interna ascendente (assinatura de progressão)
  ctx.beginPath();
  ctx.moveTo(29, 32);
  ctx.lineTo(41, 24);
  ctx.lineTo(35.5, 23.2);
  ctx.moveTo(41, 24);
  ctx.lineTo(39.4, 29.8);
  ctx.strokeStyle = '#070B11';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

/**
 * Desenha o VelocityAiIcon (Reator Arc de Telemetria) em Canvas 2D.
 */
export function drawVelocityAiIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  const grad = createAiGradient(ctx, cx - radius, cy - radius, cx + radius, cy + radius);

  // 3 arcos orbitais segmentados
  const arcs: Array<[number, number]> = [
    [-Math.PI / 2, -0.25],
    [0.45, 2.05],
    [2.75, 4.15],
  ];
  ctx.strokeStyle = grad;
  ctx.lineWidth = Math.max(2, radius * 0.19);
  ctx.lineCap = 'round';
  for (const [start, end] of arcs) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, start, end);
    ctx.stroke();
  }

  // Anel tracejado interno de calibração
  ctx.save();
  ctx.setLineDash([radius * 0.36, radius * 0.25]);
  ctx.lineWidth = Math.max(1.5, radius * 0.14);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Núcleo vivo do reator
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawTelemetryBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: ShareCardOptions,
  accentHex: string,
  secondaryGlowHex = '#00DFFC'
): CardLayoutBounds {
  const isFeed = options.format === 'feed';
  const isSticker = options.bgMode === 'sticker';

  ctx.clearRect(0, 0, width, height);

  if (!isSticker) {
    // Fundo Obsidian base
    ctx.fillStyle = '#070B11';
    ctx.fillRect(0, 0, width, height);

    // Glow radial superior direito
    const topGlow = ctx.createRadialGradient(
      width * 0.86,
      height * 0.1,
      20,
      width * 0.86,
      height * 0.1,
      width * 0.78
    );
    topGlow.addColorStop(0, `${accentHex}24`);
    topGlow.addColorStop(0.55, `${accentHex}08`);
    topGlow.addColorStop(1, 'rgba(7, 11, 17, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    // Glow radial inferior esquerdo
    const bottomGlow = ctx.createRadialGradient(
      width * 0.14,
      height * 0.88,
      20,
      width * 0.14,
      height * 0.88,
      width * 0.7
    );
    bottomGlow.addColorStop(0, `${secondaryGlowHex}1C`);
    bottomGlow.addColorStop(0.6, `${secondaryGlowHex}05`);
    bottomGlow.addColorStop(1, 'rgba(7, 11, 17, 0)');
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(0, 0, width, height);

    // Grade de Telemetria V1.0 (90px + retículas +)
    if (options.showGrid) {
      const step = 90;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      ctx.lineWidth = 1;
      for (let gx = step; gx < width; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = step; gy < height; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Retículas '+' sutis a cada 2 passos (180px)
      ctx.strokeStyle = 'rgba(166, 246, 26, 0.12)';
      ctx.lineWidth = 1.5;
      const tick = 6;
      for (let gx = step * 2; gx < width; gx += step * 2) {
        for (let gy = step * 2; gy < height; gy += step * 2) {
          ctx.beginPath();
          ctx.moveTo(gx - tick, gy);
          ctx.lineTo(gx + tick, gy);
          ctx.moveTo(gx, gy - tick);
          ctx.lineTo(gx, gy + tick);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Faixa superior ultrafina em Velocity Gradient
    ctx.fillStyle = createVelocityGradient(ctx, 0, 0, width, 0);
    ctx.fillRect(0, 0, width, 6);
  } else {
    // Modo Sticker PNG: fundo 100% transparente fora do container translúcido
    const marginX = 48;
    const marginY = isFeed ? 48 : 88;
    const boxW = width - marginX * 2;
    const boxH = height - marginY * 2;

    ctx.save();
    drawRoundRect(ctx, marginX, marginY, boxW, boxH, 44);
    ctx.fillStyle = 'rgba(7, 11, 17, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  const padX = isSticker ? 96 : 72;
  const padTop = isSticker ? (isFeed ? 94 : 140) : isFeed ? 68 : 98;
  const padBottom = isSticker ? (isFeed ? 90 : 136) : isFeed ? 64 : 92;

  const headerHeight = 92;
  const footerHeight = options.showAthlete ? 124 : 76;

  return {
    width,
    height,
    padX,
    padTop,
    padBottom,
    contentX: padX,
    contentWidth: width - padX * 2,
    headerBottomY: padTop + headerHeight,
    footerTopY: height - padBottom - footerHeight,
    isFeed,
    isSticker,
  };
}

export interface HeaderPillSpec {
  label: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
}

export function drawCardHeader(
  ctx: CanvasRenderingContext2D,
  bounds: CardLayoutBounds,
  pill: HeaderPillSpec
): void {
  const { contentX, contentWidth, padTop } = bounds;

  // Badge escuro envolvendo a marca PaceLog
  const markBoxSize = 66;
  drawRoundRect(ctx, contentX, padTop, markBoxSize, markBoxSize, 18);
  ctx.fillStyle = '#0E1629';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawPaceLogMark(ctx, contentX + 10, padTop + 10, 46);

  // Wordmark PACELOG + subtítulo PRECISION TELEMETRY
  const textX = contentX + markBoxSize + 18;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `italic 800 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillText('PACE', textX, padTop + 34);
  const paceW = ctx.measureText('PACE').width;

  ctx.fillStyle = createVelocityGradient(ctx, textX + paceW, padTop + 10, textX + paceW + 86, padTop + 36);
  ctx.fillText('LOG', textX + paceW, padTop + 34);

  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('PRECISION TELEMETRY', textX + 1, padTop + 56);

  // Pílula à direita
  ctx.font = `700 20px ${FONT_MONO}`;
  const pillText = pill.label.toUpperCase();
  const pillTextW = ctx.measureText(pillText).width;
  const pillW = Math.min(contentWidth * 0.48, pillTextW + 44);
  const pillH = 48;
  const pillX = contentX + contentWidth - pillW;
  const pillY = padTop + (markBoxSize - pillH) / 2;

  drawRoundRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = pill.bgColor;
  ctx.fill();
  ctx.strokeStyle = pill.borderColor;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  ctx.fillStyle = pill.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateSingleLine(ctx, pillText, pillW - 28), pillX + pillW / 2, pillY + pillH / 2 + 1);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function drawCardFooter(
  ctx: CanvasRenderingContext2D,
  bounds: CardLayoutBounds,
  athlete: ShareCardAthleteSignature | null | undefined,
  showAthlete: boolean,
  elevationGainMeters?: number | null
): void {
  const { contentX, contentWidth, footerTopY } = bounds;

  // Hairline divisória
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(contentX, footerTopY);
  ctx.lineTo(contentX + contentWidth, footerTopY);
  ctx.stroke();

  const rowY = footerTopY + (showAthlete && athlete ? 56 : 40);

  if (showAthlete && athlete) {
    const avatarR = 30;
    const avatarCx = contentX + avatarR;
    const avatarCy = rowY;

    // Avatar circular com aro de destaque
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
    ctx.fillStyle = '#151E2C';
    ctx.fill();
    ctx.strokeStyle = athlete.rankAccentColor || '#C8FF47';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = `700 22px ${FONT_MONO}`;
    ctx.fillStyle = '#F1F5F9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(athlete.initials || 'AT', avatarCx, avatarCy + 1);

    const infoX = avatarCx + avatarR + 18;
    const maxNameW = contentWidth - 320;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 26px ${FONT_SANS}`;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText(truncateSingleLine(ctx, athlete.name, maxNameW), infoX, rowY - 4);

    if (athlete.rankLevel) {
      const rankText = athlete.rankTitle
        ? `NV ${athlete.rankLevel} • ${athlete.rankTitle.toUpperCase()}`
        : `NV ${athlete.rankLevel}`;
      ctx.font = `700 17px ${FONT_MONO}`;
      ctx.fillStyle = athlete.rankAccentColor || '#C8FF47';
      ctx.fillText(truncateSingleLine(ctx, rankText, maxNameW), infoX, rowY + 24);
    }
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText('PACELOG.APP', contentX, rowY);
  }

  // Direita: elevação opcional (se > 0) + PACELOG.APP
  const hasElevation = typeof elevationGainMeters === 'number' && elevationGainMeters > 0;
  const rightSignature = hasElevation
    ? `↗ +${Math.round(elevationGainMeters)} m  •  PACELOG.APP`
    : 'PACELOG.APP';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(rightSignature, contentX + contentWidth, rowY);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}
