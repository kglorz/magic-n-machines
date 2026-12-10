/**
 * Procedural 8-Directional Target Dummy Sprite Engine (Native 100x100 Pixel Art)
 *
 * Variants:
 * - 'sad' (Target Dummy): Enlarged ~31x35 px wooden & straw dummy grounded on row 60,
 *   featuring slanted sad eyebrows, droopy eyes, pale tears, and a downturned frown.
 * - 'angry' (Angry Target Dummy): Crimson-headband combat dummy with furrowed V-brows,
 *   glaring red-lit eyes, clenched scowl, and an 8-frame horizontal spinning-arms attack
 *   (inspired by rzr's torso sawblade whirl).
 *
 * Strictly snapped to the 8-color master palette (zero anti-aliasing, zero semi-transparency).
 */

import { Direction8 } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, hex, rgbaToHex } from './pixel';

export const TARGET_DUMMY_SIZE = SPRITE_SIZE; // 100

export type TargetDummyVariant = 'sad' | 'angry';

export const TARGET_DUMMY_PAL = {
  woodDark: hex('#7b4e16'),
  woodLight: hex('#946835'),
  strawLight: hex('#f4cca1'),
  strawDark: hex('#eea160'),
  cloth: hex('#564064'),
  targetRed: hex('#d95763'),
  highlight: hex('#dff6f5'),
  outline: hex('#302c2e'),
  shadow: [0x30, 0x2c, 0x2e, 191] as ColorRGBA, // #302c2e @ ~75% opacity
} as const;

export const ALLOWED_TARGET_DUMMY_HEXES = new Set<string>([
  '#7B4E16',
  '#946835',
  '#F4CCA1',
  '#EEA160',
  '#564064',
  '#D95763',
  '#DFF6F5',
  '#302C2E',
]);

export interface TargetDummySheetMeta {
  action: 'idle' | 'move' | 'attack' | 'hit' | 'death' | 'passive' | 'super' | 'lift' | 'float' | 'drop';
  frames: number;
  fps: number;
  loop: boolean;
}

export const TARGET_DUMMY_ACTIONS: TargetDummySheetMeta[] = [
  { action: 'idle', frames: 6, fps: 8, loop: true },
  { action: 'move', frames: 8, fps: 12, loop: false },
  { action: 'hit', frames: 4, fps: 12, loop: false },
  { action: 'death', frames: 10, fps: 10, loop: false },
  { action: 'passive', frames: 6, fps: 8, loop: true },
  { action: 'super', frames: 6, fps: 8, loop: true },
  { action: 'lift', frames: 6, fps: 8, loop: true },
  { action: 'float', frames: 6, fps: 8, loop: true },
  { action: 'drop', frames: 6, fps: 8, loop: false },
];

export const ANGRY_TARGET_DUMMY_ACTIONS: TargetDummySheetMeta[] = [
  { action: 'idle', frames: 6, fps: 8, loop: true },
  { action: 'move', frames: 8, fps: 12, loop: false },
  { action: 'attack', frames: 8, fps: 14, loop: false },
  { action: 'hit', frames: 4, fps: 12, loop: false },
  { action: 'death', frames: 10, fps: 10, loop: false },
  { action: 'passive', frames: 6, fps: 8, loop: true },
  { action: 'super', frames: 6, fps: 8, loop: true },
  { action: 'lift', frames: 6, fps: 8, loop: true },
  { action: 'float', frames: 6, fps: 8, loop: true },
  { action: 'drop', frames: 6, fps: 8, loop: false },
];

type CanonicalFacing = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

interface DirectionProfile {
  facing: CanonicalFacing;
  bullseyeDx: number | null; // null = back views
  bullseyeHalfW: number;
  burlapDx: number | null;
  crossbarSpan: number;
  hitDir: number; // +1 knocks/faces right-ward on knock, -1 opposite
  faceOffsetX: number; // horizontal center shift of facial features
  faceSign: number; // +1 for E/SE, -1 for W/SW, 0 for S/back
  showFace: boolean;
}

function getDirectionProfile(dir: Direction8): DirectionProfile {
  switch (dir) {
    case 'S':
      return {
        facing: 'S',
        bullseyeDx: 0,
        bullseyeHalfW: 3,
        burlapDx: null,
        crossbarSpan: 14,
        hitDir: 1,
        faceOffsetX: 0,
        faceSign: 0,
        showFace: true,
      };
    case 'SE':
      return {
        facing: 'SE',
        bullseyeDx: 2,
        bullseyeHalfW: 2,
        burlapDx: -4,
        crossbarSpan: 12,
        hitDir: -1,
        faceOffsetX: 2,
        faceSign: 1,
        showFace: true,
      };
    case 'SW':
      return {
        facing: 'SW',
        bullseyeDx: -2,
        bullseyeHalfW: 2,
        burlapDx: 4,
        crossbarSpan: 12,
        hitDir: 1,
        faceOffsetX: -2,
        faceSign: -1,
        showFace: true,
      };
    case 'E':
      return {
        facing: 'E',
        bullseyeDx: 4,
        bullseyeHalfW: 1,
        burlapDx: -3,
        crossbarSpan: 9,
        hitDir: -1,
        faceOffsetX: 4,
        faceSign: 1,
        showFace: true,
      };
    case 'W':
      return {
        facing: 'W',
        bullseyeDx: -4,
        bullseyeHalfW: 1,
        burlapDx: 3,
        crossbarSpan: 9,
        hitDir: 1,
        faceOffsetX: -4,
        faceSign: -1,
        showFace: true,
      };
    case 'NE':
      return {
        facing: 'NE',
        bullseyeDx: null,
        bullseyeHalfW: 0,
        burlapDx: -2,
        crossbarSpan: 12,
        hitDir: -1,
        faceOffsetX: 0,
        faceSign: 1,
        showFace: false,
      };
    case 'NW':
      return {
        facing: 'NW',
        bullseyeDx: null,
        bullseyeHalfW: 0,
        burlapDx: 2,
        crossbarSpan: 12,
        hitDir: 1,
        faceOffsetX: 0,
        faceSign: -1,
        showFace: false,
      };
    case 'N':
      return {
        facing: 'N',
        bullseyeDx: null,
        bullseyeHalfW: 0,
        burlapDx: 0,
        crossbarSpan: 14,
        hitDir: -1,
        faceOffsetX: 0,
        faceSign: 0,
        showFace: false,
      };
  }
}

/** Applies a 1px silhouette outline using ONLY outline or highlight color */
function applyHardOutline(g: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(g.data);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const i = (y * g.w + x) * 4;
      if (copy[i + 3] > 0) continue;
      let touchesBody = false;
      for (const [dx, dy] of dirs) {
        const ni = ((y + dy) * g.w + (x + dx)) * 4;
        if (copy[ni + 3] === 255) {
          touchesBody = true;
          break;
        }
      }
      if (touchesBody) {
        g.set(x, y, outlineCol);
      }
    }
  }
}

/** Draws a crisp integer pixel line (no alpha blending) */
function drawCrispArmSegment(
  g: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  isFront: boolean
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = Math.round(x0 + dx * t);
    const py = Math.round(y0 + dy * t);
    const isTip = i >= steps - 1;
    const topCol = isTip
      ? TARGET_DUMMY_PAL.targetRed
      : isFront
        ? TARGET_DUMMY_PAL.woodLight
        : TARGET_DUMMY_PAL.woodDark;
    const botCol = isTip ? TARGET_DUMMY_PAL.woodDark : TARGET_DUMMY_PAL.woodDark;
    g.set(px, py - 1, topCol);
    g.set(px, py, isFront ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
    g.set(px, py + 1, botCol);
    if (isFront && Math.abs(dx) >= Math.abs(dy)) {
      g.set(px + (dx >= 0 ? 0 : 0), py, isTip ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.woodLight);
    }
  }
}

/** Draws enlarged straw-stuffed chibi head (~13x11 + crown gather) with sad or angry expression */
function drawDummyHead(
  g: PixelGrid,
  hx: number,
  hy: number,
  prof: DirectionProfile,
  variant: TargetDummyVariant,
  opts?: {
    tiltShift?: number;
    drawFace?: boolean;
    wincing?: boolean;
  }
): void {
  const tiltShift = opts?.tiltShift ?? 0;
  const drawFace = opts?.drawFace ?? prof.showFace;
  const wincing = Boolean(opts?.wincing);

  // 13x11 rounded straw sack head
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const dist = (dx * dx) / 38.5 + (dy * dy) / 24.5;
      if (dist > 1.0) continue;
      const sx = hx + dx + (dy < -1 ? tiltShift : 0);
      const sy = hy + dy;
      const isLit = dx * 0.8 + dy <= 0;
      g.set(sx, sy, isLit ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }

  // Tied sack gather crown at top (hy - 6 .. hy - 7)
  for (let dx = -2; dx <= 2; dx++) {
    g.set(hx + tiltShift + dx, hy - 6, dx <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
  }
  g.set(hx + tiltShift - 1, hy - 7, TARGET_DUMMY_PAL.strawLight);
  g.set(hx + tiltShift, hy - 7, TARGET_DUMMY_PAL.strawLight);
  g.set(hx + tiltShift + 1, hy - 7, TARGET_DUMMY_PAL.strawDark);

  // Crown rope cinch
  for (let dx = -3; dx <= 3; dx++) {
    g.set(hx + tiltShift + dx, hy - 5, variant === 'angry' ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth);
  }

  // Angry dummy crimson headband across forehead / around crown
  if (variant === 'angry') {
    for (let dx = -5; dx <= 5; dx++) {
      const sx = hx + dx + tiltShift;
      if (Math.abs(dx) === 5) {
        g.set(sx, hy - 3, TARGET_DUMMY_PAL.cloth);
      } else {
        g.set(sx, hy - 3, TARGET_DUMMY_PAL.targetRed);
      }
    }
    // Back headband knot & fluttering tail ribbons visible on N/NE/NW
    if (!drawFace) {
      const kSide = prof.faceSign === 0 ? 1 : -prof.faceSign;
      g.set(hx + kSide, hy - 3, TARGET_DUMMY_PAL.highlight);
      g.set(hx + kSide * 2, hy - 2, TARGET_DUMMY_PAL.targetRed);
      g.set(hx + kSide * 3, hy - 1, TARGET_DUMMY_PAL.targetRed);
      g.set(hx + kSide * 1, hy - 2, TARGET_DUMMY_PAL.cloth);
    }
  }

  // Neck tie right under the head
  for (let dx = -4; dx <= 4; dx++) {
    g.set(hx + dx, hy + 5, TARGET_DUMMY_PAL.cloth);
  }

  // Back of head burlap seam when facing away
  if (!drawFace) {
    g.set(hx, hy - 1, TARGET_DUMMY_PAL.woodDark);
    g.set(hx, hy, TARGET_DUMMY_PAL.cloth);
    g.set(hx, hy + 1, TARGET_DUMMY_PAL.cloth);
    g.set(hx - 1, hy + 1, TARGET_DUMMY_PAL.woodDark);
    g.set(hx + 1, hy, TARGET_DUMMY_PAL.woodDark);
    return;
  }

  // Facial expressions on S, SE, SW, E, W
  const fx = hx + prof.faceOffsetX;

  if (variant === 'sad') {
    if (prof.facing === 'S') {
      // Slanted upward sad eyebrows
      g.set(fx - 4, hy - 2, TARGET_DUMMY_PAL.outline);
      g.set(fx - 3, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx - 2, hy - 3, TARGET_DUMMY_PAL.outline);

      g.set(fx + 2, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx + 3, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx + 4, hy - 2, TARGET_DUMMY_PAL.outline);

      if (wincing) {
        // Wincing "> <" eyes on impact
        g.set(fx - 3, hy - 1, TARGET_DUMMY_PAL.outline);
        g.set(fx - 2, hy, TARGET_DUMMY_PAL.outline);
        g.set(fx - 3, hy + 1, TARGET_DUMMY_PAL.outline);

        g.set(fx + 3, hy - 1, TARGET_DUMMY_PAL.outline);
        g.set(fx + 2, hy, TARGET_DUMMY_PAL.outline);
        g.set(fx + 3, hy + 1, TARGET_DUMMY_PAL.outline);
      } else {
        // Droopy 2x2 eyes with pale highlight dot
        g.set(fx - 3, hy - 1, TARGET_DUMMY_PAL.highlight);
        g.set(fx - 2, hy - 1, TARGET_DUMMY_PAL.outline);
        g.set(fx - 3, hy, TARGET_DUMMY_PAL.outline);
        g.set(fx - 2, hy, TARGET_DUMMY_PAL.outline);

        g.set(fx + 2, hy - 1, TARGET_DUMMY_PAL.highlight);
        g.set(fx + 3, hy - 1, TARGET_DUMMY_PAL.outline);
        g.set(fx + 2, hy, TARGET_DUMMY_PAL.outline);
        g.set(fx + 3, hy, TARGET_DUMMY_PAL.outline);
      }

      // Visible pale teardrops welling under outer eye corners
      g.set(fx - 3, hy + 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx - 4, hy + 2, TARGET_DUMMY_PAL.highlight);
      g.set(fx + 3, hy + 1, TARGET_DUMMY_PAL.highlight);

      // Clear downturned sad frown
      g.set(fx - 2, hy + 3, TARGET_DUMMY_PAL.outline);
      g.set(fx - 1, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx + 1, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx + 2, hy + 3, TARGET_DUMMY_PAL.outline);
    } else if (prof.facing === 'SE' || prof.facing === 'SW') {
      const s = prof.faceSign; // +1 right, -1 left
      // Foreshortened sad eyebrows
      g.set(fx - s * 3, hy - 2, TARGET_DUMMY_PAL.outline);
      g.set(fx - s * 2, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 1, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 2, hy - 2, TARGET_DUMMY_PAL.outline);

      // Far eye (1x2) + near eye (2x2)
      g.set(fx - s * 2, hy - 1, TARGET_DUMMY_PAL.outline);
      g.set(fx - s * 2, hy, TARGET_DUMMY_PAL.outline);

      g.set(fx + s * 1, hy - 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx + s * 2, hy - 1, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 1, hy, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 2, hy, TARGET_DUMMY_PAL.outline);

      // Teardrop + downturned frown
      g.set(fx + s * 2, hy + 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx - s * 2, hy + 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx - s * 1, hy + 3, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 1, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 2, hy + 3, TARGET_DUMMY_PAL.outline);
    } else {
      // Side profile E / W
      const s = prof.faceSign;
      g.set(fx - s * 1, hy - 3, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy - 2, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy - 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx + s * 1, hy - 1, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 1, hy, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy + 1, TARGET_DUMMY_PAL.highlight);
      g.set(fx - s * 1, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx, hy + 2, TARGET_DUMMY_PAL.outline);
      g.set(fx + s * 1, hy + 3, TARGET_DUMMY_PAL.outline);
    }
    return;
  }

  // Angry variant expression: steep furrowed V-brows, glaring red-lit eyes, clenched scowl
  if (prof.facing === 'S') {
    // V-shaped furrowed eyebrows
    g.set(fx - 4, hy - 2, TARGET_DUMMY_PAL.outline);
    g.set(fx - 3, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx - 2, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx - 1, hy, TARGET_DUMMY_PAL.outline);

    g.set(fx + 4, hy - 2, TARGET_DUMMY_PAL.outline);
    g.set(fx + 3, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + 2, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + 1, hy, TARGET_DUMMY_PAL.outline);

    // Narrowed blazing red/white eyes tucked beneath furrowed brow
    g.set(fx - 3, hy, TARGET_DUMMY_PAL.highlight);
    g.set(fx - 2, hy, TARGET_DUMMY_PAL.targetRed);
    g.set(fx - 3, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx - 2, hy + 1, TARGET_DUMMY_PAL.outline);

    g.set(fx + 2, hy, TARGET_DUMMY_PAL.targetRed);
    g.set(fx + 3, hy, TARGET_DUMMY_PAL.highlight);
    g.set(fx + 2, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + 3, hy + 1, TARGET_DUMMY_PAL.outline);

    // Clenched grit-teeth scowl
    g.set(fx - 2, hy + 3, TARGET_DUMMY_PAL.outline);
    g.set(fx - 1, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx + 1, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx + 2, hy + 3, TARGET_DUMMY_PAL.outline);
    g.set(fx - 1, hy + 3, TARGET_DUMMY_PAL.highlight);
    g.set(fx, hy + 3, TARGET_DUMMY_PAL.outline);
    g.set(fx + 1, hy + 3, TARGET_DUMMY_PAL.highlight);
  } else if (prof.facing === 'SE' || prof.facing === 'SW') {
    const s = prof.faceSign;
    g.set(fx - s * 3, hy - 2, TARGET_DUMMY_PAL.outline);
    g.set(fx - s * 2, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 1, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 2, hy - 2, TARGET_DUMMY_PAL.outline);

    g.set(fx - s * 2, hy, TARGET_DUMMY_PAL.targetRed);
    g.set(fx - s * 2, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 1, hy, TARGET_DUMMY_PAL.highlight);
    g.set(fx + s * 2, hy, TARGET_DUMMY_PAL.targetRed);
    g.set(fx + s * 1, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 2, hy + 1, TARGET_DUMMY_PAL.outline);

    g.set(fx - s * 1, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy + 3, TARGET_DUMMY_PAL.highlight);
    g.set(fx + s * 1, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 2, hy + 3, TARGET_DUMMY_PAL.outline);
  } else {
    // Profile E / W
    const s = prof.faceSign;
    g.set(fx - s * 1, hy - 2, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 1, hy - 1, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy, TARGET_DUMMY_PAL.highlight);
    g.set(fx + s * 1, hy, TARGET_DUMMY_PAL.targetRed);
    g.set(fx, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx + s * 1, hy + 1, TARGET_DUMMY_PAL.outline);
    g.set(fx - s * 1, hy + 2, TARGET_DUMMY_PAL.outline);
    g.set(fx, hy + 3, TARGET_DUMMY_PAL.highlight);
    g.set(fx + s * 1, hy + 3, TARGET_DUMMY_PAL.outline);
  }
}

/** Draws the enlarged wooden base block fixed around y = 56..59 -> row 60 bottom outline */
function drawWoodenBase(g: PixelGrid, cx = 50, baseTopY = 56): void {
  // Upper lit bevel (13px interior -> 15px with outline)
  for (let dx = -6; dx <= 6; dx++) {
    g.set(cx + dx, baseTopY, dx <= 2 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
  }
  // Lower heavy plinth (15px interior -> 17px with outline)
  for (let dx = -7; dx <= 7; dx++) {
    g.set(cx + dx, baseTopY + 1, dx <= 0 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
    g.set(cx + dx, baseTopY + 2, TARGET_DUMMY_PAL.woodDark);
    g.set(cx + dx, baseTopY + 3, TARGET_DUMMY_PAL.woodDark);
  }
  // Subtle front peg / bevel highlights
  g.set(cx - 4, baseTopY + 2, TARGET_DUMMY_PAL.woodLight);
  g.set(cx + 3, baseTopY + 2, TARGET_DUMMY_PAL.woodLight);
}

interface SpinBlurArc {
  angleStart: number;
  angleEnd: number;
  radiusOffset: number;
  hotTip?: boolean;
}

/** Draws the standing wooden target dummy (supports spinning-arm attack pose on angry variant) */
function drawStandingDummy(
  g: PixelGrid,
  dir: Direction8,
  variant: TargetDummyVariant,
  opts: {
    headDx: number;
    headDy?: number;
    barDx: number;
    barDy?: number;
    torsoDx: number;
    baseDy?: number;
    outlineFlash?: boolean;
    wincing?: boolean;
    spinAngle?: number | null;
    spinBlur?: SpinBlurArc[];
    flyingStraw?: Array<{ x: number; y: number; light?: boolean }>;
  }
): void {
  const CX = 50;
  const prof = getDirectionProfile(dir);
  const headDx = opts.headDx;
  const headDy = opts.headDy ?? 0;
  const barDx = opts.barDx;
  const barDy = opts.barDy ?? 0;
  const torsoDx = opts.torsoDx;
  const baseDy = opts.baseDy ?? 0;
  const torsoCx = CX + torsoDx;
  const spinAngle = opts.spinAngle ?? null;

  // 1. Wooden base block (bottom outline rests cleanly on row 60 when baseDy === 0)
  drawWoodenBase(g, CX, 56 + baseDy);

  // 2. Wooden center post connecting base to torso
  for (let py = 52 + baseDy; py <= 56 + baseDy; py++) {
    const px = py <= 54 + baseDy ? torsoCx : CX + Math.round(torsoDx * 0.5);
    g.set(px - 2, py, TARGET_DUMMY_PAL.woodLight);
    g.set(px - 1, py, TARGET_DUMMY_PAL.woodLight);
    g.set(px, py, TARGET_DUMMY_PAL.woodDark);
    g.set(px + 1, py, TARGET_DUMMY_PAL.woodDark);
  }

  // 3. Arms: either static crossbar OR horizontal elliptical spinning arms (back half behind torso)
  const spinCy = 44 + baseDy + barDy;
  const spinRx = 16.5;
  const spinRy = 4.6;
  let frontSpinTip: { x: number; y: number } | null = null;

  if (spinAngle !== null) {
    const a1 = spinAngle;
    const a2 = spinAngle + Math.PI;
    for (const a of [a1, a2]) {
      const sinA = Math.sin(a);
      const tipX = torsoCx + Math.cos(a) * spinRx;
      const tipY = spinCy + sinA * spinRy;
      if (sinA < 0) {
        drawCrispArmSegment(g, torsoCx, spinCy, tipX, tipY, false);
      } else {
        frontSpinTip = { x: tipX, y: tipY };
      }
    }
  } else {
    // 3px thick static wooden crossbar (interior span +/-14 => 31px total width with outline)
    const armY = 43 + baseDy + barDy;
    const span = prof.crossbarSpan;
    for (let dx = -span; dx <= span; dx++) {
      const ax = CX + barDx + dx;
      const isCap = Math.abs(dx) === span;
      g.set(
        ax,
        armY,
        isCap ? (variant === 'angry' ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.woodDark) : dx <= 2 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark
      );
      g.set(
        ax,
        armY + 1,
        isCap ? TARGET_DUMMY_PAL.woodDark : dx <= 0 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark
      );
      g.set(ax, armY + 2, TARGET_DUMMY_PAL.woodDark);
    }
  }

  // 4. Enlarged chunky straw-stuffed torso
  const halfWByRow: Record<number, number> = {
    39: 3,
    40: 5,
    41: 6,
    42: 7,
    43: 7,
    44: 7,
    45: 7,
    46: 7,
    47: 7,
    48: 7,
    49: 7,
    50: 6,
    51: 5,
    52: 4,
  };
  for (let relY = 39; relY <= 52; relY++) {
    const halfW = halfWByRow[relY] ?? 6;
    const ty = relY + baseDy;
    for (let dx = -halfW; dx <= halfW; dx++) {
      const tx = torsoCx + dx;
      const isLit = dx <= 1 && relY <= 48;
      g.set(tx, ty, isLit ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }

  // 5. Waist rope tie (crimson center accent for angry dummy)
  for (let dx = -5; dx <= 5; dx++) {
    const col =
      variant === 'angry' && Math.abs(dx) <= 1 ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth;
    g.set(torsoCx + dx, 51 + baseDy, col);
  }

  // 6. Tattered burlap patch visible on back & peeking on angled/side views
  if (prof.burlapDx !== null) {
    const bx = torsoCx + prof.burlapDx;
    for (let relY = 43; relY <= 48; relY++) {
      const py = relY + baseDy;
      for (let px = bx - 2; px <= bx + 2; px++) {
        if (relY === 48 && px === bx + 2) continue;
        if (relY === 43 && px === bx - 2) continue;
        if (Math.abs(px - torsoCx) <= 5) {
          g.set(px, py, TARGET_DUMMY_PAL.cloth);
        }
      }
    }
    if (!prof.showFace) {
      g.set(bx - 1, 44 + baseDy, TARGET_DUMMY_PAL.strawDark);
      g.set(bx + 1, 46 + baseDy, TARGET_DUMMY_PAL.strawDark);
      g.set(bx - 1, 47 + baseDy, TARGET_DUMMY_PAL.strawLight);
    }
  }

  // 7. Painted red-and-white chest bullseye (7x7 on front S, foreshortened on SE/SW & E/W)
  if (prof.bullseyeDx !== null) {
    const tcx = torsoCx + prof.bullseyeDx;
    const tcy = 45 + baseDy;
    const hw = prof.bullseyeHalfW;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -hw; dx <= hw; dx++) {
        if (hw === 3 && Math.abs(dx) === 3 && Math.abs(dy) >= 2) continue;
        if (hw === 3 && Math.abs(dy) === 3 && Math.abs(dx) >= 2) continue;
        if (hw === 2 && Math.abs(dx) === 2 && Math.abs(dy) === 3) continue;
        if (hw === 1 && Math.abs(dy) === 3) continue;
        if (Math.abs(tcx + dx - torsoCx) > 6) continue;

        const normDx = hw === 3 ? dx : hw === 2 ? dx * 1.35 : dx * 2.2;
        const r = Math.hypot(normDx, dy);
        const col =
          r <= 0.85
            ? TARGET_DUMMY_PAL.targetRed
            : r <= 2.15
              ? TARGET_DUMMY_PAL.highlight
              : TARGET_DUMMY_PAL.targetRed;
        g.set(tcx + dx, tcy + dy, col);
      }
    }
  }

  // 8. Front half of spinning arm (if spinning, crosses visibly IN FRONT of torso!)
  if (frontSpinTip) {
    drawCrispArmSegment(g, torsoCx, spinCy, frontSpinTip.x, frontSpinTip.y, true);
  } else if (spinAngle === null && (prof.facing === 'E' || prof.facing === 'W')) {
    // Side-view crossbar wooden hub peg projecting outward from torso side
    const hubX = torsoCx + prof.faceSign * 3;
    for (let dy = -1; dy <= 1; dy++) {
      g.set(hubX, 44 + baseDy + dy, dy < 1 ? TARGET_DUMMY_PAL.woodLight : TARGET_DUMMY_PAL.woodDark);
      g.set(hubX + prof.faceSign, 44 + baseDy + dy, TARGET_DUMMY_PAL.woodDark);
    }
  }

  // 9. Enlarged expressive head
  drawDummyHead(g, CX + headDx, 33 + baseDy + headDy, prof, variant, {
    tiltShift: Math.sign(headDx),
    wincing: opts.wincing,
  });

  // 10. Hard-edged 1px outline (#dff6f5 on hit flash frames, #302c2e otherwise)
  applyHardOutline(g, opts.outlineFlash ? TARGET_DUMMY_PAL.highlight : TARGET_DUMMY_PAL.outline);

  // 11. RZR-style horizontal spinning-arm motion blur streaks (strictly opaque palette colors!)
  if (opts.spinBlur && opts.spinBlur.length > 0) {
    for (const arc of opts.spinBlur) {
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = arc.angleStart + (arc.angleEnd - arc.angleStart) * t;
        const rx = spinRx + arc.radiusOffset;
        const ry = spinRy + arc.radiusOffset * 0.35;
        const sx = Math.round(torsoCx + Math.cos(a) * rx);
        const sy = Math.round(spinCy + Math.sin(a) * ry);
        const isFrontArc = Math.sin(a) >= 0;
        if (sx < 0 || sx >= g.w || sy < 0 || sy >= g.h) continue;
        const existingA = g.data[(sy * g.w + sx) * 4 + 3];
        // Back-half trails never draw on top of solid torso/head pixels; front-half sweeps over chest
        if (!isFrontArc && existingA > 0) continue;

        const col =
          arc.hotTip && t > 0.68
            ? TARGET_DUMMY_PAL.highlight
            : t > 0.42
              ? TARGET_DUMMY_PAL.targetRed
              : TARGET_DUMMY_PAL.strawLight;
        g.set(sx, sy, col);
      }
    }
  }

  // 12. Loose flying straw wisps after outline
  if (opts.flyingStraw) {
    for (const bit of opts.flyingStraw) {
      g.set(bit.x, bit.y, bit.light ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }
}

/** Renders enlarged 10-frame death sequence: crossbar snaps, head tumbles, flat pile by frame 5 (idx 4) */
function drawDeathDummyFrame(
  g: PixelGrid,
  dir: Direction8,
  frameIdx: number,
  variant: TargetDummyVariant
): void {
  const f = Math.min(4, Math.max(0, frameIdx));
  const prof = getDirectionProfile(dir);
  const fallDir = prof.hitDir;
  const CX = 50;

  if (f === 0) {
    drawWoodenBase(g, CX, 56);
    for (let py = 52; py <= 56; py++) {
      g.set(CX - 2, py, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - 1, py, TARGET_DUMMY_PAL.woodLight);
      g.set(CX, py, TARGET_DUMMY_PAL.woodDark);
      g.set(CX + 1, py, TARGET_DUMMY_PAL.woodDark);
    }
    // Snapped crossbar halves drooping outward
    for (let i = 1; i <= 11; i++) {
      const droop = i >= 8 ? 3 : i >= 4 ? 2 : 1;
      g.set(CX - 3 - i, 43 + droop, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - 3 - i, 44 + droop, TARGET_DUMMY_PAL.woodDark);
      g.set(CX + 3 + i, 43 + droop, TARGET_DUMMY_PAL.woodLight);
      g.set(CX + 3 + i, 44 + droop, TARGET_DUMMY_PAL.woodDark);
    }
    for (let ty = 40; ty <= 52; ty++) {
      const hw = ty <= 41 || ty >= 51 ? 4 : 6;
      for (let dx = -hw; dx <= hw; dx++) {
        g.set(CX + fallDir + dx, ty, dx <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      }
    }
    for (let dx = -5; dx <= 5; dx++) {
      g.set(
        CX + fallDir + dx,
        51,
        variant === 'angry' && Math.abs(dx) <= 1 ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth
      );
    }
    if (prof.bullseyeDx !== null) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
          const r = Math.hypot(dx, dy);
          g.set(
            CX + fallDir + prof.bullseyeDx + dx,
            45 + dy,
            r <= 0.8 ? TARGET_DUMMY_PAL.targetRed : r <= 1.6 ? TARGET_DUMMY_PAL.highlight : TARGET_DUMMY_PAL.targetRed
          );
        }
      }
    }
    drawDummyHead(g, CX + fallDir * 2, 34, prof, variant, { tiltShift: fallDir, wincing: true });
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX - fallDir * 11, 33, TARGET_DUMMY_PAL.strawLight);
    g.set(CX + fallDir * 12, 37, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 1) {
    drawWoodenBase(g, CX, 56);
    for (let step = 0; step <= 13; step++) {
      const px = CX + Math.round(fallDir * step * 0.58);
      const py = 56 - step;
      if (step <= 4) {
        g.set(px - 1, py, TARGET_DUMMY_PAL.woodLight);
        g.set(px, py, TARGET_DUMMY_PAL.woodLight);
        g.set(px + 1, py, TARGET_DUMMY_PAL.woodDark);
      } else {
        for (let w = -5; w <= 5; w++) {
          g.set(px + w, py, w <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
        }
        if (step === 6) {
          for (let w = -5; w <= 5; w++) {
            g.set(px + w, py, variant === 'angry' ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth);
          }
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      g.set(CX - fallDir * (8 + i), 51 + Math.floor(i / 2), TARGET_DUMMY_PAL.woodLight);
      g.set(CX - fallDir * (8 + i), 52 + Math.floor(i / 2), TARGET_DUMMY_PAL.woodDark);
    }
    drawDummyHead(g, CX + fallDir * 12, 39, prof, variant, { tiltShift: fallDir, wincing: true });
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 7, 36, TARGET_DUMMY_PAL.strawLight);
    g.set(CX - fallDir * 6, 44, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 2) {
    drawWoodenBase(g, CX - fallDir * 2, 56);
    for (let step = 0; step <= 15; step++) {
      const px = CX + Math.round(fallDir * step * 0.88);
      const py = 57 - Math.round((15 - step) * 0.36);
      if (step <= 4) {
        g.set(px, py, TARGET_DUMMY_PAL.woodLight);
        g.set(px, py + 1, TARGET_DUMMY_PAL.woodDark);
      } else {
        for (let h = -3; h <= 3; h++) {
          g.set(px, py + h, h <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
        }
      }
    }
    for (let i = 0; i <= 6; i++) {
      g.set(CX - fallDir * (6 + i), 56, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - fallDir * (6 + i), 57, TARGET_DUMMY_PAL.woodDark);
    }
    drawDummyHead(g, CX + fallDir * 15, 50, prof, variant, { tiltShift: 0, wincing: true });
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 6, 48, TARGET_DUMMY_PAL.strawLight);
    g.set(CX + fallDir * 18, 46, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  if (f === 3) {
    drawWoodenBase(g, CX - fallDir * 3, 56);
    for (let dx = -3; dx <= 11; dx++) {
      const px = CX + fallDir * dx;
      if (dx <= 1) {
        g.set(px, 56, TARGET_DUMMY_PAL.woodLight);
        g.set(px, 57, TARGET_DUMMY_PAL.woodDark);
        g.set(px, 58, TARGET_DUMMY_PAL.woodDark);
      } else {
        for (let y = 53; y <= 58; y++) {
          g.set(px, y, y <= 55 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
        }
      }
    }
    for (let y = 54; y <= 58; y++) {
      g.set(CX + fallDir * 4, y, variant === 'angry' ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth);
    }
    for (let i = 0; i <= 6; i++) {
      g.set(CX - fallDir * (7 + i), 57, TARGET_DUMMY_PAL.woodLight);
      g.set(CX - fallDir * (7 + i), 58, TARGET_DUMMY_PAL.woodDark);
    }
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if ((dx * dx) / 17 + (dy * dy) / 10 > 1.0) continue;
        g.set(CX + fallDir * 14 + dx, 55 + dy, dy <= 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      }
    }
    if (variant === 'angry') {
      for (let dy = -3; dy <= 3; dy++) g.set(CX + fallDir * 13, 55 + dy, TARGET_DUMMY_PAL.targetRed);
    }
    applyHardOutline(g, TARGET_DUMMY_PAL.outline);
    g.set(CX + fallDir * 9, 49, TARGET_DUMMY_PAL.strawLight);
    g.set(CX - fallDir * 9, 53, TARGET_DUMMY_PAL.strawDark);
    return;
  }

  // Frames 5..10 (f === 4): Resting flat pile of timber and straw (grounded cleanly to row 60)
  for (let dx = -12; dx <= -5; dx++) {
    const px = CX + fallDir * dx;
    g.set(px, 57, TARGET_DUMMY_PAL.woodLight);
    g.set(px, 58, TARGET_DUMMY_PAL.woodDark);
    g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
  }
  for (let dx = -4; dx <= 8; dx++) {
    const px = CX + fallDir * dx;
    if (dx <= 0) {
      g.set(px, 56, TARGET_DUMMY_PAL.woodLight);
      g.set(px, 57, TARGET_DUMMY_PAL.woodDark);
      g.set(px, 58, TARGET_DUMMY_PAL.woodDark);
      g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
    } else {
      g.set(px, 54, TARGET_DUMMY_PAL.strawLight);
      g.set(px, 55, TARGET_DUMMY_PAL.strawLight);
      g.set(px, 56, dx <= 4 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
      g.set(px, 57, TARGET_DUMMY_PAL.strawDark);
      g.set(px, 58, TARGET_DUMMY_PAL.strawDark);
      g.set(px, 59, TARGET_DUMMY_PAL.woodDark);
    }
  }
  g.set(CX + fallDir * 2, 55, variant === 'angry' ? TARGET_DUMMY_PAL.targetRed : TARGET_DUMMY_PAL.cloth);
  g.set(CX + fallDir * 2, 56, TARGET_DUMMY_PAL.cloth);
  g.set(CX + fallDir * 3, 56, TARGET_DUMMY_PAL.cloth);
  if (prof.bullseyeDx !== null) {
    g.set(CX + fallDir * 5, 55, TARGET_DUMMY_PAL.targetRed);
    g.set(CX + fallDir * 6, 55, TARGET_DUMMY_PAL.highlight);
    g.set(CX + fallDir * 5, 56, TARGET_DUMMY_PAL.highlight);
    g.set(CX + fallDir * 6, 56, TARGET_DUMMY_PAL.targetRed);
  } else {
    g.set(CX + fallDir * 5, 56, TARGET_DUMMY_PAL.cloth);
  }

  for (let dy = -3; dy <= 2; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if ((dx * dx) / 17 + (dy * dy) / 7.5 > 1.0) continue;
      g.set(CX + fallDir * 12 + dx, 57 + dy, dy < 0 ? TARGET_DUMMY_PAL.strawLight : TARGET_DUMMY_PAL.strawDark);
    }
  }
  if (variant === 'angry') {
    for (let dy = -2; dy <= 2; dy++) g.set(CX + fallDir * 11, 57 + dy, TARGET_DUMMY_PAL.targetRed);
  }
  for (let dx = -3; dx <= 5; dx++) {
    g.set(CX + fallDir * dx, 53, TARGET_DUMMY_PAL.woodLight);
  }

  applyHardOutline(g, TARGET_DUMMY_PAL.outline);
  g.set(CX - fallDir * 14, 59, TARGET_DUMMY_PAL.strawLight);
  g.set(CX + fallDir * 16, 59, TARGET_DUMMY_PAL.strawDark);
  g.set(CX + fallDir * 1, 60, TARGET_DUMMY_PAL.strawLight);
}

/**
 * Pure PixelGrid builder supporting both 'sad' and 'angry' variants.
 */
export function buildTargetDummyFrameGrid(
  dir: Direction8,
  state: AnimState,
  frame: number,
  variant: TargetDummyVariant = 'sad'
): PixelGrid {
  const g = new PixelGrid(TARGET_DUMMY_SIZE, TARGET_DUMMY_SIZE);
  const prof = getDirectionProfile(dir);

  if (variant === 'angry' && state === 'attack') {
    const f = ((frame % 8) + 8) % 8;
    const facingDir = prof.faceSign !== 0 ? prof.faceSign : 1;
    // Rapid horizontal arm-spin sequence inspired by rzr's torso sawblade whirl
    const spinAngles = [-0.35, 0.75, 2.05, 3.35, 4.7, 6.0, 6.95, 0.0];
    const lungeOffsets = [-1, 1, 2, 2, 1, 1, 0, 0];
    const headBobs = [-1, 1, 1, 2, 1, 0, 0, 0];

    const angle = spinAngles[f];
    const torsoDx = facingDir * lungeOffsets[f];
    const headDx = facingDir * headBobs[f];

    let spinBlur: SpinBlurArc[] | undefined;
    if (f >= 1 && f <= 5) {
      spinBlur = [
        { angleStart: angle - 1.35, angleEnd: angle + 0.12, radiusOffset: 1.4, hotTip: true },
        { angleStart: angle + Math.PI - 1.35, angleEnd: angle + Math.PI + 0.12, radiusOffset: 1.4, hotTip: true },
        { angleStart: angle - 2.1, angleEnd: angle - 0.65, radiusOffset: 2.3, hotTip: false },
      ];
    } else if (f === 6) {
      spinBlur = [
        { angleStart: angle - 0.9, angleEnd: angle, radiusOffset: 1.1, hotTip: true },
      ];
    }

    drawStandingDummy(g, dir, variant, {
      headDx,
      headDy: f === 0 ? 1 : 0,
      barDx: torsoDx,
      barDy: f === 2 || f === 3 ? -1 : 0,
      torsoDx,
      spinAngle: f === 7 ? null : angle,
      spinBlur,
    });
    return g;
  }

  if (state === 'hit') {
    const f = ((frame % 4) + 4) % 4;
    if (f === 0) {
      drawStandingDummy(g, dir, variant, {
        headDx: prof.hitDir * 2,
        headDy: 0,
        barDx: prof.hitDir * 2,
        barDy: 0,
        torsoDx: prof.hitDir * 1,
        outlineFlash: true,
        wincing: true,
        flyingStraw: [
          { x: 50 + prof.hitDir * 9, y: 31, light: true },
          { x: 50 - prof.hitDir * 8, y: 39, light: false },
        ],
      });
    } else if (f === 1) {
      drawStandingDummy(g, dir, variant, {
        headDx: prof.hitDir * 3,
        headDy: 1,
        barDx: prof.hitDir * 2,
        barDy: 1,
        torsoDx: prof.hitDir * 2,
        outlineFlash: true,
        wincing: true,
        flyingStraw: [
          { x: 50 + prof.hitDir * 12, y: 34, light: true },
          { x: 50 + prof.hitDir * 13, y: 40, light: false },
          { x: 50 - prof.hitDir * 10, y: 42, light: true },
        ],
      });
    } else if (f === 2) {
      drawStandingDummy(g, dir, variant, {
        headDx: -prof.hitDir * 1,
        headDy: 0,
        barDx: -prof.hitDir * 1,
        barDy: 0,
        torsoDx: -prof.hitDir * 1,
        outlineFlash: false,
        flyingStraw: [{ x: 50 + prof.hitDir * 14, y: 46, light: false }],
      });
    } else {
      drawStandingDummy(g, dir, variant, {
        headDx: 0,
        headDy: 0,
        barDx: prof.hitDir * 1,
        barDy: 0,
        torsoDx: 0,
        outlineFlash: false,
      });
    }
    return g;
  }

  if (state === 'move') {
    const f = ((frame % 8) + 8) % 8;
    const baseDys = [0, -2, -6, -9, -5, 0, -2, 0];
    const headDys = [1, -1, -1, -1, 0, 1, 0, 0];
    const barDys = [1, -1, -1, -1, 1, 1, 0, 0];
    const lean = prof.faceSign;
    const torsoDxs = [0, 0, lean, lean, lean, 0, 0, 0];
    drawStandingDummy(g, dir, variant, {
      headDx: torsoDxs[f],
      headDy: headDys[f],
      barDx: 0,
      barDy: barDys[f],
      torsoDx: torsoDxs[f],
      baseDy: baseDys[f],
      flyingStraw:
        f === 5
          ? [
              { x: 40, y: 59, light: true },
              { x: 60, y: 59, light: false },
              { x: 38, y: 58, light: false },
              { x: 62, y: 58, light: true },
            ]
          : undefined,
    });
    return g;
  }

  if (state === 'death') {
    const f = Math.min(9, Math.max(0, Math.floor(frame)));
    drawDeathDummyFrame(g, dir, f, variant);
    return g;
  }

  // idle + fallback states: subtle breathing/creaking sway
  const f = ((frame % 6) + 6) % 6;
  const headSway = [0, 1, 1, 0, -1, 0][f];
  const barSway = [0, 0, 1, 0, -1, 0][f];
  drawStandingDummy(g, dir, variant, {
    headDx: headSway,
    headDy: variant === 'angry' && (f === 2 || f === 5) ? 1 : 0,
    barDx: barSway,
    barDy: 0,
    torsoDx: 0,
  });
  return g;
}

/**
 * Separate shadow layer: flat 20x7 px ellipse under the enlarged base (cx=50, cy=60),
 * #302c2e at 75% opacity (alpha=191).
 */
export function buildTargetDummyShadowGrid(): PixelGrid {
  const g = new PixelGrid(TARGET_DUMMY_SIZE, TARGET_DUMMY_SIZE);
  const cx = 50;
  const cy = 60;
  const rx = 9.8; // 20px span
  const ry = 3.2; // 7px tall
  for (let y = cy - 4; y <= cy + 4; y++) {
    for (let x = cx - 11; x <= cx + 11; x++) {
      const dx = (x - 49.5) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) {
        g.set(x, y, TARGET_DUMMY_PAL.shadow);
      }
    }
  }
  return g;
}

export function drawTargetDummyDirectional(
  dir: Direction8,
  state: AnimState,
  frame: number
): HTMLCanvasElement {
  return buildTargetDummyFrameGrid(dir, state, frame, 'sad').toCanvas();
}

export function drawAngryTargetDummyDirectional(
  dir: Direction8,
  state: AnimState,
  frame: number
): HTMLCanvasElement {
  return buildTargetDummyFrameGrid(dir, state, frame, 'angry').toCanvas();
}

export function drawTargetDummyShadowCanvas(): HTMLCanvasElement {
  return buildTargetDummyShadowGrid().toCanvas();
}

export function auditTargetDummyFrameGrid(grid: PixelGrid): {
  width: number;
  height: number;
  semiTransparentPixels: number;
  disallowedColors: string[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let semiTransparentPixels = 0;
  const disallowed = new Set<string>();
  let minX = grid.w;
  let maxX = -1;
  let minY = grid.h;
  let maxY = -1;

  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const i = (y * grid.w + x) * 4;
      const a = grid.data[i + 3];
      if (a === 0) continue;
      if (a !== 255) semiTransparentPixels++;
      const hexStr = rgbaToHex([grid.data[i], grid.data[i + 1], grid.data[i + 2], a]);
      if (!ALLOWED_TARGET_DUMMY_HEXES.has(hexStr)) {
        disallowed.add(hexStr);
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return {
    width: grid.w,
    height: grid.h,
    semiTransparentPixels,
    disallowedColors: Array.from(disallowed),
    minX,
    maxX,
    minY,
    maxY,
  };
}
