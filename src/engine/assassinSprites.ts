/**
 * Procedural 8-Directional Shadow Assassin Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec:
 * - Overall look: near-black charcoal-navy (#232842, NOT pure black) with crimson red accents
 * - Hood: compact chibi charcoal-navy (#232842) hood
 * - Hair: layered pointed silver-white hair locks peeking cleanly under the hood brow
 * - Lower Mask: crimson red mask with bright red upper edge, clearly separated from the scarf collar
 * - Scarf: flowy layered red fabric scarf drifting to one side with gentle shading & crisp seams
 * - Outfit: charcoal-navy tunic with wrap lapel & trousers, red belt with brown buckle, slim cuffed dark navy boots
 * - Props: two short silver daggers with a red glint on the cutting edge (flowing purple edge aura during Vanish invisibility)
 * - 10 Animations (8 frames each) sharing Knight's breathing, hopping leap, head-droop pendulum float, & drop mechanics
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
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

const ASSASSIN_PAL = {
  outline: hex('#161922'),
  // Near-black charcoal-navy fabric (#232842 base — NOT pure black, calibrated ramp for clear features)
  navyDark: hex('#1b1f35'),
  navyBase: hex('#232842'),
  navyLit: hex('#343d63'),
  navyHi: hex('#4e5a8c'),
  // Dark navy boots, forearm cuffs & dagger hilts
  gearDark: hex('#1a1f36'),
  gearMid: hex('#262e4f'),
  gearLit: hex('#434f7d'),
  // Brown buckle on red belt
  buckleLit: hex('#b57147'),
  buckleMid: hex('#8a4e2b'),
  buckleDark: hex('#4f2914'),
  // Red hood trim, lower mask, red belt & big flowing scarf
  redDeep: hex('#541118'),
  redDark: hex('#7f1d1d'),
  redMid: hex('#b91c1c'),
  redLit: hex('#dc2626'),
  redBright: hex('#ef4444'),
  redHi: hex('#f87171'),
  // Skin, keen eyes & silver-white hair locks
  skinLit: hex('#f0c8a8'),
  skinMid: hex('#cfa07d'),
  skinDark: hex('#9c6e50'),
  eyeWhite: hex('#f8fafc'),
  eyeDark: hex('#181c2b'),
  hairHi: hex('#ffffff'),
  hairLit: hex('#e2e8f0'),
  hairMid: hex('#cbd5e1'),
  hairDark: hex('#64748b'),
  // Two short silver daggers with red edge glint
  bladeEdge: hex('#f8fafc'),
  bladeLit: hex('#cbd5e1'),
  bladeMid: hex('#8896ab'),
  bladeDark: hex('#525e75'),
  daggerHilt: hex('#1d2238'),
  daggerPommel: hex('#cbd5e1'),
  daggerRedGlint: [239, 68, 68, 245] as ColorRGBA,
  daggerRedSpark: [254, 202, 202, 250] as ColorRGBA,
  // Vanish passive & Shadow Slash super VFX (dark blue smoke + dark purple shadow aura)
  smokeDeep: [15, 23, 58, 220] as ColorRGBA,
  smokeDark: [23, 37, 84, 210] as ColorRGBA,
  smokeMid: [30, 58, 138, 185] as ColorRGBA,
  smokeLit: [37, 99, 235, 145] as ColorRGBA,
  shimmerRim: [96, 165, 250, 175] as ColorRGBA,
  shimmerSoft: [59, 130, 246, 95] as ColorRGBA,
  blueGlintCore: [224, 242, 254, 255] as ColorRGBA,
  blueGlintEdge: [56, 189, 248, 250] as ColorRGBA,
  shadowPoolDeep: [12, 8, 24, 235] as ColorRGBA,
  purpleAuraDeep: [59, 7, 100, 220] as ColorRGBA,
  purpleAuraDark: [88, 28, 135, 195] as ColorRGBA,
  purpleAuraMid: [126, 34, 206, 170] as ColorRGBA,
  purpleAuraLit: [168, 85, 247, 155] as ColorRGBA,
  purpleSparkCore: [243, 232, 255, 250] as ColorRGBA,
  // Attack & Super slash swipes
  slashCrimson: [220, 38, 38, 235] as ColorRGBA,
  slashRedTrail: [153, 27, 27, 175] as ColorRGBA,
  slashWhite: [255, 255, 255, 245] as ColorRGBA,
  slashShadowEdge: [126, 34, 206, 215] as ColorRGBA,
  // Dark purple abstract slash & blade flame wisps
  slashVoidAbyss: [14, 6, 26, 250] as ColorRGBA,
  slashDarkPlum: [48, 14, 82, 240] as ColorRGBA,
  slashDarkViolet: [78, 22, 126, 235] as ColorRGBA,
  slashDeepAmethyst: [102, 30, 160, 220] as ColorRGBA,
  slashMidPurple: [126, 34, 206, 205] as ColorRGBA,
  slashVioletEdge: [147, 51, 234, 185] as ColorRGBA,
  slashRiftGlint: [180, 120, 240, 210] as ColorRGBA,
  slashSmoke: [36, 12, 60, 140] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
};

interface AssassinPoseOpts {
  crouch?: number;
  slouch?: boolean;
  divePose?: boolean;
  legL?: number;
  legR?: number;
  scarfSway?: number;
  scarfTrail?: number;
  attackFrame?: number;
  superPhase?: 'dissolve' | 'lunge' | 'slash' | 'recover';
  superFrame?: number;
  blueDaggerGlint?: boolean;
  flameBlades?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  hideDaggers?: boolean;
  coolPose?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  sitting?: boolean;
  sitLogY?: number;
  roastMarshmallow?: boolean;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

function drawAssassinDagger(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  len = 5.4,
  blueGlint = false,
  flameBlades = false
) {
  const a = ASSASSIN_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Silver pommel & compact wrapped hilt
  fg.set(hx - ux * 1.3, hy - uy * 1.3, a.daggerPommel);
  fg.set(hx - ux * 0.65, hy - uy * 0.65, a.daggerHilt);
  fg.set(hx, hy, a.daggerHilt);

  // Crisp steel crossguard
  fg.set(hx + ux * 0.8 + px * 0.9, hy + uy * 0.8 + py * 0.9, a.bladeLit);
  fg.set(hx + ux * 0.8, hy + uy * 0.8, a.bladeEdge);
  fg.set(hx + ux * 0.8 - px * 0.9, hy + uy * 0.8 - py * 0.9, a.bladeDark);

  const glintEdge = flameBlades
    ? a.slashMidPurple
    : blueGlint
    ? a.blueGlintEdge
    : a.daggerRedGlint;
  const glintCore = flameBlades
    ? a.slashRiftGlint
    : blueGlint
    ? a.blueGlintCore
    : a.daggerRedSpark;

  const steps = Math.max(10, Math.ceil(len * 4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const dist = 1.15 + t * len;
    const bx = hx + ux * dist;
    const by = hy + uy * dist;

    if (t < 0.78) {
      fg.set(bx - px * 0.5, by - py * 0.5, a.bladeDark);
      fg.set(bx, by, t < 0.35 ? a.bladeMid : a.bladeLit);
      fg.set(bx + px * 0.5, by + py * 0.5, a.bladeEdge);
    } else {
      fg.set(bx, by, a.bladeEdge);
    }

    // Crisp red (or blue or purple flame) edge glint along the cutting edge
    if (t >= 0.3 && t <= 0.86) {
      fg.set(bx + px * 0.64, by + py * 0.64, t >= 0.5 && t <= 0.72 ? glintCore : glintEdge);
    }
  }
  fg.set(hx + ux * (1.35 + len), hy + uy * (1.35 + len), glintCore);
}

/**
 * Renders dark purple flames with licking flickers and curling ethereal wisps
 * that wreathe only the Assassin's dagger blades during Vanish stealth.
 */
function drawDaggerPurpleFlameWisps(
  bgAura: ScaledPixelGrid | undefined,
  fx: ScaledPixelGrid | undefined,
  hx: number,
  hy: number,
  dirX: number,
  dirY: number,
  len = 5.3,
  frame = 0,
  seed = 0
): void {
  if (!bgAura && !fx) return;
  const a = ASSASSIN_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  const steps = Math.ceil(len * 3.6);
  for (let i = 2; i <= steps + 1; i++) {
    const u = i / steps;
    const dist = 1.15 + u * len;
    const bx = hx + ux * dist;
    const by = hy + uy * dist;

    // Flickering flame tongue dynamics
    const flick1 = Math.sin(u * 5.4 + frame * 1.7 + seed) * 0.75;
    const flick2 = Math.cos(u * 4.2 - frame * 1.5 + seed * 2.1) * 0.65;
    const flameSpan = (0.85 + 0.55 * Math.sin(u * Math.PI)) * (1.05 + 0.35 * flick1);

    for (const side of [-1, 1]) {
      const tongueOff = side * flameSpan + flick2 * 0.35;
      const fx0 = bx + px * tongueOff + flick1 * 0.28;
      const fy0 = by + py * tongueOff - Math.abs(flick1 * 0.45); // natural upward drift

      if (fx) {
        fx.blend(fx0, fy0, a.slashDeepAmethyst);
        if ((i + frame + (side > 0 ? 1 : 0)) % 3 === 0) {
          fx.blend(fx0, fy0 - 0.3, a.slashRiftGlint);
        }
      }
      if (bgAura) {
        bgAura.blend(fx0 + px * side * 0.55, fy0 - 0.35, a.slashDarkViolet);
        bgAura.blend(fx0 + px * side * 1.15, fy0 - 0.65, a.slashDarkPlum);
      }
    }
  }

  // Ethereal curling wisps detaching from blade tip & cutting edge
  const tipX = hx + ux * (len + 1.25);
  const tipY = hy + uy * (len + 1.25);

  const tipWispCount = 5;
  for (let w = 1; w <= tipWispCount; w++) {
    const wt = w / tipWispCount;
    const curl = Math.sin(frame * 1.1 + w * 0.85 + seed) * (0.45 + wt * 1.15);
    const wx = tipX + ux * (wt * 2.0) + px * curl;
    const wy = tipY - wt * 3.2 + uy * (wt * 0.75);
    const col = wt < 0.4 ? a.slashMidPurple : wt < 0.75 ? a.slashDarkViolet : a.slashSmoke;
    if (fx) fx.blend(wx, wy, col);
    if (bgAura && wt > 0.45) {
      bgAura.blend(wx + (curl > 0 ? 0.45 : -0.45), wy, a.slashDarkPlum);
    }
  }

  // Detached floating ember flecks above tip
  const fleckPhase = (frame + Math.round(seed * 3)) % 8;
  const fleckY = tipY - 2.6 - (fleckPhase % 4) * 0.55;
  const fleckX = tipX + Math.sin(frame * 1.25 + seed) * 1.15;
  if (fx) fx.set(fleckX, fleckY, a.slashRiftGlint);
  if (bgAura) bgAura.blend(fleckX + 0.45, fleckY + 0.35, a.slashDarkViolet);
}

/**
 * Compact chibi gloved hand matching Knight/Barbarian proportions
 */
function drawAssassinHand(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const a = ASSASSIN_PAL;
  const g = fg.grid;
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);
  const darkCol = shaded ? a.gearDark : a.navyDark;
  const midCol = shaded ? a.navyDark : a.gearMid;
  const hiCol = shaded ? a.navyLit : a.gearLit;
  const handScale = thickMode === 'grab' ? 1.72 : thickMode === 'dangle' ? 1.25 : 1.0;
  g.ellipse(hx0 + 0.15 * handScale, hy0 + 0.15 * handScale, 1.4 * handScale, 1.35 * handScale, darkCol);
  g.ellipse(hx0, hy0, 1.25 * handScale, 1.2 * handScale, midCol);
  g.set(hx0 - 0.35 * handScale, hy0 - 0.35 * handScale, hiCol);
}

function drawAssassinArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffset: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const a = ASSASSIN_PAL;
  const g = fg.grid;
  const elX = shX + (hx - shX) * 0.48 + elbowOffset * 0.55;
  const elY = shY + (hy - shY) * 0.48 + 0.45;

  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  // Match Knight & Barbarian arm thickness and shading ramp with crisp wrist cuff highlight
  const darkCol = shaded ? a.gearDark : a.navyDark;
  const midCol = shaded ? a.navyDark : a.navyBase;
  const litCol = shaded ? a.navyBase : a.navyLit;
  const cuffCol = shaded ? a.navyLit : a.gearLit;
  const scaleR = thickMode === 'grab' ? 1.82 : thickMode === 'dangle' ? 1.28 : 1.0;

  const drawSeg = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r0: number,
    r1: number,
    showCuff: boolean
  ) => {
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 0.95));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.38 : 0.25;
      g.ellipse(cx + shOff, cy + shOff, r + 0.12, r + 0.1, darkCol);
      g.ellipse(cx, cy, r, r, midCol);
      if (showCuff && t >= 0.65 && t <= 0.82) {
        g.ellipse(cx, cy, r * 0.92, r * 0.92, cuffCol);
      } else if (!shaded) {
        g.set(cx - 0.35 * scaleR, cy - 0.35 * scaleR, litCol);
      }
    }
  };

  drawSeg(sx0, sy0, ex0, ey0, 1.3, 1.2, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.2, 1.05, true);
  drawAssassinHand(fg, hx, hy, shaded, thickMode);
}

/**
 * Draws a clean, stepped-value curved scarf ribbon tail along a quadratic Bezier path
 * matching the reference sprite's crisp separated two-tail scarf silhouette.
 */
function drawScarfRibbonTail(
  fg: ScaledPixelGrid,
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  wStart: number,
  wMid: number,
  wEnd: number,
  shaded = false
) {
  const a = ASSASSIN_PAL;
  const g = fg.grid;
  const s = fg.scale;

  const chord = Math.hypot(p2x - p0x, p2y - p0y) + 4;
  const steps = Math.max(24, Math.ceil(chord * s * 2.0));

  const bodyCol = shaded ? a.redDark : a.redMid;
  const litCol = a.redLit;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const cx = mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x;
    const cy = mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y;

    const tx = 2 * mt * (p1x - p0x) + 2 * t * (p2x - p1x);
    const ty = 2 * mt * (p1y - p0y) + 2 * t * (p2y - p1y);
    const tMag = Math.hypot(tx, ty) || 1;
    // Outward normal
    const nx = -ty / tMag;
    const ny = tx / tMag;

    let halfW =
      t < 0.55
        ? wStart + (wMid - wStart) * (t / 0.55)
        : wMid + (wEnd - wMid) * ((t - 0.55) / 0.45);
    // Soft rounded cloth tip at very end
    if (t > 0.88) {
      halfW *= Math.max(0.35, 1 - (t - 0.88) / 0.14);
    }
    halfW *= 0.5;

    const pxCenter = cx * s;
    const pyCenter = cy * s;
    const rPx = halfW * s;

    // Clean, gentle cloth shading without harsh bottom-edge speckles
    g.ellipse(pxCenter, pyCenter, rPx, rPx, bodyCol);
    if (!shaded && t < 0.72) {
      const upSign = ny < 0 ? 1 : -1;
      g.ellipse(
        pxCenter + nx * upSign * rPx * 0.28,
        pyCenter + ny * upSign * rPx * 0.28 - 0.35,
        rPx * 0.5,
        rPx * 0.5,
        litCol
      );
    }
  }
}

/**
 * Draws the two separated flowing ribbon tails behind the shoulder/body, always drifting to one side.
 */
function drawFlowingScarfBack(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  sway: number,
  trail: number,
  flipLookX: boolean,
  dangling = false
) {
  const fSign = flipLookX ? -1 : 1;
  const dropSag = dangling ? 1.8 : 0;

  if (base === 'S') {
    // South view: two clean separated ribbon tails flowing to ONE side only (viewer-left)
    const reach = 7.6 + trail * 1.1;
    drawScarfRibbonTail(
      fg,
      bx - 2.6,
      cy + 0.3,
      bx - 5.2,
      cy + 1.8 + dropSag * 0.5 + sway * 0.3,
      bx - reach + 1.1,
      cy + 3.9 + dropSag + sway * 0.5,
      1.65,
      1.85,
      1.45,
      true
    );
    drawScarfRibbonTail(
      fg,
      bx - 2.6,
      cy - 0.5,
      bx - 5.8,
      cy - 1.2 + sway * 0.4,
      bx - reach - 0.4,
      cy + 0.5 + dropSag * 0.7 + sway * 0.75,
      1.75,
      2.05,
      1.55,
      false
    );
  } else if (base === 'SE') {
    const dir = -fSign;
    const reach = 8.0 + trail * 1.2;
    drawScarfRibbonTail(
      fg,
      bx + dir * 2.1,
      cy + 0.3,
      bx + dir * 4.8,
      cy + 1.8 + dropSag * 0.5 + sway * 0.3,
      bx + dir * (reach - 1.0),
      cy + 3.8 + dropSag + sway * 0.5,
      1.65,
      1.85,
      1.45,
      true
    );
    drawScarfRibbonTail(
      fg,
      bx + dir * 2.1,
      cy - 0.6,
      bx + dir * 5.6,
      cy - 1.3 + sway * 0.4,
      bx + dir * (reach + 0.4),
      cy + 0.3 + dropSag * 0.7 + sway * 0.75,
      1.75,
      2.05,
      1.55,
      false
    );
  } else if (base === 'E' || base === 'W') {
    const dir = base === 'E' ? -1 : 1;
    const reach = 8.4 + trail * 1.3;
    drawScarfRibbonTail(
      fg,
      bx + dir * 1.8,
      cy + 0.3,
      bx + dir * 4.9,
      cy + 1.8 + dropSag * 0.5 + sway * 0.3,
      bx + dir * (reach - 1.1),
      cy + 3.7 + dropSag + sway * 0.5,
      1.65,
      1.85,
      1.45,
      true
    );
    drawScarfRibbonTail(
      fg,
      bx + dir * 1.8,
      cy - 0.6,
      bx + dir * 5.8,
      cy - 1.3 + sway * 0.4,
      bx + dir * (reach + 0.5),
      cy + 0.2 + dropSag * 0.7 + sway * 0.75,
      1.8,
      2.1,
      1.6,
      false
    );
  }
}

/**
 * Draws a sculpted U-shaped scarf cowl wrap built seamlessly around the neck, chin & upper chest,
 * matching the reference sprite's body-hugging draped cowl, plus rear-view scarf tails.
 */
function drawScarfCowlBand(
  fg: ScaledPixelGrid,
  cx: number,
  neckY: number,
  halfSpan: number,
  dipY: number,
  thickness: number,
  shiftX = 0
) {
  const a = ASSASSIN_PAL;
  const g = fg.grid;
  const s = fg.scale;

  const steps = Math.max(24, Math.ceil(halfSpan * 2 * s * 1.6));
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1; // -1..+1 across chest width
    const px = cx + shiftX + u * halfSpan;
    // U-shaped drape: hugs high at shoulder edges (-0.4), dips softly down across chest (+dipY)
    const archCurve = (1 - u * u) * dipY - 0.35;
    const py = neckY + archCurve;
    const localHalfH = (thickness * (0.72 + 0.28 * (1 - u * u))) * 0.5;

    const gx = px * s;
    const gy = py * s;
    const rx = 0.65 * s;
    const ry = localHalfH * s;

    // Gentle 2-tone crimson cowl shading with a clean top seam separating it from the mask
    g.ellipse(gx, gy + 0.35, rx, ry, a.redDark);
    g.ellipse(gx, gy - 0.15, rx * 0.95, ry * 0.84, a.redMid);
    if (u > -0.45 && u < 0.65) {
      g.ellipse(gx, gy - 0.35, rx * 0.8, ry * 0.35, a.redLit);
    }
    // Crisp dark crimson top seam separating cowl cleanly from red lower-face mask
    if (Math.abs(u) < 0.78) {
      g.set(Math.round(gx), Math.round(gy - ry * 0.88), a.redDeep);
    }
  }
}

function drawFlowingScarfFrontAndOverBack(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  neckY: number,
  sway: number,
  trail: number,
  flipLookX: boolean,
  dangling = false
) {
  const fSign = flipLookX ? -1 : 1;
  const dropSag = dangling ? 1.8 : 0;

  if (base === 'S') {
    drawScarfCowlBand(fg, bx, neckY - 0.1, 4.4, 1.35, 2.5, 0);
  } else if (base === 'SE') {
    drawScarfCowlBand(fg, bx, neckY - 0.1, 4.1, 1.3, 2.45, 0.35 * fSign);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    drawScarfCowlBand(fg, bx, neckY - 0.1, 3.65, 1.25, 2.45, 0.4 * pDir);
  } else if (base === 'NE') {
    const dir = -fSign;
    drawScarfCowlBand(fg, bx, neckY - 0.15, 4.2, 0.9, 2.35, 0);
    const reach = 6.8 + trail * 1.1;
    drawScarfRibbonTail(
      fg,
      bx + dir * 0.7,
      neckY + 0.9,
      bx + dir * 3.4,
      neckY + 2.8 + dropSag * 0.5,
      bx + dir * (reach - 0.9),
      neckY + 5.1 + dropSag + sway * 0.4,
      1.65,
      1.85,
      1.45,
      true
    );
    drawScarfRibbonTail(
      fg,
      bx + dir * 0.5,
      neckY + 0.1,
      bx + dir * 4.2,
      neckY + 0.5 + sway * 0.35,
      bx + dir * (reach + 0.5),
      neckY + 2.4 + dropSag * 0.7 + sway * 0.6,
      1.75,
      2.05,
      1.55,
      false
    );
  } else {
    drawScarfCowlBand(fg, bx, neckY - 0.15, 4.4, 0.9, 2.4, 0);
    drawScarfRibbonTail(
      fg,
      bx - 1.1,
      neckY + 0.9,
      bx - 2.9 + sway * 0.4,
      neckY + 3.2 + dropSag * 0.5,
      bx - 4.7 + sway * 0.8 - trail * 0.4,
      neckY + 5.5 + dropSag,
      1.65,
      1.85,
      1.45,
      true
    );
    drawScarfRibbonTail(
      fg,
      bx - 1.3,
      neckY + 0.1,
      bx - 4.3 + sway * 0.5,
      neckY + 0.9,
      bx - 6.7 + sway * 0.9 - trail * 0.6,
      neckY + 2.8 + dropSag * 0.7,
      1.75,
      2.05,
      1.55,
      false
    );
  }
}

/**
 * Smooth, clean pointed silver-white hair locks (clearly separated above eyes)
 */
function drawSilverHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  lit = true
) {
  const a = ASSASSIN_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(6, Math.ceil(len * 1.6));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = halfWidthPx * (1 - t * 0.88);
    const cx = rootX + dx * t;
    const cy = rootY + dy * t;
    const wSteps = Math.max(1, Math.ceil(hw * 2.2));
    for (let j = -wSteps; j <= wSteps; j++) {
      const u = j / wSteps;
      const px = Math.round(cx + nx * u * hw);
      const py = Math.round(cy + ny * u * hw);
      const col =
        t < 0.22
          ? a.hairDark
          : Math.abs(u) < 0.42 && lit
          ? a.hairHi
          : lit
          ? a.hairLit
          : a.hairMid;
      g.set(px, py, col);
    }
  }
}

function drawAssassinHead(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hTilt: number,
  opts: AssassinPoseOpts,
  flipLookX: boolean
) {
  const a = ASSASSIN_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(hx);
  const hpy = fg.sy(hy + hTilt);
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  if (base === 'S') {
    // Structured charcoal-navy hood (less round, slightly angular crown)
    g.squircle(hpx, hpy - 2.8, 13.6, 10.4, a.navyDark, 2.8);
    g.squircle(hpx, hpy - 3.6, 12.6, 9.5, a.navyBase, 2.8);
    g.squircle(hpx - 1.2, hpy - 8.8, 9.3, 4.8, a.navyLit, 2.6);
    g.squircle(hpx - 1.8, hpy - 13.0, 5.5, 2.4, a.navyHi, 2.6);
    g.taperedJaw(hpx, hpy - 18.0, 2.4, 4.5, 4.2, a.navyLit);

    // Structured face opening & tapered crimson lower-face mask
    g.squircle(hpx, hpy + 1.0, 11.2, 8.6, a.navyBase, 2.9);
    g.taperedJaw(hpx, hpy - 4.0, 9.8, 5.2, 11.4, a.navyDark);
    g.taperedJaw(hpx, hpy - 3.6, 9.3, 4.8, 10.7, a.skinLit);
    g.rect(hpx - 8.4, hpy - 3.6, 16.8, 2.4, a.skinMid);

    // Sculpted layered silver-white hair locks neatly above the eyes
    drawSilverHairLock(g, hpx - 7.7, hpy - 7.7, hpx - 9.1, hpy - 2.1, 2.0, false);
    drawSilverHairLock(g, hpx - 3.8, hpy - 8.4, hpx - 5.0, hpy - 2.8, 2.25, true);
    drawSilverHairLock(g, hpx + 0.0, hpy - 8.6, hpx - 0.6, hpy - 2.5, 2.35, true);
    drawSilverHairLock(g, hpx + 3.8, hpy - 8.4, hpx + 4.9, hpy - 2.9, 2.15, true);
    drawSilverHairLock(g, hpx + 7.7, hpy - 7.7, hpx + 9.1, hpy - 2.1, 2.0, false);

    // Sharp, crisp eyes with brow shadow and bright white catchlights
    const eyeY = hpy + 0.6;
    const eyeH = surprised ? 4.5 : 3.5;
    g.line(hpx - 7.2, eyeY - 2.3, hpx - 2.4, eyeY - 2.3, a.skinDark);
    g.line(hpx + 2.4, eyeY - 2.3, hpx + 7.2, eyeY - 2.3, a.skinDark);
    g.rect(hpx - 7.2, eyeY - 1.2, 4.6, eyeH, a.eyeWhite);
    g.rect(hpx - 4.8, eyeY - 1.2, 2.4, eyeH, a.eyeDark);
    g.set(hpx - 4.8, eyeY - 1.2, a.eyeWhite);
    g.rect(hpx + 2.6, eyeY - 1.2, 4.6, eyeH, a.eyeWhite);
    g.rect(hpx + 2.6, eyeY - 1.2, 2.4, eyeH, a.eyeDark);
    g.set(hpx + 3.8, eyeY - 1.2, a.eyeWhite);

    // Tapered crimson red lower-face mask (V-shaped jaw instead of wide round chin)
    g.taperedJaw(hpx, hpy + 3.3, 9.1, 4.0, 6.2, a.redDeep);
    g.taperedJaw(hpx, hpy + 3.3, 8.5, 3.6, 5.7, a.redDark);
    g.taperedJaw(hpx, hpy + 3.3, 7.4, 3.0, 4.3, a.redMid);
    g.taperedJaw(hpx, hpy + 3.6, 5.7, 2.1, 2.7, a.redLit);
    g.line(hpx - 8.4, hpy + 3.3, hpx, hpy + 4.0, a.redBright);
    g.line(hpx, hpy + 4.0, hpx + 8.4, hpy + 3.3, a.redBright);
    g.line(hpx - 6.0, hpy + 3.3, hpx + 6.0, hpy + 3.3, a.redHi);
  } else if (base === 'SE') {
    g.squircle(hpx - 1.4 * fSign, hpy - 3.0, 13.4, 10.2, a.navyDark, 2.8);
    g.squircle(hpx - 1.1 * fSign, hpy - 3.7, 12.4, 9.3, a.navyBase, 2.8);
    g.squircle(hpx - 2.1 * fSign, hpy - 8.8, 8.9, 4.8, a.navyLit, 2.6);
    g.squircle(hpx - 5.0 * fSign, hpy - 13.0, 5.4, 2.4, a.navyHi, 2.6);
    fg.ellipse(hx - 4.0 * fSign, hy - 4.0 + hTilt, 1.8, 0.95, a.navyBase);
    fg.set(hx - 5.3 * fSign, hy - 3.8 + hTilt, a.navyLit);

    const fCx = hpx + 3.3 * fSign;
    g.squircle(fCx + 0.4 * fSign, hpy + 0.7, 9.3, 7.8, a.navyBase, 2.9);
    g.taperedJaw(fCx + 0.6 * fSign, hpy - 3.8, 8.4, 4.3, 10.9, a.navyDark);
    g.taperedJaw(fCx + 0.7 * fSign, hpy - 3.3, 7.8, 3.8, 10.2, a.skinLit);
    g.rect(fCx - 6.0 * fSign, hpy - 3.3, 13.2 * fSign, 2.4, a.skinMid);

    drawSilverHairLock(g, fCx - 4.8 * fSign, hpy - 7.7, fCx - 6.4 * fSign, hpy - 2.1, 1.8, false);
    drawSilverHairLock(g, fCx - 0.8 * fSign, hpy - 8.3, fCx - 1.4 * fSign, hpy - 2.6, 2.15, true);
    drawSilverHairLock(g, fCx + 2.9 * fSign, hpy - 8.1, fCx + 4.0 * fSign, hpy - 2.4, 2.0, true);
    drawSilverHairLock(g, fCx + 6.0 * fSign, hpy - 7.0, fCx + 7.4 * fSign, hpy - 2.1, 1.7, true);

    const eyeY = hpy + 0.6;
    const eyeH = surprised ? 4.5 : 3.5;
    const nearEyeX = fCx + 2.9 * fSign;
    const farEyeX = fCx - 3.7 * fSign;
    g.line(nearEyeX - 1.7, eyeY - 2.3, nearEyeX + 1.7, eyeY - 2.3, a.skinDark);
    g.line(farEyeX - 1.7, eyeY - 2.3, farEyeX + 1.7, eyeY - 2.3, a.skinDark);
    g.rect(nearEyeX - 1.7, eyeY - 1.2, 3.4, eyeH, a.eyeWhite);
    g.rect(nearEyeX - (flipLookX ? 1.7 : -0.4), eyeY - 1.2, 2.1, eyeH, a.eyeDark);
    g.set(nearEyeX - (flipLookX ? 1.0 : -0.5), eyeY - 1.2, a.eyeWhite);
    g.rect(farEyeX - 1.7, eyeY - 1.2, 3.4, eyeH, a.eyeWhite);
    g.rect(farEyeX - (flipLookX ? 1.7 : -0.4), eyeY - 1.2, 2.1, eyeH, a.eyeDark);
    g.set(farEyeX - (flipLookX ? 1.0 : -0.5), eyeY - 1.2, a.eyeWhite);

    g.taperedJaw(fCx + 0.8 * fSign, hpy + 3.3, 7.6, 3.3, 6.0, a.redDeep);
    g.taperedJaw(fCx + 1.0 * fSign, hpy + 3.3, 7.1, 2.9, 5.4, a.redDark);
    g.taperedJaw(fCx + 1.2 * fSign, hpy + 3.3, 6.1, 2.4, 4.1, a.redMid);
    g.taperedJaw(fCx + 1.3 * fSign, hpy + 3.6, 4.5, 1.7, 2.5, a.redLit);
    g.line(fCx - 5.5 * fSign, hpy + 3.3, fCx + 7.1 * fSign, hpy + 3.9, a.redBright);
    g.line(fCx - 3.3 * fSign, hpy + 3.1, fCx + 6.1 * fSign, hpy + 3.5, a.redHi);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    g.squircle(hpx - 1.8 * pDir, hpy - 3.0, 12.8, 10.0, a.navyDark, 2.8);
    g.squircle(hpx - 1.1 * pDir, hpy - 3.7, 11.9, 9.0, a.navyBase, 2.8);
    g.squircle(hpx - 2.3 * pDir, hpy - 8.8, 8.6, 4.5, a.navyLit, 2.6);
    g.squircle(hpx - 5.0 * pDir, hpy - 12.8, 5.0, 2.3, a.navyHi, 2.6);
    fg.ellipse(hx - 4.7 * pDir, hy - 3.3 + hTilt, 1.8, 1.05, a.navyBase);
    fg.set(hx - 6.0 * pDir, hy - 3.1 + hTilt, a.navyLit);

    const fCx = hpx + 6.0 * pDir;
    g.squircle(fCx - 1.1 * pDir, hpy + 0.6, 6.9, 7.4, a.navyBase, 2.9);
    g.taperedJaw(fCx - 1.1 * pDir, hpy - 3.7, 6.2, 3.2, 10.7, a.navyDark);
    g.taperedJaw(fCx - 1.1 * pDir, hpy - 3.3, 5.8, 2.9, 10.1, a.skinLit);

    drawSilverHairLock(g, fCx - 3.8 * pDir, hpy - 7.6, fCx - 4.4 * pDir, hpy - 2.0, 1.8, false);
    drawSilverHairLock(g, fCx - 0.4 * pDir, hpy - 7.7, fCx + 1.2 * pDir, hpy - 2.4, 2.0, true);
    drawSilverHairLock(g, fCx + 2.4 * pDir, hpy - 6.6, fCx + 4.5 * pDir, hpy - 2.1, 1.7, true);

    const eyeY = hpy + 0.6;
    const eyeX = fCx + 0.5 * pDir;
    g.line(eyeX - 1.7, eyeY - 2.3, eyeX + 1.7, eyeY - 2.3, a.skinDark);
    g.rect(eyeX - 1.7, eyeY - 1.2, 3.4, surprised ? 4.5 : 3.5, a.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? 0 : -1.7), eyeY - 1.2, 1.7, surprised ? 4.5 : 3.5, a.eyeDark);
    g.set(eyeX + (pDir > 0 ? 0 : -1.1), eyeY - 1.2, a.eyeWhite);

    g.taperedJaw(fCx - 0.2 * pDir, hpy + 3.3, 6.0, 2.6, 5.7, a.redDeep);
    g.taperedJaw(fCx + 0.1 * pDir, hpy + 3.3, 5.5, 2.3, 5.1, a.redDark);
    g.taperedJaw(fCx + 0.4 * pDir, hpy + 3.3, 4.5, 1.8, 3.8, a.redMid);
    g.taperedJaw(fCx + 0.7 * pDir, hpy + 3.5, 3.3, 1.3, 2.4, a.redLit);
    g.line(fCx - 4.3 * pDir, hpy + 3.3, fCx + 5.0 * pDir, hpy + 3.8, a.redBright);
    g.line(fCx - 2.1 * pDir, hpy + 3.0, fCx + 3.8 * pDir, hpy + 3.4, a.redHi);
  } else if (base === 'NE') {
    // 3/4 rear angle: continuous hood dome with prominent swept-back hood tail protrusion + tucked face peek
    const domCx = hpx - 0.8 * fSign;

    // 1. Main hood dome
    g.squircle(domCx, hpy - 3.0, 12.6, 9.9, a.navyDark, 2.75);
    g.squircle(domCx + 0.1 * fSign, hpy - 3.6, 11.7, 9.1, a.navyBase, 2.75);

    // Smooth arched crown sweeping cleanly into the backward-pointing hood tail
    for (let i = 0; i <= 16; i++) {
      const t = i / 16; // 0 = upper dome crest, 1 = crisp pointed hood tail tip sticking out behind skull
      const px = hpx + (-1.6 - 15.2 * t) * fSign;
      const py = hpy - 12.2 + 2.0 * Math.pow(t, 1.2);
      const rx = 6.4 * (1 - t) + 1.45 * t;
      const ry = 4.3 * Math.pow(1 - t, 0.9) + 1.05 * t;
      g.ellipse(px, py, rx, ry, a.navyDark);
    }
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const px = hpx + (-1.5 - 14.7 * t) * fSign;
      const py = hpy - 12.5 + 2.0 * Math.pow(t, 1.2);
      const rx = 5.9 * (1 - t) + 1.15 * t;
      const ry = 3.9 * Math.pow(1 - t, 0.9) + 0.85 * t;
      g.ellipse(px, py, rx, ry, a.navyBase);
    }

    // 2. Crisp 3-value ramp across dome, crown crest, and upper ridge of the back protrusion
    g.squircle(hpx - 1.8 * fSign, hpy - 7.3, 8.6, 4.6, a.navyLit, 2.55);
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const px = hpx + (-2.0 - 13.5 * t) * fSign;
      const py = hpy - 12.9 + 2.2 * Math.pow(t, 1.2);
      const rx = 4.8 * (1 - t) + 0.9 * t;
      const ry = 2.9 * Math.pow(1 - t, 0.9) + 0.65 * t;
      g.ellipse(px, py, rx, ry, a.navyLit);
    }
    g.squircle(hpx - 2.3 * fSign, hpy - 10.6, 4.8, 2.1, a.navyHi, 2.55);
    g.ellipse(hpx - 6.8 * fSign, hpy - 12.6, 3.4, 1.4, a.navyHi);
    g.ellipse(hpx - 12.6 * fSign, hpy - 11.8, 1.8, 0.8, a.navyHi);

    // Underside fold shadow clearly carving out the protruding hood tail from the back of the skull
    g.line(hpx - 14.2 * fSign, hpy - 9.0, hpx - 7.8 * fSign, hpy - 6.9, a.navyDark);
    g.line(hpx - 13.0 * fSign, hpy - 8.4, hpx - 7.0 * fSign, hpy - 6.3, a.navyDark);

    // Subtle hood brow curve flush over the temple
    g.ellipse(hpx + 7.5 * fSign, hpy - 6.8, 2.3, 1.9, a.navyBase);
    g.ellipse(hpx + 7.0 * fSign, hpy - 7.2, 1.8, 1.4, a.navyLit);

    // 3. Hood rim shadow cleanly framing the hood opening behind hair/cheek/mask
    g.line(hpx + 7.2 * fSign, hpy - 6.8, hpx + 8.6 * fSign, hpy - 1.8, a.navyDark);
    g.line(hpx + 8.6 * fSign, hpy - 1.8, hpx + 7.6 * fSign, hpy + 5.8, a.navyDark);

    // 4. Sculpted 3/4-rear cheek & tapered crimson mask sliver (tucked neatly along hood opening)
    for (let yOff = -5; yOff <= 6; yOff++) {
      const t = (yOff + 5) / 11; // 0 at temple, 1 at jaw/collar
      const outerX =
        yOff <= 0
          ? 10.7 + Math.sin(((yOff + 5) / 5) * Math.PI * 0.65) * 1.1
          : 11.8 - Math.pow(yOff / 6, 1.35) * 3.4;
      const innerX = yOff >= 5 ? 6.6 : 8.5 - t * 0.4;
      const xStart = Math.round(hpx + innerX * fSign);
      const xEnd = Math.round(hpx + outerX * fSign);
      const loX = Math.min(xStart, xEnd);
      const hiX = Math.max(xStart, xEnd);
      for (let px = loX; px <= hiX; px++) {
        const isEdge = (fSign > 0 && px >= hiX - 1) || (fSign < 0 && px <= loX + 1);
        if (yOff <= 2) {
          const col = yOff <= -3 ? a.skinDark : isEdge ? a.skinLit : a.skinMid;
          g.set(px, hpy + yOff, col);
        } else if (yOff === 3) {
          g.set(px, hpy + yOff, isEdge ? a.redBright : a.redMid);
        } else {
          const col = yOff >= 6 ? a.redDeep : isEdge ? a.redMid : a.redDark;
          g.set(px, hpy + yOff, col);
        }
      }
    }

    // 5. Crisp silver-white temple hair lock peeking cleanly under the hood brow
    drawSilverHairLock(
      g,
      hpx + 8.0 * fSign,
      hpy - 6.5,
      hpx + 11.2 * fSign,
      hpy - 1.9,
      1.35,
      true
    );
  } else {
    // N: back of structured charcoal-navy hood with prominent protruding hood point & draped fold
    g.squircle(hpx, hpy - 3.0, 13.6, 10.4, a.navyDark, 2.8);
    g.squircle(hpx, hpy - 4.0, 12.6, 9.5, a.navyBase, 2.8);
    g.squircle(hpx, hpy - 9.2, 9.3, 5.0, a.navyLit, 2.6);
    g.squircle(hpx, hpy - 13.2, 5.5, 2.4, a.navyHi, 2.6);

    // Prominent raised hood point rising cleanly above crown & flaring into skull
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const py = hpy - 18.6 + 5.8 * t;
      const hw = 1.4 + 4.8 * Math.pow(t, 1.25);
      g.ellipse(hpx, py, hw, 0.9, a.navyDark);
    }
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const py = hpy - 18.2 + 5.6 * t;
      const hw = 1.0 + 4.6 * Math.pow(t, 1.25);
      g.ellipse(hpx, py, hw, 0.85, a.navyBase);
    }
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      const py = hpy - 17.8 + 5.2 * t;
      const hw = 0.8 + 3.4 * Math.pow(t, 1.2);
      g.ellipse(hpx, py, hw, 0.8, a.navyLit);
    }
    g.ellipse(hpx, hpy - 14.0, 2.6, 1.8, a.navyHi);

    // 3D draped hood tail fold down center-back of skull with crisp dark crease shadows
    g.taperedJaw(hpx, hpy - 12.0, 5.4, 1.2, 10.2, a.navyDark);
    g.taperedJaw(hpx, hpy - 12.0, 4.2, 0.9, 9.4, a.navyBase);
    g.taperedJaw(hpx, hpy - 12.0, 2.9, 0.7, 8.0, a.navyLit);
    g.taperedJaw(hpx, hpy - 12.0, 1.7, 0.5, 4.6, a.navyHi);

    fg.line(hx - 4.0, hy + 2.6 + hTilt, hx + 4.0, hy + 2.6 + hTilt, a.navyDark);
    fg.line(hx - 2.8, hy + 2.2 + hTilt, hx + 2.8, hy + 2.2 + hTilt, a.navyLit);
  }
}

/**
 * Explicitly assigns viewer-left and viewer-right arms/daggers so arms NEVER cross into an X.
 */
interface DualDaggerPose {
  vlHx: number;
  vlHy: number;
  vlDx: number;
  vlDy: number;
  vlBehind: boolean;
  vrHx: number;
  vrHy: number;
  vrDx: number;
  vrDy: number;
  vrBehind: boolean;
}

function getAssassinCrouchedReadyPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  flipLookX: boolean
): DualDaggerPose {
  const fSign = flipLookX ? -1 : 1;
  if (base === 'S') {
    return {
      vlHx: bx - 4.9,
      vlHy: cy + 1.5,
      vlDx: -0.78,
      vlDy: 0.62,
      vlBehind: false,
      vrHx: bx + 4.9,
      vrHy: cy + 1.5,
      vrDx: 0.78,
      vrDy: 0.62,
      vrBehind: false,
    };
  }
  if (base === 'SE') {
    if (!flipLookX) {
      return {
        vlHx: bx - 4.2,
        vlHy: cy + 1.6,
        vlDx: -0.72,
        vlDy: 0.69,
        vlBehind: false,
        vrHx: bx + 4.4,
        vrHy: cy + 1.2,
        vrDx: 0.86,
        vrDy: 0.5,
        vrBehind: false,
      };
    }
    return {
      vlHx: bx - 4.4,
      vlHy: cy + 1.2,
      vlDx: -0.86,
      vlDy: 0.5,
      vlBehind: false,
      vrHx: bx + 4.2,
      vrHy: cy + 1.6,
      vrDx: 0.72,
      vrDy: 0.69,
      vrBehind: false,
    };
  }
  if (base === 'E') {
    return {
      vlHx: bx - 2.9,
      vlHy: cy + 1.8,
      vlDx: -0.78,
      vlDy: 0.62,
      vlBehind: true,
      vrHx: bx + 3.6,
      vrHy: cy + 1.1,
      vrDx: 0.94,
      vrDy: -0.34,
      vrBehind: false,
    };
  }
  if (base === 'W') {
    return {
      vlHx: bx - 3.6,
      vlHy: cy + 1.1,
      vlDx: -0.94,
      vlDy: -0.34,
      vlBehind: false,
      vrHx: bx + 2.9,
      vrHy: cy + 1.8,
      vrDx: 0.78,
      vrDy: 0.62,
      vrBehind: true,
    };
  }
  if (base === 'NE') {
    return {
      vlHx: bx - 4.4,
      vlHy: cy + 1.3,
      vlDx: -0.82,
      vlDy: fSign > 0 ? 0.55 : -0.45,
      vlBehind: fSign < 0,
      vrHx: bx + 4.4,
      vrHy: cy + 1.3,
      vrDx: 0.82,
      vrDy: fSign > 0 ? -0.45 : 0.55,
      vrBehind: fSign > 0,
    };
  }
  return {
    vlHx: bx - 4.9,
    vlHy: cy + 1.2,
    vlDx: -0.82,
    vlDy: -0.57,
    vlBehind: true,
    vrHx: bx + 4.9,
    vrHy: cy + 1.2,
    vrDx: 0.82,
    vrDy: -0.57,
    vrBehind: true,
  };
}

function getAssassinAttackPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  frame: number,
  flipLookX: boolean
): DualDaggerPose {
  const ready = getAssassinCrouchedReadyPose(base, bx, cy, flipLookX);
  const fSign = flipLookX ? -1 : 1;

  if (base === 'S') {
    switch (frame) {
      case 0:
        return {
          ...ready,
          vlHx: bx - 5.8,
          vlHy: cy - 4.0,
          vlDx: -0.68,
          vlDy: -0.73,
          vrHx: bx + 5.2,
          vrHy: cy + 2.1,
          vrDx: 0.85,
          vrDy: 0.52,
        };
      case 1:
        return {
          ...ready,
          vlHx: bx - 1.6,
          vlHy: cy + 3.4,
          vlDx: 0.25,
          vlDy: 0.97,
          vrHx: bx + 5.3,
          vrHy: cy + 1.8,
          vrDx: 0.82,
          vrDy: 0.57,
        };
      case 2:
        return {
          ...ready,
          vlHx: bx + 3.2,
          vlHy: cy + 3.1,
          vlDx: 0.88,
          vlDy: 0.48,
          vrHx: bx + 5.6,
          vrHy: cy - 2.0,
          vrDx: 0.72,
          vrDy: -0.69,
        };
      case 3:
        return {
          ...ready,
          vlHx: bx - 5.2,
          vlHy: cy + 2.1,
          vlDx: -0.85,
          vlDy: 0.52,
          vrHx: bx + 5.8,
          vrHy: cy - 4.0,
          vrDx: 0.68,
          vrDy: -0.73,
        };
      case 4:
        return {
          ...ready,
          vlHx: bx - 5.3,
          vlHy: cy + 1.8,
          vlDx: -0.82,
          vlDy: 0.57,
          vrHx: bx + 1.6,
          vrHy: cy + 3.4,
          vrDx: -0.25,
          vrDy: 0.97,
        };
      case 5:
        return {
          ...ready,
          vlHx: bx - 5.2,
          vlHy: cy + 1.5,
          vlDx: -0.8,
          vlDy: 0.6,
          vrHx: bx - 3.2,
          vrHy: cy + 3.1,
          vrDx: -0.88,
          vrDy: 0.48,
        };
      case 6:
        return {
          ...ready,
          vlHx: bx - 4.6,
          vlHy: cy + 1.9,
          vrHx: bx + 2.6,
          vrHy: cy + 2.2,
          vrDx: 0.45,
          vrDy: 0.89,
        };
      default:
        return ready;
    }
  }

  if (base === 'SE') {
    switch (frame) {
      case 0:
        return {
          ...ready,
          vlHx: bx - 4.8 * fSign,
          vlHy: cy - 4.0,
          vlDx: -0.64 * fSign,
          vlDy: -0.77,
          vrHx: bx + 4.4 * fSign,
          vrHy: cy + 1.9,
          vrDx: 0.84 * fSign,
          vrDy: 0.54,
        };
      case 1:
        return {
          ...ready,
          vlHx: bx + 2.8 * fSign,
          vlHy: cy + 2.8,
          vlDx: 0.58 * fSign,
          vlDy: 0.81,
          vrHx: bx + 3.6 * fSign,
          vrHy: cy + 2.0,
          vrDx: 0.78 * fSign,
          vrDy: 0.62,
        };
      case 2:
        return {
          ...ready,
          vlHx: bx + 5.2 * fSign,
          vlHy: cy + 1.2,
          vlDx: 0.95 * fSign,
          vlDy: 0.31,
          vrHx: bx + 3.6 * fSign,
          vrHy: cy - 3.6,
          vrDx: 0.45 * fSign,
          vrDy: -0.89,
        };
      case 3:
        return {
          ...ready,
          vlHx: bx - 4.4 * fSign,
          vlHy: cy + 1.8,
          vlDx: -0.78 * fSign,
          vlDy: 0.62,
          vrHx: bx + 2.0 * fSign,
          vrHy: cy - 4.8,
          vrDx: 0.16 * fSign,
          vrDy: -0.99,
        };
      case 4:
        return {
          ...ready,
          vlHx: bx - 4.3 * fSign,
          vlHy: cy + 1.5,
          vlDx: -0.76 * fSign,
          vlDy: 0.65,
          vrHx: bx + 5.6 * fSign,
          vrHy: cy + 1.4,
          vrDx: 0.91 * fSign,
          vrDy: 0.42,
        };
      case 5:
        return {
          ...ready,
          vlHx: bx - 4.2 * fSign,
          vlHy: cy + 1.5,
          vlDx: -0.74 * fSign,
          vlDy: 0.67,
          vrHx: bx + 3.4 * fSign,
          vrHy: cy + 3.8,
          vrDx: 0.38 * fSign,
          vrDy: 0.92,
        };
      case 6:
        return {
          ...ready,
          vlHx: bx - 3.8 * fSign,
          vlHy: cy + 1.5,
          vrHx: bx + 4.3 * fSign,
          vrHy: cy + 2.2,
          vrDx: 0.72 * fSign,
          vrDy: 0.69,
        };
      default:
        return ready;
    }
  }

  if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const setFront = (hx: number, hy: number, dx: number, dy: number, behind = false) =>
      base === 'E'
        ? { vrHx: hx, vrHy: hy, vrDx: dx, vrDy: dy, vrBehind: behind }
        : { vlHx: hx, vlHy: hy, vlDx: dx, vlDy: dy, vlBehind: behind };
    const setBack = (hx: number, hy: number, dx: number, dy: number, behind = true) =>
      base === 'E'
        ? { vlHx: hx, vlHy: hy, vlDx: dx, vlDy: dy, vlBehind: behind }
        : { vrHx: hx, vrHy: hy, vrDx: dx, vrDy: dy, vrBehind: behind };

    switch (frame) {
      case 0:
        return {
          ...ready,
          ...setFront(bx - 2.3 * pDir, cy - 4.4, -0.45 * pDir, -0.89, false),
          ...setBack(bx + 1.4 * pDir, cy + 2.2, 0.74 * pDir, 0.67, true),
        };
      case 1:
        return {
          ...ready,
          ...setFront(bx + 5.2 * pDir, cy + 0.5, 0.96 * pDir, 0.28, false),
          ...setBack(bx - 2.8 * pDir, cy + 1.8, -0.78 * pDir, 0.62, true),
        };
      case 2:
        return {
          ...ready,
          ...setFront(bx + 4.3 * pDir, cy + 3.6, 0.56 * pDir, 0.83, false),
          ...setBack(bx - 1.2 * pDir, cy - 4.2, -0.25 * pDir, -0.97, true),
        };
      case 3:
        return {
          ...ready,
          ...setFront(bx - 2.2 * pDir, cy + 2.2, -0.65 * pDir, 0.76, false),
          ...setBack(bx + 1.0 * pDir, cy - 4.8, 0.18 * pDir, -0.98, false),
        };
      case 4:
        return {
          ...ready,
          ...setFront(bx - 2.8 * pDir, cy + 1.8, -0.78 * pDir, 0.62, false),
          ...setBack(bx + 5.6 * pDir, cy - 0.8, 0.98 * pDir, -0.18, false),
        };
      case 5:
        return {
          ...ready,
          ...setFront(bx - 2.5 * pDir, cy + 1.6, -0.74 * pDir, 0.67, false),
          ...setBack(bx + 4.7 * pDir, cy + 2.9, 0.72 * pDir, 0.69, false),
        };
      case 6:
        return {
          ...ready,
          ...setFront(bx + 2.2 * pDir, cy + 1.5, 0.88 * pDir, -0.1, false),
          ...setBack(bx + 1.6 * pDir, cy + 2.0, 0.6 * pDir, 0.8, true),
        };
      default:
        return ready;
    }
  }

  if (base === 'NE') {
    switch (frame) {
      case 0:
        return {
          ...ready,
          vlHx: bx - 5.5 * fSign,
          vlHy: cy - 3.6,
          vlDx: -0.68 * fSign,
          vlDy: -0.73,
          vlBehind: fSign < 0,
        };
      case 1:
        return {
          ...ready,
          vlHx: bx + 5.2 * fSign,
          vlHy: cy - 2.8,
          vlDx: 0.86 * fSign,
          vlDy: -0.51,
          vlBehind: false,
        };
      case 2:
        return {
          ...ready,
          vlHx: bx + 5.8 * fSign,
          vlHy: cy + 1.2,
          vlDx: 0.94 * fSign,
          vlDy: 0.34,
          vlBehind: false,
          vrHx: bx + 5.0 * fSign,
          vrHy: cy - 3.6,
          vrDx: 0.55 * fSign,
          vrDy: -0.84,
          vrBehind: true,
        };
      case 3:
        return {
          ...ready,
          vrHx: bx + 5.5 * fSign,
          vrHy: cy - 4.2,
          vrDx: 0.52 * fSign,
          vrDy: -0.85,
          vrBehind: true,
        };
      case 4:
        return {
          ...ready,
          vrHx: bx + 5.6 * fSign,
          vrHy: cy - 1.6,
          vrDx: 0.92 * fSign,
          vrDy: -0.39,
          vrBehind: false,
        };
      case 5:
        return {
          ...ready,
          vrHx: bx - 4.6 * fSign,
          vrHy: cy - 2.6,
          vrDx: -0.72 * fSign,
          vrDy: -0.69,
          vrBehind: true,
        };
      case 6:
        return {
          ...ready,
          vlHx: ready.vlHx + fSign * 0.7,
          vrHx: ready.vrHx + fSign * 0.7,
        };
      default:
        return ready;
    }
  }

  // N (facing straight away — keep blade swings visible outside/above the hood)
  switch (frame) {
    case 0:
      return {
        ...ready,
        vlHx: bx - 5.8,
        vlHy: cy + 1.4,
        vlDx: -0.84,
        vlDy: -0.54,
        vlBehind: true,
      };
    case 1:
      return {
        ...ready,
        vlHx: bx - 5.6,
        vlHy: cy - 4.2,
        vlDx: -0.42,
        vlDy: -0.91,
        vlBehind: true,
      };
    case 2:
      return {
        ...ready,
        vlHx: bx + 2.4,
        vlHy: cy - 5.6,
        vlDx: 0.64,
        vlDy: -0.77,
        vlBehind: true,
        vrHx: bx + 5.5,
        vrHy: cy + 0.6,
        vrDx: 0.82,
        vrDy: -0.57,
        vrBehind: true,
      };
    case 3:
      return {
        ...ready,
        vrHx: bx + 5.8,
        vrHy: cy + 1.4,
        vrDx: 0.84,
        vrDy: -0.54,
        vrBehind: true,
      };
    case 4:
      return {
        ...ready,
        vrHx: bx + 5.6,
        vrHy: cy - 4.2,
        vrDx: 0.42,
        vrDy: -0.91,
        vrBehind: true,
      };
    case 5:
      return {
        ...ready,
        vrHx: bx - 2.4,
        vrHy: cy - 5.6,
        vrDx: -0.64,
        vrDy: -0.77,
        vrBehind: true,
      };
    case 6:
      return {
        ...ready,
        vlHx: bx - 5.2,
        vrHx: bx + 5.2,
      };
    default:
      return ready;
  }
}

function getAssassinSuperLungePose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  frame: number,
  flipLookX: boolean
): DualDaggerPose {
  const fSign = flipLookX ? -1 : 1;
  const fwdX =
    base === 'S' || base === 'N'
      ? 0
      : base === 'W'
      ? -1
      : base === 'E'
      ? 1
      : fSign;

  if (frame >= 1 && frame <= 4) {
    // Tucked front-flip dive into the ground shadow with twin daggers swept smoothly along the torso
    return {
      vlHx: bx - 3.4 + fwdX * 0.5,
      vlHy: cy + 0.9,
      vlDx: -0.5 + fwdX * 0.2,
      vlDy: 0.85,
      vlBehind: base === 'N',
      vrHx: bx + 3.4 + fwdX * 0.5,
      vrHy: cy + 0.9,
      vrDx: 0.5 + fwdX * 0.2,
      vrDy: 0.85,
      vrBehind: base === 'N',
    };
  }
  if (frame === 5) {
    // Resurface burst: springing out of shadow with twin daggers flared back ready for backflip slash
    return {
      vlHx: bx - 4.4,
      vlHy: cy - 0.5,
      vlDx: -0.92,
      vlDy: -0.38,
      vlBehind: base === 'N' || base === 'E',
      vrHx: bx + 4.4,
      vrHy: cy - 0.5,
      vrDx: 0.92,
      vrDy: -0.38,
      vrBehind: base === 'N' || base === 'W',
    };
  }
  if (frame === 6) {
    // First diagonal slash: lead dagger whips diagonally across target while off-hand cocks high for the cross
    return {
      vlHx: bx + fwdX * 4.5 + (fwdX === 0 ? -2.8 : 0),
      vlHy: cy - 1.2,
      vlDx: fwdX !== 0 ? fwdX * 0.92 : -0.82,
      vlDy: 0.72,
      vlBehind: base === 'N',
      vrHx: bx - fwdX * 2.2 + 2.8,
      vrHy: cy - 2.4,
      vrDx: -0.45,
      vrDy: -0.85,
      vrBehind: base === 'N',
    };
  }
  if (frame === 7) {
    // Second diagonal slash forming the X: off-hand dagger carves the counter-diagonal across the target
    return {
      vlHx: bx - fwdX * 2.0 - 2.4,
      vlHy: cy + 1.8,
      vlDx: -0.55,
      vlDy: 0.82,
      vlBehind: base === 'N',
      vrHx: bx + fwdX * 4.8 + (fwdX === 0 ? 2.8 : 0),
      vrHy: cy + 0.6,
      vrDx: fwdX !== 0 ? fwdX * 0.95 : 0.84,
      vrDy: -0.68,
      vrBehind: base === 'N',
    };
  }
  if (frame === 8) {
    // Kick-back flip separation with twin daggers flared symmetrically after completing the X
    return {
      vlHx: bx - 3.8 + fwdX * 1.1,
      vlHy: cy + 0.6,
      vlDx: -0.78,
      vlDy: 0.48,
      vlBehind: base === 'N',
      vrHx: bx + 3.8 + fwdX * 1.1,
      vrHy: cy - 0.6,
      vrDx: 0.82,
      vrDy: -0.48,
      vrBehind: base === 'N',
    };
  }
  return getAssassinCrouchedReadyPose(base, bx, cy, flipLookX);
}

function drawStandingAssassin(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: AssassinPoseOpts,
  flipLookX = false,
  bgAura?: ScaledPixelGrid,
  fx?: ScaledPixelGrid,
  frame = 0
) {
  const a = ASSASSIN_PAL;
  const fSign = flipLookX ? -1 : 1;
  const crouch = opts.crouch ?? 1.0;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const scarfSway = opts.scarfSway ?? 0;
  const scarfTrail = opts.scarfTrail ?? 0;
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
  const headDrop = drooping ? 2 : grab ? 1 : opts.divePose ? 1.5 : opts.slouch ? 1.05 : 0;
  const slouchLeanX = opts.slouch || opts.divePose
    ? base === 'E'
      ? 0.65
      : base === 'W'
      ? -0.65
      : base === 'SE' || base === 'NE'
      ? 0.5 * fSign
      : 0
    : 0;
  const bx = cx + hangDx + bodySway;

  const torsoY = cy + crouch * 0.5 + squashOffset;
  const legTopY = torsoY + (opts.divePose ? 1.6 : 2.3);

  // 1. BILLOWING FLOWY SCARF CLOTH BEHIND
  drawFlowingScarfBack(
    fg,
    base,
    bx,
    torsoY - 1.0 + headDrop * 0.65,
    scarfSway,
    scarfTrail,
    flipLookX,
    Boolean(opts.dangling)
  );

  // 2. SLIM CHARCOAL-NAVY TROUSERS & CUFFED DARK NAVY BOOTS (or seated campfire log + leaning twin daggers)
  const drawLeaningTwinDaggers = (logY: number) => {
    const isWest = base === 'W' || (flipLookX && (base === 'SE' || base === 'NE'));
    const priSide = isWest ? 1 : -1;
    // Dagger 1 leaning against primary side of log
    drawAssassinDagger(fg, bx + priSide * 5.7, logY - 3.6, -priSide * 0.24, 1, 5.4, false);
    // Dagger 2 leaning against opposite side of log
    drawAssassinDagger(fg, bx - priSide * 5.6, logY - 3.2, priSide * 0.28, 1, 5.2, false);
  };

  if (opts.sitting) {
    const logY = opts.sitLogY ?? 23.8;
    const isNorth = base === 'N' || base === 'NE';
    if (isNorth) {
      fg.rect(bx - 3, logY + 0.9, 2, 1.8, a.gearDark);
      fg.rect(bx + 2, logY + 0.9, 2, 1.8, a.gearDark);
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningTwinDaggers(logY);
    } else {
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningTwinDaggers(logY);
      const fwdX = base === 'E' ? 1.4 : base === 'W' ? -1.4 : base === 'SE' ? 0.65 * fSign : 0;
      if (base === 'S') {
        fg.rect(bx - 3.1, logY - 0.7, 2.0, 1.8, a.navyLit);
        fg.rect(bx - 3.1, logY + 0.9, 2.0, 0.7, a.gearLit);
        fg.rect(bx - 3.1, logY + 1.5, 2.0, 1.4, a.gearMid);

        fg.rect(bx + 1.3, logY - 0.7, 2.0, 1.8, a.navyBase);
        fg.rect(bx + 1.3, logY + 0.9, 2.0, 0.7, a.gearLit);
        fg.rect(bx + 1.3, logY + 1.5, 2.0, 1.4, a.gearDark);
      } else if (base === 'SE') {
        const farX = flipLookX ? bx + 1.1 : bx - 3.1;
        const nearX = flipLookX ? bx - 2.7 : bx + 0.7;
        fg.rect(farX + fwdX * 0.5, logY - 0.7, 2.0, 1.8, a.navyDark);
        fg.rect(farX + fwdX * 0.5, logY + 1.0, 2.0, 1.8, a.gearDark);

        fg.rect(nearX + fwdX, logY - 0.6, 2.0, 1.8, a.navyLit);
        fg.rect(nearX + fwdX, logY + 1.0, 2.0, 0.7, a.gearLit);
        fg.rect(nearX + fwdX, logY + 1.6, 2.0, 1.3, a.gearMid);
      } else {
        const backX = base === 'W' ? bx + 0.4 : bx - 2.4;
        const frontX = base === 'W' ? bx - 1.9 : bx - 0.1;
        fg.rect(backX + fwdX * 0.6, logY - 0.7, 2.0, 1.8, a.navyDark);
        fg.rect(backX + fwdX * 0.6, logY + 1.0, 2.0, 1.8, a.gearDark);

        fg.rect(frontX + fwdX, logY - 0.6, 2.0, 1.8, a.navyLit);
        fg.rect(frontX + fwdX, logY + 1.0, 2.0, 0.7, a.gearLit);
        fg.rect(frontX + fwdX, logY + 1.6, 2.0, 1.3, a.gearMid);
        fg.set(frontX + fwdX + (base === 'W' ? -0.6 : 1.8), logY + 2.5, a.gearLit);
      }
    }
  } else if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, a.navyLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, a.gearLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, a.gearDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2.3, a.navyBase);
      fg.rect(bx + 2 + legSwing, cy + legEnd - 0.6, 2, 0.7, a.gearLit);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.3, a.gearDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2.3, a.navyDark);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.3, a.gearDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, a.navyLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, a.gearLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, a.gearMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2.3, a.navyDark);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.3, a.gearDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2.3, a.navyLit);
      fg.rect(bx + 1 + legSwing, cy + legEnd - 0.6, 2, 0.7, a.gearLit);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.3, a.gearMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, legTopY, 2, 1.8, a.navyLit);
    fg.rect(bx - 3.5, legTopY + 1.3, 2, 0.6, a.gearLit);
    fg.rect(bx - 3.5, legTopY + 1.8, 2, 1.2, a.gearMid);

    fg.rect(bx + 1.8, legTopY, 2, 1.8, a.navyBase);
    fg.rect(bx + 1.8, legTopY + 1.3, 2, 0.6, a.gearLit);
    fg.rect(bx + 1.8, legTopY + 1.8, 2, 1.2, a.gearDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legL));
    const rFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legR));
    fg.rect(bx - 3, legTopY, 2, Math.max(1.5, lFootY - legTopY - 0.9), a.navyLit);
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, a.gearLit);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, a.gearMid);

    fg.rect(bx + 2, legTopY, 2, Math.max(1.5, rFootY - legTopY - 0.9), a.navyBase);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, a.gearLit);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, a.gearDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, legTopY, 2, 2.0, a.navyDark);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, a.gearDark);
    fg.rect(lx, legTopY, 2, 2.0, a.navyLit);
    fg.rect(lx, legTopY + 1.2, 2, 0.6, a.gearLit);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, a.gearMid);
    fg.set(lx - 0.6, legTopY + 2.5, a.gearLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, legTopY, 2, 2.0, a.navyDark);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, a.gearDark);
    fg.rect(rx, legTopY, 2, 2.0, a.navyLit);
    fg.rect(rx, legTopY + 1.2, 2, 0.6, a.gearLit);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, a.gearMid);
    fg.set(rx + 1.6, legTopY + 2.5, a.gearLit);
  }

  const daggerPose: DualDaggerPose =
    opts.attackFrame !== undefined
      ? getAssassinAttackPose(base, bx, torsoY, opts.attackFrame, flipLookX)
      : opts.superFrame !== undefined
      ? getAssassinSuperLungePose(base, bx, torsoY, opts.superFrame, flipLookX)
      : opts.coolPose
      ? base === 'S'
        ? {
            vlHx: bx - 5.2,
            vlHy: torsoY - 1.2,
            vlDx: -0.92,
            vlDy: -0.4,
            vlBehind: false,
            vrHx: bx + 4.8,
            vrHy: torsoY + 1.6,
            vrDx: 0.72,
            vrDy: 0.7,
            vrBehind: false,
          }
        : base === 'SE'
        ? {
            vlHx: bx - 4.4 * fSign,
            vlHy: torsoY - 1.2,
            vlDx: -0.9 * fSign,
            vlDy: -0.45,
            vlBehind: false,
            vrHx: bx + 4.4 * fSign,
            vrHy: torsoY + 1.4,
            vrDx: 0.75 * fSign,
            vrDy: 0.65,
            vrBehind: false,
          }
        : base === 'E'
        ? {
            vlHx: bx + 3.4,
            vlHy: torsoY - 1.0,
            vlDx: 0.85,
            vlDy: -0.52,
            vlBehind: false,
            vrHx: bx - 3.6,
            vrHy: torsoY + 1.8,
            vrDx: -0.78,
            vrDy: 0.62,
            vrBehind: true,
          }
        : base === 'W'
        ? {
            vlHx: bx - 3.4,
            vlHy: torsoY - 1.0,
            vlDx: -0.85,
            vlDy: -0.52,
            vlBehind: false,
            vrHx: bx + 3.6,
            vrHy: torsoY + 1.8,
            vrDx: 0.78,
            vrDy: 0.62,
            vrBehind: true,
          }
        : {
            vlHx: bx - 4.8,
            vlHy: torsoY - 0.8,
            vlDx: -0.88,
            vlDy: -0.45,
            vlBehind: true,
            vrHx: bx + 4.8,
            vrHy: torsoY + 1.2,
            vrDx: 0.82,
            vrDy: 0.56,
            vrBehind: true,
          }
      : getAssassinCrouchedReadyPose(base, bx, torsoY, flipLookX);

  const shVlX =
    base === 'S' || base === 'N'
      ? bx - 3.6
      : base === 'E'
      ? bx - 0.5
      : base === 'W'
      ? bx - 0.5
      : bx - 3.2;
  const shVrX =
    base === 'S' || base === 'N'
      ? bx + 3.6
      : base === 'E'
      ? bx + 0.5
      : base === 'W'
      ? bx + 0.5
      : bx + 3.2;
  const shY = torsoY - 1.0;

  // 3. BACK-LAYER DAGGERS & ARMS
  if (!grab && !opts.armsUp && !opts.hideDaggers && !opts.sitting) {
    if (daggerPose.vlBehind) {
      drawAssassinArm(fg, shVlX, shY, daggerPose.vlHx, daggerPose.vlHy, -0.5, true);
      drawAssassinDagger(
        fg,
        daggerPose.vlHx,
        daggerPose.vlHy,
        daggerPose.vlDx,
        daggerPose.vlDy,
        5.3,
        Boolean(opts.blueDaggerGlint),
        Boolean(opts.flameBlades)
      );
      if (opts.flameBlades) {
        drawDaggerPurpleFlameWisps(
          bgAura,
          fx,
          daggerPose.vlHx,
          daggerPose.vlHy,
          daggerPose.vlDx,
          daggerPose.vlDy,
          5.3,
          frame,
          0
        );
      }
    }
    if (daggerPose.vrBehind) {
      drawAssassinArm(fg, shVrX, shY, daggerPose.vrHx, daggerPose.vrHy, 0.5, true);
      drawAssassinDagger(
        fg,
        daggerPose.vrHx,
        daggerPose.vrHy,
        daggerPose.vrDx,
        daggerPose.vrDy,
        5.3,
        Boolean(opts.blueDaggerGlint),
        Boolean(opts.flameBlades)
      );
      if (opts.flameBlades) {
        drawDaggerPurpleFlameWisps(
          bgAura,
          fx,
          daggerPose.vrHx,
          daggerPose.vrHy,
          daggerPose.vrDx,
          daggerPose.vrDy,
          5.3,
          frame,
          2.7
        );
      }
    }
  }

  // 4. CHARCOAL-NAVY TUNIC (#232842) WITH WRAP LAPEL & RED BELT WITH BROWN BUCKLE
  const torsoH = opts.squash ? 2.6 : opts.stretch ? 3.3 : 3.0;
  if (base === 'S' || base === 'N') {
    const torsoW = opts.squash ? 5.1 : 4.5;
    fg.ellipse(bx, torsoY + 0.5, torsoW, torsoH + 0.2, a.navyDark);
    fg.ellipse(bx, torsoY + 0.1, torsoW - 0.3, torsoH - 0.1, a.navyBase);
    fg.ellipse(bx - 0.5, torsoY - 0.6, torsoW - 1.4, torsoH - 1.2, a.navyLit);
    if (base === 'S') {
      // Crisp ninja wrap lapel edge for feature clarity
      fg.line(bx - 1.8, torsoY - 1.6, bx + 1.2, torsoY + 0.9, a.navyDark);
      fg.line(bx - 1.4, torsoY - 1.8, bx + 1.4, torsoY + 0.7, a.navyHi);
    }
    // Slim red belt with crisp brown buckle
    fg.rect(bx - 4.0, torsoY + 1.4, 8.0, 0.85, a.redMid);
    fg.line(bx - 3.7, torsoY + 1.4, bx + 3.7, torsoY + 1.4, a.redLit);
    if (base === 'S') {
      fg.rect(bx - 0.95, torsoY + 1.3, 1.9, 1.05, a.buckleDark);
      fg.rect(bx - 0.65, torsoY + 1.45, 1.3, 0.75, a.buckleLit);
      fg.set(bx, torsoY + 1.8, a.gearDark);
    }
  } else if (base === 'SE' || base === 'NE') {
    const faceSign = fSign;
    fg.ellipse(bx, torsoY + 0.5, 4.2, torsoH + 0.2, a.navyDark);
    fg.ellipse(bx + 0.3 * faceSign, torsoY + 0.1, 3.9, torsoH - 0.1, a.navyBase);
    fg.ellipse(bx - 0.2 * faceSign, torsoY - 0.6, 2.8, 1.7, a.navyLit);
    if (base === 'SE') {
      fg.line(bx - 1.2 * faceSign, torsoY - 1.6, bx + 1.6 * faceSign, torsoY + 0.8, a.navyHi);
    }
    fg.rect(bx - 3.6, torsoY + 1.4, 7.2, 0.85, a.redMid);
    fg.line(bx - 3.3, torsoY + 1.4, bx + 3.3, torsoY + 1.4, a.redLit);
    if (base === 'SE') {
      const bkX = bx + 1.2 * faceSign;
      fg.rect(bkX - 0.8, torsoY + 1.3, 1.6, 1.05, a.buckleDark);
      fg.rect(bkX - 0.55, torsoY + 1.45, 1.1, 0.75, a.buckleLit);
      fg.set(bkX + 0.05, torsoY + 1.8, a.gearDark);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    fg.ellipse(bx, torsoY + 0.5, 3.6, torsoH + 0.2, a.navyDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.1, 3.3, torsoH - 0.1, a.navyBase);
    fg.ellipse(bx + 0.2 * pDir, torsoY - 0.6, 2.4, 1.7, a.navyLit);
    fg.line(bx - 0.5 * pDir, torsoY - 1.5, bx + 1.4 * pDir, torsoY + 0.7, a.navyHi);
    fg.rect(bx - 3.2, torsoY + 1.4, 6.4, 0.85, a.redMid);
    fg.line(bx - 2.9, torsoY + 1.4, bx + 2.9, torsoY + 1.4, a.redLit);
    const bkX = bx + 1.9 * pDir;
    fg.rect(bkX - 0.5, torsoY + 1.3, 1.2, 1.0, a.buckleDark);
    fg.rect(bkX - 0.35, torsoY + 1.45, 0.9, 0.7, a.buckleLit);
  }

  // 5. COMPACT KNIGHT-PROPORTIONED HEAD + SILVER HAIR + RED MASK + CHARCOAL-NAVY HOOD
  const headY = torsoY - 5.7 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping || opts.divePose ? 1 : 0;
  drawAssassinHead(fg, base, bx + slouchLeanX, headY, hTilt, opts, flipLookX);

  // 6. BIG FLOWING RED SCARF COLLAR
  drawFlowingScarfFrontAndOverBack(
    fg,
    base,
    bx + slouchLeanX * 0.75,
    torsoY - 2.0 + stretchOffset + headDrop * 0.85,
    scarfSway,
    scarfTrail,
    flipLookX,
    Boolean(opts.dangling)
  );

  // 7. CURSOR-GRABBED ARM & PENDULUM FREE ARM (or calm resting arms / marshmallow stick when sitting on log)
  if (opts.sitting) {
    const react = opts.sitReaction ?? 'calm';
    if (react === 'frightened') {
      if (base === 'S') {
        drawSeatedFrightenedArm(fg, shVlX, shY, bx - 5.2, torsoY - 5.8, a.navyLit, a.skinLit, a.gearDark, frame, -1);
        drawSeatedFrightenedArm(fg, shVrX, shY, bx + 5.2, torsoY - 5.8, a.navyLit, a.skinLit, a.gearDark, frame, 1);
      } else if (base === 'SE') {
        drawSeatedFrightenedArm(fg, bx + 3.2 * fSign, shY, bx + 4.8 * fSign, torsoY - 5.6, a.navyDark, a.skinMid, a.gearDark, frame, fSign);
        drawSeatedFrightenedArm(fg, bx - 3.2 * fSign, shY, bx - 5.2 * fSign, torsoY - 6.0, a.navyLit, a.skinLit, a.gearDark, frame, -fSign as -1 | 1);
      } else if (base === 'E') {
        drawSeatedFrightenedArm(fg, bx - 0.1, shY, bx + 4.4, torsoY - 6.4, a.navyLit, a.skinLit, a.gearDark, frame, 1);
      } else if (base === 'W') {
        drawSeatedFrightenedArm(fg, bx + 0.1, shY, bx - 4.4, torsoY - 6.4, a.navyLit, a.skinLit, a.gearDark, frame, -1);
      }
    } else if (react === 'wave') {
      if (base === 'S') {
        drawSeatedRestArm(fg, shVlX, shY, bx - 2.4, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
        drawSeatedWaveArm(fg, shVrX, shY, bx + 5.2, torsoY - 5.6, a.navyLit, a.skinLit, a.gearDark, frame);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx + 3.2 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.0, a.navyDark, a.skinMid, a.gearDark);
        drawSeatedWaveArm(fg, bx - 3.2 * fSign, shY, bx - 5.4 * fSign, torsoY - 5.8, a.navyLit, a.skinLit, a.gearDark, frame);
      } else if (base === 'E') {
        drawSeatedWaveArm(fg, bx - 0.1, shY, bx + 4.0, torsoY - 6.0, a.navyLit, a.skinLit, a.gearDark, frame);
      } else if (base === 'W') {
        drawSeatedWaveArm(fg, bx + 0.1, shY, bx - 4.0, torsoY - 6.0, a.navyLit, a.skinLit, a.gearDark, frame);
      }
    } else if (opts.roastMarshmallow) {
      if (base === 'S') {
        drawSeatedRestArm(fg, shVlX, shY, bx - 2.4, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
        const rhX = bx + 2.4;
        const rhY = torsoY + 2.2;
        drawSeatedRestArm(fg, shVrX, shY, rhX, rhY, a.navyLit, a.skinLit, a.gearDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, -0.18, 0.98, 6.2, frame);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx - 3.2 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
        const fhX = bx + 4.1 * fSign;
        const fhY = torsoY + 0.9;
        drawSeatedRestArm(fg, bx + 3.2 * fSign, shY, fhX, fhY, a.navyLit, a.skinLit, a.gearDark);
        drawRoastingMarshmallowStick(fg, fhX, fhY, 0.88 * fSign, 0.48, 8.0, frame);
      } else if (base === 'E') {
        const rhX = bx + 3.6;
        const rhY = torsoY + 1.0;
        drawSeatedRestArm(fg, bx - 0.1, shY, rhX, rhY, a.navyLit, a.skinLit, a.gearDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, 0.96, -0.22, 8.4, frame);
      } else if (base === 'W') {
        const lhX = bx - 3.6;
        const lhY = torsoY + 1.0;
        drawSeatedRestArm(fg, bx + 0.1, shY, lhX, lhY, a.navyLit, a.skinLit, a.gearDark);
        drawRoastingMarshmallowStick(fg, lhX, lhY, -0.96, -0.22, 8.4, frame);
      }
    } else if (base === 'S') {
      drawSeatedRestArm(fg, shVlX, shY, bx - 2.4, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
      drawSeatedRestArm(fg, shVrX, shY, bx + 2.4, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
    } else if (base === 'SE') {
      drawSeatedRestArm(fg, bx - 3.2 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
      drawSeatedRestArm(fg, bx + 3.2 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.0, a.navyDark, a.skinMid, a.gearDark);
    } else if (base === 'E') {
      drawSeatedRestArm(fg, bx - 0.1, shY, bx + 2.2, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
    } else if (base === 'W') {
      drawSeatedRestArm(fg, bx + 0.1, shY, bx - 2.2, torsoY + 2.2, a.navyLit, a.skinLit, a.gearDark);
    }
  } else if (grab) {
    const handY = Math.max(1, cy - 15);
    const handX =
      base === 'E'
        ? cx - 1
        : base === 'W'
        ? cx + 1
        : leftOnViewerLeft
        ? cx + hangDx - 4.5
        : cx + hangDx + 4.5;
    const grabShoulderX =
      base === 'E' ? bx - 0.5 : base === 'W' ? bx + 0.5 : leftOnViewerLeft ? bx - 3.5 : bx + 3.5;
    drawAssassinArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    const offShX =
      base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.5 : bx - 3.5;
    const offHandX = offShX + legSwing + (base === 'E' ? 1.0 : base === 'W' ? -1.0 : leftOnViewerLeft ? 0.5 : -0.5);
    const offHandY = cy + 2.5;
    drawAssassinArm(fg, offShX, shY, offHandX, offHandY, 0.3, false, 'dangle');
    drawAssassinDagger(fg, offHandX, offHandY, base === 'W' ? -0.25 : 0.25, 1, 5.0, false);
  } else if (opts.hideDaggers) {
    drawAssassinArm(fg, shVlX, shY, bx - 4.9, torsoY - 5.4, -0.5, base === 'E');
    drawAssassinArm(fg, shVrX, shY, bx + 4.9, torsoY - 5.4, 0.5, base === 'W');
  } else if (opts.armsUp) {
    drawAssassinArm(fg, bx - 3.5, shY, bx - 5.1, torsoY - 6.5, -0.5, false);
    drawAssassinArm(fg, bx + 3.5, shY, bx + 5.1, torsoY - 6.5, 0.5, false);
    drawAssassinDagger(fg, bx - 5.1, torsoY - 6.5, -0.6, -0.8, 4.8, false);
    drawAssassinDagger(fg, bx + 5.1, torsoY - 6.5, 0.6, -0.8, 4.8, false);
  } else {
    if (!daggerPose.vlBehind) {
      const vlShaded = base === 'SE' && flipLookX;
      drawAssassinArm(fg, shVlX, shY, daggerPose.vlHx, daggerPose.vlHy, -0.5, vlShaded);
      drawAssassinDagger(
        fg,
        daggerPose.vlHx,
        daggerPose.vlHy,
        daggerPose.vlDx,
        daggerPose.vlDy,
        5.4,
        Boolean(opts.blueDaggerGlint),
        Boolean(opts.flameBlades)
      );
      if (opts.flameBlades) {
        drawDaggerPurpleFlameWisps(
          bgAura,
          fx,
          daggerPose.vlHx,
          daggerPose.vlHy,
          daggerPose.vlDx,
          daggerPose.vlDy,
          5.4,
          frame,
          0
        );
      }
    }
    if (!daggerPose.vrBehind) {
      const vrShaded = base === 'SE' && !flipLookX;
      drawAssassinArm(fg, shVrX, shY, daggerPose.vrHx, daggerPose.vrHy, 0.5, vrShaded);
      drawAssassinDagger(
        fg,
        daggerPose.vrHx,
        daggerPose.vrHy,
        daggerPose.vrDx,
        daggerPose.vrDy,
        5.4,
        Boolean(opts.blueDaggerGlint),
        Boolean(opts.flameBlades)
      );
      if (opts.flameBlades) {
        drawDaggerPurpleFlameWisps(
          bgAura,
          fx,
          daggerPose.vrHx,
          daggerPose.vrHy,
          daggerPose.vrDx,
          daggerPose.vrDy,
          5.4,
          frame,
          2.7
        );
      }
    }
  }
}

function rotatePixelGridNearest(
  grid: PixelGrid,
  pivotPxX: number,
  pivotPxY: number,
  angleRad: number
) {
  if (Math.abs(angleRad) < 0.001) return;
  const w = grid.w;
  const h = grid.h;
  const src = new Uint8ClampedArray(grid.data);
  grid.data.fill(0);
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  for (let dy = 0; dy < h; dy++) {
    const ry = dy - pivotPxY;
    for (let dx = 0; dx < w; dx++) {
      const rx = dx - pivotPxX;
      const sx = Math.round(pivotPxX + rx * cos + ry * sin);
      const sy = Math.round(pivotPxY - rx * sin + ry * cos);
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
        const si = (sy * w + sx) * 4;
        if (src[si + 3] > 0) {
          const di = (dy * w + dx) * 4;
          grid.data[di] = src[si];
          grid.data[di + 1] = src[si + 1];
          grid.data[di + 2] = src[si + 2];
          grid.data[di + 3] = src[si + 3];
        }
      }
    }
  }
}

function drawNinjaCloudPuff(
  grid: ScaledPixelGrid,
  cx: number,
  cy: number,
  radius: number,
  alphaScale: number,
  variant: 0 | 1 | 2 = 0
) {
  const scaleA = (c: ColorRGBA, mult = 1.0): ColorRGBA => [
    c[0],
    c[1],
    c[2],
    Math.max(8, Math.min(255, Math.round(c[3] * alphaScale * mult))),
  ];

  // Crisp black-accented purple ink smoke puffs for Shadow Slash super
  const rimCol: ColorRGBA = [14, 10, 24, 210];
  const shadowCol: ColorRGBA = [59, 7, 100, 195];
  const midCol: ColorRGBA = [126, 34, 206, 205];
  const hiCol: ColorRGBA = [168, 85, 247, 215];

  const r = radius;
  const lobes =
    variant === 0
      ? [
          { ox: -0.56 * r, oy: 0.14 * r, lr: 0.62 * r },
          { ox: 0.56 * r, oy: 0.12 * r, lr: 0.58 * r },
          { ox: -0.14 * r, oy: -0.34 * r, lr: 0.7 * r },
          { ox: 0.24 * r, oy: -0.18 * r, lr: 0.54 * r },
          { ox: 0, oy: 0.06 * r, lr: 0.76 * r },
        ]
      : variant === 1
      ? [
          { ox: -0.5 * r, oy: 0.06 * r, lr: 0.58 * r },
          { ox: 0.52 * r, oy: 0.16 * r, lr: 0.54 * r },
          { ox: 0.08 * r, oy: -0.32 * r, lr: 0.68 * r },
          { ox: 0, oy: 0.1 * r, lr: 0.72 * r },
        ]
      : [
          { ox: -0.44 * r, oy: -0.12 * r, lr: 0.56 * r },
          { ox: 0.44 * r, oy: 0.08 * r, lr: 0.62 * r },
          { ox: 0, oy: 0.14 * r, lr: 0.7 * r },
        ];

  for (const lb of lobes) {
    grid.ellipse(cx + lb.ox, cy + lb.oy + 0.15 * r, lb.lr * 1.05, lb.lr * 0.96, scaleA(rimCol, 0.85), true);
  }
  for (const lb of lobes) {
    grid.ellipse(cx + lb.ox, cy + lb.oy + 0.05 * r, lb.lr * 0.96, lb.lr * 0.9, scaleA(shadowCol), true);
  }
  for (const lb of lobes) {
    grid.ellipse(cx + lb.ox, cy + lb.oy - 0.1 * r, lb.lr * 0.86, lb.lr * 0.8, scaleA(midCol), true);
  }
  grid.ellipse(cx - 0.16 * r, cy - 0.36 * r, 0.42 * r, 0.32 * r, scaleA(hiCol), true);
  grid.ellipse(cx + 0.26 * r, cy - 0.22 * r, 0.26 * r, 0.2 * r, scaleA(hiCol, 0.85), true);
}

function drawShadowNinjaClouds(
  bg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  cx: number,
  groundY: number,
  intensity: number,
  frame: number,
  expandFrac = 0.5
) {
  const a = ASSASSIN_PAL;
  const f = frame % 12;

  // Slim shadow entry/exit ripple (kept subtle so ninja clouds stay airy and never thick)
  if (intensity >= 0.45) {
    const poolRx = 4.6 + intensity * 3.0;
    const poolRy = 1.0 + intensity * 0.45;
    bg.ellipse(cx, groundY + 0.15, poolRx, poolRy, [a.purpleAuraDeep[0], a.purpleAuraDeep[1], a.purpleAuraDeep[2], 125], true);
  }

  // Light, well-spaced shinobi cloud puffs popping outward around ground level
  const cloudSpecs: Array<{
    ox: number;
    oy: number;
    r: number;
    driftX: number;
    lift: number;
    front: boolean;
    variant: 0 | 1 | 2;
  }> = [
    { ox: -4.2, oy: -0.9, r: 1.55, driftX: -2.5, lift: 1.2, front: false, variant: 0 },
    { ox: 4.3, oy: -0.8, r: 1.5, driftX: 2.5, lift: 1.1, front: false, variant: 1 },
    { ox: -2.0, oy: -1.5, r: 1.7, driftX: -1.3, lift: 1.9, front: true, variant: 1 },
    { ox: 2.1, oy: -1.4, r: 1.65, driftX: 1.3, lift: 1.8, front: true, variant: 0 },
    { ox: -5.4, oy: -2.1, r: 1.05, driftX: -2.8, lift: 2.4, front: false, variant: 2 },
    { ox: 5.5, oy: -2.0, r: 1.0, driftX: 2.8, lift: 2.3, front: false, variant: 2 },
  ];

  for (let i = 0; i < cloudSpecs.length; i++) {
    const sp = cloudSpecs[i];
    const layer = sp.front ? fx : bg;
    const sizeScale = 0.72 + intensity * 0.34;
    const px = cx + sp.ox * (0.72 + expandFrac * 0.44) + sp.driftX * expandFrac;
    const py =
      groundY +
      sp.oy -
      sp.lift * expandFrac -
      Math.sin(f * 0.7 + i * 1.4) * 0.2;
    const alphaScale = Math.min(0.84, 0.28 + intensity * 0.56);
    drawNinjaCloudPuff(layer, px, py, sp.r * sizeScale, alphaScale, sp.variant);
  }

  // Tiny detached purple & black ink droplets popping outward
  if (intensity >= 0.35) {
    const beadAlpha = Math.round(190 * Math.min(0.88, intensity));
    const beadCol: ColorRGBA = [147, 51, 234, beadAlpha];
    const inkRim: ColorRGBA = [12, 8, 20, beadAlpha];
    const spread = 5.8 + expandFrac * 3.4;
    fx.ellipse(cx - spread, groundY - 2.9 - expandFrac * 1.4, 0.62, 0.62, inkRim, true);
    fx.ellipse(cx - spread, groundY - 2.9 - expandFrac * 1.4, 0.38, 0.38, beadCol, true);
    fx.ellipse(cx + spread, groundY - 2.7 - expandFrac * 1.3, 0.58, 0.58, inkRim, true);
    fx.ellipse(cx + spread, groundY - 2.7 - expandFrac * 1.3, 0.35, 0.35, beadCol, true);
  }
}

function drawDaggerEdgeGlintStar(
  fx: ScaledPixelGrid,
  vx: number,
  vy: number,
  colCore: ColorRGBA,
  colEdge: ColorRGBA
) {
  fx.line(vx - 1.8, vy, vx + 1.8, vy, colEdge);
  fx.line(vx, vy - 1.8, vx, vy + 1.8, colEdge);
  fx.set(vx, vy, colCore);
  fx.set(vx - 0.7, vy - 0.7, colCore);
  fx.set(vx + 0.7, vy + 0.7, colCore);
}

export function drawAssassinDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  sitOpts?: CampSitOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const a = ASSASSIN_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgAura = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);

  // Calibrated to exact Knight & Barbarian ground/center baselines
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
  let bodyAlphaScale = 1.0;
  let shadowDissolveTint = 0;
  let clipGroundY: number | null = null;
  let bodyRotateDeg = 0;
  const pose: AssassinPoseOpts = {
    crouch: 1.05,
  };

  if (state === 'idle') {
    // Matches Knight's smooth 8-frame breathing bob with crouched poise + flowing scarf sway
    const bobMap = [0, 0, -0.5, -1, -1, -0.5, 0, 0];
    const scarfMap = [-0.9, -0.5, 0.2, 0.8, 1.0, 0.5, -0.2, -0.7];
    offY = bobMap[frame];
    pose.crouch = 1.15 + (frame === 3 || frame === 4 ? -0.15 : 0);
    pose.scarfSway = scarfMap[frame];
    pose.scarfTrail = 0.35;
  } else if (state === 'move') {
    // Matches Knight's 8-frame hopping leap across hexes with billowing red scarf
    const scarfMap = [-0.6, 0.4, 1.0, 1.2, 0.5, -0.4, -0.8, -0.5];
    pose.scarfSway = scarfMap[frame];
    pose.scarfTrail = 1.75;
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
    pose.scarfTrail = 1.1;
    pose.scarfSway = frame % 2 === 0 ? 0.6 : -0.6;
    if (frame === 0) {
      offX = -1.0;
      offY = 0.4;
    } else if (frame === 1 || frame === 2) {
      offX = 2.2;
      offY = 0.2;
    } else if (frame === 3) {
      offX = 0.8;
      offY = -0.2;
    } else if (frame === 4 || frame === 5) {
      offX = 2.6;
      offY = 0.2;
    } else if (frame === 6) {
      offX = 1.2;
    }
  } else if (state === 'hit') {
    pose.scarfSway = -0.8;
    if (frame === 0) {
      offX = -1.0;
      offY = -0.5;
    } else if (frame === 1 || frame === 2) {
      offX = -2.2;
      offY = -1.0;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.2;
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
    } else if (frame === 5) {
      offX = -1.0;
    } else if (frame === 6) {
      offX = -0.4;
    }
  } else if (state === 'passive') {
    // Vanish: slouched crouched stealth stance, enters a steady semi-transparent invisible state
    // with dark purple flame wisps wreathing only the twin dagger blades (no body edge aura)
    const slouchedBreathe = [0, 0, -0.15, -0.25, -0.25, -0.15, 0, 0];
    const smoothScarf = [-0.45, -0.25, 0.05, 0.3, 0.4, 0.2, -0.1, -0.35];
    pose.crouch = 1.95;
    pose.squash = true;
    pose.slouch = true;
    pose.scarfSway = smoothScarf[frame];
    pose.scarfTrail = 0.45;
    pose.blueDaggerGlint = false;
    pose.flameBlades = true;
    const alphaPattern = [0.76, 0.60, 0.48, 0.44, 0.44, 0.44, 0.46, 0.50];
    bodyAlphaScale = alphaPattern[frame];
    shadowAlpha = Math.round(84 * (bodyAlphaScale * 0.7 + 0.3));
    offY = 0.55 + slouchedBreathe[frame];
  } else if (state === 'super') {
    // 12-frame Shadow Slash:
    // Frames 0-4: Front-flip dive head-first into his shadow + light ninja smoke poofs
    // Frame 5: Resurface leap out of shadow
    // Frames 6-9: Backflip while slashing the enemy with crimson crescent arcs
    // Frames 10-11: Clean ninja landing & crouch recovery
    const flipSign = dir === 'W' || dir === 'SW' || dir === 'NW' || dir === 'N' ? -1 : 1;
    pose.superFrame = frame;
    pose.flameBlades = frame <= 10;
    pose.scarfTrail = 1.05;
    pose.scarfSway = Math.sin(frame * 1.1);
    if (frame === 0) {
      pose.superPhase = 'dissolve';
      pose.crouch = 1.75;
      pose.squash = true;
      pose.slouch = true;
      offY = 0.85;
      bodyRotateDeg = 0;
      bodyAlphaScale = 0.96;
      shadowDissolveTint = 0.08;
      shadowRx = 7.0;
      shadowAlpha = 125;
    } else if (frame === 1) {
      // Spring up & pitch forward into front-flip dive
      pose.superPhase = 'dissolve';
      pose.divePose = true;
      pose.crouch = 1.75;
      pose.squash = true;
      offX = 0.9;
      offY = -2.2;
      bodyRotateDeg = 72 * flipSign;
      bodyAlphaScale = 0.94;
      shadowDissolveTint = 0.14;
      shadowRx = 5.6;
      shadowAlpha = 100;
    } else if (frame === 2) {
      // Inverted mid-flip diving head-first into shadow pool
      pose.superPhase = 'dissolve';
      pose.divePose = true;
      pose.crouch = 1.8;
      pose.squash = true;
      offX = 1.6;
      offY = 1.8;
      bodyRotateDeg = 142 * flipSign;
      clipGroundY = GROUND_Y + 0.4;
      bodyAlphaScale = 0.82;
      shadowDissolveTint = 0.34;
      shadowRx = 8.2;
      shadowAlpha = 175;
    } else if (frame === 3) {
      // Head/torso submerged in shadow, legs & boots plunging down
      pose.superPhase = 'dissolve';
      pose.divePose = true;
      pose.crouch = 1.8;
      pose.squash = true;
      offX = 2.0;
      offY = 5.2;
      bodyRotateDeg = 172 * flipSign;
      clipGroundY = GROUND_Y + 0.35;
      bodyAlphaScale = 0.54;
      shadowDissolveTint = 0.62;
      shadowRx = 9.0;
      shadowAlpha = 205;
    } else if (frame === 4) {
      // Final boots disappearing beneath the shadow pool
      pose.superPhase = 'dissolve';
      pose.divePose = true;
      pose.crouch = 1.8;
      pose.squash = true;
      offX = 2.1;
      offY = 8.2;
      bodyRotateDeg = 180 * flipSign;
      clipGroundY = GROUND_Y + 0.35;
      bodyAlphaScale = 0.22;
      shadowDissolveTint = 0.84;
      shadowRx = 9.4;
      shadowAlpha = 215;
    } else if (frame === 5) {
      // Resurface burst out of shadow behind enemy, springing upward toward target hex
      pose.superPhase = 'lunge';
      pose.crouch = 0.35;
      pose.stretch = true;
      offX = 2.0;
      offY = -3.4;
      bodyRotateDeg = -20 * flipSign;
      bodyAlphaScale = 0.86;
      shadowDissolveTint = 0.2;
      shadowRx = 7.0;
      shadowAlpha = 130;
    } else if (frame === 6) {
      // Beat 1: Lunge-twist into backflip carving the first diagonal slash across the target hex
      pose.superPhase = 'slash';
      pose.crouch = 1.2;
      pose.squash = true;
      offX = 2.7;
      offY = -4.6;
      bodyRotateDeg = -88 * flipSign;
      bodyAlphaScale = 0.98;
      shadowDissolveTint = 0.05;
      shadowRx = 5.4;
      shadowAlpha = 85;
    } else if (frame === 7) {
      // Beat 2: Inverted apex counter-twist carving the second diagonal slash to form the huge X
      pose.superPhase = 'slash';
      pose.crouch = 1.35;
      pose.squash = true;
      offX = 2.8;
      offY = -5.2;
      bodyRotateDeg = -188 * flipSign;
      bodyAlphaScale = 1.0;
      shadowDissolveTint = 0;
      shadowRx = 4.6;
      shadowAlpha = 70;
    } else if (frame === 8) {
      // Kick-off flip separation as the huge X blazes across the target hex
      pose.superPhase = 'slash';
      pose.crouch = 1.1;
      offX = 1.3;
      offY = -3.4;
      bodyRotateDeg = -278 * flipSign;
      bodyAlphaScale = 1.0;
      shadowDissolveTint = 0;
      shadowRx = 5.8;
      shadowAlpha = 88;
    } else if (frame === 9) {
      // Completing full backflip upright as feet touch down
      pose.superPhase = 'recover';
      pose.crouch = 1.3;
      offX = 0.2;
      offY = -0.6;
      bodyRotateDeg = -342 * flipSign;
      bodyAlphaScale = 1.0;
      shadowDissolveTint = 0;
      shadowRx = 7.0;
      shadowAlpha = 105;
    } else if (frame === 10) {
      // Cushioned ninja landing absorb
      pose.superPhase = 'recover';
      pose.crouch = 1.55;
      pose.squash = true;
      offX = 0;
      offY = 1.0;
      bodyRotateDeg = 0;
      bodyAlphaScale = 1.0;
      shadowDissolveTint = 0;
      shadowRx = 7.8;
      shadowAlpha = 115;
    } else {
      // Frame 11: Clean crouch-ready recovery
      pose.superPhase = 'recover';
      pose.crouch = 1.15;
      offX = 0;
      offY = 0;
      bodyRotateDeg = 0;
      bodyAlphaScale = 1.0;
      shadowDissolveTint = 0;
    }
  } else if (state === 'lift') {
    // Identical 8-frame LIFT sequence to Knight
    pose.crouch = 0.4;
    pose.scarfSway = frame % 2 === 0 ? -0.5 : 0.5;
    if (frame === 1) {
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
    } else if (frame === 7) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 3.5;
      shadowAlpha = 45;
    }
  } else if (state === 'float') {
    // Identical 8-frame FLOAT pendulum sway, bob & head-droop loop to Knight
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.crouch = 0.4;
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.scarfSway = swayMap[frame];
    shadowRx = 3.6;
    shadowAlpha = 45;
  } else if (state === 'drop') {
    // Identical 8-frame DROP sequence to Knight
    pose.crouch = 0.5;
    pose.scarfTrail = frame === 1 || frame === 2 ? 1.4 : frame === 3 ? 0.8 : 0.3;
    pose.scarfSway = frame === 1 ? -0.7 : frame === 2 ? 0.7 : 0;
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
    const flipSign = dir === 'W' || dir === 'SW' || dir === 'NW' ? -1 : 1;
    if (frame === 0) {
      offY = 1.0;
      pose.crouch = 1.55;
      pose.squash = true;
      pose.scarfTrail = 0.4;
      shadowRx = 6.8;
      shadowAlpha = 100;
    } else if (frame === 1) {
      offY = -3.4;
      pose.crouch = 0.8;
      pose.stretch = true;
      pose.scarfTrail = 1.1;
      pose.scarfSway = -0.5;
      shadowRx = 4.5;
      shadowAlpha = 56;
      levelUpGlow = 0.36;
    } else if (frame === 2) {
      // Spins in the air as golden Valor light draws into the scarf
      offY = -4.4;
      pose.crouch = 0.95;
      pose.scarfTrail = 1.85;
      pose.scarfSway = 1.0;
      bodyRotateDeg = 135 * flipSign;
      shadowRx = 4.2;
      shadowAlpha = 48;
      levelUpGlow = 0.68;
    } else if (frame === 3) {
      // Peak glow while completing aerial spin; scarf absorbs golden Valor light
      offY = -4.8;
      pose.crouch = 0.9;
      pose.scarfTrail = 2.0;
      pose.scarfSway = -0.85;
      bodyRotateDeg = 275 * flipSign;
      shadowRx = 4.0;
      shadowAlpha = 44;
      levelUpGlow = 1.0;
    } else if (frame === 4) {
      // Quick flicker as Assassin flashes out and back in
      offY = -4.1;
      pose.crouch = 1.0;
      pose.scarfTrail = 1.4;
      pose.scarfSway = 0.4;
      bodyRotateDeg = 352 * flipSign;
      bodyAlphaScale = 0.42;
      shadowRx = 4.2;
      shadowAlpha = 46;
      levelUpGlow = 0.72;
    } else if (frame === 5) {
      // Back in with bright renewal flash + sparkles
      offY = -3.6;
      pose.crouch = 1.0;
      pose.scarfTrail = 0.9;
      bodyAlphaScale = 1.0;
      shadowRx = 4.5;
      shadowAlpha = 54;
      levelUpGlow = 0.85;
      whiteFlash = true;
      flashColor = [255, 250, 224, 255];
      flashMix = 0.82;
    } else if (frame === 6) {
      offY = -1.6;
      pose.scarfTrail = 0.6;
      shadowRx = 5.4;
      shadowAlpha = 74;
      levelUpGlow = 0.3;
    } else {
      offY = 0.3;
      pose.crouch = 1.05;
      pose.scarfTrail = 0.35;
      shadowRx = 6.3;
      shadowAlpha = 95;
    }
  } else if (state === 'victory') {
    // Assassin victory: quick spin, daggers flip in air, catches both, strikes cool pose with flowing scarf
    if (frame === 0) {
      offY = 0.8;
      pose.crouch = 1.6;
      pose.squash = true;
      pose.scarfTrail = 1.1;
      shadowRx = 6.6;
    } else if (frame === 1) {
      offY = -1.1;
      pose.crouch = 1.0;
      pose.hideDaggers = true;
      pose.scarfTrail = 2.0;
      pose.scarfSway = -1.0;
      shadowRx = 5.4;
      shadowAlpha = 78;
    } else if (frame === 2) {
      offY = -0.8;
      pose.crouch = 1.0;
      pose.hideDaggers = true;
      pose.scarfTrail = 2.1;
      pose.scarfSway = 1.0;
      shadowRx = 5.5;
      shadowAlpha = 80;
    } else if (frame === 3) {
      offY = 0.2;
      pose.crouch = 1.15;
      pose.hideDaggers = true;
      pose.scarfTrail = 1.9;
      pose.scarfSway = -0.7;
      shadowRx = 6.0;
    } else if (frame === 4) {
      offY = 0.65;
      pose.squash = true;
      pose.crouch = 1.4;
      pose.armsUp = true;
      pose.scarfTrail = 1.65;
      pose.scarfSway = 0.4;
      shadowRx = 6.8;
      shadowAlpha = 100;
    } else {
      const fIdx = frame - 5;
      offY = [0.25, 0, 0][fIdx];
      pose.coolPose = true;
      pose.crouch = 1.65;
      pose.scarfTrail = [2.05, 1.9, 1.75][fIdx];
      pose.scarfSway = [1.0, 0.7, 0.35][fIdx];
      shadowRx = 6.4;
      shadowAlpha = 96;
    }
  } else if (state === 'sit') {
    const react = sitOpts?.sitReaction ?? 'calm';
    const bobMap = [0, 0, -0.35, -0.55, -0.55, -0.35, 0, 0];
    const waveBob = [0, -0.25, -0.48, -0.6, -0.45, -0.2, -0.1, 0];
    const frightBob = [-1.45, -2.05, -1.25, -0.45, 0.15, -0.1, 0.3, 0.45];
    const frightShiver = [-0.5, 0.55, -0.4, 0.35, -0.2, 0.15, 0, 0];
    offY = 0.55 + (react === 'frightened' ? frightBob[frame] : react === 'wave' ? waveBob[frame] : bobMap[frame]);
    if (react === 'frightened') offX = frightShiver[frame];
    pose.crouch = 0.7;
    pose.sitting = true;
    pose.sitLogY = 23.8;
    pose.roastMarshmallow = react === 'calm' ? sitOpts?.roastMarshmallow : false;
    pose.sitReaction = react;
    if (react === 'frightened') pose.faceMood = 'scared';
    pose.scarfSway =
      react === 'frightened'
        ? [1.2, -1.0, 1.3, -0.8, 0.7, -0.4, 0.2, 0][frame]
        : [0, 0.35, 0.75, 0.9, 0.7, 0.35, -0.2, -0.1][frame];
    pose.scarfTrail =
      react === 'frightened'
        ? [1.8, 2.0, 1.85, 1.6, 1.4, 1.25, 1.15, 1.1][frame]
        : [1.0, 1.1, 1.25, 1.35, 1.25, 1.1, 1.0, 1.0][frame];
    shadowRx = 8.2;
    shadowAlpha = 96;
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 9 : 6.2, 2.3, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingAssassin(fg, base, staggerBack(0.5), BASE_CY + 0.4, { legL: -0.5, crouch: 1.0 }, flipLookX);
    } else if (frame === 1) {
      drawStandingAssassin(fg, base, staggerBack(1.1), BASE_CY + 2.0, { legL: 0.5, legR: -0.5, crouch: 1.3 }, flipLookX);
    } else if (frame === 2) {
      drawStandingAssassin(fg, base, staggerBack(2.0), BASE_CY + 4.0, { legL: 1, legR: -1, squash: true }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15, 25, 5.4, 2.7, a.navyBase);
      fg.ellipse(11.1, 24.1, 3.3, 2.6, a.navyLit);
      fg.line(9.0, 22.8, 13.0, 22.8, a.navyHi);
      fg.set(12.2, 24.2, a.hairLit);
      fg.ellipse(15.0, 25.2, 3.8, 1.5, a.redMid);
      fg.ellipse(14.5, 24.9, 2.8, 1.0, a.redLit);
      drawAssassinDagger(fg, 20, 26.6, 0.9, 0.25, 4.8, false);
      drawAssassinDagger(fg, 8.5, 26.8, -0.8, 0.3, 4.4, false);
    } else if (frame === 4) {
      // Body & red scarf dissolving into dark shadow smoke
      fg.ellipse(15.5, 26.0, 4.6, 1.8, a.navyDark);
      fg.ellipse(14.5, 25.0, 2.5, 1.0, a.redMid);
      drawAssassinDagger(fg, 13.0, 24.5, 0.4, 1.0, 4.8, false);
      drawAssassinDagger(fg, 19.0, 24.5, -0.4, 1.0, 4.8, false);
      fg.scaleAlpha(0.85);
    } else if (frame === 5) {
      // Body completely vanishes into dark smoke; dual blades plunge into ground
      fg.ellipse(16.0, 26.5, 4.2, 1.4, a.navyDark);
      fg.scaleAlpha(0.65);
      // Left dagger stuck in ground
      fg.line(11.0, 22.8, 12.8, 27.0, a.bladeEdge);
      fg.line(11.5, 23.0, 13.2, 27.0, a.bladeDark);
      fg.line(11.0, 22.8, 9.8, 20.2, a.daggerHilt);
      fg.set(9.4, 19.4, a.daggerPommel);
      // Right dagger stuck in ground
      fg.line(21.0, 22.8, 19.2, 27.0, a.bladeEdge);
      fg.line(20.5, 23.0, 18.8, 27.0, a.bladeDark);
      fg.line(21.0, 22.8, 22.2, 20.2, a.daggerHilt);
      fg.set(22.6, 19.4, a.daggerPommel);
    } else if (frame === 6) {
      // Dual blades stuck into ground with fading shadow wisps
      // Left blade
      fg.line(10.6, 22.4, 12.8, 27.0, a.bladeEdge);
      fg.line(11.2, 22.6, 13.4, 27.0, a.bladeDark);
      fg.line(10.9, 22.5, 13.1, 27.0, a.bladeLit);
      fg.set(9.8, 22.8, a.bladeLit);
      fg.set(11.4, 22.0, a.bladeDark);
      fg.line(10.6, 22.4, 9.4, 19.8, a.daggerHilt);
      fg.set(10.0, 21.1, a.redLit);
      fg.set(9.0, 19.0, a.daggerPommel);
      fg.set(12.0, 27.2, a.navyDark);
      fg.set(13.6, 27.2, a.navyDark);
      // Right blade
      fg.line(21.4, 22.4, 19.2, 27.0, a.bladeEdge);
      fg.line(20.8, 22.6, 18.6, 27.0, a.bladeDark);
      fg.line(21.1, 22.5, 18.9, 27.0, a.bladeLit);
      fg.set(20.6, 22.0, a.bladeDark);
      fg.set(22.2, 22.8, a.bladeLit);
      fg.line(21.4, 22.4, 22.6, 19.8, a.daggerHilt);
      fg.set(22.0, 21.1, a.redLit);
      fg.set(23.0, 19.0, a.daggerPommel);
      fg.set(18.4, 27.2, a.navyDark);
      fg.set(20.0, 27.2, a.navyDark);
      // Faint smoke wisp between them
      fg.ellipse(16.0, 26.2, 2.8, 1.0, [27, 31, 53, 90]);
    } else {
      // Frame 7: Remnant state - ONLY the dual blades left stuck on the ground
      // Left blade stuck diagonally into ground
      fg.line(10.6, 22.4, 12.8, 27.0, a.bladeEdge);
      fg.line(11.2, 22.6, 13.4, 27.0, a.bladeDark);
      fg.line(10.9, 22.5, 13.1, 27.0, a.bladeLit);
      fg.set(9.8, 22.8, a.bladeLit);
      fg.set(11.4, 22.0, a.bladeDark);
      fg.line(10.6, 22.4, 9.4, 19.8, a.daggerHilt);
      fg.set(10.0, 21.1, a.redBright);
      fg.set(9.0, 19.0, a.daggerPommel);
      fg.set(12.0, 27.2, a.navyDark);
      fg.set(13.6, 27.2, a.navyDark);
      // Right blade stuck diagonally into ground
      fg.line(21.4, 22.4, 19.2, 27.0, a.bladeEdge);
      fg.line(20.8, 22.6, 18.6, 27.0, a.bladeDark);
      fg.line(21.1, 22.5, 18.9, 27.0, a.bladeLit);
      fg.set(20.6, 22.0, a.bladeDark);
      fg.set(22.2, 22.8, a.bladeLit);
      fg.line(21.4, 22.4, 22.6, 19.8, a.daggerHilt);
      fg.set(22.0, 21.1, a.redBright);
      fg.set(23.0, 19.0, a.daggerPommel);
      fg.set(18.4, 27.2, a.navyDark);
      fg.set(20.0, 27.2, a.navyDark);
    }

    fg.outline(a.outline);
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

  const spinOrder: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  let effectiveDir = dir;
  if (state === 'victory') {
    const victorySpinStep = [0, 2, 4, 6, 0, 0, 0, 0][frame];
    const startIdx = spinOrder.indexOf(dir);
    effectiveDir = spinOrder[(startIdx + victorySpinStep) % 8];
  }
  const effectiveBase = DIRECTION_MAP[effectiveDir].baseSide;
  const effectiveFlip = effectiveDir === 'SW' || effectiveDir === 'NW';

  if (bodyAlphaScale > 0) {
    drawStandingAssassin(fg, effectiveBase, 16 + dx, BASE_CY + dy, pose, effectiveFlip, bgAura, fx, frame);
    if (Math.abs(bodyRotateDeg) > 0.5) {
      rotatePixelGridNearest(
        fg.grid,
        (16 + dx) * fg.scale,
        (BASE_CY + dy - 0.8) * fg.scale,
        (bodyRotateDeg * Math.PI) / 180
      );
    }
    if (state === 'victory' && frame >= 1 && frame <= 3) {
      // Both daggers spinning cleanly mid-air before Assassin catches them
      const airOffsets = [
        { y: -11.5, ang: 0.7 },
        { y: -13.8, ang: 2.5 },
        { y: -10.8, ang: 4.4 },
      ][frame - 1];
      const cxA = 16 + dx;
      const cyA = BASE_CY + dy + airOffsets.y;
      drawAssassinDagger(fg, cxA - 5.4, cyA, Math.cos(airOffsets.ang), Math.sin(airOffsets.ang), 4.9, false);
      drawAssassinDagger(fg, cxA + 5.4, cyA, Math.cos(-airOffsets.ang), Math.sin(-airOffsets.ang), 4.9, false);
    }
    if (whiteFlash) {
      fg.applyFlash(flashColor, flashMix);
    }
    if (clipGroundY !== null) {
      const cutY = Math.round(clipGroundY * fg.scale);
      for (let y = cutY; y < fg.grid.h; y++) {
        for (let x = 0; x < fg.grid.w; x++) {
          fg.grid.data[(y * fg.grid.w + x) * 4 + 3] = 0;
        }
      }
    }
    fg.outline(a.outline);
    if (clipGroundY !== null) {
      const cutOutlineY = Math.round((clipGroundY + 0.35) * fg.scale);
      for (let y = cutOutlineY; y < fg.grid.h; y++) {
        for (let x = 0; x < fg.grid.w; x++) {
          fg.grid.data[(y * fg.grid.w + x) * 4 + 3] = 0;
        }
      }
    }
    if (shadowDissolveTint > 0) {
      fg.applyFlash([32, 14, 62, 255], shadowDissolveTint);
    }
    if (bodyAlphaScale < 1.0) {
      fg.scaleAlpha(bodyAlphaScale);
    }
  }

  const acx = 16 + dx;
  const acy = BASE_CY + dy;
  const fwdAngle = (info.degrees * Math.PI) / 180;
  const effAngle = (DIRECTION_MAP[effectiveDir].degrees * Math.PI) / 180;

  if (state === 'attack') {
    if (frame === 1 || frame === 2 || frame === 4 || frame === 5) {
      const isSecond = frame === 4 || frame === 5;
      const isImpact = frame === 1 || frame === 4;
      drawMeleeSwipeArc(fx, dir, acx, acy, isImpact ? 4 : 5, {
        phase: isImpact ? 'impact' : 'follow',
        swingSign: isSecond ? -1 : 1,
        radius: 11.4,
        maxHalfThick: 2.25,
        spread: 1.4,
        forwardShift: 2.35,
        sharpness: 1.0,
      });
    }
  }

  if (state === 'super') {
    const drawMiniCrescentArc = (
      cx: number,
      cy: number,
      ang: number,
      radius: number,
      spanRad: number,
      maxThick: number,
      phase: number,
      curveSign: 1 | -1,
      seed: number
    ) => {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const px = -uy * curveSign;
      const py = ux * curveSign;
      const ox = cx - px * radius;
      const oy = cy - py * radius;
      const centerTheta = Math.atan2(py, px);
      const startU =
        phase < 0.22 ? 0.04 : phase < 0.56 ? (phase - 0.22) * 0.36 : Math.min(0.7, 0.12 + (phase - 0.56) * 1.28);
      const endU = phase < 0.2 ? 0.48 + phase * 2.1 : 1.0;
      const steps = 36;

      for (let i = 0; i <= steps; i++) {
        const rawU = i / steps;
        if (rawU < startU || rawU > endU) continue;
        const u = (rawU - startU) / Math.max(0.08, endU - startU);
        const theta = centerTheta + (rawU - 0.5) * spanRad * curveSign;
        const rx = Math.cos(theta);
        const ry = Math.sin(theta);

        const belly = Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.85);
        const tipSharp = u > 0.82 ? Math.max(0.1, 1 - (u - 0.82) / 0.18) : 1;
        const halfW = (0.18 + maxThick * belly * tipSharp) * (phase > 0.65 ? 0.65 : 1);

        const breakNoise = Math.sin(u * 27.0 + seed * 4.3) * Math.cos(u * 15.0 - phase * 8.0);
        if ((u < 0.32 || phase > 0.6) && breakNoise > (phase > 0.68 ? -0.05 : 0.44) && u < 0.66) {
          if (i % 2 === 0) {
            const sx = ox + rx * (radius + (breakNoise > 0 ? 0.85 : -0.5));
            const sy = oy + ry * (radius + (breakNoise > 0 ? 0.85 : -0.5));
            if (sx > 0.6 && sx < 31.4 && sy > 0.6 && sy < 31.4) {
              fx.blend(sx, sy, breakNoise > 0.42 ? a.slashVoidAbyss : a.slashMidPurple);
            }
          }
          continue;
        }

        for (let rOff = -halfW * 0.75; rOff <= halfW * 1.1; rOff += 0.28) {
          const x = ox + rx * (radius + rOff);
          const y = oy + ry * (radius + rOff);
          if (x < 0.6 || x > 31.4 || y < 0.6 || y > 31.4) continue;
          const normR = (rOff + halfW * 0.75) / Math.max(0.28, halfW * 1.85);
          let col: ColorRGBA;
          if (normR < 0.18) {
            col = a.slashVoidAbyss;
          } else if (normR < 0.42 && u > 0.3 && phase >= 0.18 && phase <= 0.7) {
            col = normR < 0.3 && u > 0.48 && phase <= 0.56 ? a.purpleSparkCore : a.slashRiftGlint;
          } else if (normR < 0.7) {
            col = a.slashMidPurple;
          } else {
            col = Math.sin(u * 23.0 + seed) > 0.35 ? a.slashDarkPlum : a.slashVoidAbyss;
          }
          fx.blend(x, y, col);
        }

        if (u > 0.18 && u < 0.78 && phase >= 0.2 && phase <= 0.8 && Math.sin(u * 17.0 + seed * 2.1) > 0.25) {
          const ribR = radius + halfW * 1.25 + (1 - u) * 0.95;
          const fxX = ox + rx * ribR;
          const fxY = oy + ry * ribR;
          if (fxX > 0.6 && fxX < 31.4 && fxY > 0.6 && fxY < 31.4) {
            fx.blend(fxX, fxY, i % 2 === 0 ? a.slashVoidAbyss : a.slashVioletEdge);
          }
        }
      }
    };

    if (frame <= 4) {
      // Light, airy shinobi ninja clouds popping around the ground shadow as he front-flips in
      const intensity = 0.42 + frame * 0.13;
      const expand = frame * 0.2;
      drawShadowNinjaClouds(bgAura, fx, acx, GROUND_Y, intensity, frame, expand);
      if (frame >= 3) {
        drawNinjaCloudPuff(bgAura, acx - 1.5, GROUND_Y - 1.7, 1.45, 0.56, 0);
        drawNinjaCloudPuff(bgAura, acx + 1.6, GROUND_Y - 1.6, 1.4, 0.52, 1);
      }
    } else if (frame === 5) {
      // Resurface purple ink poof ring + tight curled crescent initiation
      drawShadowNinjaClouds(bgAura, fx, acx, GROUND_Y, 0.78, frame, 0.75);
      drawNinjaCloudPuff(bgAura, acx - 3.6, GROUND_Y - 3.0, 1.35, 0.54, 1);
      drawNinjaCloudPuff(bgAura, acx + 3.6, GROUND_Y - 2.9, 1.35, 0.54, 0);
      const ix = acx + Math.cos(fwdAngle) * 7.2;
      const iy = acy + Math.sin(fwdAngle) * 4.2;
      drawMiniCrescentArc(ix, iy, fwdAngle + 0.72, 5.2, 1.55, 0.75, 0.12, 1, 1.1);
    } else if (frame === 6) {
      // Beat 1: Sweeping purple crescent ink slash with razor rim & feathered ribbons + Beat 2 curl wind-up
      drawShadowNinjaClouds(bgAura, fx, acx, GROUND_Y, 0.46, frame, 0.92);
      const ix = acx + Math.cos(fwdAngle) * 7.4;
      const iy = acy + Math.sin(fwdAngle) * 4.4;
      drawMiniCrescentArc(ix, iy, fwdAngle + 0.72, 5.6, 1.9, 1.1, 0.35, 1, 1.1);
      drawMiniCrescentArc(ix, iy, fwdAngle - 0.72, 5.2, 1.55, 0.75, 0.14, -1, 2.7);
    } else if (frame === 7) {
      // Beat 2: Counter-swept purple crescent slash locking into a crescent X with black ink accents
      drawShadowNinjaClouds(bgAura, fx, acx, GROUND_Y, 0.32, frame, 1.05);
      const ix = acx + Math.cos(fwdAngle) * 7.6;
      const iy = acy + Math.sin(fwdAngle) * 4.5;
      drawMiniCrescentArc(ix, iy, fwdAngle + 0.72, 5.7, 1.92, 1.05, 0.52, 1, 1.1);
      drawMiniCrescentArc(ix, iy, fwdAngle - 0.72, 5.6, 1.92, 1.15, 0.36, -1, 2.7);
    } else if (frame === 8) {
      // Kick-back separation: fragmenting crescent X ink tails & feathered flecks
      drawShadowNinjaClouds(bgAura, fx, acx, GROUND_Y, 0.22, frame, 1.15);
      const ix = acx + Math.cos(fwdAngle) * 7.2;
      const iy = acy + Math.sin(fwdAngle) * 4.3;
      drawMiniCrescentArc(ix, iy, fwdAngle + 0.72, 5.8, 1.85, 0.85, 0.72, 1, 1.1);
      drawMiniCrescentArc(ix, iy, fwdAngle - 0.72, 5.8, 1.85, 0.9, 0.64, -1, 2.7);
    } else if (frame === 9) {
      // Touchdown purple & black crescent tip wisps + drifting ink smoke puffs
      const ix = acx + Math.cos(fwdAngle) * 7.8;
      const iy = acy + Math.sin(fwdAngle) * 4.8;
      drawMiniCrescentArc(ix, iy, fwdAngle + 0.72, 5.8, 1.72, 0.55, 0.88, 1, 1.1);
      drawMiniCrescentArc(ix, iy, fwdAngle - 0.72, 5.8, 1.72, 0.58, 0.84, -1, 2.7);
      drawNinjaCloudPuff(bgAura, acx - 5.2, GROUND_Y - 1.6, 1.15, 0.36, 2);
      drawNinjaCloudPuff(bgAura, acx + 5.2, GROUND_Y - 1.5, 1.15, 0.34, 2);
    } else {
      // Frames 10..11: Light landing ninja smoke beads dissipating at the sides
      const alphaFade = frame === 10 ? 0.34 : 0.16;
      drawNinjaCloudPuff(bgAura, acx - 5.8 - (frame - 9) * 0.9, GROUND_Y - 1.5, 1.1, alphaFade, 2);
      drawNinjaCloudPuff(bgAura, acx + 5.8 + (frame - 9) * 0.9, GROUND_Y - 1.4, 1.1, alphaFade, 2);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1) matching Knight
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 15.5);
    fx.line(gx, gy, gx, gy + 2, a.surpriseGold);
    fx.set(gx, gy + 3, a.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs matching Knight
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, a.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, a.dustLit, true);
      fx.set(6, GROUND_Y - 3, a.dustMid);
      fx.set(26, GROUND_Y - 3, a.dustMid);
      fx.set(10, GROUND_Y + 1, a.dustMid);
      fx.set(22, GROUND_Y + 1, a.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, a.dustMid);
      fx.set(26, GROUND_Y - 2, a.dustMid);
    }
  }

  if (state === 'level_up') {
    drawLevelUpGlow(bgAura, acx, acy - 1, levelUpGlow, 'gold');
    if (frame >= 2 && frame <= 4) {
      // Golden Valor light streams swirling into the scarf
      drawValorLightMotes(bgAura, fx, acx, acy - 2, acx - (dir === 'W' || dir === 'SW' ? -2.2 : 2.2), acy - 1.5, frame);
      fx.blend(acx - 2.4, acy - 1.2, a.surpriseGold);
      fx.blend(acx + 2.4, acy - 0.8, [255, 251, 215, 235]);
    }
    if (frame === 4) {
      // Crisp horizontal flicker-glitch dash lines during flash-out/in
      fx.line(acx - 5.5, acy - 4.0, acx + 4.5, acy - 4.0, [254, 240, 138, 225]);
      fx.line(acx - 4.0, acy + 1.0, acx + 5.8, acy + 1.0, [255, 255, 255, 220]);
    }
    drawLevelUpSparkles(fx, acx, acy - 1.5, frame, 'gold');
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

function applyFlowingPurpleEdgeAura(
  fgGrid: ScaledPixelGrid['grid'],
  bgGrid: ScaledPixelGrid['grid'],
  fxGrid: ScaledPixelGrid['grid'],
  frame: number,
  intensity = 1.0
): void {
  const w = fgGrid.w;
  const h = fgGrid.h;
  const data = fgGrid.data;
  const phase = (frame / 8) * Math.PI * 2;
  const deep: ColorRGBA = [88, 28, 135, 195];
  const mid: ColorRGBA = [147, 51, 234, 215];
  const lit: ColorRGBA = [192, 132, 252, 232];
  const spark: ColorRGBA = [243, 232, 255, 240];

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 60) continue;

      let minDistSq = 99;
      for (let oy = -3; oy <= 3; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const d2 = ox * ox + oy * oy;
          if (d2 === 0 || d2 > 10 || d2 >= minDistSq) continue;
          const nIdx = ((y + oy) * w + (x + ox)) * 4;
          if (data[nIdx + 3] > 140) {
            minDistSq = d2;
          }
        }
      }
      if (minDistSq > 10) continue;

      const dist = Math.sqrt(minDistSq);
      const flow =
        Math.sin(y * 0.24 + phase + Math.sin(x * 0.14 - phase) * 1.4) * 0.55 +
        Math.cos(x * 0.26 - y * 0.14 + phase) * 0.45;
      const wispGate = flow + (3.2 - dist) * 0.42;
      if (wispGate <= 0.25) continue;

      if (dist <= 1.55) {
        const aScale = Math.min(1, (0.68 + 0.32 * flow) * intensity);
        const col: ColorRGBA =
          flow > 0.38
            ? [lit[0], lit[1], lit[2], Math.round(lit[3] * aScale)]
            : [mid[0], mid[1], mid[2], Math.round(mid[3] * aScale)];
        bgGrid.blend(x, y, col);
        if (flow > 0.62 && (x + y + frame) % 5 === 0) {
          fxGrid.blend(x, y, [spark[0], spark[1], spark[2], Math.round(165 * intensity)]);
        }
      } else if (wispGate > 0.52) {
        const edgeFade = Math.max(0.25, 1 - (dist - 1.5) / 2.0) * intensity;
        const col: ColorRGBA =
          wispGate > 0.92
            ? [mid[0], mid[1], mid[2], Math.round(mid[3] * edgeFade * 0.85)]
            : [deep[0], deep[1], deep[2], Math.round(deep[3] * edgeFade * 0.75)];
        bgGrid.blend(x, y, col);
      }
    }
  }
}

const stealthAuraCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Wraps any Assassin sprite frame with the translucent stealth fade and flowing purple edge aura
 * for live board rendering while invisible.
 */
export function getAssassinStealthAuraSprite(
  baseCanvas: HTMLCanvasElement,
  cacheKey: string,
  rawTick: number
): HTMLCanvasElement {
  const tick = ((rawTick % 8) + 8) % 8;
  const fullKey = `${cacheKey}_${tick}`;
  const cached = stealthAuraCanvasCache.get(fullKey);
  if (cached) return cached;

  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return baseCanvas;

  ctx.drawImage(baseCanvas, 0, 0);
  const srcImg = ctx.getImageData(0, 0, w, h);
  const srcData = srcImg.data;
  const dstImg = ctx.createImageData(w, h);
  const dst = dstImg.data;
  const phase = (tick / 8) * Math.PI * 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const aVal = srcData[i + 3];
      if (aVal > 0) {
        // Semi-transparent stealth body (keep ground shadow region subtle)
        const fade = y > h * 0.78 && srcData[i] < 30 ? 0.85 : 0.46;
        dst[i] = srcData[i];
        dst[i + 1] = srcData[i + 1];
        dst[i + 2] = srcData[i + 2];
        dst[i + 3] = Math.round(aVal * fade);
        continue;
      }

      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2 || y > h * 0.82) continue;
      let minDistSq = 99;
      for (let oy = -3; oy <= 3; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const d2 = ox * ox + oy * oy;
          if (d2 === 0 || d2 > 10 || d2 >= minDistSq) continue;
          const nIdx = ((y + oy) * w + (x + ox)) * 4;
          const na = srcData[nIdx + 3];
          if (na > 80) {
            const nr = srcData[nIdx];
            const ng = srcData[nIdx + 1];
            const nb = srcData[nIdx + 2];
            // Only blade pixels (cool silver steel or purple flame edge) emit the purple aura!
            const isBlade =
              (nr >= 115 && ng >= 125 && nb >= 138 && Math.abs(nr - ng) <= 28 && nb >= ng - 2) ||
              (nb >= 150 && nr >= 65 && (nb - ng >= 16 || nr - ng >= 16));
            if (isBlade) {
              minDistSq = d2;
            }
          }
        }
      }
      if (minDistSq > 10) continue;

      const dist = Math.sqrt(minDistSq);
      const flow =
        Math.sin((y - tick * 1.4) * 0.32 + phase + Math.sin(x * 0.18 - phase) * 1.3) * 0.55 +
        Math.cos(x * 0.28 - y * 0.16 + phase) * 0.45;
      const wispGate = flow + (3.2 - dist) * 0.42;
      if (wispGate <= 0.25) continue;

      if (dist <= 1.55) {
        const bright = flow > 0.42;
        dst[i] = bright ? 147 : 107;
        dst[i + 1] = bright ? 51 : 33;
        dst[i + 2] = bright ? 234 : 168;
        dst[i + 3] = Math.round(225 * (0.68 + 0.32 * flow));
      } else if (wispGate > 0.52) {
        const edgeFade = Math.max(0.25, 1 - (dist - 1.5) / 2.0);
        const midCol = wispGate > 0.92;
        dst[i] = midCol ? 107 : 78;
        dst[i + 1] = midCol ? 33 : 22;
        dst[i + 2] = midCol ? 168 : 126;
        dst[i + 3] = Math.round((midCol ? 185 : 145) * edgeFade);
      }
    }
  }

  ctx.putImageData(dstImg, 0, 0);
  if (stealthAuraCanvasCache.size > 320) stealthAuraCanvasCache.clear();
  stealthAuraCanvasCache.set(fullKey, out);
  return out;
}
