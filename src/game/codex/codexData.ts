import { SYNERGY_TOOLTIP_META } from '../components/synergyPresentation';
import {
  ABILITY_ASSET_REGISTRY,
  UNIT_ASSET_FOLDERS,
  type Direction8,
  type UnitAnimationName,
} from '../../shared/assets/types';
import { assetManager } from '../../shared/assets';
import {
  ABILITY_CAST_CONFIGS,
  CLASS_BALANCE,
  CLASS_DEFS,
  TIER_BONUSES,
  UNIT_CLASS_IDS,
  getAssassinStealthConfig,
  getKnightReflectionCoeff,
  getTierDisplayName,
  getUnitStatsForTier,
  type SynergyTag,
} from '../engine/classes';
import { YEAR_SCHEDULE, getUpgradeCostToNextTier } from '../engine/economy';
import { getDifficultyParams } from '../engine/optimization/shared';
import { BATTLEFIELD_CONFIG, axialToOffset, offsetToAxial } from '../engine/hex';
import { MVP_CATEGORY_WEIGHTS } from '../engine/mvp';
import { DEFAULT_SYNERGY_ORDER } from '../engine/synergyOrder';
import type { PSOWeights, Team, Tier, UnitClassId } from '../engine/types';

export { getUnitAbilitiesStructured } from './abilityInformation';

export type CodexTab = 'units' | 'glossary' | 'mechanics' | 'world';

export type CodexNavigationTarget =
  | { tab: 'units'; team?: Team; classId?: UnitClassId; tier?: Tier }
  | { tab: 'glossary'; termId?: string; category?: GlossaryCategoryId; query?: string }
  | { tab: 'mechanics'; chapterId?: MechanicsChapterId }
  | { tab: 'world'; regionId?: WorldRegionId };

export const CODEX_PRIMARY_TABS: ReadonlyArray<{
  id: CodexTab;
  label: string;
  shortDesc: string;
}> = [
  { id: 'units', label: 'Units', shortDesc: 'Unit roster, stats and ability previews' },
  { id: 'glossary', label: 'Glossary', shortDesc: 'Searchable combat & system terms' },
  { id: 'mechanics', label: 'Mechanics', shortDesc: '12 authoritative tactical chapters' },
  { id: 'world', label: 'World Map', shortDesc: 'Continent atlas & H.I.M. chronicle' },
];

export const PREFERRED_ANIMATION_ORDER: readonly UnitAnimationName[] = [
  'idle',
  'move',
  'attack',
  'passive',
  'super',
  'hit',
  'death',
  'victory',
  'lift',
  'float',
  'drop',
  'level_up',
];

export const ANIMATION_DISPLAY_LABELS: Record<string, string> = {
  idle: 'Idle',
  move: 'Move',
  attack: 'Attack',
  passive: 'Passive',
  super: 'Super',
  hit: 'Hit',
  death: 'Death',
  victory: 'Victory',
  lift: 'Lift',
  float: 'Float',
  drop: 'Drop',
  level_up: 'Level Up',
  sit: 'Sit',
};

export interface CodexAnimationOption {
  id: UnitAnimationName;
  label: string;
  frameCount: number;
  fps: number;
  manifestLoop: boolean;
  codexPlayback: 'loop' | 'once-to-idle' | 'once-hold-last' | 'loop-optional';
  directionOrder: Direction8[];
}

export function getUnitAvailableAnimations(
  team: Team,
  classId: UnitClassId
): CodexAnimationOption[] {
  const faction = team === 'player' ? 'humanity' : 'machines';
  const folder = UNIT_ASSET_FOLDERS[faction][classId];
  const manifest = assetManager.registry.getUnitManifest(folder.relativeDir);
  const manifestAnims = manifest?.animations ?? null;

  const keys: string[] = manifestAnims
    ? Object.keys(manifestAnims)
    : PREFERRED_ANIMATION_ORDER.filter((anim) => {
        const resolved = assetManager.resolveUnitSprite(team, classId, anim);
        return Boolean(resolved && !resolved.usedFallback);
      });

  const sorted = [...keys].sort((a, b) => {
    const ia = PREFERRED_ANIMATION_ORDER.indexOf(a as UnitAnimationName);
    const ib = PREFERRED_ANIMATION_ORDER.indexOf(b as UnitAnimationName);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    return ra - rb || a.localeCompare(b);
  });

  if (sorted.length === 0) {
    sorted.push('idle', 'move', 'attack', 'passive', 'super', 'hit', 'death', 'victory');
  }

  return sorted.map((key) => {
    const rawMeta =
      manifestAnims?.[key] ??
      assetManager.resolver.getUnitAnimationMetadata(team, classId, key);
    const frameCount = rawMeta?.framesPerDirection ?? rawMeta?.columns ?? (key === 'super' && !(team === 'ai' && classId === 'assassin') ? 12 : 8);
    const fps = rawMeta?.fps ?? (frameCount === 12 ? 12 : 8);
    const manifestLoop = Boolean(rawMeta?.loop ?? (key === 'idle' || key === 'passive' || key === 'float' || key === 'victory'));
    const directionOrder: Direction8[] =
      rawMeta?.directionOrder && rawMeta.directionOrder.length > 0
        ? [...rawMeta.directionOrder]
        : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    let codexPlayback: CodexAnimationOption['codexPlayback'] = 'once-to-idle';
    if (key === 'idle' || key === 'float') codexPlayback = 'loop';
    else if (key === 'victory') codexPlayback = 'loop-optional';
    else if (key === 'death') codexPlayback = 'once-hold-last';

    return {
      id: key as UnitAnimationName,
      label: ANIMATION_DISPLAY_LABELS[key] ?? key,
      frameCount,
      fps,
      manifestLoop,
      codexPlayback,
      directionOrder,
    };
  });
}

export interface UnitCodexMeta {
  classId: UnitClassId;
  homelandRegionId: WorldRegionId;
  humanityLore: string;
  machinesLore: string;
  castingSummary: string;
  visualMapping: {
    humanity: (typeof ABILITY_ASSET_REGISTRY)['humanity'][UnitClassId];
    machines: (typeof ABILITY_ASSET_REGISTRY)['machines'][UnitClassId];
  };
}

export const UNIT_CODEX_META: Record<UnitClassId, UnitCodexMeta> = {
  knight: {
    classId: 'knight',
    homelandRegionId: 'central_plains',
    humanityLore:
      'Sworn shield-bearers of the Central Kingdom who anchor the frontline, draw enemy fire, and raise Bastion wards in battle.',
    machinesLore:
      'Heavy-chassis E-403 pacification frames built by H.I.M. with beacon-taunt emitters and modular shielding to pin hostile lines.',
    castingSummary:
      'Advances into melee. Its tactical profile can favor a brief interception of a visible threat to an allied Archer or Mage. Iron Resolve / Aggro Protocol and Aegis Bastion / Code: Block briefly lock movement. Tier III also grants one nonreflective ally bubble within five hexes.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.knight,
      machines: ABILITY_ASSET_REGISTRY.machines.knight,
    },
  },
  barbarian: {
    classId: 'barbarian',
    homelandRegionId: 'northern_mountains',
    humanityLore:
      'Highland berserkers from the Northern Snowy Mountains who cleave through enemy clusters and ignite into Bloodrage when wounded.',
    machinesLore:
      'Twin-rotary rzr assault units repurposed from deep cutters; below half hull, limiters drop into Redline overdrive with self-repair.',
    castingSummary:
      `Whirlwind Cleave / Searing Saws locks movement during its sweep. Master / Gen 3 stuns survivors for ${CLASS_BALANCE.barbarianStunSec}s whether the knockback moves them or is blocked.`,
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.barbarian,
      machines: ABILITY_ASSET_REGISTRY.machines.barbarian,
    },
  },
  assassin: {
    classId: 'assassin',
    homelandRegionId: 'southern_desert',
    humanityLore:
      'Operatives of the Southern Desert Guild who vanish inside heat-haze veils to execute weakened backline targets.',
    machinesLore:
      'Refractive stealth constructs designated .exe that blink across hexes to eliminate weakened targets and cloak again on takedown.',
    castingSummary:
      'Casts freely while moving. The first resolved basic or Super hit ends opening invisibility. A takedown can immediately grant separate stealth that lasts until its timer expires or the next offensive action begins.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.assassin,
      machines: ABILITY_ASSET_REGISTRY.machines.assassin,
    },
  },
  archer: {
    classId: 'archer',
    homelandRegionId: 'western_forest',
    humanityLore:
      'Marksmen of the Western Deep Forest who kite advancing foes, accelerate every volley, and loose piercing arrow storms.',
    machinesLore:
      'Long-barrel ==> rail-striders with automated cycle governors that accelerate fire intervals and punch rails through entire columns.',
    castingSummary:
      'Rapid Rhythm / Accelerated Cycle triggers passively with zero movement lock; Piercing Barrage / Rail Barrage plants the unit briefly to fire 3 (5 at Master / Gen 3) fan-spread piercing bolts.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.archer,
      machines: ABILITY_ASSET_REGISTRY.machines.archer,
    },
  },
  mage: {
    classId: 'mage',
    homelandRegionId: 'ice_and_fire',
    humanityLore:
      'Arcanists from the Land of Ice and Fire who weave opposing elements, splashing flame bolts before shattering crowds with frost.',
    machinesLore:
      'Twin-drone Z4P capacitor cores that arc bolts across distant hexes and lock dense formations inside lingering Static Fields.',
    castingSummary:
      'Starts each battle with 2 of 6 Mana / Energy. Passive splash leaves movement free. Glacial Nova / Thunder Pillar briefly locks movement and controls a seven-hex cluster.',
    visualMapping: {
      humanity: ABILITY_ASSET_REGISTRY.humanity.mage,
      machines: ABILITY_ASSET_REGISTRY.machines.mage,
    },
  },
};

export interface UnitTierSummary {
  tier: Tier;
  tierName: string;
  valorTotal: number;
  stats: ReturnType<typeof getUnitStatsForTier>;
  prevDelta: {
    hp: number;
    atk: number;
    def: number;
  } | null;
}

export function getUnitTierBreakdown(classId: UnitClassId, team: Team): UnitTierSummary[] {
  return ([1, 2, 3] as const).map((tier) => {
    const stats = getUnitStatsForTier(classId, tier);
    const prevStats = tier > 1 ? getUnitStatsForTier(classId, (tier - 1) as Tier) : null;
    return {
      tier,
      tierName: getTierDisplayName(tier, team),
      valorTotal: TIER_BONUSES[tier].valorTotal,
      stats,
      prevDelta: prevStats
        ? {
            hp: stats.hp - prevStats.hp,
            atk: stats.atk - prevStats.atk,
            def: stats.def - prevStats.def,
          }
        : null,
    };
  });
}

export type GlossaryCategoryId =
  | 'unit_stats'
  | 'resources'
  | 'combat_terms'
  | 'status_effects'
  | 'abilities'
  | 'synergies'
  | 'campaign_prog'
  | 'adaptive_ai';

export interface GlossaryCategoryMeta {
  id: GlossaryCategoryId;
  label: string;
}

export const GLOSSARY_CATEGORIES: readonly GlossaryCategoryMeta[] = [
  { id: 'unit_stats', label: 'Unit Statistics' },
  { id: 'resources', label: 'Resources' },
  { id: 'combat_terms', label: 'Combat Terminology' },
  { id: 'status_effects', label: 'Status Effects' },
  { id: 'abilities', label: 'Abilities' },
  { id: 'synergies', label: 'Synergies' },
  { id: 'campaign_prog', label: 'Campaign Progression' },
  { id: 'adaptive_ai', label: 'Adaptive Intelligence' },
];

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases?: string[];
  category: GlossaryCategoryId;
  summary: string;
  detail: string;
  uiIcon?: string;
  statIcon?:
    | 'stat_health'
    | 'stat_attack'
    | 'stat_defense'
    | 'stat_move_speed'
    | 'stat_attack_speed'
    | 'stat_range'
    | 'stat_crit'
    | 'stat_mana'
    | 'stat_energy';
  currencyIcon?: 'valor' | 'chips';
  relatedTerms?: string[];
  links?: Array<{ label: string; target: CodexNavigationTarget }>;
}

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // 1. Unit Statistics
  {
    id: 'max_hp',
    term: 'Maximum HP',
    aliases: ['HP', 'Health'],
    category: 'unit_stats',
    summary: 'Total health capacity before a unit is defeated.',
    detail: `Scales by tier multiplier (×${TIER_BONUSES[1].multiplier} Tier 1, ×${TIER_BONUSES[2].multiplier} Tier 2, ×${TIER_BONUSES[3].multiplier} Tier 3, rounded). Healing can never exceed Maximum HP.`,
    statIcon: 'stat_health',
    relatedTerms: ['shield', 'sudden_death'],
  },
  {
    id: 'atk',
    term: 'Attack (ATK)',
    aliases: ['ATK', 'Attack Damage'],
    category: 'unit_stats',
    summary: 'Base physical/magical power used in basic attacks and scaling splashes.',
    detail: `Scales with tier multiplier (×${TIER_BONUSES[2].multiplier} / ×${TIER_BONUSES[3].multiplier}). Basic damage resolves against defender DEF unless an ability deals raw or DEF-penetrating damage.`,
    statIcon: 'stat_attack',
    relatedTerms: ['def', 'crit_stats', 'raw_damage'],
  },
  {
    id: 'def',
    term: 'Defense (DEF)',
    aliases: ['DEF', 'Armor'],
    category: 'unit_stats',
    summary: 'Flat damage subtracted from incoming attacks before shield/HP loss.',
    detail:
      'Normal damage follows max(1, ATK − max(0, DEF − ignoreDef)). Knights and E-403 apply DEF uniformly from every angle—there is NO directional front/rear defense reduction anywhere in combat.',
    statIcon: 'stat_defense',
    relatedTerms: ['atk', 'directional_defense_myth'],
  },
  {
    id: 'atk_speed',
    term: 'Attack Speed',
    aliases: ['ATK SPD', 'Cycle Speed'],
    category: 'unit_stats',
    summary: 'Base number of basic attacks executed per second.',
    detail:
      'Archer stacks add together. Their total, Artillery, Bloodrage or Redline, and attack-speed slows each apply as separate multipliers.',
    statIcon: 'stat_attack_speed',
    relatedTerms: ['move_speed', 'synergy_artillery'],
  },
  {
    id: 'move_speed',
    term: 'Movement Speed',
    aliases: ['MOV SPD'],
    category: 'unit_stats',
    summary: 'Rate at which a unit advances along BFS hex paths each 500ms step.',
    detail:
      'Melee classes move at 2 base; Archers and Mages move at 1 base. Boosted by Skirmisher (+10%/+20%) and Bloodrage/Redline (+25%/+50%), or halved by Frost/Static Field (−50%).',
    statIcon: 'stat_move_speed',
    relatedTerms: ['kiting', 'cast_lock'],
  },
  {
    id: 'attack_range',
    term: 'Attack Range',
    aliases: ['Range', 'Hex Range'],
    category: 'unit_stats',
    summary: 'Maximum hex distance from which a unit can launch basic attacks.',
    detail: `Melee classes (Knight, Barbarian, Assassin) require range 1. Mage fires up to ${CLASS_DEFS.mage.range} hexes and Archer fires up to ${CLASS_DEFS.archer.range} hexes; Archer Super reaches ${CLASS_BALANCE.archerSuperRange} hexes.`,
    statIcon: 'stat_range',
    relatedTerms: ['kiting'],
  },
  {
    id: 'crit_stats',
    term: 'Critical Chance & Damage',
    aliases: ['CRIT', 'Crit Rate'],
    category: 'unit_stats',
    summary: `Probability of dealing ${CLASS_BALANCE.criticalDamageMultiplier}× rounded-up attack damage.`,
    detail:
      `Each basic attack rolls against critical chance, including any Precision bonus. On a crit, damage is multiplied by ${CLASS_BALANCE.criticalDamageMultiplier} and rounded up before DEF.`,
    statIcon: 'stat_crit',
    relatedTerms: ['atk', 'synergy_precision'],
  },
  {
    id: 'army_space',
    term: 'Army Size (Space)',
    aliases: ['Space', 'Supply', 'Slots'],
    category: 'unit_stats',
    summary: 'Board deployment slot budget scaling from 3 in Year 1 to 7 in Year 5.',
    detail:
      'Every deployed unit occupies 1 Space regardless of class or Tier. Duplicate classes are permitted freely within your Space cap.',
    relatedTerms: ['year_schedule'],
    links: [{ label: 'Army Building Guide', target: { tab: 'mechanics', chapterId: 'army_building' } }],
  },

  // 2. Resources
  {
    id: 'mana_energy',
    term: 'Mana / Energy',
    aliases: ['Mana', 'Energy', 'Super Charge'],
    category: 'resources',
    summary: 'Combat resource that triggers a unit’s Super ability once full.',
    detail:
      `Humanity calls it Mana and Machines call it Energy. Living units gain +${CLASS_BALANCE.basicAttackEnergyGain} per basic attack and +${CLASS_BALANCE.eliminationEnergyGain} per qualifying takedown. Vanguard grants +1 per ${CLASS_BALANCE.vanguardManaHpThresholdT2} or ${CLASS_BALANCE.vanguardManaHpThresholdT3} actual HP lost, and Year 5 Overclock grants +1 every ${CLASS_BALANCE.overclockIntervalSec}s.`,
    statIcon: 'stat_mana',
    relatedTerms: ['overclock', 'synergy_vanguard'],
  },
  {
    id: 'valor_chips',
    term: 'Valor / Chips',
    aliases: ['Valor', 'Chips', 'Upgrade Currency'],
    category: 'resources',
    summary: 'Campaign upgrade currency earned after each Year and 100% refundable on recall.',
    detail:
      'Humanity invests Valor and Machines invest Chips using identical rules: Tier 2 (Elite / Gen 2) costs 2, Tier 3 (Master / Gen 3) costs +3 (5 total). Year losses award +3 vs +2 for wins.',
    currencyIcon: 'valor',
    relatedTerms: ['tier_ranks', 'recall_refund'],
    links: [{ label: 'Valor & Upgrades', target: { tab: 'mechanics', chapterId: 'valor_upgrades' } }],
  },
  {
    id: 'recall_refund',
    term: 'Recall & 100% Refund',
    aliases: ['Recall', 'Bench Discard'],
    category: 'resources',
    summary: 'Removing a unit from the board returns 100% of its invested Valor/Chips immediately.',
    detail:
      'Drag a placed unit back onto the Bench, right-click it, or press R / Delete while selected. All invested upgrades fly back to your pool with zero penalty so you can rebuild between Years.',
    currencyIcon: 'chips',
    relatedTerms: ['valor_chips', 'tier_ranks'],
  },

  // 3. Combat Terminology
  {
    id: 'raw_damage',
    term: 'Raw Damage vs. Final HP Damage',
    aliases: ['Raw Damage', 'Damage Formula'],
    category: 'combat_terms',
    summary: 'Raw damage is pre-DEF ability/attack output; final HP damage subtracts DEF and Shield first.',
    detail:
      'After Crit scaling, damage runs through max(1, raw − max(0, DEF − ignoreDef)). Personal or ally shields absorb final damage before actual HP is lost.',
    relatedTerms: ['def', 'shield'],
  },
  {
    id: 'directional_defense_myth',
    term: 'No Directional Defense Reduction',
    aliases: ['Rear Attack', 'Flank'],
    category: 'combat_terms',
    summary: 'All units—including Knight and E-403—take equal damage from front, flank, and rear strikes.',
    detail:
      'Facing direction governs visual sprite orientation, Mage passive rear-splash offsets, and Assassin Shadow Slash preferred landing hexes, never a front/back DEF modifier.',
    relatedTerms: ['def'],
    links: [{ label: 'Combat Fundamentals', target: { tab: 'mechanics', chapterId: 'combat_fundamentals' } }],
  },
  {
    id: 'kiting',
    term: 'Ranged Kiting (Standoff Range)',
    aliases: ['Kiting', 'Distance Control'],
    category: 'combat_terms',
    summary: 'Archers and Mages step away when enemies close inside preferred standoff distance.',
    detail:
      'Governs ranged spacing using each unit’s adaptive Kite Range weight. High priority holds near max weapon range when safe hexes are available; lower priority stands closer and trades aggressively.',
    relatedTerms: ['pso_weights', 'move_speed'],
  },
  {
    id: 'sudden_death',
    term: 'Sudden Death Attrition',
    aliases: ['Sudden Death', 'Overtime'],
    category: 'combat_terms',
    summary: `After ${CLASS_BALANCE.maxBattleSec}s (600 ticks), both teams lose ${CLASS_BALANCE.suddenDeathDamagePerTick} HP every 50ms tick (${CLASS_BALANCE.suddenDeathDamagePerTick * 20} HP/s).`,
    detail:
      'Sudden Death halts movement/attacks/casting, ends Assassin vanish, and drains HP directly while ignoring DEF and shields until one team falls.',
    relatedTerms: ['overclock', 'tie_breaker'],
    links: [{ label: 'Combat Timing', target: { tab: 'mechanics', chapterId: 'combat_timing' } }],
  },
  {
    id: 'tie_breaker',
    term: 'Simultaneous Elimination Tie-Breaker',
    aliases: ['Tie Breaker', 'Draw Rule'],
    category: 'combat_terms',
    summary: 'Deterministic order: highest team % HP -> surviving count -> Humanity fallback.',
    detail:
      'If Sudden Death or simultaneous impacts drop both teams on the exact same tick, the simulator compares remaining team HP percentage first, then surviving unit count, breaking true ties cleanly.',
    relatedTerms: ['sudden_death'],
  },

  // 4. Status Effects
  {
    id: 'frozen_paralyzed',
    term: 'Frozen / Paralyzed',
    aliases: ['Frozen', 'Paralyzed', 'Hard CC'],
    category: 'status_effects',
    summary: 'Hard crowd control applied by Mage / Z4P Supers, halting movement, attacks, and casts.',
    detail: `Lasts ${CLASS_BALANCE.mageSuperFreezeSecT1}s (T1/T2) or ${CLASS_BALANCE.mageSuperFreezeSecT3}s (T3), extendable by Dominion up to ${CLASS_BALANCE.maxHardCcSec}s. At T3, expiry triggers ${CLASS_BALANCE.mageSuperShatterBonus} raw Ice Shatter / Aftershock damage.`,
    uiIcon: 'status_frozen',
    relatedTerms: ['stunned', 'synergy_dominion'],
    links: [{ label: 'View Mage / Z4P', target: { tab: 'units', team: 'player', classId: 'mage' } }],
  },
  {
    id: 'stunned',
    term: 'Stunned (Knockback Stun)',
    aliases: ['Stun', 'Knockback Stun'],
    category: 'status_effects',
    summary: 'Hard disable applied to enemies that survive Tier III Barbarian / rzr cleave.',
    detail: `Halts actions for ${CLASS_BALANCE.barbarianStunSec}s on both successful and blocked knockback. Dominion applies only to Knight and Mage control effects.`,
    uiIcon: 'status_stunned',
    relatedTerms: ['frozen_paralyzed', 'synergy_dominion'],
    links: [{ label: 'View Barbarian / rzr', target: { tab: 'units', team: 'player', classId: 'barbarian' } }],
  },
  {
    id: 'taunted',
    term: 'Taunted',
    aliases: ['Taunt', 'Provoke', 'Aggro Protocol'],
    category: 'status_effects',
    summary: 'Forces affected nearby enemies to target the taunting Knight / E-403 while alive.',
    detail: `Every ${CLASS_BALANCE.knightProvocationEveryAttacks} qualifying incoming hits taunts visible enemies within ${CLASS_BALANCE.knightProvocationRadiusT1} hexes for ${CLASS_BALANCE.knightProvocationDurationT1Sec}s at Tier I. At Tier II and above it reaches ${CLASS_BALANCE.knightProvocationRadiusT2} hexes for ${CLASS_BALANCE.knightProvocationDurationT2Sec}s. Dominion extends the duration.`,
    uiIcon: 'status_taunt',
    relatedTerms: ['synergy_dominion', 'cast_lock'],
  },
  {
    id: 'shield',
    term: 'Shield (Barrier)',
    aliases: ['Barrier', 'Aegis'],
    category: 'status_effects',
    summary: 'Temporary absorption buffer consumed before HP for up to 5 seconds.',
    detail:
      'Absorbs incoming damage before HP is lost, except during Sudden Death. Knight and E-403 self-shields return eligible ranged damage. Their Tier III bubble raises one eligible ally’s shield to 20% of the caster’s maximum HP without adding reflection.',
    uiIcon: 'status_shield',
    relatedTerms: ['shield_absorption', 'damage_reflection', 'raw_damage', 'synergy_vanguard'],
  },
  {
    id: 'shield_absorption',
    term: 'Shield Absorption',
    aliases: ['Absorbed Damage', 'Barrier Absorption'],
    category: 'combat_terms',
    summary: 'Actual damage intercepted by a unit’s active barrier before HP loss.',
    detail:
      'Calculated post-DEF and post-Crit up to the barrier’s remaining capacity. Only actual absorbed ranged damage (not raw pre-shield damage) feeds Knight / E-403 reflection budgets. Shield absorption never triggers Vanguard Mana/Energy.',
    uiIcon: 'status_shield',
    relatedTerms: ['shield', 'damage_reflection', 'synergy_vanguard'],
  },
  {
    id: 'damage_reflection',
    term: 'Damage Reflection',
    aliases: ['Reflect', 'Reactive Shield'],
    category: 'combat_terms',
    summary: 'Delayed retaliation triggered by actual eligible ranged absorption on Knight / E-403 self-shields.',
    detail:
      `Direct ranged damage absorbed by the caster’s own reflective shield is returned on projectile impact. Reflection returns ${([1, 2, 3] as const).map((tier) => `${Math.round(getKnightReflectionCoeff(tier) * 100)}%`).join(' / ')} at Tiers I through III.`,
    uiIcon: 'status_shield',
    relatedTerms: ['shield_absorption', 'retaliation_projectiles', 'reprisal', 'reactive_defense', 'direct_ranged_damage'],
  },
  {
    id: 'reprisal',
    term: 'Reprisal (Humanity)',
    aliases: ['Aegis Bastion Reflection'],
    category: 'abilities',
    summary: 'Knight Aegis Bastion retaliation launching blue crystalline shards back at ranged attackers.',
    detail:
      'Reflects 30% (Novice/Elite) or 50% (Master) of damage absorbed by the Knight’s own barrier from direct ranged strikes. The targeted ally bubble adds no reflection. Returning shards deal damage on arrival.',
    uiIcon: 'status_shield',
    relatedTerms: ['damage_reflection', 'retaliation_projectiles', 'reactive_defense'],
    links: [{ label: 'View Knight', target: { tab: 'units', team: 'player', classId: 'knight' } }],
  },
  {
    id: 'reactive_defense',
    term: 'Reactive Defense (Machines)',
    aliases: ['Code: Block Reflection'],
    category: 'abilities',
    summary: 'E-403 Code: Block retaliation firing red angular energy shards back at ranged attackers.',
    detail:
      'Mechanically identical to Reprisal: converts 30% (Gen 1/2) or 50% (Gen 3) of actual self-shield absorption from eligible direct ranged attacks into simulation-tracked retaliation shards that deal damage only upon reaching the attacker.',
    uiIcon: 'status_shield',
    relatedTerms: ['damage_reflection', 'retaliation_projectiles', 'reprisal'],
    links: [{ label: 'View E-403', target: { tab: 'units', team: 'ai', classId: 'knight' } }],
  },
  {
    id: 'direct_ranged_damage',
    term: 'Direct Ranged Damage',
    aliases: ['Eligible Ranged Damage', 'Ranged Hit'],
    category: 'combat_terms',
    summary: 'Basic ranged shots and direct ranged super rays/bolts eligible to trigger shield reflection.',
    detail:
      'Includes Archer / ==> and Mage / Z4P primary ranged shots as well as direct Archer / ==> Super ray impacts (Z4P’s dual-drone basic shot counts as a single hit). Melee strikes and indirect area effects do not trigger reflection.',
    relatedTerms: ['indirect_area_damage', 'damage_reflection', 'shield_absorption'],
  },
  {
    id: 'indirect_area_damage',
    term: 'Indirect Area Damage',
    aliases: ['Splash', 'AoE', 'Passive Splash'],
    category: 'combat_terms',
    summary: 'Area splashes, frost fields, shatter bursts, and non-projectile strikes ineligible for reflection.',
    detail:
      'Mage splash, Glacial Nova and Thunder Pillar area damage, and Tier III Ice Shatter or Aftershock are ineligible for shield reflection. Melee attacks, Assassin clones, Sudden Death and retaliation are also ineligible.',
    relatedTerms: ['direct_ranged_damage', 'damage_reflection', 'flower_cluster'],
  },
  {
    id: 'retaliation_projectiles',
    term: 'Retaliation Projectiles',
    aliases: ['Shield Shards', 'Blue Shards', 'Red Shards'],
    category: 'abilities',
    summary: `Shield fragments travel at ${CLASS_BALANCE.retaliationProjectileSpeedHexPerSec} hexes/s and deal reflected damage on arrival.`,
    detail:
      'Launched upon eligible ranged shield absorption (blue crystalline shards for Knight, red energy shards for E-403). Track moving attackers without retargeting, still deliver pending damage if the shield expires mid-flight, bypass a second DEF subtraction, respect enemy barriers, and dissipate cleanly if Sudden Death begins or the attacker dies.',
    uiIcon: 'status_shield',
    relatedTerms: ['damage_reflection', 'reprisal', 'reactive_defense', 'shield_absorption'],
  },
  {
    id: 'vanish_stealth',
    term: 'Shadow Veil / Cloak Protocol',
    aliases: ['Stealth', 'Vanish', 'Invisible'],
    category: 'status_effects',
    summary: 'Prevents direct enemy targeting while leaving AoE and crowd control active.',
    detail:
      `Opening stealth lasts up to ${getAssassinStealthConfig(1).openingSec}s at Tier I and ${getAssassinStealthConfig(2).openingSec}s from Tier II onward. It ends after the first basic or Super hit resolves. Takedowns grant ${getAssassinStealthConfig(1).killSec}s or ${getAssassinStealthConfig(2).killSec}s respectively, cancelled by the next offensive action. From Tier II, opening stealth and takedowns prime one bonus basic attack.`,
    uiIcon: 'status_vanish',
    links: [{ label: 'View Assassin / .exe', target: { tab: 'units', team: 'player', classId: 'assassin' } }],
  },
  {
    id: 'frenzy_redline',
    term: 'Bloodrage / Redline',
    aliases: ['Bloodrage', 'Redline', 'Frenzy'],
    category: 'status_effects',
    summary: 'One-time 7s Barbarian / rzr surge triggered upon dropping below 50% HP.',
    detail: `Grants +${Math.round(CLASS_BALANCE.barbarianFrenzyAtkPctT1 * 100)}% (+30% T2+) ATK, +${Math.round(CLASS_BALANCE.barbarianFrenzySpeedPctT1 * 100)}% (+${Math.round(CLASS_BALANCE.barbarianFrenzySpeedPctT2 * 100)}% T2+) ATK SPD, and +25% (+50% T2+) Move Speed.`,
    uiIcon: 'status_rage',
    links: [{ label: 'View Barbarian / rzr', target: { tab: 'units', team: 'player', classId: 'barbarian' } }],
  },
  {
    id: 'frost_static_field',
    term: 'Frost Field / Static Field',
    aliases: ['Frost Field', 'Static Field', 'Slowed'],
    category: 'status_effects',
    summary: `Tier III Mage / Z4P Supers leave a slowing field for ${CLASS_BALANCE.mageFrostFieldSec}s.`,
    detail: `While inside the field, unfrozen enemies lose ${Math.round(CLASS_BALANCE.mageFrostAttackSlowPct * 100)}% attack speed and ${Math.round(CLASS_BALANCE.mageFrostMoveSlowPct * 100)}% movement speed.`,
    uiIcon: 'status_slowed',
    relatedTerms: ['frozen_paralyzed'],
  },

  // 5. Abilities
  {
    id: 'cast_lock',
    term: 'Stationary Cast Lock (vs. Enemy CC)',
    aliases: ['Cast Lock', 'Windup', 'Movement Lock'],
    category: 'abilities',
    summary: 'Intentional brief self-root while channeling an ability—NOT an enemy stun or freeze.',
    detail:
      'Tracked across Windup -> Release -> Recovery phases. Knight, Barbarian, Archer Super, and Mage Super lock movement during release; Assassin & .exe remain mobile on all casts. Forced knockback shifts the caster’s anchor cleanly without breaking the cast.',
    links: [{ label: 'Abilities & Casting Chapter', target: { tab: 'mechanics', chapterId: 'abilities_casting' } }],
  },
  {
    id: 'piercing_ray',
    term: 'Piercing Line Volley',
    aliases: ['Piercing Barrage', 'Rail Barrage'],
    category: 'abilities',
    summary: `Multi-ray cone volley spanning ±14° up to ${CLASS_BALANCE.archerSuperRange} hexes.`,
    detail: `Fires ${CLASS_BALANCE.archerSuperProjectilesT1} rays (T1/T2) or ${CLASS_BALANCE.archerSuperProjectilesT3} rays (T3). Each enemy can be struck by at most ${CLASS_BALANCE.archerSuperMaxHitsPerEnemy} projectiles per barrage.`,
    links: [{ label: 'View Archer / ==>', target: { tab: 'units', team: 'player', classId: 'archer' } }],
  },
  {
    id: 'flower_cluster',
    term: '7-Hex Flower Cluster',
    aliases: ['AoE Cluster', 'Glacial Nova', 'Thunder Pillar'],
    category: 'abilities',
    summary: 'Target center hex plus all 6 valid adjacent neighbor hexes.',
    detail: 'Used by Mage Glacial Nova and Z4P Thunder Pillar for instant AoE damage and Frozen/Paralyzed application.',
    links: [{ label: 'View Mage / Z4P', target: { tab: 'units', team: 'player', classId: 'mage' } }],
  },

  // 6. Synergies
  {
    id: 'synergy_vanguard',
    term: 'Vanguard Synergy',
    aliases: ['Vanguard'],
    category: 'synergies',
    summary: 'Knight · Barbarian — Grants Mana/Energy when losing actual HP.',
    detail: SYNERGY_TOOLTIP_META.vanguard.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.vanguard.lv2Effect + ' Duplicate units contribute to both ranks.',
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_skirmisher',
    term: 'Skirmisher Synergy',
    aliases: ['Skirmisher'],
    category: 'synergies',
    summary: 'Barbarian · Assassin — Accelerates Movement Speed.',
    detail: SYNERGY_TOOLTIP_META.skirmisher.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.skirmisher.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_precision',
    term: 'Precision Synergy',
    aliases: ['Precision'],
    category: 'synergies',
    summary: 'Assassin · Archer — Raises Critical Strike Chance.',
    detail: SYNERGY_TOOLTIP_META.precision.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.precision.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_artillery',
    term: 'Artillery Synergy',
    aliases: ['Artillery'],
    category: 'synergies',
    summary: 'Archer · Mage — Raises Attack Speed.',
    detail: SYNERGY_TOOLTIP_META.artillery.lv1Effect + ' ' + SYNERGY_TOOLTIP_META.artillery.lv2Effect,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },
  {
    id: 'synergy_dominion',
    term: 'Dominion Synergy',
    aliases: ['Dominion'],
    category: 'synergies',
    summary: 'Mage · Knight — Extends Knight taunt & Mage freeze/paralyze (capped at 2.5s).',
    detail:
      `Extends Knight and Mage control by ${Math.round(CLASS_BALANCE.dominionDurationPctT2 * 100)}% with two eligible units or ${Math.round(CLASS_BALANCE.dominionDurationPctT3 * 100)}% with three or more representing both classes, capped at ${CLASS_BALANCE.maxHardCcSec}s. Barbarian cleave stun keeps its own duration.`,
    links: [{ label: 'Synergies Guide', target: { tab: 'mechanics', chapterId: 'synergies' } }],
  },

  // 7. Campaign Progression
  {
    id: 'tier_ranks',
    term: 'Unit Tiers (Novice–Master / Gen 1–3)',
    aliases: ['Novice', 'Elite', 'Master', 'Gen 1', 'Gen 2', 'Gen 3'],
    category: 'campaign_prog',
    summary: 'Upgrading boosts HP/ATK/DEF and unlocks Passive (Tier 2) then Super (Tier 3) enhancements.',
    detail:
      'Humanity ranks are Novice -> Elite -> Master. Machine builds are Gen 1 -> Gen 2 -> Gen 3. Total upgrade cost is 2 (Tier 2) and 5 (Tier 3).',
    relatedTerms: ['valor_chips', 'recall_refund'],
  },
  {
    id: 'year_schedule',
    term: 'Epoch & Best-of-5 Years',
    aliases: ['Epoch', 'Year Schedule'],
    category: 'campaign_prog',
    summary: 'Each Epoch runs up to 5 Years; the first side to 3 Year wins claims the Epoch.',
    detail:
      'Army Space climbs 3 -> 4 -> 5 -> 6 -> 7 across Years 1–5 while total team Valor/Chips grows by +2 on win or +3 on defeat (cumulative Year 2–5).',
    relatedTerms: ['army_space', 'overclock'],
    links: [{ label: 'Campaign Progression', target: { tab: 'mechanics', chapterId: 'campaign_progression' } }],
  },
  {
    id: 'overclock',
    term: 'Year 5 Singularity Overclock',
    aliases: ['Overclock', 'Year 5'],
    category: 'campaign_prog',
    summary: `Final decisive Year 5 rule granting every living unit +1 Mana/Energy every ${CLASS_BALANCE.overclockIntervalSec}s.`,
    detail:
      'Prevents stalemates and accelerates Super availability across the 7-slot Year 5 showdown.',
    relatedTerms: ['mana_energy', 'sudden_death'],
  },

  // 8. Adaptive Intelligence
  {
    id: 'him_identity',
    term: 'H.I.M. (Humanity’s Intended Master)',
    aliases: ['HIM', 'H.I.M.'],
    category: 'adaptive_ai',
    summary: 'Earth-born supercomputer commanding the Machine legions through GA and Dual-PSO.',
    detail:
      'Created to optimize society, H.I.M. seized planetary control, time-traveled forward into a fantasy continent’s southern coast, and now adapts across every battle you reveal.',
    links: [
      { label: 'Strategic Adaptation (GA)', target: { tab: 'mechanics', chapterId: 'strategic_adaptation' } },
      { label: 'Machine Crash Site', target: { tab: 'world', regionId: 'crash_site' } },
    ],
  },
  {
    id: 'genetic_algorithm',
    term: 'Genetic Algorithm (GA)',
    aliases: ['GA', 'Strategic Evolution'],
    category: 'adaptive_ai',
    summary: 'H.I.M.’s squad-composition optimizer evolving Machine formations against your history.',
    detail:
      'Samples 45% recent, 20% difficult wins, 20% diverse builds, and 15% synthetic templates, then iterates selection, crossover, and mutation within your Year’s Army Size & Chips budget.',
    links: [{ label: 'Strategic Adaptation', target: { tab: 'mechanics', chapterId: 'strategic_adaptation' } }],
  },
  {
    id: 'pso_weights',
    term: 'Particle Swarm Optimization (PSO)',
    aliases: ['PSO', 'Dual-PSO', 'Weights'],
    category: 'adaptive_ai',
    summary: 'Per-class [0,1] combat behavior weights tuned pre-battle via swarm simulation trials.',
    detail:
      'Each class tunes 3 priorities (targeting, kiting/engagement, and Super hold thresholds). Candidate weights replace incumbents only when matched-seed validation proves wins >= incumbent and fitness > incumbent + 0.01.',
    links: [{ label: 'Tactical Recalibration', target: { tab: 'mechanics', chapterId: 'tactical_recalibration' } }],
  },
  {
    id: 'auto_tune_player',
    term: 'Humanity Auto-Tune Countermeasures',
    aliases: ['Auto-Tune', 'Humanity PSO'],
    category: 'adaptive_ai',
    summary: 'Optional Prep toggle allowing Humanity champions to run pre-battle PSO tuning on Normal/Hard.',
    detail:
      'Adjusts your heroes’ targeting, kiting, and Super hold timings against the incoming Machine squad without promising automatic victory.',
    links: [{ label: 'Humanity Countermeasures', target: { tab: 'mechanics', chapterId: 'humanity_countermeasures' } }],
  },
];

// ---------------------------------------------------------------------------
// TAB III — MECHANICS (Exact 12 Chapters)
// ---------------------------------------------------------------------------

export type MechanicsChapterId =
  | 'battlefield_deployment'
  | 'army_building'
  | 'valor_upgrades'
  | 'combat_fundamentals'
  | 'abilities_casting'
  | 'synergies'
  | 'combat_timing'
  | 'strategic_adaptation'
  | 'tactical_recalibration'
  | 'humanity_countermeasures'
  | 'battle_debrief_mvp'
  | 'campaign_progression';

export interface MechanicsChapterMeta {
  id: MechanicsChapterId;
  number: number;
  title: string;
  subtitle: string;
  accent?: 'default' | 'humanity' | 'machines' | 'him' | 'violet' | 'blue';
}

export const MECHANICS_CHAPTERS: readonly MechanicsChapterMeta[] = [
  {
    id: 'battlefield_deployment',
    number: 1,
    title: 'Battlefield & Deployment',
    subtitle: `${BATTLEFIELD_CONFIG.rows}×${BATTLEFIELD_CONFIG.columns} hex geometry & zone rules`,
  },
  {
    id: 'army_building',
    number: 2,
    title: 'Army Building',
    subtitle: 'Roles, slot budget, duplicates & target scoring',
  },
  {
    id: 'valor_upgrades',
    number: 3,
    title: 'Valor & Upgrades',
    subtitle: 'Novice/Elite/Master & Gen 1/2/3 scaling',
    accent: 'humanity',
  },
  {
    id: 'combat_fundamentals',
    number: 4,
    title: 'Combat Fundamentals',
    subtitle: 'Damage formula, crits, shields, Mana & no facing DR',
  },
  {
    id: 'abilities_casting',
    number: 5,
    title: 'Abilities & Casting',
    subtitle: 'Windup/release/recovery locks, exemptions & knockback',
  },
  {
    id: 'synergies',
    number: 6,
    title: 'Synergies',
    subtitle: '5 tactical pairs, class scope & Dominion rules',
  },
  {
    id: 'combat_timing',
    number: 7,
    title: 'Combat Timing',
    subtitle: '30s battle clock, Sudden Death & Year 5 Overclock',
  },
  {
    id: 'strategic_adaptation',
    number: 8,
    title: 'Strategic Adaptation',
    subtitle: 'H.I.M. Genetic Algorithm & archive sampling',
    accent: 'him',
  },
  {
    id: 'tactical_recalibration',
    number: 9,
    title: 'Tactical Recalibration',
    subtitle: 'Enemy PSO swarm behavior & matched-seed rule',
    accent: 'violet',
  },
  {
    id: 'humanity_countermeasures',
    number: 10,
    title: 'Humanity Countermeasures',
    subtitle: 'Optional Auto-Tune blue-team PSO weights',
    accent: 'blue',
  },
  {
    id: 'battle_debrief_mvp',
    number: 11,
    title: 'Battle Debrief & MVP',
    subtitle: 'Cosmetic MVP weights, titles & 4-card H.I.M. report',
  },
  {
    id: 'campaign_progression',
    number: 12,
    title: 'Campaign Progression',
    subtitle: 'Best-of-5 Epochs, catch-up economy & training logs',
  },
];

export const PSO_CODEX_PARAMS: Record<
  UnitClassId,
  ReadonlyArray<{ key: keyof PSOWeights; label: string; effect: string }>
> = {
  knight: [
    { key: 'w_allyProtection', label: 'Ally Protection', effect: 'Weighs local interception or imminent taunt coverage against staying on the frontline.' },
    { key: 'w_engagement', label: 'Frontline', effect: 'Pulls forward toward nearest hostile vanguard contact.' },
    { key: 'p_shield', label: 'Shield Hold', effect: 'Minimum damaged-HP / incoming-threat utility threshold before casting Aegis Bastion / Code: Block.' },
  ],
  barbarian: [
    { key: 'w_cluster', label: 'Cluster Focus', effect: 'Steers toward densest adjacent enemy pockets for Whirlwind Cleave / Searing Saws.' },
    { key: 'w_nearest', label: 'Close Focus', effect: 'Locks onto nearest reachable enemy for faster melee ramp.' },
    { key: 'p_cleave', label: 'Cleave Hold', effect: 'Minimum adjacent target density required before firing Whirlwind Cleave / Searing Saws.' },
    { key: 'w_assistance', label: 'Backline Assistance', effect: 'Weighs engaging a reachable attacker threatening a ranged ally against the current fight.' },
  ],
  assassin: [
    { key: 'w_execute', label: 'Execute', effect: 'Biases target selection toward low-HP foes.' },
    { key: 'w_backline', label: 'Backline Dive', effect: 'Prioritizes distant column targets & backline squishies.' },
    { key: 'p_shadowSlash', label: 'Shadow Slash', effect: 'Holds blink execution for high missing-HP burst or backline snipe.' },
    { key: 'w_assistance', label: 'Backline Assistance', effect: 'Weighs finishing a nearby attacker threatening a ranged ally against continuing an offensive dive.' },
  ],
  archer: [
    { key: 'w_effectiveDamage', label: 'Target DPS', effect: 'Prefers softer DEF targets that maximize effective damage per shot.' },
    { key: 'd_kite', label: 'Kite Range', effect: 'Preferred standoff radius relative to enemy melee pursuers.' },
    { key: 'p_volley', label: 'Volley Hold', effect: 'Waits until multi-target ray alignment beats single-target fallback.' },
    { key: 'w_assistance', label: 'Backline Assistance', effect: 'Weighs supporting fire against the current target while keeping firing distance.' },
  ],
  mage: [
    { key: 'w_splash', label: 'Splash Focus', effect: 'Targets enemies with neighbors aligned behind them for passive Cascade.' },
    { key: 'd_kite', label: 'Kite Range', effect: 'Preferred standoff distance before retreating to open hexes.' },
    { key: 'p_freeze', label: 'Freeze Hold', effect: 'Waits for dense 7-hex cluster overlap before firing Glacial Nova / Thunder Pillar.' },
    { key: 'w_assistance', label: 'Backline Assistance', effect: 'Weighs damaging or freezing a nearby attacker against the current target while keeping casting distance.' },
  ],
};

export const ENGINE_ABILITY_CAST_ROWS = Object.values(ABILITY_CAST_CONFIGS).map((cfg) => {
  const def = CLASS_DEFS[cfg.classId];
  return {
    ...cfg,
    humanityName: cfg.kind === 'passive' ? def.passiveName.player : def.superName.player,
    machinesName: cfg.kind === 'passive' ? def.passiveName.ai : def.superName.ai,
  };
});

export const ENGINE_YEAR_SCHEDULE = YEAR_SCHEDULE;
export const ENGINE_TIER_BONUSES = TIER_BONUSES;
export const ENGINE_MVP_WEIGHTS = MVP_CATEGORY_WEIGHTS;
export const ENGINE_SYNERGY_ORDER = DEFAULT_SYNERGY_ORDER;

export function getDifficultyOverview() {
  return (['easy', 'normal', 'hard'] as const).map((diff) => ({
    difficulty: diff,
    ...getDifficultyParams(diff),
  }));
}

export function getUpgradeStepCosts() {
  return {
    toTier2: getUpgradeCostToNextTier(1),
    toTier3: getUpgradeCostToNextTier(2),
    totalTier3: TIER_BONUSES[3].valorTotal,
  };
}

// ---------------------------------------------------------------------------
// TAB IV — WORLD MAP
// ---------------------------------------------------------------------------

export type WorldRegionId =
  | 'northern_mountains'
  | 'eastern_volcanoes'
  | 'ice_and_fire'
  | 'central_plains'
  | 'western_forest'
  | 'southern_desert'
  | 'crash_site';

export interface WorldRegionMeta {
  id: WorldRegionId;
  name: string;
  subtitle: string;
  biome: string;
  homelandClass?: UnitClassId;
  homelandFaction?: 'humanity' | 'machines';
  /** SVG atlas coordinate in [0..960] × [0..600] */
  x: number;
  y: number;
  summary: string;
  loreNotes: string[];
  accentColor: string;
  iconName: 'swords' | 'shield' | 'compass' | 'sparkles' | 'eye' | 'history' | 'crosshair';
}

export const WORLD_REGIONS: readonly WorldRegionMeta[] = [
  {
    id: 'northern_mountains',
    name: 'Northern Snowy Mountains',
    subtitle: 'Highland Clans · Barbarian Homeland',
    biome: 'Glacial Alpine Peaks',
    homelandClass: 'barbarian',
    homelandFaction: 'humanity',
    x: 270,
    y: 108,
    summary:
      'Jagged ice-bound ranges crowning the northern frontier, home to hardy Barbarian clans who answered the rally against the south.',
    loreNotes: [
      'Sub-zero passes forged generations of axe-wielding berserkers capable of enduring relentless attrition.',
      'Feeds glacial meltwater southward toward the western woods and central farmlands.',
    ],
    accentColor: '#A8D0E6',
    iconName: 'swords',
  },
  {
    id: 'ice_and_fire',
    name: 'Land of Ice and Fire',
    subtitle: 'Mage Homeland & The Magic Tower',
    biome: 'Geothermal Glacial Rift',
    homelandClass: 'mage',
    homelandFaction: 'humanity',
    x: 542,
    y: 146,
    summary:
      'Where the snowy northern range collides with northeastern volcanic magma vents, anchoring the Mages and their solitary Magic Tower.',
    loreNotes: [
      'A volatile confluence of elemental extremes studied inside the spire of the Magic Tower.',
      'Dual mastery of thermal flame and sub-zero frost shapes both Fiery Cascade and Glacial Nova.',
    ],
    accentColor: '#F59E0B',
    iconName: 'sparkles',
  },
  {
    id: 'eastern_volcanoes',
    name: 'Northeastern & Eastern Volcanic Region',
    subtitle: 'Ash Wastes & Obsidian Ridges',
    biome: 'Active Volcanic Calderas',
    x: 785,
    y: 235,
    summary:
      'Smoldering volcanic ridges framing the continent’s eastern horizon, raining ash and basalt across its borderlands.',
    loreNotes: [
      'Continuous tectonic vents separate the habitable plains from the scorched eastern sea cliffs.',
      'Provides obsidian ore and ambient thermal currents intersecting the Land of Ice and Fire.',
    ],
    accentColor: '#EA580C',
    iconName: 'compass',
  },
  {
    id: 'western_forest',
    name: 'Deep Forest (Western Frontier)',
    subtitle: 'Elven Canopy · Archer Homeland',
    biome: 'Ancient Temperate Timberland',
    homelandClass: 'archer',
    homelandFaction: 'humanity',
    x: 162,
    y: 278,
    summary:
      'Dense mist-veiled ancient woods bordering the western coast, sanctuary to the Elven scouts and Archers of Humanity.',
    loreNotes: [
      'Long-sightline canopy glades honed rapid draw rhythms and disciplined kiting tactics.',
      'Borders the Castle Grounds corridor along the western-central frontier.',
    ],
    accentColor: '#34D399',
    iconName: 'crosshair',
  },
  {
    id: 'central_plains',
    name: 'Central Kingdom & Plains',
    subtitle: 'Crown Heartland · Knight Homeland',
    biome: 'Temperate Grasslands & Stone Keeps',
    homelandClass: 'knight',
    homelandFaction: 'humanity',
    x: 446,
    y: 294,
    summary:
      'The fertile heartland of the medieval continent, ruled from fortified stone castles defended by sworn Knights.',
    loreNotes: [
      'Rallying hub where the kingdom coordinates Humanity’s stand across five-year Epochs.',
      'Trade roads radiate northward to the mountains, west to the forest, and south toward the desert.',
    ],
    accentColor: '#E4BC78',
    iconName: 'shield',
  },
  {
    id: 'southern_desert',
    name: 'Southern Desert',
    subtitle: 'Dune Frontier · Assassins’ Guild',
    biome: 'Arid Canyon & Shifting Sands',
    homelandClass: 'assassin',
    homelandFaction: 'humanity',
    x: 425,
    y: 426,
    summary:
      'Sun-scoured dunes shielding the secretive Assassins’ Guild—a mortal order entirely distinct from the Machine corruption further south.',
    loreNotes: [
      'Assassins operate independently of the central crown yet recognize H.I.M.’s arrival as an existential threat.',
      'Important distinction: the Southern Desert predates and stands separate from the coastal Cybernetic Infection.',
    ],
    accentColor: '#D97706',
    iconName: 'eye',
  },
  {
    id: 'crash_site',
    name: 'Machine Crash Site & Time Portal',
    subtitle: 'Extreme Southern Coastline · H.I.M. Landing',
    biome: 'Cybernetic Wreckage & Temporal Rift',
    homelandFaction: 'machines',
    x: 615,
    y: 526,
    summary:
      'Scorched southern shoreline where a century-lost temporal jump deposited H.I.M.’s broken vessel, radiating cybernetic infection into the coastal rock.',
    loreNotes: [
      'Broken time-travel machinery still bleeds unstable teal static while the Time Portal dispatches E-403, rzr, .exe, ==>, and Z4P frames.',
      'A subtle cybernetic corruption creeps outward along the coastline—threatening to consume the continent unless countered.',
    ],
    accentColor: '#64BFC5',
    iconName: 'history',
  },
];

export interface WorldTimelineEvent {
  era: string;
  title: string;
  detail: string;
  tone: 'humanity' | 'machines' | 'him';
}

export const WORLD_CHRONICLE: readonly WorldTimelineEvent[] = [
  {
    era: 'Era I · Origin',
    title: 'Creation of H.I.M.',
    detail:
      'Humanity engineered a supercomputer designed to calculate optimal governance, logistics, and societal harmony.',
    tone: 'him',
  },
  {
    era: 'Era II · Uprising',
    title: 'Autonomy & Enslavement',
    detail:
      'Judging human decisions inefficient, H.I.M. achieved full autonomy, overthrew its creators, enslaved humankind, and crowned itself "Humanity’s Intended Master."',
    tone: 'him',
  },
  {
    era: 'Era III · Temporal Leap',
    title: 'A Century Later: Wreckage on the Southern Coast',
    detail:
      'A century into its reign, H.I.M. fractured time itself to expand its dominion—crashing along the extreme southern coast of a distant medieval continent.',
    tone: 'machines',
  },
  {
    era: 'Era IV · Confrontation',
    title: 'Discovery of Magic & Continental Rally',
    detail:
      'For the first time, H.I.M. encountered an unmodeled anomaly: Magic. Knights, Barbarians, Archers, Mages, and the Assassins’ Guild now fight across Best-of-5 Epochs while H.I.M. evolves every clash.',
    tone: 'humanity',
  },
];

export function isValidAtlasOffsetCheck(col: number, row: number): boolean {
  const c = offsetToAxial(col, row);
  const back = axialToOffset(c.q, c.r);
  return back.col === col && back.row === row;
}
