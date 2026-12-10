/**
 * Procedural Pixel Art Environment Overlay Sheet Engine (Hex Overlays · 4×2 Sheet)
 *
 * Strictly flat, chunky square-pixel art matching the Magic & Machines hex autobattler:
 * - Identical pointy-top hexagons centered in equal 48×48 cells (232×120 native 4×2 sheet)
 * - Same hex size and pointy-top orientation as the ground tilesets (HEX_MASK)
 * - Flat hex outline + soft inner tint on black (#000000) sheet background (real RGBA alpha on transparent exports)
 * - Hard edges, zero gradients, zero blur, zero anti-aliasing, no text
 *
 * Order (Row 1: 01–04, Row 2: 05–08):
 * 1. Placement Zone (soft gold)
 * 2. Hover (white outline)
 * 3. Selected Unit (bright gold outline)
 * 4. Valid Move (soft green)
 * 5. Attack Target (red outline)
 * 6. Attack Range (faint red tint)
 * 7. Enemy Ghost (last turn's enemy: faint purple dotted outline)
 * 8. Danger or Blocked (dim red cross)
 */

import {
  ENV_SHEET_GAP,
  ENV_SHEET_MARGIN,
  ENV_TILE_SIZE,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
  HEX_MASK,
} from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const OVERLAY_COLS = 4;
export const OVERLAY_ROWS = 2;

export const OVERLAY_SHEET_W =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * OVERLAY_COLS + ENV_SHEET_GAP * (OVERLAY_COLS - 1); // 232px
export const OVERLAY_SHEET_H =
  ENV_SHEET_MARGIN * 2 + ENV_TILE_SIZE * OVERLAY_ROWS + ENV_SHEET_GAP * (OVERLAY_ROWS - 1); // 120px

export const OVERLAY_PAL = {
  placementGold: '#C9A44C',  // 1. Placement zone soft gold
  hoverWhite: '#F2F6FF',     // 2. Hover crisp white outline
  selectedGold: '#FFD83D',   // 3. Selected unit bright gold outline
  validGreen: '#4DC47D',     // 4. Valid move soft green
  attackRed: '#E83A3A',      // 5. Attack target red outline
  rangeRed: '#B84045',       // 6. Attack range faint red tint
  ghostPurple: '#9B78D6',    // 7. Enemy ghost faint purple dotted outline
  dangerRedDim: '#8F3238',   // 8. Danger / blocked dim red outline & tint
  dangerCross: '#B54248',    // 9. Danger / blocked dim red X cross
  sheetBlack: '#000000',     // 10. Solid pure black background between cells & under soft tint
} as const;

export const OVERLAY_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Soft Gold', hex: '#C9A44C', role: '01 Placement zone outline & soft gold tint' },
  { name: 'Hover White', hex: '#F2F6FF', role: '02 Hover crisp white outline & subtle tint' },
  { name: 'Bright Gold', hex: '#FFD83D', role: '03 Selected unit bright gold outline & glow tint' },
  { name: 'Soft Green', hex: '#4DC47D', role: '04 Valid move soft green outline & tint' },
  { name: 'Target Crimson', hex: '#E83A3A', role: '05 Attack target red outline & tint' },
  { name: 'Faint Red', hex: '#B84045', role: '06 Attack range faint red tint & soft border' },
  { name: 'Ghost Purple', hex: '#9B78D6', role: '07 Enemy ghost faint purple dotted outline' },
  { name: 'Dim Red', hex: '#8F3238', role: '08 Danger/blocked dim red outline & tint' },
  { name: 'Dim Cross Red', hex: '#B54248', role: '08 Danger/blocked crisp pixel X cross' },
];

interface OverlayDrawSpec {
  outlineCol: ColorRGBA;
  tintCol: ColorRGBA;
  dottedOutline?: boolean;
  crossCol?: ColorRGBA;
}

function getOverlaySpec(id: string): OverlayDrawSpec {
  switch (id) {
    case 'overlay_placement_zone':
      return {
        outlineCol: hex(OVERLAY_PAL.placementGold, 225),
        tintCol: hex(OVERLAY_PAL.placementGold, 50),
      };
    case 'overlay_hover':
      return {
        outlineCol: hex(OVERLAY_PAL.hoverWhite, 248),
        tintCol: hex(OVERLAY_PAL.hoverWhite, 34),
      };
    case 'overlay_selected_unit':
      return {
        outlineCol: hex(OVERLAY_PAL.selectedGold, 255),
        tintCol: hex(OVERLAY_PAL.selectedGold, 58),
      };
    case 'overlay_valid_move':
      return {
        outlineCol: hex(OVERLAY_PAL.validGreen, 230),
        tintCol: hex(OVERLAY_PAL.validGreen, 50),
      };
    case 'overlay_attack_target':
      return {
        outlineCol: hex(OVERLAY_PAL.attackRed, 255),
        tintCol: hex(OVERLAY_PAL.attackRed, 54),
      };
    case 'overlay_attack_range':
      return {
        outlineCol: hex(OVERLAY_PAL.rangeRed, 130),
        tintCol: hex(OVERLAY_PAL.rangeRed, 44),
      };
    case 'overlay_enemy_ghost':
      return {
        outlineCol: hex(OVERLAY_PAL.ghostPurple, 185),
        tintCol: hex(OVERLAY_PAL.ghostPurple, 28),
        dottedOutline: true,
      };
    case 'overlay_danger_blocked':
    default:
      return {
        outlineCol: hex(OVERLAY_PAL.dangerRedDim, 200),
        tintCol: hex(OVERLAY_PAL.dangerRedDim, 36),
        crossCol: hex(OVERLAY_PAL.dangerCross, 220),
      };
  }
}

function drawOverlayById(id: string): PixelGrid {
  const g = new PixelGrid(ENV_TILE_SIZE, ENV_TILE_SIZE);
  const spec = getOverlaySpec(id);
  const cx = (ENV_TILE_SIZE - 1) / 2; // 23.5
  const cy = (ENV_TILE_SIZE - 1) / 2; // 23.5

  for (let y = 0; y < ENV_TILE_SIZE; y++) {
    for (let x = 0; x < ENV_TILE_SIZE; x++) {
      if (!HEX_MASK.outer[y][x]) continue;

      if (!HEX_MASK.fill[y][x]) {
        if (spec.dottedOutline) {
          // 24 evenly spaced dots around the hex perimeter (aligns symmetrically on all 6 vertices)
          const angle = Math.atan2(y - cy, x - cx);
          const norm = (angle + Math.PI) / (2 * Math.PI);
          const phase = (norm * 24) % 1;
          if (phase < 0.48) {
            g.set(x, y, spec.outlineCol);
          }
        } else {
          g.set(x, y, spec.outlineCol);
        }
        continue;
      }

      if (spec.crossCol) {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        if (dx <= 8.5 && dy <= 8.5 && Math.abs(dx - dy) <= 1.0) {
          g.set(x, y, spec.crossCol);
          continue;
        }
      }

      g.set(x, y, spec.tintCol);
    }
  }

  return g;
}

const RAW_OVERLAY_TILES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 (1–4)
  {
    id: 'overlay_placement_zone',
    group: 'plain',
    groupLabel: 'Row 1 · Selection & Movement Overlays',
    name: '01 · Placement Zone (Soft Gold)',
    shortLabel: 'Placement Zone',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.placementGold,
    description:
      'Flat soft gold pointy-top hex outline (#C9A44C) with a soft inner gold tint indicating valid unit deployment tiles.',
  },
  {
    id: 'overlay_hover',
    group: 'plain',
    groupLabel: 'Row 1 · Selection & Movement Overlays',
    name: '02 · Hover (White Outline)',
    shortLabel: 'Hover',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.hoverWhite,
    description:
      'Crisp hard-edged white hex outline (#F2F6FF) with a very subtle inner highlight tint for hovered cursor focus.',
  },
  {
    id: 'overlay_selected_unit',
    group: 'plain',
    groupLabel: 'Row 1 · Selection & Movement Overlays',
    name: '03 · Selected Unit (Bright Gold)',
    shortLabel: 'Selected Unit',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.selectedGold,
    description:
      'Vivid bright gold hex outline (#FFD83D) with a warm soft inner tint highlighting the currently selected unit.',
  },
  {
    id: 'overlay_valid_move',
    group: 'plain',
    groupLabel: 'Row 1 · Selection & Movement Overlays',
    name: '04 · Valid Move (Soft Green)',
    shortLabel: 'Valid Move',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.validGreen,
    description:
      'Flat soft green hex outline (#4DC47D) with a soft translucent green inner fill showing reachable movement hexes.',
  },

  // Row 2 (5–8)
  {
    id: 'overlay_attack_target',
    group: 'detail',
    groupLabel: 'Row 2 · Combat, Ghost & Hazard Overlays',
    name: '05 · Attack Target (Red Outline)',
    shortLabel: 'Attack Target',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.attackRed,
    description:
      'Hard-edged crimson red hex outline (#E83A3A) with a soft inner red tint marking an active targetable enemy hex.',
  },
  {
    id: 'overlay_attack_range',
    group: 'detail',
    groupLabel: 'Row 2 · Combat, Ghost & Hazard Overlays',
    name: '06 · Attack Range (Faint Red Tint)',
    shortLabel: 'Attack Range',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.rangeRed,
    description:
      'Faint muted red inner hex tint (#B84045) with a soft subdued outline indicating weapon or ability reach.',
  },
  {
    id: 'overlay_enemy_ghost',
    group: 'detail',
    groupLabel: 'Row 2 · Combat, Ghost & Hazard Overlays',
    name: '07 · Enemy Ghost (Purple Dotted)',
    shortLabel: 'Enemy Ghost',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.ghostPurple,
    description:
      'Faint ghostly purple dotted pointy-top hex outline (#9B78D6) with a subtle inner tint marking last round enemy position.',
  },
  {
    id: 'overlay_danger_blocked',
    group: 'detail',
    groupLabel: 'Row 2 · Combat, Ghost & Hazard Overlays',
    name: '08 · Danger or Blocked (Dim Red Cross)',
    shortLabel: 'Danger / Blocked',
    ashRatio: 0,
    accentHex: OVERLAY_PAL.dangerCross,
    description:
      'Dim red hex outline and soft inner tint framing a centered 2px chunky pixel-art diagonal X cross (#B54248).',
  },
];

export const ENV_HEX_OVERLAY_TILES: EnvTileDef[] = RAW_OVERLAY_TILES.map((item, idx) => {
  const col = idx % OVERLAY_COLS;
  const row = Math.floor(idx / OVERLAY_COLS);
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
    drawFn: () => drawOverlayById(item.id).toCanvas(),
  };
});

export function buildHexOverlayGrid(id: string): PixelGrid {
  return drawOverlayById(id);
}

/**
 * Builds the 4×2 Hex Overlays sheet (232×120 native).
 * On 'black' or 'night' backdrops, soft inner tints composite cleanly over the backdrop so
 * every pixel on the black sheet is crisp and hard-edged; on 'transparent', RGBA alpha is preserved.
 */
export function buildHexOverlaysSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(OVERLAY_SHEET_W, OVERLAY_SHEET_H);
  const hasBackdrop = bgMode === 'black' || bgMode === 'night';
  if (bgMode === 'black') {
    sheet.fill(hex(OVERLAY_PAL.sheetBlack));
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const tile of ENV_HEX_OVERLAY_TILES) {
    const tg = drawOverlayById(tile.id);
    for (let y = 0; y < ENV_TILE_SIZE; y++) {
      for (let x = 0; x < ENV_TILE_SIZE; x++) {
        const i = (y * ENV_TILE_SIZE + x) * 4;
        if (tg.data[i + 3] === 0) continue;
        const rgba: ColorRGBA = [
          tg.data[i],
          tg.data[i + 1],
          tg.data[i + 2],
          tg.data[i + 3],
        ];
        if (hasBackdrop) {
          sheet.blend(tile.sheetX + x, tile.sheetY + y, rgba);
        } else {
          sheet.set(tile.sheetX + x, tile.sheetY + y, rgba);
        }
      }
    }
  }
  return sheet;
}

export function makeHexOverlaysSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildHexOverlaysSheetGrid(bgMode).toCanvas();
}

export function buildHexOverlaysMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Game Overlay Sheet (Hex Overlays)',
    version: '1.0.0',
    theme: 'Hex Overlays',
    style: {
      projection: '3/4 top-down, hard-edged pixel art, no text',
      hexOrientation: 'pointy-top',
      rendering: 'flat hex outline + soft inner tint',
      maxColors: 16,
      paletteCount: OVERLAY_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: OVERLAY_SHEET_W,
      height: OVERLAY_SHEET_H,
      layout: `${OVERLAY_COLS}x${OVERLAY_ROWS}`,
      cellSize: { width: ENV_TILE_SIZE, height: ENV_TILE_SIZE },
      margin: ENV_SHEET_MARGIN,
      gap: ENV_SHEET_GAP,
      backgroundHex: '#000000',
    },
    tiles: ENV_HEX_OVERLAY_TILES.map((t) => ({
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
      accentHex: t.accentHex,
    })),
  };
}
