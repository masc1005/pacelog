import React, { useEffect, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { apiClient } from '../../lib/api';
import {
  formatAiModelLabel,
  parseTelemetryInsightContent,
  type AIInsightDTO,
} from '@pacelog/shared';
import { ArrowRight, BrainCircuit, LineChart, Target } from 'lucide-react';
import { VelocityAiIcon } from '../../components/brand/BrandIcons';
import { Link } from 'react-router-dom';

const RenderInsight: React.FC<{ content: string }> = ({ content }) => {
  const parsed = parseTelemetryInsightContent(content);
  if (parsed.kind === 'structured') {
    const data = parsed.insight;
    return (
      <div className="flex flex-col gap-3 mt-1">
        <p className="text-sm text-[#CBD5E1] leading-relaxed">{data.executiveSummary}</p>
        <ul className="flex flex-col gap-2">
          {data.highlights.map((item, index) => (
            <li key={`${item.label}-${index}`} className="text-xs leading-relaxed text-[#CBD5E1]">
              <span className="font-semibold text-[#F1F5F9]">{item.label}</span>
              {' — '}
              {item.detail}
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-1">
          {data.physiologyAndRecovery.map((item, index) => (
            <li key={index} className="text-xs leading-relaxed text-[#94A3B8]">• {item}</li>
          ))}
        </ul>
        <ul className="flex flex-col gap-1">
          {data.actions.map((item, index) => (
            <li key={index} className="text-xs leading-relaxed text-[#C8FF47]">{index + 1}. {item}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="text-sm text-[#CBD5E1] leading-relaxed font-sans mt-1">
      {parsed.content}
      {parsed.needsRefresh && (
        <p className="mt-2 text-xs text-[#94A3B8]">Análise em formato legado.</p>
      )}
    </div>
  );
};

export const InsightsPage: React.FC = () => {
  const [insights, setInsights] = useState<AIInsightDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadInsights() {
      try {
        const data = await apiClient<AIInsightDTO[]>('/api/insights');
        if (data?.length) {
          console.info(
            '[Gemini AI] Insights History loaded:',
            data.map(i => ({ id: i.id, type: i.type, modelUsed: i.modelUsed ?? 'n/a' }))
          );
        }
        setInsights(data);
      } catch (err) {
        console.error('Falha ao carregar insights', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadInsights();
  }, []);

  const getIconForType = (type: string) => {
    switch (type) {
      case 'session_analysis': return <LineChart className="h-5 w-5 text-[#5CA9E6]" />;
      case 'daily_coach': return <BrainCircuit className="h-5 w-5 text-[#9B7BFF]" />;
      case 'milestone_celebration': return <Target className="h-5 w-5 text-[#C8FF47]" />;
      default: return <VelocityAiIcon className="h-5 w-5" />;
    }
  };

  const getTitleForType = (type: string) => {
    switch (type) {
      case 'session_analysis': return 'Análise Tática de Sessão';
      case 'daily_coach': return 'Coach Diário';
      case 'daily_progress': return 'Insight de Evolução';
      case 'weekly_progress': return 'Progresso Semanal';
      case 'milestone_celebration': return 'Marco Alcançado';
      case 'recovery_warning': return 'Alerta de Recuperação';
      default: return 'Insight de IA';
    }
  };

  const getBadgeVariant = (type: string) => {
    switch (type) {
      case 'session_analysis': return 'cyan';
      case 'daily_coach': return 'purple';
      case 'daily_progress': return 'cyan';
      case 'milestone_celebration': return 'sage';
      case 'recovery_warning': return 'crimson';
      default: return 'neutral';
    }
  };

  return (
    <div className="flex flex-col gap-6 font-sans max-w-3xl mx-auto w-full pb-20">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] flex items-center gap-2">
            <VelocityAiIcon className="h-6 w-6" />
            Inteligência
          </h1>
          <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase">
            Histórico de análises e recomendações do seu Coach Virtual
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-12">
          <div className="font-mono text-xs text-[#94A3B8] animate-pulse">Consultando cérebro neural...</div>
        </div>
      ) : insights.length === 0 ? (
        <Card className="p-12 flex flex-col items-center justify-center gap-3 border-dashed border-[#454839]">
          <BrainCircuit className="h-8 w-8 text-[#94A3B8]" />
          <span className="font-mono text-sm text-[#CBD5E1] uppercase text-center max-w-sm">
            Nenhum insight gerado ainda. Registre treinos para receber análises táticas.
          </span>
        </Card>
      ) : (
        <div className="flex flex-col gap-4 relative">
          {/* Timeline track */}
          <div className="absolute left-[27px] top-4 bottom-4 w-px bg-[#1C2738] z-0 hidden sm:block"></div>

          {insights.map(insight => (
            <div key={insight.id} className="relative z-10 flex gap-4 sm:gap-6 group">
              <div className="hidden sm:flex flex-col items-center pt-2">
                <div className="w-14 h-14 rounded-full bg-[#0E1520] border-2 border-white/[0.06] flex items-center justify-center group-hover:border-[#9B7BFF] transition-colors">
                  {getIconForType(insight.type)}
                </div>
              </div>
              
              <Card className="flex-1 p-5 bg-[#151E2C] border-white/[0.06] hover:border-[#454839] transition-colors flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-sans text-lg font-bold text-[#F1F5F9]">
                        {(() => {
                          const parsed = parseTelemetryInsightContent(insight.content);
                          return parsed.kind === 'structured'
                            ? parsed.insight.headline
                            : getTitleForType(insight.type);
                        })()}
                      </span>
                      <Badge variant={getBadgeVariant(insight.type)} size="sm">
                        {new Date(insight.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                      </Badge>
                      {insight.modelUsed && (
                        <span className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider">
                          • {formatAiModelLabel(insight.modelUsed)}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {insight.sessionId && (
                    <Link to={`/sessions/${insight.sessionId}`}>
                      <div className="p-2 rounded-full hover:bg-[#0E1520] transition-colors group/btn">
                        <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover/btn:text-[#5CA9E6]" />
                      </div>
                    </Link>
                  )}
                </div>

                <RenderInsight content={insight.content} />
              </Card>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
