import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bike,
  Footprints,
  Map as MapIcon,
  Moon,
  Pause,
  Play,
  Shield,
  Volume2,
  VolumeX,
  Watch,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import {
  type GpsRouteStreamPoint,
  type GpsRouteSummary,
  type GpsSportSlug,
  type ParsedGpxResult,
  type RunningSplit,
} from '@pacelog/shared';
import { apiClient, ApiError } from '../../../lib/api';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { useSyncQueue } from '../../../pwa/hooks/useSyncQueue';
import { invalidateFrontendRankingCache } from '../../ranking/hooks/useRankingSummary';
import { emitBossDefeatedEvent } from '../../ranking/components/BossDefeatedModal';
import { invalidateSwrByPrefix } from '../../../lib/swrCache';
import { RpeSelector } from '../../../components/ui/RpeSelector';
import { RunningSplitsCard } from '../../../components/sessions/RunningSplitsCard';
import { GearPicker } from '../../../components/gear/GearPicker';
import { useLiveGpsTracker, type FinishedGpsRecording } from '../hooks/useLiveGpsTracker';
import { GpsRouteMap } from '../components/GpsRouteMap';
import { GpsOledOverlay } from '../components/GpsOledOverlay';
import { GpsElevationPaceChart } from '../components/GpsElevationPaceChart';
import { ImportGpxSheet } from '../components/ImportGpxSheet';

const HOLD_FINISH_MS = 1400;
const IPHONE_TIP_DISMISSED_KEY = 'pacelog_gps_iphone_tip_dismissed';

interface ReviewDraft {
  sportSlug: GpsSportSlug;
  startedAtIso: string;
  endedAtIso: string;
  routeSummary: GpsRouteSummary;
  streamPoints: GpsRouteStreamPoint[];
  splits: RunningSplit[];
  movingDurationSeconds: number;
  elapsedDurationSeconds: number;
  totalDistanceMeters: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatPaceFromSpeed(speedMs: number | null): string {
  if (!speedMs || !Number.isFinite(speedMs) || speedMs < 0.4) return '--:--';
  const secPerKm = Math.round(1000 / speedMs);
  if (secPerKm > 1800) return '--:--';
  const m = Math.floor(secPerKm / 60);
  const s = secPerKm % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSpeedKmh(speedMs: number | null): string {
  if (!speedMs || !Number.isFinite(speedMs) || speedMs < 0.1) return '0,0';
  return (speedMs * 3.6).toFixed(1).replace('.', ',');
}

function blurActiveElementSafely() {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export const LiveGpsTrackerPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const { enqueue } = useSyncQueue();

  const initialSport: GpsSportSlug =
    searchParams.get('sport') === 'cycling' ? 'cycling' : 'running';

  const [sportSlug, setSportSlug] = useState<GpsSportSlug>(initialSport);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState(true);
  const [audioSplitsEnabled, setAudioSplitsEnabled] = useState(true);
  const [liveTab, setLiveTab] = useState<'metrics' | 'map'>('metrics');
  const [oledOpen, setOledOpen] = useState(false);
  const [showImportGpx, setShowImportGpx] = useState(
    () => searchParams.get('importGpx') === '1'
  );
  const [iphoneTipDismissed, setIphoneTipDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(IPHONE_TIP_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Estado da etapa de revisão / finalização
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null);
  const [reviewMapMode, setReviewMapMode] = useState<'standard' | 'pace'>('pace');
  const [hideEndpoints200m, setHideEndpoints200m] = useState(false);
  const [rpe, setRpe] = useState<number>(6);
  const [notes, setNotes] = useState('');
  const [gearId, setGearId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Hold-to-finish (1,4s)
  const [holdProgress, setHoldProgress] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);

  const tracker = useLiveGpsTracker({
    userId: user?.id ?? null,
    sportSlug,
    autoPauseEnabled,
    audioSplitsEnabled,
  });

  const isLive = tracker.recordingStatus !== 'idle';

  const handleDismissIphoneTip = () => {
    setIphoneTipDismissed(true);
    try {
      window.localStorage.setItem(IPHONE_TIP_DISMISSED_KEY, '1');
    } catch {
      // Silencioso
    }
  };

  const handleSwitchToManual = () => {
    navigate('/sessions/new', { state: { sportKey: sportSlug } });
  };

  const handleFinishConfirmed = async () => {
    blurActiveElementSafely();
    setOledOpen(false);
    const finished: FinishedGpsRecording = await tracker.finishRecording();
    setReviewDraft({
      sportSlug: finished.sportSlug,
      startedAtIso: finished.startedAtIso,
      endedAtIso: finished.endedAtIso,
      routeSummary: finished.routeSummary,
      streamPoints: finished.streamPoints,
      splits: finished.splits,
      movingDurationSeconds: finished.movingDurationSeconds,
      elapsedDurationSeconds: finished.elapsedDurationSeconds,
      totalDistanceMeters: finished.totalDistanceMeters,
    });
  };

  const cancelHoldFinish = () => {
    holdStartRef.current = null;
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setHoldProgress(0);
  };

  const startHoldFinish = () => {
    if (holdStartRef.current !== null) return;
    holdStartRef.current = performance.now();

    const step = (now: number) => {
      if (holdStartRef.current === null) return;
      const ratio = Math.min(1, (now - holdStartRef.current) / HOLD_FINISH_MS);
      setHoldProgress(ratio);
      if (ratio >= 1) {
        cancelHoldFinish();
        void handleFinishConfirmed();
        return;
      }
      holdRafRef.current = window.requestAnimationFrame(step);
    };

    holdRafRef.current = window.requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) {
        window.cancelAnimationFrame(holdRafRef.current);
      }
    };
  }, []);

  const handleGpxImported = (parsed: ParsedGpxResult) => {
    setShowImportGpx(false);
    const nowIso = new Date().toISOString();
    setReviewDraft({
      sportSlug,
      startedAtIso: parsed.startedAtIso ?? nowIso,
      endedAtIso: parsed.endedAtIso ?? nowIso,
      routeSummary: parsed.routeSummary,
      streamPoints: parsed.streamPoints,
      splits: parsed.splits,
      movingDurationSeconds: parsed.routeSummary.movingDurationSeconds,
      elapsedDurationSeconds: parsed.routeSummary.elapsedDurationSeconds,
      totalDistanceMeters: parsed.routeSummary.totalDistanceMeters,
      avgHeartRate: parsed.avgHeartRate,
      maxHeartRate: parsed.maxHeartRate,
    });
  };

  const handleSaveSession = async () => {
    if (!reviewDraft || isSaving) return;
    blurActiveElementSafely();
    setIsSaving(true);

    try {
      const durationSeconds = Math.max(60, reviewDraft.movingDurationSeconds);
      const distanceMeters = Math.max(10, Math.round(reviewDraft.totalDistanceMeters));
      const distanceKm = Math.round((distanceMeters / 1000) * 100) / 100;
      const paceSecondsPerKm =
        distanceKm > 0 ? Math.round(durationSeconds / distanceKm) : undefined;
      const avgSpeedKmh =
        distanceKm > 0 && durationSeconds > 0
          ? Math.round((distanceKm / (durationSeconds / 3600)) * 10) / 10
          : undefined;

      const metrics: Record<string, any> =
        reviewDraft.sportSlug === 'cycling'
          ? {
              cyclingType: 'road',
              distanceKm: Math.max(0.05, distanceKm),
              durationSeconds,
              averageSpeedKmh: avgSpeedKmh,
              paceSecondsPerKm,
              elevationGainMeters: reviewDraft.routeSummary.elevationGainMeters,
              ...(reviewDraft.avgHeartRate ? { averageHeartRate: reviewDraft.avgHeartRate } : {}),
              ...(reviewDraft.maxHeartRate ? { maxHeartRate: reviewDraft.maxHeartRate } : {}),
              ...(reviewDraft.splits.length > 0 ? { splits: reviewDraft.splits } : {}),
              ...(gearId ? { gearId } : {}),
            }
          : {
              distanceMeters,
              distanceKm: Math.max(0.05, distanceKm),
              durationSeconds,
              paceSecondsPerKm,
              elevationGainMeters: reviewDraft.routeSummary.elevationGainMeters,
              surface: 'road',
              runningType: 'base',
              ...(reviewDraft.avgHeartRate ? { avgHeartRate: reviewDraft.avgHeartRate } : {}),
              ...(reviewDraft.maxHeartRate ? { maxHeartRate: reviewDraft.maxHeartRate } : {}),
              ...(reviewDraft.splits.length > 0 ? { splits: reviewDraft.splits } : {}),
              ...(gearId ? { gearId } : {}),
            };

      const clientUuid = crypto.randomUUID();
      const payload = {
        clientUuid,
        sportKey: reviewDraft.sportSlug,
        startedAt: reviewDraft.startedAtIso,
        endedAt: reviewDraft.endedAtIso,
        durationSeconds,
        rpe,
        notes: notes.trim() || undefined,
        metrics,
        routeSummary: reviewDraft.routeSummary,
        routeData: {
          summary: reviewDraft.routeSummary,
          stream: reviewDraft.streamPoints,
        },
      };

      try {
        const created = await apiClient<any>('/api/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        invalidateFrontendRankingCache();
        invalidateSwrByPrefix('progress:');
        invalidateSwrByPrefix('home:');
        invalidateSwrByPrefix('sessions:');
        if (created?.bossDefeatedEvent) {
          emitBossDefeatedEvent(created.bossDefeatedEvent);
        }
        addToast('Treino salvo com sucesso!', 'success');
        if (created?.id) {
          navigate(`/sessions/${created.id}`, { replace: true });
        } else {
          navigate('/', { replace: true });
        }
      } catch (networkErr) {
        const isNetworkError = networkErr instanceof ApiError && networkErr.status === 0;
        if (isNetworkError && user) {
          await enqueue('create_session', payload as Record<string, unknown>, {
            clientUuid,
            entityTable: 'sessions',
            apiEndpoint: '/api/sessions',
            method: 'POST',
          });
          addToast('Treino salvo offline. Será sincronizado quando a conexão voltar.', 'info');
          navigate('/', { replace: true });
        } else {
          const msg =
            networkErr instanceof ApiError
              ? networkErr.message || networkErr.code
              : 'Erro ao salvar treino.';
          addToast(msg, 'error');
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const livePrimaryMetricLabel = useMemo(() => {
    if (sportSlug === 'cycling') {
      return `${formatSpeedKmh(tracker.avgSpeedMs)} km/h`;
    }
    return `${formatPaceFromSpeed(tracker.avgSpeedMs)}/km`;
  }, [sportSlug, tracker.avgSpeedMs]);

  const liveCurrentMetricLabel = useMemo(() => {
    if (sportSlug === 'cycling') {
      return `${formatSpeedKmh(tracker.currentSpeedMs)} km/h`;
    }
    return `${formatPaceFromSpeed(tracker.currentSpeedMs)}/km`;
  }, [sportSlug, tracker.currentSpeedMs]);

  // ========================================================
  // TELA 3: RESUMO DO TREINO & ESFORÇO (RPE)
  // ========================================================
  if (reviewDraft) {
    const durationMin = Math.max(1, Math.round(reviewDraft.movingDurationSeconds / 60));
    const srpeLoad = Math.round(durationMin * rpe);
    const distKm = reviewDraft.totalDistanceMeters / 1000;
    const avgPaceLabel =
      reviewDraft.sportSlug === 'cycling'
        ? `${formatSpeedKmh(reviewDraft.routeSummary.avgSpeedMs ?? null)} km/h`
        : `${formatPaceFromSpeed(reviewDraft.routeSummary.avgSpeedMs ?? null)} /km`;

    return (
      <div className="min-h-dvh bg-[#070B11] text-[#F1F5F9] px-4 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(2.5rem,env(safe-area-inset-bottom,0px))]">
        <div className="max-w-2xl mx-auto flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div>
              <h1 className="font-sans text-xl font-bold text-[#F1F5F9]">Resumo do Treino</h1>
              <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
                {reviewDraft.sportSlug === 'cycling' ? 'Ciclismo' : 'Corrida'} •{' '}
                {distKm.toFixed(2).replace('.', ',')} km
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewDraft(null)}
              className="px-3 py-1.5 rounded-lg bg-[#0E1520] border border-white/[0.06] font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
            >
              Descartar
            </button>
          </div>

          {/* KPIs principais */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Distância</span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#F1F5F9]">
                {distKm.toFixed(2).replace('.', ',')} km
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Tempo</span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#F1F5F9]">
                {formatClock(reviewDraft.movingDurationSeconds)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">
                {reviewDraft.sportSlug === 'cycling' ? 'Vel. Média' : 'Ritmo Médio'}
              </span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#00DFFC]">
                {avgPaceLabel}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <span className="block font-mono text-[10px] text-[#94A3B8] uppercase">Elevação</span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#34D399]">
                +{reviewDraft.routeSummary.elevationGainMeters} m
              </span>
            </div>
          </div>

          {/* Card Trajeto */}
          <div className="p-4 rounded-2xl bg-[#151E2C] border border-white/[0.06] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">Trajeto</h2>
                {hideEndpoints200m && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#34D399]/15 border border-[#34D399]/30 font-mono text-[10px] font-bold text-[#34D399]">
                    🛡 INÍCIO E FIM OCULTOS
                  </span>
                )}
              </div>

              <div className="inline-flex p-0.5 rounded-lg bg-[#0E1520] border border-white/[0.06]">
                {(
                  [
                    { id: 'standard', label: 'Padrão' },
                    { id: 'pace', label: 'Ritmo' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setReviewMapMode(mode.id)}
                    className={clsx(
                      'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold cursor-pointer transition-colors',
                      reviewMapMode === mode.id
                        ? 'bg-[#151E2C] text-[#F1F5F9]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {reviewMapMode === 'pace' && (
              <div className="flex items-center gap-3 font-mono text-[10px] text-[#94A3B8]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0088A8]" /> Leve
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#00DFFC]" /> Médio
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#C8FF47]" /> Forte
                </span>
              </div>
            )}

            <GpsRouteMap
              encodedPolyline={reviewDraft.routeSummary.encodedPolyline}
              streamPoints={reviewDraft.streamPoints}
              sportSlug={reviewDraft.sportSlug}
              colorMode={reviewMapMode}
              hideEndpoints200m={hideEndpoints200m}
              height={240}
            />

            <button
              type="button"
              role="switch"
              aria-checked={hideEndpoints200m}
              onClick={() => setHideEndpoints200m((prev) => !prev)}
              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0E1520] border border-white/[0.06] text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-sans text-xs text-[#CBD5E1]">
                <Shield className="h-4 w-4 text-[#34D399] shrink-0" />
                Proteger início e fim do trajeto (200 m)
              </span>
              <span
                className={clsx(
                  'w-9 h-5 rounded-full transition-colors relative shrink-0',
                  hideEndpoints200m ? 'bg-[#34D399]' : 'bg-[#1E293B]'
                )}
              >
                <span
                  className={clsx(
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all',
                    hideEndpoints200m ? 'left-4.5' : 'left-0.5'
                  )}
                />
              </span>
            </button>
          </div>

          {/* Gráfico Elevação × Ritmo */}
          {reviewDraft.streamPoints.length >= 2 && (
            <div className="p-4 rounded-2xl bg-[#151E2C] border border-white/[0.06] flex flex-col gap-3">
              <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">
                {reviewDraft.sportSlug === 'cycling'
                  ? 'Elevação × Velocidade'
                  : 'Elevação × Ritmo'}
              </h2>
              <GpsElevationPaceChart
                streamPoints={reviewDraft.streamPoints}
                sportSlug={reviewDraft.sportSlug}
              />
            </div>
          )}

          {/* Parciais por km */}
          {reviewDraft.splits.length > 0 && (
            <RunningSplitsCard
              splits={reviewDraft.splits}
              sessionDistanceMeters={reviewDraft.totalDistanceMeters}
              sessionDurationSeconds={reviewDraft.movingDurationSeconds}
            />
          )}

          {/* Etapa final de Esforço (RPE) */}
          <div className="p-5 rounded-2xl bg-[#151E2C] border border-white/[0.06] flex flex-col gap-4">
            <div>
              <h2 className="font-sans text-base font-bold text-[#F1F5F9]">
                Como foi o esforço? (RPE)
              </h2>
              <p className="font-sans text-xs text-[#94A3B8] mt-1">
                {reviewDraft.sportSlug === 'cycling'
                  ? 'Avalie a intensidade percebida do pedal para registrar sua carga.'
                  : 'Avalie a intensidade percebida da corrida para registrar sua carga.'}
              </p>
            </div>

            <RpeSelector
              rpe={rpe}
              onChangeRpe={setRpe}
              durationMinutes={durationMin}
              sportSlug={reviewDraft.sportSlug}
              notes={notes}
              onChangeNotes={setNotes}
              notesPlaceholder="Sensação nas pernas, vento, terreno ou ritmo..."
            />

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <div>
                <span className="block font-sans text-xs font-semibold text-[#F1F5F9]">
                  Carga do Treino
                </span>
                <span className="font-mono text-[11px] text-[#94A3B8]">
                  sRPE • {durationMin} min × RPE {rpe}
                </span>
              </div>
              <span className="font-mono tabular-nums text-lg font-bold text-[#C8FF47]">
                {srpeLoad} AU
              </span>
            </div>

            <GearPicker
              categories={reviewDraft.sportSlug === 'cycling' ? ['bike'] : ['running_shoe']}
              value={gearId}
              onChange={setGearId}
              label={reviewDraft.sportSlug === 'cycling' ? 'Bicicleta Usada' : 'Tênis Usado'}
            />

            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSaveSession()}
              className="w-full py-3.5 px-4 rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] text-[#070B11] font-sans text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'Salvando…' : 'Salvar Treino'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ========================================================
  // TELA 2: GRAVAÇÃO AO VIVO (MAPA | MÉTRICAS + MODO OLED)
  // ========================================================
  if (isLive) {
    const statusBadge =
      tracker.recordingStatus === 'auto_paused'
        ? { label: 'PAUSA AUTO', cls: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35' }
        : tracker.recordingStatus === 'paused'
          ? { label: 'PAUSADO', cls: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35' }
          : { label: '● AO VIVO', cls: 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/35' };

    return (
      <div className="min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col justify-between px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
        <div className="max-w-xl w-full mx-auto flex flex-col gap-4 flex-1">
          {/* Barra superior de status ao vivo */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span
                className={clsx(
                  'px-2.5 py-1 rounded-full border font-mono text-[11px] font-bold tracking-wider',
                  statusBadge.cls
                )}
              >
                {statusBadge.label}
              </span>
              {tracker.isScreenAwake && (
                <span className="px-2 py-1 rounded-full bg-[#0E1520] border border-white/[0.06] font-mono text-[10px] text-[#94A3B8]">
                  TELA ATIVA
                </span>
              )}
              {tracker.reconnectedNotice && (
                <span className="px-2 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/35 font-mono text-[10px] text-[#F59E0B]">
                  SINAL RECONECTADO
                </span>
              )}
            </div>

            <div className="inline-flex p-0.5 rounded-xl bg-[#0E1520] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setLiveTab('map')}
                className={clsx(
                  'px-3 py-1.5 rounded-lg font-sans text-xs font-semibold cursor-pointer transition-colors',
                  liveTab === 'map'
                    ? 'bg-[#151E2C] text-[#F1F5F9]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                )}
              >
                Mapa
              </button>
              <button
                type="button"
                onClick={() => setLiveTab('metrics')}
                className={clsx(
                  'px-3 py-1.5 rounded-lg font-sans text-xs font-semibold cursor-pointer transition-colors',
                  liveTab === 'metrics'
                    ? 'bg-[#151E2C] text-[#F1F5F9]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                )}
              >
                Métricas
              </button>
            </div>
          </div>

          {/* Conteúdo: Mapa ou Métricas */}
          {liveTab === 'map' ? (
            <div className="flex flex-col gap-3 flex-1">
              <GpsRouteMap
                points={tracker.points}
                livePosition={tracker.currentPosition}
                sportSlug={sportSlug}
                isLive
                showKmPins={false}
                height={340}
              />

              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] text-center">
                  <span className="block font-sans text-[11px] text-[#94A3B8]">Distância</span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#F1F5F9]">
                    {(tracker.totalDistanceMeters / 1000).toFixed(2).replace('.', ',')} km
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] text-center">
                  <span className="block font-sans text-[11px] text-[#94A3B8]">Tempo</span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#F1F5F9]">
                    {formatClock(tracker.movingDurationSeconds)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] text-center">
                  <span className="block font-sans text-[11px] text-[#94A3B8]">
                    {sportSlug === 'cycling' ? 'Vel. Média' : 'Ritmo Médio'}
                  </span>
                  <span className="font-mono tabular-nums text-base font-bold text-[#00DFFC]">
                    {livePrimaryMetricLabel}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-center gap-5 flex-1 py-4">
              <div className="flex flex-col items-center text-center gap-1">
                <span className="font-sans text-xs uppercase tracking-widest text-[#94A3B8]">
                  Distância
                </span>
                <div className="font-mono tabular-nums text-6xl sm:text-7xl font-bold tracking-tight text-[#F1F5F9]">
                  {(tracker.totalDistanceMeters / 1000).toFixed(2).replace('.', ',')}
                  <span className="text-xl font-normal text-[#94A3B8] ml-2">km</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-1">
                  <span className="font-sans text-xs text-[#94A3B8]">Tempo</span>
                  <span className="font-mono tabular-nums text-2xl font-bold text-[#F1F5F9]">
                    {formatClock(tracker.movingDurationSeconds)}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-1">
                  <span className="font-sans text-xs text-[#94A3B8]">
                    {sportSlug === 'cycling' ? 'Vel. Atual' : 'Ritmo Atual'}
                  </span>
                  <span className="font-mono tabular-nums text-2xl font-bold text-[#00DFFC]">
                    {liveCurrentMetricLabel}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-1">
                  <span className="font-sans text-xs text-[#94A3B8]">
                    {sportSlug === 'cycling' ? 'Vel. Média' : 'Ritmo Médio'}
                  </span>
                  <span className="font-mono tabular-nums text-2xl font-bold text-[#F1F5F9]">
                    {livePrimaryMetricLabel}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-1">
                  <span className="font-sans text-xs text-[#94A3B8]">Elevação</span>
                  <span className="font-mono tabular-nums text-2xl font-bold text-[#34D399]">
                    +{tracker.elevationGainMeters} m
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Controles inferiores Ao Vivo */}
        <div className="max-w-xl w-full mx-auto pt-4 flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Ativar Modo OLED"
            onClick={() => setOledOpen(true)}
            className="h-14 w-14 shrink-0 rounded-2xl bg-[#151E2C] border border-white/[0.08] flex items-center justify-center text-[#CBD5E1] hover:text-[#F1F5F9] cursor-pointer"
          >
            <Moon className="h-5 w-5" />
          </button>

          {tracker.recordingStatus === 'paused' ? (
            <button
              type="button"
              onClick={tracker.resumeRecording}
              className="flex-1 h-14 rounded-2xl bg-[#C8FF47] text-[#070B11] font-sans text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Retomar
            </button>
          ) : (
            <button
              type="button"
              onClick={tracker.pauseRecording}
              className="flex-1 h-14 rounded-2xl bg-[#151E2C] border border-white/[0.08] text-[#F1F5F9] font-sans text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Pause className="h-4 w-4" />
              Pausar
            </button>
          )}

          <button
            type="button"
            onPointerDown={startHoldFinish}
            onPointerUp={cancelHoldFinish}
            onPointerLeave={cancelHoldFinish}
            onPointerCancel={cancelHoldFinish}
            className="relative flex-1 h-14 rounded-2xl bg-[#FF6B4A]/15 border border-[#FF6B4A]/45 text-[#FF6B4A] font-mono text-xs font-bold tracking-wider overflow-hidden select-none touch-none cursor-pointer"
          >
            <div
              className="absolute inset-y-0 left-0 bg-[#FF6B4A]/35 pointer-events-none"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
            <span className="relative z-10">SEGURE P/ ENCERRAR</span>
          </button>
        </div>

        <GpsOledOverlay
          isOpen={oledOpen}
          sportSlug={sportSlug}
          movingDurationSeconds={tracker.movingDurationSeconds}
          totalDistanceMeters={tracker.totalDistanceMeters}
          primaryPaceOrSpeedLabel={livePrimaryMetricLabel}
          onUnlock={() => setOledOpen(false)}
        />
      </div>
    );
  }

  // ========================================================
  // TELA 1: PRÉ-INÍCIO (GRAVAR COM GPS | REGISTRO MANUAL)
  // ========================================================
  const gpsStatusBadge =
    tracker.signalStatus === 'ready'
      ? {
          text: tracker.accuracyMeters ? `GPS ±${tracker.accuracyMeters}m` : 'GPS PRONTO',
          cls: 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/35',
        }
      : tracker.signalStatus === 'denied'
        ? {
            text: 'PERMISSÃO DE GPS NECESSÁRIA',
            cls: 'bg-[#FF6B4A]/15 text-[#FF6B4A] border-[#FF6B4A]/35',
          }
        : tracker.signalStatus === 'weak'
          ? {
              text: tracker.accuracyMeters ? `GPS ±${tracker.accuracyMeters}m` : 'SINAL FRACO',
              cls: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35',
            }
          : {
              text: 'BUSCANDO GPS…',
              cls: 'bg-[#0E1520] text-[#94A3B8] border-white/[0.08]',
            };

  return (
    <div className="min-h-dvh bg-[#070B11] text-[#F1F5F9] px-4 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(2.5rem,env(safe-area-inset-bottom,0px))]">
      <div className="max-w-xl mx-auto flex flex-col gap-5">
        {/* Cabeçalho Pré-Início */}
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Voltar"
              className="w-9 h-9 rounded-xl bg-[#0E1520] border border-white/[0.06] flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="font-sans text-xl font-bold text-[#F1F5F9]">Novo Treino</h1>
              <p className="font-mono text-xs text-[#94A3B8]">
                {sportSlug === 'cycling' ? 'Ciclismo' : 'Corrida'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={clsx(
                'px-2.5 py-1 rounded-full border font-mono text-[10px] font-bold',
                gpsStatusBadge.cls
              )}
            >
              {gpsStatusBadge.text}
            </span>
          </div>
        </div>

        {/* Banner de recuperação de treino interrompido */}
        {tracker.recoverableDraft && (
          <div className="p-4 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex flex-col gap-3">
            <div>
              <p className="font-sans text-sm font-semibold text-[#F1F5F9]">
                Treino em andamento encontrado
              </p>
              <p className="font-sans text-xs text-[#CBD5E1] mt-0.5">
                Você tinha uma gravação ativa de{' '}
                {tracker.recoverableDraft.sportSlug === 'cycling' ? 'Ciclismo' : 'Corrida'}. Deseja retomar de onde parou?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSportSlug(tracker.recoverableDraft!.sportSlug);
                  tracker.resumeFromDraft(tracker.recoverableDraft!);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#C8FF47] text-[#070B11] font-sans text-xs font-bold cursor-pointer"
              >
                Retomar treino
              </button>
              <button
                type="button"
                onClick={() => void tracker.discardDraft()}
                className="py-2.5 px-3 rounded-xl bg-[#0E1520] border border-white/[0.08] text-[#94A3B8] font-sans text-xs font-semibold cursor-pointer"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* Seletor de Modalidade: Corrida | Ciclismo */}
        <div
          role="group"
          aria-label="Modalidade"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#0E1520] border border-white/[0.06]"
        >
          <button
            type="button"
            aria-pressed={sportSlug === 'running'}
            onClick={() => setSportSlug('running')}
            className={clsx(
              'py-2.5 px-3 rounded-xl font-sans text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer',
              sportSlug === 'running'
                ? 'bg-[#151E2C] text-[#F1F5F9] ring-1 ring-[#00DFFC]/40'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            )}
          >
            <Footprints className="h-4 w-4 text-[#00DFFC]" />
            Corrida
          </button>
          <button
            type="button"
            aria-pressed={sportSlug === 'cycling'}
            onClick={() => setSportSlug('cycling')}
            className={clsx(
              'py-2.5 px-3 rounded-xl font-sans text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer',
              sportSlug === 'cycling'
                ? 'bg-[#151E2C] text-[#F1F5F9] ring-1 ring-[#34D399]/40'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            )}
          >
            <Bike className="h-4 w-4 text-[#34D399]" />
            Ciclismo
          </button>
        </div>

        {/* Seletor de Modo: Gravar com GPS vs Registro Manual */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3.5 rounded-2xl bg-[#151E2C] border border-[#C8FF47]/40 text-left">
            <div className="flex items-center gap-2 text-[#C8FF47] font-sans text-sm font-bold">
              <MapIcon className="h-4 w-4 shrink-0" />
              <span>Gravar com GPS</span>
            </div>
            <p className="font-sans text-xs text-[#94A3B8] mt-1">
              Mapa ao vivo e parciais
            </p>
          </div>

          <button
            type="button"
            onClick={handleSwitchToManual}
            className="p-3.5 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] text-left transition-colors cursor-pointer"
          >
            <div className="font-sans text-sm font-semibold text-[#F1F5F9]">
              Registro Manual
            </div>
            <p className="font-sans text-xs text-[#94A3B8] mt-1">
              Esteira, indoor ou pós-treino
            </p>
          </button>
        </div>

        {/* Status de Tela Sempre Ativa + Opções Pré-Início */}
        <div className="p-4 rounded-2xl bg-[#151E2C] border border-white/[0.06] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
              Preferências do trajeto
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#0E1520] border border-white/[0.06] font-mono text-[10px] text-[#34D399]">
              TELA SEMPRE ATIVA
            </span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoPauseEnabled}
            onClick={() => setAutoPauseEnabled((prev) => !prev)}
            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] text-left cursor-pointer"
          >
            <div>
              <span className="block font-sans text-sm font-semibold text-[#F1F5F9]">
                Pausa automática
              </span>
              <span className="font-sans text-xs text-[#94A3B8]">
                {autoPauseEnabled ? 'Ao parar no trajeto' : 'Desativada'}
              </span>
            </div>
            <span
              className={clsx(
                'w-10 h-5 rounded-full transition-colors relative shrink-0',
                autoPauseEnabled ? 'bg-[#34D399]' : 'bg-[#1E293B]'
              )}
            >
              <span
                className={clsx(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all',
                  autoPauseEnabled ? 'left-5' : 'left-0.5'
                )}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={audioSplitsEnabled}
            onClick={() => setAudioSplitsEnabled((prev) => !prev)}
            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0E1520] border border-white/[0.06] text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              {audioSplitsEnabled ? (
                <Volume2 className="h-4 w-4 text-[#00DFFC] shrink-0" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#64748B] shrink-0" />
              )}
              <div>
                <span className="block font-sans text-sm font-semibold text-[#F1F5F9]">
                  Avisos por km
                </span>
                <span className="font-sans text-xs text-[#94A3B8]">
                  {audioSplitsEnabled ? 'Áudio ativado' : 'Silencioso'}
                </span>
              </div>
            </div>
            <span
              className={clsx(
                'w-10 h-5 rounded-full transition-colors relative shrink-0',
                audioSplitsEnabled ? 'bg-[#34D399]' : 'bg-[#1E293B]'
              )}
            >
              <span
                className={clsx(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all',
                  audioSplitsEnabled ? 'left-5' : 'left-0.5'
                )}
              />
            </span>
          </button>
        </div>

        {/* Dica iPhone dispensável */}
        {!iphoneTipDismissed && (
          <div className="p-4 rounded-2xl bg-[#0E1520] border border-white/[0.06] flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                📱 Para gravar no bolso (iPhone):
              </span>
              <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
                Após iniciar, ative o Modo OLED e aperte 3× o botão lateral (Acesso Guiado) para economizar bateria e evitar toques acidentais.
              </p>
            </div>
            <button
              type="button"
              aria-label="Dispensar dica"
              onClick={handleDismissIphoneTip}
              className="p-1 rounded-lg text-[#64748B] hover:text-[#F1F5F9] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* CTA Principal Pré-Início */}
        <button
          type="button"
          onClick={tracker.startRecording}
          className="w-full py-4 px-5 rounded-2xl bg-[#C8FF47] hover:bg-[#d4ff6b] text-[#070B11] font-sans text-base font-bold shadow-[0_6px_24px_rgba(200,255,71,0.2)] transition-all active:scale-[0.99] cursor-pointer"
        >
          {sportSlug === 'cycling' ? 'Iniciar Pedal' : 'Iniciar Corrida'}
        </button>

        {/* Atalho GPX */}
        <button
          type="button"
          onClick={() => setShowImportGpx(true)}
          className="w-full py-3 px-4 rounded-xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] font-sans text-xs text-[#CBD5E1] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Watch className="h-4 w-4 text-[#00DFFC]" />
          <span>Treinou no relógio?</span>
          <span className="font-semibold text-[#00DFFC]">Importar .GPX</span>
        </button>

        <ImportGpxSheet
          isOpen={showImportGpx}
          sportSlug={sportSlug}
          onClose={() => setShowImportGpx(false)}
          onImport={handleGpxImported}
        />
      </div>
    </div>
  );
};
