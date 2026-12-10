/**
 * Procedural 8-Directional Wolf Barbarian Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Strictly matches the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, and ground shadow.
 *
 * Refined 100x100 Details:
 * - Sculpted brown wolf-head hood with inner-shaded round ears, wolf snout ridge, and curved ivory fangs
 * - Refined expressive face with sclera/iris eyes, furrowed brows, nose bridge, diagonal red scar,
 *   snarling teeth / wide roaring jaw, and layered grey beard locks
 * - Bare muscular chest with sculpted pectorals & stitched brown diagonal leather strap
 * - Scalloped fur-trimmed brown belt with engraved round bronze buckle
 * - Shaggy fur-cuffed brown boots
 * - Prop: Big bevel-edged grey steel greataxe carried and swung with two hands
 * - All 10 standard 8-frame animations across 8 directions
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  drawBarbarianRageFlames,
  drawHeavyAxeSpinSmear,
  drawLevelUpGlow,
  drawLevelUpSparkles,
  drawMeleeSwipeArc,
  drawValorLightMotes,
  mirrorCanvasX,
} from './spriteVfx';
import {
  CampSitOptions,
  drawCampfireLogProp,
  drawRoastingMarshmallowStick,
  drawSeatedFrightenedArm,
  drawSeatedRestArm,
  drawSeatedWaveArm,
} from './campLogProp';

const BARB_PAL = {
  outline: hex('#161922'),
  // Brown wolf-head helmet, pointed ears, snout & ivory fangs
  wolfHi: hex('#b5764c'),
  wolfLit: hex('#8a5230'),
  wolfMid: hex('#66391e'),
  wolfDark: hex('#452411'),
  wolfNose: hex('#1e1310'),
  wolfNoseHi: hex('#593b2e'),
  earInner: hex('#2b160a'),
  earPink: hex('#7c4638'),
  fangWhite: hex('#f8fafc'),
  fangShade: hex('#cbd5e1'),
  scarRed: hex('#d94654'),
  scarHi: hex('#f27e89'),
  // Bare muscular chest & smoothed face
  skinHi: hex('#f7cfb0'),
  skinSoft: hex('#eab288'),
  skinLit: hex('#dc9e72'),
  skinShadow: hex('#b87850'),
  skinMid: hex('#a66742'),
  skinDark: hex('#7d472b'),
  eyeWhite: hex('#f3eee8'),
  eyeDark: hex('#1c1926'),
  mouthDark: hex('#281114'),
  tongueRed: hex('#b93848'),
  snarlWhite: hex('#f8fafc'),
  // Grey beard
  beardHi: hex('#eef2f6'),
  beardLit: hex('#cbd5e1'),
  beardMid: hex('#94a3b8'),
  beardDark: hex('#5b667d'),
  // Brown diagonal strap & belt
  strapLit: hex('#9e603a'),
  strapDark: hex('#693b20'),
  beltLit: hex('#7d4827'),
  beltDark: hex('#4f2b16'),
  buckleLit: hex('#eab846'),
  buckleDark: hex('#9c7018'),
  // Fluffy fur trim & fur boots
  furHi: hex('#f5f1e8'),
  furLit: hex('#dcd5c7'),
  furMid: hex('#a8a092'),
  pantsMid: hex('#4b5366'),
  pantsDark: hex('#343a48'),
  bootLit: hex('#693b20'),
  bootDark: hex('#3b2214'),
  // Big grey axe
  axeEdge: hex('#f8fafc'),
  axeLit: hex('#c4cfdf'),
  axeMid: hex('#8f9cb3'),
  axeDark: hex('#5b667d'),
  haftLit: hex('#945936'),
  haftDark: hex('#4f2b16'),
  // FX
  rageOuter: [185, 28, 28, 185] as ColorRGBA,
  rageMid: [220, 38, 38, 215] as ColorRGBA,
  rageSpark: [254, 202, 202, 235] as ColorRGBA,
  steamHi: [248, 250, 252, 215] as ColorRGBA,
  steamMid: [203, 213, 225, 165] as ColorRGBA,
  superGlowOuter: [245, 158, 11, 165] as ColorRGBA,
  superGlowCore: [254, 240, 138, 225] as ColorRGBA,
  superSwipeCore: [241, 245, 249, 235] as ColorRGBA,
  superSwipeTrail: [251, 146, 60, 180] as ColorRGBA,
  slashFlash: [241, 245, 249, 225] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

function drawBarbarianAxe(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  haftLen = 10,
  headScale = 1.0
) {
  const b = BARB_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Iron pommel cap
  fg.set(hx - ux * 2.0, hy - uy * 2.0, b.axeMid);

  // Extended hardwood haft with dual leather grip wraps for two-handed carry
  for (let d = -1.6; d <= haftLen; d += 0.25) {
    const isGripBand = (d >= -0.6 && d <= 1.2) || (d >= 3.3 && d <= 5.4);
    const col = isGripBand ? b.haftDark : d % 1.4 < 0.7 ? b.haftLit : b.strapDark;
    fg.set(hx + ux * d, hy + uy * d, col);
  }

  // Big curved double-bit waraxe head near tip of haft
  const headCenter = haftLen - 1.6;
  const cx = hx + ux * headCenter;
  const cy = hy + uy * headCenter;

  // Riveted iron socket collar
  fg.set(cx, cy, b.axeDark);
  fg.set(cx + ux * 0.8, cy + uy * 0.8, b.axeLit);

  // Curved crescent double-sided waraxe blades with swept horns & bright curved edge
  const wMin = -2.45 * headScale;
  const wMax = 2.7 * headScale;
  const wMid = 0.12 * headScale;
  const wSpan = 2.6 * headScale;
  for (const side of [-1, 1]) {
    for (let w = wMin; w <= wMax; w += 0.22) {
      const u = (w - wMid) / wSpan;
      const tMax = (3.02 - 0.92 * u * u) * headScale;
      const hornFrac = Math.max(0, (Math.abs(w) - 0.82 * headScale) / (1.88 * headScale));
      const tMin = (0.45 + 1.64 * Math.pow(hornFrac, 1.32)) * headScale;
      if (tMax < tMin) continue;

      for (let t = tMin; t <= tMax; t += 0.22) {
        const pxPos = cx + px * (t * side) + ux * w;
        const pyPos = cy + py * (t * side) + uy * w;
        const edgeDist = tMax - t;
        const isEdge = edgeDist <= 0.52 * headScale;
        const isBevel = edgeDist <= 1.02 * headScale && !isEdge;
        const col = isEdge
          ? b.axeEdge
          : isBevel
          ? b.axeLit
          : w > 0.2
          ? b.axeLit
          : w > -0.8
          ? b.axeMid
          : b.axeDark;
        fg.set(pxPos, pyPos, col);
      }
    }
  }

  // Top spike on haft end
  fg.set(hx + ux * (haftLen + 0.85), hy + uy * (haftLen + 0.85), b.axeEdge);
}

function drawBarbarianWhiteAxeSilhouette(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  haftLen = 13.5,
  headScale = 1.16
) {
  const pureWhite: ColorRGBA = [255, 255, 255, 255];
  const iceRim: ColorRGBA = [241, 245, 249, 255];
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Bold pure-white silhouette of the extended axe rod/haft + pommel
  for (let d = -3.8; d <= haftLen; d += 0.22) {
    const cx = hx + ux * d;
    const cy = hy + uy * d;
    fg.set(cx, cy, pureWhite);
    fg.set(cx + px * 0.36, cy + py * 0.36, pureWhite);
    fg.set(cx - px * 0.36, cy - py * 0.36, iceRim);
  }
  fg.ellipse(hx - ux * 4.0, hy - uy * 4.0, 0.75, 0.75, iceRim);

  // Swept double-bit waraxe head silhouette in pure bright white
  const headCenter = haftLen - 1.6;
  const hcx = hx + ux * headCenter;
  const hcy = hy + uy * headCenter;
  const wMin = -2.45 * headScale;
  const wMax = 2.7 * headScale;
  const wMid = 0.12 * headScale;
  const wSpan = 2.6 * headScale;

  for (const side of [-1, 1]) {
    for (let w = wMin; w <= wMax; w += 0.22) {
      const u = (w - wMid) / wSpan;
      const tMax = (3.02 - 0.92 * u * u) * headScale;
      const hornFrac = Math.max(0, (Math.abs(w) - 0.82 * headScale) / (1.88 * headScale));
      const tMin = (0.45 + 1.64 * Math.pow(hornFrac, 1.32)) * headScale;
      if (tMax < tMin) continue;

      for (let t = tMin; t <= tMax; t += 0.22) {
        const pxPos = hcx + px * (t * side) + ux * w;
        const pyPos = hcy + py * (t * side) + uy * w;
        const isInner = tMax - t > 0.7 * headScale;
        fg.set(pxPos, pyPos, isInner ? iceRim : pureWhite);
      }
    }
  }

  fg.set(hx + ux * (haftLen + 0.9), hy + uy * (haftLen + 0.9), pureWhite);
}

interface BarbPoseOpts {
  legL?: number;
  legR?: number;
  axeWindup?: number;
  attackFrame?: number;
  chestPound?: boolean;
  bothFistsChest?: boolean;
  rageFace?: boolean;
  roarPose?: boolean;
  roarPeak?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  armsUpCheer?: boolean;
  bigGrin?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  spinAxeAngle?: number;
  spinWhiteRod?: boolean;
  sitting?: boolean;
  sitLogY?: number;
  roastMarshmallow?: boolean;
  sitFrame?: number;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

interface AttackAxePose {
  hx: number;
  hy: number;
  dx: number;
  dy: number;
  len: number;
  behind: boolean;
}

function getTwoHandGripPoints(
  hx: number,
  hy: number,
  dx: number,
  dy: number,
  gripSpan = 2.6
): { hx1: number; hy1: number; hx2: number; hy2: number; ux: number; uy: number } {
  const mag = Math.hypot(dx, dy) || 1;
  const ux = dx / mag;
  const uy = dy / mag;
  return {
    hx1: hx,
    hy1: hy,
    hx2: hx + ux * gripSpan,
    hy2: hy + uy * gripSpan,
    ux,
    uy,
  };
}

function getAttackGripSpan(dx: number, dy: number, isProfile = false): number {
  const mag = Math.hypot(dx, dy) || 1;
  const ax = Math.abs(dx / mag);
  return isProfile ? 2.6 + 1.1 * ax : 2.7 + 1.8 * ax;
}

function getBarbarianBaseAttackPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  kFrame: number
): AttackAxePose {
  if (base === 'S') {
    switch (kFrame) {
      case 0:
        return { hx: bx + 1.2, hy: cy + 1.2, dx: -0.82, dy: -0.57, len: 13.0, behind: false };
      case 1:
        return { hx: bx - 0.2, hy: cy - 0.8, dx: -0.94, dy: -0.34, len: 13.0, behind: false };
      case 2:
        return { hx: bx - 0.4, hy: cy - 0.2, dx: -0.78, dy: 0.62, len: 13.0, behind: false };
      case 3:
        return { hx: bx + 0.8, hy: cy + 0.6, dx: -0.25, dy: 0.97, len: 11.5, behind: false };
      case 4:
        return { hx: bx - 1.0, hy: cy + 1.6, dx: 0.85, dy: 0.52, len: 12.0, behind: false };
      default:
        return { hx: bx + 2.0, hy: cy + 2.0, dx: -0.85, dy: -0.52, len: 13.0, behind: false };
    }
  }
  if (base === 'SE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx + 1.0, hy: cy + 1.0, dx: -0.68, dy: -0.73, len: 13.0, behind: false };
      case 1:
        return { hx: bx - 0.6, hy: cy - 2.4, dx: 0.85, dy: -0.53, len: 12.5, behind: true };
      case 2:
        return { hx: bx - 0.4, hy: cy - 1.2, dx: -0.76, dy: -0.65, len: 13.0, behind: false };
      case 3:
        return { hx: bx + 0.4, hy: cy + 0.8, dx: -0.85, dy: 0.53, len: 12.0, behind: false };
      case 4:
        return { hx: bx - 0.4, hy: cy + 1.4, dx: -0.25, dy: 0.97, len: 11.0, behind: false };
      default:
        return { hx: bx + 1.8, hy: cy + 2.0, dx: -0.85, dy: -0.53, len: 13.0, behind: false };
    }
  }
  if (base === 'SE') {
    switch (kFrame) {
      case 0:
        return { hx: bx + 1.2, hy: cy + 1.0, dx: -0.82, dy: -0.57, len: 13.0, behind: false };
      case 1:
        return { hx: bx - 0.4, hy: cy - 0.8, dx: -0.95, dy: -0.31, len: 13.0, behind: false };
      case 2:
        return { hx: bx - 1.4, hy: cy - 1.2, dx: 0.78, dy: -0.62, len: 13.0, behind: false };
      case 3:
        return { hx: bx - 0.4, hy: cy + 0.8, dx: 0.85, dy: 0.53, len: 12.0, behind: false };
      case 4:
        return { hx: bx + 0.2, hy: cy + 1.4, dx: 0.3, dy: 0.95, len: 11.0, behind: false };
      default:
        return { hx: bx + 2.2, hy: cy + 2.0, dx: -0.85, dy: -0.53, len: 13.0, behind: false };
    }
  }
  if (base === 'E') {
    switch (kFrame) {
      case 0:
        return { hx: bx + 0.2, hy: cy + 0.4, dx: -0.25, dy: -0.97, len: 12.5, behind: false };
      case 1:
        return { hx: bx - 1.2, hy: cy - 0.6, dx: -0.75, dy: -0.66, len: 12.5, behind: false };
      case 2:
        return { hx: bx + 0.4, hy: cy - 1.2, dx: 0.78, dy: -0.62, len: 12.5, behind: false };
      case 3:
        return { hx: bx + 0.8, hy: cy + 0.4, dx: 0.98, dy: 0.18, len: 11.5, behind: false };
      case 4:
        return { hx: bx + 0.8, hy: cy + 1.6, dx: 0.78, dy: 0.62, len: 11.5, behind: false };
      default:
        return { hx: bx + 0.4, hy: cy + 2.0, dx: 0.81, dy: -0.59, len: 12.5, behind: false };
    }
  }
  if (base === 'W') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 0.2, hy: cy + 0.4, dx: 0.25, dy: -0.97, len: 12.5, behind: true };
      case 1:
        return { hx: bx + 1.2, hy: cy - 0.6, dx: 0.75, dy: -0.66, len: 12.5, behind: true };
      case 2:
        return { hx: bx - 0.4, hy: cy - 1.2, dx: -0.78, dy: -0.62, len: 12.5, behind: false };
      case 3:
        return { hx: bx - 0.8, hy: cy + 0.4, dx: -0.98, dy: 0.18, len: 11.5, behind: false };
      case 4:
        return { hx: bx - 0.8, hy: cy + 1.6, dx: -0.78, dy: 0.62, len: 11.5, behind: false };
      default:
        return { hx: bx - 0.4, hy: cy + 2.0, dx: -0.81, dy: -0.59, len: 12.5, behind: false };
    }
  }
  if (base === 'NE' && flipLookX) {
    switch (kFrame) {
      case 0:
        return { hx: bx - 0.8, hy: cy + 1.4, dx: 0.82, dy: -0.57, len: 12.5, behind: true };
      case 1:
        return { hx: bx - 0.2, hy: cy + 0.2, dx: 0.96, dy: -0.28, len: 12.5, behind: true };
      case 2:
        return { hx: bx + 0.4, hy: cy - 2.0, dx: 0.2, dy: -0.98, len: 12.5, behind: true };
      case 3:
        return { hx: bx + 0.6, hy: cy - 1.4, dx: -0.85, dy: -0.53, len: 12.5, behind: true };
      case 4:
        return { hx: bx + 0.2, hy: cy - 0.4, dx: -0.95, dy: -0.15, len: 12.0, behind: false };
      default:
        return { hx: bx - 1.2, hy: cy + 2.0, dx: 0.86, dy: -0.51, len: 13.0, behind: true };
    }
  }
  if (base === 'NE') {
    switch (kFrame) {
      case 0:
        return { hx: bx - 0.8, hy: cy + 1.4, dx: 0.82, dy: -0.57, len: 12.5, behind: true };
      case 1:
        return { hx: bx - 0.2, hy: cy + 1.2, dx: 0.96, dy: 0.25, len: 12.5, behind: true };
      case 2:
        return { hx: bx - 0.4, hy: cy - 0.4, dx: 0.82, dy: -0.57, len: 12.5, behind: true };
      case 3:
        return { hx: bx - 0.2, hy: cy - 1.8, dx: 0.58, dy: -0.81, len: 12.5, behind: true };
      case 4:
        return { hx: bx + 0.6, hy: cy - 1.8, dx: -0.65, dy: -0.76, len: 12.0, behind: true };
      default:
        return { hx: bx - 1.2, hy: cy + 2.0, dx: 0.86, dy: -0.51, len: 13.0, behind: true };
    }
  }
  switch (kFrame) {
    case 0:
      return { hx: bx - 0.8, hy: cy + 1.4, dx: 0.82, dy: -0.57, len: 12.5, behind: true };
    case 1:
      return { hx: bx - 0.2, hy: cy - 0.2, dx: 0.94, dy: -0.34, len: 12.5, behind: true };
    case 2:
      return { hx: bx + 0.2, hy: cy - 1.8, dx: 0.52, dy: -0.85, len: 12.5, behind: true };
    case 3:
      return { hx: bx + 0.4, hy: cy - 2.2, dx: -0.45, dy: -0.89, len: 12.0, behind: true };
    case 4:
      return { hx: bx + 0.2, hy: cy - 0.8, dx: -0.9, dy: -0.44, len: 12.0, behind: true };
    default:
      return { hx: bx - 1.4, hy: cy + 2.0, dx: 0.88, dy: -0.48, len: 13.0, behind: true };
  }
}

function getBarbarianAttackAxePose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  flipLookX: boolean,
  bx: number,
  cy: number,
  frame: number
): AttackAxePose {
  const lerpPose = (a: AttackAxePose, b: AttackAxePose, t: number): AttackAxePose => ({
    hx: a.hx + (b.hx - a.hx) * t,
    hy: a.hy + (b.hy - a.hy) * t,
    dx: a.dx + (b.dx - a.dx) * t,
    dy: a.dy + (b.dy - a.dy) * t,
    len: a.len + (b.len - a.len) * t,
    behind: t < 0.5 ? a.behind : b.behind,
  });

  const p0 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 0);
  const p1 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 1);
  const p2 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 2);
  const p3 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 3);
  const p4 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 4);
  const p5 = getBarbarianBaseAttackPose(base, flipLookX, bx, cy, 5);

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

function drawWolfEar(
  g: ScaledPixelGrid['grid'],
  baseCx: number,
  baseY: number,
  tipX: number,
  tipY: number,
  baseHalfW: number,
  litEdgeSign: -1 | 1,
  showInner: boolean
) {
  const b = BARB_PAL;
  const steps = Math.max(4, Math.round(baseY - tipY));
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const cy = Math.round(baseY - row);
    const cx = baseCx + (tipX - baseCx) * t;
    const halfW = Math.max(0.4, baseHalfW * (1 - t * 0.92));
    const xStart = Math.round(cx - halfW);
    const xEnd = Math.round(cx + halfW);
    for (let x = xStart; x <= xEnd; x++) {
      const rel = halfW > 0.5 ? (x - cx) / halfW : 0;
      const isLitRim = litEdgeSign > 0 ? rel >= 0.45 : rel <= -0.45;
      const isOuter = Math.abs(rel) >= 0.55;
      let col = isLitRim ? b.wolfHi : isOuter ? b.wolfMid : b.wolfLit;
      if (showInner && t >= 0.12 && t <= 0.72 && Math.abs(rel) < 0.48) {
        col = t < 0.34 ? b.earPink : b.earInner;
      }
      g.set(x, cy, col);
    }
  }
}

function drawWolfFang(
  g: ScaledPixelGrid['grid'],
  centerX: number,
  topY: number,
  length: number,
  topHalfW: number,
  shadeSide: number,
  curveX = 0
) {
  const b = BARB_PAL;
  const steps = Math.max(3, Math.round(length));
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const cy = Math.round(topY + row);
    const cx = centerX + curveX * t * t;
    const halfW = Math.max(0.25, topHalfW * (1 - Math.pow(t, 0.85)));
    const xStart = Math.round(cx - halfW);
    const xEnd = Math.round(cx + halfW);
    for (let x = xStart; x <= xEnd; x++) {
      const isShaded =
        t < 0.85 &&
        halfW >= 0.8 &&
        (shadeSide < 0 ? x <= Math.round(cx - halfW * 0.35) : x >= Math.round(cx + halfW * 0.35));
      g.set(x, cy, isShaded ? b.fangShade : b.fangWhite);
    }
  }
}

function drawWolfFurSpike(
  g: ScaledPixelGrid['grid'],
  baseCx: number,
  baseCy: number,
  tipX: number,
  tipY: number,
  baseHalfW: number,
  baseCol: ColorRGBA,
  litCol: ColorRGBA,
  droopY = 0
) {
  const dx = tipX - baseCx;
  const dy = tipY - baseCy;
  const dist = Math.hypot(dx, dy) || 1;
  const steps = Math.max(3, Math.ceil(dist * 1.5));
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = baseCx + dx * t;
    const cy = baseCy + dy * t + droopY * t * t;
    const hw = Math.max(0.25, baseHalfW * (1 - t * 0.88));
    for (let w = -hw; w <= hw; w += 0.5) {
      const col = w < 0 && t > 0.15 ? litCol : baseCol;
      g.set(Math.round(cx + px * w), Math.round(cy + py * w), col);
    }
  }
}

function drawWolfPeltXMark(g: ScaledPixelGrid['grid'], cx: number, cy: number, angry: boolean) {
  const b = BARB_PAL;
  const col = angry ? b.scarHi : b.scarRed;
  g.line(cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5, col);
  g.line(cx - 1.5, cy + 1.5, cx + 1.5, cy - 1.5, col);
  g.set(cx, cy, b.scarRed);
}

function drawRefinedBarbarianFace(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  hy: number,
  hTilt: number,
  opts: BarbPoseOpts,
  flipLookX: boolean
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(hy + hTilt);
  const angry = opts.rageFace || opts.roarPose;
  const scared = opts.faceMood === 'scared';

  const napeDrop = (opts.stretch ? 3 : 0) + (hTilt < 0 ? 2 : 0);

  if (base === 'S') {
    // Shaggy curved wolf-fur locks framing the sides of the jaw & neck
    g.ellipse(hpx - 11.6, hpy + 0.6, 4.5, 6.2, b.wolfDark);
    g.ellipse(hpx + 11.6, hpy + 0.6, 4.5, 6.2, b.wolfDark);
    g.ellipse(hpx - 11.2, hpy - 1.8, 3.8, 4.7, b.wolfMid);
    g.ellipse(hpx + 11.2, hpy - 1.8, 3.8, 4.7, b.wolfMid);
    drawWolfFurSpike(g, hpx - 11.8, hpy - 7.0, hpx - 16.0, hpy - 3.5, 2.8, b.wolfMid, b.wolfLit, 1.8);
    drawWolfFurSpike(g, hpx + 11.8, hpy - 7.0, hpx + 16.0, hpy - 3.5, 2.8, b.wolfMid, b.wolfLit, 1.8);
    drawWolfFurSpike(g, hpx - 11.8, hpy - 1.2, hpx - 15.4, hpy + 3.5, 2.9, b.wolfMid, b.wolfHi, 1.8);
    drawWolfFurSpike(g, hpx + 11.8, hpy - 1.2, hpx + 15.4, hpy + 3.5, 2.9, b.wolfMid, b.wolfHi, 1.8);
    drawWolfFurSpike(g, hpx - 10.0, hpy + 3.5, hpx - 11.8, hpy + 8.6, 2.7, b.wolfDark, b.wolfMid, 1.2);
    drawWolfFurSpike(g, hpx + 10.0, hpy + 3.5, hpx + 11.8, hpy + 8.6, 2.7, b.wolfDark, b.wolfMid, 1.2);

    // Sculpted face with deep wolf-visor shadow cast across where the eyes would be
    g.taperedJaw(hpx, hpy - 4.4, 8.1, 6.2, 7.2, b.skinLit);
    g.taperedJaw(hpx, hpy + 0.5, 5.7, 3.8, 3.3, b.skinSoft);
    g.ellipse(hpx, hpy - 2.3, 8.1, 3.3, b.skinShadow);
    g.ellipse(hpx - 3.8, hpy - 1.1, 2.9, 1.9, b.skinShadow);
    g.ellipse(hpx + 3.8, hpy - 1.1, 2.9, 1.9, b.skinShadow);
    g.ellipse(hpx, hpy - 3.6, 8.0, 2.7, b.skinMid);
    g.ellipse(hpx, hpy - 4.4, 7.8, 2.4, b.skinDark);
    g.ellipse(hpx - 4.0, hpy - 2.4, 2.7, 1.8, b.skinDark);
    g.ellipse(hpx + 4.0, hpy - 2.4, 2.7, 1.8, b.skinDark);
    g.ellipse(hpx, hpy - 3.0, 2.6, 2.0, b.skinDark);
    g.ellipse(hpx, hpy + 1.3, 1.7, 1.3, b.skinHi);
    g.set(hpx, hpy + 2.5, b.skinShadow);

    // Cheek scar beneath fangs
    g.line(hpx - 6, hpy + 1.2, hpx - 3.6, hpy + 3.5, b.scarRed);
    g.set(hpx - 4.8, hpy + 2.4, angry ? b.scarHi : b.scarRed);

    // Reference-style wolf muzzle: wide upper snout bridge at brow level + curved jaw arch + black nose
    g.squircle(hpx, hpy - 9.8, 6.2, 4.0, b.wolfLit, 2.7);
    g.squircle(hpx, hpy - 11.0, 4.8, 2.6, b.wolfHi, 2.7);
    g.ellipse(hpx, hpy - 7.0, 5.0, 2.4, b.wolfMid);
    g.line(hpx - 10.6, hpy - 6.0, hpx - 3.5, hpy - 5.3, b.wolfDark);
    g.line(hpx + 3.5, hpy - 5.3, hpx + 10.6, hpy - 6.0, b.wolfDark);
    g.ellipse(hpx, hpy - 6.6, 2.5, 1.65, b.wolfNose);
    g.set(hpx - 1.1, hpy - 7.5, b.wolfNoseHi);
    drawWolfPeltXMark(g, hpx - 10.0, hpy - 8.8, Boolean(angry));

    // Strictly TWO wolf helmet fangs hanging from the upper jaw
    drawWolfFang(g, hpx - 7.6, hpy - 6.0, 8.8, 1.95, -1, 0.8);
    drawWolfFang(g, hpx + 7.6, hpy - 6.0, 8.8, 1.95, 1, -0.8);

    // Chiseled tapered warrior grey beard
    g.taperedJaw(hpx, hpy + 3.0, 8.8, 3.8, 9.6, b.beardDark);
    g.taperedJaw(hpx, hpy + 3.0, 8.1, 3.2, 8.6, b.beardMid);
    g.taperedJaw(hpx, hpy + 3.2, 6.6, 2.5, 7.2, b.beardLit);
    g.ellipse(hpx - 3.1, hpy + 4.2, 2.8, 1.5, b.beardHi);
    g.ellipse(hpx + 3.1, hpy + 4.2, 2.8, 1.5, b.beardHi);
    g.taperedJaw(hpx, hpy + 6.0, 2.6, 1.2, 4.7, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(hpx, hpy + 5.2, 4.9, 3.8, b.mouthDark);
      g.ellipse(hpx, hpy + 6.7, 2.8, 1.7, b.tongueRed);
      g.set(hpx - 2.8, hpy + 3.1, b.snarlWhite);
      g.set(hpx, hpy + 3.0, b.snarlWhite);
      g.set(hpx + 2.8, hpy + 3.1, b.snarlWhite);
      g.set(hpx - 2.6, hpy + 7.4, b.snarlWhite);
      g.set(hpx + 2.6, hpy + 7.4, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(hpx, hpy + 4.4, 3.8, 1.5, b.mouthDark);
      g.line(hpx - 2.4, hpy + 4.6, hpx + 2.4, hpy + 4.6, b.snarlWhite);
    } else if (opts.bigGrin) {
      g.ellipse(hpx, hpy + 4.8, 4.1, 1.8, b.mouthDark);
      g.ellipse(hpx, hpy + 4.4, 3.3, 1.1, b.snarlWhite);
      g.set(hpx - 4.0, hpy + 3.6, b.skinDark);
      g.set(hpx + 4.0, hpy + 3.6, b.skinDark);
    } else if (scared) {
      g.ellipse(hpx, hpy + 4.9, 2.1, 2.3, b.mouthDark);
    } else {
      g.line(hpx - 2.4, hpy + 4.2, hpx + 2.4, hpy + 4.2, b.skinDark);
    }
  } else if (base === 'SE') {
    const fCenter = hpx + 2.4 * fSign;

    // Swept-back shaggy wolf mane covering the back & side of the neck (matches reference outline)
    g.ellipse(hpx - 8.8 * fSign, hpy + 3.0 + napeDrop * 0.4, 6.4, 7.8 + napeDrop * 0.4, b.wolfDark);
    g.ellipse(hpx - 8.8 * fSign, hpy - 0.2 + napeDrop * 0.3, 5.7, 6.6, b.wolfMid);
    g.ellipse(hpx - 8.1 * fSign, hpy - 3.0, 4.3, 4.7, b.wolfLit);
    drawWolfFurSpike(g, hpx - 11.3 * fSign, hpy - 6.4, hpx - 17.2 * fSign, hpy - 2.9, 2.8, b.wolfMid, b.wolfLit, 2.1);
    drawWolfFurSpike(g, hpx - 11.3 * fSign, hpy + 0.2, hpx - 16.8 * fSign, hpy + 4.6, 3.0, b.wolfMid, b.wolfHi, 2.1);
    drawWolfFurSpike(g, hpx - 8.5 * fSign, hpy + 6.8 + napeDrop * 0.5, hpx - 12.0 * fSign, hpy + 11.8 + napeDrop * 0.5, 2.8, b.wolfDark, b.wolfMid, 1.4);
    drawWolfPeltXMark(g, hpx - 7.7 * fSign, hpy - 8.0, Boolean(angry));

    // Smooth 3/4 face with deep wolf-visor shadow cast across where the eyes would be
    g.ellipse(fCenter, hpy + 0.6, 7.4, 5.2, b.skinLit);
    g.ellipse(fCenter + 1.2 * fSign, hpy + 1.8, 5.2, 3.2, b.skinSoft);
    g.ellipse(fCenter, hpy - 2.2, 7.4, 3.3, b.skinShadow);
    g.ellipse(fCenter + 0.7 * fSign, hpy - 1.2, 5.7, 2.0, b.skinShadow);
    g.ellipse(fCenter, hpy - 3.5, 7.1, 2.6, b.skinMid);
    g.ellipse(fCenter, hpy - 4.3, 6.9, 2.3, b.skinDark);
    g.ellipse(fCenter - 2.8 * fSign, hpy - 2.3, 2.6, 1.8, b.skinDark);
    g.ellipse(fCenter + 2.7 * fSign, hpy - 2.3, 2.7, 1.8, b.skinDark);
    g.ellipse(fCenter + 1.8 * fSign, hpy + 1.3, 1.55, 1.3, b.skinHi);
    g.set(fCenter + 2.4 * fSign, hpy + 2.5, b.skinShadow);

    g.line(fCenter - 4.7 * fSign, hpy + 1.2, fCenter - 2.4 * fSign, hpy + 3.5, b.scarRed);
    g.set(fCenter - 3.6 * fSign, hpy + 2.4, angry ? b.scarHi : b.scarRed);

    // Pronounced forward-projecting 3/4 wolf muzzle & nose for SE / SW
    for (let dx = 1; dx <= 18; dx++) {
      const t = (dx - 1) / 17;
      const top = Math.round(hpy - 13.6 + t * 4.0);
      const bot = Math.round(hpy - 5.4 - t * 1.3);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * fSign, y, col);
      }
    }
    g.line(hpx + 2.4 * fSign, hpy - 13.4, hpx + 13 * fSign, hpy - 10.8, b.wolfHi);
    g.line(fCenter - 7 * fSign, hpy - 5.6, hpx + 15.6 * fSign, hpy - 6.3, b.wolfDark);
    g.ellipse(hpx + 16.9 * fSign, hpy - 8.4, 2.6, 1.7, b.wolfNose);
    g.set(hpx + 15.8 * fSign, hpy - 9.2, b.wolfNoseHi);
    g.set(hpx + 17.0 * fSign, hpy - 9.2, b.wolfNoseHi);

    // Strictly TWO wolf helmet fangs hanging from the upper jaw
    drawWolfFang(g, hpx + 12.6 * fSign, hpy - 6.0, 8.8, 1.95, fSign, -0.65 * fSign);
    drawWolfFang(g, hpx - 4.5 * fSign, hpy - 6.2, 8.8, 1.95, -fSign, 0.65 * fSign);

    // Chiseled 3/4 grey beard
    g.taperedJaw(fCenter, hpy + 3.0, 7.8, 3.4, 9.2, b.beardDark);
    g.taperedJaw(fCenter + 0.6 * fSign, hpy + 3.0, 7.1, 3.0, 8.3, b.beardMid);
    g.taperedJaw(fCenter + 1.2 * fSign, hpy + 3.2, 5.9, 2.3, 6.8, b.beardLit);
    g.ellipse(fCenter + 2.4 * fSign, hpy + 4.2, 2.6, 1.4, b.beardHi);
    g.ellipse(fCenter - 1.8 * fSign, hpy + 4.6, 2.2, 1.3, b.beardHi);
    g.taperedJaw(fCenter + 0.6 * fSign, hpy + 6.0, 2.4, 1.1, 4.3, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(fCenter + 1.2 * fSign, hpy + 5.1, 4.2, 3.4, b.mouthDark);
      g.ellipse(fCenter + 1.2 * fSign, hpy + 6.5, 2.5, 1.5, b.tongueRed);
      g.set(fCenter + 2.6 * fSign, hpy + 3.1, b.snarlWhite);
      g.set(fCenter + 0.4 * fSign, hpy + 3.1, b.snarlWhite);
      g.set(fCenter + 2.6 * fSign, hpy + 7.2, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(fCenter + fSign, hpy + 4.4, 3.3, 1.4, b.mouthDark);
      g.line(fCenter - 1.2, hpy + 4.6, fCenter + 2.4, hpy + 4.6, b.snarlWhite);
    } else if (opts.bigGrin) {
      g.ellipse(fCenter + fSign, hpy + 4.8, 3.5, 1.7, b.mouthDark);
      g.ellipse(fCenter + fSign, hpy + 4.4, 2.8, 1.0, b.snarlWhite);
      g.set(fCenter - 2.6 * fSign, hpy + 3.6, b.skinDark);
      g.set(fCenter + 4.0 * fSign, hpy + 3.6, b.skinDark);
    } else if (scared) {
      g.ellipse(fCenter + fSign, hpy + 4.9, 1.9, 2.1, b.mouthDark);
    } else {
      g.line(fCenter, hpy + 4.2, fCenter + 2.4 * fSign, hpy + 4.2, b.skinDark);
    }
  } else if (base === 'E' || base === 'W') {
    const pDir: -1 | 1 = base === 'E' ? 1 : -1;

    // Reference-exact swept-back shaggy wolf mane covering the back of the head & neck
    g.ellipse(hpx - 6.4 * pDir, hpy + 3.2 + napeDrop * 0.5, 8.5, 9.4 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 5.9 * pDir, hpy - 0.2 + napeDrop * 0.3, 8.0, 8.0, b.wolfMid);
    g.ellipse(hpx - 7.8 * pDir, hpy + 4.1 + napeDrop * 0.4, 6.2, 6.1, b.wolfMid);
    g.ellipse(hpx - 4.8 * pDir, hpy - 4.2, 6.2, 4.9, b.wolfLit);
    g.ellipse(hpx - 5.7 * pDir, hpy + 2.8 + napeDrop * 0.3, 4.7, 4.4, b.wolfLit);
    drawWolfFurSpike(g, hpx - 11.3 * pDir, hpy - 7.6, hpx - 17.8 * pDir, hpy - 4.0, 2.9, b.wolfMid, b.wolfLit, 2.3);
    drawWolfFurSpike(g, hpx - 11.3 * pDir, hpy - 0.6, hpx - 17.5 * pDir, hpy + 4.0, 3.1, b.wolfMid, b.wolfHi, 2.5);
    drawWolfFurSpike(g, hpx - 9.7 * pDir, hpy + 6.3 + napeDrop * 0.4, hpx - 14.4 * pDir, hpy + 11.4 + napeDrop * 0.4, 3.0, b.wolfDark, b.wolfMid, 1.7);
    drawWolfFurSpike(g, hpx - 4.2 * pDir, hpy + 9.8 + napeDrop * 0.6, hpx - 6.5 * pDir, hpy + 14.6 + napeDrop * 0.6, 3.0, b.wolfDark, b.wolfMid, 0.9);
    drawWolfPeltXMark(g, hpx - 4.2 * pDir, hpy - 8.0, Boolean(angry));

    // Smooth profile face tucked cleanly beneath horizontal wolf jaw with shadowed upper eye region
    g.ellipse(hpx + 5.2 * pDir, hpy + 0.6, 5.9, 4.9, b.skinLit);
    g.ellipse(hpx + 6.9 * pDir, hpy + 1.5, 4.0, 2.8, b.skinSoft);
    g.ellipse(hpx + 5.5 * pDir, hpy - 2.1, 5.8, 2.8, b.skinShadow);
    g.ellipse(hpx + 5.5 * pDir, hpy - 3.4, 5.6, 2.4, b.skinMid);
    g.ellipse(hpx + 5.5 * pDir, hpy - 4.2, 5.3, 2.1, b.skinDark);
    g.ellipse(hpx + 6.6 * pDir, hpy - 2.2, 2.8, 1.7, b.skinDark);
    g.ellipse(hpx + 10.9 * pDir, hpy + 1.2, 1.7, 1.3, b.skinHi);
    g.set(hpx + 10.7 * pDir, hpy + 2.4, b.skinShadow);

    g.line(hpx + 2.4 * pDir, hpy + 1.2, hpx + 4.8 * pDir, hpy + 3.5, b.scarRed);
    g.set(hpx + 3.6 * pDir, hpy + 2.4, angry ? b.scarHi : b.scarRed);

    // Reference-picture horizontal projecting wolf muzzle + dark nose tip at brow height
    for (let dx = 1; dx <= 16; dx++) {
      const t = (dx - 1) / 15;
      const top = Math.round(hpy - 13.8 + t * 3.5);
      const bot = Math.round(hpy - 5.6 - t * 0.9);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * pDir, y, col);
      }
    }
    g.line(hpx + 1.2 * pDir, hpy - 5.6, hpx + 13 * pDir, hpy - 6.0, b.wolfDark);
    g.ellipse(hpx + 15.5 * pDir, hpy - 8.5, 2.25, 1.65, b.wolfNose);
    g.set(hpx + 14.5 * pDir, hpy - 9.2, b.wolfNoseHi);

    // Strictly TWO wolf helmet fangs framing the shadowed eye & cheek
    drawWolfFang(g, hpx + 12.6 * pDir, hpy - 6.0, 8.8, 1.95, pDir, -0.65 * pDir);
    drawWolfFang(g, hpx + 3.6 * pDir, hpy - 6.0, 8.4, 1.85, -pDir, 0.3 * pDir);

    // Chiseled profile grey beard
    g.taperedJaw(hpx + 5.3 * pDir, hpy + 3.0, 5.7, 2.6, 8.8, b.beardDark);
    g.taperedJaw(hpx + 6.2 * pDir, hpy + 3.0, 5.0, 2.25, 7.9, b.beardMid);
    g.taperedJaw(hpx + 6.9 * pDir, hpy + 3.2, 3.9, 1.8, 6.4, b.beardLit);
    g.ellipse(hpx + 7.7 * pDir, hpy + 4.2, 2.25, 1.3, b.beardHi);
    g.taperedJaw(hpx + 6.5 * pDir, hpy + 6.0, 1.9, 0.95, 4.0, b.beardHi);

    if (opts.roarPose) {
      g.ellipse(hpx + 8.1 * pDir, hpy + 4.9, 3.4, 3.0, b.mouthDark);
      g.ellipse(hpx + 8.6 * pDir, hpy + 6.1, 2.0, 1.4, b.tongueRed);
      g.set(hpx + 9.8 * pDir, hpy + 3.2, b.snarlWhite);
      g.set(hpx + 9.7 * pDir, hpy + 6.8, b.snarlWhite);
    } else if (opts.rageFace) {
      g.ellipse(hpx + 7.7 * pDir, hpy + 4.2, 2.6, 1.3, b.mouthDark);
      g.line(hpx + 6.0 * pDir, hpy + 4.6, hpx + 9.4 * pDir, hpy + 4.6, b.snarlWhite);
    } else if (opts.bigGrin) {
      g.ellipse(hpx + 7.8 * pDir, hpy + 4.6, 2.7, 1.5, b.mouthDark);
      g.ellipse(hpx + 8.0 * pDir, hpy + 4.2, 2.1, 0.9, b.snarlWhite);
    } else if (scared) {
      g.ellipse(hpx + 7.7 * pDir, hpy + 4.7, 1.65, 1.9, b.mouthDark);
    } else {
      g.line(hpx + 7.1 * pDir, hpy + 4.1, hpx + 9.4 * pDir, hpy + 4.1, b.skinDark);
    }
  } else if (base === 'NE') {
    // NE / NW: 45-degree away tilt with reference-style wolf muzzle, two fangs, red X & shaggy back mane
    const fDir: -1 | 1 = flipLookX ? -1 : 1;

    g.ellipse(hpx + 8.5 * fDir, hpy + 0.1, 3.3, 4.1, b.skinLit);
    g.ellipse(hpx + 8.8 * fDir, hpy - 1.9, 3.1, 1.9, b.skinShadow);
    g.ellipse(hpx + 8.8 * fDir, hpy - 2.8, 3.0, 1.9, b.skinDark);
    g.set(hpx + 9.4 * fDir, hpy + 1.2, b.scarRed);
    g.ellipse(hpx + 7.6 * fDir, hpy + 6.6, 4.0, 3.9, b.beardDark);
    g.ellipse(hpx + 8.6 * fDir, hpy + 5.7, 3.3, 3.2, b.beardMid);
    g.ellipse(hpx + 9.4 * fDir, hpy + 5.0, 2.4, 2.3, b.beardLit);
    g.set(hpx + 9.4 * fDir, hpy + 4.6, b.beardHi);

    // Bushy wolf-pelt mane draped over the back & side of the neck with short curved fur locks
    g.ellipse(hpx - 2.4 * fDir, hpy + 3.6 + napeDrop * 0.5, 13.0, 9.4 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 6.2 * fDir, hpy + 2.8 + napeDrop * 0.4, 8.0, 7.2, b.wolfMid);
    g.ellipse(hpx + 1.8 * fDir, hpy + 3.2 + napeDrop * 0.4, 7.1, 6.7, b.wolfMid);
    g.ellipse(hpx - 3.0 * fDir, hpy - 1.2, 9.0, 6.3, b.wolfMid);
    g.ellipse(hpx - 4.7 * fDir, hpy - 2.6, 5.7, 4.4, b.wolfLit);
    g.ellipse(hpx - 1.8 * fDir, hpy + 4.1 + napeDrop * 0.3, 6.2, 4.4, b.wolfLit);
    g.ellipse(hpx - 3.0 * fDir, hpy - 5.9, 5.0, 2.6, b.wolfHi);

    drawWolfFurSpike(g, hpx - 9.5 * fDir, hpy - 7.0, hpx - 16.0 * fDir, hpy - 3.5, 2.9, b.wolfMid, b.wolfLit, 2.1);
    drawWolfFurSpike(g, hpx - 10.6 * fDir, hpy + 0, hpx - 16.3 * fDir, hpy + 4.6, 3.1, b.wolfMid, b.wolfHi, 2.1);
    drawWolfFurSpike(g, hpx - 7.1 * fDir, hpy + 8.6 + napeDrop * 0.5, hpx - 10.6 * fDir, hpy + 13.5 + napeDrop * 0.5, 3.0, b.wolfDark, b.wolfMid, 1.2);
    drawWolfFurSpike(g, hpx - 1.2 * fDir, hpy + 10.4 + napeDrop * 0.6, hpx - 2.4 * fDir, hpy + 14.8 + napeDrop * 0.6, 3.1, b.wolfDark, b.wolfLit, 0.7);
    drawWolfFurSpike(g, hpx + 4.7 * fDir, hpy + 8.6 + napeDrop * 0.5, hpx + 4.7 * fDir, hpy + 13.0 + napeDrop * 0.5, 2.8, b.wolfDark, b.wolfMid, 0.9);
    drawWolfPeltXMark(g, hpx - 3.0 * fDir, hpy - 7.7, Boolean(angry));

    // Projecting wolf muzzle & dark nose tip silhouetted horizontally
    for (let dx = 5; dx <= 16; dx++) {
      const t = (dx - 5) / 11;
      const top = Math.round(hpy - 13.5 + t * 2.9);
      const bot = Math.round(hpy - 5.6 - t * 0.8);
      for (let y = top; y <= bot; y++) {
        const col = y <= top + 1 ? b.wolfHi : y >= bot - 1 ? b.wolfMid : b.wolfLit;
        g.set(hpx + dx * fDir, y, col);
      }
    }
    g.ellipse(hpx + 15.2 * fDir, hpy - 8.2, 2.1, 1.55, b.wolfNose);
    g.set(hpx + 14.3 * fDir, hpy - 8.9, b.wolfNoseHi);

    // Single curved wolf fang visible under the protruding muzzle in NW / NE view
    drawWolfFang(g, hpx + 13.0 * fDir, hpy - 6.0, 8.4, 1.85, fDir, -0.6 * fDir);
  } else {
    // N: pure back view — thick bushy wolf-pelt mane completely covering the neck with short curved locks
    g.ellipse(hpx, hpy + 3.6 + napeDrop * 0.5, 14.4, 9.4 + napeDrop * 0.5, b.wolfDark);
    g.ellipse(hpx - 6.4, hpy + 3.2 + napeDrop * 0.4, 8.2, 7.6, b.wolfMid);
    g.ellipse(hpx + 6.4, hpy + 3.2 + napeDrop * 0.4, 8.2, 7.6, b.wolfMid);
    g.ellipse(hpx, hpy + 1.4 + napeDrop * 0.3, 11.1, 7.8, b.wolfMid);
    g.ellipse(hpx - 4.1, hpy - 1.4, 6.2, 5.1, b.wolfLit);
    g.ellipse(hpx + 4.1, hpy - 1.4, 6.2, 5.1, b.wolfLit);
    g.ellipse(hpx, hpy - 4.1, 7.3, 4.2, b.wolfLit);
    g.ellipse(hpx, hpy + 5.0 + napeDrop * 0.3, 6.8, 4.9, b.wolfLit);
    g.ellipse(hpx, hpy - 6.1, 4.7, 2.35, b.wolfHi);

    drawWolfFurSpike(g, hpx - 11.8, hpy - 7.0, hpx - 16.5, hpy - 3.5, 2.9, b.wolfMid, b.wolfLit, 1.9);
    drawWolfFurSpike(g, hpx + 11.8, hpy - 7.0, hpx + 16.5, hpy - 3.5, 2.9, b.wolfMid, b.wolfLit, 1.9);
    drawWolfFurSpike(g, hpx - 11.8, hpy + 1.2, hpx - 16.5, hpy + 5.2, 3.0, b.wolfDark, b.wolfMid, 1.6);
    drawWolfFurSpike(g, hpx + 11.8, hpy + 1.2, hpx + 16.5, hpy + 5.2, 3.0, b.wolfDark, b.wolfMid, 1.6);
    drawWolfFurSpike(g, hpx - 7.1, hpy + 9.8 + napeDrop * 0.5, hpx - 9.4, hpy + 14.0 + napeDrop * 0.5, 3.1, b.wolfDark, b.wolfLit, 0.9);
    drawWolfFurSpike(g, hpx, hpy + 10.6 + napeDrop * 0.6, hpx, hpy + 15.0 + napeDrop * 0.6, 3.3, b.wolfMid, b.wolfLit, 0.7);
    drawWolfFurSpike(g, hpx + 7.1, hpy + 9.8 + napeDrop * 0.5, hpx + 9.4, hpy + 14.0 + napeDrop * 0.5, 3.1, b.wolfDark, b.wolfLit, 0.9);
  }
}

function drawBarbArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  hx: number,
  hy: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const midCol = shaded ? b.skinDark : b.skinMid;
  const litCol = shaded ? b.skinMid : b.skinLit;
  const hiCol = shaded ? b.skinLit : b.skinSoft;
  const scaleR = thickMode === 'grab' ? 1.72 : thickMode === 'dangle' ? 1.25 : 1.0;

  // Slim smooth upper arm (thickened during cursor grab to match Knight's hanging arm)
  const upperSteps = Math.max(4, Math.ceil(Math.hypot(ex0 - sx0, ey0 - sy0) * 0.9));
  for (let i = 0; i <= upperSteps; i++) {
    const t = i / upperSteps;
    const cx = sx0 + (ex0 - sx0) * t;
    const cy = sy0 + (ey0 - sy0) * t;
    g.ellipse(cx + 0.25 * scaleR, cy + 0.3 * scaleR, 1.5 * scaleR, 1.45 * scaleR, midCol);
    g.ellipse(cx, cy, 1.35 * scaleR, 1.3 * scaleR, litCol);
    if (!shaded) g.set(cx - 0.4 * scaleR, cy - 0.4 * scaleR, hiCol);
  }

  // Smooth forearm tapering to wrist
  const foreSteps = Math.max(4, Math.ceil(Math.hypot(hx0 - ex0, hy0 - ey0) * 0.9));
  for (let i = 0; i <= foreSteps; i++) {
    const t = i / foreSteps;
    const cx = ex0 + (hx0 - ex0) * t;
    const cy = ey0 + (hy0 - ey0) * t;
    const r = (1.4 - t * 0.18) * scaleR;
    g.ellipse(cx + 0.25 * scaleR, cy + 0.25 * scaleR, r + 0.1, r + 0.05, midCol);
    g.ellipse(cx, cy, r, r - 0.05, litCol);
    if (!shaded && t < 0.7) g.set(cx - 0.35 * scaleR, cy - 0.35 * scaleR, hiCol);
  }

  // Compact rounded chibi hand/fist (matching Knight's hand scale)
  g.ellipse(hx0 + 0.2 * scaleR, hy0 + 0.2 * scaleR, 1.5 * scaleR, 1.45 * scaleR, midCol);
  g.ellipse(hx0, hy0, 1.45 * scaleR, 1.4 * scaleR, litCol);
  g.set(hx0 - 0.4 * scaleR, hy0 - 0.4 * scaleR, shaded ? b.skinLit : b.skinHi);
}

function drawBarbUpperArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  elX: number,
  elY: number,
  shaded = false
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);

  const midCol = shaded ? b.skinDark : b.skinMid;
  const litCol = shaded ? b.skinMid : b.skinLit;
  const hiCol = shaded ? b.skinLit : b.skinSoft;

  const upperSteps = Math.max(4, Math.ceil(Math.hypot(ex0 - sx0, ey0 - sy0) * 0.9));
  for (let i = 0; i <= upperSteps; i++) {
    const t = i / upperSteps;
    const cx = sx0 + (ex0 - sx0) * t;
    const cy = sy0 + (ey0 - sy0) * t;
    g.ellipse(cx + 0.25, cy + 0.3, 1.5, 1.45, midCol);
    g.ellipse(cx, cy, 1.35, 1.3, litCol);
    if (!shaded) g.set(cx - 0.4, cy - 0.4, hiCol);
  }
}

function drawArmToHand(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  outerSign: number,
  shaded = false
) {
  const elX = shX + (hx - shX) * 0.48 + outerSign * 0.7;
  const elY = shY + (hy - shY) * 0.48 + 0.45;
  drawBarbArm(fg, shX, shY, elX, elY, hx, hy, shaded);
}

function drawBarbAxeGripHand(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  shaded = false,
  scale = 1
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);
  const midCol = shaded ? b.skinDark : b.skinMid;
  const litCol = shaded ? b.skinMid : b.skinLit;
  const hiCol = shaded ? b.skinLit : b.skinHi;
  g.ellipse(hx0 + 0.2 * scale, hy0 + 0.2 * scale, 1.55 * scale, 1.5 * scale, midCol);
  g.ellipse(hx0, hy0, 1.45 * scale, 1.4 * scale, litCol);
  g.set(hx0 - 0.4 * scale, hy0 - 0.4 * scale, hiCol);
  g.set(hx0 + 0.4 * scale, hy0 - 0.2 * scale, hiCol);
}

function drawStandingBarbarian(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: BarbPoseOpts,
  flipLookX = false
) {
  const b = BARB_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const axeWindup = opts.axeWindup ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const kickPhase = opts.dangling && !opts.armsUp ? sw : 0;

  const drooping = Boolean(
    opts.dangling && !opts.armsUp && opts.faceMood !== 'surprised'
  );
  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = drooping ? 2 : grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  const isSideProfile = base === 'E' || base === 'W';

  // 1. FUR-CUFFED BOOTS & LEGS (or seated campfire log + leaning greataxe)
  const drawLeaningBarbAxe = (logY: number) => {
    const isWest = base === 'W' || (flipLookX && (base === 'SE' || base === 'NE'));
    const axSide = isWest ? 1 : -1;
    const footX = bx + axSide * 6.0;
    const footY = logY + 2.5;
    drawBarbarianAxe(fg, footX, footY, -axSide * 0.2, -0.98, 9.6, 0.92);
  };

  if (opts.sitting) {
    const logY = opts.sitLogY ?? 23.8;
    const isNorth = base === 'N' || base === 'NE';
    if (isNorth) {
      fg.rect(bx - 3.3, logY + 0.9, 2.0, 2.0, b.bootDark);
      fg.rect(bx + 1.4, logY + 0.9, 2.0, 2.0, b.bootDark);
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningBarbAxe(logY);
    } else {
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningBarbAxe(logY);
      const fwdX = base === 'E' ? 1.4 : base === 'W' ? -1.4 : base === 'SE' ? 0.65 * fSign : 0;
      if (base === 'S') {
        const lx = bx - 3.6;
        const rx = bx + 1.6;
        fg.rect(lx, logY - 0.7, 2.1, 1.8, b.pantsMid);
        fg.rect(lx - 0.4, logY + 0.9, 2.9, 1.3, b.furLit);
        fg.set(lx + 0.4, logY + 0.9, b.furHi);
        fg.rect(lx, logY + 2.1, 2.1, 1.1, b.bootDark);

        fg.rect(rx, logY - 0.7, 2.1, 1.8, b.pantsMid);
        fg.rect(rx - 0.4, logY + 0.9, 2.9, 1.3, b.furLit);
        fg.set(rx + 0.4, logY + 0.9, b.furHi);
        fg.rect(rx, logY + 2.1, 2.1, 1.1, b.bootDark);
      } else if (base === 'SE') {
        const farX = flipLookX ? bx + 1.2 : bx - 3.2;
        const nearX = flipLookX ? bx - 2.8 : bx + 0.8;
        fg.rect(farX + fwdX * 0.5, logY - 0.7, 2.0, 1.8, b.pantsDark);
        fg.rect(farX + fwdX * 0.5 - 0.3, logY + 0.9, 2.6, 1.3, b.furMid);
        fg.rect(farX + fwdX * 0.5, logY + 2.1, 2.0, 1.1, b.bootDark);

        fg.rect(nearX + fwdX, logY - 0.6, 2.1, 1.8, b.pantsMid);
        fg.rect(nearX + fwdX - 0.4, logY + 0.9, 2.8, 1.3, b.furLit);
        fg.set(nearX + fwdX + 0.4, logY + 0.9, b.furHi);
        fg.rect(nearX + fwdX, logY + 2.1, 2.1, 1.1, b.bootLit);
      } else {
        const backX = base === 'W' ? bx + 0.4 : bx - 2.4;
        const frontX = base === 'W' ? bx - 2.0 : bx;
        fg.rect(backX + fwdX * 0.6, logY - 0.7, 2.0, 1.8, b.pantsDark);
        fg.rect(backX + fwdX * 0.6 - 0.3, logY + 0.9, 2.6, 1.3, b.furMid);
        fg.rect(backX + fwdX * 0.6, logY + 2.1, 2.0, 1.1, b.bootDark);

        fg.rect(frontX + fwdX, logY - 0.6, 2.1, 1.8, b.pantsMid);
        fg.rect(frontX + fwdX - 0.4, logY + 0.9, 2.8, 1.3, b.furLit);
        fg.set(frontX + fwdX + 0.4, logY + 0.9, b.furHi);
        fg.rect(frontX + fwdX, logY + 2.1, 2.1, 1.1, b.bootLit);
      }
    }
  } else if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      const lKick = kickPhase > 0 ? -1 : 0;
      const rKick = kickPhase < 0 ? -1 : 0;
      const lx = bx - 3.8 + legSwing;
      const rx = bx + 1.8 + legSwing;
      fg.rect(lx, cy + 3, 2, Math.max(1.8, legEnd - 3 + lKick), b.pantsMid);
      fg.rect(lx - 0.5, cy + 4.6 + lKick, 3, 1.4, b.furLit);
      fg.set(lx + 0.5, cy + 4.6 + lKick, b.furHi);
      fg.rect(lx, cy + 6 + lKick, 2, 1, b.bootDark);

      fg.rect(rx, cy + 3, 2, Math.max(1.8, legEnd - 3 + rKick), b.pantsMid);
      fg.rect(rx - 0.5, cy + 4.6 + rKick, 3, 1.4, b.furLit);
      fg.set(rx + 0.5, cy + 4.6 + rKick, b.furHi);
      fg.rect(rx, cy + 6 + rKick, 2, 1, b.bootDark);
    } else if (isSideProfile) {
      const lx = bx - 3.1 + legSwing;
      const rx = bx + 1.1 + legSwing;
      const leftFront = base === 'W';
      const backX = leftFront ? rx : lx;
      const frontX = leftFront ? lx : rx;
      fg.rect(backX, cy + 3, 2, 2.2, b.pantsDark);
      fg.rect(backX - 0.4, cy + 4.6, 2.8, 1.4, b.furMid);
      fg.rect(backX, cy + 6, 2, 1, b.bootDark);

      fg.rect(frontX, cy + 3, 2, 2.2, b.pantsMid);
      fg.rect(frontX - 0.4, cy + 4.6, 2.8, 1.4, b.furLit);
      fg.set(frontX + 0.4, cy + 4.6, b.furHi);
      fg.rect(frontX, cy + 6, 2, 1, b.bootLit);
    } else {
      const lx = bx - 3.35 + legSwing;
      const rx = bx + 1.35 + legSwing;
      const farIsLeft = base === 'NE' ? flipLookX : !flipLookX;
      const farX = farIsLeft ? lx : rx;
      const nearX = farIsLeft ? rx : lx;
      const farLift = base === 'NE' ? -0.35 : 0;

      fg.rect(farX, cy + 3 + farLift, 2, 2.2, b.pantsDark);
      fg.rect(farX - 0.4, cy + 4.6 + farLift, 2.8, 1.4, b.furMid);
      fg.rect(farX, cy + 6 + farLift, 2, 1, b.bootDark);

      fg.rect(nearX, cy + 3, 2, 2.2, b.pantsMid);
      fg.rect(nearX - 0.4, cy + 4.6, 2.8, 1.4, b.furLit);
      fg.set(nearX + 0.4, cy + 4.6, b.furHi);
      fg.rect(nearX, cy + 6, 2, 1, b.bootLit);
    }
  } else if (opts.squash) {
    const legW = 2.1;
    const lx = isSideProfile ? bx - 3.15 : base === 'S' || base === 'N' ? bx - 3.9 : bx - 3.45;
    const rx = isSideProfile ? bx + 1.05 : base === 'S' || base === 'N' ? bx + 1.8 : bx + 1.35;
    const furW = isSideProfile ? 2.7 : 2.9;
    const furPad = (furW - legW) * 0.5;
    const leftShaded = (base === 'E') || (base === 'SE' && !flipLookX) || (base === 'NE' && flipLookX);
    const rightShaded = (base === 'W') || (base === 'SE' && flipLookX) || (base === 'NE' && !flipLookX);

    fg.rect(lx, cy + 4.0, legW, 1.3, leftShaded ? b.pantsDark : b.pantsMid);
    fg.rect(lx - furPad, cy + 4.7, furW, 1.3, leftShaded ? b.furMid : b.furLit);
    if (!leftShaded) fg.set(lx + 0.4, cy + 4.7, b.furHi);
    fg.rect(lx, cy + 5.8, legW, 1.1, b.bootDark);

    fg.rect(rx, cy + 4.0, legW, 1.3, rightShaded ? b.pantsDark : b.pantsMid);
    fg.rect(rx - furPad, cy + 4.7, furW, 1.3, rightShaded ? b.furMid : b.furLit);
    if (!rightShaded) fg.set(rx + 0.4, cy + 4.7, b.furHi);
    fg.rect(rx, cy + 5.8, legW, 1.1, b.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = cy + 6 + Math.min(0, legL);
    const rFootY = cy + 6 + Math.min(0, legR);
    const lx = bx - 3.8;
    const rx = bx + 1.8;
    fg.rect(lx, cy + 3.0, 2, Math.max(1.5, lFootY - (cy + 3.0)), b.pantsMid);
    fg.rect(lx - 0.5, lFootY - 1.4, 3, 1.4, b.furLit);
    fg.set(lx + 0.5, lFootY - 1.4, b.furHi);
    fg.rect(lx, lFootY, 2, 1, b.bootDark);

    fg.rect(rx, cy + 3.0, 2, Math.max(1.5, rFootY - (cy + 3.0)), b.pantsMid);
    fg.rect(rx - 0.5, rFootY - 1.4, 3, 1.4, b.furLit);
    fg.set(rx + 0.5, rFootY - 1.4, b.furHi);
    fg.rect(rx, rFootY, 2, 1, b.bootDark);
  } else if (isSideProfile) {
    const lx = bx - 3.1 + legL;
    const rx = bx + 1.1 + legR;
    const backX = base === 'W' ? rx : lx;
    const frontX = base === 'W' ? lx : rx;

    fg.rect(backX, cy + 3.0, 2, 2.0, b.pantsDark);
    fg.rect(backX - 0.4, cy + 4.6, 2.8, 1.4, b.furMid);
    fg.rect(backX, cy + 6, 2, 1, b.bootDark);

    fg.rect(frontX, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(frontX - 0.4, cy + 4.6, 2.8, 1.4, b.furLit);
    fg.set(frontX + 0.4, cy + 4.6, b.furHi);
    fg.rect(frontX, cy + 6, 2, 1, b.bootLit);
  } else if (base === 'NE') {
    // 45-degree rear-diagonal stance centered under torso/belt with clean boot spacing
    const lx = bx - 3.35 + legL;
    const rx = bx + 1.35 + legR;
    const nearX = flipLookX ? rx : lx;
    const farX = flipLookX ? lx : rx;
    fg.rect(farX, cy + 2.6, 2, 2.0, b.pantsDark);
    fg.rect(farX - 0.4, cy + 4.2, 2.8, 1.4, b.furMid);
    fg.rect(farX, cy + 5.6, 2, 1, b.bootDark);

    fg.rect(nearX, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(nearX - 0.4, cy + 4.6, 2.8, 1.4, b.furLit);
    fg.set(nearX + 0.4, cy + 4.6, b.furHi);
    fg.rect(nearX, cy + 6, 2, 1, b.bootLit);
  } else {
    // SE / SW: centered under hips with clean separation and proper near/far leg shading
    const lx = bx - 3.35 + legL;
    const rx = bx + 1.35 + legR;
    const farX = flipLookX ? rx : lx;
    const nearX = flipLookX ? lx : rx;

    fg.rect(farX, cy + 3.0, 2, 2.0, b.pantsDark);
    fg.rect(farX - 0.4, cy + 4.6, 2.8, 1.4, b.furMid);
    fg.rect(farX, cy + 6, 2, 1, b.bootDark);

    fg.rect(nearX, cy + 3.0, 2, 2.0, b.pantsMid);
    fg.rect(nearX - 0.4, cy + 4.6, 2.8, 1.4, b.furLit);
    fg.set(nearX + 0.4, cy + 4.6, b.furHi);
    fg.rect(nearX, cy + 6, 2, 1, b.bootLit);
  }

  // 2. ARMS & AXE BEHIND TORSO (two-handed grip across N / NE / NW / E / W / SW)
  const attackPose =
    opts.attackFrame !== undefined
      ? getBarbarianAttackAxePose(base, flipLookX, bx, cy, opts.attackFrame)
      : null;

  const drawSpinArmsAndAxe = (layer: 'behind' | 'front') => {
    if (opts.spinAxeAngle === undefined) return;
    const theta = opts.spinAxeAngle;
    const uxRaw = Math.cos(theta);
    const uyRaw = Math.sin(theta) * 0.36;
    const apparentMag = Math.hypot(uxRaw, uyRaw) || 1;
    const lenScale = Math.max(0.84, Math.min(1.08, apparentMag * 1.12));
    const ux = uxRaw / apparentMag;
    const uy = uyRaw / apparentMag;

    const anchorX = bx + ux * 0.5;
    const anchorY = cy + 0.7 + squashOffset + uy * 0.5;
    const gripSpan = 4.2 * lenScale;
    const hx1 = anchorX - ux * (gripSpan * 0.48);
    const hy1 = anchorY - uy * (gripSpan * 0.48);
    const hx2 = anchorX + ux * (gripSpan * 0.52);
    const hy2 = anchorY + uy * (gripSpan * 0.52);

    const leftOnFirst = hx1 <= hx2;
    const leftGripX = leftOnFirst ? hx1 : hx2;
    const leftGripY = leftOnFirst ? hy1 : hy2;
    const rightGripX = leftOnFirst ? hx2 : hx1;
    const rightGripY = leftOnFirst ? hy2 : hy1;

    const isProfile = base === 'E' || base === 'W';
    const leftShoulderX = isProfile ? bx - 0.8 : bx - 3.5;
    const rightShoulderX = isProfile ? bx + 0.8 : bx + 3.5;
    const shY = cy - 1 + squashOffset;
    const axeBehind = base === 'N' || base === 'NE';

    const drawAxeItem = () => {
      if (opts.spinWhiteRod) {
        drawBarbarianWhiteAxeSilhouette(fg, hx1, hy1, ux, uy, 13.6 * lenScale, 1.16);
      } else {
        drawBarbarianAxe(fg, hx1, hy1, ux, uy, 13.0 * lenScale, 1.05);
      }
    };

    if (axeBehind) {
      if (layer !== 'behind') return;
      drawArmToHand(fg, leftShoulderX, shY, leftGripX, leftGripY, -0.75, base === 'NE' && flipLookX);
      drawArmToHand(fg, rightShoulderX, shY, rightGripX, rightGripY, 0.75, base === 'NE' && !flipLookX);
      drawAxeItem();
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, base === 'NE' && flipLookX);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, base === 'NE' && !flipLookX);
      return;
    }

    if (isProfile) {
      if (layer === 'behind') {
        if (base === 'E') {
          drawArmToHand(fg, leftShoulderX, shY, leftGripX, leftGripY, -0.55, true);
        } else {
          drawArmToHand(fg, rightShoulderX, shY, rightGripX, rightGripY, 0.55, true);
        }
      } else {
        drawAxeItem();
        if (base === 'E') {
          drawArmToHand(fg, rightShoulderX, shY, rightGripX, rightGripY, 0.55, false);
          drawBarbAxeGripHand(fg, leftGripX, leftGripY, true);
          drawBarbAxeGripHand(fg, rightGripX, rightGripY, false);
        } else {
          drawArmToHand(fg, leftShoulderX, shY, leftGripX, leftGripY, -0.55, false);
          drawBarbAxeGripHand(fg, rightGripX, rightGripY, true);
          drawBarbAxeGripHand(fg, leftGripX, leftGripY, false);
        }
      }
      return;
    }

    if (layer !== 'front') return;
    const rightShaded = base === 'SE' && !flipLookX;
    const leftShaded = base === 'SE' && flipLookX;
    drawArmToHand(fg, leftShoulderX, shY, leftGripX, leftGripY, -0.75, leftShaded);
    drawArmToHand(fg, rightShoulderX, shY, rightGripX, rightGripY, 0.75, rightShaded);
    drawAxeItem();
    drawBarbAxeGripHand(fg, leftGripX, leftGripY, leftShaded);
    drawBarbAxeGripHand(fg, rightGripX, rightGripY, rightShaded);
  };

  if (opts.spinAxeAngle !== undefined) {
    drawSpinArmsAndAxe('behind');
  }

  // Axe strapped cleanly behind back during double-fist chest pound
  if (opts.bothFistsChest && base !== 'N' && base !== 'NE') {
    drawBarbarianAxe(fg, bx - 4.0, cy + 3.0, 0.72, -0.69, 10.5);
  }

  // Far-side arm & back-view forearms rendered behind torso
  if (!grab && !opts.chestPound && !opts.bothFistsChest && !opts.sitting && opts.spinAxeAngle === undefined) {
    if (base === 'E') {
      const eTarget = attackPose
        ? getTwoHandGripPoints(
            attackPose.hx,
            attackPose.hy,
            attackPose.dx,
            attackPose.dy,
            getAttackGripSpan(attackPose.dx, attackPose.dy, true)
          )
        : opts.armsUp
        ? getTwoHandGripPoints(bx + 0.4, cy - 1.4, 0.72, -0.69, 3.2)
        : getTwoHandGripPoints(
            bx + 0.4,
            cy + 2.0 - axeWindup + squashOffset - (opts.dangling ? 0.3 : 0),
            0.81,
            -0.59,
            3.7
          );
      drawArmToHand(fg, bx + 1.0, cy - 1 + squashOffset, eTarget.hx2, eTarget.hy2, 0.7, true);
    } else if (base === 'W' && !(attackPose && attackPose.behind)) {
      const wTarget = attackPose
        ? getTwoHandGripPoints(
            attackPose.hx,
            attackPose.hy,
            attackPose.dx,
            attackPose.dy,
            getAttackGripSpan(attackPose.dx, attackPose.dy, true)
          )
        : opts.armsUp
        ? getTwoHandGripPoints(bx - 0.4, cy - 1.4, -0.72, -0.69, 3.2)
        : getTwoHandGripPoints(
            bx - 0.4,
            cy + 2.0 - axeWindup + squashOffset - (opts.dangling ? 0.3 : 0),
            -0.81,
            -0.59,
            3.7
          );
      drawArmToHand(fg, bx - 0.6, cy - 1 + squashOffset, wTarget.hx2, wTarget.hy2, -0.7, true);
    }
  }

  if (attackPose && attackPose.behind) {
    const isProfile = base === 'W';
    const gripSpan = getAttackGripSpan(attackPose.dx, attackPose.dy, isProfile);
    const { hx1, hy1, hx2, hy2, ux } = getTwoHandGripPoints(
      attackPose.hx,
      attackPose.hy,
      attackPose.dx,
      attackPose.dy,
      gripSpan
    );
    if (base === 'W') {
      drawArmToHand(fg, bx - 0.6, cy - 1 + squashOffset, hx2, hy2, -0.7, true);
      drawArmToHand(fg, bx + 0.4, cy - 1 + squashOffset, hx1, hy1, 0.7, false);
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'SE' && flipLookX) {
      const leftGripX = ux <= 0 ? hx2 : hx1;
      const leftGripY = ux <= 0 ? hy2 : hy1;
      const rightGripX = ux <= 0 ? hx1 : hx2;
      const rightGripY = ux <= 0 ? hy1 : hy2;
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, leftGripX, leftGripY, -0.8, true);
      drawArmToHand(fg, bx + 3.5, cy - 1 + squashOffset, rightGripX, rightGripY, 0.7, false);
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len);
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, true);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, false);
    } else {
      // N, NE, NW behind-torso two-handed swing
      const rightGripX = ux < 0 ? hx1 : hx2;
      const rightGripY = ux < 0 ? hy1 : hy2;
      const leftGripX = ux < 0 ? hx2 : hx1;
      const leftGripY = ux < 0 ? hy2 : hy1;
      const rightShaded = base === 'NE' && !flipLookX;
      const leftShaded = base === 'NE' && flipLookX;
      drawArmToHand(fg, bx - 3.4, cy - 1 + squashOffset, leftGripX, leftGripY, -0.9, leftShaded);
      drawArmToHand(fg, bx + 3.4, cy - 1 + squashOffset, rightGripX, rightGripY, 0.9, rightShaded);
      drawBarbarianAxe(
        fg,
        hx1,
        hy1,
        attackPose.dx,
        attackPose.dy,
        attackPose.len,
        opts.attackFrame === 3 || opts.attackFrame === 4 ? 1.15 : 1.0
      );
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, leftShaded);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, rightShaded);
    }
  } else if (!attackPose && !opts.sitting && opts.spinAxeAngle === undefined && (base === 'N' || base === 'NE')) {
    const shadedRight = base === 'NE' && !flipLookX;
    const shadedLeft = base === 'NE' && flipLookX;
    if (opts.armsUp) {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx - 1.8, cy - 1.6, 0.8, -0.6, 4.2);
      drawArmToHand(fg, bx - 3.4, cy - 1, hx1, hy1, -0.9, shadedLeft);
      drawArmToHand(fg, bx + 3.4, cy - 1, hx2, hy2, 0.9, shadedRight);
      drawBarbarianAxe(fg, hx1, hy1, 0.8, -0.6, 11.5);
      drawBarbAxeGripHand(fg, hx1, hy1, shadedLeft);
      drawBarbAxeGripHand(fg, hx2, hy2, shadedRight);
    } else if (opts.dangling && opts.oneHandGrab) {
      const shX = bx + 3.4;
      const swX = base === 'NE' && !flipLookX ? bx + 5.0 : bx + 5.4;
      drawBarbArm(fg, shX, cy - 1, shX + 0.9, cy + 0.6, swX + sw, cy + 1.5, shadedRight, 'dangle');
      drawBarbarianAxe(fg, swX + sw, cy + 1.5, 0.25, 1, 7);
      drawBarbAxeGripHand(fg, swX + sw, cy + 1.5, shadedRight, 1.2);
    } else {
      const baseHy = cy + 2.0 - axeWindup + squashOffset - (opts.dangling ? 0.3 : 0);
      const axDx = base === 'NE' ? (flipLookX ? 0.86 : 0.86) : 0.88;
      const axDy = base === 'NE' ? -0.51 : -0.48;
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx - 1.4, baseHy, axDx, axDy, 5.4);
      // Both arms stay near their natural shoulders holding the long angled haft across his front
      drawBarbArm(fg, bx - 3.4, cy - 1 + squashOffset, bx - 4.3, cy + 0.6 + squashOffset, hx1, hy1, shadedLeft);
      drawArmToHand(fg, bx + 3.4, cy - 1 + squashOffset, hx2, hy2, 1.0, shadedRight);
      drawBarbarianAxe(fg, hx1, hy1, axDx, axDy, 13.0);
      drawBarbAxeGripHand(fg, hx1, hy1, shadedLeft);
      drawBarbAxeGripHand(fg, hx2, hy2, shadedRight);
    }
  } else if (!attackPose && opts.spinAxeAngle === undefined && base === 'W' && grab) {
    drawBarbArm(fg, bx - 0.8, cy - 1, bx - 1.4 + sw * 0.4, cy + 0.6, bx - 2.2 + legSwing, cy + 1.8, true, 'dangle');
    drawBarbarianAxe(fg, bx - 2.2 + legSwing, cy + 1.8, -0.25, 1, 7);
    drawBarbAxeGripHand(fg, bx - 2.2 + legSwing, cy + 1.8, true, 1.2);
  }

  // 3. BARE MUSCULAR CHEST & SHOULDERS
  const isDiagBack = base === 'NE';
  const torsoW = (isSideProfile ? 3.2 : isDiagBack ? 3.8 : 4.4) + (opts.squash ? 1.0 : 0);
  const torsoH = opts.squash ? 2.2 : opts.stretch ? 3.2 : 2.8;
  fg.ellipse(bx, cy - 0.4 + squashOffset * 0.5, torsoW, torsoH, b.skinMid);
  fg.ellipse(
    bx - (isDiagBack ? 0.6 * fSign : 0),
    cy - 0.8 + squashOffset * 0.5,
    torsoW - 1.1,
    torsoH - 0.8,
    b.skinLit
  );
  if (base === 'S' || base === 'SE') {
    fg.set(bx, cy - 1 + squashOffset, b.skinDark);
    fg.set(bx - 1, cy - 1 + squashOffset, b.skinHi);
    fg.set(bx + 1, cy - 1 + squashOffset, b.skinHi);
    const cpx = fg.sx(bx);
    const cpy = fg.sy(cy + squashOffset);
    g.line(cpx, cpy - 5, cpx, cpy + 2, b.skinDark);
    g.line(cpx - 4, cpy - 1, cpx - 1, cpy - 1, b.skinDark);
    g.line(cpx + 1, cpy - 1, cpx + 4, cpy - 1, b.skinDark);
  }

  const heaveY = opts.rageFace ? -2 : -1;
  if (!isSideProfile) {
    const pSpread = opts.squash ? 5 : isDiagBack ? 3.5 : 4;
    const leftY = grab ? -2 : heaveY;
    const rightY = grab ? 0 : heaveY;
    if (isDiagBack) {
      fg.ellipse(bx - pSpread * fSign, cy + heaveY + squashOffset, 1.8, 1.5, b.skinLit);
      fg.ellipse(bx + pSpread * fSign, cy + heaveY - 0.3 + squashOffset, 1.5, 1.3, b.skinMid);
    } else {
      fg.ellipse(bx - pSpread, cy + (leftOnViewerLeft ? leftY : rightY) + squashOffset, 1.8, 1.5, b.skinLit);
      fg.ellipse(bx + pSpread, cy + (leftOnViewerLeft ? rightY : leftY) + squashOffset, 1.8, 1.5, b.skinMid);
    }
  } else {
    fg.ellipse(bx, cy + (grab ? -2 : heaveY) + squashOffset, 2.0, 1.6, b.skinLit);
  }

  // 4. STITCHED BROWN DIAGONAL LEATHER STRAP ACROSS CHEST/BACK
  if (base === 'S') {
    fg.line(bx - 3, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
    fg.line(bx - 2, cy - 3 + squashOffset, bx + 3, cy + squashOffset, b.strapLit);
    g.rect(fg.sx(bx - 1), fg.sy(cy - 1.5 + squashOffset), 3, 3, b.buckleLit);
  } else if (base === 'SE') {
    if (flipLookX) {
      fg.line(bx - 3, cy - 3 + squashOffset, bx + 2, cy + 1 + squashOffset, b.strapDark);
      fg.set(bx - 1, cy - 1 + squashOffset, b.strapLit);
    } else {
      fg.line(bx - 3, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
      fg.set(bx, cy - 1 + squashOffset, b.strapLit);
    }
  } else if (base === 'E') {
    fg.line(bx - 2, cy - 3 + squashOffset, bx + 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx, cy - 1 + squashOffset, b.strapLit);
  } else if (base === 'W') {
    fg.line(bx + 2, cy - 3 + squashOffset, bx - 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx, cy - 1 + squashOffset, b.strapLit);
  } else if (base === 'N') {
    fg.line(bx + 3, cy - 3 + squashOffset, bx - 3, cy + 1 + squashOffset, b.strapDark);
    fg.set(bx + 1, cy - 1 + squashOffset, b.strapLit);
  } else {
    fg.line(bx + 3 * fSign, cy - 3 + squashOffset, bx - 3 * fSign, cy + 1 + squashOffset, b.strapDark);
    fg.line(bx + 2 * fSign, cy - 3 + squashOffset, bx - 2 * fSign, cy + squashOffset, b.strapLit);
  }

  // 5. FUR-TRIMMED BROWN BELT WITH ENGRAVED ROUND BRONZE BUCKLE
  const beltY = cy + 1 + squashOffset;
  const bx0 = isSideProfile ? bx - 3.5 : bx - 4.5;
  const bw = isSideProfile ? 7 : 9;
  fg.rect(bx0, beltY, bw, 1, b.furLit);
  for (let fx = bx0; fx < bx0 + bw; fx += 1.5) {
    fg.set(fx, beltY, b.furHi);
  }
  fg.rect(bx0, beltY + 1, bw, 2, b.beltLit);
  fg.line(bx0, beltY + 2, bx0 + bw - 1, beltY + 2, b.beltDark);
  if (base !== 'N' && base !== 'NE') {
    const buckleX =
      base === 'S' ? bx : base === 'SE' ? bx + fSign : base === 'W' ? bx - 1.5 : bx + 1.5;
    fg.ellipse(buckleX, beltY + 1.5, 1.35, 1.35, b.buckleLit);
    g.ellipse(fg.sx(buckleX), fg.sy(beltY + 1.5), 2, 2, b.buckleDark);
    g.set(fg.sx(buckleX) - 1, fg.sy(beltY + 1.5) - 1, b.fangWhite);
  }

  // 6. CHEST POUND ARM(S)
  if (opts.bothFistsChest) {
    if (base === 'S') {
      drawBarbArm(fg, bx - 3.6, cy - 1, bx - 4.4, cy + 0.6, bx - 1.5, cy - 0.6, false);
      drawBarbArm(fg, bx + 3.6, cy - 1, bx + 4.4, cy + 0.6, bx + 1.5, cy - 0.6, false);
    } else if (base === 'SE') {
      drawBarbArm(fg, bx - 3.4, cy - 1, bx - 4.2, cy + 0.5, bx - 0.5 * fSign, cy - 0.7, flipLookX);
      drawBarbArm(fg, bx + 3.4, cy - 1, bx + 4.2, cy + 0.5, bx + 1.8 * fSign, cy - 0.6, !flipLookX);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.7, cy - 1, bx + 2.2, cy + 0.3, bx + 2.4, cy - 0.9, false);
      drawBarbArm(fg, bx - 0.4, cy - 1, bx + 1.2, cy + 0.6, bx + 1.6, cy - 0.3, true);
    } else if (base === 'W') {
      drawBarbArm(fg, bx - 0.7, cy - 1, bx - 2.2, cy + 0.3, bx - 2.4, cy - 0.9, false);
      drawBarbArm(fg, bx + 0.4, cy - 1, bx - 1.2, cy + 0.6, bx - 1.6, cy - 0.3, true);
    } else {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.4, cy + 0.4, bx - 2.6, cy - 0.5, false);
      drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.4, cy + 0.4, bx + 2.6, cy - 0.5, false);
    }
  } else if (opts.chestPound) {
    if (base === 'W') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx + 1.1, cy + 0.5, bx - 1.2, cy - 0.6, false);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.7, cy - 1, bx + 2.0, cy + 0.4, bx + 1.8, cy - 0.8, true);
    } else if (base === 'N' || base === 'NE') {
      drawBarbArm(fg, bx - 3.4, cy - 1, bx - 4.2, cy + 0.4, bx - 2.6, cy - 0.5, base === 'NE' && flipLookX);
    } else {
      drawBarbArm(fg, bx + 3.5, cy - 1, bx + 4.3, cy + 0.5, bx + 1.6, cy - 0.8, base === 'SE' && !flipLookX);
    }
  }

  // 7. REFINED 100x100 HEAD: WOLF-HEAD HELMET & SMOOTH FACE + GREY BEARD
  const hy = cy - 6.2 + stretchOffset + squashOffset + headDrop;
  const hTilt = opts.roarPeak ? -2.0 : opts.faceMood === 'surprised' || opts.roarPose ? -1.2 : drooping ? 1 : 0;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(hy + hTilt);

  const headShiftX = isDiagBack ? 1.8 * fSign : base === 'SE' ? -1.2 * fSign : 0;
  const crownRx = isDiagBack ? 12.6 : base === 'SE' ? 12.6 : 13.6;
  g.squircle(hpx + headShiftX, hpy - 11.4, crownRx, 7.0, b.wolfMid, 2.8);
  g.squircle(hpx + headShiftX * 0.8, hpy - 12.8, crownRx - 2.3, 5.2, b.wolfLit, 2.8);
  g.squircle(hpx + headShiftX * 0.6, hpy - 15.1, 7.4, 2.8, b.wolfHi, 2.7);

  // Pointed triangular lupine wolf ears
  if (base === 'E') {
    drawWolfEar(g, hpx - 6.0, hpy - 15.5, hpx - 8.2, hpy - 24.5, 4.1, -1, false);
    drawWolfEar(g, hpx + 1.8, hpy - 15.5, hpx + 1.8, hpy - 23.5, 3.8, 1, true);
  } else if (base === 'W') {
    drawWolfEar(g, hpx + 6.0, hpy - 15.5, hpx + 8.2, hpy - 24.5, 4.1, 1, false);
    drawWolfEar(g, hpx - 1.8, hpy - 15.5, hpx - 1.8, hpy - 23.5, 3.8, -1, true);
  } else if (base === 'SE') {
    drawWolfEar(g, hpx - 10.0 * fSign, hpy - 15.5, hpx - 13.4 * fSign, hpy - 24.5, 4.1, -fSign as -1 | 1, true);
    drawWolfEar(g, hpx + 6.8 * fSign, hpy - 15.5, hpx + 9.6 * fSign, hpy - 24.5, 3.9, fSign as -1 | 1, true);
  } else if (base === 'NE') {
    drawWolfEar(g, hpx - 6.0 * fSign, hpy - 15.5, hpx - 11.8 * fSign, hpy - 24.5, 4.1, -fSign as -1 | 1, false);
    drawWolfEar(g, hpx + 6.0 * fSign, hpy - 15.5, hpx + 9.4 * fSign, hpy - 23.2, 3.6, fSign as -1 | 1, false);
  } else if (base === 'N') {
    drawWolfEar(g, hpx - 10.6, hpy - 15.5, hpx - 14.0, hpy - 24.5, 4.2, -1, false);
    drawWolfEar(g, hpx + 10.6, hpy - 15.5, hpx + 14.0, hpy - 24.5, 4.2, 1, false);
  } else {
    drawWolfEar(g, hpx - 10.6, hpy - 15.5, hpx - 14.0, hpy - 24.5, 4.2, -1, true);
    drawWolfEar(g, hpx + 10.6, hpy - 15.5, hpx + 14.0, hpy - 24.5, 4.2, 1, true);
  }

  drawRefinedBarbarianFace(fg, base, bx, hy, hTilt, opts, flipLookX);

  // 8. RAISED LEFT-HAND GRABBED ARM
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
      base === 'E' ? bx - 0.5 : base === 'W' ? bx + 0.5 : leftOnViewerLeft ? bx - 3.4 : bx + 3.4;
    drawBarbArm(
      fg,
      shoulderX,
      cy - 1.5,
      (shoulderX + handX) * 0.5 + (base === 'E' || leftOnViewerLeft ? -0.4 : 0.4),
      (cy - 1.5 + handY) * 0.5,
      handX,
      handY,
      base === 'E',
      'grab'
    );
  }

  // 9. FOREGROUND ARMS & TWO-HANDED GREATAXE (or empty resting arms when sitting)
  if (!grab && !opts.chestPound && !opts.bothFistsChest && !opts.sitting && opts.spinAxeAngle === undefined && base === 'NE' && !flipLookX && !(attackPose && attackPose.behind)) {
    // Near-side left shoulder cap & elbow on NE so the arm wraps forward around the torso
    drawBarbUpperArm(fg, bx - 3.4, cy - 1 + squashOffset, bx - 4.3, cy + 0.6 + squashOffset, false);
  }

  if (opts.sitting) {
    const sf = opts.sitFrame ?? 0;
    const react = opts.sitReaction ?? 'calm';
    if (react === 'frightened') {
      if (base === 'S') {
        drawSeatedFrightenedArm(fg, bx - 3.8, cy - 0.8, bx - 5.2, cy - 6.2, b.skinLit, b.skinHi, b.skinMid, sf, -1);
        drawSeatedFrightenedArm(fg, bx + 3.8, cy - 0.8, bx + 5.2, cy - 6.2, b.skinLit, b.skinHi, b.skinMid, sf, 1);
      } else if (base === 'SE') {
        drawSeatedFrightenedArm(fg, bx + 3.4 * fSign, cy - 0.8, bx + 4.8 * fSign, cy - 5.8, b.skinMid, b.skinLit, b.skinDark, sf, fSign);
        drawSeatedFrightenedArm(fg, bx - 3.4 * fSign, cy - 0.8, bx - 5.4 * fSign, cy - 6.2, b.skinLit, b.skinHi, b.skinMid, sf, -fSign as -1 | 1);
      } else if (base === 'E') {
        drawSeatedFrightenedArm(fg, bx + 0.2, cy - 0.8, bx + 4.6, cy - 6.6, b.skinLit, b.skinHi, b.skinMid, sf, 1);
      } else if (base === 'W') {
        drawSeatedFrightenedArm(fg, bx - 0.2, cy - 0.8, bx - 4.6, cy - 6.6, b.skinLit, b.skinHi, b.skinMid, sf, -1);
      }
    } else if (react === 'wave') {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 3.8, cy - 0.8, bx - 2.6, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
        drawSeatedWaveArm(fg, bx + 3.8, cy - 0.8, bx + 5.4, cy - 5.8, b.skinLit, b.skinHi, b.skinMid, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx + 3.4 * fSign, cy - 0.8, bx + 2.4 * fSign, cy + 2.3, b.skinMid, b.skinLit, b.skinDark);
        drawSeatedWaveArm(fg, bx - 3.4 * fSign, cy - 0.8, bx - 5.6 * fSign, cy - 6.0, b.skinLit, b.skinHi, b.skinMid, sf);
      } else if (base === 'E') {
        drawSeatedWaveArm(fg, bx + 0.2, cy - 0.8, bx + 4.4, cy - 6.2, b.skinLit, b.skinHi, b.skinMid, sf);
      } else if (base === 'W') {
        drawSeatedWaveArm(fg, bx - 0.2, cy - 0.8, bx - 4.4, cy - 6.2, b.skinLit, b.skinHi, b.skinMid, sf);
      }
    } else if (opts.roastMarshmallow) {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 3.8, cy - 0.8, bx - 2.6, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
        const rhX = bx + 2.6;
        const rhY = cy + 2.5;
        drawSeatedRestArm(fg, bx + 3.8, cy - 0.8, rhX, rhY, b.skinLit, b.skinHi, b.skinMid);
        drawRoastingMarshmallowStick(fg, rhX, rhY, -0.18, 0.98, 6.2, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx - 3.4 * fSign, cy - 0.8, bx - 1.5 * fSign, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
        const fhX = bx + 4.2 * fSign;
        const fhY = cy + 0.9;
        drawSeatedRestArm(fg, bx + 3.4 * fSign, cy - 0.8, fhX, fhY, b.skinLit, b.skinHi, b.skinMid);
        drawRoastingMarshmallowStick(fg, fhX, fhY, 0.88 * fSign, 0.48, 8.0, sf);
      } else if (base === 'E') {
        const rhX = bx + 3.8;
        const rhY = cy + 1.0;
        drawSeatedRestArm(fg, bx + 0.2, cy - 0.8, rhX, rhY, b.skinLit, b.skinHi, b.skinMid);
        drawRoastingMarshmallowStick(fg, rhX, rhY, 0.96, -0.22, 8.4, sf);
      } else if (base === 'W') {
        const lhX = bx - 3.8;
        const lhY = cy + 1.0;
        drawSeatedRestArm(fg, bx - 0.2, cy - 0.8, lhX, lhY, b.skinLit, b.skinHi, b.skinMid);
        drawRoastingMarshmallowStick(fg, lhX, lhY, -0.96, -0.22, 8.4, sf);
      }
    } else if (base === 'S') {
      drawSeatedRestArm(fg, bx - 3.8, cy - 0.8, bx - 2.6, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
      drawSeatedRestArm(fg, bx + 3.8, cy - 0.8, bx + 2.6, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
    } else if (base === 'SE') {
      drawSeatedRestArm(fg, bx - 3.4 * fSign, cy - 0.8, bx - 1.5 * fSign, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
      drawSeatedRestArm(fg, bx + 3.4 * fSign, cy - 0.8, bx + 2.4 * fSign, cy + 2.3, b.skinMid, b.skinLit, b.skinDark);
    } else if (base === 'E') {
      drawSeatedRestArm(fg, bx + 0.2, cy - 0.8, bx + 2.4, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
    } else if (base === 'W') {
      drawSeatedRestArm(fg, bx - 0.2, cy - 0.8, bx - 2.4, cy + 2.5, b.skinLit, b.skinHi, b.skinMid);
    }
  } else if (opts.bothFistsChest) {
    if (base === 'N' || base === 'NE') {
      drawBarbarianAxe(fg, bx - 4.0, cy + 3.0, 0.72, -0.69, 10.5);
    }
  } else if (opts.armsUpCheer) {
    if (base === 'E' || base === 'W') {
      const pDir = base === 'E' ? 1 : -1;
      const fx = bx + 2.4 * pDir;
      const fy = cy - 8.6 + squashOffset;
      const bxH = bx - 0.6 * pDir;
      const byH = cy - 7.9 + squashOffset;
      drawArmToHand(fg, bx - 0.5 * pDir, cy - 1, bxH, byH, -0.5 * pDir, true);
      drawBarbarianAxe(fg, fx, fy, 0.28 * pDir, -0.96, 10.5);
      drawArmToHand(fg, bx + 0.6 * pDir, cy - 1, fx, fy, 0.55 * pDir, false);
      drawBarbAxeGripHand(fg, fx, fy, false);
    } else {
      const isSw = base === 'SE' && flipLookX;
      const lhX = bx - 5.6;
      const rhX = bx + 5.6;
      const handY = cy - 8.5 + squashOffset;
      const axeHandX = base === 'N' || base === 'NE' ? bx + 5.2 : bx - 5.4;
      drawArmToHand(fg, bx - 3.5, cy - 1, lhX, handY, -0.8, isSw);
      drawArmToHand(fg, bx + 3.5, cy - 1, rhX, handY, 0.8, !isSw && base === 'SE');
      drawBarbarianAxe(fg, axeHandX, handY, axeHandX < bx ? -0.42 : 0.42, -0.9, 10.5);
      drawBarbAxeGripHand(fg, lhX, handY, isSw);
      drawBarbAxeGripHand(fg, rhX, handY, !isSw && base === 'SE');
    }
  } else if (opts.spinAxeAngle !== undefined) {
    drawSpinArmsAndAxe('front');
  } else if (opts.armsUp) {
    if (base === 'E') {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 0.4, cy - 1.4, 0.72, -0.69, 3.2);
      drawBarbarianAxe(fg, hx1, hy1, 0.72, -0.69, 11.0);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1, hx1, hy1, -0.6, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'W') {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx - 0.4, cy - 1.4, -0.72, -0.69, 3.2);
      drawBarbarianAxe(fg, hx1, hy1, -0.72, -0.69, 11.0);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1, hx1, hy1, 0.6, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base !== 'N' && base !== 'NE') {
      const isSw = base === 'SE' && flipLookX;
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 1.8, cy - 1.6, -0.8, -0.6, 4.2);
      drawArmToHand(fg, bx + 3.5, cy - 1, hx1, hy1, 0.7, false);
      drawArmToHand(fg, bx - 3.5, cy - 1, hx2, hy2, -0.8, isSw);
      drawBarbarianAxe(fg, hx1, hy1, -0.8, -0.6, 11.5);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
      drawBarbAxeGripHand(fg, hx2, hy2, isSw);
    }
  } else if (grab) {
    if (base === 'S') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.5, cy + 0.5, bx - 5.4 + legSwing, cy + 1.7, false, 'dangle');
      drawBarbarianAxe(fg, bx - 5.4 + legSwing, cy + 1.7, -0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx - 5.4 + legSwing, cy + 1.7, false, 1.2);
    } else if (base === 'SE') {
      drawBarbArm(fg, bx - 3.5, cy - 1, bx - 4.3, cy + 0.5, bx - 4.8 + legSwing, cy + 1.7, flipLookX, 'dangle');
      drawBarbarianAxe(fg, bx - 4.8 + legSwing, cy + 1.7, -0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx - 4.8 + legSwing, cy + 1.7, flipLookX, 1.2);
    } else if (base === 'E') {
      drawBarbArm(fg, bx + 0.4, cy - 1, bx + 0.2, cy + 0.6, bx + 2.0 + legSwing, cy + 1.7, false, 'dangle');
      drawBarbarianAxe(fg, bx + 2.0 + legSwing, cy + 1.7, 0.25, 1, 7);
      drawBarbAxeGripHand(fg, bx + 2.0 + legSwing, cy + 1.7, false, 1.2);
    }
  } else if (opts.chestPound) {
    if (base === 'S') {
      const sx = cx - 5.8;
      const sy = cy + 0.4 - axeWindup + squashOffset;
      drawBarbArm(fg, bx - 3.5, cy - 1 + squashOffset, bx - 4.7, cy + 0.8 + squashOffset, sx, sy, false);
      drawBarbarianAxe(fg, sx, sy, -0.3, -1, 11);
      drawBarbAxeGripHand(fg, sx, sy, false);
    } else if (base === 'SE') {
      const sx = cx - 5.3;
      const sy = cy + 0.5 - axeWindup + squashOffset;
      drawBarbArm(fg, bx - 3.5, cy - 1 + squashOffset, bx - 4.5, cy + 0.8 + squashOffset, sx, sy, flipLookX);
      drawBarbarianAxe(fg, sx, sy, -0.34, -1, 11);
      drawBarbAxeGripHand(fg, sx, sy, flipLookX);
    } else if (base === 'E') {
      const sx = cx + 2.3;
      const sy = cy + 0.6 - axeWindup + squashOffset;
      drawBarbArm(fg, bx + 0.4, cy - 1 + squashOffset, bx - 0.3, cy + 0.8 + squashOffset, sx, sy, false);
      drawBarbarianAxe(fg, sx, sy, 0.5, -1, 11);
      drawBarbAxeGripHand(fg, sx, sy, false);
    } else if (base === 'W') {
      const sx = cx - 2.8;
      const sy = cy + 0.6 - axeWindup + squashOffset;
      drawBarbArm(fg, bx - 0.6, cy - 1 + squashOffset, bx - 1.4, cy + 0.8 + squashOffset, sx, sy, true);
      drawBarbarianAxe(fg, sx, sy, -0.62, -1, 11);
      drawBarbAxeGripHand(fg, sx, sy, true);
    }
  } else if (attackPose && !attackPose.behind) {
    const isProfile = base === 'E' || base === 'W';
    const gripSpan = getAttackGripSpan(attackPose.dx, attackPose.dy, isProfile);
    const { hx1, hy1, hx2, hy2, ux } = getTwoHandGripPoints(
      attackPose.hx,
      attackPose.hy,
      attackPose.dx,
      attackPose.dy,
      gripSpan
    );
    const scaleHead = opts.attackFrame === 3 || opts.attackFrame === 4 ? 1.15 : 1.0;
    if (base === 'E') {
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len, scaleHead);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1 + squashOffset, hx1, hy1, -0.5, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'W') {
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len, scaleHead);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1 + squashOffset, hx1, hy1, 0.5, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'NE' && flipLookX) {
      const leftGripX = ux <= 0 ? hx2 : hx1;
      const leftGripY = ux <= 0 ? hy2 : hy1;
      const rightGripX = ux <= 0 ? hx1 : hx2;
      const rightGripY = ux <= 0 ? hy1 : hy2;
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, leftGripX, leftGripY, -0.8, true);
      drawArmToHand(fg, bx + 3.4, cy - 1 + squashOffset, rightGripX, rightGripY, 0.8, false);
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len, scaleHead);
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, true);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, false);
    } else if (base === 'SE' && flipLookX) {
      const leftGripX = ux <= 0 ? hx2 : hx1;
      const leftGripY = ux <= 0 ? hy2 : hy1;
      const rightGripX = ux <= 0 ? hx1 : hx2;
      const rightGripY = ux <= 0 ? hy1 : hy2;
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, leftGripX, leftGripY, -0.8, true);
      drawArmToHand(fg, bx + 3.5, cy - 1 + squashOffset, rightGripX, rightGripY, 0.7, false);
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len, scaleHead);
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, true);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, false);
    } else {
      // S and SE (!flipLookX) — keep viewer-left arm on viewer-left grip & viewer-right arm on viewer-right grip
      const leftGripX = ux <= 0 ? hx2 : hx1;
      const leftGripY = ux <= 0 ? hy2 : hy1;
      const rightGripX = ux <= 0 ? hx1 : hx2;
      const rightGripY = ux <= 0 ? hy1 : hy2;
      const rightShaded = base === 'SE';
      drawArmToHand(fg, bx + 3.5, cy - 1 + squashOffset, rightGripX, rightGripY, 0.7, rightShaded);
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, leftGripX, leftGripY, -0.8, false);
      drawBarbarianAxe(fg, hx1, hy1, attackPose.dx, attackPose.dy, attackPose.len, scaleHead);
      drawBarbAxeGripHand(fg, rightGripX, rightGripY, rightShaded);
      drawBarbAxeGripHand(fg, leftGripX, leftGripY, false);
    }
  } else if (!attackPose) {
    const dangleLift = opts.dangling ? 0.3 : 0;
    const baseHy = cy + 2.1 - axeWindup + squashOffset - dangleLift;
    if (base === 'S') {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 2.0, baseHy, -0.82, -0.57, 5.1);
      drawArmToHand(fg, bx + 3.5, cy - 1 + squashOffset, hx1, hy1, 0.7, false);
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, hx2, hy2, -0.8, false);
      drawBarbarianAxe(fg, hx1, hy1, -0.82, -0.57, 13.0);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
      drawBarbAxeGripHand(fg, hx2, hy2, false);
    } else if (base === 'SE' && !flipLookX) {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 2.4, baseHy, -0.85, -0.53, 4.9);
      drawArmToHand(fg, bx + 3.4, cy - 1 + squashOffset, hx1, hy1, 0.7, false);
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, hx2, hy2, -0.8, false);
      drawBarbarianAxe(fg, hx1, hy1, -0.85, -0.53, 13.0);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
      drawBarbAxeGripHand(fg, hx2, hy2, false);
    } else if (base === 'SE' && flipLookX) {
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 1.8, baseHy, -0.85, -0.53, 4.9);
      drawArmToHand(fg, bx - 3.5, cy - 1 + squashOffset, hx2, hy2, -0.8, true);
      drawArmToHand(fg, bx + 3.5, cy - 1 + squashOffset, hx1, hy1, 0.7, false);
      drawBarbarianAxe(fg, hx1, hy1, -0.85, -0.53, 13.0);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'E') {
      const eHy = cy + 2.0 - axeWindup + squashOffset - dangleLift;
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx + 0.4, eHy, 0.81, -0.59, 3.7);
      drawBarbarianAxe(fg, hx1, hy1, 0.81, -0.59, 12.5);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1 + squashOffset, hx1, hy1, -0.6, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    } else if (base === 'W') {
      const wHy = cy + 2.0 - axeWindup + squashOffset - dangleLift;
      const { hx1, hy1, hx2, hy2 } = getTwoHandGripPoints(bx - 0.4, wHy, -0.81, -0.59, 3.7);
      drawBarbarianAxe(fg, hx1, hy1, -0.81, -0.59, 12.5);
      drawBarbAxeGripHand(fg, hx2, hy2, true);
      drawArmToHand(fg, bx + 0.4, cy - 1 + squashOffset, hx1, hy1, 0.6, false);
      drawBarbAxeGripHand(fg, hx1, hy1, false);
    }
  }
}

export function drawBarbarianDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  sitOpts?: CampSitOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const b = BARB_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const bgAura = new ScaledPixelGrid(W, H);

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
  const pose: BarbPoseOpts = {};

  if (state === 'idle') {
    const bobMap = [0, 0, -0.5, -1, -1, -0.5, 0, 0];
    offY = bobMap[frame];
    pose.axeWindup = frame === 3 || frame === 4 ? 0.35 : 0;
  } else if (state === 'move') {
    // 8-frame hopping leap matching Knight + trailing red rage aura wisps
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
      shadowRx = 5.4;
      shadowAlpha = 70;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 4.2;
      shadowAlpha = 50;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 3.5;
      shadowAlpha = 38;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 2;
      pose.squash = true;
      shadowRx = 8.5;
      shadowAlpha = 110;
    } else if (frame === 6) {
      offX = 3;
      offY = -1;
      pose.stretch = true;
      shadowRx = 6.0;
      shadowAlpha = 80;
    } else {
      offX = 3;
      offY = 0;
    }
  } else if (state === 'attack') {
    pose.attackFrame = frame;
    if (frame === 0) {
      offX = -0.5;
      pose.axeWindup = 0.5;
    } else if (frame === 1) {
      offX = -1.2;
      pose.axeWindup = 1.2;
    } else if (frame === 2) {
      offX = -2;
      pose.axeWindup = 2;
    } else if (frame === 3) {
      offX = 2;
    } else if (frame === 4) {
      offX = 3;
    } else if (frame === 5) {
      offX = 2.2;
    } else if (frame === 6) {
      offX = 1;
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
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
    } else if (frame === 5) {
      offX = -1;
    } else if (frame === 6) {
      offX = -0.4;
    }
  } else if (state === 'passive') {
    // Frame 0: crouch inhale coil; Frames 1-4: full head-back, arms-up primal scream/roar; Frame 5: chest pound; Frames 6-7: rage snarl
    if (frame === 0) {
      offY = 1.0;
      pose.squash = true;
      pose.rageFace = true;
      pose.axeWindup = -0.6;
      shadowRx = 7.4;
      shadowAlpha = 104;
    } else if (frame >= 1 && frame <= 4) {
      const peak = frame === 2 || frame === 3;
      offY = peak ? -1.4 : -0.8;
      offX = frame === 2 ? -0.45 : frame === 3 ? 0.45 : 0;
      pose.roarPose = true;
      pose.roarPeak = peak;
      pose.rageFace = true;
      pose.stretch = true;
      pose.armsUp = frame <= 3;
      pose.axeWindup = 1.6;
      shadowRx = peak ? 7.6 : 7.0;
      shadowAlpha = 112;
    } else if (frame === 5) {
      offY = -0.3;
      pose.rageFace = true;
      pose.chestPound = true;
      pose.axeWindup = 1;
    } else {
      offY = frame === 6 ? -0.6 : 0;
      pose.rageFace = true;
      pose.axeWindup = frame === 6 ? 0.5 : 0;
    }
  } else if (state === 'super') {
    // 12-frame grounded 360° whirlwind spin hitting all 45° compass steps cleanly
    if (frame === 0) {
      offY = 1;
      pose.squash = true;
      shadowRx = 7.4;
      shadowAlpha = 105;
    } else if (frame === 1) {
      offX = -0.8;
      offY = 1;
      pose.squash = true;
      shadowRx = 7.6;
      shadowAlpha = 110;
    } else if (frame >= 2 && frame <= 8) {
      const spinOffX = [0, 0, 0.5, 0.6, 0.2, -0.3, -0.5, 0.2, 0.6][frame];
      const spinOffY = [0, 0, 0.6, 0.7, 0.8, 0.6, 0.8, 0.85, 0.9][frame];
      offX = spinOffX;
      offY = spinOffY;
      pose.squash = true;
      pose.spinWhiteRod = true;
      shadowRx = 7.9;
      shadowAlpha = 112;
    } else if (frame === 9) {
      offX = 0.7;
      offY = 1.0;
      pose.squash = true;
      shadowRx = 8.2;
      shadowAlpha = 116;
    } else if (frame === 10) {
      offY = 1.1;
      pose.squash = true;
      shadowRx = 8.2;
      shadowAlpha = 115;
    } else {
      offY = 0.35;
      shadowRx = 7.0;
      shadowAlpha = 100;
    }
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
    } else if (frame === 1) {
      offY = -0.8;
      pose.faceMood = 'surprised';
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
      shadowRx = 4.0;
      shadowAlpha = 55;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      shadowRx = 3.6;
      shadowAlpha = 48;
    } else {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 3.5;
      shadowAlpha = 45;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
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
      shadowRx = 4.2;
      shadowAlpha = 58;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      shadowRx = 5.0;
      shadowAlpha = 74;
    } else if (frame === 3) {
      offY = 2;
      pose.squash = true;
      shadowRx = 7.8;
      shadowAlpha = 105;
    } else if (frame === 4) {
      offY = 0.5;
      shadowRx = 6.8;
      shadowAlpha = 95;
    } else if (frame === 5) {
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.8;
      shadowAlpha = 85;
    }
  } else if (state === 'level_up') {
    if (frame === 0) {
      offY = 1.0;
      pose.squash = true;
      shadowRx = 7.0;
      shadowAlpha = 100;
    } else if (frame === 1) {
      offY = -3.4;
      pose.stretch = true;
      shadowRx = 4.5;
      shadowAlpha = 56;
      levelUpGlow = 0.36;
    } else if (frame === 2) {
      // Roars + golden Valor light flowing from above
      offY = -4.2;
      pose.roarPose = true;
      pose.roarPeak = true;
      pose.rageFace = true;
      pose.armsUp = true;
      pose.axeWindup = 1.4;
      shadowRx = 4.2;
      shadowAlpha = 48;
      levelUpGlow = 0.68;
    } else if (frame === 3) {
      // Peak glow: surges golden Valor light through muscles & bangs chest with both fists
      offY = -4.5;
      pose.stretch = true;
      pose.roarPose = true;
      pose.rageFace = true;
      pose.bothFistsChest = true;
      shadowRx = 4.0;
      shadowAlpha = 44;
      levelUpGlow = 1.0;
    } else if (frame === 4) {
      // Follows through chest thump & steam puffs off body
      offY = -4.0;
      pose.rageFace = true;
      pose.bothFistsChest = true;
      shadowRx = 4.3;
      shadowAlpha = 48;
      levelUpGlow = 0.72;
    } else if (frame === 5) {
      offY = -3.6;
      pose.axeWindup = 0.4;
      shadowRx = 4.6;
      shadowAlpha = 54;
      levelUpGlow = 0.85;
      whiteFlash = true;
      flashColor = [255, 250, 224, 255];
      flashMix = 0.82;
    } else if (frame === 6) {
      offY = -1.6;
      shadowRx = 5.4;
      shadowAlpha = 74;
      levelUpGlow = 0.3;
    } else {
      offY = 0.3;
      shadowRx = 6.3;
      shadowAlpha = 95;
    }
  } else if (state === 'victory') {
    // Barbarian victory: roars & bangs fists on chest, then raises both arms with a big grin
    if (frame === 0) {
      offY = 0.8;
      pose.squash = true;
      pose.roarPose = true;
      pose.bothFistsChest = true;
      shadowRx = 6.8;
      shadowAlpha = 100;
    } else if (frame === 1) {
      offY = -0.3;
      pose.roarPose = true;
      pose.chestPound = true;
      pose.axeWindup = 0.7;
      shadowRx = 6.2;
    } else if (frame === 2) {
      offY = 0.9;
      pose.squash = true;
      pose.roarPose = true;
      pose.roarPeak = true;
      pose.bothFistsChest = true;
      shadowRx = 6.9;
      shadowAlpha = 102;
    } else if (frame === 3) {
      offY = -1.9;
      pose.stretch = true;
      pose.roarPose = true;
      pose.armsUpCheer = true;
      shadowRx = 5.4;
      shadowAlpha = 78;
    } else {
      offY = [-1.8, -0.8, 0.2, 0][frame - 4];
      pose.armsUpCheer = true;
      pose.bigGrin = true;
      if (frame === 4) pose.stretch = true;
      shadowRx = frame === 4 ? 5.6 : 6.4;
      shadowAlpha = frame === 4 ? 82 : 95;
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
    if (react === 'wave') pose.bigGrin = true;
    shadowRx = 8.4;
    shadowAlpha = 96;
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 9 : 6.5, 2.5, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingBarbarian(fg, base, staggerBack(0.5), BASE_CY + 0.5, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingBarbarian(fg, base, staggerBack(1), BASE_CY + 2.2, { legL: 0.5, legR: -0.5 }, flipLookX);
    } else if (frame === 2) {
      drawStandingBarbarian(fg, base, staggerBack(2), BASE_CY + 4.2, { legL: 1, legR: -1 }, flipLookX);
    } else if (frame === 3) {
      fg.rect(12, 23, 5, 4, b.skinMid);
      fg.line(13, 23, 16, 26, b.strapDark);
      fg.ellipse(9.8, 23.8, 4.0, 3.3, b.wolfMid);
      fg.set(8.6, 20.5, b.wolfDark);
      fg.rect(11, 25, 3, 2, b.beardLit);
      fg.rect(17, 24, 3, 2, b.furLit);
      drawBarbarianAxe(fg, 19, 27, 1, 0, 6);
    } else if (frame === 4) {
      // Body & muscular chest dissolving into dust motes
      fg.ellipse(15, 26, 5.5, 2.2, b.skinDark);
      fg.rect(13, 25, 4, 2, b.beltDark);
      fg.ellipse(12, 25.5, 3.8, 2.6, b.wolfMid);
      fg.scaleAlpha(0.85);
    } else if (frame === 5) {
      // Body dissolves completely; wolf-head pelt drops and settles to center
      fg.ellipse(15.0, 25.4, 4.6, 2.8, b.wolfMid);
      fg.ellipse(14.5, 24.5, 3.6, 2.0, b.wolfLit);
      fg.set(12.5, 22.8, b.wolfLit);
      fg.set(17.5, 22.8, b.wolfLit);
      fg.set(13.5, 26.5, b.fangWhite);
      fg.set(16.5, 26.5, b.fangWhite);
      fg.ellipse(16, 27.2, 4.0, 1.4, [12, 14, 20, 80]);
    } else if (frame === 6) {
      // Wolf helmet settling on the ground with distinct wolf snout, pointed ears, and two fangs
      fg.ellipse(16.0, 25.5, 5.4, 3.2, b.wolfMid);
      fg.ellipse(15.5, 24.5, 4.2, 2.2, b.wolfLit);
      fg.ellipse(16.0, 26.6, 4.8, 1.4, b.wolfDark);
      // Pointed wolf ears
      fg.set(12, 21.5, b.wolfLit);
      fg.set(13, 22.0, b.wolfMid);
      fg.set(13, 23.0, b.wolfDark);
      fg.set(19, 21.5, b.wolfLit);
      fg.set(18, 22.0, b.wolfMid);
      fg.set(18, 23.0, b.wolfDark);
      // Wolf eyes / brow
      fg.set(14, 23.8, b.wolfDark);
      fg.set(17, 23.8, b.wolfDark);
      // Snout and black nose tip
      fg.rect(14.5, 24.5, 3, 2.0, b.wolfLit);
      fg.set(15, 26.2, b.wolfNose);
      fg.set(16, 26.2, b.wolfNose);
      fg.set(17, 26.2, b.wolfNose);
      // Two white fangs pointing down
      fg.set(14, 26.8, b.fangWhite);
      fg.set(14, 27.6, b.fangShade);
      fg.set(18, 26.8, b.fangWhite);
      fg.set(18, 27.6, b.fangShade);
      // War scar
      fg.set(14, 23.5, b.scarRed);
    } else {
      // Frame 7: Remnant state - ONLY the barbarian's distinct wolf head helmet resting on the ground
      fg.ellipse(16.0, 25.4, 5.6, 3.2, b.wolfMid);
      fg.ellipse(15.5, 24.3, 4.4, 2.2, b.wolfLit);
      fg.line(13.8, 23.6, 17.2, 23.6, b.wolfHi);
      fg.ellipse(16.0, 26.7, 5.0, 1.4, b.wolfDark);
      // Pointed wolf ears
      fg.set(12, 21.2, b.wolfLit);
      fg.set(13, 21.8, b.wolfMid);
      fg.set(13, 22.8, b.wolfDark);
      fg.set(19, 21.2, b.wolfLit);
      fg.set(18, 21.8, b.wolfMid);
      fg.set(18, 22.8, b.wolfDark);
      // Wolf eyes / brow
      fg.set(14, 23.6, b.wolfDark);
      fg.set(17, 23.6, b.wolfDark);
      // Snout & black nose tip
      fg.rect(14.5, 24.3, 3, 2.0, b.wolfLit);
      fg.set(15, 26.0, b.wolfNose);
      fg.set(16, 26.0, b.wolfNose);
      fg.set(17, 26.0, b.wolfNose);
      // Two ivory fangs
      fg.set(14, 26.7, b.fangWhite);
      fg.set(14, 27.5, b.fangShade);
      fg.set(18, 26.7, b.fangWhite);
      fg.set(18, 27.5, b.fangShade);
      // Red war scar
      fg.set(14, 23.6, b.scarRed);
      fg.set(15, 24.1, b.scarHi);
      // Bushy short spikes at base
      fg.set(10, 26.0, b.wolfDark);
      fg.set(11, 26.6, b.wolfMid);
      fg.set(20, 26.6, b.wolfMid);
      fg.set(21, 26.0, b.wolfDark);
    }

    fg.outline(b.outline);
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
  const spinDirOrder: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  const spinIdx0 = spinDirOrder.indexOf(dir);
  let effectiveDir = dir;
  if (state === 'super') {
    const stepMap = [0, -1, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0];
    effectiveDir = spinDirOrder[(spinIdx0 + stepMap[frame] + 8) % 8];
    const effRad = (DIRECTION_MAP[effectiveDir].degrees * Math.PI) / 180;
    if (frame === 0) {
      pose.spinAxeAngle = effRad + 1.42;
    } else if (frame === 1) {
      pose.spinAxeAngle = effRad + 1.75;
    } else if (frame >= 2 && frame <= 9) {
      pose.spinAxeAngle = effRad - 0.72;
    } else {
      pose.spinAxeAngle = effRad - 0.95;
    }
  }
  const effectiveBase = DIRECTION_MAP[effectiveDir].baseSide;
  const effectiveFlip = effectiveDir === 'SW' || effectiveDir === 'NW';

  drawStandingBarbarian(fg, effectiveBase, 16 + dx, BASE_CY + dy, pose, effectiveFlip);

  if (whiteFlash) {
    fg.applyFlash(flashColor, flashMix);
  }

  fg.outline(b.outline);

  // ATTACK VFX (frames 4-5 prominent white greataxe swipe arc)
  if (state === 'attack') {
    if (frame === 4 || frame === 5) {
      drawMeleeSwipeArc(fx, dir, 16 + dx, BASE_CY + dy, frame, {
        radius: 12.8,
        maxHalfThick: 2.65,
        spread: 1.34,
        forwardShift: 2.3,
      });
    }
  }

  // PASSIVE VFX: Inhale coil (0) -> Expanding sonic roar shockwaves (1-4) -> Chest pound & erupting rage flames AFTER the shout (5-7)
  if (state === 'passive') {
    const cx = 16 + dx;
    const cy = BASE_CY - 2 + dy;
    if (frame === 0) {
      fx.ellipse(cx - 4.2, cy - 5, 1.5, 1.0, b.steamHi, true);
      fx.ellipse(cx + 4.2, cy - 5, 1.5, 1.0, b.steamHi, true);
    } else if (frame >= 1 && frame <= 4) {
      // Expanding sonic scream shockwave arcs radiating around the roaring head (no rage fire yet until after shout)
      const roarOriginX = cx + Math.cos(rad) * 2.2;
      const roarOriginY = cy - 6.8 + Math.sin(rad) * 1.4;
      const roarGold: ColorRGBA = [254, 240, 138, 225];
      const roarWhite: ColorRGBA = [255, 255, 255, 235];
      const waveBaseR = 4.6 + (frame - 1) * 1.85;
      const waveCount = frame >= 2 ? 2 : 1;
      for (let w = 0; w < waveCount; w++) {
        const r = Math.min(13.5, waveBaseR - w * 2.9);
        if (r < 3.5) continue;
        const arcCenter = base === 'N' || base === 'S' ? rad : rad;
        const span = 1.05;
        for (let i = 0; i <= 18; i++) {
          const u = i / 18;
          const a = arcCenter - span + u * span * 2;
          const px = roarOriginX + Math.cos(a) * r;
          const py = roarOriginY + Math.sin(a) * r * 0.85;
          if (px >= 0.8 && px <= 31.2 && py >= 0.8 && py <= 31.2) {
            const col = w === 0 && u > 0.25 && u < 0.75 ? roarWhite : w === 0 ? roarGold : b.rageSpark;
            fx.blend(px, py, col);
          }
        }
        // Mirror side sonic pulse for primal omnidirectional howl feel
        if (frame === 2 || frame === 3) {
          for (let i = 0; i <= 10; i++) {
            const u = i / 10;
            const a = arcCenter + Math.PI - 0.65 + u * 1.3;
            const px = roarOriginX + Math.cos(a) * (r * 0.88);
            const py = roarOriginY + Math.sin(a) * (r * 0.74);
            if (px >= 0.8 && px <= 31.2 && py >= 0.8 && py <= 31.2) {
              fx.blend(px, py, roarGold);
            }
          }
        }
      }
      fx.line(cx - 5.5, cy - 11.5, cx - 7.5, cy - 13.5, b.rageSpark);
      fx.line(cx + 5.5, cy - 11.5, cx + 7.5, cy - 13.5, b.rageSpark);
    } else {
      drawBarbarianRageFlames(bgAura, fx, cx, cy, frame);
      if (frame === 5) {
        fx.set(cx - 2, cy, b.rageSpark);
        fx.set(cx + 2, cy, b.rageSpark);
        fx.set(cx, cy - 1, b.rageSpark);
      }
      const steamRise = frame % 3;
      fx.ellipse(cx - 6, cy - 8 - steamRise, 1.8, 1.2, b.steamHi, true);
      fx.set(cx - 7, cy - 10 - steamRise, b.steamMid);
      fx.ellipse(cx + 6, cy - 7 - ((frame + 1) % 3), 1.8, 1.2, b.steamHi, true);
      fx.set(cx + 7, cy - 9 - ((frame + 1) % 3), b.steamMid);
    }
  }

  // SUPER VFX: 12-frame heavy directional slash smear & grounded dust kickup
  if (state === 'super' && pose.spinAxeAngle !== undefined) {
    const cx = 16 + dx;
    const cy = BASE_CY + 0.5 + dy;
    if (frame === 1) {
      const a0 = pose.spinAxeAngle;
      fx.set(cx + Math.cos(a0) * 11, cy + Math.sin(a0) * 4.2, [226, 232, 240, 175] as ColorRGBA);
      fx.set(cx + Math.cos(a0 - 0.28) * 10, cy + Math.sin(a0 - 0.28) * 3.8, [148, 163, 184, 140] as ColorRGBA);
      fx.set(8, GROUND_Y, b.dustMid);
      fx.set(24, GROUND_Y, b.dustMid);
    } else if (frame >= 2 && frame <= 9) {
      const sweepMap = [0, 0, 1.35, 1.95, 2.15, 2.25, 2.25, 2.15, 1.85, 1.35];
      drawHeavyAxeSpinSmear(bgAura, fx, cx, cy, pose.spinAxeAngle, sweepMap[frame], 0.36);
      if (frame === 2 || frame === 4 || frame === 6 || frame === 8) {
        fx.ellipse(8.5, GROUND_Y - 0.5, 2.0, 1.1, b.dustLit, true);
        fx.ellipse(23.5, GROUND_Y - 0.5, 2.0, 1.1, b.dustLit, true);
      }
    } else if (frame === 10) {
      drawHeavyAxeSpinSmear(bgAura, fx, cx, cy, pose.spinAxeAngle, 0.85, 0.34);
      fx.ellipse(7.5, GROUND_Y - 0.8, 2.4, 1.4, b.dustLit, true);
      fx.ellipse(24.5, GROUND_Y - 0.8, 2.4, 1.4, b.dustLit, true);
      fx.set(6, GROUND_Y - 2.5, b.dustMid);
      fx.set(26, GROUND_Y - 2.5, b.dustMid);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 16);
    fx.line(gx, gy, gx, gy + 2, b.surpriseGold);
    fx.set(gx, gy + 3, b.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, b.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, b.dustLit, true);
      fx.set(6, GROUND_Y - 3, b.dustMid);
      fx.set(26, GROUND_Y - 3, b.dustMid);
      fx.set(10, GROUND_Y + 1, b.dustMid);
      fx.set(22, GROUND_Y + 1, b.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, b.dustMid);
      fx.set(26, GROUND_Y - 2, b.dustMid);
    }
  }

  if (state === 'level_up') {
    const bcx = 16 + dx;
    const bcy = BASE_CY + dy;
    drawLevelUpGlow(bgAura, bcx, bcy - 1, levelUpGlow, 'gold');
    if (frame >= 2 && frame <= 4) {
      drawValorLightMotes(bgAura, fx, bcx, bcy - 2, bcx, bcy - 1, frame);
    }
    if (frame === 3 || frame === 4) {
      // Golden Valor shimmer surges through chest/shoulders + steam puffs off body
      const puffLift = frame === 4 ? 1.4 : 0.4;
      fx.blend(bcx - 3.6, bcy - 1.2, b.surpriseGold);
      fx.blend(bcx + 3.6, bcy - 1.2, b.surpriseGold);
      fx.ellipse(bcx - 6.2, bcy - 3.6 - puffLift, 1.7, 1.15, b.steamHi, true);
      fx.set(bcx - 7.3, bcy - 5.2 - puffLift, b.steamMid);
      fx.ellipse(bcx + 6.2, bcy - 3.2 - puffLift, 1.7, 1.15, b.steamHi, true);
      fx.set(bcx + 7.3, bcy - 4.8 - puffLift, b.steamMid);
      if (frame === 3) {
        fx.set(bcx, bcy - 1.0, [255, 251, 215, 240]);
      }
    }
    drawLevelUpSparkles(fx, bcx, bcy - 1.5, frame, 'gold');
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
