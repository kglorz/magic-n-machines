import {
  COMBAT_RULES_VERSION,
  computeTeamSynergyRanks,
  getDefaultPSOProfile,
  clonePSOProfile,
} from '../../game/engine/classes';
import { TACTICAL_POLICY_VERSION } from '../../game/engine/combat/controllerPolicy';
import { getInvestedValor, cloneFormation, getSpaceCapForYear } from '../../game/engine/economy';
import { BATTLEFIELD_CONFIG } from '../../game/engine/hex';
import { runBattleSimulation } from '../../game/engine/simulator';
import type { BattleResult, YearLog } from '../../game/engine/types';
import {
  CONTROLLER_META,
  type ControllerRunState,
  type CustomOpponentStrategy,
  type ExperimentConfig,
  type ExperimentRecord,
  type ExperimentCheckpoint,
  type LiveRunnerStats,
  type YearBattleRecord,
  type MatchRecord,
  type MatchScoreCode,
} from '../core/types';
import { assertArmy, freeze, manifest, seedFor, fixedArmy, protocol } from '../core/protocol';
import { validateExperimentConfig } from '../core/presets';
import { generateOpponentFormation } from '../opponents/strategies';
import { checkpointProgress, type RunnerProgress } from './progress';
import pilotTransition from './pilotTransition.json';
import { prepare, type Evidence } from './prepare';

export interface Rows extends Evidence {
  matches: MatchRecord[];
  battles: YearBattleRecord[];
}
export interface Part extends Rows {
  record: ExperimentRecord;
  checkpoint: ExperimentCheckpoint;
}
export interface RunnerCallbacks {
  onProgress?: (progress: RunnerProgress) => void;
  onStats?: (stats: LiveRunnerStats) => void;
  commit?: (part: Part) => Promise<void>;
  onCheckpoint?: (checkpoint: ExperimentCheckpoint) => void;
}
export function emptyStats(config: ExperimentConfig): LiveRunnerStats {
  return {
    status: 'idle',
    activeExperimentId: config.id,
    activeExperimentName: config.name,
    currentRun: 0,
    totalRuns: config.independentRuns,
    currentEpoch: 0,
    totalEpochs: config.epochsPerRun,
    currentYear: 1,
    currentController: null,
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
}

function toYearLog(battle: YearBattleRecord, result: BattleResult): YearLog {
  return {
    battleId: battle.id,
    combatPolicy: result.combatPolicy,
    epoch: battle.epoch,
    year: battle.year,
    playerFaction: 'magic',
    recordedAt: battle.epoch * 10 + battle.year,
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

export function score(winners: string[]): MatchScoreCode | undefined {
  let a = 0,
    p = 0;
  for (const w of winners) {
    if (a === 3 || p === 3 || !['ai', 'player'].includes(w)) throw Error('Illegal progression');
    if (w === 'ai') a++;
    else p++;
  }
  if (a === 3 || p === 3) return (a + '-' + p) as MatchScoreCode;
}
const fresh = (): ControllerRunState => ({ history: [], deployed: {}, memory: {} });
const yieldTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
export class ExperimentRunnerController {
  private running = false;
  private paused = false;
  private stopped = false;
  pause() {
    this.paused = true;
  }
  resume() {
    this.paused = false;
  }
  stop() {
    this.stopped = true;
    this.resume();
  }
  isPaused() {
    return this.paused;
  }
  isStopped() {
    return this.stopped;
  }
  async run(
    input: ExperimentConfig,
    custom: readonly CustomOpponentStrategy[] = [],
    cb: RunnerCallbacks = {},
    resume?: ExperimentCheckpoint,
  ) {
    if (this.running) throw Error('Already running');
    const errors = validateExperimentConfig(input, [...custom]);
    if (errors.length) throw Error(errors.join(' '));
    const current = manifest(input, [...custom]);
    const m = resume ? freeze(structuredClone(resume.manifest)) : current,
      c = m.config;
    // Allow only the audited pilot's exact runtime transition. Preserve its creation
    // manifest and stamp each new partition with the actual execution source.
    const compatiblePilot =
      c.classification === 'pilot' &&
      m.source.runtime === pilotTransition.from &&
      current.source.runtime === pilotTransition.to;
    const compatibleV3 = pilotTransition.v3.some(({ from, to }) =>
      from === m.source.runtime && to === current.source.runtime);
    if (
      resume &&
      ((current.source.runtime !== m.source.runtime && !compatiblePilot && !compatibleV3) ||
        JSON.stringify({ ...current, source: m.source }) !== JSON.stringify(m))
    )
      throw Error('Runtime source or protocol mismatch');
    if (
      resume &&
      (resume.experimentId !== c.id ||
        !Number.isInteger(resume.cursor) ||
        resume.cursor < 1 ||
        resume.cursor !== resume.liveStats.completedEpochs ||
        resume.cursor !== c.epochsPerRun * (resume.runIndex - 1) + resume.epochIndex ||
        resume.cursor >= c.epochsPerRun * c.independentRuns)
    )
      throw Error('Invalid resume cursor');
    const start = performance.now(),
      prior = resume?.liveStats.elapsedMs ?? 0;
    let pausedMs = 0;
    const elapsed = () => prior + performance.now() - start - pausedMs;
    const total = c.independentRuns * c.epochsPerRun;
    let cp: ExperimentCheckpoint = resume ?? {
      experimentId: c.id,
      manifest: m,
      updatedAt: Date.now(),
      cursor: 0,
      runIndex: 1,
      epochIndex: 1,
      controllerStates: {},
      branchStates: {},
      liveStats: emptyStats(c),
    };
    const record: ExperimentRecord = {
      id: c.id,
      manifest: m,
      config: c,
      status: 'running',
      createdAt: c.createdAt,
      startedAt: c.createdAt,
      engineVersion: COMBAT_RULES_VERSION,
      battlefieldVersion: BATTLEFIELD_CONFIG.version,
      tacticalPolicyVersion: TACTICAL_POLICY_VERSION,
      systemInfo: {
        userAgent: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency,
        executionMode: c.executionMode,
        backend: protocol.backend,
      },
      stats: cp.liveStats,
    };
    const empty = (): Rows => ({
      matches: [],
      battles: [],
      gaGenerations: [],
      psoIterations: [],
      searches: [],
      trials: [],
    });
    const collected = empty();
    this.running = true;
    this.paused = this.stopped = false;
    try {
      if (c.experimentType === 'D_scalability') {
        for (const size of c.scalabilityArmySizes)
          runBattleSimulation({
            aiFormation: fixedArmy(size, 0),
            playerFormation: generateOpponentFormation({
              strategyId: 'balanced',
              spaceCap: size,
              year: 5,
              valorCap: 0,
              team: 'player',
              variantSeed: 0,
            }),
            seed: seedFor(c.baseSeed, 'warmup', size),
            isOverclock: true,
            recordSnapshots: false,
            recordLogs: false,
          });
      }
      while (cp.cursor < total && !this.stopped) {
        const runIndex = Math.floor(cp.cursor / c.epochsPerRun) + 1,
          epoch = (cp.cursor % c.epochsPerRun) + 1;
        const { seed: runSeed, blocks } = m.assignments[runIndex - 1];
        const block = blocks.findIndex((b) => epoch <= b.endEpoch);
        const { strategyId, startEpoch } = blocks[block];
        const controls = block > 0 && ['pilot', 'B_adaptive', 'custom'].includes(c.experimentType);
        const scale = c.experimentType === 'D_scalability',
          isolated = c.experimentType === 'C_year_specific';
        const states = epoch === 1 ? {} : structuredClone(cp.controllerStates);
        const branches = epoch === 1 ? {} : structuredClone(cp.branchStates);
        const rows = empty(),
          stats = {
            ...cp.liveStats,
            currentRun: runIndex,
            currentEpoch: epoch,
            status: 'running' as LiveRunnerStats['status'],
          };
        const progress = cb.onProgress
          ? checkpointProgress(c, controls, stats, elapsed, cb.onProgress)
          : undefined;
        const rotation = (runIndex + epoch - 2) % c.controllers.length;
        for (const condition of scale ? c.scalabilityArmySizes : isolated ? c.yearConditions : [0]) {
          const root = [c.experimentType, c.budget.design, runSeed, epoch, condition] as const;
          for (const controllerId of [...c.controllers.slice(rotation), ...c.controllers.slice(0, rotation)]) {
            const key = controllerId + '/' + condition;
            const base = freeze(states[key] ?? fresh());
            const updating = structuredClone(base);
            if (controls && epoch === startEpoch) branches[key] = structuredClone(base);
            const locked = controls ? freeze(branches[key]) : base;
            const copies = [
              { role: 'observation' as const, branchId: 'adaptive' as const, evalIndex: 0 },
              ...Array.from({ length: c.evaluationMatchesPerEpoch }, (_, i) => i + 1).flatMap((evalIndex) => [
                ...(['adaptive', ...(controls ? ['frozen', 'previous_history'] : [])] as const).map(
                  (branchId) => ({
                    role: 'test' as const,
                    evalIndex,
                    branchId: branchId as MatchRecord['branchId'],
                  }),
                ),
                ...(c.diagnostic && controllerId === 'rule_based'
                  ? [{ role: 'diagnostic' as const, evalIndex, branchId: 'adaptive' as const }]
                  : []),
              ]),
            ];
            for (const { role, evalIndex, branchId } of copies) {
              const source = branchId === 'adaptive' ? base : locked;
              const caseKey = [...root, role === 'observation' ? 'observation' : 'test', evalIndex].join('/');
              const id = [c.id, runIndex, epoch, condition, controllerId, branchId, role, evalIndex].join('/');
              const common = {
                experimentId: c.id,
                runIndex,
                epoch,
                controllerId,
                branchId,
                role,
                evalIndex,
                block,
              };
              const played: YearBattleRecord[] = [];
              for (const year of scale ? [5] : isolated ? [condition] : [1, 2, 3, 4, 5]) {
                stats.currentYear = year;
                stats.currentController = controllerId;
                const wins = played.filter((b) => b.aiWon).length;
                progress?.start(common, year, condition, wins, played.length - wins);
                cb.onStats?.({ ...stats });
                await yieldTurn();
                const pauseStart = this.paused ? performance.now() : null;
                while (this.paused && !this.stopped) {
                  cb.onStats?.({ ...stats, status: 'paused' });
                  await new Promise((r) => setTimeout(r, 100));
                }
                if (pauseStart !== null) pausedMs += performance.now() - pauseStart;
                if (this.stopped) break;
                const size = scale ? condition : year + 2,
                  valor = scale ? 0 : c.valor[year - 1];
                const yearId = id + '/' + year;
                const controllers = {
                  player: c.opponentController,
                  ai:
                    CONTROLLER_META[controllerId].psoEnabled || role === 'diagnostic'
                      ? ('advanced' as const)
                      : ('basic' as const),
                };
                const before = source.deployed[year] ?? {
                  formation: fixedArmy(size, valor),
                  weights: getDefaultPSOProfile(),
                };
                const prep = performance.now();
                const selected = prepare(
                  {
                    controllerId,
                    year,
                    size,
                    valor,
                    epoch,
                    runIndex,
                    controllers,
                    branchId,
                    yearId,
                    seed: seedFor(...root, 'optimizer', controllerId, role, evalIndex, year),
                    state: structuredClone(source),
                    settings: { budget: c.budget, ga: c.gaParams, pso: c.psoParams, difficulty: c.difficulty },
                  },
                  rows,
                  progress?.trial,
                );
                const preparationMs = performance.now() - prep;
                const { formation: aiFormation, weights: aiWeights } = selected.policy;
                // Case material is generated only after policy selection. No test state crosses this boundary.
                const variantSeed = seedFor(caseKey, year, 'deployment'),
                  seed = seedFor(caseKey, year, 'combat');
                const playerFormation = generateOpponentFormation({
                  strategyId,
                  spaceCap: size,
                  year,
                  valorCap: valor,
                  variantSeed,
                  team: 'player',
                  customStrategies: m.custom,
                  allowUpgrades: !scale,
                });
                assertArmy(playerFormation, 'player', size, valor);
                assertArmy(aiFormation, 'ai', size, valor);
                const full = c.loggingLevel === 'FULL_TRACE',
                  playerWeights = getDefaultPSOProfile();
                const decisionMs: number[] = [];
                const options = {
                  onMachineDecisionMs: (ms: number) => decisionMs.push(ms),
                  playerFormation,
                  aiFormation,
                  controllers,
                  seed,
                  playerWeights,
                  aiWeights,
                  isOverclock: year === 5,
                  recordSnapshots: full,
                  recordLogs: full,
                  recordTelemetry: true,
                  recordResearch: true,
                  recordTacticalDecisions: full || c.loggingLevel === 'DETAILED',
                };
                progress?.battle();
                const t = performance.now();
                const result = runBattleSimulation(options);
                const aiValorSpent = getInvestedValor(aiFormation),
                  playerValorSpent = getInvestedValor(playerFormation);
                const b: YearBattleRecord = {
                  ...common,
                  tacticalRevision: 3,
                  id: yearId,
                  matchId: condition ? undefined : id,
                  caseKey: caseKey + '/' + year,
                  variantSeed,
                  year,
                  opponentStrategyId: strategyId,
                  battleKind: scale ? 'scalability' : role === 'observation' ? 'observation' : 'heldout_eval',
                  armySizeCondition: size,
                  seed,
                  controllers,
                  playerFormation,
                  aiFormation,
                  playerWeights,
                  aiWeights,
                  before,
                  decisionMs,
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

                  playerValorBudget: valor,
                  aiValorBudget: valor,
                  aiValorSpent,
                  playerValorSpent,
                  playerUnspent: valor - playerValorSpent,
                  aiUnspent: valor - aiValorSpent,
                  ...selected.metrics,
                  preparationMs,
                  combatSimulationMs: performance.now() - t,
                  tacticalDecisions: result.tacticalDecisions,
                  telemetry: c.loggingLevel === 'SUMMARY' ? undefined : result.telemetry,
                  fullTraceResult: full ? result : undefined,
                };
                played.push(b);
                rows.battles.push(b);
                if (role === 'observation') {
                  updating.history.push(toYearLog(b, result));
                  updating.deployed[year] = selected.policy;
                  if (selected.memory) updating.memory[year] = selected.memory;
                }
                const terminal = score(played.map((b) => b.winner));
                progress?.finish(b.aiWon, !!terminal);
                if (terminal) break;
              }
              if (this.stopped) break;
              if (condition) continue;
              const winners = played.map((b) => b.winner),
                scoreCode = score(winners);
              if (!scoreCode) throw Error('Incomplete match');
              const aiWins = winners.filter((w) => w === 'ai').length;
              const sum = (k: keyof YearBattleRecord) => played.reduce((n, b) => n + Number(b[k]), 0);
              rows.matches.push({
                ...common,
                id,
                caseKey,
                opponentStrategyId: strategyId,
                complete: true,
                scoreCode,
                aiWins,
                playerWins: played.length - aiWins,
                aiWonMatch: aiWins === 3,
                winner: aiWins === 3 ? 'ai' : 'player',
                yearsPlayed: played.length,
                yearResults: winners,
                yearBattleIds: played.map((b) => b.id),
                totalGaBattles: sum('gaBattlesConsumed'),
                totalPsoBattles: sum('psoBattlesConsumed'),
                totalValidationBattles: sum('validationBattlesConsumed'),
                totalPreparationMs: sum('preparationMs'),
                totalCombatMs: sum('combatSimulationMs'),
                totalGaMs: sum('gaExecutionMs'),
                totalPsoMs: sum('psoExecutionMs'),
                createdAt: Date.now(),
              });
            }
            if (this.stopped) break;
            states[key] = updating;
          }
          if (this.stopped) break;
        }
        if (this.stopped) break;
        stats.completedEpochs++;
        stats.completedRuns = Math.floor(stats.completedEpochs / c.epochsPerRun);
        stats.completedMatches += rows.matches.length;
        stats.completedYearBattles += rows.battles.length;
        for (const b of rows.battles) {
          stats.gaTrainingSimulations += b.gaBattlesConsumed;
          stats.psoTrainingSimulations += b.psoBattlesConsumed;
          stats.validationSimulations += b.validationBattlesConsumed;
          if (b.role === 'observation') stats.observationSimulations++;
          else stats.evaluationSimulations++;
        }
        stats.totalSimulatedBattles =
          stats.completedYearBattles +
          stats.gaTrainingSimulations +
          stats.psoTrainingSimulations +
          stats.validationSimulations;
        stats.elapsedMs = elapsed();
        stats.simulationsPerSecond = (1000 * stats.totalSimulatedBattles) / stats.elapsedMs;
        const cursor = cp.cursor + 1;
        if (cursor === total) stats.status = 'completed';
        const next = {
          ...cp,
          cursor,
          updatedAt: Date.now(),
          runIndex,
          epochIndex: epoch,
          controllerStates: states,
          branchStates: branches,
          liveStats: stats,
        };
        const saved: ExperimentRecord = {
          ...record,
          executionSource: current.source,
          stats,
          status: cursor === total ? 'completed' : 'running',
          completedAt: cursor === total ? Date.now() : undefined,
        };
        if (cb.commit) await cb.commit({ record: saved, checkpoint: next, ...rows });
        else
          for (const k of Object.keys(rows) as (keyof Rows)[])
            for (const row of rows[k]) (collected[k] as unknown[]).push(row);
        cp = next;
        Object.assign(record, saved);
        cb.onCheckpoint?.(structuredClone(cp));
        cb.onStats?.({ ...stats });
      }
      if (cp.cursor < total) {
        record.status = 'stopped';
        record.stats = { ...cp.liveStats, status: 'stopped' };
        cb.onStats?.(record.stats);
      }
      return { ...collected, record, checkpoint: cp, adaptationSnapshots: [] };
    } catch (error) {
      cb.onStats?.({ ...cp.liveStats, status: 'error', lastError: String(error) });
      throw error;
    } finally {
      this.running = false;
    }
  }
}
