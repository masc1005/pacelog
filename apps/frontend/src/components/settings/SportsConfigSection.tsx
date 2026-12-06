import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { useSettings } from '../../hooks/useSettings';
import { AddCustomSportModal } from './AddCustomSportModal';
import { SportMetricsConfigModal } from './SportMetricsConfigModal';
import { Plus, Sliders, Activity, Flame, Sun, Zap, Dumbbell, Waves, Bike, Shield, Trophy, Music } from 'lucide-react';
import type { UserSportDTO } from '@pacelog/shared';
import { gearApi } from '../../services/gear.api';
import type { Gear } from '@pacelog/shared';

const ICON_MAP: Record<string, any> = {
  Activity,
  Flame,
  Sun,
  Zap,
  Dumbbell,
  Waves,
  Bike,
  Shield,
  Trophy,
  Music,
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
    } catch {
      // toast disparado pelo context
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-sans text-lg font-bold text-[#F1F5F9] ">
            Esportes e Métricas
          </h2>
          <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
            Gerencie as modalidades ativas no seletor de treinos e personalize os campos coletados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddCustomModal(true)}
          className="flex items-center gap-1.5 py-2 px-3 bg-[#C8FF47] text-[#0E1520] font-mono text-xs uppercase font-bold tracking-wider rounded-lg shadow-[0_0_15px_rgba(212,246,132,0.3)] hover:opacity-90 transition-all"
        >
          <Plus className="w-4 h-4" />
          Adicionar Esporte
        </button>
      </div>

      {/* Grid de Esportes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {userSports.map((sport) => {
          const IconComponent = ICON_MAP[sport.icon] || Activity;
          return (
            <Card
              key={sport.sportKey}
              className={`p-4 bg-[#0D1C2D] border transition-all flex items-center justify-between gap-3 ${
                sport.isActive ? 'border-white/[0.06]' : 'border-white/[0.06]/50 opacity-60'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-lg border flex items-center justify-center"
                  style={{
                    backgroundColor: `${sport.color}15`,
                    borderColor: `${sport.color}40`,
                    color: sport.color,
                  }}
                >
                  <IconComponent className="w-5 h-5" />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-sans text-sm font-bold text-[#F1F5F9] ">
                      {sport.displayName}
                    </span>
                    {sport.isCustom && (
                      <span className="font-mono text-[9px] bg-[#0E1520] text-[#C8FF47] px-1.5 py-0.5 rounded border border-white/[0.06]">
                        Custom
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    {sport.metricsConfig?.filter((m) => m.visible).length || 0} métricas ativas
                  </span>
                  {(gearCategoryBySport[sport.sportKey] ?? []).length > 0 && (
                    <select
                      value={sport.defaultGearId ?? ''}
                      onChange={(event) =>
                        updateSport(sport.sportKey, {
                          defaultGearId: event.target.value || null,
                        })
                      }
                      className="mt-2 max-w-[190px] bg-[#0E1520] border border-white/[0.06] rounded px-2 py-1 text-[10px] font-mono text-[#CBD5E1]"
                      aria-label={`Equipamento padrão de ${sport.displayName}`}
                    >
                      <option value="">Sem equipamento padrão</option>
                      {gear
                        .filter((item) =>
                          (gearCategoryBySport[sport.sportKey] ?? []).includes(item.category)
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.model}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Botão de Configurar Métricas */}
                <button
                  type="button"
                  onClick={() => setSelectedSportToConfig(sport)}
                  className="p-2 text-[#94A3B8] hover:text-[#F1F5F9] bg-[#0E1520] hover:bg-[#1C2738] border border-white/[0.06] rounded-lg transition-colors"
                  title="Configurar campos e métricas"
                >
                  <Sliders className="w-4 h-4" />
                </button>

                {/* Toggle Ativo/Inativo */}
                <button
                  type="button"
                  onClick={() => handleToggleSport(sport)}
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                    sport.isActive ? 'bg-[#C8FF47]' : 'bg-[#0E1520] border border-white/[0.06]'
                  }`}
                  aria-label={`Alternar esporte ${sport.displayName}`}
                  aria-pressed={sport.isActive}
                >
                  <div
                    className={`w-5 h-5 rounded-full transition-transform ${
                      sport.isActive
                        ? 'bg-[#0E1520] translate-x-5'
                        : 'bg-[#F1F5F9] translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </Card>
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
