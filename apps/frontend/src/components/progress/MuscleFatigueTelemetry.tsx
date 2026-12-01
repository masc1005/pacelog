import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { apiClient } from '../../lib/api';

export type MuscleFatigueRegion = {
  region: string;
  category?: 'muscle' | 'joint';
  fatigueScore: number;
  recoveryPercent: number;
  status: 'fresh' | 'recovering' | 'fatigued';
  sources: string[];
};

type Props = {
  compact?: boolean;
  className?: string;
};

const statusColor = {
  fresh: '#34D399',
  recovering: '#F59E0B',
  fatigued: '#FF6B4A',
} as const;

const JOINT_KEYS = new Set(['joelhos', 'quadris', 'tornozelos', 'cotovelos', 'punhos']);

const labels: Record<string, string> = {
  quadriceps: 'Quadríceps',
  posteriores: 'Posteriores',
  panturrilhas: 'Panturrilhas',
  joelhos: 'Joelhos',
  quadris: 'Quadris',
  tornozelos: 'Tornozelos',
  cotovelos: 'Cotovelos',
  punhos: 'Punhos',
  ombros: 'Ombros',
  costas: 'Costas',
  lombar: 'Lombar',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebracos: 'Antebraços',
  pegada: 'Pegada',
  core: 'Core',
  abdomen: 'Abdômen',
  gluteos: 'Glúteos',
  peito: 'Peito',
  corpo_inteiro: 'Corpo inteiro',
};

export const MuscleFatigueTelemetry: React.FC<Props> = ({ compact = false, className = '' }) => {
  const [regions, setRegions] = useState<MuscleFatigueRegion[]>([]);

  useEffect(() => {
    apiClient<{ regions: MuscleFatigueRegion[] }>('/api/progress/muscle-fatigue')
      .then((data) => setRegions(data.regions ?? []))
      .catch(() => setRegions([]));
  }, []);

  if (regions.length === 0) return null;

  const muscleRegions = regions.filter(
    (r) => (r.category ?? (JOINT_KEYS.has(r.region) ? 'joint' : 'muscle')) === 'muscle'
  );
  const jointRegions = regions.filter(
    (r) => (r.category ?? (JOINT_KEYS.has(r.region) ? 'joint' : 'muscle')) === 'joint'
  );

  const renderGrid = (items: MuscleFatigueRegion[]) => (
    <div className="grid grid-cols-2 gap-2.5">
      {items.map((region) => (
        <div key={region.region} className="rounded-xl bg-[#151E2C] px-3 py-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-sans text-xs font-medium text-[#F1F5F9]">
              {labels[region.region] ?? region.region}
            </span>
            <span
              className="shrink-0 font-mono text-[11px] font-semibold"
              style={{ color: statusColor[region.status] }}
              title={`${region.recoveryPercent}% recuperado (fadiga: ${region.fatigueScore}%)`}
            >
              {region.recoveryPercent}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#070B11]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${region.recoveryPercent}%`,
                backgroundColor: statusColor[region.status],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <section
      className={`rounded-2xl border border-white/[0.06] bg-[#0E1520] ${
        compact ? 'p-3.5' : 'p-5'
      } flex flex-col gap-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#34D399]" />
          <h2 className="font-sans text-sm font-semibold text-[#F1F5F9]">
            Recuperação Muscular & Articular
          </h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
          Janela 72h
        </span>
      </div>

      <div className="flex flex-col gap-3.5">
        {muscleRegions.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Grupos Musculares
            </span>
            {renderGrid(muscleRegions)}
          </div>
        )}

        {jointRegions.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Articulações
            </span>
            {renderGrid(jointRegions)}
          </div>
        )}
      </div>
    </section>
  );
};
