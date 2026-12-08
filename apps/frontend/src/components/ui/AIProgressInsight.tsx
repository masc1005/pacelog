import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../lib/api';
import type { AIInsightDTO } from '@pacelog/shared';
import { TelemetryInsightCard } from './TelemetryInsightCard';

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
  const [insight, setInsight] = useState<AIInsightDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const loadInsight = async (force = false) => {
    try {
      if (force) setIsRegenerating(true);
      else setIsLoading(true);
      const endpoint = force
        ? '/api/insights/weekly?force=true'
        : '/api/insights/weekly';
      setInsight(await apiClient<AIInsightDTO>(endpoint));
    } catch (error) {
      console.error('Failed to load AI Progress Insight', error);
    } finally {
      setIsLoading(false);
      setIsRegenerating(false);
    }
  };

  useEffect(() => {
    void loadInsight();
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <TelemetryInsightCard
        contextLabel="Progresso IA"
        content={insight?.content}
        modelUsed={insight?.modelUsed}
        isLoading={isLoading}
        isRegenerating={isRegenerating}
        onRegenerate={() => void loadInsight(true)}
        actionTitle="Foco da Próxima Semana"
        emptyMessage="A análise semanal ainda não está disponível."
      />
      {showHistoryLink && insight && (
        <Link
          to="/progress/insights"
          className="self-end font-sans text-xs font-medium text-[#9B7BFF] hover:underline"
        >
          Ver todos os insights
        </Link>
      )}
    </div>
  );
};
