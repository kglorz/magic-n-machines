import type { Difficulty, PlacedUnit } from '../types';

export const SEARCH_VERSION = 2;

export function getEpochSearchParams(difficulty: Difficulty, _epoch: number, _progression: boolean, compact = false) {
  const base = getDifficultyParams(difficulty);
  if (compact) {
    return { ...base, popSize: difficulty === 'easy' ? 5 : difficulty === 'normal' ? 7 : 9,
      generations: 1, opponents: 2, seedsPerOpponent: 1 };
  }
  return { ...base, opponents: difficulty === 'hard' ? 10 : difficulty === 'normal' ? 6 : 3 };
}

export function allocateQuotas(count: number, weights: readonly number[]): number[] {
  const total = weights.reduce((sum, n) => sum + n, 0);
  const quotas = weights.map((weight) => total ? count * weight / total : 0);
  const assigned = quotas.map(Math.floor);
  const order = quotas.map((quota, index) => ({ index, remainder: quota - assigned[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const remaining = count - assigned.reduce((sum, n) => sum + n, 0);
  for (const { index } of order.slice(0, remaining)) if (weights[index] > 0) assigned[index]++;
  return assigned;
}

export function getDifficultyParams(difficulty: Difficulty) {
  if (difficulty === 'easy') return { popSize: 10, generations: 4, seedsPerOpponent: 2, timeBudgetMs: 2000 };
  if (difficulty === 'hard') return { popSize: 28, generations: 14, seedsPerOpponent: 3, timeBudgetMs: 4800 };
  return { popSize: 20, generations: 10, seedsPerOpponent: 2, timeBudgetMs: 3000 };
}

export function compareFormationUnits(a: PlacedUnit, b: PlacedUnit): number {
  return a.q - b.q || a.r - b.r || a.classId.localeCompare(b.classId) || a.tier - b.tier;
}

export function hashFormation(units: readonly PlacedUnit[]): string {
  return [...units].sort(compareFormationUnits)
    .map(u => `${u.classId}:${u.tier}:${u.q},${u.r}`).join('|');
}
