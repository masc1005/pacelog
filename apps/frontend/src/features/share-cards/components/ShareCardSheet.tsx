import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Grid, Layers, Map as MapIcon, Share2, Shield, User, Zap } from 'lucide-react';
import { clsx } from 'clsx';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { useOptionalToast } from '../../../contexts/ToastContext';
import {
  DEFAULT_SHARE_CARD_OPTIONS,
  SHARE_CARD_DIMENSIONS,
  type ShareCardBgMode,
  type ShareCardData,
  type ShareCardFormat,
  type ShareCardOptions,
} from '../types/shareCard.types';
import { renderShareCard } from '../utils/renderShareCard';
import { shareOrDownloadCard, waitForFontsReady } from '../utils/shareCardExport';

export interface ShareCardSheetProps {
  isOpen: boolean;
  onClose: () => void;
  payload: ShareCardData | null;
  initialFormat?: ShareCardFormat;
}

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
  backgroundSize: '18px 18px',
  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
  backgroundColor: '#0B1220',
};

export interface ShareCardSheetBodyProps {
  payload: ShareCardData;
  options: ShareCardOptions;
  onChangeOptions: React.Dispatch<React.SetStateAction<ShareCardOptions>>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

/**
 * Corpo interno exportado para reutilização e testes SSR determinísticos.
 */
export const ShareCardSheetBody: React.FC<ShareCardSheetBodyProps> = ({
  payload,
  options,
  onChangeOptions,
  canvasRef,
}) => {
  const dimensions = SHARE_CARD_DIMENSIONS[options.format];
  const isSticker = options.bgMode === 'sticker';
  const hasGpsRoute =
    payload.kind === 'workout' && Boolean(payload.gpsRoute?.encodedPolyline);
  const mapEnabled = hasGpsRoute && options.includeMap;

  const telemetryChipLabel =
    payload.kind === 'boss'
      ? 'Golpe decisivo'
      : payload.kind === 'levelup'
        ? 'Carga / XP'
        : 'Carga / XP';

  const setFormat = (format: ShareCardFormat) =>
    onChangeOptions((prev) => ({ ...prev, format }));

  const setBgMode = (bgMode: ShareCardBgMode) =>
    onChangeOptions((prev) => ({ ...prev, bgMode }));

  return (
    <div className="flex flex-col gap-4" data-testid="share-card-sheet-body">
      {/* Preview ao vivo */}
      <div className="w-full flex items-center justify-center overflow-hidden">
        <div
          className={clsx(
            'relative rounded-2xl overflow-hidden border border-white/[0.08] shadow-2xl flex items-center justify-center max-h-[46dvh] max-w-full',
            options.format === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]'
          )}
          style={isSticker ? CHECKERBOARD_STYLE : { backgroundColor: '#070B11' }}
        >
          <canvas
            ref={canvasRef}
            width={dimensions.width}
            height={dimensions.height}
            aria-label="Prévia do card compartilhável PaceLog"
            className="w-full h-full object-contain block"
          />
        </div>
      </div>

      {/* Controles compactos */}
      <div className="flex flex-col gap-2.5">
        {/* Layout do Card (Com Mapa | Sem Mapa) — somente sessões com GPS */}
        {hasGpsRoute && (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
              Layout do Card
            </span>
            <div
              role="group"
              aria-label="Layout do Card"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#151E2C] border border-white/[0.06]"
            >
              {(
                [
                  { key: true, label: 'Com Mapa' },
                  { key: false, label: 'Sem Mapa' },
                ] as const
              ).map((item) => {
                const active = options.includeMap === item.key;
                return (
                  <button
                    key={String(item.key)}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChangeOptions((prev) => ({
                        ...prev,
                        includeMap: item.key,
                      }))
                    }
                    className={clsx(
                      'inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer',
                      active
                        ? 'bg-[#1C2738] text-[#F1F5F9] ring-1 ring-[#C8FF47]/50'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    )}
                  >
                    <MapIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Switch de privacidade 200 m — somente quando Com Mapa estiver ativo */}
        {mapEnabled && (
          <button
            type="button"
            role="switch"
            aria-checked={options.hideEndpoints200m}
            onClick={() =>
              onChangeOptions((prev) => ({
                ...prev,
                hideEndpoints200m: !prev.hideEndpoints200m,
              }))
            }
            className={clsx(
              'flex items-center justify-between gap-2.5 py-2.5 px-3 rounded-xl border font-sans text-xs transition-colors cursor-pointer',
              options.hideEndpoints200m
                ? 'bg-[#34D399]/10 border-[#34D399]/35 text-[#F1F5F9]'
                : 'bg-[#0E1520] border-white/[0.06] text-[#CBD5E1]'
            )}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Shield className="h-3.5 w-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
              <span>🛡 Ocultar início e fim (200 m)</span>
            </span>
            <span
              className={clsx(
                'w-9 h-5 rounded-full transition-colors relative shrink-0',
                options.hideEndpoints200m ? 'bg-[#34D399]' : 'bg-[#1E293B]'
              )}
            >
              <span
                className={clsx(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all',
                  options.hideEndpoints200m ? 'left-4.5' : 'left-0.5'
                )}
              />
            </span>
          </button>
        )}

        {/* Linha 1: Stories 9:16 | Feed 4:5 */}
        <div
          role="group"
          aria-label="Formato do card"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#151E2C] border border-white/[0.06]"
        >
          {(
            [
              { key: 'story', label: 'Stories 9:16' },
              { key: 'feed', label: 'Feed 4:5' },
            ] as const
          ).map((item) => {
            const active = options.format === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFormat(item.key)}
                className={clsx(
                  'py-2 px-3 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer',
                  active
                    ? 'bg-[#C8FF47] text-[#070B11]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Linha 2: Fundo Escuro | Transparente */}
        <div
          role="group"
          aria-label="Fundo do card"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#151E2C] border border-white/[0.06]"
        >
          {(
            [
              { key: 'dark', label: 'Fundo Escuro' },
              { key: 'sticker', label: 'Transparente' },
            ] as const
          ).map((item) => {
            const active = options.bgMode === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setBgMode(item.key)}
                className={clsx(
                  'inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer',
                  active
                    ? 'bg-[#1C2738] text-[#F1F5F9] ring-1 ring-[#00DFFC]/50'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                )}
              >
                <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Linha 3: 3 switches discretos */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            aria-pressed={options.showAthlete}
            onClick={() =>
              onChangeOptions((prev) => ({ ...prev, showAthlete: !prev.showAthlete }))
            }
            className={clsx(
              'inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border font-mono text-[10px] font-semibold transition-colors cursor-pointer',
              options.showAthlete
                ? 'bg-[#151E2C] border-[#C8FF47]/40 text-[#F1F5F9]'
                : 'bg-[#0E1520] border-white/[0.06] text-[#64748B]'
            )}
          >
            <User className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Assinatura</span>
          </button>

          <button
            type="button"
            aria-pressed={options.showTelemetryDetails}
            onClick={() =>
              onChangeOptions((prev) => ({
                ...prev,
                showTelemetryDetails: !prev.showTelemetryDetails,
              }))
            }
            className={clsx(
              'inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border font-mono text-[10px] font-semibold transition-colors cursor-pointer',
              options.showTelemetryDetails
                ? 'bg-[#151E2C] border-[#C8FF47]/40 text-[#F1F5F9]'
                : 'bg-[#0E1520] border-white/[0.06] text-[#64748B]'
            )}
          >
            <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{telemetryChipLabel}</span>
          </button>

          <button
            type="button"
            disabled={isSticker}
            aria-pressed={options.showGrid && !isSticker}
            onClick={() =>
              onChangeOptions((prev) => ({ ...prev, showGrid: !prev.showGrid }))
            }
            className={clsx(
              'inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border font-mono text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
              options.showGrid && !isSticker
                ? 'bg-[#151E2C] border-[#C8FF47]/40 text-[#F1F5F9]'
                : 'bg-[#0E1520] border-white/[0.06] text-[#64748B]'
            )}
          >
            <Grid className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Grade +</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface ShareCardSheetFooterProps {
  isExporting: 'share' | 'download' | null;
  onDownload: () => void;
  onShare: () => void;
}

export const ShareCardSheetFooter: React.FC<ShareCardSheetFooterProps> = ({
  isExporting,
  onDownload,
  onShare,
}) => (
  <div className="flex items-center gap-2.5">
    <button
      type="button"
      onClick={onDownload}
      disabled={isExporting !== null}
      className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] font-sans text-xs font-semibold text-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50"
    >
      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{isExporting === 'download' ? 'Salvando…' : 'Salvar'}</span>
    </button>

    <button
      type="button"
      onClick={onShare}
      disabled={isExporting !== null}
      className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] font-sans text-xs font-bold text-[#070B11] shadow-[0_4px_18px_rgba(200,255,71,0.22)] transition-all active:scale-95 cursor-pointer disabled:opacity-50"
    >
      <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{isExporting === 'share' ? 'Preparando…' : 'Compartilhar Imagem'}</span>
    </button>
  </div>
);

export const ShareCardSheet: React.FC<ShareCardSheetProps> = ({
  isOpen,
  onClose,
  payload,
  initialFormat = 'story',
}) => {
  const toast = useOptionalToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasGpsRoute =
    payload?.kind === 'workout' && Boolean(payload.gpsRoute?.encodedPolyline);

  const [options, setOptions] = useState<ShareCardOptions>({
    ...DEFAULT_SHARE_CARD_OPTIONS,
    format: initialFormat,
    includeMap: hasGpsRoute,
  });
  const [isExporting, setIsExporting] = useState<'share' | 'download' | null>(null);

  // Mantém includeMap alinhado quando a sessão muda (GPS -> true por padrão; manual -> false)
  useEffect(() => {
    setOptions((prev) => ({
      ...prev,
      includeMap: hasGpsRoute,
      hideEndpoints200m: hasGpsRoute ? prev.hideEndpoints200m : false,
    }));
  }, [hasGpsRoute]);

  useEffect(() => {
    if (!isOpen || !payload) return;
    let cancelled = false;

    const effectiveOptions: ShareCardOptions = {
      ...options,
      includeMap: hasGpsRoute && options.includeMap,
    };

    const draw = () => {
      if (cancelled || !canvasRef.current) return;
      renderShareCard(canvasRef.current, payload, effectiveOptions);
    };

    // Desenho imediato + re-desenho garantido após fontes carregarem (timeout 800ms offline)
    draw();
    void waitForFontsReady(800).then(draw);

    return () => {
      cancelled = true;
    };
  }, [hasGpsRoute, isOpen, payload, options]);

  const handleClose = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  }, [onClose]);

  const handleExport = useCallback(
    async (mode: 'share' | 'download') => {
      if (!payload || !canvasRef.current || isExporting) return;
      setIsExporting(mode);
      const effectiveOptions: ShareCardOptions = {
        ...options,
        includeMap: hasGpsRoute && options.includeMap,
      };
      try {
        await waitForFontsReady(800);
        renderShareCard(canvasRef.current, payload, effectiveOptions);
        const result = await shareOrDownloadCard(
          canvasRef.current,
          payload,
          effectiveOptions,
          mode
        );
        if (result.status === 'shared') {
          toast?.success('Imagem compartilhada com sucesso!');
        } else if (result.status === 'downloaded') {
          toast?.success('Imagem salva em alta resolução!');
        }
      } catch (err: any) {
        toast?.error(err?.message || 'Não foi possível gerar a imagem.');
      } finally {
        setIsExporting(null);
      }
    },
    [hasGpsRoute, payload, options, isExporting, toast]
  );

  if (!payload) return null;

  const title = payload.kind === 'workout' ? 'Compartilhar Treino' : 'Compartilhar Conquista';
  const subtitle =
    payload.kind === 'workout'
      ? `${payload.sportBadgeLabel}`
      : payload.kind === 'levelup'
        ? `Patamar NV ${payload.newLevel}`
        : `${payload.bossName}`;

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      subtitle={subtitle}
      maxWidthClassName="sm:max-w-md"
      icon={
        <div className="w-9 h-9 rounded-xl bg-[#C8FF47]/15 flex items-center justify-center text-[#C8FF47]">
          <Share2 className="h-4 w-4" />
        </div>
      }
      footer={
        <ShareCardSheetFooter
          isExporting={isExporting}
          onDownload={() => void handleExport('download')}
          onShare={() => void handleExport('share')}
        />
      }
    >
      <ShareCardSheetBody
        payload={payload}
        options={{ ...options, includeMap: hasGpsRoute && options.includeMap }}
        onChangeOptions={setOptions}
        canvasRef={canvasRef}
      />
    </AppBottomSheet>
  );
};
