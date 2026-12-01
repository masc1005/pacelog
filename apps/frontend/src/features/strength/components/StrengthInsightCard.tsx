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
 * Regra global: inicia sempre recolhido em 1 linha com acento exclusivo de IA (#9B7BFF).
 */
export const StrengthInsightCard: React.FC<StrengthInsightCardProps> = ({ sessionId }) => {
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
      className="bg-[#0E1520] border border-[#9B7BFF]/25 rounded-2xl relative overflow-hidden"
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
        className={`flex items-center gap-2.5 px-4 py-3 ${
          state.phase === 'done' ? 'cursor-pointer hover:bg-[#151E2C] transition-colors' : ''
        }`}
      >
        <Sparkles className="h-4 w-4 shrink-0 text-[#9B7BFF]" />
        <span className="font-mono text-[10px] text-[#9B7BFF] uppercase tracking-widest font-bold shrink-0">
          Análise IA
        </span>

        <p
          className={`font-sans text-xs truncate flex-1 min-w-0 ${
            state.phase === 'loading' || state.phase === 'generating'
              ? 'text-[#94A3B8] animate-pulse'
              : state.phase === 'error'
                ? 'text-[#94A3B8]'
                : 'text-[#F1F5F9]'
          }`}
        >
          {previewLine}
        </p>

        {state.phase === 'error' && (
          <button
            type="button"
            onClick={handleRegenerate}
            className="font-sans text-xs font-medium text-[#9B7BFF] hover:underline shrink-0 cursor-pointer"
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
              className="p-1 text-[#94A3B8] hover:text-[#9B7BFF] transition-colors shrink-0 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <span className="text-[#94A3B8] shrink-0">
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </>
        )}
      </div>

      {state.phase === 'done' && expanded && (
        <div className="px-4 pb-3.5 pt-2.5 border-t border-white/[0.06] flex flex-col gap-2">
          <p className="font-sans text-xs text-[#94A3B8] leading-relaxed whitespace-pre-line">
            {state.insight.content}
          </p>
          {state.insight.modelUsed && (
            <span className="font-mono text-[10px] text-[#64748B] uppercase tracking-wider">
              Gemini IA • {state.insight.modelUsed}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
