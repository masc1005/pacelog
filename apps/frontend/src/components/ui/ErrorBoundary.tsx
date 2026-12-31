import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import {
  clearChunkReloadGuard,
  isStaleChunkError,
  tryRecoverFromStaleChunk,
} from '../../lib/chunkRecovery';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  isRecoveringReload: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    isRecoveringReload: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, isRecoveringReload: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[PACELOG ErrorBoundary] Erro inesperado capturado:', error, errorInfo);

    // Se for erro de chunk antigo pós-deploy, recarrega automaticamente uma vez sem mostrar erro assustador
    if (tryRecoverFromStaleChunk(error)) {
      this.setState({ isRecoveringReload: true });
    }
  }

  private handleReload = () => {
    clearChunkReloadGuard();
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const isUpdateMismatch = isStaleChunkError(this.state.error);

      if (this.state.isRecoveringReload) {
        return (
          <div className="flex-1 min-h-dvh bg-[#070B11] flex flex-col items-center justify-center p-6 text-white font-sans text-center gap-3">
            <div className="w-8 h-8 border-2 border-[#C8FF47] border-t-transparent rounded-full animate-spin" />
            <span className="font-mono text-xs text-[#94A3B8] uppercase tracking-wider">
              Atualizando PaceLog…
            </span>
          </div>
        );
      }

      return (
        <div className="flex-1 min-h-dvh bg-[#070B11] flex flex-col items-center justify-center p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] text-white font-sans text-center">
          <div className="bg-[#151E2C] border border-white/[0.08] rounded-2xl p-6 max-w-md w-full flex flex-col items-center gap-4 shadow-surface-lg">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center border ${
                isUpdateMismatch
                  ? 'bg-[#C8FF47]/15 border-[#C8FF47]/35 text-[#C8FF47]'
                  : 'bg-[#FF6B4A]/15 border-[#FF6B4A]/30 text-[#FF6B4A]'
              }`}
            >
              {isUpdateMismatch ? (
                <RefreshCw className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-6 h-6" />
              )}
            </div>

            <div className="flex flex-col gap-1">
              <h2 className="font-sans text-lg font-bold text-[#F1F5F9]">
                {isUpdateMismatch ? 'Nova Versão Disponível' : 'Instabilidade Detectada'}
              </h2>
              <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">
                {isUpdateMismatch
                  ? 'O PaceLog acabou de ser atualizado. Toque abaixo para carregar a versão mais recente com segurança.'
                  : 'Ocorreu uma falha inesperada na interface. Clique abaixo para reiniciar a navegação com segurança.'}
              </p>
            </div>

            {!isUpdateMismatch && this.state.error?.message && (
              <div className="w-full bg-[#0E1520] p-3 rounded-xl border border-white/[0.06] text-left">
                <p className="font-mono text-[11px] text-[#FF6B4A] break-words">
                  {this.state.error.message}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 px-4 bg-[#C8FF47] text-[#070B11] hover:bg-[#d4ff6b] font-sans text-xs uppercase font-bold tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(200,255,71,0.2)] active:scale-[0.98] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {isUpdateMismatch ? 'Atualizar Aplicativo' : 'Recarregar Aplicativo'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
