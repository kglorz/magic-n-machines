import { createYearLog } from '../../src/game/campaign/progression';
import { getBattleValorReward } from '../../src/game/engine/economy';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { benchmarkScenario, policyScenarios } from '../../src/game/engine/optimization/benchmarkScenarios';
import { applyGAPolicy, initialPolicy, intelligenceStage } from '../../src/game/engine/optimization/intelligencePolicy';
import { evaluateEpochIntelligence, evaluatePolicy } from '../../src/game/engine/optimization/epochValidation';
import { ARCHETYPES, BENCHMARK_VERSION, INTELLIGENCE_VERSION, type CampaignIntelligence, type LearningMode } from '../../src/game/engine/optimization/intelligenceTypes';
import { battleIdentity, modelPlayer } from '../../src/game/engine/optimization/strategy';
import { isCurrentOutcome } from '../../src/game/engine/optimization/opponentArchive';
import { createInitialCampaignState } from '../../src/game/engine/persistence';
import { runSharedPSO } from '../../src/game/engine/optimization/sharedPso';
import { newSharedTacticalMemory, sharedBattleInputs, SHARED_TACTICAL_APPLICATION } from '../../src/game/engine/optimization/sharedTacticalMemory';
import { SeededRNG } from '../../src/game/engine/rng';
import { runBattleSimulation } from '../../src/game/engine/simulator';
import type { YearLog } from '../../src/game/engine/types';

const flags = new Set(process.argv.slice(2));
if ([...flags].some((flag) => !['--full-holdout', '--live-search'].includes(flag))) {
  throw new Error('Usage: npm run benchmark:intelligence -- [--full-holdout] [--live-search]');
}
const compact = !flags.has('--live-search');
const promotion = policyScenarios('promotion');
const holdout = policyScenarios('holdout', flags.has('--full-holdout'));
const modes: LearningMode[] = ['baseline', 'persistent', 'progression'];
const promotionBudgetMs = compact ? Infinity : 20_000;

function runExperiment(mode: LearningMode) {
  const records: YearLog[] = [];
  let policy = initialPolicy('normal', mode);
  let memory: CampaignIntelligence | undefined;
  let sharedTactics = newSharedTacticalMemory();
  let accepted = 0;
  let rejected = 0;
  return Array.from({ length: 5 }, (_, index) => {
    const epoch = index + 1;
    const start = performance.now();
    const epochLogs: YearLog[] = [];
    const search = { gaBattles: 0, psoBattles: 0, cacheHits: 0, cacheMisses: 0, gaMs: 0, psoMs: 0,
      tacticalValidationMs: 0, tacticsEvaluated: 0, tacticsPassed: 0, cutoffs: 0, requests: 0, historicalOpponents: 0 };
    let aiValor = 0;
    let playerValor = 0;
    const activePolicy = mode === 'baseline' ? { ...policy, historyIds: records.map(battleIdentity) } : policy;
    for (let year = 1; year <= 3; year++) {
      const archetype = ARCHETYPES[(epoch + year - 2 + (epoch % 2 ? 3 : 0)) % ARCHETYPES.length];
      const scenario = benchmarkScenario('training', year, archetype, epoch + 2);
      // A common scenario roster is shared by all configurations. Low-budget Humanity fixtures fit
      // the least possible Valor earned. Machine investment follows each simulated campaign.
      const fixture = benchmarkScenario('training', year, archetype, 2 * epoch + 1);
      const seed = scenario.seed + 309_631;
      const fixed = sharedBattleInputs(sharedTactics.incumbent, SHARED_TACTICAL_APPLICATION);
      const ga = runGeneticAlgorithm({
        ...applyGAPolicy(activePolicy, records), epoch, year, difficulty: 'normal',
        controllers: fixed.controllers, aiWeights: fixed.aiWeights, fixedOpponentWeights: fixed.playerWeights,
        currentEpochLogs: mode === 'baseline' ? epochLogs : [],
        spaceCap: scenario.spaceCap, valorCap: aiValor, opponentValorCap: playerValor, seed: seed + 17,
        compactSearch: compact, deterministicSearch: compact,
      });
      const pso = runSharedPSO({
        memory: sharedTactics, history: [...records, ...epochLogs], historicalLearning: mode !== 'baseline',
        playerFormation: fixture.playerFormation, aiFormation: ga.formation, difficulty: 'normal',
        epoch, year, isOverclock: false, seed: seed + 79, compactSearch: compact, deterministicSearch: compact,
        persistentBudgetMs: mode === 'baseline' ? 0 : 850,
      });
      search.gaBattles += ga.battlesSimulated;
      search.psoBattles += pso.battlesSimulated;
      search.cacheHits += ga.cacheHits + pso.cacheHits;
      search.cacheMisses += ga.cacheMisses + pso.cacheMisses;
      search.gaMs += ga.elapsedMs;
      search.psoMs += pso.elapsedMs;
      search.tacticalValidationMs += pso.shared?.validationMs ?? 0;
      search.tacticsEvaluated += Number(pso.shared?.persistentValidation !== undefined);
      search.tacticsPassed += Number(pso.aiCampaignValidated);
      search.cutoffs += Number(ga.cutoffReason === 'deadline') + Number(pso.cutoffReason === 'deadline');
      search.requests += 2;
      search.historicalOpponents += ga.intelligence?.historicalOpponents ?? 0;
      const state = {
        ...createInitialCampaignState(), epoch, year, battleSeed: seed,
        aiValorEarned: aiValor, playerValorEarned: playerValor,
        playerFormation: fixture.playerFormation, aiFormation: ga.formation, aiWeights: pso.aiWeights,
        playerWeights: pso.playerWeights, sharedTactics,
        lastGaStats: ga, lastPsoStats: pso,
      };
      const result = runBattleSimulation({ ...state, seed, isOverclock: false, recordSnapshots: false, recordLogs: false });
      epochLogs.push({ ...createYearLog(state, result), recordedAt: epoch * 10 + year });
      sharedTactics = pso.sharedMemory ?? sharedTactics;
      aiValor += getBattleValorReward(year, result.winner === 'ai');
      playerValor += getBattleValorReward(year, result.winner === 'player');
    }
    policy = { ...policy, tacticalWeights: sharedTactics.incumbent };
    const update = mode === 'baseline' ? undefined : evaluateEpochIntelligence({
      history: records, epochLogs, sourceEpoch: epoch, incumbent: policy, memory,
      difficulty: 'normal', now: epoch * 10 + 9, budgetMs: promotionBudgetMs, deterministicSearch: compact,
    });
    records.push(...epochLogs);
    if (update) {
      const previousPolicy = policy;
      policy = update.policy;
      if (update.decision.status === 'accepted') accepted++;
      else rejected++;
      memory = { version: INTELLIGENCE_VERSION, policy, previousPolicy,
        pendingStrategies: update.candidateArchive, pendingTactics: update.tacticalCandidates, tacticalRevisions: update.tacticalRevisions };
    } else {
      policy = { ...policy, historyIds: records.map(battleIdentity) };
    }
    const fixed = evaluatePolicy(policy, records, promotion, Infinity, compact, compact);
    const independent = evaluatePolicy(policy, records, holdout, Infinity, compact, compact);
    const behavior = modelPlayer(records, isCurrentOutcome);
    const row = {
      epoch, stage: intelligenceStage(epoch), revision: policy.revision, decision: update?.decision ?? null,
      records: records.length, recordsSelected: policy.historyIds.length, behavior,
      archiveEvaluated: update?.archiveEvaluated ?? 0, archiveValidated: update?.archiveValidated ?? 0,
      eliteCount: policy.archive.length, tacticalRevision: memory?.tacticalRevisions[0]?.revision ?? 0,
      accepted, rejected, search: { ...search, cacheHitRate: search.cacheHits / (search.cacheHits + search.cacheMisses || 1),
        deadlineRate: search.cutoffs / (search.requests || 1) }, promotion: fixed, holdout: independent,
      elapsedMs: performance.now() - start,
    };
    console.error(`${mode.padEnd(11)}  ${epoch}    ${row.revision}   ${(100 * independent.summary.winRate).toFixed(0).padStart(3)}%   ${independent.summary.fitness.toFixed(3)}   ${independent.summary.hpMargin.toFixed(3).padStart(6)}  ${independent.summary.samples.toString().padStart(3)}   ${(row.elapsedMs / 1000).toFixed(1).padStart(5)}s    ${update?.decision.status ?? 'baseline'}`);
    return row;
  });
}

console.error('Mode         Epoch Rev   Win   Fitness  HP margin  N     Time    Promotion');
const experiments = modes.map((mode) => ({ mode, epochs: runExperiment(mode) }));
const pairedHoldout = experiments.slice(1).map(({ mode, epochs }) => ({
  mode,
  epochs: epochs.map(({ epoch, holdout: comparison }, index) => {
    const baseline = experiments[0].epochs[index].holdout;
    if (!baseline.complete || !comparison.complete) return { epoch, samples: 0 };
    const rows = holdout.map((_, scenario) => {
      const first = 2 * scenario;
      return [first, first + 1].reduce((sum, trial) =>
        sum + Number(comparison.observations[trial].won) - Number(baseline.observations[trial].won), 0) / 2;
    });
    const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;
    const rng = new SeededRNG(70_901);
    const bootstrap = Array.from({ length: 1000 }, () => average(rows.map(() => rng.pick(rows)))).sort((a, b) => a - b);
    return { epoch, samples: rows.length * 2, scenarioClusters: rows.length,
      winRateDifference: average(rows), bootstrap95: [bootstrap[25], bootstrap[974]] };
  }),
}));
console.log(JSON.stringify({ benchmarkVersion: BENCHMARK_VERSION, compactSearch: compact, experiments, pairedHoldout }, null, 2));
