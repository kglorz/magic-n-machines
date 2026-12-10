/**
 * Procedural Pixel Art Environment Tileset Engine (Robot Crash Site · 4×4 Hex Sheet)
 *
 * Strictly flat, chunky square-pixel art matching the Magic & Machines hex autobattler:
 * - Identical pointy-top hexagons centered in equal 48×48 cells (232×232 native sheet)
 * - Thick dark outline in very dark navy (#1B1830), NEVER pure black inside tiles
 * - Big visible square pixels, hard edges, zero gradients, zero blur, zero anti-aliasing, zero dithering
 * - Three-quarter top-down view, light from top-left, calm low-contrast palette
 *   (15 tile colors + #000000 black sheet background = 16 max)
 * - Row 1 (01–04): 4 plain scorched dark steel-teal ground variations (#1F3A40 – #2C5258)
 * - Row 2 (05–08): 4 small 2–3px detail variations (metal plate, bolt, scorch mark, cable scrap)
 * - Row 3 (09–12): 4 edge variations with a slightly darker scorched rim (#16272C / #1F3A40)
 * - Row 4 (13–16): 4 progressive left-side ash gray (#3A3A42) fades (slight -> almost all ash)
 */

import {
  ENV_COLS,
  ENV_ROWS,
  ENV_SHEET_GAP,
  ENV_SHEET_H,
  ENV_SHEET_MARGIN,
  ENV_SHEET_W,
  ENV_TILE_SIZE,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
  HEX_MASK,
  fillHexPatch,
} from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

// Exact 15-color calm Robot Crash Site tile palette (+ #000000 sheet background = 16 <= 16)
export const CRASH_PAL = {
  outline: hex('#1E363C'),       // 1. Subtle 1px muted dark steel-teal outer hex border
  scorchRimDark: hex('#16272C'), // 2. Blast scorch center speck
  tealDark: hex('#1F3A40'),      // 3. Dark steel-teal ground shade patch
  tealMid: hex('#25464C'),       // 4. Primary calm dark steel-teal ground fill
  tealLight: hex('#2C5258'),     // 5. Light steel-teal ground shade patch
  tealEdgeHi: hex('#356168'),    // 6. Subtle 2px steel-teal crest catchlight
  ashDark: hex('#2E2F37'),       // 7. Dark neutral ash outline & shade
  ashMid: hex('#3A3A42'),        // 8. Neutral ash gray ground (middle-board blend)
  ashLight: hex('#494A54'),      // 9. Light neutral ash patch
  metalDark: hex('#2A343E'),     // 10. Scrap plate / bolt shadow & cable insulation
  metalMid: hex('#455360'),      // 11. Small metal plate & bolt body
  metalLight: hex('#627382'),    // 12. Metal plate & bolt top-left glint
  cableCopper: hex('#7A634C'),   // 13. Muted tarnished copper cable wire tip (1–2px)
  glowTealDim: hex('#239890'),   // 14. Subdued faint teal fissure edge pixel
  glowTeal: hex('#2EE6D0'),      // 15. Thin faint glowing teal crack pixel (2–3px max)
  sheetBlack: hex('#000000'),    // 16. Pure black background between cells ONLY
} as const;

export const CRASH_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Muted Steel Border', hex: '#1E363C', role: 'Subtle 1px outer hex perimeter outline' },
  { name: 'Deep Scorch Core', hex: '#16272C', role: 'Small scorch mark & blast core' },
  { name: 'Steel Teal Dark', hex: '#1F3A40', role: 'Dark steel-teal ground patch' },
  { name: 'Steel Teal Mid', hex: '#25464C', role: 'Primary scorched steel-teal ground fill' },
  { name: 'Steel Teal Light', hex: '#2C5258', role: 'Light steel-teal ground patch' },
  { name: 'Steel Teal Crest', hex: '#356168', role: 'Subtle 2px flat steel ground catchlight' },
  { name: 'Ash Gray Dark', hex: '#2E2F37', role: 'Ash blend border & recessed seam' },
  { name: 'Neutral Ash Gray', hex: '#3A3A42', role: 'Middle-board blend target shade' },
  { name: 'Ash Gray Light', hex: '#494A54', role: 'Ash blend patch & highlight' },
  { name: 'Scrap Iron Dark', hex: '#2A343E', role: 'Metal underside & cable sheath' },
  { name: 'Scrap Iron Mid', hex: '#455360', role: 'Tiny sunken plate & bolt flat face' },
  { name: 'Scrap Iron Light', hex: '#627382', role: 'Tiny plate & bolt top-left glint' },
  { name: 'Muted Copper Wire', hex: '#7A634C', role: '1–2px frayed cable scrap copper core' },
  { name: 'Faint Teal Dim', hex: '#239890', role: 'Subdued hairline fissure edge pixel' },
  { name: 'Arcane Teal Crack', hex: '#2EE6D0', role: 'Tiny 1–2px glowing energy crack speck' },
];

/** Subtle 2px scorched surface speck on dark steel-teal */
function drawTinyScorchSpeck(grid: PixelGrid, x: number, y: number): void {
  fillHexPatch(grid, x, y, 2, 1, CRASH_PAL.scorchRimDark);
  fillHexPatch(grid, x + 1, y + 1, 1, 1, CRASH_PAL.tealDark);
}

/** Tiny 3×2 / 3×3 sunken scrap metal plate (strictly <= 3px scale, low contrast) */
function drawTinyMetalPlate(grid: PixelGrid, x: number, y: number, onAsh = false): void {
  const hi = onAsh ? CRASH_PAL.ashLight : CRASH_PAL.metalLight;
  const mid = CRASH_PAL.metalMid;
  const sh = onAsh ? CRASH_PAL.ashDark : CRASH_PAL.metalDark;
  fillHexPatch(grid, x, y, 3, 2, mid);
  fillHexPatch(grid, x, y, 2, 1, hi);
  fillHexPatch(grid, x + 1, y + 2, 2, 1, sh);
  fillHexPatch(grid, x + 2, y + 1, 1, 1, sh);
}

/** Tiny 3×2 pixel hex bolt resting on steel-teal floor */
function drawTinyBolt(grid: PixelGrid, x: number, y: number, onAsh = false): void {
  const hi = onAsh ? CRASH_PAL.ashLight : CRASH_PAL.metalLight;
  const mid = CRASH_PAL.metalMid;
  const sh = onAsh ? CRASH_PAL.ashDark : CRASH_PAL.metalDark;
  fillHexPatch(grid, x, y, 2, 1, hi);
  fillHexPatch(grid, x + 2, y, 1, 1, sh);
  fillHexPatch(grid, x + 1, y + 1, 1, 1, mid);
  fillHexPatch(grid, x + 1, y + 2, 1, 1, sh);
}

/** Very small faint glowing teal hairline crack (2–3px total, calm) */
function drawTinyTealCrack(grid: PixelGrid, x: number, y: number): void {
  fillHexPatch(grid, x, y, 1, 1, CRASH_PAL.glowTealDim);
  fillHexPatch(grid, x + 1, y, 1, 1, CRASH_PAL.glowTeal);
  fillHexPatch(grid, x + 2, y + 1, 1, 1, CRASH_PAL.glowTealDim);
}

/** Tiny 3×2 frayed cable scrap (2px dark sheath + 1px tarnished copper + 1px dim spark) */
function drawTinyCableScrap(grid: PixelGrid, x: number, y: number): void {
  fillHexPatch(grid, x, y, 2, 1, CRASH_PAL.metalDark);
  fillHexPatch(grid, x + 1, y + 1, 1, 1, CRASH_PAL.metalMid);
  fillHexPatch(grid, x + 2, y + 1, 1, 1, CRASH_PAL.cableCopper);
  fillHexPatch(grid, x + 3, y + 1, 1, 1, CRASH_PAL.glowTealDim);
}

/** Builds base 48×48 pointy-top hex tile with subtle 1px border & flat scorched floor */
function createBaseCrashHex(variant: number, _darkerRim = false): PixelGrid {
  const g = new PixelGrid(ENV_TILE_SIZE, ENV_TILE_SIZE);

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;
      if (!HEX_MASK.fill[y][x]) {
        g.set(x, y, CRASH_PAL.outline);
        continue;
      }

      g.set(x, y, CRASH_PAL.tealMid);
    }
  }

  // Calm chunky steel-teal scorch & plating clusters (zero noise, zero gradients)
  if (variant === 0) {
    fillHexPatch(g, 13, 14, 6, 2, CRASH_PAL.tealLight);
    fillHexPatch(g, 14, 16, 4, 1, CRASH_PAL.tealLight);
    fillHexPatch(g, 25, 29, 7, 2, CRASH_PAL.tealDark);
    fillHexPatch(g, 27, 28, 3, 1, CRASH_PAL.tealDark);
  } else if (variant === 1) {
    fillHexPatch(g, 15, 11, 5, 2, CRASH_PAL.tealLight);
    fillHexPatch(g, 26, 17, 5, 2, CRASH_PAL.tealDark);
    fillHexPatch(g, 14, 27, 6, 2, CRASH_PAL.tealDark);
    fillHexPatch(g, 16, 26, 3, 1, CRASH_PAL.tealDark);
  } else if (variant === 2) {
    fillHexPatch(g, 20, 12, 6, 2, CRASH_PAL.tealLight);
    fillHexPatch(g, 13, 21, 5, 2, CRASH_PAL.tealLight);
    fillHexPatch(g, 24, 26, 6, 3, CRASH_PAL.tealDark);
  } else {
    fillHexPatch(g, 16, 16, 5, 2, CRASH_PAL.tealLight);
    fillHexPatch(g, 27, 21, 5, 2, CRASH_PAL.tealDark);
    fillHexPatch(g, 18, 31, 6, 2, CRASH_PAL.tealDark);
  }

  return g;
}

/**
 * Stepped organic ash-gray boundary profile x = f(y) for Row 4 left-side fade tiles.
 * Pixels with x <= seamX turn into neutral ash gray (#3A3A42), increasing from
 * slight (~25% left) to almost all ash (~95%) to bridge into the center board.
 */
function buildLeftAshThreshold(y: number, stage: 1 | 2 | 3 | 4): number {
  const cy = 23.5;
  const wave = Math.round(Math.sin((y - cy) * 0.34) * 2 + Math.cos((y - 10) * 0.22));
  switch (stage) {
    case 1: // ~25% ash on left
      return 16 + wave;
    case 2: // ~50% ash on left
      return 24 + wave;
    case 3: // ~75% ash on left
      return 31 + wave;
    case 4: // ~95% almost all ash (slim steel-teal hint on far right)
      return 36 + Math.max(-1, wave);
  }
}

function drawCrashAshFadeTile(stage: 1 | 2 | 3 | 4): PixelGrid {
  const g = createBaseCrashHex(stage - 1, false);

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    const seamX = buildLeftAshThreshold(y, stage);
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;
      if (!HEX_MASK.fill[y][x]) {
        if (x <= seamX) {
          g.set(x, y, CRASH_PAL.ashDark);
        }
        continue;
      }

      if (x <= seamX) {
        g.set(x, y, CRASH_PAL.ashMid);
      } else if (x <= seamX + 2 && (y % 5 === 1 || y % 7 === 2)) {
        // Chunky 2px flat steel-teal scorch transition seam (zero dithering)
        g.set(x, y, CRASH_PAL.tealDark);
      }
    }
  }

  // Calm flat patches & tiny 2px crash-site cues preserving transition clarity
  if (stage === 1) {
    fillHexPatch(g, 11, 21, 3, 2, CRASH_PAL.ashDark);
    drawTinyScorchSpeck(g, 28, 22);
    drawTinyTealCrack(g, 25, 29);
  } else if (stage === 2) {
    fillHexPatch(g, 16, 15, 4, 2, CRASH_PAL.ashLight);
    fillHexPatch(g, 14, 28, 5, 2, CRASH_PAL.ashDark);
    drawTinyBolt(g, 22, 23, true); // tiny bridge bolt across seam
    drawTinyScorchSpeck(g, 31, 25);
  } else if (stage === 3) {
    fillHexPatch(g, 22, 14, 5, 2, CRASH_PAL.ashLight);
    fillHexPatch(g, 16, 26, 6, 2, CRASH_PAL.ashDark);
    drawTinyMetalPlate(g, 20, 21, true);
    drawTinyScorchSpeck(g, 33, 24);
  } else {
    fillHexPatch(g, 23, 12, 6, 2, CRASH_PAL.ashLight);
    fillHexPatch(g, 17, 25, 6, 2, CRASH_PAL.ashDark);
    fillHexPatch(g, 24, 32, 5, 2, CRASH_PAL.ashDark);
    drawTinyBolt(g, 19, 20, true);
    drawTinyScorchSpeck(g, 30, 19);
  }

  return g;
}

function drawCrashTileById(id: string): PixelGrid {
  switch (id) {
    // ── ROW 1: 4 Plain Steel-Teal Scorched Variations ─────────────────────
    case 'crash_plain_01': {
      const g = createBaseCrashHex(0);
      drawTinyScorchSpeck(g, 16, 25);
      drawTinyScorchSpeck(g, 28, 19);
      return g;
    }
    case 'crash_plain_02': {
      const g = createBaseCrashHex(1);
      fillHexPatch(g, 19, 20, 2, 1, CRASH_PAL.tealEdgeHi);
      fillHexPatch(g, 28, 30, 2, 1, CRASH_PAL.scorchRimDark);
      return g;
    }
    case 'crash_plain_03': {
      const g = createBaseCrashHex(2);
      drawTinyScorchSpeck(g, 14, 19);
      drawTinyScorchSpeck(g, 27, 28);
      fillHexPatch(g, 21, 35, 2, 1, CRASH_PAL.tealEdgeHi);
      return g;
    }
    case 'crash_plain_04': {
      const g = createBaseCrashHex(3);
      fillHexPatch(g, 24, 19, 2, 1, CRASH_PAL.metalMid);
      fillHexPatch(g, 24, 20, 2, 1, CRASH_PAL.metalDark);
      fillHexPatch(g, 16, 29, 2, 1, CRASH_PAL.scorchRimDark);
      return g;
    }

    // ── ROW 2: 4 Small Detail Variations (Plate, Bolt, Scorch, Cable) ─────
    case 'crash_detail_plate': {
      const g = createBaseCrashHex(0);
      drawTinyMetalPlate(g, 20, 21);
      drawTinyScorchSpeck(g, 28, 27);
      return g;
    }
    case 'crash_detail_bolt': {
      const g = createBaseCrashHex(1);
      drawTinyBolt(g, 20, 22);
      fillHexPatch(g, 27, 18, 1, 1, CRASH_PAL.metalLight);
      fillHexPatch(g, 27, 19, 1, 1, CRASH_PAL.metalDark);
      return g;
    }
    case 'crash_detail_scorch': {
      const g = createBaseCrashHex(2);
      // Small 3×3 charred scorch crater with a very small faint glowing teal crack
      fillHexPatch(g, 19, 21, 3, 2, CRASH_PAL.scorchRimDark);
      fillHexPatch(g, 18, 22, 1, 1, CRASH_PAL.tealDark);
      fillHexPatch(g, 22, 22, 1, 1, CRASH_PAL.tealDark);
      drawTinyTealCrack(g, 20, 22);
      return g;
    }
    case 'crash_detail_cable': {
      const g = createBaseCrashHex(3);
      drawTinyCableScrap(g, 20, 22);
      drawTinyScorchSpeck(g, 15, 25);
      return g;
    }

    // ── ROW 3: 4 Clean Perimeter Variations (shadow-free hex edges) ───────
    case 'crash_edge_full_rim': {
      const g = createBaseCrashHex(0);
      drawTinyScorchSpeck(g, 22, 23);
      return g;
    }
    case 'crash_edge_east_flank': {
      const g = createBaseCrashHex(1);
      drawTinyBolt(g, 17, 23);
      return g;
    }
    case 'crash_edge_north_wall': {
      const g = createBaseCrashHex(2);
      drawTinyMetalPlate(g, 22, 27);
      return g;
    }
    case 'crash_edge_south_step': {
      const g = createBaseCrashHex(3);
      drawTinyTealCrack(g, 21, 20);
      return g;
    }

    // ── ROW 4: 4 Left-Side Neutral Ash Gray Fades ─────────────────────────
    case 'crash_fade_ash_25':
      return drawCrashAshFadeTile(1);
    case 'crash_fade_ash_50':
      return drawCrashAshFadeTile(2);
    case 'crash_fade_ash_75':
      return drawCrashAshFadeTile(3);
    case 'crash_fade_ash_95':
    default:
      return drawCrashAshFadeTile(4);
  }
}

const RAW_CRASH_TILES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 — Plain Variations
  {
    id: 'crash_plain_01',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Steel-Teal',
    name: 'Crash Site I (Scorched Ground)',
    shortLabel: 'Plain I',
    ashRatio: 0,
    accentHex: '#2C5258',
    description:
      'Calm scorched dark steel-teal hex (#1F3A40–#2C5258) with broad flat plating shadows and two subtle 2px scorch flecks.',
  },
  {
    id: 'crash_plain_02',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Steel-Teal',
    name: 'Crash Site II (Teal Crest)',
    shortLabel: 'Plain II',
    ashRatio: 0,
    accentHex: '#25464C',
    description:
      'Quiet steel-teal ground variation featuring a top-left bevel shelf and a tiny 2px scorch mark.',
  },
  {
    id: 'crash_plain_03',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Steel-Teal',
    name: 'Crash Site III (Singed Floor)',
    shortLabel: 'Plain III',
    ashRatio: 0,
    accentHex: '#1F3A40',
    description:
      'Low-contrast scorched steel-teal tile with spaced 2px char flecks so deployed Machine units stay dominant.',
  },
  {
    id: 'crash_plain_04',
    group: 'plain',
    groupLabel: 'Row 1 · Plain Steel-Teal',
    name: 'Crash Site IV (Buried Scrap)',
    shortLabel: 'Plain IV',
    ashRatio: 0,
    accentHex: '#455360',
    description:
      'Calm dark steel-teal ground with a 2×2 recessed scrap metal speck and subtle edge bevel.',
  },

  // Row 2 — Small 2–3px Details
  {
    id: 'crash_detail_plate',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Small Metal Plate',
    shortLabel: 'Metal Plate',
    ashRatio: 0,
    accentHex: '#627382',
    description:
      'Scorched steel-teal tile inlaid with a tiny 3×2 sunken armor plate (#455360 / #627382) and 2px char.',
  },
  {
    id: 'crash_detail_bolt',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Loose Hex Bolt',
    shortLabel: 'Bolt',
    ashRatio: 0,
    accentHex: '#455360',
    description:
      'Low-contrast steel-teal ground bearing a tiny 3×3 pixel hex bolt and 1px rivet speck.',
  },
  {
    id: 'crash_detail_scorch',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Scorch & Teal Crack',
    shortLabel: 'Scorch Mark',
    ashRatio: 0,
    accentHex: '#2EE6D0',
    description:
      'Compact 3×3 charred scorch patch cradling a very small faint glowing teal energy crack (#2EE6D0).',
  },
  {
    id: 'crash_detail_cable',
    group: 'detail',
    groupLabel: 'Row 2 · Small Details (2–3px)',
    name: 'Detail · Tiny Cable Scrap',
    shortLabel: 'Cable',
    ashRatio: 0,
    accentHex: '#7A634C',
    description:
      'Scorched ground accented by a 3×2 frayed cable scrap with muted copper tip (#7A634C) and dim spark pin.',
  },

  // Row 3 — Edge Variations (Darker Rim)
  {
    id: 'crash_edge_full_rim',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Full Scorched Rim',
    shortLabel: 'Edge Rim',
    ashRatio: 0,
    accentHex: '#16272C',
    description:
      'Perimeter tile framed along all six inner edges by a darker scorched steel-teal rim (#16272C).',
  },
  {
    id: 'crash_edge_east_flank',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Right Flank Border',
    shortLabel: 'East Edge',
    ashRatio: 0,
    accentHex: '#1F3A40',
    description:
      'Outer right-flank crash border emphasizing the darker scorched steel rim along the eastern wall.',
  },
  {
    id: 'crash_edge_north_wall',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Upper Perimeter Rim',
    shortLabel: 'North Edge',
    ashRatio: 0,
    accentHex: '#16272C',
    description:
      'Upper board-edge tile with a deeper shadowed scorched rim and a tiny 3×2 sunken metal plate.',
  },
  {
    id: 'crash_edge_south_step',
    group: 'edge',
    groupLabel: 'Row 3 · Darker Edge Rim',
    name: 'Edge · Lower Stepped Rim',
    shortLabel: 'South Edge',
    ashRatio: 0,
    accentHex: '#239890',
    description:
      'Lower-edge crash border with a dark scorched step and a tiny 2px faint glowing teal hairline.',
  },

  // Row 4 — Left-Side Neutral Ash Gray Fades
  {
    id: 'crash_fade_ash_25',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Left-Side Ash Fade',
    name: 'Ash Blend I (~25% Left)',
    shortLabel: 'Ash 25%',
    ashRatio: 0.25,
    accentHex: '#3A3A42',
    description:
      'Slight stepped fade toward neutral ash gray (#3A3A42) along the left quarter of the hex.',
  },
  {
    id: 'crash_fade_ash_50',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Left-Side Ash Fade',
    name: 'Ash Blend II (~50% Split)',
    shortLabel: 'Ash 50%',
    ashRatio: 0.5,
    accentHex: '#3A3A42',
    description:
      'Half neutral ash gray (#3A3A42) on the left, half dark steel-teal on the right, bridged by a tiny bolt.',
  },
  {
    id: 'crash_fade_ash_75',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Left-Side Ash Fade',
    name: 'Ash Blend III (~75% Ash)',
    shortLabel: 'Ash 75%',
    ashRatio: 0.75,
    accentHex: '#494A54',
    description:
      'Predominantly neutral ash gray (#3A3A42) on the left with dark steel-teal lingering along the right flank.',
  },
  {
    id: 'crash_fade_ash_95',
    group: 'ash_fade',
    groupLabel: 'Row 4 · Left-Side Ash Fade',
    name: 'Ash Blend IV (~95% Almost Ash)',
    shortLabel: 'Ash 95%',
    ashRatio: 0.95,
    accentHex: '#3A3A42',
    description:
      'Almost all neutral ash gray (#3A3A42) with a slim steel-teal trace on the far right to merge into center tiles.',
  },
];

export const ENV_CRASH_SITE_TILES: EnvTileDef[] = RAW_CRASH_TILES.map((item, idx) => {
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
    drawFn: () => drawCrashTileById(item.id).toCanvas(),
  };
});

export function buildCrashTileGrid(id: string): PixelGrid {
  return drawCrashTileById(id);
}

export function buildCrashSiteSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(ENV_SHEET_W, ENV_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(CRASH_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const tile of ENV_CRASH_SITE_TILES) {
    const tg = drawCrashTileById(tile.id);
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

export function makeCrashSiteSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildCrashSiteSheetGrid(bgMode).toCanvas();
}

export function buildCrashSiteMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Environment Tileset (Robot Crash Site)',
    version: '1.0.0',
    theme: 'Robot Crash Site',
    style: {
      projection: '3/4 top-down, light from top-left',
      hexOrientation: 'pointy-top',
      outlineHex: '#1E363C',
      groundRangeHex: ['#1F3A40', '#2C5258'],
      crackAccentHex: '#2EE6D0',
      ashTargetHex: '#3A3A42',
      ashBlendSide: 'left',
      maxColors: 16,
      paletteCount: CRASH_PALETTE_SWATCHES.length,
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
    tiles: ENV_CRASH_SITE_TILES.map((t) => ({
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
