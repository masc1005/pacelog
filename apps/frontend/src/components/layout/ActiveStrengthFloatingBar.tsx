import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useActiveStrengthSession } from '../../features/strength/hooks/useActiveStrengthSession';
import { useSessionTimer, formatDuration } from '../../features/strength/hooks/useSessionTimer';
import { strengthApi } from '../../services/strength.api';
import { Dumbbell, ArrowRight, X } from 'lucide-react';

export const ActiveStrengthFloatingBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { session, setSession } = useActiveStrengthSession();
  const elapsedSeconds = useSessionTimer(session);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);

  // Não exibe se não houver sessão ativa, se já estiver na tela de treino/revisão
  // ou na aba Musculação de Sessões (que já exibe o banner dedicado "Sessão em andamento")
  const isStrengthSessionsTab =
    location.pathname === '/sessions' &&
    new URLSearchParams(location.search).get('tab') === 'strength';

  if (!session || location.pathname.startsWith('/strength') || isStrengthSessionsTab) {
    return null;
  }

  const isPaused = session.status === 'paused';

  async function handleConfirmDiscard() {
    if (!session) return;
    setIsDiscarding(true);
    try {
      await strengthApi.cancelSession(session.id);
      setSession(null);
    } catch (err) {
      console.error('Erro ao descartar sessão em segundo plano:', err);
      setSession(null);
    } finally {
      setIsDiscarding(false);
      setShowDiscardModal(false);
    }
  }

  return (
    <>
      <div
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 right-4 md:left-auto md:right-8 md:w-96 z-[45] bg-[#0E1520]/95 backdrop-blur-md border border-[#C8FF47]/35 shadow-[0_10px_30px_rgba(0,0,0,0.55)] rounded-2xl p-3 flex items-center justify-between gap-2 transition-all animate-in slide-in-from-bottom-5"
        role="complementary"
        aria-label="Sessão de musculação em andamento"
      >
        <div
          className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0"
          onClick={() => navigate('/strength/active')}
        >
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-[#C8FF47]/15 border border-[#C8FF47]/35 text-[#C8FF47] shrink-0">
            <Dumbbell className="w-4 h-4" />
            <span
              className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${
                isPaused ? 'bg-[#F59E0B]' : 'bg-[#C8FF47]'
              } ring-2 ring-[#0E1520] animate-ping`}
            />
          </div>

          <div className="flex flex-col min-w-0">
            <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#C8FF47] truncate">
              {isPaused ? 'Treino Pausado' : 'Treino em Andamento'}
            </span>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono tabular-nums text-sm font-bold text-[#F1F5F9] shrink-0">
                {formatDuration(elapsedSeconds)}
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8] truncate">
                · {session.exercises.length} exerc.
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            className="flex items-center justify-center w-8 h-8 rounded-full text-[#94A3B8] hover:text-[#FF6B4A] hover:bg-[#FF6B4A]/10 transition-colors cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              setShowDiscardModal(true);
            }}
            title="Descartar treino"
            aria-label="Descartar treino"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            className="flex items-center gap-1 px-3 py-1.5 bg-[#C8FF47] hover:bg-[#d4ff6b] text-[#070B11] font-sans text-xs font-bold rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
            onClick={() => navigate('/strength/active')}
          >
            <span>Retomar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Modal de confirmação para descarte em segundo plano */}
      {showDiscardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#151E2C] border border-white/[0.06] p-6 rounded-lg max-w-sm w-full flex flex-col gap-4 shadow-2xl">
            <div className="flex flex-col gap-1.5">
              <h3 className="font-sans text-lg font-bold text-[#F1F5F9] ">
                Descartar Treino?
              </h3>
              <p className="font-mono text-xs text-[#94A3B8] leading-relaxed">
                Tem certeza que deseja desistir desta sessão? O progresso não será salvo no histórico.
              </p>
            </div>

            <div className="flex gap-3 mt-2">
              <button
                type="button"
                className="flex-1 py-2.5 px-3 border border-white/[0.06] text-[#CBD5E1] hover:bg-[#0E1520] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors"
                onClick={() => setShowDiscardModal(false)}
                disabled={isDiscarding}
              >
                Voltar
              </button>
              <button
                type="button"
                className="flex-1 py-2.5 px-3 bg-[#FF6B35] text-[#0A0D14] hover:bg-[#e05a2b] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors shadow-[0_0_10px_rgba(255,107,53,0.2)] disabled:opacity-50"
                onClick={handleConfirmDiscard}
                disabled={isDiscarding}
              >
                {isDiscarding ? 'Descartando…' : 'Descartar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
