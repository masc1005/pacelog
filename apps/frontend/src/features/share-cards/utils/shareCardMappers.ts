import {
  ATHLETIC_DOMAIN_META,
  BASE_RANKING_MAX_LEVEL,
  FITDANCE_CLASS_FORMAT_LABELS,
  PACE_CONSISTENCY_LABELS,
  RANK_UNIVERSE_LABELS,
  RUNNING_SPLIT_STRATEGY_LABELS,
  calcExerciseVolume,
  calcSessionVolumeBreakdown,
  calcValidSetsBreakdown,
  calculateRunningSplitsSummary,
  computeStrengthSessionRpeMetrics,
  estimateOneRepMax,
  formatRpePtBr,
  formatSplitDistanceLabel,
  formatSplitPace,
  isStimulusOnlySession,
  normalizeRunningSplits,
  resolveSportDomain,
  type BossDefeatedEventDTO,
  type CompletedStrengthSession,
  type DefeatedBossSummaryDTO,
  type FitDanceClassFormat,
  type RankUniverse,
  type RankingSummary,
  type SessionDTO,
  type UserSportDTO,
} from '@pacelog/shared';
import type { LevelUpEventDTO } from '../../ranking/components/LevelUpModal';
import { SPORT_META } from '../../../config/sportMeta';
import type {
  BossChronicleShareCardData,
  LevelUpShareCardData,
  ShareCardAthleteSignature,
  ShareCardKpiItem,
  WorkoutShareCardData,
  WorkoutVisualBlock,
} from '../types/shareCard.types';

function getInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'AT';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function buildAthleteSignature(input: {
  name?: string | null;
  ranking?: RankingSummary | null;
  rankLevel?: number | null;
  rankTitle?: string | null;
  rankAccentColor?: string | null;
}): ShareCardAthleteSignature {
  const name = (input.name || '').trim() || 'Atleta PaceLog';
  const tier = input.ranking?.overall?.tier;
  return {
    name,
    initials: getInitials(name),
    rankLevel: input.rankLevel ?? tier?.level ?? null,
    rankTitle: input.rankTitle ?? tier?.title ?? null,
    rankAccentColor: input.rankAccentColor ?? tier?.accentColor ?? '#C8FF47',
  };
}

function formatPtBrDate(iso?: string | Date | null): string {
  if (!iso) return 'Hoje';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Hoje';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDurationShort(durationSeconds?: number | null): string {
  const safe = Math.max(0, Math.round(durationSeconds || 0));
  const totalMinutes = Math.max(1, Math.round(safe / 60));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${hours}h`;
}

function formatNumberPtBr(value: number, maxDecimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function isCompletedStrengthSession(
  session: CompletedStrengthSession | SessionDTO
): session is CompletedStrengthSession {
  return (
    session.sportKey === 'strength' &&
    'exercises' in session &&
    Array.isArray((session as CompletedStrengthSession).exercises)
  );
}

const MUSCLE_GROUP_LABELS: Record<string, string> = {
  peito: 'Peito',
  costas: 'Costas',
  ombros: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebracos: 'Antebraços',
  quadriceps: 'Quadríceps',
  posteriores: 'Posteriores',
  gluteos: 'Glúteos',
  panturrilhas: 'Panturrilhas',
  abdomen: 'Abdômen',
  lombar: 'Lombar',
  corpo_inteiro: 'Full Body',
};

function formatMuscleGroup(raw: string): string {
  const key = raw.toLowerCase().trim();
  return MUSCLE_GROUP_LABELS[key] ?? raw.charAt(0).toUpperCase() + raw.slice(1);
}

function findTopOneRepMax(
  session: CompletedStrengthSession
): { exerciseName: string; valueKg: number } | null {
  let best: { exerciseName: string; valueKg: number } | null = null;
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      const estimated = estimateOneRepMax(set);
      if (estimated && estimated > 0 && (!best || estimated > best.valueKg)) {
        best = {
          exerciseName: exercise.exerciseNameSnapshot,
          valueKg: Math.round(estimated),
        };
      }
    }
  }
  if (!best && session.estimatedOneRepMax && session.estimatedOneRepMax > 0) {
    return {
      exerciseName: 'Pico da Sessão',
      valueKg: Math.round(session.estimatedOneRepMax),
    };
  }
  return best;
}

export interface BuildWorkoutShareCardContext {
  athlete?: ShareCardAthleteSignature | null;
  userSports?: UserSportDTO[];
}

export function buildWorkoutShareCardData(
  session: CompletedStrengthSession | SessionDTO,
  context: BuildWorkoutShareCardContext = {}
): WorkoutShareCardData {
  const dateIso =
    typeof session.startedAt === 'string'
      ? session.startedAt
      : session.startedAt instanceof Date
        ? session.startedAt.toISOString()
        : new Date().toISOString();
  const dateLabel = formatPtBrDate(dateIso);

  if (isCompletedStrengthSession(session)) {
    const volumeBreakdown = calcSessionVolumeBreakdown(session.exercises);
    const validSetsBreakdown = calcValidSetsBreakdown(session.exercises);
    const totalVolumeKg =
      session.totalVolumeKg !== undefined && session.totalVolumeKg !== null
        ? Math.round(session.totalVolumeKg)
        : Math.round(volumeBreakdown.totalVolumeKg ?? 0);
    const primaryVolumeKg =
      session.primaryVolumeKg !== undefined && session.primaryVolumeKg !== null
        ? Math.round(session.primaryVolumeKg)
        : Math.round(volumeBreakdown.primaryVolumeKg ?? 0);
    const stimulusVolumeKg =
      session.stimulusVolumeKg !== undefined && session.stimulusVolumeKg !== null
        ? Math.round(session.stimulusVolumeKg)
        : Math.round(volumeBreakdown.stimulusVolumeKg ?? 0);

    const primaryValidSets =
      session.primaryValidSets ?? validSetsBreakdown.primaryValidSets;
    const stimulusValidSets =
      session.stimulusValidSets ?? validSetsBreakdown.stimulusValidSets;
    const totalValidSets = primaryValidSets + stimulusValidSets;

    const durationMinutes = Math.max(1, session.durationSeconds / 60);
    const rpeMetrics = computeStrengthSessionRpeMetrics(
      session.exercises,
      durationMinutes,
      session.rpe
    );
    const effectiveRpe = rpeMetrics.effectiveSessionRpe ?? session.rpe ?? null;
    const effectiveSrpe =
      session.sRPE ??
      rpeMetrics.calculatedSrpe ??
      (effectiveRpe != null ? Math.round(effectiveRpe * durationMinutes) : null);

    const primaryGroups =
      session.primaryMuscleGroups && session.primaryMuscleGroups.length > 0
        ? session.primaryMuscleGroups.map(formatMuscleGroup)
        : [];
    const stimulusOnly = isStimulusOnlySession(session.exercises);
    const title = stimulusOnly
      ? 'Sessão de Estímulo'
      : primaryGroups.length > 0
        ? `Treino de ${primaryGroups.slice(0, 2).join(' & ')}`
        : 'Sessão de Musculação';

    const subtitle = `${session.exercises.length} ${
      session.exercises.length === 1 ? 'exercício' : 'exercícios'
    } • ${session.completedSets} séries concluídas`;

    const hasVolume = totalVolumeKg > 0;
    const heroMetric = hasVolume
      ? {
          label: 'VOLUME TOTAL MOVIMENTADO',
          value: formatNumberPtBr(totalVolumeKg),
          unit: 'kg',
        }
      : {
          label: 'TOTAL DE SÉRIES VÁLIDAS',
          value: String(totalValidSets || session.completedSets),
          unit: 'VL',
        };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      { label: 'SÉRIES VL', value: String(totalValidSets || session.completedSets) },
      {
        label: 'RPE MÉDIO',
        value: effectiveRpe != null ? formatRpePtBr(effectiveRpe) : '—',
        accentColor: effectiveRpe != null && effectiveRpe >= 8.5 ? '#FF6B4A' : '#38BDF8',
      },
      ...(effectiveSrpe != null
        ? [
            {
              label: 'CARGA sRPE',
              value: `${formatNumberPtBr(effectiveSrpe)} AU`,
              accentColor: '#C8FF47',
              telemetryOnly: true,
            },
          ]
        : []),
    ];

    const topOneRepMax = findTopOneRepMax(session);
    const hasStimulus = stimulusVolumeKg > 0 || stimulusValidSets > 0;

    let visualBlock: WorkoutVisualBlock;
    if (hasStimulus) {
      visualBlock = {
        type: 'strength_stimulus',
        primaryLabel: primaryGroups.length > 0 ? primaryGroups[0] : 'Foco Principal',
        primaryVolumeKg,
        primaryValidSets,
        stimulusLabel: 'Estímulo Complementar',
        stimulusVolumeKg,
        stimulusValidSets,
        topOneRepMax,
      };
    } else {
      const exerciseStats = session.exercises
        .map((ex) => {
          const vol = Math.round(calcExerciseVolume(ex) ?? 0);
          const completed = ex.sets.filter((s) => s.status === 'completed').length;
          return {
            name: ex.exerciseNameSnapshot,
            score: vol > 0 ? vol : completed,
            metricLabel: vol > 0 ? `${formatNumberPtBr(vol)} kg` : `${completed} séries`,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);

      const maxScore = Math.max(1, ...exerciseStats.map((item) => item.score));
      visualBlock = {
        type: 'strength_exercises',
        items: exerciseStats.map((item) => ({
          name: item.name,
          metricLabel: item.metricLabel,
          ratio: Math.max(0.2, item.score / maxScore),
        })),
        topOneRepMax,
      };
    }

    return {
      kind: 'workout',
      sportKey: 'strength',
      sportBadgeLabel: 'MUSCULAÇÃO',
      domainLabel: 'FORÇA',
      accentColor: '#C8FF47',
      title,
      subtitle,
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock,
      athlete: context.athlete ?? null,
    };
  }

  // Demais modalidades esportivas & customizadas (SessionDTO)
  const customSport = context.userSports?.find((s) => s.sportKey === session.sportKey);
  const baseMeta = SPORT_META[session.sportKey as keyof typeof SPORT_META];
  const sportName = customSport?.displayName || baseMeta?.name || session.sportKey || 'Treino';
  const domainId = resolveSportDomain(session.sportKey, customSport?.domain, sportName);
  const domainLabel = (ATHLETIC_DOMAIN_META[domainId]?.name ?? 'TREINO').toUpperCase();
  const accentColor = customSport?.color || baseMeta?.color || '#00DFFC';
  const metrics = session.metrics ?? {};
  const srpeValue =
    session.sessionalLoad > 0
      ? Math.round(session.sessionalLoad)
      : Math.round((Math.max(60, session.durationSeconds) / 60) * (session.rpe || 5));

  // CORRIDA
  if (session.sportKey === 'running') {
    const distanceMeters =
      typeof metrics.distanceMeters === 'number' && metrics.distanceMeters > 0
        ? metrics.distanceMeters
        : typeof metrics.distanceKm === 'number' && metrics.distanceKm > 0
          ? metrics.distanceKm * 1000
          : 0;
    const distanceKm = distanceMeters / 1000;
    const paceSecPerKm =
      typeof metrics.paceSecondsPerKm === 'number' && metrics.paceSecondsPerKm > 0
        ? metrics.paceSecondsPerKm
        : distanceKm > 0 && session.durationSeconds > 0
          ? Math.round(session.durationSeconds / distanceKm)
          : 0;

    const splits = normalizeRunningSplits(metrics.splits ?? []);
    const splitsSummary =
      splits.length >= 2
        ? calculateRunningSplitsSummary(splits, {
            distanceMeters: distanceMeters || undefined,
            durationSeconds: session.durationSeconds || undefined,
          })
        : null;

    const heroMetric =
      paceSecPerKm > 0
        ? {
            label: 'PACE MÉDIO DA SESSÃO',
            value: formatSplitPace(paceSecPerKm).replace('/km', '').trim(),
            unit: '/km',
          }
        : {
            label: 'TEMPO DE CORRIDA',
            value: formatDurationShort(session.durationSeconds),
          };

    const kpis: ShareCardKpiItem[] = [
      {
        label: 'DISTÂNCIA',
        value: distanceKm > 0 ? `${formatNumberPtBr(distanceKm, 2)} km` : '—',
      },
      { label: 'TEMPO', value: formatDurationShort(session.durationSeconds) },
      splitsSummary?.fastestSplit
        ? {
            label: 'MELHOR KM',
            value: formatSplitPace(splitsSummary.fastestSplit.paceSecondsPerKm),
            accentColor: '#C8FF47',
          }
        : {
            label: 'RPE',
            value: `${formatRpePtBr(session.rpe)}/10`,
            accentColor: '#38BDF8',
          },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    let visualBlock: WorkoutVisualBlock;
    if (splits.length >= 2 && splitsSummary) {
      const visibleSplits = splits.slice(0, 8);
      const extraSplitsCount = Math.max(0, splits.length - visibleSplits.length);
      const paces = visibleSplits
        .map((s) => s.paceSecondsPerKm)
        .filter((p) => Number.isFinite(p) && p > 0);
      const minPace = paces.length > 0 ? Math.min(...paces) : 240;
      const maxPace = paces.length > 0 ? Math.max(...paces) : 420;
      const paceRange = Math.max(15, maxPace - minPace);
      const bestOrder = splitsSummary.fastestSplit?.order ?? -1;

      visualBlock = {
        type: 'running_splits',
        strategyLabel: splitsSummary.splitStrategy
          ? RUNNING_SPLIT_STRATEGY_LABELS[splitsSummary.splitStrategy]
          : 'Parciais Registradas',
        consistencyLabel: splitsSummary.consistencyLevel
          ? PACE_CONSISTENCY_LABELS[splitsSummary.consistencyLevel]
          : null,
        extraSplitsCount,
        splits: visibleSplits.map((s) => {
          const isStandardKm = s.distanceMeters === 1000 && (s.splitType ?? 'normal') === 'normal';
          const normalizedSpeed =
            s.paceSecondsPerKm > 0
              ? 1 - (s.paceSecondsPerKm - minPace) / (paceRange * 1.35)
              : 0.5;
          return {
            label: isStandardKm ? `KM ${s.order}` : `#${s.order} ${formatSplitDistanceLabel(s.distanceMeters)}`,
            paceLabel: formatSplitPace(s.paceSecondsPerKm),
            ratio: Math.max(0.35, Math.min(1, normalizedSpeed)),
            isBest: s.order === bestOrder,
          };
        }),
      };
    } else {
      const highlights: Array<{ label: string; value: string; accentColor?: string }> = [
        { label: 'ESFORÇO PERCEBIDO', value: `RPE ${formatRpePtBr(session.rpe)} / 10` },
      ];
      if (metrics.avgHeartRate || metrics.averageHeartRate) {
        highlights.push({
          label: 'FC MÉDIA',
          value: `${Math.round(metrics.avgHeartRate ?? metrics.averageHeartRate)} bpm`,
        });
      }
      if (metrics.elevationGainMeters || metrics.elevationMeters) {
        highlights.push({
          label: 'GANHO DE ELEVAÇÃO',
          value: `+${Math.round(metrics.elevationGainMeters ?? metrics.elevationMeters)} m`,
        });
      }
      if (metrics.cadenceAvg) {
        highlights.push({ label: 'CADÊNCIA MÉDIA', value: `${Math.round(metrics.cadenceAvg)} spm` });
      }
      visualBlock = {
        type: 'highlights',
        sectionLabel: 'TELEMETRIA DE CORRIDA',
        items: highlights,
      };
    }

    const runningSubtitleParts = [
      distanceKm > 0 ? `${formatNumberPtBr(distanceKm, 2)} km` : null,
      formatDurationShort(session.durationSeconds),
      metrics.runningType ? String(metrics.runningType).toUpperCase() : null,
    ].filter(Boolean);

    const gpsRoute = session.routeSummary?.encodedPolyline
      ? {
          encodedPolyline: session.routeSummary.encodedPolyline,
          elevationGainMeters:
            session.routeSummary.elevationGainMeters ??
            metrics.elevationGainMeters ??
            metrics.elevationMeters ??
            0,
        }
      : null;

    return {
      kind: 'workout',
      sportKey: 'running',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: distanceKm > 0 ? `Corrida ${formatNumberPtBr(distanceKm, 1)} km` : 'Sessão de Corrida',
      subtitle: runningSubtitleParts.join(' • '),
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock,
      gpsRoute,
      athlete: context.athlete ?? null,
    };
  }

  // BOXE
  if (session.sportKey === 'boxing') {
    const rounds = Number(metrics.roundsCount || 0);
    const hasSparring = Boolean(metrics.sparring);
    const techniques: string[] = Array.isArray(metrics.techniquesFocus)
      ? metrics.techniquesFocus
      : [];

    const heroMetric =
      rounds > 0
        ? { label: 'ROUNDS CONCLUÍDOS', value: String(rounds), unit: rounds === 1 ? 'round' : 'rounds' }
        : { label: 'TEMPO DE TREINO', value: formatDurationShort(session.durationSeconds) };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      { label: 'SPARRING', value: hasSparring ? 'Sim' : 'Técnico' },
      { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10`, accentColor: '#F59E0B' },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    const highlightItems: Array<{ label: string; value: string; accentColor?: string }> = [
      {
        label: 'ESTRUTURA',
        value: rounds > 0 ? `${rounds} rounds • ${formatDurationShort(session.durationSeconds)}` : formatDurationShort(session.durationSeconds),
      },
      { label: 'MODO', value: hasSparring ? 'Com Sparring' : 'Saco / Manopla / Técnica' },
    ];
    if (techniques.length > 0) {
      highlightItems.push({
        label: 'FUNDAMENTOS',
        value: techniques.slice(0, 3).join(' • '),
        accentColor: '#00DFFC',
      });
    }

    return {
      kind: 'workout',
      sportKey: 'boxing',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: hasSparring ? 'Boxe • Sparring & Rounds' : 'Sessão de Boxe',
      subtitle: rounds > 0 ? `${rounds} rounds • ${formatDurationShort(session.durationSeconds)}` : formatDurationShort(session.durationSeconds),
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock: {
        type: 'highlights',
        sectionLabel: 'TELEMETRIA DE COMBATE',
        items: highlightItems,
      },
      athlete: context.athlete ?? null,
    };
  }

  // JIU-JITSU
  if (session.sportKey === 'jiujitsu') {
    const rounds = Number(metrics.roundsCount || 0);
    const giLabel =
      metrics.giType === 'gi' || metrics.gi === true
        ? 'Com Kimono (Gi)'
        : metrics.giType === 'nogi' || metrics.gi === false
          ? 'No-Gi'
          : 'Tatame';

    const heroMetric =
      rounds > 0
        ? { label: 'ROLAS CONCLUÍDOS', value: String(rounds), unit: rounds === 1 ? 'rola' : 'rolas' }
        : { label: 'TEMPO DE TATAME', value: formatDurationShort(session.durationSeconds) };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      { label: 'MODALIDADE', value: giLabel === 'Com Kimono (Gi)' ? 'Gi' : giLabel },
      { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10`, accentColor: '#F59E0B' },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    const highlightItems: Array<{ label: string; value: string; accentColor?: string }> = [
      { label: 'ESTILO', value: giLabel },
      { label: 'TEMPO NO TATAME', value: formatDurationShort(session.durationSeconds) },
    ];
    if (Array.isArray(metrics.techniquesFocus) && metrics.techniquesFocus.length > 0) {
      highlightItems.push({
        label: 'REPERTÓRIO',
        value: metrics.techniquesFocus.slice(0, 3).join(' • '),
        accentColor: '#00DFFC',
      });
    }

    return {
      kind: 'workout',
      sportKey: 'jiujitsu',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: `Jiu-Jitsu • ${giLabel}`,
      subtitle: rounds > 0 ? `${rounds} rolas • ${formatDurationShort(session.durationSeconds)}` : formatDurationShort(session.durationSeconds),
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock: {
        type: 'highlights',
        sectionLabel: 'TELEMETRIA DE TATAME',
        items: highlightItems,
      },
      athlete: context.athlete ?? null,
    };
  }

  // CICLISMO
  if (session.sportKey === 'cycling') {
    const distKm =
      typeof metrics.distanceKm === 'number'
        ? metrics.distanceKm
        : typeof metrics.distanceMeters === 'number'
          ? metrics.distanceMeters / 1000
          : 0;
    const avgSpeed =
      metrics.averageSpeedKmh ??
      metrics.avgSpeedKmh ??
      (distKm > 0 && session.durationSeconds > 0 ? distKm / (session.durationSeconds / 3600) : null);

    const heroMetric =
      distKm > 0
        ? { label: 'DISTÂNCIA PEDALADA', value: formatNumberPtBr(distKm, 1), unit: 'km' }
        : { label: 'TEMPO DE PEDAL', value: formatDurationShort(session.durationSeconds) };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      {
        label: 'VEL. MÉDIA',
        value: avgSpeed ? `${formatNumberPtBr(avgSpeed, 1)} km/h` : '—',
        accentColor: '#38BDF8',
      },
      { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10` },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    const highlightItems: Array<{ label: string; value: string }> = [
      { label: 'ESFORÇO PERCEBIDO', value: `RPE ${formatRpePtBr(session.rpe)} / 10` },
    ];
    if (metrics.elevationGainMeters) {
      highlightItems.push({ label: 'ALTIMETRIA', value: `+${Math.round(metrics.elevationGainMeters)} m` });
    }
    if (metrics.avgPowerWatts) {
      highlightItems.push({ label: 'POTÊNCIA MÉDIA', value: `${Math.round(metrics.avgPowerWatts)} W` });
    }

    const gpsRoute = session.routeSummary?.encodedPolyline
      ? {
          encodedPolyline: session.routeSummary.encodedPolyline,
          elevationGainMeters:
            session.routeSummary.elevationGainMeters ??
            metrics.elevationGainMeters ??
            0,
        }
      : null;

    return {
      kind: 'workout',
      sportKey: 'cycling',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: distKm > 0 ? `Pedal ${formatNumberPtBr(distKm, 1)} km` : 'Sessão de Ciclismo',
      subtitle: `${formatDurationShort(session.durationSeconds)}${avgSpeed ? ` • ${formatNumberPtBr(avgSpeed, 1)} km/h` : ''}`,
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock: { type: 'highlights', sectionLabel: 'TELEMETRIA DE CICLISMO', items: highlightItems },
      gpsRoute,
      athlete: context.athlete ?? null,
    };
  }

  // NATAÇÃO
  if (session.sportKey === 'swimming') {
    const meters = Number(metrics.totalDistanceMeters || metrics.distanceMeters || 0);
    const heroMetric =
      meters > 0
        ? { label: 'DISTÂNCIA NADADA', value: formatNumberPtBr(meters), unit: 'm' }
        : { label: 'TEMPO NA ÁGUA', value: formatDurationShort(session.durationSeconds) };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      {
        label: 'METROS',
        value: meters > 0 ? `${formatNumberPtBr(meters)} m` : '—',
        accentColor: '#38BDF8',
      },
      { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10` },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    const highlightItems: Array<{ label: string; value: string }> = [
      { label: 'ESFORÇO PERCEBIDO', value: `RPE ${formatRpePtBr(session.rpe)} / 10` },
    ];
    if (metrics.poolLengthMeters) {
      highlightItems.push({ label: 'PISCINA', value: `${metrics.poolLengthMeters} m` });
    }
    if (metrics.swolf) {
      highlightItems.push({ label: 'SWOLF', value: String(Math.round(metrics.swolf)) });
    }

    return {
      kind: 'workout',
      sportKey: 'swimming',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: meters > 0 ? `Natação • ${formatNumberPtBr(meters)} m` : 'Sessão de Natação',
      subtitle: formatDurationShort(session.durationSeconds),
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock: { type: 'highlights', sectionLabel: 'TELEMETRIA AQUÁTICA', items: highlightItems },
      athlete: context.athlete ?? null,
    };
  }

  // FITDANCE
  if (session.sportKey === 'fitdance') {
    const kcal = Number(metrics.caloriesBurned || 0);
    const songs = Number(metrics.songsCount || 0);
    const formatKey = (metrics.classFormat || 'academy_class') as FitDanceClassFormat;
    const formatLabel = FITDANCE_CLASS_FORMAT_LABELS[formatKey] || 'Aula FitDance';

    const heroMetric =
      kcal > 0
        ? { label: 'GASTO ENERGÉTICO', value: formatNumberPtBr(Math.round(kcal)), unit: 'kcal' }
        : songs > 0
          ? { label: 'MÚSICAS DANÇADAS', value: String(songs), unit: 'músicas' }
          : { label: 'DURAÇÃO DA AULA', value: formatDurationShort(session.durationSeconds) };

    const kpis: ShareCardKpiItem[] = [
      { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
      {
        label: songs > 0 ? 'MÚSICAS' : 'FORMATO',
        value: songs > 0 ? String(songs) : formatLabel.split(' ')[0],
      },
      { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10`, accentColor: '#A78BFA' },
      {
        label: 'CARGA sRPE',
        value: `${formatNumberPtBr(srpeValue)} AU`,
        accentColor: '#C8FF47',
        telemetryOnly: true,
      },
    ];

    const highlightItems: Array<{ label: string; value: string; accentColor?: string }> = [
      { label: 'FORMATO', value: formatLabel },
    ];
    if (kcal > 0) {
      highlightItems.push({ label: 'CALORIAS', value: `${formatNumberPtBr(Math.round(kcal))} kcal`, accentColor: '#C8FF47' });
    }
    if (metrics.choreographyMastery) {
      highlightItems.push({ label: 'DOMÍNIO', value: `${metrics.choreographyMastery} / 5` });
    }

    return {
      kind: 'workout',
      sportKey: 'fitdance',
      sportBadgeLabel: sportName.toUpperCase(),
      domainLabel,
      accentColor,
      title: metrics.title || formatLabel,
      subtitle: `${formatDurationShort(session.durationSeconds)}${songs > 0 ? ` • ${songs} músicas` : ''}`,
      dateLabel,
      dateIso,
      heroMetric,
      kpis,
      visualBlock: { type: 'highlights', sectionLabel: 'TELEMETRIA FITDANCE', items: highlightItems },
      athlete: context.athlete ?? null,
    };
  }

  // FUTEBOL, FUTEVÔLEI & ESPORTES CUSTOMIZADOS
  const setsCount = Number(metrics.setsCount || 0);
  const goals = Number(metrics.goals || 0);
  const distKm = Number(metrics.distanceKm || 0);

  const heroMetric =
    session.sportKey === 'futevolei' && setsCount > 0
      ? { label: 'SETS DISPUTADOS', value: String(setsCount), unit: setsCount === 1 ? 'set' : 'sets' }
      : distKm > 0
        ? { label: 'DISTÂNCIA REGISTRADA', value: formatNumberPtBr(distKm, 1), unit: 'km' }
        : { label: 'TEMPO EM ATIVIDADE', value: formatDurationShort(session.durationSeconds) };

  const kpis: ShareCardKpiItem[] = [
    { label: 'DURAÇÃO', value: formatDurationShort(session.durationSeconds) },
    { label: 'RPE', value: `${formatRpePtBr(session.rpe)}/10`, accentColor: '#38BDF8' },
    {
      label: 'CARGA sRPE',
      value: `${formatNumberPtBr(srpeValue)} AU`,
      accentColor: '#C8FF47',
      telemetryOnly: true,
    },
  ];

  const highlightItems: Array<{ label: string; value: string; accentColor?: string }> = [
    { label: 'MODALIDADE', value: sportName },
    { label: 'INTENSIDADE', value: `RPE ${formatRpePtBr(session.rpe)} / 10` },
  ];
  if (session.sportKey === 'football' && goals > 0) {
    highlightItems.push({ label: 'GOLS', value: String(goals), accentColor: '#C8FF47' });
  }
  if (session.sportKey === 'futevolei' && Array.isArray(metrics.techniquesFocus) && metrics.techniquesFocus.length > 0) {
    highlightItems.push({
      label: 'FUNDAMENTOS',
      value: metrics.techniquesFocus.slice(0, 3).join(' • '),
      accentColor: '#00DFFC',
    });
  }

  return {
    kind: 'workout',
    sportKey: session.sportKey,
    sportBadgeLabel: sportName.toUpperCase(),
    domainLabel,
    accentColor,
    title: `Sessão de ${sportName}`,
    subtitle: `${formatDurationShort(session.durationSeconds)} • RPE ${formatRpePtBr(session.rpe)}`,
    dateLabel,
    dateIso,
    heroMetric,
    kpis,
    visualBlock: {
      type: 'highlights',
      sectionLabel: 'TELEMETRIA DA SESSÃO',
      items: highlightItems,
    },
    athlete: context.athlete ?? null,
  };
}

export interface BuildLevelUpShareCardInput {
  event?: LevelUpEventDTO | null;
  ranking?: RankingSummary | null;
  sessionsCount?: number | null;
  streakDays?: number | null;
  athlete?: ShareCardAthleteSignature | null;
}

export function buildLevelUpShareCardData(input: BuildLevelUpShareCardInput): LevelUpShareCardData {
  const { event, ranking } = input;
  const currentTier = ranking?.overall?.tier;

  const newLevel = event?.newLevel ?? currentTier?.level ?? 1;
  const previousLevel = event?.previousLevel ?? Math.max(1, newLevel - 1);
  const ascensionLevel =
    newLevel > BASE_RANKING_MAX_LEVEL
      ? newLevel - BASE_RANKING_MAX_LEVEL
      : event?.isAscension
        ? Math.max(1, newLevel - BASE_RANKING_MAX_LEVEL)
        : 0;

  const universe: RankUniverse = event?.universe ?? currentTier?.universe ?? 'naruto';
  const universeLabel = (RANK_UNIVERSE_LABELS[universe] ?? String(universe)).toUpperCase();
  const newTitle = event?.newTitle ?? currentTier?.title ?? `Patamar ${newLevel}`;
  const tagline = event?.tagline ?? currentTier?.tagline ?? 'Evolução contínua com precisão.';
  const accentColor =
    ascensionLevel > 0
      ? '#9B7BFF'
      : event?.accentColor ?? currentTier?.accentColor ?? '#C8FF47';

  const eraLabel =
    ascensionLevel > 0
      ? `ASCENSÃO INFINITA • ★${ascensionLevel}`
      : (event?.eraName ?? ranking?.convergence?.eraName ?? `PATAMAR ${newLevel}`).toUpperCase();

  const athleteClass =
    ranking?.overall?.routeName ??
    ranking?.convergence?.classTitle ??
    ranking?.convergence?.routeName ??
    event?.routeName ??
    'ATLETA MULTIMODAL';

  const totalXp = event?.points ?? ranking?.overall?.points ?? 0;
  const bossesDefeated = ranking?.defeatedBosses?.length ?? 0;

  const chips: Array<{ label: string; value: string }> = [
    { label: 'XP TOTAL', value: `${formatNumberPtBr(totalXp)} pts` },
    ...(input.sessionsCount != null && input.sessionsCount > 0
      ? [{ label: 'SESSÕES', value: String(input.sessionsCount) }]
      : bossesDefeated > 0
        ? [{ label: 'BOSSES ✓', value: String(bossesDefeated) }]
        : [{ label: 'PATAMAR', value: `NV ${newLevel}` }]),
    ...(input.streakDays != null && input.streakDays > 0
      ? [{ label: 'OFENSIVA', value: `${input.streakDays}d` }]
      : [
          {
            label: ascensionLevel > 0 ? 'ASCENSÃO' : 'PROGRESO',
            value: ascensionLevel > 0 ? `★${ascensionLevel}` : `${newLevel}/${BASE_RANKING_MAX_LEVEL}`,
          },
        ]),
  ];

  return {
    kind: 'levelup',
    previousLevel,
    newLevel,
    ascensionLevel,
    eraLabel,
    newTitle,
    universeLabel,
    athleteClass: athleteClass.toUpperCase(),
    tagline,
    accentColor,
    chips,
    athlete: input.athlete ?? null,
  };
}

export type BossChronicleSource =
  | (DefeatedBossSummaryDTO & { victoryChronicle?: string | null })
  | (BossDefeatedEventDTO & {
      victoryChronicle?: string | null;
      lore?: string;
      bossTitle?: string;
      difficultyBadge?: string;
      defeatedAt?: string;
      completedConditions?: DefeatedBossSummaryDTO['completedConditions'];
    });

export function buildBossChronicleShareCardData(
  boss: BossChronicleSource,
  athlete?: ShareCardAthleteSignature | null
): BossChronicleShareCardData {
  const isSummary = 'lockedLevel' in boss;
  const sourceLevel = isSummary ? boss.lockedLevel : boss.previousLevel;
  const targetLevel = isSummary ? boss.targetLevel : boss.newLevel;

  const rawChronicle = (boss.victoryChronicle ?? boss.defeatNarrative ?? '').trim();
  const fallbackLore = (boss.lore ?? '').trim();
  const isAiChronicle = Boolean(rawChronicle);
  const chronicleText =
    rawChronicle ||
    fallbackLore ||
    `${boss.bossName} foi superado em ${boss.drawnSportNames.join(' & ')}, abrindo o caminho para o Nível ${targetLevel}.`;

  const defeatedDateIso = boss.defeatedAt ?? new Date().toISOString();
  const defeatedDateLabel = formatPtBrDate(defeatedDateIso);

  let decisiveStrikeLabel: string | null = null;
  if (boss.completedConditions && boss.completedConditions.length > 0) {
    const first = boss.completedConditions[0];
    decisiveStrikeLabel = `PROVA SUPERADA: ${formatNumberPtBr(first.currentValue, 1)} ${first.unit.toUpperCase()} DE ${first.sportName.toUpperCase()}`;
  } else if (boss.drawnSportNames.length > 0) {
    decisiveStrikeLabel = `PROVA SUPERADA EM ${boss.drawnSportNames.join(' & ').toUpperCase()}`;
  }

  return {
    kind: 'boss',
    bossName: boss.bossName,
    bossTitle: boss.bossTitle || `Guardião do Patamar NV ${sourceLevel}`,
    sourceLevel,
    targetLevel,
    sportTags: boss.drawnSportNames.map((s) => s.toUpperCase()),
    difficultyLabel: (boss.difficultyBadge || `NV ${sourceLevel} → NV ${targetLevel}`).toUpperCase(),
    defeatedDateLabel,
    defeatedDateIso,
    chronicleText,
    isAiChronicle,
    decisiveStrikeLabel,
    unlockedBankedXp: boss.unlockedBankedXp ?? 0,
    accentColor: '#FF6B4A',
    athlete: athlete ?? null,
  };
}
