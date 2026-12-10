/**
 * Procedural 8-Directional RZR Sprite Engine (Machines Faction · Floating Saw-Core Droid)
 * Matches the dark slate-teal & glowing cyan/teal floating mechanical reference aesthetic:
 * - Floating armored droid (dark slate-teal upper & lower chassis hovering on a teal thruster)
 * - Police-style red alarm beacon mounted as its head — dormant/dark normally, ONLY glows & sweeps
 *   like a flashing police siren when Frenzy (PASSIVE) is active
 * - Rotating circular sawblade mounted horizontally inside its middle torso gap that rotates when attacking
 * - During SUPER, upper body and lower body separate vertically while the middle sawblade expands
 *   outwards wide and spins rapidly
 */
import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, drawEtchedCodeName, hex } from './pixel';
import { drawMachineUfoAndBeam } from './machineUfo';
import { drawLevelUpGlow, drawLevelUpSparkles, drawNanoChipset, mirrorCanvasX } from './spriteVfx';

const RZR_PAL = {
  outline: hex('#0a131a'),
  shellDeep: hex('#0d1f29'),
  shellDark: hex('#16313e'),
  shellMid: hex('#234b5c'),
  shellLit: hex('#32677c'),
  shellHi: hex('#4f8fa3'),
  seamLine: hex('#0b1a22'),
  jointDark: hex('#0f1d27'),
  // Teal glow & hover thruster colors
  tealCore: hex('#e0fffe'),
  tealBright: hex('#5eead4'),
  tealLit: hex('#2dd4bf'),
  tealGlow: hex('#14b8a6'),
  tealDeep: hex('#0f766e'),
  // Torso sawblade steel
  sawEdge: hex('#e2e8f0'),
  sawLit: hex('#94a3b8'),
  sawMid: hex('#64748b'),
  sawDark: hex('#334155'),
  // Red alarm head (dormant vs active police siren)
  sirenDark: hex('#3b0a0a'),
  sirenGlass: hex('#5c1111'),
  sirenRim: hex('#7f1d1d'),
  redCore: hex('#fff1f2'),
  redBright: hex('#fca5a5'),
  redLit: hex('#ef4444'),
  redDeep: hex('#b91c1c'),
  // VFX
  hoverCore: [153, 246, 228, 72] as ColorRGBA,
  hoverTeal: [45, 212, 191, 42] as ColorRGBA,
  hoverWisp: [94, 234, 212, 56] as ColorRGBA,
  sawBlurRed: [239, 68, 68, 215] as ColorRGBA,
  sawBlurHot: [254, 202, 202, 238] as ColorRGBA,
  sirenBeamRed: [239, 68, 68, 175] as ColorRGBA,
  sirenBeamBright: [254, 202, 202, 225] as ColorRGBA,
  steamHi: [236, 254, 255, 225] as ColorRGBA,
  steamMid: [165, 243, 252, 180] as ColorRGBA,
  sparkWhite: [255, 255, 255, 250] as ColorRGBA,
  sparkTeal: [94, 234, 212, 245] as ColorRGBA,
  dustLit: [203, 213, 225, 210] as ColorRGBA,
  dustMid: [100, 116, 139, 170] as ColorRGBA,
  surpriseGold: [250, 204, 21, 240] as ColorRGBA,
};

interface RzrPose {
  splitGap?: number; // 0 = assembled torso, >0 = upper & lower bodies separate vertically
  sawRadius?: number; // base ~6.4, expands to ~12.2 during Super
  sawPhase?: number; // rotation angle of middle torso sawblade
  sawBlur?: number; // 0..1 spinning blur intensity
  sawActive?: boolean; // teeth spin & glow when attacking/frenzy/super
  sirenActive?: boolean; // ONLY true when Frenzy (passive) is active!
  sirenSweep?: number; // -1..1 police light sweep angle
  sirenBright?: number; // 0..1 strobe flash intensity
  hoverFlame?: number; // 0..1.2 thruster intensity
  tealPulse?: number; // 0..1
  leanFwd?: number;
  leanBack?: number;
  squash?: boolean;
  stretch?: boolean;
  oneHandGrab?: boolean;
  dangling?: boolean;
  dangleSway?: number;
  mirrorEtch?: boolean;
}

function getTealTone(pulse: number): { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA } {
  const b = Math.min(1, Math.max(0, pulse));
  if (b > 0.72) {
    return { core: RZR_PAL.tealCore, mid: RZR_PAL.tealBright, dim: RZR_PAL.tealLit };
  }
  if (b > 0.36) {
    return { core: RZR_PAL.tealBright, mid: RZR_PAL.tealGlow, dim: RZR_PAL.tealDeep };
  }
  return { core: RZR_PAL.tealLit, mid: RZR_PAL.tealDeep, dim: RZR_PAL.tealDeep };
}

function drawTorsoSawDisc(
  fg: ScaledPixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase: number,
  blur: number,
  active: boolean,
  teal: { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA }
) {
  const p = RZR_PAL;
  // Perspective horizontal/tilted saw disc tucked in mid-torso
  fg.ellipse(cx, cy, rx * 0.92, ry * 0.92, p.sawDark);
  fg.ellipse(cx, cy - 0.15, rx * 0.76, ry * 0.76, active ? p.sawLit : p.sawMid);
  fg.ellipse(cx, cy - 0.2, rx * 0.48, ry * 0.48, p.shellDeep);

  // Rotating serrated teeth around horizontal ellipse
  const teethCount = rx > 8 ? 14 : 10;
  for (let t = 0; t < teethCount; t++) {
    const ang = phase + (t / teethCount) * Math.PI * 2;
    const tipRx = rx + 0.65;
    const tipRy = ry + 0.35;
    const baseRx = rx * 0.82;
    const baseRy = ry * 0.82;
    const tx = cx + Math.cos(ang) * tipRx;
    const ty = cy + Math.sin(ang) * tipRy;
    const bx = cx + Math.cos(ang - 0.14) * baseRx;
    const by = cy + Math.sin(ang - 0.14) * baseRy;
    const toothCol = active ? (blur > 0.5 ? p.redBright : p.sawEdge) : p.sawLit;
    fg.line(bx, by, tx, ty, toothCol);
    if (active) {
      fg.set(tx, ty, blur > 0.35 ? p.redCore : p.sawEdge);
    }
  }

  // Spinning red blur arcs when rotating fast in Attack / Frenzy / Super
  if (blur > 0.18) {
    const ringAlpha = Math.min(240, Math.round(90 + blur * 150));
    fg.ring(cx, cy, rx + 0.55, ry + 0.3, 0.5 + blur * 0.35, [239, 68, 68, ringAlpha], true);
    if (blur > 0.48) {
      for (let s = 0; s < 3; s++) {
        const a0 = phase * 1.4 + (s * Math.PI * 2) / 3;
        for (let u = 0; u <= 6; u++) {
          const a = a0 + (u / 6) * 0.9;
          fg.blend(
            cx + Math.cos(a) * (rx + 0.9),
            cy + Math.sin(a) * (ry + 0.45),
            u > 3 ? p.sawBlurHot : p.sawBlurRed
          );
        }
      }
    }
  }

  // Glowing red inner rotor ring
  fg.ring(cx, cy, rx * 0.44, ry * 0.44, 0.4, active ? p.redLit : p.sirenRim, true);
}

const rzrBodyMaskCache = new Map<string, HTMLCanvasElement>();

export function drawRzrBodyMask(
  dir: Direction8,
  state: AnimState,
  rawFrame: number
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const key = `${dir}_${state}_${frame}`;
  const cached = rzrBodyMaskCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;
  const mask = drawRzrDirectional(dir, state, frame, { bodyMaskOnly: true });
  rzrBodyMaskCache.set(key, mask);
  return mask;
}

export function drawRzrDirectional(
  dir: Direction8,
  state: AnimState,
  rawFrame: number,
  options?: { hideCarryUfo?: boolean; bodyMaskOnly?: boolean; sirenActive?: boolean }
): HTMLCanvasElement {
  const maxF = state === 'super' ? 12 : 8;
  const frame = ((rawFrame % maxF) + maxF) % maxF;
  const info = DIRECTION_MAP[dir];
  const base = info.baseSide;
  const p = RZR_PAL;
  const W = SPRITE_SIZE;
  const H = SPRITE_SIZE;
  const hideCarryUfo = Boolean(options?.hideCarryUfo);
  const bodyMaskOnly = Boolean(options?.bodyMaskOnly);

  const shadowGrid = new ScaledPixelGrid(W, H);
  const bgFx = new ScaledPixelGrid(W, H);
  const fg = new ScaledPixelGrid(W, H);
  const fx = new ScaledPixelGrid(W, H);
  const ufoLayer = new ScaledPixelGrid(W, H);

  const BASE_CY = 17.3; // Floating droid hovers cleanly above ground shadow
  const GROUND_Y = 27.4;

  let offX = 0;
  let offY = 0;
  let shakeX = 0;
  let shakeY = 0;
  let whiteFlash = false;
  let flashColor: ColorRGBA = [255, 255, 255, 255];
  let flashMix = 0.92;
  let levelUpGlow = 0;
  let shadowRx = 6.8;
  let shadowAlpha = 84;
  const pose: RzrPose = {
    splitGap: 0,
    sawRadius: 6.35,
    sawPhase: 0.25,
    sawBlur: 0,
    sawActive: false,
    sirenActive: false,
    hoverFlame: 0.75,
    tealPulse: 0.55,
  };

  if (state === 'idle') {
    // Smooth hovering bob, sawblade idling quietly inside sphere equator, alarm head dark/dormant
    const hoverBob = [0, -0.45, -0.8, -0.5, 0.1, 0.45, 0.25, 0];
    const pulseMap = [0.35, 0.5, 0.72, 0.85, 0.78, 0.58, 0.42, 0.35];
    offY = hoverBob[frame];
    pose.hoverFlame = 0.68 + (frame % 2) * 0.16;
    pose.tealPulse = pulseMap[frame];
    pose.sawPhase = 0.35; // Stationary until attacking/super/frenzy
  } else if (state === 'move') {
    // Effortless level-altitude levitation glide across hexes (no parabolic hop arc or ground squash)
    const glideX = [-0.32, 0.06, 0.45, 0.82, 0.95, 0.74, 0.34, -0.06];
    const levitateY = [-0.85, -1.08, -1.28, -1.38, -1.32, -1.16, -0.96, -0.82];
    const bankFwd = [0.46, 0.62, 0.76, 0.86, 0.84, 0.72, 0.56, 0.44];
    const flameBoost = [1.02, 1.1, 1.16, 1.2, 1.18, 1.12, 1.06, 1.0];
    offX = glideX[frame];
    offY = levitateY[frame];
    pose.leanFwd = bankFwd[frame];
    pose.hoverFlame = flameBoost[frame];
    shadowRx = 5.45 - Math.abs(levitateY[frame]) * 0.24;
    shadowAlpha = Math.round(62 - Math.abs(levitateY[frame]) * 5);
    pose.tealPulse = 0.68 + Math.sin((frame / 8) * Math.PI * 2) * 0.14;
  } else if (state === 'attack') {
    // Middle torso sawblade spins up and rotates rapidly as the sphere darts & cleaves forward!
    const spinCurve = [0.6, 1.7, 3.2, 5.4, 7.9, 10.2, 11.8, 12.6];
    pose.sawPhase = spinCurve[frame];
    pose.sawActive = true;
    if (frame === 0) {
      offX = -1.1;
      offY = 0.2;
      pose.leanBack = 0.7;
      pose.sawBlur = 0.35;
      pose.sawRadius = 6.7;
    } else if (frame === 1) {
      offX = -1.9;
      offY = 0.4;
      pose.leanBack = 1.0;
      pose.sawBlur = 0.62;
      pose.sawRadius = 7.2;
    } else if (frame === 2) {
      offX = -0.4;
      offY = -0.3;
      pose.leanFwd = 0.6;
      pose.sawBlur = 0.85;
      pose.sawRadius = 7.6;
    } else if (frame === 3) {
      // Mid-torso sawblade slashes forward at peak RPM!
      offX = 3.2;
      offY = 0.1;
      pose.leanFwd = 1.2;
      pose.sawBlur = 1.0;
      pose.sawRadius = 8.1;
      pose.hoverFlame = 1.15;
      shadowRx = 8.0;
    } else if (frame === 4) {
      offX = 3.7;
      offY = 0.3;
      pose.leanFwd = 1.25;
      pose.sawBlur = 1.0;
      pose.sawRadius = 8.1;
      pose.hoverFlame = 1.1;
    } else if (frame === 5) {
      offX = 2.2;
      offY = 0;
      pose.leanFwd = 0.65;
      pose.sawBlur = 0.75;
      pose.sawRadius = 7.3;
    } else if (frame === 6) {
      offX = 0.7;
      pose.sawBlur = 0.38;
      pose.sawRadius = 6.6;
    } else {
      offX = 0;
      pose.sawBlur = 0.12;
      pose.sawRadius = 6.35;
    }
    pose.tealPulse = 0.9;
  } else if (state === 'passive') {
    // {PASSIVE} Frenzy:
    // - ONLY here does the red alarm head glow & flash like a police siren!
    // - Steam vents (frames 1..5)
    // - Torso sawblade spins faster each frame
    const cumulativeSpin = [0.4, 1.1, 2.1, 3.5, 5.4, 7.8, 10.7, 14.2];
    const blurProgression = [0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 0.97, 1.0];
    const sirenSweeps = [-1.0, -0.35, 0.4, 1.0, 0.55, -0.25, -0.95, 0.25];
    const sirenFlashes = [1.0, 0.35, 1.0, 0.3, 1.0, 0.4, 1.0, 0.95];
    offY = frame % 2 === 0 ? 0.35 : -0.45;
    pose.sirenActive = true;
    pose.sirenSweep = sirenSweeps[frame];
    pose.sirenBright = sirenFlashes[frame];
    pose.sawActive = true;
    pose.sawPhase = cumulativeSpin[frame];
    pose.sawBlur = blurProgression[frame];
    pose.sawRadius = 6.7 + (frame / 7) * 0.9;
    pose.hoverFlame = 1.05;
    pose.tealPulse = 0.55 + (frame / 7) * 0.45;
  } else if (state === 'super') {
    // {SUPER} (12 frames):
    // Upper hemisphere and lower hemisphere separate vertically while the middle sawblade
    // expands outwards wide and spins rapidly!
    const spinCurve = [0.8, 2.0, 3.8, 6.2, 9.2, 12.6, 16.2, 19.9, 23.6, 27.1, 30.0, 31.8];
    const gapCurve = [0.3, 1.4, 2.9, 4.1, 4.7, 4.9, 4.9, 4.7, 4.0, 2.6, 1.1, 0.2];
    const radCurve = [6.4, 7.3, 8.9, 10.7, 11.9, 12.3, 12.3, 11.9, 11.0, 9.4, 7.5, 6.4];
    const blurCurve = [0.35, 0.55, 0.78, 0.94, 1.0, 1.0, 1.0, 1.0, 0.92, 0.72, 0.45, 0.2];

    pose.splitGap = gapCurve[frame];
    pose.sawRadius = radCurve[frame];
    pose.sawPhase = spinCurve[frame];
    pose.sawBlur = blurCurve[frame];
    pose.sawActive = true;
    pose.hoverFlame = frame >= 3 && frame <= 8 ? 1.2 : 0.85;
    pose.tealPulse = frame >= 3 && frame <= 8 ? 1.0 : 0.72;

    if (frame <= 2) {
      offY = -0.3 * frame;
    } else if (frame <= 8) {
      offY = -0.8;
      if (frame >= 4 && frame <= 7) {
        const jx = [-0.7, 0.7, -0.6, 0.6];
        const jy = [-0.4, 0.4, -0.3, 0.3];
        shakeX = jx[frame - 4];
        shakeY = jy[frame - 4];
      }
      shadowRx = 9.2;
      shadowAlpha = 98;
    } else {
      offY = -0.2;
    }
  } else if (state === 'hit') {
    if (frame === 0) {
      offX = -0.9;
      offY = -0.3;
    } else if (frame === 1 || frame === 2) {
      offX = -2.0;
      offY = -0.6;
      whiteFlash = true;
    } else if (frame === 3) {
      offX = -2.0;
    } else if (frame === 4) {
      offX = -1.3;
      offY = 0.4;
    } else if (frame === 5) {
      offX = -0.7;
    } else if (frame === 6) {
      offX = -0.3;
    }
    pose.hoverFlame = 0.35;
    pose.tealPulse = 0.25;
  } else if (state === 'lift') {
    if (frame === 0) {
      offY = 0;
      pose.hoverFlame = 0.72; // Still hovering on its own light before UFO beam engages
    } else if (frame === 1) {
      offY = -0.1;
      pose.hoverFlame = 0.22; // Flickers down as it looks up (!)
    } else if (frame === 2) {
      offY = -0.2;
      pose.stretch = true;
      pose.hoverFlame = 0; // Hovering light turns OFF in UFO tractor beam
      shadowRx = 5.6;
      shadowAlpha = 70;
    } else if (frame === 3) {
      offY = -0.35;
      pose.stretch = true;
      pose.hoverFlame = 0;
      shadowRx = 5.2;
      shadowAlpha = 62;
    } else if (frame === 4) {
      offY = -0.5;
      pose.dangling = true;
      pose.dangleSway = -0.65;
      pose.hoverFlame = 0;
      shadowRx = 4.6;
      shadowAlpha = 54;
    } else if (frame === 5) {
      offY = -0.65;
      pose.dangling = true;
      pose.dangleSway = 0.65;
      pose.hoverFlame = 0;
      shadowRx = 4.3;
      shadowAlpha = 48;
    } else if (frame === 6) {
      offY = -0.7;
      pose.dangling = true;
      pose.dangleSway = -0.3;
      pose.hoverFlame = 0;
      shadowRx = 4.0;
      shadowAlpha = 44;
    } else {
      offY = -0.65;
      pose.dangling = true;
      pose.dangleSway = 0;
      pose.hoverFlame = 0;
      shadowRx = 4.0;
      shadowAlpha = 42;
    }
  } else if (state === 'float') {
    // UFO moves first; floating bot keeps its own bottom hovering light OFF while carried!
    const botXMap = [-0.25, -1.25, -2.0, -1.3, 0.25, 1.25, 2.0, 1.3];
    const swayMap = [-0.75, -0.65, -0.15, 0.4, 0.75, 0.65, 0.15, -0.4];
    const bobMap = [0.1, -0.22, -0.32, -0.1, 0.22, 0.32, 0.1, -0.1];
    offX = botXMap[frame];
    offY = -0.45 + bobMap[frame];
    pose.dangling = true;
    pose.dangleSway = swayMap[frame];
    pose.hoverFlame = 0;
    shadowRx = 4.2;
    shadowAlpha = 44;
  } else if (state === 'drop') {
    if (frame === 0) {
      offY = -1.2;
      pose.dangling = true;
      pose.hoverFlame = 0;
      shadowRx = 4.0;
      shadowAlpha = 44;
    } else if (frame === 1) {
      offY = -0.9;
      pose.dangling = true;
      pose.hoverFlame = 0;
      shadowRx = 4.8;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -0.4;
      pose.dangling = true;
      pose.hoverFlame = 0.45;
      shadowRx = 5.6;
      shadowAlpha = 70;
    } else if (frame === 3) {
      offY = 2.0;
      pose.squash = true;
      pose.hoverFlame = 1.15;
      shadowRx = 9.0;
      shadowAlpha = 110;
    } else if (frame === 4) {
      offY = 0.2;
      pose.stretch = true;
      pose.hoverFlame = 0.95;
      shadowRx = 7.4;
      shadowAlpha = 88;
    } else if (frame === 5) {
      offY = -0.8;
      shadowRx = 6.6;
      shadowAlpha = 80;
    } else {
      offY = 0;
    }
  } else if (state === 'level_up') {
    if (frame === 0) {
      offY = 1.4;
      pose.squash = true;
      pose.hoverFlame = 0.45;
      pose.tealPulse = 0.4;
      shadowRx = 7.4;
      shadowAlpha = 96;
    } else if (frame === 1) {
      offY = -3.2;
      pose.stretch = true;
      pose.hoverFlame = 1.05;
      pose.tealPulse = 0.75;
      levelUpGlow = 0.36;
      shadowRx = 5.4;
      shadowAlpha = 56;
    } else if (frame === 2) {
      offY = -4.0;
      pose.sirenActive = true;
      pose.sirenBright = 1.0;
      pose.sirenSweep = 0;
      pose.sawActive = true;
      pose.sawPhase = 2.6;
      pose.sawBlur = 0.72;
      pose.sawRadius = 7.4;
      pose.splitGap = 1.3;
      pose.hoverFlame = 1.15;
      pose.tealPulse = 0.92;
      levelUpGlow = 0.68;
      shadowRx = 5.1;
      shadowAlpha = 52;
    } else if (frame === 3) {
      offY = -4.3;
      pose.sirenActive = true;
      pose.sirenBright = 1.0;
      pose.sirenSweep = 0.3;
      pose.sawActive = true;
      pose.sawPhase = 6.8;
      pose.sawBlur = 1.0;
      pose.sawRadius = 7.8;
      pose.splitGap = 0; // Shells & saw claws clang together!
      pose.hoverFlame = 1.2;
      pose.tealPulse = 1.0;
      levelUpGlow = 1.0;
      shadowRx = 4.9;
      shadowAlpha = 48;
    } else if (frame === 4) {
      offY = -3.8;
      pose.sirenActive = true;
      pose.sirenBright = 0.95;
      pose.sirenSweep = -0.25;
      pose.sawActive = true;
      pose.sawPhase = 10.6;
      pose.sawBlur = 0.68;
      pose.sawRadius = 7.0;
      pose.hoverFlame = 1.05;
      pose.tealPulse = 1.0;
      levelUpGlow = 0.72;
      shadowRx = 5.2;
      shadowAlpha = 54;
    } else if (frame === 5) {
      offY = -3.2;
      pose.sirenActive = true;
      pose.sirenBright = 0.85;
      pose.sawActive = true;
      pose.sawPhase = 12.4;
      pose.sawBlur = 0.25;
      pose.hoverFlame = 0.95;
      pose.tealPulse = 0.95;
      whiteFlash = true;
      flashColor = [224, 255, 252, 255];
      flashMix = 0.82;
      levelUpGlow = 0.85;
      shadowRx = 5.5;
      shadowAlpha = 58;
    } else if (frame === 6) {
      offY = -1.4;
      pose.hoverFlame = 0.85;
      pose.tealPulse = 0.72;
      pose.sawPhase = 12.8;
      levelUpGlow = 0.3;
      shadowRx = 6.2;
      shadowAlpha = 72;
    } else {
      offY = 0.2;
      pose.hoverFlame = 0.75;
      pose.tealPulse = 0.55;
      shadowRx = 6.8;
      shadowAlpha = 84;
    }
  } else if (state === 'victory') {
    // rzr victory: sawblade spins very rapidly, red lights flash, happy scuttle in place, claws clang twice
    pose.sawActive = true;
    pose.sawPhase = frame * 3.15;
    pose.sawBlur = 0.96;
    pose.sawRadius = 6.95;
    pose.sirenActive = true;
    pose.sirenBright = frame % 2 === 0 ? 1.0 : 0.42;
    pose.sirenSweep = Math.sin(frame * 1.7);
    pose.hoverFlame = frame % 2 === 1 ? 1.15 : 0.85;
    pose.tealPulse = 0.88;
    shakeX = [-1.15, 1.15, -0.95, 0.95, -1.05, 1.05, -0.55, 0][frame];
    offY = [0.3, -1.0, 0.55, -0.8, 0.45, -1.0, 0.35, 0][frame];
    if (frame === 1 || frame === 4) {
      pose.splitGap = 1.65; // Claws open wide right before clang!
      pose.stretch = true;
    } else if (frame === 2 || frame === 5) {
      pose.splitGap = 0; // Clang shut!
      pose.squash = true;
      pose.sawRadius = 7.25;
      shadowRx = 7.4;
      shadowAlpha = 94;
    } else {
      pose.splitGap = 0.25;
    }
  }

  // Ongoing Frenzy alarm state across idle/move/attack/super when buff is active in combat
  if (options?.sirenActive && state !== 'death' && !pose.sirenActive) {
    const sirenSweeps = [-1.0, -0.35, 0.4, 1.0, 0.55, -0.25, -0.95, 0.25];
    const sirenFlashes = [1.0, 0.45, 1.0, 0.38, 1.0, 0.45, 1.0, 0.9];
    const sIdx = frame % 8;
    pose.sirenActive = true;
    pose.sirenSweep = sirenSweeps[sIdx];
    pose.sirenBright = sirenFlashes[sIdx];
    pose.sawActive = true;
  }

  // DEATH ANIMATION (8 frames): thruster sputters out and sphere drops onto the floor
  if (state === 'death') {
    const teal = getTealTone(0.08);
    const flipLookX = dir === 'SW' || dir === 'NW';
    const willMirrorDeath = dir === 'W' || info.isFlippedX;
    const staggerBack = (delta: number) => (dir === 'W' || flipLookX ? 16 + delta : 16 - delta);
    shadowGrid.ellipse(16, GROUND_Y, frame >= 3 ? 8.2 : 6.4, 2.2, [10, 16, 22, 92], true);

    if (frame === 0) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(0.6), BASE_CY + 0.8, { leanBack: 0.5, hoverFlame: 0.4, tealPulse: 0.3, splitGap: 0.4 }, flipLookX);
    } else if (frame === 1) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(1.2), BASE_CY + 2.4, { leanBack: 0.9, squash: true, hoverFlame: 0.15, tealPulse: 0.15, splitGap: 1.2 }, flipLookX);
    } else if (frame === 2) {
      drawFloatingRzr(fg, fx, bgFx, base, staggerBack(1.8), BASE_CY + 4.4, { squash: true, hoverFlame: 0, tealPulse: 0.05, splitGap: 2.2 }, flipLookX);
    } else if (frame === 3) {
      // Split open like an egg: left and right shell halves cracking open on floor, horizontal spiked sawblade revealed
      const sx = staggerBack(2.0);
      // Left egg shell half
      fg.ellipse(sx - 4.2, 26.0, 3.2, 2.5, p.shellMid);
      fg.ellipse(sx - 4.8, 25.5, 2.2, 1.8, p.shellLit);
      // Right egg shell half
      fg.ellipse(sx + 4.2, 26.0, 3.2, 2.5, p.shellMid);
      fg.ellipse(sx + 4.8, 25.5, 2.2, 1.8, p.shellDark);
      // Horizontal spiked sawblade lying flat on ground
      fg.ellipse(sx, 26.5, 4.6, 1.8, p.sawDark);
      fg.ellipse(sx, 26.4, 3.2, 1.2, p.sawLit);
      fg.ellipse(sx, 26.4, 1.4, 0.6, p.shellDeep);
      // Protruding spikes radiating flat
      fg.set(sx, 24.2, p.tealCore);
      fg.line(sx, 24.4, sx, 26.2, p.sawLit);
      fg.set(sx, 28.5, p.tealLit);
      fg.line(sx, 26.8, sx, 28.3, p.sawDark);
      fg.line(sx - 4.6, 26.5, sx - 7.0, 26.5, p.sawLit);
      fg.set(sx - 7.2, 26.5, p.tealCore);
      fg.line(sx + 4.6, 26.5, sx + 7.0, 26.5, p.sawLit);
      fg.set(sx + 7.2, 26.5, p.tealCore);
      fx.ellipse(sx, GROUND_Y - 1, 3.2, 1.4, p.dustLit, true);
    } else if (frame === 4) {
      // Egg shells dissolving; flat spiked sawblade prominent
      const sx = staggerBack(2.0);
      fg.scaleAlpha(0.65);
      fg.ellipse(sx - 4.8, 26.2, 2.8, 2.2, p.shellMid);
      fg.ellipse(sx + 4.8, 26.2, 2.8, 2.2, p.shellDark);
      fg.scaleAlpha(1.0);
      fg.ellipse(sx, 26.5, 4.8, 1.8, p.sawDark);
      fg.ellipse(sx, 26.4, 3.4, 1.2, p.sawLit);
      fg.set(sx, 24.2, p.tealBright);
      fg.line(sx, 24.4, sx, 26.2, p.sawLit);
      fg.line(sx - 4.8, 26.5, sx - 7.2, 26.5, p.sawLit);
      fg.line(sx + 4.8, 26.5, sx + 7.2, 26.5, p.sawLit);
    } else if (frame === 5) {
      // Egg shells almost gone; flat spiked sawblade on ground
      const sx = staggerBack(2.0);
      fg.scaleAlpha(0.3);
      fg.ellipse(sx - 5.2, 26.4, 2.2, 1.8, p.shellDark);
      fg.ellipse(sx + 5.2, 26.4, 2.2, 1.8, p.shellDark);
      fg.scaleAlpha(1.0);
      fg.ellipse(sx, 26.5, 4.8, 1.8, p.sawDark);
      fg.ellipse(sx, 26.4, 3.4, 1.2, p.sawLit);
      fg.set(sx, 24.2, p.tealBright);
      fg.line(sx, 24.4, sx, 26.2, p.sawLit);
      fg.line(sx - 4.8, 26.5, sx - 7.0, 26.5, p.sawLit);
      fg.line(sx + 4.8, 26.5, sx + 7.0, 26.5, p.sawLit);
    } else if (frame === 6) {
      // Egg shells completely gone - ONLY flat spiked sawblade lying on ground
      const sx = staggerBack(2.0);
      fg.ellipse(sx, 26.5, 4.8, 1.8, p.sawDark);
      fg.ellipse(sx, 26.4, 3.4, 1.2, p.sawLit);
      fg.ellipse(sx, 26.4, 1.4, 0.6, p.shellDeep);
      fg.set(sx, 24.0, p.tealBright);
      fg.line(sx, 24.2, sx, 26.2, p.sawLit);
      fg.line(sx, 26.8, sx, 28.5, p.sawDark);
      fg.set(sx, 28.7, p.tealLit);
      fg.line(sx - 4.8, 26.5, sx - 7.2, 26.5, p.sawLit);
      fg.set(sx - 7.4, 26.5, p.tealCore);
      fg.line(sx + 4.8, 26.5, sx + 7.2, 26.5, p.sawLit);
      fg.set(sx + 7.4, 26.5, p.tealCore);
    } else {
      // Frame 7: Remnant state - ONLY the flat spiked sawblade lying on the ground
      const sx = staggerBack(2.0);
      fg.ellipse(sx, 26.5, 5.0, 1.8, p.sawDark);
      fg.ellipse(sx, 26.4, 3.6, 1.2, p.sawLit);
      fg.ellipse(sx, 26.4, 1.5, 0.6, p.shellDeep);
      fg.set(sx, 23.8, p.tealCore);
      fg.line(sx, 24.0, sx, 26.2, p.sawLit);
      fg.line(sx, 26.8, sx, 28.7, p.sawDark);
      fg.set(sx, 28.9, p.tealLit);
      fg.line(sx - 5.0, 26.5, sx - 7.4, 26.5, p.sawLit);
      fg.set(sx - 7.6, 26.5, p.tealCore);
      fg.line(sx + 5.0, 26.5, sx + 7.4, 26.5, p.sawLit);
      fg.set(sx + 7.6, 26.5, p.tealCore);
    }

    fg.outline(p.outline);
    const out = shadowGrid.toCanvas();
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(fg.toCanvas(), 0, 0);
      ctx.drawImage(fx.toCanvas(), 0, 0);
    }
    return (dir === 'W' || info.isFlippedX) && frame >= 3 ? mirrorCanvasX(out) : out;
  }

  const isLateralMotion = state === 'float';
  const rad = (info.degrees * Math.PI) / 180;
  const dirForwardX = isLateralMotion
    ? 1
    : base === 'N' || base === 'S'
    ? 0
    : Math.sign(Math.cos(rad));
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
  const dx = offX * dirForwardX + shakeX;
  const dy = offY + (isLateralMotion ? 0 : offX * dirForwardY * 0.45) + shakeY;

  shadowGrid.ellipse(16 + offX * dirForwardX, GROUND_Y, shadowRx, 2.2, [10, 16, 22, shadowAlpha], true);

  const flipLookX = dir === 'SW' || dir === 'NW';
  drawFloatingRzr(fg, fx, bgFx, base, 16 + dx, BASE_CY + dy, pose, flipLookX);

  if (whiteFlash) {
    fg.applyFlash(flashColor, flashMix);
  }

  fg.outline(p.outline);

  const cx = 16 + dx;
  const cy = BASE_CY + dy;

  // MOVE VFX: Soft trailing teal levitation slipstream behind the underside hover light
  if (state === 'move') {
    const pulse = 0.78 + 0.22 * Math.sin((frame / 8) * Math.PI * 2);
    const trailX = cx - dirForwardX * 2.5;
    const trailY = cy + 7.2 - dirForwardY * 0.95;
    bgFx.ellipse(trailX, trailY, 1.85 * pulse, 0.68, p.hoverTeal, true);
    bgFx.ellipse(
      trailX - dirForwardX * 1.9,
      trailY + 0.35 - dirForwardY * 0.45,
      1.25 * pulse,
      0.46,
      p.hoverWisp,
      true
    );
  }

  // ATTACK VFX: Wide horizontal torso saw-slash arc around sphere (frames 3..5)
  if (state === 'attack' && (frame === 3 || frame === 4 || frame === 5)) {
    const fSign = flipLookX ? -1 : 1;
    const sweepCenterAng =
      base === 'S'
        ? Math.PI * 0.5
        : base === 'N'
        ? -Math.PI * 0.5
        : base === 'E'
        ? 0
        : base === 'W'
        ? Math.PI
        : base === 'SE'
        ? (flipLookX ? Math.PI * 0.75 : Math.PI * 0.25)
        : (flipLookX ? -Math.PI * 0.75 : -Math.PI * 0.25);
    const alphaScale = frame === 3 ? 0.95 : frame === 4 ? 1.0 : 0.65;
    const rSweep = frame === 3 ? 11.2 : frame === 4 ? 12.2 : 11.4;
    const a0 = sweepCenterAng - 1.35 * fSign;
    const a1 = sweepCenterAng + 1.35 * fSign;
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const a = a0 + (a1 - a0) * u;
      const sx = cx + Math.cos(a) * rSweep;
      const sy = cy + 0.5 + Math.sin(a) * (rSweep * 0.52);
      if (sx < 0.8 || sx > 31.2 || sy < 0.8 || sy > 31.2) continue;
      const col: ColorRGBA =
        u > 0.35 && u < 0.75
          ? [254, 202, 202, Math.round(240 * alphaScale)]
          : [239, 68, 68, Math.round(215 * alphaScale)];
      fx.ellipse(sx, sy, 0.85, 0.65, col, true);
    }
  }

  // PASSIVE VFX (Frenzy):
  // - Police alarm red head beam sweeps & flashes (handled inside drawFloatingRzr)
  // - Steam vents (frames 1..5)
  if (state === 'passive') {
    if (frame >= 1 && frame <= 5) {
      const rise = (frame - 1) * 1.1;
      const ventY = cy - 4.0 - rise * 0.55;
      const sAlpha = frame === 5 ? 0.65 : 1.0;
      const hi: ColorRGBA = [p.steamHi[0], p.steamHi[1], p.steamHi[2], Math.round(p.steamHi[3] * sAlpha)];
      const mid: ColorRGBA = [p.steamMid[0], p.steamMid[1], p.steamMid[2], Math.round(p.steamMid[3] * sAlpha)];
      fx.ellipse(cx - 4.8 - rise * 0.35, ventY - 0.8, 1.8, 1.35, hi, true);
      fx.ellipse(cx - 6.6 - rise * 0.45, ventY - 2.6, 1.4, 1.05, mid, true);
      fx.ellipse(cx + 4.8 + rise * 0.35, ventY - 0.8, 1.8, 1.35, hi, true);
      fx.ellipse(cx + 6.6 + rise * 0.45, ventY - 2.6, 1.4, 1.05, mid, true);
    }
  }

  // SUPER VFX: Expanding red shockwave ring drawn behind RZR's body (bgFx) so the body covers overlapping parts
  if (state === 'super' && frame >= 3 && frame <= 10) {
    const pulse = frame <= 6 ? 1.0 : Math.max(0.25, 1.0 - (frame - 6) * 0.2);
    const ringR = Math.min(14.5, (pose.sawRadius ?? 10) + 1.4);
    bgFx.ring(cx, cy + 0.4, ringR, ringR * 0.42, 0.9, [239, 68, 68, Math.round(220 * pulse)], true);
    if (frame >= 4 && frame <= 8) {
      bgFx.set(cx - ringR, cy + 0.4, p.redCore);
      bgFx.set(cx + ringR, cy + 0.4, p.redCore);
    }
  }

  // LEVEL UP VFX: Nano chipset slots into shell, saw claws clang together with sparks, teal glow & sparkles
  if (state === 'level_up') {
    if (levelUpGlow > 0) {
      drawLevelUpGlow(bgFx, cx, cy, levelUpGlow, 'teal');
    }
    const chipSide = dirForwardX !== 0 ? dirForwardX : 1;
    if (frame === 1) {
      drawNanoChipset(fx, cx + chipSide * 4.2, cy - 5.2, 0.25, 1.0);
    } else if (frame === 2) {
      drawNanoChipset(fx, cx + chipSide * 1.6, cy - 2.6, 0.8, 0.88);
      fx.set(cx + chipSide * 2.8, cy - 3.6, p.sparkTeal);
    } else if (frame === 3) {
      // Claws clang together along equator
      fx.line(cx - 7.4, cy + 0.4, cx - 9.4, cy - 0.7, p.sparkWhite);
      fx.line(cx + 7.4, cy + 0.4, cx + 9.4, cy - 0.7, p.sparkWhite);
      fx.set(cx - 8.6, cy + 1.6, p.sparkTeal);
      fx.set(cx + 8.6, cy + 1.6, p.sparkTeal);
    }
    if (frame === 5 || frame === 6) {
      drawLevelUpSparkles(fx, cx, cy, frame, 'teal');
    }
  }

  // VICTORY VFX: Crisp saw-claw clang sparks right at the equator on frames 2 & 5 (both clangs)
  if (state === 'victory' && (frame === 2 || frame === 5)) {
    fx.line(cx - 7.4, cy + 0.4, cx - 9.2, cy - 0.6, p.sparkWhite);
    fx.line(cx + 7.4, cy + 0.4, cx + 9.2, cy - 0.6, p.sparkWhite);
    fx.set(cx - 8.4, cy + 1.4, p.redBright);
    fx.set(cx + 8.4, cy + 1.4, p.redBright);
  }

  // LIFT surprise glint
  if (state === 'lift' && frame === 1) {
    const gx = 16 + dx + 4.4;
    const gy = Math.max(1.4, BASE_CY + dy - 9.4);
    fx.line(gx, gy, gx, gy + 2, p.surpriseGold);
    fx.set(gx, gy + 3, p.surpriseGold);
  }

  // LIFT / FLOAT: Cute propeller UFO-disk droid casts hover light & pulls RZR (UFO moves first in float!)
  if (!hideCarryUfo && (state === 'lift' || state === 'float')) {
    if (state === 'lift') {
      const ufoYMap = [3.4, 3.7, 3.8, 3.7, 3.6, 3.55, 3.55, 3.6];
      const beamMap = [0, 0.42, 0.96, 1.0, 1.0, 1.0, 1.0, 1.0];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16,
        ufoY: ufoYMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.55,
        targetY: cy + 2.4,
        targetTopY: cy - 7.8,
        tilt: 0,
        beamStrength: beamMap[frame],
        frame,
        beamBottomRx: 5.8,
        ufoScale: frame === 0 ? 0.88 : 1.0,
      });
    } else {
      const ufoXMap = [-2.2, -2.8, -2.0, 0.7, 2.2, 2.8, 2.0, -0.7];
      const ufoTiltMap = [-0.95, -0.75, 0.15, 0.9, 0.95, 0.75, -0.15, -0.9];
      const ufoBobMap = [0.05, -0.15, -0.28, -0.08, 0.15, 0.28, 0.08, -0.05];
      drawMachineUfoAndBeam(bgFx, fx, ufoLayer, {
        ufoX: 16 + ufoXMap[frame],
        ufoY: 3.65 + ufoBobMap[frame],
        targetX: cx + (pose.dangleSway ?? 0) * 0.55,
        targetY: cy + 2.4,
        targetTopY: cy - 7.8,
        tilt: ufoTiltMap[frame],
        beamStrength: 1.0,
        frame,
        beamBottomRx: 5.8,
      });
    }
  }

  // DROP landing dust puffs (only when dropped onto board — levitating move has no dust thud)
  if (state === 'drop' && (frame === 3 || frame === 4)) {
    const primary = frame === 3;
    if (primary) {
      fx.ellipse(7.2, GROUND_Y - 1.1, 2.5, 1.4, p.dustLit, true);
      fx.ellipse(24.8, GROUND_Y - 1.1, 2.5, 1.4, p.dustLit, true);
      fx.ellipse(16, GROUND_Y + 0.5, 3.0, 1.0, p.dustMid, true);
    } else {
      fx.ellipse(6.2, GROUND_Y - 1.5, 1.8, 1.0, p.dustMid, true);
      fx.ellipse(25.8, GROUND_Y - 1.5, 1.8, 1.0, p.dustMid, true);
    }
  }

  if (bodyMaskOnly) {
    return fg.toCanvas();
  }

  const out = shadowGrid.toCanvas();
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(bgFx.toCanvas(), 0, 0);
    ctx.drawImage(fg.toCanvas(), 0, 0);
    ctx.drawImage(fx.toCanvas(), 0, 0);
    ctx.drawImage(ufoLayer.toCanvas(), 0, 0);
  }
  return out;
}

function drawSphereHemisphere(
  fg: ScaledPixelGrid,
  cx: number,
  anchorY: number,
  rx: number,
  ry: number,
  isTop: boolean,
  teal: { core: ColorRGBA; mid: ColorRGBA; dim: ColorRGBA }
) {
  const p = RZR_PAL;
  const s = fg.scale;
  const cxPx = cx * s;
  const cyPx = anchorY * s;
  const rxPx = rx * s;
  const ryPx = ry * s;
  const yCut = Math.round(cyPx);

  // Perspective tilt of the equatorial rim for a complete 3D upper half-sphere
  const rimTilt = 0.24;
  const x0 = Math.floor(cxPx - rxPx - 1);
  const x1 = Math.ceil(cxPx + rxPx + 1);
  const y0 = isTop ? Math.floor(cyPx - ryPx - 1) : yCut;
  const y1 = isTop ? Math.ceil(cyPx + ryPx * rimTilt + 1) : Math.ceil(cyPx + ryPx + 1);

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const nx = (px - cxPx) / rxPx;
      const ny = (py - cyPx) / ryPx;
      const nx2 = nx * nx;
      if (nx2 > 1.0) continue;

      if (isTop) {
        const horizSpan = Math.sqrt(Math.max(0, 1.0 - nx2));
        // Upper crown bounded by semicircle (ny >= -horizSpan), front equatorial rim curves smoothly down
        if (ny < -horizSpan) continue;
        const nyRim = rimTilt * horizSpan;
        if (ny > nyRim) continue;

        // Map ny from [-horizSpan, nyRim] smoothly into [-horizSpan, 0] for continuous 3D dome shading
        const nyDome = ny <= 0 ? ny * 0.9 : 0;
        const r2Dome = Math.min(1.0, nx2 + nyDome * nyDome);
        const nz = Math.sqrt(Math.max(0, 1.0 - r2Dome));
        const ndotl = nx * -0.44 + nyDome * -0.58 + nz * 0.68;

        let col: ColorRGBA;
        if (nyRim - ny < 0.085) {
          // Crisp curved equatorial rim bevel along the bottom of the upper half-sphere
          col = r2Dome > 0.78 ? p.shellDeep : p.seamLine;
        } else if (nyRim - ny < 0.16 && nx * -0.35 + nz * 0.5 > 0.1) {
          col = p.shellLit;
        } else if (ndotl > 0.66 && r2Dome < 0.78) {
          col = p.shellHi;
        } else if (ndotl > 0.42) {
          col = p.shellLit;
        } else if (ndotl > 0.14) {
          col = p.shellMid;
        } else if (ndotl > -0.18) {
          col = p.shellDark;
        } else {
          col = p.shellDeep;
        }

        // Subtle curved teal rim gleam near outer silhouette edge
        if (r2Dome > 0.84 && ny < 0.15 && nx * -0.3 + ny * -0.5 > 0.05 && nyRim - ny >= 0.085) {
          col = teal.dim;
        }
        fg.grid.set(px, py, col);
      } else {
        const r2 = nx2 + ny * ny;
        if (r2 > 1.0) continue;

        const nz = Math.sqrt(Math.max(0, 1.0 - r2));
        const ndotl = nx * -0.44 + ny * -0.58 + nz * 0.68;

        let col: ColorRGBA;
        if (Math.abs(ny) < 0.085) {
          col = r2 > 0.72 ? p.shellDeep : p.seamLine;
        } else if (ndotl > 0.66 && r2 < 0.78) {
          col = p.shellHi;
        } else if (ndotl > 0.42) {
          col = p.shellLit;
        } else if (ndotl > 0.14) {
          col = p.shellMid;
        } else if (ndotl > -0.18) {
          col = p.shellDark;
        } else {
          col = p.shellDeep;
        }

        if (r2 > 0.84 && ny < 0.2 && nx * -0.3 + ny * -0.5 > 0.05) {
          col = teal.dim;
        }
        fg.grid.set(px, py, col);
      }
    }
  }
}

function drawPoliceAlarmBeacon(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bgFx: ScaledPixelGrid,
  bx: number,
  crownY: number,
  sirenActive: boolean,
  sirenBright: number,
  sirenSweep: number
) {
  const p = RZR_PAL;
  const s = fg.scale;

  // Smoothly rounded metallic bezel collar hugging the spherical crown
  const collarTopY = crownY - 0.72;
  const collarBotY = crownY + 0.42;
  const collarTopPx = Math.floor(collarTopY * s);
  const collarBotPx = Math.ceil((collarBotY + 0.25) * s);
  const topCollarHalfPx = 1.38 * s;
  const maxCollarHalfPx = 1.98 * s;
  const cxCollarPx = bx * s;

  for (let py = collarTopPx; py <= collarBotPx; py++) {
    const vt = Math.max(0, Math.min(1, (py - collarTopPx) / Math.max(1, collarBotPx - collarTopPx)));
    // Smooth rounded flare: convex rounded shoulder curving softly down onto the spherical crown
    const roundProfile = Math.sin(vt * Math.PI * 0.68);
    const halfW = topCollarHalfPx + (maxCollarHalfPx - topCollarHalfPx) * roundProfile;
    const xStart = Math.ceil(cxCollarPx - halfW);
    const xEnd = Math.floor(cxCollarPx + halfW);

    for (let px = xStart; px <= xEnd; px++) {
      const nx = (px - cxCollarPx) / Math.max(0.5, halfW);
      // Curve the bottom connection seam smoothly along the spherical surface curvature
      const localBottomPx = collarBotPx - (1 - Math.sqrt(Math.max(0, 1 - nx * nx * 0.65))) * 0.9 * s;
      if (py > localBottomPx) continue;

      const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
      const nyCollar = (vt - 0.42) * 1.15;
      const ndotl = nx * -0.44 + nyCollar * -0.5 + nz * 0.72;

      let col: ColorRGBA;
      if (localBottomPx - py < 1.1) {
        // Subtle rounded seam hugging the sphere junction
        col = p.shellDeep;
      } else if (vt < 0.22 && nx < 0.35) {
        col = p.shellHi;
      } else if (ndotl > 0.56) {
        col = p.shellHi;
      } else if (ndotl > 0.34) {
        col = p.shellLit;
      } else if (ndotl > 0.08) {
        col = p.shellMid;
      } else if (ndotl > -0.18) {
        col = p.shellDark;
      } else {
        col = p.shellDeep;
      }

      fg.grid.set(px, py, col);
    }
  }

  // Tapered cylindrical police-alarm glass housing with rounded dome cap seated into rounded collar
  const glassBotY = collarTopY + 0.24;
  const cylHeight = 1.95;
  const domeRx = 1.22;
  const domeRy = 1.18;
  const domeCenterY = glassBotY - cylHeight;

  const cxPx = bx * s;
  const botPx = Math.round(glassBotY * s);
  const shoulderPx = Math.round(domeCenterY * s);
  const topPx = Math.floor((domeCenterY - domeRy) * s) - 1;
  const baseHalfPx = 1.34 * s;
  const topHalfPx = domeRx * s;
  const domeRyPx = domeRy * s;

  const dormantRim: ColorRGBA = hex('#991b1b');
  const dormantGlint: ColorRGBA = hex('#dc2626');
  const dormantBody: ColorRGBA = hex('#6b1414');

  for (let py = topPx; py <= botPx + 2; py++) {
    let halfW: number;
    let ny = 0;
    if (py >= shoulderPx) {
      // Slightly tapered cylindrical skirt
      const t = Math.max(0, Math.min(1, (botPx - py) / Math.max(1, botPx - shoulderPx)));
      halfW = baseHalfPx + (topHalfPx - baseHalfPx) * t;
      ny = 0;
    } else {
      // Rounded dome top cap
      ny = (py - shoulderPx) / domeRyPx;
      if (ny < -1.0) continue;
      halfW = topHalfPx * Math.sqrt(Math.max(0, 1.0 - ny * ny));
    }

    const xStart = Math.ceil(cxPx - halfW);
    const xEnd = Math.floor(cxPx + halfW);
    for (let px = xStart; px <= xEnd; px++) {
      const nx = (px - cxPx) / Math.max(0.5, halfW);
      // Curved bottom lip where the rounded glass seats into the rounded collar socket
      const curvedBotPx = botPx + Math.sqrt(Math.max(0, 1 - nx * nx)) * 0.28 * s;
      if (py > curvedBotPx) continue;

      let col: ColorRGBA;

      if (sirenActive) {
        const bright = sirenBright;
        const sweepOff = sirenSweep * 0.42;
        const distBulb = Math.hypot(nx - sweepOff, (py - (shoulderPx + 1.5)) / (cylHeight * s * 0.55));
        if (distBulb < 0.42 && bright > 0.45) {
          col = p.redCore;
        } else if (distBulb < 0.72) {
          col = bright > 0.55 ? p.redBright : p.redLit;
        } else if (nx > 0.55) {
          col = p.redDeep;
        } else {
          col = bright > 0.5 ? p.redLit : p.redDeep;
        }
      } else {
        // Dormant police beacon: dark ruby cylindrical lens with inner reflector core & vertical glass highlight
        const isGlassGlint = nx >= -0.68 && nx <= -0.36 && py >= topPx + 2 && py <= botPx - 1;
        const isInnerReflector = Math.abs(nx) <= 0.34 && py >= shoulderPx - 1 && py <= botPx - 1;
        if (isGlassGlint) {
          col = dormantGlint;
        } else if (isInnerReflector) {
          col = dormantRim;
        } else if (nx > 0.42 || ny < -0.78) {
          col = p.sirenDark;
        } else {
          col = dormantBody;
        }
      }

      fg.grid.set(px, py, col);
    }
  }

  // Police siren rotating light beams & pulsing halo ONLY when active (Frenzy)
  if (sirenActive) {
    const beamY = domeCenterY + 0.55;
    const haloAlpha = Math.round(55 + sirenBright * 85);
    bgFx.ellipse(bx, beamY, 4.6, 3.8, [239, 68, 68, Math.round(haloAlpha * 0.45)], true);
    bgFx.ellipse(bx, beamY, 2.9, 2.5, [239, 68, 68, Math.round(haloAlpha * 0.75)], true);
    if (sirenBright > 0.55) {
      const bDir = sirenSweep >= 0 ? 1 : -1;
      fx.line(bx, beamY, bx + bDir * 6.4, beamY - 2.2, p.sirenBeamRed);
      fx.line(bx, beamY, bx + bDir * 6.8, beamY + 0.6, p.sirenBeamRed);
      fx.line(bx, beamY, bx + bDir * 4.8, beamY - 0.9, p.sirenBeamBright);
      fx.line(bx, beamY, bx - bDir * 3.8, beamY - 1.3, [239, 68, 68, 120]);
      fx.ellipse(bx, beamY, 1.15, 1.05, p.sirenBeamBright, true);
    }
  }
}

function drawFloatingRzr(
  fg: ScaledPixelGrid,
  fx: ScaledPixelGrid,
  bgFx: ScaledPixelGrid,
  base: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'W',
  cx: number,
  cy: number,
  opts: RzrPose,
  flipLookX = false
) {
  const p = RZR_PAL;

  const teal = getTealTone(opts.tealPulse ?? 0.55);
  const splitGap = opts.splitGap ?? 0;
  const sawRadius = opts.sawRadius ?? 6.35;
  const sawPhase = opts.sawPhase ?? 0.25;
  const sawBlur = opts.sawBlur ?? 0;
  const sawActive = Boolean(opts.sawActive);
  const hoverFlame = opts.hoverFlame ?? 0.75;

  const leanShift =
    (opts.leanFwd ?? 0) * (base === 'W' || flipLookX ? -0.9 : base === 'E' || base === 'SE' ? 0.9 : 0) -
    (opts.leanBack ?? 0) * (base === 'W' || flipLookX ? -0.8 : base === 'E' || base === 'SE' ? 0.8 : 0);
  const grab = Boolean(opts.oneHandGrab);
  const sw = opts.dangleSway ?? 0;
  const bodySway = opts.dangling ? sw : 0;
  const bx = cx + bodySway + leanShift;
  const isSide = base === 'E' || base === 'W';

  // Pure sphere dimensions (no side fins or wings!)
  const rx = 6.2 + (opts.squash ? 0.55 : opts.stretch ? -0.4 : 0);
  const ry = 6.2 + (opts.squash ? -0.45 : opts.stretch ? 0.45 : 0);

  // Upper & lower hemispheres meet cleanly at equator midY, and separate vertically during Super
  const midY = cy + 0.4;
  const topAnchorY = midY - (0.52 + splitGap * 0.55);
  const botAnchorY = midY + (0.2 + splitGap * 0.55);

  // 1. LONGER, SUBTLE DIFFUSED HOVER THRUSTER LIGHT BELOW LOWER SPHERE POLE
  if (hoverFlame > 0.08) {
    const flameY = botAnchorY + ry + 0.2;
    const fLen = 1.9 + hoverFlame * 2.15;
    const wScale = Math.min(1.18, hoverFlame);
    bgFx.ellipse(bx, flameY + fLen * 0.55, 1.42 * wScale, fLen * 0.65, p.hoverTeal, true);
    bgFx.ellipse(bx, flameY + fLen * 0.42, 0.96 * wScale, fLen * 0.52, p.hoverWisp, true);
    fx.ellipse(bx, flameY + fLen * 0.24, 0.68 * wScale, fLen * 0.34, p.hoverCore, true);
  }

  // 2. LOWER HEMISPHERE OF THE SPHERE
  drawSphereHemisphere(fg, bx, botAnchorY, rx, ry, false, teal);

  // When separated during Super, draw the circular interior deck of the lower hemisphere & central spindle
  if (splitGap > 0.35) {
    fg.ellipse(bx, botAnchorY, rx * 0.96, rx * 0.25, p.shellDeep);
    fg.ring(bx, botAnchorY, rx * 0.72, rx * 0.18, 0.35, teal.mid, true);
    fg.rect(bx - 1.0, topAnchorY, 2.0, botAnchorY - topAnchorY, teal.mid);
    fg.line(bx, topAnchorY, bx, botAnchorY, teal.core);
  }

  // 3. MIDDLE TORSO ROTATING SAWBLADE (seated inside the sphere's equator; spins on Attack/Frenzy, expands wide on Super!)
  drawTorsoSawDisc(
    fg,
    bx,
    midY,
    sawRadius,
    sawRadius * (isSide ? 0.32 : 0.36),
    sawPhase,
    sawBlur,
    sawActive || splitGap > 0.35,
    teal
  );

  // 4. COMPLETE UPPER HALF-SPHERE OF THE SPHERE (no sphere eye — the police red alarm is the eye!)
  drawSphereHemisphere(fg, bx, topAnchorY, rx, ry, true, teal);

  // Etched 'RZR' robot code name directly onto the upper armor dome
  const fSign = flipLookX ? -1 : 1;
  const etchShiftX =
    base === 'S' || base === 'N'
      ? 0
      : base === 'SE' || base === 'NE'
      ? 1.15 * fSign
      : base === 'E'
      ? 1.75
      : -1.75;
  drawEtchedCodeName(
    fg.grid,
    fg.sx(bx + etchShiftX),
    fg.sy(topAnchorY - ry * 0.34),
    'RZR',
    hex('#06121a'),
    [116, 198, 218, 170],
    0,
    Boolean(opts.mirrorEtch)
  );

  // 5. POLICE RED ALARM BEACON ON TOP POLE OF THE SPHERE
  const crownY = topAnchorY - ry;
  drawPoliceAlarmBeacon(
    fg,
    fx,
    bgFx,
    bx,
    crownY,
    Boolean(opts.sirenActive),
    opts.sirenBright ?? 1.0,
    opts.sirenSweep ?? 0
  );
}
