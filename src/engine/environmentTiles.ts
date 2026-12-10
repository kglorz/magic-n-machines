/**
 * Procedural Pixel Art Environment Tileset Engine (Castle Grounds · 4×4 Hex Sheet)
 *
 * Strictly flat, chunky square-pixel art matching the Magic & Machines hex autobattler:
 * - Pointy-topped hexagons centered identically in equal 48×48 cells
 * - Thick dark outline in very dark navy (#1B1830), NEVER pure black inside tiles
 * - Big visible square pixels, hard edges, zero gradients, zero blur, zero anti-aliasing, zero dithering
 * - Three-quarter top-down view, light from top-left, calm low-contrast palette (14 tile colors + #000000 bg = 15 <= 16)
 * - Row 1 (01–04): 4 plain dusky warm olive-moss ground variations (#3D3F2F – #4E5239)
 * - Row 2 (05–08): 4 small 2–3px detail variations (flower, pebble cluster, cobble patch, crack)
 * - Row 3 (09–12): 4 edge variations with a slightly darker rim (#2E3028 / #3D3F2F)
 * - Row 4 (13–16): 4 progressive right-side ash gray (#3A3A42) fades (slight -> almost all ash)
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';

export type EnvSheetBgMode = 'black' | 'transparent' | 'night';

export const ENV_TILE_SIZE = 48;
export const ENV_COLS = 4;
export const ENV_ROWS = 4;
export const ENV_SHEET_MARGIN = 8;
export const ENV_SHEET_GAP = 8;

export const ENV_SHEET_W =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * ENV_COLS + ENV_SHEET_GAP * (ENV_COLS - 1); // 232px
export const ENV_SHEET_H =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * ENV_ROWS + ENV_SHEET_GAP * (ENV_ROWS - 1); // 232px

// Exact 14-color calm Castle Grounds tile palette (+ #000000 sheet background = 15 <= 16)
export const ENV_PAL = {
  outline: hex('#36382C'),      // 1. Subtle 1px muted olive-slate outer hex border
  oliveRimDark: hex('#2E3028'), // 2. Fissure crack recess & deep moss accent
  oliveDark: hex('#3D3F2F'),    // 3. Dark olive-moss shade patch
  oliveMid: hex('#464935'),     // 4. Primary dusky warm olive-moss ground
  oliveLight: hex('#4E5239'),   // 5. Light olive-moss shade patch
  oliveTuft: hex('#5A5E42'),    // 6. Faint 2px grass tuft tip highlight
  ashDark: hex('#2E2F37'),      // 7. Dark neutral ash outline & shade
  ashMid: hex('#3A3A42'),       // 8. Neutral ash gray ground (board center blend)
  ashLight: hex('#494A54'),     // 9. Light neutral ash patch
  stoneDark: hex('#35353B'),    // 10. Worn cobble / pebble underside
  stoneMid: hex('#4B4B52'),     // 11. Worn cobble / pebble flat stone
  stoneLight: hex('#5C5C64'),   // 12. Worn cobble / pebble top-left glint
  flowerPetal: hex('#C8C29E'),  // 13. Muted cream petal accent (2–3px wildflower)
  flowerCenter: hex('#8D86A8'), // 14. Muted night lilac flower center
  sheetBlack: hex('#000000'),   // 15. Flat solid pure black background between cells ONLY
} as const;

export interface EnvPaletteSwatch {
  name: string;
  hex: string;
  role: string;
}

export const ENV_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Muted Olive Border', hex: '#36382C', role: 'Subtle 1px outer hex perimeter outline' },
  { name: 'Deep Moss Shade', hex: '#2E3028', role: 'Earth crack recess & deep moss accent' },
  { name: 'Olive Moss Dark', hex: '#3D3F2F', role: 'Dark olive-moss ground patch' },
  { name: 'Olive Moss Mid', hex: '#464935', role: 'Primary calm castle grounds fill' },
  { name: 'Olive Moss Light', hex: '#4E5239', role: 'Light olive-moss ground patch' },
  { name: 'Faint Grass Tuft', hex: '#5A5E42', role: 'Subtle 2px grass blade highlight' },
  { name: 'Ash Gray Dark', hex: '#2E2F37', role: 'Ash transition border & shade' },
  { name: 'Neutral Ash Gray', hex: '#3A3A42', role: 'Middle-board blend target shade' },
  { name: 'Ash Gray Light', hex: '#494A54', role: 'Ash transition ground patch' },
  { name: 'Worn Stone Dark', hex: '#35353B', role: 'Cobble & pebble shadow' },
  { name: 'Worn Stone Mid', hex: '#4B4B52', role: 'Buried cobblestone flat face' },
  { name: 'Worn Stone Light', hex: '#5C5C64', role: 'Pebble & cobble top-left catch' },
  { name: 'Calm Blossom Cream', hex: '#C8C29E', role: 'Tiny 2–3px wildflower petals' },
  { name: 'Night Lilac Heart', hex: '#8D86A8', role: 'Tiny wildflower center dot' },
];

export type EnvTileRowGroup = 'plain' | 'detail' | 'edge' | 'ash_fade';

export interface EnvTileDef {
  id: string;
  index: number;
  row: number;
  col: number;
  group: EnvTileRowGroup;
  groupLabel: string;
  name: string;
  shortLabel: string;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  ashRatio: number; // 0..1 visual ash coverage for preview & board placement
  accentHex: string;
  description: string;
  drawFn: () => HTMLCanvasElement;
}

/**
 * Normalized pointy-top hexagon distance around symmetric center (23.5, 23.5).
 * Returns <= 1.0 inside a pointy-topped hexagon whose aspect matches √3 : 2.
 */
function pointyHexNorm(x: number, y: number, halfW: number, halfH: number): number {
  const cx = (ENV_TILE_SIZE - 1) / 2; // 23.5
  const cy = (ENV_TILE_SIZE - 1) / 2; // 23.5
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  return Math.max(dx / halfW, dx / (2 * halfW) + dy / halfH);
}

const OUTER_HALF_W = 19.3;
const OUTER_HALF_H = 22.3;

// Precompute identical 4-way symmetric outer mask and thick 2px inner fill mask
export const HEX_MASK: {
  outer: boolean[][];
  fill: boolean[][];
  topLeftBevel: boolean[][];
  botRightBevel: boolean[][];
  deepRim: boolean[][];
} = (() => {
  const size = ENV_TILE_SIZE;
  const outer: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const fill: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const topLeftBevel: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const botRightBevel: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const deepRim: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      outer[y][x] = pointyHexNorm(x, y, OUTER_HALF_W, OUTER_HALF_H) <= 1.0;
    }
  }

  // Thick 2px dark navy outline via Euclidean inner erosion (r = 2px)
  const isWithinOuterDist = (x: number, y: number, rSq: number): boolean => {
    const r = Math.ceil(Math.sqrt(rSq));
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || !outer[ny][nx]) {
          return true;
        }
      }
    }
    return false;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!outer[y][x]) continue;
      fill[y][x] = !isWithinOuterDist(x, y, 1.1); // Subtle continuous 1px outline
    }
  }

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (!fill[y][x]) continue;
      const openNW = !fill[y - 1][x] || !fill[y][x - 1] || !fill[y - 1][x - 1];
      const openSE = !fill[y + 1][x] || !fill[y][x + 1] || !fill[y + 1][x + 1];
      topLeftBevel[y][x] = openNW && x + y <= 49;
      botRightBevel[y][x] = openSE && x + y >= 43;

      // 2px inner ring for darker rim tiles (Row 3)
      const nearInnerEdge =
        !fill[y - 1][x] ||
        !fill[y + 1][x] ||
        !fill[y][x - 1] ||
        !fill[y][x + 1] ||
        !fill[y - 2]?.[x] ||
        !fill[y + 2]?.[x] ||
        !fill[y][x - 2] ||
        !fill[y][x + 2];
      deepRim[y][x] = nearInnerEdge;
    }
  }

  return { outer, fill, topLeftBevel, botRightBevel, deepRim };
})();

/** Helper to place chunky flat-color rectangles strictly inside the hex interior fill */
export function fillHexPatch(
  grid: PixelGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  col: ColorRGBA
): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (yy < 0 || xx < 0 || yy >= ENV_TILE_SIZE || xx >= ENV_TILE_SIZE) continue;
      if (HEX_MASK.fill[yy][xx]) {
        grid.set(xx, yy, col);
      }
    }
  }
}

const fillPatch = fillHexPatch;

/** Faint 2–3px chunky pixel grass tuft (flat olive-dark base + olive-tuft tip) */
function drawGrassTuft(grid: PixelGrid, x: number, y: number, flip = false): void {
  const dir = flip ? -1 : 1;
  fillPatch(grid, x, y, 2, 1, ENV_PAL.oliveDark);
  fillPatch(grid, x, y - 1, 1, 1, ENV_PAL.oliveTuft);
  fillPatch(grid, x + dir, y - 1, 1, 1, ENV_PAL.oliveLight);
}

/** Tiny 2–3px calm pebble with top-left light bevel */
function drawTinyPebble(
  grid: PixelGrid,
  x: number,
  y: number,
  wide = false,
  onAsh = false
): void {
  const hi = onAsh ? ENV_PAL.ashLight : ENV_PAL.stoneLight;
  const mid = ENV_PAL.stoneMid;
  const sh = onAsh ? ENV_PAL.ashDark : ENV_PAL.stoneDark;
  if (wide) {
    fillPatch(grid, x, y, 2, 1, hi);
    fillPatch(grid, x + 2, y, 1, 1, mid);
    fillPatch(grid, x, y + 1, 1, 1, mid);
    fillPatch(grid, x + 1, y + 1, 2, 1, sh);
  } else {
    fillPatch(grid, x, y, 1, 1, hi);
    fillPatch(grid, x + 1, y, 1, 1, mid);
    fillPatch(grid, x, y + 1, 2, 1, sh);
  }
}

/** Tiny worn sunken cobblestone (3–4px wide, 2–3px tall, low contrast) */
function drawWornCobble(grid: PixelGrid, x: number, y: number, w: number, h: number): void {
  fillPatch(grid, x, y, w, h, ENV_PAL.stoneMid);
  fillPatch(grid, x, y, Math.max(1, w - 1), 1, ENV_PAL.stoneLight);
  fillPatch(grid, x, y + h - 1, w, 1, ENV_PAL.stoneDark);
  fillPatch(grid, x + w - 1, y, 1, h, ENV_PAL.stoneDark);
}

/** Builds base 48×48 pointy-top hex tile with subtle 1px perimeter border and flat ground fill */
function createBaseOliveHex(variant: number, _darkerRim = false): PixelGrid {
  const g = new PixelGrid(ENV_TILE_SIZE, ENV_TILE_SIZE);

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;
      if (!HEX_MASK.fill[y][x]) {
        g.set(x, y, ENV_PAL.outline);
        continue;
      }

      g.set(x, y, ENV_PAL.oliveMid);
    }
  }

  // Subtle calm flat moss patches (no noise, no gradients, big square pixel clusters)
  if (variant === 0) {
    fillPatch(g, 13, 13, 6, 2, ENV_PAL.oliveLight);
    fillPatch(g, 14, 15, 4, 1, ENV_PAL.oliveLight);
    fillPatch(g, 25, 29, 7, 2, ENV_PAL.oliveDark);
    fillPatch(g, 27, 28, 3, 1, ENV_PAL.oliveDark);
  } else if (variant === 1) {
    fillPatch(g, 15, 11, 5, 2, ENV_PAL.oliveLight);
    fillPatch(g, 26, 17, 5, 2, ENV_PAL.oliveDark);
    fillPatch(g, 14, 27, 6, 2, ENV_PAL.oliveDark);
    fillPatch(g, 16, 26, 3, 1, ENV_PAL.oliveDark);
  } else if (variant === 2) {
    fillPatch(g, 20, 12, 6, 2, ENV_PAL.oliveLight);
    fillPatch(g, 13, 21, 5, 2, ENV_PAL.oliveLight);
    fillPatch(g, 24, 26, 6, 3, ENV_PAL.oliveDark);
  } else {
    fillPatch(g, 16, 16, 5, 2, ENV_PAL.oliveLight);
    fillPatch(g, 27, 21, 5, 2, ENV_PAL.oliveDark);
    fillPatch(g, 18, 31, 6, 2, ENV_PAL.oliveDark);
  }

  return g;
}

/**
 * Stepped organic ash-gray boundary profile x = f(y) for Row 4 tiles.
 * Produces clean chunky horizontal steps with 0 dithering and 0 anti-aliasing.
 */
function buildAshThreshold(y: number, stage: 1 | 2 | 3 | 4): number {
  const cy = 23.5;
  const wave = Math.round(Math.sin((y - cy) * 0.34) * 2 + Math.cos((y - 10) * 0.22));
  const stepSnap = Math.floor(wave / 1) * 1;
  switch (stage) {
    case 1: // ~25% ash on right
      return 31 + stepSnap;
    case 2: // ~50% ash on right
      return 24 + stepSnap;
    case 3: // ~75% ash on right
      return 16 + stepSnap;
    case 4: // ~92% almost all ash (slim olive hint at far left)
      return 11 + Math.min(1, stepSnap);
  }
}

function drawAshFadeTile(stage: 1 | 2 | 3 | 4): PixelGrid {
  const g = createBaseOliveHex(stage - 1, false);

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    const seamX = buildAshThreshold(y, stage);
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;
      if (!HEX_MASK.fill[y][x]) {
        if (x >= seamX) {
          g.set(x, y, ENV_PAL.ashDark);
        }
        continue;
      }

      if (x >= seamX) {
        g.set(x, y, ENV_PAL.ashMid);
      } else if (x >= seamX - 2 && (y % 5 === 1 || y % 7 === 2)) {
        // Chunky 2px flat olive-dark transition seam between moss and ash (no dithering)
        g.set(x, y, ENV_PAL.oliveDark);
      }
    }
  }

  // Subtle flat ash highlight & shade patches on the ash side
  if (stage === 1) {
    fillPatch(g, 33, 21, 3, 2, ENV_PAL.ashDark);
    drawGrassTuft(g, 15, 22);
    drawGrassTuft(g, 20, 32, true);
    drawTinyPebble(g, 32, 27, false, true);
  } else if (stage === 2) {
    fillPatch(g, 27, 15, 4, 2, ENV_PAL.ashLight);
    fillPatch(g, 29, 28, 5, 2, ENV_PAL.ashDark);
    drawGrassTuft(g, 13, 19);
    drawWornCobble(g, 22, 23, 3, 2); // bridge stone across seam
    drawTinyPebble(g, 31, 22, false, true);
  } else if (stage === 3) {
    fillPatch(g, 21, 14, 5, 2, ENV_PAL.ashLight);
    fillPatch(g, 26, 26, 6, 2, ENV_PAL.ashDark);
    drawGrassTuft(g, 11, 25);
    drawTinyPebble(g, 23, 21, true, true);
    drawTinyPebble(g, 30, 30, false, true);
  } else {
    fillPatch(g, 18, 12, 6, 2, ENV_PAL.ashLight);
    fillPatch(g, 25, 25, 6, 2, ENV_PAL.ashDark);
    fillPatch(g, 19, 32, 5, 2, ENV_PAL.ashDark);
    drawTinyPebble(g, 20, 21, false, true);
    drawTinyPebble(g, 31, 19, false, true);
  }

  return g;
}

function drawCastleTileById(id: string): PixelGrid {
  switch (id) {
    // ── ROW 1: 4 Plain Olive-Moss Variations ──────────────────────────────
    case 'plain_01': {
      const g = createBaseOliveHex(0);
      drawGrassTuft(g, 15, 26);
      drawGrassTuft(g, 28, 19, true);
      return g;
    }
    case 'plain_02': {
      const g = createBaseOliveHex(1);
      drawGrassTuft(g, 21, 22);
      fillPatch(g, 29, 31, 2, 1, ENV_PAL.oliveDark);
      return g;
    }
    case 'plain_03': {
      const g = createBaseOliveHex(2);
      drawGrassTuft(g, 13, 19);
      drawGrassTuft(g, 27, 29, true);
      drawGrassTuft(g, 22, 36);
      return g;
    }
    case 'plain_04': {
      const g = createBaseOliveHex(3);
      drawWornCobble(g, 23, 18, 3, 2); // very faint worn stone hint
      drawGrassTuft(g, 15, 29);
      return g;
    }

    // ── ROW 2: 4 Small Detail Variations (2–3px max motifs) ───────────────
    case 'detail_flower': {
      const g = createBaseOliveHex(0);
      // Tiny 3×3 wildflower (petal cross + 1px lilac center + 2px stem)
      fillPatch(g, 20, 20, 1, 1, ENV_PAL.flowerPetal);
      fillPatch(g, 19, 21, 1, 1, ENV_PAL.flowerPetal);
      fillPatch(g, 21, 21, 1, 1, ENV_PAL.flowerPetal);
      fillPatch(g, 20, 22, 1, 1, ENV_PAL.flowerPetal);
      fillPatch(g, 20, 21, 1, 1, ENV_PAL.flowerCenter);
      fillPatch(g, 20, 23, 1, 1, ENV_PAL.oliveDark);
      fillPatch(g, 21, 23, 1, 1, ENV_PAL.oliveTuft);
      drawGrassTuft(g, 29, 28, true);
      return g;
    }
    case 'detail_pebbles': {
      const g = createBaseOliveHex(1);
      // Compact cluster of three 2–3px flat pebbles
      drawTinyPebble(g, 18, 22, true);
      drawTinyPebble(g, 22, 24, false);
      drawTinyPebble(g, 16, 25, false);
      drawGrassTuft(g, 28, 17);
      return g;
    }
    case 'detail_cobble': {
      const g = createBaseOliveHex(2);
      // Small patch of worn cobblestones (3 low-contrast flat stones)
      drawWornCobble(g, 18, 20, 4, 2);
      drawWornCobble(g, 23, 21, 3, 2);
      drawWornCobble(g, 20, 23, 4, 2);
      drawGrassTuft(g, 14, 27);
      return g;
    }
    case 'detail_crack': {
      const g = createBaseOliveHex(3);
      // Subtle stepped ground crack (1px dark recess + top-left glint)
      const pts: Array<[number, number]> = [
        [18, 21],
        [19, 21],
        [20, 22],
        [21, 22],
        [22, 23],
        [23, 23],
        [24, 24],
        [25, 24],
        [25, 25],
      ];
      for (const [px, py] of pts) {
        fillPatch(g, px, py - 1, 1, 1, ENV_PAL.oliveLight);
      }
      for (const [px, py] of pts) {
        fillPatch(g, px, py, 1, 1, ENV_PAL.oliveRimDark);
      }
      drawTinyPebble(g, 27, 25, false);
      return g;
    }

    // ── ROW 3: 4 Clean Perimeter Variations (shadow-free hex edges) ───────
    case 'edge_full_rim': {
      const g = createBaseOliveHex(0);
      drawGrassTuft(g, 22, 24);
      return g;
    }
    case 'edge_west_flank': {
      const g = createBaseOliveHex(1);
      drawWornCobble(g, 13, 22, 3, 2);
      drawGrassTuft(g, 27, 25, true);
      return g;
    }
    case 'edge_north_wall': {
      const g = createBaseOliveHex(2);
      drawTinyPebble(g, 22, 16, true);
      drawGrassTuft(g, 19, 29);
      return g;
    }
    case 'edge_south_step': {
      const g = createBaseOliveHex(3);
      drawGrassTuft(g, 18, 20);
      drawTinyPebble(g, 26, 27, false);
      return g;
    }

    // ── ROW 4: 4 Right-Side Neutral Ash Gray Fades ────────────────────────
    case 'fade_ash_25':
      return drawAshFadeTile(1);
    case 'fade_ash_50':
      return drawAshFadeTile(2);
    case 'fade_ash_75':
      return drawAshFadeTile(3);
    case 'fade_ash_95':
    default:
      return drawAshFadeTile(4);
  }
}

const RAW_ENV_TILES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 — Plain Variations
  {
    id: 'plain_01',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Olive-Moss',
    name: 'Plain Grounds I (Moss Drift)',
    shortLabel: 'Plain I',
    ashRatio: 0,
    accentHex: '#4E5239',
    description:
      'Calm dusky olive-moss tile (#3D3F2F–#4E5239) with broad flat moss patches and two faint 2px grass tufts.',
  },
  {
    id: 'plain_02',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Olive-Moss',
    name: 'Plain Grounds II (Warm Crown)',
    shortLabel: 'Plain II',
    ashRatio: 0,
    accentHex: '#464935',
    description:
      'Flat olive-moss ground variation with an upper-left highlight shelf and a single understated grass tuft.',
  },
  {
    id: 'plain_03',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Olive-Moss',
    name: 'Plain Grounds III (Meadow)',
    shortLabel: 'Plain III',
    ashRatio: 0,
    accentHex: '#5A5E42',
    description:
      'Balanced olive-moss variant featuring three spaced 2px faint grass tufts so units remain visually dominant.',
  },
  {
    id: 'plain_04',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Olive-Moss',
    name: 'Plain Grounds IV (Buried Stone)',
    shortLabel: 'Plain IV',
    ashRatio: 0,
    accentHex: '#4B4B52',
    description:
      'Quiet olive-moss variant with one tiny worn flagstone hint and soft top-left bevel lighting.',
  },

  // Row 2 — Small 2–3px Details
  {
    id: 'detail_flower',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Wildflower',
    shortLabel: 'Flower',
    ashRatio: 0,
    accentHex: '#C8C29E',
    description:
      'Dusky olive-moss tile accented with a tiny 3×3 muted cream blossom (#C8C29E) and lilac center (#8D86A8).',
  },
  {
    id: 'detail_pebbles',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Pebble Cluster',
    shortLabel: 'Pebbles',
    ashRatio: 0,
    accentHex: '#5C5C64',
    description:
      'Low-contrast olive-moss ground with a compact cluster of three chunky 2–3px worn pebbles.',
  },
  {
    id: 'detail_cobble',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Worn Cobble Patch',
    shortLabel: 'Cobble',
    ashRatio: 0,
    accentHex: '#4B4B52',
    description:
      'Three small sunken castle-courtyard flagstones (3–4px wide) framed softly in olive-moss.',
  },
  {
    id: 'detail_crack',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Ground Crack',
    shortLabel: 'Crack',
    ashRatio: 0,
    accentHex: '#2E3028',
    description:
      'Subtle stepped earth fissure in deep moss (#2E3028) with a 1px caught-light upper lip.',
  },

  // Row 3 — Edge Variations (Darker Rim)
  {
    id: 'edge_full_rim',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Full Darker Rim',
    shortLabel: 'Edge Rim',
    ashRatio: 0,
    accentHex: '#2E3028',
    description:
      'Castle perimeter tile with a thicker darker olive-moss inner rim (#2E3028 / #3D3F2F) framing all six walls.',
  },
  {
    id: 'edge_west_flank',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Left Flank Border',
    shortLabel: 'West Edge',
    ashRatio: 0,
    accentHex: '#3D3F2F',
    description:
      'Outer board-edge variant emphasizing a darker castle curb along the left flank and a tiny border cobble.',
  },
  {
    id: 'edge_north_wall',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Upper Wall Rim',
    shortLabel: 'North Edge',
    ashRatio: 0,
    accentHex: '#2E3028',
    description:
      'Upper perimeter tile with a heavier shadowed top rim for board edges bordering outer battlements.',
  },
  {
    id: 'edge_south_step',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Lower Stepped Rim',
    shortLabel: 'South Edge',
    ashRatio: 0,
    accentHex: '#2E3028',
    description:
      'Lower-edge border variation with a stepped 3px dark olive bevel anchoring the front apron of the arena.',
  },

  // Row 4 — Right-Side Ash Gray Fades
  {
    id: 'fade_ash_25',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Right-Side Ash Fade',
    name: 'Ash Blend I (~25% Right)',
    shortLabel: 'Ash 25%',
    ashRatio: 0.25,
    accentHex: '#3A3A42',
    description:
      'Slight stepped transition into neutral ash gray (#3A3A42) along the right quarter of the hex.',
  },
  {
    id: 'fade_ash_50',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Right-Side Ash Fade',
    name: 'Ash Blend II (~50% Split)',
    shortLabel: 'Ash 50%',
    ashRatio: 0.5,
    accentHex: '#3A3A42',
    description:
      'Half olive-moss, half neutral ash gray (#3A3A42) divided cleanly by a chunky organic stepped seam.',
  },
  {
    id: 'fade_ash_75',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Right-Side Ash Fade',
    name: 'Ash Blend III (~75% Ash)',
    shortLabel: 'Ash 75%',
    ashRatio: 0.75,
    accentHex: '#494A54',
    description:
      'Predominantly neutral ash gray (#3A3A42) with dusky olive-moss lingering along the left third.',
  },
  {
    id: 'fade_ash_95',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Right-Side Ash Fade',
    name: 'Ash Blend IV (~95% Almost Ash)',
    shortLabel: 'Ash 95%',
    ashRatio: 0.95,
    accentHex: '#3A3A42',
    description:
      'Almost all neutral ash gray (#3A3A42) with a subtle olive-moss whisper on the far left to bridge cleanly into the center board.',
  },
];

export const ENV_CASTLE_TILES: EnvTileDef[] = RAW_ENV_TILES.map((item, idx) => {
  const col = idx % ENV_COLS;
  const row = Math.floor(idx / ENV_COLS);
  const sheetX = ENV_SHEET_MARGIN + col * (ENV_TILE_SIZE + ENV_SHEET_GAP);
  const sheetY = ENV_SHEET_MARGIN + row * (ENV_TILE_SIZE + ENV_SHEET_GAP);

  return {
    ...item,
    index: idx + 1,
    row,
    col,
    sheetX,
    sheetY,
    width: ENV_TILE_SIZE,
    height: ENV_TILE_SIZE,
    drawFn: () => drawCastleTileById(item.id).toCanvas(),
  };
});

/** Returns the raw PixelGrid for any tile id (also usable in headless checks). */
export function buildCastleTileGrid(id: string): PixelGrid {
  return drawCastleTileById(id);
}

/** Builds the combined 4×4 Castle Grounds Tile Set PixelGrid (232×232 native). */
export function buildCastleGroundsSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(ENV_SHEET_W, ENV_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(ENV_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const tile of ENV_CASTLE_TILES) {
    const tg = drawCastleTileById(tile.id);
    for (let y = 0; y < ENV_TILE_SIZE; y++) {
      for (let x = 0; x < ENV_TILE_SIZE; x++) {
        const i = (y * ENV_TILE_SIZE + x) * 4;
        if (tg.data[i + 3] === 0) continue;
        sheet.set(tile.sheetX + x, tile.sheetY + y, [
          tg.data[i],
          tg.data[i + 1],
          tg.data[i + 2],
          tg.data[i + 3],
        ]);
      }
    }
  }
  return sheet;
}

/** Builds the combined 4×4 Castle Grounds Tile Set HTMLCanvasElement (232×232). */
export function makeCastleGroundsSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildCastleGroundsSheetGrid(bgMode).toCanvas();
}

export function buildCastleGroundsMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Environment Tileset (Castle Grounds)',
    version: '1.0.0',
    theme: 'The Castle Grounds',
    style: {
      projection: '3/4 top-down, light from top-left',
      hexOrientation: 'pointy-top',
      outlineHex: '#36382C',
      groundRangeHex: ['#3D3F2F', '#4E5239'],
      ashTargetHex: '#3A3A42',
      maxColors: 16,
      paletteCount: ENV_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: ENV_SHEET_W,
      height: ENV_SHEET_H,
      layout: `${ENV_COLS}x${ENV_ROWS}`,
      cellSize: { width: ENV_TILE_SIZE, height: ENV_TILE_SIZE },
      margin: ENV_SHEET_MARGIN,
      gap: ENV_SHEET_GAP,
      backgroundHex: '#000000',
    },
    tiles: ENV_CASTLE_TILES.map((t) => ({
      index: t.index,
      id: t.id,
      name: t.name,
      group: t.group,
      row: t.row,
      col: t.col,
      x: t.sheetX,
      y: t.sheetY,
      width: t.width,
      height: t.height,
      ashRatio: t.ashRatio,
    })),
  };
}
