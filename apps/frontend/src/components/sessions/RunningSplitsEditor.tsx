import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ClipboardPaste,
  Heart,
  Plus,
  RefreshCw,
  Timer,
  Trash2,
} from 'lucide-react';
import { VelocityAiIcon } from '../brand/BrandIcons';
import {
  applyFlexibleDurationMask,
  calculateRunningSplitsSummary,
  calculateSplitPaceSecondsPerKm,
  describeAutoSplitsPlan,
  formatSplitDistanceLabel,
  formatSplitDuration,
  formatSplitPace,
  generateSplitsFromSessionTotals,
  MAX_RUNNING_SPLITS_COUNT,
  MAX_SPLIT_DISTANCE_METERS,
  MAX_SPLIT_DURATION_SECONDS,
  MIN_SPLIT_DISTANCE_METERS,
  MIN_SPLIT_DURATION_SECONDS,
  normalizeRunningSplits,
  parseFlexibleDurationToSeconds,
  parseSplitsBatchText,
  RUNNING_SPLIT_STRATEGY_LABELS,
  RUNNING_SPLIT_TYPE_SHORT_LABELS,
  RUNNING_SPLIT_TYPES,
  type RunningSplit,
  type RunningSplitType,
} from '@pacelog/shared';

interface SplitDraftRow {
  uid: string;
  distanceText: string;
  timeText: string;
  splitType: RunningSplitType;
  hrText: string;
  elevText: string;
  notesText: string;
  showExtras: boolean;
}

export interface SyncedRunningTotals {
  distanceKm: number;
  distanceMeters: number;
  durationSeconds: number;
  paceSecondsPerKm: number;
  paceMin: number;
  paceSec: number;
}

export interface RunningSplitsEditorProps {
  splits: RunningSplit[];
  onChange: (splits: RunningSplit[]) => void;
  sessionDistanceKm?: number;
  sessionDurationSeconds?: number;
  onSyncTotals?: (totals: SyncedRunningTotals) => void;
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

const SPLIT_TYPE_BADGE_STYLES: Record<RunningSplitType, string> = {
  normal: 'bg-[#5CA9E6]/15 text-[#5CA9E6] border-[#5CA9E6]/35 hover:bg-[#5CA9E6]/25',
  interval: 'bg-[#C8FF47]/15 text-[#C8FF47] border-[#C8FF47]/40 hover:bg-[#C8FF47]/25',
  recovery: 'bg-[#38BDF8]/12 text-[#7DD3FC] border-[#38BDF8]/30 hover:bg-[#38BDF8]/20',
  warmup: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35 hover:bg-[#F59E0B]/25',
  cooldown: 'bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/35 hover:bg-[#A78BFA]/25',
};

const CUSTOM_DISTANCE_PRESETS = [200, 400, 500, 800, 1000, 2000] as const;

let draftCounter = 0;
function nextDraftUid(): string {
  draftCounter += 1;
  return `split-draft-${Date.now()}-${draftCounter}`;
}

function splitToDraftRow(split: RunningSplit): SplitDraftRow {
  const hasExtras =
    split.avgHeartRate !== undefined ||
    split.elevationGainM !== undefined ||
    Boolean(split.notes);

  return {
    uid: nextDraftUid(),
    distanceText: String(Math.round(split.distanceMeters)),
    timeText: formatSplitDuration(split.durationSeconds, { allowHours: true }),
    splitType: split.splitType ?? 'normal',
    hrText: split.avgHeartRate !== undefined ? String(split.avgHeartRate) : '',
    elevText: split.elevationGainM !== undefined ? String(split.elevationGainM) : '',
    notesText: split.notes ?? '',
    showExtras: hasExtras,
  };
}

function draftsToRunningSplits(rows: SplitDraftRow[]): RunningSplit[] {
  const result: RunningSplit[] = [];

  for (const row of rows) {
    const rawDist = Math.round(Number(row.distanceText.trim()));
    const rawDur = parseFlexibleDurationToSeconds(row.timeText);

    if (
      !Number.isFinite(rawDist) ||
      rawDist < MIN_SPLIT_DISTANCE_METERS ||
      rawDist > MAX_SPLIT_DISTANCE_METERS ||
      rawDur === null ||
      rawDur < MIN_SPLIT_DURATION_SECONDS ||
      rawDur > MAX_SPLIT_DURATION_SECONDS
    ) {
      continue;
    }

    const hrNum = row.hrText.trim() !== '' ? Math.round(Number(row.hrText.trim())) : undefined;
    const avgHeartRate =
      hrNum !== undefined && Number.isFinite(hrNum) && hrNum >= 60 && hrNum <= 230
        ? hrNum
        : undefined;

    const elevNum =
      row.elevText.trim() !== '' && row.elevText.trim() !== '-'
        ? Math.round(Number(row.elevText.trim()))
        : undefined;
    const elevationGainM =
      elevNum !== undefined && Number.isFinite(elevNum) && elevNum >= -500 && elevNum <= 2000
        ? elevNum
        : undefined;

    const notes = row.notesText.trim().slice(0, 80);

    result.push({
      order: result.length + 1,
      distanceMeters: rawDist,
      durationSeconds: rawDur,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(rawDist, rawDur),
      splitType: row.splitType,
      ...(avgHeartRate !== undefined ? { avgHeartRate } : {}),
      ...(elevationGainM !== undefined ? { elevationGainM } : {}),
      ...(notes ? { notes } : {}),
    });

    if (result.length >= MAX_RUNNING_SPLITS_COUNT) break;
  }

  return result;
}

export const RunningSplitsEditor: React.FC<RunningSplitsEditorProps> = ({
  splits,
  onChange,
  sessionDistanceKm,
  sessionDurationSeconds,
  onSyncTotals,
  collapsible = true,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState<boolean>(
    () => !collapsible || defaultExpanded || (Array.isArray(splits) && splits.length > 0)
  );
  const [rows, setRows] = useState<SplitDraftRow[]>(() =>
    normalizeRunningSplits(splits).map(splitToDraftRow)
  );
  const lastEmittedSignatureRef = useRef<string>(
    JSON.stringify(normalizeRunningSplits(splits))
  );

  // Painéis auxiliares de entrada rápida
  const [showBatchPanel, setShowBatchPanel] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customDistanceText, setCustomDistanceText] = useState('800');
  const [customSplitType, setCustomSplitType] = useState<RunningSplitType>('interval');

  // Sincroniza quando splits vierem de carregamento externo (ex.: EditSessionPage / Reset)
  useEffect(() => {
    const normalizedIncoming = normalizeRunningSplits(splits);
    const incomingSig = JSON.stringify(normalizedIncoming);
    if (incomingSig !== lastEmittedSignatureRef.current) {
      lastEmittedSignatureRef.current = incomingSig;
      setRows(normalizedIncoming.map(splitToDraftRow));
      if (normalizedIncoming.length > 0 && collapsible) {
        setExpanded(true);
      }
    }
  }, [splits, collapsible]);

  const commitRows = (nextRows: SplitDraftRow[]) => {
    setRows(nextRows);
    const nextSplits = draftsToRunningSplits(nextRows);
    lastEmittedSignatureRef.current = JSON.stringify(nextSplits);
    onChange(nextSplits);
  };

  const sessionDistanceMeters = useMemo(() => {
    if (!sessionDistanceKm || !Number.isFinite(sessionDistanceKm) || sessionDistanceKm <= 0) {
      return null;
    }
    return Math.round(sessionDistanceKm * 1000);
  }, [sessionDistanceKm]);

  const effectiveSessionDurationSec = useMemo(() => {
    if (
      !sessionDurationSeconds ||
      !Number.isFinite(sessionDurationSeconds) ||
      sessionDurationSeconds <= 0
    ) {
      return null;
    }
    return Math.round(sessionDurationSeconds);
  }, [sessionDurationSeconds]);

  const autoPlan = useMemo(() => {
    if (!sessionDistanceMeters || !effectiveSessionDurationSec) return null;
    return describeAutoSplitsPlan(sessionDistanceMeters);
  }, [sessionDistanceMeters, effectiveSessionDurationSec]);

  const validSplits = useMemo(() => draftsToRunningSplits(rows), [rows]);

  const summary = useMemo(
    () =>
      calculateRunningSplitsSummary(validSplits, {
        distanceMeters: sessionDistanceMeters,
        durationSeconds: effectiveSessionDurationSec,
      }),
    [validSplits, sessionDistanceMeters, effectiveSessionDurationSec]
  );

  const batchPreview = useMemo(() => parseSplitsBatchText(batchText), [batchText]);
  const batchPreviewSummary = useMemo(
    () => calculateRunningSplitsSummary(batchPreview.splits),
    [batchPreview.splits]
  );

  const estimateDefaultDurationForDistance = (distanceMeters: number): number => {
    const lastValid = validSplits[validSplits.length - 1];
    if (lastValid && lastValid.paceSecondsPerKm > 0) {
      return Math.max(
        MIN_SPLIT_DURATION_SECONDS,
        Math.round((lastValid.paceSecondsPerKm * distanceMeters) / 1000)
      );
    }
    if (sessionDistanceMeters && effectiveSessionDurationSec && sessionDistanceMeters > 0) {
      return Math.max(
        MIN_SPLIT_DURATION_SECONDS,
        Math.round((effectiveSessionDurationSec * distanceMeters) / sessionDistanceMeters)
      );
    }
    // Fallback padrão: pace 5:00/km (300 s/km) ou 4:00/km para tiros de 400m
    const defaultPace = distanceMeters <= 400 ? 240 : 300;
    return Math.max(
      MIN_SPLIT_DURATION_SECONDS,
      Math.round((defaultPace * distanceMeters) / 1000)
    );
  };

  const handleGenerateFromTotals = () => {
    if (!sessionDistanceMeters || !effectiveSessionDurationSec) return;
    const generated = generateSplitsFromSessionTotals(
      sessionDistanceMeters,
      effectiveSessionDurationSec
    );
    if (generated.length === 0) return;
    commitRows(generated.map(splitToDraftRow));
    setExpanded(true);
  };

  const handleApplyBatch = (mode: 'replace' | 'append') => {
    if (batchPreview.splits.length === 0) return;
    const incomingRows = batchPreview.splits.map(splitToDraftRow);
    const merged =
      mode === 'append'
        ? [...rows, ...incomingRows].slice(0, MAX_RUNNING_SPLITS_COUNT)
        : incomingRows.slice(0, MAX_RUNNING_SPLITS_COUNT);
    commitRows(merged);
    setBatchText('');
    setShowBatchPanel(false);
    setExpanded(true);
  };

  const handleAddManualSplit = (
    distanceMeters: number,
    splitType: RunningSplitType = 'normal'
  ) => {
    if (rows.length >= MAX_RUNNING_SPLITS_COUNT) return;
    const safeDist = Math.min(
      MAX_SPLIT_DISTANCE_METERS,
      Math.max(MIN_SPLIT_DISTANCE_METERS, Math.round(distanceMeters))
    );
    const estDuration = estimateDefaultDurationForDistance(safeDist);
    const newSplit: RunningSplit = {
      order: rows.length + 1,
      distanceMeters: safeDist,
      durationSeconds: estDuration,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(safeDist, estDuration),
      splitType,
    };
    commitRows([...rows, splitToDraftRow(newSplit)]);
    setExpanded(true);
  };

  const handleAddCustomSplit = () => {
    const parsedDist = Math.round(Number(customDistanceText.trim()));
    if (
      !Number.isFinite(parsedDist) ||
      parsedDist < MIN_SPLIT_DISTANCE_METERS ||
      parsedDist > MAX_SPLIT_DISTANCE_METERS
    ) {
      return;
    }
    handleAddManualSplit(parsedDist, customSplitType);
    setShowCustomPicker(false);
  };

  const handleCycleSplitType = (uid: string) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      const idx = RUNNING_SPLIT_TYPES.indexOf(row.splitType);
      const nextType = RUNNING_SPLIT_TYPES[(idx + 1) % RUNNING_SPLIT_TYPES.length];
      return { ...row, splitType: nextType };
    });
    commitRows(nextRows);
  };

  const handleTimeChange = (uid: string, rawVal: string) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      const masked = applyFlexibleDurationMask(rawVal, row.timeText);
      return { ...row, timeText: masked };
    });
    commitRows(nextRows);
  };

  const handleTimeBlur = (uid: string) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      const parsedSec = parseFlexibleDurationToSeconds(row.timeText);
      if (parsedSec === null) return row;
      const clamped = Math.min(
        MAX_SPLIT_DURATION_SECONDS,
        Math.max(MIN_SPLIT_DURATION_SECONDS, parsedSec)
      );
      return {
        ...row,
        timeText: formatSplitDuration(clamped, { allowHours: true }),
      };
    });
    commitRows(nextRows);
  };

  const handleDistanceChange = (uid: string, rawVal: string) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 5);
    const nextRows = rows.map((row) =>
      row.uid === uid ? { ...row, distanceText: digits } : row
    );
    commitRows(nextRows);
  };

  const handleDistanceBlur = (uid: string) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      const num = Math.round(Number(row.distanceText));
      if (!Number.isFinite(num) || num <= 0) {
        return { ...row, distanceText: '1000' };
      }
      const clamped = Math.min(
        MAX_SPLIT_DISTANCE_METERS,
        Math.max(MIN_SPLIT_DISTANCE_METERS, num)
      );
      return { ...row, distanceText: String(clamped) };
    });
    commitRows(nextRows);
  };

  const handleExtraChange = (
    uid: string,
    field: 'hrText' | 'elevText' | 'notesText',
    value: string
  ) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      if (field === 'hrText') {
        return { ...row, hrText: value.replace(/\D/g, '').slice(0, 3) };
      }
      if (field === 'elevText') {
        const cleaned = value.replace(/[^0-9-]/g, '').replace(/(?!^)-/g, '').slice(0, 5);
        return { ...row, elevText: cleaned };
      }
      return { ...row, notesText: value.slice(0, 80) };
    });
    commitRows(nextRows);
  };

  const handleToggleElevSign = (uid: string) => {
    const nextRows = rows.map((row) => {
      if (row.uid !== uid) return row;
      const curr = row.elevText.trim();
      if (!curr) return { ...row, elevText: '-' };
      if (curr === '-') return { ...row, elevText: '' };
      return {
        ...row,
        elevText: curr.startsWith('-') ? curr.slice(1) : `-${curr}`,
      };
    });
    commitRows(nextRows);
  };

  const handleToggleExtras = (uid: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.uid === uid ? { ...row, showExtras: !row.showExtras } : row
      )
    );
  };

  const handleMoveRow = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= rows.length) return;
    const copy = [...rows];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    commitRows(copy);
  };

  const handleRemoveRow = (uid: string) => {
    commitRows(rows.filter((row) => row.uid !== uid));
  };

  const handleClearAll = () => {
    commitRows([]);
  };

  const handleSyncTotalsClick = () => {
    if (!onSyncTotals || summary.totalSplits === 0) return;
    const distanceKm = Math.round((summary.totalDistanceMeters / 1000) * 100) / 100;
    const paceSecTotal = summary.avgPaceSecondsPerKm;
    onSyncTotals({
      distanceKm,
      distanceMeters: summary.totalDistanceMeters,
      durationSeconds: summary.totalDurationSeconds,
      paceSecondsPerKm: paceSecTotal,
      paceMin: Math.floor(paceSecTotal / 60),
      paceSec: paceSecTotal % 60,
    });
  };

  const strategyBadgeColor =
    summary.splitStrategy === 'negative_split'
      ? 'text-[#C8FF47] bg-[#C8FF47]/10 border-[#C8FF47]/30'
      : summary.splitStrategy === 'even_split'
        ? 'text-[#34D399] bg-[#34D399]/10 border-[#34D399]/30'
        : summary.isSeverePositiveSplit
          ? 'text-[#FF6B4A] bg-[#FF6B4A]/10 border-[#FF6B4A]/30'
          : 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30';

  const editorBody = (
    <div className="flex flex-col gap-3.5">
      {/* Barra de Atalhos Rápidos (3 Modos Integrados) */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {autoPlan && (
            <button
              type="button"
              onClick={handleGenerateFromTotals}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5CA9E6]/15 hover:bg-[#5CA9E6]/25 border border-[#5CA9E6]/35 font-mono text-[11px] font-bold text-[#5CA9E6] transition-colors cursor-pointer"
            >
              <VelocityAiIcon className="h-3.5 w-3.5 shrink-0" variant="mono" />
              <span>{autoPlan.label}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowBatchPanel((v) => !v);
              setShowCustomPicker(false);
            }}
            aria-expanded={showBatchPanel}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-[11px] font-bold transition-colors cursor-pointer ${
              showBatchPanel
                ? 'bg-[#C8FF47] text-[#070B11] border-[#C8FF47]'
                : 'bg-[#151E2C] hover:bg-[#1C2738] text-[#F1F5F9] border-white/[0.08]'
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
            <span>⚡ Colar parciais</span>
          </button>

          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="ml-auto font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] hover:text-[#FF6B4A] px-2 py-1 transition-colors cursor-pointer"
            >
              Limpar ({rows.length})
            </button>
          )}
        </div>

        {/* Modo 2: Entrada em Lote / Colar Texto */}
        {showBatchPanel && (
          <div className="rounded-xl bg-[#151E2C] border border-[#C8FF47]/30 p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C8FF47]">
                Entrada em Lote • Colar ou Digitar Tempos
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8]">
                Padrão 1 km ou prefixo 400m / 0,25km
              </span>
            </div>

            <textarea
              rows={2}
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              aria-label="Colar parciais em lote"
              placeholder="Ex: 5:12, 5:06, 4:59, 4:55, 4:48   ou   400m 1:35, 400m 1:34, 400m 1:36"
              className="w-full rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-3 py-2 font-mono text-xs text-[#F1F5F9] placeholder:text-[#64748B] outline-none resize-y"
            />

            {batchPreview.splits.length > 0 && (
              <div className="flex flex-col gap-2 rounded-lg bg-[#0E1520] border border-white/[0.06] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-[#34D399] font-bold">
                    Prévia: {batchPreview.splits.length}{' '}
                    {batchPreview.splits.length === 1 ? 'parcial' : 'parciais'}
                  </span>
                  <span className="text-[#CBD5E1]">
                    {(batchPreviewSummary.totalDistanceMeters / 1000)
                      .toFixed(2)
                      .replace('.', ',')}{' '}
                    km •{' '}
                    {formatSplitDuration(batchPreviewSummary.totalDurationSeconds, {
                      allowHours: true,
                    })}{' '}
                    • {formatSplitPace(batchPreviewSummary.avgPaceSecondsPerKm)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {batchPreview.splits.map((sp) => (
                    <span
                      key={sp.order}
                      className="px-2 py-0.5 rounded bg-[#151E2C] border border-white/[0.06] font-mono text-[10px] tabular-nums text-[#E2E8F0]"
                    >
                      #{sp.order} {formatSplitDistanceLabel(sp.distanceMeters)} •{' '}
                      {formatSplitDuration(sp.durationSeconds)} (
                      {formatSplitPace(sp.paceSecondsPerKm, false)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {batchPreview.invalidTokens.length > 0 && (
              <p className="font-mono text-[10px] text-[#F59E0B]">
                Trechos ignorados: {batchPreview.invalidTokens.slice(0, 5).join(', ')}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBatchPanel(false)}
                className="px-2.5 py-1.5 rounded-lg font-mono text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                Cancelar
              </button>
              {rows.length > 0 && batchPreview.splits.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleApplyBatch('append')}
                  className="px-3 py-1.5 rounded-lg bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.12] font-mono text-[11px] font-semibold text-[#F1F5F9] cursor-pointer"
                >
                  + Anexar ({batchPreview.splits.length})
                </button>
              )}
              <button
                type="button"
                disabled={batchPreview.splits.length === 0}
                onClick={() => handleApplyBatch('replace')}
                className="px-3 py-1.5 rounded-lg bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] disabled:opacity-40 font-mono text-[11px] font-bold cursor-pointer"
              >
                {rows.length > 0
                  ? `Substituir (${batchPreview.splits.length})`
                  : `Aplicar ${batchPreview.splits.length || ''} parciais`}
              </button>
            </div>
          </div>
        )}

        {/* Modo 3: Adição Manual / Intervalado */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={rows.length >= MAX_RUNNING_SPLITS_COUNT}
            onClick={() => handleAddManualSplit(1000, 'normal')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] font-mono text-[11px] font-semibold text-[#E2E8F0] hover:text-[#C8FF47] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>1 km</span>
          </button>

          <button
            type="button"
            disabled={rows.length >= MAX_RUNNING_SPLITS_COUNT}
            onClick={() => handleAddManualSplit(400, 'interval')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] font-mono text-[11px] font-semibold text-[#E2E8F0] hover:text-[#C8FF47] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>400 m</span>
          </button>

          <button
            type="button"
            disabled={rows.length >= MAX_RUNNING_SPLITS_COUNT}
            onClick={() => {
              setShowCustomPicker((v) => !v);
              setShowBatchPanel(false);
            }}
            aria-expanded={showCustomPicker}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-semibold disabled:opacity-40 transition-colors cursor-pointer ${
              showCustomPicker
                ? 'bg-[#5CA9E6]/20 text-[#5CA9E6] border-[#5CA9E6]/40'
                : 'bg-[#151E2C] hover:bg-[#1C2738] text-[#CBD5E1] border-white/[0.08]'
            }`}
          >
            <Plus className="h-3 w-3" />
            <span>Personalizada</span>
          </button>
        </div>

        {showCustomPicker && (
          <div className="rounded-xl bg-[#151E2C] border border-white/[0.08] p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_DISTANCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomDistanceText(String(preset))}
                  className={`px-2 py-1 rounded font-mono text-[10px] font-bold cursor-pointer ${
                    customDistanceText === String(preset)
                      ? 'bg-[#5CA9E6] text-[#070B11]'
                      : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06]'
                  }`}
                >
                  {preset >= 1000 ? `${preset / 1000} km` : `${preset} m`}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
              <label className="flex flex-col gap-1 min-w-0">
                <span className="font-mono text-[9px] uppercase text-[#94A3B8]">
                  Distância (m)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Distância personalizada em metros"
                  value={customDistanceText}
                  onChange={(e) =>
                    setCustomDistanceText(e.target.value.replace(/\D/g, '').slice(0, 5))
                  }
                  className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F1F5F9] outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 min-w-0">
                <span className="font-mono text-[9px] uppercase text-[#94A3B8]">Tipo</span>
                <select
                  aria-label="Tipo da parcial personalizada"
                  value={customSplitType}
                  onChange={(e) => setCustomSplitType(e.target.value as RunningSplitType)}
                  className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2 py-1.5 font-mono text-xs text-[#F1F5F9] outline-none"
                >
                  <option value="normal">Normal (KM)</option>
                  <option value="interval">Tiro</option>
                  <option value="recovery">Recuperação</option>
                  <option value="warmup">Aquecimento</option>
                  <option value="cooldown">Desaquecimento</option>
                </select>
              </label>

              <button
                type="button"
                onClick={handleAddCustomSplit}
                className="col-span-2 sm:col-span-1 px-3 py-2 sm:py-1.5 rounded-lg bg-[#C8FF47] text-[#070B11] font-mono text-xs font-bold cursor-pointer"
              >
                Adicionar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lista de Linhas de Parciais */}
      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => {
            const distNum = Math.round(Number(row.distanceText));
            const durSec = parseFlexibleDurationToSeconds(row.timeText);
            const isDistValid =
              Number.isFinite(distNum) &&
              distNum >= MIN_SPLIT_DISTANCE_METERS &&
              distNum <= MAX_SPLIT_DISTANCE_METERS;
            const isDurValid =
              durSec !== null &&
              durSec >= MIN_SPLIT_DURATION_SECONDS &&
              durSec <= MAX_SPLIT_DURATION_SECONDS;
            const rowPace =
              isDistValid && isDurValid
                ? calculateSplitPaceSecondsPerKm(distNum, durSec)
                : 0;
            const hasExtraData =
              row.hrText.trim() !== '' ||
              row.elevText.trim() !== '' ||
              row.notesText.trim() !== '';

            return (
              <div
                key={row.uid}
                className={`rounded-xl p-2.5 border flex flex-col gap-2 min-w-0 overflow-hidden transition-colors ${
                  !isDistValid || !isDurValid
                    ? 'bg-[#151E2C]/90 border-[#FF6B4A]/45'
                    : 'bg-[#151E2C]/80 border-white/[0.06]'
                }`}
              >
                {/* Faixa 1: Índice + Tipo + Pace ao vivo à esquerda | Ações à direita (nunca estoura no iOS) */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[11px] font-bold tabular-nums text-[#94A3B8] shrink-0">
                      #{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCycleSplitType(row.uid)}
                      title="Toque para alternar tipo (KM → AQUEC → TIRO → RECUP → DESAQ)"
                      aria-label={`Tipo da parcial ${index + 1}: ${RUNNING_SPLIT_TYPE_SHORT_LABELS[row.splitType]}`}
                      className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-colors ${SPLIT_TYPE_BADGE_STYLES[row.splitType]}`}
                    >
                      {RUNNING_SPLIT_TYPE_SHORT_LABELS[row.splitType]}
                    </button>
                    <span className="font-mono text-xs font-bold tabular-nums text-[#5CA9E6] truncate">
                      {rowPace > 0 ? formatSplitPace(rowPace) : '--:--/km'}
                    </span>
                    {isDistValid && distNum < 300 && (
                      <span className="font-mono text-[9px] text-[#64748B] shrink-0">
                        &lt;300m
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleExtras(row.uid)}
                      aria-expanded={row.showExtras}
                      title="Adicionar FC, altimetria ou nota"
                      className={`inline-flex items-center gap-1 px-1.5 py-1 rounded font-mono text-[9px] font-semibold transition-colors cursor-pointer ${
                        row.showExtras || hasExtraData
                          ? 'bg-[#5CA9E6]/15 text-[#5CA9E6]'
                          : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#0E1520]'
                      }`}
                    >
                      <Heart className="h-3 w-3 shrink-0" />
                      <span>FC/Elev</span>
                    </button>

                    {rows.length > 1 && (
                      <div className="flex items-center">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveRow(index, -1)}
                          aria-label={`Mover parcial ${index + 1} para cima`}
                          className="p-1 text-[#64748B] hover:text-[#F1F5F9] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === rows.length - 1}
                          onClick={() => handleMoveRow(index, 1)}
                          aria-label={`Mover parcial ${index + 1} para baixo`}
                          className="p-1 text-[#64748B] hover:text-[#F1F5F9] disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.uid)}
                      aria-label={`Remover parcial ${index + 1}`}
                      className="p-1 rounded text-[#94A3B8] hover:text-[#FF6B4A] hover:bg-[#FF6B4A]/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Faixa 2: Distância (m) e Tempo (mm:ss) em 2 colunas amplas compatíveis com fonte 16px do iOS */}
                <div className="grid grid-cols-2 gap-2 min-w-0">
                  <div className="relative flex items-center min-w-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label={`Distância em metros da parcial ${index + 1}`}
                      value={row.distanceText}
                      onChange={(e) => handleDistanceChange(row.uid, e.target.value)}
                      onBlur={() => handleDistanceBlur(row.uid)}
                      className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] pl-2.5 pr-6 py-1.5 font-mono text-xs tabular-nums text-[#F1F5F9] outline-none"
                    />
                    <span className="absolute right-2 pointer-events-none font-mono text-[10px] text-[#64748B]">
                      m
                    </span>
                  </div>

                  <div className="relative flex items-center min-w-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="5:00"
                      aria-label={`Tempo da parcial ${index + 1}`}
                      value={row.timeText}
                      onChange={(e) => handleTimeChange(row.uid, e.target.value)}
                      onBlur={() => handleTimeBlur(row.uid)}
                      className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums text-center text-[#F1F5F9] outline-none"
                    />
                  </div>
                </div>

                {/* Campos extras discretos: FC, Altimetria e Nota */}
                {row.showExtras && (
                  <div className="grid grid-cols-2 sm:grid-cols-[6.5rem_8rem_1fr] gap-2 pt-1.5 border-t border-white/[0.06] min-w-0">
                    <label className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-[9px] uppercase text-[#94A3B8]">
                        FC (60–230)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="bpm"
                        aria-label={`FC média da parcial ${index + 1}`}
                        value={row.hrText}
                        onChange={(e) => handleExtraChange(row.uid, 'hrText', e.target.value)}
                        className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2 py-1 font-mono text-xs tabular-nums text-[#F1F5F9] outline-none"
                      />
                    </label>

                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-[9px] uppercase text-[#94A3B8]">
                        Elev (m)
                      </span>
                      <div className="flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleElevSign(row.uid)}
                          title="Alternar subida (+) ou descida (-)"
                          aria-label={`Alternar sinal de altimetria da parcial ${index + 1}`}
                          className="px-1.5 py-1 rounded bg-[#0E1520] border border-white/[0.08] font-mono text-[10px] font-bold text-[#94A3B8] hover:text-[#F1F5F9] shrink-0 cursor-pointer"
                        >
                          ±
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="+15"
                          aria-label={`Altimetria da parcial ${index + 1}`}
                          value={row.elevText}
                          onChange={(e) =>
                            handleExtraChange(row.uid, 'elevText', e.target.value)
                          }
                          className="w-full min-w-0 flex-1 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2 py-1 font-mono text-xs tabular-nums text-[#F1F5F9] outline-none"
                        />
                      </div>
                    </div>

                    <label className="flex flex-col gap-0.5 col-span-2 sm:col-span-1 min-w-0">
                      <span className="font-mono text-[9px] uppercase text-[#94A3B8]">
                        Nota curta (até 80 chars)
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        placeholder="Ex: Subida pesada, vento contra"
                        aria-label={`Nota da parcial ${index + 1}`}
                        value={row.notesText}
                        onChange={(e) =>
                          handleExtraChange(row.uid, 'notesText', e.target.value)
                        }
                        className="w-full min-w-0 rounded-lg bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] px-2.5 py-1 font-sans text-xs text-[#F1F5F9] outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Rodapé de Sincronização Inteligente com os Totais da Sessão */}
      {summary.totalSplits > 0 && (
        <div className="rounded-xl bg-[#151E2C] border border-white/[0.08] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#F1F5F9]">
              <span className="text-[#94A3B8]">Soma:</span>
              <strong>
                {(summary.totalDistanceMeters / 1000).toFixed(2).replace('.', ',')} km
              </strong>
              <span className="text-[#64748B]">•</span>
              <strong>
                {formatSplitDuration(summary.totalDurationSeconds, { allowHours: true })}
              </strong>
              <span className="text-[#64748B]">•</span>
              <strong className="text-[#5CA9E6]">
                Pace {formatSplitPace(summary.avgPaceSecondsPerKm)}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {summary.splitStrategy && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-bold tabular-nums ${strategyBadgeColor}`}
                >
                  {RUNNING_SPLIT_STRATEGY_LABELS[summary.splitStrategy]}{' '}
                  {summary.splitDeltaSecondsPerKm != null
                    ? `${summary.splitDeltaSecondsPerKm > 0 ? '+' : ''}${summary.splitDeltaSecondsPerKm}s/km`
                    : ''}
                </span>
              )}

              {!summary.reconciliation.isReconciled && (
                <span className="font-mono text-[10px] tabular-nums text-[#F59E0B]">
                  Dif. vs sessão:
                  {summary.reconciliation.hasDistanceMismatch &&
                  summary.reconciliation.distanceDiffMeters != null
                    ? ` ${summary.reconciliation.distanceDiffMeters > 0 ? '+' : ''}${(
                        summary.reconciliation.distanceDiffMeters / 1000
                      )
                        .toFixed(2)
                        .replace('.', ',')} km`
                    : ''}
                  {summary.reconciliation.hasDurationMismatch &&
                  summary.reconciliation.durationDiffSeconds != null
                    ? ` ${summary.reconciliation.durationDiffSeconds > 0 ? '+' : '-'}${formatSplitDuration(
                        Math.abs(summary.reconciliation.durationDiffSeconds)
                      )}`
                    : ''}
                </span>
              )}
            </div>
          </div>

          {onSyncTotals && !summary.reconciliation.isReconciled && (
            <button
              type="button"
              onClick={handleSyncTotalsClick}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-mono text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Sincronizar totais</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (!collapsible) {
    return editorBody;
  }

  return (
    <div className="border border-white/[0.06] rounded-xl bg-[#0E1520] overflow-hidden col-span-2 sm:col-span-3">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#151E2C] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="h-4 w-4 shrink-0 text-[#5CA9E6]" />
          <span className="font-mono text-xs font-bold text-[#F1F5F9] uppercase tracking-wider truncate">
            Parciais da Corrida
          </span>
          {summary.totalSplits > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-[#5CA9E6]/15 border border-[#5CA9E6]/30 font-mono text-[10px] font-bold tabular-nums text-[#5CA9E6] shrink-0">
              {summary.totalSplits}{' '}
              {summary.totalSplits === 1 ? 'parcial' : 'parciais'}
            </span>
          ) : (
            <span className="font-mono text-[10px] uppercase text-[#64748B] shrink-0">
              Opcional
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="p-3 sm:p-4 pt-3 border-t border-white/[0.06]">{editorBody}</div>
      )}
    </div>
  );
};
