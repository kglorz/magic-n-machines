/**
 * Procedural 8-Directional `==>` (Plasma Laser Strider) Sprite Engine (Machines Faction · Ranger)
 * Anatomy (matched to reference):
 * - Tall spider legs: 6 long articulated arachnid legs whose knees arch HIGH UP above the low hull
 *   (especially the tall sweeping rear spider legs) and angle down to a wide ground stance
 * - Low-slung horizontal main chassis (`==>`): sleek dark slate-teal armored boat/chevron hull
 *   staying LOW near the ground, with a glowing horizontal cyan trim line, dark belly pods,
 *   and bright cyan dorsal energy fins along the top deck
 * - Elevated Turret Pylon + Landscape Plasma Rig connected inline to the Plasma Cannon Muzzle:
 *   vertical pylon rises from the hull to an armored breech drum; a horizontal (landscape)
 *   4-notch clear glass plasma rig extends forward directly into the plasma cannon muzzle & lens,
 *   with twin underside coil pods
 * Animations:
 * - IDLE (8f): Low poised spider stance, subtle breathing & leg flex, plasma bubbling low (1/4), soft lens glow
 * - MOVE / HOP (8f): Springy spider scuttle/leap arc, plasma sloshes horizontally in landscape rig
 * - ATTACK (8f): Spider legs hunker wider/lower, cannon aims, plasma surges +1 notch into muzzle, lens flares + recoil
 * - SUPER (12f Tri-Piercing Volley): Wide locked spider stance, landscape rig fills 4/4, cannon splits into 3 lenses, fires & drains
 * - PASSIVE (8f Rapid Rhythm): Steps clearly across 4 horizontal notches (f1=1/4, f3=2/4, f5=3/4, f7-8=4/4 + steam)
 * - HIT (8f): Rocks back on spider legs, plasma sloshes, rig flickers & sparks
 * - DEATH (8f): Spider legs buckle one by one, low hull drops flat, landscape glass cracks, plasma leaks, lens goes dark
 * - LIFT / FLOAT / DROP (8f): Domed UFO droid hovers overhead pulling the spider walker in its tractor beam
 */
import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import { drawLevelUpGlow, drawLevelUpSparkles, drawNanoChipset, mirrorCanvasX } from './spriteVfx';

const STRIDER_PAL = {
  outline: hex('#071117'),
  // Machines faction dark slate-teal hull armor
  hullAbyss: hex('#08171f'),
  hullDeep: hex('#0d222c'),
  hullDark: hex('#14323f'),
  hullMid: hex('#1e495a'),
  hullLit: hex('#2d677c'),
  hullHi: hex('#4a92a6'),
  hullRim: hex('#76c4d4'),
  // Darker RZR sawblade-steel bladed spider legs with integrated dark outer shading
  legNearBody: hex('#64748b'),     // RZR sawMid (main cool steel body)
  legNearShade: hex('#3f4f63'),    // Mid-dark steel inner facet
  legNearBevel: hex('#94a3b8'),    // RZR sawLit (metallic inner spine highlight)
  legNearEdgeLit: hex('#334155'),  // RZR sawDark (soft dark outer shading on lit edge)
  legNearEdgeDark: hex('#111922'), // Deep charcoal-black outer shading on shadowed edge
  legFarBody: hex('#475569'),      // Muted slate-steel for far/back legs
  legFarShade: hex('#2c3a4b'),     // Shaded far-leg inner facet
  legFarBevel: hex('#64748b'),     // RZR sawMid highlight on far legs
  legFarEdgeLit: hex('#1e293b'),   // Soft dark outer shading on far lit edge
  legFarEdgeDark: hex('#0b131b'),  // Deep navy-black outer shading on far shadowed edge
  legTip: hex('#cbd5e1'),          // Subtle steel glint at spur/foot tip
  // Solid black rail gun armor & subtle bevel edges
  railBlack: hex('#05070a'),
  railCharcoal: hex('#0d1218'),
  railEdge: hex('#263340'),
  railHi: hex('#3e5263'),
  // Copper/steel coils & pipes on landscape plasma rig
  coilDark: hex('#451a03'),
  coilMid: hex('#92400e'),
  coilLit: hex('#d97706'),
  coilHi: hex('#fbbf24'),
  pipeDark: hex('#1e293b'),
  pipeMid: hex('#475569'),
  pipeLit: hex('#94a3b8'),
  // Recessed dark glass slits
  glassBg: [10, 16, 22, 235] as ColorRGBA,
  glassRim: [32, 54, 68, 220] as ColorRGBA,
  notchMark: [71, 85, 105, 225] as ColorRGBA,
  notchLit: [224, 255, 254, 245] as ColorRGBA,
  // Glowing teal-cyan plasma, hull dorsal fins & muzzle lens
  tealDim: hex('#115e59'),
  tealDeep: hex('#0f766e'),
  tealMid: hex('#14b8a6'),
  tealBright: hex('#2dd4bf'),
  tealLight: hex('#5eead4'),
  tealCore: hex('#e0fffe'),
  whiteCore: hex('#ffffff'),
  // Sparks, steam, dust, surprise
  sparkGold: [253, 224, 71, 248] as ColorRGBA,
  sparkOrange: [249, 115, 22, 240] as ColorRGBA,
  steamHi: [236, 254, 255, 220] as ColorRGBA,
  steamMid: [165, 243, 252, 160] as ColorRGBA,
  dustLit: [203, 213, 225, 205] as ColorRGBA,
  dustMid: [100, 116, 139, 160] as ColorRGBA,
  surpriseGold: [251, 191, 36, 245] as ColorRGBA,
  whiteFlash: [255, 255, 255, 255] as ColorRGBA,
};

export interface StriderRenderOptions {
  hideCarryUfo?: boolean;
  /** Optional 1..4 combat Rapid Rhythm plasma level override */
  rapidStacks?: number;
}

interface StriderPose {
  /** Horizontal body shift along facing (recoil < 0, thrust > 0) */
  alongOffset?: number;
  /** Railgun barrel recoil slide along facing (< 0 slides barrel backward on turret mount) */
  gunRecoil?: number;
  /** Screen X/Y body shift */
  offX?: number;
  offY?: number;
  /** Base height of low-slung horizontal hull above ground (low ~ 4.6) */
  bodyHeight?: number;
  /** Pitch angle of upper plasma cannon (radians: + pitches nose up, - pitches nose down) */
  pitchRad?: number;
  /** Roll/sway tilt on spider legs */
  swayX?: number;
  /** Leg stance spread multiplier (1.0 = normal, 1.32 = wide locked Super stance) */
  stanceSpread?: number;
  /** Leg crouch/flex boost for hop/attack/landing */
  kneeBend?: number;
  /** Leg air tuck factor (0 = planted, 1 = mid-air spider leap) */
  airFactor?: number;
  /** Plasma tank fill level in notches (0..4.35, 1=low, 4=full, >4=overflowing) */
  plasmaLevel: number;
  /** Slosh tilt inside landscape glass plasma tank (-1..1) */
  sloshTilt?: number;
  /** Whether plasma is flowing forward into the muzzle */
  pipeFlow?: number;
  /** Muzzle lens glow intensity (0 = dark, 0.45 = soft idle, 1.0 = bright charge, 1.5 = peak flare!) */
  lensGlow: number;
  /** Sensor eye glow (0 = dark, 1 = active, 1.5 = alert) */
  eyeGlow?: number;
  /** Super: split cannon into 3 lens barrels (0 = closed single cannon, 0..1 = split open!) */
  splitAmount?: number;
  /** Rig flicker dim factor (hit) */
  rigFlicker?: boolean;
  /** Steam burst from rig vents (passive frame 7-8) */
  steamBurst?: number;
  /** Electrical sparks on rig/hull (hit/death) */
  hitSparks?: number;
  /** White flash hurt frame */
  whiteFlash?: boolean;
  flashColor?: ColorRGBA;
  flashMix?: number;
  /** Buckling progress for death (0..1) */
  buckleStage?: number;
  /** Glass crack & leaking plasma stage (0..1) */
  glassCrack?: number;
  /** Leg dangling sway during lift/float */
  dangling?: boolean;
  hovering?: boolean;
  legsStraight?: boolean;
  suppressMuzzleRing?: boolean;
  legDanceStep?: number;
  happyMuzzleUpFlash?: number;
  miniFireworks?: number;
  dangleSway?: number;
  lookUp?: boolean;
  shadowRx?: number;
  shadowAlpha?: number;
}

function hash01(a: number, b: number, c: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Draws a razor-sharp RZR sawblade-steel bladed spider leg (`hip -> sharp spurred knee -> scythe blade tip`)
 * directly in native 100x100 pixel coordinates with split lit/shaded facets and black outer shading.
 */
function drawSpiderLeg(
  g: ScaledPixelGrid,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  isNearSide: boolean,
  isTallRear: boolean,
  buckled = false
): void {
  const p = STRIDER_PAL;
  const sc = g.scale;
  const bodyCol = isNearSide ? p.legNearBody : p.legFarBody;
  const shadeCol = isNearSide ? p.legNearShade : p.legFarShade;
  const bevelCol = isNearSide ? p.legNearBevel : p.legFarBevel;

  // Render onto an isolated native buffer so every individual leg gets crisp black outer shading
  // even when crossing adjacent legs.
  const legBuf = new ScaledPixelGrid(g.grid.w, g.grid.h);

  const hx = hipX * sc;
  const hy = hipY * sc;
  const kx = kneeX * sc;
  const ky = kneeY * sc;
  const fx = footX * sc;
  const fy = footY * sc;

  const fillTri = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    col: ColorRGBA
  ) => {
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(legBuf.grid.w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(legBuf.grid.h - 1, Math.ceil(Math.max(ay, by, cy)));
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 0.01) return;
    const sgn = area > 0 ? 1 : -1;
    for (let py = minY; py <= maxY; py++) {
      const pyc = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const pxc = px + 0.5;
        const e0 = ((bx - ax) * (pyc - ay) - (by - ay) * (pxc - ax)) * sgn;
        const e1 = ((cx - bx) * (pyc - by) - (cy - by) * (pxc - bx)) * sgn;
        const e2 = ((ax - cx) * (pyc - cy) - (ay - cy) * (pxc - cx)) * sgn;
        if (e0 >= -0.35 && e1 >= -0.35 && e2 >= -0.35) {
          legBuf.grid.set(px, py, col);
        }
      }
    }
  };

  const drawNativeLine = (x0: number, y0: number, x1: number, y1: number, col: ColorRGBA) => {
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
      legBuf.grid.set(ix0, iy0, col);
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
  };

  // Outward/upward bisector at the knee to form a sharp swept-back blade spur
  const midHFx = (hx + fx) * 0.5;
  const midHFy = (hy + fy) * 0.5;
  const bisDx = kx - midHFx;
  const bisDy = ky - midHFy - (buckled ? 0 : 1.4);
  const bisLen = Math.hypot(bisDx, bisDy) || 1;
  const ux = bisDx / bisLen;
  const uy = bisDy / bisLen;

  const spurLen = buckled ? 2.2 : isTallRear ? 5.2 : 3.9;
  const innerThick = isTallRear ? 4.8 : 3.6;
  const spurX = kx + ux * spurLen;
  const spurY = ky + uy * spurLen;
  const inX = kx - ux * innerThick;
  const inY = ky - uy * innerThick;

  // 1. Sawblade-steel femur blade (hip -> sharp knee spur & broad shaded inner shoulder)
  const fdx = kx - hx;
  const fdy = ky - hy;
  const fLen = Math.hypot(fdx, fdy) || 1;
  const fpx = -fdy / fLen;
  const fpy = fdx / fLen;
  const hipHalf = isTallRear ? 2.1 : 1.65;
  const hipAx = hx + fpx * hipHalf;
  const hipAy = hy + fpy * hipHalf;
  const hipBx = hx - fpx * hipHalf;
  const hipBy = hy - fpy * hipHalf;
  fillTri(hipAx, hipAy, hipBx, hipBy, inX, inY, shadeCol);
  fillTri(hipAx, hipAy, hipBx, hipBy, spurX, spurY, bodyCol);
  fillTri(hipAx, hipAy, spurX, spurY, inX, inY, shadeCol);
  fillTri(hipBx, hipBy, spurX, spurY, inX, inY, bodyCol);
  // Keep upper/outer femur face bright steel toward knee spur
  const upperHipX = hipAy < hipBy ? hipAx : hipBx;
  const upperHipY = hipAy < hipBy ? hipAy : hipBy;
  fillTri(hx, hy, upperHipX, upperHipY, spurX, spurY, bodyCol);
  drawNativeLine(upperHipX, upperHipY, spurX, spurY, bevelCol);

  // 2. Sawblade-steel scythe tibia blade (lit outer curve + shaded inner belly + sharp tip)
  const tdx = fx - spurX;
  const tdy = fy - spurY;
  const tLen = Math.hypot(tdx, tdy) || 1;
  let outX = -tdy / tLen;
  let outY = tdx / tLen;
  // Orient outward normal away from inner knee shoulder so blade edge bows cleanly outward
  if (outX * (spurX - inX) + outY * (spurY - inY) < 0) {
    outX = -outX;
    outY = -outY;
  }
  const bow = buckled ? 0.9 : isTallRear ? 3.2 : 2.3;
  const midOutX = spurX + tdx * 0.38 + outX * bow;
  const midOutY = spurY + tdy * 0.38 + outY * bow;
  const innerSwell = buckled ? 0.3 : isTallRear ? 1.15 : 0.85;
  const midInX = inX + (fx - inX) * 0.42 - outX * innerSwell;
  const midInY = inY + (fy - inY) * 0.42 - outY * innerSwell;
  const spineMidX = (midOutX + midInX) * 0.5;
  const spineMidY = (midOutY + midInY) * 0.5;

  // Shaded inner bevel half (RZR sawMid on near legs, sawDark on far legs)
  fillTri(kx, ky, inX, inY, midInX, midInY, shadeCol);
  fillTri(kx, ky, midInX, midInY, spineMidX, spineMidY, shadeCol);
  fillTri(spineMidX, spineMidY, midInX, midInY, fx, fy, shadeCol);

  // Lit outer blade half (RZR sawLit on near legs, sawMid on far legs)
  fillTri(spurX, spurY, kx, ky, midOutX, midOutY, bodyCol);
  fillTri(midOutX, midOutY, kx, ky, spineMidX, spineMidY, bodyCol);
  fillTri(midOutX, midOutY, spineMidX, spineMidY, fx, fy, bodyCol);

  // Crisp 1px bright sawblade razor bevel tucked slightly inside the outer spine
  drawNativeLine(spurX - outX * 0.7, spurY - outY * 0.7, midOutX - outX * 0.9, midOutY - outY * 0.9, bevelCol);
  drawNativeLine(midOutX - outX * 0.9, midOutY - outY * 0.9, fx, fy, bevelCol);

  // Integrated directional dark outer shading along the perimeter pixels of the blade
  // (no bloated full-black sticker outline — blends naturally with E-403, RZR, and Z4P).
  const w = legBuf.grid.w;
  const h = legBuf.grid.h;
  const src = legBuf.grid.data;
  const alphaSnap = new Uint8Array(w * h);
  for (let pIdx = 0; pIdx < w * h; pIdx++) {
    alphaSnap[pIdx] = src[pIdx * 4 + 3];
  }
  const edgeLitCol = isNearSide ? p.legNearEdgeLit : p.legFarEdgeLit;
  const edgeDarkCol = isNearSide ? p.legNearEdgeDark : p.legFarEdgeDark;

  const isFilled = (px: number, py: number) =>
    px >= 0 && px < w && py >= 0 && py < h && alphaSnap[py * w + px] > 0;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (alphaSnap[py * w + px] === 0) continue;
      // Count empty 4-neighbors to detect outer boundary pixels & outward normal
      let ox = 0;
      let oy = 0;
      let emptyCount = 0;
      if (!isFilled(px - 1, py)) { ox -= 1; emptyCount++; }
      if (!isFilled(px + 1, py)) { ox += 1; emptyCount++; }
      if (!isFilled(px, py - 1)) { oy -= 1; emptyCount++; }
      if (!isFilled(px, py + 1)) { oy += 1; emptyCount++; }
      if (emptyCount === 0) continue;

      // Preserve razor-thin 1px tip steel readability (don't crush isolated tip pixels to pure dark)
      const distFoot = Math.hypot(px - fx, py - fy);
      const distSpur = Math.hypot(px - spurX, py - spurY);
      if (emptyCount >= 3 && (distFoot < 2.2 || distSpur < 2.2)) {
        const col = distSpur < 1.6 && isNearSide && !buckled ? p.legTip : edgeLitCol;
        legBuf.grid.set(px, py, col);
        continue;
      }

      // Key light comes from upper-left (-0.45, -0.82) matching the rest of the faction
      const lightDot = ox * -0.45 + oy * -0.82;
      const shadeEdge = lightDot > 0.35 ? edgeLitCol : edgeDarkCol;
      legBuf.grid.set(px, py, shadeEdge);
    }
  }

  if (!buckled && isNearSide) {
    // Tiny subtle metallic pinpoint just inside the sharp knee spur
    legBuf.grid.set(Math.round(spurX - ux * 0.8), Math.round(spurY - uy * 0.8), p.legTip);
  }

  // Composite shaded leg buffer onto target grid
  const dst = g.grid.data;
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] > 0) {
      dst[i] = src[i];
      dst[i + 1] = src[i + 1];
      dst[i + 2] = src[i + 2];
      dst[i + 3] = src[i + 3];
    }
  }
}

/**
 * Draws:
 * 1. Low-slung horizontal armored chassis (`==>`) with cyan dorsal energy fins, flank stripe & belly pods
 * 2. Vertical turret pylon + swivel breech hub
 * 3. Landscape (horizontal) 4-notch clear glass plasma rig connected directly inline into the
 *    plasma cannon muzzle & glowing lens (+ twin underside pods, and 3-barrel split in Super!)
 */
function drawStriderChassisAndCannon(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bx: number,
  by: number,
  dirRad: number,
  pose: StriderPose,
  frame: number
): void {
  const p = STRIDER_PAL;
  const ux = Math.cos(dirRad);
  const uy = Math.sin(dirRad);
  const rx = -uy;
  const ry = ux;

  // Low-slung main chassis projection helper
  const hullX = (along: number, side: number): number => bx + ux * along + rx * side;
  const hullY = (along: number, side: number, up: number): number =>
    by + uy * along * 0.48 + ry * side * 0.48 - up;

  // 1. LOW-SLUNG HORIZONTAL MAIN CHASSIS (`==>`)
  const hullMin = -5.6;
  const hullMax = 5.6;
  const hullSteps = 26;
  for (let i = 0; i <= hullSteps; i++) {
    const t = i / hullSteps;
    const a = hullMin + (hullMax - hullMin) * t;
    // Sleek boat/chevron hull profile: pointed stern -> wide flat-topped armored midsection -> pointed prow
    let wScale = 1.0;
    let hScale = 1.0;
    if (t < 0.22) {
      const st = t / 0.22;
      wScale = 0.28 + st * 0.72;
      hScale = 0.35 + st * 0.65;
    } else if (t < 0.74) {
      wScale = 1.0 + Math.sin(((t - 0.22) / 0.52) * Math.PI) * 0.16;
      hScale = 1.0 + Math.sin(((t - 0.22) / 0.52) * Math.PI) * 0.12;
    } else {
      const nt = (t - 0.74) / 0.26;
      wScale = 1.0 - nt * 0.74;
      hScale = 1.0 - nt * 0.66;
    }

    const hw = 1.95 * wScale;
    const hh = 1.25 * hScale;
    const cx = hullX(a, 0);
    const cy = hullY(a, 0, 0);
    const scrRx = Math.max(0.45, Math.abs(rx) * hw + Math.abs(ux) * 0.45);
    const scrRy = Math.max(0.42, hh + Math.abs(ry) * hw * 0.36);

    const armorCol =
      t > 0.72 ? p.hullMid : i % 6 === 0 ? p.hullDeep : p.hullDark;
    fg.ellipse(cx, cy, scrRx, scrRy, armorCol);

    // Subtle upper deck bevel ridge
    if (t > 0.16 && t < 0.86) {
      fg.set(cx, cy - scrRy * 0.72, p.hullLit);
    }

    // Crisp glowing horizontal teal-cyan flank stripe along the lower-mid hull
    if (t > 0.12 && t < 0.88) {
      const stripeCol = (pose.pipeFlow ?? 0) > 0.7 ? p.tealLight : p.tealMid;
      fg.set(hullX(a, hw * 0.72), hullY(a, hw * 0.72, -0.18), stripeCol);
      fg.set(hullX(a, -hw * 0.72), hullY(a, -hw * 0.72, -0.18), p.tealDeep);
    }
  }

  // Metallic silver/steel micro-nodes at the nose tip and tail tip of the low hull
  fg.set(hullX(hullMax + 0.15, 0), hullY(hullMax + 0.15, 0, 0.1), p.pipeLit);
  fg.set(hullX(hullMin - 0.15, 0), hullY(hullMin - 0.15, 0, 0.1), p.pipeLit);

  // Dark underside armored hip pods below the main belly (matching the reference underside segments)
  for (const podAlong of [-2.4, 0.4, 2.8]) {
    fg.ellipse(hullX(podAlong, 0), hullY(podAlong, 0, -1.15), 1.05, 0.65, p.hullAbyss);
    fg.set(hullX(podAlong, 0.4), hullY(podAlong, 0.4, -1.0), p.hullMid);
  }

  // Glowing cyan dorsal energy fins / cooling spikes along the top deck of the low hull
  const finAlongs = [-3.9, -2.6, -1.3, 1.5, 2.8, 4.1];
  for (let fIdx = 0; fIdx < finAlongs.length; fIdx++) {
    const fa = finAlongs[fIdx];
    const fBaseX = hullX(fa, 0);
    const fBaseY = hullY(fa, 0, 1.15);
    const fH = fIdx === 0 || fIdx === 5 ? 0.65 : 0.95;
    const finGlow = pose.lensGlow <= 0.05 ? p.tealDim : pose.plasmaLevel >= 3.5 ? p.tealCore : p.tealBright;
    fg.line(fBaseX, fBaseY, fBaseX, fBaseY - fH, finGlow);
    if (pose.lensGlow > 0.05) {
      fg.set(fBaseX, fBaseY - fH, p.tealLight);
    }
  }

  // 2. BLACK VERTICAL TURRET PYLON + HYDRAULIC SLIDE MOUNT
  const turretAlong = -0.35;
  const cannonUp = 6.25;
  const pylonBotX = hullX(turretAlong, 0);
  const pylonBotY = hullY(turretAlong, 0, 0.9);
  const pylonTopX = hullX(turretAlong, 0);
  const pylonTopY = hullY(turretAlong, 0, cannonUp);

  // Solid black vertical support strut rising from the low hull to the railgun cradle
  const pThick = 0.72;
  fg.rect(pylonTopX - pThick, pylonTopY - 0.3, pThick * 2, pylonBotY - pylonTopY + 0.3, p.railBlack);
  fg.line(pylonTopX + pThick * 0.45, pylonTopY + 0.3, pylonBotX + pThick * 0.45, pylonBotY - 0.3, p.railEdge);
  const collarY = (pylonTopY + pylonBotY) * 0.52;
  fg.rect(pylonTopX - 1.05, collarY - 0.32, 2.1, 0.64, p.railCharcoal);
  fg.rect(pylonTopX - 1.15, pylonBotY - 0.65, 2.3, 0.45, p.railBlack);

  // Small recoil cradle saddle atop the pylon (stays anchored while gun pitches & slides on recoil!)
  const gunRecoil = pose.gunRecoil ?? 0;
  const pitchRad = pose.pitchRad ?? 0;
  const pitchCos = Math.cos(pitchRad);
  const pitchSin = Math.sin(pitchRad);

  fg.ellipse(pylonTopX, pylonTopY + 0.25, 1.35, 0.95, p.railBlack);
  if (gunRecoil < -0.25) {
    // Exposed steel hydraulic recoil piston peeking forward along the pitched barrel axis
    const pLen = 1.2 + Math.abs(gunRecoil) * 0.5;
    const pAlong = pLen * pitchCos;
    const pUp = pLen * pitchSin;
    fg.line(
      pylonTopX,
      pylonTopY,
      pylonTopX + ux * pAlong,
      pylonTopY + uy * pAlong * 0.48 - pUp,
      p.pipeLit
    );
  }

  // 3. SIMPLER BLACK RAIL GUN (reference silhouette + 4 bottom slanted plasma slits + recoil + upward pitch!)
  const split = pose.splitAmount ?? 0;

  const drawRailGun = (
    sideCenter: number,
    barrelYaw: number,
    isWing: boolean,
    lensIntensity: number
  ) => {
    const bux = Math.cos(dirRad + barrelYaw);
    const buy = Math.sin(dirRad + barrelYaw);
    const brx = -buy;
    const bry = bux;

    // Apply barrel recoil backward along the pitched barrel axis, then rotate by pitchRad around turret pivot
    const recOffset = gunRecoil;
    const cX = (a: number, s: number, upOffset = 0) => {
      const aPitched = (a + recOffset) * pitchCos - upOffset * pitchSin;
      return pylonTopX + rx * sideCenter + bux * aPitched + brx * s;
    };
    const cY = (a: number, s: number, upOffset: number) => {
      const aPitched = (a + recOffset) * pitchCos - upOffset * pitchSin;
      const upPitched = (a + recOffset) * pitchSin + upOffset * pitchCos;
      return (
        pylonTopY +
        ry * sideCenter * 0.48 +
        buy * aPitched * 0.48 +
        bry * s * 0.48 -
        upPitched
      );
    };

    const rearA = isWing ? -0.8 : -1.5;
    const midA = isWing ? 1.5 : 1.9;
    const slitStartA = isWing ? 1.6 : 1.95;
    const slitEndA = isWing ? 4.7 : 5.75;
    const muzzleA = isWing ? 5.2 : 6.45;

    // A. Rear black receiver & stock body (clean dark silhouette)
    const rearSteps = 10;
    for (let i = 0; i <= rearSteps; i++) {
      const t = i / rearSteps;
      const a = rearA + (midA - rearA) * t;
      const rx0 = cX(a, 0, 0.05);
      const ry0 = cY(a, 0, 0.05);
      fg.ellipse(rx0, ry0, 0.56, isWing ? 0.66 : 0.88, p.railBlack);
      if (t > 0.15 && t < 0.9) {
        fg.set(cX(a, 0, 0.7), cY(a, 0, 0.7), p.railEdge);
      }
      // Subtle cyan micro-circuit accent along rear receiver flank (like reference)
      if (!isWing && t > 0.2 && t < 0.88) {
        fg.set(cX(a, 0, 0.12), cY(a, 0, 0.12), pose.lensGlow > 0.05 ? p.tealDeep : p.railCharcoal);
      }
    }

    // B. Clean top black cylindrical scope with glowing cyan front lens (reference top scope)
    if (!isWing) {
      for (let i = 0; i <= 7; i++) {
        const a = -0.35 + (1.65 - -0.35) * (i / 7);
        const sx = cX(a, 0, 1.48);
        const sy = cY(a, 0, 1.48);
        fg.ellipse(sx, sy, 0.54, 0.62, p.railBlack);
        fg.set(cX(a, 0, 1.93), cY(a, 0, 1.93), p.railEdge);
      }
      // Glowing cyan circular front scope lens
      const scX = cX(1.8, 0, 1.48);
      const scY = cY(1.8, 0, 1.48);
      fg.ellipse(scX, scY, 0.5, 0.48, pose.lensGlow > 0.05 ? p.tealBright : p.tealDim);
      if (pose.lensGlow > 0.05) {
        fg.set(scX, scY, p.tealLight);
      }
    }

    // C. Long flat-topped black UPPER RAIL SHROUD + thin glowing cyan accent strip
    const topSteps = 18;
    for (let i = 0; i <= topSteps; i++) {
      const t = i / topSteps;
      const a = midA - 0.2 + (muzzleA - midA + 0.2) * t;
      const topUp = isWing ? 0.58 : 0.78;
      const tx = cX(a, 0, topUp);
      const ty = cY(a, 0, topUp);
      fg.ellipse(tx, ty, 0.52, isWing ? 0.36 : 0.48, p.railBlack);
      // Clean steel bevel on very top edge
      const bevelUp = topUp + (isWing ? 0.28 : 0.38);
      fg.set(cX(a, 0, bevelUp), cY(a, 0, bevelUp), t > 0.7 ? p.railHi : p.railEdge);
      // Thin crisp cyan rail line running along the upper shroud (matching reference top rail)
      if (t > 0.14 && t < 0.86) {
        const railLineUp = isWing ? 0.45 : 0.62;
        fg.set(cX(a, 0, railLineUp), cY(a, 0, railLineUp), pose.lensGlow > 0.05 ? p.tealBright : p.tealDim);
      }
    }

    // D. Solid black angled lower fin body housing the 4 slanted bottom plasma slits
    const lowSteps = 15;
    for (let i = 0; i <= lowSteps; i++) {
      const t = i / lowSteps;
      const a = slitStartA + (slitEndA - slitStartA) * t;
      const lowUp = isWing ? -0.25 : -0.36;
      const lx = cX(a, 0, lowUp);
      const ly = cY(a, 0, lowUp);
      fg.ellipse(lx, ly, 0.56, isWing ? 0.52 : 0.68, p.railBlack);
      const lowEdgeUp = lowUp - (isWing ? 0.38 : 0.52);
      fg.set(cX(a, 0, lowEdgeUp), cY(a, 0, lowEdgeUp), p.railCharcoal);
    }

    // E. FOUR SLANTED BOTTOM PLASMA SLITS (modeled directly on the 3 bottom slits in the reference!)
    // Each slit lights up sequentially as passive stacks / plasmaLevel rises (1 -> 2 -> 3 -> 4)
    const fillRaw =
      pose.rigFlicker && frame % 2 === 1 ? Math.max(0.4, pose.plasmaLevel * 0.45) : pose.plasmaLevel;
    const fillClamped = Math.max(0, Math.min(4.35, fillRaw));
    const slosh = pose.sloshTilt ?? 0;
    const glassCrack = pose.glassCrack ?? 0;
    const sc = fg.scale;

    const p0x = cX(slitStartA, 0, 0);
    const p0y = cY(slitStartA, 0, 0);
    const slitBotUp = isWing ? -0.78 : -1.04;
    const slitTopUp = isWing ? 0.18 : 0.28;
    const slitSpanBp = slitEndA - slitStartA;

    if (Math.abs(bux) < 0.1) {
      // Dead-on N/S vertical silhouette: draw 4 crisp glowing notches directly in gun-local space
      for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
        const slotA = slitStartA + (isWing ? 0.45 : 0.52) + slotIdx * (isWing ? 0.74 : 0.92);
        const slitFill = Math.max(0, Math.min(1, fillClamped - slotIdx + slosh * 0.08));
        const sx = cX(slotA, 0, (slitBotUp + slitTopUp) * 0.5);
        const sy = cY(slotA, 0, (slitBotUp + slitTopUp) * 0.5);
        if (slitFill > 0.08) {
          fg.ellipse(sx, sy, isWing ? 0.24 : 0.3, 0.24, slitFill >= 0.9 ? p.tealLight : p.tealBright);
        } else {
          fg.ellipse(sx, sy, isWing ? 0.22 : 0.28, 0.2, p.glassBg);
        }
      }
    } else {
      const c00x = cX(slitStartA - 0.3, 0, slitBotUp);
      const c00y = cY(slitStartA - 0.3, 0, slitBotUp);
      const c10x = cX(slitEndA + 0.3, 0, slitBotUp);
      const c10y = cY(slitEndA + 0.3, 0, slitBotUp);
      const c01x = cX(slitStartA - 0.3, 0, slitTopUp);
      const c01y = cY(slitStartA - 0.3, 0, slitTopUp);
      const c11x = cX(slitEndA + 0.3, 0, slitTopUp);
      const c11y = cY(slitEndA + 0.3, 0, slitTopUp);

      const boxPad = 0.45;
      const pxMin = Math.max(0, Math.floor((Math.min(c00x, c10x, c01x, c11x) - boxPad) * sc));
      const pxMax = Math.min(fg.grid.w - 1, Math.ceil((Math.max(c00x, c10x, c01x, c11x) + boxPad) * sc));
      const pyMin = Math.max(0, Math.floor((Math.min(c00y, c10y, c01y, c11y) - boxPad) * sc));
      const pyMax = Math.min(fg.grid.h - 1, Math.ceil((Math.max(c00y, c10y, c01y, c11y) + boxPad) * sc));

      for (let py = pyMin; py <= pyMax; py++) {
        const byPx = (py + 0.5) / sc;
        for (let px = pxMin; px <= pxMax; px++) {
          const bxPx = (px + 0.5) / sc;
          const dx = bxPx - p0x;
          const dy = byPx - p0y;
          // Exact inverse of gun-plane pitch + directional projection
          const aPitched = dx / bux;
          const upPitched = buy * aPitched * 0.48 - dy;
          const alongBp = aPitched * pitchCos + upPitched * pitchSin;
          const upLocal = -aPitched * pitchSin + upPitched * pitchCos;
          if (alongBp < -0.25 || alongBp > slitSpanBp + 0.25 || upLocal < slitBotUp || upLocal > slitTopUp) {
            continue;
          }

          // 4 angled bottom-vent slits leaning forward toward the upper rail (`/`), like the 3 bottom slits in reference!
          let hitSlot = -1;
          const upNorm = (upLocal - slitBotUp) / (slitTopUp - slitBotUp); // 0 = bottom edge .. 1 = upper rail lip
          for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
            const slotCenter = (isWing ? 0.45 : 0.52) + slotIdx * (isWing ? 0.74 : 0.92);
            // Angled forward-upward slant matching reference bottom vents
            const slantShift = (1 - upNorm) * (isWing ? 0.36 : 0.48);
            const localA = alongBp - slotCenter - slantShift;
            const halfSlitW = isWing ? 0.17 : 0.22;
            if (Math.abs(localA) <= halfSlitW) {
              hitSlot = slotIdx;
              break;
            }
          }

          if (hitSlot < 0) continue;

          // Light up sequentially with passive stacks (1 -> 2 -> 3 -> 4)
          const slitFill = Math.max(0, Math.min(1, fillClamped - hitSlot + slosh * 0.08));

          if (slitFill > 0.08 && upNorm <= slitFill) {
            const hotBoost = fillClamped >= 3.85 ? 1 : 0;
            const isTip = upNorm > slitFill - 0.22;
            const bubble =
              hash01(Math.floor(px / 2) + frame, Math.floor(py / 2), 37 + hitSlot) >
              (hotBoost ? 0.72 : 0.86);
            let col: ColorRGBA;
            if (bubble || (isTip && (hotBoost || slitFill > 0.88))) {
              col = p.whiteCore;
            } else if (slitFill >= 0.92 || upNorm > slitFill - 0.45) {
              col = hotBoost ? p.tealCore : p.tealLight;
            } else {
              col = p.tealBright;
            }
            fg.grid.set(px, py, col);
          } else {
            // Dark unlit slit when passive stacks haven't reached this slot yet
            fg.grid.set(px, py, p.glassBg);
          }

          if (glassCrack > 0.2 && Math.abs(upNorm - 0.5) < 0.14) {
            fg.grid.set(px, py, p.outline);
          }
        }
      }
    }

    // F. Open notched railgun MUZZLE CORE between upper rail nose & lower step!
    const lensX = cX(muzzleA - 0.45, 0, 0.08);
    const lensY = cY(muzzleA - 0.45, 0, 0.08);
    const lensFwdX = cX(muzzleA - 0.25, 0, 0.08);
    const lensFwdY = cY(muzzleA - 0.25, 0, 0.08);
    const lensRx = Math.max(0.62, (isWing ? 0.68 : 0.92) * (0.72 + Math.abs(buy) * 0.28));
    const lensRy = isWing ? 0.52 : 0.68;

    if (lensIntensity <= 0.04) {
      fg.ellipse(lensX, lensY, lensRx, lensRy, p.tealDim);
    } else {
      const outerCol = lensIntensity >= 0.85 ? p.tealBright : p.tealDeep;
      const midCol = lensIntensity >= 0.7 ? p.tealLight : p.tealMid;
      fg.ellipse(lensX, lensY, lensRx, lensRy, outerCol);
      fg.ellipse((lensX + lensFwdX) * 0.5, (lensY + lensFwdY) * 0.5, lensRx * 0.65, lensRy * 0.65, midCol);
      if (lensIntensity >= 0.55) {
        fg.ellipse(
          lensFwdX,
          lensFwdY,
          lensRx * 0.38,
          lensRy * 0.38,
          lensIntensity >= 1.1 ? p.whiteCore : p.tealCore
        );
      }
      if (lensIntensity >= 1.05 && !pose.suppressMuzzleRing) {
        const ringR = (isWing ? 1.55 : 2.15) * Math.min(1.4, lensIntensity);
        fx.ring(lensX, lensY, ringR, ringR * 0.82, 0.45, [94, 234, 212, 200], true);
        fx.ellipse(
          lensFwdX,
          lensFwdY,
          lensRx * 0.82,
          lensRy * 0.82,
          [224, 255, 254, 225],
          true
        );
        const sp = isWing ? 1.6 : 2.2;
        fx.line(lensX - brx * sp, lensY - bry * sp * 0.7, lensX + brx * sp, lensY + bry * sp * 0.7, [255, 255, 255, 225]);
      } else if (lensIntensity >= 1.05 && pose.suppressMuzzleRing) {
        fx.ellipse(lensFwdX, lensFwdY, lensRx * 0.95, lensRy * 0.95, [224, 255, 254, 235], true);
        fx.line(lensFwdX - 2.4, lensFwdY, lensFwdX + 2.4, lensFwdY, [255, 255, 255, 240]);
        fx.line(lensFwdX, lensFwdY - 2.4, lensFwdX, lensFwdY + 2.4, [255, 255, 255, 240]);
      }
      if ((pose.happyMuzzleUpFlash ?? 0) > 0.2 && !isWing) {
        const lenUp = 4.6 * (pose.happyMuzzleUpFlash ?? 1);
        fx.line(lensFwdX, lensFwdY, lensFwdX + brx * 0.4, lensFwdY - lenUp, p.tealCore);
        fx.line(lensFwdX, lensFwdY, lensFwdX + brx * 0.25, lensFwdY - lenUp * 0.72, p.whiteCore);
      }
    }

    // Overflowing plasma flare + steaming rail vents (Passive frames 7-8 / 4 stacks full)
    if (!isWing && fillClamped > 4.02) {
      const ventX = cX(slitEndA, 0, 0.95);
      const ventY = cY(slitEndA, 0, 0.95);
      fx.ellipse(ventX, ventY, 1.35, 0.72, [94, 234, 212, 190], true);
      fx.set(ventX, ventY - 0.25, p.whiteCore);
    }
    if (!isWing && (pose.steamBurst ?? 0) > 0.15) {
      const st = pose.steamBurst ?? 1;
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const ventA = sIdx < 2 ? slitStartA + 0.5 : slitEndA - 0.4;
        const sideSign = sIdx % 2 === 0 ? -1 : 1;
        const sx = cX(ventA, sideSign * 0.55, 1.15) + sideSign * ((frame + sIdx) % 3) * 0.45;
        const sy = cY(ventA, sideSign * 0.55, 1.15) - ((frame + sIdx * 2) % 4) * 0.75;
        fx.ellipse(sx, sy, 0.8 * st, 0.55 * st, sIdx % 2 === 0 ? p.steamHi : p.steamMid, true);
      }
    }
  };

  // Split side railguns during Super
  if (split > 0.06) {
    const sideOffset = split * 2.25;
    const fanYaw = split * 0.17;
    for (const sgn of [-1, 1]) {
      drawRailGun(sgn * sideOffset, sgn * fanYaw, true, pose.lensGlow);
    }
  }

  // Primary cantilevered railgun
  drawRailGun(0, 0, false, pose.lensGlow);

  // Electrical hit / malfunction sparks on rig & hull
  if ((pose.hitSparks ?? 0) > 0.1) {
    const count = Math.round(pose.hitSparks ?? 4);
    for (let k = 0; k < count; k++) {
      const a = hash01(k, frame, 41) * Math.PI * 2;
      const r = 2.0 + hash01(k, frame, 53) * 3.6;
      fx.set(
        pylonTopX + ux * 2.4 + Math.cos(a) * r,
        pylonTopY + Math.sin(a) * r * 0.65,
        k % 2 === 0 ? p.sparkGold : p.sparkOrange
      );
    }
  }
}

const spriteCache = new Map<string, HTMLCanvasElement>();

export function drawStriderDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: StriderRenderOptions
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const hideCarryUfo = options?.hideCarryUfo ?? false;
  const rapidStacks = options?.rapidStacks ?? 0;

  const key = `strider_v11_${dir}_${state}_${frame}${hideCarryUfo ? '_noufo' : ''}${
    rapidStacks > 0 ? `_r${rapidStacks}` : ''
  }`;
  const cached = spriteCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = STRIDER_PAL;

  const shadowGrid = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const bgFx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const backLegs = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const fg = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const frontLegs = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const lightFx = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  const ufoLayer = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);

  const GROUND_Y = 27.3;
  const CX = 16;
  const baseDirRad = (DIRECTION_MAP[base].degrees * Math.PI) / 180;
  const fwdX = Math.cos(baseDirRad);
  const fwdY = Math.sin(baseDirRad);
  const stackPlasma = rapidStacks > 0 ? Math.min(4.2, rapidStacks) : 1.0;

  let levelUpGlow = 0;

  const pose: StriderPose = {
    bodyHeight: 4.5, // Low-slung main body close to the ground!
    plasmaLevel: stackPlasma,
    lensGlow: 0.45,
    eyeGlow: 1.0,
    stanceSpread: 1.0,
    kneeBend: 0,
    airFactor: 0,
    shadowRx: 7.4,
    shadowAlpha: 76,
  };

  if (state === 'idle') {
    const theta = (frame / 8) * Math.PI * 2;
    pose.offY = Math.sin(theta) * 0.3;
    pose.swayX = Math.cos(theta) * 0.25;
    pose.plasmaLevel = stackPlasma + Math.sin(theta * 2) * 0.08;
    pose.lensGlow = 0.44 + Math.sin(theta) * 0.12;
    pose.eyeGlow = frame === 4 ? 0.55 : 1.0;
  } else if (state === 'move') {
    // Springy spider scuttle / leap stride: crouch low -> push off -> arc -> land cushioned -> recover
    if (frame === 0) {
      pose.bodyHeight = 3.6;
      pose.kneeBend = 1.05;
      pose.alongOffset = -0.5;
      pose.sloshTilt = -0.35;
      pose.pitchRad = -0.05;
    } else if (frame === 1) {
      pose.bodyHeight = 5.4;
      pose.offY = -0.7;
      pose.kneeBend = 0.25;
      pose.alongOffset = 0.5;
      pose.airFactor = 0.35;
      pose.sloshTilt = -0.65;
      pose.pitchRad = 0.12;
    } else if (frame === 2) {
      pose.bodyHeight = 6.9;
      pose.offY = -2.1;
      pose.alongOffset = 1.0;
      pose.airFactor = 0.85;
      pose.sloshTilt = -0.4;
      pose.pitchRad = 0.1;
      pose.shadowRx = 5.4;
      pose.shadowAlpha = 48;
    } else if (frame === 3) {
      pose.bodyHeight = 7.3;
      pose.offY = -2.6;
      pose.alongOffset = 1.2;
      pose.airFactor = 1.0;
      pose.sloshTilt = 0.25;
      pose.pitchRad = 0.03;
      pose.shadowRx = 4.6;
      pose.shadowAlpha = 40;
    } else if (frame === 4) {
      pose.bodyHeight = 6.3;
      pose.offY = -1.6;
      pose.alongOffset = 0.9;
      pose.airFactor = 0.72;
      pose.sloshTilt = 0.72;
      pose.pitchRad = -0.08;
      pose.shadowRx = 5.6;
      pose.shadowAlpha = 52;
    } else if (frame === 5) {
      pose.bodyHeight = 3.5;
      pose.kneeBend = 1.15;
      pose.alongOffset = 0.35;
      pose.sloshTilt = 0.85;
      pose.pitchRad = -0.06;
      pose.shadowRx = 8.2;
      pose.shadowAlpha = 88;
    } else if (frame === 6) {
      pose.bodyHeight = 4.2;
      pose.kneeBend = 0.35;
      pose.sloshTilt = -0.35;
      pose.pitchRad = 0.02;
    } else {
      pose.bodyHeight = 4.5;
      pose.sloshTilt = 0.12;
    }
  } else if (state === 'attack') {
    // Spider legs brace low & wide, railgun aims, shoots (f4) with sharp barrel recoil kick & recovery!
    if (frame === 0) {
      pose.bodyHeight = 4.1;
      pose.kneeBend = 0.45;
      pose.stanceSpread = 1.1;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma, 1.25));
      pose.lensGlow = 0.55;
    } else if (frame === 1) {
      pose.bodyHeight = 3.7;
      pose.kneeBend = 0.85;
      pose.stanceSpread = 1.18;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma + 0.5, 1.75));
      pose.pipeFlow = 0.45;
      pose.lensGlow = 0.78;
    } else if (frame === 2) {
      pose.bodyHeight = 3.5;
      pose.kneeBend = 0.95;
      pose.stanceSpread = 1.22;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma + 0.95, 2.05));
      pose.pipeFlow = 0.85;
      pose.lensGlow = 1.05;
    } else if (frame === 3) {
      pose.bodyHeight = 3.5;
      pose.kneeBend = 0.95;
      pose.stanceSpread = 1.22;
      pose.gunRecoil = 0.25;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma + 1.0, 2.1));
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.25;
    } else if (frame === 4) {
      // SHOT RELEASE: Crisp railgun recoil kick & start of upward lean!
      pose.bodyHeight = 3.6;
      pose.kneeBend = 0.9;
      pose.stanceSpread = 1.22;
      pose.alongOffset = -0.95;
      pose.gunRecoil = -2.35;
      pose.pitchRad = 0.24;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma, 1.65));
      pose.sloshTilt = -0.55;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.5;
    } else if (frame === 5) {
      // AFTER SHOOTING: Railgun leans noticeably upward from kick before settling back!
      pose.bodyHeight = 3.8;
      pose.kneeBend = 0.72;
      pose.stanceSpread = 1.18;
      pose.alongOffset = -0.55;
      pose.gunRecoil = -1.65;
      pose.pitchRad = 0.44;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma, 1.35));
      pose.sloshTilt = 0.35;
      pose.pipeFlow = 0.5;
      pose.lensGlow = 1.2;
    } else if (frame === 6) {
      pose.bodyHeight = 4.2;
      pose.kneeBend = 0.35;
      pose.stanceSpread = 1.08;
      pose.alongOffset = -0.15;
      pose.gunRecoil = -0.65;
      pose.pitchRad = 0.2;
      pose.plasmaLevel = Math.min(4.25, Math.max(stackPlasma, 1.1));
      pose.lensGlow = 0.72;
    } else {
      pose.bodyHeight = 4.5;
      pose.gunRecoil = 0;
      pose.pitchRad = 0;
      pose.plasmaLevel = stackPlasma;
      pose.lensGlow = 0.5;
    }
  } else if (state === 'super') {
    // 12f Tri-Piercing Volley: wide spider lock -> slits fill 4/4 -> 3 split railguns -> heavy recoil & steep upward lean!
    if (frame <= 1) {
      pose.bodyHeight = frame === 0 ? 4.0 : 3.5;
      pose.kneeBend = frame === 0 ? 0.55 : 0.95;
      pose.stanceSpread = frame === 0 ? 1.15 : 1.3;
      pose.plasmaLevel = frame === 0 ? 1.8 : 2.9;
      pose.splitAmount = frame === 0 ? 0.15 : 0.45;
      pose.pipeFlow = 0.5;
      pose.lensGlow = 0.7;
    } else if (frame <= 4) {
      pose.bodyHeight = 3.4;
      pose.kneeBend = 1.05;
      pose.stanceSpread = 1.34;
      pose.plasmaLevel = frame === 2 ? 3.85 : 4.25;
      pose.splitAmount = frame === 2 ? 0.82 : 1.0;
      pose.pipeFlow = 0.95;
      pose.lensGlow = 0.88 + (frame - 2) * 0.22;
      pose.eyeGlow = 1.45;
    } else if (frame === 5) {
      pose.bodyHeight = 3.4;
      pose.kneeBend = 1.05;
      pose.stanceSpread = 1.34;
      pose.gunRecoil = 0.3;
      pose.plasmaLevel = 4.3;
      pose.splitAmount = 1.0;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.28;
      pose.eyeGlow = 1.5;
    } else if (frame >= 6 && frame <= 8) {
      // SUPER CAST FIRE & AFTERMATH: Heavy recoil followed by VERY upward barrel lean!
      const rec = frame === 6 ? -1.15 : frame === 7 ? -0.75 : -0.35;
      const gunRec = frame === 6 ? -2.75 : frame === 7 ? -2.15 : -1.35;
      const pitchByFrame = frame === 6 ? 0.38 : frame === 7 ? 0.78 : 0.68;
      pose.bodyHeight = 3.5;
      pose.kneeBend = 1.0;
      pose.stanceSpread = 1.34;
      pose.alongOffset = rec;
      pose.gunRecoil = gunRec;
      pose.pitchRad = pitchByFrame;
      pose.plasmaLevel = frame === 6 ? 3.1 : frame === 7 ? 2.1 : 1.35;
      pose.sloshTilt = frame === 6 ? -0.65 : 0.38;
      pose.splitAmount = 1.0;
      pose.pipeFlow = 1.0;
      pose.lensGlow = frame === 6 ? 1.55 : frame === 7 ? 1.45 : 1.15;
    } else {
      // Frames 9..11: Ease smoothly back down from steep upward lean to horizontal position
      const closeT = (frame - 9) / 2;
      pose.bodyHeight = 3.7 + closeT * 0.8;
      pose.kneeBend = 0.8 - closeT * 0.8;
      pose.stanceSpread = 1.28 - closeT * 0.28;
      pose.gunRecoil = frame === 9 ? -0.65 : frame === 10 ? -0.15 : 0;
      pose.pitchRad = frame === 9 ? 0.42 : frame === 10 ? 0.16 : 0;
      pose.plasmaLevel = 1.05;
      pose.splitAmount = Math.max(0, 0.72 - closeT * 0.72);
      pose.lensGlow = 0.78 - closeT * 0.32;
    }
  } else if (state === 'passive') {
    // Rapid Rhythm: stepped fill across 4 horizontal notches (1, 2, 3, 4 full + steam)
    const fillByFrame = [1.0, 1.48, 2.0, 2.55, 3.05, 3.65, 4.35, 4.18];
    const lensByFrame = [0.5, 0.62, 0.75, 0.88, 1.02, 1.16, 1.45, 1.35];
    pose.plasmaLevel = fillByFrame[frame];
    pose.lensGlow = lensByFrame[frame];
    pose.pipeFlow = Math.min(1, 0.25 + frame * 0.12);
    pose.bodyHeight = 4.4 - (frame >= 6 ? 0.4 : 0);
    pose.kneeBend = frame >= 6 ? 0.3 : 0.08;
    pose.steamBurst = frame === 6 ? 1.15 : frame === 7 ? 0.92 : frame === 5 ? 0.45 : 0;
    pose.eyeGlow = frame >= 5 ? 1.4 : 1.0;
  } else if (state === 'hit') {
    const rock = frame <= 1 ? -1.35 : frame <= 3 ? -0.9 : frame <= 5 ? -0.4 : 0;
    pose.alongOffset = rock * 0.8;
    pose.swayX = rock * 0.4;
    pose.pitchRad = frame <= 3 ? 0.2 : 0.06;
    pose.bodyHeight = frame <= 2 ? 4.0 : 4.4;
    pose.kneeBend = frame <= 3 ? 0.45 : 0.12;
    pose.whiteFlash = frame === 1 || frame === 2;
    pose.sloshTilt = frame <= 2 ? -0.9 : frame <= 4 ? 0.85 : -0.4;
    pose.rigFlicker = frame >= 1 && frame <= 5;
    pose.hitSparks = frame <= 5 ? 6 : 2;
    pose.lensGlow = frame === 2 || frame === 4 ? 0.15 : 0.5;
  } else if (state === 'death') {
    // Spider legs buckle -> low hull drops flat -> landscape glass cracks -> plasma leaks -> dark lens
    if (frame <= 1) {
      pose.buckleStage = frame === 0 ? 0.22 : 0.52;
      pose.bodyHeight = frame === 0 ? 3.5 : 2.6;
      pose.kneeBend = frame === 0 ? 1.0 : 1.5;
      pose.pitchRad = frame === 0 ? 0.1 : -0.22;
      pose.sloshTilt = frame === 0 ? -0.75 : 0.85;
      pose.rigFlicker = true;
      pose.hitSparks = 5;
      pose.lensGlow = frame === 0 ? 0.4 : 0.2;
      pose.eyeGlow = 0.5;
    } else if (frame <= 3) {
      pose.buckleStage = frame === 2 ? 0.85 : 1.0;
      pose.bodyHeight = frame === 2 ? 1.9 : 1.5;
      pose.pitchRad = -0.14;
      pose.glassCrack = frame === 2 ? 0.45 : 0.9;
      pose.plasmaLevel = frame === 2 ? 0.95 : 0.6;
      pose.hitSparks = 3;
      pose.lensGlow = 0.08;
      pose.eyeGlow = 0;
      pose.shadowRx = 8.4;
    } else {
      pose.buckleStage = 1.0;
      pose.bodyHeight = 1.4;
      pose.pitchRad = -0.1;
      pose.glassCrack = 1.0;
      pose.plasmaLevel = Math.max(0, 0.42 - (frame - 4) * 0.15);
      pose.lensGlow = 0;
      pose.eyeGlow = 0;
      pose.shadowRx = 8.6;
      pose.shadowAlpha = 58;
    }
  } else if (state === 'lift') {
    const liftMap = [0, 0.2, 1.2, 2.5, 3.8, 4.8, 4.6, 4.4];
    const swayMap = [0, 0, -0.25, 0.35, -0.6, 0.65, -0.45, 0];
    pose.bodyHeight = 4.5 + liftMap[frame];
    pose.lookUp = frame >= 1 && frame <= 3;
    pose.dangling = frame >= 2;
    pose.dangleSway = swayMap[frame];
    pose.sloshTilt = swayMap[frame] * 0.45;
    pose.shadowRx = Math.max(3.6, 7.4 - liftMap[frame] * 0.7);
    pose.shadowAlpha = Math.max(36, 76 - liftMap[frame] * 8);
  } else if (state === 'float') {
    const sways = [-0.85, -0.7, -0.2, 0.45, 0.85, 0.7, 0.2, -0.45];
    const bobs = [0, -0.45, -0.65, -0.3, 0.2, 0.55, 0.35, -0.1];
    pose.bodyHeight = 9.0 - bobs[frame];
    pose.swayX = sways[frame] * 0.95;
    pose.dangling = true;
    pose.dangleSway = sways[frame];
    pose.sloshTilt = sways[frame] * 0.65;
    pose.shadowRx = 3.8;
    pose.shadowAlpha = 40;
  } else if (state === 'drop') {
    const hMap = [9.2, 7.8, 5.8, 3.2, 4.0, 4.6, 4.5, 4.5];
    pose.bodyHeight = hMap[frame];
    pose.dangling = frame <= 2;
    pose.kneeBend = frame === 3 ? 1.45 : frame === 4 ? 0.65 : 0.1;
    pose.stanceSpread = frame === 3 ? 1.26 : frame <= 2 ? 1.12 : 1.0;
    pose.sloshTilt = frame === 3 ? 0.9 : frame === 4 ? -0.55 : 0;
    pose.shadowRx = frame === 3 ? 8.2 : 7.0;
  } else if (state === 'level_up') {
    pose.suppressMuzzleRing = true;
    if (frame === 0) {
      pose.bodyHeight = 3.5;
      pose.kneeBend = 1.0;
      pose.stanceSpread = 1.08;
      pose.plasmaLevel = 1.0;
      pose.lensGlow = 0.45;
      pose.shadowRx = 8.0;
      pose.shadowAlpha = 86;
    } else if (frame === 1) {
      pose.bodyHeight = 8.4;
      pose.hovering = true;
      pose.plasmaLevel = 1.35;
      pose.lensGlow = 0.68;
      levelUpGlow = 0.36;
      pose.shadowRx = 5.4;
      pose.shadowAlpha = 54;
    } else if (frame === 2) {
      pose.bodyHeight = 9.8;
      pose.hovering = true;
      pose.plasmaLevel = 2.85;
      pose.pipeFlow = 0.85;
      pose.lensGlow = 0.95;
      levelUpGlow = 0.68;
      pose.shadowRx = 4.8;
      pose.shadowAlpha = 46;
    } else if (frame === 3) {
      pose.bodyHeight = 10.6;
      pose.hovering = true;
      pose.legsStraight = true;
      pose.plasmaLevel = 4.35;
      pose.pipeFlow = 1.0;
      pose.lensGlow = 1.45;
      pose.eyeGlow = 1.5;
      levelUpGlow = 1.0;
      pose.shadowRx = 4.5;
      pose.shadowAlpha = 42;
    } else if (frame === 4) {
      pose.bodyHeight = 10.1;
      pose.hovering = true;
      pose.legsStraight = true;
      pose.plasmaLevel = 4.15;
      pose.pipeFlow = 0.9;
      pose.lensGlow = 1.18;
      pose.eyeGlow = 1.35;
      levelUpGlow = 0.72;
      pose.shadowRx = 4.7;
      pose.shadowAlpha = 46;
    } else if (frame === 5) {
      pose.bodyHeight = 9.0;
      pose.hovering = true;
      pose.plasmaLevel = 3.6;
      pose.lensGlow = 1.0;
      pose.whiteFlash = true;
      pose.flashColor = [224, 255, 252, 255];
      pose.flashMix = 0.82;
      levelUpGlow = 0.85;
      pose.shadowRx = 5.2;
      pose.shadowAlpha = 52;
    } else if (frame === 6) {
      pose.bodyHeight = 6.5;
      pose.hovering = true;
      pose.plasmaLevel = 1.8;
      pose.lensGlow = 0.7;
      levelUpGlow = 0.3;
      pose.shadowRx = 6.2;
      pose.shadowAlpha = 64;
    } else {
      pose.bodyHeight = 4.3;
      pose.kneeBend = 0.2;
      pose.plasmaLevel = 1.1;
      pose.lensGlow = 0.5;
      pose.shadowRx = 7.4;
      pose.shadowAlpha = 76;
    }
  } else if (state === 'victory') {
    // ==> victory: stands tall on long legs, one short happy lens flash upward, plasma rig very small fireworks, small leg dance
    pose.suppressMuzzleRing = true;
    pose.stanceSpread = 0.88;
    if (frame === 0) {
      pose.bodyHeight = 6.3;
      pose.pitchRad = 0.36;
      pose.plasmaLevel = 2.4;
      pose.lensGlow = 0.75;
      pose.eyeGlow = 1.2;
      pose.shadowRx = 6.9;
    } else if (frame === 1) {
      pose.bodyHeight = 6.8;
      pose.pitchRad = 0.72;
      pose.plasmaLevel = 3.2;
      pose.lensGlow = 1.35;
      pose.happyMuzzleUpFlash = 1.0;
      pose.legDanceStep = 1;
      pose.eyeGlow = 1.5;
      pose.shadowRx = 6.7;
    } else if (frame === 2) {
      pose.bodyHeight = 6.7;
      pose.pitchRad = 0.56;
      pose.gunRecoil = -0.45;
      pose.plasmaLevel = 3.9;
      pose.lensGlow = 0.95;
      pose.happyMuzzleUpFlash = 0.45;
      pose.legDanceStep = 2;
      pose.eyeGlow = 1.4;
    } else if (frame === 3) {
      pose.bodyHeight = 6.8;
      pose.pitchRad = 0.28;
      pose.plasmaLevel = 4.2;
      pose.lensGlow = 0.85;
      pose.miniFireworks = 1;
      pose.legDanceStep = 3;
      pose.eyeGlow = 1.5;
    } else if (frame === 4) {
      pose.bodyHeight = 6.45;
      pose.pitchRad = 0.16;
      pose.plasmaLevel = 3.1;
      pose.lensGlow = 0.75;
      pose.miniFireworks = 2;
      pose.legDanceStep = 4;
      pose.eyeGlow = 1.4;
    } else if (frame === 5) {
      pose.bodyHeight = 6.8;
      pose.pitchRad = 0.12;
      pose.plasmaLevel = 2.0;
      pose.lensGlow = 0.65;
      pose.miniFireworks = 3;
      pose.legDanceStep = 5;
      pose.eyeGlow = 1.3;
    } else if (frame === 6) {
      pose.bodyHeight = 6.55;
      pose.pitchRad = 0.08;
      pose.plasmaLevel = 1.4;
      pose.lensGlow = 0.55;
      pose.legDanceStep = 6;
      pose.eyeGlow = 1.2;
    } else {
      pose.bodyHeight = 6.35;
      pose.pitchRad = 0.04;
      pose.plasmaLevel = 1.2;
      pose.lensGlow = 0.5;
      pose.legDanceStep = 7;
      pose.eyeGlow = 1.15;
    }
  }

  const bodyX = CX + (pose.offX ?? 0) + (pose.swayX ?? 0) + fwdX * (pose.alongOffset ?? 0);
  const bodyY = GROUND_Y - (pose.bodyHeight ?? 4.5) + (pose.offY ?? 0) + fwdY * (pose.alongOffset ?? 0) * 0.48;

  // 1. Ground shadow
  shadowGrid.ellipse(
    CX + (pose.swayX ?? 0) * 0.4,
    GROUND_Y,
    pose.shadowRx ?? 7.4,
    2.1,
    [10, 14, 22, pose.shadowAlpha ?? 76],
    true
  );

  // Landing / Move ground dust puffs
  if ((state === 'move' && frame === 5) || (state === 'drop' && frame === 3)) {
    for (const d of [-1, 1]) {
      bgFx.ellipse(CX + d * 4.6, GROUND_Y - 0.5, 1.5, 0.75, p.dustMid, true);
      bgFx.ellipse(CX + d * 3.1, GROUND_Y - 0.9, 0.9, 0.5, p.dustLit, true);
    }
  }

  // Leaking plasma puddle during Death frames 3..7
  if (state === 'death' && frame >= 3) {
    const leakAlpha = Math.max(0.18, 1 - (frame - 3) * 0.2);
    const pAlpha = Math.round(190 * leakAlpha);
    bgFx.ellipse(CX + 0.8, GROUND_Y - 0.6, 4.2 + (frame - 3) * 0.45, 1.25, [20, 184, 166, pAlpha], true);
    if (frame <= 5) {
      bgFx.ellipse(CX + 0.6, GROUND_Y - 0.7, 2.2, 0.7, [94, 234, 212, Math.round(215 * leakAlpha)], true);
    }
  }

  // LEVEL UP VFX: Radial teal glow + nano chipset sliding into plasma rig + plasma light burst + sparkles
  if (state === 'level_up') {
    if (levelUpGlow > 0) {
      drawLevelUpGlow(bgFx, bodyX, bodyY - 2.2, levelUpGlow, 'teal');
    }
    const rigX = bodyX + fwdX * 2.2;
    const rigY = bodyY - 6.0 + fwdY * 1.1;
    if (frame === 1) {
      drawNanoChipset(lightFx, rigX - fwdX * 2.0, rigY - 4.4, 0.25, 1.0);
    } else if (frame === 2) {
      drawNanoChipset(lightFx, rigX, rigY, 0.85, 0.85);
      lightFx.line(rigX - fwdX * 1.8, rigY - 1.4, rigX, rigY, p.tealLight);
    } else if (frame === 3) {
      // Plasma fills up and bursts with teal-white light (star-cross burst, no rings)
      lightFx.ellipse(rigX, rigY, 2.5, 1.5, [94, 234, 212, 195], true);
      lightFx.ellipse(rigX, rigY, 1.3, 0.9, [224, 255, 252, 235], true);
      lightFx.line(rigX - 4.2, rigY, rigX + 4.2, rigY, p.tealCore);
      lightFx.line(rigX, rigY - 3.6, rigX, rigY + 3.6, p.tealCore);
      lightFx.line(rigX - 2.6, rigY - 2.2, rigX + 2.6, rigY + 2.2, p.tealLight);
      lightFx.line(rigX - 2.6, rigY + 2.2, rigX + 2.6, rigY - 2.2, p.tealLight);
    }
    if (frame === 5 || frame === 6) {
      drawLevelUpSparkles(lightFx, bodyX, bodyY - 2.4, frame, 'teal');
    }
  }

  if (state === 'victory' && pose.miniFireworks) {
    // Very small fireworks popping directly out of/above the plasma rig tank
    const rigX = bodyX + fwdX * 1.4;
    const rigY = bodyY - 5.2 + fwdY * 0.7;
    const step = pose.miniFireworks;
    const r = step === 1 ? 1.3 : step === 2 ? 2.3 : 2.9;
    const sparks: Array<[number, number, ColorRGBA]> = [
      [-r * 0.7, -r * 0.9, [254, 240, 138, 250]],
      [r * 0.75, -r * 0.85, [34, 211, 238, 250]],
      [0, -r * 1.15, [255, 255, 255, 250]],
      [-r * 0.95, -r * 0.25, [251, 113, 133, 240]],
      [r * 0.95, -r * 0.25, [253, 224, 71, 245]],
    ];
    for (const [sx, sy, col] of sparks) {
      lightFx.set(rigX + sx, rigY + sy, col);
      if (step === 1) {
        lightFx.set(rigX, rigY - 0.5, p.whiteCore);
      }
    }
  }

  // 2. Compute 6 long SPIDER legs (tall high-arching rear spider pair + mid pair + front pair)
  const spread = pose.stanceSpread ?? 1.0;
  const rx = -fwdY;
  const ry = fwdX;
  const buckle = pose.buckleStage ?? 0;
  const air = pose.airFactor ?? 0;
  const kb = pose.kneeBend ?? 0;

  interface SpiderLegSpec {
    alongHip: number;
    sideHip: number;
    alongKnee: number;
    sideKnee: number;
    kneeLift: number; // height of spider knee apex ABOVE bodyY!
    alongFoot: number;
    sideFoot: number;
    stridePhase: number;
    buckleThreshold: number;
    isTallRear: boolean;
  }

  const legSpecs: SpiderLegSpec[] = [
    // Rear pair: Tall sweeping black spider blade legs arching high and reaching far behind
    { alongHip: -1.6, sideHip: -1.25, alongKnee: -4.4, sideKnee: -3.1, kneeLift: 9.6, alongFoot: -8.6, sideFoot: -4.6, stridePhase: 0, buckleThreshold: 0.48, isTallRear: true },
    { alongHip: -1.6, sideHip: 1.25, alongKnee: -4.4, sideKnee: 3.1, kneeLift: 9.6, alongFoot: -8.6, sideFoot: 4.6, stridePhase: 1, buckleThreshold: 0.72, isTallRear: true },
    // Mid pair: Extended wide black spider blade legs reaching far out from the flanks
    { alongHip: 0.3, sideHip: -1.45, alongKnee: -0.4, sideKnee: -4.8, kneeLift: 4.1, alongFoot: -0.8, sideFoot: -7.6, stridePhase: 1, buckleThreshold: 0.2, isTallRear: false },
    { alongHip: 0.3, sideHip: 1.45, alongKnee: -0.4, sideKnee: 4.8, kneeLift: 4.1, alongFoot: -0.8, sideFoot: 7.6, stridePhase: 0, buckleThreshold: 0.56, isTallRear: false },
    // Front pair: Extended forward black blade legs reaching far ahead of the prow
    { alongHip: 3.0, sideHip: -1.15, alongKnee: 5.8, sideKnee: -3.1, kneeLift: 2.3, alongFoot: 8.6, sideFoot: -4.2, stridePhase: 0, buckleThreshold: 0.16, isTallRear: false },
    { alongHip: 3.0, sideHip: 1.15, alongKnee: 5.8, sideKnee: 3.1, kneeLift: 2.3, alongFoot: 8.6, sideFoot: 4.2, stridePhase: 1, buckleThreshold: 0.36, isTallRear: false },
  ];

  const computedLegs = legSpecs.map((spec, idx) => {
    const hipX = bodyX + fwdX * spec.alongHip + rx * spec.sideHip;
    const hipY = bodyY + 0.45 + (fwdY * spec.alongHip + ry * spec.sideHip) * 0.45;

    let footAlong = spec.alongFoot * spread;
    let footSide = spec.sideFoot * spread;
    let footLift = 0;

    if (air > 0.05) {
      const swing = (spec.stridePhase === 0 ? 1 : -1) * (frame <= 3 ? 1.35 : -1.15) * air;
      footAlong += swing;
      footLift = air * (2.2 + (idx % 2) * 0.65);
    }
    if (pose.dangling) {
      footSide *= 0.7;
      footAlong *= 0.78;
      footLift = Math.max(0, (pose.bodyHeight ?? 4.5) - 5.2) * 0.75;
    } else if (pose.hovering) {
      if (pose.legsStraight) {
        footAlong = spec.alongFoot * 1.15;
        footSide = spec.sideFoot * 1.22;
        footLift = Math.max(0, (pose.bodyHeight ?? 4.5) - 6.8) * 0.85;
      } else {
        footSide *= 0.85;
        footLift = Math.max(0, (pose.bodyHeight ?? 4.5) - 4.5) * 0.82;
      }
    } else if (pose.legDanceStep !== undefined) {
      const danceGroup = (spec.stridePhase ^ (pose.legDanceStep % 2)) === 0;
      if (danceGroup) {
        footLift = 1.45;
        footSide += Math.sign(spec.sideFoot) * 0.55;
      }
    }

    const swayFootX = pose.dangling ? (pose.dangleSway ?? 0) * (1.2 + (idx % 2) * 0.4) : 0;
    const isLegBuckled = buckle >= spec.buckleThreshold;

    const footX = Math.max(
      0.8,
      Math.min(
        31.2,
        CX +
          (pose.dangling ? (pose.swayX ?? 0) * 0.8 : 0) +
          swayFootX +
          fwdX * footAlong +
          rx * footSide
      )
    );
    const footY = Math.min(
      31.2,
      GROUND_Y - footLift + (fwdY * footAlong + ry * footSide) * 0.34
    );

    // Spider blade knee apex arches high and wide outside the body (or stretches straight during level_up!)
    const outwardSide = Math.sign(spec.sideFoot);
    const kneeSpread = spec.isTallRear ? 1 + (spread - 1) * 0.42 : 1 + (spread - 1) * 0.62;
    const dangleKneeDrop = pose.dangling ? (spec.isTallRear ? 4.2 : 2.2) : 0;
    let kneeX =
      bodyX +
      fwdX * spec.alongKnee +
      rx * (spec.sideKnee * kneeSpread + outwardSide * kb * 0.65);
    let kneeY =
      bodyY -
      spec.kneeLift +
      dangleKneeDrop -
      (spec.isTallRear ? -kb * 0.45 : kb * 0.35) +
      (fwdY * spec.alongKnee + ry * spec.sideKnee) * 0.32;

    if (pose.legsStraight) {
      kneeX = hipX + (footX - hipX) * 0.46 + rx * outwardSide * 0.35;
      kneeY = hipY + (footY - hipY) * 0.46 - 0.3;
    } else if (isLegBuckled) {
      kneeX = hipX + rx * outwardSide * 3.8;
      kneeY = GROUND_Y - 1.2;
    }

    const depthY = (fwdY * spec.alongFoot + ry * spec.sideFoot) * 0.44;
    return {
      hipX,
      hipY,
      kneeX,
      kneeY,
      footX,
      footY,
      depthY,
      isLegBuckled,
      isTallRear: spec.isTallRear,
    };
  });

  // Back spider legs drawn BEHIND the low chassis & cannon
  for (const leg of computedLegs) {
    if (leg.depthY < 0.15) {
      drawSpiderLeg(
        backLegs,
        leg.hipX,
        leg.hipY,
        leg.kneeX,
        leg.kneeY,
        leg.footX,
        leg.footY,
        false,
        leg.isTallRear,
        leg.isLegBuckled
      );
    }
  }

  // 3. Draw low-slung chassis, dorsal fins, pylon, and landscape plasma rig connected to cannon muzzle
  drawStriderChassisAndCannon(fg, lightFx, bodyX, bodyY, baseDirRad, pose, frame);
  if (pose.whiteFlash) {
    const fCol = pose.flashColor ?? p.whiteFlash;
    const fMix = pose.flashMix ?? 0.9;
    backLegs.applyFlash(fCol, fMix);
    fg.applyFlash(fCol, fMix);
  }
  fg.outline(p.outline);

  // Front spider legs drawn IN FRONT of the low hull
  for (const leg of computedLegs) {
    if (leg.depthY >= 0.15) {
      drawSpiderLeg(
        frontLegs,
        leg.hipX,
        leg.hipY,
        leg.kneeX,
        leg.kneeY,
        leg.footX,
        leg.footY,
        true,
        leg.isTallRear,
        leg.isLegBuckled
      );
    }
  }
  if (pose.whiteFlash) {
    frontLegs.applyFlash(pose.flashColor ?? p.whiteFlash, pose.flashMix ?? 0.9);
  }

  // Surprise (!) callout when lifted
  if (pose.lookUp) {
    fg.rect(bodyX + 3.2, bodyY - 10.6, 0.75, 1.9, p.surpriseGold);
    fg.set(bodyX + 3.55, bodyY - 8.1, p.surpriseGold);
  }

  // 4. LIFT / FLOAT: Domed UFO droid casts hover light & pulls `==>`
  if (!hideCarryUfo && (state === 'lift' || state === 'float')) {
    const beamOn = state === 'float' || frame >= 2;
    const beamStrength = state === 'float' ? 1.0 : frame >= 3 ? 0.95 : frame === 2 ? 0.55 : 0;
    const ufoX =
      state === 'lift'
        ? CX + (frame === 0 ? -0.8 : frame === 1 ? -0.3 : 0)
        : CX + (pose.swayX ?? 0) * 1.15;
    const ufoY =
      state === 'lift'
        ? frame === 0
          ? 2.4
          : frame === 1
          ? 2.8
          : 3.1
        : 3.0 + (frame % 2) * 0.25;
    const tilt =
      state === 'float'
        ? Math.max(-0.95, Math.min(0.95, (pose.dangleSway ?? 0) * 0.9))
        : frame <= 1
        ? 0.22
        : 0;
    drawMachineUfoAndBeam(bgFx, lightFx, ufoLayer, {
      ufoX,
      ufoY,
      targetX: bodyX,
      targetY: bodyY + 0.6,
      targetTopY: bodyY - 7.5,
      tilt,
      beamStrength: beamOn ? beamStrength : 0.05,
      frame,
      beamBottomRx: 6.8,
      ufoScale: frame === 0 && state === 'lift' ? 0.92 : 1.0,
    });
  }

  // Composite all layers cleanly back-to-front
  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgFx.toCanvas(), 0, 0);
    ctx.drawImage(backLegs.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(frontLegs.toCanvas(), 0, 0);
    ctx.drawImage(lightFx.toCanvas(), 0, 0);
    ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
  }

  const finalOut = info.isFlippedX ? mirrorCanvasX(out) : out;
  spriteCache.set(key, finalOut);
  return finalOut;
}

/**
 * Returns the pixel offset from ==>'s unit anchor (caster.x, caster.y)
 * to its center railgun lens emitter during Super frames, matching drawStriderDirectional.
 */
export function getStriderSuperMuzzleOffset(
  dir: Direction8,
  rawFrame: number,
  unitScale: number,
  anchorYRatio = 0.64
): { dxPx: number; dyPx: number } {
  const maxF = 12;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  // Lock at frame 6 firing apex once beams have launched (frames 6..11)
  const evalFrame = frame <= 6 ? frame : 6;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const baseDirRad = (DIRECTION_MAP[base].degrees * Math.PI) / 180;
  const fwdX = Math.cos(baseDirRad);
  const fwdY = Math.sin(baseDirRad);

  let bodyHeight = 4.5;
  let alongOffset = 0;
  let gunRecoil = 0;
  let pitchRad = 0;

  if (evalFrame <= 1) {
    bodyHeight = evalFrame === 0 ? 4.0 : 3.5;
  } else if (evalFrame <= 5) {
    bodyHeight = 3.4;
    if (evalFrame === 5) gunRecoil = 0.3;
  } else {
    bodyHeight = 3.5;
    alongOffset = -1.15;
    gunRecoil = -2.75;
    pitchRad = 0.38;
  }

  const GROUND_Y = 27.3;
  const CX = 16;
  const bodyX = CX + fwdX * alongOffset;
  const bodyY = GROUND_Y - bodyHeight + fwdY * alongOffset * 0.48;
  const pylonTopX = bodyX + fwdX * -0.35;
  const pylonTopY = bodyY + fwdY * -0.35 * 0.48 - 6.25;

  const pitchCos = Math.cos(pitchRad);
  const pitchSin = Math.sin(pitchRad);
  const aPitched = (6.45 - 0.25 + gunRecoil) * pitchCos - 0.08 * pitchSin;
  const upPitched = (6.45 - 0.25 + gunRecoil) * pitchSin + 0.08 * pitchCos;

  const rawLensX = pylonTopX + fwdX * aPitched;
  const lensY = pylonTopY + fwdY * aPitched * 0.48 - upPitched;
  const lensX = info.isFlippedX ? 32 - rawLensX : rawLensX;

  const pxPerBp = (SPRITE_SIZE * unitScale) / 32;
  return {
    dxPx: (lensX - 16) * pxPerBp,
    dyPx: (lensY - 32 * anchorYRatio) * pxPerBp,
  };
}
