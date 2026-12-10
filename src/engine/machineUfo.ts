/**
 * Shared Machines-Faction UFO Lift Droid & Tractor Hover-Light Beam
 * Classic metallic flying-saucer silhouette with translucent cyan glass dome,
 * chasing rim lights, and underside tractor emitter dish (no propeller).
 */
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';

const UFO_PAL = {
  outline: hex('#0a131a'),
  // Classic metallic silver-slate flying saucer hull
  hullDeep: hex('#1e293b'),
  hullDark: hex('#334155'),
  hullMid: hex('#475569'),
  hullLit: hex('#64748b'),
  hullBright: hex('#94a3b8'),
  hullHi: hex('#cbd5e1'),
  seamDark: hex('#0f172a'),
  // Classic translucent cyan-blue UFO glass dome
  domeBase: hex('#0e7490'),
  domeMid: hex('#06b6d4'),
  domeLit: hex('#22d3ee'),
  domeHi: hex('#a5f3fc'),
  domeSpec: hex('#ecfeff'),
  // Chasing rim lights & tractor emitter
  rimOff: hex('#134e4a'),
  rimTeal: hex('#2dd4bf'),
  rimBright: hex('#99f6e4'),
  rimGold: hex('#fde047'),
  tealCore: hex('#e0fffe'),
  tealBright: hex('#5eead4'),
  tealDeep: hex('#0f766e'),
  // Tractor beam
  beamOuter: [45, 212, 191, 46] as ColorRGBA,
  beamMid: [94, 234, 212, 64] as ColorRGBA,
  beamCore: [204, 251, 241, 88] as ColorRGBA,
  beamWash: [94, 234, 212, 50] as ColorRGBA,
};

export interface MachineUfoOptions {
  /** UFO center X in 32x32 blueprint coordinates */
  ufoX: number;
  /** UFO center Y in 32x32 blueprint coordinates */
  ufoY: number;
  /** Target unit center X (for aiming hover light beam) */
  targetX: number;
  /** Target unit lower/middle Y (where beam cone spreads over the bot) */
  targetY: number;
  /** Target unit crown Y (where rising pull rings & top light wash hit) */
  targetTopY: number;
  /** Horizontal tilt (-1..1) when UFO moves ahead first */
  tilt?: number;
  /** 0..1 intensity of hover tractor light cone */
  beamStrength: number;
  /** Animation frame index (0..7) for chasing rim lights and rising tractor rings */
  frame: number;
  /** Target width half-span at base of cone (default ~5.8 bp) */
  beamBottomRx?: number;
  /** Overall scale for UFO entering on frame 0 */
  ufoScale?: number;
}

/**
 * Draws a classic flying-saucer UFO drone with a prominent rounded glass dome,
 * chasing rim lights, and underside tractor dish.
 */
export function drawUfoDiskDroid(
  ufoLayer: ScaledPixelGrid,
  cx: number,
  cy: number,
  frame: number,
  tilt = 0,
  beamStrength = 1,
  scale = 1
): void {
  const p = UFO_PAL;
  const sc = Math.max(0.6, scale);

  // Tilt slope across saucer width
  const tiltSlope = tilt * 0.45;
  const domeCx = cx + tilt * 0.16;
  const domeCy = cy - 0.5 * sc;

  // 1. Prominent classic rounded UFO glass bubble dome on top (no propeller)
  const domeRx = 2.6 * sc;
  const domeRy = 1.85 * sc;
  const s = ufoLayer.scale;
  const dCxPx = domeCx * s;
  const dCyPx = domeCy * s;
  const dRxPx = domeRx * s;
  const dRyPx = domeRy * s;

  for (let py = Math.floor(dCyPx - dRyPx - 1); py <= Math.ceil(dCyPx + 1); py++) {
    const ny = (py - dCyPx) / dRyPx;
    if (ny < -1 || ny > 0.16) continue;
    const span = Math.sqrt(Math.max(0, 1 - ny * ny));
    const x0 = Math.ceil(dCxPx - dRxPx * span);
    const x1 = Math.floor(dCxPx + dRxPx * span);
    for (let px = x0; px <= x1; px++) {
      const nx = (px - dCxPx) / Math.max(0.5, dRxPx);
      const ndotl =
        nx * -0.48 +
        ny * -0.62 +
        Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * 0.62;
      let col: ColorRGBA;
      if (nx > -0.62 && nx < -0.14 && ny > -0.82 && ny < -0.24) {
        col = p.domeSpec; // Crisp curved glass highlight
      } else if (ndotl > 0.66) {
        col = p.domeHi;
      } else if (ndotl > 0.34) {
        col = p.domeLit;
      } else if (ndotl > 0.04) {
        col = p.domeMid;
      } else {
        col = p.domeBase;
      }
      ufoLayer.grid.set(px, py, col);
    }
  }

  // Dark metallic collar ring seating the glass dome onto the saucer deck
  ufoLayer.ellipse(domeCx, cy - 0.44 * sc, 2.8 * sc, 0.44 * sc, p.hullDeep);

  // 2. Wide classic metallic flying-saucer disc body (tapered upper bevel + dark underside bowl)
  const rx = 5.2 * sc;
  const ryTop = 0.74 * sc;
  const ryBot = 0.94 * sc;

  for (let u = -1; u <= 1; u += 0.08) {
    const px = cx + u * rx;
    const py = cy + tiltSlope * (-u);
    const arch = Math.sqrt(Math.max(0, 1 - u * u));
    const topH = arch * ryTop;
    const botH = arch * ryBot;

    ufoLayer.line(px, py - topH, px, py + 0.1, u < 0.35 ? p.hullBright : p.hullLit);
    ufoLayer.line(px, py + 0.1, px, py + botH, u > 0.3 ? p.hullDeep : p.hullDark);

    if (u > -0.78 && u < 0.42 && topH > 0.25) {
      ufoLayer.set(px, py - topH * 0.65, p.hullHi);
    }
    if (Math.abs(u) < 0.94) {
      ufoLayer.set(px, py + 0.08, p.seamDark);
    }
  }

  // Subtle underside stabilizer pods
  ufoLayer.set(cx - 2.6 * sc, cy + 0.88 * sc + tiltSlope * 0.5, p.hullDeep);
  ufoLayer.set(cx + 2.6 * sc, cy + 0.88 * sc - tiltSlope * 0.5, p.hullDeep);

  // 3. Classic rotating chase lights around the saucer equator (5 glowing ports)
  const portU = [-0.74, -0.38, 0, 0.38, 0.74];
  const chaseIdx = ((frame % portU.length) + portU.length) % portU.length;
  portU.forEach((u, idx) => {
    const px = cx + u * rx;
    const py = cy + 0.04 + tiltSlope * (-u);
    const isChasePeak = idx === chaseIdx || idx === (chaseIdx + 2) % portU.length;
    const col = isChasePeak
      ? idx % 2 === 0
        ? p.rimBright
        : p.rimGold
      : beamStrength > 0.3
      ? p.rimTeal
      : p.rimOff;
    ufoLayer.ellipse(px, py, 0.38 * sc, 0.28 * sc, col);
  });

  // 4. Central underside tractor-beam emitter dish & glowing aperture
  const emitY = cy + 0.96 * sc;
  ufoLayer.ellipse(cx, emitY - 0.08, 1.75 * sc, 0.44 * sc, p.hullDeep);
  if (beamStrength > 0.05) {
    ufoLayer.ellipse(
      cx,
      emitY + 0.12,
      1.2 * sc,
      0.38 * sc,
      beamStrength > 0.5 ? p.tealCore : p.tealBright
    );
  } else {
    ufoLayer.ellipse(cx, emitY + 0.12, 0.85 * sc, 0.28 * sc, p.tealDeep);
  }

  ufoLayer.outline(p.outline);
}

/**
 * Draws the UFO-disk lift droid AND its hover-light tractor beam onto a unit's sprite layers.
 */
export function drawMachineUfoAndBeam(
  bgFx: ScaledPixelGrid,
  lightFx: ScaledPixelGrid,
  ufoLayer: ScaledPixelGrid,
  opts: MachineUfoOptions
): void {
  const {
    ufoX,
    ufoY,
    targetX,
    targetY,
    targetTopY,
    tilt = 0,
    beamStrength,
    frame,
    beamBottomRx = 5.6,
    ufoScale = 1,
  } = opts;
  const p = UFO_PAL;

  // 1. Hover-light tractor cone from UFO emitter down onto the unit
  if (beamStrength > 0.08) {
    const startX = ufoX;
    const startY = ufoY + 1.15;
    const endX = targetX;
    const endY = targetY;
    const steps = 26;
    const alphaScale = Math.min(1, beamStrength);

    const outerCol: ColorRGBA = [
      p.beamOuter[0],
      p.beamOuter[1],
      p.beamOuter[2],
      Math.round(p.beamOuter[3] * alphaScale),
    ];
    const midCol: ColorRGBA = [
      p.beamMid[0],
      p.beamMid[1],
      p.beamMid[2],
      Math.round(p.beamMid[3] * alphaScale),
    ];
    const coreCol: ColorRGBA = [
      p.beamCore[0],
      p.beamCore[1],
      p.beamCore[2],
      Math.round(p.beamCore[3] * alphaScale),
    ];

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bx = startX + (endX - startX) * t;
      const by = startY + (endY - startY) * t;
      const rx = 1.15 + (beamBottomRx - 1.15) * t;
      const ry = 0.35 + (1.35 - 0.35) * t;

      bgFx.ellipse(bx, by, rx, ry, outerCol, true);
      if (t < 0.88) {
        bgFx.ellipse(bx, by, rx * 0.62, ry * 0.65, midCol, true);
      }
      if (t < 0.55) {
        bgFx.ellipse(bx, by, rx * 0.32, ry * 0.45, coreCol, true);
      }
    }

    // Subtle hover-light glow pool & wash cast onto the unit's upper silhouette
    const washAlpha = Math.round(52 * alphaScale);
    lightFx.ellipse(
      targetX,
      targetTopY + 1.2,
      beamBottomRx * 0.68,
      2.1,
      [p.beamWash[0], p.beamWash[1], p.beamWash[2], washAlpha],
      true
    );

    // Rising tractor-pull light rings & sparkles showing upward pull
    if (beamStrength > 0.35) {
      for (let r = 0; r < 2; r++) {
        const phase = (frame * 0.22 + r * 0.5) % 1;
        const t = 1 - phase;
        const rx = 1.2 + (beamBottomRx * 0.68 - 1.2) * t;
        const ringX = startX + (endX - startX) * (t * 0.72);
        const ringY = startY + (Math.max(startY + 1.2, targetTopY + 0.8) - startY) * t;
        const rAlpha = Math.round(Math.sin(phase * Math.PI) * 145 * alphaScale);
        if (rAlpha > 15) {
          lightFx.ring(ringX, ringY, rx, 0.65 + t * 0.45, 0.38, [153, 246, 228, rAlpha], true);
        }
      }
      const spT = 1 - ((frame * 0.28) % 1);
      const spX = startX + (endX - startX) * spT + Math.sin(frame * 1.4) * 1.1;
      const spY = startY + (targetTopY - startY) * spT;
      lightFx.set(spX, spY, [204, 251, 241, Math.round(180 * alphaScale)]);
    }
  }

  // 2. Classic domed UFO saucer on top
  drawUfoDiskDroid(ufoLayer, ufoX, ufoY, frame, tilt, beamStrength, ufoScale);
}

const standaloneUfoCache = new Map<string, HTMLCanvasElement>();

/**
 * Standalone 100x100 sprite of the classic domed UFO lift droid for live HexAutobattler dragging.
 * Saucer center sits cleanly at (16, 16) in 32x32 blueprint coordinates.
 */
export function drawStandaloneMachineUfo(
  animFrame: number,
  tiltStep: -2 | -1 | 0 | 1 | 2,
  beamOn: boolean
): HTMLCanvasElement {
  const f = ((animFrame % 5) + 5) % 5;
  const key = `ufo_v3_${f}_${tiltStep}_${beamOn ? 1 : 0}`;
  const cached = standaloneUfoCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const grid = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawUfoDiskDroid(grid, 16, 16, f, tiltStep * 0.45, beamOn ? 1 : 0.05, 1.05);
  const canvas = grid.toCanvas();
  standaloneUfoCache.set(key, canvas);
  return canvas;
}
