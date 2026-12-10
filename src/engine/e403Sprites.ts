/**
 * Procedural 8-Directional E-403 Sprite Engine (Machines Faction · Armored Petal-Shell Knight)
 * - Chunky, stocky orb-bodied machine: a thick padded shell wrapped around a hollow dark navy-black core (#16142A)
 * - Built from a ring of 6 thick, curved, padded armor petals hinged to an upper crown collar (no separate legs)
 * - Open: 6 petals spread outward and down, tips planted on the ground like stubby legs holding the #16142A core up;
 *   the front two petals each have an inner visor-notch cut so closing together visibly forms the T-shaped visor
 * - Unshielded Attack: stays open on 5 petal-legs and extends one front padded petal forward to poke the enemy
 * - Defense Formation (hasShield / Super / Idle-shielded): seals into a smooth chunky armored ball resting low on
 *   the ground with consistent #0a131a black structural seams and ONLY a front T-shaped visor hole (#16142A + 2 teal eyes);
 *   while shielded, Attack becomes rolling forward to bump the opponent
 */
import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import {
  drawLevelUpGlow,
  drawLevelUpSparkles,
  drawNanoChipset,
  drawRedBarrierBubble,
  mirrorCanvasX,
} from './spriteVfx';

const E403_PAL = {
  outline: hex('#0a131a'),
  voidCore: hex('#16142A'), // Solid dark navy-black void inside core & T-visor (never pure black)
  voidRim: hex('#1f1c3a'),
  shellDeep: hex('#0e212b'),
  shellDark: hex('#16313e'),
  shellMid: hex('#234c5d'),
  shellLit: hex('#32677c'),
  shellHi: hex('#4f8fa3'),
  shellRim: hex('#73b7c4'),
  seamDark: hex('#0a131a'), // Matches outline black for consistent ball seam lines
  crownDark: hex('#132a36'),
  crownMid: hex('#224859'),
  crownHi: hex('#498498'),
  tealCore: hex('#e0fffe'),
  tealBright: hex('#5eead4'),
  tealLit: hex('#2dd4bf'),
  tealGlow: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  tealDim: hex('#115e59'),
  sparkWhite: [255, 255, 255, 250] as ColorRGBA,
  sparkTeal: [94, 234, 212, 245] as ColorRGBA,
  sparkGold: [253, 224, 71, 245] as ColorRGBA,
  sparkOrange: [249, 115, 22, 240] as ColorRGBA,
  steamHi: [236, 254, 255, 225] as ColorRGBA,
  steamMid: [165, 243, 252, 180] as ColorRGBA,
  alarmRedBright: [254, 202, 202, 245] as ColorRGBA,
  alarmRedMid: [239, 68, 68, 235] as ColorRGBA,
  alarmRedOuter: [220, 38, 38, 180] as ColorRGBA,
  dustLit: [203, 213, 225, 210] as ColorRGBA,
  dustMid: [100, 116, 139, 170] as ColorRGBA,
  barrierHi: [254, 202, 202, 245] as ColorRGBA,
  surpriseGold: [251, 191, 36, 245] as ColorRGBA,
};

export interface E403RenderOptions {
  hasShield?: boolean;
  hideCarryUfo?: boolean;
}

interface E403Pose {
  /** 0 = sealed Defense Formation (T-visor ball on ground), 0.48 = Idle half-open, 0.95 = Provocation wide-open */
  openness: number;
  shiftX?: number;
  padSquash?: number;
  padFlare?: number;
  /** Subtle faint teal edge pulse on pads (0..1) */
  tealPulse?: number;
  /** Full teal shell illumination for Super (0..1) */
  bodyGlow?: number;
  /** Eye brightness multiplier (0 = off, 1 = normal, 1.8 = Super bright) */
  eyeBright?: number;
  eyesBlink?: boolean;
  eyesNarrow?: boolean;
  happyEyes?: boolean;
  alarmFlash?: boolean;
  lookUp?: boolean;
  rockTilt?: number;
  /** Forward rolling pitch in radians when rolling in Defense ball mode */
  rollSpin?: number;
  /** Full 360-degree directional ball roll during shielded move */
  fullRoll?: boolean;
  /** True 8-way direction for 3D rolling sphere seams */
  rollDir?: Direction8;
  /** Use red super activation glow/circle instead of teal */
  redSuperGlow?: boolean;
  /** Unshielded petal poke forward (-0.6 windup .. +1.2 thrust) and lift (0..1) */
  pokeAmt?: number;
  pokeLift?: number;
  /** Taunt raise for BOTH front two petal-legs (0 = planted, 1.0+ = raised high in front to taunt) */
  frontRaise?: number;
  /** Asymmetric wave tilt between left/right raised front legs during taunt */
  tauntWave?: number;
  dangling?: boolean;
  hovering?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  squash?: boolean;
  stretch?: boolean;
}

const FLAT_TOP_ETCH_GLYPHS: Record<string, string[]> = {
  E: ['1111', '1110', '1111'],
  '-': ['00', '11', '00'],
  '4': ['1001', '1111', '0001'],
  '0': ['0110', '1001', '0110'],
  '3': ['1110', '0111', '1110'],
};

/**
 * Draws a sleek, smoothly shaded crown cap (no flat horizontal bar or stepped concentric rings)
 * and etches `E-403` flat onto the top surface in top-down perspective.
 */
function drawE403SmoothCrownAndFlatEtch(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  bodyGlow: number,
  flipLookX: boolean,
  showEtch: boolean,
  drawBottomSeam: boolean
): void {
  const p = E403_PAL;
  const g = fg.grid;
  const s = fg.scale;
  const cxPx = cx * s;
  const cyPx = cy * s;
  const rxPx = rx * s;
  const ryPx = ry * s;
  const x0 = Math.floor(cxPx - rxPx - 1);
  const x1 = Math.ceil(cxPx + rxPx + 1);
  const y0 = Math.floor(cyPx - ryPx - 1);
  const y1 = Math.ceil(cyPx + ryPx + 1);

  for (let py = y0; py <= y1; py++) {
    const ny = (py - cyPx) / ryPx;
    for (let px = x0; px <= x1; px++) {
      const nx = (px - cxPx) / rxPx;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;

      const nz = Math.sqrt(Math.max(0, 1.0 - r2));
      const ndotl = nx * -0.36 + ny * -0.58 + nz * 0.72;

      let col: ColorRGBA;
      if (drawBottomSeam && ny > 0.72 && r2 > 0.56) {
        col = p.seamDark;
      } else if (bodyGlow > 0.6) {
        col = ndotl > 0.45 ? p.shellHi : ndotl > 0.1 ? p.shellLit : p.crownMid;
      } else if (ndotl > 0.72 && ny < 0.05) {
        col = p.shellRim;
      } else if (ndotl > 0.52) {
        col = p.crownHi;
      } else if (ndotl > 0.22) {
        col = p.crownMid;
      } else if (ndotl > -0.1) {
        col = p.crownDark;
      } else {
        col = p.shellDeep;
      }

      g.set(px, py, col);
    }
  }

  if (!showEtch || base === 'N' || base === 'NE') return;

  const fSign = flipLookX ? -1 : 1;
  const browShift =
    base === 'S'
      ? 0
      : base === 'SE'
      ? 0.48 * fSign
      : base === 'E'
      ? 0.65
      : -0.65;
  const etchCxPx = fg.sx(cx + browShift);
  // Positioned right on the smooth top plane of the crown, foreshortened like top-down writing
  const etchCyPx = fg.sy(cy - ry * 0.16);
  const scaleX = base === 'E' || base === 'W' ? 0.85 : base === 'SE' ? 0.94 : 1.0;
  const slopeY = base === 'E' ? -0.1 : base === 'W' ? 0.1 : base === 'SE' ? -0.07 * fSign : 0;

  const chars = ['E', '-', '4', '0', '3'];
  const widths = chars.map((ch) => FLAT_TOP_ETCH_GLYPHS[ch][0].length);
  const totalW = widths.reduce((sum, w) => sum + w, 0) + (chars.length - 1);
  const halfSpan = Math.max(1, (totalW * scaleX) / 2);

  const groovePts: Array<{ x: number; y: number }> = [];
  let cursor = -totalW / 2;

  for (let i = 0; i < chars.length; i++) {
    const rows = FLAT_TOP_ETCH_GLYPHS[chars[i]];
    const gw = widths[i];
    for (let gy = 0; gy < rows.length; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (rows[gy][gx] !== '1') continue;
        const localX = (cursor + gx) * scaleX;
        const nx = localX / halfSpan;
        const px = Math.round(etchCxPx + localX);
        // Gentle downward dome curve + slight top-plane perspective tilt
        const py = Math.round(etchCyPx + (gy - 1) + localX * slopeY + 0.85 * (nx * nx));
        groovePts.push({ x: px, y: py });
      }
    }
    cursor += gw + 1;
  }

  const isCrownOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return false;
    return g.data[(y * g.w + x) * 4 + 3] > 180;
  };

  const grooveCol: ColorRGBA = [8, 22, 30, 240];
  const rimCol: ColorRGBA = [132, 214, 226, 155];

  // Subtle recessed metallic catch-light below each flattened stroke
  for (const pt of groovePts) {
    if (isCrownOpaque(pt.x, pt.y + 1)) {
      g.blend(pt.x, pt.y + 1, rimCol);
    }
  }
  // Crisp flat-top engraved groove
  for (const pt of groovePts) {
    if (isCrownOpaque(pt.x, pt.y)) {
      g.set(pt.x, pt.y, grooveCol);
    }
  }
}

function getEyeTones(bright: number, alarmFlash = false): { halo: ColorRGBA; mid: ColorRGBA; core: ColorRGBA } {
  if (alarmFlash) {
    return {
      halo: [220, 38, 38, 175],
      mid: E403_PAL.alarmRedMid,
      core: E403_PAL.alarmRedBright,
    };
  }
  if (bright >= 1.35) {
    return {
      halo: [45, 212, 191, 185],
      mid: E403_PAL.tealBright,
      core: E403_PAL.tealCore,
    };
  }
  if (bright <= 0.35) {
    return {
      halo: [15, 118, 110, 110],
      mid: E403_PAL.tealDim,
      core: E403_PAL.tealDeep,
    };
  }
  return {
    halo: [20, 184, 166, 130],
    mid: E403_PAL.tealLit,
    core: E403_PAL.tealCore,
  };
}

export function drawE403Directional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: E403RenderOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = E403_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;
  const hasShield = Boolean(options?.hasShield);
  const hideCarryUfo = Boolean(options?.hideCarryUfo);

  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgFx = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const ufoLayer = new ScaledPixelGrid(W, H);

  const BASE_CY = 19.8;
  const GROUND_Y = 27.3;

  let offX = 0;
  let offY = 0;
  let whiteFlash = false;
  let flashColor: ColorRGBA = [255, 255, 255, 255];
  let flashMix = 0.92;
  let levelUpGlow = 0;
  let shadowRx = 8.6;
  let shadowAlpha = 104;
  const pose: E403Pose = { openness: hasShield ? 0 : 0.48 };

  if (state === 'idle') {
    const breathMap = [0, 0.16, 0.32, 0.22, 0.04, -0.18, -0.12, 0];
    const swayMap = [0, 0.14, 0.25, 0.2, 0, -0.16, -0.22, -0.08];
    const pulseMap = [0.15, 0.35, 0.6, 0.85, 0.95, 0.72, 0.45, 0.2];
    if (hasShield) {
      // Stays locked in Defense Mode while shielded
      offY = breathMap[frame] * 0.18;
      pose.openness = 0;
      pose.tealPulse = pulseMap[frame];
      pose.eyesBlink = frame === 5;
      pose.eyeBright = 1.25;
      shadowRx = 8.4;
    } else {
      // {IDLE FLAVOR}: petals half-open, standing on padded tips like legs, breathing & blinking once
      offY = breathMap[frame] * 0.46;
      pose.shiftX = swayMap[frame];
      pose.openness = 0.48 + breathMap[frame] * 0.05;
      pose.padSquash = breathMap[frame] * 0.6;
      pose.tealPulse = pulseMap[frame];
      pose.eyesBlink = frame === 5;
      shadowRx = 8.6 + breathMap[frame] * 0.25;
    }
  } else if (state === 'move') {
    if (hasShield) {
      // Shielded Move: stays in Defense ball mode and performs a full 360-degree directional roll!
      const rollHopY = [0.15, -0.05, -0.4, -0.3, 0.15, 0.25, -0.2, 0.0];
      const rollLeanX = [-0.8, -0.3, 0.3, 0.8, 0.9, 0.4, -0.2, -0.6];
      offX = rollLeanX[frame];
      offY = rollHopY[frame];
      pose.openness = 0;
      pose.rollSpin = (frame / 8) * Math.PI * 2;
      pose.fullRoll = true;
      pose.rollDir = dir;
      pose.squash = frame === 4 || frame === 5;
      pose.tealPulse = 0.65;
      pose.eyeBright = 1.3;
      shadowRx = frame === 2 || frame === 3 ? 7.8 : 8.7;
    } else {
      // {HOP FLAVOR}: petal-legs crouch, snap together closed in mid-air (T-visor forward), land heavy + dust, re-open
      if (frame === 0) {
        offX = -2.0;
        offY = 0.85;
        pose.openness = 0.62;
        pose.squash = true;
        pose.padSquash = 0.9;
        shadowRx = 9.2;
        shadowAlpha = 112;
      } else if (frame === 1) {
        offX = -0.9;
        offY = -0.9;
        pose.openness = 0.22;
        pose.stretch = true;
        pose.padSquash = -0.5;
        shadowRx = 7.4;
        shadowAlpha = 86;
      } else if (frame === 2) {
        offX = 0.2;
        offY = -2.6;
        pose.openness = 0;
        pose.dangling = true;
        shadowRx = 6.1;
        shadowAlpha = 64;
      } else if (frame === 3) {
        offX = 1.4;
        offY = -3.1;
        pose.openness = 0;
        pose.dangling = true;
        shadowRx = 5.6;
        shadowAlpha = 56;
      } else if (frame === 4) {
        offX = 2.0;
        offY = -0.8;
        pose.openness = 0.18;
        pose.dangling = true;
        shadowRx = 7.3;
        shadowAlpha = 82;
      } else if (frame === 5) {
        offX = 2.3;
        offY = 1.45;
        pose.openness = 0.66;
        pose.squash = true;
        pose.padSquash = 1.35;
        shadowRx = 10.6;
        shadowAlpha = 130;
      } else if (frame === 6) {
        offX = 2.4;
        offY = 0.1;
        pose.openness = 0.56;
        pose.stretch = true;
        pose.padSquash = -0.85;
        shadowRx = 8.9;
        shadowAlpha = 106;
      } else {
        offX = 2.2;
        offY = 0.1;
        pose.openness = 0.48;
        pose.padSquash = 0.35;
        shadowRx = 8.6;
        shadowAlpha = 102;
      }
      pose.tealPulse = 0.45;
    }
  } else if (state === 'attack') {
    if (hasShield) {
      // SHIELDED ATTACK: stays in Defense Mode and rolls to bump the opponent!
      if (frame === 0) {
        offX = -1.3;
        offY = 0.15;
        pose.openness = 0;
        pose.rollSpin = -0.25;
        pose.rockTilt = -0.45;
        pose.tealPulse = 0.65;
        pose.eyeBright = 1.35;
      } else if (frame === 1) {
        offX = -2.4;
        offY = 0.25;
        pose.openness = 0;
        pose.rollSpin = -0.5;
        pose.rockTilt = -0.85;
        pose.squash = true;
        pose.tealPulse = 0.8;
        pose.eyeBright = 1.45;
      } else if (frame === 2) {
        offX = 0.9;
        offY = -0.25;
        pose.openness = 0;
        pose.rollSpin = 0.48;
        pose.rockTilt = 0.5;
        pose.tealPulse = 0.95;
        pose.eyeBright = 1.55;
      } else if (frame === 3) {
        // Rolling ball slams into opponent!
        offX = 4.2;
        offY = 0.1;
        pose.openness = 0;
        pose.rollSpin = 1.05;
        pose.rockTilt = 0.9;
        pose.squash = true;
        pose.tealPulse = 1.0;
        pose.eyeBright = 1.7;
        shadowRx = 9.4;
      } else if (frame === 4) {
        offX = 3.9;
        offY = 0.25;
        pose.openness = 0;
        pose.rollSpin = 1.25;
        pose.rockTilt = 0.7;
        pose.tealPulse = 0.9;
        pose.eyeBright = 1.5;
        shadowRx = 9.1;
      } else if (frame === 5) {
        offX = 1.3;
        offY = -0.15;
        pose.openness = 0;
        pose.rollSpin = 0.6;
        pose.rockTilt = -0.4;
        pose.tealPulse = 0.7;
        pose.eyeBright = 1.3;
      } else if (frame === 6) {
        offX = -0.5;
        offY = 0.1;
        pose.openness = 0;
        pose.rollSpin = 0.18;
        pose.tealPulse = 0.55;
        pose.eyeBright = 1.25;
      } else {
        offX = 0;
        offY = 0;
        pose.openness = 0;
        pose.rollSpin = 0;
        pose.tealPulse = 0.45;
        pose.eyeBright = 1.25;
      }
    } else {
      // UNSHIELDED ATTACK: stands open on petal-legs and extends one curved padded petal forward to poke enemy!
      pose.openness = 0.5;
      if (frame === 0) {
        offX = -0.4;
        offY = 0.25;
        pose.pokeAmt = -0.42;
        pose.pokeLift = 0.55;
        pose.tealPulse = 0.45;
      } else if (frame === 1) {
        offX = -0.85;
        offY = 0.35;
        pose.pokeAmt = -0.7;
        pose.pokeLift = 1.05;
        pose.squash = true;
        pose.tealPulse = 0.65;
      } else if (frame === 2) {
        offX = 0.85;
        offY = -0.1;
        pose.pokeAmt = 0.8;
        pose.pokeLift = 0.65;
        pose.tealPulse = 0.85;
      } else if (frame === 3) {
        // Full padded petal poke thrust!
        offX = 2.1;
        offY = 0.1;
        pose.pokeAmt = 1.45;
        pose.pokeLift = 0.45;
        pose.tealPulse = 1.0;
        pose.eyeBright = 1.4;
        shadowRx = 9.6;
      } else if (frame === 4) {
        offX = 2.0;
        offY = 0.2;
        pose.pokeAmt = 1.2;
        pose.pokeLift = 0.45;
        pose.tealPulse = 0.9;
        pose.eyeBright = 1.25;
        shadowRx = 9.3;
      } else if (frame === 5) {
        offX = 0.7;
        offY = 0.05;
        pose.pokeAmt = 0.48;
        pose.pokeLift = 0.58;
        pose.tealPulse = 0.6;
      } else if (frame === 6) {
        offX = -0.2;
        offY = 0.15;
        pose.pokeAmt = -0.14;
        pose.pokeLift = 0.25;
        pose.tealPulse = 0.45;
      } else {
        offX = 0;
        offY = 0;
        pose.pokeAmt = 0;
        pose.pokeLift = 0;
        pose.tealPulse = 0.35;
      }
    }
  } else if (state === 'passive') {
    // {PASSIVE} Provocation: braces on its back legs and raises BOTH front petal-legs upward to taunt the enemy,
    // flares bright narrow eye-lights, vents seam steam, sends out a crimson holographic bubble pulse (frames 6–7), then closes to guard
    if (frame === 0) {
      offY = 0.4;
      pose.openness = 0.44;
      pose.frontRaise = 0.24;
      pose.squash = true;
      pose.tealPulse = 0.6;
      shadowRx = 8.9;
    } else if (frame === 1) {
      offY = -0.25;
      pose.openness = 0.68;
      pose.frontRaise = 1.05;
      pose.padFlare = 0.4;
      pose.eyesNarrow = true;
      pose.eyeBright = 1.65;
      pose.tealPulse = 0.85;
      shadowRx = 9.2;
    } else if (frame === 2) {
      offX = 0.25;
      offY = -0.35;
      pose.openness = 0.72;
      pose.frontRaise = 1.24;
      pose.tauntWave = 0.3;
      pose.padFlare = 0.35;
      pose.eyesNarrow = true;
      pose.eyeBright = 1.75;
      pose.tealPulse = 0.85;
      shadowRx = 9.0;
    } else if (frame === 3) {
      offX = -0.2;
      offY = -0.15;
      pose.openness = 0.7;
      pose.frontRaise = 1.08;
      pose.tauntWave = -0.25;
      pose.padFlare = 0.3;
      pose.eyesNarrow = true;
      pose.eyeBright = 1.7;
      pose.tealPulse = 0.82;
      shadowRx = 9.1;
    } else if (frame === 4) {
      offY = -0.25;
      pose.openness = 0.66;
      pose.frontRaise = 0.96;
      pose.stretch = true;
      pose.eyesNarrow = true;
      pose.eyeBright = 1.65;
      pose.tealPulse = 0.92;
      shadowRx = 9.0;
    } else if (frame === 5 || frame === 6) {
      offY = 0.45;
      pose.openness = frame === 5 ? 0.42 : 0.14;
      pose.frontRaise = frame === 5 ? 0.25 : 0;
      pose.squash = true;
      pose.alarmFlash = true;
      pose.eyesNarrow = frame === 5;
      pose.eyeBright = 1.65;
      pose.tealPulse = 0.8;
      shadowRx = 8.9;
    } else {
      offY = 0.1;
      pose.openness = 0;
      pose.frontRaise = 0;
      pose.tealPulse = 0.5;
      shadowRx = 8.4;
    }
  } else if (state === 'super') {
    // {SUPER} Aegis Barrier (12 frames) — all red circle & crimson barrier energy
    pose.redSuperGlow = true;
    if (frame === 0) {
      offY = 0.35;
      pose.openness = hasShield ? 0 : 0.24;
      pose.squash = true;
      pose.tealPulse = 0.6;
      pose.eyeBright = 1.15;
    } else if (frame === 1) {
      offY = 0.15;
      pose.openness = 0;
      pose.bodyGlow = 0.28;
      pose.tealPulse = 0.82;
      pose.eyeBright = 1.35;
      shadowRx = 8.4;
    } else if (frame === 2) {
      offY = 0;
      pose.openness = 0;
      pose.bodyGlow = 0.58;
      pose.tealPulse = 0.95;
      pose.eyeBright = 1.6;
      shadowRx = 8.3;
    } else if (frame === 3 || frame === 4 || frame === 5) {
      offY = frame === 4 ? -0.2 : 0;
      pose.openness = 0;
      pose.bodyGlow = frame === 4 ? 1.0 : 0.88;
      pose.tealPulse = 1.0;
      pose.eyeBright = frame === 4 ? 1.95 : 1.75;
      shadowRx = 8.3;
    } else if (frame <= 9) {
      offY = 0;
      pose.openness = 0;
      pose.bodyGlow = 0.78;
      pose.tealPulse = 0.92;
      pose.eyeBright = 1.65;
      shadowRx = 8.3;
    } else {
      // Pads open slightly while barrier stays up (unless forced Defense lock by active shield flag)
      offY = 0;
      pose.openness = hasShield ? 0 : frame === 10 ? 0.26 : 0.32;
      pose.bodyGlow = 0.58;
      pose.tealPulse = 0.82;
      pose.eyeBright = 1.45;
      shadowRx = hasShield ? 8.4 : 8.7;
    }
  } else if (state === 'hit') {
    // {HIT FLAVOR}: clamps into defense formation on hit with sparks; stays closed if shielded, slowly re-opens otherwise
    if (frame === 0) {
      offX = -0.8;
      offY = -0.15;
      pose.openness = hasShield ? 0 : 0.16;
    } else if (frame === 1 || frame === 2) {
      offX = -1.9;
      offY = -0.3;
      pose.openness = 0;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -1.9;
      offY = 0;
      pose.openness = 0;
    } else if (frame === 4) {
      offX = -1.2;
      offY = 0.25;
      pose.openness = hasShield ? 0 : 0.18;
    } else if (frame === 5) {
      offX = -0.6;
      pose.openness = hasShield ? 0 : 0.32;
    } else if (frame === 6) {
      offX = -0.2;
      pose.openness = hasShield ? 0 : 0.42;
    } else {
      pose.openness = hasShield ? 0 : 0.48;
    }
    pose.tealPulse = 0.25;
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
      pose.openness = hasShield ? 0 : 0.48;
    } else if (frame === 1) {
      offY = -0.25;
      pose.openness = hasShield ? 0 : 0.54;
      pose.lookUp = true;
    } else if (frame === 2) {
      offY = -0.75;
      pose.openness = hasShield ? 0 : 0.44;
      pose.stretch = true;
      pose.lookUp = true;
      shadowRx = 7.2;
      shadowAlpha = 84;
    } else if (frame === 3) {
      offY = -1.25;
      pose.openness = hasShield ? 0 : 0.4;
      pose.stretch = true;
      pose.lookUp = true;
      shadowRx = 6.5;
      shadowAlpha = 74;
    } else if (frame === 4) {
      offY = -1.65;
      pose.openness = hasShield ? 0 : 0.38;
      pose.dangling = true;
      pose.dangleSway = -0.65;
      pose.lookUp = true;
      shadowRx = 5.8;
      shadowAlpha = 64;
    } else if (frame === 5) {
      offY = -1.95;
      pose.openness = hasShield ? 0 : 0.4;
      pose.dangling = true;
      pose.dangleSway = 0.65;
      shadowRx = 5.2;
      shadowAlpha = 54;
    } else if (frame === 6) {
      offY = -2.1;
      pose.openness = hasShield ? 0 : 0.42;
      pose.dangling = true;
      pose.dangleSway = -0.3;
      shadowRx = 4.8;
      shadowAlpha = 48;
    } else {
      offY = -2.1;
      pose.openness = hasShield ? 0 : 0.42;
      pose.dangling = true;
      pose.dangleSway = 0;
      shadowRx = 4.8;
      shadowAlpha = 46;
    }
    pose.tealPulse = 0.52;
  } else if (state === 'float') {
    const botXMap = [-0.25, -1.25, -2.0, -1.3, 0.25, 1.25, 2.0, 1.3];
    const swayMap = [-0.75, -0.65, -0.15, 0.4, 0.75, 0.65, 0.15, -0.4];
    const bobMap = [0.15, -0.35, -0.55, -0.15, 0.35, 0.55, 0.15, -0.15];
    offX = botXMap[frame];
    offY = -1.65 + bobMap[frame];
    pose.openness = hasShield ? 0 : 0.42;
    pose.dangling = true;
    pose.dangleSway = swayMap[frame];
    pose.tealPulse = 0.45;
    shadowRx = 5.0;
    shadowAlpha = 48;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -2.1;
      pose.openness = hasShield ? 0 : 0.36;
      pose.dangling = true;
      shadowRx = 4.8;
      shadowAlpha = 48;
    } else if (frame === 1) {
      offY = -2.2;
      pose.openness = hasShield ? 0 : 0.24;
      pose.dangling = true;
      shadowRx = 5.8;
      shadowAlpha = 64;
    } else if (frame === 2) {
      offY = -1.1;
      pose.openness = hasShield ? 0 : 0.14;
      pose.dangling = true;
      shadowRx = 6.9;
      shadowAlpha = 82;
    } else if (frame === 3) {
      offY = 1.6;
      pose.openness = hasShield ? 0 : 0.68;
      pose.squash = true;
      pose.padSquash = 1.3;
      shadowRx = 10.6;
      shadowAlpha = 126;
    } else if (frame === 4) {
      offY = 0.3;
      pose.openness = hasShield ? 0 : 0.58;
      pose.stretch = true;
      pose.padSquash = -0.75;
      shadowRx = 8.8;
      shadowAlpha = 104;
    } else if (frame === 5) {
      offY = -0.5;
      pose.openness = hasShield ? 0 : 0.52;
      pose.padSquash = 0.4;
      shadowRx = 8.1;
      shadowAlpha = 94;
    } else {
      offY = 0;
      pose.openness = hasShield ? 0 : 0.48;
      pose.padSquash = frame === 6 ? -0.2 : 0;
    }
    pose.tealPulse = 0.48;
  } else if (state === 'level_up') {
    if (frame === 0) {
      offY = 0.85;
      pose.openness = hasShield ? 0 : 0.56;
      pose.squash = true;
      pose.padSquash = 0.8;
      pose.tealPulse = 0.45;
      shadowRx = 9.0;
      shadowAlpha = 112;
    } else if (frame === 1) {
      offY = -3.4;
      pose.hovering = true;
      pose.stretch = true;
      pose.openness = 0.68;
      pose.eyeBright = 1.4;
      pose.tealPulse = 0.72;
      levelUpGlow = 0.36;
      shadowRx = 6.4;
      shadowAlpha = 68;
    } else if (frame === 2) {
      offY = -4.2;
      pose.hovering = true;
      pose.openness = 0.95;
      pose.padFlare = 0.3;
      pose.eyeBright = 1.75;
      pose.tealPulse = 0.92;
      levelUpGlow = 0.68;
      shadowRx = 5.8;
      shadowAlpha = 58;
    } else if (frame === 3) {
      offY = -4.6;
      pose.hovering = true;
      pose.openness = 0; // Pads clank shut!
      pose.squash = true;
      pose.bodyGlow = 0.68;
      pose.eyeBright = 1.95;
      pose.tealPulse = 1.0;
      levelUpGlow = 1.0;
      shadowRx = 5.6;
      shadowAlpha = 54;
    } else if (frame === 4) {
      offY = -4.1;
      pose.hovering = true;
      pose.openness = 0.88; // Pads open again!
      pose.padFlare = 0.28;
      pose.bodyGlow = 0.35;
      pose.eyeBright = 1.8;
      pose.tealPulse = 1.0;
      levelUpGlow = 0.72;
      shadowRx = 6.0;
      shadowAlpha = 60;
    } else if (frame === 5) {
      offY = -3.6;
      pose.hovering = true;
      pose.openness = hasShield ? 0 : 0.62;
      pose.eyeBright = 1.55;
      pose.tealPulse = 0.95;
      whiteFlash = true;
      flashColor = [224, 255, 252, 255];
      flashMix = 0.82;
      levelUpGlow = 0.85;
      shadowRx = 6.2;
      shadowAlpha = 64;
    } else if (frame === 6) {
      offY = -1.5;
      pose.hovering = true;
      pose.openness = hasShield ? 0 : 0.54;
      pose.eyeBright = 1.25;
      pose.tealPulse = 0.68;
      levelUpGlow = 0.3;
      shadowRx = 7.6;
      shadowAlpha = 86;
    } else {
      offY = 0.25;
      pose.openness = hasShield ? 0 : 0.48;
      pose.padSquash = 0.3;
      pose.eyeBright = 1.05;
      pose.tealPulse = 0.5;
      shadowRx = 8.6;
      shadowAlpha = 104;
    }
  } else if (state === 'victory') {
    // E-403 victory: pads bloom wide open, two eye-lights turn into happy arcs, little bounce on petal-legs, settle open
    if (frame === 0) {
      offY = 0.7;
      pose.openness = 0.54;
      pose.squash = true;
      pose.padSquash = 0.65;
      pose.eyeBright = 1.25;
      pose.tealPulse = 0.65;
      shadowRx = 9.0;
      shadowAlpha = 108;
    } else if (frame === 1) {
      offY = -0.3;
      pose.openness = 0.92;
      pose.padFlare = 0.3;
      pose.happyEyes = true;
      pose.eyeBright = 1.6;
      pose.tealPulse = 0.85;
      shadowRx = 8.2;
    } else if (frame === 2) {
      offY = -0.5;
      pose.openness = 1.12;
      pose.padFlare = 0.55;
      pose.happyEyes = true;
      pose.eyeBright = 1.75;
      pose.tealPulse = 0.95;
      shadowRx = 7.9;
    } else if (frame === 3) {
      offY = -2.2;
      pose.hovering = true;
      pose.stretch = true;
      pose.openness = 1.04;
      pose.padFlare = 0.35;
      pose.happyEyes = true;
      pose.eyeBright = 1.7;
      pose.tealPulse = 0.9;
      shadowRx = 6.5;
      shadowAlpha = 70;
    } else if (frame === 4) {
      offY = -1.3;
      pose.hovering = true;
      pose.openness = 0.96;
      pose.padFlare = 0.28;
      pose.happyEyes = true;
      pose.eyeBright = 1.55;
      pose.tealPulse = 0.8;
      shadowRx = 7.2;
      shadowAlpha = 80;
    } else if (frame === 5) {
      offY = 0.8;
      pose.squash = true;
      pose.padSquash = 0.8;
      pose.openness = 0.94;
      pose.happyEyes = true;
      pose.eyeBright = 1.45;
      pose.tealPulse = 0.75;
      shadowRx = 9.0;
      shadowAlpha = 110;
    } else if (frame === 6) {
      offY = -0.2;
      pose.openness = 0.84;
      pose.padFlare = 0.2;
      pose.happyEyes = true;
      pose.eyeBright = 1.35;
      pose.tealPulse = 0.68;
    } else {
      offY = 0;
      pose.openness = 0.78;
      pose.padFlare = 0.15;
      pose.happyEyes = true;
      pose.eyeBright = 1.25;
      pose.tealPulse = 0.6;
    }
  }

  // DEATH ANIMATION (8 frames):
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 11.2 : 8.6, 2.5, [10, 16, 22, 102], true);

    if (frame === 0) {
      drawE403Body(
        fg,
        base,
        staggerBack(0.5),
        BASE_CY + 0.7,
        GROUND_Y,
        { openness: 0.66, rockTilt: -0.5, padSquash: 0.5, eyeBright: 0.75, tealPulse: 0.35 },
        flipLookX
      );
    } else if (frame === 1) {
      drawE403Body(
        fg,
        base,
        staggerBack(1.1),
        BASE_CY + 1.8,
        GROUND_Y,
        { openness: 0.88, rockTilt: -0.75, squash: true, padSquash: 0.9, eyeBright: 0.42, tealPulse: 0.16 },
        flipLookX
      );
    } else if (frame === 2) {
      drawE403Body(
        fg,
        base,
        staggerBack(1.6),
        BASE_CY + 2.8,
        GROUND_Y,
        { openness: 1.05, squash: true, padSquash: 1.15, eyeBright: 0.25, tealPulse: 0.05 },
        flipLookX
      );
    } else if (frame === 3) {
      drawFloppedPetalsAndCore(fg, 16, GROUND_Y, 0, true);
      fx.ellipse(6.5, GROUND_Y - 1.0, 2.8, 1.5, p.dustLit, true);
      fx.ellipse(25.5, GROUND_Y - 1.0, 2.8, 1.5, p.dustLit, true);
    } else if (frame === 4) {
      drawFloppedPetalsAndCore(fg, 16, GROUND_Y, 1, false);
    } else if (frame === 5) {
      drawCrackedPile(fg, 16, GROUND_Y, 0);
    } else if (frame === 6) {
      drawCrackedPile(fg, 16, GROUND_Y, 1);
      fg.scaleAlpha(0.88);
    } else {
      drawCrackedPile(fg, 16, GROUND_Y, 2);
      fg.scaleAlpha(0.76);
    }

    fg.outline(p.outline);
    const out = shadowGrid.toCanvas();
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(fg.toCanvas(), 0, 0);
      ctx.drawImage(fx.toCanvas(), 0, 0);
    }
    return (dir === 'W' || info.isFlippedX) && frame >= 3 ? mirrorCanvasX(out) : out;
  }

  const isLateralMotion = state === 'float';
  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = isLateralMotion
    ? 1
    : base === 'N' || base === 'S'
    ? 0
    : Math.sign(Math.cos(rad));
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

  shadowGrid.ellipse(16 + dx, GROUND_Y, shadowRx, 2.3, [10, 16, 22, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  drawE403Body(fg, base, 16 + dx, BASE_CY + dy, GROUND_Y, pose, flipLookX);

  if (whiteFlash) {
    fg.applyFlash(flashColor, flashMix);
  }

  fg.outline(p.outline);

  const cx = 16 + dx;
  const cy = BASE_CY + dy;

  // ATTACK VFX:
  // - Shielded Rolling Bump: impact shockwave + roll trail arcs on frames 2..4
  // - Unshielded Petal Poke: sharp poke impact spark & shockwave right at the extended petal tip on frames 3..4
  if (state === 'attack') {
    if (hasShield) {
      if (frame === 2 || frame === 3) {
        const trailX = cx - dirForwardX * 7.8;
        const trailY = cy + 0.6 - dirForwardY * 3.2;
        fx.line(trailX, trailY - 2.0, trailX - dirForwardX * 2.4, trailY - 2.0, p.sparkTeal);
        fx.line(trailX, trailY + 1.2, trailX - dirForwardX * 2.0, trailY + 1.2, p.tealBright);
      }
      if (frame === 3 || frame === 4) {
        const bumpX = cx + dirForwardX * (frame === 3 ? 8.6 : 9.4);
        const bumpY = cy + dirForwardY * 5.2 + 1.8;
        const shockCol: ColorRGBA = frame === 3 ? p.sparkWhite : p.sparkTeal;
        const rimCol: ColorRGBA = frame === 3 ? p.sparkTeal : p.tealBright;
        if (frame === 3) {
          fx.ring(bumpX, bumpY, 3.0, 3.2, 1.05, shockCol, true);
          fx.ring(bumpX + dirForwardX * 1.1, bumpY, 4.7, 4.9, 0.85, rimCol, true);
        } else {
          fx.ring(bumpX, bumpY, 5.1, 5.3, 0.9, rimCol, true);
          fx.set(bumpX + dirForwardX * 2.4, bumpY - 2.2, p.sparkTeal);
          fx.set(bumpX + dirForwardX * 2.4, bumpY + 2.2, p.sparkTeal);
        }
      }
    } else if (frame === 3 || frame === 4) {
      // Unshielded petal-poke impact right at the extended petal tip!
      const fSign = flipLookX ? -1 : 1;
      const pokeX =
        base === 'S'
          ? cx + 4.0
          : base === 'N'
          ? cx - 3.2
          : base === 'SE' || base === 'NE'
          ? cx + 10.4 * fSign
          : base === 'E'
          ? cx + 11.4
          : cx - 11.4;
      const pokeY =
        base === 'S'
          ? cy + 5.8
          : base === 'N'
          ? cy - 3.8
          : base === 'SE'
          ? cy + 3.2
          : base === 'NE'
          ? cy - 2.6
          : cy + 1.0;
      if (frame === 3) {
        fx.line(pokeX - 1.5, pokeY - 1.5, pokeX + 1.5, pokeY + 1.5, p.sparkWhite);
        fx.line(pokeX - 1.5, pokeY + 1.5, pokeX + 1.5, pokeY - 1.5, p.sparkTeal);
        fx.ring(pokeX, pokeY, 2.5, 2.5, 0.9, p.sparkTeal, true);
      } else {
        fx.ring(pokeX + dirForwardX * 0.6, pokeY + dirForwardY * 0.5, 3.6, 3.6, 0.8, p.tealBright, true);
        fx.set(pokeX + 1.8 * dirForwardX, pokeY - 1.8, p.sparkWhite);
      }
    }
  }

  // HIT VFX: Crisp orange/gold sparks bursting off the closed defense padding (frames 1..3)
  if (state === 'hit' && frame >= 1 && frame <= 3) {
    const impactX = cx + dirForwardX * 3.8 + (frame === 2 ? -0.5 : 0.4);
    const impactY = cy + (frame === 1 ? -1.0 : frame === 2 ? 0.9 : -0.3);
    fx.line(impactX - 1.6, impactY - 1.6, impactX + 1.6, impactY + 1.6, p.sparkOrange);
    fx.line(impactX - 1.6, impactY + 1.6, impactX + 1.6, impactY - 1.6, p.sparkGold);
    fx.set(impactX, impactY, p.sparkWhite);
    fx.set(impactX + 2.3, impactY - 2.2, p.sparkOrange);
    fx.set(impactX - 2.1, impactY + 2.0, p.sparkGold);
    fx.set(impactX + 1.5, impactY + 2.4, p.sparkTeal);
  }

  // PASSIVE VFX (Provocation — raised front legs taunt + steam + crimson holographic barrier bubble pulse)
  if (state === 'passive') {
    if (frame === 1 || frame === 2) {
      const raiseY = cy - 4.8;
      fx.line(cx - 8.8, raiseY - 0.8, cx - 10.6, raiseY - 2.2, p.sparkWhite);
      fx.line(cx + 8.8, raiseY - 0.8, cx + 10.6, raiseY - 2.2, p.sparkWhite);
      fx.set(cx - 9.8, raiseY - 3.2, p.sparkTeal);
      fx.set(cx + 9.8, raiseY - 3.2, p.sparkTeal);
      fx.set(cx - 10.8, raiseY + 0.4, p.sparkGold);
      fx.set(cx + 10.8, raiseY + 0.4, p.sparkGold);
    } else if (frame === 4) {
      const ventY = cy - 3.2;
      fx.ellipse(cx - 5.8, ventY - 1.0, 2.0, 1.5, p.steamHi, true);
      fx.ellipse(cx - 7.6, ventY - 2.8, 1.5, 1.2, p.steamMid, true);
      fx.ellipse(cx + 5.8, ventY - 1.0, 2.0, 1.5, p.steamHi, true);
      fx.ellipse(cx + 7.6, ventY - 2.8, 1.5, 1.2, p.steamMid, true);
      fx.ellipse(cx, ventY - 3.2, 1.6, 1.2, p.steamHi, true);
      fx.set(cx - 8.8, ventY - 4.2, p.steamMid);
      fx.set(cx + 8.8, ventY - 4.2, p.steamMid);
    } else if (frame === 5 || frame === 6) {
      const ballCy = BASE_CY + dy + 0.6;
      const bRx = frame === 5 ? 10.2 : 12.8;
      const bRy = frame === 5 ? 9.7 : 12.2;
      drawRedBarrierBubble(fx, cx, ballCy, bRx, bRy, frame);
      if (frame === 5) {
        bgFx.ring(cx, ballCy, 11.4, 10.8, 0.95, p.alarmRedMid, true);
      } else {
        bgFx.ring(cx, ballCy, 13.8, 13.2, 0.85, p.alarmRedOuter, true);
        fx.line(cx - 5.2, ballCy - 10.4, cx - 1.8, ballCy - 11.5, p.barrierHi);
      }
    } else if (frame === 7) {
      const ballCy = BASE_CY + dy + 0.6;
      fx.ring(cx, ballCy, 13.8, 13.2, 0.9, [239, 68, 68, 145], true);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        fx.set(cx + Math.cos(a) * 13.8, ballCy + Math.sin(a) * 13.2, [254, 202, 202, 180]);
      }
    }
  }

  // SUPER VFX (12-frame Aegis Barrier — all red circle activation & crimson barrier bubble)
  if (state === 'super') {
    const ballCy = BASE_CY + dy + 0.6;
    if (frame >= 2 && frame <= 5) {
      const pulseR = frame === 2 ? 9.4 : frame === 3 ? 11.2 : frame === 4 ? 12.4 : 11.4;
      const pulseCol: ColorRGBA = frame === 4 ? p.alarmRedBright : p.alarmRedMid;
      bgFx.ring(cx, ballCy, pulseR, pulseR - 0.7, 1.35, pulseCol, true);
      bgFx.ring(cx, ballCy, Math.max(7.5, pulseR - 1.5), Math.max(7.0, pulseR - 2.1), 0.9, p.alarmRedOuter, true);
      if (frame >= 3) {
        fx.set(cx - 8.8, ballCy - 2.8, p.alarmRedBright);
        fx.set(cx + 8.8, ballCy - 2.8, p.alarmRedBright);
        fx.set(cx, ballCy - 9.4, p.alarmRedMid);
      }
    } else if (frame >= 6) {
      drawRedBarrierBubble(fx, cx, ballCy, 12.8, 12.2, frame);
      if (frame % 2 === 0) {
        fx.line(cx - 5.2, ballCy - 10.4, cx - 1.8, ballCy - 11.5, p.barrierHi);
      } else {
        fx.line(cx + 2.0, ballCy - 11.3, cx + 5.5, ballCy - 10.1, p.barrierHi);
      }
    }
  }

  // LEVEL UP VFX: Nano chipset drops into black core, flaring eyes & pad clank sparks + glow & sparkles
  if (state === 'level_up') {
    if (levelUpGlow > 0) {
      drawLevelUpGlow(bgFx, cx, cy, levelUpGlow, 'teal');
    }
    if (frame === 1) {
      drawNanoChipset(fx, cx + dirForwardX * 1.4, cy - 8.4, 0.25, 1.0);
    } else if (frame === 2) {
      drawNanoChipset(fx, cx + dirForwardX * 1.5, cy - 0.8, 0.75, 0.95);
      fx.set(cx + dirForwardX * 1.5, cy - 3.6, p.sparkTeal);
      fx.set(cx + dirForwardX * 1.5, cy - 5.4, p.tealBright);
    } else if (frame === 3) {
      // Pads clank shut: sharp metallic sparks at equator seam
      fx.line(cx - 7.8, cy + 0.4, cx - 9.8, cy - 0.8, p.sparkWhite);
      fx.line(cx + 7.8, cy + 0.4, cx + 9.8, cy - 0.8, p.sparkWhite);
      fx.set(cx - 9.2, cy + 1.8, p.sparkTeal);
      fx.set(cx + 9.2, cy + 1.8, p.sparkTeal);
      fx.set(cx, cy - 5.6, p.sparkTeal);
    } else if (frame === 4) {
      // Pads pop open again
      fx.set(cx - 8.4, cy + 2.2, p.sparkTeal);
      fx.set(cx + 8.4, cy + 2.2, p.sparkTeal);
    }
    if (frame === 5 || frame === 6) {
      drawLevelUpSparkles(fx, cx, cy, frame, 'teal');
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1.5, BASE_CY + dy - 10.8);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // Rolling trail dust when moving in ball mode (hasShield)
  if (hasShield && state === 'move') {
    const trailX = cx - dirForwardX * 7.8;
    const trailY = GROUND_Y - 0.8 - dirForwardY * 2.4;
    if (frame % 2 === 1) {
      fx.ellipse(trailX, trailY, 2.3, 1.15, p.dustLit, true);
      fx.set(trailX - dirForwardX * 2.2, trailY - 1.2, p.dustMid);
    } else {
      fx.ellipse(trailX - dirForwardX * 0.8, trailY - 0.3, 1.6, 0.85, p.dustMid, true);
    }
  }

  // MOVE (frame 5-6, heavy thud when hopping) & DROP (frame 3-4) landing dust puffs
  if (
    (!hasShield && state === 'move' && (frame === 5 || frame === 6)) ||
    (state === 'drop' && (frame === 3 || frame === 4))
  ) {
    const primary = (state === 'move' && frame === 5) || (state === 'drop' && frame === 3);
    if (primary) {
      fx.ellipse(6.0, GROUND_Y - 1.1, 3.0, 1.6, p.dustLit, true);
      fx.ellipse(26.0, GROUND_Y - 1.1, 3.0, 1.6, p.dustLit, true);
      fx.ellipse(16, GROUND_Y + 0.6, 3.4, 1.1, p.dustMid, true);
      fx.set(4.2, GROUND_Y - 3.0, p.dustMid);
      fx.set(27.8, GROUND_Y - 3.0, p.dustMid);
    } else {
      fx.ellipse(5.1, GROUND_Y - 1.5, 2.1, 1.1, p.dustMid, true);
      fx.ellipse(26.9, GROUND_Y - 1.5, 2.1, 1.1, p.dustMid, true);
    }
  }

  // LIFT / FLOAT: Cute propeller UFO-disk droid casts hover light & pulls E-403 (UFO moves first in float!)
  if (!hideCarryUfo && (state === 'lift' || state === 'float')) {
    if (state === 'lift') {
      const ufoYMap = [3.5, 3.85, 4.0, 3.8, 3.65, 3.6, 3.6, 3.65];
      const beamMap = [0, 0.42, 0.96, 1.0, 1.0, 1.0, 1.0, 1.0];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16,
        ufoY: ufoYMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.45,
        targetY: cy + 2.2,
        targetTopY: cy - 6.6,
        tilt: 0,
        beamStrength: beamMap[frame],
        frame,
        beamBottomRx: 6.2,
        ufoScale: frame === 0 ? 0.88 : 1.0,
      });
    } else {
      const ufoXMap = [-2.2, -2.8, -2.0, 0.7, 2.2, 2.8, 2.0, -0.7];
      const ufoTiltMap = [-0.95, -0.75, 0.15, 0.9, 0.95, 0.75, -0.15, -0.9];
      const ufoBobMap = [0.05, -0.18, -0.32, -0.1, 0.18, 0.32, 0.1, -0.05];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16 + ufoXMap[frame],
        ufoY: 3.7 + ufoBobMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.45,
        targetY: cy + 2.0,
        targetTopY: cy - 6.6,
        tilt: ufoTiltMap[frame],
        beamStrength: 1.0,
        frame,
        beamBottomRx: 6.2,
      });
    }
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgFx.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
    ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
  }
  return out;
}

function getFacingAngleRad(base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W', flipLookX: boolean): number {
  const fSign = flipLookX ? -1 : 1;
  if (base === 'S') return 0;
  if (base === 'SE') return (Math.PI / 4) * fSign;
  if (base === 'E') return Math.PI / 2;
  if (base === 'W') return -Math.PI / 2;
  if (base === 'NE') return ((3 * Math.PI) / 4) * fSign;
  return Math.PI; // N
}

/**
 * Draws ONLY the two small round glowing teal eye-lights floating inside the #16142A dark void.
 */
function drawVoidEyes(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: E403Pose,
  flipLookX: boolean,
  isClosedDefense: boolean,
  visorYOffset = 0
) {
  if (base === 'N' || base === 'NE') return;
  const fSign = flipLookX ? -1 : 1;
  const g = fg.grid;
  const tones = getEyeTones(opts.eyeBright ?? 1.0, Boolean(opts.alarmFlash));
  const lookYOff = (opts.lookUp ? -2 : 0) + Math.round(visorYOffset * fg.scale);

  let lx = 0;
  let ly = 0;
  let rx = 0;
  let ry = 0;

  if (base === 'S') {
    lx = fg.sx(cx) - 5;
    rx = fg.sx(cx) + 5;
    ly = fg.sy(cy) + lookYOff;
    ry = ly;
  } else if (base === 'SE') {
    const centerShift = isClosedDefense ? 2.5 : 3.2;
    const shiftPx = fg.sx(cx + centerShift * fSign);
    lx = shiftPx - (fSign > 0 ? 2 : 4);
    rx = shiftPx + (fSign > 0 ? 4 : 2);
    ly = fg.sy(cy) + lookYOff;
    ry = ly;
  } else {
    const s = base === 'E' ? 1 : -1;
    const frontShift = isClosedDefense ? 5.0 : 1.9;
    const edgePx = fg.sx(cx + frontShift * s);
    lx = edgePx - 2 * s;
    rx = edgePx + 2 * s;
    ly = fg.sy(cy) + lookYOff;
    ry = ly;
  }

  const drawSingleEye = (ex: number, ey: number, tiny = false) => {
    if (opts.eyesBlink) {
      g.line(ex - 1, ey, ex + 1, ey, E403_PAL.tealDeep);
      return;
    }
    if (opts.eyesNarrow) {
      g.blend(ex - 2, ey - 1, tones.halo);
      g.blend(ex + 2, ey - 1, tones.halo);
      g.line(ex - 2, ey, ex + 2, ey, tones.mid);
      g.line(ex - 1, ey, ex + 1, ey, tones.core);
      return;
    }
    if (opts.happyEyes) {
      g.blend(ex - 2, ey, tones.halo);
      g.blend(ex + 2, ey, tones.halo);
      g.blend(ex, ey - 2, tones.halo);
      if (tiny) {
        g.set(ex - 1, ey, tones.mid);
        g.set(ex + 1, ey, tones.mid);
        g.set(ex, ey - 1, tones.core);
      } else {
        g.set(ex - 2, ey, tones.mid);
        g.set(ex + 2, ey, tones.mid);
        g.line(ex - 1, ey - 1, ex + 1, ey - 1, tones.core);
        g.set(ex, ey - 2, tones.mid);
      }
      return;
    }

    const rOuter = tiny ? 1 : 2;
    for (let dy = -rOuter; dy <= rOuter; dy++) {
      for (let dx = -rOuter; dx <= rOuter; dx++) {
        if (dx * dx + dy * dy <= rOuter * rOuter + 0.5) {
          g.blend(ex + dx, ey + dy, tones.halo);
        }
      }
    }
    if (tiny) {
      g.rect(ex, ey, 2, 2, tones.mid);
      g.set(ex, ey, tones.core);
    } else {
      g.rect(ex - 1, ey - 1, 3, 3, tones.mid);
      g.set(ex, ey, tones.core);
      if ((opts.eyeBright ?? 1.0) >= 1.35) {
        g.set(ex + 1, ey, tones.core);
        g.set(ex, ey + 1, tones.core);
      }
    }
  };

  drawSingleEye(lx, ly, false);
  drawSingleEye(rx, ry, base === 'E' || base === 'W');
}

function drawE403Body(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  groundY: number,
  opts: E403Pose,
  flipLookX = false
) {
  const p = E403_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const open = Math.max(0, Math.min(1.1, opts.openness));
  const bodyGlow = opts.bodyGlow ?? 0;
  const tealPulse = opts.tealPulse ?? 0.4;
  const squashY = (opts.squash ? 0.55 : 0) + (opts.stretch ? -0.45 : 0);
  const padSquash = opts.padSquash ?? 0;
  const padFlare = opts.padFlare ?? 0;
  const rock = opts.rockTilt ?? 0;
  const rollSpin = opts.rollSpin ?? 0;
  const bx = cx + (opts.shiftX ?? 0) + (opts.dangling ? opts.dangleSway ?? 0 : 0);

  const edgeAlpha = bodyGlow > 0.25 ? Math.min(245, Math.round(120 + bodyGlow * 125)) : Math.round(32 + tealPulse * 58);
  const padEdgeCol: ColorRGBA = opts.redSuperGlow
    ? bodyGlow > 0.65
      ? [254, 202, 202, edgeAlpha]
      : [239, 68, 68, edgeAlpha]
    : bodyGlow > 0.65
    ? [180, 255, 250, edgeAlpha]
    : [45, 212, 191, edgeAlpha];

  // ============================================================================
  // CASE 1: CLOSED DEFENSE FORMATION (open <= 0.08)
  // Smooth chunky armored ball/dome resting low on the ground, NO gaps, NO legs visible,
  // CONSISTENT continuous #0a131a black structural petal seam lines + crown collar,
  // ONLY a T-shaped visor hole in front revealing #16142A void + 2 teal eye-lights.
  // Supports full 360-degree rolling sphere rotation (`fullRoll`) during shielded move!
  // ============================================================================
  if (open <= 0.08) {
    const shellW = 8.4 + (opts.squash ? 0.35 : 0);
    const shellH = 7.1 - (opts.squash ? 0.3 : 0);
    const shellCy = opts.dangling || opts.hovering ? cy + 0.8 : groundY - shellH + 0.15 + squashY * 0.25;
    const tiltX = rock * (base === 'E' ? 0.75 : base === 'W' ? -0.75 : 0.32 * fSign);

    if (bodyGlow > 0.25) {
      const auraCol = opts.redSuperGlow
        ? bodyGlow > 0.7
          ? p.alarmRedBright
          : p.alarmRedMid
        : bodyGlow > 0.7
        ? p.tealCore
        : p.tealLit;
      fg.ellipse(bx + tiltX, shellCy, shellW + 0.55, shellH + 0.45, auraCol);
    }

    // Main chunky armored dome resting low on ground
    fg.ellipse(bx + tiltX, shellCy + 0.35, shellW + 0.15, shellH * 0.94, p.shellDeep);
    fg.ellipse(bx + tiltX, shellCy, shellW, shellH, bodyGlow > 0.6 ? p.shellLit : p.shellDark);
    fg.ellipse(bx + tiltX, shellCy - 0.5, shellW - 0.65, shellH - 0.7, bodyGlow > 0.6 ? p.shellHi : p.shellMid);
    fg.ellipse(bx + tiltX, shellCy - 2.2, shellW * 0.72, shellH * 0.48, p.shellLit);
    fg.ellipse(bx + tiltX, shellCy - 3.7, shellW * 0.48, shellH * 0.28, p.shellHi);

    if (opts.fullRoll) {
      // Full 3D sphere roll around the horizontal ground axle perpendicular to travel direction
      const rollRad = (DIRECTION_MAP[opts.rollDir ?? 'SE'].degrees * Math.PI) / 180;
      const hx = Math.cos(rollRad);
      const hz = Math.sin(rollRad);
      const phi = rollSpin;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const rotateSpherePt = (px: number, py: number, pz: number) => {
        const s = px * hx + pz * hz;
        const lat = -px * hz + pz * hx;
        const s2 = s * cosP - py * sinP;
        const y2 = s * sinP + py * cosP;
        return {
          x: s2 * hx - lat * hz,
          y: y2,
          z: s2 * hz + lat * hx,
        };
      };

      const drawSeamRing = (pts: Array<[number, number, number]>) => {
        let prev: { x: number; y: number; z: number } | null = null;
        for (const [px, py, pz] of pts) {
          const r = rotateSpherePt(px, py, pz);
          if (prev && r.z > -0.08 && prev.z > -0.08) {
            fg.line(
              bx + tiltX + prev.x * shellW,
              shellCy + prev.y * shellH,
              bx + tiltX + r.x * shellW,
              shellCy + r.y * shellH,
              p.seamDark
            );
          }
          prev = r;
        }
      };

      // Equatorial mid-body belt + 2 orthogonal meridian petal seam rings rotating on sphere
      const eqPts: Array<[number, number, number]> = [];
      const m1Pts: Array<[number, number, number]> = [];
      const m2Pts: Array<[number, number, number]> = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        eqPts.push([ca, 0.04, sa]);
        m1Pts.push([0, sa, ca]);
        m2Pts.push([ca * 0.866, sa, ca * 0.5]);
      }
      drawSeamRing(eqPts);
      drawSeamRing(m1Pts);
      drawSeamRing(m2Pts);

      // Rotating Crown Hinge Cap
      const crownPt = rotateSpherePt(0, -0.78, 0.25);
      if (crownPt.z > -0.15) {
        const cxCrown = bx + tiltX + crownPt.x * shellW;
        const cyCrown = shellCy + crownPt.y * shellH;
        const capRx = Math.max(2.0, 5.4 * Math.sqrt(Math.max(0.18, 1 - crownPt.x * crownPt.x * 0.45)));
        const capRy = Math.max(1.1, 2.2 * Math.max(0.35, crownPt.z));
        fg.ellipse(cxCrown, cyCrown, capRx, capRy, p.crownDark);
        fg.ellipse(cxCrown, cyCrown - 0.1, Math.max(1.5, capRx - 0.4), Math.max(0.8, capRy - 0.3), p.crownMid);
        if (crownPt.z > 0.32 && base !== 'N' && base !== 'NE') {
          fg.line(cxCrown - 1.5, cyCrown, cxCrown + 1.5, cyCrown, p.crownHi);
        }
      }

      // Rotating T-Visor + Glowing Eyes (tucking cleanly under/behind the ball as it rolls over!)
      const frontBase: [number, number, number] =
        base === 'S'
          ? [0, 0.08, 0.99]
          : base === 'SE'
          ? [0.3 * fSign, 0.08, 0.95]
          : base === 'E'
          ? [0.62, 0.08, 0.78]
          : base === 'W'
          ? [-0.62, 0.08, 0.78]
          : base === 'NE'
          ? [0.62 * fSign, 0.08, -0.78]
          : [0, 0.08, -0.99];
      const visorPt = rotateSpherePt(frontBase[0], frontBase[1], frontBase[2]);
      if (visorPt.z > 0.22 && visorPt.y < 0.74 && visorPt.y > -0.78) {
        const vCx = bx + tiltX + visorPt.x * (shellW * 0.88);
        const vCy = shellCy + visorPt.y * (shellH * 0.86);
        const vx = fg.sx(vCx);
        const vy = fg.sy(vCy);
        const barW = Math.max(8, Math.round(17 * visorPt.z));
        const barH = Math.max(3, Math.round(4 * Math.sqrt(visorPt.z)));
        g.rect(vx - Math.floor(barW / 2) - 1, vy - 2, barW + 2, barH + 2, p.seamDark);
        g.rect(vx - 2, vy + 1, 5, 5, p.seamDark);
        g.rect(vx - Math.floor(barW / 2), vy - 1, barW, barH, p.voidCore);
        g.rect(vx - 1, vy + 1, 3, 4, p.voidCore);

        const tones = getEyeTones(opts.eyeBright ?? 1.25, false);
        const eyeSpread = Math.max(2, Math.round(4 * visorPt.z));
        g.rect(vx - eyeSpread - 1, vy, 2, 2, tones.mid);
        g.set(vx - eyeSpread, vy, tones.core);
        g.rect(vx + eyeSpread - 1, vy, 2, 2, tones.mid);
        g.set(vx + eyeSpread, vy, tones.core);
      }

      for (let x = -shellW * 0.7; x <= shellW * 0.7; x += 0.4) {
        const edgeY = shellCy + Math.sqrt(Math.max(0, 1 - (x / shellW) ** 2)) * (shellH * 0.88);
        fg.blend(bx + tiltX + x, edgeY - 0.35, padEdgeCol);
      }
      return;
    }

    // Rolling pitch shifts vertical surface coordinates smoothly along the ball's curvature
    const rollShiftY = Math.sin(rollSpin) * 1.45;
    const crownCapY = shellCy - shellH + 2.1 + rollShiftY * 0.45;
    const midSeamY = shellCy + 0.15 + rollShiftY * 0.85;

    const visorCenterY = shellCy + 0.65 + rollShiftY;
    const vOffX =
      base === 'S'
        ? 0
        : base === 'SE'
        ? 2.5 * fSign
        : base === 'E'
        ? 5.0
        : base === 'W'
        ? -5.0
        : 0;

    // 1. Mid-body continuous horizontal black (#0a131a) seam curved cleanly along the 3D sphere contour
    const normMidY = Math.max(-0.92, Math.min(0.92, (midSeamY - shellCy) / shellH));
    const midHalfW = Math.sqrt(Math.max(0.08, 1 - normMidY * normMidY)) * shellW;
    const midCurve = base === 'N' || base === 'NE' ? -1.25 : 1.75;
    let prevMx = bx + tiltX - midHalfW;
    let prevMy = midSeamY;
    for (let s = 1; s <= 22; s++) {
      const u = (s / 22) * 2 - 1;
      const curX = bx + tiltX + u * midHalfW;
      const curY = midSeamY + Math.sqrt(Math.max(0, 1 - u * u)) * midCurve;
      fg.line(prevMx, prevMy, curX, curY, p.seamDark);
      prevMx = curX;
      prevMy = curY;
    }

    // 1b. Curved vertical/longitude petal-edge seams wrapping smoothly around the sphere
    const meridianAngles =
      base === 'S'
        ? [-0.58, 0.58]
        : base === 'SE'
        ? [-0.62 * fSign, 0.12 * fSign, 0.78 * fSign]
        : base === 'E' || base === 'W'
        ? [-0.45, 0.35]
        : [-0.52, 0.52];
    for (const mSin of meridianAngles) {
      let pmx = 0;
      let pmy = 0;
      for (let s = 0; s <= 12; s++) {
        const v = -0.56 + (s / 12) * 1.44;
        const latR = Math.sqrt(Math.max(0.05, 1 - v * v));
        const mx = bx + tiltX + mSin * latR * shellW;
        const my = shellCy + v * shellH + rollShiftY * 0.5 * latR;
        if (s > 0) {
          fg.line(pmx, pmy, mx, my, p.seamDark);
        }
        pmx = mx;
        pmy = my;
      }
    }

    // Subtle faint edge light subtly kissing the bottom padded skirt of the closed shell
    for (let x = -shellW * 0.7; x <= shellW * 0.7; x += 0.4) {
      const edgeY = shellCy + Math.sqrt(Math.max(0, 1 - (x / shellW) ** 2)) * (shellH * 0.88);
      fg.blend(bx + tiltX + x, edgeY - 0.35, padEdgeCol);
    }

    // 2. Smooth Upper Crown Hinge Cap (flush with spherical dome) + flat top-down etched 'E-403'
    drawE403SmoothCrownAndFlatEtch(
      fg,
      base,
      bx + tiltX,
      crownCapY + 0.15,
      5.65,
      1.95,
      bodyGlow,
      flipLookX,
      rollShiftY > -1.05,
      false
    );

    // ONLY a T-shaped visor hole in the front (wide horizontal slit + short vertical slit down from its middle)
    if (base !== 'N' && base !== 'NE') {
      const vx = fg.sx(bx + tiltX + vOffX);
      const vy = fg.sy(visorCenterY);

      if (base === 'S') {
        g.rect(vx - 10, vy - 3, 21, 6, p.seamDark);
        g.rect(vx - 3, vy + 2, 7, 6, p.seamDark);
        g.rect(vx - 9, vy - 2, 19, 4, p.voidCore);
        g.rect(vx - 2, vy + 2, 5, 5, p.voidCore);
      } else if (base === 'SE') {
        const s = fSign;
        g.rect(vx - 8 + s, vy - 3, 16, 6, p.seamDark);
        g.rect(vx - 2 + s, vy + 2, 6, 6, p.seamDark);
        g.rect(vx - 7 + s, vy - 2, 14, 4, p.voidCore);
        g.rect(vx - 1 + s, vy + 2, 4, 5, p.voidCore);
      } else if (base === 'E') {
        g.rect(vx - 4, vy - 3, 9, 6, p.seamDark);
        g.rect(vx + 1, vy + 2, 5, 6, p.seamDark);
        g.rect(vx - 3, vy - 2, 8, 4, p.voidCore);
        g.rect(vx + 2, vy + 2, 3, 5, p.voidCore);
      } else {
        g.rect(vx - 5, vy - 3, 9, 6, p.seamDark);
        g.rect(vx - 6, vy + 2, 5, 6, p.seamDark);
        g.rect(vx - 5, vy - 2, 8, 4, p.voidCore);
        g.rect(vx - 5, vy + 2, 3, 5, p.voidCore);
      }

      drawVoidEyes(fg, base, bx + tiltX, shellCy + 0.85, opts, flipLookX, true, rollShiftY);
    }

    if (opts.oneHandGrab) {
      const topY = shellCy - shellH;
      const handY = Math.max(1.5, topY - 4.0);
      fg.line(bx, topY + 0.4, bx, handY + 2, p.shellMid);
      fg.rect(bx - 1.2, handY, 2.4, 2.0, p.shellHi);
    }
    return;
  }

  // ============================================================================
  // CASE 2: OPEN STANCE (open > 0.08)
  // 6 thick curved padded armor petals hinged to crown collar open outward & down,
  // front two petals each have an inner visor-notch cut so closing forms the T-visor!
  // Supports poking with one front padded petal (`pokeAmt`, `pokeLift`) when unshielded!
  // ============================================================================
  const coreCy = cy - 0.8 + squashY * 0.45;
  const coreRx = 5.4;
  const coreRy = 4.9;
  const crownY = coreCy - 3.75;

  const frontAngle = (44 + open * 13) * (Math.PI / 180);
  const midAngle = (102 + open * 8) * (Math.PI / 180);
  const backAngle = (154 - open * 2) * (Math.PI / 180);
  const localAngles = [-frontAngle, frontAngle, -midAngle, midAngle, -backAngle, backAngle];
  const facingRad = getFacingAngleRad(base, flipLookX);
  const fForwardX = Math.sin(facingRad);
  const fForwardZ = Math.cos(facingRad);

  // Choose which front petal pokes during unshielded attack: right front petal (index 1) for S/SE/E, left (index 0) for SW/W
  const isPoking = Math.abs(opts.pokeAmt ?? 0) > 0.02 || (opts.pokeLift ?? 0) > 0.02;
  const pokeIndex = base === 'W' || flipLookX ? 0 : 1;
  const frontRaise = opts.frontRaise ?? 0;
  const tauntWave = opts.tauntWave ?? 0;

  interface PetalGeom {
    idx: number;
    az: number;
    cz: number;
    sx: number;
    frontNotchDir: number; // +1 if inner visor notch faces right (+x), -1 if left (-x), 0 otherwise
    hingeX: number;
    hingeY: number;
    midX: number;
    midY: number;
    tipX: number;
    tipY: number;
  }

  const petals: PetalGeom[] = localAngles.map((loc, idx) => {
    const az = facingRad + loc;
    const sx = Math.sin(az);
    const cz = Math.cos(az);

    // Front two petals (idx 0 = front-left, idx 1 = front-right) carry the visor-notch cut on their inner edge!
    let frontNotchDir = 0;
    if (idx === 0 || idx === 1) {
      const innerDirSign = idx === 0 ? 1 : -1;
      const worldInnerX = innerDirSign * Math.cos(facingRad);
      if (Math.abs(worldInnerX) > 0.25) {
        frontNotchDir = Math.sign(worldInnerX);
      } else {
        frontNotchDir = idx === 0 ? 1 : -1;
      }
    }

    const rHinge = 3.7;
    const rMid = 6.6 + open * 3.1 + padFlare * 0.75 + padSquash * 0.25;
    const rTip = 5.5 + open * 4.0 + padFlare * 0.55 + padSquash * 0.45;

    const hingeX = bx + sx * rHinge;
    const hingeY = crownY + cz * 0.85 + 0.55;

    let midX = bx + sx * rMid;
    let midY = coreCy + 0.7 - open * 0.5 + cz * 1.15 + padSquash * 0.35;

    const swayOffset = opts.dangling ? (opts.dangleSway ?? 0) * 1.4 : 0;
    let tipX = bx + sx * rTip + swayOffset;
    const baseTipY = opts.dangling
      ? coreCy + 6.4 - open * 0.8
      : opts.hovering
      ? coreCy + 7.2 - open * 0.7
      : groundY - 0.75;
    let tipY = baseTipY + cz * 1.25;

    // Poking articulation for the active front padded petal!
    if (isPoking && idx === pokeIndex) {
      const pAmt = opts.pokeAmt ?? 0;
      const pLift = opts.pokeLift ?? 0;
      const thrustX = fForwardX * pAmt * 4.8 + sx * Math.max(0, pAmt) * 1.4;
      const thrustY = fForwardZ * pAmt * 2.2 - pLift * 3.4;
      midX += thrustX * 0.45;
      midY += thrustY * 0.55 - pLift * 1.1;
      tipX += thrustX;
      tipY += thrustY;
    }

    // Passive Provocation taunt: raises BOTH front two petal-legs (idx 0 & 1) outward & upward beside the crown (\ o /) to taunt!
    if (frontRaise > 0.02 && (idx === 0 || idx === 1)) {
      const sideSign = idx === 0 ? -1 : 1;
      const waveOffset = sideSign * tauntWave;
      const raiseAmt = Math.max(0, frontRaise + waveOffset);
      const outX = sx * 3.1 + fForwardX * 1.6;
      midX += outX * 0.65 * Math.min(1.2, raiseAmt);
      midY -= raiseAmt * 2.8;
      tipX += outX * 1.15 * Math.min(1.25, raiseAmt);
      tipY -= raiseAmt * 9.0;
    }

    return { idx, az, cz, sx, frontNotchDir, hingeX, hingeY, midX, midY, tipX, tipY };
  });

  const backPetals = petals.filter((pt) => pt.cz < -0.1).sort((a, b) => a.cz - b.cz);
  const frontPetals = petals.filter((pt) => pt.cz >= -0.1).sort((a, b) => a.cz - b.cz);

  const drawCurvedPetal = (pt: PetalGeom, isBack: boolean) => {
    const baseShade = bodyGlow > 0.55 ? p.shellHi : isBack ? p.shellDark : p.shellMid;
    const padShade = bodyGlow > 0.55 ? (opts.redSuperGlow ? p.alarmRedMid : p.tealBright) : isBack ? p.shellMid : p.shellLit;
    const hiShade = bodyGlow > 0.55 ? (opts.redSuperGlow ? p.alarmRedBright : p.tealCore) : isBack ? p.shellLit : p.shellHi;

    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const px = omt * omt * pt.hingeX + 2 * omt * t * pt.midX + t * t * pt.tipX;
      const py = omt * omt * pt.hingeY + 2 * omt * t * pt.midY + t * t * pt.tipY;

      const swell = Math.sin(t * Math.PI);
      const halfW = 1.35 + swell * 1.0 + (t > 0.78 ? 0.12 : 0);
      const halfH = 0.95 + swell * 0.5;
      const col = t < 0.2 ? baseShade : t < 0.8 ? padShade : baseShade;

      // FRONT TWO LEGS VISOR-NOTCH CUT:
      // Carves an unmistakable stepped L-notch cutaway out of the inner mid-upper edge of each front petal
      // so closing edge-to-edge visibly forms the T-shaped visor!
      const inNotchBand = pt.frontNotchDir !== 0 && !isBack && t >= 0.22 && t <= 0.49;
      if (inNotchBand) {
        const notchDepth = t <= 0.36 ? 1.25 : 0.65;
        const shiftOut = -pt.frontNotchDir * notchDepth;
        const cutW = Math.max(0.65, halfW - notchDepth * 0.55);
        fg.ellipse(px + shiftOut, py, cutW, halfH, col);
        if (t > 0.14) {
          fg.ellipse(px + shiftOut + pt.sx * 0.1, py - 0.32, cutW * 0.55, halfH * 0.45, hiShade);
        }
        // Crisp dark inner notch rim lining the recessed cutaway
        const cutEdgeX = px + shiftOut + pt.frontNotchDir * (cutW * 0.85);
        fg.set(cutEdgeX, py, p.seamDark);
      } else {
        fg.ellipse(px, py, halfW, halfH, col);
        if (!isBack && t > 0.14 && t < 0.82) {
          fg.ellipse(px + pt.sx * 0.2, py - 0.35, halfW * 0.58, halfH * 0.48, hiShade);
        }
      }
    }

    // Thick cushioned pad tip (unless extended as poking tip, draw impact-reinforced padded ram tip)
    const tipActive = isPoking && pt.idx === pokeIndex;
    fg.ellipse(pt.tipX, pt.tipY + 0.12, tipActive ? 1.65 : 1.55, 0.9, p.shellDeep);
    fg.ellipse(pt.tipX, pt.tipY - 0.12, tipActive ? 1.45 : 1.35, 0.72, tipActive ? p.shellHi : isBack ? p.shellDark : p.shellMid);

    // Subtle quilted horizontal armor crease mid-petal (consistent dark seam)
    const qx = 0.25 * pt.hingeX + 0.5 * pt.midX + 0.25 * pt.tipX;
    const qy = 0.25 * pt.hingeY + 0.5 * pt.midY + 0.25 * pt.tipY;
    fg.line(qx - 1.3, qy, qx + 1.3, qy, p.seamDark);

    // Faint edge light subtly kissing the inner pad edge
    if (!isBack) {
      for (let t = 0.22; t <= 0.86; t += 0.08) {
        if (pt.frontNotchDir !== 0 && t >= 0.24 && t <= 0.5) continue;
        const omt = 1 - t;
        const px = omt * omt * pt.hingeX + 2 * omt * t * pt.midX + t * t * pt.tipX;
        const py = omt * omt * pt.hingeY + 2 * omt * t * pt.midY + t * t * pt.tipY;
        const swell = Math.sin(t * Math.PI);
        const halfW = 1.35 + swell * 1.0;
        fg.blend(px - pt.sx * (halfW * 0.72), py, tipActive ? p.sparkTeal : padEdgeCol);
      }
    }
  };

  // 1. Back petals behind the core
  for (const pt of backPetals) {
    drawCurvedPetal(pt, true);
  }

  // 2. Hollow #16142A dark navy-black orb core suspended cleanly above the ground
  if (bodyGlow > 0.25) {
    fg.ellipse(bx, coreCy, coreRx + 0.45, coreRy + 0.45, opts.redSuperGlow ? p.alarmRedMid : p.tealLit);
  }
  fg.ellipse(bx, coreCy, coreRx, coreRy, p.shellDeep);
  fg.ellipse(bx, coreCy + 0.15, coreRx - 0.55, coreRy - 0.55, p.voidRim);
  fg.ellipse(bx, coreCy + 0.2, coreRx - 0.9, coreRy - 0.9, p.voidCore);

  // ONLY two small round glowing teal eye-lights floating inside the #16142A void!
  drawVoidEyes(fg, base, bx, coreCy + 0.2, opts, flipLookX, false);

  // 3. Smooth Upper Crown Hinge Cap bridging all 6 petals + flat top-down etched 'E-403'
  drawE403SmoothCrownAndFlatEtch(
    fg,
    base,
    bx,
    crownY,
    5.95,
    2.3,
    bodyGlow,
    flipLookX,
    true,
    true
  );

  // 4. Mid & front curved padded armor petals framing the core (standing on tips or poking!)
  for (const pt of frontPetals) {
    drawCurvedPetal(pt, false);
  }
}

/**
 * Death frames 3 & 4: petals flop open radially on the ground around the sunken #16142A core
 */
function drawFloppedPetalsAndCore(
  fg: ScaledPixelGrid,
  cx: number,
  groundY: number,
  stage: number,
  dimEyes: boolean
) {
  const p = E403_PAL;
  const coreCy = groundY - 2.2;

  const flopCoords = [
    [-8.0, -0.4, 3.0, 1.45, p.shellMid],
    [8.0, -0.4, 3.0, 1.45, p.shellMid],
    [-5.4, -2.6, 2.6, 1.25, p.shellDark],
    [5.4, -2.6, 2.6, 1.25, p.shellDark],
    [-5.6, 0.9, 2.9, 1.35, p.shellLit],
    [5.6, 0.9, 2.9, 1.35, p.shellLit],
  ] as const;
  for (const [dx, dy, rx, ry, col] of flopCoords) {
    fg.ellipse(cx + dx, groundY - 1.0 + dy * 0.45, rx, ry, col);
    fg.line(cx + dx - rx * 0.6, groundY - 1.3 + dy * 0.45, cx + dx + rx * 0.6, groundY - 1.3 + dy * 0.45, p.shellHi);
  }

  fg.ellipse(cx, coreCy, 5.0, 2.5, p.shellDeep);
  fg.ellipse(cx, coreCy + 0.2, 4.2, 2.0, p.voidCore);
  fg.ellipse(cx, coreCy - 1.5, 4.3, 1.2, p.crownMid);

  if (dimEyes) {
    fg.grid.set(fg.sx(cx) - 4, fg.sy(coreCy + 0.3), p.tealDeep);
    fg.grid.set(fg.sx(cx) + 4, fg.sy(coreCy + 0.3), p.tealDeep);
  }

  if (stage >= 1) {
    fg.line(cx - 2.6, coreCy - 2.2, cx - 0.5, coreCy - 0.5, p.outline);
    fg.line(cx + 2.2, coreCy - 2.1, cx + 0.3, coreCy - 0.3, p.outline);
    fg.line(cx - 0.2, coreCy - 0.6, cx + 0.6, coreCy + 1.0, p.outline);
  }
}

/**
 * Death frames 5..7: shell cracks and splits apart into a small pile of armored petal parts.
 */
function drawCrackedPile(
  fg: ScaledPixelGrid,
  cx: number,
  groundY: number,
  stage: number
) {
  const p = E403_PAL;
  const spread = stage === 0 ? 1.0 : stage === 1 ? 1.15 : 1.22;

  fg.ellipse(cx, groundY - 1.8, 4.2 - stage * 0.2, 2.0 - stage * 0.1, p.voidCore);
  fg.ellipse(cx - 1.0, groundY - 2.0, 2.4, 1.15, p.shellDeep);

  fg.ellipse(cx - 5.6 * spread, groundY - 1.0, 3.0, 1.35, p.shellDark);
  fg.ellipse(cx + 5.5 * spread, groundY - 0.95, 3.0, 1.35, p.shellDark);
  fg.ellipse(cx - 2.7 * spread, groundY - 0.55, 2.8, 1.25, p.shellMid);
  fg.ellipse(cx + 2.8 * spread, groundY - 0.55, 2.7, 1.25, p.shellMid);
  fg.line(cx - 3.8 * spread, groundY - 1.0, cx - 1.6 * spread, groundY - 1.0, p.shellHi);
  fg.line(cx + 1.8 * spread, groundY - 1.0, cx + 3.9 * spread, groundY - 1.0, p.shellHi);

  fg.ellipse(cx - 1.9 * spread, groundY - 2.6 + stage * 0.2, 2.6, 1.2, p.crownMid);
  fg.line(cx - 3.0 * spread, groundY - 3.1 + stage * 0.2, cx - 0.8 * spread, groundY - 3.1 + stage * 0.2, p.crownHi);
  fg.ellipse(cx + 2.1 * spread, groundY - 2.3 + stage * 0.25, 2.4, 1.1, p.crownDark);
  if (stage === 0) {
    fg.set(cx - 0.8, groundY - 1.8, p.tealDim);
  }
}
