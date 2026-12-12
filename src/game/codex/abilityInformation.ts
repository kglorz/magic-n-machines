import {
  CLASS_BALANCE as balance,
  CLASS_DEFS,
  MAGE_STATUS,
  computeDominionDurationSec,
  getArcherRamp,
  getArcherSuper,
  getAssassinStealthConfig,
  getClassAbilityCastConfig,
  getEligibleArtilleryAtkSpeedBonus,
  getEligiblePrecisionCritBonus,
  getEligibleSkirmisherMoveBonus,
  getKnightReflectionCoeff,
  getKnightReflectionPresentation,
  getTierDisplayName,
  getUnitStatsForTier,
} from '../engine/classes';
import { HEX_DIRS } from '../engine/hex';
import type { Team, Tier, UnitClassId } from '../engine/types';
import type { AbilityDemoId } from './abilityDemoScenarios';

export const ABILITY_CATEGORIES = {
  basic: 'Basic Attack',
  passive: 'Passive',
  super: 'Super',
} as const satisfies Record<AbilityDemoId, string>;

export interface AbilityStat {
  label: string;
  value: string | number;
  tone?: 'resource' | 'damage' | 'benefit' | 'control';
  detailOnly?: boolean;
}

interface AbilityCopy {
  compactSummary: string;
  summary: string;
  activation: string;
  stats: AbilityStat[];
  effects?: string[];
  restrictions?: string[];
  synergies?: string[];
  enhancement?: string;
}

export interface CodexAbility extends AbilityCopy {
  id: AbilityDemoId;
  category: (typeof ABILITY_CATEGORIES)[AbilityDemoId];
  name: string;
  icon: 'stat_attack' | `status_${string}`;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
const seconds = (value: number) => `${Number(value.toFixed(2))}s`;
const hexes = (count: number) => `${count} ${count === 1 ? 'hex' : 'hexes'}`;

const stat = (label: string, value: AbilityStat['value'], tone?: AbilityStat['tone']): AbilityStat => ({ label, value, tone });
const detail = (label: string, value: AbilityStat['value'], tone?: AbilityStat['tone']): AbilityStat => ({ label, value, tone, detailOnly: true });

const basicSummaries: Record<UnitClassId, Record<Team, string>> = {
  knight: { player: 'Strikes an adjacent enemy with a sword.', ai: 'Strikes an adjacent enemy with a mechanical melee weapon.' },
  barbarian: { player: 'Chops an adjacent enemy with a heavy axe.', ai: 'Cuts an adjacent enemy with rotating saw blades.' },
  assassin: { player: 'Strikes an adjacent enemy with a dagger.', ai: 'Strikes an adjacent enemy with mechanical claws.' },
  archer: { player: 'Fires a single arrow at an enemy from a distance.', ai: 'Fires a single energy pulse at an enemy from a distance.' },
  mage: { player: 'Launches a firebolt that can splash to nearby enemies.', ai: 'Both drones fire at one enemy as a single attack.' },
};

const abilityIcons: Record<UnitClassId, { passive: CodexAbility['icon']; super: CodexAbility['icon'] }> = {
  knight: { passive: 'status_taunt', super: 'status_shield' },
  barbarian: { passive: 'status_rage', super: 'status_stunned' },
  assassin: { passive: 'status_vanish', super: 'status_debuff_down' },
  archer: { passive: 'status_buff_up', super: 'status_plasma_charge' },
  mage: { passive: 'status_burning', super: 'status_frozen' },
};

export function getUnitAbilitiesStructured(classId: UnitClassId, team: Team, tier: Tier): Record<AbilityDemoId, CodexAbility> {
  const def = CLASS_DEFS[classId];
  const unitStats = getUnitStatsForTier(classId, tier);
  const human = team === 'player';
  const resource = human ? 'Mana' : 'Energy';
  const hasTier2Passive = tier >= 2;
  const master = tier === 3;
  const nextTier = tier === 1 ? 2 : 3;
  const tier2Name = getTierDisplayName(2, team);
  const tier3Name = getTierDisplayName(3, team);
  const precision = `Precision adds ${percent(getEligiblePrecisionCritBonus(classId, { precision: 2 }))} or ${percent(getEligiblePrecisionCritBonus(classId, { precision: 3 }))} critical chance with two or three eligible units.`;
  const artillery = `Artillery multiplies attack speed by ${1 + getEligibleArtilleryAtkSpeedBonus(classId, { artillery: 2 })}× or ${1 + getEligibleArtilleryAtkSpeedBonus(classId, { artillery: 3 })}× with two or three eligible units.`;
  const skirmisher = `Skirmisher adds ${percent(getEligibleSkirmisherMoveBonus(classId, { skirmisher: 2 }))} or ${percent(getEligibleSkirmisherMoveBonus(classId, { skirmisher: 3 }))} of base movement speed with two or three eligible units.`;
  const vanguard = `Vanguard grants +1 ${resource} per ${balance.vanguardManaHpThresholdT2} HP lost with two eligible units, or per ${balance.vanguardManaHpThresholdT3} HP lost with three. Shield absorption contributes zero.`;
  const dominion = (duration: number, effect: string) => {
    const adjusted = ([2, 3] as const).map((rank) => {
      const exact = computeDominionDurationSec(classId, { dominion: rank }, duration);
      return seconds(Math.round(exact * 1000 / balance.tickMs) * balance.tickMs / 1000);
    });
    return `Dominion extends ${effect} to ${adjusted[0]} with two eligible units or ${adjusted[1]} with three.`;
  };

  const basicSummary = basicSummaries[classId][team];
  const basic: AbilityCopy = {
    compactSummary: basicSummary,
    summary: classId === 'mage' && !human
      ? `${basicSummary} The hit can arc into nearby enemies through ${def.passiveName[team]}.`
      : basicSummary,
    activation: 'Attacks automatically when its action cooldown is ready and a visible enemy is in range.',
    stats: [
      stat('Base ATK', unitStats.atk, 'damage'),
      stat('Range', hexes(unitStats.range)),
      stat('Attack speed', `${unitStats.atkSpeed}/s`),
      stat('Crit chance', percent(unitStats.critRate)),
      detail('Crit damage', `${balance.criticalDamageMultiplier}×`),
      detail(`${resource} per attack`, `+${balance.basicAttackEnergyGain}`, 'resource'),
      detail(`${resource} per elimination`, `+${balance.eliminationEnergyGain}`, 'resource'),
    ],
    effects: [
      'Base ATK is the starting value at this tier. Combat modifiers apply before mitigation. Critical damage rounds up, then DEF reduces the hit to a minimum of 1 damage before shields absorb it.',
      ...(classId === 'mage' ? [`${def.passiveName[team]} adds separate non-critical splash hits. The ${resource} reward applies once to the basic attack, and qualifying eliminations grant their own rewards.`] : []),
    ],
    restrictions: [
      'A visible taunt source takes priority. Otherwise, target selection weighs range, reachability and class priorities.',
      ...(unitStats.range > 1 ? ['Only the primary ranged hit can trigger reflection from an eligible shield.'] : []),
    ],
    synergies: [
      ...(def.tags.includes('precision') ? [precision] : []),
      ...(def.tags.includes('artillery') ? [artillery] : []),
    ],
    enhancement: tier < 3
      ? `${getTierDisplayName(nextTier, team)} raises base ATK to ${getUnitStatsForTier(classId, nextTier).atk}.`
      : `${tier3Name} raises base ATK from ${getUnitStatsForTier(classId, 2).atk} to ${unitStats.atk}.`,
  };

  let passive: AbilityCopy;
  let superAbility: AbilityCopy;
  const fullResource = `Requires a full bar of ${resource}.`;
  const cost = stat(resource, unitStats.energyCost, 'resource');

  switch (classId) {
    case 'knight': {
      const radius = hasTier2Passive ? balance.knightProvocationRadiusT2 : balance.knightProvocationRadiusT1;
      const duration = hasTier2Passive ? balance.knightProvocationDurationT2Sec : balance.knightProvocationDurationT1Sec;
      passive = {
        compactSummary: human ? 'Taunts nearby enemies after taking a set number of hits.' : 'Redirects nearby enemies after taking a set number of hits.',
        summary: 'Forces nearby enemies to target the caster.',
        activation: 'Qualifying incoming hits advance a counter, including hits fully absorbed by a shield. Taunt checks on every multiple of the threshold.',
        stats: [stat('Incoming hits', balance.knightProvocationEveryAttacks), stat('Taunt radius', hexes(radius)), stat('Taunt duration', seconds(duration), 'control')],
        effects: ['Advances into melee and can briefly intercept a visible backline attacker within two movement steps. One hit before taunt, the Knight can step to extend coverage while it is still under attack.',
          'Taunted enemies prioritize the caster while the effect lasts. Only hits against the Knight advance its taunt counter.'],
        restrictions: ['Only living, visible enemies in the radius qualify. A new taunt takes over when its duration meets or exceeds the remaining taunt. The counter continues without a separate cooldown, even if no enemy was eligible.'],
        synergies: [dominion(duration, 'taunt'), vanguard],
        enhancement: hasTier2Passive ? `${tier2Name} improved the taunt duration.` : `${tier2Name} increases taunt duration to ${seconds(balance.knightProvocationDurationT2Sec)}.`,
      };

      const reflection = getKnightReflectionCoeff(tier);
      const presentation = getKnightReflectionPresentation(team);
      const reflects = reflection > 0;
      superAbility = {
        compactSummary: `${master ? 'Shields itself and one ally' : 'Raises a shield around itself'}${reflects ? ' and returns some absorbed ranged damage.' : '.'}`,
        summary: `Creates a temporary self-shield${master ? ` and gives one eligible ally a bubble within ${balance.knightAllyShieldRadiusT3} hexes` : ''}.${reflects ? ` ${presentation.mechanicName} retaliates against direct ranged hits that the self-shield absorbs.` : ''}`,
        activation: `${fullResource} The caster can shield when protection is useful even without a visible target.`,
        stats: [
          cost,
          stat('Self-shield', `${percent(master ? balance.knightShieldPctT3 : balance.knightShieldPctT1)} HP`, 'resource'),
          ...(master ? [stat('Ally shield', `${percent(balance.knightAllyShieldPctT3)} HP`, 'resource')] : []),
          ...(reflects ? [stat('Reflection', percent(reflection), 'damage')] : []),
          stat('Duration', seconds(balance.knightShieldDurationSec)),
          ...(reflects ? [detail('Return speed', `${balance.retaliationProjectileSpeedHexPerSec} hexes/s`)] : []),
        ],
        effects: [
          'Shield capacity uses the caster’s maximum HP and rounds to the nearest whole point.',
          ...(reflects ? [`Only the portion absorbed by the caster’s own reflective barrier feeds the return damage. ${presentation.projectileLabel} travel to the attacker and deal that damage on contact. The return bypasses DEF and can be absorbed by a shield.`] : []),
        ],
        restrictions: [
          'A new shield sets a minimum capacity. Existing higher shield capacity is retained.',
          ...(master ? ['Among living allies with shield below the bubble amount, chooses the lowest (HP + shield) / maximum HP, then lowest current HP and stable unit ID.',
            'The bubble raises the recipient’s shield to the listed amount. It adds no reflection and preserves any remaining self-generated reflection at its original expiry.'] : []),
          ...(reflects ? ['Direct ranged basics and direct Barrage hits qualify. Melee, splash, other indirect damage and retaliation are ineligible. Fragments already in flight can outlast the shield. An eliminated attacker or the end of battle cancels the return.'] : []),
        ],
        synergies: [vanguard],
        enhancement: `${tier3Name} adds a targeted ally bubble and strengthens the self-shield${getKnightReflectionCoeff(3) > getKnightReflectionCoeff(2) ? ' and reflection' : ''}.`,
      };
      break;
    }
    case 'barbarian': {
      const healing = percent(balance.barbarianHealPctMaxHp);
      const threshold = percent(balance.barbarianFrenzyHpThreshold);
      passive = {
        compactSummary: human ? 'Enters a frenzy at low HP and heals through attacks.' : 'Enters overdrive at low HP and repairs itself through attacks.',
        summary: `Low HP triggers a burst of damage, attack speed and movement. Basic attacks also ${human ? 'restore HP' : 'repair the chassis'} throughout the battle.`,
        activation: `The boost triggers once per battle below ${threshold} of maximum HP. Recovery triggers every ${balance.barbarianHealEveryAttacks} completed basic attacks.`,
        stats: [
          stat('Trigger HP', `< ${threshold}`),
          stat('ATK bonus', `+${percent(hasTier2Passive ? balance.barbarianFrenzyAtkPctT2 : balance.barbarianFrenzyAtkPctT1)}`, 'benefit'),
          stat('Attack speed', `+${percent(hasTier2Passive ? balance.barbarianFrenzySpeedPctT2 : balance.barbarianFrenzySpeedPctT1)}`, 'benefit'),
          stat('Move speed', `+${percent(hasTier2Passive ? balance.barbarianFrenzyMovePctT2 : balance.barbarianFrenzyMovePctT1)}`, 'benefit'),
          stat('Duration', seconds(balance.barbarianFrenzyDurationSec)),
          stat(human ? 'Healing' : 'Repair', `${healing} / ${balance.barbarianHealEveryAttacks} hits`, 'benefit'),
        ],
        effects: [`Each recovery restores ${healing} of maximum HP, rounded up and capped at missing HP. Recovery continues outside the boost.`],
        synergies: [`${skirmisher} This adds to the movement bonus.`, vanguard],
        enhancement: hasTier2Passive ? `${tier2Name} strengthened all three temporary bonuses.` : `${tier2Name} increases the ATK, attack speed and movement bonuses.`,
      };
      superAbility = {
        compactSummary: master ? 'Strikes surrounding enemies, knocking back and stunning survivors.' : 'Sweeps through adjacent hexes, damaging all enemies in reach.',
        summary: `The ${human ? 'axe sweep' : 'spinning saws'} hit enemies in every adjacent hex.${master ? ' Surviving enemies are stunned and pushed directly away when space permits.' : ''}`,
        activation: `${fullResource} The caster needs an adjacent enemy to start the sweep.`,
        stats: [
          cost, stat('Raw damage', master ? balance.barbarianSuperRawT3 : balance.barbarianSuperRawT1, 'damage'),
          stat('Area', `${HEX_DIRS.length} adjacent`),
          ...(master ? [
            stat('DEF penetration', balance.barbarianSuperIgnoreDefT3, 'damage'),
            stat('Knockback', hexes(balance.barbarianKnockbackHexesT3), 'control'),
            stat('Stun', seconds(balance.barbarianStunSec), 'control'),
          ] : []),
        ],
        restrictions: master ? ['If a unit or the battlefield edge blocks the destination, the target stays in place and is still stunned. A clear destination applies both the push and the stun.'] : undefined,
        synergies: [...(master ? ['Dominion applies to Knight and Mage control effects. The cleave stun uses its listed duration.'] : []), vanguard],
        enhancement: master ? `${tier3Name} adds DEF penetration, knockback and stun, and raises raw damage.` : `${tier3Name} raises raw damage and adds DEF penetration, knockback and stun.`,
      };
      break;
    }
    case 'assassin': {
      const stealth = getAssassinStealthConfig(tier);
      const ambush = stealth.ambushMultiplier > 1;
      const concealment = human ? 'invisibility' : 'cloaking';
      passive = {
        compactSummary: human ? 'Becomes invisible and moves faster at battle start and after eliminations.' : 'Cloaks and moves faster at battle start and after eliminations.',
        summary: `Opening and elimination-triggered ${concealment} hide the unit from direct targeting and boost movement speed.`,
        activation: 'The opening timer starts at battle start and ends after the first resolved basic or Super hit. An elimination starts the separate takedown timer.',
        stats: [
          stat(human ? 'Opening stealth' : 'Opening cloak', seconds(stealth.openingSec)),
          stat(human ? 'Kill stealth' : 'Kill cloak', seconds(stealth.killSec)),
          stat('Move speed', `+${percent(stealth.moveSpeedBonusPct)}`, 'benefit'),
          ...(ambush ? [stat('Ambush damage', `+${percent(stealth.ambushMultiplier - 1)}`, 'damage')] : []),
        ],
        effects: [
          'The two timers can overlap. The unit remains hidden while either timer runs and receives one movement bonus.',
          ...(ambush ? ['The opening and each takedown prime one bonus for the next basic attack. The bonus multiplies raw damage after the critical roll and remains ready when the timer expires or a Super is used.'] : []),
        ],
        restrictions: ['Starting an offensive action ends any previous takedown concealment. A fully absorbed hit still ends opening concealment. Area damage can hit concealed units. Sudden Death, death and battle end clear concealment.'],
        synergies: [`${skirmisher} This adds to the concealment movement bonus.`],
        enhancement: hasTier2Passive ? `${tier2Name} lengthened both timers, increased movement speed and unlocked Ambush.` : `${tier2Name} lengthens both timers, increases movement speed and unlocks Ambush.`,
      };

      const flat = master ? balance.assassinSuperRawT3 : balance.assassinSuperRawT1;
      const radius = master ? balance.assassinSuperRadiusT3 : balance.assassinSuperRadiusT1;
      const missingHp = percent(balance.assassinSuperMissingHpPct);
      superAbility = {
        compactSummary: master ? 'Sends clones to strike multiple enemies, dealing more damage to wounded targets.' : 'Teleports to a distant enemy and deals more damage as the target loses HP.',
        summary: master ? 'Clones teleport to distinct targets and strike before the caster relocates.' : 'Teleports next to the farthest reachable enemy and delivers a single strike.',
        activation: `${fullResource} At least one target must be within reach and have a legal landing hex.`,
        stats: [
          cost, stat(master ? 'Flat raw / clone' : 'Flat raw damage', flat, 'damage'),
          stat('Missing HP', `+${missingHp}`, 'damage'), stat('Target reach', hexes(radius)),
          ...(master ? [
            stat('Max clones', balance.assassinSuperMaxClones),
            stat('DEF penetration', balance.assassinSuperIgnoreDefT3, 'damage'),
            detail(`${resource} on kill(s)`, `+${balance.assassinSuperKillRefundT3} total`, 'resource'),
          ] : []),
          detail('Crit damage', `${balance.criticalDamageMultiplier}×`),
        ],
        effects: [
          `${master ? 'Raw damage per clone' : 'Raw damage'} = ${flat} + ${missingHp} × max(0, target max HP − target current HP). A critical strike multiplies that total by ${balance.criticalDamageMultiplier} and rounds up. DEF${master ? ' is reduced by the listed penetration' : ' applies normally'}, then shields absorb damage.`,
          master ? `The caster moves to the landing hex of the clone that dealt the most actual HP damage. Ties favor the earlier strike. Any number of eliminations triggers ${concealment} once and grants a single refund.` : `A takedown triggers ${concealment}. The cast empties the resource bar after the strike.`,
        ],
        restrictions: [
          'Targets must be living and visible. Distance is measured from the cast origin. Landings must be open, adjacent to the target and on the board. Rear hexes are preferred.',
          ...(master ? ['Targets are checked farthest first, with ties broken by unit ID. Clones reserve distinct landings before any strikes resolve, and the caster occupies its starting hex until the strikes finish.'] : []),
          `This mobile cast cancels existing kill-triggered ${concealment}. The first hit ends opening ${concealment}. Takedowns can immediately grant new ${concealment}.`,
        ],
        synergies: [precision],
        enhancement: master ? `${tier3Name} replaces the single blink with a longer-reaching clone attack that penetrates DEF and refunds resource on eliminations.` : `${tier3Name} replaces the single strike with multiple clones that reach farther and penetrate DEF.`,
      };
      break;
    }
    case 'archer': {
      const ramp = getArcherRamp(tier);
      const stackBonus = balance.archerRampPctPerStack;
      passive = {
        compactSummary: human ? 'Repeated basic attacks progressively increase attack speed.' : 'Repeated basic attacks progressively accelerate the firing cycle.',
        summary: 'Completed basic attacks build stacks that increase attack speed for the rest of combat.',
        activation: 'Counts each completed basic attack, including shielded hits, toward the next stack.',
        stats: [stat('Attacks / stack', ramp.interval), stat('Speed / stack', `+${percent(stackBonus)}`, 'benefit'), stat('Max stacks', ramp.maxStacks), stat('Max speed bonus', `+${percent(stackBonus * ramp.maxStacks)}`, 'benefit')],
        effects: ['The stack bonuses add together. Changing targets or leaving attack range preserves progress and stacks. The next battle starts at zero.'],
        restrictions: ['Super projectiles contribute zero progress.'],
        synergies: [`${artillery} Its multiplier applies separately from the stacks.`],
        enhancement: hasTier2Passive ? `${tier2Name} reduced the attacks required per stack and raised the stack cap.` : `${tier2Name} lowers the attacks required per stack and raises the stack cap.`,
      };
      const barrage = getArcherSuper(tier);
      const projectile = human ? 'arrows' : 'energy bolts';
      superAbility = {
        compactSummary: `Fires a fan of piercing ${projectile} through enemies at range.`,
        summary: `Fires piercing ${projectile} at a visible target. Overlapping trajectories can hit the same enemy multiple times.`,
        activation: `${fullResource} The caster needs a firing solution with a ray that reaches its aim target.`,
        stats: [
          cost, stat('Raw / projectile', barrage.rawDamage, 'damage'), stat('Projectiles', barrage.projectileCount),
          stat('Super range', hexes(balance.archerSuperRange)), stat('Max hits / enemy', balance.archerSuperMaxHitsPerEnemy),
          ...(barrage.ignoreDef > 0 ? [stat('DEF penetration', barrage.ignoreDef, 'damage')] : []),
        ],
        effects: ['The engine spaces the rays evenly around the aim direction. Each ray can pass through multiple enemies along its path and is clipped to the playable board and range.'],
        restrictions: ['A concealed enemy cannot be the aim target but can be hit along a ray. The caster can look for another firing solution unless taunt forces its current target. Barrage hits cannot crit and can trigger eligible shield reflection.'],
        synergies: [`${artillery} Faster basics fill the resource bar sooner.`],
        enhancement: master ? `${tier3Name} fires more projectiles with lower raw damage per projectile and adds DEF penetration.` : `${tier3Name} fires more projectiles at lower damage per projectile and adds DEF penetration.`,
      };
      break;
    }
    case 'mage': {
      const splash = hasTier2Passive ? balance.mageSplashPctT2 : balance.mageSplashPctT1;
      const splashHexes = hasTier2Passive ? balance.mageSplashHexesT2 : balance.mageSplashHexesT1;
      const frozen = MAGE_STATUS.immobilized[team].toLowerCase();
      const control = human ? 'Freeze' : 'Paralysis';
      const field = MAGE_STATUS.field[team];
      const secondary = MAGE_STATUS.secondaryHit[team];
      passive = {
        compactSummary: human ? 'Firebolts splash onto enemies on the far side of the target.' : 'Basic attacks arc into enemies on the far side of the target.',
        summary: 'A primary basic hit deals separate splash damage to enemies beside and beyond the target.',
        activation: 'Resolves on a basic attack, including a shielded or lethal primary hit.',
        stats: [stat('Trigger', 'Basic attack'), stat('Splash damage', `${percent(splash)} ATK`, 'damage'), stat('Secondary hexes', splashHexes)],
        effects: ['Splash chooses the adjacent hexes closest to the incoming shot’s travel direction, measured from the primary target. Secondary hits use effective ATK before the primary critical roll. Each enemy applies its own DEF and shield.'],
        restrictions: ['Only living enemies in the secondary hexes take splash damage. The primary target takes one primary hit. Splash cannot crit or trigger shield reflection.'],
        synergies: [`${artillery} Faster basic attacks create more splash opportunities.`],
        enhancement: hasTier2Passive ? `${tier2Name} increased both splash damage and the number of secondary hexes.` : `${tier2Name} increases splash damage and widens the arc to ${balance.mageSplashHexesT2} secondary hexes.`,
      };
      const duration = master ? balance.mageSuperFreezeSecT3 : balance.mageSuperFreezeSecT1;
      const clusterSize = 1 + HEX_DIRS.length;
      superAbility = {
        compactSummary: master
          ? (human ? 'Freezes clustered enemies, then shatters ice and leaves a slowing field.' : 'Paralyzes clustered enemies, triggers an aftershock and leaves a slowing field.')
          : (human ? 'Damages and freezes enemies around the targeted hex.' : 'Damages and paralyzes enemies around the targeted hex.'),
        summary: `Blasts a cluster centered on the selected enemy, leaving survivors ${frozen}.${master ? ` ${secondary} deals delayed damage and ${field} slows enemies in the area.` : ''}`,
        activation: `Starts the battle with ${balance.mageStartingMana}/${unitStats.energyCost} ${resource}. ${fullResource} Centers the blast on a visible enemy within basic attack range.`,
        stats: [
          cost, stat('Initial raw damage', master ? balance.mageSuperRawT3 : balance.mageSuperRawT1, 'damage'),
          stat(control, seconds(duration), 'control'),
          ...(master ? [
            stat(`${human ? 'Shatter' : 'Aftershock'} raw`, balance.mageSuperShatterBonus, 'damage'),
            stat('Field duration', seconds(balance.mageFrostFieldSec)),
            stat('AS / MS slow', `${percent(balance.mageFrostAttackSlowPct)} / ${percent(balance.mageFrostMoveSlowPct)}`, 'control'),
          ] : []),
          detail('Blast area', `Up to ${hexes(clusterSize)}`), detail('Target range', hexes(unitStats.range)),
        ],
        effects: [
          `The blast hits the center and its ${HEX_DIRS.length} adjacent playable hexes. ${control} halts movement and actions. Reapplying it retains the longer remaining duration.`,
          ...(master ? [`${secondary} hits surviving marked enemies when ${control.toLowerCase()} expires. ${field} starts with the blast and slows attack and movement speed for unfrozen enemies inside it, including enemies that enter later.`] : []),
        ],
        restrictions: ['Area damage can catch concealed enemies. The blast is non-critical and ineligible for shield reflection.'],
        synergies: [dominion(duration, control.toLowerCase())],
        enhancement: master ? `${tier3Name} raises initial damage, extends ${control.toLowerCase()} and adds ${secondary} and ${field}.` : `${tier3Name} increases damage and control duration, and adds ${secondary} and ${field}.`,
      };
      break;
    }
  }

  for (const [id, ability] of [['passive', passive], ['super', superAbility]] as const) {
    const cast = getClassAbilityCastConfig(classId, id);
    if (cast.locksMovement) {
      ability.stats.push(detail('Movement lock', seconds(cast.movementLockDurationMs / 1000)));
      if (cast.locksBasicAttack) {
        ability.effects = [...(ability.effects ?? []), 'Basic attacks pause during the cast.'];
      }
    }
  }

  return {
    basic: { ...basic, id: 'basic', category: ABILITY_CATEGORIES.basic, name: def.basicAttackName[team], icon: 'stat_attack' },
    passive: { ...passive, id: 'passive', category: ABILITY_CATEGORIES.passive, name: def.passiveName[team], icon: classId === 'mage' && !human ? 'status_electrified' : abilityIcons[classId].passive },
    super: { ...superAbility, id: 'super', category: ABILITY_CATEGORIES.super, name: def.superName[team], icon: classId === 'mage' && !human ? 'status_electrified' : abilityIcons[classId].super },
  };
}
