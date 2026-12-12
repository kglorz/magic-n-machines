import { getDefaultPSOProfile } from '../classes';
import { MAX_TICKS } from '../combat/timing';
import { CAMPAIGN_CONTROLLERS, type CombatControllers } from '../combat/controllerPolicy';
import { scoreBattleForTeam } from '../fitness';
import { makeSeedList } from '../rng';
import { runBattleSimulation } from '../simulator';
import type { ClassPSOProfile, PlacedUnit } from '../types';
import { benchmarkScenario, type BenchmarkScenario } from './benchmarkScenarios';
import { ARCHETYPES, type EvaluationSummary, type ValidationDecision } from './intelligenceTypes';

export const PROMOTION_CRITERIA = {
  fitnessGain: 0.02,
  minimumSamples: 20,
  minimumArchetypeSamples: 2,
  archetypeFitnessLoss: 0.13,
  archetypeWinRateLoss: 0.5,
  worstFitnessLoss: 0.2,
  survivalLoss: 0.1,
} as const;
export type PromotionCriteria = { [Key in keyof typeof PROMOTION_CRITERIA]: number };

export function evaluateBattle(scenario: BenchmarkScenario, aiFormation: readonly PlacedUnit[], aiWeights: ClassPSOProfile, seed: number,
  controllers: CombatControllers = CAMPAIGN_CONTROLLERS,
  playerWeights: ClassPSOProfile = getDefaultPSOProfile(),
) {
  const result = runBattleSimulation({
    playerFormation: scenario.playerFormation, aiFormation, playerWeights, aiWeights, seed, controllers,
    isOverclock: scenario.isOverclock, recordSnapshots: false, recordLogs: false, recordTelemetry: false,
  });
  const score = scoreBattleForTeam(result, 'ai');
  // The shared objective has a theoretical range of [-0.3, 1.3].
  return {
    archetype: scenario.archetype,
    fitness: (score.fitness + 0.3) / 1.6,
    won: score.won,
    hpMargin: score.hpMargin,
    survivorMargin: result.aiSurvivors - result.playerSurvivors,
    survivalMargin: score.survivalMargin,
    suddenDeath: result.ticks > MAX_TICKS,
    durationMs: result.durationMs,
  };
}
export type BenchmarkObservation = ReturnType<typeof evaluateBattle>;

export function summarizeEvaluation(observations: readonly BenchmarkObservation[]): EvaluationSummary {
  const samples = observations.length;
  const average = (value: (row: BenchmarkObservation) => number) => observations.reduce((sum, row) => sum + value(row), 0) / (samples || 1);
  const byArchetype: EvaluationSummary['byArchetype'] = {};
  for (const archetype of ARCHETYPES) {
    const rows = observations.filter((row) => row.archetype === archetype);
    if (!rows.length) continue;
    byArchetype[archetype] = {
      samples: rows.length,
      fitness: rows.reduce((total, row) => total + row.fitness, 0) / rows.length,
      winRate: rows.filter((row) => row.won).length / rows.length,
    };
  }
  return {
    samples, byArchetype,
    fitness: average((row) => row.fitness),
    winRate: average((row) => Number(row.won)),
    hpMargin: average((row) => row.hpMargin),
    survivorMargin: average((row) => row.survivorMargin),
    survivalMargin: average((row) => row.survivalMargin),
    durationMs: average((row) => row.durationMs),
    suddenDeathRate: average((row) => Number(row.suddenDeath)),
    worstFitness: Math.min(1, ...Object.values(byArchetype).map((row) => row.fitness)),
  };
}

export function decidePromotion(
  incumbent: EvaluationSummary, challenger: EvaluationSummary, criteria: PromotionCriteria = PROMOTION_CRITERIA,
): ValidationDecision['status'] {
  if (incumbent.samples < criteria.minimumSamples || challenger.samples !== incumbent.samples) return 'insufficient';
  const categoryRegression = ARCHETYPES.some((archetype) => {
    const before = incumbent.byArchetype[archetype];
    const after = challenger.byArchetype[archetype];
    if (before?.samples !== after?.samples) return true;
    return before && after && before.samples >= criteria.minimumArchetypeSamples
      && (before.fitness - after.fitness > criteria.archetypeFitnessLoss
        || before.winRate - after.winRate > criteria.archetypeWinRateLoss);
  });
  return !categoryRegression && challenger.fitness - incumbent.fitness >= criteria.fitnessGain
    && challenger.winRate >= incumbent.winRate
    && incumbent.worstFitness - challenger.worstFitness <= criteria.worstFitnessLoss
    && incumbent.survivalMargin - challenger.survivalMargin <= criteria.survivalLoss
    ? 'accepted' : 'retained';
}

export function evaluatePairedFormations(
  scenarios: readonly BenchmarkScenario[],
  incumbent: { formation?: readonly PlacedUnit[]; weights: ClassPSOProfile },
  challenger: { formation?: readonly PlacedUnit[]; weights: ClassPSOProfile },
  deadline: number,
  criteria: PromotionCriteria = PROMOTION_CRITERIA,
  controllers: CombatControllers = CAMPAIGN_CONTROLLERS,
): ValidationDecision {
  const start = performance.now();
  const before: BenchmarkObservation[] = [];
  const after: BenchmarkObservation[] = [];
  let simulations = 0;
  for (const scenario of scenarios) {
    for (const seed of makeSeedList(scenario.seed, 2)) {
      if (performance.now() >= deadline) return { status: 'deadline', simulations, runtimeMs: performance.now() - start };
      before.push(evaluateBattle(scenario, incumbent.formation ?? scenario.aiFormation, incumbent.weights, seed, controllers));
      simulations++;
      if (performance.now() >= deadline) return { status: 'deadline', simulations, runtimeMs: performance.now() - start };
      after.push(evaluateBattle(scenario, challenger.formation ?? scenario.aiFormation, challenger.weights, seed, controllers));
      simulations++;
    }
  }
  const runtimeMs = performance.now() - start;
  if (performance.now() >= deadline) return { status: 'deadline', simulations, runtimeMs };
  const incumbentSummary = summarizeEvaluation(before);
  const challengerSummary = summarizeEvaluation(after);
  return { status: decidePromotion(incumbentSummary, challengerSummary, criteria), incumbent: incumbentSummary,
    challenger: challengerSummary, runtimeMs, simulations };
}

export function validateCampaignTactics(
  incumbent: ClassPSOProfile, challenger: ClassPSOProfile, deadline: number, criteria: PromotionCriteria = PROMOTION_CRITERIA,
  controllers: CombatControllers = CAMPAIGN_CONTROLLERS,
): ValidationDecision {
  const scenarios = ARCHETYPES.map((archetype, index) => benchmarkScenario('tactical', (index % 5) + 1, archetype, index % 2));
  return evaluatePairedFormations(scenarios, { weights: incumbent }, { weights: challenger }, deadline, criteria, controllers);
}
