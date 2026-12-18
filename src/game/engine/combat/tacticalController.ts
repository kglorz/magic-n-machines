import { CLASS_BALANCE } from '../classes';
import { hexDistance, hexNeighbors } from '../hex';
import type { AxialCoord, BattleUnitState, PSOWeights } from '../types';
import { knightProtectionCandidates, knightTauntRadius, type KnightProtection } from './knight';
import { findLocalMeleeRoutes, findReachableAlternatives } from './pathfinding';
import { isUnitInvisible } from './state';

export function preference(weights: PSOWeights, key: keyof PSOWeights): number {
  const value = weights[key];
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : 0.5;
}

const byId = (a: BattleUnitState, b: BattleUnitState) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const ranged = (unit: BattleUnitState) => unit.classId === 'archer' || unit.classId === 'mage';

export function basicCombatTarget(units: BattleUnitState[], unit: BattleUnitState): BattleUnitState | null {
  const visible = units.filter((enemy) => enemy.alive && enemy.team !== unit.team && !isUnitInvisible(enemy));
  visible.sort((a, b) => hexDistance(unit, a) - hexDistance(unit, b) || byId(a, b));
  const nearest = visible[0];
  if (!nearest) return null;
  return findReachableAlternatives(units, unit, nearest, visible)?.[0] ?? nearest;
}

interface AssistanceScore {
  targetId: string;
  allyId: string;
  score: number;
  preference: number;
  urgency: number;
  vulnerability: number;
  contribution: number;
  interventionCost: number;
  duplicationCost: number;
}

export interface TargetOption {
  targetId: string;
  score: number;
  distance: number;
  opportunityCost: number;
  features?: ReturnType<typeof import('./abilityUtility').offensiveOpportunity>;
}

export interface TacticalDecision {
  weights?: PSOWeights;
  alternatives?: TargetOption[];
  comparison?: {
    basicUtility: number;
    superUtility: number;
    threshold: number;
    castCost: number;
    castTargets: string[];
    waitLimitReached: boolean;
  };
  committed?: boolean;
  executed?: 'move' | 'attack' | 'super' | 'hold';
  destination?: AxialCoord;
  tick: number;
  unitId: string;
  action: 'engage' | 'assist' | 'prepare_taunt';
  targetId: string | null;
  allyId?: string;
  engagementScore: number;
  assistance: AssistanceScore[];
}

export interface AssistanceIntent extends KnightProtection {
  score: number;
}

export function spacingHex(unit: BattleUnitState, target: BattleUnitState, neighbors: readonly AxialCoord[],
  enemies: readonly BattleUnitState[], limitExposure: boolean, requireImprovement = false,
): AxialCoord | null {
  const closest = enemies.reduce((nearest, enemy) =>
    hexDistance(unit, enemy) < hexDistance(unit, nearest) ? enemy : nearest, target);
  const nearestDistance = hexDistance(unit, closest);
  const dangerAt = (cell: AxialCoord) => enemies.reduce((danger, enemy) => {
    const distance = hexDistance(cell, enemy);
    const disabled = enemy.freezeTicks > 0 || enemy.stunTicks > 0;
    const reach = enemy.range + Number(enemy.range === 1 && !disabled);
    return distance > reach ? danger : danger + (distance <= enemy.range ? 2 : 1) * (disabled ? 0.25 : 1);
  }, 0);
  const currentDanger = limitExposure ? dangerAt(unit) : 0;
  let best: AxialCoord | null = null;
  let bestScore = -Infinity;
  for (const cell of neighbors) {
    const enemyDistance = hexDistance(cell, closest);
    const targetDistance = hexDistance(cell, target);
    if (enemyDistance <= nearestDistance || targetDistance > unit.range) continue;
    const danger = limitExposure ? dangerAt(cell) : 0;
    if (danger > currentDanger || (requireImprovement && danger === currentDanger)) continue;
    const score = enemyDistance * 10 - targetDistance - danger * 12;
    if (score > bestScore) {
      best = cell;
      bestScore = score;
    }
  }
  return best;
}

function assistCandidates(
  units: readonly BattleUnitState[], unit: BattleUnitState, canMove: boolean,
  canEnemyAttack: (enemy: BattleUnitState) => boolean,
): KnightProtection[] {
  const allies = units.filter((ally) => ally !== unit && ally.alive && ally.team === unit.team && ranged(ally));
  if (!allies.length) return [];
  const board = units.filter((other) => other.alive && (other.team === unit.team || !isUnitInvisible(other)));
  const enemies = board.filter((enemy) => enemy.team !== unit.team);
  const threats = enemies.flatMap((target) => {
    if (hexDistance(unit, target) > unit.range + (ranged(unit) ? 1 : CLASS_BALANCE.knightInterceptionSteps)) return [];
    return allies.flatMap((ally) => {
      const distance = hexDistance(target, ally);
      const targeting = target.targetId === ally.id;
      if (target.range === 1 ? distance > 1 && (!targeting || distance > 2) : !targeting) return [];
      const attacking = targeting && distance <= target.range && canEnemyAttack(target);
      return [{ target, ally, urgency: attacking ? 0 : distance === 1 ? 1 : 2 }];
    });
  });
  if (!threats.length) return [];
  const routes = canMove && !ranged(unit) ? findLocalMeleeRoutes(board, unit,
    [...new Set(threats.map(({ target }) => target))].filter((target) => hexDistance(unit, target) > unit.range),
    CLASS_BALANCE.knightInterceptionSteps) : undefined;
  const adjacent = canMove && ranged(unit) ? hexNeighbors(unit.q, unit.r)
    .filter((cell) => !board.some((other) => hexDistance(other, cell) === 0)) : [];
  return threats.flatMap<KnightProtection>((threat) => {
    const { target } = threat;
    if (hexDistance(unit, target) <= unit.range) return [{ ...threat, step: null, steps: 0 }];
    const route = routes?.get(target.id);
    if (route) return [{ ...threat, ...route }];
    const step = adjacent.filter((cell) => hexDistance(cell, target) <= unit.range &&
      !enemies.some((enemy) => enemy.range === 1 && hexDistance(cell, enemy) === 1))
      .sort((a, b) => hexDistance(b, target) - hexDistance(a, target))[0];
    return step ? [{ ...threat, step, steps: 1 }] : [];
  });
}

interface AssistanceOptions {
  costs?: boolean;
  previous?: AxialCoord;
  coordinated?: boolean;
  units: readonly BattleUnitState[];
  unit: BattleUnitState;
  ordinary: BattleUnitState | null;
  weights: PSOWeights;
  canMove: boolean;
  canAttack: boolean;
  canEnemyAttack: (enemy: BattleUnitState) => boolean;
  tierOneTauntRadius?: number;
  tick: number;
  trace?: TacticalDecision[];
}

export function chooseAssistance(options: AssistanceOptions): AssistanceIntent | null {
  const { units, unit, ordinary, weights, canMove, canAttack, canEnemyAttack } = options;
  const candidates = unit.classId === 'knight'
    ? knightProtectionCandidates(units, unit, knightTauntRadius(unit, options.tierOneTauntRadius), canMove, canEnemyAttack)
    : canAttack ? assistCandidates(units, unit, canMove, canEnemyAttack) : [];
  if (!candidates.length) return null;
  const assistWeight = preference(weights, unit.classId === 'knight' ? 'w_allyProtection' : 'w_assistance');
  const inRange = ordinary && hexDistance(unit, ordinary) <= unit.range;
  const engagement = ordinary ? 0.57 + Number(inRange) * 0.16 +
    (unit.classId === 'knight' ? preference(weights, 'w_engagement') * 0.18 : 0.09) : 0;
  let best: AssistanceIntent | null = null;
  const evidence: AssistanceScore[] | undefined = options.trace && [];
  for (const candidate of candidates) {
    const { target, ally, tauntCoverage, steps } = candidate;
    if (!canAttack && !tauntCoverage) continue;
    const urgency = [0.42, 0.27, 0.15][candidate.urgency];
    const vulnerability = (1 - Math.min(1, (ally.hp + ally.shield) / ally.maxHp)) * 0.24;
    const damage = Math.max(1, unit.atk - target.def);
    const contribution = Math.min(1, damage / Math.max(1, target.hp + target.shield)) * 0.22 +
      (tauntCoverage ? 0.28 : 0) + (unit.classId === 'mage' && unit.energy >= unit.maxEnergy ? 0.10 : 0);
    const interventionCost = steps * (options.costs ? 0.13 : 0.085) + (steps && inRange && unit.actionCooldownTicks <= 0 &&
      candidate.step && hexDistance(candidate.step, ordinary) > unit.range ? (options.costs ? 0.42 : 0.18) : 0);
    const coverage = units.filter((other) => other.alive && other !== unit && other !== ally &&
      other.team === unit.team && other.stunTicks <= 0 && other.freezeTicks <= 0 &&
      !other.activeCast?.locksBasicAttack &&
      (other.protectionTargetId === target.id && hexDistance(other, target) <= other.range + CLASS_BALANCE.knightInterceptionSteps ||
        other.targetId === target.id && hexDistance(other, target) <= other.range)).length;
    const reversed = candidate.step && options.previous && hexDistance(candidate.step, options.previous) === 0;
    const redundant = options.coordinated && steps && coverage && !tauntCoverage;
    const duplicationCost = (coverage ? 0.54 + (coverage - 1) * 0.44 : 0) +
      (redundant ? 0.25 : 0) + (reversed && candidate.urgency !== 0 ? 0.28 : 0);
    const commitment = unit.protectionTargetId === target.id && unit.protectionAllyId === ally.id ? 0.07 : 0;
    const weightScore = assistWeight * 1.04;
    const score = weightScore + urgency + vulnerability + contribution + commitment - interventionCost - duplicationCost;
    evidence?.push({ targetId: target.id, allyId: ally.id, score, preference: weightScore, urgency, vulnerability,
      contribution, interventionCost, duplicationCost });
    if (score > (best?.score ?? engagement)) best = { ...candidate, score };
  }
  if (evidence?.length) options.trace!.push({
    tick: options.tick, unitId: unit.id, action: best ? best.tauntCoverage ? 'prepare_taunt' : 'assist' : 'engage',
    targetId: best?.target.id ?? ordinary?.id ?? null, allyId: best?.ally.id, engagementScore: engagement, assistance: evidence,
  });
  return best;
}

export function prefersSuper(useful: number, basic: number, threshold: number, patience: boolean, fixed: boolean): boolean {
  return fixed || (useful > 0.02 && (patience || useful - basic >= threshold));
}
