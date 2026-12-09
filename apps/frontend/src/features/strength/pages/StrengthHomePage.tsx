import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useActiveStrengthSession } from '../hooks/useActiveStrengthSession';
import { strengthApi } from '../../../services/strength.api';
import { formatDuration } from '../hooks/useSessionTimer';
import { randomUUID, toLocalInputDateTime } from '../../../lib/utils';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useToast } from '../../../contexts/ToastContext';
import { useSettings } from '../../../hooks/useSettings';
import { AIWorkoutBuilderCard } from '../components/AIWorkoutBuilderCard';
import { StrengthInsightCard } from '../components/StrengthInsightCard';
import {
  Dumbbell,
  ArrowLeft,
  Play,
  Bookmark,
  Trash2,
  Layers,
  History,
  ChevronRight,
  ChevronDown,
  Clock,
} from 'lucide-react';
import type {
  StrengthRoutineDTO,
  GeneratedStrengthWorkoutDTO,
  CompletedStrengthSession,
} from '@pacelog/shared';

interface StrengthHomePageProps {
  embedded?: boolean;
}

export interface StrengthStartTimeState {
  isCustomStartedAt: boolean;
  customStartedAt: string;
}

/**
 * Resolve o timestamp ISO real de início da sessão:
 * - No modo automático (`isCustomStartedAt = false`), sempre usa o instante atual (`now`).
 * - No modo customizado (`isCustomStartedAt = true`), usa o horário escolhido pelo usuário.
 */
export function resolveStrengthStartIso(
  state: StrengthStartTimeState,
  now: Date = new Date()
): string {
  if (!state.isCustomStartedAt || !state.customStartedAt) {
    return now.toISOString();
  }
  const parsed = new Date(state.customStartedAt);
  return Number.isNaN(parsed.getTime()) ? now.toISOString() : parsed.toISOString();
}

/**
 * Restaura o seletor de início para o modo automático ("Agora") com o horário local atual.
 */
export function resetStrengthStartTimeToNow(now: Date = new Date()): StrengthStartTimeState {
  return {
    isCustomStartedAt: false,
    customStartedAt: toLocalInputDateTime(now),
  };
}

function getFriendlyStartError(err: any, fallback: string): string {
  return (err?.details as any)?.message || err?.message || fallback;
}

export const StrengthHomePage: React.FC<StrengthHomePageProps> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { success, error: toastError } = useToast();
  const { formatWeight, formatTime } = useSettings();
  const { session, isLoading, setSession, refreshSession } = useActiveStrengthSession();
  const [customStartedAt, setCustomStartedAt] = useState<string>(() =>
    toLocalInputDateTime(new Date())
  );
  const [isCustomStartedAt, setIsCustomStartedAt] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [startingRoutineId, setStartingRoutineId] = useState<string | null>(null);
  const [routines, setRoutines] = useState<StrengthRoutineDTO[]>([]);
  const [isLoadingRoutines, setIsLoadingRoutines] = useState(true);
  const [recentSessions, setRecentSessions] = useState<CompletedStrengthSession[]>([]);
  const [deletingRoutineId, setDeletingRoutineId] = useState<string | null>(null);
  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoStartFailed, setAutoStartFailed] = useState(false);
  const startedRef = useRef(false);

  const state = location.state as {
    startedAt?: string;
    autoStart?: boolean;
    routineId?: string;
  } | null;
  const passedStartedAt = state?.startedAt;
  const autoStart = state?.autoStart;
  const passedRoutineId = state?.routineId;

  useEffect(() => {
    refreshSession().catch(() => null);

    strengthApi
      .listRoutines()
      .then((data) => setRoutines(data || []))
      .catch(() => setRoutines([]))
      .finally(() => setIsLoadingRoutines(false));

    strengthApi
      .listSessions(1, 3)
      .then((data) => {
        const items = Array.isArray(data) ? data : ((data as any)?.items || []);
        setRecentSessions(items.slice(0, 3));
      })
      .catch(() => setRecentSessions([]));
  }, [refreshSession]);

  useEffect(() => {
    if (isLoading) return;

    if (session && !embedded) {
      navigate('/strength/active', { replace: true });
      return;
    }

    if (!embedded && autoStart && passedStartedAt && !startedRef.current) {
      startedRef.current = true;
      setIsStarting(true);
      strengthApi
        .startSession({
          operationId: randomUUID(),
          startedAt: passedStartedAt,
          routineId: passedRoutineId,
        })
        .then((created) => {
          setSession(created);
          navigate('/strength/active', { replace: true });
        })
        .catch(async (err: any) => {
          console.error('Erro ao auto-iniciar sessão de musculação:', err);
          if (err?.code === 'STRENGTH_SESSION_ALREADY_ACTIVE') {
            const active = await refreshSession();
            if (active) {
              navigate('/strength/active', { replace: true });
              return;
            }
          }
          setAutoStartFailed(true);
          setIsStarting(false);
          setError(getFriendlyStartError(err, 'Erro ao iniciar treino.'));
        });
    }
  }, [
    isLoading,
    session,
    embedded,
    autoStart,
    passedStartedAt,
    passedRoutineId,
    navigate,
    setSession,
    refreshSession,
  ]);

  const handleStart = async (routineId?: string) => {
    if (session) {
      navigate('/strength/active');
      return;
    }
    if (isStarting || startingRoutineId) return;
    if (routineId) {
      setStartingRoutineId(routineId);
    } else {
      setIsStarting(true);
    }
    setError(null);
    try {
      const isoDate = resolveStrengthStartIso(
        { isCustomStartedAt, customStartedAt },
        new Date()
      );
      const created = await strengthApi.startSession({
        operationId: randomUUID(),
        startedAt: isoDate,
        routineId,
      });
      setSession(created);
      navigate('/strength/active', { replace: !embedded });
    } catch (err: any) {
      console.error('Erro ao iniciar treino:', err);
      if (err?.code === 'STRENGTH_SESSION_ALREADY_ACTIVE') {
        const active = await refreshSession();
        if (active) {
          navigate('/strength/active', { replace: !embedded });
          return;
        }
      }
      setError(getFriendlyStartError(err, 'Erro ao iniciar treino.'));
      setIsStarting(false);
      setStartingRoutineId(null);
    }
  };

  const handleStartGeneratedWorkout = async (workout: GeneratedStrengthWorkoutDTO) => {
    if (session) {
      navigate('/strength/active');
      return;
    }
    if (isStarting || startingRoutineId) return;
    setIsStarting(true);
    setError(null);
    try {
      const isoDate = resolveStrengthStartIso(
        { isCustomStartedAt, customStartedAt },
        new Date()
      );
      const created = await strengthApi.startSession({
        operationId: randomUUID(),
        startedAt: isoDate,
        notes: `IA Personal: ${workout.name}`,
        exercises: workout.exercises,
      });
      setSession(created);
      navigate('/strength/active', { replace: !embedded });
    } catch (err: any) {
      console.error('Erro ao iniciar treino gerado pela IA:', err);
      if (err?.code === 'STRENGTH_SESSION_ALREADY_ACTIVE') {
        const active = await refreshSession();
        if (active) {
          navigate('/strength/active', { replace: !embedded });
          return;
        }
      }
      setError(getFriendlyStartError(err, 'Erro ao iniciar treino gerado pela IA.'));
      setIsStarting(false);
    }
  };

  const handleDeleteRoutine = async (routineId: string, name: string) => {
    setDeletingRoutineId(routineId);
    try {
      await strengthApi.deleteRoutine(routineId);
      setRoutines((prev) => prev.filter((r) => r.id !== routineId));
      setExpandedRoutineId((prev) => (prev === routineId ? null : prev));
      success(`Ficha "${name}" removida.`);
    } catch (err: any) {
      toastError(err?.message || 'Erro ao excluir ficha.');
    } finally {
      setDeletingRoutineId(null);
    }
  };

  if (isLoading || (!embedded && autoStart && passedStartedAt && !autoStartFailed)) {
    return (
      <div className="flex items-center justify-center min-h-[30vh]" aria-busy="true">
        <p className="font-sans text-xs text-[#94A3B8] animate-pulse">
          {autoStart ? 'Iniciando treino…' : 'Carregando…'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col ${
        embedded ? 'w-full' : 'max-w-lg mx-auto w-full'
      } gap-4 font-sans`}
    >
      {!embedded && (
        <header className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <button
            type="button"
            className="flex items-center gap-1.5 font-sans text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] transition-colors cursor-pointer"
            onClick={() => navigate('/sessions?tab=strength')}
            aria-label="Voltar para Sessões"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Sessões</span>
          </button>
          <Link
            to="/strength/history"
            className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
          >
            <History className="h-3.5 w-3.5" />
            <span>Histórico</span>
          </Link>
        </header>
      )}

      {/* Banner de sessão em andamento */}
      {session && (
        <Card className="p-4 bg-[#151E2C] border-[#C8FF47]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#C8FF47] animate-pulse shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                Sessão em andamento
              </span>
              <span className="font-mono text-[11px] text-[#94A3B8]">
                {session.exercises.length} exerc. registrados
              </span>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/strength/active')}
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Retomar
          </Button>
        </Card>
      )}

      {/* 1. Card compacto Início Rápido com CTA #C8FF47 (Treino Livre) */}
      <Card className="p-4 sm:p-5 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#151E2C] flex items-center justify-center text-[#C8FF47] shrink-0">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <h2 className="font-sans text-base sm:text-lg font-bold text-[#F1F5F9] leading-tight">
                Início Rápido
              </h2>
              <span className="font-sans text-xs text-[#94A3B8]">
                Registre cargas, séries e descanso em tempo real
              </span>
            </div>
          </div>

          <Button
            variant="primary"
            size="md"
            isLoading={isStarting}
            disabled={!!startingRoutineId}
            onClick={() => handleStart()}
            leftIcon={<Play className="h-4 w-4" />}
            className="shrink-0"
          >
            {session ? 'Abrir Ativo' : 'Treino Livre'}
          </Button>
        </div>

        {error && (
          <div className="p-3 bg-[#FF6B4A]/10 rounded-xl font-sans text-xs text-[#FF6B4A]">
            {error}
          </div>
        )}

        <div className="w-full min-w-0 overflow-hidden pt-2.5 border-t border-white/[0.06] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="h-3.5 w-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
              <label
                htmlFor="strength-start-time"
                className="font-sans text-xs text-[#94A3B8] shrink-0"
              >
                Início
              </label>
              {isCustomStartedAt && (
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/25 px-1.5 py-0.5 rounded-full truncate">
                  Customizado
                </span>
              )}
            </div>
            <button
              id="btn-strength-start-now"
              type="button"
              onClick={() => {
                const reset = resetStrengthStartTimeToNow(new Date());
                setCustomStartedAt(reset.customStartedAt);
                setIsCustomStartedAt(reset.isCustomStartedAt);
              }}
              className={`font-sans text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
                isCustomStartedAt
                  ? 'px-2.5 py-1 rounded-full bg-[#C8FF47]/15 text-[#C8FF47] border border-[#C8FF47]/30 hover:bg-[#C8FF47]/25'
                  : 'text-[#C8FF47] hover:underline'
              }`}
            >
              {isCustomStartedAt ? 'Usar agora' : 'Agora'}
            </button>
          </div>

          <div className="w-full min-w-0">
            <input
              id="strength-start-time"
              type="datetime-local"
              value={customStartedAt}
              onChange={(e) => {
                const nextValue = e.target.value;
                setCustomStartedAt(nextValue);
                setIsCustomStartedAt(Boolean(nextValue));
              }}
              className="w-full min-w-0 max-w-full box-border bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-[13px] rounded-xl px-3 py-2 outline-none transition-colors"
            />
          </div>
        </div>
      </Card>

      {/* 2. Banner compacto Montar Treino com IA (#9B7BFF, sem truncamento) */}
      <AIWorkoutBuilderCard
        onStartGeneratedWorkout={handleStartGeneratedWorkout}
        onRoutineSaved={(newRoutine) => setRoutines((prev) => [newRoutine, ...prev])}
        disabled={isStarting || !!startingRoutineId}
      />

      {/* 3. Lista limpa de Minhas Fichas */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[#94A3B8]" />
            <h3 className="font-sans text-sm font-semibold text-[#F1F5F9]">Minhas Fichas</h3>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">
            {routines.length} {routines.length === 1 ? 'ficha' : 'fichas'}
          </span>
        </div>

        {isLoadingRoutines ? (
          <Card className="p-4 bg-[#0E1520] border-white/[0.06] flex justify-center">
            <span className="font-sans text-xs text-[#94A3B8] animate-pulse">
              Carregando fichas…
            </span>
          </Card>
        ) : routines.length === 0 ? (
          <Card className="p-4 bg-[#0E1520] border-white/[0.06] flex items-center gap-3">
            <Layers className="h-4 w-4 text-[#64748B] shrink-0" />
            <p className="font-sans text-xs text-[#94A3B8]">
              Nenhuma ficha salva. Monte um treino com IA ou salve ao concluir uma sessão.
            </p>
          </Card>
        ) : (
          <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
            {routines.map((routine) => {
              const totalSets = routine.exercises.reduce(
                (acc, ex) => acc + (ex.sets?.length || 0),
                0
              );
              const isStartingThis = startingRoutineId === routine.id;
              const isDeletingThis = deletingRoutineId === routine.id;
              const isExpanded = expandedRoutineId === routine.id;

              return (
                <div key={routine.id} className="px-4 py-3 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRoutineId((prev) => (prev === routine.id ? null : routine.id))
                      }
                      aria-expanded={isExpanded}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer py-0.5"
                    >
                      <ChevronDown
                        className={`h-4 w-4 text-[#64748B] shrink-0 transition-transform duration-150 ${
                          isExpanded ? 'rotate-0 text-[#F1F5F9]' : '-rotate-90'
                        }`}
                      />
                      <div className="flex flex-col min-w-0">
                        <h4 className="font-sans text-sm font-semibold text-[#F1F5F9] truncate leading-tight">
                          {routine.name}
                        </h4>
                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8] mt-0.5">
                          <span>{routine.exercises.length} exerc.</span>
                          <span>•</span>
                          <span>{totalSets} séries</span>
                          {routine.lastUsedAt && (
                            <>
                              <span>•</span>
                              <span className="text-[#64748B]">
                                {new Date(routine.lastUsedAt).toLocaleDateString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={isStartingThis}
                      disabled={isStarting || (!!startingRoutineId && !isStartingThis)}
                      onClick={() => handleStart(routine.id)}
                      leftIcon={<Play className="h-3 w-3 text-[#C8FF47]" />}
                      className="shrink-0"
                    >
                      Iniciar
                    </Button>
                  </div>

                  {isExpanded && (
                    <div className="mt-2.5 pt-2.5 border-t border-white/[0.05] flex flex-col gap-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {routine.exercises.map((ex, i) => (
                          <span
                            key={i}
                            className="font-sans text-xs px-2.5 py-1 rounded-lg bg-[#151E2C] text-[#94A3B8]"
                          >
                            {ex.exerciseNameSnapshot}{' '}
                            <span className="font-mono text-[10px] text-[#64748B]">
                              ({ex.sets?.length || 1}x)
                            </span>
                          </span>
                        ))}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isDeletingThis || isStartingThis}
                          onClick={() => handleDeleteRoutine(routine.id, routine.name)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-sans text-[#64748B] hover:text-[#FF6B4A] hover:bg-[#FF6B4A]/10 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                          title="Excluir ficha"
                          aria-label={`Excluir ficha ${routine.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isDeletingThis ? 'Excluindo…' : 'Excluir ficha'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {/* 4. Insight IA recolhido em 1 linha (#9B7BFF) */}
      {recentSessions[0]?.id && <StrengthInsightCard sessionId={recentSessions[0].id} compact />}

      {/* 5. Últimos treinos de força */}
      {recentSessions.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
              Últimos Treinos de Força
            </h3>
            <Link
              to="/strength/history"
              className="inline-flex items-center gap-1 font-sans text-xs text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              <span>Ver tudo</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <Card className="bg-[#0E1520] border-white/[0.06] rounded-2xl divide-y divide-white/[0.05] overflow-hidden p-0">
            {recentSessions.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/strength/sessions/${item.id}`)}
                className="w-full px-4 py-3 hover:bg-[#151E2C] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-sans text-xs font-semibold text-[#F1F5F9] truncate capitalize">
                    {new Date(item.startedAt).toLocaleDateString('pt-BR', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}{' '}
                    • {formatTime(item.startedAt)}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B] mt-0.5">
                    {item.exercises.length} exerc. • {item.completedSets} séries
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right leading-tight">
                    <span className="font-mono text-xs font-semibold text-[#F1F5F9] block">
                      {item.totalVolumeKg != null ? formatWeight(item.totalVolumeKg, 0) : '—'}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {formatDuration(item.durationSeconds)}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </div>
              </button>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
};
