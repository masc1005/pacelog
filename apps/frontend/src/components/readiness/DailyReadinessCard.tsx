import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  HeartPulse,
  Moon,
  BatteryCharging,
  Dumbbell,
  Brain,
  Scale,
  Edit3,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { readinessApi } from '../../services/readiness.api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import type { DailyReadinessDTO, ReadinessStatus } from '@pacelog/shared';
import { InjuryTrackerModal } from '../../features/injuries/components/InjuryTrackerModal';
import { useInjuries } from '../../features/injuries/hooks/useInjuries';

const READINESS_UPDATED_EVENT = 'pacelog:readiness-updated';

const STATUS_META: Record<
  ReadinessStatus,
  {
    label: string;
    shortLabel: string;
    badge: 'green' | 'cyan' | 'amber' | 'crimson';
    color: string;
  }
> = {
  prime: {
    label: 'PICO // PRIME',
    shortLabel: 'PICO',
    badge: 'green',
    color: '#D4F684',
  },
  ready: {
    label: 'PRONTO PARA TREINO',
    shortLabel: 'PRONTO',
    badge: 'cyan',
    color: '#5CA9E6',
  },
  moderate: {
    label: 'ATENÇÃO // MODERADO',
    shortLabel: 'MODERADO',
    badge: 'amber',
    color: '#FFB800',
  },
  recover: {
    label: 'PRIORIZAR RECUPERAÇÃO',
    shortLabel: 'RECUPERAR',
    badge: 'crimson',
    color: '#FF6B35',
  },
};

const PILL_LEVELS = [1, 2, 3, 4, 5] as const;
const SORE_REGION_OPTIONS = [
  ['ombros', 'Ombros'],
  ['peito', 'Peito'],
  ['costas', 'Costas'],
  ['lombar', 'Lombar'],
  ['biceps', 'Bíceps'],
  ['triceps', 'Tríceps'],
  ['antebracos', 'Antebraços'],
  ['quadriceps', 'Quadríceps'],
  ['posteriores', 'Posterior de coxa'],
  ['gluteos', 'Glúteos'],
  ['panturrilhas', 'Panturrilhas'],
  ['core', 'Core'],
  ['joelhos', 'Joelhos'],
  ['quadris', 'Quadris'],
  ['tornozelos', 'Tornozelos'],
  ['cotovelos', 'Cotovelos'],
  ['punhos', 'Punhos'],
] as const;

export interface DailyReadinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEntry?: DailyReadinessDTO | null;
  onSaved?: (saved: DailyReadinessDTO) => void;
}

export const DailyReadinessModal: React.FC<DailyReadinessModalProps> = ({
  isOpen,
  onClose,
  initialEntry,
  onSaved,
}) => {
  const { success, error: toastError } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const [sleepQuality, setSleepQuality] = useState<number>(4);
  const [sleepHours, setSleepHours] = useState<string>('');
  const [muscleRecovery, setMuscleRecovery] = useState<number>(4);
  const [energyLevel, setEnergyLevel] = useState<number>(4);
  const [focusLevel, setFocusLevel] = useState<number>(4);
  const [bodyWeightKg, setBodyWeightKg] = useState<string>('');
  const [soreRegions, setSoreRegions] = useState<string[]>([]);

  const applyEntryToForm = useCallback((entry: DailyReadinessDTO) => {
    setSleepQuality(entry.sleepQuality);
    setSleepHours(entry.sleepHours != null ? String(entry.sleepHours) : '');
    setMuscleRecovery(entry.muscleRecovery);
    setEnergyLevel(entry.energyLevel);
    setFocusLevel(entry.focusLevel ?? 4);
    setBodyWeightKg(entry.bodyWeightKg != null ? String(entry.bodyWeightKg) : '');
    setSoreRegions(entry.soreRegions ?? []);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (initialEntry) {
      applyEntryToForm(initialEntry);
      return;
    }
    readinessApi
      .getOverview()
      .then((res) => {
        if (res?.today) {
          applyEntryToForm(res.today);
        }
      })
      .catch(() => {});
  }, [isOpen, initialEntry, applyEntryToForm]);

  const previewScore = useMemo(() => {
    const weighted =
      sleepQuality * 0.35 +
      muscleRecovery * 0.3 +
      energyLevel * 0.25 +
      focusLevel * 0.1;
    return Math.max(15, Math.min(100, Math.round((weighted / 5) * 100)));
  }, [sleepQuality, muscleRecovery, energyLevel, focusLevel]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const saved = await readinessApi.saveReadiness({
        sleepQuality,
        sleepHours: sleepHours ? Number(sleepHours) : undefined,
        muscleRecovery,
        energyLevel,
        focusLevel,
        bodyWeightKg: bodyWeightKg ? Number(bodyWeightKg) : undefined,
        soreRegions: muscleRecovery <= 2 ? soreRegions : [],
      });
      onSaved?.(saved);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(READINESS_UPDATED_EVENT, { detail: saved }));
      }
      success(`Prontidão registrada: ${saved.readinessScore}%!`);
      onClose();
    } catch (err: any) {
      toastError(err?.message || 'Erro ao salvar prontidão diária.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Check-in de Prontidão"
      subtitle="Sono, recuperação muscular, energia e peso"
      icon={
        <div className="w-8 h-8 rounded bg-[#5CA9E6]/15 border border-[#5CA9E6]/40 flex items-center justify-center text-[#5CA9E6]">
          <HeartPulse className="h-4 w-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#8F9380]">
              Score Previsto
            </span>
            <span className="font-display text-lg font-bold text-[#D4F684]">
              {previewScore}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={isSaving}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="readiness-checkin-form"
              variant="tactile"
              size="sm"
              isLoading={isSaving}
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
            >
              Salvar Prontidão
            </Button>
          </div>
        </div>
      }
    >
      <form id="readiness-checkin-form" onSubmit={handleSave} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* 1. Qualidade do Sono */}
          <div className="p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[#C5C8B4] flex items-center gap-1">
                <Moon className="h-3 w-3 text-[#5CA9E6]" /> Qualidade do Sono
              </span>
              <span className="font-mono text-[10px] font-bold text-[#5CA9E6]">
                {sleepQuality}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSleepQuality(lvl)}
                  className={`py-1.5 rounded font-mono text-xs font-bold border transition-colors cursor-pointer ${
                    sleepQuality === lvl
                      ? 'bg-[#5CA9E6]/20 border-[#5CA9E6] text-[#D4E4FA]'
                      : 'bg-[#0D1C2D] border-[#1F2937] text-[#8F9380] hover:text-[#C5C8B4]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-mono text-[9px] text-[#8F9380]">
              1 = Péssimo • 5 = Reparador
            </span>
          </div>

          {/* 2. Recuperação Muscular (DOMS) */}
          <div className="p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[#C5C8B4] flex items-center gap-1">
                <Dumbbell className="h-3 w-3 text-[#A855F7]" /> Recup. Muscular
              </span>
              <span className="font-mono text-[10px] font-bold text-[#A855F7]">
                {muscleRecovery}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setMuscleRecovery(lvl)}
                  className={`py-1.5 rounded font-mono text-xs font-bold border transition-colors cursor-pointer ${
                    muscleRecovery === lvl
                      ? 'bg-[#A855F7]/20 border-[#A855F7] text-[#D4E4FA]'
                      : 'bg-[#0D1C2D] border-[#1F2937] text-[#8F9380] hover:text-[#C5C8B4]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-mono text-[9px] text-[#8F9380]">
              1 = Muita dor (DOMS) • 5 = 100% Solto
            </span>
            {muscleRecovery <= 2 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {SORE_REGION_OPTIONS.map(([value, label]) => {
                  const selected = soreRegions.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        setSoreRegions((current) =>
                          selected
                            ? current.filter((region) => region !== value)
                            : [...current, value]
                        )
                      }
                      className={`rounded-full border px-2 py-1 font-mono text-[9px] transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#FF6B35] bg-[#FF6B35]/15 text-[#FFB4AB]'
                          : 'border-[#1F2937] bg-[#0D1C2D] text-[#8F9380]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Energia Disponível */}
          <div className="p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[#C5C8B4] flex items-center gap-1">
                <BatteryCharging className="h-3 w-3 text-[#D4F684]" /> Energia
              </span>
              <span className="font-mono text-[10px] font-bold text-[#D4F684]">
                {energyLevel}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEnergyLevel(lvl)}
                  className={`py-1.5 rounded font-mono text-xs font-bold border transition-colors cursor-pointer ${
                    energyLevel === lvl
                      ? 'bg-[#D4F684]/20 border-[#D4F684] text-[#D4F684]'
                      : 'bg-[#0D1C2D] border-[#1F2937] text-[#8F9380] hover:text-[#C5C8B4]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-mono text-[9px] text-[#8F9380]">
              1 = Exausto • 5 = Disposição total
            </span>
          </div>

          {/* 4. Foco / Controle de Estresse */}
          <div className="p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[#C5C8B4] flex items-center gap-1">
                <Brain className="h-3 w-3 text-[#FFB800]" /> Foco & Mente
              </span>
              <span className="font-mono text-[10px] font-bold text-[#FFB800]">
                {focusLevel}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFocusLevel(lvl)}
                  className={`py-1.5 rounded font-mono text-xs font-bold border transition-colors cursor-pointer ${
                    focusLevel === lvl
                      ? 'bg-[#FFB800]/20 border-[#FFB800] text-[#D4E4FA]'
                      : 'bg-[#0D1C2D] border-[#1F2937] text-[#8F9380] hover:text-[#C5C8B4]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-mono text-[9px] text-[#8F9380]">
              1 = Estressado • 5 = Focado/Calmo
            </span>
          </div>
        </div>

        {/* Horas de Sono + Peso Corporal */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937]">
            <label
              htmlFor="readiness-sleep-hours"
              className="font-mono text-[10px] uppercase text-[#8F9380]"
            >
              Horas de Sono (Opc)
            </label>
            <input
              id="readiness-sleep-hours"
              type="number"
              step="0.5"
              min="0"
              max="24"
              placeholder="Ex: 7.5"
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              className="w-full bg-[#0D1C2D] border border-[#1F2937] focus:border-[#5CA9E6] text-[#D4E4FA] font-mono text-xs rounded px-2.5 py-1.5 outline-none"
            />
          </div>

          <div className="flex flex-col gap-1 p-2.5 rounded-lg bg-[#161C24] border border-[#1F2937]">
            <label
              htmlFor="readiness-body-weight"
              className="font-mono text-[10px] uppercase text-[#8F9380]"
            >
              Peso Corporal kg (Opc)
            </label>
            <input
              id="readiness-body-weight"
              type="number"
              step="0.1"
              min="30"
              max="250"
              placeholder="Ex: 78.5"
              value={bodyWeightKg}
              onChange={(e) => setBodyWeightKg(e.target.value)}
              className="w-full bg-[#0D1C2D] border border-[#1F2937] focus:border-[#D4F684] text-[#D4E4FA] font-mono text-xs rounded px-2.5 py-1.5 outline-none"
            />
          </div>
        </div>
      </form>
    </AppBottomSheet>
  );
};

interface DailyReadinessCardProps {
  compact?: boolean;
}

export const DailyReadinessCard: React.FC<DailyReadinessCardProps> = ({ compact = false }) => {
  const { formatWeight } = useSettings();
  const { injuries } = useInjuries();
  const [todayEntry, setTodayEntry] = useState<DailyReadinessDTO | null>(null);
  const [history, setHistory] = useState<DailyReadinessDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showInjuryModal, setShowInjuryModal] = useState(false);

  useEffect(() => {
    readinessApi
      .getOverview()
      .then((res) => {
        if (res?.today) {
          setTodayEntry(res.today);
        }
        if (res?.history) {
          setHistory(res.history);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleUpdated = (event: Event) => {
      const saved = (event as CustomEvent<DailyReadinessDTO>).detail;
      if (saved) {
        setTodayEntry(saved);
        setHistory((prev) => {
          const filtered = prev.filter((item) => item.dateKey !== saved.dateKey);
          return [saved, ...filtered].slice(0, 7);
        });
      }
    };
    window.addEventListener(READINESS_UPDATED_EVENT, handleUpdated);
    return () => window.removeEventListener(READINESS_UPDATED_EVENT, handleUpdated);
  }, []);

  const activeInjuries = useMemo(
    () => injuries.filter((item) => item.status === 'active' || item.status === 'recovering'),
    [injuries]
  );

  if (isLoading) {
    return (
      <div
        className={`${
          compact ? 'h-11 px-3.5 rounded-full' : 'p-5 rounded-xl'
        } bg-[#0D1C2D] border border-[#1F2937] animate-pulse flex items-center`}
      >
        <div className="h-3.5 w-40 bg-[#1F2937] rounded" />
      </div>
    );
  }

  const activeStatusMeta = todayEntry
    ? STATUS_META[todayEntry.readinessStatus] || STATUS_META.ready
    : STATUS_META.ready;

  if (compact) {
    return (
      <>
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-[#0D1C2D] border border-[#1F2937] hover:border-[#5CA9E6]/40 transition-colors">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <HeartPulse
              className="h-4 w-4 shrink-0"
              style={{ color: todayEntry ? activeStatusMeta.color : '#5CA9E6' }}
            />
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380] shrink-0">
              Prontidão
            </span>

            {todayEntry ? (
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="font-display text-base font-bold leading-none shrink-0"
                  style={{ color: activeStatusMeta.color }}
                >
                  {todayEntry.readinessScore}%
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#C5C8B4] truncate">
                  {activeStatusMeta.shortLabel}
                </span>
              </div>
            ) : (
              <span className="font-mono text-[11px] font-bold text-[#D4F684] truncate">
                Check-in do dia
              </span>
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {/* Micro-indicador de lesão ativa */}
            {activeInjuries.length > 0 && (
              <button
                type="button"
                onClick={() => setShowInjuryModal(true)}
                title="Dor / lesão ativa registrada"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF6B35]/15 border border-[#FF6B35]/40 font-mono text-[9px] font-bold uppercase text-[#FF6B35] hover:bg-[#FF6B35]/25 transition-colors cursor-pointer"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B35] animate-pulse" />
                <span>
                  {activeInjuries.length} {activeInjuries.length === 1 ? 'lesão' : 'lesões'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label={todayEntry ? 'Atualizar prontidão' : 'Registrar prontidão'}
              className="inline-flex items-center gap-0.5 font-mono text-[10px] uppercase text-[#8F9380] hover:text-[#D4E4FA] cursor-pointer"
            >
              <span>{todayEntry ? 'Editar' : 'Abrir'}</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        <DailyReadinessModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          initialEntry={todayEntry}
          onSaved={(saved) => setTodayEntry(saved)}
        />
        <InjuryTrackerModal open={showInjuryModal} onClose={() => setShowInjuryModal(false)} />
      </>
    );
  }

  return (
    <>
      <Card className="p-5 bg-[#0D1C2D] border-[#1F2937] flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[#1F2937] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[4px] bg-[#5CA9E6]/10 border border-[#5CA9E6]/30 flex items-center justify-center text-[#5CA9E6]">
              <HeartPulse className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="font-mono text-xs font-bold text-[#D4E4FA] uppercase tracking-widest">
                  Prontidão de hoje
                </h2>
                {todayEntry && (
                  <Badge variant={activeStatusMeta.badge} size="sm">
                    {todayEntry.readinessScore}% • {activeStatusMeta.label}
                  </Badge>
                )}
              </div>
              <span className="font-mono text-[10px] text-[#8F9380]">
                Check-in fisiológico rápido integrado à IA
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="font-mono text-[10px] uppercase tracking-wider text-[#D4F684] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {todayEntry ? 'Atualizar' : 'Registrar'}
          </button>
        </div>

        {todayEntry ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-3 rounded bg-[#161C24] border border-[#1F2937] flex flex-col justify-between">
                <span className="font-mono text-[9px] uppercase text-[#8F9380]">SCORE DO DIA</span>
                <span
                  className="font-display text-2xl font-bold mt-1"
                  style={{ color: activeStatusMeta.color }}
                >
                  {todayEntry.readinessScore}%
                </span>
              </div>

              <div className="p-3 rounded bg-[#161C24] border border-[#1F2937] flex flex-col justify-between">
                <span className="font-mono text-[9px] uppercase text-[#8F9380] flex items-center gap-1">
                  <Moon className="h-3 w-3 text-[#5CA9E6]" /> Sono
                </span>
                <span className="font-display text-lg font-bold text-[#D4E4FA] mt-1">
                  {todayEntry.sleepQuality}/5
                  {todayEntry.sleepHours ? (
                    <span className="font-mono text-[10px] text-[#8F9380] ml-1">
                      ({todayEntry.sleepHours}h)
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="p-3 rounded bg-[#161C24] border border-[#1F2937] flex flex-col justify-between">
                <span className="font-mono text-[9px] uppercase text-[#8F9380] flex items-center gap-1">
                  <Dumbbell className="h-3 w-3 text-[#A855F7]" /> Músculos
                </span>
                <span className="font-display text-lg font-bold text-[#D4E4FA] mt-1">
                  {todayEntry.muscleRecovery}/5
                </span>
                {todayEntry.muscleRecovery <= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowInjuryModal(true)}
                    className="mt-2 text-left font-mono text-[9px] uppercase text-[#FF6B35] flex items-center gap-1"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Vincular dor
                  </button>
                )}
              </div>

              <div className="p-3 rounded bg-[#161C24] border border-[#1F2937] flex flex-col justify-between">
                <span className="font-mono text-[9px] uppercase text-[#8F9380] flex items-center gap-1">
                  <BatteryCharging className="h-3 w-3 text-[#D4F684]" /> Energia
                </span>
                <span className="font-display text-lg font-bold text-[#D4E4FA] mt-1">
                  {todayEntry.energyLevel}/5
                </span>
              </div>

              <div className="p-3 rounded bg-[#161C24] border border-[#1F2937] flex flex-col justify-between">
                <span className="font-mono text-[9px] uppercase text-[#8F9380] flex items-center gap-1">
                  <Scale className="h-3 w-3 text-[#FFB800]" /> Peso / Foco
                </span>
                <span className="font-display text-lg font-bold text-[#D4E4FA] mt-1">
                  {todayEntry.bodyWeightKg
                    ? formatWeight(todayEntry.bodyWeightKg, 1)
                    : `Foco ${todayEntry.focusLevel}/5`}
                </span>
              </div>
            </div>

            <div className="p-3 rounded bg-[#161C24]/90 border border-[#1F2937] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: activeStatusMeta.color }}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-[#8F9380]">
                    DIRETRIZ TÁTICA DO DIA
                  </span>
                  <p className="text-xs text-[#C5C8B4] leading-relaxed">
                    {todayEntry.recommendation}
                  </p>
                </div>
              </div>

              {history.length > 1 && (
                <div className="hidden sm:flex flex-col items-end shrink-0 gap-1">
                  <span className="font-mono text-[9px] uppercase text-[#8F9380]">
                    ÚLTIMOS DIAS
                  </span>
                  <div className="flex items-end gap-1 h-7">
                    {[...history]
                      .reverse()
                      .slice(-7)
                      .map((h) => {
                        const heightPct = Math.max(25, h.readinessScore);
                        const barColor =
                          h.readinessScore >= 80
                            ? '#D4F684'
                            : h.readinessScore >= 65
                            ? '#5CA9E6'
                            : h.readinessScore >= 48
                            ? '#FFB800'
                            : '#FF6B35';
                        return (
                          <div
                            key={h.dateKey}
                            className="w-2 rounded-t-[1px]"
                            style={{
                              height: `${Math.round((heightPct / 100) * 28)}px`,
                              backgroundColor: barColor,
                            }}
                            title={`${h.dateKey}: ${h.readinessScore}%`}
                          />
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 p-3 rounded bg-[#161C24] border border-dashed border-[#1F2937]">
            <span className="font-mono text-xs text-[#8F9380]">
              Nenhum check-in registrado hoje.
            </span>
            <Button
              type="button"
              variant="tactile"
              size="sm"
              onClick={() => setIsModalOpen(true)}
            >
              Registrar Prontidão
            </Button>
          </div>
        )}
      </Card>

      <DailyReadinessModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialEntry={todayEntry}
        onSaved={(saved) => setTodayEntry(saved)}
      />
      <InjuryTrackerModal open={showInjuryModal} onClose={() => setShowInjuryModal(false)} />
    </>
  );
};
