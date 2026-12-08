import React, { useEffect, useState } from 'react';
import { strengthApi } from '../../../services/strength.api';
import type { AIInsightDTO } from '@pacelog/shared';
import { TelemetryInsightCard } from '../../../components/ui/TelemetryInsightCard';

interface StrengthInsightCardProps {
  sessionId: string;
  compact?: boolean;
}

type State =
  | { phase: 'loading' }
  | { phase: 'generating' }
  | { phase: 'done'; insight: AIInsightDTO }
  | { phase: 'error'; message: string };

export const StrengthInsightCard: React.FC<StrengthInsightCardProps> = ({ sessionId }) => {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const insight = await strengthApi.getInsight(sessionId);
        if (!cancelled) setState({ phase: 'done', insight });
      } catch (error: any) {
        if (error?.status === 404 || error?.message?.includes('404')) {
          if (!cancelled) setState({ phase: 'generating' });
          try {
            const insight = await strengthApi.generateInsight(sessionId);
            if (!cancelled) setState({ phase: 'done', insight });
          } catch {
            if (!cancelled) {
              setState({ phase: 'error', message: 'Não foi possível gerar o insight agora.' });
            }
          }
        } else if (!cancelled) {
          setState({ phase: 'error', message: 'Erro ao carregar o insight.' });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function handleRegenerate() {
    setState({ phase: 'generating' });
    try {
      setState({ phase: 'done', insight: await strengthApi.generateInsight(sessionId, true) });
    } catch {
      setState({ phase: 'error', message: 'Falha ao regenerar o insight.' });
    }
  }

  const insight = state.phase === 'done' ? state.insight : null;
  return (
    <TelemetryInsightCard
      contextLabel="Análise IA"
      content={insight?.content}
      modelUsed={insight?.modelUsed}
      defaultExpanded
      isLoading={state.phase === 'loading' || state.phase === 'generating'}
      isRegenerating={state.phase === 'generating'}
      onRegenerate={() => void handleRegenerate()}
      actionTitle="Próxima Sessão"
      emptyMessage={
        state.phase === 'error'
          ? state.message
          : 'A análise da sessão de musculação não está disponível.'
      }
    />
  );
};
