import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  computeShadowDelta,
  evaluateBossStrikes,
  type ExerciseProgressionGuide,
  type SessionBattleSnapshot,
} from '@pacelog/shared';
import { ShadowBossBar } from './ShadowBossBar';
import { ExerciseProgressionBanner } from './ExerciseProgressionBanner';
import { BossStrikeHitBanner } from './BossStrikeHitBanner';
import { BattleSummaryCard } from './BattleSummaryCard';

const FORBIDDEN_MEDICAL_REGEX =
  /risco de les[aã]o|zona de perigo|overtraining|diagn[oó]stico|prescri[cç][aã]o cl[ií]nica/i;

function makeSnapshot(overrides: Partial<SessionBattleSnapshot> = {}): SessionBattleSnapshot {
  return {
    mode: 'direct',
    bossGateId: 'boss-1',
    bossName: 'Colosso de Ferro',
    bossSubtitle: 'Sentinela da Forja',
    bossSportSlug: 'strength',
    initialHpPct: 62,
    maxSessionDamageCapPct: 25,
    minFloorHpPct: 0,
    healPerMissedStrikePct: 3,
    maxSessionHealCapPct: 9,
    readinessShieldActive: false,
    maxSessionBonusXp: 0,
    shadowReferenceVolumeKg: 4000,
    shadowSourceLabel: 'Última vez (18/12)',
    strikesStatus: 'ready',
    generatedAt: '2026-12-30T10:00:00.000Z',
    strikes: [
      {
        id: 'st-1',
        exerciseEntryId: 'ex-1',
        exerciseName: 'Supino Reto',
        conditionType: 'SET_LOAD_AND_REPS',
        title: 'Romper 82,5 kg',
        taunt: 'Mostre controle na barra!',
        targetWeightKg: 82.5,
        targetReps: 8,
        damagePct: 8,
        bonusXp: 0,
      },
      {
        id: 'st-2',
        exerciseEntryId: 'ex-2',
        exerciseName: 'Remada Curvada',
        conditionType: 'SET_REP_BREAKTHROUGH',
        title: '12 reps firmes',
        taunt: 'Sustente até a última repetição!',
        targetWeightKg: 60,
        targetReps: 12,
        damagePct: 9,
        bonusXp: 0,
      },
      {
        id: 'st-3',
        exerciseEntryId: 'ex-3',
        exerciseName: 'Desenvolvimento',
        conditionType: 'SET_CONTROLLED_RPE',
        title: 'Controle cirúrgico',
        taunt: 'Execute com precisão técnica!',
        targetWeightKg: 24,
        targetReps: 10,
        maxRpe: 8.5,
        damagePct: 8,
        bonusXp: 0,
      },
    ],
    ...overrides,
  };
}

describe('Boss Strikes, Modo Sombra e Guia de Sobrecarga — SSR Frontend', () => {
  it('renderiza ShadowBossBar (expandido, Flanco e Escudo de Recuperação) com VelocityAiIcon e sem linguagem médica', () => {
    const snapshot = makeSnapshot({ readinessShieldActive: true });
    const exercises = [
      { id: 'ex-1', sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }] },
    ];
    const shadow = computeShadowDelta(exercises, snapshot.shadowReferenceVolumeKg);
    const evaluation = evaluateBossStrikes(exercises, snapshot, { includeMissedHeal: false });

    const html = renderToStaticMarkup(
      <ShadowBossBar
        battleSnapshot={snapshot}
        shadowDelta={shadow}
        evaluation={evaluation}
        defaultExpanded
      />
    );

    expect(html).toContain('Colosso de Ferro');
    expect(html).toContain('GOLPE DIRETO');
    expect(html).toContain('1/3');
    expect(html).toContain('HP 54%');
    expect(html).toContain('Escudo de Recuperação ativo');
    expect(html).toContain('Desafios Táticos do Guardião');
    expect(html).toContain('svg'); // VelocityAiIcon presente
    expect(html).not.toMatch(FORBIDDEN_MEDICAL_REGEX);
  });

  it('renderiza ExerciseProgressionBanner nos estados pendente, golpe acertado e proteção ativa sem linguagem médica', () => {
    const guide: ExerciseProgressionGuide = {
      exerciseId: 'ex-1',
      action: 'increase_load',
      lastSummary: 'Última: 4×10 • 24 kg (RPE 8,0)',
      targetSummary: 'Alvo hoje: subir p/ 26 kg (8–10 reps)',
      lastBestWeightKg: 24,
      lastAvgReps: 10,
      lastAvgRpe: 8,
      lastValidVolumeKg: 960,
      suggestedWeightKg: 26,
      suggestedRepsMin: 8,
      suggestedRepsMax: 10,
      blockedByInjury: false,
    };
    const snapshot = makeSnapshot();

    const pendingHtml = renderToStaticMarkup(
      <ExerciseProgressionBanner
        guide={guide}
        evaluatedStrike={{
          strike: snapshot.strikes[0],
          completed: false,
          progressText: 'Meta: 82,5 kg × 8 reps',
        }}
        battleMode="direct"
      />
    );
    expect(pendingHtml).toContain('Última: 4×10 • 24 kg (RPE 8,0)');
    expect(pendingHtml).toContain('Alvo hoje: subir p/ 26 kg (8–10 reps)');
    expect(pendingHtml).toContain('Romper 82,5 kg');
    expect(pendingHtml).toContain('-8% HP');
    expect(pendingHtml).not.toMatch(FORBIDDEN_MEDICAL_REGEX);

    const hitHtml = renderToStaticMarkup(
      <ExerciseProgressionBanner
        guide={{ ...guide, blockedByInjury: true, action: 'consolidate', targetSummary: 'Proteção ativa: consolidar carga moderada sem forçar salto' }}
        evaluatedStrike={{
          strike: snapshot.strikes[0],
          completed: true,
          progressText: 'Alvo batido (82,5 kg × 8)',
        }}
        battleMode="direct"
        justCompletedStrike
      />
    );
    expect(hitHtml).toContain('✓ GOLPE ACERTADO');
    expect(hitHtml).toContain('Proteção ativa');
    expect(hitHtml).not.toMatch(FORBIDDEN_MEDICAL_REGEX);
  });

  it('renderiza BossStrikeHitBanner para acerto crítico, flanco 1% HP, nocaute e sombra XP', () => {
    const critHtml = renderToStaticMarkup(
      <BossStrikeHitBanner
        event={{
          id: '1',
          mode: 'direct',
          damagePct: 8,
          bonusXp: 0,
          isKnockout: false,
          flankFloorClamped: false,
          projectedHpPct: 54,
          title: 'Romper 82,5 kg',
        }}
      />
    );
    expect(critHtml).toContain('ACERTO CRÍTICO! -8% HP');
    expect(critHtml).not.toContain('transform-gpu');

    const koHtml = renderToStaticMarkup(
      <BossStrikeHitBanner
        event={{
          id: '2',
          mode: 'direct',
          damagePct: 10,
          bonusXp: 0,
          isKnockout: true,
          flankFloorClamped: false,
          projectedHpPct: 0,
          title: 'Golpe Final',
        }}
      />
    );
    expect(koHtml).toContain('NOCAUTE PROJETADO! HP 0%');
  });

  it('renderiza BattleSummaryCard com saldo líquido (+3% HP contra-ataque), Escudo de Recuperação e Nocaute', () => {
    const snapshot = makeSnapshot({ initialHpPct: 62 });
    const exercises = [
      { id: 'ex-1', sets: [{ status: 'completed', type: 'working', load: 82.5, reps: 8 }] },
      { id: 'ex-2', sets: [{ status: 'completed', type: 'working', load: 60, reps: 12 }] },
    ];
    const evalNet = evaluateBossStrikes(exercises, snapshot, { includeMissedHeal: true });
    const shadow = computeShadowDelta(exercises, 1000);

    const netHtml = renderToStaticMarkup(
      <BattleSummaryCard
        battleSnapshot={snapshot}
        liveEvaluation={evalNet}
        liveShadowDelta={shadow}
      />
    );
    expect(netHtml).toContain('2/3 golpes (-17% HP)');
    expect(netHtml).toContain('1 não cumprido (+3% HP)');
    expect(netHtml).toContain('-14% HP líquido');
    expect(netHtml).toContain('62% → 48% HP');
    expect(netHtml).toContain('Sombra Superada');
    expect(netHtml).not.toMatch(FORBIDDEN_MEDICAL_REGEX);

    const shieldHtml = renderToStaticMarkup(
      <BattleSummaryCard
        battleSnapshot={makeSnapshot({ readinessShieldActive: true, initialHpPct: 60 })}
        liveEvaluation={evaluateBossStrikes([], makeSnapshot({ readinessShieldActive: true, initialHpPct: 60 }), {
          includeMissedHeal: true,
        })}
        liveShadowDelta={shadow}
      />
    );
    expect(shieldHtml).toContain('Escudo de Recuperação bloqueou a cura do Boss hoje.');

    const koHtml = renderToStaticMarkup(
      <BattleSummaryCard
        battleSnapshot={makeSnapshot({ initialHpPct: 15 })}
        liveEvaluation={evaluateBossStrikes(exercises, makeSnapshot({ initialHpPct: 15 }), {
          includeMissedHeal: true,
        })}
        liveShadowDelta={shadow}
      />
    );
    expect(koHtml).toContain('Nocaute no Guardião! (0% HP — cura anulada)');
  });
});
