import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceEpoch, createYearLog, retryYear } from '../../campaign/progression';
import { runPSOInWorker } from '../aiWorkerClient';
import { getDefaultPSOProfile, UNIT_CLASS_IDS } from '../classes';
import { validateFormation } from '../economy';
import { scoreBattleForTeam } from '../fitness';
import { framework } from '../framework/runtime';
import { runGeneticAlgorithm } from '../ga';
import { axialToOffset, BATTLEFIELD_CONFIG, deploymentHex, offsetToAxial } from '../hex';
import { createInitialCampaignState, exportSaveJson, getDefaultSettings, importSaveJson, migrateCampaignState } from '../persistence';
import { runBattleSimulation, selectOpeningTarget } from '../simulator';
import type { ClassPSOProfile, PlacedUnit, Team, Tier, UnitClassId } from '../types';
import { benchmarkScenario } from './benchmarkScenarios';
import { contextDistance, contextOf, mirroredScenario, evaluateSharedTrial, runSharedPSO, sharedPromotion, sharedTrials, updateAlternatives } from './sharedPso';
import { newSharedTacticalMemory, sharedBattleInputs, type SharedTacticalScore } from './sharedTacticalMemory';
import { initialPolicy } from './intelligencePolicy';

const unit = (team: Team, classId: UnitClassId, row: number, tier: Tier = 1): PlacedUnit =>
  ({ id: `${team}-${classId}-${row}`, tier, classId, ...deploymentHex(team, 0, row) });
const field = {
  playerFormation: [unit('player', 'knight', 3), unit('player', 'archer', 4)],
  aiFormation: [unit('ai', 'knight', 3), unit('ai', 'archer', 4)],
  isOverclock: false, seed: 91, difficulty: 'normal' as const,
};
const defaultProfile = getDefaultPSOProfile();

test('a basic reference contributes one paired observation even after inheriting new weights', () => {
  const memory = newSharedTacticalMemory();
  memory.incumbent.archer.d_kite = 0.82;
  const { shared } = runSharedPSO({ ...field, memory, referenceController: 'basic',
    maxBattles: 64, deterministicSearch: true });
  const score = shared.matchValidation!.incumbent!;
  assert.equal(score.contexts.current.samples, 2);
  assert.equal(score.sides.ai.samples, score.sides.player.samples);
});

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

test('the WebAssembly search matches the seeded reference and preserves absent-class knowledge', () => {
  const memory = newSharedTacticalMemory();
  memory.incumbent.mage.p_freeze = 0.83;
  const options = { ...field, memory, deterministicSearch: true, compactSearch: true, maxBattles: 64 };
  const first = runSharedPSO(options);
  const second = framework().runPSO(options, undefined);
  assert.ok(first.shared!.advancedSwarmIterations >= 1);
  assert.ok(first.shared!.evaluatedUpdates >= 4);
  assert.ok(first.battlesSimulated <= 64);
  assert.ok(first.shared!.diversity > 0);
  assert.ok(!first.shared!.activeClasses.includes('mage'));
  assert.equal(first.sharedProfile!.mage.p_freeze, 0.83);
  const applied = sharedBattleInputs(first.sharedProfile, first.shared.application);
  assert.equal(applied.playerWeights, applied.aiWeights);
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
  const { sharedTactics, ...campaign } = createInitialCampaignState();
  const lastBestAiWeights = getDefaultPSOProfile();
  const lastBestPlayerWeights = getDefaultPSOProfile();
  lastBestAiWeights.knight.w_engagement = 0.17;
  lastBestPlayerWeights.knight.w_engagement = 0.87;
  const old = {
    ...campaign, lastBestAiWeights, lastBestPlayerWeights,
    intelligence: {
      version: 1, policy: { ...initialPolicy('normal'), revision: 2, tacticalWeights: lastBestAiWeights },
      pendingStrategies: [], pendingTactics: [{ weights: lastBestPlayerWeights }], tacticalRevisions: [{ weights: lastBestAiWeights }],
    },
    lastPsoStats: { battlesSimulated: 16 },
  };
  old.playerFormation = [...field.playerFormation];
  const migrated = migrateCampaignState(JSON.parse(JSON.stringify(old)))!;
  const memory = migrated.sharedTactics!;
  assert.equal(memory.incumbent.knight.w_engagement, 0.5);
  assert.deepEqual(memory.migrationCandidates.map((profile) => profile.knight.w_engagement), [0.17, 0.87]);
  const exported = exportSaveJson(migrated, getDefaultSettings());
  const cleaned = JSON.parse(exported).campaign;
  assert.equal(cleaned.lastBestAiWeights, undefined);
  assert.equal(cleaned.lastBestPlayerWeights, undefined);
  assert.equal(cleaned.intelligence.policy.tacticalWeights, undefined);
  assert.equal(cleaned.intelligence.tacticalRevisions, undefined);
  assert.equal(cleaned.intelligence.pendingTactics, undefined);
  assert.equal(cleaned.intelligence.policy.revision, 2);
  assert.equal(cleaned.lastPsoStats, null);
  const legacySettings = importSaveJson(JSON.stringify({ campaign: old, settings: { autoTunePlayer: false } }));
  assert.equal(legacySettings?.settings?.applySharedTacticsToPlayer, false);
  assert.equal(Object.hasOwn(legacySettings?.settings ?? {}, 'autoTunePlayer'), false);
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

test('initialization, partial updates and complete swarm updates are distinct under tight caps', () => {
  const empty = { ...field, aiFormation: [] };
  for (const result of [runSharedPSO(empty), framework().runPSO(empty, undefined)]) {
    assert.equal(result.cutoffReason, 'none');
    assert.equal(result.shared.completedIterations, 0);
  }
  const expired = framework().runPSO({ ...field, budgetMs: 0 }, undefined);
  assert.equal(expired.shared.termination, 'deadline');
  assert.equal(expired.shared.evaluatedUpdates, 0);
  assert.equal(expired.shared.profileSource, 'incumbent');
  assert.equal(expired.battlesSimulated, 0);
  for (const [maxBattles, initial, updates, rounds] of [[12, 2, 0, 0], [14, 2, 1, 0], [16, 2, 2, 1], [20, 3, 3, 1]]) {
    const options = { ...field, deterministicSearch: true, maxBattles };
    const progress: number[] = [];
    const native = framework().runPSO(options, p => { if (!p.done) progress.push(p.iteration); });
    assert.equal(progress.length, rounds);
    for (const { shared: d } of [native, runSharedPSO(options)]) {
      assert.equal(d.initialEvaluations, initial);
      assert.equal(d.evaluatedUpdates, updates);
      assert.equal(d.advancedSwarmIterations, rounds);
      assert.equal(d.completedIterations, rounds);
      assert.ok(d.battles <= maxBattles);
      if (!rounds) {
        assert.equal(d.profileSource, 'incumbent');
        assert.equal(d.promotionAttempts.length, 0);
        assert.notEqual(d.termination, 'completed');
      }
    }
  }
});

test('army context distinguishes equal pooled rosters, matches swapped deployments and retains old contexts', () => {
  const even = { ...field, id: 'even' };
  const split = { ...even, playerFormation: [unit('player', 'knight', 3), unit('player', 'knight', 4)],
    aiFormation: [unit('ai', 'archer', 3), unit('ai', 'archer', 4)] };
  const pair = contextOf(split);
  assert.equal(pair.length, 40);
  assert.equal(contextDistance(pair, [...pair.slice(0, 12), ...pair.slice(20, 32)]), 0);
  assert.ok(contextDistance(pair, contextOf(even)) > 0);
  assert.ok(contextDistance(pair, contextOf({ ...split, aiFormation: [unit('ai', 'archer', 1, 3), split.aiFormation[1]] })) > 0);
  assert.equal(contextDistance(pair, contextOf(mirroredScenario(split))), 0);
  assert.equal(contextDistance(pair, []), Infinity);
  const memory = newSharedTacticalMemory();
  const profile = getDefaultPSOProfile();
  profile.archer.d_kite = 0.9;
  for (const context of [contextOf(mirroredScenario(split)), [0.5, 0, 0, 0.5, 0, 0, 0.125]]) {
    memory.alternatives = [{ profile, context, epoch: 1, validation: { status: 'accepted', battles: 8, milliseconds: 0 } }];
    const options = { ...split, deterministicSearch: true, maxBattles: 12, memory };
    assert.equal(framework().runPSO(options, undefined).shared.warmAlternatives, 1);
    assert.equal(runSharedPSO(options).shared.warmAlternatives, 1);
  }
});

// These three seeded outcomes characterize policy v1. Keep the old decisions as
// reproducible controls and exercise current retrieval with the resulting memory.
const archived = { researchOverrides: { stage: 'original' as const } };
test('validated specialists survive long gaps and earn usage only from completed evaluations', () => {
  const scene = benchmarkScenario('training', 3, 'compact');
  const options = { ...scene, epoch: 1, difficulty: 'normal' as const, seed: scene.seed + 84191,
    deterministicSearch: true, maxBattles: 128, persistentBudgetMs: 850 };
  const found = runSharedPSO({ ...options, ...archived });
  assert.equal(found.shared.persistentValidation?.status, 'retained');
  assert.equal(found.shared.contextualProfileAccepted, true);
  assert.equal(found.sharedMemory.revision, 0);
  const specialist = found.sharedMemory.alternatives[0];
  assert.equal(specialist.validation.challenger?.samples, 8);
  const later = { ...options, epoch: 19, memory: found.sharedMemory, maxBattles: 12 };
  for (const result of [framework().runPSO(later, undefined), runSharedPSO(later)]) {
    assert.equal(result.shared.warmAlternatives, 1);
    assert.equal(result.sharedMemory.alternatives[0].uses, 1);
    assert.deepEqual(result.sharedMemory.incumbent, defaultProfile);
  }
  const skipped = framework().runPSO({ ...later, maxBattles: 0 }, undefined);
  assert.equal(skipped.shared.warmAlternatives, 0);
  assert.equal(skipped.sharedMemory.alternatives[0].uses, undefined);
  const candidates = Array.from({ length: 6 }, (_, i) => {
    const profile = getDefaultPSOProfile();
    profile.archer.d_kite = i / 10;
    return { ...specialist, profile, epoch: 18, validation: { status: 'accepted' as const, battles: 8, milliseconds: 0 } };
  });
  const kept = updateAlternatives(found.sharedMemory, candidates, specialist.context);
  assert.equal(kept.length, 4);
  assert.ok(kept.includes(specialist));
});

test('archived bounded restart keeps the strongest score and mirrored paired evidence', () => {
  const scene = benchmarkScenario('training', 1, 'defensive');
  const options = { ...scene, difficulty: 'normal' as const, seed: scene.seed + 84191, deterministicSearch: true, maxBattles: 96 };
  const scores: number[] = [];
  const { shared: d } = runSharedPSO({ ...options, ...archived,
    onProgress: p => { if (!p.done) scores.push(p.bestFitness); } });
  const reference = framework().runPSO(options, undefined).shared;
  const current = runSharedPSO(options).shared;
  assert.equal(current.battles, reference.battles);
  assert.deepEqual(current.promotionAttempts, reference.promotionAttempts);
  assert.equal(d.recoveries, 1);
  assert.equal(d.recoveryEvaluations, 1);
  assert.equal(d.evaluatedUpdates, 15);
  assert.equal(d.completedIterations, 4);
  assert.ok(scores[3] >= scores[2]);
  assert.deepEqual(d.promotionAttempts.map(a => [a.reason, a.extended, a.samples]), [['gain', false, 4], ['gain', true, 6]]);
  assert.equal(d.matchSeeds.length, 3);
  assert.equal(d.matchValidation?.challenger?.contexts.mirrored.samples, 2);
  assert.equal(d.matchValidation?.incumbent?.contexts.mirrored.samples, 2);
  assert.equal(d.profileSource, 'incumbent');
  const tight = runSharedPSO({ ...options, ...archived, maxBattles: 64 }).shared;
  assert.equal(tight.recoveries, 0);
  assert.ok(tight.battles <= 64);
});

// Keep the old infiltration seed as a negative control. Under endpoint fitness both
// extended challengers fall below the pre-existing match gain threshold of 0.01.
test('final endpoint retains incumbent for the former sudden-death promotion fixture',()=>{
  const scene = benchmarkScenario('training', 1, 'infiltration');
  const result = framework().runPSO({...scene, difficulty:'normal', seed:scene.seed+84311,
    deterministicSearch:true,maxBattles:96,persistentBudgetMs:850},undefined);
  assert.equal(result.shared.matchValidation?.status,'retained');
  assert.equal(result.sharedMemory.revision,0);
  assert.equal(result.shared.promotionAttempts.length,2);
  for(const a of result.shared.promotionAttempts){
    assert.equal(a.reason,'gain');
    assert.equal(a.extended,true);
    assert.ok(a.gain!<.01);
  }
});

// Positive regression fixture only. Keep all mirrored and persistent panel assertions.
test('swapped deployments retain both candidate perspectives and use independent controlled streams', () => {
  const scene = benchmarkScenario('training', 1, 'ranged');
  const options = { ...scene, difficulty: 'normal' as const, seed: scene.seed + 84314, deterministicSearch: true, maxBattles: 96 };
  const result = framework().runPSO(options, undefined);
  const d = result.shared;
  assert.equal(d.matchValidation?.status, 'accepted');
  assert.equal(d.promotionAttempts[0].extended, true);
  assert.equal(new Set([...d.trainingSeeds, ...d.matchSeeds, ...d.persistentSeeds]).size,
    d.trainingSeeds.length + d.matchSeeds.length + d.persistentSeeds.length);
  const trials = sharedTrials([mirroredScenario(scene)], options.seed + 180001, [defaultProfile]);
  assert.deepEqual(trials.map(t => t.candidateSide), ['ai', 'player']);
  assert.ok(trials.every(t => t.seed === d.matchSeeds[2]));
  const rows = trials.map(t => evaluateSharedTrial(t, result.sharedProfile));
  const measured = d.matchValidation!.challenger!.contexts.mirrored;
  assert.equal(measured.wins, rows.filter(r => r.won).length);
  assert.equal(measured.fitness, (rows[0].fitness + rows[1].fitness) / 2);
});

test('a mirrored match leaves a complete paired persistent panel at 96 battles', () => {
  const scene = benchmarkScenario('training', 1, 'ranged');
  const options = { ...scene, difficulty: 'normal' as const, seed: scene.seed + 84314,
    deterministicSearch: true, maxBattles: 96, persistentBudgetMs: 850 };
  const result = framework().runPSO(options, undefined);
  const search = result.shared;
  assert.ok(search.battles <= options.maxBattles);
  assert.ok(search.advancedSwarmIterations >= 3);
  assert.equal(search.promotionAttempts[0].extended, true);
  assert.equal(search.matchValidation?.status, 'accepted');
  assert.equal(search.persistentValidation?.incumbent?.samples, 8);
  assert.equal(search.persistentValidation?.challenger?.samples, 8);
  assert.equal(search.persistentValidation?.status, 'accepted');
  assert.equal(result.sharedMemory.revision, 1);
  assert.deepEqual(search.promotionAttempts, runSharedPSO(options).shared.promotionAttempts);
});

test('assistance preferences are limited only for helpers that can compete for an ally', () => {
  const run = (scene: ReturnType<typeof benchmarkScenario>) => runSharedPSO({
    ...scene, ...archived, seed: scene.seed + 84191, difficulty: 'normal', deterministicSearch: true, maxBattles: 96,
  }).sharedProfile;
  const competing = run(benchmarkScenario('training', 3, 'compact', 0));
  assert.equal(competing.knight.w_allyProtection, 0.6);
  assert.equal(competing.mage.w_assistance, 0.6);
  const separate = run(benchmarkScenario('training', 4, 'aggressive', 1));
  assert.ok(separate.knight.w_allyProtection! > 0.6);
  assert.ok(separate.barbarian.w_assistance! > 0.6);
  assert.equal(separate.assassin.w_assistance, 0.6);
});
