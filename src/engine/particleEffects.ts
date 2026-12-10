/**
 * Ambient Particle Effects Engine (8-Frame Pixel Art Sprite Sheets)
 * Crisp procedural pixel-art ambient particles: Arena Wind Gusts, Ashen Clearing Embers,
 * and Biome Pollen & Static Motes for both sprite sheet export and live battlefield ambience.
 */
import { ColorRGBA, PixelGrid } from './pixel';

export type ParticleEffectKind = 'arena_wind' | 'ashen_embers' | 'biome_motes';

export interface ParticleEffectDef {
  id: string;
  name: string;
  category: 'particle';
  effectKind: ParticleEffectKind;
  biomeLabel: string;
  abilityName: string;
  trigger: string;
  targetDescription: string;
  framesPerAnim: number;
  cellW: number;
  cellH: number;
  summary: string;
  designSpecs: string[];
  frameLabels: string[];
  drawFn: (frame: number) => HTMLCanvasElement;
}

const WIND_PAL = {
  mistHi: [241, 245, 249, 210] as ColorRGBA,   // #f1f5f9
  mistMid: [203, 213, 225, 165] as ColorRGBA,  // #cbd5e1
  mistSoft: [148, 163, 184, 110] as ColorRGBA, // #94a3b8
  leafLit: [163, 168, 124, 215] as ColorRGBA,  // #a3a87c
  leafMid: [103, 110, 78, 200] as ColorRGBA,   // #676e4e
  ashFleck: [156, 163, 175, 160] as ColorRGBA, // #9ca3af
};

const EMBER_PAL = {
  coreYellow: [253, 224, 71, 245] as ColorRGBA, // #fde047
  amberLit: [245, 158, 11, 230] as ColorRGBA,   // #f59e0b
  emberDeep: [217, 119, 6, 195] as ColorRGBA,   // #d97706
  emberDim: [180, 83, 9, 145] as ColorRGBA,     // #b45309
  ashPale: [156, 163, 175, 185] as ColorRGBA,   // #9ca3af
  ashDark: [107, 114, 128, 150] as ColorRGBA,   // #6b7280
};

const MOTES_PAL = {
  pollenHi: [254, 240, 138, 235] as ColorRGBA,  // #fef08a
  pollenGold: [255, 217, 90, 210] as ColorRGBA, // #ffd95a
  pollenDim: [224, 176, 80, 145] as ColorRGBA,  // #e0b050
  petalBlue: [147, 197, 253, 195] as ColorRGBA, // #93c5fd
  staticHi: [46, 230, 208, 235] as ColorRGBA,   // #2ee6d0
  staticDim: [20, 184, 166, 165] as ColorRGBA,  // #14b8a6
};

const windCache = new Map<number, HTMLCanvasElement>();
const emberCache = new Map<number, HTMLCanvasElement>();
const motesCache = new Map<number, HTMLCanvasElement>();

function setAlphaScaled(grid: PixelGrid, x: number, y: number, col: ColorRGBA, alphaScale: number): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (rx < 0 || ry < 0 || rx >= grid.w || ry >= grid.h) return;
  const a = Math.max(0, Math.min(255, Math.round(col[3] * alphaScale)));
  if (a <= 4) return;
  grid.set(rx, ry, [col[0], col[1], col[2], a]);
}

/**
 * 1. Arena Wind Gusts (96×48, 8 frames):
 * Sweeping curved pixel-art breeze ribbons, curl wisps, and carried olive leaves/ash dust.
 */
export function drawArenaWindFrame(rawFrame: number): HTMLCanvasElement {
  const f = ((rawFrame % 8) + 8) % 8;
  const cached = windCache.get(f);
  if (cached) return cached;

  const g = new PixelGrid(96, 48);
  const t = f / 8;

  // Primary curling wind ribbon sweeping left -> right
  const ribbonStart = -14 + t * 92;
  const ribbonLen = 38;
  for (let i = 0; i < ribbonLen; i++) {
    const u = i / (ribbonLen - 1);
    const x = ribbonStart + i;
    const envelope = Math.sin(u * Math.PI);
    const waveY = 21 + Math.sin(u * Math.PI * 2.2 + t * Math.PI * 2) * 3.2;
    const col = u > 0.45 && u < 0.85 ? WIND_PAL.mistHi : u > 0.2 ? WIND_PAL.mistMid : WIND_PAL.mistSoft;
    setAlphaScaled(g, x, waveY, col, envelope);
    if (u > 0.72) {
      // Gentle upper curl swirl near gust head
      const curlT = (u - 0.72) / 0.28;
      const cx = x - curlT * 4.5;
      const cy = waveY - Math.sin(curlT * Math.PI) * 5.0;
      setAlphaScaled(g, cx, cy, WIND_PAL.mistMid, (1 - curlT * 0.45) * 0.85);
    }
  }

  // Secondary lower trailing breeze wisp (phase offset)
  const wisp2Start = ((t + 0.48) % 1) * 96 - 18;
  for (let i = 0; i < 24; i++) {
    const u = i / 23;
    const x = wisp2Start + i;
    const y = 33 + Math.cos(u * Math.PI * 1.8 - t * Math.PI * 2) * 2.2;
    const col = u > 0.4 ? WIND_PAL.mistMid : WIND_PAL.mistSoft;
    setAlphaScaled(g, x, y, col, Math.sin(u * Math.PI) * 0.9);
  }

  // Upper fast thin air streak
  const wisp3Start = ((t + 0.22) % 1) * 96 - 12;
  for (let i = 0; i < 18; i++) {
    const u = i / 17;
    const x = wisp3Start + i;
    const y = 10 + Math.sin(u * Math.PI + f * 0.6) * 1.5;
    setAlphaScaled(g, x, y, WIND_PAL.mistSoft, Math.sin(u * Math.PI) * 0.8);
  }

  // Carried olive leaves & tiny ash specks tumbling gently along the breeze
  const leaves: Array<{ x0: number; y0: number; speed: number; isAsh?: boolean }> = [
    { x0: 14, y0: 16, speed: 1.0 },
    { x0: 54, y0: 29, speed: 0.85 },
    { x0: 78, y0: 13, speed: 1.15, isAsh: true },
    { x0: 34, y0: 38, speed: 0.9, isAsh: true },
  ];
  leaves.forEach((lf, idx) => {
    const px = ((lf.x0 + t * 96 * lf.speed) % 96 + 96) % 96;
    const py = lf.y0 + Math.sin(t * Math.PI * 2 + idx * 1.7) * 2.5;
    if (lf.isAsh) {
      setAlphaScaled(g, px, py, WIND_PAL.ashFleck, 0.9);
      setAlphaScaled(g, px + 1, py, WIND_PAL.mistSoft, 0.6);
    } else {
      setAlphaScaled(g, px, py, WIND_PAL.leafLit, 0.95);
      setAlphaScaled(g, px + 1, py + (f % 2), WIND_PAL.leafMid, 0.9);
    }
  });

  const canvas = g.toCanvas();
  windCache.set(f, canvas);
  return canvas;
}

/**
 * 2. Ashen Clearing Embers (64×64, 8 frames):
 * Rising glowing ember sparks & floating pale ash flakes drifting in the breeze.
 */
export function drawAshenEmbersFrame(rawFrame: number): HTMLCanvasElement {
  const f = ((rawFrame % 8) + 8) % 8;
  const cached = emberCache.get(f);
  if (cached) return cached;

  const g = new PixelGrid(64, 64);
  const t = f / 8;

  const specks: Array<{
    x0: number;
    y0: number;
    sway: number;
    rise: number;
    kind: 'ember' | 'ash';
    phase: number;
  }> = [
    { x0: 14, y0: 54, sway: 4.5, rise: 48, kind: 'ember', phase: 0.0 },
    { x0: 28, y0: 58, sway: 3.5, rise: 52, kind: 'ember', phase: 0.37 },
    { x0: 44, y0: 52, sway: 5.0, rise: 46, kind: 'ember', phase: 0.62 },
    { x0: 21, y0: 49, sway: 4.0, rise: 44, kind: 'ash', phase: 0.18 },
    { x0: 36, y0: 56, sway: 5.5, rise: 50, kind: 'ash', phase: 0.51 },
    { x0: 51, y0: 50, sway: 3.2, rise: 44, kind: 'ash', phase: 0.84 },
    { x0: 10, y0: 46, sway: 3.0, rise: 40, kind: 'ember', phase: 0.73 },
    { x0: 40, y0: 44, sway: 4.2, rise: 42, kind: 'ember', phase: 0.25 },
  ];

  specks.forEach((sp, idx) => {
    const life = (t + sp.phase) % 1;
    const x = sp.x0 + Math.sin(life * Math.PI * 2 + idx) * sp.sway + life * 7;
    const y = sp.y0 - life * sp.rise;
    const fade = Math.sin(life * Math.PI);

    if (sp.kind === 'ember') {
      const coreCol = life < 0.35 ? EMBER_PAL.coreYellow : life < 0.7 ? EMBER_PAL.amberLit : EMBER_PAL.emberDeep;
      setAlphaScaled(g, x, y, coreCol, fade);
      if (life < 0.6) {
        setAlphaScaled(g, x, y + 1, EMBER_PAL.emberDim, fade * 0.65);
      }
    } else {
      setAlphaScaled(g, x, y, idx % 2 === 0 ? EMBER_PAL.ashPale : EMBER_PAL.ashDark, fade * 0.9);
      setAlphaScaled(g, x + 1, y, EMBER_PAL.ashDark, fade * 0.6);
    }
  });

  const canvas = g.toCanvas();
  emberCache.set(f, canvas);
  return canvas;
}

/**
 * 3. Biome Pollen & Static Motes (64×64, 8 frames):
 * Soft golden garden pollen & petals paired with faint teal static sparks.
 */
export function drawBiomeMotesFrame(rawFrame: number): HTMLCanvasElement {
  const f = ((rawFrame % 8) + 8) % 8;
  const cached = motesCache.get(f);
  if (cached) return cached;

  const g = new PixelGrid(64, 64);
  const t = f / 8;

  const motes: Array<{
    x0: number;
    y0: number;
    rx: number;
    ry: number;
    kind: 'pollen' | 'petal' | 'static';
    phase: number;
  }> = [
    { x0: 15, y0: 18, rx: 5, ry: 3, kind: 'pollen', phase: 0.0 },
    { x0: 25, y0: 36, rx: 4, ry: 3, kind: 'pollen', phase: 0.4 },
    { x0: 19, y0: 48, rx: 6, ry: 2, kind: 'petal', phase: 0.7 },
    { x0: 31, y0: 23, rx: 4, ry: 4, kind: 'pollen', phase: 0.2 },
    { x0: 44, y0: 20, rx: 4, ry: 3, kind: 'static', phase: 0.12 },
    { x0: 51, y0: 38, rx: 3, ry: 4, kind: 'static', phase: 0.55 },
    { x0: 39, y0: 46, rx: 5, ry: 2.5, kind: 'static', phase: 0.85 },
    { x0: 49, y0: 14, rx: 3.5, ry: 3, kind: 'static', phase: 0.33 },
  ];

  motes.forEach((m, idx) => {
    const u = (t + m.phase) % 1;
    const ang = u * Math.PI * 2;
    const x = m.x0 + Math.cos(ang + idx) * m.rx;
    const y = m.y0 + Math.sin(ang * 1.5) * m.ry;
    const pulse = 0.5 + 0.5 * Math.sin(ang * 2);

    if (m.kind === 'pollen') {
      setAlphaScaled(g, x, y, pulse > 0.6 ? MOTES_PAL.pollenHi : MOTES_PAL.pollenGold, 0.95);
      setAlphaScaled(g, x + 1, y, MOTES_PAL.pollenDim, 0.55);
    } else if (m.kind === 'petal') {
      setAlphaScaled(g, x, y, MOTES_PAL.petalBlue, 0.9);
      setAlphaScaled(g, x + 1, y + (f % 2), MOTES_PAL.pollenHi, 0.55);
    } else {
      setAlphaScaled(g, x, y, pulse > 0.55 ? MOTES_PAL.staticHi : MOTES_PAL.staticDim, 0.95);
      if (pulse > 0.72) {
        setAlphaScaled(g, x - 1, y, MOTES_PAL.staticDim, 0.65);
        setAlphaScaled(g, x + 1, y, MOTES_PAL.staticDim, 0.65);
      }
    }
  });

  const canvas = g.toCanvas();
  motesCache.set(f, canvas);
  return canvas;
}

export const PARTICLE_EFFECTS: ParticleEffectDef[] = [
  {
    id: 'ambient_arena_wind',
    name: 'Arena Wind Gusts',
    category: 'particle',
    effectKind: 'arena_wind',
    biomeLabel: 'All Biomes · Arena Ambience',
    abilityName: 'Ambient Breeze',
    trigger: 'Continuous periodic wind gusts sweeping across the hex arena',
    targetDescription: 'Translucent pixel breeze ribbons with carried olive leaves and ash flecks',
    framesPerAnim: 8,
    cellW: 96,
    cellH: 48,
    summary:
      'Subtle curling wind ribbons and carried foliage/ash motes that blow gently across the 3-biome battlefield without obscuring unit bars or combat VFX.',
    designSpecs: [
      '96×48px native pixel-art looping breeze ribbon',
      'Translucent slate-white mist curls (#F1F5F9 / #CBD5E1 / #94A3B8)',
      'Biome-carried olive leaf & pale ash specks drifting along current',
      'Seamless 8-frame horizontal sweep loop',
    ],
    frameLabels: [
      'Gust Enter',
      'Curl Rise',
      'Mid Sweep',
      'Crest Swirl',
      'Carry Leaf',
      'Tail Drift',
      'Mist Fade',
      'Calm Reset',
    ],
    drawFn: drawArenaWindFrame,
  },
  {
    id: 'ambient_ashen_embers',
    name: 'Ashen Clearing Embers',
    category: 'particle',
    effectKind: 'ashen_embers',
    biomeLabel: 'Ashen Clearing · Center Zone',
    abilityName: 'Smoldering Drift',
    trigger: 'Continuous slow-rising embers & ash across neutral center hexes',
    targetDescription: 'Warm amber cinders and charred gray ash flakes swaying upward in the wind',
    framesPerAnim: 8,
    cellW: 64,
    cellH: 64,
    summary:
      'Low-density rising heat cinders and drifting ash particles that bring subtle atmospheric warmth to the neutral Ashen Clearing.',
    designSpecs: [
      '64×64px native looping ambient cinder particle cell',
      'Warm gold-to-amber cooling gradient (#FDE047 → #F59E0B → #D97706)',
      'Paired neutral gray ash flakes (#9CA3AF / #6B7280) with wind sway',
      '8-frame staggered rise-and-fade loop',
    ],
    frameLabels: [
      'Spark Lift',
      'Drift Right',
      'Glow Peak',
      'Sway Up',
      'Ash Float',
      'Amber Cool',
      'High Fade',
      'Cycle Loop',
    ],
    drawFn: drawAshenEmbersFrame,
  },
  {
    id: 'ambient_biome_motes',
    name: 'Pollen & Static Motes',
    category: 'particle',
    effectKind: 'biome_motes',
    biomeLabel: 'Castle Garden & Crash Site',
    abilityName: 'Biome Micro-Particles',
    trigger: 'Ambient golden garden pollen (West) & calm teal static dust (East)',
    targetDescription: 'Floating sunlit pollen specks on the Castle side and teal relay dust on the Crash side',
    framesPerAnim: 8,
    cellW: 64,
    cellH: 64,
    summary:
      'Contrasting micro-ambience particles linking Magic & Machines: gentle golden pollen and bluebell petals on Castle Grounds opposite faint teal static motes over wrecked bots.',
    designSpecs: [
      '64×64px native dual-biome micro-mote cell',
      'Golden garden pollen (#FEF08A / #FFD95A) & bluebell petal flecks',
      'Machines teal static sparks (#2EE6D0 / #14B8A6) pulsing softly',
      'Seamless 8-frame orbital float loop',
    ],
    frameLabels: [
      'Float In',
      'Pollen Shimmer',
      'Static Pulse',
      'Mid Orbit',
      'Cross Drift',
      'Teal Glint',
      'Soft Bob',
      'Loop Close',
    ],
    drawFn: drawBiomeMotesFrame,
  },
];

export function makeParticleEffectSheet(effect: ParticleEffectDef): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = effect.cellW * effect.framesPerAnim;
  sheet.height = effect.cellH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.imageSmoothingEnabled = false;
  for (let f = 0; f < effect.framesPerAnim; f++) {
    const fc = effect.drawFn(f);
    ctx.drawImage(fc, f * effect.cellW, 0);
  }
  return sheet;
}
