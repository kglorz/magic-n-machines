import { COMBAT_RULES_VERSION, UNIT_CLASS_IDS, getDefaultPSOProfile } from '../classes';
import { getInvestedValor, YEAR_SCHEDULE } from '../economy';
import { runGeneticAlgorithm } from '../ga';
import { BATTLEFIELD_CONFIG } from '../hex';
import { runDualPSO } from '../pso';
import { makeSeedList } from '../rng';
import type { Difficulty, YearLog } from '../types';
import { benchmarkScenario, policyScenarios, type BenchmarkScenario } from './benchmarkScenarios';
import { decidePromotion, evaluateBattle, evaluatePairedFormations, PROMOTION_CRITERIA, summarizeEvaluation,
  type BenchmarkObservation, type PromotionCriteria } from './intelligenceEvaluation';
import { ARCHETYPES, BENCHMARK_VERSION, type CampaignIntelligence, type EliteStrategy,
  type IntelligencePolicy, type IntelligenceUpdate } from './intelligenceTypes';
import { applyGAPolicy, applyPSOPolicy } from './intelligencePolicy';
import { isCurrentOutcome } from './opponentArchive';
import { hashFormation } from './shared';
import { battleIdentity, compositionDistance, extractPattern, legalDeployment, modelPlayer, uniqueBattleRecords } from './strategy';
import { profileKey } from './tacticalProfile';

export const MAX_ELITES_PER_YEAR = 5;
export const EPOCH_VALIDATION_BUDGET_MS = 20_000;
const ARCHIVE_VALIDATION_BUDGET_MS = 4_000;
const MAX_TACTICAL_REVISIONS = 4;
const MAX_HISTORY_REFERENCES = 40;

function curateArchive(entries: readonly EliteStrategy[], limit: number): EliteStrategy[] {
  const archive: EliteStrategy[] = [];
  const sameStrategy = (left: EliteStrategy, right: EliteStrategy) => hashFormation(left.formation) === hashFormation(right.formation)
    || (compositionDistance(left.pattern, right.pattern) < 0.12 && Math.abs(left.pattern.spread - right.pattern.spread) < 0.16
      && Math.abs(left.pattern.frontline - right.pattern.frontline) < 0.2
      && Math.abs(left.resourceInvestment - right.resourceInvestment) <= 1);
  const sorted = [...entries].sort((a, b) => b.validation.fitness - a.validation.fitness || b.validation.winRate - a.validation.winRate
    || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  for (const entry of sorted) {
    const peers = archive.filter((row) => row.sourceYear === entry.sourceYear);
    if (peers.length < limit && !peers.some((row) => sameStrategy(row, entry))) archive.push(entry);
  }
  return archive;
}

function validateArchive(
  logs: readonly YearLog[], candidates: readonly EliteStrategy[], incumbent: IntelligencePolicy,
  now: number, deadline: number, limit: number,
) {
  const compatible = (entry: EliteStrategy) => entry.rulesVersion === COMBAT_RULES_VERSION
    && entry.battlefieldVersion === BATTLEFIELD_CONFIG.version && entry.evaluationVersion === BENCHMARK_VERSION;
  const valid = curateArchive(candidates.filter(compatible), limit);
  const archived = new Set(valid.map((entry) => entry.sourceBattleId));
  const stale = new Set(candidates.filter((entry) => !compatible(entry)).map((entry) => entry.sourceBattleId));
  const unique = new Set(valid.map((entry) => hashFormation(entry.formation)));
  const revalidated = new Set<string>();
  let evaluated = 0;
  let validated = 0;
  const eligible = logs.filter((log) => log.budget && YEAR_SCHEDULE.some(({ year }) => log.year === year)
    && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version
    && (isCurrentOutcome(log) || stale.has(battleIdentity(log))) && !archived.has(battleIdentity(log)));
  const byPriority = [...eligible].reverse().sort((a, b) => Number(stale.has(battleIdentity(b))) - Number(stale.has(battleIdentity(a))));
  for (const log of byPriority) {
    if (performance.now() >= deadline) break;
    const budget = log.budget!;
    const hash = hashFormation(log.aiFormation);
    if (unique.has(hash) || !legalDeployment(log.aiFormation, 'ai', budget.armyCapacity, budget.aiChips)) continue;
    unique.add(hash);
    const scenarios = ARCHETYPES.map((archetype, index) => benchmarkScenario('archive', log.year, archetype, index % 2))
      .filter((scenario) => getInvestedValor(log.aiFormation) <= scenario.aiValor);
    if (scenarios.length < 5) continue;
    const weights = incumbent.tacticalWeights;
    const result = evaluatePairedFormations(scenarios, { weights }, { formation: log.aiFormation, weights }, deadline,
      { ...PROMOTION_CRITERIA, minimumSamples: 10 });
    evaluated++;
    if (result.status !== 'deadline') revalidated.add(battleIdentity(log));
    if (result.status !== 'accepted' || !result.challenger) continue;
    validated++;
    const performanceByType = result.challenger.byArchetype;
    valid.push({
      id: `elite-${battleIdentity(log)}`,
      sourceBattleId: battleIdentity(log),
      sourceEpoch: log.epoch, sourceYear: log.year,
      armyCapacity: budget.armyCapacity, resourceBudget: budget.aiChips,
      resourceInvestment: getInvestedValor(log.aiFormation), formation: log.aiFormation,
      pattern: extractPattern(log.aiFormation, 'ai'), tacticalProfileId: incumbent.tacticalProfileId,
      validation: result.challenger,
      successfulMatchupTags: ARCHETYPES.filter((type) => (performanceByType[type]?.winRate ?? 0) > 0.5),
      weakMatchupTags: ARCHETYPES.filter((type) => performanceByType[type] && performanceByType[type]!.winRate < 0.5),
      rulesVersion: COMBAT_RULES_VERSION, battlefieldVersion: BATTLEFIELD_CONFIG.version, evaluationVersion: BENCHMARK_VERSION,
      createdAt: log.recordedAt ?? now, lastValidatedAt: now,
    });
  }
  return {
    archive: curateArchive(valid, limit), evaluated, validated,
    awaitingRevalidation: curateArchive(candidates.filter((entry) => !compatible(entry) && !revalidated.has(entry.sourceBattleId)), limit),
  };
}

export function evaluatePolicy(
  policy: IntelligencePolicy, history: readonly YearLog[], scenarios: readonly BenchmarkScenario[], deadline: number,
  compactSearch = true, deterministicSearch = false,
) {
  const start = performance.now();
  const observations: BenchmarkObservation[] = [];
  const formations = new Map<string, ReturnType<typeof runGeneticAlgorithm>>();
  const metrics = { gaMs: 0, psoMs: 0, simulations: 0, gaBattles: 0, psoBattles: 0, cacheHits: 0,
    cacheMisses: 0, gaEvaluations: 0, historicalOpponents: 0, requests: 0, cutoffs: 0 };
  const gaPolicy = applyGAPolicy(policy, history);
  const playerWeights = getDefaultPSOProfile();
  let valid = true;
  for (const scenario of scenarios) {
    if (performance.now() >= deadline) break;
    const key = `${scenario.year}/${scenario.aiValor}/${scenario.playerValor}`;
    let ga = formations.get(key);
    if (!ga) {
      ga = runGeneticAlgorithm({
        ...gaPolicy, epoch: policy.searchEpoch, year: scenario.year, difficulty: policy.difficulty,
        spaceCap: scenario.spaceCap, valorCap: scenario.aiValor, opponentValorCap: scenario.playerValor,
        currentEpochLogs: [], seed: 12971 + scenario.year * 911 + scenario.aiValor * 163, compactSearch, deadline, deterministicSearch,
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
    const pso = runDualPSO({
      ...applyPSOPolicy(policy), playerFormation: scenario.playerFormation, aiFormation: ga.formation,
      previousPlayerWeights: playerWeights, autoTunePlayer: false, difficulty: policy.difficulty, year: scenario.year,
      isOverclock: scenario.isOverclock, seed: scenario.seed + 63917, compactSearch, deadline, deterministicSearch,
    });
    metrics.requests++;
    metrics.psoMs += pso.elapsedMs;
    metrics.psoBattles += pso.battlesSimulated;
    metrics.cacheHits += pso.cacheHits;
    metrics.cacheMisses += pso.cacheMisses;
    metrics.cutoffs += Number(pso.cutoffReason === 'deadline');
    for (const seed of makeSeedList(scenario.seed, 2)) {
      if (performance.now() >= deadline) break;
      observations.push(evaluateBattle(scenario, ga.formation, pso.aiWeights, seed));
    }
  }
  metrics.simulations = metrics.gaBattles + metrics.psoBattles + observations.length;
  return { complete: valid && observations.length === 2 * scenarios.length && performance.now() < deadline,
    valid, metrics: { ...metrics, cacheHitRate: metrics.cacheHits / (metrics.cacheHits + metrics.cacheMisses || 1),
      deadlineRate: metrics.cutoffs / (metrics.requests || 1) }, observations, summary: summarizeEvaluation(observations),
    runtimeMs: performance.now() - start };
}

export interface EpochEvaluationOptions {
  history: readonly YearLog[];
  epochLogs: readonly YearLog[];
  sourceEpoch: number;
  incumbent: IntelligencePolicy;
  memory?: CampaignIntelligence;
  difficulty: Difficulty;
  now: number;
  budgetMs?: number;
  deterministicSearch?: boolean;
  archiveLimitPerYear?: number;
  promotionCriteria?: PromotionCriteria;
}

export function evaluateEpochIntelligence(options: EpochEvaluationOptions): IntelligenceUpdate {
  const start = performance.now();
  const deadline = start + (options.budgetMs ?? EPOCH_VALIDATION_BUDGET_MS);
  const history = uniqueBattleRecords([...options.history, ...options.epochLogs]);
  const incumbent = { ...options.incumbent, difficulty: options.difficulty };
  const archive = validateArchive(history, [
    ...incumbent.archive, ...(options.memory?.policy.archive ?? []), ...(options.memory?.pendingStrategies ?? []),
  ], incumbent, options.now, options.deterministicSearch ? deadline : Math.min(deadline, start + ARCHIVE_VALIDATION_BUDGET_MS),
  options.archiveLimitPerYear ?? MAX_ELITES_PER_YEAR);
  const tacticalCandidates = [
    ...(options.memory?.pendingTactics ?? []),
    ...options.epochLogs.flatMap((log) => log.tacticalRevision ? [log.tacticalRevision] : []),
  ].filter((profile) => profile.rulesVersion === COMBAT_RULES_VERSION && profile.battlefieldVersion === BATTLEFIELD_CONFIG.version
    && profile.benchmarkVersion === BENCHMARK_VERSION
    && profile.validation.status === 'accepted' && profile.previousProfileId === incumbent.tacticalProfileId);
  const keys = new Set([profileKey(incumbent.tacticalWeights, [...UNIT_CLASS_IDS])]);
  const tactics = tacticalCandidates.sort((a, b) => (b.validation.challenger?.fitness ?? 0) - (a.validation.challenger?.fitness ?? 0))
    .filter((profile) => {
      const key = profileKey(profile.weights, [...UNIT_CLASS_IDS]);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    }).slice(0, MAX_TACTICAL_REVISIONS);
  const latest = tactics[0];
  const challenger: IntelligencePolicy = {
    ...incumbent, revision: incumbent.revision + 1,
    searchEpoch: Math.min(5, options.sourceEpoch + 1),
    historyIds: history.slice(-MAX_HISTORY_REFERENCES).map(battleIdentity),
    behavior: modelPlayer(history, isCurrentOutcome),
    archive: archive.archive,
    tacticalWeights: latest?.weights ?? incumbent.tacticalWeights,
    tacticalProfileId: latest?.id ?? incumbent.tacticalProfileId,
  };
  const scenarios = policyScenarios('promotion');
  const before = evaluatePolicy(incumbent, history, scenarios, deadline, true, options.deterministicSearch);
  const after = before.complete ? evaluatePolicy(challenger, history, scenarios, deadline, true, options.deterministicSearch) : undefined;
  const status = before.complete && after?.complete && !before.metrics.cutoffs && !after.metrics.cutoffs
    ? decidePromotion(before.summary, after.summary, options.promotionCriteria)
    : before.valid && (after?.valid ?? true) ? 'deadline' : 'insufficient';
  const promoted = status === 'accepted';
  const revisions = options.memory?.tacticalRevisions ?? [];
  return {
    sourceEpoch: options.sourceEpoch, sourceBattleIds: options.epochLogs.map(battleIdentity),
    policy: promoted ? challenger : options.incumbent, candidateArchive: [...archive.archive, ...archive.awaitingRevalidation],
    tacticalCandidates: promoted && latest ? [] : tactics,
    tacticalRevisions: promoted && latest ? [{ ...latest, promotedAt: options.now }, ...revisions].slice(0, MAX_TACTICAL_REVISIONS) : revisions,
    archiveEvaluated: archive.evaluated, archiveValidated: archive.validated,
    tacticalEvaluated: options.epochLogs.filter((log) => log.tacticalValidationAttempted).length,
    decision: {
      status,
      incumbent: before.complete && after?.complete ? before.summary : undefined,
      challenger: before.complete && after?.complete ? after.summary : undefined,
      runtimeMs: performance.now() - start, simulations: before.metrics.simulations + (after?.metrics.simulations ?? 0),
    },
  };
}
