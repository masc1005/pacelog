import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildPaceSegments,
  decodePolyline,
  trimRoutePrivacyMeters,
  type GpsLatLng,
  type GpsRouteStreamPoint,
  type GpsSportSlug,
} from '@pacelog/shared';
import { GpsRouteSvgPreview } from './GpsRouteSvgPreview';

export interface GpsRouteMapProps {
  encodedPolyline?: string | null;
  points?: ReadonlyArray<GpsLatLng>;
  streamPoints?: ReadonlyArray<GpsRouteStreamPoint>;
  sportSlug?: GpsSportSlug;
  colorMode?: 'standard' | 'pace';
  hideEndpoints200m?: boolean;
  livePosition?: GpsLatLng | null;
  isLive?: boolean;
  showKmPins?: boolean;
  height?: number;
  className?: string;
}

export interface GpsTileLayerConfig {
  url: string;
  subdomains?: string;
  attribution: string;
  useDarkCssFilter: boolean;
}

/**
 * Resolve o provedor de tiles do mapa:
 * - Com VITE_CARTO_API_KEY: usa CARTO Dark Matter autenticado com ?key=...
 * - Sem chave configurada: usa OpenStreetMap gratuito com filtro escuro apenas na camada de tiles.
 */
export function resolveGpsTileLayerConfig(cartoApiKey?: string | null): GpsTileLayerConfig {
  const key = (cartoApiKey ?? '').trim();
  if (key) {
    return {
      url: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`,
      subdomains: 'abcd',
      attribution: '© OpenStreetMap, © CARTO',
      useDarkCssFilter: false,
    };
  }
  return {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap',
    useDarkCssFilter: true,
  };
}

export const GpsRouteMap: React.FC<GpsRouteMapProps> = ({
  encodedPolyline,
  points,
  streamPoints,
  sportSlug = 'running',
  colorMode = 'standard',
  hideEndpoints200m = false,
  livePosition = null,
  isLive = false,
  showKmPins = true,
  height = 280,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);

  const tileConfig = useMemo(
    () => resolveGpsTileLayerConfig(import.meta.env.VITE_CARTO_API_KEY),
    []
  );

  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [tileFailed, setTileFailed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      setIsOffline(false);
      setTileFailed(false);
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const displayCoords = useMemo<GpsLatLng[]>(() => {
    const raw: GpsLatLng[] =
      points && points.length > 0
        ? points.slice()
        : streamPoints && streamPoints.length > 0
          ? streamPoints.map((p) => ({ lat: p.lat, lng: p.lng }))
          : encodedPolyline
            ? decodePolyline(encodedPolyline)
            : [];
    return hideEndpoints200m ? trimRoutePrivacyMeters(raw, 200) : raw;
  }, [encodedPolyline, hideEndpoints200m, points, streamPoints]);

  const effectiveStream = useMemo<GpsRouteStreamPoint[]>(() => {
    if (!streamPoints || streamPoints.length === 0) return [];
    return hideEndpoints200m ? trimRoutePrivacyMeters(streamPoints, 200) : streamPoints.slice();
  }, [hideEndpoints200m, streamPoints]);

  // Inicializa Leaflet apenas no navegador (evita crash em SSR)
  useEffect(() => {
    if (typeof window === 'undefined' || isOffline || tileFailed || !containerRef.current) {
      return;
    }

    let disposed = false;

    const init = async () => {
      try {
        const LModule = await import('leaflet');
        await import('leaflet/dist/leaflet.css');
        if (disposed || !containerRef.current) return;

        const L = (LModule as any).default ?? LModule;
        leafletRef.current = L;

        if (!mapInstanceRef.current) {
          const map = L.map(containerRef.current, {
            preferCanvas: true,
            zoomControl: false,
            attributionControl: false,
            dragging: true,
            scrollWheelZoom: false,
          });

          L.control.attribution({ prefix: false, position: 'bottomright' }).addTo(map);

          const tileLayer = L.tileLayer(tileConfig.url, {
            ...(tileConfig.subdomains ? { subdomains: tileConfig.subdomains } : {}),
            attribution: tileConfig.attribution,
            maxZoom: 19,
          });
          let tileErrors = 0;
          tileLayer.on('tileerror', () => {
            tileErrors += 1;
            if (tileErrors >= 6 && !isLive) {
              setTileFailed(true);
            }
          });
          tileLayer.addTo(map);

          layerGroupRef.current = L.layerGroup().addTo(map);
          mapInstanceRef.current = map;
        }

        const map = mapInstanceRef.current;
        const group = layerGroupRef.current;
        if (!map || !group) return;

        group.clearLayers();

        // Desenha traçado por ritmo ou padrão
        if (colorMode === 'pace' && effectiveStream.length >= 2) {
          const segments = buildPaceSegments(effectiveStream, sportSlug);
          for (const seg of segments) {
            if (seg.points.length < 2) continue;
            L.polyline(
              seg.points.map((p) => [p.lat, p.lng]),
              {
                color: seg.color,
                weight: seg.dashed ? 3 : 4.5,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: seg.dashed ? '6 8' : undefined,
              }
            ).addTo(group);
          }
        } else if (displayCoords.length >= 2) {
          L.polyline(
            displayCoords.map((p) => [p.lat, p.lng]),
            {
              color: '#00DFFC',
              weight: 4.5,
              opacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round',
            }
          ).addTo(group);
        }

        // Marcadores de início e fim
        if (displayCoords.length >= 1) {
          const start = displayCoords[0];
          L.circleMarker([start.lat, start.lng], {
            radius: 6,
            fillColor: '#34D399',
            color: '#070B11',
            weight: 2.5,
            fillOpacity: 1,
          }).addTo(group);
        }

        if (!isLive && displayCoords.length >= 2) {
          const end = displayCoords[displayCoords.length - 1];
          L.circleMarker([end.lat, end.lng], {
            radius: 6,
            fillColor: '#FF6B4A',
            color: '#070B11',
            weight: 2.5,
            fillOpacity: 1,
          }).addTo(group);
        }

        // Pinos de quilômetro a cada 1.000 m
        if (showKmPins && !isLive && effectiveStream.length >= 2) {
          let nextKm = 1000;
          for (const pt of effectiveStream) {
            if (pt.distanceM >= nextKm) {
              const kmLabel = Math.round(nextKm / 1000);
              const icon = L.divIcon({
                className: 'pacelog-km-pin',
                html: `<div style="background:#0E1520;border:1px solid rgba(255,255,255,0.22);color:#F1F5F9;font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;padding:1px 5px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.45);">${kmLabel} km</div>`,
                iconSize: [38, 18],
                iconAnchor: [19, 9],
              });
              L.marker([pt.lat, pt.lng], { icon, interactive: false }).addTo(group);
              nextKm += 1000;
            }
          }
        }

        // Posição atual ao vivo
        const focusLive = livePosition ?? (displayCoords.length > 0 ? displayCoords[displayCoords.length - 1] : null);
        if (isLive && focusLive) {
          L.circleMarker([focusLive.lat, focusLive.lng], {
            radius: 8,
            fillColor: '#C8FF47',
            color: '#070B11',
            weight: 3,
            fillOpacity: 1,
          }).addTo(group);
          map.setView([focusLive.lat, focusLive.lng], Math.max(map.getZoom() || 16, 16), {
            animate: true,
          });
        } else if (displayCoords.length >= 2) {
          const bounds = L.latLngBounds(displayCoords.map((p) => [p.lat, p.lng]));
          map.fitBounds(bounds, { padding: [26, 26], maxZoom: 17 });
        } else if (focusLive) {
          map.setView([focusLive.lat, focusLive.lng], 16);
        }

        map.invalidateSize();
      } catch {
        setTileFailed(true);
      }
    };

    void init();

    return () => {
      disposed = true;
    };
  }, [
    colorMode,
    displayCoords,
    effectiveStream,
    isLive,
    isOffline,
    livePosition,
    showKmPins,
    sportSlug,
    tileConfig,
    tileFailed,
  ]);

  // Limpa instância do mapa ao desmontar
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  if (typeof window === 'undefined' || isOffline || tileFailed) {
    return (
      <GpsRouteSvgPreview
        encodedPolyline={encodedPolyline}
        points={points}
        streamPoints={streamPoints}
        sportSlug={sportSlug}
        colorMode={colorMode}
        hideEndpoints200m={hideEndpoints200m}
        height={height}
        className={className}
        offlineHint={isOffline ? 'Modo offline' : null}
      />
    );
  }

  return (
    <div
      className={`pacelog-gps-map ${tileConfig.useDarkCssFilter ? 'pacelog-osm-dark-tiles ' : ''}relative overflow-hidden rounded-xl bg-[#070B11] border border-white/[0.06] ${className}`}
      style={{ height }}
      data-testid="gps-route-map"
    >
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
};
