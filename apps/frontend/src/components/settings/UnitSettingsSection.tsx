import React from 'react';
import { Card } from '../ui/Card';
import { useSettings } from '../../hooks/useSettings';
import { Ruler, Scale, Clock, Globe, Eye } from 'lucide-react';
import type { DistanceUnit, WeightUnit, TimeFormat } from '@pacelog/shared';

const TIMEZONES = [
  { value: 'America/Bahia', label: 'Brasília / Salvador (GMT-3)' },
  { value: 'America/Sao_Paulo', label: 'São Paulo / Rio de Janeiro (GMT-3)' },
  { value: 'America/Manaus', label: 'Manaus (GMT-4)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco / Acre (GMT-5)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha (GMT-2)' },
  { value: 'Europe/Lisbon', label: 'Lisboa / Porto (GMT+0 / GMT+1)' },
  { value: 'Europe/Madrid', label: 'Madri (GMT+1 / GMT+2)' },
  { value: 'America/New_York', label: 'Nova York / Miami (ET)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles / Califórnia (PT)' },
  { value: 'UTC', label: 'UTC (Tempo Universal Coordenado)' },
];

export const UnitSettingsSection: React.FC = () => {
  const { settings, updateSettings, formatDistance, formatWeight, formatSpeed } = useSettings();

  if (!settings) return null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-sans text-lg font-bold text-[#F1F5F9] ">
          Unidades e Fuso Horário
        </h2>
        <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
          Configure as unidades de exibição para todas as telemetrias do app.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Unidade de Distância */}
        <Card className="p-5 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#F1F5F9]">
            <Ruler className="w-4 h-4 text-[#38BDF8]" />
            <span className="font-mono text-xs uppercase font-bold tracking-wider">
              Distância
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">Afeta corrida, ciclismo e natação.</p>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {(['km', 'mi'] as DistanceUnit[]).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => updateSettings({ distanceUnit: unit })}
                className={`py-2.5 px-3 rounded text-xs font-mono font-bold uppercase transition-all ${
                  settings.distanceUnit === unit
                    ? 'bg-[#38BDF8] text-[#0E1520] shadow-[0_0_15px_rgba(56,189,248,0.3)]'
                    : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9]'
                }`}
              >
                {unit === 'km' ? 'Quilômetros (km)' : 'Milhas (mi)'}
              </button>
            ))}
          </div>
        </Card>

        {/* Unidade de Peso */}
        <Card className="p-5 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#F1F5F9]">
            <Scale className="w-4 h-4 text-[#9B7BFF]" />
            <span className="font-mono text-xs uppercase font-bold tracking-wider">
              Carga e Peso
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">Afeta musculação e peso corporal.</p>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {(['kg', 'lb'] as WeightUnit[]).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => updateSettings({ weightUnit: unit })}
                className={`py-2.5 px-3 rounded text-xs font-mono font-bold uppercase transition-all ${
                  settings.weightUnit === unit
                    ? 'bg-[#9B7BFF] text-white shadow-[0_0_15px_rgba(168,85,247,0.3)]'
                    : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9]'
                }`}
              >
                {unit === 'kg' ? 'Quilos (kg)' : 'Libras (lb)'}
              </button>
            ))}
          </div>
        </Card>

        {/* Formato de Hora */}
        <Card className="p-5 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#F1F5F9]">
            <Clock className="w-4 h-4 text-[#C8FF47]" />
            <span className="font-mono text-xs uppercase font-bold tracking-wider">
              Formato de Horário
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">Exibição de hora nos treinos e histórico.</p>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {(['24h', '12h'] as TimeFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => updateSettings({ timeFormat: fmt })}
                className={`py-2.5 px-3 rounded text-xs font-mono font-bold uppercase transition-all ${
                  settings.timeFormat === fmt
                    ? 'bg-[#C8FF47] text-[#0E1520] shadow-[0_0_15px_rgba(212,246,132,0.3)]'
                    : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9]'
                }`}
              >
                {fmt === '24h' ? '24 Horas (22:30)' : '12 Horas (10:30 PM)'}
              </button>
            ))}
          </div>
        </Card>

        {/* Fuso Horário */}
        <Card className="p-5 bg-[#0D1C2D] border-white/[0.06] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[#F1F5F9]">
            <Globe className="w-4 h-4 text-[#FFB800]" />
            <span className="font-mono text-xs uppercase font-bold tracking-wider">
              Fuso Horário
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">Cálculo de sequências (streak) e relatórios diários.</p>
          <select
            className="w-full input-precision p-2.5 text-xs font-mono bg-[#0E1520] text-[#F1F5F9] border border-white/[0.06] rounded outline-none focus:border-[#C8FF47]"
            value={settings.timezone}
            onChange={(e) => updateSettings({ timezone: e.target.value })}
          >
            {TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </Card>
      </div>

      {/* Card de Preview em Tempo Real */}
      <Card className="p-5 bg-[#0E1520] border border-white/[0.06] rounded-xl flex flex-col gap-3">
        <div className="flex items-center gap-2 text-[#94A3B8]">
          <Eye className="w-4 h-4 text-[#C8FF47]" />
          <span className="font-mono text-[10px] uppercase tracking-widest font-bold text-[#CBD5E1]">
            Pré-visualização da Telemetria com suas Preferências
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="flex flex-col bg-[#0D1C2D] p-3 rounded border border-white/[0.06]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Distância</span>
            <span className="font-sans text-base font-bold text-[#38BDF8]">
              {formatDistance(10)}
            </span>
          </div>
          <div className="flex flex-col bg-[#0D1C2D] p-3 rounded border border-white/[0.06]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Velocidade</span>
            <span className="font-sans text-base font-bold text-[#10B981]">
              {formatSpeed(24.5)}
            </span>
          </div>
          <div className="flex flex-col bg-[#0D1C2D] p-3 rounded border border-white/[0.06]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Carga Total</span>
            <span className="font-sans text-base font-bold text-[#9B7BFF]">
              {formatWeight(80)}
            </span>
          </div>
          <div className="flex flex-col bg-[#0D1C2D] p-3 rounded border border-white/[0.06]">
            <span className="font-mono text-[9px] text-[#94A3B8] uppercase">Horário</span>
            <span className="font-sans text-base font-bold text-[#C8FF47]">
              {settings.timeFormat === '12h' ? '08:30 PM' : '20:30'}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
};
