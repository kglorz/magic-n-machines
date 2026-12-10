/**
 * Procedural Pixel Art Environment Tileset Engine (Ashen Clearing · 4×2 Hex Sheet)
 *
 * Strictly flat, chunky square-pixel art matching the Magic & Machines hex autobattler:
 * - Identical pointy-top hexagons centered in equal 48×48 cells (232×120 native 4×2 sheet)
 * - Thick dark outline in very dark navy (#1B1830), NEVER pure black inside tiles
 * - Big visible square pixels, hard edges, zero gradients, zero blur, zero anti-aliasing, zero dithering
 * - Three-quarter top-down view, light from top-left, calm low-contrast palette
 *   (13 tile colors + #000000 black sheet background = 14 <= 16)
 * - 8 subtle variations of neutral ash gray ground (#3A3A42) with tiny ash specks,
 *   a few muted ember dots, and small pebbles. Low contrast. No units.
 */

import {
  ENV_SHEET_GAP,
  ENV_SHEET_MARGIN,
  ENV_TILE_SIZE,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
  HEX_MASK,
  fillHexPatch,
} from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const ASH_COLS = 4;
export const ASH_ROWS = 2;

export const ASH_SHEET_W =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * ASH_COLS + ENV_SHEET_GAP * (ASH_COLS - 1); // 232px
export const ASH_SHEET_H =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * ASH_ROWS + ENV_SHEET_GAP * (ASH_ROWS - 1); // 120px

// Calm low-contrast 13-color Ashen Clearing palette (+ #000000 sheet background = 14 <= 16)
export const ASH_PAL = {
  outline: hex('#2E2F37'),     // 1. Subtle 1px muted ash-slate outer hex border
  sootDark: hex('#262730'),    // 2. Tiny dark soot / cinder speck
  ashDark: hex('#2D2E36'),     // 3. Dark ash ground shade
  ashSoftDark: hex('#34353D'), // 4. Very subtle recessed ash shade patch
  ashMid: hex('#3A3A42'),      // 5. Primary neutral ash gray ground
  ashLight: hex('#44454E'),    // 6. Subtle light ash drift patch
  ashPale: hex('#525460'),     // 7. Tiny pale ash speck
  ashFlake: hex('#60626E'),    // 8. Rare faint pale ash flake highlight
  stoneDark: hex('#32333B'),   // 9. Small pebble underside shadow
  stoneMid: hex('#494A52'),    // 10. Small pebble flat face
  stoneLight: hex('#595A63'),  // 11. Small pebble top-left catchlight
  emberDim: hex('#7E3E26'),    // 12. Muted dim ember cinder speck
  emberDot: hex('#AE562C'),    // 13. Subtle tiny warm ember dot (low contrast)
  sheetBlack: hex('#000000'),  // 14. Pure black background between cells ONLY
} as const;

export const ASH_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Muted Ash Border', hex: '#2E2F37', role: 'Subtle 1px outer hex perimeter outline' },
  { name: 'Dark Soot Speck', hex: '#262730', role: 'Tiny 1px charred soot & cinder specks' },
  { name: 'Ash Gray Dark', hex: '#2D2E36', role: 'Dark ash shade' },
  { name: 'Ash Shadow Soft', hex: '#34353D', role: 'Ultra-subtle flat ground variation patch' },
  { name: 'Neutral Ash Gray', hex: '#3A3A42', role: 'Primary calm ground base fill' },
  { name: 'Ash Gray Light', hex: '#44454E', role: 'Faint ash drift patch' },
  { name: 'Pale Ash Speck', hex: '#525460', role: 'Tiny 1px pale ash flecks' },
  { name: 'Light Ash Flake', hex: '#60626E', role: 'Subtle 1px settled ash flake dot' },
  { name: 'Ash Pebble Dark', hex: '#32333B', role: 'Small pebble underside shadow' },
  { name: 'Ash Pebble Mid', hex: '#494A52', role: 'Small low-contrast pebble body' },
  { name: 'Ash Pebble Light', hex: '#595A63', role: 'Small pebble top-left catch' },
  { name: 'Dim Cinder Dot', hex: '#7E3E26', role: 'Muted cooling cinder base speck' },
  { name: 'Soft Ember Dot', hex: '#AE562C', role: 'Tiny sparse 1px ember dot' },
];

/** Single 1px or 2x1 tiny pale ash speck */
function drawAshSpeck(grid: PixelGrid, x: number, y: number, bright = false, wide = false): void {
  fillHexPatch(grid, x, y, 1, 1, bright ? ASH_PAL.ashFlake : ASH_PAL.ashPale);
  if (wide) {
    fillHexPatch(grid, x + 1, y, 1, 1, ASH_PAL.ashPale);
  }
}

/** Tiny 1px or 2px dark soot speck */
function drawSootSpeck(grid: PixelGrid, x: number, y: number, wide = false): void {
  fillHexPatch(grid, x, y, wide ? 2 : 1, 1, ASH_PAL.sootDark);
}

/** Tiny 1px muted ember dot, optionally paired with a 1px dim cooling cinder pixel */
function drawEmberDot(grid: PixelGrid, x: number, y: number, pairedDim = true): void {
  fillHexPatch(grid, x, y, 1, 1, ASH_PAL.emberDot);
  if (pairedDim) {
    fillHexPatch(grid, x + 1, y, 1, 1, ASH_PAL.emberDim);
  }
}

/** Small 2x2 or 3x2 low-contrast ash pebble with top-left catchlight */
function drawSmallPebble(grid: PixelGrid, x: number, y: number, wide = false): void {
  if (wide) {
    fillHexPatch(grid, x, y, 2, 1, ASH_PAL.stoneLight);
    fillHexPatch(grid, x + 2, y, 1, 1, ASH_PAL.stoneMid);
    fillHexPatch(grid, x, y + 1, 1, 1, ASH_PAL.stoneMid);
    fillHexPatch(grid, x + 1, y + 1, 2, 1, ASH_PAL.stoneDark);
  } else {
    fillHexPatch(grid, x, y, 1, 1, ASH_PAL.stoneLight);
    fillHexPatch(grid, x + 1, y, 1, 1, ASH_PAL.stoneMid);
    fillHexPatch(grid, x, y + 1, 2, 1, ASH_PAL.stoneDark);
  }
}

/** Builds base 48×48 pointy-top neutral ash hex tile (#3A3A42) with subtle 1px border */
function createBaseAshHex(variant: number): PixelGrid {
  const g = new PixelGrid(ENV_TILE_SIZE, ENV_TILE_SIZE);

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;
      if (!HEX_MASK.fill[y][x]) {
        g.set(x, y, ASH_PAL.outline);
        continue;
      }

      g.set(x, y, ASH_PAL.ashMid);
    }
  }

  // Subtle low-contrast flat ash ground clusters (no noise, no gradients)
  const v = variant % 4;
  if (v === 0) {
    fillHexPatch(g, 13, 14, 5, 2, ASH_PAL.ashLight);
    fillHexPatch(g, 25, 29, 6, 2, ASH_PAL.ashSoftDark);
    fillHexPatch(g, 27, 28, 3, 1, ASH_PAL.ashSoftDark);
  } else if (v === 1) {
    fillHexPatch(g, 16, 12, 5, 2, ASH_PAL.ashLight);
    fillHexPatch(g, 26, 18, 5, 2, ASH_PAL.ashSoftDark);
    fillHexPatch(g, 14, 28, 6, 2, ASH_PAL.ashSoftDark);
  } else if (v === 2) {
    fillHexPatch(g, 20, 12, 6, 2, ASH_PAL.ashLight);
    fillHexPatch(g, 13, 22, 4, 2, ASH_PAL.ashLight);
    fillHexPatch(g, 24, 27, 6, 2, ASH_PAL.ashSoftDark);
  } else {
    fillHexPatch(g, 16, 16, 5, 2, ASH_PAL.ashLight);
    fillHexPatch(g, 27, 22, 5, 2, ASH_PAL.ashSoftDark);
    fillHexPatch(g, 18, 31, 5, 2, ASH_PAL.ashSoftDark);
  }

  return g;
}

function drawAshenTileById(id: string): PixelGrid {
  switch (id) {
    // ── ROW 1: 4 Calm Neutral Ash Variations ──────────────────────────────
    case 'ash_clearing_01': {
      const g = createBaseAshHex(0);
      drawAshSpeck(g, 16, 21, false);
      drawAshSpeck(g, 29, 17, false);
      drawAshSpeck(g, 23, 33, true);
      drawSootSpeck(g, 26, 25);
      return g;
    }
    case 'ash_clearing_02': {
      const g = createBaseAshHex(1);
      drawAshSpeck(g, 15, 19, true);
      drawAshSpeck(g, 22, 24, false, true);
      drawAshSpeck(g, 31, 28, false);
      drawSootSpeck(g, 19, 31);
      drawSmallPebble(g, 27, 15, false);
      return g;
    }
    case 'ash_clearing_03': {
      const g = createBaseAshHex(2);
      drawSmallPebble(g, 17, 24, false);
      drawSmallPebble(g, 28, 20, true);
      drawAshSpeck(g, 22, 16, false);
      drawAshSpeck(g, 24, 32, true);
      drawSootSpeck(g, 15, 18);
      return g;
    }
    case 'ash_clearing_04': {
      const g = createBaseAshHex(3);
      drawSootSpeck(g, 18, 20, true);
      drawSootSpeck(g, 29, 29);
      drawEmberDot(g, 24, 24, true);
      drawAshSpeck(g, 15, 28, false);
      drawAshSpeck(g, 27, 15, true);
      return g;
    }

    // ── ROW 2: 4 Subtle Ember, Pebble & Ash Speck Variations ──────────────
    case 'ash_clearing_05': {
      const g = createBaseAshHex(1);
      drawEmberDot(g, 18, 22, true);
      drawEmberDot(g, 28, 28, false);
      drawSootSpeck(g, 27, 28);
      drawSootSpeck(g, 22, 16);
      drawAshSpeck(g, 14, 26, true);
      drawAshSpeck(g, 30, 19, false);
      return g;
    }
    case 'ash_clearing_06': {
      const g = createBaseAshHex(0);
      drawSmallPebble(g, 19, 22, true);
      drawSmallPebble(g, 23, 25, false);
      drawSmallPebble(g, 16, 25, false);
      drawAshSpeck(g, 29, 18, true);
      drawAshSpeck(g, 26, 32, false);
      drawSootSpeck(g, 15, 19);
      return g;
    }
    case 'ash_clearing_07': {
      const g = createBaseAshHex(3);
      fillHexPatch(g, 18, 22, 3, 1, ASH_PAL.ashSoftDark);
      drawSootSpeck(g, 19, 21, true);
      drawEmberDot(g, 20, 22, false);
      drawEmberDot(g, 29, 20, true);
      drawAshSpeck(g, 15, 29, false, true);
      drawAshSpeck(g, 25, 31, true);
      return g;
    }
    case 'ash_clearing_08':
    default: {
      const g = createBaseAshHex(2);
      drawSmallPebble(g, 16, 21, false);
      drawSmallPebble(g, 27, 27, true);
      drawEmberDot(g, 23, 23, true);
      drawEmberDot(g, 18, 30, false);
      drawAshSpeck(g, 28, 17, false);
      drawAshSpeck(g, 21, 15, true);
      drawSootSpeck(g, 31, 24);
      return g;
    }
  }
}

const RAW_ASH_TILES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 — Calm Ash Ground & Light Specks
  {
    id: 'ash_clearing_01',
    group: 'plain',
    groupLabel: 'Row 1 · Neutral Ash Ground',
    name: 'Ashen Clearing I (Calm Drift)',
    shortLabel: 'Drift I',
    ashRatio: 1,
    accentHex: '#3A3A42',
    description:
      'Clean neutral ash gray ground (#3A3A42) with low-contrast shading shelves and four tiny settled ash and soot specks.',
  },
  {
    id: 'ash_clearing_02',
    group: 'plain',
    groupLabel: 'Row 1 · Neutral Ash Ground',
    name: 'Ashen Clearing II (Ash Specks)',
    shortLabel: 'Ash Specks',
    ashRatio: 1,
    accentHex: '#525460',
    description:
      'Subtle ash-dusted variation featuring tiny pale ash flecks (#525460 / #60626E), a soot pin, and one small pebble.',
  },
  {
    id: 'ash_clearing_03',
    group: 'plain',
    groupLabel: 'Row 1 · Neutral Ash Ground',
    name: 'Ashen Clearing III (Sparse Pebbles)',
    shortLabel: 'Two Pebbles',
    ashRatio: 1,
    accentHex: '#494A52',
    description:
      'Low-contrast ash ground accented by two small 2–3px worn pebbles and minimal ash dust specks.',
  },
  {
    id: 'ash_clearing_04',
    group: 'plain',
    groupLabel: 'Row 1 · Neutral Ash Ground',
    name: 'Ashen Clearing IV (Quiet Cinder)',
    shortLabel: 'Quiet Cinder',
    ashRatio: 1,
    accentHex: '#AE562C',
    description:
      'Neutral ash clearing tile with tiny dark soot marks, ash flecks, and a single muted 2px ember dot.',
  },

  // Row 2 — Subtle Pebbles, Ash & Ember Dots
  {
    id: 'ash_clearing_05',
    group: 'detail',
    groupLabel: 'Row 2 · Ash, Embers & Pebbles',
    name: 'Ashen Clearing V (Ember Dots)',
    shortLabel: 'Ember Dots',
    ashRatio: 1,
    accentHex: '#AE562C',
    description:
      'Calm ash floor bearing two sparse warm ember dots (#AE562C / #7E3E26) alongside tiny soot and pale ash specks.',
  },
  {
    id: 'ash_clearing_06',
    group: 'detail',
    groupLabel: 'Row 2 · Ash, Embers & Pebbles',
    name: 'Ashen Clearing VI (Pebble Cluster)',
    shortLabel: 'Pebble Trio',
    ashRatio: 1,
    accentHex: '#595A63',
    description:
      'Compact trio of small 2–3px low-contrast ash pebbles framed by subtle pale ash and soot specks.',
  },
  {
    id: 'ash_clearing_07',
    group: 'detail',
    groupLabel: 'Row 2 · Ash, Embers & Pebbles',
    name: 'Ashen Clearing VII (Soot & Sparks)',
    shortLabel: 'Soot & Dots',
    ashRatio: 1,
    accentHex: '#7E3E26',
    description:
      'Neutral ash tile with a soft cinder smudge, two tiny muted ember dots, and sparse light ash flakes.',
  },
  {
    id: 'ash_clearing_08',
    group: 'detail',
    groupLabel: 'Row 2 · Ash, Embers & Pebbles',
    name: 'Ashen Clearing VIII (Pebbles & Embers)',
    shortLabel: 'Pebble Ember',
    ashRatio: 1,
    accentHex: '#AE562C',
    description:
      'Balanced clearing tile combining two small worn pebbles, two tiny ember dots, and scattered ash specks.',
  },
];

export const ENV_ASHEN_CLEARING_TILES: EnvTileDef[] = RAW_ASH_TILES.map((item, idx) => {
  const col = idx % ASH_COLS;
  const row = Math.floor(idx / ASH_COLS);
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
    drawFn: () => drawAshenTileById(item.id).toCanvas(),
  };
});

export function buildAshenTileGrid(id: string): PixelGrid {
  return drawAshenTileById(id);
}

export function buildAshenClearingSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(ASH_SHEET_W, ASH_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(ASH_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const tile of ENV_ASHEN_CLEARING_TILES) {
    const tg = drawAshenTileById(tile.id);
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

export function makeAshenClearingSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildAshenClearingSheetGrid(bgMode).toCanvas();
}

export function buildAshenClearingMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Environment Tileset (Ashen Clearing)',
    version: '1.0.0',
    theme: 'Ashen Clearing',
    style: {
      projection: '3/4 top-down, light from top-left',
      hexOrientation: 'pointy-top',
      outlineHex: '#2E2F37',
      groundHex: '#3A3A42',
      groundRangeHex: ['#2D2E36', '#44454E'],
      emberAccentHex: '#AE562C',
      contrast: 'low',
      units: 'none',
      maxColors: 16,
      paletteCount: ASH_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: ASH_SHEET_W,
      height: ASH_SHEET_H,
      layout: `${ASH_COLS}x${ASH_ROWS}`,
      cellSize: { width: ENV_TILE_SIZE, height: ENV_TILE_SIZE },
      margin: ENV_SHEET_MARGIN,
      gap: ENV_SHEET_GAP,
      backgroundHex: '#000000',
    },
    tiles: ENV_ASHEN_CLEARING_TILES.map((t) => ({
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
