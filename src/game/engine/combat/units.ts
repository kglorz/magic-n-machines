import { CLASS_BALANCE, getAssassinStealthConfig, getUnitStatsForTier } from '../classes';
import { defaultFacingDir, isValidHex } from '../hex';
import type { BattleUnitState, PlacedUnit, Team } from '../types';
import { hexIndex } from './pathfinding';
import type { BalanceOverrides, SimulationOptions, TrainingDemoUnitOverride } from './state';
import { TICKS_PER_SECOND } from './timing';

const VANISH_TICKS = Math.round(CLASS_BALANCE.assassinStealthSec * TICKS_PER_SECOND);

function getOpeningStealthTicks(
  tier: PlacedUnit['tier'],
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): number {
  if (balanceOverrides?.assassinOpenStealthSec) {
    const sec = tier >= 2 ? balanceOverrides.assassinOpenStealthSec[1] : balanceOverrides.assassinOpenStealthSec[0];
    return Math.round(sec * TICKS_PER_SECOND);
  }
  const baseSec = getAssassinStealthConfig(tier).openingSec;
  return Math.round(baseSec * TICKS_PER_SECOND) + Number(experiment === 'opening-stealth') * VANISH_TICKS;
}

export function getKillStealthTicks(tier: PlacedUnit['tier'], balanceOverrides?: BalanceOverrides): number {
  if (balanceOverrides?.assassinKillStealthSec) {
    const sec = tier >= 2 ? balanceOverrides.assassinKillStealthSec[1] : balanceOverrides.assassinKillStealthSec[0];
    return Math.round(sec * TICKS_PER_SECOND);
  }
  return Math.round(getAssassinStealthConfig(tier).killSec * TICKS_PER_SECOND);
}

function toBattleUnit(
  placed: PlacedUnit,
  team: Team,
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): BattleUnitState {
  const stats = getUnitStatsForTier(placed.classId, placed.tier);
  const initialVanishTicks = placed.classId === 'assassin'
    ? getOpeningStealthTicks(placed.tier, experiment, balanceOverrides)
    : 0;
  return {
    id: placed.id,
    team,
    classId: placed.classId,
    tier: placed.tier,
    q: placed.q,
    r: placed.r,
    hp: stats.hp,
    maxHp: stats.hp,
    atk: stats.atk,
    def: stats.def,
    baseAtkSpeed: stats.atkSpeed,
    moveSpeed: stats.moveSpeed,
    range: stats.range,
    critRate: stats.critRate,
    maxEnergy: stats.energyCost,
    energy: placed.classId === 'mage' ? CLASS_BALANCE.mageStartingMana : 0,
    shield: 0,
    shieldTicks: 0,
    reflectiveShield: 0,
    reflectiveShieldPct: 0,
    reflectiveShieldOwnerId: null,
    tauntTicks: 0,
    tauntSourceId: null,
    freezeTicks: 0,
    stunTicks: 0,
    slowTicks: 0,
    atkSlowTicks: 0,
    moveSlowTicks: 0,
    attackCount: 0,
    incomingAttackCount: 0,
    atkSpeedStacks: 0,
    hpLostRemainder: 0,
    frenzyTicks: 0,
    frenzyUsed: false,
    initialVanishTicks,
    killVanishTicks: 0,
    vanishTicks: initialVanishTicks,
    vanishBonusReady: placed.classId === 'assassin' && placed.tier >= 2,
    actionCooldownTicks: 2, // slight initial cadence
    moveCooldownTicks: 2,
    superWaitTicks: 0,
    facingDir: defaultFacingDir(team),
    targetId: null,
    alive: true,
    hitFlashTicks: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    activeCast: null,
  };
}

export function syncVanishTicks(unit: BattleUnitState): void {
  unit.vanishTicks = Math.max(unit.initialVanishTicks, unit.killVanishTicks);
}

export function createBattleUnits(
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  experiment?: SimulationOptions['assassinExperiment'],
  balanceOverrides?: BalanceOverrides
): BattleUnitState[] {
  const units = [
    ...playerFormation.map((u) => toBattleUnit(u, 'player', experiment, balanceOverrides)),
    ...aiFormation.map((u) => toBattleUnit(u, 'ai', experiment, balanceOverrides)),
  ];
  const seenIds = new Set<string>();
  const cells = new Set<number>();
  for (const unit of units) {
    if (!unit.id || typeof unit.id !== 'string' || !unit.id.trim()) {
      throw new Error('Every unit must have a non-empty unique ID');
    }
    if (seenIds.has(unit.id)) {
      throw new Error(`Duplicate unit ID detected across battle formations: "${unit.id}"`);
    }
    seenIds.add(unit.id);
    if (!isValidHex(unit.q, unit.r)) throw new RangeError(`Unit ${unit.id} is outside the battlefield`);
    const cell = hexIndex(unit.q, unit.r);
    if (cells.has(cell)) throw new RangeError(`Multiple units occupy hex ${unit.q},${unit.r}`);
    cells.add(cell);
  }
  return units.sort((a, b) => a.id.localeCompare(b.id));
}

export function applyTrainingOverrides(
  units: readonly BattleUnitState[],
  overrides: Record<string, TrainingDemoUnitOverride> | undefined
): void {
  if (!overrides) return;
  for (const u of units) {
    const ov = overrides[u.id];
    if (!ov) continue;
    if (ov.maxHp !== undefined) {
      u.maxHp = Math.max(1, ov.maxHp);
      u.hp = u.maxHp;
    }
    if (ov.hp !== undefined) {
      u.hp = Math.max(1, Math.min(u.maxHp, ov.hp));
    }
    if (ov.atk !== undefined) u.atk = Math.max(0, ov.atk);
    if (ov.def !== undefined) u.def = Math.max(0, ov.def);
    if (ov.energy !== undefined) {
      u.energy = Math.max(0, Math.min(u.maxEnergy, ov.energy));
    }
    if (ov.attackCount !== undefined) u.attackCount = Math.max(0, ov.attackCount);
    if (ov.incomingAttackCount !== undefined) {
      u.incomingAttackCount = Math.max(0, ov.incomingAttackCount);
    }
    if (ov.atkSpeedStacks !== undefined) u.atkSpeedStacks = Math.max(0, ov.atkSpeedStacks);
    if (ov.initialVanishTicks !== undefined) {
      u.initialVanishTicks = Math.max(0, ov.initialVanishTicks);
      if (u.initialVanishTicks === 0) u.vanishBonusReady = false;
      syncVanishTicks(u);
    }
    if (ov.facingDir !== undefined) u.facingDir = ((ov.facingDir % 6) + 6) % 6;
    if (ov.initialActionCooldownTicks !== undefined) {
      u.actionCooldownTicks = Math.max(0, ov.initialActionCooldownTicks);
    }
  }
}
