import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCw } from 'lucide-react';
import { VelocityAiIcon } from '../brand/BrandIcons';
import {
  formatAiModelLabel,
  parseTelemetryInsightContent,
} from '@pacelog/shared';

export interface TelemetryInsightCardProps {
  contextLabel: string;
  content?: string | null;
  modelUsed?: string;
  defaultExpanded?: boolean;
  isLoading?: boolean;
  isRegenerating?: boolean;
  emptyMessage?: string;
  actionTitle?: string;
  staleWarning?: string | null;
  onRegenerate?: () => void;
}

export const TelemetryInsightCard: React.FC<TelemetryInsightCardProps> = ({
  contextLabel,
  content,
  modelUsed,
  defaultExpanded = false,
  isLoading = false,
  isRegenerating = false,
  emptyMessage = 'Gere uma análise para visualizar os sinais e recomendações.',
  actionTitle = 'Próxima Sessão',
  staleWarning,
  onRegenerate,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const parsed = content ? parseTelemetryInsightContent(content) : null;
  const insight = parsed?.kind === 'structured' ? parsed.insight : null;
  const preview = insight?.headline ?? (parsed?.kind === 'legacy' ? parsed.content : '');
  const verdictLabels: Record<string, string> = {
    progressao: 'PROGRESSÃO',
    alta_densidade: 'ALTA DENSIDADE',
    volume_alto: 'VOLUME ALTO',
    tecnica: 'TÉCNICA',
    manutencao: 'MANUTENÇÃO',
    fadiga_alta: 'FADIGA ALTA',
    retorno: 'RETORNO',
    pronto_para_intensidade: 'PRONTO PARA INTENSIDADE',
    ajuste_tecnico: 'AJUSTE TÉCNICO',
    atencao_fadiga: 'ATENÇÃO À FADIGA',
    protecao_lesao: 'PROTEÇÃO',
    recuperacao_ativa: 'RECUPERAÇÃO ATIVA',
  };

  return (
    <section
      aria-label={contextLabel}
      className="relative overflow-hidden rounded-2xl border border-[#9B7BFF]/20 bg-[#0E1520]"
    >
      <div className="flex items-center gap-2.5 px-4 py-3">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <VelocityAiIcon className="h-4 w-4 shrink-0" />
          <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-widest text-[#9B7BFF]">
            {contextLabel}
          </span>
          {expanded ? (
            insight ? (
              <span className="truncate rounded-full bg-[#151E2C] px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                {verdictLabels[insight.verdictTag] ?? insight.verdictTag.toUpperCase()}
              </span>
            ) : null
          ) : (
            <span
              className={`min-w-0 flex-1 truncate font-sans text-xs ${
                isLoading || isRegenerating ? 'animate-pulse text-[#94A3B8]' : 'text-[#F1F5F9]'
              }`}
            >
              {preview || (isLoading ? 'Carregando análise…' : 'Análise disponível')}
            </span>
          )}
        </button>

        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={isLoading || isRegenerating}
            aria-label={content ? 'Regenerar análise IA' : 'Gerar análise IA'}
            title={content ? 'Regenerar análise' : 'Gerar análise'}
            className="shrink-0 p-1 text-[#94A3B8] transition-colors hover:text-[#9B7BFF] disabled:opacity-50"
          >
            <RotateCw className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-label={expanded ? 'Recolher análise IA' : 'Expandir análise IA'}
          className="shrink-0 text-[#94A3B8] hover:text-[#F1F5F9]"
        >
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {staleWarning && content && !isRegenerating && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 px-4 py-2 bg-[#F59E0B]/10 border-t border-[#F59E0B]/25 text-[#F59E0B]"
        >
          <span className="font-mono text-[11px] leading-snug">{staleWarning}</span>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/35 font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
            >
              <RotateCw className="h-3 w-3" />
              <span>Atualizar</span>
            </button>
          )}
        </div>
      )}

      {expanded && (
        <div className="flex flex-col gap-4 bg-[#151E2C] px-4 pb-4 pt-3">
          {insight ? (
            <>
              <section>
                <h3 className="mb-1.5 font-mono text-[9px] uppercase tracking-widest text-[#9B7BFF]">
                  Resumo Executivo
                </h3>
                <p className="font-sans text-sm leading-relaxed text-[#E2E8F0]">
                  {insight.executiveSummary}
                </p>
              </section>

              <section>
                <h3 className="mb-2 font-mono text-[9px] uppercase tracking-widest text-[#94A3B8]">
                  Destaques / Sinais
                </h3>
                <ul className="flex flex-col gap-2">
                  {insight.highlights.map((item, index) => {
                    const indicator = item.status === 'up' ? '↑' : item.status === 'down' ? '↓' : '=';
                    const color =
                      item.status === 'up'
                        ? 'text-[#34D399]'
                        : item.status === 'down'
                          ? 'text-[#F59E0B]'
                          : 'text-[#94A3B8]';
                    return (
                      <li key={`${item.label}-${index}`} className="flex gap-2.5">
                        <span className={`font-mono text-sm font-bold ${color}`}>{indicator}</span>
                        <p className="font-sans text-xs leading-relaxed text-[#CBD5E1]">
                          <span className="font-semibold text-[#F1F5F9]">{item.label}</span>
                          {' — '}
                          {item.detail}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section>
                <h3 className="mb-2 font-mono text-[9px] uppercase tracking-widest text-[#94A3B8]">
                  Fadiga & Recuperação
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {insight.physiologyAndRecovery.map((item, index) => (
                    <li key={index} className="flex gap-2 font-sans text-xs leading-relaxed text-[#CBD5E1]">
                      <span className="text-[#9B7BFF]">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-xl bg-[#C8FF47]/[0.07] p-3.5">
                <h3 className="mb-2 font-mono text-[9px] uppercase tracking-widest text-[#C8FF47]">
                  {actionTitle}
                </h3>
                <ul className="flex flex-col gap-2">
                  {insight.actions.map((action, index) => (
                    <li key={index} className="flex gap-2 font-sans text-xs leading-relaxed text-[#E2E8F0]">
                      <span className="font-mono text-[#C8FF47]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : parsed?.kind === 'legacy' ? (
            <>
              <p className="whitespace-pre-line font-sans text-sm leading-relaxed text-[#CBD5E1]">
                {parsed.content}
              </p>
              {parsed.needsRefresh && (
                <p className="font-sans text-[11px] text-[#94A3B8]">
                  Toque em ↻ para atualizar para a análise detalhada.
                </p>
              )}
            </>
          ) : (
            <p className="font-sans text-sm leading-relaxed text-[#CBD5E1]">
              {isLoading ? 'Carregando análise…' : emptyMessage}
            </p>
          )}

          {modelUsed && (
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
              TELEMETRIA IA • {formatAiModelLabel(modelUsed)}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
