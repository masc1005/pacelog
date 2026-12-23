import React, { useState } from 'react';
import { useSettings } from '../../hooks/useSettings';
import { AddCustomSportModal } from './AddCustomSportModal';
import { SportMetricsConfigModal } from './SportMetricsConfigModal';
import {
  Plus,
  Sliders,
} from 'lucide-react';
import {
  VelocityBoxingIcon,
  VelocityCyclingIcon,
  VelocityFitDanceIcon,
  VelocityFootballIcon,
  VelocityFutevoleiIcon,
  VelocityJiuJitsuIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
  VelocitySwimmingIcon,
  VelocityTrophyIcon,
  type VelocityIconComponent,
} from '../brand/BrandIcons';
import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  resolveSportDomain,
  type AthleticDomainId,
  type UserSportDTO,
  type Gear,
} from '@pacelog/shared';
import { gearApi } from '../../services/gear.api';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';

const ICON_MAP: Record<string, VelocityIconComponent> = {
  Activity: VelocityRunningIcon,
  Flame: VelocityFootballIcon,
  Sun: VelocityFutevoleiIcon,
  Zap: VelocityBoxingIcon,
  Dumbbell: VelocityStrengthIcon,
  Waves: VelocitySwimmingIcon,
  Bike: VelocityCyclingIcon,
  Shield: VelocityJiuJitsuIcon,
  Trophy: VelocityTrophyIcon,
  Music: VelocityFitDanceIcon,
};

export const SportsConfigSection: React.FC = () => {
  const { userSports, updateSport } = useSettings();
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [selectedSportToConfig, setSelectedSportToConfig] = useState<UserSportDTO | null>(null);
  const [gear, setGear] = useState<Gear[]>([]);

  React.useEffect(() => {
    gearApi.getGear(false).then(setGear).catch(() => setGear([]));
  }, []);

  const gearCategoryBySport: Record<string, string[]> = {
    running: ['running_shoe'],
    cycling: ['bike'],
    boxing: ['boxing_gloves'],
    jiujitsu: ['jiujitsu_gi', 'rashguard'],
    fitdance: ['training_shoe', 'running_shoe'],
  };

  const handleToggleSport = async (sport: UserSportDTO) => {
    try {
      await updateSport(sport.sportKey, { isActive: !sport.isActive });
      invalidateFrontendRankingCache();
    } catch {
      // toast disparado pelo context
    }
  };

  const handleUpdateDomain = async (sport: UserSportDTO, domain: AthleticDomainId) => {
    try {
      await updateSport(sport.sportKey, { domain });
    } catch {
      // toast disparado pelo context
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-lg font-bold text-[#F1F5F9]">Esportes e Métricas</h2>
          <p className="font-sans text-xs text-[#94A3B8] mt-0.5">
            Ative ou arquive modalidades. Seus ramos e sinergias na Árvore de Talentos recalculam na hora sem apagar histórico.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddCustomModal(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#C8FF47] text-[#070B11] font-sans text-xs font-bold rounded-xl shadow-[0_4px_16px_rgba(200,255,71,0.18)] hover:bg-[#d4ff6b] transition-all shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Novo esporte</span>
        </button>
      </div>

      {/* Lista / Grid de Esportes em superfície tonal (#151E2C) sem estourar lateralmente */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {userSports.map((sport) => {
          const IconComponent = ICON_MAP[sport.icon] || VelocityRunningIcon;
          const domain = resolveSportDomain(sport.sportKey, sport.domain, sport.displayName);
          const compatibleGearCategories = gearCategoryBySport[sport.sportKey] ?? [];
          const compatibleGear =
            compatibleGearCategories.length > 0
              ? gear.filter((item) => compatibleGearCategories.includes(item.category))
              : [];

          return (
            <div
              key={sport.sportKey}
              className={`rounded-2xl bg-[#151E2C] p-3.5 transition-all flex flex-col gap-3 min-w-0 ${
                sport.isActive ? '' : 'opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${sport.color}1A`,
                      color: sport.color,
                    }}
                  >
                    <IconComponent className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
                        {sport.displayName}
                      </span>
                      {sport.isCustom && (
                        <span className="font-mono text-[9px] bg-[#0E1520] text-[#C8FF47] px-1.5 py-0.5 rounded-full shrink-0">
                          Custom
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#94A3B8] truncate">
                      {ATHLETIC_DOMAIN_META[domain].shortName} ·{' '}
                      {sport.metricsConfig?.filter((m) => m.visible).length || 0} métricas ativas
                    </span>
                  </div>
                </div>

                {sport.isCustom && (
                  <select
                    value={domain}
                    onChange={(event) => {
                      const selectedDomain = ATHLETIC_DOMAINS.find(
                        (domain) => domain === event.target.value
                      );
                      if (selectedDomain) void handleUpdateDomain(sport, selectedDomain);
                    }}
                    className="w-full min-w-0 bg-[#0E1520] border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-sans text-[#CBD5E1]"
                    aria-label={`Domínio atlético de ${sport.displayName}`}
                  >
                    {ATHLETIC_DOMAINS.map((domain) => (
                      <option key={domain} value={domain}>
                        {ATHLETIC_DOMAIN_META[domain].name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSportToConfig(sport)}
                    className="h-9 w-9 flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] bg-[#0E1520] hover:bg-[#1C2738] rounded-xl transition-colors cursor-pointer shrink-0"
                    title="Configurar campos e métricas"
                    aria-label={`Configurar métricas de ${sport.displayName}`}
                  >
                    <Sliders className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleSport(sport)}
                    className={`w-11 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
                      sport.isActive ? 'bg-[#C8FF47]' : 'bg-[#0E1520] border border-white/10'
                    }`}
                    aria-label={`Alternar esporte ${sport.displayName}`}
                    aria-pressed={sport.isActive}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        sport.isActive
                          ? 'bg-[#070B11] translate-x-5'
                          : 'bg-[#94A3B8] translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {compatibleGearCategories.length > 0 && (
                <select
                  value={sport.defaultGearId ?? ''}
                  onChange={(event) =>
                    updateSport(sport.sportKey, {
                      defaultGearId: event.target.value || null,
                    })
                  }
                  className="w-full min-w-0 bg-[#0E1520] border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-sans text-[#CBD5E1] truncate"
                  aria-label={`Equipamento padrão de ${sport.displayName}`}
                >
                  <option value="">Sem equipamento padrão</option>
                  {compatibleGear.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.model}
                    </option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
      </div>

      {showAddCustomModal && (
        <AddCustomSportModal onClose={() => setShowAddCustomModal(false)} />
      )}

      {selectedSportToConfig && (
        <SportMetricsConfigModal
          sport={selectedSportToConfig}
          onClose={() => setSelectedSportToConfig(null)}
        />
      )}
    </div>
  );
};
