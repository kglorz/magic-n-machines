import { CLASS_BALANCE } from '../classes';
import { hexDistance } from '../hex';
import type { AxialCoord, BattleUnitState, Tier } from '../types';
import { getEffectiveAtk, predictHitOutcome } from './damage';
import { isUnitInvisible } from './state';

export interface MageChain {
  id: number;
  source: BattleUnitState;
  target: BattleUnitState;
  origin: AxialCoord;
  visited: Set<string>;
  hop: number;
  arrival: number;
  primary: number;
  secondary: number;
  critical: boolean;
}

export function mageChainRules(tier: Tier) {
  const b = CLASS_BALANCE;
  return tier >= 2
    ? { bounces: b.mageBouncesT2, radius: b.mageBounceRadiusT2, fraction: b.mageSplashPctT2 }
    : { bounces: b.mageBouncesT1, radius: b.mageBounceRadiusT1, fraction: b.mageSplashPctT1 };
}

export function nextMageTarget(units: readonly BattleUnitState[], current: BattleUnitState,
  visited: ReadonlySet<string>, radius: number, eligible?: (unit: BattleUnitState) => boolean) {
  let best: BattleUnitState | undefined;
  let bestDistance = Infinity;
  for (const unit of units) {
    if (!unit.alive || unit.team !== current.team || unit.id === current.id || (eligible && !eligible(unit))) continue;
    const distance = hexDistance(current, unit);
    if (distance > radius) continue;
    if (best && visited.has(unit.id) !== visited.has(best.id)) {
      if (visited.has(unit.id)) continue;
    } else if (best && (distance > bestDistance || (distance === bestDistance && unit.id >= best.id))) continue;
    best = unit;
    bestDistance = distance;
  }
  return best;
}

// Estimate only collateral HP loss. A return hit sees the shield and HP left by earlier hits.
export function mageChainUtility(units: readonly BattleUnitState[], source: BattleUnitState,
  primary: BattleUnitState, hideUnobserved: boolean) {
  const { bounces, radius, fraction } = mageChainRules(source.tier);
  const attack = getEffectiveAtk(source);
  const remaining = new Map<string, Pick<BattleUnitState, 'hp' | 'def' | 'shield'>>();
  const visited = new Set<string>();
  let target: BattleUnitState | undefined = primary;
  let total = 0;
  for (let hop = 0; target; hop++) {
    visited.add(target.id);
    const victim = remaining.get(target.id) ?? target;
    const hit = predictHitOutcome(victim, attack * (hop ? fraction : 1));
    remaining.set(target.id, { hp: victim.hp - hit.actualHpLost, def: victim.def, shield: victim.shield - hit.shieldAbsorbed });
    if (hop) total += hit.actualHpLost / Math.max(1, target.maxHp);
    if (hop === bounces) break;
    target = nextMageTarget(units, target, visited, radius, unit =>
      !(hideUnobserved && isUnitInvisible(unit)) && (remaining.get(unit.id)?.hp ?? unit.hp) > 1e-6);
  }
  return total;
}
