import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Play,
  Moon,
  Check,
  Clock,
  ArrowRight,
  AlertTriangle,
  Pencil,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityCalendarIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { AIScheduleBuilderModal } from './AIScheduleBuilderModal';
import { scheduleApi } from '../../services/schedule.api';
import { strengthApi } from '../../services/strength.api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { useInjuries } from '../../features/injuries/hooks/useInjuries';
import { randomUUID } from '../../lib/utils';
import { readinessApi } from '../../services/readiness.api';
import { apiClient } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { dedupeSwrFetch, getSwrEntry, syncSwrCacheUser } from '../../lib/swrCache';
import type {
  SportKey,
  WeeklyScheduleDTO,
  WeeklyScheduleDayPlan,
  WeeklyScheduleWorkoutItem,
  StrengthRoutineDTO,
  DailyReadinessDTO,
  DailyReadinessOverviewDTO,
} from '@pacelog/shared';

interface ScheduleCardCachePayload {
  schedule: WeeklyScheduleDTO | null;
  routines: StrengthRoutineDTO[];
  todayReadiness: DailyReadinessDTO | null;
  fatiguedRegions: Array<{ region: string; fatigueScore: number; recoveryPercent: number }>;
}

const SCHEDULE_CARD_CACHE_KEY = 'schedule:card';
const SCHEDULE_STALE_MS = 30_000;

interface WeeklyScheduleCardProps {
  recentSessions?: any[];
  compact?: boolean;
}

/**
 * Índice interno no backend:
 * 0 = Segunda-feira, 1 = Terça-feira, ..., 5 = Sábado, 6 = Domingo
 */
const WEEKDAYS = [
  { weekday: 0, short: 'SEG', full: 'Segunda-feira' },
  { weekday: 1, short: 'TER', full: 'Terça-feira' },
  { weekday: 2, short: 'QUA', full: 'Quarta-feira' },
  { weekday: 3, short: 'QUI', full: 'Quinta-feira' },
  { weekday: 4, short: 'SEX', full: 'Sexta-feira' },
  { weekday: 5, short: 'SÁB', full: 'Sábado' },
  { weekday: 6, short: 'DOM', full: 'Domingo' },
];

function toMondayBasedWeekday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function getStartOfCurrentWeek(now: Date, weekStart?: 'monday' | 'sunday'): Date {
  const startOfWeek = new Date(now);
  const offsetDays = weekStart === 'sunday' ? now.getDay() : toMondayBasedWeekday(now);
  startOfWeek.setDate(now.getDate() - offsetDays);
  startOfWeek.setHours(0, 0, 0, 0);
  return startOfWeek;
}

function formatClockTime(timeStr: string, timeFormat?: '12h' | '24h'): string {
  if (!timeStr) return '';
  if (timeFormat !== '12h') return timeStr;
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

const SPORT_META: Record<
  string,
  { name: string; color: string; icon: VelocityIconComponent }
> = {
  running: { name: 'Corrida', color: '#38BDF8', icon: VELOCITY_SPORT_ICONS.running },
  football: { name: 'Futebol', color: '#34D399', icon: VELOCITY_SPORT_ICONS.football },
  futevolei: { name: 'Futevôlei', color: '#F59E0B', icon: VELOCITY_SPORT_ICONS.futevolei },
  boxing: { name: 'Boxe', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.boxing },
  strength: { name: 'Musculação', color: '#C8FF47', icon: VELOCITY_SPORT_ICONS.strength },
  swimming: { name: 'Natação', color: '#22D3EE', icon: VELOCITY_SPORT_ICONS.swimming },
  cycling: { name: 'Ciclismo', color: '#34D399', icon: VELOCITY_SPORT_ICONS.cycling },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.jiujitsu },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: VELOCITY_SPORT_ICONS.fitdance },
};

const SPORT_MUSCLE_IMPACT: Partial<Record<SportKey, string[]>> = {
  running: ['quadriceps', 'posteriores', 'panturrilhas', 'joelhos', 'tornozelos', 'quadris'],
  football: ['quadriceps', 'posteriores', 'panturrilhas', 'joelhos', 'tornozelos'],
  futevolei: ['quadriceps', 'posteriores', 'panturrilhas', 'joelhos', 'core'],
  cycling: ['quadriceps', 'posteriores', 'panturrilhas', 'joelhos'],
  boxing: ['ombros', 'costas', 'antebracos', 'pegada', 'core', 'punhos', 'cotovelos'],
  jiujitsu: ['ombros', 'costas', 'antebracos', 'pegada', 'core', 'lombar', 'joelhos'],
  swimming: ['ombros', 'costas', 'peito', 'core'],
  strength: ['ombros', 'peito', 'costas', 'lombar', 'quadriceps', 'posteriores', 'joelhos'],
  fitdance: ['panturrilhas', 'quadriceps', 'joelhos', 'tornozelos', 'gluteos', 'posteriores', 'core', 'ombros'],
};

const REGION_LABELS_PT: Record<string, string> = {
  peito: 'peito',
  costas: 'costas',
  ombros: 'ombros',
  biceps: 'bíceps',
  triceps: 'tríceps',
  antebracos: 'antebraços',
  quadriceps: 'quadríceps',
  posteriores: 'posteriores',
  gluteos: 'glúteos',
  panturrilhas: 'panturrilhas',
  abdomen: 'abdômen',
  lombar: 'lombar',
  joelhos: 'joelhos',
  quadris: 'quadris',
  tornozelos: 'tornozelos',
  cotovelos: 'cotovelos',
  punhos: 'punhos',
};

function formatRegionLabel(region: string): string {
  const key = region.toLowerCase().trim();
  return REGION_LABELS_PT[key] ?? region.replaceAll('_', ' ');
}

function normalizeTextToken(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STRENGTH_KEYWORD_REGIONS: Array<{ pattern: RegExp; regions: string[] }> = [
  { pattern: /\b(back|costas|dorsal|dorsais|remada|puxada|pull|puxar)\b/, regions: ['costas', 'biceps', 'antebracos'] },
  { pattern: /\b(chest|peito|peitoral|supino|push|empurrar)\b/, regions: ['peito', 'ombros', 'triceps'] },
  { pattern: /\b(tricep|triceps)\b/, regions: ['triceps', 'cotovelos'] },
  { pattern: /\b(bicep|biceps|rosca)\b/, regions: ['biceps', 'antebracos'] },
  { pattern: /\b(ombro|ombros|shoulder|shoulders|deltoid|deltoide|deltoides)\b/, regions: ['ombros'] },
  { pattern: /\b(perna|pernas|leg|legs|lower|inferior|inferiores|quad|quadriceps|agachamento)\b/, regions: ['quadriceps', 'posteriores', 'gluteos', 'panturrilhas', 'joelhos'] },
  { pattern: /\b(posterior|posteriores|isquio|isquiotibiais|hamstring|hamstrings|stiff)\b/, regions: ['posteriores', 'gluteos', 'lombar'] },
  { pattern: /\b(glute|gluteo|gluteos)\b/, regions: ['gluteos', 'quadris'] },
  { pattern: /\b(panturrilha|panturrilhas|calf|calves)\b/, regions: ['panturrilhas', 'tornozelos'] },
  { pattern: /\b(upper|superior|superiores)\b/, regions: ['peito', 'costas', 'ombros', 'biceps', 'triceps'] },
  { pattern: /\b(core|abdom|abdomen|abs)\b/, regions: ['abdomen', 'lombar'] },
  { pattern: /\b(lombar|lower\s+back)\b/, regions: ['lombar'] },
  { pattern: /\b(braco|bracos|arms)\b/, regions: ['biceps', 'triceps', 'antebracos', 'cotovelos'] },
];

const MUSCLE_GROUP_TO_REGIONS: Record<string, string[]> = {
  peito: ['peito', 'ombros'],
  costas: ['costas', 'antebracos'],
  ombros: ['ombros'],
  biceps: ['biceps', 'antebracos'],
  triceps: ['triceps', 'cotovelos'],
  antebracos: ['antebracos', 'punhos'],
  quadriceps: ['quadriceps', 'joelhos'],
  posteriores: ['posteriores', 'lombar'],
  gluteos: ['gluteos', 'quadris'],
  panturrilhas: ['panturrilhas', 'tornozelos'],
  abdomen: ['abdomen'],
  lombar: ['lombar'],
  corpo_inteiro: ['quadriceps', 'posteriores', 'gluteos', 'costas', 'peito', 'ombros', 'lombar'],
};

function resolveWorkoutImpactedRegions(
  workout: WeeklyScheduleWorkoutItem,
  routines: StrengthRoutineDTO[]
): string[] {
  if (workout.sportKey !== 'strength') {
    return SPORT_MUSCLE_IMPACT[workout.sportKey] ?? [];
  }

  const matched = new Set<string>();

  // 1. Tenta extrair os grupos musculares reais dos exercícios da ficha vinculada
  const routine = workout.routineId
    ? routines.find((r) => r.id === workout.routineId)
    : undefined;
  if (routine?.exercises?.length) {
    for (const ex of routine.exercises) {
      const groupKey = normalizeTextToken(ex.primaryMuscleGroup ?? '');
      const mapped = MUSCLE_GROUP_TO_REGIONS[groupKey];
      if (mapped) {
        for (const r of mapped) matched.add(r);
      } else if (groupKey) {
        matched.add(groupKey);
      }
    }
  }

  // 2. Complementa/identifica pelo nome do treino ou da ficha (ex.: "Back + tríceps", "Leg Day")
  const textToScan = normalizeTextToken(
    `${workout.title ?? ''} ${workout.routineName ?? ''} ${routine?.name ?? ''}`
  );
  if (textToScan.trim()) {
    for (const rule of STRENGTH_KEYWORD_REGIONS) {
      if (rule.pattern.test(textToScan)) {
        for (const r of rule.regions) matched.add(r);
      }
    }
  }

  if (matched.size > 0) {
    return Array.from(matched);
  }

  // 3. Fallback genérico apenas quando o treino de força não especifica ficha nem grupo muscular
  return SPORT_MUSCLE_IMPACT.strength ?? [];
}

function parseWeekdayParam(raw: string | null): number | null {
  if (raw === null || raw === '') return null;
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 6) return parsed;
  return null;
}

export const WeeklyScheduleCard: React.FC<WeeklyScheduleCardProps> = ({
  recentSessions = [],
  compact = false,
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const { settings, userSports } = useSettings();
  const { injuries } = useInjuries();

  syncSwrCacheUser(user?.id ?? null);
  const initialCache = getSwrEntry<ScheduleCardCachePayload>(
    SCHEDULE_CARD_CACHE_KEY,
    SCHEDULE_STALE_MS
  );

  const todayWeekday = useMemo(() => toMondayBasedWeekday(new Date()), []);
  const paramDay = !compact ? parseWeekdayParam(searchParams.get('day')) : null;
  const [selectedWeekday, setSelectedWeekday] = useState<number>(paramDay ?? todayWeekday);
  const [isCompactDropdownOpen, setIsCompactDropdownOpen] = useState(false);

  useEffect(() => {
    if (!compact && paramDay !== null && paramDay !== selectedWeekday) {
      setSelectedWeekday(paramDay);
    }
  }, [compact, paramDay, selectedWeekday]);

  const [schedule, setSchedule] = useState<WeeklyScheduleDTO | null>(
    initialCache?.data.schedule ?? null
  );
  const [routines, setRoutines] = useState<StrengthRoutineDTO[]>(
    initialCache?.data.routines ?? []
  );
  const [isLoading, setIsLoading] = useState(!initialCache);
  const [todayReadiness, setTodayReadiness] =
    useState<Awaited<ReturnType<typeof readinessApi.getOverview>>['today']>(
      initialCache?.data.todayReadiness ?? null
    );
  const [fatiguedRegions, setFatiguedRegions] = useState<
    Array<{ region: string; fatigueScore: number; recoveryPercent: number }>
  >(initialCache?.data.fatiguedRegions ?? []);
  const [isSaving, setIsSaving] = useState(false);

  // Checkboxes manuais de conclusão por semana ISO
  const weekStorageKey = useMemo(() => {
    const start = getStartOfCurrentWeek(new Date(), settings?.weekStart);
    const yyyy = start.getFullYear();
    const mm = String(start.getMonth() + 1).padStart(2, '0');
    const dd = String(start.getDate()).padStart(2, '0');
    return `pacelog:schedule-done:${yyyy}-${mm}-${dd}`;
  }, [settings?.weekStart]);

  const [manualCompletedIds, setManualCompletedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(weekStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(weekStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setManualCompletedIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setManualCompletedIds([]);
    }
  }, [weekStorageKey]);

  const toggleManualWorkoutDone = useCallback(
    (workoutId: string) => {
      setManualCompletedIds((prev) => {
        const exists = prev.includes(workoutId);
        const next = exists ? prev.filter((id) => id !== workoutId) : [...prev, workoutId];
        try {
          window.localStorage.setItem(weekStorageKey, JSON.stringify(next));
        } catch {
          // Ignora quota
        }
        return next;
      });
    },
    [weekStorageKey]
  );

  // Estado do formulário de adicionar/editar treino no dia selecionado
  const [isAddingWorkout, setIsAddingWorkout] = useState(false);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [newSportKey, setNewSportKey] = useState<SportKey>('strength');
  const [newRoutineId, setNewRoutineId] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newDuration, setNewDuration] = useState<string>('45');
  const [newTime, setNewTime] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');

  const displayedWeekdays = useMemo(() => {
    if (settings?.weekStart === 'sunday') {
      return [WEEKDAYS[6], ...WEEKDAYS.slice(0, 6)];
    }
    return WEEKDAYS;
  }, [settings?.weekStart]);

  const availableSports = useMemo(() => {
    const active = userSports.filter((s) => s.isActive);
    if (active.length === 0) {
      return Object.entries(SPORT_META).map(([key, meta]) => ({
        sportKey: key as SportKey,
        name: meta.name,
        color: meta.color,
        icon: meta.icon,
      }));
    }
    return active.map((s) => {
      const base = SPORT_META[s.sportKey];
      return {
        sportKey: s.sportKey as SportKey,
        name: s.displayName || base?.name || s.sportKey,
        color: base?.color || '#38BDF8',
        icon: base?.icon || VelocityRunningIcon,
      };
    });
  }, [userSports]);

  const resolveSportMeta = useCallback(
    (sportKey: string) => {
      const found = userSports.find((s) => s.sportKey === sportKey);
      const base = SPORT_META[sportKey];
      return {
        name: found?.displayName || base?.name || sportKey,
        color: base?.color || '#38BDF8',
        icon: base?.icon || VelocityRunningIcon,
      };
    },
    [userSports]
  );

  useEffect(() => {
    syncSwrCacheUser(user?.id ?? null);
    const cached = getSwrEntry<ScheduleCardCachePayload>(
      SCHEDULE_CARD_CACHE_KEY,
      SCHEDULE_STALE_MS
    );
    if (cached) {
      setSchedule(cached.data.schedule);
      setRoutines(cached.data.routines);
      setTodayReadiness(cached.data.todayReadiness);
      setFatiguedRegions(cached.data.fatiguedRegions);
      setIsLoading(false);
      if (cached.isFresh) return;
    }

    let cancelled = false;
    dedupeSwrFetch<ScheduleCardCachePayload>(SCHEDULE_CARD_CACHE_KEY, async () => {
      const [schedData, routinesData, readinessData, fatigueData] = await Promise.all([
        scheduleApi.getSchedule().catch(() => null),
        strengthApi.listRoutines().catch(() => []),
        dedupeSwrFetch<DailyReadinessOverviewDTO>('readiness:overview', () =>
          readinessApi.getOverview()
        ).catch(() => null),
        apiClient<{
          regions: Array<{
            region: string;
            fatigueScore?: number;
            recoveryPercent?: number;
            status: string;
          }>;
        }>('/api/progress/muscle-fatigue').catch(() => null),
      ]);

      const parsedFatigued =
        fatigueData?.regions
          .map((region) => {
            const fatigueScore =
              region.fatigueScore !== undefined
                ? Number(region.fatigueScore)
                : region.recoveryPercent !== undefined
                  ? Math.max(0, 100 - Number(region.recoveryPercent))
                  : region.status === 'fatigued'
                    ? 75
                    : region.status === 'recovering'
                      ? 45
                      : 0;
            const recoveryPercent =
              region.recoveryPercent !== undefined
                ? Number(region.recoveryPercent)
                : Math.max(0, Math.round(100 - fatigueScore));
            return { region: region.region, fatigueScore, recoveryPercent };
          })
          .filter((region) => region.recoveryPercent < 75) ?? [];

      return {
        schedule: schedData ?? null,
        routines: routinesData ?? [],
        todayReadiness: readinessData?.today ?? null,
        fatiguedRegions: parsedFatigued,
      };
    })
      .then((fresh) => {
        if (cancelled) return;
        if (fresh.schedule) setSchedule(fresh.schedule);
        setRoutines(fresh.routines);
        setTodayReadiness(fresh.todayReadiness);
        setFatiguedRegions(fresh.fatiguedRegions);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const completedSportsByWeekday = useMemo(() => {
    const map = new Map<number, Set<string>>();
    for (let i = 0; i < 7; i++) map.set(i, new Set());

    const startOfWeek = getStartOfCurrentWeek(new Date(), settings?.weekStart);

    for (const s of recentSessions || []) {
      if (!s?.startedAt) continue;
      const d = new Date(s.startedAt);
      if (d >= startOfWeek) {
        map.get(toMondayBasedWeekday(d))?.add(s.sportKey);
      }
    }
    return map;
  }, [recentSessions, settings?.weekStart]);

  const isWorkoutCompleted = useCallback(
    (weekday: number, workout: WeeklyScheduleWorkoutItem): boolean => {
      if (manualCompletedIds.includes(workout.id)) return true;
      return Boolean(completedSportsByWeekday.get(weekday)?.has(workout.sportKey));
    },
    [manualCompletedIds, completedSportsByWeekday]
  );

  const activeInjuries = useMemo(
    () => injuries.filter((inj) => inj.status === 'active' || inj.status === 'recovering'),
    [injuries]
  );

  const getWorkoutConflicts = useCallback(
    (workout: WeeklyScheduleWorkoutItem, weekday: number): string[] => {
      // Não exibe alerta em dias passados ou em treinos já concluídos
      const daysAhead = weekday - todayWeekday;
      if (daysAhead < 0 || isWorkoutCompleted(weekday, workout)) {
        return [];
      }

      const impacted = resolveWorkoutImpactedRegions(workout, routines);
      const issues: string[] = [];

      for (const inj of activeInjuries) {
        const cleanRegion = normalizeTextToken(inj.region);
        const isFitDanceJumpSensitive =
          workout.sportKey === 'fitdance' &&
          inj.severity >= 5 &&
          ['joelho', 'knee', 'tornozelo', 'ankle', 'panturrilha', 'calf'].some((k) =>
            cleanRegion.includes(k)
          );
        if (isFitDanceJumpSensitive) {
          issues.push(
            `dor em ${formatRegionLabel(inj.region)} (${inj.severity}/10) — adapte saltos e agachamentos na aula`
          );
        } else if (impacted.length === 0 || impacted.some((r) => cleanRegion.includes(r))) {
          issues.push(`dor em ${formatRegionLabel(inj.region)} (${inj.severity}/10)`);
        }
      }

      // Projeta a recuperação muscular usando a mesma meia-vida de 24h do backend (`applyFatigueDecay`).
      // O aviso só permanece enquanto a recuperação projetada para aquele dia for < 75% (sai ao atingir >= 75%).
      const RECOVERY_CLEAR_THRESHOLD = 75;
      const underRecovered = fatiguedRegions
        .map((item) => {
          const projectedFatigue = item.fatigueScore * Math.pow(0.5, daysAhead);
          const projectedRecovery = Math.min(100, Math.max(0, Math.round(100 - projectedFatigue)));
          return { region: item.region, projectedRecovery };
        })
        .filter(
          (item) =>
            item.projectedRecovery < RECOVERY_CLEAR_THRESHOLD && impacted.includes(item.region)
        )
        .sort((a, b) => a.projectedRecovery - b.projectedRecovery);

      if (underRecovered.length > 0) {
        const formatted = underRecovered
          .slice(0, 2)
          .map((item) => `${formatRegionLabel(item.region)} (${item.projectedRecovery}% rec.)`)
          .join(', ');
        issues.push(`fadiga elevada em ${formatted}`);
      }

      return issues;
    },
    [activeInjuries, fatiguedRegions, routines, todayWeekday, isWorkoutCompleted]
  );

  const weekSummaryStats = useMemo(() => {
    let totalWorkouts = 0;
    let completedWorkouts = 0;
    let restDays = 0;

    for (let day = 0; day < 7; day++) {
      const plan = schedule?.days?.find((d) => d.weekday === day);
      if (plan?.isRestDay) {
        restDays += 1;
        continue;
      }
      const workouts = plan?.workouts || [];
      totalWorkouts += workouts.length;
      for (const w of workouts) {
        if (isWorkoutCompleted(day, w)) {
          completedWorkouts += 1;
        }
      }
    }

    const donePercent =
      totalWorkouts > 0 ? Math.min(100, Math.round((completedWorkouts / totalWorkouts) * 100)) : 0;

    return {
      totalWorkouts,
      completedWorkouts,
      restDays,
      donePercent,
    };
  }, [schedule, isWorkoutCompleted]);

  const currentDayPlan: WeeklyScheduleDayPlan = useMemo(() => {
    const found = schedule?.days?.find((d) => d.weekday === selectedWeekday);
    return (
      found ?? {
        weekday: selectedWeekday,
        isRestDay: false,
        workouts: [],
      }
    );
  }, [schedule, selectedWeekday]);

  const selectedWeekdayMeta =
    WEEKDAYS.find((w) => w.weekday === selectedWeekday) || WEEKDAYS[0];

  const handleSelectDay = (weekday: number) => {
    setSelectedWeekday(weekday);
    setIsAddingWorkout(false);
    setEditingWorkoutId(null);
    if (!compact) {
      const next = new URLSearchParams(searchParams);
      next.set('day', String(weekday));
      setSearchParams(next, { replace: true });
    }
  };

  const resetWorkoutForm = () => {
    setIsAddingWorkout(false);
    setEditingWorkoutId(null);
    setNewSportKey('strength');
    setNewRoutineId('');
    setNewTitle('');
    setNewDuration('45');
    setNewTime('');
    setNewNotes('');
  };

  const openEditWorkoutForm = (workout: WeeklyScheduleWorkoutItem) => {
    setEditingWorkoutId(workout.id);
    setNewSportKey(workout.sportKey);
    setNewRoutineId(workout.routineId || '');
    setNewTitle(workout.title || '');
    setNewDuration(workout.targetDurationMinutes ? String(workout.targetDurationMinutes) : '45');
    setNewTime(workout.plannedTime || '');
    setNewNotes(workout.notes || '');
    setIsAddingWorkout(true);
  };

  const handleToggleRestDay = async () => {
    if (isSaving) return;
    setIsSaving(true);
    const nextIsRest = !currentDayPlan.isRestDay;
    try {
      const updated = await scheduleApi.updateDay({
        weekday: selectedWeekday,
        isRestDay: nextIsRest,
        workouts: nextIsRest ? [] : currentDayPlan.workouts,
      });
      setSchedule(updated);
      resetWorkoutForm();
      success(
        nextIsRest
          ? `${selectedWeekdayMeta.full} marcado como descanso.`
          : `${selectedWeekdayMeta.full} reaberto para treinos.`
      );
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar o dia no cronograma.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveWorkoutToDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);

    const chosenRoutine =
      newSportKey === 'strength' && newRoutineId
        ? routines.find((r) => r.id === newRoutineId)
        : undefined;

    const sportMeta = resolveSportMeta(newSportKey);

    const item: WeeklyScheduleWorkoutItem = {
      id: editingWorkoutId ?? randomUUID(),
      sportKey: newSportKey,
      title: newTitle.trim() || chosenRoutine?.name || sportMeta.name || 'Treino',
      routineId: chosenRoutine?.id,
      routineName: chosenRoutine?.name,
      targetDurationMinutes: newDuration ? Number(newDuration) : undefined,
      plannedTime: newTime.trim() || undefined,
      notes: newNotes.trim() || undefined,
    };

    const existingList = currentDayPlan.workouts || [];
    const nextWorkouts = editingWorkoutId
      ? existingList.map((w) => (w.id === editingWorkoutId ? item : w))
      : [...existingList, item];

    try {
      const updated = await scheduleApi.updateDay({
        weekday: selectedWeekday,
        isRestDay: false,
        workouts: nextWorkouts,
      });
      setSchedule(updated);
      resetWorkoutForm();
      success(
        editingWorkoutId
          ? 'Treino atualizado na agenda.'
          : `Treino adicionado na ${selectedWeekdayMeta.full}.`
      );
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar treino no cronograma.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveWorkout = async (workoutId: string) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const nextWorkouts = (currentDayPlan.workouts || []).filter((w) => w.id !== workoutId);
      const updated = await scheduleApi.updateDay({
        weekday: selectedWeekday,
        isRestDay: false,
        workouts: nextWorkouts,
      });
      setSchedule(updated);
      if (editingWorkoutId === workoutId) resetWorkoutForm();
      success('Treino removido do dia.');
    } catch (err: any) {
      toastError(err?.message || 'Erro ao remover treino.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartPlannedWorkout = (workout?: WeeklyScheduleWorkoutItem) => {
    if (!workout) {
      navigate('/strength');
      return;
    }

    if (workout.sportKey === 'strength') {
      if (workout.routineId) {
        navigate('/strength', {
          state: {
            autoStart: true,
            startedAt: new Date().toISOString(),
            routineId: workout.routineId,
          },
        });
      } else {
        navigate('/strength');
      }
      return;
    }

    navigate('/sessions/new', {
      state: {
        sportKey: workout.sportKey,
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3 animate-pulse">
        {compact && <div className="h-14 rounded-2xl bg-[#0E1520]" />}
        <div className={`${compact ? 'h-32' : 'h-48'} rounded-2xl bg-[#0E1520]`} />
      </div>
    );
  }

  // ==========================================
  // VISÃO COMPACTA DA HOME:
  // Card Unificado "Agenda da Semana" + Dropdown animado para "Treino de Hoje" / Dia Selecionado
  // ==========================================
  if (compact) {
    const activePlan = currentDayPlan;
    const isSelectedToday = selectedWeekday === todayWeekday;
    const activeDayWorkouts = activePlan.workouts || [];
    const primaryWorkout = activeDayWorkouts[0];
    const primaryMeta = primaryWorkout ? resolveSportMeta(primaryWorkout.sportKey) : null;
    const PrimaryIcon = primaryMeta ? primaryMeta.icon : VelocityStrengthIcon;
    const activeDayConflicts = primaryWorkout
      ? getWorkoutConflicts(primaryWorkout, selectedWeekday)
      : [];
    const lowReadinessConflict =
      isSelectedToday && todayReadiness && todayReadiness.readinessScore <= 35
        ? `prontidão baixa (${todayReadiness.readinessScore}%)`
        : null;
    const combinedDayConflict = [
      ...(lowReadinessConflict ? [lowReadinessConflict] : []),
      ...activeDayConflicts,
    ];
    const activeDayMeta = WEEKDAYS.find((d) => d.weekday === selectedWeekday) || WEEKDAYS[0];
    const daySectionLabel = isSelectedToday
      ? 'Treino de Hoje'
      : `Treino de ${activeDayMeta.full}`;
    const previewSummaryText = activePlan.isRestDay
      ? 'Dia de Descanso & Recuperação'
      : primaryWorkout
        ? primaryWorkout.title || primaryMeta?.name || 'Treino planejado'
        : 'Sessão Livre Disponível';

    const handleCompactDayClick = (weekday: number) => {
      if (weekday === selectedWeekday && isCompactDropdownOpen) {
        setIsCompactDropdownOpen(false);
        return;
      }
      setSelectedWeekday(weekday);
      setIsCompactDropdownOpen(true);
    };

    return (
      <section
        aria-label="Agenda Semanal e Treino do Dia"
        className="rounded-2xl bg-[#0E1520] border border-white/[0.06] px-3.5 py-3.5 flex flex-col gap-2.5 overflow-hidden"
      >
        {/* Cabeçalho da Agenda */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#94A3B8]">
              Agenda da Semana
            </span>
            {weekSummaryStats.totalWorkouts > 0 && (
              <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                {weekSummaryStats.completedWorkouts}/{weekSummaryStats.totalWorkouts}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/sessions?tab=schedule')}
            className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#C8FF47] hover:underline cursor-pointer shrink-0"
          >
            <span>Agenda completa</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Mini-Strip Interativo de 7 dias (SEG a DOM) */}
        <div className="grid grid-cols-7 gap-1.5">
          {displayedWeekdays.map((dayInfo) => {
            const plan = schedule?.days?.find((d) => d.weekday === dayInfo.weekday);
            const workouts = plan?.workouts || [];
            const isRest = Boolean(plan?.isRestDay);
            const isToday = dayInfo.weekday === todayWeekday;
            const isSelected = dayInfo.weekday === selectedWeekday;
            const isCompleted =
              workouts.length > 0 &&
              workouts.every((w) => isWorkoutCompleted(dayInfo.weekday, w));

            const dotColor = isCompleted
              ? '#34D399'
              : isToday
                ? '#C8FF47'
                : isRest
                  ? '#64748B'
                  : workouts.length > 0
                    ? '#94A3B8'
                    : '#334155';

            return (
              <button
                key={dayInfo.weekday}
                type="button"
                aria-pressed={isSelected && isCompactDropdownOpen}
                onClick={() => handleCompactDayClick(dayInfo.weekday)}
                className={`flex flex-col items-center justify-center gap-1.5 py-2 rounded-xl border transition-all cursor-pointer ${
                  isSelected && isCompactDropdownOpen
                    ? 'bg-[#1C2738] border-[#C8FF47]/45 text-[#F1F5F9] shadow-[0_0_12px_rgba(200,255,71,0.1)]'
                    : isToday
                      ? 'bg-[#1C2738]/90 border-white/[0.08] text-[#F1F5F9]'
                      : 'bg-[#151E2C]/70 border-transparent hover:bg-[#1C2738] text-[#94A3B8]'
                }`}
                title={`Ver treino de ${dayInfo.full}`}
              >
                <span
                  className={`font-mono text-[10px] font-semibold uppercase ${
                    isSelected && isCompactDropdownOpen
                      ? 'text-[#C8FF47]'
                      : isToday
                        ? 'text-[#C8FF47]'
                        : 'text-[#94A3B8]'
                  }`}
                >
                  {dayInfo.short}
                </span>
                <span
                  className="w-2 h-2 rounded-full transition-transform"
                  style={{ backgroundColor: dotColor }}
                />
              </button>
            );
          })}
        </div>

        {/* Barra clicável com seta animada para abrir/fechar o Treino do Dia selecionado */}
        <button
          type="button"
          onClick={() => setIsCompactDropdownOpen((prev) => !prev)}
          aria-expanded={isCompactDropdownOpen}
          aria-controls="home-schedule-dropdown-panel"
          data-testid="home-schedule-dropdown-toggle"
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#151E2C]/85 hover:bg-[#1C2738] border border-white/[0.05] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#0E1520] flex items-center justify-center shrink-0">
              {activePlan.isRestDay ? (
                <Moon className="h-3.5 w-3.5 text-[#94A3B8]" />
              ) : (
                <PrimaryIcon
                  className="h-3.5 w-3.5"
                  style={{ color: primaryMeta?.color ?? '#C8FF47' }}
                />
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {daySectionLabel}
                </span>
                <span className="font-mono text-[10px] text-[#64748B]">• {activeDayMeta.short}</span>
              </div>
              <span className="font-sans text-xs font-semibold text-[#F1F5F9] truncate">
                {previewSummaryText}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeDayWorkouts.length > 1 && (
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#0E1520] text-[#94A3B8]">
                +{activeDayWorkouts.length - 1}
              </span>
            )}
            <span className="w-7 h-7 rounded-lg bg-[#0E1520] flex items-center justify-center text-[#C8FF47]">
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-300 ease-out ${
                  isCompactDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </div>
        </button>

        {/* Painel Dropdown animado (Treino de Hoje ou do Dia Selecionado) */}
        <div
          id="home-schedule-dropdown-panel"
          aria-hidden={!isCompactDropdownOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
            isCompactDropdownOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="pt-3 mt-0.5 border-t border-white/[0.06] flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#C8FF47]">
                      {daySectionLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      • {activeDayMeta.short}
                    </span>
                  </div>

                  {activePlan.isRestDay ? (
                    <h2 className="font-sans text-lg sm:text-xl font-bold text-[#F1F5F9] leading-snug">
                      Dia de Descanso & Recuperação
                    </h2>
                  ) : primaryWorkout ? (
                    <h2 className="font-sans text-lg sm:text-xl font-bold text-[#F1F5F9] leading-snug truncate">
                      {primaryWorkout.title || primaryMeta?.name}
                    </h2>
                  ) : (
                    <h2 className="font-sans text-lg sm:text-xl font-bold text-[#F1F5F9] leading-snug">
                      Sessão Livre Disponível
                    </h2>
                  )}

                  <div className="flex items-center gap-2 flex-wrap text-xs text-[#94A3B8]">
                    {activePlan.isRestDay ? (
                      <span>Recuperação ativa programada na sua agenda semanal</span>
                    ) : primaryWorkout ? (
                      <>
                        <span>{primaryMeta?.name}</span>
                        <span>•</span>
                        <span className="font-mono text-[11px] text-[#F1F5F9]">
                          ~{primaryWorkout.targetDurationMinutes ?? 45} min
                        </span>
                        {primaryWorkout.plannedTime && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[11px]">
                              {formatClockTime(primaryWorkout.plannedTime, settings?.timeFormat)}
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span>
                        {isSelectedToday
                          ? 'Nenhum treino fixado hoje — inicie livre ou ajuste a agenda'
                          : `Nenhum treino fixado para ${activeDayMeta.full}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="w-10 h-10 rounded-xl bg-[#151E2C] flex items-center justify-center shrink-0">
                  {activePlan.isRestDay ? (
                    <Moon className="h-5 w-5 text-[#94A3B8]" />
                  ) : (
                    <PrimaryIcon
                      className="h-5 w-5"
                      style={{ color: primaryMeta?.color ?? '#C8FF47' }}
                    />
                  )}
                </div>
              </div>

              {/* Lista de treinos extras quando o dia possui mais de 1 atividade */}
              {!activePlan.isRestDay && activeDayWorkouts.length > 1 && (
                <div className="flex flex-col gap-1.5">
                  {activeDayWorkouts.slice(1).map((extra) => {
                    const extraMeta = resolveSportMeta(extra.sportKey);
                    const ExtraIcon = extraMeta.icon;
                    return (
                      <div
                        key={extra.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#151E2C]/75 border border-white/[0.05]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ExtraIcon
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: extraMeta.color }}
                          />
                          <span className="font-sans text-xs font-medium text-[#E2E8F0] truncate">
                            {extra.title || extraMeta.name}
                          </span>
                          {extra.targetDurationMinutes && (
                            <span className="font-mono text-[10px] text-[#94A3B8] shrink-0">
                              ~{extra.targetDurationMinutes} min
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStartPlannedWorkout(extra)}
                          className="font-mono text-[10px] font-bold uppercase text-[#C8FF47] hover:underline shrink-0 cursor-pointer"
                        >
                          Iniciar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {!activePlan.isRestDay && combinedDayConflict.length > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FF6B4A]/10 text-[#FF6B4A] text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Atenção: {combinedDayConflict.slice(0, 2).join(' • ')}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                {activePlan.isRestDay ? (
                  <>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => navigate(`/sessions?tab=schedule&day=${selectedWeekday}`)}
                      className="flex-1"
                    >
                      Ajustar Agenda
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => handleStartPlannedWorkout()}
                      leftIcon={<Play className="h-4 w-4" />}
                      className="flex-1"
                    >
                      Iniciar Treino
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => handleStartPlannedWorkout(primaryWorkout)}
                    leftIcon={<Play className="h-4 w-4" />}
                    className="w-full"
                  >
                    Iniciar Treino
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ==========================================
  // VISÃO COMPLETA DA AGENDA (Aba 1 de Sessões e /schedule)
  // ==========================================
  const selectedDayConflicts = (currentDayPlan.workouts || []).flatMap((w) =>
    getWorkoutConflicts(w, selectedWeekday)
  );
  const uniqueDayConflicts = Array.from(new Set(selectedDayConflicts));

  return (
    <Card className="p-4 sm:p-5 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-4">
      {/* 1. Resumo da semana + botão Montar com IA (#9B7BFF) */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <VelocityCalendarIcon className="h-4 w-4 shrink-0" />
            <h2 className="font-sans text-base font-bold text-[#F1F5F9]">Agenda Semanal</h2>
          </div>
          <p className="font-mono text-[11px] text-[#94A3B8]">
            {weekSummaryStats.totalWorkouts}{' '}
            {weekSummaryStats.totalWorkouts === 1 ? 'treino' : 'treinos'} •{' '}
            {weekSummaryStats.restDays}{' '}
            {weekSummaryStats.restDays === 1 ? 'descanso' : 'descansos'} •{' '}
            <span className="text-[#34D399] font-semibold">{weekSummaryStats.donePercent}% feito</span>
          </p>
        </div>

        <AIScheduleBuilderModal
          triggerVariant="button"
          onScheduleApplied={(updated) => {
            setSchedule(updated);
            resetWorkoutForm();
          }}
        />
      </div>

      {/* 2. Seletor rápido dos 7 dias */}
      <div className="grid grid-cols-7 gap-1.5">
        {displayedWeekdays.map((dayInfo) => {
          const plan = schedule?.days?.find((d) => d.weekday === dayInfo.weekday);
          const workouts = plan?.workouts || [];
          const isRest = Boolean(plan?.isRestDay);
          const isToday = dayInfo.weekday === todayWeekday;
          const isSelected = dayInfo.weekday === selectedWeekday;
          const isDayCompleted =
            workouts.length > 0 &&
            workouts.every((w) => isWorkoutCompleted(dayInfo.weekday, w));

          const dotColor = isDayCompleted
            ? '#34D399'
            : isToday
              ? '#C8FF47'
              : isRest
                ? '#64748B'
                : workouts.length > 0
                  ? '#94A3B8'
                  : '#334155';

          return (
            <button
              key={dayInfo.weekday}
              type="button"
              onClick={() => handleSelectDay(dayInfo.weekday)}
              className={`flex flex-col items-center justify-between py-2.5 px-1.5 rounded-xl transition-all min-h-[64px] cursor-pointer ${
                isSelected
                  ? 'bg-[#1C2738] ring-1 ring-[#C8FF47]/60'
                  : 'bg-[#151E2C] hover:bg-[#1C2738]/70'
              }`}
            >
              <span
                className={`font-mono text-[10px] uppercase font-semibold ${
                  isSelected
                    ? 'text-[#C8FF47]'
                    : isToday
                      ? 'text-[#F1F5F9]'
                      : 'text-[#94A3B8]'
                }`}
              >
                {dayInfo.short}
              </span>

              <span
                className="w-2 h-2 rounded-full my-1"
                style={{ backgroundColor: dotColor }}
              />

              <span className="font-mono text-[9px] text-[#94A3B8] uppercase truncate max-w-full">
                {isDayCompleted
                  ? 'Feito'
                  : isRest
                    ? 'Off'
                    : workouts.length > 0
                      ? `${workouts.length}x`
                      : 'Livre'}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Painel do Dia Selecionado (elevação tonal #151E2C sem bordas pesadas) */}
      <div className="p-4 rounded-2xl bg-[#151E2C] flex flex-col gap-3.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-sans text-sm sm:text-base font-bold text-[#F1F5F9]">
              {selectedWeekdayMeta.full}
            </h3>
            {selectedWeekday === todayWeekday && (
              <Badge variant="lime" size="sm">
                Hoje
              </Badge>
            )}
            {currentDayPlan.isRestDay && (
              <Badge variant="neutral" size="sm">
                Descanso
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleToggleRestDay}
              className="px-2.5 py-1.5 rounded-lg text-xs font-sans font-medium bg-[#0E1520] hover:bg-[#1C2738] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              {currentDayPlan.isRestDay ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5 text-[#C8FF47]" />
                  <span>Trocar p/ Treino</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Marcar Descanso</span>
                </>
              )}
            </button>

            {!currentDayPlan.isRestDay && (
              <button
                type="button"
                onClick={() => {
                  if (isAddingWorkout) {
                    resetWorkoutForm();
                  } else {
                    setEditingWorkoutId(null);
                    setIsAddingWorkout(true);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#C8FF47]/15 text-[#C8FF47] hover:bg-[#C8FF47]/25 transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Editar / Adicionar</span>
              </button>
            )}
          </div>
        </div>

        {/* Alerta de conflito de lesão ou fadiga no dia selecionado */}
        {!currentDayPlan.isRestDay && uniqueDayConflicts.length > 0 && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-[#FF6B4A]/10 text-[#FF6B4A] text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Conflito detectado neste dia: {uniqueDayConflicts.slice(0, 3).join(' • ')}. Considere
              reduzir volume ou alternar modalidade.
            </span>
          </div>
        )}

        {currentDayPlan.isRestDay ? (
          <div className="py-5 text-center flex flex-col items-center gap-1.5">
            <Moon className="h-5 w-5 text-[#94A3B8]" />
            <p className="font-sans text-xs text-[#94A3B8]">
              Dia reservado para descanso ou recuperação ativa.
            </p>
          </div>
        ) : (
          <>
            {(currentDayPlan.workouts || []).length === 0 && !isAddingWorkout ? (
              <div className="py-5 text-center flex flex-col items-center gap-2.5 rounded-xl bg-[#0E1520]/60">
                <p className="font-sans text-xs text-[#94A3B8]">
                  Nenhum treino planejado para {selectedWeekdayMeta.full.toLowerCase()}.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsAddingWorkout(true)}
                  leftIcon={<Plus className="h-3.5 w-3.5 text-[#C8FF47]" />}
                >
                  Adicionar Treino
                </Button>
              </div>
            ) : (
              (currentDayPlan.workouts || []).length > 0 && (
                <div className="rounded-xl bg-[#0E1520] divide-y divide-white/[0.05] overflow-hidden">
                  {(currentDayPlan.workouts || []).map((workout) => {
                    const meta = resolveSportMeta(workout.sportKey);
                    const Icon = meta.icon;
                    const isDone = isWorkoutCompleted(selectedWeekday, workout);
                    const workoutConflicts = getWorkoutConflicts(workout, selectedWeekday);

                    return (
                      <div
                        key={workout.id}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Checkbox interativo de conclusão */}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            aria-label={`Marcar ${workout.title || meta.name} como concluído`}
                            onClick={() => toggleManualWorkoutDone(workout.id)}
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isDone
                                ? 'bg-[#34D399] text-[#070B11]'
                                : 'bg-[#151E2C] border border-white/15 hover:border-[#34D399]'
                            }`}
                          >
                            {isDone && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </button>

                          <div className="w-8 h-8 rounded-lg bg-[#151E2C] flex items-center justify-center shrink-0">
                            <Icon className="h-4 w-4" style={{ color: meta.color }} />
                          </div>

                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`font-sans text-sm font-semibold truncate ${
                                  isDone ? 'text-[#94A3B8] line-through' : 'text-[#F1F5F9]'
                                }`}
                              >
                                {workout.title || meta.name}
                              </span>
                              <span className="font-mono text-[10px] uppercase text-[#94A3B8]">
                                {meta.name}
                              </span>
                              {selectedWeekday === todayWeekday &&
                                workout.sportKey === 'strength' &&
                                todayReadiness?.trainingRecommendation &&
                                todayReadiness.trainingRecommendation.status !== 'optimal' && (
                                  <span className="font-mono text-[10px] text-[#F59E0B]">
                                    • -
                                    {Math.round(
                                      (1 -
                                        (todayReadiness.trainingRecommendation.volumeMultiplier ??
                                          1)) *
                                        100
                                    )}
                                    % vol.
                                  </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2 font-mono text-[10px] text-[#64748B] mt-0.5 flex-wrap">
                              {workout.routineName && (
                                <span className="text-[#94A3B8]">Ficha: {workout.routineName}</span>
                              )}
                              {workout.targetDurationMinutes && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-2.5 w-2.5" />
                                  {workout.targetDurationMinutes} min
                                </span>
                              )}
                              {workout.plannedTime && (
                                <span>
                                  às {formatClockTime(workout.plannedTime, settings?.timeFormat)}
                                </span>
                              )}
                              {workoutConflicts.length > 0 && (
                                <span className="text-[#FF6B4A]">
                                  • {workoutConflicts[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartPlannedWorkout(workout)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff69] font-sans text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Iniciar este treino agora"
                          >
                            <Play className="h-3 w-3" />
                            <span className="hidden sm:inline">Iniciar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditWorkoutForm(workout)}
                            className="p-1.5 text-[#64748B] hover:text-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
                            title="Editar treino"
                            aria-label={`Editar ${workout.title || meta.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleRemoveWorkout(workout.id)}
                            className="p-1.5 text-[#64748B] hover:text-[#FF6B4A] rounded-lg transition-colors cursor-pointer"
                            title="Remover do dia"
                            aria-label={`Remover ${workout.title || meta.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Formulário de adicionar / editar treino no dia */}
            {isAddingWorkout && (
              <form
                onSubmit={handleSaveWorkoutToDay}
                className="p-4 rounded-xl bg-[#0E1520] border border-white/[0.06] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                    {editingWorkoutId
                      ? 'Editar treino planejado'
                      : `Novo treino • ${selectedWeekdayMeta.full}`}
                  </span>
                  <button
                    type="button"
                    onClick={resetWorkoutForm}
                    className="font-sans text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {availableSports.map((sport) => {
                    const Icon = sport.icon;
                    const active = newSportKey === sport.sportKey;
                    return (
                      <button
                        key={sport.sportKey}
                        type="button"
                        onClick={() => setNewSportKey(sport.sportKey)}
                        className={`p-2 rounded-lg text-xs font-sans flex items-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C2738] text-[#F1F5F9] font-semibold ring-1 ring-[#C8FF47]/60'
                            : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: sport.color }} />
                        <span className="truncate">{sport.name}</span>
                      </button>
                    );
                  })}
                </div>

                {newSportKey === 'strength' && routines.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <label className="font-sans text-xs text-[#94A3B8]">
                      Ficha de Musculação (opcional)
                    </label>
                    <select
                      value={newRoutineId}
                      onChange={(e) => setNewRoutineId(e.target.value)}
                      className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-3 py-2 outline-none"
                    >
                      <option value="">Treino Livre / Escolher na hora</option>
                      {routines.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.exercises.length} exercícios)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="font-sans text-xs text-[#94A3B8]">Título / Foco</label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Ex: Push A, Tiros 5 km..."
                      maxLength={80}
                      className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-3 py-2 outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="font-sans text-xs text-[#94A3B8]">Duração (min)</label>
                    <input
                      type="number"
                      min={10}
                      max={360}
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                      className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-xs rounded-lg px-3 py-2 outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="font-sans text-xs text-[#94A3B8]">Horário (opcional)</label>
                    <input
                      type="time"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      className="w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-xs rounded-lg px-3 py-2 outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
                    {editingWorkoutId ? 'Salvar Alterações' : 'Salvar na Agenda'}
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Card>
  );
};
