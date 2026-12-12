import { performance } from 'node:perf_hooks';
import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { evaluateSharedTrial, runSharedPSO, sharedTrials } from '../../src/game/engine/optimization/sharedPso';
import { newSharedTacticalMemory } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { runDualPSO } from '../../src/game/engine/pso';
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

function generalize(seed: number, playerProfile: ClassPSOProfile, aiProfile: ClassPSOProfile) {
  const heldOut = sharedTrials(holdouts, seed, [fixed]);
  const results = heldOut.map((trial) => evaluateSharedTrial(trial, trial.candidateSide === 'ai' ? aiProfile : playerProfile));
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
  const dual = measure(() => runDualPSO({ ...common, previousAiWeights: fixed, previousPlayerWeights: fixed,
    autoTunePlayer: true, deadline: performance.now() + budgetMs }));
  const timed = measure(() => runSharedPSO({ ...common, budgetMs, historicalLearning: false }));
  const maxBattles = dual.result.battlesSimulated;
  const evaluationMatched = measure(() => runSharedPSO({ ...common, maxBattles, deterministicSearch: true, historicalLearning: false }));
  const fresh = measure(() => runSharedPSO({ ...common, maxBattles: memoryEvaluationCap, deterministicSearch: true, historicalLearning: false }));
  const learned = measure(() => runSharedPSO({ ...common, maxBattles: memoryEvaluationCap, deterministicSearch: true, persistentBudgetMs: 850,
    memory, history }));
  memory = learned.result.sharedMemory!;
  const actual = runBattleSimulation({
    ...common, playerWeights: learned.result.playerWeights, aiWeights: learned.result.aiWeights,
    recordTelemetry: false,
  });
  history.push({
    ...common, rulesVersion: actual.rulesVersion, formationBattlefieldVersion: actual.battlefieldVersion,
    battlefieldVersion: actual.battlefieldVersion, combatPolicy: actual.combatPolicy,
    playerWeights: learned.result.playerWeights, aiWeights: learned.result.aiWeights,
    winner: actual.winner, durationMs: actual.durationMs, playerSurvivors: actual.playerSurvivors, aiSurvivors: actual.aiSurvivors,
    playerRemainingHpPct: actual.playerRemainingHpPct, aiRemainingHpPct: actual.aiRemainingHpPct,
  });
  const cache = new Map<string, ReturnType<typeof generalize>>();
  const score = (player: ClassPSOProfile, ai: ClassPSOProfile) => {
    const key = JSON.stringify([player, ai]);
    const known = cache.get(key);
    if (known) return known;
    const measured = generalize(finalSeed, player, ai);
    cache.set(key, measured);
    return measured;
  };
  const report = ({ result, ms, heapDelta }: ReturnType<typeof measure>) =>
    ({ ms, heapDelta, battles: result.battlesSimulated, cutoff: result.cutoffReason, shared: result.shared,
      initialOrUpdatedIterations: result.shared?.completedIterations ??
        (result.diagnostics?.ai?.completedIterations ?? 0) + (result.diagnostics?.player?.completedIterations ?? 0),
      completedUpdates: result.shared?.advancedSwarmIterations ??
        Math.max(0, (result.diagnostics?.ai?.completedIterations ?? 0) - 1) +
        Math.max(0, (result.diagnostics?.player?.completedIterations ?? 0) - 1),
      accepted: result.aiValidated || result.playerValidated,
      persistentAccepted: result.shared?.persistentValidation?.status === 'accepted',
      revision: result.sharedMemory?.revision,
      selectedProfile: result.sharedProfile, playerProfile: result.playerWeights, aiProfile: result.aiWeights,
      heldOut: score(result.playerWeights, result.aiWeights),
    });
  return { scene: scene.id, epoch, optimizerSeed: seed, finalSeed, playerFormation, aiFormation, maxBattles,
    dual: report(dual), timed: report(timed), evaluationMatched: report(evaluationMatched),
    fresh: report(fresh), learned: report(learned), fixed: score(fixed, fixed) };
});

const summary = Object.fromEntries((['dual', 'timed', 'evaluationMatched', 'fresh', 'learned'] as const).map((name) => {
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
