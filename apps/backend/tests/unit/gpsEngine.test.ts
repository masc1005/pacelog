import { describe, expect, it } from 'vitest';
import {
  buildPaceSegments,
  buildRouteSummaryAndStream,
  buildSplitsFromGpsStream,
  computeElevationMetrics,
  decodePolyline,
  encodePolyline,
  filterRawGpsPoint,
  haversineDistanceMeters,
  parseGpxXml,
  RunningSplitSchema,
  simplifyRouteDouglasPeucker,
  trimRoutePrivacyMeters,
  type GpsRouteStreamPoint,
  type GpsTrackPoint,
} from '@pacelog/shared';

describe('GPS Geodesic Engine (@pacelog/shared/gps)', () => {
  it('haversineDistanceMeters calcula distância geodésica precisa (~111.195 m por 1 grau de latitude)', () => {
    const dist = haversineDistanceMeters(-23.55, -46.63, -23.54, -46.63);
    expect(dist).toBeGreaterThan(1108);
    expect(dist).toBeLessThan(1115);
    expect(haversineDistanceMeters(-23.55, -46.63, -23.55, -46.63)).toBe(0);
  });

  it('filterRawGpsPoint descarta precisão baixa, micro-jitter, teleporte e marca isGapStart > 20s', () => {
    const t0 = 1_700_000_000_000;
    const base: GpsTrackPoint = {
      lat: -23.55,
      lng: -46.63,
      timestampMs: t0,
      accuracyM: 8,
    };

    // 1. Accuracy ruim (>25m corrida; >35m ciclismo)
    expect(
      filterRawGpsPoint(base, { lat: -23.5501, lng: -46.63, timestampMs: t0 + 3000, accuracyM: 30 }, 'running')
        .accepted
    ).toBe(false);
    expect(
      filterRawGpsPoint(base, { lat: -23.5501, lng: -46.63, timestampMs: t0 + 3000, accuracyM: 30 }, 'cycling')
        .accepted
    ).toBe(true);
    expect(
      filterRawGpsPoint(base, { lat: -23.5501, lng: -46.63, timestampMs: t0 + 3000, accuracyM: 40 }, 'cycling')
        .accepted
    ).toBe(false);

    // 2. Micro-jitter parado (< 2.5m e < 0.5 m/s)
    const jitter = filterRawGpsPoint(
      base,
      { lat: -23.550005, lng: -46.63, timestampMs: t0 + 5000, accuracyM: 6, speedMs: 0.1 },
      'running'
    );
    expect(jitter.accepted).toBe(false);
    expect(jitter.reason).toBe('micro_jitter');

    // 3. Anti-teleporte: 200 m em 2s = 100 m/s -> rejeitado em corrida e ciclismo
    const teleport = filterRawGpsPoint(
      base,
      { lat: -23.5482, lng: -46.63, timestampMs: t0 + 2000, accuracyM: 10 },
      'running'
    );
    expect(teleport.accepted).toBe(false);
    expect(teleport.reason).toBe('teleport');

    // 15 m/s (54 km/h): rejeitado na corrida (>12 m/s), aceito no ciclismo (<=30 m/s)
    const fastBike = { lat: -23.54973, lng: -46.63, timestampMs: t0 + 2000, accuracyM: 10 };
    expect(filterRawGpsPoint(base, fastBike, 'running').accepted).toBe(false);
    expect(filterRawGpsPoint(base, fastBike, 'cycling').accepted).toBe(true);

    // 4. Gap > 20s: aceito com isGapStart = true sem disparar anti-teleporte
    const afterGap = filterRawGpsPoint(
      base,
      { lat: -23.546, lng: -46.63, timestampMs: t0 + 25_000, accuracyM: 10 },
      'running'
    );
    expect(afterGap.accepted).toBe(true);
    expect(afterGap.point?.isGapStart).toBe(true);
  });

  it('computeElevationMetrics aplica média móvel de 5 pontos e histerese ±3m', () => {
    // Pequenas oscilações de ±1.5m devem gerar 0 de ganho/perda
    const flatNoise = [100, 101.5, 99.5, 101, 100, 101.2, 99.8, 100.5].map((altitudeM) => ({
      altitudeM,
    }));
    expect(computeElevationMetrics(flatNoise)).toEqual({
      elevationGainMeters: 0,
      elevationLossMeters: 0,
    });

    // Subida real de 100m -> 130m e descida até 115m (com platô >= 5 pontos para média móvel completa)
    const hill = [
      100, 100, 100, 104, 110, 116, 122, 127, 130, 130, 130, 130, 130, 126, 122, 118, 115, 115, 115, 115, 115,
    ].map((altitudeM) => ({ altitudeM }));
    const res = computeElevationMetrics(hill);
    expect(res.elevationGainMeters).toBeGreaterThanOrEqual(27);
    expect(res.elevationGainMeters).toBeLessThanOrEqual(31);
    expect(res.elevationLossMeters).toBeGreaterThanOrEqual(12);
    expect(res.elevationLossMeters).toBeLessThanOrEqual(16);
  });

  it('simplifyRouteDouglasPeucker reduz trajeto longo preservando extremidades e curvas', () => {
    // 3600 pontos em linha reta com leve curva senoidal
    const dense = Array.from({ length: 3600 }, (_, i) => ({
      lat: -23.55 + i * 0.00001,
      lng: -46.63 + Math.sin(i / 180) * 0.0004,
    }));
    const simplified = simplifyRouteDouglasPeucker(dense, 3);
    expect(simplified.length).toBeLessThan(150);
    expect(simplified.length).toBeGreaterThan(10);
    expect(simplified[0]).toEqual(dense[0]);
    expect(simplified[simplified.length - 1]).toEqual(dense[dense.length - 1]);
  });

  it('encodePolyline e decodePolyline preservam coordenadas com precisão 1e5', () => {
    const coords = [
      { lat: -23.55052, lng: -46.63331 },
      { lat: -23.5518, lng: -46.6349 },
      { lat: -23.5531, lng: -46.6321 },
    ];
    const encoded = encodePolyline(coords);
    expect(encoded.length).toBeGreaterThan(5);
    const decoded = decodePolyline(encoded);
    expect(decoded).toHaveLength(coords.length);
    decoded.forEach((pt, idx) => {
      expect(pt.lat).toBeCloseTo(coords[idx].lat, 4);
      expect(pt.lng).toBeCloseTo(coords[idx].lng, 4);
    });
  });

  it('trimRoutePrivacyMeters oculta primeiros/últimos 200m e protege trajetos curtos (< 700m)', () => {
    // Trajeto longo (~1.5 km: 150 pontos espaçados ~10 m)
    const longTrack = Array.from({ length: 150 }, (_, i) => ({
      lat: -23.55 + i * 0.00009,
      lng: -46.63,
    }));
    const trimmed = trimRoutePrivacyMeters(longTrack, 200);
    expect(trimmed.length).toBeLessThan(longTrack.length - 30);
    expect(trimmed[0].lat).toBeGreaterThan(longTrack[0].lat);
    expect(trimmed[trimmed.length - 1].lat).toBeLessThan(longTrack[longTrack.length - 1].lat);

    // Trajeto curto (~400 m) — protegido contra apagamento
    const shortTrack = Array.from({ length: 40 }, (_, i) => ({
      lat: -23.55 + i * 0.00009,
      lng: -46.63,
    }));
    const shortTrimmed = trimRoutePrivacyMeters(shortTrack, 200);
    expect(shortTrimmed).toHaveLength(shortTrack.length);
  });

  it('buildPaceSegments classifica slow, moderate, fast e gap tracejado', () => {
    const stream: GpsRouteStreamPoint[] = [
      { elapsedSec: 0, distanceM: 0, lat: -23.55, lng: -46.63, eleM: 760, speedMs: 2.0 },
      { elapsedSec: 10, distanceM: 20, lat: -23.5498, lng: -46.63, eleM: 760, speedMs: 2.0 },
      { elapsedSec: 20, distanceM: 52, lat: -23.5495, lng: -46.63, eleM: 760, speedMs: 3.2 },
      { elapsedSec: 30, distanceM: 98, lat: -23.5491, lng: -46.63, eleM: 760, speedMs: 4.6 },
      { elapsedSec: 65, distanceM: 180, lat: -23.5484, lng: -46.63, eleM: 760, speedMs: 2.3, isGap: true },
    ];
    const segs = buildPaceSegments(stream, 'running');
    expect(segs.some((s) => s.tier === 'slow' && s.color === '#0088A8')).toBe(true);
    expect(segs.some((s) => s.tier === 'fast' && s.color === '#C8FF47')).toBe(true);
    expect(segs.some((s) => s.tier === 'gap' && s.dashed && s.color === '#F59E0B')).toBe(true);
  });

  it('buildSplitsFromGpsStream interpola linearmente a cada 1.000m + parcial final >= 50m compatível com RunningSplitSchema', () => {
    // 2.350m em 705s (pace constante de 5:00/km = 300s/km)
    const stream: GpsRouteStreamPoint[] = Array.from({ length: 48 }, (_, i) => {
      const dist = i * 50;
      const elapsed = Math.round((dist / 1000) * 300);
      return {
        elapsedSec: elapsed,
        distanceM: dist,
        lat: -23.55 + i * 0.00045,
        lng: -46.63,
        eleM: 750 + i,
        speedMs: 3.33,
        hrBpm: 155,
      };
    });

    const splits = buildSplitsFromGpsStream(stream, 1000);
    expect(splits).toHaveLength(3);
    expect(splits[0]).toMatchObject({ order: 1, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 });
    expect(splits[1]).toMatchObject({ order: 2, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 });
    expect(splits[2]).toMatchObject({ order: 3, distanceMeters: 350, durationSeconds: 105, paceSecondsPerKm: 300 });

    for (const s of splits) {
      expect(RunningSplitSchema.safeParse(s).success).toBe(true);
    }
  });

  it('parseGpxXml lê múltiplos <trkseg>, <ele>, <time> e <gpxtpx:hr> devolvendo summary, stream e splits', () => {
    const startMs = Date.parse('2026-12-30T10:00:00.000Z');
    const seg1Pts = Array.from({ length: 12 }, (_, i) => {
      const lat = (-23.55 + i * 0.0009).toFixed(6); // ~100m por ponto
      const ele = (760 + i * 2).toFixed(1);
      const time = new Date(startMs + i * 30_000).toISOString(); // 30s por 100m -> 5:00/km
      return `<trkpt lat="${lat}" lon="-46.630000"><ele>${ele}</ele><time>${time}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>158</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
    }).join('\n');

    // Segundo segmento após 45s de pausa (marca background gap)
    const seg2Pts = Array.from({ length: 5 }, (_, i) => {
      const lat = (-23.55 + (12 + i) * 0.0009).toFixed(6);
      const ele = (784 - i).toFixed(1);
      const time = new Date(startMs + 11 * 30_000 + 45_000 + i * 30_000).toISOString();
      return `<trkpt lat="${lat}" lon="-46.630000"><ele>${ele}</ele><time>${time}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>162</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
    }).join('\n');

    const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="PaceLogTest">
  <trk>
    <name>Treino Parque</name>
    <trkseg>${seg1Pts}</trkseg>
    <trkseg>${seg2Pts}</trkseg>
  </trk>
</gpx>`;

    const parsed = parseGpxXml(gpx, 'running');
    expect(parsed.name).toBe('Treino Parque');
    expect(parsed.routeSummary.source).toBe('gpx_import');
    expect(parsed.routeSummary.totalDistanceMeters).toBeGreaterThan(1400);
    expect(parsed.routeSummary.hasBackgroundGaps).toBe(true);
    expect(parsed.routeSummary.encodedPolyline.length).toBeGreaterThan(10);
    expect(parsed.avgHeartRate).toBeGreaterThanOrEqual(158);
    expect(parsed.splits.length).toBeGreaterThanOrEqual(1);
    expect(parsed.startedAtIso).toBe('2026-12-30T10:00:00.000Z');
  });

  it('buildRouteSummaryAndStream gera summary leve e stream compacto', () => {
    const startMs = 1_700_000_000_000;
    const pts: GpsTrackPoint[] = Array.from({ length: 15 }, (_, i) => ({
      lat: -23.55 + i * 0.0005,
      lng: -46.63,
      timestampMs: startMs + i * 15_000,
      altitudeM: 700 + i,
      accuracyM: 6,
    }));
    const res = buildRouteSummaryAndStream({
      acceptedPoints: pts,
      sportSlug: 'running',
      source: 'pwa_live',
    });
    expect(res.routeSummary.source).toBe('pwa_live');
    expect(res.routeSummary.pointsCount).toBe(15);
    expect(res.routeSummary.totalDistanceMeters).toBeGreaterThan(700);
    expect(res.streamPoints).toHaveLength(15);
  });
});
