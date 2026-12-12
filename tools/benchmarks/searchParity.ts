import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { COMBAT_RULES_VERSION, getDefaultPSOProfile, UNIT_CLASS_IDS } from '../../src/game/engine/classes';
import { CAMPAIGN_CONTROLLERS, combatPolicyIdentity } from '../../src/game/engine/combat/controllerPolicy';
import { runGeneticAlgorithm, type GARunOptions } from '../../src/game/engine/ga';
import { getInvestedValor } from '../../src/game/engine/economy';
import { summarizeEvaluation } from '../../src/game/engine/optimization/intelligenceEvaluation';
import { BATTLEFIELD_CONFIG } from '../../src/game/engine/hex';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { evaluateEpochIntelligence } from '../../src/game/engine/optimization/epochValidation';
import { initialPolicy } from '../../src/game/engine/optimization/intelligencePolicy';
import { BENCHMARK_VERSION, type EvaluationSummary } from '../../src/game/engine/optimization/intelligenceTypes';
import { runSharedPSO, type SharedPSOOptions } from '../../src/game/engine/optimization/sharedPso';
import { newSharedTacticalMemory, sharedBattleInputs, type SharedTacticalValidation } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { extractPattern } from '../../src/game/engine/optimization/strategy';
import { profileToVector } from '../../src/game/engine/optimization/tacticalProfile';
import type { YearLog } from '../../src/game/engine/types';

type Field = number | string;
type Suite = 'ga' | 'pso' | 'review';
interface Result {
  kind: Suite;
  id: number;
  fields: Field[];
  milliseconds: number;
  battles: number;
  iterations?: number;
}

const stop = ['completed', 'deadline', 'evaluation_budget', 'stagnation', 'insufficient', 'disabled', 'cancelled'];
const validations = ['accepted', 'retained', 'insufficient', 'deadline'];
const sources = ['search', 'elite', 'pattern'];
const stages = ['fallback', 'screen', 'refinement', 'finalist'];
const history = () => (['infiltration', 'ranged', 'aggressive'] as const).map((category, index): YearLog => {
  const scenario = benchmarkScenario('training', 3, category, index % 2);
  return {
    ...scenario, battleId: scenario.id, epoch: index + 1, winner: index % 2 ? 'ai' : 'player',
    rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version, combatPolicy: combatPolicyIdentity(CAMPAIGN_CONTROLLERS),
    playerWeights: getDefaultPSOProfile(), aiWeights: getDefaultPSOProfile(),
    playerRemainingHpPct: 0.25 + index * 0.15, aiRemainingHpPct: 0.2,
    playerSurvivors: 1, aiSurvivors: 1, durationMs: 12_000,
    budget: { armyCapacity: scenario.spaceCap, aiChips: scenario.aiValor, playerValor: scenario.playerValor },
  };
});

function tuned() {
  const profile = getDefaultPSOProfile();
  profile.knight.w_allyProtection = 0.85;
  profile.assassin.w_backline = 0.8;
  profile.archer.d_kite = 0.2;
  return profile;
}

const vector = (profile: ReturnType<typeof getDefaultPSOProfile>) => profileToVector(profile, UNIT_CLASS_IDS);
const referenceHistory = history();

function ga(id: number): Result {
  const options: GARunOptions = {
    seed: [593, 2027, 38611, 921][id], epoch: id >= 2 ? 4 : 1, year: id >= 2 ? 3 : 1,
    spaceCap: id >= 2 ? 5 : 3, valorCap: id === 0 ? 5 : id >= 2 ? 4 : 0,
    difficulty: id === 2 ? 'normal' : 'easy', compactSearch: id === 1 || id === 2,
    aiWeights: getDefaultPSOProfile(), currentEpochLogs: [], trainingHistory: [],
    deterministicSearch: true, improvedExecution: id !== 3,
  };
  const fixture = referenceHistory[0];
  if (id === 1) options.learningMode = 'persistent';
  if (id === 2) {
    options.learningMode = 'progression';
    options.trainingHistory = referenceHistory;
    options.aiWeights = tuned();
    options.eliteStrategies = [{
      id: 'elite-history', sourceBattleId: fixture.battleId!, sourceEpoch: 1, sourceYear: 3,
      formation: fixture.aiFormation, pattern: extractPattern(fixture.aiFormation, 'ai'),
      rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version,
      evaluationVersion: BENCHMARK_VERSION, successfulMatchupTags: [], weakMatchupTags: [],
      armyCapacity: fixture.budget!.armyCapacity, resourceBudget: fixture.budget!.aiChips,
      resourceInvestment: getInvestedValor(fixture.aiFormation), createdAt: 0, lastValidatedAt: 0,
      validation: summarizeEvaluation([]),
    }];
  }
  const result = runGeneticAlgorithm(options);
  const diagnostics = result.diagnostics!;
  const intelligence = result.intelligence;
  return {
    kind: 'ga', id, milliseconds: result.elapsedMs, battles: result.battlesSimulated, iterations: result.generationsRun,
    fields: [
      result.generationsRun, diagnostics.configuredGenerations, diagnostics.configuredPopulation, diagnostics.evaluatedInitialPopulation,
      stages.indexOf(diagnostics.selectionStage), stop.indexOf(result.cutoffReason), intelligence?.historicalOpponents ?? 0,
      intelligence?.predictedOpponents ?? 0, sources.indexOf(intelligence?.source ?? 'search'),
      result.battlesSimulated, result.evaluationRequests, result.cacheHits, result.candidateCount, result.uniqueFormationsEvaluated,
      diagnostics.compositionDiversity, result.fitness, result.winRate, result.fitnessHistory.length, ...result.fitnessHistory,
      ...UNIT_CLASS_IDS.map(cls => result.classAppearances[cls]), ...UNIT_CLASS_IDS.map(cls => result.tierSum[cls]),
      id === 2 ? referenceHistory.length : 0, intelligence?.predictability ?? 0,
      intelligence?.observedClass ? UNIT_CLASS_IDS.indexOf(intelligence.observedClass) : -1,
      ...result.formation.flatMap(u => [u.id, UNIT_CLASS_IDS.indexOf(u.classId), u.tier, u.q, u.r]),
    ],
  };
}

function validation(check: SharedTacticalValidation | undefined): Field[] {
  return [check ? validations.indexOf(check.status) : -1, check?.battles ?? 0,
    ...(check ? [check.incumbent, check.challenger].flatMap(score => score
      ? [1, score.samples, score.wins, score.fitness, ...[score.sides.player, score.sides.ai].flatMap(side =>
        [side.samples, side.wins, side.fitness])]
      : [0]) : [])];
}

function pso(id: number): Result {
  const year = id < 2 ? 1 : 3;
  const application = { enabled: id !== 4, applyTo: { player: id !== 1, ai: true } };
  const options: SharedPSOOptions = {
    ...benchmarkScenario('tactical', year, id < 2 ? 'compact' : 'infiltration', id < 2 ? 0 : 1),
    seed: id < 2 ? 593 : id === 2 ? 3007 : 117, difficulty: id < 2 ? 'normal' : 'hard',
    epoch: id >= 2 ? 4 : 1, application, compactSearch: id === 2, deterministicSearch: true,
    maxBattles: [90, 90, 120, 1, 90, 120, 240][id],
  };
  if (id >= 2) {
    const memory = newSharedTacticalMemory();
    memory.incumbent = tuned();
    memory.revision = 1;
    memory.validatedEpoch = 1;
    const alternative = getDefaultPSOProfile();
    alternative.knight.p_shield = 0.15;
    memory.alternatives.push({ profile: alternative, epoch: 2,
      context: id === 6 ? [0.1, 0, 0.5, 0.1, 0.3, 0.15, 0.2] : [0.2, 0.2, 0.2, 0.2, 0.2, 0.1, 0.4],
      validation: { status: 'accepted', battles: 0, milliseconds: 0 } });
    if (id === 3 || id === 5) memory.migrationCandidates.push(getDefaultPSOProfile());
    options.memory = memory;
    options.history = referenceHistory;
    options.persistentBudgetMs = 4000;
  }
  const result = runSharedPSO(options);
  const { shared: info, sharedMemory: memory } = result;
  if (id === 6) assert.equal(info.warmAlternatives, 1);
  const policy = sharedBattleInputs(result.sharedProfile, application).controllers;
  return {
    kind: 'pso', id, battles: result.battlesSimulated, milliseconds: result.elapsedMs, iterations: info.advancedSwarmIterations,
    fields: [
      stop.indexOf(info.termination), ['incumbent', 'searched', 'migrated', 'disabled'].indexOf(info.profileSource),
      info.completedIterations, info.advancedSwarmIterations, info.evaluatedUpdates, info.stagnantIterations, info.historyScenarios,
      info.warmAlternatives, info.incumbentAge, info.battles, result.cacheHits, info.candidateEvaluations, info.distinctProfilesEvaluated,
      info.initialFitness ?? -2, info.bestFitness ?? -2, info.meanFitness ?? -2, info.diversity,
      ...[info.trainingSeeds, info.matchSeeds, info.persistentSeeds].flatMap(seeds => [seeds.length, ...seeds]),
      Number(!!info.contextualProfileAccepted), ...vector(result.sharedProfile), ...vector(memory.incumbent),
      memory.revision, memory.validatedEpoch, memory.reviewedEpoch ?? -1, memory.alternatives.length,
      ...memory.alternatives.flatMap(item => [item.epoch, ...vector(item.profile)]), memory.migrationCandidates.length,
      ...validation(info.matchValidation), ...validation(info.persistentValidation), ...validation(info.migrationValidation),
      Number(policy.player === 'basic'), Number(policy.ai === 'basic'),
    ],
  };
}

function summary(value: EvaluationSummary | undefined): Field[] {
  return value ? [1, value.samples, value.fitness, value.winRate, value.hpMargin, value.survivorMargin,
    value.survivalMargin, value.suddenDeathRate, value.durationMs, value.worstFitness] : [0];
}

function review(): Result {
  const result = evaluateEpochIntelligence({
    history: referenceHistory.slice(0, 2), epochLogs: referenceHistory.slice(2), sourceEpoch: 3,
    incumbent: initialPolicy('easy'), difficulty: 'easy', tacticalProfile: tuned(), now: 100,
    deterministicSearch: true, budgetMs: Infinity,
  });
  const { decision, policy } = result;
  return {
    kind: 'review', id: 0, milliseconds: decision.runtimeMs, battles: decision.simulations,
    fields: [validations.indexOf(decision.status), policy.revision, policy.searchEpoch, result.archiveEvaluated,
      result.archiveValidated, result.candidateArchive.length, Number(decision.status === 'accepted'), decision.simulations,
      ...summary(decision.incumbent), ...summary(decision.challenger)],
  };
}

function runProbe(path: string, kind: Suite, id: number) {
  const wasm = extname(path) === '.mjs';
  const args = wasm ? ['--input-type=module', '--eval',
    'await (await import(process.argv[1])).default({ arguments: process.argv.slice(2) })',
    pathToFileURL(resolve(path)).href, kind, String(id)] : [kind, String(id)];
  const result = spawnSync(wasm ? process.execPath : resolve(path), args, { encoding: 'utf8', maxBuffer: 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  const [data, wall, total] = result.stdout.trim().split(' @ ');
  const [algorithm, fixture, ...values] = data.split(' ');
  assert.equal(algorithm, kind);
  assert.equal(Number(fixture), id);
  return { values, milliseconds: Number(wall), total: total === undefined ? undefined : Number(total) };
}

const [mode, argument, probe] = process.argv.slice(2);
if (mode === '--record') {
  const baseline = [0, 1, 2, 3].map(ga).concat([0, 1, 2, 3, 4, 5, 6].map(pso), [review()]);
  console.log(JSON.stringify(baseline, null, 2));
} else if (mode === '--compare' && argument && probe) {
  const baseline = JSON.parse(readFileSync(argument, 'utf8').replace(/^\uFEFF/, '')) as Result[];
  let failures = 0;
  for (const expected of baseline) {
    const label = `${expected.kind} ${expected.id}`;
    const result = runProbe(probe, expected.kind, expected.id);
    const differences = expected.fields.flatMap((value, i) => {
      const actual = result.values[i];
      const matches = typeof value === 'string' ? value === actual : Math.abs(value - Number(actual)) <= 1e-10;
      return matches ? [] : [{ field: i, expected: value, actual }];
    });
    if (expected.fields.length !== result.values.length || differences.length) {
      failures++;
      console.error(JSON.stringify({ label, expectedFields: expected.fields.length, actualFields: result.values.length,
        differences: differences.slice(0, 10), nativeMs: result.milliseconds, referenceMs: expected.milliseconds }));
    } else {
      console.log(JSON.stringify({ label, iterations: expected.iterations, battles: expected.battles, nativeTotal: result.total,
        nativeMs: result.milliseconds, referenceMs: expected.milliseconds }));
    }
  }
  runProbe(probe, 'ga', 4);
  const cappedReview = runProbe(probe, 'review', 1);
  assert.ok(cappedReview.total !== undefined && cappedReview.total <= 3);
  console.log(`${baseline.length - failures}/${baseline.length} optimizer runs matched. Native evaluation budget checks passed.`);
  if (failures) process.exitCode = 1;
} else {
  throw new Error('Use --record or --compare baseline.json path/to/mnm_search_probe');
}
