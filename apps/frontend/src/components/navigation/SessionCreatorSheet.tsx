import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronRight,
  Navigation,
  Plus,
} from 'lucide-react';
import { clsx } from 'clsx';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { DailyReadinessModal } from '../readiness/DailyReadinessCard';
import { InjuryTrackerModal } from '../../features/injuries/components/InjuryTrackerModal';
import { useActiveStrengthSession } from '../../features/strength/hooks/useActiveStrengthSession';
import {
  VelocityHeartIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
} from '../brand/BrandIcons';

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
        : 'Treino livre, minhas fichas ou montagem com IA',
      icon: VelocityStrengthIcon,
      highlight: true,
      iconColor: '#C8FF47',
      iconBg: 'rgba(200, 255, 71, 0.14)',
      onSelect: () => {
        onClose();
        navigate(activeStrengthSession ? '/strength/active' : '/sessions?tab=strength');
      },
    },
    {
      key: 'gps-track',
      title: 'Gravar com GPS (Corrida / Ciclismo)',
      description: 'Mapa ao vivo, parciais por km e Modo OLED',
      icon: Navigation,
      highlight: false,
      iconColor: '#00DFFC',
      iconBg: 'rgba(0, 223, 252, 0.14)',
      onSelect: () => {
        onClose();
        navigate('/gps/track');
      },
    },
    {
      key: 'sport-session',
      title: 'Registrar Sessão Esportiva',
      description: 'Corrida, FitDance, Boxe, Jiu-Jitsu, Futebol, Futevôlei, Ciclismo ou Natação',
      icon: VelocityRunningIcon,
      highlight: false,
      iconColor: '#F1F5F9',
      iconBg: 'rgba(255, 255, 255, 0.06)',
      onSelect: () => {
        onClose();
        navigate('/sessions/new');
      },
    },
    {
      key: 'readiness',
      title: 'Registrar Prontidão Diária',
      description: 'Check-in rápido de sono, recuperação muscular, energia e peso',
      icon: VelocityHeartIcon,
      highlight: false,
      iconColor: '#34D399',
      iconBg: 'rgba(52, 211, 153, 0.14)',
      onSelect: () => {
        onClose();
        setReadinessOpen(true);
      },
    },
    {
      key: 'injury',
      title: 'Reportar Dor ou Lesão',
      description: 'Mapear desconforto articular ou sobrecarga para ajuste de carga',
      icon: AlertTriangle,
      highlight: false,
      iconColor: '#FF6B4A',
      iconBg: 'rgba(255, 107, 74, 0.14)',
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
          <div className="w-9 h-9 rounded-xl bg-[#C8FF47]/15 flex items-center justify-center text-[#C8FF47]">
            <Plus className="h-4 w-4" strokeWidth={2.5} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                type="button"
                onClick={action.onSelect}
                className={clsx(
                  'flex items-center justify-between gap-3.5 p-4 rounded-2xl transition-all text-left group cursor-pointer',
                  action.highlight
                    ? 'bg-[#C8FF47]/[0.08] hover:bg-[#C8FF47]/[0.12] border border-[#C8FF47]/25'
                    : 'bg-[#151E2C] hover:bg-[#1C2738] border border-transparent'
                )}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: action.iconBg }}
                  >
                    <Icon className="h-5 w-5" style={{ color: action.iconColor }} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={clsx(
                        'font-sans text-sm font-semibold tracking-tight truncate',
                        action.highlight ? 'text-[#C8FF47]' : 'text-[#F1F5F9]'
                      )}
                    >
                      {action.title}
                    </span>
                    <span className="font-sans text-xs text-[#94A3B8] mt-0.5 line-clamp-1">
                      {action.description}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className={clsx(
                    'h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5',
                    action.highlight ? 'text-[#C8FF47]' : 'text-[#64748B] group-hover:text-[#F1F5F9]'
                  )}
                />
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
