import {
  AbilityCastId,
  CLASS_BALANCE,
  CLASS_DEFS,
  activeCombatRulesVersion,
  hasGameplayChange,
  MAGE_STATUS,
  SynergyTag,
  computeDominionDurationSec,
  computeEffectiveMoveSpeed,
  computeReflectionDamageBudget,
  computeTeamSynergyRanks,
  getAbilityCastConfig,
  getArcherRamp,
  getArcherSuper,
  getClassAbilityCastConfig,
  getClassAbilityCastId,
  getDefaultPSOProfile,
  getEligibleSkirmisherMoveBonus,
  getEligibleVanguardHpThreshold,
  getKnightReflectionCoeff,
  getKnightReflectionPresentation,
  isReflectEligibleDamageSource,
  msToCastTicks,
  resolveCastPhase,
} from './classes';
import { DIRECTION_MAP, vectorToDirection8 } from '../../engine/directions';
import {
  BATTLEFIELD_CONFIG,
  HEX_DIRS,
  axialToUnitXY,
  closestHexDir,
  getArcherBarrageRays,
  getFlowerCluster,
  hexDistance,
  hexKey,
  hexNeighbors,
  isAttackFromRear,
  isHexInTeamZone,
  isValidHex,
} from './hex';
import { SeededRNG } from './rng';
import {
  computeBasicRawDamage,
  computeDamageAfterDefense,
  getEffectiveAtk,
  getEffectiveAttackSpeedForUnit,
  getEffectiveCritChanceForUnit,
  predictBasicDamageOutcomes,
  predictHitOutcome,
  type PredictedBasicDamage,
} from './combat/damage';
import { offensiveOpportunity, focusValue, prevention, freezeOpportunity, castTimeCost } from './combat/abilityUtility';
import { findAdvanceHex, findReachableAlternatives } from './combat/pathfinding';
import { knightSelfShield, knightTauntRadius, planKnightGuard, planKnightProtection, selectKnightBubble } from './combat/knight';
import { CAMPAIGN_CONTROLLERS, combatPolicyIdentity, type CombatController, type CombatControllers } from './combat/controllerPolicy';
import { basicCombatTarget, chooseAssistance, preference, prefersSuper, spacingHex, type TacticalDecision } from './combat/tacticalController';
import {
  addEffect, addLog, buildBattleTelemetry, captureFitnessSnapshot, captureSnapshot,
  copyRecordedUnits, createTacticalTelemetry, createUnitTelemetry, expireVisualEffects,
} from './combat/recording';
import { isUnitInvisible, type SimContext, type SimulationOptions, type TargetingContext } from './combat/state';
import { MAX_TICKS, OVERCLOCK_TICKS, SUDDEN_DEATH_HARD_CAP, SUPER_WAIT_TICKS, TICKS_PER_SECOND } from './combat/timing';
import { applyTrainingOverrides, createBattleUnits, getKillStealthTicks, syncVanishTicks } from './combat/units';
import { getFactionResourceLabel, resolveTeamClassSide } from './factions';
import {
  ActiveCastState,
  AxialCoord,
  BattleResult,
  BattleSnapshot,
  BattleUnitState,
  ClassPSOProfile,
  DamageSourceKind,
  PSOWeights,
  PlacedUnit,
  PlayerFaction,
  RetaliationProjectileState,
  ShadowSlashTier3Event,
  Team,
} from './types';

export {
  computeBasicRawDamage,
  computeDamageAfterDefense,
  getEffectiveAttackSpeedForUnit,
  getEffectiveCritChanceForUnit,
  predictBasicDamageOutcomes,
  predictHitOutcome,
  type PredictedBasicDamage,
  type PredictedHitOutcome,
} from './combat/damage';

export type { BalanceOverrides, SimulationOptions, TrainingDemoConfig, TrainingDemoUnitOverride } from './combat/state';

const SHADOW_SLASH_EFFECT_TICKS = 8;

function getEffectiveUnitMoveSpeed(ctx: TargetingContext, unit: BattleUnitState): number {
  const stealthOverride = ctx.balanceOverrides?.assassinStealthMovePct
    ? (unit.tier >= 2 ? ctx.balanceOverrides.assassinStealthMovePct[1] : ctx.balanceOverrides.assassinStealthMovePct[0])
    : undefined;
  return computeEffectiveMoveSpeed({
    classId: unit.classId,
    tier: unit.tier,
    baseMoveSpeed: unit.moveSpeed,
    frenzyTicks: unit.frenzyTicks,
    vanishTicks: unit.vanishTicks,
    moveSlowTicks: unit.moveSlowTicks,
    skirmisherBonus: getEligibleSkirmisherMoveBonus(unit.classId, ctx.synergyRanks[unit.team]),
    openingMobilityMult: ctx.assassinExperiment === 'opening-mobility' && unit.initialVanishTicks > 0 ? 1.25 : 1,
    stealthMoveBonusOverride: stealthOverride,
  });
}

function coordinated(ctx: TargetingContext) {
  return !ctx.tacticalStage || ctx.tacticalStage === 'coordinated' || ctx.tacticalStage === 'mana';
}

function costsEnabled(ctx: TargetingContext, controller: CombatController) {
  return controller === 'advanced' && ctx.tacticalStage !== 'original' && ctx.tacticalStage !== 'ability';
}

function getMoveTicks(ctx: TargetingContext, unit: BattleUnitState): number {
  const effectiveSpeed = getEffectiveUnitMoveSpeed(ctx, unit);
  if (effectiveSpeed <= 0) return 1_000_000;
  return Math.max(1, Math.round(1000 / effectiveSpeed / CLASS_BALANCE.tickMs));
}

function rescaleMoveCooldown(ctx: SimContext, unit: BattleUnitState, prevInterval: number): void {
  if (!unit.alive || unit.moveCooldownTicks <= 0) return;
  const nextInterval = getMoveTicks(ctx, unit);
  if (nextInterval === prevInterval || prevInterval <= 0) return;
  unit.moveCooldownTicks = Math.max(1, Math.round((unit.moveCooldownTicks * nextInterval) / prevInterval));
}

function buildActiveCastState(
  unit: BattleUnitState,
  abilityId: AbilityCastId,
  startedTick: number,
  durationTicks: number,
  currentTick: number
): ActiveCastState {
  const cfg = getAbilityCastConfig(abilityId);
  const elapsedTicks = Math.max(0, currentTick - startedTick);
  return {
    abilityId,
    kind: cfg.kind,
    phase: resolveCastPhase(cfg, elapsedTicks * CLASS_BALANCE.tickMs),
    startedTick,
    durationTicks,
    remainingTicks: Math.max(0, durationTicks - elapsedTicks),
    locksMovement: cfg.locksMovement,
    locksBasicAttack: cfg.locksBasicAttack,
    lockedHex: { q: unit.q, r: unit.r },
  };
}

function clearUnitCastState(ctx: SimContext, unit: BattleUnitState): void {
  unit.activeCast = null;
  ctx.moveLockUntilTickByUnitId.delete(unit.id);
  ctx.pendingPassiveLockByUnitId.delete(unit.id);
}

function isUnitMovementLockedByCast(ctx: SimContext, unit: BattleUnitState): boolean {
  if (unit.activeCast?.locksMovement) return true;
  const until = ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0;
  return until > ctx.tick;
}

function startActiveCast(ctx: SimContext, unit: BattleUnitState, abilityId: AbilityCastId): void {
  if (!unit.alive) return;
  const cfg = getAbilityCastConfig(abilityId);
  const durationTicks = msToCastTicks(cfg.movementLockDurationMs, CLASS_BALANCE.tickMs);
  if (!cfg.locksMovement || durationTicks <= 0) return;

  const lockEndTick = ctx.tick + durationTicks;
  const prevMoveLockEnd = ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0;
  if (lockEndTick > prevMoveLockEnd) {
    ctx.moveLockUntilTickByUnitId.set(unit.id, lockEndTick);
  }

  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.stationaryCasts = (ut.stationaryCasts ?? 0) + 1;
  }

  // If a passive triggers while a stationary Super is still resolving, preserve the Super's
  // attack/super lock cleanly and resume any leftover passive movement lock after the Super finishes.
  if (unit.activeCast && unit.activeCast.kind === 'super' && cfg.kind === 'passive') {
    const superEndTick = unit.activeCast.startedTick + unit.activeCast.durationTicks;
    if (lockEndTick > superEndTick) {
      ctx.pendingPassiveLockByUnitId.set(unit.id, {
        abilityId,
        startedTick: ctx.tick,
        durationTicks,
      });
    }
    return;
  }

  ctx.pendingPassiveLockByUnitId.delete(unit.id);
  unit.activeCast = buildActiveCastState(unit, abilityId, ctx.tick, durationTicks, ctx.tick);
}

function refreshUnitActiveCast(ctx: SimContext, unit: BattleUnitState): void {
  if (!unit.activeCast) {
    if ((ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0) <= ctx.tick) {
      ctx.moveLockUntilTickByUnitId.delete(unit.id);
    }
    return;
  }

  const elapsedTicks = ctx.tick - unit.activeCast.startedTick;
  if (elapsedTicks >= unit.activeCast.durationTicks) {
    const pending = ctx.pendingPassiveLockByUnitId.get(unit.id);
    ctx.pendingPassiveLockByUnitId.delete(unit.id);
    if (pending && ctx.tick < pending.startedTick + pending.durationTicks) {
      unit.activeCast = buildActiveCastState(
        unit,
        pending.abilityId,
        pending.startedTick,
        pending.durationTicks,
        ctx.tick
      );
    } else {
      unit.activeCast = null;
      if ((ctx.moveLockUntilTickByUnitId.get(unit.id) ?? 0) <= ctx.tick) {
        ctx.moveLockUntilTickByUnitId.delete(unit.id);
      }
    }
    return;
  }

  const cfg = getAbilityCastConfig(unit.activeCast.abilityId);
  unit.activeCast.remainingTicks = unit.activeCast.durationTicks - elapsedTicks;
  unit.activeCast.phase = resolveCastPhase(cfg, elapsedTicks * CLASS_BALANCE.tickMs);
  unit.activeCast.lockedHex = { q: unit.q, r: unit.r };
}

function clearVanish(unit: BattleUnitState): void {
  unit.initialVanishTicks = 0;
  unit.killVanishTicks = 0;
  unit.vanishTicks = 0;
  unit.vanishBonusReady = false;
}

function cancelKillVanish(ctx: SimContext, unit: BattleUnitState, action: string): void {
  if (unit.killVanishTicks <= 0) return;
  const prevInterval = getMoveTicks(ctx, unit);
  const wasInvisible = isUnitInvisible(unit);
  unit.killVanishTicks = 0;
  syncVanishTicks(unit);
  rescaleMoveCooldown(ctx, unit, prevInterval);
  if (wasInvisible && !isUnitInvisible(unit)) {
    addEffect(ctx, { type: 'stealth_end', team: unit.team, classId: unit.classId, sourceId: unit.id, q: unit.q, r: unit.r, ttlTicks: 8 });
  }
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)} loses kill-triggered invisibility after ${action}`, unit.id);
  }
}

function revealOpeningVanish(ctx: SimContext, unit: BattleUnitState, deferPresentation = false): void {
  if (!hasGameplayChange('protection') || unit.initialVanishTicks <= 0) return;
  const prevInterval = deferPresentation ? 0 : getMoveTicks(ctx, unit);
  unit.initialVanishTicks = 0;
  syncVanishTicks(unit);
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)}'s initial invisibility ends after a hit`, unit.id);
  }
  if (!deferPresentation) finishOpeningReveal(ctx, unit, prevInterval);
}

function finishOpeningReveal(ctx: SimContext, unit: BattleUnitState, prevInterval: number): void {
  rescaleMoveCooldown(ctx, unit, prevInterval);
  if (!isUnitInvisible(unit)) {
    addEffect(ctx, { type: 'stealth_end', team: unit.team, classId: unit.classId, sourceId: unit.id, q: unit.q, r: unit.r, ttlTicks: 8 });
  }
}

function activateKillVanish(ctx: SimContext, unit: BattleUnitState, prevInterval = getMoveTicks(ctx, unit)): void {
  unit.killVanishTicks = getKillStealthTicks(unit.tier, ctx.balanceOverrides);
  unit.vanishBonusReady = unit.tier >= 2;
  syncVanishTicks(unit);
  rescaleMoveCooldown(ctx, unit, prevInterval);
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) {
      ut.passiveActivations += 1;
      ut.killStealthActivations = (ut.killStealthActivations ?? 0) + 1;
    }
  }
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = null;
    }
  }
  if (ctx.recordLogs) {
    const side = resolveTeamClassSide(unit.team, ctx.playerFaction);
    addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)} activates kill-triggered ${CLASS_DEFS.assassin.passiveName[side]}`, unit.id);
  }
  addEffect(ctx, { type: 'aoe_ring', team: unit.team, classId: unit.classId, sourceId: unit.id, q: unit.q, r: unit.r, ttlTicks: 12 });
}

function endVanish(ctx: SimContext, reason: 'Sudden Death' | 'combat end'): void {
  for (const unit of ctx.units) {
    if (unit.classId !== 'assassin') continue;
    const prevInterval = getMoveTicks(ctx, unit);
    if (ctx.recordLogs && isUnitInvisible(unit)) {
      const side = resolveTeamClassSide(unit.team, ctx.playerFaction);
      addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)}'s ${CLASS_DEFS.assassin.passiveName[side]} ends at ${reason}`, unit.id);
    }
    clearVanish(unit);
    rescaleMoveCooldown(ctx, unit, prevInterval);
  }
}

function unitLabel(u: BattleUnitState, playerFaction: PlayerFaction = 'magic'): string {
  const side = resolveTeamClassSide(u.team, playerFaction);
  const name = side === 'player' ? CLASS_DEFS[u.classId].playerName : CLASS_DEFS[u.classId].aiName;
  return `${name} T${u.tier}`;
}

function gainEnergy(unit: BattleUnitState, amount: number) {
  if (!unit.alive) return;
  unit.energy = Math.min(unit.maxEnergy, unit.energy + amount);
}

function getDominionTicks(ctx: SimContext, source: BattleUnitState, durationSec: number): number {
  const effectiveSec = computeDominionDurationSec(source.classId, ctx.synergyRanks[source.team], durationSec);
  return Math.round(effectiveSec * TICKS_PER_SECOND);
}

function getVanguardThreshold(ctx: SimContext, unit: BattleUnitState): number | null {
  const threshold = getEligibleVanguardHpThreshold(unit.classId, ctx.synergyRanks[unit.team]);
  if (threshold === null || !ctx.balanceOverrides?.vanguardThresholds) return threshold;
  const rank = ctx.synergyRanks[unit.team].vanguard;
  return rank === 3 ? ctx.balanceOverrides.vanguardThresholds[1] : rank === 2 ? ctx.balanceOverrides.vanguardThresholds[0] : null;
}

function clearTaunt(unit: BattleUnitState): void {
  unit.tauntTicks = 0;
  unit.tauntDurationTicks = undefined;
  unit.tauntSourceId = null;
}

function applyProvocation(ctx: SimContext, knight: BattleUnitState) {
  knight.incomingAttackCount += 1;
  if (knight.incomingAttackCount % CLASS_BALANCE.knightProvocationEveryAttacks !== 0) return;
  const radius = knightTauntRadius(knight, ctx.balanceOverrides?.knightProvocationRadiusT1);
  const baseDuration = knight.tier >= 2
    ? CLASS_BALANCE.knightProvocationDurationT2Sec
    : CLASS_BALANCE.knightProvocationDurationT1Sec;
  const duration = getDominionTicks(ctx, knight, baseDuration);
  let affected = 0;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== knight.team && !isUnitInvisible(enemy) && hexDistance(knight, enemy) <= radius) {
      if (duration >= enemy.tauntTicks) {
        enemy.tauntTicks = duration;
        enemy.tauntDurationTicks = duration;
        enemy.tauntSourceId = knight.id;
      }
      affected += 1;
    }
  }
  if (affected > 0) {
    if (ctx.recordTelemetry) {
      const kt = ctx.telemetryMap.get(knight.id);
      if (kt) {
        kt.passiveActivations += 1;
        kt.tauntActivations = (kt.tauntActivations ?? 0) + 1;
        kt.tauntAffectedEnemies = (kt.tauntAffectedEnemies ?? 0) + affected;
      }
    }
    startActiveCast(ctx, knight, 'knight_passive_taunt');
    addEffect(ctx, {
      type: 'taunt_ring',
      team: knight.team,
      classId: knight.classId,
      casterTier: knight.tier,
      sourceId: knight.id,
      q: knight.q,
      r: knight.r,
      radiusHexes: radius,
      ttlTicks: 9,
    });
    const knightSide = resolveTeamClassSide(knight.team, ctx.playerFaction);
    addLog(ctx, knight.team, 'status', `${unitLabel(knight, ctx.playerFaction)} activates ${CLASS_DEFS.knight.passiveName[knightSide]} and provokes ${affected} nearby ${affected === 1 ? 'enemy' : 'enemies'}`, knight.id);
  }
}

function getWeightsForUnit(ctx: SimContext, unit: BattleUnitState): PSOWeights {
  return unit.team === 'player' ? ctx.playerWeights[unit.classId] : ctx.aiWeights[unit.classId];
}

function getActionIntervalTicks(ctx: SimContext, unit: BattleUnitState): number {
  return Math.max(2, Math.round(TICKS_PER_SECOND / getEffectiveAttackSpeedForUnit(unit, ctx.synergyRanks[unit.team])));
}

function getOccupiedSet(ctx: SimContext, excludeId?: string): Set<string> {
  const set = new Set<string>();
  for (const u of ctx.units) {
    if (u.alive && u.id !== excludeId) {
      set.add(hexKey(u.q, u.r));
    }
  }
  return set;
}

function getUnitAtHex(ctx: SimContext, q: number, r: number): BattleUnitState | undefined {
  return ctx.units.find((u) => u.alive && u.q === q && u.r === r);
}

function normalizeSpreadAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function getMageSplashTargets(ctx: TargetingContext, unit: BattleUnitState, target: BattleUnitState): BattleUnitState[] {
  const srcPt = axialToUnitXY(unit.q, unit.r);
  const tgtPt = axialToUnitXY(target.q, target.r);
  const dx = tgtPt.x - srcPt.x;
  const dy = tgtPt.y - srcPt.y;
  const travelDir = Math.hypot(dx, dy) > 1e-6
    ? vectorToDirection8(dx, dy)
    : vectorToDirection8(axialToUnitXY(HEX_DIRS[unit.facingDir].q, HEX_DIRS[unit.facingDir].r).x, axialToUnitXY(HEX_DIRS[unit.facingDir].q, HEX_DIRS[unit.facingDir].r).y);
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const count = unit.tier >= 2 ? CLASS_BALANCE.mageSplashHexesT2 : CLASS_BALANCE.mageSplashHexesT1;
  const splashDirs = HEX_DIRS.map((offset, dir) => {
    const pt = axialToUnitXY(offset.q, offset.r);
    const angle = Math.atan2(pt.y, pt.x);
    const diff = normalizeSpreadAngleDiff(angle, travelRad);
    const score = Math.abs(diff) + (diff < 0 ? 0.005 : 0);
    return { dir, score };
  })
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map((item) => item.dir);
  const splashHexes = splashDirs.map((dir) => ({ q: target.q + HEX_DIRS[dir].q, r: target.r + HEX_DIRS[dir].r }));
  return ctx.units.filter((enemy) =>
    enemy.alive && enemy.team !== unit.team && enemy.id !== target.id &&
    splashHexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
  );
}

function getEffectiveCritChance(ctx: TargetingContext, attacker: BattleUnitState): number {
  return getEffectiveCritChanceForUnit(attacker, ctx.synergyRanks[attacker.team]);
}

function getBasicDamageOutcomes(ctx: TargetingContext, attacker: BattleUnitState, target: BattleUnitState): PredictedBasicDamage {
  return predictBasicDamageOutcomes(attacker, target, ctx.synergyRanks[attacker.team]);
}

function scoreTargetPool(
  ctx: TargetingContext,
  unit: BattleUnitState,
  pool: BattleUnitState[],
  weights: PSOWeights,
  controller: CombatController = 'advanced',
): BattleUnitState {
  let candidates = pool;
  const invisible = isUnitInvisible(unit);
  const improvedTactics = controller === 'advanced' || hasGameplayChange('tactics');
  const costs = costsEnabled(ctx, controller);
  if (unit.attackCount === 0 && candidates.length > 1 && !invisible) {
    let minFirstDist = Infinity;
    for (const e of candidates) {
      const d = hexDistance(unit, e);
      if (d < minFirstDist) minFirstDist = d;
    }
    candidates = candidates.filter((e) => hexDistance(unit, e) === minFirstDist);
  }
  if (candidates.length === 1) return candidates[0];

  let minDist = Infinity;
  let maxDist = -Infinity;
  let minHpRatio = Infinity;
  let maxHpRatio = -Infinity;
  let minThreat = Infinity;
  let maxThreat = -Infinity;

  const frontlineKnight = unit.classId === 'knight' && (controller === 'advanced' || hasGameplayChange('frontline'));
  const alliedUnits = unit.classId === 'knight'
    ? ctx.units.filter((ally) => ally.alive && ally.team === unit.team)
    : [];
  const weakestAlly = Math.max(0, ...alliedUnits.map((ally) => 1 - ally.hp / ally.maxHp));
  const entries = candidates.map((e) => {
    const dist = hexDistance(unit, e);
    const hpRatio = e.hp / e.maxHp;
    const threat = e.atk * e.baseAtkSpeed + (e.tier - 1) * 0.5;
    if (dist < minDist) minDist = dist;
    if (dist > maxDist) maxDist = dist;
    if (hpRatio < minHpRatio) minHpRatio = hpRatio;
    if (hpRatio > maxHpRatio) maxHpRatio = hpRatio;
    if (threat < minThreat) minThreat = threat;
    if (threat > maxThreat) maxThreat = threat;
    return { e, dist, hpRatio, threat };
  });

  const distSpan = Math.max(1, maxDist - minDist);
  const hpSpan = Math.max(1e-6, maxHpRatio - minHpRatio);
  const threatSpan = Math.max(1e-6, maxThreat - minThreat);

  let best = entries[0].e;
  let bestScore = -Infinity;

  for (const item of entries) {
    const nearNorm = maxDist === minDist ? 1 : 1 - (item.dist - minDist) / distSpan;
    const lowNorm = maxHpRatio === minHpRatio ? 1 : 1 - (item.hpRatio - minHpRatio) / hpSpan;
    const threatNorm = maxThreat === minThreat ? 0.5 : (item.threat - minThreat) / threatSpan;

    let features: ReturnType<typeof offensiveOpportunity> | undefined;
    let projectedHit: PredictedBasicDamage | undefined;
    let opportunityCost = 0;
    const nearestWeight = invisible ? 0.05 : 0.2;
    let score = nearestWeight * nearNorm + 0.1 * lowNorm + 0.1 * threatNorm;
    if (improvedTactics && item.e.id === unit.targetId && item.dist <= unit.range) score += 0.08;
    if (controller === 'advanced' && ctx.tacticalStage !== 'original' && item.dist <= unit.range) {
      projectedHit = getBasicDamageOutcomes(ctx, unit, item.e);
      const f = features = offensiveOpportunity(ctx, unit, item.e, 0, projectedHit);
      const finishing = unit.classId === 'assassin' ? preference(weights, 'w_execute') :
        unit.classId === 'archer' ? preference(weights, 'w_effectiveDamage') : 0.5;
      score += (0.24 + 0.42 * finishing) * f.execution + 0.08 * f.threat + 0.25 * f.direct;
      if (coordinated(ctx) && unit.actionCooldownTicks <= 0 && f.execution < 1) {
        score += 0.16 * focusValue(ctx, unit, item.e, f.direct);
      }
      score += f.healing + 0.08 * f.ramp + 0.12 * f.frenzy + finishing * f.reset * 0.2;
      if (unit.classId === 'assassin') score += f.stealth * preference(weights, 'w_backline') * 0.18;
    }
    switch (unit.classId) {
      case 'knight': {
        const tauntRadius = knightTauntRadius(unit, ctx.balanceOverrides?.knightProvocationRadiusT1);
        const alliesThreatened = alliedUnits.filter((ally) =>
          (!frontlineKnight || (item.dist <= unit.range && item.e.targetId === ally.id)) &&
          hexDistance(ally, item.e) <= Math.max(1, item.e.range)).length;
        const zoneEnemies = entries.filter((other) => hexDistance(item.e, other.e) <= tauntRadius).length;
        const zoneCoverage = Math.min(1, Math.max(0, zoneEnemies - 1) / 3);
        const allyProtection = Math.min(
          1,
          (alliesThreatened / Math.max(1, alliedUnits.length)) * (0.5 + 0.5 * weakestAlly) * (0.85 + 0.15 * zoneCoverage)
        );
        score += (0.2 + 0.6 * preference(weights, 'w_allyProtection')) * allyProtection;
        score += (0.2 + 0.6 * preference(weights, 'w_engagement')) * nearNorm;
        if (improvedTactics && !frontlineKnight && item.dist <= tauntRadius + 2) {
          let backlineThreat = 0;
          for (const ally of alliedUnits) {
            if (ally.range <= 1 || hexDistance(unit, ally) > tauntRadius) continue;
            const reach = Math.max(2, item.e.range);
            const distance = hexDistance(ally, item.e);
            if (distance > reach) continue;
            const vulnerability = 1 - (ally.hp + ally.shield) / ally.maxHp;
            const urgency = (reach + 1 - distance) / reach;
            backlineThreat = Math.max(backlineThreat, urgency * (0.55 + 0.45 * Math.max(0, vulnerability)));
          }
          score += (0.15 + 0.7 * preference(weights, 'w_allyProtection')) * backlineThreat;
        }
        break;
      }
      case 'barbarian': {
        const clusteredEnemies = ctx.units.filter((other) => other.alive && other.team !== unit.team &&
          (controller === 'legacy' || !isUnitInvisible(other)) && hexDistance(item.e, other) <= 1).length;
        const cluster = Math.min(1, Math.max(0, clusteredEnemies - 1) / 3);
        score += (0.2 + 0.6 * preference(weights, 'w_cluster')) * cluster;
        score += (0.2 + 0.6 * preference(weights, 'w_nearest')) * nearNorm;
        break;
      }
      case 'assassin': {
        const hit = projectedHit ?? getBasicDamageOutcomes(ctx, unit, item.e);
        const { normal, critical, critChance } = hit;
        let execution = critChance * Number(critical >= item.e.hp) + (1 - critChance) * Number(normal >= item.e.hp);
        const missingRatio = Math.max(0, item.e.maxHp - item.e.hp) / Math.max(1, item.e.maxHp);
        const weakenedScore = Math.min(1, missingRatio * 1.15);
        let superExecuteBonus = 0;
        if (unit.energy >= unit.maxEnergy) {
          const superBase = ctx.balanceOverrides?.assassinSuperRaw
            ? (unit.tier >= 3 ? ctx.balanceOverrides.assassinSuperRaw[1] : ctx.balanceOverrides.assassinSuperRaw[0])
            : (unit.tier >= 3 ? CLASS_BALANCE.assassinSuperRawT3 : CLASS_BALANCE.assassinSuperRawT1);
          const missingPct = ctx.balanceOverrides?.assassinSuperMissingHpPct ?? CLASS_BALANCE.assassinSuperMissingHpPct;
          const superRaw = computeShadowSlashRawDamage(item.e, superBase, missingPct);
          const ignoreDef = unit.tier === 3 ? CLASS_BALANCE.assassinSuperIgnoreDefT3 : 0;
          const sNormal = predictHitOutcome(item.e, superRaw, ignoreDef).actualHpLost;
          const sCrit = predictHitOutcome(item.e, Math.ceil(superRaw * CLASS_BALANCE.criticalDamageMultiplier), ignoreDef).actualHpLost;
          superExecuteBonus = critChance * Number(sCrit >= item.e.hp) + (1 - critChance) * Number(sNormal >= item.e.hp);
        }
        execution = Math.min(1, Math.max(execution, 0.5 * superExecuteBonus + 0.25 * weakenedScore));
        let backline = item.e.range > 1 ? 1 : 0.15;
        if (invisible && unit.vanishTicks > 0 && item.e.range > 1) {
          const moveTicks = getMoveTicks(ctx, unit);
          const etaTicks = Math.max(0, item.dist - unit.range) * moveTicks;
          backline *= etaTicks <= unit.vanishTicks ? 1 : 0.72;
          if (costs && etaTicks > unit.vanishTicks) {
            const f = offensiveOpportunity(ctx, unit, item.e, etaTicks, hit);
            features = f;
            opportunityCost = (1 - f.uptime) * (0.15 + 0.1 * f.readiness) * (1 - f.execution);
            score -= opportunityCost;
          }
        }
        score += (0.2 + 0.6 * preference(weights, 'w_execute')) * execution;
        score += (0.2 + 0.6 * preference(weights, 'w_backline')) * backline;
        if (improvedTactics) {
          const damage = (normal * (1 - critChance) + critical * critChance) / item.e.maxHp;
          score += 0.25 * damage + (item.dist <= unit.range ? 0.08 : 0);
        }
        break;
      }
      case 'archer': {
        const { normal, critical, normalHit, criticalHit, critChance } = projectedHit ?? getBasicDamageOutcomes(ctx, unit, item.e);
        const maxHp = Math.max(1, item.e.maxHp);
        const effectiveDamage = Math.min(1, (normal / maxHp) * (1 - critChance) + (critical / maxHp) * critChance);
        const reflectRisk = predictExpectedReflectionRisk(unit, item.e, normalHit, criticalHit, critChance);
        score += (0.2 + 0.6 * preference(weights, 'w_effectiveDamage')) * effectiveDamage;
        score -= 0.25 * reflectRisk;
        break;
      }
      case 'mage': {
        const { normalHit, criticalHit, critChance } = projectedHit ?? getBasicDamageOutcomes(ctx, unit, item.e);
        const directReflectRisk = predictExpectedReflectionRisk(unit, item.e, normalHit, criticalHit, critChance);
        const ratio = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
        const raw = getEffectiveAtk(unit) * ratio;
        const splashDamage = getMageSplashTargets(ctx, unit, item.e).reduce((sum, splashTarget) => {
          if (controller === 'advanced' && isUnitInvisible(splashTarget)) return sum;
          const outcome = predictHitOutcome(splashTarget, raw);
          return sum + outcome.actualHpLost / Math.max(1, splashTarget.maxHp);
        }, 0);
        score += (0.2 + 0.6 * preference(weights, 'w_splash')) * Math.min(1, splashDamage / 2);
        score -= 0.2 * directReflectRisk;
        break;
      }
    }

    ctx.targetOptions?.push({ targetId: item.e.id, distance: item.dist, score, features, opportunityCost });
    if (
      score > bestScore + 1e-6 ||
      (Math.abs(score - bestScore) <= 1e-6 &&
        (item.dist < hexDistance(unit, best) ||
          (item.dist === hexDistance(unit, best) && item.e.id < best.id)))
    ) {
      bestScore = score;
      best = item.e;
    }
  }

  return best;
}

function visibleTaunter(units: readonly BattleUnitState[], unit: BattleUnitState): BattleUnitState | undefined {
  if (unit.tauntTicks <= 0 || !unit.tauntSourceId) return undefined;
  return units.find((enemy) => enemy.id === unit.tauntSourceId && enemy.alive &&
    enemy.team !== unit.team && !isUnitInvisible(enemy));
}

export function selectTarget(ctx: TargetingContext, unit: BattleUnitState, weights: PSOWeights,
  controller: CombatController = 'advanced',
): BattleUnitState | null {
  const taunter = visibleTaunter(ctx.units, unit);
  if (taunter) return taunter;
  if (controller === 'basic') return basicCombatTarget(ctx.units, unit);
  const aliveEnemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  if (aliveEnemies.length === 0) return null;

  const visibleEnemies = aliveEnemies.filter((enemy) => !isUnitInvisible(enemy));
  // Invisible Assassins cannot be direct targets. Area attacks still use all living enemies.
  if (visibleEnemies.length === 0) return null;

  if (unit.classId === 'knight' && (controller === 'advanced' || hasGameplayChange('frontline'))) {
    const melee = visibleEnemies.filter((enemy) => hexDistance(unit, enemy) <= unit.range);
    if (melee.length) return scoreTargetPool(ctx, unit, melee, weights, controller);
  }
  const initialPick = scoreTargetPool(ctx, unit, visibleEnemies, weights, controller);
  if (hexDistance(unit, initialPick) <= unit.range || visibleEnemies.length === 1) {
    return initialPick;
  }

  // Only check BFS reachability when the preferred target is currently out of range
  const reachableEnemies = findReachableAlternatives(ctx.units, unit, initialPick, visibleEnemies);
  if (!reachableEnemies?.length) {
    return initialPick;
  }
  return scoreTargetPool(ctx, unit, reachableEnemies, weights, controller);
}

export function selectOpeningTarget(
  unitId: string,
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  playerWeights: ClassPSOProfile,
  aiWeights: ClassPSOProfile,
  controllers: CombatControllers = CAMPAIGN_CONTROLLERS,
): BattleUnitState | null {
  const units = createBattleUnits(playerFormation, aiFormation);
  const unit = units.find((candidate) => candidate.id === unitId);
  if (!unit) return null;

  const synergyRanks = {
    player: computeTeamSynergyRanks(playerFormation),
    ai: computeTeamSynergyRanks(aiFormation),
  };
  const weights = unit.team === 'player' ? playerWeights : aiWeights;
  const controller = controllers[unit.team];
  const ordinary = selectTarget({ units, synergyRanks }, unit, weights[unit.classId], controller);
  if (controller === 'advanced') {
    return chooseAssistance({
      units, unit, ordinary, weights: weights[unit.classId], tick: 0,
      canMove: true, canAttack: true, canEnemyAttack: () => true,
    })?.target ?? ordinary;
  }
  if (controller === 'legacy' && unit.classId === 'knight' && hasGameplayChange('protection')) {
    if (hasGameplayChange('frontline')) {
      const response = planKnightProtection(units, unit, knightTauntRadius(unit), true);
      if (response) return response.target;
    } else {
      const guard = planKnightGuard(units, unit);
      if (guard) return guard.attackTarget();
    }
  }
  return ordinary;
}

const SQRT3 = Math.sqrt(3);
const RETALIATION_STEP_UNIT_XY = (CLASS_BALANCE.retaliationProjectileSpeedHexPerSec / TICKS_PER_SECOND) * SQRT3;

function unitXYToAxial(x: number, y: number): AxialCoord {
  const r = -y / 1.5;
  const q = x / SQRT3 - r / 2;
  return { q, r };
}

function predictExpectedReflectionRisk(
  attacker: Pick<BattleUnitState, 'hp' | 'shield'>,
  defender: Pick<BattleUnitState, 'shield' | 'reflectiveShield' | 'reflectiveShieldPct'>,
  normalHitTotal: number,
  critHitTotal: number,
  critChance: number
): number {
  const reflectiveCap = Math.max(0, defender.reflectiveShield ?? 0);
  const reflectionPct = Math.max(0, defender.reflectiveShieldPct ?? 0);
  if (reflectiveCap <= 0 || reflectionPct <= 0) return 0;

  const nonReflective = Math.max(0, defender.shield - reflectiveCap);
  const absNorm = Math.min(defender.shield, normalHitTotal);
  const reflAbsNorm = Math.max(0, Math.min(reflectiveCap, absNorm - nonReflective));
  const absCrit = Math.min(defender.shield, critHitTotal);
  const reflAbsCrit = Math.max(0, Math.min(reflectiveCap, absCrit - nonReflective));

  const budgetNorm = computeReflectionDamageBudget(reflAbsNorm, reflectionPct);
  const budgetCrit = computeReflectionDamageBudget(reflAbsCrit, reflectionPct);
  const expectedBudget = budgetNorm * (1 - critChance) + budgetCrit * critChance;
  const netHpRisk = Math.max(0, expectedBudget - Math.max(0, attacker.shield));
  return Math.min(1, netHpRisk / Math.max(1, attacker.hp));
}

function formatDamagePopupText(amount: number): string {
  if (Number.isInteger(amount)) return `${amount}`;
  return `${+amount.toFixed(1)}`;
}

function clearReflectiveShieldState(unit: BattleUnitState): void {
  unit.reflectiveShield = 0;
  unit.reflectiveShieldPct = 0;
  unit.reflectiveShieldOwnerId = null;
  if (unit.reflectiveShieldTicks !== undefined) unit.reflectiveShieldTicks = 0;
}

function spendAllyShield(ctx: SimContext, recipient: BattleUnitState, amount: number, credit: boolean): void {
  const grants = ctx.allyShieldCredits.get(recipient.id);
  if (!grants) return;
  while (grants.length && amount > 1e-6) {
    const grant = grants[0];
    const used = Math.min(amount, grant.amount);
    if (credit) {
      const stats = ctx.telemetryMap.get(grant.sourceId)!;
      stats.shieldAbsorbedForAllies += used;
      stats.allyProtectionValue += used;
    }
    grant.amount -= used;
    amount -= used;
    if (grant.amount <= 1e-6) grants.shift();
  }
  if (!grants.length) ctx.allyShieldCredits.delete(recipient.id);
}

function recordShieldAbsorption(ctx: SimContext, recipient: BattleUnitState, total: number, ordinary: number): void {
  if (!ctx.recordTelemetry) return;
  const stats = ctx.telemetryMap.get(recipient.id);
  if (stats) stats.shieldAbsorbed += total;
  if (hasGameplayChange('protection')) {
    spendAllyShield(ctx, recipient, ordinary, true);
  } else {
    const source = ctx.shieldSourceByUnitId.get(recipient.id);
    const sourceStats = source && source !== recipient.id ? ctx.telemetryMap.get(source) : undefined;
    if (sourceStats) {
      sourceStats.shieldAbsorbedForAllies += total;
      sourceStats.allyProtectionValue += total;
    }
  }
}

function handleUnitEliminated(
  ctx: SimContext,
  defender: BattleUnitState,
  killer: BattleUnitState | null,
  opts: { batchedStrike?: boolean; isReflection?: boolean; reflectionLabel?: string; hpLostForLog?: number; shieldAbsorbedForLog?: number }
): void {
  defender.hp = 0;
  defender.alive = false;
  defender.shield = 0;
  defender.shieldTicks = 0;
  clearReflectiveShieldState(defender);
  clearTaunt(defender);
  clearUnitCastState(ctx, defender);
  ctx.shieldSourceByUnitId.delete(defender.id);
  ctx.allyShieldCredits.delete(defender.id);
  ctx.stunSourceByUnitId.delete(defender.id);
  ctx.freezeSourceByUnitId.delete(defender.id);
  ctx.shatterSourceByUnitId.delete(defender.id);
  for (const other of ctx.units) {
    if (other.alive && other.tauntSourceId === defender.id) {
      clearTaunt(other);
    }
  }
  if (ctx.recordTelemetry && !ctx.diedAtTickByUnitId.has(defender.id)) {
    ctx.diedAtTickByUnitId.set(defender.id, ctx.tick);
  }
  if (defender.classId === 'assassin') clearVanish(defender);

  if (killer) {
    killer.kills += 1;
    ctx.unitLastKillTick.set(killer.id, ctx.tick);
    if (ctx.recordTelemetry) {
      const killerT = ctx.telemetryMap.get(killer.id);
      if (killerT) {
        killerT.kills += 1;
        if (opts.isReflection) {
          killerT.reflectedKills = (killerT.reflectedKills ?? 0) + 1;
        }
      }
    }
    if (!opts.isReflection && killer.alive && !opts.batchedStrike) {
      gainEnergy(killer, CLASS_BALANCE.eliminationEnergyGain);
      if (killer.classId === 'assassin') activateKillVanish(ctx, killer);
    }
    if (opts.isReflection && opts.reflectionLabel) {
      addLog(ctx, killer.team, 'kill', `${unitLabel(killer, ctx.playerFaction)}'s ${opts.reflectionLabel} eliminated ${unitLabel(defender, ctx.playerFaction)}`, killer.id, defender.id);
    } else {
      addLog(ctx, killer.team, 'kill', `${unitLabel(killer, ctx.playerFaction)} eliminated ${unitLabel(defender, ctx.playerFaction)}`, killer.id, defender.id);
    }
  } else {
    addLog(ctx, defender.team === 'player' ? 'ai' : 'player', 'kill', `${unitLabel(defender, ctx.playerFaction)} was eliminated`, undefined, defender.id);
  }

  if (ctx.recordTelemetry && defender.range > 1) {
    const hasUnengagedKnight = ctx.units.some((ally) => {
      if (!ally.alive || ally.team !== defender.team || ally.classId !== 'knight') return false;
      const kt = ctx.telemetryMap.get(ally.id);
      return (kt?.allyProtectionValue ?? 0) === 0;
    });
    if (hasUnengagedKnight) {
      ctx.tactical.byTeam[defender.team].backlineDeathsWithoutProtection += 1;
    }
  }
}

function applyVanguardHpLossMana(ctx: SimContext, defender: BattleUnitState, actualHpLost: number): void {
  const vanguardThreshold = getVanguardThreshold(ctx, defender);
  if (actualHpLost <= 0 || vanguardThreshold === null || !defender.alive) return;
  defender.hpLostRemainder += actualHpLost;
  let vanguardManaGained = 0;
  while (defender.hpLostRemainder >= vanguardThreshold) {
    defender.hpLostRemainder -= vanguardThreshold;
    const beforeEnergy = defender.energy;
    gainEnergy(defender, 1);
    if (defender.energy > beforeEnergy) vanguardManaGained += 1;
  }
  if (ctx.recordTelemetry) {
    const defT = ctx.telemetryMap.get(defender.id);
    if (defT) {
      defT.vanguardHpLost = (defT.vanguardHpLost ?? 0) + actualHpLost;
      defT.vanguardManaGained = (defT.vanguardManaGained ?? 0) + vanguardManaGained;
    }
  }
}

function cancelAllRetaliationProjectiles(ctx: SimContext): void {
  for (const proj of ctx.retaliationProjectiles) {
    if (proj.status !== 'traveling') continue;
    proj.status = 'cancelled';
    if (ctx.recordTelemetry) {
      const srcT = ctx.telemetryMap.get(proj.sourceId);
      if (srcT) srcT.retaliationCancelled = (srcT.retaliationCancelled ?? 0) + 1;
    }
    if (ctx.recordSnapshots) {
      addEffect(ctx, {
        type: 'retaliation_cancel',
        team: proj.sourceTeam,
        classId: 'knight',
        sourceId: proj.sourceId,
        projectileId: proj.id,
        shardCount: proj.shardCount,
        reflectionPct: proj.reflectionPct,
        q: proj.currentQ,
        r: proj.currentR,
        ttlTicks: 6,
      });
    }
  }
  ctx.retaliationProjectiles = [];
}

function resolveRetaliationArrival(ctx: SimContext, proj: RetaliationProjectileState, target: BattleUnitState): void {
  if (!target.alive) {
    proj.status = 'cancelled';
    if (ctx.recordTelemetry) {
      const srcT = ctx.telemetryMap.get(proj.sourceId);
      if (srcT) srcT.retaliationCancelled = (srcT.retaliationCancelled ?? 0) + 1;
    }
    if (ctx.recordSnapshots) {
      addEffect(ctx, {
        type: 'retaliation_cancel',
        team: proj.sourceTeam,
        classId: 'knight',
        sourceId: proj.sourceId,
        projectileId: proj.id,
        shardCount: proj.shardCount,
        reflectionPct: proj.reflectionPct,
        q: proj.currentQ,
        r: proj.currentR,
        ttlTicks: 6,
      });
    }
    return;
  }

  proj.status = 'resolved';
  const budget = proj.damageBudget;
  const shieldBefore = Math.max(0, target.shield);
  const shieldAbsorbed = Math.min(shieldBefore, budget);
  const remainingAfterShield = Math.max(0, budget - shieldAbsorbed);

  if (shieldAbsorbed > 0) {
    const prevReflective = Math.max(0, target.reflectiveShield ?? 0);
    const nonReflective = Math.max(0, target.shield - prevReflective);
    const absorbedFromNonReflective = Math.min(nonReflective, shieldAbsorbed);
    const absorbedFromReflective = Math.max(0, shieldAbsorbed - absorbedFromNonReflective);
    target.shield = Math.max(0, +(target.shield - shieldAbsorbed).toFixed(6));
    if (absorbedFromReflective > 0) {
      target.reflectiveShield = Math.max(0, +(prevReflective - absorbedFromReflective).toFixed(6));
      if (target.reflectiveShield <= 1e-6) clearReflectiveShieldState(target);
    }
    recordShieldAbsorption(ctx, target, shieldAbsorbed, absorbedFromNonReflective);
    if (target.shield <= 1e-6) {
      target.shield = 0;
      clearReflectiveShieldState(target);
      ctx.shieldSourceByUnitId.delete(target.id);
      ctx.allyShieldCredits.delete(target.id);
    }
  }

  const hpBefore = Math.max(0, target.hp);
  const hpLost = hpBefore - remainingAfterShield <= 1e-6
    ? hpBefore
    : +Math.min(hpBefore, remainingAfterShield).toFixed(6);
  target.hp = Math.max(0, +(hpBefore - hpLost).toFixed(6));
  if (target.hp <= 1e-6) target.hp = 0;

  target.damageTaken += budget;
  target.hitFlashTicks = 3;

  const owner = ctx.units.find((u) => u.id === proj.sourceId) ?? null;
  if (owner) {
    owner.damageDealt += hpLost;
  }

  if (ctx.recordTelemetry) {
    const srcT = ctx.telemetryMap.get(proj.sourceId);
    if (srcT) {
      srcT.actualDamageDealt += hpLost;
      srcT.retaliationImpacts = (srcT.retaliationImpacts ?? 0) + 1;
      srcT.reflectedDamageAbsorbedByShields = (srcT.reflectedDamageAbsorbedByShields ?? 0) + shieldAbsorbed;
      srcT.reflectedHpDamageDealt = (srcT.reflectedHpDamageDealt ?? 0) + hpLost;
    }
    const targetT = ctx.telemetryMap.get(target.id);
    if (targetT) {
      targetT.actualDamageTaken += hpLost;
      if (targetT.firstEngagementMs === null || targetT.firstEngagementMs === undefined) {
        targetT.damageTakenBeforeEngagement = (targetT.damageTakenBeforeEngagement ?? 0) + hpLost;
      }
    }
  }

  applyVanguardHpLossMana(ctx, target, hpLost);

  const projSide = resolveTeamClassSide(proj.sourceTeam, ctx.playerFaction);
  const pres = getKnightReflectionPresentation(projSide);
  if (ctx.recordSnapshots) {
    addEffect(ctx, {
      type: 'retaliation_burst',
      team: proj.sourceTeam,
      classId: 'knight',
      sourceId: proj.sourceId,
      projectileId: proj.id,
      shardCount: proj.shardCount,
      reflectionPct: proj.reflectionPct,
      q: target.q,
      r: target.r,
      killed: target.hp <= 0,
      ttlTicks: 9,
    });
    if (budget > 0) {
      addEffect(ctx, {
        type: 'damage',
        team: proj.sourceTeam,
        classId: 'knight',
        sourceId: proj.sourceId,
        projectileId: proj.id,
        q: target.q,
        r: target.r,
        text: formatDamagePopupText(budget),
        isCrit: false,
        killed: target.hp <= 0,
        ttlTicks: 14,
      });
    }
  }

  if (ctx.recordLogs) {
    const ownerLabel = owner ? unitLabel(owner, ctx.playerFaction) : (projSide === 'player' ? 'Knight' : 'E-403');
    addLog(
      ctx,
      proj.sourceTeam,
      'attack',
      `${ownerLabel}'s ${pres.mechanicName} strikes ${unitLabel(target, ctx.playerFaction)} for ${formatDamagePopupText(hpLost)} HP${shieldAbsorbed > 0 ? ` (${formatDamagePopupText(shieldAbsorbed)} absorbed by shield)` : ''}`,
      proj.sourceId,
      target.id
    );
  }

  if (target.hp <= 0) {
    handleUnitEliminated(ctx, target, owner, {
      isReflection: true,
      reflectionLabel: pres.mechanicName,
    });
  }
}

function stepRetaliationProjectiles(ctx: SimContext): void {
  if (ctx.retaliationProjectiles.length === 0) return;

  for (const proj of ctx.retaliationProjectiles) {
    if (proj.status !== 'traveling') continue;
    const target = ctx.units.find((u) => u.id === proj.targetId);
    if (!target || !target.alive) {
      proj.status = 'cancelled';
      if (ctx.recordTelemetry) {
        const srcT = ctx.telemetryMap.get(proj.sourceId);
        if (srcT) srcT.retaliationCancelled = (srcT.retaliationCancelled ?? 0) + 1;
      }
      if (ctx.recordSnapshots) {
        addEffect(ctx, {
          type: 'retaliation_cancel',
          team: proj.sourceTeam,
          classId: 'knight',
          sourceId: proj.sourceId,
          projectileId: proj.id,
          shardCount: proj.shardCount,
          reflectionPct: proj.reflectionPct,
          q: proj.currentQ,
          r: proj.currentR,
          ttlTicks: 6,
        });
      }
      continue;
    }

    proj.targetQ = target.q;
    proj.targetR = target.r;
    proj.travelTicksElapsed += 1;

    const curPt = axialToUnitXY(proj.currentQ, proj.currentR);
    const tgtPt = axialToUnitXY(target.q, target.r);
    const dx = tgtPt.x - curPt.x;
    const dy = tgtPt.y - curPt.y;
    const distXY = Math.hypot(dx, dy);

    if (distXY <= RETALIATION_STEP_UNIT_XY + 1e-6) {
      proj.currentQ = target.q;
      proj.currentR = target.r;
      resolveRetaliationArrival(ctx, proj, target);
    } else {
      const inv = 1 / distXY;
      const nextAxial = unitXYToAxial(
        curPt.x + dx * inv * RETALIATION_STEP_UNIT_XY,
        curPt.y + dy * inv * RETALIATION_STEP_UNIT_XY
      );
      proj.currentQ = nextAxial.q;
      proj.currentR = nextAxial.r;
    }
  }

  ctx.retaliationProjectiles = ctx.retaliationProjectiles.filter((proj) => proj.status === 'traveling');
}

function applyDamage(
  ctx: SimContext,
  attacker: BattleUnitState | null,
  defender: BattleUnitState,
  rawDamage: number,
  opts: {
    sourceKind: DamageSourceKind;
    isRanged: boolean;
    isCrit: boolean;
    ignoreDef?: number;
    label?: string;
    sourceHex?: AxialCoord;
    batchedStrike?: boolean;
    skipProvocation?: boolean;
  }
): { actualHPDamage: number; killed: boolean } {
  if (!defender.alive) return { actualHPDamage: 0, killed: false };

  const { totalHitValue, shieldAbsorbed: absorbed, actualHpLost, overkill } = predictHitOutcome(
    defender,
    rawDamage,
    opts.ignoreDef
  );

  let absorbedByReflective = 0;
  let capturedReflectPct = 0;
  let capturedReflectOwnerId: string | null = null;

  if (absorbed > 0) {
    const prevReflective = Math.max(0, defender.reflectiveShield ?? 0);
    const nonReflective = Math.max(0, defender.shield - prevReflective);
    const absorbedFromNonReflective = Math.min(nonReflective, absorbed);
    absorbedByReflective = Math.max(0, Math.min(prevReflective, absorbed - absorbedFromNonReflective));
    capturedReflectPct = defender.reflectiveShieldPct ?? 0;
    capturedReflectOwnerId = defender.reflectiveShieldOwnerId ?? defender.id;

    defender.shield = Math.max(0, +(defender.shield - absorbed).toFixed(6));
    if (absorbedByReflective > 0) {
      defender.reflectiveShield = Math.max(0, +(prevReflective - absorbedByReflective).toFixed(6));
      if (defender.reflectiveShield <= 1e-6) {
        clearReflectiveShieldState(defender);
      }
    }

    recordShieldAbsorption(ctx, defender, absorbed, absorbedFromNonReflective);
    if (defender.shield <= 1e-6) {
      defender.shield = 0;
      clearReflectiveShieldState(defender);
      ctx.shieldSourceByUnitId.delete(defender.id);
      ctx.allyShieldCredits.delete(defender.id);
    }
  }

  defender.hp = Math.max(0, +(defender.hp - actualHpLost).toFixed(6));
  if (defender.hp <= 1e-6) defender.hp = 0;
  defender.damageTaken += totalHitValue;
  defender.hitFlashTicks = 3;

  if (attacker) {
    attacker.damageDealt += actualHpLost;
  }

  if (ctx.recordTelemetry) {
    const defT = ctx.telemetryMap.get(defender.id);
    if (defT) {
      defT.actualDamageTaken += actualHpLost;
      if (defT.firstEngagementMs === null || defT.firstEngagementMs === undefined) {
        defT.damageTakenBeforeEngagement = (defT.damageTakenBeforeEngagement ?? 0) + actualHpLost;
      }
      if (attacker && attacker.tauntTicks > 0 && attacker.tauntSourceId === defender.id) {
        defT.tauntedHitsIntercepted += 1;
        defT.allyProtectionValue += 8;
      }
    }
    if (attacker) {
      const atkT = ctx.telemetryMap.get(attacker.id);
      if (atkT) {
        atkT.actualDamageDealt += actualHpLost;
        atkT.overkillDealt += overkill;
        if (atkT.firstEngagementMs === null || atkT.firstEngagementMs === undefined) {
          atkT.firstEngagementMs = ctx.tick * CLASS_BALANCE.tickMs;
        }
        const opposingTeam: Team = attacker.team === 'player' ? 'ai' : 'player';
        if (defender.range > 1 || isHexInTeamZone(defender.q, defender.r, opposingTeam)) {
          atkT.accessedBackline = true;
        }
      }
    }
  }

  // Launch delayed retaliation projectile if an eligible direct ranged attack was absorbed by a self-generated reflective shield.
  if (
    absorbedByReflective > 0 &&
    capturedReflectPct > 0 &&
    isReflectEligibleDamageSource(opts.sourceKind) &&
    attacker &&
    attacker.id !== defender.id
  ) {
    const damageBudget = computeReflectionDamageBudget(absorbedByReflective, capturedReflectPct);
    const ownerId = capturedReflectOwnerId ?? defender.id;
    const ownerUnit = ctx.units.find((u) => u.id === ownerId) ?? defender;
    const shardCount = ownerUnit.tier === 3 ? 5 : 3;
    const pres = getKnightReflectionPresentation(resolveTeamClassSide(defender.team, ctx.playerFaction));
    if (damageBudget > 0) {
      ctx.projectileSeq += 1;
      const projectileId = `refl_${ctx.tick}_${ctx.projectileSeq}`;
      ctx.retaliationProjectiles.push({
        id: projectileId,
        sourceId: ownerId,
        sourceTeam: defender.team,
        targetId: attacker.id,
        startQ: defender.q,
        startR: defender.r,
        currentQ: defender.q,
        currentR: defender.r,
        targetQ: attacker.q,
        targetR: attacker.r,
        damageBudget,
        absorbedFromShield: absorbedByReflective,
        reflectionPct: capturedReflectPct,
        shardCount,
        visualStyle: pres.visualStyle,
        launchedTick: ctx.tick,
        travelTicksElapsed: 0,
        status: 'traveling',
      });
      if (ctx.recordTelemetry) {
        const ownerT = ctx.telemetryMap.get(ownerId);
        if (ownerT) {
          ownerT.eligibleRangedAttacksAbsorbed = (ownerT.eligibleRangedAttacksAbsorbed ?? 0) + 1;
          ownerT.eligibleShieldAbsorbed = (ownerT.eligibleShieldAbsorbed ?? 0) + absorbedByReflective;
          ownerT.reflectionDamageBudget = (ownerT.reflectionDamageBudget ?? 0) + damageBudget;
          ownerT.retaliationProjectilesLaunched = (ownerT.retaliationProjectilesLaunched ?? 0) + 1;
        }
      }
      if (ctx.recordSnapshots) {
        addEffect(ctx, {
          type: 'shield_reflect_ripple',
          team: defender.team,
          classId: 'knight',
          casterTier: ownerUnit.tier,
          sourceId: defender.id,
          projectileId,
          shardCount,
          reflectionPct: capturedReflectPct,
          q: defender.q,
          r: defender.r,
          targetQ: attacker.q,
          targetR: attacker.r,
          ttlTicks: 7,
        });
      }
    }
  }

  // Vanguard converts actual HP lost (not shield absorption) into Mana.
  applyVanguardHpLossMana(ctx, defender, actualHpLost);

  if (defender.classId === 'knight' && attacker && !opts.skipProvocation) applyProvocation(ctx, defender);

  if (ctx.recordSnapshots && !opts.batchedStrike) {
    addEffect(ctx, {
      type: 'damage',
      team: attacker?.team ?? (defender.team === 'player' ? 'ai' : 'player'),
      q: defender.q,
      r: defender.r,
      text: opts.isCrit ? `${formatDamagePopupText(totalHitValue)}!` : formatDamagePopupText(totalHitValue),
      isCrit: opts.isCrit,
      ttlTicks: 14,
    });
  }

  if (ctx.recordLogs && attacker) {
    if (opts.isCrit) {
      addLog(ctx, attacker.team, 'crit', `${unitLabel(attacker, ctx.playerFaction)} crits ${unitLabel(defender, ctx.playerFaction)}${opts.label ? ' (' + opts.label + ')' : ''} for ${formatDamagePopupText(totalHitValue)}`, attacker.id, defender.id);
    } else if (opts.label) {
      addLog(ctx, attacker.team, 'attack', `${unitLabel(attacker, ctx.playerFaction)} hits ${unitLabel(defender, ctx.playerFaction)} (${opts.label}) for ${formatDamagePopupText(totalHitValue)}`, attacker.id, defender.id);
    }
  }

  let killed = false;
  if (defender.hp <= 0) {
    killed = true;
    handleUnitEliminated(ctx, defender, attacker && attacker.alive ? attacker : null, {
      batchedStrike: opts.batchedStrike,
    });
  }

  return { actualHPDamage: actualHpLost, killed };
}

function singleShadowSlashRadius(ctx: SimContext): number {
  return CLASS_BALANCE.assassinSuperRadiusT1 + Number(ctx.assassinExperiment === 'teleport-reach');
}

function getShadowSlashLandings(target: BattleUnitState, occupied: Set<string>): AxialCoord[] {
  const free = hexNeighbors(target.q, target.r).filter((hex) => !occupied.has(hexKey(hex.q, hex.r)));
  return free.sort((a, b) => Number(isAttackFromRear(target, target.facingDir, b)) - Number(isAttackFromRear(target, target.facingDir, a)));
}

export function computeShadowSlashRawDamage(
  target: Pick<BattleUnitState, 'hp' | 'maxHp'>,
  base: number,
  missingHpPct: number = CLASS_BALANCE.assassinSuperMissingHpPct
): number {
  const missingHp = Math.max(0, target.maxHp - target.hp);
  return base + missingHp * missingHpPct;
}

function shadowSlashRawDamage(ctx: Pick<SimContext, 'balanceOverrides'>, target: BattleUnitState, base: number): number {
  const missingPct = ctx.balanceOverrides?.assassinSuperMissingHpPct ?? CLASS_BALANCE.assassinSuperMissingHpPct;
  return computeShadowSlashRawDamage(target, base, missingPct);
}

interface ShadowSlashCandidate {
  target: BattleUnitState;
  distance: number;
  landings: AxialCoord[];
}

function planTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, origin: AxialCoord) {
  // The caster occupies its origin until every strike resolves.
  const occupied = getOccupiedSet(ctx);
  const candidates: ShadowSlashCandidate[] = [];
  for (const target of ctx.units) {
    if (!target.alive || target.team === unit.team || isUnitInvisible(target)) continue;
    const distance = hexDistance(origin, target);
    if (distance > CLASS_BALANCE.assassinSuperRadiusT3) continue;
    const landings = getShadowSlashLandings(target, occupied);
    if (landings.length > 0) candidates.push({ target, distance, landings });
  }
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return b.distance - a.distance;
    if (a.target.id === b.target.id) return 0;
    return a.target.id < b.target.id ? -1 : 1;
  });

  const assigned = new Map<ShadowSlashCandidate, AxialCoord>();
  const reservations = new Map<string, ShadowSlashCandidate>();
  function reserve(candidate: ShadowSlashCandidate, visited: Set<string>): boolean {
    // Move an earlier reservation only when a new target has no free landing of its own.
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key) || reservations.has(key)) continue;
      reservations.set(key, candidate);
      assigned.set(candidate, landing);
      return true;
    }
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key)) continue;
      visited.add(key);
      const reservedBy = reservations.get(key);
      if (reservedBy && reserve(reservedBy, visited)) {
        reservations.set(key, candidate);
        assigned.set(candidate, landing);
        return true;
      }
    }
    return false;
  }

  const selected: ShadowSlashCandidate[] = [];
  for (const candidate of candidates) {
    if (reserve(candidate, new Set())) selected.push(candidate);
    if (selected.length === CLASS_BALANCE.assassinSuperMaxClones) break;
  }
  const superRawT3 = ctx.balanceOverrides?.assassinSuperRaw?.[1] ?? CLASS_BALANCE.assassinSuperRawT3;
  return {
    availableTargets: candidates.length,
    clones: selected.map((candidate) => {
      // A candidate enters selected only after a successful reservation.
      const landing = assigned.get(candidate)!;
      return {
        target: candidate.target,
        distance: candidate.distance,
        landing,
        facingDir: closestHexDir(landing, candidate.target, unit.facingDir),
        rawDamage: shadowSlashRawDamage(ctx, candidate.target, superRawT3),
      };
    }),
  };
}

function barrageValue(unit: BattleUnitState, plan: { rayHits: BattleUnitState[][] }, raw: number, pierce: number) {
  const residual = new Map<string, { hp: number; def: number; shield: number }>();
  let damage = 0, kills = 0, risk = 0;
  for (const ray of plan.rayHits) for (const enemy of ray) {
    if (isUnitInvisible(enemy)) continue;
    const victim = residual.get(enemy.id) ?? enemy;
    if (victim.hp <= 0) continue;
    const hit = predictHitOutcome(victim, raw, pierce);
    damage += (hit.actualHpLost + hit.shieldAbsorbed) / enemy.maxHp;
    kills += Number(hit.actualHpLost >= victim.hp);
    if (hit.shieldAbsorbed) risk += predictExpectedReflectionRisk(unit, enemy, hit.totalHitValue, hit.totalHitValue, 0);
    residual.set(enemy.id, { hp: victim.hp - hit.actualHpLost, def: victim.def, shield: victim.shield - hit.shieldAbsorbed });
  }
  return { damage, kills, risk };
}

function planArcherBarrage(ctx: TargetingContext, unit: BattleUnitState, preferred: BattleUnitState | null, weights: PSOWeights,
  controller: CombatController,
) {
  const enemies = ctx.units.filter((enemy) => enemy.alive && enemy.team !== unit.team &&
    hexDistance(unit, enemy) <= CLASS_BALANCE.archerSuperRange);
  const legalTargets = enemies.filter((enemy) => !isUnitInvisible(enemy));
  const { projectileCount } = getArcherSuper(unit.tier);
  const aimAt = (target: BattleUnitState) => {
    const rays = getArcherBarrageRays(unit, unit.facingDir, target, projectileCount);
    if (!rays.some(({ hexes }) => hexes.some(({ q, r }) => q === target.q && r === target.r))) return null;
    const hitCounts = new Map<string, number>();
    const rayHits = rays.map(({ hexes }) => enemies.filter((enemy) => {
      const prior = hitCounts.get(enemy.id) ?? 0;
      if (prior >= CLASS_BALANCE.archerSuperMaxHitsPerEnemy ||
          !hexes.some(({ q, r }) => q === enemy.q && r === enemy.r)) return false;
      hitCounts.set(enemy.id, prior + 1);
      return true;
    }));
    const potentialHits = rayHits.reduce((total, hits) => total + hits.length, 0);
    return { origin: { q: unit.q, r: unit.r }, target, rays, rayHits, potentialHits };
  };

  if (controller === 'advanced' && ctx.tacticalStage !== 'original' && !visibleTaunter(ctx.units, unit)) {
    const { rawDamage, ignoreDef } = getArcherSuper(unit.tier);
    let best: ReturnType<typeof aimAt> = null;
    let bestScore = -Infinity;
    for (const target of legalTargets) {
      const plan = aimAt(target);
      if (!plan) continue;
      const opportunity = barrageValue(unit, plan, rawDamage, ignoreDef);
      const score = opportunity.damage + preference(weights, 'w_effectiveDamage') * opportunity.kills -
        opportunity.risk + Number(target === preferred) * 0.04;
      if (score > bestScore) {
        best = plan;
        bestScore = score;
      }
    }
    return best;
  }
  if (preferred && legalTargets.includes(preferred)) {
    const plan = aimAt(preferred);
    if (plan) return plan;
  }
  if (unit.tauntTicks > 0 && unit.tauntSourceId === preferred?.id) return null;
  let alternatives = legalTargets.filter((target) => target !== preferred);
  while (alternatives.length) {
    const target = controller === 'basic' ? basicCombatTarget(alternatives, unit)! :
      scoreTargetPool(ctx, unit, alternatives, weights, controller);
    const plan = aimAt(target);
    if (plan) return plan;
    alternatives = alternatives.filter((enemy) => enemy !== target);
  }
  return null;
}

export function previewArcherBarrage(
  units: BattleUnitState[], unit: BattleUnitState, playerWeights = getDefaultPSOProfile(), aiWeights = getDefaultPSOProfile(),
  controllers: CombatControllers = CAMPAIGN_CONTROLLERS,
) {
  const ctx = { units, synergyRanks: {
    player: computeTeamSynergyRanks(units.filter(({ team }) => team === 'player')),
    ai: computeTeamSynergyRanks(units.filter(({ team }) => team === 'ai')),
  } };
  const weights = (unit.team === 'player' ? playerWeights : aiWeights).archer;
  const controller = controllers[unit.team];
  const ordinary = selectTarget(ctx, unit, weights, controller);
  const response = controller === 'advanced' && !visibleTaunter(units, unit) ? chooseAssistance({
    units, unit, ordinary, weights, canMove: false, canAttack: true, canEnemyAttack: (enemy) =>
      enemy.freezeTicks <= 0 && enemy.stunTicks <= 0 && !enemy.activeCast?.locksBasicAttack, tick: 0,
  }) : null;
  return planArcherBarrage(ctx, unit, response?.target ?? ordinary, weights, controller);
}

export function previewOpeningArcherBarrage(
  unitId: string, playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[],
  playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile,
  controllers?: CombatControllers,
) {
  const units = createBattleUnits(playerFormation, aiFormation);
  const unit = units.find((candidate) => candidate.id === unitId && candidate.classId === 'archer');
  return unit ? previewArcherBarrage(units, unit, playerWeights, aiWeights, controllers) : null;
}

function prepareArcherBarragePlan(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights,
  controller: CombatController,
) {
  const plan = planArcherBarrage(ctx, unit, target, weights, controller);
  if (!plan) return null;
  if (controller === 'basic') return plan;
  const { rawDamage, ignoreDef } = getArcherSuper(unit.tier);
  let reflectRisk = 0;
  let visibleHits = 0;
  const value = controller === 'advanced' && ctx.tacticalStage !== 'original'
    ? barrageValue(unit, plan, rawDamage, ignoreDef) : undefined;
  if (!value) for (const enemies of plan.rayHits) {
    for (const enemy of enemies) {
      if (controller === 'advanced' && isUnitInvisible(enemy)) continue;
      visibleHits++;
      if ((enemy.reflectiveShield ?? 0) <= 0 || (enemy.reflectiveShieldPct ?? 0) <= 0) continue;
      const total = computeDamageAfterDefense(enemy.def, rawDamage, ignoreDef);
      reflectRisk += predictExpectedReflectionRisk(unit, enemy, total, total, 0) * 0.14;
    }
  }
  const utility = Math.max(0, Math.min(1, value
    ? value.damage * (0.7 + preference(weights, 'w_effectiveDamage') * 0.6) - value.risk * 0.14
    : visibleHits * 0.12 - reflectRisk));
  const basicUtility = hexDistance(unit, target) <= unit.range ? getBasicActionUtility(ctx, unit, target, controller) : 0;
  const threshold = getSuperThreshold(weights, unit, ctx, controller);
  if (ctx.targetOptions) ctx.comparison = { basicUtility, superUtility: utility, threshold, castCost: 0,
    castTargets: [plan.target.id], waitLimitReached: unit.superWaitTicks >= SUPER_WAIT_TICKS };
  if (utility - basicUtility < threshold && unit.superWaitTicks < SUPER_WAIT_TICKS) return null;
  return plan;
}

function castArcherBarrage(ctx: SimContext, unit: BattleUnitState, plan: NonNullable<ReturnType<typeof planArcherBarrage>>): boolean {
  unit.facingDir = closestHexDir(unit, plan.target, unit.facingDir);
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.supersCast += 1;
  }
  if (ctx.recordSnapshots) {
    addEffect(ctx, {
      type: 'cone_rays', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 10,
      rayAnglesRad: plan.rays.map(({ angle }) => angle),
      rayLengths: plan.rays.map(({ length }) => length),
    });
  }
  const name = CLASS_DEFS.archer.superName[resolveTeamClassSide(unit.team, ctx.playerFaction)];
  const castLog = addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} fires ${name}!`, unit.id, plan.target.id);
  const { rawDamage, ignoreDef } = getArcherSuper(unit.tier);
  const hitRecords = ctx.recordLogs || ctx.recordTelemetry ? new Map<BattleUnitState, number>() : undefined;
  let hits = 0;
  for (const enemies of plan.rayHits) {
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      applyDamage(ctx, unit, enemy, rawDamage, { sourceKind: 'ranged_super_direct', isRanged: true, isCrit: false, ignoreDef, label: castLog ? name : undefined });
      if (hitRecords) hitRecords.set(enemy, (hitRecords.get(enemy) ?? 0) + 1);
      hits += 1;
    }
  }
  if (ctx.recordTelemetry) {
    const teamTac = ctx.tactical.byTeam[unit.team];
    teamTac.barrageCasts += 1;
    teamTac.barrageTotalHits += hits;
    teamTac.barragePotentialHits += plan.potentialHits;
    if (hitRecords && hitRecords.size >= 2) {
      const victimTeam = unit.team === 'player' ? 'ai' : 'player';
      ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
    }
  }
  if (castLog && hitRecords) {
    castLog.archerBarrage = {
      origin: plan.origin,
      aim: { q: plan.target.q, r: plan.target.r },
      projectileCount: plan.rays.length,
      potentialHits: plan.potentialHits,
      hits,
      hitsByTarget: Array.from(hitRecords, ([enemy, count]) => ({ q: enemy.q, r: enemy.r, targetId: enemy.id, count })),
    };
  }
  unit.energy = 0;
  unit.superWaitTicks = 0;
  startActiveCast(ctx, unit, 'archer_super_barrage');
  return true;
}

function getBasicActionUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState,
  controller: CombatController = 'advanced',
): number {
  const damage = getBasicDamageOutcomes(ctx, unit, target);
  let utility = damage.expectedHpDamage / Math.max(1, target.maxHp);
  if (unit.classId === 'mage') {
    utility += getMageSplashTargets(ctx, unit, target).reduce((sum, enemy) => {
      if (controller !== 'legacy' && isUnitInvisible(enemy)) return sum;
      const pct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
      const raw = getEffectiveAtk(unit) * pct;
      return sum + predictHitOutcome(enemy, raw).actualHpLost / Math.max(1, enemy.maxHp);
    }, 0);
  }
  return Math.max(0, Math.min(1, utility));
}

function getSuperUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState | null, controller: CombatController): number {
  const enemies = ctx.units.filter((enemy) => enemy.alive && enemy.team !== unit.team &&
    (controller === 'legacy' || !isUnitInvisible(enemy)));
  switch (unit.classId) {
    case 'knight': {
      const modern = hasGameplayChange('protection');
      const selfCap = Math.max(1, knightSelfShield(unit));
      const aware = controller === 'advanced' && ctx.tacticalStage !== 'original';
      let selfNeed = Math.max(0, 1 - unit.shield / selfCap);
      let allyNeed = 0;
      if (modern) {
        const bubble = selectKnightBubble(ctx.units, unit);
        if (bubble) allyNeed = bubble.granted / bubble.amount *
          (aware ? prevention(ctx, bubble.recipient, bubble.granted) : 1);
        if (aware) selfNeed *= 0.8 + 0.2 * prevention(ctx, unit, selfCap * selfNeed);
        if (selfNeed <= 0 && allyNeed <= 0) return 0;
      } else if (unit.tier === 3) {
        const allies = ctx.units.filter((ally) => ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === 1);
        if (allies.length) {
          allyNeed = allies.reduce((sum, ally) => sum + Math.max(0, 1 - ally.shield / Math.max(1, ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3)), 0) / allies.length;
        }
      }
      const observableEnemies = modern ? enemies.filter((enemy) => !isUnitInvisible(enemy)) : enemies;
      const tauntRadius = unit.tier >= 2
        ? CLASS_BALANCE.knightProvocationRadiusT2
        : (ctx.balanceOverrides?.knightProvocationRadiusT1 ?? CLASS_BALANCE.knightProvocationRadiusT1);
      const threat = observableEnemies.filter((enemy) => hexDistance(unit, enemy) <= Math.max(tauntRadius, enemy.range)).length / Math.max(1, observableEnemies.length);
      const rangedThreats = observableEnemies.filter((enemy) => enemy.range > 1 && hexDistance(unit, enemy) <= enemy.range + 1);
      const expectedIncomingRanged = rangedThreats.reduce(
        (sum, enemy) => sum + predictHitOutcome({ hp: unit.hp, def: unit.def, shield: 0 }, getEffectiveAtk(enemy)).totalHitValue * Math.min(2, enemy.baseAtkSpeed),
        0
      );
      const potentialReflect = computeReflectionDamageBudget(
        Math.min(selfCap, expectedIncomingRanged),
        getKnightReflectionCoeff(unit.tier)
      );
      const reflectValue = Math.min(1, potentialReflect / Math.max(1, unit.maxHp * 0.12));
      const hpUrgency = Math.min(1, Math.max(0, 1 - unit.hp / Math.max(1, unit.maxHp)));
      return Math.max(
        0,
        Math.min(1, 0.43 * selfNeed + 0.35 * allyNeed + 0.12 * threat + 0.12 * reflectValue + 0.06 * hpUrgency)
      );
    }
    case 'barbarian': {
      const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
      const ignoreDef = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0;
      const hits = enemies.filter((enemy) => hexDistance(unit, enemy) === 1);
      const damage = hits.reduce((sum, enemy) => {
        const hit = predictHitOutcome(enemy, raw, ignoreDef);
        return sum + (hit.actualHpLost + hit.shieldAbsorbed) / Math.max(1, enemy.maxHp);
      }, 0);
      const collisions = unit.tier === 3 ? hits.filter((enemy) => {
        const dq = enemy.q - unit.q;
        const dr = enemy.r - unit.r;
        if (!isValidHex(enemy.q + dq, enemy.r + dr)) return true;
        const blocker = getUnitAtHex(ctx, enemy.q + dq, enemy.r + dr);
        return Boolean(blocker &&
          (controller === 'legacy' || blocker.team === unit.team || !isUnitInvisible(blocker)));
      }).length * 0.12 : 0;
      return Math.max(0, Math.min(1, damage * 0.45 + collisions));
    }
    case 'assassin': {
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const candidates = enemies.filter((enemy) => !isUnitInvisible(enemy) && hexDistance(unit, enemy) <= radius &&
        hexNeighbors(enemy.q, enemy.r).some((hex) => !occupied.has(hexKey(hex.q, hex.r))));
      candidates.sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));
      const victim = candidates[0];
      if (!victim) return 0;
      const superRawT1 = ctx.balanceOverrides?.assassinSuperRaw?.[0] ?? CLASS_BALANCE.assassinSuperRawT1;
      const raw = shadowSlashRawDamage(ctx, victim, superRawT1);
      const critChance = getEffectiveCritChance(ctx, unit);
      const normalHit = predictHitOutcome(victim, raw);
      const critHit = predictHitOutcome(victim, Math.ceil(raw * CLASS_BALANCE.criticalDamageMultiplier));
      const killProbability = (1 - critChance) * Number(normalHit.actualHpLost >= victim.hp) + critChance * Number(critHit.actualHpLost >= victim.hp);
      const expectedValue = (normalHit.actualHpLost + normalHit.shieldAbsorbed) * (1 - critChance) +
        (critHit.actualHpLost + critHit.shieldAbsorbed) * critChance;
      return Math.max(0, Math.min(1, 0.45 * killProbability + 0.35 * Math.min(1, expectedValue / victim.maxHp) + 0.2));
    }
    case 'archer': return 0; // Barrage utility is evaluated with its firing solution.
    case 'mage': {
      if (!target) return 0;
      const cluster = getFlowerCluster(target);
      const affected = enemies.filter((enemy) => cluster.some((hex) => hex.q === enemy.q && hex.r === enemy.r));
      const raw = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
      const damageValue = affected.reduce((sum, enemy) => {
        const hit = predictHitOutcome(enemy, raw);
        return sum + (hit.actualHpLost + hit.shieldAbsorbed) / Math.max(1, enemy.maxHp);
      }, 0);
      const controlValue = controller === 'advanced' && ctx.tacticalStage !== 'original'
        ? affected.reduce((sum, enemy) => sum + 0.19 * freezeOpportunity(ctx, unit, enemy, raw), 0)
        : affected.filter((enemy) => enemy.freezeTicks <= 0 && enemy.stunTicks <= 0).length * 0.08;
      const uncovered = affected.filter((enemy) => !ctx.frostFields.some((field) =>
        field.ticks > 0 && field.hexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
      )).length;
      const fieldValue = unit.tier === 3 ? uncovered * 0.025 : 0;
      return Math.max(0, Math.min(1, damageValue * 0.25 + controlValue + fieldValue));
    }
  }
}

function getSuperThreshold(weights: PSOWeights, actor: BattleUnitState, ctx: SimContext, controller: CombatController): number {
  const { classId } = actor;
  const key: keyof PSOWeights = classId === 'knight' ? 'p_shield'
    : classId === 'barbarian' ? 'p_cleave'
      : classId === 'assassin' ? 'p_shadowSlash'
        : classId === 'archer' ? 'p_volley' : 'p_freeze';
  const patience = preference(weights, key);
  const wasted = (!ctx.tacticalStage || ctx.tacticalStage === 'mana') && controller === 'advanced' && actor.energy >= actor.maxEnergy
    ? CLASS_BALANCE.basicAttackEnergyGain / Math.max(1, actor.maxEnergy) : 0;
  return 0.03 + patience * 0.15 - (1 - patience) * wasted;
}

function tryCastTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights,
  fixed: boolean,
): boolean {
  const origin = { q: unit.q, r: unit.r };
  const plan = planTier3ShadowSlash(ctx, unit, origin);
  if (plan.clones.length === 0) return false;

  const critChance = getEffectiveCritChance(ctx, unit);
  const executionWeight = 0.2 + 0.25 * preference(weights, 'w_execute');
  const backlineWeight = 0.03 + 0.09 * preference(weights, 'w_backline');
  const ignoreDef = CLASS_BALANCE.assassinSuperIgnoreDefT3;
  let utility = 0.12;
  for (const { target: victim, rawDamage: raw } of plan.clones) {
    const normalHit = predictHitOutcome(victim, raw, ignoreDef);
    const critHit = predictHitOutcome(victim, Math.ceil(raw * CLASS_BALANCE.criticalDamageMultiplier), ignoreDef);
    const expectedDamage = normalHit.actualHpLost * (1 - critChance) + critHit.actualHpLost * critChance;
    const killChance = Number(normalHit.actualHpLost >= victim.hp) * (1 - critChance) + Number(critHit.actualHpLost >= victim.hp) * critChance;
    utility += 0.5 * expectedDamage / victim.maxHp + executionWeight * killChance;
    if (victim.range > 1) utility += backlineWeight * expectedDamage / victim.hp;
  }
  const basicUtility = hexDistance(unit, target) <= unit.range ? getBasicActionUtility(ctx, unit, target) : 0;
  const threshold = getSuperThreshold(weights, unit, ctx, ctx.controllers?.[unit.team] ?? 'advanced');
  if (ctx.targetOptions) ctx.comparison = { basicUtility, superUtility: Math.min(1, utility), threshold, castCost: 0,
    castTargets: plan.clones.map(c => c.target.id), waitLimitReached: unit.superWaitTicks >= SUPER_WAIT_TICKS };
  const meetsThreshold = Math.min(1, utility) - basicUtility >= threshold;
  if (!fixed && !meetsThreshold && unit.superWaitTicks < SUPER_WAIT_TICKS) return false;

  // The plan is fixed before any strike can change HP, occupancy, or visibility.
  unit.energy -= unit.maxEnergy;
  unit.superWaitTicks = 0;
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) ut.supersCast += 1;
  }
  const assassinSide = resolveTeamClassSide(unit.team, ctx.playerFaction);
  cancelKillVanish(ctx, unit, CLASS_DEFS.assassin.superName[assassinSide]);
  const initialVanishActive = unit.initialVanishTicks > 0;
  const revealInterval = initialVanishActive && hasGameplayChange('protection') ? getMoveTicks(ctx, unit) : undefined;
  const castLog = ctx.recordLogs
    ? addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} casts ${CLASS_DEFS.assassin.superName[assassinSide]} with ${plan.clones.length} ${plan.clones.length === 1 ? 'clone' : 'clones'}!`, unit.id)
    : undefined;
  const originFacingDir = unit.facingDir;
  const results: ShadowSlashTier3Event['clones'] | undefined = ctx.recordSnapshots || castLog ? [] : undefined;
  let winningCloneIndex = 0;
  let highestDamage = -Infinity;
  let killedAny = false;
  let cloneKillCount = 0;
  let totalSuperHpDamage = 0;

  for (const [index, { target: victim, landing, distance, facingDir, rawDamage: raw }] of plan.clones.entries()) {
    const critical = ctx.rng.chance(critChance);
    const critAdjusted = critical ? Math.ceil(raw * CLASS_BALANCE.criticalDamageMultiplier) : raw;
    const { actualHPDamage, killed } = applyDamage(ctx, unit, victim, critAdjusted, {
      sourceKind: 'assassin_super',
      isRanged: false,
      isCrit: critical,
      ignoreDef,
      label: CLASS_DEFS.assassin.superName[assassinSide],
      batchedStrike: true,
    });
    if (index === 0 && revealInterval !== undefined) {
      // A lethal revealing strike keeps the caster hidden during later clone
      // hit reactions. The batch still awards the passive and refund once.
      if (killed) unit.killVanishTicks = getKillStealthTicks(unit.tier, ctx.balanceOverrides);
      revealOpeningVanish(ctx, unit, true);
    }
    totalSuperHpDamage += actualHPDamage;
    if (killed) cloneKillCount += 1;
    // The plan is already ordered by distance and ID. Keep the first result on a tie.
    if (actualHPDamage > highestDamage + 1e-9) {
      winningCloneIndex = index;
      highestDamage = actualHPDamage;
    }
    killedAny ||= killed;
    results?.push({
      targetId: victim.id,
      targetHex: { q: victim.q, r: victim.r },
      landingHex: landing,
      facingDir,
      targetDistance: distance,
      actualHPDamage,
      critical,
      killed,
    });
  }

  const winner = plan.clones[winningCloneIndex];
  unit.q = winner.landing.q;
  unit.r = winner.landing.r;
  unit.facingDir = winner.facingDir;
  if (ctx.recordTelemetry) {
    const ut = ctx.telemetryMap.get(unit.id);
    if (ut) {
      ut.superDamageDealt = (ut.superDamageDealt ?? 0) + totalSuperHpDamage;
      ut.cloneKills = (ut.cloneKills ?? 0) + cloneKillCount;
      ut.superKills = (ut.superKills ?? 0) + cloneKillCount;
      ut.superRelocations = (ut.superRelocations ?? 0) + 1;
      const opposingTeam: Team = unit.team === 'player' ? 'ai' : 'player';
      if (!isHexInTeamZone(origin.q, origin.r, opposingTeam) && isHexInTeamZone(unit.q, unit.r, opposingTeam)) {
        ut.accessedBackline = true;
      }
    }
  }
  const energyBeforeRefund = unit.energy;
  if (killedAny) {
    gainEnergy(unit, CLASS_BALANCE.assassinSuperKillRefundT3);
    activateKillVanish(ctx, unit, revealInterval);
  } else if (revealInterval !== undefined) {
    finishOpeningReveal(ctx, unit, revealInterval);
  }
  // Occupancy and pathfinding read current unit coordinates. Refresh any targets displaced by the blink.
  const refresh = ctx.tacticalStage === 'original' ? undefined : ctx.controllers;
  unit.targetId = selectTarget(ctx, unit, weights, refresh?.[unit.team])?.id ?? null;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = selectTarget(ctx, enemy, getWeightsForUnit(ctx, enemy), refresh?.[enemy.team])?.id ?? null;
    }
  }

  if (results) {
    const opposingTeam = unit.team === 'player' ? 'ai' : 'player';
    const shadowSlash: ShadowSlashTier3Event = {
      assassinId: unit.id,
      timestampMs: ctx.tick * CLASS_BALANCE.tickMs,
      origin,
      originFacingDir,
      initialVanishActive,
      criticalChance: critChance,
      availableTargets: plan.availableTargets,
      clones: results,
      winningCloneIndex,
      finalPosition: winner.landing,
      manaRefund: unit.energy - energyBeforeRefund,
      vanishTriggered: killedAny,
      activationReason: meetsThreshold ? 'utility' : 'patience',
      superPatience: preference(weights, 'p_shadowSlash'),
      backlineInfiltration: !isHexInTeamZone(origin.q, origin.r, opposingTeam) && isHexInTeamZone(unit.q, unit.r, opposingTeam),
    };
    if (castLog) castLog.shadowSlash = shadowSlash;
    addEffect(ctx, { type: 'shadow_slash', team: unit.team, ...origin, shadowSlash, ttlTicks: SHADOW_SLASH_EFFECT_TICKS });
  }
  return true;
}

function castSuper(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState | null): boolean {
  const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  const unitSide = resolveTeamClassSide(unit.team, ctx.playerFaction);
  const superName = unitSide === 'player' ? CLASS_DEFS[unit.classId].superName.player : CLASS_DEFS[unit.classId].superName.ai;

  switch (unit.classId) {
    case 'knight': {
      if (target) unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const modern = hasGameplayChange('protection');
      const shieldDurationTicks = Math.round(CLASS_BALANCE.knightShieldDurationSec * TICKS_PER_SECOND);
      const applySelfReflectiveShield = (recipient: BattleUnitState, targetAmount: number, reflectionPct: number): number => {
        const prevShield = recipient.shield;
        const prevReflective = recipient.reflectiveShield ?? 0;
        const nextShield = Math.max(prevShield, targetAmount);
        const addedShield = Math.max(0, nextShield - prevShield);
        recipient.shield = nextShield;
        recipient.reflectiveShield = Math.max(prevReflective, targetAmount);
        recipient.reflectiveShieldPct = reflectionPct;
        recipient.reflectiveShieldOwnerId = unit.id;
        if (modern) {
          recipient.reflectiveShieldTicks = shieldDurationTicks;
          spendAllyShield(ctx, recipient, recipient.reflectiveShield - prevReflective - addedShield, false);
        }
        if (targetAmount >= prevShield) {
          recipient.shieldTicks = shieldDurationTicks;
          if (ctx.recordTelemetry) ctx.shieldSourceByUnitId.set(recipient.id, unit.id);
        } else {
          recipient.shieldTicks = Math.max(recipient.shieldTicks, shieldDurationTicks);
        }
        return addedShield;
      };
      const applyAllyBarrierShield = (recipient: BattleUnitState, targetAmount: number): number => {
        const prevShield = recipient.shield;
        const nextShield = Math.max(prevShield, targetAmount);
        const addedShield = Math.max(0, nextShield - prevShield);
        recipient.shield = nextShield;
        if (targetAmount >= prevShield) {
          recipient.shieldTicks = shieldDurationTicks;
          if (ctx.recordTelemetry) ctx.shieldSourceByUnitId.set(recipient.id, unit.id);
        } else {
          recipient.shieldTicks = Math.max(recipient.shieldTicks, shieldDurationTicks);
        }
        return addedShield;
      };
      const reflectionPct = getKnightReflectionCoeff(unit.tier);
      const selfAdded = applySelfReflectiveShield(unit, knightSelfShield(unit), reflectionPct);
      const bubble = modern ? selectKnightBubble(ctx.units, unit) : null;
      if (ctx.recordTelemetry) {
        const kt = ctx.telemetryMap.get(unit.id);
        if (kt) {
          kt.supersCast += 1;
          kt.shieldGrantedSelf += selfAdded;
          if (getVanguardThreshold(ctx, unit) !== null) {
            kt.vanguardSuperCasts = (kt.vanguardSuperCasts ?? 0) + 1;
          }
        }
      }
      if (modern) {
        if (bubble) {
          const { recipient, amount, granted } = bubble;
          recipient.shield = amount;
          recipient.shieldTicks = shieldDurationTicks;
          if (ctx.recordTelemetry) {
            const grants = ctx.allyShieldCredits.get(recipient.id) ?? [];
            grants.push({ sourceId: unit.id, amount: granted });
            ctx.allyShieldCredits.set(recipient.id, grants);
            ctx.telemetryMap.get(unit.id)!.shieldGrantedAllies += granted;
          }
          addEffect(ctx, { type: 'aoe_ring', classId: 'knight', sourceId: unit.id, team: unit.team,
            q: recipient.q, r: recipient.r, radiusHexes: 0, ttlTicks: 12 });
        }
      } else if (unit.tier === 3) {
        const radiusHexes = CLASS_BALANCE.knightAllyShieldRadiusT3;
        for (const ally of ctx.units) {
          if (ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === radiusHexes) {
            const allyAdded = applyAllyBarrierShield(ally, Math.round(ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3));
            if (ctx.recordTelemetry) {
              const kt = ctx.telemetryMap.get(unit.id);
              if (kt) kt.shieldGrantedAllies += allyAdded;
            }
          }
        }
        addEffect(ctx, { type: 'aoe_ring', classId: 'knight', team: unit.team, q: unit.q, r: unit.r, radiusHexes, ttlTicks: 12 });
      }
      const pres = getKnightReflectionPresentation(unitSide);
      if (ctx.recordLogs) {
        const capacity = modern ? `+${selfAdded} self shield` : `+${Math.round(unit.shield)} shield`;
        const ally = bubble ? `, +${formatDamagePopupText(bubble.granted)} shield to ${unitLabel(bubble.recipient, ctx.playerFaction)}` : '';
        addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} casts ${superName} (${capacity}${ally}, ${Math.round(reflectionPct * 100)}% ${pres.mechanicName})`, unit.id, bubble?.recipient.id);
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'knight_super_aegis');
      return true;
    }
    case 'barbarian': {
      if (!target) return false;
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      if (ctx.recordTelemetry) {
        const bt = ctx.telemetryMap.get(unit.id);
        if (bt) {
          bt.supersCast += 1;
          if (getVanguardThreshold(ctx, unit) !== null) {
            bt.vanguardSuperCasts = (bt.vanguardSuperCasts ?? 0) + 1;
          }
        }
      }
      const neighbors = hexNeighbors(unit.q, unit.r);
      const occupied = getOccupiedSet(ctx);
      addEffect(ctx, {
        type: 'barbarian_cleave',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        directions: [unit.facingDir],
        ttlTicks: 10,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} casts ${superName}!`, unit.id);
      const hitList: BattleUnitState[] = [];
      for (const n of neighbors) {
        const enemy = enemies.find((e) => e.q === n.q && e.r === n.r);
        if (enemy) hitList.push(enemy);
      }
      if (ctx.recordTelemetry) {
        const teamTac = ctx.tactical.byTeam[unit.team];
        teamTac.cleaveCasts += 1;
        teamTac.cleaveTotalTargetsHit += hitList.length;
        if (hitList.length <= 1) {
          const clusterExists = enemies.some(
            (e) => enemies.some((other) => other.id !== e.id && hexDistance(e, other) <= 1)
          );
          if (clusterExists) {
            teamTac.cleaveSingleTargetCastsWhenClusterAvailable += 1;
          }
        }
      }
      for (const enemy of hitList) {
        const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
        const { killed } = applyDamage(ctx, unit, enemy, raw, {
          sourceKind: 'melee_super',
          isRanged: false,
          isCrit: false,
          ignoreDef: unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0,
          sourceHex: { q: unit.q, r: unit.r },
        });
        if (killed) occupied.delete(hexKey(enemy.q, enemy.r));
        if (!killed && unit.tier === 3 && enemy.alive) {
          // Push the target directly away from the caster.
          const dq = enemy.q - unit.q;
          const dr = enemy.r - unit.r;
          const pushQ = enemy.q + dq * CLASS_BALANCE.barbarianKnockbackHexesT3;
          const pushR = enemy.r + dr * CLASS_BALANCE.barbarianKnockbackHexesT3;
          const stunDurationTicks = Math.round(CLASS_BALANCE.barbarianStunSec * TICKS_PER_SECOND);
          if (!isValidHex(pushQ, pushR) || occupied.has(hexKey(pushQ, pushR))) {
            if (stunDurationTicks >= enemy.stunTicks) {
              enemy.stunTicks = stunDurationTicks;
              if (ctx.recordTelemetry) ctx.stunSourceByUnitId.set(enemy.id, unit.id);
            }
            addLog(ctx, unit.team, 'status', `${unitLabel(enemy, ctx.playerFaction)} collided and is stunned for ${CLASS_BALANCE.barbarianStunSec}s`, unit.id, enemy.id);
          } else {
            occupied.delete(hexKey(enemy.q, enemy.r));
            enemy.q = pushQ;
            enemy.r = pushR;
            if (enemy.activeCast) {
              enemy.activeCast.lockedHex = { q: pushQ, r: pushR };
            }
            occupied.add(hexKey(enemy.q, enemy.r));
            if (stunDurationTicks >= enemy.stunTicks) {
              enemy.stunTicks = stunDurationTicks;
              if (ctx.recordTelemetry) ctx.stunSourceByUnitId.set(enemy.id, unit.id);
            }
            addLog(ctx, unit.team, 'status', `${unitLabel(enemy, ctx.playerFaction)} is knocked back and stunned for ${CLASS_BALANCE.barbarianStunSec}s`, unit.id, enemy.id);
          }
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'barbarian_super_cleave');
      return true;
    }
    case 'assassin': {
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const sorted = enemies
        .filter((e) => !isUnitInvisible(e) && hexDistance(unit, e) <= radius)
        .sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));

      let chosenEnemy: BattleUnitState | null = null;
      let destHex: AxialCoord | null = null;

      for (const cand of sorted) {
        const freeAdj = getShadowSlashLandings(cand, occupied);
        if (freeAdj.length > 0) {
          chosenEnemy = cand;
          destHex = freeAdj[0];
          break;
        }
      }

      if (!chosenEnemy || !destHex) return false;

      cancelKillVanish(ctx, unit, CLASS_DEFS.assassin.superName[unitSide]);

      const oldQ = unit.q;
      const oldR = unit.r;
      unit.q = destHex.q;
      unit.r = destHex.r;
      unit.facingDir = closestHexDir(unit, chosenEnemy, unit.facingDir);
      unit.targetId = chosenEnemy.id;

      const teleportFx = addEffect(ctx, {
        type: 'teleport',
        sourceId: unit.id,
        classId: unit.classId,
        team: unit.team,
        q: oldQ,
        r: oldR,
        targetQ: unit.q,
        targetR: unit.r,
        victimQ: chosenEnemy.q,
        victimR: chosenEnemy.r,
        ttlTicks: 10,
      });

      const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
      const superRawT1 = ctx.balanceOverrides?.assassinSuperRaw?.[0] ?? CLASS_BALANCE.assassinSuperRawT1;
      const uncritDamage = shadowSlashRawDamage(ctx, chosenEnemy, superRawT1);
      const rawDamage = isCrit ? Math.ceil(uncritDamage * CLASS_BALANCE.criticalDamageMultiplier) : uncritDamage;

      const swipeFx = addEffect(ctx, {
        type: 'melee_swipe',
        sourceId: unit.id,
        classId: unit.classId,
        team: unit.team,
        q: unit.q,
        r: unit.r,
        targetQ: chosenEnemy.q,
        targetR: chosenEnemy.r,
        isCrit,
        ttlTicks: 6,
      });

      addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} blinks to ${unitLabel(chosenEnemy, ctx.playerFaction)} with ${superName}!`, unit.id, chosenEnemy.id);
      const { actualHPDamage, killed } = applyDamage(ctx, unit, chosenEnemy, rawDamage, {
        sourceKind: 'assassin_super',
        isRanged: false,
        isCrit,
        sourceHex: { q: unit.q, r: unit.r },
      });
      revealOpeningVanish(ctx, unit);
      if (teleportFx) teleportFx.killed = killed;
      if (swipeFx) swipeFx.killed = killed;
      if (ctx.recordTelemetry) {
        const at = ctx.telemetryMap.get(unit.id);
        if (at) {
          at.supersCast += 1;
          at.superDamageDealt = (at.superDamageDealt ?? 0) + actualHPDamage;
          at.superRelocations = (at.superRelocations ?? 0) + 1;
          if (killed) at.superKills = (at.superKills ?? 0) + 1;
        }
      }

      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'archer': return false; // Barrage is cast from its validated firing solution.
    case 'mage': {
      if (!target) return false;
      // Pick target (or best cluster center among enemies in range)
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      if (ctx.recordTelemetry) {
        const mt = ctx.telemetryMap.get(unit.id);
        if (mt) mt.supersCast += 1;
      }
      const cluster = getFlowerCluster(target);
      const clusterSet = new Set(cluster.map((h) => hexKey(h.q, h.r)));

      addEffect(ctx, {
        type: 'flower_aoe',
        team: unit.team,
        q: target.q,
        r: target.r,
        sourceQ: unit.q,
        sourceR: unit.r,
        sourceId: unit.id,
        ttlTicks: unit.tier === 3 ? Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND) : 14,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit, ctx.playerFaction)} casts ${superName} at (${target.q},${target.r})!`, unit.id);

      const freezeBase = unit.tier === 3 ? CLASS_BALANCE.mageSuperFreezeSecT3 : CLASS_BALANCE.mageSuperFreezeSecT1;
      const freezeDuration = getDominionTicks(ctx, unit, freezeBase);
      if (unit.tier === 3) {
        ctx.frostFields.push({
          team: unit.team,
          hexes: cluster.map((h) => ({ ...h })),
          ticks: Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND),
        });
      }
      let pillarTargetsHit = 0;
      for (const e of enemies) {
        if (clusterSet.has(hexKey(e.q, e.r))) {
          pillarTargetsHit += 1;
          const rawDamage = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
          const { killed } = applyDamage(ctx, unit, e, rawDamage, {
            sourceKind: 'mage_super_aoe',
            isRanged: true,
            isCrit: false,
            sourceHex: { q: unit.q, r: unit.r },
          });
          if (!killed && e.alive) {
            if (freezeDuration >= e.freezeTicks) {
              e.freezeSourceTeam = unit.team;
              if (ctx.recordTelemetry) ctx.freezeSourceByUnitId.set(e.id, unit.id);
            }
            if (unit.tier === 3 && (!ctx.shatterSourceByUnitId.has(e.id) || freezeDuration >= e.freezeTicks)) {
              ctx.shatterSourceByUnitId.set(e.id, unit.id);
            }
            e.freezeTicks = Math.max(e.freezeTicks, freezeDuration);
          }
        }
      }
      if (ctx.recordTelemetry) {
        const teamTac = ctx.tactical.byTeam[unit.team];
        teamTac.pillarCasts += 1;
        teamTac.pillarTotalTargetsHit += pillarTargetsHit;
        let maxCluster = pillarTargetsHit;
        for (const cand of enemies) {
          const candCluster = getFlowerCluster(cand);
          const count = enemies.filter((other) => candCluster.some((h) => h.q === other.q && h.r === other.r)).length;
          if (count > maxCluster) maxCluster = count;
        }
        teamTac.pillarMaxClusterAvailable += maxCluster;
        if (pillarTargetsHit >= 2) {
          const victimTeam = unit.team === 'player' ? 'ai' : 'player';
          ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      startActiveCast(ctx, unit, 'mage_super_nova');
      return true;
    }
  }
}

function performBasicAttack(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState) {
  if (ctx.recordTelemetry) {
    const teamTac = ctx.tactical.byTeam[unit.team];
    const forcedByTaunt = unit.tauntTicks > 0 && unit.tauntSourceId === target.id;
    if (forcedByTaunt) {
      teamTac.attacksForcedByTaunt += 1;
      if (unit.tauntSourceId) {
        const srcT = ctx.telemetryMap.get(unit.tauntSourceId);
        if (srcT) srcT.tauntRedirects = (srcT.tauntRedirects ?? 0) + 1;
      }
    } else {
      teamTac.freeTargetAttacks += 1;
      if (unit.classId === 'assassin') {
        if (target.range > 1) teamTac.assassinBacklineAttacks += 1;
        else teamTac.assassinFrontlineAttacks += 1;
        if (target.hp / Math.max(1, target.maxHp) <= 0.45) {
          teamTac.lowHpExecutes += 1;
        }
        const chosenOutcome = getBasicDamageOutcomes(ctx, unit, target);
        if (chosenOutcome.normal < target.hp) {
          const missed = ctx.units.some((other) => {
            if (!other.alive || other.team === unit.team || other.id === target.id || isUnitInvisible(other)) {
              return false;
            }
            if (hexDistance(unit, other) > unit.range) return false;
            return getBasicDamageOutcomes(ctx, unit, other).normal >= other.hp;
          });
          if (missed) teamTac.missedExecutions += 1;
        }
      }
    }
  }
  if (unit.classId === 'assassin') cancelKillVanish(ctx, unit, 'basic attack');
  unit.facingDir = closestHexDir(unit, target, unit.facingDir);
  unit.attackCount += 1;

  const isRanged = unit.range > 1;
  const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
  const effectiveAtk = getEffectiveAtk(unit);
  const ambushUsed = unit.classId === 'assassin' && unit.vanishBonusReady;
  const rawDamage = computeBasicRawDamage(unit, isCrit);
  if (ambushUsed) {
    unit.vanishBonusReady = false;
    if (ctx.recordTelemetry) {
      const ut = ctx.telemetryMap.get(unit.id);
      if (ut) ut.passiveActivations += 1;
    }
  }

  const unitSide = resolveTeamClassSide(unit.team, ctx.playerFaction);

  if (isRanged) {
    addEffect(ctx, {
      type: 'projectile',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      projectileStyle: unit.classId === 'mage' ? (unitSide === 'ai' ? 'twin_lightning' : 'orb') :
        unitSide === 'ai' ? 'pulse' : 'arrow',
      isCrit,
      ttlTicks: 5,
    });
  } else {
    addEffect(ctx, {
      type: 'melee_swipe',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      isCrit,
      classId: unit.classId,
      ttlTicks: 5,
    });
  }

  applyDamage(ctx, unit, target, rawDamage, {
    sourceKind: isRanged ? 'ranged_basic' : 'melee_basic',
    isRanged,
    isCrit,
    label: ctx.recordLogs ? CLASS_DEFS[unit.classId].basicAttackName[unitSide] : undefined,
    sourceHex: { q: unit.q, r: unit.r },
  });
  if (unit.classId === 'assassin') revealOpeningVanish(ctx, unit);

  gainEnergy(unit, CLASS_BALANCE.basicAttackEnergyGain);

  // Barbarian / rzr Passive: heal 5% max HP (rounded up) every 3rd basic attack
  if (unit.classId === 'barbarian') {
    if (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks === 0 && unit.alive) {
      const rawHeal = Math.ceil(unit.maxHp * CLASS_BALANCE.barbarianHealPctMaxHp);
      const healed = Math.min(unit.maxHp - unit.hp, rawHeal);
      const overheal = Math.max(0, rawHeal - healed);
      if (ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(unit.id);
        if (ut) {
          ut.healingDone += healed;
          ut.overhealing += overheal;
          if (healed > 0) ut.passiveActivations += 1;
        }
      }
      if (healed > 0) {
        unit.hp += healed;
        addEffect(ctx, { type: 'heal', team: unit.team, q: unit.q, r: unit.r, text: `+${healed}`, ttlTicks: 12 });
      }
    }
  }

  // Archer / ==> Passive: attack speed ramp
  if (unit.classId === 'archer') {
    const { interval, maxStacks } = getArcherRamp(unit.tier);
    if (unit.attackCount % interval === 0 && unit.atkSpeedStacks < maxStacks) {
      unit.atkSpeedStacks += 1;
      if (ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(unit.id);
        if (ut) ut.passiveActivations += 1;
      }
      if (ctx.recordLogs) addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)} gains ${CLASS_DEFS.archer.passiveName[unitSide]} (${unit.atkSpeedStacks}/${maxStacks})`, unit.id);
    }
  }

  // Mage passive splashes to two or four cells on the far side of its target.
  if (unit.classId === 'mage') {
    const splashPct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
    const splashRaw = effectiveAtk * splashPct;
    const splashTargets = getMageSplashTargets(ctx, unit, target);
    if (splashTargets.length > 0 && ctx.recordTelemetry) {
      const ut = ctx.telemetryMap.get(unit.id);
      if (ut) ut.passiveActivations += 1;
      const teamTac = ctx.tactical.byTeam[unit.team];
      teamTac.mageSplashHits += splashTargets.length;
      if (splashTargets.length >= 2) {
        const victimTeam = unit.team === 'player' ? 'ai' : 'player';
        ctx.tactical.byTeam[victimTeam].aoeMultiHitsTaken += 1;
      }
    }
    for (const s of splashTargets) {
      addEffect(ctx, {
        type: 'splash_arc',
        team: unit.team,
        casterTier: unit.tier,
        q: target.q,
        r: target.r,
        targetQ: s.q,
        targetR: s.r,
        sourceQ: unit.q,
        sourceR: unit.r,
        sourceId: unit.id,
        ttlTicks: 8,
      });
      applyDamage(ctx, unit, s, splashRaw, {
        sourceKind: 'mage_splash',
        isRanged: true,
        isCrit: false,
        label: CLASS_DEFS.mage.passiveName[unitSide],
        sourceHex: { q: unit.q, r: unit.r },
      });
    }
  }
}

function moveUnit(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights,
  controller: CombatController,
) {
  const occupied = getOccupiedSet(ctx, unit.id);
  const neighbors = hexNeighbors(unit.q, unit.r).filter((h) => !occupied.has(hexKey(h.q, h.r)));
  if (neighbors.length === 0) {
    if (ctx.recordTelemetry && hexDistance(unit, target) > unit.range) {
      ctx.tactical.byTeam[unit.team].moveBlockedByNoPath = (ctx.tactical.byTeam[unit.team].moveBlockedByNoPath ?? 0) + 1;
    }
    return;
  }

  const dist = hexDistance(unit, target);
  const improvedTactics = controller === 'advanced' || (controller === 'legacy' && hasGameplayChange('tactics'));

  // Ranged kiting check
  if (unit.range > 1 && controller !== 'basic') {
    const desiredDist = unit.range + (1 - unit.range) * (1 - preference(weights, 'd_kite'));
    if (dist < desiredDist && dist < unit.range) {
      const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team && (!improvedTactics || !isUnitInvisible(u)));
      const observedNeighbors = controller === 'advanced' ? hexNeighbors(unit.q, unit.r).filter((cell) => {
        const blocker = getUnitAtHex(ctx, cell.q, cell.r);
        return !blocker || (blocker.team !== unit.team && isUnitInvisible(blocker));
      }) : neighbors;
      const bestKite = spacingHex(unit, target, observedNeighbors, enemies, improvedTactics, costsEnabled(ctx, controller) && unit.energy >= unit.maxEnergy && unit.actionCooldownTicks <= 0);
      if (bestKite && !occupied.has(hexKey(bestKite.q, bestKite.r))) {
        if (ctx.recordTelemetry) {
          ctx.tactical.byTeam[unit.team].rangedKiteMoves += 1;
        }
        unit.q = bestKite.q;
        unit.r = bestKite.r;
        unit.facingDir = closestHexDir(unit, target, unit.facingDir);
        unit.moveCooldownTicks = getMoveTicks(ctx, unit);
        return;
      } else if (ctx.recordTelemetry) {
        ctx.tactical.byTeam[unit.team].rangedKiteBlocked += 1;
      }
    } else if (ctx.recordTelemetry && dist <= 1) {
      const couldHaveKited = neighbors.some((n) => hexDistance(n, target) > dist && hexDistance(n, target) <= unit.range);
      if (couldHaveKited) {
        ctx.tactical.byTeam[unit.team].rangedKiteOpportunitiesMissed += 1;
      }
    }
  }

  // Advance toward target if out of range (BFS around allies, enemies, and invisible blockers)
  if (dist > unit.range) {
    let nextHex: Readonly<AxialCoord> | null = null;
    if (improvedTactics) {
      let best = -Infinity;
      for (const hex of neighbors) {
        const distance = hexDistance(hex, target);
        if (distance > unit.range) continue;
        const cluster = unit.classId === 'barbarian' ? ctx.units.filter((enemy) =>
          enemy.alive && enemy.team !== unit.team && !isUnitInvisible(enemy) && hexDistance(hex, enemy) === 1
        ).length : 0;
        const score = -distance - Math.abs(hex.r - unit.r) * 0.01 + cluster * preference(weights, 'w_cluster');
        if (score > best) {
          best = score;
          nextHex = hex;
        }
      }
    }
    nextHex ??= findAdvanceHex(ctx.units, unit, target, dist);
    if (nextHex) {
      unit.q = nextHex.q;
      unit.r = nextHex.r;
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      unit.moveCooldownTicks = getMoveTicks(ctx, unit);
    } else if (ctx.recordTelemetry) {
      ctx.tactical.byTeam[unit.team].moveBlockedByNoPath = (ctx.tactical.byTeam[unit.team].moveBlockedByNoPath ?? 0) + 1;
    }
  } else if (ctx.recordTelemetry) {
    ctx.tactical.byTeam[unit.team].tacticalHoldTicks = (ctx.tactical.byTeam[unit.team].tacticalHoldTicks ?? 0) + 1;
  }
}

export function runBattleSimulation(options: SimulationOptions): BattleResult {
  const rng = new SeededRNG(options.seed);
  const controllers = options.controllers ?? CAMPAIGN_CONTROLLERS;
  const previousSteps = new Map<BattleUnitState, { q: number; r: number; until: number; attacks: number }>();
  const tacticalDecisions: TacticalDecision[] | undefined = options.recordTacticalDecisions ? [] : undefined;
  const playerWeights = options.playerWeights ?? getDefaultPSOProfile();
  const aiWeights = options.aiWeights ?? getDefaultPSOProfile();
  const demo = options.trainingDemo;
  const units = createBattleUnits(
    options.playerFormation,
    options.aiFormation,
    options.assassinExperiment,
    options.balanceOverrides
  );

  applyTrainingOverrides(units, demo?.unitOverrides);

  const initialPlayerMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'player').reduce((s, u) => s + u.maxHp, 0)
  );
  const initialAiMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.maxHp, 0)
  );

  const synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>> = {
    player: computeTeamSynergyRanks(options.playerFormation),
    ai: computeTeamSynergyRanks(options.aiFormation),
  };

  const recordTelemetry = options.recordTelemetry !== false;
  const ctx: SimContext = {
    tick: 0,
    controllers,
    tacticalStage: options.tacticalStage,
    units,
    playerWeights,
    aiWeights,
    rng,
    isOverclock: options.isOverclock,
    assassinExperiment: options.assassinExperiment,
    balanceOverrides: options.balanceOverrides,
    trainingDemo: demo,
    recordSnapshots: !!options.recordSnapshots,
    recordLogs: !!options.recordLogs,
    recordTelemetry,
    recordResearch: options.recordResearch && recordTelemetry,
    playerFaction: options.playerFaction ?? 'magic',
    logs: [],
    effects: [],
    effectSeq: 0,
    retaliationProjectiles: [],
    projectileSeq: 0,
    mageChains: [],
    chainSeq: 0,
    initialPlayerMaxHp,
    initialAiMaxHp,
    synergyRanks,
    frostFields: [],
    telemetryMap: createUnitTelemetry(units, recordTelemetry),
    shieldSourceByUnitId: new Map(),
    allyShieldCredits: new Map(),
    stunSourceByUnitId: new Map(),
    freezeSourceByUnitId: new Map(),
    shatterSourceByUnitId: new Map(),
    diedAtTickByUnitId: new Map(),
    unitLastKillTick: new Map(),
    moveLockUntilTickByUnitId: new Map(),
    pendingPassiveLockByUnitId: new Map(),
    suddenDeathDamage: { player: 0, ai: 0 },
    suddenDeathDeaths: { player: 0, ai: 0 },
    tactical: createTacticalTelemetry(),
  };

  const snapshots: BattleSnapshot[] = [];
  const useGuard = hasGameplayChange('protection');
  const useFrontline = hasGameplayChange('frontline');
  if (ctx.recordLogs || ctx.recordSnapshots) {
    for (const unit of ctx.units) {
      if (!isUnitInvisible(unit)) continue;
      if (ctx.recordLogs) {
        addLog(ctx, unit.team, 'status', `${unitLabel(unit, ctx.playerFaction)} begins combat with ${unit.initialVanishTicks / TICKS_PER_SECOND}s initial invisibility`, unit.id);
      }
      addEffect(ctx, { type: 'aoe_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
    }
  }
  if (ctx.recordSnapshots) {
    snapshots.push(captureSnapshot(ctx));
  }

  const hardTickLimit = demo?.maxTicks !== undefined
    ? Math.max(1, Math.min(MAX_TICKS, demo.maxTicks))
    : SUDDEN_DEATH_HARD_CAP;
  let wipeTick: number | null = null;

  while (ctx.tick < hardTickLimit) {
    const playerAlive = ctx.units.some((u) => u.alive && u.team === 'player');
    const aiAlive = ctx.units.some((u) => u.alive && u.team === 'ai');
    if (!playerAlive || !aiAlive) {
      if (demo?.tailTicksAfterTeamWipe && demo.tailTicksAfterTeamWipe > 0) {
        if (wipeTick === null) wipeTick = ctx.tick;
        if (ctx.tick - wipeTick >= demo.tailTicksAfterTeamWipe) break;
      } else {
        break;
      }
    }

    ctx.tick += 1;

    expireVisualEffects(ctx);

    // Time Up (30.0s): Sudden Death — all units pause in place and rapidly lose HP until last unit stands
    if (ctx.tick > MAX_TICKS) {
      if (ctx.tick === MAX_TICKS + 1) {
        cancelAllRetaliationProjectiles(ctx);
        endVanish(ctx, 'Sudden Death');
        for (const u of ctx.units) {
          clearUnitCastState(ctx, u);
        }
        addLog(
          ctx,
          'system',
          'overclock',
          'Time Up (30.0s): Sudden Death! All units halt and HP rapidly drains.'
        );
      }

      const sdStep = ctx.tick - MAX_TICKS;
      for (const u of ctx.units) {
        if (!u.alive) continue;
        if (ctx.recordResearch) {
          const stats = ctx.telemetryMap.get(u.id)!;
          if (u.frenzyTicks > 0) stats.frenzyMs = (stats.frenzyMs ?? 0) + CLASS_BALANCE.tickMs;
          if (u.freezeTicks > 0 || u.stunTicks > 0 || u.tauntTicks > 0) {
            stats.ccReceivedMs = (stats.ccReceivedMs ?? 0) + CLASS_BALANCE.tickMs;
          }
        }
        if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
        const drain = Math.min(u.hp, CLASS_BALANCE.suddenDeathDamagePerTick);
        u.hp -= drain;
        if (ctx.recordTelemetry && drain > 0) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.suddenDeathDamageTaken += drain;
          ctx.suddenDeathDamage[u.team] += drain;
        }
        if (sdStep % 4 === 1 && u.hp > 0) {
          u.hitFlashTicks = 1;
        }
        if (u.hp <= 0) {
          u.hp = 0;
          u.alive = false;
          clearUnitCastState(ctx, u);
          if (ctx.recordTelemetry) {
            const ut = ctx.telemetryMap.get(u.id);
            if (ut) ut.killedBySuddenDeath = true;
            if (!ctx.diedAtTickByUnitId.has(u.id)) {
              ctx.diedAtTickByUnitId.set(u.id, ctx.tick);
            }
            ctx.suddenDeathDeaths[u.team] += 1;
          }
          addLog(
            ctx,
            u.team === 'player' ? 'ai' : 'player',
            'kill',
            `${unitLabel(u, ctx.playerFaction)} fell to Time-Up HP drain`,
            undefined,
            u.id
          );
        }
      }

      if (ctx.recordSnapshots) {
        snapshots.push(captureSnapshot(ctx));
      }
      continue;
    }

    // Attribute realized effective crowd-control & stealth ticks on living units before ticking down timers
    if (ctx.recordTelemetry) {
      for (const u of ctx.units) {
        if (!u.alive) continue;
        if (ctx.recordResearch) {
          const stats = ctx.telemetryMap.get(u.id)!;
          stats.idleMs = (stats.idleMs ?? 0) + CLASS_BALANCE.tickMs;
        }
        if (isUnitInvisible(u)) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.totalStealthMs = (ut.totalStealthMs ?? 0) + CLASS_BALANCE.tickMs;
        }
        if (u.tauntTicks > 0 && u.tauntSourceId) {
          const srcT = ctx.telemetryMap.get(u.tauntSourceId);
          if (srcT) srcT.tauntTotalDurationMs = (srcT.tauntTotalDurationMs ?? 0) + CLASS_BALANCE.tickMs;
        }
        const hardSourceId =
          u.freezeTicks > 0
            ? ctx.freezeSourceByUnitId.get(u.id)
            : u.stunTicks > 0
              ? ctx.stunSourceByUnitId.get(u.id)
              : undefined;
        if (hardSourceId) {
          const srcT = ctx.telemetryMap.get(hardSourceId);
          if (srcT) srcT.ccInflictedMs += CLASS_BALANCE.tickMs;
        } else if (u.tauntTicks > 0 && u.tauntSourceId) {
          const srcT = ctx.telemetryMap.get(u.tauntSourceId);
          if (srcT) srcT.ccInflictedMs += CLASS_BALANCE.tickMs;
        }
      }
    }

    // Advance simulation-controlled delayed retaliation projectiles before units move/act on this tick
    stepRetaliationProjectiles(ctx);

    // Singularity Overclock (Year 5): +1 Energy Pip every 2 seconds
    if (ctx.isOverclock && ctx.tick % OVERCLOCK_TICKS === 0) {
      for (const u of ctx.units) {
        if (u.alive) gainEnergy(u, 1);
      }
      addLog(ctx, 'system', 'overclock', `Singularity Overclock: +1 ${getFactionResourceLabel(ctx.playerFaction)} to all units`);
    }

    // Tick down status timers, active casts, & cooldowns
    for (const u of ctx.units) {
      if (!u.alive) continue;
      refreshUnitActiveCast(ctx, u);
      const prevMoveInterval = getMoveTicks(ctx, u);
      const wasInvisible = isUnitInvisible(u);
      if (u.classId === 'barbarian' && !u.frenzyUsed && u.hp < u.maxHp * CLASS_BALANCE.barbarianFrenzyHpThreshold) {
        u.frenzyUsed = true;
        u.frenzyTicks = Math.round(CLASS_BALANCE.barbarianFrenzyDurationSec * TICKS_PER_SECOND);
        if (ctx.recordTelemetry) {
          const ut = ctx.telemetryMap.get(u.id);
          if (ut) ut.passiveActivations += 1;
        }
        startActiveCast(ctx, u, 'barbarian_passive_frenzy');
        const barbSide = resolveTeamClassSide(u.team, ctx.playerFaction);
        addLog(ctx, u.team, 'status', `${unitLabel(u, ctx.playerFaction)} activates ${CLASS_DEFS.barbarian.passiveName[barbSide]}`, u.id);
      }
      if (u.frenzyTicks > 0) u.frenzyTicks -= 1;
      if (u.initialVanishTicks > 0) {
        u.initialVanishTicks -= 1;
        if (ctx.recordLogs && u.initialVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u, ctx.playerFaction)}'s initial invisibility ends`, u.id);
        }
      }
      if (u.killVanishTicks > 0) {
        u.killVanishTicks -= 1;
        if (ctx.recordLogs && u.killVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u, ctx.playerFaction)}'s kill-triggered invisibility ends`, u.id);
        }
      }
      syncVanishTicks(u);
      if (u.atkSlowTicks > 0) u.atkSlowTicks -= 1;
      if (u.moveSlowTicks > 0) u.moveSlowTicks -= 1;
      rescaleMoveCooldown(ctx, u, prevMoveInterval);
      if (wasInvisible && !isUnitInvisible(u)) {
        addEffect(ctx, { type: 'stealth_end', team: u.team, classId: u.classId, sourceId: u.id, q: u.q, r: u.r, ttlTicks: 8 });
      }
      if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
      if (u.shieldTicks > 0) {
        u.shieldTicks -= 1;
        if (u.shieldTicks === 0) {
          if (ctx.recordTelemetry && u.shield > 0) {
            ctx.tactical.byTeam[u.team].unusedShieldExpired += u.shield;
          }
          u.shield = 0;
          clearReflectiveShieldState(u);
          ctx.allyShieldCredits.delete(u.id);
          if (ctx.recordTelemetry) ctx.shieldSourceByUnitId.delete(u.id);
        }
      }
      if (u.reflectiveShieldTicks && --u.reflectiveShieldTicks === 0) {
        const expired = u.reflectiveShield ?? 0;
        u.shield = Math.max(0, +(u.shield - expired).toFixed(6));
        clearReflectiveShieldState(u);
        if (ctx.recordTelemetry) ctx.tactical.byTeam[u.team].unusedShieldExpired += expired;
        if (u.shield === 0) u.shieldTicks = 0;
      }
      if (u.tauntTicks > 0) {
        u.tauntTicks -= 1;
        if (u.tauntTicks === 0) clearTaunt(u);
      }
      if (u.slowTicks > 0) u.slowTicks -= 1;
      if (u.stunTicks > 0) {
        u.stunTicks -= 1;
        if (u.stunTicks === 0 && ctx.recordTelemetry) ctx.stunSourceByUnitId.delete(u.id);
      }

      if (u.freezeTicks > 0) {
        u.freezeTicks -= 1;
        if (u.freezeTicks === 0 && ctx.recordTelemetry) ctx.freezeSourceByUnitId.delete(u.id);
        if (u.freezeTicks === 0 && ctx.shatterSourceByUnitId.has(u.id)) {
          const casterId = ctx.shatterSourceByUnitId.get(u.id)!;
          ctx.shatterSourceByUnitId.delete(u.id);
          const caster = ctx.units.find((c) => c.id === casterId) ?? null;
          const casterSide = resolveTeamClassSide(caster?.team ?? 'player', ctx.playerFaction);
          addEffect(ctx, { type: 'shatter', team: caster?.team ?? 'player', q: u.q, r: u.r, ttlTicks: 10 });
          applyDamage(ctx, caster, u, CLASS_BALANCE.mageSuperShatterBonus, {
            sourceKind: 'mage_shatter',
            isRanged: true,
            isCrit: false,
            label: MAGE_STATUS.secondaryHit[casterSide],
            skipProvocation: true,
          });
        }
      }

      if (u.alive && u.freezeTicks <= 0 && u.stunTicks <= 0) {
        if (u.actionCooldownTicks > 0) u.actionCooldownTicks -= 1;
        if (u.moveCooldownTicks > 0) u.moveCooldownTicks -= 1;
        if (u.energy >= u.maxEnergy && !u.activeCast?.locksBasicAttack) u.superWaitTicks += 1;
      }
    }

    for (const field of ctx.frostFields) {
      field.ticks -= 1;
      for (const u of ctx.units) {
        if (!u.alive || u.team === field.team) continue;
        if (u.freezeTicks <= 0 && field.hexes.some((h) => h.q === u.q && h.r === u.r)) {
          const prevMoveInterval = getMoveTicks(ctx, u);
          u.fieldSourceTeam = field.team;
          u.atkSlowTicks = Math.max(u.atkSlowTicks, 2);
          u.moveSlowTicks = Math.max(u.moveSlowTicks, 2);
          rescaleMoveCooldown(ctx, u, prevMoveInterval);
        }
      }
    }
    ctx.frostFields = ctx.frostFields.filter((field) => field.ticks > 0);

    // Deterministic shuffled unit order per tick to avoid persistent index bias
    const order = [...ctx.units].filter((u) => u.alive);
    if (order.length > 1) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng.next() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
    }

    for (const u of order) {
      if (!u.alive) continue;
      const moveLockedByCast = isUnitMovementLockedByCast(ctx, u);
      const attackLockedByCast = Boolean(u.activeCast?.locksBasicAttack);
      const controller = controllers[u.team];
      const guardKnight = controller === 'legacy' && useGuard && u.classId === 'knight';
      const defensiveKnight = u.classId === 'knight' && (controller !== 'legacy' || guardKnight);
      const unitDemoCfg = ctx.trainingDemo?.unitOverrides?.[u.id];
      const taunted = (guardKnight || controller === 'advanced') && Boolean(visibleTaunter(ctx.units, u));
      const canEnemyAttack = (enemy: BattleUnitState) =>
        ctx.trainingDemo?.unitOverrides?.[enemy.id]?.allowBasicAttack !== false &&
        enemy.actionCooldownTicks <= (ctx.trainingDemo?.unitOverrides?.[enemy.id]?.basicAttackIntervalTicks ??
          getActionIntervalTicks(ctx, enemy));
      let response = guardKnight && useFrontline && !taunted ? planKnightProtection(
        ctx.units, u, knightTauntRadius(u, ctx.balanceOverrides?.knightProvocationRadiusT1),
        unitDemoCfg?.allowMove !== false,
        (enemy) => ctx.trainingDemo?.unitOverrides?.[enemy.id]?.allowBasicAttack !== false &&
          enemy.actionCooldownTicks <= getActionIntervalTicks(ctx, enemy) &&
          (visibleTaunter(ctx.units, enemy)?.id ?? u.id) === u.id,
      ) : null;
      if (guardKnight && useFrontline && (response || u.protectionTargetId)) {
        u.protectionTargetId = response?.target.id ?? null;
        u.protectionAllyId = response?.ally.id ?? null;
      }

      if (ctx.recordTelemetry && moveLockedByCast) {
        ctx.tactical.byTeam[u.team].castLockedTicks = (ctx.tactical.byTeam[u.team].castLockedTicks ?? 0) + 1;
        const ut = ctx.telemetryMap.get(u.id);
        if (ut) ut.castLockMs = (ut.castLockMs ?? 0) + CLASS_BALANCE.tickMs;
      }

      if (u.freezeTicks > 0 || u.stunTicks > 0) {
        if (controller === 'advanced' && u.protectionTargetId) {
          u.protectionTargetId = null;
          u.protectionAllyId = null;
        }
        if (ctx.recordTelemetry) {
          ctx.tactical.byTeam[u.team].moveBlockedByCc = (ctx.tactical.byTeam[u.team].moveBlockedByCc ?? 0) + 1;
        }
        continue;
      }

      const priorStep = previousSteps.get(u);
      const recent = priorStep && priorStep.until >= ctx.tick && priorStep.attacks === u.attackCount ? priorStep : undefined;
      const priorTarget = u.targetId;
      const tracing = tacticalDecisions && controller === 'advanced';
      const traceStart = tacticalDecisions?.length;
      const attacksBefore = u.attackCount;
      const energyBefore = u.energy;
      const originQ = u.q, originR = u.r;
      ctx.targetOptions = tracing ? [] : undefined;
      if (tracing) ctx.comparison = undefined;
      const observe = u.team === 'ai' ? options.onMachineDecisionMs : undefined;
      const decisionStart = observe ? performance.now() : 0;
      try {
      const weights = getWeightsForUnit(ctx, u);
      const guard = guardKnight && !useFrontline && !taunted ? planKnightGuard(ctx.units, u) : null;
      if (guardKnight && !useFrontline && !taunted && (guard || u.guardTargetId)) u.guardTargetId = guard?.ally.id ?? null;
      const ordinary = guard || response ? null : selectTarget(ctx, u, weights, controller);
      if (controller === 'advanced') {
        response = !taunted ? chooseAssistance({
          coordinated: coordinated(ctx), previous: coordinated(ctx) ? recent : undefined,
          costs: costsEnabled(ctx, controller) && u.actionCooldownTicks <= 0 && !!ordinary && hexDistance(u, ordinary) <= u.range,
          units: ctx.units, unit: u, ordinary, weights, tick: ctx.tick, trace: tacticalDecisions,
          canMove: !moveLockedByCast && unitDemoCfg?.allowMove !== false,
          canAttack: !attackLockedByCast && unitDemoCfg?.allowBasicAttack !== false,
          canEnemyAttack: (enemy) => canEnemyAttack(enemy) && enemy.stunTicks <= 0 && enemy.freezeTicks <= 0 &&
            !enemy.activeCast?.locksBasicAttack && (visibleTaunter(ctx.units, enemy)?.id ?? enemy.targetId) === enemy.targetId,
          tierOneTauntRadius: ctx.balanceOverrides?.knightProvocationRadiusT1,
        }) : null;
        if (response || u.protectionTargetId) {
          u.protectionTargetId = response?.target.id ?? null;
          u.protectionAllyId = response?.ally.id ?? null;
        }
      }
      let target = guard ? guard.attackTarget() : response?.target ?? ordinary;
      if (!target && !defensiveKnight) {
        u.targetId = null;
        continue;
      }

      u.targetId = target?.id ?? null;

      // Movement phase (step toward or kite unless locked by an active stationary cast)
      const preMoveQ = u.q;
      const preMoveR = u.r;
      if (u.moveCooldownTicks <= 0 && !moveLockedByCast && unitDemoCfg?.allowMove !== false) {
        if (guard || response) {
          const step = guard?.step ?? response?.step;
          if (step && !getUnitAtHex(ctx, step.q, step.r)) {
            u.facingDir = closestHexDir(u, step, u.facingDir);
            u.q = step.q;
            u.r = step.r;
            u.moveCooldownTicks = getMoveTicks(ctx, u);
            if (guard) target = guard.attackTarget();
          } else if (step && response) {
            // An unobserved blocker invalidated the step at execution.
            response = null;
            u.protectionTargetId = null;
            u.protectionAllyId = null;
            target = ordinary ?? selectTarget(ctx, u, weights, controller);
            if (target) moveUnit(ctx, u, target, weights, controller);
          } else if (!step && response && !response.tauntCoverage && controller === 'advanced' &&
            u.range > 1 && target) {
            moveUnit(ctx, u, target, weights, controller);
          }
        } else if (target) {
          moveUnit(ctx, u, target, weights, controller);
        }
      } else if (ctx.recordTelemetry && (target || guard?.step)) {
        const distNow = target ? hexDistance(u, target) : Infinity;
        const wantsKite = controller !== 'basic' && Boolean(target) && u.range > 1 && distNow < u.range &&
          distNow < u.range + (1 - u.range) * (1 - preference(weights, 'd_kite'));
        const wantsMove = guard || response ? Boolean(guard?.step ?? response?.step) : distNow > u.range || wantsKite;
        if (moveLockedByCast) {
          if (u.moveCooldownTicks <= 0 && wantsMove) {
            ctx.tactical.byTeam[u.team].moveBlockedByCastLock =
              (ctx.tactical.byTeam[u.team].moveBlockedByCastLock ?? 0) + 1;
          }
        } else if (u.moveCooldownTicks > 0 && wantsMove) {
          ctx.tactical.byTeam[u.team].moveBlockedByCooldown =
            (ctx.tactical.byTeam[u.team].moveBlockedByCooldown ?? 0) + 1;
        }
      }
      const blocked = costsEnabled(ctx, controller) && !taunted && u.range > 1 &&
        u.actionCooldownTicks <= 0 && u.moveCooldownTicks <= 0;
      if ((response || blocked) && target && hexDistance(u, target) > u.range) {
        const melee = ctx.units.filter((enemy) => enemy.alive && enemy.team !== u.team &&
          !isUnitInvisible(enemy) && hexDistance(u, enemy) <= u.range);
        if (melee.length) target = scoreTargetPool(ctx, u, melee, weights, controller);
      }
      u.targetId = target?.id ?? null;
      const movedVoluntarilyThisTick = u.q !== preMoveQ || u.r !== preMoveR;
      const research = ctx.recordResearch ? ctx.telemetryMap.get(u.id) : undefined;
      if (movedVoluntarilyThisTick && (research || controller === 'advanced' && coordinated(ctx))) {
        previousSteps.set(u, { q: preMoveQ, r: preMoveR, until: ctx.tick + 2 * u.moveCooldownTicks, attacks: u.attackCount });
      }
      if (research) {
        if (priorTarget && target && priorTarget !== target.id) research.switches = (research.switches ?? 0) + 1;
        if (recent && movedVoluntarilyThisTick && hexDistance(recent, u) === 0) research.reversals = (research.reversals ?? 0) + 1;
        if (u.actionCooldownTicks <= 0 && !attackLockedByCast) {
          research.readyTicks = (research.readyTicks ?? 0) + 1;
          if (target && hexDistance(u, target) <= u.range) research.inRangeTicks = (research.inRangeTicks ?? 0) + 1;
          if (u.energy >= u.maxEnergy) research.superReadyTicks = (research.superReadyTicks ?? 0) + 1;
        }
      }
      if (research && movedVoluntarilyThisTick) {
        research.voluntaryMoves = (research.voluntaryMoves ?? 0) + 1;
        research.idleMs! -= CLASS_BALANCE.tickMs;
      }
      const recordSuper = research ? () => {
        research.firstSuperMs ??= ctx.tick * CLASS_BALANCE.tickMs;
        if (!movedVoluntarilyThisTick) research.idleMs! -= CLASS_BALANCE.tickMs;
      } : undefined;
      if (movedVoluntarilyThisTick && ctx.recordTelemetry) {
        const ut = ctx.telemetryMap.get(u.id);
        if (ut) {
          if (isUnitInvisible(u)) {
            ut.invisibleHexesMoved = (ut.invisibleHexesMoved ?? 0) + 1;
          }
          if (u.classId === 'assassin' && (ctx.unitLastKillTick.get(u.id) ?? -1) >= 0) {
            ut.postKillMoves = (ut.postKillMoves ?? 0) + 1;
          }
          const opposingTeam: Team = u.team === 'player' ? 'ai' : 'player';
          if (u.classId === 'assassin' && isHexInTeamZone(u.q, u.r, opposingTeam)) {
            ut.accessedBackline = true;
          }
        }
      }

      // Action phase
      const distAfterMove = target ? hexDistance(u, target) : Infinity;
      const nextActionCooldown = () =>
        unitDemoCfg?.basicAttackIntervalTicks ?? getActionIntervalTicks(ctx, u);
      if (u.actionCooldownTicks <= 0 && !attackLockedByCast) {
        if (unitDemoCfg?.allowSuper !== false && u.energy >= u.maxEnergy) {
          const superCfg = getClassAbilityCastConfig(u.classId, 'super');
          const movedDuringWindup = movedVoluntarilyThisTick && superCfg.locksMovement;
          const improvedTactics = controller !== 'legacy' || hasGameplayChange('tactics');
          if (u.classId === 'archer' && target) {
            const plan = prepareArcherBarragePlan(ctx, u, target, weights, controller);
            if (plan) {
              if (movedDuringWindup && !improvedTactics) continue;
              if (!movedDuringWindup && castArcherBarrage(ctx, u, plan)) {
                recordSuper?.();
                u.actionCooldownTicks = nextActionCooldown();
                continue;
              }
            }
          } else if (u.classId === 'assassin' && u.tier === 3 && target) {
            if (tryCastTier3ShadowSlash(ctx, u, target, weights, controller === 'basic')) {
              recordSuper?.();
              u.actionCooldownTicks = nextActionCooldown();
              continue;
            }
          } else {
            let castTarget = target;
            let superUtility = getSuperUtility(ctx, u, target, controller);
            if (improvedTactics && controller !== 'basic' && u.classId === 'mage' && !taunted) {
              if (distAfterMove > u.range) superUtility = 0;
              for (const enemy of ctx.units) {
                if (!enemy.alive || enemy.team === u.team || enemy === target || isUnitInvisible(enemy)
                  || hexDistance(u, enemy) > u.range) continue;
                const utility = getSuperUtility(ctx, u, enemy, controller);
                if (utility > superUtility + (1 - preference(weights, 'w_splash')) * 0.06) {
                  superUtility = utility;
                  castTarget = enemy;
                }
              }
            }
            const castCost = costsEnabled(ctx, controller) ? castTimeCost(ctx, u) * 0.1 : 0;
            superUtility -= castCost;
            const normalUtility = target && ((!defensiveKnight && !costsEnabled(ctx, controller)) || distAfterMove <= u.range)
              ? getBasicActionUtility(ctx, u, target, controller) : 0;
            const threshold = getSuperThreshold(weights, u, ctx, controller);
            if (tracing) ctx.comparison = { basicUtility: normalUtility, superUtility, threshold, castCost,
              castTargets: castTarget ? [castTarget.id] : [], waitLimitReached: u.superWaitTicks >= SUPER_WAIT_TICKS };
            const canCastNow = prefersSuper(superUtility, normalUtility, threshold,
              u.superWaitTicks >= SUPER_WAIT_TICKS, controller === 'basic');
            if (canCastNow && (u.classId === 'knight' || u.classId === 'assassin' || (castTarget && hexDistance(u, castTarget) <= u.range))) {
              if (movedDuringWindup && !improvedTactics) continue;
              if (!movedDuringWindup && castSuper(ctx, u, castTarget)) {
                recordSuper?.();
                u.actionCooldownTicks = nextActionCooldown();
                continue;
              }
            }
          }
        }

        if (target && unitDemoCfg?.allowBasicAttack !== false && distAfterMove <= u.range) {
          performBasicAttack(ctx, u, target);
          if (research && !movedVoluntarilyThisTick) research.idleMs! -= CLASS_BALANCE.tickMs;
          u.actionCooldownTicks = nextActionCooldown();
        }
      }
      } finally {
        if (observe) observe(performance.now() - decisionStart);
        if (tracing && tacticalDecisions) {
          if (tacticalDecisions.length === traceStart) tacticalDecisions.push({
            tick: ctx.tick, unitId: u.id, targetId: u.targetId, action: 'engage', assistance: [],
            engagementScore: ctx.targetOptions?.find(x => x.targetId === u.targetId)?.score ?? 0,
          });
          const decision = tacticalDecisions.at(-1)!;
          decision.weights = getWeightsForUnit(ctx, u);
          decision.committed = Boolean(recent || priorTarget && u.targetId === priorTarget);
          decision.alternatives = ctx.targetOptions;
          if (ctx.comparison) decision.comparison = ctx.comparison;
          if (originQ !== u.q || originR !== u.r) decision.destination = { q: u.q, r: u.r };
          decision.executed = u.attackCount > attacksBefore ? 'attack' :
            u.energy < energyBefore ? 'super' : decision.destination ? 'move' : 'hold';
        }
      }
    }

    if (ctx.recordSnapshots) {
      snapshots.push(captureSnapshot(ctx));
    }
  }

  cancelAllRetaliationProjectiles(ctx);
  endVanish(ctx, 'combat end');
  if (ctx.recordSnapshots && snapshots.length > 0 && snapshots[snapshots.length - 1].tick === ctx.tick) {
    snapshots[snapshots.length - 1] = captureSnapshot(ctx);
  }

  const livingPlayer = ctx.units.filter((u) => u.alive && u.team === 'player');
  const livingAi = ctx.units.filter((u) => u.alive && u.team === 'ai');

  const playerHpSum = livingPlayer.reduce((s, u) => s + u.hp, 0);
  const aiHpSum = livingAi.reduce((s, u) => s + u.hp, 0);

  const playerRemainingHpPct = +(playerHpSum / initialPlayerMaxHp).toFixed(4);
  const aiRemainingHpPct = +(aiHpSum / initialAiMaxHp).toFixed(4);

  let winner: Team;
  if (livingPlayer.length > 0 && livingAi.length === 0) {
    winner = 'player';
  } else if (livingAi.length > 0 && livingPlayer.length === 0) {
    winner = 'ai';
  } else if (Math.abs(playerRemainingHpPct - aiRemainingHpPct) > 1e-6) {
    winner = playerRemainingHpPct > aiRemainingHpPct ? 'player' : 'ai';
  } else if (livingPlayer.length !== livingAi.length) {
    winner = livingPlayer.length > livingAi.length ? 'player' : 'ai';
  } else {
    winner = 'player';
  }

  const playerTotalDamage = ctx.units.filter((u) => u.team === 'player').reduce((s, u) => s + u.damageDealt, 0);
  const aiTotalDamage = ctx.units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.damageDealt, 0);
  const fitnessSnapshot = captureFitnessSnapshot(ctx);


  return {
    ...(controllers.player !== 'legacy' || controllers.ai !== 'legacy' ? { combatPolicy: combatPolicyIdentity(controllers) } : {}),
    ...(tacticalDecisions ? { tacticalDecisions } : {}),
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: activeCombatRulesVersion(),
    playerFaction: ctx.playerFaction,
    winner,
    ticks: ctx.tick,
    durationMs: ctx.tick * CLASS_BALANCE.tickMs,
    seed: options.seed,
    playerRemainingHpPct,
    aiRemainingHpPct,
    playerSurvivors: livingPlayer.length,
    aiSurvivors: livingAi.length,
    playerTotalDamage,
    aiTotalDamage,
    finalUnits: copyRecordedUnits(ctx.units),
    logs: ctx.logs,
    snapshots: ctx.recordSnapshots ? snapshots : undefined,
    fitnessSnapshot,
    telemetry: buildBattleTelemetry(ctx, playerRemainingHpPct, aiRemainingHpPct),
  };
}
