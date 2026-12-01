import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { UnitSettingsSection } from '../../components/settings/UnitSettingsSection';
import { AppearanceSettingsSection } from '../../components/settings/AppearanceSettingsSection';
import { GoalsConsistencySection } from '../../components/settings/GoalsConsistencySection';
import { NotificationSettingsSection } from '../../components/settings/NotificationSettingsSection';
import { SportsConfigSection } from '../../components/settings/SportsConfigSection';
import { AccountSettingsSection } from '../../components/settings/AccountSettingsSection';
import { DataPrivacySection } from '../../components/settings/DataPrivacySection';
import { PwaUpdateSection } from '../../components/settings/PwaUpdateSection';
import {
  Ruler,
  Palette,
  Target,
  Bell,
  Activity,
  User,
  ShieldCheck,
  Smartphone,
  ChevronRight,
} from 'lucide-react';

type SettingsTab =
  | 'units'
  | 'appearance'
  | 'goals'
  | 'notifications'
  | 'sports'
  | 'account'
  | 'privacy'
  | 'pwa';

const VALID_SETTINGS_TABS = new Set<SettingsTab>([
  'units',
  'appearance',
  'goals',
  'notifications',
  'sports',
  'account',
  'privacy',
  'pwa',
]);

const TABS: {
  id: SettingsTab;
  label: string;
  shortLabel: string;
  icon: React.ElementType;
  category: string;
}[] = [
  { id: 'units', label: 'Unidades e Fuso', shortLabel: 'Unidades', icon: Ruler, category: 'Telemetria' },
  { id: 'appearance', label: 'Aparência e Idioma', shortLabel: 'Aparência', icon: Palette, category: 'Interface' },
  { id: 'goals', label: 'Metas e Consistência', shortLabel: 'Metas', icon: Target, category: 'Treino' },
  { id: 'notifications', label: 'Notificações e Lembretes', shortLabel: 'Notificações', icon: Bell, category: 'Treino' },
  { id: 'sports', label: 'Esportes Ativos', shortLabel: 'Esportes', icon: Activity, category: 'Treino' },
  { id: 'account', label: 'Conta e Segurança', shortLabel: 'Conta', icon: User, category: 'Geral' },
  { id: 'privacy', label: 'Backup & Privacidade', shortLabel: 'Backup', icon: ShieldCheck, category: 'Geral' },
  { id: 'pwa', label: 'Aparência & PWA', shortLabel: 'App PWA', icon: Smartphone, category: 'Geral' },
];

export const SettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as SettingsTab | null;
  const activeTab: SettingsTab =
    rawTab && VALID_SETTINGS_TABS.has(rawTab) ? rawTab : 'units';

  const handleSelectTab = (tab: SettingsTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'units') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="flex flex-col gap-5 max-w-6xl mx-auto w-full font-sans">
      <div className="flex flex-col gap-1">
        <h1 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] tracking-tight">
          Configurações
        </h1>
        <p className="font-sans text-xs text-[#94A3B8]">
          Unidades, esportes ativos, privacidade, backup e aplicativo PWA.
        </p>
      </div>

      {/* Navegação Mobile: Barra Horizontal Rolável */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-nowrap text-xs font-sans font-semibold transition-all shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#C8FF47] text-[#070B11]'
                  : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#151E2C] hover:text-[#F1F5F9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Layout Grid no Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="hidden lg:flex lg:col-span-4 flex-col gap-1 bg-[#0E1520] border border-white/[0.06] p-2 rounded-2xl lg:sticky lg:top-4">
          <div className="px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-[#64748B]">
            Preferências
          </div>
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center justify-between p-3 rounded-xl text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#151E2C] text-[#F1F5F9]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C]/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                      isActive ? 'bg-[#C8FF47]/15 text-[#C8FF47]' : 'bg-[#070B11] text-[#64748B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-sans text-xs font-semibold">{tab.label}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">{tab.category}</span>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 ${isActive ? 'text-[#C8FF47]' : 'text-[#64748B]/50'}`}
                />
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 bg-[#0E1520] border border-white/[0.06] p-4 sm:p-6 rounded-2xl">
          {activeTab === 'units' && <UnitSettingsSection />}
          {activeTab === 'appearance' && <AppearanceSettingsSection />}
          {activeTab === 'goals' && <GoalsConsistencySection />}
          {activeTab === 'notifications' && <NotificationSettingsSection />}
          {activeTab === 'sports' && <SportsConfigSection />}
          {activeTab === 'account' && <AccountSettingsSection />}
          {activeTab === 'privacy' && <DataPrivacySection />}
          {activeTab === 'pwa' && <PwaUpdateSection />}
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
