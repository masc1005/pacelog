import React, { useMemo } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { VelocityChronoIcon, VelocityGpsIcon } from '../brand/BrandIcons';
import {
  calculateRunningSplitsSummary,
  formatSplitDistanceLabel,
  formatSplitDuration,
  formatSplitPace,
  normalizeRunningSplits,
  PACE_CONSISTENCY_LABELS,
  RUNNING_SPLIT_STRATEGY_LABELS,
  RUNNING_SPLIT_TYPE_SHORT_LABELS,
  type RunningSplit,
} from '@pacelog/shared';

export interface RunningSplitsCardProps {
  splits?: RunningSplit[] | null;
  sessionDistanceMeters?: number;
  sessionDurationSeconds?: number;
  onEdit?: () => void;
}

function formatBestSplitTag(split: RunningSplit): string {
  if (split.distanceMeters === 1000 && (split.splitType ?? 'normal') === 'normal') {
    return `Km ${split.order}`;
  }
  return `#${split.order} (${formatSplitDistanceLabel(split.distanceMeters)})`;
}

export const RunningSplitsCard: React.FC<RunningSplitsCardProps> = ({
  splits: rawSplits,
  sessionDistanceMeters,
  sessionDurationSeconds,
  onEdit,
}) => {
  const splits = useMemo(() => normalizeRunningSplits(rawSplits ?? []), [rawSplits]);

  const summary = useMemo(
    () =>
      calculateRunningSplitsSummary(splits, {
        distanceMeters: sessionDistanceMeters,
        durationSeconds: sessionDurationSeconds,
      }),
    [splits, sessionDistanceMeters, sessionDurationSeconds]
  );

  const hasHeartRateColumn = useMemo(
    () => splits.some((s) => s.avgHeartRate !== undefined),
    [splits]
  );

  const paceBounds = useMemo(() => {
    if (splits.length === 0) return { minPace: 0, maxPace: 0, refPace: 0 };
    const activeEligible = splits.filter(
      (s) =>
        s.paceSecondsPerKm > 0 &&
        s.distanceMeters >= 300 &&
        !['warmup', 'recovery', 'cooldown'].includes(s.splitType ?? 'normal')
    );
    const basis =
      activeEligible.length >= 2
        ? activeEligible
        : splits.filter((s) => s.paceSecondsPerKm > 0);
    const paces = basis.map((s) => s.paceSecondsPerKm);
    const minPace = Math.min(...paces);
    const maxPace = Math.max(...paces);
    const refPace = summary.activeAvgPaceSecondsPerKm ?? summary.avgPaceSecondsPerKm;
    return { minPace, maxPace, refPace };
  }, [splits, summary.activeAvgPaceSecondsPerKm, summary.avgPaceSecondsPerKm]);

  // Estado compacto para corridas sem parciais ainda registradas (permite adicionar pós-treino em 1 toque)
  if (splits.length === 0) {
    if (!onEdit) return null;
    return (
      <section
        aria-label="Parciais da Corrida"
        className="rounded-2xl border border-white/[0.06] bg-[#0E1520] px-5 py-3.5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <VelocityGpsIcon className="h-4 w-4 shrink-0" />
          <div className="flex flex-col min-w-0">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#CBD5E1]">
              Parciais da Corrida
            </h2>
            <span className="font-sans text-xs text-[#94A3B8] truncate">
              Adicione os tempos km a km ou tiros para ver estratégia e consistência.
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] font-mono text-[11px] font-semibold text-[#5CA9E6] hover:text-[#C8FF47] shrink-0 transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar</span>
        </button>
      </section>
    );
  }

  const strategyDelta = summary.splitDeltaSecondsPerKm ?? 0;
  const strategyDeltaText =
    summary.splitDeltaSecondsPerKm != null
      ? `${strategyDelta > 0 ? '+' : ''}${strategyDelta}s/km`
      : '';

  const strategyAccent =
    summary.splitStrategy === 'negative_split'
      ? {
          text: 'text-[#C8FF47]',
          badgeBg: 'bg-[#34D399]/10 border-[#34D399]/30',
        }
      : summary.splitStrategy === 'even_split'
        ? {
            text: 'text-[#34D399]',
            badgeBg: 'bg-[#34D399]/10 border-[#34D399]/25',
          }
        : summary.isSeverePositiveSplit
          ? {
              text: 'text-[#FF6B4A]',
              badgeBg: 'bg-[#FF6B4A]/10 border-[#FF6B4A]/30',
            }
          : {
              text: 'text-[#F59E0B]',
              badgeBg: 'bg-[#F59E0B]/10 border-[#F59E0B]/30',
            };

  return (
    <section
      aria-label="Parciais da Corrida"
      className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4 sm:p-5 flex flex-col gap-4 overflow-hidden"
    >
      {/* Cabeçalho */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <VelocityChronoIcon className="h-4 w-4" />
          <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#CBD5E1]">
            Parciais da Corrida
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
            ({splits.length})
          </span>
        </div>

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#151E2C] hover:bg-[#1C2738] border border-white/[0.08] font-mono text-[11px] font-semibold text-[#CBD5E1] hover:text-[#C8FF47] transition-colors cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            <span>Editar</span>
          </button>
        )}
      </header>

      {/* Faixa de 3 Badges Táticos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* Badge 1: Estratégia */}
        <div
          className={`rounded-xl border px-3 py-2.5 flex flex-col gap-0.5 ${
            summary.splitStrategy
              ? strategyAccent.badgeBg
              : 'bg-[#151E2C] border-white/[0.06]'
          }`}
        >
          <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
            Estratégia
          </span>
          {summary.splitStrategy ? (
            <span
              className={`font-mono text-xs font-bold tabular-nums ${strategyAccent.text}`}
            >
              {`${RUNNING_SPLIT_STRATEGY_LABELS[summary.splitStrategy]} ${strategyDeltaText}`.trim()}
            </span>
          ) : (
            <span className="font-mono text-xs text-[#64748B]">Parcial única</span>
          )}
        </div>

        {/* Badge 2: Melhor Parcial */}
        <div className="rounded-xl bg-[#151E2C] border border-white/[0.06] px-3 py-2.5 flex flex-col gap-0.5">
          <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
            Melhor Parcial
          </span>
          {summary.fastestSplit ? (
            <span className="font-mono text-xs font-bold tabular-nums text-[#C8FF47]">
              {`${formatBestSplitTag(summary.fastestSplit)} • ${formatSplitPace(
                summary.fastestSplit.paceSecondsPerKm
              )}`}
            </span>
          ) : (
            <span className="font-mono text-xs text-[#64748B]">&lt; 300 m</span>
          )}
        </div>

        {/* Badge 3: Consistência */}
        <div className="rounded-xl bg-[#151E2C] border border-white/[0.06] px-3 py-2.5 flex flex-col gap-0.5">
          <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
            Consistência
          </span>
          {summary.paceStdDevSeconds !== null && summary.consistencyLevel ? (
            <span className="font-mono text-xs font-bold tabular-nums text-[#F1F5F9]">
              {`±${summary.paceStdDevSeconds}s/km`}{' '}
              <span className="font-normal text-[10px] text-[#94A3B8]">
                {`• ${PACE_CONSISTENCY_LABELS[summary.consistencyLevel]}`}
              </span>
            </span>
          ) : (
            <span className="font-mono text-xs text-[#64748B]">—</span>
          )}
        </div>
      </div>

      {/* Tabela com Barras Proporcionais de Pace */}
      <div className="flex flex-col gap-1.5">
        <div
          className={`grid items-center gap-2 sm:gap-2.5 px-2 pb-1 border-b border-white/[0.06] font-mono text-[9px] uppercase tracking-wider text-[#64748B] ${
            hasHeartRateColumn
              ? 'grid-cols-[minmax(3.5rem,auto)_4.25rem_minmax(3.5rem,1fr)_2.5rem]'
              : 'grid-cols-[minmax(3.5rem,auto)_4.25rem_minmax(4rem,1fr)]'
          }`}
        >
          <span>KM</span>
          <span>PACE</span>
          <span>RITMO RELATIVO</span>
          {hasHeartRateColumn && <span className="text-right">FC</span>}
        </div>

        {splits.map((split) => {
          const splitType = split.splitType ?? 'normal';
          const isFastest = summary.fastestSplit?.order === split.order;
          const isShortFraction = split.distanceMeters < 300;
          const isCustomDistance = split.distanceMeters !== 1000;
          const isNonNormalType = splitType !== 'normal';

          const { minPace, maxPace, refPace } = paceBounds;
          const rawWidth =
            maxPace > minPace
              ? Math.round(
                  38 + ((maxPace - split.paceSecondsPerKm) / (maxPace - minPace)) * 62
                )
              : 84;
          const widthPercent = Math.min(100, Math.max(24, rawWidth));

          let barColor = '#94A3B8';
          let paceTextColor = 'text-[#F1F5F9]';

          if (isFastest) {
            barColor = '#C8FF47';
            paceTextColor = 'text-[#C8FF47]';
          } else if (
            splitType === 'recovery' ||
            splitType === 'warmup' ||
            splitType === 'cooldown'
          ) {
            barColor = '#64748B';
            paceTextColor = 'text-[#94A3B8]';
          } else if (refPace > 0 && split.paceSecondsPerKm < refPace - 2) {
            barColor = '#34D399';
            paceTextColor = 'text-[#34D399]';
          } else if (refPace > 0 && split.paceSecondsPerKm > refPace + 15) {
            barColor = '#FF6B4A';
            paceTextColor = 'text-[#FF6B4A]';
          } else if (refPace > 0 && split.paceSecondsPerKm > refPace + 2) {
            barColor = '#F59E0B';
            paceTextColor = 'text-[#F59E0B]';
          }

          return (
            <div
              key={split.order}
              className="rounded-lg px-2 py-1.5 hover:bg-[#151E2C]/60 transition-colors flex flex-col gap-1"
            >
              <div
                className={`grid items-center gap-2 sm:gap-2.5 font-mono tabular-nums ${
                  hasHeartRateColumn
                    ? 'grid-cols-[minmax(3.5rem,auto)_4.25rem_minmax(3.5rem,1fr)_2.5rem]'
                    : 'grid-cols-[minmax(3.5rem,auto)_4.25rem_minmax(4rem,1fr)]'
                }`}
              >
                {/* Coluna KM + micro-tags de distância fracionada/tiro */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-[#CBD5E1] shrink-0">
                    {split.order}
                  </span>
                  {(isCustomDistance || isNonNormalType) && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase truncate ${
                        splitType === 'interval'
                          ? 'bg-[#C8FF47]/15 text-[#C8FF47]'
                          : splitType === 'recovery'
                            ? 'bg-[#38BDF8]/12 text-[#7DD3FC]'
                            : splitType === 'warmup' || splitType === 'cooldown'
                              ? 'bg-white/[0.06] text-[#94A3B8]'
                              : 'bg-[#5CA9E6]/15 text-[#5CA9E6]'
                      }`}
                    >
                      {isCustomDistance
                        ? isNonNormalType
                          ? `${formatSplitDistanceLabel(split.distanceMeters)} • ${RUNNING_SPLIT_TYPE_SHORT_LABELS[splitType]}`
                          : formatSplitDistanceLabel(split.distanceMeters)
                        : RUNNING_SPLIT_TYPE_SHORT_LABELS[splitType]}
                    </span>
                  )}
                </div>

                {/* Coluna PACE */}
                <div className="flex flex-col">
                  <span className={`text-xs font-bold ${paceTextColor}`}>
                    {formatSplitPace(split.paceSecondsPerKm, false)}
                    <span className="text-[9px] font-normal text-[#64748B]">/km</span>
                  </span>
                  {isCustomDistance && (
                    <span className="text-[9px] text-[#64748B]">
                      {formatSplitDuration(split.durationSeconds)}
                    </span>
                  )}
                </div>

                {/* Coluna BARRA VISUAL */}
                <div className="h-2.5 w-full rounded-full bg-[#151E2C] overflow-hidden flex items-center">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${widthPercent}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                {/* Coluna FC opcional */}
                {hasHeartRateColumn && (
                  <span className="text-xs text-right text-[#CBD5E1]">
                    {split.avgHeartRate ? `${split.avgHeartRate}` : '—'}
                  </span>
                )}
              </div>

              {/* Linha secundária opcional: Altimetria, parcial curta (<300m) ou Nota */}
              {(split.elevationGainM !== undefined || split.notes || isShortFraction) && (
                <div className="flex flex-wrap items-center gap-2 pl-5 font-mono text-[10px] text-[#94A3B8]">
                  {isShortFraction && (
                    <span className="text-[#64748B]">
                      parcial final curta (&lt;300m)
                    </span>
                  )}
                  {split.elevationGainM !== undefined && split.elevationGainM !== 0 && (
                    <span
                      className={
                        split.elevationGainM > 0 ? 'text-[#F59E0B]' : 'text-[#34D399]'
                      }
                    >
                      {split.elevationGainM > 0
                        ? `▲ +${split.elevationGainM}m`
                        : `▼ ${split.elevationGainM}m`}
                    </span>
                  )}
                  {split.notes && (
                    <span className="font-sans text-[11px] text-[#CBD5E1]">
                      “{split.notes}”
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Rodapé com soma das parciais */}
      <footer className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#94A3B8]">
        <span>
          Soma: {(summary.totalDistanceMeters / 1000).toFixed(2).replace('.', ',')} km •{' '}
          {formatSplitDuration(summary.totalDurationSeconds, { allowHours: true })} • Pace{' '}
          {formatSplitPace(summary.avgPaceSecondsPerKm)}
        </span>
        {!summary.reconciliation.isReconciled && (
          <span className="text-[10px] text-[#F59E0B]">
            Difere dos totais da sessão
          </span>
        )}
      </footer>
    </section>
  );
};
