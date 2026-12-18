import type { CombatController, CombatControllers } from '../../game/engine/combat/controllerPolicy';
import type { TacticalDecision } from '../../game/engine/combat/tacticalController';
import type { SynergyTag } from '../../game/engine/classes';
import type { SharedTacticalMemory } from '../../game/engine/optimization/sharedTacticalMemory';
import type {
  BattleResult,
  BattleTelemetrySummary,
  ClassPSOProfile,
  Difficulty,
  PlacedUnit,
  Team,
  Tier,
  UnitClassId,
  YearLog,
} from '../../game/engine/types';

export type ResearchPageId =
  | 'overview'
  | 'designer'
  | 'runner'
  | 'match_analytics'
  | 'adaptation'
  | 'ga'
  | 'pso'
  | 'formations'
  | 'performance'
  | 'statistics'
  | 'inspector'
  | 'history'
  | 'export'
  | 'validation';

export type ControllerConfigId = 'rule_based' | 'ga_only' | 'pso_only' | 'ga_pso';

export const CONTROLLER_IDS: readonly ControllerConfigId[] = ['rule_based', 'ga_only', 'pso_only', 'ga_pso'];

export const CONTROLLER_META: Record<
  ControllerConfigId,
  {
    id: ControllerConfigId;
    label: string;
    shortLabel: string;
    color: string;
    dash: string;
    gaEnabled: boolean;
    psoEnabled: boolean;
    description: string;
  }
> = {
  rule_based: {
    id: 'rule_based',
    label: 'Rule-Based',
    shortLabel: 'Rule',
    color: '#94A3B8',
    dash: '4 3',
    gaEnabled: false,
    psoEnabled: false,
    description: 'Negative control: deterministic formation rule and fixed basic targeting/movement.',
  },
  ga_only: {
    id: 'ga_only',
    label: 'GA-Only',
    shortLabel: 'GA',
    color: '#3B82F6',
    dash: '8 3',
    gaEnabled: true,
    psoEnabled: false,
    description: 'Genetic Algorithm optimizes army composition, tiers, and hex placement; basic combat policy.',
  },
  pso_only: {
    id: 'pso_only',
    label: 'PSO-Only',
    shortLabel: 'PSO',
    color: '#A855F7',
    dash: '2 2',
    gaEnabled: false,
    psoEnabled: true,
    description: 'Deterministic formation selection combined with PSO tactical decision parameter tuning.',
  },
  ga_pso: {
    id: 'ga_pso',
    label: 'GA–PSO',
    shortLabel: 'GA–PSO',
    color: '#14B8A6',
    dash: '',
    gaEnabled: true,
    psoEnabled: true,
    description: 'Integrated architecture: GA strategic deployment with PSO tactical parameter optimization.',
  },
};

export type ExperimentType =
  | 'A_competitive'
  | 'B_adaptive'
  | 'C_year_specific'
  | 'D_scalability'
  | 'pilot'
  | 'custom';

export type BudgetDesignId = 'equal_total' | 'equal_component' | 'unbounded';

export type LoggingLevel = 'SUMMARY' | 'STANDARD' | 'DETAILED' | 'FULL_TRACE';

export type ExecutionMode = 'headless' | 'visual';

export type OpponentStrategyId =
  | 'balanced'
  | 'tank_heavy'
  | 'assassin_heavy'
  | 'ranged_heavy'
  | 'mage_heavy'
  | 'aggressive_melee'
  | 'frontline_heavy'
  | 'protected_backline'
  | 'clustered'
  | 'dispersed'
  | 'flank_oriented'
  | `custom_${string}`;

export interface CustomOpponentStrategy {
  id: string;
  name: string;
  description: string;
  units: PlacedUnit[];
  createdAt: number;
}

export interface StrategySwitchBlock {
  startEpoch: number;
  endEpoch: number;
  strategyId: OpponentStrategyId;
}

export type AdaptationBranchId = 'adaptive' | 'frozen' | 'previous_history';

export interface RecoveryThresholdConfig {
  targetFractionOfPreSwitch: number;
  consecutiveWindows: number;
  rollingWindowSize: number;
}

export interface BudgetAllocation {
  design: BudgetDesignId;
  ruleBasedTotal: number;
  gaOnlyGa: number;
  psoOnlyPso: number;
  gaPsoGa: number;
  gaPsoPso: number;
  validationReserve: number;
}

export interface ExperimentConfig {
  classification: 'official' | 'pilot' | 'fixture' | 'custom';
  valor: number[];
  diagnostic: boolean;
  id: string;
  name: string;
  description: string;
  researchObjective: string;
  experimentType: ExperimentType;
  controllers: ControllerConfigId[];
  independentRuns: number;
  epochsPerRun: number;
  evaluationMatchesPerEpoch: number;
  baseSeed: number;
  difficulty: Difficulty;
  opponentStrategy: OpponentStrategyId;
  opponentController: CombatController;
  switchingSchedule: StrategySwitchBlock[];
  yearConditions: number[];
  scalabilityArmySizes: number[];
  gaParams: {
    populationSizeOverride?: number;
    generationsOverride?: number;
    mutationRate: number;
    crossoverRate: number;
    deterministicSearch: boolean;
  };
  psoParams: {
    swarmSizeOverride?: number;
    iterationsOverride?: number;
    inertiaStart: number;
    inertiaEnd: number;
    cognitiveCoeff: number;
    socialCoeff: number;
    deterministicSearch: boolean;
  };
  budget: BudgetAllocation;
  concurrency: number;
  loggingLevel: LoggingLevel;
  checkpointFrequencyRuns: number;
  confidenceLevel: 0.9 | 0.95 | 0.99;
  bootstrapResamples: number;
  recoveryThreshold: RecoveryThresholdConfig;
  executionMode: ExecutionMode;
  visualPlaybackSpeed: 0.5 | 1 | 2 | 4;
  createdAt: number;
}

export type MatchScoreCode = '3-0' | '3-1' | '3-2' | '2-3' | '1-3' | '0-3';

export interface GACandidateSnapshot {
  id: string;
  classes: UnitClassId[];
  tiers: Tier[];
  hexes: { q: number; r: number }[];
  units: PlacedUnit[];
  resourceCost: number;
  activatedSynergies: Partial<Record<SynergyTag, 2 | 3>>;
  fitness: number;
  winRate: number;
  source?: string;
}

export interface GAGenerationRecord {
  searchId: string;
  cumulative: number;
  phase: string;
  bestSoFar: number;
  id: string;
  experimentId: string;
  runIndex: number;
  epoch: number;
  year: number;
  controllerId: ControllerConfigId;
  branchId: AdaptationBranchId;
  generation: number;
  populationSize: number;
  bestFitness: number;
  meanFitness: number;
  worstFitness: number;
  fitnessStdDev: number;
  mutationRate: number;
  crossoverRate: number;
  selectionMethod: string;
  compositionDiversity: number;
  formationDiversity: number;
  candidateEvaluations: number;
  repairedFormations: number;
  rejectedFormations: number;
  incumbentFitness: number | null;
  challengerFitness: number;
  validationStatus: 'accepted' | 'retained' | 'not_run';
  acceptedFormationChange: boolean;
  executionMs: number;
  battlesSimulated: number;
  topCandidates: GACandidateSnapshot[];
}

export interface PSOParticleSnapshot {
  index: number;
  position: number[];
  velocity: number[];
  pBestPosition: number[];
  pBestFitness: number;
  pBestWins: number;
  currentFitness: number;
}

export interface PSOIterationRecord {
  searchId: string;
  cumulative: number;
  phase: string;
  id: string;
  experimentId: string;
  runIndex: number;
  epoch: number;
  year: number;
  controllerId: ControllerConfigId;
  branchId: AdaptationBranchId;
  iteration: number;
  swarmSize: number;
  inertiaWeight: number;
  cognitiveCoeff: number;
  socialCoeff: number;
  globalBestFitness: number;
  meanSwarmFitness: number;
  swarmDiversity: number;
  activeClasses: UnitClassId[];
  parameterKeys: string[];
  bestProfile: ClassPSOProfile;
  previousProfile: ClassPSOProfile;
  particles: PSOParticleSnapshot[];
  validationStatus: 'accepted' | 'retained' | 'insufficient' | 'deadline' | 'not_run';
  acceptedUpdate: boolean;
  executionMs: number;
  battlesSimulated: number;
}

export interface YearBattleRecord {
  tacticalRevision?: number;
  role: MatchRecord['role'];
  block: number;
  matchId?: string;
  caseKey: string;
  variantSeed: number;
  playerValorSpent: number;
  playerUnspent: number;
  aiUnspent: number;
  decisionMs: number[];
  before: Policy;
  id: string;
  experimentId: string;
  runIndex: number;
  epoch: number;
  year: number;
  evalIndex: number;
  controllerId: ControllerConfigId;
  branchId: AdaptationBranchId;
  opponentStrategyId: OpponentStrategyId;
  battleKind: 'gameplay' | 'observation' | 'heldout_eval' | 'scalability';
  armySizeCondition?: number;
  seed: number;
  controllers: CombatControllers;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  activeSynergies: {
    player: Partial<Record<SynergyTag, 2 | 3>>;
    ai: Partial<Record<SynergyTag, 2 | 3>>;
  };
  winner: Team;
  aiWon: boolean;
  ticks: number;
  durationMs: number;
  enteredSuddenDeath: boolean;
  playerRemainingHpPct: number;
  aiRemainingHpPct: number;
  playerSurvivors: number;
  aiSurvivors: number;
  playerTotalDamage: number;
  aiTotalDamage: number;
  playerValorBudget: number;
  aiValorBudget: number;
  aiValorSpent: number;
  gaBattlesConsumed: number;
  psoBattlesConsumed: number;
  validationBattlesConsumed: number;
  gaExecutionMs: number;
  psoExecutionMs: number;
  validationMs: number;
  formationSelectionMs: number;
  preparationMs: number;
  combatSimulationMs: number;
  actionSelectionTimingMs?: {
    mean: number;
    median: number;
    p95: number;
    samples: number;
  };
  telemetry?: BattleTelemetrySummary;
  tacticalDecisions?: TacticalDecision[];
  fullTraceResult?: BattleResult;
  gaGenerationsCount: number;
  psoIterationsCount: number;
  gaAcceptedChange: boolean;
  psoAcceptedUpdate: boolean;
  memoryAfter?: {
    intelligenceRevision: number;
    tacticalRevision: number;
  };
}

export interface MatchRecord {
  role: 'observation' | 'test' | 'diagnostic';
  evalIndex: number;
  caseKey: string;
  block: number;
  id: string;
  experimentId: string;
  runIndex: number;
  epoch: number;
  controllerId: ControllerConfigId;
  branchId: AdaptationBranchId;
  opponentStrategyId: OpponentStrategyId;
  complete: boolean;
  aiWins: number;
  playerWins: number;
  winner: Team;
  aiWonMatch: boolean;
  scoreCode: MatchScoreCode;
  yearsPlayed: number;
  yearResults: (Team | null)[]; // Reached Years only in v2. Legacy arrays can contain nulls.
  yearBattleIds: (string | null)[];
  totalGaBattles: number;
  totalPsoBattles: number;
  totalValidationBattles: number;
  totalPreparationMs: number;
  totalCombatMs: number;
  totalGaMs: number;
  totalPsoMs: number;
  createdAt: number;
}

export interface AdaptationEpochSnapshot {
  id: string;
  experimentId: string;
  runIndex: number;
  epoch: number;
  controllerId: ControllerConfigId;
  opponentStrategyId: OpponentStrategyId;
  switchBlockIndex: number;
  isSwitchPoint: boolean;
  isImmediatePostSwitch: boolean;
  adaptiveWinRate: number;
  frozenWinRate: number;
  previousHistoryWinRate: number;
  adaptiveBattles: number;
  frozenBattles: number;
  previousHistoryBattles: number;
  previousAiFormation: PlacedUnit[];
  updatedAiFormation: PlacedUnit[];
  observedOpponentFormation: PlacedUnit[];
  previousTacticalWeights: ClassPSOProfile;
  updatedTacticalWeights: ClassPSOProfile;
  matchId: string;
}

export type Policy = { formation: PlacedUnit[]; weights: ClassPSOProfile };
export interface ControllerRunState {
  history: YearLog[];
  deployed: Record<number, Policy>;
  memory: Record<number, SharedTacticalMemory>;
}
export interface LiveRunnerStats {
  status: 'idle' | 'running' | 'paused' | 'completed' | 'stopped' | 'error';
  activeExperimentId: string | null;
  activeExperimentName: string;
  currentRun: number;
  totalRuns: number;
  currentEpoch: number;
  totalEpochs: number;
  currentYear: number;
  currentController: ControllerConfigId | null;
  completedRuns: number;
  completedEpochs: number;
  completedMatches: number;
  completedYearBattles: number;
  gaTrainingSimulations: number;
  psoTrainingSimulations: number;
  validationSimulations: number;
  observationSimulations: number;
  evaluationSimulations: number;
  failedSimulations: number;
  totalSimulatedBattles: number;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  simulationsPerSecond: number;
  lastError?: string;
}

export interface ExperimentCheckpoint {
  experimentId: string;
  updatedAt: number;
  runIndex: number;
  epochIndex: number;
  cursor: number;
  manifest: import('./protocol').Manifest;
  controllerStates: Record<string, ControllerRunState>;
  branchStates: Record<string, ControllerRunState>;
  liveStats: LiveRunnerStats;
}

export interface ExperimentRecord {
  manifest?: import('./protocol').Manifest;
  executionSource?: import('./protocol').Manifest['source'];
  id: string;
  config: ExperimentConfig;
  status: 'draft' | 'running' | 'paused' | 'completed' | 'stopped' | 'error';
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  engineVersion: number;
  battlefieldVersion: number;
  tacticalPolicyVersion: number;
  systemInfo: {
    userAgent: string;
    hardwareConcurrency: number;
    executionMode: ExecutionMode;
    backend: string;
  };
  stats: LiveRunnerStats;
  errorMessage?: string;
}

export interface ValidationCheckResult {
  id: string;
  name: string;
  category: string;
  status: 'Passed' | 'Failed' | 'Not Tested';
  details: string;
  durationMs?: number;
}
