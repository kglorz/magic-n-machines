import { ClassPSOProfile, DamageSourceKind, PSOWeights, PlacedUnit, ShapeType, Team, Tier, UnitClassId } from './types';

type FactionText = Record<'player' | 'ai', string>;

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
  basicAttackName: FactionText;
  basicAttackDescription: FactionText;
  passiveName: FactionText;
  passiveTier1: FactionText;
  passiveTier2: FactionText;
  superName: FactionText;
  superTier1: FactionText;
  superTier3: FactionText;
}

export type SynergyTag = 'vanguard' | 'dominion' | 'skirmisher' | 'precision' | 'artillery';
const ORIGINAL_RULES_VERSION = 10;
export const PREVIOUS_COMBAT_RULES_VERSION = 11;
const ESCORT_RULES_VERSION = 12;
const FRONTLINE_RULES_VERSION = 13;
export const COMBAT_RULES_VERSION = 14;

export {
  ABILITY_CAST_CONFIGS,
  getAbilityCastConfig,
  getClassAbilityCastConfig,
  getClassAbilityCastId,
  msToCastTicks,
  resolveCastPhase,
} from './casting';
export type {
  AbilityCastConfig,
  AbilityCastId,
  AbilityCastKind,
  AbilityCastPhase,
} from './casting';

export const UNIT_CLASS_IDS: UnitClassId[] = [
  'knight',
  'barbarian',
  'assassin',
  'archer',
  'mage',
];

export const TIER_BONUSES: Record<Tier, { valorTotal: number; multiplier: number; label: { player: string; ai: string } }> = {
  1: { valorTotal: 0, multiplier: 1, label: { player: 'Novice', ai: 'Gen 1' } },
  2: { valorTotal: 2, multiplier: 1.1, label: { player: 'Elite', ai: 'Gen 2' } },
  3: { valorTotal: 5, multiplier: 1.32, label: { player: 'Master', ai: 'Gen 3' } },
};

const ORIGINAL_CLASS_BALANCE = {
  criticalDamageMultiplier: 1.5,
  basicAttackEnergyGain: 1,
  eliminationEnergyGain: 1,
  knightProvocationEveryAttacks: 7,
  knightProvocationRadiusT1: 2,
  knightProvocationRadiusT2: 2,
  knightProvocationDurationT1Sec: 1,
  knightProvocationDurationT2Sec: 1.5,
  knightShieldPctT1: 0.2,
  knightShieldPctT3: 0.3,
  knightAllyShieldPctT3: 0.2,
  knightAllyShieldRadiusT3: 1,
  knightGuardLeash: 2,
  knightInterceptionSteps: 2,
  knightShieldDurationSec: 5,
  knightReflectPctT1: 0.3,
  knightReflectPctT2: 0.3,
  knightReflectPctT3: 0.5,
  retaliationProjectileSpeedHexPerSec: 12,
  barbarianFrenzyAtkPctT1: 0.2,
  barbarianFrenzyAtkPctT2: 0.3,
  barbarianFrenzySpeedPctT1: 0.75,
  barbarianFrenzySpeedPctT2: 1,
  barbarianFrenzyMovePctT1: 0.25,
  barbarianFrenzyMovePctT2: 0.5,
  barbarianFrenzyDurationSec: 7,
  barbarianFrenzyHpThreshold: 0.5,
  barbarianHealEveryAttacks: 3,
  barbarianHealPctMaxHp: 0.05,
  barbarianSuperRawT1: 30,
  barbarianSuperRawT3: 42,
  barbarianSuperIgnoreDefT3: 3,
  barbarianKnockbackHexesT3: 1,
  barbarianStunSec: 1.5,
  assassinStealthSec: 1.0,
  assassinOpenStealthSecT1: 2.0,
  assassinOpenStealthSecT2: 2.5,
  assassinKillStealthSecT1: 1.0,
  assassinKillStealthSecT2: 2.0,
  assassinStealthMovePctT1: 0.75,
  assassinStealthMovePctT2: 1.0,
  assassinAmbushMultiplier: 1.3,
  assassinSuperRadiusT1: 4,
  assassinSuperRadiusT3: 5,
  assassinSuperRawT1: 30,
  assassinSuperRawT3: 25,
  assassinSuperMaxClones: 3,
  assassinSuperMissingHpPct: 0.3,
  assassinSuperIgnoreDefT3: 3,
  assassinSuperKillRefundT3: 1,
  archerRampIntervalT1: 3,
  archerRampIntervalT2: 2,
  archerRampMaxStacksT1: 3,
  archerRampMaxStacksT2: 5,
  archerRampPctPerStack: 0.15,
  archerSuperRawT1: 21,
  archerSuperRawT3: 18,
  archerSuperProjectilesT1: 3,
  archerSuperProjectilesT3: 5,
  archerSuperMaxHitsPerEnemy: 3,
  archerSuperIgnoreDefT3: 2,
  archerSuperRange: 6,
  mageSplashPctT1: 0.3,
  mageSplashPctT2: 0.5,
  magePrimaryFlightTicks: 5,
  mageBounceFlightTicks: 4,
  mageBouncesT1: 2,
  mageBouncesT2: 3,
  mageBounceRadiusT1: 1,
  mageBounceRadiusT2: 2,
  // Historical fan geometry through rules 13.
  mageSplashHexesT1: 2,
  mageSplashHexesT2: 4,
  mageSuperRawT1: 30,
  mageStartingMana: 0,
  mageSuperRawT3: 36,
  mageSuperFreezeSecT1: 1.5,
  mageSuperFreezeSecT3: 2,
  mageSuperShatterBonus: 11,
  mageFrostFieldSec: 4,
  mageFrostAttackSlowPct: 0.3,
  mageFrostMoveSlowPct: 0.5,
  vanguardManaHpThresholdT2: 20,
  vanguardManaHpThresholdT3: 16,
  dominionDurationPctT2: 0.15,
  dominionDurationPctT3: 0.25,
  maxHardCcSec: 2.5,
  overclockIntervalSec: 2.0,
  maxBattleSec: 30.0,
  suddenDeathDamagePerTick: 1,
  tickMs: 50,
  moveIntervalMs: 500,
  superWaitFallbackSec: 3.0,
} as const;

type BalanceParameters = { [K in keyof typeof ORIGINAL_CLASS_BALANCE]: number };
type ClassStatAdjustments = Partial<Pick<ClassDefinition, 'atk' | 'critRate' | 'energyCost'>>;
export type GameplayChange = UnitClassId | 'synergy' | 'tactics' | 'protection' | 'frontline' | 'mageChain';
export const RULES_11_CHANGES: readonly GameplayChange[] = [...UNIT_CLASS_IDS, 'synergy', 'tactics'];
export const RULES_12_CHANGES: readonly GameplayChange[] = [...RULES_11_CHANGES, 'protection'];
export const RULES_13_CHANGES: readonly GameplayChange[] = [...RULES_12_CHANGES, 'frontline'];
export const GAMEPLAY_CHANGES: readonly GameplayChange[] = [...RULES_13_CHANGES, 'mageChain'];

const ABILITY_ADJUSTMENTS: Partial<Record<UnitClassId, Partial<BalanceParameters>>> = {
  knight: { knightProvocationEveryAttacks: 5, knightProvocationRadiusT2: 3 },
  barbarian: {
    barbarianFrenzyAtkPctT1: 0.15,
    barbarianFrenzyAtkPctT2: 0.25,
    barbarianFrenzySpeedPctT1: 0.5,
    barbarianFrenzySpeedPctT2: 0.75,
    barbarianFrenzyMovePctT2: 0.4,
    barbarianHealPctMaxHp: 0.04,
    barbarianSuperRawT3: 38,
    barbarianStunSec: 1,
  },
  assassin: { assassinKillStealthSecT2: 1.5, assassinSuperMissingHpPct: 0.2 },
  archer: { archerRampIntervalT1: 2 },
};

const STAT_ADJUSTMENTS: Partial<Record<UnitClassId, ClassStatAdjustments>> = {
  barbarian: { energyCost: 6 },
  assassin: { atk: 15, critRate: 0.2, energyCost: 5 },
  archer: { atk: 11 },
  mage: { energyCost: 6 },
};

function balanceParameters(changes: ReadonlySet<GameplayChange>): Readonly<BalanceParameters> {
  const parameters: BalanceParameters = { ...ORIGINAL_CLASS_BALANCE };
  for (const classId of UNIT_CLASS_IDS) {
    if (changes.has(classId)) Object.assign(parameters, ABILITY_ADJUSTMENTS[classId]);
  }
  if (changes.has('protection')) {
    Object.assign(parameters, { knightAllyShieldRadiusT3: 5, mageStartingMana: 2 });
  }
  return Object.freeze(parameters);
}

const LIVE_CHANGES = new Set(GAMEPLAY_CHANGES);
let activeChanges: ReadonlySet<GameplayChange> = LIVE_CHANGES;
export let CLASS_BALANCE = balanceParameters(LIVE_CHANGES);

export function hasGameplayChange(change: GameplayChange): boolean {
  return activeChanges.has(change);
}

export function activeCombatRulesVersion(): number {
  if (activeChanges.has('mageChain')) return COMBAT_RULES_VERSION;
  if (activeChanges.has('frontline')) return FRONTLINE_RULES_VERSION;
  if (activeChanges.has('protection')) return ESCORT_RULES_VERSION;
  return activeChanges.size ? PREVIOUS_COMBAT_RULES_VERSION : ORIGINAL_RULES_VERSION;
}

const b = CLASS_BALANCE;
const pct = (value: number) => Math.round(value * 100);
const sameText = (text: string) => ({ player: text, ai: text });

export const MAGE_STATUS = {
  immobilized: { player: 'Frozen', ai: 'Paralyzed' },
  secondaryHit: { player: 'Ice Shatter', ai: 'Aftershock' },
  field: { player: 'Frost Field', ai: 'Static Field' },
} as const;

export function isReflectEligibleDamageSource(sourceKind: DamageSourceKind): boolean {
  return sourceKind === 'ranged_basic' || sourceKind === 'ranged_super_direct';
}

export function getKnightReflectionCoeff(tier: Tier): number {
  if (tier === 3) return b.knightReflectPctT3;
  if (tier === 2) return b.knightReflectPctT2;
  return b.knightReflectPctT1;
}

export function computeReflectionDamageBudget(absorbedByReflective: number, reflectionPct: number): number {
  if (absorbedByReflective <= 0 || reflectionPct <= 0) return 0;
  return +Number(absorbedByReflective * reflectionPct).toFixed(6);
}

export function getKnightReflectionPresentation(team: Team) {
  return team === 'player'
    ? {
        mechanicName: 'Reprisal',
        projectileLabel: 'blue shield fragments',
        visualStyle: 'knight_blue_shards' as const,
      }
    : {
        mechanicName: 'Reactive Defense',
        projectileLabel: 'red energy fragments',
        visualStyle: 'e403_red_shards' as const,
      };
}

export function getArcherRamp(tier: Tier) {
  return tier === 1
    ? { interval: CLASS_BALANCE.archerRampIntervalT1, maxStacks: CLASS_BALANCE.archerRampMaxStacksT1 }
    : { interval: CLASS_BALANCE.archerRampIntervalT2, maxStacks: CLASS_BALANCE.archerRampMaxStacksT2 };
}

export function getArcherSuper(tier: Tier) {
  return tier === 3
    ? { projectileCount: b.archerSuperProjectilesT3, rawDamage: b.archerSuperRawT3, ignoreDef: b.archerSuperIgnoreDefT3 }
    : { projectileCount: b.archerSuperProjectilesT1, rawDamage: b.archerSuperRawT1, ignoreDef: 0 };
}

function archerRampDescription(tier: Tier) {
  const { interval, maxStacks } = getArcherRamp(tier);
  return `Every ${interval} successful basic attacks grant a stack for the rest of normal combat. Each grants +${pct(b.archerRampPctPerStack)}% additive attack speed, up to ${maxStacks} stacks (+${pct(maxStacks * b.archerRampPctPerStack)}%).`;
}

function archerSuperDescription(tier: Tier, projectile: string) {
  const { projectileCount, rawDamage, ignoreDef } = getArcherSuper(tier);
  return `Fires ${projectileCount} piercing ${projectile} for ${rawDamage} raw damage each, up to ${b.archerSuperRange} hexes and ${b.archerSuperMaxHitsPerEnemy} hits per enemy. DEF penetration: ${ignoreDef}.`;
}

function mageSuperUpgrade(team: 'player' | 'ai') {
  return `Deals ${b.mageSuperRawT3} raw damage and leaves targets ${MAGE_STATUS.immobilized[team].toLowerCase()} for ${b.mageSuperFreezeSecT3} seconds. ${MAGE_STATUS.secondaryHit[team]} deals ${b.mageSuperShatterBonus} raw damage when control ends. ${MAGE_STATUS.field[team]} lasts ${b.mageFrostFieldSec} seconds and slows attack speed by ${pct(b.mageFrostAttackSlowPct)}% and movement by ${pct(b.mageFrostMoveSlowPct)}%.`;
}

function frenzyDescription() {
  return `Once per battle below ${pct(b.barbarianFrenzyHpThreshold)}% HP, gains +${pct(b.barbarianFrenzyAtkPctT1)}% ATK, +${pct(b.barbarianFrenzySpeedPctT1)}% attack speed, and +${pct(b.barbarianFrenzyMovePctT1)}% movement speed for ${b.barbarianFrenzyDurationSec} seconds. Heals ${pct(b.barbarianHealPctMaxHp)}% max HP every ${b.barbarianHealEveryAttacks} basic attacks.`;
}

const originalClassStats: Record<UnitClassId, ClassDefinition> = {
  knight: {
    id: 'knight',
    playerName: 'Knight',
    aiName: 'E-403',
    role: 'Main Tank',
    initial: 'K',
    shape: 'square',
    sizeScale: 1.0,
    space: 1,
    hp: 227,
    atk: 11,
    def: 7,
    atkSpeed: 0.8,
    moveSpeed: 2,
    range: 1,
    critRate: 0.05,
    energyCost: 5,
    isTankOrBruiser: true,
    tags: ['vanguard', 'dominion'],
    basicAttackName: { player: 'Sword Strike', ai: 'Steel Strike' },
    basicAttackDescription: { player: 'Strikes with a sword.', ai: 'Strikes with a mechanical melee weapon.' },
    passiveName: { player: 'Iron Resolve', ai: 'Aggro Protocol' },
    passiveTier1: {
      player: `Every ${b.knightProvocationEveryAttacks}th qualifying incoming attack taunts eligible enemies within ${b.knightProvocationRadiusT1} hexes for ${b.knightProvocationDurationT1Sec} second.`,
      ai: `Every ${b.knightProvocationEveryAttacks}th qualifying incoming attack redirects eligible enemies within ${b.knightProvocationRadiusT1} hexes for ${b.knightProvocationDurationT1Sec} second.`,
    },
    passiveTier2: {
      player: `Every ${b.knightProvocationEveryAttacks}th qualifying incoming attack taunts eligible enemies within ${b.knightProvocationRadiusT2} hexes for ${b.knightProvocationDurationT2Sec} seconds.`,
      ai: `Every ${b.knightProvocationEveryAttacks}th qualifying incoming attack redirects eligible enemies within ${b.knightProvocationRadiusT2} hexes for ${b.knightProvocationDurationT2Sec} seconds.`,
    },
    superName: { player: 'Aegis Bastion', ai: 'Code: Block' },
    superTier1: {
      player: `Gain a shield equal to ${pct(b.knightShieldPctT1)}% of maximum HP for ${b.knightShieldDurationSec} seconds. Reprisal: Reflects ${pct(b.knightReflectPctT1)}% of damage absorbed from direct ranged attacks back to the attacker as traveling blue shield fragments. Reflected damage occurs when the fragments reach their target. Mana requirement: ${5}.`,
      ai: `Gain a shield equal to ${pct(b.knightShieldPctT1)}% of maximum HP for ${b.knightShieldDurationSec} seconds. Reactive Defense: Reflects ${pct(b.knightReflectPctT1)}% of damage absorbed from direct ranged attacks back to the attacker as traveling red energy fragments. Reflected damage occurs when the fragments reach their target. Energy requirement: ${5}.`,
    },
    superTier3: {
      player: `For ${b.knightShieldDurationSec}s, gain a reflective self-shield equal to ${pct(b.knightShieldPctT3)}% of maximum HP. Raise one ally's shield to ${pct(b.knightAllyShieldPctT3)}% of the Knight's maximum HP within ${b.knightAllyShieldRadiusT3} hexes. Eligible allies rank by (HP + shield) / maximum HP. This bubble absorbs damage without reflecting it. Reprisal returns ${pct(b.knightReflectPctT3)}% of ranged damage absorbed by the self-shield as blue shards. Requires 5 Mana.`,
      ai: `For ${b.knightShieldDurationSec}s, gain a reflective self-shield equal to ${pct(b.knightShieldPctT3)}% of maximum HP. Raise one ally's shield to ${pct(b.knightAllyShieldPctT3)}% of E-403's maximum HP within ${b.knightAllyShieldRadiusT3} hexes. Eligible allies rank by (HP + shield) / maximum HP. This bubble absorbs damage without reflecting it. Reactive Defense returns ${pct(b.knightReflectPctT3)}% of ranged damage absorbed by the self-shield as red shards. Requires 5 Energy.`,
    },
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
    hp: 180,
    atk: 14,
    def: 4,
    atkSpeed: 1.0,
    moveSpeed: 2,
    range: 1,
    critRate: 0.15,
    energyCost: 5,
    isTankOrBruiser: true,
    tags: ['vanguard', 'skirmisher'],
    basicAttackName: { player: 'Savage Chop', ai: 'Razor Cleave' },
    basicAttackDescription: { player: 'Chops with a heavy axe.', ai: 'Cuts with mechanical saw blades.' },
    passiveName: { player: 'Bloodrage', ai: 'Redline' },
    passiveTier1: {
      player: `Enters a martial frenzy. ${frenzyDescription()}`,
      ai: `Pushes its systems beyond operating limits. ${frenzyDescription()}`,
    },
    passiveTier2: sameText(`Bonuses increase to +${pct(b.barbarianFrenzyAtkPctT2)}% ATK, +${pct(b.barbarianFrenzySpeedPctT2)}% attack speed, and +${pct(b.barbarianFrenzyMovePctT2)}% movement speed.`),
    superName: { player: 'Whirlwind Cleave', ai: 'Searing Saws' },
    superTier1: {
      player: `Sweeps its axe through all 6 adjacent hexes for ${b.barbarianSuperRawT1} raw damage.`,
      ai: `Sweeps its rotating saws through all 6 adjacent hexes for ${b.barbarianSuperRawT1} raw damage.`,
    },
    superTier3: sameText(`Deals ${b.barbarianSuperRawT3} raw damage, penetrates ${b.barbarianSuperIgnoreDefT3} DEF, knocks hit enemies back 1 hex, and stuns them for ${b.barbarianStunSec} seconds.`),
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
    hp: 120,
    atk: 16,
    def: 2,
    atkSpeed: 1.5,
    moveSpeed: 2,
    range: 1,
    critRate: 0.25,
    energyCost: 4,
    isTankOrBruiser: false,
    tags: ['skirmisher', 'precision'],
    basicAttackName: { player: 'Dagger Strike', ai: 'Ghastly Grasp' },
    basicAttackDescription: { player: 'Strikes with a dagger.', ai: 'Strikes with mechanical claws.' },
    passiveName: { player: 'Shadow Veil', ai: 'Cloak Protocol' },
    passiveTier1: sameText(
      `Opens invisible for up to ${b.assassinOpenStealthSecT1} seconds, ending after the first basic or Super hit resolves. A takedown grants a separate ${b.assassinKillStealthSecT1}-second invisibility timer, cancelled on the next offensive action. While invisible, movement speed increases by ${pct(b.assassinStealthMovePctT1)}%.`
    ),
    passiveTier2: sameText(
      `Opens invisible for up to ${b.assassinOpenStealthSecT2} seconds, ending after the first basic or Super hit. Takedowns grant ${b.assassinKillStealthSecT2} seconds of separate invisibility. While invisible, movement speed increases by ${pct(b.assassinStealthMovePctT2)}%. Opening stealth and takedowns prime +${pct(b.assassinAmbushMultiplier - 1)}% Ambush damage for the next basic attack.`
    ),
    superName: { player: 'Shadow Slash', ai: 'Phantom Execution' },
    superTier1: {
      player: `Teleports to an eligible enemy target within ${b.assassinSuperRadiusT1} hexes, dealing ${b.assassinSuperRawT1} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of the target's missing HP. Eliminating the target activates kill-triggered invisibility.`,
      ai: `Teleports to an eligible enemy target within ${b.assassinSuperRadiusT1} hexes, dealing ${b.assassinSuperRawT1} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of the target's missing HP. Eliminating the target activates kill-triggered invisibility.`,
    },
    superTier3: {
      player: `Creates up to ${b.assassinSuperMaxClones} clones that attack eligible enemies within ${b.assassinSuperRadiusT3} hexes. Each clone deals ${b.assassinSuperRawT3} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of its target's missing HP and ignores ${b.assassinSuperIgnoreDefT3} DEF. The Assassin relocates to the landing hex of the clone that dealt the most HP damage. Eliminating one or more enemies activates kill-triggered invisibility once and refunds 1 Mana.`,
      ai: `Creates up to ${b.assassinSuperMaxClones} clones that attack eligible enemies within ${b.assassinSuperRadiusT3} hexes. Each clone deals ${b.assassinSuperRawT3} raw damage plus ${pct(b.assassinSuperMissingHpPct)}% of its target's missing HP and ignores ${b.assassinSuperIgnoreDefT3} DEF. The .exe relocates to the landing hex of the clone that dealt the most HP damage. Eliminating one or more enemies activates kill-triggered invisibility once and refunds 1 Energy.`,
    },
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
    hp: 114,
    atk: 10,
    def: 2,
    atkSpeed: 1.3,
    moveSpeed: 1,
    range: 4,
    critRate: 0.2,
    energyCost: 6,
    isTankOrBruiser: false,
    tags: ['precision', 'artillery'],
    basicAttackName: { player: 'Swift Shot', ai: 'Pulse Shot' },
    basicAttackDescription: { player: 'Fires an arrow.', ai: 'Fires an energy pulse.' },
    passiveName: { player: 'Rapid Rhythm', ai: 'Accelerated Cycle' },
    passiveTier1: sameText(archerRampDescription(1)),
    passiveTier2: sameText(archerRampDescription(2)),
    superName: { player: 'Piercing Barrage', ai: 'Rail Barrage' },
    superTier1: { player: archerSuperDescription(1, 'arrows'), ai: archerSuperDescription(1, 'energy bolts') },
    superTier3: { player: archerSuperDescription(3, 'arrows'), ai: archerSuperDescription(3, 'energy bolts') },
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
    hp: 126,
    atk: 14,
    def: 2,
    atkSpeed: 0.9,
    moveSpeed: 1,
    range: 3,
    critRate: 0.1,
    energyCost: 7,
    isTankOrBruiser: false,
    tags: ['artillery', 'dominion'],
    basicAttackName: { player: 'Firebolt', ai: 'Twin Discharge' },
    basicAttackDescription: { player: 'Launches a fire projectile.', ai: 'Both drones fire lightning at the same target as one basic attack.' },
    passiveName: { player: 'Fiery Cascade', ai: 'Chain Surge' },
    passiveTier1: sameText(`After the first hit, the bolt bounces up to ${b.mageBouncesT1} times, 1 hex per hop, for ${pct(b.mageSplashPctT1)}% ATK each. It prefers new targets and can return to earlier ones.`),
    passiveTier2: sameText(`Up to ${b.mageBouncesT2} bounces of ${b.mageBounceRadiusT2} hexes each, dealing ${pct(b.mageSplashPctT2)}% ATK per bounce.`),
    superName: { player: 'Glacial Nova', ai: 'Thunder Pillar' },
    superTier1: {
      player: `Detonates a freezing blast across a 7-hex cluster for ${b.mageSuperRawT1} raw damage. Targets are frozen for ${b.mageSuperFreezeSecT1} seconds.`,
      ai: `Both drones converge a lightning pillar on a 7-hex cluster for ${b.mageSuperRawT1} raw damage. Targets are paralyzed for ${b.mageSuperFreezeSecT1} seconds.`,
    },
    superTier3: { player: mageSuperUpgrade('player'), ai: mageSuperUpgrade('ai') },
  },
};

function classDefinitions(changes: ReadonlySet<GameplayChange>): Record<UnitClassId, ClassDefinition> {
  const definitions = { ...originalClassStats };
  for (const classId of UNIT_CLASS_IDS) {
    const adjustment = STAT_ADJUSTMENTS[classId];
    if (adjustment && changes.has(classId)) definitions[classId] = { ...definitions[classId], ...adjustment };
  }
  return definitions;
}

export let CLASS_DEFS = classDefinitions(LIVE_CHANGES);

/** Run a synchronous research trial with the same engine used in the game. */
export function withGameplayChanges<T>(changes: readonly GameplayChange[], run: () => T): T {
  const previousChanges = activeChanges;
  const previousBalance = CLASS_BALANCE;
  const previousDefinitions = CLASS_DEFS;
  activeChanges = new Set(changes);
  CLASS_BALANCE = balanceParameters(activeChanges);
  CLASS_DEFS = classDefinitions(activeChanges);
  try {
    return run();
  } finally {
    activeChanges = previousChanges;
    CLASS_BALANCE = previousBalance;
    CLASS_DEFS = previousDefinitions;
  }
}

export function getTierDisplayName(tier: Tier, team: Team): string {
  return TIER_BONUSES[tier].label[team];
}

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

export type TeamSynergyRanks = Partial<Record<SynergyTag, 2 | 3>>;
export type EligibleSynergyRank = 0 | 2 | 3;

export function countSynergyContributors(formation: readonly Pick<PlacedUnit, 'classId'>[]): Partial<Record<SynergyTag, number>> {
  const counts: Partial<Record<SynergyTag, number>> = {};
  for (const unit of formation) {
    for (const tag of CLASS_DEFS[unit.classId].tags) {
      counts[tag] = (counts[tag] ?? 0) + 1;
    }
  }
  return counts;
}

export function resolveSynergyRank(count: number, bothClasses: boolean): EligibleSynergyRank {
  return count >= 3 && (bothClasses || !hasGameplayChange('synergy')) ? 3 : count >= 2 ? 2 : 0;
}

const classesWithTag = (tag: SynergyTag) => UNIT_CLASS_IDS.filter((classId) => originalClassStats[classId].tags.includes(tag));
export const SYNERGY_ELIGIBLE_CLASSES: Record<SynergyTag, readonly UnitClassId[]> = {
  vanguard: classesWithTag('vanguard'),
  dominion: classesWithTag('dominion'),
  skirmisher: classesWithTag('skirmisher'),
  precision: classesWithTag('precision'),
  artillery: classesWithTag('artillery'),
};

export function getSynergyProgress(formation: readonly Pick<PlacedUnit, 'classId'>[], tag: SynergyTag) {
  const eligible = SYNERGY_ELIGIBLE_CLASSES[tag];
  let count = 0;
  let first = false;
  let second = false;
  for (const unit of formation) {
    if (unit.classId === eligible[0]) { first = true; count++; }
    else if (unit.classId === eligible[1]) { second = true; count++; }
  }
  const rank = resolveSynergyRank(count, first && second);
  const missingClass = count >= 3 && rank === 2 ? eligible[first ? 1 : 0] : undefined;
  return { count, rank, missingClass };
}

export function computeTeamSynergyRanks(formation: readonly Pick<PlacedUnit, 'classId'>[]): TeamSynergyRanks {
  const ranks: TeamSynergyRanks = {};
  for (const tag of Object.keys(SYNERGY_ELIGIBLE_CLASSES) as SynergyTag[]) {
    const { rank } = getSynergyProgress(formation, tag);
    if (rank) ranks[tag] = rank;
  }
  return ranks;
}

export function isClassEligibleForSynergy(classId: UnitClassId, synergyId: SynergyTag): boolean {
  return CLASS_DEFS[classId].tags.includes(synergyId);
}

export function getEligibleSynergyRank(
  classId: UnitClassId,
  synergyId: SynergyTag,
  teamRanks: TeamSynergyRanks
): EligibleSynergyRank {
  if (!isClassEligibleForSynergy(classId, synergyId)) return 0;
  return teamRanks[synergyId] ?? 0;
}

export function getEligibleVanguardHpThreshold(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number | null {
  const rank = getEligibleSynergyRank(classId, 'vanguard', teamRanks);
  if (rank === 3) return CLASS_BALANCE.vanguardManaHpThresholdT3;
  if (rank === 2) return CLASS_BALANCE.vanguardManaHpThresholdT2;
  return null;
}

export const SYNERGY_BONUSES = {
  skirmisher: { 0: 0, 2: 0.1, 3: 0.2 },
  precision: { 0: 0, 2: 0.05, 3: 0.1 },
  artillery: { 0: 0, 2: 0.05, 3: 0.1 },
} as const;

export function getEligibleSkirmisherMoveBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'skirmisher', teamRanks);
  return SYNERGY_BONUSES.skirmisher[rank];
}

export function getEligiblePrecisionCritBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'precision', teamRanks);
  return SYNERGY_BONUSES.precision[rank];
}

export function getEligibleArtilleryAtkSpeedBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'artillery', teamRanks);
  return SYNERGY_BONUSES.artillery[rank];
}

export function getEligibleDominionCcBonus(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks
): number {
  const rank = getEligibleSynergyRank(classId, 'dominion', teamRanks);
  return rank === 3
    ? CLASS_BALANCE.dominionDurationPctT3
    : rank === 2
      ? CLASS_BALANCE.dominionDurationPctT2
      : 0;
}

export function getAssassinStealthConfig(tier: Tier) {
  return tier >= 2
    ? {
        openingSec: CLASS_BALANCE.assassinOpenStealthSecT2,
        killSec: CLASS_BALANCE.assassinKillStealthSecT2,
        moveSpeedBonusPct: CLASS_BALANCE.assassinStealthMovePctT2,
        ambushMultiplier: CLASS_BALANCE.assassinAmbushMultiplier,
      }
    : {
        openingSec: CLASS_BALANCE.assassinOpenStealthSecT1,
        killSec: CLASS_BALANCE.assassinKillStealthSecT1,
        moveSpeedBonusPct: CLASS_BALANCE.assassinStealthMovePctT1,
        ambushMultiplier: 1,
      };
}

export function computeEffectiveMoveSpeed(params: {
  classId: UnitClassId;
  tier: Tier;
  baseMoveSpeed: number;
  frenzyTicks: number;
  vanishTicks: number;
  moveSlowTicks: number;
  skirmisherBonus?: number;
  openingMobilityMult?: number;
  stealthMoveBonusOverride?: number;
}): number {
  if (params.baseMoveSpeed <= 0) return 0;
  const frenzy = params.frenzyTicks > 0
    ? (params.tier >= 2 ? CLASS_BALANCE.barbarianFrenzyMovePctT2 : CLASS_BALANCE.barbarianFrenzyMovePctT1)
    : 0;
  const stealth = params.classId === 'assassin' && params.vanishTicks > 0
    ? (params.stealthMoveBonusOverride ?? getAssassinStealthConfig(params.tier).moveSpeedBonusPct)
    : 0;
  const skirmisher = params.skirmisherBonus ?? 0;
  const frost = params.moveSlowTicks > 0 ? 1 - CLASS_BALANCE.mageFrostMoveSlowPct : 1;
  const openingMobility = params.openingMobilityMult ?? 1;
  return Math.max(0.1, +(params.baseMoveSpeed * (1 + frenzy + skirmisher + stealth) * frost * openingMobility).toFixed(3));
}

export function computeDominionDurationSec(
  classId: UnitClassId,
  teamRanks: TeamSynergyRanks,
  baseDurationSec: number
): number {
  const bonus = getEligibleDominionCcBonus(classId, teamRanks);
  return Math.min(CLASS_BALANCE.maxHardCcSec, baseDurationSec * (1 + bonus));
}

export function getDefaultPSOWeights(): PSOWeights {
  return {
    w_allyProtection: 0.5,
    w_assistance: 0.5,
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

export function getDefaultPSOProfile(schemaVersion: 2 | 3 = 3): ClassPSOProfile {
  const profile: ClassPSOProfile = {
    schemaVersion,
    knight: { w_allyProtection: 0.5, w_engagement: 0.5, p_shield: 0.5 },
    barbarian: { w_cluster: 0.5, w_nearest: 0.5, p_cleave: 0.5 },
    assassin: { w_execute: 0.5, w_backline: 0.5, p_shadowSlash: 0.5 },
    archer: { w_effectiveDamage: 0.5, d_kite: 0.5, p_volley: 0.5 },
    mage: { w_splash: 0.5, d_kite: 0.5, p_freeze: 0.5 },
  };
  if (schemaVersion === 3) {
    for (const cls of UNIT_CLASS_IDS) {
      if (cls !== 'knight') profile[cls].w_assistance = 0.5;
    }
  }
  return profile;
}

export function clonePSOProfile(profile: ClassPSOProfile, schemaVersion: 2 | 3 = 3): ClassPSOProfile {
  const defaults = getDefaultPSOProfile(schemaVersion);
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
    if (schemaVersion === 3 && cls !== 'knight') {
      migrated[cls].w_assistance = clampPreference(current.w_assistance ?? fallback.w_assistance);
    }
  }
  migrated.schemaVersion = schemaVersion;
  return migrated;
}

function clampPreference(value: number | undefined): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value! : 0.5));
}
