import { performance } from 'node:perf_hooks';
import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { evaluateSharedTrial, runSharedPSO, sharedTrials } from '../../src/game/engine/optimization/sharedPso';
import { newSharedTacticalMemory, sharedBattleInputs } from '../../src/game/engine/optimization/sharedTacticalMemory';
import type { ClassPSOProfile, PSOResultPayload, YearLog } from '../../src/game/engine/types';
import { runBattleSimulation } from '../../src/game/engine/simulator';

const fixed = getDefaultPSOProfile();
const budgetMs = 2000;
const memoryEvaluationCap = 96;
const archetypes = ['balanced', 'infiltration', 'aggressive', 'ranged', 'compact', 'area'] as const;
const training = archetypes.map((archetype, index) => benchmarkScenario('training', index % 3 + 1, archetype, 1));
const holdouts = archetypes.map((archetype, index) => benchmarkScenario('holdout', index % 3 + 1, archetype, 0));
let memory = newSharedTacticalMemory();
const history: YearLog[] = [];

function measure(run: () => PSOResultPayload) {
  const heapBefore = process.memoryUsage().heapUsed;
  const start = performance.now();
  const result = run();
  const ms = performance.now() - start;
  return { result, ms, heapDelta: process.memoryUsage().heapUsed - heapBefore };
}

function generalize(seed: number, profile: ClassPSOProfile) {
  const heldOut = sharedTrials(holdouts, seed, [fixed]);
  const results = heldOut.map((trial) => evaluateSharedTrial(trial, profile));
  return {
    battles: results.length, wins: results.filter((row) => row.won).length,
    fitness: results.reduce((sum, row) => sum + row.fitness, 0) / results.length,
  };
}

const trials = training.map((scene, index) => {
  const { playerFormation, aiFormation, year, isOverclock } = scene;
  const epoch = index + 1;
  const seed = scene.seed + 84191;
  const finalSeed = scene.seed + 415031;
  const common = { playerFormation, aiFormation, difficulty: 'normal' as const, epoch, year, isOverclock, seed };
  const timed = measure(() => runSharedPSO({ ...common, budgetMs, historicalLearning: false }));
  const fresh = measure(() => runSharedPSO({ ...common, maxBattles: memoryEvaluationCap, deterministicSearch: true, historicalLearning: false }));
  const learned = measure(() => runSharedPSO({ ...common, maxBattles: memoryEvaluationCap, deterministicSearch: true, persistentBudgetMs: 850,
    memory, history }));
  memory = learned.result.sharedMemory;
  const applied = sharedBattleInputs(learned.result.sharedProfile, learned.result.shared.application);
  const actual = runBattleSimulation({
    ...common, ...applied,
    recordTelemetry: false,
  });
  history.push({
    ...common, rulesVersion: actual.rulesVersion, formationBattlefieldVersion: actual.battlefieldVersion,
    battlefieldVersion: actual.battlefieldVersion, combatPolicy: actual.combatPolicy,
    playerWeights: applied.playerWeights, aiWeights: applied.aiWeights,
    winner: actual.winner, durationMs: actual.durationMs, playerSurvivors: actual.playerSurvivors, aiSurvivors: actual.aiSurvivors,
    playerRemainingHpPct: actual.playerRemainingHpPct, aiRemainingHpPct: actual.aiRemainingHpPct,
  });
  const cache = new Map<string, ReturnType<typeof generalize>>();
  const score = (profile: ClassPSOProfile) => {
    const key = JSON.stringify(profile);
    const known = cache.get(key);
    if (known) return known;
    const measured = generalize(finalSeed, profile);
    cache.set(key, measured);
    return measured;
  };
  const report = ({ result, ms, heapDelta }: ReturnType<typeof measure>) =>
    ({ ms, heapDelta, battles: result.battlesSimulated, cutoff: result.cutoffReason, shared: result.shared,
      iterations: result.shared.completedIterations,
      completedUpdates: result.shared.advancedSwarmIterations,
      accepted: result.shared.matchValidation?.status === 'accepted',
      persistentAccepted: result.shared.persistentValidation?.status === 'accepted',
      revision: result.sharedMemory.revision,
      selectedProfile: result.sharedProfile,
      heldOut: score(result.sharedProfile),
    });
  return { scene: scene.id, epoch, optimizerSeed: seed, finalSeed, playerFormation, aiFormation,
    timed: report(timed), fresh: report(fresh), learned: report(learned), fixed: score(fixed) };
});

const summary = Object.fromEntries((['timed', 'fresh', 'learned'] as const).map((name) => {
  const rows = trials.map((trial) => trial[name]);
  const sum = (get: (row: typeof rows[number]) => number) => rows.reduce((total, row) => total + get(row), 0);
  const ms = sum((row) => row.ms);
  const battles = sum((row) => row.battles);
  return [name, { ms, battles, simulationsPerSecond: ms > 0 ? battles / (ms / 1000) : 0,
    completedUpdates: sum((row) => row.completedUpdates), accepted: sum((row) => Number(row.accepted)),
    persistentAccepted: sum((row) => Number(row.persistentAccepted)), heldOutBattles: sum((row) => row.heldOut.battles),
    heldOutWins: sum((row) => row.heldOut.wins),
    meanHeldOutFitness: sum((row) => row.heldOut.fitness) / rows.length,
  }];
}));

console.log(JSON.stringify({ budgetMs, memoryEvaluationCap, summary, fixed: {
  heldOutWins: trials.reduce((sum, row) => sum + row.fixed.wins, 0),
  meanHeldOutFitness: trials.reduce((sum, row) => sum + row.fixed.fitness, 0) / trials.length,
}, finalMemory: memory, trials }, null, 2));
