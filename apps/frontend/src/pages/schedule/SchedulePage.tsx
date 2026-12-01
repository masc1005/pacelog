import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar } from 'lucide-react';
import { WeeklyScheduleCard } from '../../components/schedule/WeeklyScheduleCard';
import { apiClient } from '../../lib/api';
import { scheduleApi } from '../../services/schedule.api';

interface SchedulePageProps {
  embedded?: boolean;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [deload, setDeload] = useState<{ needed: boolean; reasons: string[] }>({
    needed: false,
    reasons: [],
  });
  const [activatingDeload, setActivatingDeload] = useState(false);

  useEffect(() => {
    apiClient<any[]>('/api/sessions?limit=30')
      .then((data) => {
        if (Array.isArray(data)) setRecentSessions(data);
      })
      .catch(() => setRecentSessions([]));
    apiClient<typeof deload>('/api/progress/deload')
      .then(setDeload)
      .catch(() => setDeload({ needed: false, reasons: [] }));
  }, []);

  const activateDeload = async () => {
    setActivatingDeload(true);
    try {
      await scheduleApi.activateDeload();
      setDeload({ needed: false, reasons: [] });
    } finally {
      setActivatingDeload(false);
    }
  };

  return (
    <div
      className={`flex flex-col gap-4 ${
        embedded ? 'w-full' : 'max-w-3xl mx-auto w-full'
      } font-sans text-[#F1F5F9]`}
    >
      {!embedded && (
        <header className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <button
            type="button"
            onClick={() => navigate('/sessions')}
            className="flex items-center gap-2 font-sans text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Sessões
          </button>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#C8FF47]" />
            <span className="font-sans text-sm font-semibold text-[#F1F5F9]">
              Agenda da Semana
            </span>
          </div>
        </header>
      )}

      {deload.needed && (
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#F59E0B]/10 p-4">
          <div>
            <p className="font-sans text-xs font-bold text-[#F59E0B]">
              Semana de Deload Recomendada
            </p>
            <p className="mt-0.5 font-sans text-xs text-[#94A3B8]">
              {deload.reasons.join(' • ')}
            </p>
          </div>
          <button
            type="button"
            onClick={activateDeload}
            disabled={activatingDeload}
            className="shrink-0 rounded-xl bg-[#F59E0B] px-3.5 py-2 font-sans text-xs font-semibold text-[#070B11] disabled:opacity-50 cursor-pointer"
          >
            {activatingDeload ? 'Aplicando…' : 'Ativar'}
          </button>
        </div>
      )}

      <WeeklyScheduleCard recentSessions={recentSessions} compact={false} />
    </div>
  );
};
