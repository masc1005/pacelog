import React, { useState } from 'react';
import { Plus, X, BookOpen } from 'lucide-react';

export const SPORT_TECHNIQUE_PRESETS: Record<string, string[]> = {
  jiujitsu: [
    'Passagem Toreando',
    'Guarda De La Riva',
    'Meia-Guarda',
    'Guarda Fechada',
    'Guarda Aranha / Laço',
    'Raspagem de Gancho',
    'Passagem Emborcada',
    'Armlock',
    'Triângulo',
    'Kimura / Americana',
    'Mata-Leão / Costas',
    'Estrangulamento Cruzado',
    'Guilhotina',
    'Queda (Double/Single Leg)',
    'Defesa de Passagem',
  ],
  boxing: [
    'Jab-Direto (1-2)',
    'Jab-Direto-Cruzado (1-2-3)',
    'Pêndulo e Esquiva',
    'Footwork / Movimentação',
    'Contra-golpe (Counter)',
    'Uppercut e Curta Distância',
    'Golpes na Linha de Cintura',
    'Bloqueio e Guarda Alta',
    'Saída Lateral / Pivô',
    'Combinação no Saco',
    'Manopla de Velocidade',
    'Controle de Distância',
  ],
  futevolei: [
    'Recepção de Peito',
    'Levantada de Peito',
    'Levantada de Cabeça',
    'Shark Attack',
    'Pingifongo (Curta)',
    'Ataque de Cabeça',
    'Diagonal Curta',
    'Paralela',
    'Saque com Efeito',
    'Defesa / Cobertura de Quadra',
    'Chapa / Colocada',
    'Ombro',
  ],
};

interface TechniqueSelectorProps {
  sportKey: 'jiujitsu' | 'boxing' | 'futevolei';
  selected: string[];
  onChange: (techniques: string[]) => void;
  accentColor?: string;
}

export const TechniqueSelector: React.FC<TechniqueSelectorProps> = ({
  sportKey,
  selected = [],
  onChange,
  accentColor = '#C8FF47',
}) => {
  const [customInput, setCustomInput] = useState('');
  const presets = SPORT_TECHNIQUE_PRESETS[sportKey] || [];

  const normalizedSelected = Array.isArray(selected) ? selected : [];

  const handleToggle = (tech: string) => {
    const exists = normalizedSelected.some(
      (item) => item.toLowerCase() === tech.toLowerCase()
    );
    if (exists) {
      onChange(
        normalizedSelected.filter(
          (item) => item.toLowerCase() !== tech.toLowerCase()
        )
      );
    } else {
      onChange([...normalizedSelected, tech]);
    }
  };

  const handleAddCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;

    // Suporta adicionar múltiplos separados por vírgula
    const parts = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const next = [...normalizedSelected];
    for (const part of parts) {
      const exists = next.some((item) => item.toLowerCase() === part.toLowerCase());
      if (!exists) {
        next.push(part);
      }
    }

    onChange(next);
    setCustomInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustom();
    }
  };

  // Técnicas customizadas que não estão nos presets padrão
  const customSelected = normalizedSelected.filter(
    (item) => !presets.some((p) => p.toLowerCase() === item.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-3 p-3.5 sm:p-4 bg-[#0E1520] border border-white/[0.06] rounded-xl col-span-full min-w-0 w-full max-w-full overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#CBD5E1] font-bold">
            Diário Técnico • Fundamentos Praticados
          </span>
        </div>
        {normalizedSelected.length > 0 && (
          <span
            className="font-mono text-[10px] px-2 py-0.5 rounded-full border font-bold shrink-0"
            style={{
              color: accentColor,
              borderColor: `${accentColor}40`,
              backgroundColor: `${accentColor}15`,
            }}
          >
            {normalizedSelected.length} selecionado{normalizedSelected.length > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Chips de Presets da Modalidade */}
      <div className="flex flex-wrap gap-1.5 min-w-0">
        {presets.map((tech) => {
          const isSelected = normalizedSelected.some(
            (item) => item.toLowerCase() === tech.toLowerCase()
          );
          return (
            <button
              key={tech}
              type="button"
              onClick={() => handleToggle(tech)}
              className={`px-2.5 py-1.5 rounded-lg font-sans text-xs font-medium leading-tight border transition-all cursor-pointer select-none max-w-full text-left ${
                isSelected
                  ? 'text-[#070B11] font-semibold shadow-sm'
                  : 'bg-[#151E2C] text-[#CBD5E1] border-white/[0.06] hover:border-white/20 hover:text-[#F1F5F9]'
              }`}
              style={
                isSelected
                  ? {
                      backgroundColor: accentColor,
                      borderColor: accentColor,
                    }
                  : undefined
              }
            >
              {tech}
            </button>
          );
        })}
      </div>

      {/* Chips customizados adicionados pelo atleta */}
      {customSelected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06] min-w-0">
          {customSelected.map((tech) => (
            <span
              key={tech}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-sans text-xs font-semibold text-[#070B11] max-w-full"
              style={{ backgroundColor: accentColor }}
            >
              <span className="truncate">{tech}</span>
              <button
                type="button"
                onClick={() => handleToggle(tech)}
                className="hover:opacity-75 shrink-0 cursor-pointer"
                aria-label={`Remover fundamento ${tech}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Input para adicionar técnica/fundamento customizado (blindado contra overflow iOS 16px) */}
      <div className="flex items-stretch gap-2 mt-1 min-w-0 w-full">
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Adicionar fundamento..."
          className="flex-1 min-w-0 w-full bg-[#151E2C] border border-white/[0.06] focus:border-[#C8FF47] text-[#F1F5F9] placeholder:text-[#64748B] font-sans text-xs rounded-lg px-3 py-2 outline-none"
        />
        <button
          type="button"
          onClick={handleAddCustom}
          disabled={!customInput.trim()}
          className="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#151E2C] border border-white/[0.06] hover:border-[#C8FF47] text-[#F1F5F9] disabled:opacity-40 font-mono text-[11px] uppercase font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Adicionar</span>
        </button>
      </div>
    </div>
  );
};
