import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Moon,
  Brain,
  Edit3,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { clsx } from 'clsx';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { AppBottomSheet } from '../ui/AppBottomSheet';
import { readinessApi } from '../../services/readiness.api';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../hooks/useSettings';
import { useAuth } from '../../contexts/AuthContext';
import {
  dedupeSwrFetch,
  getSwrEntry,
  invalidateSwrByPrefix,
  syncSwrCacheUser,
} from '../../lib/swrCache';
import type { DailyReadinessDTO, DailyReadinessOverviewDTO } from '@pacelog/shared';
import { InjuryTrackerModal } from '../../features/injuries/components/InjuryTrackerModal';
import { useInjuries } from '../../features/injuries/hooks/useInjuries';
import {
  VelocityHeartIcon,
  VelocityLoadIcon,
  VelocityScaleIcon,
  VelocityStrengthIcon,
} from '../brand/BrandIcons';

const READINESS_UPDATED_EVENT = 'pacelog:readiness-updated';

function getScoreSemanticMeta(score: number): {
  label: string;
  shortLabel: string;
  badge: 'lime' | 'green' | 'amber' | 'crimson';
  color: string;
} {
  if (score <= 35) {
    return {
      label: 'Priorizar Recuperação',
      shortLabel: 'Fadiga Alta',
      badge: 'crimson',
      color: '#FF6B4A',
    };
  }
  if (score <= 65) {
    return {
      label: 'Atenção Moderada',
      shortLabel: 'Moderado',
      badge: 'amber',
      color: '#F59E0B',
    };
  }
  if (score >= 85) {
    return {
      label: 'Pico de Prontidão',
      shortLabel: 'Pico',
      badge: 'lime',
      color: '#C8FF47',
    };
  }
  return {
    label: 'Recuperado p/ Treino',
    shortLabel: 'Pronto',
    badge: 'green',
    color: '#34D399',
  };
}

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

  const previewMeta = getScoreSemanticMeta(previewScore);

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
      invalidateSwrByPrefix('readiness:');
      invalidateSwrByPrefix('schedule:');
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
        <div className="w-9 h-9 rounded-xl bg-[#151E2C] border border-white/[0.06] flex items-center justify-center">
          <VelocityHeartIcon className="h-4 w-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-sans text-[11px] text-[#94A3B8]">
              Score previsto
            </span>
            <span
              className="font-mono text-lg font-bold leading-tight"
              style={{ color: previewMeta.color }}
            >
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
              variant="primary"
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
          <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                <Moon className="h-3.5 w-3.5 text-[#94A3B8]" /> Qualidade do Sono
              </span>
              <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                {sleepQuality}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSleepQuality(lvl)}
                  className={clsx(
                    'py-2 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer',
                    sleepQuality === lvl
                      ? 'bg-[#C8FF47] text-[#070B11]'
                      : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-sans text-[11px] text-[#64748B]">
              1 = Péssimo • 5 = Reparador
            </span>
          </div>

          {/* 2. Recuperação Muscular (DOMS) */}
          <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                <VelocityStrengthIcon className="h-3.5 w-3.5 text-[#94A3B8]" variant="mono" /> Recuperação Muscular
              </span>
              <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                {muscleRecovery}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setMuscleRecovery(lvl)}
                  className={clsx(
                    'py-2 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer',
                    muscleRecovery === lvl
                      ? lvl <= 2
                        ? 'bg-[#FF6B4A] text-[#070B11]'
                        : 'bg-[#C8FF47] text-[#070B11]'
                      : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-sans text-[11px] text-[#64748B]">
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
                      className={clsx(
                        'rounded-full px-2.5 py-1 font-sans text-[11px] font-medium transition-colors cursor-pointer',
                        selected
                          ? 'bg-[#FF6B4A]/20 text-[#FF6B4A]'
                          : 'bg-[#0E1520] text-[#94A3B8] hover:text-[#F1F5F9]'
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Energia Disponível */}
          <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                <VelocityLoadIcon className="h-3.5 w-3.5" /> Energia
              </span>
              <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                {energyLevel}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEnergyLevel(lvl)}
                  className={clsx(
                    'py-2 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer',
                    energyLevel === lvl
                      ? 'bg-[#C8FF47] text-[#070B11]'
                      : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-sans text-[11px] text-[#64748B]">
              1 = Exausto • 5 = Disposição total
            </span>
          </div>

          {/* 4. Foco / Controle de Estresse */}
          <div className="p-3.5 rounded-2xl bg-[#151E2C] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-[#F59E0B]" /> Foco & Mente
              </span>
              <span className="font-mono text-xs font-bold text-[#F1F5F9]">
                {focusLevel}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PILL_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setFocusLevel(lvl)}
                  className={clsx(
                    'py-2 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer',
                    focusLevel === lvl
                      ? 'bg-[#C8FF47] text-[#070B11]'
                      : 'bg-[#0E1520] text-[#94A3B8] hover:bg-[#1C2738] hover:text-[#F1F5F9]'
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <span className="font-sans text-[11px] text-[#64748B]">
              1 = Estressado • 5 = Focado e calmo
            </span>
          </div>
        </div>

        {/* Horas de Sono + Peso Corporal */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5 p-3.5 rounded-2xl bg-[#151E2C]">
            <label
              htmlFor="readiness-sleep-hours"
              className="font-sans text-xs font-medium text-[#94A3B8]"
            >
              Horas de Sono (opc.)
            </label>
            <input
              id="readiness-sleep-hours"
              type="number"
              step="0.5"
              min="0"
              max="24"
              placeholder="7.5"
              value={sleepHours}
              onChange={(e) => setSleepHours(e.target.value)}
              className="w-full bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47]/60 text-[#F1F5F9] font-mono text-sm rounded-xl px-3 py-2 outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5 p-3.5 rounded-2xl bg-[#151E2C]">
            <label
              htmlFor="readiness-body-weight"
              className="font-sans text-xs font-medium text-[#94A3B8]"
            >
              Peso Corporal kg (opc.)
            </label>
            <input
              id="readiness-body-weight"
              type="number"
              step="0.1"
              min="30"
              max="250"
              placeholder="78.5"
              value={bodyWeightKg}
              onChange={(e) => setBodyWeightKg(e.target.value)}
              className="w-full bg-[#0E1520] border border-white/[0.06] focus:border-[#C8FF47]/60 text-[#F1F5F9] font-mono text-sm rounded-xl px-3 py-2 outline-none"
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

const READINESS_CACHE_KEY = 'readiness:overview';
const READINESS_STALE_MS = 30_000;

export const DailyReadinessCard: React.FC<DailyReadinessCardProps> = ({ compact = false }) => {
  const { user } = useAuth();
  const { formatWeight, userSports } = useSettings();
  const { injuries } = useInjuries();
  syncSwrCacheUser(user?.id ?? null);
  const initialCache = getSwrEntry<DailyReadinessOverviewDTO>(
    READINESS_CACHE_KEY,
    READINESS_STALE_MS
  );

  const [todayEntry, setTodayEntry] = useState<DailyReadinessDTO | null>(
    initialCache?.data.today ?? null
  );
  const [history, setHistory] = useState<DailyReadinessDTO[]>(initialCache?.data.history ?? []);
  const [isLoading, setIsLoading] = useState(!initialCache);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showInjuryModal, setShowInjuryModal] = useState(false);

  useEffect(() => {
    syncSwrCacheUser(user?.id ?? null);
    const cached = getSwrEntry<DailyReadinessOverviewDTO>(READINESS_CACHE_KEY, READINESS_STALE_MS);
    if (cached) {
      setTodayEntry(cached.data.today ?? null);
      setHistory(cached.data.history ?? []);
      setIsLoading(false);
      if (cached.isFresh) return;
    }

    let cancelled = false;
    dedupeSwrFetch<DailyReadinessOverviewDTO>(READINESS_CACHE_KEY, () =>
      readinessApi.getOverview()
    )
      .then((res) => {
        if (cancelled) return;
        if (res?.today) {
          setTodayEntry(res.today);
        }
        if (res?.history) {
          setHistory(res.history);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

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

  const showFitDanceJumpAdaptationHint = useMemo(() => {
    const isFitDanceEnabled = userSports.some(
      (s) => s.sportKey === 'fitdance' && s.isActive
    );
    if (!isFitDanceEnabled) return false;
    return activeInjuries.some((inj) => {
      if (inj.severity < 5) return false;
      const r = inj.region.toLowerCase();
      return ['joelho', 'knee', 'tornozelo', 'ankle', 'panturrilha', 'calf'].some((k) =>
        r.includes(k)
      );
    });
  }, [activeInjuries, userSports]);

  if (isLoading) {
    return (
      <div
        className={clsx(
          compact ? 'h-10 px-3.5 rounded-full' : 'p-5 rounded-2xl',
          'bg-[#0E1520] border border-white/[0.06] animate-pulse flex items-center'
        )}
      >
        <div className="h-3.5 w-36 bg-[#151E2C] rounded-full" />
      </div>
    );
  }

  const activeStatusMeta = todayEntry
    ? getScoreSemanticMeta(todayEntry.readinessScore)
    : getScoreSemanticMeta(80);

  if (compact) {
    const sleepLabel = todayEntry?.sleepHours
      ? `${todayEntry.sleepHours}h`
      : todayEntry
        ? `Sono ${todayEntry.sleepQuality}/5`
        : null;
    const weightVal = todayEntry?.bodyWeightKg ?? todayEntry?.weightKg;
    const weightLabel = weightVal != null ? formatWeight(weightVal, 1) : null;

    return (
      <>
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Pílula compacta de Prontidão à esquerda (score% • sono • peso) */}
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label={todayEntry ? 'Atualizar prontidão diária' : 'Registrar prontidão diária'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0E1520] hover:bg-[#151E2C] border border-white/[0.06] transition-colors min-w-0 cursor-pointer group"
          >
            {todayEntry ? (
              <VelocityHeartIcon
                className="h-4 w-4 shrink-0"
                variant="mono"
                style={{ color: activeStatusMeta.color }}
              />
            ) : (
              <VelocityHeartIcon className="h-4 w-4 shrink-0" />
            )}

            {todayEntry ? (
              <div className="flex items-center gap-1.5 min-w-0 font-mono text-xs">
                <span
                  className="font-bold leading-none shrink-0"
                  style={{ color: activeStatusMeta.color }}
                >
                  {todayEntry.readinessScore}%
                </span>
                {sleepLabel && (
                  <>
                    <span className="text-[#64748B]">•</span>
                    <span className="text-[#CBD5E1] shrink-0">{sleepLabel}</span>
                  </>
                )}
                {weightLabel && (
                  <>
                    <span className="text-[#64748B] hidden min-[370px]:inline">•</span>
                    <span className="text-[#94A3B8] truncate hidden min-[370px]:inline">
                      {weightLabel}
                    </span>
                  </>
                )}
              </div>
            ) : (
              <span className="font-sans text-xs font-medium text-[#CBD5E1] group-hover:text-white truncate">
                Prontidão • Check-in do dia
              </span>
            )}

            <ChevronRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-[#F1F5F9] shrink-0" />
          </button>

          {/* Micro-badge clicável de dor/lesão ativa em coral à direita (quando existir) */}
          {activeInjuries.length > 0 && (
            <button
              type="button"
              onClick={() => setShowInjuryModal(true)}
              title={
                showFitDanceJumpAdaptationHint
                  ? 'Dor ativa: adapte saltos e agachamentos nas aulas de FitDance'
                  : 'Dor ou lesão ativa registrada'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#FF6B4A]/14 hover:bg-[#FF6B4A]/22 text-[#FF6B4A] transition-colors shrink-0 cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B4A] animate-pulse shrink-0" />
              <span className="font-sans text-xs font-semibold">
                {activeInjuries.length === 1
                  ? activeInjuries[0].region.replaceAll('_', ' ')
                  : `${activeInjuries.length} dores`}
              </span>
            </button>
          )}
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
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#151E2C] flex items-center justify-center">
              <VelocityHeartIcon className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">
                  Prontidão de hoje
                </h2>
                {todayEntry && (
                  <Badge variant={activeStatusMeta.badge} size="sm">
                    {todayEntry.readinessScore}% • {activeStatusMeta.shortLabel}
                  </Badge>
                )}
              </div>
              <span className="font-sans text-xs text-[#94A3B8]">
                Check-in fisiológico rápido integrado à prescrição
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="font-sans text-xs font-semibold text-[#C8FF47] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {todayEntry ? 'Atualizar' : 'Registrar'}
          </button>
        </div>

        {todayEntry ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between">
                <span className="font-sans text-[11px] text-[#94A3B8]">Score</span>
                <span
                  className="font-mono text-2xl font-bold mt-1"
                  style={{ color: activeStatusMeta.color }}
                >
                  {todayEntry.readinessScore}%
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between">
                <span className="font-sans text-[11px] text-[#94A3B8] flex items-center gap-1">
                  <Moon className="h-3 w-3" /> Sono
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9] mt-1">
                  {todayEntry.sleepQuality}/5
                  {todayEntry.sleepHours ? (
                    <span className="font-mono text-xs text-[#94A3B8] ml-1">
                      ({todayEntry.sleepHours}h)
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between">
                <span className="font-sans text-[11px] text-[#94A3B8] flex items-center gap-1">
                  <VelocityStrengthIcon className="h-3 w-3" variant="mono" /> Músculos
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9] mt-1">
                  {todayEntry.muscleRecovery}/5
                </span>
                {todayEntry.muscleRecovery <= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowInjuryModal(true)}
                    className="mt-1.5 text-left font-sans text-[11px] font-semibold text-[#FF6B4A] flex items-center gap-1 cursor-pointer"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Vincular dor
                  </button>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between">
                <span className="font-sans text-[11px] text-[#94A3B8] flex items-center gap-1">
                  <VelocityLoadIcon className="h-3 w-3" /> Energia
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9] mt-1">
                  {todayEntry.energyLevel}/5
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#151E2C] flex flex-col justify-between">
                <span className="font-sans text-[11px] text-[#94A3B8] flex items-center gap-1">
                  <VelocityScaleIcon className="h-3 w-3" variant="mono" /> Peso / Foco
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9] mt-1">
                  {todayEntry.bodyWeightKg
                    ? formatWeight(todayEntry.bodyWeightKg, 1)
                    : `${todayEntry.focusLevel}/5`}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#151E2C] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles
                  className="h-4 w-4 shrink-0 mt-0.5 text-[#9B7BFF]"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-sans text-[11px] font-semibold text-[#94A3B8]">
                    Diretriz tática do dia
                  </span>
                  <p className="font-sans text-xs text-[#CBD5E1] leading-relaxed">
                    {todayEntry.recommendation}
                  </p>
                  {showFitDanceJumpAdaptationHint &&
                    !todayEntry.recommendation.includes('adapte saltos') && (
                      <p className="font-mono text-[11px] text-[#F59E0B] mt-1">
                        • FitDance: adapte saltos e agachamentos na aula devido à dor ativa em joelho/tornozelo/panturrilha.
                      </p>
                    )}
                </div>
              </div>

              {history.length > 1 && (
                <div className="hidden sm:flex flex-col items-end shrink-0 gap-1">
                  <span className="font-mono text-[9px] uppercase text-[#64748B]">
                    7 DIAS
                  </span>
                  <div className="flex items-end gap-1 h-7">
                    {[...history]
                      .reverse()
                      .slice(-7)
                      .map((h) => {
                        const heightPct = Math.max(25, h.readinessScore);
                        const barColor = getScoreSemanticMeta(h.readinessScore).color;
                        return (
                          <div
                            key={h.dateKey}
                            className="w-2 rounded-t-sm"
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
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#151E2C]">
            <span className="font-sans text-xs text-[#94A3B8]">
              Nenhum check-in registrado hoje.
            </span>
            <Button
              type="button"
              variant="primary"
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
