/**
 * Procedural 8-Directional AutoBattler Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Standard 10-Animation System (8 frames per animation for smooth minor motion):
 * 1. IDLE    - gentle breathing, micro weight shift, ready stance, seamless loop
 * 2. MOVE    - hopping leap across hexes: crouch, push-off, rise, apex, descent, squash+dust, rebound, settle
 * 3. ATTACK  - wind-up draw, wind-up, wind-up peak, strike, impact, follow-through, recoil return, recover
 * 4. HIT     - hit snap, white flash (frames 2-3), recoil, brace, recover, shake-off, settle
 * 5. DEATH   - stagger, buckle, fall, collapse, lie flat, dim, fade to pile, resting pile
 * 6. PASSIVE - permanent trait stance & aura projection (8-frame seamless loop)
 * 7. SUPER   - gather, charge-up, bigger glow, peak pose, release, sustain, hold, recover
 * 8. LIFT    - picked up from bench/hex: calm, look up (!), stretch, taut grab, feet lift, sway L, sway R, ready
 * 9. FLOAT   - carried by cursor: 8-frame pendulum sway & dangle loop
 * 10. DROP   - released above tile: hang, slip, scared fall arms up, squash+dust, low rebound, stretch bounce, settle, ready
 */

import { Direction8, DIRECTION_MAP } from './directions';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawHeaterShieldAuraShape,
  drawLevelUpGlow,
  drawLevelUpSparkles,
  drawMeleeSwipeArc,
  drawRedBarrierBreakCanvas,
  drawRedBarrierBubble,
  drawShieldAuraSprite,
  drawValorLightMotes,
  isShieldAuraBehind,
  mirrorCanvasX,
} from './spriteVfx';
import { drawBarbarianDirectional } from './barbarianSprites';
import { drawAssassinDirectional } from './assassinSprites';
import { drawArcherDirectional } from './archerSprites';
import { drawMageDirectional } from './mageSprites';
import { drawE403Directional } from './e403Sprites';
import { drawRzrDirectional } from './rzrSprites';
import { drawExeDirectional } from './exeSprites';
import { drawStriderDirectional } from './striderSprites';
import { drawZ4pDirectional } from './z4pSprites';
import { drawGoblinLexDirectional } from './goblinLexSprites';
import {
  drawAngryTargetDummyDirectional,
  drawTargetDummyDirectional,
  drawTargetDummyShadowCanvas,
} from './targetDummySprites';
import {
  CampSitOptions,
  drawCampfireLogProp,
  drawRoastingMarshmallowStick,
  drawSeatedFrightenedArm,
  drawSeatedRestArm,
  drawSeatedWaveArm,
} from './campLogProp';

export {
  drawArcherDirectional,
  drawAngryTargetDummyDirectional,
  drawAssassinDirectional,
  drawBarbarianDirectional,
  drawE403Directional,
  drawExeDirectional,
  drawGoblinLexDirectional,
  drawMageDirectional,
  drawRzrDirectional,
  drawStriderDirectional,
  drawTargetDummyDirectional,
  drawTargetDummyShadowCanvas,
  drawZ4pDirectional,
  drawBarrierBreakCanvas,
  drawBlueBarrierBubble,
  drawRedBarrierBreakCanvas,
  drawRedBarrierBubble,
  drawHeaterShieldAuraShape,
  drawMeleeSwipeArc,
  drawShieldAuraSprite,
  isShieldAuraBehind,
  mirrorCanvasX,
};

export type AnimState =
  | 'idle'
  | 'move'
  | 'attack'
  | 'hit'
  | 'death'
  | 'passive'
  | 'super'
  | 'lift'
  | 'float'
  | 'drop'
  | 'level_up'
  | 'victory'
  | 'sit';

export const ANIM_STATE_META: {
  id: AnimState;
  label: string;
  summary: string;
  frameLabels: string[];
}[] = [
  {
    id: 'idle',
    label: '1. IDLE',
    summary: 'Gentle breathing, micro shoulder/weapon sway, ready stance, loops seamlessly.',
    frameLabels: [
      'Ready Stance',
      'Slight Shift',
      'Inhale Rise',
      'Breath Peak',
      'Hold Breath',
      'Exhale Drop',
      'Weapon Settle',
      'Loop Ready',
    ],
  },
  {
    id: 'move',
    label: '2. MOVE',
    summary: 'Hopping leap across hexes with anticipation crouch, air apex, squash landing + dust, rebound, and settle.',
    frameLabels: [
      'Crouch Prep',
      'Push-Off',
      'Air Ascent',
      'Leap Apex',
      'Descent Drop',
      'Squash + Dust',
      'Rebound',
      'Settle Stride',
    ],
  },
  {
    id: 'attack',
    label: '3. ATTACK',
    summary: 'Draw-back, wind-up, peak coil, strike, full impact cleave, follow-through, recoil return, and recover.',
    frameLabels: [
      'Draw Back',
      'Wind-Up',
      'Wind-Up Peak',
      'Strike Commit',
      'Impact Cleave',
      'Follow-Through',
      'Recoil Return',
      'Recover Guard',
    ],
  },
  {
    id: 'hit',
    label: '4. HIT',
    summary: 'Snap back, white flash hurt pose in frames 2–3, recoil stumble, brace, recover, shake-off, settle.',
    frameLabels: [
      'Hit Snap',
      'White Flash 1',
      'White Flash 2',
      'Recoil Back',
      'Brace Stumble',
      'Recover',
      'Shake Off',
      'Settle',
    ],
  },
  {
    id: 'death',
    label: '5. DEATH',
    summary: 'Stagger, buckle, fall, collapse, lie flat, dim, fade to small pile, final resting frame.',
    frameLabels: [
      'Stagger',
      'Buckle',
      'Fall',
      'Collapse',
      'Lie Flat',
      'Dimming',
      'Fade to Pile',
      'Resting Pile',
    ],
  },
  {
    id: 'passive',
    label: '6. PASSIVE',
    summary: '8-frame passive activation & signature aura loop.',
    frameLabels: [
      'Activate / Brace',
      'Surge Rise',
      'Aura Ignite',
      'Peak Stance',
      'Aura Pulse',
      'Flare Hold',
      'Sustain',
      'Loop Ready',
    ],
  },
  {
    id: 'super',
    label: '7. SUPER',
    summary: '12-frame signature ultimate: gather, charge-up, peak release, sustain burst, follow-through, and recover.',
    frameLabels: [
      'Gather',
      'Wind-Up',
      'Charge-Up',
      'Surge Rise',
      'Bigger Glow',
      'Peak Pose',
      'Release',
      'Sustain Burst',
      'Aftershock',
      'Hold',
      'Settle',
      'Recover',
    ],
  },
  {
    id: 'lift',
    label: '8. LIFT',
    summary: 'Picked up from above (defaults to facing you): calm, look up (!), stretch, taut grab, feet lift, swaying rise.',
    frameLabels: [
      'Calm Stand',
      'Look Up (!)',
      'Stretch Up',
      'Arm Taut',
      'Feet Lift',
      'Rise Sway L',
      'Rise Sway R',
      'Hanging Ready',
    ],
  },
  {
    id: 'float',
    label: '9. FLOAT',
    summary: 'Carried by cursor (defaults to facing you): 8-frame pendulum sway & dangle loop.',
    frameLabels: [
      'Sway Left',
      'Bob Up Left',
      'Bob Peak',
      'Cross Center',
      'Sway Right',
      'Bob Down Right',
      'Return Arc',
      'Sway Center',
    ],
  },
  {
    id: 'drop',
    label: '10. DROP',
    summary: 'Released above tile (defaults to facing away): hang, slip, scared fall, squash + dust, bounce, settle.',
    frameLabels: [
      'Hanging',
      'Slip Start',
      'Scared Fall',
      'Squash + Dust',
      'Low Rebound',
      'Stretch Bounce',
      'Settle',
      'Ready Stance',
    ],
  },
  {
    id: 'level_up',
    label: '11. LEVEL UP',
    summary: '8-frame upgrade sequence: crouch, float up glowing, unit-specific Valor/nano flavor (peak glow in frame 4), renewal flash + sparkles, float down, settle.',
    frameLabels: [
      'Crouch Ready',
      'Float + Glow',
      'Flavor Start',
      'Peak Glow',
      'Flavor Finish',
      'Renew Flash + Sparkles',
      'Float Down',
      'Land Settle',
    ],
  },
  {
    id: 'victory',
    label: '12. VICTORY',
    summary: '8-frame win celebration: cute, proud, and clear character pose at small size with unit-specific victory flair.',
    frameLabels: [
      'Prep / Wind-Up',
      'Highlight Peak',
      'Flourish 1',
      'Flourish 2',
      'Celebration 1',
      'Celebration 2',
      'Proud Settle',
      'Victory Hold',
    ],
  },
  {
    id: 'sit',
    label: '13. SIT',
    summary: 'Sitting calmly on a wooden campfire log with hands resting on knees and weapon(s) propped leaning against the log.',
    frameLabels: [
      'Camp Rest 1',
      'Camp Rest 2',
      'Inhale Rise',
      'Warm Peak',
      'Hold Warmth',
      'Exhale Drop',
      'Calm Gaze',
      'Loop Rest',
    ],
  },
];

export type UnitFaction = 'Humanity' | 'Machines' | 'NPC';

export const UNIT_FACTIONS: {
  id: UnitFaction;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'Humanity',
    label: 'Humanity',
    subtitle: 'Kingdom & arcane heroes wielding forged weapons and magic.',
  },
  {
    id: 'Machines',
    label: 'Machines',
    subtitle: 'Dark slate-teal armored biomimetic machines with glowing teal seams and integrated systems.',
  },
  {
    id: 'NPC',
    label: 'NPCs',
    subtitle: 'Neutral non-combatant creatures & roaming characters on the battlefield.',
  },
];

export interface UnitDef {
  id: string;
  name: string;
  title: string;
  faction: UnitFaction;
  conceptImageUrl?: string;
  role: 'Vanguard' | 'Tank' | 'Bruiser' | 'Assassin' | 'Ranger' | 'Mage' | 'AoE Controller';
  traits: string[];
  cost: number;
  cellW: number;
  cellH: number;
  framesPerAnim: number;
  animFrameCounts?: Partial<Record<AnimState, number>>;
  maxHp: number;
  maxMana: number;
  attackDmg: number;
  attackSpeed: number;
  attackRange: number;
  armor: number;
  attackName: string;
  attackDesc: string;
  attackFrameLabels?: string[];
  passiveName: string;
  passiveDesc: string;
  passiveFrameLabels?: string[];
  frontalReductionPct: number;
  superName: string;
  superDesc: string;
  superFrameLabels?: string[];
  designSpecs: string[];
  drawFn: (
    dir: Direction8,
    state: AnimState,
    frame: number,
    options?: {
      hasShield?: boolean;
      hideCarryUfo?: boolean;
      rapidStacks?: number;
      sirenActive?: boolean;
    } & CampSitOptions
  ) => HTMLCanvasElement;
}

export function getUnitAnimFrameCount(unit: UnitDef, state: AnimState): number {
  return unit.animFrameCounts?.[state] ?? unit.framesPerAnim;
}

// -------------------------------------------------------------
// KNIGHT PALETTE (Refined 100x100 steel & royal blue tones)
// -------------------------------------------------------------
const KNIGHT_PAL = {
  outline: hex('#161922'),
  helmetHi: hex('#f4f7fc'),
  helmetLit: hex('#c4cfdf'),
  helmetMid: hex('#8f9cb3'),
  helmetDark: hex('#5b667d'),
  ridgeShade: hex('#6d7991'),
  visorSlit: hex('#0f1622'),
  visorSeam: hex('#2a3345'),
  visorEye: hex('#93c5fd'),
  visorEyeHi: hex('#f8fafc'),
  plumeHi: hex('#60a5fa'),
  plumeLit: hex('#2563eb'),
  plumeMid: hex('#1d4ed8'),
  plumeDark: hex('#172c6b'),
  armorHi: hex('#b5bfd1'),
  armorMid: hex('#768096'),
  armorDark: hex('#4b5366'),
  flowerBlue: hex('#2563eb'),
  flowerHi: hex('#60a5fa'),
  flowerCore: hex('#ffd166'),
  capeLit: hex('#2563eb'),
  capeMid: hex('#1d4ed8'),
  capeDark: hex('#172c6b'),
  beltLit: hex('#995c37'),
  beltDark: hex('#693b20'),
  buckle: hex('#e4ebf5'),
  bladeEdge: hex('#f8fafc'),
  bladeFlat: hex('#9ca8bd'),
  bladeFuller: hex('#64748b'),
  hiltGold: hex('#e0ad38'),
  hiltDark: hex('#9c7018'),
  grip: hex('#3b261c'),
  shieldRim: hex('#c0cce0'),
  shieldRimDark: hex('#6a768c'),
  bucklerTanLit: hex('#c7967e'),
  bucklerTan: hex('#9e6c56'),
  shieldWhite: hex('#f8fafc'),
  barrierRim: [72, 199, 255, 235] as ColorRGBA,
  barrierHi: [214, 244, 255, 240] as ColorRGBA,
  barrierFill: [56, 189, 248, 68] as ColorRGBA,
  glowCore: [186, 230, 253, 230] as ColorRGBA,
  glowOuter: [56, 189, 248, 175] as ColorRGBA,
  slashFlash: [255, 255, 255, 242] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

function drawKnightShield(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  facing: 'front' | 'side' | 'sideRight' | 'back'
) {
  const k = KNIGHT_PAL;
  if (facing === 'side') {
    fg.set(cx + 1, cy - 2, k.grip);
    fg.set(cx + 1, cy + 2, k.grip);
    fg.set(cx, cy - 2, k.shieldRim);
    fg.set(cx, cy - 1, k.bucklerTanLit);
    fg.set(cx, cy, k.bucklerTanLit);
    fg.set(cx, cy + 1, k.bucklerTan);
    fg.set(cx, cy + 2, k.shieldRimDark);
    fg.set(cx - 1, cy - 1, k.shieldRim);
    fg.set(cx - 1, cy, k.shieldWhite);
    fg.set(cx - 1, cy + 1, k.shieldRimDark);
    return;
  }
  if (facing === 'sideRight') {
    fg.set(cx - 1, cy - 2, k.grip);
    fg.set(cx - 1, cy + 2, k.grip);
    fg.set(cx, cy - 2, k.shieldRim);
    fg.set(cx, cy - 1, k.bucklerTanLit);
    fg.set(cx, cy, k.bucklerTanLit);
    fg.set(cx, cy + 1, k.bucklerTan);
    fg.set(cx, cy + 2, k.shieldRimDark);
    fg.set(cx + 1, cy - 1, k.shieldRim);
    fg.set(cx + 1, cy, k.shieldWhite);
    fg.set(cx + 1, cy + 1, k.shieldRimDark);
    return;
  }

  // Smooth 100x100 round buckler with steel rim, rivets & raised specular boss
  fg.ellipse(cx, cy, 2.5, 2.5, k.shieldRimDark);
  fg.ellipse(cx - 0.25, cy - 0.25, 2.2, 2.2, k.shieldRim);
  fg.ellipse(cx, cy, 1.6, 1.6, k.bucklerTan);
  fg.ellipse(cx - 0.2, cy - 0.2, 1.3, 1.3, k.bucklerTanLit);

  // Native 100x100 rim rivets + raised steel center boss
  const g = fg.grid;
  const gx = fg.sx(cx);
  const gy = fg.sy(cy);
  g.ellipse(gx, gy, 2.5, 2.5, k.shieldRim);
  g.ellipse(gx - 0.5, gy - 0.5, 1.5, 1.5, k.shieldWhite);
  for (const [rx, ry] of [
    [-5, 0],
    [5, 0],
    [0, -5],
    [0, 5],
  ]) {
    g.set(gx + rx, gy + ry, k.shieldWhite);
  }
}

function drawKnightSword(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  length = 10
) {
  const k = KNIGHT_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Pommel
  fg.set(hx - ux * 1.4, hy - uy * 1.4, k.hiltGold);

  // Blade flat shading + central fuller groove
  const bladeStart = 2.1;
  for (let d = bladeStart; d <= length - 1.2; d += 0.25) {
    const taper = d > length - 2.6 ? 0.6 : 0.95;
    fg.set(hx + ux * d + px * taper, hy + uy * d + py * taper, k.bladeFlat);
    if (d < length - 2.5) {
      fg.set(hx + ux * d + px * 0.35, hy + uy * d + py * 0.35, k.bladeFuller);
    }
  }

  // Bright polished blade edge tapering to tip
  for (let d = bladeStart; d <= length; d += 0.25) {
    fg.set(hx + ux * d, hy + uy * d, k.bladeEdge);
  }

  // Crossguard perpendicular to blade
  const gx = hx + ux * 1.5;
  const gy = hy + uy * 1.5;
  for (let t = -1.4; t <= 1.4; t += 0.35) {
    fg.set(gx + px * t, gy + py * t, Math.abs(t) > 1.0 ? k.hiltDark : k.hiltGold);
  }

  // Wrapped leather grip in hand
  fg.set(hx, hy, k.grip);
  fg.set(hx + ux * 0.7, hy + uy * 0.7, k.grip);
}

interface PoseOpts {
  legL?: number;
  legR?: number;
  capeShift?: number;
  shieldDx?: number;
  shieldDy?: number;
  swordExtend?: number;
  swordWindup?: number;
  attackFrame?: number;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  deepBreath?: boolean;
  bellow?: boolean;
  swordBang?: number;
  swordPointUp?: 'raise' | 'up';
  swordPlantDown?: boolean;
  shieldFront?: boolean;
  chinUp?: number;
  headNod?: number;
  shieldFlash?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  sitting?: boolean;
  sitLogY?: number;
  roastMarshmallow?: boolean;
  sitFrame?: number;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

export function drawKnightDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  sitOpts?: CampSitOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const k = KNIGHT_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);

  const BASE_CY = 20;
  const GROUND_Y = 27;

  let offX = 0;
  let offY = 0;
  let whiteFlash = false;
  let flashColor: ColorRGBA = [255, 255, 255, 255];
  let flashMix = 0.92;
  let levelUpGlow = 0;
  let shadowRx = 6.2;
  let shadowAlpha = 95;
  const pose: PoseOpts = {};

  if (state === 'idle') {
    const bobMap = [0, 0, -0.5, -1, -1, -0.5, 0, 0];
    offY = bobMap[frame];
    pose.capeShift = frame >= 2 && frame <= 5 ? 1 : 0;
    pose.swordWindup = frame === 3 || frame === 4 ? 0.35 : 0;
  } else if (state === 'move') {
    // 8-frame hopping leap across hexes
    if (frame === 0) {
      offX = -3;
      offY = 1;
      pose.squash = true;
      shadowRx = 7.2;
      shadowAlpha = 90;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      pose.capeShift = 1;
      shadowRx = 5.4;
      shadowAlpha = 70;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      pose.capeShift = 1;
      shadowRx = 4.2;
      shadowAlpha = 50;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      pose.capeShift = 2;
      shadowRx = 3.5;
      shadowAlpha = 38;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      pose.capeShift = 2;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 2;
      pose.squash = true;
      pose.capeShift = 2;
      shadowRx = 8.5;
      shadowAlpha = 110;
    } else if (frame === 6) {
      offX = 3;
      offY = -1;
      pose.stretch = true;
      pose.capeShift = 1;
      shadowRx = 6.0;
      shadowAlpha = 80;
    } else {
      offX = 3;
      offY = 0;
      pose.capeShift = 0;
    }
  } else if (state === 'attack') {
    pose.attackFrame = frame;
    if (frame === 0) {
      offX = -0.5;
      pose.shieldDx = -0.5;
      pose.swordWindup = 0.5;
    } else if (frame === 1) {
      offX = -1.2;
      pose.shieldDx = -1.2;
      pose.swordWindup = 1.2;
      pose.capeShift = 1;
    } else if (frame === 2) {
      offX = -2;
      pose.shieldDx = -2;
      pose.swordWindup = 2;
      pose.capeShift = 1;
    } else if (frame === 3) {
      offX = 2;
      pose.shieldDx = 3;
      pose.shieldDy = -1;
      pose.swordWindup = 1;
      pose.capeShift = 2;
    } else if (frame === 4) {
      offX = 3;
      pose.shieldDx = 1;
      pose.swordExtend = 5;
      pose.capeShift = 2;
    } else if (frame === 5) {
      offX = 2.2;
      pose.swordExtend = 3;
      pose.capeShift = 1;
    } else if (frame === 6) {
      offX = 1;
      pose.capeShift = 1;
    }
  } else if (state === 'hit') {
    if (frame === 0) {
      offX = -1;
      offY = -0.5;
    } else if (frame === 1 || frame === 2) {
      offX = -2.2;
      offY = -1;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.2;
      pose.shieldDy = 1;
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
      pose.shieldDy = 0.5;
    } else if (frame === 5) {
      offX = -1;
    } else if (frame === 6) {
      offX = -0.4;
      pose.capeShift = 1;
    }
  } else if (state === 'passive') {
    // Provocation (Taunt): bangs sword against buckler twice with metallic clang sparks + rallying bellow
    // Frame 0: Pull sword back & brace shield inward
    // Frame 1: CLANG #1! Sword slams onto buckler face
    // Frame 2: Rebound recoil
    // Frame 3-4: Wind sword high & draw deep breath
    // Frame 5: HEAVY CLANG #2! Sword slams shield + rallying bellow (taunt pulse & outward dust)
    // Frame 6: Bellow hold + shield reverberate
    // Frame 7: Snap back to guard
    if (frame === 0) {
      offY = 0.3;
      pose.shieldDx = -0.6;
      pose.shieldDy = -0.4;
      pose.swordBang = -1;
      pose.swordWindup = 0.5;
    } else if (frame === 1) {
      offY = 0.7;
      pose.squash = true;
      pose.shieldDx = -1.2;
      pose.shieldDy = -0.5;
      pose.swordBang = 1;
      pose.capeShift = 1;
      shadowRx = 6.6;
    } else if (frame === 2) {
      offY = 0.1;
      pose.shieldDx = -0.4;
      pose.shieldDy = -0.2;
      pose.swordBang = -0.4;
    } else if (frame === 3) {
      offY = -0.4;
      pose.stretch = true;
      pose.shieldDx = -0.7;
      pose.shieldDy = -0.5;
      pose.swordBang = -1.05;
      pose.swordWindup = 1.0;
    } else if (frame === 4) {
      offY = -1.0;
      pose.stretch = true;
      pose.deepBreath = true;
      pose.shieldDx = -0.8;
      pose.shieldDy = -0.4;
      pose.swordBang = -1.2;
      pose.swordWindup = 1.4;
    } else if (frame === 5) {
      offY = 0.8;
      pose.squash = true;
      pose.bellow = true;
      pose.chinUp = 1.4;
      pose.shieldDx = -1.3;
      pose.shieldDy = -0.6;
      pose.swordBang = 1;
      pose.capeShift = 2;
      shadowRx = 7.0;
    } else if (frame === 6) {
      offY = 0.4;
      pose.bellow = true;
      pose.chinUp = 0.9;
      pose.shieldDx = 0.6;
      pose.shieldDy = -0.5;
      pose.swordBang = 0.55;
      pose.capeShift = 2;
      shadowRx = 6.6;
    } else {
      offY = 0.1;
      pose.shieldDx = 0.8;
      pose.shieldDy = -0.2;
      pose.swordWindup = 0.2;
      pose.capeShift = 0;
    }
  } else if (state === 'super') {
    if (frame === 0) {
      offY = 0.6;
      pose.squash = true;
      pose.shieldDy = -1.2;
    } else if (frame === 1) {
      offY = -0.5;
      pose.shieldDy = -2.4;
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.shieldDy = -3.4;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.shieldDy = -4.0;
      pose.capeShift = 1;
    } else if (frame === 4) {
      offY = -2.3;
      pose.stretch = true;
      pose.shieldDy = -4.2;
      pose.capeShift = 2;
    } else if (frame === 5) {
      offY = 0.3;
      pose.shieldDy = 0.5;
      pose.capeShift = 2;
    } else if (frame === 6) {
      offX = 1.4;
      offY = 2.0;
      pose.squash = true;
      pose.shieldDy = 4.0;
      pose.shieldDx = 1.0;
      pose.capeShift = 2;
      shadowRx = 7.8;
      shadowAlpha = 115;
    } else if (frame === 7) {
      offX = 1.1;
      offY = 1.0;
      pose.squash = true;
      pose.shieldDy = 2.4;
      pose.shieldDx = 0.6;
      pose.capeShift = 1;
    } else if (frame === 8) {
      offX = 0.6;
      offY = -0.2;
      pose.shieldDy = 1.0;
      pose.capeShift = 1;
    } else if (frame === 9) {
      offX = 0.2;
      offY = -0.4;
      pose.shieldDy = 0.4;
    } else if (frame === 10) {
      offY = 0.2;
      pose.shieldDy = 0.2;
    } else {
      offY = 0;
    }
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
    } else if (frame === 1) {
      offY = -0.8;
      pose.faceMood = 'surprised';
      pose.capeShift = 1;
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.4;
      shadowAlpha = 80;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.0;
      shadowAlpha = 72;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      shadowRx = 4.6;
      shadowAlpha = 68;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      pose.capeShift = 1;
      shadowRx = 4.0;
      shadowAlpha = 55;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      pose.capeShift = 2;
      shadowRx = 3.6;
      shadowAlpha = 48;
    } else {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      pose.capeShift = 2;
      shadowRx = 3.5;
      shadowAlpha = 45;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    const capeMap = [0, 1, 2, 2, 1, 0, 1, 1];
    offX = 0;
    offY = -2 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.capeShift = capeMap[frame];
    shadowRx = 3.6;
    shadowAlpha = 45;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 3.5;
      shadowAlpha = 45;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      pose.capeShift = 1;
      shadowRx = 4.2;
      shadowAlpha = 58;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      pose.capeShift = 2;
      shadowRx = 5.0;
      shadowAlpha = 74;
    } else if (frame === 3) {
      offY = 2;
      pose.squash = true;
      shadowRx = 7.8;
      shadowAlpha = 105;
    } else if (frame === 4) {
      offY = 0.5;
      pose.capeShift = 1;
      shadowRx = 6.8;
      shadowAlpha = 95;
    } else if (frame === 5) {
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.8;
      shadowAlpha = 85;
    } else if (frame === 6) {
      offY = 0;
      pose.capeShift = 1;
    }
  } else if (state === 'level_up') {
    if (frame === 0) {
      // Frame 1: Stands ready and crouches slightly
      offY = 1.0;
      pose.squash = true;
      shadowRx = 6.8;
      shadowAlpha = 100;
    } else if (frame === 1) {
      // Frame 2: Pushes up and floats off the ground, glowing softly
      offY = -3.4;
      pose.stretch = true;
      pose.capeShift = 1;
      shadowRx = 4.5;
      shadowAlpha = 56;
      levelUpGlow = 0.36;
    } else if (frame === 2) {
      // Frame 3: Hovering, raises the sword, golden Valor light starts flowing
      offY = -4.2;
      pose.capeShift = 1;
      pose.swordPointUp = 'raise';
      pose.shieldDx = -0.5;
      shadowRx = 4.2;
      shadowAlpha = 48;
      levelUpGlow = 0.68;
    } else if (frame === 3) {
      // Frame 4: Peak glow, points sword straight upward, shield flashes
      offY = -4.5;
      pose.stretch = true;
      pose.capeShift = 2;
      pose.swordPointUp = 'up';
      pose.shieldFlash = true;
      pose.shieldDy = -0.6;
      shadowRx = 4.0;
      shadowAlpha = 44;
      levelUpGlow = 1.0;
    } else if (frame === 4) {
      // Frame 5: Hovering, sword held high, proud nod
      offY = -4.1;
      pose.capeShift = 1;
      pose.swordPointUp = 'up';
      pose.headNod = 1.4;
      shadowRx = 4.2;
      shadowAlpha = 48;
      levelUpGlow = 0.72;
    } else if (frame === 5) {
      // Frame 6: Bright flash and renewed with sparkles
      offY = -3.6;
      pose.capeShift = 1;
      pose.swordWindup = 0.5;
      shadowRx = 4.5;
      shadowAlpha = 54;
      levelUpGlow = 0.85;
      whiteFlash = true;
      flashColor = [255, 250, 224, 255];
      flashMix = 0.82;
    } else if (frame === 6) {
      // Frame 7: Floats back down, glow fading
      offY = -1.6;
      pose.capeShift = 1;
      shadowRx = 5.4;
      shadowAlpha = 74;
      levelUpGlow = 0.3;
    } else {
      // Frame 8: Lands softly and settles in ready stance
      offY = 0.3;
      shadowRx = 6.3;
      shadowAlpha = 95;
    }
  } else if (state === 'victory') {
    // Knight victory: raises sword high, plants point-down, rests both hands on hilt, shield out front, chin up
    if (frame === 0) {
      offY = 0.7;
      pose.squash = true;
      pose.swordPointUp = 'raise';
      pose.chinUp = 0.4;
      shadowRx = 6.6;
    } else if (frame === 1) {
      offY = -1.2;
      pose.stretch = true;
      pose.swordPointUp = 'up';
      pose.capeShift = 1;
      pose.chinUp = 0.85;
      shadowRx = 5.8;
      shadowAlpha = 85;
    } else if (frame === 2) {
      offY = -0.3;
      pose.swordPlantDown = true;
      pose.shieldFront = true;
      pose.capeShift = 1;
      pose.chinUp = 0.7;
      shadowRx = 6.2;
    } else if (frame === 3) {
      offY = 0.9;
      pose.squash = true;
      pose.swordPlantDown = true;
      pose.shieldFront = true;
      pose.chinUp = 1.05;
      shadowRx = 6.9;
      shadowAlpha = 102;
    } else {
      const bob = [0, 0, 0, 0, -0.35, -0.5, -0.2, 0][frame];
      offY = bob;
      pose.swordPlantDown = true;
      pose.shieldFront = true;
      pose.chinUp = frame === 4 || frame === 5 ? 1.25 : 1.1;
      pose.capeShift = frame === 4 || frame === 5 ? 1 : 0;
      shadowRx = 6.3;
      shadowAlpha = 96;
    }
  } else if (state === 'sit') {
    const react = sitOpts?.sitReaction ?? 'calm';
    const bobMap = [0, 0, -0.35, -0.6, -0.6, -0.35, 0, 0];
    const waveBob = [0, -0.25, -0.5, -0.65, -0.45, -0.2, -0.1, 0];
    const frightBob = [-1.45, -2.05, -1.25, -0.45, 0.15, -0.1, 0.3, 0.45];
    const frightShiver = [-0.5, 0.55, -0.4, 0.35, -0.2, 0.15, 0, 0];
    offY = 0.6 + (react === 'frightened' ? frightBob[frame] : react === 'wave' ? waveBob[frame] : bobMap[frame]);
    if (react === 'frightened') offX = frightShiver[frame];
    pose.sitting = true;
    pose.sitLogY = 23.8;
    pose.roastMarshmallow = react === 'calm' ? sitOpts?.roastMarshmallow : false;
    pose.sitReaction = react;
    pose.sitFrame = frame;
    if (react === 'frightened') pose.faceMood = 'scared';
    pose.capeShift = react === 'frightened' ? 1.1 : frame >= 2 && frame <= 5 ? 0.6 : 0;
    shadowRx = 8.4;
    shadowAlpha = 96;
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 9 : 6.5, 2.5, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingKnight(fg, base, staggerBack(0.5), BASE_CY + 0.5, { capeShift: 1, shieldDx: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingKnight(fg, base, staggerBack(1), BASE_CY + 2.2, { legL: 0.5, legR: -0.5, capeShift: 1, shieldDx: -1, shieldDy: 1 }, flipLookX);
    } else if (frame === 2) {
      drawStandingKnight(fg, base, staggerBack(2), BASE_CY + 4.2, { legL: 1, legR: -1, capeShift: 2, shieldDx: -2, shieldDy: 2 }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15, 26, 6.5, 3.2, k.capeMid);
      fg.ellipse(14, 25, 4.5, 2.2, k.capeLit);
      fg.rect(12, 23, 5, 4, k.armorMid);
      fg.ellipse(10, 24, 3.2, 2.8, k.helmetLit);
      fg.line(10, 22, 10, 26, k.ridgeShade);
      drawKnightShield(fg, 20, 25, 'front');
      drawKnightSword(fg, 19, 27, 1, 0, 5);
    } else if (frame === 4) {
      // Body & cape dissolving into royal blue sparkles
      fg.ellipse(16, 27, 5.5, 2.0, k.capeDark);
      fg.rect(13, 25, 4, 3, k.armorDark);
      fg.ellipse(12, 25.5, 3.0, 2.5, k.helmetMid);
      fg.set(12, 24.5, k.helmetHi);
      fg.scaleAlpha(0.85);
    } else if (frame === 5) {
      // Body completely dissolves; helmet rolls to center ground
      fg.ellipse(14.5, 25.8, 3.3, 2.7, k.helmetLit);
      fg.set(13.5, 24.5, k.helmetHi);
      fg.line(13.2, 25.5, 16.5, 25.5, k.visorSlit);
      fg.set(13.0, 23.2, k.plumeLit);
      fg.ellipse(16, 27.2, 3.8, 1.4, [12, 14, 20, 80]);
    } else if (frame === 6) {
      // Helmet settling on the ground with blue plume
      fg.ellipse(16.0, 25.6, 3.5, 2.8, k.helmetLit);
      fg.ellipse(15.2, 24.6, 2.4, 1.8, k.helmetHi);
      fg.line(14, 26.6, 18, 26.6, k.helmetDark);
      fg.line(14, 25.4, 18, 25.4, k.visorSlit);
      fg.set(15, 25.4, k.visorEye);
      // Royal blue feather plume
      fg.ellipse(13.6, 23.2, 2.0, 1.3, k.plumeLit);
      fg.set(12.8, 22.6, k.plumeHi);
      fg.set(14.5, 23.6, k.plumeDark);
    } else {
      // Frame 7: Remnant state - ONLY the knight's steel helmet with prominent T-visor and royal blue plume resting on ground
      fg.ellipse(16.0, 25.5, 3.6, 2.8, k.helmetLit);
      fg.ellipse(15.0, 24.4, 2.3, 1.7, k.helmetHi);
      fg.line(13.8, 26.6, 18.2, 26.6, k.helmetDark);
      // Prominent T-Visor (horizontal eye slit + vertical nasal bar)
      fg.line(13.8, 25.0, 18.2, 25.0, k.visorSlit);
      fg.line(16.0, 25.0, 16.0, 26.4, k.visorSlit);
      fg.set(15.0, 25.0, k.visorEye);
      fg.set(17.0, 25.0, k.visorEye);
      fg.set(16.0, 25.5, k.visorEyeHi);
      // Steel ridge and flowing blue plume crest arching back
      fg.line(16.0, 23.2, 16.0, 24.6, k.ridgeShade);
      fg.ellipse(13.5, 23.0, 2.1, 1.3, k.plumeLit);
      fg.set(12.6, 22.4, k.plumeHi);
      fg.set(14.4, 23.4, k.plumeDark);
      fg.set(12.0, 22.0, k.plumeHi);
    }

    fg.outline(k.outline);
    const out = shadowGrid.toCanvas();
    out.getContext('2d')?.drawImage(fg.toCanvas(), 0, 0);
    return (dir === 'W' || info.isFlippedX) && frame >= 3 ? mirrorCanvasX(out) : out;
  }

  const isLateralMotion = state === 'float';
  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = isLateralMotion ? 1 : base === 'N' || base === 'S' ? 0 : Math.sign(Math.cos(rad));
  const dirForwardY = isLateralMotion
    ? 0
    : base === 'S'
    ? 1
    : base === 'N'
    ? -1
    : base === 'E' || base === 'W'
    ? 0
    : base === 'SE'
    ? 0.5
    : -0.5;
  const dx = offX * dirForwardX;
  const dy = offY + (isLateralMotion ? 0 : offX * dirForwardY * 0.45);

  shadowGrid.ellipse(16 + dx, GROUND_Y, shadowRx, 2.1, [12, 14, 20, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  drawStandingKnight(fg, base, 16 + dx, BASE_CY + dy, pose, flipLookX);

  if (whiteFlash) {
    fg.applyFlash(flashColor, flashMix);
  }

  fg.outline(k.outline);

  // ATTACK VFX (8-frame: frame 3 bash shockwave, frames 4 & 5 melee swipe arc)
  if (state === 'attack') {
    if (frame === 3) {
      const bashX = base === 'N' || base === 'S' ? 16 : flipLookX || base === 'W' ? 9 : 23;
      const bashY = base === 'N' ? 11 : base === 'S' ? 23 : 18;
      fx.ring(bashX, bashY, 4.5, 4.5, 1.1, k.slashFlash, true);
    } else if (frame === 4 || frame === 5) {
      drawMeleeSwipeArc(fx, dir, 16 + dx, BASE_CY + dy, frame, {
        radius: 12.2,
        maxHalfThick: 2.45,
        spread: 1.28,
        forwardShift: 2.2,
      });
    }
  }

  // PASSIVE VFX (Provocation: sword-on-shield metallic clang sparks on frames 1 & 5-6, deep breath on 4, outward boot dust & rally shout — NO shockwave circle)
  const bgAura = new ScaledPixelGrid(W, H);
  if (state === 'passive') {
    const kcx = 16 + dx;
    const kcy = BASE_CY + dy;
    const fSign = flipLookX ? -1 : 1;
    const sDx = pose.shieldDx ?? 0;
    const sDy = pose.shieldDy ?? 0;
    const sqOff = pose.squash ? 1 : 0;

    // Contact position on the shield face for metallic clang sparks
    let clangX = kcx + 2.8;
    let clangY = kcy - 0.5 + sDy + sqOff;
    let ox = 1;
    if (base === 'SE') {
      clangX = kcx + 2.4 + sDx * 0.4 * fSign;
    } else if (base === 'E') {
      clangX = kcx + 3.8 + sDx * 0.5;
    } else if (base === 'W') {
      clangX = kcx - 3.4 - sDx * 0.5;
      ox = -1;
    } else if (base === 'NE') {
      clangX = kcx - 4.4 * fSign;
      clangY = kcy - 1.2 + sDy;
      ox = -fSign;
    } else if (base === 'N') {
      clangX = kcx - 4.4;
      clangY = kcy - 1.2 + sDy;
      ox = -1;
    }

    const putSpark = (vx: number, vy: number, size: 1 | 2, col: ColorRGBA) => {
      fx.grid.rect(Math.round(vx * fx.scale), Math.round(vy * fx.scale), size, size, col);
    };
    const sparkWhite: ColorRGBA = [255, 255, 255, 250];
    const sparkPale: ColorRGBA = [255, 248, 190, 235];

    if (frame === 1) {
      // CLANG #1 metallic star + sparks at sword-on-shield strike
      fx.line(clangX - 2.0, clangY - 2.0, clangX + 2.0, clangY + 2.0, sparkWhite);
      fx.line(clangX - 2.0, clangY + 2.0, clangX + 2.0, clangY - 2.0, k.surpriseGold);
      putSpark(clangX, clangY, 2, sparkWhite);
      putSpark(clangX + ox * 2.2, clangY - 2.4, 2, k.surpriseGold);
      putSpark(clangX + ox * 2.6, clangY + 1.8, 1, sparkPale);
    } else if (frame === 4) {
      const hy = kcy - 7;
      const breathMist: ColorRGBA = [214, 244, 255, 175];
      const breathCore: ColorRGBA = [255, 255, 255, 140];
      if (base === 'S') {
        fx.grid.rect(Math.round((kcx - 4.4) * fx.scale), Math.round(hy * fx.scale), 2, 2, breathMist);
        fx.grid.rect(Math.round((kcx + 4.0) * fx.scale), Math.round(hy * fx.scale), 2, 2, breathMist);
      } else if (base === 'E' || (base === 'SE' && !flipLookX)) {
        fx.grid.rect(Math.round((kcx + 4.8) * fx.scale), Math.round((hy - 0.8) * fx.scale), 2, 2, breathMist);
        fx.grid.rect(Math.round((kcx + 5.6) * fx.scale), Math.round(hy * fx.scale), 2, 1, breathCore);
      } else if (base === 'W' || flipLookX) {
        fx.grid.rect(Math.round((kcx - 5.2) * fx.scale), Math.round((hy - 0.8) * fx.scale), 2, 2, breathMist);
        fx.grid.rect(Math.round((kcx - 6.0) * fx.scale), Math.round(hy * fx.scale), 2, 1, breathCore);
      } else {
        fx.grid.rect(Math.round((kcx - 4.2) * fx.scale), Math.round((hy - 0.6) * fx.scale), 2, 2, breathMist);
        fx.grid.rect(Math.round((kcx + 3.8) * fx.scale), Math.round((hy - 0.6) * fx.scale), 2, 2, breathMist);
      }
    } else if (frame === 5 || frame === 6) {
      // HEAVY CLANG #2 sparks on shield + outward ground dust puffs at boots (no circular shockwave!)
      if (frame === 5) {
        fx.line(clangX - 2.6, clangY - 2.6, clangX + 2.6, clangY + 2.6, sparkWhite);
        fx.line(clangX - 2.6, clangY + 2.6, clangX + 2.6, clangY - 2.6, k.surpriseGold);
        putSpark(clangX, clangY, 2, sparkWhite);
        putSpark(clangX + ox * 2.8, clangY - 3.0, 2, k.surpriseGold);
        putSpark(clangX + ox * 3.1, clangY + 2.4, 2, sparkPale);
        putSpark(clangX - ox * 1.8, clangY - 2.6, 1, k.glowCore);

        // Ground dust puffs kicking outward from boots
        fx.ellipse(kcx - 6.5, GROUND_Y - 1.2, 2.3, 1.4, k.dustLit, true);
        fx.ellipse(kcx + 6.5, GROUND_Y - 1.2, 2.3, 1.4, k.dustLit, true);
        fx.set(kcx - 9.0, GROUND_Y - 2.2, k.dustMid);
        fx.set(kcx + 9.0, GROUND_Y - 2.2, k.dustMid);
      } else {
        putSpark(clangX + ox * 2.4, clangY - 1.8, 1, k.surpriseGold);
        putSpark(clangX + ox * 2.8, clangY + 1.4, 1, sparkPale);

        // Dust clouds spreading further outward along the floor
        fx.ellipse(kcx - 9.5, GROUND_Y - 1.5, 2.1, 1.2, k.dustMid, true);
        fx.ellipse(kcx + 9.5, GROUND_Y - 1.5, 2.1, 1.2, k.dustMid, true);
        fx.set(kcx - 12.2, GROUND_Y - 2.4, k.dustLit);
        fx.set(kcx + 12.2, GROUND_Y - 2.4, k.dustLit);
      }

      // Barbarian-style sonic rally shout shockwave arcs radiating around Knight's raised helmet
      const hy = kcy - 7.5 + (frame === 6 ? 0.6 : 0);
      const roarOriginX = kcx + Math.cos(rad) * 2.0;
      const roarOriginY = hy + Math.sin(rad) * 1.2;
      const roarGold: ColorRGBA = [254, 240, 138, 225];
      const roarWhite: ColorRGBA = [255, 255, 255, 240];
      const roarCyan: ColorRGBA = [186, 230, 253, 215];
      const waveBaseR = frame === 5 ? 5.6 : 8.4;
      const waveCount = 2;
      for (let w = 0; w < waveCount; w++) {
        const r = Math.min(13.2, waveBaseR - w * 2.7);
        if (r < 3.4) continue;
        const span = 1.05;
        for (let i = 0; i <= 18; i++) {
          const u = i / 18;
          const a = rad - span + u * span * 2;
          const px = roarOriginX + Math.cos(a) * r;
          const py = roarOriginY + Math.sin(a) * r * 0.84;
          if (px >= 0.8 && px <= 31.2 && py >= 0.8 && py <= 31.2) {
            const col =
              w === 0 && u > 0.28 && u < 0.72
                ? roarWhite
                : w === 0
                  ? frame === 5
                    ? roarGold
                    : roarCyan
                  : k.glowOuter;
            fx.blend(px, py, col);
          }
        }
        // Symmetrical side sonic pulse for commanding rally shout
        for (let i = 0; i <= 10; i++) {
          const u = i / 10;
          const a = rad + Math.PI - 0.65 + u * 1.3;
          const px = roarOriginX + Math.cos(a) * (r * 0.86);
          const py = roarOriginY + Math.sin(a) * (r * 0.72);
          if (px >= 0.8 && px <= 31.2 && py >= 0.8 && py <= 31.2) {
            fx.blend(px, py, frame === 5 ? roarGold : roarCyan);
          }
        }
      }
      fx.line(kcx - 5.2, hy - 4.2, kcx - 7.0, hy - 6.0, k.surpriseGold);
      fx.line(kcx + 5.2, hy - 4.2, kcx + 7.0, hy - 6.0, k.surpriseGold);
    }
  }

  // SUPER VFX (12-frame Aegis Slam)
  if (state === 'super') {
    const cx = 16 + dx;
    const cy = BASE_CY - 2 + dy;
    if (frame === 1) {
      fx.ring(cx, cy - 3, 4.5, 3.6, 0.9, k.glowOuter, true);
    } else if (frame === 2) {
      fx.ring(cx, cy - 2.5, 6.8, 5.6, 1.05, k.glowOuter, true);
      fx.set(cx - 4.2, cy - 5.5, k.glowCore);
      fx.set(cx + 4.2, cy - 5.5, k.glowCore);
    } else if (frame === 3) {
      fx.ring(cx, cy - 2, 9.0, 7.6, 1.2, k.glowCore, true);
      fx.ellipse(cx, cy - 3, 3.2, 3.2, [125, 211, 252, 75], true);
    } else if (frame === 4) {
      fx.ring(cx, cy - 1.5, 10.8, 9.4, 1.35, k.glowCore, true);
      fx.ellipse(cx, cy - 3, 4.5, 4.5, [125, 211, 252, 105], true);
      fx.set(cx - 6, cy - 7, k.glowCore);
      fx.set(cx + 6, cy - 7, k.glowCore);
    } else if (frame === 5) {
      fx.line(cx, cy - 8, cx, cy - 1, k.glowCore);
      fx.line(cx - 2, cy - 6, cx - 2, cy - 1, k.glowOuter);
      fx.line(cx + 2, cy - 6, cx + 2, cy - 1, k.glowOuter);
    } else if (frame === 6) {
      // Ground slam impact streaks, sparks & boot-level dust puffs (no expanding circle)
      const gx = 16 + dx * 0.5;
      fx.line(gx, 21, gx, 26, k.glowCore);
      fx.line(gx - 3, 22, gx - 5, 26, k.glowOuter);
      fx.line(gx + 3, 22, gx + 5, 26, k.glowOuter);
      fx.ellipse(gx - 6, GROUND_Y, 2.2, 1.2, k.dustLit, true);
      fx.ellipse(gx + 6, GROUND_Y, 2.2, 1.2, k.dustLit, true);
      fx.set(gx - 8, 24, k.glowCore);
      fx.set(gx + 8, 24, k.glowCore);
      fx.set(gx - 4, 20, k.glowOuter);
      fx.set(gx + 4, 20, k.glowOuter);
    } else if (frame >= 7) {
      drawBlueBarrierBubble(fx, cx, cy, 12, 12, frame);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 15);
    fx.line(gx, gy, gx, gy + 2, k.surpriseGold);
    fx.set(gx, gy + 3, k.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, k.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, k.dustLit, true);
      fx.set(6, GROUND_Y - 3, k.dustMid);
      fx.set(26, GROUND_Y - 3, k.dustMid);
      fx.set(10, GROUND_Y + 1, k.dustMid);
      fx.set(22, GROUND_Y + 1, k.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, k.dustMid);
      fx.set(26, GROUND_Y - 2, k.dustMid);
    }
  }

  if (state === 'level_up') {
    const kcx = 16 + dx;
    const kcy = BASE_CY + dy;
    drawLevelUpGlow(bgAura, kcx, kcy - 1, levelUpGlow, 'gold');
    if (frame >= 2 && frame <= 4) {
      drawValorLightMotes(bgAura, fx, kcx, kcy - 2, kcx, kcy - 3, frame);
    }
    if (frame === 3) {
      // Golden Valor shimmer highlights along armor & raised sword
      fx.blend(kcx - 3.0, kcy - 1.5, k.surpriseGold);
      fx.blend(kcx + 3.0, kcy - 1.5, k.surpriseGold);
      fx.blend(kcx, kcy - 12.0, [255, 251, 215, 240]);
    }
    drawLevelUpSparkles(fx, kcx, kcy - 1.5, frame, 'gold');
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgAura.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}

function drawStandingKnight(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: PoseOpts,
  flipLookX = false
) {
  const fSign = flipLookX ? -1 : 1;
  const k = KNIGHT_PAL;
  const g = fg.grid;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const capeShift = opts.capeShift ?? 0;
  const shieldDx = opts.shieldDx ?? 0;
  const shieldDy = opts.shieldDy ?? 0;
  const swordWindup = opts.swordWindup ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const drooping = Boolean(
    opts.dangling && !opts.armsUp && opts.faceMood !== 'surprised'
  );
  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = drooping ? 2 : grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  // 1. BACK CAPE LAYER
  const capeLen = opts.sitting ? 3.8 : opts.dangling ? 7 + capeShift : 5 + capeShift;
  if (base === 'S') {
    fg.rect(bx - 5, cy - 1, 2, capeLen, k.capeMid);
    fg.rect(bx + 4, cy - 1, 2, capeLen, k.capeDark);
    fg.set(bx - 5 + sw, cy + capeLen - 1, k.capeDark);
  } else if (base === 'SE') {
    const w = 3 + capeShift;
    const cX = flipLookX ? bx + 2 : bx - 5 - capeShift;
    fg.rect(cX, cy - 1, w, capeLen + 1, k.capeMid);
    fg.rect(cX + (flipLookX ? 0 : 1), cy, Math.max(2, w - 1), capeLen - 1, k.capeLit);
  } else if (base === 'E') {
    const outerX = bx - 5 - capeShift;
    const w = 4 + capeShift;
    fg.rect(outerX, cy - 1.5, w, capeLen + 0.5, k.capeMid);
    fg.rect(outerX + 1, cy - 0.5, Math.max(2, w - 1), capeLen - 1.5, k.capeLit);
    fg.set(outerX, cy + capeLen - 1, k.capeDark);
  } else if (base === 'W') {
    const innerX = bx + 1;
    const w = 4 + capeShift;
    fg.rect(innerX, cy - 1.5, w, capeLen + 0.5, k.capeMid);
    fg.rect(innerX, cy - 0.5, Math.max(2, w - 1), capeLen - 1.5, k.capeLit);
    fg.set(innerX + w - 1, cy + capeLen - 1, k.capeDark);
  }

  // 2. GREAVES & BOOTS (or seated campfire log + leaning sword & buckler shield)
  const drawLeaningKnightWeapons = (logY: number) => {
    const isWest = base === 'W' || (flipLookX && (base === 'SE' || base === 'NE'));
    const swordSide = isWest ? 1 : -1;
    const shieldSide = -swordSide;
    const swX = bx + swordSide * 5.8;
    const swY = logY - 4.2;
    drawKnightSword(fg, swX, swY, -swordSide * 0.22, 1, 7.6);
    const shX = bx + shieldSide * 6.0;
    const shY = logY + 0.3;
    drawKnightShield(fg, shX, shY, base === 'E' || base === 'W' ? 'side' : 'front');
  };

  if (opts.sitting) {
    const logY = opts.sitLogY ?? 23.8;
    const isNorth = base === 'N' || base === 'NE';
    if (isNorth) {
      // Back views: boots peek beneath/around back of log while log sits between camera and legs
      fg.rect(bx - 3, logY + 0.8, 2, 2.2, k.armorDark);
      fg.rect(bx + 2, logY + 0.8, 2, 2.2, k.armorDark);
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningKnightWeapons(logY);
    } else {
      // Front/3-4/Side views: log rests behind seated legs & knees hanging off the front edge
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningKnightWeapons(logY);
      const fwdX = base === 'E' ? 1.4 : base === 'W' ? -1.4 : base === 'SE' ? 0.65 * fSign : 0;
      if (base === 'S') {
        fg.rect(bx - 3.3, logY - 0.8, 2.2, 2.0, k.armorHi);
        fg.rect(bx - 3.3, logY + 1.0, 2.2, 2.0, k.armorMid);
        fg.rect(bx - 3.4, logY + 2.4, 2.3, 1.0, k.armorDark);
        fg.rect(bx + 1.3, logY - 0.8, 2.2, 2.0, k.armorHi);
        fg.rect(bx + 1.3, logY + 1.0, 2.2, 2.0, k.armorMid);
        fg.rect(bx + 1.2, logY + 2.4, 2.3, 1.0, k.armorDark);
      } else if (base === 'SE') {
        const farX = flipLookX ? bx + 1.1 : bx - 3.1;
        const nearX = flipLookX ? bx - 2.6 : bx + 0.6;
        fg.rect(farX + fwdX * 0.5, logY - 0.8, 2.0, 3.6, k.armorDark);
        fg.rect(nearX + fwdX, logY - 0.6, 2.1, 2.0, k.armorHi);
        fg.rect(nearX + fwdX, logY + 1.1, 2.1, 2.1, k.armorMid);
        fg.set(nearX + fwdX + (flipLookX ? -0.4 : 1.8), logY + 2.7, k.armorHi);
      } else {
        const backX = base === 'W' ? bx + 0.4 : bx - 2.4;
        const frontX = base === 'W' ? bx - 1.8 : bx - 0.2;
        fg.rect(backX + fwdX * 0.6, logY - 0.8, 2.0, 3.7, k.armorDark);
        fg.rect(frontX + fwdX, logY - 0.6, 2.1, 2.1, k.armorHi);
        fg.rect(frontX + fwdX, logY + 1.2, 2.1, 2.0, k.armorMid);
        fg.set(frontX + fwdX + (base === 'W' ? -0.7 : 2.1), logY + 2.7, k.armorHi);
      }
    }
  } else if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2, k.armorMid);
      fg.set(bx - 3 + legSwing, cy + legEnd, k.armorDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2, k.armorMid);
      fg.set(bx + 3 + legSwing, cy + legEnd, k.armorDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2, k.armorDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2, k.armorMid);
      fg.set(bx - 3 + legSwing, cy + legEnd, k.armorHi);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2, k.armorDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2, k.armorMid);
      fg.set(bx + 2 + legSwing, cy + legEnd, k.armorHi);
    }
  } else if (opts.squash) {
    fg.rect(bx - 4, cy + 3, 3, 3, k.armorDark);
    fg.rect(bx + 2, cy + 3, 3, 3, k.armorMid);
  } else if (base === 'S' || base === 'N') {
    const lFootY = cy + 6 + Math.min(0, legL);
    const rFootY = cy + 6 + Math.min(0, legR);
    fg.rect(bx - 3, cy + 3, 2, Math.max(2, lFootY - (cy + 2)), k.armorMid);
    fg.rect(bx - 3, lFootY, 2, 1, k.armorDark);
    fg.rect(bx + 2, cy + 3, 2, Math.max(2, rFootY - (cy + 2)), k.armorMid);
    fg.rect(bx + 2, rFootY, 2, 1, k.armorDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, cy + 3, 2, 4, k.armorDark);
    fg.rect(lx, cy + 3, 2, 4, k.armorMid);
    fg.set(lx - 1, cy + 6, k.armorHi);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, cy + 3, 2, 4, k.armorDark);
    fg.rect(rx, cy + 3, 2, 4, k.armorMid);
    fg.set(rx + 1, cy + 6, k.armorHi);
  }

  const attackPose =
    opts.attackFrame !== undefined
      ? getKnightAttackSwordPose(base, flipLookX, bx, cy, opts.attackFrame)
      : null;

  // 3. FAR-SIDE PROPS (SWORD BEHIND in N/NE/NW/W; BUCKLER SHIELD BEHIND TORSO & SWORD in E)
  if (!opts.sitting) {
    if (base === 'E') {
      if (opts.armsUp) {
        drawKnightShield(fg, bx + 4, cy - 3, 'sideRight');
      } else if (!grab && opts.dangling) {
        drawKnightShield(fg, bx + 4 + sw, cy + 1, 'sideRight');
      } else if (!grab) {
        const shx = opts.shieldFront ? cx + 4.4 : cx + 4 + shieldDx;
        const shy = opts.shieldFront ? cy + 1.2 + squashOffset : cy + shieldDy + squashOffset;
        drawKnightShield(fg, shx, shy, 'sideRight');
        if (opts.shieldFlash) {
          fg.line(shx, shy - 2, shx + 1.5, shy + 2, [255, 252, 224, 245]);
          fg.set(shx + 1, shy, [255, 255, 255, 255]);
        }
      }
    }
    if (attackPose && attackPose.behind) {
      const shX =
        base === 'W' ? bx - 1 : base === 'N' || base === 'NE' ? bx + 4 : bx - 4;
      fg.line(shX, cy - 1, attackPose.hx, attackPose.hy, k.armorDark);
      drawKnightSword(fg, attackPose.hx, attackPose.hy, attackPose.dx, attackPose.dy, attackPose.len);
    } else if (!attackPose && !opts.swordPlantDown && (base === 'N' || base === 'NE' || base === 'W')) {
      if (base === 'W') {
        if (opts.swordPointUp) {
          const isUp = opts.swordPointUp === 'up';
          const swX = bx - 2;
          const swY = cy - (isUp ? 3 : 1.5);
          fg.line(bx - 1, cy - 1, swX, swY, k.armorDark);
          drawKnightSword(fg, swX, swY, isUp ? 0 : -0.25, -1, isUp ? 11 : 10.5);
        } else if (opts.armsUp) {
          drawKnightSword(fg, bx - 2, cy - 3, -0.45, -1, 7);
        } else if (opts.dangling && opts.oneHandGrab) {
          fg.line(bx - 1, cy, bx - 1 + legSwing, cy + 2, k.armorDark);
          drawKnightSword(fg, bx - 1 + legSwing, cy + 2, -0.25, 1, 6);
        } else if (opts.dangling) {
          fg.line(bx - 1, cy, bx - 2, cy + 1, k.armorDark);
          drawKnightSword(fg, bx - 2, cy + 1, -0.6, -1, 10.5);
        } else if (opts.swordBang !== undefined && opts.swordBang > 0) {
          const swX = cx - 1.0 - opts.swordBang * 1.2;
          const swY = cy + 0.6 + squashOffset;
          fg.line(bx - 1, cy + squashOffset, swX, swY, k.armorDark);
          drawKnightSword(fg, swX, swY, -0.88, -0.34, 9.5);
        } else if (opts.swordBang !== undefined && opts.swordBang < 0) {
          const swX = cx + 0.5;
          const swY = cy + 0.5 - swordWindup + squashOffset;
          fg.line(bx, cy + squashOffset, swX, swY, k.armorDark);
          drawKnightSword(fg, swX, swY, 0.35, -1, 10);
        } else {
          const swX = cx - 1.5;
          const swY = cy + 1 - swordWindup + squashOffset;
          fg.line(bx - 1, cy + squashOffset, swX, swY, k.armorDark);
          drawKnightSword(fg, swX, swY, -0.6, -1, 10.5);
        }
      } else {
        const swX = bx + 4;
        if (opts.swordPointUp) {
          const isUp = opts.swordPointUp === 'up';
          const swY = cy - (isUp ? 3 : 1.5);
          drawKnightSword(fg, swX, swY, isUp ? 0 : 0.18, -1, isUp ? 11 : 10.5);
        } else if (opts.armsUp) {
          drawKnightSword(fg, swX, cy - 3, 0.25, -1, 7);
        } else if (opts.dangling && opts.oneHandGrab) {
          drawKnightSword(fg, swX + (opts.dangleSway ?? 0), cy + 1, 0.25, 1, 6);
        } else if (opts.swordBang !== undefined && opts.swordBang > 0) {
          const bangX = cx + 1.0;
          const bangY = cy + 0.4 + squashOffset;
          drawKnightSword(fg, bangX, bangY, -0.88, -0.36, 9.5);
        } else {
          const swY = cy + 1 - swordWindup + squashOffset;
          drawKnightSword(fg, swX, swY, 0.28, -1, 10);
        }
      }
    }
  }

  // 4. ARMOR TORSO & PAULDRONS
  const isSideProfile = base === 'E' || base === 'W';
  const torsoW =
    (isSideProfile ? 3.2 : 4.2) + (opts.squash ? 1.0 : 0) + (opts.deepBreath ? 0.5 : 0);
  const torsoH = opts.squash ? 2.4 : opts.stretch ? 3.6 : 3.0;
  fg.ellipse(bx, cy + squashOffset * 0.5, torsoW, torsoH, k.armorMid);
  fg.ellipse(bx, cy - 0.5 + squashOffset * 0.5, torsoW - 1.1, torsoH - 0.9, k.armorHi);
  const breathPauldronLift = opts.deepBreath ? -0.5 : 0;
  if (!isSideProfile) {
    const pSpread = opts.squash ? 5 : 4;
    const leftY = (grab ? -2 : -1) + breathPauldronLift;
    const rightY = (grab ? 0 : -1) + breathPauldronLift;
    fg.ellipse(bx - pSpread, cy + (leftOnViewerLeft ? leftY : rightY) + squashOffset, 1.7, 1.4, k.armorHi);
    fg.ellipse(bx + pSpread, cy + (leftOnViewerLeft ? rightY : leftY) + squashOffset, 1.7, 1.4, k.armorMid);
    // Native 100x100 pauldron trim rivets
    g.set(fg.sx(bx - pSpread), fg.sy(cy + (leftOnViewerLeft ? leftY : rightY) + squashOffset) - 1, k.hiltGold);
    g.set(fg.sx(bx + pSpread), fg.sy(cy + (leftOnViewerLeft ? rightY : leftY) + squashOffset) - 1, k.hiltGold);
  } else {
    fg.ellipse(bx, cy + (grab ? -2 : -1) + breathPauldronLift + squashOffset, 2.0, 1.5, k.armorHi);
    g.set(fg.sx(bx), fg.sy(cy + (grab ? -2 : -1) + breathPauldronLift + squashOffset) - 1, k.hiltGold);
  }

  // 5. BROWN BELT WITH SILVER BUCKLE
  const beltY = cy + 2 + squashOffset;
  const bx0 = isSideProfile ? bx - 3 : bx - 4;
  const bw = isSideProfile ? 7 : 9;
  fg.rect(bx0, beltY, bw, 2, k.beltLit);
  fg.line(bx0, beltY + 1, bx0 + bw - 1, beltY + 1, k.beltDark);
  if (base !== 'N' && base !== 'NE') {
    const buckleX =
      base === 'S' ? bx : base === 'SE' ? bx + fSign : base === 'W' ? bx - 2 : bx + 1;
    fg.rect(buckleX, beltY, 2, 2, k.buckle);
    g.rect(fg.sx(buckleX) + 1, fg.sy(beltY) + 1, 2, 2, k.armorDark);
  }

  // 6. BLUE FLOWER BADGE ON CHEST (Refined 5-petal crest in 100x100)
  if (base === 'S' || base === 'SE' || base === 'E' || base === 'W') {
    const fx = base === 'S' ? bx : base === 'SE' ? bx + fSign : base === 'W' ? bx - 1 : bx + 1;
    const fy = cy - 1 + squashOffset;
    const px = fg.sx(fx);
    const py = fg.sy(fy);
    g.ellipse(px, py - 2, 1.4, 1.4, k.flowerHi);
    g.ellipse(px - 2, py, 1.4, 1.4, k.flowerBlue);
    g.ellipse(px + 2, py, 1.4, 1.4, k.flowerBlue);
    g.ellipse(px - 1, py + 2, 1.3, 1.3, k.flowerBlue);
    g.ellipse(px + 1, py + 2, 1.3, 1.3, k.flowerBlue);
    g.ellipse(px, py, 1.3, 1.3, k.flowerCore);
  }

  // 7. CLOSED GORGET / CHIN GUARD
  fg.rect(bx - 3, cy - 3 + stretchOffset + squashOffset + headDrop, 7, 2, k.armorDark);
  if (base !== 'N') {
    fg.rect(bx - 2, cy - 3 + stretchOffset + squashOffset + headDrop, 5, 1, k.armorHi);
  }

  // 8. REFINED 100x100 ARMET HELMET + VISOR SLIT & EYES + PLUME
  const hy = cy - 6 + stretchOffset + squashOffset + headDrop;
  const hTilt =
    (opts.faceMood === 'surprised' || opts.bellow ? -1 : drooping ? 1 : 0) +
    (opts.headNod ?? 0) -
    (opts.chinUp ?? 0);
  const showEyes = opts.bellow || opts.faceMood === 'surprised' || opts.faceMood === 'scared';
  const eyeCol = opts.bellow ? k.surpriseGold : k.visorEyeHi;

  const hpx = fg.sx(bx);
  const hpy = fg.sy(hy + hTilt);

  g.squircle(hpx, fg.sy(hy - 3 + hTilt), 13.6, 8.2, k.helmetMid, 2.8);
  g.squircle(hpx, fg.sy(hy - 3.5 + hTilt), 10.8, 5.8, k.helmetLit, 2.8);
  fg.line(bx - 2, hy - 5 + hTilt, bx + 2, hy - 5 + hTilt, k.helmetHi);

  // Center crown ridge
  fg.line(bx, hy - 5 + hTilt, bx, hy - 2 + hTilt, k.helmetHi);
  fg.line(bx + 1, hy - 5 + hTilt, bx + 1, hy - 2 + hTilt, k.ridgeShade);

  if (base === 'S') {
    fg.rect(bx - 4, hy - 1 + hTilt, 9, 2, k.helmetMid);
    fg.rect(bx - 3, hy + 1 + hTilt, 7, 2, k.helmetMid);
    // Steel faceguard frame around T-shaped visor slit (Knight color scheme)
    g.rect(hpx - 10, hpy - 4, 21, 3, k.helmetLit);
    g.line(hpx - 9, hpy - 4, hpx + 9, hpy - 4, k.helmetHi);
    g.rect(hpx - 12, hpy - 3, 2, 3, k.helmetLit); // left temple notch
    g.rect(hpx + 11, hpy - 3, 2, 3, k.helmetLit); // right temple notch
    g.rect(hpx - 10, hpy + 2, 8, 7, k.helmetLit); // left cheek guard
    g.rect(hpx + 3, hpy + 2, 8, 7, k.helmetLit); // right cheek guard
    g.rect(hpx - 11, hpy + 2, 2, 6, k.helmetMid);
    g.rect(hpx + 10, hpy + 2, 2, 6, k.helmetMid);
    g.line(hpx - 3, hpy + 2, hpx - 3, hpy + 8, k.helmetHi);
    g.line(hpx + 3, hpy + 2, hpx + 3, hpy + 8, k.helmetHi);
    // T-shaped visor slit (horizontal eye slit + vertical central stem)
    g.rect(hpx - 10, hpy - 1, 21, 3, k.visorSlit);
    g.line(hpx - 10, hpy - 1, hpx + 10, hpy - 1, k.visorSeam);
    g.rect(hpx - 2, hpy + 2, 5, 7, k.visorSlit);
    g.line(hpx - 2, hpy + 2, hpx - 2, hpy + 8, k.visorSeam);
    if (showEyes) {
      g.rect(hpx - 7, hpy, 2, 2, eyeCol);
      g.rect(hpx + 6, hpy, 2, 2, eyeCol);
      if (opts.bellow) {
        g.rect(hpx - 1, hpy + 3, 3, 4, k.visorEyeHi);
      }
    }
  } else if (base === 'SE') {
    fg.rect(bx - 4, hy - 1 + hTilt, 9, 2, k.helmetMid);
    fg.rect(bx - 3, hy + 1 + hTilt, 7, 2, k.helmetMid);
    // Helper to mirror offsets cleanly between SE and SW
    const fxRect = (ox: number, oy: number, rw: number, rh: number, col: ColorRGBA) => {
      const rx = flipLookX ? hpx - ox - rw + 1 : hpx + ox;
      g.rect(rx, hpy + oy, rw, rh, col);
    };
    const fxLine = (ox1: number, oy1: number, ox2: number, oy2: number, col: ColorRGBA) => {
      const rx1 = flipLookX ? hpx - ox1 : hpx + ox1;
      const rx2 = flipLookX ? hpx - ox2 : hpx + ox2;
      g.line(rx1, hpy + oy1, rx2, hpy + oy2, col);
    };
    // Back steel dome shading + 3/4 faceguard around T-slit
    fxRect(-12, -3, 6, 11, k.helmetDark);
    fxRect(-5, -4, 17, 3, k.helmetLit); // top brow bar
    fxLine(-4, -4, 10, -4, k.helmetHi);
    fxRect(-7, -3, 2, 3, k.helmetLit); // back temple notch
    fxRect(-5, 2, 8, 7, k.helmetLit); // near cheek guard
    fxRect(-6, 2, 2, 6, k.helmetMid); // outer cheek shade
    fxRect(8, 2, 4, 7, k.helmetLit); // far cheek guard
    fxLine(2, 2, 2, 8, k.helmetHi);
    fxLine(8, 2, 8, 8, k.helmetHi);
    // T-shaped visor slit shifted to 3/4 perspective
    fxRect(-5, -1, 17, 3, k.visorSlit);
    fxLine(-5, -1, 11, -1, k.visorSeam);
    fxRect(3, 2, 5, 7, k.visorSlit);
    fxLine(3, 2, 3, 8, k.visorSeam);
    if (showEyes) {
      fxRect(-2, 0, 2, 2, eyeCol);
      fxRect(8, 0, 2, 2, eyeCol);
      if (opts.bellow) {
        fxRect(4, 3, 3, 4, k.visorEyeHi);
      }
    }
  } else if (base === 'E') {
    fg.rect(bx - 4, hy - 1 + hTilt, 8, 2, k.helmetMid);
    fg.rect(bx - 3, hy + 1 + hTilt, 7, 2, k.helmetMid);
    g.rect(hpx - 12, hpy - 3, 10, 11, k.helmetDark);
    // Side-profile faceguard & T-slit front edge
    g.rect(hpx + 2, hpy - 4, 11, 3, k.helmetLit);
    g.line(hpx + 3, hpy - 4, hpx + 12, hpy - 4, k.helmetHi);
    g.rect(hpx, hpy - 3, 2, 3, k.helmetLit); // temple notch
    g.rect(hpx + 3, hpy + 2, 7, 7, k.helmetLit); // near cheek guard
    g.line(hpx + 9, hpy + 2, hpx + 9, hpy + 8, k.helmetHi);
    g.rect(hpx + 2, hpy - 1, 11, 3, k.visorSlit); // horizontal eye slit
    g.line(hpx + 2, hpy - 1, hpx + 12, hpy - 1, k.visorSeam);
    g.rect(hpx + 10, hpy + 2, 3, 7, k.visorSlit); // vertical front slit
    if (showEyes) {
      g.rect(hpx + 8, hpy, 2, 2, eyeCol);
      if (opts.bellow) {
        g.rect(hpx + 11, hpy + 3, 2, 4, k.visorEyeHi);
      }
    }
  } else if (base === 'W') {
    fg.rect(bx - 4, hy - 1 + hTilt, 8, 2, k.helmetMid);
    fg.rect(bx - 3, hy + 1 + hTilt, 7, 2, k.helmetMid);
    g.rect(hpx + 2, hpy - 3, 10, 11, k.helmetDark);
    // West profile faceguard & T-slit front edge facing left
    g.rect(hpx - 13, hpy - 4, 11, 3, k.helmetLit);
    g.line(hpx - 12, hpy - 4, hpx - 3, hpy - 4, k.helmetHi);
    g.rect(hpx - 2, hpy - 3, 2, 3, k.helmetLit); // temple notch
    g.rect(hpx - 10, hpy + 2, 7, 7, k.helmetLit); // near cheek guard
    g.line(hpx - 9, hpy + 2, hpx - 9, hpy + 8, k.helmetHi);
    g.rect(hpx - 13, hpy - 1, 11, 3, k.visorSlit); // horizontal eye slit
    g.line(hpx - 12, hpy - 1, hpx - 2, hpy - 1, k.visorSeam);
    g.rect(hpx - 13, hpy + 2, 3, 7, k.visorSlit); // vertical front slit
    if (showEyes) {
      g.rect(hpx - 10, hpy, 2, 2, eyeCol);
      if (opts.bellow) {
        g.rect(hpx - 13, hpy + 3, 2, 4, k.visorEyeHi);
      }
    }
  } else {
    fg.rect(bx - 4, hy - 1 + hTilt, 9, 2, k.helmetDark);
    fg.rect(bx - 3, hy + 1 + hTilt, 7, 2, k.helmetDark);
    fg.line(bx - 4, hy + hTilt, bx + 4, hy + hTilt, k.visorSeam);
  }

  // Blue feathered plume crest
  if (base === 'S') {
    fg.rect(bx - 1, hy - 6 + hTilt, 3, 2, k.plumeLit);
    fg.line(bx - 1, hy - 7 + hTilt, bx + 1, hy - 7 + hTilt, k.plumeHi);
    fg.set(bx + 1, hy - 6 + hTilt, k.plumeMid);
  } else if (base === 'SE') {
    fg.rect(bx - 2 * fSign, hy - 7 + hTilt, 3, 2, k.plumeLit);
    fg.line(bx - 2 * fSign, hy - 7 + hTilt, bx, hy - 7 + hTilt, k.plumeHi);
    fg.set(bx - 3 * fSign, hy - 6 + hTilt, k.plumeMid);
    fg.set(bx - 4 * fSign, hy - 5 + hTilt, k.plumeDark);
  } else if (base === 'E') {
    fg.rect(bx - 3, hy - 7 + hTilt, 3, 2, k.plumeLit);
    fg.line(bx - 2, hy - 7 + hTilt, bx, hy - 7 + hTilt, k.plumeHi);
    fg.rect(bx - 5, hy - 6 + hTilt, 2, 2, k.plumeMid);
    fg.set(bx - 6, hy - 5 + hTilt, k.plumeDark);
  } else if (base === 'W') {
    fg.rect(bx, hy - 7 + hTilt, 3, 2, k.plumeLit);
    fg.line(bx, hy - 7 + hTilt, bx + 2, hy - 7 + hTilt, k.plumeHi);
    fg.rect(bx + 3, hy - 6 + hTilt, 2, 2, k.plumeMid);
    fg.set(bx + 5, hy - 5 + hTilt, k.plumeDark);
  } else if (base === 'N') {
    fg.rect(bx - 1, hy - 7 + hTilt, 3, 3, k.plumeLit);
    fg.line(bx - 1, hy - 7 + hTilt, bx + 1, hy - 7 + hTilt, k.plumeHi);
    fg.line(bx, hy - 4 + hTilt, bx, hy - 2 + hTilt, k.plumeMid);
    fg.set(bx, hy - 2 + hTilt, k.plumeDark);
  } else {
    fg.rect(bx - 2 * fSign, hy - 7 + hTilt, 3, 2, k.plumeLit);
    fg.line(bx - 1 * fSign, hy - 7 + hTilt, bx + 1 * fSign, hy - 7 + hTilt, k.plumeHi);
    fg.rect(bx - 3 * fSign, hy - 6 + hTilt, 2, 2, k.plumeMid);
    fg.line(bx - 2 * fSign, hy - 4 + hTilt, bx - 2 * fSign, hy - 2 + hTilt, k.plumeDark);
  }

  // 9. FULL BACK RED CAPE (N / NE / NW)
  if (base === 'N') {
    fg.ellipse(bx, cy + 1 + capeShift * 0.4, 4.6, 4.0, k.capeMid);
    fg.ellipse(bx, cy, 2.8, 3.0, k.capeLit);
    fg.line(bx + 2, cy - 1, bx + 3 + sw, cy + 4 + capeShift, k.capeDark);
    fg.line(bx - 4, cy - 2, bx + 4, cy - 2, k.capeLit);
  } else if (base === 'NE') {
    fg.ellipse(bx + (-1 - capeShift) * fSign, cy + 1, 4.0, 3.8, k.capeMid);
    fg.ellipse(bx + (-2 - capeShift) * fSign, cy, 2.3, 2.8, k.capeLit);
    fg.line(bx + 1 * fSign, cy, bx + 1 * fSign + sw, cy + 4, k.capeDark);
  }

  // 9b. RAISED LEFT-HAND GRABBED ARM
  if (grab) {
    const handY = Math.max(1, cy - 15);
    const handX =
      base === 'E'
        ? cx - 1
        : base === 'W'
        ? cx + 1
        : leftOnViewerLeft
        ? cx + hangDx - 5
        : cx + hangDx + 4;
    const shoulderX =
      base === 'E' ? bx - 1 : base === 'W' ? bx + 1 : leftOnViewerLeft ? bx - 4 : bx + 4;
    fg.line(shoulderX, cy - 2, handX, handY + 2, k.armorMid);
    fg.line(shoulderX + 1, cy - 2, handX + 1, handY + 2, k.armorHi);
    fg.rect(handX, handY, 2, 2, k.armorHi);
  }

  // 10. FRONT PROPS: SWORD & BUCKLER SHIELD (or empty resting gauntlets / marshmallow stick when sitting on log)
  if (opts.sitting) {
    const sf = opts.sitFrame ?? 0;
    const react = opts.sitReaction ?? 'calm';
    if (react === 'frightened') {
      if (base === 'S') {
        drawSeatedFrightenedArm(fg, bx - 4.0, cy - 0.8, bx - 5.4, cy - 6.2, k.armorMid, k.armorHi, k.armorDark, sf, -1);
        drawSeatedFrightenedArm(fg, bx + 4.0, cy - 0.8, bx + 5.4, cy - 6.2, k.armorMid, k.armorHi, k.armorDark, sf, 1);
      } else if (base === 'SE') {
        drawSeatedFrightenedArm(fg, bx + 3.6 * fSign, cy - 0.8, bx + 5.0 * fSign, cy - 5.8, k.armorDark, k.armorMid, k.armorDark, sf, fSign);
        drawSeatedFrightenedArm(fg, bx - 3.6 * fSign, cy - 0.8, bx - 5.6 * fSign, cy - 6.4, k.armorMid, k.armorHi, k.armorDark, sf, -fSign as -1 | 1);
      } else if (base === 'E') {
        drawSeatedFrightenedArm(fg, bx - 0.2, cy - 0.8, bx + 4.4, cy - 6.6, k.armorMid, k.armorHi, k.armorDark, sf, 1);
      } else if (base === 'W') {
        drawSeatedFrightenedArm(fg, bx + 0.2, cy - 0.8, bx - 4.4, cy - 6.6, k.armorMid, k.armorHi, k.armorDark, sf, -1);
      }
    } else if (react === 'wave') {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 4.0, cy - 0.8, bx - 2.7, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
        drawSeatedWaveArm(fg, bx + 4.0, cy - 0.8, bx + 5.4, cy - 6.0, k.armorMid, k.armorHi, k.armorDark, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx + 3.6 * fSign, cy - 0.8, bx + 2.5 * fSign, cy + 2.4, k.armorDark, k.armorMid, k.armorDark);
        drawSeatedWaveArm(fg, bx - 3.6 * fSign, cy - 0.8, bx - 5.6 * fSign, cy - 6.2, k.armorMid, k.armorHi, k.armorDark, sf);
      } else if (base === 'E') {
        drawSeatedWaveArm(fg, bx - 0.2, cy - 0.8, bx + 4.2, cy - 6.2, k.armorMid, k.armorHi, k.armorDark, sf);
      } else if (base === 'W') {
        drawSeatedWaveArm(fg, bx + 0.2, cy - 0.8, bx - 4.2, cy - 6.2, k.armorMid, k.armorHi, k.armorDark, sf);
      }
    } else if (opts.roastMarshmallow) {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 4.0, cy - 0.8, bx - 2.7, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
        const rhX = bx + 2.7;
        const rhY = cy + 2.6;
        drawSeatedRestArm(fg, bx + 4.0, cy - 0.8, rhX, rhY, k.armorMid, k.armorHi, k.armorDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, -0.18, 0.98, 6.2, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx - 3.6 * fSign, cy - 0.8, bx - 1.6 * fSign, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
        const fhX = bx + 4.4 * fSign;
        const fhY = cy + 0.9;
        drawSeatedRestArm(fg, bx + 3.6 * fSign, cy - 0.8, fhX, fhY, k.armorMid, k.armorHi, k.armorDark);
        drawRoastingMarshmallowStick(fg, fhX, fhY, 0.88 * fSign, 0.48, 8.0, sf);
      } else if (base === 'E') {
        const rhX = bx + 3.6;
        const rhY = cy + 1.0;
        drawSeatedRestArm(fg, bx - 0.2, cy - 0.8, rhX, rhY, k.armorMid, k.armorHi, k.armorDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, 0.96, -0.2, 8.2, sf);
      } else if (base === 'W') {
        const lhX = bx - 3.6;
        const lhY = cy + 1.0;
        drawSeatedRestArm(fg, bx + 0.2, cy - 0.8, lhX, lhY, k.armorMid, k.armorHi, k.armorDark);
        drawRoastingMarshmallowStick(fg, lhX, lhY, -0.96, -0.2, 8.2, sf);
      }
    } else if (base === 'S') {
      drawSeatedRestArm(fg, bx - 4.0, cy - 0.8, bx - 2.7, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
      drawSeatedRestArm(fg, bx + 4.0, cy - 0.8, bx + 2.7, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
    } else if (base === 'SE') {
      drawSeatedRestArm(fg, bx - 3.6 * fSign, cy - 0.8, bx - 1.6 * fSign, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
      drawSeatedRestArm(fg, bx + 3.6 * fSign, cy - 0.8, bx + 2.5 * fSign, cy + 2.4, k.armorDark, k.armorMid, k.armorDark);
    } else if (base === 'E') {
      drawSeatedRestArm(fg, bx - 0.2, cy - 0.8, bx + 2.2, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
    } else if (base === 'W') {
      drawSeatedRestArm(fg, bx + 0.2, cy - 0.8, bx - 2.2, cy + 2.6, k.armorMid, k.armorHi, k.armorDark);
    }
  } else if (opts.armsUp) {
    if (base === 'N' || base === 'NE') {
      drawKnightShield(fg, bx - 5, cy - 3, 'side');
    } else if (base === 'E') {
      drawKnightSword(fg, bx + 2, cy - 2, 0.45, -1, 7);
    } else if (base === 'W') {
      drawKnightShield(fg, bx - 3, cy - 3, 'side');
    } else {
      drawKnightSword(fg, bx - 5, cy - 2, -0.28, -1, 7);
      drawKnightShield(fg, bx + 5, cy - 3, 'front');
    }
  } else if (grab) {
    if (base === 'S') {
      fg.line(bx - 4, cy, bx - 5 + legSwing, cy + 2, k.armorHi);
      drawKnightSword(fg, bx - 5 + legSwing, cy + 2, -0.25, 1, 6);
      drawKnightShield(fg, bx - 3 + legSwing, cy + 3, 'front');
    } else if (base === 'SE') {
      fg.line(bx - 4, cy, bx - 4 + legSwing, cy + 2, k.armorHi);
      drawKnightSword(fg, bx - 4 + legSwing, cy + 2, -0.25, 1, 6);
      drawKnightShield(fg, bx - 2 + legSwing, cy + 3, 'front');
    } else if (base === 'E') {
      drawKnightShield(fg, bx + 4 + legSwing, cy + 3, 'sideRight');
      fg.line(bx + 1, cy, bx + 1 + legSwing, cy + 2, k.armorHi);
      drawKnightSword(fg, bx + 1 + legSwing, cy + 2, 0.25, 1, 6);
    } else if (base === 'W') {
      drawKnightShield(fg, bx - 3 + legSwing, cy + 3, 'side');
    } else {
      fg.line(bx + 4, cy, bx + 4 + legSwing, cy + 2, k.armorDark);
      drawKnightSword(fg, bx + 4 + legSwing, cy + 2, 0.25, 1, 6);
      drawKnightShield(fg, bx + 2 + legSwing, cy + 3, 'side');
    }
  } else if (opts.dangling) {
    if (base === 'S') {
      fg.line(bx - 4, cy - 1, bx - 5, cy + 1, k.armorMid);
      drawKnightSword(fg, bx - 5, cy + 1, -0.32, -1, 10);
      drawKnightShield(fg, bx + 5 + sw, cy + 1, 'front');
    } else if (base === 'SE') {
      fg.line(bx - 4, cy - 1, bx - 4, cy + 1, k.armorMid);
      drawKnightSword(fg, bx - 4, cy + 1, -0.32, -1, 10);
      drawKnightShield(fg, bx + 4 + sw, cy + 1, 'front');
    } else if (base === 'E') {
      fg.line(bx + 1, cy, bx + 2, cy + 1, k.armorMid);
      drawKnightSword(fg, bx + 2, cy + 1, 0.52, -1, 10);
    } else if (base === 'W') {
      drawKnightShield(fg, bx - 3 + sw, cy + 1, 'side');
    } else {
      drawKnightShield(fg, bx - 5 + sw, cy + 1, 'side');
    }
  } else if (opts.swordPlantDown) {
    // Victory planted-sword pose: sword planted point-down, both gauntlets resting on hilt, shield out front
    if (base === 'S') {
      const sx = bx - 0.5;
      const sy = cy - 0.5 + squashOffset * 0.5;
      drawKnightSword(fg, sx, sy, 0, 1, 8.0);
      fg.line(bx - 4, cy - 1 + squashOffset, sx - 0.8, sy - 0.8, k.armorMid);
      fg.line(bx + 4, cy - 1 + squashOffset, sx + 0.8, sy - 0.8, k.armorMid);
      fg.rect(sx - 1.1, sy - 1.2, 2.2, 1.3, k.armorHi);
      drawKnightShield(fg, bx + 3.8, cy + 1.4 + squashOffset * 0.5, 'front');
    } else if (base === 'SE') {
      const sx = bx + 1.3 * fSign;
      const sy = cy - 0.5 + squashOffset * 0.5;
      drawKnightSword(fg, sx, sy, 0.04 * fSign, 1, 8.0);
      fg.line(bx - 3.6 * fSign, cy - 1 + squashOffset, sx - 0.5 * fSign, sy - 0.8, k.armorMid);
      fg.line(bx + 3.4 * fSign, cy - 1 + squashOffset, sx + 0.6 * fSign, sy - 0.8, k.armorMid);
      fg.rect(sx - 1.0, sy - 1.2, 2.0, 1.3, k.armorHi);
      drawKnightShield(fg, bx + 4.3 * fSign, cy + 1.2 + squashOffset * 0.5, 'front');
    } else if (base === 'E') {
      const sx = bx + 2.8;
      const sy = cy - 0.5 + squashOffset * 0.5;
      drawKnightSword(fg, sx, sy, 0.05, 1, 8.0);
      fg.line(bx - 0.5, cy - 1 + squashOffset, sx - 0.3, sy - 0.8, k.armorDark);
      fg.line(bx + 1.4, cy - 1 + squashOffset, sx + 0.3, sy - 0.8, k.armorMid);
      fg.rect(sx - 0.8, sy - 1.2, 1.8, 1.3, k.armorHi);
    } else if (base === 'W') {
      const sx = bx - 2.8;
      const sy = cy - 0.5 + squashOffset * 0.5;
      drawKnightSword(fg, sx, sy, -0.05, 1, 8.0);
      fg.line(bx + 0.5, cy - 1 + squashOffset, sx + 0.3, sy - 0.8, k.armorDark);
      fg.line(bx - 1.4, cy - 1 + squashOffset, sx - 0.3, sy - 0.8, k.armorMid);
      fg.rect(sx - 1.0, sy - 1.2, 1.8, 1.3, k.armorHi);
      drawKnightShield(fg, bx - 4.2, cy + 1.2 + squashOffset * 0.5, 'side');
    } else {
      const dirXSign = base === 'N' ? 1 : fSign;
      const sx = bx + 2.5 * dirXSign;
      const sy = cy - 0.5 + squashOffset * 0.5;
      drawKnightSword(fg, sx, sy, 0.04 * dirXSign, 1, 8.0);
      fg.line(bx + 3.5 * dirXSign, cy - 1 + squashOffset, sx, sy - 0.8, k.armorMid);
      fg.rect(sx - 0.9, sy - 1.2, 1.8, 1.3, k.armorHi);
      drawKnightShield(fg, bx - 4.7 * dirXSign, cy + 0.9 + squashOffset * 0.5, 'side');
    }
  } else {
    let fShieldX = cx + 5;
    let fShieldY = cy + shieldDy + squashOffset;
    if (base === 'S') {
      fShieldX = cx + 5 + shieldDx * 0.4;
      drawKnightShield(fg, fShieldX, fShieldY, 'front');
    } else if (base === 'SE') {
      fShieldX = cx + 4 + shieldDx * fSign;
      drawKnightShield(fg, fShieldX, fShieldY, 'front');
    } else if (base === 'W') {
      // Left-hand buckler shield sits on the near side facing West (-X)
      fShieldX = cx - 3 - shieldDx;
      drawKnightShield(fg, fShieldX, fShieldY, 'side');
    } else if (base === 'NE') {
      fShieldX = cx - 5 + shieldDx * 0.4 * fSign;
      fShieldY = cy + shieldDy;
      drawKnightShield(fg, fShieldX, fShieldY, 'side');
    } else if (base === 'N') {
      fShieldX = cx - 5;
      fShieldY = cy + shieldDy;
      drawKnightShield(fg, fShieldX, fShieldY, 'side');
    }
    if (opts.shieldFlash && base !== 'E') {
      fg.line(fShieldX - 1.5, fShieldY - 1.5, fShieldX + 1.5, fShieldY + 1.5, [255, 252, 224, 245]);
      fg.line(fShieldX - 1.5, fShieldY + 1.5, fShieldX + 1.5, fShieldY - 1.5, k.surpriseGold);
      fg.set(fShieldX, fShieldY, [255, 255, 255, 255]);
    }

    if (attackPose && !attackPose.behind) {
      const shX = base === 'E' ? bx + 1 : base === 'N' || base === 'NE' ? bx + 4 : bx - 4;
      fg.line(shX, cy - 1, attackPose.hx, attackPose.hy, k.armorMid);
      fg.set(attackPose.hx, attackPose.hy, k.armorHi);
      drawKnightSword(
        fg,
        attackPose.hx,
        attackPose.hy,
        attackPose.dx,
        attackPose.dy,
        attackPose.len
      );
    } else if (!attackPose) {
      if (base === 'S') {
        if (opts.swordPointUp) {
          const isUp = opts.swordPointUp === 'up';
          const sx = cx - 5.2;
          const sy = cy - (isUp ? 3 : 1.5);
          fg.line(bx - 4, cy - 1, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, isUp ? 0 : -0.18, -1, isUp ? 11 : 10.5);
        } else if (opts.swordBang !== undefined && opts.swordBang > 0) {
          const sx = cx - 1.5 + opts.swordBang * 0.8;
          const sy = cy + 0.6 + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, 0.92, -0.36, 9.5);
        } else if (opts.swordBang !== undefined && opts.swordBang < 0) {
          const sx = cx - 5.8;
          const sy = cy + 0.5 - swordWindup + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, -0.65, -0.85, 10);
        } else {
          const sx = cx - 5;
          const sy = cy + 1 - swordWindup + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, -0.28, -1, 10);
        }
      } else if (base === 'SE') {
        if (opts.swordPointUp) {
          const isUp = opts.swordPointUp === 'up';
          const sx = cx - 4.4;
          const sy = cy - (isUp ? 3 : 1.5);
          fg.line(bx - 4, cy - 1, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, isUp ? 0 : -0.2, -1, isUp ? 11 : 10.5);
        } else if (opts.swordBang !== undefined && opts.swordBang > 0) {
          const sx = cx - 1.2 + opts.swordBang * 0.8;
          const sy = cy + 0.6 + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, 0.92, -0.35, 9.5);
        } else if (opts.swordBang !== undefined && opts.swordBang < 0) {
          const sx = cx - 5.2;
          const sy = cy + 0.4 - swordWindup + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, -0.65, -0.85, 10);
        } else {
          const sx = cx - 4;
          const sy = cy + 1 - swordWindup + squashOffset;
          fg.line(bx - 4, cy - 1 + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, -0.32, -1, 10);
        }
      } else if (base === 'E') {
        if (opts.swordPointUp) {
          const isUp = opts.swordPointUp === 'up';
          const sx = cx + 2;
          const sy = cy - (isUp ? 3 : 1.5);
          fg.line(bx + 1, cy - 1, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, isUp ? 0 : 0.25, -1, isUp ? 11 : 10.5);
        } else if (opts.swordBang !== undefined && opts.swordBang > 0) {
          const sx = cx + 2.2 + opts.swordBang * 0.6;
          const sy = cy + 0.4 + squashOffset;
          fg.line(bx + 1, cy + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, 0.88, -0.34, 9.5);
        } else if (opts.swordBang !== undefined && opts.swordBang < 0) {
          const sx = cx - 0.5;
          const sy = cy + 0.6 - swordWindup + squashOffset;
          fg.line(bx + 1, cy + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, -0.35, -1, 10);
        } else {
          const sx = cx + 2;
          const sy = cy + 1 - swordWindup + squashOffset;
          fg.line(bx + 1, cy + squashOffset, sx, sy, k.armorMid);
          fg.set(sx, sy + 1, k.armorHi);
          drawKnightSword(fg, sx, sy, 0.52, -1, 10);
        }
      }
    }
  }
}

interface AttackSwordPose {
  hx: number;
  hy: number;
  dx: number;
  dy: number;
  len: number;
  behind: boolean;
}

function getKnightBaseAttackPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  kFrame: number
): AttackSwordPose {
  if (base === 'S') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 5, hy: cy, dx: -0.65, dy: -0.85, len: 10, behind: false };
      case 1:
        return { hx: bx - 5, hy: cy - 2, dx: -0.95, dy: -0.45, len: 10, behind: false };
      case 2:
        return { hx: bx - 4, hy: cy - 1, dx: -0.8, dy: 0.45, len: 10, behind: false };
      case 3:
        return { hx: bx - 1, hy: cy + 2, dx: 0.22, dy: 1.0, len: 9, behind: false };
      case 4:
        return { hx: bx + 3, hy: cy + 2, dx: 0.9, dy: 0.45, len: 9, behind: false };
      default:
        return { hx: bx - 4, hy: cy + 2, dx: -0.4, dy: -0.9, len: 10, behind: false };
    }
  }
  if (base === 'SE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx - 4, hy: cy, dx: -0.15, dy: -1.0, len: 10, behind: false };
      case 1:
        return { hx: bx + 1, hy: cy - 4, dx: 0.85, dy: -0.55, len: 10, behind: true };
      case 2:
        return { hx: bx - 3, hy: cy - 2, dx: -0.7, dy: -0.7, len: 10, behind: false };
      case 3:
        return { hx: bx - 3, hy: cy + 1, dx: -0.85, dy: 0.65, len: 9, behind: false };
      case 4:
        return { hx: bx - 2, hy: cy + 2, dx: -0.25, dy: 0.95, len: 8, behind: false };
      default:
        return { hx: bx - 4, hy: cy + 2, dx: -0.35, dy: -0.95, len: 10, behind: false };
    }
  }
  if (base === 'SE') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 5, hy: cy, dx: -0.65, dy: -0.8, len: 10, behind: false };
      case 1:
        return { hx: bx - 5, hy: cy - 2, dx: -0.95, dy: -0.4, len: 10, behind: false };
      case 2:
        return { hx: bx - 1, hy: cy - 2, dx: 0.75, dy: -0.65, len: 10, behind: false };
      case 3:
        return { hx: bx + 2, hy: cy + 1, dx: 0.85, dy: 0.65, len: 10, behind: false };
      case 4:
        return { hx: bx + 1, hy: cy + 2, dx: 0.3, dy: 0.95, len: 8, behind: false };
      default:
        return { hx: bx - 3, hy: cy + 2, dx: -0.35, dy: -0.95, len: 10, behind: false };
    }
  }
  if (base === 'E') {
    switch (kFrame) {
      case 0:
        return { hx: bx, hy: cy, dx: -0.25, dy: -1.0, len: 10, behind: false };
      case 1:
        return { hx: bx - 2, hy: cy - 1, dx: -0.75, dy: -0.7, len: 10, behind: false };
      case 2:
        return { hx: bx + 1, hy: cy - 2, dx: 0.75, dy: -0.7, len: 10, behind: false };
      case 3:
        return { hx: bx + 2, hy: cy, dx: 1.0, dy: 0.15, len: 9, behind: false };
      case 4:
        return { hx: bx + 2, hy: cy + 2, dx: 0.75, dy: 0.7, len: 9, behind: false };
      default:
        return { hx: bx + 2, hy: cy + 2, dx: 0.55, dy: -0.85, len: 10, behind: false };
    }
  }
  if (base === 'W') {
    switch (kFrame) {
      case 0:
        return { hx: bx, hy: cy, dx: 0.25, dy: -1.0, len: 10, behind: true };
      case 1:
        return { hx: bx + 2, hy: cy - 1, dx: 0.75, dy: -0.7, len: 10, behind: true };
      case 2:
        return { hx: bx - 1, hy: cy - 2, dx: -0.75, dy: -0.7, len: 10, behind: true };
      case 3:
        return { hx: bx - 3, hy: cy, dx: -1.0, dy: 0.15, len: 10, behind: true };
      case 4:
        return { hx: bx - 2, hy: cy + 2, dx: -0.75, dy: 0.7, len: 10, behind: true };
      default:
        return { hx: bx - 2, hy: cy + 2, dx: -0.6, dy: -0.85, len: 10.5, behind: true };
    }
  }
  if (base === 'NE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
      case 1:
        return { hx: bx + 5, hy: cy, dx: 0.95, dy: -0.2, len: 9, behind: true };
      case 2:
        return { hx: bx + 3, hy: cy - 3, dx: 0.1, dy: -1.0, len: 10, behind: true };
      case 3:
        return { hx: bx - 4, hy: cy - 2, dx: -0.85, dy: -0.65, len: 10, behind: true };
      case 4:
        return { hx: bx - 5, hy: cy - 1, dx: -0.95, dy: -0.1, len: 9, behind: false };
      default:
        return { hx: bx + 4, hy: cy + 1, dx: 0.35, dy: -0.95, len: 10, behind: true };
    }
  }
  if (base === 'NE') {
    switch (kFrame) {
      case 0:
        return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
      case 1:
        return { hx: bx + 5, hy: cy + 2, dx: 0.95, dy: 0.25, len: 9, behind: true };
      case 2:
        return { hx: bx + 5, hy: cy - 1, dx: 0.8, dy: -0.6, len: 10, behind: true };
      case 3:
        return { hx: bx + 4, hy: cy - 3, dx: 0.6, dy: -0.85, len: 10, behind: true };
      case 4:
        return { hx: bx - 3, hy: cy - 4, dx: -0.6, dy: -0.85, len: 9, behind: true };
      default:
        return { hx: bx + 4, hy: cy + 1, dx: 0.4, dy: -0.9, len: 10, behind: true };
    }
  }
  switch (kFrame) {
    case 0:
      return { hx: bx + 5, hy: cy + 1, dx: 0.65, dy: -0.75, len: 9, behind: true };
    case 1:
      return { hx: bx + 5, hy: cy - 1, dx: 0.95, dy: -0.4, len: 9, behind: true };
    case 2:
      return { hx: bx + 5, hy: cy - 3, dx: 0.5, dy: -0.9, len: 10, behind: true };
    case 3:
      return { hx: bx - 3, hy: cy - 5, dx: -0.45, dy: -0.95, len: 9, behind: true };
    case 4:
      return { hx: bx - 5, hy: cy - 2, dx: -0.9, dy: -0.4, len: 9, behind: true };
    default:
      return { hx: bx + 4, hy: cy + 1, dx: 0.4, dy: -0.9, len: 10, behind: true };
  }
}

function getKnightAttackSwordPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  frame: number
): AttackSwordPose {
  // Smooth 8-frame curve interpolated across the 6 directional keyframes
  const lerpPose = (a: AttackSwordPose, b: AttackSwordPose, t: number): AttackSwordPose => ({
    hx: a.hx + (b.hx - a.hx) * t,
    hy: a.hy + (b.hy - a.hy) * t,
    dx: a.dx + (b.dx - a.dx) * t,
    dy: a.dy + (b.dy - a.dy) * t,
    len: a.len + (b.len - a.len) * t,
    behind: t < 0.5 ? a.behind : b.behind,
  });

  const p0 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 0);
  const p1 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 1);
  const p2 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 2);
  const p3 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 3);
  const p4 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 4);
  const p5 = getKnightBaseAttackPose(base, flipLookX, bx, cy, 5);

  switch (frame) {
    case 0:
      return lerpPose(p5, p0, 0.55);
    case 1:
      return p0;
    case 2:
      return p1;
    case 3:
      return p2;
    case 4:
      return p3;
    case 5:
      return p4;
    case 6:
      return lerpPose(p4, p5, 0.55);
    default:
      return p5;
  }
}

// -------------------------------------------------------------
// AUTOBATTLER UNITS ROSTER (100x100 Native, 8 Frames/Anim)
// -------------------------------------------------------------
export const BATTLER_UNITS: UnitDef[] = [
  {
    id: 'knight',
    name: 'Royal Knight',
    title: 'Chibi Plumed Armet · Buckler Vanguard',
    faction: 'Humanity',
    role: 'Vanguard',
    traits: ['Kingdom', 'Guardian'],
    cost: 2,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 820,
    maxMana: 60,
    attackDmg: 68,
    attackSpeed: 0.85,
    attackRange: 1,
    armor: 40,
    attackName: 'Shield Bash & Slash',
    attackDesc:
      'Buckler bash with his steel-rimmed round buckler followed by a crescent-arc sword slash.',
    passiveName: 'Provocation',
    passiveDesc:
      'Bangs his sword against his buckler twice (frames 2 & 6) with bright clang sparks, pulsing the adjacent 1-hex ground outward and spreading dust to taunt nearby foes without dealing damage.',
    passiveFrameLabels: [
      'Pull Sword',
      'Shield Bang 1!',
      'Recoil',
      'Raise Sword',
      'Deep Breath',
      'Shield Bang 2!',
      'Hex Pulse & Dust',
      'Back to Guard',
    ],
    frontalReductionPct: 0,
    superName: 'Aegis Slam',
    superDesc:
      'Raises and charges his buckler (frames 1–5), slams it down to pulse the 1-hex ground outward (frames 6–7) without dealing damage, and deploys a protective blue barrier bubble (frames 8–12).',
    superFrameLabels: [
      'Crouch Brace',
      'Lift Buckler',
      'Arcane Ring',
      'Charge Surge',
      'Peak Apex',
      'Plunge Down',
      'Ground Slam!',
      'Barrier Burst',
      'Bubble Shield',
      'Bubble Pulse',
      'Hold Guard',
      'Guard Ready',
    ],
    designSpecs: [
      '100×100 rounded steel helmet with T-shaped visor slit & cheek plates',
      'Feathered royal blue plume crest & brass pauldron rivets',
      'Grey plate armor with 5-petal royal blue chest flower badge',
      'Royal blue cape & beveled brown belt with silver frame buckle',
      'Fuller-grooved steel sword & riveted round buckler',
    ],
    drawFn: drawKnightDirectional,
  },
  {
    id: 'barbarian',
    name: 'Wolf Barbarian',
    title: 'Wolf-Head Hood · Greataxe Berserker',
    faction: 'Humanity',
    role: 'Bruiser',
    traits: ['Wild', 'Berserker'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 940,
    maxMana: 50,
    attackDmg: 86,
    attackSpeed: 0.9,
    attackRange: 1,
    armor: 26,
    attackName: 'Wide Axe Swing',
    attackDesc:
      'Crushing two-handed greataxe cleave with smooth anticipation wind-up, impact, and follow-through.',
    passiveName: 'Wolfblood Rage',
    passiveDesc:
      'Roars first on activation with an angry callout, then surrounds himself with small curling red rage wisps and rising embers that trail behind as he moves.',
    frontalReductionPct: 0,
    superName: 'Whirlwind Spin',
    superDesc:
      'Coils low and whips through every 45° angle of a full 360° 12-frame whirlwind spin while gripping a blazing white silhouette of his axe rod, leaving heavy crescent slash trails and dust puffs behind.',
    superFrameLabels: [
      'Deep Brace',
      'Wind-Up -45°',
      'Spin +45°',
      'Spin +90°',
      'Spin +135°',
      'Spin +180°',
      'Spin +225°',
      'Spin +270°',
      'Spin +315°',
      '360° Slam',
      'Heavy Follow',
      'Brace Recover',
    ],
    designSpecs: [
      '100×100 pointed wolf-head helmet with lupine snout, ears & sculpted ivory fangs',
      'Smoothed facial features with clean eyes, diagonal red scar & snarling/roaring mouth',
      'Smooth sculpted grey beard & bare muscular chest with stitched brown strap',
      'Fur-trimmed brown belt with engraved round bronze buckle',
      'Fur-cuffed brown boots & bevel-edged big grey greataxe',
    ],
    drawFn: drawBarbarianDirectional,
  },
  {
    id: 'assassin',
    name: 'Shadow Assassin',
    title: 'Crimson-Masked Hood · Dual Dagger Rogue',
    faction: 'Humanity',
    role: 'Assassin',
    traits: ['Shadow', 'Rogue'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 640,
    maxMana: 45,
    attackDmg: 74,
    attackSpeed: 1.25,
    attackRange: 1,
    armor: 22,
    attackName: 'Double Dagger Slash',
    attackDesc:
      'Quick twin-blade cross slash from a low crouched stance using two short red-glinting silver daggers.',
    attackFrameLabels: [
      'Coil Daggers',
      'Right Slash',
      'Slash Follow',
      'Cross Swap',
      'Left Slash',
      'Cross Follow',
      'Snap Return',
      'Crouch Ready',
    ],
    passiveName: 'Vanish',
    passiveDesc:
      'Assumes a low slouched stealth stance in place while turning semi-transparent invisible with a flowing purple aura around his edges.',
    passiveFrameLabels: [
      'Slouch Fade',
      'Purple Edge Aura',
      'Invisible',
      'Edge Flow',
      'Slouched Stealth',
      'Aura Ripple',
      'Invisible',
      'Hold Stealth',
    ],
    frontalReductionPct: 0,
    superName: 'Shadow Slash',
    superDesc:
      'Front-flips head-first into his shadow amidst light shinobi cloud poofs (frames 1–5), resurfaces behind a single target to carve a huge two-beat X double slash (frames 6–9), and lands cleanly (frames 10–12).',
    superFrameLabels: [
      'Crouch Poof',
      'Front-Flip Launch',
      'Flip Dive',
      'Shadow Submerge',
      'Cloud Vanish',
      'Resurface Burst',
      'Diagonal Slash 1',
      'Cross Slash 2 (X)',
      'Backflip Kick-Off',
      'Flip Touchdown',
      'Crouch Land',
      'Crouch Ready',
    ],
    designSpecs: [
      'Near-black charcoal-navy (#232842) compact hood',
      'Layered spiky silver-white hair locks & keen eyes above an outlined red mask',
      'Flowy red fabric scarf wrapped into the cowl and drifting to one side',
      'Charcoal-navy tunic & slim trousers, thin red belt with brown buckle, and slim dark navy boots',
      'Two short silver daggers with flowing purple edge aura during Vanish stealth',
    ],
    drawFn: drawAssassinDirectional,
  },
  {
    id: 'archer',
    name: 'Elven Archer',
    title: 'Leaf-Crowned Elf · Sustained Line DPS',
    faction: 'Humanity',
    role: 'Ranger',
    traits: ['Sylvan', 'Marksman'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 580,
    maxMana: 55,
    attackDmg: 64,
    attackSpeed: 1.05,
    attackRange: 4,
    armor: 16,
    attackName: 'Longbow Shot',
    attackDesc:
      'Draws her orange-brown wooden longbow, takes steady aim, and releases a crisp arrow shot.',
    attackFrameLabels: [
      'Nock Arrow',
      'Draw String',
      'Pull Aim',
      'Full Draw',
      'Release!',
      'Follow-Through',
      'Lower Bow',
      'Ready Stance',
    ],
    passiveName: 'Rapid Rhythm',
    passiveDesc:
      'Draws and re-nocks faster each step (slow on frame 1 to a speed blur by frame 8), building up to 4 stacks of small speed lines and a growing yellow wisp aura that resets on the loop.',
    passiveFrameLabels: [
      'Slow Draw (1x)',
      'Loose (Stack 1)',
      'Quick Nock (2x)',
      'Snap (Stack 2)',
      'Rapid Draw (3x)',
      'Burst (Stack 3)',
      'Blur Volley (4x)',
      'Blur Reset',
    ],
    frontalReductionPct: 0,
    superName: 'Golden Lightning Volley',
    superDesc:
      'Draws and compresses a long wind-charged bow stance (frames 1–7), looses a piercing volley with heavy backward recoil kick (frames 8–9), and recovers back to ready stance (frames 10–12).',
    superFrameLabels: [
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
    designSpecs: [
      '100×100 blonde elf with high fluffy ponytail, double green leaf tie & pointed ears',
      'Forest-green cloak & tunic with cream trim, brown belt with round gold buckle, and brown boots',
      'Prominent angled leather quiver with tan cuff carrying three cream-feathered arrows',
      'Curved wooden longbow in warm orange-brown with flexed cream bowstring',
      'Stacks Rapid Rhythm (1–4) with small speed lines & a growing yellow wisp aura',
    ],
    drawFn: drawArcherDirectional,
  },
  {
    id: 'mage',
    name: 'Arcane Mage',
    title: 'Witch-Hatted Sorceress · AoE Controller',
    faction: 'Humanity',
    role: 'AoE Controller',
    traits: ['Arcane', 'Controller'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 560,
    maxMana: 60,
    attackDmg: 58,
    attackSpeed: 0.9,
    attackRange: 3,
    armor: 16,
    attackName: 'Fire Bolt',
    attackDesc:
      'Crisp flick of her twisted wooden broom-staff while flying astride, launching a small fire bolt from its front orb.',
    attackFrameLabels: [
      'Pull Nose Up',
      'Ignite Orb',
      'Broom Flick',
      'Bolt Release',
      'Flick Follow',
      'Recover',
      'Level Hover',
      'Ready Stance',
    ],
    passiveName: 'Fiery Cascade',
    passiveDesc:
      'Shares her broom-staff flick attack animation as Fire Bolt ignites flames that cascade and spread to enemies on nearby hexes.',
    passiveFrameLabels: [
      'Pull Nose Up',
      'Ignite Orb',
      'Broom Flick',
      'Flame Spread',
      'Flick Follow',
      'Recover',
      'Level Hover',
      'Ready Stance',
    ],
    frontalReductionPct: 0,
    superName: 'Glacial Nova',
    superDesc:
      'Gathers power and rears upward on her broom-staff (frames 1–3), floats high in the air surrounded by circling ice shards while channeling Glacial Nova (frames 4–9), and swoops back down cleanly (frames 10–12).',
    superFrameLabels: [
      'Gather Power',
      'Lift Off',
      'Ascend High',
      'Levitate Peak',
      'Channel Shards',
      'Ice Shard Orbit',
      'Summon Glacier',
      'Glacier Impact',
      'Shard Peak',
      'Descend',
      'Hover Cushion',
      'Ready Stance',
    ],
    designSpecs: [
      '100×100 big purple witch hat with cream brim edge, orange-brown band & square gold buckle',
      'Long wavy red hair cascading over a purple collar & shoulders',
      'Flowing purple robe with cream trim, brown waist belt & slim cuffed brown boots',
      'Dual-use twisted wooden broom-staff: golden-straw broom tail behind, glowing lavender orb in front',
      'Rides hovering astride her flying broom-staff by default across all 8 directions',
    ],
    drawFn: drawMageDirectional,
  },
  {
    id: 'e403',
    name: 'E-403',
    title: 'Petal-Shell Knight · Armored Core Vanguard',
    faction: 'Machines',
    conceptImageUrl: '/assets/aistudio/image_47ffdfb0.png',
    role: 'Vanguard',
    traits: ['Machines', 'Juggernaut'],
    cost: 2,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 880,
    maxMana: 60,
    attackDmg: 64,
    attackSpeed: 0.85,
    attackRange: 1,
    armor: 46,
    attackName: 'Petal Poke / Rolling Bump',
    attackDesc:
      'Stands open and extends one thick padded front petal to poke the opponent; while shielded, stays sealed in Defense Mode and rolls forward to bump the opponent.',
    attackFrameLabels: [
      'Cock Petal / Roll Back',
      'Wind-Up',
      'Thrust / Roll Forward',
      'Petal Poke / Bump!',
      'Impact Follow',
      'Retract / Rebound',
      'Settle Stance',
      'Ready Guard',
    ],
    passiveName: 'Provocation',
    passiveDesc:
      'Braces on its back petal-legs and raises both front two petal-legs high to taunt the enemy (frames 1–4), flares narrow bright teal eye-lights, vents seam steam (frame 5), emits a red alarm pulse ring along the ground (frames 6–7), and snaps shut into Defense formation (frame 8).',
    passiveFrameLabels: [
      'Brace Back',
      'Raise Front Legs!',
      'Taunt Wave',
      'Taunt Shake',
      'Seam Steam',
      'Red Alarm Ring',
      'Pulse Expand',
      'Defense Lock',
    ],
    frontalReductionPct: 0,
    superName: 'Aegis Barrier',
    superDesc:
      'Closes into solid Defense formation with a T-shaped visor hole while the shell glows red and emits a red activation ring, locks a shimmering crimson protective barrier bubble overhead, then holds Defense Mode while shielded.',
    superFrameLabels: [
      'Draw Petals',
      'Defense Lock',
      'Red Glow Rise',
      'Shell Glow',
      'Core & Eyes Peak',
      'Field Charge',
      'Barrier Lock',
      'Shimmer Hold',
      'Barrier Pulse',
      'Field Hold',
      'Slight Open',
      'Guard Barrier',
    ],
    designSpecs: [
      'Chunky orb-bodied machine built from 6 thick, curved, padded armor petals hinged around a hollow #16142A void core',
      'Front two petal-legs feature inner visor-notch cutouts that lock edge-to-edge to form the T-shaped visor hole',
      'When unshielded, pokes enemies with one front padded petal; while shielded, stays sealed in Defense Mode and rolls to bump opponents',
      'Single continuous dark #0a131a horizontal seam line across the closed armored ball with high-visibility etched E-403 nameplate',
      'Provocation raises both front two petal-legs upward to taunt enemies; snaps shut mid-air on hops and lands with a dust puff',
    ],
    drawFn: drawE403Directional,
  },
  {
    id: 'rzr',
    name: 'RZR',
    title: 'Floating Saw-Core · Alarm Droid',
    faction: 'Machines',
    conceptImageUrl: '/assets/aistudio/image_47ffdfb0.png',
    role: 'Bruiser',
    traits: ['Machines', 'Sawframe'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 920,
    maxMana: 50,
    attackDmg: 84,
    attackSpeed: 0.92,
    attackRange: 1,
    armor: 30,
    attackName: 'Torso Saw Slash',
    attackDesc:
      'Spins up the horizontal circular sawblade inside its middle torso and darts forward to cleave foes with a glowing red saw arc.',
    attackFrameLabels: [
      'Pull Back',
      'Rev Sawblade',
      'Surge Forward',
      'Torso Saw Slash!',
      'Blade Cleave',
      'Follow-Through',
      'Recoil Hover',
      'Hover Ready',
    ],
    passiveName: 'Frenzy',
    passiveDesc:
      'Activates its red police-alarm head to glow and sweep beacons while venting steam and accelerating its torso sawblade to peak RPM.',
    passiveFrameLabels: [
      'Siren Ignite!',
      'Steam Vent 1',
      'Sweep Beacon',
      'Steam Burst',
      'High RPM!',
      'Alarm Strobe 1',
      'Alarm Strobe 2',
      'Siren Overdrive',
    ],
    frontalReductionPct: 0,
    superName: 'Core Split Saw',
    superDesc:
      'Separates its upper and lower hemispheres vertically while the middle torso sawblade expands wide outwards and spins rapidly to shred surrounding enemies.',
    superFrameLabels: [
      'Core Charge',
      'Begin Split',
      'Hemispheres Split',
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
    designSpecs: [
      'Pure floating sphere droid in dark slate-teal armor levitating on a subtle elongated teal hover light',
      'Police-style red alarm beacon mounted on the top crown—dormant dark ruby normally, glowing and sweeping siren beams ONLY when Frenzy is active',
      'Horizontal circular sawblade seated inside its middle equator that stays idle at rest and spins up with a glowing red edge during attacks',
      'Super splits the upper and lower hemispheres apart vertically while expanding the central sawblade and unleashing a multi-blade red sawstorm across Ring 1',
      'Smooth elevated levitation glide when moving between hexes with no ground hop or dust impact',
    ],
    drawFn: drawRzrDirectional,
  },
  {
    id: 'exe',
    name: '.exe',
    title: 'Techno-Cloak Phantom · Cyber Assassin',
    faction: 'Machines',
    conceptImageUrl: '/assets/aistudio/image_47ffdfb0.png',
    role: 'Assassin',
    traits: ['Machines', 'Phantom'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 8 },
    maxHp: 620,
    maxMana: 50,
    attackDmg: 76,
    attackSpeed: 1.28,
    attackRange: 1,
    armor: 20,
    attackName: 'Vanish Backflip Strike',
    attackDesc:
      'Quickly vanishes in a glitch blink, reappears at the enemy’s hex to deliver a single sharp cloak-blade strike, and backflips cleanly away from the enemy back to its original hex.',
    attackFrameLabels: [
      'Glitch Vanish',
      'Blink Fade',
      'Appear at Foe',
      'Single Strike!',
      'Backflip Away',
      'Aerial Flip',
      'Flip Descent',
      'Land & Settle',
    ],
    passiveName: 'Vanish',
    passiveDesc:
      'Draws its flowing translucent cloak tight as spectral scanlines flicker into a dithered ghost silhouette with only the scrolling black-disk visor and luminous trim visible.',
    passiveFrameLabels: [
      'Wrap & Flicker',
      'Trim Glint 1',
      'Fade Out',
      'Scanline Ghost',
      'Stealth Hold',
      'Trim Glint 2',
      'Cloak Reboot',
      'Cloak Unfurl',
    ],
    frontalReductionPct: 0,
    superName: 'Portal Ambush',
    superDesc:
      'Dives head-first into a glowing teal floor portal (frames 1–3) and emerges behind an enemy (frame 5), slamming a Blue Screen of Death with the iconic :( sideways sad face over the target before breaking the screen in half after the super ends to reveal the damaged unit.',
    superFrameLabels: [
      'Open Entry Portal',
      'Head-First Dive!',
      'Submerge Close',
      'Open Exit Portal',
      'Surface & BSOD!',
      'Wild Cloak Surge!',
      'Slash & Crack!',
      'Portal Close & Break',
    ],
    designSpecs: [
      'Black metallic dish base housing a constantly rotating wrap-around visor displaying small-caps .exe, keeping the glass jar & trapped cybernetic brain clearly visible above',
      'Flowing translucent teal-slate cybernetic cloak whose front opening aligns strictly with .exe’s facing direction, flowing up and down smoothly with horizontal glitch slices',
      'Main attack quickly vanishes, strikes once at the enemy hex, and backflips cleanly away from the target back to its original hex',
      'Super dives head-first into a glowing teal floor portal, traps the target inside a :( Blue Screen of Death upon surfacing, and splits it in half after the super ends to reveal the damaged unit',
      'Domed UFO droid hovers overhead during Lift & Float, pulling .exe inside a teal tractor beam',
    ],
    drawFn: drawExeDirectional,
  },
  {
    id: 'strider',
    name: '==>',
    title: 'Plasma-Rig Walker · Laser Strider',
    faction: 'Machines',
    conceptImageUrl: '/assets/aistudio/image_47ffdfb0.png',
    role: 'Ranger',
    traits: ['Machines', 'Marksman'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 590,
    maxMana: 55,
    attackDmg: 66,
    attackSpeed: 1.0,
    attackRange: 4,
    armor: 18,
    attackName: 'Plasma Lens Shot',
    attackDesc:
      'Hunkers its low chassis wider on articulated spider legs to aim; plasma surges one notch forward along the landscape rig directly into the plasma cannon muzzle lens, flaring teal-white with recoil.',
    attackFrameLabels: [
      'Brace Spider Legs',
      'Aim Turret',
      'Plasma +1 Notch',
      'Feed to Muzzle',
      'Lens Flare!',
      'Recoil Kick',
      'Recover Stance',
      'Low Ready',
    ],
    passiveName: 'Rapid Rhythm',
    passiveDesc:
      'Charges its landscape glass plasma rig step-by-step forward toward the cannon muzzle across 4 visible notches: 1 notch (frame 1), 2 notches (frame 3), 3 notches (frame 5), and 4 notches full & steaming (frames 7–8), accelerating plasma fire.',
    passiveFrameLabels: [
      'Rig 1/4 Notch',
      'Bubbling Forward',
      'Rig 2/4 Notches',
      'Coil Surge',
      'Rig 3/4 Notches',
      'Muzzle Pressure',
      'Rig 4/4 Steam!',
      'Full Hold (4/4)',
    ],
    frontalReductionPct: 0,
    superName: 'Tri-Piercing Volley',
    superDesc:
      'Locks its tall spider legs in a wide stance, fills the landscape plasma rig to 4/4 into the muzzle, splits its upper plasma cannon into three glowing lens barrels (frames 4–6), fires a narrow piercing plasma fan (frames 7–9), then drains back to low (frames 10–12).',
    superFrameLabels: [
      'Wide Spider Lock',
      'Rig Fill 2/4',
      'Rig Fill 3/4',
      'Split Cannon!',
      '3-Lens Charge',
      'Hold Peak',
      'Tri-Fire Lens!',
      'Sustained Flare',
      'Narrow Fan Peak',
      'Plasma Drain',
      'Close Cannon',
      'Low Ready',
    ],
    designSpecs: [
      'Six long spider legs whose knees arch high above a low-slung horizontal chevron (==>) chassis kept close to the ground with cyan dorsal fins',
      'Elevated turret pylon supporting a landscape (horizontal) 4-notch clear glass plasma rig connected directly inline into the plasma cannon muzzle',
      'Attack and Super illuminate 1 or 3 split muzzle lenses cleanly without drawing beams inside the unit sprite',
      'Rapid Rhythm visibly steps the horizontal landscape rig from 1 -> 2 -> 3 -> 4 overflowing steaming notches straight into the muzzle',
      'Death buckles spider legs one by one, drops the low chassis flat, cracks the landscape glass tank, leaks plasma, and darkens the muzzle lens',
    ],
    drawFn: drawStriderDirectional,
  },
  {
    id: 'z4p',
    name: 'Z4P',
    title: 'Tesla Core & Twin Drones · Arc Mage',
    faction: 'Machines',
    conceptImageUrl: '/assets/aistudio/image_47ffdfb0.png',
    role: 'Mage',
    traits: ['Machines', 'Arcanist'],
    cost: 3,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 12 },
    maxHp: 560,
    maxMana: 55,
    attackDmg: 72,
    attackSpeed: 0.95,
    attackRange: 3,
    armor: 16,
    attackName: 'Twin Drone Arc Shot',
    attackDesc:
      'Main body flicks its copper tesla coil to command its twin floating drones; Drone A flares and fires (frames 3–4), then Drone B flares and fires (frames 5–6), each recoiling before returning to formation.',
    attackFrameLabels: [
      'Coil Prep',
      'Order Flick!',
      'Drone A Flare',
      'Drone A Fire+Recoil',
      'Drone B Flare',
      'Drone B Fire+Recoil',
      'Re-Form',
      'Hover Ready',
    ],
    passiveName: 'Chain Lightning',
    passiveDesc:
      'Small arcs jump from Z4P\'s coil tip and hop clockwise spot-to-spot around its body (frames 1–6), flashing each drone pod as the arc passes through them before fading cleanly (frames 7–8); combat hits spread pure lightning chains forward across the hexes behind the target.',
    passiveFrameLabels: [
      'Arc Hop 1',
      'Arc Hop 2 (Drone)',
      'Arc Hop 3',
      'Arc Hop 4',
      'Arc Hop 5 (Drone)',
      'Arc Hop 6',
      'Arcs Fade',
      'Sparks Settle',
    ],
    frontalReductionPct: 0,
    superName: 'Thunder Signal',
    superDesc:
      'Main diamond drops onto the ground as its four lower petals fold flat onto the floor, turning Z4P into a grounded 4-sided pyramid while both drones dock onto the top tesla coil (frames 4–5). In frames 6–8 it glows bright blue-white and launches a jagged branching lightning bolt that separates skyward, calling down a huge lightning pillar straight onto the target location.',
    superFrameLabels: [
      'Pyramid Opens',
      'Drones Climb',
      'Petals Flatten',
      'Grounded Pyramid!',
      'Corona Surge',
      'Signal Bolt!',
      'Pillar Slam!',
      'Outward Sizzle!',
      'Lift & Cool',
      'Drones Detach',
      'Pyramid Folds',
      'Separate Out',
    ],
    designSpecs: [
      'Three legless hovering 3D diamond bots in dark slate-teal Machines armor etched with Z (first drone), 4 (main diamond), and P (last drone)',
      'Drones orbit 360° around the main diamond during idle while keeping left/right formation across all 8 combat directions with blue-and-white electric arcs',
      'Boost movement sends the main diamond surging forward while the smaller diamond drones trail behind in a tight V before re-forming',
      'Super drops Z4P onto the ground with its four lower petals splayed flat to form a grounded pyramid, docks both drones onto the top tesla coil, and fires a separated jagged lightning bolt skyward to summon a huge lightning pillar onto the target hex',
      'Death powers down and drops both miniature diamond drones first before the main coil cracks and shatters into slate-teal diamond armor shards',
    ],
    drawFn: drawZ4pDirectional,
  },
  {
    id: 'lex',
    name: 'Lex',
    title: 'Ashen Scavenger · NPC Goblin',
    faction: 'NPC',
    role: 'Assassin',
    traits: ['NPC', 'Scavenger'],
    cost: 0,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: { super: 8 },
    maxHp: 180,
    maxMana: 0,
    attackDmg: 12,
    attackSpeed: 1.0,
    attackRange: 1,
    armor: 5,
    attackName: 'Rusty Shiv Poke',
    attackDesc:
      'Scrappy defensive jab with a scavenged iron shiv if cornered — though Lex would much rather bolt for safety.',
    passiveName: 'Ashen Crossing',
    passiveDesc:
      'When no battle is active, Lex sneaks diagonally across the Ashen Clearing searching for dropped coins and machine bolts. If combat starts or rages nearby, he panics at the edge without stepping onto the hexes.',
    passiveFrameLabels: [
      'Crouch Peek',
      'Tiptoe Step L',
      'Glance West',
      'Tiptoe Step R',
      'Sniff Ash',
      'Scurry Step L',
      'Glance East',
      'Crouch Hold',
    ],
    frontalReductionPct: 0,
    superName: 'Panic Bolt',
    superDesc:
      'Flings both arms overhead with wide terrified eyes and sprints away along the nearest Ashen Clearing angle back off the map.',
    superFrameLabels: [
      'Startle Jump!',
      'Arms Up',
      'Sprint Stride 1',
      'Sweat Panic',
      'Sprint Stride 2',
      'Dust Burst',
      'Sprint Stride 3',
      'Escape Edge',
    ],
    designSpecs: [
      '100×100 mossy-green goblin scavenger with long bat-like pointed ears and a single gold earring',
      'Scruffy patched leather tunic, dark belt with brass buckle, and overstuffed loot satchel gleaming with coins & bolts',
      'Full 8-directional locomotion (N, NE, E, SE, S, SW, W, NW) supporting diagonal Ashen Clearing entry & escape angles',
      'Neutral NPC behavior: crosses the Ashen Clearing between battles, panics when combat begins, and never steps onto hexes during an active fight',
      'Dramatic startled expression with wide saucer eyes, sweat droplets, and overhead alert exclamation when startled',
    ],
    drawFn: drawGoblinLexDirectional,
  },
  {
    id: 'target_dummy',
    name: 'Target Dummy',
    title: 'Wooden Training Unit · Non-Combatant',
    faction: 'NPC',
    role: 'Tank',
    traits: ['NPC', 'Training Dummy'],
    cost: 0,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 6,
    animFrameCounts: {
      idle: 6,
      move: 8,
      attack: 6,
      hit: 4,
      death: 10,
      passive: 6,
      super: 6,
      lift: 6,
      float: 6,
      drop: 6,
      level_up: 6,
      victory: 6,
      sit: 6,
    },
    maxHp: 9999,
    maxMana: 0,
    attackDmg: 0,
    attackSpeed: 0,
    attackRange: 0,
    armor: 0,
    attackName: 'Stationary Practice Post',
    attackDesc:
      'Non-combatant training dummy: never attacks or moves; all non-hit/death actions reuse its subtle 6-frame 1 px idle sway.',
    attackFrameLabels: ['Idle Sway 1', 'Idle Sway 2', 'Idle Sway 3', 'Idle Sway 4', 'Idle Sway 5', 'Idle Sway 6'],
    passiveName: 'Inert Straw & Timber',
    passiveDesc:
      'Reuses the 6-frame idle animation unchanged (1 px head and crossbar sway on a planted wooden base).',
    passiveFrameLabels: ['Idle Sway 1', 'Idle Sway 2', 'Idle Sway 3', 'Idle Sway 4', 'Idle Sway 5', 'Idle Sway 6'],
    frontalReductionPct: 0,
    superName: 'Practice Target',
    superDesc:
      'Absorbs practice strikes with a 4-frame tilt + flying straw hit reaction (2f highlight flash) and a 10-frame snap-and-collapse death pile.',
    superFrameLabels: ['Idle Sway 1', 'Idle Sway 2', 'Idle Sway 3', 'Idle Sway 4', 'Idle Sway 5', 'Idle Sway 6'],
    designSpecs: [
      'Native 100×100 pixels (not upscaled): ~31×35 px enlarged wooden & straw dummy centered at x=50 with base on row 60',
      'Expressive sad straw-sack face on front/angled/side views (slanted brows, droopy eyes, pale teardrops, downturned frown)',
      'Snapped strictly to 8 master palette colors (#7b4e16, #946835, #f4cca1, #eea160, #564064, #d95763, #dff6f5, #302c2e)',
      '8 directions differ by chest bullseye & facial angle (back N/NE/NW showing burlap patch, stitched head seam & waist rope)',
      'Actions: 6f idle sway, 4f hit tilt with 2f #dff6f5 outline flash, 10f death (flat wood & straw pile by frame 5 held through 10)',
      'Separate shadow layer: 20×7 px flat ellipse at #302c2e 75% opacity under (50, 60)',
    ],
    drawFn: drawTargetDummyDirectional,
  },
  {
    id: 'target_dummy_angry',
    name: 'Angry Target Dummy',
    title: 'Wooden Sparring Dummy · Counter-Attacker',
    faction: 'NPC',
    role: 'Bruiser',
    traits: ['NPC', 'Training Dummy', 'Attacker'],
    cost: 0,
    cellW: SPRITE_SIZE,
    cellH: SPRITE_SIZE,
    framesPerAnim: 8,
    animFrameCounts: {
      idle: 6,
      move: 8,
      attack: 8,
      hit: 4,
      death: 10,
      passive: 6,
      super: 6,
      lift: 6,
      float: 6,
      drop: 6,
      level_up: 6,
      victory: 6,
      sit: 6,
    },
    maxHp: 400,
    maxMana: 0,
    attackDmg: 12,
    attackSpeed: 1,
    attackRange: 1,
    armor: 2,
    attackName: 'Whirlwind Crossbar',
    attackDesc:
      'Spins its wooden crossbar arms rapidly horizontally around its torso like rzr’s sawblade to deliver sparring blows.',
    attackFrameLabels: [
      'Wind-Up Coil',
      'Spin Start',
      'Front Sweep',
      '180° Whirl',
      'Back Orbit',
      'Second Spin',
      'Wind-Down',
      'Crossbar Lock',
    ],
    passiveName: 'Crimson Headband',
    passiveDesc:
      'Used in Training Grounds ability demonstrations whenever an ability requires incoming attacks to trigger or absorb.',
    passiveFrameLabels: ['Idle Sway 1', 'Idle Sway 2', 'Idle Sway 3', 'Idle Sway 4', 'Idle Sway 5', 'Idle Sway 6'],
    frontalReductionPct: 0,
    superName: 'Practice Aggressor',
    superDesc:
      'Delivers controlled incoming hits with an 8-frame spinning-arm attack while keeping the shared 4-frame hit flash and 10-frame collapse.',
    superFrameLabels: ['Idle Sway 1', 'Idle Sway 2', 'Idle Sway 3', 'Idle Sway 4', 'Idle Sway 5', 'Idle Sway 6'],
    designSpecs: [
      'Native 100×100 pixels (~31×35 px standing, ~36 px spin span): shares the 8-color palette with crimson headband & knot accents',
      'Angry expression: furrowed V-brows, glowing crimson/white eyes, and clenched toothy scowl across S/SE/SW/E/W directions',
      '8-frame Attack animation: crossbar arms revolve horizontally around torso (depth-sorted back/front) with rzr-style whirl blur arcs',
      'Separate shadow layer: 20×7 px flat ellipse at #302c2e 75% opacity under (50, 60)',
    ],
    drawFn: drawAngryTargetDummyDirectional,
  },
];

export const PLAYABLE_BATTLER_UNITS: UnitDef[] = BATTLER_UNITS.filter((u) => u.faction !== 'NPC');

/**
 * Generates an 8-direction directional sprite sheet (800x800 for 8f, 1200x800 for 12f supers)
 */
export function make8DirectionSheet(
  unit: UnitDef,
  state: AnimState = 'idle',
  options?: { hasShield?: boolean }
): HTMLCanvasElement {
  const directions: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cellW = unit.cellW;
  const cellH = unit.cellH;
  const cols = getUnitAnimFrameCount(unit, state);
  const sheet = document.createElement('canvas');
  sheet.width = cellW * cols;
  sheet.height = cellH * directions.length;
  const ctx = sheet.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    directions.forEach((dir, row) => {
      for (let frame = 0; frame < cols; frame++) {
        const frameCanvas = unit.drawFn(dir, state, frame, options);
        ctx.drawImage(frameCanvas, frame * cellW, row * cellH);
      }
    });
  }
  return sheet;
}
