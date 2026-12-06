import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { useToast } from '../../contexts/ToastContext';
import { useServiceWorker } from '../../pwa/hooks/useServiceWorker';
import { Smartphone, RefreshCw, CheckCircle2, Wifi, Download } from 'lucide-react';

export const PwaUpdateSection: React.FC = () => {
  const { addToast } = useToast();
  const { isInstalled, updateAvailable, applyUpdate } = useServiceWorker();
  const [isChecking, setIsChecking] = useState(false);

  const handleCheckUpdate = async () => {
    setIsChecking(true);
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          await registration.update();
        }
      }
      setTimeout(() => {
        if (!updateAvailable) {
          addToast('O PACELOG está atualizado na versão mais recente!', 'success');
        }
        setIsChecking(false);
      }, 700);
    } catch {
      addToast('Não foi possível verificar atualizações no momento', 'error');
      setIsChecking(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-sans text-lg font-bold text-[#F1F5F9] ">
          Aplicativo e Atualizações
        </h2>
        <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
          Informações de versão e suporte para funcionamento offline PWA.
        </p>
      </div>

      {/* Atualização disponível */}
      {updateAvailable && (
        <Card className="p-4 bg-[#1A2A1A] border border-[#C8FF47]/30 flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-xs text-[#C8FF47] uppercase font-bold">
              Nova versão disponível
            </span>
            <span className="font-mono text-xs text-[#94A3B8]">
              Aplique a atualização para usar os recursos mais recentes.
            </span>
          </div>
          <button
            type="button"
            onClick={applyUpdate}
            className="flex items-center gap-1.5 py-2 px-3 bg-[#C8FF47] text-[#0E1520] font-mono text-xs uppercase font-bold tracking-wider rounded-[4px] hover:bg-[#C4E574] transition-colors text-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Atualizar agora
          </button>
        </Card>
      )}

      <Card className="p-5 bg-[#151E2C] border-white/[0.06] flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#C8FF47]/15 border border-[#C8FF47]/30 flex items-center justify-center text-[#C8FF47]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-sm font-bold text-[#F1F5F9] ">
                PACELOG Sports Telemetry
              </span>
              <span className="font-mono text-xs text-[#94A3B8]">Versão 2.5.0 (Build 2026.08)</span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#0E1520] px-3 py-1.5 rounded-full border border-white/[0.06]">
            <CheckCircle2 className={`w-4 h-4 ${isInstalled ? 'text-[#10B981]' : 'text-[#94A3B8]'}`} />
            <span className="font-mono text-[10px] text-[#F1F5F9] uppercase">
              {isInstalled ? 'Instalado / PWA' : 'Modo web'}
            </span>
          </div>
        </div>

        <div className="p-3 bg-[#0E1520] border border-white/[0.06] rounded-lg flex items-center justify-between text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-[#38BDF8]" />
            <span>Suporte a registro de sessões offline e sincronização automática</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
          <span className="font-mono text-[11px] text-[#94A3B8]">
            Última checagem: Hoje às {new Date().toLocaleTimeString().slice(0, 5)}
          </span>
          <button
            type="button"
            disabled={isChecking}
            onClick={handleCheckUpdate}
            className="flex items-center gap-1.5 py-2 px-3 bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.06] text-[#F1F5F9] font-mono text-xs uppercase font-bold tracking-wider rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin text-[#C8FF47]' : ''}`} />
            {isChecking ? 'Verificando…' : 'Verificar Atualizações'}
          </button>
        </div>
      </Card>
    </div>
  );
};
