import React, { useEffect, useRef } from 'react';
import { ColorRGBA, PixelGrid, hex, mulberry32 } from '../../engine/pixel';
import { Direction8 } from '../../engine/directions';
import { CampSitOptions, createThrownMarshmallowSprite } from '../../engine/campLogProp';
import { drawStandaloneMachineUfo } from '../../engine/machineUfo';
import { drawGoblinLexDirectional } from '../../engine/goblinLexSprites';
import { drawE403Directional } from '../../engine/e403Sprites';
import { drawExeDirectional } from '../../engine/exeSprites';
import { drawRzrDirectional } from '../../engine/rzrSprites';
import { drawStriderDirectional } from '../../engine/striderSprites';
import { drawZ4pDirectional } from '../../engine/z4pSprites';
import {
  AnimState,
  drawArcherDirectional,
  drawAssassinDirectional,
  drawBarbarianDirectional,
  drawKnightDirectional,
} from '../../engine/directionalSprites';
import { drawMageDirectional, drawMageFlyingBroomSprite } from '../../engine/mageSprites';

interface CampfireTitleSceneProps {
  className?: string;
  interactive?: boolean;
}

const SCENE_SCALE = 3;
const LOGICAL_H = 192;
const MIN_LOGICAL_W = 248;
const MAX_LOGICAL_W = 420;
const UNIT_DRAW_SIZE = 124;

const PAL = {
  outline: hex('#161922'),
  skyTop: hex('#080712'),
  skyMid1: hex('#0e0b1d'),
  skyMid2: hex('#16122c'),
  skyHorizon: hex('#211b3b'),

  moonOuterGlow: [232, 217, 158, 34] as ColorRGBA,
  moonInnerGlow: [242, 229, 178, 66] as ColorRGBA,
  moonEdge: hex('#d9cb96'),
  moonMid: hex('#eee4b4'),
  moonHi: hex('#fbf6d9'),
  moonCrater: hex('#c7b880'),

  starDim: [195, 206, 238, 130] as ColorRGBA,
  starBright: [248, 240, 208, 235] as ColorRGBA,
  starBlue: [169, 215, 226, 210] as ColorRGBA,

  farMtnBody: hex('#18132b'),
  farMtnRidge: hex('#251f40'),
  mainMtnDark: hex('#110d1e'),
  mainMtnBody: hex('#1b162f'),
  mainMtnLit: hex('#2d274b'),
  mainMtnRim: hex('#433b66'),

  mistBand1: [33, 28, 56, 118] as ColorRGBA,
  mistBand2: [43, 37, 68, 84] as ColorRGBA,
  mistForest: [18, 32, 38, 92] as ColorRGBA,

  castleSil: hex('#0b0816'),
  castleEdge: hex('#1e1934'),
  castleWin: [245, 186, 86, 235] as ColorRGBA,

  dragonSil: hex('#090714'),
  dragonRim: hex('#282246'),

  denseVoid: hex('#030609'),
  denseFar: hex('#04090d'),
  denseDeep: hex('#050b10'),
  denseMid: hex('#071015'),
  denseLit: hex('#0a171c'),

  treeDark: hex('#081517'),
  treeMid: hex('#0f2524'),
  treeLit: hex('#183631'),
  treeMoonTip: hex('#244a42'),
  treeFireRim: hex('#3b3228'),
  trunkDark: hex('#1e1410'),
  trunkMid: hex('#342318'),

  groundShadow: hex('#060c0e'),
  groundDeep: hex('#091213'),
  groundMid: hex('#0f1d1c'),
  groundLit: hex('#152724'),
  groundWarmMoss: hex('#1a2d27'),

  logOutline: hex('#141016'),
  logDark: hex('#2c1a11'),
  logMid: hex('#472c1c'),
  logLit: hex('#694127'),
  logFireEdge: hex('#9e5a31'),
  logEndDark: hex('#735133'),
  logEndMid: hex('#a1754a'),
  logEndLit: hex('#cca170'),

  stoneDark: hex('#262835'),
  stoneMid: hex('#3d4052'),
  stoneLit: hex('#5c5e72'),
  stoneWarm: hex('#825846'),

  fireTip: hex('#c93418'),
  fireOuter: hex('#ea581c'),
  fireMid: hex('#f79326'),
  fireYellow: hex('#fde047'),
  fireCore: hex('#fffbe6'),
  emberHot: [255, 240, 165, 255] as ColorRGBA,
  emberMid: [249, 132, 38, 230] as ColorRGBA,
  emberCool: [195, 58, 24, 165] as ColorRGBA,
};

type CampUnitId = 'knight' | 'barbarian' | 'assassin' | 'archer' | 'mage';

interface CampUnitSpec {
  id: CampUnitId;
  dir: Direction8;
  frameOffset: number;
  calmFrames: HTMLCanvasElement[];
  calmAltFrames?: HTMLCanvasElement[];
  noRoastFrames: HTMLCanvasElement[];
  noRoastAltFrames?: HTMLCanvasElement[];
  frightenedFrames: HTMLCanvasElement[];
  frightenedAltFrames?: HTMLCanvasElement[];
}

interface ThrownStick {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  landY: number;
  bounces: number;
  landedAt: number | null;
}

interface SkyPortalUfoEvent {
  startTime: number;
  entryXFrac: number;
  entryYFrac: number;
  roamDir: -1 | 1;
  roamDuration: number;
  exitMode: 'portal' | 'hazyZoom';
  exitPortalXFrac: number;
  exitPortalYFrac: number;
}

interface LexSneakEvent {
  startTime: number;
  side: -1 | 1;
  yOffset: number;
  sneakDur: number;
  pauseAt: number;
  pauseDur: number;
  scareDur: number;
  fleeDur: number;
}

type RobotScoutKind = 'e403' | 'rzr' | 'strider' | 'exe' | 'z4p';

interface RobotScoutUnit {
  kind: RobotScoutKind;
  side: -1 | 1;
  yOffset: number;
  xStagger: number;
  scale: number;
  hesitateAt: number;
}

interface RobotApproachEvent {
  startTime: number;
  approachDur: number;
  hesitateDur: number;
  waryHoldDur: number;
  retreatDur: number;
  scouts: RobotScoutUnit[];
}

interface Star {
  xFrac: number;
  y: number;
  phase: number;
  speed: number;
  kind: 'dot' | 'cross' | 'blue';
}

interface TreeSprite {
  xFrac: number;
  baseY: number;
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
  phase: number;
  swayAmp: number;
  depth: 'mid' | 'fore';
}

interface Ember {
  xOff: number;
  yOff: number;
  vy: number;
  vxPhase: number;
  life: number;
  maxLife: number;
}

interface Firefly {
  xFrac: number;
  yFrac: number;
  driftPhase: number;
  driftFreqX: number;
  driftFreqY: number;
  driftAmpX: number;
  driftAmpY: number;
  glowPhase: number;
  glowSpeed: number;
  warmTint: boolean;
}

interface PeekingEyes {
  xOffFrac: number;
  baseYOffset: number; // offset from groundY (negative = inside tree gap)
  cycleSec: number;
  phaseSec: number;
  peekSec: number;
  rgb: string;
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  return valueNoise2(x, y) * 0.62 + valueNoise2(x * 2.07 + 13.1, y * 2.07 + 7.7) * 0.38;
}

function gridToCanvas(grid: PixelGrid): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = grid.w;
  c.height = grid.h;
  const ctx = c.getContext('2d')!;
  const img = new ImageData(new Uint8ClampedArray(grid.data), grid.w, grid.h);
  ctx.putImageData(img, 0, 0);
  return c;
}

function createDragonFrames(): HTMLCanvasElement[] {
  const w = 34;
  const h = 18;
  const frames: HTMLCanvasElement[] = [];

  const drawSeg = (g: PixelGrid, x0: number, y0: number, x1: number, y1: number, col: ColorRGBA) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const p = i / steps;
      g.set(Math.round(x0 + (x1 - x0) * p), Math.round(y0 + (y1 - y0) * p), col);
    }
  };

  for (let f = 0; f < 6; f++) {
    const g = new PixelGrid(w, h);
    const bodyBob = [1, 0, 0, -1, -1, 0][f];
    const cy = 9 + bodyBob;

    // Undulating trailing tail with barbed spade tip
    const tailWave = [1, 2, 1, -1, -2, 0][f];
    for (let x = 2; x <= 14; x++) {
      const t = (14 - x) / 12;
      const ty = Math.round(cy + Math.sin(t * 3.1 + f * 0.9) * 1.4 + tailWave * t * 0.45);
      g.set(x, ty, PAL.dragonSil);
      if (x > 8) g.set(x, ty + 1, PAL.dragonSil);
    }
    const tipY = Math.round(cy + Math.sin(3.1 + f * 0.9) * 1.4 + tailWave * 0.45);
    g.set(1, tipY, PAL.dragonSil);
    g.set(0, tipY - 1, PAL.dragonSil);
    g.set(0, tipY + 1, PAL.dragonSil);
    g.set(2, tipY - 1, PAL.dragonSil);

    // Muscular dragon torso + chest
    g.ellipse(18, cy + 1, 5, 2, PAL.dragonSil);
    g.rect(14, cy, 8, 2, PAL.dragonSil);
    // Tucked hind talons
    g.set(14, cy + 3, PAL.dragonSil);
    g.set(13, cy + 4, PAL.dragonSil);

    // Arched neck & horned head facing right
    drawSeg(g, 22, cy, 26, cy - 2, PAL.dragonSil);
    drawSeg(g, 22, cy + 1, 26, cy - 1, PAL.dragonSil);
    drawSeg(g, 26, cy - 2, 28, cy - 3, PAL.dragonSil);
    // Head + snout + open jaw + swept horns
    g.rect(27, cy - 4, 4, 2, PAL.dragonSil);
    g.rect(30, cy - 3, 3, 1, PAL.dragonSil);
    g.rect(29, cy - 2, 3, 1, PAL.dragonSil);
    g.set(26, cy - 5, PAL.dragonSil);
    g.set(25, cy - 6, PAL.dragonSil);
    g.set(28, cy - 5, PAL.dragonRim);
    g.set(27, cy - 4, PAL.dragonRim);

    // Back dorsal spines
    g.set(16, cy - 1, PAL.dragonSil);
    g.set(19, cy - 1, PAL.dragonSil);

    // Sweeping wyvern wings (6-frame beat)
    if (f === 0) {
      // High upstroke
      drawSeg(g, 18, cy, 12, 2, PAL.dragonSil);
      drawSeg(g, 12, 2, 22, 1, PAL.dragonSil);
      drawSeg(g, 19, cy, 22, 2, PAL.dragonSil);
      for (let x = 11; x <= 21; x++) {
        const top = x < 13 ? 2 : 1;
        const bot = Math.round(cy - 1 - (x - 11) * 0.25);
        for (let y = top; y <= bot; y++) {
          if (y === bot && (x % 3 === 0)) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      drawSeg(g, 13, 2, 21, 1, PAL.dragonRim);
    } else if (f === 1) {
      // Upper sweep
      for (let x = 10; x <= 21; x++) {
        const top = Math.round(4 - Math.sin(((x - 10) / 11) * Math.PI) * 1.5);
        const bot = Math.round(cy - (x > 16 ? 0 : 1));
        for (let y = top; y <= bot; y++) {
          if (y === bot && x % 3 === 1 && x < 17) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      drawSeg(g, 12, 3, 20, 3, PAL.dragonRim);
    } else if (f === 2) {
      // Broad gliding spread
      for (let x = 9; x <= 21; x++) {
        const top = Math.round(cy - 3);
        const bot = Math.round(cy + 1);
        for (let y = top; y <= bot; y++) {
          if (y === bot && x < 15 && x % 2 === 0) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      g.set(8, cy - 2, PAL.dragonSil);
      drawSeg(g, 10, cy - 3, 20, cy - 3, PAL.dragonRim);
    } else if (f === 3) {
      // Mid downstroke
      for (let x = 11; x <= 21; x++) {
        const top = cy;
        const bot = Math.round(cy + 4 - (x > 18 ? 1 : 0));
        for (let y = top; y <= bot; y++) {
          if (y === bot && x % 3 === 0) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      g.set(10, cy + 3, PAL.dragonSil);
    } else if (f === 4) {
      // Deep downstroke
      for (let x = 12; x <= 21; x++) {
        const top = cy + 1;
        const bot = Math.min(h - 1, Math.round(cy + 7 - Math.abs(x - 16) * 0.4));
        for (let y = top; y <= bot; y++) {
          if (y === bot && x % 3 === 1) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      g.set(10, cy + 5, PAL.dragonSil);
      g.set(11, cy + 6, PAL.dragonSil);
    } else {
      // Recovery lift
      for (let x = 11; x <= 21; x++) {
        const top = cy - 2;
        const bot = cy + 2;
        for (let y = top; y <= bot; y++) {
          if (y === bot && x < 16 && x % 2 === 1) continue;
          g.set(x, y, PAL.dragonSil);
        }
      }
      drawSeg(g, 12, cy - 2, 20, cy - 2, PAL.dragonRim);
    }

    frames.push(gridToCanvas(g));
  }
  return frames;
}

function createPineTreeSprite(
  seed: number,
  height: number,
  width: number,
  tone: 'farHigh' | 'far' | 'mid' | 'fore',
  fireSide: 'left' | 'right' | 'none'
): HTMLCanvasElement {
  const rand = mulberry32(seed);
  const w = width % 2 === 0 ? width + 1 : width;
  const h = height;
  const g = new PixelGrid(w, h);
  const cx = Math.floor(w / 2);

  const isFar = tone === 'farHigh' || tone === 'far';
  const darkCol = tone === 'farHigh' ? PAL.denseVoid : tone === 'far' ? PAL.denseFar : PAL.treeDark;
  const midCol = tone === 'farHigh' ? PAL.denseFar : tone === 'far' ? PAL.denseDeep : PAL.treeMid;
  const litCol = tone === 'farHigh' ? PAL.denseDeep : tone === 'far' ? PAL.denseMid : PAL.treeLit;
  const tipCol = tone === 'fore' ? PAL.treeMoonTip : tone === 'far' ? PAL.denseLit : litCol;

  const trunkH = Math.max(4, Math.round(h * 0.17));
  const trunkW = Math.max(2, Math.round(w * 0.14));
  for (let y = h - trunkH; y < h; y++) {
    for (let dx = -Math.floor(trunkW / 2); dx <= Math.floor(trunkW / 2); dx++) {
      g.set(cx + dx, y, isFar ? PAL.denseVoid : dx < 0 ? PAL.trunkDark : PAL.trunkMid);
    }
  }

  const canopyTop = 1;
  const canopyBot = h - trunkH + 2;
  const canopyH = canopyBot - canopyTop;
  const tiers = Math.max(3, Math.round(canopyH / 9));

  for (let t = 0; t < tiers; t++) {
    const tFrac = t / Math.max(1, tiers - 1);
    const tierTop = Math.round(canopyTop + t * (canopyH * 0.68 / tiers));
    const tierHeight = Math.round(canopyH / tiers + 4 + tFrac * 3);
    const maxHalf = Math.max(2, Math.round((w * 0.45) * (0.36 + 0.64 * tFrac)));

    for (let dy = 0; dy < tierHeight; dy++) {
      const y = tierTop + dy;
      if (y >= canopyBot) continue;
      const p = dy / Math.max(1, tierHeight - 1);
      const half = Math.max(0, Math.round(maxHalf * p));
      const notch = dy === tierHeight - 1 ? 1 : 0;

      for (let dx = -half; dx <= half; dx++) {
        if (notch && Math.abs(dx) % 3 === 1 && rand() > 0.35) continue;
        const x = cx + dx;
        let col = midCol;
        if (dx < -Math.floor(half * 0.35) || dy > tierHeight - 3) {
          col = darkCol;
        } else if (dx > Math.floor(half * 0.25) || dy <= 2) {
          col = dy <= 1 ? tipCol : litCol;
        }
        if (fireSide === 'right' && dx >= half - 1 && t >= tiers - 2 && dy > 2) {
          col = PAL.treeFireRim;
        } else if (fireSide === 'left' && dx <= -half + 1 && t >= tiers - 2 && dy > 2) {
          col = PAL.treeFireRim;
        }
        g.set(x, y, col);
      }
    }
  }

  // Sharp pine tip
  g.set(cx, 0, tipCol);
  g.set(cx, 1, litCol);

  return gridToCanvas(g);
}

/**
 * Animated flickering pixel campfire (stones + crossed logs + stepped pixel flames)
 */
function drawPixelCampfire(g: PixelGrid, cx: number, cy: number, fireFrame: number) {
  // Ground soot + glowing ember bed
  g.ellipse(cx, cy + 2, 11, 4, PAL.groundDeep);
  g.ellipse(cx, cy + 1, 7, 2.6, PAL.logDark);

  // Crossed charred firewood logs
  for (let dx = -7; dx <= 7; dx++) {
    const yA = cy + Math.round(dx * 0.24);
    const yB = cy - Math.round(dx * 0.24) + 1;
    g.set(cx + dx, yA, Math.abs(dx) < 3 ? PAL.fireOuter : PAL.logMid);
    g.set(cx + dx, yA + 1, PAL.logDark);
    g.set(cx + dx, yB, Math.abs(dx) < 3 ? PAL.fireMid : PAL.logLit);
    g.set(cx + dx, yB + 1, PAL.logDark);
  }

  // Campfire stone ring
  const stones = [
    [-9, 1], [-7, 3], [-3, 4], [1, 4], [5, 3], [8, 1], [-8, -1], [7, -1],
  ];
  for (const [sx, sy] of stones) {
    g.rect(cx + sx - 1, cy + sy - 1, 3, 2, PAL.stoneMid);
    g.set(cx + sx, cy + sy - 1, sy > 0 ? PAL.stoneWarm : PAL.stoneLit);
    g.set(cx + sx - 1, cy + sy, PAL.stoneDark);
  }

  // Flickering layered pixel flames (8 crisp stepped flame shapes)
  const flicker = fireFrame % 8;
  const swayA = [0, 1, 0, -1, 0, 1, -1, 0][flicker];
  const swayB = [-1, 0, 1, 0, -1, 0, 1, 1][flicker];
  const heightBoost = [0, 2, 1, 3, 0, 2, 1, -1][flicker];

  // Outer crimson-orange flame silhouette
  const outerH = 14 + heightBoost;
  for (let dy = 0; dy < outerH; dy++) {
    const t = dy / outerH;
    const half = Math.max(0, Math.round((1 - t * 0.85) * 5.2));
    const offset = Math.round(swayA * t * 1.6);
    for (let dx = -half; dx <= half; dx++) {
      const edge = Math.abs(dx) === half;
      g.set(cx + dx + offset, cy - dy, edge || t > 0.72 ? PAL.fireTip : PAL.fireOuter);
    }
  }
  // Detached floating tip lick
  g.set(cx + swayB, cy - outerH - 1, PAL.fireOuter);
  g.set(cx + swayA, cy - outerH - 3, PAL.fireTip);

  // Mid amber flame tongue
  const midH = 10 + Math.floor(heightBoost * 0.6);
  for (let dy = 0; dy < midH; dy++) {
    const t = dy / midH;
    const half = Math.max(0, Math.round((1 - t * 0.9) * 3.8));
    const offset = Math.round(swayB * t * 1.1);
    for (let dx = -half; dx <= half; dx++) {
      g.set(cx + dx + offset, cy - dy, PAL.fireMid);
    }
  }

  // Bright yellow + white-hot core
  for (let dy = 0; dy < 6; dy++) {
    const half = dy < 3 ? 2 : 1;
    for (let dx = -half; dx <= half; dx++) {
      g.set(cx + dx, cy - dy, dy < 3 && Math.abs(dx) <= 1 ? PAL.fireCore : PAL.fireYellow);
    }
  }
}

export const CampfireTitleScene: React.FC<CampfireTitleSceneProps> = ({
  className = '',
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const interactiveRef = useRef(interactive);

  useEffect(() => {
    interactiveRef.current = interactive;
    if (!interactive && canvasRef.current) {
      canvasRef.current.style.cursor = '';
    }
  }, [interactive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    motionQuery.addEventListener('change', onMotionChange);

    // Build deterministic scene assets once
    const rand = mulberry32(948271);

    const stars: Star[] = Array.from({ length: 82 }, (_, idx) => ({
      xFrac: rand(),
      y: Math.floor(4 + rand() * 88),
      phase: rand() * Math.PI * 2,
      speed: 0.9 + rand() * 2.1,
      kind: idx % 11 === 0 ? 'cross' : idx % 5 === 0 ? 'blue' : 'dot',
    }));

    const embers: Ember[] = Array.from({ length: 24 }, () => ({
      xOff: (rand() - 0.5) * 8,
      yOff: rand() * 44,
      vy: 9 + rand() * 14,
      vxPhase: rand() * Math.PI * 2,
      life: rand(),
      maxLife: 1.4 + rand() * 1.8,
    }));

    const fireflies: Firefly[] = Array.from({ length: 26 }, (_, idx) => {
      // Distribute fireflies around the clearing perimeter, ground & tree canopies (outside central fire column)
      const sideBias = idx % 2 === 0 ? -1 : 1;
      const radialOffset = 0.09 + rand() * 0.29;
      const xFrac = Math.min(0.96, Math.max(0.18, 0.64 + sideBias * radialOffset));
      const yFrac = 0.43 + rand() * 0.51;
      return {
        xFrac,
        yFrac,
        driftPhase: rand() * Math.PI * 2,
        driftFreqX: 0.45 + rand() * 0.55,
        driftFreqY: 0.6 + rand() * 0.65,
        driftAmpX: 3.5 + rand() * 5.5,
        driftAmpY: 2.0 + rand() * 3.5,
        glowPhase: rand() * Math.PI * 2,
        glowSpeed: 1.1 + rand() * 1.4,
        warmTint: idx % 3 === 0,
      };
    });

    // Dark hollows along the rounded clearing rim where nocturnal eyes occasionally pop up and peek
    const peekingEyes: PeekingEyes[] = [
      { xOffFrac: -0.375, baseYOffset: -6, cycleSec: 13.5, phaseSec: 1.8, peekSec: 3.4, rgb: '255, 209, 102' },
      { xOffFrac: -0.285, baseYOffset: -7, cycleSec: 16.0, phaseSec: 7.4, peekSec: 3.6, rgb: '184, 242, 114' },
      { xOffFrac: -0.198, baseYOffset: -5, cycleSec: 12.2, phaseSec: 10.6, peekSec: 3.1, rgb: '255, 224, 130' },
      { xOffFrac: 0.215, baseYOffset: -7, cycleSec: 14.8, phaseSec: 4.5, peekSec: 3.5, rgb: '196, 245, 138' },
      { xOffFrac: 0.305, baseYOffset: -6, cycleSec: 17.5, phaseSec: 13.2, peekSec: 3.3, rgb: '255, 198, 92' },
    ];

    const dragonFrames = createDragonFrames();
    const thrownStickSprite = createThrownMarshmallowSprite();

    // Pre-render Sprite Studio Machines UFO saucer frames (5 rim-light chase frames x 5 bank tilt steps)
    const ufoSprites: HTMLCanvasElement[][] = Array.from({ length: 5 }, (_, tiltIdx) => {
      const tiltStep = (tiltIdx - 2) as -2 | -1 | 0 | 1 | 2;
      return Array.from({ length: 5 }, (_, animF) => drawStandaloneMachineUfo(animF, tiltStep, true));
    });

    // Occasional instances when loading menu: 1, 2, or 3 heroes roast marshmallows pointed toward the fire
    const allUnitIds: CampUnitId[] = ['archer', 'knight', 'mage', 'barbarian', 'assassin'];
    const roastingIds = new Set<CampUnitId>();
    if (Math.random() < 0.65) {
      const roastCount = 1 + Math.floor(Math.random() * 3);
      const shuffled = [...allUnitIds];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      for (let i = 0; i < roastCount; i++) {
        roastingIds.add(shuffled[i]);
      }
    }

    const drawSitUnitFrame = (
      id: CampUnitId,
      dir: Direction8,
      f: number,
      sitOpts?: CampSitOptions
    ): HTMLCanvasElement => {
      switch (id) {
        case 'knight':
          return drawKnightDirectional(dir, 'sit', f, sitOpts);
        case 'barbarian':
          return drawBarbarianDirectional(dir, 'sit', f, sitOpts);
        case 'assassin':
          return drawAssassinDirectional(dir, 'sit', f, sitOpts);
        case 'archer':
          return drawArcherDirectional(dir, 'sit', f, sitOpts);
        case 'mage':
          return drawMageDirectional(dir, 'sit', f, sitOpts);
      }
    };

    const render8Frames = (id: CampUnitId, dir: Direction8, sitOpts: CampSitOptions) =>
      Array.from({ length: 8 }, (_, f) => drawSitUnitFrame(id, dir, f, sitOpts));

    // Pre-render & cache 8-frame Sprite Studio 'sit' sprites (calm, wave, frightened, with/without broom)
    const buildUnitFrames = (id: CampUnitId, dir: Direction8, frameOffset: number): CampUnitSpec => {
      const roast = roastingIds.has(id);
      const isMage = id === 'mage';
      return {
        id,
        dir,
        frameOffset,
        calmFrames: render8Frames(id, dir, { roastMarshmallow: roast, sitReaction: 'calm' }),
        calmAltFrames: isMage
          ? render8Frames(id, dir, { roastMarshmallow: roast, hideSittingBroom: true, sitReaction: 'calm' })
          : undefined,
        noRoastFrames: roast
          ? render8Frames(id, dir, { roastMarshmallow: false, sitReaction: 'calm' })
          : [],
        noRoastAltFrames:
          isMage && roast
            ? render8Frames(id, dir, { roastMarshmallow: false, hideSittingBroom: true, sitReaction: 'calm' })
            : undefined,
        frightenedFrames: render8Frames(id, dir, { roastMarshmallow: false, sitReaction: 'frightened' }),
        frightenedAltFrames: isMage
          ? render8Frames(id, dir, {
              roastMarshmallow: false,
              hideSittingBroom: true,
              sitReaction: 'frightened',
            })
          : undefined,
      };
    };

    const archerUnit = buildUnitFrames('archer', 'S', 2);
    const knightUnit = buildUnitFrames('knight', 'SE', 0);
    const mageUnit = buildUnitFrames('mage', 'SW', 4);
    const barbUnit = buildUnitFrames('barbarian', 'E', 1);
    const assnUnit = buildUnitFrames('assassin', 'W', 5);

    const unitRuntime: Record<
      CampUnitId,
      { hasMarshmallow: boolean; frightStart: number; frightenedUntil: number }
    > = {
      archer: { hasMarshmallow: roastingIds.has('archer'), frightStart: -10, frightenedUntil: -10 },
      knight: { hasMarshmallow: roastingIds.has('knight'), frightStart: -10, frightenedUntil: -10 },
      mage: { hasMarshmallow: roastingIds.has('mage'), frightStart: -10, frightenedUntil: -10 },
      barbarian: { hasMarshmallow: roastingIds.has('barbarian'), frightStart: -10, frightenedUntil: -10 },
      assassin: { hasMarshmallow: roastingIds.has('assassin'), frightStart: -10, frightenedUntil: -10 },
    };

    // Pre-render rotating Mage broom-wand flight sprites (24 angles x 2 orb pulse states)
    const BROOM_ANGLE_STEPS = 24;
    const BROOM_PULSE_STEPS = 2;
    const flyingBroomSprites: HTMLCanvasElement[][] = Array.from({ length: BROOM_ANGLE_STEPS }, (_, aIdx) => {
      const angle = (aIdx / BROOM_ANGLE_STEPS) * Math.PI * 2 - Math.PI;
      return Array.from({ length: BROOM_PULSE_STEPS }, (_, pIdx) =>
        drawMageFlyingBroomSprite(angle, pIdx * 2)
      );
    });

    let logicalW = 340;
    const logicalH = LOGICAL_H;
    let skyMoonCanvas: HTMLCanvasElement | null = null;
    let terrainCanvas: HTMLCanvasElement | null = null;
    let trees: TreeSprite[] = [];
    let skyMask: Uint8Array = new Uint8Array(MAX_LOGICAL_W * logicalH);
    let activeSlice: ImageData | null = null;

    const buildStaticBackdrop = (w: number, h: number) => {
      const skyG = new PixelGrid(w, h);
      const g = new PixelGrid(w, h);
      const isDesktop = w >= 300;
      const focalX = isDesktop ? Math.round(w * 0.655) : Math.round(w * 0.54);
      const groundY = Math.round(h * 0.67);
      const fireY = Math.round(h * 0.785);

      // 1. Stepped night sky with subtle pixel dithering bands
      for (let y = 0; y < groundY; y++) {
        const t = y / groundY;
        const baseCol =
          t < 0.28 ? PAL.skyTop : t < 0.56 ? PAL.skyMid1 : t < 0.82 ? PAL.skyMid2 : PAL.skyHorizon;
        const nextCol =
          t < 0.28 ? PAL.skyMid1 : t < 0.56 ? PAL.skyMid2 : PAL.skyHorizon;
        const edgeBand =
          Math.abs(t - 0.28) < 0.035 || Math.abs(t - 0.56) < 0.035 || Math.abs(t - 0.82) < 0.035;
        for (let x = 0; x < w; x++) {
          const dither = edgeBand && ((x + y) & 1) === 0;
          skyG.set(x, y, dither ? nextCol : baseCol);
        }
      }

      // 2. Moon coordinates (rendered dynamically each frame for eerie pulsating glow & rare spherical rotation)
      const moonX = focalX + Math.round(w * 0.07);
      const moonY = Math.round(h * 0.21);
      const moonR = 23;

      // 3. Far obscured mountain ridge
      for (let x = 0; x < w; x++) {
        const u = (x - focalX) / w;
        const ridge =
          groundY -
          27 -
          Math.round(Math.sin(u * 9.5 + 0.7) * 12 + Math.cos(u * 19.0) * 6 + Math.max(0, 22 - Math.abs(x - (moonX - 32)) * 0.45));
        for (let y = Math.max(8, ridge); y < groundY; y++) {
          skyG.set(x, y, y <= ridge + 1 ? PAL.farMtnRidge : PAL.farMtnBody);
        }
      }

      // 4. Main Mountain Range with soaring sharp pointy summit to the left & a flat cliff ledge for the castle
      const peakX = moonX - 28;
      const peakY = Math.max(12, moonY - 19);
      const ledgeCx = moonX - 7;
      const ledgeStart = ledgeCx - 12;
      const ledgeEnd = ledgeCx + 12;
      const ledgeY = moonY + 13;

      const ridgeYAt = (x: number): number => {
        if (x >= ledgeStart && x <= ledgeEnd) {
          // Flat rock shelf with subtle 1px natural rock character
          return ledgeY + (Math.abs(x - ledgeCx) > 9 ? 1 : 0);
        }
        const cragNoise = Math.round((fbm2(x * 0.22, 3.4) - 0.5) * 4.5);
        if (x > peakX && x < ledgeStart) {
          // Steep jagged descent from the pointy peak down onto the castle's cliff ledge
          const t = (x - peakX) / Math.max(1, ledgeStart - peakX);
          return Math.round(peakY + (ledgeY - peakY) * Math.pow(t, 0.84) + cragNoise * Math.sin(t * Math.PI));
        }

        const dPeak = Math.abs(x - peakX);
        const mainPeak = Math.max(0, (groundY - peakY) - dPeak * 0.92);
        const leftShoulder = Math.max(0, 56 - Math.abs(x - (peakX - 88)) * 0.64);
        const rightDrop =
          x > ledgeEnd
            ? Math.max(0, (groundY - ledgeY) - (x - ledgeEnd) * 0.82)
            : 0;
        const rightShoulder = Math.max(0, 68 - Math.abs(x - (ledgeEnd + 62)) * 0.7);
        const farLeft = Math.max(0, 44 - Math.abs(x - 24) * 0.45);
        const ridgeHeight = Math.max(mainPeak, leftShoulder, rightDrop, rightShoulder, farLeft);
        return Math.round(groundY - ridgeHeight + (dPeak < 3 ? 0 : cragNoise));
      };

      // Mark open sky mask (never overlap moon disc or mountain range/castle)
      skyMask.fill(0);
      for (let y = 0; y < groundY; y++) {
        for (let x = 0; x < w; x++) {
          const inMoon = Math.hypot(x - moonX, y - moonY) <= moonR + 5;
          if (!inMoon && y < ridgeYAt(x) - 2) {
            skyMask[y * w + x] = 1;
          }
        }
      }

      // Draw Mountain with organic faceted crag & rock-cluster shading (no stripe lines!)
      for (let x = 0; x < w; x++) {
        const top = Math.max(peakY, ridgeYAt(x));
        const nextTop = Math.max(peakY, ridgeYAt(x + 1));
        const prevTop = Math.max(peakY, ridgeYAt(x - 1));
        const localSlope = nextTop - prevTop; // positive = facing right (toward Moon)

        for (let y = top; y < groundY; y++) {
          const relY = y - top;
          // Multi-scale rocky crag noise for faceted granite texture
          const macroRock = fbm2(x * 0.085 + 2.1, y * 0.115 + 1.3);
          const facetNoise = fbm2(x * 0.21 + 9.4, y * 0.24 - 3.7);
          const crevice = Math.abs(macroRock - 0.5) < 0.045;
          const sunExposure =
            (x >= peakX ? 0.22 : -0.18) +
            localSlope * 0.11 +
            (macroRock - 0.48) * 0.72 +
            (facetNoise - 0.5) * 0.34 -
            Math.min(0.28, relY * 0.0045);

          let col = PAL.mainMtnBody;
          if (relY === 0) {
            col = localSlope >= 0 || Math.abs(x - peakX) <= 3 || Math.abs(x - ledgeCx) <= 13
              ? PAL.mainMtnRim
              : PAL.mainMtnLit;
          } else if (relY <= 2 && sunExposure > 0.16) {
            col = PAL.mainMtnRim;
          } else if (crevice && relY > 4) {
            col = PAL.mainMtnDark;
          } else if (sunExposure > 0.18) {
            col = PAL.mainMtnLit;
          } else if (sunExposure < -0.14) {
            col = PAL.mainMtnDark;
          }
          g.set(x, y, col);
        }
      }

      // Smooth organic low-lying valley haze (no horizontal scanline stripes!)
      for (let y = moonY + 26; y < groundY - 4; y++) {
        const vNorm = (y - (moonY + 26)) / Math.max(1, groundY - 4 - (moonY + 26));
        const bell = Math.sin(vNorm * Math.PI);
        for (let x = 0; x < w; x++) {
          if (y < ridgeYAt(x)) continue;
          const fogNoise = fbm2(x * 0.042, y * 0.095 + 5.2);
          const density = fogNoise * 0.78 + bell * 0.36;
          if (density > 0.64) {
            g.blend(x, y, density > 0.78 ? PAL.mistBand1 : PAL.mistBand2);
          }
        }
      }

      // 5. Castle Silhouette anchored cleanly onto the mountain cliff ledge, leaving the pointy peak towering to its left
      // Still slightly covers the lower-left face of the Full Moon!
      const cx = ledgeCx;
      const cy = ledgeY;
      // Stepped cliff masonry foundation rooting the castle flush into the mountain rock face
      g.rect(cx - 12, cy - 2, 24, 5, PAL.castleSil);
      g.rect(cx - 10, cy + 2, 20, 3, PAL.castleSil);
      g.rect(cx - 6, cy + 4, 12, 2, PAL.castleSil);
      // Main keep & flanking towers
      g.rect(cx - 11, cy - 6, 22, 6, PAL.castleSil);
      g.rect(cx - 11, cy - 14, 5, 9, PAL.castleSil);
      g.rect(cx - 12, cy - 15, 2, 2, PAL.castleSil);
      g.rect(cx - 9, cy - 15, 2, 2, PAL.castleSil);
      g.rect(cx - 10, cy - 19, 3, 4, PAL.castleSil);
      g.set(cx - 8, cy - 21, PAL.castleSil);
      g.rect(cx - 4, cy - 19, 8, 14, PAL.castleSil);
      g.rect(cx - 5, cy - 21, 2, 2, PAL.castleSil);
      g.rect(cx - 1, cy - 21, 2, 2, PAL.castleSil);
      g.rect(cx + 3, cy - 21, 2, 2, PAL.castleSil);
      g.rect(cx - 3, cy - 24, 6, 5, PAL.castleSil);
      g.rect(cx - 1, cy - 28, 2, 4, PAL.castleSil);
      g.set(cx, cy - 30, PAL.castleSil);
      g.rect(cx + 6, cy - 15, 5, 10, PAL.castleSil);
      g.rect(cx + 7, cy - 19, 3, 4, PAL.castleSil);
      g.set(cx + 8, cy - 22, PAL.castleSil);
      g.rect(cx + 4, cy - 19, 1, 9, PAL.castleEdge);
      g.rect(cx + 10, cy - 15, 1, 8, PAL.castleEdge);
      // Castle window slits are drawn unlit on static terrain so they can flicker dynamically in drawFrame
      g.set(cx - 2, cy - 14, PAL.castleSil);
      g.set(cx + 1, cy - 11, PAL.castleSil);
      g.set(cx + 8, cy - 11, PAL.castleSil);

      // Update skyMask around castle spire too so stars never overlap towers
      for (let sy = Math.max(0, cy - 31); sy <= cy + 4; sy++) {
        for (let sx = Math.max(0, cx - 13); sx <= Math.min(w - 1, cx + 13); sx++) {
          skyMask[sy * w + sx] = 0;
        }
      }

      // 6. Full, dense shadowed back forest spanning the entire horizon (unrounded at the far back!)
      // Plus a separate rounded inner forest rim close to the campfire clearing only.
      const clearRx = isDesktop ? 90 : 68;
      const clearRy = 31;
      const clearingBackY = (x: number) => {
        const dxNorm = Math.min(1.22, Math.abs(x - focalX) / clearRx);
        return Math.round(groundY - 4 + Math.pow(dxNorm, 1.85) * 25);
      };

      const gapXs = peekingEyes.map((e) => Math.round(focalX + e.xOffFrac * w));
      const farForestLayers: Array<{
        baseOffset: number;
        step: number;
        pineW: number;
        baseH: number;
        tone: 'farHigh' | 'far';
      }> = [
        { baseOffset: 25, step: 5, pineW: 9, baseH: 20, tone: 'farHigh' },
        { baseOffset: 17, step: 5, pineW: 11, baseH: 21, tone: 'farHigh' },
        { baseOffset: 9, step: 5, pineW: 13, baseH: 23, tone: 'far' },
        { baseOffset: 1, step: 6, pineW: 15, baseH: 24, tone: 'far' },
      ];

      // 6a. Far-back forest rows follow the natural mountain foothills (full width, NEVER rounded)
      farForestLayers.forEach((layer, layerIdx) => {
        for (let x = -6; x < w + 6; x += layer.step) {
          const foothillRise = Math.round(Math.sin(x * 0.032 + layerIdx) * 2.4 + Math.cos(x * 0.017) * 2.0);
          const layerBaseY = groundY - layer.baseOffset + foothillRise;
          const jitterX = Math.round((hash2(x, layerIdx + 7) - 0.5) * 2.2);
          const pineH = layer.baseH + Math.round(hash2(x + 19, layerIdx) * 8);
          const sp = createPineTreeSprite(
            3000 + layerIdx * 700 + x,
            pineH,
            layer.pineW,
            layer.tone,
            'none'
          );
          const sctx = sp.getContext('2d')!;
          const sdata = sctx.getImageData(0, 0, sp.width, sp.height).data;
          const ox = x + jitterX - Math.floor(sp.width / 2);
          const oy = layerBaseY - sp.height;
          for (let py = 0; py < sp.height; py++) {
            for (let px = 0; px < sp.width; px++) {
              const i = (py * sp.width + px) * 4;
              if (sdata[i + 3] > 128) {
                g.set(ox + px, oy + py, [sdata[i], sdata[i + 1], sdata[i + 2], sdata[i + 3]]);
              }
            }
          }
        }
      });

      // Darken deep back-forest body and fill from the far treeline down to the curved campsite rim
      for (let x = 0; x < w; x++) {
        const edgeY = clearingBackY(x);
        const darkTop = groundY - 22;
        for (let y = darkTop; y < edgeY; y++) {
          const depthFade = Math.min(1, (y - darkTop) / 18);
          if (g.data[(y * w + x) * 4 + 3] === 0) {
            if (y >= groundY - 14) g.set(x, y, PAL.denseVoid);
          } else {
            g.blend(x, y, [3, 6, 9, Math.round(120 + depthFade * 128)]);
          }
        }
      }

      // 6b. Rounded inner dark pine wall ONLY along the edge close to the campfire clearing
      for (let x = Math.max(-4, focalX - Math.round(clearRx * 1.18)); x <= Math.min(w + 4, focalX + Math.round(clearRx * 1.18)); x += 6) {
        if (gapXs.some((gx) => Math.abs(x - gx) <= 4)) continue;
        const wrapEdgeY = clearingBackY(x);
        const pineH = 19 + Math.round(hash2(x + 51, 9) * 6);
        const sp = createPineTreeSprite(6100 + x, pineH, 13, 'far', 'none');
        const sctx = sp.getContext('2d')!;
        const sdata = sctx.getImageData(0, 0, sp.width, sp.height).data;
        const ox = x - Math.floor(sp.width / 2);
        const oy = wrapEdgeY - sp.height;
        for (let py = 0; py < sp.height; py++) {
          for (let px = 0; px < sp.width; px++) {
            const i = (py * sp.width + px) * 4;
            if (sdata[i + 3] > 128) {
              g.set(ox + px, oy + py, [sdata[i], sdata[i + 1], sdata[i + 2], sdata[i + 3]]);
            }
          }
        }
        // Darken inner clearing-rim trees so they blend into forest shadow
        for (let py = Math.max(0, oy + 4); py < wrapEdgeY; py++) {
          for (let px = Math.max(0, ox); px < Math.min(w, ox + sp.width); px++) {
            g.blend(px, py, [3, 6, 9, 138]);
          }
        }
      }

      // 7. Ground Floor — deep forest floor everywhere outside clearing + rounded fire-lit clearing around campsite
      for (let x = 0; x < w; x++) {
        const startY = clearingBackY(x);
        for (let y = startY; y < h; y++) {
          const turfNoise = fbm2(x * 0.055, y * 0.19);
          const shadowNoise = fbm2(x * 0.035 + 11.4, y * 0.14 + 3.2);
          const ell =
            Math.hypot((x - focalX) / clearRx, (y - (fireY - 1)) / clearRy) + (turfNoise - 0.5) * 0.16;
          const rimBand = y - startY < 3 + Math.round((fbm2(x * 0.14, 1.8) - 0.5) * 3);

          let col = PAL.groundDeep;
          if (ell >= 1.12 || rimBand) {
            col = ell >= 1.24 ? PAL.denseVoid : shadowNoise < 0.5 ? PAL.denseFar : PAL.groundShadow;
          } else if (ell < 0.68) {
            col = turfNoise > 0.54 ? PAL.groundWarmMoss : PAL.groundLit;
          } else if (ell < 0.92) {
            col = turfNoise > 0.5 ? PAL.groundLit : PAL.groundMid;
          } else {
            col = turfNoise > 0.52 ? PAL.groundDeep : PAL.groundShadow;
          }

          g.set(x, y, col);
        }
      }

      skyMoonCanvas = gridToCanvas(skyG);
      terrainCanvas = gridToCanvas(g);

      // 8. Build host of surrounding swaying pixel trees curving in a rounded ring around the campfire set
      const clearingTrees: TreeSprite[] = [];
      const treeSpots: Array<{
        xOffFrac: number;
        baseY: number;
        h: number;
        w: number;
        depth: 'mid' | 'fore';
        fireSide: 'left' | 'right' | 'none';
      }> = [
        { xOffFrac: -0.44, baseY: groundY + 11, h: 48, w: 23, depth: 'mid', fireSide: 'right' },
        { xOffFrac: -0.34, baseY: groundY + 4, h: 40, w: 19, depth: 'mid', fireSide: 'right' },
        { xOffFrac: -0.25, baseY: groundY, h: 33, w: 17, depth: 'mid', fireSide: 'right' },
        { xOffFrac: -0.165, baseY: groundY - 2, h: 29, w: 15, depth: 'mid', fireSide: 'none' },
        { xOffFrac: 0.185, baseY: groundY - 1, h: 32, w: 17, depth: 'mid', fireSide: 'left' },
        { xOffFrac: 0.275, baseY: groundY + 3, h: 42, w: 19, depth: 'mid', fireSide: 'left' },
        { xOffFrac: 0.37, baseY: groundY + 10, h: 48, w: 23, depth: 'mid', fireSide: 'left' },
        { xOffFrac: -0.52, baseY: groundY + 22, h: 54, w: 27, depth: 'mid', fireSide: 'none' },
        { xOffFrac: -0.44, baseY: groundY + 36, h: 60, w: 29, depth: 'fore', fireSide: 'right' },
        { xOffFrac: 0.41, baseY: groundY + 36, h: 62, w: 31, depth: 'fore', fireSide: 'left' },
        { xOffFrac: 0.34, baseY: groundY + 56, h: 56, w: 27, depth: 'fore', fireSide: 'left' },
        { xOffFrac: -0.33, baseY: h - 2, h: 52, w: 27, depth: 'fore', fireSide: 'right' },
        { xOffFrac: 0.33, baseY: h - 2, h: 54, w: 27, depth: 'fore', fireSide: 'left' },
      ];

      treeSpots.forEach((spot, i) => {
        const treeXFrac = (focalX + spot.xOffFrac * w) / w;
        if (treeXFrac < -0.05 || treeXFrac > 1.05) return;
        clearingTrees.push({
          xFrac: treeXFrac,
          baseY: spot.baseY,
          w: spot.w,
          h: spot.h,
          canvas: createPineTreeSprite(7100 + i * 97, spot.h, spot.w, spot.depth, spot.fireSide),
          phase: i * 0.85,
          swayAmp: spot.depth === 'fore' ? 1.8 : 1.35,
          depth: spot.depth,
        });
      });

      trees = clearingTrees.sort((a, b) => a.baseY - b.baseY);
    };

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const aspect = rect.width / rect.height;
      logicalW = Math.min(MAX_LOGICAL_W, Math.max(MIN_LOGICAL_W, Math.round(logicalH * aspect)));
      canvas.width = logicalW * SCENE_SCALE;
      canvas.height = logicalH * SCENE_SCALE;
      activeSlice = new ImageData(logicalW, logicalH);
      buildStaticBackdrop(logicalW, logicalH);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    // Pre-allocated offscreen pixel buffer for campfire + embers (upscaled 3x cleanly)
    const fgGrid = new PixelGrid(MAX_LOGICAL_W, logicalH);
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = MAX_LOGICAL_W;
    fgCanvas.height = logicalH;
    const fgCtx = fgCanvas.getContext('2d')!;

    let rafId = 0;
    let lastTime = performance.now();
    const startTimeSec = lastTime / 1000;
    let currentElapsed = 0;
    let hoveredUnitId: CampUnitId | null = null;
    const pointerPos = { clientX: -1, clientY: -1, active: false };
    const thrownSticks: ThrownStick[] = [];

    // On-demand sprite cache for Sprite Studio visitor Easter eggs (Lex & wary Machines robots)
    const visitorSpriteCache = new Map<string, HTMLCanvasElement>();
    const getVisitorSprite = (
      kind: 'lex' | RobotScoutKind,
      dir: Direction8,
      state: AnimState,
      frame: number
    ): HTMLCanvasElement => {
      const maxF = state === 'super' ? 12 : 8;
      const f = ((frame % maxF) + maxF) % maxF;
      const key = `${kind}_${dir}_${state}_${f}`;
      const cached = visitorSpriteCache.get(key);
      if (cached) return cached;
      let sprite: HTMLCanvasElement;
      switch (kind) {
        case 'lex':
          sprite = drawGoblinLexDirectional(dir, state, f);
          break;
        case 'e403':
          sprite = drawE403Directional(dir, state, f, { hasShield: false, hideCarryUfo: true });
          break;
        case 'rzr':
          sprite = drawRzrDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'strider':
          sprite = drawStriderDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'exe':
          sprite = drawExeDirectional(dir, state, f, { hideCarryUfo: true });
          break;
        case 'z4p':
          sprite = drawZ4pDirectional(dir, state, f, { hideCarryUfo: true });
          break;
      }
      visitorSpriteCache.set(key, sprite);
      return sprite;
    };

    const visitorMaskCanvas = document.createElement('canvas');
    visitorMaskCanvas.width = 100;
    visitorMaskCanvas.height = 100;
    const visitorMaskCtx = visitorMaskCanvas.getContext('2d');

    // Occasional sky portal + flying saucer event state
    const spawnSkyUfoEvent = (atTime: number): SkyPortalUfoEvent => {
      const spawnLeft = Math.random() < 0.72;
      return {
        startTime: atTime,
        entryXFrac: spawnLeft ? 0.25 + Math.random() * 0.16 : 0.8 + Math.random() * 0.08,
        entryYFrac: 0.11 + Math.random() * 0.1,
        roamDir: spawnLeft ? 1 : -1,
        roamDuration: 5.6 + Math.random() * 1.8,
        exitMode: Math.random() < 0.5 ? 'portal' : 'hazyZoom',
        exitPortalXFrac: spawnLeft ? 0.42 + Math.random() * 0.14 : 0.28 + Math.random() * 0.14,
        exitPortalYFrac: 0.12 + Math.random() * 0.1,
      };
    };

    let activeUfoEvent: SkyPortalUfoEvent | null = null;
    let nextUfoSpawnTime = 6.2 + Math.random() * 3.8;

    // Easter egg: Lex the Goblin tries sneaking into the campsite, gets scared near the party, and vanishes into darkness
    const spawnLexEvent = (atTime: number): LexSneakEvent => ({
      startTime: atTime,
      side: Math.random() < 0.56 ? -1 : 1,
      yOffset: 10 + Math.random() * 16,
      sneakDur: 3.4 + Math.random() * 1.0,
      pauseAt: 0.44 + Math.random() * 0.16,
      pauseDur: 0.52 + Math.random() * 0.25,
      scareDur: 0.56,
      fleeDur: 1.45,
    });

    let activeLexEvent: LexSneakEvent | null = null;
    let nextLexRoll = Math.random() < 0.18 ? 13.5 + Math.random() * 4.5 : 24.0 + Math.random() * 12.0;

    // Rare Easter egg: Robots slowly try to approach the campsite but keep distance because they are wary of the party
    const ROBOT_KINDS: RobotScoutKind[] = ['e403', 'strider', 'rzr', 'z4p', 'exe'];
    let nextRobotSide: -1 | 1 = -1;
    const spawnRobotEvent = (atTime: number): RobotApproachEvent => {
      const pair = Math.random() < 0.34;
      const firstKind = ROBOT_KINDS[Math.floor(Math.random() * ROBOT_KINDS.length)];
      const secondPool = ROBOT_KINDS.filter((k) => k !== firstKind);
      const secondKind = secondPool[Math.floor(Math.random() * secondPool.length)];
      const baseY = -24 + Math.random() * 16;
      const side = nextRobotSide;
      nextRobotSide = side === -1 ? 1 : -1;
      const scouts: RobotScoutUnit[] = [
        {
          kind: firstKind,
          side,
          yOffset: baseY,
          xStagger: 0,
          scale: 0.88,
          hesitateAt: 0.46 + Math.random() * 0.14,
        },
      ];
      if (pair) {
        // Never allow two robots on the same side at once — pair always flanks from opposite side
        scouts.push({
          kind: secondKind,
          side: side === -1 ? 1 : -1,
          yOffset: -24 + Math.random() * 16,
          xStagger: 6 + Math.random() * 10,
          scale: 0.84,
          hesitateAt: 0.56 + Math.random() * 0.12,
        });
      }
      return {
        startTime: atTime,
        approachDur: 4.6 + Math.random() * 1.4,
        hesitateDur: 0.85,
        waryHoldDur: 2.8 + Math.random() * 1.4,
        retreatDur: 3.1 + Math.random() * 0.9,
        scouts,
      };
    };

    let activeRobotEvent: RobotApproachEvent | null = null;
    let nextRobotRoll = Math.random() < 0.12 ? 18.0 + Math.random() * 6.0 : 32.0 + Math.random() * 16.0;

    const getUnitAnchors = (w: number, h: number) => {
      const isDesktop = w >= 300;
      const focalX = isDesktop ? Math.round(w * 0.655) : Math.round(w * 0.54);
      const fireY = Math.round(h * 0.785);
      const fx3 = focalX * SCENE_SCALE;
      const fy3 = fireY * SCENE_SCALE;
      const spread = isDesktop ? 1 : 0.76;
      return {
        isDesktop,
        focalX,
        fireX: focalX,
        fireY,
        fx3,
        fy3,
        spread,
        anchors: {
          archer: { x: fx3 - 2, y: fy3 - 42, handDx: 8, handDy: -28 },
          knight: { x: fx3 - Math.round(126 * spread), y: fy3 - 8, handDx: 24, handDy: -34 },
          mage: { x: fx3 + Math.round(126 * spread), y: fy3 - 8, handDx: -24, handDy: -34 },
          barbarian: { x: fx3 - Math.round(146 * spread), y: fy3 + 52, handDx: 22, handDy: -34 },
          assassin: { x: fx3 + Math.round(146 * spread), y: fy3 + 52, handDx: -22, handDy: -34 },
        } as Record<CampUnitId, { x: number; y: number; handDx: number; handDy: number }>,
      };
    };

    const triggerUnitHover = (hitId: CampUnitId | null) => {
      const prevHovered = hoveredUnitId;
      hoveredUnitId = hitId;
      canvas.style.cursor = hitId ? 'pointer' : '';
      if (!hitId || reducedMotion || hitId === prevHovered) return;

      const rt = unitRuntime[hitId];
      if (currentElapsed < rt.frightenedUntil) return;

      // Startled stagger on hover (and accidentally fling away marshmallow stick if holding one)
      rt.frightStart = currentElapsed;
      rt.frightenedUntil = currentElapsed + 0.94;
      if (!rt.hasMarshmallow) return;

      rt.hasMarshmallow = false;

      const layout = getUnitAnchors(logicalW, logicalH);
      const anchor = layout.anchors[hitId];
      const awaySign = anchor.x < layout.fx3 - 12 ? -1 : anchor.x > layout.fx3 + 12 ? 1 : Math.random() < 0.5 ? -1 : 1;
      thrownSticks.push({
        x: anchor.x + anchor.handDx,
        y: anchor.y + anchor.handDy,
        vx: awaySign * (112 + Math.random() * 44),
        vy: -(168 + Math.random() * 48),
        angle: awaySign * 0.4,
        vAngle: awaySign * (11.5 + Math.random() * 4),
        landY: Math.min(logicalH * SCENE_SCALE - 10, anchor.y + 12 + Math.random() * 10),
        bounces: 0,
        landedAt: null,
      });
    };

    const evaluateHover = (clientX: number, clientY: number, target: EventTarget | null) => {
      if (!interactiveRef.current) {
        triggerUnitHover(null);
        return;
      }
      if (target instanceof Element && target.closest('.title-menu, button, nav')) {
        triggerUnitHover(null);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        triggerUnitHover(null);
        return;
      }
      const sx = ((clientX - rect.left) / rect.width) * canvas.width;
      const sy = ((clientY - rect.top) / rect.height) * canvas.height;
      const layout = getUnitAnchors(logicalW, logicalH);

      // Front-to-back hit-testing matching visual draw order
      const hitOrder: CampUnitId[] = ['barbarian', 'assassin', 'knight', 'mage', 'archer'];
      let matched: CampUnitId | null = null;
      for (const id of hitOrder) {
        const a = layout.anchors[id];
        if (Math.abs(sx - a.x) <= 27 && sy >= a.y - 76 && sy <= a.y + 12) {
          matched = id;
          break;
        }
      }
      triggerUnitHover(matched);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerPos.clientX = e.clientX;
      pointerPos.clientY = e.clientY;
      pointerPos.active = true;
      evaluateHover(e.clientX, e.clientY, e.target);
    };

    const onPointerClear = () => {
      pointerPos.active = false;
      triggerUnitHover(null);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', onPointerClear);
    document.addEventListener('mouseleave', onPointerClear);

    const drawSkyPortal = (
      cx: number,
      cy: number,
      openFrac: number,
      t: number,
      flashBoost = 0,
      dirSign: -1 | 1 = 1
    ) => {
      if (openFrac <= 0.04) return;
      // Smaller, foreshortened, jagged-breached spacetime rift matching the battlefield Time Portal (never a smooth full circle)
      const rx = Math.max(2, Math.round(5.4 * openFrac));
      const ry = Math.max(3, Math.round(8.6 * openFrac));

      ctx.save();
      // Tight oblique teal aura (compressed horizontally like the 3/4 battlefield portal)
      const haloRx = (rx + 5.5) * SCENE_SCALE;
      const haloRy = (ry + 7.5) * SCENE_SCALE;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.72, 1.0);
      const haloR = haloRy;
      const haloGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, haloR);
      haloGrad.addColorStop(0, `rgba(94, 234, 212, ${(0.38 + flashBoost * 0.24).toFixed(2)})`);
      haloGrad.addColorStop(0.5, `rgba(20, 184, 166, ${(0.16 + flashBoost * 0.12).toFixed(2)})`);
      haloGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, haloRx / 0.72, haloRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Jagged, non-circular breached spacetime rift (3/4 oblique slant + broken upper-crown bite + torn perimeter)
      for (let py = -ry - 1; py <= ry + 1; py++) {
        for (let px = -rx - 1; px <= rx + 1; px++) {
          const sx = (px * dirSign) / Math.max(1, rx * 0.88);
          const sy = (py + px * dirSign * 0.16) / Math.max(1, ry);
          const ang = Math.atan2(sy, sx);

          // Asymmetric broken crown breach & jagged notched edges so it never reads as a full circle
          const breachGap = ang > -1.85 && ang < -0.92 && sy < -0.35;
          if (breachGap) continue;

          const jag =
            Math.sin(ang * 5 + t * 2.2) * 0.09 +
            Math.cos(ang * 3 - 0.8) * 0.08 +
            (((px * 7 + py * 11) & 3) - 1.5) * 0.035;
          const d = Math.hypot(sx, sy);
          const edgeLimit = (ang > 1.35 && ang < 2.25 ? 0.84 : 0.98) + jag;
          if (d > edgeLimit) continue;

          const rn = d / Math.max(0.25, edgeLimit);
          const swirlVal = Math.sin(ang * 3 - rn * 6.5 + t * 7.2 * dirSign);
          const arcWave = Math.cos(ang * 2 + rn * 4.4 - t * 5.4 * dirSign);

          let col = '#16142A'; // dead navy interior pocket matching timePortalSprite.ts
          if (rn < 0.24) {
            col = flashBoost > 0.35 ? '#E2FFFC' : '#5EEAD4';
          } else if (rn > edgeLimit - 0.16) {
            col = swirlVal > 0.1 ? '#5EEAD4' : swirlVal > -0.35 ? '#2EE6D0' : '#14B8A6';
          } else if (swirlVal > 0.38) {
            col = rn < 0.5 ? '#E2FFFC' : '#5EEAD4';
          } else if (swirlVal > -0.08) {
            col = '#2EE6D0';
          } else if (arcWave > 0.15) {
            col = '#14B8A6';
          } else {
            col = '#1C2536';
          }

          ctx.fillStyle = col;
          ctx.fillRect(
            Math.round(cx + px * SCENE_SCALE),
            Math.round(cy + py * SCENE_SCALE),
            SCENE_SCALE,
            SCENE_SCALE
          );
        }
      }

      // Streaming plasma spark streaks spilling outward (echoing timePortalSprite active streaks)
      for (let s = 0; s < 3; s++) {
        const phase = ((t * 4.5 + s * 0.33) % 1);
        const sxOff = Math.round(dirSign * (rx * 0.4 + phase * (rx + 5)) * SCENE_SCALE);
        const syOff = Math.round(((s - 1) * (ry * 0.45) + Math.sin(t * 6 + s) * 1.5) * SCENE_SCALE);
        ctx.fillStyle = phase < 0.35 ? '#E2FFFC' : '#2EE6D0';
        ctx.fillRect(cx + sxOff, cy + syOff, SCENE_SCALE * (phase < 0.5 ? 2 : 1), SCENE_SCALE);
      }
      ctx.restore();
    };

    // Offscreen 48x48 Moon sphere canvas for spherical rotation & rare H.I.M. eyes easter egg
    const MOON_SIZE = 48;
    const MOON_R = 23;
    const moonGrid = new PixelGrid(MOON_SIZE, MOON_SIZE);
    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = MOON_SIZE;
    moonCanvas.height = MOON_SIZE;
    const moonCtx = moonCanvas.getContext('2d')!;
    const moonImg = new ImageData(MOON_SIZE, MOON_SIZE);
    let lastMoonKey = '';

    // Spherical craters + H.I.M. crimson eyes tucked on the hidden far hemisphere
    const LUNAR_CRATERS = [
      { lon: 0.24, lat: -0.22, r: 0.145, rxScale: 1.15 },
      { lon: -0.37, lat: 0.18, r: 0.175, rxScale: 1.2 },
      { lon: 0.14, lat: 0.36, r: 0.12, rxScale: 1.15 },
      { lon: 0.46, lat: 0.13, r: 0.065, rxScale: 1.0 },
      { lon: 0.92, lat: -0.34, r: 0.11, rxScale: 1.0 },
    ];
    const HIM_DARK: ColorRGBA = [158, 19, 36, 255];
    const HIM_MID: ColorRGBA = [216, 30, 50, 255];
    const HIM_RED: ColorRGBA = [255, 42, 58, 255];
    const HIM_GLOW: ColorRGBA = [255, 110, 122, 255];
    const HIM_PUPIL: ColorRGBA = [255, 214, 220, 255];
    const HIM_SPEC: ColorRGBA = [255, 242, 245, 255];
    const HIM_SOCKET: ColorRGBA = [26, 6, 14, 255];
    const VOID_CORE: ColorRGBA = [6, 5, 11, 255];
    const VOID_CRATER: ColorRGBA = [11, 10, 19, 255];
    const VOID_RIM: ColorRGBA = [22, 18, 34, 255];

    const mixColor = (a: ColorRGBA, b: ColorRGBA, tMix: number): ColorRGBA => [
      Math.round(a[0] + (b[0] - a[0]) * tMix),
      Math.round(a[1] + (b[1] - a[1]) * tMix),
      Math.round(a[2] + (b[2] - a[2]) * tMix),
      255,
    ];

    const renderMoonSphere = (rotLon: number, darkMorph: number, eyeOpen: number, eyeAnger: number) => {
      const key = `${rotLon.toFixed(3)}_${darkMorph.toFixed(2)}_${eyeOpen.toFixed(2)}_${eyeAnger.toFixed(2)}`;
      if (key === lastMoonKey) return;
      lastMoonKey = key;

      moonGrid.data.fill(0);
      const mc = MOON_SIZE / 2;
      const cosR = Math.cos(rotLon);
      const sinR = Math.sin(rotLon);

      for (let py = 0; py < MOON_SIZE; py++) {
        const dy = (py + 0.5 - mc) / MOON_R;
        for (let px = 0; px < MOON_SIZE; px++) {
          const dx = (px + 0.5 - mc) / MOON_R;
          const r2 = dx * dx + dy * dy;
          if (r2 > 1.0) continue;

          const dz = Math.sqrt(Math.max(0, 1.0 - r2));
          // Rotate sphere so rotLon turning 0 -> Math.PI brings the hidden far hemisphere straight toward the viewer
          const sx = dx * cosR + dz * sinR;
          const sz = -dx * sinR + dz * cosR;
          const sy = dy;

          const lon = Math.atan2(sx, sz);
          const lat = Math.asin(Math.max(-1, Math.min(1, sy)));

          // Base lunar lighting (bright upper-left cream highlight transitioning to pale gold rim)
          const illu = dx * -0.28 + dy * -0.28 + dz * 0.9;
          let col: ColorRGBA =
            r2 > 0.87 || illu < 0.48 ? PAL.moonEdge : illu > 0.72 ? PAL.moonHi : PAL.moonMid;

          // Subtle rotating lunar craters
          let isCrater = false;
          for (const cr of LUNAR_CRATERS) {
            const dLon = (lon - cr.lon) / cr.rxScale;
            const dLat = lat - cr.lat;
            const d = Math.hypot(dLon, dLat);
            if (d < cr.r) {
              col = lon > 0.75 ? [142, 132, 102, 255] : PAL.moonCrater;
              isCrater = true;
              break;
            }
          }

          // Smoothly morph the rotating moon surface into void-black obsidian
          if (darkMorph > 0.01) {
            const darkTarget: ColorRGBA =
              r2 > 0.86
                ? eyeOpen > 0.25
                  ? mixColor(VOID_RIM, HIM_SOCKET, Math.min(0.65, eyeOpen * 0.65))
                  : VOID_RIM
                : isCrater
                ? VOID_CRATER
                : VOID_CORE;
            col = mixColor(col, darkTarget, darkMorph);
          }

          // H.I.M.'s SINGLE giant menacing crimson eye on the exact far pole (sz < 0), staring directly at the player
          if (eyeOpen > 0.02 && sz < -0.05) {
            const backLon = Math.atan2(-sx, -sz);
            const eyeRx = 0.68;
            const eyeRy = 0.42 * eyeOpen;
            const eyeLat = -0.12;
            const u = backLon / eyeRx;
            const aU = Math.abs(u);

            if (aU <= 1.24) {
              const v = lat - eyeLat;
              const arch = Math.max(0, 1 - u * u);
              // Angry expression conveyed purely through the eye's own upper-lid scowl dip and tense lower lid
              const upperScowl = eyeAnger * 0.68 * Math.max(0, 1 - aU * 1.55);
              const upperOpen = Math.max(0.06, arch * (1 - eyeAnger * 0.08) - upperScowl);
              const lowerOpen = arch * (1 - eyeAnger * 0.28);
              const topEdge = -eyeRy * upperOpen;
              const botEdge = eyeRy * lowerOpen;

              const pad = 0.045;
              if (aU > 0.98) {
                if (v >= topEdge - pad * 0.45 && v <= botEdge + pad * 0.45) {
                  col = HIM_SOCKET;
                }
              } else if (v >= topEdge - pad && v <= botEdge + pad) {
                if (v < topEdge || v > botEdge) {
                  col = HIM_SOCKET;
                } else {
                  const edgeDist = Math.min(v - topEdge, botEdge - v);
                  const openSpan = Math.max(0.02, botEdge - topEdge);
                  const midV = (topEdge + botEdge) * 0.5;
                  const pU = Math.abs(backLon); // dead-center staring straight at the player
                  const pV = Math.abs(v - midV);
                  const slitHalfH = openSpan * 0.41;
                  const tSlit = pV / Math.max(0.01, slitHalfH);
                  const slitBaseW = 0.066 - eyeAnger * 0.024;
                  const slitHalfW = tSlit > 0.72 ? slitBaseW * 0.52 : slitBaseW;

                  if (eyeOpen < 0.28) {
                    col = edgeDist < 0.03 ? HIM_DARK : HIM_MID;
                  } else if (pU <= slitHalfW && pV <= slitHalfH) {
                    col = pV < 0.036 && backLon <= 0 ? HIM_SPEC : HIM_PUPIL;
                  } else if (pU <= slitHalfW + 0.048 && pV <= slitHalfH + 0.03) {
                    col = eyeAnger > 0.5 && pU <= slitHalfW + 0.024 ? HIM_PUPIL : HIM_GLOW;
                  } else if (edgeDist < 0.042) {
                    col = HIM_DARK;
                  } else if (edgeDist < 0.088) {
                    col = HIM_MID;
                  } else {
                    col = eyeAnger > 0.45 && edgeDist > 0.14 ? HIM_GLOW : HIM_RED;
                  }

                  // Crisp specular glint inside the giant crimson iris
                  if (eyeOpen >= 0.48) {
                    const specU = backLon - -0.22;
                    const specV = v - (midV - openSpan * 0.19);
                    if (Math.abs(specU) <= 0.045 && Math.abs(specV) <= 0.042) {
                      col = HIM_SPEC;
                    }
                  }
                }
              }
            }
          }

          moonGrid.set(px, py, col);
        }
      }

      moonImg.data.set(moonGrid.data);
      moonCtx.putImageData(moonImg, 0, 0);
    };

    // Very rare H.I.M. Moon eclipse-turn easter egg schedule
    let activeMoonEggStart: number | null = null;
    const MOON_EGG_DUR = 11.6;
    let nextMoonEggRoll = Math.random() < 0.06 ? 12.0 : 28.0 + Math.random() * 14.0;

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = reducedMotion ? 0 : now / 1000;
      const elapsed = Math.max(0, t - startTimeSec);
      currentElapsed = elapsed;

      if (!skyMoonCanvas || !terrainCanvas) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }

      const w = logicalW;
      const h = logicalH;
      const layout = getUnitAnchors(w, h);
      const { isDesktop, focalX, fireX, fireY, fx3, fy3, spread, anchors } = layout;

      // 1. Draw pre-baked night sky and far mountain ridge (3x crisp)
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w * SCENE_SCALE, h * SCENE_SCALE);
      ctx.drawImage(skyMoonCanvas, 0, 0, w, h, 0, 0, w * SCENE_SCALE, h * SCENE_SCALE);

      // 2. Twinkling stars strictly in unobstructed night sky
      for (const s of stars) {
        const sx = Math.round(s.xFrac * w);
        if (sx < 0 || sx >= w || s.y < 0 || s.y >= h || !skyMask[s.y * w + sx]) continue;
        const twinkle = reducedMotion ? 0.8 : 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
        if (twinkle < 0.25) continue;
        const col =
          s.kind === 'blue'
            ? `rgba(${PAL.starBlue[0]},${PAL.starBlue[1]},${PAL.starBlue[2]},${(twinkle * 0.85).toFixed(2)})`
            : twinkle > 0.72
            ? `rgba(${PAL.starBright[0]},${PAL.starBright[1]},${PAL.starBright[2]},${twinkle.toFixed(2)})`
            : `rgba(${PAL.starDim[0]},${PAL.starDim[1]},${PAL.starDim[2]},${(twinkle * 0.65).toFixed(2)})`;
        ctx.fillStyle = col;
        ctx.fillRect(sx * SCENE_SCALE, s.y * SCENE_SCALE, SCENE_SCALE, SCENE_SCALE);
        if (s.kind === 'cross' && twinkle > 0.78) {
          ctx.fillRect((sx - 1) * SCENE_SCALE, s.y * SCENE_SCALE, SCENE_SCALE * 3, SCENE_SCALE);
          ctx.fillRect(sx * SCENE_SCALE, (s.y - 1) * SCENE_SCALE, SCENE_SCALE, SCENE_SCALE * 3);
        }
      }

      // 2b. Eerie slowly pulsating moon glow + turning black-morphing Full Moon with H.I.M.'s single crimson eye
      const moonX = focalX + Math.round(w * 0.07);
      const moonY = Math.round(h * 0.21);
      const mx3 = moonX * SCENE_SCALE;
      const my3 = moonY * SCENE_SCALE;

      let rotLon = 0;
      let darkMorph = 0;
      let eyeOpen = 0;
      let eyeAnger = 0;
      if (!reducedMotion) {
        if (activeMoonEggStart === null && elapsed >= nextMoonEggRoll) {
          if (elapsed < 14.0 || Math.random() < 0.14) {
            activeMoonEggStart = elapsed;
          } else {
            nextMoonEggRoll = elapsed + 28.0 + Math.random() * 14.0;
          }
        }
        if (activeMoonEggStart !== null) {
          const eAge = elapsed - activeMoonEggStart;
          if (eAge >= MOON_EGG_DUR) {
            activeMoonEggStart = null;
            nextMoonEggRoll = elapsed + 48.0 + Math.random() * 24.0;
          } else {
            const p = eAge / MOON_EGG_DUR;
            const smooth = (a: number, b: number, x: number) => {
              const s = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
              return s * s * (3 - 2 * s);
            };
            // Slowly turn 180° while morphing to void-black, hold, then turn back while restoring the moon
            const turn = smooth(0.0, 0.28, p) * (1 - smooth(0.74, 1.0, p));
            rotLon = turn * Math.PI;
            darkMorph = smooth(0.02, 0.26, p) * (1 - smooth(0.74, 0.98, p));
            // Giant crimson eye opens staring straight at the player, then narrows angrily before shutting
            eyeOpen = smooth(0.24, 0.38, p) * (1 - smooth(0.68, 0.78, p));
            eyeAnger = smooth(0.46, 0.56, p) * (1 - smooth(0.67, 0.75, p));
          }
        }
      }

      // Slow eerie lunar glow breathing cycle (~8.7s period) + ominous eclipse crimson aura during H.I.M. gaze
      const moonPulse = reducedMotion
        ? 0.5
        : 0.5 + 0.42 * Math.sin(t * 0.72) + 0.08 * Math.sin(t * 1.65 + 0.8);
      const moonGlowR = (MOON_R + 28 + moonPulse * 11) * SCENE_SCALE;
      const moonGlow = ctx.createRadialGradient(mx3, my3, MOON_R * SCENE_SCALE * 0.72, mx3, my3, moonGlowR);
      if (darkMorph > 0.03 || eyeOpen > 0.03) {
        const paleFade = Math.max(0, 1 - darkMorph);
        const crimsonGlow = (0.14 * eyeOpen + 0.14 * eyeAnger).toFixed(2);
        moonGlow.addColorStop(
          0,
          `rgba(${Math.round(248 * paleFade + 150 * (1 - paleFade))}, ${Math.round(238 * paleFade + 18 * (1 - paleFade))}, ${Math.round(192 * paleFade + 34 * (1 - paleFade))}, ${(0.24 * paleFade + 0.22 * eyeOpen).toFixed(2)})`
        );
        moonGlow.addColorStop(0.35, `rgba(216, 30, 50, ${crimsonGlow})`);
        moonGlow.addColorStop(0.7, `rgba(120, 44, 72, ${(0.08 * darkMorph + 0.08 * eyeAnger).toFixed(2)})`);
        moonGlow.addColorStop(1, 'rgba(120, 44, 72, 0)');
      } else {
        moonGlow.addColorStop(0, `rgba(248, 238, 192, ${(0.24 + moonPulse * 0.12).toFixed(2)})`);
        moonGlow.addColorStop(0.36, `rgba(212, 206, 176, ${(0.12 + moonPulse * 0.07).toFixed(2)})`);
        moonGlow.addColorStop(0.72, `rgba(154, 182, 226, ${(0.06 + moonPulse * 0.045).toFixed(2)})`);
        moonGlow.addColorStop(1, 'rgba(154, 182, 226, 0)');
      }
      ctx.save();
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(mx3, my3, moonGlowR, 0, Math.PI * 2);
      ctx.fill();

      renderMoonSphere(rotLon, darkMorph, eyeOpen, eyeAnger);
      ctx.drawImage(
        moonCanvas,
        (moonX - MOON_SIZE / 2) * SCENE_SCALE,
        (moonY - MOON_SIZE / 2) * SCENE_SCALE,
        MOON_SIZE * SCENE_SCALE,
        MOON_SIZE * SCENE_SCALE
      );
      ctx.restore();

      // 3. Periodic Dragon Silhouette gliding across the moonlit sky (behind main peak/castle!)
      const dragonCycleSec = 19;
      const dragonFlightSec = 8.4;
      const cycleIndex = Math.floor(t / dragonCycleSec);
      const cyclePos = t % dragonCycleSec;
      if (reducedMotion || cyclePos < dragonFlightSec) {
        const p = reducedMotion ? 0.52 : cyclePos / dragonFlightSec;
        const flyRight = cycleIndex % 2 === 1;
        const startX = flyRight ? -38 : w + 38;
        const endX = flyRight ? w + 38 : -38;
        const dragonX = Math.round(startX + (endX - startX) * p);
        const baseSkyY = Math.round(h * (flyRight ? 0.14 : 0.19));
        const dragonY = Math.round(baseSkyY + Math.sin(p * Math.PI * 2.2) * 6);
        const wingFrame = reducedMotion ? 2 : Math.floor(t * 7.5) % dragonFrames.length;
        const frameCanvas = dragonFrames[wingFrame];
        const dw = frameCanvas.width;
        const dh = frameCanvas.height;

        ctx.save();
        if (!flyRight) {
          ctx.translate((dragonX + dw * 0.5) * SCENE_SCALE, dragonY * SCENE_SCALE);
          ctx.scale(-1, 1);
          ctx.drawImage(frameCanvas, Math.round((-dw * 0.5) * SCENE_SCALE), 0, dw * SCENE_SCALE, dh * SCENE_SCALE);
        } else {
          ctx.drawImage(frameCanvas, dragonX * SCENE_SCALE, dragonY * SCENE_SCALE, dw * SCENE_SCALE, dh * SCENE_SCALE);
        }
        ctx.restore();
      }

      // 3b. Occasional Sky Portal + Machines Flying Saucer roaming & exiting (re-entering forced portal or hazy hyper-zoom)
      if (!reducedMotion) {
        if (!activeUfoEvent && elapsed >= nextUfoSpawnTime) {
          activeUfoEvent = spawnSkyUfoEvent(elapsed);
        }

        if (activeUfoEvent) {
          const ev = activeUfoEvent;
          const age = elapsed - ev.startTime;
          const tPortalOpen = 0.85;
          const tEmerge = 0.6;
          const tRoamEnd = tPortalOpen + tEmerge + ev.roamDuration;
          const tExitDur = ev.exitMode === 'portal' ? 2.15 : 1.15;
          const totalDur = tRoamEnd + tExitDur;

          if (age >= totalDur) {
            activeUfoEvent = null;
            nextUfoSpawnTime = elapsed + 13.5 + Math.random() * 9.5;
          } else {
            const pX = ev.entryXFrac * w * SCENE_SCALE;
            const pY = ev.entryYFrac * h * SCENE_SCALE;

            // Entry portal fades open then closes neatly once UFO clears it
            if (age < tPortalOpen + tEmerge + 0.55) {
              let openFrac = 1;
              if (age < tPortalOpen) {
                openFrac = Math.min(1, age / (tPortalOpen * 0.65));
              } else if (age > tPortalOpen + tEmerge) {
                openFrac = Math.max(0, 1 - (age - tPortalOpen - tEmerge) / 0.55);
              }
              drawSkyPortal(pX, pY, openFrac, t, age < tPortalOpen ? 0.5 : 0, ev.roamDir);
            }

            // Compute UFO trajectory across emerge -> roam -> exit
            const roamPos = (rtSec: number): { x: number; y: number; tiltVx: number } => {
              const rp = Math.max(0, Math.min(1, rtSec / ev.roamDuration));
              const sweep = Math.sin(rp * Math.PI * 1.15) * (w * 0.24 * SCENE_SCALE) * ev.roamDir;
              const fig8 = Math.sin(rp * Math.PI * 3.1) * (w * 0.08 * SCENE_SCALE);
              const x = pX + sweep + fig8;
              const y = pY + Math.sin(rp * Math.PI * 2.3) * 28 + Math.cos(rp * Math.PI * 4.2) * 10;
              const dtStep = 0.04;
              const rp2 = Math.min(1, (rtSec + dtStep) / ev.roamDuration);
              const sweep2 = Math.sin(rp2 * Math.PI * 1.15) * (w * 0.24 * SCENE_SCALE) * ev.roamDir;
              const fig8_2 = Math.sin(rp2 * Math.PI * 3.1) * (w * 0.08 * SCENE_SCALE);
              return { x, y, tiltVx: sweep2 + fig8_2 - (sweep + fig8) };
            };

            const ufoDrawBase = 52;
            const ufoFrame = Math.floor(t * 10) % 5;

            if (age >= tPortalOpen * 0.68) {
              let ux = pX;
              let uy = pY;
              let uScaleFactor = 1;
              let tiltStep: -2 | -1 | 0 | 1 | 2 = 0;
              let beamAlpha = 1;

              if (age < tPortalOpen + tEmerge) {
                const em = (age - tPortalOpen * 0.68) / (tPortalOpen * 0.32 + tEmerge);
                const ease = 1 - Math.pow(1 - Math.min(1, em), 2);
                uScaleFactor = 0.18 + 0.82 * ease;
                ux = pX;
                uy = pY + Math.sin(ease * Math.PI) * -4;
                beamAlpha = Math.max(0, (ease - 0.45) / 0.55) * 0.9;
              } else if (age < tRoamEnd) {
                const pos = roamPos(age - (tPortalOpen + tEmerge));
                ux = pos.x;
                uy = pos.y;
                tiltStep =
                  pos.tiltVx > 3.5 ? 2 : pos.tiltVx > 1.1 ? 1 : pos.tiltVx < -3.5 ? -2 : pos.tiltVx < -1.1 ? -1 : 0;
                beamAlpha = 0.88 + 0.12 * Math.sin(t * 4.2);
              } else {
                const endRoam = roamPos(ev.roamDuration);
                const exAge = age - tRoamEnd;
                const exP = Math.min(1, exAge / tExitDur);

                if (ev.exitMode === 'portal') {
                  const epX = Math.max(26 * SCENE_SCALE, Math.min((w - 22) * SCENE_SCALE, endRoam.x + ev.roamDir * 78));
                  const epY = Math.max(24, endRoam.y - 12);
                  const exitFace: -1 | 1 = epX >= endRoam.x ? -1 : 1;

                  if (exP < 0.45) {
                    // Hover and blast cyan pulse beam forward to force-open exit portal!
                    const charge = exP / 0.45;
                    ux = endRoam.x + Math.sin(t * 28) * 1.2;
                    uy = endRoam.y;
                    tiltStep = epX >= ux ? 1 : -1;
                    beamAlpha = Math.max(0, 1 - charge * 1.5);
                    const portalOpen = Math.max(0, (charge - 0.18) / 0.82);

                    ctx.save();
                    ctx.strokeStyle = `rgba(94, 234, 212, ${(0.75 * Math.sin(charge * Math.PI)).toFixed(2)})`;
                    ctx.lineWidth = SCENE_SCALE;
                    ctx.beginPath();
                    ctx.moveTo(ux, uy);
                    ctx.lineTo(ux + (epX - ux) * Math.min(1, charge * 1.4), uy + (epY - uy) * Math.min(1, charge * 1.4));
                    ctx.stroke();
                    ctx.restore();

                    drawSkyPortal(epX, epY, portalOpen, t, 0.85, exitFace);
                  } else if (exP < 0.84) {
                    // Bank and dive straight into the forced portal
                    const dive = (exP - 0.45) / 0.39;
                    const easeDive = dive * dive;
                    ux = endRoam.x + (epX - endRoam.x) * easeDive;
                    uy = endRoam.y + (epY - endRoam.y) * easeDive;
                    tiltStep = epX >= endRoam.x ? 2 : -2;
                    uScaleFactor = Math.max(0.14, 1 - dive * 0.86);
                    beamAlpha = 0;
                    drawSkyPortal(epX, epY, 1, t, 0.6, exitFace);
                  } else {
                    // Exit portal snaps shut cleanly
                    const shut = 1 - (exP - 0.84) / 0.16;
                    uScaleFactor = 0;
                    beamAlpha = 0;
                    drawSkyPortal(epX, epY, Math.max(0, shut), t, 0.4, exitFace);
                  }
                } else {
                  // Exit Mode B: Zooms offscreen in a hazy, ghostly cyan streak!
                  const prep = Math.min(1, exP / 0.22);
                  const zoom = Math.max(0, (exP - 0.22) / 0.78);
                  const dirSign = ev.roamDir;
                  const accel = zoom * zoom * zoom;
                  const maxDist = (w * 0.95) * SCENE_SCALE;
                  ux = endRoam.x - dirSign * (1 - zoom) * (prep * 12) + dirSign * accel * maxDist;
                  uy = endRoam.y - accel * 86;
                  tiltStep = dirSign > 0 ? 2 : -2;
                  uScaleFactor = Math.max(0.55, 1 - zoom * 0.35);
                  beamAlpha = Math.max(0, 1 - exP / 0.2);

                  if (zoom > 0) {
                    // Translucent hazy afterimages & blur streaks trailing behind the zooming saucer
                    const streakSprites = ufoSprites[tiltStep + 2][ufoFrame];
                    for (let ghost = 6; ghost >= 1; ghost--) {
                      const gz = Math.max(0, zoom - ghost * 0.042);
                      const ga = gz * gz * gz;
                      const gx = endRoam.x + dirSign * ga * maxDist;
                      const gy = endRoam.y - ga * 86;
                      const alpha = Math.max(0, (0.38 - ghost * 0.048) * (1 - zoom * 0.45));
                      if (alpha <= 0.02) continue;
                      ctx.save();
                      ctx.globalAlpha = alpha;
                      ctx.fillStyle = 'rgba(165, 243, 252, 0.38)';
                      ctx.fillRect(
                        Math.round(gx - dirSign * ghost * 14),
                        Math.round(gy - 2),
                        28,
                        SCENE_SCALE
                      );
                      ctx.drawImage(
                        streakSprites,
                        Math.round(gx - (ufoDrawBase * (1 + ghost * 0.03)) * 0.5),
                        Math.round(gy - ufoDrawBase * 0.5),
                        Math.round(ufoDrawBase * (1 + ghost * 0.07)),
                        ufoDrawBase
                      );
                      ctx.restore();
                    }
                  }
                }
              }

              if (uScaleFactor > 0.05) {
                const dw = Math.round(ufoDrawBase * uScaleFactor);
                const dh = Math.round(ufoDrawBase * uScaleFactor);
                const sprite = ufoSprites[tiltStep + 2][ufoFrame];
                ctx.save();
                if (beamAlpha > 0.04) {
                  // Soft feathered cyan tractor beam cone trailing down from the saucer emitter
                  const beamTopY = uy + dh * 0.05;
                  const beamBotY = beamTopY + dh * 1.05;
                  const beamSwingX = ux - tiltStep * dh * 0.07;

                  const outerGrad = ctx.createLinearGradient(ux, beamTopY, beamSwingX, beamBotY);
                  outerGrad.addColorStop(0, `rgba(94, 234, 212, ${(0.22 * beamAlpha).toFixed(2)})`);
                  outerGrad.addColorStop(0.55, `rgba(45, 212, 191, ${(0.1 * beamAlpha).toFixed(2)})`);
                  outerGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
                  ctx.fillStyle = outerGrad;
                  ctx.beginPath();
                  ctx.moveTo(ux - dw * 0.11, beamTopY);
                  ctx.lineTo(ux + dw * 0.11, beamTopY);
                  ctx.lineTo(beamSwingX + dw * 0.42, beamBotY);
                  ctx.lineTo(beamSwingX - dw * 0.42, beamBotY);
                  ctx.closePath();
                  ctx.fill();

                  const innerGrad = ctx.createLinearGradient(ux, beamTopY, beamSwingX, beamBotY * 0.96 + beamTopY * 0.04);
                  innerGrad.addColorStop(0, `rgba(204, 251, 241, ${(0.28 * beamAlpha).toFixed(2)})`);
                  innerGrad.addColorStop(0.5, `rgba(94, 234, 212, ${(0.13 * beamAlpha).toFixed(2)})`);
                  innerGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
                  ctx.fillStyle = innerGrad;
                  ctx.beginPath();
                  ctx.moveTo(ux - dw * 0.055, beamTopY);
                  ctx.lineTo(ux + dw * 0.055, beamTopY);
                  ctx.lineTo(beamSwingX + dw * 0.22, beamBotY * 0.96 + beamTopY * 0.04);
                  ctx.lineTo(beamSwingX - dw * 0.22, beamBotY * 0.96 + beamTopY * 0.04);
                  ctx.closePath();
                  ctx.fill();
                }
                ctx.drawImage(sprite, Math.round(ux - dw * 0.5), Math.round(uy - dh * 0.5), dw, dh);
                ctx.restore();
              }
            }
          }
        }
      }

      // 4. Overlay main rocky mountain, valley mist, cliff-ledge castle, dark rounded forest & clearing floor
      ctx.drawImage(terrainCanvas, 0, 0, w, h, 0, 0, w * SCENE_SCALE, h * SCENE_SCALE);

      // 4a. Flickering castle windows from time to time (warm candlelit slits with occasional sputters)
      const castleCx = moonX - 7;
      const castleCy = moonY + 13;
      const castleWindows: Array<{ wx: number; wy: number; period: number; phase: number }> = [
        { wx: castleCx - 2, wy: castleCy - 14, period: 6.8, phase: 1.4 },
        { wx: castleCx + 1, wy: castleCy - 11, period: 9.1, phase: 4.9 },
        { wx: castleCx + 8, wy: castleCy - 11, period: 11.3, phase: 8.2 },
      ];
      for (const cw of castleWindows) {
        let level = 0.88 + 0.08 * Math.sin(t * 3.1 + cw.phase);
        if (!reducedMotion) {
          const cyclePos = (elapsed + cw.phase) % cw.period;
          if (cyclePos < 1.15) {
            const f = cyclePos / 1.15;
            if (f < 0.22) level = 0.35;
            else if (f < 0.36) level = 0.0; // snuffed dark beat
            else if (f < 0.54) level = 0.58;
            else if (f < 0.66) level = 0.12;
            else level = 1.05; // warm torch rebound
          }
        }
        const sx = cw.wx * SCENE_SCALE;
        const sy = cw.wy * SCENE_SCALE;
        if (level <= 0.05) {
          ctx.fillStyle = '#0b0816';
          ctx.fillRect(sx, sy, SCENE_SCALE, SCENE_SCALE);
        } else {
          ctx.fillStyle = `rgba(245, 186, 86, ${(0.18 * Math.min(1.1, level)).toFixed(2)})`;
          ctx.fillRect(sx - 1, sy - 1, SCENE_SCALE + 2, SCENE_SCALE + 2);
          ctx.fillStyle = level > 0.98 ? '#fde68a' : level < 0.45 ? '#b45309' : '#f5ba56';
          ctx.fillRect(sx, sy, SCENE_SCALE, SCENE_SCALE);
        }
      }

      // 4b. Occasional glowing eye pairs popping up & peeking out of the dark gaps between curved trees
      const groundY = Math.round(h * 0.67);
      const clearRx = isDesktop ? 90 : 68;
      for (const pe of peekingEyes) {
        if (reducedMotion) continue;
        const pos = (t + pe.phaseSec) % pe.cycleSec;
        if (pos >= pe.peekSec) continue;
        const u = pos / pe.peekSec;
        if (u > 0.52 && u < 0.57) continue;

        const rise = u < 0.16 ? u / 0.16 : u > 0.84 ? (1 - u) / 0.16 : 1;
        const alpha = Math.min(1, rise * 1.15);
        if (alpha <= 0.15) continue;

        const glance = u > 0.32 && u < 0.72 ? (pe.xOffFrac < 0 ? 1 : -1) : 0;
        const ex = Math.round(focalX + pe.xOffFrac * w + glance);
        if (ex < 4 || ex >= w - 4) continue;
        const dxNorm = Math.min(1.22, Math.abs(ex - focalX) / clearRx);
        const rimY = Math.round(groundY - 4 + Math.pow(dxNorm, 1.85) * 25);
        const ey = Math.round(rimY + pe.baseYOffset - rise * 2);

        const sx = ex * SCENE_SCALE;
        const sy = ey * SCENE_SCALE;
        ctx.fillStyle = `rgba(${pe.rgb}, ${(alpha * 0.18).toFixed(2)})`;
        ctx.fillRect(sx - SCENE_SCALE * 2, sy - SCENE_SCALE, SCENE_SCALE * 5, SCENE_SCALE * 3);
        ctx.fillStyle = `rgba(${pe.rgb}, ${(alpha * 0.92).toFixed(2)})`;
        ctx.fillRect(sx - SCENE_SCALE, sy, SCENE_SCALE, SCENE_SCALE);
        ctx.fillRect(sx + SCENE_SCALE, sy, SCENE_SCALE, SCENE_SCALE);
      }

      // 5. Draw mid-ground swaying pixel trees (upscaled 3x)
      const windEnvelope = Math.max(0, Math.sin(t * 0.42)) * 0.65 + Math.max(0, Math.sin(t * 0.19 + 1.3)) * 0.45;
      const drawSwayingTree = (tree: TreeSprite) => {
        const tx = Math.round(tree.xFrac * w - tree.w / 2);
        const ty = tree.baseY - tree.h;
        const gust = reducedMotion
          ? 0
          : Math.sin(t * 1.9 + tree.phase) * windEnvelope * tree.swayAmp;
        const bands = 4;
        const bandH = Math.ceil(tree.h / bands);
        for (let b = 0; b < bands; b++) {
          const sy = b * bandH;
          const sh = Math.min(bandH, tree.h - sy);
          if (sh <= 0) continue;
          const swayWeight = (bands - 1 - b) / (bands - 1);
          const dx = Math.round(gust * swayWeight);
          ctx.drawImage(
            tree.canvas,
            0,
            sy,
            tree.w,
            sh,
            (tx + dx) * SCENE_SCALE,
            (ty + sy) * SCENE_SCALE,
            tree.w * SCENE_SCALE,
            sh * SCENE_SCALE
          );
        }
      };

      for (const tree of trees) {
        if (tree.depth === 'mid') drawSwayingTree(tree);
      }

      // 6. Gentle warm ambient campfire glow illuminating clearing, logs & inner tree bases
      const pulse = reducedMotion ? 1 : 0.97 + 0.03 * Math.sin(t * 2.2) + 0.015 * Math.cos(t * 4.1);
      ctx.save();
      const lightOuterR = 76 * SCENE_SCALE * pulse;
      const grad = ctx.createRadialGradient(fx3, fy3 + 4, 8, fx3, fy3 + 4, lightOuterR);
      grad.addColorStop(0, 'rgba(255, 178, 92, 0.22)');
      grad.addColorStop(0.38, 'rgba(238, 124, 48, 0.13)');
      grad.addColorStop(0.72, 'rgba(210, 88, 32, 0.05)');
      grad.addColorStop(1, 'rgba(210, 88, 32, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(fx3, fy3 + 4, lightOuterR, lightOuterR * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft ambient ember aura around the flames
      const auraR = 34 * SCENE_SCALE * pulse;
      const auraGrad = ctx.createRadialGradient(fx3, fy3 - 14, 4, fx3, fy3 - 14, auraR);
      auraGrad.addColorStop(0, 'rgba(255, 194, 108, 0.14)');
      auraGrad.addColorStop(0.55, 'rgba(242, 118, 42, 0.06)');
      auraGrad.addColorStop(1, 'rgba(242, 118, 42, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(fx3, fy3 - 14, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Determine Mage broom flight schedule (rests peacefully on log most of the time, rarely lifts off to explore)
      const broomCycleSec = 56.0;
      const broomFlightSec = 8.4;
      const broomClock = (elapsed + 26.0) % broomCycleSec;
      const broomFlying = !reducedMotion && broomClock < broomFlightSec;

      // 6b. Update Easter-Egg Ground Visitors (Lex the Goblin & rare wary Machines scouts)
      interface GroundVisitorDrawItem {
        layer: 'back' | 'mid';
        x: number;
        y: number;
        scale: number;
        alpha: number;
        sprite: HTMLCanvasElement;
        halfInDarkSide?: -1 | 1;
      }
      const visitorItems: GroundVisitorDrawItem[] = [];

      if (!reducedMotion) {
        // Schedule Lex the Goblin sneaking in (easter egg)
        if (!activeLexEvent && elapsed >= nextLexRoll) {
          if (!activeRobotEvent && Math.random() < 0.34) {
            activeLexEvent = spawnLexEvent(elapsed);
          } else {
            nextLexRoll = elapsed + 20.0 + Math.random() * 14.0;
          }
        }

        if (activeLexEvent) {
          const ev = activeLexEvent;
          const age = elapsed - ev.startTime;
          const tSneakEnd = ev.sneakDur + ev.pauseDur;
          const tScareEnd = tSneakEnd + ev.scareDur;
          const totalDur = tScareEnd + ev.fleeDur;

          if (age >= totalDur) {
            activeLexEvent = null;
            nextLexRoll = elapsed + 28.0 + Math.random() * 18.0;
          } else {
            // Keep small Lex out near the dark clearing rim, well away from the seated campfire heroes
            const startX = fx3 + ev.side * Math.round(272 * spread);
            const nearX = Math.max(
              28,
              Math.min(w * SCENE_SCALE - 28, fx3 + ev.side * Math.round(206 * spread))
            );
            const fleeX = fx3 + ev.side * Math.round(296 * spread);
            const vy = fy3 + ev.yOffset;
            const inwardDir: Direction8 = ev.side === -1 ? 'E' : 'W';
            const fleeDir: Direction8 = ev.side === -1 ? 'NW' : 'NE';

            let lx = startX;
            let ly = vy;
            let dir: Direction8 = inwardDir;
            let animState: AnimState = 'passive';
            let frameIdx = 0;
            let alpha = 1;

            if (age < tSneakEnd) {
              const pStart = ev.pauseAt * ev.sneakDur;
              const pEnd = pStart + ev.pauseDur;
              let sneakP = 0;
              if (age < pStart) {
                sneakP = age / ev.sneakDur;
                animState = 'passive';
                frameIdx = Math.floor(age * 6.5) % 8;
              } else if (age < pEnd) {
                sneakP = ev.pauseAt;
                animState = 'passive';
                frameIdx = Math.floor(age * 3.5) % 8;
              } else {
                sneakP = (age - ev.pauseDur) / ev.sneakDur;
                animState = sneakP > 0.72 ? 'move' : 'passive';
                frameIdx = Math.floor(age * 7.5) % 8;
              }
              const clamped = Math.min(1, Math.max(0, sneakP));
              lx = startX + (nearX - startX) * clamped;
              ly = vy + Math.sin(clamped * Math.PI * 2) * 3;
              dir = inwardDir;
              alpha = Math.min(0.92, clamped * 3.0);
            } else if (age < tScareEnd) {
              const sP = (age - tSneakEnd) / ev.scareDur;
              lx = nearX + Math.sin(sP * Math.PI * 8) * 1.8;
              ly = vy - Math.sin(Math.min(1, sP * 1.8) * Math.PI) * 5;
              dir = inwardDir;
              animState = 'hit';
              frameIdx = Math.min(7, Math.floor(sP * 8));
              alpha = 0.92;
            } else {
              const fP = Math.min(1, (age - tScareEnd) / ev.fleeDur);
              const accel = fP * (0.65 + 0.35 * fP);
              lx = nearX + (fleeX - nearX) * accel;
              ly = vy - fP * 14;
              dir = fleeDir;
              animState = 'super';
              frameIdx = Math.floor((age - tScareEnd) * 16) % 12;
              alpha = Math.max(0, 0.92 * (1 - Math.max(0, (fP - 0.52) / 0.48)));
            }

            if (alpha > 0.03) {
              visitorItems.push({
                layer: 'mid',
                x: lx,
                y: ly,
                scale: 0.62,
                alpha,
                sprite: getVisitorSprite('lex', dir, animState, frameIdx),
              });
            }
          }
        }

        // Schedule rare cautious Machines robot scouts approaching perimeter but keeping distance
        if (!activeRobotEvent && elapsed >= nextRobotRoll) {
          if (!activeLexEvent && Math.random() < 0.25) {
            activeRobotEvent = spawnRobotEvent(elapsed);
          } else {
            nextRobotRoll = elapsed + 26.0 + Math.random() * 18.0;
          }
        }

        if (activeRobotEvent) {
          const ev = activeRobotEvent;
          const age = elapsed - ev.startTime;
          const tAppEnd = ev.approachDur + ev.hesitateDur;
          const tHoldEnd = tAppEnd + ev.waryHoldDur;
          const totalDur = tHoldEnd + ev.retreatDur;

          if (age >= totalDur) {
            activeRobotEvent = null;
            nextRobotRoll = elapsed + 38.0 + Math.random() * 22.0;
          } else {
            for (const sc of ev.scouts) {
              const inwardDir: Direction8 = sc.side === -1 ? 'SE' : 'SW';
              const outwardDir: Direction8 = sc.side === -1 ? 'NW' : 'NE';
              const startDist = sc.side === -1 ? 286 : 314;
              const stopDist = sc.side === -1 ? 218 : 254;
              const startX = fx3 + sc.side * Math.round((startDist + sc.xStagger * 0.65) * spread);
              // Stop back in the dark perimeter (clearing the left title scrim when on the left) so only their fire-facing half peeks out
              const rawStopX = fx3 + sc.side * Math.round((stopDist + sc.xStagger * 0.45) * spread);
              const minX = sc.side === -1 && isDesktop ? Math.round(w * SCENE_SCALE * 0.39) : 28;
              const waryStopX = Math.max(minX, Math.min(w * SCENE_SCALE - 28, rawStopX));
              const endX = fx3 + sc.side * Math.round((startDist + 10 + sc.xStagger * 0.65) * spread);
              const baseY = fy3 + sc.yOffset;

              let rx = startX;
              let ry = baseY;
              let dir: Direction8 = inwardDir;
              let animState: AnimState = 'move';
              let frameIdx = 0;
              let alpha = 0.88;

              if (age < tAppEnd) {
                const hStart = sc.hesitateAt * ev.approachDur;
                const hEnd = hStart + ev.hesitateDur;
                let appP = 0;
                if (age < hStart) {
                  appP = age / ev.approachDur;
                  animState = 'move';
                  frameIdx = Math.floor(age * 4.5) % 8;
                } else if (age < hEnd) {
                  // Hesitate cautiously midway, scanning the campfire heroes
                  appP = sc.hesitateAt;
                  animState = 'idle';
                  frameIdx = Math.floor(age * 4.0) % 8;
                } else {
                  appP = (age - ev.hesitateDur) / ev.approachDur;
                  animState = 'move';
                  frameIdx = Math.floor(age * 4.2) % 8;
                }
                const easeOut = 1 - Math.pow(1 - Math.min(1, appP), 1.45);
                rx = startX + (waryStopX - startX) * easeOut;
                ry = baseY + Math.sin(easeOut * Math.PI) * 2;
                dir = inwardDir;
                alpha = Math.min(0.88, easeOut * 2.2);
              } else if (age < tHoldEnd) {
                // Hold half-hidden in the dark treeline, watching the party menacingly
                const holdP = (age - tAppEnd) / ev.waryHoldDur;
                rx = waryStopX + sc.side * Math.sin(holdP * Math.PI) * 3;
                ry = baseY;
                dir = holdP > 0.65 && holdP < 0.88 ? (sc.side === -1 ? 'E' : 'W') : inwardDir;
                animState = 'idle';
                frameIdx = Math.floor(age * 4.8) % 8;
                alpha = 0.88;
              } else {
                // Slip back deeper into the darkness
                const retP = Math.min(1, (age - tHoldEnd) / ev.retreatDur);
                const easeIn = retP * retP;
                rx = waryStopX + (endX - waryStopX) * easeIn;
                ry = baseY - retP * 6;
                dir = outwardDir;
                animState = 'move';
                frameIdx = Math.floor(age * 5.2) % 8;
                alpha = Math.max(0, 0.88 * (1 - Math.max(0, (retP - 0.4) / 0.6)));
              }

              if (alpha > 0.03) {
                visitorItems.push({
                  layer: 'back',
                  x: rx,
                  y: ry,
                  scale: sc.scale,
                  alpha,
                  sprite: getVisitorSprite(sc.kind, dir, animState, frameIdx),
                  halfInDarkSide: sc.side,
                });
              }
            }
          }
        }
      }

      const drawGroundVisitors = (layer: 'back' | 'mid') => {
        for (const v of visitorItems) {
          if (v.layer !== layer) continue;
          const drawSize = Math.round(UNIT_DRAW_SIZE * v.scale);
          const vScale = drawSize / 100;
          let drawSource: HTMLCanvasElement = v.sprite;

          if (v.halfInDarkSide !== undefined && visitorMaskCtx) {
            visitorMaskCtx.globalCompositeOperation = 'source-over';
            visitorMaskCtx.clearRect(0, 0, 100, 100);
            visitorMaskCtx.drawImage(v.sprite, 0, 0, 100, 100);
            visitorMaskCtx.globalCompositeOperation = 'source-atop';

            // Shroud the forest-facing half in deep night shadow while leaving the fire-facing edge peeking out
            const hGrad =
              v.halfInDarkSide === 1
                ? visitorMaskCtx.createLinearGradient(24, 0, 74, 0)
                : visitorMaskCtx.createLinearGradient(76, 0, 26, 0);
            hGrad.addColorStop(0, v.halfInDarkSide === -1 ? 'rgba(3, 6, 9, 0.14)' : 'rgba(3, 6, 9, 0.24)');
            hGrad.addColorStop(0.45, v.halfInDarkSide === -1 ? 'rgba(3, 6, 9, 0.6)' : 'rgba(3, 6, 9, 0.68)');
            hGrad.addColorStop(0.75, 'rgba(3, 6, 9, 0.93)');
            hGrad.addColorStop(1, 'rgba(3, 6, 9, 0.99)');
            visitorMaskCtx.fillStyle = hGrad;
            visitorMaskCtx.fillRect(0, 0, 100, 100);

            const vGrad = visitorMaskCtx.createLinearGradient(0, 48, 0, 96);
            vGrad.addColorStop(0, 'rgba(3, 6, 9, 0)');
            vGrad.addColorStop(1, 'rgba(3, 6, 9, 0.62)');
            visitorMaskCtx.fillStyle = vGrad;
            visitorMaskCtx.fillRect(0, 48, 100, 52);

            visitorMaskCtx.globalCompositeOperation = 'source-over';
            drawSource = visitorMaskCanvas;
          }

          ctx.save();
          ctx.globalAlpha = v.alpha;
          ctx.drawImage(
            drawSource,
            Math.round(v.x - 50 * vScale),
            Math.round(v.y - 85 * vScale),
            drawSize,
            drawSize
          );
          ctx.restore();
        }
      };

      // 7. Stamp back-row Sprite Studio units (scaled up closer to camera cleanly around campfire)
      const uScale = UNIT_DRAW_SIZE / 100;
      const stampUnit = (spec: CampUnitSpec, useAlt = false) => {
        const a = anchors[spec.id];
        const rt = unitRuntime[spec.id];
        const isFrightened = !reducedMotion && elapsed < rt.frightenedUntil;

        let sheet: HTMLCanvasElement[];
        let frameIdx: number;
        if (isFrightened) {
          sheet = useAlt && spec.frightenedAltFrames ? spec.frightenedAltFrames : spec.frightenedFrames;
          frameIdx = Math.min(sheet.length - 1, Math.floor((elapsed - rt.frightStart) * 9.5));
        } else if (!rt.hasMarshmallow && spec.noRoastFrames.length > 0) {
          sheet = useAlt && spec.noRoastAltFrames ? spec.noRoastAltFrames : spec.noRoastFrames;
          frameIdx = (Math.floor(t * 6) + spec.frameOffset) % sheet.length;
        } else {
          sheet = useAlt && spec.calmAltFrames ? spec.calmAltFrames : spec.calmFrames;
          frameIdx = reducedMotion ? 0 : (Math.floor(t * 6) + spec.frameOffset) % sheet.length;
        }

        if (sheet.length === 0) return;
        ctx.drawImage(
          sheet[frameIdx],
          Math.round(a.x - 50 * uScale),
          Math.round(a.y - 84 * uScale),
          UNIT_DRAW_SIZE,
          UNIT_DRAW_SIZE
        );

        // Crisp startled pixel "!" pop right above a frightened hero's head
        if (isFrightened && elapsed - rt.frightStart < 0.72) {
          const popProgress = (elapsed - rt.frightStart) / 0.72;
          const jump = Math.sin(Math.min(1, popProgress * 2.2) * Math.PI) * 5;
          const ex = Math.round(a.x - SCENE_SCALE * 0.5);
          const ey = Math.round(a.y - 78 * uScale - jump);
          ctx.fillStyle = '#161922';
          ctx.fillRect(ex - 2, ey - 2, SCENE_SCALE + 4, SCENE_SCALE * 3 + 4);
          ctx.fillRect(ex - 2, ey + SCENE_SCALE * 3 + 4, SCENE_SCALE + 4, SCENE_SCALE + 3);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(ex, ey, SCENE_SCALE, SCENE_SCALE * 3);
          ctx.fillRect(ex, ey + SCENE_SCALE * 3 + 5, SCENE_SCALE, SCENE_SCALE);
        }
      };

      const mageAnchorX = anchors.mage.x;
      const mageAnchorY = anchors.mage.y;

      // Back-row ground visitors (wary robots near forest rim) behind seated heroes
      drawGroundVisitors('back');

      // Back-Center Archer ('S'), Back-Left Knight ('SE'), Back-Right Mage ('SW')
      stampUnit(archerUnit);
      stampUnit(knightUnit);
      stampUnit(mageUnit, broomFlying);

      // 8. Render flickering pixel campfire & rising embers (upscaled 3x cleanly in front of back row)
      fgGrid.data.fill(0);
      const fireFrame = reducedMotion ? 2 : Math.floor(t * 10);
      drawPixelCampfire(fgGrid, fireX, fireY, fireFrame);

      for (const e of embers) {
        if (!reducedMotion) {
          e.life += dt;
          if (e.life >= e.maxLife) {
            e.life = 0;
            e.xOff = Math.sin(now * 0.017 + e.vxPhase) * 4;
            e.yOff = 4 + (e.vxPhase % 4);
          } else {
            e.yOff += e.vy * dt;
          }
        }
        const progress = e.life / e.maxLife;
        const ex = Math.round(fireX + e.xOff + Math.sin(t * 3.1 + e.vxPhase + e.yOff * 0.14) * 3.2 + windEnvelope * 4 * progress);
        const ey = Math.round(fireY - 7 - e.yOff);
        if (ey < 18 || ey >= h) continue;
        const col = progress < 0.3 ? PAL.emberHot : progress < 0.72 ? PAL.emberMid : PAL.emberCool;
        fgGrid.set(ex, ey, col);
      }

      if (!activeSlice || activeSlice.width !== w) {
        activeSlice = new ImageData(w, h);
      }
      for (let row = 0; row < h; row++) {
        const srcStart = row * MAX_LOGICAL_W * 4;
        const dstStart = row * w * 4;
        activeSlice.data.set(fgGrid.data.subarray(srcStart, srcStart + w * 4), dstStart);
      }
      fgCtx.putImageData(activeSlice, 0, 0);
      ctx.drawImage(fgCanvas, 0, 0, w, h, 0, 0, w * SCENE_SCALE, h * SCENE_SCALE);

      // Mid-layer Easter-egg visitors (Lex sneaking near clearing edge & mid-rim cautious robots)
      drawGroundVisitors('mid');

      // 9. Stamp front-row Sprite Studio units flanking the fire: Front-Left Barbarian ('E'), Front-Right Assassin ('W')
      stampUnit(barbUnit);
      stampUnit(assnUnit);

      // 9b. Thrown wasted marshmallow sticks flying away from startled heroes & tumbling onto the moss
      for (let i = thrownSticks.length - 1; i >= 0; i--) {
        const ts = thrownSticks[i];
        if (!reducedMotion) {
          if (ts.landedAt === null) {
            ts.x += ts.vx * dt;
            ts.y += ts.vy * dt;
            ts.vy += 430 * dt;
            ts.angle += ts.vAngle * dt;
            if (ts.y >= ts.landY) {
              ts.y = ts.landY;
              if (ts.bounces < 1) {
                ts.bounces += 1;
                ts.vy = -68;
                ts.vx *= 0.45;
                ts.vAngle *= 0.4;
              } else {
                ts.vy = 0;
                ts.vx = 0;
                ts.vAngle = 0;
                ts.landedAt = elapsed;
              }
            }
          }
        }
        const fade = ts.landedAt !== null ? Math.max(0, 1 - Math.max(0, elapsed - ts.landedAt - 1.4) / 1.1) : 1;
        if (fade <= 0.02 || ts.x < -40 || ts.x > w * SCENE_SCALE + 40) {
          thrownSticks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(Math.round(ts.x), Math.round(ts.y));
        ctx.rotate(ts.angle);
        ctx.drawImage(thrownStickSprite, -27, -27, 54, 54);
        ctx.restore();
      }

      // 9c. Mage's flying broom wand soaring out to explore the sky & forest away from camp without covering the elf
      if (broomFlying) {
        const u = broomClock / broomFlightSec;
        const smooth = (a: number, b: number, x: number) => {
          const s = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
          return s * s * (3 - 2 * s);
        };
        const restX = mageAnchorX + ((22.0 / 32) * 100 - 50) * uScale;
        const restY = mageAnchorY + ((22.4 / 32) * 100 - 84) * uScale;
        const wp: Array<[number, number]> = [
          [restX, restY],
          [Math.min(w * SCENE_SCALE - 42, restX + Math.round(76 * spread)), restY - 102],
          [Math.min(w * SCENE_SCALE - 48, restX + Math.round(108 * spread)), Math.max(76, fy3 - 270)],
          [Math.max(46, fx3 - Math.round(308 * spread)), Math.max(62, fy3 - 308)],
          [Math.max(42, fx3 - Math.round(284 * spread)), fy3 - 148],
          [fx3 - Math.round(36 * spread), Math.max(74, fy3 - 272)],
          [Math.min(w * SCENE_SCALE - 46, restX + Math.round(52 * spread)), Math.max(92, fy3 - 210)],
          [Math.min(w * SCENE_SCALE - 38, restX + Math.round(38 * spread)), restY - 56],
          [restX, restY],
        ];
        const posAt = (p: number): [number, number] => {
          const clamped = Math.max(0, Math.min(1, p));
          const segCount = wp.length - 1;
          const scaled = clamped * segCount;
          const idx = Math.min(segCount - 1, Math.floor(scaled));
          const f = scaled - idx;
          const p0 = wp[Math.max(0, idx - 1)];
          const p1 = wp[idx];
          const p2 = wp[Math.min(segCount, idx + 1)];
          const p3 = wp[Math.min(segCount, idx + 2)];
          const f2 = f * f;
          const f3 = f2 * f;
          const x =
            0.5 *
            (2 * p1[0] +
              (-p0[0] + p2[0]) * f +
              (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 +
              (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3);
          const y =
            0.5 *
            (2 * p1[1] +
              (-p0[1] + p2[1]) * f +
              (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 +
              (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3);
          const wanderEnv = smooth(0.06, 0.2, clamped) * (1 - smooth(0.82, 0.96, clamped));
          return [
            x + Math.sin(clamped * Math.PI * 6) * 5 * wanderEnv,
            y + Math.sin(clamped * Math.PI * 10) * 3.5 * wanderEnv,
          ];
        };
        const [bx, by] = posAt(u);
        const [nx, ny] = posAt(Math.min(1, u + 0.012));
        const [px, py] = posAt(Math.max(0, u - 0.012));
        const restAngle = Math.atan2(-0.98, -0.2);
        const velAngle = Math.hypot(nx - px, ny - py) > 0.5 ? Math.atan2(ny - py, nx - px) : restAngle;
        const orientMix = smooth(0.02, 0.12, u) * (1 - smooth(0.88, 0.98, u));
        let diff = velAngle - restAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const angle = restAngle + diff * orientMix;

        const normAngle = (((angle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const aIdx = Math.round((normAngle / (Math.PI * 2)) * BROOM_ANGLE_STEPS) % BROOM_ANGLE_STEPS;
        const pIdx = Math.floor(t * 7) % BROOM_PULSE_STEPS;
        const broomSprite = flyingBroomSprites[aIdx][pIdx];

        ctx.drawImage(
          broomSprite,
          Math.round(bx - 50 * uScale),
          Math.round(by - 50 * uScale),
          UNIT_DRAW_SIZE,
          UNIT_DRAW_SIZE
        );
      }

      // 10. Foreground framing swaying trees at clearing edges
      for (const tree of trees) {
        if (tree.depth === 'fore') drawSwayingTree(tree);
      }

      // 10b. Rounded dark forest vignette wrapping around the campfire set & clearing edges (keeps sky clear!)
      ctx.save();
      const forestTopY = Math.round((groundY - 26) * SCENE_SCALE);
      ctx.beginPath();
      ctx.rect(0, forestTopY, w * SCENE_SCALE, h * SCENE_SCALE - forestTopY);
      ctx.clip();
      const vigInnerR = (isDesktop ? 84 : 66) * SCENE_SCALE;
      const vigOuterR = (isDesktop ? 148 : 118) * SCENE_SCALE;
      const vig = ctx.createRadialGradient(fx3, fy3 + 6, vigInnerR, fx3, fy3 + 6, vigOuterR);
      vig.addColorStop(0, 'rgba(3, 6, 9, 0)');
      vig.addColorStop(0.55, 'rgba(3, 6, 9, 0.28)');
      vig.addColorStop(0.84, 'rgba(3, 6, 9, 0.64)');
      vig.addColorStop(1, 'rgba(3, 6, 9, 0.84)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, forestTopY, w * SCENE_SCALE, h * SCENE_SCALE - forestTopY);
      ctx.restore();

      // 11. Random ambient fireflies drifting and pulsing gently across clearing & trees
      for (const ff of fireflies) {
        const rawGlow = reducedMotion ? 0.72 : Math.sin(t * ff.glowSpeed + ff.glowPhase);
        if (rawGlow <= 0.08) continue;
        const alpha = Math.pow(rawGlow, 1.4);
        const bx = ff.xFrac * w + Math.sin(t * ff.driftFreqX + ff.driftPhase) * ff.driftAmpX;
        const by = ff.yFrac * h + Math.cos(t * ff.driftFreqY + ff.driftPhase * 1.3) * ff.driftAmpY;
        const lx = Math.round(bx);
        const ly = Math.round(by);
        if (lx < 2 || lx >= w - 2 || ly < 8 || ly >= h - 2) continue;

        const sx = lx * SCENE_SCALE;
        const sy = ly * SCENE_SCALE;
        const haloRgb = ff.warmTint ? '248, 224, 118' : '188, 242, 112';
        const coreRgb = ff.warmTint ? '255, 246, 178' : '226, 255, 168';

        ctx.fillStyle = `rgba(${haloRgb}, ${(alpha * 0.24).toFixed(2)})`;
        ctx.fillRect(sx - SCENE_SCALE, sy - SCENE_SCALE, SCENE_SCALE * 3, SCENE_SCALE * 3);
        ctx.fillStyle = `rgba(${coreRgb}, ${(alpha * 0.92).toFixed(2)})`;
        ctx.fillRect(sx, sy, SCENE_SCALE, SCENE_SCALE);
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', onPointerClear);
      document.removeEventListener('mouseleave', onPointerClear);
      canvas.style.cursor = '';
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full h-full select-none ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};
