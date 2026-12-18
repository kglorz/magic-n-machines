import { assertArmy } from './protocol';
import { CONTROLLER_IDS } from './types';
import { BUILT_IN_OPPONENT_STRATEGIES } from '../opponents/strategies';
import { order, scripts } from './protocol';
import { YEAR_SCHEDULE } from '../../game/engine/economy';
import type {
  BudgetAllocation,
  BudgetDesignId,
  ControllerConfigId,
  ExperimentConfig,
  ExperimentType,
  StrategySwitchBlock,
} from './types';

export function buildBudgetAllocation(design: BudgetDesignId): BudgetAllocation {
  if (design === 'equal_total') {
    return {
      design,
      ruleBasedTotal: 0,
      gaOnlyGa: 512,
      psoOnlyPso: 512,
      gaPsoGa: 256,
      gaPsoPso: 256,
      validationReserve: 32,
    };
  }
  if (design === 'equal_component') {
    return {
      design,
      ruleBasedTotal: 0,
      gaOnlyGa: 256,
      psoOnlyPso: 256,
      gaPsoGa: 256,
      gaPsoPso: 256,
      validationReserve: 32,
    };
  }
  return {
    design: 'unbounded',
    ruleBasedTotal: 0,
    gaOnlyGa: 512,
    psoOnlyPso: 512,
    gaPsoGa: 512,
    gaPsoPso: 512,
    validationReserve: 32,
  };
}

export function buildDefaultSwitchingSchedule(totalEpochs = 100): StrategySwitchBlock[] {
  const q1 = Math.max(1, Math.floor(totalEpochs * 0.25));
  const q2 = Math.max(q1 + 1, Math.floor(totalEpochs * 0.5));
  const q3 = Math.max(q2 + 1, Math.floor(totalEpochs * 0.75));
  if (totalEpochs < 4) {
    return [{ startEpoch: 1, endEpoch: totalEpochs, strategyId: scripts[0] }];
  }
  return [
    { startEpoch: 1, endEpoch: q1, strategyId: scripts[0] },
    { startEpoch: q1 + 1, endEpoch: q2, strategyId: scripts[1] },
    { startEpoch: q2 + 1, endEpoch: q3, strategyId: scripts[2] },
    { startEpoch: q3 + 1, endEpoch: totalEpochs, strategyId: scripts[3] },
  ];
}

export function buildReversedSwitchingSchedule(totalEpochs = 100): StrategySwitchBlock[] {
  const blocks = buildDefaultSwitchingSchedule(totalEpochs);
  const strategies = blocks.map((b) => b.strategyId).reverse();
  return blocks.map((b, i) => ({ ...b, strategyId: strategies[i] }));
}

export function buildCounterbalancedSwitchingSchedule(
  totalEpochs: number,
  rotationOffset: number,
): StrategySwitchBlock[] {
  const rotated = order(rotationOffset);
  const base = buildDefaultSwitchingSchedule(totalEpochs);
  return base.map((b, i) => ({ ...b, strategyId: rotated[i % rotated.length] }));
}

export function createExperimentPreset(type: ExperimentType, customSeed = 42001): ExperimentConfig {
  const now = Date.now();
  const base: ExperimentConfig = {
    classification: type === 'pilot' ? 'pilot' : type === 'custom' ? 'custom' : 'official',
    valor: YEAR_SCHEDULE.map((y) => y.winValorTotal),
    diagnostic: false,
    id: `exp_${type}_${now.toString(36)}`,
    name: '',
    description: '',
    researchObjective: '',
    experimentType: type,
    controllers: ['rule_based', 'ga_only', 'pso_only', 'ga_pso'],
    independentRuns: 32,
    epochsPerRun: 100,
    evaluationMatchesPerEpoch: 4,
    baseSeed: customSeed,
    difficulty: 'normal',
    opponentStrategy: 'balanced',
    opponentController: 'basic',
    switchingSchedule: buildDefaultSwitchingSchedule(100),
    yearConditions: YEAR_SCHEDULE.map((y) => y.year),
    scalabilityArmySizes: [3, 5, 7],
    gaParams: {
      populationSizeOverride: 8,
      mutationRate: 0.7,
      crossoverRate: 0.75,
      deterministicSearch: true,
    },
    psoParams: {
      swarmSizeOverride: 8,
      inertiaStart: 0.86,
      inertiaEnd: 0.44,
      cognitiveCoeff: 1.5,
      socialCoeff: 1.5,
      deterministicSearch: true,
    },
    budget: buildBudgetAllocation('equal_total'),
    concurrency: 1,
    loggingLevel: 'STANDARD',
    checkpointFrequencyRuns: 1,
    confidenceLevel: 0.95,
    bootstrapResamples: 10000,
    recoveryThreshold: {
      targetFractionOfPreSwitch: 0.9,
      consecutiveWindows: 3,
      rollingWindowSize: 5,
    },
    executionMode: 'headless',
    visualPlaybackSpeed: 2,
    createdAt: now,
  };

  switch (type) {
    case 'A_competitive':
      return {
        ...base,
        name: 'Experiment A — Competitive Effectiveness',
        description:
          'Best-of-5 Years campaign matches across 32 independent runs × 100 checkpoints evaluating Rule-based, GA only, PSO only, and GA–PSO.',
        researchObjective:
          'Measure independent and combined effects of GA formation optimization and PSO tactical optimization on match win rate and Year progression.',
        budget: buildBudgetAllocation('equal_total'),
      };

    case 'B_adaptive':
      return {
        ...base,
        name: 'Experiment B — Adaptive Performance',
        description:
          'Non-stationary opponent strategy switching across 4 blocks (counterbalanced rotations and reversals) comparing Adaptive, Frozen, and Previous-History branches.',
        researchObjective:
          'Evaluate adaptation gain, new-information gain, immediate post-switch drop, and recovery trajectories after unseen opponent shifts.',
        switchingSchedule: buildDefaultSwitchingSchedule(100),
        budget: buildBudgetAllocation('equal_total'),
      };

    case 'C_year_specific':
      return {
        ...base,
        name: 'Experiment C — Year-Specific Performance',
        description:
          'Controlled isolated Year 1–5 evaluation (3–7 unit capacities) removing Bo5 early termination bias, with 4 held-out evaluation battles and 1 observation battle per Year per epoch.',
        researchObjective:
          'Compare controller win rates at each progression scale under matched starting resources without survival/selection censoring.',
        evaluationMatchesPerEpoch: 4,
        budget: buildBudgetAllocation('equal_component'),
      };

    case 'D_scalability':
      return {
        ...base,
        name: 'Experiment D — Computational Scalability',
        description:
          'Controlled Year 5 benchmark isolating active army size (3v3, 5v5, 7v7) with Tier 1 units, upgrades disabled, equal search budgets, and timing instrumentation.',
        researchObjective:
          'Quantify GA, PSO, preparation, action-selection latency, simulation throughput, and win rate scaling across army sizes.',

        yearConditions: [5],
        scalabilityArmySizes: [3, 5, 7],
        budget: buildBudgetAllocation('equal_total'),
      };

    case 'pilot':
      return {
        ...base,
        name: 'Pilot Pipeline Verification',
        description: 'Two matched runs of twelve checkpoints, with a switch at seven.',
        researchObjective:
          'Validate complete pipeline integrity and calibrate runtime estimates using real measured simulation throughput.',
        independentRuns: 2,
        epochsPerRun: 12,
        switchingSchedule: [
          { startEpoch: 1, endEpoch: 6, strategyId: scripts[0] },
          { startEpoch: 7, endEpoch: 12, strategyId: scripts[1] },
        ],
      };

    case 'custom':
    default:
      return {
        ...base,
        name: 'Custom Experimental Protocol',
        description: 'Researcher-configured evaluation protocol.',
        researchObjective: 'Custom hypothesis test.',
        independentRuns: 4,
        epochsPerRun: 20,
        switchingSchedule: buildDefaultSwitchingSchedule(20),
      };
  }
}

export interface WorkloadEstimate {
  totalMatches: number;
  minGameplayBattles: number;
  maxGameplayBattles: number;
  estimatedOptimizationBattles: number;
  estimatedTotalSimulations: number;

  estimatedSecondsAtThroughput: (simsPerSec: number) => number;
}

export function estimateExperimentWorkload(config: ExperimentConfig): WorkloadEstimate {
  const controllers = Math.max(1, config.controllers.length);

  const plan = plannedCounts(config);
  const totalMatches = plan.observations + plan.primary + plan.controls + plan.diagnostics;
  const minGameplayBattles = totalMatches * 3 + plan.isolated;
  const maxGameplayBattles = totalMatches * 5 + plan.isolated;
  const optimizationEvents =
    plan.isolated / controllers + (5 * (plan.observations + plan.primary + plan.controls / 2)) / controllers;
  const budgetFor = (id: ControllerConfigId) => {
    if (id === 'rule_based') return config.budget.ruleBasedTotal;
    if (id === 'ga_only') return config.budget.gaOnlyGa;
    if (id === 'pso_only') return config.budget.psoOnlyPso;
    return config.budget.gaPsoGa + config.budget.gaPsoPso;
  };
  const perEventOpt = config.controllers.reduce((sum, id) => sum + budgetFor(id), 0);
  const estimatedOptimizationBattles = Math.round(optimizationEvents * perEventOpt);
  const estimatedTotalSimulations = Math.round(maxGameplayBattles + estimatedOptimizationBattles);

  return {
    totalMatches,
    minGameplayBattles,
    maxGameplayBattles,
    estimatedOptimizationBattles,
    estimatedTotalSimulations,

    estimatedSecondsAtThroughput: (simsPerSec: number) =>
      simsPerSec > 0 ? Math.round(estimatedTotalSimulations / simsPerSec) : 0,
  };
}

export function validateExperimentConfig(
  config: ExperimentConfig,
  custom: import('./types').CustomOpponentStrategy[] = [],
): string[] {
  const errors: string[] = [];
  if (
    !config ||
    !Array.isArray(config.valor) ||
    !Array.isArray(config.controllers) ||
    !Array.isArray(config.switchingSchedule) ||
    !Array.isArray(config.yearConditions) ||
    !Array.isArray(config.scalabilityArmySizes) ||
    !config.gaParams ||
    !config.psoParams ||
    !config.budget ||
    !config.recoveryThreshold ||
    typeof config.name !== 'string' ||
    typeof config.diagnostic !== 'boolean'
  )
    return ['Incomplete or legacy configuration.'];
  if (config.diagnostic && !config.controllers.includes('rule_based'))
    errors.push('Include Rule-based for the matched WTC (default) diagnostic.');
  if (!config.name.trim()) errors.push('Experiment name is required.');
  if (config.controllers.length === 0) errors.push('Select at least one AI controller configuration.');
  if (config.independentRuns < 1 || config.independentRuns > 256) {
    errors.push('Independent runs must be between 1 and 256.');
  }
  if (config.epochsPerRun < 1 || config.epochsPerRun > 500) {
    errors.push('Epochs per run must be between 1 and 500.');
  }
  if (!Number.isInteger(config.baseSeed)) errors.push('Random seed must be an integer.');
  if (config.experimentType === 'C_year_specific' && config.yearConditions.length === 0) {
    errors.push('Select at least one Year condition (1–5) for Year-Specific experiment.');
  }
  if (config.experimentType === 'D_scalability' && config.scalabilityArmySizes.length === 0) {
    errors.push('Select at least one army size condition (3, 5, or 7) for Scalability benchmark.');
  }
  if (config.experimentType === 'B_adaptive' && config.switchingSchedule.length === 0) {
    errors.push('Provide at least one strategy block in the switching schedule.');
  }
  if (config.bootstrapResamples < 100 || config.bootstrapResamples > 50000) {
    errors.push('Bootstrap resamples must be between 100 and 50,000.');
  }
  if (config.classification === 'official')
    errors.push('Official collection blocked pending an approved Valor table and backend qualification.');
  if (config.valor?.length !== 5 || [...config.valor].some((v) => !Number.isSafeInteger(v) || v < 0))
    errors.push('Five nonnegative Valor ceilings required.');
  const integer = (v: number, min: number, max: number) => Number.isSafeInteger(v) && v >= min && v <= max;
  const unique = (v: unknown[]) => v.length > 0 && v.length === new Set(v).size;
  if (
    !/^[a-zA-Z0-9_-]+$/.test(config.id) ||
    !['official', 'pilot', 'fixture', 'custom'].includes(config.classification) ||
    !['A_competitive', 'B_adaptive', 'C_year_specific', 'D_scalability', 'pilot', 'custom'].includes(
      config.experimentType,
    ) ||
    !unique(config.controllers) ||
    config.controllers.some((x) => !CONTROLLER_IDS.includes(x)) ||
    !integer(config.independentRuns, 1, 256) ||
    !integer(config.epochsPerRun, 1, 500) ||
    !integer(config.evaluationMatchesPerEpoch, 1, 32) ||
    !integer(config.baseSeed, 0, 4294967295) ||
    config.concurrency !== 1 ||
    config.executionMode !== 'headless' ||
    config.opponentController !== 'basic' ||
    !['easy', 'normal', 'hard'].includes(config.difficulty) ||
    !['STANDARD', 'SUMMARY', 'DETAILED', 'FULL_TRACE'].includes(config.loggingLevel)
  )
    errors.push('Invalid protocol, arms, counts, seed, mode or concurrency.');
  if (
    !unique(config.yearConditions) ||
    config.yearConditions.some((y) => !integer(y, 1, 5)) ||
    !unique(config.scalabilityArmySizes) ||
    config.scalabilityArmySizes.some((n) => ![3, 5, 7].includes(n))
  )
    errors.push('Invalid Year or size.');
  const { budget: b, gaParams: g, psoParams: p } = config;
  if (
    !['equal_total', 'equal_component'].includes(b.design) ||
    Object.entries(buildBudgetAllocation(b.design)).some(([k, v]) => b[k as keyof BudgetAllocation] !== v) ||
    !integer(g.populationSizeOverride!, 4, 32) ||
    !integer(p.swarmSizeOverride!, 2, 32) ||
    !g.deterministicSearch ||
    !p.deterministicSearch ||
    (g.generationsOverride !== undefined && !integer(g.generationsOverride, 1, 100)) ||
    (p.iterationsOverride !== undefined && !integer(p.iterationsOverride, 2, 100)) ||
    ![g.mutationRate, g.crossoverRate, p.inertiaStart, p.inertiaEnd].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    ) ||
    ![p.cognitiveCoeff, p.socialCoeff].every((v) => Number.isFinite(v) && v >= 0 && v <= 4)
  )
    errors.push('Unsupported allocation or search settings. Reserve 32 inside each active cap.');
  if (
    config.bootstrapResamples !== 10000 ||
    config.confidenceLevel !== 0.95 ||
    config.checkpointFrequencyRuns !== 1 ||
    config.recoveryThreshold.consecutiveWindows !== 3 ||
    config.recoveryThreshold.rollingWindowSize !== 5 ||
    config.recoveryThreshold.targetFractionOfPreSwitch !== 0.9
  )
    errors.push('Use the registered inference and recovery settings.');
  let next = 1;
  for (const block of config.switchingSchedule) {
    if (block.startEpoch !== next || !integer(block.endEpoch, next, config.epochsPerRun))
      errors.push('Schedule gap, overlap or invalid block.');
    next = block.endEpoch + 1;
    if (!BUILT_IN_OPPONENT_STRATEGIES.some((s) => s.id === block.strategyId)) {
      const matches = custom.filter((s) => 'custom_' + s.id === block.strategyId || s.id === block.strategyId);
      const n =
        config.experimentType === 'D_scalability'
          ? Math.max(...config.scalabilityArmySizes)
          : config.experimentType === 'C_year_specific'
            ? Math.max(...config.yearConditions) + 2
            : 7;
      try {
        if (matches.length !== 1 || matches[0].units.length < n) throw Error();
        assertArmy(matches[0].units, 'player', matches[0].units.length, Number.MAX_SAFE_INTEGER);
      } catch {
        errors.push('Missing, short or illegal custom script.');
      }
    }
  }
  if (next !== config.epochsPerRun + 1) errors.push('Schedule must cover every checkpoint.');
  if (config.classification === 'official' && config.experimentType === 'custom')
    errors.push('A custom protocol cannot be official.');
  if (config.classification === 'pilot') {
    const pilot = createExperimentPreset('pilot');
    for (const k of [
      'experimentType',
      'independentRuns',
      'epochsPerRun',
      'evaluationMatchesPerEpoch',
      'controllers',
      'switchingSchedule',
      'budget',
      'gaParams',
      'psoParams',
      'difficulty',
      'valor',
    ] as const)
      if (JSON.stringify(config[k]) !== JSON.stringify(pilot[k]))
        errors.push('Edited pilot settings require custom classification.');
  }
  return errors;
}

export function plannedCounts(c: ExperimentConfig) {
  const n = c.independentRuns * c.controllers.length,
    tests = c.evaluationMatchesPerEpoch;
  const units =
    c.experimentType === 'C_year_specific'
      ? c.yearConditions.length
      : c.experimentType === 'D_scalability'
        ? c.scalabilityArmySizes.length
        : 0;
  const observations = units ? 0 : n * c.epochsPerRun;
  const controls = ['pilot', 'B_adaptive', 'custom'].includes(c.experimentType)
    ? n * tests * 2 * (c.epochsPerRun - (c.switchingSchedule[0]?.endEpoch ?? 0))
    : 0;
  const diagnostics =
    c.diagnostic && c.controllers.includes('rule_based') ? c.independentRuns * c.epochsPerRun * tests : 0;
  return {
    observations,
    primary: observations * tests,
    controls,
    diagnostics: units ? 0 : diagnostics,
    isolated: units * (n * c.epochsPerRun * (1 + tests) + diagnostics),
    perControllerRun: units ? 0 : c.epochsPerRun * tests,
  };
}
