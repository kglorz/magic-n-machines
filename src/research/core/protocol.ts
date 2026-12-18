import { getUpgradeCostToNextTier, validateFormation, isValidClassId } from '../../game/engine/economy';
import { deploymentHex } from '../../game/engine/hex';
import type { PlacedUnit, Team, Tier } from '../../game/engine/types';
import type { ExperimentConfig, CustomOpponentStrategy, OpponentStrategyId } from './types';

export const protocol = Object.freeze({
  version: 'mnm-2026.12-v3',
  tactics: 'ability-aware-v3, candidate on each side against basic, wins then endpoint fitness',
  drainPer50ms: 1,
  rng: 'fnv1a-json-v1',
  backend: 'typescript/reference',
  validation: 'ga16pairs-pso2+4+2-v1',
  valorSource: 'Provisional YEAR_SCHEDULE.winValorTotal, no rewards',
  estimand: 'PSO tactical package. Fixed advanced diagnostic separates tuning.',
  workerCount: 1,
  scoring: 'final resolved endpoint, own denominators',
  fixedRoster: 'K A B M S K A, tier rounds in roster order',
  safeguards:
    'GA strict gain on 16 pairs. PSO match 4 per profile, persistent 8, context 4. Side wins cannot fall.',
});
export const scripts = ['tank_heavy', 'protected_backline', 'flank_oriented', 'dispersed'] as const;
export function order(index: number): OpponentStrategyId[] {
  const a = [...scripts];
  if (index % 8 >= 4) a.reverse();
  return a.map((_, i) => a[(i + index) % 4]);
}
export function seedFor(...path: (string | number)[]) {
  let h = 2166136261;
  for (const c of JSON.stringify([protocol.rng, ...path])) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function assertArmy(army: PlacedUnit[], team: Team, size: number, valor: number) {
  if (
    army.length !== size ||
    new Set(army.map((u) => u.id)).size !== size ||
    army.some(
      (u) =>
        !u.id ||
        !isValidClassId(u.classId) ||
        ![1, 2, 3].includes(u.tier) ||
        !Number.isInteger(u.q) ||
        !Number.isInteger(u.r),
    ) ||
    validateFormation(army, team, size, valor).length
  )
    throw Error('Illegal ' + team + ' deployment for ' + size + ' slots and ' + valor + ' Valor');
}
export function fixedArmy(size: number, valor: number): PlacedUnit[] {
  const slots = [
    ['knight', 0, 3],
    ['archer', 2, 3],
    ['barbarian', 0, 2],
    ['mage', 2, 2],
    ['assassin', 0, 0],
    ['knight', 0, 4],
    ['archer', 2, 4],
  ] as const;
  const army = slots.slice(0, size).map(([classId, d, r], i) => ({
    id: 'ai_fixed_' + i,
    classId,
    tier: 1 as Tier,
    ...deploymentHex('ai', d, r),
  }));
  let left = valor;
  for (const tier of [2, 3] as const)
    for (const u of army) {
      const cost = getUpgradeCostToNextTier(u.tier);
      if (u.tier === tier - 1 && left >= cost) {
        u.tier = tier;
        left -= cost;
      }
    }
  assertArmy(army, 'ai', size, valor);
  return army;
}
export function schedule(config: ExperimentConfig, run: number) {
  return config.switchingSchedule.map((b, i) => ({
    ...b,
    strategyId:
      config.classification === 'official' || config.classification === 'pilot' ? order(run - 1)[i] : b.strategyId,
  }));
}
export function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
declare const __RESEARCH_SOURCE__: { revision: string; digest: string; runtime: string };
export function manifest(config: ExperimentConfig, custom: CustomOpponentStrategy[] = []) {
  const source: { revision: string; digest: string; runtime: string } =
    typeof __RESEARCH_SOURCE__ === 'undefined'
      ? ((globalThis as any).__RESEARCH_SOURCE__ ?? {
          revision: 'local-test',
          digest: 'unidentified',
          runtime: 'unidentified',
        })
      : __RESEARCH_SOURCE__;
  return freeze(
    structuredClone({
      protocol,
      source,
      config,
      custom,
      assignments: Array.from({ length: config.independentRuns }, (_, i) => ({
        run: i + 1,
        sequence: i % 8,
        seed: seedFor(config.baseSeed, 'run', i + 1),
        blocks: schedule(config, i + 1),
      })),
    }),
  );
}
export type Manifest = ReturnType<typeof manifest>;
