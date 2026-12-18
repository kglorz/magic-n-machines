import type { ExperimentConfig, LiveRunnerStats, MatchRecord } from '../core/types';
import type { Search } from './prepare';
import { plannedCounts } from '../core/presets';

type Context = Pick<MatchRecord, 'controllerId' | 'branchId' | 'role' | 'evalIndex'>;
export interface RunnerProgress extends Context {
  stage: 'preparing' | 'ga' | 'pso' | 'battle' | 'saving';
  phase?: string;
  validation?: boolean;
  used?: number;
  cap?: number;
  isolated: boolean;
  condition: number;
  completed: number;
  total: number;
  aiWins: number;
  playerWins: number;
  stats: LiveRunnerStats;
}

// Count matches (or single battles for C/D), including every scheduled comparison copy.
export function checkpointSize(c: ExperimentConfig, controls: boolean) {
  const conditions =
    c.experimentType === 'C_year_specific'
      ? c.yearConditions.length
      : c.experimentType === 'D_scalability'
        ? c.scalabilityArmySizes.length
        : 1;
  const diagnostics = Number(c.diagnostic && c.controllers.includes('rule_based'));
  return (
    conditions *
    (c.controllers.length * (1 + c.evaluationMatchesPerEpoch * (controls ? 3 : 1)) +
      diagnostics * c.evaluationMatchesPerEpoch)
  );
}

// This view of in-flight work is disposable. The persisted totals are still computed from verified rows.
export function checkpointProgress(
  c: ExperimentConfig,
  controls: boolean,
  saved: LiveRunnerStats,
  elapsed: () => number,
  send: (p: RunnerProgress) => void,
) {
  const stats = { ...saved };
  const plan = plannedCounts(c);
  const isolated = plan.isolated > 0;
  const total = checkpointSize(c, controls);
  const overall = plan.isolated + plan.primary + plan.observations + plan.controls + plan.diagnostics;
  let current: RunnerProgress;
  let lastSent = -Infinity;
  let completed = 0;
  function emit(
    stage: RunnerProgress['stage'],
    trial?: Pick<RunnerProgress, 'phase' | 'validation' | 'used' | 'cap'>,
  ) {
    const now = elapsed();
    if (trial && stage === current.stage && trial.phase === current.phase && now - lastSent < 120) return;
    lastSent = now;
    stats.elapsedMs = now;
    stats.simulationsPerSecond = now > 0 ? (stats.totalSimulatedBattles * 1000) / now : 0;
    const done = isolated ? stats.completedYearBattles : stats.completedMatches;
    // Wait for a full controller rotation before extrapolating from the cheap rule-based arm.
    stats.estimatedRemainingMs =
      saved.completedEpochs && done && done < overall ? (now * (overall - done)) / done : null;
    current = {
      ...current,
      stage,
      completed,
      phase: undefined,
      validation: undefined,
      used: undefined,
      cap: undefined,
      ...trial,
      stats: { ...stats },
    };
    send({ ...current, stats: { ...current.stats } });
  }
  return {
    start(
      { controllerId, branchId, role, evalIndex }: Context,
      year: number,
      condition: number,
      aiWins: number,
      playerWins: number,
    ) {
      stats.currentController = controllerId;
      stats.currentYear = year;
      current = {
        controllerId,
        branchId,
        role,
        evalIndex,
        stage: 'preparing',
        isolated,
        condition,
        total,
        completed,
        aiWins,
        playerWins,
        stats,
      };
      emit('preparing');
    },
    trial(stage: Search['stage'], phase: string, validation: boolean, used: number, cap: number) {
      if (validation) stats.validationSimulations++;
      else if (stage === 'ga') stats.gaTrainingSimulations++;
      else stats.psoTrainingSimulations++;
      stats.totalSimulatedBattles++;
      emit(stage, { phase, validation, used, cap });
    },
    battle() {
      emit('battle');
    },
    finish(aiWon: boolean, terminal: boolean) {
      stats.completedYearBattles++;
      stats.totalSimulatedBattles++;
      if (current.role === 'observation') stats.observationSimulations++;
      else stats.evaluationSimulations++;
      if (aiWon) current.aiWins++;
      else current.playerWins++;
      if (terminal || isolated) completed++;
      if (!isolated && terminal) stats.completedMatches++;
      if (completed === total) emit('saving');
    },
  };
}
