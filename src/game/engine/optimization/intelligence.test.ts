import assert from 'node:assert/strict';
import test from 'node:test';
import { createYearLog } from '../../campaign/progression';
import { createInitialCampaignState } from '../persistence';
import { COMBAT_RULES_VERSION, getDefaultPSOProfile } from '../classes';
import { runGeneticAlgorithm } from '../ga';
import { framework } from '../framework/runtime';
import { BATTLEFIELD_CONFIG } from '../hex';
import { SeededRNG } from '../rng';
import { runBattleSimulation } from '../simulator';
import { benchmarkScenario, policyScenarios } from './benchmarkScenarios';
import { evaluateEpochIntelligence } from './epochValidation';
import { decidePromotion, summarizeEvaluation, type BenchmarkObservation } from './intelligenceEvaluation';
import { initialPolicy } from './intelligencePolicy';
import { ARCHETYPES, BENCHMARK_VERSION, type EliteStrategy } from './intelligenceTypes';
import { isCurrentOutcome, opponentCategoryWeights, sampleIntelligenceOpponents } from './opponentArchive';
import { hashFormation, getEpochSearchParams } from './shared';
import { deployPattern, extractPattern, legalDeployment, modelPlayer, uniqueBattleRecords } from './strategy';

function observed(epoch: number, year: number, kind: typeof ARCHETYPES[number]) {
  const fixture = benchmarkScenario('training', year, kind);
  const state = {
    ...createInitialCampaignState(), epoch, year, battleSeed: fixture.seed,
    aiValorEarned: fixture.aiValor, playerValorEarned: fixture.playerValor,
    aiFormation: fixture.aiFormation, playerFormation: fixture.playerFormation,
  };
  return createYearLog(state, runBattleSimulation({ ...state, seed: fixture.seed, isOverclock: fixture.isOverclock,
    recordSnapshots: false, recordLogs: false }));
}

test('every benchmark archetype fits every Year and each partition has an independent seed', () => {
  for (let year = 1; year <= 5; year++) {
    for (const archetype of ARCHETYPES) {
      const partitions = ['training', 'tactical', 'archive', 'promotion', 'holdout'] as const;
      const fixtures = partitions.map((partition) => benchmarkScenario(partition, year, archetype));
      assert.equal(new Set(fixtures.map((fixture) => fixture.seed)).size, partitions.length);
      for (const fixture of fixtures) {
        assert.ok(legalDeployment(fixture.aiFormation, 'ai', fixture.spaceCap, fixture.aiValor));
        assert.ok(legalDeployment(fixture.playerFormation, 'player', fixture.spaceCap, fixture.playerValor));
      }
    }
  }
  assert.equal(new Set(policyScenarios('promotion').map((fixture) => fixture.archetype)).size, 10);
  assert.equal(policyScenarios('holdout', true).length, 50);
});

test('upgraded late-Year patterns transfer legally and legacy deployments contribute only available evidence', () => {
  const record = observed(1, 5, 'ranged');
  const repeated = [record, { ...record, epoch: 2, battleId: 'epoch-2-year-5' }, {
    ...record, epoch: 3, battleId: 'epoch-3-year-5', rulesVersion: undefined, telemetry: undefined,
  }];
  const profile = modelPlayer([...repeated, repeated[2]], isCurrentOutcome);
  assert.equal(profile?.sampleCount, 3);
  assert.equal(profile?.compositionChangeRate, 0);
  assert.ok(profile && profile.appearances.archer > 0.9);
  assert.ok(profile && profile.confidence < 0.55);
  assert.equal(uniqueBattleRecords([record, { ...record, seed: 7 }]).length, 1);
  assert.equal(isCurrentOutcome(repeated[2]), false);

  const source = extractPattern(record.playerFormation, 'player');
  const smaller = deployPattern(source, 'ai', 3, 0, new SeededRNG(511), 0);
  assert.ok(legalDeployment(smaller, 'ai', 3, 0));
  assert.equal(smaller.length, 3);
  assert.ok(smaller.every((unit) => unit.tier === 1));
  assert.ok(smaller.some((unit) => unit.classId === 'archer'));

  const sampleOptions = { year: 1, spaceCap: 3, valorCap: 0, trainingHistory: repeated,
    currentEpochLogs: [], behavior: profile, mode: 'progression' as const };
  const samples = sampleIntelligenceOpponents(sampleOptions, new SeededRNG(37), 6);
  assert.deepEqual(samples, sampleIntelligenceOpponents(sampleOptions, new SeededRNG(37), 6));
  assert.ok(samples.every((sample) => legalDeployment(sample.formation, 'player', 3, 0) && !sample.isOverclock));
  assert.ok(samples.some((sample) => sample.source === 'synthetic'));
  assert.ok(samples.every((sample) => sample.source !== 'predicted'));
});

test('policy promotion needs a meaningful paired fitness gain without overall or category win regression', () => {
  const row: BenchmarkObservation = { archetype: 'balanced', won: true, fitness: 0.6, hpMargin: 0.3,
    survivorMargin: 1, survivalMargin: 0.25, durationMs: 1000, suddenDeath: false };
  const before = ARCHETYPES.flatMap((archetype) => [
    { ...row, archetype }, { ...row, archetype, won: false, fitness: 0.2 },
  ]);
  const challenger = before.map((observation) => ({ ...observation, fitness: observation.fitness + 0.03 }));
  assert.equal(decidePromotion(summarizeEvaluation(before), summarizeEvaluation(challenger)), 'accepted');
  assert.equal(decidePromotion(summarizeEvaluation(before), summarizeEvaluation(before)), 'retained');
  assert.equal(decidePromotion(summarizeEvaluation(before), summarizeEvaluation(challenger.slice(1))), 'insufficient');
  const regression = challenger.map((observation) => observation.archetype === 'infiltration'
    ? { ...observation, won: false, fitness: 0 }
    : { ...observation, won: true, fitness: 0.8 });
  assert.equal(decidePromotion(summarizeEvaluation(before), summarizeEvaluation(regression)), 'retained');
});

test('repeat evidence raises predictability and the archive interpolates and normalizes category weights', () => {
  const past = observed(1, 1, 'infiltration');
  const repeated = observed(1, 2, 'infiltration');
  const changed = observed(1, 2, 'area');
  const stable = modelPlayer([past, repeated], isCurrentOutcome)!;
  const varied = modelPlayer([past, changed], isCurrentOutcome)!;
  assert.ok(stable.predictability! > varied.predictability!);
  assert.equal(modelPlayer([past], isCurrentOutcome)?.predictability, 0);
  assert.equal(opponentCategoryWeights(0).recent, 0.30);
  assert.equal(opponentCategoryWeights(0.5).recent, 0.55);
  assert.equal(opponentCategoryWeights(1).recent, 0.75);
  const archive = sampleIntelligenceOpponents({
    year: 3, spaceCap: 5, valorCap: 4, trainingHistory: [],
    currentEpochLogs: [past, repeated], mode: 'progression', behavior: stable,
  }, new SeededRNG(82), 6);
  assert.ok(archive.some((sample) => sample.source === 'recent' && sample.formation.length === 5));
  assert.ok(Math.abs(archive.reduce((sum, sample) => sum + sample.weight, 0) - 1) < 1e-12);
  assert.ok(archive.every((sample) => legalDeployment(sample.formation, 'player', 5, 4)));
});

test('GA preserves a completely screened candidate when its deadline interrupts the first generation', () => {
  const descriptor = Object.getOwnPropertyDescriptor(performance, 'now');
  let clock = 0;
  Object.defineProperty(performance, 'now', { configurable: true, value: () => ++clock });
  try {
    const result = runGeneticAlgorithm({
      epoch: 1, year: 1, spaceCap: 3, valorCap: 0, difficulty: 'normal', seed: 15,
      aiWeights: getDefaultPSOProfile(), trainingHistory: [], currentEpochLogs: [],
      learningMode: 'progression', deadline: 14,
    });
    assert.equal(result.cutoffReason, 'deadline');
    assert.equal(result.generationsRun, 0);
    assert.ok(result.diagnostics!.evaluatedInitialPopulation > 0);
    assert.equal(result.diagnostics?.selectionStage, 'screen');
    assert.ok(legalDeployment(result.formation, 'ai', 3, 0));
  } finally {
    if (descriptor) Object.defineProperty(performance, 'now', descriptor);
    else Reflect.deleteProperty(performance, 'now');
  }
});

test('a strategic validation deadline preserves the incumbent and the GA search uses its configured cap', () => {
  const incumbent = initialPolicy('normal');
  const log = observed(1, 1, 'balanced');
  const result = evaluateEpochIntelligence({ history: [], epochLogs: [log], sourceEpoch: 1,
    incumbent, tacticalProfile: getDefaultPSOProfile(), difficulty: 'normal', now: 1, budgetMs: 0 });
  assert.equal(result.decision.status, 'deadline');
  assert.equal(result.policy, incumbent);

  const normalStart = getEpochSearchParams('normal', 1, true);
  const normalMastery = getEpochSearchParams('normal', 5, true);
  assert.equal(normalStart.popSize, 20);
  assert.deepEqual(normalMastery, normalStart);
  assert.deepEqual(getEpochSearchParams('normal', 50, true, true), getEpochSearchParams('normal', 1, false, true));
  assert.deepEqual(getEpochSearchParams('normal', 50, true), normalMastery);
  assert.equal(normalStart.timeBudgetMs, normalMastery.timeBudgetMs);
});

test('GA screens archive probes and random starts on the same budget in TypeScript and WebAssembly', () => {
  const record = observed(1, 1, 'ranged');
  const scene = benchmarkScenario('archive', 1, 'balanced', 1);
  const elite: EliteStrategy = {
    id: 'probe', sourceBattleId: 'test', sourceEpoch: 1, sourceYear: 1,
    armyCapacity: scene.spaceCap, resourceBudget: scene.aiValor, resourceInvestment: 0,
    formation: scene.aiFormation, pattern: extractPattern(scene.aiFormation, 'ai'),
    successfulMatchupTags: ['ranged'], weakMatchupTags: [],
    validation: { ...summarizeEvaluation([]), winRate: 1, fitness: 999 },
    createdAt: 1, lastValidatedAt: 1, rulesVersion: COMBAT_RULES_VERSION,
    battlefieldVersion: BATTLEFIELD_CONFIG.version, evaluationVersion: BENCHMARK_VERSION,
  };
  const options = {
    epoch: 3, year: 1, seed: 5747, difficulty: 'normal' as const, learningMode: 'progression' as const,
    spaceCap: scene.spaceCap, valorCap: scene.aiValor, opponentValorCap: scene.playerValor,
    trainingHistory: [record, observed(2, 1, 'ranged')], currentEpochLogs: [],
    eliteStrategies: [{ ...elite, evaluationVersion: 'obsolete' }, elite],
    aiWeights: getDefaultPSOProfile(), deterministicSearch: true, maxBattles: 120,
  };
  const expected = runGeneticAlgorithm(options);
  const result = framework().runGA(options, undefined);
  assert.deepEqual(result.formation, expected.formation);
  assert.deepEqual(result.fitnessHistory, expected.fitnessHistory);
  assert.equal(result.battlesSimulated, expected.battlesSimulated);
  const d = result.diagnostics!;
  assert.deepEqual(d.diversity, expected.diagnostics!.diversity);
  const later = framework().runGA({ ...options, epoch: 30, searchEpoch: 5 }, undefined);
  assert.deepEqual(later.formation, result.formation);
  assert.deepEqual(later.fitnessHistory, result.fitnessHistory);
  assert.equal(later.battlesSimulated, result.battlesSimulated);
  const weak = framework().runGA({ ...options, eliteStrategies: [{ ...elite,
    weakMatchupTags: [...ARCHETYPES], successfulMatchupTags: [] }] }, undefined);
  assert.equal(weak.diagnostics!.historicalStarts, 0);
  assert.equal(d.eliteEvaluations, 1);
  assert.equal(d.historicalStarts, 1);
  assert.ok(d.randomStarts! >= Math.floor(d.configuredPopulation / 5));
  assert.equal(d.configuredPopulation, 12);
  assert.ok(result.generationsRun >= 1);
  assert.equal(result.generationsRun, d.diversity!.length);
  assert.equal(result.generationsRun, result.fitnessHistory.length);
  assert.equal(d.selectionStage, 'finalist');
  assert.ok(d.diversity!.every(g => g.compositions <= g.formations && g.formations === d.configuredPopulation));
  assert.ok(result.battlesSimulated <= options.maxBattles);
  assert.equal(result.evaluationRequests, result.cacheHits + result.cacheMisses);
  assert.ok(result.fitness < 999);
  assert.ok(legalDeployment(result.formation, 'ai', options.spaceCap, options.valorCap));
  for (const maxBattles of [0, 1, 2, 7]) {
    const shortOptions = { ...options, maxBattles };
    const reference = runGeneticAlgorithm(shortOptions);
    const short = framework().runGA(shortOptions, undefined);
    assert.deepEqual(short.formation, reference.formation);
    assert.equal(short.battlesSimulated, 2 * Math.floor(maxBattles / 2));
    assert.equal(short.battlesSimulated, reference.battlesSimulated);
    assert.equal(short.generationsRun, 0);
    assert.deepEqual(short.diagnostics!.diversity, []);
    assert.equal(short.diagnostics!.stopReason, 'evaluation_budget');
    assert.equal(short.diagnostics!.evaluatedInitialPopulation, Math.floor(maxBattles / 2));
    assert.equal(short.diagnostics!.selectionStage, maxBattles < 2 ? 'fallback' : 'screen');
    assert.equal(short.diagnostics!.eliteEvaluations, Number(maxBattles >= 2));
    assert.ok(short.fitness < 999);
  }
});

test('the current opponent mix reacts to a switch and keeps legal unseen opponents', () => {
  const early = observed(1, 3, 'infiltration');
  const repeat = { ...early, epoch: 2 };
  const changed = observed(2, 3, 'area');
  const behavior = { ...modelPlayer([early, repeat], isCurrentOutcome)!, predictability: 0.65 };
  const draw = (last: typeof early) => sampleIntelligenceOpponents({
    mode: 'progression', year: 3, spaceCap: 5, valorCap: 6, opponentValorCap: 0,
    behavior, trainingHistory: [early, last], currentEpochLogs: [],
  }, new SeededRNG(404), 8);
  const stable = draw(repeat);
  const switched = draw(changed);
  const familiar = (rows: typeof stable) => rows.reduce((sum, r) =>
    sum + (r.source === 'recent' || r.source === 'predicted' ? r.weight : 0), 0);
  assert.ok(familiar(stable) > familiar(switched));
  for (const rows of [stable, switched]) {
    assert.ok(rows.some(r => r.source === 'synthetic'));
    assert.ok(rows.every(r => legalDeployment(r.formation, 'player', 5, 0)));
    assert.equal(new Set(rows.map(r => hashFormation(r.formation))).size, rows.length);
    assert.ok(Math.abs(rows.reduce((sum, r) => sum + r.weight, 0) - 1) < 1e-10);
  }
});
