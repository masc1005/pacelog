import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dumbbell,
  Activity,
  HeartPulse,
  AlertTriangle,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { DailyReadinessModal } from '../readiness/DailyReadinessCard';
import { InjuryTrackerModal } from '../../features/injuries/components/InjuryTrackerModal';
import { useActiveStrengthSession } from '../../features/strength/hooks/useActiveStrengthSession';

interface SessionCreatorSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SessionCreatorSheet: React.FC<SessionCreatorSheetProps> = ({
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();
  const { session: activeStrengthSession } = useActiveStrengthSession();
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [injuryOpen, setInjuryOpen] = useState(false);

  const actions = [
    {
      key: 'strength',
      title: activeStrengthSession ? 'Retomar Musculação' : 'Iniciar Musculação',
      description: activeStrengthSession
        ? 'Continuar sessão de força em andamento'
        : 'Treino livre, minhas fichas ou IA Personal',
      icon: Dumbbell,
      color: '#A855F7',
      onSelect: () => {
        onClose();
        navigate(activeStrengthSession ? '/strength/active' : '/strength');
      },
    },
    {
      key: 'sport-session',
      title: 'Registrar Sessão Esportiva',
      description: 'Corrida, Boxe, Jiu-Jitsu, Futebol, Futevôlei, Bike ou Natação',
      icon: Activity,
      color: '#D4F684',
      onSelect: () => {
        onClose();
        navigate('/sessions/new');
      },
    },
    {
      key: 'readiness',
      title: 'Registrar Prontidão',
      description: 'Check-in rápido de sono, recuperação muscular, energia e peso',
      icon: HeartPulse,
      color: '#5CA9E6',
      onSelect: () => {
        onClose();
        setReadinessOpen(true);
      },
    },
    {
      key: 'injury',
      title: 'Reportar Dor / Lesão',
      description: 'Mapear desconforto articular ou sobrecarga para ajuste de carga',
      icon: AlertTriangle,
      color: '#FF6B35',
      onSelect: () => {
        onClose();
        setInjuryOpen(true);
      },
    },
  ];

  return (
    <>
      <AppBottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title="Central de Registro"
        subtitle="Selecione uma ação rápida"
        icon={
          <div className="w-8 h-8 rounded bg-[#D4F684]/15 border border-[#D4F684]/40 flex items-center justify-center text-[#D4F684]">
            <Plus className="h-4 w-4" />
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                type="button"
                onClick={action.onSelect}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#161C24] border border-[#1F2937] hover:border-[#454839] active:bg-[#1C2B3C] transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${action.color}18`,
                      border: `1px solid ${action.color}40`,
                    }}
                  >
                    <Icon className="h-5 w-5" style={{ color: action.color }} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-display text-sm font-bold text-[#D4E4FA] uppercase tracking-wide group-hover:text-white truncate">
                      {action.title}
                    </span>
                    <span className="font-mono text-[10px] text-[#8F9380] mt-0.5 line-clamp-1">
                      {action.description}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#8F9380] group-hover:text-[#D4E4FA] shrink-0" />
              </button>
            );
          })}
        </div>
      </AppBottomSheet>

      <DailyReadinessModal
        isOpen={readinessOpen}
        onClose={() => setReadinessOpen(false)}
      />

      <InjuryTrackerModal
        open={injuryOpen}
        onClose={() => setInjuryOpen(false)}
      />
    </>
  );
};
