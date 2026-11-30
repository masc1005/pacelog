import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../hooks/useSettings';
import {
  User,
  Settings,
  LogOut,
  ChevronRight,
  Pencil,
  Check,
  Wrench,
  Sparkles,
  X,
} from 'lucide-react';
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

  return (
    <div className="flex flex-col gap-5 font-sans max-w-2xl mx-auto w-full min-w-0">
      {/* Header compacto */}
      <div className="flex items-center justify-between border-b border-[#1F2937] pb-3">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#D4E4FA] uppercase tracking-wide">
          Perfil
        </h1>
      </div>

      {/* 1. Card Limpo de Identidade do Atleta + Patente e Barra Compacta de Progresso */}
      <Card variant="watch" className="p-5 bg-[#0D1C2D] border-[#1F2937] flex flex-col gap-4 rounded-xl">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-14 h-14 rounded-full bg-[#161C24] border border-[#1F2937] flex items-center justify-center shrink-0">
              <User className="h-6 w-6 text-[#5CA9E6]" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-display text-lg sm:text-xl font-bold text-[#D4E4FA] uppercase truncate">
                {user?.name || 'Atleta'}
              </span>
              <span className="font-mono text-xs text-[#8F9380] truncate">{user?.email}</span>
            </div>
          </div>

          <RankingBadgePill compact />
        </div>

        {/* Barra compacta de progresso de Rank dentro do card de identidade */}
        {overallRank && (
          <Link
            to="/progress?tab=rank"
            className="flex flex-col gap-1.5 px-3 py-2.5 rounded-lg bg-[#161C24] border border-[#1F2937] hover:border-[#2D3B4E] transition-colors min-w-0"
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] min-w-0">
              <span className="text-[#C5C8B4] truncate">
                <strong style={{ color: overallRank.tier.accentColor }}>
                  NV {overallRank.tier.level} • {overallRank.tier.title}
                </strong>{' '}
                • {overallRank.points.toLocaleString('pt-BR')} pts
              </span>
              <span className="text-[#8F9380] shrink-0">
                {overallRank.nextTier
                  ? `Próx: NV ${overallRank.nextTier.level} (-${overallRank.pointsToNextTier.toLocaleString('pt-BR')} pts)`
                  : 'Patamar Máximo'}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#0B1117] overflow-hidden">
              <div
                style={{
                  width: `${overallRank.progressPercent}%`,
                  backgroundColor: overallRank.tier.accentColor,
                }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>
          </Link>
        )}

        {/* Faixa biométrica enxuta: Altura | Peso | Sexo/Idade */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#1F2937]">
          {/* Altura */}
          <div className="p-2.5 rounded-[4px] bg-[#161C24] border border-[#1F2937] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="profile-height-input"
                className="font-mono text-[9px] uppercase tracking-wider text-[#8F9380] truncate"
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
                  className="text-[#8F9380] hover:text-[#D4F684] transition-colors shrink-0"
                  title="Editar altura"
                  aria-label="Editar altura em cm"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>

            {!isEditingHeight ? (
              <span className="font-display text-sm sm:text-base font-bold text-[#D4E4FA] mt-1 truncate">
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
                  className="w-full min-w-0 bg-[#0D1C2D] border border-[#1F2937] focus:border-[#D4F684] text-[#D4E4FA] font-mono text-xs rounded px-1.5 py-0.5 outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={isSavingHeight}
                  className="p-1 bg-[#D4F684] text-[#051424] rounded hover:bg-[#bce65c] disabled:opacity-50 shrink-0"
                  title="Salvar altura"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingHeight(false)}
                  className="p-1 text-[#8F9380] hover:text-[#D4E4FA] shrink-0"
                  title="Cancelar"
                >
                  <X className="h-3 w-3" />
                </button>
              </form>
            )}
          </div>

          {/* Peso */}
          <div className="p-2.5 rounded-[4px] bg-[#161C24] border border-[#1F2937] flex flex-col justify-between min-w-0">
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#8F9380] truncate">
              Peso
            </span>
            <span className="font-display text-sm sm:text-base font-bold text-[#5CA9E6] mt-1 truncate">
              {weightKg !== null ? formatWeight(weightKg, 1) : '—'}
            </span>
          </div>

          {/* Sexo / Idade */}
          <div className="p-2.5 rounded-[4px] bg-[#161C24] border border-[#1F2937] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#8F9380] truncate">
                Sexo / Idade
              </span>
              <button
                type="button"
                onClick={() => {
                  setBioSexInput(biologicalSex);
                  setBirthDateInput(birthDate);
                  setIsEditingBioContext((prev) => !prev);
                }}
                className="text-[#8F9380] hover:text-[#D4F684] transition-colors shrink-0"
                aria-label="Editar sexo e data de nascimento"
              >
                <Pencil className="h-3 w-3" />
              </button>
            </div>
            <span className="font-display text-sm sm:text-base font-bold text-[#D4E4FA] mt-1 truncate">
              {bioSummary}
            </span>
          </div>
        </div>

        {/* Editor compacto de Sexo / Data de Nascimento quando acionado */}
        {isEditingBioContext && (
          <form
            onSubmit={handleSaveBioContext}
            className="p-3 rounded-[4px] bg-[#161C24] border border-[#D4F684]/40 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end"
          >
            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] uppercase text-[#8F9380]">
                Sexo Biológico
              </label>
              <select
                value={bioSexInput}
                onChange={(e) => setBioSexInput(e.target.value as 'male' | 'female' | '')}
                className="bg-[#0D1C2D] border border-[#1F2937] focus:border-[#D4F684] text-[#D4E4FA] font-mono text-xs rounded px-2 py-1.5 outline-none"
              >
                <option value="">Não informar</option>
                <option value="male">Masculino</option>
                <option value="female">Feminino</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] uppercase text-[#8F9380]">
                Data de Nascimento
              </label>
              <input
                type="date"
                value={birthDateInput}
                onChange={(e) => setBirthDateInput(e.target.value)}
                className="bg-[#0D1C2D] border border-[#1F2937] focus:border-[#D4F684] text-[#D4E4FA] font-mono text-xs rounded px-2 py-1.5 outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                disabled={isSavingBioContext}
                className="flex-1 py-1.5 px-3 bg-[#D4F684] text-[#051424] font-mono text-[10px] font-bold uppercase rounded hover:bg-[#bce65c] disabled:opacity-50"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setIsEditingBioContext(false)}
                className="py-1.5 px-2.5 bg-[#0D1C2D] border border-[#1F2937] text-[#8F9380] font-mono text-[10px] uppercase rounded hover:text-[#D4E4FA]"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Card>

      {/* 2. Lista Compacta de Atalhos: Equipamentos | Insights IA | Configurações */}
      <section className="flex flex-col gap-2">
        <h2 className="font-mono text-[10px] text-[#8F9380] uppercase tracking-widest px-0.5">
          Atalhos & Ajustes
        </h2>

        <Card className="flex flex-col bg-[#0D1C2D] border-[#1F2937] divide-y divide-[#1F2937] rounded-xl overflow-hidden">
          <Link
            to="/gear"
            className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#161C24] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-[4px] bg-[#D4F684]/10 border border-[#D4F684]/30 flex items-center justify-center text-[#D4F684] shrink-0">
                <Wrench className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-sans text-sm font-medium text-[#D4E4FA] truncate">
                  Equipamentos
                </span>
                <span className="font-mono text-[10px] text-[#8F9380] truncate">
                  Tênis, luvas, kimonos e desgaste acumulado
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8F9380] shrink-0" />
          </Link>

          <Link
            to="/progress/insights"
            className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#161C24] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-[4px] bg-[#A855F7]/10 border border-[#A855F7]/30 flex items-center justify-center text-[#A855F7] shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-sans text-sm font-medium text-[#D4E4FA] truncate">
                  Central de Insights IA
                </span>
                <span className="font-mono text-[10px] text-[#8F9380] truncate">
                  Histórico de análises táticas e recomendações
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8F9380] shrink-0" />
          </Link>

          <Link
            to="/settings"
            className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#161C24] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-[4px] bg-[#5CA9E6]/10 border border-[#5CA9E6]/30 flex items-center justify-center text-[#5CA9E6] shrink-0">
                <Settings className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-sans text-sm font-medium text-[#D4E4FA] truncate">
                  Configurações
                </span>
                <span className="font-mono text-[10px] text-[#8F9380] truncate">
                  Unidades, modalidades ativas, lembretes e backup
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8F9380] shrink-0" />
          </Link>
        </Card>
      </section>

      <div className="pt-2">
        <Button
          variant="secondary"
          className="w-full text-[#FFB4AB] border-[#FFB4AB]/20 hover:bg-[#FFB4AB]/10 hover:border-[#FFB4AB]"
          leftIcon={<LogOut className="h-4 w-4" />}
          onClick={signOut}
        >
          ENCERRAR SESSÃO
        </Button>
      </div>
    </div>
  );
};

export default ProfilePage;
