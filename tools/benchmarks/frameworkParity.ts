import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CLASS_BALANCE, CLASS_DEFS, computeEffectiveMoveSpeed, computeReflectionDamageBudget, computeTeamSynergyRanks,
  getAssassinStealthConfig, getDefaultPSOProfile, TIER_BONUSES,
  getEligiblePrecisionCritBonus, getEligibleSkirmisherMoveBonus, hasGameplayChange, RULES_11_CHANGES, UNIT_CLASS_IDS, withGameplayChanges,
} from '../../src/game/engine/classes';
import { ABILITY_CAST_CONFIGS, msToCastTicks, resolveCastPhase } from '../../src/game/engine/casting';
import { getEffectiveAtk, predictBasicDamageOutcomes, predictHitOutcome } from '../../src/game/engine/combat/damage';
import { findAdvanceHex, findReachableAlternatives } from '../../src/game/engine/combat/pathfinding';
import { createBattleUnits } from '../../src/game/engine/combat/units';
import type { TargetingContext } from '../../src/game/engine/combat/state';
import { scoreBattleForTeam } from '../../src/game/engine/fitness';
import { selectTournamentIndex } from '../../src/game/engine/ga';
import {
  BATTLEFIELD_CONFIG, CENTER_ROW, getAllHexes, getArcherBarrageRays, GRID_COLS, GRID_ROWS, hexDistance,
} from '../../src/game/engine/hex';
import {
  crossoverFormations, isLegalFormation, mutateFormation, placeClasses, randomFormation, repairFormation,
} from '../../src/game/engine/optimization/formationOperators';
import { SeededRNG } from '../../src/game/engine/rng';
import { advanceRingSwarm } from '../../src/game/engine/optimization/particleSwarm';
import { runBattleSimulation, selectTarget } from '../../src/game/engine/simulator';
import type { AxialCoord, BattleFitnessSideSnapshot, BattleUnitState, PlacedUnit, PSOWeights } from '../../src/game/engine/types';

const probePath = process.argv[2];
if (!probePath || process.argv.length !== 3) {
  throw new Error('Usage: node --import tsx tools/benchmarks/frameworkParity.ts <mnm_parity_probe>');
}

const input: string[] = [`${GRID_ROWS} ${GRID_COLS}`];
const reference: { label: string; values: number[]; exact: boolean }[] = [];
const line = (label: string, values: number[], exact = false) => reference.push({ label, values, exact });
const command = (...values: (number | string)[]) => input.push(values.join(' '));
const coords = ({ q, r }: AxialCoord) => [q, r];
const coordList = (positions: readonly AxialCoord[]) => [positions.length, ...positions.flatMap(coords)];
const tags = ['vanguard', 'dominion', 'skirmisher', 'precision', 'artillery'] as const;
command(BATTLEFIELD_CONFIG.zones.ai.minColumn, BATTLEFIELD_CONFIG.zones.ai.maxColumn, CENTER_ROW,
  ...([1, 2, 3] as const).map((tier) => TIER_BONUSES[tier].valorTotal),
  ...UNIT_CLASS_IDS.map((classId) => tags.reduce((mask, tag, index) => {
    return mask | (CLASS_DEFS[classId].tags.includes(tag) ? 1 << index : 0);
  }, 0)));

for (const seed of [0, 1, 593, 0x6d2b79f5, 0xffffffff]) {
  for (const [minimum, maximum] of [[-9, 17], [4, 4], [1, 0x7fffffff]]) {
    // Each probe invocation starts a new stream. Alternate words and ranged
    // draws to expose any accidental difference in consumption order.
    const stream = new SeededRNG(seed);
    command('rng', seed, 64, minimum, maximum);
    line(`rng ${seed} count`, [64], true);
    for (let draw = 0; draw < 64; draw++) {
      line(`rng ${seed} ${minimum} draw ${draw}`,
        [stream.next() * 0x100000000, stream.int(minimum, maximum)], true);
    }
  }
}

const cases = new SeededRNG(18931);
for (const size of [1, 2, 3, 4, 12]) {
  const scores = Array.from({ length: size }, () => ({ winRate: cases.int(0, 4) / 3, fitness: cases.int(-2, 5) / 4 }));
  for (const draws of [1, 3, 5]) {
    const seed = cases.int(0, 0x7fffffff);
    const rng = new SeededRNG(seed);
    command('tournament', seed, size, draws, 32, ...scores.flatMap(({ winRate, fitness }) => [winRate, fitness]));
    for (let round = 0; round < 32; round++) {
      line(`tournament ${size} ${draws} ${round}`, [selectTournamentIndex(scores, rng, draws)], true);
    }
    line(`tournament ${size} ${draws} next draw`, [rng.next() * 0x100000000], true);
  }
  for (const dimensions of [3, 6, 15]) {
    const seed = cases.int(0, 0x7fffffff);
    const rng = new SeededRNG(seed);
    const inertia = 0.9 - (dimensions / 15) * 0.5;
    const particles = Array.from({ length: size }, () => ({
      pos: Array.from({ length: dimensions }, () => cases.pick([0, cases.next(), 1])),
      vel: Array.from({ length: dimensions }, () => (cases.next() * 2 - 1) * 0.2),
      pBestPos: Array.from({ length: dimensions }, () => cases.next()),
      pBestWins: cases.int(0, 4),
      pBestFit: cases.int(-2, 5) / 4,
    }));
    command('swarm', seed, size, dimensions, inertia, ...particles.flatMap((particle) => [
      particle.pBestWins, particle.pBestFit,
      ...particle.pos.flatMap((position, i) => [position, particle.vel[i], particle.pBestPos[i]]),
    ]));
    advanceRingSwarm(particles, inertia, rng);
    for (const [index, particle] of particles.entries()) {
      for (let i = 0; i < dimensions; i++) {
        line(`swarm ${size} ${dimensions} particle ${index} dimension ${i}`, [particle.pos[i], particle.vel[i]]);
      }
    }
    line(`swarm ${size} ${dimensions} next draw`, [rng.next() * 0x100000000], true);
  }
}

const board = getAllHexes();
const pool = (count: number) => {
  const remaining = [...board];
  return Array.from({ length: count }, () => remaining.splice(cases.int(0, remaining.length), 1)[0]);
};
const placements = (positions: AxialCoord[], prefix: string): PlacedUnit[] =>
  positions.map((position, index) => ({
    ...position, id: `${prefix}-${index}`, classId: cases.pick(UNIT_CLASS_IDS), tier: cases.pick([1, 2, 3] as const),
  }));

const gene = (unit: PlacedUnit) => [UNIT_CLASS_IDS.indexOf(unit.classId), unit.tier, ...coords(unit)];
const chromosome = (formation: PlacedUnit[]) => [formation.length, ...formation.flatMap(gene)];
function compareFormation(label: string, formation: PlacedUnit[], space: number, valor: number, rng: SeededRNG) {
  line(label, [formation.length, Number(isLegalFormation(formation, 'ai', space, valor)), rng.next() * 0x100000000], true);
  for (const [index, unit] of formation.entries()) {
    assert.equal(unit.id, `ai_u_${index + 1}`);
    line(`${label} gene ${index}`, gene(unit), true);
  }
}
for (let index = 0; index < 128; index++) {
  const seed = cases.int(0, 0x7fffffff);
  const space = [0, 3, 4, 5, 6, 7, 21, 25][index % 8];
  const valor = cases.int(0, 34);
  const variant = index % 12;
  const raw = placements(Array.from({ length: cases.int(0, 15) }, () => cases.pick(board)), 'raw');
  const choices = raw.map(({ classId }) => classId);
  const left = placeClasses(choices, space, valor, cases, variant);
  const right = randomFormation(space, valor, cases);
  const operations = [
    { name: 'repair', payload: chromosome(raw), run: (rng: SeededRNG) => repairFormation(raw, space, valor, rng) },
    { name: 'place-classes', payload: [variant, choices.length, ...choices.map((classId) => UNIT_CLASS_IDS.indexOf(classId))],
      run: (rng: SeededRNG) => placeClasses(choices, space, valor, rng, variant) },
    { name: 'random-formation', payload: [], run: (rng: SeededRNG) => randomFormation(space, valor, rng) },
    { name: 'crossover', payload: [...chromosome(left), ...chromosome(right)],
      run: (rng: SeededRNG) => crossoverFormations(left, right, space, valor, rng) },
    { name: 'mutate', payload: chromosome(left), run: (rng: SeededRNG) => mutateFormation(left, space, valor, rng) },
  ];
  for (const operation of operations) {
    const rng = new SeededRNG(seed);
    command(operation.name, space, valor, seed, ...operation.payload);
    compareFormation(`${operation.name} ${index}`, operation.run(rng), space, valor, rng);
  }
}

for (let index = 0; index < board.length; index++) {
  const origin = board[index];
  for (const projectileCount of [1, 3, 5]) {
    for (const target of [undefined, origin, board[(index + 1) % board.length], board[board.length - 1 - index]]) {
      const facing = index % 6;
      const label = `barrage ${index} rays ${projectileCount} target ${target ? coords(target).join(',') : 'none'}`;
      command('barrage', ...coords(origin), facing, projectileCount, CLASS_BALANCE.archerSuperRange,
        Number(target !== undefined), ...(target ? coords(target) : []));
      const rays = getArcherBarrageRays(origin, facing, target, projectileCount);
      line(label, [rays.length], true);
      for (const [ray, { angle, length, hexes }] of rays.entries()) {
        line(`${label} ray ${ray}`, [angle, length]);
        line(`${label} ray ${ray} hit cells`, coordList(hexes), true);
      }
    }
  }
}

function comparePath(label: string, players: PlacedUnit[], enemies: PlacedUnit[], range: number) {
  const units = createBattleUnits(players, enemies);
  const unit = units.find(({ id }) => id === players[0].id)!;
  unit.range = range;
  const candidates = units.filter(({ team }) => team === 'ai');
  const target = candidates[0];
  const occupied = units.filter(({ alive }) => alive);
  command('path', range, ...coords(unit), ...coords(target), ...coordList(occupied), ...coordList(candidates));
  const next = findAdvanceHex(units, unit, target, hexDistance(unit, target));
  line(`${label} next step`, next ? [1, ...coords(next)] : [0], true);
  const alternatives = findReachableAlternatives(units, unit, target, candidates);
  line(`${label} reachable alternatives`, alternatives
    ? [alternatives.length, ...alternatives.map((candidate) => candidates.indexOf(candidate))]
    : [-1], true);
}

comparePath('corner screen',
  placements([{ q: 4, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }], 'p'),
  placements([{ q: 0, r: 0 }, { q: 6, r: 0 }], 'a'), 1);
for (let index = 0; index < 360; index++) {
  const positions = pool(cases.int(3, 36));
  const alliedCount = cases.int(1, positions.length);
  comparePath(`board ${index}`, placements(positions.slice(0, alliedCount), 'p'),
    placements(positions.slice(alliedCount), 'a'), 1 + (index % 4));
}

for (let index = 0; index < 100; index++) {
  const defender = { hp: cases.int(0, 80), def: cases.int(0, 20), shield: cases.int(0, 40) };
  const raw = cases.next() * 100;
  const pierce = cases.int(0, 25);
  command('hit', defender.hp, defender.def, defender.shield, raw, pierce);
  line(`hit ${index}`, Object.values(predictHitOutcome(defender, raw, pierce)));
  const percent = cases.pick([0, 0.3, 0.5, 0.125]);
  const absorbed = index % 2 === 0 ? raw : 1 / 16;
  command('reflection', absorbed, percent);
  line(`reflection ${index}`, [computeReflectionDamageBudget(absorbed, percent)]);
}

for (const config of Object.values(ABILITY_CAST_CONFIGS)) {
  for (const tickMs of [1, 17, 50]) {
    for (const elapsed of [0, config.windupMs - 1, config.windupMs, config.windupMs + config.releaseMs - 1,
      config.windupMs + config.releaseMs, config.movementLockDurationMs]) {
      command('timing', tickMs, config.movementLockDurationMs, config.windupMs, config.releaseMs, elapsed);
      line(`timing ${config.id} ${tickMs} ${elapsed}`, [msToCastTicks(config.movementLockDurationMs, tickMs),
        ['windup', 'release', 'recovery'].indexOf(resolveCastPhase(config, elapsed))], true);
    }
  }
}

function compareTarget(label: string, context: TargetingContext, actor: BattleUnitState, weights: PSOWeights) {
  const { units, synergyRanks, balanceOverrides, assassinExperiment } = context;
  const balance = CLASS_BALANCE;
  const upgraded = actor.tier >= 2;
  const maxTier = actor.tier === 3;
  const primaryWeight = {
    knight: weights.w_allyProtection, barbarian: weights.w_cluster, assassin: weights.w_execute,
    archer: weights.w_effectiveDamage, mage: weights.w_splash,
  }[actor.classId];
  const secondaryWeight = { knight: weights.w_engagement, barbarian: weights.w_nearest, assassin: weights.w_backline,
    archer: 0.5, mage: 0.5 }[actor.classId];
  const preference = (weight: number | undefined) => weight === undefined || !Number.isFinite(weight) ? 0.5 : weight;
  command('target', units.length, units.indexOf(actor),
    upgraded ? balance.knightProvocationRadiusT2 : balanceOverrides?.knightProvocationRadiusT1 ?? balance.knightProvocationRadiusT1,
    balance.criticalDamageMultiplier, balance.assassinAmbushMultiplier,
    balanceOverrides?.assassinSuperRaw?.[Number(maxTier)] ?? (maxTier ? balance.assassinSuperRawT3 : balance.assassinSuperRawT1),
    balanceOverrides?.assassinSuperMissingHpPct ?? balance.assassinSuperMissingHpPct,
    maxTier ? balance.assassinSuperIgnoreDefT3 : 0, upgraded ? balance.mageSplashPctT2 : balance.mageSplashPctT1,
    upgraded ? balance.mageSplashHexesT2 : balance.mageSplashHexesT1, Number(hasGameplayChange('tactics')),
    preference(primaryWeight), preference(secondaryWeight));
  const idOrder = units.map(({ id }) => id).sort();
  for (const unit of units) {
    const ranks = synergyRanks[unit.team];
    const modifiers = {
      classId: unit.classId, tier: unit.tier, baseMoveSpeed: unit.moveSpeed, frenzyTicks: unit.frenzyTicks,
      vanishTicks: unit.vanishTicks, moveSlowTicks: unit.moveSlowTicks,
      skirmisherBonus: getEligibleSkirmisherMoveBonus(unit.classId, ranks),
      openingMobilityMult: assassinExperiment === 'opening-mobility' && unit.initialVanishTicks > 0 ? 1.25 : 1,
      stealthMoveBonusOverride: balanceOverrides?.assassinStealthMovePct?.[Number(unit.tier >= 2)],
    };
    const speed = computeEffectiveMoveSpeed(modifiers);
    const indexOf = (id: string | null) => units.findIndex((other) => other.id === id);
    command(...coords(unit), unit.hp, unit.def, unit.shield, Number(unit.team === 'ai'), UNIT_CLASS_IDS.indexOf(unit.classId),
      unit.tier, unit.range, unit.maxHp, unit.atk, unit.baseAtkSpeed, getEffectiveAtk(unit), unit.critRate,
      getEligiblePrecisionCritBonus(unit.classId, ranks), unit.reflectiveShield ?? 0, unit.reflectiveShieldPct ?? 0,
      unit.energy, unit.maxEnergy, unit.attackCount, unit.facingDir, unit.vanishTicks,
      speed <= 0 ? 1_000_000 : Math.max(1, Math.round(1000 / speed / balance.tickMs)),
      Number(unit.alive), Number(unit.vanishBonusReady), idOrder.indexOf(unit.id), indexOf(unit.targetId),
      unit.tauntTicks > 0 ? indexOf(unit.tauntSourceId) : -1);
  }
  const selected = selectTarget(context, actor, weights, 'legacy');
  line(label, [selected ? units.indexOf(selected) : -1], true);

  const skirmisher = getEligibleSkirmisherMoveBonus(actor.classId, synergyRanks[actor.team]);
  const openingMultiplier = assassinExperiment === 'opening-mobility' && actor.initialVanishTicks > 0 ? 1.25 : 1;
  const stealthOverride = balanceOverrides?.assassinStealthMovePct?.[Number(upgraded)];
  const frenzy = actor.frenzyTicks > 0 ? (upgraded ? balance.barbarianFrenzyMovePctT2 : balance.barbarianFrenzyMovePctT1) : 0;
  const stealth = actor.classId === 'assassin' && actor.vanishTicks > 0
    ? stealthOverride ?? getAssassinStealthConfig(actor.tier).moveSpeedBonusPct : 0;
  const frost = actor.moveSlowTicks > 0 ? balance.mageFrostMoveSlowPct : 0;
  const speed = computeEffectiveMoveSpeed({
    classId: actor.classId, tier: actor.tier, baseMoveSpeed: actor.moveSpeed, frenzyTicks: actor.frenzyTicks,
    vanishTicks: actor.vanishTicks, moveSlowTicks: actor.moveSlowTicks, skirmisherBonus: skirmisher,
    openingMobilityMult: openingMultiplier, stealthMoveBonusOverride: stealthOverride,
  });
  command('movement', actor.moveSpeed, balance.tickMs, frenzy, skirmisher, stealth, frost, openingMultiplier);
  line(`${label} movement`, [speed, speed <= 0 ? 1_000_000 : Math.max(1, Math.round(1000 / speed / balance.tickMs))]);
}

function compareTargetingRules(profile: string) {
  for (let index = 0; index < 240; index++) {
    const positions = pool(cases.int(4, 19));
    const alliedCount = cases.int(2, positions.length - 1);
    const allies = placements(positions.slice(0, alliedCount), 'player');
    const enemies = placements(positions.slice(alliedCount), 'ai');
    allies[0].classId = UNIT_CLASS_IDS[index % UNIT_CLASS_IDS.length];
    allies[0].tier = [1, 2, 3][Math.floor(index / UNIT_CLASS_IDS.length) % 3] as PlacedUnit['tier'];
    const options: Pick<TargetingContext, 'assassinExperiment' | 'balanceOverrides'> = {
      assassinExperiment: index % 3 === 0 ? 'opening-mobility' : undefined,
      balanceOverrides: index % 7 === 0 ? {
        knightProvocationRadiusT1: 3, assassinSuperRaw: [28, 30],
        assassinSuperMissingHpPct: 0.24, assassinStealthMovePct: [0.25, 0.5],
      } : undefined,
    };
    const units = createBattleUnits(allies, enemies, options.assassinExperiment, options.balanceOverrides);
    const actor = units.find(({ id }) => id === allies[0].id)!;
    const targets = units.filter(({ team }) => team === 'ai');
    if (index % 2 !== 0) {
      for (const unit of units) {
        unit.hp = Math.min(unit.maxHp, cases.int(5, 120));
        unit.energy = cases.pick([0, unit.maxEnergy]);
        unit.attackCount = cases.int(1, 10);
        unit.alive = unit === actor || cases.chance(0.85);
        unit.targetId = cases.pick(targets).id;
        unit.moveSlowTicks = cases.pick([0, 10]);
        if (unit.classId === 'assassin' && cases.chance(0.5)) {
          unit.initialVanishTicks = 0;
          unit.killVanishTicks = cases.pick([0, 40]);
          unit.vanishTicks = unit.killVanishTicks;
        }
        if (unit.classId === 'knight' && cases.chance(0.5)) {
          unit.shield = cases.int(1, 50);
          unit.reflectiveShield = unit.shield * 0.6;
          unit.reflectiveShieldPct = 0.3;
        }
      }
      if (index % 5 === 0) {
        actor.tauntTicks = 5;
        actor.tauntSourceId = cases.pick(targets).id;
      }
    }
    const synergyRanks = { player: computeTeamSynergyRanks(allies), ai: computeTeamSynergyRanks(enemies) };
    const weights = getDefaultPSOProfile(2)[actor.classId];
    for (const key of Object.keys(weights) as (keyof PSOWeights)[]) weights[key] = cases.next() * 1.4 - 0.2;
    compareTarget(`targeting ${profile} scenario ${index}`, { units, synergyRanks, ...options }, actor, weights);
  }
}

withGameplayChanges(RULES_11_CHANGES, () => compareTargetingRules('rules-11'));
withGameplayChanges([], () => compareTargetingRules('rules-10'));

for (const classId of UNIT_CLASS_IDS) {
  for (const tier of [1, 2, 3] as const) {
    const formation: PlacedUnit[] = [
      { q: 0, r: 0, id: 'source', classId, tier },
      { q: 1, r: 0, id: 'left', classId: 'archer', tier: 1 },
      { q: 2, r: 0, id: 'right', classId: 'assassin', tier: 1 },
    ];
    const source = createBattleUnits(formation, []).find(({ id }) => id === 'source')!;
    const ranks = computeTeamSynergyRanks(formation);
    for (const shield of [0, 15, 50]) {
      source.frenzyTicks = shield > 0 ? 15 : 0;
      const target = { shield, hp: 30, def: 7 };
      const ambush = source.vanishBonusReady ? CLASS_BALANCE.assassinAmbushMultiplier : 1;
      const precision = getEligiblePrecisionCritBonus(classId, ranks);
      command('basic', target.hp, target.def, shield, getEffectiveAtk(source),
        CLASS_BALANCE.criticalDamageMultiplier, ambush, source.critRate, precision);
      line(`basic ${classId} tier ${tier} shield ${shield}`, Object.values(predictBasicDamageOutcomes(source, target, ranks)));
    }
  }
}

const fitnessSide = (side: BattleFitnessSideSnapshot) => [
  side.remainingHp, side.initialHp, side.maxRemainingUnitHp, side.maxInitialUnitHp, side.aliveCount, side.initialCount,
];
for (let index = 0; index < 20; index++) {
  const positions = pool(8);
  const battle = runBattleSimulation({
    playerFormation: placements(positions.slice(0, 4), 'p'),
    aiFormation: placements(positions.slice(4), 'a'),
    seed: cases.int(0, 0x7fffffff), isOverclock: index % 2 === 0,
    recordLogs: false, recordSnapshots: false, recordTelemetry: false,
  });
  for (const team of ['player', 'ai'] as const) {
    const opposite = team === 'player' ? 'ai' : 'player';
    command('fitness', ...fitnessSide(battle.fitnessSnapshot[team]), ...fitnessSide(battle.fitnessSnapshot[opposite]),
      Number(battle.winner === team));
    const score = scoreBattleForTeam(battle, team);
    line(`fitness ${index} ${team}`, [score.fitness, score.hpMargin, score.survivalMargin, score.unitMargin, Number(score.won)]);
  }
}

const probe = resolve(probePath);
const wasmProbe = extname(probe) === '.mjs';
const wasmArgs = ['--input-type=module', '--eval', 'await (await import(process.argv[1])).default()', pathToFileURL(probe).href];
const fixtureDir = mkdtempSync(join(tmpdir(), 'mnm-parity-'));
const fixturePath = join(fixtureDir, 'input.txt');
let fixture: number | undefined;
let result: SpawnSyncReturns<string>;
try {
  writeFileSync(fixturePath, input.join('\n') + '\n', { flag: 'wx' });
  fixture = openSync(fixturePath, 'r');
  // A regular file gives the native and Emscripten C runtimes identical stdin
  // semantics on Windows, where the Node wrapper can close an input pipe early.
  result = spawnSync(wasmProbe ? process.execPath : probe, wasmProbe ? wasmArgs : [], {
    stdio: [fixture, 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
  });
} finally {
  if (fixture !== undefined) closeSync(fixture);
  rmSync(fixturePath, { force: true });
  rmdirSync(fixtureDir);
}
if (result.error) throw result.error;
assert.equal(result.status, 0, result.stderr);
const output = result.stdout.trim().split(/\r?\n/).map((row) => row.split(/\s+/).map(Number));
assert.equal(output.length, reference.length);
for (const [index, { label, values, exact }] of reference.entries()) {
  assert.equal(output[index].length, values.length, label);
  for (const [column, expected] of values.entries()) {
    const actual = output[index][column];
    const difference = Math.abs(actual - expected);
    const tolerance = exact ? 0 : 1e-12 * Math.max(1, Math.abs(expected));
    assert.ok(difference <= tolerance, `${label} column ${column}: got ${actual}, expected ${expected}`);
  }
}
console.log(`Verified ${reference.length} ${wasmProbe ? 'WebAssembly' : 'native'} RNG, combat, GA operator and PSO update rows against TypeScript.`);
