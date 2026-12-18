import React, { useEffect, useMemo, useState } from 'react';
import { Timer } from 'lucide-react';
import {
  calculateRunningSplitsSummary,
  formatSplitDuration,
  normalizeRunningSplits,
  RunningSplitsArraySchema,
  type RunningSplit,
} from '@pacelog/shared';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { Button } from '../ui/Button';
import {
  RunningSplitsEditor,
  type SyncedRunningTotals,
} from './RunningSplitsEditor';

export interface SaveRunningSplitsPayload {
  splits: RunningSplit[];
  syncedTotals?: SyncedRunningTotals | null;
}

export interface EditRunningSplitsSheetProps {
  isOpen: boolean;
  initialSplits?: RunningSplit[];
  sessionDistanceKm: number;
  sessionDurationSeconds: number;
  isSaving?: boolean;
  onClose: () => void;
  onSave: (payload: SaveRunningSplitsPayload) => Promise<void>;
}

/**
 * Blindagem iOS Safari contra Shake-to-Undo fantasma ao fechar o BottomSheet.
 */
function blurActiveElement(): void {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export const EditRunningSplitsSheet: React.FC<EditRunningSplitsSheetProps> = ({
  isOpen,
  initialSplits,
  sessionDistanceKm,
  sessionDurationSeconds,
  isSaving = false,
  onClose,
  onSave,
}) => {
  const [draftSplits, setDraftSplits] = useState<RunningSplit[]>([]);
  const [initialSignature, setInitialSignature] = useState<string>('[]');
  const [pendingSyncedTotals, setPendingSyncedTotals] =
    useState<SyncedRunningTotals | null>(null);

  useEffect(() => {
    if (!isOpen) {
      blurActiveElement();
      return;
    }
    const normalized = normalizeRunningSplits(initialSplits ?? []);
    setDraftSplits(normalized);
    setInitialSignature(JSON.stringify(normalized));
    setPendingSyncedTotals(null);
  }, [isOpen, initialSplits]);

  const effectiveDistanceKm = pendingSyncedTotals?.distanceKm ?? sessionDistanceKm;
  const effectiveDurationSec =
    pendingSyncedTotals?.durationSeconds ?? sessionDurationSeconds;

  const summary = useMemo(
    () =>
      calculateRunningSplitsSummary(draftSplits, {
        distanceMeters: Math.round(effectiveDistanceKm * 1000),
        durationSeconds: effectiveDurationSec,
      }),
    [draftSplits, effectiveDistanceKm, effectiveDurationSec]
  );

  const hasChanges = useMemo(
    () =>
      JSON.stringify(draftSplits) !== initialSignature ||
      pendingSyncedTotals !== null,
    [draftSplits, initialSignature, pendingSyncedTotals]
  );

  const validationError = useMemo(() => {
    if (draftSplits.length === 0) return null;
    const parsed = RunningSplitsArraySchema.safeParse(draftSplits);
    if (!parsed.success) {
      return parsed.error.issues[0]?.message ?? 'Verifique os valores das parciais.';
    }
    return null;
  }, [draftSplits]);

  const handleClose = () => {
    blurActiveElement();
    onClose();
  };

  const handleSubmit = async () => {
    if (!hasChanges || Boolean(validationError) || isSaving) return;
    blurActiveElement();
    await onSave({
      splits: draftSplits,
      syncedTotals: pendingSyncedTotals,
    });
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title="Parciais da Corrida"
      subtitle={
        summary.totalSplits > 0
          ? `${summary.totalSplits} parciais • ${(summary.totalDistanceMeters / 1000)
              .toFixed(2)
              .replace('.', ',')} km em ${formatSplitDuration(
              summary.totalDurationSeconds,
              { allowHours: true }
            )}`
          : 'Registre km a km, cole tempos ou adicione tiros'
      }
      icon={<Timer className="h-4 w-4 text-[#5CA9E6]" />}
      maxWidthClassName="sm:max-w-xl"
      footer={
        <div className="flex flex-col gap-2">
          {validationError && (
            <p className="font-mono text-[11px] text-[#FF6B4A]" role="alert">
              {validationError}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-[11px] text-[#94A3B8] truncate">
              {pendingSyncedTotals ? (
                <span className="text-[#C8FF47]">
                  Totais da sessão serão atualizados
                </span>
              ) : (
                <span>Digite 512 para formatar 5:12</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleClose}
                disabled={isSaving}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="tactile"
                size="sm"
                isLoading={isSaving}
                disabled={!hasChanges || Boolean(validationError) || isSaving}
                onClick={() => void handleSubmit()}
                className="bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] disabled:opacity-40"
              >
                Salvar parciais
              </Button>
            </div>
          </div>
        </div>
      }
    >
      <RunningSplitsEditor
        splits={draftSplits}
        onChange={setDraftSplits}
        sessionDistanceKm={effectiveDistanceKm}
        sessionDurationSeconds={effectiveDurationSec}
        onSyncTotals={(totals) => setPendingSyncedTotals(totals)}
        collapsible={false}
      />
    </AppBottomSheet>
  );
};
