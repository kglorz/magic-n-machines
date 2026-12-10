/**
 * Procedural 8-Directional .exe Pixel Art Sprite Engine (Machines Faction · Glitch Phantom Assassin)
 * 100×100 Native Sprite + 8-Frame System (including 8-frame Portal Ambush Super).
 *
 * Character Design Spec:
 * - Head: Rounded glass dome filled with glowing teal chemical liquid + rising bubbles and a large,
 *   clearly visible cybernetic brain with steel implants & stem wires inside, seated atop a sleek
 *   black metallic disk housing a constantly rotating wrap-around visor displaying small-caps `.exe`.
 * - Body & Cloak: Thin spectral core hovering above ground shadow (no legs) draped in a flowing
 *   translucent cybernetic cloak whose front opening aligns strictly with facing direction and glitches
 *   periodically.
 * - Main Attack (8f): Quick vanish -> snap onto enemy hex for a single sharp strike -> backflip AWAY
 *   from the enemy back to original hex.
 * - Super (8f Portal Ambush): Clear glowing teal floor portal opens -> .exe dives head-first into
 *   the portal (occluded by front portal rim) -> destination portal opens on target ground -> .exe
 *   surfaces into a wild billowing cloak frenzy slash attack!
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { PixelGrid, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import { drawLevelUpGlow, drawLevelUpSparkles, drawNanoChipset, mirrorCanvasX } from './spriteVfx';

const EXE_PAL = {
  outline: hex('#090d14'),
  // Black metallic disk base (houses scrolling `.exe` visor)
  dishAbyss: hex('#04060a'),
  dishDark: hex('#0a0e16'),
  dishMid: hex('#141b28'),
  dishLit: hex('#263246'),
  // Glass dome & glowing teal chemical liquid
  glassOutline: hex('#0f2e38'),
  glassVoid: hex('#071a20'),
  glassAir: hex('#0c2932'),
  glassSpec: hex('#ccfbf1'),
  glassSpecDim: hex('#5eead4'),
  chemAbyss: hex('#094d48'),
  chemDeep: hex('#0d736b'),
  chemMid: hex('#14b8a6'),
  chemBright: hex('#2dd4bf'),
  chemMeniscus: hex('#99f6e4'),
  chemBubble: hex('#e0fffe'),
  // Trapped cybernetic brain inside chemical jar
  brainDark: hex('#734360'),
  brainMid: hex('#aa6b90'),
  brainLit: hex('#d9a4c2'),
  brainHi: hex('#f2d6e6'),
  implantSteel: hex('#64748b'),
  implantLit: hex('#94a3b8'),
  implantNode: hex('#5eead4'),
  // Rotating `.exe` visor on the black disk
  visorFrame: hex('#030508'),
  visorRail: hex('#1c2536'),
  visorScreen: hex('#050d12'),
  visorTextEdge: hex('#14b8a6'),
  visorTextMid: hex('#5eead4'),
  visorTextHot: hex('#e0fffe'),
  visorTextDim: hex('#0f4c47'),
  // Core & debris palette
  gunAbyss: hex('#0e141f'),
  gunDark: hex('#1f2c40'),
  gunMid: hex('#2c3e58'),
  gunLit: hex('#435c7f'),
  crackDark: hex('#06090e'),
  circuitDim: hex('#0d4a46'),
  circuitMid: hex('#0f766e'),
  circuitLit: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  tealMid: hex('#14b8a6'),
  tealBright: hex('#2dd4bf'),
  tealEdge: hex('#5eead4'),
  tealWhite: hex('#e0fffe'),
  // Floor portal gateway
  portalVoid: hex('#03080e'),
  portalVoidInner: hex('#071923'),
  portalRimDark: hex('#0d6861'),
  portalRimBright: hex('#2dd4bf'),
  portalRimCore: hex('#ccfbf1'),
  // Ghost dither colors
  ghostOutline: hex('#29384f'),
  ghostTeal: hex('#14b8a6'),
  ghostScan: hex('#5eead4'),
  // Flash & debris
  whiteFlash: hex('#f0fdfa'),
  surpriseGold: hex('#facc15'),
};

interface ExePose {
  offX?: number;
  offY?: number;
  leanX?: number;
  /** Backflip / dive spin around body center in radians */
  spinRad?: number;
  /** Pendulum cloak swing (-1.3 drawn back .. +1.5 whipped forward) */
  cloakSwing?: number;
  /** Cloak wrap tightness (0 = normal flowy cloak, 1 = tightly wrapped) */
  cloakWrap?: number;
  /** Cloak radial spread multiplier (1 = normal, 1.75 = bursting open) */
  cloakBurst?: number;
  /** Wild billowing frenzy intensity (Super surfacing slash!) */
  cloakWild?: number;
  /** Horizontal stream factor when blinking/gliding */
  cloakStream?: number;
  /** 0..1 intensity of luminous trim flash */
  bladeFlash?: number;
  bladeFlashSide?: 'front' | 'back' | 'all' | 'edge_glint';
  /** Deterministic pattern index for per-frame flicker */
  flickerSeed?: number;
  /** Horizontal glitch tear strength */
  glitchTear?: number;
  /** Number of loose floating pixel fragments */
  fragmentBurst?: number;
  /** Visor / neural display power state */
  eyeState?: 'normal' | 'blink' | 'flare' | 'dim' | 'off';
  /** Glass jar crack + drained chemical (death) */
  headCrack?: number;
  /** Look up (!) during lift */
  lookUp?: boolean;
  dangleSway?: number;
  /** Portal state on floor */
  portalRx?: number;
  portalRy?: number;
  portalRimGlow?: number;
  /** Render rising portal rays and occluding front portal lip */
  portalOccludeFront?: boolean;
  /** Vertical sink offset into portal + floor clip line */
  sinkY?: number;
  clipBelowY?: number;
  /** Hide whole body/cloak (Super frame 3 empty destination portal, death pile) */
  absentBody?: boolean;
  /** Ghost dither / scanline vanish pass */
  vanishStage?: 0 | 1 | 2 | 3;
  /** Horizontal glitch smear trail pixels behind body (move / blink) */
  glideSmear?: number;
  /** Death shred factor 0..1 */
  shredFactor?: number;
  /** Body flicker dropout (hit frames) */
  bodyScanSkip?: number;
  whiteFlash?: boolean;
  shadowRx?: number;
  shadowAlpha?: number;
  /** Attack slash / backflip ribbon / landing cues on fx layer */
  slashArcStrength?: number;
  backflipTrail?: number;
  landingPulse?: number;
  /** Sequential cloak panel reboot flash index during level_up (1..3) */
  rebootPanel?: 1 | 2 | 3;
  levelUpGlow?: number;
  /** Brain jar fluid illumination intensity (0..1) */
  fluidGlow?: number;
}

// Crisp 5px-tall small-caps glyph bitmaps for `.exe` inside the rotating visor on the black disk
const SMALL_CAPS_EXE_GLYPHS: Array<{ w: number; rows: string[] }> = [
  { w: 1, rows: ['0', '0', '0', '0', '1'] }, // .
  { w: 3, rows: ['111', '100', '110', '100', '111'] }, // ᴇ (small cap E)
  { w: 3, rows: ['101', '101', '010', '101', '101'] }, // x
  { w: 3, rows: ['111', '100', '110', '100', '111'] }, // ᴇ (small cap E)
];

function sampleSmallCapsExePixel(uPx: number, gy: number): boolean {
  if (gy < 0 || gy >= 5) return false;
  const period = 24;
  const xMod = ((Math.floor(uPx) % period) + period) % period;
  let cursor = 0;
  for (let g = 0; g < SMALL_CAPS_EXE_GLYPHS.length; g++) {
    const glyph = SMALL_CAPS_EXE_GLYPHS[g];
    if (xMod >= cursor && xMod < cursor + glyph.w) {
      const gx = xMod - cursor;
      return glyph.rows[gy][gx] === '1';
    }
    cursor += glyph.w + 1;
  }
  return false;
}

function hash01(a: number, b: number, c: number): number {
  let n = Math.imul(a + 37, 73856093) ^ Math.imul(b + 19, 19349663) ^ Math.imul(c + 7, 83492791);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n % 1000) / 1000;
}

/**
 * Draws a unified, flowing translucent cloak (back drape + front mantle) with smooth undulating cloth folds,
 * facing-accurate front opening (centered on S, shifted front-right on SE, open front edge on E, closed back on N/NE),
 * wild billowing storm-folds when surfacing in Super, and periodic cybernetic glitch slices from time to time.
 */
function drawFlowingTranslucentCloak(
  backCloak: ScaledPixelGrid,
  frontCloak: ScaledPixelGrid,
  cx: number,
  neckY: number,
  base: Direction8,
  facingRad: number,
  pose: ExePose,
  frame: number,
  isGlitchBeat: boolean
): void {
  const p = EXE_PAL;
  const wrap = pose.cloakWrap ?? 0;
  const burst = pose.cloakBurst ?? 1;
  const wild = pose.cloakWild ?? 0;
  const swing = pose.cloakSwing ?? 0;
  const stream = pose.cloakStream ?? 0;
  const shred = pose.shredFactor ?? 0;
  const tearAmt = pose.glitchTear ?? (isGlitchBeat ? 0.65 : 0);
  const scale = backCloak.scale;

  const isSide = base === 'E' || base === 'W';
  const isSE = base === 'SE';
  const isNE = base === 'NE';
  const isN = base === 'N';
  const fwdX = Math.cos(facingRad);
  const fSign = fwdX >= 0 ? 1 : -1;

  const loopTheta = ((frame % 8) / 8) * Math.PI * 2;
  const vertFloatAmp = (1.25 + wild * 1.15) * (1 - wrap * 0.65);
  const cloakLen = Math.max(
    4.5,
    (11.0 - shred * 4.2 + wild * 1.35 + Math.sin(loopTheta - 0.4) * vertFloatAmp) *
      (1 - wrap * 0.05)
  );
  const yStartPx = Math.round(neckY * scale);
  const yEndPx = Math.round((neckY + cloakLen) * scale);
  const clipMaxPx = pose.clipBelowY !== undefined ? Math.round(pose.clipBelowY * scale) : 9999;

  const totalRows = Math.max(1, yEndPx - yStartPx);
  const bladeFlash = pose.bladeFlash ?? 0;

  for (let pySub = yStartPx; pySub <= yEndPx; pySub += 0.5) {
    const py = Math.round(pySub);
    const t = (pySub - yStartPx) / totalRows; // 0 shoulder -> 1 hem

    // Periodic glitch band offset (only on glitch beats / wild surge / strong tear states)
    const band = Math.floor(py / 4);
    const bandRand = hash01(band, frame + (pose.flickerSeed ?? 0), 53);
    const glitchActiveRow =
      (isGlitchBeat || wild > 0.4 || tearAmt > 0.2) && bandRand > (wild > 0.4 ? 0.58 : 0.72);
    const glitchShiftPx = glitchActiveRow
      ? Math.round((bandRand - 0.84) * 30 * Math.max(0.55, tearAmt, wild * 0.8))
      : 0;
    if (glitchActiveRow && bandRand > 0.92 && py % 2 === 0) continue;

    // Flowing cloth centerline sweep trailing opposite facing direction
    const baseSweep = isSide ? -fSign * 1.45 : isSE ? -fSign * 0.45 : isNE ? -fSign * 0.65 : 0;
    const streamOffset = -fSign * stream * 3.8 * Math.pow(t, 1.15);
    const wildWhip = wild * Math.sin(t * 7.2 - loopTheta * 2.0) * (1.75 * t);
    const windWave =
      Math.sin(t * 3.4 - loopTheta) * (0.45 * t * (1 - wrap * 0.72)) + wildWhip;
    const swingSweep =
      swing * Math.pow(t, 1.2) * (isSide || isSE || isNE ? fSign * 2.8 : 1.35);
    const rowCenterX = cx + (baseSweep * t + streamOffset + windWave + swingSweep);

    // Bell-shaped mantle half-width flaring wider as the cape billows upward
    const shoulderHW = 2.4 * (1 - wrap * 0.25);
    const upBillowFlare = -Math.sin(loopTheta - 0.4) * 0.35 * (1 - wrap * 0.7);
    const hemFlare =
      (3.45 * burst + (isSide ? 0.55 : 0.25) + wild * 1.65 + upBillowFlare) *
      (1 - wrap * 0.64);
    const halfW = shoulderHW + Math.pow(t, 0.72) * hemFlare;
    const halfWPx = Math.max(2, Math.round(halfW * scale));
    const centerPx = Math.round(rowCenterX * scale) + glitchShiftPx;

    for (let dx = -halfWPx; dx <= halfWPx; dx++) {
      const px = centerPx + dx;
      const u = dx / Math.max(1, halfWPx); // -1 .. +1 across width
      const absU = Math.abs(u);

      // Vertical up-and-down cloth ripple: lower/outer cape billows & flows vertically frame-by-frame
      const collarPin = Math.max(0, Math.min(1, (t - 0.14) / 0.86));
      const vertUndulate =
        Math.sin(loopTheta - absU * 2.2 - t * 1.55) * (1.35 + wild * 1.45) +
        Math.cos(loopTheta * 2.0 + u * 2.4) * (0.45 + wild * 0.55);
      const colLiftPx = Math.round(vertUndulate * collarPin * scale * (1 - wrap * 0.55));
      const pyDraw = py + colLiftPx;
      if (pyDraw > clipMaxPx) continue;

      // Dynamic undulating hem rising and falling in traveling vertical lobes
      const hemT =
        wild > 0.35
          ? 0.74 +
            0.22 * Math.sin(u * Math.PI * 3.0 - loopTheta * 2.0) +
            0.09 * Math.cos(u * Math.PI * 5.0 + loopTheta)
          : 0.80 +
            0.16 * Math.sin(u * Math.PI * 2.0 - loopTheta) +
            0.06 * Math.cos(u * Math.PI * 3.5 + loopTheta);
      if (t > hemT) continue;

      const onHemEdge = t > hemT - (wild > 0.35 ? 0.095 : 0.072);
      const onOuterEdge = absU > 0.89;

      // Traveling vertical ripple bands moving up & down through translucent fabric
      const pleat = Math.sin(
        u * Math.PI * (wild > 0.35 ? 4.4 : 2.8) +
          t * Math.PI * 2.6 -
          loopTheta * (wild > 0.35 ? 2.0 : 1.0)
      );
      const fadeAlpha = Math.max(0.28, 1 - Math.pow(t, 1.45) * 0.56);

      // 1) Back Cloak Layer (billowing translucent deep teal/slate shadow behind core)
      if (pose.whiteFlash) {
        backCloak.grid.set(px, pyDraw, [p.whiteFlash[0], p.whiteFlash[1], p.whiteFlash[2], 210]);
      } else {
        const backA = Math.round((196 - t * 90 + wild * 24) * fadeAlpha);
        const r = Math.round(10 + (pleat > 0 ? 12 : 3) + (onHemEdge ? 20 : 0));
        const g = Math.round(28 + (pleat > 0 ? 24 : 8) + (onHemEdge ? 95 : 0) + wild * 28);
        const b = Math.round(42 + (pleat > 0 ? 30 : 10) + (onHemEdge ? 90 : 0) + wild * 28);
        backCloak.grid.set(px, pyDraw, [r, g, b, Math.min(240, backA)]);
      }

      // 2) Front Mantle Layer with FACING-ACCURATE cloak opening:
      // - S: Opening centered at u = 0
      // - SE (mirrored to SW): Opening shifted to front-right chest (u = +0.46)
      // - E (mirrored to W): Opening along the front-right silhouette edge (u > 0.56)
      // - NE (mirrored to NW): Back view angled away; cloak back is closed (only subtle outer front-right rim hint)
      // - N: Pure back view; 100% closed cape
      let inOpening = false;
      let onOpeningEdge = false;
      const openScale = 1 - wrap * 0.88;
      if (t >= 0.16 && openScale > 0.12) {
        if (base === 'S') {
          const halfGap = (0.16 + t * 0.17 + wild * 0.16) * openScale;
          inOpening = absU < halfGap;
          onOpeningEdge = absU >= halfGap && absU < halfGap + 0.085;
        } else if (isSE) {
          const openCenter = 0.44;
          const halfGap = (0.15 + t * 0.15 + wild * 0.14) * openScale;
          const distOpen = Math.abs(u - openCenter);
          inOpening = distOpen < halfGap;
          onOpeningEdge = distOpen >= halfGap && distOpen < halfGap + 0.085;
        } else if (isSide) {
          const edgeThresh = Math.max(0.28, (0.64 - t * 0.14 - wild * 0.14) + wrap * 0.34);
          inOpening = u > edgeThresh;
          onOpeningEdge = u <= edgeThresh && u > edgeThresh - 0.095;
        } else if (isNE) {
          // Back-3/4 view: cape covers the back completely; slight lapel peek on extreme far right edge
          inOpening = false;
          onOpeningEdge = u > 0.90 && t > 0.25;
        }
        // N: inOpening = false, onOpeningEdge = false (100% closed back drape)
      }
      const _unusedN = isN;
      void _unusedN;

      if (!inOpening) {
        if (pose.whiteFlash) {
          frontCloak.grid.set(px, pyDraw, [p.whiteFlash[0], p.whiteFlash[1], p.whiteFlash[2], 190]);
        } else if (glitchActiveRow && (onOuterEdge || onHemEdge) && (px + pyDraw) % 2 === 0) {
          frontCloak.grid.set(px, pyDraw, [p.tealEdge[0], p.tealEdge[1], p.tealEdge[2], 235]);
        } else if (onHemEdge || onOuterEdge || onOpeningEdge) {
          const trimAlpha = Math.round(
            (bladeFlash > 0.4 || wild > 0.4 ? 236 : 176) * (onHemEdge ? 0.94 : 0.88)
          );
          const trimCol = bladeFlash > 0.5 || wild > 0.55 ? p.tealWhite : p.tealBright;
          frontCloak.grid.set(px, pyDraw, [trimCol[0], trimCol[1], trimCol[2], trimAlpha]);
        } else {
          const isCircuitSeam =
            (Math.abs(absU - 0.54) < 0.055 || (wild > 0.5 && Math.abs(u) < 0.14)) &&
            ((pyDraw + frame * 2) % 9 < 6);
          const frontA = Math.round((154 - t * 76 + wild * 34) * (t < 0.2 ? 1.12 : 1));
          if (isCircuitSeam) {
            const cCol = wild > 0.5 ? p.tealBright : p.circuitLit;
            frontCloak.grid.set(px, pyDraw, [cCol[0], cCol[1], cCol[2], Math.min(225, frontA + 40)]);
          } else {
            const r = Math.round(18 + (pleat > 0.15 ? 16 : 4) + wild * 14);
            const g = Math.round(52 + (pleat > 0.15 ? 36 : 14) + wild * 55);
            const b = Math.round(68 + (pleat > 0.15 ? 42 : 18) + wild * 52);
            frontCloak.grid.set(px, pyDraw, [r, g, b, Math.min(220, frontA)]);
          }
        }
      }
    }
  }
}

/**
 * Draws .exe's head:
 * 1) Rounded glass dome filled with glowing teal chemical liquid + rising bubbles
 * 2) Large, crystal-clear cybernetic brain inside the liquid (two cortical lobes, steel implants, stem wires)
 * 3) Sleek black metallic disk base at the bottom housing the constantly rotating wrap-around small-caps `.exe` visor
 */
function drawExeBrainJarHead(
  fg: ScaledPixelGrid,
  hx: number,
  hy: number,
  base: Direction8,
  pose: ExePose,
  frame: number
): void {
  const p = EXE_PAL;
  const crack = pose.headCrack ?? 0;
  const eyeState = pose.eyeState ?? 'normal';
  const isSide = base === 'E' || base === 'W';
  const domeRx = isSide ? 3.2 : 3.5;
  const domeTopY = hy - 4.3;
  const domeBotY = hy + 1.35;
  const dishTopY = hy + 1.05;
  const dishBotY = hy + 3.55;
  const dishRx = isSide ? 3.6 : 4.0;

  // 1. Rounded Glass Dome & Teal Chemical Liquid (unobstructed above the black disk!)
  const sloshTilt = (pose.cloakSwing ?? 0) * 0.24 + (pose.leanX ?? 0) * 0.14;
  const liquidBaseY = crack > 0.45 ? hy + 0.6 : hy - 2.35;

  for (let row = domeTopY; row <= domeBotY; row += 0.24) {
    if (pose.clipBelowY !== undefined && row > pose.clipBelowY) continue;
    const normY = (row - (hy - 1.15)) / 3.15;
    let halfW: number;
    if (normY < 0) {
      halfW = domeRx * Math.sqrt(Math.max(0.08, 1 - normY * normY));
    } else {
      halfW = domeRx * Math.max(0.82, 1 - normY * normY * 0.18);
    }

    for (let dx = -halfW; dx <= halfW; dx += 0.28) {
      const worldX = hx + dx;
      const meniscusY =
        liquidBaseY +
        Math.sin(dx * 0.95 + frame * 0.95) * 0.2 +
        (dx / Math.max(1, halfW)) * sloshTilt;

      if (pose.whiteFlash) {
        fg.set(worldX, row, p.whiteFlash);
        continue;
      }

      const glowAmt = pose.fluidGlow ?? 0;
      if (row >= meniscusY && crack < 0.85) {
        const nearMeniscus = row - meniscusY < 0.35;
        const depthT = (row - meniscusY) / Math.max(1, domeBotY - meniscusY);
        const col =
          glowAmt > 0.65
            ? nearMeniscus
              ? p.tealWhite
              : depthT < 0.55
              ? p.chemBubble
              : p.chemMeniscus
            : glowAmt > 0.25
            ? nearMeniscus
              ? p.chemBubble
              : depthT < 0.45
              ? p.chemMeniscus
              : p.chemMid
            : nearMeniscus
            ? p.chemMeniscus
            : depthT < 0.35
            ? p.chemMid
            : depthT < 0.75
            ? p.chemDeep
            : p.chemAbyss;
        fg.set(worldX, row, col);
      } else {
        fg.set(worldX, row, row < hy - 3.0 ? p.glassVoid : p.glassAir);
      }
    }

    const borderCol = pose.whiteFlash ? p.whiteFlash : p.glassOutline;
    fg.set(hx - halfW, row, borderCol);
    fg.set(hx + halfW, row, borderCol);
    if (row <= domeTopY + 0.3) {
      fg.line(hx - halfW, row, hx + halfW, row, borderCol);
    }
  }

  // Rising chemical bubbles inside teal liquid
  if (!pose.whiteFlash && crack < 0.45) {
    for (let b = 0; b < 3; b++) {
      const bx = hx + (b === 0 ? -1.75 : b === 1 ? 1.8 : 0.25);
      const by = hy + 0.65 - (((frame * 0.48 + b * 1.1) % 2.4));
      if (by > liquidBaseY + 0.2 && (pose.clipBelowY === undefined || by <= pose.clipBelowY)) {
        fg.set(bx, by, b === 1 ? p.chemBubble : p.chemMeniscus);
      }
    }
  }

  // 2. Large, fully unobstructed Cybernetic Brain floating prominently inside the glass dome
  const brainCx = hx + (base === 'SE' ? 0.22 : base === 'E' ? 0.3 : base === 'NE' ? 0.18 : 0);
  const brainCy = hy - 1.1 + Math.sin(frame * 0.75) * 0.14;
  if (pose.clipBelowY === undefined || brainCy - 1.7 <= pose.clipBelowY) {
    // Cyber stem & glowing neural leads running straight down into the black disk
    if (!pose.whiteFlash) {
      fg.line(brainCx - 0.45, brainCy + 1.15, brainCx - 0.55, dishTopY + 0.3, p.implantSteel);
      fg.line(brainCx + 0.45, brainCy + 1.15, brainCx + 0.55, dishTopY + 0.3, p.implantNode);
      fg.set(brainCx, brainCy + 1.25, p.implantLit);
    }

    // Two sculpted cortical hemispheres + folds
    for (let dy = -1.75; dy <= 1.4; dy += 0.24) {
      const wy = brainCy + dy;
      if (pose.clipBelowY !== undefined && wy > pose.clipBelowY) continue;
      const bNorm = dy / 1.65;
      const bw = (isSide ? 2.15 : 2.42) * Math.sqrt(Math.max(0.12, 1 - bNorm * bNorm));
      for (let bx = -bw; bx <= bw; bx += 0.26) {
        const ridge = Math.sin(bx * 2.9 + dy * 3.4);
        const col = pose.whiteFlash
          ? p.whiteFlash
          : dy < -0.6 && ridge > 0.05
          ? p.brainHi
          : dy < 0.35 && ridge > -0.25
          ? p.brainLit
          : ridge > -0.35
          ? p.brainMid
          : p.brainDark;
        fg.set(brainCx + bx, wy, col);
      }
      // Clear center sulcus crease separating lobes on front/back angles
      if (!isSide && !pose.whiteFlash && Math.abs(dy) < 1.35) {
        fg.set(brainCx, wy, p.brainDark);
      }
    }

    // Cybernetic steel clamp plates & pulsing cyan core node on the brain
    if (!pose.whiteFlash) {
      const impX = isSide ? brainCx - 0.95 : brainCx + 1.25;
      fg.rect(impX - 0.4, brainCy - 0.85, 0.85, 1.25, p.implantSteel);
      fg.set(impX, brainCy - 0.65, p.implantLit);
      fg.set(
        impX,
        brainCy - 0.15,
        eyeState === 'off'
          ? p.dishMid
          : (pose.fluidGlow ?? 0) > 0.45 || frame % 2 === 0
          ? p.chemBubble
          : p.implantNode
      );
      // Left temple micro sensor pin
      if (!isSide) {
        fg.set(brainCx - 1.35, brainCy - 0.25, p.implantSteel);
        fg.set(brainCx - 1.35, brainCy + 0.1, p.implantNode);
      }
      if (base === 'N') {
        fg.rect(brainCx - 0.85, brainCy - 0.5, 1.7, 1.0, p.implantSteel);
        fg.set(brainCx, brainCy, eyeState === 'off' ? p.dishMid : p.implantNode);
      }
    }
  }

  // Crisp curved glass dome specular highlights (drawn over brain so brain clearly sits inside glass)
  if (!pose.whiteFlash && crack < 0.7 && (pose.clipBelowY === undefined || hy - 1.6 <= pose.clipBelowY)) {
    const hlX = hx - domeRx * 0.66;
    fg.line(hlX + 0.35, domeTopY + 0.6, hlX - 0.15, hy - 1.85, p.glassSpec);
    fg.line(hlX - 0.15, hy - 1.85, hlX - 0.2, hy - 0.65, p.glassSpecDim);
    fg.set(hx + domeRx * 0.52, domeTopY + 0.95, p.glassSpecDim);
  }

  // Optional glass fracture cracks during Death
  if (crack > 0.1) {
    fg.line(hx - 1.2, domeTopY + 0.8, hx + 0.1, hy - 1.2, p.crackDark);
    fg.line(hx + 0.1, hy - 1.2, hx - 0.6, hy + 0.4, p.crackDark);
    if (crack > 0.55) {
      fg.line(hx - 0.6, hy + 0.4, hx + 0.8, dishTopY + 0.1, p.crackDark);
      fg.line(hx + 0.1, hy - 1.2, hx + 1.5, hy - 0.6, p.crackDark);
    }
  }

  // 3. Sleek Black Metallic Disk Base cradling the glass head
  for (let row = dishTopY; row <= dishBotY; row += 0.24) {
    if (pose.clipBelowY !== undefined && row > pose.clipBelowY) continue;
    const dt = (row - dishTopY) / Math.max(0.5, dishBotY - dishTopY);
    const halfW = dishRx * (1 - dt * dt * 0.32);
    const dishCol = pose.whiteFlash
      ? p.whiteFlash
      : dt < 0.18
      ? p.dishLit
      : dt < 0.48
      ? p.dishMid
      : dt < 0.82
      ? p.dishDark
      : p.dishAbyss;
    fg.line(hx - halfW, row, hx + halfW, row, dishCol);
    fg.set(hx - halfW, row, p.outline);
    fg.set(hx + halfW, row, p.outline);
    if (dt < 0.16 && !pose.whiteFlash) {
      fg.line(hx - halfW * 0.7, row, hx - halfW * 0.15, row, p.implantSteel);
    }
  }

  // 4. Constantly Rotating Wrap-Around Small-Caps `.exe` Visor mounted directly ON THE BLACK DISK
  const bandGridY = fg.sy(hy + 2.25);
  if (pose.clipBelowY === undefined || hy + 2.75 <= pose.clipBelowY) {
    const centerPx = fg.sx(hx);
    const halfSpanPx = Math.round((dishRx - 0.08) * fg.scale);
    const dirPhasePx =
      base === 'S'
        ? 0
        : base === 'SE'
        ? 6
        : base === 'E'
        ? 12
        : base === 'NE'
        ? 18
        : 13;
    const scrollPx = frame * 3 + dirPhasePx;

    for (let dx = -halfSpanPx; dx <= halfSpanPx; dx++) {
      const gx = centerPx + dx;
      const normX = dx / Math.max(1, halfSpanPx);
      const curveDrop =
        base === 'N'
          ? -Math.round((1 - normX * normX) * 1.2)
          : Math.round((1 - normX * normX) * 1.5);
      const topY = bandGridY - 3 + curveDrop;
      const botY = topY + 6; // 7px band: 1px frame + 5px small-caps `.exe` + 1px frame

      fg.grid.set(gx, topY, pose.whiteFlash ? p.whiteFlash : p.visorFrame);
      fg.grid.set(gx, botY, pose.whiteFlash ? p.whiteFlash : p.visorFrame);

      if (Math.abs(dx) === halfSpanPx) {
        for (let r = topY + 1; r < botY; r++) {
          fg.grid.set(gx, r, pose.whiteFlash ? p.whiteFlash : p.visorFrame);
        }
        continue;
      }

      const cylAngle = Math.asin(Math.max(-0.98, Math.min(0.98, normX)));
      const arcPx = Math.round((cylAngle / (Math.PI * 0.5)) * 12);
      const uPx = arcPx + scrollPx;

      for (let py = 0; py < 5; py++) {
        const gy = topY + 1 + py;
        if (pose.whiteFlash) {
          fg.grid.set(gx, gy, p.whiteFlash);
          continue;
        }
        const lit = eyeState !== 'off' && sampleSmallCapsExePixel(uPx, py);
        if (lit) {
          const edgeFade = Math.abs(normX) > 0.72;
          const col =
            eyeState === 'dim'
              ? p.visorTextDim
              : eyeState === 'flare'
              ? edgeFade
                ? p.visorTextMid
                : p.visorTextHot
              : edgeFade
              ? p.visorTextEdge
              : Math.abs(normX) < 0.35
              ? p.visorTextHot
              : p.visorTextMid;
          fg.grid.set(gx, gy, col);
        } else {
          fg.grid.set(gx, gy, py === 0 && Math.abs(normX) < 0.65 ? p.visorRail : p.visorScreen);
        }
      }
    }
  }
}

/**
 * Draws the back half + deep cyber-abyss + upward holographic energy beams of the floor portal (behind .exe).
 */
function drawFloorPortalBack(
  grid: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  glow: number,
  frame: number
): void {
  const p = EXE_PAL;
  if (rx <= 0.4 || ry <= 0.2) return;

  // Outer floor halo glow
  grid.ellipse(cx, cy, rx * 1.15, ry * 1.18, [13, 148, 136, Math.round(95 * glow)], true);

  // Deep pitch-black portal abyss
  grid.ellipse(cx, cy, rx, ry, p.portalVoid);
  grid.ellipse(cx, cy, rx * 0.68, ry * 0.68, p.portalVoidInner);

  // Inner concentric data-ring inside the void
  grid.ring(cx, cy, rx * 0.54, ry * 0.54, 0.38, glow > 0.7 ? p.tealMid : p.portalRimDark, false);

  // Full rim ring (back arc stays behind .exe when diving/surfacing)
  grid.ring(cx, cy, rx, ry, 0.88, p.portalRimDark, false);
  grid.ring(cx, cy, rx * 0.92, ry * 0.92, 0.58, glow > 0.55 ? p.portalRimBright : p.tealMid, false);
  if (glow > 0.35) {
    grid.ring(cx, cy, rx * 0.86, ry * 0.86, 0.28, p.portalRimCore, false);
  }

  // Upward vertical cybernetic portal rays radiating out of the open gateway
  if (glow > 0.6) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + frame * 0.45;
      const bx = cx + Math.cos(a) * rx * 0.78;
      const by = cy + Math.sin(a) * ry * 0.68;
      const rayH = 2.4 + ((i + frame) % 3) * 1.3;
      for (let h = 0; h < rayH; h += 0.35) {
        const aCol = Math.max(30, Math.round((1 - h / rayH) * 180 * glow));
        grid.blend(bx, by - h, [94, 234, 212, aCol]);
      }
    }
  }
}

/**
 * Draws the front lower glowing rim arc OVER .exe so diving into / surfacing from the portal has true 3D occlusion!
 */
function drawFloorPortalFrontLip(
  fx: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  glow: number,
  frame: number
): void {
  const p = EXE_PAL;
  if (rx <= 0.4 || ry <= 0.2) return;

  const steps = 44;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI; // 0 .. PI = front/bottom half of ellipse
    const px = cx + Math.cos(theta) * rx * 0.94;
    const py = cy + Math.sin(theta) * ry * 0.94;
    fx.set(px, py + 0.22, p.portalRimDark);
    fx.set(px, py, glow > 0.55 ? p.portalRimBright : p.tealMid);
    if (glow > 0.5 && i % 2 === 0) {
      fx.set(px, py - 0.18, p.portalRimCore);
    }
  }

  // Orbiting bright cyber sparks along front lip
  for (let k = 0; k < 4; k++) {
    const a = ((k / 4) * Math.PI + frame * 0.55) % Math.PI;
    const sx = cx + Math.cos(a) * rx * 0.95;
    const sy = cy + Math.sin(a) * ry * 0.95;
    fx.set(sx, sy, k % 2 === 0 ? p.tealWhite : p.tealEdge);
  }
}

/**
 * Applies dither / scanline ghostly silhouette filtering onto a drawn sprite grid.
 */
function applyOpaqueGhostDither(
  grid: PixelGrid,
  stage: 1 | 2 | 3,
  frame: number,
  daggerEdgeGlint: boolean
): void {
  const p = EXE_PAL;
  const w = grid.w;
  const h = grid.h;
  const d = grid.data;

  const orig = new Uint8ClampedArray(d);
  const idxAt = (x: number, y: number) => (y * w + x) * 4;
  const isOpaqueOrig = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return orig[idxAt(x, y) + 3] > 24;
  };
  const isEdgeOrig = (x: number, y: number) => {
    if (!isOpaqueOrig(x, y)) return false;
    return (
      !isOpaqueOrig(x - 1, y) ||
      !isOpaqueOrig(x + 1, y) ||
      !isOpaqueOrig(x, y - 1) ||
      !isOpaqueOrig(x, y + 1)
    );
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idxAt(x, y);
      if (orig[i + 3] <= 24) continue;

      const r = orig[i];
      const g = orig[i + 1];
      const b = orig[i + 2];

      const isBrightTealCore = g >= 210 && b >= 200 && r >= 180;
      const isVibrantTeal = g >= 175 && b >= 165 && r <= 120;
      if (isBrightTealCore || (daggerEdgeGlint && isVibrantTeal)) {
        continue;
      }

      if (stage === 2) {
        const scanBand =
          (y === 34 + ((frame * 3) % 4) ||
            y === 52 + ((frame * 5) % 4) ||
            y === 68 + ((frame * 7) % 3)) &&
          (x + frame) % 2 === 0;
        const onEdge = isEdgeOrig(x, y);
        const ditherCheck = (x + y + frame) % 3 === 0 && (x * 3 + y) % 2 === 0;

        if (onEdge && ditherCheck) {
          const col = (x + y + frame) % 4 === 0 ? p.ghostTeal : p.ghostOutline;
          d[i] = col[0];
          d[i + 1] = col[1];
          d[i + 2] = col[2];
          d[i + 3] = 255;
        } else if (scanBand) {
          const col = x % 4 === 0 ? p.ghostScan : p.ghostOutline;
          d[i] = col[0];
          d[i + 1] = col[1];
          d[i + 2] = col[2];
          d[i + 3] = 255;
        } else {
          d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        }
      } else {
        const dropScan = (y + frame * 2) % (stage === 1 ? 3 : 4) === 0;
        const dropDither = (x + y + frame) % 4 === 0;
        if (dropScan || dropDither) {
          d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        }
      }
    }
  }
}

/**
 * Applies crisp horizontal glitch-tearing & scanline flicker dropout for Hit / Glitch frames.
 */
function applyGlitchTearPass(grid: PixelGrid, tearStrength: number, scanSkip: number, frame: number): void {
  const w = grid.w;
  const h = grid.h;
  const d = grid.data;
  const orig = new Uint8ClampedArray(d);

  for (let y = 0; y < h; y++) {
    const band = Math.floor(y / 5);
    const bandHash = hash01(band, frame, 91);
    const rowShift =
      tearStrength > 0.1 && bandHash > 0.45
        ? Math.round((bandHash - 0.72) * tearStrength * 14)
        : 0;
    const skipRow = scanSkip > 0 && (y + frame * 3) % Math.max(2, Math.round(6 - scanSkip * 3)) === 0;

    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      if (skipRow) {
        d[di] = d[di + 1] = d[di + 2] = d[di + 3] = 0;
        continue;
      }
      const sx = x - rowShift;
      if (sx < 0 || sx >= w) {
        d[di] = d[di + 1] = d[di + 2] = d[di + 3] = 0;
        continue;
      }
      const si = (y * w + sx) * 4;
      d[di] = orig[si];
      d[di + 1] = orig[si + 1];
      d[di + 2] = orig[si + 2];
      d[di + 3] = orig[si + 3];
    }
  }
}

/**
 * Public utility for HexAutobattler: produces a dithered ghost version of any .exe frame
 * when Vanish stealth stays active after the passive animation completes.
 */
const exeStealthCache = new Map<string, HTMLCanvasElement>();
export function getExeVanishGhostSprite(
  sourceCanvas: HTMLCanvasElement,
  cacheKey: string,
  animTick: number
): HTMLCanvasElement {
  const key = `exe_vanish_v6_${cacheKey}_${animTick % 8}`;
  const cached = exeStealthCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w <= 0 || h <= 0) return sourceCanvas;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  const sCtx = sourceCanvas.getContext('2d');
  if (!ctx || !sCtx) return sourceCanvas;

  const img = sCtx.getImageData(0, 0, w, h);
  const grid = new PixelGrid(w, h);
  grid.data.set(img.data);
  applyOpaqueGhostDither(grid, 2, animTick % 8, animTick % 4 === 1);
  ctx.putImageData(new ImageData(grid.data, w, h), 0, 0);

  exeStealthCache.set(key, out);
  return out;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

export function drawExeDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: { hideCarryUfo?: boolean }
): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const hideCarryUfo = Boolean(options?.hideCarryUfo);
  const key = `exe_v7_${dir}_${state}_${frame}${hideCarryUfo ? '_noufo' : ''}`;
  const cached = spriteCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;

  if (info.isFlippedX || dir === 'W') {
    const sourceDir: Direction8 = dir === 'W' ? 'E' : info.baseSide;
    const baseCanvas = drawExeDirectional(sourceDir, state, frame, options);
    const mirrored = mirrorCanvasX(baseCanvas);
    spriteCache.set(key, mirrored);
    return mirrored;
  }

  const p = EXE_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;
  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgFx = new ScaledPixelGrid(W, H);
  const backCloak = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const frontCloak = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const ufoLayer = new ScaledPixelGrid(W, H);

  const CX = 16;
  const BASE_CY = 16.0;
  const GROUND_Y = 27.2;
  const facingRad = (info.degrees * Math.PI) / 180;
  const fwdVecX = Math.cos(facingRad);
  const fwdVecY = Math.sin(facingRad);

  const pose: ExePose = {
    offX: 0,
    offY: 0,
    leanX: 0,
    spinRad: 0,
    cloakSwing: 0,
    cloakWrap: 0,
    cloakBurst: 1,
    cloakWild: 0,
    cloakStream: 0,
    bladeFlash: 0,
    bladeFlashSide: 'front',
    flickerSeed: frame,
    glitchTear: 0,
    fragmentBurst: 4,
    eyeState: 'normal',
    headCrack: 0,
    shadowRx: 5.8,
    shadowAlpha: 72,
  };

  if (state === 'idle') {
    const bob = [-0.45, -0.85, -0.75, -0.25, 0.35, 0.7, 0.45, -0.1];
    const sway = [0, 0.16, 0.28, 0.14, -0.08, -0.26, -0.18, -0.04];
    pose.offY = bob[frame];
    pose.cloakSwing = sway[frame];
    pose.fragmentBurst = 4;
    pose.eyeState = frame === 4 ? 'blink' : frame === 3 ? 'dim' : 'normal';
    pose.shadowRx = 5.6 - bob[frame] * 0.45;
  } else if (state === 'attack') {
    // Main Attack (8f):
    // f0-f1: Quick vanish from origin
    // f2-f3: Snap-appear forward at enemy's hex & strike once
    // f4-f6: Backflip AWAY from the enemy along -fwdVec with aerial hop & spin
    // f7: Land cleanly back at origin
    const flipSign = base === 'N' ? 1 : -1; // -rot pitches head backward away from right/front enemy
    if (frame === 0) {
      pose.offX = -0.35 * fwdVecX;
      pose.offY = -0.2 * fwdVecY + 0.15;
      pose.cloakWrap = 0.72;
      pose.vanishStage = 1;
      pose.glideSmear = 0.7;
      pose.fragmentBurst = 6;
      pose.shadowRx = 4.2;
    } else if (frame === 1) {
      pose.offX = -0.95 * fwdVecX;
      pose.offY = -0.55 * fwdVecY - 0.15;
      pose.cloakWrap = 0.92;
      pose.vanishStage = 2;
      pose.glideSmear = 1.25;
      pose.eyeState = 'flare';
      pose.fragmentBurst = 7;
      pose.shadowRx = 2.6;
      pose.shadowAlpha = 32;
    } else if (frame === 2) {
      // Snap forward toward enemy
      pose.offX = 2.0 * fwdVecX;
      pose.offY = 1.45 * fwdVecY - 0.25;
      pose.leanX = 0.95 * fwdVecX;
      pose.cloakWrap = 0.12;
      pose.cloakBurst = 1.26;
      pose.cloakSwing = 1.3;
      pose.bladeFlash = 0.85;
      pose.vanishStage = 3;
      pose.eyeState = 'flare';
      pose.fragmentBurst = 6;
    } else if (frame === 3) {
      // Single decisive strike!
      pose.offX = 2.65 * fwdVecX;
      pose.offY = 1.9 * fwdVecY - 0.1;
      pose.leanX = 1.2 * fwdVecX;
      pose.cloakBurst = 1.36;
      pose.cloakSwing = 1.5;
      pose.bladeFlash = 1.0;
      pose.slashArcStrength = 1.0;
      pose.eyeState = 'flare';
      pose.fragmentBurst = 7;
    } else if (frame === 4) {
      // Backflip launch AWAY from enemy
      pose.offX = 0.95 * fwdVecX;
      pose.offY = 0.55 * fwdVecY - 2.0;
      pose.spinRad = flipSign * 1.08;
      pose.cloakWrap = 0.45;
      pose.cloakSwing = -0.8;
      pose.bladeFlash = 0.55;
      pose.backflipTrail = 0.85;
      pose.eyeState = 'flare';
      pose.shadowRx = 4.2;
      pose.shadowAlpha = 48;
    } else if (frame === 5) {
      // Aerial backflip apex (inverted, retreating away from enemy)
      pose.offX = -0.75 * fwdVecX;
      pose.offY = -0.55 * fwdVecY - 3.25;
      pose.spinRad = flipSign * Math.PI;
      pose.cloakWrap = 0.54;
      pose.cloakBurst = 1.12;
      pose.bladeFlash = 0.4;
      pose.backflipTrail = 1.0;
      pose.fragmentBurst = 6;
      pose.shadowRx = 3.4;
      pose.shadowAlpha = 40;
    } else if (frame === 6) {
      // Backflip descent away from enemy
      pose.offX = -1.35 * fwdVecX;
      pose.offY = -0.95 * fwdVecY - 1.5;
      pose.spinRad = flipSign * Math.PI * 1.68;
      pose.cloakWrap = 0.28;
      pose.cloakBurst = 1.2;
      pose.bladeFlash = 0.35;
      pose.backflipTrail = 0.65;
      pose.shadowRx = 4.6;
      pose.shadowAlpha = 54;
    } else {
      // Land cleanly back at origin hex
      pose.offX = 0;
      pose.offY = 0.25;
      pose.spinRad = 0;
      pose.cloakBurst = 1.14;
      pose.cloakSwing = -0.15;
      pose.landingPulse = 1.0;
      pose.shadowRx = 6.2;
    }
  } else if (state === 'super') {
    // 8-frame Portal Ambush:
    // 0..2: Clear glowing teal floor portal opens; .exe LEAPS & DIVES head-first inside (front rim occludes body!)
    // 3: Empty destination portal bursting open behind target enemy
    // 4..5: .exe rockets up out of destination portal (occluded by front portal rim) winding up cloak
    // 6: Surfaces into a WILD CLOAK FRENZY ATTACK!
    // 7: Portal shrinks closed as wild cloak settles
    const portalRimY = GROUND_Y - 1.15;
    const diveSign = base === 'N' ? -1 : 1; // positive pitches head-first forward/down into portal
    if (frame === 0) {
      // Portal opens bright & wide beneath; .exe coils/hops upward to dive
      pose.portalRx = 8.0;
      pose.portalRy = 2.85;
      pose.portalRimGlow = 0.95;
      pose.offY = -1.85;
      pose.cloakWrap = 0.35;
      pose.cloakSwing = -0.5;
      pose.shadowRx = 0;
    } else if (frame === 1) {
      // Head-first plunge diving INTO the floor portal!
      pose.portalRx = 8.4;
      pose.portalRy = 3.0;
      pose.portalRimGlow = 1.0;
      pose.portalOccludeFront = true;
      pose.spinRad = diveSign * 2.15;
      pose.offX = 0.45 * fwdVecX;
      pose.cloakWrap = 0.72;
      pose.cloakStream = 0.6;
      pose.sinkY = 4.0;
      pose.clipBelowY = portalRimY;
      pose.eyeState = 'flare';
      pose.shadowRx = 0;
    } else if (frame === 2) {
      // Cloak tail finishes diving inside glowing portal as rim snaps shut
      pose.portalRx = 5.6;
      pose.portalRy = 2.05;
      pose.portalRimGlow = 0.8;
      pose.portalOccludeFront = true;
      pose.spinRad = diveSign * 2.55;
      pose.cloakWrap = 0.92;
      pose.sinkY = 9.2;
      pose.clipBelowY = portalRimY;
      pose.eyeState = 'dim';
      pose.shadowRx = 0;
    } else if (frame === 3) {
      // Clear destination portal bursts open on empty ground behind enemy
      pose.absentBody = true;
      pose.portalRx = 8.2;
      pose.portalRy = 2.95;
      pose.portalRimGlow = 1.0;
      pose.shadowRx = 0;
    } else if (frame === 4) {
      // Surfacing rapidly out of destination portal!
      pose.portalRx = 8.5;
      pose.portalRy = 3.05;
      pose.portalRimGlow = 1.0;
      pose.portalOccludeFront = true;
      pose.cloakWrap = 0.45;
      pose.cloakBurst = 1.25;
      pose.sinkY = 4.6;
      pose.clipBelowY = portalRimY;
      pose.bladeFlash = 0.8;
      pose.eyeState = 'flare';
      pose.shadowRx = 0;
    } else if (frame === 5) {
      // Erupts upward out of portal — cloak begins whipping wildly!
      pose.portalRx = 7.6;
      pose.portalRy = 2.7;
      pose.portalRimGlow = 0.95;
      pose.portalOccludeFront = true;
      pose.offY = -1.6;
      pose.leanX = 0.6 * fwdVecX;
      pose.cloakWrap = 0;
      pose.cloakBurst = 1.5;
      pose.cloakWild = 0.85;
      pose.cloakSwing = -0.9;
      pose.bladeFlash = 0.95;
      pose.eyeState = 'flare';
      pose.fragmentBurst = 7;
      pose.shadowRx = 0;
    } else if (frame === 6) {
      // Surfaces & unleashes WILD CLOAK FRENZY ATTACK!
      pose.portalRx = 5.4;
      pose.portalRy = 1.9;
      pose.portalRimGlow = 0.72;
      pose.offX = 1.55 * fwdVecX;
      pose.offY = 1.05 * fwdVecY - 2.35;
      pose.leanX = 1.15 * fwdVecX;
      pose.cloakWrap = 0;
      pose.cloakBurst = 1.82;
      pose.cloakWild = 1.3;
      pose.cloakSwing = 1.55;
      pose.bladeFlash = 1.0;
      pose.slashArcStrength = 1.15;
      pose.eyeState = 'flare';
      pose.fragmentBurst = 9;
      pose.shadowRx = 6.4;
    } else {
      // Portal closes behind as wild cloak settles cleanly
      pose.portalRx = 2.2;
      pose.portalRy = 0.8;
      pose.portalRimGlow = 0.35;
      pose.offX = 0.65 * fwdVecX;
      pose.offY = 0.4 * fwdVecY + 0.3;
      pose.leanX = 0.55 * fwdVecX;
      pose.cloakBurst = 1.28;
      pose.cloakWild = 0.35;
      pose.cloakSwing = 0.55;
      pose.bladeFlash = 0.55;
      pose.eyeState = 'flare';
      pose.landingPulse = 0.85;
      pose.shadowRx = 6.0;
    }
  } else if (state === 'passive') {
    if (frame === 0) {
      pose.cloakWrap = 0.62;
      pose.vanishStage = 1;
    } else if (frame === 1) {
      pose.cloakWrap = 0.88;
      pose.vanishStage = 1;
      pose.bladeFlash = 0.95;
      pose.bladeFlashSide = 'edge_glint';
    } else if (frame === 2) {
      pose.cloakWrap = 0.96;
      pose.vanishStage = 1;
      pose.eyeState = 'flare';
    } else if (frame === 3 || frame === 4 || frame === 5) {
      pose.cloakWrap = 0.92;
      pose.vanishStage = 2;
      pose.eyeState = 'flare';
      pose.shadowRx = 3.2;
      pose.shadowAlpha = 34;
      if (frame === 5) {
        pose.bladeFlash = 1.0;
        pose.bladeFlashSide = 'edge_glint';
      }
    } else if (frame === 6) {
      pose.cloakWrap = 0.52;
      pose.vanishStage = 3;
      pose.eyeState = 'normal';
    } else {
      pose.cloakWrap = 0.14;
      pose.vanishStage = 0;
    }
  } else if (state === 'move') {
    // Effortless spectral levitation drift across hexes (steady altitude, billowing cloak stream)
    const glide = [-0.25, 0.14, 0.54, 0.88, 1.0, 0.78, 0.36, -0.06];
    const hoverY = [-0.68, -0.88, -1.08, -1.18, -1.12, -0.96, -0.78, -0.64];
    const stream = [0.76, 0.9, 1.06, 1.18, 1.14, 1.0, 0.86, 0.74];
    pose.offX = glide[frame] * fwdVecX;
    pose.offY = hoverY[frame] + glide[frame] * fwdVecY * 0.42;
    pose.leanX = stream[frame] * 0.82 * fwdVecX;
    pose.cloakStream = stream[frame];
    pose.glitchTear = frame === 2 || frame === 5 ? 0.48 : 0.18;
    pose.glideSmear = 0.82;
    pose.fragmentBurst = 4;
    pose.shadowRx = 4.4;
    pose.shadowAlpha = 46;
  } else if (state === 'hit') {
    pose.offX = frame <= 1 ? -1.4 : frame <= 3 ? -0.9 : frame <= 5 ? -0.35 : 0;
    pose.offY = frame <= 2 ? -0.45 : 0;
    pose.leanX = frame <= 3 ? -0.85 : -0.2;
    pose.whiteFlash = frame === 1 || frame === 2;
    pose.glitchTear = frame <= 4 ? 1.15 - frame * 0.18 : 0.2;
    pose.bodyScanSkip = frame === 3 || frame === 5 ? 0.85 : frame === 4 ? 0.35 : 0;
    pose.fragmentBurst = frame <= 5 ? 9 : 4;
    pose.cloakBurst = frame <= 2 ? 1.22 : 1.0;
    pose.eyeState = frame === 3 || frame === 5 ? 'dim' : 'flare';
  } else if (state === 'death') {
    pose.shredFactor = Math.max(0, (frame - 1) / 6);
    if (frame <= 1) {
      pose.offX = -0.6 * (frame + 1);
      pose.offY = 0.5 * (frame + 1);
      pose.glitchTear = 0.6;
      pose.eyeState = 'dim';
    } else if (frame <= 3) {
      pose.offY = 2.4 + (frame - 2) * 2.2;
      pose.headCrack = frame === 3 ? 0.45 : 0;
      pose.eyeState = frame === 2 ? 'dim' : 'off';
    } else if (frame <= 5) {
      pose.offY = 6.2 + (frame - 4) * 1.4;
      pose.headCrack = 0.85;
      pose.eyeState = 'off';
    } else {
      pose.absentBody = true;
      pose.shadowRx = 6.8;
      pose.shadowAlpha = 55;
    }
  } else if (state === 'lift') {
    const riseY = [0, -0.1, -0.3, -0.55, -0.8, -0.95, -0.9, -0.85];
    const sway = [0, 0, 0.15, -0.15, -0.35, -0.5, 0.45, 0];
    pose.offY = riseY[frame];
    pose.lookUp = frame >= 1 && frame <= 3;
    pose.dangleSway = sway[frame];
    pose.cloakSwing = sway[frame] * 0.7;
    pose.cloakWrap = frame >= 4 ? 0.28 : 0;
    pose.shadowRx = Math.max(2.6, 5.6 - Math.abs(riseY[frame]) * 0.6);
  } else if (state === 'float') {
    const botXMap = [-0.25, -1.2, -1.95, -1.25, 0.25, 1.2, 1.95, 1.25];
    const sways = [-0.7, -0.6, -0.15, 0.35, 0.7, 0.6, 0.15, -0.35];
    const bob = [-0.45, -0.75, -0.92, -0.65, -0.45, -0.75, -0.92, -0.65];
    pose.offX = botXMap[frame];
    pose.offY = bob[frame];
    pose.dangleSway = sways[frame];
    pose.cloakSwing = sways[frame] * 0.85;
    pose.cloakWrap = 0.22;
    pose.shadowRx = 3.1;
    pose.shadowAlpha = 44;
  } else if (state === 'drop') {
    if (frame <= 2) {
      const yMap = [-1.4, -0.8, -0.2];
      pose.offY = yMap[frame];
      pose.cloakBurst = frame === 2 ? 1.32 : 1.05;
      pose.eyeState = frame >= 1 ? 'flare' : 'normal';
    } else if (frame === 3) {
      pose.offY = 1.1;
      pose.cloakBurst = 1.38;
      pose.bladeFlash = 0.55;
      pose.bladeFlashSide = 'all';
    } else if (frame <= 5) {
      pose.offY = frame === 4 ? -0.7 : -0.35;
      pose.cloakBurst = 1.1;
    } else {
      pose.offY = 0;
    }
  } else if (state === 'level_up') {
    if (frame === 0) {
      pose.offY = 1.0;
      pose.cloakWrap = 0.2;
      pose.shadowRx = 6.2;
      pose.shadowAlpha = 80;
    } else if (frame === 1) {
      pose.offY = -3.2;
      pose.cloakBurst = 1.1;
      pose.glitchTear = 0.42;
      pose.levelUpGlow = 0.36;
      pose.shadowRx = 4.4;
      pose.shadowAlpha = 46;
    } else if (frame === 2) {
      pose.offY = -4.0;
      pose.cloakBurst = 1.14;
      pose.glitchTear = 0.55;
      pose.eyeState = 'flare';
      pose.rebootPanel = 1;
      pose.levelUpGlow = 0.68;
      pose.shadowRx = 4.2;
      pose.shadowAlpha = 42;
    } else if (frame === 3) {
      pose.offY = -4.3;
      pose.cloakBurst = 1.18;
      pose.bladeFlash = 0.72;
      pose.bladeFlashSide = 'all';
      pose.eyeState = 'flare';
      pose.rebootPanel = 2;
      pose.levelUpGlow = 1.0;
      pose.shadowRx = 4.0;
      pose.shadowAlpha = 40;
    } else if (frame === 4) {
      pose.offY = -3.8;
      pose.cloakBurst = 1.14;
      pose.bladeFlash = 0.55;
      pose.bladeFlashSide = 'all';
      pose.eyeState = 'flare';
      pose.rebootPanel = 3;
      pose.levelUpGlow = 0.72;
      pose.shadowRx = 4.2;
      pose.shadowAlpha = 44;
    } else if (frame === 5) {
      pose.offY = -3.2;
      pose.cloakBurst = 1.12;
      pose.eyeState = 'flare';
      pose.whiteFlash = true;
      pose.levelUpGlow = 0.85;
      pose.shadowRx = 4.5;
      pose.shadowAlpha = 48;
    } else if (frame === 6) {
      pose.offY = -1.3;
      pose.levelUpGlow = 0.3;
      pose.shadowRx = 5.1;
      pose.shadowAlpha = 58;
    } else {
      pose.offY = 0.3;
      pose.shadowRx = 5.8;
      pose.shadowAlpha = 72;
    }
  } else if (state === 'victory') {
    // .exe victory: cloak flourishes outward in a big sweep, brain fluid head lights up and settles
    if (frame === 0) {
      pose.offY = 0.55;
      pose.cloakWrap = 0.45;
      pose.cloakSwing = -0.35;
      pose.fluidGlow = 0.12;
      pose.shadowRx = 5.4;
    } else if (frame === 1) {
      pose.offY = -1.2;
      pose.cloakBurst = 1.68;
      pose.cloakWild = 0.9;
      pose.cloakSwing = -1.3;
      pose.bladeFlash = 0.65;
      pose.bladeFlashSide = 'all';
      pose.fluidGlow = 0.52;
      pose.eyeState = 'flare';
      pose.shadowRx = 6.8;
    } else if (frame === 2) {
      pose.offY = -1.85;
      pose.cloakBurst = 1.92;
      pose.cloakWild = 1.35;
      pose.cloakSwing = 0.25;
      pose.bladeFlash = 0.9;
      pose.bladeFlashSide = 'all';
      pose.fluidGlow = 0.94;
      pose.eyeState = 'flare';
      pose.shadowRx = 7.4;
    } else if (frame === 3) {
      pose.offY = -1.65;
      pose.cloakBurst = 1.86;
      pose.cloakWild = 1.2;
      pose.cloakSwing = 1.35;
      pose.bladeFlash = 0.85;
      pose.bladeFlashSide = 'all';
      pose.fluidGlow = 1.0;
      pose.eyeState = 'flare';
      pose.shadowRx = 7.2;
    } else if (frame === 4) {
      pose.offY = -1.1;
      pose.cloakBurst = 1.52;
      pose.cloakWild = 0.65;
      pose.cloakSwing = 0.75;
      pose.bladeFlash = 0.5;
      pose.bladeFlashSide = 'all';
      pose.fluidGlow = 0.78;
      pose.eyeState = 'flare';
      pose.shadowRx = 6.6;
    } else if (frame === 5) {
      pose.offY = -0.5;
      pose.cloakBurst = 1.24;
      pose.cloakWild = 0.2;
      pose.cloakSwing = -0.25;
      pose.fluidGlow = 0.45;
      pose.eyeState = 'normal';
      pose.shadowRx = 6.0;
    } else if (frame === 6) {
      pose.offY = -0.15;
      pose.cloakBurst = 1.08;
      pose.cloakSwing = 0.08;
      pose.fluidGlow = 0.2;
      pose.shadowRx = 5.7;
    } else {
      pose.offY = 0;
      pose.cloakBurst = 1.0;
      pose.fluidGlow = 0;
      pose.shadowRx = 5.6;
    }
  }

  // 1. Ground shadow
  if ((pose.shadowRx ?? 0) > 0.5) {
    shadowGrid.ellipse(
      CX + (pose.offX ?? 0) * 0.45,
      GROUND_Y,
      pose.shadowRx ?? 5.6,
      1.85,
      [8, 12, 18, pose.shadowAlpha ?? 70],
      true
    );
  }

  // 2. Floor portal back void & rising energy rays (Super frames)
  if ((pose.portalRx ?? 0) > 0.3) {
    drawFloorPortalBack(
      bgFx,
      CX,
      GROUND_Y - 1.15,
      pose.portalRx!,
      pose.portalRy ?? 2.8,
      pose.portalRimGlow ?? 0.9,
      frame
    );
  }

  const fSign = Math.cos(facingRad) >= 0 ? 1 : -1;
  const cx = CX + (pose.offX ?? 0) + (base === 'SE' ? fSign * 0.35 : 0);
  const cy = BASE_CY + (pose.offY ?? 0) + (pose.sinkY ?? 0);

  if ((pose.levelUpGlow ?? 0) > 0) {
    drawLevelUpGlow(bgFx, cx, cy, pose.levelUpGlow!, 'teal');
  }

  // 3. Death resting pile & shredded fragments
  if (state === 'death') {
    const shred = pose.shredFactor ?? 0;
    if (shred > 0.05) {
      for (let i = 0; i < 11; i++) {
        const rx = hash01(i, 1, 7) * 12 - 6;
        const fall = Math.min(1, shred * (0.75 + hash01(i, 2, 7) * 0.6));
        const px = CX + rx * (0.65 + fall * 0.65);
        const py = BASE_CY + 3.5 + fall * (GROUND_Y - BASE_CY - 4.2) - (i % 3) * 0.6;
        const size = i % 3 === 0 ? 1.35 : 0.95;
        const col =
          i % 4 === 0
            ? frame >= 6
              ? p.circuitDim
              : p.tealMid
            : i % 2 === 0
            ? p.gunMid
            : p.gunDark;
        fg.rect(px - size * 0.5, py - size * 0.5, size, size, col);
      }
    }
    if (pose.absentBody) {
      const pileY = GROUND_Y - 1.8;
      fg.rect(CX - 3.6, pileY + 0.1, 2.2, 1.4, p.gunDark);
      fg.rect(CX + 1.8, pileY - 0.1, 2.3, 1.3, p.gunMid);
      fg.line(CX - 4.6, pileY + 0.9, CX - 2.6, pileY + 1.3, p.circuitDim);
      fg.line(CX + 2.9, pileY + 0.8, CX + 4.8, pileY + 1.2, p.circuitDim);
      drawExeBrainJarHead(fg, CX - 0.4, pileY - 1.3, base, { ...pose, headCrack: 1.0, eyeState: 'off' }, frame);
    }
  }

  // 4. Main body + flowing translucent cloak + visible brain jar & rotating `.exe` black disk
  if (!pose.absentBody) {
    if ((pose.glideSmear ?? 0) > 0.1) {
      const smearX = Math.abs(fwdVecX) > 0.25 ? -Math.sign(fwdVecX) : -1;
      for (let s = 0; s < 6; s++) {
        const sy = cy - 4.5 + s * 2.2;
        const sx = cx + smearX * (2.6 + (s % 3) * 1.45 + ((frame + s) % 2) * 0.8);
        const col = s % 2 === 0 ? p.tealMid : p.gunLit;
        fg.line(sx - 1.6, sy, sx + 0.8, sy, col);
      }
    }

    const neckX = cx + (pose.leanX ?? 0) * 0.45;
    const neckY = cy - 2.3;
    const isGlitchBeat =
      (state === 'idle' && (frame === 2 || frame === 6)) ||
      (state === 'attack' && frame <= 2) ||
      (state === 'move' && (frame === 2 || frame === 4)) ||
      (state === 'super' && frame >= 4 && frame <= 6) ||
      state === 'hit' ||
      state === 'death';

    // Thin spectral cybernetic core floating inside the translucent cloak
    const bodyX = cx + (pose.leanX ?? 0) * 0.35;
    for (let dy = -2.2; dy <= 3.1; dy += 0.25) {
      const wy = cy + dy;
      if (pose.clipBelowY !== undefined && wy > pose.clipBelowY) continue;
      if (dy > 1.2 && (Math.round(dy * 4) + frame) % 2 === 1) continue;
      const halfW = dy < 0.2 ? 1.5 - Math.abs(dy + 0.6) * 0.18 : Math.max(0.45, 1.3 - dy * 0.24);
      const col = pose.whiteFlash ? p.whiteFlash : dy < 0.5 ? p.dishMid : p.gunAbyss;
      fg.line(bodyX - halfW, wy, bodyX + halfW, wy, col);
      fg.set(bodyX - halfW, wy, p.outline);
      fg.set(bodyX + halfW, wy, p.outline);
    }
    if (!pose.whiteFlash && (pose.clipBelowY === undefined || cy - 0.6 <= pose.clipBelowY)) {
      fg.set(bodyX, cy - 0.85, pose.eyeState === 'off' ? p.gunDark : p.tealBright);
      fg.set(bodyX, cy + 0.3, p.circuitMid);
    }

    drawFlowingTranslucentCloak(
      backCloak,
      frontCloak,
      neckX,
      neckY,
      base,
      facingRad,
      pose,
      frame,
      isGlitchBeat
    );

    const headX = cx + (pose.leanX ?? 0) * 0.72;
    const headY = cy - 5.55;
    drawExeBrainJarHead(fg, headX, headY, base, pose, frame);

    // Occasional loose glitch flecks during glitch beats / combat bursts
    const fragCount = isGlitchBeat ? (pose.fragmentBurst ?? 4) : 1;
    for (let k = 0; k < fragCount; k++) {
      const fxOff = (hash01(k, frame, 13) - 0.5) * (pose.glitchTear ? 14 : 11.2);
      const fyOff = -2.5 + hash01(k, frame, 29) * 12.2;
      const fxPos = cx + fxOff;
      const fyPos = cy + fyOff;
      if (pose.clipBelowY !== undefined && fyPos > pose.clipBelowY) continue;
      const col = k % 3 === 0 ? p.tealBright : k % 2 === 0 ? p.gunLit : p.circuitMid;
      fg.set(fxPos, fyPos, col);
      if (k % 2 === 0 && (pose.glitchTear ?? 0) > 0.35) {
        fg.set(fxPos + 0.55, fyPos, col);
      }
    }

    // Surprise (!) callout when lifted
    if (pose.lookUp) {
      fg.rect(headX + 3.6, headY - 4.6, 0.75, 2.0, p.surpriseGold);
      fg.set(headX + 3.95, headY - 1.9, p.surpriseGold);
    }

    // Forward crescent strike arc oriented strictly along facingRad
    if ((pose.slashArcStrength ?? 0) > 0.2) {
      const str = pose.slashArcStrength ?? 1;
      const slashDist = 3.4 * str;
      const slashCx = cx + fwdVecX * slashDist;
      const slashCy = cy - 0.3 + fwdVecY * slashDist * 0.85;
      for (let a = -1.25; a <= 1.25; a += 0.13) {
        const theta = facingRad + a;
        const px = slashCx + Math.cos(theta) * (3.6 * str);
        const py = slashCy + Math.sin(theta) * (3.6 * str);
        fx.set(px, py, Math.abs(a) < 0.55 ? p.tealWhite : p.tealBright);
        fx.set(px - fwdVecX * 0.45, py - fwdVecY * 0.45, p.tealEdge);
      }
      // Wild Super cloak whirlwind rings around .exe on frame 6
      if ((pose.cloakWild ?? 0) > 0.9) {
        for (let a = 0; a < Math.PI * 2; a += 0.22) {
          const rx = cx + Math.cos(a) * 6.8;
          const ry = cy + 0.8 + Math.sin(a) * 4.4;
          fx.blend(rx, ry, a % 0.88 < 0.44 ? [224, 255, 254, 210] : [45, 212, 191, 170]);
        }
      }
    }

    if ((pose.backflipTrail ?? 0) > 0.2) {
      const trailA0 = (pose.spinRad ?? 0) + 0.4;
      for (let t = 0; t < 12; t++) {
        const ang = trailA0 + t * 0.18;
        const px = cx + Math.sin(ang) * 5.2;
        const py = cy - Math.cos(ang) * 5.2;
        fx.set(px, py, t < 5 ? p.tealEdge : p.circuitMid);
      }
    }

    if ((pose.landingPulse ?? 0) > 0.2) {
      for (let k = -3; k <= 3; k += 1.5) {
        fx.set(CX + k * 1.4, GROUND_Y - 1.2, Math.abs(k) < 2 ? p.tealEdge : p.circuitMid);
      }
    }

    if ((pose.glitchTear ?? 0) > 0.05 || (pose.bodyScanSkip ?? 0) > 0.05) {
      applyGlitchTearPass(backCloak.grid, pose.glitchTear ?? 0, pose.bodyScanSkip ?? 0, frame);
      applyGlitchTearPass(fg.grid, pose.glitchTear ?? 0, pose.bodyScanSkip ?? 0, frame);
      applyGlitchTearPass(frontCloak.grid, pose.glitchTear ?? 0, pose.bodyScanSkip ?? 0, frame);
    }
    if ((pose.vanishStage ?? 0) > 0) {
      const edgeGlint = (pose.bladeFlashSide ?? '') === 'edge_glint' && (pose.bladeFlash ?? 0) > 0.3;
      applyOpaqueGhostDither(backCloak.grid, pose.vanishStage as 1 | 2 | 3, frame, edgeGlint);
      applyOpaqueGhostDither(fg.grid, pose.vanishStage as 1 | 2 | 3, frame, edgeGlint);
      applyOpaqueGhostDither(frontCloak.grid, pose.vanishStage as 1 | 2 | 3, frame, edgeGlint);
    }

    if (state === 'level_up') {
      if (frame === 1) {
        drawNanoChipset(fx, cx - fSign * 4.5, cy + 1.2, 0.25, 1.0);
      } else if (frame === 2) {
        drawNanoChipset(fx, cx - fSign * 1.1, cy + 2.0, 0.85, 0.88);
        fx.line(cx - fSign * 3.8, cy + 1.6, cx - fSign * 1.8, cy + 2.0, p.tealEdge);
      }
      if (pose.rebootPanel) {
        const panelX =
          pose.rebootPanel === 1
            ? neckX - 2.1 * fSign
            : pose.rebootPanel === 2
            ? neckX + 0.5 * fSign
            : neckX + 2.0 * fSign;
        const panelY =
          pose.rebootPanel === 1 ? neckY + 2.4 : pose.rebootPanel === 2 ? neckY + 5.0 : neckY + 7.5;
        fx.rect(panelX - 1.5, panelY - 0.9, 3.0, 1.8, p.tealBright);
        fx.rect(panelX - 1.1, panelY - 0.5, 2.2, 1.0, p.tealWhite);
        fx.line(panelX - 1.9, panelY, panelX + 1.9, panelY, p.tealEdge);
      }
      if (frame === 5 || frame === 6) {
        drawLevelUpSparkles(fx, cx, cy, frame, 'teal');
      }
    }
  }

  // Front lip of the floor portal drawn on FX over .exe when diving in or surfacing out!
  if ((pose.portalRx ?? 0) > 0.3 && pose.portalOccludeFront) {
    drawFloorPortalFrontLip(
      fx,
      CX,
      GROUND_Y - 1.15,
      pose.portalRx!,
      pose.portalRy ?? 2.8,
      pose.portalRimGlow ?? 0.9,
      frame
    );
  }

  // 5. LIFT / FLOAT: Domed UFO droid casts hover light & pulls .exe
  if (!hideCarryUfo && (state === 'lift' || state === 'float')) {
    if (state === 'lift') {
      const ufoYMap = [3.4, 3.7, 3.8, 3.7, 3.6, 3.55, 3.55, 3.6];
      const beamMap = [0, 0.42, 0.96, 1.0, 1.0, 1.0, 1.0, 1.0];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16,
        ufoY: ufoYMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.4,
        targetY: cy + 3.0,
        targetTopY: cy - 9.8,
        tilt: 0,
        beamStrength: beamMap[frame],
        frame,
        beamBottomRx: 5.2,
        ufoScale: frame === 0 ? 0.88 : 1.0,
      });
    } else {
      const ufoXMap = [-2.2, -2.8, -2.0, 0.7, 2.2, 2.8, 2.0, -0.7];
      const ufoTiltMap = [-0.95, -0.75, 0.15, 0.9, 0.95, 0.75, -0.15, -0.9];
      const ufoBobMap = [0.05, -0.15, -0.28, -0.08, 0.15, 0.28, 0.08, -0.05];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16 + ufoXMap[frame],
        ufoY: 3.65 + ufoBobMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.4,
        targetY: cy + 3.0,
        targetTopY: cy - 9.8,
        tilt: ufoTiltMap[frame],
        beamStrength: 1.0,
        frame,
        beamBottomRx: 5.2,
      });
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shadowGrid.toCanvas(), 0, 0);
    ctx.drawImage(bgFx.toCanvas(), 0, 0);

    const rot = pose.spinRad ?? 0;
    if (Math.abs(rot) > 0.01) {
      const pivX = fg.sx(cx);
      const pivY = fg.sy(Math.min(GROUND_Y - 2.0, cy - 1.0));
      ctx.save();
      ctx.translate(pivX, pivY);
      ctx.rotate(rot);
      ctx.drawImage(backCloak.toCanvas(), -pivX, -pivY);
      ctx.drawImage(fg.toCanvas(), -pivX, -pivY);
      ctx.drawImage(frontCloak.toCanvas(), -pivX, -pivY);
      ctx.restore();
    } else {
      ctx.drawImage(backCloak.toCanvas(), 0, 0);
      ctx.drawImage(fg.toCanvas(), 0, 0);
      ctx.drawImage(frontCloak.toCanvas(), 0, 0);
    }

    ctx.drawImage(fx.toCanvas(), 0, 0);
    ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
  }

  spriteCache.set(key, canvas);
  return canvas;
}
