import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Minus, Plus } from 'lucide-react';
import { clsx } from 'clsx';
import {
  INJURY_CATEGORIES,
  INJURY_REGIONS,
  type InjuryCategory,
  type InjuryDTO,
  type InjurySide,
} from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { useInjuries } from '../hooks/useInjuries';

interface Props {
  open: boolean;
  onClose: () => void;
  initialRegion?: string;
  initialSeverity?: number;
}

const SIDES: Array<{ value: InjurySide; label: string }> = [
  { value: 'left', label: 'Esq' },
  { value: 'right', label: 'Dir' },
  { value: 'bilateral', label: 'Ambos' },
  { value: 'center', label: 'Centro' },
];

const CATEGORY_LABELS: Record<InjuryCategory, string> = [
  ['soreness_doms', 'Dor muscular / DOMS'],
  ['tendon_overload', 'Sobrecarga de tendão'],
  ['joint_discomfort', 'Desconforto articular'],
  ['strain_or_pull', 'Estiramento'],
  ['other', 'Outro'],
].reduce(
  (acc, [k, v]) => {
    acc[k as InjuryCategory] = v;
    return acc;
  },
  {} as Record<InjuryCategory, string>
);

export const InjuryTrackerModal: React.FC<Props> = ({
  open,
  onClose,
  initialRegion,
  initialSeverity,
}) => {
  const { injuries, create, update } = useInjuries();
  const [region, setRegion] = useState(initialRegion || 'ombro');
  const [side, setSide] = useState<InjurySide>('center');
  const [severity, setSeverity] = useState(initialSeverity ?? 3);
  const [category, setCategory] = useState<InjuryCategory>('soreness_doms');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRegion(initialRegion || 'ombro');
      setSeverity(initialSeverity ?? 3);
    }
  }, [open, initialRegion, initialSeverity]);

  const active = injuries.filter((item) => item.status !== 'resolved');

  const handleCreate = async () => {
    setSaving(true);
    try {
      await create({
        region,
        side,
        severity,
        category,
        notes: notes.trim() || undefined,
      });
      setNotes('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const changeSeverity = (item: InjuryDTO, delta: number) => {
    const next = Math.max(1, Math.min(10, item.severity + delta));
    void update(item.id, { severity: next });
  };

  const resolve = (item: InjuryDTO) => {
    void update(item.id, { status: 'resolved', resolvedAt: new Date().toISOString() });
  };

  return (
    <AppBottomSheet
      isOpen={open}
      onClose={onClose}
      title="Reportar Dor ou Lesão"
      subtitle="Monitoramento articular e muscular integrado à carga"
      icon={
        <div className="w-9 h-9 rounded-xl bg-[#FF6B4A]/15 flex items-center justify-center text-[#FF6B4A]">
          <AlertTriangle className="h-4 w-4" />
        </div>
      }
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleCreate()}
          className="w-full rounded-xl bg-[#C8FF47] hover:bg-[#d4ff6b] px-4 py-3 font-sans text-sm font-bold text-[#070B11] shadow-[0_4px_18px_rgba(200,255,71,0.18)] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {saving ? 'Registrando…' : 'Registrar dor ou lesão'}
        </button>
      }
    >
      <div className="space-y-5">
        {active.length > 0 && (
          <section className="space-y-2">
            <span className="font-sans text-xs font-medium text-[#94A3B8]">
              Ocorrências ativas ({active.length})
            </span>
            <div className="divide-y divide-white/[0.05] rounded-2xl bg-[#151E2C] overflow-hidden">
              {active.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 p-3.5"
                >
                  <AlertTriangle className="h-4 w-4 text-[#FF6B4A] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-sans text-sm font-semibold text-[#F1F5F9] capitalize truncate">
                      {item.region.replaceAll('_', ' ')}
                    </div>
                    <div className="font-mono text-[11px] text-[#94A3B8]">
                      Severidade {item.severity}/10
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => changeSeverity(item, -1)}
                    className="p-2 rounded-xl bg-[#0E1520] text-[#CBD5E1] hover:bg-[#1C2738] cursor-pointer"
                    aria-label="Reduzir dor"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeSeverity(item, 1)}
                    className="p-2 rounded-xl bg-[#0E1520] text-[#CBD5E1] hover:bg-[#1C2738] cursor-pointer"
                    aria-label="Aumentar dor"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => resolve(item)}
                    className="p-2 rounded-xl bg-[#34D399]/15 text-[#34D399] hover:bg-[#34D399]/25 cursor-pointer"
                    aria-label="Marcar como resolvida"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3.5">
          <div>
            <label className="font-sans text-xs font-medium text-[#94A3B8] block mb-2">
              Região
            </label>
            <div className="grid grid-cols-3 gap-2">
              {INJURY_REGIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRegion(item)}
                  className={clsx(
                    'px-2.5 py-2 rounded-xl font-sans text-xs capitalize transition-colors cursor-pointer',
                    region === item
                      ? 'bg-[#FF6B4A]/20 text-[#FF6B4A] font-semibold'
                      : 'bg-[#151E2C] text-[#CBD5E1] hover:bg-[#1C2738]'
                  )}
                >
                  {item.replaceAll('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-sans text-xs font-medium text-[#94A3B8] block mb-2">
              Lado
            </label>
            <div className="grid grid-cols-4 gap-2">
              {SIDES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSide(item.value)}
                  className={clsx(
                    'py-2 rounded-xl font-sans text-xs transition-colors cursor-pointer',
                    side === item.value
                      ? 'bg-[#1C2738] text-[#F1F5F9] font-semibold border border-white/15'
                      : 'bg-[#151E2C] text-[#94A3B8] hover:text-[#F1F5F9]'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-sans text-xs font-medium text-[#94A3B8]">
              Severidade:{' '}
              <strong className="font-mono text-[#FF6B4A]">{severity}/10</strong>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={severity}
              onChange={(e) => setSeverity(Number(e.target.value))}
              className="w-full accent-[#FF6B4A] mt-2"
            />
          </div>

          <div>
            <label className="font-sans text-xs font-medium text-[#94A3B8] block mb-1.5">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as InjuryCategory)}
              className="w-full rounded-xl border border-white/[0.06] bg-[#151E2C] px-3.5 py-2.5 font-sans text-xs text-[#F1F5F9] outline-none focus:border-[#C8FF47]/50"
            >
              {(INJURY_CATEGORIES as readonly InjuryCategory[]).map((item) => (
                <option key={item} value={item}>
                  {CATEGORY_LABELS[item]}
                </option>
              ))}
            </select>
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Observação curta (opcional)"
            className="w-full resize-none rounded-xl border border-white/[0.06] bg-[#151E2C] px-3.5 py-2.5 font-sans text-xs text-[#F1F5F9] placeholder:text-[#64748B] outline-none focus:border-[#C8FF47]/50"
          />
        </section>
      </div>
    </AppBottomSheet>
  );
};
