import { BattleFitnessSideSnapshot, BattleResult, Team } from './types';

export interface BattleFitnessScore {
  fitness: number;
  hpMargin: number;
  survivalMargin: number;
  unitMargin: number;
  won: boolean;
}

function clampMargin(value: number): number {
  return Math.max(-1, Math.min(1, Number.isFinite(value) ? value : 0));
}

export function scoreBattleForTeam(result: BattleResult, team: Team): BattleFitnessScore {
  const allied: BattleFitnessSideSnapshot = result.fitnessSnapshot[team];
  const enemy: BattleFitnessSideSnapshot = result.fitnessSnapshot[team === 'ai' ? 'player' : 'ai'];
  const hpMargin = clampMargin(
    allied.remainingHp / Math.max(1, allied.initialHp) - enemy.remainingHp / Math.max(1, enemy.initialHp)
  );
  const survivalMargin = clampMargin(
    (allied.maxRemainingUnitHp - enemy.maxRemainingUnitHp) /
      Math.max(1, allied.maxInitialUnitHp, enemy.maxInitialUnitHp)
  );
  const unitMargin = clampMargin(
    allied.aliveCount / Math.max(1, allied.initialCount) - enemy.aliveCount / Math.max(1, enemy.initialCount)
  );
  const won = result.winner === team;
  return {
    fitness: Number(won) + 0.15 * hpMargin + 0.1 * survivalMargin + 0.05 * unitMargin,
    hpMargin,
    survivalMargin,
    unitMargin,
    won,
  };
}
