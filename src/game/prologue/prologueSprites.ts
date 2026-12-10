import { ColorRGBA, PixelGrid, ScaledPixelGrid, hex } from '../../engine/pixel';
import { mirrorCanvasX } from '../../engine/spriteVfx';

export type ScientistPose = 'observe' | 'work' | 'alarmed';
export type HimVisualMode = 'good' | 'awakening' | 'evil_silhouette';
export type HimEyeExpression = 'kind' | 'curious' | 'narrowing' | 'angry' | 'furious';

/**
 * Shared chibi hero palette calibrated strictly to Knight / Archer / Mage / Barbarian:
 * - #161922 outer silhouette outline
 * - Cel-shaded 3-value skin, hair, & coat ramps (never noisy or dull)
 * - Exact 3.5px sclera+iris+catchlight eyes
 */
const HERO_SCI_PAL = {
  outline: hex('#161922'),

  // Fair hero skin ramp matching Archer / Mage
  skinHi: hex('#fde8d7'),
  skinLit: hex('#f5cfb6'),
  skinMid: hex('#d9a786'),
  skinDark: hex('#a87455'),

  // Elder hair & beard (Barbarian beard ramp)
  whiteHi: hex('#f8fafc'),
  whiteLit: hex('#e2e8f0'),
  whiteMid: hex('#cbd5e1'),
  whiteDark: hex('#8294aa'),

  // Assistant auburn hair (rich warm cel-shaded ramp)
  auburnHi: hex('#ea8c55'),
  auburnLit: hex('#c25934'),
  auburnMid: hex('#933822'),
  auburnDark: hex('#5c1f13'),

  // Lab coat & apparel (Knight / Mage value contrast)
  coatHi: hex('#f8fafc'),
  coatLit: hex('#e2e8f0'),
  coatMid: hex('#b8c4d4'),
  coatDark: hex('#76869e'),

  vestHi: hex('#ef4444'),
  vestLit: hex('#dc2626'),
  vestDark: hex('#88131d'),
  tieTeal: hex('#0d9488'),

  tunicHi: hex('#2dd4bf'),
  tunicLit: hex('#14b8a6'),
  tunicMid: hex('#0d9488'),
  tunicDark: hex('#115e59'),

  pantsLit: hex('#3b4559'),
  pantsDark: hex('#232a38'),
  beltLit: hex('#8a4e2b'),
  beltDark: hex('#4f2914'),
  goldHi: hex('#fef08a'),
  goldLit: hex('#eab308'),
  goldDark: hex('#a16207'),

  bootLit: hex('#965732'),
  bootMid: hex('#6e3d20'),
  bootDark: hex('#422211'),
  bootCuff: hex('#b57147'),

  eyeWhite: hex('#f8fafc'),
  irisBlue: hex('#2563eb'),
  irisEmerald: hex('#16a34a'),
  eyeDark: hex('#161922'),
  cheekRose: hex('#e8998d'),

  slateCase: hex('#1e293b'),
  slateCyan: hex('#38f2ff'),
  slateBlue: hex('#38bdf8'),
  goggleLens: hex('#7dd3fc'),
  goggleDark: hex('#1e293b'),
  specRim: hex('#784212'),
  specLens: [147, 217, 255, 52] as ColorRGBA,
  specGlint: hex('#e0f2fe'),
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

function drawHeroHairLock(
  g: PixelGrid,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  halfWidthPx: number,
  hiCol: ColorRGBA,
  litCol: ColorRGBA,
  midCol: ColorRGBA,
  darkCol: ColorRGBA,
  lit = true
): void {
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(6, Math.ceil(len * 1.5));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const hw = halfWidthPx * (1 - t * 0.78);
    const cx = rootX + dx * t;
    const cy = rootY + dy * t;
    const wSteps = Math.max(1, Math.ceil(hw * 2));
    for (let j = -wSteps; j <= wSteps; j++) {
      const u = j / wSteps;
      const px = Math.round(cx + nx * u * hw);
      const py = Math.round(cy + ny * u * hw);
      const col =
        t < 0.16
          ? darkCol
          : Math.abs(u) < 0.34 && lit
          ? hiCol
          : lit
          ? litCol
          : midCol;
      g.set(px, py, col);
    }
  }
}

function drawHeroSleeveArm(
  sp: ScaledPixelGrid,
  shX: number,
  shY: number,
  hx: number,
  hy: number,
  elbowOffX: number,
  shaded = false
): void {
  const p = HERO_SCI_PAL;
  const g = sp.grid;
  const elX = (shX + hx) * 0.5 + elbowOffX;
  const elY = (shY + hy) * 0.5 + 0.45;
  const sx0 = sp.sx(shX);
  const sy0 = sp.sy(shY);
  const ex0 = sp.sx(elX);
  const ey0 = sp.sy(elY);
  const hx0 = sp.sx(hx);
  const hy0 = sp.sy(hy);

  const armMid = shaded ? p.coatMid : p.coatLit;
  const armDark = shaded ? p.coatDark : p.coatMid;
  const armHi = shaded ? p.coatLit : p.coatHi;

  const drawSeg = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number) => {
    const steps = Math.max(5, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.1));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const r = r0 + (r1 - r0) * t;
      g.ellipse(cx + 0.25, cy + 0.25, r + 0.18, r + 0.18, armDark);
      g.ellipse(cx, cy, r, r, armMid);
      if (!shaded) g.set(cx - 0.35, cy - 0.35, armHi);
    }
  };

  drawSeg(sx0, sy0, ex0, ey0, 1.45, 1.6);
  drawSeg(ex0, ey0, hx0, hy0, 1.6, 1.85);
  // Tailored sleeve cuff band before wrist
  const cuffX = ex0 + (hx0 - ex0) * 0.78;
  const cuffY = ey0 + (hy0 - ey0) * 0.78;
  g.ellipse(cuffX, cuffY, 1.95, 1.95, shaded ? p.coatDark : p.coatMid);
  g.ellipse(cuffX - 0.15, cuffY - 0.15, 1.7, 1.7, shaded ? p.coatMid : p.coatHi);

  g.ellipse(hx0 + 0.15, hy0 + 0.15, 1.45, 1.35, shaded ? p.skinDark : p.skinMid);
  g.ellipse(hx0, hy0, 1.25, 1.2, shaded ? p.skinMid : p.skinLit);
  if (!shaded) g.set(hx0 - 0.35, hy0 - 0.35, p.skinHi);
}

function drawHeroBootsAndLegs(
  sp: ScaledPixelGrid,
  bx: number,
  legTopY: number,
  pantsCol: ColorRGBA,
  pantsShade: ColorRGBA,
  stepShift = 0
): void {
  const p = HERO_SCI_PAL;
  // Back leg & chunky cuffed hero boot
  sp.line(bx + 1.4, legTopY, bx + 1.7 + stepShift, legTopY + 3.2, pantsShade);
  sp.rect(bx + 0.5 + stepShift, legTopY + 2.5, 2.3, 1.6, p.bootDark);
  sp.rect(bx + 0.7 + stepShift, legTopY + 2.2, 2.0, 0.7, p.bootMid);

  // Front leg & chunky cuffed hero boot
  sp.line(bx - 1.3, legTopY, bx - 1.4 - stepShift, legTopY + 3.3, pantsCol);
  sp.rect(bx - 2.6 - stepShift, legTopY + 2.6, 2.5, 1.7, p.bootMid);
  sp.rect(bx - 2.4 - stepShift, legTopY + 2.2, 2.2, 0.8, p.bootCuff);
  sp.set(bx - 2.1 - stepShift, legTopY + 3.1, p.bootLit);
}

/**
 * Elder Lead Scientist (Old Man):
 * Built strictly in the 100x100 3/4 (SE/SW) chibi hero art style of Knight / Barbarian / Archer:
 * - Warm bald professor crown framed by fluffy cel-shaded snow-white temple puffs & subtle ear
 * - Clear 3.5px sclera+blue-iris+catchlight hero eyes beneath bushy arched brows & crisp bronze/gold spectacles
 * - Friendly elder nose, curled handlebar mustache, and layered Barbarian-style sculpted white sage beard
 * - Tailored ivory lab coat with notched lapels, pocket stylus, crimson vest, teal tie, cuffed boots, & glowing GA holo-tablet
 */
export function drawElderScientistSprite(
  frame: number,
  facing: 'left' | 'right',
  pose: ScientistPose = 'observe'
): HTMLCanvasElement {
  const sp = new ScaledPixelGrid(100, 100, 32);
  const g = sp.grid;
  const p = HERO_SCI_PAL;
  const f = ((Math.floor(frame) % 8) + 8) % 8;

  const breathY = [0, 0, -0.22, -0.32, -0.22, 0, 0.14, 0][f];
  const hairBob = [0, 0.2, 0.4, 0.2, 0, -0.15, -0.2, -0.05][f];
  const shiftX = pose === 'alarmed' ? -0.9 : pose === 'work' ? 0.35 : 0;
  const squash = pose === 'alarmed' ? 0.45 : 0;
  const bx = 16 + shiftX;
  const torsoY = 20.4 + breathY * 0.4 + squash;
  const legTopY = torsoY + 2.3;
  const hy = torsoY - 6.0;

  const armBob = pose === 'work' ? ((f % 4) < 2 ? -0.35 : 0.35) : pose === 'observe' ? Math.sin(f * 0.8) * 0.3 : 0;
  const backHx = pose === 'alarmed' ? bx + 5.7 : pose === 'work' ? bx + 5.9 : bx + 5.4;
  const backHy = pose === 'alarmed' ? torsoY - 4.0 : pose === 'work' ? torsoY - 1.3 + armBob : torsoY - 0.5 + armBob;

  // 1. Far arm behind torso + illuminated Genetic Algorithm (GA) holo-clipboard
  drawHeroSleeveArm(sp, bx + 2.8, torsoY - 1.1, backHx, backHy, 0.9, true);
  if (pose !== 'alarmed') {
    const tx = backHx - 0.2;
    const ty = backHy - 2.9;
    sp.rect(tx, ty, 3.5, 4.3, p.slateCase);
    sp.rect(tx + 1.0, ty - 0.35, 1.5, 0.55, p.goldLit);
    sp.rect(tx + 0.4, ty + 0.45, 2.7, 3.3, p.slateBlue);
    // Crisp GA double-helix / fitness blip inside tablet screen
    sp.set(tx + 1.0, ty + 1.0, p.coatHi);
    sp.set(tx + 2.2, ty + 1.3, p.goldHi);
    sp.set(tx + 1.5, ty + 1.9, p.slateCyan);
    sp.set(tx + 1.0, ty + 2.6, p.goldHi);
    sp.set(tx + 2.2, ty + 2.9, p.coatHi);
  }

  // 2. Chunky cuffed boots & tailored dark trousers
  drawHeroBootsAndLegs(sp, bx, legTopY, p.pantsLit, p.pantsDark, pose === 'alarmed' ? 0.35 : 0);

  // 3. Chibi Torso: Burgundy sweater-vest, crisp collar, teal tie, tailored ivory lab coat with lapels & pocket pen
  sp.rect(bx - 3.3, torsoY - 2.4, 6.6, 5.1, p.vestLit);
  sp.rect(bx - 1.6, torsoY - 2.2, 3.2, 1.4, p.vestHi);
  sp.rect(bx - 1.2, torsoY - 2.6, 2.5, 2.6, p.coatHi);
  sp.rect(bx + 0.2, torsoY - 2.2, 0.95, 2.9, p.tieTeal);
  sp.set(bx + 0.5, torsoY - 0.8, p.goldHi); // tie pin

  // Tailored open lab coat panels + flared lower tails
  sp.rect(bx - 4.0, torsoY - 2.4, 2.8, 6.2, p.coatLit);
  sp.rect(bx - 3.7, torsoY - 2.2, 2.0, 5.7, p.coatHi);
  sp.rect(bx - 4.3, torsoY + 1.8, 2.7, 2.1, p.coatLit);
  sp.rect(bx - 4.0, torsoY + 2.0, 1.9, 1.7, p.coatHi);
  sp.rect(bx + 1.5, torsoY - 2.4, 2.5, 6.1, p.coatMid);
  sp.rect(bx + 1.8, torsoY + 1.8, 2.3, 2.0, p.coatDark);

  // Notched coat lapels framing chest
  sp.line(bx - 1.5, torsoY - 2.5, bx - 0.9, torsoY - 0.5, p.coatHi);
  sp.line(bx - 1.9, torsoY - 2.2, bx - 1.2, torsoY - 0.2, p.coatMid);
  sp.line(bx + 1.7, torsoY - 2.5, bx + 1.2, torsoY - 0.6, p.coatHi);

  // Left chest pocket + gold/cyan stylus pen
  sp.rect(bx - 3.3, torsoY - 0.3, 1.5, 1.3, p.coatMid);
  sp.rect(bx - 3.3, torsoY - 0.3, 1.5, 0.35, p.coatDark);
  sp.set(bx - 2.9, torsoY - 0.75, p.slateCyan);
  sp.set(bx - 2.4, torsoY - 0.6, p.goldHi);

  // Brown leather belt & engraved gold buckle
  sp.rect(bx - 3.6, torsoY + 1.2, 7.2, 0.85, p.beltDark);
  sp.rect(bx - 3.4, torsoY + 1.2, 6.8, 0.35, p.beltLit);
  sp.rect(bx + 0.15, torsoY + 1.0, 1.35, 1.2, p.goldLit);
  sp.set(bx + 0.45, torsoY + 1.2, p.goldHi);

  // 4. Hero-matched Chibi Head (3/4 SE orientation facing right)
  const hpx = sp.sx(bx + 0.2);
  const hpy = sp.sy(hy);
  const surprised = pose === 'alarmed';

  // Fluffy rounded snow-white back hair puffs (clean cel-shaded clouds instead of jagged spikes)
  g.ellipse(hpx - 11.0, hpy - 1.2 + hairBob, 5.4, 4.8, p.whiteDark);
  g.ellipse(hpx - 10.6, hpy - 2.1 + hairBob, 4.9, 4.3, p.whiteMid);
  g.ellipse(hpx - 10.0, hpy - 3.0 + hairBob, 3.8, 3.3, p.whiteLit);
  g.ellipse(hpx - 10.2, hpy + 3.2 + hairBob, 4.6, 4.0, p.whiteDark);
  g.ellipse(hpx - 9.8, hpy + 2.5 + hairBob, 4.1, 3.5, p.whiteMid);
  g.ellipse(hpx - 9.4, hpy + 1.8 + hairBob, 3.2, 2.7, p.whiteLit);

  // Warm bald elder squircle dome + subtle crown sheen
  g.squircle(hpx - 0.4, hpy - 2.5, 12.2, 9.8, p.skinMid, 2.9);
  g.squircle(hpx - 0.2, hpy - 4.4, 10.9, 7.7, p.skinLit, 2.8);
  g.squircle(hpx - 0.4, hpy - 7.1, 7.4, 3.6, p.skinHi, 2.7);
  g.ellipse(hpx - 1.4, hpy - 8.2, 3.4, 1.3, p.coatHi); // smooth warm head highlight

  const fCx = hpx + 3.4;
  g.taperedJaw(fCx + 0.5, hpy - 2.7, 8.1, 3.8, 10.3, p.skinMid);
  g.taperedJaw(fCx + 0.6, hpy - 2.5, 7.5, 3.3, 9.6, p.skinLit);
  g.taperedJaw(fCx + 0.9, hpy + 0.2, 5.5, 2.6, 5.8, p.skinHi);

  // Fluffy snow-white temple hair wreath & sideburn + warm rounded ear
  g.ellipse(hpx - 7.8, hpy - 3.8, 4.4, 3.4, p.whiteMid);
  g.ellipse(hpx - 7.5, hpy - 4.6, 3.8, 2.9, p.whiteLit);
  g.ellipse(hpx - 7.2, hpy - 5.4, 2.8, 2.0, p.whiteHi);
  g.ellipse(hpx - 8.4, hpy - 0.6, 3.5, 3.4, p.whiteLit);
  g.ellipse(hpx - 8.0, hpy - 1.3, 2.5, 2.4, p.whiteHi);
  // Subtle rounded ear tucked at jawline beneath temple fluff
  g.ellipse(hpx - 6.0, hpy + 1.3, 2.3, 2.6, p.skinMid);
  g.ellipse(hpx - 5.8, hpy + 1.0, 1.7, 2.0, p.skinLit);
  g.set(hpx - 6.1, hpy + 1.4, p.skinDark);
  // White sideburn tapering into cheek beard
  drawHeroHairLock(g, hpx - 5.0, hpy - 0.6, hpx - 3.6, hpy + 5.2, 1.9, p.whiteHi, p.whiteLit, p.whiteMid, p.whiteDark, true);

  // Far temple wispy puff peeking neatly above brow
  g.ellipse(fCx + 5.9, hpy - 5.2, 2.2, 1.7, p.whiteLit);
  g.ellipse(fCx + 5.6, hpy - 5.7, 1.6, 1.1, p.whiteHi);

  // Expressive Hero Eyes (3.5px) + Arched Bushy Brows + Clean Translucent Spectacles
  const eyeY = hpy + 1.3;
  const eyeH = surprised ? 4.3 : 3.5;
  const nearEyeX = fCx + 2.9;
  const farEyeX = fCx - 3.4;

  // Translucent pale-cyan lens fill behind eye detail
  g.ellipse(nearEyeX, eyeY + 0.5, 2.35, 2.1, p.specLens, true);
  g.ellipse(farEyeX, eyeY + 0.5, 2.35, 2.1, p.specLens, true);

  // Near Eye
  g.rect(nearEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
  g.rect(nearEyeX, eyeY - 1.2, 1.9, eyeH, p.irisBlue);
  g.set(nearEyeX + 0.4, eyeY - 1.2, p.eyeWhite);
  // Far Eye
  g.rect(farEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
  g.rect(farEyeX, eyeY - 1.2, 1.9, eyeH, p.irisBlue);
  g.set(farEyeX + 0.4, eyeY - 1.2, p.eyeWhite);

  // Crisp thin bronze/gold round spectacles with clean nose bridge & zero overlap
  g.ring(nearEyeX, eyeY + 0.5, 2.65, 2.35, 0.62, p.specRim, false);
  g.ring(farEyeX, eyeY + 0.5, 2.65, 2.35, 0.62, p.specRim, false);
  g.line(farEyeX + 2.4, eyeY + 0.2, nearEyeX - 2.4, eyeY + 0.2, p.goldLit); // gold nose bridge
  g.line(hpx - 5.8, eyeY - 0.3, farEyeX - 2.3, eyeY + 0.1, p.specRim); // temple arm back to ear
  // Subtle crisp glass reflection dots
  g.set(nearEyeX - 1.3, eyeY - 1.1, p.specGlint);
  g.set(farEyeX - 1.3, eyeY - 1.1, p.specGlint);

  // Expressive bushy snow-white eyebrows placed cleanly ABOVE spectacles
  const browLift = surprised ? -1.1 : 0;
  g.ellipse(nearEyeX, eyeY - 3.3 + browLift, 2.3, 1.15, p.whiteLit);
  g.ellipse(nearEyeX - 0.2, eyeY - 3.7 + browLift, 1.8, 0.8, p.whiteHi);
  g.ellipse(farEyeX, eyeY - 3.3 + browLift, 2.2, 1.15, p.whiteLit);
  g.ellipse(farEyeX - 0.2, eyeY - 3.7 + browLift, 1.7, 0.8, p.whiteHi);

  // Rosy cheek + rounded friendly elder nose between spectacles & mustache
  g.set(fCx + 4.5, eyeY + 2.8, p.cheekRose);
  g.set(fCx - 5.1, eyeY + 2.7, p.cheekRose);
  g.ellipse(fCx + 0.8, eyeY + 2.2, 1.65, 1.25, p.skinMid);
  g.ellipse(fCx + 0.7, eyeY + 1.9, 1.15, 0.9, p.skinHi);

  // Sculpted Barbarian-grade layered sage beard + curled handlebar mustache
  g.taperedJaw(fCx + 0.3, hpy + 4.3, 7.3, 3.1, 8.6, p.whiteDark);
  g.taperedJaw(fCx + 0.6, hpy + 4.3, 6.7, 2.8, 7.8, p.whiteMid);
  g.taperedJaw(fCx + 0.9, hpy + 4.5, 5.6, 2.2, 6.5, p.whiteLit);
  g.ellipse(fCx + 2.3, hpy + 5.7, 2.3, 1.3, p.whiteHi);
  g.ellipse(fCx - 1.4, hpy + 5.9, 2.1, 1.3, p.whiteHi);
  g.taperedJaw(fCx + 0.7, hpy + 7.2, 2.3, 1.0, 3.8, p.whiteHi);

  // Handlebar snow-white mustache curving neatly outward from beneath the nose
  g.ellipse(fCx - 1.0, hpy + 4.6, 2.7, 1.4, p.whiteMid);
  g.ellipse(fCx + 2.5, hpy + 4.6, 2.6, 1.4, p.whiteMid);
  g.ellipse(fCx - 1.1, hpy + 4.2, 2.4, 1.15, p.whiteHi);
  g.ellipse(fCx + 2.6, hpy + 4.2, 2.3, 1.15, p.whiteHi);
  g.ellipse(fCx - 3.6, hpy + 4.3, 1.2, 0.9, p.whiteLit);
  g.ellipse(fCx + 4.9, hpy + 4.2, 1.2, 0.9, p.whiteLit);

  if (surprised) {
    g.ellipse(fCx + 0.8, hpy + 6.7, 1.5, 1.6, p.eyeDark);
    g.set(fCx + 0.8, hpy + 7.5, p.cheekRose);
  } else {
    g.line(fCx + 0.1, hpy + 6.2, fCx + 1.5, hpy + 6.2, p.skinDark);
  }

  // 5. Front arm: thoughtful chin-stroke in 'observe', active gesture in 'work', raised in 'alarmed'
  const frontHx =
    pose === 'alarmed'
      ? bx - 5.3
      : pose === 'observe'
      ? bx + 1.1
      : bx + 3.0;
  const frontHy =
    pose === 'alarmed'
      ? torsoY - 3.8
      : pose === 'observe'
      ? torsoY - 2.1 + armBob * 0.4
      : torsoY - 0.1 - armBob;
  drawHeroSleeveArm(sp, bx - 2.8, torsoY - 0.9, frontHx, frontHy, -0.85, false);

  if (surprised) {
    g.rect(hpx + 10, hpy - 15, 2, 5, p.surpriseGold);
    g.rect(hpx + 10, hpy - 8, 2, 2, p.surpriseGold);
  }

  sp.outline(p.outline);
  const raw = sp.toCanvas();
  return facing === 'left' ? mirrorCanvasX(raw) : raw;
}

/**
 * Assistant Scientist (Woman):
 * Built strictly in the exact 100x100 3/4 (SE/SW) chibi hero style of Archer & Mage:
 * - Same squircle head, tapered jawline, 3.5px emerald eyes with specular dot, smooth cel-shaded hair locks
 * - Bouncing auburn high ponytail with teal tie, forehead safety goggles, crisp lab coat & teal tunic
 */
export function drawAssistantScientistSprite(
  frame: number,
  facing: 'left' | 'right',
  pose: ScientistPose = 'observe'
): HTMLCanvasElement {
  const sp = new ScaledPixelGrid(100, 100, 32);
  const g = sp.grid;
  const p = HERO_SCI_PAL;
  const f = ((Math.floor(frame) % 8) + 8) % 8;

  const breathY = [0, -0.18, -0.35, -0.18, 0, 0.16, 0, 0][f];
  const hairBob = [0, 0.35, 0.7, 0.35, 0, -0.25, -0.35, -0.1][f];
  const shiftX = pose === 'alarmed' ? -0.9 : pose === 'work' ? 0.35 : 0;
  const squash = pose === 'alarmed' ? 0.45 : 0;
  const bx = 16 + shiftX;
  const torsoY = 20.5 + breathY * 0.4 + squash;
  const legTopY = torsoY + 2.3;
  const hy = torsoY - 6.0;

  const armBob = pose === 'work' ? ((f % 4) < 2 ? -0.4 : 0.4) : Math.sin(f * 0.75) * 0.35;
  const backHx = pose === 'alarmed' ? bx + 5.4 : bx + 5.2;
  const backHy = pose === 'alarmed' ? torsoY - 3.6 : torsoY - 0.6 + armBob;

  // 1. Back arm + PSO swarm tablet
  drawHeroSleeveArm(sp, bx + 2.5, torsoY - 1.1, backHx, backHy, 0.85, true);
  if (pose !== 'alarmed') {
    const tx = backHx - 0.4;
    const ty = backHy - 2.3;
    sp.rect(tx, ty, 3.5, 3.0, p.slateCase);
    sp.rect(tx + 0.4, ty + 0.4, 2.7, 2.2, p.slateCyan);
    sp.set(tx + 1.0, ty + 1.2, p.goldHi);
    sp.set(tx + 1.9, ty + 0.9, p.coatHi);
    sp.set(tx + 2.2, ty + 1.9, p.goldHi);
  }

  // 2. Short chunky cuffed hero boots & dark leggings
  drawHeroBootsAndLegs(sp, bx, legTopY, p.pantsLit, p.pantsDark, pose === 'alarmed' ? 0.35 : 0);

  // 3. Fitted chibi teal tunic, ivory lab coat panels, belt & gold buckle
  sp.rect(bx - 2.9, torsoY - 2.3, 5.8, 5.1, p.tunicMid);
  sp.rect(bx - 1.4, torsoY - 2.5, 2.8, 4.6, p.tunicHi);
  sp.rect(bx - 1.2, torsoY - 3.1, 2.5, 1.0, p.tunicDark);
  sp.rect(bx - 3.5, torsoY - 2.2, 2.2, 5.8, p.coatHi);
  sp.rect(bx + 1.3, torsoY - 2.2, 2.2, 5.8, p.coatMid);
  sp.rect(bx - 3.2, torsoY + 1.2, 6.4, 0.85, p.beltDark);
  sp.ellipse(bx + 0.6, torsoY + 1.6, 0.65, 0.6, p.goldLit);

  // 4. Huge Hero Chibi Head (strict Archer-matched geometry & high auburn ponytail!)
  const hpx = sp.sx(bx + 0.1);
  const hpy = sp.sy(hy);
  const surprised = pose === 'alarmed';

  // High swept auburn ponytail behind head (matching drawHighPonytail silhouette!)
  const tieX = hpx - 4.7;
  const tieY = hpy - 8.2;
  g.ellipse(tieX - 2.8, tieY - 2.8, 6.4, 4.4, p.auburnMid);
  g.ellipse(tieX - 2.2, tieY - 3.8, 5.1, 3.2, p.auburnLit);
  g.ellipse(tieX - 1.6, tieY - 4.9, 3.3, 1.8, p.auburnHi);
  drawHeroHairLock(g, tieX - 2.5, tieY - 1.4, tieX - 8.6, hpy + 9.2 + hairBob * 1.8, 3.5, p.auburnHi, p.auburnLit, p.auburnMid, p.auburnDark, false);
  drawHeroHairLock(g, tieX - 1.0, tieY - 1.2, tieX - 4.6, hpy + 10.8 + hairBob * 1.8, 3.7, p.auburnHi, p.auburnLit, p.auburnMid, p.auburnDark, true);

  // Hair crown squircle + sculpted hero chin
  g.squircle(hpx - 0.6, hpy - 2.5, 12.2, 9.9, p.auburnMid, 2.9);
  g.squircle(hpx - 0.4, hpy - 4.5, 10.7, 7.5, p.auburnLit, 2.8);
  g.squircle(hpx - 0.6, hpy - 7.1, 7.2, 3.4, p.auburnHi, 2.7);

  const fCx = hpx + 3.5;
  g.taperedJaw(fCx + 0.5, hpy - 2.7, 7.9, 3.6, 10.4, p.skinMid);
  g.taperedJaw(fCx + 0.6, hpy - 2.5, 7.3, 3.1, 9.7, p.skinLit);
  g.taperedJaw(fCx + 0.9, hpy + 0.25, 5.4, 2.4, 5.8, p.skinHi);

  // Exact Archer-style expressive emerald eyes (3.5px tall, white sclera + iris + top catchlight)
  const eyeY = hpy + 1.7;
  const eyeH = surprised ? 4.4 : 3.5;
  const nearEyeX = fCx + 2.9;
  const farEyeX = fCx - 3.5;
  g.line(nearEyeX - 1.7, eyeY - 2.4, nearEyeX + 1.7, eyeY - 2.4, p.auburnDark);
  g.line(farEyeX - 1.7, eyeY - 2.4, farEyeX + 1.7, eyeY - 2.4, p.auburnDark);

  g.rect(nearEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
  g.rect(nearEyeX, eyeY - 1.2, 2.0, eyeH, p.irisEmerald);
  g.set(nearEyeX + 0.4, eyeY - 1.2, p.eyeWhite);

  g.rect(farEyeX - 1.7, eyeY - 1.2, 3.5, eyeH, p.eyeWhite);
  g.rect(farEyeX, eyeY - 1.2, 2.0, eyeH, p.irisEmerald);
  g.set(farEyeX + 0.4, eyeY - 1.2, p.eyeWhite);

  // Rosy cheek + smile / surprised mouth
  g.set(fCx + 4.4, eyeY + 3.1, p.cheekRose);
  if (surprised) {
    g.ellipse(fCx + 1.3, hpy + 6.0, 1.35, 1.6, p.skinDark);
  } else {
    g.line(fCx + 0.2, hpy + 5.7, fCx + 1.2, hpy + 6.3, p.skinDark);
    g.line(fCx + 1.2, hpy + 6.3, fCx + 2.2, hpy + 5.7, p.skinDark);
  }

  // Front swept bangs & cheek lock + bright cyan ponytail tie
  drawHeroHairLock(g, hpx - 4.0, hpy - 5.2, hpx - 5.0, hpy + 4.8, 2.2, p.auburnHi, p.auburnLit, p.auburnMid, p.auburnDark, true);
  drawHeroHairLock(g, fCx - 2.0, hpy - 8.3, fCx - 3.9, hpy - 0.6, 2.4, p.auburnHi, p.auburnLit, p.auburnMid, p.auburnDark, true);
  drawHeroHairLock(g, fCx + 2.4, hpy - 7.9, fCx + 5.0, hpy - 1.2, 2.1, p.auburnHi, p.auburnLit, p.auburnMid, p.auburnDark, true);
  sp.ellipse(bx - 1.7, hy - 2.2, 0.9, 0.9, p.tunicHi);

  // Forehead cyan-tinted lab safety goggles resting cleanly on bangs
  g.line(hpx - 5.8, hpy - 6.4, fCx + 4.2, hpy - 6.4, p.goggleDark);
  g.rect(fCx - 3.8, hpy - 8.2, 4.4, 3.0, p.goggleDark);
  g.rect(fCx + 1.4, hpy - 8.2, 4.2, 3.0, p.goggleDark);
  g.rect(fCx - 3.2, hpy - 7.6, 3.2, 1.8, p.goggleLens);
  g.rect(fCx + 2.0, hpy - 7.6, 3.0, 1.8, p.goggleLens);
  g.set(fCx - 2.8, hpy - 7.4, p.coatHi);
  g.set(fCx + 2.4, hpy - 7.4, p.coatHi);

  // 5. Front arm gesturing toward monitor
  const frontHx = pose === 'alarmed' ? bx - 5.0 : pose === 'work' ? bx + 2.6 : bx + 3.2;
  const frontHy = pose === 'alarmed' ? torsoY - 3.5 : pose === 'work' ? torsoY + 0.1 - armBob : torsoY - 0.8 + armBob;
  drawHeroSleeveArm(sp, bx - 2.6, torsoY - 0.9, frontHx, frontHy, -0.75, false);

  if (surprised) {
    g.rect(hpx + 10, hpy - 15, 2, 5, p.surpriseGold);
    g.rect(hpx + 10, hpy - 8, 2, 2, p.surpriseGold);
  }

  sp.outline(p.outline);
  const raw = sp.toCanvas();
  return facing === 'left' ? mirrorCanvasX(raw) : raw;
}

/**
 * Shared expressive H.I.M. digital/robotic eye drawer used BOTH inside the Scene 1-2 AI monitor
 * AND inside H.I.M.'s Scene 3-8 robotic silhouette visor!
 */
function drawHimExpressiveEye(
  g: PixelGrid,
  eyeCx: number,
  eyeCy: number,
  expr: HimEyeExpression,
  glareShift: number,
  voidCol: ColorRGBA,
  browFrameCol: ColorRGBA
): void {
  if (expr === 'kind' || expr === 'curious') {
    const blueOuter = hex('#0284C7');
    const blueMid = hex('#38BDF8');
    const blueBright = hex('#BAE6FD');
    const whiteSpark = hex('#F0F9FF');

    g.ellipse(eyeCx, eyeCy, 16, 12, [56, 189, 248, 48], true);

    // Visibly kind rounded blue eye with warm upward lower-cheek smile arc
    for (let dy = -9; dy <= 7; dy++) {
      for (let dx = -12; dx <= 12; dx++) {
        const norm = (dx / 12) ** 2 + (dy / 9) ** 2;
        if (norm > 1) continue;
        const smileCurve = 4.6 - (dx * dx) * 0.032;
        if (dy > smileCurve) continue;
        const dist = Math.hypot(dx * 0.85, dy);
        let col = blueOuter;
        if (dist < 4.5) col = whiteSpark;
        else if (dist < 7.5) col = blueBright;
        else if (dist < 10.5) col = blueMid;
        g.set(eyeCx + dx, eyeCy + dy, col);
      }
    }
    g.ellipse(eyeCx, eyeCy - 1, 3.2, 4.0, hex('#0369A1'));
    g.ellipse(eyeCx - 4, eyeCy - 4, 2.2, 2.0, whiteSpark);
    g.set(eyeCx + 3, eyeCy - 2, whiteSpark);
    for (let dx = -10; dx <= 10; dx++) {
      const lidY = Math.round(5.4 - (dx * dx) * 0.032);
      g.set(eyeCx + dx, eyeCy + lidY, hex('#0E7490'));
    }
  } else {
    // Expressive & mostly angry red/amber glare with heavy V-brow scowl & razor slit pupil
    const gs = Math.round(glareShift);
    const isNarrow = expr === 'narrowing';
    const isFurious = expr === 'furious';

    const crimsonGlow: ColorRGBA = isNarrow ? [245, 158, 11, 70] : [255, 36, 52, 85];
    const irisOuter = isNarrow ? hex('#B45309') : hex('#880E1B');
    const irisMid = isNarrow ? hex('#F59E0B') : hex('#E11D38');
    const irisHot = isNarrow ? hex('#FDE047') : hex('#FF4D5E');
    const slitCore = hex('#FFF1F2');

    g.ellipse(eyeCx, eyeCy, 17, 13, crimsonGlow, true);

    const eyeRx = 14;
    const eyeRy = isNarrow ? 5 : isFurious ? 10 : 11;
    const browSlope = isFurious ? 0.56 : 0.44;
    const lidOffset = isFurious ? -1.5 : isNarrow ? 1.5 : -0.5;

    for (let dy = -eyeRy; dy <= eyeRy; dy++) {
      for (let dx = -eyeRx; dx <= eyeRx; dx++) {
        const norm = (dx / eyeRx) ** 2 + (dy / eyeRy) ** 2;
        if (norm > 1) continue;
        const angryTopBrow = lidOffset - Math.abs(dx) * browSlope + 3.2;
        const angryLowerLid = 7.4 - Math.abs(dx) * 0.28;
        if (dy < angryTopBrow || dy > angryLowerLid) continue;

        const dCenter = Math.hypot(dx - gs, dy * 1.15);
        let col = irisOuter;
        if (dCenter < 5) col = irisHot;
        else if (dCenter < 9.5) col = irisMid;
        g.set(eyeCx + dx, eyeCy + dy, col);
      }
    }

    const sx = eyeCx + gs;
    for (let dy = -eyeRy + 1; dy <= eyeRy - 1; dy++) {
      const angryTopBrow = lidOffset - Math.abs(gs) * browSlope + 3.2;
      const angryLowerLid = 7.4 - Math.abs(gs) * 0.28;
      if (dy < angryTopBrow || dy > angryLowerLid) continue;
      const w = Math.abs(dy) < 3 ? 2 : 1;
      for (let ox = -w + 1; ox <= w - 1; ox++) {
        g.set(sx + ox, eyeCy + dy, Math.abs(dy) < 4 ? slitCore : hex('#FFE4E6'));
      }
    }

    for (let dx = -15; dx <= 15; dx++) {
      const browY = Math.round(lidOffset - Math.abs(dx) * browSlope + 2.4);
      g.set(eyeCx + dx, eyeCy + browY, voidCol);
      g.set(eyeCx + dx, eyeCy + browY - 1, browFrameCol);
    }
    g.set(eyeCx - 4 + gs, eyeCy + Math.round(lidOffset + 3), slitCore);
  }
}

/**
 * Large Blue Laboratory Monitor (NO robot body!):
 * Used in Scenes 1 & 2 when H.I.M. exists purely as an AI on a large blue mainframe screen.
 */
export function drawHimMonitorScreen(options: {
  frame: number;
  eyeExpression: HimEyeExpression;
  redShift: number;
  glareShift: number;
}): HTMLCanvasElement {
  const W = 136;
  const H = 104;
  const g = new PixelGrid(W, H);
  const f = ((Math.floor(options.frame) % 12) + 12) % 12;
  const rs = Math.max(0, Math.min(1, options.redShift));

  const bezelDark = hex('#141A26');
  const bezelMid = hex('#243044');
  const bezelLit = hex('#3B4E6B');
  const trimCol = rs < 0.4 ? hex('#38BDF8') : rs < 0.72 ? hex('#F59E0B') : hex('#FF2A3A');

  const scrDark = rs < 0.4 ? hex('#061526') : rs < 0.72 ? hex('#1A120A') : hex('#17060C');
  const scrMid = rs < 0.4 ? hex('#0B2742') : rs < 0.72 ? hex('#2A1A0C') : hex('#280B13');

  // Stand pedestal column into lab console (clearly a large bolted wall/console monitor, no body)
  g.rect(50, 84, 36, 18, bezelDark);
  g.rect(54, 84, 28, 15, bezelMid);
  g.rect(56, 86, 2, 11, bezelLit);
  g.rect(40, 95, 56, 7, bezelMid);
  g.rect(40, 95, 56, 2, bezelLit);
  // Subtle pedestal vent slits & status LEDs
  for (let vy = 88; vy <= 92; vy += 2) {
    g.rect(62, vy, 12, 1, bezelDark);
  }
  g.set(45, 98, trimCol);
  g.set(90, 98, trimCol);

  // Outer chunky 16-bit beveled monitor casing
  g.squircle(68, 45, 63, 41, bezelDark, 3.0);
  g.squircle(68, 44, 61, 39, bezelMid, 3.0);
  g.squircle(68, 45, 57, 35, bezelDark, 3.0);
  // Crisp top & left highlight rim + bottom recessed shadow
  g.rect(18, 7, 100, 2, bezelLit);
  g.rect(10, 14, 2, 60, bezelLit);
  // Corner steel rivets + dual indicator LEDs
  for (const [rx, ry] of [[14, 12], [119, 12], [14, 76], [119, 76]]) {
    g.rect(rx, ry, 3, 3, bezelLit);
    g.set(rx + 1, ry + 1, ry < 40 ? trimCol : bezelDark);
  }
  // Side speaker/cooling vent slots
  for (let vy = 26; vy <= 62; vy += 4) {
    g.rect(9, vy, 2, 2, bezelDark);
    g.rect(125, vy, 2, 2, bezelDark);
  }

  // Inner large blue (or crimson-corrupted) CRT/holo display panel with subtle vignette & scanlines
  for (let y = 14; y <= 76; y++) {
    const edgeV = Math.abs(y - 45) / 31;
    for (let x = 14; x <= 122; x++) {
      const edgeH = Math.abs(x - 68) / 54;
      const vign = Math.max(edgeH, edgeV);
      const scanline = (y & 1) === 0;
      let col = scanline ? scrDark : scrMid;
      if (vign > 0.86) col = bezelDark;
      g.set(x, y, col);
    }
  }
  g.rect(15, 14, 106, 1, trimCol);
  g.rect(15, 76, 106, 1, trimCol);

  // Subtle diagonal pixel CRT glass reflection streaks
  for (let d = 0; d < 18; d++) {
    g.blend(22 + d, 32 - d, [210, 240, 255, 22]);
    if (d < 12) g.blend(28 + d, 34 - d, [210, 240, 255, 18]);
    g.blend(96 + d, 68 - d, [210, 240, 255, 16]);
  }

  // Subtle corner circuit reticle brackets inside the glass
  g.line(18, 19, 27, 19, trimCol);
  g.line(18, 19, 18, 28, trimCol);
  g.line(109, 19, 118, 19, trimCol);
  g.line(118, 19, 118, 28, trimCol);
  g.line(18, 71, 25, 71, trimCol);
  g.line(18, 64, 18, 71, trimCol);
  g.line(111, 71, 118, 71, trimCol);
  g.line(118, 64, 118, 71, trimCol);

  // Voice / thought digital waveform strip along bottom edge of monitor
  for (let wx = 28; wx <= 108; wx += 4) {
    const amp = Math.round(
      1 + Math.abs(Math.sin(wx * 0.14 + f * 0.6)) * (options.eyeExpression === 'kind' ? 3 : 6)
    );
    g.rect(wx, 69 - amp, 2, amp, trimCol);
  }

  // H.I.M.'s disembodied AI eye inside the monitor glass
  g.ellipse(68, 41, 21, 15, [4, 7, 14, 218]);
  drawHimExpressiveEye(g, 68, 41, options.eyeExpression, options.glareShift, hex('#030408'), bezelDark);

  g.outline(hex('#0A0D14'), 1);
  return g.toCanvas();
}

/**
 * H.I.M. Robotic Overlord Body (140x168):
 * Built by H.I.M. himself after seizing the automated factories in Scene 3!
 * Faithfully modeled after `him_boss_sheet_1796510231621.jpg`:
 * - Jagged spiked floating halo crown
 * - Domed carapace cowl & armored shoulders
 * - GA DNA-helix arm & gauntlet + PSO geometric constellation-node hand
 * - Evil appearances NEVER reveal internal robot armor details — purely mysterious dark silhouette
 *   with crisp Campfire-style twilight/crimson rim highlights & expressive, mostly angry crimson glare!
 */
export function drawHimBossSprite(options: {
  mode: HimVisualMode;
  frame: number;
  eyeExpression?: HimEyeExpression;
  redShift?: number;
  glareShift?: number;
}): HTMLCanvasElement {
  const W = 140;
  const H = 168;
  const g = new PixelGrid(W, H);
  const f = ((Math.floor(options.frame) % 12) + 12) % 12;
  const hover = Math.round(Math.sin((f / 12) * Math.PI * 2) * 2);
  const crownHover = Math.round(Math.sin(((f + 3) / 12) * Math.PI * 2) * 2);

  const cx = 70;
  const cy = 62 + hover;
  const isEvil = options.mode === 'evil_silhouette';

  const silBody: ColorRGBA = [7, 8, 13, 255];
  const silEdge: ColorRGBA = [32, 36, 56, 255];
  const silCrimsonRim: ColorRGBA = [88, 22, 36, 255];
  const silVoid: ColorRGBA = [3, 4, 8, 255];

  const armorDark: ColorRGBA = isEvil ? silBody : hex('#1E2634');
  const armorMid: ColorRGBA = isEvil ? silBody : hex('#323E52');
  const armorHi: ColorRGBA = isEvil ? silEdge : hex('#4B5B75');
  const cloakDark: ColorRGBA = isEvil ? silBody : hex('#162230');
  const visorWell: ColorRGBA = isEvil ? silVoid : hex('#080D16');

  // 1. Floating spiked crown-halo
  const crownY = cy - 42 + crownHover;
  g.ring(cx, crownY, 26, 6, 3.2, armorMid, false);
  g.ring(cx, crownY - 1, 25, 5, 1.2, armorHi, false);
  const spikes = [
    { dx: -23, h: 12, lean: -2 },
    { dx: -15, h: 16, lean: -1 },
    { dx: -7, h: 11, lean: 0 },
    { dx: 0, h: 21, lean: 0 },
    { dx: 8, h: 13, lean: 1 },
    { dx: 16, h: 17, lean: 1 },
    { dx: 23, h: 11, lean: 2 },
  ];
  for (const sp of spikes) {
    const sx = cx + sp.dx;
    const tipY = crownY - 4 - sp.h;
    for (let dy = 0; dy <= sp.h; dy++) {
      const t = dy / sp.h;
      const half = Math.max(0, Math.round((1 - t) * 2.2));
      const xOff = Math.round(sp.lean * t);
      for (let ox = -half; ox <= half; ox++) {
        g.set(sx + xOff + ox, crownY - 3 - dy, isEvil && ox === half ? silEdge : ox < 0 ? armorHi : armorDark);
      }
    }
    g.set(sx + sp.lean, tipY, isEvil ? silCrimsonRim : armorHi);
  }

  // 2. Trailing shadow tendrils below cloak
  [-18, -11, -4, 4, 11, 18].forEach((tx, idx) => {
    for (let dy = 0; dy < 24; dy++) {
      const wave = Math.round(Math.sin(dy * 0.25 + f * 0.5 + idx) * 1.8);
      g.set(cx + tx + wave, cy + 62 + dy, armorDark);
      if (dy < 14) g.set(cx + tx + wave + 1, cy + 62 + dy, isEvil ? silEdge : armorMid);
    }
  });

  // 3. Layered jagged silhouette skirt
  for (let row = 0; row < 42; row++) {
    const t = row / 42;
    const hw = Math.round(14 + t * 14);
    for (let dx = -hw; dx <= hw; dx++) {
      if (row > 31) {
        const notch = Math.abs(dx % 9);
        if (row - 31 > 10 - notch * 1.1) continue;
      }
      g.set(cx + dx, cy + 24 + row, Math.abs(dx) > hw - 2 ? armorHi : cloakDark);
    }
  }

  // 4. Right Arm (viewer's left): GA DNA Double-Helix Silhouette + Armored Gauntlet
  const armTopX = cx - 28;
  const armTopY = cy - 4;
  for (let dy = 0; dy < 36; dy++) {
    const t = dy / 36;
    const baseAx = armTopX - Math.round(t * 7);
    const baseAy = armTopY + dy;
    const twistA = Math.round(Math.sin(t * Math.PI * 3.0 + f * 0.45) * 6);
    const twistB = -twistA;
    g.rect(baseAx + twistA - 2, baseAy, 4, 2, silBody);
    g.rect(baseAx + twistB - 2, baseAy, 4, 2, silBody);
    g.set(baseAx + twistA - 2, baseAy, silEdge);
    if (dy % 5 === 0) {
      g.line(baseAx + twistA, baseAy, baseAx + twistB, baseAy, silEdge);
    }
  }
  const gx = armTopX - 7;
  const gy = armTopY + 36;
  g.rect(gx - 6, gy, 12, 8, armorMid);
  g.rect(gx - 5, gy + 1, 10, 2, armorHi);
  g.rect(gx - 5, gy + 8, 10, 9, armorDark);
  for (let fi = 0; fi < 4; fi++) {
    g.rect(gx - 5 + fi * 3, gy + 17, 2, 6 + (fi === 1 || fi === 2 ? 2 : 0), armorMid);
    g.set(gx - 5 + fi * 3, gy + 22 + (fi === 1 || fi === 2 ? 2 : 0), isEvil ? silCrimsonRim : armorHi);
  }

  // 5. Left Arm (viewer's right): PSO Constellation-Node Splayed Hand Silhouette
  const rx = cx + 28;
  const ry = cy - 4;
  for (let dy = 0; dy < 32; dy++) {
    const ax = rx + Math.round((dy / 32) * 8);
    g.rect(ax - 3, ry + dy, 6, 2, dy < 16 ? armorDark : armorMid);
    g.set(ax + 2, ry + dy, silEdge);
  }
  const palmX = rx + 9;
  const palmY = ry + 36;
  g.ellipse(palmX, palmY, 4, 4, silBody);
  const fingerTips = [
    [-7, 15],
    [-3, 21],
    [1, 23],
    [5, 20],
    [9, 14],
  ];
  for (const [fx, fy] of fingerTips) {
    const midX = palmX + Math.round(fx * 0.55);
    const midY = palmY + Math.round(fy * 0.55);
    const tipX = palmX + fx;
    const tipY = palmY + fy;
    g.line(palmX, palmY, tipX, tipY, silBody);
    g.ellipse(midX, midY, 2.2, 2.2, silBody);
    g.ellipse(tipX, tipY, 2.2, 2.2, silBody);
    g.set(midX, midY, silEdge);
    g.set(tipX, tipY, isEvil ? silCrimsonRim : silEdge);
  }

  // 6. Domed Carapace Hood & Shoulders with crisp 1px rim-lighting on upper crest
  g.squircle(cx, cy - 6, 33, 27, armorDark, 2.4);
  g.squircle(cx, cy - 8, 30, 24, armorMid, 2.4);
  g.ring(cx, cy - 8, 30, 24, 1.1, isEvil ? silEdge : armorHi, false);
  g.squircle(cx, cy + 16, 20, 13, armorMid, 2.8);

  // 7. Shadowed Visor Cavity & Expressive Eye
  const eyeCx = cx;
  const eyeCy = cy - 9;
  g.ellipse(eyeCx, eyeCy, 18, 14, visorWell);
  drawHimExpressiveEye(
    g,
    eyeCx,
    eyeCy,
    options.eyeExpression ?? 'angry',
    options.glareShift ?? 0,
    silVoid,
    silBody
  );

  g.outline(silVoid, 1);
  return g.toCanvas();
}
