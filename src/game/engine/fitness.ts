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
  const ratio = (side: BattleFitnessSideSnapshot, remaining: number, initial: number) =>
    side.aliveCount && initial > 0 ? remaining / initial : 0;
  const hp = (s: BattleFitnessSideSnapshot) => ratio(s,s.remainingHp,s.initialHp);
  const health = (s: BattleFitnessSideSnapshot) => ratio(s,s.maxRemainingUnitHp,s.maxInitialUnitHp);
  const hpMargin = clampMargin(hp(allied)-hp(enemy));
  const survivalMargin = clampMargin(health(allied)-health(enemy));
  const unitMargin = clampMargin(ratio(allied,allied.aliveCount,allied.initialCount)-ratio(enemy,enemy.aliveCount,enemy.initialCount));
  const won = result.winner === team;
  return {
    fitness: Number(won) + 0.15 * hpMargin + 0.1 * survivalMargin + 0.05 * unitMargin,
    hpMargin,
    survivalMargin,
    unitMargin,
    won,
  };
}
