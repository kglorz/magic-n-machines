import {
  clonePSOProfile,
  COMBAT_RULES_VERSION,
  computeTeamSynergyRanks,
  getDefaultPSOProfile,
} from '../../game/engine/classes';
import { TACTICAL_POLICY_VERSION, type CombatControllers } from '../../game/engine/combat/controllerPolicy';
import {
  cloneFormation,
  getBattleValorReward,
  getInvestedValor,
  getSpaceCapForYear,
} from '../../game/engine/economy';
import { runGeneticAlgorithm, type GAResearchGenerationTrace } from '../../game/engine/ga';
import { BATTLEFIELD_CONFIG } from '../../game/engine/hex';
import { evaluateEpochIntelligence } from '../../game/engine/optimization/epochValidation';
import { synergyFormation } from '../../game/engine/optimization/formationOperators';
import { applyGAPolicy, initialPolicy } from '../../game/engine/optimization/intelligencePolicy';
import {
  BENCHMARK_VERSION,
  FITNESS_VERSION,
  type IntelligencePolicy,
  type IntelligenceUpdate,
} from '../../game/engine/optimization/intelligenceTypes';
import { runSharedPSO, type PSOResearchIterationTrace } from '../../game/engine/optimization/sharedPso';
import {
  recoverSharedTacticalMemory,
  sharedBattleInputs,
  tacticalProfileIdentity,
  type SharedTacticalMemory,
} from '../../game/engine/optimization/sharedTacticalMemory';
import { SEARCH_VERSION } from '../../game/engine/optimization/shared';
import { uniqueBattleRecords } from '../../game/engine/optimization/strategy';
import { SeededRNG } from '../../game/engine/rng';
import { runBattleSimulation } from '../../game/engine/simulator';
import type {
  BattleResult,
  ClassPSOProfile,
  PlacedUnit,
  Team,
  YearLog,
} from '../../game/engine/types';
import {
  CONTROLLER_META,
  type AdaptationBranchId,
  type AdaptationEpochSnapshot,
  type ControllerConfigId,
  type ControllerRunState,
  type CustomOpponentStrategy,
  type ExperimentCheckpoint,
  type ExperimentConfig,
  type ExperimentRecord,
  type GAGenerationRecord,
  type LiveRunnerStats,
  type MatchRecord,
  type MatchScoreCode,
  type OpponentStrategyId,
  type PSOIterationRecord,
  type YearBattleRecord,
} from '../core/types';
import { generateOpponentFormation, resolveScheduledStrategy } from '../opponents/strategies';

export interface RunnerCallbacks {
  onStats?: (stats: LiveRunnerStats) => void;
  onBattle?: (battle: YearBattleRecord) => void;
  onMatch?: (match: MatchRecord) => void;
  onGAGeneration?: (record: GAGenerationRecord) => void;
  onPSOIteration?: (record: PSOIterationRecord) => void;
  onAdaptationSnapshot?: (snapshot: AdaptationEpochSnapshot) => void;
  onVisualBattle?: (battle: BattleResult, label: string) => void;
  onCheckpoint?: (checkpoint: ExperimentCheckpoint) => void;
}

export interface ExperimentRunOutput {
  record: ExperimentRecord;
  matches: MatchRecord[];
  battles: YearBattleRecord[];
  gaGenerations: GAGenerationRecord[];
  psoIterations: PSOIterationRecord[];
  adaptationSnapshots: AdaptationEpochSnapshot[];
  checkpoint?: ExperimentCheckpoint;
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function createInitialControllerState(
  controllerId: ControllerConfigId,
  branchId: AdaptationBranchId,
  config: ExperimentConfig
): ControllerRunState {
  const meta = CONTROLLER_META[controllerId];
  return {
    controllerId,
    branchId,
    trainingHistory: [],
    intelligence: initialPolicy(config.difficulty, meta.gaEnabled ? 'progression' : 'baseline'),
    sharedTactics: recoverSharedTacticalMemory(undefined),
    previousFormationsByYear: {},
    nextRngCounter: 1,
  };
}

function cloneControllerState(state: ControllerRunState, branchId: AdaptationBranchId): ControllerRunState {
  return {
    controllerId: state.controllerId,
    branchId,
    trainingHistory: state.trainingHistory.map((log) => ({
      ...log,
      playerFormation: cloneFormation(log.playerFormation),
      aiFormation: cloneFormation(log.aiFormation),
      playerWeights: clonePSOProfile(log.playerWeights),
      aiWeights: clonePSOProfile(log.aiWeights),
    })),
    intelligence: structuredClone(state.intelligence),
    sharedTactics: recoverSharedTacticalMemory(state.sharedTactics),
    previousFormationsByYear: Object.fromEntries(
      Object.entries(state.previousFormationsByYear).map(([k, v]) => [k, cloneFormation(v)])
    ),
    frozenPolicyByYear: state.frozenPolicyByYear ? structuredClone(state.frozenPolicyByYear) : undefined,
    nextRngCounter: state.nextRngCounter,
  };
}

function resolveControllersForBattle(
  controllerId: ControllerConfigId,
  config: ExperimentConfig
): CombatControllers {
  const meta = CONTROLLER_META[controllerId];
  return {
    player: config.opponentController,
    ai: meta.psoEnabled ? 'advanced' : 'basic',
  };
}

function resolveMatchScoreCode(aiWins: number, playerWins: number): MatchScoreCode {
  const key = `${aiWins}-${playerWins}`;
  if (key === '3-0' || key === '3-1' || key === '3-2' || key === '2-3' || key === '1-3' || key === '0-3') {
    return key;
  }
  return aiWins > playerWins ? '3-2' : '2-3';
}

function toYearLog(
  battle: YearBattleRecord,
  result: BattleResult
): YearLog {
  return {
    battleId: battle.id,
    combatPolicy: result.combatPolicy,
    epoch: battle.epoch,
    year: battle.year,
    playerFaction: 'magic',
    recordedAt: Date.now(),
    budget: {
      armyCapacity: battle.armySizeCondition ?? getSpaceCapForYear(battle.year),
      playerValor: battle.playerValorBudget,
      aiChips: battle.aiValorBudget,
    },
    activeSynergies: battle.activeSynergies,
    telemetry: result.telemetry && {
      teams: result.telemetry.teams,
      tactical: result.telemetry.tactical,
      enteredSuddenDeath: result.telemetry.enteredSuddenDeath,
    },
    playerFormation: cloneFormation(battle.playerFormation),
    aiFormation: cloneFormation(battle.aiFormation),
    playerWeights: clonePSOProfile(battle.playerWeights),
    aiWeights: clonePSOProfile(battle.aiWeights),
    winner: battle.winner,
    seed: battle.seed,
    durationMs: battle.durationMs,
    playerRemainingHpPct: battle.playerRemainingHpPct,
    aiRemainingHpPct: battle.aiRemainingHpPct,
    playerSurvivors: battle.playerSurvivors,
    aiSurvivors: battle.aiSurvivors,
    rulesVersion: COMBAT_RULES_VERSION,
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
  };
}

export class ExperimentRunnerController {
  private paused = false;
  private stopped = false;

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  stop(): void {
    this.stopped = true;
    this.paused = false;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isStopped(): boolean {
    return this.stopped;
  }

  async waitIfPaused(onPausedTick?: () => void): Promise<boolean> {
    while (this.paused && !this.stopped) {
      onPausedTick?.();
      await new Promise((r) => window.setTimeout(r, 80));
    }
    return !this.stopped;
  }

  async run(
    config: ExperimentConfig,
    customStrategies: readonly CustomOpponentStrategy[],
    callbacks: RunnerCallbacks = {},
    resumeCheckpoint?: ExperimentCheckpoint
  ): Promise<ExperimentRunOutput> {
    this.paused = false;
    this.stopped = false;

    const startTime = performance.now();
    const priorElapsed = resumeCheckpoint?.liveStats.elapsedMs ?? 0;

    const matches: MatchRecord[] = [];
    const battles: YearBattleRecord[] = [];
    const gaGenerations: GAGenerationRecord[] = [];
    const psoIterations: PSOIterationRecord[] = [];
    const adaptationSnapshots: AdaptationEpochSnapshot[] = [];

    const controllerStates: Record<ControllerConfigId, ControllerRunState> = resumeCheckpoint
      ? (structuredClone(resumeCheckpoint.controllerStates) as Record<ControllerConfigId, ControllerRunState>)
      : ({
          rule_based: createInitialControllerState('rule_based', 'adaptive', config),
          ga_only: createInitialControllerState('ga_only', 'adaptive', config),
          pso_only: createInitialControllerState('pso_only', 'adaptive', config),
          ga_pso: createInitialControllerState('ga_pso', 'adaptive', config),
        } as Record<ControllerConfigId, ControllerRunState>);

    const branchStates: Record<string, { frozen?: ControllerRunState; previous_history?: ControllerRunState }> =
      resumeCheckpoint?.branchStates ? structuredClone(resumeCheckpoint.branchStates) : {};

    const stats: LiveRunnerStats = resumeCheckpoint
      ? { ...resumeCheckpoint.liveStats, status: 'running' }
      : {
          status: 'running',
          activeExperimentId: config.id,
          activeExperimentName: config.name,
          currentRun: 1,
          totalRuns: config.independentRuns,
          currentEpoch: 1,
          totalEpochs: config.epochsPerRun,
          currentYear: 1,
          currentController: config.controllers[0] ?? null,
          completedRuns: 0,
          completedEpochs: 0,
          completedMatches: 0,
          completedYearBattles: 0,
          gaTrainingSimulations: 0,
          psoTrainingSimulations: 0,
          validationSimulations: 0,
          observationSimulations: 0,
          evaluationSimulations: 0,
          failedSimulations: 0,
          totalSimulatedBattles: 0,
          elapsedMs: 0,
          estimatedRemainingMs: null,
          simulationsPerSecond: 0,
        };

    const totalWorkEpochs = config.independentRuns * config.epochsPerRun;
    const updatePerf = () => {
      const elapsed = priorElapsed + (performance.now() - startTime);
      stats.elapsedMs = Math.round(elapsed);
      stats.simulationsPerSecond = elapsed > 10 ? (stats.totalSimulatedBattles * 1000) / elapsed : 0;
      const doneFraction = totalWorkEpochs > 0 ? stats.completedEpochs / totalWorkEpochs : 0;
      stats.estimatedRemainingMs =
        doneFraction > 0.01 ? Math.round((elapsed / doneFraction) * (1 - doneFraction)) : null;
      callbacks.onStats?.({ ...stats });
    };

    const executeSingleYearBattle = (params: {
      runIndex: number;
      epoch: number;
      year: number;
      evalIndex: number;
      state: ControllerRunState;
      epochLogs: YearLog[];
      strategyId: OpponentStrategyId;
      battleKind: YearBattleRecord['battleKind'];
      spaceCap: number;
      playerValorBudget: number;
      aiValorBudget: number;
      allowUpgrades: boolean;
      seed: number;
      freezePolicy?: boolean;
      armySizeCondition?: number;
    }): { battle: YearBattleRecord; result: BattleResult; yearLog: YearLog } => {
      const {
        runIndex, epoch, year, evalIndex, state, epochLogs, strategyId, battleKind,
        spaceCap, playerValorBudget, aiValorBudget, allowUpgrades, seed, freezePolicy, armySizeCondition,
      } = params;
      const meta = CONTROLLER_META[state.controllerId];
      const prepStart = performance.now();

      const playerFormation = generateOpponentFormation({
        strategyId,
        year,
        spaceCap,
        valorCap: playerValorBudget,
        variantSeed: seed + epoch * 31 + year * 7,
        team: 'player',
        allowUpgrades,
        customStrategies,
      });

      const isOverclock = year === 5;
      const tacticalMem = recoverSharedTacticalMemory(state.sharedTactics);
      let activeWeights: ClassPSOProfile = meta.psoEnabled
        ? clonePSOProfile(tacticalMem.incumbent)
        : getDefaultPSOProfile();

      const controllers = resolveControllersForBattle(state.controllerId, config);
      const defaultWeights = getDefaultPSOProfile();

      let aiFormation: PlacedUnit[] = [];
      let gaBattlesConsumed = 0;
      let gaExecutionMs = 0;
      let gaGenerationsCount = 0;
      let gaAcceptedChange = false;
      let gaBudget = state.controllerId === 'ga_only' ? config.budget.gaOnlyGa : config.budget.gaPsoGa;

      if (freezePolicy && state.frozenPolicyByYear?.[year]) {
        const frozenEntry = state.frozenPolicyByYear[year];
        aiFormation = cloneFormation(frozenEntry.formation);
        activeWeights = clonePSOProfile(frozenEntry.weights);
      } else {
        const gaStart = performance.now();
        if (meta.gaEnabled) {
          const strategy = applyGAPolicy(state.intelligence, state.trainingHistory);
          const gaTraces: GAResearchGenerationTrace[] = [];
          const gaResult = runGeneticAlgorithm({
            ...strategy,
            controllers,
            aiWeights: activeWeights,
            fixedOpponentWeights: defaultWeights,
            epoch,
            year,
            spaceCap,
            difficulty: config.difficulty,
            currentEpochLogs: epochLogs,
            valorCap: aiValorBudget,
            opponentValorCap: playerValorBudget,
            seed: seed + 1009,
            deterministicSearch: config.gaParams.deterministicSearch,
            maxBattles: gaBudget,
            researchOverrides: {
              populationSize: config.gaParams.populationSizeOverride,
              generations: config.gaParams.generationsOverride,
              mutationRate: config.gaParams.mutationRate,
              crossoverRate: config.gaParams.crossoverRate,
            },
            researchTrace: {
              onGeneration: (tr) => gaTraces.push(tr),
            },
          });
          aiFormation = cloneFormation(gaResult.formation);
          gaBattlesConsumed = gaResult.battlesSimulated;
          gaExecutionMs = performance.now() - gaStart;
          gaGenerationsCount = gaTraces.length;
          gaAcceptedChange =
            JSON.stringify(aiFormation) !== JSON.stringify(state.previousFormationsByYear[year] ?? []);
          stats.gaTrainingSimulations += gaBattlesConsumed;
          stats.totalSimulatedBattles += gaBattlesConsumed;

          for (const tr of gaTraces) {
            const genRec: GAGenerationRecord = {
              id: `${config.id}_ga_r${runIndex}_e${epoch}_y${year}_${state.controllerId}_${state.branchId}_g${tr.generation}`,
              experimentId: config.id,
              runIndex,
              epoch,
              year,
              controllerId: state.controllerId,
              branchId: state.branchId,
              generation: tr.generation,
              populationSize: tr.populationSize,
              bestFitness: tr.bestFitness,
              meanFitness: tr.meanFitness,
              worstFitness: tr.worstFitness,
              fitnessStdDev: tr.fitnessStdDev,
              mutationRate: tr.mutationRate,
              crossoverRate: tr.crossoverRate,
              selectionMethod: tr.selectionMethod,
              compositionDiversity: tr.compositionDiversity,
              formationDiversity: tr.formationDiversity,
              candidateEvaluations: tr.candidateEvaluations,
              repairedFormations: tr.repairedFormations,
              rejectedFormations: tr.rejectedFormations,
              incumbentFitness: null,
              challengerFitness: tr.bestFitness,
              validationStatus:
                tr.generation === gaTraces[gaTraces.length - 1]?.generation
                  ? gaAcceptedChange ? 'accepted' : 'retained'
                  : 'not_run',
              acceptedFormationChange: gaAcceptedChange,
              executionMs: tr.executionMs,
              battlesSimulated: tr.battlesSimulated,
              topCandidates: tr.topCandidates.map((cand, idx) => ({
                id: `cand_${idx}`,
                classes: cand.units.map((u) => u.classId),
                tiers: cand.units.map((u) => u.tier),
                hexes: cand.units.map((u) => ({ q: u.q, r: u.r })),
                units: cloneFormation(cand.units),
                resourceCost: getInvestedValor(cand.units),
                activatedSynergies: computeTeamSynergyRanks(cand.units),
                fitness: cand.fitness,
                winRate: cand.winRate,
                source: cand.source,
              })),
            };
            gaGenerations.push(genRec);
            callbacks.onGAGeneration?.(genRec);
          }
        } else {
          // Rule-Based or PSO-Only: deterministic formation without GA search
          const detRng = new SeededRNG(seed + year * 41 + 17);
          aiFormation = synergyFormation(spaceCap, aiValorBudget, detRng, (year + epoch) % 5);
          gaExecutionMs = performance.now() - gaStart;
        }

        state.previousFormationsByYear[year] = cloneFormation(aiFormation);
      }

      let psoBattlesConsumed = 0;
      let validationBattlesConsumed = 0;
      let psoExecutionMs = 0;
      let validationMs = 0;
      let psoIterationsCount = 0;
      let psoAcceptedUpdate = false;

      if (!freezePolicy && meta.psoEnabled) {
        const psoBudget = state.controllerId === 'pso_only' ? config.budget.psoOnlyPso : config.budget.gaPsoPso;
        const psoTraces: PSOResearchIterationTrace[] = [];
        const psoStart = performance.now();
        const application = { enabled: true, applyTo: { player: false, ai: true } };
        const psoResult = runSharedPSO({
          playerFormation,
          aiFormation,
          isOverclock,
          seed: seed + 313,
          difficulty: config.difficulty,
          epoch,
          year,
          application,
          memory: tacticalMem,
          history: [...state.trainingHistory, ...epochLogs].slice(-24),
          historicalLearning: true,
          deterministicSearch: config.psoParams.deterministicSearch,
          maxBattles: psoBudget + config.budget.validationReserve,
          persistentBudgetMs: 250,
          researchOverrides: {
            swarmSize: config.psoParams.swarmSizeOverride,
            iterations: config.psoParams.iterationsOverride,
            inertiaStart: config.psoParams.inertiaStart,
            inertiaEnd: config.psoParams.inertiaEnd,
            cognitiveCoeff: config.psoParams.cognitiveCoeff,
            socialCoeff: config.psoParams.socialCoeff,
          },
          researchTrace: {
            onIteration: (tr) => psoTraces.push(tr),
          },
        });
        psoExecutionMs = performance.now() - psoStart;
        validationMs = psoResult.shared.validationMs;
        validationBattlesConsumed =
          (psoResult.shared.matchValidation?.battles ?? 0) +
          (psoResult.shared.persistentValidation?.battles ?? 0);
        psoBattlesConsumed = Math.max(0, psoResult.battlesSimulated - validationBattlesConsumed);
        psoIterationsCount = psoTraces.length;
        psoAcceptedUpdate = tacticalProfileIdentity(psoResult.sharedProfile) !== tacticalProfileIdentity(tacticalMem.incumbent);

        activeWeights = clonePSOProfile(psoResult.sharedProfile);
        state.sharedTactics = psoResult.sharedMemory;

        stats.psoTrainingSimulations += psoBattlesConsumed;
        stats.validationSimulations += validationBattlesConsumed;
        stats.totalSimulatedBattles += psoResult.battlesSimulated;

        for (const tr of psoTraces) {
          const iterRec: PSOIterationRecord = {
            id: `${config.id}_pso_r${runIndex}_e${epoch}_y${year}_${state.controllerId}_${state.branchId}_i${tr.iteration}`,
            experimentId: config.id,
            runIndex,
            epoch,
            year,
            controllerId: state.controllerId,
            branchId: state.branchId,
            iteration: tr.iteration,
            swarmSize: tr.swarmSize,
            inertiaWeight: tr.inertiaWeight,
            cognitiveCoeff: tr.cognitiveCoeff,
            socialCoeff: tr.socialCoeff,
            globalBestFitness: tr.globalBestFitness,
            meanSwarmFitness: tr.meanSwarmFitness,
            swarmDiversity: tr.swarmDiversity,
            activeClasses: tr.activeClasses,
            parameterKeys: [],
            bestProfile: clonePSOProfile(tr.bestProfile),
            previousProfile: clonePSOProfile(tr.previousProfile),
            particles: tr.particles,
            validationStatus:
              tr.iteration === psoTraces[psoTraces.length - 1]?.iteration
                ? (psoResult.shared.matchValidation?.status ?? 'not_run')
                : 'not_run',
            acceptedUpdate: psoAcceptedUpdate,
            executionMs: tr.executionMs,
            battlesSimulated: tr.battlesSimulated,
          };
          psoIterations.push(iterRec);
          callbacks.onPSOIteration?.(iterRec);
        }
      }

      const preparationMs = performance.now() - prepStart;
      const battleInputs = sharedBattleInputs(activeWeights, {
        enabled: meta.psoEnabled,
        applyTo: { player: false, ai: true },
      });

      const simStart = performance.now();
      const recordFull = config.executionMode === 'visual' || config.loggingLevel === 'FULL_TRACE';
      const result = runBattleSimulation({
        playerFormation,
        aiFormation,
        playerWeights: defaultWeights,
        aiWeights: battleInputs.aiWeights,
        controllers,
        seed,
        isOverclock,
        recordSnapshots: recordFull,
        recordLogs: recordFull,
        recordTelemetry: config.loggingLevel !== 'SUMMARY',
        recordResearch: config.loggingLevel === 'DETAILED' || config.loggingLevel === 'FULL_TRACE',
        playerFaction: 'magic',
      });
      const combatSimulationMs = performance.now() - simStart;

      stats.totalSimulatedBattles += 1;
      stats.completedYearBattles += 1;
      if (battleKind === 'observation') stats.observationSimulations += 1;
      else stats.evaluationSimulations += 1;

      const battleId = `${config.id}_r${runIndex}_e${epoch}_y${year}_k${evalIndex}_${state.controllerId}_${state.branchId}`;
      const battle: YearBattleRecord = {
        id: battleId,
        experimentId: config.id,
        runIndex,
        epoch,
        year,
        evalIndex,
        controllerId: state.controllerId,
        branchId: state.branchId,
        opponentStrategyId: strategyId,
        battleKind,
        armySizeCondition,
        seed,
        controllers,
        playerFormation,
        aiFormation,
        playerWeights: defaultWeights,
        aiWeights: clonePSOProfile(battleInputs.aiWeights),
        activeSynergies: {
          player: computeTeamSynergyRanks(playerFormation),
          ai: computeTeamSynergyRanks(aiFormation),
        },
        winner: result.winner,
        aiWon: result.winner === 'ai',
        ticks: result.ticks,
        durationMs: result.durationMs,
        enteredSuddenDeath: result.telemetry?.enteredSuddenDeath ?? result.durationMs > 30000,
        playerRemainingHpPct: result.playerRemainingHpPct,
        aiRemainingHpPct: result.aiRemainingHpPct,
        playerSurvivors: result.playerSurvivors,
        aiSurvivors: result.aiSurvivors,
        playerTotalDamage: result.playerTotalDamage,
        aiTotalDamage: result.aiTotalDamage,
        playerValorBudget,
        aiValorBudget,
        aiValorSpent: getInvestedValor(aiFormation),
        gaBattlesConsumed,
        psoBattlesConsumed,
        validationBattlesConsumed,
        gaExecutionMs,
        psoExecutionMs,
        validationMs,
        formationSelectionMs: gaExecutionMs,
        preparationMs,
        combatSimulationMs,
        telemetry: config.loggingLevel !== 'SUMMARY' ? result.telemetry : undefined,
        fullTraceResult: config.loggingLevel === 'FULL_TRACE' || config.executionMode === 'visual' ? result : undefined,
        gaGenerationsCount,
        psoIterationsCount,
        gaAcceptedChange,
        psoAcceptedUpdate,
        memoryAfter: {
          intelligenceRevision: state.intelligence.revision,
          tacticalRevision: state.sharedTactics.revision,
        },
      };

      const yearLog = toYearLog(battle, result);
      battles.push(battle);
      callbacks.onBattle?.(battle);
      if (config.executionMode === 'visual') {
        callbacks.onVisualBattle?.(
          result,
          `${CONTROLLER_META[state.controllerId].shortLabel} · Run ${runIndex} · E${epoch} Y${year}`
        );
      }

      return { battle, result, yearLog };
    };

    const runBo5Match = async (
      runIndex: number,
      epoch: number,
      state: ControllerRunState,
      strategyId: OpponentStrategyId,
      freezePolicy = false
    ): Promise<MatchRecord> => {
      let playerWins = 0;
      let aiWins = 0;
      let playerValor = 0;
      let aiValor = 0;
      const yearResults: (Team | null)[] = [null, null, null, null, null];
      const yearBattleIds: (string | null)[] = [null, null, null, null, null];
      const epochLogs: YearLog[] = [];
      let totalGaBattles = 0;
      let totalPsoBattles = 0;
      let totalValidationBattles = 0;
      let totalPreparationMs = 0;
      let totalCombatMs = 0;
      let totalGaMs = 0;
      let totalPsoMs = 0;

      for (let year = 1; year <= 5; year++) {
        if (!(await this.waitIfPaused(updatePerf))) break;
        stats.currentYear = year;
        const spaceCap = getSpaceCapForYear(year);
        const seed = config.baseSeed + runIndex * 100_000 + epoch * 1000 + year * 77;
        const { battle, yearLog } = executeSingleYearBattle({
          runIndex,
          epoch,
          year,
          evalIndex: 0,
          state,
          epochLogs,
          strategyId,
          battleKind: 'gameplay',
          spaceCap,
          playerValorBudget: playerValor,
          aiValorBudget: aiValor,
          allowUpgrades: true,
          seed,
          freezePolicy,
        });

        epochLogs.push(yearLog);
        yearResults[year - 1] = battle.winner;
        yearBattleIds[year - 1] = battle.id;

        if (battle.aiWon) aiWins++;
        else playerWins++;

        playerValor += getBattleValorReward(year, !battle.aiWon);
        aiValor += getBattleValorReward(year, battle.aiWon);

        totalGaBattles += battle.gaBattlesConsumed;
        totalPsoBattles += battle.psoBattlesConsumed;
        totalValidationBattles += battle.validationBattlesConsumed;
        totalPreparationMs += battle.preparationMs;
        totalCombatMs += battle.combatSimulationMs;
        totalGaMs += battle.gaExecutionMs;
        totalPsoMs += battle.psoExecutionMs;

        updatePerf();
        await yieldToMain();

        if (playerWins >= 3 || aiWins >= 3) break;
      }

      if (!freezePolicy) {
        if (CONTROLLER_META[state.controllerId].gaEnabled && epochLogs.length > 0) {
          const update: IntelligenceUpdate = evaluateEpochIntelligence({
            tacticalProfile: state.sharedTactics.incumbent,
            history: state.trainingHistory,
            epochLogs,
            sourceEpoch: epoch,
            incumbent: state.intelligence,
            difficulty: config.difficulty,
            now: Date.now(),
            budgetMs: 250,
            maxBattles: Math.max(12, config.budget.validationReserve),
            deterministicSearch: config.gaParams.deterministicSearch,
          });
          if (update.decision.status === 'accepted') {
            state.intelligence = update.policy;
          }
          stats.validationSimulations += update.decision.simulations;
          stats.totalSimulatedBattles += update.decision.simulations;
        }
        state.trainingHistory = uniqueBattleRecords([...state.trainingHistory, ...epochLogs]).slice(-80);
      }

      const matchWinner: Team = aiWins >= playerWins ? 'ai' : 'player';
      const match: MatchRecord = {
        id: `${config.id}_m_r${runIndex}_e${epoch}_${state.controllerId}_${state.branchId}`,
        experimentId: config.id,
        runIndex,
        epoch,
        controllerId: state.controllerId,
        branchId: state.branchId,
        opponentStrategyId: strategyId,
        complete: !this.stopped,
        aiWins,
        playerWins,
        winner: matchWinner,
        aiWonMatch: matchWinner === 'ai',
        scoreCode: resolveMatchScoreCode(aiWins, playerWins),
        yearsPlayed: yearResults.filter(Boolean).length,
        yearResults,
        yearBattleIds,
        totalGaBattles,
        totalPsoBattles,
        totalValidationBattles,
        totalPreparationMs,
        totalCombatMs,
        totalGaMs,
        totalPsoMs,
        createdAt: Date.now(),
      };
      matches.push(match);
      stats.completedMatches += 1;
      callbacks.onMatch?.(match);
      return match;
    };

    const startRun = resumeCheckpoint ? resumeCheckpoint.runIndex : 1;
    const startEpoch = resumeCheckpoint ? resumeCheckpoint.epochIndex : 1;

    for (let runIndex = startRun; runIndex <= config.independentRuns; runIndex++) {
      if (this.stopped) break;
      stats.currentRun = runIndex;

      if (runIndex > startRun) {
        for (const cid of config.controllers) {
          controllerStates[cid] = createInitialControllerState(cid, 'adaptive', config);
          delete branchStates[`${runIndex}_${cid}`];
        }
      }

      let prevBlockIndex = -1;
      const initialEpochForRun = runIndex === startRun ? startEpoch : 1;

      for (let epoch = initialEpochForRun; epoch <= config.epochsPerRun; epoch++) {
        if (!(await this.waitIfPaused(updatePerf))) break;
        stats.currentEpoch = epoch;

        const scheduled =
          config.experimentType === 'B_adaptive' || config.experimentType === 'pilot'
            ? resolveScheduledStrategy(epoch, config.opponentStrategy, config.switchingSchedule)
            : { strategyId: config.opponentStrategy, blockIndex: 0 };

        const isSwitchPoint =
          (config.experimentType === 'B_adaptive' || config.experimentType === 'pilot') &&
          epoch > 1 &&
          prevBlockIndex !== -1 &&
          scheduled.blockIndex !== prevBlockIndex;
        const isImmediatePostSwitch =
          (config.experimentType === 'B_adaptive' || config.experimentType === 'pilot') &&
          epoch > 1 &&
          scheduled.blockIndex > 0 &&
          epoch === config.switchingSchedule[scheduled.blockIndex]?.startEpoch;

        for (const cid of config.controllers) {
          if (!(await this.waitIfPaused(updatePerf))) break;
          stats.currentController = cid;
          const adaptiveState = controllerStates[cid];

          if (config.experimentType === 'C_year_specific') {
            for (const year of config.yearConditions) {
              if (!(await this.waitIfPaused(updatePerf))) break;
              stats.currentYear = year;
              const spaceCap = getSpaceCapForYear(year);
              const valorCap = (year - 1) * 2;
              const obsSeed = config.baseSeed + runIndex * 100_000 + epoch * 1000 + year * 31;
              const { yearLog } = executeSingleYearBattle({
                runIndex,
                epoch,
                year,
                evalIndex: 0,
                state: adaptiveState,
                epochLogs: [],
                strategyId: scheduled.strategyId,
                battleKind: 'observation',
                spaceCap,
                playerValorBudget: valorCap,
                aiValorBudget: valorCap,
                allowUpgrades: true,
                seed: obsSeed,
              });
              adaptiveState.trainingHistory = [...adaptiveState.trainingHistory, yearLog].slice(-80);
              for (let ev = 1; ev <= config.evaluationMatchesPerEpoch; ev++) {
                if (!(await this.waitIfPaused(updatePerf))) break;
                executeSingleYearBattle({
                  runIndex,
                  epoch,
                  year,
                  evalIndex: ev,
                  state: adaptiveState,
                  epochLogs: [],
                  strategyId: scheduled.strategyId,
                  battleKind: 'heldout_eval',
                  spaceCap,
                  playerValorBudget: valorCap,
                  aiValorBudget: valorCap,
                  allowUpgrades: true,
                  seed: obsSeed + ev * 193,
                });
                updatePerf();
                await yieldToMain();
              }
            }
          } else if (config.experimentType === 'D_scalability') {
            for (const armySize of config.scalabilityArmySizes) {
              if (!(await this.waitIfPaused(updatePerf))) break;
              stats.currentYear = 5;
              const seed = config.baseSeed + runIndex * 100_000 + epoch * 1000 + armySize * 53;
              executeSingleYearBattle({
                runIndex,
                epoch,
                year: 5,
                evalIndex: armySize,
                state: adaptiveState,
                epochLogs: [],
                strategyId: scheduled.strategyId,
                battleKind: 'scalability',
                spaceCap: armySize,
                playerValorBudget: 0,
                aiValorBudget: 0,
                allowUpgrades: false,
                seed,
                armySizeCondition: armySize,
              });
              updatePerf();
              await yieldToMain();
            }
          } else {
            // Best-of-5 campaign match (A_competitive, B_adaptive, pilot, custom)
            if ((config.experimentType === 'B_adaptive' || config.experimentType === 'pilot') && isSwitchPoint) {
              const key = `${runIndex}_${cid}`;
              const frozenState = cloneControllerState(adaptiveState, 'frozen');
              frozenState.frozenPolicyByYear = {};
              for (let y = 1; y <= 5; y++) {
                const form = adaptiveState.previousFormationsByYear[y];
                if (form) {
                  frozenState.frozenPolicyByYear[y] = {
                    formation: cloneFormation(form),
                    weights: clonePSOProfile(adaptiveState.sharedTactics.incumbent),
                    intelligence: structuredClone(adaptiveState.intelligence),
                    sharedTactics: recoverSharedTacticalMemory(adaptiveState.sharedTactics),
                  };
                }
              }
              branchStates[key] = {
                frozen: frozenState,
                previous_history: cloneControllerState(adaptiveState, 'previous_history'),
              };
            }

            const adaptiveMatch = await runBo5Match(runIndex, epoch, adaptiveState, scheduled.strategyId, false);

            if (config.experimentType === 'B_adaptive' || config.experimentType === 'pilot') {
              const key = `${runIndex}_${cid}`;
              const bSet = branchStates[key];
              let frozenWinRate = adaptiveMatch.aiWonMatch ? 1 : 0;
              let prevHistoryWinRate = adaptiveMatch.aiWonMatch ? 1 : 0;
              let frozenBattles = adaptiveMatch.yearsPlayed;
              let prevBattles = adaptiveMatch.yearsPlayed;

              if (bSet?.frozen) {
                const fMatch = await runBo5Match(runIndex, epoch, bSet.frozen, scheduled.strategyId, true);
                frozenWinRate = fMatch.aiWonMatch ? 1 : 0;
                frozenBattles = fMatch.yearsPlayed;
              }
              if (bSet?.previous_history) {
                const savedHistory = bSet.previous_history.trainingHistory;
                const pMatch = await runBo5Match(runIndex, epoch, bSet.previous_history, scheduled.strategyId, false);
                // Keep previous_history locked to pre-switch observations
                bSet.previous_history.trainingHistory = savedHistory;
                prevHistoryWinRate = pMatch.aiWonMatch ? 1 : 0;
                prevBattles = pMatch.yearsPlayed;
              }

              const snap: AdaptationEpochSnapshot = {
                id: `${config.id}_ad_r${runIndex}_e${epoch}_${cid}`,
                experimentId: config.id,
                runIndex,
                epoch,
                controllerId: cid,
                opponentStrategyId: scheduled.strategyId,
                switchBlockIndex: scheduled.blockIndex,
                isSwitchPoint,
                isImmediatePostSwitch,
                adaptiveWinRate: adaptiveMatch.aiWonMatch ? 1 : 0,
                frozenWinRate,
                previousHistoryWinRate: prevHistoryWinRate,
                adaptiveBattles: adaptiveMatch.yearsPlayed,
                frozenBattles,
                previousHistoryBattles: prevBattles,
                previousAiFormation: adaptiveState.previousFormationsByYear[1] ?? [],
                updatedAiFormation: adaptiveState.previousFormationsByYear[adaptiveMatch.yearsPlayed] ?? [],
                observedOpponentFormation: [],
                previousTacticalWeights: getDefaultPSOProfile(),
                updatedTacticalWeights: clonePSOProfile(adaptiveState.sharedTactics.incumbent),
                matchId: adaptiveMatch.id,
              };
              adaptationSnapshots.push(snap);
              callbacks.onAdaptationSnapshot?.(snap);
            }
          }
        }

        prevBlockIndex = scheduled.blockIndex;
        stats.completedEpochs += 1;
        updatePerf();
      }

      if (!this.stopped) {
        stats.completedRuns += 1;
        if (runIndex % Math.max(1, config.checkpointFrequencyRuns) === 0) {
          callbacks.onCheckpoint?.({
            experimentId: config.id,
            updatedAt: Date.now(),
            runIndex: runIndex + 1,
            epochIndex: 1,
            controllerStates,
            branchStates,
            liveStats: { ...stats },
          });
        }
      }
    }

    stats.status = this.stopped ? 'stopped' : 'completed';
    stats.currentController = null;
    updatePerf();

    const record: ExperimentRecord = {
      id: config.id,
      config,
      status: this.stopped ? 'stopped' : 'completed',
      createdAt: config.createdAt,
      startedAt: Date.now() - stats.elapsedMs,
      completedAt: Date.now(),
      engineVersion: COMBAT_RULES_VERSION,
      battlefieldVersion: BATTLEFIELD_CONFIG.version,
      tacticalPolicyVersion: TACTICAL_POLICY_VERSION,
      systemInfo: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
        hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4,
        executionMode: config.executionMode,
        backend: `${BENCHMARK_VERSION} · ${FITNESS_VERSION} · search-v${SEARCH_VERSION}`,
      },
      stats: { ...stats },
    };

    const checkpoint: ExperimentCheckpoint | undefined = this.stopped
      ? {
          experimentId: config.id,
          updatedAt: Date.now(),
          runIndex: stats.currentRun,
          epochIndex: stats.currentEpoch,
          controllerStates,
          branchStates,
          liveStats: { ...stats },
        }
      : undefined;

    return {
      record,
      matches,
      battles,
      gaGenerations,
      psoIterations,
      adaptationSnapshots,
      checkpoint,
    };
  }
}
