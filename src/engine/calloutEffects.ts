/**
 * Unit Callout Effects Engine (36x32 Native Pixel Art + 8-Frame Sequences)
 * Compact, sharp, white comic-style cloud callouts with a slanted arrow pointing to a unit's head.
 */
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const CALLOUT_W = 36;
export const CALLOUT_H = 32;

// Pixel inside the 36x32 frame where the slanted arrow tip points (aimed at unit's head)
export const CALLOUT_TIP_ANCHOR = { x: 4, y: 26 };

export type CalloutEffectKind = 'taunted' | 'angry';

export interface CalloutEffectDef {
  id: string;
  name: string;
  category: 'callout';
  effectKind: CalloutEffectKind;
  sourceUnitId: 'knight' | 'barbarian' | 'rzr' | 'mage';
  sourceUnitName: string;
  abilityName: string;
  trigger: string;
  targetDescription: string;
  anchor: { x: number; y: number };
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  drawFn: (frame: number) => HTMLCanvasElement;
}

const CALLOUT_PAL = {
  outline: hex('#161922'),
  white: hex('#ffffff'),
  whiteSoft: hex('#f8fafc'),
  shade: hex('#cbd5e1'),
  redBright: hex('#ff3b3b'),
  redCore: hex('#ef4444'),
  redDeep: hex('#b91c1c'),
  redGlint: hex('#fca5a5'),
};

function fillSharpTriangle(
  grid: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  col: ColorRGBA
): void {
  const minX = Math.floor(Math.min(x0, x1, x2));
  const maxX = Math.ceil(Math.max(x0, x1, x2));
  const minY = Math.floor(Math.min(y0, y1, y2));
  const maxY = Math.ceil(Math.max(y0, y1, y2));

  const edge = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (px - ax) * (by - ay) - (py - ay) * (bx - ax);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = edge(x0, y0, x1, y1, x, y);
      const w1 = edge(x1, y1, x2, y2, x, y);
      const w2 = edge(x2, y2, x0, y0, x, y);
      const hasNeg = w0 < 0 || w1 < 0 || w2 < 0;
      const hasPos = w0 > 0 || w1 > 0 || w2 > 0;
      if (!(hasNeg && hasPos)) {
        grid.set(x, y, col);
      }
    }
  }
}

function drawSharpCloudWithSlantedArrow(
  grid: PixelGrid,
  ox: number,
  oy: number,
  variant: 'taunted' | 'angry',
  compact = false
): void {
  const w = CALLOUT_PAL.white;

  // Sharp scalloped cloud lobes (pure white interior; 1px outline applied afterward)
  if (variant === 'taunted') {
    // Upper peak & crisp flanking cloud lobes
    grid.rect(16 + ox, 3 + oy + (compact ? 1 : 0), 8, 3, w);
    grid.rect(14 + ox, 4 + oy + (compact ? 1 : 0), 12, 3, w);
    grid.rect(11 + ox, 6 + oy, 18, 8, w);
    grid.rect(9 + ox, 8 + oy, 22, 5, w);
    // Sharp outer corner points so cloud edges read crisp, never blobby
    grid.set(8 + ox, 10 + oy, w);
    grid.set(8 + ox, 11 + oy, w);
    grid.set(31 + ox, 9 + oy, w);
    grid.set(31 + ox, 10 + oy, w);
    // Crisp scalloped bottom lobes
    grid.rect(11 + ox, 14 + oy, 6, 2, w);
    grid.rect(17 + ox, 14 + oy, 7, 3 - (compact ? 1 : 0), w);
    grid.rect(24 + ox, 14 + oy, 5, 2, w);
  } else {
    // Angry cloud: slightly taller spiked/scalloped crown giving breathing room for rotated anger mark
    grid.rect(16 + ox, 2 + oy + (compact ? 1 : 0), 8, 3, w);
    grid.set(19 + ox, 1 + oy + (compact ? 1 : 0), w);
    grid.set(20 + ox, 1 + oy + (compact ? 1 : 0), w);
    grid.rect(12 + ox, 4 + oy, 16, 3, w);
    grid.rect(10 + ox, 6 + oy, 20, 8, w);
    grid.rect(8 + ox, 8 + oy, 24, 5, w);
    // Sharp side spikes
    grid.set(7 + ox, 9 + oy, w);
    grid.set(32 + ox, 9 + oy, w);
    grid.set(10 + ox, 5 + oy, w);
    grid.set(29 + ox, 5 + oy, w);
    // Crisp scalloped bottom base
    grid.rect(11 + ox, 14 + oy, 6, 2, w);
    grid.rect(17 + ox, 14 + oy, 7, 3 - (compact ? 1 : 0), w);
    grid.rect(24 + ox, 14 + oy, 5, 2, w);
  }

  // Sharp slanted arrow pointing diagonally down-left toward the unit's head (tip near 5, 25)
  fillSharpTriangle(
    grid,
    12 + ox,
    15 + oy,
    17 + ox,
    15 + oy,
    5,
    25,
    w
  );

  // Subtle 1px cool rim along bottom cloud edge before outlining for crisp depth
  for (let x = 11 + ox; x <= 28 + ox; x++) {
    const yy = x >= 17 + ox && x <= 23 + ox ? 16 + oy - (compact ? 1 : 0) : 15 + oy;
    if (x > 16 + ox || x < 12 + ox) {
      grid.set(x, yy, CALLOUT_PAL.shade);
    }
  }

  // Razor-sharp 1px dark outline around the entire cloud + slanted arrow
  grid.outline(CALLOUT_PAL.outline, 1);
}

const tauntedCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Taunted Callout Effect:
 * Small, white, sharp cloud with a slanted arrow pointing to the unit's head and a bold red "!".
 */
export function drawTauntedCalloutEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = tauntedCache.get(frame);
  if (cached) return cached;

  const grid = new PixelGrid(CALLOUT_W, CALLOUT_H);

  // Crisp 8-frame alert bob & bounce sequence
  const offsets: Array<{ ox: number; oy: number; compact?: boolean; flare?: boolean }> = [
    { ox: 0, oy: 2, compact: true },
    { ox: 0, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 1, oy: -1, flare: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: 1 },
  ];
  const st = offsets[frame];
  drawSharpCloudWithSlantedArrow(grid, st.ox, st.oy, 'taunted', st.compact);

  // Bold red exclamation point centered inside the white cloud
  const ex = 19 + st.ox;
  const ey = 5 + st.oy + (st.compact ? 1 : 0);
  const core = st.flare ? CALLOUT_PAL.redBright : CALLOUT_PAL.redCore;

  // Tapered sharp "!" stem (3px top -> 2px lower)
  grid.rect(ex, ey, 3, 2, core);
  grid.rect(ex, ey + 2, 2, 3, core);
  grid.set(ex + 2, ey + 2, CALLOUT_PAL.redDeep);
  grid.set(ex + 1, ey + 4, CALLOUT_PAL.redDeep);
  if (st.flare) {
    grid.set(ex, ey, CALLOUT_PAL.redGlint);
  }
  // Sharp square exclamation dot
  grid.rect(ex, ey + 6, 2, 2, core);
  grid.set(ex + 1, ey + 7, CALLOUT_PAL.redDeep);

  const canvas = grid.toCanvas();
  tauntedCache.set(frame, canvas);
  return canvas;
}

const angryCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders 1 frame (0..7) of the Angry Callout Effect:
 * Small, white, sharp cloud with a slanted arrow pointing to the roaring/overclocked head
 * and an accurately rotated pulsing 4-corner red anger mark (💢).
 */
export function drawAngryCalloutEffect(rawFrame: number): HTMLCanvasElement {
  const frame = ((rawFrame % 8) + 8) % 8;
  const cached = angryCache.get(frame);
  if (cached) return cached;

  const grid = new PixelGrid(CALLOUT_W, CALLOUT_H);

  const offsets: Array<{ ox: number; oy: number; compact?: boolean; throb?: boolean }> = [
    { ox: 0, oy: 2, compact: true },
    { ox: 0, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: 1, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: -1, oy: -1, throb: true },
    { ox: 0, oy: 0 },
    { ox: 0, oy: 1 },
  ];
  const st = offsets[frame];
  drawSharpCloudWithSlantedArrow(grid, st.ox, st.oy, 'angry', st.compact);

  // Accurately rotated (~28°) 4-quadrant red anger mark centered inside the white cloud
  const icx = 19.5 + st.ox;
  const icy = 9.0 + st.oy + (st.compact ? 1 : 0);
  const red = st.throb ? CALLOUT_PAL.redBright : CALLOUT_PAL.redCore;
  const deep = CALLOUT_PAL.redDeep;
  const rotAng = 0.49 + (st.throb ? 0.05 : 0); // ~28-31 deg tilt matching classic rotated 💢
  const cosA = Math.cos(rotAng);
  const sinA = Math.sin(rotAng);
  const gap = 1.45;
  const arm = st.throb ? 2.7 : 2.15;

  const rotPt = (lx: number, ly: number): [number, number] => [
    Math.round(icx + lx * cosA - ly * sinA),
    Math.round(icy + lx * sinA + ly * cosA),
  ];

  const quadrants: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (const [sx, sy] of quadrants) {
    const [vx, vy] = rotPt(sx * gap, sy * gap);
    const [ax, ay] = rotPt(sx * (gap + arm), sy * (gap * 0.72));
    const [bx, by] = rotPt(sx * (gap * 0.72), sy * (gap + arm));
    grid.line(ax, ay, vx, vy, red);
    grid.line(vx, vy, bx, by, red);
    grid.set(vx, vy, deep);
  }

  if (st.throb) {
    const [gx, gy] = rotPt(-gap - 0.5, -gap - 0.5);
    grid.set(gx, gy, CALLOUT_PAL.redGlint);
  }

  const canvas = grid.toCanvas();
  angryCache.set(frame, canvas);
  return canvas;
}

export function getCalloutAnchor(_kind: CalloutEffectKind): { x: number; y: number } {
  return CALLOUT_TIP_ANCHOR;
}

export const CALLOUT_EFFECTS: CalloutEffectDef[] = [
  {
    id: 'taunted_callout',
    name: 'Taunted Callout (!)',
    category: 'callout',
    effectKind: 'taunted',
    sourceUnitId: 'knight',
    sourceUnitName: 'Royal Knight',
    abilityName: 'Provocation (Taunt Status)',
    trigger: 'Unit Taunted by Provocation',
    targetDescription: 'Above Taunted Enemy Head',
    anchor: CALLOUT_TIP_ANCHOR,
    framesPerAnim: 8,
    cellW: CALLOUT_W,
    cellH: CALLOUT_H,
    summary:
      'Small, crisp white cloud callout with a slanted arrow pointing directly to a taunted unit’s head and a bold red exclamation mark that pops and pulses while taunted.',
    designSpecs: [
      '36×32 crisp 1:1 native pixel art anchored by its slanted arrow tip to the target head',
      'Sharp scalloped pure-white cloud silhouette with a 1px #161922 comic outline',
      'Slanted diagonal pointer arrow clearly indicating the affected unit',
      'High-contrast crimson "!" exclamation mark with 8-frame alert pop & micro-pulse',
    ],
    frameLabels: [
      'Pop In',
      'Alert Snap',
      'Settle',
      'Pulse Up',
      'Hold',
      'Jitter!',
      'Settle',
      'Loop Dip',
    ],
    drawFn: (frame) => drawTauntedCalloutEffect(frame),
  },
  {
    id: 'angry_callout',
    name: 'Angry Callout (💢)',
    category: 'callout',
    effectKind: 'angry',
    sourceUnitId: 'barbarian',
    sourceUnitName: 'Wolf Barbarian · RZR',
    abilityName: 'Wolfblood Rage / Frenzy (Passive)',
    trigger: 'Barbarian & RZR Passive Activation',
    targetDescription: 'Above Roaring / Overclocked Head',
    anchor: CALLOUT_TIP_ANCHOR,
    framesPerAnim: 8,
    cellW: CALLOUT_W,
    cellH: CALLOUT_H,
    summary:
      'Small, sharp white cloud callout with a slanted arrow and an accurately angled 4-corner red anger mark triggered when Wolf Barbarian activates Wolfblood Rage or RZR activates Frenzy.',
    designSpecs: [
      '36×32 crisp 1:1 native pixel art anchored above-right of Barbarian & RZR heads',
      'Sharp spiked white cloud silhouette with a 1px #161922 outline & slanted arrow',
      'Tilted ~28° 4-quadrant crimson anger mark (💢) that flares outward on passive peaks',
      '8-frame furious throb & jitter loop synced with Wolfblood Rage and Frenzy windup',
    ],
    frameLabels: [
      'Pop In',
      'Fury Flare',
      'Hold',
      'Throb Peak',
      'Hold',
      'Rage Jitter',
      'Settle',
      'Loop Dip',
    ],
    drawFn: (frame) => drawAngryCalloutEffect(frame),
  },
];

export function makeCalloutEffectSheet(effect: CalloutEffectDef): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = effect.cellW * effect.framesPerAnim;
  sheet.height = effect.cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < effect.framesPerAnim; f++) {
    const cell = effect.drawFn(f);
    ctx.drawImage(cell, f * effect.cellW, 0);
  }
  return sheet;
}

