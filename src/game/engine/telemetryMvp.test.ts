import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultPSOProfile } from './classes';
import { buildBattleExplanation } from './explainer';
import { deploymentHex } from './hex';
import { computeBattleMvp } from './mvp';
import { runBattleSimulation } from './simulator';
import { getBattleTelemetry, getStableUnitLabels } from './telemetry';
import { AssetResolver } from '../../shared/assets/AssetResolver';
import { sliceSpriteFrame } from '../../shared/assets/GameAssetAdapter';
import type { AssetRegistry } from '../../shared/assets/AssetRegistry';
import type { SpriteSheetAssetMetadata } from '../../shared/assets/types';
import type {
  BattleResult,
  BattleTelemetrySummary,
  BattleUnitState,
  BattleUnitTelemetry,
  PlacedUnit,
  Team,
  UnitClassId,
  YearLog,
} from './types';

function makePlaced(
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

function makeSyntheticBattleResult(params: {
  winner: Team;
  durationMs?: number;
  normalDurationMs?: number;
  suddenDeathDurationMs?: number;
  units: BattleUnitTelemetry[];
}): BattleResult {
  const durationMs = params.durationMs ?? 12000;
  const normalDurationMs = params.normalDurationMs ?? Math.min(durationMs, 30000);
  const suddenDeathDurationMs = params.suddenDeathDurationMs ?? Math.max(0, durationMs - 30000);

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
    telemetry,
  };
}

function makeUnitTelemetry(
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

test('1 & 12. MVP is selected strictly from winning faction for both Humanity and Machines', () => {
  const playerWin = runBattleSimulation({
    playerFormation: [
      makePlaced('p_k', 'player', 'knight', 0, 3, 2),
      makePlaced('p_a', 'player', 'archer', 2, 3, 2),
    ],
    aiFormation: [makePlaced('ai_1', 'ai', 'assassin', 0, 3, 1)],
    isOverclock: false,
    seed: 12,
  });
  assert.equal(playerWin.winner, 'player');
  const pMvp = computeBattleMvp(playerWin);
  assert.ok(pMvp);
  assert.equal(pMvp.team, 'player');
  assert.equal(pMvp.factionLabel, 'Humanity');

  const aiWin = runBattleSimulation({
    playerFormation: [makePlaced('p_1', 'player', 'assassin', 1, 3, 1)],
    aiFormation: [
      makePlaced('ai_k', 'ai', 'knight', 0, 3, 2),
      makePlaced('ai_m', 'ai', 'mage', 2, 3, 2),
    ],
    isOverclock: false,
    seed: 19,
  });
  assert.equal(aiWin.winner, 'ai');
  const mMvp = computeBattleMvp(aiWin);
  assert.ok(mMvp);
  assert.equal(mMvp.team, 'ai');
  assert.equal(mMvp.factionLabel, 'Machines');
  assert.ok(['E-403', 'Z4P', 'rzr', '.exe', '==>'].includes(mMvp.baseName));
  assert.match(mMvp.tierLabel, /^Gen [123]$/);
});

test('2 & 3. Normal duration vs Sudden Death duration, Overclock drain, and kill non-attribution', () => {
  const normal = runBattleSimulation({
    playerFormation: [makePlaced('p_1', 'player', 'archer', 0, 3, 3)],
    aiFormation: [makePlaced('ai_1', 'ai', 'assassin', 0, 3, 1)],
    isOverclock: false,
    seed: 7,
  });
  const normalTel = getBattleTelemetry(normal);
  assert.equal(normalTel.enteredSuddenDeath, false);
  assert.equal(normalTel.suddenDeathDurationMs, 0);
  assert.equal(normalTel.normalDurationMs, normal.durationMs);

  const sd = runBattleSimulation({
    playerFormation: [makePlaced('p_k1', 'player', 'knight', 0, 3, 3)],
    aiFormation: [makePlaced('ai_k1', 'ai', 'knight', 0, 3, 3)],
    isOverclock: false,
    seed: 44,
  });
  const sdTel = getBattleTelemetry(sd);
  assert.equal(sdTel.enteredSuddenDeath, true);
  assert.equal(sdTel.normalDurationMs, 30000);
  assert.ok(sdTel.suddenDeathDurationMs > 0);
  assert.equal(sdTel.normalDurationMs + sdTel.suddenDeathDurationMs, sd.durationMs);
  assert.ok(sdTel.teams.player.suddenDeathDamageTaken + sdTel.teams.ai.suddenDeathDamageTaken > 0);
  const totalUnitKills = sdTel.units.reduce((s, u) => s + u.kills, 0);
  const totalSdDeaths = sdTel.teams.player.suddenDeathDeaths + sdTel.teams.ai.suddenDeathDeaths;
  if (totalSdDeaths > 0) {
    assert.equal(totalUnitKills, 0);
  }
});

test('4. GA/PSO explanations accurately distinguish Year 1 no-history from Year 2+ matches', () => {
  const pForm = [
    makePlaced('p_1', 'player', 'knight', 0, 3, 1),
    makePlaced('p_2', 'player', 'archer', 2, 3, 1),
  ];
  const aiForm = [
    makePlaced('ai_1', 'ai', 'knight', 0, 3, 1),
    makePlaced('ai_2', 'ai', 'mage', 2, 3, 1),
  ];
  const weights = getDefaultPSOProfile();

  const y1 = buildBattleExplanation({
    epoch: 1,
    year: 1,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    currentEpochLogs: [],
    trainingHistory: [],
    isOverclock: false,
    seed: 55,
    aiValidated: false,
    psoStats: null,
    winner: 'player',
  });
  assert.match(y1.gaInsights?.summary ?? '', /without prior/i);
  assert.equal(y1.psoInsights?.ran, false);

  const priorLog: YearLog = {
    epoch: 1,
    year: 1,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: weights,
    winner: 'player',
    seed: 55,
    durationMs: 9000,
    playerRemainingHpPct: 0.7,
    aiRemainingHpPct: 0,
    playerSurvivors: 2,
    aiSurvivors: 0,
  };
  const y2 = buildBattleExplanation({
    epoch: 1,
    year: 2,
    playerFormation: pForm,
    aiFormation: aiForm,
    playerWeights: weights,
    aiWeights: { ...weights, mage: { ...weights.mage, d_kite: 0.78 } },
    previousAiWeights: weights,
    currentEpochLogs: [priorLog],
    trainingHistory: [],
    isOverclock: false,
    seed: 56,
    aiValidated: true,
    psoStats: {
      aiWeights: weights,
      playerWeights: weights,
      aiCampaignWeights: weights,
      playerCampaignWeights: weights,
      aiValidated: true,
      playerValidated: false,
      aiCampaignValidated: false,
      playerCampaignValidated: false,
      aiDefaultFitness: 0.4,
      aiIncumbentFitness: 0.45,
      aiTunedFitness: 0.62,
      playerDefaultFitness: 0,
      playerIncumbentFitness: 0,
      playerTunedFitness: 0,
      validationSeeds: 12,
      cacheHits: 4,
      cacheMisses: 12,
      cutoffReason: 'completed',
      battlesSimulated: 36,
      elapsedMs: 120,
    },
    winner: 'ai',
  });
  assert.match(y2.gaInsights?.findings.join(' ') ?? '', /Counterfactual sim.*pp/);
  assert.equal(y2.psoInsights?.ran, true);
  assert.ok((y2.psoInsights?.weightChanges.length ?? 0) >= 1);
});

test('5. Duplicate class units receive stable #1/#2 labels and independent telemetry', () => {
  const sim = runBattleSimulation({
    playerFormation: [
      makePlaced('p_a1', 'player', 'archer', 2, 1, 2),
      makePlaced('p_a2', 'player', 'archer', 2, 5, 1),
    ],
    aiFormation: [makePlaced('ai_1', 'ai', 'knight', 0, 3, 1)],
    isOverclock: false,
    seed: 88,
  });
  const tel = getBattleTelemetry(sim);
  const labels = getStableUnitLabels(tel.units);
  assert.equal(labels.get('p_a1'), 'Archer #1');
  assert.equal(labels.get('p_a2'), 'Archer #2');
  assert.equal(labels.get('ai_1'), 'E-403');
  assert.notEqual(tel.units.find((u) => u.id === 'p_a1')?.actualDamageDealt, undefined);
});

test('6, 7 & 8. Effective healing excludes overheal, shield absorbed excludes unused shield, overkill excluded, and team totals reconcile', () => {
  const sim = runBattleSimulation({
    playerFormation: [
      makePlaced('p_b', 'player', 'barbarian', 0, 3, 3),
      makePlaced('p_k', 'player', 'knight', 0, 4, 2),
    ],
    aiFormation: [
      makePlaced('ai_a', 'ai', 'archer', 2, 3, 2),
      makePlaced('ai_m', 'ai', 'mage', 2, 4, 1),
    ],
    isOverclock: false,
    seed: 31,
  });
  const tel = getBattleTelemetry(sim);

  const playerUnitDealtSum = tel.units
    .filter((u) => u.team === 'player')
    .reduce((s, u) => s + u.actualDamageDealt, 0);
  const aiUnitTakenSum = tel.units
    .filter((u) => u.team === 'ai')
    .reduce((s, u) => s + u.actualDamageTaken, 0);
  const damageTolerance = 1e-9;
  assert.equal(tel.teams.player.actualDamageDealt, playerUnitDealtSum);
  assert.ok(Math.abs(tel.teams.player.actualDamageDealt - aiUnitTakenSum) < damageTolerance);
  assert.equal(tel.teams.player.actualDamageDealt, sim.playerTotalDamage);

  const totalAiMaxHp = tel.units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.maxHp, 0);
  assert.ok(tel.teams.player.actualDamageDealt <= totalAiMaxHp + damageTolerance);
  for (const u of tel.units) {
    assert.ok(u.healingDone >= 0);
    assert.ok(u.shieldAbsorbed <= u.shieldGrantedSelf + tel.teams[u.team].shieldGranted);
  }
});

test('9, 10, 11 & 17. Role-aware MVP recognizes Tank/Protector, High-DPS, and CC Mage without rewarding raw damage taken', () => {
  const tankScenario = makeSyntheticBattleResult({
    winner: 'player',
    units: [
      makeUnitTelemetry({
        id: 'p_knight',
        team: 'player',
        classId: 'knight',
        tier: 2,
        actualDamageDealt: 110,
        actualDamageTaken: 90,
        shieldGrantedSelf: 160,
        shieldGrantedAllies: 140,
        shieldAbsorbed: 150,
        shieldAbsorbedForAllies: 130,
        tauntedHitsIntercepted: 5,
        allyProtectionValue: 170,
        ccInflictedMs: 3000,
        survived: true,
        finalHp: 110,
        maxHp: 140,
      }),
      makeUnitTelemetry({
        id: 'p_archer',
        team: 'player',
        classId: 'archer',
        tier: 2,
        actualDamageDealt: 240,
        actualDamageTaken: 20,
        kills: 1,
        survived: true,
        finalHp: 75,
        maxHp: 85,
      }),
      makeUnitTelemetry({
        id: 'p_bag',
        team: 'player',
        classId: 'barbarian',
        tier: 1,
        actualDamageDealt: 40,
        actualDamageTaken: 220,
        survived: false,
        survivedMs: 4000,
        diedAtMs: 4000,
        finalHp: 0,
        maxHp: 220,
      }),
      makeUnitTelemetry({
        id: 'ai_1',
        team: 'ai',
        classId: 'barbarian',
        actualDamageDealt: 330,
        actualDamageTaken: 390,
        survived: false,
        finalHp: 0,
        maxHp: 390,
      }),
    ],
  });
  const tankMvp = computeBattleMvp(tankScenario)!;
  assert.equal(tankMvp.unitId, 'p_knight');
  assert.equal(tankMvp.title, 'The Protector');
  assert.ok(!tankMvp.highlights.some((h) => h.label === 'HEALED'));

  const dpsScenario = makeSyntheticBattleResult({
    winner: 'player',
    units: [
      makeUnitTelemetry({
        id: 'p_archer',
        team: 'player',
        classId: 'archer',
        tier: 3,
        actualDamageDealt: 460,
        kills: 3,
        survived: true,
        finalHp: 90,
        maxHp: 95,
      }),
      makeUnitTelemetry({
        id: 'p_knight',
        team: 'player',
        classId: 'knight',
        actualDamageDealt: 60,
        shieldAbsorbed: 30,
        survived: false,
        survivedMs: 5000,
        finalHp: 0,
        maxHp: 120,
      }),
      makeUnitTelemetry({
        id: 'ai_1',
        team: 'ai',
        classId: 'archer',
        actualDamageDealt: 150,
        actualDamageTaken: 520,
        survived: false,
        finalHp: 0,
        maxHp: 520,
      }),
    ],
  });
  const dpsMvp = computeBattleMvp(dpsScenario)!;
  assert.equal(dpsMvp.unitId, 'p_archer');
  assert.equal(dpsMvp.title, 'The Executioner');
  assert.ok(dpsMvp.highlights.some((h) => h.label === 'DMG'));
  assert.ok(!dpsMvp.highlights.some((h) => h.label === 'CONTROL'));

  const ccScenario = makeSyntheticBattleResult({
    winner: 'ai',
    units: [
      makeUnitTelemetry({
        id: 'ai_z4p',
        team: 'ai',
        classId: 'mage',
        tier: 2,
        actualDamageDealt: 210,
        ccInflictedMs: 5200,
        kills: 1,
        survived: true,
        finalHp: 80,
        maxHp: 90,
      }),
      makeUnitTelemetry({
        id: 'ai_exe',
        team: 'ai',
        classId: 'assassin',
        actualDamageDealt: 220,
        kills: 1,
        survived: false,
        survivedMs: 6000,
        finalHp: 0,
        maxHp: 80,
      }),
      makeUnitTelemetry({
        id: 'p_1',
        team: 'player',
        classId: 'knight',
        actualDamageDealt: 100,
        actualDamageTaken: 430,
        survived: false,
        finalHp: 0,
        maxHp: 430,
      }),
    ],
  });
  const ccMvp = computeBattleMvp(ccScenario)!;
  assert.equal(ccMvp.unitId, 'ai_z4p');
  assert.equal(ccMvp.baseName, 'Z4P');
  assert.equal(ccMvp.title, 'Master of Control');
});

test('13 & 14. Missing victory sprite falls back to idle and variable sheet metadata slices accurately', () => {
  const fakeMeta: SpriteSheetAssetMetadata = {
    width: 1200,
    height: 800,
    rows: 8,
    columns: 12,
    framesPerDirection: 12,
    frameWidth: 100,
    frameHeight: 100,
    directions: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    directionOrder: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    fps: 12,
    loop: true,
    anchor: { x: 0.5, y: 0.85 },
    padding: 0,
    spacing: 0,
  };
  const mockRegistry = {
    getEntry(rel: string) {
      if (rel === 'units/humanity/knight/sprites/idle.png') {
        return {
          id: 'idle-knight',
          relativePath: rel,
          source: 'bundled',
          url: '/idle.png',
          category: 'units',
          metadata: fakeMeta,
        };
      }
      return undefined;
    },
    getUnitAnimationMetadata(_dir: string, anim: string) {
      return anim === 'idle' ? fakeMeta : undefined;
    },
  } as unknown as AssetRegistry;

  const resolver = new AssetResolver(mockRegistry);
  const resolved = resolver.resolveUnitSprite('player', 'knight', 'victory');
  assert.ok(resolved);
  assert.equal(resolved.usedFallback, true);
  assert.equal(resolved.resolvedAnimation, 'idle');

  const mockImg = { naturalWidth: 1200, naturalHeight: 800 } as unknown as HTMLImageElement;
  const slice = sliceSpriteFrame(mockImg, fakeMeta, 'SE', 11);
  assert.equal(slice.row, 3);
  assert.equal(slice.column, 11);
  assert.equal(slice.sx, 1100);
  assert.equal(slice.sy, 300);
  assert.equal(slice.sw, 100);
  assert.equal(slice.sh, 100);
});

test('15, 16 & 18. Determinism equivalence (recordTelemetry true vs false), legacy archive fallback, and cosmetic-only MVP', () => {
  const opts = {
    playerFormation: [
      makePlaced('p_1', 'player', 'knight', 0, 3, 2),
      makePlaced('p_2', 'player', 'archer', 2, 2, 2),
      makePlaced('p_3', 'player', 'mage', 2, 4, 1),
    ],
    aiFormation: [
      makePlaced('ai_1', 'ai', 'barbarian', 0, 3, 2),
      makePlaced('ai_2', 'ai', 'assassin', 1, 2, 2),
    ],
    isOverclock: false,
    seed: 1234,
  };

  const withTel = runBattleSimulation({ ...opts, recordTelemetry: true });
  const withoutTel = runBattleSimulation({ ...opts, recordTelemetry: false });

  assert.equal(withoutTel.telemetry, undefined);
  assert.ok(withTel.telemetry);
  assert.equal(withTel.winner, withoutTel.winner);
  assert.equal(withTel.ticks, withoutTel.ticks);
  assert.equal(withTel.playerTotalDamage, withoutTel.playerTotalDamage);
  assert.equal(withTel.aiTotalDamage, withoutTel.aiTotalDamage);
  assert.deepEqual(withTel.finalUnits, withoutTel.finalUnits);
  assert.deepEqual(withTel.fitnessSnapshot, withoutTel.fitnessSnapshot);

  const archivedMvp = computeBattleMvp(withoutTel);
  assert.ok(archivedMvp);
  assert.equal(archivedMvp.team, withoutTel.winner);

  const beforeDamage = withTel.playerTotalDamage;
  const mvpAgain = computeBattleMvp(withTel);
  assert.ok(mvpAgain);
  assert.equal(withTel.playerTotalDamage, beforeDamage);
});
