import type { GpsSportSlug, GpsTrackPoint, ParsedGpxResult } from './gps.types.js';
import { buildRouteSummaryAndStream, filterRawGpsPoint } from './gps.math.js';
import { buildSplitsFromGpsStream } from './gps-splits.builder.js';

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extractTagNumber(body: string, tagPattern: RegExp): number | null {
  const match = tagPattern.exec(body);
  if (!match || !match[1]) return null;
  const parsed = Number.parseFloat(match[1].trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function extractTagText(body: string, tagPattern: RegExp): string | null {
  const match = tagPattern.exec(body);
  if (!match || !match[1]) return null;
  return decodeXmlEntities(match[1]);
}

function parseAttributes(attrText: string): { lat: number | null; lng: number | null } {
  const latMatch = /\blat\s*=\s*["']([^"']+)["']/i.exec(attrText);
  const lonMatch = /\blon\s*=\s*["']([^"']+)["']/i.exec(attrText);
  const lat = latMatch ? Number.parseFloat(latMatch[1]) : Number.NaN;
  const lng = lonMatch ? Number.parseFloat(lonMatch[1]) : Number.NaN;
  return {
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
  };
}

/**
 * Parser .GPX puro em TypeScript (zero dependências de DOM/XML externo; funciona no Node.js e Browser).
 * Lê <trkseg>, <trkpt lat lon>, <ele>, <time> e <gpxtpx:hr> / <ns3:hr> / <hr>.
 */
export function parseGpxXml(xmlString: string, sportSlug: GpsSportSlug): ParsedGpxResult {
  if (!xmlString || typeof xmlString !== 'string') {
    throw new Error('Arquivo GPX vazio ou inválido.');
  }

  const trimmedXml = xmlString.trim();
  if (!/<gpx[\s>]/i.test(trimmedXml) && !/<trkpt[\s>]/i.test(trimmedXml)) {
    throw new Error('Conteúdo não reconhecido como arquivo GPX válido.');
  }

  // Extrai nome opcional da trilha
  const trackName =
    extractTagText(trimmedXml, /<trk>[\s\S]*?<name>([^<]+)<\/name>/i) ??
    extractTagText(trimmedXml, /<metadata>[\s\S]*?<name>([^<]+)<\/name>/i) ??
    undefined;

  // Extrai segmentos <trkseg>...</trkseg> ou trata todo o arquivo como segmento único
  const trksegRegex = /<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/gi;
  const segmentBodies: string[] = [];
  let segMatch: RegExpExecArray | null;
  while ((segMatch = trksegRegex.exec(trimmedXml)) !== null) {
    segmentBodies.push(segMatch[1]);
  }
  if (segmentBodies.length === 0) {
    segmentBodies.push(trimmedXml);
  }

  const trkptRegex = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi;
  const eleRegex = /<ele\b[^>]*>([^<]+)<\/ele>/i;
  const timeRegex = /<time\b[^>]*>([^<]+)<\/time>/i;
  const hrRegex = /<(?:[a-z0-9_-]+:)?hr\b[^>]*>([^<]+)<\/(?:[a-z0-9_-]+:)?hr>/i;

  const rawPoints: GpsTrackPoint[] = [];
  let syntheticTimestampMs = Date.now();
  let hasRealTimestamps = false;

  segmentBodies.forEach((segBody, segIndex) => {
    trkptRegex.lastIndex = 0;
    let ptMatch: RegExpExecArray | null;
    let isFirstInNewSegment = segIndex > 0;

    while ((ptMatch = trkptRegex.exec(segBody)) !== null) {
      const attrs = parseAttributes(ptMatch[1] || '');
      if (attrs.lat === null || attrs.lng === null) continue;

      const inner = ptMatch[2] || '';
      const ele = extractTagNumber(inner, eleRegex);
      const hr = extractTagNumber(inner, hrRegex);
      const timeStr = extractTagText(inner, timeRegex);

      let timestampMs: number;
      if (timeStr) {
        const parsedMs = Date.parse(timeStr);
        if (Number.isFinite(parsedMs)) {
          timestampMs = parsedMs;
          hasRealTimestamps = true;
        } else {
          syntheticTimestampMs += 1000;
          timestampMs = syntheticTimestampMs;
        }
      } else {
        syntheticTimestampMs += 1000;
        timestampMs = syntheticTimestampMs;
      }

      rawPoints.push({
        lat: attrs.lat,
        lng: attrs.lng,
        timestampMs,
        altitudeM: ele,
        heartRateBpm: hr !== null && hr >= 30 && hr <= 250 ? hr : null,
        isGapStart: isFirstInNewSegment,
      });

      isFirstInNewSegment = false;
    }
  });

  if (rawPoints.length < 2) {
    throw new Error('O arquivo GPX não possui pontos suficientes de trajeto.');
  }

  // Aplica o mesmo filtro determinístico (anti-teleporte, micro-jitter, lacunas)
  const acceptedPoints: GpsTrackPoint[] = [];
  for (const candidate of rawPoints) {
    const prev = acceptedPoints.length > 0 ? acceptedPoints[acceptedPoints.length - 1] : null;
    const res = filterRawGpsPoint(prev, candidate, sportSlug);
    if (res.accepted && res.point) {
      acceptedPoints.push(res.point);
    }
  }

  if (acceptedPoints.length < 2) {
    throw new Error('Não foi possível extrair um trajeto válido deste arquivo GPX.');
  }

  const built = buildRouteSummaryAndStream({
    acceptedPoints,
    sportSlug,
    source: 'gpx_import',
  });
  const splits = buildSplitsFromGpsStream(built.streamPoints, 1000);

  const startedAtIso = hasRealTimestamps
    ? new Date(acceptedPoints[0].timestampMs).toISOString()
    : null;
  const endedAtIso = hasRealTimestamps
    ? new Date(acceptedPoints[acceptedPoints.length - 1].timestampMs).toISOString()
    : null;

  return {
    routeSummary: built.routeSummary,
    streamPoints: built.streamPoints,
    splits,
    avgHeartRate: built.avgHeartRate,
    maxHeartRate: built.maxHeartRate,
    startedAtIso,
    endedAtIso,
    ...(trackName ? { name: trackName } : {}),
  };
}
