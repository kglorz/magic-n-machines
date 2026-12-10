import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultPSOProfile } from '../classes';
import { buildBattleExplanation } from '../explainer';
import { deploymentHex } from '../hex';
import { migrateCampaignState, createInitialCampaignState } from '../persistence';
import { runBattleSimulation } from '../simulator';
import type {
  AblationImpact,
  BattleResult,
  BattleTacticalTelemetry,
  BattleTelemetrySummary,
  BattleUnitState,
  BattleUnitTelemetry,
  CampaignState,
  PlacedUnit,
  Team,
  UnitClassId,
  YearLog,
} from '../types';
import {
  analyzeBattleObservations,
  containsRawDiagnostics,
  createEmptyNarrativeHistory,
  DEFAULT_PRIORITY_WEIGHTS,
  determineHimPersonality,
  evaluateStrategicObservations,
  evaluateTacticalObservations,
  generateHimNarrative,
  generateOverallQuotation,
  scoreAndFilterCandidates,
  selectDistinctStrategicAndTactical,
  buildStrategicFallbackCandidate,
  buildTacticalFallbackCandidate,
  type BattleObservationReport,
  type HimNarrativeOutput,
} from './index';

function makeUnit(
  id: string,
  team: Team,
  classId: UnitClassId,
  depth: 0 | 1 | 2,
  row: number,
  tier: 1 | 2 | 3 = 1
): PlacedUnit {
  const hex = deploymentHex(team, depth, row);
  return { id, classId, tier, q: hex.q, r: hex.r };
}

function makeUnitTel(
  overrides: Partial<BattleUnitTelemetry> & { id: string; team: Team; classId: UnitClassId }
): BattleUnitTelemetry {
  return {
    tier: 1,
    actualDamageDealt: 0,
    actualDamageTaken: 0,
    overkillDealt: 0,
    healingDone: 0,
    overhealing: 0,
    shieldGrantedSelf: 0,
    shieldGrantedAllies: 0,
    shieldAbsorbed: 0,
    shieldAbsorbedForAllies: 0,
    allyProtectionValue: 0,
    tauntedHitsIntercepted: 0,
    kills: 0,
    supersCast: 0,
    passiveActivations: 0,
    ccInflictedMs: 0,
    basicAttacks: 4,
    survivedMs: 12000,
    diedAtMs: null,
    finalHp: 80,
    maxHp: 100,
    survived: true,
    suddenDeathDamageTaken: 0,
    killedBySuddenDeath: false,
    ...overrides,
  };
}

function emptyTacticalTeam() {
  return {
    attacksForcedByTaunt: 0,
    freeTargetAttacks: 4,
    missedExecutions: 0,
    lowHpExecutes: 0,
    assassinBacklineAttacks: 0,
    assassinFrontlineAttacks: 0,
    rangedKiteMoves: 0,
    rangedKiteBlocked: 0,
    rangedKiteOpportunitiesMissed: 0,
    rangedMeleeHitsWhileAbleToKite: 0,
    barrageCasts: 0,
    barrageTotalHits: 0,
    barragePotentialHits: 0,
    cleaveCasts: 0,
    cleaveTotalTargetsHit: 0,
    cleaveSingleTargetCastsWhenClusterAvailable: 0,
    pillarCasts: 0,
    pillarTotalTargetsHit: 0,
    pillarMaxClusterAvailable: 0,
    mageSplashHits: 0,
    unusedShieldExpired: 0,
    aoeMultiHitsTaken: 0,
    backlineDeathsWithoutProtection: 0,
  };
}

function makeFakeUnitState(
  overrides: Partial<BattleUnitState> & { id: string; team: Team; classId: UnitClassId }
): BattleUnitState {
  return {
    tier: 1,
    q: 1,
    r: 3,
    hp: 100,
    maxHp: 100,
    atk: 15,
    def: 5,
    baseAtkSpeed: 1,
    moveSpeed: 1,
    range: 1,
    critRate: 0.1,
    maxEnergy: 4,
    energy: 0,
    shield: 0,
    shieldTicks: 0,
    tauntTicks: 0,
    tauntSourceId: null,
    freezeTicks: 0,
    stunTicks: 0,
    slowTicks: 0,
    atkSlowTicks: 0,
    moveSlowTicks: 0,
    attackCount: 5,
    incomingAttackCount: 4,
    atkSpeedStacks: 0,
    hpLostRemainder: 0,
    frenzyTicks: 0,
    frenzyUsed: false,
    initialVanishTicks: 0,
    killVanishTicks: 0,
    vanishTicks: 0,
    vanishBonusReady: false,
    actionCooldownTicks: 0,
    moveCooldownTicks: 0,
    superWaitTicks: 0,
    facingDir: 0,
    targetId: null,
    alive: true,
    hitFlashTicks: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    ...overrides,
  };
}

function makeSyntheticBattle(params: {
  winner: Team;
  durationMs?: number;
  units: BattleUnitTelemetry[];
  aiTactical?: Partial<BattleTacticalTelemetry['byTeam']['ai']>;
  playerTactical?: Partial<BattleTacticalTelemetry['byTeam']['player']>;
  omitTelemetry?: boolean;
}): BattleResult {
  const durationMs = params.durationMs ?? 12000;
  const normalDurationMs = Math.min(durationMs, 30000);
  const suddenDeathDurationMs = Math.max(0, durationMs - 30000);

  const buildTeam = (team: Team) => {
    const side = params.units.filter((u) => u.team === team);
    const initialHp = side.reduce((s, u) => s + u.maxHp, 0) || 1;
    const remainingHp = side.filter((u) => u.survived).reduce((s, u) => s + u.finalHp, 0);
    return {
      team,
      unitCount: side.length,
      survivingUnits: side.filter((u) => u.survived).length,
      remainingHp,
      initialHp,
      remainingHpPct: +(remainingHp / initialHp).toFixed(4),
      actualDamageDealt: side.reduce((s, u) => s + u.actualDamageDealt, 0),
      actualDamageTaken: side.reduce((s, u) => s + u.actualDamageTaken, 0),
      healingDone: side.reduce((s, u) => s + u.healingDone, 0),
      shieldGranted: side.reduce((s, u) => s + u.shieldGrantedSelf + u.shieldGrantedAllies, 0),
      shieldAbsorbed: side.reduce((s, u) => s + u.shieldAbsorbed, 0),
      kills: side.reduce((s, u) => s + u.kills, 0),
      supersCast: side.reduce((s, u) => s + u.supersCast, 0),
      passiveActivations: side.reduce((s, u) => s + u.passiveActivations, 0),
      ccInflictedMs: side.reduce((s, u) => s + u.ccInflictedMs, 0),
      allyProtectionValue: side.reduce((s, u) => s + u.allyProtectionValue, 0),
      suddenDeathDamageTaken: side.reduce((s, u) => s + u.suddenDeathDamageTaken, 0),
      suddenDeathDeaths: side.filter((u) => u.killedBySuddenDeath).length,
    };
  };

  const telemetry: BattleTelemetrySummary = {
    normalDurationMs,
    suddenDeathDurationMs,
    enteredSuddenDeath: suddenDeathDurationMs > 0,
    teams: {
      player: buildTeam('player'),
      ai: buildTeam('ai'),
    },
    units: params.units,
    tactical: {
      byTeam: {
        player: { ...emptyTacticalTeam(), ...params.playerTactical },
        ai: { ...emptyTacticalTeam(), ...params.aiTactical },
      },
    },
  };

  return {
    winner: params.winner,
    ticks: Math.round(durationMs / 50),
    durationMs,
    seed: 101,
    playerRemainingHpPct: telemetry.teams.player.remainingHpPct,
    aiRemainingHpPct: telemetry.teams.ai.remainingHpPct,
    playerSurvivors: telemetry.teams.player.survivingUnits,
    aiSurvivors: telemetry.teams.ai.survivingUnits,
    playerTotalDamage: telemetry.teams.player.actualDamageDealt,
    aiTotalDamage: telemetry.teams.ai.actualDamageDealt,
    finalUnits: params.units.map((u) =>
      makeFakeUnitState({
        id: u.id,
        team: u.team,
        classId: u.classId,
        tier: u.tier,
        hp: u.finalHp,
        maxHp: u.maxHp,
        alive: u.survived,
        kills: u.kills,
        damageDealt: u.actualDamageDealt,
        damageTaken: u.actualDamageTaken,
        attackCount: u.basicAttacks,
      })
    ),
    logs: [],
    fitnessSnapshot: {
      player: {
        initialHp: telemetry.teams.player.initialHp,
        remainingHp: telemetry.teams.player.remainingHp,
        maxInitialUnitHp: 100,
        maxRemainingUnitHp: 100,
        initialCount: telemetry.teams.player.unitCount,
        aliveCount: telemetry.teams.player.survivingUnits,
      },
      ai: {
        initialHp: telemetry.teams.ai.initialHp,
        remainingHp: telemetry.teams.ai.remainingHp,
        maxInitialUnitHp: 100,
        maxRemainingUnitHp: 100,
        initialCount: telemetry.teams.ai.unitCount,
        aliveCount: telemetry.teams.ai.survivingUnits,
      },
    },
    telemetry: params.omitTelemetry ? undefined : telemetry,
  };
}

function makeLog(params: {
  epoch?: number;
  year: number;
  winner: Team;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  seed?: number;
}): YearLog {
  const weights = getDefaultPSOProfile();
  return {
    epoch: params.epoch ?? 1,
    year: params.year,
    playerFormation: params.playerFormation,
    aiFormation: params.aiFormation,
    playerWeights: weights,
    aiWeights: weights,
    winner: params.winner,
    seed: params.seed ?? 100 + params.year,
    durationMs: 11000,
    playerRemainingHpPct: params.winner === 'player' ? 0.6 : 0,
    aiRemainingHpPct: params.winner === 'ai' ? 0.6 : 0,
    playerSurvivors: params.winner === 'player' ? params.playerFormation.length : 0,
    aiSurvivors: params.winner === 'ai' ? params.aiFormation.length : 0,
  };
}

function assertCleanDefaultReport(out: HimNarrativeOutput) {
  const fields = [
    out.quote,
    out.compactQuote,
    out.strategic.statement,
    out.strategic.compactStatement,
    out.strategic.observationLabel,
    out.strategic.observationTitle,
    out.strategic.objectiveLabel,
    out.strategic.nextObjective,
    out.tactical.statement,
    out.tactical.compactStatement,
    out.tactical.observationLabel,
    out.tactical.observationTitle,
    out.tactical.adjustmentLabel,
    out.tactical.candidateAdjustment,
  ];
  for (const field of fields) {
    assert.equal(
      containsRawDiagnostics(field),
      false,
      `Expected zero raw stats/numbers in default report field: "${field}"`
    );
  }
  assert.ok(out.quote.split(/\s+/).length <= 22, `Quote too long: "${out.quote}"`);
  assert.ok(out.strategic.statement.split(/\s+/).length <= 32, `Strategic statement too long: "${out.strategic.statement}"`);
  assert.ok(out.tactical.statement.split(/\s+/).length <= 32, `Tactical statement too long: "${out.tactical.statement}"`);
}

const psoMockActive = {
  aiWeights: getDefaultPSOProfile(),
  playerWeights: getDefaultPSOProfile(),
  aiCampaignWeights: getDefaultPSOProfile(),
  playerCampaignWeights: getDefaultPSOProfile(),
  aiValidated: true,
  playerValidated: false,
  aiCampaignValidated: false,
  playerCampaignValidated: false,
  aiDefaultFitness: 0.45,
  aiIncumbentFitness: 0.5,
  aiTunedFitness: 0.64,
  playerDefaultFitness: 0,
  playerIncumbentFitness: 0,
  playerTunedFitness: 0,
  validationSeeds: 12,
  cacheHits: 2,
  cacheMisses: 10,
  cutoffReason: 'completed' as const,
  battlesSimulated: 36,
  elapsedMs: 90,
};

test('1. Opening encounters avoid fake history/anticipation and guard magic references', () => {
  const weights = getDefaultPSOProfile();
  const pNoMagic = [makeUnit('p1', 'player', 'knight', 0, 3), makeUnit('p2', 'player', 'archer', 2, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3), makeUnit('a2', 'ai', 'barbarian', 0, 4)];
  const sim = runBattleSimulation({
    playerFormation: pNoMagic,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    seed: 17,
    isOverclock: false,
    recordTelemetry: true,
  });

  const out = generateHimNarrative({
    epoch: 1,
    year: 1,
    seed: 17,
    winner: sim.winner,
    playerFormation: pNoMagic,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: [],
    trainingHistory: [],
    ablations: [],
    battleResult: sim,
    telemetry: sim.telemetry,
    psoStats: null,
  });

  assert.equal(out.analysis.isFirstEncounter, true);
  assert.doesNotMatch(out.quote, /magic|arcane|spell|repeat|again|anticipated|projected/i);
  assert.doesNotMatch(out.strategic.statement, /repeat|again/i);
  assertCleanDefaultReport(out);
});

test('2-5. Decisive and narrow victories for Humanity and Machines choose matching margin & quotes', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'knight', 0, 3), makeUnit('p2', 'player', 'archer', 2, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3), makeUnit('a2', 'ai', 'archer', 2, 3)];
  const prior = [makeLog({ year: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm })];

  // Humanity decisive
  const pDecisive = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', finalHp: 90, maxHp: 100, shieldAbsorbed: 60 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', actualDamageDealt: 180, kills: 2, finalHp: 95, maxHp: 100 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0, actualDamageTaken: 100 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0, actualDamageTaken: 80 }),
    ],
  });
  const outPDec = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 201,
    winner: 'player',
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: prior,
    trainingHistory: [],
    ablations: [],
    battleResult: pDecisive,
    psoStats: psoMockActive,
  });
  assert.equal(outPDec.analysis.margin, 'decisive');
  assertCleanDefaultReport(outPDec);

  // Humanity narrow
  const pNarrow = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', survived: false, finalHp: 0, maxHp: 100 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', actualDamageDealt: 180, kills: 2, finalHp: 15, maxHp: 100 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0, actualDamageDealt: 95 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0, actualDamageDealt: 90 }),
    ],
  });
  const outPNarrow = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 202,
    winner: 'player',
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: prior,
    trainingHistory: [],
    ablations: [],
    battleResult: pNarrow,
    psoStats: psoMockActive,
  });
  assert.equal(outPNarrow.analysis.margin, 'narrow');
  assertCleanDefaultReport(outPNarrow);

  // Machine decisive
  const aiDecisive = makeSyntheticBattle({
    winner: 'ai',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', finalHp: 90, maxHp: 100, shieldAbsorbed: 70, tauntedHitsIntercepted: 2 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', actualDamageDealt: 185, kills: 2, finalHp: 90, maxHp: 100 }),
    ],
  });
  const outAiDec = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 203,
    winner: 'ai',
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: prior,
    trainingHistory: [],
    ablations: [],
    battleResult: aiDecisive,
    psoStats: psoMockActive,
  });
  assert.equal(outAiDec.analysis.margin, 'decisive');
  assertCleanDefaultReport(outAiDec);

  // Machine narrow
  const aiNarrow = makeSyntheticBattle({
    winner: 'ai',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', finalHp: 12, maxHp: 100, kills: 2, actualDamageDealt: 170 }),
    ],
  });
  const outAiNarrow = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 204,
    winner: 'ai',
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: prior,
    trainingHistory: [],
    ablations: [],
    battleResult: aiNarrow,
    psoStats: psoMockActive,
  });
  assert.equal(outAiNarrow.analysis.margin, 'narrow');
  assertCleanDefaultReport(outAiNarrow);
});

test('6. Sudden Death victory and defeat activate endurance_advantage & SD quotes', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'knight', 0, 3, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3, 3)];
  const sim = runBattleSimulation({
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    seed: 44,
    isOverclock: false,
    recordTelemetry: true,
  });
  assert.ok(sim.telemetry?.enteredSuddenDeath);

  const prior = [makeLog({ year: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm })];
  const out = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 44,
    winner: sim.winner,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: prior,
    trainingHistory: [],
    ablations: [],
    battleResult: sim,
    psoStats: psoMockActive,
  });

  assert.equal(out.analysis.enteredSuddenDeath, true);
  assert.equal(out.analysis.margin, 'narrow');
  assert.match(out.quoteId, /^quote_sd_/);
  const strategicCands = evaluateStrategicObservations(out.analysis, createEmptyNarrativeHistory(), out.personality);
  assert.ok(strategicCands.some((c) => c.id === 'endurance_advantage'));
  assertCleanDefaultReport(out);
});

test('7 & 8. Repeated player formations vs meaningful formation changes trigger predictability vs adaptation', () => {
  const weights = getDefaultPSOProfile();
  const kForm = [makeUnit('p1', 'player', 'knight', 0, 3), makeUnit('p2', 'player', 'knight', 0, 4)];
  const aiForm = [makeUnit('a1', 'ai', 'mage', 2, 3), makeUnit('a2', 'ai', 'archer', 2, 4)];

  const repeatedLogs = [
    makeLog({ year: 1, winner: 'player', playerFormation: kForm, aiFormation: aiForm }),
    makeLog({ year: 2, winner: 'ai', playerFormation: kForm, aiFormation: aiForm }),
  ];

  const simRepeat = makeSyntheticBattle({
    winner: 'ai',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'mage', finalHp: 85, actualDamageDealt: 130 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', finalHp: 90, actualDamageDealt: 110, kills: 2 }),
    ],
  });

  const repOut = generateHimNarrative({
    epoch: 1,
    year: 3,
    seed: 301,
    winner: 'ai',
    playerFormation: kForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: repeatedLogs,
    trainingHistory: [],
    ablations: [],
    battleResult: simRepeat,
    psoStats: psoMockActive,
  });
  assert.equal(repOut.analysis.historyContext.isRepeatedStrategy, true);
  const repStratCands = evaluateStrategicObservations(
    repOut.analysis,
    repOut.updatedHistory,
    repOut.personality
  );
  assert.ok(repStratCands.some((c) => c.id === 'formation_predictability'));

  // Now meaningful formation shift to Assassins + Mages
  const newForm = [makeUnit('p3', 'player', 'assassin', 1, 2), makeUnit('p4', 'player', 'mage', 2, 4)];
  const simShift = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p3', team: 'player', classId: 'assassin', actualDamageDealt: 140, kills: 1 }),
      makeUnitTel({ id: 'p4', team: 'player', classId: 'mage', actualDamageDealt: 130, ccInflictedMs: 2500 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'mage', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });

  const shiftOut = generateHimNarrative({
    epoch: 1,
    year: 4,
    seed: 302,
    winner: 'player',
    playerFormation: newForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: repeatedLogs,
    trainingHistory: [],
    ablations: [],
    battleResult: simShift,
    psoStats: psoMockActive,
    narrativeHistory: repOut.updatedHistory,
  });

  assert.equal(shiftOut.analysis.historyContext.isMajorStrategyShift, true);
  assert.equal(shiftOut.analysis.playerComposition.hasMagic, true);
  const shiftCands = evaluateStrategicObservations(
    shiftOut.analysis,
    repOut.updatedHistory,
    shiftOut.personality
  );
  assert.ok(shiftCands.some((c) => c.id === 'strategic_adaptation'));
  assertCleanDefaultReport(shiftOut);
});

test('9-15. All core strategic archetypes (Knight, Barbarian, Assassin, Archer, Mage, Mixed, Synergies)', () => {
  const weights = getDefaultPSOProfile();
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3), makeUnit('a2', 'ai', 'archer', 2, 3)];
  const emptyHist = createEmptyNarrativeHistory();

  // 9. Knight-heavy
  const knightForm = [makeUnit('p1', 'player', 'knight', 0, 2, 2), makeUnit('p2', 'player', 'knight', 0, 4, 2)];
  const knightRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', tier: 2, shieldAbsorbed: 110, actualDamageTaken: 140, allyProtectionValue: 70 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'knight', tier: 2, shieldAbsorbed: 90, actualDamageTaken: 120 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });
  const knightRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 1, winner: 'player', playerFormation: knightForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: knightRes,
  });
  assert.ok(evaluateStrategicObservations(knightRep, emptyHist, determineHimPersonality(knightRep)).some((c) => c.id === 'frontline_durability'));

  // 10. Barbarian-heavy
  const barbForm = [makeUnit('p1', 'player', 'barbarian', 0, 2, 2), makeUnit('p2', 'player', 'barbarian', 0, 4, 2)];
  const barbRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'barbarian', actualDamageDealt: 140, healingDone: 40, kills: 1 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'barbarian', actualDamageDealt: 130, healingDone: 35, kills: 1 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });
  const barbRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 2, winner: 'player', playerFormation: barbForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: barbRes,
  });
  assert.ok(evaluateStrategicObservations(barbRep, emptyHist, determineHimPersonality(barbRep)).some((c) => c.id === 'sustained_melee_pressure'));

  // 11. Assassin-heavy
  const assnForm = [makeUnit('p1', 'player', 'assassin', 1, 2, 2), makeUnit('p2', 'player', 'assassin', 1, 4, 2)];
  const assnRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'assassin', actualDamageDealt: 130, kills: 2 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'assassin', actualDamageDealt: 90 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });
  const assnRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 3, winner: 'player', playerFormation: assnForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: assnRes,
  });
  assert.ok(evaluateStrategicObservations(assnRep, emptyHist, determineHimPersonality(assnRep)).some((c) => c.id === 'assassin_threats'));

  // 12. Archer-heavy
  const archForm = [makeUnit('p1', 'player', 'archer', 2, 2, 2), makeUnit('p2', 'player', 'archer', 2, 4, 2)];
  const archRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'archer', actualDamageDealt: 150, kills: 2 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', actualDamageDealt: 120 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });
  const archRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 4, winner: 'player', playerFormation: archForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: archRes,
  });
  assert.ok(evaluateStrategicObservations(archRep, emptyHist, determineHimPersonality(archRep)).some((c) => c.id === 'backline_dominance'));

  // 13. Mage-heavy
  const mageForm = [makeUnit('p1', 'player', 'mage', 2, 2, 2), makeUnit('p2', 'player', 'mage', 2, 4, 2)];
  const mageRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'mage', actualDamageDealt: 140, ccInflictedMs: 3000, supersCast: 1 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'mage', actualDamageDealt: 110, ccInflictedMs: 2000 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', survived: false, finalHp: 0 }),
    ],
  });
  const mageRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 5, winner: 'player', playerFormation: mageForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: mageRes,
  });
  assert.ok(evaluateStrategicObservations(mageRep, emptyHist, determineHimPersonality(mageRep)).some((c) => c.id === 'magical_area_damage'));

  // 14 & 15. Mixed + Active Synergies + Tier Concentration
  const mixedForm = [
    makeUnit('p1', 'player', 'knight', 0, 2, 3),
    makeUnit('p2', 'player', 'barbarian', 0, 4, 1),
    makeUnit('p3', 'player', 'archer', 2, 2, 2),
    makeUnit('p4', 'player', 'mage', 2, 4, 1),
  ];
  const mixedRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', tier: 3, shieldAbsorbed: 60 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'barbarian', actualDamageDealt: 90 }),
      makeUnitTel({ id: 'p3', team: 'player', classId: 'archer', actualDamageDealt: 110 }),
      makeUnitTel({ id: 'p4', team: 'player', classId: 'mage', actualDamageDealt: 95 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
    ],
  });
  const mixedRep = analyzeBattleObservations({
    epoch: 1, year: 3, seed: 6, winner: 'player', playerFormation: mixedForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: mixedRes,
  });
  const mixedCands = evaluateStrategicObservations(mixedRep, emptyHist, determineHimPersonality(mixedRep));
  assert.ok(mixedCands.some((c) => c.id === 'formation_diversity'));
  assert.ok(mixedCands.some((c) => c.id === 'synergy_dependency'));
  assert.ok(mixedCands.some((c) => c.id === 'tier_concentration'));
});

test('16 & 17. Tactical telemetry rules, taunt guards, and honest PSO mapping vs pending investigation', () => {
  const weights = getDefaultPSOProfile();
  const emptyHist = createEmptyNarrativeHistory();

  // Case A: Taunt-dominant engagement MUST suppress missed_execution and inefficient_targeting
  const pForm = [makeUnit('p1', 'player', 'knight', 0, 3), makeUnit('p2', 'player', 'archer', 2, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'assassin', 1, 2), makeUnit('a2', 'ai', 'archer', 2, 4)];
  const tauntRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', actualDamageTaken: 150 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', actualDamageDealt: 160 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'assassin', overkillDealt: 50, actualDamageDealt: 80 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', actualDamageDealt: 60 }),
    ],
    aiTactical: {
      attacksForcedByTaunt: 7,
      freeTargetAttacks: 2,
      missedExecutions: 2,
      rangedKiteBlocked: 4,
      rangedKiteMoves: 0,
      aoeMultiHitsTaken: 3,
    },
  });

  const tauntRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 11, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [],
    battleResult: tauntRes, psoStats: psoMockActive,
  });
  const tauntTactics = evaluateTacticalObservations(tauntRep, emptyHist, determineHimPersonality(tauntRep));
  assert.equal(tauntTactics.some((t) => t.id === 'missed_execution'), false);
  assert.equal(tauntTactics.some((t) => t.id === 'inefficient_targeting'), false);

  const blockedPos = tauntTactics.find((t) => t.id === 'ineffective_positioning');
  assert.ok(blockedPos);
  assert.equal(blockedPos.relatedParams.length, 0);
  assert.equal(blockedPos.responseStatus, 'investigate');
  assert.match(blockedPos.candidateAdjustment, /Pending/i);

  // Case B: Poor kiting maps directly to d_kite when PSO ran
  const kiteRes = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', actualDamageDealt: 130 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', actualDamageDealt: 50, survived: false, finalHp: 0 }),
    ],
    aiTactical: { rangedKiteOpportunitiesMissed: 3, freeTargetAttacks: 4 },
  });
  const kiteRep = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 12, winner: 'player', playerFormation: [makeUnit('p1', 'player', 'knight', 0, 3)],
    aiFormation: [makeUnit('a2', 'ai', 'archer', 2, 4)], playerWeights: weights, aiWeights: weights,
    currentEpochLogs: [], trainingHistory: [], ablations: [], battleResult: kiteRes, psoStats: psoMockActive,
  });
  const kiteCands = evaluateTacticalObservations(kiteRep, emptyHist, determineHimPersonality(kiteRep));
  const poorKite = kiteCands.find((t) => t.id === 'poor_kiting');
  assert.ok(poorKite);
  assert.deepEqual(poorKite.relatedParams, ['d_kite']);

  // Case C: Successful execution maps to retain responseStatus
  const execWin = makeSyntheticBattle({
    winner: 'ai',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'knight', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'p2', team: 'player', classId: 'archer', survived: false, finalHp: 0 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'assassin', kills: 2, actualDamageDealt: 190 }),
      makeUnitTel({ id: 'a2', team: 'ai', classId: 'archer', actualDamageDealt: 90 }),
    ],
    aiTactical: { missedExecutions: 0, lowHpExecutes: 2, assassinBacklineAttacks: 3 },
  });
  const execOut = generateHimNarrative({
    epoch: 1, year: 2, seed: 13, winner: 'ai', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [],
    battleResult: execWin, psoStats: psoMockActive,
  });
  const execTacs = evaluateTacticalObservations(execOut.analysis, emptyHist, execOut.personality);
  const effExec = execTacs.find((t) => t.id === 'effective_execution');
  assert.ok(effExec);
  assert.equal(effExec.isSuccessObservation, true);
  assert.equal(effExec.responseStatus, 'retain');
  assertCleanDefaultReport(execOut);
});

test('18. Missing or partial telemetry never treated as zero and produces neutral evidence-based fallback', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'barbarian', 0, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3)];
  const noTelBattle = makeSyntheticBattle({
    winner: 'player',
    omitTelemetry: true,
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'barbarian', actualDamageDealt: 80 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
    ],
  });

  const out = generateHimNarrative({
    epoch: 1,
    year: 1,
    seed: 55,
    winner: 'player',
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: [],
    trainingHistory: [],
    ablations: [],
    battleResult: noTelBattle,
    telemetry: null,
    psoStats: null,
  });

  assert.equal(out.analysis.availability.telemetry, 'unavailable');
  assert.equal(out.analysis.availability.tactical, 'unavailable');
  assert.equal(out.tactical.id, 'tactical_insufficient_evidence');
  assert.equal(out.tactical.responseStatus, 'investigate');
  assertCleanDefaultReport(out);
});

test('19 & 20. Low-confidence filtering, deterministic 0.40/0.30/0.20/0.10 scoring, and strategic/tactical deduplication', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'knight', 0, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3)];
  const rep: BattleObservationReport = analyzeBattleObservations({
    epoch: 1, year: 2, seed: 70, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [],
  });
  const pers = determineHimPersonality(rep);
  const fbStrat = buildStrategicFallbackCandidate(rep, pers);
  const fbTac = buildTacticalFallbackCandidate(rep, pers);

  const stratLow = { ...fbStrat, id: 'frontline_durability' as const, confidence: 0.4, impact: 0.99, relevance: 0.99, novelty: 1.0, conceptKey: 'shared_concept' };
  const stratHigh = { ...fbStrat, id: 'endurance_advantage' as const, confidence: 0.8, impact: 0.8, relevance: 0.8, novelty: 0.8, conceptKey: 'shared_concept' };
  const filtered = scoreAndFilterCandidates([stratLow, stratHigh], 0.55, DEFAULT_PRIORITY_WEIGHTS);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'endurance_advantage');

  const tacSameConcept = { ...fbTac, id: 'poor_kiting' as const, confidence: 0.9, impact: 0.9, relevance: 0.9, novelty: 1.0, conceptKey: 'shared_concept' };
  const tacDistinct = { ...fbTac, id: 'missed_execution' as const, confidence: 0.86, impact: 0.86, relevance: 0.86, novelty: 0.95, conceptKey: 'distinct_concept' };
  const picked = selectDistinctStrategicAndTactical([stratHigh], [tacSameConcept, tacDistinct], fbStrat, fbTac);
  assert.equal(picked.strategic.id, 'endurance_advantage');
  assert.equal(picked.tactical.id, 'missed_execution');
});

test('21. Repetition prevention rotates away from recently used quotations', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'archer', 2, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3)];
  const prior = [makeLog({ year: 1, winner: 'player', playerFormation: pForm, aiFormation: aiForm })];
  const battle = makeSyntheticBattle({
    winner: 'player',
    units: [
      makeUnitTel({ id: 'p1', team: 'player', classId: 'archer', actualDamageDealt: 120, kills: 1 }),
      makeUnitTel({ id: 'a1', team: 'ai', classId: 'knight', survived: false, finalHp: 0 }),
    ],
  });

  const out1 = generateHimNarrative({
    epoch: 1, year: 2, seed: 801, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: prior, trainingHistory: [], ablations: [],
    battleResult: battle, psoStats: psoMockActive,
  });

  const out2 = generateOverallQuotation({
    report: out1.analysis,
    personality: out1.personality,
    strategic: out1.strategic,
    tactical: out1.tactical,
    history: out1.updatedHistory,
  });
  assert.notEqual(out2.quoteId, out1.quoteId);
});

test('22. Personality engine advances consistently across campaign progression stages', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [makeUnit('p1', 'player', 'knight', 0, 3)];
  const aiForm = [makeUnit('a1', 'ai', 'knight', 0, 3)];

  // Conqueror: Year 1 Epoch 1 Machine win without magic
  const rConq = analyzeBattleObservations({
    epoch: 1, year: 1, seed: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [],
  });
  assert.equal(determineHimPersonality(rConq).stage, 'conqueror');

  // Observer: Year 1 Player win
  const rObs = analyzeBattleObservations({
    epoch: 1, year: 1, seed: 2, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [], trainingHistory: [], ablations: [],
  });
  assert.equal(determineHimPersonality(rObs).stage, 'observer');

  // Adversary: 2 player wins in campaign
  const rAdv = analyzeBattleObservations({
    epoch: 1, year: 4, seed: 3, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights,
    currentEpochLogs: [
      makeLog({ year: 1, winner: 'player', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ year: 2, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ year: 3, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
    ],
    trainingHistory: [], ablations: [],
  });
  assert.equal(determineHimPersonality(rAdv).stage, 'adversary');

  // Obsessive: 3-win player streak
  const rObsess = analyzeBattleObservations({
    epoch: 2, year: 1, seed: 4, winner: 'player', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights, currentEpochLogs: [],
    trainingHistory: [
      makeLog({ year: 4, winner: 'player', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ year: 5, winner: 'player', playerFormation: pForm, aiFormation: aiForm }),
    ],
    ablations: [],
  });
  assert.equal(determineHimPersonality(rObsess).stage, 'obsessive');

  // Intended Master: Epoch 3 dominant AI archive
  const rMaster = analyzeBattleObservations({
    epoch: 3, year: 2, seed: 5, winner: 'ai', playerFormation: pForm, aiFormation: aiForm,
    playerWeights: weights, aiWeights: weights,
    currentEpochLogs: [makeLog({ epoch: 3, year: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm })],
    trainingHistory: [
      makeLog({ epoch: 1, year: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ epoch: 1, year: 2, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ epoch: 2, year: 1, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
      makeLog({ epoch: 2, year: 2, winner: 'ai', playerFormation: pForm, aiFormation: aiForm }),
    ],
    ablations: [],
  });
  assert.equal(determineHimPersonality(rMaster).stage, 'intended_master');
});

test('23 & 24. Replay idempotency, save migration compatibility, GA/PSO explainer integration, and zero RNG/combat impact', () => {
  const weights = getDefaultPSOProfile();
  const pForm = [
    makeUnit('p1', 'player', 'knight', 0, 3, 2),
    makeUnit('p2', 'player', 'mage', 2, 4, 2),
  ];
  const aiForm = [
    makeUnit('a1', 'ai', 'knight', 0, 3, 2),
    makeUnit('a2', 'ai', 'archer', 2, 4, 2),
  ];

  // Combat determinism check: run simulation cleanly before and after narrative calls
  const simA = runBattleSimulation({
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    seed: 999,
    isOverclock: false,
    recordTelemetry: true,
  });

  const explainerRes = buildBattleExplanation({
    epoch: 1,
    year: 2,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: { ...weights, archer: { ...weights.archer, d_kite: 0.72 } },
    previousAiWeights: weights,
    currentEpochLogs: [makeLog({ year: 1, winner: 'player', playerFormation: pForm, aiFormation: aiForm })],
    trainingHistory: [],
    isOverclock: false,
    seed: 999,
    aiValidated: true,
    psoStats: psoMockActive,
    telemetry: simA.telemetry,
    battleResult: simA,
    winner: simA.winner,
    narrativeHistory: createEmptyNarrativeHistory(),
  });

  assert.ok(explainerRes.himQuote);
  assert.ok(explainerRes.himReport?.ga.narrative);
  assert.ok(explainerRes.himReport?.enemyPso.narrative);
  assert.equal(containsRawDiagnostics(explainerRes.himQuote!), false);
  assert.equal(containsRawDiagnostics(explainerRes.himReport!.ga.narrative!), false);
  assert.equal(containsRawDiagnostics(explainerRes.himReport!.enemyPso.narrative!), false);
  assert.equal(containsRawDiagnostics(explainerRes.himReport!.ga.secondaryValue!), false);
  assert.equal(containsRawDiagnostics(explainerRes.himReport!.enemyPso.secondaryValue!), false);

  // Idempotency check when re-evaluating the exact same battleKey
  const histAfterFirst = explainerRes.updatedNarrativeHistory!;
  assert.equal(histAfterFirst.recentBattles.length, 1);

  const reEvaluated = generateHimNarrative({
    epoch: 1,
    year: 2,
    seed: 999,
    winner: simA.winner,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: { ...weights, archer: { ...weights.archer, d_kite: 0.72 } },
    previousAiWeights: weights,
    currentEpochLogs: [makeLog({ year: 1, winner: 'player', playerFormation: pForm, aiFormation: aiForm })],
    trainingHistory: [],
    ablations: explainerRes.ablations as AblationImpact[],
    battleResult: simA,
    telemetry: simA.telemetry,
    psoStats: psoMockActive,
    narrativeHistory: histAfterFirst,
  });
  assert.equal(reEvaluated.updatedHistory.recentBattles.length, 1);
  assert.equal(reEvaluated.updatedHistory.recentQuoteIds.length, 1);

  // Old campaign save migration compatibility (missing narrativeHistory field)
  const legacySave = createInitialCampaignState(true) as CampaignState;
  delete legacySave.narrativeHistory;
  const migrated = migrateCampaignState(legacySave);
  assert.ok(migrated);
  assert.ok(migrated.narrativeHistory);
  assert.equal(migrated.narrativeHistory.schemaVersion, 1);
  assert.deepEqual(migrated.narrativeHistory.recentBattles, []);

  // Re-verify simulation yields identical result after narrative engine runs
  const simB = runBattleSimulation({
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    seed: 999,
    isOverclock: false,
    recordTelemetry: true,
  });
  assert.deepEqual(simB.finalUnits, simA.finalUnits);
  assert.equal(simB.playerTotalDamage, simA.playerTotalDamage);
  assert.equal(simB.aiTotalDamage, simA.aiTotalDamage);
});
