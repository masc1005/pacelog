import React, { useMemo } from 'react';
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { GpsRouteStreamPoint, GpsSportSlug } from '@pacelog/shared';

export interface GpsElevationPaceChartProps {
  streamPoints: ReadonlyArray<GpsRouteStreamPoint>;
  sportSlug: GpsSportSlug;
}

interface ChartDatum {
  distanceKm: number;
  elevationM: number | null;
  paceMinPerKm: number | null;
  speedKmh: number | null;
}

function formatPaceTooltip(minPerKm: number): string {
  const totalSec = Math.round(minPerKm * 60);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

export const GpsElevationPaceChart: React.FC<GpsElevationPaceChartProps> = ({
  streamPoints,
  sportSlug,
}) => {
  const data = useMemo<ChartDatum[]>(() => {
    if (streamPoints.length < 2) return [];
    const maxSamples = 80;
    const step = Math.max(1, Math.floor(streamPoints.length / maxSamples));
    const sampled: ChartDatum[] = [];

    for (let i = 0; i < streamPoints.length; i += step) {
      const pt = streamPoints[i];
      const speed = pt.speedMs !== null && pt.speedMs > 0.4 ? pt.speedMs : null;
      const paceMinPerKm =
        speed !== null ? Math.min(15, Math.max(2, Math.round((1000 / speed / 60) * 100) / 100)) : null;
      const speedKmh = speed !== null ? Math.round(speed * 3.6 * 10) / 10 : null;

      sampled.push({
        distanceKm: Math.round((pt.distanceM / 1000) * 100) / 100,
        elevationM: pt.eleM !== null ? Math.round(pt.eleM) : null,
        paceMinPerKm,
        speedKmh,
      });
    }

    return sampled;
  }, [streamPoints]);

  const hasElevation = data.some((d) => d.elevationM !== null);
  const hasPerformance = data.some((d) =>
    sportSlug === 'cycling' ? d.speedKmh !== null : d.paceMinPerKm !== null
  );

  if (data.length < 2 || (!hasElevation && !hasPerformance)) {
    return (
      <div className="h-44 flex items-center justify-center rounded-xl bg-[#0E1520] border border-white/[0.06] font-mono text-xs text-[#64748B]">
        Dados insuficientes para o gráfico de altimetria e ritmo.
      </div>
    );
  }

  return (
    <div className="w-full h-56" data-testid="gps-elevation-pace-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="gpsEleGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0088A8" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#0088A8" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <XAxis
            dataKey="distanceKm"
            stroke="#64748B"
            tick={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', fill: '#94A3B8' }}
            tickFormatter={(v) => `${Number(v).toFixed(1)}k`}
            minTickGap={24}
          />

          {hasElevation && (
            <YAxis
              yAxisId="ele"
              orientation="left"
              stroke="#0088A8"
              tick={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', fill: '#64748B' }}
              tickFormatter={(v) => `${Math.round(Number(v))}m`}
              domain={['auto', 'auto']}
            />
          )}

          {hasPerformance && (
            <YAxis
              yAxisId="perf"
              orientation="right"
              reversed={sportSlug === 'running'}
              stroke="#00DFFC"
              tick={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace', fill: '#94A3B8' }}
              tickFormatter={(v) =>
                sportSlug === 'cycling' ? `${Math.round(Number(v))}` : formatPaceTooltip(Number(v)).replace(' /km', '')
              }
              domain={['auto', 'auto']}
            />
          )}

          <Tooltip
            contentStyle={{
              backgroundColor: '#0E1520',
              borderColor: 'rgba(255,255,255,0.08)',
              borderRadius: '10px',
              fontSize: '11px',
              fontFamily: 'JetBrains Mono, monospace',
            }}
            labelFormatter={(v) => `${Number(v).toFixed(2).replace('.', ',')} km`}
            formatter={(value: any, name: string) => {
              if (name === 'elevationM') return [`${Math.round(Number(value))} m`, 'Elevação'];
              if (name === 'speedKmh') return [`${Number(value).toFixed(1)} km/h`, 'Velocidade'];
              return [formatPaceTooltip(Number(value)), 'Ritmo'];
            }}
          />

          {hasElevation && (
            <Area
              yAxisId="ele"
              type="monotone"
              dataKey="elevationM"
              stroke="#0088A8"
              strokeWidth={1.5}
              fill="url(#gpsEleGrad)"
              connectNulls
              isAnimationActive={false}
            />
          )}

          {hasPerformance && (
            <Line
              yAxisId="perf"
              type="monotone"
              dataKey={sportSlug === 'cycling' ? 'speedKmh' : 'paceMinPerKm'}
              stroke="#C8FF47"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
