import React, { useState, useEffect, useMemo } from 'react';
import type {
  Exercise,
  ExerciseEntryRole,
  ExerciseSearchParams,
  StrengthExerciseEntry,
} from '@pacelog/shared';
import { getPrimaryMuscleGroups, isStimulusExercise } from '@pacelog/shared';
import { Search, X, Dumbbell, Zap } from 'lucide-react';
import {
  getExerciseLibrary,
  searchCachedExercises,
} from '../services/exerciseCache.service';
import { strengthApi } from '../../../services/strength.api';

interface ExerciseSearchProps {
  onSelect: (exercise: Exercise, role: ExerciseEntryRole) => void;
  onClose: () => void;
  initialRole?: ExerciseEntryRole;
  existingExercises?: StrengthExerciseEntry[];
}

export const ExerciseSearch: React.FC<ExerciseSearchProps> = ({
  onSelect,
  onClose,
  initialRole = 'primary',
  existingExercises = [],
}) => {
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState('');
  const [selectedRole, setSelectedRole] = useState<ExerciseEntryRole>(initialRole);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);
  const [remoteResults, setRemoteResults] = useState<Exercise[] | null>(null);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  const muscleGroups = [
    { key: '', label: 'Todos' },
    { key: 'peito', label: 'Peito' },
    { key: 'costas', label: 'Costas' },
    { key: 'ombros', label: 'Ombros' },
    { key: 'biceps', label: 'Bíceps' },
    { key: 'triceps', label: 'Tríceps' },
    { key: 'quadriceps', label: 'Quadríceps' },
    { key: 'posteriores', label: 'Posteriores' },
    { key: 'gluteos', label: 'Glúteos' },
    { key: 'panturrilhas', label: 'Panturrilhas' },
    { key: 'abdomen', label: 'Abdômen' },
    { key: 'corpo_inteiro', label: 'Corpo inteiro' },
  ];

  // Foco atual da sessão (para sugestão inteligente de estímulo)
  const primaryExercisesCount = useMemo(
    () => existingExercises.filter((ex) => !isStimulusExercise(ex)).length,
    [existingExercises]
  );

  const primaryFocusGroups = useMemo(() => {
    if (primaryExercisesCount < 2) return [];
    return getPrimaryMuscleGroups(existingExercises).map((g) => g.toLowerCase().trim());
  }, [existingExercises, primaryExercisesCount]);

  const primaryFocusLabel = useMemo(() => {
    if (primaryFocusGroups.length === 0) return '';
    return primaryFocusGroups
      .map((g) => muscleGroups.find((m) => m.key === g)?.label ?? g)
      .join(', ');
  }, [primaryFocusGroups]);

  // 1. Carrega biblioteca em cache na montagem
  useEffect(() => {
    let mounted = true;
    getExerciseLibrary()
      .then((items) => {
        if (mounted) {
          setLibrary(items);
          setIsLoadingLibrary(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setIsLoadingLibrary(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // 2. Busca local instantânea a partir do cache
  const localResults = useMemo(() => {
    if (library.length === 0) return [];
    return searchCachedExercises(query, selectedMuscle, library);
  }, [query, selectedMuscle, library]);

  // 3. Fallback de busca remota caso não haja resultado local e haja termo digitado
  useEffect(() => {
    setRemoteResults(null);
    if (!query.trim() || localResults.length > 0) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingRemote(true);
      try {
        const params: ExerciseSearchParams = {
          query: query.trim(),
          muscleGroup: (selectedMuscle || undefined) as ExerciseSearchParams['muscleGroup'],
          limit: 40,
        };
        const result = await strengthApi.searchExercises(params);
        setRemoteResults(result.items || []);
      } catch {
        // falha silenciosa
      } finally {
        setIsSearchingRemote(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, selectedMuscle, localResults.length]);

  const displayedResults = remoteResults !== null ? remoteResults : localResults;
  const isBusy = isLoadingLibrary || isSearchingRemote;

  const isOffFocusBannerVisible = useMemo(() => {
    if (selectedRole !== 'primary' || primaryFocusGroups.length === 0) return false;
    if (selectedMuscle && !primaryFocusGroups.includes(selectedMuscle.toLowerCase())) {
      return true;
    }
    if (query.trim().length >= 2 && displayedResults.length > 0) {
      const topMuscle = displayedResults[0]?.primaryMuscleGroup?.toLowerCase().trim();
      return Boolean(topMuscle && !primaryFocusGroups.includes(topMuscle));
    }
    return false;
  }, [selectedRole, primaryFocusGroups, selectedMuscle, query, displayedResults]);

  return (
    <div
      className="flex flex-col bg-[#151E2C] border border-white/[0.06] rounded-xl w-full max-w-lg max-h-[82vh] shadow-[0_0_50px_rgba(0,0,0,0.6)] overflow-hidden"
      role="dialog"
      aria-label="Adicionar exercício"
      aria-modal="true"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06] bg-[#0E1520]">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
              selectedRole === 'stimulus'
                ? 'bg-sky-400/10 border-sky-400/25 text-sky-300'
                : 'bg-[#9B7BFF]/15 border-[#9B7BFF]/30 text-[#9B7BFF]'
            }`}
          >
            {selectedRole === 'stimulus' ? (
              <Zap className="w-4 h-4" />
            ) : (
              <Dumbbell className="w-4 h-4" />
            )}
          </div>
          <h2 className="font-sans text-base font-bold text-[#F1F5F9] ">
            {selectedRole === 'stimulus' ? 'Adicionar Estímulo' : 'Adicionar Exercício'}
          </h2>
        </div>
        <button
          id="btn-close-exercise-search"
          className="flex items-center justify-center w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#0E1520] transition-colors"
          onClick={onClose}
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Toggle Principal | ⚡ Estímulo */}
      <div className="px-4 pt-3 pb-1 bg-[#0E1520]/60">
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0E1520] border border-white/[0.06]"
          role="group"
          aria-label="Tipo de exercício na sessão"
        >
          <button
            type="button"
            id="toggle-role-primary"
            onClick={() => setSelectedRole('primary')}
            aria-pressed={selectedRole === 'primary'}
            className={`py-1.5 px-3 rounded-md font-mono text-[11px] uppercase tracking-wider font-bold transition-colors ${
              selectedRole === 'primary'
                ? 'bg-[#151E2C] text-[#F1F5F9] border border-white/[0.1]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Principal
          </button>
          <button
            type="button"
            id="toggle-role-stimulus"
            onClick={() => setSelectedRole('stimulus')}
            aria-pressed={selectedRole === 'stimulus'}
            className={`py-1.5 px-3 rounded-md font-mono text-[11px] uppercase tracking-wider font-bold transition-colors inline-flex items-center justify-center gap-1.5 ${
              selectedRole === 'stimulus'
                ? 'bg-sky-400/15 text-sky-300 border border-sky-400/30'
                : 'text-[#94A3B8] hover:text-sky-300'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Estímulo</span>
          </button>
        </div>
      </div>

      {/* Micro-atalho inteligente quando busca grupo fora do foco principal */}
      {isOffFocusBannerVisible && (
        <div className="px-4 pt-2 bg-[#0E1520]/60">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-400/10 border border-sky-400/25">
            <span className="font-sans text-xs text-sky-200 leading-snug">
              Grupo diferente do foco (<strong>{primaryFocusLabel}</strong>) — adicionar como Estímulo?
            </span>
            <button
              type="button"
              onClick={() => setSelectedRole('stimulus')}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/35 text-sky-200 font-mono text-[10px] uppercase font-bold tracking-wider transition-colors"
            >
              <Zap className="w-3 h-3" />
              <span>Estímulo</span>
            </button>
          </div>
        </div>
      )}

      {/* Campo de busca */}
      <div className="p-4 bg-[#0E1520]/60 border-b border-white/[0.06]">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-[#94A3B8] pointer-events-none" />
          <input
            id="exercise-search-input"
            type="text"
            className="w-full bg-[#0E1520] border border-white/[0.06] rounded-lg py-2.5 pl-10 pr-9 text-[#F1F5F9] placeholder-[#94A3B8] outline-none focus:border-[#9B7BFF] focus:ring-1 focus:ring-[#9B7BFF]/50 transition-all font-sans text-sm"
            placeholder="Buscar exercício (ex: supino, agachamento)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            aria-label="Buscar exercício"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 p-0.5 text-[#94A3B8] hover:text-[#F1F5F9] rounded"
              aria-label="Limpar busca"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filtros por grupo muscular */}
      <div
        className="flex items-center gap-1.5 px-4 py-3 overflow-x-auto border-b border-white/[0.06] bg-[#151E2C] scrollbar-none"
        role="group"
        aria-label="Filtrar por grupo muscular"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {muscleGroups.map((mg) => {
          const isSelected = selectedMuscle === mg.key;
          return (
            <button
              key={mg.key}
              id={`filter-muscle-${mg.key || 'all'}`}
              className={`shrink-0 px-3.5 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-wider font-semibold transition-all ${
                isSelected
                  ? 'bg-[#9B7BFF] text-white shadow-[0_0_12px_rgba(168,85,247,0.4)] scale-[1.02]'
                  : 'bg-[#0E1520] text-[#94A3B8] border border-white/[0.06] hover:text-[#F1F5F9] hover:border-[#454839]'
              }`}
              onClick={() => setSelectedMuscle(mg.key)}
              aria-pressed={isSelected}
            >
              {mg.label}
            </button>
          );
        })}
      </div>

      {/* Lista de resultados */}
      <div
        className="flex flex-col flex-1 overflow-y-auto bg-[#0E1520] divide-y divide-white/[0.05]/50 min-h-[220px]"
        role="listbox"
        aria-label="Exercícios encontrados"
        aria-busy={isBusy}
      >
        {isLoadingLibrary && (
          <div
            className="flex items-center justify-center p-8 font-mono text-xs text-[#94A3B8] animate-pulse uppercase tracking-widest"
            aria-hidden="true"
          >
            Carregando catálogo…
          </div>
        )}

        {!isLoadingLibrary && isSearchingRemote && (
          <div
            className="flex items-center justify-center p-8 font-mono text-xs text-[#94A3B8] animate-pulse uppercase tracking-widest"
            aria-hidden="true"
          >
            Buscando na biblioteca completa…
          </div>
        )}

        {!isBusy && displayedResults.length === 0 && (
          <div className="flex flex-col items-center justify-center p-8 text-center gap-1">
            <span className="font-mono text-sm text-[#F1F5F9]">Nenhum exercício encontrado</span>
            <span className="font-sans text-xs text-[#94A3B8]">
              Tente buscar por outro termo ou selecione "Todos".
            </span>
          </div>
        )}

        {!isLoadingLibrary &&
          displayedResults.map((exercise) => (
            <button
              key={exercise.key}
              id={`exercise-option-${exercise.key}`}
              className="flex items-center justify-between w-full px-5 py-3.5 hover:bg-[#151E2C]/70 transition-colors text-left group"
              onClick={() => onSelect(exercise, selectedRole)}
              role="option"
              aria-selected={false}
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-sans text-sm font-bold text-[#F1F5F9] group-hover:text-[#9B7BFF] transition-colors">
                  {exercise.name}
                </span>
                {exercise.equipment && (
                  <span className="font-sans text-[11px] text-[#94A3B8]">
                    {exercise.equipment}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {selectedRole === 'stimulus' && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-400/10 border border-sky-400/25 text-sky-300 font-mono text-[9px] uppercase font-bold tracking-widest">
                    <Zap className="w-2.5 h-2.5" />
                    ESTÍMULO
                  </span>
                )}
                {exercise.primaryMuscleGroup && (
                  <span className="px-2.5 py-1 rounded-md bg-[#0E1520] border border-white/[0.06] text-[#CBD5E1] font-mono text-[9px] uppercase font-bold tracking-widest group-hover:border-[#9B7BFF]/40 group-hover:text-[#9B7BFF] transition-colors">
                    {exercise.primaryMuscleGroup}
                  </span>
                )}
              </div>
            </button>
          ))}
      </div>
    </div>
  );
};
