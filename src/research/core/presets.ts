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
    return [{ startEpoch: 1, endEpoch: totalEpochs, strategyId: 'balanced' }];
  }
  return [
    { startEpoch: 1, endEpoch: q1, strategyId: 'balanced' },
    { startEpoch: q1 + 1, endEpoch: q2, strategyId: 'assassin_heavy' },
    { startEpoch: q2 + 1, endEpoch: q3, strategyId: 'ranged_heavy' },
    { startEpoch: q3 + 1, endEpoch: totalEpochs, strategyId: 'tank_heavy' },
  ];
}

export function buildReversedSwitchingSchedule(totalEpochs = 100): StrategySwitchBlock[] {
  const blocks = buildDefaultSwitchingSchedule(totalEpochs);
  const strategies = blocks.map((b) => b.strategyId).reverse();
  return blocks.map((b, i) => ({ ...b, strategyId: strategies[i] }));
}

export function buildCounterbalancedSwitchingSchedule(
  totalEpochs: number,
  rotationOffset: number
): StrategySwitchBlock[] {
  const seq = ['balanced', 'assassin_heavy', 'ranged_heavy', 'tank_heavy'] as const;
  const rotated = seq.map((_, i) => seq[(i + rotationOffset) % seq.length]);
  const base = buildDefaultSwitchingSchedule(totalEpochs);
  return base.map((b, i) => ({ ...b, strategyId: rotated[i % rotated.length] }));
}

export function createExperimentPreset(type: ExperimentType, customSeed = 42001): ExperimentConfig {
  const now = Date.now();
  const base: ExperimentConfig = {
    id: `exp_${type}_${now.toString(36)}`,
    name: '',
    description: '',
    researchObjective: '',
    experimentType: type,
    controllers: ['rule_based', 'ga_only', 'pso_only', 'ga_pso'],
    independentRuns: 32,
    epochsPerRun: 100,
    evaluationMatchesPerEpoch: 1,
    baseSeed: customSeed,
    difficulty: 'normal',
    opponentStrategy: 'balanced',
    opponentController: 'basic',
    switchingSchedule: buildDefaultSwitchingSchedule(100),
    yearConditions: YEAR_SCHEDULE.map((y) => y.year),
    scalabilityArmySizes: [3, 5, 7],
    gaParams: {
      mutationRate: 0.7,
      crossoverRate: 0.75,
      deterministicSearch: true,
    },
    psoParams: {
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
          'Best-of-5 Years campaign matches across 32 independent runs × 100 gameplay Epochs evaluating Rule-Based, GA-Only, PSO-Only, and GA–PSO.',
        researchObjective:
          'Measure independent and combined effects of GA formation optimization and PSO tactical optimization on match win rate and Year progression.',
        budget: buildBudgetAllocation('equal_total'),
      };

    case 'B_adaptive':
      return {
        ...base,
        name: 'Experiment B — Adaptive Performance',
        description:
          'Non-stationary opponent strategy switching across 4 blocks (Balanced → Assassin-Heavy → Ranged-Heavy → Tank-Heavy) comparing Adaptive, Frozen, and Previous-History branches.',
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
        independentRuns: 8,
        epochsPerRun: 10,
        yearConditions: [5],
        scalabilityArmySizes: [3, 5, 7],
        budget: buildBudgetAllocation('equal_component'),
      };

    case 'pilot':
      return {
        ...base,
        name: 'Pilot Pipeline Verification',
        description:
          'Small rapid end-to-end pilot preset (2 runs × 8 epochs across all 4 controllers with adaptive switch at epoch 5) to verify telemetry, checkpoints, and throughput before full runs.',
        researchObjective:
          'Validate complete pipeline integrity and calibrate runtime estimates using real measured simulation throughput.',
        independentRuns: 2,
        epochsPerRun: 8,
        switchingSchedule: [
          { startEpoch: 1, endEpoch: 4, strategyId: 'balanced' },
          { startEpoch: 5, endEpoch: 8, strategyId: 'assassin_heavy' },
        ],
        budget: {
          design: 'equal_component',
          ruleBasedTotal: 0,
          gaOnlyGa: 96,
          psoOnlyPso: 96,
          gaPsoGa: 96,
          gaPsoPso: 96,
          validationReserve: 16,
        },
        loggingLevel: 'DETAILED',
        bootstrapResamples: 2000,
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
  estimatedStorageKb: number;
  estimatedSecondsAtThroughput: (simsPerSec: number) => number;
}

export function estimateExperimentWorkload(config: ExperimentConfig): WorkloadEstimate {
  const controllers = config.controllers.length;
  const runs = Math.max(1, config.independentRuns);
  const epochs = Math.max(1, config.epochsPerRun);

  let totalMatches = 0;
  let minGameplayBattles = 0;
  let maxGameplayBattles = 0;
  let optimizationEvents = 0;

  if (config.experimentType === 'C_year_specific') {
    const years = Math.max(1, config.yearConditions.length);
    const evals = Math.max(1, config.evaluationMatchesPerEpoch);
    totalMatches = 0; // Isolated battles never count as Bo5 matches
    minGameplayBattles = runs * epochs * years * (evals + 1) * controllers;
    maxGameplayBattles = minGameplayBattles;
    optimizationEvents = runs * epochs * years;
  } else if (config.experimentType === 'D_scalability') {
    const sizes = Math.max(1, config.scalabilityArmySizes.length);
    totalMatches = 0;
    minGameplayBattles = runs * epochs * sizes * controllers;
    maxGameplayBattles = minGameplayBattles;
    optimizationEvents = runs * epochs * sizes;
  } else {
    const branchMultiplier = config.experimentType === 'B_adaptive' ? 2.2 : 1;
    totalMatches = runs * epochs * controllers;
    minGameplayBattles = Math.round(totalMatches * 3 * branchMultiplier);
    maxGameplayBattles = Math.round(totalMatches * 5 * branchMultiplier);
    optimizationEvents = Math.round(runs * epochs * 3.8 * branchMultiplier);
  }

  const budgetFor = (id: ControllerConfigId) => {
    if (id === 'rule_based') return config.budget.ruleBasedTotal;
    if (id === 'ga_only') return config.budget.gaOnlyGa;
    if (id === 'pso_only') return config.budget.psoOnlyPso;
    return config.budget.gaPsoGa + config.budget.gaPsoPso;
  };
  const perEventOpt = config.controllers.reduce((sum, id) => sum + budgetFor(id), 0);
  const estimatedOptimizationBattles = Math.round(optimizationEvents * perEventOpt * 0.7);
  const estimatedTotalSimulations = Math.round(
    (minGameplayBattles + maxGameplayBattles) / 2 + estimatedOptimizationBattles
  );

  const bytesPerBattle =
    config.loggingLevel === 'SUMMARY'
      ? 180
      : config.loggingLevel === 'STANDARD'
        ? 950
        : config.loggingLevel === 'DETAILED'
          ? 3400
          : 18000;
  const estimatedStorageKb = Math.round((maxGameplayBattles * bytesPerBattle) / 1024);

  return {
    totalMatches,
    minGameplayBattles,
    maxGameplayBattles,
    estimatedOptimizationBattles,
    estimatedTotalSimulations,
    estimatedStorageKb,
    estimatedSecondsAtThroughput: (simsPerSec: number) =>
      simsPerSec > 0 ? Math.round(estimatedTotalSimulations / simsPerSec) : 0,
  };
}

export function validateExperimentConfig(config: ExperimentConfig): string[] {
  const errors: string[] = [];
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
  return errors;
}
