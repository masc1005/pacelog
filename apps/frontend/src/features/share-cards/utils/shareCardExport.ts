import type { ShareCardData, ShareCardOptions } from '../types/shareCard.types';

function slugifyToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
}

function formatFilenameDate(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getShareCardFilename(
  payload: ShareCardData,
  options: Pick<ShareCardOptions, 'format' | 'bgMode'>
): string {
  const suffix = `${options.format}${options.bgMode === 'sticker' ? '-sticker' : ''}`;

  if (payload.kind === 'workout') {
    const sport = slugifyToken(payload.sportKey || payload.sportBadgeLabel) || 'treino';
    const date = formatFilenameDate(payload.dateIso);
    return `pacelog-${sport}-${date}-${suffix}.png`;
  }

  if (payload.kind === 'levelup') {
    const levelToken =
      payload.ascensionLevel > 0 ? `ascensao-${payload.ascensionLevel}` : `nv${payload.newLevel}`;
    return `pacelog-level-up-${levelToken}-${suffix}.png`;
  }

  const bossSlug = slugifyToken(payload.bossName) || 'guardiao';
  return `pacelog-boss-${bossSlug}-nv${payload.sourceLevel}-${suffix}.png`;
}

export async function waitForFontsReady(timeoutMs = 800): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts?.ready) {
    return;
  }
  await Promise.race([
    document.fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, timeoutMs);
    }),
  ]);
}

export function exportCanvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Não foi possível gerar a imagem PNG do card.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}

export function downloadBlobAsPng(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Delay seguro para Safari iOS concluir a leitura do blob antes de revogar
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export type ShareCardActionResult =
  | { status: 'shared'; filename: string }
  | { status: 'downloaded'; filename: string }
  | { status: 'cancelled'; filename: string };

export async function shareOrDownloadCard(
  canvas: HTMLCanvasElement,
  payload: ShareCardData,
  options: ShareCardOptions,
  mode: 'share' | 'download' = 'share'
): Promise<ShareCardActionResult> {
  await waitForFontsReady(800);
  const blob = await exportCanvasToBlob(canvas);
  const filename = getShareCardFilename(payload, options);

  if (mode === 'download') {
    downloadBlobAsPng(blob, filename);
    return { status: 'downloaded', filename };
  }

  const shareTitle =
    payload.kind === 'workout'
      ? `PaceLog • ${payload.title}`
      : payload.kind === 'levelup'
        ? `PaceLog • Level Up NV ${payload.newLevel}`
        : `PaceLog • ${payload.bossName} Derrotado`;

  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    const file = new File([blob], filename, { type: 'image/png' });
    const canShareFiles =
      typeof navigator.canShare === 'function'
        ? navigator.canShare({ files: [file] })
        : false;

    if (canShareFiles) {
      try {
        await navigator.share({
          files: [file],
          title: shareTitle,
        });
        return { status: 'shared', filename };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { status: 'cancelled', filename };
        }
        // Fallback limpo para download caso o navegador rejeite o share
      }
    }
  }

  downloadBlobAsPng(blob, filename);
  return { status: 'downloaded', filename };
}
