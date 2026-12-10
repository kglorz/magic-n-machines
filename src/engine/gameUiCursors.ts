/**
 * Procedural Pixel Art UI Cursors Sheet Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky 24×24 square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text/letters/numbers
 * - Cream fill (#E8E0D0 with #FFF9EC top-left glint & #C4B9A5 lower bevel)
 * - Very dark navy outline (#1B1830), NEVER pure black on cursor assets
 * - Small crimson cross (#E64852 / #8E2434 / #FF8E96) for the disabled cursor badge
 * - 6 cursors (each 24×24 native pixels) arranged in a clean 3×2 sheet (112×78 native):
 *     1. Pointer       — Classic crisp arrow with cream fill & dark navy outline
 *     2. Hand (Hover)  — Pointing gloved hand with dark navy finger creases
 *     3. Grab          — Closed fist / holding hand with curled fingers & thumb
 *     4. Carry Marker  — Tiny outlined circle with a downward drop-point tip
 *     5. Target        — Compact skill-target crosshair with open reticle & center pip
 *     6. Disabled      — Cream pointer arrow paired with a small outlined red cross
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_CURSOR_SIZE = 24;
export const UI_CURSOR_COLS = 3;
export const UI_CURSOR_ROWS = 2;
export const UI_CURSOR_MARGIN = 10;
export const UI_CURSOR_GAP = 10;

export const UI_CURSOR_SHEET_W =
  UI_CURSOR_MARGIN * 2 +
  UI_CURSOR_SIZE * UI_CURSOR_COLS +
  UI_CURSOR_GAP * (UI_CURSOR_COLS - 1); // 112px
export const UI_CURSOR_SHEET_H =
  UI_CURSOR_MARGIN * 2 +
  UI_CURSOR_SIZE * UI_CURSOR_ROWS +
  UI_CURSOR_GAP * (UI_CURSOR_ROWS - 1); // 78px

export type CursorId = 'pointer' | 'hand' | 'grab' | 'carry' | 'target' | 'disabled';

export const GAME_UI_CURSOR_PAL = {
  outline: hex('#1B1830'),   // 1. O — Very dark navy outline & inner creases
  creamHi: hex('#FFF9EC'),   // 2. H — Bright top-left cream glint
  cream: hex('#E8E0D0'),     // 3. C — Primary flat Moon Cream fill
  creamMid: hex('#C4B9A5'),  // 4. M — Soft cream underside bevel / shade
  creamDark: hex('#948978'), // 5. D — Subtle cuff / deep shade accent
  redHi: hex('#FF8E96'),     // 6. r — Small red cross top-left highlight
  red: hex('#E64852'),       // 7. R — Small red cross crimson fill
  redDark: hex('#8E2434'),   // 8. K — Small red cross underside shade
  sheetBlack: hex('#000000'), // 9. Pure black sheet background ONLY
} as const;

const CHAR_COLOR: Record<string, ColorRGBA> = {
  O: GAME_UI_CURSOR_PAL.outline,
  H: GAME_UI_CURSOR_PAL.creamHi,
  C: GAME_UI_CURSOR_PAL.cream,
  M: GAME_UI_CURSOR_PAL.creamMid,
  D: GAME_UI_CURSOR_PAL.creamDark,
  r: GAME_UI_CURSOR_PAL.redHi,
  R: GAME_UI_CURSOR_PAL.red,
  K: GAME_UI_CURSOR_PAL.redDark,
};

export interface CursorSwatch {
  name: string;
  hex: string;
  role: string;
}

export const GAME_UI_CURSOR_SWATCHES: CursorSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Outer silhouette & finger creases' },
  { name: 'Warm Ivory Glint', hex: '#FFF9EC', role: 'Top-left inner catch-light' },
  { name: 'Moon Cream', hex: '#E8E0D0', role: 'Primary cursor fill' },
  { name: 'Sandstone Cream', hex: '#C4B9A5', role: 'Underside & cuff bevel' },
  { name: 'Muted Taupe', hex: '#948978', role: 'Wrist shadow crease' },
  { name: 'Rose Glint', hex: '#FF8E96', role: 'Disabled cross highlight' },
  { name: 'Crimson Red', hex: '#E64852', role: 'Disabled red cross body' },
  { name: 'Crimson Shade', hex: '#8E2434', role: 'Disabled cross underside' },
];

export interface GameUiCursorDef {
  id: CursorId;
  index: number;
  name: string;
  shortLabel: string;
  roleLabel: string;
  row: number;
  col: number;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  hotspotX: number;
  hotspotY: number;
  accentHex: string;
  details: string;
  bitmap: readonly string[];
  drawFn: () => HTMLCanvasElement;
}

function buildCursorGrid(rows: readonly string[]): PixelGrid {
  const g = new PixelGrid(UI_CURSOR_SIZE, UI_CURSOR_SIZE);
  for (let y = 0; y < UI_CURSOR_SIZE; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < UI_CURSOR_SIZE; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = CHAR_COLOR[ch];
      if (col) g.set(x, y, col);
    }
  }
  return g;
}

/* ============================================================================
 *  24×24 HAND-CRAFTED PIXEL ART BITMAPS (Cream Fill + #1B1830 Dark Navy)
 * ============================================================================ */

// 1. Pointer — Classic angled UI arrow with crisp dark navy outline & cream fill
const BM_CURSOR_POINTER: readonly string[] = [
  '........................',
  '...OO...................',
  '...OHO..................',
  '...OHCO.................',
  '...OHCCO................',
  '...OHCCCO...............',
  '...OHCCCCO..............',
  '...OHCCCCCO.............',
  '...OHCCCCCCO............',
  '...OHCCCCCCCO...........',
  '...OHCCCCCCCCO..........',
  '...OHCCCCCCCCCO.........',
  '...OHCCCCCCCCCCO........',
  '...OHCCCCCCMMMMMO.......',
  '...OHCCCOCCOOOOOO.......',
  '...OHCO.OCCMO...........',
  '...OHO..OCCMO...........',
  '...OO....OCCMO..........',
  '.........OCCMO..........',
  '..........OCCMO.........',
  '..........OMMMO.........',
  '...........OOO..........',
  '........................',
  '........................',
];

// 2. Hand (Hover) — Slanted ~25° like Pointer Arrow, extended index, 3 tucked fingers & tilted cuff
const BM_CURSOR_HAND: readonly string[] = [
  '........................',
  '..OOOO..................',
  '..OHHOO.................',
  '..OHCCOO................',
  '..OOHCCOO...............',
  '...OOHCCOO..............',
  '....OHCCCOOOO...........',
  '....OOHCCOHHOOOO........',
  '.....OHCCOHCOHHOOOO.....',
  '.OOOOOHCCOHCOHCOHHO.....',
  '.OHHOOHCCOHCOHCOHCO.....',
  '.OHCCOHCCOMCOMCOHCO.....',
  '.OOHCCOHCCCCCCCCCMO.....',
  '..OHCCCCCCCCCCCCCMO.....',
  '..OOHCCCCCCCCCCCCMO.....',
  '...OOHCCCCCCCCCCMMO.....',
  '....OOMCCCCCCCMMDOO.....',
  '.....OOMMMMMMDDDOOO.....',
  '......OODDDDDOOOO.......',
  '.......OOOOOOOOOO.......',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 3. Grab — Slanted ~25° closed holding hand with arched curled fingers, gripping thumb & tilted cuff
const BM_CURSOR_GRAB: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.....OOOOOOO............',
  '....OOHHOHHOOOOO........',
  '....OHCCOHCCOHHOOOO.....',
  '....OHCCOHCCOHCOHHO.....',
  '..OOOHCCOHCCOHCOHCOO....',
  '.OOHHOMCCOMCCOMCOMCO....',
  '.OHHHOOOOOOOOMMCCCMO....',
  '.OHCCCHCCCCCCCCCCCMO....',
  '.OOHCCCCCCCCCCCCCCMO....',
  '..OHCCCCCCCCCCCCCMMO....',
  '..OOHCCCCCCCCCCCMMOO....',
  '...OOMCCCCCCCCCMMDOO....',
  '....OOMMMMMMMMDDDOOO....',
  '.....OODDDDDDDOOOO......',
  '......OOOOOOOOOO........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 4. Tiny Unit-Carry Marker — Small outlined cream circle with a crisp downward drop point
const BM_CURSOR_CARRY: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.........OOOOOO.........',
  '.......OOHHHHCCOO.......',
  '......OHHCCCCCCMMO......',
  '......OHCOOOOOOCMO......',
  '.....OHCO......OCMO.....',
  '.....OHCO......OCMO.....',
  '......OMCOOOOOOCMO......',
  '......OMCCCCCCCCMO......',
  '.......OOMCCCCMOO.......',
  '........OOMCCMMO........',
  '.........OMCCMO.........',
  '..........OMMO..........',
  '..........OMMO..........',
  '...........OO...........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 5. Target — Small skill-target crosshair with 4 crisp ticks & centered reticle pip
const BM_CURSOR_TARGET: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '..........OOOO..........',
  '..........OHCO..........',
  '..........OCCO..........',
  '..........OCMO..........',
  '..........OMMO..........',
  '..........OOOO..........',
  '........................',
  '...OOOOOO.OOOO.OOOOOO...',
  '...OHCCCO.OHCO.OHCCCO...',
  '...OMMMMO.OCMO.OMMMMO...',
  '...OOOOOO.OOOO.OOOOOO...',
  '........................',
  '..........OOOO..........',
  '..........OHCO..........',
  '..........OCCO..........',
  '..........OMMO..........',
  '..........OMMO..........',
  '..........OOOO..........',
  '........................',
  '........................',
  '........................',
];

// 6. Disabled — Cream pointer arrow paired with a small dark-navy-outlined red cross
const BM_CURSOR_DISABLED: readonly string[] = [
  '........................',
  '...OO...................',
  '...OHO..................',
  '...OHCO.................',
  '...OHCCO................',
  '...OHCCCO...............',
  '...OHCCCCO..............',
  '...OHCCCCCO.............',
  '...OHCCCCCCO............',
  '...OHCCCCCCCO...........',
  '...OHCCCCCCCCO..........',
  '...OHCCCCCCCCCO.........',
  '...OHCCCCCCCCCCO........',
  '...OHCCCCCCMMMMMO.......',
  '...OHCCCOCCOOOOOO.......',
  '...OHCO.OCCMO..OOO..OOO.',
  '...OHO..OCCMO..OrROORKO.',
  '...OO....OCCMO.OORRKKOO.',
  '.........OCCMO..OOrROO..',
  '..........OCCMO.OORKOO..',
  '..........OMMMOOORRKKOO.',
  '...........OOO.ORKOOKKO.',
  '...............OOO..OOO.',
  '........................',
];

const RAW_CURSORS: Array<
  Omit<GameUiCursorDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  {
    id: 'pointer',
    name: 'Pointer Arrow',
    shortLabel: 'Pointer',
    roleLabel: 'Default UI & Board Cursor',
    hotspotX: 4,
    hotspotY: 2,
    accentHex: '#E8E0D0',
    details:
      'Classic angled arrow with crisp Moon Cream (#E8E0D0) fill, warm ivory edge glint (#FFF9EC), subtle underside bevel (#C4B9A5), and continuous 1px dark navy (#1B1830) outline.',
    bitmap: BM_CURSOR_POINTER,
  },
  {
    id: 'hand',
    name: 'Hover Hand',
    shortLabel: 'Hand (Hover)',
    roleLabel: 'Button & Unit Hover',
    hotspotX: 3,
    hotspotY: 2,
    accentHex: '#FFF9EC',
    details:
      'Slanted pixel gloved hand angled ~25° to match the pointer arrow, featuring an extended index finger, three tucked fingers separated by 1px dark navy (#1B1830) creases, and a tilted shaded cuff.',
    bitmap: BM_CURSOR_HAND,
  },
  {
    id: 'grab',
    name: 'Grab / Hold',
    shortLabel: 'Grab',
    roleLabel: 'Dragging Bench & Board Units',
    hotspotX: 10,
    hotspotY: 11,
    accentHex: '#F2C28D',
    details:
      'Slanted closed gripping fist angled ~25° like the arrow, with four arched curled knuckles, a tightly folded front thumb crease, and a tilted wrist cuff for dragging units.',
    bitmap: BM_CURSOR_GRAB,
  },
  {
    id: 'carry',
    name: 'Unit-Carry Marker',
    shortLabel: 'Carry Marker',
    roleLabel: 'Hex Ground Drop Point',
    hotspotX: 11,
    hotspotY: 18,
    accentHex: '#2EE6D0',
    details:
      'Tiny outlined cream circle with an open inner ring and a crisp downward drop point anchored at the tip (11, 18) to mark exact hex cell placement while carrying a unit.',
    bitmap: BM_CURSOR_CARRY,
  },
  {
    id: 'target',
    name: 'Skill Target',
    shortLabel: 'Target',
    roleLabel: 'Ability & Spell Reticle',
    hotspotX: 11,
    hotspotY: 11,
    accentHex: '#F6CA4E',
    details:
      'Compact 4-tick cream crosshair with dark navy (#1B1830) outline around a clear inner targeting gap and crisp 2×2 center reticle pip for selecting skill targets.',
    bitmap: BM_CURSOR_TARGET,
  },
  {
    id: 'disabled',
    name: 'Disabled / Invalid',
    shortLabel: 'Disabled',
    roleLabel: 'Locked Slot or Invalid Drop',
    hotspotX: 4,
    hotspotY: 2,
    accentHex: '#E64852',
    details:
      'Standard cream-filled arrow paired with a compact dark-navy-outlined crimson X badge (#E64852 / #8E2434) to indicate locked actions, silenced skills, or invalid hex drops.',
    bitmap: BM_CURSOR_DISABLED,
  },
];

export const GAME_UI_CURSORS: GameUiCursorDef[] = RAW_CURSORS.map((item, idx) => {
  const col = idx % UI_CURSOR_COLS;
  const row = Math.floor(idx / UI_CURSOR_COLS);
  const sheetX = UI_CURSOR_MARGIN + col * (UI_CURSOR_SIZE + UI_CURSOR_GAP);
  const sheetY = UI_CURSOR_MARGIN + row * (UI_CURSOR_SIZE + UI_CURSOR_GAP);

  return {
    ...item,
    index: idx + 1,
    row,
    col,
    sheetX,
    sheetY,
    width: UI_CURSOR_SIZE,
    height: UI_CURSOR_SIZE,
    drawFn: () => buildCursorGrid(item.bitmap).toCanvas(),
  };
});

/**
 * Generates the combined 3×2 cursor sprite sheet (112×78 native pixels).
 */
export function makeGameUiCursorSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const sheet = new PixelGrid(UI_CURSOR_SHEET_W, UI_CURSOR_SHEET_H);

  if (bgMode === 'black') {
    sheet.fill(GAME_UI_CURSOR_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const cursor of GAME_UI_CURSORS) {
    const cg = buildCursorGrid(cursor.bitmap);
    for (let y = 0; y < UI_CURSOR_SIZE; y++) {
      for (let x = 0; x < UI_CURSOR_SIZE; x++) {
        const i = (y * UI_CURSOR_SIZE + x) * 4;
        if (cg.data[i + 3] === 0) continue;
        sheet.set(cursor.sheetX + x, cursor.sheetY + y, [
          cg.data[i],
          cg.data[i + 1],
          cg.data[i + 2],
          cg.data[i + 3],
        ]);
      }
    }
  }

  return sheet.toCanvas();
}

export function buildGameUiCursorMetadata() {
  return {
    pack: 'MAGIC & MACHINES — Calm Night UI Kit (Cursors)',
    version: '1.0.0',
    sheet: {
      width: UI_CURSOR_SHEET_W,
      height: UI_CURSOR_SHEET_H,
      layout: `${UI_CURSOR_COLS}x${UI_CURSOR_ROWS}`,
      cursorSize: { width: UI_CURSOR_SIZE, height: UI_CURSOR_SIZE },
      margin: UI_CURSOR_MARGIN,
      gap: UI_CURSOR_GAP,
      outlineHex: '#1B1830',
      fillHex: '#E8E0D0',
    },
    cursors: GAME_UI_CURSORS.map((c) => ({
      index: c.index,
      id: c.id,
      name: c.name,
      role: c.roleLabel,
      row: c.row,
      col: c.col,
      x: c.sheetX,
      y: c.sheetY,
      width: c.width,
      height: c.height,
      hotspot: { x: c.hotspotX, y: c.hotspotY },
    })),
  };
}
