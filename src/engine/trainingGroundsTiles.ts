/**
 * Procedural Pixel Art Hex Tiles: Plain Grass (3 Variants) & Training Tile
 *
 * Strictly flat, hard-edged native 100x100 pixel art:
 * - Pointy-top hexagon centered at (50, 44), circumradius ~34 px (~59 px wide, ~68 px tall)
 * - 1 px dark outline (#302c2e) around the entire silhouette
 * - 6 px 2.5D soil edge along the two bottom sides only (#7b4e16 upper 3 px, #5d3a10 lower 3 px)
 * - Top face flat top-down with top-left light (#b8ea62) and bottom-right shade (#4a8a2c)
 * - Exact 16-color snapped palette, zero gradients, zero blur, zero anti-aliasing, alpha 0 or 255 only
 */

import type { EnvPaletteSwatch, EnvSheetBgMode, EnvTileDef } from './environmentTiles';
import { ColorRGBA, PixelGrid, hex, mulberry32, rgbaToHex } from './pixel';

export const TRAINING_TILE_SIZE = 100;
export const TRAINING_COLS = 4;
export const TRAINING_ROWS = 1;
export const TRAINING_SHEET_W = TRAINING_TILE_SIZE * TRAINING_COLS; // 400
export const TRAINING_SHEET_H = TRAINING_TILE_SIZE * TRAINING_ROWS; // 100
export const TRAINING_HEX_CX = 50;
export const TRAINING_HEX_CY = 44;
export const TRAINING_HEX_RADIUS = 34;

export const TRAINING_TILE_PAL = {
  outline: hex('#302c2e'),
  soilUpper: hex('#7b4e16'),
  soilLower: hex('#5d3a10'),
  grassBase: hex('#7fc23a'),
  grassDark: hex('#5aa032'),
  grassLight: hex('#a9e04e'),
  grassSparkle: hex('#d6f28f'),
  rimLight: hex('#b8ea62'),
  rimShade: hex('#4a8a2c'),
  flowerCream: hex('#f4e9c1'),
  flowerGold: hex('#fde047'),
  dirtDark: hex('#946835'),
  dirtMid: hex('#c28c55'),
  dirtLight: hex('#dcae73'),
  pebbleLight: hex('#9badb7'),
  pebbleShadow: hex('#6f828d'),
} as const;

export const ALLOWED_TRAINING_PALETTE_HEXES = new Set<string>([
  '#302C2E',
  '#7B4E16',
  '#5D3A10',
  '#7FC23A',
  '#5AA032',
  '#A9E04E',
  '#D6F28F',
  '#B8EA62',
  '#4A8A2C',
  '#F4E9C1',
  '#FDE047',
  '#946835',
  '#C28C55',
  '#DCAE73',
  '#9BADB7',
  '#6F828D',
]);

export type TrainingTileId =
  | 'plain_grass_01'
  | 'plain_grass_02'
  | 'plain_grass_03'
  | 'training_tile';

export interface TrainingTileSpec {
  id: TrainingTileId;
  kind: 'plain_grass' | 'training_tile';
  variant?: number;
  file: string;
  label: string;
}

export const TRAINING_TILES: TrainingTileSpec[] = [
  {
    id: 'plain_grass_01',
    kind: 'plain_grass',
    variant: 1,
    file: 'plain_grass_01.png',
    label: 'Plain Grass Variant 1',
  },
  {
    id: 'plain_grass_02',
    kind: 'plain_grass',
    variant: 2,
    file: 'plain_grass_02.png',
    label: 'Plain Grass Variant 2',
  },
  {
    id: 'plain_grass_03',
    kind: 'plain_grass',
    variant: 3,
    file: 'plain_grass_03.png',
    label: 'Plain Grass Variant 3',
  },
  {
    id: 'training_tile',
    kind: 'training_tile',
    file: 'training_tile.png',
    label: 'Training Tile',
  },
];

function pointyHexNorm(x: number, y: number, cx: number, cy: number, halfW: number, halfH: number): number {
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  return Math.max(dx / halfW, dx / (2 * halfW) + dy / halfH);
}

interface HexGeometryMasks {
  topFill: boolean[][];
  topInterior: boolean[][];
  rimLightMask: boolean[][];
  rimShadeMask: boolean[][];
  soilUpperMask: boolean[][];
  soilLowerMask: boolean[][];
  outlineMask: boolean[][];
  bottomYByCol: number[];
}

/**
 * Shared exact hex + 6 px soil skirt + 1 px silhouette outline masks.
 * All 4 tiles use these identical masks so every tile lines up pixel-for-pixel in the grid.
 */
export const TRAINING_HEX_GEOMETRY: HexGeometryMasks = (() => {
  const S = TRAINING_TILE_SIZE;
  const topFill = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const topInterior = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const rimLightMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const rimShadeMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const soilUpperMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const soilLowerMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const outlineMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const bottomYByCol = Array<number>(S).fill(-1);

  // Inner hex fill sized so adding the 1 px outer outline yields:
  // width = 59 px (x = 21..79), top-face height = 68 px tip-to-tip (y = 10..78), centered at (50, 44).
  const fillHalfW = 28.44;
  const fillHalfH = 33.0;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (pointyHexNorm(x, y, TRAINING_HEX_CX, TRAINING_HEX_CY, fillHalfW, fillHalfH) <= 1.0) {
        topFill[y][x] = true;
        if (y > bottomYByCol[x]) bottomYByCol[x] = y;
      }
    }
  }

  // Classify inner rim light (top-left edges), rim shade (bottom-right edges), and safe interior
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      if (!topFill[y][x]) continue;
      const openUp = !topFill[y - 1][x];
      const openDown = !topFill[y + 1][x];
      const openLeft = !topFill[y][x - 1];
      const openRight = !topFill[y][x + 1];
      const onPerimeter = openUp || openDown || openLeft || openRight;

      if (!onPerimeter) {
        topInterior[y][x] = true;
        continue;
      }

      // Light comes from top-left:
      // Top-left inner edges = upper-left slant (x <= 50, openUp || openLeft) + left vertical wall (x < 30, openLeft)
      // Bottom-right inner edges = right vertical wall (x > 70, openRight) + lower-right slant (x >= 50, openDown || openRight)
      const isTopLeftEdge = (x <= TRAINING_HEX_CX && y <= 28 && (openUp || openLeft)) || (x < TRAINING_HEX_CX - 10 && y <= 60 && openLeft);
      const isBotRightEdge = (x >= TRAINING_HEX_CX && y >= 60 && (openDown || openRight)) || (x > TRAINING_HEX_CX + 10 && y >= 28 && openRight);

      if (isTopLeftEdge && !isBotRightEdge) {
        rimLightMask[y][x] = true;
      } else if (isBotRightEdge && !isTopLeftEdge) {
        rimShadeMask[y][x] = true;
      }
    }
  }

  // 6 px soil edge along the two bottom sides only (upper 3 px #7b4e16, lower 3 px #5d3a10)
  for (let x = 0; x < S; x++) {
    const botY = bottomYByCol[x];
    if (botY < 0) continue;
    for (let dy = 1; dy <= 3; dy++) {
      if (botY + dy < S) soilUpperMask[botY + dy][x] = true;
    }
    for (let dy = 4; dy <= 6; dy++) {
      if (botY + dy < S) soilLowerMask[botY + dy][x] = true;
    }
  }

  // Combined opaque body mask (top hex + 6 px soil edge)
  const inBody = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= S || y >= S) return false;
    return topFill[y][x] || soilUpperMask[y][x] || soilLowerMask[y][x];
  };

  // 1 px dark outline #302c2e around the entire silhouette via 4-connected dilation
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (inBody(x, y)) continue;
      if (inBody(x - 1, y) || inBody(x + 1, y) || inBody(x, y - 1) || inBody(x, y + 1)) {
        outlineMask[y][x] = true;
      }
    }
  }

  return {
    topFill,
    topInterior,
    rimLightMask,
    rimShadeMask,
    soilUpperMask,
    soilLowerMask,
    outlineMask,
    bottomYByCol,
  };
})();

/** Builds the shared flat-grass hex base + 6 px soil edge + 1 px outline + subtle ~5% dark/light scatter */
function createBaseBrightGrassHex(): {
  grid: PixelGrid;
  safeFeatureMask: boolean[][];
} {
  const S = TRAINING_TILE_SIZE;
  const g = new PixelGrid(S, S);
  const M = TRAINING_HEX_GEOMETRY;

  // Safe mask >= 2 px inside topFill so tufts & flowers never break the crisp inner rim
  const safeFeatureMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  for (let y = 2; y < S - 2; y++) {
    for (let x = 2; x < S - 2; x++) {
      if (
        M.topInterior[y][x] &&
        M.topInterior[y - 1][x] &&
        M.topInterior[y + 1][x] &&
        M.topInterior[y][x - 1] &&
        M.topInterior[y][x + 1]
      ) {
        safeFeatureMask[y][x] = true;
      }
    }
  }

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (M.outlineMask[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.outline);
      } else if (M.soilUpperMask[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.soilUpper);
      } else if (M.soilLowerMask[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.soilLower);
      } else if (M.rimLightMask[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.rimLight);
      } else if (M.rimShadeMask[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.rimShade);
      } else if (M.topFill[y][x]) {
        g.set(x, y, TRAINING_TILE_PAL.grassBase);
      }
    }
  }

  // Uniform ~5% scattered dark pixels & ~5% scattered light pixels across topInterior
  // Identical base texture across variants so Plain Grass variants differ only in tuft & flower placement.
  const rng = mulberry32(42197);
  for (let y = 10; y < 80; y += 2) {
    for (let x = 20; x < 80; x += 2) {
      // Sample 1 pixel inside each 2x2 cell (~25% of cells for dark, ~25% for light => ~5% total each)
      const r = rng();
      const px = x + (rng() < 0.5 ? 0 : 1);
      const py = y + (rng() < 0.5 ? 0 : 1);
      if (!M.topInterior[py]?.[px]) continue;
      if (r < 0.21) {
        g.set(px, py, TRAINING_TILE_PAL.grassDark);
      } else if (r < 0.39) {
        g.set(px, py, TRAINING_TILE_PAL.grassLight);
      } else if (r < 0.425) {
        g.set(px, py, TRAINING_TILE_PAL.grassSparkle);
      }
    }
  }

  return { grid: g, safeFeatureMask };
}

/** Tiny grass tuft: 1 dark pixel (#5aa032) with 2 light pixels (#a9e04e / #d6f28f) above it */
function drawGrassTuft(
  g: PixelGrid,
  x: number,
  y: number,
  sparkleTip: boolean,
  mirror: boolean
): void {
  const topLeftX = mirror ? x - 1 : x;
  const topRightX = mirror ? x : x + 1;
  g.set(x, y, TRAINING_TILE_PAL.grassDark);
  g.set(topLeftX, y - 1, sparkleTip ? TRAINING_TILE_PAL.grassSparkle : TRAINING_TILE_PAL.grassLight);
  g.set(topRightX, y - 1, TRAINING_TILE_PAL.grassLight);
}

/** Tiny 2 px flower (#f4e9c1) with an optional #fde047 pixel */
function drawTinyFlower(
  g: PixelGrid,
  x: number,
  y: number,
  hasGoldCenter: boolean,
  horizontal: boolean
): void {
  g.set(x, y, TRAINING_TILE_PAL.flowerCream);
  if (horizontal) {
    g.set(x + 1, y, TRAINING_TILE_PAL.flowerCream);
    if (hasGoldCenter) {
      g.set(x, y - 1, TRAINING_TILE_PAL.flowerGold);
    }
  } else {
    g.set(x, y - 1, TRAINING_TILE_PAL.flowerCream);
    if (hasGoldCenter) {
      g.set(x + 1, y, TRAINING_TILE_PAL.flowerGold);
    }
  }
}

/**
 * Generates candidate grass tuft positions on a jittered grid so ~40 tufts
 * distribute evenly across the hex without overlapping or forming tiling seams.
 */
function placeTuftsAndFlowers(
  g: PixelGrid,
  safeMask: boolean[][],
  blockedMask: boolean[][] | null,
  seed: number,
  targetTufts: number,
  flowers: Array<{ x: number; y: number; gold: boolean; horiz: boolean }>
): void {
  const S = TRAINING_TILE_SIZE;
  const occupied = Array.from({ length: S }, () => Array<boolean>(S).fill(false));

  const markOccupied = (cx: number, cy: number, radius: number) => {
    for (let yy = cy - radius; yy <= cy + radius; yy++) {
      for (let xx = cx - radius; xx <= cx + radius; xx++) {
        if (xx >= 0 && yy >= 0 && xx < S && yy < S) occupied[yy][xx] = true;
      }
    }
  };

  // Place flowers first so tufts never collide with flowers
  for (const fl of flowers) {
    const pts = [
      [fl.x, fl.y],
      fl.horiz ? [fl.x + 1, fl.y] : [fl.x, fl.y - 1],
      ...(fl.gold ? [fl.horiz ? [fl.x, fl.y - 1] : [fl.x + 1, fl.y]] : []),
    ];
    const ok = pts.every(([px, py]) => safeMask[py]?.[px] && !blockedMask?.[py]?.[px] && !occupied[py]?.[px]);
    if (ok) {
      drawTinyFlower(g, fl.x, fl.y, fl.gold, fl.horiz);
      markOccupied(fl.x, fl.y, 3);
    }
  }

  // Generate candidate cells on a 7x6 jittered lattice covering the hex interior
  const rng = mulberry32(seed);
  const candidates: Array<{ x: number; y: number; mirror: boolean; sparkle: boolean }> = [];
  for (let gy = 14; gy <= 73; gy += 6) {
    for (let gx = 24; gx <= 75; gx += 6) {
      const jx = gx + Math.floor(rng() * 4);
      const jy = gy + Math.floor(rng() * 4);
      const mirror = rng() < 0.5;
      const sparkle = rng() < 0.16;
      candidates.push({ x: jx, y: jy, mirror, sparkle });
    }
  }

  // Shuffle candidates deterministically
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  let placed = 0;
  const canPlaceTuft = (x: number, y: number, mirror: boolean): boolean => {
    const lx = mirror ? x - 1 : x;
    const rx = mirror ? x : x + 1;
    const pts = [
      [x, y],
      [lx, y - 1],
      [rx, y - 1],
    ];
    for (const [px, py] of pts) {
      if (!safeMask[py]?.[px]) return false;
      if (blockedMask?.[py]?.[px]) return false;
      if (occupied[py]?.[px]) return false;
    }
    return true;
  };

  for (const c of candidates) {
    if (placed >= targetTufts) break;
    if (canPlaceTuft(c.x, c.y, c.mirror)) {
      drawGrassTuft(g, c.x, c.y, c.sparkle, c.mirror);
      markOccupied(c.x, c.y, 2);
      placed++;
    }
  }

  // Second pass with relaxed 1 px spacing if any tufts still needed (ensures ~40 on plain tiles)
  if (placed < targetTufts) {
    for (let attempt = 0; attempt < 400 && placed < targetTufts; attempt++) {
      const x = 23 + Math.floor(rng() * 54);
      const y = 14 + Math.floor(rng() * 61);
      const mirror = rng() < 0.5;
      const sparkle = rng() < 0.16;
      if (canPlaceTuft(x, y, mirror)) {
        drawGrassTuft(g, x, y, sparkle, mirror);
        markOccupied(x, y, 2);
        placed++;
      }
    }
  }
}

export function buildPlainGrassTileGrid(variant: 1 | 2 | 3): PixelGrid {
  const { grid, safeFeatureMask } = createBaseBrightGrassHex();

  const flowerConfigs: Record<1 | 2 | 3, Array<{ x: number; y: number; gold: boolean; horiz: boolean }>> = {
    1: [
      { x: 38, y: 27, gold: true, horiz: true },
      { x: 61, y: 36, gold: false, horiz: false },
      { x: 36, y: 54, gold: false, horiz: true },
      { x: 56, y: 61, gold: true, horiz: false },
    ],
    2: [
      { x: 55, y: 24, gold: false, horiz: true },
      { x: 33, y: 40, gold: true, horiz: false },
      { x: 62, y: 51, gold: true, horiz: true },
      { x: 45, y: 64, gold: false, horiz: false },
    ],
    3: [
      { x: 42, y: 23, gold: true, horiz: false },
      { x: 64, y: 38, gold: false, horiz: true },
      { x: 44, y: 48, gold: false, horiz: true },
      { x: 55, y: 66, gold: true, horiz: false },
    ],
  };

  const seeds: Record<1 | 2 | 3, number> = {
    1: 11047,
    2: 22913,
    3: 33851,
  };

  placeTuftsAndFlowers(grid, safeFeatureMask, null, seeds[variant], 40, flowerConfigs[variant]);
  return grid;
}

/** 2x2 pixel pebble: 3 pixels #9badb7 (top-left light) + 1 bottom-right #6f828d shadow pixel */
function drawDirtPebble(g: PixelGrid, x: number, y: number): void {
  g.set(x, y, TRAINING_TILE_PAL.pebbleLight);
  g.set(x + 1, y, TRAINING_TILE_PAL.pebbleLight);
  g.set(x, y + 1, TRAINING_TILE_PAL.pebbleLight);
  g.set(x + 1, y + 1, TRAINING_TILE_PAL.pebbleShadow);
}

export function buildTrainingTileGrid(): PixelGrid {
  const S = TRAINING_TILE_SIZE;
  const { grid, safeFeatureMask } = createBaseBrightGrassHex();

  // Slightly irregular worn dirt oval (~46 px wide x 32 px tall), centered a few px below hex center (50, 48)
  const dcx = 50;
  const dcy = 48;
  const rxBase = 22.8; // ~46 px wide (x ~ 27..73, leaving >= 5 px grass ring inside x = 22..78)
  const ryBase = 15.8; // ~32 px tall (y ~ 32..64, leaving wide grass ring top and bottom)

  // Keep dirt oval strictly inside safeGrassMask (at least 3 px inside topFill everywhere)
  const dirtAllowed = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  for (let y = 3; y < S - 3; y++) {
    for (let x = 3; x < S - 3; x++) {
      if (
        safeFeatureMask[y][x] &&
        safeFeatureMask[y - 1][x] &&
        safeFeatureMask[y + 1][x] &&
        safeFeatureMask[y][x - 1] &&
        safeFeatureMask[y][x + 1]
      ) {
        dirtAllowed[y][x] = true;
      }
    }
  }

  const dirtMask = Array.from({ length: S }, () => Array<boolean>(S).fill(false));
  const dirtBlockedForGrass = Array.from({ length: S }, () => Array<boolean>(S).fill(false));

  // Paint irregular concentric worn dirt oval: #946835 dark edge -> #c28c55 middle -> #dcae73 lighter center
  for (let y = 26; y <= 70; y++) {
    for (let x = 22; x <= 78; x++) {
      if (!dirtAllowed[y][x]) continue;
      const dx = x - dcx;
      const dy = y - dcy;
      const angle = Math.atan2(dy / ryBase, dx / rxBase);
      const wobble =
        1 +
        0.045 * Math.cos(3 * angle + 0.65) +
        0.032 * Math.sin(5 * angle - 0.5) +
        0.02 * Math.cos(7 * angle + 1.4);
      const dist = Math.hypot(dx / (rxBase * wobble), dy / (ryBase * wobble));
      if (dist > 1.0) continue;

      dirtMask[y][x] = true;

      // Top-left lighting makes bottom-right dark edge slightly deeper, center slightly shifted toward top-left
      const cAngle = Math.atan2((dy + 0.6) / (ryBase * 0.52), (dx + 0.8) / (rxBase * 0.52));
      const cWobble =
        1 +
        0.075 * Math.sin(3 * cAngle - 0.8) +
        0.055 * Math.cos(5 * cAngle + 1.1);
      const centerDist = Math.hypot(
        (dx + 0.8) / (rxBase * 0.50 * cWobble),
        (dy + 0.6) / (ryBase * 0.50 * cWobble)
      );
      const edgeThreshold = dx + dy > 0 ? 0.81 : 0.86;

      if (dist > edgeThreshold) {
        grid.set(x, y, TRAINING_TILE_PAL.dirtDark);
      } else if (centerDist <= 0.88) {
        grid.set(x, y, TRAINING_TILE_PAL.dirtLight);
      } else {
        grid.set(x, y, TRAINING_TILE_PAL.dirtMid);
      }
    }
  }

  // Build 1 px buffer around dirt so grass tufts & flowers stay cleanly outside the dirt edge
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      if (
        dirtMask[y][x] ||
        dirtMask[y - 1][x] ||
        dirtMask[y + 1][x] ||
        dirtMask[y][x - 1] ||
        dirtMask[y][x + 1]
      ) {
        dirtBlockedForGrass[y][x] = true;
      }
    }
  }

  // Subtle random darker (#946835) and lighter (#dcae73) specks on the dirt ring,
  // leaving the center empty for the training dummy sprite.
  const dirtRng = mulberry32(99103);
  for (let y = 32; y <= 64; y++) {
    for (let x = 27; x <= 73; x++) {
      if (!dirtMask[y][x]) continue;
      const centerClear = Math.hypot((x - dcx) / 10, (y - dcy) / 7) < 1.0;
      if (centerClear) continue;
      const dist = Math.hypot((x - dcx) / rxBase, (y - dcy) / ryBase);
      if (dist > 0.83) continue;

      const roll = dirtRng();
      if (roll < 0.032) {
        grid.set(x, y, TRAINING_TILE_PAL.dirtDark);
      } else if (roll < 0.062 && dist > 0.48) {
        grid.set(x, y, TRAINING_TILE_PAL.dirtLight);
      }
    }
  }

  // 6 tiny pebbles (2x2 px, #9badb7 with bottom-right #6f828d shadow pixel) around outer/mid dirt ring,
  // organically staggered and keeping center clear and empty
  const pebbleSpots: Array<[number, number]> = [
    [33, 43],
    [37, 56],
    [43, 59],
    [61, 37],
    [66, 46],
    [58, 56],
  ];
  for (const [px, py] of pebbleSpots) {
    if (
      dirtMask[py]?.[px] &&
      dirtMask[py]?.[px + 1] &&
      dirtMask[py + 1]?.[px] &&
      dirtMask[py + 1]?.[px + 1]
    ) {
      drawDirtPebble(grid, px, py);
    }
  }

  // Grass tufts & 2 tiny flowers strictly on the surrounding grass ring (never on dirt)
  const ringFlowers = [
    { x: 40, y: 23, gold: true, horiz: true },
    { x: 58, y: 68, gold: false, horiz: false },
  ];
  placeTuftsAndFlowers(grid, safeFeatureMask, dirtBlockedForGrass, 55719, 22, ringFlowers);

  return grid;
}

export function buildTrainingTileById(id: TrainingTileId): PixelGrid {
  switch (id) {
    case 'plain_grass_01':
      return buildPlainGrassTileGrid(1);
    case 'plain_grass_02':
      return buildPlainGrassTileGrid(2);
    case 'plain_grass_03':
      return buildPlainGrassTileGrid(3);
    case 'training_tile':
      return buildTrainingTileGrid();
  }
}

/**
 * Builds the 4x1 side-by-side comparison sheet (400x100 transparent RGBA):
 * [plain_grass_01 | plain_grass_02 | plain_grass_03 | training_tile]
 */
export function buildTrainingTilesComparisonSheetGrid(): PixelGrid {
  const sheet = new PixelGrid(TRAINING_TILE_SIZE * TRAINING_TILES.length, TRAINING_TILE_SIZE);
  for (let idx = 0; idx < TRAINING_TILES.length; idx++) {
    const tg = buildTrainingTileById(TRAINING_TILES[idx].id);
    const ox = idx * TRAINING_TILE_SIZE;
    for (let y = 0; y < TRAINING_TILE_SIZE; y++) {
      for (let x = 0; x < TRAINING_TILE_SIZE; x++) {
        const i = (y * TRAINING_TILE_SIZE + x) * 4;
        if (tg.data[i + 3] === 0) continue;
        sheet.set(ox + x, y, [tg.data[i], tg.data[i + 1], tg.data[i + 2], tg.data[i + 3]]);
      }
    }
  }
  return sheet;
}

export function auditTrainingTileGrid(grid: PixelGrid): {
  width: number;
  height: number;
  semiTransparentPixels: number;
  disallowedColors: string[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let semiTransparentPixels = 0;
  const disallowed = new Set<string>();
  let minX = grid.w;
  let maxX = -1;
  let minY = grid.h;
  let maxY = -1;

  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const i = (y * grid.w + x) * 4;
      const a = grid.data[i + 3];
      if (a === 0) continue;
      if (a !== 255) semiTransparentPixels++;
      const hexStr = rgbaToHex([grid.data[i], grid.data[i + 1], grid.data[i + 2], a]);
      if (!ALLOWED_TRAINING_PALETTE_HEXES.has(hexStr)) {
        disallowed.add(hexStr);
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return {
    width: grid.w,
    height: grid.h,
    semiTransparentPixels,
    disallowedColors: Array.from(disallowed),
    minX,
    maxX,
    minY,
    maxY,
  };
}

export const TRAINING_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Hex Silhouette Outline', hex: '#302C2E', role: '1 px dark outline around whole hex' },
  { name: 'Soil Edge Upper', hex: '#7B4E16', role: 'Upper 3 px of 2.5D bottom soil skirt' },
  { name: 'Soil Edge Lower', hex: '#5D3A10', role: 'Lower 3 px of 2.5D bottom soil skirt' },
  { name: 'Bright Grass Base', hex: '#7FC23A', role: 'Flat bright top-down grass base' },
  { name: 'Grass Tuft Shadow', hex: '#5AA032', role: 'Scattered dark pixel & tuft base' },
  { name: 'Grass Light / Tip', hex: '#A9E04E', role: 'Scattered light pixel & tuft blade' },
  { name: 'Grass Sparkle Tip', hex: '#D6F28F', role: 'Sparse bright tuft tip sparkle' },
  { name: 'Top-Left Rim Light', hex: '#B8EA62', role: 'Top-left inner hex highlight rim' },
  { name: 'Bottom-Right Rim Shade', hex: '#4A8A2C', role: 'Bottom-right inner hex shade rim' },
  { name: 'Flower Cream Petal', hex: '#F4E9C1', role: 'Tiny 2 px wildflower petals' },
  { name: 'Flower Gold Center', hex: '#FDE047', role: 'Optional tiny flower gold dot' },
  { name: 'Dirt Outer Edge', hex: '#946835', role: 'Worn training dirt rim & dark speck' },
  { name: 'Dirt Middle Tone', hex: '#C28C55', role: 'Main worn training dirt fill' },
  { name: 'Dirt Center Light', hex: '#DCAE73', role: 'Lighter worn training dirt center' },
  { name: 'Pebble Light', hex: '#9BADB7', role: '2x2 tiny pebble light face' },
  { name: 'Pebble Shadow', hex: '#6F828D', role: '2x2 tiny pebble bottom-right shadow' },
];

export const ENV_TRAINING_TILES: EnvTileDef[] = [
  {
    id: 'plain_grass_01',
    index: 1,
    row: 0,
    col: 0,
    group: 'plain',
    groupLabel: 'Plain Bright Grass · Variant 1',
    name: 'Plain Grass Variant 1',
    shortLabel: 'Plain Grass 1',
    sheetX: 0,
    sheetY: 0,
    width: TRAINING_TILE_SIZE,
    height: TRAINING_TILE_SIZE,
    ashRatio: 0,
    accentHex: '#7FC23A',
    description:
      '100×100 native pointy-top bright grass hex (R=34, ~59×68 top face + 6px soil bottom edge, 1px #302C2E outline) with scattered tufts & tiny cream-gold wildflowers.',
    drawFn: () => buildPlainGrassTileGrid(1).toCanvas(),
  },
  {
    id: 'plain_grass_02',
    index: 2,
    row: 0,
    col: 1,
    group: 'plain',
    groupLabel: 'Plain Bright Grass · Variant 2',
    name: 'Plain Grass Variant 2',
    shortLabel: 'Plain Grass 2',
    sheetX: TRAINING_TILE_SIZE,
    sheetY: 0,
    width: TRAINING_TILE_SIZE,
    height: TRAINING_TILE_SIZE,
    ashRatio: 0,
    accentHex: '#A9E04E',
    description:
      'Uniform tiling plain bright grass hex variant 2 — identical hex geometry and base scatter, differing only in grass tuft and flower placement.',
    drawFn: () => buildPlainGrassTileGrid(2).toCanvas(),
  },
  {
    id: 'plain_grass_03',
    index: 3,
    row: 0,
    col: 2,
    group: 'plain',
    groupLabel: 'Plain Bright Grass · Variant 3',
    name: 'Plain Grass Variant 3',
    shortLabel: 'Plain Grass 3',
    sheetX: TRAINING_TILE_SIZE * 2,
    sheetY: 0,
    width: TRAINING_TILE_SIZE,
    height: TRAINING_TILE_SIZE,
    ashRatio: 0,
    accentHex: '#B8EA62',
    description:
      'Uniform tiling plain bright grass hex variant 3 — seamless neighbors around the training tile with no dirt, paths, stones, or props.',
    drawFn: () => buildPlainGrassTileGrid(3).toCanvas(),
  },
  {
    id: 'training_tile',
    index: 4,
    row: 0,
    col: 3,
    group: 'detail',
    groupLabel: 'Worn Dirt Arena · Dummy Socket',
    name: 'Training Tile (Worn Dirt Oval)',
    shortLabel: 'Training Tile',
    sheetX: TRAINING_TILE_SIZE * 3,
    sheetY: 0,
    width: TRAINING_TILE_SIZE,
    height: TRAINING_TILE_SIZE,
    ashRatio: 0,
    accentHex: '#C28C55',
    description:
      'Bright grass hex featuring a 46×32 worn dirt oval (#946835/#C28C55/#DCAE73) and 2×2 pebbles around the ring, with an empty center ready for the Target Dummy sprite.',
    drawFn: () => buildTrainingTileGrid().toCanvas(),
  },
];

export function makeTrainingTilesSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TRAINING_SHEET_W;
  c.height = TRAINING_SHEET_H;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  if (bgMode === 'black') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, c.width, c.height);
  } else if (bgMode === 'night') {
    ctx.fillStyle = '#14102A';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ENV_TRAINING_TILES.forEach((tile) => {
    ctx.drawImage(tile.drawFn(), tile.sheetX, tile.sheetY);
  });
  return c;
}

export function buildTrainingTilesMetadata() {
  return {
    schemaVersion: 1,
    tileset: 'training_tiles',
    tileSize: TRAINING_TILE_SIZE,
    columns: TRAINING_COLS,
    rows: TRAINING_ROWS,
    sheetWidth: TRAINING_SHEET_W,
    sheetHeight: TRAINING_SHEET_H,
    hex: {
      orientation: 'pointy-top',
      centerX: TRAINING_HEX_CX,
      centerY: TRAINING_HEX_CY,
      circumradius: TRAINING_HEX_RADIUS,
      soilEdgePx: 6,
    },
    palette: TRAINING_PALETTE_SWATCHES,
    tiles: ENV_TRAINING_TILES.map((t) => ({
      id: t.id,
      index: t.index,
      row: t.row,
      col: t.col,
      sheetX: t.sheetX,
      sheetY: t.sheetY,
      width: t.width,
      height: t.height,
    })),
  };
}
