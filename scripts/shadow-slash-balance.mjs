import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = process.argv[2] ?? 'b61fc62';
const seedCount = Number(process.argv[3] ?? 32);
if (!Number.isInteger(seedCount) || seedCount < 1) throw new Error('Seed count must be a positive integer.');

async function loadEngine(ref) {
  const bundle = await build({
    absWorkingDir: root,
    stdin: {
      contents: ['simulator', 'hex', 'classes', 'ga', 'pso']
        .map((module) => `export * from './${module}';`).join('\n'),
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    plugins: [{
      name: 'engine-source',
      setup(builder) {
        builder.onResolve({ filter: /^\.\// }, ({ path }) => ({ path: `${basename(path)}.ts`, namespace: 'engine' }));
        builder.onLoad({ filter: /\.ts$/, namespace: 'engine' }, ({ path: filename }) => {
          if (!ref) return { contents: readFileSync(join(root, 'src', 'engine', filename), 'utf8'), loader: 'ts' };
          let contents = execFileSync('git', ['show', `${ref}:src/engine/${filename}`], { cwd: root, encoding: 'utf8' });
          if (filename === 'simulator.ts') {
            // Capture exact results at the old single-target resolver, before another unit acts.
            const start = contents.indexOf('      addLog(ctx, unit.team, \'super\', `${unitLabel(unit)} blinks');
            const end = contents.indexOf('      unit.energy = 0;', start);
            if (start < 0 || end < 0) throw new Error('Expected the original single-target Shadow Slash.');
            const section = contents.slice(start, end);
            contents = contents.slice(0, start) + `
              const victimHpBefore = chosenEnemy.hp;
              const castLogIndex = ctx.logs.length;
              ${section}
              if (ctx.recordLogs && unit.tier === 3) {
                ctx.logs[castLogIndex].benchmarkCast = {
                  origin: { q: oldQ, r: oldR }, finalPosition: { q: unit.q, r: unit.r },
                  initialVanishActive: unit.initialVanishTicks > 0, manaRefund: 0,
                  clones: [{ actualHPDamage: victimHpBefore - chosenEnemy.hp, killed: !chosenEnemy.alive }],
                };
              }
            ` + contents.slice(end);
          }
          return { contents, loader: 'ts' };
        });
      },
    }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}

const [previous, revised] = await Promise.all([loadEngine(baseline), loadEngine()]);
const clustered = [[2, 3], [2, 2], [1, 3], [2, 4], [1, 2], [1, 4], [0, 3]];
const spread = [[2, 0], [2, 6], [1, 3], [2, 2], [2, 4], [0, 1], [0, 5]];
const formation = (team, lineup, positions) => lineup.map(([classId, tier], index) => {
  const [col, row] = positions[index];
  return {
    id: `${team}_${index}`, classId, tier,
    ...revised.offsetToAxial(team === 'player' ? col : 8 - col, row),
  };
});
const early = [['assassin', 3], ['knight', 1], ['archer', 1]];
const late = [['assassin', 3], ['knight', 2], ['barbarian', 2], ['archer', 2], ['mage', 1], ['assassin', 1], ['mage', 1]];
const scenarios = [
  { name: 'Knight-heavy', attackers: late, classes: ['knight', 'knight', 'knight', 'knight', 'barbarian', 'archer', 'mage'] },
  { name: 'Barbarian-heavy', attackers: late, classes: ['barbarian', 'barbarian', 'barbarian', 'barbarian', 'knight', 'archer', 'mage'] },
  { name: 'Assassin-heavy', attackers: late, classes: ['assassin', 'assassin', 'assassin', 'assassin', 'knight', 'archer', 'mage'], spread: true },
  { name: 'Archer-heavy', attackers: late, classes: ['archer', 'archer', 'archer', 'archer', 'knight', 'knight', 'mage'], spread: true },
  { name: 'Mage-heavy', attackers: late, classes: ['mage', 'mage', 'mage', 'mage', 'knight', 'knight', 'archer'] },
  { name: 'Mixed, spread', attackers: late, classes: ['knight', 'barbarian', 'assassin', 'archer', 'mage', 'knight', 'archer'], spread: true },
  { name: 'Small early army, first T3', attackers: early, classes: ['knight', 'barbarian', 'archer'] },
  { name: 'Stacked T3, spread', attackers: [['assassin', 3], ['assassin', 3], ['assassin', 2], ['barbarian', 1], ['archer', 1], ['mage', 1], ['knight', 1]],
    classes: ['knight', 'barbarian', 'assassin', 'archer', 'mage', 'knight', 'archer'], spread: true },
  { name: 'Single enemy', attackers: [['assassin', 3]], classes: ['knight'] },
];
const weights = revised.getDefaultPSOProfile();

function inputs(scenario, index, valor = 'assassin') {
  const positions = scenario.spread ? spread : clustered;
  const tiers = scenario.classes.length === 7 ? [3, 2, 2, 2, 1, 1, 1] : scenario.classes.length === 3 ? [3, 1, 1] : [3];
  const attackers = scenario.attackers.map((unit) => [...unit]);
  if (valor !== 'assassin') attackers[0][1] = 1;
  if (valor === 'ally') attackers.find(([id, tier]) => id !== 'assassin' && tier === 1)[1] = 3;
  return {
    playerFormation: formation('player', attackers, positions),
    aiFormation: formation('ai', scenario.classes.map((id, index) => [id, tiers[index]]), positions),
    playerWeights: weights, aiWeights: weights,
    seed: index + 1, isOverclock: scenario.classes.length === 7,
  };
}

function summarize(engine, scenario, valor = 'assassin') {
  const totals = {
    wins: 0, casts: 0, strikes: 0, damage: 0, kills: 0, multiKills: 0, infiltrations: 0,
    survived: 0, openingDamage: 0, hiddenTicks: 0, aliveTicks: 0, refunds: 0, singleEnemyCasts: 0,
    assassins: 0, repeatedMultiKills: 0,
  };
  for (let index = 0; index < seedCount; index++) {
    const options = inputs(scenario, index, valor);
    const record = valor === 'assassin';
    const result = engine.runBattleSimulation({ ...options, recordLogs: record, recordSnapshots: record });
    totals.wins += Number(result.winner === 'player');
    if (!record) continue;
    const tracked = options.playerFormation.filter((unit) => unit.classId === 'assassin' && unit.tier === 3);
    totals.assassins += tracked.length;
    for (const { id } of tracked) {
      const unitIndex = result.finalUnits.findIndex((unit) => unit.id === id);
      let lastDamage = 0;
      for (const snapshot of result.snapshots) {
        const unit = snapshot.units[unitIndex];
        if (snapshot.tick > 0 && unit.alive && !snapshot.isSuddenDeath) {
          totals.aliveTicks++;
          totals.hiddenTicks += Number(unit.vanishTicks > 0);
        }
        if (snapshot.tick > 0 && snapshot.tick < 40) totals.openingDamage += unit.damageDealt - lastDamage;
        lastDamage = unit.damageDealt;
      }
      let multiKills = 0;
      for (const log of result.logs) {
        const cast = log.shadowSlash ?? log.benchmarkCast;
        if (log.sourceId !== id || !cast) continue;
        const kills = cast.clones.filter((clone) => clone.killed).length;
        totals.casts++;
        totals.strikes += cast.clones.length;
        totals.damage += cast.clones.reduce((sum, clone) => sum + clone.actualHPDamage, 0);
        totals.kills += kills;
        multiKills += Number(kills > 1);
        totals.refunds += Number(cast.manaRefund > 0);
        totals.infiltrations += Number(!revised.isHexInTeamZone(cast.origin.q, cast.origin.r, 'ai') &&
          revised.isHexInTeamZone(cast.finalPosition.q, cast.finalPosition.r, 'ai'));
        const prior = result.snapshots[log.tick - 1];
        totals.singleEnemyCasts += Number(prior.units.filter((unit) => unit.alive && unit.team === 'ai').length === 1);
        const later = result.snapshots[Math.min(log.tick + 40, result.ticks)];
        totals.survived += Number(later.units[unitIndex].alive);
      }
      totals.multiKills += multiKills;
      totals.repeatedMultiKills += Number(multiKills > 1);
    }
  }
  const round = (value) => Number(value.toFixed(2));
  const perCast = (value) => totals.casts ? round(value / totals.casts) : null;
  if (valor !== 'assassin') return round(totals.wins * 100 / seedCount);
  return {
    winPct: round(totals.wins * 100 / seedCount), casts: totals.casts,
    hpPerCast: perCast(totals.damage), strikesPerCast: perCast(totals.strikes), killsPerCast: perCast(totals.kills),
    castsPerAssassin: round(totals.casts / totals.assassins),
    infiltrations: totals.infiltrations, survivalPct: perCast(totals.survived * 100),
    openingDamagePerAssassin: round(totals.openingDamage / totals.assassins),
    vanishUptimePct: round(totals.hiddenTicks * 100 / totals.aliveTicks),
    refundPct: perCast(totals.refunds * 100), multiKills: totals.multiKills,
    singleEnemyCasts: totals.singleEnemyCasts, repeatedMultiKills: totals.repeatedMultiKills,
  };
}

function optimizerTrials(engine, options) {
  const wallNow = performance.now.bind(performance);
  const timing = (run) => {
    const start = wallNow();
    const result = run();
    const ms = wallNow() - start;
    return { battles: result.battlesSimulated, cacheHits: result.cacheHits, ms: Math.round(ms), msPerBattle: Number((ms / result.battlesSimulated).toFixed(2)) };
  };

  // Disable deadlines so timings compare completed workloads with deterministic seeds.
  const savedNow = performance.now;
  const history = {
    epoch: 1, year: 5, ...options, winner: 'player',
    battlefieldVersion: engine.BATTLEFIELD_CONFIG.version, formationBattlefieldVersion: engine.BATTLEFIELD_CONFIG.version,
    rulesVersion: engine.COMBAT_RULES_VERSION, durationMs: 6000,
    playerRemainingHpPct: 0.5, aiRemainingHpPct: 0, playerSurvivors: 3, aiSurvivors: 0,
  };
  performance.now = () => 0;
  try {
    return {
      ga: timing(() => engine.runGeneticAlgorithm({
        epoch: 1, year: 5, spaceCap: 7, valorCap: 12, difficulty: 'normal',
        currentEpochLogs: [history], trainingHistory: [], aiWeights: weights, seed: 90210,
      })),
      pso: timing(() => engine.runDualPSO({
        ...options, previousAiWeights: weights, previousPlayerWeights: weights,
        autoTunePlayer: true, difficulty: 'normal', seed: 90210,
      })),
    };
  } finally {
    performance.now = savedNow;
  }
}

function headlessBenchmark() {
  const options = scenarios.flatMap((scenario) => Array.from({ length: seedCount }, (_, index) => ({
    ...inputs(scenario, index), recordLogs: false, recordSnapshots: false,
  })));
  const timings = [[], []];
  const engines = [previous, revised];
  for (const engine of engines) for (const input of options.slice(0, 32)) engine.runBattleSimulation(input);
  for (let trial = 0; trial < 4; trial++) {
    for (const version of trial % 2 === 0 ? [0, 1] : [1, 0]) {
      const start = performance.now();
      for (const input of options) engines[version].runBattleSimulation(input);
      timings[version].push(Number(((performance.now() - start) / options.length).toFixed(3)));
    }
  }
  return { battlesPerTrial: options.length, previousMsPerBattle: timings[0], revisedMsPerBattle: timings[1] };
}

function verifyLowerTierParity() {
  for (const tier of [1, 2]) {
    const scenario = { ...scenarios[6], attackers: [['assassin', tier], ...early.slice(1)] };
    for (let index = 0; index < seedCount; index++) {
      const options = { ...inputs(scenario, index), recordLogs: true, recordSnapshots: true };
      // Use matching lower-tier lineups on both factions.
      options.aiFormation = formation('ai', [['assassin', tier], ['knight', 1], ['archer', 1]], clustered);
      const { rulesVersion: oldVersion, ...oldBattle } = previous.runBattleSimulation(options);
      const { rulesVersion: newVersion, ...newBattle } = revised.runBattleSimulation(options);
      assert.ok(newVersion > (oldVersion ?? previous.COMBAT_RULES_VERSION));
      assert.deepEqual(newBattle, oldBattle);
    }
  }
  return seedCount * 2;
}

console.log(JSON.stringify({
  baseline, seedCount, lowerTierParityBattles: verifyLowerTierParity(),
  scenarios: scenarios.map((scenario) => ({
    name: scenario.name, previous: summarize(previous, scenario), revised: summarize(revised, scenario),
    unspentValorWinPct: summarize(revised, scenario, 'unspent'),
    allyValorWinPct: scenario.attackers.some(([id, tier]) => id !== 'assassin' && tier === 1)
      ? summarize(revised, scenario, 'ally') : null,
  })),
  headless: headlessBenchmark(),
  optimizer: {
    previous: optimizerTrials(previous, inputs(scenarios[7], 0)),
    revised: optimizerTrials(revised, inputs(scenarios[7], 0)),
  },
}, null, 2));
