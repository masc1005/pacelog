import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  History,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  EQUIPMENT_LABELS_PT,
  SUBSTITUTION_REASON_LABELS_PT,
  rankExerciseSubstitutes,
  type Exercise,
  type ExerciseSubstituteCandidateDTO,
  type ExerciseSubstituteLastPerformance,
  type ExerciseSubstitutionReason,
  type StrengthExerciseEntry,
} from '@pacelog/shared';
import { AppBottomSheet } from '../../../components/ui/AppBottomSheet';
import { strengthApi } from '../../../services/strength.api';
import { getExerciseLibrary, searchCachedExercises } from '../services/exerciseCache.service';

const REASON_OPTIONS: ExerciseSubstitutionReason[] = [
  'equipment_busy',
  'equipment_unavailable',
  'discomfort',
  'preference',
];

const EQUIPMENT_FILTER_CHIPS: Array<{ value: string; label: string }> = [
  { value: 'other', label: 'Outro equip.' },
  { value: 'all', label: 'Todos' },
  { value: 'halteres', label: 'Halteres' },
  { value: 'cabo', label: 'Polia' },
  { value: 'barra', label: 'Barra' },
  { value: 'maquina', label: 'Máquina' },
  { value: 'smith', label: 'Smith' },
  { value: 'peso_corporal', label: 'Corporal' },
];

export interface SubstituteExerciseSelection {
  newExerciseKey: string;
  newExerciseNameSnapshot: string;
  primaryMuscleGroup?: string;
  equipment?: string;
  reason: ExerciseSubstitutionReason;
  previewLastPerformance?: ExerciseSubstituteLastPerformance | null;
}

interface SubstituteExerciseSheetProps {
  isOpen: boolean;
  exercise: StrengthExerciseEntry | null;
  existingExercises: StrengthExerciseEntry[];
  onConfirm: (selection: SubstituteExerciseSelection) => void;
  onClose: () => void;
}

function formatEquipmentLabel(equipment?: string): string {
  if (!equipment) return '';
  return EQUIPMENT_LABELS_PT[equipment.toLowerCase()] ?? equipment;
}

function formatLastPerformance(perf?: ExerciseSubstituteLastPerformance | null): string | null {
  if (!perf) return null;
  const parts: string[] = [];
  if (perf.load != null) {
    const unit =
      perf.loadUnit === 'bodyweight'
        ? 'PC'
        : perf.loadUnit === 'none'
          ? ''
          : (perf.loadUnit ?? 'kg');
    parts.push(unit ? `${perf.load} ${unit}` : `${perf.load}`);
  }
  if (perf.reps != null) {
    parts.push(`${perf.reps} reps`);
  }
  if (parts.length === 0) return null;
  return `Última: ${parts.join(' × ')}`;
}

export const SubstituteExerciseSheet: React.FC<SubstituteExerciseSheetProps> = ({
  isOpen,
  exercise,
  existingExercises,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState<ExerciseSubstitutionReason>('equipment_busy');
  const [equipmentMode, setEquipmentMode] = useState<string>('other');
  const [searchQuery, setSearchQuery] = useState('');
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [serverItems, setServerItems] = useState<ExerciseSubstituteCandidateDTO[]>([]);
  const [isLoadingLocal, setIsLoadingLocal] = useState(false);
  const [isLoadingServer, setIsLoadingServer] = useState(false);

  const excludeKeys = useMemo(() => {
    if (!exercise) return [];
    return existingExercises
      .filter((e) => e.id !== exercise.id)
      .map((e) => e.exerciseKey);
  }, [exercise, existingExercises]);

  const completedSetsCount = useMemo(() => {
    if (!exercise) return 0;
    return exercise.sets.filter((s) => s.status === 'completed').length;
  }, [exercise]);

  // Reinicia filtros quando abre para um novo exercício
  useEffect(() => {
    if (!isOpen || !exercise) return;
    setReason('equipment_busy');
    setEquipmentMode(exercise.equipment ? 'other' : 'all');
    setSearchQuery('');
    setServerItems([]);

    let cancelled = false;
    setIsLoadingLocal(true);
    getExerciseLibrary()
      .then((items) => {
        if (!cancelled) setLibrary(items);
      })
      .catch(() => {
        // Offline sem cache local: ainda tentaremos o endpoint de substitutos abaixo
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLocal(false);
      });

    setIsLoadingServer(true);
    strengthApi
      .getExerciseSubstitutes(exercise.exerciseKey, {
        excludeKeys,
        avoidEquipment: exercise.equipment,
        primaryMuscleGroup: exercise.primaryMuscleGroup,
        sourceName: exercise.exerciseNameSnapshot,
        strictAvoidEquipment: false,
        limit: 50,
      })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.items)) {
          setServerItems(res.items);
        }
      })
      .catch(() => {
        // Modo offline: mantém sugestões locais determinísticas normalmente
      })
      .finally(() => {
        if (!cancelled) setIsLoadingServer(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, exercise?.id]);

  // Mapas de enriquecimento vindos do servidor (última carga e alertas de lesão)
  const serverMeta = useMemo(() => {
    const lastPerfMap = new Map<string, ExerciseSubstituteLastPerformance>();
    const injuryConflictKeys = new Set<string>();
    for (const item of serverItems) {
      const key = item.exercise.key;
      if (item.lastPerformance) {
        lastPerfMap.set(key, item.lastPerformance);
      }
      if (item.hasInjuryConflict) {
        injuryConflictKeys.add(key);
      }
    }
    return { lastPerfMap, injuryConflictKeys };
  }, [serverItems]);

  // Catálogo unificado (cache local + itens do servidor caso cache local esteja vazio)
  const mergedCatalog = useMemo(() => {
    const byKey = new Map<
      string,
      {
        id?: string;
        key: string;
        name: string;
        primaryMuscleGroup: string;
        secondaryMuscleGroups?: string[];
        equipment: string;
        type: string;
      }
    >();
    for (const item of library) {
      byKey.set(item.key, {
        key: item.key,
        name: item.name,
        primaryMuscleGroup: item.primaryMuscleGroup,
        secondaryMuscleGroups: item.secondaryMuscleGroups,
        equipment: item.equipment,
        type: item.type,
      });
    }
    for (const item of serverItems) {
      const ex = item.exercise;
      if (!byKey.has(ex.key)) {
        byKey.set(ex.key, {
          id: ex.id,
          key: ex.key,
          name: ex.name,
          primaryMuscleGroup: ex.primaryMuscleGroup,
          secondaryMuscleGroups: ex.secondaryMuscleGroups,
          equipment: ex.equipment,
          type: ex.type,
        });
      }
    }
    return Array.from(byKey.values());
  }, [library, serverItems]);

  // Ranqueamento determinístico instantâneo
  const rankedCandidates = useMemo(() => {
    if (!exercise) return [];
    const strictAvoid = equipmentMode === 'other' && Boolean(exercise.equipment);
    const equipmentFilter =
      equipmentMode !== 'other' && equipmentMode !== 'all' ? equipmentMode : null;

    const ranked = rankExerciseSubstitutes({
      source: {
        key: exercise.exerciseKey,
        name: exercise.exerciseNameSnapshot,
        primaryMuscleGroup: exercise.primaryMuscleGroup,
        equipment: exercise.equipment,
      },
      catalog: mergedCatalog,
      excludeKeys,
      avoidEquipment: exercise.equipment,
      equipmentFilter,
      strictAvoidEquipment: strictAvoid,
      lastPerformanceByKey: serverMeta.lastPerfMap,
      limit: 30,
    });

    // Propaga sinalização de lesão ativa retornada pelo servidor e desprioriza candidatos com alerta
    return ranked
      .map((item) => {
        const hasConflict = serverMeta.injuryConflictKeys.has(item.exercise.key);
        return hasConflict
          ? { ...item, hasInjuryConflict: true, score: item.score - 80 }
          : item;
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.exercise.name.localeCompare(b.exercise.name, 'pt-BR');
      });
  }, [exercise, equipmentMode, mergedCatalog, excludeKeys, serverMeta]);

  const directCandidates = useMemo(
    () => rankedCandidates.filter((c) => c.matchTier === 'direct'),
    [rankedCandidates]
  );

  const sameMuscleCandidates = useMemo(
    () => rankedCandidates.filter((c) => c.matchTier !== 'direct'),
    [rankedCandidates]
  );

  // Busca livre no catálogo completo (permite trocar inclusive para outro músculo se o atleta quiser)
  const searchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || !exercise) return [];
    const excluded = new Set<string>([exercise.exerciseKey, ...excludeKeys]);
    return searchCachedExercises(trimmed, '', library)
      .filter((item) => !excluded.has(item.key))
      .slice(0, 25);
  }, [searchQuery, exercise, excludeKeys, library]);

  const originalRevertOption = useMemo(() => {
    if (!exercise?.substitutedFrom) return null;
    const origKey = exercise.substitutedFrom.exerciseKey;
    if (excludeKeys.includes(origKey)) return null;
    const found = mergedCatalog.find((c) => c.key === origKey);
    return {
      key: origKey,
      name: exercise.substitutedFrom.exerciseNameSnapshot,
      primaryMuscleGroup: found?.primaryMuscleGroup ?? exercise.primaryMuscleGroup,
      equipment: found?.equipment,
      lastPerformance: serverMeta.lastPerfMap.get(origKey) ?? null,
    };
  }, [exercise, excludeKeys, mergedCatalog, serverMeta]);

  function handleSelectCandidate(selection: Omit<SubstituteExerciseSelection, 'reason'>) {
    if (!exercise) return;
    if (completedSetsCount > 0) {
      const confirmed = window.confirm(
        `Este exercício já tem ${completedSetsCount} série(s) concluída(s).\n\nSubstituir por "${selection.newExerciseNameSnapshot}" vai zerar as séries deste exercício apenas neste treino (sua ficha original não será alterada). Deseja continuar?`
      );
      if (!confirmed) return;
    }

    onConfirm({
      ...selection,
      reason,
    });
  }

  const subtitle = exercise
    ? [
        exercise.exerciseNameSnapshot,
        exercise.primaryMuscleGroup,
        formatEquipmentLabel(exercise.equipment),
      ]
        .filter(Boolean)
        .join(' • ')
    : undefined;

  const isSearching = searchQuery.trim().length > 0;
  const isInitialLoading = isLoadingLocal && mergedCatalog.length === 0;

  return (
    <AppBottomSheet
      isOpen={isOpen && Boolean(exercise)}
      onClose={onClose}
      title="Substituir Exercício"
      subtitle={subtitle}
      icon={
        <div className="w-8 h-8 rounded-lg bg-[#C8FF47]/10 border border-[#C8FF47]/30 flex items-center justify-center">
          <ArrowLeftRight className="w-4 h-4 text-[#C8FF47]" />
        </div>
      }
      footer={
        <p className="font-mono text-[10px] text-[#94A3B8] text-center leading-relaxed">
          Substituição válida apenas para este treino — sua ficha original não será alterada.
        </p>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Aviso de séries concluídas que serão zeradas */}
        {completedSetsCount > 0 && (
          <div
            className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FFB800]/10 border border-[#FFB800]/30 text-[#FFB800]"
            role="status"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="font-sans text-xs leading-relaxed">
              Este exercício já tem{' '}
              <strong>
                {completedSetsCount} {completedSetsCount === 1 ? 'série concluída' : 'séries concluídas'}
              </strong>
              . Ao substituir, as séries serão zeradas para o novo exercício.
            </p>
          </div>
        )}

        {/* Atalho para reverter ao exercício original caso a máquina tenha liberado */}
        {originalRevertOption && (
          <button
            type="button"
            onClick={() =>
              handleSelectCandidate({
                newExerciseKey: originalRevertOption.key,
                newExerciseNameSnapshot: originalRevertOption.name,
                primaryMuscleGroup: originalRevertOption.primaryMuscleGroup,
                equipment: originalRevertOption.equipment,
                previewLastPerformance: originalRevertOption.lastPerformance,
              })
            }
            className="w-full text-left p-3 rounded-lg bg-sky-400/10 border border-sky-400/30 hover:bg-sky-400/15 transition-colors flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <RotateCcw className="w-4 h-4 text-sky-300 shrink-0" />
              <div className="min-w-0">
                <span className="block font-mono text-[10px] uppercase tracking-wider text-sky-300">
                  Voltar ao original da ficha
                </span>
                <span className="block font-sans text-sm font-bold text-[#F1F5F9] truncate">
                  {originalRevertOption.name}
                </span>
              </div>
            </div>
            <span className="font-mono text-[10px] uppercase font-bold text-sky-300 shrink-0">
              Reverter
            </span>
          </button>
        )}

        {/* Motivo da substituição */}
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
            Motivo
          </span>
          <div className="flex flex-wrap gap-1.5">
            {REASON_OPTIONS.map((opt) => {
              const active = reason === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setReason(opt)}
                  className={`px-2.5 py-1 rounded-[4px] font-mono text-[10px] uppercase font-bold tracking-wider border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C8FF47]/15 border-[#C8FF47]/50 text-[#C8FF47]'
                      : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {SUBSTITUTION_REASON_LABELS_PT[opt]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Busca rápida */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar outro exercício na biblioteca…"
            aria-label="Buscar exercício substituto"
            className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#151E2C] border border-white/[0.08] focus:border-[#C8FF47] text-[#F1F5F9] placeholder:text-[#64748B] font-sans text-sm outline-none"
          />
        </div>

        {/* Filtro de equipamento (oculto durante busca livre) */}
        {!isSearching && (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Equipamento disponível
            </span>
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {EQUIPMENT_FILTER_CHIPS.map((chip) => {
                // Oculta "Outro equip." se exercício original não tem equipamento definido
                if (chip.value === 'other' && !exercise?.equipment) return null;
                const active = equipmentMode === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => setEquipmentMode(chip.value)}
                    className={`shrink-0 px-2.5 py-1 rounded-[4px] font-mono text-[10px] uppercase font-bold tracking-wider border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#9B7BFF]/20 border-[#9B7BFF]/50 text-[#C4B5FD]'
                        : 'bg-[#151E2C] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Resultados */}
        {isInitialLoading ? (
          <div className="py-8 text-center font-mono text-xs text-[#94A3B8] animate-pulse">
            Carregando substitutos equivalentes…
          </div>
        ) : isSearching ? (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
              Resultados da biblioteca ({searchResults.length})
            </span>
            {searchResults.length === 0 ? (
              <p className="py-6 text-center font-mono text-xs text-[#64748B]">
                Nenhum exercício encontrado para &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
            ) : (
              searchResults.map((item) => {
                const lastPerf = serverMeta.lastPerfMap.get(item.key) ?? null;
                const lastPerfLabel = formatLastPerformance(lastPerf);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      handleSelectCandidate({
                        newExerciseKey: item.key,
                        newExerciseNameSnapshot: item.name,
                        primaryMuscleGroup: item.primaryMuscleGroup,
                        equipment: item.equipment,
                        previewLastPerformance: lastPerf,
                      })
                    }
                    className="w-full text-left p-3 rounded-lg bg-[#151E2C] border border-white/[0.06] hover:border-[#C8FF47]/40 hover:bg-[#192436] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
                        {item.name}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="font-mono text-[10px] uppercase text-[#9B7BFF]">
                          {item.primaryMuscleGroup}
                        </span>
                        <span className="font-mono text-[10px] text-[#94A3B8]">
                          • {formatEquipmentLabel(item.equipment)}
                        </span>
                        {lastPerfLabel && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#C8FF47]">
                            <History className="w-3 h-3" />
                            {lastPerfLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-[#64748B] shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Equivalentes diretos (mesmo padrão biomecânico) */}
            {directCandidates.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[#C8FF47]">
                    <Sparkles className="w-3 h-3" />
                    Equivalentes diretos
                  </span>
                  {isLoadingServer && (
                    <span className="font-mono text-[9px] text-[#64748B]">
                      Buscando cargas…
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  {directCandidates.map((candidate) => (
                    <CandidateRow
                      key={candidate.exercise.key}
                      candidate={candidate}
                      onSelect={() =>
                        handleSelectCandidate({
                          newExerciseKey: candidate.exercise.key,
                          newExerciseNameSnapshot: candidate.exercise.name,
                          primaryMuscleGroup: candidate.exercise.primaryMuscleGroup,
                          equipment: candidate.exercise.equipment,
                          previewLastPerformance: candidate.lastPerformance ?? null,
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Outras opções para o mesmo grupo muscular */}
            {sameMuscleCandidates.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#94A3B8]">
                  Outras opções para {exercise?.primaryMuscleGroup ?? 'este grupo'}
                </span>
                <div className="flex flex-col gap-2">
                  {sameMuscleCandidates.map((candidate) => (
                    <CandidateRow
                      key={candidate.exercise.key}
                      candidate={candidate}
                      onSelect={() =>
                        handleSelectCandidate({
                          newExerciseKey: candidate.exercise.key,
                          newExerciseNameSnapshot: candidate.exercise.name,
                          primaryMuscleGroup: candidate.exercise.primaryMuscleGroup,
                          equipment: candidate.exercise.equipment,
                          previewLastPerformance: candidate.lastPerformance ?? null,
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Estado vazio com atalho para remover filtro de equipamento */}
            {directCandidates.length === 0 && sameMuscleCandidates.length === 0 && (
              <div className="py-6 px-4 text-center rounded-lg border border-dashed border-white/[0.08] flex flex-col items-center gap-2">
                <p className="font-mono text-xs text-[#94A3B8]">
                  Nenhum substituto encontrado com este filtro de equipamento.
                </p>
                {equipmentMode !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setEquipmentMode('all')}
                    className="px-3 py-1.5 rounded bg-[#9B7BFF]/15 border border-[#9B7BFF]/40 text-[#C4B5FD] font-mono text-[10px] uppercase font-bold tracking-wider cursor-pointer"
                  >
                    Mostrar todos os equipamentos
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AppBottomSheet>
  );
};

interface CandidateRowProps {
  candidate: ExerciseSubstituteCandidateDTO;
  onSelect: () => void;
}

const CandidateRow: React.FC<CandidateRowProps> = ({ candidate, onSelect }) => {
  const lastPerfLabel = formatLastPerformance(candidate.lastPerformance);
  const equipmentLabel = formatEquipmentLabel(candidate.exercise.equipment);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full text-left p-3 rounded-lg bg-[#151E2C] border border-white/[0.06] hover:border-[#C8FF47]/40 hover:bg-[#192436] transition-colors flex items-center justify-between gap-3 cursor-pointer"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-sans text-sm font-semibold text-[#F1F5F9] truncate">
            {candidate.exercise.name}
          </span>
          {candidate.matchTier === 'direct' && (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#C8FF47]/10 text-[#C8FF47] border border-[#C8FF47]/25 font-mono text-[9px] uppercase font-bold tracking-wider shrink-0">
              Mesmo padrão
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {equipmentLabel && (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-white/[0.04] text-[#CBD5E1] font-mono text-[10px]">
              {equipmentLabel}
            </span>
          )}
          {lastPerfLabel && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#C8FF47]">
              <History className="w-3 h-3 shrink-0" />
              {lastPerfLabel}
            </span>
          )}
          {candidate.hasInjuryConflict && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#FFB800]/15 text-[#FFB800] border border-[#FFB800]/30 font-mono text-[9px] uppercase font-bold">
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              Atenção: lesão ativa
            </span>
          )}
        </div>
      </div>

      <span className="font-mono text-[10px] uppercase font-bold tracking-wider text-[#94A3B8] shrink-0">
        Trocar
      </span>
    </button>
  );
};
