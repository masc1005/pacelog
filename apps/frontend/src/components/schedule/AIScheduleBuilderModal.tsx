import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  ChevronRight,
  Pin,
  Moon,
  Check,
  RefreshCw,
  Clock,
} from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityCalendarIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';
import { clsx } from 'clsx';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { scheduleApi } from '../../services/schedule.api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import type {
  SportKey,
  WeeklyScheduleDTO,
  GeneratedWeeklyScheduleDTO,
  AIScheduleActivityPreference,
} from '@pacelog/shared';
import { formatAiModelLabel } from '@pacelog/shared';

interface AIScheduleBuilderModalProps {
  onScheduleApplied: (updated: WeeklyScheduleDTO) => void;
  /** 'button' renderiza pílula compacta #9B7BFF para cabeçalho da Agenda; 'banner' renderiza linha inteira */
  triggerVariant?: 'button' | 'banner';
  /** Permite controlar abertura externamente (ex: Passo 5 do Onboarding) */
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  initialActivities?: Record<string, AIScheduleActivityPreference>;
  initialNotes?: string;
  overrideAvailableSports?: SportKey[];
}

const WEEKDAYS = [
  { weekday: 0, short: 'SEG', full: 'Segunda-feira' },
  { weekday: 1, short: 'TER', full: 'Terça-feira' },
  { weekday: 2, short: 'QUA', full: 'Quarta-feira' },
  { weekday: 3, short: 'QUI', full: 'Quinta-feira' },
  { weekday: 4, short: 'SEX', full: 'Sexta-feira' },
  { weekday: 5, short: 'SÁB', full: 'Sábado' },
  { weekday: 6, short: 'DOM', full: 'Domingo' },
];

const SPORT_META: Record<
  SportKey,
  {
    name: string;
    color: string;
    defaultDuration: number;
    defaultSessions: number;
    icon: VelocityIconComponent;
  }
> = {
  strength: {
    name: 'Musculação',
    color: '#9B7BFF',
    defaultDuration: 50,
    defaultSessions: 3,
    icon: VELOCITY_SPORT_ICONS.strength,
  },
  running: {
    name: 'Corrida',
    color: '#34D399',
    defaultDuration: 45,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.running,
  },
  boxing: {
    name: 'Boxe',
    color: '#FF6B4A',
    defaultDuration: 60,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.boxing,
  },
  jiujitsu: {
    name: 'Jiu-Jitsu',
    color: '#F59E0B',
    defaultDuration: 60,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.jiujitsu,
  },
  football: {
    name: 'Futebol',
    color: '#C8FF47',
    defaultDuration: 60,
    defaultSessions: 1,
    icon: VELOCITY_SPORT_ICONS.football,
  },
  futevolei: {
    name: 'Futevôlei',
    color: '#F59E0B',
    defaultDuration: 60,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.futevolei,
  },
  cycling: {
    name: 'Ciclismo',
    color: '#34D399',
    defaultDuration: 60,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.cycling,
  },
  swimming: {
    name: 'Natação',
    color: '#38BDF8',
    defaultDuration: 45,
    defaultSessions: 2,
    icon: VELOCITY_SPORT_ICONS.swimming,
  },
  fitdance: {
    name: 'FitDance',
    color: '#A78BFA',
    defaultDuration: 50,
    defaultSessions: 3,
    icon: VELOCITY_SPORT_ICONS.fitdance,
  },
};

export const AIScheduleBuilderModal: React.FC<AIScheduleBuilderModalProps> = ({
  onScheduleApplied,
  triggerVariant = 'banner',
  externalOpen,
  onExternalOpenChange,
  hideTrigger = false,
  initialActivities,
  initialNotes,
  overrideAvailableSports,
}) => {
  const { success, error: toastError } = useToast();
  const { settings, userSports } = useSettings();

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = typeof externalOpen === 'boolean';
  const isOpen = isControlled ? externalOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onExternalOpenChange?.(next);
  };

  const [selectedActivities, setSelectedActivities] = useState<
    Record<string, AIScheduleActivityPreference>
  >(
    () =>
      initialActivities && Object.keys(initialActivities).length > 0
        ? initialActivities
        : {
            strength: {
              sportKey: 'strength',
              sessionsPerWeek: 3,
              fixedWeekdays: [],
              targetDurationMinutes: 50,
            },
          }
  );
  const [restWeekdays, setRestWeekdays] = useState<number[]>([6]);
  const [allowDoubleSessions, setAllowDoubleSessions] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>(initialNotes ?? '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [generatedPlan, setGeneratedPlan] = useState<GeneratedWeeklyScheduleDTO | null>(null);

  useEffect(() => {
    if (initialActivities && Object.keys(initialActivities).length > 0) {
      setSelectedActivities(initialActivities);
    }
  }, [initialActivities]);

  useEffect(() => {
    if (typeof initialNotes === 'string') {
      setNotes(initialNotes);
    }
  }, [initialNotes]);

  const displayedWeekdays = useMemo(() => {
    if (settings?.weekStart === 'sunday') {
      return [WEEKDAYS[6], ...WEEKDAYS.slice(0, 6)];
    }
    return WEEKDAYS;
  }, [settings?.weekStart]);

  const availableSports = useMemo(() => {
    if (overrideAvailableSports && overrideAvailableSports.length > 0) {
      return overrideAvailableSports.map((key) => ({
        sportKey: key,
        name: SPORT_META[key].name,
        color: SPORT_META[key].color,
        defaultDuration: SPORT_META[key].defaultDuration,
        defaultSessions: SPORT_META[key].defaultSessions,
        icon: SPORT_META[key].icon,
      }));
    }

    const active = userSports.filter((s) => s.isActive && SPORT_META[s.sportKey as SportKey]);
    if (active.length === 0) {
      return (Object.keys(SPORT_META) as SportKey[]).map((key) => ({
        sportKey: key,
        name: SPORT_META[key].name,
        color: SPORT_META[key].color,
        defaultDuration: SPORT_META[key].defaultDuration,
        defaultSessions: SPORT_META[key].defaultSessions,
        icon: SPORT_META[key].icon,
      }));
    }
    return active.map((s) => {
      const key = s.sportKey as SportKey;
      const base = SPORT_META[key];
      return {
        sportKey: key,
        name: s.displayName || base.name,
        color: base.color,
        defaultDuration: base.defaultDuration,
        defaultSessions: base.defaultSessions,
        icon: base.icon,
      };
    });
  }, [userSports, overrideAvailableSports]);

  const toggleSportSelection = (sportKey: SportKey) => {
    setSelectedActivities((prev) => {
      const next = { ...prev };
      if (next[sportKey]) {
        delete next[sportKey];
      } else {
        const meta = SPORT_META[sportKey];
        next[sportKey] = {
          sportKey,
          sessionsPerWeek: meta?.defaultSessions ?? 2,
          fixedWeekdays: [],
          targetDurationMinutes: meta?.defaultDuration ?? 45,
        };
      }
      return next;
    });
  };

  const updateActivitySessionsCount = (sportKey: SportKey, delta: number) => {
    setSelectedActivities((prev) => {
      const curr = prev[sportKey];
      if (!curr) return prev;
      const minSessions = Math.max(1, curr.fixedWeekdays.length);
      const nextSessions = Math.min(7, Math.max(minSessions, curr.sessionsPerWeek + delta));
      return {
        ...prev,
        [sportKey]: {
          ...curr,
          sessionsPerWeek: nextSessions,
        },
      };
    });
  };

  const toggleFixedWeekday = (sportKey: SportKey, weekday: number) => {
    setSelectedActivities((prev) => {
      const curr = prev[sportKey];
      if (!curr) return prev;
      const exists = curr.fixedWeekdays.includes(weekday);
      const nextFixed = exists
        ? curr.fixedWeekdays.filter((d) => d !== weekday)
        : [...curr.fixedWeekdays, weekday];
      const nextSessions = Math.max(curr.sessionsPerWeek, nextFixed.length, 1);

      if (!exists) {
        setRestWeekdays((rPrev) => rPrev.filter((d) => d !== weekday));
      }

      return {
        ...prev,
        [sportKey]: {
          ...curr,
          fixedWeekdays: nextFixed,
          sessionsPerWeek: nextSessions,
        },
      };
    });
  };

  const updateActivityDuration = (sportKey: SportKey, minutes: number) => {
    setSelectedActivities((prev) => {
      const curr = prev[sportKey];
      if (!curr) return prev;
      return {
        ...prev,
        [sportKey]: {
          ...curr,
          targetDurationMinutes: minutes,
        },
      };
    });
  };

  const toggleRestWeekday = (weekday: number) => {
    setRestWeekdays((prev) =>
      prev.includes(weekday) ? prev.filter((d) => d !== weekday) : [...prev, weekday]
    );
  };

  const handleGenerate = async () => {
    const activitiesList = Object.values(selectedActivities);
    if (activitiesList.length === 0) {
      toastError('Selecione pelo menos uma atividade para a semana.');
      return;
    }

    setIsGenerating(true);
    try {
      const generated = await scheduleApi.generateWithAI({
        activities: activitiesList,
        restWeekdays,
        allowDoubleSessions,
        notes: notes.trim() || undefined,
      });
      setGeneratedPlan(generated);
    } catch (err: any) {
      toastError(err?.message || 'Não foi possível gerar a sugestão de cronograma.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplySchedule = async () => {
    if (!generatedPlan || isApplying) return;
    setIsApplying(true);
    try {
      const updated = await scheduleApi.updateSchedule({
        days: generatedPlan.days,
      });
      onScheduleApplied(updated);
      success('Cronograma semanal da IA aplicado com sucesso!');
      setOpen(false);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao aplicar o cronograma.');
    } finally {
      setIsApplying(false);
    }
  };

  const activeList = Object.values(selectedActivities);

  return (
    <>
      {!hideTrigger &&
        (triggerVariant === 'button' ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#9B7BFF]/15 hover:bg-[#9B7BFF]/25 border border-[#9B7BFF]/30 text-[#C4B5FD] hover:text-white font-sans text-xs font-semibold transition-colors shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#9B7BFF]" />
            <span>Montar com IA</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="w-full px-4 py-3 rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-[#9B7BFF]/25 hover:border-[#9B7BFF]/45 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="h-4 w-4 text-[#9B7BFF] shrink-0" />
              <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                Montar com IA
              </span>
              <Badge variant="ai" size="sm">
                IA
              </Badge>
            </div>
            <span className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#9B7BFF] shrink-0">
              Planejar
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}

      <AppBottomSheet
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        title="Montar Agenda com IA"
        subtitle="Atividades, frequência, dias fixos e distribuição inteligente"
        closeLabel="Fechar assistente de cronograma"
        maxWidthClassName="sm:max-w-2xl"
        icon={
          <div className="w-9 h-9 rounded-xl bg-[#9B7BFF]/15 flex items-center justify-center text-[#9B7BFF]">
            <Sparkles className="h-4 w-4" />
          </div>
        }
        footer={
          generatedPlan ? (
            <Button
              variant="primary"
              size="md"
              isLoading={isApplying}
              onClick={handleApplySchedule}
              leftIcon={<Check className="h-4 w-4" />}
              className="w-full justify-center"
            >
              Aplicar Este Cronograma na Semana
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-5">
          {/* 1. Escolha das Modalidades da Semana */}
          <div className="flex flex-col gap-2">
            <span className="font-sans text-xs font-medium text-[#94A3B8]">
              1. Quais modalidades você quer treinar na semana?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {availableSports.map((sport) => {
                const Icon = sport.icon;
                const isSelected = Boolean(selectedActivities[sport.sportKey]);
                return (
                  <button
                    key={sport.sportKey}
                    type="button"
                    onClick={() => toggleSportSelection(sport.sportKey)}
                    className={clsx(
                      'p-2.5 rounded-xl font-sans text-xs flex items-center gap-2 transition-all cursor-pointer',
                      isSelected
                        ? 'bg-[#9B7BFF]/20 text-[#F1F5F9] font-semibold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" style={{ color: sport.color }} />
                    <span className="truncate">{sport.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Frequência e Dias Fixos por Atividade */}
          {activeList.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <span className="font-sans text-xs font-medium text-[#94A3B8]">
                2. Frequência semanal e dias fixos
              </span>

              <div className="flex flex-col gap-3">
                {activeList.map((pref) => {
                  const sportInfo =
                    availableSports.find((s) => s.sportKey === pref.sportKey) ||
                    SPORT_META[pref.sportKey];
                  const Icon = sportInfo.icon;

                  return (
                    <div
                      key={pref.sportKey}
                      className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${sportInfo.color}20` }}
                          >
                            <Icon className="h-3.5 w-3.5" style={{ color: sportInfo.color }} />
                          </div>
                          <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
                            {sportInfo.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-[#0E1520] rounded-xl px-2.5 py-1.5">
                            <Clock className="h-3 w-3 text-[#94A3B8]" />
                            <select
                              aria-label={`Duração de ${sportInfo.name}`}
                              value={pref.targetDurationMinutes || 45}
                              onChange={(e) =>
                                updateActivityDuration(pref.sportKey, Number(e.target.value))
                              }
                              className="bg-transparent font-mono text-xs text-[#F1F5F9] outline-none"
                            >
                              {[30, 45, 50, 60, 75, 90, 120].map((m) => (
                                <option key={m} value={m} className="bg-[#0E1520]">
                                  {m} min
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5 bg-[#0E1520] rounded-xl px-2 py-1">
                            <button
                              type="button"
                              onClick={() => updateActivitySessionsCount(pref.sportKey, -1)}
                              className="w-6 h-6 rounded-lg bg-[#151E2C] text-[#CBD5E1] hover:text-white font-mono text-xs font-bold flex items-center justify-center cursor-pointer"
                              aria-label={`Diminuir sessões de ${sportInfo.name}`}
                            >
                              -
                            </button>
                            <span className="font-mono text-xs font-bold text-[#F1F5F9] min-w-[44px] text-center">
                              {pref.sessionsPerWeek}x/sem
                            </span>
                            <button
                              type="button"
                              onClick={() => updateActivitySessionsCount(pref.sportKey, 1)}
                              className="w-6 h-6 rounded-lg bg-[#151E2C] text-[#CBD5E1] hover:text-white font-mono text-xs font-bold flex items-center justify-center cursor-pointer"
                              aria-label={`Aumentar sessões de ${sportInfo.name}`}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="font-sans text-[11px] text-[#94A3B8] flex items-center gap-1">
                          <Pin className="h-3 w-3 text-[#9B7BFF]" />
                          Fixar dias obrigatórios (opcional):
                        </span>
                        <div className="grid grid-cols-7 gap-1">
                          {displayedWeekdays.map((day) => {
                            const isFixed = pref.fixedWeekdays.includes(day.weekday);
                            return (
                              <button
                                key={day.weekday}
                                type="button"
                                onClick={() => toggleFixedWeekday(pref.sportKey, day.weekday)}
                                className={clsx(
                                  'py-1.5 rounded-lg font-mono text-[10px] uppercase transition-all flex items-center justify-center cursor-pointer',
                                  isFixed
                                    ? 'bg-[#9B7BFF]/25 text-[#C4B5FD] font-bold'
                                    : 'bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9]'
                                )}
                                title={
                                  isFixed
                                    ? `${sportInfo.name} fixado na ${day.full}`
                                    : `Fixar ${sportInfo.name} na ${day.full}`
                                }
                              >
                                {day.short}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Dias de Descanso (Off) e Preferências */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-2">
              <span className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                <Moon className="h-3.5 w-3.5 text-[#94A3B8]" /> Dias de descanso preferidos
              </span>
              <div className="grid grid-cols-7 gap-1">
                {displayedWeekdays.map((day) => {
                  const isRest = restWeekdays.includes(day.weekday);
                  return (
                    <button
                      key={day.weekday}
                      type="button"
                      onClick={() => toggleRestWeekday(day.weekday)}
                      className={clsx(
                        'py-1.5 rounded-lg font-mono text-[10px] uppercase transition-colors cursor-pointer',
                        isRest
                          ? 'bg-[#34D399]/20 text-[#34D399] font-bold'
                          : 'bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9]'
                      )}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col justify-between gap-2">
              <span className="font-sans text-xs font-medium text-[#CBD5E1]">
                Regras de distribuição
              </span>
              <label className="flex items-center gap-2 font-sans text-xs text-[#F1F5F9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDoubleSessions}
                  onChange={(e) => setAllowDoubleSessions(e.target.checked)}
                  className="accent-[#9B7BFF]"
                />
                <span>Permitir 2 treinos no mesmo dia se necessário</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Obs: evitar perna na sexta…"
                maxLength={200}
                className="w-full bg-[#0E1520] border border-white/[0.06] focus:border-[#9B7BFF]/60 text-[#F1F5F9] font-sans text-xs rounded-xl px-3 py-2 outline-none placeholder:text-[#64748B]"
              />
            </div>
          </div>

          <Button
            variant="ai"
            size="md"
            isLoading={isGenerating}
            disabled={activeList.length === 0 || isApplying}
            onClick={handleGenerate}
            leftIcon={
              generatedPlan ? (
                <RefreshCw className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )
            }
            className="w-full justify-center"
          >
            {generatedPlan
              ? 'Gerar Nova Distribuição com IA'
              : 'Montar Cronograma da Semana com IA'}
          </Button>

          {/* Preview do Cronograma Gerado */}
          {generatedPlan && (
            <div className="p-4 rounded-2xl bg-[#151E2C] flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <VelocityCalendarIcon className="h-4 w-4 text-[#9B7BFF]" variant="mono" />
                  <h3 className="font-sans text-sm font-bold text-[#F1F5F9]">
                    Sugestão da Semana
                  </h3>
                </div>
                {generatedPlan.modelUsed && (
                  <Badge variant="ai" size="sm">
                    {formatAiModelLabel(generatedPlan.modelUsed)}
                  </Badge>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#0E1520] font-sans text-xs text-[#CBD5E1] leading-relaxed">
                <strong className="font-sans text-[11px] font-semibold text-[#9B7BFF] block mb-0.5">
                  Estratégia da IA:
                </strong>
                {generatedPlan.rationale}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {displayedWeekdays.map((dayInfo) => {
                  const dayPlan = generatedPlan.days.find(
                    (d) => d.weekday === dayInfo.weekday
                  );
                  const workouts = dayPlan?.workouts || [];
                  const isRest = Boolean(dayPlan?.isRestDay) || workouts.length === 0;

                  return (
                    <div
                      key={dayInfo.weekday}
                      className="p-3 rounded-xl bg-[#0E1520] flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-xs font-semibold text-[#F1F5F9]">
                          {dayInfo.full}
                        </span>
                        {isRest ? (
                          <Badge variant="neutral" size="sm">
                            Descanso
                          </Badge>
                        ) : (
                          <span className="font-mono text-[10px] text-[#34D399]">
                            {workouts.length} treino{workouts.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      {isRest ? (
                        <span className="font-sans text-xs text-[#64748B] flex items-center gap-1">
                          <Moon className="h-3 w-3" /> Recuperação
                        </span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {workouts.map((w) => {
                            const meta = SPORT_META[w.sportKey] || SPORT_META.running;
                            const Icon = meta.icon;
                            const isFixedHere =
                              selectedActivities[w.sportKey]?.fixedWeekdays?.includes(
                                dayInfo.weekday
                              );
                            return (
                              <div
                                key={w.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#151E2C]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Icon
                                    className="h-3.5 w-3.5 shrink-0"
                                    style={{ color: meta.color }}
                                  />
                                  <span className="font-sans text-xs text-[#F1F5F9] font-medium truncate">
                                    {w.title || meta.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isFixedHere && (
                                    <Badge variant="ai" size="sm">
                                      Fixo
                                    </Badge>
                                  )}
                                  {w.targetDurationMinutes && (
                                    <span className="font-mono text-[10px] text-[#94A3B8]">
                                      {w.targetDurationMinutes}m
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </AppBottomSheet>
    </>
  );
};
