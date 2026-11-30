import React, { useEffect, useState } from 'react';
import { Sparkles, RotateCw, ChevronDown, ChevronUp } from 'lucide-react';
import { strengthApi } from '../../../services/strength.api';
import { extractHeadline } from '../../../components/ui/AICoachWidget';
import type { AIInsightDTO } from '@pacelog/shared';

interface StrengthInsightCardProps {
  sessionId: string;
  compact?: boolean;
}

type State =
  | { phase: 'loading' }
  | { phase: 'generating' }
  | { phase: 'done'; insight: AIInsightDTO }
  | { phase: 'error'; message: string };

/**
 * Exibe o insight de IA de uma sessão de força finalizada.
 * Regra global: sempre inicia recolhido em banner de 1 linha.
 */
export const StrengthInsightCard: React.FC<StrengthInsightCardProps> = ({
  sessionId,
}) => {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const insight = await strengthApi.getInsight(sessionId);
        console.info(
          `[Gemini AI] Strength Session Insight — model executed: ${insight.modelUsed ?? 'cached'}`
        );
        if (!cancelled) setState({ phase: 'done', insight });
      } catch (err: any) {
        if (err?.status === 404 || err?.message?.includes('404')) {
          if (!cancelled) setState({ phase: 'generating' });
          try {
            const insight = await strengthApi.generateInsight(sessionId);
            console.info(
              `[Gemini AI] Strength Session Insight generated — model executed: ${insight.modelUsed ?? 'unknown'}`
            );
            if (!cancelled) setState({ phase: 'done', insight });
          } catch {
            if (!cancelled) {
              setState({ phase: 'error', message: 'Não foi possível gerar o insight agora.' });
            }
          }
        } else {
          if (!cancelled) {
            setState({ phase: 'error', message: 'Erro ao carregar o insight.' });
          }
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function handleRegenerate(e?: React.MouseEvent) {
    e?.stopPropagation();
    setState({ phase: 'generating' });
    try {
      const insight = await strengthApi.generateInsight(sessionId, true);
      console.info(
        `[Gemini AI] Strength Session Insight regenerated — model executed: ${insight.modelUsed ?? 'unknown'}`
      );
      setState({ phase: 'done', insight });
    } catch {
      setState({ phase: 'error', message: 'Falha ao regenerar o insight.' });
    }
  }

  const previewLine =
    state.phase === 'done'
      ? extractHeadline(state.insight.content).split(/\r?\n/)[0] || state.insight.content
      : state.phase === 'generating'
        ? 'Analisando seu treino com IA…'
        : state.phase === 'loading'
          ? 'Carregando análise…'
          : state.message;

  return (
    <section
      aria-label="Insight de IA"
      className="bg-[#0D1C2D] border border-[#A855F7]/30 rounded-xl relative overflow-hidden"
    >
      <div
        role={state.phase === 'done' ? 'button' : undefined}
        tabIndex={state.phase === 'done' ? 0 : undefined}
        aria-expanded={state.phase === 'done' ? expanded : undefined}
        onClick={() => {
          if (state.phase === 'done') setExpanded((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (state.phase === 'done' && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setExpanded((prev) => !prev);
          }
        }}
        className={`flex items-center gap-2.5 px-3.5 py-2.5 ${
          state.phase === 'done' ? 'cursor-pointer hover:bg-[#161C24]/60 transition-colors' : ''
        }`}
      >
        <Sparkles className="h-4 w-4 shrink-0 text-[#A855F7]" />
        <span className="font-mono text-[10px] text-[#A855F7] uppercase tracking-widest font-bold shrink-0">
          Análise IA
        </span>

        <p
          className={`font-sans text-xs truncate flex-1 min-w-0 ${
            state.phase === 'loading' || state.phase === 'generating'
              ? 'text-[#8F9380] animate-pulse font-mono text-[11px]'
              : state.phase === 'error'
                ? 'text-[#8F9380]'
                : 'text-[#D4E4FA]'
          }`}
        >
          {previewLine}
        </p>

        {state.phase === 'error' && (
          <button
            type="button"
            onClick={handleRegenerate}
            className="font-mono text-[10px] text-[#A855F7] uppercase tracking-wider hover:underline shrink-0"
          >
            Tentar
          </button>
        )}

        {state.phase === 'done' && (
          <>
            <button
              type="button"
              onClick={handleRegenerate}
              title="Regenerar insight"
              aria-label="Regenerar insight"
              className="p-1 text-[#8F9380] hover:text-[#A855F7] transition-colors shrink-0"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <span className="text-[#8F9380] shrink-0">
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </>
        )}
      </div>

      {state.phase === 'done' && expanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-[#1F2937] flex flex-col gap-2">
          <p className="text-xs text-[#C5C8B4] leading-relaxed whitespace-pre-line">
            {state.insight.content}
          </p>
          {state.insight.modelUsed && (
            <span className="font-mono text-[9px] text-[#8F9380] uppercase tracking-wider">
              Motor Gemini IA • {state.insight.modelUsed}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
