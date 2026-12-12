import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { scoreBattleForTeam } from '../../src/game/engine/fitness';
import { runBattleSimulation as simulateReference } from '../../src/game/engine/simulator';
import { runBattleSimulation } from '../../src/game/engine/framework/combat';
import { framework, FRAMEWORK_ABI, orderedOptions } from '../../src/game/engine/framework/runtime';
import { runSharedPSO } from '../../src/game/engine/optimization/sharedPso';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { newSharedTacticalMemory } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { initialPolicy } from '../../src/game/engine/optimization/intelligencePolicy';
import { INTELLIGENCE_VERSION } from '../../src/game/engine/optimization/intelligenceTypes';

test('Versioned WebAssembly browser ABI runs combat and returns its native fitness', () => {
  const module = framework();
  assert.equal(module.diagnostics().abi, FRAMEWORK_ABI);
  for (const backend of Object.values(module.diagnostics().backends)) assert.equal(backend, 'cpp-wasm');
  for (const year of [1, 3, 5]) {
    for (const type of ['aggressive', 'infiltration', 'ranged'] as const) {
      const field = benchmarkScenario('tactical', year, type, 1);
      const options = { ...field, recordSnapshots: true, recordLogs: true, recordTelemetry: true };
      const expected = simulateReference(options);
      const actual = runBattleSimulation(options);
      assert.equal(actual.winner, expected.winner);
      assert.equal(actual.ticks, expected.ticks);
      assert.deepEqual(actual.fitnessSnapshot, expected.fitnessSnapshot);
      const state = (result: typeof expected) => result.snapshots?.map(frame => frame.units.map(unit =>
        [unit.id, unit.q, unit.r, unit.hp, unit.shield, unit.energy, unit.targetId, unit.alive]));
      assert.deepEqual(state(actual), state(expected));
      assert.deepEqual(actual.logs.filter(log => log.type === 'kill').map(log => [log.tick, log.sourceId, log.targetId]),
        expected.logs.filter(log => log.type === 'kill').map(log => [log.tick, log.sourceId, log.targetId]));
      for (const team of ['player', 'ai'] as const) assert.deepEqual(actual.nativeFitness[team], scoreBattleForTeam(expected, team));
    }
  }
});

test('Incremental combat packs retrievable events and finishes with headless parity', () => {
  const native = framework();
  const params = orderedOptions({ ...benchmarkScenario('tactical', 3, 'ranged'), recordSnapshots: true, recordLogs: true });
  const full = native.simulate(params);
  const live = new native.LiveBattle(params);
  try {
    let events = 0;
    const frames: number[] = [];
    for (;;) {
      const update = live.advance(73);
      frames.push(...update.frames);
      assert.equal(live.events(events).length, (update.eventCount - events) * full.eventStride);
      events = update.eventCount;
      if (update.done) break;
    }
    const ending = live.result();
    assert.deepEqual(ending.finalFrame, full.finalFrame);
    assert.deepEqual(ending.events, full.events);
    assert.deepEqual(frames, Array.from(full.frames!));
    assert.deepEqual(ending.nativeFitness, full.nativeFitness);
  } finally { live.delete(); }
});

test('Browser ABI GA and unified PSO preserve recorded decisions and report progress', () => {
  const native = framework();
  const options = { epoch: 1, year: 1, seed: 593, difficulty: 'easy' as const, deterministicSearch: true,
    spaceCap: 3, valorCap: 5, aiWeights: getDefaultPSOProfile(), currentEpochLogs: [], trainingHistory: [] };
  const expectedGA = runGeneticAlgorithm(options);
  const generations: number[] = [];
  const actualGA = native.runGA(options, progress => { if (!progress.done) generations.push(progress.generation); });
  assert.deepEqual(actualGA.formation, expectedGA.formation);
  assert.deepEqual(actualGA.fitnessHistory, expectedGA.fitnessHistory);
  assert.equal(actualGA.battlesSimulated, expectedGA.battlesSimulated);
  assert.equal(generations.length, expectedGA.generationsRun);

  const match = { ...benchmarkScenario('tactical', 1, 'compact'), seed: 593, difficulty: 'normal' as const,
    deterministicSearch: true, maxBattles: 90 };
  const expectedPSO = runSharedPSO(match);
  const iterations: number[] = [];
  const actualPSO = native.runPSO(match, progress => { if (!progress.done) iterations.push(progress.iteration); });
  assert.deepEqual(actualPSO.sharedProfile, expectedPSO.sharedProfile);
  assert.equal(actualPSO.shared.advancedSwarmIterations, expectedPSO.shared.advancedSwarmIterations);
  assert.equal(actualPSO.battlesSimulated, expectedPSO.battlesSimulated);
  assert.ok(iterations.length > 0);
  assert.deepEqual(iterations, [...iterations].sort((a, b) => a - b));
});

test('Versioned intelligence exchange preserves tactical memory and Machine policy', () => {
  const native = framework();
  const tactical = newSharedTacticalMemory();
  tactical.revision = 2;
  tactical.incumbent.mage.p_freeze = 0.22;
  const strategic = { version: INTELLIGENCE_VERSION, policy: initialPolicy('hard'), pendingStrategies: [] };
  strategic.policy.revision = 3;
  const wire = native.exportIntelligence(native.importIntelligence({ abi: FRAMEWORK_ABI, tactical, strategic }));
  assert.deepEqual(wire.tactical, tactical);
  assert.deepEqual(wire.strategic, strategic);
  assert.deepEqual(native.tacticalProfile(wire.tactical), tactical.incumbent);
});
