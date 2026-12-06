import React, { useMemo, useState } from 'react';
import {
  ATHLETIC_DOMAIN_META,
  CONVERGENCE_ROUTES,
  listAllRouteSteps,
  type AthleticDomainId,
  type ConvergenceStateDTO,
  type DomainProgressDTO,
  type UpdateConvergencePreferencesInput,
} from '@pacelog/shared';
import { Check, Crown, Lock, Sparkles, Target, Zap } from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import { DomainDetailSheet } from './DomainDetailSheet';

interface ConvergenceTreeViewProps {
  convergence: ConvergenceStateDTO | undefined;
  onSavePreferences: (input: UpdateConvergencePreferencesInput) => Promise<unknown>;
}

export const ConvergenceTreeView: React.FC<ConvergenceTreeViewProps> = ({
  convergence,
  onSavePreferences,
}) => {
  const [selectedDomain, setSelectedDomain] = useState<DomainProgressDTO | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const routeSteps = useMemo(() => {
    if (!convergence) return [];
    return listAllRouteSteps(CONVERGENCE_ROUTES[convergence.routeId]);
  }, [convergence?.routeId]);

  if (!convergence) {
    return (
      <Card className="p-5 bg-[#0E1520] border-white/[0.06] rounded-2xl">
        <p className="font-sans text-sm font-semibold text-[#F1F5F9]">
          Não foi possível carregar sua rota de convergência.
        </p>
        <p className="font-sans text-xs text-[#94A3B8] mt-1">
          Atualize o ranking para recalcular os domínios ativos.
        </p>
      </Card>
    );
  }

  const route = CONVERGENCE_ROUTES[convergence.routeId];
  const currentStepIndex = Math.max(0, convergence.level - 1);
  const focusedSteps = routeSteps.slice(
    Math.max(0, currentStepIndex - 1),
    Math.min(routeSteps.length, currentStepIndex + 4)
  );
  const manualFocus = convergence.manualFocusDomains;
  const enabledDomains = convergence.domains.filter((domain) => domain.isEnabled);

  const save = async (input: UpdateConvergencePreferencesInput) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSavePreferences(input);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Não foi possível salvar as preferências.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const toggleFocus = (domain: AthleticDomainId) => {
    const next = manualFocus.includes(domain)
      ? manualFocus.filter((current) => current !== domain)
      : manualFocus.length < 2
        ? [...manualFocus, domain]
        : manualFocus;
    if (next !== manualFocus) {
      void save({ convergenceFocusDomains: next });
    }
  };

  const equipTitle = (id: string | null) => {
    void save({ equippedSynergyTitleId: id });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="relative overflow-hidden p-5 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-4">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at top right, ${convergence.accentColor}24, transparent 62%)`,
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase"
                style={{
                  color: convergence.accentColor,
                  backgroundColor: `${convergence.accentColor}18`,
                }}
              >
                Nv. {convergence.level} / {convergence.maxLevel}
              </span>
              <span className="rounded-full bg-[#151E2C] px-2.5 py-1 font-mono text-[10px] uppercase text-[#94A3B8]">
                {convergence.eraName}
              </span>
            </div>
            <h2
              className="font-sans text-2xl font-bold mt-2"
              style={{ color: convergence.accentColor }}
            >
              {convergence.classTitle}
            </h2>
            <p className="font-sans text-xs font-semibold text-[#CBD5E1] mt-1">
              {convergence.routeName}
            </p>
            <p className="font-sans text-xs text-[#94A3B8] mt-1 max-w-2xl">
              {convergence.routeTagline}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-[#151E2C] px-3 py-2 shrink-0">
            <Crown className="h-4 w-4" style={{ color: convergence.accentColor }} />
            <span className="font-mono text-[10px] uppercase text-[#CBD5E1]">
              {convergence.buildMode === 'polyathlete'
                ? `+${convergence.transcendenceBonusLevels} transcendência`
                : `${convergence.versatilityBonusPercent}% versatilidade`}
            </span>
          </div>
        </div>

        <div className="relative flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-sans text-xs text-[#94A3B8]">
              {convergence.nextClassTitle
                ? `Próximo: ${convergence.nextClassTitle}`
                : 'Rota concluída'}
            </span>
            <span className="font-mono text-[10px] text-[#CBD5E1]">
              {convergence.progressPercent}%
              {convergence.xpToNextConvergenceLevel > 0
                ? ` · +${convergence.xpToNextConvergenceLevel.toLocaleString('pt-BR')} XP`
                : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#151E2C] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${convergence.progressPercent}%`,
                backgroundColor: convergence.accentColor,
              }}
            />
          </div>
          {(convergence.balanceNotice || convergence.fastestNextStepHint) && (
            <p className="flex items-start gap-1.5 font-sans text-xs text-[#FBBF24] mt-1">
              <Zap className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              {convergence.balanceNotice ?? convergence.fastestNextStepHint?.summary}
            </p>
          )}
        </div>
      </Card>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
            Domínios ativos
          </h3>
          <span className="font-mono text-[10px] text-[#64748B]">
            {convergence.activeDomainsCount} de 4
          </span>
        </div>
        {enabledDomains.length === 0 ? (
          <Card className="p-4 bg-[#0E1520] border-white/[0.06] rounded-2xl">
            <p className="font-sans text-xs text-[#94A3B8]">
              Ative uma modalidade nas configurações para acompanhar seu domínio.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {enabledDomains.map((domain) => (
              <button
                key={domain.domain}
                type="button"
                onClick={() => setSelectedDomain(domain)}
                className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 text-left hover:bg-[#151E2C] transition-colors"
                aria-label={`Detalhes do domínio ${domain.name}, nível ${domain.level}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
                      {domain.name}
                    </p>
                    <p
                      className="font-sans text-sm font-bold mt-1 truncate"
                      style={{ color: domain.accentColor }}
                    >
                      Nv. {domain.level} · {domain.tierTitle}
                    </p>
                  </div>
                  {domain.isGuiding && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#C8FF47]/10 px-2 py-1 font-mono text-[9px] uppercase text-[#C8FF47] shrink-0">
                      <Target className="h-3 w-3" />
                      Guia
                    </span>
                  )}
                </div>
                <div className="h-1.5 rounded-full bg-[#151E2C] overflow-hidden mt-3">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${domain.progressPercent}%`,
                      backgroundColor: domain.accentColor,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="font-mono text-[10px] text-[#64748B]">
                    {domain.nextTierTitle ?? 'Ápice'}
                  </span>
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    {domain.progressPercent}%
                  </span>
                </div>
                {domain.isCappedByBalance && (
                  <p className="font-sans text-[10px] text-[#FBBF24] mt-2">
                    Teto suave: equilibre este domínio para liberar a rota.
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      <Card className="p-4 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
              Foco da build
            </h3>
            <p className="font-sans text-xs text-[#CBD5E1] mt-1">
              Automático segue seu XP recente; manual fixa até dois domínios-guia.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving || manualFocus.length === 0}
            onClick={() => void save({ convergenceFocusDomains: [] })}
            className={`rounded-lg px-2.5 py-1.5 font-mono text-[10px] uppercase disabled:opacity-40 ${
              manualFocus.length === 0
                ? 'bg-[#C8FF47]/15 text-[#C8FF47]'
                : 'bg-[#151E2C] text-[#94A3B8]'
            }`}
          >
            Automático
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {enabledDomains.map((domain) => {
            const selected = manualFocus.includes(domain.domain);
            return (
              <button
                key={domain.domain}
                type="button"
                disabled={isSaving || (!selected && manualFocus.length >= 2)}
                onClick={() => toggleFocus(domain.domain)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] disabled:opacity-40 ${
                  selected ? 'text-[#070B11]' : 'bg-[#151E2C] text-[#CBD5E1]'
                }`}
                style={
                  selected
                    ? { backgroundColor: ATHLETIC_DOMAIN_META[domain.domain].accentColor }
                    : undefined
                }
              >
                {selected && <Check className="h-3 w-3" />}
                {domain.shortName}
              </button>
            );
          })}
        </div>
        {saveError && (
          <p role="alert" className="font-sans text-xs text-[#FF6B4A]">
            {saveError}
          </p>
        )}
      </Card>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
            Rota de ascensão
          </h3>
          <span className="font-mono text-[10px] text-[#64748B]">
            Nv. 1 → {route.maxLevel}
          </span>
        </div>
        <Card className="p-2 bg-[#0E1520] border-white/[0.06] rounded-2xl">
          <div className="divide-y divide-white/[0.05]">
            {focusedSteps.map((step) => {
              const isCurrent = step.level === convergence.level;
              const isUnlocked = step.level <= convergence.level;
              return (
                <div
                  key={step.level}
                  className={`flex items-center justify-between gap-3 px-2.5 py-2.5 ${
                    isCurrent ? 'rounded-xl bg-[#151E2C]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isUnlocked ? (
                      <Check className="h-4 w-4 shrink-0" style={{ color: step.accentColor }} />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                    )}
                    <span className="font-mono text-[10px] text-[#94A3B8] shrink-0">
                      Nv. {step.level}
                    </span>
                    <span
                      className={`font-sans text-xs truncate ${
                        isCurrent ? 'font-bold text-[#F1F5F9]' : 'text-[#CBD5E1]'
                      }`}
                    >
                      {step.fullTitle}
                    </span>
                  </div>
                  {isCurrent && (
                    <span className="font-mono text-[9px] uppercase text-[#C8FF47] shrink-0">
                      Atual
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {route.bands.length > 1 && (
            <details className="mt-2 border-t border-white/[0.05]">
              <summary className="cursor-pointer list-none flex items-center justify-center gap-1.5 py-3 font-sans text-xs font-semibold text-[#CBD5E1]">
                <Sparkles className="h-3.5 w-3.5 text-[#C8FF47]" />
                Ver todas as Eras e classes
              </summary>
              <div className="flex flex-col gap-2 px-2 pb-2">
                {([1, 2, 3, 4, 5, 6] as const).map((era) => {
                  const bands = route.bands.filter((band) => band.era === era);
                  if (bands.length === 0) return null;
                  return (
                    <details key={era} open={era === convergence.era}>
                      <summary className="cursor-pointer rounded-lg bg-[#151E2C] px-3 py-2 font-mono text-[10px] text-[#CBD5E1]">
                        Era {era} · Nv. {bands[0].minLevel}–{bands[bands.length - 1].maxLevel}
                      </summary>
                      <div className="flex flex-col gap-1 px-2 py-2">
                        {bands.map((band) => (
                          <div
                            key={band.bandIndex}
                            className="flex items-center justify-between gap-2 font-sans text-[11px]"
                          >
                            <span className="text-[#CBD5E1]">{band.baseTitle}</span>
                            <span className="font-mono text-[9px] text-[#64748B]">
                              {band.minLevel}–{band.maxLevel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                  );
                })}
              </div>
            </details>
          )}
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] font-semibold">
            Títulos de sinergia
          </h3>
          <span className="font-mono text-[10px] text-[#64748B]">
            {convergence.synergyTitles.filter((title) => title.unlocked).length} desbloqueados
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {convergence.synergyTitles.map((title) => (
            <Card
              key={title.id}
              className="p-3.5 bg-[#0E1520] border-white/[0.06] rounded-2xl flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className={`font-sans text-xs font-bold ${
                      title.unlocked ? 'text-[#F1F5F9]' : 'text-[#64748B]'
                    }`}
                  >
                    {title.title}
                  </p>
                  <p className="font-sans text-[10px] text-[#94A3B8] mt-0.5">
                    {title.subtitle}
                  </p>
                </div>
                {title.unlocked ? (
                  <Sparkles
                    className="h-4 w-4 shrink-0"
                    style={{ color: title.accentColor }}
                  />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                )}
              </div>
              <div className="h-1 rounded-full bg-[#151E2C] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${title.progressPercent}%`,
                    backgroundColor: title.accentColor,
                  }}
                />
              </div>
              {title.unlocked && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    equipTitle(title.equipped ? null : title.id)
                  }
                  className={`self-start rounded-lg px-2.5 py-1 font-mono text-[9px] uppercase disabled:opacity-40 ${
                    title.equipped
                      ? 'bg-[#C8FF47]/15 text-[#C8FF47]'
                      : 'bg-[#151E2C] text-[#CBD5E1]'
                  }`}
                >
                  {title.equipped ? 'Equipado · remover' : 'Equipar título'}
                </button>
              )}
            </Card>
          ))}
        </div>
        {convergence.equippedSynergyTitle && (
          <p className="font-mono text-[10px] text-[#C8FF47]">
            Título equipado: {convergence.equippedSynergyTitle.title}
          </p>
        )}
      </section>

      <DomainDetailSheet domain={selectedDomain} onClose={() => setSelectedDomain(null)} />
    </div>
  );
};
