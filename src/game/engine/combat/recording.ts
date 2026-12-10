import { CLASS_BALANCE } from '../classes';
import type {
  ActiveCastState, BattleFitnessSideSnapshot, BattleFitnessSnapshot, BattleSnapshot, BattleTacticalTelemetry,
  BattleTelemetrySummary, BattleUnitState, BattleUnitTelemetry, CombatLogEntry, Team, TeamBattleTelemetry, VisualEffect,
} from '../types';
import { isUnitInvisible, type SimContext } from './state';
import { MAX_TICKS, OVERCLOCK_TICKS } from './timing';

export function addLog(ctx: SimContext, team: Team | 'system', type: CombatLogEntry['type'], message: string, sourceId?: string, targetId?: string): CombatLogEntry | undefined {
  if (!ctx.recordLogs) return;
  const entry = {
    tick: ctx.tick,
    timeSec: +(ctx.tick * (CLASS_BALANCE.tickMs / 1000)).toFixed(2),
    team,
    type,
    message,
    sourceId,
    targetId,
  } satisfies CombatLogEntry;
  ctx.logs.push(entry);
  return entry;
}

export function addEffect(ctx: SimContext, eff: Omit<VisualEffect, 'id' | 'maxTtlTicks'>): VisualEffect | undefined {
  if (!ctx.recordSnapshots) return undefined;
  ctx.effectSeq += 1;
  const created: VisualEffect = {
    ...eff,
    id: `fx_${ctx.tick}_${ctx.effectSeq}`,
    maxTtlTicks: eff.ttlTicks,
  };
  ctx.effects.push(created);
  return created;
}

export function expireVisualEffects(ctx: SimContext): void {
  if (ctx.recordSnapshots && ctx.effects.length > 0) {
    ctx.effects = ctx.effects
      .map((e) => ({ ...e, ttlTicks: e.ttlTicks - 1 }))
      .filter((e) => e.ttlTicks > 0);
  }
}

function cloneActiveCast(cast: ActiveCastState | null | undefined): ActiveCastState | null {
  if (!cast) return null;
  return {
    ...cast,
    lockedHex: { ...cast.lockedHex },
  };
}

export function copyRecordedUnits(units: readonly BattleUnitState[]): BattleUnitState[] {
  return units.map((unit) => ({ ...unit, activeCast: cloneActiveCast(unit.activeCast) }));
}

export function captureSnapshot(ctx: SimContext): BattleSnapshot {
  const isSuddenDeath = ctx.tick > MAX_TICKS;
  const overclockCountdownMs =
    ctx.isOverclock && !isSuddenDeath
      ? (OVERCLOCK_TICKS - (ctx.tick % OVERCLOCK_TICKS)) * CLASS_BALANCE.tickMs
      : null;

  return {
    tick: ctx.tick,
    elapsedMs: ctx.tick * CLASS_BALANCE.tickMs,
    units: copyRecordedUnits(ctx.units),
    effects: ctx.effects.map((e) => ({ ...e })),
    retaliationProjectiles: ctx.retaliationProjectiles
      .filter((p) => p.status === 'traveling')
      .map((p) => ({ ...p })),
    overclockCountdownMs,
    isSuddenDeath,
  };
}

function captureFitnessSide(ctx: SimContext, team: Team): BattleFitnessSideSnapshot {
  const side = ctx.units.filter((u) => u.team === team);
  const living = side.filter((u) => u.alive);
  return {
    initialHp: side.reduce((sum, unit) => sum + unit.maxHp, 0),
    remainingHp: living.reduce((sum, unit) => sum + unit.hp, 0),
    maxInitialUnitHp: Math.max(0, ...side.map((unit) => unit.maxHp)),
    maxRemainingUnitHp: Math.max(0, ...living.map((unit) => unit.hp)),
    initialCount: side.length,
    aliveCount: living.length,
  };
}

export function captureFitnessSnapshot(ctx: SimContext): BattleFitnessSnapshot {
  return {
    player: captureFitnessSide(ctx, 'player'),
    ai: captureFitnessSide(ctx, 'ai'),
  };
}

export function createUnitTelemetry(units: readonly BattleUnitState[], recordTelemetry: boolean): Map<string, BattleUnitTelemetry> {
  const telemetryMap = new Map<string, BattleUnitTelemetry>();
  if (recordTelemetry) {
    for (const u of units) {
      telemetryMap.set(u.id, {
        id: u.id,
        team: u.team,
        classId: u.classId,
        tier: u.tier,
        actualDamageDealt: 0,
        actualDamageTaken: 0,
        overkillDealt: 0,
        healingDone: 0,
        overhealing: 0,
        shieldGrantedSelf: 0,
        shieldGrantedAllies: 0,
        shieldAbsorbed: 0,
        shieldAbsorbedForAllies: 0,
        allyProtectionValue: 0,
        tauntedHitsIntercepted: 0,
        kills: 0,
        supersCast: 0,
        passiveActivations: isUnitInvisible(u) ? 1 : 0,
        ccInflictedMs: 0,
        basicAttacks: 0,
        survivedMs: 0,
        diedAtMs: null,
        finalHp: u.hp,
        maxHp: u.maxHp,
        survived: true,
        suddenDeathDamageTaken: 0,
        killedBySuddenDeath: false,
        castLockMs: 0,
        stationaryCasts: 0,
        vanguardHpLost: 0,
        vanguardManaGained: 0,
        vanguardSuperCasts: 0,
        tauntActivations: 0,
        tauntAffectedEnemies: 0,
        tauntTotalDurationMs: 0,
        tauntRedirects: 0,
        openingStealthMs: u.initialVanishTicks * CLASS_BALANCE.tickMs,
        killStealthActivations: 0,
        invisibleHexesMoved: 0,
        totalStealthMs: 0,
        firstEngagementMs: null,
        accessedBackline: false,
        damageTakenBeforeEngagement: 0,
        superDamageDealt: 0,
        superKills: 0,
        cloneKills: 0,
        superRelocations: 0,
        postKillMoves: 0,
        eligibleRangedAttacksAbsorbed: 0,
        eligibleShieldAbsorbed: 0,
        reflectionDamageBudget: 0,
        retaliationProjectilesLaunched: 0,
        retaliationImpacts: 0,
        retaliationCancelled: 0,
        reflectedDamageAbsorbedByShields: 0,
        reflectedHpDamageDealt: 0,
        reflectedKills: 0,
      });
    }
  }
  return telemetryMap;
}

function createTeamTacticalTelemetry(): BattleTacticalTelemetry['byTeam'][Team] {
  return {
    attacksForcedByTaunt: 0,
    freeTargetAttacks: 0,
    missedExecutions: 0,
    lowHpExecutes: 0,
    assassinBacklineAttacks: 0,
    assassinFrontlineAttacks: 0,
    rangedKiteMoves: 0,
    rangedKiteBlocked: 0,
    rangedKiteOpportunitiesMissed: 0,
    rangedMeleeHitsWhileAbleToKite: 0,
    barrageCasts: 0,
    barrageTotalHits: 0,
    barragePotentialHits: 0,
    cleaveCasts: 0,
    cleaveTotalTargetsHit: 0,
    cleaveSingleTargetCastsWhenClusterAvailable: 0,
    pillarCasts: 0,
    pillarTotalTargetsHit: 0,
    pillarMaxClusterAvailable: 0,
    mageSplashHits: 0,
    unusedShieldExpired: 0,
    aoeMultiHitsTaken: 0,
    backlineDeathsWithoutProtection: 0,
    castLockedTicks: 0,
    moveBlockedByCastLock: 0,
    moveBlockedByCc: 0,
    moveBlockedByCooldown: 0,
    moveBlockedByNoPath: 0,
    tacticalHoldTicks: 0,
  };
}

export function createTacticalTelemetry(): BattleTacticalTelemetry {
  return { byTeam: { player: createTeamTacticalTelemetry(), ai: createTeamTacticalTelemetry() } };
}

export function buildBattleTelemetry(
  ctx: SimContext,
  playerRemainingHpPct: number,
  aiRemainingHpPct: number
): BattleTelemetrySummary | undefined {
  if (!ctx.recordTelemetry) return undefined;

  const normalDurationMs = Math.min(ctx.tick, MAX_TICKS) * CLASS_BALANCE.tickMs;
  const suddenDeathDurationMs = Math.max(0, ctx.tick - MAX_TICKS) * CLASS_BALANCE.tickMs;
  const unitList: BattleUnitTelemetry[] = ctx.units.map((u) => {
    const ut = ctx.telemetryMap.get(u.id)!;
    const diedTick = ctx.diedAtTickByUnitId.get(u.id) ?? null;
    const survivedTicks = diedTick ?? ctx.tick;
    return {
      ...ut,
      basicAttacks: u.attackCount,
      survivedMs: survivedTicks * CLASS_BALANCE.tickMs,
      diedAtMs: diedTick !== null ? diedTick * CLASS_BALANCE.tickMs : null,
      finalHp: u.hp,
      maxHp: u.maxHp,
      survived: u.alive,
    };
  });

  const buildTeamSummary = (team: Team): TeamBattleTelemetry => {
    const sideUnits = unitList.filter((u) => u.team === team);
    const sideInitHp = team === 'player' ? ctx.initialPlayerMaxHp : ctx.initialAiMaxHp;
    const remHp = sideUnits.filter((u) => u.survived).reduce((s, u) => s + u.finalHp, 0);
    return {
      team,
      unitCount: sideUnits.length,
      survivingUnits: sideUnits.filter((u) => u.survived).length,
      remainingHp: remHp,
      initialHp: sideInitHp,
      remainingHpPct: team === 'player' ? playerRemainingHpPct : aiRemainingHpPct,
      actualDamageDealt: sideUnits.reduce((s, u) => s + u.actualDamageDealt, 0),
      actualDamageTaken: sideUnits.reduce((s, u) => s + u.actualDamageTaken, 0),
      healingDone: sideUnits.reduce((s, u) => s + u.healingDone, 0),
      shieldGranted: sideUnits.reduce((s, u) => s + u.shieldGrantedSelf + u.shieldGrantedAllies, 0),
      shieldAbsorbed: sideUnits.reduce((s, u) => s + u.shieldAbsorbed, 0),
      kills: sideUnits.reduce((s, u) => s + u.kills, 0),
      supersCast: sideUnits.reduce((s, u) => s + u.supersCast, 0),
      passiveActivations: sideUnits.reduce((s, u) => s + u.passiveActivations, 0),
      ccInflictedMs: sideUnits.reduce((s, u) => s + u.ccInflictedMs, 0),
      allyProtectionValue: sideUnits.reduce((s, u) => s + u.allyProtectionValue, 0),
      suddenDeathDamageTaken: ctx.suddenDeathDamage[team],
      suddenDeathDeaths: ctx.suddenDeathDeaths[team],
      eligibleRangedAttacksAbsorbed: sideUnits.reduce((s, u) => s + (u.eligibleRangedAttacksAbsorbed ?? 0), 0),
      eligibleShieldAbsorbed: sideUnits.reduce((s, u) => s + (u.eligibleShieldAbsorbed ?? 0), 0),
      reflectionDamageBudget: sideUnits.reduce((s, u) => s + (u.reflectionDamageBudget ?? 0), 0),
      retaliationProjectilesLaunched: sideUnits.reduce((s, u) => s + (u.retaliationProjectilesLaunched ?? 0), 0),
      retaliationImpacts: sideUnits.reduce((s, u) => s + (u.retaliationImpacts ?? 0), 0),
      retaliationCancelled: sideUnits.reduce((s, u) => s + (u.retaliationCancelled ?? 0), 0),
      reflectedDamageAbsorbedByShields: sideUnits.reduce((s, u) => s + (u.reflectedDamageAbsorbedByShields ?? 0), 0),
      reflectedHpDamageDealt: sideUnits.reduce((s, u) => s + (u.reflectedHpDamageDealt ?? 0), 0),
      reflectedKills: sideUnits.reduce((s, u) => s + (u.reflectedKills ?? 0), 0),
    };
  };

  return {
    normalDurationMs,
    suddenDeathDurationMs,
    enteredSuddenDeath: ctx.tick > MAX_TICKS,
    teams: {
      player: buildTeamSummary('player'),
      ai: buildTeamSummary('ai'),
    },
    units: unitList,
    tactical: ctx.tactical,
  };
}
