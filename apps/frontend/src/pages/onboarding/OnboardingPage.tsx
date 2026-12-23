import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  INJURY_REGIONS,
  PRIMARY_GOALS,
  PRIMARY_GOAL_LABELS,
  SPORT_EXPERIENCE_LABELS,
  SPORT_EXPERIENCE_LEVELS,
  resolveSportDomain,
  type AthleticDomainId,
  type AIScheduleActivityPreference,
  type BiologicalSex,
  type CompleteOnboardingPayload,
  type ConvergenceStateDTO,
  type InjuryRegion,
  type InjurySide,
  type OnboardingInitialInjuryInput,
  type PrimaryAthleteGoal,
  type SportExperienceLevel,
  type SportKey,
  type TalentTreeDTO,
} from '@pacelog/shared';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  User,
  X,
} from 'lucide-react';
import {
  VELOCITY_SPORT_ICONS,
  VelocityAiIcon,
  VelocityTargetIcon,
  type VelocityIconComponent,
} from '../../components/brand/BrandIcons';
import { Button } from '../../components/ui/Button';
import { AIScheduleBuilderModal } from '../../components/schedule/AIScheduleBuilderModal';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { cacheUser, useAuth } from '../../contexts/AuthContext';
import { invalidateFrontendRankingCache } from '../../features/ranking/hooks/useRankingSummary';
import { TalentTreeView } from '../../features/ranking/components/TalentTreeView';
import {
  BuildPreviewCard,
  buildInitialClientTalentTree,
} from '../../features/onboarding/components/BuildPreviewCard';
import { ConvergencePreviewCard } from '../../features/onboarding/components/ConvergencePreviewCard';

const ORDERED_ONBOARDING_SPORTS: SportKey[] = [
  'strength',
  'running',
  'boxing',
  'jiujitsu',
  'cycling',
  'swimming',
  'football',
  'futevolei',
  'fitdance',
];

const ONBOARDING_SPORTS_BY_DOMAIN = ATHLETIC_DOMAINS.map((domain) => ({
  domain,
  sports: ORDERED_ONBOARDING_SPORTS.filter((sportKey) => resolveSportDomain(sportKey) === domain),
}));

const SPORT_UI_META: Record<
  SportKey,
  { name: string; color: string; icon: VelocityIconComponent; desc: string; defaultMinutes: number }
> = {
  strength: {
    name: 'Musculação',
    color: '#9B7BFF',
    icon: VELOCITY_SPORT_ICONS.strength,
    desc: 'Séries, progressão de carga e hipertrofia',
    defaultMinutes: 50,
  },
  running: {
    name: 'Corrida',
    color: '#34D399',
    icon: VELOCITY_SPORT_ICONS.running,
    desc: 'Rua, esteira, trilha e evolução de pace',
    defaultMinutes: 45,
  },
  boxing: {
    name: 'Boxe',
    color: '#FF6B4A',
    icon: VELOCITY_SPORT_ICONS.boxing,
    desc: 'Rounds, saco, manopla e sparring',
    defaultMinutes: 60,
  },
  jiujitsu: {
    name: 'Jiu-Jitsu',
    color: '#F59E0B',
    icon: VELOCITY_SPORT_ICONS.jiujitsu,
    desc: 'Kimono, No-Gi, rolas e repertório técnico',
    defaultMinutes: 60,
  },
  cycling: {
    name: 'Ciclismo',
    color: '#10B981',
    icon: VELOCITY_SPORT_ICONS.cycling,
    desc: 'Estrada, indoor, MTB e endurance',
    defaultMinutes: 60,
  },
  swimming: {
    name: 'Natação',
    color: '#38BDF8',
    icon: VELOCITY_SPORT_ICONS.swimming,
    desc: 'Piscina, águas abertas e SWOLF',
    defaultMinutes: 45,
  },
  football: {
    name: 'Futebol',
    color: '#C8FF47',
    icon: VELOCITY_SPORT_ICONS.football,
    desc: 'Campo, society, futsal e intensidade',
    defaultMinutes: 60,
  },
  futevolei: {
    name: 'Futevôlei',
    color: '#F59E0B',
    icon: VELOCITY_SPORT_ICONS.futevolei,
    desc: 'Areia, sets, shark attack e recepção',
    defaultMinutes: 60,
  },
  fitdance: {
    name: 'FitDance',
    color: '#A78BFA',
    icon: VELOCITY_SPORT_ICONS.fitdance,
    desc: 'Coreografias, cardio-ritmo e aulões',
    defaultMinutes: 50,
  },
};

const INJURY_REGION_LABELS: Record<InjuryRegion, string> = {
  ombro: 'Ombro',
  cotovelo: 'Cotovelo',
  punho: 'Punho',
  lombar: 'Lombar',
  quadril: 'Quadril',
  joelho: 'Joelho',
  tornozelo: 'Tornozelo',
  panturrilha: 'Panturrilha',
  posterior_de_coxa: 'Posterior de coxa',
  quadriceps: 'Quadríceps',
  peitoral: 'Peitoral',
  costas_dorsal: 'Costas / Dorsal',
  trapezio: 'Trapézio',
  cervical: 'Cervical',
};

const INJURY_SIDE_LABELS: Record<InjurySide, string> = {
  left: 'Esq.',
  right: 'Dir.',
  bilateral: 'Ambos',
  center: 'Central',
};

const STEP_TITLES = [
  'Calibração Biométrica',
  'Suas Modalidades',
  'Objetivo & Ritmo',
  'Radar Articular',
  'Sua Árvore de Talentos',
] as const;

function calculateAgeFromIsoDate(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) {
    age -= 1;
  }
  return age >= 10 && age <= 110 ? age : null;
}

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const { loadUserSports } = useSettings();
  const { user } = useAuth();

  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);

  // Passo 1 — Biometria & Identidade
  const [name, setName] = useState<string>(user?.name ?? '');
  const [heightCm, setHeightCm] = useState<string>('');
  const [weightKg, setWeightKg] = useState<string>('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | ''>('');
  const [birthDate, setBirthDate] = useState<string>('');

  // Passo 2 — Modalidades & Experiência opcional
  const [selectedSports, setSelectedSports] = useState<SportKey[]>([]);
  const [sportLevels, setSportLevels] = useState<Partial<Record<SportKey, SportExperienceLevel>>>(
    {}
  );
  const [convergenceFocusDomains, setConvergenceFocusDomains] = useState<AthleticDomainId[]>([]);

  // Passo 3 — Objetivo Principal & Ritmo Semanal
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryAthleteGoal>('hybrid_athlete');
  const [weeklySessionGoal, setWeeklySessionGoal] = useState<number>(4);

  // Passo 4 — Radar de Dores ou Lesões
  const [wantsInjuryReport, setWantsInjuryReport] = useState<boolean>(false);
  const [injuries, setInjuries] = useState<OnboardingInitialInjuryInput[]>([]);

  // Passo 5 — Revelação da Árvore + Modal de Agenda IA
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [forgedTree, setForgedTree] = useState<TalentTreeDTO | null>(null);
  const [forgedConvergence, setForgedConvergence] = useState<ConvergenceStateDTO | null>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState<boolean>(false);

  // Leitura biométrica em tempo real no Passo 1
  const liveBiometrics = useMemo(() => {
    const h = Number(heightCm);
    const w = Number(weightKg);
    const validH = Number.isFinite(h) && h >= 100 && h <= 250;
    const validW = Number.isFinite(w) && w >= 20 && w <= 350;
    const bmi = validH && validW ? w / Math.pow(h / 100, 2) : null;
    const age = calculateAgeFromIsoDate(birthDate);
    return { bmi, age };
  }, [heightCm, weightKg, birthDate]);

  const toggleSport = (key: SportKey) => {
    if (selectedSports.includes(key)) {
      const domain = resolveSportDomain(key);
      const hasAnotherSportInDomain = selectedSports.some(
        (sport) => sport !== key && resolveSportDomain(sport) === domain
      );
      if (!hasAnotherSportInDomain) {
        setConvergenceFocusDomains((previous) => previous.filter((item) => item !== domain));
      }
    }
    setSelectedSports((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]
    );
  };

  const setExperienceForSport = (key: SportKey, lvl: SportExperienceLevel) => {
    setSportLevels((prev) => ({
      ...prev,
      [key]: prev[key] === lvl ? undefined : lvl,
    }));
  };

  const toggleConvergenceFocus = (domain: AthleticDomainId) => {
    setConvergenceFocusDomains((previous) => {
      if (previous.includes(domain)) return previous.filter((item) => item !== domain);
      if (previous.length >= 2) return previous;
      return [...previous, domain];
    });
  };

  const toggleInjuryRegion = (region: InjuryRegion) => {
    setInjuries((prev) => {
      const exists = prev.find((i) => i.region === region);
      if (exists) {
        return prev.filter((i) => i.region !== region);
      }
      if (prev.length >= 6) {
        toastError('Selecione até 6 regiões principais.');
        return prev;
      }
      const defaultSide: InjurySide =
        region === 'lombar' ||
        region === 'cervical' ||
        region === 'peitoral' ||
        region === 'costas_dorsal'
          ? 'center'
          : 'right';
      return [
        ...prev,
        {
          region,
          side: defaultSide,
          severity: 4,
          category: 'joint_discomfort',
        },
      ];
    });
  };

  const updateInjuryItem = (
    region: InjuryRegion,
    patch: Partial<Pick<OnboardingInitialInjuryInput, 'side' | 'severity'>>
  ) => {
    setInjuries((prev) =>
      prev.map((item) => (item.region === region ? { ...item, ...patch } : item))
    );
  };

  const handleAdvanceStep1 = () => {
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toastError('Informe seu nome ou apelido (mínimo 2 letras).');
      return;
    }
    if (heightCm) {
      const h = Number(heightCm);
      if (!Number.isFinite(h) || h < 100 || h > 250) {
        toastError('Altura deve estar entre 100 e 250 cm.');
        return;
      }
    }
    if (weightKg) {
      const w = Number(weightKg);
      if (!Number.isFinite(w) || w < 20 || w > 350) {
        toastError('Peso deve estar entre 20 e 350 kg.');
        return;
      }
    }
    setStep(1);
  };

  const handleSubmitOnboarding = async (overrideInjuries?: OnboardingInitialInjuryInput[]) => {
    if (selectedSports.length === 0) {
      toastError('Selecione pelo menos 1 modalidade.');
      setStep(1);
      return;
    }

    setIsSubmitting(true);
    const trimmedName = name.trim() || user?.name || 'Atleta';
    const cleanExperience: Partial<Record<SportKey, SportExperienceLevel>> = {};
    for (const s of selectedSports) {
      const lvl = sportLevels[s];
      if (lvl) cleanExperience[s] = lvl;
    }

    const finalInjuries = overrideInjuries ?? (wantsInjuryReport ? injuries : []);
    const activeDomains = new Set(selectedSports.map((sport) => resolveSportDomain(sport)));
    const validFocusDomains = convergenceFocusDomains.filter((domain) => activeDomains.has(domain));

    const payload: CompleteOnboardingPayload = {
      name: trimmedName,
      activeSports: selectedSports,
      primarySportKey: selectedSports[0],
      weeklySessionGoal,
      unitSystem: 'metric',
      primaryGoal,
      ...(validFocusDomains.length > 0 ? { convergenceFocusDomains: validFocusDomains } : {}),
      ...(Object.keys(cleanExperience).length > 0
        ? { sportExperienceLevels: cleanExperience as Record<SportKey, SportExperienceLevel> }
        : {}),
      ...(finalInjuries.length > 0 ? { initialInjuries: finalInjuries } : {}),
    };

    const parsedH = Number(heightCm);
    if (heightCm && Number.isFinite(parsedH) && parsedH >= 100 && parsedH <= 250) {
      payload.heightCm = parsedH;
    }
    const parsedW = Number(weightKg);
    if (weightKg && Number.isFinite(parsedW) && parsedW >= 20 && parsedW <= 350) {
      payload.currentWeightKg = parsedW;
    }
    if (biologicalSex) {
      payload.biologicalSex = biologicalSex;
    }
    if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      payload.birthDate = birthDate;
    }

    try {
      const res = await apiClient<{
        profile?: unknown;
        talentTree?: TalentTreeDTO;
        ranking?: { convergence?: ConvergenceStateDTO };
      }>(
        '/api/profile/onboarding',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      if (user && trimmedName !== user.name) {
        cacheUser({ ...user, name: trimmedName });
      }

      await loadUserSports().catch(() => {});
      invalidateFrontendRankingCache();

      setForgedTree(res?.talentTree ?? buildInitialClientTalentTree(selectedSports));
      setForgedConvergence(res?.ranking?.convergence ?? null);
      setStep(4);
      success('Árvore de Talentos forjada com sucesso!');
    } catch (err: any) {
      toastError(err?.message || 'Não foi possível concluir a calibração inicial.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Pré-configuração inteligente para o gerador de Agenda IA no Passo 5
  const prefilledScheduleActivities = useMemo(() => {
    const map: Record<string, AIScheduleActivityPreference> = {};
    if (selectedSports.length === 0) return map;

    const count = selectedSports.length;
    const basePerSport = Math.max(1, Math.floor(weeklySessionGoal / count));
    let remainder = Math.max(0, weeklySessionGoal - basePerSport * count);

    selectedSports.forEach((sportKey) => {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      map[sportKey] = {
        sportKey,
        sessionsPerWeek: Math.min(7, basePerSport + extra),
        fixedWeekdays: [],
        targetDurationMinutes: SPORT_UI_META[sportKey].defaultMinutes,
      };
    });

    return map;
  }, [selectedSports, weeklySessionGoal]);

  const prefilledScheduleNotes = useMemo(() => {
    const parts: string[] = [];
    parts.push(`Foco: ${PRIMARY_GOAL_LABELS[primaryGoal].label}`);

    const expEntries = selectedSports
      .filter((s) => sportLevels[s])
      .map((s) => `${SPORT_UI_META[s].name} (${SPORT_EXPERIENCE_LABELS[sportLevels[s]!]})`);
    if (expEntries.length > 0) {
      parts.push(`Nível: ${expEntries.join(', ')}`);
    }

    if (wantsInjuryReport && injuries.length > 0) {
      const injText = injuries
        .map(
          (i) =>
            `${INJURY_REGION_LABELS[i.region]} ${INJURY_SIDE_LABELS[i.side]} (${i.severity}/10)`
        )
        .join(', ');
      parts.push(`Proteger: ${injText}`);
    }

    return parts.join(' • ').slice(0, 200);
  }, [primaryGoal, selectedSports, sportLevels, wantsInjuryReport, injuries]);

  const handleGoHome = () => {
    navigate('/', { replace: true });
  };

  const progressPercent = ((step + 1) / 5) * 100;

  return (
    <div className="min-h-dvh w-full bg-[#070B11] text-[#F1F5F9] flex flex-col font-sans relative overflow-x-hidden">
      {/* Barra de progresso fina no topo */}
      <div className="sticky top-0 z-30 bg-[#070B11]/95 backdrop-blur-md border-b border-white/[0.06] pt-[env(safe-area-inset-top,0px)]">
        <div className="h-1 w-full bg-[#151E2C] overflow-hidden">
          <div
            className="h-full bg-velocity-gradient transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="max-w-xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {step > 0 && step < 4 && (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev > 0 ? ((prev - 1) as 0 | 1 | 2 | 3) : 0))}
                aria-label="Voltar passo anterior"
                className="p-1.5 -ml-1.5 rounded-xl text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151E2C] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#C8FF47]">
              PACELOG
            </span>
            <span className="text-[#475569]">•</span>
            <span className="font-sans text-xs font-medium text-[#94A3B8] truncate">
              {STEP_TITLES[step]}
            </span>
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#94A3B8] shrink-0">
            0{step + 1} / 05
          </span>
        </div>
      </div>

      {/* Conteúdo central por passo */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom,0px))] flex flex-col justify-between gap-6">
        {/* ============================================================
            PASSO 1 — CALIBRAÇÃO BIOMÉTRICA (IDENTIDADE)
           ============================================================ */}
        {step === 0 && (
          <div className="flex flex-col gap-5">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#94A3B8]">
                Passo 1 • Identidade Fisiológica
              </span>
              <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight mt-1">
                Calibração Biométrica
              </h1>
              <p className="font-sans text-sm text-[#94A3B8] mt-1">
                Calibra desde o dia 1 sua prontidão diária, estimativa metabólica e Avaliação 5
                Poses.
              </p>
            </div>

            <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 sm:p-5 flex flex-col gap-4">
              {/* Nome / Apelido */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboarding-name"
                  className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5"
                >
                  <User className="h-3.5 w-3.5 text-[#94A3B8]" />
                  Como prefere ser chamado?
                </label>
                <input
                  id="onboarding-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Leo"
                  maxLength={80}
                  className="input-precision w-full rounded-xl px-3.5 py-3 text-base font-sans text-[#F1F5F9]"
                />
              </div>

              {/* Altura + Peso em JetBrains Mono grande */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="onboarding-height"
                    className="font-sans text-xs font-medium text-[#CBD5E1]"
                  >
                    Altura <span className="font-mono text-[11px] text-[#64748B]">(cm)</span>
                  </label>
                  <input
                    id="onboarding-height"
                    type="number"
                    inputMode="decimal"
                    min={100}
                    max={250}
                    step="0.5"
                    placeholder="175"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="input-precision w-full rounded-xl px-3.5 py-3 font-mono text-lg font-bold text-[#F1F5F9]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="onboarding-weight"
                    className="font-sans text-xs font-medium text-[#CBD5E1]"
                  >
                    Peso Atual <span className="font-mono text-[11px] text-[#64748B]">(kg)</span>
                  </label>
                  <input
                    id="onboarding-weight"
                    type="number"
                    inputMode="decimal"
                    min={20}
                    max={350}
                    step="0.1"
                    placeholder="78.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="input-precision w-full rounded-xl px-3.5 py-3 font-mono text-lg font-bold text-[#F1F5F9]"
                  />
                </div>
              </div>

              {/* Sexo Biológico */}
              <div className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-medium text-[#CBD5E1]">
                  Sexo Biológico
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { value: 'male', label: 'Masculino' },
                      { value: 'female', label: 'Feminino' },
                    ] as const
                  ).map((opt) => {
                    const active = biologicalSex === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setBiologicalSex((prev) => (prev === opt.value ? '' : opt.value))
                        }
                        className={`py-2.5 px-3 rounded-xl font-sans text-sm font-medium border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#1C2738] border-[#C8FF47]/60 text-[#F1F5F9]'
                            : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Data de Nascimento */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboarding-birthdate"
                  className="font-sans text-xs font-medium text-[#CBD5E1]"
                >
                  Data de Nascimento
                </label>
                <input
                  id="onboarding-birthdate"
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="input-precision w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-[#F1F5F9]"
                />
              </div>

              {/* Telemetria instantânea */}
              {(liveBiometrics.bmi !== null || liveBiometrics.age !== null) && (
                <div className="rounded-xl bg-[#151E2C] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                    Leitura Base
                  </span>
                  <div className="flex items-center gap-3 font-mono text-xs font-bold text-[#C8FF47]">
                    {liveBiometrics.bmi !== null && (
                      <span>IMC {liveBiometrics.bmi.toFixed(1)}</span>
                    )}
                    {liveBiometrics.age !== null && <span>{liveBiometrics.age} anos</span>}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="lg"
              onClick={handleAdvanceStep1}
              rightIcon={<ChevronRight className="h-4 w-4" />}
              className="w-full justify-center"
            >
              Escolher Modalidades
            </Button>
          </div>
        )}

        {/* ============================================================
            PASSO 2 — ESCOLHA DAS ATIVIDADES (ÁRVORE AO VIVO)
           ============================================================ */}
        {step === 1 && (
          <div className="flex flex-col gap-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#94A3B8]">
                Passo 2 • Construção da Build
              </span>
              <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight mt-1">
                Quais esportes você pratica?
              </h1>
              <p className="font-sans text-xs text-[#94A3B8] mt-1">
                Cada modalidade abre um ramo na sua Árvore de Talentos. Todo atleta inicia no{' '}
                <span className="font-mono text-[#CBD5E1]">Nv. 1 (Humano Comum)</span> por
                meritocracia.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const clearAll = selectedSports.length === ORDERED_ONBOARDING_SPORTS.length;
                  setSelectedSports(clearAll ? [] : [...ORDERED_ONBOARDING_SPORTS]);
                  if (clearAll) setConvergenceFocusDomains([]);
                }}
                className="rounded-lg bg-[#151E2C] px-3 py-2 font-sans text-xs font-semibold text-[#C8FF47] hover:bg-[#1C2738]"
              >
                {selectedSports.length === ORDERED_ONBOARDING_SPORTS.length
                  ? 'Desmarcar todas'
                  : 'Sou poliatleta · Marcar várias'}
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {ONBOARDING_SPORTS_BY_DOMAIN.map(({ domain, sports }) => {
                const domainMeta = ATHLETIC_DOMAIN_META[domain];
                const selectedInDomain = sports.filter((sport) => selectedSports.includes(sport));
                return (
                  <section key={domain} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1">
                      <h2
                        className="font-mono text-[11px] font-bold uppercase tracking-widest"
                        style={{ color: domainMeta.accentColor }}
                      >
                        {domainMeta.name}
                      </h2>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {selectedInDomain.length} selecionado(s)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {sports.map((key) => {
                        const meta = SPORT_UI_META[key];
                        const Icon = meta.icon;
                        const isSelected = selectedSports.includes(key);
                        const currentExp = sportLevels[key];

                        return (
                          <div
                            key={key}
                            className={`rounded-2xl border p-3.5 transition-all flex flex-col gap-2.5 ${
                              isSelected
                                ? 'bg-[#0E1520] border-[#C8FF47]/60'
                                : 'bg-[#0E1520] border-white/[0.06] hover:bg-[#151E2C]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleSport(key)}
                              className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: `${meta.color}18` }}
                                >
                                  <Icon className="h-5 w-5" style={{ color: meta.color }} />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-sans text-sm font-bold text-[#F1F5F9] truncate">
                                    {meta.name}
                                  </p>
                                  <p className="font-sans text-[11px] text-[#94A3B8] truncate">
                                    {meta.desc}
                                  </p>
                                </div>
                              </div>

                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                                  isSelected
                                    ? 'bg-[#C8FF47] border-[#C8FF47] text-[#070B11]'
                                    : 'border-white/15 bg-[#151E2C]'
                                }`}
                              >
                                {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                              </div>
                            </button>

                            {isSelected && (
                              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[9px] uppercase tracking-wider text-[#64748B] shrink-0">
                                  Ritmo p/ IA:
                                </span>
                                <div className="flex items-center gap-1">
                                  {SPORT_EXPERIENCE_LEVELS.map((lvl) => {
                                    const activeLvl = currentExp === lvl;
                                    return (
                                      <button
                                        key={lvl}
                                        type="button"
                                        onClick={() => setExperienceForSport(key, lvl)}
                                        className={`px-2 py-0.5 rounded-lg font-sans text-[10px] font-medium transition-colors cursor-pointer ${
                                          activeLvl
                                            ? 'bg-[#1C2738] text-[#C8FF47] font-semibold'
                                            : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                                        }`}
                                      >
                                        {SPORT_EXPERIENCE_LABELS[lvl]}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Banner dinâmico "Uau" reagindo ao vivo */}
            <div className="sticky bottom-3 z-20 flex flex-col gap-2.5 bg-[#070B11]/90 backdrop-blur-md pt-1">
              <ConvergencePreviewCard
                selectedSports={selectedSports}
                manualFocusDomains={convergenceFocusDomains}
              />
              {selectedSports.length >= 4 && (
                <div className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-sans text-xs font-semibold text-[#F1F5F9]">
                        Quer perseguir uma classe específica?
                      </p>
                      <p className="font-sans text-[11px] text-[#94A3B8] mt-0.5">
                        Escolha até 2 domínios ou mantenha a build automática.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConvergenceFocusDomains([])}
                      className={`shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[10px] ${
                        convergenceFocusDomains.length === 0
                          ? 'bg-[#C8FF47]/15 text-[#C8FF47]'
                          : 'bg-[#151E2C] text-[#94A3B8]'
                      }`}
                    >
                      Automático
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {ATHLETIC_DOMAINS.filter((domain) =>
                      selectedSports.some((sport) => resolveSportDomain(sport) === domain)
                    ).map((domain) => {
                      const selected = convergenceFocusDomains.includes(domain);
                      return (
                        <button
                          key={domain}
                          type="button"
                          onClick={() => toggleConvergenceFocus(domain)}
                          disabled={!selected && convergenceFocusDomains.length >= 2}
                          className={`rounded-full px-2.5 py-1 font-mono text-[10px] disabled:opacity-40 ${
                            selected ? 'text-[#070B11]' : 'bg-[#151E2C] text-[#CBD5E1]'
                          }`}
                          style={
                            selected
                              ? { backgroundColor: ATHLETIC_DOMAIN_META[domain].accentColor }
                              : undefined
                          }
                        >
                          {ATHLETIC_DOMAIN_META[domain].shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <BuildPreviewCard selectedSports={selectedSports} />
              <Button
                variant="primary"
                size="lg"
                disabled={selectedSports.length === 0}
                onClick={() => setStep(2)}
                rightIcon={<ChevronRight className="h-4 w-4" />}
                className="w-full justify-center"
              >
                Definir Objetivo & Frequência
              </Button>
            </div>
          </div>
        )}

        {/* ============================================================
            PASSO 3 — OBJETIVO PRINCIPAL & RITMO SEMANAL
           ============================================================ */}
        {step === 2 && (
          <div className="flex flex-col gap-5">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#94A3B8]">
                Passo 3 • Direção de Treino
              </span>
              <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight mt-1">
                Objetivo & Ritmo Semanal
              </h1>
              <p className="font-sans text-sm text-[#94A3B8] mt-1">
                Orienta sua meta inicial de consistência e a distribuição da sua Agenda Semanal.
              </p>
            </div>

            {/* Objetivo Principal */}
            <div className="flex flex-col gap-2">
              <span className="font-sans text-xs font-semibold text-[#CBD5E1]">
                Qual é a sua prioridade nº 1 agora?
              </span>
              <div className="flex flex-col gap-2">
                {PRIMARY_GOALS.map((goalKey) => {
                  const info = PRIMARY_GOAL_LABELS[goalKey];
                  const isSelected = primaryGoal === goalKey;
                  return (
                    <button
                      key={goalKey}
                      type="button"
                      onClick={() => setPrimaryGoal(goalKey)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-[#1C2738] border-[#C8FF47]/60'
                          : 'bg-[#0E1520] border-white/[0.06] hover:bg-[#151E2C]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-sans text-sm font-bold text-[#F1F5F9]">{info.label}</p>
                        <p className="font-sans text-xs text-[#94A3B8] mt-0.5">{info.subtitle}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#C8FF47] border-[#C8FF47] text-[#070B11]'
                            : 'border-white/15 bg-[#151E2C]'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Frequência Semanal Alvo (2 a 7 dias) */}
            <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <VelocityTargetIcon className="h-4 w-4" />
                  <span className="font-sans text-xs font-semibold text-[#CBD5E1]">
                    Frequência semanal alvo
                  </span>
                </div>
                <span className="font-mono text-base font-bold text-[#C8FF47]">
                  {weeklySessionGoal} dias / sem
                </span>
              </div>

              <input
                type="range"
                min={2}
                max={7}
                step={1}
                value={weeklySessionGoal}
                onChange={(e) => setWeeklySessionGoal(Number(e.target.value))}
                aria-label="Dias de treino por semana"
                className="w-full accent-[#C8FF47] cursor-pointer"
              />

              <div className="grid grid-cols-6 gap-1.5">
                {[2, 3, 4, 5, 6, 7].map((d) => {
                  const active = weeklySessionGoal === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setWeeklySessionGoal(d)}
                      className={`py-2 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#C8FF47] text-[#070B11]'
                          : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {d}x
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              onClick={() => setStep(3)}
              rightIcon={<ChevronRight className="h-4 w-4" />}
              className="w-full justify-center"
            >
              Continuar
            </Button>
          </div>
        )}

        {/* ============================================================
            PASSO 4 — RADAR DE DORES OU LESÕES ATUAIS (PULO EM 1 TOQUE)
           ============================================================ */}
        {step === 3 && (
          <div className="flex flex-col gap-5">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#94A3B8]">
                Passo 4 • Proteção Articular (Opcional)
              </span>
              <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight mt-1">
                Você está com alguma dor ou restrição hoje?
              </h1>
              <p className="font-sans text-sm text-[#94A3B8] mt-1">
                Se informar agora, o Coach IA já protege a região desde o seu primeiro treino.
              </p>
            </div>

            {!wantsInjuryReport ? (
              <div className="flex flex-col gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  isLoading={isSubmitting}
                  onClick={() => handleSubmitOnboarding([])}
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  className="w-full justify-center"
                >
                  Estou sem dores — Forjar Minha Árvore
                </Button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setWantsInjuryReport(true)}
                  className="w-full rounded-2xl bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#FF6B4A]/15 text-[#FF6B4A] flex items-center justify-center shrink-0">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-sans text-sm font-semibold text-[#F1F5F9]">
                        Sim, tenho um desconforto ou lesão atual
                      </p>
                      <p className="font-sans text-xs text-[#94A3B8]">
                        Marcar região e intensidade em 10 segundos
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#94A3B8] shrink-0" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-sans text-xs font-semibold text-[#CBD5E1]">
                      Toque nas regiões com dor ou sensibilidade:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setWantsInjuryReport(false);
                        setInjuries([]);
                      }}
                      className="font-sans text-xs text-[#94A3B8] hover:text-[#F1F5F9] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Limpar
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {INJURY_REGIONS.map((region) => {
                      const active = injuries.some((i) => i.region === region);
                      return (
                        <button
                          key={region}
                          type="button"
                          onClick={() => toggleInjuryRegion(region)}
                          className={`px-3 py-1.5 rounded-full font-sans text-xs font-medium border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#FF6B4A]/20 border-[#FF6B4A]/60 text-[#F1F5F9]'
                              : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                          }`}
                        >
                          {INJURY_REGION_LABELS[region]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {injuries.length > 0 && (
                  <div className="flex flex-col gap-2.5">
                    {injuries.map((item) => (
                      <div
                        key={item.region}
                        className="rounded-2xl bg-[#0E1520] border border-[#FF6B4A]/30 p-3.5 flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-sm font-bold text-[#F1F5F9]">
                            {INJURY_REGION_LABELS[item.region]}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#FF6B4A]">
                            Dor {item.severity}/10
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(['left', 'right', 'bilateral', 'center'] as InjurySide[]).map(
                            (side) => (
                              <button
                                key={side}
                                type="button"
                                onClick={() => updateInjuryItem(item.region, { side })}
                                className={`px-2.5 py-1 rounded-lg font-sans text-xs transition-colors cursor-pointer ${
                                  item.side === side
                                    ? 'bg-[#1C2738] text-[#F1F5F9] font-semibold'
                                    : 'bg-[#151E2C] text-[#94A3B8]'
                                }`}
                              >
                                {INJURY_SIDE_LABELS[side]}
                              </button>
                            )
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[10px] uppercase text-[#94A3B8] shrink-0">
                            Intensidade
                          </span>
                          <input
                            type="range"
                            min={1}
                            max={10}
                            value={item.severity}
                            onChange={(e) =>
                              updateInjuryItem(item.region, {
                                severity: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-[#FF6B4A] cursor-pointer"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    isLoading={isSubmitting}
                    onClick={() => handleSubmitOnboarding(injuries)}
                    rightIcon={<VelocityAiIcon className="h-4 w-4" variant="mono" />}
                    className="w-full justify-center"
                  >
                    {injuries.length > 0
                      ? 'Salvar Proteções e Forjar Árvore'
                      : 'Continuar sem Restrições'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            PASSO 5 — REVELAÇÃO DA ÁRVORE DE TALENTOS + ATIVAÇÃO
           ============================================================ */}
        {step === 4 && (
          <div className="flex flex-col gap-5">
            <div className="text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#C8FF47]/12 text-[#C8FF47] font-mono text-[10px] font-bold uppercase tracking-wider">
                <VelocityAiIcon className="h-3.5 w-3.5" variant="mono" />
                Build Forjada
                {forgedConvergence
                  ? ` • Nv. ${forgedConvergence.level} / ${forgedConvergence.maxLevel}`
                  : ' • Nv. 1'}
              </div>
              <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight mt-2">
                Sua rota de convergência está viva
              </h1>
              <p className="font-sans text-xs sm:text-sm text-[#94A3B8] mt-1">
                {forgedConvergence?.routeName ??
                  'A evolução dos seus domínios já está pronta para começar.'}
              </p>
            </div>

            {forgedConvergence && (
              <div className="rounded-2xl border border-white/[0.06] bg-[#0E1520] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className="font-sans text-lg font-bold"
                      style={{ color: forgedConvergence.accentColor }}
                    >
                      {forgedConvergence.classTitle}
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8] mt-1">
                      {forgedConvergence.eraName}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#F1F5F9] shrink-0">
                    Nv. {forgedConvergence.level} / {forgedConvergence.maxLevel}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#151E2C] overflow-hidden mt-3">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${forgedConvergence.progressPercent}%`,
                      backgroundColor: forgedConvergence.accentColor,
                    }}
                  />
                </div>
              </div>
            )}

            <p className="font-sans text-xs text-[#94A3B8]">
              A Árvore de Talentos complementa sua rota com marcos específicos das modalidades.
            </p>
            <TalentTreeView
              externalTree={forgedTree ?? buildInitialClientTalentTree(selectedSports)}
              compactHeader
            />

            <div className="sticky bottom-3 z-20 rounded-2xl bg-[#0E1520]/95 backdrop-blur-md border border-white/[0.08] p-3.5 flex flex-col gap-2.5 shadow-2xl">
              <Button
                variant="ai"
                size="lg"
                onClick={() => setIsScheduleModalOpen(true)}
                leftIcon={<VelocityAiIcon className="h-4 w-4" variant="mono" />}
                className="w-full justify-center"
              >
                Gerar Minha 1ª Agenda com IA
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleGoHome}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="w-full justify-center"
              >
                Ir para o Início
              </Button>
            </div>

            <AIScheduleBuilderModal
              hideTrigger
              externalOpen={isScheduleModalOpen}
              onExternalOpenChange={setIsScheduleModalOpen}
              overrideAvailableSports={selectedSports}
              initialActivities={prefilledScheduleActivities}
              initialNotes={prefilledScheduleNotes}
              onScheduleApplied={() => navigate('/', { replace: true })}
            />
          </div>
        )}
      </main>
    </div>
  );
};
