import { CLASS_DEFS, getDefaultPSOProfile, getUnitStatsForTier, UNIT_CLASS_IDS } from '../src/engine/classes';
import { getInvestedValor, getSpaceCapForYear, validateFormation } from '../src/engine/economy';
import { runGeneticAlgorithm } from '../src/engine/ga';
import { axialToOffset, axialToUnitXY, getFlowerCluster, GRID_COLS, hexDistance, offsetToAxial } from '../src/engine/hex';
import { runDualPSO } from '../src/engine/pso';
import { runBattleSimulation, type SimulationOptions } from '../src/engine/simulator';
import type { BattleResult, PlacedUnit, Team, Tier, UnitClassId } from '../src/engine/types';

type Shape = 'front' | 'back' | 'cluster' | 'spread' | 'flank';
interface Scenario {
  name: string;
  year: 1 | 3 | 5;
  roster: UnitClassId[];
  opponent: UnitClassId[];
  shape: Shape;
  opponentShape: Shape;
}
const oldBoard = Number(GRID_COLS) === 7;
const defaults = getDefaultPSOProfile();
const mixed: UnitClassId[] = ['knight', 'mage', 'archer', 'barbarian', 'assassin', 'archer', 'knight'];
const ranged: UnitClassId[] = ['archer', 'mage', 'archer', 'knight', 'mage', 'archer', 'mage'];
const artillery: UnitClassId[] = ['mage', 'archer', 'archer', 'knight', 'mage', 'archer', 'mage'];
const heavy = (classId: UnitClassId): UnitClassId[] => [classId, classId, classId, 'knight', 'archer', classId, 'mage'];
const scenarios: Scenario[] = [
  ...UNIT_CLASS_IDS.map((classId): Scenario => ({
    name: `${classId}-only`, year: 1, roster: Array<UnitClassId>(3).fill(classId), opponent: mixed,
    shape: 'front', opponentShape: 'spread',
  })),
  ...UNIT_CLASS_IDS.map((classId): Scenario => ({
    name: `${classId}-heavy`, year: classId === 'archer' ? 3 : 5,
    roster: heavy(classId), opponent: classId === 'assassin' || classId === 'knight' ? ranged : mixed,
    shape: classId === 'assassin' ? 'flank' : 'cluster', opponentShape: 'back',
  })),
  { name: 'all-five-classes', year: 3, roster: mixed, opponent: ranged, shape: 'spread', opponentShape: 'cluster' },
  { name: 'skirmisher-synergy', year: 5, roster: ['barbarian', 'assassin', 'assassin', 'barbarian', 'knight', 'assassin', 'archer'],
    opponent: ranged, shape: 'front', opponentShape: 'spread' },
  { name: 'artillery-synergy', year: 5, roster: artillery, opponent: mixed, shape: 'back', opponentShape: 'flank' },
  { name: 'lone-assassin-precision', year: 5,
    roster: ['knight', 'assassin', 'archer', 'mage', 'archer', 'mage', 'knight'],
    opponent: ranged, shape: 'flank', opponentShape: 'back' },
  { name: 'assassins-vs-mixed', year: 3,
    roster: ['knight', 'assassin', 'assassin', 'archer', 'mage'], opponent: mixed, shape: 'spread', opponentShape: 'front' },
  { name: 'mirror-mixed', year: 3, roster: mixed, opponent: mixed, shape: 'cluster', opponentShape: 'cluster' },
];

function deploy(roster: UnitClassId[], team: Team, year: number, shape: Shape): PlacedUnit[] {
  const lanes: Record<Shape, number[]> = {
    front: [3, 2, 4, 1, 5, 0, 6], back: [3, 2, 4, 1, 5, 0, 6],
    cluster: [3, 3, 4, 2, 4, 2, 3], spread: [0, 6, 2, 4, 3, 1, 5], flank: [0, 1, 2, 0, 1, 2, 3],
  };
  const depths: Record<Shape, number[]> = {
    front: [0, 0, 0, 0, 0, 0, 0], back: [2, 2, 2, 2, 2, 2, 2],
    cluster: [0, 1, 1, 1, 2, 2, 2], spread: [0, 1, 2, 0, 2, 1, 2], flank: [0, 0, 0, 1, 1, 1, 1],
  };
  return roster.slice(0, getSpaceCapForYear(year)).map((classId, index) => {
    const lane = lanes[shape][index];
    const depth = depths[shape][index];
    const tier: Tier = year === 5 && index === 1 ? 3 : year >= 3 && (index === 0 || index === 2) ? 2 : 1;
    const hex = oldBoard
      ? offsetToAxial(lane, team === 'player' ? 2 - depth : 5 + depth)
      : offsetToAxial(team === 'player' ? 2 - depth : 6 + depth, lane);
    return { id: `unit-${team}-${index}`, classId, tier, ...hex };
  });
}

function mean(values: number[]): number | null {
  return values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(3)) : null;
}

function analyze(result: BattleResult, focus: Team, experiment?: SimulationOptions['assassinExperiment']) {
  const snapshots = result.snapshots!;
  const opening = snapshots[0].units;
  const final = result.finalUnits;
  const normal = snapshots.filter((entry) => !entry.isSuddenDeath);
  const effects = (type: string) => normal.flatMap((entry) =>
    entry.effects.filter((effect) => effect.type === type && effect.ttlTicks === effect.maxTtlTicks && effect.team === focus)
      .map((effect) => ({ entry, effect }))
  );
  const logs = result.logs.filter((entry) => entry.team === focus);
  const teamUnits = opening.filter((unit) => unit.team === focus);
  const rangedBackline = new Set(opening.filter((unit) => {
    if (unit.range < 2) return false;
    const { col, row } = axialToOffset(unit.q, unit.r);
    if (oldBoard) return unit.team === 'player' ? row < 2 : row > 5;
    return unit.team === 'player' ? col < 2 : col > 6;
  }).map((unit) => unit.id));
  const perUnit = teamUnits.map((unit) => {
    let firstAttack: number | null = null;
    let firstContact: number | null = null;
    let inRange = 0;
    let alive = 0;
    let openingDamage = 0;
    let kites = 0;
    let stalledNearAlly = 0;
    let rangedIntercepts = 0;
    let shieldDepleted = 0;
    let reachedBackline = false;
    let reachedDuringOpening = false;
    let overdrive = 0;
    let firstMaxStacks: number | null = null;
    const supers = logs.filter((log) => log.sourceId === unit.id && log.type === 'super');
    for (let i = 1; i < normal.length; i++) {
      const now = normal[i];
      const before = normal[i - 1];
      const u = now.units.find((entry) => entry.id === unit.id)!;
      const previous = before.units.find((entry) => entry.id === unit.id)!;
      const target = now.units.find((entry) => entry.id === u.targetId);
      const targetBefore = before.units.find((entry) => entry.id === u.targetId);
      const acted = u.attackCount > previous.attackCount;
      const close = target && target.alive && hexDistance(u, target) <= u.range;
      if (acted) {
        firstAttack ??= now.elapsedMs / 1000;
        if (rangedBackline.has(u.targetId ?? '')) {
          reachedBackline = true;
          if (u.initialVanishTicks > 0) reachedDuringOpening = true;
        }
      }
      if (u.range === 1 && (close || acted)) firstContact ??= now.elapsedMs / 1000;
      if (u.initialVanishTicks > 0) openingDamage += u.damageDealt - previous.damageDealt;
      if (u.overdriveTicks > 0) overdrive++;
      if (u.classId === 'archer' && u.atkSpeedStacks >= (u.tier >= 2 ? 4 : 3)) firstMaxStacks ??= now.elapsedMs / 1000;
      if (u.alive) alive++;
      if (close && u.alive && !u.freezeTicks && !u.stunTicks) inRange++;
      if (u.shieldTicks > 0 && u.shield < previous.shield) shieldDepleted += previous.shield - u.shield;
      if (u.range > 1 && targetBefore && u.moveCooldownTicks > previous.moveCooldownTicks &&
          hexDistance(previous, u) === 1 && hexDistance(u, targetBefore) > hexDistance(previous, targetBefore)) kites++;
      if (target?.alive && !close && u.alive && !u.moveCooldownTicks && !u.freezeTicks && !u.stunTicks &&
          u.q === previous.q && u.r === previous.r &&
          now.units.some((ally) => ally.id !== u.id && ally.team === focus && ally.alive && hexDistance(u, ally) === 1)) stalledNearAlly++;
      if (u.classId === 'knight' && i > 1) {
        for (const enemy of now.units) {
          if (enemy.team === focus || enemy.targetId !== u.id || hexDistance(u, enemy) > 1) continue;
          const formerTarget = before.units.find((entry) => entry.id === before.units.find((entry) => entry.id === enemy.id)?.targetId);
          if (formerTarget?.team === focus && formerTarget.range > 1) rangedIntercepts++;
        }
      }
      if (supers.some((log) => log.tick === now.tick && rangedBackline.has(log.targetId ?? ''))) {
        reachedBackline = true;
        if (u.initialVanishTicks > 0) reachedDuringOpening = true;
      }
    }
    const finish = final.find((entry) => entry.id === unit.id)!;
    const activationLogs = logs.filter((log) => log.sourceId === unit.id && log.message.includes('activates kill-triggered'));
    const endOfOpening = (unit.tier === 1 ? 20 : 40) + (experiment === 'opening-stealth' ? 20 : 0);
    return {
      id: unit.id, classId: unit.classId, tier: unit.tier, firstAttack, firstContact, openingDamage,
      dps: finish.damageDealt / Math.max(0.05, alive / 20),
      uptime: inRange / Math.max(1, alive), kites, stalledNearAlly, rangedIntercepts, shieldDepleted,
      firstSuper: supers[0]?.timeSec ?? null, supers: supers.length, kills: finish.kills,
      reachedBackline, reachedDuringOpening,
      survivesOpening: normal[Math.min(endOfOpening, normal.length - 1)].units.find((entry) => entry.id === unit.id)!.alive,
      chains: activationLogs.filter((log) => (normal[log.tick - 1]?.units.find((entry) => entry.id === unit.id)?.killVanishTicks ?? 0) > 1).length,
      taunts: logs.filter((log) => log.sourceId === unit.id && log.message.includes('provokes')).length,
      frenzy: Number(finish.frenzyUsed), firstMaxStacks, overdriveSec: overdrive / 20,
      splashTargets: logs.filter((log) => log.sourceId === unit.id && log.message.includes('(Splash)')).length,
      basics: finish.attackCount,
    };
  });
  const melee = normal.find((entry) => entry.units.some((unit) => {
    const target = entry.units.find((candidate) => candidate.id === unit.targetId);
    return unit.range === 1 && unit.alive && target?.alive && hexDistance(unit, target) === 1;
  }));
  const beforeContact = normal[Math.max(0, (melee?.tick ?? normal.length) - 1)];
  const targetsIn = (type: string, area: (a: { q: number; r: number }, b: { q: number; r: number }) => boolean) =>
    effects(type).map(({ entry, effect }) => normal[Math.max(0, entry.tick - 1)].units.filter((unit) =>
      unit.alive && unit.team !== focus && area(effect, unit)
    ).length);
  const volley = effects('cone_rays').map(({ entry, effect }) => {
    const origin = axialToUnitXY(effect.q, effect.r);
    const rays = (effect.rayAnglesRad ?? []).map((angle) => ({ x: Math.cos(angle), y: Math.sin(angle) }));
    const hits = normal[Math.max(0, entry.tick - 1)].units
      .filter((unit) => unit.alive && unit.team !== focus)
      .map((unit) => {
        const point = axialToUnitXY(unit.q, unit.r);
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        return Math.min(3, rays.filter((ray) => dx * ray.x + dy * ray.y > 0.1 && Math.abs(dy * ray.x - dx * ray.y) <= 0.68).length);
      });
    return { targets: hits.filter((n) => n > 0).length, hits: hits.reduce((sum, n) => sum + n, 0) };
  });
  let hardControlSeconds = 0;
  let frostSeconds = 0;
  for (const entry of normal) {
    for (const unit of entry.units) {
      if (!unit.alive || unit.team === focus) continue;
      if (unit.freezeTicks || unit.stunTicks) hardControlSeconds += 0.05;
      if (unit.atkSlowTicks || unit.moveSlowTicks) frostSeconds += 0.05;
    }
  }
  return {
    focus, win: Number(result.winner === focus), duration: result.durationMs / 1000, suddenDeath: Number(result.ticks > 600),
    hp: focus === 'player' ? result.playerRemainingHpPct : result.aiRemainingHpPct,
    survivors: focus === 'player' ? result.playerSurvivors : result.aiSurvivors,
    firstContact: melee ? melee.elapsedMs / 1000 : null,
    openingRangedDamage: beforeContact.units.filter((unit) => unit.team === focus && unit.range > 1).reduce((n, unit) => n + unit.damageDealt, 0),
    cleaveTargets: targetsIn('barbarian_cleave', (a, b) => hexDistance(a, b) === 1),
    novaTargets: targetsIn('flower_aoe', (a, b) => getFlowerCluster(a).some((cell) => cell.q === b.q && cell.r === b.r)),
    hardControlSeconds, frostSeconds, volley, perUnit,
  };
}

type Measurement = ReturnType<typeof analyze>;
function summarize(rows: Measurement[]) {
  const stats = <T,>(data: T[], extract: (row: T) => number | null) =>
    mean(data.map(extract).filter((n): n is number => n !== null));
  const units = rows.flatMap((row) => row.perUnit);
  const classMetrics = Object.fromEntries(UNIT_CLASS_IDS.map((classId) => {
    const entries = units.filter((unit) => unit.classId === classId);
    const keyMetrics = ['firstAttack', 'firstContact', 'dps', 'uptime', 'firstSuper', 'supers', 'kills', 'openingDamage',
      'chains', 'kites', 'stalledNearAlly', 'rangedIntercepts', 'shieldDepleted', 'taunts', 'frenzy', 'firstMaxStacks',
      'overdriveSec'] as const;
    return [classId, {
      samples: entries.length,
      ...Object.fromEntries(keyMetrics.map((metric) => [metric, stats(entries, (unit) => unit[metric])])),
      backlineRate: stats(entries, (unit) => Number(unit.reachedBackline)),
      openingBacklineRate: stats(entries, (unit) => Number(unit.reachedDuringOpening)),
      openingSurvival: stats(entries, (unit) => Number(unit.survivesOpening)),
      splashPerAttack: mean(entries.filter((unit) => unit.basics > 0).map((unit) => unit.splashTargets / unit.basics)),
    }];
  }));
  return {
    battles: rows.length,
    ...Object.fromEntries((['win', 'duration', 'suddenDeath', 'hp', 'survivors', 'firstContact',
      'openingRangedDamage', 'hardControlSeconds', 'frostSeconds'] as const).map((metric) => [metric, stats(rows, (row) => row[metric])])),
    winInSuddenDeath: stats(rows.filter((row) => row.suddenDeath), (row) => row.win),
    playerSideWin: stats(rows.filter((row) => row.focus === 'player'), (row) => row.win),
    aiSideWin: stats(rows.filter((row) => row.focus === 'ai'), (row) => row.win),
    cleaveTargets: mean(rows.flatMap((row) => row.cleaveTargets)),
    novaTargets: mean(rows.flatMap((row) => row.novaTargets)),
    volleyTargets: mean(rows.flatMap((row) => row.volley.map((cast) => cast.targets))),
    volleyHits: mean(rows.flatMap((row) => row.volley.map((cast) => cast.hits))),
    classMetrics,
  };
}

const seeds = Array.from({ length: 12 }, (_, index) => 8641 + index * 127);
function evaluate(set: Scenario[], experiment?: SimulationOptions['assassinExperiment']) {
  return set.map((scenario) => {
    const rows = seeds.flatMap((seed) => (['player', 'ai'] as const).map((focus) => {
      const playerFormation = deploy(focus === 'player' ? scenario.roster : scenario.opponent, 'player', scenario.year,
        focus === 'player' ? scenario.shape : scenario.opponentShape);
      const aiFormation = deploy(focus === 'ai' ? scenario.roster : scenario.opponent, 'ai', scenario.year,
        focus === 'ai' ? scenario.shape : scenario.opponentShape);
      return analyze(runBattleSimulation({
        playerFormation, aiFormation, seed, isOverclock: scenario.year === 5, recordSnapshots: true,
        recordLogs: true, playerWeights: defaults, aiWeights: defaults, assassinExperiment: experiment,
      }), focus, experiment);
    }));
    return { scenario: scenario.name, rows };
  });
}

function runtime(year: 1 | 5) {
  const playerFormation = deploy(mixed, 'player', year, 'spread');
  const aiFormation = deploy(ranged, 'ai', year, 'cluster');
  const spaceCap = getSpaceCapForYear(year);
  const valorCap = year === 1 ? 0 : 12;
  if (validateFormation(playerFormation, 'player', spaceCap, valorCap).length ||
      validateFormation(aiFormation, 'ai', spaceCap, valorCap).length) throw new Error('Illegal benchmark fixture');
  const simulate = (index: number) => runBattleSimulation({
    playerFormation, aiFormation, seed: 1000 + index, isOverclock: year === 5,
    playerWeights: defaults, aiWeights: defaults,
  });
  for (let i = 0; i < 30; i++) simulate(i);
  const speed = Array.from({ length: 3 }, () => {
    const start = performance.now();
    for (let i = 0; i < 120; i++) simulate(i);
    return 120 * 1000 / (performance.now() - start);
  }).sort((a, b) => a - b);
  const difficulty = year === 1 ? 'normal' : 'hard';
  const results = [1219, 2053, 7109].map((seed) => {
    const ga = runGeneticAlgorithm({
      epoch: 1, year, spaceCap, valorCap, difficulty, currentEpochLogs: [], trainingHistory: [], aiWeights: defaults, seed,
    });
    if (validateFormation(ga.formation, 'ai', spaceCap, valorCap).length) throw new Error('Illegal GA formation');
    const pso = runDualPSO({
      playerFormation, aiFormation: ga.formation, difficulty, previousAiWeights: defaults, previousPlayerWeights: defaults,
      autoTunePlayer: true, isOverclock: year === 5, year, seed,
    });
    const heldOut = [3429, 4045, 5183, 9337, 17451, 25421].map((heldSeed) => {
      const options = { playerFormation, aiFormation: ga.formation, seed: heldSeed, isOverclock: year === 5 };
      return {
        default: runBattleSimulation(options).winner === 'ai',
        tuned: runBattleSimulation({ ...options, aiWeights: pso.aiWeights }).winner === 'ai',
      };
    });
    return { gaMs: ga.elapsedMs, gaGenerations: ga.generationsRun, gaBattles: ga.battlesSimulated, gaStatus: ga.cutoffReason,
      psoMs: pso.elapsedMs, psoBattles: pso.battlesSimulated, psoStatus: pso.cutoffReason, validationSeeds: pso.validationSeeds,
      defaultWins: heldOut.filter((x) => x.default).length, tunedWins: heldOut.filter((x) => x.tuned).length,
      gaValor: getInvestedValor(ga.formation) };
  });
  return { year, size: spaceCap, medianBattlesPerSecond: Math.round(speed[1]), results };
}

const base = evaluate(scenarios);
const assassinScenarios = scenarios.filter((scenario) => /assassin|skirmisher/.test(scenario.name));
const experiments = Object.fromEntries(([undefined, 'opening-stealth', 'teleport-reach', 'opening-mobility'] as const)
  .filter((variant) => !oldBoard || !variant).map((variant) => {
    const group = variant ? evaluate(assassinScenarios, variant) : base.filter((entry) =>
      assassinScenarios.some((scenario) => scenario.name === entry.scenario));
    return [variant ?? 'baseline', {
      total: summarize(group.flatMap((entry) => entry.rows)),
      scenarios: group.map((entry) => ({ name: entry.scenario, ...summarize(entry.rows) })),
    }];
  }));
console.log(JSON.stringify({
  board: oldBoard ? '8×7' : '7×9', seeds, total: summarize(base.flatMap((entry) => entry.rows)),
  scenarios: base.map((entry) => ({ name: entry.scenario, ...summarize(entry.rows) })),
  experiments, runtime: [runtime(1), runtime(5)],
  stats: UNIT_CLASS_IDS.map((classId) => ({ classId, tags: CLASS_DEFS[classId].tags,
    tiers: ([1, 2, 3] as const).map((tier) => getUnitStatsForTier(classId, tier)) })),
}, null, 2));
