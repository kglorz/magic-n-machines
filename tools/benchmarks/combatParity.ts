import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { CAMPAIGN_CONTROLLERS, LEGACY_CONTROLLERS } from '../../src/game/engine/combat/controllerPolicy';
import { axialToUnitXY, deploymentHex } from '../../src/game/engine/hex';
import { SeededRNG } from '../../src/game/engine/rng';
import { runBattleSimulation, type SimulationOptions, type TrainingDemoUnitOverride } from '../../src/game/engine/simulator';
import type { BattleUnitState, PSOWeights, Team, Tier, UnitClassId } from '../../src/game/engine/types';

const classes = ['knight', 'barbarian', 'assassin', 'archer', 'mage'] as const;
const tiers = [1, 2, 3] as const;
const controllers = ['advanced', 'basic', 'legacy'] as const;
const experiments = [undefined, 'opening-stealth', 'opening-mobility', 'teleport-reach'] as const;
const optionsKeys = [
  'maxHp', 'hp', 'atk', 'def', 'energy', 'attackCount', 'incomingAttackCount', 'atkSpeedStacks',
  'initialVanishTicks', 'facingDir', 'initialActionCooldownTicks', 'basicAttackIntervalTicks',
] as const satisfies readonly (keyof TrainingDemoUnitOverride)[];
const abilityFlags = ['allowMove', 'allowBasicAttack', 'allowSuper'] as const;
const profileKeys = [
  ['w_allyProtection', 'w_engagement', 'w_assistance', 'd_kite', 'p_shield'],
  ['w_cluster', 'w_nearest', 'w_assistance', 'd_kite', 'p_cleave'],
  ['w_execute', 'w_backline', 'w_assistance', 'd_kite', 'p_shadowSlash'],
  ['w_effectiveDamage', 'w_nearest', 'w_assistance', 'd_kite', 'p_volley'],
  ['w_splash', 'w_nearest', 'w_assistance', 'd_kite', 'p_freeze'],
] as const satisfies readonly (readonly (keyof PSOWeights)[])[];

type Scenario = SimulationOptions & { name: string };

function unit(team: Team, i: number, classId: UnitClassId, tier: Tier, q: number, r: number) {
  return { id: `${team}-${i}`, classId, tier, q, r };
}

const placements = (team: Team, classIds: readonly UnitClassId[], tierOffset: number) =>
  classIds.map((classId, i) => ({ id: `${team}-${i}`, classId, tier: tiers[(i + tierOffset) % 3],
    ...deploymentHex(team, i % 3, i % 5 + 1) }));

const formations = [
  [['knight', 'archer', 'barbarian', 'assassin', 'mage'], ['assassin', 'knight', 'mage', 'archer', 'barbarian']],
  [['knight', 'knight', 'mage', 'mage', 'assassin'], ['barbarian', 'barbarian', 'archer', 'archer', 'knight']],
  [['archer', 'mage', 'archer', 'mage'], ['knight', 'assassin', 'assassin', 'knight']],
  [['knight'], ['knight']],
] as const;
const benchmarkCases: Scenario[] = formations.flatMap(([left, right], i) => [101, 239, 449, 823].map((seed, offset) => ({
  name: `benchmark ${i + 1}/${seed}`, seed, isOverclock: offset % 2 === 1,
  playerFormation: placements('player', left, i + offset), aiFormation: placements('ai', right, i + offset + 1),
})));

const scenarios = [
  ...benchmarkCases,
  ...benchmarkCases.map((scenario): Scenario => ({ ...scenario, name: `basic ${scenario.name}`,
    controllers: { player: 'basic', ai: 'basic' } })),
  ...benchmarkCases.map((scenario): Scenario => ({ ...scenario, name: `legacy ${scenario.name}`,
    controllers: LEGACY_CONTROLLERS })),
  ...classes.flatMap(classId => tiers.map((tier): Scenario => ({
    name: `${classId} tier ${tier} full mana`, seed: tier, isOverclock: false,
    controllers: { player: 'basic', ai: 'basic' },
    playerFormation: [unit('player', 0, classId, tier, 3, 3), unit('player', 1, 'archer', 1, 3, 2)],
    aiFormation: [unit('ai', 0, 'knight', 3, 4, 3), unit('ai', 1, 'archer', 1, 4, 4), unit('ai', 2, 'mage', 2, 5, 3)],
    trainingDemo: { unitOverrides: {
      'player-0': { energy: classId === 'knight' || classId === 'assassin' ? 5 : 6, allowMove: false,
        incomingAttackCount: 4, hp: classId === 'barbarian' ? 65 : 180 },
      'player-1': { hp: 30, allowMove: false },
      'ai-0': { energy: 5, allowMove: false },
      'ai-1': { allowMove: false },
      'ai-2': { allowMove: false },
    } },
  }))),
  ...experiments.map((assassinExperiment): Scenario => ({
    ...benchmarkCases[1], seed: 0, assassinExperiment, name: `assassin experiment ${assassinExperiment ?? 'control'}`,
  })),
  {
    ...benchmarkCases[15], name: 'simultaneous sudden-death defeat', isOverclock: false,
    playerFormation: [unit('player', 0, 'knight', 1, 0, 0)],
    aiFormation: [unit('ai', 0, 'knight', 1, 9, 0)],
    trainingDemo: { unitOverrides: { 'player-0': { allowMove: false }, 'ai-0': { allowMove: false } } },
  },
  {
    ...benchmarkCases[0], name: 'training wipe tail', aiFormation: [unit('ai', 0, 'knight', 1, 4, 3)],
    playerFormation: [unit('player', 0, 'archer', 3, 3, 3)],
    trainingDemo: { maxTicks: 30, tailTicksAfterTeamWipe: 10, unitOverrides: { 'ai-0': { hp: 1 } } },
  },
  {
    ...benchmarkCases[0], name: 'empty formation', aiFormation: [],
  },
  {
    ...benchmarkCases[0], name: 'combat research overrides',
    balanceOverrides: { vanguardThresholds: [14, 12], knightProvocationRadiusT1: 3,
      assassinOpenStealthSec: [1.7, 2.1], assassinKillStealthSec: [0.8, 1.1], assassinStealthMovePct: [0.5, 0.7],
      assassinSuperRaw: [34, 30], assassinSuperMissingHpPct: 0.27 },
  },
  {
    ...benchmarkCases[0], name: 'locale roster order and ordinal ties',
    playerFormation: benchmarkCases[0].playerFormation.map((unit, index) =>
      ({ ...unit, id: ['Z', 'x', 'A-B', 'A_B', 'á'][index] })),
  },
] satisfies Scenario[];

const random = new SeededRNG(0x62026);
for (let i = 0; i < 32; i++) {
  const playerWeights = getDefaultPSOProfile();
  const aiWeights = getDefaultPSOProfile();
  for (const profile of [playerWeights, aiWeights]) {
    classes.forEach((classId, index) => {
      for (const key of profileKeys[index]) profile[classId][key] = random.next();
    });
  }
  scenarios.push({
    name: `seeded formations/profiles ${i}`, seed: random.next() * 0x100000000, isOverclock: i % 2 === 0,
    playerFormation: placements('player', Array.from({ length: random.int(2, 9) }, () => random.pick(classes)), i),
    aiFormation: placements('ai', Array.from({ length: random.int(2, 9) }, () => random.pick(classes)), i + 1),
    playerWeights, aiWeights, controllers: { player: controllers[i % 3], ai: controllers[(i + 1) % 3] },
  });
}

for (let i = 0; i < 32; i++) {
  const deploy = (team: Team) => {
    const cells = Array.from({ length: 21 }, (_, index) => deploymentHex(team, index % 3, Math.floor(index / 3)));
    return Array.from({ length: random.int(3, 11) }, (_, index) => {
      const [cell] = cells.splice(random.int(0, cells.length), 1);
      return { id: `${team}-${index}`, classId: random.pick(classes), tier: random.pick(tiers), ...cell };
    });
  };
  scenarios.push({
    name: `scattered formations ${i}`, seed: random.next() * 0x100000000, isOverclock: i % 2 === 0,
    playerFormation: deploy('player'), aiFormation: deploy('ai'),
    controllers: { player: controllers[i % 3], ai: controllers[Math.floor(i / 3) % 3] },
  });
}

function encode(scenario: Scenario) {
  const { playerFormation, aiFormation, trainingDemo, balanceOverrides } = scenario;
  const policy = scenario.controllers ?? CAMPAIGN_CONTROLLERS;
  const header = [scenario.seed, Number(scenario.isOverclock), controllers.indexOf(policy.player),
    controllers.indexOf(policy.ai), experiments.indexOf(scenario.assassinExperiment),
    trainingDemo?.maxTicks ?? 0, trainingDemo?.tailTicksAfterTeamWipe ?? 0, playerFormation.length + aiFormation.length];
  const profiles = [scenario.playerWeights, scenario.aiWeights].map((weights = getDefaultPSOProfile()) =>
    classes.flatMap((classId, i) => profileKeys[i].map(key => weights[classId][key] ?? 0.5)));
  const balance = [balanceOverrides?.vanguardThresholds, balanceOverrides?.assassinOpenStealthSec,
    balanceOverrides?.assassinKillStealthSec, balanceOverrides?.assassinStealthMovePct, balanceOverrides?.assassinSuperRaw]
    .flatMap(value => value ?? [-1, -1]);
  balance.push(balanceOverrides?.knightProvocationRadiusT1 ?? -1, balanceOverrides?.assassinSuperMissingHpPct ?? -1);
  const ids = [...playerFormation, ...aiFormation].map(unit => unit.id).sort((a, b) => a.localeCompare(b));
  const rows = [playerFormation, aiFormation].flatMap((formation, side) => formation.map(placed => {
    const override = trainingDemo?.unitOverrides?.[placed.id];
    return [JSON.stringify(placed.id), side, classes.indexOf(placed.classId), placed.tier, placed.q, placed.r, ids.indexOf(placed.id),
      ...optionsKeys.map(key => override?.[key] ?? -1), ...abilityFlags.map(key => Number(override?.[key] !== false))];
  }));
  return [header, ...profiles, balance, ...rows].map(row => row.join(' ')).join('\n');
}

function runProbe(path: string, cases: Scenario[], args: string[] = []) {
  const absolutePath = resolve(path);
  const wasm = extname(absolutePath) === '.mjs';
  const command = wasm ? process.execPath : absolutePath;
  const commandArgs = wasm ? ['--input-type=module', '--eval',
    'await (await import(process.argv[1])).default({ arguments: process.argv.slice(2) })',
    pathToFileURL(absolutePath).href, ...args] : args;
  const directory = mkdtempSync(join(tmpdir(), 'mnm-combat-parity-'));
  const input = join(directory, 'scenarios');
  let descriptor: number | undefined;
  try {
    writeFileSync(input, `${cases.length}\n${cases.map(encode).join('\n')}\n`, { flag: 'wx' });
    descriptor = openSync(input, 'r');
    const probe = spawnSync(command, commandArgs, { stdio: [descriptor, 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    if (probe.error) throw probe.error;
    assert.equal(probe.status, 0, probe.stderr);
    return probe.stdout.trim().split(/\r?\n/);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
    rmSync(input, { force: true });
    rmdirSync(directory);
  }
}

const snapshotFields = [
  'q', 'r', 'hp', 'maxHp', 'atk', 'def', 'baseAtkSpeed', 'moveSpeed', 'range', 'critRate', 'energy', 'maxEnergy',
  'shield', 'reflectiveShield', 'reflectiveShieldPct', 'shieldTicks', 'reflectiveShieldTicks',
  'tauntTicks', 'freezeTicks', 'stunTicks', 'atkSlowTicks', 'moveSlowTicks', 'attackCount', 'incomingAttackCount',
  'atkSpeedStacks', 'frenzyTicks', 'initialVanishTicks', 'killVanishTicks', 'actionCooldownTicks', 'moveCooldownTicks',
  'superWaitTicks', 'facingDir', 'targetId', 'tauntSourceId', 'protectionTargetId', 'protectionAllyId', 'alive',
  'vanishBonusReady', 'frenzyUsed', 'kills', 'damageDealt', 'damageTaken', 'hpLostRemainder',
] as const satisfies readonly (keyof BattleUnitState)[];

function compare(scenario: Scenario, rows: string[]) {
  const reference = runBattleSimulation({ ...scenario, recordSnapshots: true, recordLogs: true, recordTelemetry: true,
    recordResearch: true, recordTacticalDecisions: true });
  const ids = reference.finalUnits.map(u => u.id);
  let rowIndex = 0;
  const check = (kind: string, values: number[], fields: readonly string[], location: string) => {
    const row = rows[rowIndex++]?.split(' ');
    assert.equal(row?.[0], kind, `${location} expected row ${kind}, received ${row?.slice(0, 4).join(' ')}`);
    assert.equal(row.length - 1, values.length, location);
    const differences = values.flatMap((value, i) => {
      const actual = Number(row[i + 1]);
      return Math.abs(value - actual) <= 1e-9 ? [] : [`${fields[i] ?? i} TS=${value} C++=${actual}`];
    });
    assert.equal(differences.length, 0, `${location} ${differences.join(', ')}`);
  };
  for (const snapshot of reference.snapshots ?? []) {
    for (const [index, u] of snapshot.units.entries()) {
      const values = snapshotFields.map(key => {
        const value = u[key];
        if (key.endsWith('Id')) return typeof value === 'string' ? ids.indexOf(value) : -1;
        return Number(value ?? 0);
      });
      check('T', [snapshot.tick, index, ...values, u.activeCast?.startedTick ?? -1, u.activeCast?.durationTicks ?? 0,
        Number(u.activeCast?.locksBasicAttack ?? false)],
      ['tick', 'index', ...snapshotFields, 'cast started', 'cast duration', 'attack locked'], `tick ${snapshot.tick} ${u.id}`);
    }
    for (const projectile of snapshot.retaliationProjectiles ?? []) {
      const position = axialToUnitXY(projectile.currentQ, projectile.currentR);
      check('P', [snapshot.tick, ids.indexOf(projectile.sourceId), ids.indexOf(projectile.targetId), position.x,
        position.y, projectile.damageBudget, projectile.launchedTick, projectile.travelTicksElapsed],
      ['tick', 'source', 'target', 'x', 'y', 'budget', 'launch tick', 'travel ticks'], `projectile ${projectile.id}`);
    }
  }
  check('R', [Number(reference.winner === 'ai'), reference.ticks, reference.playerSurvivors, reference.aiSurvivors,
    reference.playerRemainingHpPct, reference.aiRemainingHpPct, reference.playerTotalDamage, reference.aiTotalDamage], [], 'result');
  for (const { initialHp, remainingHp, maxInitialUnitHp, maxRemainingUnitHp, initialCount, aliveCount } of
    [reference.fitnessSnapshot.player, reference.fitnessSnapshot.ai]) {
    check('F', [initialHp, remainingHp, maxInitialUnitHp, maxRemainingUnitHp, initialCount, aliveCount], [], 'fitness');
  }
  const telemetryFields = [
    'supersCast', 'passiveActivations', 'kills', 'actualDamageTaken', 'healingDone', 'overhealing', 'shieldAbsorbed',
    'shieldGrantedSelf', 'shieldGrantedAllies', 'retaliationProjectilesLaunched', 'retaliationImpacts', 'retaliationCancelled',
    'reflectedKills', 'reflectedHpDamageDealt', 'vanguardManaGained', 'tauntActivations', 'tauntAffectedEnemies',
    'stationaryCasts', 'suddenDeathDamageTaken', 'killStealthActivations',
    'shieldAbsorbedForAllies', 'allyProtectionValue', 'overkillDealt', 'vanguardHpLost', 'reflectionDamageBudget',
    'eligibleShieldAbsorbed', 'tauntedHitsIntercepted', 'tauntRedirects', 'tauntTotalDurationMs', 'vanguardSuperCasts',
    'eligibleRangedAttacksAbsorbed', 'firstEngagementMs', 'totalStealthMs', 'diedAtMs',
    'ccInflictedMs', 'castLockMs', 'openingStealthMs', 'invisibleHexesMoved', 'postKillMoves',
    'superKills', 'cloneKills', 'superRelocations', 'idleMs', 'voluntaryMoves', 'firstSuperMs',
    'ccReceivedMs', 'frenzyMs', 'damageTakenBeforeEngagement', 'reflectedDamageAbsorbedByShields', 'superDamageDealt',
    'accessedBackline', 'killedBySuddenDeath',
  ] as const;
  for (const u of reference.telemetry?.units ?? []) {
    const absent = ['diedAtMs', 'firstEngagementMs', 'firstSuperMs'];
    check('U', telemetryFields.map(field => Number(u[field] ?? (absent.includes(field) ? -1 : 0))), telemetryFields,
      `telemetry ${u.id}`);
  }
  const tacticalFields = [
    'attacksForcedByTaunt', 'freeTargetAttacks', 'missedExecutions', 'lowHpExecutes', 'assassinBacklineAttacks',
    'assassinFrontlineAttacks', 'rangedKiteMoves', 'rangedKiteBlocked', 'rangedKiteOpportunitiesMissed', 'barrageCasts',
    'barrageTotalHits', 'barragePotentialHits', 'cleaveCasts', 'cleaveTotalTargetsHit',
    'cleaveSingleTargetCastsWhenClusterAvailable', 'pillarCasts', 'pillarTotalTargetsHit', 'pillarMaxClusterAvailable',
    'mageSplashHits', 'aoeMultiHitsTaken', 'backlineDeathsWithoutProtection', 'castLockedTicks', 'moveBlockedByCastLock',
    'moveBlockedByCc', 'moveBlockedByCooldown', 'moveBlockedByNoPath', 'tacticalHoldTicks', 'unusedShieldExpired',
  ] as const;
  for (const team of ['player', 'ai'] as const) {
    const telemetry = reference.telemetry!;
    const side = telemetry.tactical!.byTeam[team];
    const units = telemetry.units.filter(unit => unit.team === team);
    check('A', [...tacticalFields.map(field => side[field] ?? 0),
      units.filter(unit => unit.killedBySuddenDeath).length, units.reduce((sum, unit) => sum + unit.suddenDeathDamageTaken, 0)],
    [...tacticalFields, 'sudden-death defeats', 'sudden-death damage'], `team telemetry ${team}`);
  }
  for (const log of reference.logs.filter(log => log.type === 'kill')) {
    check('K', [log.tick, ids.indexOf(log.sourceId ?? ''), ids.indexOf(log.targetId ?? '')],
      ['tick', 'source', 'target'], `defeat ${log.targetId}`);
  }
  const kinds = ['engage', 'assist', 'prepare_taunt'];
  for (const decision of reference.tacticalDecisions ?? []) {
    const { tick, unitId, targetId, allyId, engagementScore, assistance } = decision;
    check('D', [tick, ids.indexOf(unitId), ids.indexOf(targetId ?? ''), ids.indexOf(allyId ?? ''),
      kinds.indexOf(decision.action), engagementScore, assistance.length],
    ['tick', 'actor', 'target', 'ally', 'kind', 'engagement score', 'candidates'], `tactics tick ${tick} ${unitId}`);
    for (const option of assistance) {
      check('S', [ids.indexOf(option.targetId), ids.indexOf(option.allyId), option.score, option.preference, option.urgency,
        option.vulnerability, option.contribution, option.interventionCost, option.duplicationCost],
      ['target', 'ally', 'score', 'preference', 'urgency', 'vulnerability', 'contribution', 'intervention cost', 'duplication cost'],
      `assistance tick ${tick} ${unitId}`);
    }
  }
  assert.equal(rowIndex, rows.length);
  return rowIndex;
}

const [probe, flag, filter] = process.argv.slice(2);
if (!probe || (flag && flag !== '--bench' && flag !== '--filter')) {
  throw new Error('Usage: combatParity.ts path/to/mnm_combat_probe [--bench | --filter text]');
}
if (flag === '--bench') {
  const passes = 25;
  const native = runProbe(probe, benchmarkCases, ['--bench', String(passes)]).map(row => {
    const [, count, seconds, ticks] = row.split(' ').map(Number);
    return { battlesPerSecond: count / seconds, ticksPerSecond: ticks / seconds, millisecondsPerBattle: seconds * 1000 / count };
  });
  const run = () => benchmarkCases.forEach(scenario =>
    runBattleSimulation({ ...scenario, recordSnapshots: false, recordLogs: false, recordTelemetry: false }));
  for (let i = 0; i < 4; i++) run();
  const typescript = Array.from({ length: 5 }, () => {
    const start = performance.now();
    for (let i = 0; i < 5; i++) run();
    return (performance.now() - start) / (5 * benchmarkCases.length);
  });
  console.log(JSON.stringify({ nativeBattlesPerSample: passes * benchmarkCases.length, native, typescript }, null, 2));
} else {
  const selected = flag === '--filter' ? scenarios.filter(scenario => scenario.name.includes(filter ?? '')) : scenarios;
  assert.ok(selected.length, 'No matching combat cases');
  let passing = 0;
  let checked = 0;
  for (const scenario of selected) {
    const rows = runProbe(probe, [scenario]);
    assert.equal(rows.pop(), 'X');
    try {
      checked += compare(scenario, rows);
      passing++;
    } catch (error) {
      console.error(`${scenario.name} — ${error instanceof Error ? error.message : error}`);
    }
  }
  console.log(`${passing}/${selected.length} TypeScript–C++ battles matched across ${checked} state, event, result, fitness and telemetry rows.`);
  if (passing !== selected.length) process.exitCode = 1;
}
