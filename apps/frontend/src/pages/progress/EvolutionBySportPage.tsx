import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { ArrowLeft, TrendingUp, TrendingDown, Minus, AlertTriangle, AlertCircle, Info, BookOpen, Clock, CheckCircle2 } from 'lucide-react';
import { apiClient } from '../../lib/api';
import type { SportProgressDTO, SportProgressV2 } from '@pacelog/shared';
import { SPORT_LABELS, formatDuration } from '../../lib/utils';
import { useSettings } from '../../hooks/useSettings';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

function directionLabel(direction: string): string {
  if (direction === 'higher_is_better') return '↑ maior é melhor';
  if (direction === 'lower_is_better') return '↓ menor é melhor';
  return '→ variação neutra';
}

// ==========================================
// PÁGINA
// ==========================================

export const EvolutionBySportPage: React.FC = () => {
  const { sportKey } = useParams<{ sportKey: string }>();
  const navigate = useNavigate();
  const { settings, userSports, formatPace, formatSpeed, formatWeight, formatDistance } = useSettings();
  const [data, setData] = useState<SportProgressDTO | null>(null);
  const [v2Data, setV2Data] = useState<SportProgressV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const sportName = React.useMemo(() => {
    if (!sportKey) return '';
    const found = userSports.find((s) => s.sportKey === sportKey);
    return found?.displayName || SPORT_LABELS[sportKey] || sportKey;
  }, [sportKey, userSports]);

  const formatMetricValue = (value: number | null | undefined, unit: string, key: string): string => {
    if (value == null) return '—';
    if (key === 'paceSecondsPerKm') return formatPace(value);
    if (key === 'averageSpeedKmh' || unit === 'km/h') return formatSpeed(value);
    if (unit === '%') return `${value.toFixed(1)}%`;
    if (unit === 'kg' || key === 'totalVolumeKg') return formatWeight(value, 0);
    if (unit === 'km') return formatDistance(value, 1);
    if (unit === 'AU') return `${value} AU`;
    if (unit === 'kcal/min') return `${value.toFixed(1)} kcal/min`;
    if (unit === '/5') return `${value}/5`;
    return `${value} ${unit}`;
  };

  useEffect(() => {
    async function fetchSportProgress() {
      if (!sportKey) return;
      try {
        const [legacyData, progressV2] = await Promise.all([
          apiClient<SportProgressDTO>(`/api/progress/sports/${sportKey}`).catch(() => null),
          apiClient<SportProgressV2>(`/api/progress/by-sport/${sportKey}`).catch(() => null),
        ]);
        if (legacyData) setData(legacyData);
        if (progressV2) setV2Data(progressV2);
      } catch (err: any) {
        setError(err.message || 'Erro ao carregar telemetria do esporte');
      } finally {
        setLoading(false);
      }
    }
    fetchSportProgress();
  }, [sportKey]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#C8FF47]" />
      </div>
    );
  }

  if (error || (!data && !v2Data)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
        <AlertTriangle className="h-10 w-10 text-[#FF6B35]" />
        <p className="font-mono text-sm text-[#94A3B8] uppercase">{error || 'Dados indisponíveis'}</p>
        <button onClick={() => navigate(-1)} className="text-[#5CA9E6] font-mono text-xs hover:underline">
          Voltar
        </button>
      </div>
    );
  }

  const chartData = data?.weeklyTrend.map(point => ({
    name: point.weekLabel,
    Carga: point.totalLoad,
    Volume: point.sportVolume || 0,
    Sessoes: point.sessionsCount,
  })) ?? [];

  const comparison = v2Data?.comparison;
  const hasComparison = !!comparison && v2Data?.confidence !== 'low';
  const varPercent = comparison?.relativeChangePercent ?? 0;
  const isNeutral = v2Data?.primaryMetricDirection === 'neutral';
  const isImprovement = varPercent > 0;

  const VarIcon = isNeutral ? Minus : isImprovement ? TrendingUp : TrendingDown;
  const varColor = isNeutral ? 'text-[#F1F5F9]' : isImprovement ? 'text-[#C8FF47]' : 'text-[#FF6B35]';

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#0E1520] border border-white/[0.06] p-3 rounded shadow-lg">
          <p className="font-mono text-[10px] text-[#CBD5E1] uppercase mb-2">{label}</p>
          <div className="flex flex-col gap-1">
            <p className="font-sans text-sm text-[#F1F5F9]">
              <span className="text-[#5CA9E6] font-bold">Carga (sRPE-TL):</span> {payload[0]?.value} AU
            </p>
            {payload[1] && payload[1].value > 0 && (
              <p className="font-sans text-sm text-[#F1F5F9]">
                <span className="text-[#C8FF47] font-bold">Volume:</span> {payload[1].value}
              </p>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-6 font-sans max-w-4xl mx-auto w-full pb-20">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-white/[0.06] pb-4">
        <button
          onClick={() => navigate('/progress')}
          className="p-2 rounded-full hover:bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] ">
            Evolução: {sportName}
          </h1>
          <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase">
            6 Semanas de Telemetria
          </p>
        </div>
      </div>

      {/* ==========================================
          SEÇÃO V2 — MÉTRICA PRINCIPAL COM CONTEXTO
          Nunca compara métricas entre esportes diferentes.
      ========================================== */}
      {v2Data && (
        <Card className="p-6 border-white/[0.06] bg-[#151E2C] flex flex-col gap-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">
                Métrica principal
              </p>
              <p className="font-sans text-lg font-bold text-[#F1F5F9] mt-1">
                {v2Data.primaryMetricLabel || '—'}
              </p>
              {v2Data.primaryMetricDirection && (
                <p className="font-mono text-[10px] text-[#4A5568] mt-0.5">
                  {directionLabel(v2Data.primaryMetricDirection)}
                </p>
              )}
            </div>
            <span className="font-mono text-[10px] text-[#94A3B8] border border-white/[0.06] rounded-full px-2 py-0.5">
              {v2Data.sessionsCount} sessões
            </span>
          </div>

          {/* Valor atual */}
          {comparison?.currentValue != null && (
            <div className="flex items-end gap-2">
              <span className="font-sans text-4xl font-bold text-[#F1F5F9]">
                {formatMetricValue(comparison.currentValue, v2Data.primaryMetricUnit, v2Data.primaryMetricKey)}
              </span>
            </div>
          )}

          {/* Variação vs baseline */}
          {hasComparison && comparison && (
            <div className="flex items-center gap-3">
              <VarIcon className={`h-4 w-4 ${varColor}`} />
              <span className={`font-mono text-base font-bold ${varColor}`}>
                {varPercent > 0 ? '+' : ''}{varPercent.toFixed(1)}%
              </span>
              <span className="font-mono text-xs text-[#94A3B8]">
                vs período anterior ({comparison.baselinePeriod.label})
              </span>
            </div>
          )}

          {/* Baseline */}
          {hasComparison && comparison && (
            <div className="flex gap-6 border-t border-white/[0.06] pt-3">
              <div>
                <p className="font-mono text-[10px] text-[#94A3B8] uppercase">Atual ({comparison.currentPeriod.label})</p>
                <p className="font-mono text-sm text-[#F1F5F9]">
                  {formatMetricValue(comparison.currentValue, v2Data.primaryMetricUnit, v2Data.primaryMetricKey)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-[#94A3B8] uppercase">Baseline ({comparison.baselinePeriod.label})</p>
                <p className="font-mono text-sm text-[#F1F5F9]">
                  {formatMetricValue(comparison.baselineValue, v2Data.primaryMetricUnit, v2Data.primaryMetricKey)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-[#94A3B8] uppercase">Confiança</p>
                <p className="font-mono text-sm text-[#F1F5F9] capitalize">{comparison.confidence}</p>
              </div>
            </div>
          )}

          {/* Dados insuficientes */}
          {v2Data.confidence === 'low' && (
            <div className="flex items-center gap-2 text-[#94A3B8] border-t border-white/[0.06] pt-3">
              <AlertCircle className="h-4 w-4" />
              <span className="font-mono text-xs">Dados insuficientes para gerar comparação confiável.</span>
            </div>
          )}

          {/* Nota para musculação */}
          {sportKey === 'strength' && hasComparison && varPercent > 0 && (
            <div className="flex items-start gap-2 bg-[#1C2738]/50 p-3 rounded-lg">
              <Info className="h-3.5 w-3.5 text-[#94A3B8] mt-0.5 shrink-0" />
              <p className="font-mono text-[10px] text-[#94A3B8]">
                Aumento de volume não implica automaticamente melhora de força. Observe RPE e progressão por exercício.
              </p>
            </div>
          )}

          {/* Nota para jiu-jitsu */}
          {sportKey === 'jiujitsu' && hasComparison && (
            <div className="flex items-start gap-2 bg-[#1C2738]/50 p-3 rounded-lg">
              <Info className="h-3.5 w-3.5 text-[#94A3B8] mt-0.5 shrink-0" />
              <p className="font-mono text-[10px] text-[#94A3B8]">
                Volume de rolas e consistência no tatame são os sinais principais de progresso. Submissões sofridas fazem parte do aprendizado.
              </p>
            </div>
          )}

          {/* Nota para fitdance */}
          {sportKey === 'fitdance' && hasComparison && (
            <div className="flex items-start gap-2 bg-[#1C2738]/50 p-3 rounded-lg">
              <Info className="h-3.5 w-3.5 text-[#94A3B8] mt-0.5 shrink-0" />
              <p className="font-mono text-[10px] text-[#94A3B8]">
                Constância semanal, fluidez nas coreografias e densidade metabólica (kcal/min) indicam evolução aeróbica e coordenativa.
              </p>
            </div>
          )}

          {/* Evidências */}
          {v2Data.evidence.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-white/[0.06] pt-3">
              {v2Data.evidence.map((e, i) => (
                <p key={i} className="font-mono text-[10px] text-[#94A3B8] flex items-start gap-2">
                  <span className="text-[#4A5568]">→</span>
                  {e}
                </p>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* KPI Cards legados */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 border-white/[0.06] flex flex-col gap-1 bg-[#151E2C]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-widest">Sessões Totais</span>
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">{data.totalSessions}</span>
          </Card>
          <Card className="p-4 border-white/[0.06] flex flex-col gap-1 bg-[#151E2C]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-widest">Tempo Total</span>
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">{formatDuration(data.totalDurationSeconds)}</span>
          </Card>
          <Card className="p-4 border-white/[0.06] flex flex-col gap-1 bg-[#151E2C]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-widest">Carga Total (6 sem)</span>
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">{data.totalSessionalLoad} AU</span>
          </Card>
          {Object.entries(data.sportSpecificHighlights).slice(0, 1).map(([key, value]) => (
            <Card key={key} className="p-4 border-white/[0.06] flex flex-col gap-1 bg-[#151E2C]">
              <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-widest">
                {key.replace(/([A-Z])/g, ' $1').trim()}
              </span>
              <span className="font-sans text-2xl font-bold text-[#F1F5F9]">{value as React.ReactNode}</span>
            </Card>
          ))}
        </div>
      )}

      {/* Gráfico de Carga */}
      {chartData.length > 0 && (
        <Card className="p-6 border-white/[0.06]">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-5 w-5 text-[#5CA9E6]" />
            <h2 className="font-sans text-sm font-bold text-[#CBD5E1] tracking-wider">
              Carga sRPE-TL vs Volume
            </h2>
          </div>
          <p className="font-mono text-[10px] text-[#4A5568] mb-4">
            Carga em AU (Unidades Arbitrárias) · Volume em {
              sportKey === 'running' || sportKey === 'cycling'
                ? settings?.distanceUnit || 'km'
                : sportKey === 'strength'
                  ? settings?.weightUnit || 'kg'
                  : sportKey === 'jiujitsu'
                    ? 'rolas'
                    : sportKey === 'boxing'
                      ? 'rounds'
                      : sportKey === 'fitdance'
                        ? 'músicas / min'
                        : 'unidade'
            }
          </p>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCarga" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00DFFC" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0088A8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#A6F61A" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#00DFFC" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#94A3B8" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="Carga" stroke="#00DFFC" strokeWidth={2.5} fillOpacity={1} fill="url(#colorCarga)" />
                <Area type="monotone" dataKey="Volume" stroke="#A6F61A" strokeWidth={2} fillOpacity={1} fill="url(#colorVolume)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <p className="font-mono text-[9px] text-[#4A5568] mt-3">
            Carga e volume são métricas de esportes diferentes — nunca somadas entre modalidades.
          </p>
        </Card>
      )}

      {/* ==========================================
          DIÁRIO TÉCNICO & REPERTÓRIO DE FUNDAMENTOS
          (Jiu-Jitsu, Boxe, Futevôlei)
      ========================================== */}
      {sportKey && ['jiujitsu', 'boxing', 'futevolei'].includes(sportKey) && (
        <Card className="p-6 border-white/[0.06] bg-[#151E2C] flex flex-col gap-5">
          <div className="flex items-start justify-between flex-wrap gap-3 border-b border-white/[0.06] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[3px] bg-[#0E1520] border border-white/[0.06] flex items-center justify-center">
                <BookOpen className="h-4 w-4 text-[#C8FF47]" />
              </div>
              <div>
                <h2 className="font-sans text-base font-bold text-[#F1F5F9] ">
                  Diário Técnico & Repertório de Fundamentos
                </h2>
                <p className="font-mono text-[10px] text-[#94A3B8] uppercase">
                  Frequência de prática e radar de fundamentos esquecidos (últimos 180 dias)
                </p>
              </div>
            </div>

            {data?.techniqueRepertoire && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] px-2.5 py-1 rounded-[3px] bg-[#0E1520] border border-white/[0.06] text-[#CBD5E1]">
                  <strong className="text-[#C8FF47]">{data.techniqueRepertoire.uniqueTechniquesCount}</strong> fundamentos mapeados
                </span>
                <span className="font-mono text-[10px] px-2.5 py-1 rounded-[3px] bg-[#0E1520] border border-white/[0.06] text-[#CBD5E1]">
                  <strong className="text-[#5CA9E6]">{data.techniqueRepertoire.totalTaggedSessions}</strong> treinos com tags
                </span>
              </div>
            )}
          </div>

          {!data?.techniqueRepertoire || data.techniqueRepertoire.uniqueTechniquesCount === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 bg-[#0E1520] border border-dashed border-white/[0.06] rounded-[4px] gap-2 text-center">
              <p className="font-mono text-xs text-[#CBD5E1] uppercase">
                Nenhum fundamento registrado ainda em {sportName}
              </p>
              <p className="font-sans text-xs text-[#94A3B8] max-w-md">
                Ao registrar ou editar uma sessão de {sportName}, marque os chips dos fundamentos praticados no <strong className="text-[#C8FF47]">Diário Técnico</strong> para acompanhar sua frequência e identificar posições negligenciadas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Fundamentos Mais Afiados */}
              <div className="flex flex-col gap-3 p-4 bg-[#0E1520] border border-white/[0.06] rounded-[4px]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#C8FF47]" />
                  <h3 className="font-mono text-[11px] font-bold text-[#C8FF47] uppercase tracking-wider">
                    Mais Praticados (Arsenal Principal)
                  </h3>
                </div>

                <div className="flex flex-col gap-2.5">
                  {data.techniqueRepertoire.mostPracticed.map((tech) => {
                    const maxCount = Math.max(
                      1,
                      data.techniqueRepertoire?.mostPracticed[0]?.count || 1
                    );
                    const pct = Math.max(12, Math.round((tech.count / maxCount) * 100));
                    return (
                      <div key={tech.name} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-sans font-medium text-[#F1F5F9] truncate">
                            {tech.name}
                          </span>
                          <span className="font-mono text-[10px] text-[#94A3B8]">
                            <strong className="text-[#C8FF47]">{tech.count}x</strong> •{' '}
                            {tech.daysSinceLastPractice === 0
                              ? 'hoje'
                              : `há ${tech.daysSinceLastPractice}d`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-[#151E2C] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#C8FF47] rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Fundamentos Negligenciados (> 14 dias sem praticar) */}
              <div className="flex flex-col gap-3 p-4 bg-[#0E1520] border border-white/[0.06] rounded-[4px]">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#FFB800]" />
                  <h3 className="font-mono text-[11px] font-bold text-[#FFB800] uppercase tracking-wider">
                    Radar de Manutenção (&gt;14 dias sem treino)
                  </h3>
                </div>

                {data.techniqueRepertoire.neglected.length === 0 ? (
                  <div className="flex flex-col justify-center flex-1 p-3 bg-[#151E2C] border border-white/[0.06] rounded-[3px]">
                    <p className="font-mono text-xs text-[#C8FF47]">
                      Repertório em dia!
                    </p>
                    <p className="font-sans text-xs text-[#94A3B8] mt-1">
                      Todos os fundamentos registrados foram praticados nos últimos 14 dias.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {data.techniqueRepertoire.neglected.slice(0, 6).map((tech) => (
                      <div
                        key={tech.name}
                        className="flex items-center justify-between p-2.5 bg-[#151E2C] border border-[#FFB800]/30 rounded-[3px]"
                      >
                        <div className="flex flex-col">
                          <span className="font-sans text-xs font-medium text-[#F1F5F9]">
                            {tech.name}
                          </span>
                          <span className="font-mono text-[10px] text-[#94A3B8]">
                            Praticado {tech.count}x no total
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-[2px] bg-[#FFB800]/15 text-[#FFB800] border border-[#FFB800]/40 font-mono text-[10px] font-bold">
                          há {tech.daysSinceLastPractice} dias
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Destaques específicos */}
      {data && Object.keys(data.sportSpecificHighlights).length > 1 && (
        <div>
          <h2 className="font-sans text-sm font-bold text-[#CBD5E1] tracking-wider mb-4 border-b border-white/[0.06] pb-2">
            Métricas Específicas
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {Object.entries(data.sportSpecificHighlights).slice(1).map(([key, value]) => (
              <Card key={key} className="p-4 border-white/[0.06] flex items-center justify-between">
                <span className="font-mono text-[10px] text-[#94A3B8] uppercase">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </span>
                <span className="font-sans text-lg font-bold text-[#C8FF47]">{value as React.ReactNode}</span>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
