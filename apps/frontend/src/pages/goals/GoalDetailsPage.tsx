import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { GoalCelebrateModal } from '../../components/goals/GoalCelebrateModal';
import { EditGoalModal } from '../../components/goals/EditGoalModal';
import { DeleteGoalModal } from '../../components/goals/DeleteGoalModal';
import type { GoalDTO } from '@pacelog/shared';
import {
  Target,
  Activity,
  Flame,
  Sun,
  Zap,
  Dumbbell,
  ArrowLeft,
  CheckCircle2,
  PauseCircle,
  Play,
  Trash2,
  Calendar,
  Waves,
  Bike,
  Shield,
  TrendingUp,
  Edit3,
  ListOrdered,
  ChevronRight,
  Music,
} from 'lucide-react';

const sportMeta: Record<string, { name: string; color: string; icon: any }> = {
  running: { name: 'Corrida', color: '#5CA9E6', icon: Activity },
  football: { name: 'Futebol', color: '#C8FF47', icon: Flame },
  futevolei: { name: 'Futevôlei', color: '#FFB800', icon: Sun },
  boxing: { name: 'Boxe', color: '#FF6B35', icon: Zap },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#E11D48', icon: Shield },
  strength: { name: 'Musculação', color: '#9B7BFF', icon: Dumbbell },
  swimming: { name: 'Natação', color: '#38BDF8', icon: Waves },
  cycling: { name: 'Ciclismo', color: '#10B981', icon: Bike },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: Music },
};

export const GoalDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { userSports, formatTime } = useSettings();

  const [goal, setGoal] = useState<GoalDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Modais
  const [showCelebrateModal, setShowCelebrateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const loadGoal = useCallback(async () => {
    try {
      const data = await apiClient<GoalDTO>(`/api/goals/${id}`);
      setGoal(data);

      // Dispara celebração se recém concluída e ainda não exibida
      if (
        (data.status === 'completed' || data.status === 'achieved' || (data.progressPercent || 0) >= 100) &&
        !data.celebrationShown
      ) {
        setShowCelebrateModal(true);
        // Marca celebrationShown no backend para não repetir
        apiClient(`/api/goals/${data.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ celebrationShown: true }),
        }).catch(() => {});
      }
    } catch {
      addToast('Meta não encontrada.', 'error');
      navigate('/goals');
    } finally {
      setIsLoading(false);
    }
  }, [id, navigate, addToast]);

  useEffect(() => {
    if (id) loadGoal();
  }, [id, loadGoal]);

  const handleStatusAction = async (action: 'pause' | 'resume' | 'complete') => {
    if (!goal || !id) return;
    setIsUpdatingStatus(true);
    try {
      const updated = await apiClient<GoalDTO>(`/api/goals/${id}/${action}`, {
        method: 'POST',
      });
      setGoal(updated);

      if (action === 'complete') {
        setShowCelebrateModal(true);
        addToast('Meta conquistada com sucesso!', 'success');
      } else if (action === 'pause') {
        addToast('Meta pausada.', 'info');
      } else {
        addToast('Meta retomada com sucesso.', 'success');
      }
    } catch {
      addToast('Erro ao atualizar status da meta.', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 gap-3">
        <div className="w-8 h-8 border-2 border-[#C8FF47] border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-xs text-[#94A3B8] uppercase tracking-wider">
          Carregando telemetria da meta...
        </span>
      </div>
    );
  }

  if (!goal) return null;

  const meta = goal.sportKey ? sportMeta[goal.sportKey] : null;
  const Icon = meta ? meta.icon : Target;
  const color = meta ? meta.color : '#C8FF47';

  const progressPercent = Math.min(100, Math.max(0, Math.round(goal.progressPercent || 0)));
  const isCompleted = goal.status === 'completed' || goal.status === 'achieved' || progressPercent >= 100;
  const isPaused = goal.status === 'paused';
  const isExpired = goal.status === 'expired';

  // Formatação de valores (especialmente pace)
  const formatValue = (val: number) => {
    if (goal.metricType === 'average_pace_seconds_per_km') {
      const min = Math.floor(val / 60);
      const sec = Math.round(val % 60);
      return `${min}:${sec.toString().padStart(2, '0')}`;
    }
    return val;
  };

  // Cálculo de restante
  const remainingValue = Math.max(0, Math.round((goal.targetValue - goal.currentValue) * 10) / 10);

  // SVG 360° Circular Gauge
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference;

  return (
    <div className="flex flex-col gap-6 font-sans max-w-3xl mx-auto w-full pb-20">
      {/* Header com Navegação e Status */}
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
        <Link
          to="/goals"
          className="flex items-center gap-2 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Metas</span>
        </Link>

        {isCompleted ? (
          <Badge variant="sage" size="sm" className="flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> CONCLUÍDA
          </Badge>
        ) : isPaused ? (
          <Badge variant="neutral" size="sm" className="flex items-center gap-1">
            <PauseCircle className="w-3.5 h-3.5" /> PAUSADA
          </Badge>
        ) : isExpired ? (
          <Badge variant="crimson" size="sm">
            EXPIRADA
          </Badge>
        ) : (
          <Badge variant="cyan" size="sm">
            EM ANDAMENTO
          </Badge>
        )}
      </div>

      {/* 360° Precision Circular Gauge */}
      <div className="flex flex-col items-center justify-center my-4 relative">
        <div
          className="absolute w-56 h-56 rounded-full blur-3xl opacity-15 pointer-events-none"
          style={{ backgroundColor: color }}
        />

        <div className="relative w-56 h-56 flex items-center justify-center">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 200 200">
            {/* Background Track */}
            <circle cx="100" cy="100" r={radius} stroke="#0E1520" strokeWidth="10" fill="none" />
            {/* Progress Track */}
            <circle
              cx="100"
              cy="100"
              r={radius}
              stroke={color}
              strokeWidth="10"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)' }}
            />
          </svg>

          <div className="absolute flex flex-col items-center justify-center text-center">
            <Icon className="w-7 h-7 mb-1 opacity-60" style={{ color }} />
            <span className="font-sans text-4xl font-bold text-[#F1F5F9] tracking-tight">
              {progressPercent}
              <span className="text-2xl text-[#94A3B8]">%</span>
            </span>
            <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest mt-1">
              Progresso
            </span>
          </div>
        </div>

        {/* Título & Descrição */}
        <div className="flex flex-col items-center text-center mt-4 max-w-md">
          <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] ">
            {goal.title}
          </h1>
          <p className="font-mono text-xs text-[#94A3B8] mt-1">
            {goal.notes || 'Meta tática vinculada ao seu plano de evolução.'}
          </p>
        </div>
      </div>

      {/* Grid de Métricas Principais */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-4 bg-[#151E2C] border-white/[0.06] flex flex-col items-center text-center gap-1">
          <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider">
            Atual
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">
              {formatValue(goal.currentValue)}
            </span>
            <span className="font-mono text-xs text-[#5CA9E6]">{goal.unit}</span>
          </div>
        </Card>

        <Card className="p-4 bg-[#151E2C] border-white/[0.06] flex flex-col items-center text-center gap-1">
          <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider">
            Alvo
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">
              {formatValue(goal.targetValue)}
            </span>
            <span className="font-mono text-xs text-[#C8FF47]">{goal.unit}</span>
          </div>
        </Card>

        <Card className="p-4 bg-[#151E2C] border-white/[0.06] flex flex-col items-center text-center gap-1">
          <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider">
            Falta
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-sans text-2xl font-bold text-[#F1F5F9]">
              {isCompleted ? '0' : remainingValue}
            </span>
            <span className="font-mono text-xs text-[#94A3B8]">{goal.unit}</span>
          </div>
        </Card>

        <Card className="p-4 bg-[#151E2C] border-white/[0.06] flex flex-col items-center text-center gap-1">
          <span className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-wider">
            Janela
          </span>
          <span className="font-sans text-base font-bold text-[#F1F5F9] mt-1">
            {goal.period === 'weekly' ? 'Semanal' : goal.period === 'monthly' ? 'Mensal' : 'Custom'}
          </span>
        </Card>
      </div>

      {/* Card de Ritmo Necessário no Prazo */}
      {goal.deadline && (
        <Card className="p-4 bg-[#0E1520] border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#151E2C] rounded-[4px] border border-white/[0.06] text-[#38BDF8]">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[10px] text-[#94A3B8] uppercase">
                Prazo Limite
              </span>
              <span className="font-sans text-sm font-bold text-[#F1F5F9]">
                {new Date(goal.deadline).toLocaleDateString('pt-BR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          {goal.requiredPacePerWeek && !isCompleted && (
            <div className="flex items-center gap-2 bg-[#151E2C] px-3.5 py-2 rounded-[4px] border border-[#38BDF8]/30">
              <TrendingUp className="w-4 h-4 text-[#38BDF8]" />
              <div className="flex flex-col">
                <span className="font-mono text-[9px] text-[#94A3B8] uppercase">
                  Ritmo Necessário
                </span>
                <span className="font-mono text-xs font-bold text-[#38BDF8]">
                  {goal.requiredPacePerWeek}
                </span>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Histórico de Sessões Contribuintes */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-[#C8FF47]" />
            <h3 className="font-sans text-sm font-bold text-[#F1F5F9] tracking-wider">
              Sessões Contribuintes ({goal.contributingSessionsCount || 0})
            </h3>
          </div>
        </div>

        {(!goal.contributingSessions || goal.contributingSessions.length === 0) ? (
          <Card className="p-6 bg-[#151E2C]/50 border-dashed border-white/[0.06] text-center">
            <p className="font-mono text-xs text-[#94A3B8]">
              Nenhum treino registrado nesta janela pontuou para esta meta ainda.
            </p>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            {goal.contributingSessions.map((session, idx) => {
              const sessionMeta = sportMeta[session.sportKey];
              const customSport = userSports.find((s) => s.sportKey === session.sportKey);
              const sessionSportName = customSport?.displayName || (sessionMeta ? sessionMeta.name : session.sportKey);
              const SessionIcon = sessionMeta ? sessionMeta.icon : Target;
              const sessionColor = sessionMeta ? sessionMeta.color : '#C8FF47';

              return (
                <div
                  key={session.id || idx}
                  className="p-3 bg-[#151E2C] border border-white/[0.06] rounded-[4px] flex items-center justify-between hover:border-[#454839] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-[4px] bg-[#0E1520] flex items-center justify-center border"
                      style={{ borderColor: `${sessionColor}40` }}
                    >
                      <SessionIcon className="w-4 h-4" style={{ color: sessionColor }} />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-sans text-xs font-bold text-[#F1F5F9]">
                        {sessionSportName}
                      </span>
                      <span className="font-mono text-[10px] text-[#94A3B8]">
                        {new Date(session.startedAt).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        })} • {formatTime(session.startedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#C8FF47]">
                      +{session.value} {session.unit}
                    </span>
                    {session.id && (
                      <Link
                        to={session.sportKey === 'strength' ? `/strength/sessions/${session.id}` : `/sessions/${session.id}`}
                        className="text-[#94A3B8] hover:text-[#F1F5F9] p-1"
                        aria-label="Ver sessão"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Barra de Ações de Ciclo de Vida */}
      <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-white/[0.06]">
        {!isCompleted ? (
          <Button
            variant="tactile"
            size="lg"
            className="w-full sm:flex-1 font-mono text-xs uppercase tracking-wider py-3"
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
            onClick={() => handleStatusAction('complete')}
            isLoading={isUpdatingStatus}
          >
            Concluir Meta
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:flex-1 font-mono text-xs uppercase tracking-wider py-3"
            leftIcon={<Play className="w-4 h-4" />}
            onClick={() => handleStatusAction('resume')}
            isLoading={isUpdatingStatus}
          >
            Reativar Meta
          </Button>
        )}

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {goal.status === 'active' && !isCompleted && (
            <Button
              variant="secondary"
              size="md"
              className="flex-1 sm:flex-none font-mono text-xs uppercase"
              leftIcon={<PauseCircle className="w-4 h-4" />}
              onClick={() => handleStatusAction('pause')}
              isLoading={isUpdatingStatus}
            >
              Pausar
            </Button>
          )}

          {goal.status === 'paused' && (
            <Button
              variant="secondary"
              size="md"
              className="flex-1 sm:flex-none font-mono text-xs uppercase"
              leftIcon={<Play className="w-4 h-4" />}
              onClick={() => handleStatusAction('resume')}
              isLoading={isUpdatingStatus}
            >
              Retomar
            </Button>
          )}

          <Button
            variant="secondary"
            size="md"
            className="flex-1 sm:flex-none font-mono text-xs uppercase"
            leftIcon={<Edit3 className="w-4 h-4" />}
            onClick={() => setShowEditModal(true)}
          >
            Editar
          </Button>

          <Button
            variant="secondary"
            size="md"
            className="text-red-400 border-red-500/20 hover:bg-red-500/10 font-mono text-xs uppercase"
            leftIcon={<Trash2 className="w-4 h-4" />}
            onClick={() => setShowDeleteModal(true)}
          >
            Excluir
          </Button>
        </div>
      </div>

      {/* Modais */}
      {showCelebrateModal && (
        <GoalCelebrateModal goal={goal} onClose={() => setShowCelebrateModal(false)} />
      )}

      {showEditModal && (
        <EditGoalModal
          goal={goal}
          onClose={() => setShowEditModal(false)}
          onSuccess={(updated) => setGoal(updated)}
        />
      )}

      {showDeleteModal && (
        <DeleteGoalModal
          goal={goal}
          onClose={() => setShowDeleteModal(false)}
          onSuccess={() => navigate('/goals')}
        />
      )}
    </div>
  );
};
