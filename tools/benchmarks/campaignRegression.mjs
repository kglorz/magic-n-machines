// Native campaign adapter with the shipped single-worker WebAssembly module.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCampaignSearch } from '../../src/game/campaign/combinedSearch.ts';
import { createYearLog } from '../../src/game/campaign/progression.ts';
import { createInitialCampaignState } from '../../src/game/engine/persistence.ts';
import { initializeFramework, orderedOptions } from '../../src/game/engine/framework/runtime.ts';
import { runBattleSimulation } from '../../src/game/engine/framework/combat.ts';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios.ts';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes.ts';
import { tacticalProfileIdentity } from '../../src/game/engine/optimization/sharedTacticalMemory.ts';

const [arm, path, count = '30', start = '0'] = process.argv.slice(2);
const native = await initializeFramework(false, pathToFileURL(resolve(path) + '/'));
const timed = arm.startsWith('timed');
if (!['previous','corrected','timed','timed-previous','timed-opening'].includes(arm)) throw Error('Unknown arm');
for (let id = +start; id < +start + +count; id++) {
  const year = arm === 'timed' ? 1 + 2 * (id % 3) : 1;
  const seed = 7319921 + id * 39419;
  const field = benchmarkScenario('holdout', year, ARCHETYPES[id % 10], 80 + Math.floor(id / 10));
  const state = { ...createInitialCampaignState(true), ...field, epoch: 3, battleSeed: seed,
    aiValorEarned: field.aiValor, playerValorEarned: field.playerValor };
  const next = benchmarkScenario('holdout', year, ARCHETYPES[(id + 3) % 10], 80 + Math.floor(id / 10));
  state.trainingHistory = [1,2].map(epoch => {
    const battleSeed = seed + epoch * 7137;
    const battle = runBattleSimulation({ ...field, playerWeights: state.playerWeights, aiWeights: state.aiWeights,
      seed: battleSeed, recordLogs: false, recordSnapshots: false });
    return createYearLog({ ...state, epoch, battleSeed }, battle);
  });
  const { ga, pso, battle } = await runCampaignSearch(state, {
    difficulty: 'normal', applyToPlayer: true, signal: new AbortController().signal,
    async deploy(options) {
      assert.equal('playerFormation' in options, false);
      assert.deepEqual(options.fixedOpponentWeights, options.aiWeights);
      if (arm === 'previous' || arm === 'timed-previous') delete options.observedHistory;
      else if (year === 1) assert.equal(options.observedHistory.length, 2);
      return native.runGA(timed ? options : { ...options, deterministicSearch: true, maxBattles: 96 }, undefined);
    },
    async tune(options) {
      return native.runPSO(timed ? options : { ...options, deterministicSearch: true, maxBattles: 128 }, undefined);
    },
  });
  assert.deepEqual(battle.aiWeights, battle.playerWeights);
  const params = orderedOptions({ ...battle, recordLogs: true, recordSnapshots: true });
  const full = native.simulate(params);
  const live = new native.LiveBattle(params);
  try {
    const frames = [];
    for (;;) {
      const update = live.advance(73);
      frames.push(...update.frames);
      if (update.done) break;
    }
    const end = live.result();
    assert.deepEqual(end.events, full.events);
    assert.deepEqual(frames, Array.from(full.frames));
    assert.deepEqual(end.nativeFitness, full.nativeFitness);
    assert.equal(end.winner, full.winner);
  } finally { live.delete(); }
  const check = playerFormation => Array.from({ length: 4 }, (_, i) => native.simulate(orderedOptions({
    ...battle, playerFormation, seed: seed + i, recordLogs: false, recordSnapshots: false,
  })).nativeFitness.ai);
  const repeat = check(field.playerFormation);
  assert.deepEqual(repeat[0], full.nativeFitness.ai);
  const score = values => values.filter(r => r.won).length;
  const shared = pso.shared;
  const changed = !timed && id >= 30 ? native.runPSO({
    playerFormation: next.playerFormation, aiFormation: ga.formation, isOverclock: field.isOverclock,
    application: shared.application, memory: state.sharedTactics, history: state.trainingHistory, epoch: state.epoch, year,
    seed: seed + year * 313, difficulty: 'normal', persistentBudgetMs: 850, deterministicSearch: true, maxBattles: 128,
  }, undefined) : undefined;
  const switched = changed && Array.from({ length: 4 }, (_, i) => native.simulate(orderedOptions({
    ...battle, playerFormation: next.playerFormation, seed: seed + i, recordLogs: false, recordSnapshots: false,
    playerWeights: changed.sharedProfile, aiWeights: changed.sharedProfile,
  })).nativeFitness.ai);
  console.log(JSON.stringify({ arm, id, seed, scenario: field.id, switchScene: next.id, army: ga.formation,
    ga: ga.battlesSimulated, gaMs: ga.elapsedMs, generations: ga.generationsRun, diagnostics: ga.diagnostics,
    history: ga.intelligence?.historicalOpponents, predicted: ga.winRate, prediction: ga.fitness,
    gaProfile: tacticalProfileIdentity(state.sharedTactics.incumbent), profile: tacticalProfileIdentity(pso.sharedProfile),
    pso: shared.battles, psoMs: pso.elapsedMs, particles: shared.initialEvaluations,
    advanced: shared.advancedSwarmIterations, validationMs: shared.validationMs, attempts: shared.promotionAttempts,
    adaptedSwitch: switched && score(switched), switchPso: changed?.battlesSimulated,
    switchProfile: changed && tacticalProfileIdentity(changed.sharedProfile),
    termination: shared.termination, winner: full.winner, actual: full.nativeFitness.ai,
    frames: full.frames.length, events: full.events.length, wins: score(repeat),
    fitness: repeat.reduce((s,x) => s + x.fitness / 4, 0), switch: score(check(next.playerFormation)) }));
}
