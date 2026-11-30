import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card } from './Card';
import { Sparkles, BrainCircuit, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { apiClient } from '../../lib/api';
import type { AIInsightDTO } from '@pacelog/shared';

interface AICoachWidgetProps {
  compact?: boolean;
}

export function extractHeadline(content: string): string {
  const source = content.trim();
  if (!source) return '';

  const jsonSource = source
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  if (jsonSource.startsWith('{')) {
    try {
      const parsed = JSON.parse(jsonSource) as { headline?: unknown; summary?: unknown };
      if (typeof parsed.headline === 'string' && parsed.headline.trim()) {
        return parsed.headline.trim();
      }
      if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
        return parsed.summary.trim();
      }
    } catch {
      // Conteúdo truncado: usa extração tolerante abaixo.
    }
  }

  const headlineMatch = jsonSource.match(/"headline"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i);
  if (headlineMatch?.[1]) {
    return headlineMatch[1].replace(/\\"/g, '"').trim();
  }

  return jsonSource
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/^\{\s*"headline"\s*:\s*"/i, '')
    .replace(/"\s*,?\s*"[^"]*"\s*:\s*[\s\S]*\}?$/i, '')
    .replace(/[{}\"]/g, '')
    .trim();
}

function extractBody(content: string, headline: string): string {
  const source = content.trim();
  if (!source) return '';

  const jsonSource = source
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  if (jsonSource.startsWith('{')) {
    try {
      const parsed = JSON.parse(jsonSource) as { summary?: unknown; headline?: unknown };
      if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
        return parsed.summary.trim();
      }
    } catch {
      const summaryMatch = jsonSource.match(/"summary"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i);
      if (summaryMatch?.[1]) {
        return summaryMatch[1].replace(/\\"/g, '"').trim();
      }
    }
    return headline;
  }

  return jsonSource;
}

export const AICoachWidget: React.FC<AICoachWidgetProps> = () => {
  const [insight, setInsight] = useState<AIInsightDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    async function loadInsight() {
      try {
        const data = await apiClient<AIInsightDTO>('/api/insights/daily');
        if (data) {
          console.info(
            `[Gemini AI] Coach Widget — model executed: ${data.modelUsed ?? 'cache / deterministic'}`
          );
        }
        setInsight(data);
      } catch (error) {
        console.error('Failed to load AI Insight', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadInsight();
  }, []);

  if (isLoading) {
    return (
      <Card
        variant="watch"
        className="px-3.5 py-2.5 flex items-center gap-2.5 bg-[#0D1C2D] border-[#1F2937] rounded-xl"
      >
        <BrainCircuit className="h-4 w-4 text-[#5CA9E6] animate-pulse shrink-0" />
        <span className="font-mono text-[10px] text-[#5CA9E6] uppercase tracking-widest animate-pulse">
          Coach IA sincronizando…
        </span>
      </Card>
    );
  }

  if (!insight || !insight.content) return null;

  const headline = extractHeadline(insight.content);
  if (!headline) return null;
  const body = extractBody(insight.content, headline);

  return (
    <Card
      variant="watch"
      className="relative overflow-hidden bg-[#0D1C2D] border-[#D4F684]/25 rounded-xl p-0"
    >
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
        className="flex items-center gap-2.5 px-3.5 py-2.5 cursor-pointer hover:bg-[#161C24]/60 transition-colors"
      >
        <Sparkles className="h-4 w-4 shrink-0 text-[#D4F684]" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#D4F684] shrink-0">
          Coach IA
        </span>
        <p className="font-sans text-xs text-[#D4E4FA] truncate flex-1 min-w-0">
          {headline}
        </p>
        <Link
          to="/progress/insights"
          onClick={(event) => event.stopPropagation()}
          className="hidden sm:inline-flex items-center gap-1 shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#D4F684] hover:underline"
        >
          Insights <ArrowRight className="h-3 w-3" />
        </Link>
        <span className="text-[#8F9380] shrink-0">
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-[#1F2937] flex flex-col gap-2.5">
          <p className="font-sans text-xs text-[#C5C8B4] leading-relaxed">
            {body}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="font-mono text-[9px] text-[#8F9380] uppercase tracking-wider">
              Motor Gemini IA{insight.modelUsed ? ` • ${insight.modelUsed}` : ''}
            </span>
            <Link
              to="/progress/insights"
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#D4F684] hover:underline"
            >
              Ver todos os insights <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
};
