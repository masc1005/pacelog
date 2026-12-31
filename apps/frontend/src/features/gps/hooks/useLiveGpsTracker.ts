import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildRouteSummaryAndStream,
  buildSplitsFromGpsStream,
  computeElevationMetrics,
  filterRawGpsPoint,
  haversineDistanceMeters,
  type GpsRouteStreamPoint,
  type GpsRouteSummary,
  type GpsSportSlug,
  type GpsTrackPoint,
  type RunningSplit,
} from '@pacelog/shared';
import {
  dbClearActiveGpsSession,
  dbGetActiveGpsSession,
  dbSaveActiveGpsSession,
  type ActiveGpsSessionDraft,
} from '../../../pwa/services/indexedDb.service';

export type GpsSignalStatus = 'searching' | 'ready' | 'weak' | 'denied' | 'unsupported';
export type GpsRecordingStatus = 'idle' | 'recording' | 'paused' | 'auto_paused';

export interface FinishedGpsRecording {
  sportSlug: GpsSportSlug;
  startedAtIso: string;
  endedAtIso: string;
  routeSummary: GpsRouteSummary;
  streamPoints: GpsRouteStreamPoint[];
  splits: RunningSplit[];
  movingDurationSeconds: number;
  elapsedDurationSeconds: number;
  totalDistanceMeters: number;
}

interface UseLiveGpsTrackerOptions {
  userId: string | null;
  sportSlug: GpsSportSlug;
  autoPauseEnabled: boolean;
  audioSplitsEnabled: boolean;
}

function speakKmSplitPtBr(km: number, splitDurationSec: number, sportSlug: GpsSportSlug): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const mins = Math.floor(splitDurationSec / 60);
    const secs = Math.round(splitDurationSec % 60);
    const text =
      sportSlug === 'cycling'
        ? `Quilômetro ${km} concluído. Velocidade média ${(3600 / Math.max(1, splitDurationSec)).toFixed(1).replace('.', ',')} quilômetros por hora.`
        : `Quilômetro ${km} concluído. Ritmo ${mins} minutos e ${secs} segundos.`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.02;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  } catch {
    // Silencioso se o navegador bloquear síntese de fala
  }
}

export function useLiveGpsTracker({
  userId,
  sportSlug,
  autoPauseEnabled,
  audioSplitsEnabled,
}: UseLiveGpsTrackerOptions) {
  const [recordingStatus, setRecordingStatus] = useState<GpsRecordingStatus>('idle');
  const [signalStatus, setSignalStatus] = useState<GpsSignalStatus>('searching');
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [isScreenAwake, setIsScreenAwake] = useState(false);
  const [reconnectedNotice, setReconnectedNotice] = useState(false);
  const [points, setPoints] = useState<GpsTrackPoint[]>([]);
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [totalDistanceMeters, setTotalDistanceMeters] = useState(0);
  const [movingDurationSeconds, setMovingDurationSeconds] = useState(0);
  const [elapsedDurationSeconds, setElapsedDurationSeconds] = useState(0);
  const [currentSpeedMs, setCurrentSpeedMs] = useState<number | null>(null);
  const [elevationGainMeters, setElevationGainMeters] = useState(0);
  const [recoverableDraft, setRecoverableDraft] = useState<ActiveGpsSessionDraft | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<any>(null);
  const pointsRef = useRef<GpsTrackPoint[]>([]);
  const totalDistanceRef = useRef(0);
  const startedAtMsRef = useRef<number | null>(null);
  const accumulatedPausedMsRef = useRef(0);
  const pausedAtMsRef = useRef<number | null>(null);
  const autoPauseSinceMsRef = useRef<number | null>(null);
  const lowSpeedSinceMsRef = useRef<number | null>(null);
  const recordingStatusRef = useRef<GpsRecordingStatus>('idle');
  const lastAnnouncedKmRef = useRef(0);
  const lastKmBoundaryTimeMsRef = useRef<number | null>(null);
  const pointsSinceSaveRef = useRef(0);
  const lastSavedAtMsRef = useRef(0);
  const sportSlugRef = useRef(sportSlug);
  const autoPauseEnabledRef = useRef(autoPauseEnabled);
  const audioSplitsEnabledRef = useRef(audioSplitsEnabled);
  const userIdRef = useRef(userId);
  const reconnectedTimerRef = useRef<number | null>(null);

  sportSlugRef.current = sportSlug;
  autoPauseEnabledRef.current = autoPauseEnabled;
  audioSplitsEnabledRef.current = audioSplitsEnabled;
  userIdRef.current = userId;

  const setStatusSynced = useCallback((next: GpsRecordingStatus) => {
    recordingStatusRef.current = next;
    setRecordingStatus(next);
  }, []);

  const persistDraftNow = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid || !startedAtMsRef.current || recordingStatusRef.current === 'idle') return;
    const now = Date.now();
    const pausedSoFar =
      accumulatedPausedMsRef.current +
      (pausedAtMsRef.current ? Math.max(0, now - pausedAtMsRef.current) : 0);
    const elapsedSec = Math.max(0, Math.floor((now - startedAtMsRef.current) / 1000));
    const movingSec = Math.max(0, Math.floor((now - startedAtMsRef.current - pausedSoFar) / 1000));
    const draft: ActiveGpsSessionDraft = {
      id: `gps:${uid}`,
      userId: uid,
      sportSlug: sportSlugRef.current,
      startedAtMs: startedAtMsRef.current,
      accumulatedPausedMs: accumulatedPausedMsRef.current,
      movingDurationSeconds: movingSec,
      isPaused: recordingStatusRef.current === 'paused',
      pausedAtMs: pausedAtMsRef.current,
      autoPauseEnabled: autoPauseEnabledRef.current,
      audioSplitsEnabled: audioSplitsEnabledRef.current,
      lastAnnouncedKm: lastAnnouncedKmRef.current,
      points: pointsRef.current,
      updatedAt: new Date(now).toISOString(),
    };
    void elapsedSec;
    pointsSinceSaveRef.current = 0;
    lastSavedAtMsRef.current = now;
    try {
      await dbSaveActiveGpsSession(draft);
    } catch {
      // Silencioso se IndexedDB estiver bloqueado
    }
  }, []);

  const requestScreenWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
    const navAny = navigator as any;
    if (!navAny.wakeLock?.request) {
      setIsScreenAwake(false);
      return;
    }
    try {
      if (wakeLockRef.current) return;
      const sentinel = await navAny.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setIsScreenAwake(true);
      sentinel.addEventListener?.('release', () => {
        wakeLockRef.current = null;
        setIsScreenAwake(false);
      });
    } catch {
      setIsScreenAwake(false);
    }
  }, []);

  const releaseScreenWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current?.release) {
        await wakeLockRef.current.release();
      }
    } catch {
      // Silencioso
    } finally {
      wakeLockRef.current = null;
      setIsScreenAwake(false);
    }
  }, []);

  // Re-solicita Wake Lock ao retornar para primeiro plano durante gravação
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        recordingStatusRef.current !== 'idle'
      ) {
        void requestScreenWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [requestScreenWakeLock]);

  // Verifica se há rascunho recuperável salvo offline no IndexedDB
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void dbGetActiveGpsSession(userId)
      .then((draft) => {
        if (active && draft && draft.points.length > 0) {
          setRecoverableDraft(draft);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  // Pré-aquecimento de GPS para exibir precisão e posição antes de iniciar
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSignalStatus('unsupported');
      return;
    }

    const handlePosition = (pos: GeolocationPosition) => {
      const { latitude, longitude, altitude, accuracy, speed } = pos.coords;
      const nowMs = pos.timestamp || Date.now();
      const acc = typeof accuracy === 'number' && Number.isFinite(accuracy) ? Math.round(accuracy) : null;

      setAccuracyMeters(acc);
      setCurrentPosition({ lat: latitude, lng: longitude });

      const maxGoodAcc = sportSlugRef.current === 'cycling' ? 35 : 25;
      if (acc === null || acc <= maxGoodAcc) {
        setSignalStatus('ready');
      } else {
        setSignalStatus('weak');
      }

      // Só acumula pontos quando estiver gravando ou em auto-pausa (pausa manual ignora)
      const status = recordingStatusRef.current;
      if (status !== 'recording' && status !== 'auto_paused') {
        return;
      }

      const candidate: GpsTrackPoint = {
        lat: latitude,
        lng: longitude,
        timestampMs: nowMs,
        altitudeM: typeof altitude === 'number' && Number.isFinite(altitude) ? altitude : null,
        accuracyM: acc,
        speedMs: typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 ? speed : null,
      };

      const prev = pointsRef.current.length > 0 ? pointsRef.current[pointsRef.current.length - 1] : null;
      const filtered = filterRawGpsPoint(prev, candidate, sportSlugRef.current);

      // Avalia velocidade para Auto-Pause
      const lowSpeedThreshold = sportSlugRef.current === 'cycling' ? 1.5 : 0.8;
      const instantaneousSpeed =
        candidate.speedMs !== null && candidate.speedMs !== undefined
          ? candidate.speedMs
          : prev && nowMs > prev.timestampMs
            ? haversineDistanceMeters(prev.lat, prev.lng, candidate.lat, candidate.lng) /
              ((nowMs - prev.timestampMs) / 1000)
            : 0;

      setCurrentSpeedMs(instantaneousSpeed);

      if (autoPauseEnabledRef.current) {
        if (instantaneousSpeed < lowSpeedThreshold) {
          if (lowSpeedSinceMsRef.current === null) {
            lowSpeedSinceMsRef.current = nowMs;
          } else if (
            status === 'recording' &&
            nowMs - lowSpeedSinceMsRef.current >= 6000
          ) {
            autoPauseSinceMsRef.current = nowMs;
            pausedAtMsRef.current = nowMs;
            setStatusSynced('auto_paused');
          }
        } else {
          lowSpeedSinceMsRef.current = null;
          if (status === 'auto_paused') {
            if (autoPauseSinceMsRef.current) {
              accumulatedPausedMsRef.current += Math.max(0, nowMs - autoPauseSinceMsRef.current);
              autoPauseSinceMsRef.current = null;
            }
            pausedAtMsRef.current = null;
            setStatusSynced('recording');
          }
        }
      }

      if (!filtered.accepted || !filtered.point) {
        return;
      }

      if (filtered.point.isGapStart) {
        setReconnectedNotice(true);
        if (reconnectedTimerRef.current) {
          window.clearTimeout(reconnectedTimerRef.current);
        }
        reconnectedTimerRef.current = window.setTimeout(() => {
          setReconnectedNotice(false);
        }, 4500);
      }

      const nextPoints = [...pointsRef.current, filtered.point];
      pointsRef.current = nextPoints;
      setPoints(nextPoints);

      const addedDist = filtered.distanceMeters ?? 0;
      totalDistanceRef.current += addedDist;
      setTotalDistanceMeters(Math.round(totalDistanceRef.current));

      // Atualiza ganho de elevação periodicamente
      if (nextPoints.length % 5 === 0 || nextPoints.length <= 5) {
        const ele = computeElevationMetrics(nextPoints);
        setElevationGainMeters(ele.elevationGainMeters);
      }

      // Avisos por km (100% offline via speechSynthesis)
      const completedKm = Math.floor(totalDistanceRef.current / 1000);
      if (completedKm > lastAnnouncedKmRef.current) {
        const prevBoundaryMs = lastKmBoundaryTimeMsRef.current ?? startedAtMsRef.current ?? nowMs;
        const splitSec = Math.max(30, (nowMs - prevBoundaryMs) / 1000);
        lastAnnouncedKmRef.current = completedKm;
        lastKmBoundaryTimeMsRef.current = nowMs;
        if (audioSplitsEnabledRef.current) {
          speakKmSplitPtBr(completedKm, splitSec, sportSlugRef.current);
        }
      }

      // Persistência em lote no IndexedDB a cada 5 pontos ou 10s
      pointsSinceSaveRef.current += 1;
      if (pointsSinceSaveRef.current >= 5 || nowMs - lastSavedAtMsRef.current >= 10_000) {
        void persistDraftNow();
      }
    };

    const handleError = (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) {
        setSignalStatus('denied');
      } else {
        setSignalStatus('weak');
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(handlePosition, handleError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    });

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      void releaseScreenWakeLock();
      if (reconnectedTimerRef.current) {
        window.clearTimeout(reconnectedTimerRef.current);
      }
    };
  }, [persistDraftNow, releaseScreenWakeLock, setStatusSynced]);

  // Atualização de relógio baseada 100% em timestamp real (Date.now() - startedAtMs - accumulatedPausedMs)
  useEffect(() => {
    if (recordingStatus === 'idle') return;
    const tick = () => {
      const start = startedAtMsRef.current;
      if (!start) return;
      const now = Date.now();
      const elapsed = Math.max(0, Math.floor((now - start) / 1000));
      const activePauseMs = pausedAtMsRef.current ? Math.max(0, now - pausedAtMsRef.current) : 0;
      const moving = Math.max(
        0,
        Math.floor((now - start - accumulatedPausedMsRef.current - activePauseMs) / 1000)
      );
      setElapsedDurationSeconds(elapsed);
      setMovingDurationSeconds(moving);
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [recordingStatus]);

  const startRecording = useCallback(() => {
    const now = Date.now();
    startedAtMsRef.current = now;
    lastKmBoundaryTimeMsRef.current = now;
    accumulatedPausedMsRef.current = 0;
    pausedAtMsRef.current = null;
    autoPauseSinceMsRef.current = null;
    lowSpeedSinceMsRef.current = null;
    lastAnnouncedKmRef.current = 0;
    pointsSinceSaveRef.current = 0;
    lastSavedAtMsRef.current = now;
    totalDistanceRef.current = 0;

    const initialPoints: GpsTrackPoint[] = currentPosition
      ? [
          {
            lat: currentPosition.lat,
            lng: currentPosition.lng,
            timestampMs: now,
            accuracyM: accuracyMeters,
          },
        ]
      : [];
    pointsRef.current = initialPoints;
    setPoints(initialPoints);
    setTotalDistanceMeters(0);
    setMovingDurationSeconds(0);
    setElapsedDurationSeconds(0);
    setElevationGainMeters(0);
    setRecoverableDraft(null);
    setStatusSynced('recording');
    void requestScreenWakeLock();
    void persistDraftNow();
  }, [accuracyMeters, currentPosition, persistDraftNow, requestScreenWakeLock, setStatusSynced]);

  const pauseRecording = useCallback(() => {
    if (recordingStatusRef.current !== 'recording' && recordingStatusRef.current !== 'auto_paused') {
      return;
    }
    const now = Date.now();
    if (recordingStatusRef.current === 'auto_paused' && autoPauseSinceMsRef.current) {
      accumulatedPausedMsRef.current += Math.max(0, now - autoPauseSinceMsRef.current);
      autoPauseSinceMsRef.current = null;
    }
    pausedAtMsRef.current = now;
    lowSpeedSinceMsRef.current = null;
    setStatusSynced('paused');
    void persistDraftNow();
  }, [persistDraftNow, setStatusSynced]);

  const resumeRecording = useCallback(() => {
    if (recordingStatusRef.current !== 'paused' && recordingStatusRef.current !== 'auto_paused') {
      return;
    }
    const now = Date.now();
    if (pausedAtMsRef.current) {
      accumulatedPausedMsRef.current += Math.max(0, now - pausedAtMsRef.current);
      pausedAtMsRef.current = null;
    }
    autoPauseSinceMsRef.current = null;
    lowSpeedSinceMsRef.current = null;
    setStatusSynced('recording');
    void requestScreenWakeLock();
    void persistDraftNow();
  }, [persistDraftNow, requestScreenWakeLock, setStatusSynced]);

  const resumeFromDraft = useCallback(
    (draft: ActiveGpsSessionDraft) => {
      const now = Date.now();
      startedAtMsRef.current = draft.startedAtMs;
      accumulatedPausedMsRef.current = draft.accumulatedPausedMs;
      if (draft.isPaused && draft.pausedAtMs) {
        accumulatedPausedMsRef.current += Math.max(0, now - draft.pausedAtMs);
      }
      pausedAtMsRef.current = null;
      autoPauseSinceMsRef.current = null;
      lowSpeedSinceMsRef.current = null;
      lastAnnouncedKmRef.current = draft.lastAnnouncedKm;
      lastKmBoundaryTimeMsRef.current = now;
      pointsRef.current = draft.points;

      let dist = 0;
      for (let i = 1; i < draft.points.length; i++) {
        dist += haversineDistanceMeters(
          draft.points[i - 1].lat,
          draft.points[i - 1].lng,
          draft.points[i].lat,
          draft.points[i].lng
        );
      }
      totalDistanceRef.current = dist;
      setPoints(draft.points);
      setTotalDistanceMeters(Math.round(dist));
      setElevationGainMeters(computeElevationMetrics(draft.points).elevationGainMeters);
      setRecoverableDraft(null);
      setStatusSynced('recording');
      void requestScreenWakeLock();
    },
    [requestScreenWakeLock, setStatusSynced]
  );

  const discardDraft = useCallback(async () => {
    setRecoverableDraft(null);
    if (userIdRef.current) {
      await dbClearActiveGpsSession(userIdRef.current).catch(() => {});
    }
  }, []);

  const finishRecording = useCallback(async (): Promise<FinishedGpsRecording> => {
    const now = Date.now();
    const startMs = startedAtMsRef.current ?? now - 60_000;
    const activePauseMs = pausedAtMsRef.current ? Math.max(0, now - pausedAtMsRef.current) : 0;
    const totalPausedMs = accumulatedPausedMsRef.current + activePauseMs;
    const elapsedSec = Math.max(1, Math.round((now - startMs) / 1000));
    const movingSec = Math.max(1, Math.round((now - startMs - totalPausedMs) / 1000));

    const accepted = pointsRef.current.slice();
    const built = buildRouteSummaryAndStream({
      acceptedPoints: accepted,
      sportSlug: sportSlugRef.current,
      source: 'pwa_live',
      movingDurationSecondsOverride: movingSec,
      elapsedDurationSecondsOverride: elapsedSec,
    });
    const splits = buildSplitsFromGpsStream(built.streamPoints, 1000);

    setStatusSynced('idle');
    void releaseScreenWakeLock();
    if (userIdRef.current) {
      await dbClearActiveGpsSession(userIdRef.current).catch(() => {});
    }

    return {
      sportSlug: sportSlugRef.current,
      startedAtIso: new Date(startMs).toISOString(),
      endedAtIso: new Date(now).toISOString(),
      routeSummary: built.routeSummary,
      streamPoints: built.streamPoints,
      splits,
      movingDurationSeconds: movingSec,
      elapsedDurationSeconds: elapsedSec,
      totalDistanceMeters: built.routeSummary.totalDistanceMeters,
    };
  }, [releaseScreenWakeLock, setStatusSynced]);

  const avgSpeedMs =
    movingDurationSeconds > 0 && totalDistanceMeters > 0
      ? totalDistanceMeters / movingDurationSeconds
      : null;

  return {
    recordingStatus,
    signalStatus,
    accuracyMeters,
    isScreenAwake,
    reconnectedNotice,
    points,
    currentPosition,
    totalDistanceMeters,
    movingDurationSeconds,
    elapsedDurationSeconds,
    currentSpeedMs,
    avgSpeedMs,
    elevationGainMeters,
    recoverableDraft,
    startRecording,
    pauseRecording,
    resumeRecording,
    resumeFromDraft,
    discardDraft,
    finishRecording,
  };
}
