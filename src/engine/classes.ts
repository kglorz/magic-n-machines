import { ClassPSOProfile, PSOWeights, PlacedUnit, ShapeType, Tier, UnitClassId } from './types';

export interface ClassDefinition {
  id: UnitClassId;
  playerName: string;
  aiName: string;
  role: string;
  initial: string;
  shape: ShapeType;
  sizeScale: number;
  space: number;
  hp: number;
  atk: number;
  def: number;
  atkSpeed: number;
  moveSpeed: number;
  range: number;
  critRate: number;
  energyCost: number;
  isTankOrBruiser: boolean;
  passiveName: { player: string; ai: string };
  passiveTier1: string;
  passiveTier2: string;
  superName: { player: string; ai: string };
  superTier1: string;
  superTier3: string;
}

export const UNIT_CLASS_IDS: UnitClassId[] = [
  'knight',
  'barbarian',
  'assassin',
  'archer',
  'mage',
];

export const TIER_BONUSES: Record<Tier, { valorTotal: number; hp: number; atk: number; def: number; label: { player: string; ai: string } }> = {
  1: { valorTotal: 0, hp: 0, atk: 0, def: 0, label: { player: 'Novice', ai: 'Gen 1' } },
  2: { valorTotal: 2, hp: 6, atk: 1, def: 0, label: { player: 'Veteran', ai: 'Gen 2' } },
  3: { valorTotal: 5, hp: 12, atk: 2, def: 1, label: { player: 'Master', ai: 'Gen 3' } },
};

export const CLASS_DEFS: Record<UnitClassId, ClassDefinition> = {
  knight: {
    id: 'knight',
    playerName: 'Knight',
    aiName: 'Aegis',
    role: 'Main Tank',
    initial: 'K',
    shape: 'square',
    sizeScale: 1.0,
    space: 1,
    hp: 33,
    atk: 4,
    def: 3,
    atkSpeed: 0.8,
    moveSpeed: 2,
    range: 1,
    critRate: 0.05,
    energyCost: 4,
    isTankOrBruiser: true,
    passiveName: { player: 'Phalanx Ward', ai: 'Hardlight Plating' },
    passiveTier1: 'Reduces incoming damage from the 4 front hexes by 1 (min 1).',
    passiveTier2: 'Adjacent allies in the 2 rear hexes take 1 less damage from ranged attacks.',
    superName: { player: 'Aegis Slam', ai: 'Gravity Well' },
    superTier1: 'Gains a 12 HP shield for 4s and taunts adjacent enemies for 2.5s.',
    superTier3: 'Reflects 1 damage back to attackers each time the shield is hit.',
  },
  barbarian: {
    id: 'barbarian',
    playerName: 'Barbarian',
    aiName: 'Crusher',
    role: 'Bruiser',
    initial: 'B',
    shape: 'pentagon',
    sizeScale: 0.88,
    space: 1,
    hp: 24,
    atk: 5,
    def: 2,
    atkSpeed: 1.0,
    moveSpeed: 2,
    range: 1,
    critRate: 0.15,
    energyCost: 4,
    isTankOrBruiser: true,
    passiveName: { player: 'Frenzy', ai: 'Redline' },
    passiveTier1: 'Gains +2 ATK below 50% HP and heals 2 HP every 3rd basic attack.',
    passiveTier2: 'Basic attacks cleave 2 hexes adjacent to the primary target for 3 damage.',
    superName: { player: 'Seismic Cleave', ai: 'Gyro Slam' },
    superTier1: 'Deals 9 raw damage to all 6 surrounding hexes.',
    superTier3: 'Knocks hit enemies back 1 hex radially, stunning for 1s on collision.',
  },
  assassin: {
    id: 'assassin',
    playerName: 'Assassin',
    aiName: 'Glitch',
    role: 'Burst Diver',
    initial: 'As',
    shape: 'triangle',
    sizeScale: 0.72,
    space: 1,
    hp: 12,
    atk: 6,
    def: 1,
    atkSpeed: 1.5,
    moveSpeed: 2,
    range: 1,
    critRate: 0.25,
    energyCost: 3,
    isTankOrBruiser: false,
    passiveName: { player: 'Backstabber', ai: 'Backdoor' },
    passiveTier1: 'Invisible for the first 1s of battle (cannot be targeted first); gains +40% Crit (65% total) from the 2 rear hexes.',
    passiveTier2: 'Rear-hex attacks have 100% Crit Chance and ignore 1 DEF.',
    superName: { player: 'Shadow Slash', ai: 'Zero-Day' },
    superTier1: 'Teleports adjacent to the farthest enemy within 4 hexes for guaranteed crit (11 raw).',
    superTier3: 'Teleport radius rises to 5 hexes; killing the target refunds 2 Mana.',
  },
  archer: {
    id: 'archer',
    playerName: 'Archer',
    aiName: 'Bolt',
    role: 'Line DPS',
    initial: 'Ar',
    shape: 'circle',
    sizeScale: 0.72,
    space: 1,
    hp: 12,
    atk: 6,
    def: 1,
    atkSpeed: 1.3,
    moveSpeed: 1,
    range: 4,
    critRate: 0.25,
    energyCost: 4,
    isTankOrBruiser: false,
    passiveName: { player: 'Rapid Rhythm', ai: 'Overclock' },
    passiveTier1: 'Every 4th basic attack increases ATK Speed by +15% (max 3 stacks).',
    passiveTier2: 'Triggers every 3rd basic attack and stacks up to 4x.',
    superName: { player: 'Tri-Piercing Volley', ai: 'Prism Beam' },
    superTier1: 'Fires 3 infinite-range piercing bolts in a narrow cone (8 raw damage each; all 3 hit at point blank).',
    superTier3: 'Bolts ignore 1 DEF and slow hit enemies ATK Speed by 25% for 3s.',
  },
  mage: {
    id: 'mage',
    playerName: 'Mage',
    aiName: 'Tesla',
    role: 'AoE Control',
    initial: 'M',
    shape: 'hexagon',
    sizeScale: 0.82,
    space: 1,
    hp: 13,
    atk: 5,
    def: 1,
    atkSpeed: 0.9,
    moveSpeed: 1,
    range: 3,
    critRate: 0.1,
    energyCost: 5,
    isTankOrBruiser: false,
    passiveName: { player: 'Arcane Splash', ai: 'Chain Surge' },
    passiveTier1: 'Basic attacks splash 50% ATK (3 raw) to the 6 hexes adjacent to target.',
    passiveTier2: 'Splash rises to 75% ATK and grants +1 Mana if hitting 2+ enemies.',
    superName: { player: 'Chrono Nova', ai: 'System Freeze' },
    superTier1: 'Blasts a 7-hex flower cluster for 8 raw damage and freezes targets for 1.75s.',
    superTier3: 'Shattering the freeze deals +3 bonus damage to each frozen target.',
  },
};

export const CLASS_BALANCE = {
  knightFrontReduction: 1,
  knightRearRangedReduction: 1,
  knightShieldHp: 12,
  knightShieldDurationSec: 4.0,
  knightTauntDurationSec: 2.5,
  knightReflectDamage: 1,
  barbarianFrenzyAtkBonus: 2,
  barbarianFrenzyHpThreshold: 0.5,
  barbarianHealEveryAttacks: 3,
  barbarianHealAmount: 2,
  barbarianCleaveDamage: 3,
  barbarianSuperRaw: 9,
  barbarianStunSec: 1.0,
  assassinStealthSec: 1.0,
  assassinRearCritBonus: 0.4,
  assassinTier2IgnoreDef: 1,
  assassinSuperRadiusT1: 4,
  assassinSuperRadiusT3: 5,
  assassinSuperKillRefundPips: 2,
  archerRampIntervalT1: 4,
  archerRampIntervalT2: 3,
  archerRampMaxStacksT1: 3,
  archerRampMaxStacksT2: 4,
  archerRampPctPerStack: 0.15,
  archerSuperRaw: 8,
  archerSuperIgnoreDefT3: 1,
  archerSuperSlowPctT3: 0.25,
  archerSuperSlowSecT3: 3.0,
  mageSplashPctT1: 0.5,
  mageSplashPctT2: 0.75,
  mageSuperRaw: 8,
  mageSuperFreezeSec: 1.75,
  mageSuperShatterBonus: 3,
  overclockIntervalSec: 2.0,
  maxBattleSec: 30.0,
  tickMs: 50,
  moveIntervalMs: 500,
  superWaitFallbackSec: 3.0,
} as const;

export function getUnitStatsForTier(classId: UnitClassId, tier: Tier) {
  const base = CLASS_DEFS[classId];
  const bonus = TIER_BONUSES[tier];
  return {
    space: base.space,
    hp: base.hp + bonus.hp,
    atk: base.atk + bonus.atk,
    def: base.def + bonus.def,
    atkSpeed: base.atkSpeed,
    moveSpeed: base.moveSpeed,
    range: base.range,
    critRate: base.critRate,
    energyCost: base.energyCost,
  };
}

export function getDefaultPSOWeights(): PSOWeights {
  return {
    w_nearest: 0.5,
    w_lowestHP: 0.5,
    w_threat: 0.5,
    d_kite: 0.5,
    p_super: 0.5,
  };
}

export function getDefaultPSOProfile(): ClassPSOProfile {
  return {
    knight: getDefaultPSOWeights(),
    barbarian: getDefaultPSOWeights(),
    assassin: getDefaultPSOWeights(),
    archer: getDefaultPSOWeights(),
    mage: getDefaultPSOWeights(),
  };
}

export function clonePSOProfile(profile: ClassPSOProfile): ClassPSOProfile {
  return {
    knight: { ...profile.knight },
    barbarian: { ...profile.barbarian },
    assassin: { ...profile.assassin },
    archer: { ...profile.archer },
    mage: { ...profile.mage },
  };
}
