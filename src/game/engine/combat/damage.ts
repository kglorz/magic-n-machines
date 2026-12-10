import { CLASS_BALANCE, getEligibleArtilleryAtkSpeedBonus, getEligiblePrecisionCritBonus, type TeamSynergyRanks } from '../classes';
import type { BattleUnitState } from '../types';

export function getEffectiveAttackSpeedForUnit(
  unit: Pick<BattleUnitState, 'classId' | 'tier' | 'baseAtkSpeed' | 'atkSpeedStacks' | 'frenzyTicks' | 'slowTicks' | 'atkSlowTicks'>,
  teamRanks: TeamSynergyRanks
): number {
  const rampBonus = unit.atkSpeedStacks * CLASS_BALANCE.archerRampPctPerStack;
  const artilleryMult = 1 + getEligibleArtilleryAtkSpeedBonus(unit.classId, teamRanks);
  const frenzyMult = unit.frenzyTicks > 0
    ? 1 + (unit.tier >= 2 ? CLASS_BALANCE.barbarianFrenzySpeedPctT2 : CLASS_BALANCE.barbarianFrenzySpeedPctT1)
    : 1;
  const slowMult = (unit.slowTicks > 0 ? 0.75 : 1) * (unit.atkSlowTicks > 0 ? 1 - CLASS_BALANCE.mageFrostAttackSlowPct : 1);
  return Math.max(0.2, unit.baseAtkSpeed * artilleryMult * (1 + rampBonus) * frenzyMult * slowMult);
}

export function getEffectiveAtk(unit: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'frenzyTicks'>): number {
  let atk = unit.atk;
  if (unit.classId === 'barbarian' && unit.frenzyTicks > 0) {
    atk *= unit.tier >= 2 ? 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT2 : 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT1;
  }
  return atk;
}

export interface PredictedHitOutcome {
  rawDamage: number;
  totalHitValue: number;
  shieldAbsorbed: number;
  actualHpLost: number;
  overkill: number;
}

export interface PredictedBasicDamage {
  normal: number;
  critical: number;
  normalHit: number;
  criticalHit: number;
  expectedHpDamage: number;
  critChance: number;
}

export function computeDamageAfterDefense(defenderDef: number, rawDamage: number, ignoreDef = 0): number {
  return Math.max(1, rawDamage - Math.max(0, defenderDef - ignoreDef));
}

export function predictHitOutcome(
  defender: Pick<BattleUnitState, 'hp' | 'def' | 'shield'>,
  rawDamage: number,
  ignoreDef = 0
): PredictedHitOutcome {
  const totalHitValue = computeDamageAfterDefense(defender.def, rawDamage, ignoreDef);
  const shieldAbsorbed = Math.min(Math.max(0, defender.shield), totalHitValue);
  const hpAfterShield = Math.max(0, totalHitValue - shieldAbsorbed);
  const actualHpLost = Math.min(Math.max(0, defender.hp), hpAfterShield);
  const overkill = Math.max(0, hpAfterShield - actualHpLost);
  return { rawDamage, totalHitValue, shieldAbsorbed, actualHpLost, overkill };
}

export function computeBasicRawDamage(
  attacker: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'frenzyTicks' | 'vanishBonusReady'>,
  isCrit: boolean
): number {
  const baseRaw = getEffectiveAtk(attacker);
  const critAdjusted = isCrit ? Math.ceil(baseRaw * CLASS_BALANCE.criticalDamageMultiplier) : baseRaw;
  const ambushMultiplier = attacker.classId === 'assassin' && attacker.vanishBonusReady ? CLASS_BALANCE.assassinAmbushMultiplier : 1;
  return critAdjusted * ambushMultiplier;
}

export function getEffectiveCritChanceForUnit(
  attacker: Pick<BattleUnitState, 'classId' | 'critRate'>,
  teamRanks: TeamSynergyRanks
): number {
  const critBonus = getEligiblePrecisionCritBonus(attacker.classId, teamRanks);
  return Math.min(1, attacker.critRate + critBonus);
}

export function predictBasicDamageOutcomes(
  attacker: Pick<BattleUnitState, 'classId' | 'tier' | 'atk' | 'critRate' | 'frenzyTicks' | 'vanishBonusReady'>,
  target: Pick<BattleUnitState, 'hp' | 'def' | 'shield'>,
  teamRanks: TeamSynergyRanks = {}
): PredictedBasicDamage {
  const normalRaw = computeBasicRawDamage(attacker, false);
  const criticalRaw = computeBasicRawDamage(attacker, true);
  const normalOutcome = predictHitOutcome(target, normalRaw);
  const criticalOutcome = predictHitOutcome(target, criticalRaw);
  const critChance = getEffectiveCritChanceForUnit(attacker, teamRanks);
  const expectedHpDamage = normalOutcome.actualHpLost * (1 - critChance) + criticalOutcome.actualHpLost * critChance;
  return {
    normal: normalOutcome.actualHpLost,
    critical: criticalOutcome.actualHpLost,
    normalHit: normalOutcome.totalHitValue,
    criticalHit: criticalOutcome.totalHitValue,
    expectedHpDamage,
    critChance,
  };
}
