/**
 * Board Skill Effects Engine (200x200 Native Pixel Art + 12-Frame Sequences)
 * Renders large-scale multi-hex tactical board VFX triggered by unit skills.
 */
import { Direction8, DIRECTION_MAP } from './directions';
import { HEX_DIRECTIONS, HexCoord, hexAdd, hexToPixel } from './hexMath';
import { ColorRGBA, ScaledPixelGrid } from './pixel';

export const BOARD_EFFECT_SIZE = 200;
export const BOARD_EFFECT_BLUEPRINT = 64; // 200 / 64 = 3.125 scale (matches 100x100 unit pixel density)
const HEX_BP_DIST = 20.9; // Distance in 64x64 blueprint units from center hex to Ring-1 neighbor center (at 5.3x hex radius draw size)

export type BoardEffectAnchor = 'caster' | 'target';
export type BoardEffectKind =
  | 'whirlwind'
  | 'sawstorm'
  | 'fireball'
  | 'glacier'
  | 'shadow_x_slash'
  | 'cyber_glitch_slash'
  | 'lightning_arrows'
  | 'plasma_beams'
  | 'chain_lightning'
  | 'thunder_signal';

export interface BoardEffectDef {
  id: string;
  name: string;
  sourceUnitId:
    | 'barbarian'
    | 'knight'
    | 'archer'
    | 'assassin'
    | 'mage'
    | 'rzr'
    | 'exe'
    | 'strider'
    | 'z4p';
  sourceUnitName: string;
  abilityName: string;
  trigger: string;
  anchorMode: BoardEffectAnchor;
  effectKind: BoardEffectKind;
  spreadTier?: 1 | 2 | 3;
  zoneDurationSec?: number;
  hexCount: number;
  hexRadiusPattern: string;
  damageText: string;
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  getAffectedHexes: (dir: Direction8) => HexCoord[];
  drawFn: (frame: number, dir?: Direction8) => HTMLCanvasElement;
}

const WHIRLWIND_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  goldHi: [254, 240, 138, 240] as ColorRGBA,
  amberLit: [251, 191, 36, 230] as ColorRGBA,
  orangeMid: [249, 115, 22, 215] as ColorRGBA,
  crimsonMid: [220, 38, 38, 195] as ColorRGBA,
  crimsonDark: [153, 27, 27, 155] as ColorRGBA,
  emberGlow: [253, 186, 116, 210] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

const FIREBALL_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  yellowCore: [254, 249, 195, 245] as ColorRGBA,
  goldBright: [253, 224, 71, 240] as ColorRGBA,
  amberLit: [251, 191, 36, 232] as ColorRGBA,
  orangeBright: [251, 146, 60, 226] as ColorRGBA,
  orangeMid: [249, 115, 22, 216] as ColorRGBA,
  redOrange: [234, 88, 12, 198] as ColorRGBA,
  crimsonFlame: [220, 38, 38, 182] as ColorRGBA,
  crimsonDark: [153, 27, 27, 140] as ColorRGBA,
  ashLit: [148, 163, 184, 130] as ColorRGBA,
  ashDark: [71, 85, 105, 100] as ColorRGBA,
};

const GLACIER_PAL = {
  whiteCore: [255, 255, 255, 252] as ColorRGBA,
  iceHi: [224, 242, 254, 245] as ColorRGBA,
  frostBright: [186, 230, 253, 238] as ColorRGBA,
  cyanMid: [125, 211, 252, 228] as ColorRGBA,
  azureMid: [56, 189, 248, 215] as ColorRGBA,
  cobaltIce: [14, 165, 233, 200] as ColorRGBA,
  deepBlue: [3, 105, 161, 185] as ColorRGBA,
  abyssBlue: [12, 74, 110, 155] as ColorRGBA,
  frostFloor: [56, 189, 248, 86] as ColorRGBA,
  frostEdge: [186, 230, 253, 175] as ColorRGBA,
  mist: [224, 242, 254, 115] as ColorRGBA,
};

const SPIN_DIR_ORDER: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

function clampBp(v: number, min = 1.2, max = 62.8): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Returns the exact adjacent hexes behind/around a target hex hit by a fireball traveling in `travelDir`.
 * - Tier 1: the next 2 adjacent hexes directly behind the target along the impact trajectory.
 * - Tier 2: the 4 adjacent hexes behind and flanking the target.
 */
export function getFireballSpreadHexes(
  center: HexCoord,
  travelDir: Direction8,
  tier: 1 | 2
): HexCoord[] {
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const ranked = HEX_DIRECTIONS.map((offset) => {
    const pt = hexToPixel(offset, 1);
    const angle = Math.atan2(pt.y, pt.x);
    const diff = normalizeAngleDiff(angle, travelRad);
    // Slight deterministic bias so exact 0°/180° cardinal ties pick consistent lower-side neighbors
    const score = Math.abs(diff) + (diff < 0 ? 0.005 : 0);
    return { offset, score };
  }).sort((a, b) => a.score - b.score);

  const count = tier === 1 ? 2 : 4;
  return ranked.slice(0, count).map((item) => hexAdd(center, item.offset));
}

function drawSweepingCleaveWave(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  leadAngle: number,
  sweepRad: number,
  rMid: number,
  maxHalfThick: number,
  intensity = 1.0
): void {
  const steps = 68;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing tail, 1 = leading blade edge
    // Spin direction is counter-clockwise (-angle), so trailing wake sits at +delta behind leadAngle
    const a = leadAngle + (1 - u) * sweepRad;
    const taper = Math.pow(u, 0.72) * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.62);
    const halfSpan = (0.35 + taper * maxHalfThick) * intensity;
    const rOuter = rMid + halfSpan;
    const rInner = Math.max(4, rMid - halfSpan * 0.85);

    for (let r = rInner; r <= rOuter; r += 0.38) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (px < 1 || px > 63 || py < 1 || py > 63) continue;

      const radFrac = (r - rInner) / Math.max(0.5, rOuter - rInner);
      let col: ColorRGBA;

      if (u > 0.72 && radFrac > 0.76) {
        col = WHIRLWIND_PAL.whiteCore;
      } else if (u > 0.52 && radFrac > 0.62) {
        col = radFrac > 0.82 ? WHIRLWIND_PAL.steelHi : WHIRLWIND_PAL.goldHi;
      } else if (u > 0.34 && radFrac > 0.42) {
        col = radFrac > 0.66 ? WHIRLWIND_PAL.amberLit : WHIRLWIND_PAL.orangeMid;
      } else if (radFrac > 0.22) {
        col = u > 0.22 ? WHIRLWIND_PAL.crimsonMid : WHIRLWIND_PAL.crimsonDark;
      } else {
        col = WHIRLWIND_PAL.crimsonDark;
      }

      g.blend(px, py, col);
    }
  }

  // Razor-sharp speed streaks & shock sparks shooting off the outer cutting edge
  for (let k = 0; k < 4; k++) {
    const offsetA = leadAngle + k * 0.34 + 0.08;
    const rStart = rMid + maxHalfThick * (0.72 - k * 0.08);
    const rEnd = Math.min(30.6, rStart + 2.4 - k * 0.35);
    const x0 = clampBp(cx + Math.cos(offsetA) * rStart);
    const y0 = clampBp(cy + Math.sin(offsetA) * rStart);
    const x1 = clampBp(cx + Math.cos(offsetA - 0.14) * rEnd);
    const y1 = clampBp(cy + Math.sin(offsetA - 0.14) * rEnd);
    g.line(x0, y0, x1, y1, k === 0 ? WHIRLWIND_PAL.whiteCore : k < 3 ? WHIRLWIND_PAL.goldHi : WHIRLWIND_PAL.orangeMid);
  }
}

const whirlwindCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Barbarian's Super: Whirlwind Cleave (6-Hex AoE Melee Swipe)
 * Synchronized frame-for-frame with barbarianSprites.ts super spin direction & timing.
 */
export function drawBarbarianWhirlwindBoardEffect(
  rawFrame: number,
  startDir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `whirl_${startDir}_${frame}`;
  const cached = whirlwindCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;

  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;

  if (frame === 0) {
    // Frame 0: Coiling crouch — red/amber pressure ring & 6 hex-direction spark ticks
    g.ring(cx, cy, 11.5, 11.5, 1.1, WHIRLWIND_PAL.crimsonMid, true);
    g.ring(cx, cy, 9.8, 9.8, 0.7, WHIRLWIND_PAL.amberLit, true);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.line(
        cx + Math.cos(a) * 13.5,
        cy + Math.sin(a) * 13.5,
        cx + Math.cos(a) * 16.5,
        cy + Math.sin(a) * 16.5,
        WHIRLWIND_PAL.emberGlow
      );
    }
  } else if (frame === 1) {
    // Frame 1: Backswing windup — coiled slash arc igniting outward
    const leadAngle = effRad + 0.55;
    drawSweepingCleaveWave(g, cx, cy, leadAngle, 1.35, 16.5, 2.2, 0.75);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.ellipse(cx + Math.cos(a) * 19.5, cy + Math.sin(a) * 19.5, 1.1, 1.1, WHIRLWIND_PAL.goldHi, true);
    }
  } else if (frame >= 2 && frame <= 8) {
    // Frames 2..8: Massive 360° multi-hex whirlwind slash sweeping across all 6 surrounding hexes
    const leadAngle = effRad - 0.72;
    const sweepProgress = (frame - 2) / 6; // 0..1
    const outerSweep = 2.05 + Math.sin(sweepProgress * Math.PI) * 1.15;
    const outerR = 23.2 + Math.sin(sweepProgress * Math.PI) * 1.6;
    const outerThick = 4.2 + Math.sin(sweepProgress * Math.PI) * 1.1;

    // Outer primary 6-hex massive crescent cleave wave
    drawSweepingCleaveWave(g, cx, cy, leadAngle, outerSweep, outerR, outerThick, 1.0);

    // Inner bridging shock-arc linking Barbarian's spinning greataxe to outer hex wave
    drawSweepingCleaveWave(g, cx, cy, leadAngle - 0.25, outerSweep * 0.78, 15.2, 2.0, 0.82);

    // Impact bursts where the leading edge slices through the 6 surrounding hex centers (r ≈ 19..24)
    for (let h = 0; h < 6; h++) {
      const hexAngle = (h * Math.PI) / 3;
      const diff = ((leadAngle - hexAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      if (Math.abs(diff) < 0.78) {
        const hx = cx + Math.cos(hexAngle) * 21.5;
        const hy = cy + Math.sin(hexAngle) * 21.5;
        g.ellipse(hx, hy, 2.1, 2.1, WHIRLWIND_PAL.whiteCore, true);
        g.ring(hx, hy, 3.2, 3.2, 0.75, WHIRLWIND_PAL.goldHi, true);
      }
    }

    // Trailing ember motes & dust flecks around the perimeter
    for (let m = 0; m < 6; m++) {
      const ma = leadAngle + 0.6 + m * 0.42;
      const mr = 25.5 + ((frame + m) % 3) * 1.4;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? WHIRLWIND_PAL.emberGlow : WHIRLWIND_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through blade taper as spin finishes (no post-spin shockwave rings)
    const leadAngle = effRad - 0.95;
    drawSweepingCleaveWave(g, cx, cy, leadAngle, 2.0, 24.4, 2.3, 0.72);
    for (let m = 0; m < 6; m++) {
      const ma = leadAngle + 0.35 + m * 0.45;
      const mr = 24.0 + (m % 2) * 1.8;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? WHIRLWIND_PAL.amberLit : WHIRLWIND_PAL.emberGlow
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing embers & dust trails after cleave settle (no shockwave ring or broken circle)
    const leadAngle = effRad - 0.95;
    for (let m = 0; m < 10; m++) {
      const a = leadAngle + 0.25 + m * 0.32;
      const r = 22.5 + (m % 3) * 2.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? WHIRLWIND_PAL.emberGlow : WHIRLWIND_PAL.dustLit,
        true
      );
    }
  } else {
    // Frame 11: Final fading embers & dust motes
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const r = 24 + (k % 3) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? WHIRLWIND_PAL.emberGlow : k % 3 === 1 ? WHIRLWIND_PAL.crimsonDark : WHIRLWIND_PAL.dustMid
      );
    }
  }

  const canvas = g.toCanvas();
  whirlwindCache.set(key, canvas);
  return canvas;
}

const SAWSTORM_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  roseHi: [254, 202, 202, 242] as ColorRGBA,
  redBright: [248, 113, 113, 234] as ColorRGBA,
  redMid: [239, 68, 68, 220] as ColorRGBA,
  crimsonMid: [185, 28, 28, 198] as ColorRGBA,
  crimsonDark: [127, 29, 29, 158] as ColorRGBA,
  sparkRed: [252, 165, 165, 215] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

/**
 * Draws one serrated red saw-blade arc in the same swept pixel-art style as Barbarian's whirlwind wave,
 * featuring crisp repeating sawtooth crests along the outer edge and crimson motion-blur wake.
 */
function drawSweepingSawBladeArm(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  leadAngle: number,
  sweepRad: number,
  rMid: number,
  maxHalfThick: number,
  teethCount: number,
  intensity = 1.0
): void {
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = trailing wake, 1 = leading tooth tip
    const a = leadAngle + (1 - u) * sweepRad;
    const taper = Math.pow(u, 0.68) * Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.68);

    // Sawtooth crest profile carved along the outer cutting rim
    const toothCycle = (u * teethCount) % 1;
    const sawToothAmp = u > 0.12 ? (0.85 + maxHalfThick * 0.52) * intensity * Math.min(1, u * 2.2) : 0;
    const toothLift =
      toothCycle < 0.72
        ? (toothCycle / 0.72) * sawToothAmp
        : ((1 - toothCycle) / 0.28) * sawToothAmp * 0.22;

    const halfSpan = (0.28 + taper * maxHalfThick) * intensity;
    const rOuter = rMid + halfSpan + toothLift;
    const rInner = Math.max(4, rMid - halfSpan * 0.78);

    for (let r = rInner; r <= rOuter; r += 0.36) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (px < 1 || px > 63 || py < 1 || py > 63) continue;

      const radFrac = (r - rInner) / Math.max(0.5, rOuter - rInner);
      const onToothCrest = toothCycle > 0.45 && toothCycle < 0.78 && radFrac > 0.66;
      let col: ColorRGBA;

      if ((u > 0.78 && radFrac > 0.74) || (onToothCrest && radFrac > 0.82)) {
        col = SAWSTORM_PAL.whiteCore;
      } else if ((u > 0.52 && radFrac > 0.62) || onToothCrest) {
        col = radFrac > 0.78 ? SAWSTORM_PAL.steelHi : SAWSTORM_PAL.roseHi;
      } else if (u > 0.32 && radFrac > 0.4) {
        col = radFrac > 0.64 ? SAWSTORM_PAL.redBright : SAWSTORM_PAL.redMid;
      } else if (radFrac > 0.2) {
        col = u > 0.2 ? SAWSTORM_PAL.crimsonMid : SAWSTORM_PAL.crimsonDark;
      } else {
        col = SAWSTORM_PAL.crimsonDark;
      }

      g.blend(px, py, col);
    }
  }

  // Razor-sharp red/steel speed streaks shooting off the leading saw teeth
  for (let k = 0; k < 2; k++) {
    const offsetA = leadAngle + k * 0.28 + 0.04;
    const rStart = rMid + maxHalfThick * (0.85 - k * 0.12);
    const rEnd = Math.min(30.6, rStart + 2.2 - k * 0.4);
    const x0 = clampBp(cx + Math.cos(offsetA) * rStart);
    const y0 = clampBp(cy + Math.sin(offsetA) * rStart);
    const x1 = clampBp(cx + Math.cos(offsetA - 0.16) * rEnd);
    const y1 = clampBp(cy + Math.sin(offsetA - 0.16) * rEnd);
    g.line(x0, y0, x1, y1, k === 0 ? SAWSTORM_PAL.whiteCore : SAWSTORM_PAL.roseHi);
  }
}

const sawstormCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of RZR's Super: Core Split Sawstorm (6-Hex AoE Multi-Blade Saw Cyclone)
 * Built in the same sweeping pixel-art style as Barbarian's Whirlwind Cleave, in red with
 * multiple spinning serrated saw blades instead of a single massive axe wave.
 */
export function drawRzrSawstormBoardEffect(
  rawFrame: number,
  startDir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `rzr_sawstorm_${startDir}_${frame}`;
  const cached = sawstormCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;

  const spinIdx0 = SPIN_DIR_ORDER.indexOf(startDir);
  const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
  const effDir = SPIN_DIR_ORDER[(spinIdx0 + stepMap[frame] + 8) % 8];
  const effRad = (DIRECTION_MAP[effDir].degrees * Math.PI) / 180;

  if (frame === 0) {
    // Frame 0: Core split charge — red/crimson pressure ring & 6 hex-direction spark ticks
    g.ring(cx, cy, 11.5, 11.5, 1.1, SAWSTORM_PAL.crimsonMid, true);
    g.ring(cx, cy, 9.8, 9.8, 0.7, SAWSTORM_PAL.redBright, true);
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.line(
        cx + Math.cos(a) * 13.5,
        cy + Math.sin(a) * 13.5,
        cx + Math.cos(a) * 16.5,
        cy + Math.sin(a) * 16.5,
        SAWSTORM_PAL.sparkRed
      );
    }
  } else if (frame === 1) {
    // Frame 1: 3 compact serrated red saw blades igniting outward
    const baseA = effRad + 0.45;
    for (let b = 0; b < 3; b++) {
      drawSweepingSawBladeArm(g, cx, cy, baseA + (b * Math.PI * 2) / 3, 0.85, 15.6, 1.45, 3, 0.78);
    }
    for (let h = 0; h < 6; h++) {
      const a = (h * Math.PI) / 3;
      g.ellipse(cx + Math.cos(a) * 19.5, cy + Math.sin(a) * 19.5, 1.05, 1.05, SAWSTORM_PAL.roseHi, true);
    }
  } else if (frame >= 2 && frame <= 8) {
    // Frames 2..8: Multi-blade red sawstorm sweeping across all 6 surrounding hexes
    const leadAngle = effRad - 0.65 - (frame - 2) * 0.24;
    const sweepProgress = (frame - 2) / 6;
    const pulse = Math.sin(sweepProgress * Math.PI);
    const outerR = 22.6 + pulse * 1.4;
    const outerThick = 2.15 + pulse * 0.65;
    const outerSweep = 0.88 + pulse * 0.2;

    // 4 outer Ring-1 spinning serrated red saw-blade arcs
    for (let b = 0; b < 4; b++) {
      const bladeLead = leadAngle + (b * Math.PI) / 2;
      drawSweepingSawBladeArm(g, cx, cy, bladeLead, outerSweep, outerR, outerThick, 4, 1.0);

      // Impact bursts where each blade's leading saw edge slices through any of the 6 hex centers
      for (let h = 0; h < 6; h++) {
        const hexAngle = (h * Math.PI) / 3;
        const diff = normalizeAngleDiff(bladeLead, hexAngle);
        if (Math.abs(diff) < 0.45) {
          const hx = cx + Math.cos(hexAngle) * 21.5;
          const hy = cy + Math.sin(hexAngle) * 21.5;
          g.ellipse(hx, hy, 1.85, 1.85, SAWSTORM_PAL.whiteCore, true);
          g.ring(hx, hy, 2.95, 2.95, 0.7, SAWSTORM_PAL.roseHi, true);
        }
      }
    }

    // 3 staggered inner red saw-blade arcs bridging RZR's split torso saw out to Ring 1
    for (let b = 0; b < 3; b++) {
      const innerLead = -leadAngle * 1.15 + (b * Math.PI * 2) / 3 + 0.35;
      drawSweepingSawBladeArm(g, cx, cy, innerLead, 0.92, 14.5, 1.45, 3, 0.86);
    }

    // Flying red spark motes & steel dust flecks around the perimeter
    for (let m = 0; m < 8; m++) {
      const ma = leadAngle + 0.3 + m * ((Math.PI * 2) / 8);
      const mr = 25.4 + ((frame + m) % 3) * 1.3;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SAWSTORM_PAL.sparkRed : SAWSTORM_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through saw-blade taper as hemispheres close back together
    const leadAngle = effRad - 1.1;
    for (let b = 0; b < 4; b++) {
      drawSweepingSawBladeArm(g, cx, cy, leadAngle + (b * Math.PI) / 2, 0.78, 24.0, 1.55, 3, 0.72);
    }
    for (let m = 0; m < 8; m++) {
      const ma = leadAngle + 0.25 + m * 0.78;
      const mr = 23.8 + (m % 2) * 1.8;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SAWSTORM_PAL.redBright : SAWSTORM_PAL.sparkRed
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing red saw sparks & metallic dust trails
    const leadAngle = effRad - 1.1;
    for (let m = 0; m < 10; m++) {
      const a = leadAngle + 0.2 + m * 0.62;
      const r = 22.2 + (m % 3) * 2.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? SAWSTORM_PAL.sparkRed : SAWSTORM_PAL.dustLit,
        true
      );
    }
  } else {
    // Frame 11: Final fading crimson embers & dust motes
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.2;
      const r = 24 + (k % 3) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? SAWSTORM_PAL.sparkRed : k % 3 === 1 ? SAWSTORM_PAL.crimsonDark : SAWSTORM_PAL.dustMid
      );
    }
  }

  const canvas = g.toCanvas();
  sawstormCache.set(key, canvas);
  return canvas;
}

let maskScratchCanvas: HTMLCanvasElement | null = null;

/**
 * Composites a board effect canvas with the caster's solid body silhouette punched out
 * (`destination-out`) so any aura/rings overlapping the caster's body appear cleanly behind it
 * without changing draw order against surrounding units.
 */
export function maskBoardEffectBehindBody(
  effectCanvas: HTMLCanvasElement,
  bodyMaskCanvas: HTMLCanvasElement,
  effDrawX: number,
  effDrawY: number,
  effDrawW: number,
  effDrawH: number,
  bodyDrawX: number,
  bodyDrawY: number,
  bodyDrawW: number,
  bodyDrawH: number
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(effDrawW));
  const h = Math.max(1, Math.round(effDrawH));
  if (!maskScratchCanvas) {
    maskScratchCanvas = document.createElement('canvas');
  }
  if (maskScratchCanvas.width !== w || maskScratchCanvas.height !== h) {
    maskScratchCanvas.width = w;
    maskScratchCanvas.height = h;
  }
  const sctx = maskScratchCanvas.getContext('2d');
  if (!sctx) return effectCanvas;

  sctx.clearRect(0, 0, w, h);
  sctx.globalCompositeOperation = 'source-over';
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(effectCanvas, 0, 0, w, h);

  sctx.globalCompositeOperation = 'destination-out';
  sctx.drawImage(
    bodyMaskCanvas,
    Math.round(bodyDrawX - effDrawX),
    Math.round(bodyDrawY - effDrawY),
    bodyDrawW,
    bodyDrawH
  );
  sctx.globalCompositeOperation = 'source-over';
  return maskScratchCanvas;
}

const SHADOW_SLASH_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  steelHi: [241, 245, 249, 238] as ColorRGBA,
  lavenderHi: [243, 232, 255, 242] as ColorRGBA,
  purpleBright: [192, 132, 252, 236] as ColorRGBA,
  purpleMid: [168, 85, 247, 224] as ColorRGBA,
  violetMid: [126, 34, 206, 200] as ColorRGBA,
  violetDark: [88, 28, 135, 160] as ColorRGBA,
  sparkPurple: [216, 180, 254, 220] as ColorRGBA,
  dustLit: [226, 232, 240, 175] as ColorRGBA,
  dustMid: [148, 163, 184, 130] as ColorRGBA,
};

/**
 * Draws one sweeping purple slash arm in the exact swept pixel-art style of Barbarian & RZR's
 * super cleave/saw waves: smooth aerodynamic taper, blazing white/lavender leading edge,
 * saturated violet/purple wake, and crisp speed streaks shooting off the leading tip.
 */
function drawSweepingPurpleSlashArm(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  ang: number,
  radius: number,
  spanRad: number,
  maxHalfThick: number,
  phase: number, // 0..1 lifecycle progression
  curveSign: 1 | -1,
  intensity = 1.0
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy * curveSign;
  const py = ux * curveSign;

  // Circle center offset so midpoint of the curved arm slices cleanly through (cx, cy)
  const ox = cx - px * radius;
  const oy = cy - py * radius;
  const centerTheta = Math.atan2(py, px);

  const startU =
    phase < 0.22
      ? 0.0
      : phase < 0.6
      ? (phase - 0.22) * 0.4
      : Math.min(0.68, 0.15 + (phase - 0.6) * 1.25);
  const endU = phase < 0.2 ? 0.45 + phase * 2.5 : 1.0;
  const alphaFade = phase > 0.72 ? Math.max(0.25, 1 - (phase - 0.72) * 2.4) : 1.0;

  const tint = (col: ColorRGBA): ColorRGBA => [
    col[0],
    col[1],
    col[2],
    Math.max(16, Math.min(255, Math.round(col[3] * alphaFade))),
  ];

  const steps = 68;
  for (let i = 0; i <= steps; i++) {
    const rawU = i / steps;
    if (rawU < startU || rawU > endU) continue;
    const u = (rawU - startU) / Math.max(0.1, endU - startU); // 0 = trailing tail, 1 = leading blade tip

    const sweepPos = (rawU - 0.5) * spanRad * curveSign;
    const theta = centerTheta + sweepPos;
    const rx = Math.cos(theta);
    const ry = Math.sin(theta);

    // Asymmetric crescent thickness: slender tail (u=0), wide belly (u=0.66), converging to a razor-sharp point at the leading edge (u=1)
    const peakU = 0.66;
    const taper =
      u < peakU
        ? Math.pow(u / peakU, 0.85)
        : Math.pow(Math.max(0, (1 - u) / (1 - peakU)), 1.25);
    const tipBase = 0.06 + 0.22 * Math.sin(u * Math.PI);
    const halfSpan = (tipBase + taper * maxHalfThick) * intensity;
    const rOuter = radius + halfSpan * 0.78;
    const rInner = radius - halfSpan * 1.05;

    for (let r = rInner; r <= rOuter; r += 0.32) {
      const x = ox + rx * r;
      const y = oy + ry * r;
      if (x < 1 || x > 63 || y < 1 || y > 63) continue;

      // Normalized cross-section: 0 = trailing outer tail, 1 = hot leading cutting rim
      const radFrac = 1 - (r - rInner) / Math.max(0.2, rOuter - rInner);
      let col: ColorRGBA;

      if (u > 0.68 && radFrac > 0.62) {
        col = SHADOW_SLASH_PAL.whiteCore;
      } else if (u > 0.5 && radFrac > 0.54) {
        col = radFrac > 0.78 ? SHADOW_SLASH_PAL.steelHi : SHADOW_SLASH_PAL.lavenderHi;
      } else if (u > 0.32 && radFrac > 0.38) {
        col = radFrac > 0.64 ? SHADOW_SLASH_PAL.purpleBright : SHADOW_SLASH_PAL.purpleMid;
      } else if (radFrac > 0.2) {
        col = u > 0.2 ? SHADOW_SLASH_PAL.violetMid : SHADOW_SLASH_PAL.violetDark;
      } else {
        col = SHADOW_SLASH_PAL.violetDark;
      }

      g.blend(x, y, tint(col));
    }
  }

  // Razor-sharp purple/white speed streaks trailing from the belly + extending the pointy tip
  if (phase >= 0.16 && phase <= 0.82) {
    const tipTheta = centerTheta + (endU - 0.5) * spanRad * curveSign;
    const tipTx = -Math.sin(tipTheta) * curveSign;
    const tipTy = Math.cos(tipTheta) * curveSign;
    const tipX0 = clampBp(ox + Math.cos(tipTheta) * radius);
    const tipY0 = clampBp(oy + Math.sin(tipTheta) * radius);
    g.line(
      tipX0,
      tipY0,
      clampBp(tipX0 + tipTx * 2.1),
      clampBp(tipY0 + tipTy * 2.1),
      tint(SHADOW_SLASH_PAL.whiteCore)
    );

    const streakCount = intensity > 0.8 ? 3 : 2;
    for (let k = 0; k < streakCount; k++) {
      const uPos = endU - 0.18 - k * 0.12;
      const sweepPos = (uPos - 0.5) * spanRad * curveSign;
      const th = centerTheta + sweepPos;
      const rStart = radius - maxHalfThick * (0.55 - k * 0.08);
      const rEnd = rStart - (2.1 - k * 0.35);
      const tx = -Math.sin(th) * curveSign;
      const ty = Math.cos(th) * curveSign;

      const x0 = clampBp(ox + Math.cos(th) * rStart);
      const y0 = clampBp(oy + Math.sin(th) * rStart);
      const x1 = clampBp(ox + Math.cos(th) * rEnd - tx * 1.4);
      const y1 = clampBp(oy + Math.sin(th) * rEnd - ty * 1.4);
      g.line(
        x0,
        y0,
        x1,
        y1,
        tint(k === 0 ? SHADOW_SLASH_PAL.whiteCore : k === 1 ? SHADOW_SLASH_PAL.lavenderHi : SHADOW_SLASH_PAL.purpleBright)
      );
    }
  }
}

const shadowSlashCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Shadow Assassin's Super: Huge Purple X-Slash Wave.
 * Built in the exact swept pixel-art style of Barbarian's Whirlwind and RZR's Sawstorm,
 * keeping the single-target intersecting X form and vibrant purple/lavender/white palette.
 */
export function drawAssassinShadowSlashBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `shadow_x_wave_v5_${dir}_${frame}`;
  const cached = shadowSlashCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  // Two crisp intersecting diagonal slash arcs forming the X through (cx, cy)
  const ang1 = dirRad + 0.72;
  const ang2 = dirRad - 0.72;

  if (frame === 4) {
    // Wind-up coil ring & spark ticks on target hex (mirrors Barbarian/RZR initiation style)
    g.ring(cx, cy, 9.8, 9.8, 0.95, SHADOW_SLASH_PAL.violetMid, true);
    g.ring(cx, cy, 8.2, 8.2, 0.65, SHADOW_SLASH_PAL.purpleBright, true);
    for (let k = 0; k < 4; k++) {
      const a = dirRad + 0.72 + (k * Math.PI) / 2;
      g.line(
        cx + Math.cos(a) * 11.2,
        cy + Math.sin(a) * 11.2,
        cx + Math.cos(a) * 14.5,
        cy + Math.sin(a) * 14.5,
        SHADOW_SLASH_PAL.sparkPurple
      );
    }
  } else if (frame === 5) {
    // Frame 5: First purple slash ignites diagonally
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 34.0, 0.95, 2.1, 0.14, 1, 0.85);
    g.ellipse(cx, cy, 1.3, 1.3, SHADOW_SLASH_PAL.lavenderHi, true);
  } else if (frame === 6) {
    // Frame 6: Beat 1 — First huge swept purple X arm + Beat 2 ignition
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 35.0, 1.24, 3.2, 0.36, 1, 1.0);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 34.0, 0.95, 1.9, 0.14, -1, 0.85);
    g.ellipse(cx, cy, 2.2, 2.2, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 3.4, 3.4, 0.8, SHADOW_SLASH_PAL.lavenderHi, true);
  } else if (frame === 7) {
    // Frame 7: Beat 2 — Counter-slash completes the blazing purple X wave + impact burst!
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 35.5, 1.28, 3.0, 0.5, 1, 0.95);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 35.5, 1.28, 3.3, 0.38, -1, 1.0);
    g.ellipse(cx, cy, 2.6, 2.6, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 4.2, 4.2, 0.9, SHADOW_SLASH_PAL.lavenderHi, true);
    g.ring(cx, cy, 5.8, 5.8, 0.65, SHADOW_SLASH_PAL.purpleBright, true);
  } else if (frame === 8) {
    // Frame 8: Peak X-Slash Wave Hold with perimeter spark motes
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 36.0, 1.26, 2.7, 0.64, 1, 0.92);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 36.0, 1.26, 2.9, 0.56, -1, 0.95);
    g.ellipse(cx, cy, 1.9, 1.9, SHADOW_SLASH_PAL.whiteCore, true);
    g.ring(cx, cy, 3.5, 3.5, 0.75, SHADOW_SLASH_PAL.purpleBright, true);
    for (let m = 0; m < 6; m++) {
      const ma = dirRad + m * (Math.PI / 3) + 0.3;
      const mr = 21.5 + (m % 2) * 2.2;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SHADOW_SLASH_PAL.sparkPurple : SHADOW_SLASH_PAL.dustLit
      );
    }
  } else if (frame === 9) {
    // Frame 9: Clean follow-through purple X blade taper
    drawSweepingPurpleSlashArm(g, cx, cy, ang1, 36.5, 1.22, 2.0, 0.78, 1, 0.75);
    drawSweepingPurpleSlashArm(g, cx, cy, ang2, 36.5, 1.22, 2.1, 0.72, -1, 0.78);
    for (let m = 0; m < 8; m++) {
      const ma = dirRad + m * (Math.PI / 4) + 0.2;
      const mr = 18.5 + (m % 3) * 2.4;
      g.blend(
        clampBp(cx + Math.cos(ma) * mr),
        clampBp(cy + Math.sin(ma) * mr),
        m % 2 === 0 ? SHADOW_SLASH_PAL.purpleBright : SHADOW_SLASH_PAL.sparkPurple
      );
    }
  } else if (frame === 10) {
    // Frame 10: Dispersing purple sparks & metallic dust motes along the X diagonals
    for (let m = 0; m < 10; m++) {
      const armA = m % 2 === 0 ? ang1 : ang2;
      const sign = m < 5 ? 1 : -1;
      const a = armA + (m - 4.5) * 0.14;
      const r = 10 + (m % 5) * 3.1;
      g.ellipse(
        clampBp(cx + Math.cos(a) * r * sign),
        clampBp(cy + Math.sin(a) * r * sign),
        m % 3 === 0 ? 1.0 : 0.7,
        m % 3 === 0 ? 1.0 : 0.7,
        m % 2 === 0 ? SHADOW_SLASH_PAL.sparkPurple : SHADOW_SLASH_PAL.dustLit,
        true
      );
    }
  } else if (frame === 11) {
    // Frame 11: Final fading violet embers & dust motes
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.25;
      const r = 16 + (k % 3) * 3.0;
      g.blend(
        clampBp(cx + Math.cos(a) * r),
        clampBp(cy + Math.sin(a) * r),
        k % 3 === 0 ? SHADOW_SLASH_PAL.sparkPurple : k % 3 === 1 ? SHADOW_SLASH_PAL.violetDark : SHADOW_SLASH_PAL.dustMid
      );
    }
  }

  const canvas = g.toCanvas();
  shadowSlashCache.set(key, canvas);
  return canvas;
}

const EXE_CYBER_SLASH_PAL = {
  whiteCore: [255, 255, 255, 250] as ColorRGBA,
  cyanIce: [224, 255, 255, 244] as ColorRGBA,
  cyanBright: [103, 232, 249, 238] as ColorRGBA,
  tealBright: [45, 212, 191, 232] as ColorRGBA,
  tealMid: [20, 184, 166, 214] as ColorRGBA,
  tealDeep: [13, 148, 136, 188] as ColorRGBA,
  tealDark: [17, 94, 89, 152] as ColorRGBA,
  sparkTeal: [153, 246, 228, 224] as ColorRGBA,
  glitchCyan: [34, 211, 238, 232] as ColorRGBA,
  dustLit: [207, 250, 254, 175] as ColorRGBA,
};

const EXE_BSOD_PAL = {
  outline: [10, 20, 46, 248] as ColorRGBA,
  bezel: [147, 197, 253, 248] as ColorRGBA,
  blueMain: [0, 120, 215, 246] as ColorRGBA,
  blueStripe: [0, 102, 192, 246] as ColorRGBA,
  whiteText: [255, 255, 255, 255] as ColorRGBA,
  whiteSub: [219, 234, 254, 240] as ColorRGBA,
  crackWhite: [240, 253, 250, 255] as ColorRGBA,
  crackCyan: [45, 212, 191, 245] as ColorRGBA,
};

function drawBsodHalfPanel(
  g: ScaledPixelGrid,
  centerX: number,
  centerY: number,
  halfMode: 'full' | 'left' | 'right',
  rotRad: number,
  scaleFactor: number,
  alphaMul: number,
  crackGlow: boolean
): void {
  const s = g.scale;
  const halfW = 9.0 * scaleFactor;
  const halfH = 7.0 * scaleFactor;
  const cosR = Math.cos(-rotRad);
  const sinR = Math.sin(-rotRad);

  const pxMin = Math.max(0, Math.floor((centerX - 13) * s));
  const pxMax = Math.min(g.grid.w - 1, Math.ceil((centerX + 13) * s));
  const pyMin = Math.max(0, Math.floor((centerY - 11) * s));
  const pyMax = Math.min(g.grid.h - 1, Math.ceil((centerY + 11) * s));

  // Jagged center fracture line down the middle of the screen
  const splitAt = (ly: number): number =>
    ly * 0.14 + (Math.round(ly * 1.15) % 2 === 0 ? 0.45 : -0.45);

  const withAlpha = (c: ColorRGBA): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(12, Math.min(255, Math.round(c[3] * alphaMul))),
  ];

  for (let py = pyMin; py <= pyMax; py++) {
    const by = (py + 0.5) / s;
    for (let px = pxMin; px <= pxMax; px++) {
      const bx = (px + 0.5) / s;
      const dx = bx - centerX;
      const dy = by - centerY;
      // Inverse transform into local panel space [-9..+9, -7..+7]
      const lx = (dx * cosR - dy * sinR) / scaleFactor;
      const ly = (dx * sinR + dy * cosR) / scaleFactor;

      if (Math.abs(lx) > 9.0 || Math.abs(ly) > 7.0) continue;

      const seamX = splitAt(ly / scaleFactor) * scaleFactor;
      const rawLx = lx * scaleFactor;
      if (halfMode === 'left' && rawLx > seamX) continue;
      if (halfMode === 'right' && rawLx <= seamX) continue;

      // Normalized back to unscaled [-9..+9, -7..+7] for crisp internal features
      const onSplitEdge =
        halfMode === 'full'
          ? crackGlow && Math.abs(rawLx - seamX) < 0.62
          : Math.abs(rawLx - seamX) < 0.72;

      const onOuterOutline = Math.abs(lx) > 8.2 || Math.abs(ly) > 6.2;
      const onBezel = !onOuterOutline && (Math.abs(lx) > 7.45 || Math.abs(ly) > 5.45);

      let col: ColorRGBA;
      if (onSplitEdge && crackGlow) {
        col = Math.abs(rawLx - seamX) < 0.32 ? EXE_BSOD_PAL.crackWhite : EXE_BSOD_PAL.crackCyan;
      } else if (onOuterOutline) {
        col = EXE_BSOD_PAL.outline;
      } else if (onBezel) {
        col = EXE_BSOD_PAL.bezel;
      } else {
        // Check iconic sideways sad face :( inside screen:
        // Eyes `:` on left (lx: -5.2..-3.4, ly: -3.7..-1.9 and +0.1..+1.9)
        const inTopEye = lx >= -5.2 && lx <= -3.3 && ly >= -3.8 && ly <= -1.9;
        const inBotEye = lx >= -5.2 && lx <= -3.3 && ly >= 0.1 && ly <= 2.0;

        // Sad frown `(` on right (curving left toward `:` with top/bottom tips pointing right)
        const normY = (ly + 0.9) / 3.1;
        const frownCenterX = 1.2 + normY * normY * 2.8;
        const inFrown = ly >= -4.0 && ly <= 2.2 && Math.abs(lx - frownCenterX) < 0.85;

        // Mini QR block + crash text lines underneath `:(`
        const inMiniQr = lx >= -6.2 && lx <= -4.4 && ly >= 3.3 && ly <= 4.8;
        const inErrLine1 =
          ly >= 3.35 &&
          ly <= 3.9 &&
          lx >= -3.1 &&
          lx <= 5.8 &&
          !(lx > 0.1 && lx < 0.9) &&
          !(lx > 3.2 && lx < 3.9);
        const inErrLine2 =
          ly >= 4.3 &&
          ly <= 4.8 &&
          lx >= -3.1 &&
          lx <= 3.6 &&
          !(lx > -0.4 && lx < 0.3);

        if (inTopEye || inBotEye || inFrown) {
          col = EXE_BSOD_PAL.whiteText;
        } else if (inMiniQr || inErrLine1 || inErrLine2) {
          col = EXE_BSOD_PAL.whiteSub;
        } else {
          col = Math.floor(ly * 2.2) % 2 === 0 ? EXE_BSOD_PAL.blueMain : EXE_BSOD_PAL.blueStripe;
        }
      }

      if (halfW > 0 && halfH > 0) {
        g.grid.set(px, py, withAlpha(col));
      }
    }
  }
}

const exeCyberSlashCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..9) of .exe's Super: Blue Screen of Death (BSOD) Crash.
 * Once .exe appears from its portal (frame 4), a classic BSOD showing the iconic
 * sideways sad face `:(` locks over the target unit, cracks under .exe's strike (frame 6),
 * and breaks cleanly in half across frames 7–9 to reveal the damaged unit after the Super ends.
 */
export function drawExeCyberSlashBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const frame = ((rawFrame % 10) + 10) % 10;
  const key = `exe_bsod_v2_${dir}_${frame}`;
  const cached = exeCyberSlashCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 30.5;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;

  // Small crisp cybernetic glitch bars/pixels fluttering around the BSOD perimeter
  const drawSmallGlitchesAroundBsod = (
    spreadX: number,
    spreadY: number,
    phase: number,
    includeBlue = true
  ): void => {
    const spots: Array<[number, number, number, number, ColorRGBA]> = [
      [-10.8 - spreadX, -5.6 - spreadY * 0.4, 1.5, 0.55, EXE_CYBER_SLASH_PAL.cyanBright],
      [-9.8 - spreadX, -2.2, 0.8, 0.55, EXE_CYBER_SLASH_PAL.glitchCyan],
      [-11.2 - spreadX, 2.8 + spreadY * 0.3, 1.6, 0.5, EXE_CYBER_SLASH_PAL.sparkTeal],
      [-8.4 - spreadX * 0.5, -8.3 - spreadY, 1.3, 0.5, EXE_CYBER_SLASH_PAL.cyanIce],
      [9.6 + spreadX, -4.8 - spreadY * 0.3, 1.4, 0.55, EXE_CYBER_SLASH_PAL.sparkTeal],
      [9.4 + spreadX, 0.9, 1.7, 0.5, EXE_CYBER_SLASH_PAL.cyanBright],
      [9.9 + spreadX, 4.9 + spreadY * 0.4, 1.1, 0.55, EXE_CYBER_SLASH_PAL.glitchCyan],
      [5.8 + spreadX * 0.5, 7.9 + spreadY, 1.5, 0.5, EXE_CYBER_SLASH_PAL.cyanIce],
      [-4.2 - spreadX * 0.4, 8.1 + spreadY, 1.1, 0.5, includeBlue ? EXE_BSOD_PAL.blueMain : EXE_CYBER_SLASH_PAL.tealBright],
      [2.6 + spreadX * 0.3, -8.2 - spreadY, 1.2, 0.5, includeBlue ? EXE_BSOD_PAL.bezel : EXE_CYBER_SLASH_PAL.sparkTeal],
    ];
    for (let i = 0; i < spots.length; i++) {
      if ((i + phase) % 4 === 3) continue;
      const [ox, oy, w, h, col] = spots[i];
      const jitterX = ((i + phase) % 3 - 1) * 0.35;
      const gx = clampBp(cx + ox + jitterX);
      const gy = clampBp(cy + oy);
      g.rect(gx, gy, w, h, col);
      if (i % 2 === 0) {
        g.set(clampBp(gx - 0.55), gy + 0.3, EXE_CYBER_SLASH_PAL.cyanIce);
      }
    }
  };

  if (frame === 3) {
    // Frame 3: Exit portal opens — faint cyber glitch boot corners appear on target tile
    g.line(cx - 8.5, cy - 6.5, cx - 5.5, cy - 6.5, EXE_CYBER_SLASH_PAL.cyanBright);
    g.line(cx - 8.5, cy - 6.5, cx - 8.5, cy - 3.5, EXE_CYBER_SLASH_PAL.cyanBright);
    g.line(cx + 5.5, cy - 6.5, cx + 8.5, cy - 6.5, EXE_CYBER_SLASH_PAL.cyanBright);
    g.line(cx + 8.5, cy - 6.5, cx + 8.5, cy - 3.5, EXE_CYBER_SLASH_PAL.cyanBright);
    g.line(cx - 8.5, cy + 6.5, cx - 5.5, cy + 6.5, EXE_CYBER_SLASH_PAL.tealBright);
    g.line(cx - 8.5, cy + 3.5, cx - 8.5, cy + 6.5, EXE_CYBER_SLASH_PAL.tealBright);
    g.line(cx + 5.5, cy + 6.5, cx + 8.5, cy + 6.5, EXE_CYBER_SLASH_PAL.tealBright);
    g.line(cx + 8.5, cy + 3.5, cx + 8.5, cy + 6.5, EXE_CYBER_SLASH_PAL.tealBright);
    drawSmallGlitchesAroundBsod(0, 0, 3, false);
  } else if (frame === 4) {
    // Frame 4: .exe appears! Blue Screen of Death pops open showing the iconic :(
    drawBsodHalfPanel(g, cx, cy, 'full', 0, 0.94, 0.96, false);
    drawSmallGlitchesAroundBsod(0.2, 0.2, 4);
  } else if (frame === 5) {
    // Frame 5: BSOD holds full solid :( screen over target with crisp micro-glitches around edges
    drawBsodHalfPanel(g, cx, cy, 'full', 0, 1.0, 1.0, false);
    drawSmallGlitchesAroundBsod(0.5, 0.3, 5);
  } else if (frame === 6) {
    // Frame 6: .exe slashes the BSOD — bright cyan fracture splits down the center seam!
    drawBsodHalfPanel(g, cx, cy, 'full', 0, 1.0, 1.0, true);
    const ux = Math.cos(dirRad + 0.65);
    const uy = Math.sin(dirRad + 0.65);
    g.line(cx - ux * 10.5, cy - uy * 10.5, cx + ux * 10.5, cy + uy * 10.5, EXE_BSOD_PAL.crackWhite);
    g.line(
      cx - ux * 9.5 + 0.6,
      cy - uy * 9.5 - 0.6,
      cx + ux * 9.5 + 0.6,
      cy + uy * 9.5 - 0.6,
      EXE_BSOD_PAL.crackCyan
    );
    drawSmallGlitchesAroundBsod(0.8, 0.5, 6);
  } else if (frame === 7) {
    // Frame 7: BSOD breaks cleanly in half! Both halves separate to peek the damaged unit
    drawBsodHalfPanel(g, cx - 2.6, cy + 0.4, 'left', -0.15, 1.0, 0.96, true);
    drawBsodHalfPanel(g, cx + 2.6, cy - 0.3, 'right', 0.15, 1.0, 0.96, true);
    for (let m = 0; m < 6; m++) {
      const sy = cy - 5.5 + m * 2.1;
      const sx = cx + (m % 2 === 0 ? -0.9 : 0.9);
      g.rect(sx, sy, 0.75, 0.75, m % 2 === 0 ? EXE_BSOD_PAL.crackWhite : EXE_BSOD_PAL.blueMain);
    }
    drawSmallGlitchesAroundBsod(2.2, 0.8, 7);
  } else if (frame === 8) {
    // Frame 8 (after Super ends!): Halves break wide apart, clearly revealing the damaged unit!
    drawBsodHalfPanel(g, cx - 5.5, cy + 1.0, 'left', -0.27, 0.96, 0.82, true);
    drawBsodHalfPanel(g, cx + 5.5, cy - 0.6, 'right', 0.27, 0.96, 0.82, true);
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI * 2 + 0.4;
      const r = 6.2 + (m % 3) * 2.2;
      const bx = clampBp(cx + Math.cos(a) * r);
      const by = clampBp(cy + Math.sin(a) * r * 0.75);
      g.rect(
        bx,
        by,
        0.95,
        0.65,
        m % 2 === 0 ? EXE_BSOD_PAL.blueMain : EXE_BSOD_PAL.crackCyan
      );
    }
    drawSmallGlitchesAroundBsod(4.6, 1.1, 8);
  } else if (frame === 9) {
    // Frame 9: Broken BSOD halves drift outward and dissolve, leaving the damaged unit visible
    drawBsodHalfPanel(g, cx - 7.8, cy + 1.5, 'left', -0.36, 0.9, 0.38, false);
    drawBsodHalfPanel(g, cx + 7.8, cy - 0.9, 'right', 0.36, 0.9, 0.38, false);
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI * 2 + 0.15;
      const r = 8.4 + (m % 3) * 2.0;
      const bx = clampBp(cx + Math.cos(a) * r);
      const by = clampBp(cy + Math.sin(a) * r * 0.75);
      g.rect(
        bx,
        by,
        0.8,
        0.55,
        m % 2 === 0 ? EXE_CYBER_SLASH_PAL.sparkTeal : EXE_BSOD_PAL.blueStripe
      );
    }
    drawSmallGlitchesAroundBsod(6.2, 1.4, 9);
  }

  const canvas = g.toCanvas();
  exeCyberSlashCache.set(key, canvas);
  return canvas;
}

function drawFireImpactBurst(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  radius: number,
  intensity = 1.0
): void {
  const r = radius * intensity;
  if (r < 0.7) return;

  g.ellipse(cx, cy, r * 1.15, r * 0.92, FIREBALL_PAL.crimsonDark, true);
  g.ellipse(cx, cy, r * 0.92, r * 0.78, FIREBALL_PAL.crimsonFlame, true);
  g.ellipse(cx, cy - r * 0.08, r * 0.74, r * 0.66, FIREBALL_PAL.orangeMid, true);
  g.ellipse(cx, cy - r * 0.14, r * 0.52, r * 0.48, FIREBALL_PAL.amberLit, true);
  if (intensity > 0.55) {
    g.ellipse(cx, cy - r * 0.18, r * 0.34, r * 0.34, FIREBALL_PAL.goldBright, true);
  }
  if (intensity > 0.78) {
    g.ellipse(cx, cy - r * 0.2, r * 0.2, r * 0.2, FIREBALL_PAL.whiteCore, true);
  }
}

function drawFireCascadeStream(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tailT: number,
  headT: number,
  baseWidth: number,
  seed: number,
  intensity = 1.0
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const px = -dy / dist;
  const py = dx / dist;
  const steps = 28;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = tailT + (headT - tailT) * u;
    if (t < 0 || t > 1.08) continue;

    // Gentle flame undulation along stream path
    const wave = Math.sin(t * Math.PI * 2.5 + seed) * (0.9 * (1 - u * 0.35));
    const sx = clampBp(x0 + dx * t + px * wave);
    const sy = clampBp(y0 + dy * t + py * wave - Math.sin(u * Math.PI) * 0.8);

    const taper = Math.pow(u, 0.65) * (0.55 + Math.sin(u * Math.PI * 0.85) * 0.6);
    const rad = Math.max(0.45, baseWidth * taper * intensity);

    g.ellipse(sx, sy, rad * 1.15, rad * 0.95, FIREBALL_PAL.crimsonFlame, true);
    g.ellipse(sx, sy - 0.15, rad * 0.82, rad * 0.72, FIREBALL_PAL.orangeMid, true);
    if (u > 0.38) {
      g.ellipse(sx, sy - 0.22, rad * 0.54, rad * 0.48, FIREBALL_PAL.amberLit, true);
    }
    if (u > 0.72 && intensity > 0.65) {
      g.ellipse(sx, sy - 0.25, rad * 0.32, rad * 0.32, u > 0.88 ? FIREBALL_PAL.whiteCore : FIREBALL_PAL.goldBright, true);
    }
  }
}

function drawPixelFirePlume(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  scale: number,
  phaseSeed: number,
  alphaScale = 1.0
): void {
  if (scale <= 0.12) return;

  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(20, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  // Ground scorch ember pool inside the hex
  g.ellipse(
    clampBp(hx),
    clampBp(hy + 1.1),
    clampBp(4.8 * scale, 0.5, 10),
    clampBp(2.5 * scale, 0.5, 6),
    tint(FIREBALL_PAL.crimsonDark, 0.82),
    true
  );
  g.ellipse(
    clampBp(hx),
    clampBp(hy + 0.6),
    clampBp(3.6 * scale, 0.4, 8),
    clampBp(1.9 * scale, 0.4, 5),
    tint(FIREBALL_PAL.redOrange, 0.9),
    true
  );

  // 3 leaping flame tongues inside the hex footprint
  const tongues = [
    { ox: -2.0 * scale, height: 4.8 * scale, w: 1.55 * scale, p: phaseSeed + 0.4 },
    { ox: 0.1 * scale, height: 6.4 * scale, w: 2.05 * scale, p: phaseSeed + 1.9 },
    { ox: 2.1 * scale, height: 4.5 * scale, w: 1.5 * scale, p: phaseSeed + 3.5 },
  ];

  for (let ti = 0; ti < tongues.length; ti++) {
    const tg = tongues[ti];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = base, 1 = sharp tip
      const sway = Math.sin(t * Math.PI * 1.4 + tg.p) * (0.75 * scale * t);
      const px = clampBp(hx + tg.ox * (1 - t * 0.25) + sway);
      const py = clampBp(hy + 0.9 - t * tg.height);
      const r = Math.max(0.42, tg.w * (1 - Math.pow(t, 1.15) * 0.82));

      const outerCol = t > 0.72 ? FIREBALL_PAL.orangeMid : FIREBALL_PAL.crimsonFlame;
      g.ellipse(px, py, r, r * 0.88, tint(outerCol), true);

      if (t < 0.82) {
        g.ellipse(px, py + 0.12, r * 0.72, r * 0.66, tint(FIREBALL_PAL.orangeBright), true);
      }
      if (t < 0.62 && ti === 1) {
        g.ellipse(px, py + 0.2, r * 0.48, r * 0.45, tint(FIREBALL_PAL.amberLit), true);
      }
    }
  }

  // Hot glowing heart at center of the hex fire
  if (scale >= 0.45) {
    g.ellipse(
      clampBp(hx),
      clampBp(hy - 0.3 * scale),
      1.65 * scale,
      1.45 * scale,
      tint(FIREBALL_PAL.goldBright),
      true
    );
  }
  if (scale >= 0.75) {
    g.ellipse(
      clampBp(hx),
      clampBp(hy - 0.1 * scale),
      0.88 * scale,
      0.88 * scale,
      tint(FIREBALL_PAL.whiteCore),
      true
    );
  }

  // Rising spark motes above tips
  for (let s = 0; s < 2; s++) {
    const sx = clampBp(hx + Math.sin(phaseSeed * 2.1 + s * 2.4) * 3.1 * scale);
    const sy = clampBp(hy - (4.8 + s * 1.6) * scale - ((Math.round(phaseSeed) + s) % 2) * 0.9);
    g.blend(sx, sy, tint(s === 0 ? FIREBALL_PAL.goldBright : FIREBALL_PAL.orangeBright));
  }
}

const fireballSpreadCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of the Mage's basic-attack Fireball Cascade board effect centered on the target hex.
 * - Tier 1: Fireball slams target hex and cascades into the next 2 adjacent hexes behind the target.
 * - Tier 2: Fireball slams target hex and cascades into the 4 adjacent hexes behind/flanking the target.
 */
export function drawFireballSpreadBoardEffect(
  rawFrame: number,
  travelDir: Direction8 = 'SE',
  tier: 1 | 2 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `fire_spread_t${tier}_${travelDir}_${frame}`;
  const cached = fireballSpreadCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const uxIn = Math.cos(travelRad);
  const uyIn = Math.sin(travelRad);

  const spreadCoords = getFireballSpreadHexes({ q: 0, r: 0 }, travelDir, tier);
  const targets = spreadCoords.map((h, idx) => {
    const pt = hexToPixel(h, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      ux,
      uy,
      isPrimaryRear: idx < 2,
    };
  });

  if (frame === 0) {
    // Frame 0: Firebolt impact streak from incoming direction + blinding impact flare on target hex
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const sx = clampBp(cx - uxIn * (7.5 - t * 6.5));
      const sy = clampBp(cy - uyIn * (7.5 - t * 6.5));
      g.ellipse(sx, sy, 0.8 + t * 1.1, 0.8 + t * 1.1, t > 0.6 ? FIREBALL_PAL.amberLit : FIREBALL_PAL.orangeMid, true);
    }
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 5.8 : 5.0, 1.0);
    // Initial directional flame licks aiming toward each spread hex
    for (const t of targets) {
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.05, 0.28, 1.4, t.idx * 1.3, 0.85);
    }
  } else if (frame === 1) {
    // Frame 1: Target detonation + forked fire streams surging outward
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 7.2 : 6.4, 1.0);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.56 : 0.44;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.08, reach, tier === 2 ? 1.85 : 1.7, t.idx * 1.6 + 0.5, 1.0);
    }
  } else if (frame === 2) {
    // Frame 2: Target blaze subsides as fire tongues surge deep into the spread hexes
    drawFireImpactBurst(g, cx, cy, tier === 2 ? 5.4 : 4.8, 0.85);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.88 : 0.74;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.16, reach, tier === 2 ? 2.0 : 1.9, t.idx * 1.7 + 1.1, 1.0);
    }
  } else if (frame === 3) {
    // Frame 3: Fire streams strike the spread hex centers!
    drawFireImpactBurst(g, cx, cy, 3.8, 0.68);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 1.02 : 0.94;
      drawFireCascadeStream(g, cx, cy, t.hx, t.hy, 0.34, reach, 1.8, t.idx * 1.9 + 1.7, 0.95);
      drawFireImpactBurst(g, t.hx, t.hy, t.isPrimaryRear ? 4.4 : 3.6, 0.95);
    }
  } else if (frame >= 4 && frame <= 8) {
    // Frames 4..8: Full multi-hex flame plumes blazing across target spread hexes
    const centerEmberScale = Math.max(0, 0.55 - (frame - 4) * 0.11);
    if (centerEmberScale > 0.1) {
      drawFireImpactBurst(g, cx, cy, 3.0, centerEmberScale);
    }
    const plumeScaleMap = [1.02, 1.18, 1.12, 0.98, 0.82];
    const pScale = plumeScaleMap[frame - 4];

    for (const t of targets) {
      // Brief fading ember bridge back to target hex on frame 4..5
      if (frame <= 5) {
        drawFireCascadeStream(
          g,
          cx,
          cy,
          t.hx,
          t.hy,
          0.35 + (frame - 4) * 0.25,
          0.95,
          1.15,
          t.idx * 1.4 + frame,
          frame === 4 ? 0.65 : 0.42
        );
      }
      drawPixelFirePlume(g, t.hx, t.hy, pScale, frame * 1.25 + t.idx * 1.7, 1.0);
    }
  } else if (frame === 9) {
    // Frame 9: Flames simmer down into bright orange cinders
    for (const t of targets) {
      drawPixelFirePlume(g, t.hx, t.hy, 0.58, frame * 1.1 + t.idx * 1.8, 0.88);
    }
    for (let k = 0; k < 4; k++) {
      const a = travelRad + (k - 1.5) * 0.7;
      g.blend(clampBp(cx + Math.cos(a) * 3.0), clampBp(cy + Math.sin(a) * 3.0), FIREBALL_PAL.crimsonFlame);
    }
  } else if (frame === 10) {
    // Frame 10: Glowing coals & soft ash wisps across the burned hexes
    for (const t of targets) {
      drawPixelFirePlume(g, t.hx, t.hy, 0.36, frame * 1.3 + t.idx * 2.1, 0.68);
      g.blend(clampBp(t.hx - 1.2), clampBp(t.hy - 3.6), FIREBALL_PAL.ashLit);
      g.blend(clampBp(t.hx + 1.4), clampBp(t.hy - 4.4), FIREBALL_PAL.ashDark);
    }
  } else {
    // Frame 11: Final fading sparks & ash motes
    for (const t of targets) {
      g.blend(clampBp(t.hx - 1.0), clampBp(t.hy - 1.2), FIREBALL_PAL.redOrange);
      g.blend(clampBp(t.hx + 1.2), clampBp(t.hy - 2.6), FIREBALL_PAL.amberLit);
      g.blend(clampBp(t.hx + 0.2), clampBp(t.hy - 4.2), FIREBALL_PAL.ashDark);
    }
  }

  const canvas = g.toCanvas();
  fireballSpreadCache.set(key, canvas);
  return canvas;
}

function drawTaperedCrystalSpike(
  g: ScaledPixelGrid,
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  halfBaseW: number,
  alphaScale = 1.0,
  flashWhite = false
): void {
  const steps = Math.max(8, Math.round(Math.hypot(tipX - baseX, tipY - baseY) * 2.2));
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(18, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = baseX + (tipX - baseX) * t;
    const cy = baseY + (tipY - baseY) * t;
    const w = Math.max(0.28, halfBaseW * (1 - Math.pow(t, 0.92)));
    const subSteps = Math.max(2, Math.ceil(w * 4));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1; // -1 = left lit facet, +1 = right shadow facet
      const px = clampBp(cx + u * w);
      const py = clampBp(cy);
      let col: ColorRGBA;
      if (flashWhite) {
        col = u < 0.2 ? GLACIER_PAL.whiteCore : GLACIER_PAL.frostBright;
      } else if (u < -0.45 || t > 0.85) {
        col = GLACIER_PAL.whiteCore;
      } else if (u < 0.05) {
        col = t > 0.5 ? GLACIER_PAL.iceHi : GLACIER_PAL.frostBright;
      } else if (u < 0.52) {
        col = GLACIER_PAL.azureMid;
      } else {
        col = GLACIER_PAL.deepBlue;
      }
      g.blend(px, py, tint(col));
    }
  }
}

/**
 * Draws a true pointy-topped hexagonal color pulse / tint inside a hex without circular shockwaves.
 */
function drawHexColorPulse(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  hexRadBp: number,
  fillCol: ColorRGBA,
  borderCol?: ColorRGBA
): void {
  const apothem = hexRadBp * (Math.sqrt(3) / 2);
  const x0 = Math.max(1, Math.floor(hx - apothem - 1));
  const x1 = Math.min(63, Math.ceil(hx + apothem + 1));
  const y0 = Math.max(1, Math.floor(hy - hexRadBp - 1));
  const y1 = Math.min(63, Math.ceil(hy + hexRadBp + 1));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.abs(x - hx);
      const dy = Math.abs(y - hy);
      const n1 = dx / apothem;
      const n2 = (dx * 0.5 + dy * (Math.sqrt(3) / 2)) / apothem;
      const distNorm = Math.max(n1, n2);
      if (distNorm <= 1.0) {
        if (borderCol && distNorm >= 0.86) {
          g.blend(x, y, borderCol);
        } else {
          g.blend(x, y, fillCol);
        }
      }
    }
  }
}

/**
 * Paints a unified 7-hex zone where the entire inside is a single solid color
 * (zero interior borders or seams) and outlines appear strictly along the outside
 * edges of the outer perimeter hexes.
 */
function drawZoneHexUnionFloor(
  g: ScaledPixelGrid,
  centerPoint: { x: number; y: number },
  adjPoints: Array<{ hx: number; hy: number }>,
  fillCol: ColorRGBA,
  borderCol?: ColorRGBA,
  hexRadBp = 12.1
): void {
  const allPts = [
    { x: centerPoint.x, y: centerPoint.y },
    ...adjPoints.map((a) => ({ x: a.hx, y: a.hy })),
  ];
  const apothem = hexRadBp * (Math.sqrt(3) / 2);
  const probeDist = 1.45;
  const probeOffsets: Array<[number, number]> = [
    [probeDist, 0],
    [-probeDist, 0],
    [probeDist * 0.5, probeDist * 0.866],
    [-probeDist * 0.5, probeDist * 0.866],
    [probeDist * 0.5, -probeDist * 0.866],
    [-probeDist * 0.5, -probeDist * 0.866],
  ];

  const isInsideUnion = (px: number, py: number): boolean => {
    for (let i = 0; i < allPts.length; i++) {
      const dx = Math.abs(px - allPts[i].x);
      const dy = Math.abs(py - allPts[i].y);
      const distNorm = Math.max(dx / apothem, (dx * 0.5 + dy * (Math.sqrt(3) / 2)) / apothem);
      if (distNorm <= 1.0) return true;
    }
    return false;
  };

  for (let y = 1; y <= 63; y++) {
    for (let x = 1; x <= 63; x++) {
      if (!isInsideUnion(x, y)) continue;
      let isOuterEdge = false;
      if (borderCol) {
        for (let p = 0; p < probeOffsets.length; p++) {
          if (!isInsideUnion(x + probeOffsets[p][0], y + probeOffsets[p][1])) {
            isOuterEdge = true;
            break;
          }
        }
      }
      g.blend(x, y, isOuterEdge && borderCol ? borderCol : fillCol);
    }
  }
}

function drawPixelGlacierMonolith(
  g: ScaledPixelGrid,
  cx: number,
  baseY: number,
  scale: number,
  alphaScale = 1.0,
  flashWhite = false,
  slantLean = 0
): void {
  if (scale <= 0.1 || alphaScale <= 0.05) return;
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(20, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const halfBaseW = 6.2 * scale;
  const peakH = 16.5 * scale;
  const leanShift = (t: number) => slantLean * t * peakH;
  const maxBpY = g.grid.h / g.scale - 0.8;

  // Main craggy faceted body tilting along slantLean (jagged tapered keel below baseY + towering spire above)
  const minT = -0.32;
  const rows = 40;
  for (let i = 0; i <= rows; i++) {
    const t = minT + (i / rows) * (1 - minT); // -0.32 (jagged bottom tip) .. 0 (waist) .. 1 (summit)
    const rowCx = cx + leanShift(t);
    const py = baseY - t * peakH;
    if (py < 1.2 || py > maxBpY) continue;

    let taper: number;
    if (t < 0) {
      // Jagged downward-tapering iceberg keel (no flat bottom)
      const k = Math.abs(t) / Math.abs(minT); // 0 at waist -> 1 at bottom point
      taper = Math.max(0.06, 1.0 - Math.pow(k, 0.88) * 0.94);
    } else if (t < 0.28) {
      taper = 1.0 - t * 0.18;
    } else if (t < 0.68) {
      taper = 0.95 - (t - 0.28) * 1.15;
    } else {
      taper = Math.max(0.06, 0.49 - (t - 0.68) * 1.38);
    }

    const halfW = halfBaseW * taper;
    const cols = Math.max(2, Math.ceil(halfW * 3.4));

    for (let j = 0; j <= cols; j++) {
      const u = (j / cols) * 2 - 1;
      const px = Math.max(0.8, Math.min(g.grid.w / g.scale - 0.8, rowCx + u * halfW));
      let col: ColorRGBA;

      const seam = Math.abs(u - (t - 0.45) * 0.75) < 0.11;
      if (flashWhite) {
        col = u < 0.25 || seam ? GLACIER_PAL.whiteCore : GLACIER_PAL.iceHi;
      } else if (t < 0) {
        // Shaded jagged underside crystal facets
        if (u < -0.58 || seam) col = GLACIER_PAL.iceHi;
        else if (u < -0.05) col = GLACIER_PAL.cyanMid;
        else if (u < 0.45) col = GLACIER_PAL.cobaltIce;
        else col = GLACIER_PAL.deepBlue;
      } else if (u < -0.62 || t > 0.88 || seam) {
        col = GLACIER_PAL.whiteCore;
      } else if (u < -0.15) {
        col = t > 0.45 ? GLACIER_PAL.iceHi : GLACIER_PAL.frostBright;
      } else if (u < 0.35) {
        col = t > 0.35 ? GLACIER_PAL.cyanMid : GLACIER_PAL.azureMid;
      } else if (u < 0.72) {
        col = GLACIER_PAL.cobaltIce;
      } else {
        col = GLACIER_PAL.deepBlue;
      }

      g.blend(px, py, tint(col));
    }
  }

  // Secondary jagged flanking ice shoulders tilted identically along the fall axis
  drawTaperedCrystalSpike(
    g,
    cx - 3.6 * scale,
    baseY - 0.4 * scale,
    cx - 5.2 * scale + leanShift(0.64),
    baseY - 10.6 * scale,
    2.05 * scale,
    alphaScale,
    flashWhite
  );
  drawTaperedCrystalSpike(
    g,
    cx + 3.5 * scale,
    baseY - 0.3 * scale,
    cx + 5.1 * scale + leanShift(0.57),
    baseY - 9.4 * scale,
    1.95 * scale,
    alphaScale,
    flashWhite
  );

  // Asymmetric jagged underside ice fangs hanging below the glacier waist
  drawTaperedCrystalSpike(
    g,
    cx - 3.3 * scale,
    baseY - 0.6 * scale,
    cx - 3.8 * scale + leanShift(-0.2),
    Math.min(maxBpY, baseY + 3.8 * scale),
    1.55 * scale,
    alphaScale,
    flashWhite
  );
  drawTaperedCrystalSpike(
    g,
    cx + 3.1 * scale,
    baseY - 0.6 * scale,
    cx + 3.4 * scale + leanShift(-0.18),
    Math.min(maxBpY, baseY + 3.1 * scale),
    1.4 * scale,
    alphaScale,
    flashWhite
  );
}

/**
 * Draws sharp faceted ice spike protrusions strictly along the OUTER perimeter edges of each adjacent hex
 * (skipping all interior edges between the center hex and neighboring Ring-1 hexes).
 */
function drawHexEdgeIceSpikes(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  centerAngleToTarget: number,
  growFrac: number,
  alphaScale = 1.0,
  flashWhite = false
): void {
  if (growFrac <= 0.08 || alphaScale <= 0.05) return;

  // Only the 3 outward-facing edges of each Ring-1 hex (zero spikes in between hexes)
  const edgeRadius = 9.0;
  for (let e = 0; e < 6; e++) {
    const edgeAngle = (e * Math.PI) / 3;
    const diffFromOutward = Math.abs(normalizeAngleDiff(edgeAngle, centerAngleToTarget));
    if (diffFromOutward > Math.PI / 3 + 0.15) continue;

    const ex = clampBp(hx + Math.cos(edgeAngle) * edgeRadius, 2.2, 61.8);
    const ey = clampBp(hy + Math.sin(edgeAngle) * (edgeRadius * 0.94), 2.5, 61.5);

    const maxLen = (5.4 + (e % 2) * 0.9) * growFrac;
    const rawTipX = ex + Math.cos(edgeAngle) * (1.2 * growFrac);
    const rawTipY = ey - maxLen + Math.sin(edgeAngle) * (0.9 * growFrac);
    const tipX = clampBp(rawTipX, 2.0, 62.0);
    const tipY = clampBp(rawTipY, 2.0, 61.5);

    drawTaperedCrystalSpike(g, ex, ey, tipX, tipY, 1.32, alphaScale, flashWhite);

    // Secondary jagged shard offset cleanly along the same outer edge
    const tangentOffset = 0.22 * (diffFromOutward < 0.2 ? 1 : Math.sign(normalizeAngleDiff(edgeAngle, centerAngleToTarget)));
    const sideAngle = edgeAngle + tangentOffset;
    if (Math.abs(normalizeAngleDiff(sideAngle, centerAngleToTarget)) <= Math.PI / 2 - 0.1) {
      const sx = clampBp(hx + Math.cos(sideAngle) * (edgeRadius - 0.2), 2.2, 61.8);
      const sy = clampBp(hy + Math.sin(sideAngle) * (edgeRadius * 0.94), 2.5, 61.5);
      const sTipX = clampBp(sx + Math.cos(sideAngle) * (0.8 * growFrac), 2.0, 62.0);
      const sTipY = clampBp(sy - maxLen * 0.62, 2.0, 61.5);
      drawTaperedCrystalSpike(g, sx, sy, sTipX, sTipY, 0.85, alphaScale * 0.92, flashWhite);
    }
  }
}

/**
 * Renders the sustained Frozen Zone look: clean icy hex color change across all 7 hexes
 * plus sharp ice spike protrusions staying on the outer perimeter edges.
 */
function paintFrozenZoneHexFloor(
  g: ScaledPixelGrid,
  centerPoint: { x: number; y: number },
  adjPoints: Array<{ hx: number; hy: number; angle: number }>,
  pulseTick: number,
  spikeGrow = 0.92,
  alphaScale = 1.0
): void {
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(15, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const edgePulse = 0.88 + 0.12 * Math.sin(pulseTick * 0.8);
  drawZoneHexUnionFloor(
    g,
    centerPoint,
    adjPoints,
    tint(GLACIER_PAL.frostFloor, 1.04),
    tint(GLACIER_PAL.frostEdge, 0.92 * edgePulse)
  );

  for (const a of adjPoints) {
    drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, spikeGrow, alphaScale, false);
  }
}

const frozenZoneCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Tier 3 persistent 7-hex Frozen Zone (outer-edge ice spikes + hex color change for 4s).
 */
export function drawFrozenZoneBoardEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = frozenZoneCache.get(frame);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const adjPoints = HEX_DIRECTIONS.map((offset) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      angle: Math.atan2(uy, ux),
    };
  });

  paintFrozenZoneHexFloor(g, { x: cx, y: cy }, adjPoints, frame, 0.92, 1.0);

  const canvas = g.toCanvas();
  frozenZoneCache.set(frame, canvas);
  return canvas;
}

const glacierImpactCache = new Map<string, HTMLCanvasElement>();

const fallingGlacierCache = new Map<number, HTMLCanvasElement>();

/**
 * Pixel-identical falling slanted glacier monolith with upward frost trails (40x48 blueprint -> 125x150px)
 * used on tactical boards so the glacier can plunge in from high sky coordinates above the hex ring.
 */
export function drawFallingGlacierSprite(travelDir: Direction8 = 'SE'): HTMLCanvasElement {
  const dirRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const dirCos = Math.cos(dirRad);
  const fallSide = Math.abs(dirCos) > 0.25 ? Math.sign(dirCos) : 1;

  const cached = fallingGlacierCache.get(fallSide);
  if (cached) return cached;

  const bpW = 40;
  const bpH = 48;
  const w = Math.round(BOARD_EFFECT_SIZE * (bpW / BOARD_EFFECT_BLUEPRINT)); // 125
  const h = Math.round(BOARD_EFFECT_SIZE * (bpH / BOARD_EFFECT_BLUEPRINT)); // 150
  const g = new ScaledPixelGrid(w, h, bpW);

  const baseX = 20 + fallSide * 2.5;
  const baseY = 40;

  // Crisp upward icy speed streaks trailing behind the descending glacier
  for (let k = -2; k <= 2; k++) {
    const ox = k * 2.3;
    const streakLen = 14 - Math.abs(k) * 2.5;
    g.line(
      Math.max(1, Math.min(bpW - 2, baseX + ox - fallSide * 7.8)),
      Math.max(1, baseY - 12 - streakLen),
      Math.max(1, Math.min(bpW - 2, baseX + ox - fallSide * 1.0)),
      Math.min(bpH - 2, baseY - 4),
      Math.abs(k) <= 1 ? GLACIER_PAL.frostBright : GLACIER_PAL.mist
    );
  }

  drawPixelGlacierMonolith(g, baseX, baseY, 1.05, 1.0, false, -0.32 * fallSide);

  const canvas = g.toCanvas();
  fallingGlacierCache.set(fallSide, canvas);
  return canvas;
}

/**
 * Renders 1 frame (0..11) of the Mage's Super: Glacial Nova centered on the target spot.
 * Mage floats with circling ice shards during frames 0..3 (casting delay),
 * then a large slanted glacier falls from high above (frames 4..5), lands (frame 6),
 * immediately breaks upon landing (frame 7), and leaves outer-edge ice spikes + hex color change.
 */
export function drawGlacierImpactBoardEffect(
  rawFrame: number,
  tier: 1 | 3 = 1,
  travelDir: Direction8 = 'SE',
  includeFallingMonolith = true
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `glacier_v7_t${tier}_${travelDir}_${includeFallingMonolith ? 1 : 0}_${frame}`;
  const cached = glacierImpactCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const dirCos = Math.cos(dirRad);
  const fallSide = Math.abs(dirCos) > 0.25 ? Math.sign(dirCos) : 1;

  const adjPoints = HEX_DIRECTIONS.map((offset, idx) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: cx + ux * HEX_BP_DIST,
      hy: cy + uy * HEX_BP_DIST,
      angle: Math.atan2(uy, ux),
    };
  });

  if (frame <= 1) {
    // Frames 0..1: Mage lifts off & begins floating (casting delay — target zone remains clear before glacier forms)
  } else if (frame <= 3) {
    // Frames 2..3: Mage floats high with circling ice shards while frost lock-on builds on target hex (no glacier yet)
    const charge = (frame - 1) / 2; // 0.5, 1.0
    drawHexColorPulse(
      g,
      cx,
      cy,
      10.8,
      [14, 165, 233, Math.round(28 + charge * 44)],
      [186, 230, 253, Math.round(75 + charge * 95)]
    );
    if (frame === 3) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + frame * 0.6;
        g.blend(cx + Math.cos(a) * 3.8, cy + Math.sin(a) * 2.6, GLACIER_PAL.whiteCore);
      }
    }
  } else if (frame === 4) {
    // Frame 4: High-altitude slanted entry from very top sky edge toward target hex
    drawHexColorPulse(g, cx, cy, 11.0, [56, 189, 248, 82], [224, 242, 254, 185]);
    if (includeFallingMonolith) {
      const highX = cx - fallSide * 9.5;
      const highY = cy - 19.5;
      for (let k = -2; k <= 2; k++) {
        const ox = k * 2.1;
        g.line(
          clampBp(highX + ox - fallSide * 4.5),
          clampBp(highY - 9.5),
          clampBp(highX + ox + fallSide * 1.4),
          clampBp(highY + 1.5),
          GLACIER_PAL.mist
        );
      }
      drawPixelGlacierMonolith(g, highX, highY, 0.96, 0.96, false, -0.35 * fallSide);
    }
  } else if (frame === 5) {
    // Frame 5: Slanted plummet rushing downward onto target hex
    drawHexColorPulse(g, cx, cy, 11.2, [56, 189, 248, 115], [224, 242, 254, 225]);
    if (includeFallingMonolith) {
      const dropX = cx - fallSide * 4.6;
      const dropY = cy - 9.5;
      for (let k = -2; k <= 2; k++) {
        const ox = k * 2.2;
        g.line(
          clampBp(dropX + ox - fallSide * 5.2),
          clampBp(dropY - 8.5),
          clampBp(dropX + ox + fallSide * 1.8),
          clampBp(dropY + 2.8),
          GLACIER_PAL.frostBright
        );
      }
      drawPixelGlacierMonolith(g, dropX, dropY, 1.04, 1.0, false, -0.28 * fallSide);
    }
  } else if (frame === 6) {
    // Frame 6: Big glacier slams on target spot -> bright hex slam flash
    drawHexColorPulse(g, cx, cy, 11.3, [186, 230, 253, 195], [255, 255, 255, 245]);
    drawPixelGlacierMonolith(g, cx, cy - 1.2, 1.1, 1.0, true, -0.1 * fallSide);
  } else if (frame === 7) {
    // Frame 7: Big glacier IMMEDIATELY breaks into scattered shards as solid icy hex zone spreads outward
    drawZoneHexUnionFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      [56, 189, 248, 128],
      [224, 242, 254, 218]
    );
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + 0.25;
      const sx = cx + Math.cos(ang) * (4.2 + (k % 2) * 2.4);
      const sy = cy - 2.6 + Math.sin(ang) * 2.6 - (k % 3) * 1.6;
      drawTaperedCrystalSpike(
        g,
        sx,
        sy + 2.0,
        sx + Math.cos(ang) * 1.5,
        sy - 1.6,
        0.95,
        0.85,
        k % 2 === 0
      );
    }
    for (const a of adjPoints) {
      drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, 0.48, 0.95, true);
    }
  } else if (frame === 8) {
    // Frame 8: Broken glacier cleared; solid 7-hex zone glows cyan while outer-edge spikes surge upward
    drawZoneHexUnionFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      [56, 189, 248, 118],
      [224, 242, 254, 210]
    );
    for (const a of adjPoints) {
      drawHexEdgeIceSpikes(g, a.hx, a.hy, a.angle, 0.96, 1.0, true);
    }
  } else if (frame === 9) {
    // Frame 9: Outer-edge ice spikes + clean icy hex color change peak/hold
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      2,
      1.02,
      1.0
    );
  } else if (frame === 10) {
    // Frame 10: Tier 1 begins fading cleanly; Tier 3 stays locked in Frozen Zone
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      4,
      tier === 3 ? 0.92 : 0.62,
      tier === 3 ? 1.0 : 0.66
    );
  } else {
    // Frame 11: Tier 1 final fade; Tier 3 sustains seamlessly into 4s Frozen Zone
    paintFrozenZoneHexFloor(
      g,
      { x: cx, y: cy },
      adjPoints,
      6,
      tier === 3 ? 0.92 : 0.28,
      tier === 3 ? 1.0 : 0.3
    );
  }

  const canvas = g.toCanvas();
  glacierImpactCache.set(key, canvas);
  return canvas;
}

const AIR_ARROW_PAL = {
  whitePure: [255, 255, 255, 255] as ColorRGBA,
  whiteShade: [232, 240, 248, 244] as ColorRGBA,
  windSoft: [238, 245, 252, 165] as ColorRGBA,
  windFaint: [226, 236, 248, 95] as ColorRGBA,
};

function drawThin1PxLine(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: ColorRGBA,
  useBlend = false
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    if (ix0 >= 2 && ix0 <= g.grid.w - 3 && iy0 >= 2 && iy0 <= g.grid.h - 3) {
      if (useBlend) g.grid.blend(ix0, iy0, col);
      else g.grid.set(ix0, iy0, col);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ix0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawThickTaperedLine(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfW0: number,
  halfW1: number,
  col: ColorRGBA,
  edgeCol?: ColorRGBA,
  useBlend = false,
  roundCaps = false,
  visited?: Set<number>
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.15) return;
  const ux = dx / len;
  const uy = dy / len;
  const maxW = Math.max(halfW0, halfW1) + 1.5;
  const minX = Math.max(2, Math.floor(Math.min(x0, x1) - maxW));
  const maxX = Math.min(g.grid.w - 3, Math.ceil(Math.max(x0, x1) + maxW));
  const minY = Math.max(2, Math.floor(Math.min(y0, y1) - maxW));
  const maxY = Math.min(g.grid.h - 3, Math.ceil(Math.max(y0, y1) + maxW));
  const gw = g.grid.w;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const rx = px - x0;
      const ry = py - y0;
      const proj = rx * ux + ry * uy;
      if (roundCaps) {
        const clamped = Math.max(0, Math.min(len, proj));
        const t = clamped / len;
        const hw = halfW0 + (halfW1 - halfW0) * t;
        const ex = rx - ux * clamped;
        const ey = ry - uy * clamped;
        const dist = Math.hypot(ex, ey);
        if (dist <= hw) {
          if (visited) {
            const key = py * gw + px;
            if (visited.has(key)) continue;
            visited.add(key);
          }
          const perp = -rx * uy + ry * ux;
          const c = edgeCol && perp > hw - 0.55 && hw >= 0.95 ? edgeCol : col;
          if (useBlend) g.grid.blend(px, py, c);
          else g.grid.set(px, py, c);
        }
      } else {
        if (proj < -0.35 || proj > len + 0.35) continue;
        const t = Math.max(0, Math.min(1, proj / len));
        const perp = -rx * uy + ry * ux;
        const hw = halfW0 + (halfW1 - halfW0) * t;
        if (Math.abs(perp) <= hw) {
          if (visited) {
            const key = py * gw + px;
            if (visited.has(key)) continue;
            visited.add(key);
          }
          const c = edgeCol && perp > hw - 0.55 && hw >= 1.1 ? edgeCol : col;
          if (useBlend) g.grid.blend(px, py, c);
          else g.grid.set(px, py, c);
        }
      }
    }
  }
}

interface AirTrailOpts {
  /** Half-width in native 200x200 pixels at tail (x0, y0); <= 0.5 draws razor-thin 1px line */
  spineHalfW0?: number;
  /** Half-width in native 200x200 pixels at head (x1, y1); <= 0.5 draws razor-thin 1px line */
  spineHalfW1?: number;
  /** Rotating wind half-width in native 200x200 pixels at trailing end (u = 0) */
  windHalfW0?: number;
  /** Rotating wind half-width in native 200x200 pixels near bottom of arrowhead (u = 1) */
  windHalfW1?: number;
  /** Normalized start position (0..1) along trail where rotating helical wind begins (keeps bow tip clean) */
  windStartT?: number;
  /** Helix radius in blueprint units at trailing end (u = 0) */
  windRadTail?: number;
  /** Helix radius in blueprint units near bottom of arrowhead (u = 1) */
  windRadHead?: number;
  /** Use alpha blending for the center spine (e.g. fading residual streak) */
  blendSpine?: boolean;
  /** Optional callback to render the arrowhead/shaft cleanly between the back wind pass and front wind pass */
  onDrawBeforeFrontWind?: () => void;
}

/**
 * Draws a pure white air-piercing trail with a bold thicker straight streak spine
 * and a rotating helical wind ribbon that is thicker near the bottom of the arrowhead
 * (x1, y1) and gradually thins out toward the trailing end of the streak (x0, y0).
 */
function drawAirPiercingTrail(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  frame: number,
  seed: number,
  intensity = 1.0,
  opts: AirTrailOpts = {}
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1.2) {
    opts.onDrawBeforeFrontWind?.();
    return;
  }
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  const spineHalfW0 = opts.spineHalfW0 ?? 1.05;
  const spineHalfW1 = opts.spineHalfW1 ?? 1.95;
  const windHalfW0 = opts.windHalfW0 ?? 0.25;
  const windHalfW1 = opts.windHalfW1 ?? 2.05;
  const windStartT = opts.windStartT ?? 0;
  const windRadTail = opts.windRadTail ?? 0.82;
  const windRadHead = opts.windRadHead ?? 2.52;
  const blendSpine = opts.blendSpine ?? false;

  const tint = (c: ColorRGBA, alphaMult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(14, Math.min(255, Math.round(c[3] * intensity * alphaMult))),
  ];

  const sc = g.scale;
  const segs = Math.max(20, Math.min(58, Math.round(dist * 1.85)));
  const spanT = Math.max(0.01, 1 - windStartT);
  const windDist = dist * spanT;
  // Open, dynamic helical pitch so wraps read clearly without clumping
  const turns = Math.max(1.25, windDist / 11.4);
  const spinAngle = frame * 1.18;

  const bpMaxX = Math.max(2, g.grid.w / g.scale - 1.2);
  const bpMaxY = Math.max(2, g.grid.h / g.scale - 1.2);
  const clampGridX = (v: number) => Math.max(1.2, Math.min(bpMaxX, v));
  const clampGridY = (v: number) => Math.max(1.2, Math.min(bpMaxY, v));

  const pts: Array<{ x: number; y: number; depth: number; alphaEnv: number; hw: number }> = [];
  if (windStartT < 0.96) {
    const windSegs = Math.max(16, Math.round(segs * spanT));
    for (let s = 0; s <= windSegs; s++) {
      const u = s / windSegs; // 0 = trailing end of streak, 1 = right beneath bottom of arrowhead
      const t = windStartT + u * spanT;
      // Smooth fade/ramp at trailing start so wind feathers off cleanly
      const leadIn = Math.min(1, u / 0.24);
      // Slight tuck right at the arrowhead collar (u -> 1) so the thick band hugs beneath the barbs
      const headPinch = u > 0.89 ? 1 - ((u - 0.89) / 0.11) * 0.28 : 1;
      const radCurve = Math.pow(u, 0.76);
      const rad = (windRadTail + (windRadHead - windRadTail) * radCurve) * (0.45 + 0.55 * leadIn) * headPinch;
      // Bold thick band right beneath the arrowhead bottom (u=1), gradually thinning to razor-thin 1px at tail (u=0)
      const widthCurve = Math.pow(u, 1.55);
      const hw = windHalfW0 + (windHalfW1 - windHalfW0) * widthCurve;
      const phi = t * turns * Math.PI * 2 - spinAngle + seed;
      const lat = Math.sin(phi) * rad;
      const depth = Math.cos(phi);
      pts.push({
        x: clampGridX(x0 + dx * t + px * lat),
        y: clampGridY(y0 + dy * t + py * lat),
        depth,
        alphaEnv: leadIn,
        hw,
      });
    }
  }

  const drawRibbonSeg = (
    a: { x: number; y: number; hw: number },
    b: { x: number; y: number; hw: number },
    col: ColorRGBA,
    edgeCol: ColorRGBA | undefined,
    useBlend: boolean,
    visited?: Set<number>
  ): void => {
    if (Math.max(a.hw, b.hw) <= 0.56) {
      drawThin1PxLine(g, a.x * sc, a.y * sc, b.x * sc, b.y * sc, col, useBlend);
    } else {
      drawThickTaperedLine(
        g,
        a.x * sc,
        a.y * sc,
        b.x * sc,
        b.y * sc,
        a.hw,
        b.hw,
        col,
        edgeCol,
        useBlend,
        true,
        visited
      );
    }
  };

  // 1. Back pass of tapered rotating wind ribbon (passing BEHIND the arrow streak)
  // Draw from arrowhead (thickest/brightest) toward tail with visited pixel mask so translucent joints never double-blend
  const backShade: ColorRGBA = [208, 222, 240, 235];
  const backVisited = new Set<number>();
  for (let s = pts.length - 2; s >= 0; s--) {
    const p0 = pts[s];
    const p1 = pts[s + 1];
    const avgDepth = (p0.depth + p1.depth) * 0.5;
    const avgEnv = (p0.alphaEnv + p1.alphaEnv) * 0.5;
    if (avgDepth < 0 && avgEnv > 0.08) {
      const avgU = (s + 0.5) / Math.max(1, pts.length - 1);
      const backAlpha = (0.34 + avgU * 0.36 + Math.max(0, 1 + avgDepth) * 0.12) * avgEnv;
      drawRibbonSeg(p0, p1, tint(backShade, backAlpha), undefined, true, backVisited);
    }
  }

  // 2. Bold straight pure white center arrow streak spine
  if (spineHalfW0 <= 0.5 && spineHalfW1 <= 0.5) {
    drawThin1PxLine(
      g,
      clampGridX(x0) * sc,
      clampGridY(y0) * sc,
      clampGridX(x1) * sc,
      clampGridY(y1) * sc,
      tint(AIR_ARROW_PAL.whitePure, 0.92),
      blendSpine
    );
  } else {
    drawThickTaperedLine(
      g,
      clampGridX(x0) * sc,
      clampGridY(y0) * sc,
      clampGridX(x1) * sc,
      clampGridY(y1) * sc,
      spineHalfW0,
      spineHalfW1,
      tint(AIR_ARROW_PAL.whitePure, 0.99),
      tint(AIR_ARROW_PAL.whiteShade, 0.94),
      blendSpine
    );
  }

  // Optional arrowhead drawn before the front wrap so the rotating wind coils cleanly right below the barbs
  opts.onDrawBeforeFrontWind?.();

  // 3. Front pass of tapered rotating wind ribbon (wrapping IN FRONT of the arrow streak)
  const frontEdgeSep: ColorRGBA = [196, 214, 236, 245];
  const frontVisited = new Set<number>();
  for (let s = pts.length - 2; s >= 0; s--) {
    const p0 = pts[s];
    const p1 = pts[s + 1];
    const avgDepth = (p0.depth + p1.depth) * 0.5;
    const avgEnv = (p0.alphaEnv + p1.alphaEnv) * 0.5;
    if (avgDepth >= 0 && avgEnv > 0.08) {
      const avgU = (s + 0.5) / Math.max(1, pts.length - 1);
      const frontAlpha = (0.58 + avgU * 0.36 + avgDepth * 0.12) * avgEnv;
      const isThickFront = Math.max(p0.hw, p1.hw) >= 0.92;
      const useSolid = intensity >= 0.82 && isThickFront && avgEnv >= 0.95;
      if (isThickFront) {
        drawRibbonSeg(
          p0,
          p1,
          tint(AIR_ARROW_PAL.whitePure, useSolid ? 1.0 : Math.min(1, frontAlpha)),
          tint(frontEdgeSep, useSolid ? 0.95 : Math.min(0.92, frontAlpha * 0.9)),
          !useSolid,
          frontVisited
        );
      } else {
        drawRibbonSeg(p0, p1, tint(AIR_ARROW_PAL.whitePure, Math.min(1, frontAlpha)), undefined, true, frontVisited);
      }
    }
  }
}

/**
 * Draws a bold, thick pure white air-piercing arrowhead + seamless shaft (no arrow tail/fletching),
 * designed to merge directly into the straight pure-white arrow streak.
 */
function drawPureWhiteAirArrow(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  ang: number,
  len = 10.8,
  alphaScale = 1.0
): void {
  const s = g.scale;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const halfLen = len * 0.5;
  const tipA = halfLen;
  const headBaseA = tipA - 4.45; // Large, broad solid white arrowhead
  const nockA = -halfLen;

  const tint = (c: ColorRGBA): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(24, Math.min(255, Math.round(c[3] * alphaScale))),
  ];

  const pad = halfLen + 3.0;
  const pxMin = Math.max(0, Math.floor((cx - pad) * s));
  const pxMax = Math.min(g.grid.w - 1, Math.ceil((cx + pad) * s));
  const pyMin = Math.max(0, Math.floor((cy - pad) * s));
  const pyMax = Math.min(g.grid.h - 1, Math.ceil((cy + pad) * s));

  for (let py = pyMin; py <= pyMax; py++) {
    const by = (py + 0.5) / s;
    for (let px = pxMin; px <= pxMax; px++) {
      const bx = (px + 0.5) / s;
      const dx = bx - cx;
      const dy = by - cy;
      // Project onto arrow-local axes: `along` (+tip, -nock) and `perp` (+right, -left)
      const along = dx * ux + dy * uy;
      const perp = -dx * uy + dy * ux;
      const ap = Math.abs(perp);

      let col: ColorRGBA | null = null;

      // 1. LARGE 100% SOLID PURE WHITE spearhead & swept barbs
      if (along >= headBaseA - 0.85 && along <= tipA + 0.3) {
        if (along >= headBaseA && along <= tipA) {
          const tHead = Math.max(0, Math.min(1, (tipA - along) / (tipA - headBaseA)));
          const innerW = tHead * 2.15;
          if (ap <= innerW) {
            col = AIR_ARROW_PAL.whitePure;
          }
        } else if (along >= headBaseA - 0.85 && along < headBaseA) {
          const barbT = (headBaseA - along) / 0.85;
          const outerBarb = 2.15 - barbT * 0.32;
          const innerNotch = 0.68 + barbT * 0.96;
          if (ap >= innerNotch && ap <= outerBarb) {
            col = AIR_ARROW_PAL.whitePure;
          }
        }
      }

      // 2. Bold, thick straight pure white shaft flowing seamlessly into the streak (no feathered tail)
      if (!col && along >= nockA && along <= headBaseA) {
        if (ap <= 0.68) {
          col = perp > 0.42 ? AIR_ARROW_PAL.whiteShade : AIR_ARROW_PAL.whitePure;
        }
      }

      if (col) {
        g.grid.set(px, py, tint(col));
      }
    }
  }
}

const lightningArrowCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of Archer's Super: Pure White Air-Piercing Arrow Volley Board Effect.
 * Clean fanning arrow sightlines during charge (no web-like wind cluster), tailless solid white
 * arrowheads launching straight off the bow, and a rotating helical wind ribbon that is thick
 * right beneath the arrowhead base and gradually thins down toward the trailing end of the streak.
 */
export function drawArcherLightningArrowsBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE',
  spreadTier: 1 | 3 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `archer_air_arrows_v12_${spreadTier}_${dir}_${frame}`;
  const cached = lightningArrowCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const ux = Math.cos(dirRad);
  const uy = Math.sin(dirRad);

  // Bow launch point inside the 64x64 blueprint (23.5 bp units behind canvas center)
  const bowX = cx - ux * 23.5;
  const bowY = cy - uy * 23.5;
  const offsets = spreadTier === 3 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.16, 0, 0.16];
  const sc = g.scale;
  const headRad = spreadTier === 3 ? 2.15 : 2.55;
  const tailRad = spreadTier === 3 ? 0.72 : 0.85;

  if (frame >= 3 && frame <= 6) {
    // Frames 3..6: Clean straight fanning arrow sightlines only (no web-like wind scribble at the bow)
    const sightReach = frame === 3 ? 5.6 : frame === 4 ? 9.0 : frame === 5 ? 12.8 : 16.8;
    const sightAlpha = frame === 3 ? 46 : frame === 4 ? 78 : frame === 5 ? 114 : 155;
    const startOffset = 0.85;
    for (let idx = 0; idx < offsets.length; idx++) {
      const a = dirRad + offsets[idx];
      const sx0 = clampBp(bowX + Math.cos(a) * startOffset) * sc;
      const sy0 = clampBp(bowY + Math.sin(a) * startOffset) * sc;
      const sx1 = clampBp(bowX + Math.cos(a) * sightReach) * sc;
      const sy1 = clampBp(bowY + Math.sin(a) * sightReach) * sc;
      drawThin1PxLine(g, sx0, sy0, sx1, sy1, [255, 255, 255, sightAlpha], true);
    }
  } else if (frame >= 7 && frame <= 10) {
    // Frames 7..10: Thick straight white arrow streaks + tailless solid white arrowheads
    // + rotating helical wind thick beneath the arrowhead bottom, tapering smoothly to thin 1px at the streak tail
    const travelDist = frame === 7 ? 16.0 : frame === 8 ? 28.5 : frame === 9 ? 40.5 : 52.0;
    const trailBackStart = frame === 7 ? 0.0 : frame === 8 ? 2.4 : frame === 9 ? 8.5 : 17.0;
    const trailIntensity = frame === 10 ? 0.88 : 1.0;
    const arrowAlpha = frame === 10 ? 0.92 : 1.0;
    // Keep the bow-connected start of the streak clean on launch so arrows shoot straight off the bow
    const windStartT = frame === 7 ? 0.34 : frame === 8 ? 0.18 : frame === 9 ? 0.08 : 0.04;

    for (let idx = 0; idx < offsets.length; idx++) {
      const a = dirRad + offsets[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const arrowX = bowX + aux * travelDist;
      const arrowY = bowY + auy * travelDist;
      // Right beneath the swept bottom of the arrowhead (tip = +5.4, headBase = +0.95, barb tip = +0.10)
      const headCollarX = arrowX + aux * 0.25;
      const headCollarY = arrowY + auy * 0.25;
      const tailX = bowX + aux * trailBackStart;
      const tailY = bowY + auy * trailBackStart;
      const arrowInBounds = arrowX > 1.8 && arrowX < 62.2 && arrowY > 1.8 && arrowY < 62.2;

      drawAirPiercingTrail(g, tailX, tailY, headCollarX, headCollarY, frame, idx * 2.7 + 1.3, trailIntensity, {
        spineHalfW0: frame === 7 ? 1.15 : 0.82,
        spineHalfW1: 2.08,
        windHalfW0: 0.25,
        windHalfW1: 2.08,
        windStartT,
        windRadTail: tailRad,
        windRadHead: headRad,
        onDrawBeforeFrontWind: arrowInBounds
          ? () => drawPureWhiteAirArrow(g, arrowX, arrowY, a, 10.8, arrowAlpha)
          : undefined,
      });
    }
  } else if (frame === 11) {
    // Frame 11: Fading residual pure-white arrow streaks with tapered rotating wind
    const fade = 0.42;
    const startD = 20;
    const endD = 50;
    for (let idx = 0; idx < offsets.length; idx++) {
      const a = dirRad + offsets[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      drawAirPiercingTrail(
        g,
        bowX + aux * startD,
        bowY + auy * startD,
        bowX + aux * endD,
        bowY + auy * endD,
        frame,
        idx * 3.1,
        fade,
        {
          spineHalfW0: 0.65,
          spineHalfW1: 1.25,
          windHalfW0: 0.25,
          windHalfW1: 1.25,
          windStartT: 0.08,
          windRadTail: tailRad,
          windRadHead: headRad * 0.88,
          blendSpine: true,
        }
      );
    }
  }

  const canvas = g.toCanvas();
  lightningArrowCache.set(key, canvas);
  return canvas;
}

export interface Volley6TileFrame {
  canvas: HTMLCanvasElement;
  originBpX: number;
  originBpY: number;
  widthBp: number;
  heightBp: number;
}

const archer6TileCache = new Map<string, Volley6TileFrame>();

/**
 * Full 6-tile combat renderer for Archer's Super Volley (both T1 3-ray and T3 5-ray).
 * Draws along +X from (originBpX, originBpY) at exact relative ray angles and full 6-tile lengths (~125.5 bp).
 */
export function drawArcherVolley6TileBoardEffect(
  rawFrame: number,
  baseAngleRad: number,
  rayAnglesRad: readonly number[],
  rayLengthsBp: readonly number[],
  spreadTier: 1 | 3 = 1
): Volley6TileFrame {
  const frame = ((rawFrame % 12) + 12) % 12;
  const widthBp = 160;
  const heightBp = 112;
  const widthPx = 500; // 160 * 3.125 exact scale matching BOARD_EFFECT_SIZE/BOARD_EFFECT_BLUEPRINT
  const heightPx = 350; // 112 * 3.125
  const originBpX = 16;
  const originBpY = 56;

  const fallbackRel = spreadTier === 3 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.16, 0, 0.16];
  const relAngles = (rayAnglesRad.length > 0 ? rayAnglesRad : fallbackRel).map((ang) => {
    const raw = rayAnglesRad.length > 0 ? normalizeAngleDiff(ang, baseAngleRad) : ang;
    return Math.round(raw * 1000) / 1000;
  });
  const normLengths = relAngles.map((_, i) => {
    const len = rayLengthsBp[i] ?? 125.5;
    return Math.max(12, Math.min(138, Math.round(len * 2) / 2));
  });

  const key = `archer6_${spreadTier}_${frame}_${relAngles.join(',')}_${normLengths.join(',')}`;
  const cached = archer6TileCache.get(key);
  if (cached) return cached;
  if (archer6TileCache.size > 360) archer6TileCache.clear();

  const g = new ScaledPixelGrid(widthPx, heightPx, widthBp);
  const sc = g.scale;
  const headRad = spreadTier === 3 ? 2.15 : 2.55;
  const tailRad = spreadTier === 3 ? 0.72 : 0.85;

  if (frame >= 3 && frame <= 6) {
    // Frames 3..6: Sightlines extend out toward the full 6-tile corridor
    const reachFrac = frame === 3 ? 0.22 : frame === 4 ? 0.45 : frame === 5 ? 0.72 : 1.0;
    const sightAlpha = frame === 3 ? 52 : frame === 4 ? 86 : frame === 5 ? 124 : 165;
    const startOffset = 0.85;
    for (let idx = 0; idx < relAngles.length; idx++) {
      const a = relAngles[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const reach = Math.max(4, normLengths[idx] * reachFrac);
      const sx0 = Math.max(1.2, Math.min(widthBp - 1.2, originBpX + aux * startOffset)) * sc;
      const sy0 = Math.max(1.2, Math.min(heightBp - 1.2, originBpY + auy * startOffset)) * sc;
      const sx1 = Math.max(1.2, Math.min(widthBp - 1.2, originBpX + aux * reach)) * sc;
      const sy1 = Math.max(1.2, Math.min(heightBp - 1.2, originBpY + auy * reach)) * sc;
      drawThin1PxLine(g, sx0, sy0, sx1, sy1, [255, 255, 255, sightAlpha], true);
    }
  } else if (frame >= 7 && frame <= 10) {
    // Frames 7..10: Piercing air arrows streak across full 6-tile range
    const travelFrac = frame === 7 ? 0.44 : frame === 8 ? 0.76 : frame === 9 ? 0.94 : 1.0;
    const tailFrac = frame === 7 ? 0.0 : frame === 8 ? 0.06 : frame === 9 ? 0.22 : 0.42;
    const trailIntensity = frame === 10 ? 0.9 : 1.0;
    const arrowAlpha = frame === 10 ? 0.94 : 1.0;
    const windStartT = frame === 7 ? 0.3 : frame === 8 ? 0.16 : frame === 9 ? 0.08 : 0.04;

    for (let idx = 0; idx < relAngles.length; idx++) {
      const a = relAngles[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const targetDist = normLengths[idx];
      const travelDist = targetDist * travelFrac;
      const trailBackStart = targetDist * tailFrac;
      const arrowX = originBpX + aux * travelDist;
      const arrowY = originBpY + auy * travelDist;
      const headCollarX = arrowX + aux * 0.25;
      const headCollarY = arrowY + auy * 0.25;
      const tailX = originBpX + aux * trailBackStart;
      const tailY = originBpY + auy * trailBackStart;
      const arrowInBounds =
        arrowX > 1.8 && arrowX < widthBp - 1.8 && arrowY > 1.8 && arrowY < heightBp - 1.8;

      drawAirPiercingTrail(g, tailX, tailY, headCollarX, headCollarY, frame, idx * 2.7 + 1.3, trailIntensity, {
        spineHalfW0: frame === 7 ? 1.15 : 0.85,
        spineHalfW1: 2.08,
        windHalfW0: 0.25,
        windHalfW1: 2.08,
        windStartT,
        windRadTail: tailRad,
        windRadHead: headRad,
        onDrawBeforeFrontWind: arrowInBounds
          ? () => drawPureWhiteAirArrow(g, arrowX, arrowY, a, 11.2, arrowAlpha)
          : undefined,
      });
    }
  } else if (frame === 11) {
    // Frame 11: Fading residual 6-tile arrow streaks
    const fade = 0.44;
    for (let idx = 0; idx < relAngles.length; idx++) {
      const a = relAngles[idx];
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const targetDist = normLengths[idx];
      const startD = targetDist * 0.46;
      const endD = targetDist;
      drawAirPiercingTrail(
        g,
        originBpX + aux * startD,
        originBpY + auy * startD,
        originBpX + aux * endD,
        originBpY + auy * endD,
        frame,
        idx * 3.1,
        fade,
        {
          spineHalfW0: 0.65,
          spineHalfW1: 1.25,
          windHalfW0: 0.25,
          windHalfW1: 1.25,
          windStartT: 0.08,
          windRadTail: tailRad,
          windRadHead: headRad * 0.88,
          blendSpine: true,
        }
      );
    }
  }

  const out: Volley6TileFrame = {
    canvas: g.toCanvas(),
    originBpX,
    originBpY,
    widthBp,
    heightBp,
  };
  archer6TileCache.set(key, out);
  return out;
}

export function getLightningVolleyHexes(
  casterHex: HexCoord,
  dir: Direction8,
  spreadTier: 1 | 3 = 1,
  allHexes?: HexCoord[]
): HexCoord[] {
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const ptCaster = hexToPixel(casterHex, 1);
  const coneHalf = spreadTier === 3 ? 0.58 : 0.34;
  const pool =
    allHexes ??
    (() => {
      const list: HexCoord[] = [];
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          if (Math.abs(q + r) <= 2) list.push({ q, r });
        }
      }
      return list;
    })();

  return pool.filter((h) => {
    if (h.q === casterHex.q && h.r === casterHex.r) return false;
    const dxH = h.q - casterHex.q;
    const dyH = h.r - casterHex.r;
    const dist = (Math.abs(dxH) + Math.abs(dxH + dyH) + Math.abs(dyH)) / 2;
    if (dist <= 1) return false;
    const ptH = hexToPixel(h, 1);
    const ang = Math.atan2(ptH.y - ptCaster.y, ptH.x - ptCaster.x);
    return Math.abs(normalizeAngleDiff(ang, dirRad)) <= coneHalf;
  });
}

// -------------------------------------------------------------
// "==>" STRIDER SUPER: TRI-PIERCING PLASMA VOLLEY (200x200)
// Electric cyan-white plasma beams with luminous muzzle bulbs,
// intertwined double-helix chain-link sheaths, nodal core hotspots,
// concentric segmented impact shockwaves, and back-spray spark streaks
// -------------------------------------------------------------
const PLASMA_VOLLEY_PAL = {
  whiteCore: [255, 255, 255, 255] as ColorRGBA,
  paleIce: [198, 253, 255, 248] as ColorRGBA,
  helixHi: [145, 252, 255, 242] as ColorRGBA,
  cyanBright: [28, 242, 255, 236] as ColorRGBA,
  tealCore: [8, 212, 234, 214] as ColorRGBA,
  tealMid: [4, 174, 200, 168] as ColorRGBA,
  tealDeep: [4, 130, 156, 118] as ColorRGBA,
  glowHaze: [6, 192, 214, 84] as ColorRGBA,
};

/** Luminous additive-screen pixel blend that preserves rich cyan saturation while lifting hot cores to pure white */
function plasmaAddPx(
  g: ScaledPixelGrid,
  px: number,
  py: number,
  r: number,
  gr: number,
  b: number,
  a: number
): void {
  if (px < 1 || px >= g.grid.w - 1 || py < 1 || py >= g.grid.h - 1 || a <= 1) return;
  const idx = (py * g.grid.w + px) * 4;
  const data = g.grid.data;
  const sa = Math.min(1, a / 255);
  const da = data[idx + 3] / 255;
  if (da <= 0.002) {
    data[idx] = r;
    data[idx + 1] = gr;
    data[idx + 2] = b;
    data[idx + 3] = Math.min(255, Math.round(a));
    return;
  }
  const sr = r * sa;
  const sg = gr * sa;
  const sb = b * sa;
  const dr = data[idx] * da;
  const dg = data[idx + 1] * da;
  const db = data[idx + 2] * da;
  const outA = Math.min(1, da + sa * (1 - da * 0.78));
  const invA = outA > 0 ? 1 / outA : 1;
  // Screen-style accumulation keeps cyan vivid on sheath overlap while allowing pure white cores to shine through
  const cr = Math.min(255, (dr + sr * (1 - dr / 285)) * invA);
  const cg = Math.min(255, (dg + sg * (1 - dg / 315)) * invA);
  const cb = Math.min(255, (db + sb * (1 - db / 320)) * invA);
  data[idx] = Math.max(data[idx], Math.round(cr));
  data[idx + 1] = Math.max(data[idx + 1], Math.round(cg));
  data[idx + 2] = Math.max(data[idx + 2], Math.round(cb));
  data[idx + 3] = Math.min(255, Math.round(outA * 255));
}

function drawPlasmaThin1PxLine(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: ColorRGBA,
  visited?: Set<number>
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  const gw = g.grid.w;
  while (true) {
    if (ix0 >= 1 && ix0 < gw - 1 && iy0 >= 1 && iy0 < g.grid.h - 1) {
      if (visited) {
        const key = iy0 * gw + ix0;
        if (!visited.has(key)) {
          visited.add(key);
          plasmaAddPx(g, ix0, iy0, col[0], col[1], col[2], col[3]);
        }
      } else {
        plasmaAddPx(g, ix0, iy0, col[0], col[1], col[2], col[3]);
      }
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ix0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

/** Clamps a ray length so its endpoint stays strictly inside the blueprint margin without bending the angle */
function clampPlasmaRayLen(
  ox: number,
  oy: number,
  ux: number,
  uy: number,
  desiredLen: number,
  margin: number
): number {
  const maxC = BOARD_EFFECT_BLUEPRINT - margin;
  let tMax = desiredLen;
  if (ux > 1e-4) tMax = Math.min(tMax, (maxC - ox) / ux);
  else if (ux < -1e-4) tMax = Math.min(tMax, (margin - ox) / ux);
  if (uy > 1e-4) tMax = Math.min(tMax, (maxC - oy) / uy);
  else if (uy < -1e-4) tMax = Math.min(tMax, (margin - oy) / uy);
  return Math.max(1.5, tMax);
}

/** Deterministic tiny hash for crisp spark/flicker layout */
function plasmaHash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

function drawPlasmaRadialBloom(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  radBp: number,
  col: ColorRGBA,
  alphaScale: number,
  falloffPow = 2.0
): void {
  if (radBp <= 0.1 || alphaScale <= 0.01) return;
  const s = g.scale;
  const minX = Math.max(1, Math.floor((cx - radBp) * s));
  const maxX = Math.min(g.grid.w - 2, Math.ceil((cx + radBp) * s));
  const minY = Math.max(1, Math.floor((cy - radBp) * s));
  const maxY = Math.min(g.grid.h - 2, Math.ceil((cy + radBp) * s));
  for (let py = minY; py <= maxY; py++) {
    const wy = (py + 0.5) / s;
    const dy = wy - cy;
    for (let px = minX; px <= maxX; px++) {
      const wx = (px + 0.5) / s;
      const dist = Math.hypot(wx - cx, dy);
      if (dist >= radBp) continue;
      const f = Math.pow(1 - dist / radBp, falloffPow);
      const a = Math.round(col[3] * alphaScale * f);
      if (a > 2) plasmaAddPx(g, px, py, col[0], col[1], col[2], a);
    }
  }
}

/** Pass 1: Soft wide ambient glow + lush electric-cyan plasma cylinder filling inside each braided oval pod */
function drawPlasmaBeamSheath(
  g: ScaledPixelGrid,
  ox: number,
  oy: number,
  ex: number,
  ey: number,
  halfWidth: number,
  waveLen: number,
  phase: number,
  alphaScale: number,
  muzzleTaper: boolean
): void {
  const dx = ex - ox;
  const dy = ey - oy;
  const len = Math.hypot(dx, dy);
  if (len < 0.4) return;
  const ux = dx / len;
  const uy = dy / len;
  const k = Math.PI / waveLen; // each oval link spans `waveLen` bp
  const s = g.scale;
  const glowR = halfWidth * 2.85 + 1.25;
  const minX = Math.max(1, Math.floor((Math.min(ox, ex) - glowR) * s));
  const maxX = Math.min(g.grid.w - 2, Math.ceil((Math.max(ox, ex) + glowR) * s));
  const minY = Math.max(1, Math.floor((Math.min(oy, ey) - glowR) * s));
  const maxY = Math.min(g.grid.h - 2, Math.ceil((Math.max(oy, ey) + glowR) * s));

  for (let py = minY; py <= maxY; py++) {
    const wy = (py + 0.5) / s;
    for (let px = minX; px <= maxX; px++) {
      const wx = (px + 0.5) / s;
      const rx = wx - ox;
      const ry = wy - oy;
      const proj = rx * ux + ry * uy;
      if (proj < -glowR * 0.45 || proj > len + glowR * 0.45) continue;
      const perp = Math.abs(-rx * uy + ry * ux);
      if (perp > glowR) continue;

      const clampedProj = Math.max(0, Math.min(len, proj));
      const endDist = proj < 0 ? -proj : proj > len ? proj - len : 0;
      const radialD = Math.hypot(perp, endDist);
      if (radialD > glowR) continue;

      // Smoothly expand from tightly-spaced split lenses near muzzle
      const muzzleEnv = muzzleTaper ? Math.min(1, 0.58 + (clampedProj / 6.5) * 0.42) : 1;
      // Scalloped beaded-oval plasma fill matching the exact double-helix envelope
      const podWave = Math.abs(Math.sin(clampedProj * k - phase));
      const bodyW = halfWidth * muzzleEnv * (0.64 + 0.42 * podWave);
      const localGlowR = bodyW * 2.55 + 1.1;

      if (radialD <= bodyW * 0.54) {
        // Rich luminous electric aqua filling the heart of each braided link
        const a = Math.round(232 * alphaScale);
        plasmaAddPx(g, px, py, PLASMA_VOLLEY_PAL.cyanBright[0], PLASMA_VOLLEY_PAL.cyanBright[1], PLASMA_VOLLEY_PAL.cyanBright[2], a);
      } else if (radialD <= bodyW * 1.04) {
        // Saturated neon cyan-teal filling cleanly right out to the oval helix rim (zero hollow gap)
        const u = (radialD - bodyW * 0.54) / Math.max(0.01, bodyW * 0.5);
        const a = Math.round((196 - u * 78) * alphaScale * (0.82 + 0.18 * podWave));
        plasmaAddPx(g, px, py, PLASMA_VOLLEY_PAL.tealCore[0], PLASMA_VOLLEY_PAL.tealCore[1], PLASMA_VOLLEY_PAL.tealCore[2], a);
      } else if (radialD < localGlowR) {
        const f = Math.pow(1 - (radialD - bodyW * 1.04) / Math.max(0.01, localGlowR - bodyW * 1.04), 2.1);
        const a = Math.round(82 * alphaScale * f);
        if (a > 2) {
          plasmaAddPx(g, px, py, PLASMA_VOLLEY_PAL.tealMid[0], PLASMA_VOLLEY_PAL.tealMid[1], PLASMA_VOLLEY_PAL.tealMid[2], a);
        }
      }
    }
  }
}

/** Pass 2: Twin counter-phase braided double-helix chain-link loops wrapping the beam */
function drawPlasmaBraidedHelix(
  g: ScaledPixelGrid,
  ox: number,
  oy: number,
  ex: number,
  ey: number,
  helixAmp: number,
  waveLen: number,
  phase: number,
  alphaScale: number,
  seed: number,
  muzzleTaper: boolean
): void {
  const dx = ex - ox;
  const dy = ey - oy;
  const len = Math.hypot(dx, dy);
  if (len < 1.8) return;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const k = Math.PI / waveLen;
  const sc = g.scale;
  const steps = Math.max(26, Math.min(116, Math.round(len * 2.3)));

  for (const strand of [-1, 1] as const) {
    const visited = new Set<number>();
    let prevX = 0;
    let prevY = 0;
    for (let i = 0; i <= steps; i++) {
      const dist = (i / steps) * len;
      const muzzleEnv = muzzleTaper ? Math.min(1, 0.54 + (dist / 6.5) * 0.46) : 1;
      const tailEnv = Math.min(1, (len - dist) / 1.4);
      const env = muzzleEnv * (0.45 + 0.55 * tailEnv);
      const ang = dist * k - phase;
      const sVal = Math.sin(ang);
      const cVal = Math.cos(ang);
      const lat = strand * sVal * helixAmp * env;
      const wx = (ox + ux * dist + px * lat) * sc;
      const wy = (oy + uy * dist + py * lat) * sc;
      if (i > 0) {
        const crest = Math.abs(sVal);
        // Subtle 3D weave: crisp luminous ice-cyan rims along outer oval crests & bright X-diagonals
        const isFront = strand * cVal >= 0;
        const col: ColorRGBA =
          crest > 0.72
            ? [188, 254, 255, Math.round(238 * alphaScale)]
            : isFront
            ? [136, 252, 255, Math.round(218 * alphaScale)]
            : [36, 232, 248, Math.round(150 * alphaScale)];
        drawPlasmaThin1PxLine(g, prevX, prevY, wx, wy, col, visited);
        if (crest > 0.9 && i % 2 === 0 && alphaScale > 0.48) {
          const outLat = strand * Math.sign(sVal || 1) * (helixAmp * env + 0.2);
          const oxp = Math.round((ox + ux * dist + px * outLat) * sc);
          const oyp = Math.round((oy + uy * dist + py * outLat) * sc);
          plasmaAddPx(g, oxp, oyp, 92, 248, 255, Math.round(128 * alphaScale));
        }
      }
      prevX = wx;
      prevY = wy;
    }
  }

  // Sparse crisp 1px crackling micro-sparks skimming just outside the braided helix rims
  const moteCount = Math.max(2, Math.floor(len / 11));
  for (let m = 0; m < moteCount; m++) {
    const h1 = plasmaHash(seed * 13.7 + m * 5.3);
    const h2 = plasmaHash(seed * 19.1 + m * 9.7);
    const dist = 4.0 + h1 * Math.max(1, len - 7.0);
    const side = m % 2 === 0 ? 1 : -1;
    const off = helixAmp + 0.72 + h2 * 1.1;
    const mx = Math.round((ox + ux * dist + px * side * off) * sc);
    const my = Math.round((oy + uy * dist + py * side * off) * sc);
    const isWhite = h2 > 0.72;
    plasmaAddPx(
      g,
      mx,
      my,
      isWhite ? 225 : 64,
      250,
      255,
      Math.round((isWhite ? 200 : 165) * alphaScale)
    );
  }
}

/** Pass 3: Slim razor-hot incandescent white laser spine + periodic glowing crossover hotspots */
function drawPlasmaCoreAndNodes(
  g: ScaledPixelGrid,
  ox: number,
  oy: number,
  ex: number,
  ey: number,
  coreHalfW: number,
  waveLen: number,
  phase: number,
  alphaScale: number
): void {
  const dx = ex - ox;
  const dy = ey - oy;
  const len = Math.hypot(dx, dy);
  if (len < 0.4) return;
  const ux = dx / len;
  const uy = dy / len;
  const sc = g.scale;

  // Tight glowing pale-ice rim hugging a slim razor-hot pure-white filament so surrounding cyan ovals shine vividly
  const jacketHalfPx = Math.max(0.85, coreHalfW * sc * 1.42);
  const coreHalfPx = Math.max(0.48, coreHalfW * sc);
  drawThickTaperedLine(
    g,
    ox * sc,
    oy * sc,
    ex * sc,
    ey * sc,
    jacketHalfPx,
    jacketHalfPx,
    [162, 253, 255, Math.round(195 * alphaScale)],
    undefined,
    true,
    true
  );
  if (coreHalfPx <= 0.62) {
    drawPlasmaThin1PxLine(g, ox * sc, oy * sc, ex * sc, ey * sc, [255, 255, 255, Math.round(255 * alphaScale)]);
  } else {
    drawThickTaperedLine(
      g,
      ox * sc,
      oy * sc,
      ex * sc,
      ey * sc,
      coreHalfPx,
      coreHalfPx,
      [255, 255, 255, Math.round(255 * alphaScale)],
      undefined,
      alphaScale < 0.92,
      true
    );
  }

  // Distinct glowing incandescent white star-nodes where the twin helix strands cross over the center line
  const k = Math.PI / waveLen;
  const firstN = Math.ceil((phase + 0.25) / Math.PI);
  for (let n = firstN; ; n++) {
    const dist = (n * Math.PI + phase) / k;
    if (dist < 1.8) continue;
    if (dist > len - 1.4) break;
    const nx = ox + ux * dist;
    const ny = oy + uy * dist;
    drawPlasmaRadialBloom(g, nx, ny, coreHalfW * 3.5 + 0.55, [185, 254, 255, 195], alphaScale, 1.85);
    drawPlasmaRadialBloom(g, nx, ny, coreHalfW * 1.9 + 0.24, PLASMA_VOLLEY_PAL.whiteCore, alphaScale, 1.1);
  }
}

/** Incandescent circular plasma bulb at each emitter lens + subtle orbiting micro-sparks */
function drawPlasmaMuzzleBulb(
  g: ScaledPixelGrid,
  ox: number,
  oy: number,
  ux: number,
  uy: number,
  radBp: number,
  alphaScale: number,
  seed: number,
  withGlow = true
): void {
  if (withGlow) {
    drawPlasmaRadialBloom(g, ox, oy, radBp * 3.8, [8, 200, 222, 108], alphaScale, 2.25);
  }
  drawPlasmaRadialBloom(g, ox, oy, radBp * 1.85, PLASMA_VOLLEY_PAL.cyanBright, alphaScale, 1.45);
  drawPlasmaRadialBloom(g, ox, oy, radBp * 1.04, PLASMA_VOLLEY_PAL.whiteCore, alphaScale, 0.72);
  const sc = g.scale;
  const baseAng = Math.atan2(-uy, -ux);
  for (let k = 0; k < 3; k++) {
    const a = baseAng + (k - 1) * 0.96 + (plasmaHash(seed + k * 4.1) - 0.5) * 0.45;
    const r = radBp * (1.85 + plasmaHash(seed + k * 7.3) * 1.55);
    plasmaAddPx(
      g,
      Math.round((ox + Math.cos(a) * r) * sc),
      Math.round((oy + Math.sin(a) * r) * sc),
      195,
      253,
      255,
      Math.round(170 * alphaScale)
    );
  }
}

/** Segmented concentric electric shockwave ring (1px crisp native resolution) */
function drawPlasmaSegmentedRing(
  g: ScaledPixelGrid,
  cx: number,
  cy: number,
  radBp: number,
  col: ColorRGBA,
  phase: number,
  gapFreq: number,
  gapThreshold: number
): void {
  const sc = g.scale;
  const segs = Math.max(22, Math.round(radBp * sc * 2.2));
  const visited = new Set<number>();
  for (let i = 0; i < segs; i++) {
    const t0 = (i / segs) * Math.PI * 2;
    const t1 = ((i + 1) / segs) * Math.PI * 2;
    const mid = (t0 + t1) * 0.5;
    const gate = Math.sin(mid * gapFreq + phase) * 0.65 + Math.cos(mid * (gapFreq + 2) - phase * 1.4) * 0.35;
    if (gate < gapThreshold) continue;
    const localA = Math.min(1, (gate - gapThreshold) / 0.45);
    drawPlasmaThin1PxLine(
      g,
      (cx + Math.cos(t0) * radBp) * sc,
      (cy + Math.sin(t0) * radBp) * sc,
      (cx + Math.cos(t1) * radBp) * sc,
      (cy + Math.sin(t1) * radBp) * sc,
      [col[0], col[1], col[2], Math.round(col[3] * (0.45 + 0.55 * localA))],
      visited
    );
  }
}

/** Terminal impact burst: wide ambient bloom, concentric shockwave rings, recoil plasma curls, white burst core, and organic back-spray spark dashes */
function drawPlasmaImpactBurst(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  ux: number,
  uy: number,
  scale: number,
  frame: number,
  seed: number,
  alphaScale: number,
  ringExpand = 0
): void {
  const sc = g.scale;
  const backAng = Math.atan2(-uy, -ux);
  const px = -uy;
  const py = ux;

  // 1. Wide soft cyan ambient halo around the impact point (gives luminous reference glow)
  drawPlasmaRadialBloom(g, hx, hy, (6.4 + ringExpand * 0.9) * scale, [6, 198, 222, 108], alphaScale, 2.25);

  // 2. Two concentric broken electric shockwave rings expanding cleanly around the collision zone
  const innerR = (2.25 + ringExpand * 0.5) * scale;
  const outerR = (3.45 + ringExpand * 0.85) * scale;
  drawPlasmaSegmentedRing(
    g,
    hx,
    hy,
    innerR,
    [142, 252, 255, Math.round(224 * alphaScale)],
    frame * 0.85 + seed,
    3,
    -0.42
  );
  drawPlasmaSegmentedRing(
    g,
    hx,
    hy,
    outerR,
    [32, 226, 246, Math.round(168 * alphaScale)],
    -frame * 0.7 + seed * 1.9,
    4,
    -0.16
  );

  // 3. Swirling plasma recoil curls clustered where the braided beam slams into the impact core
  const curlCount = 3;
  for (let c = 0; c < curlCount; c++) {
    const side = c === 0 ? -1 : c === 1 ? 1 : plasmaHash(seed + frame) > 0.5 ? 1 : -1;
    const alongBack = (0.8 + c * 0.95) * scale;
    const latOff = side * (0.9 + (c % 2) * 0.58) * scale;
    const ccx = hx - ux * alongBack + px * latOff;
    const ccy = hy - uy * alongBack + py * latOff;
    const cr = (0.72 + plasmaHash(seed + c * 3.7) * 0.45) * scale;
    drawPlasmaSegmentedRing(
      g,
      ccx,
      ccy,
      cr,
      [172, 253, 255, Math.round(196 * alphaScale)],
      frame * 1.4 + c * 2.1 + seed,
      2,
      -0.25
    );
  }

  // 4. Blazing incandescent white-hot impact burst core & tight inner flare spikes
  drawPlasmaRadialBloom(g, hx, hy, 2.7 * scale, PLASMA_VOLLEY_PAL.cyanBright, alphaScale, 1.38);
  drawPlasmaRadialBloom(g, hx, hy, 1.48 * scale, PLASMA_VOLLEY_PAL.whiteCore, alphaScale, 0.7);
  const rayCount = 4;
  for (let r = 0; r < rayCount; r++) {
    const ra = backAng + ((r - 1.5) / 1.7) * 2.1 + (plasmaHash(seed + r * 6.1 + frame) - 0.5) * 0.42;
    const rLen = (1.45 + plasmaHash(seed + r * 4.3 + frame * 0.5) * 1.15) * scale;
    drawPlasmaThin1PxLine(
      g,
      hx * sc,
      hy * sc,
      (hx + Math.cos(ra) * rLen) * sc,
      (hy + Math.sin(ra) * rLen) * sc,
      [226, 255, 255, Math.round(225 * alphaScale)]
    );
  }

  // 5. Organic back-spray spark streaks & floating plasma droplets arcing outward/backward
  const sparkCount = scale >= 0.86 ? 9 : 6;
  for (let i = 0; i < sparkCount; i++) {
    const hA = plasmaHash(seed * 7.3 + i * 11.9);
    const hD = plasmaHash(seed * 5.1 + i * 17.3);
    const hL = plasmaHash(seed * 3.7 + i * 23.1);
    const spreadSign = i % 2 === 0 ? -1 : 1;
    // Fan backward & laterally off the impact zone (keeps front margin clean & mimics reference spray!)
    const fanAngle = backAng + spreadSign * (0.34 + hA * 1.28);
    const startR = (2.3 + Math.pow(hD, 0.85) * 3.8 + ringExpand * 1.35) * scale;
    const dashLen = (0.45 + hL * 1.1) * scale;
    const sx0 = hx + Math.cos(fanAngle) * startR;
    const sy0 = hy + Math.sin(fanAngle) * startR;
    const sx1 = hx + Math.cos(fanAngle) * (startR + dashLen);
    const sy1 = hy + Math.sin(fanAngle) * (startR + dashLen);
    const hot = hL > 0.66;
    const distFade = Math.max(0.38, 1 - hD * 0.52);
    drawPlasmaThin1PxLine(
      g,
      sx0 * sc,
      sy0 * sc,
      sx1 * sc,
      sy1 * sc,
      hot
        ? [214, 254, 255, Math.round(238 * alphaScale * distFade)]
        : [38, 238, 255, Math.round(215 * alphaScale * distFade)]
    );
  }
}

const plasmaVolleyCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..11) of ==>'s Super: Tri-Piercing Plasma Volley Board Effect.
 * Features slim incandescent white-hot laser cores wrapped in lush streaming double-helix
 * electric-cyan plasma chains, nodal crossover flares, luminous muzzle emitter bulbs,
 * concentric segmented impact shockwave rings, and organic back-spray spark streaks.
 */
export function drawStriderPlasmaVolleyBoardEffect(
  rawFrame: number,
  dir: Direction8 = 'SE',
  spreadTier: 1 | 3 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `strider_plasma_v3_${spreadTier}_${dir}_${frame}`;
  const cached = plasmaVolleyCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
  const ux = Math.cos(dirRad);
  const uy = Math.sin(dirRad);
  const px = -uy;
  const py = ux;
  const sc = g.scale;

  // Elevated muzzle anchor inside 64x64 blueprint (matches ==> raised chevron hull)
  const muzzleX = cx - ux * 22.8;
  const muzzleY = cy - uy * 22.8 - 1.6;
  const isT3 = spreadTier === 3;
  const offsets = isT3 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.17, 0, 0.17];
  const lensOffsets = isT3 ? [-1.5, -0.75, 0, 0.75, 1.5] : [-1.05, 0, 1.05];

  interface BeamSpec {
    idx: number;
    ox: number;
    oy: number;
    ex: number;
    ey: number;
    aux: number;
    auy: number;
    len: number;
  }

  const buildBeams = (desiredLen: number, startOffset = 0, margin = 7.2): BeamSpec[] =>
    offsets.map((off, idx) => {
      const a = dirRad + off;
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const bx = muzzleX + px * lensOffsets[idx];
      const by = muzzleY + py * lensOffsets[idx];
      const maxLen = clampPlasmaRayLen(bx, by, aux, auy, desiredLen, margin);
      const ox = bx + aux * startOffset;
      const oy = by + auy * startOffset;
      const effLen = Math.max(1.2, maxLen - startOffset);
      return {
        idx,
        ox,
        oy,
        ex: ox + aux * effLen,
        ey: oy + auy * effLen,
        aux,
        auy,
        len: effLen,
      };
    });

  if (frame <= 2) {
    // Frames 0..2: Subtle electric-cyan plasma motes pulling into the splitting lenses
    if (frame >= 1) {
      drawPlasmaRadialBloom(g, muzzleX, muzzleY, frame === 1 ? 3.2 : 4.8, [12, 220, 238, 80], 1, 2.2);
      const speckCount = frame === 1 ? 4 : 6;
      for (let i = 0; i < speckCount; i++) {
        const a = dirRad + ((i - (speckCount - 1) / 2) * 0.95) + frame * 0.38;
        const r = frame === 1 ? 2.6 : 1.75;
        plasmaAddPx(
          g,
          Math.round((muzzleX + Math.cos(a) * r) * sc),
          Math.round((muzzleY + Math.sin(a) * r) * sc),
          120,
          250,
          255,
          frame === 1 ? 155 : 225
        );
      }
    }
  } else if (frame >= 3 && frame <= 5) {
    // Frames 3..5: Clean glowing muzzle charge bulbs & razor-thin electric-cyan targeting lasers
    const chargeFade = frame === 3 ? 0.48 : frame === 4 ? 0.74 : 0.98;
    const sightLen = frame === 3 ? 12.0 : frame === 4 ? 23.0 : 38.0;
    const bulbR = frame === 3 ? 0.68 : frame === 4 ? 0.92 : 1.22;
    const beams = buildBeams(sightLen, 0, 5.2);

    drawPlasmaRadialBloom(g, muzzleX, muzzleY, 4.4 + (frame - 3) * 1.2, [8, 208, 228, 92], chargeFade, 2.2);

    for (const b of beams) {
      drawPlasmaThin1PxLine(
        g,
        (b.ox + b.aux * 0.9) * sc,
        (b.oy + b.auy * 0.9) * sc,
        b.ex * sc,
        b.ey * sc,
        [52, 242, 255, Math.round(115 * chargeFade)]
      );
      if (frame >= 4) {
        const beadD = b.len * (frame === 4 ? 0.55 : 0.72);
        drawPlasmaRadialBloom(g, b.ox + b.aux * beadD, b.oy + b.auy * beadD, 0.85, PLASMA_VOLLEY_PAL.paleIce, chargeFade * 0.75, 1.8);
      }
      drawPlasmaMuzzleBulb(g, b.ox, b.oy, b.aux, b.auy, bulbR * (isT3 ? 0.82 : 1.0), chargeFade, b.idx * 5.1 + frame, false);
    }

    if (frame === 5) {
      drawPlasmaSegmentedRing(g, muzzleX, muzzleY, isT3 ? 3.2 : 2.6, [142, 252, 255, 178], 1.2, 3, -0.35);
    }
  } else if (frame >= 6 && frame <= 8) {
    // Frames 6..8: Full blazing braided double-helix plasma beams + concentric impact bursts & back-spray sparks!
    const desiredReach = frame === 6 ? 38.0 : frame === 7 ? 49.5 : 50.0;
    const helixAmp = (frame === 6 ? 1.56 : frame === 7 ? 1.82 : 1.56) * (isT3 ? 0.75 : 1.0);
    // Cyan plasma sheath fills right up inside the braided oval helix envelope (matching reference glow)
    const baseHalfW = helixAmp * 0.94;
    // Slim razor-hot pure-white filament so surrounding vivid electric-cyan loops & nodal stars pop dramatically
    const coreHalfW = (frame === 6 ? 0.28 : frame === 7 ? 0.34 : 0.27) * (isT3 ? 0.84 : 1.0);
    const waveLen = isT3 ? 4.8 : 5.2; // crisp repeating beaded oval chain-links (~8-9 links along beam!)
    const alphaScale = frame === 8 ? 0.94 : 1.0;
    const phaseBase = (frame - 6) * 2.15;
    const impactScale = (frame === 6 ? 0.84 : frame === 7 ? 1.06 : 0.95) * (isT3 ? 0.72 : 1.0);
    const ringExpand = frame === 6 ? 0.0 : frame === 7 ? 0.42 : 0.98;
    const bulbR = (frame === 6 ? 1.52 : frame === 7 ? 1.44 : 1.22) * (isT3 ? 0.78 : 1.0);

    const beams = buildBeams(desiredReach, 0, isT3 ? 6.8 : 7.5);

    // Wide ambient cyan glow around the emitter cluster
    drawPlasmaRadialBloom(g, muzzleX, muzzleY, isT3 ? 7.6 : 6.8, [6, 198, 222, 112], alphaScale, 2.25);

    // Pass 1: Soft outer glow + lush scalloped electric-cyan plasma sheaths for ALL beams
    for (const b of beams) {
      drawPlasmaBeamSheath(
        g,
        b.ox,
        b.oy,
        b.ex,
        b.ey,
        baseHalfW,
        waveLen,
        phaseBase + b.idx * 0.95,
        alphaScale,
        true
      );
    }

    // Pass 2: Crisp twin counter-phase braided double-helix chain-link strands for ALL beams
    for (const b of beams) {
      drawPlasmaBraidedHelix(
        g,
        b.ox,
        b.oy,
        b.ex,
        b.ey,
        helixAmp,
        waveLen,
        phaseBase + b.idx * 0.95,
        alphaScale,
        b.idx * 11.3 + frame * 3.1,
        true
      );
    }

    // Pass 3: Slim razor-hot pure-white filament cores + distinct pulsing nodal crossover stars
    for (const b of beams) {
      drawPlasmaCoreAndNodes(
        g,
        b.ox,
        b.oy,
        b.ex,
        b.ey,
        coreHalfW,
        waveLen,
        phaseBase + b.idx * 0.95,
        alphaScale
      );
    }

    // Pass 4: Luminous incandescent emitter bulbs at each split lens
    for (const b of beams) {
      drawPlasmaMuzzleBulb(g, b.ox, b.oy, b.aux, b.auy, bulbR, alphaScale, b.idx * 4.7 + frame, false);
    }

    // Pass 5: Terminal impact shockwave bursts (concentric rings + recoil splash curls + organic back-spray sparks)
    for (const b of beams) {
      drawPlasmaImpactBurst(
        g,
        b.ex,
        b.ey,
        b.aux,
        b.auy,
        impactScale,
        frame,
        b.idx * 17.3 + 2.5,
        alphaScale,
        ringExpand
      );
    }
  } else {
    // Frames 9..11: Beams taper into dissipating braided afterglow, expanding impact rings & drifting cyan sparks
    const fade = frame === 9 ? 0.68 : frame === 10 ? 0.38 : 0.19;
    const helixAmp = (frame === 9 ? 1.32 : frame === 10 ? 1.05 : 0.78) * (isT3 ? 0.75 : 1.0);
    const baseHalfW = helixAmp * (frame === 9 ? 0.74 : frame === 10 ? 0.56 : 0.42);
    const coreHalfW = (frame === 9 ? 0.2 : 0.14) * (isT3 ? 0.85 : 1.0);
    const startOffset = frame === 9 ? 3.2 : frame === 10 ? 10.5 : 18.0;
    const waveLen = isT3 ? 5.0 : 5.4;
    const phaseBase = (frame - 6) * 2.15;
    const beams = buildBeams(49.5, startOffset, isT3 ? 6.8 : 7.5);

    for (const b of beams) {
      drawPlasmaBeamSheath(g, b.ox, b.oy, b.ex, b.ey, baseHalfW, waveLen, phaseBase + b.idx * 0.95, fade, false);
    }
    if (frame <= 10) {
      for (const b of beams) {
        drawPlasmaBraidedHelix(
          g,
          b.ox,
          b.oy,
          b.ex,
          b.ey,
          helixAmp,
          waveLen,
          phaseBase + b.idx * 0.95,
          fade * 0.92,
          b.idx * 11.3 + frame * 3.1,
          false
        );
      }
    }
    for (const b of beams) {
      drawPlasmaCoreAndNodes(g, b.ox, b.oy, b.ex, b.ey, coreHalfW, waveLen, phaseBase + b.idx * 0.95, fade * 0.88);
    }

    if (frame === 9) {
      drawPlasmaRadialBloom(g, muzzleX, muzzleY, 3.6, [24, 224, 246, 118], 0.55, 2.0);
    }
    for (const b of beams) {
      const expand = (frame - 8) * 1.1;
      const ringScale = isT3 ? 0.72 : 1.0;
      if (frame <= 10) {
        drawPlasmaSegmentedRing(
          g,
          b.ex,
          b.ey,
          (3.1 + expand) * ringScale,
          [48, 238, 255, Math.round(150 * fade)],
          frame * 1.1 + b.idx,
          4,
          -0.05 + (frame - 9) * 0.25
        );
      }
      const backAng = Math.atan2(-b.auy, -b.aux);
      const count = frame === 9 ? 6 : frame === 10 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const hA = plasmaHash(b.idx * 9.7 + i * 13.3);
        const hD = plasmaHash(b.idx * 4.3 + i * 19.1);
        const fa = backAng + (i % 2 === 0 ? -1 : 1) * (0.35 + hA * 1.35);
        const r = (3.4 + hD * 2.8 + expand * 1.25) * ringScale;
        const sx0 = b.ex + Math.cos(fa) * r;
        const sy0 = b.ey + Math.sin(fa) * r;
        const sx1 = sx0 + Math.cos(fa) * (0.72 * ringScale);
        const sy1 = sy0 + Math.sin(fa) * (0.72 * ringScale);
        drawPlasmaThin1PxLine(g, sx0 * sc, sy0 * sc, sx1 * sc, sy1 * sc, [92, 248, 255, Math.round(215 * fade)]);
      }
    }
  }

  const canvas = g.toCanvas();
  plasmaVolleyCache.set(key, canvas);
  return canvas;
}

const strider6TileCache = new Map<string, Volley6TileFrame>();

/**
 * Full 6-tile combat renderer for ==>'s Super Tri/Penta Plasma Volley (both T1 3-beam and T3 5-beam).
 * Renders braided electric-cyan double-helix beams extending all the way to the 6-tile tips (~125.5 bp).
 */
export function drawStriderPlasmaVolley6TileBoardEffect(
  rawFrame: number,
  baseAngleRad: number,
  rayAnglesRad: readonly number[],
  rayLengthsBp: readonly number[],
  spreadTier: 1 | 3 = 1
): Volley6TileFrame {
  const frame = ((rawFrame % 12) + 12) % 12;
  const widthBp = 160;
  const heightBp = 112;
  const widthPx = 500;
  const heightPx = 350;
  const originBpX = 16;
  const originBpY = 56;

  const isT3 = spreadTier === 3;
  const fallbackRel = isT3 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.17, 0, 0.17];
  const relAngles = (rayAnglesRad.length > 0 ? rayAnglesRad : fallbackRel).map((ang) => {
    const raw = rayAnglesRad.length > 0 ? normalizeAngleDiff(ang, baseAngleRad) : ang;
    return Math.round(raw * 1000) / 1000;
  });
  const normLengths = relAngles.map((_, i) => {
    const len = rayLengthsBp[i] ?? 125.5;
    return Math.max(12, Math.min(138, Math.round(len * 2) / 2));
  });

  const key = `strider6_${spreadTier}_${frame}_${relAngles.join(',')}_${normLengths.join(',')}`;
  const cached = strider6TileCache.get(key);
  if (cached) return cached;
  if (strider6TileCache.size > 360) strider6TileCache.clear();

  const g = new ScaledPixelGrid(widthPx, heightPx, widthBp);
  const sc = g.scale;

  const lensOffsets = isT3 ? [-1.5, -0.75, 0, 0.75, 1.5] : [-1.05, 0, 1.05];

  interface Beam6Spec {
    idx: number;
    ox: number;
    oy: number;
    ex: number;
    ey: number;
    aux: number;
    auy: number;
    len: number;
  }

  const buildBeams = (reachFrac: number, startOffset = 0): Beam6Spec[] =>
    relAngles.map((a, idx) => {
      const aux = Math.cos(a);
      const auy = Math.sin(a);
      const lensLat =
        lensOffsets[idx] ??
        ((idx - (relAngles.length - 1) / 2) * (isT3 ? 0.75 : 1.05));
      const bx = originBpX;
      const by = originBpY + lensLat;
      const desiredLen = Math.max(2, normLengths[idx] * reachFrac);
      const maxX = widthBp - 6.5;
      const maxY = heightBp - 6.5;
      let clamped = desiredLen;
      if (aux > 1e-4) clamped = Math.min(clamped, (maxX - bx) / aux);
      if (auy > 1e-4) clamped = Math.min(clamped, (maxY - by) / auy);
      else if (auy < -1e-4) clamped = Math.min(clamped, (6.5 - by) / auy);
      const ox = bx + aux * startOffset;
      const oy = by + auy * startOffset;
      const effLen = Math.max(1.2, clamped - startOffset);
      return {
        idx,
        ox,
        oy,
        ex: ox + aux * effLen,
        ey: oy + auy * effLen,
        aux,
        auy,
        len: effLen,
      };
    });

  if (frame <= 2) {
    if (frame >= 1) {
      drawPlasmaRadialBloom(g, originBpX, originBpY, frame === 1 ? 3.2 : 4.8, [12, 220, 238, 80], 1, 2.2);
      const speckCount = frame === 1 ? 4 : 6;
      for (let i = 0; i < speckCount; i++) {
        const a = (i - (speckCount - 1) / 2) * 0.95 + frame * 0.38;
        const r = frame === 1 ? 2.6 : 1.75;
        plasmaAddPx(
          g,
          Math.round((originBpX + Math.cos(a) * r) * sc),
          Math.round((originBpY + Math.sin(a) * r) * sc),
          120,
          250,
          255,
          frame === 1 ? 155 : 225
        );
      }
    }
  } else if (frame >= 3 && frame <= 5) {
    const chargeFade = frame === 3 ? 0.48 : frame === 4 ? 0.74 : 0.98;
    const reachFrac = frame === 3 ? 0.28 : frame === 4 ? 0.62 : 1.0;
    const bulbR = frame === 3 ? 0.68 : frame === 4 ? 0.92 : 1.22;
    const beams = buildBeams(reachFrac, 0);

    drawPlasmaRadialBloom(g, originBpX, originBpY, 4.4 + (frame - 3) * 1.2, [8, 208, 228, 92], chargeFade, 2.2);

    for (const b of beams) {
      drawPlasmaThin1PxLine(
        g,
        (b.ox + b.aux * 0.9) * sc,
        (b.oy + b.auy * 0.9) * sc,
        b.ex * sc,
        b.ey * sc,
        [52, 242, 255, Math.round(125 * chargeFade)]
      );
      if (frame >= 4) {
        const beadD = b.len * (frame === 4 ? 0.55 : 0.72);
        drawPlasmaRadialBloom(g, b.ox + b.aux * beadD, b.oy + b.auy * beadD, 0.9, PLASMA_VOLLEY_PAL.paleIce, chargeFade * 0.75, 1.8);
      }
      drawPlasmaMuzzleBulb(g, b.ox, b.oy, b.aux, b.auy, bulbR * (isT3 ? 0.82 : 1.0), chargeFade, b.idx * 5.1 + frame, false);
    }

    if (frame === 5) {
      drawPlasmaSegmentedRing(g, originBpX, originBpY, isT3 ? 3.2 : 2.6, [142, 252, 255, 178], 1.2, 3, -0.35);
    }
  } else if (frame >= 6 && frame <= 8) {
    const reachFrac = frame === 6 ? 0.78 : 1.0;
    const helixAmp = (frame === 6 ? 1.56 : frame === 7 ? 1.82 : 1.56) * (isT3 ? 0.75 : 1.0);
    const baseHalfW = helixAmp * 0.94;
    const coreHalfW = (frame === 6 ? 0.28 : frame === 7 ? 0.34 : 0.27) * (isT3 ? 0.84 : 1.0);
    const waveLen = isT3 ? 5.2 : 5.6;
    const alphaScale = frame === 8 ? 0.94 : 1.0;
    const phaseBase = (frame - 6) * 2.15;
    const impactScale = (frame === 6 ? 0.84 : frame === 7 ? 1.06 : 0.95) * (isT3 ? 0.72 : 1.0);
    const ringExpand = frame === 6 ? 0.0 : frame === 7 ? 0.42 : 0.98;
    const bulbR = (frame === 6 ? 1.52 : frame === 7 ? 1.44 : 1.22) * (isT3 ? 0.78 : 1.0);

    const beams = buildBeams(reachFrac, 0);

    drawPlasmaRadialBloom(g, originBpX, originBpY, isT3 ? 7.6 : 6.8, [6, 198, 222, 112], alphaScale, 2.25);

    for (const b of beams) {
      drawPlasmaBeamSheath(g, b.ox, b.oy, b.ex, b.ey, baseHalfW, waveLen, phaseBase + b.idx * 0.95, alphaScale, true);
    }
    for (const b of beams) {
      drawPlasmaBraidedHelix(g, b.ox, b.oy, b.ex, b.ey, helixAmp, waveLen, phaseBase + b.idx * 0.95, alphaScale, b.idx * 11.3 + frame * 3.1, true);
    }
    for (const b of beams) {
      drawPlasmaCoreAndNodes(g, b.ox, b.oy, b.ex, b.ey, coreHalfW, waveLen, phaseBase + b.idx * 0.95, alphaScale);
    }
    for (const b of beams) {
      drawPlasmaMuzzleBulb(g, b.ox, b.oy, b.aux, b.auy, bulbR, alphaScale, b.idx * 4.7 + frame, false);
    }
    for (const b of beams) {
      drawPlasmaImpactBurst(g, b.ex, b.ey, b.aux, b.auy, impactScale, frame, b.idx * 17.3 + 2.5, alphaScale, ringExpand);
    }
  } else {
    const fade = frame === 9 ? 0.68 : frame === 10 ? 0.38 : 0.19;
    const helixAmp = (frame === 9 ? 1.32 : frame === 10 ? 1.05 : 0.78) * (isT3 ? 0.75 : 1.0);
    const baseHalfW = helixAmp * (frame === 9 ? 0.74 : frame === 10 ? 0.56 : 0.42);
    const coreHalfW = (frame === 9 ? 0.2 : 0.14) * (isT3 ? 0.85 : 1.0);
    const avgLen = normLengths[0] ?? 125.5;
    const startOffset = avgLen * (frame === 9 ? 0.08 : frame === 10 ? 0.28 : 0.48);
    const waveLen = isT3 ? 5.2 : 5.6;
    const phaseBase = (frame - 6) * 2.15;
    const beams = buildBeams(1.0, startOffset);

    for (const b of beams) {
      drawPlasmaBeamSheath(g, b.ox, b.oy, b.ex, b.ey, baseHalfW, waveLen, phaseBase + b.idx * 0.95, fade, false);
    }
    if (frame <= 10) {
      for (const b of beams) {
        drawPlasmaBraidedHelix(g, b.ox, b.oy, b.ex, b.ey, helixAmp, waveLen, phaseBase + b.idx * 0.95, fade * 0.92, b.idx * 11.3 + frame * 3.1, false);
      }
    }
    for (const b of beams) {
      drawPlasmaCoreAndNodes(g, b.ox, b.oy, b.ex, b.ey, coreHalfW, waveLen, phaseBase + b.idx * 0.95, fade * 0.88);
    }
    if (frame === 9) {
      drawPlasmaRadialBloom(g, originBpX, originBpY, 3.6, [24, 224, 246, 118], 0.55, 2.0);
    }
    for (const b of beams) {
      const expand = (frame - 8) * 1.1;
      const ringScale = isT3 ? 0.72 : 1.0;
      if (frame <= 10) {
        drawPlasmaSegmentedRing(
          g,
          b.ex,
          b.ey,
          (3.1 + expand) * ringScale,
          [48, 238, 255, Math.round(150 * fade)],
          frame * 1.1 + b.idx,
          4,
          -0.05 + (frame - 9) * 0.25
        );
      }
      const backAng = Math.atan2(-b.auy, -b.aux);
      const count = frame === 9 ? 6 : frame === 10 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const hA = plasmaHash(b.idx * 9.7 + i * 13.3);
        const hD = plasmaHash(b.idx * 4.3 + i * 19.1);
        const fa = backAng + (i % 2 === 0 ? -1 : 1) * (0.35 + hA * 1.35);
        const r = (3.4 + hD * 2.8 + expand * 1.25) * ringScale;
        const sx0 = b.ex + Math.cos(fa) * r;
        const sy0 = b.ey + Math.sin(fa) * r;
        const sx1 = sx0 + Math.cos(fa) * (0.72 * ringScale);
        const sy1 = sy0 + Math.sin(fa) * (0.72 * ringScale);
        drawPlasmaThin1PxLine(g, sx0 * sc, sy0 * sc, sx1 * sc, sy1 * sc, [92, 248, 255, Math.round(215 * fade)]);
      }
    }
  }

  const out: Volley6TileFrame = {
    canvas: g.toCanvas(),
    originBpX,
    originBpY,
    widthBp,
    heightBp,
  };
  strider6TileCache.set(key, out);
  return out;
}

// -------------------------------------------------------------
// Z4P PASSIVE: CHAIN LIGHTNING (200x200 Target-Anchored Hop Arcs)
// Inspired by sharp chiseled S-curved whip lightning: pure white tapered core,
// tight electric-cyan bloom, jagged triangular elbow spurs, hairline spiderweb
// sub-tendrils bridging concave bends, and subtle glowing base spark motes.
// -------------------------------------------------------------
const ZAP_VFX_PAL = {
  whiteCore: [255, 255, 255, 255] as ColorRGBA,
  iceCyan: [207, 250, 254, 248] as ColorRGBA, // #cffafe
  cyanHi: [165, 243, 252, 245] as ColorRGBA,  // #a5f3fc
  cyanBright: [103, 232, 249, 240] as ColorRGBA, // #67e8f9
  cyanCore: [34, 211, 238, 232] as ColorRGBA, // #22d3ee
  cyanMid: [6, 182, 212, 198] as ColorRGBA,   // #06b6d4
  cyanDeep: [8, 145, 178, 142] as ColorRGBA,  // #0891b2
  subArcBlue: [56, 189, 248, 224] as ColorRGBA, // #38bdf8 hairline spiderweb tendril
  // Legacy aliases kept for concise helper calls
  yellowHi: [165, 243, 252, 246] as ColorRGBA,
  goldMid: [34, 211, 238, 236] as ColorRGBA,
  tealMid: [6, 182, 212, 200] as ColorRGBA,
  tealDeep: [8, 145, 178, 148] as ColorRGBA,
};

interface WhipPoint {
  x: number;
  y: number;
  w: number;
  spike?: number;
  spikeSkew?: number;
}

interface Tri2D {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function makeTri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Tri2D {
  return {
    ax,
    ay,
    bx,
    by,
    cx,
    cy,
    minX: Math.min(ax, bx, cx),
    maxX: Math.max(ax, bx, cx),
    minY: Math.min(ay, by, cy),
    maxY: Math.max(ay, by, cy),
  };
}

function distToSegSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const dx = px - (ax + vx * t);
  const dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}

function pointInTri(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): boolean {
  const c1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const c2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
  const c3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
  return (c1 >= 0 && c2 >= 0 && c3 >= 0) || (c1 <= 0 && c2 <= 0 && c3 <= 0);
}

function distToTri(px: number, py: number, t: Tri2D): number {
  if (pointInTri(px, py, t.ax, t.ay, t.bx, t.by, t.cx, t.cy)) return 0;
  const d1 = distToSegSq(px, py, t.ax, t.ay, t.bx, t.by);
  const d2 = distToSegSq(px, py, t.bx, t.by, t.cx, t.cy);
  const d3 = distToSegSq(px, py, t.cx, t.cy, t.ax, t.ay);
  return Math.sqrt(Math.min(d1, d2, d3));
}

/**
 * Builds crisp chiseled ribbon quads (with pinched mid-spans) and sharp triangular
 * elbow spurs from an S-curved polyline of WhipPoints.
 */
function buildWhipTriangles(pts: WhipPoint[]): Tri2D[] {
  const tris: Tri2D[] = [];
  const n = pts.length;
  if (n < 2) return tris;

  const norms: Array<{ nx: number; ny: number }> = [];
  for (let i = 0; i < n; i++) {
    let tx = 0;
    let ty = 0;
    if (i > 0) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const l = Math.hypot(dx, dy) || 1;
      tx += dx / l;
      ty += dy / l;
    }
    if (i < n - 1) {
      const dx = pts[i + 1].x - pts[i].x;
      const dy = pts[i + 1].y - pts[i].y;
      const l = Math.hypot(dx, dy) || 1;
      tx += dx / l;
      ty += dy / l;
    }
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    norms.push({ nx: -ty, ny: tx });
  }

  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const n0 = norms[i];
    const n1 = norms[i + 1];
    const segDx = p1.x - p0.x;
    const segDy = p1.y - p0.y;
    const segL = Math.hypot(segDx, segDy);
    if (segL < 0.05) continue;

    // Slight waist pinch in the middle of each span so elbows flare sharply
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    const snx = -segDy / segL;
    const sny = segDx / segL;
    const midW = Math.max(0.04, (p0.w + p1.w) * 0.34);

    const l0x = p0.x + n0.nx * p0.w;
    const l0y = p0.y + n0.ny * p0.w;
    const r0x = p0.x - n0.nx * p0.w;
    const r0y = p0.y - n0.ny * p0.w;

    const lmx = midX + snx * midW;
    const lmy = midY + sny * midW;
    const rmx = midX - snx * midW;
    const rmy = midY - sny * midW;

    const l1x = p1.x + n1.nx * p1.w;
    const l1y = p1.y + n1.ny * p1.w;
    const r1x = p1.x - n1.nx * p1.w;
    const r1y = p1.y - n1.ny * p1.w;

    tris.push(makeTri(l0x, l0y, r0x, r0y, rmx, rmy));
    tris.push(makeTri(l0x, l0y, rmx, rmy, lmx, lmy));
    tris.push(makeTri(lmx, lmy, rmx, rmy, r1x, r1y));
    tris.push(makeTri(lmx, lmy, r1x, r1y, l1x, l1y));
  }

  // Sharp chiseled outward triangular barbs at interior bends
  for (let i = 1; i < n - 1; i++) {
    const spike = pts[i].spike ?? 0;
    if (spike <= 0.05) continue;
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const inDx = curr.x - prev.x;
    const inDy = curr.y - prev.y;
    const inL = Math.hypot(inDx, inDy) || 1;
    const uxIn = inDx / inL;
    const uyIn = inDy / inL;

    const outDx = next.x - curr.x;
    const outDy = next.y - curr.y;
    const outL = Math.hypot(outDx, outDy) || 1;
    const uxOut = outDx / outL;
    const uyOut = outDy / outL;

    let bx = uxIn - uxOut;
    let by = uyIn - uyOut;
    let bl = Math.hypot(bx, by);
    if (bl < 0.08) {
      bx = norms[i].nx * (i % 2 === 0 ? 1 : -1);
      by = norms[i].ny * (i % 2 === 0 ? 1 : -1);
      bl = Math.hypot(bx, by) || 1;
    }
    const outUx = bx / bl;
    const outUy = by / bl;

    const skew = pts[i].spikeSkew ?? 0.22;
    let axDir = outUx - uxIn * skew;
    let ayDir = outUy - uyIn * skew;
    const al = Math.hypot(axDir, ayDir) || 1;
    axDir /= al;
    ayDir /= al;

    const tipDist = curr.w + spike;
    const apexX = curr.x + axDir * tipDist;
    const apexY = curr.y + ayDir * tipDist;
    const baseSpan = Math.max(0.32, curr.w * 1.45 + spike * 0.32);
    const b1x = curr.x - uxIn * Math.min(inL * 0.45, baseSpan) + outUx * (curr.w * 0.35);
    const b1y = curr.y - uyIn * Math.min(inL * 0.45, baseSpan) + outUy * (curr.w * 0.35);
    const b2x = curr.x + uxOut * Math.min(outL * 0.45, baseSpan) + outUx * (curr.w * 0.35);
    const b2y = curr.y + uyOut * Math.min(outL * 0.45, baseSpan) + outUy * (curr.w * 0.35);

    tris.push(makeTri(apexX, apexY, b1x, b1y, curr.x, curr.y));
    tris.push(makeTri(apexX, apexY, curr.x, curr.y, b2x, b2y));
  }

  return tris;
}

/**
 * Seamless SDF rasterizer for spiked lightning polygons: renders a pure blinding white
 * core tightly hugged by luminous electric-cyan bloom (#cffafe -> #22d3ee -> #06b6d4 -> #0891b2)
 * with zero alpha-overlap seams across miter joints.
 */
function rasterizeSpikedLightningTris(
  g: ScaledPixelGrid,
  tris: Tri2D[],
  glowRadius: number,
  alphaScale: number
): void {
  if (tris.length === 0 || alphaScale <= 0.02) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tris) {
    if (t.minX < minX) minX = t.minX;
    if (t.maxX > maxX) maxX = t.maxX;
    if (t.minY < minY) minY = t.minY;
    if (t.maxY > maxY) maxY = t.maxY;
  }

  const s = g.scale;
  const px0 = Math.max(0, Math.floor((minX - glowRadius) * s));
  const px1 = Math.min(g.grid.w - 1, Math.ceil((maxX + glowRadius) * s));
  const py0 = Math.max(0, Math.floor((minY - glowRadius) * s));
  const py1 = Math.min(g.grid.h - 1, Math.ceil((maxY + glowRadius) * s));

  const rimEnd = Math.max(0.16, glowRadius * 0.16);
  const midEnd = Math.max(0.45, glowRadius * 0.56);

  for (let py = py0; py <= py1; py++) {
    const by = (py + 0.5) / s;
    for (let px = px0; px <= px1; px++) {
      const bx = (px + 0.5) / s;
      let minD = glowRadius;

      for (let i = 0; i < tris.length; i++) {
        const t = tris[i];
        if (
          bx < t.minX - minD ||
          bx > t.maxX + minD ||
          by < t.minY - minD ||
          by > t.maxY + minD
        ) {
          continue;
        }
        const d = distToTri(bx, by, t);
        if (d < minD) {
          minD = d;
          if (minD === 0) break;
        }
      }

      if (minD >= glowRadius) continue;

      if (minD === 0) {
        const a = Math.round(255 * alphaScale);
        if (a >= 252) {
          g.grid.set(px, py, [255, 255, 255, 255]);
        } else {
          g.grid.blend(px, py, [255, 255, 255, a]);
        }
      } else if (minD <= rimEnd) {
        const k = minD / rimEnd;
        const r = Math.round(255 - k * 90);
        const gr = Math.round(255 - k * 12);
        const b = Math.round(255 - k * 3);
        const a = Math.round((250 - k * 25) * alphaScale);
        g.grid.blend(px, py, [r, gr, b, a]);
      } else if (minD <= midEnd) {
        const k = (minD - rimEnd) / Math.max(0.01, midEnd - rimEnd);
        const r = Math.round(145 - k * 111);
        const gr = Math.round(240 - k * 35);
        const b = Math.round(252 - k * 14);
        const a = Math.round((222 - k * 112) * alphaScale);
        g.grid.blend(px, py, [r, gr, b, a]);
      } else {
        const k = (minD - midEnd) / Math.max(0.01, glowRadius - midEnd);
        const falloff = Math.pow(1 - k, 1.65);
        const a = Math.round(108 * falloff * alphaScale);
        if (a >= 4) {
          const r = Math.round(18 - k * 10);
          const gr = Math.round(188 - k * 45);
          const b = Math.round(224 - k * 46);
          g.grid.blend(px, py, [r, gr, b, a]);
        }
      }
    }
  }
}

/**
 * Hairline jagged cyan spiderweb tendrils bridging across the concave inside of
 * bends and lightly lacing around the white core, just like the reference image.
 */
function drawSpiderwebTendrils(
  g: ScaledPixelGrid,
  pts: WhipPoint[],
  seed: number,
  alphaScale: number,
  dense = false
): void {
  if (pts.length < 3 || alphaScale <= 0.12) return;
  const subCol: ColorRGBA = [
    56,
    189,
    248,
    Math.max(16, Math.min(245, Math.round(218 * alphaScale))),
  ];
  const hiCol: ColorRGBA = [
    103,
    232,
    249,
    Math.max(16, Math.min(245, Math.round(225 * alphaScale))),
  ];

  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    const sx = pPrev.x + (pCurr.x - pPrev.x) * 0.36;
    const sy = pPrev.y + (pCurr.y - pPrev.y) * 0.36;
    const ex = pCurr.x + (pNext.x - pCurr.x) * 0.64;
    const ey = pCurr.y + (pNext.y - pCurr.y) * 0.64;

    const cdx = ex - sx;
    const cdy = ey - sy;
    const clen = Math.hypot(cdx, cdy);
    if (clen < 0.7) continue;

    // Pull midpoint slightly toward concave interior away from pCurr
    const toCurrX = pCurr.x - (sx + ex) * 0.5;
    const toCurrY = pCurr.y - (sy + ey) * 0.5;
    const m1x = sx + cdx * 0.35 - toCurrX * (0.28 + Math.sin(seed * 3.1 + i) * 0.18);
    const m1y = sy + cdy * 0.35 - toCurrY * (0.28 + Math.cos(seed * 2.7 + i) * 0.18);
    const m2x = sx + cdx * 0.68 + toCurrX * (0.14 * Math.cos(seed * 4.3 + i));
    const m2y = sy + cdy * 0.68 + toCurrY * (0.14 * Math.sin(seed * 3.9 + i));

    const col = i % 2 === 0 ? subCol : hiCol;
    g.line(clampBp(sx, 0.5, 63.5), clampBp(sy, 0.5, 63.5), clampBp(m1x, 0.5, 63.5), clampBp(m1y, 0.5, 63.5), col);
    g.line(clampBp(m1x, 0.5, 63.5), clampBp(m1y, 0.5, 63.5), clampBp(m2x, 0.5, 63.5), clampBp(m2y, 0.5, 63.5), col);
    g.line(clampBp(m2x, 0.5, 63.5), clampBp(m2y, 0.5, 63.5), clampBp(ex, 0.5, 63.5), clampBp(ey, 0.5, 63.5), col);

    if (dense && i % 2 === 1) {
      // Secondary outer hairline cross-web
      const ox = pCurr.x + toCurrX * 0.52;
      const oy = pCurr.y + toCurrY * 0.52;
      g.line(clampBp(sx, 0.5, 63.5), clampBp(sy, 0.5, 63.5), clampBp(ox, 0.5, 63.5), clampBp(oy, 0.5, 63.5), hiCol);
      g.line(clampBp(ox, 0.5, 63.5), clampBp(oy, 0.5, 63.5), clampBp(ex, 0.5, 63.5), clampBp(ey, 0.5, 63.5), subCol);
    }
  }
}

/**
 * Small crisp glowing cyan-white spark motes clustered subtly around a lightning strike tip.
 */
function drawLightningTipMotes(
  g: ScaledPixelGrid,
  x: number,
  y: number,
  count: number,
  radius: number,
  seed: number,
  alphaScale: number
): void {
  if (alphaScale <= 0.08) return;
  for (let i = 0; i < count; i++) {
    const a = seed * 2.1 + (i / count) * Math.PI * 2 + (i % 2) * 0.35;
    const r = radius * (0.42 + ((i * 7 + Math.floor(seed * 3)) % 5) * 0.14);
    const mx = clampBp(x + Math.cos(a) * r, 0.6, 63.4);
    const my = clampBp(y + Math.sin(a) * r * 0.62 + (i % 2 === 0 ? 0.2 : -0.35), 0.6, 63.4);
    const haloCol: ColorRGBA = [34, 211, 238, Math.round(125 * alphaScale)];
    const coreCol: ColorRGBA =
      i % 2 === 0
        ? [255, 255, 255, Math.round(240 * alphaScale)]
        : [165, 243, 252, Math.round(225 * alphaScale)];
    g.blend(clampBp(mx - 0.32, 0.5, 63.5), my, haloCol);
    g.blend(clampBp(mx + 0.32, 0.5, 63.5), my, haloCol);
    g.blend(mx, clampBp(my - 0.32, 0.5, 63.5), haloCol);
    g.blend(mx, my, coreCol);
  }
}

interface WhipBoltOptions {
  baseW?: number;
  swayAmp?: number;
  spikeScale?: number;
  glowRadius?: number;
  alphaScale?: number;
  taperTip?: boolean;
  tStart?: number;
  tEnd?: number;
  denseWeb?: boolean;
  tipMotes?: number;
}

/**
 * Generates an S-curved variable-width spiked whip bolt between (x0, y0) and (x1, y1),
 * matching the signature aesthetic of the reference bolt: sweeping S-curve, sharp flared
 * triangular elbows, razor-thin tapered tip, electric-cyan glow, and spiderweb sub-tendrils.
 */
function drawWhipLightningBolt(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  opts: WhipBoltOptions = {}
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.45) return;

  const baseW = opts.baseW ?? 0.34;
  const swayAmp = opts.swayAmp ?? Math.min(3.2, Math.max(0.75, len * 0.14));
  const spikeScale = opts.spikeScale ?? 1.0;
  const glowRadius = opts.glowRadius ?? Math.max(0.85, baseW * 2.9);
  const alphaScale = opts.alphaScale ?? 1.0;
  const taperTip = opts.taperTip ?? true;
  const tStart = opts.tStart ?? 0;
  const tEnd = opts.tEnd ?? 1;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const bpW = g.grid.w / g.scale;
  const bpH = g.grid.h / g.scale;
  const clampX = (v: number) => Math.max(0.4, Math.min(bpW - 0.4, v));
  const clampY = (v: number) => Math.max(0.4, Math.min(bpH - 0.4, v));

  const segs = Math.max(4, Math.min(8, Math.round(len * 0.36) + 2));
  const fullPts: WhipPoint[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const isEnd = i === 0 || i === segs;
    // Macro sweeping S-curve + alternating sharp bend kick
    const sCurve = Math.sin(t * Math.PI * 1.85 + seed * 1.3) * 0.72;
    const zigKick = (i % 2 === 0 ? 1 : -1) * (0.42 + 0.25 * Math.sin(seed * 2.9 + i * 1.7));
    const env = isEnd ? 0 : Math.sin(t * Math.PI * 0.94 + 0.06);
    const offset = (sCurve + zigKick * 0.65) * swayAmp * env;

    // Slight longitudinal fold at big elbows for sharp backwards hook silhouette
    const fold = isEnd ? 0 : Math.cos(seed * 2.1 + i * 2.4) * swayAmp * 0.18 * env;

    let w = baseW * (0.96 - 0.35 * t);
    if (taperTip) {
      if (i === segs) w = 0.03;
      else if (i === segs - 1) w = baseW * 0.42;
      else if (i === 1 || i === 2) w = baseW * 1.12;
    }

    const spike = isEnd
      ? 0
      : (baseW * 1.55 + swayAmp * 0.32) * spikeScale * (0.75 + 0.45 * ((i + Math.floor(seed)) % 2));

    fullPts.push({
      x: clampX(x0 + dx * t + ux * fold + px * offset),
      y: clampY(y0 + dy * t + uy * fold + py * offset),
      w,
      spike,
      spikeSkew: (i % 2 === 0 ? 0.26 : -0.18),
    });
  }

  // Slice polyline cleanly if partial reach [tStart, tEnd] is requested
  let activePts: WhipPoint[];
  if (tStart <= 0.01 && tEnd >= 0.99) {
    activePts = fullPts;
  } else {
    activePts = [];
    const totalSegs = fullPts.length - 1;
    const fStart = Math.max(0, Math.min(totalSegs, tStart * totalSegs));
    const fEnd = Math.max(fStart + 0.05, Math.min(totalSegs, tEnd * totalSegs));
    const idx0 = Math.floor(fStart);
    const frac0 = fStart - idx0;
    const pA = fullPts[idx0];
    const pB = fullPts[Math.min(totalSegs, idx0 + 1)];
    activePts.push({
      x: pA.x + (pB.x - pA.x) * frac0,
      y: pA.y + (pB.y - pA.y) * frac0,
      w: pA.w + (pB.w - pA.w) * frac0,
      spike: 0,
    });
    for (let i = idx0 + 1; i <= Math.floor(fEnd); i++) {
      if (i > fStart && i < fEnd) {
        activePts.push({ ...fullPts[i] });
      }
    }
    const idx1 = Math.min(totalSegs - 1, Math.floor(fEnd));
    const frac1 = fEnd - idx1;
    const qA = fullPts[idx1];
    const qB = fullPts[Math.min(totalSegs, idx1 + 1)];
    activePts.push({
      x: qA.x + (qB.x - qA.x) * frac1,
      y: qA.y + (qB.y - qA.y) * frac1,
      w: taperTip ? 0.03 : qA.w + (qB.w - qA.w) * frac1,
      spike: 0,
    });
  }

  const tris = buildWhipTriangles(activePts);
  rasterizeSpikedLightningTris(g, tris, glowRadius, alphaScale);
  drawSpiderwebTendrils(g, activePts, seed, alphaScale * 0.92, opts.denseWeb ?? false);

  if ((opts.tipMotes ?? 0) > 0) {
    const tip = activePts[activePts.length - 1];
    drawLightningTipMotes(g, tip.x, tip.y, opts.tipMotes!, 2.2, seed, alphaScale);
  }
}

function drawBoardLightningArc(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  amp: number,
  alphaScale: number,
  thick = false
): void {
  drawWhipLightningBolt(g, x0, y0, x1, y1, seed, {
    baseW: thick ? 0.42 : 0.24,
    swayAmp: Math.max(0.75, amp * 1.25),
    spikeScale: thick ? 1.15 : 0.92,
    glowRadius: thick ? 1.35 : 0.95,
    alphaScale,
    taperTip: true,
    denseWeb: thick,
  });
}

const chainLightningCache = new Map<string, HTMLCanvasElement>();

function drawElectricImpactBurst(
  g: ScaledPixelGrid,
  x: number,
  y: number,
  radius: number,
  alphaScale = 1.0
): void {
  const tint = (c: ColorRGBA, mult = 1): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(10, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];
  g.ellipse(x, y, radius * 1.08, radius * 0.65, tint(ZAP_VFX_PAL.cyanDeep, 0.85), true);
  g.ellipse(x, y, radius * 0.82, radius * 0.5, tint(ZAP_VFX_PAL.cyanMid, 0.92), true);
  g.ring(x, y, radius * 0.96, radius * 0.56, 0.55, tint(ZAP_VFX_PAL.cyanBright), true);
  g.ellipse(x, y - 0.45, radius * 0.46, radius * 0.34, tint(ZAP_VFX_PAL.iceCyan), true);
  g.ellipse(
    x,
    y - 0.55,
    Math.max(0.75, radius * 0.28),
    Math.max(0.55, radius * 0.22),
    tint(ZAP_VFX_PAL.whiteCore),
    true
  );

  // Chiseled spiked radial electric barbs snapping off the impact core
  const spikeCount = 6;
  const tris: Tri2D[] = [];
  for (let i = 0; i < spikeCount; i++) {
    const a = (i / spikeCount) * Math.PI * 2 + 0.32;
    const ux = Math.cos(a);
    const uy = Math.sin(a) * 0.72;
    const px = -uy;
    const py = ux;
    const reach = radius * (i % 2 === 0 ? 1.28 : 1.02);
    const baseR = radius * 0.24;
    const halfB = 0.28;
    tris.push(
      makeTri(
        clampBp(x + ux * baseR + px * halfB),
        clampBp(y + uy * baseR + py * halfB),
        clampBp(x + ux * baseR - px * halfB),
        clampBp(y + uy * baseR - py * halfB),
        clampBp(x + ux * reach),
        clampBp(y + uy * reach)
      )
    );
  }
  rasterizeSpikedLightningTris(g, tris, 0.95, alphaScale * 0.95);
  drawLightningTipMotes(g, x, y, 5, radius * 0.92, radius * 2.1, alphaScale);
}

function drawLightningChainStream(
  g: ScaledPixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tStart: number,
  tEnd: number,
  seed: number,
  alphaScale: number,
  thick = false
): void {
  const sy = y0 - 1.2 * (1 - tStart * 0.35);
  const ey = y1 - 1.0 * (1 - tEnd * 0.35);
  drawWhipLightningBolt(g, x0, sy, x1, ey, seed, {
    baseW: thick ? 0.44 : 0.26,
    swayAmp: thick ? 2.15 : 1.45,
    spikeScale: thick ? 1.2 : 0.95,
    glowRadius: thick ? 1.4 : 1.0,
    alphaScale,
    taperTip: true,
    tStart,
    tEnd,
    denseWeb: thick,
    tipMotes: tEnd >= 0.9 ? 3 : 0,
  });
  if (thick) {
    // Thin crackling companion sub-tendril arcing alongside the main spiked chain
    drawWhipLightningBolt(g, x0, sy + 0.5, x1, ey + 0.4, seed + 6.7, {
      baseW: 0.14,
      swayAmp: 2.5,
      spikeScale: 0.65,
      glowRadius: 0.72,
      alphaScale: alphaScale * 0.72,
      taperTip: true,
      tStart: Math.max(0, tStart - 0.04),
      tEnd,
      denseWeb: false,
    });
  }
}

function drawPixelLightningDischarge(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  scale: number,
  seed: number,
  alphaScale = 1.0
): void {
  const tint = (c: ColorRGBA, mult = 1): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(10, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];
  const r = Math.max(1.2, 3.8 * scale);
  g.ellipse(hx, hy + 0.2, r, r * 0.48, tint(ZAP_VFX_PAL.cyanDeep, 0.85), true);
  g.ring(hx, hy + 0.1, r * 0.98, r * 0.46, 0.55, tint(ZAP_VFX_PAL.cyanBright), true);
  g.ellipse(hx, hy - 0.5 * scale, r * 0.42, r * 0.3, tint(ZAP_VFX_PAL.iceCyan), true);
  g.ellipse(
    hx,
    hy - 0.65 * scale,
    Math.max(0.55, r * 0.24),
    Math.max(0.45, r * 0.18),
    tint(ZAP_VFX_PAL.whiteCore),
    true
  );

  // Flagship vertical S-curved spiked whip bolt plunging into the struck hex
  const boltH = 9.4 * scale;
  drawWhipLightningBolt(
    g,
    clampBp(hx + Math.sin(seed) * 1.4 * scale),
    clampBp(hy - boltH),
    hx,
    hy,
    seed * 2.1 + 1.4,
    {
      baseW: Math.max(0.22, 0.44 * scale),
      swayAmp: 1.95 * scale,
      spikeScale: 1.25,
      glowRadius: Math.max(0.9, 1.35 * scale),
      alphaScale,
      taperTip: true,
      denseWeb: scale > 0.72,
      tipMotes: scale > 0.5 ? 5 : 3,
    }
  );

  if (scale > 0.5) {
    const sideSign = Math.floor(seed) % 2 === 0 ? 1 : -1;
    drawWhipLightningBolt(
      g,
      clampBp(hx + sideSign * 2.2 * scale),
      clampBp(hy - boltH * 0.68),
      clampBp(hx + sideSign * 0.95 * scale),
      hy,
      seed * 3.3 + 4.8,
      {
        baseW: 0.18 * scale,
        swayAmp: 1.05 * scale,
        spikeScale: 0.95,
        glowRadius: 0.8 * scale,
        alphaScale: alphaScale * 0.82,
        taperTip: true,
      }
    );
  }
}

/**
 * Renders 1 frame (0..11) of Z4P's Passive: Chain Lightning Splash (200x200 Target-Anchored Spread).
 * Features sweeping S-curved spiked white-core lightning chains with tight electric-cyan bloom,
 * hairline spiderweb tendrils across concave bends, and needle-tip spark motes.
 */
export function drawZ4pChainLightningBoardEffect(
  rawFrame: number,
  travelDir: Direction8 = 'SE',
  spreadTier: 1 | 2 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `z4p_chain_v4_${spreadTier}_${travelDir}_${frame}`;
  const cached = chainLightningCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const travelRad = (DIRECTION_MAP[travelDir].degrees * Math.PI) / 180;
  const uxIn = Math.cos(travelRad);
  const uyIn = Math.sin(travelRad);

  const spreadCoords = getFireballSpreadHexes({ q: 0, r: 0 }, travelDir, spreadTier);
  const targets = spreadCoords.map((h, idx) => {
    const pt = hexToPixel(h, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: clampBp(cx + ux * HEX_BP_DIST),
      hy: clampBp(cy + uy * HEX_BP_DIST),
      isPrimaryRear: idx < 2,
    };
  });

  if (frame === 0) {
    // Frame 0: Incoming spiked whip bolt slams target hex + electric cyan detonation
    const sx = clampBp(cx - uxIn * 9.5);
    const sy = clampBp(cy - uyIn * 9.5 - 2.4);
    drawWhipLightningBolt(g, sx, sy, cx, cy - 0.5, 1.8, {
      baseW: 0.44,
      swayAmp: 1.75,
      spikeScale: 1.15,
      glowRadius: 1.35,
      alphaScale: 0.98,
      taperTip: true,
      denseWeb: true,
    });
    drawElectricImpactBurst(g, cx, cy, spreadTier === 2 ? 5.8 : 5.0, 1.0);
    for (const t of targets) {
      drawLightningChainStream(g, cx, cy, t.hx, t.hy, 0.04, 0.3, t.idx * 1.9 + 1.1, 0.9, false);
    }
  } else if (frame === 1) {
    // Frame 1: Primary cyan-white detonation + S-curved spiked whip chains surging outward
    drawElectricImpactBurst(g, cx, cy, spreadTier === 2 ? 7.2 : 6.4, 1.0);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.62 : 0.48;
      drawLightningChainStream(g, cx, cy, t.hx, t.hy, 0.06, reach, t.idx * 2.3 + 2.5, 1.0, true);
    }
  } else if (frame === 2) {
    // Frame 2: Chains whip deep toward spread hexes with sharp barbed elbows & cyan spiderwebs
    drawElectricImpactBurst(g, cx, cy, spreadTier === 2 ? 5.4 : 4.8, 0.85);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 0.92 : 0.78;
      drawLightningChainStream(g, cx, cy, t.hx, t.hy, 0.14, reach, t.idx * 2.7 + 4.1, 1.0, true);
    }
  } else if (frame === 3) {
    // Frame 3: Needle tips pierce every spread hex center with electric impact bursts!
    drawElectricImpactBurst(g, cx, cy, 3.8, 0.68);
    for (const t of targets) {
      const reach = t.isPrimaryRear ? 1.0 : 0.98;
      drawLightningChainStream(g, cx, cy, t.hx, t.hy, 0.3, reach, t.idx * 3.1 + 6.2, 0.98, true);
      drawElectricImpactBurst(g, t.hx, t.hy, t.isPrimaryRear ? 4.4 : 3.6, 0.96);
    }
  } else if (frame >= 4 && frame <= 8) {
    // Frames 4..8: Pure forward chains + vertical S-curved spiked whip bolts hammering struck hexes
    const centerScale = Math.max(0, 0.55 - (frame - 4) * 0.11);
    if (centerScale > 0.1) {
      drawElectricImpactBurst(g, cx, cy, 3.0, centerScale);
    }
    const dischargeScaleMap = [1.04, 1.18, 1.12, 0.98, 0.82];
    const pScale = dischargeScaleMap[frame - 4];

    for (const t of targets) {
      if (frame <= 5) {
        drawLightningChainStream(
          g,
          cx,
          cy,
          t.hx,
          t.hy,
          0.34 + (frame - 4) * 0.24,
          1.0,
          t.idx * 2.4 + frame * 1.7,
          frame === 4 ? 0.78 : 0.48,
          frame === 4
        );
      }
      drawPixelLightningDischarge(g, t.hx, t.hy, pScale, frame * 1.5 + t.idx * 2.1, 1.0);
    }
  } else if (frame === 9) {
    // Frame 9: Whip bolts thin down while keeping cyan bloom & base spark motes
    for (const t of targets) {
      drawPixelLightningDischarge(g, t.hx, t.hy, 0.62, frame * 1.3 + t.idx * 2.4, 0.86);
    }
    drawLightningTipMotes(g, cx, cy, 4, 3.2, frame, 0.7);
  } else if (frame === 10) {
    // Frame 10: Residual static whip tendrils & base spark motes
    for (const t of targets) {
      drawPixelLightningDischarge(g, t.hx, t.hy, 0.4, frame * 1.7 + t.idx * 2.9, 0.65);
    }
  } else {
    // Frame 11: Final fading cyan-white base motes
    for (const t of targets) {
      drawLightningTipMotes(g, t.hx, t.hy, 4, 2.4, frame + t.idx * 1.7, 0.65);
    }
  }

  const canvas = g.toCanvas();
  chainLightningCache.set(key, canvas);
  return canvas;
}

// -------------------------------------------------------------
// Z4P SUPER: THUNDER SIGNAL (Huge Straight-Down Lightning Pillar + Outward Sizzle)
// Sculpted as a colossal spiked S-curved plasma-lightning column plunging straight
// down onto the target hex with tight electric-cyan bloom, massive triangular elbow
// barbs, coiling spiderweb sub-tendrils, and outward sizzling hex arcs.
// -------------------------------------------------------------
const thunderSignalCache = new Map<string, HTMLCanvasElement>();
const thunderZoneCache = new Map<number, HTMLCanvasElement>();
const thunderSkyPillarCache = new Map<string, HTMLCanvasElement>();
const casterSignalBeamCache = new Map<number, HTMLCanvasElement>();

function drawHugeLightningPillar(
  g: ScaledPixelGrid,
  tx: number,
  ty: number,
  topY: number,
  halfWidth: number,
  seed: number,
  frame: number,
  alphaScale: number,
  drawImpactBase = true,
  worldYOffset = 0
): void {
  if (halfWidth <= 0.1 || alphaScale <= 0.04) return;

  const tint = (c: ColorRGBA, mult = 1): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(8, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const bpW = g.grid.w / g.scale;
  const bpH = g.grid.h / g.scale;
  const clampX = (v: number) => Math.max(0.5, Math.min(bpW - 0.5, v));
  const yStart = Math.max(0, topY);
  const yEnd = Math.min(bpH - 0.5, ty);

  // Build colossal straight-downward jagged pillar backbone synced across worldY
  // so sky extension flows seamlessly into the board target strike.
  const height = Math.max(2, yEnd - yStart);
  const segCount = Math.max(5, Math.round(height / 7.2));
  const pillarPts: WhipPoint[] = [];
  const coreBaseW = Math.max(0.45, halfWidth * 0.54);
  const swayMag = Math.max(0.85, halfWidth * 0.52);

  for (let i = 0; i <= segCount; i++) {
    const frac = i / segCount;
    const py = yStart + height * frac;
    const wy = py + worldYOffset;
    const sWave =
      Math.sin(wy * 0.165 + seed * 1.4 - frame * 0.65) * swayMag +
      (i % 2 === 0 ? 1 : -1) * swayMag * 0.58;

    // Taper to a fierce piercing spear point right at the target hex base (when grounded)
    const nearBase = drawImpactBase ? Math.max(0, 1 - Math.max(0, ty - py) / 7.5) : 0;
    const w =
      i === segCount && drawImpactBase
        ? Math.max(0.18, halfWidth * 0.14)
        : coreBaseW * (1.0 - nearBase * 0.58) * (i % 2 === 1 ? 1.12 : 0.9);
    const spike =
      i === 0 || (i === segCount && drawImpactBase)
        ? 0
        : halfWidth * (0.78 + 0.42 * ((i + frame) % 2)) * (1 - nearBase * 0.45);

    // Keep pillar unmistakably centered over target tx while kinking dramatically
    const swayMask = drawImpactBase && i === segCount ? 0.08 : 1.0;
    pillarPts.push({
      x: clampX(tx + sWave * swayMask),
      y: py,
      w,
      spike,
      spikeSkew: i % 2 === 0 ? 0.28 : -0.22,
    });
  }

  // 1. Rasterize colossal white-hot spiked pillar shaft + luminous electric-cyan bloom
  const pillarTris = buildWhipTriangles(pillarPts);
  const glowR = Math.max(1.45, 1.4 + halfWidth * 0.48);
  rasterizeSpikedLightningTris(g, pillarTris, glowR, alphaScale);

  // 2. Crisp spiderweb cyan tendrils bridging the massive pillar elbows
  drawSpiderwebTendrils(g, pillarPts, seed + frame * 0.7, alphaScale * 0.96, true);

  // 3. Coiling S-curved spiked whip bolts spiraling straight down the flanks of the pillar
  const coilCount = halfWidth >= 2.6 ? 3 : 2;
  for (let c = 0; c < coilCount; c++) {
    const side = c % 2 === 0 ? -1 : 1;
    const flankStart = clampX(tx + side * (halfWidth * (0.85 + c * 0.25)));
    const flankEnd = drawImpactBase
      ? clampX(tx + side * (halfWidth * 0.32))
      : clampX(tx + side * (halfWidth * (0.95 + c * 0.2)));
    drawWhipLightningBolt(
      g,
      flankStart,
      yStart,
      flankEnd,
      clampBp(yEnd - (drawImpactBase ? 0.4 : 0), 0.5, bpH - 0.5),
      seed + frame * 1.9 + c * 4.1,
      {
        baseW: Math.max(0.22, halfWidth * 0.14),
        swayAmp: Math.max(1.25, halfWidth * 0.65),
        spikeScale: 1.15,
        glowRadius: Math.max(0.95, halfWidth * 0.35),
        alphaScale: alphaScale * 0.94,
        taperTip: drawImpactBase,
        denseWeb: c === 0,
      }
    );
  }

  if (drawImpactBase) {
    // Blinding electric-cyan & white impact crown + spiked outward forks + base spark motes
    const baseR = Math.max(2.8, halfWidth * 1.72);
    g.ellipse(tx, ty + 0.2, baseR * 1.38, baseR * 0.62, tint(ZAP_VFX_PAL.cyanDeep, 0.92), true);
    g.ellipse(tx, ty + 0.1, baseR * 1.02, baseR * 0.48, tint(ZAP_VFX_PAL.cyanMid, 0.9), true);
    g.ring(tx, ty + 0.1, baseR * 1.48, baseR * 0.68, 0.72, tint(ZAP_VFX_PAL.cyanBright), true);
    g.ellipse(tx, ty - 0.5, baseR * 0.88, baseR * 0.48, tint(ZAP_VFX_PAL.iceCyan), true);
    g.ellipse(tx, ty - 0.8, baseR * 0.52, baseR * 0.32, tint(ZAP_VFX_PAL.whiteCore), true);

    const splashCount = halfWidth >= 2.8 ? 6 : 4;
    for (let s = 0; s < splashCount; s++) {
      const ang = -Math.PI + (s / (splashCount - 1)) * Math.PI;
      const reach = baseR * (1.15 + (s % 2) * 0.48);
      const sx = clampBp(tx + Math.cos(ang) * (halfWidth * 0.4));
      const sy = clampBp(ty - 0.6);
      const ex = clampBp(tx + Math.cos(ang) * reach);
      const ey = clampBp(ty + Math.sin(ang) * reach * 0.72 - 1.4);
      drawWhipLightningBolt(g, sx, sy, ex, ey, seed + s * 2.1 + frame, {
        baseW: 0.26,
        swayAmp: 0.95,
        spikeScale: 1.05,
        glowRadius: 0.95,
        alphaScale: alphaScale * 0.94,
        taperTip: true,
      });
    }
    drawLightningTipMotes(g, tx, ty, 6, baseR * 0.85, seed + frame, alphaScale);
  }
}

/**
 * Draws a hex electric cyan pulse plus small sizzling spiked lightning arcs & static spark motes
 * crackling across a single hex after the huge pillar strikes.
 */
function drawSizzlingLightningHex(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  intensity: number,
  seed: number,
  alphaScale: number,
  includeFloorTint = true
): void {
  if (intensity <= 0.05 || alphaScale <= 0.05) return;

  const tint = (c: ColorRGBA, mult = 1): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(8, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  if (includeFloorTint) {
    drawHexColorPulse(
      g,
      hx,
      hy,
      10.6,
      [6, 182, 212, Math.round(58 * intensity * alphaScale)],
      [103, 232, 249, Math.round(145 * intensity * alphaScale)]
    );
  }

  // Ground static crackle ring
  const ringR = 3.2 + intensity * 2.4;
  g.ring(
    hx,
    hy + 0.3,
    ringR,
    ringR * 0.48,
    0.45,
    tint(ZAP_VFX_PAL.cyanBright, 0.8 * intensity),
    true
  );

  // Small sizzling S-curved spiked lightning arcs dancing across the hex floor and snapping upward
  const arcCount = intensity >= 0.8 ? 4 : intensity >= 0.45 ? 3 : 2;
  for (let i = 0; i < arcCount; i++) {
    const a0 = seed * 1.7 + i * 2.09;
    const a1 = a0 + 1.35 + (i % 2) * 0.7;
    const r0 = 1.4 + ((i + Math.floor(seed)) % 3) * 1.45;
    const r1 = 2.9 + ((i * 2 + Math.floor(seed)) % 3) * 1.65;
    const x0 = clampBp(hx + Math.cos(a0) * r0);
    const y0 = clampBp(hy + Math.sin(a0) * r0 * 0.55 - (i % 2) * 1.2);
    const x1 = clampBp(hx + Math.cos(a1) * r1);
    const y1 = clampBp(hy + Math.sin(a1) * r1 * 0.55 - (i === 0 ? 3.5 * intensity : 1.5 * intensity));
    drawWhipLightningBolt(g, x0, y0, x1, y1, seed * 2.3 + i * 3.1, {
      baseW: 0.2 * Math.max(0.7, intensity),
      swayAmp: 1.05 * Math.max(0.68, intensity),
      spikeScale: 0.95,
      glowRadius: 0.82,
      alphaScale: alphaScale * (0.8 + 0.2 * intensity),
      taperTip: true,
    });
  }

  // Crisp sizzling static spark motes clustered around the hex
  drawLightningTipMotes(
    g,
    hx,
    hy - 0.5,
    intensity >= 0.75 ? 6 : 4,
    3.6 + intensity * 1.4,
    seed * 1.7,
    alphaScale * Math.min(1, 0.75 + intensity * 0.35)
  );
}

const ELECTRO_SPIKE_PAL = {
  rockAbyss: [10, 14, 24, 245] as ColorRGBA,      // #0a0e18 deep stone shadow
  rockDark: [22, 30, 48, 244] as ColorRGBA,      // #161e30 dark basalt facet
  rockMid: [44, 58, 84, 240] as ColorRGBA,       // #2c3a54 craggy stone body
  rockLit: [72, 92, 126, 236] as ColorRGBA,      // #485c7e lit rock ridge
  edgeCyan: [34, 211, 238, 248] as ColorRGBA,    // #22d3ee electrified tip cyan
  edgeHi: [165, 243, 252, 252] as ColorRGBA,     // #a5f3fc energized tip glow
  edgeWhite: [255, 255, 255, 255] as ColorRGBA,  // #ffffff razor-bright electric tip
  floorDark: [14, 52, 78, 96] as ColorRGBA,      // solid deep electric-cyan interior tint
  floorEdge: [34, 211, 238, 165] as ColorRGBA,   // electric cyan outer perimeter outline
};

/**
 * Draws a sharp tapered upturned stone spike with craggy basalt facets whose tip
 * (and only the tip) is charged with glowing electric-cyan & white energy.
 */
function drawTaperedElectroSpike(
  g: ScaledPixelGrid,
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  halfBaseW: number,
  alphaScale = 1.0,
  flashTip = false,
  pulsePhase = 0
): void {
  const steps = Math.max(8, Math.round(Math.hypot(tipX - baseX, tipY - baseY) * 2.2));
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(16, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  // Subtle dark stone socket shadow at the base (no cracks or cyan seams)
  g.line(
    clampBp(baseX - halfBaseW * 1.25),
    clampBp(baseY + 0.3),
    clampBp(baseX + halfBaseW * 1.25),
    clampBp(baseY + 0.3),
    tint(ELECTRO_SPIKE_PAL.rockAbyss, 0.85)
  );

  const tipCharge = 0.5 + 0.5 * Math.sin(pulsePhase * 1.7 + baseX * 0.55);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = baseX + (tipX - baseX) * t;
    const cy = baseY + (tipY - baseY) * t;
    const w = Math.max(0.26, halfBaseW * (1 - Math.pow(t, 0.9)));
    const subSteps = Math.max(2, Math.ceil(w * 4.2));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1; // -1 = left rock facet, +1 = right shadow facet
      const px = clampBp(cx + u * w);
      const py = clampBp(cy);

      let col: ColorRGBA;
      if (t >= 0.91) {
        col = ELECTRO_SPIKE_PAL.edgeWhite;
      } else if (t >= 0.84) {
        col = flashTip || tipCharge > 0.55 ? ELECTRO_SPIKE_PAL.edgeWhite : ELECTRO_SPIKE_PAL.edgeHi;
      } else if (t >= 0.77) {
        col = flashTip ? ELECTRO_SPIKE_PAL.edgeHi : ELECTRO_SPIKE_PAL.edgeCyan;
      } else if (u < -0.22) {
        col = ELECTRO_SPIKE_PAL.rockLit;
      } else if (u < 0.35) {
        col = ELECTRO_SPIKE_PAL.rockMid;
      } else {
        col = ELECTRO_SPIKE_PAL.rockDark;
      }
      g.blend(px, py, tint(col));
    }
  }

  // Electrified glow strictly around the stone spike tip
  if (alphaScale > 0.35) {
    const glowMult = flashTip ? 1.0 : 0.55 + 0.4 * tipCharge;
    g.blend(clampBp(tipX), clampBp(tipY - 0.35), tint(ELECTRO_SPIKE_PAL.edgeCyan, glowMult));
    g.blend(clampBp(tipX - 0.32), clampBp(tipY - 0.15), tint(ELECTRO_SPIKE_PAL.edgeCyan, glowMult * 0.75));
    g.blend(clampBp(tipX + 0.32), clampBp(tipY - 0.15), tint(ELECTRO_SPIKE_PAL.edgeCyan, glowMult * 0.75));
  }
}

/**
 * Draws 2 outer-edge upturned stone spikes per Ring-1 hex (12 spikes total — still much sparser than
 * Frozen Zone's dense perimeter ice wall) with energy strictly at the sharp tips, returning both tips.
 */
function drawHexEdgeElectroSpikes(
  g: ScaledPixelGrid,
  hx: number,
  hy: number,
  centerAngleToTarget: number,
  growFrac: number,
  alphaScale = 1.0,
  flashTip = false,
  pulsePhase = 0
): Array<{ x: number; y: number }> {
  if (growFrac <= 0.08 || alphaScale <= 0.05) return [];

  const edgeRadius = 9.4;
  const oddHex = Math.abs(Math.round((centerAngleToTarget + Math.PI) / (Math.PI / 3))) % 2;
  const offsets = [-0.42, 0.42];
  const tips: Array<{ x: number; y: number }> = [];

  for (let s = 0; s < offsets.length; s++) {
    const spikeAngle = centerAngleToTarget + offsets[s];
    const ex = clampBp(hx + Math.cos(spikeAngle) * edgeRadius, 2.2, 61.8);
    const ey = clampBp(hy + Math.sin(spikeAngle) * (edgeRadius * 0.94), 2.5, 61.5);

    const isPrimary = (s + oddHex) % 2 === 0;
    const maxLen = (isPrimary ? 6.1 : 5.0) * growFrac;
    const rawTipX = ex + Math.cos(spikeAngle) * ((isPrimary ? 1.25 : 1.0) * growFrac);
    const rawTipY = ey - maxLen + Math.sin(spikeAngle) * (0.85 * growFrac);
    const tipX = clampBp(rawTipX, 2.0, 62.0);
    const tipY = clampBp(rawTipY, 2.0, 61.5);

    drawTaperedElectroSpike(
      g,
      ex,
      ey,
      tipX,
      tipY,
      isPrimary ? 1.45 : 1.2,
      alphaScale,
      flashTip,
      pulsePhase + s * 1.15
    );

    tips.push({ x: tipX, y: tipY });
  }

  return tips;
}

/**
 * Renders the sustained Electro Zone look: electrified 7-hex perimeter tint,
 * outer-edge stone spikes with electrified tips, and inconsistent on-and-off
 * lightning chains arcing between spike tips.
 */
function paintElectroZoneHexFloor(
  g: ScaledPixelGrid,
  centerPoint: { x: number; y: number },
  adjPoints: Array<{ hx: number; hy: number; angle: number }>,
  pulseTick: number,
  spikeGrow = 0.94,
  alphaScale = 1.0,
  flashTips = false,
  chainFrame = 0
): void {
  const tint = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(14, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  const edgePulse = 0.88 + 0.12 * Math.sin(pulseTick * 0.95);
  drawZoneHexUnionFloor(
    g,
    centerPoint,
    adjPoints,
    tint(ELECTRO_SPIKE_PAL.floorDark, 1.0),
    tint(ELECTRO_SPIKE_PAL.floorEdge, 0.92 * edgePulse)
  );

  // Outer-edge stone spikes (2 per hex = 12 total) with electrified tips, sorted by angle around center
  const sortedAdj = [...adjPoints].sort((a, b) => a.angle - b.angle);
  const spikeTips: Array<{ x: number; y: number; angle: number }> = [];
  for (let i = 0; i < sortedAdj.length; i++) {
    const a = sortedAdj[i];
    const tips = drawHexEdgeElectroSpikes(
      g,
      a.hx,
      a.hy,
      a.angle,
      spikeGrow,
      alphaScale,
      flashTips,
      pulseTick + i * 0.65
    );
    for (const tip of tips) {
      spikeTips.push({ x: tip.x, y: tip.y, angle: a.angle });
    }
  }

  // Inconsistent on-and-off chaining lightning between the 12 stone spike tips over a 24-frame cycle:
  // Many frames stay completely OFF (only electrified stone tips), while occasional erratic
  // chains snap between varying pairs of tips for 1-2 beats before shutting off again.
  if (spikeTips.length >= 12 && spikeGrow >= 0.72) {
    const f = ((chainFrame % 24) + 24) % 24;
    const chainsByFrame: Record<number, Array<[number, number, number, boolean]>> = {
      0: [],
      1: [[0, 5, 0.96, true]],
      2: [[0, 5, 0.36, false]],
      3: [],
      4: [],
      5: [
        [6, 9, 0.98, true],
        [9, 2, 0.68, false],
      ],
      6: [],
      7: [],
      8: [[10, 1, 0.94, true]],
      9: [
        [10, 1, 0.38, false],
        [3, 4, 0.84, false],
      ],
      10: [],
      11: [],
      12: [],
      13: [[4, 11, 0.96, true]],
      14: [[4, 11, 0.34, false]],
      15: [],
      16: [
        [2, 7, 0.9, false],
        [8, 10, 0.88, true],
      ],
      17: [],
      18: [],
      19: [[1, 8, 0.95, true]],
      20: [
        [1, 8, 0.42, false],
        [5, 6, 0.74, false],
      ],
      21: [],
      22: [],
      23: [[7, 11, 0.78, false]],
    };

    const activeChains = chainsByFrame[f] ?? [];
    for (let c = 0; c < activeChains.length; c++) {
      const [i0, i1, chainAlpha, isThick] = activeChains[c];
      const p0 = spikeTips[i0];
      const p1 = spikeTips[i1];
      drawWhipLightningBolt(g, p0.x, p0.y, p1.x, p1.y, f * 2.3 + c * 4.1 + i0, {
        baseW: isThick ? 0.34 : 0.22,
        swayAmp: isThick ? 1.85 : 1.35,
        spikeScale: isThick ? 1.12 : 0.92,
        glowRadius: isThick ? 1.15 : 0.85,
        alphaScale: alphaScale * chainAlpha,
        taperTip: false,
        denseWeb: isThick,
        tipMotes: isThick ? 3 : 0,
      });
    }

    // Subtle tip sparks only on tips currently arcing or flickering inconsistently
    for (let s = 0; s < spikeTips.length; s++) {
      if ((s * 3 + f) % 7 === 0) {
        const sp = spikeTips[s];
        drawLightningTipMotes(g, sp.x, sp.y, 2, 1.3, f + s * 1.9, alphaScale * 0.72);
      }
    }
  }
}

/**
 * Renders 1 frame (0..23) of the Tier 3 persistent 7-hex Electro Zone (4.0s outer-edge stone
 * spikes with electrified tips that inconsistently turn off and on to chain lightning).
 */
export function drawThunderZoneBoardEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 24) + 24) % 24;
  const cached = thunderZoneCache.get(frame);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const adjPoints = HEX_DIRECTIONS.map((offset) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      hx: clampBp(cx + ux * HEX_BP_DIST),
      hy: clampBp(cy + uy * HEX_BP_DIST),
      angle: Math.atan2(uy, ux),
    };
  });

  paintElectroZoneHexFloor(
    g,
    { x: cx, y: cy },
    adjPoints,
    frame * 1.05,
    0.94,
    1.0,
    false,
    frame
  );

  const canvas = g.toCanvas();
  thunderZoneCache.set(frame, canvas);
  return canvas;
}

/**
 * High-sky vertical continuation of Z4P's huge lightning pillar (32x56 blueprint -> 100x175px)
 * so the spiked cyan-and-white pillar rains straight down from high above the board.
 */
export function drawZ4pSkyPillarExtension(
  rawFrame: number,
  tier: 1 | 3 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `sky_pillar_v2_${tier}_${frame}`;
  const cached = thunderSkyPillarCache.get(key);
  if (cached) return cached;

  const bpW = 32;
  const bpH = 56;
  const w = Math.round(BOARD_EFFECT_SIZE * (bpW / BOARD_EFFECT_BLUEPRINT));
  const h = Math.round(BOARD_EFFECT_SIZE * (bpH / BOARD_EFFECT_BLUEPRINT));
  const g = new ScaledPixelGrid(w, h, bpW);

  const cx = bpW / 2;
  if (frame === 4) {
    // Precursor ionized spiked whip needle dropping straight down from the sky
    drawWhipLightningBolt(g, cx, 0, cx, bpH - 1, frame * 2.1 + 1, {
      baseW: 0.28,
      swayAmp: 1.5,
      spikeScale: 1.05,
      glowRadius: 1.05,
      alphaScale: 0.82,
      taperTip: true,
      denseWeb: true,
    });
  } else if (frame >= 5 && frame <= 8) {
    const tierBoost = tier === 3 ? 1.15 : 1.0;
    const hwMap: Record<number, number> = {
      5: 2.5 * tierBoost,
      6: 4.0 * tierBoost,
      7: 3.1 * tierBoost,
      8: 1.35 * tierBoost,
    };
    const alphaMap: Record<number, number> = { 5: 0.95, 6: 1.0, 7: 0.95, 8: 0.62 };
    drawHugeLightningPillar(
      g,
      cx,
      bpH - 1,
      0,
      hwMap[frame] ?? 2.4,
      1.7 + tier,
      frame,
      alphaMap[frame] ?? 0.85,
      false,
      -(bpH - 1)
    );
  }

  const canvas = g.toCanvas();
  thunderSkyPillarCache.set(key, canvas);
  return canvas;
}

/**
 * Blazing jagged electric-cyan-and-white branching lightning bolt that launches from Z4P's
 * grounded pyramid Tesla spire tip and separates skyward into the air (24x48 blueprint -> 75x150px).
 */
export function drawZ4pCasterSignalBeam(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const cached = casterSignalBeamCache.get(frame);
  if (cached) return cached;

  const bpW = 24;
  const bpH = 48;
  const w = Math.round(BOARD_EFFECT_SIZE * (bpW / BOARD_EFFECT_BLUEPRINT));
  const h = Math.round(BOARD_EFFECT_SIZE * (bpH / BOARD_EFFECT_BLUEPRINT));
  const g = new ScaledPixelGrid(w, h, bpW);

  const bx = bpW / 2;
  const by = bpH - 2;

  if (frame === 3 || frame === 4) {
    // Tight pre-launch charge crackle gathering right at the spire tip
    const pulse = frame === 3 ? 0.65 : 0.98;
    const leaderTopY = frame === 3 ? by - 6.5 : by - 11.5;
    g.ellipse(bx, by, 2.2, 1.8, ZAP_VFX_PAL.cyanDeep, true);
    g.ellipse(bx, by, 1.4, 1.2, ZAP_VFX_PAL.cyanCore, true);
    g.ellipse(bx, by, 0.85, 0.75, ZAP_VFX_PAL.whiteCore, true);
    drawWhipLightningBolt(g, bx, by, bx + (frame === 3 ? -0.7 : 0.8), leaderTopY, frame * 3.1 + 2, {
      baseW: frame === 3 ? 0.2 : 0.3,
      swayAmp: 1.45,
      spikeScale: 1.1,
      glowRadius: 0.95,
      alphaScale: pulse,
      taperTip: true,
      denseWeb: frame === 4,
      tipMotes: 3,
    });
  } else if (frame === 5) {
    // LAUNCH: Blazing discharge crown at spire tip as the jagged lightning bolt erupts upward
    g.ellipse(bx, by, 3.2, 2.3, [6, 182, 212, 185], true);
    g.ring(bx, by, 2.9, 2.0, 0.6, [103, 232, 249, 240], true);
    g.ellipse(bx, by, 1.35, 1.05, ZAP_VFX_PAL.whiteCore, true);

    drawWhipLightningBolt(g, bx, by - 0.5, bx + 1.0, 21, 17.5, {
      baseW: 0.52,
      swayAmp: 2.35,
      spikeScale: 1.38,
      glowRadius: 1.35,
      alphaScale: 1.0,
      taperTip: false,
      denseWeb: true,
      tipMotes: 3,
    });
    drawWhipLightningBolt(g, bx - 0.5, by - 3, bx - 5.4, 29, 23.1, {
      baseW: 0.22,
      swayAmp: 1.65,
      spikeScale: 1.05,
      glowRadius: 0.8,
      alphaScale: 0.9,
      taperTip: true,
      tipMotes: 2,
    });
    drawWhipLightningBolt(g, bx + 0.6, by - 12, bx + 6.4, 25, 29.4, {
      baseW: 0.2,
      swayAmp: 1.45,
      spikeScale: 1.0,
      glowRadius: 0.72,
      alphaScale: 0.88,
      taperTip: true,
    });
    drawLightningTipMotes(g, bx, by - 5, 4, 3.4, 12.1, 0.95);
  } else if (frame >= 6 && frame <= 8) {
    // SEPARATED SKYWARD FLIGHT: Empty air above the spire tip while the discrete lightning bolt rockets upward!
    const segs: Record<number, { tailY: number; headY: number; alpha: number; sway: number }> = {
      6: { tailY: 40.2, headY: 11, alpha: 1.0, sway: -1 },
      7: { tailY: 22, headY: 0.6, alpha: 0.94, sway: 1 },
      8: { tailY: 9.5, headY: 0.4, alpha: 0.62, sway: -1 },
    };
    const s = segs[frame];

    // Faint residual cooling spark at grounded spire tip (clearly detached from the ascending bolt)
    if (frame <= 7) {
      g.ellipse(bx, by, frame === 6 ? 1.3 : 0.85, frame === 6 ? 1.0 : 0.7, [103, 232, 249, frame === 6 ? 165 : 95], true);
      g.blend(bx, by - 0.5, ZAP_VFX_PAL.whiteCore);
    }

    // Independent airborne jagged lightning bolt soaring upward
    drawWhipLightningBolt(g, bx - s.sway * 0.6, s.tailY, bx + s.sway * 1.1, s.headY, frame * 3.4 + 5, {
      baseW: frame === 8 ? 0.34 : 0.5,
      swayAmp: 2.5,
      spikeScale: 1.4,
      glowRadius: frame === 8 ? 0.95 : 1.35,
      alphaScale: s.alpha,
      taperTip: false,
      denseWeb: true,
      tipMotes: 3,
    });

    // Coiling companion lightning arc wrapped strictly around the ascending airborne bolt
    drawWhipLightningBolt(
      g,
      bx + s.sway * 0.5,
      s.tailY - 1.5,
      bx - s.sway * 1.2,
      Math.max(1, s.headY + 2),
      frame * 4.7 + 13,
      {
        baseW: 0.22,
        swayAmp: 2.95,
        spikeScale: 1.05,
        glowRadius: 0.82,
        alphaScale: s.alpha * 0.84,
        taperTip: true,
      }
    );

    // Forked side branches snapping off the airborne bolt mid-flight
    const midY = (s.tailY + s.headY) * 0.5;
    drawWhipLightningBolt(
      g,
      bx + s.sway * 0.6,
      midY + 2,
      bx + s.sway * 6.8,
      Math.max(1.2, midY - 8),
      frame * 5.3 + 9,
      {
        baseW: 0.19,
        swayAmp: 1.45,
        spikeScale: 1.0,
        glowRadius: 0.7,
        alphaScale: s.alpha * 0.88,
        taperTip: true,
        tipMotes: 2,
      }
    );
    drawWhipLightningBolt(
      g,
      bx - s.sway * 0.5,
      midY - 2,
      bx - s.sway * 6.4,
      Math.max(0.8, midY - 10),
      frame * 6.1 + 3,
      {
        baseW: 0.17,
        swayAmp: 1.35,
        spikeScale: 0.95,
        glowRadius: 0.65,
        alphaScale: s.alpha * 0.82,
        taperTip: true,
      }
    );
    drawLightningTipMotes(g, bx, s.tailY - 2, 3, 2.8, frame * 2.9, s.alpha * 0.85);
  } else if (frame === 9) {
    // High-altitude residual sparks fading after the bolt leaves the frame
    drawLightningTipMotes(g, bx, 3.5, 3, 2.5, frame * 2.1, 0.5);
  }

  const canvas = g.toCanvas();
  casterSignalBeamCache.set(frame, canvas);
  return canvas;
}

/**
 * Renders 1 frame (0..11) of Z4P's Super: Thunder Signal Board Effect (Target-Anchored 7-Hex Zone).
 * Replaces the Mage's glacier:
 * - Frames 0..1: Z4P anchors & docks drones (target zone clear).
 * - Frames 2..4: Electric cyan lock-on pulse builds on target hex + precursor spiked whip filament (frame 4).
 * - Frames 5..7: Huge spiked white-and-cyan lightning pillar rains straight down onto target hex (0,0),
 *                bursting S-curved spiked lightning runners outward into all 6 surrounding Ring-1 hexes.
 * - Frames 8..11: Pillar disperses while small sizzling spiked lightning arcs & motes crackle across
 *                 all 7 hexes (Tier 1 fades cleanly; Tier 3 locks into a 4s sizzling Thunder Zone).
 */
export function drawZ4pThunderSignalBoardEffect(
  rawFrame: number,
  _dir: Direction8 = 'SE',
  spreadTier: 1 | 3 = 1
): HTMLCanvasElement {
  const frame = ((rawFrame % 12) + 12) % 12;
  const key = `z4p_thunder_pillar_v7_${spreadTier}_${frame}`;
  const cached = thunderSignalCache.get(key);
  if (cached) return cached;

  const g = new ScaledPixelGrid(BOARD_EFFECT_SIZE, BOARD_EFFECT_SIZE, BOARD_EFFECT_BLUEPRINT);
  const cx = 32;
  const cy = 32;
  const tierBoost = spreadTier === 3 ? 1.15 : 1.0;

  const adjPoints = HEX_DIRECTIONS.map((offset, idx) => {
    const pt = hexToPixel(offset, 1);
    const ux = pt.x / Math.sqrt(3);
    const uy = pt.y / Math.sqrt(3);
    return {
      idx,
      hx: clampBp(cx + ux * HEX_BP_DIST),
      hy: clampBp(cy + uy * HEX_BP_DIST),
      angle: Math.atan2(uy, ux),
    };
  });

  if (frame <= 1) {
    // Frames 0..1: Z4P anchors and climbs/docks drones; target hex remains clear
  } else if (frame <= 3) {
    // Frames 2..3: Electric cyan-white lock-on pulse builds on target hex (0,0)
    const charge = (frame - 1) / 2;
    drawHexColorPulse(
      g,
      cx,
      cy,
      10.8,
      [6, 182, 212, Math.round(32 + charge * 48)],
      [103, 232, 249, Math.round(85 + charge * 95)]
    );
    drawLightningTipMotes(g, cx, cy, frame === 3 ? 6 : 4, 4.4, frame * 1.4, 0.85);
  } else if (frame === 4) {
    // Frame 4: Precursor ionized spiked whip needle drops straight down onto target hex
    drawHexColorPulse(g, cx, cy, 11.0, [34, 211, 238, 92], [207, 250, 254, 195]);
    drawWhipLightningBolt(g, cx, 0, cx, cy, frame * 2.3 + 1, {
      baseW: 0.28,
      swayAmp: 1.5,
      spikeScale: 1.05,
      glowRadius: 1.05,
      alphaScale: 0.85,
      taperTip: true,
      denseWeb: true,
      tipMotes: 4,
    });
    g.ring(cx, cy, 4.2, 2.2, 0.55, ZAP_VFX_PAL.cyanBright, true);
  } else if (frame === 5) {
    // Frame 5: Huge spiked lightning pillar plunges straight down onto target location (0,0)!
    drawHexColorPulse(g, cx, cy, 11.2, [34, 211, 238, 138], [207, 250, 254, 235]);
    drawHugeLightningPillar(g, cx, cy, 0, 2.5 * tierBoost, 1.7 + spreadTier, frame, 0.96, true, 0);
    g.ring(cx, cy, 8.6, 5.1, 0.65, [103, 232, 249, 185], true);
  } else if (frame === 6) {
    // Frame 6: Colossal peak spiked lightning pillar slams straight down onto (0,0)!
    drawHexColorPulse(g, cx, cy, 11.4, [165, 243, 252, 195], [255, 255, 255, 250]);
    drawHugeLightningPillar(g, cx, cy, 0, 4.0 * tierBoost, 1.7 + spreadTier, frame, 1.0, true, 0);
    g.ring(cx, cy, 12.2, 7.2, 0.75, [103, 232, 249, 215], true);

    for (const a of adjPoints) {
      drawLightningChainStream(
        g,
        cx,
        cy,
        a.hx,
        a.hy,
        0.1,
        0.68,
        a.idx * 2.1 + frame,
        0.95,
        true
      );
    }
  } else if (frame === 7) {
    // Frame 7: Huge pillar hammers target; both Tier 1 and Tier 3 erupt 6 perimeter stone spikes
    if (spreadTier === 3) {
      drawZoneHexUnionFloor(
        g,
        { x: cx, y: cy },
        adjPoints,
        ELECTRO_SPIKE_PAL.floorDark,
        [165, 243, 252, 205]
      );
    } else {
      drawHexColorPulse(g, cx, cy, 11.1, [34, 211, 238, 148]);
    }

    drawHugeLightningPillar(g, cx, cy, 0, 3.1 * tierBoost, 1.7 + spreadTier, frame, 0.96, true, 0);

    for (const a of adjPoints) {
      drawLightningChainStream(
        g,
        cx,
        cy,
        a.hx,
        a.hy,
        0.2,
        1.0,
        a.idx * 2.5 + frame * 1.3,
        0.98,
        true
      );
      if (spreadTier === 1) {
        drawSizzlingLightningHex(g, a.hx, a.hy, 0.95, frame * 1.7 + a.idx * 2.3, 0.98, true);
      }
      drawHexEdgeElectroSpikes(g, a.hx, a.hy, a.angle, 0.58, 0.96, true, frame);
    }
  } else if (frame === 8) {
    if (spreadTier === 3) {
      // Frame 8 Tier 3: Stone spikes erupt to peak height with bright electrified tips (chain off)
      paintElectroZoneHexFloor(
        g,
        { x: cx, y: cy },
        adjPoints,
        2,
        1.0,
        1.0,
        true,
        0
      );
      drawHugeLightningPillar(g, cx, cy, 0, 1.35 * tierBoost, 1.7 + spreadTier, frame, 0.62, false, 0);
    } else {
      // Frame 8 Tier 1: Sizzling lightning surges across all 7 hexes & stone spikes peak briefly
      drawSizzlingLightningHex(g, cx, cy, 1.1, frame * 2.1, 1.0, true);
      drawHugeLightningPillar(g, cx, cy, 0, 1.35, 1.7 + spreadTier, frame, 0.65, false, 0);
      for (const a of adjPoints) {
        drawSizzlingLightningHex(g, a.hx, a.hy, 1.05, frame * 1.9 + a.idx * 2.7, 1.0, true);
        drawHexEdgeElectroSpikes(g, a.hx, a.hy, a.angle, 1.0, 1.0, true, frame);
      }
    }
  } else if (frame === 9) {
    if (spreadTier === 3) {
      // Frame 9 Tier 3: First inconsistent lightning chain snaps between spike tips
      paintElectroZoneHexFloor(
        g,
        { x: cx, y: cy },
        adjPoints,
        3.5,
        0.96,
        1.0,
        false,
        1
      );
    } else {
      // Frame 9 Tier 1: Sizzling lightning continues while stone spikes shrink & disappear right after
      drawSizzlingLightningHex(g, cx, cy, 1.0, frame * 2.3, 0.96, true);
      for (const a of adjPoints) {
        drawSizzlingLightningHex(g, a.hx, a.hy, 1.0, frame * 2.1 + a.idx * 2.9, 0.96, true);
        drawHexEdgeElectroSpikes(g, a.hx, a.hy, a.angle, 0.42, 0.45, false, frame);
      }
    }
  } else if (frame === 10) {
    if (spreadTier === 3) {
      // Frame 10 Tier 3: Chains turn OFF briefly (only stone spikes with glowing tips)
      paintElectroZoneHexFloor(
        g,
        { x: cx, y: cy },
        adjPoints,
        5,
        0.94,
        1.0,
        false,
        3
      );
    } else {
      drawSizzlingLightningHex(g, cx, cy, 0.62, frame * 1.9, 0.72, true);
      for (const a of adjPoints) {
        drawSizzlingLightningHex(g, a.hx, a.hy, 0.62, frame * 1.9 + a.idx * 2.7, 0.72, true);
      }
    }
  } else {
    if (spreadTier === 3) {
      // Frame 11 Tier 3: Erratic chain burst before entering 24-frame Electro Zone loop
      paintElectroZoneHexFloor(
        g,
        { x: cx, y: cy },
        adjPoints,
        6.5,
        0.94,
        1.0,
        false,
        5
      );
    } else {
      drawSizzlingLightningHex(g, cx, cy, 0.34, frame * 1.9, 0.42, true);
      for (const a of adjPoints) {
        drawSizzlingLightningHex(g, a.hx, a.hy, 0.34, frame * 1.9 + a.idx * 2.7, 0.42, true);
      }
    }
  }

  const canvas = g.toCanvas();
  thunderSignalCache.set(key, canvas);
  return canvas;
}

export const BOARD_EFFECTS: BoardEffectDef[] = [
  {
    id: 'whirlwind_cleave',
    name: 'Whirlwind Cleave',
    sourceUnitId: 'barbarian',
    sourceUnitName: 'Wolf Barbarian',
    abilityName: 'Whirlwind Spin (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'caster',
    effectKind: 'whirlwind',
    hexCount: 6,
    hexRadiusPattern: 'Ring 1 (6 Adjacent Hexes)',
    damageText: '165 AoE Physical',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Massive 360° greataxe cyclone wave that sweeps across all 6 surrounding hexes around the Barbarian, cleaving every adjacent enemy simultaneously.',
    designSpecs: [
      '200×200 native pixel art canvas (64×64 blueprint at 3.125× scale matching unit sprites)',
      '12-frame sequence synced 1:1 with Wolf Barbarian super whirlwind frames',
      'Spans ~5.3× hex radius to cover all 6 adjacent hex centers & outer borders',
      'Razor-white steel outer cutting edge with gold-amber & crimson inner cyclone trail',
      'Hex-center impact flares fire as the leading blade edge crosses each of the 6 hexes',
    ],
    frameLabels: [
      'Coil',
      'Backswing',
      'Sweep 1',
      'Sweep 2',
      'Sweep 3',
      'Sweep 4',
      'Sweep 5',
      'Sweep 6',
      'Sweep 7',
      'Follow-Through',
      'Dissipate',
      'Embers',
    ],
    getAffectedHexes: () => HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r })),
    drawFn: (frame, dir = 'SE') => drawBarbarianWhirlwindBoardEffect(frame, dir),
  },
  {
    id: 'core_split_saw',
    name: 'Core Split Sawstorm',
    sourceUnitId: 'rzr',
    sourceUnitName: 'RZR',
    abilityName: 'Core Split Saw (Super)',
    trigger: '50 Mana Super Activation',
    anchorMode: 'caster',
    effectKind: 'sawstorm',
    hexCount: 6,
    hexRadiusPattern: 'Ring 1 (6 Adjacent Hexes)',
    damageText: '165 AoE Sawstorm',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Multi-blade red sawstorm cyclone radiating across all 6 adjacent hexes as RZR splits its chassis open and unleashes rapid rotating serrated saw blades.',
    designSpecs: [
      '200×200 native pixel art canvas (64×64 blueprint at 3.125× scale matching unit sprites)',
      '12-frame sequence synced 1:1 with RZR Core Split Saw super frames',
      '4 outer Ring-1 serrated red saw-blade arcs + 3 counter-spinning inner saw blades',
      'White-hot steel sawtooth crests with crimson motion trails and hex-center spark bursts',
    ],
    frameLabels: [
      'Core Charge',
      'Blades Ignite',
      'Sawstorm 1',
      'Sawstorm 2',
      'Sawstorm 3',
      'Sawstorm 4',
      'Sawstorm 5',
      'Sawstorm 6',
      'Sawstorm 7',
      'Decelerate',
      'Sparks',
      'Embers',
    ],
    getAffectedHexes: () => HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r })),
    drawFn: (frame, dir = 'SE') => drawRzrSawstormBoardEffect(frame, dir),
  },
  {
    id: 'fireball_cascade_t1',
    name: 'Fireball Cascade (Tier 1)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Fire Bolt (Basic Attack)',
    trigger: 'Basic Attack Impact',
    anchorMode: 'target',
    effectKind: 'fireball',
    spreadTier: 1,
    hexCount: 2,
    hexRadiusPattern: 'Next 2 Hexes Behind Target',
    damageText: '58 + 26 Cascade',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Arcane Mage Fire Bolt detonates on the primary target and splashes blazing fire tongues across the next 2 hexes directly behind them along the shot trajectory.',
    designSpecs: [
      '200×200 native pixel art centered on the primary target hex (5.3× hex radius footprint)',
      '8-directional impact orientation rotates the 2-hex rear cone smoothly around the target',
      'White-gold core detonation splits into 2 forked fire streams that ignite both rear hexes',
      'Multi-layered pixel flame plumes blaze inside both rear hexes before simmering to ash',
    ],
    frameLabels: [
      'Strike',
      'Detonate',
      'Surge',
      'Reach',
      'Ignite',
      'Blaze Peak',
      'Flare',
      'Burn',
      'Sustain',
      'Simmer',
      'Cinders',
      'Embers',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 1),
    drawFn: (frame, dir = 'SE') => drawFireballSpreadBoardEffect(frame, dir, 1),
  },
  {
    id: 'fireball_cascade_t2',
    name: 'Fireball Cascade (Tier 2)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Fire Bolt (Tier 2 Upgrade)',
    trigger: 'Basic Attack Impact (Tier 2)',
    anchorMode: 'target',
    effectKind: 'fireball',
    spreadTier: 2,
    hexCount: 4,
    hexRadiusPattern: '4 Adjacent Hexes of Target',
    damageText: '58 + 35 Cascade II',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Upgraded Tier 2 Fireball Cascade amplifies the impact burst so roaring flames spread wider across all 4 adjacent hexes behind and flanking the target.',
    designSpecs: [
      '200×200 native pixel art centered on the primary target hex (5.3× hex radius footprint)',
      'Wider supercharged detonation feeds 4 distinct flame streams into the 4 adjacent hexes',
      'Covers the 2 rear hexes plus both side-flank hexes while leaving front hexes unharmed',
      'Synchronized 12-frame burn curve with heavier peak fire plumes and glowing cinder trails',
    ],
    frameLabels: [
      'Strike',
      'Burst',
      '4-Way Surge',
      'Reach',
      'Quad Ignite',
      'Inferno',
      'Flare',
      'Burn',
      'Sustain',
      'Simmer',
      'Cinders',
      'Embers',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 2),
    drawFn: (frame, dir = 'SE') => drawFireballSpreadBoardEffect(frame, dir, 2),
  },
  {
    id: 'glacier_nova_t1',
    name: 'Glacial Nova (Super)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Glacial Nova (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'glacier',
    spreadTier: 1,
    hexCount: 7,
    hexRadiusPattern: 'Target Spot + All 6 Adjacent Hexes',
    damageText: '145 + 85 Spikes',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Mage floats mid-air surrounded by circling ice shards to channel the spell before a colossal slanted glacier falls onto the target spot, immediately shatters on impact, and spreads an icy hex color pulse with outer-edge ice spikes across all 6 adjacent hexes.',
    designSpecs: [
      '200×200 native pixel art centered on target hex (5.3× hex radius covering full 7-hex ring)',
      'Frames 0–3 showcase Mage floating with circling ice shards during casting delay before glacier appears',
      'Frames 4–5 drop the tilted glacier monolith from high overhead, frame 6 slams target, and frame 7 immediately shatters it',
      'Ice spike protrusions rise strictly on the 18 outer perimeter edges—never in between hexes',
    ],
    frameLabels: [
      'Cast Gather',
      'Lift Float',
      'Shard Orbit',
      'Lock Target',
      'High Sky Drop',
      'Slanted Plummet',
      'Glacier Slam',
      'Break & Spread',
      'Outer Spikes',
      'Spike Peak',
      'Fade',
      'Vapor',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawGlacierImpactBoardEffect(frame, 1, dir),
  },
  {
    id: 'glacier_nova_t3',
    name: 'Glacial Nova (Tier 3)',
    sourceUnitId: 'mage',
    sourceUnitName: 'Arcane Mage',
    abilityName: 'Glacial Nova (Tier 3 Upgrade)',
    trigger: '100 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'glacier',
    spreadTier: 3,
    zoneDurationSec: 4,
    hexCount: 7,
    hexRadiusPattern: '7-Hex Impact + 4s Frozen Zone',
    damageText: '145 + 4s Frozen Zone',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Glacial Nova includes the floating ice-shard cast delay before dropping a slanted glacier from high overhead that immediately breaks on impact, spreading the icy hex color change and outer-edge ice spikes that remain on the board for 4 seconds.',
    designSpecs: [
      'Same floating ice-shard casting delay, high sky glacier slam & immediate shatter as Tier 1',
      'Icy hex color change + outer-edge ice spikes lock seamlessly across all 7 hexes',
      'Final frozen effect persists for 4.0 seconds showing just the outer ice spikes and hex tint',
      'Chills & slows enemy attack speed while standing inside the 7-hex Frozen Zone',
    ],
    frameLabels: [
      'Cast Gather',
      'Lift Float',
      'Shard Orbit',
      'Lock Target',
      'High Sky Drop',
      'Slanted Plummet',
      'Glacier Slam',
      'Break & Spread',
      'Outer Spikes',
      'Spike Peak',
      'Zone Active',
      'Frozen Zone',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawGlacierImpactBoardEffect(frame, 3, dir),
  },
  {
    id: 'shadow_x_slash',
    name: 'Shadow X-Slash (Super)',
    sourceUnitId: 'assassin',
    sourceUnitName: 'Shadow Assassin',
    abilityName: 'Shadow Slash (Super)',
    trigger: '100 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'shadow_x_slash',
    hexCount: 1,
    hexRadiusPattern: 'Single Target Hex',
    damageText: '195 Single Target',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Huge single-target sweeping purple X-slash centered on the target hex in the same swept blade style as Barbarian and RZR: two intersecting curved purple waves with blazing white/lavender leading edges, crisp speed streaks, center impact burst, and purple spark dissipation.',
    designSpecs: [
      '200×200 native pixel art centered on the single target hex in crisp purple swept-wave style',
      'Matching Barbarian & RZR wave gradients: violet wake -> bright purple body -> lavender/white leading rim',
      'Sharp purple & white speed streaks shooting off the leading X-slash tips with center flash rings',
      'Clean blade taper and dispersing purple spark motes across frames 9–11',
    ],
    frameLabels: [
      'Dive Prep',
      'Flip Dive',
      'Submerge',
      'Shadow Travel',
      'Target Lock',
      'Curl Wind-Up',
      'Crescent 1',
      'Crescent 2 (X!)',
      'Crescent X Lock',
      'Tail Shred',
      'Ink Wisps',
      'Disappear',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }],
    drawFn: (frame, dir = 'SE') => drawAssassinShadowSlashBoardEffect(frame, dir),
  },
  {
    id: 'exe_cyber_slash',
    name: 'BSOD Fatal Crash',
    sourceUnitId: 'exe',
    sourceUnitName: '.exe',
    abilityName: 'Portal Ambush',
    trigger: '50 Mana Super',
    anchorMode: 'target',
    effectKind: 'cyber_glitch_slash',
    hexCount: 1,
    hexRadiusPattern: '1 Target Hex (BSOD Trap)',
    damageText: '195 Fatal Crash',
    framesPerAnim: 10,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Once .exe surfaces from the exit portal behind its target, a classic Blue Screen of Death showing the iconic :( sideways sad face locks over the enemy, cracks under .exe’s slash, and breaks in half after the super ends to reveal the damaged unit.',
    designSpecs: [
      'Blue Screen of Death pops open cleanly over the single target hex the moment .exe appears (frame 5)',
      'Features the crisp white sideways sad face :( and tiny crash bars inside a classic beveled blue monitor frame',
      'A glowing cyan slash fractures the screen down its jagged center seam before breaking it cleanly in half (frames 7–9)',
      'Both broken halves separate wide after .exe’s super ends to reveal the damaged unit (frames 9–10)',
    ],
    frameLabels: [
      'Entry Dive',
      'Submerge',
      'Portal Transit',
      'Exit Boot',
      '.exe Appears + BSOD!',
      ':( Fatal Error',
      'Slash & Crack!',
      'Break in Half!',
      'Reveal Unit!',
      'Shards Dissolve',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }],
    drawFn: (frame, dir = 'SE') => drawExeCyberSlashBoardEffect(frame, dir),
  },
  {
    id: 'archer_lightning_volley',
    name: 'Air-Piercing Arrow Volley (Super)',
    sourceUnitId: 'archer',
    sourceUnitName: 'Elven Archer',
    abilityName: 'Air-Piercing Volley (Super)',
    trigger: '55 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'lightning_arrows',
    spreadTier: 1,
    hexCount: 3,
    hexRadiusPattern: '3-Hex Forward Piercing Line',
    damageText: '105×3 Air Pierce',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Elven Archer draws compressed wind around her bow and unleashes three pure white air-piercing arrows across the target corridor, carving razor-thin white slipstream trails and piercing every enemy in their path.',
    designSpecs: [
      '200×200 native pixel art board effect anchored along the Archer firing corridor',
      'Pure white air-piercing arrows with minimal shading and curved aerodynamic air-warp envelopes bending around the spearheads',
      'Extended wind charge build-up (frames 1–7) followed by counter-rotating 3D helical wind trails and heavy recoil follow-through (frames 8–12)',
    ],
    frameLabels: [
      'Reach Quiver',
      'Wind Nock',
      'Air Draw',
      'Gather Gale',
      'Full Tension',
      'Wind Vortex',
      'Peak Charge',
      'Volley + Recoil!',
      'Recoil Follow',
      'Deep Pierce',
      'Wake Shear',
      'Fade Mist',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 1);
    },
    drawFn: (frame, dir = 'SE') => drawArcherLightningArrowsBoardEffect(frame, dir, 1),
  },
  {
    id: 'archer_lightning_volley_t3',
    name: 'Air-Piercing Arrow Storm (Tier 3)',
    sourceUnitId: 'archer',
    sourceUnitName: 'Elven Archer',
    abilityName: 'Air-Piercing Volley (Tier 3)',
    trigger: '55 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'lightning_arrows',
    spreadTier: 3,
    hexCount: 5,
    hexRadiusPattern: '5-Arrow Wide Piercing Cone',
    damageText: '145×5 Air Storm',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Air-Piercing Volley expands the board effect to five pure white air-piercing arrows sweeping across a wider forward cone with razor-thin white wind-cut trails.',
    designSpecs: [
      'Expands from 3 to 5 pure white air-piercing arrows across a wider piercing cone',
      'Minimal cool-white shading with razor-thin 1px Mach chevrons and slipstream trails',
      'Long compressed wind charge (frames 1–7) releasing into clean piercing bursts across frames 8–11',
    ],
    frameLabels: [
      'Reach Quiver',
      'Wind Nock',
      'Air Draw',
      'Gather Gale',
      'Full Tension',
      '5-Wind Vortex',
      'Peak Charge',
      'Storm + Recoil!',
      'Recoil Follow',
      'Storm Pierce',
      'Wake Shear',
      'Fade Mist',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 3);
    },
    drawFn: (frame, dir = 'SE') => drawArcherLightningArrowsBoardEffect(frame, dir, 3),
  },
  {
    id: 'strider_plasma_volley',
    name: 'Tri-Piercing Plasma Volley (Super)',
    sourceUnitId: 'strider',
    sourceUnitName: '==>',
    abilityName: 'Tri-Piercing Volley (Super)',
    trigger: '55 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'plasma_beams',
    spreadTier: 1,
    hexCount: 3,
    hexRadiusPattern: '3-Beam Narrow Forward Fan',
    damageText: '105×3 Plasma Pierce',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      '==> locks its long legs in a wide stance, fills its plasma rig to 4/4, splits open into three muzzle lenses, and fires a narrow fan of piercing teal-cyan plasma laser beams across target lanes.',
    designSpecs: [
      '200×200 native pixel art board effect originating from ==>\'s 3 split forward lenses',
      'Laser-straight white-hot core beams wrapped in glowing #2dd4bf teal-cyan plasma sheaths',
      'Pulsing perpendicular ion containment rings travel down each piercing beam (frames 7–9)',
      'Teal-white impact rings flash on pierced enemy hexes before beams narrow and vent sparks',
    ],
    frameLabels: [
      'Wide Lock',
      'Rig Fill 2/4',
      'Rig Fill 3/4',
      'Split Barrels!',
      'Charge 3 Lenses',
      'Hold & Aim',
      'Tri-Plasma Fire!',
      'Beam Surge',
      'Deep Pierce',
      'Rig Drain',
      'Ion Afterglow',
      'Fade Sparks',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 1);
    },
    drawFn: (frame, dir = 'SE') => drawStriderPlasmaVolleyBoardEffect(frame, dir, 1),
  },
  {
    id: 'strider_plasma_volley_t3',
    name: 'Plasma Laser Barrage (Tier 3)',
    sourceUnitId: 'strider',
    sourceUnitName: '==>',
    abilityName: 'Tri-Piercing Volley (Tier 3)',
    trigger: '55 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'plasma_beams',
    spreadTier: 3,
    hexCount: 5,
    hexRadiusPattern: '5-Beam Wide Plasma Fan',
    damageText: '145×5 Plasma Overload',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Tri-Piercing Volley overcharges ==>\'s plasma rig to fire five synchronized teal-cyan laser beams across a wide forward fan, piercing every enemy in range.',
    designSpecs: [
      'Expands from 3 to 5 parallel narrow-fan plasma laser rays sweeping the forward cone',
      'Bright white-teal cores with pulsing ion rings and synchronized piercing target bursts',
      'Originates cleanly from the split chevron hull muzzle without obscuring unit silhouettes',
    ],
    frameLabels: [
      'Wide Lock',
      'Rig Fill 2/4',
      'Rig Fill 3/4',
      'Overload Split!',
      '5-Lens Charge',
      'Hold Cone',
      '5-Beam Barrage!',
      'Beam Surge',
      'Max Pierce',
      'Rig Drain',
      'Ion Afterglow',
      'Fade Sparks',
    ],
    getAffectedHexes: (dir) => {
      const dirRad = (DIRECTION_MAP[dir].degrees * Math.PI) / 180;
      let caster = { q: -2, r: 0 };
      let bestDiff = Infinity;
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          const dist = (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
          if (dist !== 2) continue;
          const pt = hexToPixel({ q, r }, 1);
          const diff = Math.abs(normalizeAngleDiff(Math.atan2(-pt.y, -pt.x), dirRad));
          if (diff < bestDiff) {
            bestDiff = diff;
            caster = { q, r };
          }
        }
      }
      return getLightningVolleyHexes(caster, dir, 3);
    },
    drawFn: (frame, dir = 'SE') => drawStriderPlasmaVolleyBoardEffect(frame, dir, 3),
  },
  {
    id: 'z4p_chain_lightning',
    name: 'Chain Lightning (Tier 1)',
    sourceUnitId: 'z4p',
    sourceUnitName: 'Z4P',
    abilityName: 'Chain Lightning (Passive)',
    trigger: 'Every Drone Lightning Attack',
    anchorMode: 'target',
    effectKind: 'chain_lightning',
    spreadTier: 1,
    hexCount: 2,
    hexRadiusPattern: 'Next 2 Hexes Behind Target',
    damageText: '38 + 26 Chain',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Drone lightning bolts detonate on the primary target and spread pure jagged lightning chains forward across the next 2 hexes directly behind them along the shot trajectory.',
    designSpecs: [
      '200×200 native pixel art centered on the primary target hex matching Fireball Cascade spread footprint',
      'Sweeping S-curved white (#ffffff) spiked whip chains wrapped in electric-cyan (#22d3ee) bloom surge forward into the 2 rear hexes',
      'Hairline cyan spiderweb tendrils bridge concave bends while vertical whip strikes & spark motes erupt inside struck hexes',
      'Pairs directly with Z4P\'s alternating Drone Z / Drone P lightning shots',
    ],
    frameLabels: [
      'Strike',
      'Detonate',
      'Whip Surge',
      'Reach',
      'Shock Ignite',
      'Surge Peak',
      'Arc Flare',
      'Crackle',
      'Sustain',
      'Simmer',
      'Static',
      'Motes',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 1),
    drawFn: (frame, dir = 'SE') => drawZ4pChainLightningBoardEffect(frame, dir, 1),
  },
  {
    id: 'z4p_chain_lightning_t2',
    name: 'Chain Lightning (Tier 2)',
    sourceUnitId: 'z4p',
    sourceUnitName: 'Z4P',
    abilityName: 'Chain Lightning (Tier 2 Upgrade)',
    trigger: 'Every Drone Attack (Tier 2)',
    anchorMode: 'target',
    effectKind: 'chain_lightning',
    spreadTier: 2,
    hexCount: 4,
    hexRadiusPattern: '4 Adjacent Hexes of Target',
    damageText: '46 + 34 Quad Chain',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 2 Chain Lightning amplifies the primary electric burst so spiked white-and-cyan whip lightning chains surge outward across all 4 adjacent hexes behind and flanking the target.',
    designSpecs: [
      'Expands Chain Lightning forward spread from 2 rear hexes to 4 adjacent rear and flanking hexes',
      'Chiseled S-curved white-core lightning ribbons with electric-cyan glow and spiderweb sub-tendrils',
      'Synchronized 12-frame electric discharge cadence matching Tier 2 Fireball Cascade',
    ],
    frameLabels: [
      'Strike',
      'Burst',
      '4-Way Surge',
      'Reach',
      'Quad Shock',
      'Surge Peak',
      'Arc Flare',
      'Crackle',
      'Sustain',
      'Simmer',
      'Static',
      'Motes',
    ],
    getAffectedHexes: (dir) => getFireballSpreadHexes({ q: 0, r: 0 }, dir, 2),
    drawFn: (frame, dir = 'SE') => drawZ4pChainLightningBoardEffect(frame, dir, 2),
  },
  {
    id: 'z4p_thunder_signal',
    name: 'Thunder Signal (Super)',
    sourceUnitId: 'z4p',
    sourceUnitName: 'Z4P',
    abilityName: 'Thunder Signal (Super)',
    trigger: '55 Mana Super Activation',
    anchorMode: 'target',
    effectKind: 'thunder_signal',
    spreadTier: 1,
    hexCount: 7,
    hexRadiusPattern: 'Target Spot + All 6 Adjacent Hexes',
    damageText: '135 + 80 Sizzle',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Replacing the Mage\'s glacier, Z4P anchors its lower pyramid and fires a straight-upward signal beam to rain a colossal spiked white-and-cyan lightning pillar straight down onto the target hex, briefly thrusting up 2 outer stone spikes per hex (12 total) on impact that vanish right after alongside sizzling lightning.',
    designSpecs: [
      '200×200 native pixel art centered on target hex (5.3× hex radius covering full 7-hex ring)',
      'Frames 0–4 anchor Z4P, fire its straight-upward cyan-white signal beam, and drop a precursor whip needle onto (0,0)',
      'Frames 5–7 slam a colossal chiseled spiked lightning pillar (#ffffff core + #22d3ee cyan bloom) straight down onto the target hex and erupt 2 outer stone spikes per Ring-1 hex',
      'Frames 8–11 spread sizzling lightning across all 7 hexes while the Tier 1 stone spikes shrink and disappear cleanly right after impact',
    ],
    frameLabels: [
      'Pyramid Open',
      'Coils Climb',
      'Anchor & Dock',
      'Lock Target',
      'Sky Whip',
      'Pillar Plunge!',
      'Pillar Slam!',
      'Stone Spikes!',
      'Spikes Peak',
      'Spikes Vanish',
      'Static Simmer',
      'Motes Fade',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawZ4pThunderSignalBoardEffect(frame, dir, 1),
  },
  {
    id: 'z4p_thunder_signal_t3',
    name: 'Thunder Signal Storm (Tier 3)',
    sourceUnitId: 'z4p',
    sourceUnitName: 'Z4P',
    abilityName: 'Thunder Signal (Tier 3 Upgrade)',
    trigger: '55 Mana Super (Tier 3)',
    anchorMode: 'target',
    effectKind: 'thunder_signal',
    spreadTier: 3,
    zoneDurationSec: 4,
    hexCount: 7,
    hexRadiusPattern: '7-Hex Impact + 4s Electro Zone',
    damageText: '175 + 4s Electro Zone',
    framesPerAnim: 12,
    cellW: BOARD_EFFECT_SIZE,
    cellH: BOARD_EFFECT_SIZE,
    summary:
      'Tier 3 Thunder Signal widens the colossal spiked lightning pillar and keeps the 2 outer-edge stone spikes per hex (12 total) upright after impact, intermittently turning on and off inconsistent lightning chains between their electrified tips for 4 seconds to form an Electro Zone.',
    designSpecs: [
      'Same grounded upward signal beam and colossal straight-downward spiked lightning pillar slam as Tier 1',
      '2 outer perimeter stone spikes per hex (12 total, fewer than Frozen Zone) remain standing with glowing cyan-white energy strictly at their sharp tips',
      'Spike-to-spike lightning chains turn off and on inconsistently across varied tip pairs for 4.0 seconds to form an Electro Zone',
    ],
    frameLabels: [
      'Pyramid Open',
      'Coils Climb',
      'Anchor & Dock',
      'Lock Target',
      'Sky Whip',
      'Pillar Plunge!',
      'Pillar Slam!',
      'Stone Spikes!',
      'Spikes Erupt!',
      'Tip Chains',
      'Zone Lock',
      'Electro Zone',
    ],
    getAffectedHexes: () => [{ q: 0, r: 0 }, ...HEX_DIRECTIONS.map((d) => ({ q: d.q, r: d.r }))],
    drawFn: (frame, dir = 'SE') => drawZ4pThunderSignalBoardEffect(frame, dir, 3),
  },
];

/**
 * Builds a single horizontal 12-frame sprite sheet (e.g. 2400×200) for a board effect
 */
export function makeBoardEffectSheet(
  effect: BoardEffectDef,
  dir: Direction8 = 'SE'
): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = effect.cellW * effect.framesPerAnim;
  sheet.height = effect.cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < effect.framesPerAnim; f++) {
    const cell = effect.drawFn(f, dir);
    ctx.drawImage(cell, f * effect.cellW, 0);
  }
  return sheet;
}
