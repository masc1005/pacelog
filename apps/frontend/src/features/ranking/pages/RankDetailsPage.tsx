import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rankingApi } from '../../../services/ranking.api';
import { ArrowLeft, Flame, Shield, Target, Trophy } from 'lucide-react';
import { BASE_RANKING_MAX_LEVEL, RANK_UNIVERSE_LABELS } from '@pacelog/shared';
import type { RankingDetails } from '@pacelog/shared';
import { RankArchetypeEmblem } from '../components/RankArchetypeEmblem';
import { BossBestiarySection } from '../components/BossBestiarySection';
import { BossGateCard } from '../components/BossGateCard';
import { useRankingDetails } from '../hooks/useRankingDetails';

const LIME = '#C8FF47';

const numberFmt = new Intl.NumberFormat('pt-BR');

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 px-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
      {children}
    </h2>
  );
}

function ProgressBar({ percent, color = LIME }: { percent: number; color?: string }) {
  const safe = Math.max(0, Math.min(100, percent));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2738]">
      <div className="h-full rounded-full" style={{ width: `${safe}%`, backgroundColor: color }} />
    </div>
  );
}

function SummaryCard({ details }: { details: RankingDetails }) {
  const { summary } = details;
  const isMax = summary.nextTier === null;
  return (
    <section className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4">
      <div className="flex items-center gap-4">
        <RankArchetypeEmblem
          universe={summary.universe}
          level={summary.level}
          accentColor={summary.accentColor}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            {summary.level > BASE_RANKING_MAX_LEVEL
              ? `NV ${summary.level} · ASCENSÃO ★${summary.level - BASE_RANKING_MAX_LEVEL}`
              : `NV ${summary.level} / ${BASE_RANKING_MAX_LEVEL}`}{' '}
            · {RANK_UNIVERSE_LABELS[summary.universe]}
          </p>
          <h1 className="truncate text-xl font-bold text-white">{summary.title}</h1>
          {summary.routeName && (
            <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C8FF47]">
              Classe: {summary.routeName}
            </p>
          )}
          <p className="mt-0.5 text-xs text-slate-400">{summary.tagline}</p>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-2xl font-bold text-white">
            {numberFmt.format(summary.points)}
            <span className="ml-1 text-xs font-medium text-slate-400">pts</span>
          </span>
          <span className="font-mono text-xs text-slate-400">
            {isMax
              ? 'Patamar máximo'
              : summary.isPromotionLocked
                ? `⚔ Prova ativa · +${numberFmt.format(summary.bankedXp ?? 0)} XP no cofre`
                : `Faltam ${numberFmt.format(summary.pointsToNextTier)} pts`}
          </span>
        </div>
        <ProgressBar
          percent={isMax ? 100 : summary.progressPercent}
          color={summary.isPromotionLocked ? '#FF6B4A' : LIME}
        />
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#151E2C] px-3 py-2">
        <Shield className="h-4 w-4 text-[#34D399]" />
        <span className="text-xs text-slate-300">
          Escudo de inatividade:{' '}
          <span className="font-mono font-semibold text-white">{summary.inactivityShieldDaysLeft} dias</span>
        </span>
      </div>
    </section>
  );
}

function ConvergenceSection({ details }: { details: RankingDetails }) {
  const convergence = details.convergence;
  if (!convergence) return null;

  const activeDomains = convergence.domains.filter((domain) => domain.xp > 0 || domain.isEnabled);
  if (activeDomains.length === 0) return null;

  return (
    <section>
      <SectionTitle>Maestria por Domínio</SectionTitle>
      <div className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4">
        <div className="grid grid-cols-2 gap-2">
          {activeDomains.map((domain) => (
            <div key={domain.domain} className="rounded-xl bg-[#151E2C] px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <p className="font-mono text-[9px] uppercase text-slate-400 truncate">{domain.name}</p>
                <span className="font-mono text-[10px] font-bold text-[#C8FF47]">
                  Nv. {domain.level}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-semibold text-white">
                {domain.tierTitle}
              </p>
            </div>
          ))}
        </div>
        <Link
          to="/progress?tab=rank"
          className="mt-3 inline-flex text-xs font-semibold text-[#C8FF47]"
        >
          Voltar para Patamar
        </Link>
      </div>
    </section>
  );
}

function PillarsSection({ details }: { details: RankingDetails }) {
  return (
    <section>
      <SectionTitle>De Onde Vieram Seus Pontos</SectionTitle>
      <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.06] bg-[#0E1520]">
        {details.pillarsBreakdown.map((pillar) => (
          <li key={pillar.key} className="space-y-2 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-white">{pillar.label}</span>
              <span className="font-mono text-sm font-bold text-white">
                {numberFmt.format(pillar.points)} pts
                <span className="ml-2 text-xs font-medium text-slate-400">{pillar.sharePercent}%</span>
              </span>
            </div>
            <ProgressBar percent={pillar.sharePercent} />
            <p className="font-mono text-[11px] text-slate-300">{pillar.metricSummary}</p>
            <p className="text-xs leading-relaxed text-slate-400">{pillar.explanation}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HighlightsSection({ details }: { details: RankingDetails }) {
  const h = details.highlights;
  const items: Array<{ label: string; value: string }> = [
    { label: 'Total de Sessões Válidas', value: numberFmt.format(h.totalValidSessions) },
    { label: 'Maior Sequência Semanal', value: `${h.longestStreakWeeks} sem` },
    { label: 'Superações de Baseline', value: numberFmt.format(h.baselineBreakthroughsCount) },
    { label: 'Esporte que Mais Pontuou', value: h.topContributingSport?.sportName ?? '—' },
  ];
  return (
    <section>
      <SectionTitle>Fatos que Construíram Seu Nível</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl bg-[#0E1520] p-3">
            <p className="text-[11px] leading-tight text-slate-400">{item.label}</p>
            <p className="mt-1 truncate font-mono text-lg font-bold text-white">{item.value}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 px-1 font-mono text-[11px] text-slate-500">
        {h.activeWeeksCount} semanas ativas · {numberFmt.format(Math.round(h.totalLoadAu))} AU acumuladas
      </p>
    </section>
  );
}

function NextTierSection({ details }: { details: RankingDetails }) {
  const plan = details.nextTierPlan;
  if (plan.nextLevel === null) {
    return (
      <section>
        <SectionTitle>Como Chegar ao Próximo Patamar</SectionTitle>
        <div className="rounded-2xl border border-[#C8FF47]/20 bg-[#C8FF47]/[0.06] p-4">
          <div className="flex items-center gap-2 text-[#C8FF47]">
            <Trophy className="h-5 w-5" />
            <span className="text-sm font-bold">Você está no topo da escada.</span>
          </div>
          <p className="mt-2 text-xs text-slate-300">
            Patamar máximo alcançado. Mantenha a constância para preservar sua lenda.
          </p>
        </div>
      </section>
    );
  }
  return (
    <section>
      <SectionTitle>Como Chegar ao Próximo Patamar</SectionTitle>
      <div className="rounded-2xl border border-[#C8FF47]/20 bg-[#C8FF47]/[0.06] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400">
              Próximo · NV {plan.nextLevel}
            </p>
            <p className="truncate text-base font-bold text-white">{plan.nextTitle}</p>
          </div>
          <div className="text-right">
            {plan.pointsRemaining === 0 ? (
              <p className="font-mono text-xs font-bold text-[#FF6B4A]">
                XP 100% · Derrote o Guardião
              </p>
            ) : (
              <p className="font-mono text-lg font-bold text-[#C8FF47]">
                {numberFmt.format(plan.pointsRemaining)} pts
              </p>
            )}
            {plan.estimatedWeeksAtCurrentPace !== null && plan.pointsRemaining > 0 && (
              <p className="font-mono text-[11px] text-slate-300">~{plan.estimatedWeeksAtCurrentPace} semanas</p>
            )}
          </div>
        </div>
        <ul className="mt-3 space-y-2">
          {plan.actionableSteps.map((step, idx) => (
            <li key={`${idx}-${step}`} className="flex items-start gap-2 text-xs text-slate-200">
              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8FF47]" />
              <span>{step}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function SportsSection({ details }: { details: RankingDetails }) {
  const sports = details.sportContributions;
  return (
    <section>
      <SectionTitle>Contribuição por Esporte Ativo</SectionTitle>
      {sports.length === 0 ? (
        <div className="rounded-2xl bg-[#0E1520] p-4 text-center">
          <p className="text-sm text-slate-300">Nenhum esporte ativo selecionado.</p>
          <Link to="/settings?tab=sports" className="mt-2 inline-block text-xs font-semibold text-[#C8FF47]">
            Escolher esportes nas configurações
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.06] bg-[#0E1520]">
          {sports.map((sport) => (
            <li key={sport.sportSlug} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{sport.sportName}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    NV {sport.level} · {sport.title}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-white">{numberFmt.format(sport.points)} pts</p>
                  <p className="font-mono text-[11px] text-slate-400">{sport.shareOfOverallPercent}% do total</p>
                </div>
              </div>
              <ProgressBar percent={sport.shareOfOverallPercent} color={sport.accentColor} />
              <p className="font-mono text-[11px] text-slate-400">
                {sport.sessionsCount} sessões · {sport.baselineImprovementsCount} superações · última{' '}
                {formatShortDate(sport.lastSessionDate)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const TIMELINE_ICON: Record<string, string> = {
  session: 'Sessão',
  consistency_bonus: 'Consistência',
  progression_bonus: 'Evolução',
  talent_unlocked: 'Talento',
  tier_unlocked: 'Patamar',
};

function TimelineSection({ details }: { details: RankingDetails }) {
  const [tab, setTab] = useState<'recent' | 'milestones'>('recent');
  const recent = details.recentPointsTimeline.slice(0, 20);
  const milestones = details.unlockedMilestones;

  return (
    <section>
      <SectionTitle>Linha do Tempo de Conquistas &amp; Extrato de Pontos</SectionTitle>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#0E1520] p-1" role="tablist">
        {(
          [
            ['recent', 'Extrato Recente'],
            ['milestones', 'Patamares Conquistados'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
              tab === key ? 'bg-[#1C2738] text-white' : 'text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'recent' ? (
        recent.length === 0 ? (
          <p className="rounded-2xl bg-[#0E1520] p-4 text-center text-xs text-slate-400">
            Ainda sem eventos de pontuação.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.05] rounded-2xl border border-white/[0.06] bg-[#0E1520]">
            {recent.map((event) => (
              <li key={event.id} className="flex items-center gap-3 p-3">
                <span className="w-11 shrink-0 font-mono text-[11px] text-slate-400">
                  {formatShortDate(event.date)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{event.title}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {TIMELINE_ICON[event.type] ?? event.type} · {event.subtitle}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#34D399]">+{event.pointsAwarded} pts</span>
              </li>
            ))}
          </ul>
        )
      ) : milestones.length === 0 ? (
        <p className="rounded-2xl bg-[#0E1520] p-4 text-center text-xs text-slate-400">
          Nenhum patamar conquistado ainda.
        </p>
      ) : (
        <ol className="space-y-0 rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4">
          {milestones.map((m, idx) => (
            <li key={m.level} className="relative flex gap-3 pb-4 last:pb-0">
              {idx < milestones.length - 1 && (
                <span className="absolute left-[7px] top-4 h-full w-px bg-white/[0.08]" aria-hidden />
              )}
              <span
                className="relative mt-1 h-3.5 w-3.5 shrink-0 rounded-full"
                style={{ backgroundColor: m.accentColor }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  <span className="mr-1 font-mono text-xs text-slate-400">NV {m.level}</span>
                  {m.title}
                </p>
                <p className="font-mono text-[11px] text-slate-400">
                  {RANK_UNIVERSE_LABELS[m.universe]} · {numberFmt.format(m.minPoints)} pts · {formatShortDate(m.reachedAt)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function RankDetailsPage() {
  const { details, isLoading, error, refresh } = useRankingDetails();
  const [generatingBossId, setGeneratingBossId] = useState<string | null>(null);

  const handleGenerateBossNarrative = async (bossId: string) => {
    setGeneratingBossId(bossId);
    try {
      await rankingApi.generateBossDefeatNarrative(bossId);
      await refresh();
    } catch {
      // silencioso
    } finally {
      setGeneratingBossId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 pb-8 pt-4 font-sans">
      <div className="flex items-center justify-between">
        <Link
          to="/progress?tab=rank"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Rank
        </Link>
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          Auditoria do Patamar
        </span>
      </div>

      {isLoading && !details ? (
        <div className="rounded-2xl bg-[#0E1520] p-8 text-center text-sm text-slate-400">
          <Flame className="mx-auto mb-2 h-5 w-5 animate-pulse text-[#C8FF47]" />
          Carregando auditoria...
        </div>
      ) : error && !details ? (
        <div className="rounded-2xl bg-[#0E1520] p-6 text-center">
          <p className="text-sm text-[#FF6B4A]">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-3 rounded-xl bg-[#C8FF47] px-4 py-2 text-xs font-bold text-[#070B11]"
          >
            Tentar novamente
          </button>
        </div>
      ) : details ? (
        <>
          <SummaryCard details={details} />
          {(details.activeBoss ||
            details.bossStatus === 'DEFEATED' ||
            details.bossStatus === 'PENDING_SPAWN') && (
            <BossGateCard
              boss={details.activeBoss ?? null}
              bossStatus={details.bossStatus ?? (details.activeBoss ? 'ACTIVE' : undefined)}
              currentLevelDefeatedBoss={details.currentLevelDefeatedBoss ?? null}
              pendingSpawnReason={details.pendingSpawnReason ?? null}
              isPromotionLocked={Boolean(details.summary.isPromotionLocked)}
              routeId={details.convergence?.routeId ?? null}
            />
          )}
          <ConvergenceSection details={details} />
          <PillarsSection details={details} />
          <HighlightsSection details={details} />
          <NextTierSection details={details} />
          <SportsSection details={details} />
          <BossBestiarySection
            defeatedBosses={details.defeatedBosses ?? []}
            onGenerateNarrative={handleGenerateBossNarrative}
            generatingBossId={generatingBossId}
          />
          <TimelineSection details={details} />
        </>
      ) : null}
    </div>
  );
}
