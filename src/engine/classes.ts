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
  tags: readonly SynergyTag[];
  passiveName: { player: string; ai: string };
  passiveTier1: string;
  passiveTier2: string;
  superName: { player: string; ai: string };
  superTier1: string;
  superTier3: string;
}

export type SynergyTag = 'vanguard' | 'dominion' | 'skirmisher' | 'precision' | 'artillery';
export const COMBAT_RULES_VERSION = 4;

export const UNIT_CLASS_IDS: UnitClassId[] = [
  'knight',
  'barbarian',
  'assassin',
  'archer',
  'mage',
];

export const TIER_BONUSES: Record<Tier, { valorTotal: number; multiplier: number; label: { player: string; ai: string } }> = {
  1: { valorTotal: 0, multiplier: 1, label: { player: 'Novice', ai: 'Gen 1' } },
  2: { valorTotal: 2, multiplier: 1.1, label: { player: 'Veteran', ai: 'Gen 2' } },
  3: { valorTotal: 5, multiplier: 1.32, label: { player: 'Master', ai: 'Gen 3' } },
};

export const CLASS_DEFS: Record<UnitClassId, ClassDefinition> = {
  knight: {
    id: 'knight',
    playerName: 'Knight',
    aiName: 'E-403',
    role: 'Main Tank',
    initial: 'K',
    shape: 'square',
    sizeScale: 1.0,
    space: 1,
    hp: 76,
    atk: 9,
    def: 7,
    atkSpeed: 0.8,
    moveSpeed: 2,
    range: 1,
    critRate: 0.05,
    energyCost: 4,
    isTankOrBruiser: true,
    tags: ['vanguard', 'dominion'],
    passiveName: { player: 'Provocation', ai: 'Provocation' },
    passiveTier1: 'Every seventh incoming attack taunts enemies within 1 hex for 1 second.',
    passiveTier2: 'Taunt radius increases to 2 hexes and duration to 1.5 seconds.',
    superName: { player: 'Aegis Barrier', ai: 'Aegis Barrier' },
    superTier1: 'Shields self for 20% of max HP for 5 seconds.',
    superTier3: 'Also shields adjacent allies for 20% of their max HP; self-shield increases to 30%.',
  },
  barbarian: {
    id: 'barbarian',
    playerName: 'Barbarian',
    aiName: 'rzr',
    role: 'Bruiser',
    initial: 'B',
    shape: 'pentagon',
    sizeScale: 0.88,
    space: 1,
    hp: 60,
    atk: 11,
    def: 4,
    atkSpeed: 1.0,
    moveSpeed: 2,
    range: 1,
    critRate: 0.15,
    energyCost: 4,
    isTankOrBruiser: true,
    tags: ['vanguard', 'skirmisher'],
    passiveName: { player: 'Frenzy', ai: 'Frenzy' },
    passiveTier1: 'Below 50% HP, gains +20% ATK, +20% attack speed, and +25% movement speed for 7 seconds (once per battle). Heals 5% max HP every third basic attack.',
    passiveTier2: 'Frenzy bonuses increase to +30% ATK, +35% attack speed, and +50% movement speed. Healing remains 5% max HP.',
    superName: { player: 'Seismic Cleave', ai: 'Seismic Cleave' },
    superTier1: 'Deals 20 raw damage to all 6 adjacent hexes.',
    superTier3: 'Deals 28 raw damage, penetrates 3 DEF, and knocks hit enemies back 1 hex; collision stuns for 1.5 seconds.',
  },
  assassin: {
    id: 'assassin',
    playerName: 'Assassin',
    aiName: '.exe',
    role: 'Burst Diver',
    initial: 'As',
    shape: 'triangle',
    sizeScale: 0.72,
    space: 1,
    hp: 40,
    atk: 13,
    def: 2,
    atkSpeed: 1.5,
    moveSpeed: 2,
    range: 1,
    critRate: 0.25,
    energyCost: 3,
    isTankOrBruiser: false,
    tags: ['skirmisher', 'precision'],
    passiveName: { player: 'Vanish', ai: 'Vanish' },
    passiveTier1: 'Starts each battle invisible for 1 second. Basic attacks and Supers do not break opening invisibility. Each basic attack or Super kill starts or refreshes a separate 1-second invisibility that breaks on the next basic attack or Super. Enemies cannot target invisible Assassins directly. Area damage and crowd control still apply.',
    passiveTier2: 'Both invisibility timers last 2 seconds. Each activation grants a single +30% damage bonus for the next basic attack. A new activation refreshes any unused bonus.',
    superName: { player: 'Shadow Slash', ai: 'Shadow Slash' },
    superTier1: 'Teleports to the farthest reachable enemy within 4 hexes and deals 13 raw damage plus 10% of its missing HP.',
    superTier3: 'Up to three shadow clones teleport next to the three furthest eligible enemies within 5 hexes. Each strikes once for 12 damage plus 10% of the target’s missing HP and ignores 3 DEF. The Assassin stays on the hex of the clone that removed the most HP. One or more kills trigger Vanish and refund 1 Mana total.',
  },
  archer: {
    id: 'archer',
    playerName: 'Archer',
    aiName: '==>',
    role: 'Line DPS',
    initial: 'Ar',
    shape: 'circle',
    sizeScale: 0.72,
    space: 1,
    hp: 38,
    atk: 8,
    def: 2,
    atkSpeed: 1.3,
    moveSpeed: 1,
    range: 4,
    critRate: 0.2,
    energyCost: 4,
    isTankOrBruiser: false,
    tags: ['precision', 'artillery'],
    passiveName: { player: 'Rapid Rhythm', ai: 'Rapid Rhythm' },
    passiveTier1: 'Every 3rd basic attack increases attack speed by 15%, up to 3 stacks.',
    passiveTier2: 'Triggers every 2nd basic attack and stacks up to 4 times.',
    superName: { player: 'Tri-Piercing Volley', ai: 'Prism Beam' },
    superTier1: 'Fires 3 infinite-range piercing projectiles for 14 raw damage each, hitting each enemy at most 3 times.',
    superTier3: 'Fires 5 projectiles for 12 raw damage each, ignores 2 DEF, and grants 40% attack speed for 3 seconds.',
  },
  mage: {
    id: 'mage',
    playerName: 'Mage',
    aiName: 'Z4P',
    role: 'AoE Control',
    initial: 'M',
    shape: 'hexagon',
    sizeScale: 0.82,
    space: 1,
    hp: 42,
    atk: 11,
    def: 2,
    atkSpeed: 0.9,
    moveSpeed: 1,
    range: 3,
    critRate: 0.1,
    energyCost: 5,
    isTankOrBruiser: false,
    tags: ['artillery', 'dominion'],
    passiveName: { player: 'Fiery Cascade', ai: 'Fiery Cascade' },
    passiveTier1: 'Basic attacks deal 30% ATK splash to the two rear-adjacent hexes behind the target.',
    passiveTier2: 'Splash increases to 50% ATK across the four adjacent far-side hexes.',
    superName: { player: 'Glacial Nova', ai: 'Glacial Nova' },
    superTier1: 'Deals 20 raw damage to a 7-hex cluster and freezes targets for 1.5 seconds.',
    superTier3: 'Deals 24 raw damage, freezes for 2 seconds, and shatters for 7 raw damage. Leaves a 4-second field that slows attack speed by 30% and movement by 50%.',
  },
};

export const CLASS_BALANCE = {
  knightProvocationEveryAttacks: 7,
  knightProvocationRadiusT1: 1,
  knightProvocationRadiusT2: 2,
  knightProvocationDurationT1Sec: 1,
  knightProvocationDurationT2Sec: 1.5,
  knightShieldPctT1: 0.2,
  knightShieldPctT3: 0.3,
  knightAllyShieldPctT3: 0.2,
  knightShieldDurationSec: 5,
  barbarianFrenzyAtkPctT1: 0.2,
  barbarianFrenzyAtkPctT2: 0.3,
  barbarianFrenzySpeedPctT1: 0.2,
  barbarianFrenzySpeedPctT2: 0.35,
  barbarianFrenzyMovePctT1: 0.25,
  barbarianFrenzyMovePctT2: 0.5,
  barbarianFrenzyDurationSec: 7,
  barbarianFrenzyHpThreshold: 0.5,
  barbarianHealEveryAttacks: 3,
  barbarianHealPctMaxHp: 0.05,
  barbarianSuperRawT1: 20,
  barbarianSuperRawT3: 28,
  barbarianSuperIgnoreDefT3: 3,
  barbarianStunSec: 1.5,
  assassinStealthSec: 1.0,
  assassinSuperRadiusT1: 4,
  assassinSuperRadiusT3: 5,
  assassinSuperRawT1: 13,
  assassinSuperRawT3: 12,
  assassinSuperMaxClones: 3,
  assassinSuperMissingHpPct: 0.1,
  assassinSuperIgnoreDefT3: 3,
  archerRampIntervalT1: 3,
  archerRampIntervalT2: 2,
  archerRampMaxStacksT1: 3,
  archerRampMaxStacksT2: 4,
  archerRampPctPerStack: 0.15,
  archerSuperRawT1: 14,
  archerSuperRawT3: 12,
  archerSuperProjectilesT1: 3,
  archerSuperProjectilesT3: 5,
  archerSuperMaxHitsPerEnemy: 3,
  archerSuperIgnoreDefT3: 2,
  archerOverdriveSpeedPct: 0.4,
  archerOverdriveDurationSec: 3,
  mageSplashPctT1: 0.3,
  mageSplashPctT2: 0.5,
  mageSuperRawT1: 20,
  mageSuperRawT3: 24,
  mageSuperFreezeSecT1: 1.5,
  mageSuperFreezeSecT3: 2,
  mageSuperShatterBonus: 7,
  mageFrostFieldSec: 4,
  mageFrostAttackSlowPct: 0.3,
  mageFrostMoveSlowPct: 0.5,
  vanguardManaHpThresholdT2: 10,
  vanguardManaHpThresholdT3: 8,
  dominionDurationPctT2: 0.15,
  dominionDurationPctT3: 0.25,
  maxHardCcSec: 2.5,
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
    hp: Math.round(base.hp * bonus.multiplier),
    atk: Math.round(base.atk * bonus.multiplier),
    def: Math.round(base.def * bonus.multiplier),
    atkSpeed: base.atkSpeed,
    moveSpeed: base.moveSpeed,
    range: base.range,
    critRate: base.critRate,
    energyCost: base.energyCost,
  };
}

export function getDefaultPSOWeights(): PSOWeights {
  return {
    w_allyProtection: 0.5,
    w_engagement: 0.5,
    p_shield: 0.5,
    w_cluster: 0.5,
    w_nearest: 0.5,
    p_cleave: 0.5,
    w_execute: 0.5,
    w_backline: 0.5,
    p_shadowSlash: 0.5,
    w_effectiveDamage: 0.5,
    d_kite: 0.5,
    p_volley: 0.5,
    w_splash: 0.5,
    p_freeze: 0.5,
  };
}

export function getDefaultPSOProfile(): ClassPSOProfile {
  return {
    schemaVersion: 2,
    knight: { w_allyProtection: 0.5, w_engagement: 0.5, p_shield: 0.5 },
    barbarian: { w_cluster: 0.5, w_nearest: 0.5, p_cleave: 0.5 },
    assassin: { w_execute: 0.5, w_backline: 0.5, p_shadowSlash: 0.5 },
    archer: { w_effectiveDamage: 0.5, d_kite: 0.5, p_volley: 0.5 },
    mage: { w_splash: 0.5, d_kite: 0.5, p_freeze: 0.5 },
  };
}

export function clonePSOProfile(profile: ClassPSOProfile): ClassPSOProfile {
  const defaults = getDefaultPSOProfile();
  const old = profile as ClassPSOProfile & Record<UnitClassId, PSOWeights>;
  const migrated = {} as ClassPSOProfile;
  for (const cls of UNIT_CLASS_IDS) {
    const current = old[cls] ?? ({} as PSOWeights);
    const legacy = current as PSOWeights;
    const fallback = defaults[cls];
    switch (cls) {
      case 'knight':
        migrated[cls] = {
          w_allyProtection: clampPreference(current.w_allyProtection ?? legacy.w_threat ?? fallback.w_allyProtection),
          w_engagement: clampPreference(current.w_engagement ?? legacy.w_nearest ?? fallback.w_engagement),
          p_shield: clampPreference(current.p_shield ?? legacy.p_super ?? fallback.p_shield),
        };
        break;
      case 'barbarian':
        migrated[cls] = {
          w_cluster: clampPreference(current.w_cluster ?? legacy.w_threat ?? fallback.w_cluster),
          w_nearest: clampPreference(current.w_nearest ?? fallback.w_nearest),
          p_cleave: clampPreference(current.p_cleave ?? legacy.p_super ?? fallback.p_cleave),
        };
        break;
      case 'assassin':
        migrated[cls] = {
          w_execute: clampPreference(current.w_execute ?? legacy.w_lowestHP ?? fallback.w_execute),
          w_backline: clampPreference(current.w_backline ?? legacy.w_nearest ?? fallback.w_backline),
          p_shadowSlash: clampPreference(current.p_shadowSlash ?? legacy.p_super ?? fallback.p_shadowSlash),
        };
        break;
      case 'archer':
        migrated[cls] = {
          w_effectiveDamage: clampPreference(current.w_effectiveDamage ?? legacy.w_threat ?? fallback.w_effectiveDamage),
          d_kite: clampPreference(current.d_kite ?? fallback.d_kite),
          p_volley: clampPreference(current.p_volley ?? legacy.p_super ?? fallback.p_volley),
        };
        break;
      case 'mage':
        migrated[cls] = {
          w_splash: clampPreference(current.w_splash ?? legacy.w_threat ?? fallback.w_splash),
          d_kite: clampPreference(current.d_kite ?? fallback.d_kite),
          p_freeze: clampPreference(current.p_freeze ?? legacy.p_super ?? fallback.p_freeze),
        };
        break;
    }
  }
  migrated.schemaVersion = 2;
  return migrated;
}

function clampPreference(value: number | undefined): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value! : 0.5));
}
