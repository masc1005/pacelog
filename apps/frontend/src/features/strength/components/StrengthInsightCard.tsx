import React, { useEffect, useState } from 'react';
import { Sparkles, RotateCw, ChevronDown, ChevronUp } from 'lucide-react';
import { strengthApi } from '../../../services/strength.api';
import { extractHeadline } from '../../../components/ui/AICoachWidget';
import { parseStrengthInsightContent, type AIInsightDTO } from '@pacelog/shared';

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
      ? (() => {
          const parsed = parseStrengthInsightContent(state.insight.content);
          return parsed.kind === 'structured'
            ? parsed.insight.headline
            : extractHeadline(parsed.content).split(/\r?\n/)[0] || parsed.content;
        })()
      : state.phase === 'generating'
        ? 'Analisando seu treino com IA…'
        : state.phase === 'loading'
          ? 'Carregando análise…'
          : state.message;

  const parsedInsight =
    state.phase === 'done' ? parseStrengthInsightContent(state.insight.content) : null;
  const verdictLabels = {
    progressao: 'PROGRESSÃO',
    alta_densidade: 'ALTA DENSIDADE',
    manutencao: 'MANUTENÇÃO',
    fadiga_alta: 'FADIGA ALTA',
    retorno: 'RETORNO',
  } as const;
  const formatModelName = (model: string) => {
    const baseName = model.split(/\s+\(/)[0].replace(/\s+\[fallback\]$/i, '');
    return baseName.replace(/^gemini-/i, 'Gemini ').replace(/-/g, ' ').toUpperCase();
  };

  return (
    <section
      aria-label="Insight de IA"
      className="bg-[#0E1520] border border-[#9B7BFF]/20 rounded-2xl relative overflow-hidden"
    >
      <div className="flex items-center gap-2.5 px-4 py-3">
        <button
          type="button"
          aria-expanded={state.phase === 'done' ? expanded : undefined}
          disabled={state.phase !== 'done'}
          onClick={() => setExpanded((prev) => !prev)}
          className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${
            state.phase === 'done' ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-[#9B7BFF]" />
          <span className="font-mono text-[10px] text-[#9B7BFF] uppercase tracking-widest font-bold shrink-0">
            Análise IA
          </span>
          {expanded ? (
            parsedInsight?.kind === 'structured' ? (
              <span className="font-mono text-[9px] text-[#94A3B8] bg-[#151E2C] px-2 py-1 rounded-full uppercase tracking-wider">
                {verdictLabels[parsedInsight.insight.verdictTag]}
              </span>
            ) : null
          ) : (
            <span
              className={`font-sans text-xs truncate min-w-0 ${
                state.phase === 'loading' || state.phase === 'generating'
                  ? 'text-[#94A3B8] animate-pulse'
                  : state.phase === 'error'
                    ? 'text-[#94A3B8]'
                    : 'text-[#F1F5F9]'
              }`}
            >
              {previewLine}
            </span>
          )}
        </button>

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
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? 'Recolher análise IA' : 'Expandir análise IA'}
              className="text-[#94A3B8] hover:text-[#F1F5F9] shrink-0"
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </>
        )}
      </div>

      {state.phase === 'done' && expanded && (
        <div className="px-4 pb-4 pt-3 bg-[#151E2C] flex flex-col gap-4">
          {parsedInsight?.kind === 'structured' ? (
            <>
              <div>
                <h3 className="font-mono text-[9px] uppercase tracking-widest text-[#9B7BFF] mb-1.5">
                  Resumo executivo
                </h3>
                <p className="font-sans text-sm text-[#E2E8F0] leading-relaxed">
                  {parsedInsight.insight.executiveSummary}
                </p>
              </div>

              <div>
                <h3 className="font-mono text-[9px] uppercase tracking-widest text-[#94A3B8] mb-2">
                  Destaques por exercício
                </h3>
                <ul className="flex flex-col gap-2">
                  {parsedInsight.insight.exerciseBreakdown.map((exercise, index) => {
                    const indicator =
                      exercise.status === 'up' ? '↑' : exercise.status === 'down' ? '↓' : '=';
                    const indicatorColor =
                      exercise.status === 'up'
                        ? 'text-emerald-400'
                        : exercise.status === 'down'
                          ? 'text-amber-400'
                          : 'text-[#94A3B8]';
                    return (
                      <li key={`${exercise.exerciseName}-${index}`} className="flex gap-2.5">
                        <span className={`font-mono text-sm font-bold ${indicatorColor}`}>
                          {indicator}
                        </span>
                        <p className="font-sans text-xs text-[#CBD5E1] leading-relaxed">
                          <span className="font-semibold text-[#F1F5F9]">{exercise.exerciseName}</span>
                          {' — '}
                          {exercise.detail}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div>
                <h3 className="font-mono text-[9px] uppercase tracking-widest text-[#94A3B8] mb-2">
                  Fadiga & Recuperação
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {parsedInsight.insight.physiologyAndRecovery.map((item, index) => (
                    <li key={index} className="flex gap-2 font-sans text-xs text-[#CBD5E1] leading-relaxed">
                      <span className="text-[#9B7BFF]">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-[#C8FF47]/[0.07] p-3.5">
                <h3 className="font-mono text-[9px] uppercase tracking-widest text-[#C8FF47] mb-2">
                  Próximo treino
                </h3>
                <ul className="flex flex-col gap-2">
                  {parsedInsight.insight.nextSessionActions.map((action, index) => (
                    <li key={index} className="flex gap-2 font-sans text-xs text-[#E2E8F0] leading-relaxed">
                      <span className="font-mono text-[#C8FF47]">{String(index + 1).padStart(2, '0')}</span>
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <p className="font-sans text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-line">
              {parsedInsight?.content ?? state.insight.content}
            </p>
          )}
          {state.insight.modelUsed && (
            <span className="font-mono text-[9px] text-[#64748B] uppercase tracking-wider">
              TELEMETRIA IA • {formatModelName(state.insight.modelUsed)}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
