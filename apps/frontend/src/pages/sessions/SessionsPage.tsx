import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AppBottomSheet } from '../../components/ui/AppBottomSheet';
import { apiClient } from '../../lib/api';
import {
  SPORT_KEYS,
  FITDANCE_CLASS_FORMAT_LABELS,
  type SessionDTO,
  type SportKey,
  type FitDanceClassFormat,
} from '@pacelog/shared';
import {
  Search,
  X,
  Pencil,
} from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityCalendarIcon,
  VelocityChronoIcon,
  VelocityHistoryIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
  type VelocityIconComponent,
} from '../../components/brand/BrandIcons';
import { formatDuration } from '../../lib/utils';
import { useSettings } from '../../hooks/useSettings';
import { useToast } from '../../contexts/ToastContext';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';
import { StrengthHomePage } from '../../features/strength/pages/StrengthHomePage';
import { SchedulePage } from '../schedule/SchedulePage';

type SessionsSubTab = 'schedule' | 'strength' | 'history';

const SUB_TABS: { key: SessionsSubTab; label: string; icon: VelocityIconComponent }[] = [
  { key: 'schedule', label: 'Agenda', icon: VelocityCalendarIcon },
  { key: 'strength', label: 'Musculação', icon: VelocityStrengthIcon },
  { key: 'history', label: 'Histórico', icon: VelocityHistoryIcon },
];

const sportMeta: Record<
  string,
  {
    name: string;
    color: string;
    icon: VelocityIconComponent;
  }
> = {
  running: { name: 'Corrida', color: '#38BDF8', icon: VELOCITY_SPORT_ICONS.running },
  football: { name: 'Futebol', color: '#34D399', icon: VELOCITY_SPORT_ICONS.football },
  futevolei: { name: 'Futevôlei', color: '#F59E0B', icon: VELOCITY_SPORT_ICONS.futevolei },
  boxing: { name: 'Boxe', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.boxing },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#FF6B4A', icon: VELOCITY_SPORT_ICONS.jiujitsu },
  strength: { name: 'Musculação', color: '#C8FF47', icon: VELOCITY_SPORT_ICONS.strength },
  swimming: { name: 'Natação', color: '#22D3EE', icon: VELOCITY_SPORT_ICONS.swimming },
  cycling: { name: 'Ciclismo', color: '#34D399', icon: VELOCITY_SPORT_ICONS.cycling },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: VELOCITY_SPORT_ICONS.fitdance },
};

function startOfWeek(date: Date, weekStart: 'monday' | 'sunday' = 'monday'): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = weekStart === 'sunday' ? copy.getDay() : (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function getSessionGroupLabel(
  dateInput: Date | string,
  now: Date,
  weekStart: 'monday' | 'sunday' = 'monday'
): string {
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'Outros';

  const currentWeekStart = startOfWeek(now, weekStart);
  const lastWeekStart = new Date(currentWeekStart);
  lastWeekStart.setDate(currentWeekStart.getDate() - 7);

  const sessionWeekStart = startOfWeek(date, weekStart);
  if (sessionWeekStart.getTime() === currentWeekStart.getTime()) {
    return 'Esta Semana';
  }
  if (sessionWeekStart.getTime() === lastWeekStart.getTime()) {
    return 'Semana Passada';
  }

  return date.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
}

function getPrimaryMetricLabel(
  session: SessionDTO,
  formatters: {
    formatDistance: (km: number, decimals?: number) => string;
    formatWeight: (kg: number, decimals?: number) => string;
    formatSpeed: (kmh: number) => string;
  }
): string {
  const load = `${Math.round(session.sessionalLoad || 0)} AU`;

  switch (session.sportKey) {
    case 'running': {
      const km =
        session.metrics?.distanceKm !== undefined
          ? Number(session.metrics.distanceKm)
          : Number(session.metrics?.distanceMeters || 0) / 1000;
      return formatters.formatDistance(km, 1);
    }
    case 'cycling': {
      return session.metrics?.distanceKm
        ? formatters.formatDistance(Number(session.metrics.distanceKm), 1)
        : session.metrics?.averageSpeedKmh
          ? formatters.formatSpeed(Number(session.metrics.averageSpeedKmh))
          : load;
    }
    case 'swimming': {
      const meters = session.metrics?.totalDistanceMeters || session.metrics?.distanceMeters || 0;
      return `${meters} m`;
    }
    case 'strength': {
      return session.metrics?.totalVolumeKg
        ? formatters.formatWeight(Number(session.metrics.totalVolumeKg), 0)
        : `${session.metrics?.totalSets || 0} séries`;
    }
    case 'jiujitsu': {
      return session.metrics?.roundsCount
        ? `${session.metrics.roundsCount} rolas`
        : session.metrics?.gi === false
          ? 'No-Gi'
          : 'Gi';
    }
    case 'boxing': {
      return `${session.metrics?.roundsCount || 0} rds`;
    }
    case 'futevolei': {
      return session.metrics?.setsCount ? `${session.metrics.setsCount} sets` : load;
    }
    case 'fitdance': {
      if (session.metrics?.caloriesBurned) {
        return `${Math.round(Number(session.metrics.caloriesBurned))} kcal`;
      }
      if (session.metrics?.songsCount) {
        return `${session.metrics.songsCount} músicas`;
      }
      if (session.metrics?.choreographyMastery) {
        return `Domínio ${session.metrics.choreographyMastery}/5`;
      }
      return load;
    }
    default: {
      if (session.metrics?.distanceKm || session.metrics?.distanceMeters) {
        const km =
          session.metrics.distanceKm !== undefined
            ? Number(session.metrics.distanceKm)
            : Number(session.metrics.distanceMeters || 0) / 1000;
        return formatters.formatDistance(km, 1);
      }
      if (session.metrics?.totalVolumeKg) {
        return formatters.formatWeight(Number(session.metrics.totalVolumeKg), 0);
      }
      return load;
    }
  }
}

function getRpeBadgeVariant(rpe: number): 'emerald' | 'amber' | 'coral' {
  if (rpe >= 9) return 'coral';
  if (rpe >= 7) return 'amber';
  return 'emerald';
}

function parseTabParam(raw: string | null): SessionsSubTab {
  if (raw === 'strength' || raw === 'history') return raw;
  return 'schedule';
}

export const SessionsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTabParam(searchParams.get('tab'));

  const { settings, userSports, formatDistance, formatWeight, formatSpeed } = useSettings();
  const { success, error: toastError } = useToast();

  const [sessions, setSessions] = useState<SessionDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState<SportKey | 'all'>('all');

  // Estado do sheet de edição rápida de duração
  const [editingDurationSession, setEditingDurationSession] = useState<SessionDTO | null>(null);
  const [durationMinutesInput, setDurationMinutesInput] = useState<string>('45');
  const [isSavingDuration, setIsSavingDuration] = useState(false);

  const handleSelectTab = (tab: SessionsSubTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'schedule') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
      next.delete('day');
    }
    setSearchParams(next, { replace: true });
  };

  const resolveSportMeta = (key: string) => {
    const found = userSports.find((s) => s.sportKey === key);
    const base = sportMeta[key];
    return {
      name: found?.displayName || base?.name || key,
      color: base?.color || '#38BDF8',
      icon: base?.icon || VelocityRunningIcon,
    };
  };

  const sportFilterKeys = useMemo(() => {
    const keys = new Set<string>(SPORT_KEYS);
    for (const s of userSports) {
      if (s.isActive) keys.add(s.sportKey);
    }
    for (const s of sessions) {
      keys.add(s.sportKey);
    }
    return Array.from(keys);
  }, [userSports, sessions]);

  useEffect(() => {
    async function loadSessions() {
      try {
        const data = await apiClient<SessionDTO[]>('/api/sessions?limit=30');
        setSessions(data);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    loadSessions();
  }, []);

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sessions.filter((session) => {
      if (selectedSport !== 'all' && session.sportKey !== selectedSport) {
        return false;
      }
      if (!query) return true;
      const meta = resolveSportMeta(session.sportKey);
      const dateStr = new Date(session.startedAt).toLocaleDateString('pt-BR');
      const notes = (session.notes || '').toLowerCase();
      const formatLabel =
        session.sportKey === 'fitdance'
          ? (
              FITDANCE_CLASS_FORMAT_LABELS[
                (session.metrics?.classFormat || 'academy_class') as FitDanceClassFormat
              ] || ''
            ).toLowerCase()
          : '';
      return (
        meta.name.toLowerCase().includes(query) ||
        session.sportKey.toLowerCase().includes(query) ||
        dateStr.includes(query) ||
        notes.includes(query) ||
        formatLabel.includes(query)
      );
    });
  }, [sessions, selectedSport, searchQuery, userSports]);

  const groupedSessions = useMemo(() => {
    const now = new Date();
    const weekStart = settings?.weekStart || 'monday';
    const groups: Array<{ label: string; items: SessionDTO[] }> = [];
    const indexByLabel = new Map<string, number>();

    for (const session of filteredSessions) {
      const label = getSessionGroupLabel(session.startedAt, now, weekStart);
      const existingIdx = indexByLabel.get(label);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(session);
      } else {
        indexByLabel.set(label, groups.length);
        groups.push({ label, items: [session] });
      }
    }

    return groups;
  }, [filteredSessions, settings?.weekStart]);

  const openDurationEditor = (e: React.MouseEvent, session: SessionDTO) => {
    e.stopPropagation();
    const mins = Math.max(1, Math.round((session.durationSeconds || 60) / 60));
    setDurationMinutesInput(String(mins));
    setEditingDurationSession(session);
  };

  const handleSaveDuration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDurationSession || isSavingDuration) return;
    const mins = Number(durationMinutesInput);
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
      toastError('Informe uma duração válida entre 1 e 1440 minutos.');
      return;
    }

    const nextSeconds = Math.round(mins * 60);
    setIsSavingDuration(true);
    try {
      if (editingDurationSession.sportKey === 'strength') {
        await apiClient(`/api/strength/sessions/${editingDurationSession.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            durationMinutes: mins,
            durationSeconds: nextSeconds,
          }),
        });
      } else {
        await apiClient(`/api/sessions/${editingDurationSession.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            durationSeconds: nextSeconds,
          }),
        });
      }

      setSessions((prev) =>
        prev.map((item) =>
          item.id === editingDurationSession.id
            ? {
                ...item,
                durationSeconds: nextSeconds,
                sessionalLoad: Math.round(mins * (item.rpe || 5)),
              }
            : item
        )
      );
      invalidateFrontendRankingCache();
      setEditingDurationSession(null);
      success('Duração atualizada com sucesso.');
    } catch (err: any) {
      toastError(err?.message || 'Não foi possível atualizar a duração.');
    } finally {
      setIsSavingDuration(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 font-sans max-w-4xl mx-auto w-full">
      {/* Header limpo */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2.5">
          <h1 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] tracking-tight">
            Sessões
          </h1>
          {activeTab === 'history' && !isLoading && (
            <span className="font-mono text-[11px] text-[#64748B]">
              {filteredSessions.length} {filteredSessions.length === 1 ? 'registro' : 'registros'}
            </span>
          )}
        </div>
      </div>

      {/* Controle Segmentado no Topo: Agenda (1ª padrão) | Musculação | Histórico */}
      <div
        role="tablist"
        aria-label="Visões de sessões"
        className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#0E1520] border border-white/[0.06]"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => handleSelectTab(tab.key)}
              className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-sans font-semibold transition-all cursor-pointer min-w-0 ${
                active
                  ? 'bg-[#C8FF47] text-[#070B11] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Icon
                className="h-3.5 w-3.5 shrink-0"
                variant={active ? 'mono' : 'velocity'}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==========================================
          ABA 1 (PADRÃO): AGENDA
      ========================================== */}
      {activeTab === 'schedule' && <SchedulePage embedded />}

      {/* ==========================================
          ABA 2: MUSCULAÇÃO
      ========================================== */}
      {activeTab === 'strength' && <StrengthHomePage embedded />}

      {/* ==========================================
          ABA 3: HISTÓRICO
      ========================================== */}
      {activeTab === 'history' && (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-0.5">
            <div className="relative flex items-center shrink-0 w-36 sm:w-44">
              <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar..."
                aria-label="Buscar sessões"
                className="w-full h-8 pl-8 pr-6 rounded-full bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-xs font-sans text-[#F1F5F9] placeholder:text-[#64748B] outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 text-[#64748B] hover:text-[#F1F5F9]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedSport('all')}
              className={`shrink-0 h-8 px-3.5 rounded-full font-sans text-xs font-semibold transition-all cursor-pointer ${
                selectedSport === 'all'
                  ? 'bg-[#C8FF47] text-[#070B11]'
                  : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
              }`}
            >
              Todos
            </button>

            {sportFilterKeys.map((key) => {
              const meta = resolveSportMeta(key);
              const Icon = meta.icon;
              const active = selectedSport === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedSport(active ? 'all' : (key as SportKey))}
                  className={`shrink-0 h-8 inline-flex items-center gap-1.5 px-3.5 rounded-full font-sans text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1C2738] text-[#F1F5F9] ring-1 ring-[#C8FF47]/50'
                      : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" variant={active ? 'velocity' : 'mono'} />
                  <span>{meta.name}</span>
                </button>
              );
            })}
          </div>

          {isLoading ? (
            <div className="flex justify-center p-12">
              <div className="font-sans text-xs text-[#94A3B8] animate-pulse">
                Carregando histórico…
              </div>
            </div>
          ) : sessions.length === 0 ? (
            <Card className="p-10 flex flex-col items-center justify-center gap-2.5 bg-[#0E1520] border-white/[0.06]">
              <VelocityRunningIcon className="h-7 w-7" />
              <span className="font-sans text-sm text-[#94A3B8]">Nenhum treino registrado</span>
            </Card>
          ) : filteredSessions.length === 0 ? (
            <Card className="p-8 flex flex-col items-center justify-center gap-2 bg-[#0E1520] border-white/[0.06]">
              <span className="font-sans text-xs text-[#94A3B8]">
                Nenhuma sessão encontrada para o filtro
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSport('all');
                }}
                className="font-sans text-xs font-semibold text-[#C8FF47] hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </Card>
          ) : (
            <div className="flex flex-col gap-5">
              {groupedSessions.map((group) => (
                <section key={group.label} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#94A3B8]">
                      {group.label}
                    </h2>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {group.items.length}
                    </span>
                  </div>

                  <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
                    {group.items.map((session) => {
                      const meta = resolveSportMeta(session.sportKey);
                      const Icon = meta.icon;
                      const primaryMetric = getPrimaryMetricLabel(session, {
                        formatDistance,
                        formatWeight,
                        formatSpeed,
                      });
                      const durationStr = formatDuration(session.durationSeconds);
                      const dateLabel = new Date(session.startedAt).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                      });

                      return (
                        <div
                          key={session.id}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            navigate(
                              session.sportKey === 'strength'
                                ? `/strength/sessions/${session.id}`
                                : `/sessions/${session.id}`
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              navigate(
                                session.sportKey === 'strength'
                                  ? `/strength/sessions/${session.id}`
                                  : `/sessions/${session.id}`
                              );
                            }
                          }}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#151E2C] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#151E2C] shrink-0">
                              <Icon className="h-4 w-4" style={{ color: meta.color }} />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-sans text-sm font-semibold text-[#F1F5F9] truncate leading-tight">
                                {session.sportKey === 'fitdance'
                                  ? session.metrics?.title ||
                                    FITDANCE_CLASS_FORMAT_LABELS[
                                      (session.metrics?.classFormat ||
                                        'academy_class') as FitDanceClassFormat
                                    ] ||
                                    meta.name
                                  : meta.name}
                              </span>
                              <div className="flex items-center gap-2 mt-0.5">
                                {session.sportKey === 'fitdance' && (
                                  <>
                                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#A78BFA] font-semibold">
                                      FITDANCE
                                    </span>
                                    <span className="text-[#334155]">•</span>
                                  </>
                                )}
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  {dateLabel}
                                </span>
                                <span className="text-[#334155]">•</span>
                                <button
                                  type="button"
                                  onClick={(e) => openDurationEditor(e, session)}
                                  title="Editar duração da sessão"
                                  aria-label={`Editar duração de ${meta.name}`}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8] hover:text-[#C8FF47] transition-colors cursor-pointer"
                                >
                                  <VelocityChronoIcon className="h-3 w-3" variant="mono" />
                                  <span>
                                    {session.sportKey === 'fitdance'
                                      ? `${Math.max(1, Math.round(session.durationSeconds / 60))} min`
                                      : durationStr}
                                  </span>
                                  <Pencil className="h-2.5 w-2.5 opacity-70" />
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono text-xs font-semibold text-[#F1F5F9]">
                              {primaryMetric}
                            </span>

                            <Badge
                              variant={getRpeBadgeVariant(session.rpe)}
                              size="sm"
                              className="shrink-0"
                            >
                              RPE {session.rpe}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </Card>
                </section>
              ))}
            </div>
          )}

          {/* Bottom Sheet de Edição Rápida de Tempo */}
          <AppBottomSheet
            isOpen={Boolean(editingDurationSession)}
            onClose={() => setEditingDurationSession(null)}
            title="Editar Tempo da Sessão"
            subtitle={
              editingDurationSession
                ? `${resolveSportMeta(editingDurationSession.sportKey).name} • ${new Date(
                    editingDurationSession.startedAt
                  ).toLocaleDateString('pt-BR')}`
                : undefined
            }
            footer={
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setEditingDurationSession(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  form="quick-duration-form"
                  variant="primary"
                  isLoading={isSavingDuration}
                >
                  Salvar Tempo
                </Button>
              </div>
            }
          >
            <form id="quick-duration-form" onSubmit={handleSaveDuration} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="quick-duration-minutes"
                  className="font-sans text-xs font-medium text-[#94A3B8]"
                >
                  Duração total (minutos)
                </label>
                <input
                  id="quick-duration-minutes"
                  type="number"
                  min={1}
                  max={1440}
                  value={durationMinutesInput}
                  onChange={(e) => setDurationMinutesInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] font-mono text-base font-bold text-[#F1F5F9] outline-none"
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {[30, 45, 60, 75, 90].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDurationMinutesInput(String(preset))}
                    className={`px-3 py-1.5 rounded-lg font-mono text-xs transition-colors cursor-pointer ${
                      Number(durationMinutesInput) === preset
                        ? 'bg-[#C8FF47] text-[#070B11] font-bold'
                        : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {preset} min
                  </button>
                ))}
              </div>
            </form>
          </AppBottomSheet>
        </>
      )}
    </div>
  );
};
