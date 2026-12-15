import React, { useEffect, useState } from 'react';
import { strengthApi } from '../../../services/strength.api';
import type { AIInsightDTO } from '@pacelog/shared';
import { TelemetryInsightCard } from '../../../components/ui/TelemetryInsightCard';

interface StrengthInsightCardProps {
  sessionId: string;
  compact?: boolean;
  isDataStale?: boolean;
  onRegenerated?: () => void;
}

type State =
  | { phase: 'loading' }
  | { phase: 'generating' }
  | { phase: 'done'; insight: AIInsightDTO }
  | { phase: 'error'; message: string };

export const StrengthInsightCard: React.FC<StrengthInsightCardProps> = ({
  sessionId,
  isDataStale = false,
  onRegenerated,
}) => {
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
      onRegenerated?.();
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
      staleWarning={
        isDataStale
          ? 'Dados alterados após esta análise — toque em ↻ para atualizar o laudo.'
          : null
      }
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
