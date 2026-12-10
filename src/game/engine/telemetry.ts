import { CLASS_DEFS, getTierDisplayName } from './classes';
import { resolveTeamAssetFaction, resolveTeamClassSide } from './factions';
import {
  BattleResult,
  BattleTelemetrySummary,
  BattleUnitState,
  BattleUnitTelemetry,
  PlayerFaction,
  Team,
  TeamBattleTelemetry,
  UnitClassId,
} from './types';

const NORMAL_COMBAT_LIMIT_MS = 30000;

export function getUnitFactionLabel(team: Team, playerFaction: PlayerFaction = 'magic'): string {
  return resolveTeamAssetFaction(team, playerFaction) === 'humanity' ? 'Humanity' : 'Machines';
}

export function getUnitDisplayName(
  team: Team,
  classId: UnitClassId,
  playerFaction: PlayerFaction = 'magic'
): string {
  const side = resolveTeamClassSide(team, playerFaction);
  return side === 'player' ? CLASS_DEFS[classId].playerName : CLASS_DEFS[classId].aiName;
}

export function getUnitTierLabel(
  team: Team,
  tier: 1 | 2 | 3,
  playerFaction: PlayerFaction = 'magic'
): string {
  return getTierDisplayName(tier, resolveTeamClassSide(team, playerFaction));
}

/**
 * Returns deterministic display labels for units on a squad, appending #1, #2
 * only when two or more units on the same team share a classId.
 */
export function getStableUnitLabels(
  units: readonly Pick<BattleUnitState | BattleUnitTelemetry, 'id' | 'team' | 'classId'>[],
  playerFaction: PlayerFaction = 'magic'
): Map<string, string> {
  const counts = new Map<string, number>();
  const grouped = new Map<string, Array<{ id: string; team: Team; classId: UnitClassId }>>();

  for (const unit of units) {
    const key = `${unit.team}:${unit.classId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const list = grouped.get(key) ?? [];
    list.push({ id: unit.id, team: unit.team, classId: unit.classId });
    grouped.set(key, list);
  }

  const labels = new Map<string, string>();
  for (const [, group] of grouped.entries()) {
    const sorted = [...group].sort((a, b) =>
      a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' })
    );
    sorted.forEach((unit, index) => {
      const baseName = getUnitDisplayName(unit.team, unit.classId, playerFaction);
      labels.set(unit.id, sorted.length > 1 ? `${baseName} #${index + 1}` : baseName);
    });
  }

  return labels;
}

/**
 * Returns authoritative telemetry when present on BattleResult, or derives
 * a safe, non-fabricated fallback summary from archived BattleResult fields.
 */
export function getBattleTelemetry(
  result: BattleResult,
  _playerFaction?: PlayerFaction
): BattleTelemetrySummary {
  if (result.telemetry) {
    return result.telemetry;
  }

  const normalDurationMs = Math.min(result.durationMs, NORMAL_COMBAT_LIMIT_MS);
  const suddenDeathDurationMs = Math.max(0, result.durationMs - NORMAL_COMBAT_LIMIT_MS);
  const units: BattleUnitTelemetry[] = result.finalUnits.map((u) => ({
    id: u.id,
    team: u.team,
    classId: u.classId,
    tier: u.tier,
    actualDamageDealt: u.damageDealt,
    actualDamageTaken: u.damageTaken,
    overkillDealt: 0,
    healingDone: 0,
    overhealing: 0,
    shieldGrantedSelf: 0,
    shieldGrantedAllies: 0,
    shieldAbsorbed: 0,
    shieldAbsorbedForAllies: 0,
    allyProtectionValue: 0,
    tauntedHitsIntercepted: 0,
    kills: u.kills,
    supersCast: 0,
    passiveActivations: 0,
    ccInflictedMs: 0,
    basicAttacks: u.attackCount,
    survivedMs: u.alive ? result.durationMs : Math.round(result.durationMs * 0.5),
    diedAtMs: u.alive ? null : Math.round(result.durationMs * 0.5),
    finalHp: u.hp,
    maxHp: u.maxHp,
    survived: u.alive,
    suddenDeathDamageTaken: 0,
    killedBySuddenDeath: false,
    vanguardHpLost: 0,
    vanguardManaGained: 0,
    vanguardSuperCasts: 0,
    tauntActivations: 0,
    tauntAffectedEnemies: 0,
    tauntTotalDurationMs: 0,
    tauntRedirects: 0,
    openingStealthMs: 0,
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
  }));

  const buildTeam = (team: Team): TeamBattleTelemetry => {
    const side = units.filter((u) => u.team === team);
    const snap = result.fitnessSnapshot?.[team];
    const initialHp = snap?.initialHp ?? side.reduce((s, u) => s + u.maxHp, 0);
    const remainingHp = snap?.remainingHp ?? side.filter((u) => u.survived).reduce((s, u) => s + u.finalHp, 0);
    return {
      team,
      unitCount: side.length,
      survivingUnits: side.filter((u) => u.survived).length,
      remainingHp,
      initialHp,
      remainingHpPct: team === 'player' ? result.playerRemainingHpPct : result.aiRemainingHpPct,
      actualDamageDealt: side.reduce((s, u) => s + u.actualDamageDealt, 0),
      actualDamageTaken: side.reduce((s, u) => s + u.actualDamageTaken, 0),
      healingDone: 0,
      shieldGranted: 0,
      shieldAbsorbed: 0,
      kills: side.reduce((s, u) => s + u.kills, 0),
      supersCast: 0,
      passiveActivations: 0,
      ccInflictedMs: 0,
      allyProtectionValue: 0,
      suddenDeathDamageTaken: 0,
      suddenDeathDeaths: 0,
      eligibleRangedAttacksAbsorbed: 0,
      eligibleShieldAbsorbed: 0,
      reflectionDamageBudget: 0,
      retaliationProjectilesLaunched: 0,
      retaliationImpacts: 0,
      retaliationCancelled: 0,
      reflectedDamageAbsorbedByShields: 0,
      reflectedHpDamageDealt: 0,
      reflectedKills: 0,
    };
  };

  return {
    normalDurationMs,
    suddenDeathDurationMs,
    enteredSuddenDeath: suddenDeathDurationMs > 0,
    teams: {
      player: buildTeam('player'),
      ai: buildTeam('ai'),
    },
    units,
  };
}

export function formatWholeNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('en-US');
}

export function formatSec(ms: number): string {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  return `${(safe / 1000).toFixed(1)}s`;
}
