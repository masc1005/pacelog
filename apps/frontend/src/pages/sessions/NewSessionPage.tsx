import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import {
  SPORT_KEYS,
  FITDANCE_CLASS_FORMATS,
  FITDANCE_CLASS_FORMAT_LABELS,
  FITDANCE_CHOREOGRAPHY_MASTERY_LEVELS,
  FITDANCE_MASTERY_LABELS,
  calculateKcalPerMinute,
  calculateAvgMinutesPerSong,
  calculateFitDanceIntensityIndex,
  buildSessionMetrics,
  getDefaultSessionMetrics,
  getSessionRpeDescriptor,
  SESSION_RPE_LEVELS,
  type SportKey,
  type SessionDTO,
  type FitDanceClassFormat,
  type FitDanceChoreographyMastery,
} from '@pacelog/shared';
import { apiClient, ApiError } from '../../lib/api';
import { Activity, CheckCircle, ChevronRight, ChevronLeft, ChevronDown, Watch } from 'lucide-react';
import { GearPicker } from '../../components/gear/GearPicker';
import { TechniqueSelector } from '../../components/sessions/TechniqueSelector';
import { RunningSplitsEditor } from '../../components/sessions/RunningSplitsEditor';
import { toLocalInputDateTime } from '../../lib/utils';
import { RpeSelector, getRpeColor } from '../../components/ui/RpeSelector';
import { useSyncQueue } from '../../pwa/hooks/useSyncQueue';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { SPORT_META, getSportMeta, type SportMetaItem } from '../../config/sportMeta';
import { emitBossDefeatedEvent } from '../../features/ranking/components/BossDefeatedModal';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';
import { invalidateSwrByPrefix } from '../../lib/swrCache';

type NonStrengthSportKey = Exclude<SportKey, 'strength'>;

const NEW_SESSION_SPORT_KEYS = SPORT_KEYS.filter(
  (key): key is NonStrengthSportKey => key !== 'strength'
);

const sportMeta: Record<string, SportMetaItem> = SPORT_META;

export const NewSessionPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addToast } = useToast();
  const { userSports, formatSpeed } = useSettings();
  const { enqueue } = useSyncQueue();
  const stateKey = (location.state as { sportKey?: SportKey } | null)?.sportKey;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [sportKey, setSportKey] = useState<NonStrengthSportKey>(
    stateKey && stateKey !== 'strength' ? stateKey : 'running'
  );
  const [startedAt, setStartedAt] = useState<string>(() => toLocalInputDateTime(new Date()));
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [exactDurationSeconds, setExactDurationSeconds] = useState<number | null>(null);
  const [rpe, setRpe] = useState<number>(5);
  const [notes, setNotes] = useState<string>('');

  // Dynamic metrics state
  const [metrics, setMetrics] = useState<Record<string, any>>({});
  const [showFitDanceWatchExtras, setShowFitDanceWatchExtras] = useState(false);
  const currentSportConfig = userSports.find((sport) => sport.sportKey === sportKey);
  const defaultGearId = currentSportConfig?.defaultGearId;

  const availableSports = useMemo(() => {
    const active = userSports.filter((s) => s.isActive && s.sportKey !== 'strength');
    if (active.length === 0) {
      return NEW_SESSION_SPORT_KEYS.map((key) => ({
        sportKey: key,
        name: sportMeta[key]?.name || key,
        color: sportMeta[key]?.color || '#38BDF8',
        icon: sportMeta[key]?.icon || Activity,
      }));
    }
    return active.map((s) => ({
      sportKey: s.sportKey as NonStrengthSportKey,
      name: s.displayName || sportMeta[s.sportKey]?.name || s.sportKey,
      color: sportMeta[s.sportKey]?.color || '#38BDF8',
      icon: sportMeta[s.sportKey]?.icon || Activity,
    }));
  }, [userSports]);

  const resolveSportMeta = (key: string) => getSportMeta(key, userSports);

  const handleSportChange = (nextKey: NonStrengthSportKey) => {
    setSportKey(nextKey);
    // Reseta métricas para evitar vazamento de campos de outra modalidade
    setMetrics(getDefaultSessionMetrics(nextKey));
    setExactDurationSeconds(null);
    setShowFitDanceWatchExtras(false);
    if (nextKey === 'fitdance') {
      setDurationMinutes(50);
      setRpe(7);
    }
  };

  // Redireciona diretamente caso chegue com sportKey === 'strength' e prepara defaults dos demais esportes
  useEffect(() => {
    if (stateKey === 'strength') {
      navigate('/strength', { replace: true });
      return;
    }
    if (stateKey) {
      setMetrics(getDefaultSessionMetrics(stateKey));
      if (stateKey === 'fitdance') {
        setDurationMinutes(50);
        setRpe(7);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey, navigate]);

  if (stateKey === 'strength') {
    return null;
  }

  const handleNext = () => {
    if (step === 1 && sportKey) {
      if (Object.keys(metrics).length === 0) {
        setMetrics(getDefaultSessionMetrics(sportKey));
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleBack = () => {
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    else navigate('/');
  };

  const handleSubmit = async () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!sportKey) return;
    setIsSubmitting(true);
    try {
      const built = buildSessionMetrics({
        sportKey,
        metrics,
        durationMinutes,
        durationSecondsOverride: exactDurationSeconds ?? undefined,
        rpe,
      });

      if (!built.ok) {
        addToast(built.error, 'error');
        setIsSubmitting(false);
        return;
      }

      const finalMetrics = built.metrics;
      const effectiveDurationSeconds = exactDurationSeconds ?? durationMinutes * 60;

      const clientUuid = crypto.randomUUID();
      const payload: Partial<SessionDTO> = {
        clientUuid,
        sportKey: sportKey as SportKey,
        startedAt: new Date(startedAt).toISOString(),
        durationSeconds: effectiveDurationSeconds,
        rpe,
        sessionalLoad: Math.round((effectiveDurationSeconds / 60) * rpe),
        status: 'completed',
        metrics: finalMetrics,
        notes,
      };

      try {
        const created = await apiClient<any>('/api/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        invalidateFrontendRankingCache();
        invalidateSwrByPrefix('progress:');
        invalidateSwrByPrefix('home:');
        if (created?.bossDefeatedEvent) {
          emitBossDefeatedEvent(created.bossDefeatedEvent);
        }
        navigate('/', { replace: true });
      } catch (networkErr) {
        // Se offline ou falha de rede (ApiError status 0), salvar na fila
        const isNetworkError =
          networkErr instanceof ApiError && networkErr.status === 0;

        if (isNetworkError && user) {
          await enqueue(
            'create_session',
            payload as Record<string, unknown>,
            {
              clientUuid,
              entityTable: 'sessions',
              apiEndpoint: '/api/sessions',
              method: 'POST',
            }
          );
          addToast('Treino salvo offline. Será sincronizado quando a conexão voltar.', 'info');
          navigate('/', { replace: true });
        } else {
          // Erro de validação ou servidor — exibir toast de erro
          const msg =
            networkErr instanceof ApiError
              ? networkErr.code
              : 'Erro desconhecido ao salvar sessão.';
          addToast(msg, 'error');
        }
      }
    } catch (err) {
      console.error(err);
      addToast('Erro inesperado. Tente novamente.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentMeta = resolveSportMeta(sportKey);
  const CurrentSportIcon = currentMeta.icon;
  const isKnownBuiltIn = Boolean(sportMeta[sportKey]);

  return (
    <div className="flex flex-col gap-6 font-sans max-w-2xl mx-auto w-full">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] ">
            Registrar Telemetria
          </h1>
          <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase">
            Passo {step} de 3 — {step === 1 ? 'Fundação' : step === 2 ? 'Métricas de Campo' : 'Carga de Esforço'}
          </p>
        </div>
        <Badge variant={step === 3 ? 'sage' : 'neutral'}>
          {step === 3 ? 'FINALIZAÇÃO' : 'RASCUNHO'}
        </Badge>
      </div>

      {step === 1 && (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-4">
          <Card className="p-6 bg-[#151E2C] border-white/[0.06] flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="select-sport-key" className="block font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
                Selecione a Modalidade
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 pointer-events-none flex items-center justify-center">
                  <CurrentSportIcon className="h-5 w-5" style={{ color: currentMeta.color }} />
                </div>
                <select
                  id="select-sport-key"
                  value={sportKey}
                  onChange={(e) => handleSportChange(e.target.value as NonStrengthSportKey)}
                  className="w-full pl-11 pr-10 py-3 bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-sm rounded-[4px] outline-none transition-colors appearance-none cursor-pointer hover:border-[#454839]"
                >
                  {availableSports.map((sport) => (
                    <option key={sport.sportKey} value={sport.sportKey} className="bg-[#151E2C] text-[#F1F5F9] py-2">
                      {sport.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3.5 pointer-events-none text-[#94A3B8]">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            </div>

            {(sportKey === 'running' || sportKey === 'cycling') && (
              <div className="flex flex-col gap-2.5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/gps/track?sport=${sportKey}`)}
                    className="p-3.5 rounded-xl bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.08] hover:border-[#00DFFC]/45 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-sm font-bold text-[#00DFFC]">
                        Gravar com GPS
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#00DFFC] shrink-0" />
                    </div>
                    <p className="font-sans text-xs text-[#94A3B8] mt-1">
                      Mapa ao vivo e parciais
                    </p>
                  </button>

                  <div className="p-3.5 rounded-xl bg-[#C8FF47]/[0.07] border border-[#C8FF47]/35 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-sm font-bold text-[#C8FF47]">
                        Registro Manual
                      </span>
                      <CheckCircle className="h-4 w-4 text-[#C8FF47] shrink-0" />
                    </div>
                    <p className="font-sans text-xs text-[#94A3B8] mt-1">
                      Esteira, indoor ou pós-treino
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/gps/track?sport=${sportKey}&importGpx=1`)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0E1520] border border-white/[0.06] hover:border-[#00DFFC]/35 font-sans text-xs text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Watch className="h-3.5 w-3.5 text-[#00DFFC]" />
                  <span>Treinou no relógio?</span>
                  <span className="font-semibold text-[#00DFFC]">Importar .GPX</span>
                </button>
              </div>
            )}

            <div className="border-t border-white/[0.06] pt-4 flex flex-col gap-4">
              <label className="block font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
                Parâmetros Básicos
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Data e Hora"
                  type="datetime-local"
                  value={startedAt}
                  onChange={e => setStartedAt(e.target.value)}
                  className="w-full min-w-0 max-w-full box-border"
                />
                <Input
                  label="Duração (minutos)"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={e => {
                    setDurationMinutes(Number(e.target.value));
                    setExactDurationSeconds(null);
                  }}
                />
              </div>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-4">
          <Card className="p-6 bg-[#151E2C] border-white/[0.06] flex flex-col gap-4">
            <div className="flex items-center gap-2 mb-2">
              {React.createElement(currentMeta.icon, { className: "h-5 w-5", style: { color: currentMeta.color } })}
              <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
                Métricas Específicas: {currentMeta.name}
              </label>
            </div>

            {sportKey === 'running' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <Input
                  label="Distância (km)"
                  type="number"
                  step="0.01"
                  value={metrics.distanceKm || ''}
                  onChange={e => setMetrics({...metrics, distanceKm: Number(e.target.value)})}
                />
                <div className="flex gap-2">
                  <Input
                    label="Pace (Min)"
                    type="number"
                    value={metrics.paceMin || ''}
                    onChange={e => setMetrics({...metrics, paceMin: Number(e.target.value)})}
                  />
                  <Input
                    label="Pace (Seg)"
                    type="number"
                    value={metrics.paceSec || ''}
                    onChange={e => setMetrics({...metrics, paceSec: Number(e.target.value)})}
                  />
                </div>
                <Input
                  label="Elevação (m)"
                  type="number"
                  value={metrics.elevationGainMeters || ''}
                  onChange={e => setMetrics({...metrics, elevationGainMeters: Number(e.target.value)})}
                />
                <Input
                  label="FC Média (bpm)"
                  type="number"
                  value={metrics.avgHeartRate || ''}
                  onChange={e => setMetrics({...metrics, avgHeartRate: Number(e.target.value)})}
                />
                <Input
                  label="FC Máx (bpm)"
                  type="number"
                  value={metrics.maxHeartRate || ''}
                  onChange={e => setMetrics({...metrics, maxHeartRate: Number(e.target.value)})}
                />
                <Input
                  label="Cadência Média"
                  type="number"
                  value={metrics.cadenceAvg || ''}
                  onChange={e => setMetrics({...metrics, cadenceAvg: Number(e.target.value)})}
                />
                
                <GearPicker 
                  categories={['running_shoe']}
                  defaultGearId={defaultGearId}
                  value={metrics.gearId ?? metrics.shoeId}
                  onChange={gearId => setMetrics({...metrics, gearId, shoeId: gearId || undefined})}
                  label="Tênis Usado"
                />

                <RunningSplitsEditor
                  splits={Array.isArray(metrics.splits) ? metrics.splits : []}
                  onChange={(nextSplits) =>
                    setMetrics((prev) => ({
                      ...prev,
                      splits: nextSplits.length > 0 ? nextSplits : undefined,
                    }))
                  }
                  sessionDistanceKm={Number(metrics.distanceKm) || 0}
                  sessionDurationSeconds={exactDurationSeconds ?? durationMinutes * 60}
                  onSyncTotals={(totals) => {
                    setDurationMinutes(Math.max(1, Math.round(totals.durationSeconds / 60)));
                    setExactDurationSeconds(totals.durationSeconds);
                    setMetrics((prev) => ({
                      ...prev,
                      distanceKm: totals.distanceKm,
                      distanceMeters: totals.distanceMeters,
                      paceMin: totals.paceMin,
                      paceSec: totals.paceSec,
                      paceSecondsPerKm: totals.paceSecondsPerKm,
                    }));
                  }}
                />
              </div>
            )}

            {sportKey === 'swimming' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Ambiente
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.environment || 'pool'}
                    onChange={e => setMetrics({...metrics, environment: e.target.value})}
                  >
                    <option value="pool">Piscina</option>
                    <option value="open_water">Águas Abertas</option>
                  </select>
                </div>
                <Input
                  label="Distância (m)"
                  type="number"
                  min={0}
                  value={metrics.totalDistanceMeters || ''}
                  onChange={e => setMetrics({...metrics, totalDistanceMeters: Number(e.target.value)})}
                />
                <Input
                  label="Pace (s/100m)"
                  type="number"
                  min={0}
                  value={metrics.paceSecondsPer100m || ''}
                  onChange={e => setMetrics({...metrics, paceSecondsPer100m: Number(e.target.value)})}
                />
                {metrics.environment !== 'open_water' && (
                  <Input
                    label="Tamanho da Piscina (m)"
                    type="number"
                    min={0}
                    value={metrics.poolLengthMeters || ''}
                    onChange={e => setMetrics({...metrics, poolLengthMeters: Number(e.target.value)})}
                  />
                )}
                {metrics.environment !== 'open_water' && (
                  <Input
                    label="Qtd. Piscinas"
                    type="number"
                    min={0}
                    value={metrics.totalLaps || ''}
                    onChange={e => setMetrics({...metrics, totalLaps: Number(e.target.value)})}
                  />
                )}
                <Input
                  label="FC Média (bpm)"
                  type="number"
                  min={30}
                  max={250}
                  value={metrics.averageHeartRate || ''}
                  onChange={e => setMetrics({...metrics, averageHeartRate: Number(e.target.value)})}
                />
                <Input
                  label="SWOLF"
                  type="number"
                  min={0}
                  value={metrics.swolf || ''}
                  onChange={e => setMetrics({...metrics, swolf: Number(e.target.value)})}
                />
              </div>
            )}

            {sportKey === 'cycling' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Tipo de Pedal
                  </label>
                  <select
                    className="input-precision py-2 text-sm bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
                    value={metrics.cyclingType || 'road'}
                    onChange={e => setMetrics({...metrics, cyclingType: e.target.value})}
                  >
                    <option value="road">Rua / Asfalto</option>
                    <option value="indoor">Indoor / Spinning</option>
                    <option value="mountain_bike">Mountain Bike (MTB)</option>
                    <option value="mixed">Misto</option>
                  </select>
                </div>
                <Input
                  label="Duração da Atividade (min)"
                  type="number"
                  min={1}
                  value={durationMinutes || ''}
                  onChange={e => setDurationMinutes(Number(e.target.value))}
                />
                <Input
                  label="Distância (km)"
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={metrics.distanceKm || ''}
                  onChange={e => setMetrics({...metrics, distanceKm: Number(e.target.value)})}
                />
                
                {/* Live Speed Preview */}
                <div className="flex flex-col gap-1 p-3 bg-[#0E1520] border border-[#10B981]/40 rounded justify-center col-span-2 sm:col-span-1">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Velocidade Média Prevista</span>
                  <span className="font-sans text-lg font-bold text-[#10B981]">
                    {metrics.distanceKm && durationMinutes > 0
                      ? formatSpeed(metrics.distanceKm / (durationMinutes / 60))
                      : '--'}
                  </span>
                </div>

                {metrics.cyclingType !== 'indoor' && (
                  <Input
                    label="Ganho de Elevação (m)"
                    type="number"
                    min={0}
                    value={metrics.elevationGainMeters || ''}
                    onChange={e => setMetrics({...metrics, elevationGainMeters: Number(e.target.value)})}
                  />
                )}
                <Input
                  label="FC Média (bpm)"
                  type="number"
                  min={30}
                  max={250}
                  value={metrics.averageHeartRate || ''}
                  onChange={e => setMetrics({...metrics, averageHeartRate: Number(e.target.value)})}
                />
                <Input
                  label="FC Máx (bpm)"
                  type="number"
                  min={30}
                  max={250}
                  value={metrics.maxHeartRate || ''}
                  onChange={e => setMetrics({...metrics, maxHeartRate: Number(e.target.value)})}
                />

                <GearPicker
                  categories={['bike']}
                  defaultGearId={defaultGearId}
                  value={metrics.gearId ?? metrics.bikeId}
                  onChange={gearId => setMetrics({...metrics, gearId, bikeId: gearId || undefined})}
                  label="Bicicleta Usada"
                />
              </div>
            )}

            {sportKey === 'jiujitsu' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Tipo de Treino
                  </label>
                  <select
                    className="input-precision py-2 text-sm bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
                    value={metrics.trainingType || 'technique'}
                    onChange={e => setMetrics({...metrics, trainingType: e.target.value})}
                  >
                    <option value="technique">Técnica</option>
                    <option value="sparring">Sparring (Rolas)</option>
                    <option value="competition">Competição</option>
                    <option value="drilling">Drilling</option>
                    <option value="seminar">Seminário</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Estilo / Vestimenta
                  </label>
                  <select
                    className="input-precision py-2 text-sm bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
                    value={metrics.gi === false ? 'no_gi' : 'gi'}
                    onChange={e => setMetrics({...metrics, gi: e.target.value === 'gi', gearId: null})}
                  >
                    <option value="gi">Com Kimono (Gi)</option>
                    <option value="no_gi">Sem Kimono (No-Gi)</option>
                  </select>
                </div>

                <Input
                  label="Duração no Tatame (min)"
                  type="number"
                  min={1}
                  value={durationMinutes || ''}
                  onChange={e => setDurationMinutes(Number(e.target.value))}
                />

                {(metrics.trainingType === 'sparring' || metrics.trainingType === 'competition') && (
                  <>
                    <Input
                      label="Qtd. de Rolas"
                      type="number"
                      min={0}
                      value={metrics.roundsCount || ''}
                      onChange={e => setMetrics({...metrics, roundsCount: Number(e.target.value)})}
                    />
                    <Input
                      label="Duração Média por Rola (min)"
                      type="number"
                      min={1}
                      value={metrics.averageRoundDurationSeconds ? Math.round(metrics.averageRoundDurationSeconds / 60) : ''}
                      onChange={e => setMetrics({...metrics, averageRoundDurationSeconds: Number(e.target.value) * 60})}
                    />
                    <Input
                      label="Finalizações Aplicadas"
                      type="number"
                      min={0}
                      value={metrics.submissionsLanded ?? ''}
                      onChange={e => setMetrics({...metrics, submissionsLanded: Number(e.target.value)})}
                    />
                    <Input
                      label="Finalizações Sofridas"
                      type="number"
                      min={0}
                      value={metrics.submissionsReceived ?? ''}
                      onChange={e => setMetrics({...metrics, submissionsReceived: Number(e.target.value)})}
                    />
                  </>
                )}

                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Faixa Atual
                  </label>
                  <select
                    className="input-precision py-2 text-sm bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
                    value={metrics.beltRank || 'white'}
                    onChange={e => setMetrics({...metrics, beltRank: e.target.value})}
                  >
                    <option value="white">Faixa Branca</option>
                    <option value="blue">Faixa Azul</option>
                    <option value="purple">Faixa Roxa</option>
                    <option value="brown">Faixa Marrom</option>
                    <option value="black">Faixa Preta</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Grau na Faixa
                  </label>
                  <select
                    className="input-precision py-2 text-sm bg-[#151E2C] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
                    value={metrics.beltDegree ?? 0}
                    onChange={e => setMetrics({...metrics, beltDegree: Number(e.target.value)})}
                  >
                    <option value="0">0º Grau</option>
                    <option value="1">1º Grau</option>
                    <option value="2">2º Grau</option>
                    <option value="3">3º Grau</option>
                    <option value="4">4º Grau</option>
                  </select>
                </div>

                <TechniqueSelector
                  sportKey="jiujitsu"
                  selected={Array.isArray(metrics.techniquesFocus) ? metrics.techniquesFocus : []}
                  onChange={(techniquesFocus) => setMetrics({ ...metrics, techniquesFocus })}
                  accentColor="#E11D48"
                />

                <GearPicker
                  categories={metrics.gi === false ? ['rashguard'] : ['jiujitsu_gi']}
                  defaultGearId={defaultGearId}
                  value={metrics.gearId}
                  onChange={gearId => setMetrics({...metrics, gearId})}
                  label={metrics.gi === false ? 'Rashguard Usada' : 'Kimono Usado'}
                />
              </div>
            )}

            {sportKey === 'boxing' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <Input
                  label="Qtd. Rounds"
                  type="number"
                  value={metrics.roundsCount || ''}
                  onChange={e => setMetrics({...metrics, roundsCount: Number(e.target.value)})}
                />
                <Input
                  label="Round (s)"
                  type="number"
                  value={metrics.roundDurationSeconds || ''}
                  onChange={e => setMetrics({...metrics, roundDurationSeconds: Number(e.target.value)})}
                />
                <Input
                  label="Descanso (s)"
                  type="number"
                  value={metrics.restDurationSeconds || ''}
                  onChange={e => setMetrics({...metrics, restDurationSeconds: Number(e.target.value)})}
                />
                <Input
                  label="Golpes Estimados"
                  type="number"
                  value={metrics.punchesThrownEstimate || ''}
                  onChange={e => setMetrics({...metrics, punchesThrownEstimate: Number(e.target.value)})}
                />
                <div className="flex flex-col gap-1.5 col-span-2">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Foco do Treino
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.focusArea || ''}
                    onChange={e => setMetrics({...metrics, focusArea: e.target.value})}
                  >
                    <option value="">Selecione...</option>
                    <option value="bag_work">Saco de Pancadas</option>
                    <option value="sparring">Sparring</option>
                    <option value="pad_work">Manopla</option>
                    <option value="technique">Técnica</option>
                    <option value="conditioning">Condicionamento</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5 col-span-2">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Teve Sparring?
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.sparring ? 'true' : 'false'}
                    onChange={e => setMetrics({...metrics, sparring: e.target.value === 'true'})}
                  >
                    <option value="false">Não</option>
                    <option value="true">Sim</option>
                  </select>
                </div>

                <TechniqueSelector
                  sportKey="boxing"
                  selected={Array.isArray(metrics.techniquesFocus) ? metrics.techniquesFocus : []}
                  onChange={(techniquesFocus) => setMetrics({ ...metrics, techniquesFocus })}
                  accentColor="#FF6B35"
                />

                <GearPicker
                  categories={['boxing_gloves']}
                  defaultGearId={defaultGearId}
                  value={metrics.gearId}
                  onChange={gearId => setMetrics({...metrics, gearId})}
                  label="Luvas de Boxe Usadas"
                />
              </div>
            )}


            {sportKey === 'football' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Resultado
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.matchResult || 'win'}
                    onChange={e => setMetrics({...metrics, matchResult: e.target.value})}
                  >
                    <option value="win">Vitória</option>
                    <option value="draw">Empate</option>
                    <option value="loss">Derrota</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Tipo de Partida
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.matchType || ''}
                    onChange={e => setMetrics({...metrics, matchType: e.target.value})}
                  >
                    <option value="">Selecione...</option>
                    <option value="futebol_campo">Futebol de Campo</option>
                    <option value="society_7">Society (Fut 7)</option>
                    <option value="futsal">Futsal</option>
                    <option value="treino">Treino</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Posição
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.position || ''}
                    onChange={e => setMetrics({...metrics, position: e.target.value})}
                  >
                    <option value="">Selecione...</option>
                    <option value="goleiro">Goleiro</option>
                    <option value="zagueiro">Zagueiro</option>
                    <option value="lateral">Lateral</option>
                    <option value="meia">Meia</option>
                    <option value="atacante">Atacante</option>
                  </select>
                </div>
                <Input
                  label="Gols"
                  type="number"
                  min={0}
                  value={metrics.goals || ''}
                  onChange={e => setMetrics({...metrics, goals: Number(e.target.value)})}
                />
                <Input
                  label="Assistências"
                  type="number"
                  min={0}
                  value={metrics.assists || ''}
                  onChange={e => setMetrics({...metrics, assists: Number(e.target.value)})}
                />
                <Input
                  label="Distância Est. (km)"
                  type="number"
                  step="0.1"
                  min={0}
                  value={metrics.distanceEstimatedKm || ''}
                  onChange={e => setMetrics({...metrics, distanceEstimatedKm: Number(e.target.value)})}
                />
              </div>
            )}

            {sportKey === 'futevolei' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <Input
                  label="Qtd. de Sets"
                  type="number"
                  min={1}
                  value={metrics.setsCount || ''}
                  onChange={e => setMetrics({...metrics, setsCount: Number(e.target.value)})}
                />
                <Input
                  label="Sets Vencidos"
                  type="number"
                  min={0}
                  value={metrics.setsWon || ''}
                  onChange={e => setMetrics({...metrics, setsWon: Number(e.target.value)})}
                />
                <Input
                  label="Sets Perdidos"
                  type="number"
                  min={0}
                  value={metrics.setsLost || ''}
                  onChange={e => setMetrics({...metrics, setsLost: Number(e.target.value)})}
                />
                <Input
                  label="Recepções Certas"
                  type="number"
                  min={0}
                  value={metrics.successfulReceptions || ''}
                  onChange={e => setMetrics({...metrics, successfulReceptions: Number(e.target.value)})}
                />
                <Input
                  label="Levantadas Certas"
                  type="number"
                  min={0}
                  value={metrics.successfulSets || ''}
                  onChange={e => setMetrics({...metrics, successfulSets: Number(e.target.value)})}
                />
                <Input
                  label="Ataques Certos"
                  type="number"
                  min={0}
                  value={metrics.successfulAttacks || ''}
                  onChange={e => setMetrics({...metrics, successfulAttacks: Number(e.target.value)})}
                />
                <Input
                  label="Total de Saques"
                  type="number"
                  min={0}
                  value={metrics.serves || ''}
                  onChange={e => setMetrics({...metrics, serves: Number(e.target.value)})}
                />
                <Input
                  label="Aces"
                  type="number"
                  min={0}
                  value={metrics.aces || ''}
                  onChange={e => setMetrics({...metrics, aces: Number(e.target.value)})}
                />
                <Input
                  label="Erros de Ataque"
                  type="number"
                  min={0}
                  value={metrics.attackErrors || ''}
                  onChange={e => setMetrics({...metrics, attackErrors: Number(e.target.value)})}
                />
                <Input
                  label="Dupla (Nome)"
                  type="text"
                  value={metrics.partnerName || ''}
                  onChange={e => setMetrics({...metrics, partnerName: e.target.value})}
                />
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Tipo de Quadra
                  </label>
                  <select
                    className="input-precision py-2 text-sm"
                    value={metrics.courtType || ''}
                    onChange={e => setMetrics({...metrics, courtType: e.target.value})}
                  >
                    <option value="">Selecione...</option>
                    <option value="sand_beach">Praia (Areia Fofa)</option>
                    <option value="sand_court">Quadra (Areia Dura)</option>
                  </select>
                </div>

                <TechniqueSelector
                  sportKey="futevolei"
                  selected={Array.isArray(metrics.techniquesFocus) ? metrics.techniquesFocus : []}
                  onChange={(techniquesFocus) => setMetrics({ ...metrics, techniquesFocus })}
                  accentColor="#FFB800"
                />
              </div>
            )}

            {sportKey === 'fitdance' && (
              <div className="flex flex-col gap-5">
                {/* 1. Duração + RPE rápidos visíveis de cara */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <Input
                      label="Duração da Aula (min)"
                      type="number"
                      min={1}
                      max={360}
                      value={durationMinutes || ''}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[30, 45, 50, 60, 90].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDurationMinutes(preset)}
                          className={`px-2.5 py-1 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                            durationMinutes === preset
                              ? 'bg-[#C8FF47] text-[#070B11] font-bold'
                              : 'bg-[#0E1520] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {preset}m
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-[#0E1520] border border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
                        Esforço (RPE)
                      </span>
                      <span className="font-mono tabular-nums text-xs font-bold text-[#C8FF47]">
                        RPE {rpe}/10 • {Math.round(durationMinutes * rpe)} AU
                      </span>
                    </div>
                    <p className="font-sans text-xs text-[#CBD5E1] leading-snug">
                      <span
                        className="font-mono font-bold mr-1.5"
                        style={{ color: getRpeColor(rpe) }}
                      >
                        {getSessionRpeDescriptor(rpe, 'fitdance').label}
                      </span>
                      — {getSessionRpeDescriptor(rpe, 'fitdance').description}
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {SESSION_RPE_LEVELS.map((lvl) => {
                        const isSelected = rpe === lvl;
                        const btnColor = getRpeColor(lvl);
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setRpe(lvl)}
                            className={`h-11 rounded-lg font-mono tabular-nums text-xs font-bold transition-all active:scale-95 touch-manipulation cursor-pointer ${
                              isSelected
                                ? 'text-[#070B11] font-black'
                                : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                            }`}
                            style={isSelected ? { backgroundColor: btnColor } : undefined}
                          >
                            {lvl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 2. Formato da Aula (4 pílulas rápidas) */}
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                    Formato da Aula
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {FITDANCE_CLASS_FORMATS.map((fmt: FitDanceClassFormat) => {
                      const active = (metrics.classFormat || 'academy_class') === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setMetrics({ ...metrics, classFormat: fmt })}
                          className={`px-3 py-2.5 rounded-lg border font-sans text-xs font-semibold transition-all text-center cursor-pointer ${
                            active
                              ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#F1F5F9]'
                              : 'bg-[#0E1520] border-white/[0.06] text-[#94A3B8] hover:border-white/[0.15] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {FITDANCE_CLASS_FORMAT_LABELS[fmt]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Domínio de Coreografia (1 a 5) */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-mono tracking-widest text-[#94A3B8]">
                      Domínio de Coreografia (opcional)
                    </label>
                    {metrics.choreographyMastery ? (
                      <span className="font-mono text-[11px] text-[#A78BFA]">
                        {metrics.choreographyMastery}/5 •{' '}
                        {
                          FITDANCE_MASTERY_LABELS[
                            metrics.choreographyMastery as FitDanceChoreographyMastery
                          ]
                        }
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-[#64748B]">
                        1 = Aprendendo • 5 = Cravou tudo
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {FITDANCE_CHOREOGRAPHY_MASTERY_LEVELS.map((lvl) => {
                      const active = Number(metrics.choreographyMastery) === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setMetrics({
                              ...metrics,
                              choreographyMastery: active ? undefined : lvl,
                            })
                          }
                          className={`py-2 rounded-lg border font-mono text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#F1F5F9]'
                              : 'bg-[#0E1520] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Equipamento (Tênis de Treino/Dança) */}
                <GearPicker
                  categories={['training_shoe', 'running_shoe']}
                  defaultGearId={defaultGearId}
                  value={metrics.gearId}
                  onChange={(gearId) => setMetrics({ ...metrics, gearId })}
                  label="Tênis de Treino / Dança (opcional)"
                />

                {/* 4. Seção recolhível: Dados do Relógio / Extras (opcional) */}
                <div className="border border-white/[0.06] rounded-xl bg-[#0E1520] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={showFitDanceWatchExtras}
                    onClick={() => setShowFitDanceWatchExtras((prev) => !prev)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#151E2C] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Watch className="h-4 w-4 text-[#A78BFA]" />
                      <span className="font-mono text-xs font-semibold text-[#F1F5F9] uppercase tracking-wider">
                        Dados do Relógio / Extras (opcional)
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-[#94A3B8] transition-transform ${
                        showFitDanceWatchExtras ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showFitDanceWatchExtras && (
                    <div className="p-4 pt-2 border-t border-white/[0.06] flex flex-col gap-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <Input
                          label="Calorias (kcal)"
                          type="number"
                          min={30}
                          max={2500}
                          placeholder="Ex: 420"
                          value={metrics.caloriesBurned ?? ''}
                          onChange={(e) =>
                            setMetrics({
                              ...metrics,
                              caloriesBurned:
                                e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                        <Input
                          label="Músicas dançadas"
                          type="number"
                          min={1}
                          max={60}
                          placeholder="Ex: 14"
                          value={metrics.songsCount ?? ''}
                          onChange={(e) =>
                            setMetrics({
                              ...metrics,
                              songsCount:
                                e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                        <Input
                          label="Passos"
                          type="number"
                          min={100}
                          max={30000}
                          placeholder="Ex: 5200"
                          value={metrics.stepsCount ?? ''}
                          onChange={(e) =>
                            setMetrics({
                              ...metrics,
                              stepsCount:
                                e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                        <Input
                          label="FC Média (bpm)"
                          type="number"
                          min={60}
                          max={220}
                          placeholder="Ex: 142"
                          value={metrics.avgHeartRate ?? ''}
                          onChange={(e) =>
                            setMetrics({
                              ...metrics,
                              avgHeartRate:
                                e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                        <Input
                          label="FC Máx (bpm)"
                          type="number"
                          min={80}
                          max={230}
                          placeholder="Ex: 176"
                          value={metrics.maxHeartRate ?? ''}
                          onChange={(e) =>
                            setMetrics({
                              ...metrics,
                              maxHeartRate:
                                e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                      </div>

                      {(metrics.caloriesBurned > 0 || metrics.songsCount > 0 || metrics.avgHeartRate > 0) && (
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06]">
                          <div className="flex flex-col">
                            <span className="font-mono text-[9px] uppercase text-[#64748B]">
                              Densidade
                            </span>
                            <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                              {metrics.caloriesBurned > 0 && durationMinutes > 0
                                ? `${calculateKcalPerMinute(metrics.caloriesBurned, durationMinutes)} kcal/min`
                                : '—'}
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="font-mono text-[9px] uppercase text-[#64748B]">
                              Ritmo / Música
                            </span>
                            <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                              {metrics.songsCount > 0 && durationMinutes > 0
                                ? `${calculateAvgMinutesPerSong(durationMinutes, metrics.songsCount)} min`
                                : '—'}
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="font-mono text-[9px] uppercase text-[#64748B]">
                              Intensidade
                            </span>
                            <span className="font-mono text-xs font-bold text-[#A78BFA]">
                              {calculateFitDanceIntensityIndex(rpe, metrics.avgHeartRate) ?? '—'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Modalidade Customizada */}
            {!isKnownBuiltIn && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(currentSportConfig?.metricsConfig || [])
                  .filter((m) => m.visible)
                  .map((m) => (
                    <Input
                      key={m.metricKey}
                      label={m.label}
                      type="number"
                      step="any"
                      value={metrics[m.metricKey] ?? ''}
                      onChange={(e) => setMetrics({ ...metrics, [m.metricKey]: Number(e.target.value) })}
                    />
                  ))}
                <Input
                  label="Distância (km) (Opcional)"
                  type="number"
                  step="0.1"
                  value={metrics.distanceKm ?? ''}
                  onChange={(e) => setMetrics({ ...metrics, distanceKm: Number(e.target.value) })}
                />
                <Input
                  label="FC Média (bpm) (Opcional)"
                  type="number"
                  value={metrics.averageHeartRate ?? ''}
                  onChange={(e) => setMetrics({ ...metrics, averageHeartRate: Number(e.target.value) })}
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* STEP 3: RPE and Notes */}
      {step === 3 && (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-4">
          <Card className="p-6 bg-[#151E2C] border-white/[0.06]">
            <RpeSelector
              rpe={rpe}
              onChangeRpe={setRpe}
              durationMinutes={durationMinutes}
              sportSlug={sportKey}
              notes={notes}
              onChangeNotes={setNotes}
            />
          </Card>
        </div>
      )}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between mt-4">
        <Button variant="secondary" onClick={handleBack} leftIcon={<ChevronLeft className="h-4 w-4" />}>
          {step === 1 ? 'Cancelar' : 'Voltar'}
        </Button>
        
        {step < 3 ? (
          <div className="flex items-center gap-2">
            {step === 2 && sportKey === 'fitdance' && (
              <Button
                variant="secondary"
                onClick={handleNext}
                rightIcon={<ChevronRight className="h-4 w-4" />}
              >
                Notas
              </Button>
            )}
            <Button
              variant="tactile"
              onClick={step === 2 && sportKey === 'fitdance' ? handleSubmit : handleNext}
              isLoading={step === 2 && sportKey === 'fitdance' ? isSubmitting : false}
              disabled={step === 1 && !sportKey}
              rightIcon={
                step === 2 && sportKey === 'fitdance' ? undefined : (
                  <ChevronRight className="h-4 w-4" />
                )
              }
              leftIcon={
                step === 2 && sportKey === 'fitdance' ? (
                  <CheckCircle className="h-4 w-4" />
                ) : undefined
              }
            >
              {step === 2 && sportKey === 'fitdance' ? 'Registrar Aula' : 'Continuar'}
            </Button>
          </div>
        ) : (
          <Button variant="tactile" onClick={handleSubmit} isLoading={isSubmitting} leftIcon={<CheckCircle className="h-4 w-4" />}>
            Confirmar Telemetria
          </Button>
        )}
      </div>
    </div>
  );
};
