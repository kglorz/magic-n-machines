/**
 * Procedural 16-Bit Pixel Art Arcane-Tech Hourglass Engine (32×32 Native Grid)
 *
 * Designed to sit inside the center of the "EPOCH 1" HUD plaque, matching the
 * ornate gold and dark steel palette of the top crests:
 * - Native 32×32 PixelGrid rendered with zero anti-aliasing and crisp 1px #14121D outlines
 * - Clean dark backing (#0E0F14)
 * - State 1: 12 stepped frames per 360° rotation (1 rotation / 2s) with glowing golden
 *            temporal sand (#E2B76B) streaming through the center neck
 * - State 2: 4-frame glass-shatter flash at 0s -> cracked Sudden Death loop with volatile
 *            crimson-orange energy (#FF3B30 / #C85A17), 3x faster spin, 1px vibration jitter,
 *            and pulsing red glow
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';

export const HOURGLASS_SIZE = 32;
export const HOURGLASS_HUD_SIZE = 24;
export const HOURGLASS_FRAME_COUNT = 12;
export const HOURGLASS_SHATTER_FRAME_COUNT = 4;
export const HOURGLASS_COUNTDOWN_CYCLE_MS = 2000;
export const HOURGLASS_COUNTDOWN_STEP_MS = HOURGLASS_COUNTDOWN_CYCLE_MS / HOURGLASS_FRAME_COUNT; // ~166.67ms
export const HOURGLASS_SUDDEN_DEATH_CYCLE_MS = HOURGLASS_COUNTDOWN_CYCLE_MS / 3; // ~666.67ms (3x faster)
export const HOURGLASS_SUDDEN_DEATH_STEP_MS =
  HOURGLASS_SUDDEN_DEATH_CYCLE_MS / HOURGLASS_FRAME_COUNT; // ~55.56ms
export const HOURGLASS_SHATTER_STEP_MS = 75;

export const HOURGLASS_PALETTE = {
  bg: hex('#0E0F14'),
  outline: hex('#14121D'),
  // Clean white & cream-white hourglass icon palette
  bodyWhite: hex('#FFFFFF'),
  creamEdge: hex('#F3E6C4'),
  creamShade: hex('#D8C59E'),
  // Dark interior cavity for high sand contrast
  glassVoid: hex('#171926'),
  // Prominent golden sand (#E2B76B core + bright crest + vivid gold)
  sandBright: hex('#FFEBA6'),
  sandGold: hex('#F6C344'),
  sandCore: hex('#E2B76B'),
  // Legacy tokens kept for compatibility
  goldBright: hex('#F6CA4E'),
  goldMid: hex('#E0B050'),
  goldDark: hex('#9E6728'),
  steelMid: hex('#4D5866'),
  steelDark: hex('#282E38'),
  glassEdge: hex('#F3E6C4'),
  glassGlint: hex('#FFFFFF'),
  // Sudden Death volatile energy & flash
  sdCrimson: hex('#FF3B30'),
  sdOrange: hex('#C85A17'),
  sdHot: hex('#FFB85C'),
  flashWhite: hex('#FFFFFF'),
} as const;

const SD_JITTER_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [0, -1],
  [-1, 0],
  [1, 1],
  [-1, -1],
  [0, 1],
  [-1, 1],
  [1, -1],
  [0, 0],
  [-1, 0],
  [1, 1],
];

function normalizeGridSize(size?: number): number {
  if (typeof size !== 'number' || !Number.isFinite(size)) return HOURGLASS_SIZE;
  return Math.max(16, Math.min(64, Math.round(size)));
}

function glassHalfWidth(absY: number): number {
  const u = Math.max(0, Math.min(1, absY / 8.8));
  return 1.65 + 4.05 * Math.pow(u, 0.72);
}

function applyPixelOutline(fg: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(fg.data);
  const isSolid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < fg.w && y < fg.h && copy[(y * fg.w + x) * 4 + 3] > 0;

  for (let y = 0; y < fg.h; y++) {
    for (let x = 0; x < fg.w; x++) {
      if (isSolid(x, y)) continue;
      if (
        isSolid(x - 1, y) ||
        isSolid(x + 1, y) ||
        isSolid(x, y - 1) ||
        isSolid(x, y + 1)
      ) {
        fg.set(x, y, outlineCol);
      }
    }
  }
}

function isCrackPixel(lx: number, ly: number): boolean {
  const upperCrack =
    ly <= -1.2 &&
    ly >= -7.5 &&
    Math.abs(lx - (-0.3 + Math.sin(ly * 1.45) * 1.25)) < 0.75;
  const lowerCrack =
    ly >= 1.3 &&
    ly <= 7.5 &&
    Math.abs(lx - (0.3 - Math.cos(ly * 1.35) * 1.25)) < 0.75;
  return upperCrack || lowerCrack;
}

interface RasterOptions {
  frameIndex: number;
  suddenDeath: boolean;
  topFill: number; // 0..1
  size?: number;
  jitterX?: number;
  jitterY?: number;
}

function rasterizeHourglassGrid(opts: RasterOptions): PixelGrid {
  const size = normalizeGridSize(opts.size);
  const scale = size / HOURGLASS_SIZE;
  const fg = new PixelGrid(size, size);
  const frame = ((opts.frameIndex % HOURGLASS_FRAME_COUNT) + HOURGLASS_FRAME_COUNT) % HOURGLASS_FRAME_COUNT;
  const theta = (frame / HOURGLASS_FRAME_COUNT) * Math.PI * 2;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const cx = (size - 1) / 2 + (opts.jitterX ?? 0);
  const cy = (size - 1) / 2 + (opts.jitterY ?? 0);

  const topFill = Math.max(0.26, Math.min(0.92, opts.topFill));
  const botFill = Math.max(0.28, Math.min(0.92, 1.12 - topFill));

  // Generous sand fill bands so sand is highly visible in both chambers
  const topSandMinY = -8.2 + (1 - topFill) * 5.0;
  const botSandMaxY = 8.4;
  const botSandMinY = 8.4 - botFill * 5.2;

  const P = HOURGLASS_PALETTE;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / scale;
      const dy = (py - cy) / scale;

      const lx = dx * cosT + dy * sinT;
      const ly = -dx * sinT + dy * cosT;
      const ax = Math.abs(lx);
      const ay = Math.abs(ly);

      // 1. Simple white endcaps with cream-white outer edges
      if (ay >= 8.9 && ay <= 11.4 && ax <= 6.8) {
        const isEdge = ay >= 10.45 || ay <= 9.45 || ax >= 5.55;
        if (ax >= 6.1 && ay >= 10.65) {
          fg.set(px, py, P.creamShade);
        } else if (isEdge) {
          fg.set(px, py, P.creamEdge);
        } else {
          fg.set(px, py, P.bodyWhite);
        }
        continue;
      }

      // 2. Clean white & cream-white hourglass glass frame + high-visibility sand
      if (ay < 8.9) {
        const halfW = glassHalfWidth(ay);
        if (ax <= halfW) {
          const wallDist = halfW - ax;

          // Glass wall: crisp cream-white outer edge framing clean white inner rim
          const wallThick = Math.max(1.32, 1.35 / scale);
          if (wallDist < wallThick) {
            if (opts.suddenDeath && isCrackPixel(lx, ly)) {
              fg.set(px, py, P.sdCrimson);
            } else if (wallDist < wallThick * 0.52) {
              fg.set(px, py, P.creamEdge);
            } else {
              fg.set(px, py, P.bodyWhite);
            }
            continue;
          }

          // Sudden Death glass fracture line
          if (opts.suddenDeath && isCrackPixel(lx, ly)) {
            fg.set(px, py, (Math.round(lx + ly) + frame) % 3 === 0 ? P.sdHot : P.sdCrimson);
            continue;
          }

          // Bright, clear 2px stream pouring through the center waist
          const inStreamX = ax <= Math.max(1.05, 1.1 / scale);
          const inNeckBand = ay <= 6.2;
          if (inStreamX && inNeckBand && ly > topSandMinY - 0.5 && ly < botSandMaxY) {
            const streamPulse = Math.floor(ly * 1.3 - frame * 1.4) % 2 === 0;
            if (opts.suddenDeath) {
              fg.set(px, py, streamPulse ? P.sdHot : P.sdCrimson);
              continue;
            }
            if (ay <= 2.6 || streamPulse || ax <= 0.65) {
              fg.set(px, py, ay <= 1.4 ? P.sandBright : P.sandGold);
              continue;
            }
          }

          // Upper chamber sand fill
          if (ly < -0.9 && ly >= topSandMinY && ax <= halfW - wallThick * 0.92) {
            if (opts.suddenDeath) {
              const swirl = ((px + py + frame) & 1) === 0;
              fg.set(px, py, ly < topSandMinY + 1.2 ? P.sdHot : swirl ? P.sdCrimson : P.sdOrange);
            } else {
              const nearCrest = ly < topSandMinY + 1.2;
              fg.set(px, py, nearCrest ? P.sandBright : lx > 1.3 ? P.sandCore : P.sandGold);
            }
            continue;
          }

          // Lower chamber sand mound fill
          const moundOffset = ax * 0.45;
          if (ly > 1.0 && ly >= botSandMinY + moundOffset && ly <= botSandMaxY && ax <= halfW - wallThick * 0.92) {
            if (opts.suddenDeath) {
              const surge = ((px + py + frame) & 1) === 0;
              fg.set(
                px,
                py,
                ly < botSandMinY + moundOffset + 1.1 ? P.sdHot : surge ? P.sdCrimson : P.sdOrange
              );
            } else {
              const isPeak = ly < botSandMinY + moundOffset + 1.2;
              fg.set(px, py, isPeak ? P.sandBright : lx > 1.3 ? P.sandCore : P.sandGold);
            }
            continue;
          }

          fg.set(px, py, P.glassVoid);
        }
      }
    }
  }

  // Crisp 1-pixel #14121D outline on transparent background
  applyPixelOutline(fg, P.outline);

  // Volatile Sudden Death sparks escaping cracked chamber on transparent canvas
  if (opts.suddenDeath) {
    const sparks: ReadonlyArray<readonly [number, number]> = [
      [-9.5, -6.5],
      [9.5, -5.0],
      [-8.0, 6.5],
      [8.5, 5.5],
    ];
    for (let s = 0; s < sparks.length; s++) {
      if ((frame + s * 2) % 3 !== 0) continue;
      const sx = Math.round(cx + sparks[s][0] * scale) + ((frame + s) % 2 === 0 ? 0 : s % 2 === 0 ? -1 : 1);
      const sy = Math.round(cy + sparks[s][1] * scale) + (s % 2 === 0 ? -1 : 1);
      fg.set(sx, sy, (frame + s) % 2 === 0 ? P.sdHot : P.sdCrimson);
    }
  }

  return fg;
}

function rasterizeShatterFlashGrid(shatterFrame: number, targetSize = HOURGLASS_SIZE): PixelGrid {
  const size = normalizeGridSize(targetSize);
  const scale = size / HOURGLASS_SIZE;
  const mid = (size - 1) / 2;
  const f = Math.max(0, Math.min(HOURGLASS_SHATTER_FRAME_COUNT - 1, shatterFrame));
  const P = HOURGLASS_PALETTE;

  // Base upright cracked hourglass on transparent backing
  const grid = rasterizeHourglassGrid({
    frameIndex: 0,
    suddenDeath: true,
    topFill: 0.25,
    size,
    jitterX: f === 0 ? -1 : f === 1 ? 1 : 0,
    jitterY: f === 1 ? -1 : 0,
  });

  if (f === 0) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ax = Math.abs(x - mid) / scale;
        const ay = Math.abs(y - mid) / scale;
        if (ay <= 8.2 && ax <= glassHalfWidth(ay)) {
          grid.set(x, y, ay < 2.2 || ax < 1.2 ? P.flashWhite : P.sandBright);
        }
      }
    }
    const arm = Math.round(6 * scale);
    for (let d = -arm; d <= arm; d++) {
      grid.set(Math.floor(mid) + d, Math.floor(mid) + d, P.flashWhite);
      grid.set(Math.ceil(mid) - d, Math.floor(mid) + d, P.flashWhite);
    }
  } else if (f === 1) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - mid, y - mid) / scale;
        if (d < 4.2) {
          grid.set(x, y, d < 2.0 ? P.flashWhite : P.sdCrimson);
        } else if (d < 6.0 && (x + y) % 2 === 0) {
          grid.set(x, y, P.sdHot);
        }
      }
    }
    const shards: ReadonlyArray<readonly [number, number]> = [
      [-7.0, -6.0], [7.0, -6.0], [-8.0, 0], [8.0, 0.5], [-7.0, 6.0], [7.0, 6.0],
    ];
    for (const [ox, oy] of shards) {
      const sx = Math.round(mid + ox * scale);
      const sy = Math.round(mid + oy * scale);
      grid.set(sx, sy, P.glassGlint);
      grid.set(sx + (ox < 0 ? 1 : -1), sy, P.sdCrimson);
    }
  } else if (f === 2) {
    const shards: ReadonlyArray<readonly [number, number]> = [
      [-9.5, -7.5], [9.5, -7.5], [-10.5, 0], [10.5, 0.5], [-9.5, 7.5], [9.5, 7.5],
    ];
    for (const [ox, oy] of shards) {
      const sx = Math.round(mid + ox * scale);
      const sy = Math.round(mid + oy * scale);
      grid.set(sx, sy, P.glassGlint);
      grid.set(sx, sy + (oy < 0 ? 1 : -1), P.sdOrange);
    }
  } else {
    const embers: ReadonlyArray<readonly [number, number]> = [
      [-10.5, -8.5], [10.5, -7.0], [-11.0, 1.0], [11.0, -0.5], [-8.5, 9.5], [8.5, 8.5],
    ];
    for (const [ox, oy] of embers) {
      const ex = Math.round(mid + ox * scale);
      const ey = Math.round(mid + oy * scale);
      grid.set(ex, ey, (ex + ey) % 2 === 0 ? P.sdOrange : P.sdCrimson);
    }
  }

  return grid;
}

const countdownCache = new Map<string, HTMLCanvasElement>();
const shatterCache = new Map<string, HTMLCanvasElement>();
const suddenDeathCache = new Map<string, HTMLCanvasElement>();

export function buildHourglassCountdownGrid(
  frameIndex: number,
  topFill = 0.72,
  size = HOURGLASS_SIZE
): PixelGrid {
  const f = ((frameIndex % HOURGLASS_FRAME_COUNT) + HOURGLASS_FRAME_COUNT) % HOURGLASS_FRAME_COUNT;
  const fillBucket = Math.max(0, Math.min(5, Math.round(topFill * 5)));
  const quantizedFill = 0.22 + (fillBucket / 5) * 0.65;
  return rasterizeHourglassGrid({
    frameIndex: f,
    suddenDeath: false,
    topFill: quantizedFill,
    size,
  });
}

export function buildHourglassShatterGrid(
  shatterFrame: number,
  size = HOURGLASS_SIZE
): PixelGrid {
  const f = Math.max(0, Math.min(HOURGLASS_SHATTER_FRAME_COUNT - 1, shatterFrame));
  return rasterizeShatterFlashGrid(f, size);
}

export function buildHourglassSuddenDeathGrid(
  frameIndex: number,
  size = HOURGLASS_SIZE
): PixelGrid {
  const f = ((frameIndex % HOURGLASS_FRAME_COUNT) + HOURGLASS_FRAME_COUNT) % HOURGLASS_FRAME_COUNT;
  const [jitterX, jitterY] = SD_JITTER_OFFSETS[f % SD_JITTER_OFFSETS.length];
  return rasterizeHourglassGrid({
    frameIndex: f,
    suddenDeath: true,
    topFill: 0.48,
    size,
    jitterX,
    jitterY,
  });
}

/**
 * Draws a quantized State 1 (30s countdown) frame at native target size (24×24 or 32×32).
 * `topFill` is quantized into 6 sand drainage buckets (0..5) so frames cache cleanly.
 */
export function getHourglassCountdownCanvas(
  frameIndex: number,
  topFill = 0.72,
  size = HOURGLASS_SIZE
): HTMLCanvasElement {
  const s = normalizeGridSize(size);
  const f = ((frameIndex % HOURGLASS_FRAME_COUNT) + HOURGLASS_FRAME_COUNT) % HOURGLASS_FRAME_COUNT;
  const fillBucket = Math.max(0, Math.min(5, Math.round(topFill * 5)));
  const key = `${s}:${f}:${fillBucket}`;
  const cached = countdownCache.get(key);
  if (cached) return cached;

  const canvas = buildHourglassCountdownGrid(f, topFill, s).toCanvas();
  countdownCache.set(key, canvas);
  return canvas;
}

/**
 * Draws one of the 4 glass-shatter transition frames played at 0 seconds.
 */
export function getHourglassShatterCanvas(
  shatterFrame: number,
  size = HOURGLASS_SIZE
): HTMLCanvasElement {
  const s = normalizeGridSize(size);
  const f = Math.max(0, Math.min(HOURGLASS_SHATTER_FRAME_COUNT - 1, shatterFrame));
  const key = `${s}:${f}`;
  const cached = shatterCache.get(key);
  if (cached) return cached;

  const canvas = buildHourglassShatterGrid(f, s).toCanvas();
  shatterCache.set(key, canvas);
  return canvas;
}

/**
 * Draws one of the 12 fast-spinning Sudden Death loop frames with cracked glass,
 * volatile crimson-orange energy (#FF3B30 / #C85A17), 1px vibration jitter, and pulsing glow.
 */
export function getHourglassSuddenDeathCanvas(
  frameIndex: number,
  size = HOURGLASS_SIZE
): HTMLCanvasElement {
  const s = normalizeGridSize(size);
  const f = ((frameIndex % HOURGLASS_FRAME_COUNT) + HOURGLASS_FRAME_COUNT) % HOURGLASS_FRAME_COUNT;
  const key = `${s}:${f}`;
  const cached = suddenDeathCache.get(key);
  if (cached) return cached;

  const canvas = buildHourglassSuddenDeathGrid(f, s).toCanvas();
  suddenDeathCache.set(key, canvas);
  return canvas;
}

export function clearHourglassCache(): void {
  countdownCache.clear();
  shatterCache.clear();
  suddenDeathCache.clear();
}
