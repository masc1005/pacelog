// ────────────────────────────────────────────────────────────────────────────
// OfflineBanner
// Banner discreto, não bloqueante, exibido quando o usuário está sem rede.
// ────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-0 inset-x-0 z-50 flex items-center justify-center gap-2 bg-[#0E1520] border-t border-[#C8FF47]/20 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] text-xs font-mono text-[#C8FF47] animate-in slide-in-from-bottom-2 duration-300"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Você está offline. Suas atividades continuam sendo salvas normalmente.</span>
    </div>
  );
};
