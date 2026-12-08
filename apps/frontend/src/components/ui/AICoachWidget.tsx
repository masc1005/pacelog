import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../lib/api';
import type { AIInsightDTO } from '@pacelog/shared';
import { TelemetryInsightCard } from './TelemetryInsightCard';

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
      if (typeof parsed.headline === 'string' && parsed.headline.trim()) return parsed.headline.trim();
      if (typeof parsed.summary === 'string' && parsed.summary.trim()) return parsed.summary.trim();
    } catch {
      // Truncated historical JSON is handled by the tolerant extraction below.
    }
  }
  const headlineMatch = jsonSource.match(/"headline"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i);
  if (headlineMatch?.[1]) return headlineMatch[1].replace(/\\"/g, '"').trim();
  return jsonSource
    .replace(/^\{\s*"headline"\s*:\s*"/i, '')
    .replace(/"\s*,?\s*"[^"]*"\s*:\s*[\s\S]*\}?$/i, '')
    .replace(/[{}\"]/g, '')
    .trim();
}

export const AICoachWidget: React.FC<AICoachWidgetProps> = () => {
  const [insight, setInsight] = useState<AIInsightDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const loadInsight = async (force = false) => {
    try {
      if (force) setIsRegenerating(true);
      else setIsLoading(true);
      const data = await apiClient<AIInsightDTO>(
        force ? '/api/insights/daily?force=true' : '/api/insights/daily'
      );
      if (data) setInsight(data);
    } catch (error) {
      console.error('Failed to load AI Insight', error);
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
        contextLabel="Coach IA"
        content={insight?.content}
        modelUsed={insight?.modelUsed}
        isLoading={isLoading}
        isRegenerating={isRegenerating}
        onRegenerate={() => void loadInsight(true)}
        actionTitle="Diretrizes para Hoje"
        emptyMessage="A análise diária não está disponível agora."
      />
      {insight && (
        <Link
          to="/progress/insights"
          className="self-end font-sans text-xs font-medium text-[#9B7BFF] hover:underline"
        >
          Central de insights
        </Link>
      )}
    </div>
  );
};
