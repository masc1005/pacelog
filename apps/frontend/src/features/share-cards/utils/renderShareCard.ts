import {
  SHARE_CARD_DIMENSIONS,
  type ShareCardData,
  type ShareCardOptions,
} from '../types/shareCard.types';
import { renderBossChronicleCard } from './renderBossChronicleCard';
import { renderLevelUpCard } from './renderLevelUpCard';
import { renderWorkoutCard } from './renderWorkoutCard';

export function renderShareCard(
  canvas: HTMLCanvasElement,
  payload: ShareCardData,
  options: ShareCardOptions
): void {
  const { width, height } = SHARE_CARD_DIMENSIONS[options.format];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  try {
    switch (payload.kind) {
      case 'workout':
        renderWorkoutCard(ctx, payload, options);
        break;
      case 'levelup':
        renderLevelUpCard(ctx, payload, options);
        break;
      case 'boss':
        renderBossChronicleCard(ctx, payload, options);
        break;
    }
  } finally {
    ctx.restore();
  }
}
