import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { SPORT_KEYS, type SportKey, type SessionDTO } from '@pacelog/shared';
import { apiClient, ApiError } from '../../lib/api';
import { Activity, Zap, Sun, Flame, CheckCircle, ChevronRight, ChevronLeft, ChevronDown, Waves, Bike, Shield } from 'lucide-react';
import { GearPicker } from '../../components/gear/GearPicker';
import { TechniqueSelector } from '../../components/sessions/TechniqueSelector';
import { toLocalInputDateTime } from '../../lib/utils';
import { RpeSelector } from '../../components/ui/RpeSelector';
import { useSyncQueue } from '../../pwa/hooks/useSyncQueue';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';

type NonStrengthSportKey = Exclude<SportKey, 'strength'>;

const NEW_SESSION_SPORT_KEYS = SPORT_KEYS.filter(
  (key): key is NonStrengthSportKey => key !== 'strength'
);

const sportMeta: Record<string, { name: string; color: string; icon: any }> = {
  running: { name: 'Corrida', color: '#5CA9E6', icon: Activity },
  football: { name: 'Futebol', color: '#C8FF47', icon: Flame },
  futevolei: { name: 'Futevôlei', color: '#FFB800', icon: Sun },
  boxing: { name: 'Boxe', color: '#FF6B35', icon: Zap },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#E11D48', icon: Shield },
  swimming: { name: 'Natação', color: '#38BDF8', icon: Waves },
  cycling: { name: 'Ciclismo', color: '#10B981', icon: Bike },
};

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
  const [rpe, setRpe] = useState<number>(5);
  const [notes, setNotes] = useState<string>('');

  // Dynamic metrics state
  const [metrics, setMetrics] = useState<Record<string, any>>({});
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

  const resolveSportMeta = (key: string) => {
    const found = userSports.find((s) => s.sportKey === key);
    const base = sportMeta[key];
    return {
      name: found?.displayName || base?.name || key,
      color: base?.color || '#38BDF8',
      icon: base?.icon || Activity,
    };
  };

  // Redireciona diretamente caso chegue com sportKey === 'strength' e prepara defaults dos demais esportes
  useEffect(() => {
    if (stateKey === 'strength') {
      navigate('/strength', { replace: true });
      return;
    }
    if (stateKey) {
      if (stateKey === 'running') setMetrics({ distanceKm: 5, paceMin: 5, paceSec: 30 });
      if (stateKey === 'cycling') setMetrics({ cyclingType: 'road', distanceKm: 25, elevationGainMeters: 150 });
      if (stateKey === 'boxing') setMetrics({ roundsCount: 12, punchesThrownEstimate: 0, roundDurationSeconds: 180, restDurationSeconds: 60 });
      if (stateKey === 'jiujitsu') setMetrics({ trainingType: 'technique', gi: true, roundsCount: 5, beltRank: 'white', beltDegree: 0 });
      if (stateKey === 'football') setMetrics({ matchResult: 'win' });
      if (stateKey === 'futevolei') setMetrics({ setsCount: 3, setsWon: 2, setsLost: 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey, navigate]);

  if (stateKey === 'strength') {
    return null;
  }

  const handleNext = () => {
    if (step === 1 && sportKey) {
      // Setup initial metrics defaults
      if (sportKey === 'running' && !metrics.distanceKm) setMetrics({ distanceKm: 5, paceMin: 5, paceSec: 30 });
      if (sportKey === 'cycling' && !metrics.distanceKm) setMetrics({ cyclingType: 'road', distanceKm: 25, elevationGainMeters: 150 });
      if (sportKey === 'boxing' && !metrics.roundsCount) setMetrics({ roundsCount: 12, punchesThrownEstimate: 0, roundDurationSeconds: 180, restDurationSeconds: 60 });
      if (sportKey === 'jiujitsu' && !metrics.trainingType) setMetrics({ trainingType: 'technique', gi: true, roundsCount: 5, beltRank: 'white', beltDegree: 0 });
      if (sportKey === 'football' && !metrics.matchResult) setMetrics({ matchResult: 'win' });
      if (sportKey === 'futevolei' && !metrics.setsCount) setMetrics({ setsCount: 3, setsWon: 2, setsLost: 1 });
      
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
    if (!sportKey) return;
    setIsSubmitting(true);
    try {
      // Pre-process metrics
      const finalMetrics = { ...metrics };

      // Injeta durationSeconds dentro de metrics, já que vários schemas (como futevolei e football) exigem isso
      finalMetrics.durationSeconds = durationMinutes * 60;

      if (sportKey === 'running' && finalMetrics.distanceKm) {
        finalMetrics.distanceMeters = finalMetrics.distanceKm * 1000;
        finalMetrics.paceSecondsPerKm = ((finalMetrics.paceMin || 0) * 60) + (finalMetrics.paceSec || 0);
      }

      if (sportKey === 'cycling' && finalMetrics.distanceKm) {
        finalMetrics.distanceKm = Number(finalMetrics.distanceKm);
        if (durationMinutes > 0) {
          finalMetrics.averageSpeedKmh = Math.round((finalMetrics.distanceKm / (durationMinutes / 60)) * 10) / 10;
          finalMetrics.paceSecondsPerKm = Math.round((durationMinutes * 60) / finalMetrics.distanceKm);
        }
      }

      const clientUuid = crypto.randomUUID();
      const payload: Partial<SessionDTO> = {
        clientUuid,
        sportKey: sportKey as SportKey,
        startedAt: new Date(startedAt).toISOString(),
        durationSeconds: durationMinutes * 60,
        rpe,
        sessionalLoad: rpe * durationMinutes,
        status: 'completed',
        metrics: finalMetrics,
        notes,
      };

      try {
        await apiClient('/api/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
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
          <Card className="p-6 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-5">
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
                  onChange={(e) => setSportKey(e.target.value as NonStrengthSportKey)}
                  className="w-full pl-11 pr-10 py-3 bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-sm rounded-[4px] outline-none transition-colors appearance-none cursor-pointer hover:border-[#454839]"
                >
                  {availableSports.map((sport) => (
                    <option key={sport.sportKey} value={sport.sportKey} className="bg-[#0D1C2D] text-[#F1F5F9] py-2">
                      {sport.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3.5 pointer-events-none text-[#94A3B8]">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            </div>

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
                />
                <Input
                  label="Duração (minutos)"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(Number(e.target.value))}
                />
              </div>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-4">
          <Card className="p-6 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-4">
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
                    className="input-precision py-2 text-sm bg-[#0D1C2D] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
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
                    className="input-precision py-2 text-sm bg-[#0D1C2D] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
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
                    className="input-precision py-2 text-sm bg-[#0D1C2D] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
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
                    className="input-precision py-2 text-sm bg-[#0D1C2D] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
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
                    className="input-precision py-2 text-sm bg-[#0D1C2D] border border-white/[0.06] text-[#F1F5F9] rounded px-3"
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
          <Card className="p-6 bg-[#0D1C2D] border-white/[0.06]">
            <RpeSelector
              rpe={rpe}
              onChangeRpe={setRpe}
              durationMinutes={durationMinutes}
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
          <Button
            variant="tactile"
            onClick={handleNext}
            disabled={step === 1 && !sportKey}
            rightIcon={<ChevronRight className="h-4 w-4" />}
          >
            Continuar
          </Button>
        ) : (
          <Button variant="tactile" onClick={handleSubmit} isLoading={isSubmitting} leftIcon={<CheckCircle className="h-4 w-4" />}>
            Confirmar Telemetria
          </Button>
        )}
      </div>
    </div>
  );
};
