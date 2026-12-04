import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SPORT_KEYS, type BiologicalSex, type SportKey } from '@pacelog/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Activity, Zap, Sun, Dumbbell, Flame, ChevronRight, Target, Waves, Bike, Shield, Music } from 'lucide-react';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';

const sportMeta: Record<SportKey, { name: string; color: string; icon: any; desc: string }> = {
  running: { name: 'Corrida', color: '#5CA9E6', icon: Activity, desc: 'Rua, trilha ou esteira' },
  football: { name: 'Futebol', color: '#C8FF47', icon: Flame, desc: 'Campo, society ou futsal' },
  futevolei: { name: 'Futevôlei', color: '#FFB800', icon: Sun, desc: 'Praia ou quadra de areia' },
  boxing: { name: 'Boxe', color: '#FF6B35', icon: Zap, desc: 'Rounds, sparring e condicionamento' },
  jiujitsu: { name: 'Jiu-Jitsu', color: '#E11D48', icon: Shield, desc: 'Técnica, rolas, no-gi e submissões' },
  strength: { name: 'Musculação', color: '#9B7BFF', icon: Dumbbell, desc: 'Séries, reps e tonelagem' },
  swimming: { name: 'Natação', color: '#38BDF8', icon: Waves, desc: 'Piscina ou águas abertas' },
  cycling: { name: 'Ciclismo', color: '#10B981', icon: Bike, desc: 'Rua, indoor, mountain bike e misto' },
  fitdance: { name: 'FitDance', color: '#A78BFA', icon: Music, desc: 'Aulas de dança-cardio, aulões e coreografias' },
};

const STEPS = ['Boas-vindas', 'Esportes', 'Meta Inicial', 'Pronto'];

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { success } = useToast();
  const { loadUserSports } = useSettings();
  const [step, setStep] = useState(0);
  const [selectedSports, setSelectedSports] = useState<SportKey[]>([]);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex | ''>('');
  const [birthDate, setBirthDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const toggleSport = (key: SportKey) => {
    setSelectedSports(prev =>
      prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]
    );
  };

  const handleFinish = async () => {
    setIsLoading(true);
    try {
      const profilePayload: Record<string, any> = {};
      if (selectedSports.length > 0) {
        profilePayload.activeSports = selectedSports;
        profilePayload.primarySportKey = selectedSports[0];
      }
      const parsedHeight = Number(heightCm);
      if (heightCm && Number.isFinite(parsedHeight) && parsedHeight >= 100 && parsedHeight <= 250) {
        profilePayload.heightCm = parsedHeight;
      }
      if (biologicalSex) {
        profilePayload.biologicalSex = biologicalSex;
      }
      if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
        profilePayload.birthDate = birthDate;
      }
      if (Object.keys(profilePayload).length > 0) {
        await apiClient('/api/profile', {
          method: 'PUT',
          body: JSON.stringify(profilePayload),
        }).catch(() => {}); // Non-blocking
      }

      if (selectedSports.length > 0) {
        await Promise.all(
          SPORT_KEYS.map((key) =>
            apiClient(`/api/settings/sports/${key}`, {
              method: 'PATCH',
              body: JSON.stringify({ isActive: selectedSports.includes(key) }),
            }).catch(() => {})
          )
        );
        await loadUserSports().catch(() => {});
      }

      if (goalTitle && goalTarget && Number(goalTarget) > 0) {
        await apiClient('/api/goals', {
          method: 'POST',
          body: JSON.stringify({
            title: goalTitle,
            scope: selectedSports.length === 1 ? 'sport' : 'overall',
            sportKey: selectedSports.length === 1 ? selectedSports[0] : null,
            metricType: 'sessions_count',
            direction: 'increase',
            type: 'frequency',
            targetValue: Number(goalTarget),
            unit: 'sessões',
            period: 'weekly',
          }),
        }).catch(() => {}); // Non-blocking
      }
      success('Bem-vindo ao PACELOG! Sua base tática está pronta.');
      navigate('/', { replace: true });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] font-sans relative overflow-hidden">
      <div className="path-line pointer-events-none" />

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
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
              Em 3 passos rápidos, personalizamos o painel para o seu perfil de atleta.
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
                  <div
                    key={key}
                    onClick={() => toggleSport(key)}
                    className={`flex items-center gap-4 p-4 rounded-[2px] cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-[#0E1520] border-[#C8FF47] shadow-[0_0_12px_rgba(212,246,132,0.1)]'
                        : 'bg-[#0D1C2D] border-white/[0.06] hover:border-[#454839]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0E1520]">
                      <Icon className="h-5 w-5" style={{ color: meta.color }} />
                    </div>
                    <div className="flex-1">
                      <p className="font-sans font-bold text-[#F1F5F9]">{meta.name}</p>
                      <p className="font-mono text-[10px] text-[#94A3B8]">{meta.desc}</p>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 transition-all ${isSelected ? 'bg-[#C8FF47] border-[#C8FF47]' : 'border-[#454839]'}`} />
                  </div>
                );
              })}
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={() => setStep(0)} className="flex-1">Voltar</Button>
              <Button variant="tactile" onClick={() => setStep(2)} disabled={selectedSports.length === 0} className="flex-1 tracking-widest" rightIcon={<ChevronRight className="h-4 w-4" />}>
                Continuar
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Meta inicial & Biometria */}
        {step === 2 && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-right-4">
            <div className="text-center">
              <h2 className="font-sans text-2xl font-bold text-[#F1F5F9] ">Meta & Biometria</h2>
              <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase tracking-widest">Defina seu marco semanal e perfil fisiológico (opcional)</p>
            </div>
            <Card className="p-6 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-4">
              <div className="flex items-center gap-2 mb-1">
                <Target className="h-4 w-4 text-[#C8FF47]" />
                <span className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">Exemplo: "4 treinos por semana"</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Título da Meta</label>
                <input
                  className="input-precision p-2 text-sm w-full"
                  placeholder="Ex: Consistência Semanal"
                  value={goalTitle}
                  onChange={e => setGoalTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Sessões por semana</label>
                  <input
                    className="input-precision p-2 text-sm w-full"
                    type="number"
                    min="1"
                    max="14"
                    placeholder="4"
                    value={goalTarget}
                    onChange={e => setGoalTarget(e.target.value)}
                  />
                </div>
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

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="onboarding-biological-sex" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Sexo Biológico</label>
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
                  <label htmlFor="onboarding-birth-date" className="font-mono text-[10px] text-[#94A3B8] uppercase tracking-widest">Nascimento</label>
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
              <Button variant="tactile" onClick={() => setStep(3)} className="flex-1 tracking-widest" rightIcon={<ChevronRight className="h-4 w-4" />}>
                {goalTitle ? 'Definir Meta' : 'Pular'}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Pronto */}
        {step === 3 && (
          <div className="flex flex-col items-center text-center gap-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="w-20 h-20 rounded-full bg-[#0D2B1A] border-2 border-[#C8FF47] flex items-center justify-center shadow-[0_0_30px_rgba(212,246,132,0.2)]">
              <span className="text-3xl">🎯</span>
            </div>
            <h2 className="font-sans text-3xl font-bold text-[#F1F5F9] ">Tudo Pronto</h2>
            <p className="font-mono text-xs text-[#CBD5E1] uppercase tracking-wider max-w-sm">
              Sua base tática está configurada.<br />O primeiro registro de telemetria é o início da sua evolução.
            </p>
            <Button variant="tactile" size="lg" onClick={handleFinish} isLoading={isLoading} className="w-full tracking-widest">
              Acessar o Painel
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};
