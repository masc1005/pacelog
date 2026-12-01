import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card } from './Card';
import {
  Sparkles,
  BrainCircuit,
  TrendingUp,
  RotateCw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import { apiClient } from '../../lib/api';
import { SPORT_LABELS } from '../../lib/utils';
import type { AIInsightDTO } from '@pacelog/shared';

export type AIProgressData = {
  headline: string;
  summary: string;
  hasEvolution?: boolean;
  topProgress: Array<{
    sportKey: string;
    metric: string;
    previousValue?: string | null;
    currentValue?: string | null;
    variation?: string | null;
    loadNote?: string | null;
    description: string;
  }>;
};

interface AIProgressInsightProps {
  showHistoryLink?: boolean;
}

export function parseProgressInsight(content: string): AIProgressData | null {
  const source = content.trim();
  if (!source) return null;

  const jsonSource = source
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  if (jsonSource.startsWith('{')) {
    try {
      const parsed = JSON.parse(jsonSource) as Partial<AIProgressData>;
      const headline =
        typeof parsed.headline === 'string' && parsed.headline.trim()
          ? parsed.headline.trim()
          : typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : '';

      if (headline) {
        return {
          headline,
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : headline,
          hasEvolution: parsed.hasEvolution,
          topProgress: Array.isArray(parsed.topProgress) ? parsed.topProgress : [],
        };
      }
    } catch {
      // Conteúdo truncado: usa extração tolerante abaixo.
    }
  }

  const headlineMatch = jsonSource.match(/"headline"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i);
  const summaryMatch = jsonSource.match(/"summary"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i);

  const extractedHeadline = headlineMatch?.[1]?.replace(/\\"/g, '"').trim();
  const extractedSummary = summaryMatch?.[1]?.replace(/\\"/g, '"').trim();

  if (extractedHeadline || extractedSummary) {
    return {
      headline: extractedHeadline || extractedSummary || '',
      summary: extractedSummary || extractedHeadline || '',
      topProgress: [],
    };
  }

  const fallbackText = jsonSource
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/^\{\s*"headline"\s*:\s*"/i, '')
    .replace(/"\s*,?\s*"[^"]*"\s*:\s*[\s\S]*\}?$/i, '')
    .replace(/[{}\"]/g, '')
    .trim();

  if (!fallbackText) return null;

  return {
    headline: fallbackText,
    summary: fallbackText,
    topProgress: [],
  };
}

export const AIProgressInsight: React.FC<AIProgressInsightProps> = ({
  showHistoryLink = true,
}) => {
  const [data, setData] = useState<AIProgressData | null>(null);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const loadInsight = async (force = false) => {
    try {
      if (force) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      const endpoint = force ? '/api/insights/daily?force=true' : '/api/insights/daily';
      const insight = await apiClient<AIInsightDTO>(endpoint);
      if (insight) {
        setModelUsed(insight.modelUsed);
        console.info(
          `[Gemini AI] Daily Progress Insight — model executed: ${insight.modelUsed ?? 'cache / deterministic'}`
        );
      }
      if (insight && insight.content) {
        const parsed = parseProgressInsight(insight.content);
        setData(parsed);
      }
    } catch (error) {
      console.error('Failed to load AI Progress Insight', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadInsight();
  }, []);

  if (isLoading) {
    return (
      <Card className="px-4 py-2.5 flex items-center gap-2.5 bg-[#0E1520] border-[#9B7BFF]/20 rounded-2xl">
        <BrainCircuit className="h-4 w-4 text-[#9B7BFF] animate-pulse shrink-0" />
        <span className="font-sans text-xs text-[#9B7BFF] animate-pulse">
          Analisando evolução com IA…
        </span>
      </Card>
    );
  }

  if (!data) return null;

  return (
    <Card className="relative overflow-hidden bg-[#0E1520] border-[#9B7BFF]/25 rounded-2xl p-0">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsExpanded((prev) => !prev);
          }
        }}
        className="flex items-center gap-2.5 px-4 py-3 cursor-pointer hover:bg-[#151E2C] transition-colors"
      >
        <Sparkles className="h-4 w-4 shrink-0 text-[#9B7BFF]" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9B7BFF] shrink-0">
          Insights IA
        </span>
        <p className="font-sans text-xs font-medium text-[#F1F5F9] truncate flex-1 min-w-0">
          {data.headline}
        </p>

        {showHistoryLink && (
          <Link
            to="/progress/insights"
            onClick={(e) => e.stopPropagation()}
            className="hidden sm:inline-flex items-center gap-1 font-sans text-xs font-medium text-[#9B7BFF] hover:underline shrink-0"
          >
            Histórico <ArrowRight className="h-3 w-3" />
          </Link>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            loadInsight(true);
          }}
          disabled={isRefreshing}
          title="Recalcular análise"
          aria-label="Recalcular análise"
          className="p-1 text-[#94A3B8] hover:text-[#9B7BFF] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
        >
          <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>

        <span className="text-[#94A3B8] shrink-0">
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </div>

      {isExpanded && (
        <div className="px-4 pb-3.5 pt-2.5 border-t border-white/[0.06] flex flex-col gap-3">
          {data.summary && (
            <p className="font-sans text-xs text-[#94A3B8] leading-relaxed">{data.summary}</p>
          )}

          {data.topProgress && data.topProgress.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.topProgress.map((item, idx) => (
                <div
                  key={idx}
                  className="flex gap-2.5 items-start bg-[#151E2C] p-3 rounded-xl"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#34D399] mt-0.5 shrink-0" />
                  <div className="flex flex-col gap-1 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#94A3B8] uppercase truncate">
                        {SPORT_LABELS[item.sportKey] || item.sportKey} • {item.metric}
                      </span>
                      {item.variation && (
                        <span className="font-mono text-[10px] font-bold text-[#34D399] shrink-0">
                          {item.variation}
                        </span>
                      )}
                    </div>
                    <span className="font-sans text-xs text-[#F1F5F9] leading-snug">
                      {item.description}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {modelUsed ? (
              <div className="font-mono text-[10px] text-[#64748B] uppercase tracking-wider">
                Gemini IA • {modelUsed}
              </div>
            ) : (
              <div />
            )}

            {showHistoryLink && (
              <Link
                to="/progress/insights"
                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#9B7BFF] hover:underline"
              >
                Ver todos os insights <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
