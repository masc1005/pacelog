import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { apiClient, ApiError } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../hooks/useSettings';
import { useSyncQueue } from '../../pwa/hooks/useSyncQueue';
import {
  FITDANCE_CLASS_FORMAT_LABELS,
  FITDANCE_MASTERY_LABELS,
  calculateKcalPerMinute,
  calculateAvgMinutesPerSong,
  calculateFitDanceIntensityIndex,
  type SessionDTO,
  type SessionRouteDTO,
  type GpsRouteStreamPoint,
  type GpsSportSlug,
  type FitDanceClassFormat,
  type FitDanceChoreographyMastery,
} from '@pacelog/shared';
import { clsx } from 'clsx';
import { formatDuration } from '../../lib/utils';
import { Pencil, Trash2, ArrowLeft, BookOpen, Shield } from 'lucide-react';
import type { AIInsightDTO } from '@pacelog/shared';
import { TelemetryInsightCard } from '../../components/ui/TelemetryInsightCard';
import { RunningSplitsCard } from '../../components/sessions/RunningSplitsCard';
import {
  EditRunningSplitsSheet,
  type SaveRunningSplitsPayload,
} from '../../components/sessions/EditRunningSplitsSheet';
import { GpsRouteMap } from '../../features/gps/components/GpsRouteMap';
import { GpsElevationPaceChart } from '../../features/gps/components/GpsElevationPaceChart';
import { SPORT_META } from '../../config/sportMeta';
import { emitBossDefeatedEvent } from '../../features/ranking/components/BossDefeatedModal';
import {
  invalidateFrontendRankingCache,
  useRankingSummary,
} from '../../features/ranking/hooks/useRankingSummary';
import { invalidateSwrByPrefix } from '../../lib/swrCache';
import { ShareCardButton } from '../../features/share-cards/components/ShareCardButton';
import { ShareCardSheet } from '../../features/share-cards/components/ShareCardSheet';
import {
  buildAthleteSignature,
  buildWorkoutShareCardData,
} from '../../features/share-cards/utils/shareCardMappers';

const sportMeta = SPORT_META;

export const SessionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { success, error: toastError, addToast } = useToast();
  const { user } = useAuth();
  const { enqueue } = useSyncQueue();
  const { formatDistance, formatSpeed, formatWeight, formatTime, userSports } = useSettings();
  const { ranking } = useRankingSummary();
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [session, setSession] = useState<SessionDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [insight, setInsight] = useState<AIInsightDTO | null>(null);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [isInsightStale, setIsInsightStale] = useState(false);

  const [isEditingSplits, setIsEditingSplits] = useState(false);
  const [isSavingSplits, setIsSavingSplits] = useState(false);

  const [routeStream, setRouteStream] = useState<GpsRouteStreamPoint[]>([]);
  const [routeMapMode, setRouteMapMode] = useState<'standard' | 'pace'>('pace');
  const [hideEndpoints200m, setHideEndpoints200m] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await apiClient<SessionDTO>(`/api/sessions/${id}`);
        if (data.sportKey === 'strength') {
          navigate(`/strength/sessions/${id}`, { replace: true });
          return;
        }
        setSession(data);

        if (data.routeSummary) {
          apiClient<SessionRouteDTO>(`/api/sessions/${id}/route`)
            .then((routeRes) => {
              if (Array.isArray(routeRes?.stream)) {
                setRouteStream(routeRes.stream);
              }
            })
            .catch(() => {
              // Offline ou rota detalhada indisponível — usa encodedPolyline do summary
            });
        }
        
        // Tenta buscar insight já existente para esta sessão (falha silenciosamente se não existir)
        try {
          const insightData = await apiClient<AIInsightDTO>(`/api/insights/session/${id}`);
          if (insightData) {
            console.info(`[Gemini AI] Session Insight — model executed: ${insightData.modelUsed ?? 'cached'}`);
          }
          setInsight(insightData);
        } catch (e) {
          // Ignora, significa que ainda não foi gerado
        }
      } catch {
        toastError('Sessão não encontrada.');
        navigate('/sessions');
      } finally {
        setIsLoading(false);
      }
    }
    if (id) load();
  }, [id, navigate, toastError]);

  const handleDelete = async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await apiClient(`/api/sessions/${id}`, { method: 'DELETE' });
      success('Sessão excluída com sucesso.');
      navigate('/sessions', { replace: true });
    } catch {
      toastError('Erro ao excluir sessão.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleGenerateInsight = async (force: boolean = false) => {
    if (!id) return;
    setIsGeneratingInsight(true);
    try {
      const url = force ? `/api/insights/session/${id}/generate?force=true` : `/api/insights/session/${id}/generate`;
      const data = await apiClient<AIInsightDTO>(url, { method: 'POST' });
      if (data) {
        console.info(`[Gemini AI] Session Insight generated — model executed: ${data.modelUsed ?? 'unknown'}`);
      }
      setInsight(data);
      setIsInsightStale(false);
      success('Análise gerada com sucesso!');
    } catch {
      toastError('Erro ao gerar análise da IA.');
    } finally {
      setIsGeneratingInsight(false);
    }
  };

  const handleSaveRunningSplits = async (payload: SaveRunningSplitsPayload) => {
    if (!id || !session) return;
    setIsSavingSplits(true);

    const nextDurationSeconds =
      payload.syncedTotals?.durationSeconds ?? session.durationSeconds;
    const nextMetrics: Record<string, any> = {
      ...(session.metrics || {}),
      splits: payload.splits,
      ...(payload.syncedTotals
        ? {
            distanceKm: payload.syncedTotals.distanceKm,
            distanceMeters: payload.syncedTotals.distanceMeters,
            durationSeconds: payload.syncedTotals.durationSeconds,
            paceSecondsPerKm: payload.syncedTotals.paceSecondsPerKm,
            paceMin: payload.syncedTotals.paceMin,
            paceSec: payload.syncedTotals.paceSec,
          }
        : {}),
    };

    const updatePayload = {
      durationSeconds: nextDurationSeconds,
      metrics: nextMetrics,
    };

    try {
      const updated = await apiClient<any>(`/api/sessions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updatePayload),
      });
      invalidateFrontendRankingCache();
      invalidateSwrByPrefix('progress:');
      invalidateSwrByPrefix('home:');
      if (updated?.bossDefeatedEvent) {
        emitBossDefeatedEvent(updated.bossDefeatedEvent);
      }

      setSession((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              durationSeconds: updated?.durationSeconds ?? nextDurationSeconds,
              metrics: updated?.metrics ?? nextMetrics,
            }
          : prev
      );
      if (insight) {
        setIsInsightStale(true);
      }
      setIsEditingSplits(false);
      success('Parciais da corrida atualizadas!');
    } catch (err: any) {
      const isNetworkError = err instanceof ApiError && err.status === 0;
      if (isNetworkError && user) {
        await enqueue('update_session', updatePayload as Record<string, unknown>, {
          clientUuid: session.clientUuid || id,
          entityTable: 'sessions',
          apiEndpoint: `/api/sessions/${id}`,
          method: 'PUT',
        });
        const cleanedOptimisticMetrics = { ...nextMetrics };
        if (payload.splits.length === 0) {
          delete cleanedOptimisticMetrics.splits;
        }
        setSession((prev) =>
          prev
            ? {
                ...prev,
                durationSeconds: nextDurationSeconds,
                sessionalLoad: Math.round((nextDurationSeconds / 60) * prev.rpe),
                metrics: cleanedOptimisticMetrics,
                updatedAt: new Date().toISOString(),
              }
            : prev
        );
        if (insight) {
          setIsInsightStale(true);
        }
        setIsEditingSplits(false);
        addToast('Parciais salvas offline. Serão sincronizadas quando a conexão voltar.', 'info');
      } else {
        toastError('Erro ao salvar parciais da corrida.');
      }
    } finally {
      setIsSavingSplits(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[200px]">
        <span className="font-mono text-xs text-[#94A3B8] animate-pulse">Carregando sessão...</span>
      </div>
    );
  }

  if (!session) return null;

  const meta = sportMeta[session.sportKey] || sportMeta.running;
  const Icon = meta.icon;

  const runningDistKm =
    session.metrics?.distanceKm ??
    (session.metrics?.distanceMeters ? session.metrics.distanceMeters / 1000 : 0);

  const cyclingDistKm =
    session.metrics?.distanceKm ??
    (session.metrics?.distanceMeters ? session.metrics.distanceMeters / 1000 : 0);

  const cyclingSpeedKmh =
    session.metrics?.averageSpeedKmh ??
    session.metrics?.avgSpeedKmh ??
    (cyclingDistKm > 0 && session.durationSeconds > 0
      ? cyclingDistKm / (session.durationSeconds / 3600)
      : null);

  const heartRate = session.metrics?.avgHeartRate ?? session.metrics?.averageHeartRate;

  const jiujitsuGiLabel =
    session.metrics?.giType === 'gi' || session.metrics?.gi === true
      ? 'Com Kimono (Gi)'
      : session.metrics?.giType === 'nogi' || session.metrics?.gi === false
        ? 'Sem Kimono (No-Gi)'
        : null;

  const jiujitsuSessionType = session.metrics?.trainingType || session.metrics?.sessionType;

  return (
    <div className="flex flex-col gap-6 font-sans max-w-2xl mx-auto w-full">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
        <Link to="/sessions" className="flex items-center gap-2 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] transition-colors">
          <ArrowLeft className="h-4 w-4" />
          Histórico
        </Link>
        <div className="flex gap-2">
          <ShareCardButton
            variant="pill"
            label="Compartilhar"
            onClick={() => setShowShareSheet(true)}
          />
          <Link to={`/sessions/${id}/edit`}>
            <Button variant="secondary" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />}>Editar</Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            className="text-[#FF6B4A] border-[#FF6B4A]/20 hover:bg-[#FF6B4A]/10 hover:border-[#FF6B4A]"
            onClick={() => setShowDeleteConfirm(true)}
          >
            Excluir
          </Button>
        </div>
      </div>

      {/* Hero section */}
      <Card variant="watch" className="p-6 bg-[#151E2C] border-white/[0.06] flex items-center gap-5">
        <div className="w-16 h-16 rounded-[2px] bg-[#0E1520] border border-white/[0.06] flex items-center justify-center">
          <Icon className="h-8 w-8" style={{ color: meta.color }} />
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] ">{meta.name}</h1>
            <Badge variant={meta.badge} size="sm">Completo</Badge>
          </div>
          <span className="font-mono text-xs text-[#94A3B8]">
            {new Date(session.startedAt).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} às {formatTime(session.startedAt)}
          </span>
        </div>
      </Card>

      {/* Core Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Duração', value: formatDuration(session.durationSeconds), color: '#F1F5F9' },
          { label: 'RPE', value: `${session.rpe}/10`, color: '#FF6B35' },
          { label: 'Carga sRPE', value: session.sessionalLoad, color: '#C8FF47' },
          { label: 'Status', value: 'CONCLUÍDO', color: '#5CA9E6' },
        ].map(m => (
          <Card key={m.label} className="p-4 border-white/[0.06] bg-[#0E1520] flex flex-col gap-1">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider">{m.label}</span>
            <span className="font-sans text-lg font-bold" style={{ color: m.color }}>{m.value}</span>
          </Card>
        ))}
      </div>

      <TelemetryInsightCard
        contextLabel="Análise IA"
        content={insight?.content}
        modelUsed={insight?.modelUsed}
        defaultExpanded
        isRegenerating={isGeneratingInsight}
        staleWarning={
          isInsightStale ||
          Boolean(
            insight &&
              session.updatedAt &&
              insight.updatedAt &&
              new Date(session.updatedAt).getTime() -
                new Date(insight.updatedAt).getTime() >
                2000
          )
            ? 'Dados alterados após esta análise — toque em ↻ para atualizar o laudo.'
            : null
        }
        onRegenerate={() => void handleGenerateInsight(Boolean(insight))}
        actionTitle="Próxima Sessão"
        emptyMessage="Gere uma comparação técnica com a sessão anterior."
      />

      {/* Sport Specific Metrics */}
      {session.metrics && Object.keys(session.metrics).length > 0 && (
        <Card className="p-5 bg-[#151E2C] border-white/[0.06]">
          <h2 className="font-mono text-[10px] text-[#CBD5E1] uppercase tracking-widest mb-4">Dados de Campo</h2>
          <div className="grid grid-cols-2 gap-3">
            {session.sportKey === 'running' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#5CA9E6] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Distância</span>
                <span className="font-sans text-xl font-bold text-[#F1F5F9]">{formatDistance(runningDistKm, 1)}</span>
              </div>
              <div className="flex flex-col gap-1 border-l-2 border-[#5CA9E6] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Pace médio</span>
                <span className="font-sans text-xl font-bold text-[#5CA9E6]">
                  {session.metrics.paceSecondsPerKm ? `${Math.floor(session.metrics.paceSecondsPerKm / 60)}:${String(session.metrics.paceSecondsPerKm % 60).padStart(2, '0')}/km` : '--'}
                </span>
              </div>
              {session.metrics.elevationGainMeters !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#5CA9E6] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Elevação</span>
                  <span className="font-sans text-xl font-bold text-[#5CA9E6]">{session.metrics.elevationGainMeters} m</span>
                </div>
              )}
              {heartRate !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#5CA9E6] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">FC Média</span>
                  <span className="font-sans text-xl font-bold text-[#5CA9E6]">{heartRate} bpm</span>
                </div>
              )}
            </>}
            {session.sportKey === 'swimming' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Distância</span>
                <span className="font-sans text-xl font-bold text-[#F1F5F9]">{session.metrics.totalDistanceMeters || session.metrics.distanceMeters || 0} m</span>
              </div>
              {session.metrics.poolLengthMeters && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Piscina</span>
                  <span className="font-sans text-xl font-bold text-[#38BDF8]">{session.metrics.poolLengthMeters} m</span>
                </div>
              )}
              {session.metrics.totalLaps != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Piscinas (Laps)</span>
                  <span className="font-sans text-xl font-bold text-[#38BDF8]">{session.metrics.totalLaps}</span>
                </div>
              )}
              {session.metrics.paceSecondsPer100m != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Pace / 100m</span>
                  <span className="font-sans text-xl font-bold text-[#38BDF8]">
                    {`${Math.floor(session.metrics.paceSecondsPer100m / 60)}:${String(Math.round(session.metrics.paceSecondsPer100m % 60)).padStart(2, '0')}`}
                  </span>
                </div>
              )}
              {session.metrics.strokeType && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Nado Principal</span>
                  <span className="font-sans text-sm font-bold text-[#38BDF8] ">
                    {session.metrics.strokeType === 'freestyle' ? 'Crawl' :
                     session.metrics.strokeType === 'backstroke' ? 'Costas' :
                     session.metrics.strokeType === 'breaststroke' ? 'Peito' :
                     session.metrics.strokeType === 'butterfly' ? 'Borboleta' :
                     session.metrics.strokeType === 'medley' ? 'Medley' :
                     session.metrics.strokeType === 'mixed' ? 'Misto' : session.metrics.strokeType}
                  </span>
                </div>
              )}
              {heartRate != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">FC Média</span>
                  <span className="font-sans text-xl font-bold text-[#38BDF8]">{heartRate} bpm</span>
                </div>
              )}
              {session.metrics.swolf != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#38BDF8] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">SWOLF</span>
                  <span className="font-sans text-xl font-bold text-[#38BDF8]">{session.metrics.swolf}</span>
                </div>
              )}
            </>}
            {session.sportKey === 'cycling' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Distância</span>
                <span className="font-sans text-xl font-bold text-[#F1F5F9]">{formatDistance(cyclingDistKm, 1)}</span>
              </div>
              <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Vel. Média</span>
                <span className="font-sans text-xl font-bold text-[#10B981]">
                  {cyclingSpeedKmh != null ? formatSpeed(cyclingSpeedKmh, 1) : '--'}
                </span>
              </div>
              {session.metrics.cyclingType && (
                <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Modalidade</span>
                  <span className="font-sans text-sm font-bold text-[#10B981] ">
                    {session.metrics.cyclingType === 'road' ? 'Speed / Rua' :
                     session.metrics.cyclingType === 'mountain_bike' ? 'Mountain Bike' :
                     session.metrics.cyclingType === 'indoor' ? 'Indoor / Rolo' :
                     session.metrics.cyclingType === 'gravel' ? 'Gravel' :
                     session.metrics.cyclingType === 'commute' ? 'Deslocamento' :
                     session.metrics.cyclingType === 'mixed' ? 'Misto' : session.metrics.cyclingType}
                  </span>
                </div>
              )}
              {session.metrics.elevationGainMeters != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Altimetria</span>
                  <span className="font-sans text-xl font-bold text-[#10B981]">{session.metrics.elevationGainMeters} m</span>
                </div>
              )}
              {session.metrics.cadenceRpm != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Cadência</span>
                  <span className="font-sans text-xl font-bold text-[#10B981]">{session.metrics.cadenceRpm} rpm</span>
                </div>
              )}
              {session.metrics.averagePowerWatts != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Potência Média</span>
                  <span className="font-sans text-xl font-bold text-[#10B981]">{session.metrics.averagePowerWatts} W</span>
                </div>
              )}
              {heartRate != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#10B981] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">FC Média</span>
                  <span className="font-sans text-xl font-bold text-[#10B981]">{heartRate} bpm</span>
                </div>
              )}
            </>}
            {session.sportKey === 'jiujitsu' && <>
              {jiujitsuGiLabel && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Modalidade</span>
                  <span className="font-sans text-base font-bold text-[#E11D48] ">
                    {jiujitsuGiLabel}
                  </span>
                </div>
              )}
              {jiujitsuSessionType && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Tipo de Treino</span>
                  <span className="font-sans text-base font-bold text-[#F1F5F9] ">
                    {jiujitsuSessionType === 'class' || jiujitsuSessionType === 'technique' ? 'Técnica / Aula' :
                     jiujitsuSessionType === 'sparring' ? 'Rola / Sparring' :
                     jiujitsuSessionType === 'drilling' ? 'Drilling' :
                     jiujitsuSessionType === 'open_mat' ? 'Open Mat' :
                     jiujitsuSessionType === 'seminar' ? 'Seminário' :
                     jiujitsuSessionType === 'competition' ? 'Competição' : jiujitsuSessionType}
                  </span>
                </div>
              )}
              {session.metrics.beltRank && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Graduação</span>
                  <span className="font-sans text-base font-bold text-[#F1F5F9] capitalize">
                    Faixa {session.metrics.beltRank === 'white' ? 'Branca' :
                           session.metrics.beltRank === 'blue' ? 'Azul' :
                           session.metrics.beltRank === 'purple' ? 'Roxa' :
                           session.metrics.beltRank === 'brown' ? 'Marrom' :
                           session.metrics.beltRank === 'black' ? 'Preta' : session.metrics.beltRank}
                    {session.metrics.beltDegree != null ? ` · ${session.metrics.beltDegree}º Grau` : ''}
                  </span>
                </div>
              )}
              {session.metrics.roundsCount != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Rolas</span>
                  <span className="font-sans text-xl font-bold text-[#E11D48]">{session.metrics.roundsCount}</span>
                </div>
              )}
              {session.metrics.submissionsLanded != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Finalizações Aplicadas</span>
                  <span className="font-sans text-xl font-bold text-[#E11D48]">{session.metrics.submissionsLanded}</span>
                </div>
              )}
              {session.metrics.submissionsReceived != null && (
                <div className="flex flex-col gap-1 border-l-2 border-[#E11D48] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Finalizações Sofridas</span>
                  <span className="font-sans text-xl font-bold text-[#94A3B8]">{session.metrics.submissionsReceived}</span>
                </div>
              )}
              {Array.isArray(session.metrics.techniquesFocus) && session.metrics.techniquesFocus.length > 0 && (
                <div className="flex flex-col gap-2 border-l-2 border-[#E11D48] pl-3 col-span-2 mt-1">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#E11D48]" />
                    <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider">
                      Diário Técnico • Fundamentos Praticados
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {session.metrics.techniquesFocus.map((tech: string) => (
                      <span
                        key={tech}
                        className="px-2.5 py-0.5 rounded-[3px] bg-[#E11D48]/15 border border-[#E11D48]/40 text-[#F1F5F9] font-mono text-xs"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>}
            {session.sportKey === 'boxing' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#FF6B35] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Rounds</span>
                <span className="font-sans text-xl font-bold text-[#F1F5F9]">{session.metrics.roundsCount}</span>
              </div>
              <div className="flex flex-col gap-1 border-l-2 border-[#FF6B35] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Golpes Est.</span>
                <span className="font-sans text-xl font-bold text-[#FF6B35]">{session.metrics.punchesThrownEstimate || '--'}</span>
              </div>
              {session.metrics.focusArea && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FF6B35] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Foco</span>
                  <span className="font-sans text-sm font-bold text-[#FF6B35] ">{String(session.metrics.focusArea).replace('_', ' ')}</span>
                </div>
              )}
              {session.metrics.sparring && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FF6B35] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Sparring</span>
                  <span className="font-sans text-xl font-bold text-[#FF6B35]">Sim</span>
                </div>
              )}
              {Array.isArray(session.metrics.techniquesFocus) && session.metrics.techniquesFocus.length > 0 && (
                <div className="flex flex-col gap-2 border-l-2 border-[#FF6B35] pl-3 col-span-2 mt-1">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#FF6B35]" />
                    <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider">
                      Diário Técnico • Fundamentos Praticados
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {session.metrics.techniquesFocus.map((tech: string) => (
                      <span
                        key={tech}
                        className="px-2.5 py-0.5 rounded-[3px] bg-[#FF6B35]/15 border border-[#FF6B35]/40 text-[#F1F5F9] font-mono text-xs"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>}
            {session.sportKey === 'strength' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#9B7BFF] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Volume</span>
                <span className="font-sans text-xl font-bold text-[#F1F5F9]">{formatWeight(session.metrics.totalVolumeKg || 0, 0)}</span>
              </div>
              <div className="flex flex-col gap-1 border-l-2 border-[#9B7BFF] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Séries</span>
                <span className="font-sans text-xl font-bold text-[#9B7BFF]">{session.metrics.totalSets}</span>
              </div>
              {session.metrics.totalReps !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#9B7BFF] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Repetições</span>
                  <span className="font-sans text-xl font-bold text-[#9B7BFF]">{session.metrics.totalReps}</span>
                </div>
              )}
            </>}
            {session.sportKey === 'football' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#C8FF47] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Gols</span>
                <span className="font-sans text-xl font-bold text-[#C8FF47]">{session.metrics.goals || 0}</span>
              </div>
              <div className="flex flex-col gap-1 border-l-2 border-[#C8FF47] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Assistências</span>
                <span className="font-sans text-xl font-bold text-[#C8FF47]">{session.metrics.assists || 0}</span>
              </div>
              {session.metrics.matchResult && (
                <div className="flex flex-col gap-1 border-l-2 border-[#C8FF47] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Resultado</span>
                  <span className="font-sans text-sm font-bold text-[#C8FF47] ">
                    {session.metrics.matchResult === 'win' ? 'Vitória' : session.metrics.matchResult === 'loss' ? 'Derrota' : 'Empate'}
                  </span>
                </div>
              )}
              {session.metrics.position && (
                <div className="flex flex-col gap-1 border-l-2 border-[#C8FF47] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Posição</span>
                  <span className="font-sans text-sm font-bold text-[#C8FF47] ">{session.metrics.position}</span>
                </div>
              )}
            </>}
            {session.sportKey === 'futevolei' && <>
              <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Sets</span>
                <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.setsCount}</span>
              </div>
              {session.metrics.setsWon !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Sets Vencidos</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.setsWon}</span>
                </div>
              )}
              {session.metrics.successfulReceptions !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Recepções</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.successfulReceptions}</span>
                </div>
              )}
              {session.metrics.successfulSets !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Levantadas</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.successfulSets}</span>
                </div>
              )}
              {session.metrics.successfulAttacks !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Ataques</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.successfulAttacks}</span>
                </div>
              )}
              {session.metrics.serves !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Saques</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.serves}</span>
                </div>
              )}
              {session.metrics.aces !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Aces</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.aces}</span>
                </div>
              )}
              {session.metrics.attackErrors !== undefined && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Erros de Ataque</span>
                  <span className="font-sans text-xl font-bold text-[#FFB800]">{session.metrics.attackErrors}</span>
                </div>
              )}
              {session.metrics.partnerName && (
                <div className="flex flex-col gap-1 border-l-2 border-[#FFB800] pl-3">
                  <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Dupla</span>
                  <span className="font-sans text-sm font-bold text-[#FFB800] truncate">{session.metrics.partnerName}</span>
                </div>
              )}
              {Array.isArray(session.metrics.techniquesFocus) && session.metrics.techniquesFocus.length > 0 && (
                <div className="flex flex-col gap-2 border-l-2 border-[#FFB800] pl-3 col-span-2 mt-1">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#FFB800]" />
                    <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider">
                      Diário Técnico • Fundamentos Praticados
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {session.metrics.techniquesFocus.map((tech: string) => (
                      <span
                        key={tech}
                        className="px-2.5 py-0.5 rounded-[3px] bg-[#FFB800]/15 border border-[#FFB800]/40 text-[#F1F5F9] font-mono text-xs"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>}
            {session.sportKey === 'fitdance' && (() => {
              const durationMin = Math.max(1, Math.round(session.durationSeconds / 60));
              const formatKey = (session.metrics.classFormat || 'academy_class') as FitDanceClassFormat;
              const formatLabel = FITDANCE_CLASS_FORMAT_LABELS[formatKey] || formatKey;
              const kcalPerMin =
                session.metrics.kcalPerMinute ??
                (session.metrics.caloriesBurned
                  ? calculateKcalPerMinute(Number(session.metrics.caloriesBurned), durationMin)
                  : 0);
              const avgMinPerSong =
                session.metrics.avgMinutesPerSong ??
                (session.metrics.songsCount
                  ? calculateAvgMinutesPerSong(durationMin, Number(session.metrics.songsCount))
                  : 0);
              const intensityLabel =
                session.metrics.intensityIndex ??
                calculateFitDanceIntensityIndex(session.rpe, heartRate);

              return (
                <>
                  <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                    <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Formato da Aula</span>
                    <span className="font-sans text-base font-bold text-[#F1F5F9]">{formatLabel}</span>
                  </div>
                  {intensityLabel && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Intensidade</span>
                      <span className="font-sans text-base font-bold text-[#A78BFA]">{intensityLabel}</span>
                    </div>
                  )}
                  {session.metrics.caloriesBurned != null && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Gasto Calórico</span>
                      <span className="font-sans text-xl font-bold text-[#F1F5F9]">
                        {Math.round(Number(session.metrics.caloriesBurned))} kcal
                      </span>
                    </div>
                  )}
                  {kcalPerMin > 0 && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Densidade Metabólica</span>
                      <span className="font-sans text-xl font-bold text-[#A78BFA]">{kcalPerMin} kcal/min</span>
                    </div>
                  )}
                  {session.metrics.songsCount != null && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Coreografias / Músicas</span>
                      <span className="font-sans text-xl font-bold text-[#F1F5F9]">
                        {session.metrics.songsCount}
                        {avgMinPerSong > 0 ? (
                          <span className="font-mono text-xs text-[#94A3B8] ml-1.5">
                            ({avgMinPerSong} min/música)
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}
                  {session.metrics.choreographyMastery != null && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Domínio Coreográfico</span>
                      <span className="font-sans text-base font-bold text-[#A78BFA]">
                        {session.metrics.choreographyMastery}/5 •{' '}
                        {FITDANCE_MASTERY_LABELS[
                          session.metrics.choreographyMastery as FitDanceChoreographyMastery
                        ] || ''}
                      </span>
                    </div>
                  )}
                  {heartRate != null && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Frequência Cardíaca</span>
                      <span className="font-sans text-xl font-bold text-[#F1F5F9]">
                        {heartRate} bpm
                        {session.metrics.maxHeartRate ? (
                          <span className="font-mono text-xs text-[#94A3B8] ml-1.5">
                            (máx {session.metrics.maxHeartRate})
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}
                  {session.metrics.stepsCount != null && (
                    <div className="flex flex-col gap-1 border-l-2 border-[#A78BFA] pl-3">
                      <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Passos</span>
                      <span className="font-sans text-xl font-bold text-[#F1F5F9]">
                        {Number(session.metrics.stepsCount).toLocaleString('pt-BR')}
                      </span>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </Card>
      )}

      {/* Trajeto GPS & Altimetria (somente para sessões gravadas com GPS ou importadas de .GPX) */}
      {session.routeSummary && (
        <>
          <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col gap-3">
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
                    onClick={() => setRouteMapMode(mode.id)}
                    className={clsx(
                      'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold transition-colors cursor-pointer',
                      routeMapMode === mode.id
                        ? 'bg-[#151E2C] text-[#F1F5F9]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {routeMapMode === 'pace' && (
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
              encodedPolyline={session.routeSummary.encodedPolyline}
              streamPoints={routeStream}
              sportSlug={(session.sportKey === 'cycling' ? 'cycling' : 'running') as GpsSportSlug}
              colorMode={routeMapMode}
              hideEndpoints200m={hideEndpoints200m}
              height={280}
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
          </Card>

          {routeStream.length >= 2 && (
            <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col gap-3">
              <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">
                {session.sportKey === 'cycling'
                  ? 'Elevação × Velocidade'
                  : 'Elevação × Ritmo'}
              </h2>
              <GpsElevationPaceChart
                streamPoints={routeStream}
                sportSlug={(session.sportKey === 'cycling' ? 'cycling' : 'running') as GpsSportSlug}
              />
            </Card>
          )}
        </>
      )}

      {/* Parciais por km (Corrida + Ciclismo GPS quando existirem) */}
      {session.sportKey === 'running' && (
        <>
          <RunningSplitsCard
            splits={session.metrics?.splits}
            sessionDistanceMeters={
              session.metrics?.distanceMeters ?? Math.round(runningDistKm * 1000)
            }
            sessionDurationSeconds={session.durationSeconds}
            onEdit={() => setIsEditingSplits(true)}
          />
          <EditRunningSplitsSheet
            isOpen={isEditingSplits}
            initialSplits={session.metrics?.splits}
            sessionDistanceKm={runningDistKm}
            sessionDurationSeconds={session.durationSeconds}
            isSaving={isSavingSplits}
            onClose={() => setIsEditingSplits(false)}
            onSave={handleSaveRunningSplits}
          />
        </>
      )}

      {session.sportKey === 'cycling' &&
        Array.isArray(session.metrics?.splits) &&
        session.metrics.splits.length > 0 && (
          <RunningSplitsCard
            splits={session.metrics.splits}
            sessionDistanceMeters={Math.round(cyclingDistKm * 1000)}
            sessionDurationSeconds={session.durationSeconds}
          />
        )}

      {/* Notes */}
      {session.notes && (
        <Card className="p-5 bg-[#151E2C] border-white/[0.06]">
          <h2 className="font-mono text-[10px] text-[#CBD5E1] uppercase tracking-widest mb-3">Notas Táticas</h2>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">{session.notes}</p>
        </Card>
      )}

      {/* Delete Confirm Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="p-6 max-w-sm w-full bg-[#0E1520] border-[#FF6B4A]/30 flex flex-col gap-4">
            <h3 className="font-sans text-lg font-bold text-[#FF6B4A] ">Excluir Sessão?</h3>
            <p className="font-mono text-xs text-[#CBD5E1]">Esta ação é irreversível. Os dados de telemetria desta sessão serão permanentemente removidos.</p>
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={() => setShowDeleteConfirm(false)} className="flex-1">Cancelar</Button>
              <Button
                variant="tactile"
                isLoading={isDeleting}
                onClick={handleDelete}
                className="flex-1 bg-[#FF6B4A]/20 text-[#FF6B4A] border-[#FF6B4A]/30 hover:bg-[#FF6B4A]/30"
              >
                Confirmar Exclusão
              </Button>
            </div>
          </Card>
        </div>
      )}

      {showShareSheet && (
        <ShareCardSheet
          isOpen={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          payload={buildWorkoutShareCardData(session, {
            athlete: buildAthleteSignature({ name: user?.name, ranking }),
            userSports,
          })}
        />
      )}
    </div>
  );
};
