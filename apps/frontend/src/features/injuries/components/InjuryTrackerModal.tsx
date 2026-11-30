import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Minus, Plus } from 'lucide-react';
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

const CATEGORY_LABELS: Record<InjuryCategory, string> = {
  soreness_doms: 'Dor muscular / DOMS',
  tendon_overload: 'Sobrecarga de tendão',
  joint_discomfort: 'Desconforto articular',
  strain_or_pull: 'Estiramento',
  other: 'Outro',
};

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
      title="Mapeamento de Lesões"
      subtitle="Pain map • Monitoramento articular & muscular"
      icon={
        <div className="w-8 h-8 rounded bg-[#FF6B35]/15 border border-[#FF6B35]/40 flex items-center justify-center text-[#FF6B35]">
          <AlertTriangle className="h-4 w-4" />
        </div>
      }
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleCreate()}
          className="w-full rounded-lg bg-[#D4F684] hover:bg-[#c8f060] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#051424] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {saving ? 'Registrando...' : 'Registrar dor / lesão'}
        </button>
      }
    >
      <div className="space-y-5">
        {active.length > 0 && (
          <section className="space-y-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380]">
              Ocorrências atuais ({active.length})
            </span>
            {active.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#161C24] p-3"
              >
                <AlertTriangle className="h-4 w-4 text-[#FF6B35] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#D4E4FA] capitalize truncate">
                    {item.region.replaceAll('_', ' ')}
                  </div>
                  <div className="font-mono text-[10px] text-[#8F9380]">
                    Severidade {item.severity}/10
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => changeSeverity(item, -1)}
                  className="p-2 rounded border border-[#1F2937] text-[#C5C8B4] hover:border-[#8F9380]"
                  aria-label="Reduzir dor"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => changeSeverity(item, 1)}
                  className="p-2 rounded border border-[#1F2937] text-[#C5C8B4] hover:border-[#8F9380]"
                  aria-label="Aumentar dor"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => resolve(item)}
                  className="px-2 py-2 rounded border border-[#D4F684]/30 text-[#D4F684] hover:bg-[#D4F684]/10"
                  aria-label="Marcar como resolvida"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-3">
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380] block mb-2">
              Região
            </label>
            <div className="grid grid-cols-3 gap-2">
              {INJURY_REGIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRegion(item)}
                  className={`px-2 py-2 rounded border font-mono text-[11px] capitalize transition-colors cursor-pointer ${
                    region === item
                      ? 'border-[#D4F684] bg-[#D4F684]/10 text-[#D4F684] font-bold'
                      : 'border-[#1F2937] bg-[#161C24] text-[#C5C8B4] hover:text-[#D4E4FA]'
                  }`}
                >
                  {item.replaceAll('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380] block mb-2">
              Lado
            </label>
            <div className="grid grid-cols-4 gap-2">
              {SIDES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSide(item.value)}
                  className={`py-2 rounded border font-mono text-xs transition-colors cursor-pointer ${
                    side === item.value
                      ? 'border-[#5CA9E6] bg-[#5CA9E6]/10 text-[#5CA9E6] font-bold'
                      : 'border-[#1F2937] bg-[#161C24] text-[#C5C8B4]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380]">
              Severidade: <strong className="text-[#D4F684]">{severity}/10</strong>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={severity}
              onChange={(e) => setSeverity(Number(e.target.value))}
              className="w-full accent-[#D4F684] mt-2"
            />
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[#8F9380] block mb-1.5">
              Categoria
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as InjuryCategory)}
              className="w-full rounded-lg border border-[#1F2937] bg-[#161C24] px-3 py-2 font-mono text-xs text-[#D4E4FA] outline-none focus:border-[#D4F684]"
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
            className="w-full resize-none rounded-lg border border-[#1F2937] bg-[#161C24] px-3 py-2 font-sans text-xs text-[#D4E4FA] placeholder:text-[#8F9380] outline-none focus:border-[#D4F684]"
          />
        </section>
      </div>
    </AppBottomSheet>
  );
};
