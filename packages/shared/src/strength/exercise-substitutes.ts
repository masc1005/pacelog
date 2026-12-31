import type {
  ExerciseMovementPattern,
  ExerciseSubstitutionReason,
} from './strength.enums.js';
import type {
  ExerciseSubstituteCandidateDTO,
  ExerciseSubstituteLastPerformance,
} from './strength.types.js';

export const SUBSTITUTION_REASON_LABELS_PT: Record<ExerciseSubstitutionReason, string> = {
  equipment_busy: 'Máquina ocupada',
  equipment_unavailable: 'Sem equipamento',
  discomfort: 'Desconforto',
  preference: 'Preferência',
  other: 'Outro',
};

export const EQUIPMENT_LABELS_PT: Record<string, string> = {
  barra: 'Barra',
  halteres: 'Halteres',
  maquina: 'Máquina',
  cabo: 'Polia / Cabo',
  smith: 'Smith',
  peso_corporal: 'Peso Corporal',
  kettlebell: 'Kettlebell',
  elastico: 'Elástico',
  outro: 'Outro',
};

/**
 * Mapa biomecânico canônico para todos os exercícios do catálogo do sistema.
 * Permite recomendar substitutos com o mesmo gesto motor (ex.: Supino Inclinado Máquina -> Halteres/Barra/Smith)
 * com custo zero de IA e funcionamento 100% offline.
 */
export const SYSTEM_EXERCISE_MOVEMENT_PATTERNS: Record<string, ExerciseMovementPattern> = {
  // PEITO
  supino_reto_barra: 'horizontal_press_flat',
  supino_reto_halteres: 'horizontal_press_flat',
  supino_reto_smith: 'horizontal_press_flat',
  supino_reto_maquina: 'horizontal_press_flat',
  flexao_braco: 'horizontal_press_flat',
  supino_inclinado_barra: 'horizontal_press_incline',
  supino_inclinado_halteres: 'horizontal_press_incline',
  supino_inclinado_smith: 'horizontal_press_incline',
  supino_inclinado_maquina: 'horizontal_press_incline',
  flexao_declinada: 'horizontal_press_incline',
  supino_declinado_barra: 'horizontal_press_decline',
  supino_declinado_halteres: 'horizontal_press_decline',
  paralelas_peito: 'horizontal_press_decline',
  crucifixo_reto_halteres: 'chest_fly',
  crucifixo_inclinado_halteres: 'chest_fly',
  crucifixo_maquina: 'chest_fly',
  crossover_polia_alta: 'chest_fly',
  crossover_polia_media: 'chest_fly',
  crossover_polia_baixa: 'chest_fly',
  pullover_halter: 'lat_pullover',

  // COSTAS
  puxada_frente_polia: 'vertical_pull',
  puxada_frente_triangulo: 'vertical_pull',
  puxada_supinada_polia: 'vertical_pull',
  puxada_articulada_maquina: 'vertical_pull',
  barra_fixa: 'vertical_pull',
  barra_fixa_supinada: 'vertical_pull',
  barra_fixa_graviton: 'vertical_pull',
  remada_curvada_barra: 'horizontal_row',
  remada_curvada_supinada: 'horizontal_row',
  remada_curvada_halteres: 'horizontal_row',
  remada_serrote_halter: 'horizontal_row',
  remada_baixa_triangulo: 'horizontal_row',
  remada_baixa_barra: 'horizontal_row',
  remada_cavalinho_barra_t: 'horizontal_row',
  remada_maquina_articulada: 'horizontal_row',
  pulldown_corda: 'lat_pullover',
  pulldown_barra: 'lat_pullover',
  levantamento_terra: 'hip_hinge',
  encolhimento_barra: 'traps_shrug',
  encolhimento_halteres: 'traps_shrug',
  encolhimento_smith: 'traps_shrug',
  hiperextensao_lombar: 'lower_back_extension',

  // OMBROS
  desenvolvimento_militar_barra: 'vertical_press',
  desenvolvimento_halteres: 'vertical_press',
  desenvolvimento_smith: 'vertical_press',
  desenvolvimento_maquina: 'vertical_press',
  desenvolvimento_arnold: 'vertical_press',
  elevacao_lateral_halteres: 'lateral_raise',
  elevacao_lateral_polia: 'lateral_raise',
  elevacao_lateral_maquina: 'lateral_raise',
  elevacao_lateral_inclinada: 'lateral_raise',
  elevacao_frontal_halteres: 'front_raise',
  elevacao_frontal_barra: 'front_raise',
  elevacao_frontal_polia: 'front_raise',
  crucifixo_invertido_halteres: 'rear_delt',
  crucifixo_invertido_maquina: 'rear_delt',
  face_pull_polia: 'rear_delt',
  remada_alta_barra: 'upright_row',
  remada_alta_polia: 'upright_row',

  // BÍCEPS & ANTEBRAÇO
  rosca_direta_barra: 'biceps_curl',
  rosca_direta_barra_w: 'biceps_curl',
  rosca_direta_polia: 'biceps_curl',
  rosca_alternada_halteres: 'biceps_curl',
  rosca_inclinada_45: 'biceps_curl',
  rosca_concentrada_halter: 'biceps_curl',
  rosca_martelo_halteres: 'biceps_hammer',
  rosca_martelo_polia: 'biceps_hammer',
  rosca_scott_barra_w: 'biceps_preacher',
  rosca_scott_halter: 'biceps_preacher',
  rosca_scott_maquina: 'biceps_preacher',
  rosca_spider: 'biceps_preacher',
  rosca_inversa_barra: 'forearm',
  flexao_punho_barra: 'forearm',
  extensao_punho_barra: 'forearm',

  // TRÍCEPS
  triceps_corda_polia: 'triceps_pushdown',
  triceps_barra_polia: 'triceps_pushdown',
  triceps_barra_v_polia: 'triceps_pushdown',
  triceps_maquina: 'triceps_pushdown',
  triceps_testa_barra: 'triceps_extension_lying',
  triceps_testa_halteres: 'triceps_extension_lying',
  triceps_testa_polia: 'triceps_extension_lying',
  triceps_frances_halter: 'triceps_overhead',
  triceps_frances_bilateral: 'triceps_overhead',
  triceps_frances_polia: 'triceps_overhead',
  triceps_coice_halter: 'triceps_kickback',
  triceps_coice_polia: 'triceps_kickback',
  triceps_paralelas: 'triceps_compound',
  triceps_banco: 'triceps_compound',
  supino_fechado_barra: 'triceps_compound',

  // QUADRÍCEPS
  agachamento_livre: 'quad_squat',
  agachamento_frontal_barra: 'quad_squat',
  agachamento_smith: 'quad_squat',
  agachamento_hack: 'quad_squat',
  agachamento_goblet: 'quad_squat',
  agachamento_sumo: 'quad_squat',
  agachamento_bulgaro_halteres: 'quad_lunge',
  agachamento_bulgaro_smith: 'quad_lunge',
  passada_avanco_halteres: 'quad_lunge',
  passada_avanco_barra: 'quad_lunge',
  afundo_smith: 'quad_lunge',
  leg_press_45: 'quad_leg_press',
  leg_press_horizontal: 'quad_leg_press',
  cadeira_extensora: 'quad_extension',
  sissy_squat: 'quad_extension',
  cadeira_adutora: 'hip_adduction',

  // POSTERIORES
  cadeira_flexora: 'hamstring_curl',
  mesa_flexora: 'hamstring_curl',
  flexora_em_pe_unilateral: 'hamstring_curl',
  flexao_nordica: 'hamstring_curl',
  stiff_barra: 'hip_hinge',
  stiff_halteres: 'hip_hinge',
  stiff_smith: 'hip_hinge',
  rdl_barra: 'hip_hinge',
  rdl_halteres: 'hip_hinge',
  good_morning_barra: 'hip_hinge',

  // GLÚTEOS
  elevacao_pelvica: 'glute_thrust',
  elevacao_pelvica_maquina: 'glute_thrust',
  elevacao_pelvica_smith: 'glute_thrust',
  cadeira_abdutora: 'glute_abduction',
  gluteo_quatro_apoios: 'glute_isolation',
  gluteo_polia_cabo: 'glute_isolation',
  gluteo_coice_maquina: 'glute_isolation',

  // PANTURRILHAS
  panturrilha_em_pe: 'calf_standing',
  panturrilha_em_pe_smith: 'calf_standing',
  panturrilha_leg_press: 'calf_standing',
  panturrilha_unilateral_halter: 'calf_standing',
  panturrilha_donkey: 'calf_standing',
  panturrilha_sentado: 'calf_seated',

  // ABDÔMEN
  abdominal_supra: 'ab_flexion_upper',
  abdominal_supra_declinado: 'ab_flexion_upper',
  abdominal_maquina: 'ab_flexion_upper',
  abdominal_crunch_polia: 'ab_flexion_upper',
  abdominal_ab_wheel: 'ab_flexion_upper',
  abdominal_infra_solo: 'ab_flexion_lower',
  abdominal_infra_pendurado: 'ab_flexion_lower',
  abdominal_infra_paralelas: 'ab_flexion_lower',
  prancha_isometrica: 'ab_isometric',
  prancha_lateral: 'ab_isometric',
  vacuum_abdominal: 'ab_isometric',
  russian_twist: 'ab_rotation',
  abdominal_bicicleta: 'ab_rotation',

  // CORPO INTEIRO
  kettlebell_swing: 'full_body_conditioning',
  clean_and_press: 'full_body_conditioning',
  snatch_barra: 'full_body_conditioning',
  thruster_barra: 'full_body_conditioning',
  thruster_halteres: 'full_body_conditioning',
  burpee: 'full_body_conditioning',
  farmers_walk: 'full_body_conditioning',
  medicine_ball_slam: 'full_body_conditioning',
};

/**
 * Padrões próximos (mesmo foco funcional) que ganham bônus intermediário
 * quando o padrão exato tem poucas opções disponíveis.
 */
const RELATED_MOVEMENT_PATTERNS: Partial<
  Record<ExerciseMovementPattern, readonly ExerciseMovementPattern[]>
> = {
  horizontal_press_flat: ['horizontal_press_incline', 'horizontal_press_decline', 'chest_fly'],
  horizontal_press_incline: ['horizontal_press_flat', 'chest_fly'],
  horizontal_press_decline: ['horizontal_press_flat', 'chest_fly'],
  vertical_pull: ['lat_pullover', 'horizontal_row'],
  horizontal_row: ['vertical_pull'],
  quad_squat: ['quad_leg_press', 'quad_lunge'],
  quad_leg_press: ['quad_squat', 'quad_lunge'],
  quad_lunge: ['quad_squat', 'quad_leg_press'],
  hamstring_curl: ['hip_hinge'],
  hip_hinge: ['hamstring_curl'],
  biceps_curl: ['biceps_preacher', 'biceps_hammer'],
  biceps_preacher: ['biceps_curl', 'biceps_hammer'],
  biceps_hammer: ['biceps_curl'],
  triceps_pushdown: ['triceps_extension_lying', 'triceps_overhead', 'triceps_kickback'],
  triceps_extension_lying: ['triceps_overhead', 'triceps_pushdown'],
  triceps_overhead: ['triceps_extension_lying', 'triceps_pushdown'],
  calf_standing: ['calf_seated'],
  calf_seated: ['calf_standing'],
};

function normalizeText(raw?: string): string {
  return (raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Resolve o padrão de movimento de um exercício do sistema ou customizado.
 */
export function resolveExerciseMovementPattern(exercise: {
  key?: string;
  name?: string;
  primaryMuscleGroup?: string;
  type?: string;
}): ExerciseMovementPattern | null {
  if (exercise.key && SYSTEM_EXERCISE_MOVEMENT_PATTERNS[exercise.key]) {
    return SYSTEM_EXERCISE_MOVEMENT_PATTERNS[exercise.key];
  }

  const text = normalizeText(`${exercise.key ?? ''} ${exercise.name ?? ''}`);
  const muscle = normalizeText(exercise.primaryMuscleGroup);

  if (muscle === 'peito') {
    if (/inclinad/.test(text)) return 'horizontal_press_incline';
    if (/declinad|paralela|dip/.test(text)) return 'horizontal_press_decline';
    if (/crucifixo|peck|crossover|voador|fly/.test(text)) return 'chest_fly';
    if (/pullover/.test(text)) return 'lat_pullover';
    if (/supino|press|flexao/.test(text)) return 'horizontal_press_flat';
  }
  if (muscle === 'costas') {
    if (/puxada|pulley|barra fixa|pull.?up|chin.?up|graviton/.test(text)) return 'vertical_pull';
    if (/remada|row|serrote|cavalinho/.test(text)) return 'horizontal_row';
    if (/pulldown|pullover/.test(text)) return 'lat_pullover';
    if (/encolhimento|shrug/.test(text)) return 'traps_shrug';
    if (/terra|deadlift/.test(text)) return 'hip_hinge';
    if (/hiperextens|lombar/.test(text)) return 'lower_back_extension';
  }
  if (muscle === 'ombros') {
    if (/desenvolvimento|militar|arnold|press/.test(text)) return 'vertical_press';
    if (/lateral/.test(text)) return 'lateral_raise';
    if (/frontal/.test(text)) return 'front_raise';
    if (/invertid|posterior|face pull|crucifixo/.test(text)) return 'rear_delt';
    if (/remada alta/.test(text)) return 'upright_row';
  }
  if (muscle === 'biceps') {
    if (/martelo|hammer/.test(text)) return 'biceps_hammer';
    if (/scott|spider|preacher/.test(text)) return 'biceps_preacher';
    if (/punho|inversa|antebraco/.test(text)) return 'forearm';
    if (/rosca|curl/.test(text)) return 'biceps_curl';
  }
  if (muscle === 'triceps') {
    if (/testa|skull/.test(text)) return 'triceps_extension_lying';
    if (/frances|overhead|acima/.test(text)) return 'triceps_overhead';
    if (/coice|kickback/.test(text)) return 'triceps_kickback';
    if (/paralela|mergulho|banco|fechado|dip/.test(text)) return 'triceps_compound';
    if (/polia|corda|barra|pulley|maquina/.test(text)) return 'triceps_pushdown';
  }
  if (muscle === 'quadriceps') {
    if (/extensor|sissy/.test(text)) return 'quad_extension';
    if (/leg press/.test(text)) return 'quad_leg_press';
    if (/adutor/.test(text)) return 'hip_adduction';
    if (/bulgar|avanco|passada|afundo|lunge/.test(text)) return 'quad_lunge';
    if (/agachamento|squat|hack/.test(text)) return 'quad_squat';
  }
  if (muscle === 'posteriores') {
    if (/flexor|nordic/.test(text)) return 'hamstring_curl';
    if (/stiff|rdl|romeno|good morning|bom dia|terra/.test(text)) return 'hip_hinge';
  }
  if (muscle === 'gluteos') {
    if (/pelvica|hip thrust/.test(text)) return 'glute_thrust';
    if (/abdutor/.test(text)) return 'glute_abduction';
    return 'glute_isolation';
  }
  if (muscle === 'panturrilhas') {
    if (/sentad|soleo/.test(text)) return 'calf_seated';
    return 'calf_standing';
  }
  if (muscle === 'abdomen') {
    if (/prancha|plank|vacuum/.test(text)) return 'ab_isometric';
    if (/infra|pendurad|elevacao de perna/.test(text)) return 'ab_flexion_lower';
    if (/twist|bicicleta|obliqu/.test(text)) return 'ab_rotation';
    return 'ab_flexion_upper';
  }

  return null;
}

export interface SubstituteCatalogExercise {
  id?: string;
  key: string;
  name: string;
  primaryMuscleGroup: string;
  secondaryMuscleGroups?: string[];
  equipment: string;
  type: string;
}

export interface RankExerciseSubstitutesParams {
  source: {
    key: string;
    name?: string;
    primaryMuscleGroup?: string;
    equipment?: string;
    type?: string;
  };
  catalog: readonly SubstituteCatalogExercise[];
  excludeKeys?: readonly string[];
  /** Equipamento a evitar/despriorizar (por padrão, o equipamento do exercício original) */
  avoidEquipment?: string | null;
  /** Se informado, restringe estritamente a um equipamento específico */
  equipmentFilter?: string | null;
  /** Se true, oculta opções com o mesmo equipamento de avoidEquipment */
  strictAvoidEquipment?: boolean;
  lastPerformanceByKey?: ReadonlyMap<string, ExerciseSubstituteLastPerformance>;
  blockedMuscleGroups?: ReadonlySet<string>;
  limit?: number;
}

/**
 * Ranqueia exercícios substitutos de forma determinística combinando:
 * 1. Mesmo padrão de movimento biomecânico (direct match)
 * 2. Equipamento diferente do ocupado
 * 3. Mesmo tipo (composto vs isolador)
 * 4. Histórico prévio do atleta (carga conhecida)
 * 5. Proteção contra lesões ativas
 */
export function rankExerciseSubstitutes(
  params: RankExerciseSubstitutesParams
): ExerciseSubstituteCandidateDTO[] {
  const {
    source,
    catalog,
    excludeKeys = [],
    avoidEquipment,
    equipmentFilter,
    strictAvoidEquipment = false,
    lastPerformanceByKey,
    blockedMuscleGroups,
    limit = 20,
  } = params;

  const excludedSet = new Set<string>([source.key, ...excludeKeys]);
  const sourceFromCatalog = catalog.find((c) => c.key === source.key);
  const sourceMuscle = normalizeText(
    source.primaryMuscleGroup ?? sourceFromCatalog?.primaryMuscleGroup
  );
  const sourceEquipment = normalizeText(
    source.equipment ?? sourceFromCatalog?.equipment
  );
  const sourceType = normalizeText(source.type ?? sourceFromCatalog?.type);
  const effectiveAvoidEquipment = normalizeText(
    avoidEquipment !== undefined ? (avoidEquipment ?? '') : sourceEquipment
  );
  const normalizedEquipmentFilter = normalizeText(equipmentFilter ?? '');

  const sourcePattern = resolveExerciseMovementPattern({
    key: source.key,
    name: source.name ?? sourceFromCatalog?.name,
    primaryMuscleGroup: sourceMuscle,
    type: sourceType,
  });
  const relatedPatterns = sourcePattern
    ? new Set(RELATED_MOVEMENT_PATTERNS[sourcePattern] ?? [])
    : new Set<ExerciseMovementPattern>();

  const candidates: ExerciseSubstituteCandidateDTO[] = [];

  for (const item of catalog) {
    if (excludedSet.has(item.key)) continue;

    const itemMuscle = normalizeText(item.primaryMuscleGroup);
    if (sourceMuscle && itemMuscle !== sourceMuscle) continue;

    const itemEquipment = normalizeText(item.equipment);
    if (normalizedEquipmentFilter && itemEquipment !== normalizedEquipmentFilter) {
      continue;
    }
    if (
      strictAvoidEquipment &&
      effectiveAvoidEquipment &&
      itemEquipment === effectiveAvoidEquipment
    ) {
      continue;
    }

    const itemPattern = resolveExerciseMovementPattern(item);
    const isDirectPattern = Boolean(sourcePattern && itemPattern && itemPattern === sourcePattern);
    const isRelatedPattern = Boolean(!isDirectPattern && itemPattern && relatedPatterns.has(itemPattern));

    let score = 0;
    if (isDirectPattern) {
      score += 60;
    } else if (isRelatedPattern) {
      score += 28;
    }

    const isDifferentEquipment = Boolean(
      effectiveAvoidEquipment && itemEquipment && itemEquipment !== effectiveAvoidEquipment
    );
    if (isDifferentEquipment) {
      score += 25;
    }

    if (sourceType && normalizeText(item.type) === sourceType) {
      score += 15;
    }

    const lastPerformance = lastPerformanceByKey?.get(item.key) ?? null;
    if (lastPerformance && (lastPerformance.load != null || lastPerformance.reps != null)) {
      score += 10;
    }

    const itemGroups = [itemMuscle, ...(item.secondaryMuscleGroups ?? []).map(normalizeText)];
    const hasInjuryConflict = Boolean(
      blockedMuscleGroups &&
        blockedMuscleGroups.size > 0 &&
        itemGroups.some((g) => blockedMuscleGroups.has(g))
    );
    if (hasInjuryConflict) {
      score -= 80;
    }

    const equipLabel = EQUIPMENT_LABELS_PT[itemEquipment] ?? item.equipment;
    const matchTier: 'direct' | 'same_muscle' = isDirectPattern ? 'direct' : 'same_muscle';
    const reasonLabel = isDirectPattern
      ? `Mesmo padrão • ${equipLabel}`
      : isRelatedPattern
        ? `Padrão similar • ${equipLabel}`
        : `Mesmo grupamento • ${equipLabel}`;

    candidates.push({
      exercise: {
        id: item.id,
        key: item.key,
        name: item.name,
        primaryMuscleGroup: item.primaryMuscleGroup,
        secondaryMuscleGroups: item.secondaryMuscleGroups,
        equipment: item.equipment,
        type: item.type,
      },
      matchTier,
      movementPattern: itemPattern,
      score,
      reasonLabel,
      lastPerformance,
      hasInjuryConflict,
    });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.exercise.name.localeCompare(b.exercise.name, 'pt-BR');
  });

  return candidates.slice(0, limit);
}
