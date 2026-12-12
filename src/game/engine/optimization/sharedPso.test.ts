import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceEpoch, createYearLog, retryYear } from '../../campaign/progression';
import { runPSOInWorker } from '../aiWorkerClient';
import { getDefaultPSOProfile, UNIT_CLASS_IDS } from '../classes';
import { validateFormation } from '../economy';
import { scoreBattleForTeam } from '../fitness';
import { runGeneticAlgorithm } from '../ga';
import { axialToOffset, BATTLEFIELD_CONFIG, deploymentHex, offsetToAxial } from '../hex';
import { createInitialCampaignState, migrateCampaignState } from '../persistence';
import { runBattleSimulation, selectOpeningTarget } from '../simulator';
import type { ClassPSOProfile, PlacedUnit, Team, Tier, UnitClassId } from '../types';
import { evaluateSharedTrial, runSharedPSO, sharedPromotion, sharedTrials } from './sharedPso';
import { newSharedTacticalMemory, sharedBattleInputs, type SharedTacticalScore } from './sharedTacticalMemory';

const unit = (team: Team, classId: UnitClassId, row: number, tier: Tier = 1): PlacedUnit =>
  ({ id: `${team}-${classId}-${row}`, tier, classId, ...deploymentHex(team, 0, row) });
const field = {
  playerFormation: [unit('player', 'knight', 3), unit('player', 'archer', 4)],
  aiFormation: [unit('ai', 'knight', 3), unit('ai', 'archer', 4)],
  isOverclock: false, seed: 91, difficulty: 'normal' as const,
};
const defaultProfile = getDefaultPSOProfile();

test('canonical defaults give both armies the same immutable-by-convention profile and presets disable tactics', () => {
  const shared = sharedBattleInputs(defaultProfile, { enabled: true, applyTo: { player: true, ai: true } });
  assert.equal(shared.playerWeights, shared.aiWeights);
  const one = sharedBattleInputs(defaultProfile, { enabled: true, applyTo: { player: false, ai: true } });
  assert.deepEqual(one.controllers, { player: 'basic', ai: 'advanced' });
  const disabled = runSharedPSO({ ...field, application: { enabled: false, applyTo: { player: true, ai: true } } });
  assert.equal(disabled.battlesSimulated, 0);
  assert.equal(disabled.shared!.termination, 'disabled');
  const fixed = sharedBattleInputs(disabled.sharedProfile!, disabled.shared!.application);
  assert.deepEqual(fixed.controllers, { player: 'basic', ai: 'basic' });
  const ga = runGeneticAlgorithm({
    ...fixed, fixedOpponentWeights: fixed.playerWeights, epoch: 1, year: 1, spaceCap: 3, valorCap: 0, difficulty: 'easy',
    currentEpochLogs: [], trainingHistory: [], seed: 14, compactSearch: true, deterministicSearch: true,
  });
  assert.ok(ga.battlesSimulated > 0);
  assert.deepEqual(validateFormation(ga.formation, 'ai', 3, 0), []);
});

test('the same class and tier play mechanically identically under either faction presentation', () => {
  for (const tier of [1, 2, 3] as const) {
    const options = {
      ...field, playerFormation: UNIT_CLASS_IDS.map((cls, row) => unit('player', cls, row + 1, tier)),
      aiFormation: UNIT_CLASS_IDS.map((cls, row) => unit('ai', cls, 5 - row, tier)),
      ...sharedBattleInputs(defaultProfile, { enabled: true, applyTo: { player: true, ai: true } }),
      recordLogs: false, recordTelemetry: false, recordSnapshots: false,
    };
    const { playerFaction: _magic, ...one } = runBattleSimulation({ ...options, playerFaction: 'magic' });
    const { playerFaction: _machine, ...two } = runBattleSimulation({ ...options, playerFaction: 'machine' });
    assert.deepEqual(one, two);
  }
});

test('mirrored geometry preserves a tactical choice and the same profile reacts to changed threats', () => {
  const place = (id: string, classId: UnitClassId, col: number, row: number): PlacedUnit =>
    ({ id, classId, tier: 1, ...offsetToAxial(col, row) });
  const allies = [place('actor', 'knight', 4, 3), place('ally', 'mage', 2, 3)];
  const enemies = [place('front', 'barbarian', 6, 3), place('diver', 'barbarian', 2, 4)];
  const profile = getDefaultPSOProfile();
  profile.knight.w_allyProtection = 1;
  const reflect = (unit: PlacedUnit) => {
    const { col, row } = axialToOffset(unit.q, unit.r);
    return { ...unit, ...offsetToAxial(col, BATTLEFIELD_CONFIG.rows - 1 - row) };
  };
  assert.equal(selectOpeningTarget('actor', allies, enemies, profile, profile)?.id, 'diver');
  assert.equal(selectOpeningTarget('actor', allies.map(reflect), enemies.map(reflect), profile, profile)?.id, 'diver');
  assert.equal(selectOpeningTarget('actor', allies, [enemies[0], place('diver', 'barbarian', 8, 4)], profile, profile)?.id, 'front');
});

test('champion-challenger pairs keep scenarios and seeds fixed and score the candidate army', () => {
  const reference = getDefaultPSOProfile();
  const alternate = getDefaultPSOProfile();
  alternate.knight.w_engagement = 0.2;
  const candidate = getDefaultPSOProfile();
  candidate.archer.d_kite = 0.85;
  const scenario = { ...field, id: 'mirror' };
  const trials = sharedTrials([scenario], 29, [reference, alternate]);
  assert.deepEqual(trials.map(({ candidateSide }) => candidateSide), ['ai', 'player', 'ai', 'player']);
  assert.equal(new Set(trials.map(({ seed }) => seed)).size, 1);
  for (const trial of trials) {
    const expected = runBattleSimulation({ ...scenario, seed: trial.seed,
      playerWeights: trial.candidateSide === 'player' ? candidate : trial.reference,
      aiWeights: trial.candidateSide === 'ai' ? candidate : trial.reference,
      recordLogs: false, recordSnapshots: false, recordTelemetry: false });
    assert.deepEqual(evaluateSharedTrial(trial, candidate), scoreBattleForTeam(expected, trial.candidateSide));
  }
});

test('iterative shared PSO is seeded, bounded, and preserves knowledge for absent classes', () => {
  const memory = newSharedTacticalMemory();
  memory.incumbent.mage.p_freeze = 0.83;
  const options = { ...field, memory, deterministicSearch: true, compactSearch: true, maxBattles: 64 };
  const first = runSharedPSO(options);
  const second = runSharedPSO(options);
  assert.ok(first.shared!.advancedSwarmIterations >= 1);
  assert.ok(first.shared!.evaluatedUpdates >= 4);
  assert.ok(first.battlesSimulated <= 64);
  assert.ok(first.shared!.diversity > 0);
  assert.ok(!first.shared!.activeClasses.includes('mage'));
  assert.equal(first.sharedProfile!.mage.p_freeze, 0.83);
  assert.equal(first.playerWeights, first.aiWeights);
  assert.deepEqual(first.sharedProfile, second.sharedProfile);
  assert.equal(first.battlesSimulated, second.battlesSimulated);
  assert.equal(first.shared!.bestFitness, second.shared!.bestFitness);
  const counter = first.shared!;
  assert.ok(counter.trainingSeeds.every((seed) => !counter.matchSeeds.includes(seed) && !counter.persistentSeeds.includes(seed)));
  for (const values of Object.values(first.sharedProfile as ClassPSOProfile)) {
    if (typeof values === 'object') assert.ok(Object.values(values).every((value) => value >= 0 && value <= 1));
  }
  const short = runSharedPSO({ ...options, maxBattles: 11 });
  assert.equal(short.shared!.advancedSwarmIterations, 0);
  assert.equal(short.shared!.profileSource, 'incumbent');
  assert.deepEqual(short.sharedProfile, memory.incumbent);
});

test('shared promotion requires enough evidence and rejects a lost faction perspective', () => {
  const score: SharedTacticalScore = { samples: 8, wins: 4, fitness: 0.5,
    sides: { ai: { samples: 4, wins: 2, fitness: 0.5 }, player: { samples: 4, wins: 2, fitness: 0.5 } },
    contexts: { frontal: { samples: 8, wins: 4, fitness: 0.5 } } };
  assert.equal(sharedPromotion(score, score), 'retained');
  assert.equal(sharedPromotion(score, { ...score, samples: 6, fitness: 0.8 }), 'insufficient');
  assert.equal(sharedPromotion(score, { ...score, fitness: 0.8,
    sides: { ai: { samples: 4, wins: 3, fitness: 0.95 }, player: { samples: 4, wins: 1, fitness: 0.3 } },
  }), 'retained');
  assert.equal(sharedPromotion(score, { ...score, fitness: 0.8 }), 'accepted');
});

test('old side profiles become separate challengers and memory survives save and Epoch transitions', () => {
  const { sharedTactics, ...old } = createInitialCampaignState();
  old.lastBestAiWeights.knight.w_engagement = 0.17;
  old.lastBestPlayerWeights.knight.w_engagement = 0.87;
  old.playerFormation = [...field.playerFormation];
  const migrated = migrateCampaignState(JSON.parse(JSON.stringify(old)))!;
  const memory = migrated.sharedTactics!;
  assert.equal(memory.incumbent.knight.w_engagement, 0.5);
  assert.deepEqual(memory.migrationCandidates.map((profile) => profile.knight.w_engagement), [0.17, 0.87]);
  assert.deepEqual(migrateCampaignState(JSON.parse(JSON.stringify(migrated)))!.sharedTactics, memory);
  const truncated = runSharedPSO({ ...field, memory, deterministicSearch: true, maxBattles: 1 });
  assert.equal(truncated.sharedMemory!.migrationCandidates.length, 2);
  const validated = { ...memory, incumbent: memory.migrationCandidates[0], revision: 1, validatedEpoch: 1, migrationCandidates: [] };
  const advanced = advanceEpoch({ ...migrated, sharedTactics: validated, phase: 'RESULT', playerWins: 3 });
  assert.equal(advanced.epoch, 2);
  assert.deepEqual(advanced.sharedTactics, validated);
  const result = runBattleSimulation(field);
  const log = { ...createYearLog({ ...migrated, ...field, aiFormation: [...field.aiFormation] }, result),
    sharedTacticsBefore: memory, sharedTacticsAfter: validated };
  assert.deepEqual(retryYear({ ...migrated, phase: 'RESULT', sharedTactics: validated, currentEpochLogs: [log] }).sharedTactics, memory);
});

test('abort is checked during optimizer evaluation and before starting a worker request', async () => {
  let checks = 0;
  const interrupted = runSharedPSO({ ...field, deterministicSearch: true, shouldCancel: () => ++checks > 5 });
  assert.equal(interrupted.shared!.termination, 'cancelled');
  assert.equal(interrupted.shared!.profileSource, 'incumbent');
  assert.ok(interrupted.battlesSimulated < 8);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runPSOInWorker(field, () => assert.fail('Cancelled work reported progress'), controller.signal),
    { name: 'AbortError' });
});
