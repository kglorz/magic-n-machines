/**
 * Procedural 8-Directional Mage (AoE Controller) Pixel Art Sprite Engine (100x100 Native + 8-Frame System)
 * Calibrated strictly to the Royal Knight's 100x100 chibi pixel art style, proportions,
 * #161922 outer outline, value-ramp shading, shared lift/float/drop/move mechanics, and ground shadow.
 *
 * Character Spec (AoE Controller):
 * - Big purple witch hat with a cream brim edge and an orange-brown band with a square gold buckle
 * - Long wavy red hair cascading over purple collar & shoulders
 * - Purple robe with cream trim, purple collar, brown belt, slim brown boots
 * - Prop: dual-use twisted wooden witch broom-staff (forked staff head with glowing orb in front, straw broom bristles at the tail)
 * - Default stance & movement: hovers astride her flying broom-staff across all 8 directions
 * - Attack (Fire Bolt) & Passive (Fiery Cascade): tilts broom-staff nose forward to launch a small fire bolt from the blazing orb
 * - Super (Glacial Nova): rears high on the broom-staff overhead, orb turns frost blue, ice shards orbit cleanly
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  drawLevelUpGlow,
  drawLevelUpSparkles,
  drawMageGlacialShards,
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

const MAGE_PAL = {
  outline: hex('#161922'),
  // Long wavy red hair (rich crimson cel-shaded ramp matching Archer/Assassin saturation)
  hairHi: hex('#f87171'),
  hairLit: hex('#ef4444'),
  hairMid: hex('#dc2626'),
  hairDark: hex('#991b1b'),
  hairDeep: hex('#691111'),
  // Fair mage skin & expressive eyes
  skinHi: hex('#fde8d7'),
  skinLit: hex('#f5cfb6'),
  skinMid: hex('#d9a786'),
  skinDark: hex('#a87455'),
  eyeWhite: hex('#f8fafc'),
  eyeIris: hex('#9333ea'),
  eyeDark: hex('#1e1b2e'),
  // Big purple witch hat, purple collar, purple robe & cape
  purpleHi: hex('#c084fc'),
  purpleLit: hex('#9333ea'),
  purpleMid: hex('#7e22ce'),
  purpleDark: hex('#581c87'),
  purpleDeep: hex('#3b0764'),
  // Cream trim & brim edge
  creamHi: hex('#fffbeb'),
  creamLit: hex('#fef3c7'),
  creamMid: hex('#e7d8b5'),
  creamDark: hex('#b5a27d'),
  // Orange-brown hat band & square gold buckle
  bandLit: hex('#ea7828'),
  bandMid: hex('#c25114'),
  bandDark: hex('#7c2d12'),
  goldHi: hex('#fef08a'),
  goldLit: hex('#facc15'),
  goldDark: hex('#a16207'),
  // Brown belt & brown boots
  beltLit: hex('#8a4e2b'),
  beltDark: hex('#4f2914'),
  bootLit: hex('#965732'),
  bootMid: hex('#6e3d20'),
  bootDark: hex('#422211'),
  bootCuff: hex('#b57147'),
  // Twisted wooden broom-staff & golden-straw bristles
  staffLit: hex('#9a5d38'),
  staffMid: hex('#6e3d20'),
  staffDark: hex('#422211'),
  broomHi: hex('#fef08a'),
  broomLit: hex('#eab308'),
  broomMid: hex('#c7872a'),
  broomDark: hex('#8f5e1e'),
  broomDeep: hex('#5c3a11'),
  // Lavender orb (default)
  orbCore: hex('#ffffff'),
  orbHi: hex('#f3e8ff'),
  orbLit: hex('#d8b4fe'),
  orbMid: hex('#a855f7'),
  orbDark: hex('#6b21a8'),
  // Frost blue orb (Glacial Nova)
  frostHi: hex('#e0f2fe'),
  frostLit: hex('#7dd3fc'),
  frostMid: hex('#38bdf8'),
  frostDark: hex('#0284c7'),
  // Fiery orb (Fiery Cascade)
  fireHi: hex('#fef08a'),
  fireLit: hex('#fb923c'),
  fireMid: hex('#f97316'),
  fireDark: hex('#c2410c'),
  // Golden Valor orb (Level Up)
  goldOrbHi: hex('#fef9c3'),
  goldOrbLit: hex('#fde047'),
  goldOrbMid: hex('#eab308'),
  goldOrbDark: hex('#a16207'),
  // VFX
  orbGlowIdle: [216, 180, 254, 115] as ColorRGBA,
  orbGlowCore: [243, 232, 255, 175] as ColorRGBA,
  flickCore: [255, 255, 224, 240] as ColorRGBA,
  flickOrange: [249, 115, 22, 225] as ColorRGBA,
  flickAmber: [251, 146, 60, 195] as ColorRGBA,
  dustLit: [226, 232, 240, 210] as ColorRGBA,
  dustMid: [148, 163, 184, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

type OrbMode = 'lavender' | 'frost' | 'fire' | 'gold';

interface PetBroomOpts {
  theta: number;
  orbitRx: number;
  orbitRy: number;
  bobY?: number;
  bristleScale?: number;
}

interface MagePoseOpts {
  legL?: number;
  legR?: number;
  hairBob?: number;
  hatSway?: number;
  cloakSway?: number;
  staffMode?: 'upright' | 'flickWindup' | 'flickCast' | 'flickRecover' | 'novaRaise' | 'novaHold' | 'novaSlam' | 'cascade' | 'levelUpHold' | 'spin';
  staffSpinRad?: number;
  riding?: boolean;
  petBroom?: PetBroomOpts;
  broomPitch?: number;
  orbMode?: OrbMode;
  orbPulse?: number; // 0..1
  orbSparkle?: boolean;
  happySmile?: boolean;
  dangling?: boolean;
  oneHandGrab?: boolean;
  dangleSway?: number;
  armsUp?: boolean;
  squash?: boolean;
  stretch?: boolean;
  faceMood?: 'normal' | 'surprised' | 'scared';
  deferHat?: boolean;
  sitting?: boolean;
  sitLogY?: number;
  hideSittingBroom?: boolean;
  roastMarshmallow?: boolean;
  sitFrame?: number;
  sitReaction?: 'calm' | 'wave' | 'frightened';
}

function drawWavyRedHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  waveAmp: number,
  wavePhase: number,
  lit = true,
  taper = 0.76,
  waveSign = 1
) {
  const p = MAGE_PAL;
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(8, Math.ceil(len * 1.8));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = Math.max(0.75, halfWidthPx * (1 - t * taper));
    const wave = Math.sin(t * Math.PI * 1.8 + wavePhase) * waveAmp * waveSign * Math.sin(t * Math.PI);
    const cx = rootX + dx * t + nx * wave;
    const cy = rootY + dy * t + ny * wave;
    // Smooth cel-shaded lock body with dark under-edge and clean directional highlight
    g.ellipse(cx + 0.35, cy + 0.35, hw, hw * 0.9, p.hairDark);
    g.ellipse(cx, cy, hw * 0.88, hw * 0.82, lit ? p.hairMid : p.hairDark);
    if (lit && t > 0.14 && t < 0.88) {
      g.ellipse(cx - 0.35, cy - 0.25, hw * 0.56, hw * 0.52, p.hairLit);
      if (t > 0.22 && t < 0.62) {
        g.ellipse(cx - 0.45, cy - 0.35, hw * 0.28, hw * 0.28, p.hairHi);
      }
    }
  }
}

function drawMageArm(
  fg: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffset: number,
  shaded = false,
  thickMode: 'normal' | 'dangle' | 'grab' = 'normal'
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const elX = shX + (hx - shX) * 0.48 + elbowOffset * 0.5;
  const elY = shY + (hy - shY) * 0.48 + 0.45;

  const sx0 = fg.sx(shX);
  const sy0 = fg.sy(shY);
  const ex0 = fg.sx(elX);
  const ey0 = fg.sy(elY);
  const hx0 = fg.sx(hx);
  const hy0 = fg.sy(hy);

  const sleeveDark = shaded ? p.purpleDeep : p.purpleDark;
  const sleeveMid = shaded ? p.purpleDark : p.purpleMid;
  const sleeveLit = shaded ? p.purpleMid : p.purpleLit;

  const scaleR = thickMode === 'grab' ? 1.85 : thickMode === 'dangle' ? 1.32 : 1.0;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, hasCuff: boolean) => {
    const steps = Math.max(5, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.1));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = (r0 + (r1 - r0) * t) * scaleR;
      const shOff = thickMode === 'grab' ? 0.4 : 0.25;
      g.ellipse(cx + shOff, cy + shOff, r + 0.16, r + 0.16, sleeveDark);
      g.ellipse(cx, cy, r, r, sleeveMid);
      if (hasCuff && t >= 0.68 && t <= 0.92) {
        g.ellipse(cx, cy, r * 1.04, r * 1.04, shaded ? p.creamMid : p.creamLit);
        g.ellipse(cx - 0.15, cy - 0.15, r * 0.8, r * 0.8, shaded ? p.creamDark : p.creamHi);
      } else if (!shaded) {
        g.set(cx - 0.3 * scaleR, cy - 0.3 * scaleR, sleeveLit);
      }
    }
  };

  // Flowing wizard bell sleeves scaled cleanly to Elf-sized proportions
  drawSeg(sx0, sy0, ex0, ey0, 1.35, 1.5, false);
  drawSeg(ex0, ey0, hx0, hy0, 1.5, 2.0, true);

  const hDark = shaded ? p.skinDark : p.skinMid;
  const hLit = shaded ? p.skinMid : p.skinLit;
  const handScale = thickMode === 'grab' ? 1.75 : thickMode === 'dangle' ? 1.28 : 1.0;
  g.ellipse(hx0 + 0.15 * handScale, hy0 + 0.15 * handScale, 1.35 * handScale, 1.3 * handScale, hDark);
  g.ellipse(hx0, hy0, 1.2 * handScale, 1.15 * handScale, hLit);
  if (!shaded) g.set(hx0 - 0.3 * handScale, hy0 - 0.3 * handScale, p.skinHi);
}

function drawBroomMageStaff(
  fg: ScaledPixelGrid,
  anchorX: number,
  anchorY: number,
  dirX: number,
  dirY: number,
  aboveLen: number,
  belowLen: number,
  orbMode: OrbMode,
  shaded = false,
  part: 'full' | 'rear' | 'front' = 'full',
  bristleScale = 1.0
): { orbX: number; orbY: number } {
  const p = MAGE_PAL;
  const g = fg.grid;
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;
  const px = -uy;
  const py = ux;

  // Continuous twisted wooden shaft from rear broom tie (bot) to front orb prongs (top)
  const botX = anchorX - ux * belowLen;
  const botY = anchorY - uy * belowLen;
  const topX = anchorX + ux * aboveLen;
  const topY = anchorY + uy * aboveLen;

  const totalLen = Math.max(0.5, aboveLen + belowLen);
  const splitT = belowLen / totalLen;
  const tStart = part === 'front' ? Math.max(0, splitT - 0.04) : 0;
  const tEnd = part === 'rear' ? Math.min(1, splitT + 0.04) : 1;

  // 1. Rear witch-broom straw bristles & leather binding collar
  if (part !== 'front') {
    const bristleLen = 4.6 * bristleScale;
    const bundleSteps = 12;
    for (let i = 0; i <= bundleSteps; i++) {
      const bt = i / bundleSteps;
      const dist = 0.25 + bt * bristleLen;
      const flare = 0.55 + Math.sin(Math.min(1, bt * 1.15) * Math.PI * 0.72) * 1.65;
      const bx = botX - ux * dist;
      const by = botY - uy * dist;
      const sxp = fg.sx(bx);
      const syp = fg.sy(by);
      const rSpan = flare * fg.scale;

      // Cross-axis straw fan across width
      for (let k = -2; k <= 2; k++) {
        const u = k / 2;
        if (bt > 0.78 && Math.abs(k) === 1 && i % 2 === 1) continue; // ragged straw notches near tip
        const ox = sxp + px * u * rSpan * 0.65;
        const oy = syp + py * u * rSpan * 0.65;
        const tuftR = (bt > 0.8 ? 0.85 : 1.15) * bristleScale;
        const col = shaded
          ? k > 0
            ? p.broomDeep
            : p.broomDark
          : bt > 0.84
          ? k % 2 === 0
            ? p.broomDark
            : p.broomMid
          : u < -0.2
          ? p.broomHi
          : u < 0.3
          ? p.broomLit
          : k > 0
          ? p.broomDark
          : p.broomMid;
        g.ellipse(ox + 0.25, oy + 0.25, tuftR, tuftR * 0.88, p.broomDeep);
        g.ellipse(ox, oy, tuftR * 0.85, tuftR * 0.75, col);
      }
    }

    // Crisp ragged individual straw tips extending past main fan
    for (const spread of [-0.95, -0.45, 0.05, 0.5, 0.92]) {
      const tipStartX = botX - ux * (bristleLen * 0.68) + px * spread * 1.45 * bristleScale;
      const tipStartY = botY - uy * (bristleLen * 0.68) + py * spread * 1.45 * bristleScale;
      const tipEndX = botX - ux * (bristleLen + (Math.abs(spread) < 0.2 ? 0.55 : 0.15)) + px * spread * 1.7 * bristleScale;
      const tipEndY = botY - uy * (bristleLen + (Math.abs(spread) < 0.2 ? 0.55 : 0.15)) + py * spread * 1.7 * bristleScale;
      fg.line(tipStartX, tipStartY, tipEndX, tipEndY, shaded || spread > 0.2 ? p.broomDark : p.broomLit);
    }

    // Leather & gold binding band fastening bristles to the twisted staff
    const collarRx = Math.max(0.7, (Math.abs(px) * 1.25 + 0.55) * bristleScale);
    const collarRy = Math.max(0.7, (Math.abs(py) * 1.25 + 0.55) * bristleScale);
    fg.ellipse(botX, botY, collarRx, collarRy, p.beltDark);
    fg.ellipse(botX - 0.12 * px, botY - 0.12 * py, collarRx * 0.75, collarRy * 0.75, shaded ? p.beltDark : p.beltLit);
    if (!shaded) {
      fg.set(botX + ux * 0.15, botY + uy * 0.15, p.goldLit);
    }
  }

  // 2. Twisted wooden shaft segment
  const segSteps = Math.max(6, Math.ceil(totalLen * (tEnd - tStart) * 3.8));
  for (let i = 0; i <= segSteps; i++) {
    const t = tStart + (tEnd - tStart) * (i / segSteps);
    const twist = Math.sin(t * Math.PI * 2.2) * 0.28;
    const sx = botX + (topX - botX) * t + px * twist;
    const sy = botY + (topY - botY) * t + py * twist;
    const sxp = fg.sx(sx);
    const syp = fg.sy(sy);
    const r = t > 0.88 ? 1.35 : 1.15;
    g.ellipse(sxp + 0.25, syp + 0.25, r, r, p.staffDark);
    g.ellipse(sxp, syp, r * 0.85, r * 0.85, shaded ? p.staffDark : p.staffMid);
    if (!shaded) {
      g.set(sxp - 0.35, syp - 0.25, p.staffLit);
    }
  }

  // 3. Front forked wooden cradle prongs + glowing magical orb
  const orbX = topX + ux * 1.15;
  const orbY = topY + uy * 1.15;

  if (part !== 'rear') {
    fg.line(topX - px * 0.4, topY - py * 0.4, orbX - px * 1.1 + ux * 0.2, orbY - py * 1.1 + uy * 0.2, p.staffDark);
    fg.line(topX + px * 0.4, topY + py * 0.4, orbX + px * 1.1 + ux * 0.2, orbY + py * 1.1 + uy * 0.2, p.staffMid);

    const cDark =
      orbMode === 'frost'
        ? p.frostDark
        : orbMode === 'fire'
        ? p.fireDark
        : orbMode === 'gold'
        ? p.goldOrbDark
        : p.orbDark;
    const cMid =
      orbMode === 'frost'
        ? p.frostMid
        : orbMode === 'fire'
        ? p.fireMid
        : orbMode === 'gold'
        ? p.goldOrbMid
        : p.orbMid;
    const cLit =
      orbMode === 'frost'
        ? p.frostLit
        : orbMode === 'fire'
        ? p.fireLit
        : orbMode === 'gold'
        ? p.goldOrbLit
        : p.orbLit;
    const cHi =
      orbMode === 'frost'
        ? p.frostHi
        : orbMode === 'fire'
        ? p.fireHi
        : orbMode === 'gold'
        ? p.goldOrbHi
        : p.orbHi;

    const ox = fg.sx(orbX);
    const oy = fg.sy(orbY);
    const orbR = orbMode === 'lavender' ? 4.35 : 4.75;
    g.ellipse(ox, oy, orbR, orbR, cDark);
    g.ellipse(ox - 0.3, oy - 0.3, orbR * 0.84, orbR * 0.84, cMid);
    g.ellipse(ox - 0.7, oy - 0.8, orbR * 0.58, orbR * 0.58, cLit);
    g.ellipse(ox - 1.0, oy - 1.1, orbR * 0.34, orbR * 0.34, cHi);
    g.set(ox - 1.25, oy - 1.35, p.orbCore);
  }

  return { orbX, orbY };
}

function getWitchHatMetrics(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  flipLookX: boolean,
  fg: ScaledPixelGrid
) {
  const fSign = flipLookX ? -1 : 1;
  const pDir = base === 'E' ? 1 : -1;
  const brimX = fg.sx(
    hx + (base === 'E' ? -0.25 : base === 'W' ? 0.25 : base === 'SE' || base === 'NE' ? -0.08 * fSign : 0)
  );
  const brimY = fg.sy(hy - 1.15);
  const brimRx = base === 'E' || base === 'W' ? 15.2 : base === 'SE' || base === 'NE' ? 16.0 : 16.6;
  const brimRy = base === 'N' ? 5.6 : base === 'NE' ? 5.4 : base === 'E' || base === 'W' ? 3.2 : 3.3;

  // Smooth tilt slope across u (-1..+1) so front & back halves form one rounded 3D elliptical brim
  const brimTiltY = (u: number): number => {
    if (base === 'S') return 0;
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 4.4;
    }
    if (base === 'E' || base === 'W') {
      const backWeight = (1 - u * pDir) * 0.5;
      return (backWeight - 0.5) * 5.2;
    }
    return 0;
  };

  const discCy = base === 'N' || base === 'NE' ? brimY + 0.8 : brimY - 0.2;

  const brimFrontY = (u: number): number => {
    const wave = Math.cos(u * Math.PI) * 0.45;
    const ellY = -Math.sqrt(Math.max(0, 1 - u * u)) * brimRy;
    return discCy + brimTiltY(u) + ellY + wave * (base === 'S' ? 0.45 : 0.2);
  };

  return { fSign, pDir, brimX, brimY, discCy, brimRx, brimRy, brimTiltY, brimFrontY };
}

function drawWitchHatBack(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  flipLookX: boolean
) {
  if (base === 'N' || base === 'NE') return;
  const p = MAGE_PAL;
  const g = fg.grid;
  const { brimX, discCy, brimRx, brimRy, brimTiltY } = getWitchHatMetrics(base, hx, hy, flipLookX, fg);

  // Smoothly rounded elliptical rear half of the witch hat brim behind hair, ears & cheeks
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const th = -0.08 + (i / steps) * (Math.PI + 0.16);
    const u = Math.cos(th);
    const v = Math.sin(th);
    const cx = brimX + u * brimRx;
    const cy = discCy + brimTiltY(u) + v * brimRy;
    g.ellipse(cx, cy + 0.42, 1.85, 0.9, p.creamDark);
  }
  for (let ring = 1.0; ring >= 0.48; ring -= 0.16) {
    for (let i = 0; i <= steps; i++) {
      const th = -0.08 + (i / steps) * (Math.PI + 0.16);
      const u = Math.cos(th);
      const v = Math.sin(th);
      const cx = brimX + u * (brimRx - 0.5) * ring;
      const cy = discCy + brimTiltY(u) * ring + v * (brimRy - 0.2) * ring;
      const isCream = ring > 0.9;
      g.ellipse(cx, cy, 1.8, 0.95, isCream ? p.creamLit : p.purpleDeep);
    }
  }
}

function drawWitchHat(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hatSway: number,
  flipLookX: boolean
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const { fSign, pDir, brimX, brimY, discCy, brimRx, brimRy, brimTiltY, brimFrontY } = getWitchHatMetrics(
    base,
    hx,
    hy,
    flipLookX,
    fg
  );
  const isBackView = base === 'N' || base === 'NE';

  const drawRoundEllipticalBrimDisc = () => {
    // Back views (N, NE): draw the full round 3D oval brim disc shaded radially from upper-left
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const u = Math.cos(th);
      const v = Math.sin(th);
      const wave = Math.cos(u * Math.PI * 1.5) * 0.45;
      const cx = brimX + u * brimRx;
      const cy = discCy + v * brimRy + (v > 0 ? wave * 0.4 : -wave * 0.15);
      g.ellipse(cx, cy + 0.5, 1.85, 1.15, p.creamDark);
    }
    for (let ring = 1.0; ring >= 0.35; ring -= 0.08) {
      for (let i = 0; i <= steps; i++) {
        const th = (i / steps) * Math.PI * 2;
        const u = Math.cos(th);
        const v = Math.sin(th);
        const wave = Math.cos(u * Math.PI * 1.5) * 0.45;
        const cx = brimX + u * (brimRx - 0.9) * ring;
        const cy = discCy + v * (brimRy - 0.65) * ring + (v > 0 ? wave * 0.35 * ring : 0);
        const isCreamRim = ring > 0.91;
        const lit = -u * 0.55 - v * 0.45;
        const col = isCreamRim
          ? lit > 0.15
            ? p.creamHi
            : p.creamLit
          : ring < 0.52
          ? p.purpleDeep
          : lit > 0.38
          ? p.purpleLit
          : lit > -0.15
          ? p.purpleMid
          : p.purpleDark;
        g.ellipse(cx, cy, 1.8, 1.15, col);
      }
    }
  };

  const drawFrontCurvedBrim = () => {
    const brimSteps = 38;
    // 1. Shaded inner underside cavity arching cleanly over brow/hair
    for (let i = 0; i <= brimSteps; i++) {
      const th = Math.PI + (i / brimSteps) * Math.PI;
      const u = Math.cos(th);
      const cx = brimX + u * (brimRx - 1.1);
      const archY = brimFrontY(u);
      const innerSpan = (1 - u * u * 0.72) * 1.85;
      g.ellipse(cx, archY + innerSpan * 0.5, 1.85, Math.max(0.75, innerSpan * 0.55), p.purpleDeep);
    }

    // 2. Rounded rolled upper brim surface wrapping smoothly from rounded wings up over the front
    for (let i = 0; i <= brimSteps; i++) {
      const th = Math.PI + (i / brimSteps) * Math.PI;
      const u = Math.cos(th);
      const cx = brimX + u * (brimRx - 0.9);
      const cy = brimFrontY(u) - 0.68;
      const sideWidth = base === 'S' ? 1.05 + u * u * 0.65 : 1.15 + (1 - Math.abs(u)) * 0.45;
      const lit = -u * 0.65;
      g.ellipse(cx, cy + 0.32, 1.9, sideWidth, p.purpleDark);
      g.ellipse(cx - 0.25, cy - 0.15, 1.75, sideWidth * 0.8, lit > 0.22 ? p.purpleLit : p.purpleMid);
      if (lit > 0.35) {
        g.ellipse(cx - 0.4, cy - 0.4, 1.15, sideWidth * 0.45, p.purpleHi);
      }
    }

    // 3. Crisp cream outer brim rim seamlessly meeting the rounded back brim at th = 0 and PI
    for (let i = 0; i <= brimSteps; i++) {
      const th = Math.PI + (i / brimSteps) * Math.PI;
      const u = Math.cos(th);
      const cx = brimX + u * (brimRx - 0.45);
      const cy = brimFrontY(u) + 0.25;
      g.ellipse(cx, cy + 0.36, 1.85, 0.78, p.creamDark);
      g.ellipse(cx, cy - 0.08, 1.78, 0.68, u < 0.2 ? p.creamHi : p.creamLit);
    }
  };

  if (isBackView) {
    drawRoundEllipticalBrimDisc();
  }

  // 2. PLUMP ROUNDED DOME CROWN + GRACEFULLY CURVED WITCH POINT
  const tipLeanBase =
    base === 'S'
      ? -6.0
      : base === 'N'
      ? 4.8
      : base === 'E'
      ? -12.8
      : base === 'W'
      ? 12.8
      : base === 'SE'
      ? -11.2 * fSign
      : -11.4 * fSign;

  const coneBaseX =
    base === 'E'
      ? brimX - 1.1
      : base === 'W'
      ? brimX + 1.1
      : base === 'SE'
      ? brimX - 0.7 * fSign
      : base === 'NE'
      ? brimX - 0.55 * fSign
      : brimX;

  const coneBaseY =
    base === 'S'
      ? brimY - 3.3
      : base === 'SE'
      ? brimY - 2.1
      : base === 'E' || base === 'W'
      ? brimY - 1.8
      : base === 'NE'
      ? brimY + 0.1
      : brimY + 0.75;

  const hatHeight =
    base === 'S' ? 16.0 : base === 'SE' ? 15.6 : base === 'E' || base === 'W' ? 15.2 : base === 'NE' ? 15.4 : 15.6;

  // Keep lower dome upright and plump (`midX` near `coneBaseX`), bending smoothly in the upper half!
  const midX = coneBaseX + tipLeanBase * 0.22 + hatSway * 1.1;
  const midY = coneBaseY - hatHeight * 0.66;
  const tipX = coneBaseX + tipLeanBase + hatSway * 2.8;
  const tipY = coneBaseY - hatHeight + 1.2 + Math.abs(hatSway) * 0.85;

  const baseRx = base === 'E' || base === 'W' ? 10.4 : base === 'SE' || base === 'NE' ? 10.8 : 11.2;

  const coneSlopeOffset = (u: number): number => {
    if (base === 'S') {
      // Gentle convex bowl sitting comfortably inside the brim arch
      return (1 - u * u) * 1.6 - 0.35;
    }
    if (base === 'N') {
      // Rounded lower crown curving cleanly across the back brim disc
      return (1 - u * u) * 3.2 - 0.8;
    }
    if (base === 'SE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 4.4 + (1 - u * u) * 1.4;
    }
    if (base === 'NE') {
      const backWeight = (1 - u * fSign) * 0.5;
      return (backWeight - 0.5) * 3.0 + (1 - u * u) * 2.6 - 0.5;
    }
    const backWeight = (1 - u * pDir) * 0.5;
    return (backWeight - 0.5) * 5.2 + (1 - u * u) * 1.5;
  };

  const conePoint = (t: number) => {
    const mt = 1 - t;
    const cx = mt * mt * coneBaseX + 2 * mt * t * midX + t * t * tipX;
    const cy = mt * mt * coneBaseY + 2 * mt * t * midY + t * t * tipY;
    // Plump rounded bell-dome profile at base tapering smoothly into curved witch tip
    const dome = Math.cos(Math.min(1, t * 1.12) * (Math.PI * 0.44));
    const taper = 1 - Math.pow(t, 1.5) * 0.93;
    const rx = Math.max(0.85, baseRx * (0.48 * dome + 0.52 * taper));
    const ry = Math.max(0.85, (isBackView ? 1.75 : 1.65) * (1 - t * 0.5));
    return { cx, cy, rx, ry };
  };

  const leanSign = tipLeanBase === 0 ? -1 : Math.sign(tipLeanBase);
  const coneSteps = 44;
  for (let i = 0; i <= coneSteps; i++) {
    const t = i / coneSteps;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = Math.max(0, 1 - t * 0.95);
    const subSteps = Math.max(6, Math.round(rx * 1.8));

    for (let j = 0; j <= subSteps; j++) {
      const u = (j / subSteps) * 2 - 1;
      const px = cx + u * rx * 0.94;
      const py = cy + coneSlopeOffset(u) * slopeScale;
      const segRx = Math.max(0.95, (rx * 1.05) / subSteps + 0.65);

      // 3D cylindrical/spherical surface normal shading with upper-left light
      const nx = u;
      const nz = Math.sqrt(Math.max(0.02, 1 - u * u));
      const ny = -0.58 * (1 - t * 0.55);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      let ndotl = ((nx * -0.52 + ny * -0.58 + nz * 0.62) / nLen);

      // Soft felt bend crease shadow where the cone bends over the plump dome
      if (t >= 0.36 && t <= 0.60 && u * leanSign > 0.05) {
        const creaseBand = 1 - Math.abs(t - 0.48) / 0.12;
        ndotl -= creaseBand * 0.36 * Math.min(1, u * leanSign * 1.4);
      }
      // Ambient occlusion shadow just above the band
      if (t >= 0.19 && t <= 0.25) {
        ndotl -= 0.22;
      }

      const col =
        ndotl > 0.60 && t < 0.72
          ? p.purpleHi
          : ndotl > 0.28
          ? p.purpleLit
          : ndotl > -0.06
          ? p.purpleMid
          : ndotl > -0.38
          ? p.purpleDark
          : p.purpleDeep;

      g.ellipse(px, py, segRx, ry, col);
    }
  }

  // Soft rounded felt tip
  g.ellipse(tipX, tipY, 1.3, 1.15, p.purpleDark);
  g.ellipse(tipX - 0.25, tipY - 0.25, 0.85, 0.75, p.purpleLit);

  // 3. 3D Curved Orange-Brown Hat Band hugging the plump dome base
  for (let i = 0; i <= 5; i++) {
    const t = 0.065 + (i / 5) * 0.10;
    const { cx, cy, rx, ry } = conePoint(t);
    const slopeScale = 1 - t * 0.95;
    for (let j = 0; j <= 24; j++) {
      const u = (j / 24) * 2 - 1;
      const px = cx + u * (rx * 0.96);
      const py = cy + coneSlopeOffset(u) * slopeScale;
      const col = u > 0.42 ? p.bandDark : u > -0.35 ? p.bandMid : p.bandLit;
      g.ellipse(px, py, 1.45, ry * 0.56, col);
    }
  }

  // Draw the front curved brim AFTER the dome base on front/side views so the crown sits snugly inside the brim bowl
  if (!isBackView) {
    drawFrontCurvedBrim();
  }

  // 4. Crisp Square Gold Buckle contoured along the round band
  if (base !== 'N') {
    const bandT = 0.12;
    const { cx: bandCx, cy: bandCy, rx: bandRx } = conePoint(bandT);
    const uBk =
      base === 'S'
        ? 0
        : base === 'E'
        ? 0.56
        : base === 'W'
        ? -0.56
        : base === 'SE'
        ? 0.34 * fSign
        : 0.44 * fSign;
    const slopeScale = 1 - bandT * 0.95;
    const bkX = bandCx + uBk * (bandRx * 0.96);
    const bkY = bandCy + coneSlopeOffset(uBk) * slopeScale;
    const dSlope =
      ((coneSlopeOffset(Math.min(1, uBk + 0.15)) - coneSlopeOffset(Math.max(-1, uBk - 0.15))) * slopeScale) /
      Math.max(0.15, (Math.min(1, uBk + 0.15) - Math.max(-1, uBk - 0.15)) * (bandRx * 0.96));
    const bw = base === 'E' || base === 'W' ? 3.2 : 4.2;
    const bh = base === 'S' ? 2.8 : 3.1;
    const hw = bw * 0.5;
    const hh = bh * 0.5;

    for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx += 0.5) {
      if (Math.abs(dx) > hw) continue;
      const yShift = dx * dSlope;
      for (let dy = -Math.ceil(hh); dy <= Math.ceil(hh); dy += 0.5) {
        if (Math.abs(dy) > hh) continue;
        const innerX = Math.abs(dx) <= hw - 0.55 && Math.abs(dy) <= hh - 0.5;
        const hole = bw >= 3.8 && Math.abs(dx) <= 0.75 && Math.abs(dy) <= 0.75;
        const col = hole ? p.bandDark : innerX ? p.goldLit : p.goldDark;
        g.set(bkX + dx, bkY + dy + yShift, col);
      }
    }
    g.set(bkX - hw + 0.6, bkY - hh + 0.45 - (hw - 0.6) * dSlope, p.goldHi);
  }
}

function drawBackHairBehindTorso(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  cy: number,
  headAnchorY: number,
  hairSway: number,
  hairBob: number,
  flipLookX: boolean
) {
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(bx);
  const hpy = fg.sy(headAnchorY);
  const bob = hairBob * 1.0;

  // Long wavy red hair flowing strictly BEHIND torso, belt, collar & boots on front/side views
  if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const waveSign = base === 'E' ? -1 : 1;
    drawWavyRedHairLock(g, hpx - 2.8 * pDir, hpy - 1.6, hpx - 12.6 * pDir - hairSway * 1.0, hpy + 19.6 + bob, 3.4, 1.15, 0.35, false, 0.48, waveSign);
    drawWavyRedHairLock(g, hpx - 2.0 * pDir, hpy - 1.4, hpx - 10.6 * pDir - hairSway * 0.9, hpy + 20.8 + bob, 3.1, 1.05, 1.05, true, 0.50, waveSign);
    drawWavyRedHairLock(g, hpx - 3.6 * pDir, hpy - 1.2, hpx - 14.2 * pDir - hairSway * 1.2, hpy + 17.6 + bob, 2.8, 0.95, 0.7, true, 0.52, waveSign);
  } else if (base === 'SE') {
    const backDir = -fSign;
    drawWavyRedHairLock(g, hpx + backDir * 3.0, hpy - 2.2, hpx + backDir * 11.4 - hairSway * 0.9, hpy + 18.4 + bob, 3.2, 1.35, 0.6, false, 0.54);
    drawWavyRedHairLock(g, hpx + backDir * 4.8, hpy - 2.4, hpx + backDir * 14.4 - hairSway * 1.1, hpy + 19.4 + bob, 3.0, 1.2, 1.6, true, 0.54);
    drawWavyRedHairLock(g, hpx + backDir * 2.0, hpy - 1.6, hpx + backDir * 9.6 - hairSway * 0.8, hpy + 20.6 + bob, 2.8, 1.1, 2.2, true, 0.56);
  } else if (base === 'S') {
    drawWavyRedHairLock(g, fg.sx(bx - 3.6), fg.sy(cy - 3.2), fg.sx(bx - 4.7), fg.sy(cy + 1.7 + bob * 0.35), 2.6, 1.0, 0.4, false);
    drawWavyRedHairLock(g, fg.sx(bx + 3.6), fg.sy(cy - 3.2), fg.sx(bx + 4.7), fg.sy(cy + 1.7 + bob * 0.35), 2.6, 1.0, 2.0, false);
  }
}

function drawMageHead(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  hx: number,
  hy: number,
  hTilt: number,
  hairBob: number,
  hatSway: number,
  opts: MagePoseOpts,
  flipLookX: boolean
) {
  const p = MAGE_PAL;
  const g = fg.grid;
  const fSign = flipLookX ? -1 : 1;
  const hpx = fg.sx(hx);
  const hpy = fg.sy(hy + hTilt);
  const bob = hairBob * 1.0;
  const surprised = opts.faceMood === 'surprised' || opts.faceMood === 'scared';

  // Back brim layer behind head & hair so head sits cleanly INSIDE the witch hat cavity
  drawWitchHatBack(fg, base, hx, hy + hTilt, flipLookX);

  if (base === 'S') {
    // Long wavy red hair emerging cleanly from under the brim and framing shoulders (Elf-matched scale)
    drawWavyRedHairLock(g, hpx - 9.0, hpy - 2.5, hpx - 11.6, hpy + 13.8 + bob, 2.9, 1.35, 0.2, false);
    drawWavyRedHairLock(g, hpx + 9.0, hpy - 2.5, hpx + 11.6, hpy + 13.8 + bob, 2.9, 1.35, 1.8, false);
    drawWavyRedHairLock(g, hpx - 8.2, hpy - 1.8, hpx - 10.2, hpy + 10.2 + bob, 2.4, 1.1, 0.9, true);
    drawWavyRedHairLock(g, hpx + 8.2, hpy - 1.8, hpx + 10.2, hpy + 10.2 + bob, 2.4, 1.1, 2.5, true);

    // Lower hair crown tucked strictly below the brim opening
    g.squircle(hpx, hpy - 1.2, 12.2, 7.0, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 2.0, 10.6, 5.2, p.hairLit, 2.8);

    // Sculpted fair face matching Elf's exact chibi proportions & tapered chin
    g.taperedJaw(hpx, hpy - 3.0, 9.4, 4.5, 10.7, p.skinMid);
    g.taperedJaw(hpx, hpy - 2.7, 8.8, 4.0, 10.0, p.skinLit);
    g.taperedJaw(hpx, hpy + 0.25, 6.8, 3.2, 6.2, p.skinHi);

    // Expressive violet mage eyes + crisp brows (matched to Elf eye scale)
    const eyeY = hpy + 1.8;
    const eyeH = surprised ? 4.5 : 3.5;
    g.line(hpx - 6.2, eyeY - 2.4, hpx - 2.5, eyeY - 2.4, p.hairDark);
    g.line(hpx + 2.5, eyeY - 2.4, hpx + 6.2, eyeY - 2.4, p.hairDark);
    g.rect(hpx - 6.2, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
    g.rect(hpx - 4.9, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
    g.set(hpx - 3.8, eyeY, p.eyeDark);
    g.set(hpx - 5.0, eyeY - 1.2, p.eyeWhite);

    g.rect(hpx + 2.5, eyeY - 1.2, 3.8, eyeH, p.eyeWhite);
    g.rect(hpx + 2.5, eyeY - 1.2, 2.4, eyeH, p.eyeIris);
    g.set(hpx + 3.8, eyeY, p.eyeDark);
    g.set(hpx + 2.5, eyeY - 1.2, p.eyeWhite);

    // Subtle cheek blush & smile/surprise mouth
    g.set(hpx - 6.2, eyeY + 3.6, p.skinMid);
    g.set(hpx + 6.2, eyeY + 3.6, p.skinMid);
    if (surprised) {
      g.ellipse(hpx, hpy + 6.1, 1.6, 1.7, p.skinDark);
    } else if (opts.happySmile) {
      g.ellipse(hpx, hpy + 6.1, 2.2, 1.35, p.skinDark);
      g.ellipse(hpx, hpy + 5.7, 1.6, 0.75, p.creamHi);
    } else {
      g.line(hpx - 1.3, hpy + 6.0, hpx + 1.3, hpy + 6.0, p.skinDark);
    }

    // Swept red bangs & cheek locks emerging neatly out from inside the shaded inner rim
    drawWavyRedHairLock(g, hpx - 8.0, hpy - 3.8, hpx - 9.4, hpy + 4.4, 2.1, 0.8, 0.4, true);
    drawWavyRedHairLock(g, hpx + 8.0, hpy - 3.8, hpx + 9.4, hpy + 4.4, 2.1, 0.8, 2.0, true);
    drawWavyRedHairLock(g, hpx - 4.8, hpy - 4.2, hpx - 7.4, hpy - 0.8, 2.0, 0.5, 0.1, true);
    drawWavyRedHairLock(g, hpx + 2.6, hpy - 4.2, hpx + 5.8, hpy - 0.9, 2.0, 0.5, 1.2, true);
  } else if (base === 'SE') {
    g.squircle(hpx + 0.3 * fSign, hpy - 1.5, 11.8, 7.2, p.hairMid, 2.9);
    g.squircle(hpx + 0.4 * fSign, hpy - 2.3, 10.4, 5.4, p.hairLit, 2.8);

    const fCx = hpx + 3.4 * fSign;
    g.taperedJaw(fCx + 0.5 * fSign, hpy - 1.9, 7.8, 3.6, 9.8, p.skinMid);
    g.taperedJaw(fCx + 0.6 * fSign, hpy - 1.7, 7.2, 3.1, 9.1, p.skinLit);
    g.taperedJaw(fCx + 0.9 * fSign, hpy + 0.35, 5.5, 2.5, 5.8, p.skinHi);

    const eyeY = hpy + 1.75;
    const eyeH = surprised ? 4.4 : 3.4;
    const nearEyeX = fCx + 2.8 * fSign;
    const farEyeX = fCx - 3.3 * fSign;

    // Crisp dark-red eyebrows positioned cleanly above both eyes
    g.line(nearEyeX - 1.5, eyeY - 2.25, nearEyeX + 1.5, eyeY - 2.25, p.hairDark);
    g.line(farEyeX - 1.5, eyeY - 2.25, farEyeX + 1.5, eyeY - 2.25, p.hairDark);

    // Symmetrical 3/4 gaze: sclera on trailing side, violet iris + pupil flush to forward gaze side
    for (const ex of [nearEyeX, farEyeX]) {
      g.rect(ex - 1.6, eyeY - 1.1, 3.3, eyeH, p.eyeWhite);
      g.rect(ex + (flipLookX ? -1.6 : -0.2), eyeY - 1.1, 2.0, eyeH, p.eyeIris);
      g.set(ex + (flipLookX ? -0.6 : 0.7), eyeY + 0.1, p.eyeDark);
      g.set(ex + (flipLookX ? -1.1 : 0.1), eyeY - 1.1, p.eyeWhite);
    }

    // Subtle rosy cheek blush & crisp mouth
    g.set(nearEyeX + 0.6 * fSign, eyeY + 3.5, p.skinMid);
    g.set(farEyeX - 0.5 * fSign, eyeY + 3.5, p.skinMid);
    if (surprised) {
      g.ellipse(fCx + 1.2 * fSign, hpy + 6.0, 1.35, 1.6, p.skinDark);
    } else if (opts.happySmile) {
      g.ellipse(fCx + 1.2 * fSign, hpy + 6.0, 1.85, 1.25, p.skinDark);
      g.ellipse(fCx + 1.2 * fSign, hpy + 5.65, 1.3, 0.7, p.creamHi);
    } else {
      g.line(fCx + 0.15 * fSign, hpy + 5.9, fCx + 2.0 * fSign, hpy + 5.9, p.skinDark);
    }

    // Swept red bangs covering upper forehead cleanly above eyebrows + cheek lock tucked above collar
    drawWavyRedHairLock(g, hpx - 4.6 * fSign, hpy - 3.8, hpx - 6.0 * fSign, hpy + 4.3 + bob * 0.25, 2.0, 0.7, 0.9, true);
    drawWavyRedHairLock(g, fCx - 0.5 * fSign, hpy - 4.6, fCx - 1.8 * fSign, hpy - 2.3, 2.0, 0.25, 0.6, true);
    drawWavyRedHairLock(g, fCx - 2.1 * fSign, hpy - 4.4, fCx - 4.4 * fSign, hpy - 1.8, 2.0, 0.3, 0.3, true);
    drawWavyRedHairLock(g, fCx + 1.4 * fSign, hpy - 4.5, fCx + 4.5 * fSign, hpy - 2.1, 2.05, 0.25, 1.1, true);
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const waveSign = base === 'E' ? -1 : 1;

    g.squircle(hpx - 1.5 * pDir, hpy - 1.2, 10.8, 7.0, p.hairMid, 2.9);
    g.squircle(hpx - 1.0 * pDir, hpy - 2.0, 9.4, 5.2, p.hairLit, 2.8);

    const fCx = hpx + 5.7 * pDir;
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 1.9, 6.1, 2.9, 9.5, p.skinMid);
    g.taperedJaw(fCx - 0.75 * pDir, hpy - 1.7, 5.6, 2.5, 8.9, p.skinLit);

    const eyeY = hpy + 1.7;
    const eyeX = fCx + 0.4 * pDir;
    g.line(eyeX - 1.6, eyeY - 2.4, eyeX + 1.6, eyeY - 2.4, p.hairDark);
    g.rect(eyeX - 1.6, eyeY - 1.2, 3.2, surprised ? 4.5 : 3.5, p.eyeWhite);
    g.rect(eyeX + (pDir > 0 ? -0.1 : -1.5), eyeY - 1.2, 1.75, surprised ? 4.5 : 3.5, p.eyeIris);
    g.set(eyeX + (pDir > 0 ? 0.6 : -0.6), eyeY, p.eyeDark);
    g.set(eyeX + (pDir > 0 ? 0 : -1.1), eyeY - 1.2, p.eyeWhite);

    drawWavyRedHairLock(g, hpx - 1.4 * pDir, hpy - 3.8, hpx - 2.5 * pDir, hpy + 4.4, 2.0, 0.7, 0.7, true, 0.76, waveSign);
    drawWavyRedHairLock(g, fCx - 1.4 * pDir, hpy - 4.2, fCx + 1.8 * pDir, hpy - 1.2, 1.9, 0.45, 0.2, true, 0.76, waveSign);
  } else if (base === 'NE') {
    const backDir = -fSign;
    g.squircle(hpx - 0.5 * fSign, hpy - 1.2, 11.4, 7.2, p.hairMid, 2.9);
    g.squircle(hpx - 0.6 * fSign, hpy - 2.0, 10.0, 5.4, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx + backDir * 1.2, hpy - 1.3, hpx + backDir * 3.0, hpy + 20.0 + bob, 4.9, 0.85, 0.8, false, 0.40);
    drawWavyRedHairLock(g, hpx + backDir * 4.0, hpy - 1.6, hpx + backDir * 7.2, hpy + 19.5 + bob, 3.7, 1.15, 0.4, false, 0.50);
    drawWavyRedHairLock(g, hpx + backDir * 1.5, hpy - 1.8, hpx + backDir * 3.4, hpy + 21.6 + bob, 3.8, 1.1, 1.0, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 1.4, hpy - 1.6, hpx - backDir * 0.6, hpy + 20.5 + bob, 3.5, 1.05, 1.5, true, 0.52);
    drawWavyRedHairLock(g, hpx - backDir * 3.6, hpy - 1.4, hpx - backDir * 4.0, hpy + 18.4 + bob, 3.1, 0.95, 2.0, true, 0.54);
  } else {
    g.squircle(hpx, hpy - 1.2, 12.0, 7.2, p.hairMid, 2.9);
    g.squircle(hpx, hpy - 2.0, 10.6, 5.4, p.hairLit, 2.8);
    drawWavyRedHairLock(g, hpx, hpy - 1.2, hpx, hpy + 20.0 + bob, 5.0, 0.85, 1.1, false, 0.36);
    drawWavyRedHairLock(g, hpx - 4.8, hpy - 1.6, hpx - 6.0, hpy + 19.2 + bob, 3.9, 1.1, 0.4, false, 0.48);
    drawWavyRedHairLock(g, hpx + 4.8, hpy - 1.6, hpx + 6.0, hpy + 19.2 + bob, 3.9, 1.1, 2.0, false, 0.48);
    drawWavyRedHairLock(g, hpx - 2.8, hpy - 1.8, hpx - 3.4, hpy + 21.0 + bob, 3.8, 1.1, 0.7, true, 0.52);
    drawWavyRedHairLock(g, hpx + 0.5, hpy - 1.8, hpx + 0.6, hpy + 21.6 + bob, 3.9, 1.0, 1.3, true, 0.52);
    drawWavyRedHairLock(g, hpx + 3.2, hpy - 1.8, hpx + 3.8, hpy + 20.6 + bob, 3.7, 1.1, 2.2, true, 0.52);
  }

  if (!opts.deferHat) {
    drawWitchHat(fg, base, hx, hy + hTilt, hatSway, flipLookX);
  }
}

interface StaffHandPose {
  seatX: number;
  seatY: number;
  staffHx: number;
  staffHy: number;
  dirX: number;
  dirY: number;
  aboveLen: number;
  belowLen: number;
  freeHx: number;
  freeHy: number;
  staffBehind: boolean;
  freeBehind: boolean;
}

function getMageStaffPose(
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  bx: number,
  torsoY: number,
  opts: MagePoseOpts,
  flipLookX: boolean
): StaffHandPose {
  const mode = opts.staffMode ?? 'upright';
  const isSW = base === 'SE' && flipLookX;
  const isNW = base === 'NE' && flipLookX;
  const fSign = flipLookX ? -1 : 1;
  const isSouthish = base === 'S' || base === 'SE';
  const pitch = opts.broomPitch ?? 0;

  // Base broom-riding axis (from rear bristles -> through her seated lap -> forward to orb head)
  // N faces strictly North (0, -1) and S faces strictly South (0, +1) matching the mage's exact facing!
  let dirX =
    base === 'E'
      ? 0.98
      : base === 'W'
      ? -0.98
      : base === 'SE'
      ? 0.90 * fSign
      : base === 'S'
      ? 0
      : base === 'NE'
      ? 0.89 * fSign
      : 0; // N: straight north away from camera
  let dirY =
    base === 'E' || base === 'W'
      ? -0.14
      : base === 'SE'
      ? 0.28
      : base === 'S'
      ? 1.0
      : base === 'NE'
      ? -0.34
      : -1.0;

  let aboveLen =
    base === 'N'
      ? 10.6
      : base === 'S'
      ? 3.75 - pitch * 1.4
      : base === 'NE'
      ? 6.6
      : base === 'SE'
      ? 6.1
      : 6.35;
  let belowLen =
    base === 'N'
      ? 1.85 + pitch * 1.1
      : base === 'S'
      ? 2.15 + pitch * 1.1
      : base === 'NE'
      ? 4.7
      : 4.95;

  if (mode === 'flickWindup') {
    if (base === 'S') {
      aboveLen = 3.0;
      belowLen = 2.6;
    } else if (base === 'N') {
      aboveLen = 9.8;
      belowLen = 2.3;
    } else {
      dirY -= 0.24;
      aboveLen -= 0.2;
    }
  } else if (mode === 'flickCast') {
    if (base === 'S') {
      dirX = 0;
      dirY = 1.0;
      aboveLen = 4.55;
      belowLen = 1.9;
    } else if (base === 'N') {
      dirX = 0;
      dirY = -1.0;
      // Thrust straight north so blazing fire orb peeks cleanly right above her hat crest without clipping
      aboveLen = Math.min(13.6, Math.max(8.5, torsoY - 1.1));
      belowLen = 1.55;
    } else if (base === 'E' || base === 'W') {
      dirX = base === 'E' ? 0.99 : -0.99;
      dirY = 0.08;
      aboveLen += 0.35;
    } else if (base === 'SE') {
      dirX = 0.92 * fSign;
      dirY = 0.36;
      aboveLen += 0.35;
    } else {
      dirX = 0.85 * fSign;
      dirY = -0.44;
      aboveLen += 0.35;
    }
  } else if (mode === 'flickRecover') {
    if (base === 'S') {
      aboveLen = 3.45;
    } else if (base === 'N') {
      aboveLen = 11.4;
    } else {
      dirY -= 0.09;
    }
  } else if (mode === 'novaRaise' || mode === 'novaHold' || mode === 'levelUpHold') {
    // Rears broom-staff upward while preserving exact facing direction (N stays straight N, S stays straight S!)
    if (base === 'S') {
      dirX = 0;
      dirY = 1.0;
      // Foreshortened upward-reared nose pointing straight South: frost/gold orb sits cleanly centered below her chin
      aboveLen = mode === 'novaRaise' ? 2.55 : 2.15;
      belowLen = 2.5;
    } else if (base === 'N') {
      dirX = 0;
      dirY = -1.0;
      // Frost/gold orb rises straight North peeking proudly above the witch hat crown, clamped inside frame
      aboveLen = Math.min(14.0, Math.max(8.8, torsoY - 0.6));
      belowLen = 2.35;
    } else if (base === 'E' || base === 'W') {
      dirX = (base === 'E' ? 1 : -1) * 0.76;
      dirY = -0.58;
      aboveLen = 6.9;
      belowLen = 4.6;
    } else if (base === 'SE') {
      dirX = 0.72 * fSign;
      dirY = -0.60;
      aboveLen = 6.9;
      belowLen = 4.6;
    } else {
      dirX = 0.72 * fSign;
      dirY = -0.62;
      aboveLen = 7.0;
      belowLen = 4.6;
    }
  }

  // Apply gentle broom pitch offset on lateral & diagonal directions (N/S stay strictly vertical)
  if (base !== 'N' && base !== 'S') {
    dirY -= pitch * 0.78;
  }
  const mag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / mag;
  const uy = dirY / mag;

  // Seated pelvis anchor tucked cleanly BELOW her leather belt (torsoY + 1.15..2.05) so shaft never slices across her belly
  const seatX =
    base === 'E'
      ? bx + 0.25
      : base === 'W'
      ? bx - 0.25
      : base === 'SE'
      ? bx + 0.1 * fSign
      : bx;
  const seatY =
    base === 'N' || base === 'NE'
      ? torsoY + (opts.squash ? 2.15 : 2.45)
      : base === 'S'
      ? torsoY + (opts.squash ? 2.15 : 2.4)
      : torsoY + (opts.squash ? 2.05 : 2.35);

  if (mode === 'spin') {
    const ang = opts.staffSpinRad ?? 0;
    const dxS = Math.cos(ang);
    const dyS = Math.sin(ang);
    const sideOutSign = isSouthish ? 1 : base === 'E' ? 1 : -1;
    const staffBehind = base === 'N' || (base === 'NE' && !isNW) || base === 'E' || (base === 'SE' && !isSW);
    const freeBehind = base === 'N' || isNW || base === 'W' || isSW;
    return {
      seatX,
      seatY,
      staffHx: base === 'E' ? bx + 2.4 : base === 'W' ? bx - 2.4 : bx + sideOutSign * 4.5,
      staffHy: torsoY - 0.5,
      dirX: dxS,
      dirY: dyS,
      aboveLen: 4.9,
      belowLen: 3.7,
      freeHx: base === 'S' ? bx - 4.4 : bx - sideOutSign * 3.8,
      freeHy: torsoY + 0.8,
      staffBehind,
      freeBehind,
    };
  }

  // Symmetric, mirror-accurate hand placement gripping the front broom handle ahead of her seated lap
  let staffHx: number;
  let staffHy: number;
  let freeHx: number;
  let freeHy: number;

  if (base === 'S') {
    if (mode === 'novaHold' || mode === 'levelUpHold') {
      // Both hands raised cleanly out to the sides channeling the centered frost/gold orb
      staffHx = bx + 4.1;
      staffHy = torsoY - 1.2;
      freeHx = bx - 4.1;
      freeHy = torsoY - 1.2;
    } else if (mode === 'flickCast') {
      staffHx = bx + 0.85;
      staffHy = seatY + 1.45;
      freeHx = bx - 3.6;
      freeHy = torsoY + 0.6;
    } else {
      // Both hands symmetrically gripping the centered forward broom shaft below her gold belt buckle
      staffHx = bx + 0.9;
      staffHy = seatY + 1.05;
      freeHx = bx - 0.9;
      freeHy = seatY + 1.05;
    }
  } else if (base === 'N') {
    if (mode === 'novaHold' || mode === 'levelUpHold') {
      staffHx = bx - 4.2;
      staffHy = torsoY - 1.3;
      freeHx = bx + 4.2;
      freeHy = torsoY - 1.3;
    } else {
      // Both arms tucked naturally forward behind her torso gripping the front broom handle
      staffHx = bx - 2.4;
      staffHy = torsoY + 0.9;
      freeHx = bx + 2.4;
      freeHy = torsoY + 0.9;
    }
  } else if (base === 'E' || base === 'W') {
    const pDir = base === 'E' ? 1 : -1;
    const nearGrip = mode === 'novaHold' || mode === 'levelUpHold' ? 2.85 : 2.65;
    const farGrip = mode === 'novaHold' || mode === 'levelUpHold' ? 3.8 : 3.55;
    staffHx = seatX + ux * nearGrip;
    staffHy = seatY + uy * nearGrip - 0.12;
    if (mode === 'novaHold' || mode === 'levelUpHold') {
      freeHx = bx - 1.9 * pDir;
      freeHy = torsoY - 1.4;
    } else if (mode === 'flickCast') {
      freeHx = bx - 1.6 * pDir;
      freeHy = torsoY + 0.4;
    } else {
      freeHx = seatX + ux * farGrip;
      freeHy = seatY + uy * farGrip - 0.1;
    }
  } else if (base === 'SE') {
    // True mirror symmetry across SE (fSign=+1) and SW (fSign=-1)
    const leadGrip = mode === 'novaHold' || mode === 'levelUpHold' ? 2.9 : 2.75;
    const trailGrip = 1.35;
    staffHx = seatX + ux * leadGrip;
    staffHy = seatY + uy * leadGrip - 0.1;
    if (mode === 'novaHold' || mode === 'levelUpHold') {
      freeHx = bx - 3.9 * fSign;
      freeHy = torsoY - 1.4;
    } else if (mode === 'flickCast') {
      freeHx = bx - 3.4 * fSign;
      freeHy = torsoY + 0.5;
    } else {
      freeHx = seatX + ux * trailGrip;
      freeHy = seatY + uy * trailGrip - 0.18;
    }
  } else {
    // NE / NW: true mirror symmetry across NE (fSign=+1) and NW (fSign=-1)
    const leadGrip = 2.9;
    staffHx = seatX + ux * leadGrip;
    staffHy = seatY + uy * leadGrip - 0.1;
    if (mode === 'novaHold' || mode === 'levelUpHold') {
      freeHx = bx - 3.9 * fSign;
      freeHy = torsoY - 1.4;
    } else {
      freeHx = bx - 2.3 * fSign;
      freeHy = torsoY + 0.85;
    }
  }

  const staffBehind = base === 'N' || base === 'NE';
  const freeBehind =
    base === 'N' ||
    base === 'NE' ||
    base === 'E' ||
    base === 'W';

  return {
    seatX,
    seatY,
    staffHx,
    staffHy,
    dirX: ux,
    dirY: uy,
    aboveLen,
    belowLen,
    freeHx,
    freeHy,
    staffBehind,
    freeBehind,
  };
}

function drawStandingMage(
  fg: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: MagePoseOpts,
  flipLookX = false
): { orbX: number; orbY: number } {
  const p = MAGE_PAL;
  const g = fg.grid;
  const hairBob = opts.hairBob ?? 0;
  const hatSway = opts.hatSway ?? 0;
  const cloakShift = opts.cloakSway ?? 0;
  const stretchOffset = opts.stretch ? -1 : 0;
  const squashOffset = opts.squash ? 1 : 0;
  const grab = Boolean(opts.oneHandGrab);
  const hasPetBroom = Boolean(opts.petBroom);
  const riding = opts.riding !== false && !grab && !hasPetBroom && opts.staffMode !== 'spin';
  const sw = opts.dangleSway ?? 0;
  const drooping = Boolean(opts.dangling && !opts.armsUp && opts.faceMood !== 'surprised');
  const leftOnViewerLeft = base === 'N' || base === 'NE';
  const hangDx = grab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
  const bodySway = opts.dangling ? sw : 0;
  const legSwing = opts.dangling ? sw * 2 : 0;
  const headDrop = drooping ? 2 : grab ? 1 : 0;
  const bx = cx + hangDx + bodySway;

  const torsoY = cy + squashOffset;
  const legTopY = torsoY + 2.05;
  const orbMode: OrbMode = opts.orbMode ?? 'lavender';

  const staffPose = getMageStaffPose(base, bx, torsoY, opts, flipLookX);
  const isNorthView = base === 'N' || base === 'NE';
  const fSign = flipLookX ? -1 : 1;

  const headY = torsoY - 5.75 + stretchOffset + headDrop;
  const hTilt = opts.faceMood === 'surprised' || opts.faceMood === 'scared' ? -1 : drooping ? 1 : 0;

  // Anatomical shoulders — properly mirror-flipped with fSign on SE/SW and NE/NW when riding!
  const staffShX =
    base === 'E'
      ? riding
        ? bx - 0.25
        : bx + 0.8
      : base === 'W'
      ? riding
        ? bx + 0.25
        : bx - 0.8
      : base === 'SE'
      ? riding
        ? bx + 3.05 * fSign
        : bx + 3.3
      : base === 'NE'
      ? riding
        ? bx + 3.05 * fSign
        : bx - 3.3
      : base === 'N'
      ? bx - 3.15
      : bx + 3.15;
  const freeShX =
    base === 'E'
      ? riding
        ? bx + 0.85
        : bx - 0.3
      : base === 'W'
      ? riding
        ? bx - 0.85
        : bx + 0.3
      : base === 'SE'
      ? riding
        ? bx - 3.05 * fSign
        : bx - 3.3
      : base === 'NE'
      ? riding
        ? bx - 3.05 * fSign
        : bx + 3.3
      : base === 'N'
      ? bx + 3.15
      : bx - 3.15;
  const staffElbow =
    base === 'E'
      ? 0.35
      : base === 'W'
      ? -0.35
      : base === 'SE' || base === 'NE'
      ? riding
        ? 0.45 * fSign
        : base === 'NE'
        ? -0.45
        : 0.45
      : base === 'N'
      ? -0.45
      : 0.45;
  const freeElbow = -staffElbow;
  const shY = torsoY - 0.95;

  const armsUpLeftHx =
    base === 'E' ? bx + 2.4 : base === 'W' ? bx - 2.4 : base === 'N' || base === 'NE' ? bx - 4.9 : bx + 4.9;
  const armsUpRightHx =
    base === 'E' ? bx - 1.6 : base === 'W' ? bx + 1.6 : base === 'N' || base === 'NE' ? bx + 4.9 : bx - 4.9;
  const armsUpLeftHy = base === 'E' || base === 'W' ? torsoY - 6.0 : torsoY - 6.3;
  const armsUpRightHy = base === 'E' || base === 'W' ? torsoY - 5.8 : torsoY - 6.3;
  const armsUpStaffDirX =
    base === 'S' || base === 'SE' || base === 'E' ? 0.45 : -0.45;
  const armsUpLeftBehind = staffPose.staffBehind;
  const armsUpRightBehind = staffPose.freeBehind;

  const outSign = base === 'E' ? 1 : base === 'W' ? -1 : leftOnViewerLeft ? 1 : -1;
  const grabOffShX =
    base === 'E' ? bx + 0.5 : base === 'W' ? bx - 0.5 : leftOnViewerLeft ? bx + 3.5 : bx - 3.5;
  const grabOffHandX = grabOffShX + legSwing * 1.25 + outSign * 0.65;
  const grabOffHandY = cy + 3.8;
  const grabStaffHx = grabOffHandX + outSign * 0.2 + sw * 0.45;
  const grabStaffHy = grabOffHandY + 0.35;

  let trackedOrb: { orbX: number; orbY: number } = {
    orbX: staffPose.seatX + staffPose.dirX * (staffPose.aboveLen + 1.15),
    orbY: staffPose.seatY + staffPose.dirY * (staffPose.aboveLen + 1.15),
  };

  // Helper to draw far or near riding leg straddling cleanly around the broom-staff
  const drawRidingLeg = (side: 'far' | 'near') => {
    const legKick = (opts.legL ?? 0) * 0.6;
    if (base === 'S' || base === 'N') {
      if (side === 'far') return;
      // Perfectly symmetric thighs & cuffed brown boots flanking the center broom corridor
      const lx = bx - 3.55 + legKick * 0.25;
      const rx = bx + 1.65 - legKick * 0.25;
      fg.rect(lx, legTopY + 0.15, 1.9, 1.85, p.purpleDark);
      fg.rect(lx, legTopY + 1.5, 1.9, 0.6, p.bootCuff);
      fg.rect(lx, legTopY + 2.0, 1.9, 1.3, p.bootMid);
      if (base === 'S') fg.set(lx + 0.45, legTopY + 2.55, p.bootLit);

      fg.rect(rx, legTopY + 0.15, 1.9, 1.85, p.purpleDark);
      fg.rect(rx, legTopY + 1.5, 1.9, 0.6, p.bootCuff);
      fg.rect(rx, legTopY + 2.0, 1.9, 1.3, base === 'S' ? p.bootMid : p.bootDark);
      if (base === 'S') fg.set(rx + 0.45, legTopY + 2.55, p.bootLit);
    } else if (base === 'E' || base === 'W') {
      const pDir = base === 'E' ? 1 : -1;
      if (side === 'far') {
        // Far leg peeks forward/behind the wooden broom shaft (drawn BEFORE front broom)
        const fxBoot = bx + 1.25 * pDir;
        fg.rect(fxBoot - 0.85, legTopY + 0.35, 1.75, 1.65, p.purpleDeep);
        fg.rect(fxBoot - 0.85, legTopY + 1.75, 1.85, 1.2, p.bootDark);
      } else {
        // Near leg drapes cleanly OVER the broom shaft with a fitted robe thigh flap above it
        const nxBoot = bx - 0.65 * pDir + legKick * pDir;
        // Soft skirt drape & dark contact shadow over the shaft seam
        fg.ellipse(nxBoot + 0.15 * pDir, staffPose.seatY - 0.15, 1.9, 0.95, p.purpleDark);
        fg.ellipse(nxBoot + 0.1 * pDir, staffPose.seatY - 0.35, 1.6, 0.72, p.purpleMid);
        g.line(
          fg.sx(nxBoot - 1.35),
          fg.sy(staffPose.seatY + 0.45),
          fg.sx(nxBoot + 1.45),
          fg.sy(staffPose.seatY + 0.45),
          p.creamLit
        );
        // Crisp separation shadow just under skirt hem flap resting over the shaft
        g.line(
          fg.sx(nxBoot - 1.15),
          fg.sy(staffPose.seatY + 0.62),
          fg.sx(nxBoot + 1.25),
          fg.sy(staffPose.seatY + 0.62),
          p.purpleDeep
        );
        // Near thigh & dangling cuffed boot clearly in front of broom pole
        fg.rect(nxBoot - 0.9, staffPose.seatY + 0.25, 1.95, 1.45, p.purpleDark);
        fg.rect(nxBoot - 0.9, staffPose.seatY + 1.3, 1.95, 0.58, p.bootCuff);
        fg.rect(nxBoot - 0.9, staffPose.seatY + 1.8, 2.05, 1.25, p.bootMid);
        fg.set(nxBoot + (pDir > 0 ? 0.75 : -0.55), staffPose.seatY + 2.35, p.bootLit);
      }
    } else if (base === 'SE') {
      // SE / SW front-3/4 views: far leg behind broom shaft, near leg & skirt fold draped OVER broom shaft
      if (side === 'far') {
        const fxBoot = bx + 1.85 * fSign;
        fg.rect(fxBoot - 0.9, legTopY + 0.25, 1.8, 1.75, p.purpleDeep);
        fg.rect(fxBoot - 0.9, legTopY + 1.55, 1.8, 0.5, p.bootCuff);
        fg.rect(fxBoot - 0.9, legTopY + 1.95, 1.85, 1.2, p.bootDark);
      } else {
        const nxBoot = bx - 1.55 * fSign + legKick * 0.5 * fSign;
        // Seated purple robe fold covering where the broom enters beneath her near hip
        fg.ellipse(nxBoot + 0.35 * fSign, staffPose.seatY - 0.18, 1.95, 0.92, p.purpleDark);
        fg.ellipse(nxBoot + 0.3 * fSign, staffPose.seatY - 0.36, 1.65, 0.7, p.purpleMid);
        g.line(
          fg.sx(nxBoot - 1.25),
          fg.sy(staffPose.seatY + 0.42),
          fg.sx(nxBoot + 1.45),
          fg.sy(staffPose.seatY + 0.42),
          p.creamLit
        );
        g.line(
          fg.sx(nxBoot - 1.1),
          fg.sy(staffPose.seatY + 0.6),
          fg.sx(nxBoot + 1.25),
          fg.sy(staffPose.seatY + 0.6),
          p.purpleDeep
        );
        fg.rect(nxBoot - 0.95, staffPose.seatY + 0.22, 1.95, 1.45, p.purpleDark);
        fg.rect(nxBoot - 0.95, staffPose.seatY + 1.28, 1.95, 0.58, p.bootCuff);
        fg.rect(nxBoot - 0.95, staffPose.seatY + 1.78, 2.0, 1.25, p.bootMid);
        fg.set(nxBoot + 0.45 * fSign, staffPose.seatY + 2.35, p.bootLit);
      }
    } else {
      // NE / NW back-3/4 views: symmetric boots on left/right of seat center
      if (side === 'far') {
        const fxBoot = bx + 1.95 * fSign;
        fg.rect(fxBoot - 0.9, legTopY + 0.2, 1.8, 1.75, p.purpleDeep);
        fg.rect(fxBoot - 0.9, legTopY + 1.55, 1.8, 0.55, p.bootCuff);
        fg.rect(fxBoot - 0.9, legTopY + 1.98, 1.85, 1.2, p.bootDark);
      } else {
        const nxBoot = bx - 1.85 * fSign + legKick * 0.45 * fSign;
        fg.rect(nxBoot - 0.9, legTopY + 0.15, 1.9, 1.8, p.purpleDark);
        fg.rect(nxBoot - 0.9, legTopY + 1.5, 1.9, 0.58, p.bootCuff);
        fg.rect(nxBoot - 0.9, legTopY + 1.95, 1.95, 1.25, p.bootMid);
      }
    }
  };

  // 0A. When riding facing NORTH/NE/NW, the FRONT broom-staff handle & glowing orb lie behind her torso away from viewer
  if (riding && isNorthView) {
    trackedOrb = drawBroomMageStaff(
      fg,
      staffPose.seatX,
      staffPose.seatY,
      staffPose.dirX,
      staffPose.dirY,
      staffPose.aboveLen,
      staffPose.belowLen,
      orbMode,
      base === 'N' ? false : true,
      'front'
    );
  }

  // 0B. When riding facing SOUTH/SE/SW/E/W, the REAR broom tail & straw bristles flare cleanly behind her hair & robe
  if (riding && !isNorthView) {
    drawBroomMageStaff(
      fg,
      staffPose.seatX,
      staffPose.seatY,
      staffPose.dirX,
      staffPose.dirY,
      staffPose.aboveLen,
      staffPose.belowLen,
      orbMode,
      true,
      'rear',
      base === 'S' ? 0.95 : 1.0
    );
  }

  // 1. LONG WAVY RED HAIR FLOWING BEHIND TORSO
  drawBackHairBehindTorso(fg, base, bx, torsoY, headY + hTilt, cloakShift, hairBob, flipLookX);

  // 2. BACK-LAYER ARMS & NON-RIDING STAFF
  if (!grab && !opts.sitting) {
    if (opts.armsUp) {
      if (armsUpLeftBehind) {
        drawMageArm(fg, staffShX, shY, armsUpLeftHx, armsUpLeftHy, staffElbow, true);
        trackedOrb = drawBroomMageStaff(fg, armsUpLeftHx, armsUpLeftHy, armsUpStaffDirX, -0.88, 4.6, 3.7, orbMode, true, 'full');
      }
      if (armsUpRightBehind) {
        drawMageArm(fg, freeShX, shY, armsUpRightHx, armsUpRightHy, freeElbow, true);
      }
    } else if (riding) {
      if (staffPose.staffBehind) {
        drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, true);
      }
      if (staffPose.freeBehind) {
        drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, true);
      }
    } else {
      if (staffPose.staffBehind) {
        drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, true);
        trackedOrb = drawBroomMageStaff(
          fg,
          staffPose.staffHx,
          staffPose.staffHy,
          staffPose.dirX,
          staffPose.dirY,
          staffPose.aboveLen,
          staffPose.belowLen,
          orbMode,
          true,
          'full'
        );
      }
      if (staffPose.freeBehind) {
        drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, true);
      }
    }
  }

  // 3. FAR RIDING LEG (or seated campfire log + leaning broom-staff, or standing/dangling legs)
  const drawLeaningMageStaff = (logY: number) => {
    const isWest = base === 'W' || (flipLookX && (base === 'SE' || base === 'NE'));
    const staffSide = isWest ? 1 : -1;
    const stX = bx + staffSide * 6.0;
    const stY = logY - 1.4;
    trackedOrb = drawBroomMageStaff(
      fg,
      stX,
      stY,
      -staffSide * 0.2,
      -0.98,
      5.2,
      3.8,
      orbMode,
      isNorthView,
      'full',
      0.86
    );
  };

  if (opts.sitting) {
    const logY = opts.sitLogY ?? 23.8;
    if (isNorthView) {
      fg.rect(bx - 3, logY + 0.9, 2, 1.8, p.bootDark);
      fg.rect(bx + 2, logY + 0.9, 2, 1.8, p.bootDark);
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      if (!opts.hideSittingBroom) drawLeaningMageStaff(logY);
    } else {
      drawCampfireLogProp(fg, base, bx, logY, flipLookX);
      if (!opts.hideSittingBroom) drawLeaningMageStaff(logY);
      const fwdX = base === 'E' ? 1.4 : base === 'W' ? -1.4 : base === 'SE' ? 0.65 * fSign : 0;
      if (base === 'S') {
        fg.rect(bx - 3.1, logY - 0.7, 2.0, 1.7, p.purpleDark);
        fg.rect(bx - 3.1, logY + 0.8, 2.0, 0.7, p.bootCuff);
        fg.rect(bx - 3.1, logY + 1.4, 2.0, 1.4, p.bootMid);

        fg.rect(bx + 1.3, logY - 0.7, 2.0, 1.7, p.purpleDeep);
        fg.rect(bx + 1.3, logY + 0.8, 2.0, 0.7, p.bootCuff);
        fg.rect(bx + 1.3, logY + 1.4, 2.0, 1.4, p.bootDark);
      } else if (base === 'SE') {
        const farX = flipLookX ? bx + 1.1 : bx - 3.1;
        const nearX = flipLookX ? bx - 2.7 : bx + 0.7;
        fg.rect(farX + fwdX * 0.5, logY - 0.7, 2.0, 1.7, p.purpleDeep);
        fg.rect(farX + fwdX * 0.5, logY + 1.0, 2.0, 1.8, p.bootDark);

        fg.rect(nearX + fwdX, logY - 0.6, 2.0, 1.7, p.purpleDark);
        fg.rect(nearX + fwdX, logY + 0.9, 2.0, 0.7, p.bootCuff);
        fg.rect(nearX + fwdX, logY + 1.5, 2.0, 1.4, p.bootMid);
      } else {
        const backX = base === 'W' ? bx + 0.4 : bx - 2.4;
        const frontX = base === 'W' ? bx - 1.9 : bx - 0.1;
        fg.rect(backX + fwdX * 0.6, logY - 0.7, 2.0, 1.7, p.purpleDeep);
        fg.rect(backX + fwdX * 0.6, logY + 1.0, 2.0, 1.8, p.bootDark);

        fg.rect(frontX + fwdX, logY - 0.6, 2.0, 1.7, p.purpleDark);
        fg.rect(frontX + fwdX, logY + 0.9, 2.0, 0.7, p.bootCuff);
        fg.rect(frontX + fwdX, logY + 1.5, 2.0, 1.4, p.bootMid);
        fg.set(frontX + fwdX + (base === 'W' ? -0.6 : 1.8), logY + 2.4, p.bootLit);
      }
    }
  } else if (riding) {
    drawRidingLeg('far');
  } else if (opts.dangling) {
    const legEnd = grab ? 5 : 6;
    if (base === 'S' || base === 'N') {
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx + 2 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
    } else if (base === 'W') {
      fg.rect(bx + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx - 3 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx - 3 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx - 3 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    } else {
      fg.rect(bx - 2 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDeep);
      fg.rect(bx - 2 + legSwing, cy + legEnd, 2, 1.3, p.bootDark);
      fg.rect(bx + 1 + legSwing, cy + 3, 2, legEnd - 2.3, p.purpleDark);
      fg.rect(bx + 1 + legSwing, cy + legEnd - 0.6, 2, 0.7, p.bootCuff);
      fg.rect(bx + 1 + legSwing, cy + legEnd, 2, 1.3, p.bootMid);
    }
  } else if (opts.squash) {
    fg.rect(bx - 3.5, legTopY, 2, 1.8, p.purpleDark);
    fg.rect(bx - 3.5, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx - 3.5, legTopY + 1.8, 2, 1.2, p.bootMid);
    fg.rect(bx + 1.8, legTopY, 2, 1.8, p.purpleDeep);
    fg.rect(bx + 1.8, legTopY + 1.3, 2, 0.6, p.bootCuff);
    fg.rect(bx + 1.8, legTopY + 1.8, 2, 1.2, p.bootDark);
  } else if (base === 'S' || base === 'N') {
    const lFootY = Math.min(26.4, legTopY + 2.8);
    const rFootY = Math.min(26.4, legTopY + 2.8);
    fg.rect(bx - 3, legTopY, 2, Math.max(1.5, lFootY - legTopY - 0.9), p.purpleDark);
    fg.rect(bx - 3, lFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx - 3, lFootY - 0.5, 2, 1.3, p.bootMid);

    fg.rect(bx + 2, legTopY, 2, Math.max(1.5, rFootY - legTopY - 0.9), p.purpleDeep);
    fg.rect(bx + 2, rFootY - 1.1, 2, 0.7, p.bootCuff);
    fg.rect(bx + 2, rFootY - 0.5, 2, 1.3, p.bootDark);
  } else if (base === 'W') {
    const lx = bx - 3;
    const rx = bx;
    fg.rect(rx, legTopY, 2, 2.0, p.purpleDeep);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(lx, legTopY, 2, 2.0, p.purpleDark);
    fg.rect(lx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootMid);
  } else {
    const lx = bx - 2;
    const rx = bx + 1;
    fg.rect(lx, legTopY, 2, 2.0, p.purpleDeep);
    fg.rect(lx, legTopY + 1.7, 2, 1.3, p.bootDark);
    fg.rect(rx, legTopY, 2, 2.0, p.purpleDark);
    fg.rect(rx, legTopY + 1.2, 2, 0.6, p.bootCuff);
    fg.rect(rx, legTopY + 1.7, 2, 1.3, p.bootMid);
  }

  // On straight S and N while riding, both boots sit symmetrically flanking the center broom BEFORE the robe hem & center shaft
  if (riding && (base === 'S' || base === 'N')) {
    drawRidingLeg('near');
  }

  // 4. FLOWING WIZARD ROBE WITH CRISP CREAM TRIM, LEATHER WAISTBELT & COLLAR
  const robeH = opts.squash ? 2.6 : opts.stretch ? 3.3 : 3.0;
  if (base === 'S' || base === 'N') {
    const robeW = opts.squash ? 5.0 : 4.4;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx - 0.5, torsoY - 0.55, robeW - 1.5, robeH - 1.1, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.7), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.7), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.9), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.9), fg.sy(torsoY + 2.9), p.creamMid);
    if (base === 'S') {
      g.line(fg.sx(bx - 1.5), fg.sy(torsoY - 1.6), fg.sx(bx), fg.sy(torsoY - 0.1), p.creamLit);
      g.line(fg.sx(bx + 1.5), fg.sy(torsoY - 1.6), fg.sx(bx), fg.sy(torsoY - 0.1), p.creamLit);
      g.line(fg.sx(bx), fg.sy(torsoY - 0.05), fg.sx(bx), fg.sy(torsoY + 2.6), p.creamMid);
    }
    fg.rect(bx - 4.0, torsoY + 1.15, 8.0, 0.95, p.beltLit);
    fg.rect(bx - 3.9, torsoY + 1.75, 7.8, 0.35, p.beltDark);
    if (base === 'S') {
      fg.rect(bx - 0.75, torsoY + 1.15, 1.5, 0.95, p.goldDark);
      fg.rect(bx - 0.4, torsoY + 1.3, 0.8, 0.65, p.goldLit);
    }
  } else if (base === 'SE' || base === 'NE') {
    const robeW = opts.squash ? 4.6 : 4.1;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx + 0.3 * fSign, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx - 0.25 * fSign, torsoY - 0.55, robeW - 1.4, robeH - 1.1, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.65), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.65), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.85), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.85), fg.sy(torsoY + 2.9), p.creamMid);
    if (base === 'SE') {
      g.line(fg.sx(bx + 1.2 * fSign), fg.sy(torsoY - 1.2), fg.sx(bx + 1.4 * fSign), fg.sy(torsoY + 2.6), p.creamMid);
    }
    fg.rect(bx - 3.6, torsoY + 1.15, 7.2, 0.95, p.beltLit);
    fg.rect(bx - 3.5, torsoY + 1.75, 7.0, 0.35, p.beltDark);
    if (base === 'SE') {
      fg.rect(bx + 0.75 * fSign, torsoY + 1.15, 1.3, 0.95, p.goldDark);
      fg.rect(bx + 1.0 * fSign, torsoY + 1.3, 0.7, 0.65, p.goldLit);
    }
  } else {
    const pDir = base === 'E' ? 1 : -1;
    const robeW = opts.squash ? 4.1 : 3.6;
    fg.ellipse(bx, torsoY + 0.4, robeW, robeH + 0.15, p.purpleDark);
    fg.ellipse(bx + 0.3 * pDir, torsoY + 0.05, robeW - 0.35, robeH - 0.15, p.purpleMid);
    fg.ellipse(bx + 0.25 * pDir, torsoY - 0.55, robeW - 1.3, robeH - 1.1, p.purpleLit);
    g.line(fg.sx(bx - robeW + 0.65), fg.sy(torsoY + 2.65), fg.sx(bx + robeW - 0.65), fg.sy(torsoY + 2.65), p.creamLit);
    g.line(fg.sx(bx - robeW + 0.85), fg.sy(torsoY + 2.9), fg.sx(bx + robeW - 0.85), fg.sy(torsoY + 2.9), p.creamMid);
    g.line(fg.sx(bx + 2.0 * pDir), fg.sy(torsoY - 1.0), fg.sx(bx + 2.1 * pDir), fg.sy(torsoY + 2.6), p.creamMid);
    fg.rect(bx - 3.1, torsoY + 1.15, 6.2, 0.95, p.beltLit);
    fg.rect(bx - 3.0, torsoY + 1.75, 6.0, 0.35, p.beltDark);
  }

  // Fitted purple robe collar
  const collarY = torsoY - 1.9 + stretchOffset * 0.5;
  fg.ellipse(bx, collarY, base === 'E' || base === 'W' ? 3.4 : 4.0, 1.05, p.purpleDark);
  fg.ellipse(bx, collarY - 0.15, base === 'E' || base === 'W' ? 2.8 : 3.3, 0.75, p.purpleMid);

  // 4B. Front broom-staff handle & orb emerging cleanly below the belt on S/SE/SW/E/W
  if (riding && !isNorthView) {
    // Subtle dark contact shadow tucked where the broom shaft leaves her seated robe hem
    fg.ellipse(staffPose.seatX, staffPose.seatY + 0.1, 1.05, 0.55, p.purpleDeep);
    trackedOrb = drawBroomMageStaff(
      fg,
      staffPose.seatX,
      staffPose.seatY,
      staffPose.dirX,
      staffPose.dirY,
      staffPose.aboveLen,
      staffPose.belowLen,
      orbMode,
      false,
      'front'
    );
    // In S view, crisp small center hem tuck over the shaft entry so the stick emerges FROM UNDER her robe skirt
    if (base === 'S') {
      fg.ellipse(bx, staffPose.seatY - 0.35, 1.35, 0.42, p.purpleDark);
      g.line(fg.sx(bx - 1.1), fg.sy(staffPose.seatY - 0.08), fg.sx(bx + 1.1), fg.sy(staffPose.seatY - 0.08), p.creamMid);
    }
  }

  // 4C. Near riding leg straddling cleanly OVER the broom shaft on E/W/SE/SW (and on NE/NW behind emerging rear tail)
  if (riding && base !== 'S' && base !== 'N') {
    drawRidingLeg('near');
  }

  // 4D. On back views (N, NE, NW), draw rear broom tail projecting toward camera BELOW her back hair & hat!
  // Drawing rear broom BEFORE drawMageHead ensures her long wavy red hair drapes naturally OVER her back/seat and is never sliced by wood.
  if (riding && isNorthView) {
    // Small dark seat-cavity shadow right under the lower robe hem where the tail exits
    fg.ellipse(staffPose.seatX, staffPose.seatY + 0.15, 1.15, 0.52, p.purpleDeep);
    drawBroomMageStaff(
      fg,
      staffPose.seatX,
      staffPose.seatY,
      staffPose.dirX,
      staffPose.dirY,
      staffPose.aboveLen,
      staffPose.belowLen,
      orbMode,
      false,
      'rear',
      base === 'N' ? 0.94 : 1.0
    );
    // Small curved back-robe hem tuck overlapping the very start of the rear shaft so it exits from UNDER her robe
    fg.ellipse(staffPose.seatX, staffPose.seatY - 0.32, 1.35, 0.45, p.purpleDark);
    g.line(
      fg.sx(staffPose.seatX - 1.15),
      fg.sy(staffPose.seatY - 0.05),
      fg.sx(staffPose.seatX + 1.15),
      fg.sy(staffPose.seatY - 0.05),
      p.creamMid
    );
  }

  // 5. LONG WAVY RED HAIR + FACE (+ HAT ON FRONT/SIDE VIEWS)
  const deferHat = isNorthView;
  drawMageHead(fg, base, bx, headY, hTilt, hairBob, hatSway, { ...opts, deferHat }, flipLookX);

  // 6. FOREGROUND ARMS & HANDS (or empty resting sleeves / marshmallow roasting stick when sitting on log)
  if (opts.sitting) {
    const sf = opts.sitFrame ?? 0;
    const react = opts.sitReaction ?? 'calm';
    if (react === 'frightened') {
      if (base === 'S') {
        drawSeatedFrightenedArm(fg, bx - 3.2, shY, bx - 5.0, torsoY - 5.8, p.purpleMid, p.skinLit, p.purpleDark, sf, -1);
        drawSeatedFrightenedArm(fg, bx + 3.2, shY, bx + 5.0, torsoY - 5.8, p.purpleMid, p.skinLit, p.purpleDark, sf, 1);
      } else if (base === 'SE') {
        drawSeatedFrightenedArm(fg, bx + 3.3 * fSign, shY, bx + 4.8 * fSign, torsoY - 5.6, p.purpleDark, p.skinMid, p.purpleDeep, sf, fSign);
        drawSeatedFrightenedArm(fg, bx - 3.3 * fSign, shY, bx - 5.2 * fSign, torsoY - 6.0, p.purpleMid, p.skinLit, p.purpleDark, sf, -fSign as -1 | 1);
      } else if (base === 'E') {
        drawSeatedFrightenedArm(fg, bx - 0.1, shY, bx + 4.2, torsoY - 6.2, p.purpleMid, p.skinLit, p.purpleDark, sf, 1);
      } else if (base === 'W') {
        drawSeatedFrightenedArm(fg, bx + 0.1, shY, bx - 4.2, torsoY - 6.2, p.purpleMid, p.skinLit, p.purpleDark, sf, -1);
      }
    } else if (react === 'wave') {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 3.2, shY, bx - 2.3, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
        drawSeatedWaveArm(fg, bx + 3.2, shY, bx + 5.2, torsoY - 5.6, p.purpleMid, p.skinLit, p.purpleDark, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.1, p.purpleDark, p.skinMid, p.purpleDeep);
        drawSeatedWaveArm(fg, bx - 3.3 * fSign, shY, bx - 5.3 * fSign, torsoY - 5.8, p.purpleMid, p.skinLit, p.purpleDark, sf);
      } else if (base === 'E') {
        drawSeatedWaveArm(fg, bx - 0.1, shY, bx + 4.0, torsoY - 5.8, p.purpleMid, p.skinLit, p.purpleDark, sf);
      } else if (base === 'W') {
        drawSeatedWaveArm(fg, bx + 0.1, shY, bx - 4.0, torsoY - 5.8, p.purpleMid, p.skinLit, p.purpleDark, sf);
      }
    } else if (opts.roastMarshmallow) {
      if (base === 'S') {
        drawSeatedRestArm(fg, bx - 3.2, shY, bx - 2.3, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
        const rhX = bx + 2.2;
        const rhY = torsoY + 2.4;
        drawSeatedRestArm(fg, bx + 3.2, shY, rhX, rhY, p.purpleMid, p.skinLit, p.purpleDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, -0.18, 0.98, 6.2, sf);
      } else if (base === 'SE') {
        drawSeatedRestArm(fg, bx - 3.3 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
        const fhX = bx + 4.3 * fSign;
        const fhY = torsoY + 1.0;
        drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, fhX, fhY, p.purpleMid, p.skinLit, p.purpleDark);
        drawRoastingMarshmallowStick(fg, fhX, fhY, 0.88 * fSign, 0.48, 8.0, sf);
      } else if (base === 'E') {
        const rhX = bx + 3.4;
        const rhY = torsoY + 1.1;
        drawSeatedRestArm(fg, bx - 0.1, shY, rhX, rhY, p.purpleMid, p.skinLit, p.purpleDark);
        drawRoastingMarshmallowStick(fg, rhX, rhY, 0.96, -0.2, 8.2, sf);
      } else if (base === 'W') {
        const lhX = bx - 3.4;
        const lhY = torsoY + 1.1;
        drawSeatedRestArm(fg, bx + 0.1, shY, lhX, lhY, p.purpleMid, p.skinLit, p.purpleDark);
        drawRoastingMarshmallowStick(fg, lhX, lhY, -0.96, -0.2, 8.2, sf);
      }
    } else if (base === 'S') {
      drawSeatedRestArm(fg, bx - 3.2, shY, bx - 2.3, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
      drawSeatedRestArm(fg, bx + 3.2, shY, bx + 2.3, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
    } else if (base === 'SE') {
      drawSeatedRestArm(fg, bx - 3.3 * fSign, shY, bx - 1.3 * fSign, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
      drawSeatedRestArm(fg, bx + 3.3 * fSign, shY, bx + 2.2 * fSign, torsoY + 2.1, p.purpleDark, p.skinMid, p.purpleDeep);
    } else if (base === 'E') {
      drawSeatedRestArm(fg, bx - 0.1, shY, bx + 2.2, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
    } else if (base === 'W') {
      drawSeatedRestArm(fg, bx + 0.1, shY, bx - 2.2, torsoY + 2.3, p.purpleMid, p.skinLit, p.purpleDark);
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
    drawMageArm(fg, grabShoulderX, shY - 0.5, handX, handY, 0, base === 'E', 'grab');

    drawMageArm(fg, grabOffShX, shY, grabOffHandX, grabOffHandY, outSign * 0.35, isNorthView, 'dangle');
    if (!hasPetBroom) {
      trackedOrb = drawBroomMageStaff(
        fg,
        grabStaffHx,
        grabStaffHy,
        outSign * 0.65 + sw * 0.45,
        0.76,
        4.8,
        3.8,
        orbMode,
        isNorthView,
        'full'
      );
    }
  } else if (opts.armsUp) {
    if (!armsUpLeftBehind) {
      drawMageArm(fg, staffShX, shY, armsUpLeftHx, armsUpLeftHy, staffElbow, false);
      trackedOrb = drawBroomMageStaff(fg, armsUpLeftHx, armsUpLeftHy, armsUpStaffDirX, -0.88, 4.6, 3.7, orbMode, false, 'full');
    }
    if (!armsUpRightBehind) {
      drawMageArm(fg, freeShX, shY, armsUpRightHx, armsUpRightHy, freeElbow, false);
    }
  } else if (riding) {
    if (!staffPose.staffBehind) {
      drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, false);
    }
    if (!staffPose.freeBehind) {
      drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, false);
    }
  } else if (hasPetBroom) {
    // Surprised / free-floating arms when broom separates before/after overhead grab
    const spreadSign = base === 'N' || base === 'NE' ? -1 : 1;
    const armL = base === 'E' ? bx + 2.2 : base === 'W' ? bx - 2.2 : bx - 4.4 * spreadSign;
    const armR = base === 'E' ? bx - 2.0 : base === 'W' ? bx + 2.0 : bx + 4.4 * spreadSign;
    drawMageArm(fg, staffShX, shY, armL, torsoY - 0.6, staffElbow, staffPose.staffBehind);
    drawMageArm(fg, freeShX, shY, armR, torsoY - 0.4, freeElbow, staffPose.freeBehind);
  } else {
    if (!staffPose.staffBehind) {
      drawMageArm(fg, staffShX, shY, staffPose.staffHx, staffPose.staffHy, staffElbow, false);
      drawBroomMageStaff(
        fg,
        staffPose.staffHx,
        staffPose.staffHy,
        staffPose.dirX,
        staffPose.dirY,
        staffPose.aboveLen,
        staffPose.belowLen,
        orbMode,
        false,
        'full'
      );
    }
    if (!staffPose.freeBehind) {
      drawMageArm(fg, freeShX, shY, staffPose.freeHx, staffPose.freeHy, freeElbow, false);
    }
  }

  // 7. On back views (N, NE, NW), draw the witch hat cleanly over back head & nape
  if (deferHat) {
    drawWitchHat(fg, base, bx, headY + hTilt, hatSway, flipLookX);
  }

  return trackedOrb;
}

function drawMagePetBroom(
  petFg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bgAura: ScaledPixelGrid,
  bx: number,
  torsoY: number,
  pet: PetBroomOpts,
  orbMode: OrbMode,
  frame: number
): { orbX: number; orbY: number; behind: boolean } {
  const p = MAGE_PAL;
  const cosT = Math.cos(pet.theta);
  const sinT = Math.sin(pet.theta);
  const behind = sinT <= 0;
  const bobY = pet.bobY ?? Math.sin(pet.theta * 2) * 1.05;
  const petX = bx + cosT * pet.orbitRx;
  const petY = torsoY - 1.1 + sinT * pet.orbitRy + bobY;

  // Tangent vector along clockwise-from-top ellipse orbit so glowing orb nose always leads flight
  const tx = sinT * pet.orbitRx;
  const ty = -cosT * pet.orbitRy * 0.85 + Math.cos(pet.theta * 2) * 0.6;
  const tMag = Math.hypot(tx, ty) || 1;
  const ux = tx / tMag;
  const uy = ty / tMag;

  const bristleScale = pet.bristleScale ?? 0.84 + Math.sin(frame * 1.4) * 0.06;
  const { orbX, orbY } = drawBroomMageStaff(
    petFg,
    petX,
    petY,
    ux,
    uy,
    3.35,
    2.75,
    orbMode,
    behind,
    'full',
    bristleScale
  );
  petFg.outline(p.outline);

  // Cute trailing magic wake motes fluttering behind the pet broom bristles
  const trailGrid = behind ? bgAura : fx;
  const tailX = petX - ux * 5.2;
  const tailY = petY - uy * 5.2;
  trailGrid.blend(tailX, tailY, p.orbGlowIdle);
  trailGrid.set(tailX - ux * 1.4, tailY - uy * 1.4 + (frame % 2 === 0 ? -0.35 : 0.35), p.orbLit);
  trailGrid.set(tailX - ux * 2.5, tailY - uy * 2.5, p.broomHi);

  return { orbX, orbY, behind };
}

export function drawMageDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  sitOpts?: CampSitOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = MAGE_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;

  const shadowGrid = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const bgAura = new ScaledPixelGrid(W, H);

  const BASE_CY = 18.2;
  const GROUND_Y = 27;

  let offX = 0;
  let offY = 0;
  let whiteFlash = false;
  let shadowRx = 6.2;
  let shadowAlpha = 76;
  const pose: MagePoseOpts = {};

  if (state === 'idle') {
    // Default riding hover stance: floats calmly astride her glowing broom-staff, witch hat tip swaying
    const bobMap = [0, -0.35, -0.7, -0.95, -0.7, -0.35, 0, 0.25];
    const swayMap = [0, 0.38, 0.72, 0.42, 0, -0.38, -0.72, -0.42];
    const pitchMap = [0, 0.03, 0.06, 0.04, 0, -0.03, -0.05, -0.02];
    const pulseMap = [0.35, 0.55, 0.85, 1.0, 0.9, 0.65, 0.45, 0.35];
    offY = bobMap[frame];
    pose.broomPitch = pitchMap[frame];
    pose.hatSway = swayMap[frame];
    pose.hairBob = swayMap[frame] * 0.45;
    pose.cloakSway = frame >= 2 && frame <= 5 ? 0.35 : 0;
    pose.staffMode = 'upright';
    pose.orbMode = 'lavender';
    pose.orbPulse = pulseMap[frame];
  } else if (state === 'move') {
    // 8-frame effortless broom levitation glide across hexes (no crouch, hop, squash, or landing dust)
    const glideX = [-0.35, 0.05, 0.48, 0.85, 0.98, 0.78, 0.36, -0.08];
    const levitateY = [-0.55, -0.85, -1.12, -1.25, -1.18, -0.98, -0.76, -0.58];
    const pitchMap = [-0.04, -0.06, -0.08, -0.09, -0.08, -0.06, -0.04, -0.03];
    const swayMap = [-0.48, -0.58, -0.68, -0.74, -0.7, -0.62, -0.52, -0.45];
    const pulseMap = [0.62, 0.74, 0.88, 0.96, 0.92, 0.8, 0.68, 0.6];
    offX = glideX[frame];
    offY = levitateY[frame];
    pose.broomPitch = pitchMap[frame];
    pose.hatSway = swayMap[frame];
    pose.hairBob = 0.45 + Math.sin((frame / 8) * Math.PI * 2) * 0.16;
    pose.cloakSway = 0.92 + Math.sin((frame / 8) * Math.PI * 2) * 0.18;
    pose.staffMode = 'upright';
    pose.orbMode = 'lavender';
    pose.orbPulse = pulseMap[frame];
    shadowRx = 5.45 - Math.abs(levitateY[frame]) * 0.22;
    shadowAlpha = Math.round(64 - Math.abs(levitateY[frame]) * 6);
  } else if (state === 'attack' || state === 'passive') {
    // Tilts & flicks the nose of her broom-staff forward to launch a fire bolt from the blazing orb
    pose.orbMode = frame >= 1 && frame <= 4 ? 'fire' : 'lavender';
    if (frame === 0 || frame === 1) {
      offX = frame === 0 ? -0.4 : -0.8;
      offY = -0.25;
      pose.staffMode = 'flickWindup';
      pose.hatSway = -0.35;
    } else if (frame === 2 || frame === 3) {
      offX = frame === 2 ? 0.55 : 0.95;
      offY = 0.15;
      pose.staffMode = 'flickCast';
      pose.hatSway = 0.55;
      pose.cloakSway = 0.65;
    } else if (frame === 4 || frame === 5) {
      offX = 0.3;
      offY = 0;
      pose.staffMode = 'flickRecover';
      pose.hatSway = 0.2;
    } else {
      pose.staffMode = 'upright';
    }
  } else if (state === 'super') {
    // 12-frame Glacial Nova: rears high astride broom-staff -> frost orb overhead with circling shards (f3..8) -> swoops back down (f9..11)
    pose.orbMode = frame <= 10 ? 'frost' : 'lavender';
    if (frame === 0) {
      offY = 0.8;
      pose.squash = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.2;
      shadowRx = 6.8;
      shadowAlpha = 88;
    } else if (frame === 1) {
      offY = -1.1;
      pose.stretch = true;
      pose.staffMode = 'novaRaise';
      pose.hatSway = -0.35;
      shadowRx = 5.4;
      shadowAlpha = 68;
    } else if (frame === 2) {
      offY = -2.4;
      pose.stretch = true;
      pose.staffMode = 'novaHold';
      pose.hatSway = -0.4;
      pose.cloakSway = 0.55;
      shadowRx = 4.6;
      shadowAlpha = 52;
    } else if (frame >= 3 && frame <= 8) {
      const hoverFloat = [0, 0, 0, -3.1, -3.4, -3.2, -3.45, -3.25, -2.9][frame];
      offY = hoverFloat;
      pose.staffMode = 'novaHold';
      pose.stretch = frame <= 5;
      pose.hatSway = frame % 2 === 0 ? -0.45 : -0.18;
      pose.cloakSway = 0.65;
      shadowRx = 4.2;
      shadowAlpha = 44;
    } else if (frame === 9) {
      offY = -1.1;
      pose.staffMode = 'upright';
      pose.broomPitch = -0.12;
      pose.hatSway = 0.25;
      pose.cloakSway = 0.6;
      shadowRx = 5.4;
      shadowAlpha = 68;
    } else if (frame === 10) {
      offY = 0.75;
      pose.squash = true;
      pose.staffMode = 'upright';
      pose.broomPitch = 0.14;
      pose.hatSway = 0.35;
      pose.cloakSway = 0.45;
      shadowRx = 7.0;
      shadowAlpha = 88;
    } else {
      offY = 0;
      pose.staffMode = 'upright';
    }
  } else if (state === 'hit') {
    pose.staffMode = 'upright';
    if (frame === 0) {
      offX = -1;
      offY = -0.3;
      pose.broomPitch = 0.14;
    } else if (frame === 1 || frame === 2) {
      offX = -2.2;
      offY = -0.7;
      pose.broomPitch = 0.26;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.2;
      offY = 0.2;
      pose.broomPitch = 0.16;
    } else if (frame === 4) {
      offX = -1.6;
      offY = 0.5;
      pose.broomPitch = 0.08;
    } else if (frame === 5) {
      offX = -1;
      offY = 0.1;
    } else if (frame === 6) {
      offX = -0.4;
      offY = 0;
    }
  } else if (state === 'lift') {
    pose.staffMode = 'upright';
    pose.hairBob = 0.4;
    pose.hatSway = frame >= 3 ? -0.4 : 0.25;
    pose.orbMode = 'lavender';
    if (frame === 0) {
      offY = 1;
      pose.squash = true;
      shadowRx = 7.0;
      shadowAlpha = 90;
    } else if (frame === 1) {
      offY = -0.4;
      pose.faceMood = 'surprised';
      pose.orbPulse = 0.7;
      // Broom pops loose beneath her in surprise and springs alive as an independent flying pet
      pose.petBroom = { theta: 0.45 * Math.PI, orbitRx: 4.8, orbitRy: 3.6, bobY: 2.5, bristleScale: 0.88 };
    } else if (frame === 2) {
      offY = -1.2;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      pose.orbPulse = 0.75;
      pose.petBroom = { theta: 0.24 * Math.PI, orbitRx: 7.8, orbitRy: 3.2, bobY: 1.4, bristleScale: 0.86 };
      shadowRx = 5.2;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = -1.8;
      pose.stretch = true;
      pose.oneHandGrab = true;
      pose.faceMood = 'surprised';
      pose.orbPulse = 0.8;
      pose.petBroom = { theta: -0.06 * Math.PI, orbitRx: 9.6, orbitRy: 2.8, bobY: 0.2, bristleScale: 0.84 };
      shadowRx = 4.8;
      shadowAlpha = 66;
    } else if (frame === 4) {
      offY = -2.2;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -1;
      pose.faceMood = 'surprised';
      pose.orbPulse = 0.7;
      pose.petBroom = { theta: -0.42 * Math.PI, orbitRx: 9.8, orbitRy: 3.0, bobY: -0.7, bristleScale: 0.82 };
      shadowRx = 4.4;
      shadowAlpha = 60;
    } else if (frame === 5) {
      offY = -2.8;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 1;
      pose.orbPulse = 0.65;
      pose.petBroom = { theta: -0.78 * Math.PI, orbitRx: 9.8, orbitRy: 3.1, bobY: -0.4, bristleScale: 0.84 };
      shadowRx = 3.8;
      shadowAlpha = 50;
    } else if (frame === 6) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = -0.5;
      pose.orbPulse = 0.75;
      pose.petBroom = { theta: -1.14 * Math.PI, orbitRx: 9.8, orbitRy: 3.3, bobY: 0.45, bristleScale: 0.86 };
      shadowRx = 3.5;
      shadowAlpha = 46;
    } else if (frame === 7) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.dangleSway = 0;
      pose.orbPulse = 0.85;
      pose.petBroom = { theta: -1.42 * Math.PI, orbitRx: 9.9, orbitRy: 3.4, bobY: 0.85, bristleScale: 0.85 };
      shadowRx = 3.4;
      shadowAlpha = 44;
    }
  } else if (state === 'float') {
    const swayMap = [-1, -1, -0.5, 0, 1, 1, 0.5, 0];
    const bobMap = [0, -0.8, -1, -0.4, 0.8, 1, 0.4, 0];
    offY = -2 + bobMap[frame];
    pose.dangling = true;
    pose.oneHandGrab = true;
    pose.dangleSway = swayMap[frame];
    pose.hatSway = swayMap[frame] * 0.85;
    pose.hairBob = swayMap[frame] * 0.45;
    pose.cloakSway = 0.6;
    pose.orbMode = 'lavender';
    pose.orbPulse = 0.55 + Math.sin((frame / 8) * Math.PI * 2) * 0.35;
    // Separated broom-staff orbits smoothly 360 degrees around her like a playful flying pet
    pose.petBroom = {
      theta: 0.35 * Math.PI - (frame / 8) * Math.PI * 2,
      orbitRx: 9.9,
      orbitRy: 3.4,
    };
    shadowRx = 3.5;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    pose.cloakSway = frame === 1 || frame === 2 ? 1.1 : 0.4;
    if (frame === 0) {
      offY = -3;
      pose.dangling = true;
      pose.oneHandGrab = true;
      pose.petBroom = { theta: 0.42 * Math.PI, orbitRx: 5.4, orbitRy: 3.2, bobY: 2.3, bristleScale: 0.85 };
      shadowRx = 3.4;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -2.5;
      pose.armsUp = true;
      pose.riding = false;
      pose.faceMood = 'surprised';
      pose.dangling = true;
      pose.hatSway = -0.55;
      shadowRx = 4.0;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -1.6;
      pose.armsUp = true;
      pose.riding = false;
      pose.faceMood = 'scared';
      pose.dangling = true;
      pose.hatSway = 0.55;
      shadowRx = 4.8;
      shadowAlpha = 72;
    } else if (frame === 3) {
      offY = 1.6;
      pose.squash = true;
      pose.broomPitch = 0.14;
      shadowRx = 7.4;
      shadowAlpha = 92;
    } else if (frame === 4) {
      offY = -0.2;
      pose.broomPitch = 0.05;
      shadowRx = 6.5;
      shadowAlpha = 80;
    } else if (frame === 5) {
      offY = -1.0;
      pose.stretch = true;
      shadowRx = 5.6;
      shadowAlpha = 74;
    } else {
      offY = 0;
    }
  } else if (state === 'level_up') {
    // 8-frame Upgrade: crouch -> float higher astride pitched broom-staff -> orb absorbs golden Valor light & sparkles orbit -> renewal flash -> settle
    pose.cloakSway = frame >= 1 && frame <= 5 ? 0.65 : 0.15;
    pose.hairBob = frame >= 1 && frame <= 5 ? 0.45 : 0;
    if (frame === 0) {
      offY = 1.0;
      pose.staffMode = 'upright';
      pose.orbMode = 'lavender';
      pose.squash = true;
      shadowRx = 6.8;
      shadowAlpha = 90;
    } else if (frame === 1) {
      offY = -2.8;
      pose.staffMode = 'levelUpHold';
      pose.orbMode = 'gold';
      pose.orbPulse = 0.55;
      pose.stretch = true;
      pose.hatSway = -0.3;
      shadowRx = 4.5;
      shadowAlpha = 54;
    } else if (frame === 2) {
      offY = -3.6;
      pose.staffMode = 'levelUpHold';
      pose.orbMode = 'gold';
      pose.orbPulse = 0.85;
      pose.hatSway = 0.25;
      shadowRx = 4.2;
      shadowAlpha = 48;
    } else if (frame === 3) {
      offY = -4.0;
      pose.staffMode = 'levelUpHold';
      pose.orbMode = 'gold';
      pose.orbPulse = 1.0;
      pose.hatSway = -0.2;
      shadowRx = 4.0;
      shadowAlpha = 44;
    } else if (frame === 4) {
      offY = -3.5;
      pose.staffMode = 'levelUpHold';
      pose.orbMode = 'gold';
      pose.orbPulse = 0.8;
      pose.hatSway = 0.2;
      shadowRx = 4.2;
      shadowAlpha = 46;
    } else if (frame === 5) {
      offY = -3.0;
      pose.staffMode = 'upright';
      pose.orbMode = 'lavender';
      pose.orbPulse = 1.0;
      shadowRx = 4.5;
      shadowAlpha = 52;
      whiteFlash = true;
    } else if (frame === 6) {
      offY = -1.4;
      pose.staffMode = 'upright';
      pose.orbMode = 'lavender';
      pose.orbPulse = 0.7;
      shadowRx = 5.4;
      shadowAlpha = 68;
    } else {
      offY = 0.25;
      pose.staffMode = 'upright';
      pose.orbMode = 'lavender';
      shadowRx = 6.3;
      shadowAlpha = 78;
    }
  } else if (state === 'victory') {
    // Mage victory: spins the broom-staff, orb sparkles, little hop back astride with hat bobbing, bright smile
    pose.orbMode = 'lavender';
    pose.orbSparkle = true;
    if (frame === 0) {
      offY = 0.4;
      pose.riding = false;
      pose.staffMode = 'spin';
      pose.staffSpinRad = -Math.PI * 0.48;
      pose.hatSway = -0.25;
      pose.cloakSway = 0.25;
    } else if (frame === 1) {
      offY = 0;
      pose.riding = false;
      pose.staffMode = 'spin';
      pose.staffSpinRad = Math.PI * 0.1;
      pose.hatSway = 0.3;
      pose.cloakSway = 0.55;
      shadowRx = 5.8;
    } else if (frame === 2) {
      offY = -0.2;
      pose.riding = false;
      pose.staffMode = 'spin';
      pose.staffSpinRad = Math.PI * 0.65;
      pose.hatSway = -0.35;
      pose.cloakSway = 0.6;
      shadowRx = 5.7;
    } else if (frame === 3) {
      offY = 0.9;
      pose.riding = false;
      pose.squash = true;
      pose.staffMode = 'spin';
      pose.staffSpinRad = Math.PI * 1.18;
      pose.hatSway = 0.45;
      pose.cloakSway = 0.35;
      shadowRx = 6.7;
    } else if (frame === 4) {
      offY = -2.2;
      pose.stretch = true;
      pose.staffMode = 'upright';
      pose.broomPitch = 0.18;
      pose.hatSway = -0.95;
      pose.hairBob = 0.7;
      pose.cloakSway = 0.85;
      pose.happySmile = true;
      shadowRx = 4.6;
      shadowAlpha = 58;
    } else if (frame === 5) {
      offY = -1.0;
      pose.staffMode = 'upright';
      pose.broomPitch = 0.08;
      pose.hatSway = 0.9;
      pose.hairBob = 0.5;
      pose.cloakSway = 0.55;
      pose.happySmile = true;
      shadowRx = 5.2;
      shadowAlpha = 68;
    } else if (frame === 6) {
      offY = 0.55;
      pose.squash = true;
      pose.staffMode = 'upright';
      pose.broomPitch = -0.05;
      pose.hatSway = -0.35;
      pose.cloakSway = 0.2;
      pose.happySmile = true;
      shadowRx = 6.5;
    } else {
      offY = 0;
      pose.staffMode = 'upright';
      pose.hatSway = 0;
      pose.happySmile = true;
      shadowRx = 6.2;
    }
  } else if (state === 'sit') {
    const react = sitOpts?.sitReaction ?? 'calm';
    const bobMap = [0, 0, -0.35, -0.55, -0.55, -0.35, 0, 0];
    const waveBob = [0, -0.25, -0.5, -0.6, -0.45, -0.2, -0.1, 0];
    const frightBob = [-1.45, -2.05, -1.25, -0.45, 0.15, -0.1, 0.3, 0.45];
    const frightShiver = [-0.5, 0.55, -0.4, 0.35, -0.2, 0.15, 0, 0];
    offY = 2.4 + (react === 'frightened' ? frightBob[frame] : react === 'wave' ? waveBob[frame] : bobMap[frame]);
    if (react === 'frightened') offX = frightShiver[frame];
    pose.riding = false;
    pose.sitting = true;
    pose.sitLogY = 23.8;
    pose.hideSittingBroom = sitOpts?.hideSittingBroom;
    pose.roastMarshmallow = react === 'calm' ? sitOpts?.roastMarshmallow : false;
    pose.sitReaction = react;
    pose.sitFrame = frame;
    pose.orbMode = 'lavender';
    pose.orbPulse = [0.25, 0.45, 0.7, 0.9, 0.8, 0.55, 0.35, 0.25][frame];
    pose.hatSway =
      react === 'frightened'
        ? [-0.6, 0.65, -0.45, 0.3, -0.2, 0.1, 0, 0][frame]
        : [0, 0.15, 0.25, 0.3, 0.25, 0.1, -0.1, -0.05][frame];
    pose.hairBob =
      react === 'frightened'
        ? [-0.8, -1.0, -0.5, 0.2, 0.4, 0.2, 0, 0][frame]
        : frame >= 2 && frame <= 5
        ? 0.35
        : 0;
    if (react === 'frightened') {
      pose.faceMood = 'scared';
      pose.happySmile = false;
    } else {
      pose.happySmile = true;
    }
    shadowRx = 8.2;
    shadowAlpha = 94;
  }

  // DEATH ANIMATION (8 frames): wobbles off broom -> falls beside hat & fallen broom-staff
  if (state === 'death') {
    const flipLookX = dir === 'SW' || dir === 'NW';
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.5 : 6.0, 2.1, [12, 14, 20, 88], true);

    if (frame === 0) {
      drawStandingMage(fg, base, staggerBack(0.5), BASE_CY + 0.8, { broomPitch: 0.25, hatSway: -0.35 }, flipLookX);
    } else if (frame === 1) {
      drawStandingMage(fg, base, staggerBack(1.1), BASE_CY + 2.2, { broomPitch: 0.45, hairBob: 0.6, hatSway: -0.6 }, flipLookX);
    } else if (frame === 2) {
      drawStandingMage(fg, base, staggerBack(2.0), BASE_CY + 4.2, { riding: false, legL: 1, legR: -1, squash: true, hatSway: -0.8 }, flipLookX);
    } else if (frame === 3) {
      fg.ellipse(15.0, 25.0, 5.2, 2.5, p.purpleMid);
      fg.line(12.2, 25.2, 17.8, 25.2, p.creamLit);
      fg.ellipse(11.1, 24.1, 3.0, 2.5, p.hairLit);
      // Fallen purple witch hat + cream brim + orange band + fallen broom-staff
      fg.ellipse(9.2, 25.2, 3.2, 1.35, p.creamLit);
      fg.ellipse(8.0, 24.2, 2.0, 1.65, p.purpleDark);
      fg.set(8.8, 24.7, p.goldLit);
      drawBroomMageStaff(fg, 19.6, 25.7, 0.92, 0.25, 2.8, 2.3, 'lavender', false, 'full', 0.72);
    } else if (frame === 4) {
      // Robe and hair dissolving into arcane lavender sparkles
      fg.ellipse(15.5, 26.1, 4.8, 1.8, p.purpleDark);
      fg.ellipse(12.0, 25.4, 2.5, 1.8, p.hairMid);
      fg.ellipse(10.5, 25.5, 2.8, 1.2, p.creamLit);
      fg.scaleAlpha(0.85);
    } else if (frame === 5) {
      // Body dissolves completely into purple motes; witch hat drops to center ground
      fg.ellipse(16.0, 26.3, 6.0, 2.0, p.creamLit);
      fg.ellipse(16.0, 25.9, 4.8, 1.6, p.purpleMid);
      fg.ellipse(15.5, 24.5, 3.0, 2.0, p.purpleLit);
      fg.line(13.2, 25.2, 18.0, 25.2, p.goldLit);
      fg.ellipse(16, 27.2, 4.2, 1.4, [12, 14, 20, 80]);
    } else if (frame === 6) {
      // Hat settling on ground with sparkle
      fg.ellipse(16.0, 26.5, 6.5, 2.1, p.creamLit);
      fg.ellipse(16.0, 26.1, 5.3, 1.6, p.purpleMid);
      fg.ellipse(16.0, 26.8, 5.6, 1.1, p.purpleDark);
      // Pointed cone crown
      fg.ellipse(15.6, 24.4, 3.3, 2.2, p.purpleLit);
      fg.ellipse(15.2, 23.0, 2.4, 1.8, p.purpleMid);
      fg.set(13.8, 21.8, p.purpleLit);
      fg.set(13.0, 22.2, p.purpleDark);
      // Gold star band
      fg.line(13.2, 25.1, 18.2, 25.1, p.goldLit);
      fg.set(15.5, 25.1, p.goldHi);
    } else {
      // Frame 7: Remnant state - ONLY the mage's witch/wizard hat resting on the ground
      // Round wide cream brim
      fg.ellipse(16.0, 26.5, 6.6, 2.2, p.creamLit);
      fg.ellipse(15.6, 26.1, 5.5, 1.6, p.purpleMid);
      fg.ellipse(16.0, 26.9, 5.8, 1.1, p.purpleDark);
      // Conical crown with crooked witch tip
      fg.ellipse(15.8, 24.3, 3.4, 2.3, p.purpleLit);
      fg.ellipse(15.2, 22.8, 2.5, 1.8, p.purpleMid);
      fg.set(14.0, 21.6, p.purpleLit);
      fg.set(13.2, 22.0, p.purpleDark);
      // Gold band around crown base with star clasp
      fg.line(13.2, 25.0, 18.2, 25.0, p.goldLit);
      fg.set(15.4, 25.0, p.goldHi);
      fg.set(16.0, 25.0, p.creamHi);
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
  const drawn = drawStandingMage(fg, base, 16 + dx, BASE_CY + dy, pose, flipLookX);
  let orbX = drawn.orbX;
  let orbY = drawn.orbY;
  let petFg: ScaledPixelGrid | null = null;
  let petBehind = false;

  if (pose.petBroom) {
    const leftOnViewerLeft = base === 'N' || base === 'NE';
    const hangDx = pose.oneHandGrab ? (base === 'E' || base === 'W' ? 0 : leftOnViewerLeft ? 1 : -1) : 0;
    const bodySway = pose.dangling ? pose.dangleSway ?? 0 : 0;
    const petBx = 16 + dx + hangDx + bodySway;
    const petTorsoY = BASE_CY + dy + (pose.squash ? 1 : 0);
    petFg = new ScaledPixelGrid(W, H);
    const petRes = drawMagePetBroom(
      petFg,
      fx,
      bgAura,
      petBx,
      petTorsoY,
      pose.petBroom,
      pose.orbMode ?? 'lavender',
      frame
    );
    orbX = petRes.orbX;
    orbY = petRes.orbY;
    petBehind = petRes.behind;
  }

  if (whiteFlash) {
    if (state === 'level_up') {
      fg.applyFlash([255, 250, 224, 255], 0.82);
    } else {
      fg.applyFlash([255, 255, 255, 255], 0.92);
    }
  }
  fg.outline(p.outline);

  const acx = 16 + dx;
  const acy = BASE_CY + dy;
  const fwdAngle = (info.degrees * Math.PI) / 180;
  const fwdX = Math.cos(fwdAngle);
  const fwdY = Math.sin(fwdAngle);

  // IDLE / SIT FLAVOR VFX & PET BROOM ORB GLOW
  if (
    state === 'idle' ||
    (state === 'sit' && !pose.hideSittingBroom) ||
    ((state === 'float' || (state === 'lift' && frame >= 1)) && Boolean(pose.petBroom))
  ) {
    const orbOccludedNorth = state === 'idle' && base === 'N' && !pose.petBroom;
    const glowR = 2.0 + (pose.orbPulse ?? 0.5) * 0.85;
    const glowGrid = state === 'idle' || state === 'sit' || petBehind ? bgAura : fx;
    const ringGrid = petBehind || orbOccludedNorth ? bgAura : fx;
    if (!orbOccludedNorth) {
      glowGrid.ellipse(orbX, orbY, glowR, glowR, p.orbGlowIdle, true);
      ringGrid.ring(orbX, orbY, glowR * 0.72, glowR * 0.72, 0.55, p.orbGlowCore, true);
    } else {
      // Soft halo behind witch hat indicating the forward-pointing glowing orb ahead of her
      bgAura.ellipse(acx, acy - 10.5, glowR * 1.15, glowR * 0.9, p.orbGlowIdle, true);
    }
  } else if (state === 'victory' && pose.orbSparkle) {
    fx.set(orbX, orbY, p.orbCore);
    if (frame % 2 === 0) {
      fx.line(orbX - 0.9, orbY, orbX + 0.9, orbY, p.orbCore);
      fx.line(orbX, orbY - 0.9, orbX, orbY + 0.9, p.orbHi);
    } else {
      fx.set(orbX - 0.6, orbY - 0.6, p.orbHi);
      fx.set(orbX + 0.6, orbY + 0.6, p.orbHi);
    }
  }

  // ATTACK & PASSIVE VFX: Tiny broom-staff flick fire spark at the front orb
  if (state === 'attack' || state === 'passive') {
    if (frame === 1) {
      fx.ellipse(orbX, orbY, 1.5, 1.5, p.flickAmber, true);
    } else if (frame === 2 || frame === 3) {
      const len = frame === 2 ? 2.4 : 3.2;
      fx.ellipse(orbX, orbY, 2.0, 2.0, p.flickOrange, true);
      fx.line(
        orbX + fwdX * 0.9,
        orbY + fwdY * 0.7,
        orbX + fwdX * len,
        orbY + fwdY * len * 0.78,
        p.flickCore
      );
      fx.blend(orbX + fwdX * (len + 0.6), orbY + fwdY * (len + 0.5) * 0.78, p.flickOrange);
    } else if (frame === 4) {
      fx.blend(orbX + fwdX * 1.4, orbY + fwdY * 1.1, p.flickAmber);
    }
  }

  // SUPER (Glacial Nova) VFX: levitating frost-blue orb charge + circling ice shards while casting nova
  if (state === 'super') {
    drawMageGlacialShards(bgAura, fx, acx, acy, GROUND_Y, orbX, orbY, frame);
  }

  // LIFT surprise glint on Frame 2 (0-indexed 1)
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx;
    const gy = Math.max(1, BASE_CY + dy - 17.5);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // MOVE continuous levitating broom-wake arcane sparkles (no ground landing dust thud!)
  if (state === 'move') {
    const wave = Math.sin((frame / 8) * Math.PI * 2);
    const wakeX = acx - fwdX * 6.2;
    const wakeY = acy + 1.9 - fwdY * 2.0 + wave * 0.35;
    bgAura.blend(wakeX, wakeY, p.orbGlowIdle);
    fx.set(wakeX - fwdX * 1.4, wakeY + (frame % 2 === 0 ? -0.35 : 0.35), p.orbLit);
    if (frame % 2 === 1) {
      bgAura.set(wakeX - fwdX * 2.6, wakeY + 0.55 - wave * 0.25, p.broomHi);
    }
  }
  // DROP landing dust puffs (only when dropped onto board — floating broom move has no dust thud)
  if (state === 'drop' && (frame === 3 || frame === 4)) {
    const primary = frame === 3;
    if (primary) {
      fx.ellipse(9, GROUND_Y - 1, 2.2, 1.3, p.dustLit, true);
      fx.ellipse(23, GROUND_Y - 1, 2.2, 1.3, p.dustLit, true);
      fx.set(7, GROUND_Y - 2.5, p.dustMid);
      fx.set(25, GROUND_Y - 2.5, p.dustMid);
    } else {
      fx.set(7, GROUND_Y - 2, p.dustMid);
      fx.set(25, GROUND_Y - 2, p.dustMid);
    }
  }

  // LEVEL UP VFX: Golden Valor glow, Valor light absorbed into orb, orbiting sparkles around her, and renewal sparkles
  if (state === 'level_up') {
    const levelUpGlow =
      frame === 1
        ? 0.36
        : frame === 2
        ? 0.68
        : frame === 3
        ? 1.0
        : frame === 4
        ? 0.72
        : frame === 5
        ? 0.85
        : frame === 6
        ? 0.3
        : 0;
    if (levelUpGlow > 0.02) {
      drawLevelUpGlow(bgAura, acx, acy - 2.0, levelUpGlow, 'gold');
    }
    if (frame >= 2 && frame <= 4) {
      drawValorLightMotes(bgAura, fx, acx, acy - 1.5, orbX, orbY, frame);
      const orbGlowR = frame === 3 ? 3.2 : 2.4;
      bgAura.ellipse(orbX, orbY, orbGlowR + 0.8, orbGlowR + 0.8, [250, 204, 21, 140], true);
      fx.ellipse(orbX, orbY, orbGlowR * 0.65, orbGlowR * 0.65, [254, 249, 195, 215], true);

      // Orbiting 4-point sparkles circling her body (front layer vs back layer depth split)
      const count = 6;
      const baseTheta = (frame - 2) * 0.95;
      for (let i = 0; i < count; i++) {
        const ang = baseTheta + (i / count) * Math.PI * 2;
        const sinA = Math.sin(ang);
        const sx = acx + Math.cos(ang) * 7.8;
        const sy = acy - 1.6 + sinA * 2.4 + Math.cos(ang * 2) * 1.4;
        const target = sinA >= 0 ? fx : bgAura;
        const col: ColorRGBA = i % 2 === 0 ? [255, 250, 224, 245] : [253, 224, 71, 225];
        target.set(sx, sy, col);
        target.set(sx - 0.35, sy, col);
        target.set(sx + 0.35, sy, col);
        target.set(sx, sy - 0.35, col);
        target.set(sx, sy + 0.35, col);
      }
    }
    if (frame === 5 || frame === 6) {
      drawLevelUpSparkles(fx, acx, acy - 1.5, frame, 'gold');
    }
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgAura.toCanvas(), 0, 0);
    if (petFg && petBehind) {
      ctx.drawImage(petFg.toCanvas(), 0, 0);
    }
    ctx.drawImage(fg.toCanvas(), 0, 0);
    if (petFg && !petBehind) {
      ctx.drawImage(petFg.toCanvas(), 0, 0);
    }
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}

/**
 * Renders the Mage's genuine Sprite Studio broom wand in mid-air flight
 * centered at (16, 16) in the 100x100 sprite cell, oriented along `angleRad`.
 */
export function drawMageFlyingBroomSprite(angleRad: number, pulseFrame: number): HTMLCanvasElement {
  const p = MAGE_PAL;
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const bgAura = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);

  const ux = Math.cos(angleRad);
  const uy = Math.sin(angleRad);
  const { orbX, orbY } = drawBroomMageStaff(fg, 16, 16, ux, uy, 5.2, 3.8, 'lavender', false, 'full', 0.86);
  fg.outline(p.outline);

  const pulse = [0.3, 0.55, 0.85, 1.0, 0.75, 0.45][((pulseFrame % 6) + 6) % 6];
  const glowR = 2.1 + pulse * 0.8;
  bgAura.ellipse(orbX, orbY, glowR, glowR, p.orbGlowIdle, true);
  fx.ring(orbX, orbY, glowR * 0.72, glowR * 0.72, 0.55, p.orbGlowCore, true);

  // Subtle trailing sparkles behind bristles
  const tailX = 16 - ux * 6.8;
  const tailY = 16 - uy * 6.8;
  bgAura.blend(tailX, tailY, p.orbGlowIdle);
  fx.set(tailX - ux * 1.3, tailY - uy * 1.3 + (pulseFrame % 2 === 0 ? -0.3 : 0.3), p.orbLit);

  const out = bgAura.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
  }
  return out;
}
