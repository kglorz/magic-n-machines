import { CLASS_BALANCE } from '../classes';
import { hexDistance, hexNeighbors } from '../hex';
import type { AxialCoord, BattleUnitState } from '../types';
import { findAdvanceHex, findGuardPath, findLocalMeleeRoutes } from './pathfinding';
import { isUnitInvisible } from './state';

const effectiveHp = (unit: BattleUnitState) => (unit.hp + unit.shield) / unit.maxHp;
const byId = (a: BattleUnitState, b: BattleUnitState) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export function knightSelfShield(knight: BattleUnitState): number {
  const rate = knight.tier === 3 ? CLASS_BALANCE.knightShieldPctT3 : CLASS_BALANCE.knightShieldPctT1;
  return Math.round(knight.maxHp * rate);
}

export function knightTauntRadius(knight: BattleUnitState, tierOneOverride?: number): number {
  return knight.tier >= 2 ? CLASS_BALANCE.knightProvocationRadiusT2 :
    (tierOneOverride ?? CLASS_BALANCE.knightProvocationRadiusT1);
}

export function hitsUntilKnightTaunt(incomingAttackCount: number): number {
  const threshold = CLASS_BALANCE.knightProvocationEveryAttacks;
  return threshold - incomingAttackCount % threshold;
}

export function selectKnightBubble(units: readonly BattleUnitState[], knight: BattleUnitState) {
  if (knight.tier !== 3) return null;
  const amount = Math.round(knight.maxHp * CLASS_BALANCE.knightAllyShieldPctT3);
  let recipient: BattleUnitState | null = null;
  for (const ally of units) {
    if (!ally.alive || ally.team !== knight.team || ally === knight || ally.shield >= amount ||
      hexDistance(knight, ally) > CLASS_BALANCE.knightAllyShieldRadiusT3) continue;
    if (!recipient || (effectiveHp(ally) - effectiveHp(recipient) || ally.hp - recipient.hp || byId(ally, recipient)) < 0) {
      recipient = ally;
    }
  }
  return recipient ? { recipient, amount, granted: amount - recipient.shield } : null;
}

function isGuardAlly(ally: BattleUnitState, knight: BattleUnitState): boolean {
  return ally.alive && ally.team === knight.team && (ally.classId === 'mage' || ally.classId === 'archer');
}

export function planKnightGuard(units: readonly BattleUnitState[], knight: BattleUnitState) {
  const allies = units.filter((ally) => isGuardAlly(ally, knight));
  if (allies.length === 0) return null;
  // Stealthed enemies can block the attempted step at execution, but their
  // positions cannot inform the choice of assignment, route, or engagement.
  const visible = units.filter((unit) => unit.team === knight.team || !isUnitInvisible(unit));
  const byDistance = (a: BattleUnitState, b: BattleUnitState) => hexDistance(knight, a) - hexDistance(knight, b);
  const assigned = allies.find((ally) => ally.id === knight.guardTargetId);
  allies.sort((a, b) => Number(b === assigned) - Number(a === assigned) ||
    byDistance(a, b) || effectiveHp(a) - effectiveHp(b) || byId(a, b));
  const path = findGuardPath(visible, knight, allies);
  if (!path) return null;
  const enemies = visible.filter((unit) => unit.alive && unit.team !== knight.team);
  const meleeTarget = (target: BattleUnitState, best: BattleUnitState | null) =>
    !best || byDistance(target, best) < 0 || (byDistance(target, best) === 0 && byId(target, best) < 0);
  const attackTarget = () => {
    let best: BattleUnitState | null = null;
    for (const enemy of enemies) {
      if (hexDistance(knight, enemy) <= knight.range && meleeTarget(enemy, best)) best = enemy;
    }
    return best;
  };
  const leash = { center: path.ally, radius: CLASS_BALANCE.knightGuardLeash };
  if (hexDistance(knight, path.ally) > leash.radius) return { ...path, attackTarget };
  if (attackTarget()) return { ...path, step: null, attackTarget };
  const threats = enemies.filter((enemy) =>
    enemy.targetId === path.ally.id || hexDistance(enemy, path.ally) <= enemy.range);
  threats.sort((a, b) => byDistance(a, b) || byId(a, b));
  for (const threat of threats) {
    if (hexDistance(threat, path.ally) > leash.radius + knight.range) continue;
    const step = findAdvanceHex(visible, knight, threat, hexDistance(knight, threat), leash);
    if (step) return { ...path, step, attackTarget };
  }
  return { ...path, attackTarget };
}

interface KnightThreat {
  target: BattleUnitState;
  ally: BattleUnitState;
  urgency: number;
}

export interface KnightProtection extends KnightThreat {
  step: Readonly<AxialCoord> | null;
  steps: number;
  tauntCoverage?: boolean;
}

export function knightProtectionCandidates(
  units: readonly BattleUnitState[], knight: BattleUnitState, radius: number, canMove: boolean,
  canEnemyAttack?: (enemy: BattleUnitState) => boolean,
): KnightProtection[] {
  const allies = units.filter((ally) => isGuardAlly(ally, knight));
  if (!allies.length) return [];
  const visible = units.filter((unit) => unit.alive && !isUnitInvisible(unit));
  const enemies = visible.filter((unit) => unit.team !== knight.team);
  const nearTaunt = hitsUntilKnightTaunt(knight.incomingAttackCount) === 1;
  const incoming = nearTaunt ? enemies.filter((enemy) => enemy.targetId === knight.id &&
    enemy.freezeTicks <= 0 && enemy.stunTicks <= 0 && !enemy.activeCast?.locksBasicAttack &&
    canEnemyAttack?.(enemy) !== false) : [];
  const maxReach = Math.max(canMove ? CLASS_BALANCE.knightInterceptionSteps + knight.range : knight.range,
    incoming.length ? radius + Number(canMove) : 0);

  const threats: KnightThreat[] = [];
  for (const enemy of enemies) {
    if (hexDistance(knight, enemy) > maxReach) continue;
    for (const ally of allies) {
      const distance = hexDistance(enemy, ally);
      const targeting = enemy.targetId === ally.id;
      if (enemy.range <= 1 ? distance > 1 && (!targeting || distance > 2) : !targeting) continue;
      const attacking = targeting && distance <= enemy.range && enemy.freezeTicks <= 0 &&
        enemy.stunTicks <= 0 && !enemy.activeCast?.locksBasicAttack;
      threats.push({ target: enemy, ally, urgency: attacking ? 0 : distance <= 1 ? 1 : 2 });
    }
  }
  if (!threats.length) return [];

  // Hidden enemies are excluded from planning. The action loop checks the
  // real destination occupancy before committing the selected first step.
  const observedBoard = units.filter((unit) => unit.alive &&
    (unit.team === knight.team || !isUnitInvisible(unit)));
  const options = canMove && incoming.length ? hexNeighbors(knight.q, knight.r)
    .filter((cell) => !observedBoard.some((unit) => unit.q === cell.q && unit.r === cell.r)) : [];
  const exposed = (cell: AxialCoord) => incoming.some((enemy) => hexDistance(cell, enemy) <= enemy.range);
  const hasMelee = (cell: AxialCoord) => enemies.some((enemy) => hexDistance(cell, enemy) <= knight.range);
  const keepMelee = knight.actionCooldownTicks <= 0 && !knight.activeCast?.locksBasicAttack && hasMelee(knight);
  const routes = canMove ? findLocalMeleeRoutes(observedBoard, knight, enemies.filter((enemy) => {
    const distance = hexDistance(knight, enemy);
    return distance > knight.range && distance <= knight.range + CLASS_BALANCE.knightInterceptionSteps &&
      threats.some(({ target }) => target === enemy);
  }), CLASS_BALANCE.knightInterceptionSteps) : null;

  const plans: KnightProtection[] = [];
  for (const threat of threats) {
    const { target } = threat;
    const distance = hexDistance(knight, target);
    if (distance <= knight.range || (distance <= radius && exposed(knight))) {
      plans.push({ ...threat, step: null, steps: 0, tauntCoverage: distance <= radius && exposed(knight) });
      continue;
    }
    if (distance > radius) {
      const step = options.find((cell) => hexDistance(cell, target) <= radius && exposed(cell) &&
        (!keepMelee || hasMelee(cell)));
      if (step) {
        plans.push({ ...threat, step, steps: 1, tauntCoverage: true });
        continue;
      }
    }
    const route = routes?.get(target.id);
    if (route) plans.push({ ...threat, ...route });
  }
  return plans.sort((a, b) => a.urgency - b.urgency || effectiveHp(a.ally) - effectiveHp(b.ally) ||
    a.steps - b.steps || byId(a.target, b.target) || byId(a.ally, b.ally));
}

export function planKnightProtection(
  units: readonly BattleUnitState[], knight: BattleUnitState, radius: number, canMove: boolean,
  canEnemyAttack?: (enemy: BattleUnitState) => boolean,
): KnightProtection | null {
  const plans = knightProtectionCandidates(units, knight, radius, canMove, canEnemyAttack);
  const best = plans[0];
  if (!best) return null;
  return plans.find((plan) => plan.target.id === knight.protectionTargetId &&
    plan.ally.id === knight.protectionAllyId && plan.urgency === best.urgency) ?? best;
}
