import React, { useEffect, useState } from 'react';
import { useRankingSummary } from '../hooks/useRankingSummary';
import {
  LevelUpModal,
  type LevelUpEventDTO,
} from './LevelUpModal';

const LEVEL_UP_CUSTOM_EVENT = 'pacelog:level-up';

/**
 * Host global montado no MainLayout para:
 * 1) Hidratar silenciosamente o nível atual do usuário ao abrir o app (em qualquer rota),
 *    garantindo que a linha de base de nível exista antes de finalizar qualquer treino.
 * 2) Exibir imediatamente a animação de Level Up assim que o usuário subir de nível.
 */
export const LevelUpHost: React.FC = () => {
  // Garante que activeUserId e o baseline de nível sejam inicializados globalmente.
  useRankingSummary();

  const [queue, setQueue] = useState<LevelUpEventDTO[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LevelUpEventDTO>).detail;
      if (!detail) return;
      setQueue((prev) => {
        if (prev.some((item) => item.userId === detail.userId && item.newLevel === detail.newLevel)) {
          return prev;
        }
        return [...prev, detail];
      });
    };
    window.addEventListener(LEVEL_UP_CUSTOM_EVENT, handler);
    return () => window.removeEventListener(LEVEL_UP_CUSTOM_EVENT, handler);
  }, []);

  const activeEvent = queue[0] ?? null;

  return (
    <LevelUpModal
      event={activeEvent}
      onClose={() => setQueue((prev) => prev.slice(1))}
    />
  );
};
