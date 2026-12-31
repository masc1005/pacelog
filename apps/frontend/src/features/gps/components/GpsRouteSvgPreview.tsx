import React, { useMemo } from 'react';
import {
  buildPaceSegments,
  decodePolyline,
  trimRoutePrivacyMeters,
  type GpsLatLng,
  type GpsRouteStreamPoint,
  type GpsSportSlug,
} from '@pacelog/shared';

export interface GpsRouteSvgPreviewProps {
  encodedPolyline?: string | null;
  points?: ReadonlyArray<GpsLatLng>;
  streamPoints?: ReadonlyArray<GpsRouteStreamPoint>;
  sportSlug?: GpsSportSlug;
  colorMode?: 'standard' | 'pace';
  hideEndpoints200m?: boolean;
  className?: string;
  height?: number;
  showMarkers?: boolean;
  offlineHint?: string | null;
}

export const GpsRouteSvgPreview: React.FC<GpsRouteSvgPreviewProps> = ({
  encodedPolyline,
  points,
  streamPoints,
  sportSlug = 'running',
  colorMode = 'standard',
  hideEndpoints200m = false,
  className = '',
  height = 180,
  showMarkers = true,
  offlineHint = null,
}) => {
  const { viewBox, pathSegments, startPt, endPt } = useMemo(() => {
    const rawCoords: GpsLatLng[] =
      points && points.length >= 2
        ? points.slice()
        : streamPoints && streamPoints.length >= 2
          ? streamPoints.map((p) => ({ lat: p.lat, lng: p.lng }))
          : encodedPolyline
            ? decodePolyline(encodedPolyline)
            : [];

    const coords = hideEndpoints200m ? trimRoutePrivacyMeters(rawCoords, 200) : rawCoords;

    if (coords.length < 2) {
      return {
        viewBox: '0 0 320 180',
        pathSegments: [] as Array<{ d: string; color: string; dashed: boolean }>,
        startPt: null as { x: number; y: number } | null,
        endPt: null as { x: number; y: number } | null,
      };
    }

    const w = 320;
    const h = 180;
    const pad = 20;

    let minLat = coords[0].lat;
    let maxLat = coords[0].lat;
    let minLng = coords[0].lng;
    let maxLng = coords[0].lng;
    for (const pt of coords) {
      if (pt.lat < minLat) minLat = pt.lat;
      if (pt.lat > maxLat) maxLat = pt.lat;
      if (pt.lng < minLng) minLng = pt.lng;
      if (pt.lng > maxLng) maxLng = pt.lng;
    }

    const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
    const cosLat = Math.max(0.2, Math.cos(midLatRad));
    const spanX = Math.max(1e-5, (maxLng - minLng) * cosLat);
    const spanY = Math.max(1e-5, maxLat - minLat);

    const usableW = w - pad * 2;
    const usableH = h - pad * 2;
    const scale = Math.min(usableW / spanX, usableH / spanY);
    const offsetX = pad + (usableW - spanX * scale) / 2;
    const offsetY = pad + (usableH - spanY * scale) / 2;

    const project = (pt: GpsLatLng) => ({
      x: Math.round((offsetX + (pt.lng - minLng) * cosLat * scale) * 10) / 10,
      y: Math.round((offsetY + (maxLat - pt.lat) * scale) * 10) / 10,
    });

    const segmentsOut: Array<{ d: string; color: string; dashed: boolean }> = [];

    if (colorMode === 'pace' && streamPoints && streamPoints.length >= 2) {
      const effectiveStream = hideEndpoints200m
        ? trimRoutePrivacyMeters(streamPoints, 200)
        : streamPoints;
      const paceSegs = buildPaceSegments(effectiveStream, sportSlug);
      for (const seg of paceSegs) {
        if (seg.points.length < 2) continue;
        const projected = seg.points.map(project);
        const d = projected
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
          .join(' ');
        segmentsOut.push({ d, color: seg.color, dashed: seg.dashed });
      }
    } else {
      const projected = coords.map(project);
      const d = projected.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      segmentsOut.push({ d, color: 'url(#pacelog-route-grad)', dashed: false });
    }

    const first = project(coords[0]);
    const last = project(coords[coords.length - 1]);

    return {
      viewBox: `0 0 ${w} ${h}`,
      pathSegments: segmentsOut,
      startPt: first,
      endPt: last,
    };
  }, [colorMode, encodedPolyline, hideEndpoints200m, points, sportSlug, streamPoints]);

  if (pathSegments.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-[#070B11] border border-white/[0.06] text-[#64748B] font-mono text-xs ${className}`}
        style={{ height }}
      >
        Trajeto indisponível
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-[#070B11] border border-white/[0.06] ${className}`}
      style={{ height }}
      data-testid="gps-route-svg-preview"
    >
      <svg
        viewBox={viewBox}
        className="w-full h-full block"
        role="img"
        aria-label="Trajeto do treino"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id="pacelog-route-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0088A8" />
            <stop offset="55%" stopColor="#00DFFC" />
            <stop offset="100%" stopColor="#C8FF47" />
          </linearGradient>
        </defs>

        {/* Grade discreta sobre fundo escuro */}
        <g stroke="rgba(255,255,255,0.04)" strokeWidth="1">
          <line x1="0" y1="45" x2="320" y2="45" />
          <line x1="0" y1="90" x2="320" y2="90" />
          <line x1="0" y1="135" x2="320" y2="135" />
          <line x1="80" y1="0" x2="80" y2="180" />
          <line x1="160" y1="0" x2="160" y2="180" />
          <line x1="240" y1="0" x2="240" y2="180" />
        </g>

        {pathSegments.map((seg, idx) => (
          <path
            key={idx}
            d={seg.d}
            fill="none"
            stroke={seg.color}
            strokeWidth={seg.dashed ? 2.5 : 3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={seg.dashed ? '6 5' : undefined}
          />
        ))}

        {showMarkers && startPt && (
          <circle
            cx={startPt.x}
            cy={startPt.y}
            r="4.5"
            fill="#34D399"
            stroke="#070B11"
            strokeWidth="2"
          />
        )}
        {showMarkers && endPt && (
          <circle
            cx={endPt.x}
            cy={endPt.y}
            r="4.5"
            fill="#FF6B4A"
            stroke="#070B11"
            strokeWidth="2"
          />
        )}
      </svg>

      {offlineHint && (
        <span className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded-md bg-[#0E1520]/90 border border-white/[0.06] font-mono text-[10px] text-[#94A3B8]">
          {offlineHint}
        </span>
      )}
    </div>
  );
};
