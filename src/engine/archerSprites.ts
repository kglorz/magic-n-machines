/**
 * Procedural 8-Directional Elven Archer Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec (Sustained Line DPS):
 * - Blonde elf with high fluffy swept-back ponytail, double green leaf tie & pointed elf ears
 * - Forest-green cloak & tunic with soft cream trim
 * - Brown leather belt with a crisp round gold buckle & slim cuffed brown boots
 * - Prominent angled leather quiver with tan cuff & 3 cream-feathered arrows on her back
 * - Prop: curved wooden longbow in warm orange-brown with cream bowstring
 * - Idle: bow lowered, free draw hand (no arrow visible when not attacking)
 * - Attack: draws bow, aims, releases cleanly (no arrow in the air)
 * - Super (Tri-Piercing Volley): draws 3 arrows at once, holds, fires them in a narrow fan
 * - Passive (Rapid Rhythm): draws & re-nocks faster each frame (frame 1 slow -> frame 8 blur),
 *   small speed lines & growing yellow wisp aura across stacks 1..4, resetting on loop
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  drawArcherRapidWispAura,
  drawLevelUpGlow,
  drawLevelUpSparkles,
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

const ARCHER_PAL = {
  outline: hex('#161922'),
  // Blonde long hair
  hairHi: hex('#fef9c3'),
  hairLit: hex('#fde047'),
  hairMid: hex('#eab308'),
  hairDark: hex('#a16207'),
  // Fair elf skin & pointed ears
  skinHi: hex('#fde8d7'),
  skinLit: hex('#f5cfb6'),
  skinMid: hex('#d9a786'),
  skinDark: hex('#a87455'),
  earOutline: hex('#75452e'),
  eyeWhite: hex('#f8fafc'),
  eyeIris: hex('#16a34a'),
  eyeDark: hex('#14241c'),
  // Green leaf hair accessory
  leafHi: hex('#86efac'),
  leafLit: hex('#22c55e'),
  leafMid: hex('#15803d'),
  leafDark: hex('#14532d'),
  // Green cloak & tunic with cream trim
  greenHi: hex('#4ade80'),
  greenLit: hex('#22a34a'),
  greenMid: hex('#15803d'),
  greenDark: hex('#0f4c29'),
  cloakDeep: hex('#0a361d'),
  creamHi: hex('#fffbeb'),
  creamLit: hex('#fef3c7'),
  creamMid: hex('#e7d8b5'),
  creamDark: hex('#b5a27d'),
  // Leggings, brown belt with round gold buckle & brown boots
  leggingsLit: hex('#1e4d38'),
  leggingsDark: hex('#122c21'),
  beltLit: hex('#8a4e2b'),
  beltDark: hex('#4f2914'),
  goldHi: hex('#fef08a'),
  goldLit: hex('#facc15'),
  goldDark: hex('#a16207'),
  bootLit: hex('#965732'),
  bootMid: hex('#6e3d20'),
  bootDark: hex('#422211'),
  bootCuff: hex('#b57147'),
  // Back quiver & wooden longbow in orange-brown
  quiverBand: hex('#b57147'),
  quiverLit: hex('#9a5d38'),
  quiverMid: hex('#734224'),
  quiverDark: hex('#4f2b16'),
  bowHi: hex('#fdba74'),
  bowLit: hex('#ea7828'),
  bowMid: hex('#c25114'),
  bowDark: hex('#7c2d12'),
  bowString: hex('#fef3c7'),
  arrowShaft: hex('#d97706'),
  arrowTipHi: hex('#f8fafc'),
  arrowTipMid: hex('#94a3b8'),
  // VFX
  releaseFlash: [254, 249, 195, 235] as ColorRGBA,
  fanStreakCore: [255, 255, 255, 245] as ColorRGBA,
  fanStreakGold: [253, 224, 71, 215] as ColorRGBA,
  fanStreakGreen: [74, 222, 128, 175] as ColorRGBA,
  blurGhost: [254, 240, 138, 135] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

interface ArcherPoseOpts {
  legL?: number;
  legR?: number;
  hairBob?: number;
  cloakSway?: number;
  bowMode?: 'lowered' | 'raise' | 'aim' | 'release' | 'triAim' | 'triRelease' | 'upAim' | 'upRelease' | 'twirl';
  drawPull?: number; // 0..1
  stringTwang?: number;
  bowTwirlRad?: number;
  goldArrow?: boolean;
  motionBlur?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  wink?: boolean;
  happySmile?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  sitting?: boolean;
  sitLogY?: number;
  roastMarshmallow?: boolean;
  sitFrame?: number;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

function drawBlondeHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  lit = true
) {
  const p = ARCHER_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(6, Math.ceil(len * 1.5));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = halfWidthPx * (1 - t * 0.8);
    const cx = rootX + dx * t;
    const cy = rootY + dy * t;
    const wSteps = Math.max(1, Math.ceil(hw * 2.1));
    for (let j = -wSteps; j <= wSteps; j++) {
      const u = j / wSteps;
      const px = Math.round(cx + nx * u * hw);
      const py = Math.round(cy + ny * u * hw);
      const col =
        t < 0.16
          ? p.hairDark
          : Math.abs(u) < 0.36 && lit
          ? p.hairHi
          : lit
          ? p.hairLit
          : p.hairMid;
      g.set(px, py, col);
    }
  }
}

function drawPointedElfEar(
  fg: ScaledPixelGrid,
  rootX: number,
  rootY: number,
  dirSign: -1 | 1,
  shaded = false
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const rx = fg.sx(rootX);
  const ry = fg.sy(rootY);
  const outer = shaded ? p.skinDark : p.skinMid;
  const inner = shaded ? p.skinMid : p.skinLit;
  const tip = shaded ? p.skinLit : p.skinHi;

  // Dark skin-tone outline so pointed elf ears stay crisp over hair and face without harsh black lines
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const ex = rx + dirSign * i * 1.15;
    const ey = ry - t * 3.4;
    const halfH = Math.max(0.65, 2.25 * (1 - t * 0.78));
    g.ellipse(ex, ey, 2.0, halfH + 0.95, p.earOutline);
  }
  g.ellipse(rx + dirSign * 9.5, ry - 3.5, 1.4, 1.25, p.earOutline);

  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const ex = rx + dirSign * i * 1.15;
    const ey = ry - t * 3.4;
    const halfH = Math.max(0.6, 2.2 * (1 - t * 0.8));
    g.ellipse(ex, ey, 1.15, halfH, outer);
    if (halfH > 1.1) {
      g.ellipse(ex, ey - 0.25, 0.85, halfH * 0.56, inner);
    }
  }
  g.set(Math.round(rx + dirSign * 9.2), Math.round(ry - 3.4), tip);
}

function drawGreenLeafAccessory(
  fg: ScaledPixelGrid,
  lx: number,
  ly: number,
  dirSign: -1 | 1,
  scale = 1
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const x0 = fg.sx(lx);
  const y0 = fg.sy(ly);

  // Two pointed olive/forest-green leaves fanning up-and-back at the ponytail tie
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const px = x0 + dirSign * (t * 6.2 * scale);
    const py = y0 - t * 6.0 * scale;
    const r = Math.max(0.55, Math.sin(t * Math.PI) * 2.15 * scale);
    g.ellipse(px, py + 0.35, r, r * 0.82, p.leafDark);
    g.ellipse(px, py, r * 0.85, r * 0.68, t < 0.6 ? p.leafMid : p.leafLit);
  }
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const px = x0 + dirSign * (t * 6.8 * scale);
    const py = y0 + 0.8 * scale - t * 2.4 * scale;
    const r = Math.max(0.5, Math.sin(t * Math.PI) * 1.9 * scale);
    g.ellipse(px, py + 0.3, r, r * 0.78, p.leafDark);
    g.ellipse(px, py, r * 0.82, r * 0.64, t < 0.55 ? p.leafLit : p.leafHi);
  }
  g.ellipse(x0, y0 + 0.3, 1.05 * scale, 1.05 * scale, p.leafDark);
}

function drawHighPonytail(
  g: PixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hpx: number,
  hpy: number,
  hairBob: number,
  flipLookX: boolean
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;
  const bob = hairBob * 1.8;

  if (base === 'S') {
    // High ponytail crown puff peeking cleanly behind top-left of crown + tucked tail peek
    const puffX = hpx - 4.3;
    const puffY = hpy - 12.8;
    g.ellipse(puffX, puffY, 7.6, 5.4, p.hairMid);
    g.ellipse(puffX + 0.4, puffY - 1.0, 6.3, 4.0, p.hairLit);
    g.ellipse(puffX + 0.6, puffY - 2.1, 4.1, 2.2, p.hairHi);
    drawBlondeHairLock(g, hpx - 9.6, hpy - 11.0, hpx - 14.0, hpy + 3.8 + bob, 3.0, false);
    drawBlondeHairLock(g, hpx - 10.1, hpy - 7.4, hpx - 13.2, hpy + 8.8 + bob, 2.7, true);
    return;
  }

  if (base === 'N') {
    // Full back view: gathered high ponytail swept slightly left so diagonal back quiver stays prominent
    const tieX = hpx - 1.0;
    const tieY = hpy - 8.4;
    g.ellipse(tieX, tieY - 4.1, 7.8, 5.2, p.hairMid);
    g.ellipse(tieX, tieY - 5.0, 6.4, 3.8, p.hairLit);
    g.ellipse(tieX, tieY - 6.2, 4.2, 2.2, p.hairHi);
    drawBlondeHairLock(g, tieX - 1.9, tieY - 2.4, tieX - 6.4, hpy + 12.2 + bob, 4.1, false);
    drawBlondeHairLock(g, tieX, tieY - 1.8, tieX - 2.0, hpy + 13.6 + bob, 4.6, true);
    drawBlondeHairLock(g, tieX + 2.5, tieY - 2.7, tieX + 2.7, hpy + 11.2 + bob, 3.6, false);
    return;
  }

  if (base === 'NE') {
    const backDir = -fSign;
    const tieX = hpx + backDir * (flipLookX ? 1.9 : 2.7);
    const tieY = hpy - 8.4;
    g.ellipse(tieX + backDir * 1.7, tieY - 4.0, 7.4, 5.2, p.hairMid);
    g.ellipse(tieX + backDir * 1.5, tieY - 4.9, 5.9, 3.7, p.hairLit);
    g.ellipse(tieX + backDir * 1.2, tieY - 6.1, 3.8, 2.0, p.hairHi);
    drawBlondeHairLock(
      g,
      tieX + backDir * 1.9,
      tieY - 2.4,
      tieX + backDir * (flipLookX ? 5.2 : 7.1),
      hpy + 11.8 + bob,
      4.1,
      false
    );
    drawBlondeHairLock(
      g,
      tieX + backDir * 0.5,
      tieY - 1.8,
      tieX + backDir * (flipLookX ? 2.2 : 3.2),
      hpy + 13.4 + bob,
      4.3,
      true
    );
    drawBlondeHairLock(
      g,
      tieX + backDir * 3.2,
      tieY - 1.5,
      tieX + backDir * (flipLookX ? 6.9 : 10.6),
      hpy + 8.2 + bob,
      3.3,
      true
    );
    return;
  }

  // SE, SW, E, W: Iconic high swept-back fluffy ponytail cascading with tousled lock tips
  const backDir = base === 'E' ? -1 : base === 'W' ? 1 : -fSign;
  const tieX = hpx + backDir * 4.7;
  const tieY = hpy - 8.2;

  // High voluminous crown puff rising above the tie
  g.ellipse(tieX + backDir * 5.2, tieY - 3.7, 8.4, 5.9, p.hairMid);
  g.ellipse(tieX + backDir * 4.9, tieY - 4.8, 6.9, 4.4, p.hairLit);
  g.ellipse(tieX + backDir * 4.4, tieY - 6.1, 4.4, 2.6, p.hairHi);

  // Mid fluffy body sweep
  g.ellipse(tieX + backDir * 9.4, tieY + 0.7, 6.4, 5.9, p.hairMid);
  g.ellipse(tieX + backDir * 8.9, tieY - 0.1, 4.9, 4.7, p.hairLit);

  // 3 tapered tousled cascade spikes sitting cleanly above the quiver arrows
  drawBlondeHairLock(g, tieX + backDir * 7.6, tieY - 2.2, tieX + backDir * 16.5, tieY + 4.4 + bob * 0.8, 3.6, true);
  drawBlondeHairLock(g, tieX + backDir * 9.4, tieY + 0.7, tieX + backDir * 17.2, tieY + 9.4 + bob, 3.5, true);
  drawBlondeHairLock(g, tieX + backDir * 7.9, tieY + 3.4, tieX + backDir * 13.0, tieY + 13.6 + bob, 3.1, false);
}

function drawArcherArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffset: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const elX = shX + (hx - shX) * 0.48 + elbowOffset * 0.5;
  const elY = shY + (hy - shY) * 0.48 + 0.45;

  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const sleeveDark = shaded ? p.cloakDeep : p.greenDark;
  const sleeveMid = shaded ? p.greenDark : p.greenMid;
  const sleeveLit = shaded ? p.greenMid : p.greenLit;

  const scaleR = thickMode === 'grab' ? 1.85 : thickMode === 'dangle' ? 1.32 : 1.0;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, hasCuff: boolean) => {
    const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 0.95));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.4 : 0.25;
      g.ellipse(cx + shOff, cy + shOff, r + 0.12, r + 0.12, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.68 && t <= 0.85) {
        g.ellipse(cx, cy, r * 0.95, r * 0.95, shaded ? p.creamMid : p.creamLit);
      } else if (!shaded) {
        g.set(cx - 0.3 * scaleR, cy - 0.3 * scaleR, sleeveLit);
      }
    }
  };

  drawSeg(sx0, sy0, ex0, ey0, 1.25, 1.15, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.15, 0.98, true);

  // Hand
  const hDark = shaded ? p.skinDark : p.skinMid;
  const hLit = shaded ? p.skinMid : p.skinLit;
  const handScale = thickMode === 'grab' ? 1.75 : thickMode === 'dangle' ? 1.28 : 1.0;
  g.ellipse(hx0 + 0.15 * handScale, hy0 + 0.15 * handScale, 1.35 * handScale, 1.3 * handScale, hDark);
  g.ellipse(hx0, hy0, 1.2 * handScale, 1.15 * handScale, hLit);
  if (!shaded) g.set(hx0 - 0.3 * handScale, hy0 - 0.3 * handScale, p.skinHi);
}

function drawCreamFeatheredArrow(
  fg: ScaledPixelGrid,
  nockX: number,
  nockY: number,
  dirX: number,
  dirY: number,
  len = 7.2,
  glowTip = false,
  goldStyle = false
) {
  const p = ARCHER_PAL;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Cream, white air-piercing, or golden Valor fletching feathers at nock end
  fg.set(nockX + px * 0.55, nockY + py * 0.55, goldStyle ? p.goldHi : glowTip ? p.fanStreakCore : p.creamHi);
  fg.set(nockX - px * 0.55, nockY - py * 0.55, goldStyle ? p.goldLit : glowTip ? p.dustLit : p.creamLit);
  fg.set(nockX + ux * 0.7 + px * 0.45, nockY + uy * 0.7 + py * 0.45, goldStyle ? p.goldHi : glowTip ? p.fanStreakCore : p.creamLit);
  fg.set(nockX + ux * 0.7 - px * 0.45, nockY + uy * 0.7 - py * 0.45, goldStyle ? p.goldLit : glowTip ? p.dustLit : p.creamMid);

  // Wooden, pure-white, or golden Valor shaft
  for (let d = 0.2; d <= len - 1.1; d += 0.32) {
    fg.set(nockX + ux * d, nockY + uy * d, goldStyle ? p.goldHi : glowTip ? p.fanStreakCore : p.arrowShaft);
  }

  // Broadhead steel, pure-white, or bright golden Valor tip
  const tipX = nockX + ux * len;
  const tipY = nockY + uy * len;
  fg.set(tipX - ux * 0.9, tipY - uy * 0.9, goldStyle ? p.goldLit : glowTip ? p.dustLit : p.arrowTipMid);
  fg.set(tipX - ux * 0.45 + px * 0.38, tipY - uy * 0.45 + py * 0.38, goldStyle ? p.fanStreakCore : glowTip ? p.fanStreakCore : p.arrowTipHi);
  fg.set(tipX - ux * 0.45 - px * 0.38, tipY - uy * 0.45 - py * 0.38, goldStyle ? p.goldHi : glowTip ? p.dustLit : p.arrowTipMid);
  fg.set(tipX, tipY, goldStyle ? p.fanStreakCore : glowTip ? p.fanStreakCore : p.arrowTipHi);
}

function drawWoodenLongbow(
  fg: ScaledPixelGrid,
  bowHx: number,
  bowHy: number,
  aimDx: number,
  aimDy: number,
  drawHx: number,
  drawHy: number,
  opts: {
    bowScale?: number;
    bowCurveSign?: -1 | 1;
    drawPull?: number;
    nockedCount?: 0 | 1 | 3;
    stringTwang?: number;
    glowTips?: boolean;
    goldArrow?: boolean;
  }
) {
  const p = ARCHER_PAL;
  const mag = Math.hypot(aimDx, aimDy) || 1;
  const ux = aimDx / mag;
  const uy = aimDy / mag;
  // Perpendicular vector along the longbow limbs
  const px = -uy;
  const py = ux;
  const halfSpan = (opts.bowScale ?? 1) * 5.2;
  const pull = opts.drawPull ?? 0;

  // Bow tips flex slightly back when drawn
  const flexBack = pull * 0.95;
  const upperTipX = bowHx + px * halfSpan - ux * (1.8 + flexBack);
  const upperTipY = bowHy + py * halfSpan - uy * (1.8 + flexBack);
  const lowerTipX = bowHx - px * halfSpan - ux * (1.8 + flexBack);
  const lowerTipY = bowHy - py * halfSpan - uy * (1.8 + flexBack);

  // Bowstring (either snapped straight/twanged or pulled into V-shape to draw hand)
  const strMidX =
    pull > 0.05
      ? drawHx
      : (upperTipX + lowerTipX) * 0.5 + ux * (opts.stringTwang ?? 0);
  const strMidY =
    pull > 0.05
      ? drawHy
      : (upperTipY + lowerTipY) * 0.5 + uy * (opts.stringTwang ?? 0);

  fg.line(upperTipX, upperTipY, strMidX, strMidY, p.bowString);
  fg.line(lowerTipX, lowerTipY, strMidX, strMidY, p.bowString);

  // Curved orange-brown wooden longbow stave (quadratic Bezier through bow hand)
  const ctrlX = bowHx + ux * 1.1;
  const ctrlY = bowHy + uy * 1.1;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const bx = mt * mt * lowerTipX + 2 * mt * t * ctrlX + t * t * upperTipX;
    const by = mt * mt * lowerTipY + 2 * mt * t * ctrlY + t * t * upperTipY;
    const isGrip = Math.abs(t - 0.5) < 0.1;
    const col = isGrip
      ? p.beltDark
      : t > 0.25 && t < 0.78
      ? p.bowLit
      : p.bowMid;
    fg.set(bx - ux * 0.35, by - uy * 0.35, p.bowDark);
    fg.set(bx, by, col);
    if (!isGrip) {
      fg.set(bx + ux * 0.3, by + uy * 0.3, p.bowHi);
    }
  }

  // Nocked arrow(s) on the drawn string
  const count = opts.nockedCount ?? 0;
  if (count === 1) {
    drawCreamFeatheredArrow(
      fg,
      strMidX,
      strMidY,
      bowHx - strMidX + ux * 1.5,
      bowHy - strMidY + uy * 1.5,
      6.8 + (1 - pull) * 0.4,
      opts.glowTips,
      opts.goldArrow
    );
  } else if (count === 3) {
    const fanAngles = [-0.21, 0, 0.21];
    const baseA = Math.atan2(bowHy - strMidY + uy * 1.5, bowHx - strMidX + ux * 1.5);
    for (const deltaA of fanAngles) {
      const a = baseA + deltaA;
      drawCreamFeatheredArrow(
        fg,
        strMidX,
        strMidY,
        Math.cos(a),
        Math.sin(a),
        7.0,
        opts.glowTips
      );
    }
  }
}

function drawBackQuiver(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  flipLookX: boolean,
  fullView: boolean
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;

  if (fullView) {
    // N / NE / NW back view: bold diagonal leather quiver strapped across cloak pointing towards NE with tan cuff & 3 cream-feathered arrows
    const isNW = base === 'NE' && flipLookX;
    const botX = bx - (isNW ? 2.1 : 2.3);
    const botY = torsoY + 1.9;
    const topX = bx + (isNW ? 3.6 : 3.1);
    const topY = torsoY - (isNW ? 2.7 : 2.9);
    const dx = topX - botX;
    const dy = topY - botY;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;
    const px = -uy;
    const py = ux;

    // 3 prominent cream-feathered arrows sticking out diagonally
    for (const spread of [-1.05, 0, 1.05]) {
      const baseX = topX + px * spread * 0.65;
      const baseY = topY + py * spread * 0.65;
      const tipX = baseX + ux * 2.8 + px * spread * 0.75;
      const tipY = baseY + uy * 2.8 + py * spread * 0.75;
      fg.line(baseX, baseY, tipX, tipY, p.bowDark);
      fg.line(baseX + ux * 0.8, baseY + uy * 0.8, tipX, tipY, p.arrowShaft);
      fg.ellipse(tipX, tipY, 0.95, 0.78, p.creamMid);
      fg.ellipse(tipX - ux * 0.25, tipY - uy * 0.25, 0.8, 0.62, p.creamHi);
    }

    // Thick brown leather cylinder + tan cuff band near top opening
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const qx = botX + dx * t;
      const qy = botY + dy * t;
      const r = 0.85 + t * 0.45;
      const isBand = t >= 0.66 && t <= 0.88;
      fg.ellipse(qx + 0.2, qy + 0.2, r, r, p.quiverDark);
      fg.ellipse(qx, qy, r * 0.86, r * 0.86, isBand ? p.quiverBand : p.quiverMid);
      if (!isBand) {
        fg.set(qx - px * 0.35, qy - py * 0.35, p.quiverLit);
      }
    }
    fg.ellipse(topX, topY, 1.4, 0.95, p.quiverDark);
    fg.ellipse(topX, topY, 1.15, 0.72, p.quiverBand);
    return;
  }

  // Front view (S): quiver rim & 3 cream-feathered arrows peeking cleanly over shoulder
  if (base === 'S') {
    const qx = bx + 3.6;
    const qy = torsoY - 2.3;
    for (const spread of [-0.95, 0, 0.95]) {
      const fx = qx + 1.5 + spread * 0.85;
      const fy = qy - 2.3 + Math.abs(spread) * 0.25;
      fg.line(qx, qy, fx, fy, p.bowDark);
      fg.ellipse(fx, fy - 0.2, 0.85, 0.68, p.creamHi);
      fg.set(fx + 0.2, fy, p.creamMid);
    }
    fg.ellipse(qx, qy, 1.35, 1.15, p.quiverDark);
    fg.ellipse(qx - 0.1, qy - 0.1, 1.05, 0.88, p.quiverBand);
    return;
  }

  // Side & 3/4 views (SE, SW, E, W): prominent angled leather quiver jutting out behind shoulder/cloak
  const backDir = base === 'E' ? -1 : base === 'W' ? 1 : -fSign;
  const botX = bx + backDir * 2.2;
  const botY = torsoY + 1.9;
  const topX = bx + backDir * 5.2;
  const topY = torsoY - 1.1;
  const dx = topX - botX;
  const dy = topY - botY;
  const mag = Math.hypot(dx, dy) || 1;
  const ux = dx / mag;
  const uy = dy / mag;
  const px = -uy;
  const py = ux;

  // 3 distinct cream-feathered arrows fanned cleanly out the quiver mouth
  for (const spread of [-1.05, 0, 1.05]) {
    const aBaseX = topX + px * spread * 0.65;
    const aBaseY = topY + py * spread * 0.65;
    const aTipX = aBaseX + ux * 2.8 + px * spread * 0.7;
    const aTipY = aBaseY + uy * 2.8 + py * spread * 0.7;
    fg.line(aBaseX, aBaseY, aTipX, aTipY, p.bowDark);
    fg.line(aBaseX + ux * 0.8, aBaseY + uy * 0.8, aTipX, aTipY, p.arrowShaft);
    fg.ellipse(aTipX, aTipY, 0.95, 0.78, p.creamMid);
    fg.ellipse(aTipX - ux * 0.2, aTipY - uy * 0.2, 0.8, 0.62, p.creamHi);
  }

  // Angled leather quiver barrel + tan leather collar band
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const qx = botX + dx * t;
    const qy = botY + dy * t;
    const r = 0.85 + t * 0.48;
    const isBand = t >= 0.64 && t <= 0.88;
    fg.ellipse(qx + 0.15, qy + 0.2, r, r, p.quiverDark);
    fg.ellipse(qx, qy, r * 0.86, r * 0.86, isBand ? p.quiverBand : p.quiverMid);
    if (!isBand) {
      fg.set(qx, qy - 0.3, p.quiverLit);
    }
  }
  fg.ellipse(topX, topY, 1.38, 1.05, p.quiverDark);
  fg.ellipse(topX, topY, 1.05, 0.75, p.quiverBand);
}

function drawBackHairAndCloak(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  cloakShift: number,
  _hairBob: number,
  flipLookX: boolean
) {
  const p = ARCHER_PAL;

  // Cloak cape behind torso (strictly anchored to shoulders on every angle, leaving upper back quiver & arrows crisp)
  if (base === 'E') {
    fg.rect(bx - 4.4 - cloakShift, cy - 1.2, 3.6 + cloakShift, 4.5, p.cloakDeep);
    fg.rect(bx - 3.8 - cloakShift, cy - 1.2, 2.8 + cloakShift, 3.8, p.greenDark);
    fg.line(bx - 4.2 - cloakShift, cy + 2.8, bx - 1.4, cy + 2.8, p.creamMid);
  } else if (base === 'W') {
    fg.rect(bx + 0.8, cy - 1.2, 3.6 + cloakShift, 4.5, p.cloakDeep);
    fg.rect(bx + 1.0, cy - 1.2, 2.8 + cloakShift, 3.8, p.greenDark);
    fg.line(bx + 1.4, cy + 2.8, bx + 4.2 + cloakShift, cy + 2.8, p.creamMid);
  } else if (base === 'SE') {
    const xPos = flipLookX ? bx + 1.8 : bx - 4.4 - cloakShift;
    fg.rect(xPos, cy - 1.2, 2.8 + cloakShift, 4.5, p.cloakDeep);
    fg.rect(xPos + (flipLookX ? 0 : 0.4), cy - 1.2, 2.2 + cloakShift, 3.8, p.greenDark);
    fg.line(xPos, cy + 2.8, xPos + 2.5 + cloakShift, cy + 2.8, p.creamMid);
  } else if (base === 'S') {
    // Subtle shoulder cloak peeking cleanly behind left & right hips with cream edge
    fg.rect(bx - 5.1, cy - 1.5, 2.2, 4.4, p.cloakDeep);
    fg.rect(bx + 2.9, cy - 1.5, 2.2, 4.4, p.cloakDeep);
    fg.set(bx - 4.6, cy + 2.5, p.creamMid);
    fg.set(bx + 4.5, cy + 2.5, p.creamMid);
  }
}

function drawArcherHead(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hTilt: number,
  hairBob: number,
  opts: ArcherPoseOpts,
  flipLookX: boolean
) {
  const p = ARCHER_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(hx);
  const hpy = fg.sy(hy + hTilt);
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  if (base === 'S') {
    // High swept ponytail peeking above crown
    drawHighPonytail(g, base, hpx, hpy, hairBob, flipLookX);

    // Pointed elf ears peeking cleanly left & right
    drawPointedElfEar(fg, hx - 4.9, hy + 0.35 + hTilt, -1, false);
    drawPointedElfEar(fg, hx + 4.9, hy + 0.35 + hTilt, 1, false);

    // Sculpted hair crown (chunky Knight-proportioned chibi head)
    g.squircle(hpx, hpy - 2.5, 13.3, 10.2, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 4.5, 11.8, 7.7, p.hairLit, 2.8);
    g.squircle(hpx, hpy - 7.3, 8.3, 3.7, p.hairHi, 2.7);

    // Sculpted elf face with defined cheekbones and tapered chin
    g.taperedJaw(hpx, hpy - 3.0, 9.4, 4.5, 10.7, p.skinMid);
    g.taperedJaw(hpx, hpy - 2.7, 8.8, 4.0, 10.0, p.skinLit);
    g.taperedJaw(hpx, hpy + 0.25, 6.8, 3.2, 6.2, p.skinHi);

    // Expressive emerald elf eyes + clean brows
    const eyeY = hpy + 1.8;
    const eyeH = surprised ? 4.5 : 3.5;
    g.line(hpx - 6.2, eyeY - 2.4, hpx - 2.5, eyeY - 2.4, p.hairDark);
    g.line(hpx + 2.5, eyeY - 2.4, hpx + 6.2, eyeY - 2.4, p.hairDark);
    g.rect(hpx - 6.2, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
    g.rect(hpx - 4.9, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
    g.set(hpx - 3.8, eyeY, p.eyeDark);
    g.set(hpx - 5.0, eyeY - 1.2, p.eyeWhite);

    if (opts.wink) {
      g.line(hpx + 2.5, eyeY + 0.6, hpx + 6.2, eyeY + 0.6, p.eyeDark);
      g.set(hpx + 5.4, eyeY - 0.4, p.eyeDark);
    } else {
      g.rect(hpx + 2.5, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
      g.rect(hpx + 2.5, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
      g.set(hpx + 3.8, eyeY, p.eyeDark);
      g.set(hpx + 2.5, eyeY - 1.2, p.eyeWhite);
    }

    // Subtle rosy cheeks & smile/surprise mouth
    g.set(hpx - 6.2, eyeY + 3.6, p.skinMid);
    g.set(hpx + 6.2, eyeY + 3.6, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 6.1, 1.6, 1.7, p.skinDark);
    } else if (opts.happySmile) {
      g.line(hpx - 1.7, hpy + 5.7, hpx, hpy + 6.4, p.skinDark);
      g.line(hpx, hpy + 6.4, hpx + 1.7, hpy + 5.7, p.skinDark);
    } else {
      g.line(hpx - 1.3, hpy + 6.0, hpx + 1.3, hpy + 6.0, p.skinDark);
    }

    // Swept bangs framing face & short side locks tucked cleanly above shoulders
    drawBlondeHairLock(g, hpx - 8.2, hpy - 4.9, hpx - 10.4, hpy + 3.8, 2.3, false);
    drawBlondeHairLock(g, hpx + 8.2, hpy - 4.9, hpx + 10.4, hpy + 3.8, 2.3, false);
    drawBlondeHairLock(g, hpx - 5.5, hpy - 8.4, hpx - 7.9, hpy - 0.6, 2.45, true);
    drawBlondeHairLock(g, hpx - 1.0, hpy - 9.0, hpx - 3.0, hpy - 1.4, 2.45, true);
    drawBlondeHairLock(g, hpx + 3.2, hpy - 8.8, hpx + 5.9, hpy - 1.0, 2.35, true);

    // Double green leaf tie perched at ponytail base on upper-left crown
    drawGreenLeafAccessory(fg, hx - 2.7, hy - 3.2 + hTilt, -1, 1.12);
  } else if (base === 'SE') {
    // Draw voluminous swept-back ponytail behind head crown first
    drawHighPonytail(g, base, hpx, hpy, hairBob, flipLookX);

    g.squircle(hpx - 0.6 * fSign, hpy - 2.5, 12.3, 10.0, p.hairMid, 2.9);
    g.squircle(hpx - 0.4 * fSign, hpy - 4.5, 10.8, 7.5, p.hairLit, 2.8);
    g.squircle(hpx - 0.6 * fSign, hpy - 7.2, 7.3, 3.5, p.hairHi, 2.7);

    const fCx = hpx + 3.5 * fSign;
    g.taperedJaw(fCx + 0.5 * fSign, hpy - 2.7, 8.0, 3.7, 10.5, p.skinMid);
    g.taperedJaw(fCx + 0.6 * fSign, hpy - 2.5, 7.4, 3.2, 9.8, p.skinLit);
    g.taperedJaw(fCx + 0.9 * fSign, hpy + 0.25, 5.5, 2.5, 5.9, p.skinHi);

    const eyeY = hpy + 1.7;
    const eyeH = surprised ? 4.5 : 3.5;
    const nearEyeX = fCx + 2.9 * fSign;
    const farEyeX = fCx - 3.6 * fSign;
    g.line(nearEyeX - 1.7, eyeY - 2.4, nearEyeX + 1.7, eyeY - 2.4, p.hairDark);
    g.line(farEyeX - 1.7, eyeY - 2.4, farEyeX + 1.7, eyeY - 2.4, p.hairDark);
    if (opts.wink) {
      g.line(nearEyeX - 1.7, eyeY + 0.6, nearEyeX + 1.7, eyeY + 0.6, p.eyeDark);
      g.set(nearEyeX + 1.1 * fSign, eyeY - 0.3, p.eyeDark);
    } else {
      g.rect(nearEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
      g.rect(nearEyeX - (flipLookX ? 1.7 : 0), eyeY - 1.2, 2.0, eyeH, p.eyeIris);
      g.set(nearEyeX - (flipLookX ? 1.1 : -0.5), eyeY - 1.2, p.eyeWhite);
    }
    g.rect(farEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
    g.rect(farEyeX - (flipLookX ? 1.7 : 0), eyeY - 1.2, 2.0, eyeH, p.eyeIris);
    g.set(farEyeX - (flipLookX ? 1.1 : -0.5), eyeY - 1.2, p.eyeWhite);

    if (surprised) {
      g.ellipse(fCx + 1.4 * fSign, hpy + 6.0, 1.35, 1.6, p.skinDark);
    } else if (opts.happySmile) {
      g.line(fCx + 0.1 * fSign, hpy + 5.7, fCx + 1.2 * fSign, hpy + 6.4, p.skinDark);
      g.line(fCx + 1.2 * fSign, hpy + 6.4, fCx + 2.3 * fSign, hpy + 5.7, p.skinDark);
    } else {
      g.line(fCx + 0.25 * fSign, hpy + 5.9, fCx + 2.1 * fSign, hpy + 5.9, p.skinDark);
    }

    // Front swept bangs + cheek lock + pointed elf ear & double leaf ponytail tie
    drawBlondeHairLock(g, hpx - 4.1 * fSign, hpy - 5.4, hpx - 5.1 * fSign, hpy + 5.2, 2.3, true);
    drawBlondeHairLock(g, fCx - 2.0 * fSign, hpy - 8.4, fCx - 4.0 * fSign, hpy - 0.6, 2.45, true);
    drawBlondeHairLock(g, fCx + 2.5 * fSign, hpy - 8.0, fCx + 5.1 * fSign, hpy - 1.2, 2.2, true);
    drawPointedElfEar(fg, hx - 3.0 * fSign, hy + 0.25 + hTilt, (-fSign) as -1 | 1, false);
    drawGreenLeafAccessory(fg, hx - 1.9 * fSign, hy - 2.25 + hTilt, (-fSign) as -1 | 1, 1.24);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    // Draw voluminous swept-back ponytail behind head crown first
    drawHighPonytail(g, base, hpx, hpy, hairBob, flipLookX);

    g.squircle(hpx - 1.5 * pDir, hpy - 2.5, 11.5, 9.7, p.hairMid, 2.9);
    g.squircle(hpx - 1.0 * pDir, hpy - 4.5, 10.0, 7.2, p.hairLit, 2.8);
    g.squircle(hpx - 1.2 * pDir, hpy - 7.2, 6.8, 3.4, p.hairHi, 2.7);

    const fCx = hpx + 5.8 * pDir;
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 2.7, 6.1, 2.9, 10.3, p.skinMid);
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 2.5, 5.6, 2.5, 9.7, p.skinLit);

    const eyeY = hpy + 1.7;
    const eyeX = fCx + 0.4 * pDir;
    g.line(eyeX - 1.6, eyeY - 2.4, eyeX + 1.6, eyeY - 2.4, p.hairDark);
    if (opts.wink) {
      g.line(eyeX - 1.6, eyeY + 0.6, eyeX + 1.6, eyeY + 0.6, p.eyeDark);
      g.set(eyeX - 1.1 * pDir, eyeY - 0.3, p.eyeDark);
    } else {
      g.rect(eyeX - 1.6, eyeY - 1.2, 3.2, surprised ? 4.5 : 3.5, p.eyeWhite);
      g.rect(eyeX + (pDir > 0 ? -0.1 : -1.5), eyeY - 1.2, 1.75, surprised ? 4.5 : 3.5, p.eyeIris);
      g.set(eyeX + (pDir > 0 ? 0 : -1.1), eyeY - 1.2, p.eyeWhite);
    }

    drawBlondeHairLock(g, hpx - 1.4 * pDir, hpy - 5.4, hpx - 1.75 * pDir, hpy + 5.2, 2.3, true);
    drawBlondeHairLock(g, fCx - 1.6 * pDir, hpy - 7.9, fCx + 2.1 * pDir, hpy - 1.5, 2.2, true);
    drawPointedElfEar(fg, hx - 2.4 * pDir, hy + 0.25 + hTilt, (-pDir) as -1 | 1, false);
    drawGreenLeafAccessory(fg, hx - 1.75 * pDir, hy - 2.35 + hTilt, (-pDir) as -1 | 1, 1.28);
  } else if (base === 'NE') {
    drawPointedElfEar(fg, hx + 4.4 * fSign, hy + 0.25 + hTilt, fSign as -1 | 1, false);
    drawPointedElfEar(fg, hx - 4.7 * fSign, hy + 0.25 + hTilt, (-fSign) as -1 | 1, true);

    g.squircle(hpx - 0.5 * fSign, hpy - 2.4, 12.3, 10.0, p.hairMid, 2.9);
    g.squircle(hpx - 0.6 * fSign, hpy - 4.4, 10.5, 7.4, p.hairLit, 2.8);
    g.squircle(hpx - 1.0 * fSign, hpy - 7.2, 7.0, 3.4, p.hairHi, 2.7);
    drawHighPonytail(g, base, hpx, hpy, hairBob, flipLookX);
    drawGreenLeafAccessory(fg, hx - 1.35 * fSign, hy - 2.6 + hTilt, (-fSign) as -1 | 1, 1.24);
  } else {
    // N: back of head with gathered high blonde ponytail & double green leaf tie
    drawPointedElfEar(fg, hx - 5.0, hy + 0.25 + hTilt, -1, false);
    drawPointedElfEar(fg, hx + 5.0, hy + 0.25 + hTilt, 1, false);

    g.squircle(hpx, hpy - 2.4, 13.3, 10.2, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 4.4, 11.5, 7.5, p.hairLit, 2.8);
    g.squircle(hpx, hpy - 7.2, 7.5, 3.5, p.hairHi, 2.7);
    drawHighPonytail(g, base, hpx, hpy, hairBob, flipLookX);
    drawGreenLeafAccessory(fg, hx - 0.6, hy - 2.6 + hTilt, -1, 1.24);
  }
}

interface BowHandPose {
  bowHx: number;
  bowHy: number;
  aimDx: number;
  aimDy: number;
  drawHx: number;
  drawHy: number;
  bowBehind: boolean;
  drawBehind: boolean;
  drawPull: number;
  nockedCount: 0 | 1 | 3;
  heldIdleArrow: boolean;
  stringTwang: number;
  glowTips: boolean;
  goldArrow?: boolean;
}

function getArcherBowPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  opts: ArcherPoseOpts,
  flipLookX: boolean
): BowHandPose {
  const fSign = flipLookX ? -1 : 1;
  const mode = opts.bowMode ?? 'lowered';
  const pull = opts.drawPull ?? 0;

  // Canonical forward aim vector for each facing
  const aimDx =
    base === 'S'
      ? 0
      : base === 'N'
      ? 0.28
      : base === 'E'
      ? 1.0
      : base === 'W'
      ? -1.0
      : base === 'SE'
      ? 0.9 * fSign
      : 0.88 * fSign;
  const aimDy =
    base === 'S'
      ? 1.0
      : base === 'N'
      ? -0.96
      : base === 'E' || base === 'W'
      ? 0.0
      : base === 'SE'
      ? 0.44
      : -0.47;

  if (mode === 'lowered') {
    // Bow lowered comfortably in bow hand with free draw hand (no arrow visible when not attacking)
    if (base === 'S') {
      return {
        bowHx: bx - 4.7,
        bowHy: torsoY + 1.4,
        aimDx: -0.78,
        aimDy: 0.62,
        drawHx: bx + 4.6,
        drawHy: torsoY + 1.5,
        bowBehind: false,
        drawBehind: false,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: false,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'SE') {
      return {
        bowHx: bx + 4.3 * fSign,
        bowHy: torsoY + 1.3,
        aimDx: 0.82 * fSign,
        aimDy: 0.57,
        drawHx: bx - 4.1 * fSign,
        drawHy: torsoY + 1.6,
        bowBehind: false,
        drawBehind: false,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: false,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'E' || base === 'W') {
      const pDir = base === 'E' ? 1 : -1;
      const isWest = base === 'W';
      return {
        bowHx: bx + 3.8 * pDir,
        bowHy: torsoY + 1.4,
        aimDx: 0.85 * pDir,
        aimDy: 0.52,
        drawHx: bx - 1.4 * pDir,
        drawHy: torsoY + 1.8,
        bowBehind: isWest,
        drawBehind: !isWest,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: false,
        stringTwang: 0,
        glowTips: false,
      };
    }
    if (base === 'NE') {
      return {
        bowHx: bx + 4.3 * fSign,
        bowHy: torsoY + 1.1,
        aimDx: 0.85 * fSign,
        aimDy: 0.52,
        drawHx: bx - 4.0 * fSign,
        drawHy: torsoY + 1.5,
        bowBehind: true,
        drawBehind: true,
        drawPull: 0,
        nockedCount: 0,
        heldIdleArrow: false,
        stringTwang: 0,
        glowTips: false,
      };
    }
    // N
    return {
      bowHx: bx - 4.6,
      bowHy: torsoY + 1.2,
      aimDx: -0.82,
      aimDy: 0.57,
      drawHx: bx + 4.5,
      drawHy: torsoY + 1.4,
      bowBehind: true,
      drawBehind: true,
      drawPull: 0,
      nockedCount: 0,
      heldIdleArrow: false,
      stringTwang: 0,
      glowTips: false,
    };
  }

  if (mode === 'upAim' || mode === 'upRelease') {
    const isUpRel = mode === 'upRelease';
    const sideShift =
      base === 'S'
        ? -3.8
        : base === 'N'
        ? 4.0
        : base === 'E'
        ? 3.8
        : base === 'W'
        ? -3.8
        : 3.6 * fSign;
    const bowHx = bx + sideShift;
    const bowHy = torsoY - 4.6;
    const pullBack = isUpRel ? 0 : 1.1 + pull * 2.4;
    return {
      bowHx,
      bowHy,
      aimDx: 0.05 * (sideShift >= 0 ? 1 : -1),
      aimDy: -1.0,
      drawHx: bowHx - 0.15 * (sideShift >= 0 ? 1 : -1),
      drawHy: bowHy + pullBack,
      bowBehind: false,
      drawBehind: base === 'N' || base === 'NE',
      drawPull: isUpRel ? 0 : pull,
      nockedCount: isUpRel ? 0 : 1,
      heldIdleArrow: false,
      stringTwang: isUpRel ? 1.1 : 0,
      glowTips: Boolean(opts.goldArrow),
      goldArrow: Boolean(opts.goldArrow),
    };
  }

  if (mode === 'twirl') {
    const twirlAng = opts.bowTwirlRad ?? 0.9;
    const bowHx =
      base === 'S'
        ? bx - 4.8
        : base === 'N'
        ? bx + 4.6
        : base === 'E'
        ? bx + 4.2
        : base === 'W'
        ? bx - 4.2
        : bx + 4.4 * fSign;
    const bowHy = torsoY - 0.4;
    return {
      bowHx,
      bowHy,
      aimDx: Math.cos(twirlAng),
      aimDy: Math.sin(twirlAng),
      drawHx: bx + (bowHx <= bx ? 4.4 : -4.4),
      drawHy: torsoY + 1.2,
      bowBehind: base === 'N' || base === 'NE',
      drawBehind: base === 'N' || base === 'NE',
      drawPull: 0,
      nockedCount: 0,
      heldIdleArrow: false,
      stringTwang: 0,
      glowTips: false,
    };
  }

  // Raised aiming / drawing / releasing pose
  const isTri = mode === 'triAim' || mode === 'triRelease';
  const isRelease = mode === 'release' || mode === 'triRelease';
  const bowRaiseY = torsoY - 1.1;
  const bowHx =
    base === 'S'
      ? bx - 0.3
      : base === 'N'
      ? bx + 4.2
      : base === 'E'
      ? bx + 5.2
      : base === 'W'
      ? bx - 5.2
      : bx + 4.7 * fSign;
  const bowHy =
    base === 'S'
      ? torsoY + 1.6
      : base === 'N'
      ? bowRaiseY - 0.5
      : bowRaiseY;

  const anchorBack = isRelease ? 1.8 : 1.0 + pull * 3.1;
  const drawHx =
    base === 'S'
      ? isRelease
        ? bx + 1.1
        : bowHx
      : base === 'N'
      ? bx - 2.6 - pull * 1.1
      : bowHx - aimDx * anchorBack;
  const drawHy =
    base === 'S'
      ? bowHy - anchorBack
      : base === 'N'
      ? bowRaiseY - 0.5
      : bowHy - aimDy * anchorBack - 0.2;

  return {
    bowHx,
    bowHy,
    aimDx,
    aimDy,
    drawHx,
    drawHy,
    bowBehind: base === 'N' || base === 'NE' || base === 'W',
    drawBehind: base === 'N' || base === 'NE',
    drawPull: isRelease ? 0 : pull,
    nockedCount: isRelease ? 0 : mode === 'raise' ? 1 : isTri ? 3 : 1,
    heldIdleArrow: false,
    stringTwang: opts.stringTwang ?? (isRelease ? 0.9 : 0),
    glowTips: isTri && pull >= 0.85,
  };
}

/**
 * Returns the pixel offset from Archer's ground/unit anchor (caster.x, caster.y)
 * to the front of her raised bow stave during Super frames, matching drawArcherDirectional pixel-for-pixel.
 */
export function getArcherSuperBowTipOffset(
  dir: Direction8,
  rawFrame: number,
  unitScale: number,
  anchorYRatio = 0.64
): { dxPx: number; dyPx: number } {
  const maxF = 12;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  // Lock position at frame 7 release once arrows have been loosed (frames 7..11)
  const evalFrame = frame <= 7 ? frame : 7;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const BASE_CY = 20;

  let offX = 0;
  let offY = 0;
  let squash = false;
  let bowMode: ArcherPoseOpts['bowMode'] = 'lowered';
  let drawPull = 0;

  if (evalFrame === 0) {
    bowMode = 'triAim';
    drawPull = 0.22;
  } else if (evalFrame === 1) {
    offX = -0.25;
    bowMode = 'triAim';
    drawPull = 0.45;
    squash = true;
  } else if (evalFrame === 2) {
    offX = -0.55;
    bowMode = 'triAim';
    drawPull = 0.72;
    squash = true;
  } else if (evalFrame === 3) {
    offX = -0.85;
    bowMode = 'triAim';
    drawPull = 0.94;
    squash = true;
  } else if (evalFrame === 4) {
    offX = -1.1;
    bowMode = 'triAim';
    drawPull = 1.0;
    squash = true;
  } else if (evalFrame === 5) {
    offX = -1.25;
    offY = -0.15;
    bowMode = 'triAim';
    drawPull = 1.0;
    squash = true;
  } else if (evalFrame === 6) {
    offX = -1.4;
    offY = 0.15;
    bowMode = 'triAim';
    drawPull = 1.0;
    squash = true;
  } else {
    offX = -2.1;
    offY = 0.4;
    bowMode = 'triRelease';
    squash = true;
  }

  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = base === 'N' || base === 'S' ? 0 : Math.sign(Math.cos(rad));
  const dirForwardY =
    base === 'S'
      ? 1
      : base === 'N'
      ? -1
      : base === 'E' || base === 'W'
      ? 0
      : base === 'SE'
      ? 0.5
      : -0.5;
  const dx = offX * dirForwardX;
  const dy = offY + offX * dirForwardY * 0.45;
  const bx = 16 + dx;
  const torsoY = BASE_CY + dy + (squash ? 1 : 0);

  const flipLookX = dir === 'SW' || dir === 'NW';
  const bowPose = getArcherBowPose(base, bx, torsoY, { bowMode, drawPull }, flipLookX);
  const mag = Math.hypot(bowPose.aimDx, bowPose.aimDy) || 1;
  const bowTipX = bowPose.bowHx + (bowPose.aimDx / mag) * 0.85;
  const bowTipY = bowPose.bowHy + (bowPose.aimDy / mag) * 0.85;

  const pxPerBp = (SPRITE_SIZE * unitScale) / 32;
  return {
    dxPx: (bowTipX - 16) * pxPerBp,
    dyPx: (bowTipY - 32 * anchorYRatio) * pxPerBp,
  };
}

function drawStandingArcher(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: ArcherPoseOpts,
  flipLookX = false
) {
  const p = ARCHER_PAL;
  const fSign = flipLookX ? -1 : 1;
  const legL = opts.legL ?? 0;
  const legR = opts.legR ?? 0;
  const hairBob = opts.hairBob ?? 0;
  const cloakShift = opts.cloakSway ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const drooping = Boolean(opts.dangling && !opts.armsUp && opts.faceMood !== 'surprised');
  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = drooping ? 2 : grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  const torsoY = cy + squashOffset;
  const legTopY = torsoY + 2.3;

  const bowPose = getArcherBowPose(base, bx, torsoY, opts, flipLookX);
  const shLeftX = base === 'E' || base === 'W' ? bx - 0.5 : bx - 3.5;
  const shRightX = base === 'E' || base === 'W' ? bx + 0.5 : bx + 3.5;
  const shY = torsoY - 1.0;

  // Bow shoulder vs draw shoulder assignment (never crosses)
  const bowIsViewerLeft = bowPose.bowHx <= bx;
  const bowShX = bowIsViewerLeft ? shLeftX : shRightX;
  const drawShX = bowIsViewerLeft ? shRightX : shLeftX;

  const isNorthView = base === 'N' || base === 'NE';
  const outSign = base === 'E' ? 1 : base === 'W' ? -1 : leftOnViewerLeft ? 1 : -1;
  const grabOffShX =
    base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.5 : bx - 3.5;
  const grabOffHandX = grabOffShX + legSwing * 1.25 + outSign * 0.65;
  const grabOffHandY = cy + 3.8;
  const grabBowHx = grabOffHandX + outSign * 0.25 + sw * 0.45;
  const grabBowHy = grabOffHandY + 0.7;

  // 1. ANGLED BACK QUIVER (drawn behind cloak/torso on side & 3/4 views so tube, tan band & 3 arrows protrude cleanly)
  if (base !== 'N' && base !== 'NE') {
    drawBackQuiver(fg, base, bx, torsoY, flipLookX, false);
  }

  // 1b. BACK CLOAK CAPE
  drawBackHairAndCloak(fg, base, bx, torsoY, cloakShift, hairBob, flipLookX);

  // 2. BACK-LAYER ARMS / BOW (drawn before legs/boots, torso, cloak & quiver so body and feet block the bow in N/NE/NW and W)
  if (grab && (isNorthView || base === 'W')) {
    drawArcherArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, true, 'dangle');
    drawWoodenLongbow(
      fg,
      grabBowHx,
      grabBowHy,
      outSign * 0.76 + sw * 0.46,
      0.64,
      grabBowHx,
      grabBowHy,
      {
        bowScale: 0.92,
        drawPull: 0,
        nockedCount: 0,
      }
    );
  } else if (opts.armsUp && (isNorthView || base === 'W')) {
    if (base === 'W') {
      drawArcherArm(fg, bx - 0.5, shY, bx - 4.4, torsoY - 6.5, -0.5, true);
      drawWoodenLongbow(fg, bx - 4.4, torsoY - 6.5, -0.5, -0.86, bx - 4.4, torsoY - 6.5, {
        bowScale: 0.92,
        drawPull: 0,
        nockedCount: 0,
      });
    } else {
      drawArcherArm(fg, bx - 3.5, shY, bx - 5.1, torsoY - 6.5, -0.5, true);
      drawArcherArm(fg, bx + 3.5, shY, bx + 5.1, torsoY - 6.5, 0.5, true);
      drawWoodenLongbow(fg, bx - 5.1, torsoY - 6.5, -0.5, -0.86, bx - 5.1, torsoY - 6.5, {
        bowScale: 0.92,
        drawPull: 0,
        nockedCount: 0,
      });
    }
  } else if (!grab && !opts.armsUp && !opts.sitting) {
    if (bowPose.bowBehind) {
      drawArcherArm(fg, bowShX, shY, bowPose.bowHx, bowPose.bowHy, bowIsViewerLeft ? -0.5 : 0.5, true);
      drawWoodenLongbow(fg, bowPose.bowHx, bowPose.bowHy, bowPose.aimDx, bowPose.aimDy, bowPose.drawHx, bowPose.drawHy, {
        drawPull: bowPose.drawPull,
        nockedCount: bowPose.nockedCount,
        stringTwang: bowPose.stringTwang,
        glowTips: bowPose.glowTips,
        goldArrow: bowPose.goldArrow,
      });
    }
    if (bowPose.drawBehind) {
      drawArcherArm(fg, drawShX, shY, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.5 : -0.5, true);
      if (bowPose.heldIdleArrow) {
        drawCreamFeatheredArrow(fg, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.35 : -0.35, 0.94, 5.2);
      }
    }
  }

  // 3. SLIM LEGS & CUFFED BROWN BOOTS (or seated campfire log + leaning wooden longbow)
  const drawLeaningArcherBow = (logY: number) => {
    const isWest = base === 'W' || (flipLookX && (base === 'SE' || base === 'NE'));
    const bowSide = isWest ? 1 : -1;
    const bhx = bx + bowSide * 5.8;
    const bhy = logY - 1.2;
    drawWoodenLongbow(fg, bhx, bhy, bowSide * 0.94, -0.34, bhx, bhy, {
      bowScale: 0.9,
      drawPull: 0,
      nockedCount: 0,
    });
  };

  if (opts.sitting) {
    const logY = opts.sitLogY ?? 23.8;
    if (isNorthView) {
      fg.rect(bx - 3, logY + 0.9, 2, 1.8, p.bootDark);
      fg.rect(bx + 2, logY + 0.9, 2, 1.8, p.bootDark);
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningArcherBow(logY);
    } else {
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      drawLeaningArcherBow(logY);
      const fwdX = base === 'E' ? 1.4 : base === 'W' ? -1.4 : base === 'SE' ? 0.65 * fSign : 0;
      if (base === 'S') {
        fg.rect(bx - 3.1, logY - 0.7, 2.0, 1.7, p.leggingsLit);
        fg.rect(bx - 3.1, logY + 0.8, 2.0, 0.7, p.bootCuff);
        fg.rect(bx - 3.1, logY + 1.4, 2.0, 1.4, p.bootMid);

        fg.rect(bx + 1.3, logY - 0.7, 2.0, 1.7, p.leggingsDark);
        fg.rect(bx + 1.3, logY + 0.8, 2.0, 0.7, p.bootCuff);
        fg.rect(bx + 1.3, logY + 1.4, 2.0, 1.4, p.bootDark);
      } else if (base === 'SE') {
        const farX = flipLookX ? bx + 1.1 : bx - 3.1;
        const nearX = flipLookX ? bx - 2.7 : bx + 0.7;
        fg.rect(farX + fwdX * 0.5, logY - 0.7, 2.0, 1.7, p.leggingsDark);
        fg.rect(farX + fwdX * 0.5, logY + 1.0, 2.0, 1.8, p.bootDark);

        fg.rect(nearX + fwdX, logY - 0.6, 2.0, 1.7, p.leggingsLit);
        fg.rect(nearX + fwdX, logY + 0.9, 2.0, 0.7, p.bootCuff);
        fg.rect(nearX + fwdX, logY + 1.5, 2.0, 1.4, p.bootMid);
      } else {
        const backX = base === 'W' ? bx + 0.4 : bx - 2.4;
        const frontX = base === 'W' ? bx - 1.9 : bx - 0.1;
        fg.rect(backX + fwdX * 0.6, logY - 0.7, 2.0, 1.7, p.leggingsDark);
        fg.rect(backX + fwdX * 0.6, logY + 1.0, 2.0, 1.8, p.bootDark);

        fg.rect(frontX + fwdX, logY - 0.6, 2.0, 1.7, p.leggingsLit);
        fg.rect(frontX + fwdX, logY + 0.9, 2.0, 0.7, p.bootCuff);
        fg.rect(frontX + fwdX, logY + 1.5, 2.0, 1.4, p.bootMid);
        fg.set(frontX + fwdX + (base === 'W' ? -0.6 : 1.8), logY + 2.4, p.bootLit);
      }
    }
  } else if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx + 2 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsDark);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2.3, p.leggingsLit);
      fg.rect(bx + 1 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, legTopY, 2, 1.8, p.leggingsLit);
    fg.rect(bx - 3.5, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx - 3.5, legTopY + 1.8, 2, 1.2, p.bootMid);
    fg.rect(bx + 1.8, legTopY, 2, 1.8, p.leggingsDark);
    fg.rect(bx + 1.8, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx + 1.8, legTopY + 1.8, 2, 1.2, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legL));
    const rFootY = Math.min(26.4, legTopY + 2.8 + Math.min(0, legR));
    fg.rect(bx - 3, legTopY, 2, Math.max(1.5, lFootY - legTopY - 0.9), p.leggingsLit);
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, p.bootMid);

    fg.rect(bx + 2, legTopY, 2, Math.max(1.5, rFootY - legTopY - 0.9), p.leggingsDark);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, p.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3 + legL;
    const rx = bx + legR;
    fg.rect(rx, legTopY, 2, 2.0, p.leggingsDark);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(lx, legTopY, 2, 2.0, p.leggingsLit);
    fg.rect(lx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(lx - 0.6, legTopY + 2.5, p.bootLit);
  } else {
    const lx = bx - 2 + legL;
    const rx = bx + 1 + legR;
    fg.rect(lx, legTopY, 2, 2.0, p.leggingsDark);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(rx, legTopY, 2, 2.0, p.leggingsLit);
    fg.rect(rx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootMid);
    fg.set(rx + 1.6, legTopY + 2.5, p.bootLit);
  }

  // 4. FOREST-GREEN TUNIC WITH CREAM TRIM & BROWN BELT WITH ROUND GOLD BUCKLE
  const torsoH = opts.squash ? 2.6 : opts.stretch ? 3.3 : 3.0;
  if (base === 'S' || base === 'N') {
    const torsoW = opts.squash ? 4.9 : 4.3;
    fg.ellipse(bx, torsoY + 0.5, torsoW, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx, torsoY + 0.1, torsoW - 0.3, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx - 0.5, torsoY - 0.6, torsoW - 1.4, torsoH - 1.2, p.greenLit);
    // Tunic cream bottom trim
    fg.line(bx - 3.6, torsoY + 2.4, bx + 3.6, torsoY + 2.4, p.creamLit);
    if (base === 'S') {
      // Cream V-neck tunic trim & shoulder cloak drape
      fg.line(bx - 2.0, torsoY - 1.8, bx, torsoY + 0.2, p.creamHi);
      fg.line(bx + 2.0, torsoY - 1.8, bx, torsoY + 0.2, p.creamHi);
    }
    // Brown belt & round gold buckle
    fg.rect(bx - 3.9, torsoY + 1.3, 7.8, 0.9, p.beltLit);
    fg.line(bx - 3.7, torsoY + 2.0, bx + 3.7, torsoY + 2.0, p.beltDark);
    if (base === 'S') {
      fg.ellipse(bx, torsoY + 1.75, 1.05, 1.05, p.goldDark);
      fg.ellipse(bx, torsoY + 1.65, 0.78, 0.78, p.goldLit);
      fg.set(bx - 0.3, torsoY + 1.45, p.goldHi);
    }
  } else if (base === 'SE' || base === 'NE') {
    const faceSign = fSign;
    fg.ellipse(bx, torsoY + 0.5, 4.1, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx + 0.3 * faceSign, torsoY + 0.1, 3.8, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx - 0.2 * faceSign, torsoY - 0.6, 2.7, 1.7, p.greenLit);
    fg.line(bx - 3.2, torsoY + 2.4, bx + 3.2, torsoY + 2.4, p.creamLit);
    if (base === 'SE') {
      fg.line(bx - 0.8 * faceSign, torsoY - 1.7, bx + 1.1 * faceSign, torsoY + 0.2, p.creamHi);
    }
    fg.rect(bx - 3.5, torsoY + 1.3, 7.0, 0.9, p.beltLit);
    fg.line(bx - 3.3, torsoY + 2.0, bx + 3.3, torsoY + 2.0, p.beltDark);
    if (base === 'SE') {
      const bkX = bx + 1.2 * faceSign;
      fg.ellipse(bkX, torsoY + 1.75, 0.95, 0.95, p.goldDark);
      fg.ellipse(bkX, torsoY + 1.65, 0.7, 0.7, p.goldLit);
      fg.set(bkX - 0.25, torsoY + 1.45, p.goldHi);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    fg.ellipse(bx, torsoY + 0.5, 3.5, torsoH + 0.2, p.greenDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.1, 3.2, torsoH - 0.1, p.greenMid);
    fg.ellipse(bx + 0.2 * pDir, torsoY - 0.6, 2.3, 1.7, p.greenLit);
    fg.line(bx - 2.9, torsoY + 2.4, bx + 2.9, torsoY + 2.4, p.creamLit);
    fg.rect(bx - 3.1, torsoY + 1.3, 6.2, 0.9, p.beltLit);
    fg.line(bx - 2.9, torsoY + 2.0, bx + 2.9, torsoY + 2.0, p.beltDark);
    const bkX = bx + 1.8 * pDir;
    fg.ellipse(bkX, torsoY + 1.75, 0.85, 0.85, p.goldDark);
    fg.ellipse(bkX, torsoY + 1.65, 0.62, 0.62, p.goldLit);
  }

  // N / NE back cloak & shoulder mantle drape
  if (base === 'N' || base === 'NE') {
    const cw = base === 'N' ? 4.4 : 4.0;
    fg.ellipse(bx, torsoY + 0.4 + hairBob * 0.15, cw, 2.8, p.greenDark);
    fg.ellipse(bx, torsoY - 0.1, cw - 0.6, 2.2, p.greenMid);
    fg.grid.line(
      fg.sx(bx - cw + 0.9),
      fg.sy(torsoY + 2.65),
      fg.sx(bx + cw - 0.9),
      fg.sy(torsoY + 2.65),
      p.creamMid
    );
  }

  // Green cloak mantle drape over shoulders (clean green collar, gold clasp in front; quiver sits over cloak on N/NE)
  const collarY = torsoY - 1.9 + stretchOffset * 0.5;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.5 : 4.2, 1.15, p.greenDark);
  fg.ellipse(bx, collarY - 0.15, base === 'E' || base === 'W' ? 2.8 : 3.4, 0.75, p.greenMid);
  if (base === 'S' || base === 'SE') {
    const claspX = base === 'S' ? bx : bx + 1.3 * fSign;
    fg.ellipse(claspX, collarY + 0.55, 0.72, 0.72, p.goldDark);
    fg.ellipse(claspX, collarY + 0.45, 0.48, 0.48, p.goldLit);
  }

  if (base === 'N' || base === 'NE') {
    drawBackQuiver(fg, base, bx, torsoY, flipLookX, true);
  }

  // 5. BLONDE ELF HEAD + POINTED EARS + GREEN LEAF HAIR ACCESSORY
  const headY = torsoY - 5.75 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;
  drawArcherHead(fg, base, bx, headY, hTilt, hairBob, opts, flipLookX);

  // 6. FOREGROUND ARMS, WOODEN LONGBOW & QUIVER ARROWS (or empty resting arms / marshmallow stick when sitting on log)
  if (opts.sitting) {
    const sf = opts.sitFrame ?? 0;
    const react = opts.sitReaction ?? 'calm';
    if (react === 'frightened') {
      if (base === 'S') {
        drawSeatedFrightenedArm(fg, shLeftX, shY, bx - 5.2, torsoY - 5.8, p.greenMid, p.skinLit, p.greenDark, sf, -1);
        drawSeatedFrightenedArm(fg, shRightX, shY, bx + 5.2, torsoY - 5.8, p.greenMid, p.skinLit, p.greenDark, sf, 1);
      } else if (base === 'SE') {
        drawSeatedFrightenedArm(fg, bx + 3.3 * fSign, shY, bx + 4.8 * fSign, torsoY - 5.6, p.greenDark, p.skinMid, p.cloakDeep, sf, fSign);
        drawSeatedFrightenedArm(fg, bx - 3.3 * fSign, shY, bx - 5.2 * fSign, torsoY - 5.8, p.greenMid, p.skinLit, p.greenDark, sf, -fSign as -1 | 1);
      } else if (base === 'E') {
        drawSeatedFrightenedArm(fg, bx - 0.1, shY, bx + 4.2, torsoY - 6.2, p.greenMid, p.skinLit, p.greenDark, sf, 1);
      } else if (base === 'W') {
        drawSeatedFrightenedArm(fg, bx + 0.1, shY, bx - 4.2, torsoY - 6.2, p.greenMid, p.skinLit, p.greenDark, sf, -1);
      }
    } else if (react === 'wave') {
      if (base === 'S') {
        drawSeatedRestArm(fg, shLeftX, shY, bx - 2.3, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
        drawSeatedWaveArm(fg, shRightX, shY, bx + 5.2, torsoY - 5.6, p.greenMid, p.skinLit, p.greenDark, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.1, p.greenDark, p.skinMid, p.cloakDeep);
        drawSeatedWaveArm(fg, bx - 3.3 * fSign, shY, bx - 5.4 * fSign, torsoY - 5.6, p.greenMid, p.skinLit, p.greenDark, sf);
      } else if (base === 'E') {
        drawSeatedWaveArm(fg, bx - 0.1, shY, bx + 4.0, torsoY - 5.8, p.greenMid, p.skinLit, p.greenDark, sf);
      } else if (base === 'W') {
        drawSeatedWaveArm(fg, bx + 0.1, shY, bx - 4.0, torsoY - 5.8, p.greenMid, p.skinLit, p.greenDark, sf);
      }
    } else if (opts.roastMarshmallow) {
      if (base === 'S') {
        drawSeatedRestArm(fg, shLeftX, shY, bx - 2.3, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
        const rhX = bx + 2.2;
        const rhY = torsoY + 2.5;
        drawSeatedRestArm(fg, shRightX, shY, rhX, rhY, p.greenMid, p.skinLit, p.greenDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, -0.16, 0.98, 6.4, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx - 3.3 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
        const fhX = bx + 4.2 * fSign;
        const fhY = torsoY + 1.0;
        drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, fhX, fhY, p.greenMid, p.skinLit, p.greenDark);
        drawRoastingMarshmallowStick(fg, fhX, fhY, 0.88 * fSign, 0.48, 8.0, sf);
      } else if (base === 'E') {
        const rhX = bx + 3.4;
        const rhY = torsoY + 1.1;
        drawSeatedRestArm(fg, bx - 0.1, shY, rhX, rhY, p.greenMid, p.skinLit, p.greenDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, 0.96, -0.2, 8.2, sf);
      } else if (base === 'W') {
        const lhX = bx - 3.4;
        const lhY = torsoY + 1.1;
        drawSeatedRestArm(fg, bx + 0.1, shY, lhX, lhY, p.greenMid, p.skinLit, p.greenDark);
        drawRoastingMarshmallowStick(fg, lhX, lhY, -0.96, -0.2, 8.2, sf);
      }
    } else if (base === 'S') {
      drawSeatedRestArm(fg, shLeftX, shY, bx - 2.3, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
      drawSeatedRestArm(fg, shRightX, shY, bx + 2.3, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
    } else if (base === 'SE') {
      drawSeatedRestArm(fg, bx - 3.3 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
      drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.1, p.greenDark, p.skinMid, p.cloakDeep);
    } else if (base === 'E') {
      drawSeatedRestArm(fg, bx - 0.1, shY, bx + 2.2, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
    } else if (base === 'W') {
      drawSeatedRestArm(fg, bx + 0.1, shY, bx - 2.2, torsoY + 2.3, p.greenMid, p.skinLit, p.greenDark);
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
    drawArcherArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    if (!isNorthView && base !== 'W') {
      drawArcherArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, false, 'dangle');
      drawWoodenLongbow(
        fg,
        grabBowHx,
        grabBowHy,
        outSign * 0.76 + sw * 0.46,
        0.64,
        grabBowHx,
        grabBowHy,
        {
          bowScale: 0.92,
          drawPull: 0,
          nockedCount: 0,
        }
      );
    }
  } else if (opts.armsUp) {
    if (base === 'W') {
      drawArcherArm(fg, bx + 0.5, shY, bx + 4.4, torsoY - 6.5, 0.5, false);
    } else if (!isNorthView) {
      drawArcherArm(fg, bx - 3.5, shY, bx - 5.1, torsoY - 6.5, -0.5, false);
      drawArcherArm(fg, bx + 3.5, shY, bx + 5.1, torsoY - 6.5, 0.5, false);
      drawWoodenLongbow(fg, bx - 5.1, torsoY - 6.5, -0.5, -0.86, bx - 5.1, torsoY - 6.5, {
        bowScale: 0.92,
        drawPull: 0,
        nockedCount: 0,
      });
    }
  } else {
    if (!bowPose.bowBehind) {
      const bowShaded = base === 'SE' && ((bowIsViewerLeft && flipLookX) || (!bowIsViewerLeft && !flipLookX));
      drawArcherArm(fg, bowShX, shY, bowPose.bowHx, bowPose.bowHy, bowIsViewerLeft ? -0.5 : 0.5, bowShaded);
      drawWoodenLongbow(fg, bowPose.bowHx, bowPose.bowHy, bowPose.aimDx, bowPose.aimDy, bowPose.drawHx, bowPose.drawHy, {
        drawPull: bowPose.drawPull,
        nockedCount: bowPose.nockedCount,
        stringTwang: bowPose.stringTwang,
        glowTips: bowPose.glowTips,
        goldArrow: bowPose.goldArrow,
      });
    }
    if (!bowPose.drawBehind) {
      const drawShaded = base === 'SE' && ((!bowIsViewerLeft && flipLookX) || (bowIsViewerLeft && !flipLookX));
      drawArcherArm(fg, drawShX, shY, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.5 : -0.5, drawShaded);
      if (bowPose.heldIdleArrow) {
        drawCreamFeatheredArrow(fg, bowPose.drawHx, bowPose.drawHy, bowIsViewerLeft ? 0.35 : -0.35, 0.94, 5.2);
      }
    }
  }
}

export function drawArcherDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  sitOpts?: CampSitOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = ARCHER_PAL;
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
  let shadowRx = 5.8;
  let shadowAlpha = 90;
  const pose: ArcherPoseOpts = {};

  if (state === 'idle') {
    // Bow lowered, free draw hand, long blonde hair bobbing gently
    const bobMap = [0, 0, -0.45, -0.9, -0.9, -0.45, 0, 0];
    const hairBobMap = [0, 0.25, 0.45, 0.1, -0.25, -0.45, -0.15, 0];
    offY = bobMap[frame];
    pose.hairBob = hairBobMap[frame];
    pose.cloakSway = frame >= 2 && frame <= 5 ? 0.4 : 0;
    pose.bowMode = 'lowered';
  } else if (state === 'move') {
    // Knight-calibrated 8-frame hopping leap
    pose.hairBob = frame >= 1 && frame <= 4 ? 0.55 : -0.2;
    pose.cloakSway = frame >= 1 && frame <= 5 ? 1.0 : 0.3;
    pose.bowMode = 'lowered';
    if (frame === 0) {
      offX = -3;
      offY = 1;
      pose.squash = true;
      shadowRx = 6.8;
      shadowAlpha = 88;
    } else if (frame === 1) {
      offX = -2;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 2) {
      offX = -0.5;
      offY = -3.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 4.0;
      shadowAlpha = 48;
    } else if (frame === 3) {
      offX = 1.2;
      offY = -4.2;
      pose.stretch = true;
      pose.dangling = true;
      shadowRx = 3.4;
      shadowAlpha = 36;
    } else if (frame === 4) {
      offX = 2.0;
      offY = -1.6;
      pose.dangling = true;
      shadowRx = 5.0;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offX = 2.4;
      offY = 2;
      pose.squash = true;
      shadowRx = 8.0;
      shadowAlpha = 105;
    } else if (frame === 6) {
      offX = 3;
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 78;
    } else {
      offX = 3;
      offY = 0;
    }
  } else if (state === 'attack') {
    // Draws bow, aims, releases (no arrow in the air)
    if (frame === 0) {
      pose.bowMode = 'raise';
      pose.drawPull = 0.2;
    } else if (frame === 1) {
      offX = -0.4;
      pose.bowMode = 'aim';
      pose.drawPull = 0.55;
    } else if (frame === 2) {
      offX = -0.7;
      pose.bowMode = 'aim';
      pose.drawPull = 0.88;
      pose.squash = true;
    } else if (frame === 3) {
      offX = -0.8;
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.squash = true;
    } else if (frame === 4) {
      // Release! String snaps forward, no arrow in air
      offX = 0.3;
      pose.bowMode = 'release';
      pose.hairBob = -0.4;
    } else if (frame === 5) {
      offX = 0.1;
      pose.bowMode = 'release';
    } else if (frame === 6) {
      pose.bowMode = 'lowered';
    } else {
      pose.bowMode = 'lowered';
    }
  } else if (state === 'super') {
    // 12-frame Air-Piercing Volley: long wind charge draw & hold (frames 0..6) -> punchy release + heavy backward recoil (7..9) -> recover & settle (10..11)
    if (frame === 0) {
      pose.bowMode = 'triAim';
      pose.drawPull = 0.22;
    } else if (frame === 1) {
      offX = -0.25;
      pose.bowMode = 'triAim';
      pose.drawPull = 0.45;
      pose.squash = true;
    } else if (frame === 2) {
      offX = -0.55;
      pose.bowMode = 'triAim';
      pose.drawPull = 0.72;
      pose.squash = true;
    } else if (frame === 3) {
      offX = -0.85;
      pose.bowMode = 'triAim';
      pose.drawPull = 0.94;
      pose.squash = true;
    } else if (frame === 4) {
      offX = -1.1;
      pose.bowMode = 'triAim';
      pose.drawPull = 1.0;
      pose.squash = true;
      pose.cloakSway = 0.3;
    } else if (frame === 5) {
      offX = -1.25;
      offY = -0.15;
      pose.bowMode = 'triAim';
      pose.drawPull = 1.0;
      pose.squash = true;
      pose.cloakSway = 0.55;
      pose.hairBob = -0.2;
    } else if (frame === 6) {
      // Compressed peak charge tension right before launch
      offX = -1.4;
      offY = 0.15;
      pose.bowMode = 'triAim';
      pose.drawPull = 1.0;
      pose.squash = true;
      pose.cloakSway = 0.75;
      pose.hairBob = -0.35;
    } else if (frame === 7) {
      // Volley Loose + Heavy Backward Recoil Kick!
      offX = -2.1;
      offY = 0.4;
      pose.bowMode = 'triRelease';
      pose.squash = true;
      pose.stringTwang = 1.35;
      pose.hairBob = 0.75;
      pose.cloakSway = 1.0;
    } else if (frame === 8) {
      // Recoil follow-through brace
      offX = -1.55;
      offY = 0.25;
      pose.bowMode = 'triRelease';
      pose.squash = true;
      pose.stringTwang = 0.85;
      pose.hairBob = 0.45;
      pose.cloakSway = 0.7;
    } else if (frame === 9) {
      // Recover upright from recoil
      offX = -0.8;
      pose.bowMode = 'triRelease';
      pose.stringTwang = 0.35;
      pose.hairBob = 0.15;
      pose.cloakSway = 0.35;
    } else if (frame === 10) {
      offX = -0.3;
      pose.bowMode = 'lowered';
      pose.cloakSway = 0.15;
    } else {
      pose.bowMode = 'lowered';
    }
  } else if (state === 'passive') {
    // Rapid Rhythm: accelerates from slow draw (frame 0-1, stack 1) to blur speed (frame 6-7, stack 4), resetting on loop
    pose.squash = frame % 2 === 1;
    pose.cloakSway = 0.25 + Math.floor(frame / 2) * 0.25;
    if (frame === 0) {
      // Slow deliberate draw (Stack 1)
      pose.bowMode = 'aim';
      pose.drawPull = 0.65;
    } else if (frame === 1) {
      // Stack 1 release
      pose.bowMode = 'release';
    } else if (frame === 2) {
      // Quick re-nock draw (Stack 2)
      pose.bowMode = 'aim';
      pose.drawPull = 0.9;
    } else if (frame === 3) {
      // Stack 2 snap release
      pose.bowMode = 'release';
    } else if (frame === 4) {
      // Rapid full draw (Stack 3)
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.hairBob = 0.3;
    } else if (frame === 5) {
      // Stack 3 rapid burst release
      pose.bowMode = 'release';
      pose.motionBlur = true;
    } else if (frame === 6) {
      // Stack 4 peak blur rapid volley
      pose.bowMode = 'aim';
      pose.drawPull = 1.0;
      pose.motionBlur = true;
      pose.hairBob = 0.5;
    } else {
      // Frame 8 (idx 7): Peak blur snap easing to reset loop cleanly
      pose.bowMode = 'release';
      pose.motionBlur = true;
      pose.hairBob = -0.35;
    }
  } else if (state === 'hit') {
    pose.bowMode = 'lowered';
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
  } else if (state === 'lift') {
    pose.bowMode = 'lowered';
    pose.hairBob = 0.4;
    if (frame === 1) {
      offY = -0.8;
      pose.faceMood = 'surprised';
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 5.2;
      shadowAlpha = 78;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      shadowRx = 4.8;
      shadowAlpha = 70;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      shadowRx = 4.4;
      shadowAlpha = 65;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      shadowRx = 3.8;
      shadowAlpha = 52;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      shadowRx = 3.5;
      shadowAlpha = 46;
    } else if (frame === 7) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      shadowRx = 3.4;
      shadowAlpha = 44;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.bowMode = 'lowered';
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.hairBob = swayMap[frame] * 0.4;
    pose.cloakSway = 0.6;
    shadowRx = 3.5;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    pose.bowMode = 'lowered';
    pose.cloakSway = frame === 1 || frame === 2 ? 1.1 : 0.4;
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      shadowRx = 3.4;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      shadowRx = 4.0;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.faceMood = 'scared';
      pose.dangling = true;
      shadowRx = 4.8;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = 2;
      pose.squash = true;
      shadowRx = 7.4;
      shadowAlpha = 100;
    } else if (frame === 4) {
      offY = 0.5;
      shadowRx = 6.5;
      shadowAlpha = 92;
    } else if (frame === 5) {
      offY = -1;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 82;
    }
  } else if (state === 'level_up') {
    // 8-frame Upgrade: crouch -> float up glowing gold -> gather golden Valor light on 1 arrow -> fire straight up -> twirl bow & wink -> renewal flash + sparkles -> float down -> settle
    pose.cloakSway = frame >= 1 && frame <= 5 ? 0.65 : 0.15;
    pose.hairBob = frame >= 1 && frame <= 5 ? 0.45 : 0;
    if (frame === 0) {
      offY = 1.0;
      pose.bowMode = 'lowered';
      pose.squash = true;
      shadowRx = 6.8;
      shadowAlpha = 100;
    } else if (frame === 1) {
      offY = -3.4;
      pose.bowMode = 'upAim';
      pose.drawPull = 0.35;
      pose.goldArrow = true;
      pose.stretch = true;
      shadowRx = 4.5;
      shadowAlpha = 56;
      levelUpGlow = 0.36;
    } else if (frame === 2) {
      // Golden Valor light gathers on one upward-drawn arrow
      offY = -4.2;
      pose.bowMode = 'upAim';
      pose.drawPull = 1.0;
      pose.goldArrow = true;
      shadowRx = 4.2;
      shadowAlpha = 48;
      levelUpGlow = 0.68;
    } else if (frame === 3) {
      // Fires the golden arrow straight up at peak glow!
      offY = -4.7;
      pose.bowMode = 'upRelease';
      pose.stretch = true;
      shadowRx = 4.0;
      shadowAlpha = 44;
      levelUpGlow = 1.0;
    } else if (frame === 4) {
      // Twirls the bow playfully and winks!
      offY = -4.1;
      pose.bowMode = 'twirl';
      pose.bowTwirlRad = dir === 'W' || dir === 'SW' || dir === 'NW' ? 2.25 : 0.85;
      pose.wink = true;
      shadowRx = 4.2;
      shadowAlpha = 46;
      levelUpGlow = 0.72;
    } else if (frame === 5) {
      // Bright renewal flash + sparkles
      offY = -3.6;
      pose.bowMode = 'lowered';
      shadowRx = 4.5;
      shadowAlpha = 54;
      levelUpGlow = 0.85;
      whiteFlash = true;
      flashColor = [255, 250, 224, 255];
      flashMix = 0.82;
    } else if (frame === 6) {
      offY = -1.6;
      pose.bowMode = 'lowered';
      shadowRx = 5.4;
      shadowAlpha = 74;
      levelUpGlow = 0.3;
    } else {
      offY = 0.3;
      pose.bowMode = 'lowered';
      shadowRx = 6.3;
      shadowAlpha = 95;
    }
  } else if (state === 'victory') {
    // Archer victory: jumps and fires happy shot straight up, then twirls bow and winks
    if (frame === 0) {
      offY = 1.0;
      pose.squash = true;
      pose.bowMode = 'upAim';
      pose.drawPull = 0.65;
      pose.cloakSway = 0.2;
      shadowRx = 6.8;
    } else if (frame === 1) {
      offY = -3.4;
      pose.stretch = true;
      pose.bowMode = 'upAim';
      pose.drawPull = 1.0;
      pose.hairBob = 0.5;
      pose.cloakSway = 0.7;
      shadowRx = 4.4;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -4.2;
      pose.stretch = true;
      pose.bowMode = 'upRelease';
      pose.hairBob = 0.7;
      pose.cloakSway = 0.85;
      pose.happySmile = true;
      shadowRx = 4.0;
      shadowAlpha = 46;
    } else if (frame === 3) {
      offY = 0.5;
      pose.squash = true;
      pose.bowMode = 'twirl';
      pose.bowTwirlRad = 1.1;
      pose.cloakSway = 0.4;
      pose.happySmile = true;
      shadowRx = 6.7;
    } else if (frame === 4) {
      offY = -0.3;
      pose.bowMode = 'twirl';
      pose.bowTwirlRad = 2.65;
      pose.wink = true;
      pose.happySmile = true;
      shadowRx = 6.0;
    } else if (frame === 5) {
      offY = -0.15;
      pose.bowMode = 'twirl';
      pose.bowTwirlRad = 4.25;
      pose.wink = true;
      pose.happySmile = true;
    } else if (frame === 6) {
      offY = 0;
      pose.bowMode = 'twirl';
      pose.bowTwirlRad = 5.65;
      pose.wink = true;
      pose.happySmile = true;
    } else {
      offY = 0;
      pose.bowMode = 'lowered';
      pose.wink = true;
      pose.happySmile = true;
    }
  } else if (state === 'sit') {
    const react = sitOpts?.sitReaction ?? 'calm';
    const bobMap = [0, 0, -0.35, -0.55, -0.55, -0.35, 0, 0];
    const waveBob = [0, -0.25, -0.5, -0.6, -0.45, -0.2, -0.1, 0];
    const frightBob = [-1.45, -2.05, -1.25, -0.45, 0.15, -0.1, 0.3, 0.45];
    const frightShiver = [-0.5, 0.55, -0.4, 0.35, -0.2, 0.15, 0, 0];
    offY = 0.6 + (react === 'frightened' ? frightBob[frame] : react === 'wave' ? waveBob[frame] : bobMap[frame]);
    if (react === 'frightened') offX = frightShiver[frame];
    pose.sitting = true;
    pose.sitLogY = 23.8;
    pose.roastMarshmallow = react === 'calm' ? sitOpts?.roastMarshmallow : false;
    pose.sitReaction = react;
    pose.sitFrame = frame;
    pose.hairBob =
      react === 'frightened'
        ? [-0.9, -1.2, -0.7, 0.2, 0.5, 0.2, 0, 0][frame]
        : [0, 0.25, 0.55, 0.7, 0.55, 0.25, -0.15, -0.1][frame];
    pose.cloakSway = react === 'frightened' ? 0.7 : frame >= 2 && frame <= 5 ? 0.35 : 0;
    if (react === 'frightened') {
      pose.faceMood = 'scared';
      pose.happySmile = false;
    } else {
      pose.happySmile = true;
    }
    shadowRx = 8.2;
    shadowAlpha = 94;
  }

  // DEATH ANIMATION (8 frames)
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.5 : 5.8, 2.2, [12, 14, 20, 95], true);

    if (frame === 0) {
      drawStandingArcher(fg, base, staggerBack(0.5), BASE_CY + 0.4, { legL: -0.5 }, flipLookX);
    } else if (frame === 1) {
      drawStandingArcher(fg, base, staggerBack(1.1), BASE_CY + 2.0, { legL: 0.5, legR: -0.5, hairBob: 0.6 }, flipLookX);
    } else if (frame === 2) {
      drawStandingArcher(fg, base, staggerBack(2.0), BASE_CY + 4.0, { legL: 1, legR: -1, squash: true }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15, 25, 5.2, 2.5, p.greenMid);
      fg.ellipse(11.1, 24.1, 3.3, 2.7, p.hairLit);
      fg.set(10.0, 22.9, p.leafLit);
      fg.line(13.5, 25.0, 17.5, 25.0, p.creamLit);
      drawWoodenLongbow(fg, 19.5, 26.2, 0.4, 0.9, 19.5, 26.2, { bowScale: 0.85 });
    } else if (frame === 4) {
      // Cloak and hair dissolving into green leaves & golden motes
      fg.ellipse(15.5, 26.1, 4.8, 1.8, p.greenDark);
      fg.ellipse(12.0, 25.4, 2.6, 1.8, p.hairMid);
      fg.line(10, 26.2, 22, 26.2, p.bowMid);
      fg.scaleAlpha(0.85);
    } else if (frame === 5) {
      // Body dissolves completely; three arrows drop and implant into the ground
      fg.line(13, 23, 12, 27, p.arrowShaft);
      fg.line(16, 22, 16, 27, p.arrowShaft);
      fg.line(19, 23, 20, 27, p.arrowShaft);
      fg.ellipse(16, 27.2, 4.2, 1.4, [12, 14, 20, 80]);
    } else if (frame === 6) {
      // Three arrows settling implanted into the ground with fletching
      // Left arrow
      fg.line(12.5, 22.5, 12.0, 27.0, p.arrowShaft);
      fg.set(12.0, 27.0, p.arrowTipHi);
      fg.set(12.5, 22.5, p.leafLit);
      // Center arrow
      fg.line(16.0, 21.5, 16.0, 27.0, p.arrowShaft);
      fg.set(16.0, 27.0, p.arrowTipHi);
      fg.set(16.0, 21.5, p.leafLit);
      // Right arrow
      fg.line(19.5, 22.5, 20.0, 27.0, p.arrowShaft);
      fg.set(20.0, 27.0, p.arrowTipHi);
      fg.set(19.5, 22.5, p.leafLit);
    } else {
      // Frame 7: Remnant state - ONLY three arrows implanted firmly in the ground
      // Left arrow (angled left)
      fg.line(12.2, 22.2, 11.8, 27.2, p.arrowShaft);
      fg.set(11.8, 27.2, p.arrowTipHi);
      fg.set(12.1, 22.4, p.arrowTipMid);
      fg.set(12.2, 22.0, p.leafLit);
      fg.set(12.4, 21.8, p.leafHi);
      // Center arrow (upright-slight tilt)
      fg.line(16.0, 21.0, 16.0, 27.2, p.arrowShaft);
      fg.set(16.0, 27.2, p.arrowTipHi);
      fg.set(16.0, 21.2, p.arrowTipMid);
      fg.set(16.0, 20.8, p.leafLit);
      fg.set(16.2, 20.6, p.leafHi);
      // Right arrow (angled right)
      fg.line(19.8, 22.2, 20.2, 27.2, p.arrowShaft);
      fg.set(20.2, 27.2, p.arrowTipHi);
      fg.set(19.9, 22.4, p.arrowTipMid);
      fg.set(19.8, 22.0, p.leafLit);
      fg.set(19.6, 21.8, p.leafHi);
    }

    fg.outline(p.outline);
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
  drawStandingArcher(fg, base, 16 + dx, BASE_CY + dy, pose, flipLookX);
  const actualBowPose = getArcherBowPose(
    base,
    16 + dx,
    BASE_CY + dy + (pose.squash ? 1 : 0),
    pose,
    flipLookX
  );
  if (state === 'victory' && frame === 2) {
    // Crisp happy arrow fired straight up above bow (character action only, no particles)
    drawCreamFeatheredArrow(fg, actualBowPose.bowHx, Math.max(4.5, actualBowPose.bowHy - 4.4), 0, -1, 4.4, false, false);
  }
  if (whiteFlash) {
    fg.applyFlash(flashColor, flashMix);
  }
  fg.outline(p.outline);

  const acx = 16 + dx;
  const acy = BASE_CY + dy;
  const fwdAngle = (info.degrees * Math.PI) / 180;
  const bowAimMag = Math.hypot(actualBowPose.aimDx, actualBowPose.aimDy) || 1;
  const bowAnchorX = actualBowPose.bowHx + (actualBowPose.aimDx / bowAimMag) * 0.6;
  const bowAnchorY = actualBowPose.bowHy + (actualBowPose.aimDy / bowAimMag) * 0.6;

  // ATTACK VFX: Tiny bowstring release twang spark right at the bow (strictly no arrow in air)
  if (state === 'attack' && frame === 4) {
    const px = -Math.sin(fwdAngle);
    const py = Math.cos(fwdAngle);
    fx.line(
      bowAnchorX - px * 2.2,
      bowAnchorY - py * 2.2,
      bowAnchorX + px * 2.2,
      bowAnchorY + py * 2.2,
      p.releaseFlash
    );
    fx.set(bowAnchorX + Math.cos(fwdAngle) * 1.4, bowAnchorY + Math.sin(fwdAngle) * 1.4, p.fanStreakCore);
  }

  // SUPER VFX (12-frame Air-Piercing Volley): Escalating wind charge glints (frames 4..6) + punchy release flash & recoil foot dust (7..8)
  if (state === 'super') {
    if (frame >= 4 && frame <= 6) {
      const tipX = bowAnchorX + Math.cos(fwdAngle) * (frame === 6 ? 2.4 : 2.0);
      const tipY = bowAnchorY + Math.sin(fwdAngle) * (frame === 6 ? 1.6 : 1.3);
      fx.set(tipX, tipY, p.fanStreakCore);
      fx.set(tipX + Math.cos(fwdAngle + 0.24) * 1.4, tipY + Math.sin(fwdAngle + 0.24) * 1.1, p.dustLit);
      fx.set(tipX + Math.cos(fwdAngle - 0.24) * 1.4, tipY + Math.sin(fwdAngle - 0.24) * 1.1, p.dustLit);
      if (frame === 6) {
        const px = -Math.sin(fwdAngle);
        const py = Math.cos(fwdAngle);
        fx.set(bowAnchorX + px * 1.7, bowAnchorY + py * 1.7, p.fanStreakCore);
        fx.set(bowAnchorX - px * 1.7, bowAnchorY - py * 1.7, p.fanStreakCore);
      }
    } else if (frame === 7 || frame === 8) {
      if (frame === 7) {
        // Kickback recoil dust puffs behind braced boots (bow tip stays clean so arrow streak shoots straight off bow)
        fx.ellipse(acx + Math.cos(fwdAngle) * 2.6, GROUND_Y - 0.6, 1.8, 1.0, p.dustLit, true);
        fx.set(acx + Math.cos(fwdAngle) * 4.0, GROUND_Y - 1.6, p.dustMid);
      } else {
        fx.set(acx + Math.cos(fwdAngle) * 3.0, GROUND_Y - 1.1, p.dustMid);
      }
    }
  }

  // PASSIVE VFX (Rapid Rhythm): Growing yellow wisp aura & small speed lines (Stacks 1..4 across 8 frames, resetting on loop)
  if (state === 'passive') {
    const stackLevel = Math.min(4, 1 + Math.floor(frame / 2)); // 0-1: 1, 2-3: 2, 4-5: 3, 6-7: 4
    drawArcherRapidWispAura(bgAura, fx, acx, acy - 1.5, stackLevel, frame);

    // Motion blur afterimage streaks around bow arm in high-tempo frames 5-7
    if (pose.motionBlur) {
      const px = -Math.sin(fwdAngle);
      const py = Math.cos(fwdAngle);
      fx.line(
        bowAnchorX - px * 2.5,
        bowAnchorY - py * 2.5,
        bowAnchorX + px * 2.5,
        bowAnchorY + py * 2.5,
        p.blurGhost
      );
      fx.blend(bowAnchorX + Math.cos(fwdAngle) * 2.4, bowAnchorY + Math.sin(fwdAngle) * 1.8, p.fanStreakCore);
    }
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 15.8);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // DROP (frame 3) & MOVE (frame 5) landing dust puffs
  if ((state === 'drop' && (frame === 3 || frame === 4)) || (state === 'move' && (frame === 5 || frame === 6))) {
    const primary = (state === 'drop' && frame === 3) || (state === 'move' && frame === 5);
    if (primary) {
      fx.ellipse(8, GROUND_Y - 1, 2.5, 1.5, p.dustLit, true);
      fx.ellipse(24, GROUND_Y - 1, 2.5, 1.5, p.dustLit, true);
      fx.set(6, GROUND_Y - 3, p.dustMid);
      fx.set(26, GROUND_Y - 3, p.dustMid);
      fx.set(10, GROUND_Y + 1, p.dustMid);
      fx.set(22, GROUND_Y + 1, p.dustMid);
    } else {
      fx.set(6, GROUND_Y - 2, p.dustMid);
      fx.set(26, GROUND_Y - 2, p.dustMid);
    }
  }

  // LEVEL UP VFX: Soft golden Valor glow, Valor light gathering onto arrow, straight-up shot, bow twirl glint, and renewal sparkles
  if (state === 'level_up') {
    if (levelUpGlow > 0.02) {
      drawLevelUpGlow(bgAura, acx, acy - 2.0, levelUpGlow, 'gold');
    }
    if (frame === 2) {
      const tipX = actualBowPose.bowHx + actualBowPose.aimDx * 0.2;
      const tipY = actualBowPose.bowHy - 4.2;
      drawValorLightMotes(bgAura, fx, acx, acy - 1.5, tipX, tipY, frame);
      fx.ellipse(tipX, tipY, 1.9, 1.9, [254, 240, 138, 175], true);
      fx.set(tipX, tipY, p.fanStreakCore);
    } else if (frame === 3) {
      // Fired golden arrow rising straight up cleanly above bow + twang release spark
      const shotX = actualBowPose.bowHx;
      const shotY = Math.max(4.5, actualBowPose.bowHy - 4.2);
      drawCreamFeatheredArrow(fx, shotX, shotY, 0, -1, 4.4, true, true);
      fx.line(actualBowPose.bowHx - 2.2, actualBowPose.bowHy - 1.0, actualBowPose.bowHx + 2.2, actualBowPose.bowHy - 1.0, p.releaseFlash);
      fx.set(shotX, shotY - 4.4, p.fanStreakCore);
    } else if (frame === 4) {
      // Subtle spin glint ticks showing the bow twirl
      const bx = actualBowPose.bowHx;
      const by = actualBowPose.bowHy;
      fx.blend(bx - 3.6, by - 3.0, p.goldHi);
      fx.blend(bx + 3.6, by + 3.0, p.goldHi);
      fx.set(bx + 3.4, by - 3.2, p.fanStreakCore);
    }
    if (frame === 5 || frame === 6) {
      drawLevelUpSparkles(fx, acx, acy - 1.5, frame, 'gold');
    }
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
