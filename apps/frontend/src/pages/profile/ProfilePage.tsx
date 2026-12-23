import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../hooks/useSettings';
import {
  LogOut,
  ChevronRight,
  Pencil,
  Check,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  VelocityAiIcon,
  VelocityDeviceIcon,
  VelocityGearIcon,
  VelocityProfileIcon,
  VelocityRunningIcon,
  VelocityShieldIcon,
} from '../../components/brand/BrandIcons';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import type { UserProfile } from '../../types/user.types';
import { RankingBadgePill } from '../../features/ranking/components/RankingBadgePill';
import { useRankingSummary } from '../../features/ranking/hooks/useRankingSummary';

function computeAgeYears(birthDate: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export const ProfilePage: React.FC = () => {
  const { user, signOut } = useAuth();
  const { formatWeight } = useSettings();
  const { success, error: toastError } = useToast();
  const { ranking } = useRankingSummary();

  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [biologicalSex, setBiologicalSex] = useState<'male' | 'female' | ''>('');
  const [birthDate, setBirthDate] = useState<string>('');

  const [isEditingHeight, setIsEditingHeight] = useState(false);
  const [heightInput, setHeightInput] = useState('');
  const [isSavingHeight, setIsSavingHeight] = useState(false);

  const [isEditingBioContext, setIsEditingBioContext] = useState(false);
  const [bioSexInput, setBioSexInput] = useState<'male' | 'female' | ''>('');
  const [birthDateInput, setBirthDateInput] = useState('');
  const [isSavingBioContext, setIsSavingBioContext] = useState(false);

  useEffect(() => {
    apiClient<{ profile: UserProfile }>('/api/profile')
      .then((payload) => {
        setWeightKg(payload.profile?.currentWeightKg ?? null);
        setHeightCm(payload.profile?.heightCm ?? null);
        setBiologicalSex(payload.profile?.biologicalSex ?? '');
        setBirthDate(payload.profile?.birthDate ?? '');
      })
      .catch(() => {
        setWeightKg(null);
        setHeightCm(null);
        setBiologicalSex('');
        setBirthDate('');
      });
  }, []);

  const handleSaveHeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(heightInput);
    if (!Number.isFinite(val) || val < 100 || val > 250) {
      toastError('Informe uma altura válida entre 100 e 250 cm.');
      return;
    }
    setIsSavingHeight(true);
    try {
      const res = await apiClient<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ heightCm: val }),
      });
      setHeightCm(res.profile?.heightCm ?? val);
      setIsEditingHeight(false);
      success('Altura atualizada com sucesso.');
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar altura.');
    } finally {
      setIsSavingHeight(false);
    }
  };

  const handleSaveBioContext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (birthDateInput && !/^\d{4}-\d{2}-\d{2}$/.test(birthDateInput)) {
      toastError('Informe a data de nascimento no formato válido.');
      return;
    }
    const payload: Record<string, any> = {};
    if (bioSexInput) payload.biologicalSex = bioSexInput;
    if (birthDateInput) payload.birthDate = birthDateInput;

    if (Object.keys(payload).length === 0) {
      setIsEditingBioContext(false);
      return;
    }

    setIsSavingBioContext(true);
    try {
      const res = await apiClient<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setBiologicalSex(res.profile?.biologicalSex ?? bioSexInput);
      setBirthDate(res.profile?.birthDate ?? birthDateInput);
      setIsEditingBioContext(false);
      success('Dados fisiológicos atualizados com sucesso.');
    } catch (err: any) {
      toastError(err?.message || 'Erro ao atualizar dados fisiológicos.');
    } finally {
      setIsSavingBioContext(false);
    }
  };

  const ageYears = computeAgeYears(birthDate);
  const sexLabel =
    biologicalSex === 'male' ? 'Masc' : biologicalSex === 'female' ? 'Fem' : null;
  const bioSummary =
    sexLabel && ageYears !== null
      ? `${sexLabel} • ${ageYears}a`
      : sexLabel
        ? sexLabel
        : ageYears !== null
          ? `${ageYears} anos`
          : 'Definir';

  const overallRank = ranking?.overall;

  const shortcutItems: Array<{
    to: string;
    label: string;
    description: string;
    icon: React.ElementType;
    iconColor: string;
    iconBg: string;
  }> = [
    {
      to: '/gear',
      label: 'Equipamentos',
      description: 'Tênis, luvas, kimonos e desgaste acumulado',
      icon: VelocityGearIcon,
      iconColor: '#C8FF47',
      iconBg: 'bg-[#C8FF47]/12',
    },
    {
      to: '/settings?tab=sports',
      label: 'Esportes Ativos',
      description: 'Modalidades habilitadas na agenda e no ranking',
      icon: VelocityRunningIcon,
      iconColor: '#34D399',
      iconBg: 'bg-[#34D399]/12',
    },
    {
      to: '/progress/insights',
      label: 'Insights IA',
      description: 'Histórico de análises táticas e recomendações',
      icon: VelocityAiIcon,
      iconColor: '#9B7BFF',
      iconBg: 'bg-[#9B7BFF]/15',
    },
    {
      to: '/settings?tab=privacy',
      label: 'Exportar Backup & Privacidade',
      description: ' Portabilidade de dados, segurança e conta',
      icon: VelocityShieldIcon,
      iconColor: '#94A3B8',
      iconBg: 'bg-[#151E2C]',
    },
    {
      to: '/settings?tab=pwa',
      label: 'Aparência & PWA',
      description: 'Unidades, instalação offline e preferências do app',
      icon: VelocityDeviceIcon,
      iconColor: '#94A3B8',
      iconBg: 'bg-[#151E2C]',
    },
  ];

  return (
    <div className="flex flex-col gap-5 font-sans max-w-2xl mx-auto w-full min-w-0">
      <div className="flex items-center justify-between">
        <h1 className="font-sans text-xl sm:text-2xl font-bold text-[#F1F5F9] tracking-tight">
          Perfil
        </h1>
      </div>

      {/* 1. Card de Identidade do Atleta + Selo de Rank e Barra de Progresso */}
      <Card className="p-5 bg-[#0E1520] border-white/[0.06] flex flex-col gap-4 rounded-2xl">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-full bg-[#151E2C] flex items-center justify-center shrink-0">
              <VelocityProfileIcon className="h-6 w-6" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-sans text-lg font-bold text-[#F1F5F9] truncate">
                {user?.name || 'Atleta'}
              </span>
              <span className="font-sans text-xs text-[#64748B] truncate">{user?.email}</span>
            </div>
          </div>

          <RankingBadgePill compact />
        </div>

        {/* Barra de progresso até o próximo patamar + acesso direto à auditoria do Rank */}
        {overallRank && (
          <div className="flex flex-col gap-2 px-3.5 py-3 rounded-xl bg-[#151E2C] min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs min-w-0">
              <Link
                to="/progress?tab=rank"
                className="font-sans font-semibold text-[#F1F5F9] hover:underline truncate"
              >
                <span
                  className="font-mono text-[11px] font-bold mr-1.5"
                  style={{ color: overallRank.tier.accentColor }}
                >
                  NV {overallRank.tier.level}
                </span>
                {overallRank.tier.title}
              </Link>
              <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
                {overallRank.nextTier
                  ? `Faltam ${overallRank.pointsToNextTier.toLocaleString('pt-BR')} pts`
                  : 'Topo alcançado'}
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-[#070B11] overflow-hidden">
              <div
                style={{
                  width: `${overallRank.progressPercent}%`,
                  backgroundColor: overallRank.tier.accentColor,
                }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-mono text-[10px] text-[#64748B]">
                {overallRank.points.toLocaleString('pt-BR')} pts acumulados
              </span>
              <Link
                to="/progress/rank/details"
                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#C8FF47] hover:underline"
              >
                <span>Auditoria do rank</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        )}

        {/* Faixa biométrica tonal: Altura (cm) | Peso (kg) | Idade / Sexo */}
        <div className="grid grid-cols-3 gap-2.5">
          {/* Altura */}
          <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="profile-height-input"
                className="font-sans text-[11px] text-[#94A3B8] truncate"
              >
                Altura
              </label>
              {!isEditingHeight && (
                <button
                  type="button"
                  onClick={() => {
                    setHeightInput(heightCm ? String(heightCm) : '');
                    setIsEditingHeight(true);
                  }}
                  className="text-[#64748B] hover:text-[#C8FF47] transition-colors shrink-0 cursor-pointer"
                  title="Editar altura"
                  aria-label="Editar altura em cm"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>

            {!isEditingHeight ? (
              <span className="font-mono text-sm sm:text-base font-bold text-[#F1F5F9] mt-1 truncate">
                {heightCm !== null ? `${heightCm} cm` : '—'}
              </span>
            ) : (
              <form onSubmit={handleSaveHeight} className="flex items-center gap-1 mt-1">
                <input
                  id="profile-height-input"
                  type="number"
                  step="0.5"
                  min={100}
                  max={250}
                  placeholder="178"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="w-full min-w-0 bg-[#0E1520] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-xs rounded-lg px-1.5 py-0.5 outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={isSavingHeight}
                  className="p-1 bg-[#C8FF47] text-[#070B11] rounded-md disabled:opacity-50 shrink-0 cursor-pointer"
                  title="Salvar altura"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingHeight(false)}
                  className="p-1 text-[#94A3B8] hover:text-[#F1F5F9] shrink-0 cursor-pointer"
                  title="Cancelar"
                >
                  <X className="h-3 w-3" />
                </button>
              </form>
            )}
          </div>

          {/* Peso */}
          <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between min-w-0">
            <span className="font-sans text-[11px] text-[#94A3B8] truncate">Peso</span>
            <span className="font-mono text-sm sm:text-base font-bold text-[#F1F5F9] mt-1 truncate">
              {weightKg !== null ? formatWeight(weightKg, 1) : '—'}
            </span>
          </div>

          {/* Idade / Sexo */}
          <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="font-sans text-[11px] text-[#94A3B8] truncate">Idade / Sexo</span>
              <button
                type="button"
                onClick={() => {
                  setBioSexInput(biologicalSex);
                  setBirthDateInput(birthDate);
                  setIsEditingBioContext((prev) => !prev);
                }}
                className="text-[#64748B] hover:text-[#C8FF47] transition-colors shrink-0 cursor-pointer"
                aria-label="Editar sexo e data de nascimento"
              >
                <Pencil className="h-3 w-3" />
              </button>
            </div>
            <span className="font-mono text-sm sm:text-base font-bold text-[#F1F5F9] mt-1 truncate">
              {bioSummary}
            </span>
          </div>
        </div>

        {isEditingBioContext && (
          <form
            onSubmit={handleSaveBioContext}
            className="p-3.5 rounded-xl bg-[#151E2C] grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
          >
            <div className="flex flex-col gap-1">
              <label className="font-sans text-xs text-[#94A3B8]">Sexo Biológico</label>
              <select
                value={bioSexInput}
                onChange={(e) => setBioSexInput(e.target.value as 'male' | 'female' | '')}
                className="bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-sans text-xs rounded-lg px-2.5 py-2 outline-none"
              >
                <option value="">Não informar</option>
                <option value="male">Masculino</option>
                <option value="female">Feminino</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-sans text-xs text-[#94A3B8]">Data de Nascimento</label>
              <input
                type="date"
                value={birthDateInput}
                onChange={(e) => setBirthDateInput(e.target.value)}
                className="bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] font-mono text-xs rounded-lg px-2.5 py-2 outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSavingBioContext}
                className="flex-1 py-2 px-3 bg-[#C8FF47] text-[#070B11] font-sans text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setIsEditingBioContext(false)}
                className="py-2 px-3 bg-[#0E1520] text-[#94A3B8] font-sans text-xs rounded-lg hover:text-[#F1F5F9] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Card>

      {/* 2. Lista Única com Divisórias Sutis (5 atalhos padronizados) */}
      <Card className="flex flex-col bg-[#0E1520] border-white/[0.06] divide-y divide-white/[0.05] rounded-2xl overflow-hidden p-0">
        {shortcutItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#151E2C] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0`}
                >
                  <Icon className="h-4 w-4" style={{ color: item.iconColor }} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-sans text-sm font-medium text-[#F1F5F9] truncate">
                    {item.label}
                  </span>
                  <span className="font-sans text-xs text-[#64748B] truncate">
                    {item.description.trim()}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
            </Link>
          );
        })}
      </Card>

      <div className="pt-1">
        <Button
          variant="secondary"
          className="w-full text-[#FF6B4A] hover:bg-[#FF6B4A]/10 border-[#FF6B4A]/20"
          leftIcon={<LogOut className="h-4 w-4" />}
          onClick={signOut}
        >
          Encerrar Sessão
        </Button>
      </div>
    </div>
  );
};

export default ProfilePage;
