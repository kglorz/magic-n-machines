import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Eye,
  Flame,
  Hexagon,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import { DIRECTIONS_8, DIRECTION_MAP, Direction8 } from '../engine/directions';
import { BATTLER_UNITS, UNIT_FACTIONS, UnitDef } from '../engine/directionalSprites';
import { getArcherSuperBowTipOffset } from '../engine/archerSprites';
import { getZ4pSuperTipOffset } from '../engine/z4pSprites';
import { drawRzrBodyMask } from '../engine/rzrSprites';
import {
  BOARD_EFFECT_BLUEPRINT,
  drawArcherLightningArrowsBoardEffect,
  drawAssassinShadowSlashBoardEffect,
  drawBarbarianWhirlwindBoardEffect,
  drawExeCyberSlashBoardEffect,
  drawFallingGlacierSprite,
  drawFireballSpreadBoardEffect,
  drawFrozenZoneBoardEffect,
  drawGlacierImpactBoardEffect,
  drawRzrSawstormBoardEffect,
  drawStriderPlasmaVolleyBoardEffect,
  drawThunderZoneBoardEffect,
  drawZ4pCasterSignalBeam,
  drawZ4pChainLightningBoardEffect,
  drawZ4pSkyPillarExtension,
  drawZ4pThunderSignalBoardEffect,
  getFireballSpreadHexes,
  maskBoardEffectBehindBody,
} from '../engine/boardEffects';
import {
  HEX_DIRECTIONS,
  HexCoord,
  findEmptyHexBehindTarget,
  getHexFacingDirection,
  getHexPolygonPoints,
  hexDistance,
  hexEquals,
  hexKey,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import {
  drawArcherRapidWispSprites,
  drawBarbarianRageFlameSprites,
  drawBlueBarrierBubble,
  drawRedBarrierBubble,
} from '../engine/spriteVfx';
import {
  CalloutEffectKind,
  drawAngryCalloutEffect,
  drawTauntedCalloutEffect,
  getCalloutAnchor,
} from '../engine/calloutEffects';
import {
  StatusEffectKind,
  getStatusEffectLayeredSprites,
} from '../engine/statusEffects';
import { PROJECTILES } from '../engine/projectileSprites';
import { SPRITE_SIZE, ScaledPixelGrid } from '../engine/pixel';
import { DirectCanvas } from './SpriteCanvas';

type SkillKind = 'passive' | 'super';

const SHOWCASE_HEX_RADIUS = 44;
const BOARD_W = 560;
const BOARD_H = 430;
const BOARD_ORIGIN = { x: BOARD_W / 2, y: BOARD_H / 2 + 8 };
const TOTAL_STEPS = 12;

const BARRIER_BUBBLE_FRAMES = [0, 1].map((tick) => {
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawBlueBarrierBubble(g, 16, 16, 12, 12, tick);
  return g.toCanvas();
});

const RED_BARRIER_BUBBLE_FRAMES = [0, 1].map((tick) => {
  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawRedBarrierBubble(g, 16, 16, 12, 12, tick);
  return g.toCanvas();
});

const ALL_HEXES: HexCoord[] = (() => {
  const list: HexCoord[] = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const h = { q, r };
      if (hexDistance({ q: 0, r: 0 }, h) <= 2) {
        list.push(h);
      }
    }
  }
  return list;
})();

const RING_1_HEXES: HexCoord[] = HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }));
const RING_2_HEXES: HexCoord[] = ALL_HEXES.filter(
  (h) => hexDistance({ q: 0, r: 0 }, h) === 2
);

const SPIN_DIR_ORDER: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

function normalizeAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function getOppositeDir(dir: Direction8): Direction8 {
  const idx = SPIN_DIR_ORDER.indexOf(dir);
  return SPIN_DIR_ORDER[(idx + 4) % 8];
}

function getRing2HexInDirection(dir: Direction8): HexCoord {
  const rad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  let best = RING_2_HEXES[0];
  let bestDiff = Infinity;
  for (const h of RING_2_HEXES) {
    const pt = hexToPixel(h, 1);
    const a = Math.atan2(pt.y, pt.x);
    const diff = Math.abs(normalizeAngleDiff(a, rad));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = h;
    }
  }
  return best;
}

function getRing1HexInDirection(dir: Direction8): HexCoord {
  const rad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  let best = RING_1_HEXES[0];
  let bestDiff = Infinity;
  for (const h of RING_1_HEXES) {
    const pt = hexToPixel(h, 1);
    const a = Math.atan2(pt.y, pt.x);
    const diff = Math.abs(normalizeAngleDiff(a, rad));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = h;
    }
  }
  return best;
}

function getWhirlwindLeadAngle(frame: number, startDir: Direction8): number | null {
  if (frame < 2 || frame > 9) return null;
  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;
  return frame === 9 ? effRad - 0.95 : effRad - 0.72;
}

interface SkillDetailMeta {
  title: string;
  tierLabel: string;
  rangeText: string;
  outputText: string;
  durationText: string;
  damageType: string;
  description: string;
  tierUpgradeTitle: string;
  tierUpgradeDesc: string;
  stepLabels: string[];
}

function getSkillMeta(
  unitId: UnitDef['id'],
  skillKind: SkillKind,
  tier2Passive: boolean,
  tier3Super: boolean
): SkillDetailMeta {
  if (unitId === 'e403') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Provocation II' : 'Provocation',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: tier2Passive ? '2-Hex Alarm Ring' : '1-Hex Alarm Ring',
        outputText: tier2Passive ? 'Taunt + 120 Guard (0 Dmg)' : 'Area Taunt (0 Dmg)',
        durationText: tier2Passive ? '3.5s Taunt' : '2.5s Taunt',
        damageType: 'Control / Tank (0 Dmg)',
        description:
          'Braces on its back petal-legs and raises its two front legs high to taunt enemies (frames 1–4), flares narrow teal eye-lights, vents seam steam (frame 5), sends out a red alarm pulse ring along the ground (frames 6–7), and closes into Defense formation (frame 8).',
        tierUpgradeTitle: 'Tier 2 Bonus: Wide Alarm Ring & Fortify',
        tierUpgradeDesc:
          'Expands the red ground alarm pulse to a 2-hex radius, extends taunt lock, and engages a protective +120 shield pulse while dealing 0 damage.',
        stepLabels: [
          'Brace Back',
          'Raise Front Legs!',
          'Taunt Wave',
          'Taunt Shake',
          'Seam Steam!',
          'Red Alarm Ring!',
          'Alarm Expand',
          'Defense Lock',
          'Taunt Hold',
          'Wall Guard',
          'Stand Firm',
          'Ready Guard',
        ],
      };
    }
    return {
      title: tier3Super ? 'Aegis Barrier III' : 'Aegis Barrier',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '1-Hex + Adj. Allies' : 'Self + 1-Hex Pulse',
      outputText: tier3Super ? '520 Team Shield (0 Dmg)' : '320 Self Shield (0 Dmg)',
      durationText: tier3Super ? 'Barrier + Team Bubble' : '12-Frame Barrier',
      damageType: 'Barrier / Protect (0 Dmg)',
      description:
        'Closes its 6 pads into the solid T-visor Defense formation as the shell glows teal and the eye-lights brighten, locks a shimmering barrier bubble overhead, then cracks the petals slightly open with the barrier still active.',
      tierUpgradeTitle: 'Tier 3 Bonus: Allied Barrier Bubbles',
      tierUpgradeDesc:
        'Extends the Aegis Barrier pulse to adjacent allies, projecting protective energy bubbles across nearby teammates without dealing damage.',
      stepLabels: [
        'Draw Petals',
        'Defense Lock',
        'Teal Glow Rise',
        'Shell Glow',
        'Eyes & Core Peak',
        'Field Charge',
        'Barrier Lock!',
        'Shimmer Hold',
        'Ally Bubbles!',
        'Field Hold',
        'Slight Open',
        'Guard Barrier',
      ],
    };
  }

  if (unitId === 'knight') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Provocation II' : 'Provocation',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: tier2Passive ? '2-Hex Radius' : '1-Hex (Adjacent)',
        outputText: tier2Passive ? 'Taunt + 120 Guard (0 Dmg)' : 'Area Taunt (0 Dmg)',
        durationText: tier2Passive ? '3.5s Taunt' : '2.5s Taunt',
        damageType: 'Control / Tank (0 Dmg)',
        description:
          'Bangs his sword against his buckler twice with metallic clang sparks and a rallying bellow, pulsing adjacent ground hexes outward and spreading dust to taunt nearby foes without dealing damage.',
        tierUpgradeTitle: 'Tier 2 Bonus: Wide Command & Fortify',
        tierUpgradeDesc:
          'Expands the Provocation outward hex pulse to a 2-hex radius, extends taunt lock, and wraps the Knight in a +120 Guard armor pulse while still dealing 0 damage.',
        stepLabels: [
          'Pull Sword',
          'Shield Bang 1!',
          'Recoil',
          'Raise Sword',
          'Deep Breath',
          'Shield Bang 2!',
          'Hex Pulse R1',
          'Dust & Taunt',
          'Taunt Hold',
          'Guard Hold',
          'Stand Firm',
          'Ready Guard',
        ],
      };
    }
    return {
      title: tier3Super ? 'Aegis Slam III' : 'Aegis Slam',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '1-Hex + Adj. Allies' : '1-Hex (Adjacent)',
      outputText: tier3Super ? '520 Team Shield (0 Dmg)' : '280 Self Shield (0 Dmg)',
      durationText: tier3Super ? '1-Hex Pulse + Team Bubble' : '12-Frame Slam',
      damageType: 'Barrier / Protect (0 Dmg)',
      description:
        'Hoists and charges his buckler, slams it into the ground to pulse the 1-hex ring outward with dust, and forms a protective blue barrier bubble without dealing damage.',
      tierUpgradeTitle: 'Tier 3 Bonus: Allied Barrier Bubbles',
      tierUpgradeDesc:
        'Keeps the ground slam pulse at 1-hex range with 0 damage while granting the exact same blue barrier bubble shield to all adjacent allies.',
      stepLabels: [
        'Crouch Brace',
        'Lift Buckler',
        'Arcane Ring',
        'Charge Surge',
        'Peak Apex',
        'Plunge Down',
        'Aegis Slam!',
        'Hex Pulse R1',
        'Ally Bubbles!',
        'Shield Hold',
        'Hold Guard',
        'Guard Ready',
      ],
    };
  }

  if (unitId === 'barbarian') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Wolfblood Rage II' : 'Wolfblood Rage',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: tier2Passive ? 'Front 3-Hex Cleave' : 'Single Melee',
        outputText: tier2Passive ? '+65% Spd / +22 Heal' : '+35% Atk Spd',
        durationText: 'Active Frenzy',
        damageType: 'Berserk Physical',
        description:
          'Lets out a furious roar with an angry callout, igniting a swirling crimson flame aura that accelerates axe strikes with trailing embers.',
        tierUpgradeTitle: 'Tier 2 Bonus: Bloodlust Cleave & Lifesteal',
        tierUpgradeDesc:
          'Ignites intense crimson-gold rage flames for +65% attack speed, cleaves flanking adjacent enemies on each enraged swing, and heals +22 HP per strike.',
        stepLabels: [
          'Inhale Coil',
          'War Roar!',
          'Scream Peak',
          'Sonic Howl',
          'Roar Echo',
          'Chest Pound',
          'Axe Windup',
          'Swing Back',
          'Rage Cleave!',
          'Follow-Through',
          'Blood Frenzy',
          'Ready Rage',
        ],
      };
    }
    return {
      title: tier3Super ? 'Whirlwind Spin III' : 'Whirlwind Spin',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '2 Rings (18 Hexes)' : 'Ring 1 (6 Hexes)',
      outputText: tier3Super ? '265 Wide Cyclone' : '165 AoE Physical',
      durationText: '360° 12 Frames',
      damageType: 'Multi-Hex Cleave',
      description:
        'Coils low and whips a full 360° greataxe cyclone across all 6 surrounding hexes with blazing white-gold blade arcs and ember wakes.',
      tierUpgradeTitle: 'Tier 3 Bonus: Dual-Ring Tempest Cyclone',
      tierUpgradeDesc:
        'Spawns a second counter-rotating golden-crimson outer tempest ring reaching Ring 2 hexes for massive 265 AoE damage and heavier knockback.',
      stepLabels: [
        'Deep Brace',
        'Wind-Up -45°',
        'Spin +45°',
        'Spin +90°',
        'Spin +135°',
        'Spin +180°',
        'Spin +225°',
        'Spin +270°',
        'Spin +315°',
        '360° Slam!',
        'Outer Gale',
        'Recover',
      ],
    };
  }

  if (unitId === 'rzr') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Frenzy II' : 'Frenzy',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: tier2Passive ? 'Front 3-Hex Cleave' : 'Single Melee',
        outputText: tier2Passive ? '+65% Saw Spd' : '+40% Saw Spd',
        durationText: '8f Siren + Saw Slash',
        damageType: 'Mechanical Physical',
        description:
          'Activates its red police-alarm dome head to flash and sweep beacons while venting steam and spinning its torso sawblade faster each frame before a rotating saw slash.',
        tierUpgradeTitle: 'Tier 2 Bonus: Overclocked Cleave & Siren Overdrive',
        tierUpgradeDesc:
          'Supercharges torso saw RPM for +65% attack speed and cleaves adjacent flanking foes on every saw slash.',
        stepLabels: [
          'Siren Ignite!',
          'Steam Vent 1',
          'Sweep Beacon',
          'Steam Vent 2',
          'High RPM!',
          'Alarm Strobe 1',
          'Alarm Strobe 2',
          'Siren Overdrive',
          'Torso Saw Slash!',
          'Blade Impact',
          'Overdrive Hold',
          'Hover Idle',
        ],
      };
    }
    return {
      title: tier3Super ? 'Core Split Saw III' : 'Core Split Saw',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '2 Rings (18 Hexes)' : 'Ring 1 (6 Hexes)',
      outputText: tier3Super ? '265 Wide Shred' : '165 AoE Physical',
      durationText: '12-Frame Split & Spin',
      damageType: 'Expanding Saw AoE',
      description:
        'Separates its upper and lower bodies vertically while the middle torso sawblade expands outward wide and spins rapidly to shred all surrounding hexes.',
      tierUpgradeTitle: 'Tier 3 Bonus: Dual-Ring Expanded Blade',
      tierUpgradeDesc:
        'Expands the spinning saw shockwave across Ring 2 hexes for 265 AoE damage and heavier knockback.',
      stepLabels: [
        'Core Charge',
        'Begin Split',
        'Bodies Separate',
        'Saw Expands',
        'Max Expansion!',
        'Full Spin',
        'Spinning Shred!',
        'Wide Cyclone',
        'Hold Split',
        'Retract Saw',
        'Snap Together',
        'Hover Ready',
      ],
    };
  }

  if (unitId === 'assassin') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Vanish II' : 'Vanish',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: 'Self (In Place)',
        outputText: tier2Passive ? 'Invis + Crit Ready' : 'Invis Stealth',
        durationText: tier2Passive ? 'Extended Stealth' : 'Cloak Stealth',
        damageType: 'Stealth Cloak',
        description:
          'Crouches into shadow stealth in place, turning semi-transparent invisible with a flowing purple aura around his silhouette edges without teleporting.',
        tierUpgradeTitle: 'Tier 2 Bonus: Deepened Stealth & Ambush Prep',
        tierUpgradeDesc:
          'Extends Vanish invisibility in place with a brighter flowing purple edge aura and empowers his next strike.',
        stepLabels: [
          'Slouch Fade',
          'Purple Aura',
          'Invisible',
          'Edge Flow',
          'Cloak Hold',
          'Purple Wisps',
          'Silent Stance',
          'Aura Ripple',
          'Stealth Fade',
          'Edge Surge',
          'Cloak Hold',
          'Vanish Ready',
        ],
      };
    }
    return {
      title: tier3Super ? 'Shadow Slash III' : 'Shadow Slash',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '1 Target + 2 Clone Targets' : 'Single Target Behind',
      outputText: tier3Super ? '195 + 2×145 X-Slash' : '195 Single X-Slash',
      durationText: '12-Frame Dive/X-Slash',
      damageType: 'Shadow Assassin',
      description:
        'Front-flips into his shadow amidst light ninja cloud poofs, teleports to an empty hex behind a single enemy, and carves a huge two-beat X double slash on the target hex before fading.',
      tierUpgradeTitle: 'Tier 3 Bonus: Triple Single-Target X-Slashes',
      tierUpgradeDesc:
        'Summons 2 translucent Shadow Clones that teleport onto empty hexes beside secondary targets, each carving a huge two-beat X double slash on their single target.',
      stepLabels: [
        'Crouch Poof',
        'Front-Flip Launch',
        'Flip Dive',
        'Shadow Submerge',
        'Cloud Vanish',
        'Teleport Behind',
        'Diagonal Slash 1',
        'Cross Slash 2 (X!)',
        'Backflip Kick-Off',
        'X Sear & Land',
        'X Fade',
        'Crouch Ready',
      ],
    };
  }

  if (unitId === 'exe') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Vanish II' : 'Vanish',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: 'Self (In Place)',
        outputText: tier2Passive ? 'Scanline Ghost + Crit' : 'Opaque Dither Stealth',
        durationText: '8-Frame Cloak',
        damageType: 'Glitch Stealth',
        description:
          'Wraps its bladed cloak closed as cybernetic tiles flicker out one by one into an opaque dithered scanline ghost—leaving only the teal eye slit, faint dither outline, and dagger-tip glints on frames 2 & 6.',
        tierUpgradeTitle: 'Tier 2 Bonus: Deepened Ghost & Ambush Crit',
        tierUpgradeDesc:
          'Extends opaque scanline stealth in place and empowers the next cloak-blade slash when emerging from Vanish.',
        stepLabels: [
          'Wrap & Flicker',
          'Dagger Glint 1',
          'Tiles Drop Out',
          'Scanline Ghost',
          'Stealth Hold',
          'Dagger Glint 2',
          'Tiles Reboot',
          'Cloak Open',
        ],
      };
    }
    return {
      title: tier3Super ? 'Portal Ambush III' : 'Portal Ambush',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '1 Target + 2 Glitch Clones' : 'Single Target Behind',
      outputText: tier3Super ? '195 + 2×145 BSOD' : '195 Fatal BSOD',
      durationText: '10-Frame Crash',
      damageType: 'Cyber Assassin',
      description:
        'Dives head-first into a glowing teal floor portal (frames 1–3) and emerges behind an enemy (frame 5), slamming a Blue Screen of Death showing the iconic :( sideways sad face over the target before breaking in half after the super ends to reveal the damaged unit (frames 8–10).',
      tierUpgradeTitle: 'Tier 3 Bonus: Twin Glitch Clones',
      tierUpgradeDesc:
        'Opens two additional mini teal portals beside secondary enemies so glitch clones emerge and slam :( BSOD traps onto each target simultaneously.',
      stepLabels: [
        'Open Entry Portal',
        'Head-First Dive!',
        'Submerge Close',
        'Open Exit Portal',
        '.exe Appears + BSOD!',
        ':( Fatal Error',
        'Slash & Crack!',
        'Break in Half!',
        'Reveal Unit!',
        'Shards Dissolve',
      ],
    };
  }

  if (unitId === 'archer') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Rapid Rhythm II' : 'Rapid Rhythm',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: '4-Hex Range',
        outputText: tier2Passive ? '6 Stacks + Echo' : '4 Stacks (+72% Spd)',
        durationText: 'Ramp Loop',
        damageType: 'Ranged DPS',
        description:
          'Nocks and fires progressively faster arrows while stacking glowing yellow wind wisps around her stance up to 4 rhythmic stacks.',
        tierUpgradeTitle: 'Tier 2 Bonus: 6 Stacks & Twin Echo Arrow',
        tierUpgradeDesc:
          'Raises the cap to 6 wind-charged stacks and fires a bonus golden Echo Wind Arrow trailing every shot once warmed up.',
        stepLabels: [
          'Draw 1x',
          'Loose Shot 1',
          'Quick Nock 2x',
          'Snap Shot 2',
          'Rapid Draw 3x',
          'Volley Shot 3',
          'Blur Draw 4x!',
          'Hyper Loose!',
          'Echo Wind',
          'Swift Nock',
          'Burst Loose',
          'Rhythm Reset',
        ],
      };
    }
    return {
      title: tier3Super ? 'Golden Lightning Storm III' : 'Golden Lightning Volley',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '5-Arrow Lightning Cone' : '3-Arrow Lightning Line',
      outputText: tier3Super ? '145×5 Lightning' : '105×3 Lightning',
      durationText: 'Board Effect',
      damageType: 'Lightning Piercing',
      description:
        'Charges her bow with electricity and unleashes a board-scale volley of slightly-oversized golden lightning arrows with crackling golden-white lightning trails across enemy hexes.',
      tierUpgradeTitle: 'Tier 3 Bonus: 5-Arrow Golden Lightning Storm',
      tierUpgradeDesc:
        'Expands the lightning arrow board effect to 5 golden lightning arrows with dense branching lightning trails across all enemy lanes for 145 piercing damage.',
      stepLabels: [
        'Reach Quiver',
        'Spark Nock',
        'Static Draw',
        'Deep Pull',
        'Charge Hold',
        'Wind Tension',
        'Peak Charge',
        'Volley + Recoil!',
        'Recoil Brace',
        'Recover Stance',
        'Lower Bow',
        'Ready Stance',
      ],
    };
  }

  if (unitId === 'strider') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Rapid Rhythm II' : 'Rapid Rhythm',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: '4-Hex Range',
        outputText: tier2Passive ? '4/4 Rig + Dual Laser' : '4-Notch Rig (+72% Spd)',
        durationText: '8f Charge Loop',
        damageType: 'Plasma Laser DPS',
        description:
          'Stepped plasma rig charge clearly visible across 4 tank notches: frame 1 = 1 notch, frame 3 = 2 notches, frame 5 = 3 notches, and frame 7 = 4 notches full & overflowing with steaming pipes before holding full on frame 8.',
        tierUpgradeTitle: 'Tier 2 Bonus: Overcharged Dual Plasma Bolts',
        tierUpgradeDesc:
          'Pushes the 4-notch plasma tank into continuous overdrive once charged (frames 5–8), firing twin synchronized plasma laser bolts down target lanes.',
        stepLabels: [
          'Rig 1/4 Notch',
          'Plasma Rise',
          'Rig 2/4 Notches',
          'Coil Surge',
          'Rig 3/4 Notches',
          'Pipe Steam',
          'Rig 4/4 Full!',
          'Hold Full (4/4)',
        ],
      };
    }
    return {
      title: tier3Super ? 'Tri-Piercing Volley III' : 'Tri-Piercing Volley',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: tier3Super ? '5-Beam Plasma Fan' : '3-Beam Narrow Fan',
      outputText: tier3Super ? '145×5 Plasma' : '105×3 Plasma',
      durationText: 'Board Laser Volley',
      damageType: 'Piercing Plasma',
      description:
        'Locks its long heron legs in a wide stance, fills the back rig to 4/4, splits open into three muzzle lenses (center + two wings), holds charge, then fires a narrow fan of piercing teal-cyan plasma laser beams before draining low.',
      tierUpgradeTitle: 'Tier 3 Bonus: 5-Beam Plasma Overload',
      tierUpgradeDesc:
        'Splits plasma pressure across five narrow-fan laser beams piercing every target hex in the forward firing cone for 145 damage.',
      stepLabels: [
        'Wide Lock',
        'Rig Fill 2/4',
        'Rig Fill 3/4',
        'Split Barrels!',
        'Charge 3 Lenses',
        'Hold Peak',
        'Tri-Plasma Fire!',
        'Beam Surge',
        'Deep Pierce',
        'Rig Drain',
        'Close Hull',
        'Tall Ready',
      ],
    };
  }

  if (unitId === 'z4p') {
    if (skillKind === 'passive') {
      return {
        title: tier2Passive ? 'Chain Lightning II' : 'Chain Lightning',
        tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
        rangeText: tier2Passive ? 'Target + 4 Hexes' : 'Target + 2 Behind',
        outputText: tier2Passive ? '38 + 34 Quad Chain' : '38 + 26 Chain',
        durationText: 'Per Drone Shot',
        damageType: 'Electric Spread',
        description:
          'Z4P flicks its tesla coil so alternating drone Z and P lightning bolts detonate on impact and spread pure jagged lightning chains into the next 2 hexes directly behind the target.',
        tierUpgradeTitle: 'Tier 2 Bonus: 4-Hex Flanking Chain',
        tierUpgradeDesc:
          'Supercharges Chain Lightning so pure electric chains surge outward into all 4 adjacent hexes behind and flanking the target for +34 lightning damage.',
        stepLabels: [
          'Strike',
          'Detonate',
          'Chain Surge',
          'Reach',
          'Shock Ignite',
          'Surge Peak',
          'Arc Flare',
          'Crackle',
          'Sustain',
          'Simmer',
          'Static',
          'Sparks',
        ],
      };
    }
    return {
      title: tier3Super ? 'Thunder Signal III' : 'Thunder Signal',
      tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
      rangeText: '7-Hex Zone',
      outputText: tier3Super ? '175 + 4s Electro Zone' : '135 + 80 Sizzle',
      durationText: tier3Super ? 'Cast + 4.0s Zone' : '12-Frame Fusion',
      damageType: 'Electric Pillar / Sizzle',
      description:
        'Main body opens its lower inverted pyramid outwards into ground anchors while both drones clamp onto the top tesla coil, firing a thin lightning signal beam straight upwards so a huge lightning pillar rains straight down onto the target location, briefly thrusting up 2 outer stone spikes per hex (12 total) that disappear right after alongside sizzling lightning.',
      tierUpgradeTitle: 'Tier 3 Bonus: Persistent Spikes & 4s Electro Zone',
      tierUpgradeDesc:
        'After the huge lightning pillar slams down, the 2 outer-edge stone spikes per hex remain standing with electrified tips that turn off and on to inconsistently chain lightning to each other for 4.0 seconds as an Electro Zone.',
      stepLabels: [
        'Pyramid Opens',
        'Coils Climb',
        'Anchor & Dock',
        'Lock Target',
        'Sky Whip',
        'Pillar Plunge!',
        'Pillar Slam!',
        'Stone Spikes!',
        tier3Super ? 'Spikes Erupt!' : 'Spikes Peak',
        tier3Super ? 'Tip Chains' : 'Spikes Vanish',
        tier3Super ? 'Zone Lock' : 'Static Simmer',
        tier3Super ? 'Electro Zone' : 'Sparks Fade',
      ],
    };
  }

  if (unitId === 'lex') {
    if (skillKind === 'passive') {
      return {
        title: 'Ashen Crossing',
        tierLabel: 'Neutral NPC',
        rangeText: 'Ashen Grounds',
        outputText: 'Scavenge (0 Dmg)',
        durationText: 'Peaceful Crossing',
        damageType: 'Scavenger (0 Dmg)',
        description:
          'When there is no match, Lex tiptoes across the Ashen Grounds searching for dropped coins and machine bolts. If combat starts or rages nearby, he gets scared before stepping onto the hexes and bolts away.',
        tierUpgradeTitle: 'Scavenger Instincts',
        tierUpgradeDesc:
          '8-directional locomotion allows Lex to cross and escape the Ashen Grounds across multiple diagonal angles.',
        stepLabels: [
          'Crouch Peek',
          'Tiptoe Step L',
          'Glance West',
          'Tiptoe Step R',
          'Sniff Ash',
          'Scurry Step L',
          'Glance East',
          'Crouch Hold',
          'Tiptoe Step',
          'Scavenge Bolt',
          'Scurry Edge',
          'Exit Safe',
        ],
      };
    }
    return {
      title: 'Panic Bolt',
      tierLabel: 'Neutral NPC',
      rangeText: 'Off-Map Trajectory',
      outputText: 'Flee (0 Dmg)',
      durationText: '8-Direction Sprint',
      damageType: 'Flee (0 Dmg)',
      description:
        'Flings both green arms overhead with wide terrified eyes, drops into a startled shudder, and sprints away at maximum speed along an 8-directional escape angle back off the map.',
      tierUpgradeTitle: 'Terrified Sprint',
      tierUpgradeDesc:
        'Instantly disengages and flees away from the hex board before any weapon can touch him.',
      stepLabels: [
        'Startle Jump!',
        'Arms Up',
        'Sprint Stride 1',
        'Sweat Panic',
        'Sprint Stride 2',
        'Dust Burst',
        'Sprint Stride 3',
        'High Knee',
        'Panic Dash',
        'Escape Edge',
        'Off Map',
        'Gone Safe',
      ],
    };
  }

  // Arcane Mage
  if (skillKind === 'passive') {
    return {
      title: tier2Passive ? 'Fiery Cascade II' : 'Fiery Cascade',
      tierLabel: tier2Passive ? 'Tier 2 Upgrade' : 'Tier 1 Base',
      rangeText: tier2Passive ? 'Target + 4 Hexes' : 'Target + 2 Behind',
      outputText: tier2Passive ? '58 + 38 Quad Fire' : '58 + 26 Fire',
      durationText: 'Per Basic Attack',
      damageType: 'Magic Splash',
      description:
        'Launches a blazing Fire Bolt from her orb that detonates on the primary target and spreads tongues of fire to the next 2 hexes directly behind them.',
      tierUpgradeTitle: 'Tier 2 Bonus: 4-Hex Flanking Inferno',
      tierUpgradeDesc:
        'Supercharges the Fire Bolt splash so cascading flames surge into 4 adjacent hexes behind and flanking the target for +38 AoE burn.',
      stepLabels: [
        'Staff Flick',
        'Fire Bolt',
        'Impact Burst',
        'Surge Spread',
        'Hex Ignite',
        'Blaze Peak',
        'Flare',
        'Burn',
        'Sustain',
        'Simmer',
        'Cinders',
        'Embers',
      ],
    };
  }

  return {
    title: tier3Super ? 'Glacial Nova III' : 'Glacial Nova',
    tierLabel: tier3Super ? 'Tier 3 Upgrade' : 'Tier 1 Base',
    rangeText: '7-Hex Zone',
    outputText: tier3Super ? '145 + 4s Frozen Zone' : '145 + 85 Spikes',
    durationText: tier3Super ? 'Cast + 4.0s Zone' : '12-Frame Cast',
    damageType: 'Cryo AoE / Slow',
    description:
      'Floats mid-air surrounded by circling ice shards before dropping a slanted glacier from high overhead that shatters into outer-edge ice spikes and an icy hex pulse.',
    tierUpgradeTitle: 'Tier 3 Bonus: Persistent 4s Frozen Zone',
    tierUpgradeDesc:
      'After the glacier shatters, locks the icy hex tint and jagged outer-edge ice spikes onto the 7-hex zone for 4.0 seconds, slowing all enemies inside.',
    stepLabels: [
      'Cast Gather',
      'Lift Float',
      'Shard Orbit',
      'Lock Target',
      'High Sky Drop',
      'Slanted Plummet',
      'Glacier Slam!',
      'Break & Spread',
      'Outer Spikes',
      'Spike Peak',
      tier3Super ? 'Zone Lock' : 'Fade',
      tier3Super ? 'Frozen Zone' : 'Vapor',
    ],
  };
}

export const SkillsStudio: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState<UnitDef['id']>('knight');
  const [skillKind, setSkillKind] = useState<SkillKind>('super');
  const [tier2Passive, setTier2Passive] = useState<boolean>(false);
  const [tier3Super, setTier3Super] = useState<boolean>(false);
  const [direction, setDirection] = useState<Direction8>('SE');
  const [step, setStep] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [fps, setFps] = useState<number>(9);
  const [showTargets, setShowTargets] = useState<boolean>(true);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [zoneElapsedMs, setZoneElapsedMs] = useState<number>(0);

  const [activeEnemies, setActiveEnemies] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    ALL_HEXES.forEach((h) => {
      init[hexKey(h)] = true;
    });
    return init;
  });

  const boardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const unit = useMemo<UnitDef>(
    () => BATTLER_UNITS.find((u) => u.id === selectedUnitId) ?? BATTLER_UNITS[0],
    [selectedUnitId]
  );

  const unitMap = useMemo(() => {
    const m: Record<string, UnitDef> = {};
    BATTLER_UNITS.forEach((u) => {
      m[u.id] = u;
    });
    return m;
  }, []);

  const skillMeta = useMemo(
    () => getSkillMeta(unit.id, skillKind, tier2Passive, tier3Super),
    [unit.id, skillKind, tier2Passive, tier3Super]
  );

  const stepCount = skillMeta.stepLabels.length || TOTAL_STEPS;
  const safeStep = step % stepCount;
  const isMageFrozenZoneCapable =
    (unit.id === 'mage' || unit.id === 'z4p') && skillKind === 'super' && tier3Super;
  const zoneDurationMs = isMageFrozenZoneCapable ? 4000 : 0;
  const holdingFrozenZone =
    playing && zoneDurationMs > 0 && safeStep === stepCount - 1;
  const inFrozenZonePhase =
    zoneDurationMs > 0 && safeStep === stepCount - 1 && zoneElapsedMs > 0;

  // Reset step & zone timer when switching unit/skill/tier
  const resetPlayback = () => {
    setStep(0);
    setZoneElapsedMs(0);
  };

  useEffect(() => {
    if (!playing) return;
    if (holdingFrozenZone) {
      const tickMs = 80;
      const timer = window.setInterval(() => {
        setZoneElapsedMs((prev) => Math.min(zoneDurationMs, prev + tickMs));
      }, tickMs);
      return () => window.clearInterval(timer);
    }

    const ms = Math.max(60, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setStep((s) => (s + 1) % stepCount);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, fps, holdingFrozenZone, zoneDurationMs, stepCount]);

  useEffect(() => {
    if (holdingFrozenZone && zoneElapsedMs >= zoneDurationMs) {
      setZoneElapsedMs(0);
      setStep(0);
    }
  }, [holdingFrozenZone, zoneElapsedMs, zoneDurationMs]);

  // Compute logical board layout per unit/skill so every unit showcases naturally
  const boardLayout = useMemo(() => {
    const isRangedSkill =
      unit.id === 'mage' || unit.id === 'archer' || unit.id === 'strider' || unit.id === 'z4p';
    const isAssassinTeleportSkill =
      (unit.id === 'assassin' || unit.id === 'exe') && skillKind === 'super';
    const casterOriginHex: HexCoord = isRangedSkill
      ? getRing2HexInDirection(getOppositeDir(direction))
      : isAssassinTeleportSkill
      ? getRing1HexInDirection(getOppositeDir(direction))
      : { q: 0, r: 0 };

    const allyHexes: HexCoord[] = (() => {
      if (unit.id !== 'knight' && unit.id !== 'e403') return [];
      const oppRad = (DIRECTION_MAP[getOppositeDir(direction)].degrees * Math.PI) / 180;
      return [...RING_1_HEXES]
        .sort((a, b) => {
          const pa = hexToPixel(a, 1);
          const pb = hexToPixel(b, 1);
          return (
            Math.abs(normalizeAngleDiff(Math.atan2(pa.y, pa.x), oppRad)) -
            Math.abs(normalizeAngleDiff(Math.atan2(pb.y, pb.x), oppRad))
          );
        })
        .slice(0, 3);
    })();
    const allyKeySet = new Set(allyHexes.map((h) => hexKey(h)));

    // Default active enemy hexes depend on skill geometry while still respecting user clicks on activeEnemies
    const defaultEnemyHexes: HexCoord[] = (() => {
      if (unit.id === 'knight' || unit.id === 'e403') {
        const front = getRing1HexInDirection(direction);
        const opp = getOppositeDir(direction);
        const candidates = ALL_HEXES.filter(
          (h) =>
            !hexEquals(h, casterOriginHex) &&
            !allyKeySet.has(hexKey(h)) &&
            hexDistance({ q: 0, r: 0 }, h) >= 1 &&
            !hexEquals(h, getRing2HexInDirection(opp))
        );
        // Keep Ring 1 front + forward flanks + Ring 2 forward enemies
        return candidates.filter((h) => {
          if (hexEquals(h, front)) return true;
          const pt = hexToPixel(h, 1);
          const angle = Math.atan2(pt.y, pt.x);
          const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
          return Math.abs(normalizeAngleDiff(angle, dirRad)) <= 1.85;
        });
      }
      if (unit.id === 'barbarian' || unit.id === 'rzr') {
        return ALL_HEXES.filter((h) => {
          if (hexEquals(h, casterOriginHex)) return false;
          if (skillKind === 'super' && tier3Super) return true;
          if (skillKind === 'super') return hexDistance({ q: 0, r: 0 }, h) === 1;
          const pt = hexToPixel(h, 1);
          const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
          return (
            hexDistance({ q: 0, r: 0 }, h) === 1 &&
            Math.abs(normalizeAngleDiff(Math.atan2(pt.y, pt.x), dirRad)) <= 1.3
          );
        });
      }
      if (unit.id === 'assassin' || unit.id === 'exe') {
        if (skillKind === 'passive') {
          const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
          return RING_1_HEXES.filter((h) => {
            const pt = hexToPixel(h, 1);
            return Math.abs(normalizeAngleDiff(Math.atan2(pt.y, pt.x), dirRad)) <= 1.25;
          });
        }
        // Primary target stands at center (0,0) with side flankers, keeping the hex behind (0,0) empty to teleport into!
        const behindTargetHex = getRing1HexInDirection(direction);
        const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
        const flankers = RING_1_HEXES.filter((h) => {
          if (hexEquals(h, casterOriginHex) || hexEquals(h, behindTargetHex)) return false;
          const pt = hexToPixel(h, 1);
          const d = Math.abs(normalizeAngleDiff(Math.atan2(pt.y, pt.x), dirRad));
          return d >= 0.75 && d <= 1.45;
        });
        return [{ q: 0, r: 0 }, ...flankers];
      }
      if (unit.id === 'archer' || unit.id === 'strider') {
        const opp = getOppositeDir(direction);
        return ALL_HEXES.filter((h) => {
          if (hexEquals(h, casterOriginHex)) return false;
          if (hexDistance(casterOriginHex, h) <= 1) return false;
          if (hexEquals(h, getRing2HexInDirection(opp))) return false;
          const ptCaster = hexToPixel(casterOriginHex, 1);
          const ptH = hexToPixel(h, 1);
          const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;
          const ang = Math.atan2(ptH.y - ptCaster.y, ptH.x - ptCaster.x);
          return Math.abs(normalizeAngleDiff(ang, dirRad)) <= (skillKind === 'super' && tier3Super ? 0.58 : 0.34);
        });
      }
      // Mage / Z4P: (0,0) + Ring 1
      return [{ q: 0, r: 0 }, ...RING_1_HEXES].filter(
        (h) => !hexEquals(h, casterOriginHex)
      );
    })();

    return {
      casterOriginHex,
      allyHexes,
      allyKeySet,
      defaultEnemyHexes,
      defaultEnemyKeySet: new Set(defaultEnemyHexes.map((h) => hexKey(h))),
    };
  }, [unit.id, skillKind, tier3Super, direction]);

  // Render live interactive hex board
  useEffect(() => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, BOARD_W, BOARD_H);

    // Subtle board backdrop
    const bgGrad = ctx.createRadialGradient(
      BOARD_ORIGIN.x,
      BOARD_ORIGIN.y,
      30,
      BOARD_ORIGIN.x,
      BOARD_ORIGIN.y,
      300
    );
    bgGrad.addColorStop(0, '#182030');
    bgGrad.addColorStop(1, '#0f131c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    const { casterOriginHex, allyHexes, allyKeySet, defaultEnemyKeySet } = boardLayout;
    const dirRad = (DIRECTION_MAP[direction].degrees * Math.PI) / 180;

    // Determine visible enemy hexes (within defaults & activeEnemies toggle)
    const enemyHexes = ALL_HEXES.filter(
      (h) =>
        showTargets &&
        !hexEquals(h, casterOriginHex) &&
        !allyKeySet.has(hexKey(h)) &&
        activeEnemies[hexKey(h)] &&
        defaultEnemyKeySet.has(hexKey(h))
    );

    // Assassin primary enemy & unoccupied hex behind them (+ Tier 3 clone targets)
    const enemyKeySet = new Set(enemyHexes.map((h) => hexKey(h)));
    const assassinPrimaryEnemy: HexCoord =
      enemyHexes.find((h) => hexEquals(h, { q: 0, r: 0 })) ??
      enemyHexes[0] ??
      { q: 0, r: 0 };
    const assassinTeleportHex: HexCoord =
      unit.id === 'assassin' || unit.id === 'exe'
        ? findEmptyHexBehindTarget(
            assassinPrimaryEnemy,
            casterOriginHex,
            (h) => enemyKeySet.has(hexKey(h)),
            (h) => hexDistance({ q: 0, r: 0 }, h) <= 2
          ) ?? casterOriginHex
        : casterOriginHex;
    const assassinCloneStrikes: Array<{ targetHex: HexCoord; emptyBehindHex: HexCoord }> = [];
    if ((unit.id === 'assassin' || unit.id === 'exe') && skillKind === 'super' && tier3Super) {
      const takenKeys = new Set<string>([
        ...enemyKeySet,
        hexKey(assassinTeleportHex),
      ]);
      const secondaryEnemies = enemyHexes.filter(
        (h) => !hexEquals(h, assassinPrimaryEnemy)
      );
      for (const targetHex of secondaryEnemies.slice(0, 2)) {
        const emptyBehindHex = findEmptyHexBehindTarget(
          targetHex,
          casterOriginHex,
          (h) => takenKeys.has(hexKey(h)),
          (h) => hexDistance({ q: 0, r: 0 }, h) <= 2
        );
        if (!emptyBehindHex) continue;
        takenKeys.add(hexKey(emptyBehindHex));
        assassinCloneStrikes.push({ targetHex, emptyBehindHex });
      }
    }
    const cloneTargetKeys = new Set(assassinCloneStrikes.map((c) => hexKey(c.targetHex)));
    const cloneBehindKeys = new Set(assassinCloneStrikes.map((c) => hexKey(c.emptyBehindHex)));

    // Determine highlighted AoE / affected hexes & hit timing per skill
    const fireballSpreadHexes =
      (unit.id === 'mage' || unit.id === 'z4p') && skillKind === 'passive'
        ? getFireballSpreadHexes({ q: 0, r: 0 }, direction, tier2Passive ? 2 : 1)
        : [];
    const fireballSpreadKeys = new Set(fireballSpreadHexes.map((h) => hexKey(h)));
    const glacierAllKeys = new Set(
      [{ q: 0, r: 0 }, ...RING_1_HEXES].map((h) => hexKey(h))
    );

    const whirlwindLeadAngle =
      unit.id === 'barbarian' && skillKind === 'super'
        ? getWhirlwindLeadAngle(safeStep, direction)
        : null;

    // Helper: check if hex is currently impacted
    const getHexEffectState = (
      h: HexCoord
    ): { inZone: boolean; hitNow: boolean; hitAge: number; badge?: string } => {
      const k = hexKey(h);
      const distFromOrigin = hexDistance(casterOriginHex, h);
      const distFromCenter = hexDistance({ q: 0, r: 0 }, h);

      if (unit.id === 'knight' || unit.id === 'e403') {
        if (skillKind === 'passive') {
          const maxR = tier2Passive ? 2 : 1;
          const inZone = distFromOrigin > 0 && distFromOrigin <= maxR && !allyKeySet.has(k);
          const waveR = safeStep >= 5 && safeStep <= 10 ? (safeStep - 5) * 0.85 : -10;
          const pulsingNow = inZone && Math.abs(waveR - distFromOrigin) < 1.1;
          return {
            inZone,
            hitNow: pulsingNow || (inZone && safeStep >= 5 && safeStep <= 8),
            hitAge: -1,
            badge: inZone && safeStep >= 5 + Math.min(2, distFromOrigin) ? 'TAUNTED' : undefined,
          };
        } else {
          const maxR = 1;
          const inZone = distFromOrigin > 0 && distFromOrigin <= maxR && !allyKeySet.has(k);
          const waveR = safeStep >= 6 && safeStep <= 10 ? (safeStep - 6) * 0.68 + 0.2 : -10;
          const pulsingNow = inZone && Math.abs(waveR - distFromOrigin) < 1.05;
          return {
            inZone,
            hitNow: pulsingNow || (inZone && (safeStep === 6 || safeStep === 7)),
            hitAge: -1,
          };
        }
      }

      if (unit.id === 'rzr') {
        if (skillKind === 'passive') {
          const pt = hexToPixel(h, 1);
          const ang = Math.atan2(pt.y, pt.x);
          const isFrontMain = hexEquals(h, getRing1HexInDirection(direction));
          const isFlank =
            distFromCenter === 1 && Math.abs(normalizeAngleDiff(ang, dirRad)) <= 1.25;
          const inZone = tier2Passive ? isFlank : isFrontMain;
          const hitStep = safeStep === 8 || safeStep === 9;
          const hitAge = inZone && safeStep >= 8 ? safeStep - 8 : -1;
          return { inZone, hitNow: inZone && hitStep, hitAge };
        } else {
          const inZone = tier3Super
            ? distFromCenter === 1 || distFromCenter === 2
            : distFromCenter === 1;
          if (!inZone) return { inZone: false, hitNow: false, hitAge: -1 };
          const hitStart = distFromCenter === 2 ? 5 : 4;
          const hitAge = safeStep >= hitStart ? safeStep - hitStart : -1;
          return {
            inZone: true,
            hitNow: safeStep >= hitStart && safeStep <= hitStart + 4,
            hitAge,
          };
        }
      }

      if (unit.id === 'barbarian') {
        if (skillKind === 'passive') {
          const pt = hexToPixel(h, 1);
          const ang = Math.atan2(pt.y, pt.x);
          const isFrontMain = hexEquals(h, getRing1HexInDirection(direction));
          const isFlank =
            distFromCenter === 1 && Math.abs(normalizeAngleDiff(ang, dirRad)) <= 1.25;
          const inZone = tier2Passive ? isFlank : isFrontMain;
          const hitStep = safeStep === 8 || safeStep === 9;
          const hitAge = inZone && safeStep >= 8 ? safeStep - 8 : -1;
          return { inZone, hitNow: inZone && hitStep, hitAge };
        } else {
          const inZone = tier3Super
            ? distFromCenter === 1 || distFromCenter === 2
            : distFromCenter === 1;
          if (!inZone) return { inZone: false, hitNow: false, hitAge: -1 };
          if (distFromCenter === 2) {
            const hitAge = safeStep >= 5 ? safeStep - 5 : -1;
            return { inZone: true, hitNow: safeStep >= 5 && safeStep <= 10, hitAge };
          }
          const pt = hexToPixel(h, SHOWCASE_HEX_RADIUS);
          const hexAngle = Math.atan2(pt.y, pt.x);
          let hitFrame = 5;
          for (let f = 2; f <= 9; f++) {
            const lead = getWhirlwindLeadAngle(f, direction);
            if (lead !== null && Math.abs(normalizeAngleDiff(lead, hexAngle)) <= 0.68) {
              hitFrame = f;
              break;
            }
          }
          const hitAge = safeStep >= hitFrame ? safeStep - hitFrame : -1;
          const hitNow =
            whirlwindLeadAngle !== null &&
            Math.abs(normalizeAngleDiff(hexAngle, whirlwindLeadAngle)) <= 0.85;
          return { inZone: true, hitNow, hitAge };
        }
      }

      if (unit.id === 'assassin' || unit.id === 'exe') {
        const isPrimary = hexEquals(h, assassinPrimaryEnemy);
        const isBehindEmpty = hexEquals(h, assassinTeleportHex);
        if (skillKind === 'passive') {
          const inZone = hexEquals(h, casterOriginHex);
          return {
            inZone,
            hitNow: inZone && safeStep >= 1 && (unit.id === 'assassin' || safeStep <= 6),
            hitAge: -1,
          };
        } else {
          const isSingleTarget = isPrimary || (tier3Super && cloneTargetKeys.has(k));
          const isTeleportHex = isBehindEmpty || (tier3Super && cloneBehindKeys.has(k));
          const inZone = isSingleTarget || isTeleportHex;
          const hitStart = unit.id === 'exe' ? 7 : 6;
          const hitAge = isSingleTarget && safeStep >= hitStart ? safeStep - hitStart : -1;
          return {
            inZone,
            hitNow: isSingleTarget && safeStep >= hitStart && (unit.id === 'exe' || safeStep <= 8),
            hitAge,
          };
        }
      }

      if (unit.id === 'archer' || unit.id === 'strider') {
        const ptCaster = hexToPixel(casterOriginHex, 1);
        const ptH = hexToPixel(h, 1);
        const ang = Math.atan2(ptH.y - ptCaster.y, ptH.x - ptCaster.x);
        const coneHalf = skillKind === 'super' && tier3Super ? 0.56 : 0.34;
        const inZone =
          !hexEquals(h, casterOriginHex) &&
          distFromOrigin >= 2 &&
          Math.abs(normalizeAngleDiff(ang, dirRad)) <= coneHalf;
        if (!inZone) return { inZone: false, hitNow: false, hitAge: -1 };
        if (skillKind === 'passive') {
          const hitFrames = unit.id === 'strider' ? [1, 3, 5, 7] : [2, 4, 6, 8, 11];
          let lastHit = -1;
          for (const hf of hitFrames) {
            if (safeStep >= hf && safeStep - hf <= 2) lastHit = safeStep - hf;
          }
          return { inZone: true, hitNow: lastHit === 0, hitAge: lastHit };
        } else {
          const releaseStep = unit.id === 'archer' ? 7 : 6;
          const impactStep = releaseStep + Math.max(0, distFromOrigin - 2);
          const hitAge = safeStep >= impactStep ? safeStep - impactStep : -1;
          return {
            inZone: true,
            hitNow: hitAge >= 0 && hitAge <= 2,
            hitAge,
          };
        }
      }

      // Z4P & Mage
      if (skillKind === 'passive') {
        const isPrimary = hexEquals(h, { q: 0, r: 0 });
        const isSpread = fireballSpreadKeys.has(k);
        const inZone = isPrimary || isSpread;
        const hitStart = isPrimary ? 2 : 4;
        const hitAge = inZone && safeStep >= hitStart ? safeStep - hitStart : -1;
        return {
          inZone,
          hitNow: inZone && safeStep >= hitStart && safeStep <= hitStart + 3,
          hitAge,
        };
      } else {
        const inZone = glacierAllKeys.has(k);
        const primaryHit = unit.id === 'z4p' ? 5 : 6;
        const hitStart = hexEquals(h, { q: 0, r: 0 }) ? primaryHit : 7;
        const hitAge =
          !inFrozenZonePhase && inZone && safeStep >= hitStart ? safeStep - hitStart : -1;
        return {
          inZone,
          hitNow: inZone && ((safeStep >= hitStart && safeStep <= 10) || inFrozenZonePhase),
          hitAge,
          badge: inFrozenZonePhase && inZone ? (unit.id === 'z4p' ? 'PARALYZED' : 'FROZEN') : undefined,
        };
      }
    };

    // 1. Draw 19-Hex Board Grid
    for (const h of ALL_HEXES) {
      const center = hexToPixel(h, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const pts = getHexPolygonPoints(center, SHOWCASE_HEX_RADIUS - 1.8);
      const isCaster = hexEquals(h, casterOriginHex);
      const isAlly = allyKeySet.has(hexKey(h));
      const st = getHexEffectState(h);

      ctx.beginPath();
      pts.forEach((pt, idx) =>
        idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
      );
      ctx.closePath();

      let fillCol = '#151b26';
      let strokeCol = 'rgba(148, 163, 184, 0.18)';
      let strokeW = 1.2;

      if (isCaster) {
        fillCol = '#1b2936';
        strokeCol = 'rgba(52, 211, 153, 0.72)';
        strokeW = 2;
      } else if (isAlly) {
        fillCol = '#1a2538';
        strokeCol = 'rgba(56, 189, 248, 0.58)';
        strokeW = 1.8;
      } else if (showOverlay && st.inZone) {
        if (unit.id === 'knight') {
          fillCol = st.hitNow
            ? tier2Passive || tier3Super
              ? 'rgba(56, 189, 248, 0.24)'
              : 'rgba(56, 189, 248, 0.19)'
            : 'rgba(56, 189, 248, 0.08)';
          strokeCol = st.hitNow
            ? 'rgba(125, 211, 252, 0.9)'
            : 'rgba(56, 189, 248, 0.42)';
        } else if (unit.id === 'e403') {
          if (skillKind === 'passive') {
            fillCol = st.hitNow ? 'rgba(239, 68, 68, 0.22)' : 'rgba(239, 68, 68, 0.08)';
            strokeCol = st.hitNow ? 'rgba(252, 165, 165, 0.9)' : 'rgba(239, 68, 68, 0.42)';
          } else {
            fillCol = st.hitNow ? 'rgba(239, 68, 68, 0.24)' : 'rgba(239, 68, 68, 0.09)';
            strokeCol = st.hitNow ? 'rgba(252, 165, 165, 0.92)' : 'rgba(239, 68, 68, 0.46)';
          }
        } else if (unit.id === 'barbarian' || unit.id === 'rzr') {
          fillCol = st.hitNow
            ? tier3Super || tier2Passive
              ? 'rgba(239, 68, 68, 0.28)'
              : 'rgba(249, 115, 22, 0.26)'
            : 'rgba(239, 68, 68, 0.1)';
          strokeCol = st.hitNow
            ? 'rgba(251, 191, 36, 0.9)'
            : 'rgba(249, 115, 22, 0.45)';
        } else if (unit.id === 'assassin') {
          fillCol = st.hitNow
            ? 'rgba(168, 85, 247, 0.28)'
            : 'rgba(139, 92, 246, 0.11)';
          strokeCol = st.hitNow
            ? 'rgba(216, 180, 254, 0.9)'
            : 'rgba(168, 85, 247, 0.45)';
        } else if (unit.id === 'exe') {
          fillCol = st.hitNow
            ? 'rgba(20, 184, 166, 0.28)'
            : 'rgba(20, 184, 166, 0.11)';
          strokeCol = st.hitNow
            ? 'rgba(94, 234, 212, 0.92)'
            : 'rgba(45, 212, 191, 0.45)';
        } else if (unit.id === 'archer') {
          fillCol = st.hitNow
            ? 'rgba(250, 204, 21, 0.25)'
            : 'rgba(234, 179, 8, 0.09)';
          strokeCol = st.hitNow
            ? 'rgba(253, 224, 71, 0.9)'
            : 'rgba(234, 179, 8, 0.42)';
        } else if (unit.id === 'strider') {
          fillCol = st.hitNow
            ? 'rgba(20, 184, 166, 0.28)'
            : 'rgba(45, 212, 191, 0.1)';
          strokeCol = st.hitNow
            ? 'rgba(94, 234, 212, 0.94)'
            : 'rgba(45, 212, 191, 0.46)';
        } else if (unit.id === 'z4p') {
          const hideZoneGrid =
            skillKind === 'super' && tier3Super && (inFrozenZonePhase || safeStep >= 7);
          fillCol = hideZoneGrid
            ? '#151b26'
            : st.hitNow
            ? 'rgba(59, 130, 246, 0.28)'
            : 'rgba(37, 99, 235, 0.11)';
          strokeCol = hideZoneGrid
            ? 'rgba(148, 163, 184, 0.16)'
            : st.hitNow
            ? 'rgba(191, 219, 254, 0.94)'
            : 'rgba(96, 165, 250, 0.48)';
          strokeW = hideZoneGrid ? 1.2 : 1.75;
        } else if (skillKind === 'passive') {
          fillCol = st.hitNow
            ? 'rgba(249, 115, 22, 0.28)'
            : 'rgba(245, 158, 11, 0.11)';
          strokeCol = st.hitNow
            ? 'rgba(251, 191, 36, 0.92)'
            : 'rgba(249, 115, 22, 0.48)';
          strokeW = 1.75;
        } else {
          const hideZoneGrid =
            skillKind === 'super' && (inFrozenZonePhase || safeStep >= 7);
          fillCol = hideZoneGrid
            ? '#151b26'
            : st.hitNow
            ? 'rgba(56, 189, 248, 0.26)'
            : 'rgba(14, 165, 233, 0.1)';
          strokeCol = hideZoneGrid
            ? 'rgba(148, 163, 184, 0.16)'
            : st.hitNow
            ? 'rgba(186, 230, 253, 0.92)'
            : 'rgba(56, 189, 248, 0.45)';
          strokeW = hideZoneGrid ? 1.2 : 1.75;
        }
      }

      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      // Outward ring-by-ring hex color pulse for Knight or E-403 Provocation (taunt)
      if (
        (unit.id === 'knight' || unit.id === 'e403') &&
        skillKind === 'passive' &&
        safeStep >= 5 &&
        safeStep <= 10
      ) {
        const dOrigin = hexDistance(casterOriginHex, h);
        const maxR = tier2Passive ? 2 : 1;
        const waveR = (safeStep - 5) * 0.72;
        const diff = Math.abs(waveR - dOrigin);
        if (dOrigin <= maxR && diff < 1.15) {
          const pulse = Math.max(0, 1 - diff / 1.15);
          ctx.save();
          ctx.beginPath();
          pts.forEach((pt, idx) =>
            idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
          );
          ctx.closePath();
          ctx.fillStyle =
            unit.id === 'e403'
              ? `rgba(239, 68, 68, ${(0.14 + pulse * 0.36).toFixed(2)})`
              : tier2Passive
              ? `rgba(251, 191, 36, ${(0.12 + pulse * 0.34).toFixed(2)})`
              : `rgba(56, 189, 248, ${(0.14 + pulse * 0.36).toFixed(2)})`;
          ctx.fill();
          ctx.lineWidth = 1.8 + pulse * 1.6;
          ctx.strokeStyle =
            unit.id === 'e403'
              ? `rgba(254, 202, 202, ${(0.42 + pulse * 0.56).toFixed(2)})`
              : tier2Passive
              ? `rgba(253, 224, 71, ${(0.4 + pulse * 0.58).toFixed(2)})`
              : `rgba(186, 230, 253, ${(0.4 + pulse * 0.58).toFixed(2)})`;
          ctx.stroke();

          // Inner hex ripple expanding cleanly to hex edges
          const innerScale = 0.52 + (1 - Math.max(0, waveR - dOrigin + 0.5) * 0.25) * 0.36;
          const innerPts = getHexPolygonPoints(
            center,
            SHOWCASE_HEX_RADIUS * Math.max(0.45, Math.min(0.92, innerScale))
          );
          ctx.beginPath();
          innerPts.forEach((pt, idx) =>
            idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
          );
          ctx.closePath();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle =
            unit.id === 'e403'
              ? `rgba(248, 113, 113, ${(pulse * 0.78).toFixed(2)})`
              : `rgba(224, 242, 254, ${(pulse * 0.72).toFixed(2)})`;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Outward ring-by-ring hex color pulse for Knight Aegis Slam / E-403 Aegis Barrier (super)
      if (
        (unit.id === 'knight' || unit.id === 'e403') &&
        skillKind === 'super' &&
        safeStep >= 6 &&
        safeStep <= 10
      ) {
        const dOrigin = hexDistance(casterOriginHex, h);
        const maxR = 1;
        const waveR = (safeStep - 6) * 0.68 + 0.2;
        const diff = Math.abs(waveR - dOrigin);
        if (dOrigin <= maxR && diff < 1.12) {
          const pulse = Math.max(0, 1 - diff / 1.12);
          const allyBoost = isAlly && tier3Super ? 0.14 : 0;
          ctx.save();
          ctx.beginPath();
          pts.forEach((pt, idx) =>
            idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
          );
          ctx.closePath();
          ctx.fillStyle =
            unit.id === 'e403'
              ? `rgba(239, 68, 68, ${(0.16 + pulse * 0.36 + allyBoost).toFixed(2)})`
              : `rgba(56, 189, 248, ${(0.16 + pulse * 0.42 + allyBoost).toFixed(2)})`;
          ctx.fill();
          ctx.lineWidth = 1.9 + pulse * 1.8;
          ctx.strokeStyle =
            unit.id === 'e403'
              ? `rgba(252, 165, 165, ${(0.5 + pulse * 0.5).toFixed(2)})`
              : isAlly && tier3Super
              ? `rgba(125, 211, 252, ${(0.55 + pulse * 0.45).toFixed(2)})`
              : `rgba(186, 230, 253, ${(0.45 + pulse * 0.55).toFixed(2)})`;
          ctx.stroke();

          // Inner hex ripple expanding cleanly to hex edges
          const innerScale = 0.5 + (1 - Math.max(0, waveR - dOrigin + 0.45) * 0.25) * 0.38;
          const innerPts = getHexPolygonPoints(
            center,
            SHOWCASE_HEX_RADIUS * Math.max(0.45, Math.min(0.92, innerScale))
          );
          ctx.beginPath();
          innerPts.forEach((pt, idx) =>
            idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
          );
          ctx.closePath();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle =
            unit.id === 'e403'
              ? `rgba(254, 202, 202, ${(pulse * 0.8).toFixed(2)})`
              : `rgba(224, 242, 254, ${(pulse * 0.78).toFixed(2)})`;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 1a-alarm. Expanding red alarm ground pulse ring when E-403 fires Provocation (steps 5..9 / frames 6..7+)
    if (unit.id === 'e403' && skillKind === 'passive' && safeStep >= 5 && safeStep <= 9) {
      const kPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const prog = (safeStep - 5) / 4;
      const maxRadius = SHOWCASE_HEX_RADIUS * (tier2Passive ? 2.15 : 1.55);
      const rx = 28 + prog * maxRadius;
      const ry = rx * 0.54;
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, 0.88 - prog * 0.68);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4 - prog * 1.6;
      ctx.beginPath();
      ctx.ellipse(kPt.x, kPt.y + 10, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(kPt.x, kPt.y + 10, Math.max(18, rx - 4), Math.max(10, ry - 2), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1a-dust. Outward-spreading ground dust particles when Knight activates Taunt (passive) or Aegis Slam (super)
    if (
      unit.id === 'knight' &&
      ((skillKind === 'passive' && (safeStep === 1 || (safeStep >= 5 && safeStep <= 10))) ||
        (skillKind === 'super' && safeStep >= 6 && safeStep <= 9))
    ) {
      const kPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const isMinorClang = skillKind === 'passive' && safeStep === 1;
      const p = isMinorClang
        ? 0.15
        : skillKind === 'super'
        ? (safeStep - 6) / 3.2
        : (safeStep - 5) / 5;
      const dustCount = isMinorClang ? 6 : 16;
      const maxSpread =
        SHOWCASE_HEX_RADIUS *
        (skillKind === 'super'
          ? 1.75
          : tier2Passive
          ? 2.2
          : 1.55);
      ctx.save();
      for (let i = 0; i < dustCount; i++) {
        const ang = (i / dustCount) * Math.PI * 2 + (isMinorClang ? 0.25 : (i % 2) * 0.14);
        const dist = (isMinorClang ? 16 : 18 + p * maxSpread) * (0.82 + ((i * 37) % 10) * 0.032);
        const dx = kPt.x + Math.cos(ang) * dist;
        const dy = kPt.y + 8 + Math.sin(ang) * dist * 0.56 - (isMinorClang ? 1 : p * 4);
        const r = isMinorClang ? 2.4 : Math.max(1.5, 4.4 - p * 2.1 + (i % 3) * 0.5);
        ctx.globalAlpha = isMinorClang ? 0.55 : Math.max(0.12, 0.82 - p * 0.68);
        ctx.fillStyle = i % 4 === 0 ? '#bae6fd' : i % 2 === 0 ? '#cbd5e1' : '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(dx, dy, r * 1.25, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1b. Draw Provocation aggro tether lines behind actors when Knight or E-403 taunts
    if ((unit.id === 'knight' || unit.id === 'e403') && skillKind === 'passive' && safeStep >= 6) {
      const kPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      for (const eh of enemyHexes) {
        const st = getHexEffectState(eh);
        if (!st.inZone) continue;
        const ePt = hexToPixel(eh, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle =
          unit.id === 'e403'
            ? 'rgba(248, 113, 113, 0.58)'
            : tier2Passive
            ? 'rgba(251, 191, 36, 0.55)'
            : 'rgba(56, 189, 248, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ePt.x, ePt.y - 4);
        ctx.lineTo(kPt.x, kPt.y - 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1c. Assassin / .exe shadow-or-portal teleport arc onto empty hex behind enemy (Super only)
    if (
      (unit.id === 'assassin' || unit.id === 'exe') &&
      skillKind === 'super' &&
      showOverlay &&
      !hexEquals(assassinTeleportHex, casterOriginHex)
    ) {
      const isExe = unit.id === 'exe';
      const startPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const endPt = hexToPixel(assassinTeleportHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const midX = (startPt.x + endPt.x) * 0.5;
      const midY = (startPt.y + endPt.y) * 0.5 - 18;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isExe ? 'rgba(45, 212, 191, 0.78)' : 'rgba(192, 132, 252, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y + 4);
      ctx.quadraticCurveTo(midX, midY, endPt.x, endPt.y + 4);
      ctx.stroke();

      // Empty destination hex marker before Assassin / .exe portal arrives
      if (safeStep < (isExe ? 3 : 5)) {
        ctx.setLineDash([]);
        ctx.strokeStyle = isExe ? 'rgba(94, 234, 212, 0.85)' : 'rgba(216, 180, 254, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(endPt.x, endPt.y + 10, 18, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isExe ? 'rgba(94, 234, 212, 0.92)' : 'rgba(216, 180, 254, 0.9)';
        ctx.fillText('EMPTY HEX', endPt.x, endPt.y + 3);
      }
      ctx.restore();
    }

    // 1d. Archer (frames 2..6) & ==> (frames 2..5) aiming corridor guides during Super charge
    const aimGuideEndStep = unit.id === 'archer' ? 6 : 5;
    if ((unit.id === 'archer' || unit.id === 'strider') && skillKind === 'super' && safeStep >= 2 && safeStep <= aimGuideEndStep) {
      const aPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const bowOff =
        unit.id === 'archer'
          ? getArcherSuperBowTipOffset(direction, safeStep, 0.72, 0.64)
          : { dxPx: 0, dyPx: -6 };
      const guideOx = aPt.x + bowOff.dxPx;
      const guideOy = aPt.y + bowOff.dyPx;
      const offsets = tier3Super ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.15, 0, 0.15];
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle =
        unit.id === 'strider'
          ? tier3Super
            ? 'rgba(94, 234, 212, 0.48)'
            : 'rgba(45, 212, 191, 0.36)'
          : tier3Super
          ? 'rgba(255, 255, 255, 0.45)'
          : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.4;
      for (const off of offsets) {
        const ang = dirRad + off;
        ctx.beginPath();
        ctx.moveTo(guideOx, guideOy);
        ctx.lineTo(guideOx + Math.cos(ang) * 260, guideOy + Math.sin(ang) * 260);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Collect renderable actors (caster, decoy/clones, ally, enemies)
    interface BoardActor {
      key: string;
      x: number;
      y: number;
      unit: UnitDef;
      facing: Direction8;
      animState: 'idle' | 'attack' | 'passive' | 'super' | 'hit';
      animFrame: number;
      role: 'caster' | 'ally' | 'enemy' | 'clone';
      alpha?: number;
      hitAge: number;
      dmgText: string;
      dmgColor?: string;
      badge?: string;
      calloutKind?: CalloutEffectKind;
      statusKind?: StatusEffectKind;
      showShieldBubble?: boolean;
      showRageAura?: boolean;
      archerStacks?: number;
    }

    const actors: BoardActor[] = [];
    const casterPt = hexToPixel(casterOriginHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);

    // Caster position & animation state calculation per skill
    let casterDrawX = casterPt.x;
    let casterDrawY = casterPt.y;
    let casterAnimState: BoardActor['animState'] = skillKind;
    let casterAnimFrame = safeStep;
    let casterAlpha = 1.0;

    let casterFacing: Direction8 = direction;

    if (unit.id === 'knight' || unit.id === 'e403') {
      if (skillKind === 'passive') {
        casterAnimState = safeStep <= 7 ? 'passive' : 'idle';
        casterAnimFrame = safeStep <= 7 ? safeStep : safeStep % 8;
      } else {
        casterAnimState = 'super';
        casterAnimFrame = safeStep;
      }
    } else if (unit.id === 'barbarian') {
      if (skillKind === 'passive') {
        if (safeStep <= 5) {
          casterAnimState = 'passive';
          casterAnimFrame = safeStep;
        } else {
          casterAnimState = 'attack';
          casterAnimFrame = Math.min(7, safeStep - 4);
        }
      } else {
        casterAnimState = 'super';
        casterAnimFrame = safeStep;
      }
    } else if (unit.id === 'rzr') {
      if (skillKind === 'passive') {
        if (safeStep <= 7) {
          casterAnimState = 'passive';
          casterAnimFrame = safeStep;
        } else {
          casterAnimState = 'attack';
          casterAnimFrame = Math.min(7, safeStep - 5);
        }
      } else {
        casterAnimState = 'super';
        casterAnimFrame = safeStep;
      }
    } else if (unit.id === 'assassin' || unit.id === 'exe') {
      if (skillKind === 'passive') {
        // Vanish passive: stays in place without teleporting
        casterAnimState = 'passive';
        casterAnimFrame = safeStep % 8;
      } else {
        // Assassin teleports at step 5 (12f); .exe teleports at step 3 (frame 4 empty exit portal on 8f)
        const tpStep = unit.id === 'exe' ? 3 : 5;
        const tpPt = hexToPixel(assassinTeleportHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        const backstabFacing = getHexFacingDirection(
          assassinTeleportHex,
          assassinPrimaryEnemy,
          SHOWCASE_HEX_RADIUS
        );
        casterAnimState = unit.id === 'exe' && safeStep >= 8 ? 'idle' : 'super';
        casterAnimFrame = unit.id === 'exe' && safeStep >= 8 ? (safeStep - 8) % 8 : safeStep;
        if (safeStep >= tpStep) {
          casterDrawX = tpPt.x;
          casterDrawY = tpPt.y;
          casterFacing = backstabFacing;
        }
      }
    } else if (unit.id === 'archer') {
      if (skillKind === 'passive') {
        casterAnimState = 'attack';
        casterAnimFrame = (safeStep * 2) % 8;
      } else {
        casterAnimState = 'super';
        casterAnimFrame = safeStep;
      }
    } else if (unit.id === 'strider') {
      if (skillKind === 'passive') {
        casterAnimState = 'passive';
        casterAnimFrame = safeStep % 8;
      } else {
        casterAnimState = 'super';
        casterAnimFrame = safeStep;
      }
    } else if (unit.id === 'z4p') {
      if (skillKind === 'passive') {
        casterAnimState = safeStep <= 4 ? 'attack' : 'passive';
        casterAnimFrame = safeStep <= 4 ? Math.min(7, safeStep + 1) : (safeStep - 5) % 8;
      } else {
        casterAnimState = inFrozenZonePhase ? 'idle' : 'super';
        casterAnimFrame = inFrozenZonePhase
          ? Math.floor(zoneElapsedMs / 120) % 8
          : safeStep;
      }
    } else if (unit.id === 'mage') {
      if (skillKind === 'passive') {
        casterAnimState = safeStep <= 4 ? 'attack' : 'idle';
        casterAnimFrame = safeStep <= 4 ? Math.min(7, safeStep + 1) : safeStep % 8;
      } else {
        casterAnimState = inFrozenZonePhase ? 'idle' : 'super';
        casterAnimFrame = inFrozenZonePhase
          ? Math.floor(zoneElapsedMs / 120) % 8
          : safeStep;
      }
    }

    actors.push({
      key: 'caster',
      x: casterDrawX,
      y: casterDrawY,
      unit,
      facing: casterFacing,
      animState: casterAnimState,
      animFrame: casterAnimFrame,
      role: 'caster',
      alpha: casterAlpha,
      hitAge: -1,
      dmgText: '',
      showShieldBubble:
        (unit.id === 'knight' &&
          ((skillKind === 'super' && safeStep >= 7) ||
            (skillKind === 'passive' && tier2Passive && safeStep >= 6))) ||
        (unit.id === 'e403' && skillKind === 'passive' && tier2Passive && safeStep >= 6),
      showRageAura: unit.id === 'barbarian' && skillKind === 'passive' && safeStep >= 5,
      calloutKind:
        (unit.id === 'barbarian' && skillKind === 'passive' && safeStep >= 1 && safeStep <= 4) ||
        (unit.id === 'rzr' && skillKind === 'passive' && safeStep >= 1 && safeStep <= 6)
          ? 'angry'
          : undefined,
      archerStacks:
        unit.id === 'archer' && skillKind === 'passive'
          ? tier2Passive
            ? Math.min(6, Math.floor(safeStep / 2) + 1)
            : Math.min(4, Math.floor(safeStep / 3) + 1)
          : 0,
    });

    // Tier 3 Assassin / .exe Super: 2 clones teleport to empty hexes beside secondary targets
    if (
      (unit.id === 'assassin' || unit.id === 'exe') &&
      skillKind === 'super' &&
      tier3Super &&
      safeStep >= (unit.id === 'exe' ? 3 : 5) &&
      safeStep <= (unit.id === 'exe' ? 9 : 10)
    ) {
      assassinCloneStrikes.forEach(({ targetHex, emptyBehindHex }, idx) => {
        const clonePt = hexToPixel(emptyBehindHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
        actors.push({
          key: `shadow_clone_${idx}`,
          x: clonePt.x,
          y: clonePt.y,
          unit,
          facing: getHexFacingDirection(emptyBehindHex, targetHex, SHOWCASE_HEX_RADIUS),
          animState: unit.id === 'exe' && safeStep >= 8 ? 'idle' : 'super',
          animFrame: unit.id === 'exe' && safeStep >= 8 ? (safeStep - 8) % 8 : safeStep,
          role: 'clone',
          alpha: unit.id === 'exe' ? 1.0 : 0.68,
          hitAge: -1,
          dmgText: '',
          badge: safeStep <= (unit.id === 'exe' ? 9 : 8) ? 'CLONE' : undefined,
        });
      });
    }

    // Allied units for Knight / E-403 showcase (shows adjacent allies behind vanguard & Tier 3 Team Bubbles)
    const allyRoster: Array<UnitDef['id']> = ['archer', 'mage', 'assassin'];
    allyHexes.forEach((aHex, idx) => {
      const aPt = hexToPixel(aHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const allyGainedBubble =
        (unit.id === 'knight' || unit.id === 'e403') &&
        skillKind === 'super' &&
        tier3Super &&
        safeStep >= 8;
      actors.push({
        key: `ally_${idx}`,
        x: aPt.x,
        y: aPt.y,
        unit: unitMap[allyRoster[idx % allyRoster.length]] ?? BATTLER_UNITS[3],
        facing: direction,
        animState: idx === 0 ? 'attack' : 'idle',
        animFrame: safeStep % 8,
        role: 'ally',
        hitAge: -1,
        dmgText: '',
        showShieldBubble: allyGainedBubble,
        badge: allyGainedBubble && safeStep <= 10 ? 'BUBBLED' : undefined,
      });
    });

    // Enemy units on hexes
    const enemyPool: Array<UnitDef['id']> = ['knight', 'barbarian', 'archer', 'mage', 'assassin'];
    enemyHexes.forEach((eh, idx) => {
      const pt = hexToPixel(eh, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const st = getHexEffectState(eh);
      const isHitAnim = st.hitAge >= 0 && st.hitAge <= 4;
      let joltX = 0;
      let joltY = 0;
      if (st.hitAge >= 0 && st.hitAge <= 2 && unit.id !== 'knight' && unit.id !== 'e403') {
        const push =
          (3 - st.hitAge) *
          ((unit.id === 'assassin' || unit.id === 'exe') && skillKind === 'super' ? 2.6 : 1.45);
        const dx = pt.x - casterPt.x;
        const dy = pt.y - casterPt.y;
        const m = Math.hypot(dx, dy) || 1;
        joltX = (dx / m) * push;
        joltY = (dy / m) * push;
      }

      const enemyFacing = getHexFacingDirection(eh, casterOriginHex, SHOWCASE_HEX_RADIUS);
      const dmgText = (() => {
        if (unit.id === 'knight' || unit.id === 'e403') {
          return '';
        }
        if (unit.id === 'barbarian' || unit.id === 'rzr') {
          return skillKind === 'passive'
            ? tier2Passive
              ? '-128'
              : '-108'
            : tier3Super
            ? '-265'
            : '-165';
        }
        if (unit.id === 'assassin' || unit.id === 'exe') {
          return skillKind === 'passive'
            ? ''
            : !hexEquals(eh, assassinPrimaryEnemy)
            ? '-145 CLONE!'
            : '-195';
        }
        if (unit.id === 'archer' || unit.id === 'strider') {
          return skillKind === 'passive'
            ? tier2Passive
              ? unit.id === 'strider'
                ? '-66 / -40'
                : '-64 / -36'
              : unit.id === 'strider'
              ? '-66'
              : '-64'
            : tier3Super
            ? '-145 PIERCE!'
            : '-105';
        }
        // Z4P & Mage
        if (unit.id === 'z4p') {
          if (skillKind === 'passive') {
            return hexEquals(eh, { q: 0, r: 0 })
              ? '-38'
              : tier2Passive
              ? '-34'
              : '-26';
          }
          return hexEquals(eh, { q: 0, r: 0 })
            ? tier3Super
              ? '-175'
              : '-135'
            : tier3Super
            ? '-110'
            : '-80';
        }
        if (skillKind === 'passive') {
          return hexEquals(eh, { q: 0, r: 0 })
            ? '-58'
            : tier2Passive
            ? '-38'
            : '-26';
        }
        return hexEquals(eh, { q: 0, r: 0 }) ? '-145' : '-85';
      })();

      const showTauntedCallout =
        (unit.id === 'knight' || unit.id === 'e403') &&
        skillKind === 'passive' &&
        st.badge === 'TAUNTED';
      const enemyStatusKind: StatusEffectKind | undefined =
        skillKind === 'super' && st.inZone && (st.hitAge >= 0 || inFrozenZonePhase)
          ? unit.id === 'mage'
            ? 'frozen'
            : unit.id === 'z4p'
            ? 'paralyzed'
            : undefined
          : undefined;
      actors.push({
        key: hexKey(eh),
        x: pt.x + joltX,
        y: pt.y + joltY,
        unit: unitMap[enemyPool[idx % enemyPool.length]] ?? BATTLER_UNITS[0],
        facing: enemyFacing,
        animState: enemyStatusKind === 'frozen' ? 'idle' : isHitAnim ? 'hit' : 'idle',
        animFrame:
          enemyStatusKind === 'frozen'
            ? 0
            : isHitAnim
            ? Math.min(7, st.hitAge + 1)
            : safeStep % 8,
        role: 'enemy',
        hitAge: st.hitAge,
        dmgText,
        badge: showTauntedCallout ? undefined : st.badge,
        calloutKind: showTauntedCallout ? 'taunted' : undefined,
        statusKind: enemyStatusKind,
      });
    });

    actors.sort((a, b) => a.y - b.y);
    ctx.imageSmoothingEnabled = false;
    const unitScale = 0.72;

    for (const actor of actors) {
      // Base team ring
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 13, 18, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle =
        actor.role === 'caster' || actor.role === 'clone'
          ? 'rgba(52, 211, 153, 0.28)'
          : actor.role === 'ally'
          ? 'rgba(56, 189, 248, 0.26)'
          : 'rgba(244, 63, 94, 0.24)';
      ctx.fill();

      const sprite = actor.unit.drawFn(
        actor.facing,
        actor.animState,
        actor.animFrame,
        actor.unit.id === 'e403' && actor.showShieldBubble && actor.animState !== 'super'
          ? { hasShield: true }
          : undefined
      );
      const dw = Math.round(sprite.width * unitScale);
      const dh = Math.round(sprite.height * unitScale);
      const drawX = Math.round(actor.x - dw / 2);
      const drawY = Math.round(actor.y - dh * 0.64);

      const rageSprites = actor.showRageAura
        ? drawBarbarianRageFlameSprites(safeStep % 8)
        : null;
      const archerWisps =
        actor.archerStacks && actor.archerStacks > 0
          ? drawArcherRapidWispSprites(Math.min(4, actor.archerStacks), safeStep % 8)
          : null;
      const statusSprites = actor.statusKind
        ? getStatusEffectLayeredSprites(
            actor.statusKind,
            inFrozenZonePhase ? Math.floor(zoneElapsedMs / 120) % 8 : safeStep % 8
          )
        : null;

      if (rageSprites) ctx.drawImage(rageSprites.bg, drawX, drawY, dw, dh);
      if (archerWisps) ctx.drawImage(archerWisps.bg, drawX, drawY, dw, dh);
      if (statusSprites) ctx.drawImage(statusSprites.bg, drawX, drawY, dw, dh);

      ctx.save();
      if (actor.alpha !== undefined && actor.alpha < 1) {
        ctx.globalAlpha = actor.alpha;
      }
      ctx.drawImage(sprite, drawX, drawY, dw, dh);
      ctx.restore();

      if (rageSprites) ctx.drawImage(rageSprites.fg, drawX, drawY, dw, dh);
      if (archerWisps) ctx.drawImage(archerWisps.fg, drawX, drawY, dw, dh);
      if (statusSprites) ctx.drawImage(statusSprites.fg, drawX, drawY, dw, dh);

      // Barrier Bubble (Red for E-403, Blue for Knight & Tier 3 adjacent allies)
      if (
        actor.showShieldBubble &&
        !(actor.role === 'caster' && actor.animState === 'super' && actor.animFrame >= 7)
      ) {
        const frames = unit.id === 'e403' ? RED_BARRIER_BUBBLE_FRAMES : BARRIER_BUBBLE_FRAMES;
        const bubble = frames[safeStep % frames.length];
        ctx.drawImage(bubble, drawX, drawY, dw, dh);
      }

      // Enemy / Ally HP bar
      if (actor.role === 'enemy' || actor.role === 'ally') {
        const barW = 34;
        const bx = Math.round(actor.x - barW / 2);
        const by = Math.round(drawY - 5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 1, by - 1, barW + 2, 5);
        const hpRatio = actor.role === 'ally' ? 1 : actor.hitAge >= 0 ? 0.58 : 1.0;
        ctx.fillStyle =
          actor.role === 'ally'
            ? '#38bdf8'
            : actor.hitAge >= 0 && actor.hitAge <= 1
            ? '#ffffff'
            : '#ef4444';
        ctx.fillRect(bx, by, Math.round(barW * hpRatio), 3);
      }

      // Unit Callout Effect (Taunted ! or Angry Passive) anchored to unit head
      if (actor.calloutKind) {
        const calloutCanvas =
          actor.calloutKind === 'taunted'
            ? drawTauntedCalloutEffect(safeStep)
            : drawAngryCalloutEffect(Math.max(0, safeStep - 1));
        const anchor = getCalloutAnchor(actor.calloutKind);
        const tipX = Math.round(actor.x + 10);
        const tipY = Math.round(actor.y - 31);
        ctx.drawImage(calloutCanvas, tipX - anchor.x, tipY - anchor.y);
      }

      // Status Badge (TAUNTED, STUNNED, PARALYZED, BUBBLED, FROZEN, DECOY, CLONE)
      if (actor.badge) {
        ctx.save();
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fillText(actor.badge, actor.x + 1, drawY - 9);
        ctx.fillStyle =
          actor.badge === 'TAUNTED' || actor.badge === 'BUBBLED'
            ? unit.id === 'e403'
              ? '#f87171'
              : '#38bdf8'
            : actor.badge === 'STUNNED'
            ? '#fbbf24'
            : actor.badge === 'PARALYZED'
            ? '#93c5fd'
            : actor.badge === 'FROZEN'
            ? '#bae6fd'
            : unit.id === 'exe'
            ? '#5eead4'
            : '#c084fc';
        ctx.fillText(actor.badge, actor.x, drawY - 10);
        ctx.restore();
      }
    }

    // 3. Draw Board-Scale Effects, Projectiles & Special Callouts
    const effSize = Math.round(SHOWCASE_HEX_RADIUS * 5.3);

    // Barbarian Tier 2 Cleaving Bloodlust + Whirlwind Spin Board Effect (+ Tier 3 enhancement)
    if (unit.id === 'barbarian') {
      if (skillKind === 'passive') {
        // Tier 2 Cleaving Bloodlust crimson slash flash on steps 8 & 9
        if (tier2Passive && (safeStep === 8 || safeStep === 9)) {
          ctx.save();
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 4, 46, dirRad - 1.05, dirRad + 1.05);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 4, 48, dirRad - 0.85, dirRad + 0.85);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        const effCanvas = drawBarbarianWhirlwindBoardEffect(safeStep, direction);
        ctx.drawImage(
          effCanvas,
          Math.round(casterPt.x - effSize / 2),
          Math.round(casterPt.y - effSize / 2),
          effSize,
          effSize
        );
        // Tier 3: Outer Ring-2 Tempest Cyclone Wave
        if (tier3Super && safeStep >= 2 && safeStep <= 10) {
          const lead = (whirlwindLeadAngle ?? dirRad) + 0.4;
          ctx.save();
          ctx.globalAlpha = safeStep >= 9 ? 0.55 : 0.88;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 2, SHOWCASE_HEX_RADIUS * 2.08, lead - 2.3, lead);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 2, SHOWCASE_HEX_RADIUS * 2.13, lead - 1.8, lead);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // RZR Frenzy red saw sweep and Core Split Saw multi-blade red board effect
    if (unit.id === 'rzr') {
      if (skillKind === 'passive') {
        if (safeStep === 8 || safeStep === 9) {
          ctx.save();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 4, 46, dirRad - 1.12, dirRad + 1.12);
          ctx.stroke();
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(casterPt.x, casterPt.y - 4, 49, dirRad - 0.9, dirRad + 0.9);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        const rawEffCanvas = drawRzrSawstormBoardEffect(safeStep, direction);
        const bodyMask = drawRzrBodyMask(casterFacing, casterAnimState, casterAnimFrame);
        const maskDw = Math.round(bodyMask.width * unitScale);
        const maskDh = Math.round(bodyMask.height * unitScale);
        const maskDrawX = Math.round(casterDrawX - maskDw / 2);
        const maskDrawY = Math.round(casterDrawY - maskDh * 0.64);
        const effDrawX = Math.round(casterPt.x - effSize / 2);
        const effDrawY = Math.round(casterPt.y - effSize / 2);
        const effCanvas = maskBoardEffectBehindBody(
          rawEffCanvas,
          bodyMask,
          effDrawX,
          effDrawY,
          effSize,
          effSize,
          maskDrawX,
          maskDrawY,
          maskDw,
          maskDh
        );
        ctx.drawImage(effCanvas, effDrawX, effDrawY, effSize, effSize);
        // Tier 3: Outer Ring-2 multi-blade red saw arcs
        if (tier3Super && safeStep >= 2 && safeStep <= 10) {
          const baseLead = dirRad - 0.65 - (safeStep - 2) * 0.28;
          ctx.save();
          ctx.globalAlpha = safeStep >= 9 ? 0.55 : 0.88;
          ctx.lineCap = 'round';
          for (let b = 0; b < 4; b++) {
            const lead = baseLead + (b * Math.PI) / 2;
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 4.6;
            ctx.beginPath();
            ctx.arc(casterPt.x, casterPt.y - 2, SHOWCASE_HEX_RADIUS * 2.08, lead - 0.9, lead);
            ctx.stroke();
            ctx.strokeStyle = '#fecaca';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(casterPt.x, casterPt.y - 2, SHOWCASE_HEX_RADIUS * 2.13, lead - 0.65, lead);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // Shadow Assassin & .exe Super Board Effects centered on target hex (+ Tier 3 single-target clones)
    if (
      (unit.id === 'assassin' || unit.id === 'exe') &&
      skillKind === 'super' &&
      safeStep >= (unit.id === 'exe' ? 3 : 4)
    ) {
      const primaryPt = hexToPixel(assassinPrimaryEnemy, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
      const mainSlash =
        unit.id === 'exe'
          ? drawExeCyberSlashBoardEffect(safeStep, casterFacing)
          : drawAssassinShadowSlashBoardEffect(safeStep, casterFacing);
      ctx.drawImage(
        mainSlash,
        Math.round(primaryPt.x - effSize / 2),
        Math.round(primaryPt.y - effSize / 2),
        effSize,
        effSize
      );
      if (tier3Super) {
        assassinCloneStrikes.forEach(({ targetHex, emptyBehindHex }) => {
          const tPt = hexToPixel(targetHex, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
          const cloneFacing = getHexFacingDirection(emptyBehindHex, targetHex, SHOWCASE_HEX_RADIUS);
          const cloneSlash =
            unit.id === 'exe'
              ? drawExeCyberSlashBoardEffect(safeStep, cloneFacing)
              : drawAssassinShadowSlashBoardEffect(safeStep, cloneFacing);
          ctx.save();
          ctx.globalAlpha = 0.78;
          ctx.drawImage(
            cloneSlash,
            Math.round(tPt.x - effSize / 2),
            Math.round(tPt.y - effSize / 2),
            effSize,
            effSize
          );
          ctx.restore();
        });
      }
    }

    // Archer Pixel-Art Arrow Flights (Passive) & Golden Lightning Arrows Board Effect (Super)
    if (unit.id === 'archer') {
      if (skillKind === 'passive' && safeStep >= 1) {
        const arrowDef = PROJECTILES.find((p) => p.id === 'archer_arrow');
        if (arrowDef) {
          const cycleProgress = (safeStep % 2) * 0.48 + 0.25;
          const dist = cycleProgress * SHOWCASE_HEX_RADIUS * 3.1;
          const ax = casterPt.x + Math.cos(dirRad) * dist;
          const ay = casterPt.y - 6 + Math.sin(dirRad) * dist;
          const arrowSprite = arrowDef.drawFn(direction, 'flight', safeStep % 8);
          ctx.drawImage(arrowSprite, Math.round(ax - 24), Math.round(ay - 24), 48, 48);
          if (tier2Passive && safeStep >= 4) {
            const echoDist = Math.max(12, dist - 22);
            const ex = casterPt.x + Math.cos(dirRad) * echoDist;
            const ey = casterPt.y - 6 + Math.sin(dirRad) * echoDist;
            ctx.save();
            ctx.globalAlpha = 0.82;
            ctx.drawImage(arrowSprite, Math.round(ex - 22), Math.round(ey - 22), 44, 44);
            ctx.restore();
          }
        }
      } else if (skillKind === 'super') {
        const effCanvas = drawArcherLightningArrowsBoardEffect(
          safeStep,
          direction,
          tier3Super ? 3 : 1
        );
        const effSize = Math.round(SHOWCASE_HEX_RADIUS * 6.4);
        const bowOff = getArcherSuperBowTipOffset(direction, safeStep, unitScale, 0.64);
        const bpShift = 23.5 * (effSize / BOARD_EFFECT_BLUEPRINT);
        const effCx = casterPt.x + bowOff.dxPx + Math.cos(dirRad) * bpShift;
        const effCy = casterPt.y + bowOff.dyPx + Math.sin(dirRad) * bpShift;
        ctx.drawImage(
          effCanvas,
          Math.round(effCx - effSize / 2),
          Math.round(effCy - effSize / 2),
          effSize,
          effSize
        );
      }
    }

    // ==> Strider Plasma Laser Flights (Passive) & Tri-Piercing Volley Board Effect (Super)
    if (unit.id === 'strider') {
      if (skillKind === 'passive' && safeStep >= 1) {
        const plasmaDef = PROJECTILES.find((p) => p.id === 'plasma_laser');
        if (plasmaDef) {
          const cycleProgress = (safeStep % 2) * 0.48 + 0.25;
          const dist = cycleProgress * SHOWCASE_HEX_RADIUS * 3.1;
          const ax = casterPt.x + Math.cos(dirRad) * dist;
          const ay = casterPt.y - 7 + Math.sin(dirRad) * dist;
          const plasmaSprite = plasmaDef.drawFn(direction, 'flight', safeStep % 8);
          ctx.drawImage(plasmaSprite, Math.round(ax - 24), Math.round(ay - 24), 48, 48);
          if (tier2Passive && safeStep >= 4) {
            const echoDist = Math.max(12, dist - 22);
            const ex = casterPt.x + Math.cos(dirRad) * echoDist;
            const ey = casterPt.y - 7 + Math.sin(dirRad) * echoDist;
            ctx.save();
            ctx.globalAlpha = 0.86;
            ctx.drawImage(plasmaSprite, Math.round(ex - 22), Math.round(ey - 22), 44, 44);
            ctx.restore();
          }
        }
      } else if (skillKind === 'super') {
        const effCanvas = drawStriderPlasmaVolleyBoardEffect(
          safeStep,
          direction,
          tier3Super ? 3 : 1
        );
        const effSize = Math.round(SHOWCASE_HEX_RADIUS * 6.4);
        const effCx = casterPt.x + Math.cos(dirRad) * SHOWCASE_HEX_RADIUS * 2.8;
        const effCy = casterPt.y + Math.sin(dirRad) * SHOWCASE_HEX_RADIUS * 2.8;
        ctx.drawImage(
          effCanvas,
          Math.round(effCx - effSize / 2),
          Math.round(effCy - effSize / 2),
          effSize,
          effSize
        );
      }
    }

    // Z4P Drone Lightning Flights + Chain Lightning (Passive) & Thunder Signal (Super)
    if (unit.id === 'z4p') {
      if (skillKind === 'passive') {
        if (safeStep <= 1) {
          const zapProj = PROJECTILES.find((p) => p.id === 'lightning_bolt');
          if (zapProj) {
            const t = safeStep === 0 ? 0.34 : 0.8;
            const fx = casterPt.x + (BOARD_ORIGIN.x - casterPt.x) * t;
            const fy = casterPt.y - 8 + (BOARD_ORIGIN.y - 2 - (casterPt.y - 8)) * t;
            const sprite = zapProj.drawFn(direction, 'flight', safeStep % 8);
            ctx.drawImage(sprite, Math.round(fx - 26), Math.round(fy - 26), 52, 52);
          }
        } else {
          const effFrame = safeStep - 2;
          const effCanvas = drawZ4pChainLightningBoardEffect(
            effFrame,
            direction,
            tier2Passive ? 2 : 1
          );
          ctx.drawImage(
            effCanvas,
            Math.round(BOARD_ORIGIN.x - effSize / 2),
            Math.round(BOARD_ORIGIN.y - effSize / 2),
            effSize,
            effSize
          );
        }
      } else {
        const effCanvas = inFrozenZonePhase
          ? drawThunderZoneBoardEffect(Math.floor(zoneElapsedMs / 140) % 24)
          : drawZ4pThunderSignalBoardEffect(
              safeStep,
              direction,
              tier3Super ? 3 : 1
            );
        const effDrawX = Math.round(BOARD_ORIGIN.x - effSize / 2);
        const effDrawY = Math.round(BOARD_ORIGIN.y - effSize / 2);
        ctx.drawImage(effCanvas, effDrawX, effDrawY, effSize, effSize);

        if (!inFrozenZonePhase) {
          if (safeStep >= 3 && safeStep <= 9) {
            const tipOff = getZ4pSuperTipOffset(direction, safeStep, unitScale, 0.64);
            const beamSprite = drawZ4pCasterSignalBeam(safeStep);
            const bw = Math.round(effSize * (24 / BOARD_EFFECT_BLUEPRINT));
            const bh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
            ctx.drawImage(
              beamSprite,
              Math.round(casterPt.x + tipOff.dxPx - bw / 2),
              Math.round(casterPt.y + tipOff.dyPx - bh + 4),
              bw,
              bh
            );
          }
          if (safeStep >= 4 && safeStep <= 8) {
            const skySprite = drawZ4pSkyPillarExtension(
              safeStep,
              tier3Super ? 3 : 1
            );
            const sw = Math.round(effSize * (32 / BOARD_EFFECT_BLUEPRINT));
            const sh = Math.round(effSize * (56 / BOARD_EFFECT_BLUEPRINT));
            ctx.drawImage(
              skySprite,
              Math.round(BOARD_ORIGIN.x - sw / 2),
              Math.round(effDrawY - sh + 3),
              sw,
              sh
            );
          }
        }
      }
    }

    // Mage Fireball Cascade + Glacial Nova Board Effects
    if (unit.id === 'mage') {
      if (skillKind === 'passive') {
        if (safeStep <= 1) {
          const fireProj = PROJECTILES.find((p) => p.id === 'fire_bolt');
          if (fireProj) {
            const t = safeStep === 0 ? 0.32 : 0.78;
            const fx = casterPt.x + (BOARD_ORIGIN.x - casterPt.x) * t;
            const fy = casterPt.y - 10 + (BOARD_ORIGIN.y - 2 - (casterPt.y - 10)) * t;
            const sprite = fireProj.drawFn(direction, 'flight', safeStep % 8);
            ctx.drawImage(sprite, Math.round(fx - 26), Math.round(fy - 26), 52, 52);
          }
        } else {
          const effFrame = safeStep - 2;
          const effCanvas = drawFireballSpreadBoardEffect(
            effFrame,
            direction,
            tier2Passive ? 2 : 1
          );
          ctx.drawImage(
            effCanvas,
            Math.round(BOARD_ORIGIN.x - effSize / 2),
            Math.round(BOARD_ORIGIN.y - effSize / 2),
            effSize,
            effSize
          );
        }
      } else {
        const isGlacierFalling =
          !inFrozenZonePhase && (safeStep === 4 || safeStep === 5);
        const effCanvas = inFrozenZonePhase
          ? drawFrozenZoneBoardEffect(Math.floor(zoneElapsedMs / 140) % 8)
          : drawGlacierImpactBoardEffect(
              safeStep,
              tier3Super ? 3 : 1,
              direction,
              !isGlacierFalling
            );
        ctx.drawImage(
          effCanvas,
          Math.round(BOARD_ORIGIN.x - effSize / 2),
          Math.round(BOARD_ORIGIN.y - effSize / 2),
          effSize,
          effSize
        );
        if (isGlacierFalling) {
          const fallingSprite = drawFallingGlacierSprite(direction);
          const fallCos = Math.cos(dirRad);
          const fallSide = Math.abs(fallCos) > 0.25 ? Math.sign(fallCos) : 1;
          const fw = Math.round(effSize * (40 / BOARD_EFFECT_BLUEPRINT));
          const fh = Math.round(effSize * (48 / BOARD_EFFECT_BLUEPRINT));
          const skyLiftY =
            safeStep === 4 ? SHOWCASE_HEX_RADIUS * 3.7 : SHOWCASE_HEX_RADIUS * 1.75;
          const skyShiftX =
            -fallSide *
            (safeStep === 4 ? SHOWCASE_HEX_RADIUS * 1.05 : SHOWCASE_HEX_RADIUS * 0.45);
          ctx.drawImage(
            fallingSprite,
            Math.round(BOARD_ORIGIN.x + skyShiftX - fw / 2),
            Math.round(BOARD_ORIGIN.y - skyLiftY - fh * 0.85),
            fw,
            fh
          );
        }
      }
    }

    // 4. Floating Skill Callout & Damage Numbers
    const callout = (() => {
      if (inFrozenZonePhase) {
        const rem = ((zoneDurationMs - zoneElapsedMs) / 1000).toFixed(1);
        return unit.id === 'z4p'
          ? { text: `ELECTRO ZONE · ${rem}s`, color: '#67e8f9' }
          : { text: `FROZEN ZONE · ${rem}s`, color: '#7dd3fc' };
      }
      if (unit.id === 'e403') {
        if (skillKind === 'passive' && safeStep >= 5 && safeStep <= 9) {
          return {
            text: tier2Passive ? 'PROVOCATION II (ALARM)!' : 'PROVOCATION ALARM!',
            color: '#f87171',
          };
        }
        if (skillKind === 'super' && safeStep >= 6 && safeStep <= 10) {
          return {
            text: tier3Super ? 'AEGIS BARRIER III!' : 'AEGIS BARRIER!',
            color: '#f87171',
          };
        }
      }
      if (unit.id === 'rzr') {
        if (skillKind === 'passive' && safeStep >= 1 && safeStep <= 9) {
          return {
            text: tier2Passive ? 'FRENZY II (OVERDRIVE)!' : 'FRENZY OVERDRIVE!',
            color: '#f87171',
          };
        }
        if (skillKind === 'super' && safeStep >= 3 && safeStep <= 9) {
          return {
            text: tier3Super ? 'CORE SPLIT SAW III!' : 'CORE SPLIT SAW!',
            color: '#f87171',
          };
        }
      }
      if (unit.id === 'knight') {
        if (skillKind === 'passive' && safeStep >= 5 && safeStep <= 9) {
          return {
            text: tier2Passive ? 'PROVOCATION II (+GUARD)!' : 'PROVOCATION!',
            color: tier2Passive ? '#fbbf24' : '#38bdf8',
          };
        }
        if (skillKind === 'super' && safeStep >= 6 && safeStep <= 10) {
          return {
            text: tier3Super ? 'AEGIS SLAM III!' : 'AEGIS SLAM!',
            color: tier3Super ? '#93c5fd' : '#7dd3fc',
          };
        }
      }
      if (unit.id === 'barbarian') {
        if (skillKind === 'passive' && safeStep >= 1 && safeStep <= 9) {
          return {
            text: tier2Passive ? 'WOLFBLOOD RAGE II!' : 'WOLFBLOOD RAGE!',
            color: tier2Passive ? '#fbbf24' : '#f87171',
          };
        }
        if (skillKind === 'super' && safeStep >= 2 && safeStep <= 10) {
          return {
            text: tier3Super ? 'WHIRLWIND III!' : 'WHIRLWIND CLEAVE!',
            color: '#fbbf24',
          };
        }
      }
      if (unit.id === 'assassin') {
        if (skillKind === 'passive' && safeStep >= 1 && safeStep <= 10) {
          return {
            text: tier2Passive ? 'VANISH II (STEALTH)' : 'VANISH (INVISIBLE)',
            color: '#c084fc',
          };
        }
        if (skillKind === 'super' && safeStep >= 5 && safeStep <= 10) {
          return {
            text: tier3Super ? 'SHADOW SLASH III (CLONES)!' : 'SHADOW SLASH!',
            color: '#c084fc',
          };
        }
      }
      if (unit.id === 'exe') {
        if (skillKind === 'passive' && safeStep >= 1 && safeStep <= 6) {
          return {
            text: tier2Passive ? 'VANISH II (SCANLINE)' : 'VANISH (DITHER)',
            color: '#5eead4',
          };
        }
        if (skillKind === 'super' && safeStep >= 4 && safeStep <= 9) {
          return {
            text:
              safeStep >= 7
                ? tier3Super
                  ? 'BSOD BREAK III!'
                  : 'BSOD BREAK!'
                : tier3Super
                ? 'PORTAL BSOD III :('
                : 'FATAL BSOD :(',
            color: safeStep >= 7 ? '#5eead4' : '#60a5fa',
          };
        }
      }
      if (unit.id === 'archer') {
        if (skillKind === 'passive' && safeStep >= 1) {
          const stk = tier2Passive
            ? Math.min(6, Math.floor(safeStep / 2) + 1)
            : Math.min(4, Math.floor(safeStep / 3) + 1);
          return {
            text: tier2Passive ? `RAPID RHYTHM II (x${stk})!` : `RAPID RHYTHM x${stk}`,
            color: '#facc15',
          };
        }
        if (skillKind === 'super' && safeStep >= 7 && safeStep <= 11) {
          return {
            text: tier3Super ? 'GOLDEN LIGHTNING STORM III!' : 'LIGHTNING VOLLEY!',
            color: '#fde047',
          };
        }
      }
      if (unit.id === 'strider') {
        if (skillKind === 'passive') {
          const notch = safeStep < 2 ? 1 : safeStep < 4 ? 2 : safeStep < 6 ? 3 : 4;
          return {
            text: tier2Passive
              ? `RAPID RHYTHM II (${notch}/4)`
              : notch === 4
              ? 'RAPID RHYTHM 4/4 FULL!'
              : `RAPID RHYTHM ${notch}/4`,
            color: notch === 4 ? '#5eead4' : '#2dd4bf',
          };
        }
        if (skillKind === 'super' && safeStep >= 6 && safeStep <= 10) {
          return {
            text: tier3Super ? 'PLASMA OVERLOAD III!' : 'TRI-PIERCING VOLLEY!',
            color: '#5eead4',
          };
        }
      }
      if (unit.id === 'z4p') {
        if (skillKind === 'passive' && safeStep >= 2 && safeStep <= 10) {
          return {
            text: tier2Passive ? 'CHAIN LIGHTNING II!' : 'CHAIN LIGHTNING!',
            color: '#93c5fd',
          };
        }
        if (skillKind === 'super') {
          if (safeStep >= 1 && safeStep <= 2) {
            return { text: 'ANCHORING & DOCKING...', color: '#60a5fa' };
          }
          if (safeStep >= 3 && safeStep <= 4) {
            return { text: 'SENDING THUNDER SIGNAL...', color: '#93c5fd' };
          }
          if (safeStep >= 5 && safeStep <= 11) {
            return {
              text: tier3Super ? 'THUNDER SIGNAL III!' : 'THUNDER SIGNAL!',
              color: '#dbeafe',
            };
          }
        }
      }
      if (unit.id === 'mage') {
        if (skillKind === 'passive' && safeStep >= 2 && safeStep <= 10) {
          return {
            text: tier2Passive ? 'FIERY CASCADE II!' : 'FIERY CASCADE!',
            color: '#fb923c',
          };
        }
        if (skillKind === 'super') {
          if (safeStep >= 1 && safeStep <= 3) {
            return { text: 'CASTING GLACIAL NOVA...', color: '#7dd3fc' };
          }
          if (safeStep >= 4 && safeStep <= 11) {
            return {
              text: tier3Super ? 'GLACIAL NOVA III!' : 'GLACIAL NOVA!',
              color: '#bae6fd',
            };
          }
        }
      }
      return null;
    })();

    if (callout) {
      ctx.save();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillText(callout.text, BOARD_ORIGIN.x + 1, 25);
      ctx.fillStyle = callout.color;
      ctx.fillText(callout.text, BOARD_ORIGIN.x, 24);
      ctx.restore();
    }

    for (const actor of actors) {
      if (actor.role !== 'enemy' || actor.hitAge < 0 || actor.hitAge > 4 || !actor.dmgText) {
        continue;
      }
      const lift = actor.hitAge * 2.6;
      const alpha = Math.max(0, 1 - actor.hitAge / 5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.88)';
      ctx.fillText(actor.dmgText, actor.x + 1, actor.y - 31 - lift);
      ctx.fillStyle =
        unit.id === 'mage' && skillKind === 'super'
          ? '#7dd3fc'
          : unit.id === 'z4p'
          ? '#93c5fd'
          : unit.id === 'assassin'
          ? '#e879f9'
          : unit.id === 'exe' || unit.id === 'strider'
          ? '#5eead4'
          : '#fbbf24';
      ctx.fillText(actor.dmgText, actor.x, actor.y - 32 - lift);
      ctx.restore();
    }

    // Barbarian Tier 2 Lifesteal popup
    if (
      unit.id === 'barbarian' &&
      skillKind === 'passive' &&
      tier2Passive &&
      (safeStep === 4 || safeStep === 7 || safeStep === 8)
    ) {
      ctx.save();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText('+22 HP', casterPt.x + 1, casterPt.y - 35);
      ctx.fillStyle = '#34d399';
      ctx.fillText('+22 HP', casterPt.x, casterPt.y - 36);
      ctx.restore();
    }
  }, [
    safeStep,
    direction,
    unit,
    skillKind,
    tier2Passive,
    tier3Super,
    showTargets,
    showOverlay,
    activeEnemies,
    boardLayout,
    unitMap,
    inFrozenZonePhase,
    zoneElapsedMs,
    zoneDurationMs,
  ]);

  const handleBoardClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * BOARD_W;
    const py = ((e.clientY - rect.top) / rect.height) * BOARD_H;
    const clicked = pixelToHex({ x: px, y: py }, SHOWCASE_HEX_RADIUS, BOARD_ORIGIN);
    if (
      hexDistance({ q: 0, r: 0 }, clicked) <= 2 &&
      !hexEquals(clicked, boardLayout.casterOriginHex) &&
      !boardLayout.allyKeySet.has(hexKey(clicked))
    ) {
      const k = hexKey(clicked);
      setShowTargets(true);
      setActiveEnemies((prev) => ({ ...prev, [k]: !prev[k] }));
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#262e40] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f1f5f9] text-balance">
            Unit Skills Board Showcase
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Preview how each unit&apos;s Passive and Super execute live on the tactical hex board, including Tier 2 Passive and Tier 3 Super upgrades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] font-mono tabular-nums">
          <span>{BATTLER_UNITS.length} Units</span>
          <span aria-hidden="true">·</span>
          <span>Passive (Tier 1 / Tier 2)</span>
          <span aria-hidden="true">·</span>
          <span>Super (Tier 1 / Tier 3)</span>
        </div>
      </div>

      {/* Main 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Unit Selector & Board Options */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-[#cbd5e1]">
              <span>Select Unit</span>
              <span className="font-mono text-[#64748b] tabular-nums">
                {BATTLER_UNITS.length} units
              </span>
            </div>
            <div className="space-y-3">
              {UNIT_FACTIONS.map((faction) => {
                const groupUnits = BATTLER_UNITS.filter((u) => u.faction === faction.id);
                if (groupUnits.length === 0) return null;
                return (
                  <div key={faction.id} className="space-y-1.5">
                    <div className="px-2 pt-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
                      <span
                        className={
                          faction.id === 'Machines'
                            ? 'text-orange-400'
                            : faction.id === 'NPC'
                            ? 'text-lime-400'
                            : 'text-sky-300'
                        }
                      >
                        {faction.label}
                      </span>
                      <span className="font-mono text-[#64748b] tabular-nums">
                        {groupUnits.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {groupUnits.map((u) => (
                        <UnitSkillRow
                          key={u.id}
                          unit={u}
                          active={u.id === unit.id}
                          onSelect={() => {
                            setSelectedUnitId(u.id);
                            resetPlayback();
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Board Controls & Direction */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                <Hexagon className="w-3.5 h-3.5 text-amber-400" />
                <span>Board Showcase Layers</span>
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              <button
                onClick={() => setShowTargets((v) => !v)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  showTargets
                    ? 'bg-[#1f293d] border-rose-500/50 text-white'
                    : 'bg-[#12161f] border-[#232a3b] text-[#94a3b8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-rose-400" />
                  <span>Enemy Formation</span>
                </span>
                <span className="font-mono text-[11px]">{showTargets ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={() => setShowOverlay((v) => !v)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                  showOverlay
                    ? 'bg-[#1f293d] border-amber-500/50 text-white'
                    : 'bg-[#12161f] border-[#232a3b] text-[#94a3b8]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  <span>Skill Range Highlights</span>
                </span>
                <span className="font-mono text-[11px]">{showOverlay ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  ALL_HEXES.forEach((h) => {
                    next[hexKey(h)] = true;
                  });
                  setShowTargets(true);
                  setActiveEnemies(next);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-[11px] font-medium text-[#cbd5e1] cursor-pointer"
              >
                Reset Targets
              </button>
              <button
                onClick={() => setActiveEnemies({})}
                className="px-2.5 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4761] text-[11px] font-medium text-[#94a3b8] hover:text-white cursor-pointer"
              >
                Clear Enemies
              </button>
            </div>

            {/* 8-Direction Facing */}
            <div className="space-y-1.5 pt-2 border-t border-[#262e40]">
              <span className="text-[11px] font-medium text-[#94a3b8]">
                Cast Facing Direction
              </span>
              <div className="grid grid-cols-4 gap-1">
                {DIRECTIONS_8.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDirection(d.id)}
                    className={`px-1.5 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                      direction === d.id
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-semibold'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {d.arrow} {d.id}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Center: Skill Switcher, Tier Toggles, Live Hex Board & Step Timeline */}
        <div className="lg:col-span-6 space-y-5">
          {/* Skill Type + Tier 2 / Tier 3 Toggle Bar */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Passive vs Super Selector */}
            <div className="inline-flex rounded-lg bg-[#12161f] border border-[#252d3f] p-1 gap-1">
              <button
                onClick={() => {
                  setSkillKind('passive');
                  resetPlayback();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  skillKind === 'passive'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Passive · {unit.passiveName}</span>
              </button>
              <button
                onClick={() => {
                  setSkillKind('super');
                  resetPlayback();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  skillKind === 'super'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Super · {unit.superName}</span>
              </button>
            </div>

            {/* Tier 2 Passive & Tier 3 Super Toggles */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  const next = !tier2Passive;
                  setTier2Passive(next);
                  setSkillKind('passive');
                  resetPlayback();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  tier2Passive
                    ? skillKind === 'passive'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-sky-500/10 border-sky-500/40 text-sky-300/80'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>Passive Tier 2: {tier2Passive ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={() => {
                  const next = !tier3Super;
                  setTier3Super(next);
                  setSkillKind('super');
                  resetPlayback();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  tier3Super
                    ? skillKind === 'super'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-amber-500/10 border-amber-500/40 text-amber-300/80'
                    : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Super Tier 3: {tier3Super ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>

          {/* Hex Board Playback & Canvas */}
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-xs font-medium text-[#e2e8f0] hover:border-[#3b4761] cursor-pointer"
                >
                  {playing ? (
                    <>
                      <Pause className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    resetPlayback();
                    setPlaying(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/50 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay {skillKind === 'passive' ? 'Passive' : 'Super'}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setStep((s) => (s - 1 + stepCount) % stepCount);
                    }}
                    title="Previous Step"
                    className="p-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setStep((s) => (s + 1) % stepCount);
                    }}
                    title="Next Step"
                    className="p-1.5 rounded-lg bg-[#12161f] border border-[#262e40] text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>FPS</span>
                <input
                  type="range"
                  min={4}
                  max={14}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-20 accent-emerald-500 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[#e2e8f0] w-5">
                  {fps}
                </span>
              </label>
            </div>

            <div className="rounded-xl border border-[#252d3f] bg-[#0f131c] overflow-hidden">
              <canvas
                ref={boardCanvasRef}
                width={BOARD_W}
                height={BOARD_H}
                onClick={handleBoardClick}
                className="w-full h-auto block cursor-pointer"
              />
              <div className="px-4 py-2.5 bg-[#12161f] border-t border-[#252d3f] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#94a3b8]">
                  Click surrounding hexes to toggle targets on the board.
                </span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {inFrozenZonePhase
                    ? `${unit.id === 'z4p' ? 'Electro Zone' : 'Frozen Zone'} · ${((zoneDurationMs - zoneElapsedMs) / 1000).toFixed(1)}s / 4.0s`
                    : `Step ${safeStep + 1}/${stepCount} · ${skillMeta.stepLabels[safeStep]}`}
                </span>
              </div>
            </div>

            {/* 12-Step Timeline Scrubbers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                <span>{skillMeta.title} Sequence</span>
                <span className="font-mono">Click step to inspect</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {skillMeta.stepLabels.map((lbl, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setPlaying(false);
                      setZoneElapsedMs(0);
                      setStep(idx);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      safeStep === idx
                        ? 'bg-[#1f293d] border-emerald-500 text-white'
                        : 'bg-[#12161f] border-[#252d3f] text-[#94a3b8] hover:border-[#3b4761]'
                    }`}
                  >
                    <div className="text-[10px] font-mono text-[#64748b]">
                      Step {idx + 1}
                    </div>
                    <div className="text-[11px] font-medium truncate">{lbl}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Active Skill Specs & Tier Upgrade Breakdown */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-5">
            <div className="space-y-1 border-b border-[#262e40] pb-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#f1f5f9]">{skillMeta.title}</h2>
                <span
                  className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                    (skillKind === 'passive' && tier2Passive) ||
                    (skillKind === 'super' && tier3Super)
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8]'
                  }`}
                >
                  {skillMeta.tierLabel}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#94a3b8]">
                <span>{unit.name}</span>
                <span aria-hidden="true">·</span>
                <span>{unit.role}</span>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Coverage</dt>
                <dd className="text-xs font-mono font-semibold text-amber-400">
                  {skillMeta.rangeText}
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Effect Output</dt>
                <dd className="text-xs font-mono font-semibold text-rose-400">
                  {skillMeta.outputText}
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Timing</dt>
                <dd className="text-xs font-mono font-semibold text-emerald-400">
                  {skillMeta.durationText}
                </dd>
              </div>
              <div className="bg-[#12161f] border border-[#232a3b] rounded-lg p-3 space-y-0.5">
                <dt className="text-[#64748b]">Category</dt>
                <dd className="text-xs font-mono font-semibold text-[#f1f5f9]">
                  {skillMeta.damageType}
                </dd>
              </div>
            </dl>

            <div className="space-y-2 text-xs text-[#cbd5e1] leading-relaxed">
              <p>{skillMeta.description}</p>
            </div>

            {/* Tier 2 / Tier 3 Upgrade Info Card */}
            <div
              className={`rounded-xl border p-4 space-y-2 transition-colors ${
                (skillKind === 'passive' && tier2Passive) ||
                (skillKind === 'super' && tier3Super)
                  ? 'bg-amber-500/10 border-amber-400/50'
                  : 'bg-[#12161f] border-[#232a3b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-amber-300">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{skillMeta.tierUpgradeTitle}</span>
                </span>
              </div>
              <p className="text-xs text-[#94a3b8] leading-relaxed">
                {skillMeta.tierUpgradeDesc}
              </p>
              <button
                onClick={() => {
                  if (skillKind === 'passive') setTier2Passive((v) => !v);
                  else setTier3Super((v) => !v);
                  resetPlayback();
                }}
                className="w-full mt-1 py-2 rounded-lg bg-[#181d29] border border-[#2d374e] hover:border-amber-400/60 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {skillKind === 'passive'
                  ? tier2Passive
                    ? 'Switch Back to Tier 1 Passive'
                    : 'Enable Tier 2 Passive'
                  : tier3Super
                  ? 'Switch Back to Tier 1 Super'
                  : 'Enable Tier 3 Super'}
              </button>
            </div>

            {/* Quick Switch to Unit's Companion Skill */}
            <div className="pt-2 border-t border-[#262e40] space-y-2">
              <span className="text-[11px] font-medium text-[#64748b]">
                Other Unit Skill
              </span>
              <button
                onClick={() => {
                  setSkillKind((k) => (k === 'passive' ? 'super' : 'passive'));
                  resetPlayback();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#12161f] border border-[#232a3b] hover:border-emerald-500/50 text-xs text-left transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium text-[#e2e8f0]">
                  <Swords className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {skillKind === 'passive'
                      ? `Super: ${unit.superName}`
                      : `Passive: ${unit.passiveName}`}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-emerald-400">View →</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const UnitSkillRow: React.FC<{
  unit: UnitDef;
  active: boolean;
  onSelect: () => void;
}> = ({ unit, active, onSelect }) => {
  const thumb = useMemo(() => unit.drawFn('SE', 'idle', 0), [unit]);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[#1f293d] border-emerald-500/60 text-white'
          : 'bg-[#12161f] border-[#232a3b] text-[#cbd5e1] hover:border-[#384561]'
      }`}
    >
      <div className="w-11 h-11 rounded-md checker-bg border border-[#262e40] flex items-center justify-center shrink-0 overflow-hidden">
        <DirectCanvas source={thumb} scale={0.42} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold truncate">{unit.name}</span>
          <span className="text-[10px] font-mono text-[#64748b] shrink-0">
            {unit.role}
          </span>
        </div>
        <div className="text-[11px] text-[#94a3b8] truncate">
          {unit.passiveName} · {unit.superName}
        </div>
      </div>
    </button>
  );
};
