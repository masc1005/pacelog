import React, { useState } from 'react';
import { useSettings } from '../../hooks/useSettings';
import { X } from 'lucide-react';
import {
  VelocityBoxingIcon,
  VelocityCyclingIcon,
  VelocityFootballIcon,
  VelocityFutevoleiIcon,
  VelocityJiuJitsuIcon,
  VelocityRunningIcon,
  VelocityStrengthIcon,
  VelocitySwimmingIcon,
  VelocityTrophyIcon,
} from '../brand/BrandIcons';
import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  resolveSportDomain,
  type AthleticDomainId,
} from '@pacelog/shared';

interface AddCustomSportModalProps {
  onClose: () => void;
}

const AVAILABLE_ICONS = [
  { name: 'Activity', icon: VelocityRunningIcon },
  { name: 'Dumbbell', icon: VelocityStrengthIcon },
  { name: 'Flame', icon: VelocityFootballIcon },
  { name: 'Zap', icon: VelocityBoxingIcon },
  { name: 'Sun', icon: VelocityFutevoleiIcon },
  { name: 'Waves', icon: VelocitySwimmingIcon },
  { name: 'Bike', icon: VelocityCyclingIcon },
  { name: 'Shield', icon: VelocityJiuJitsuIcon },
  { name: 'Trophy', icon: VelocityTrophyIcon },
];

const PRESET_COLORS = [
  '#00F0FF',
  '#39FF14',
  '#FFB800',
  '#FF6B4A',
  '#9B7BFF',
  '#38BDF8',
  '#10B981',
  '#F43F5E',
  '#EAB308',
  '#C8FF47',
];

export const AddCustomSportModal: React.FC<AddCustomSportModalProps> = ({ onClose }) => {
  const { createCustomSport } = useSettings();
  const [displayName, setDisplayName] = useState('');
  const [domain, setDomain] = useState<AthleticDomainId>('agility');
  const [domainWasSelected, setDomainWasSelected] = useState(false);
  const [icon, setIcon] = useState('Activity');
  const [color, setColor] = useState('#C8FF47');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setIsSubmitting(true);
    try {
      await createCustomSport({
        displayName: displayName.trim(),
        domain,
        icon,
        color,
      });
      onClose();
    } catch {
      // toast disparado pelo context
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#151E2C] border border-white/[0.06] p-6 rounded-xl max-w-md w-full flex flex-col gap-5 shadow-[0_0_50px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center"
              style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
            >
              <VelocityRunningIcon className="w-4 h-4" />
            </div>
            <h3 className="font-sans text-base font-bold text-[#F1F5F9] ">
              Adicionar Esporte Personalizado
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#94A3B8] hover:text-[#F1F5F9] text-lg leading-none"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Nome do Esporte */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
              Nome da Modalidade
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Beach Tennis, Remo, Crossfit..."
              className="w-full input-precision p-2.5 text-xs font-sans bg-[#0E1520] text-[#F1F5F9] border border-white/[0.06] rounded"
              value={displayName}
              onChange={(e) => {
                const nextName = e.target.value;
                setDisplayName(nextName);
                if (!domainWasSelected) {
                  setDomain(resolveSportDomain(`custom_${nextName}`, undefined, nextName));
                }
              }}
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="custom-sport-domain"
              className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest"
            >
              Domínio atlético
            </label>
            <select
              id="custom-sport-domain"
              value={domain}
              onChange={(event) => {
                const nextDomain = ATHLETIC_DOMAINS.find(
                  (domainId) => domainId === event.target.value
                );
                if (nextDomain) {
                  setDomain(nextDomain);
                  setDomainWasSelected(true);
                }
              }}
              className="w-full input-precision p-2.5 text-xs font-sans bg-[#0E1520] text-[#F1F5F9] border border-white/[0.06] rounded"
            >
              {ATHLETIC_DOMAINS.map((domainId) => (
                <option key={domainId} value={domainId}>
                  {ATHLETIC_DOMAIN_META[domainId].name}
                </option>
              ))}
            </select>
            <p className="font-sans text-[11px] text-[#94A3B8]">
              {ATHLETIC_DOMAIN_META[domain].xpSourcesSummary}
            </p>
          </div>

          {/* Escolha de Ícone */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
              Ícone
            </label>
            <div className="grid grid-cols-5 gap-2">
              {AVAILABLE_ICONS.map((item) => {
                const IconComponent = item.icon;
                const isSelected = icon === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setIcon(item.name)}
                    className={`p-3 rounded-lg flex items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-[#0E1520] border-2 text-white scale-105'
                        : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9]'
                    }`}
                    style={isSelected ? { borderColor: color, color } : undefined}
                  >
                    <IconComponent className="w-5 h-5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Escolha de Cor */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-xs text-[#CBD5E1] uppercase tracking-widest">
              Cor Neon de Destaque
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Cor ${c}`}
                />
              ))}
            </div>
          </div>

          {/* Botões */}
          <div className="flex gap-3 mt-2">
            <button
              type="button"
              className="flex-1 py-2.5 px-3 border border-white/[0.06] text-[#CBD5E1] hover:bg-[#0E1520] font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-colors"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !displayName.trim()}
              className="flex-1 py-2.5 px-3 bg-[#C8FF47] text-[#0E1520] hover:opacity-90 font-mono text-xs uppercase font-bold tracking-widest rounded-lg transition-all shadow-[0_0_15px_rgba(212,246,132,0.3)] disabled:opacity-50"
            >
              {isSubmitting ? 'Criando…' : 'Criar Esporte'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
