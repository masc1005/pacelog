import { InsightModel, type IInsight } from './insight.model.js';
import { progressService } from '../progress/progress.service.js';
import { env } from '../../config/env.js';
import { GoogleGenAI } from '@google/genai';
import type { AIInsightDTO } from '@pacelog/shared';
import { SessionModel } from '../sessions/session.model.js';
import { LOAD_DISCLAIMER } from '../progress/baseline.service.js';
import { HttpError } from '../../utils/httpError.js';
import { z } from 'zod';

export const aiProgressInsightSchema = z.object({
  headline: z.string().describe('string, máximo 60 caracteres, foco na maior evolução do período'),
  summary: z.string().describe('string, 2 a 4 frases, explica a evolução central usando valores concretos'),
  topProgress: z.array(
    z.object({
      sportKey: z.string().describe('string, chave exata do esporte nos dados fornecidos'),
      metric: z.string().describe('string, nome da métrica que evoluiu'),
      previousValue: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v != null ? String(v) : null)),
      currentValue: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v != null ? String(v) : null)),
      variation: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v != null ? String(v) : null)),
      loadNote: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v != null ? String(v) : null)),
      description: z.string().describe('string, 1 a 2 frases explicando a evolução com os valores acima'),
    })
  ).default([]),
  hasEvolution: z.boolean().optional().default(true),
});

// ==========================================
// REGRAS DE PROMPT PARA IA
// ==========================================

/**
 * Regras invariáveis que o prompt da IA deve seguir:
 * - Não chamar carga alta de risco.
 * - Não fazer diagnóstico.
 * - Não recomendar tratamento.
 * - Diferenciar carga, volume e desempenho.
 * - Informar período e baseline.
 * - Usar somente os dados recebidos.
 * - Não inventar causalidade.
 * - Declarar insuficiência de dados.
 * - Produzir texto curto e objetivo.
 * - IA não calcula números — apenas interpreta dados já calculados.
 */
const AI_SYSTEM_RULES_V2 = `
REGRAS OBRIGATÓRIAS:
- Nunca use termos como "risco de lesão", "zona de perigo", "overtraining" ou qualquer linguagem médica.
- Nunca faça diagnóstico ou recomende tratamento.
- Foco em PROGRESSO: consistência (frequência) e melhoria relativa em métricas.
- Carga (sRPE-TL) é usada como CONTEXTO: maior carga não significa evolução. Evolução é melhorar métricas mantendo ou diminuindo carga.
- Use somente os dados fornecidos. Não invente valores ou causalidades.
- Retorne estritamente um objeto JSON estruturado. Não adicione markdown ou textos antes/depois do JSON.
`;

// ==========================================
// INSIGHT SERVICE
// ==========================================

export const PRIMARY_GEMINI_MODEL = 'gemini-3.8-flash';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function getValidGeminiModel(model?: string): string {
  if (!model) return PRIMARY_GEMINI_MODEL;
  const m = model.trim();
  if (!m) return PRIMARY_GEMINI_MODEL;
  return m;
}

export class InsightService {
  private ai: GoogleGenAI | null = null;
  private lastModelUsed?: string;

  constructor() {
    if (env.GEMINI_API_KEY) {
      this.ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
  }

  /**
   * Gera um insight diário contextualizado com dados determinísticos.
   * A IA interpreta — não calcula — os dados do progresso.
   */
  async getDailyInsight(userId: string, force = false): Promise<AIInsightDTO> {
    if (force) {
      await InsightModel.deleteMany({ userId, type: 'daily_progress' });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existingInsight = await InsightModel.findOne({
      userId,
      createdAt: { $gte: today },
      type: 'daily_progress',
    }).sort({ createdAt: -1 });

    if (existingInsight && !force) {
      const contentStr = existingInsight.content || '';
      // Se não for um fallback antigo de erro salvo, retorna o cache
      if (!contentStr.includes('Dados Insuficientes')) {
        return this.mapToDTO(existingInsight);
      }
      // Se for o fallback antigo de erro, descarta para permitir nova geração
      await InsightModel.deleteOne({ _id: existingInsight._id });
    }

    this.lastModelUsed = undefined;
    const insightContent = await this.generateDailyInsightFromGemini(userId);
    const modelUsed = this.lastModelUsed;

    const isErrorOrInsufficient =
      insightContent.includes('Dados Insuficientes') ||
      insightContent.includes('Acompanhe sua evolução') ||
      insightContent.includes('Inicie sua jornada') ||
      insightContent.includes('Primeiro treino');

    // Persistir apenas insights válidos gerados com sucesso para não travar o dia em caso de falha
    if (!isErrorOrInsufficient) {
      const newInsight = await InsightModel.create({
        userId,
        content: insightContent,
        type: 'daily_progress',
        modelUsed,
      });
      return this.mapToDTO(newInsight);
    }

    return {
      id: 'temporary_daily_insight',
      userId,
      content: insightContent,
      type: 'daily_progress',
      modelUsed,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async getExistingSessionInsight(userId: string, sessionId: string): Promise<AIInsightDTO | null> {
    const existingInsight = await InsightModel.findOne({
      userId,
      sessionId,
      type: 'session_analysis',
    });
    if (!existingInsight) return null;
    return this.mapToDTO(existingInsight);
  }

  /**
   * Gera ou recupera um insight comparativo de sessão.
   * Envia dados estruturados e contextualizados à IA — sem cálculos pela IA.
   */
  async getSessionComparisonInsight(userId: string, sessionId: string): Promise<AIInsightDTO> {
    const existingInsight = await InsightModel.findOne({
      userId,
      sessionId,
      type: 'session_analysis',
    });

    if (existingInsight) {
      return this.mapToDTO(existingInsight);
    }

    const currentSession = await SessionModel.findOne({ _id: sessionId, userId });
    if (!currentSession) {
      throw new HttpError(404, 'SESSION_NOT_FOUND', { sessionId });
    }

    const previousSession = await SessionModel.findOne({
      userId,
      sportKey: currentSession.sportKey,
      startedAt: { $lt: currentSession.startedAt },
    }).sort({ startedAt: -1 });

    this.lastModelUsed = undefined;
    const insightContent = await this.generateSessionInsightFromGemini(currentSession, previousSession);
    const modelUsed = this.lastModelUsed;

    const newInsight = await InsightModel.create({
      userId,
      sessionId,
      content: insightContent,
      type: 'session_analysis',
      modelUsed,
    });

    return this.mapToDTO(newInsight);
  }

  // ==========================================
  // INSIGHTS DE FORÇA
  // ==========================================

  /**
   * Retorna insight de sessão de força já gerado, sem chamar a IA.
   * Retorna null se ainda não foi gerado.
   */
  async getStrengthSessionInsight(userId: string, sessionId: string): Promise<AIInsightDTO | null> {
    const existing = await InsightModel.findOne({
      userId,
      sessionId,
      type: 'strength_session_analysis',
    });
    if (!existing) return null;
    return this.mapToDTO(existing);
  }

  /**
   * Gera (ou regenera com force=true) o insight de uma sessão de força finalizada.
   * Busca a sessão no ActiveStrengthSessionModel e compara com a anterior.
   */
  async generateStrengthSessionInsight(
    userId: string,
    sessionId: string,
    force = false
  ): Promise<AIInsightDTO> {
    if (force) {
      await InsightModel.deleteOne({ userId, sessionId, type: 'strength_session_analysis' });
    }

    const existing = await InsightModel.findOne({
      userId,
      sessionId,
      type: 'strength_session_analysis',
    });
    if (existing) return this.mapToDTO(existing);

    // Import lazy para evitar dependência circular
    const { ActiveStrengthSessionModel } = await import('../strength/strength-session.model.js');

    const current = await ActiveStrengthSessionModel.findOne({ _id: sessionId, userId });
    if (!current) throw new HttpError(404, 'SESSION_NOT_FOUND', { sessionId });
    if (current.status !== 'completed') {
      throw new HttpError(400, 'SESSION_NOT_COMPLETED', { sessionId, status: current.status });
    }

    const previous = await this.findPreviousMatchingStrengthSession(userId, current);

    this.lastModelUsed = undefined;
    const content = await this.generateStrengthInsightFromGemini(current, previous);
    const modelUsed = this.lastModelUsed;

    const newInsight = await InsightModel.create({
      userId,
      sessionId,
      content,
      type: 'strength_session_analysis',
      modelUsed,
    });

    return this.mapToDTO(newInsight);
  }

  /**
   * Extrai grupos musculares únicos e um rótulo legível para a sessão de musculação.
   */
  public getMuscleGroupsFromSession(session: any): { groups: string[]; label: string } {
    const labelMap: Record<string, string> = {
      peito: 'Peito',
      costas: 'Costas',
      ombros: 'Ombros',
      biceps: 'Bíceps',
      triceps: 'Tríceps',
      quadriceps: 'Quadríceps',
      posteriores: 'Posteriores de Coxa',
      gluteos: 'Glúteos',
      panturrilhas: 'Panturrilhas',
      abdomen: 'Abdômen/Core',
      antebraco: 'Antebraço',
      corpo_inteiro: 'Corpo Inteiro',
      cardio: 'Cardio',
    };

    const rawGroups = (session.exercises ?? [])
      .map((ex: any) => ex.primaryMuscleGroup?.toLowerCase().trim())
      .filter(Boolean) as string[];

    const groups = Array.from(new Set(rawGroups));

    const legGroups = new Set(['quadriceps', 'posteriores', 'gluteos', 'panturrilhas']);
    const isLegs = groups.length > 0 && groups.every((g) => legGroups.has(g));
    const isPush =
      groups.length > 0 &&
      groups.every((g) => ['peito', 'triceps', 'ombros'].includes(g));
    const isPull =
      groups.length > 0 &&
      groups.every((g) => ['costas', 'biceps'].includes(g));

    const formattedNames = groups.map((g) => labelMap[g] ?? g).join(', ');
    let label = formattedNames;
    if (isLegs) {
      label = `Pernas / Membros Inferiores (${formattedNames})`;
    } else if (isPush && groups.length > 1) {
      label = `Superiores / Empurrar (${formattedNames})`;
    } else if (isPull && groups.length > 1) {
      label = `Superiores / Puxar (${formattedNames})`;
    }

    return { groups, label: label || 'Musculação' };
  }

  /**
   * Encontra a sessão anterior mais recente que tenha foco muscular compatível.
   * Evita comparar treinos de pernas com treinos de peito/superiores.
   */
  private async findPreviousMatchingStrengthSession(
    userId: string,
    currentSession: any
  ): Promise<any | null> {
    const { ActiveStrengthSessionModel } = await import('../strength/strength-session.model.js');

    const { groups: currentGroups } = this.getMuscleGroupsFromSession(currentSession);
    if (currentGroups.length === 0) {
      return null;
    }

    const currentGroupSet = new Set(currentGroups);
    const legGroups = new Set(['quadriceps', 'posteriores', 'gluteos', 'panturrilhas']);
    const isCurrentLegs = currentGroups.every((g) => legGroups.has(g));

    const candidates = await ActiveStrengthSessionModel.find({
      userId,
      status: 'completed',
      startedAt: { $lt: currentSession.startedAt },
    })
      .sort({ startedAt: -1 })
      .limit(20);

    for (const candidate of candidates) {
      const { groups: candidateGroups } = this.getMuscleGroupsFromSession(candidate);
      if (candidateGroups.length === 0) continue;

      const isCandidateLegs = candidateGroups.every((g) => legGroups.has(g));

      // Se a sessão atual é pernas e o candidato não tem nenhum exercício de perna, pula
      if (isCurrentLegs && !candidateGroups.some((g) => legGroups.has(g))) {
        continue;
      }
      // Se a sessão atual não tem nenhum grupo de pernas e o candidato é puramente pernas, pula
      if (!currentGroups.some((g) => legGroups.has(g)) && isCandidateLegs) {
        continue;
      }

      const candidateExercises = candidate.exercises ?? [];
      let matchingExercisesCount = 0;
      for (const ex of candidateExercises) {
        const mg = ex.primaryMuscleGroup?.toLowerCase().trim();
        if (mg && currentGroupSet.has(mg)) {
          matchingExercisesCount++;
        }
      }

      const hasDirectOverlap = candidateGroups.some((g) => currentGroupSet.has(g));
      const overlapRatio = candidateExercises.length > 0 ? matchingExercisesCount / candidateExercises.length : 0;

      // Compatível se compartilha pelo menos 1 grupo muscular e proporção relevante,
      // ou se ambos são treinos da mesma zona corporal (ex: pernas)
      if (hasDirectOverlap && (overlapRatio >= 0.3 || (isCurrentLegs && isCandidateLegs))) {
        return candidate;
      }
    }

    return null;
  }

  /**
   * Gera o texto do insight via Gemini com dados estruturados de força.
   * A IA interpreta — não calcula — volume, séries e 1RM já computados pelo backend.
   */
  private async generateStrengthInsightFromGemini(current: any, previous: any | null): Promise<string> {
    const formatSession = (session: any) => {
      const durationMin = session.durationSeconds ? Math.round(session.durationSeconds / 60) : null;
      const { groups, label } = this.getMuscleGroupsFromSession(session);
      const exercises = (session.exercises ?? []).map((ex: any) => {
        const completed = ex.sets.filter((s: any) => s.status === 'completed');
        const volume = completed.reduce((acc: number, s: any) => {
          if (s.load != null && s.reps != null && s.loadUnit === 'kg') {
            return acc + s.load * s.reps;
          }
          return acc;
        }, 0);
        return {
          name: ex.exerciseNameSnapshot,
          muscleGroup: ex.primaryMuscleGroup ?? 'geral',
          completedSets: completed.length,
          totalSets: ex.sets.length,
          volumeKg: volume > 0 ? volume : null,
        };
      });
      return {
        date: new Date(session.startedAt).toLocaleDateString('pt-BR'),
        durationMinutes: durationMin,
        totalVolumeKg: session.totalVolumeKg ?? null,
        completedSets: session.completedSets ?? null,
        totalSets: session.totalSets ?? null,
        estimatedOneRepMax: session.estimatedOneRepMax ?? null,
        muscleGroups: groups,
        muscleGroupsLabel: label,
        exercises,
        notes: session.notes ?? null,
      };
    };

    const currentData = formatSession(current);
    const previousData = previous ? formatSession(previous) : null;

    try {
      const strengthRules = AI_SYSTEM_RULES_V2.replace(
        '- Retorne estritamente um objeto JSON estruturado. Não adicione markdown ou textos antes/depois do JSON.',
        '- Retorne a interpretação em texto simples e direto, em até 3 frases curtas, sem markdown ou JSON.'
      );

      const prompt = `Você é um assistente especialista em treino de musculação do aplicativo Pacelog.
${strengthRules}

Você recebeu dados de uma sessão de musculação para interpretar o desempenho ou evolução do atleta.
IMPORTANTE: Avalie o treino com base estrita no grupo muscular trabalhado. NUNCA compare métricas (como volume ou 1RM) com treinos de grupos musculares diferentes (ex: não compare pernas com peito).

SESSÃO ATUAL (${currentData.date}) - Foco: ${currentData.muscleGroupsLabel}:
- Duração: ${currentData.durationMinutes != null ? `${currentData.durationMinutes} min` : 'não informada'}
- Volume total: ${currentData.totalVolumeKg != null ? `${currentData.totalVolumeKg.toFixed(1)} kg` : 'não calculado'}
- Séries: ${currentData.completedSets ?? '?'}/${currentData.totalSets ?? '?'} completas
- 1RM estimado: ${currentData.estimatedOneRepMax != null ? `${currentData.estimatedOneRepMax.toFixed(1)} kg` : 'não calculado'}
- Exercícios: ${JSON.stringify(currentData.exercises)}
${currentData.notes ? `- Notas do atleta: "${currentData.notes}"` : ''}

${previousData
  ? `SESSÃO ANTERIOR COMPARÁVEL (${previousData.date}) - Foco: ${previousData.muscleGroupsLabel}:
- Duração: ${previousData.durationMinutes != null ? `${previousData.durationMinutes} min` : 'não informada'}
- Volume total: ${previousData.totalVolumeKg != null ? `${previousData.totalVolumeKg.toFixed(1)} kg` : 'não calculado'}
- Séries: ${previousData.completedSets ?? '?'}/${previousData.totalSets ?? '?'} completas
- 1RM estimado: ${previousData.estimatedOneRepMax != null ? `${previousData.estimatedOneRepMax.toFixed(1)} kg` : 'não calculado'}
- Exercícios: ${JSON.stringify(previousData.exercises)}
${previousData.notes ? `- Notas do atleta: "${previousData.notes}"` : ''}

Instrução de Análise:
Ambos os treinos possuem foco muscular compatível (${currentData.muscleGroupsLabel}). Compare as sessões destacando evolução de volume, sobrecarga progressiva nos exercícios, séries completas ou 1RM.`
  : `Esta é a primeira sessão registrada para este foco muscular (${currentData.muscleGroupsLabel}).
Não há sessão anterior de mesmo grupo muscular no histórico para comparação direta.
Instrução de Análise:
Analise a sessão atual de forma individual, destacando o volume realizado, exercícios principais e consistência de séries. NÃO compare volume ou cargas com treinos anteriores de outros grupos musculares.`}

Interpretação:`;

      if (!this.ai) {
        return previousData
          ? `Treino de ${currentData.muscleGroupsLabel}: volume de ${previousData.totalVolumeKg?.toFixed(0) ?? '?'} kg para ${currentData.totalVolumeKg?.toFixed(0) ?? '?'} kg em relação ao treino anterior do mesmo grupo. Continue progredindo!`
          : `Primeira sessão de ${currentData.muscleGroupsLabel} registrada. Volume total: ${currentData.totalVolumeKg?.toFixed(0) ?? 'não calculado'} kg com ${currentData.completedSets ?? 0} séries concluídas. Excelente início!`;
      }

      const primaryModel = getValidGeminiModel(env.GEMINI_MODEL);
      const fallbackModel = FALLBACK_GEMINI_MODEL;
      let response: any = null;

      try {
        response = await this.ai.models.generateContent({
          model: primaryModel,
          contents: prompt,
        });
        const resolvedModel = response?.modelVersion ? `${primaryModel} (${response.modelVersion})` : primaryModel;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Strength insight generated using primary model: ${resolvedModel}`);
      } catch (primaryErr) {
        console.warn(`[InsightService] Primary model ${primaryModel} failed, trying fallback ${fallbackModel}:`, primaryErr);
        response = await this.ai.models.generateContent({
          model: fallbackModel,
          contents: prompt,
        });
        const resolvedModel = response?.modelVersion ? `${fallbackModel} (${response.modelVersion}) [fallback]` : `${fallbackModel} [fallback]`;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Strength insight generated using fallback model: ${resolvedModel}`);
      }

      return response?.text || 'Sessão de musculação registrada. Acompanhe sua evolução de volume e séries.';
    } catch (error) {
      console.error('[InsightService] Gemini Strength Generation Failed:', error);
      return previousData
        ? `Treino de ${currentData.muscleGroupsLabel}: volume de ${previousData.totalVolumeKg?.toFixed(0) ?? '?'} kg para ${currentData.totalVolumeKg?.toFixed(0) ?? '?'} kg em relação ao treino anterior do mesmo grupo. Continue progredindo!`
        : `Primeira sessão de ${currentData.muscleGroupsLabel} registrada. Volume total: ${currentData.totalVolumeKg?.toFixed(0) ?? 'não calculado'} kg com ${currentData.completedSets ?? 0} séries concluídas. Excelente início!`;
    }
  }

  /**
   * Gera insight de sessão enviando dados estruturados — sem linguagem médica no prompt.
   */
  private async generateSessionInsightFromGemini(current: any, previous: any | null): Promise<string> {
    try {
      const sportName = current.sportKey;
      const currentLoad = (current as any).load?.srpe ?? current.sessionalLoad;
      const previousLoad = previous ? ((previous as any).load?.srpe ?? previous.sessionalLoad) : null;

      // Payload estruturado — IA interpreta, não calcula
      const currentData = {
        sportKey: sportName,
        durationMinutes: Math.round(current.durationSeconds / 60),
        rpe: current.rpe,
        srpeLoad: currentLoad,
        metrics: current.metrics,
        notes: current.notes,
        period: new Date(current.startedAt).toLocaleDateString('pt-BR'),
      };

      const previousData = previous ? {
        durationMinutes: Math.round(previous.durationSeconds / 60),
        rpe: previous.rpe,
        srpeLoad: previousLoad,
        metrics: previous.metrics,
        notes: previous.notes,
        period: new Date(previous.startedAt).toLocaleDateString('pt-BR'),
      } : null;

      const sessionRules = AI_SYSTEM_RULES_V2.replace(
        '- Retorne estritamente um objeto JSON estruturado. Não adicione markdown ou textos antes/depois do JSON.',
        '- Retorne a interpretação em texto simples e direto, em um único parágrafo, sem formatação markdown ou JSON.'
      );

      const sportTipsInstruction = ['boxing', 'futevolei'].includes(sportName)
        ? `\n\nATENÇÃO ESPECIAL TÉCNICA: Como esta é uma sessão de ${sportName}, se as notas táticas contiverem alguma queixa ou dificuldade técnica (ex: "chapada ruim", "guarda baixa", etc), inclua de forma amigável no final da sua resposta 1 ou 2 dicas práticas e curtas sobre como melhorar ou ajustar o fundamento mencionado.`
        : '';

      const cyclingInstruction = sportName === 'cycling'
        ? `\n\nATENÇÃO ESPECIAL CICLISMO: No ciclismo, velocidade média maior é uma melhora (higher_is_better). Diferencie pedais de rua (road), indoor/spinning (indoor) e mountain bike (mountain_bike). Não confunda velocidade média (km/h) com pace (min/km).`
        : '';

      const jiujitsuInstruction = sportName === 'jiujitsu'
        ? `\n\nATENÇÃO ESPECIAL JIU-JITSU: Trate frequência e volume de rolas/treino como sinais de evolução. Nunca interprete submissões sofridas como fraqueza ou retrocesso — são parte essencial do aprendizado. Não compare gi com no-gi diretamente. NUNCA diga que o atleta está pronto para a próxima faixa ou graduação (isso é decisão exclusiva do professor).`
        : '';

      const fitdanceInstruction = sportName === 'fitdance'
        ? `\n\nATENÇÃO ESPECIAL FITDANCE: Considere o formato da aula (academy_class, home_video, masterclass_event, choreography_practice). Valorize constância, músicas dançadas (songsCount), densidade metabólica (kcalPerMinute, quando disponível) e domínio de coreografia (choreographyMastery de 1 a 5). Não penalize sessões sem dados de relógio.`
        : '';

      const prompt = `Você é um assistente de treino do aplicativo Pacelog.
        ${sessionRules}

        Você recebeu dados estruturados de duas sessões de ${sportName}. Interprete a evolução ou mudança entre elas.${sportTipsInstruction}${cyclingInstruction}${jiujitsuInstruction}${fitdanceInstruction}

        SESSÃO ATUAL (${currentData.period}):
        - Duração: ${currentData.durationMinutes} minutos
        - RPE: ${currentData.rpe}/10
        - Carga percebida (sRPE-TL): ${currentData.srpeLoad} AU
        - Métricas específicas: ${JSON.stringify(currentData.metrics)}
        ${currentData.notes ? `- Notas táticas do atleta: "${currentData.notes}"` : ''}

        ${previousData ? `SESSÃO ANTERIOR (${previousData.period}):
        - Duração: ${previousData.durationMinutes} minutos
        - RPE: ${previousData.rpe}/10
        - Carga percebida (sRPE-TL): ${previousData.srpeLoad} AU
        - Métricas específicas: ${JSON.stringify(previousData.metrics)}
        ${previousData.notes ? `- Notas táticas do atleta: "${previousData.notes}"` : ''}

        Compare as sessões. Destaque diferenças em carga percebida e métricas específicas da modalidade. Leve as notas táticas em consideração se houverem.` : `Esta é a primeira sessão registrada desta modalidade. Descreva o que os dados mostram sem comparar com histórico inexistente. Leve as notas táticas em consideração se houverem.`}

        Interpretação:`;

      if (!this.ai) {
        return previousData
          ? `Carga percebida: de ${previousData.srpeLoad} AU para ${currentLoad} AU em ${sportName}. Continue acompanhando suas métricas.`
          : `Primeira sessão de ${sportName} registrada. Carga percebida: ${currentLoad} AU. Continue registrando para construir histórico.`;
      }

      const model = getValidGeminiModel(env.GEMINI_MODEL);
      const fallbackModel = FALLBACK_GEMINI_MODEL;
      let response: any;
      try {
        response = await this.ai.models.generateContent({
          model,
          contents: prompt,
        });
        const resolvedModel = response?.modelVersion ? `${model} (${response.modelVersion})` : model;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Session insight (${sportName}) generated using primary model: ${resolvedModel}`);
      } catch (primaryErr) {
        console.warn(`[InsightService] Primary model ${model} failed, trying ${fallbackModel}:`, primaryErr);
        response = await this.ai.models.generateContent({
          model: fallbackModel,
          contents: prompt,
        });
        const resolvedModel = response?.modelVersion ? `${fallbackModel} (${response.modelVersion}) [fallback]` : `${fallbackModel} [fallback]`;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Session insight (${sportName}) generated using fallback model: ${resolvedModel}`);
      }

      return response?.text || 'Sessão finalizada. Continue acompanhando suas métricas de carga e desempenho.';
    } catch (error) {
      console.error('[InsightService] Gemini Session Generation Failed:', error);
      return 'Sessão registrada com sucesso. Acompanhe sua carga percebida nos próximos treinos.';
    }
  }

  private async generateDailyInsightFromGemini(userId: string): Promise<string> {
    try {
      const comparison = await progressService.getComparison(userId, 30);

      // Se o usuário ainda não possui treinos no período
      if (comparison.overall.currentSessions === 0) {
        return JSON.stringify({
          headline: 'Inicie sua jornada',
          summary: 'Você ainda não possui treinos registrados no período. Comece a registrar suas atividades para visualizar sua análise de evolução aqui.',
          topProgress: [],
          hasEvolution: false,
        });
      }

      // Se o usuário tem apenas 1 treino recente e nenhum esporte comparável
      if (comparison.overall.currentSessions === 1 && comparison.sports.length === 0) {
        return JSON.stringify({
          headline: 'Primeiro treino registrado!',
          summary: 'Excelente início! Continue registrando seus próximos treinos para que o PaceLog calcule suas métricas comparativas de evolução.',
          topProgress: [],
          hasEvolution: false,
        });
      }

      const aiContext = {
        period: comparison.period.label,
        overallConsistency: `${comparison.overall.consistencyPercent}% (baseline: ${comparison.overall.baselineConsistencyPercent}%)`,
        sports: comparison.sports.map(s => ({
          sportLabel: s.sportLabel,
          sessionsCount: `${s.sessions.current} vs ${s.sessions.baseline}`,
          primaryMetric: s.primaryMetric,
          evidence: s.evidence
        })),
        ranking: {
          mostImproved: comparison.ranking.mostImproved,
          mostConsistent: comparison.ranking.mostConsistent,
          mostEfficient: comparison.ranking.mostEfficient,
        },
        loadContext: comparison.loadContext
      };

      const prompt = `Você é o analista de evolução esportiva do PACELOG.
${AI_SYSTEM_RULES_V2}

## OBJETIVO PRINCIPAL
Sua única prioridade é identificar e explicar EVOLUÇÃO real do atleta no período.
Evolução = melhoria em uma métrica de desempenho (ex: pace, volume, distância, 1RM)
mantendo ou reduzindo a carga (sRPE-TL) necessária para atingi-la.
Consistência (frequência) é evolução secundária: treinar mais vezes que o período
anterior também conta como progresso, mesmo sem melhoria de métrica.

## O QUE NÃO É EVOLUÇÃO
- Carga mais alta sozinha, sem melhoria de métrica, NÃO é evolução.
- Volume maior sem melhoria de métrica é "aumento de volume", não "evolução".
- Se uma métrica melhorou mas a carga aumentou proporcionalmente mais, trate como
  "manutenção com maior esforço", não como evolução.

## REGRAS OBRIGATÓRIAS
1. Nunca use termos como "risco de lesão", "zona de perigo", "overtraining",
   "fadiga", "sobrecarga" ou qualquer linguagem médica/clínica.
2. Nunca faça diagnóstico, nunca recomende tratamento, nunca sugira ajuste de
   treino como se fosse prescrição.
3. Use SOMENTE os dados fornecidos abaixo. Não invente valores, datas, esportes
   ou relações de causa e efeito que não estejam explícitas nos dados.
4. Se os dados não permitirem identificar evolução clara em nenhum esporte,
   retorne "topProgress": [] e diga isso explicitamente no summary.
5. Toda métrica citada deve vir acompanhada do valor atual e do valor anterior
   (ou variação percentual), nunca uma afirmação de melhora sem os dois pontos.
6. Retorne ESTRITAMENTE um único objeto JSON válido. Sem markdown, sem \`\`\`json,
   sem texto antes ou depois do JSON.

## DADOS DISPONÍVEIS

Período analisado: ${aiContext.period}

Consistência geral:
${aiContext.overallConsistency}

Progresso por esporte (apenas modalidades com dados recentes):
${JSON.stringify(aiContext.sports, null, 2)}

Ranking calculado:
- Maior evolução (mostImproved): ${aiContext.ranking.mostImproved ?? 'Nenhum'}
- Maior consistência (mostConsistent): ${aiContext.ranking.mostConsistent ?? 'Nenhum'}
- Mais eficiente (mostEfficient): ${aiContext.ranking.mostEfficient ?? 'Nenhum'}

Contexto de carga (use apenas para qualificar se a evolução veio com mais ou
menos esforço; NUNCA trate isoladamente como evolução):
${JSON.stringify(aiContext.loadContext, null, 2)}

## FORMATO DE SAÍDA (JSON estrito)

{
  "headline": "string, máximo 60 caracteres, foco na maior evolução do período",
  "summary": "string, 2 a 4 frases, explica a evolução central usando valores concretos",
  "topProgress": [
    {
      "sportKey": "string, chave exata do esporte nos dados fornecidos",
      "metric": "string, nome da métrica que evoluiu",
      "previousValue": "string, valor anterior formatado",
      "currentValue": "string, valor atual formatado",
      "variation": "string, variação percentual ou absoluta",
      "loadNote": "string ou null, nota sobre carga apenas se relevante para qualificar a evolução",
      "description": "string, 1 a 2 frases explicando a evolução com os valores acima"
    }
  ],
  "hasEvolution": true ou false
}

Se não houver evolução identificável em nenhum esporte, retorne:
"topProgress": [] e "hasEvolution": false, com o summary explicando isso
de forma direta, sem inventar progresso.

Lembre-se: ${LOAD_DISCLAIMER}

Apenas o JSON. Nenhum texto antes ou depois.`;

      if (!this.ai) {
        return JSON.stringify({
          headline: 'Acompanhe sua evolução',
          summary: 'Continue registrando seus treinos para construir seu histórico de evolução.',
          topProgress: [],
          hasEvolution: false,
        });
      }

      const primaryModel = getValidGeminiModel(env.GEMINI_MODEL);
      const fallbackModel = FALLBACK_GEMINI_MODEL;
      let response: any;
      try {
        response = await this.ai.models.generateContent({
          model: primaryModel,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });
        const resolvedModel = response?.modelVersion ? `${primaryModel} (${response.modelVersion})` : primaryModel;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Daily insight generated using primary model: ${resolvedModel}`);
      } catch (primaryErr) {
        console.warn(`[InsightService] Primary model ${primaryModel} failed, trying fallback ${fallbackModel}:`, primaryErr);
        response = await this.ai.models.generateContent({
          model: fallbackModel,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });
        const resolvedModel = response?.modelVersion ? `${fallbackModel} (${response.modelVersion}) [fallback]` : `${fallbackModel} [fallback]`;
        this.lastModelUsed = resolvedModel;
        console.info(`[InsightService] Daily insight generated using fallback model: ${resolvedModel}`);
      }

      const responseText = (response?.text || '').trim();
      let parsedData: any;
      try {
        parsedData = JSON.parse(responseText);
      } catch {
        const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || responseText.match(/(\{[\s\S]*\})/);
        if (jsonMatch && jsonMatch[1]) {
          parsedData = JSON.parse(jsonMatch[1].trim());
        } else {
          throw new Error(`Failed to parse JSON from AI response: ${responseText.slice(0, 100)}`);
        }
      }
      aiProgressInsightSchema.parse(parsedData); // validador zod
      
      return JSON.stringify(parsedData);
    } catch (error) {
      console.error('[InsightService] Gemini Generation Failed:', error);
      return JSON.stringify({
        headline: 'Acompanhe sua evolução',
        summary: 'Continue registrando seus treinos para que o assistente analise seu progresso e evolução.',
        topProgress: [],
        hasEvolution: false,
      });
    }
  }

  private mapToDTO(insight: IInsight): AIInsightDTO {
    return {
      id: insight._id.toString(),
      userId: insight.userId,
      content: insight.content,
      type: insight.type as any,
      modelUsed: insight.modelUsed,
      createdAt: insight.createdAt,
      updatedAt: insight.updatedAt,
    };
  }
}

export const insightService = new InsightService();
