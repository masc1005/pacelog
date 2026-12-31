import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  parseGpxXml,
  type GpsSportSlug,
  type ParsedGpxResult,
} from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { GpsRouteSvgPreview } from './GpsRouteSvgPreview';

export interface ImportGpxSheetProps {
  isOpen: boolean;
  sportSlug: GpsSportSlug;
  onClose: () => void;
  onImport: (parsed: ParsedGpxResult) => void;
}

function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const ImportGpxSheet: React.FC<ImportGpxSheetProps> = ({
  isOpen,
  sportSlug,
  onClose,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsed, setParsed] = useState<ParsedGpxResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleClose = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setParsed(null);
    setFileName(null);
    setErrorMsg(null);
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFileName(file.name);

    try {
      const xml = await file.text();
      const result = parseGpxXml(xml, sportSlug);
      setParsed(result);
    } catch (err: any) {
      setParsed(null);
      setErrorMsg(err?.message || 'Não foi possível ler este arquivo .GPX.');
    }
  };

  const handleConfirm = () => {
    if (!parsed) return;
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onImport(parsed);
    setParsed(null);
    setFileName(null);
    setErrorMsg(null);
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title="Importar .GPX"
      subtitle={sportSlug === 'cycling' ? 'Ciclismo • Trajeto do relógio ou ciclocomputador' : 'Corrida • Trajeto do relógio esportivo'}
      maxWidthClassName="sm:max-w-md"
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-3 rounded-xl bg-[#151E2C] border border-white/[0.06] font-sans text-xs font-semibold text-[#CBD5E1] hover:bg-[#1C2738] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!parsed}
            onClick={handleConfirm}
            className="flex-1 py-3 px-4 rounded-xl bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-sans text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Continuar para Esforço →
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4" data-testid="import-gpx-sheet-body">
        <input
          ref={fileInputRef}
          type="file"
          accept=".gpx,application/gpx+xml,text/xml,application/xml"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-6 px-4 rounded-2xl border border-dashed border-white/[0.14] bg-[#0E1520] hover:border-[#00DFFC]/50 transition-colors flex flex-col items-center gap-2 text-center cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-[#00DFFC]/10 text-[#00DFFC] flex items-center justify-center">
            <Upload className="h-5 w-5" />
          </div>
          <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
            {fileName ? fileName : 'Escolher arquivo .GPX'}
          </span>
          <span className="font-sans text-xs text-[#94A3B8]">
            Compatível com Garmin, Apple Watch, Strava e Polar
          </span>
        </button>

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FF6B4A]/10 border border-[#FF6B4A]/30 text-[#FF6B4A] text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {parsed && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#34D399] font-sans text-xs font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Trajeto carregado com sucesso</span>
            </div>

            <GpsRouteSvgPreview
              encodedPolyline={parsed.routeSummary.encodedPolyline}
              streamPoints={parsed.streamPoints}
              sportSlug={sportSlug}
              colorMode="pace"
              height={150}
            />

            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06]">
                <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Distância</span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#F1F5F9]">
                  {(parsed.routeSummary.totalDistanceMeters / 1000).toFixed(2).replace('.', ',')} km
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06]">
                <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Tempo</span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#F1F5F9]">
                  {formatDurationCompact(parsed.routeSummary.movingDurationSeconds)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06]">
                <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Elevação</span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#00DFFC]">
                  +{parsed.routeSummary.elevationGainMeters} m
                </span>
              </div>
            </div>

            {parsed.splits.length > 0 && (
              <p className="font-mono text-[11px] text-[#94A3B8]">
                {parsed.splits.length} parciais por km calculadas automaticamente.
              </p>
            )}
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
};
