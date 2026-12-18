import { runGeneticAlgorithm } from '../../game/engine/ga';
import { runBattleSimulation } from '../../game/engine/simulator';
import { scoreBattleForTeam } from '../../game/engine/fitness';
import { getInvestedValor } from '../../game/engine/economy';
import { computeTeamSynergyRanks } from '../../game/engine/classes';
import { runSharedPSO } from '../../game/engine/optimization/sharedPso';
import { equalCategoryWeights, sampleIntelligenceOpponents } from '../../game/engine/optimization/opponentArchive';
import { SeededRNG } from '../../game/engine/rng';
import { assertArmy, scripts, seedFor } from '../core/protocol';
import { generateOpponentFormation } from '../opponents/strategies';
import type { Team } from '../../game/engine/types';
import { getDefaultPSOProfile } from '../../game/engine/classes';
import { recoverSharedTacticalMemory } from '../../game/engine/optimization/sharedTacticalMemory';
import type { CombatControllers } from '../../game/engine/combat/controllerPolicy';
import { fixedArmy } from '../core/protocol';
import {
  CONTROLLER_META,
  type ControllerRunState,
  type ExperimentConfig,
  type GAGenerationRecord,
  type PSOIterationRecord,
  type MatchRecord,
} from '../core/types';

export interface Evidence {
  searches: Search[];
  trials: Trial[];
  gaGenerations: GAGenerationRecord[];
  psoIterations: PSOIterationRecord[];
}
type Input = Parameters<typeof runBattleSimulation>[0];
export interface Search {
  id: string;
  yearId: string;
  stage: 'ga' | 'pso';
  seed: number;
  cap: number;
  validationCap: number;
  used: number;
  validation: number;
  cacheHits: number;
  history: string[];
  outcome: unknown;
  trainingPanel?: unknown;
  termination?: string;
}
interface Trial {
  id: string;
  searchId: string;
  phase: string;
  validation: boolean;
  side: Team;
  source: string;
  weight: number;
  input: Input;
  fitness: number;
  winner: Team;
  ms: number;
  endpoint: ReturnType<typeof runBattleSimulation>['fitnessSnapshot'];
}
export function verdict(before: number[], after: number[]) {
  if (before.length !== 16 || after.length !== 16) return 'incomplete';
  const gain = after.reduce((s, a, i) => s + a - before[i], 0) / 16;
  return gain > 1e-12 ? 'accepted' : gain < -1e-12 ? 'inferior' : 'tie';
}
export interface Request extends Pick<MatchRecord, 'controllerId' | 'runIndex' | 'epoch' | 'branchId'> {
  year: number;
  size: number;
  valor: number;
  seed: number;
  yearId: string;
  controllers: CombatControllers;
  state: ControllerRunState;
  // Optional study boundary. Archived v3 requests leave the original panel intact.
  panelGuard?: (army: Input['playerFormation'], source: 'pool' | 'dispatch', phase: string) => boolean;
  settings: {
    budget: ExperimentConfig['budget'];
    ga: ExperimentConfig['gaParams'];
    pso: ExperimentConfig['psoParams'];
    difficulty: ExperimentConfig['difficulty'];
  };
}
export function prepare(
  r: Request,
  rows: Evidence,
  onTrial?: (stage: Search['stage'], phase: string, validation: boolean, used: number, cap: number) => void,
) {
  const { controllerId, year, size, valor, branchId, state } = r;
  let memory = recoverSharedTacticalMemory(state.memory[year]);
  const metrics = {
    gaBattlesConsumed: 0,
    psoBattlesConsumed: 0,
    validationBattlesConsumed: 0,
    gaExecutionMs: 0,
    psoExecutionMs: 0,
    validationMs: 0,
    formationSelectionMs: 0,
    gaGenerationsCount: 0,
    psoIterationsCount: 0,
    gaAcceptedChange: false,
    psoAcceptedUpdate: false,
  };
  const fallback = { formation: fixedArmy(size, valor), weights: getDefaultPSOProfile() };
  if (branchId === 'frozen') return { policy: state.deployed[year] ?? fallback, memory, metrics };
  if (controllerId === 'rule_based') return { policy: fallback, memory, metrics };
  const {
    seed,
    yearId,
    epoch,
    runIndex,
    controllers,
    settings: { budget, ga, pso, difficulty },
  } = r;
  const meta = CONTROLLER_META[controllerId],
    isOverclock = year === 5;
  const history = state.history.filter((l) => l.year === year);
  const incumbent = state.deployed[year]?.formation ?? fallback.formation;
  let formation = incumbent,
    weights = memory.incumbent;
  const fixed = getDefaultPSOProfile();
  const synthetic = (stage: string, i: number) =>
    generateOpponentFormation({
      strategyId: scripts[i % 4],
      team: 'player',
      year,
      spaceCap: size,
      valorCap: valor,
      variantSeed: seedFor(seed, stage, i),
    });
  const parent = { experimentId: yearId.split('/')[0], controllerId, branchId, epoch, runIndex, year };
  function ledger(stage: Search['stage'], cap: number) {
    const search: Search = {
      id: yearId + '/' + stage,
      yearId,
      stage,
      seed: seedFor(seed, stage),
      cap,
      validationCap: 32,
      used: 0,
      validation: 0,
      cacheHits: 0,
      history: history.map((l) => l.battleId!),
      outcome: null,
    };
    rows.searches.push(search);
    function dispatch(input: Input, phase: string, side: Team, source: string, weight: number) {
      const validation = ['validation', 'match', 'context', 'persistent', 'migration'].includes(phase);
      if (
        search.used >= cap ||
        (validation ? search.validation >= 32 : search.used - search.validation >= cap - 32)
      )
        throw Error('Search cap exceeded before dispatch');
      assertArmy([...input.playerFormation], 'player', size, valor);
      assertArmy([...input.aiFormation], 'ai', size, valor);
      if (r.panelGuard && !r.panelGuard(input.playerFormation, 'dispatch', stage + '/' + phase))
        throw Error('Reserve overlap at dispatch. Unseen-roster inference withheld.');
      if (input.isOverclock !== isOverclock) throw Error('Year mismatch');
      search.used++;
      if (validation) search.validation++;
      const t = performance.now(),
        result = runBattleSimulation(input),
        ms = performance.now() - t;
      const { fitness } = scoreBattleForTeam(result, side);
      rows.trials.push({
        id: search.id + '/' + search.used,
        searchId: search.id,
        phase,
        side,
        input,
        validation,
        source,
        weight,
        ms,
        fitness,
        endpoint: result.fitnessSnapshot,
        winner: result.winner,
      });
      onTrial?.(stage, phase, validation, search.used, cap);
      return result;
    }
    return { search, dispatch };
  }
  if (meta.gaEnabled) {
    const t = performance.now();
    const { search, dispatch } = ledger('ga', controllerId === 'ga_only' ? budget.gaOnlyGa : budget.gaPsoGa);
    const base = {
      year,
      spaceCap: size,
      valorCap: valor,
      controllers,
      currentEpochLogs: [],
      trainingHistory: history,
    };
    const legal = sampleIntelligenceOpponents(
      { ...base, mode: 'progression' },
      new SeededRNG(seedFor(seed, 'archive')),
      6,
    )
      .filter((o) => o.formation.length === size && (!r.panelGuard || r.panelGuard(o.formation, 'pool', o.source ?? 'unknown')))
      .map((o) => ({ ...o, isOverclock }));
    if (!legal.length) throw Error('No legal training panel');
    const opponents = equalCategoryWeights(legal);
    search.trainingPanel = opponents;
    const result = runGeneticAlgorithm({
      ...base,
      epoch,
      difficulty,
      learningMode: 'progression',
      aiWeights: weights,
      fixedOpponentWeights: fixed,
      seed: search.seed,
      deterministicSearch: true,
      maxBattles: search.cap - 32,
      panel: {
        opponents,
        incumbent,
        seed: (i, j) => seedFor(search.seed, 'training', i, j),
        dispatch: (input, phase, source, w) => dispatch(input, phase, 'ai', source, w),
      },
      researchOverrides: { ...ga, populationSize: ga.populationSizeOverride, generations: ga.generationsOverride },
      researchTrace: {
        onGeneration: (tr) => {
          const id = search.id + '/g' + tr.generation;
          rows.gaGenerations.push({
            ...parent,
            ...tr,
            id,
            searchId: search.id,
            cumulative: search.used,
            phase: 'finalist',
            bestSoFar: Math.max(
              tr.bestFitness,
              rows.gaGenerations.at(-1)?.searchId === search.id ? rows.gaGenerations.at(-1)!.bestSoFar : -Infinity,
            ),
            incumbentFitness: null,
            challengerFitness: tr.bestFitness,
            validationStatus: 'not_run',
            acceptedFormationChange: false,
            topCandidates: tr.topCandidates.map((v, i) => ({
              ...v,
              id: id + '/' + i,
              classes: v.units.map((u) => u.classId),
              tiers: v.units.map((u) => u.tier),
              hexes: v.units.map(({ q, r }) => ({ q, r })),
              resourceCost: getInvestedValor(v.units),
              activatedSynergies: computeTeamSynergyRanks(v.units),
            })),
          });
        },
      },
    });
    if (search.used !== result.battlesSimulated) throw Error('GA accounting mismatch');
    search.cacheHits = result.cacheHits ?? 0;
    search.termination =
      result.battlesSimulated >= search.cap - 32
        ? 'training_cap'
        : (result.diagnostics?.stopReason ?? result.cutoffReason);
    metrics.gaBattlesConsumed = search.used;
    metrics.gaExecutionMs = performance.now() - t;
    metrics.formationSelectionMs = metrics.gaExecutionMs;
    metrics.gaGenerationsCount = result.generationsRun;
    const validationStart = performance.now();
    const before: number[] = [],
      after: number[] = [];
    for (let i = 0; i < 16; i++) {
      const input = {
        playerFormation: synthetic('ga-validation', i),
        playerWeights: fixed,
        aiWeights: weights,
        controllers,
        seed: seedFor(search.seed, 'validation', i),
        isOverclock,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
      };
      for (const [aiFormation, scores, source] of [
        [incumbent, before, 'incumbent'],
        [result.formation, after, 'challenger'],
      ] as const)
        scores.push(
          scoreBattleForTeam(dispatch({ ...input, aiFormation }, 'validation', 'ai', source, 1 / 16), 'ai')
            .fitness,
        );
    }
    metrics.validationMs += performance.now() - validationStart;
    metrics.validationBattlesConsumed += search.validation;
    const reason = verdict(before, after);
    metrics.gaAcceptedChange = reason === 'accepted';
    if (metrics.gaAcceptedChange) formation = result.formation;
    search.outcome = {
      reason,
      incumbent,
      challenger: result.formation,
      formation,
      before,
      after,
      diagnostics: result.diagnostics,
    };
    const last = rows.gaGenerations.at(-1);
    if (last?.searchId === search.id)
      Object.assign(last, {
        validationStatus: metrics.gaAcceptedChange ? 'accepted' : 'retained',
        acceptedFormationChange: metrics.gaAcceptedChange,
        incumbentFitness: before.reduce((s, x) => s + x) / 16,
        challengerFitness: after.reduce((s, x) => s + x) / 16,
      });
  }
  if (meta.psoEnabled) {
    const t = performance.now();
    const { search, dispatch } = ledger('pso', controllerId === 'pso_only' ? budget.psoOnlyPso : budget.gaPsoPso);
    const scenes = (phase: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: phase + i,
        aiFormation: formation,
        playerFormation: synthetic('pso-' + phase, i),
        isOverclock,
      }));
    const result = runSharedPSO({
      referenceController: 'basic',
      playerFormation: history.at(-1)?.playerFormation ?? synthetic('pso-training', epoch),
      aiFormation: formation,
      isOverclock,
      seed: search.seed,
      epoch,
      year,
      difficulty,
      memory,
      historicalLearning: true,
      history,
      deterministicSearch: true,
      maxBattles: search.cap,
      persistentBudgetMs: Infinity,
      application: { enabled: true, applyTo: { player: false, ai: true } },
      panel: {
        match: scenes('match', 2),
        persistent: scenes('persistent', 4),
        context: scenes('context', 2),
        seed: (phase) => seedFor(search.seed, phase),
        dispatch: (input, phase, trial) =>
          dispatch(
            input,
            phase,
            trial.candidateSide,
            trial.scenario.id,
            phase === 'training' ? 0.5 : phase === 'persistent' ? 0.125 : 0.25,
          ),
      },
      researchOverrides: { ...pso, swarmSize: pso.swarmSizeOverride, iterations: pso.iterationsOverride },
      researchTrace: {
        onIteration: (tr) =>
          rows.psoIterations.push({
            ...parent,
            ...tr,
            id: search.id + '/i' + tr.iteration,
            searchId: search.id,
            cumulative: search.used,
            phase: tr.iteration === 0 ? 'initialization' : 'update',
            parameterKeys: tr.parameterKeys,
            validationStatus: 'not_run',
            acceptedUpdate: false,
          }),
      },
    });
    if (search.used !== result.battlesSimulated) throw Error('PSO accounting mismatch');
    search.cacheHits = result.cacheHits ?? 0;
    search.termination = result.shared.termination;
    metrics.validationMs += result.shared.validationMs;
    metrics.validationBattlesConsumed += search.validation;
    metrics.psoExecutionMs = performance.now() - t - result.shared.validationMs;
    metrics.psoBattlesConsumed = search.used - search.validation;
    metrics.psoIterationsCount = result.shared.completedIterations;
    metrics.psoAcceptedUpdate = result.shared.persistentValidation?.status === 'accepted';
    weights = result.sharedProfile;
    memory = result.sharedMemory;
    search.outcome = {
      diagnostics: result.shared,
      trialBest: rows.psoIterations.at(-1)?.bestProfile,
      selected: weights,
      persistent: memory.incumbent,
      alternatives: memory.alternatives,
    };
    const last = rows.psoIterations.at(-1);
    if (last?.searchId === search.id)
      Object.assign(last, {
        validationStatus: result.shared.persistentValidation?.status ?? 'not_run',
        acceptedUpdate: metrics.psoAcceptedUpdate,
      });
  }
  return { policy: { formation, weights }, memory, metrics };
}
