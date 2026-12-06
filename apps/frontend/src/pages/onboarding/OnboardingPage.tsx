import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SPORT_KEYS, type BiologicalSex, type SportKey } from '@pacelog/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Activity, Zap, Sun, Dumbbell, Flame, ChevronRight, Target, Waves, Bike, Shield, Music } from 'lucide-react';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { useAuth } from '../../contexts/AuthContext';
import { BuildPreviewCard } from './BuildPreviewCard';
import { SPORT_DISPLAY_NAMES } from './onboardingBuild';

const sportMeta: Record<SportKey, { color: string; icon: any; desc: string }> = {
  running: { color: '#5CA9E6', icon: Activity, desc: 'Rua, trilha ou esteira' },
  football: { color: '#C8FF47', icon: Flame, desc: 'Campo, society ou futsal' },
  futevolei: { color: '#FFB800', icon: Sun, desc: 'Praia ou quadra de areia' },
  boxing: { color: '#FF6B35', icon: Zap, desc: 'Rounds, sparring e condicionamento' },
  jiujitsu: { color: '#E11D48', icon: Shield, desc: 'Técnica, rolas, no-gi e submissões' },
  strength: { color: '#9B7BFF', icon: Dumbbell, desc: 'Séries, reps e tonelagem' },
  swimming: { color: '#38BDF8', icon: Waves, desc: 'Piscina ou águas abertas' },
  cycling: { color: '#10B981', icon: Bike, desc: 'Rua, indoor, mountain bike e misto' },
  fitdance: { color: '#A78BFA', icon: Music, desc: 'Aulas de dança-cardio, aulões e coreografias' },
};

const GOAL_OPTIONS = [
  { value: 'hypertrophy', label: 'Hipertrofia', description: 'Construir força e massa muscular' },
  { value: 'performance', label: 'Performance & Fôlego', description: 'Melhorar condicionamento e rendimento' },
  { value: 'recomposition', label: 'Definição / Recomposição', description: 'Equilibrar força, composição e saúde' },
  { value: 'hybrid', label: 'Atleta Híbrido', description: 'Evoluir em mais de uma capacidade física' },
  { value: 'consistency', label: 'Saúde & Constância', description: 'Criar uma rotina sustentável' },
] as const;

const STEPS = ['Boas-vindas', 'Esportes', 'Meta & Perfil', 'Sua Build'];

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { success, error: showError } = useToast();
  const { user } = useAuth();
  const { loadUserSports } = useSettings();
  const [step, setStep] = useState(0);
  const [selectedSports, setSelectedSports] = useState<SportKey[]>([]);
  const [goalKey, setGoalKey] = useState<(typeof GOAL_OPTIONS)[number]['value']>('consistency');
  const [goalTarget, setGoalTarget] = useState(4);
  const [goalClientUuid] = useState(() => crypto.randomUUID());
  const [profileName, setProfileName] = useState(user?.name ?? '');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | ''>('');
  const [birthDate, setBirthDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const selectedGoal = GOAL_OPTIONS.find((goal) => goal.value === goalKey) ?? GOAL_OPTIONS[4];

  React.useEffect(() => {
    if (!profileName && user?.name) setProfileName(user.name);
  }, [profileName, user?.name]);

  const toggleSport = (key: SportKey) => {
    setSelectedSports(prev =>
      prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]
    );
  };

  const handleFinish = async () => {
    setIsLoading(true);
    try {
      const parsedHeight = Number(heightCm);
      if (heightCm && (!Number.isFinite(parsedHeight) || parsedHeight < 100 || parsedHeight > 250)) {
        showError('Informe uma altura entre 100 e 250 cm.');
        return;
      }
      const parsedWeight = Number(weightKg);
      if (weightKg && (!Number.isFinite(parsedWeight) || parsedWeight < 20 || parsedWeight > 350)) {
        showError('Informe um peso entre 20 e 350 kg.');
        return;
      }

      const profilePayload: Record<string, unknown> = {
        name: profileName.trim(),
        activeSports: selectedSports,
        primarySportKey: selectedSports[0],
        weeklySessionGoal: goalTarget,
        unitSystem: 'metric',
      };
      if (heightCm) {
        profilePayload.heightCm = parsedHeight;
      }
      if (weightKg) {
        profilePayload.currentWeightKg = parsedWeight;
      }
      if (biologicalSex) {
        profilePayload.biologicalSex = biologicalSex;
      }
      if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
        profilePayload.birthDate = birthDate;
      }

      await Promise.all(
        SPORT_KEYS.map((key) =>
          apiClient(`/api/settings/sports/${key}`, {
            method: 'PATCH',
            body: JSON.stringify({ isActive: selectedSports.includes(key) }),
          })
        )
      );
      await apiClient('/api/profile/onboarding', {
        method: 'POST',
        body: JSON.stringify(profilePayload),
      });
      await loadUserSports();

      await apiClient('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: `${selectedGoal.label} · ${goalTarget} treinos por semana`,
          scope: selectedSports.length === 1 ? 'sport' : 'overall',
          sportKey: selectedSports.length === 1 ? selectedSports[0] : null,
          metricType: 'sessions_count',
          direction: 'increase',
          type: 'frequency',
          targetValue: goalTarget,
          unit: 'sessões',
          period: 'weekly',
          clientUuid: goalClientUuid,
        }),
      });
      success('Bem-vindo ao PACELOG! Sua base tática está pronta.');
      navigate('/', { replace: true });
    } catch {
      showError('Não foi possível salvar sua configuração. Confira sua conexão e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col items-center justify-start p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] font-sans relative overflow-x-hidden overflow-y-auto">
      <div className="path-line pointer-events-none" />

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8 mt-4">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-bold border transition-all ${
              i < step ? 'bg-[#C8FF47] border-[#C8FF47] text-[#0E1520]' :
              i === step ? 'border-[#C8FF47] text-[#C8FF47]' :
              'border-white/[0.06] text-[#454839]'
            }`}>{i + 1}</div>
            {i < STEPS.length - 1 && <div className={`w-8 h-px ${i < step ? 'bg-[#C8FF47]' : 'bg-[#1C2738]'}`} />}
          </div>
        ))}
      </div>

      <main className="w-full max-w-lg flex flex-col gap-6 relative z-10">
        {/* STEP 0: Boas-vindas */}
        {step === 0 && (
          <div className="flex flex-col items-center text-center gap-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="font-mono text-sm tracking-[0.25em] text-[#C8FF47] uppercase font-bold">PACELOG</div>
            <h1 className="font-sans text-4xl sm:text-5xl font-bold text-[#F1F5F9] leading-tight">
              Base Tática<br />Inicializada
            </h1>
            <p className="font-mono text-xs text-[#CBD5E1] uppercase tracking-wider max-w-sm">
              Em poucos passos, personalizamos o painel para o seu perfil de atleta.
            </p>
            <div className="grid grid-cols-3 gap-3 w-full mt-2">
              {['Registro Científico', 'ACWR Fisiológico', 'Coach com IA'].map(feat => (
                <Card key={feat} className="p-3 text-center border-white/[0.06] bg-[#0D1C2D]">
                  <span className="font-mono text-[9px] text-[#CBD5E1] uppercase tracking-wider">{feat}</span>
                </Card>
              ))}
            </div>
            <Button variant="tactile" size="lg" onClick={() => setStep(1)} rightIcon={<ChevronRight className="h-4 w-4" />} className="w-full tracking-widest">
              Iniciar Configuração
            </Button>
          </div>
        )}

        {/* STEP 1: Seleção de esportes */}
        {step === 1 && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-right-4">
            <div className="text-center">
              <h2 className="font-sans text-2xl font-bold text-[#F1F5F9] ">Suas Modalidades</h2>
              <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase tracking-widest">Selecione os esportes que pratica</p>
            </div>
            <div className="flex flex-col gap-3">
              {SPORT_KEYS.map(key => {
                const meta = sportMeta[key];
                const Icon = meta.icon;
                const isSelected = selectedSports.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSport(key)}
                    aria-pressed={isSelected}
                    className={`flex w-full items-center gap-4 p-4 rounded-[2px] text-left cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-[#0E1520] border-[#C8FF47] shadow-[0_0_12px_rgba(212,246,132,0.1)]'
                        : 'bg-[#0D1C2D] border-white/[0.06] hover:border-[#454839]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0E1520]">
                      <Icon className="h-5 w-5" style={{ color: meta.color }} />
                    </div>
                    <div className="flex-1">
                      <p className="font-sans font-bold text-[#F1F5F9]">{SPORT_DISPLAY_NAMES[key]}</p>
                      <p className="font-mono text-[10px] text-[#94A3B8]">{meta.desc}</p>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 transition-all ${isSelected ? 'bg-[#C8FF47] border-[#C8FF47]' : 'border-[#454839]'}`} />
                  </button>
                );
              })}
            </div>
            {selectedSports.length > 0 && (
              <BuildPreviewCard selectedSports={selectedSports} />
            )}
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={() => setStep(0)} className="flex-1">Voltar</Button>
              <Button variant="tactile" onClick={() => setStep(2)} disabled={selectedSports.length === 0} className="flex-1 tracking-widest" rightIcon={<ChevronRight className="h-4 w-4" />}>
                Continuar
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Objetivo, frequência e biometria */}
        {step === 2 && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-right-4">
            <div className="text-center">
              <h2 className="font-sans text-2xl font-bold text-[#F1F5F9] ">Objetivo & Perfil</h2>
              <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase tracking-widest">Sua meta inicial e dados físicos opcionais</p>
            </div>
            <Card className="p-6 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[#C8FF47]" />
                <span className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">Qual é seu foco principal?</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {GOAL_OPTIONS.map((goal) => (
                  <button
                    key={goal.value}
                    type="button"
                    aria-pressed={goalKey === goal.value}
                    onClick={() => setGoalKey(goal.value)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      goalKey === goal.value
                        ? 'border-[#C8FF47]/70 bg-[#C8FF47]/[0.06]'
                        : 'border-white/[0.06] bg-[#070B11]/40 hover:border-white/20'
                    }`}
                  >
                    <span className="block font-sans text-xs font-bold text-[#F1F5F9]">{goal.label}</span>
                    <span className="mt-1 block font-mono text-[9px] text-[#94A3B8]">{goal.description}</span>
                  </button>
                ))}
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-[#070B11]/40 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="onboarding-weekly-frequency" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">
                    Frequência semanal
                  </label>
                  <span className="font-mono text-sm font-bold text-[#C8FF47]">{goalTarget} dias</span>
                </div>
                <input
                  id="onboarding-weekly-frequency"
                  className="w-full accent-[#C8FF47]"
                  type="range"
                  min="2"
                  max="7"
                  step="1"
                  value={goalTarget}
                  onChange={(event) => setGoalTarget(Number(event.target.value))}
                />
                <div className="mt-1 flex justify-between font-mono text-[9px] text-[#64748B]">
                  <span>2 dias</span>
                  <span>7 dias</span>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-profile-name" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Nome ou apelido</label>
                  <input
                    id="onboarding-profile-name"
                    className="input-precision p-2 text-sm w-full"
                    type="text"
                    minLength={2}
                    maxLength={100}
                    value={profileName}
                    onChange={(event) => setProfileName(event.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-weight-kg" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Peso (kg) — opcional</label>
                  <input
                    id="onboarding-weight-kg"
                    className="input-precision p-2 text-sm w-full"
                    type="number"
                    min="20"
                    max="350"
                    step="0.1"
                    placeholder="70"
                    value={weightKg}
                    onChange={(event) => setWeightKg(event.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-height-cm" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Altura (cm) — opcional</label>
                  <input
                    id="onboarding-height-cm"
                    className="input-precision p-2 text-sm w-full"
                    type="number"
                    step="0.5"
                    min="100"
                    max="250"
                    placeholder="178"
                    value={heightCm}
                    onChange={e => setHeightCm(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-biological-sex" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Sexo biológico — opcional</label>
                  <select
                    id="onboarding-biological-sex"
                    className="input-precision p-2 text-sm w-full"
                    value={biologicalSex}
                    onChange={e => setBiologicalSex(e.target.value as BiologicalSex | '')}
                  >
                    <option value="">Não informar</option>
                    <option value="male">Masculino</option>
                    <option value="female">Feminino</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-birth-date" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Nascimento — opcional</label>
                  <input
                    id="onboarding-birth-date"
                    className="input-precision p-2 text-sm w-full"
                    type="date"
                    value={birthDate}
                    onChange={e => setBirthDate(e.target.value)}
                  />
                </div>
              </div>
            </Card>
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={() => setStep(1)} className="flex-1">Voltar</Button>
              <Button variant="tactile" onClick={() => setStep(3)} disabled={profileName.trim().length < 2} className="flex-1 tracking-widest" rightIcon={<ChevronRight className="h-4 w-4" />}>
                Ver Minha Build
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Pronto */}
        {step === 3 && (
          <div className="flex flex-col items-center text-center gap-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="font-sans text-3xl font-bold text-[#F1F5F9] ">Sua Build está pronta</h2>
            <p className="font-mono text-xs text-[#CBD5E1] uppercase tracking-wider max-w-sm">
              Esta é a prévia inicial da sua árvore de talentos, montada com as modalidades que você pratica.
            </p>
            <BuildPreviewCard selectedSports={selectedSports} showTreePreview />
            <div className="flex w-full flex-col gap-1 rounded-lg border border-white/[0.06] bg-[#0D1C2D] px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">Foco inicial</span>
              <span className="font-sans text-xs font-bold text-[#F1F5F9]">{selectedGoal.label} · {goalTarget} dias/semana</span>
            </div>
            <Button variant="tactile" size="lg" onClick={handleFinish} isLoading={isLoading} className="w-full tracking-widest">
              Ir para o Início
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};
