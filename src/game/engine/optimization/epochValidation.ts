import { COMBAT_RULES_VERSION } from '../classes';
import { getInvestedValor, YEAR_SCHEDULE } from '../economy';
import { runGeneticAlgorithm } from '../ga';
import { BATTLEFIELD_CONFIG } from '../hex';
import { makeSeedList } from '../rng';
import type { ClassPSOProfile, Difficulty, YearLog } from '../types';
import { benchmarkScenario, policyScenarios, type BenchmarkScenario } from './benchmarkScenarios';
import { decidePromotion, evaluateBattle, evaluatePairedFormations, PROMOTION_CRITERIA, summarizeEvaluation,
  type BenchmarkObservation, type PromotionCriteria } from './intelligenceEvaluation';
import { ARCHETYPES, BENCHMARK_VERSION, type CampaignIntelligence, type EliteStrategy,
  type IntelligencePolicy, type IntelligenceUpdate } from './intelligenceTypes';
import { applyGAPolicy } from './intelligencePolicy';
import { isCurrentOutcome } from './opponentArchive';
import { hashFormation } from './shared';
import { battleIdentity, compositionDistance, extractPattern, legalDeployment, modelPlayer, uniqueBattleRecords } from './strategy';
import { SHARED_TACTICAL_APPLICATION, sharedBattleInputs, type TacticalApplication } from './sharedTacticalMemory';

export const MAX_ELITES_PER_YEAR = 5;
export const EPOCH_VALIDATION_BUDGET_MS = 20_000;
const ARCHIVE_VALIDATION_BUDGET_MS = 4_000;
const MAX_HISTORY_REFERENCES = 40;

function curateArchive(entries: readonly EliteStrategy[], limit: number): EliteStrategy[] {
  const archive: EliteStrategy[] = [];
  const sameStrategy = (left: EliteStrategy, right: EliteStrategy) => hashFormation(left.formation) === hashFormation(right.formation)
    || (compositionDistance(left.pattern, right.pattern) < 0.12 && Math.abs(left.pattern.spread - right.pattern.spread) < 0.16
      && Math.abs(left.pattern.frontline - right.pattern.frontline) < 0.2
      && Math.abs(left.resourceInvestment - right.resourceInvestment) <= 1);
  const sorted = [...entries].sort((a, b) => b.validation.winRate - a.validation.winRate || b.validation.fitness - a.validation.fitness
    || b.lastValidatedAt - a.lastValidatedAt
    || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  for (const entry of sorted) {
    const peers = archive.filter((row) => row.sourceYear === entry.sourceYear);
    if (peers.length < limit && !peers.some((row) => sameStrategy(row, entry))) archive.push(entry);
  }
  return archive;
}

function validateArchive(
  logs: readonly YearLog[], candidates: readonly EliteStrategy[], weights: ClassPSOProfile,
  now: number, deadline: number, limit: number, application: TacticalApplication, maxBattles: number,
) {
  const fixed = sharedBattleInputs(weights, application);
  const compatible = (entry: EliteStrategy) => entry.rulesVersion === COMBAT_RULES_VERSION
    && entry.battlefieldVersion === BATTLEFIELD_CONFIG.version && entry.evaluationVersion === BENCHMARK_VERSION;
  const valid = curateArchive(candidates.filter(compatible), limit);
  const archived = new Set(valid.map((entry) => entry.sourceBattleId));
  const stale = new Set(candidates.filter((entry) => !compatible(entry)).map((entry) => entry.sourceBattleId));
  const unique = new Set(valid.map((entry) => hashFormation(entry.formation)));
  const oldest = [...valid].sort((a, b) => a.lastValidatedAt - b.lastValidatedAt)[0];
  if (oldest) {
    stale.add(oldest.sourceBattleId);
    archived.delete(oldest.sourceBattleId);
    unique.delete(hashFormation(oldest.formation));
  }
  const revalidated = new Set<string>();
  let simulations = 0;
  let evaluated = 0;
  let validated = 0;
  const eligible = logs.filter((log) => log.budget && YEAR_SCHEDULE.some(({ year }) => log.year === year)
    && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version
    && (isCurrentOutcome(log, fixed.controllers) || stale.has(battleIdentity(log))) && !archived.has(battleIdentity(log)));
  const byPriority = [...eligible].reverse().sort((a, b) => Number(stale.has(battleIdentity(b))) - Number(stale.has(battleIdentity(a))));
  for (const log of byPriority) {
    if (performance.now() >= deadline || evaluated >= 6) break;
    const budget = log.budget!;
    const hash = hashFormation(log.aiFormation);
    if (unique.has(hash) || !legalDeployment(log.aiFormation, 'ai', budget.armyCapacity, budget.aiChips)) continue;
    unique.add(hash);
    const scenarios = ARCHETYPES.map((archetype, index) => benchmarkScenario('archive', log.year, archetype, index % 2))
      .filter((scenario) => getInvestedValor(log.aiFormation) <= scenario.aiValor);
    if (scenarios.length < 5) continue;
    if (simulations + scenarios.length * 4 > maxBattles) break;
    const result = evaluatePairedFormations(scenarios, { weights: fixed.aiWeights }, { formation: log.aiFormation, weights: fixed.aiWeights }, deadline,
      { ...PROMOTION_CRITERIA, minimumSamples: 10 }, fixed.controllers, fixed.playerWeights);
    simulations += result.simulations;
    evaluated++;
    if (result.status === 'deadline') break;
    revalidated.add(battleIdentity(log));
    const prior = valid.findIndex(entry => entry.sourceBattleId === battleIdentity(log));
    if (prior >= 0) valid.splice(prior, 1);
    if (result.status !== 'accepted' || !result.challenger) continue;
    validated++;
    const performanceByType = result.challenger.byArchetype;
    valid.push({
      id: `elite-${battleIdentity(log)}`,
      sourceBattleId: battleIdentity(log),
      sourceEpoch: log.epoch, sourceYear: log.year,
      armyCapacity: budget.armyCapacity, resourceBudget: budget.aiChips,
      resourceInvestment: getInvestedValor(log.aiFormation), formation: log.aiFormation,
      pattern: extractPattern(log.aiFormation, 'ai'),
      validation: result.challenger,
      successfulMatchupTags: ARCHETYPES.filter((type) => (performanceByType[type]?.winRate ?? 0) > 0.5),
      weakMatchupTags: ARCHETYPES.filter((type) => performanceByType[type] && performanceByType[type]!.winRate < 0.5),
      rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version, evaluationVersion: BENCHMARK_VERSION,
      createdAt: log.recordedAt ?? now, lastValidatedAt: now,
    });
  }
  return {
    archive: curateArchive(valid, limit), evaluated, validated, simulations,
    awaitingRevalidation: curateArchive(candidates.filter((entry) => !compatible(entry) && !revalidated.has(entry.sourceBattleId)), limit),
  };
}

export function evaluatePolicy(
  policy: IntelligencePolicy, history: readonly YearLog[], scenarios: readonly BenchmarkScenario[], deadline: number,
  tacticalProfile: ClassPSOProfile,
  compactSearch = true, deterministicSearch = false, application: TacticalApplication = SHARED_TACTICAL_APPLICATION, maxBattles = Infinity,
) {
  const start = performance.now();
  const observations: BenchmarkObservation[] = [];
  const formations = new Map<string, ReturnType<typeof runGeneticAlgorithm>>();
  const metrics = { gaMs: 0, simulations: 0, gaBattles: 0, cacheHits: 0,
    cacheMisses: 0, gaEvaluations: 0, historicalOpponents: 0, requests: 0, cutoffs: 0 };
  const gaPolicy = applyGAPolicy(policy, history);
  const fixed = sharedBattleInputs(tacticalProfile, application);
  let valid = true;
  const remaining = () => maxBattles - metrics.gaBattles - observations.length;
  for (const scenario of scenarios) {
    if (performance.now() >= deadline || remaining() <= 0) break;
    const key = `${scenario.year}/${scenario.aiValor}/${scenario.playerValor}`;
    let ga = formations.get(key);
    if (!ga) {
      ga = runGeneticAlgorithm({
        ...gaPolicy, epoch: policy.searchEpoch, year: scenario.year, difficulty: policy.difficulty,
        controllers: fixed.controllers, aiWeights: fixed.aiWeights, fixedOpponentWeights: fixed.playerWeights,
        spaceCap: scenario.spaceCap, valorCap: scenario.aiValor, opponentValorCap: scenario.playerValor,
        currentEpochLogs: [], maxBattles: remaining(), seed: 12971 + scenario.year * 911 + scenario.aiValor * 163, compactSearch, deadline, deterministicSearch,
      });
      formations.set(key, ga);
      metrics.requests++;
      metrics.gaMs += ga.elapsedMs;
      metrics.gaBattles += ga.battlesSimulated;
      metrics.gaEvaluations += ga.uniqueFormationsEvaluated;
      metrics.cacheHits += ga.cacheHits;
      metrics.cacheMisses += ga.cacheMisses;
      metrics.historicalOpponents += ga.intelligence?.historicalOpponents ?? 0;
      metrics.cutoffs += Number(ga.cutoffReason === 'deadline');
    }
    if (!legalDeployment(ga.formation, 'ai', scenario.spaceCap, scenario.aiValor)) {
      valid = false;
      break;
    }
    for (const seed of makeSeedList(scenario.seed, 2)) {
      if (performance.now() >= deadline || remaining() <= 0) break;
      observations.push(evaluateBattle(scenario, ga.formation, fixed.aiWeights, seed, fixed.controllers, fixed.playerWeights));
    }
  }
  metrics.simulations = metrics.gaBattles + observations.length;
  return { complete: valid && observations.length === 2 * scenarios.length && performance.now() < deadline,
    valid, metrics: { ...metrics, cacheHitRate: metrics.cacheHits / (metrics.cacheHits + metrics.cacheMisses || 1),
      deadlineRate: metrics.cutoffs / (metrics.requests || 1) }, observations, summary: summarizeEvaluation(observations),
    runtimeMs: performance.now() - start };
}

export interface EpochEvaluationOptions {
  tacticalProfile: ClassPSOProfile;
  tacticalApplication?: TacticalApplication;
  history: readonly YearLog[];
  epochLogs: readonly YearLog[];
  sourceEpoch: number;
  incumbent: IntelligencePolicy;
  memory?: CampaignIntelligence;
  difficulty: Difficulty;
  now: number;
  budgetMs?: number;
  maxBattles?: number;
  deterministicSearch?: boolean;
  archiveLimitPerYear?: number;
  promotionCriteria?: PromotionCriteria;
}

export function evaluateEpochIntelligence(options: EpochEvaluationOptions): IntelligenceUpdate {
  const start = performance.now();
  const deadline = start + (options.budgetMs ?? EPOCH_VALIDATION_BUDGET_MS);
  const history = uniqueBattleRecords([...options.history, ...options.epochLogs]);
  const incumbent = { ...options.incumbent, difficulty: options.difficulty };
  const maxBattles = Math.max(0, Math.floor(options.maxBattles ?? Infinity));
  const application = options.tacticalApplication ?? SHARED_TACTICAL_APPLICATION;
  const controllers = sharedBattleInputs(options.tacticalProfile, application).controllers;
  const archive = validateArchive(history, [
    ...incumbent.archive, ...(options.memory?.policy.archive ?? []), ...(options.memory?.pendingStrategies ?? []),
  ], options.tacticalProfile, options.now, options.deterministicSearch ? deadline : Math.min(deadline, start + ARCHIVE_VALIDATION_BUDGET_MS),
  options.archiveLimitPerYear ?? MAX_ELITES_PER_YEAR, application, maxBattles);
  const challenger: IntelligencePolicy = {
    ...incumbent, revision: incumbent.revision + 1,
    searchEpoch: 1,
    historyIds: history.slice(-MAX_HISTORY_REFERENCES).map(battleIdentity),
    behavior: modelPlayer(history, log => isCurrentOutcome(log, controllers)),
    archive: archive.archive,
  };
  const scenarios = policyScenarios('promotion');
  const before = evaluatePolicy(incumbent, history, scenarios, deadline, options.tacticalProfile, true,
    options.deterministicSearch, application, maxBattles - archive.simulations);
  const after = before.complete ? evaluatePolicy(challenger, history, scenarios, deadline, options.tacticalProfile, true, options.deterministicSearch,
    application, maxBattles - archive.simulations - before.metrics.simulations) : undefined;
  const status = before.complete && after?.complete && !before.metrics.cutoffs && !after.metrics.cutoffs
    ? decidePromotion(before.summary, after.summary, options.promotionCriteria)
    : before.valid && (after?.valid ?? true) ? 'deadline' : 'insufficient';
  const promoted = status === 'accepted';
  return {
    sourceEpoch: options.sourceEpoch, sourceBattleIds: options.epochLogs.map(battleIdentity),
    sourceSeeds: options.epochLogs.map(log => log.seed), baseRevision: incumbent.revision,
    policy: promoted ? challenger : options.incumbent, candidateArchive: [...archive.archive, ...archive.awaitingRevalidation],
    archiveEvaluated: archive.evaluated, archiveValidated: archive.validated, archiveSimulations: archive.simulations,
    decision: {
      status,
      incumbent: before.complete && after?.complete ? before.summary : undefined,
      challenger: before.complete && after?.complete ? after.summary : undefined,
      runtimeMs: performance.now() - start, simulations: before.metrics.simulations + (after?.metrics.simulations ?? 0),
    },
  };
}
