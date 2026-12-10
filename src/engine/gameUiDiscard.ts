/**
 * Procedural Pixel Art Game UI Discard Overlays (216 × 56)
 *
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Muted, dull versions of each faction's bench colors (<= 16 total colors including #000000 bg)
 *   1. 'humanity' — Dull muted desaturated taupe-umber derived from the wooden camp bench
 *   2. 'machines' — Dull muted desaturated steel-slate derived from the steel-teal tech dock
 * - Dimensions: 216 × 56 native per state (matches full bench strip footprint);
 *   3-in-a-row sheet: 680 × 72 (8px margins & 8px gaps)
 * - Supports 3 discard states ('normal' | 'hover' | 'refund') plus explicit lid poses
 *   ('closed' | 'ajar' | 'open') for crisp drag-to-discard open/absorb/close animation.
 */

import { BenchFaction, BenchSwatch } from './gameUiBench';
import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_DISCARD_W = 216;
export const UI_DISCARD_H = 56;
export const UI_DISCARD_SHEET_MARGIN = 8;
export const UI_DISCARD_SHEET_GAP_X = 8;
export const UI_DISCARD_SHEET_W =
  UI_DISCARD_W * 3 + UI_DISCARD_SHEET_GAP_X * 2 + UI_DISCARD_SHEET_MARGIN * 2; // 680px
export const UI_DISCARD_SHEET_H = UI_DISCARD_H + UI_DISCARD_SHEET_MARGIN * 2; // 72px

export type DiscardState = 'normal' | 'hover' | 'refund';
export type DiscardLidPose = 'closed' | 'ajar' | 'open';
export type DiscardSheetFilter = 'row' | DiscardState;

export interface DiscardPalette {
  outline: ColorRGBA;
  abyss: ColorRGBA;
  panelNormal: ColorRGBA;
  panelHover: ColorRGBA;
  dullDeep: ColorRGBA;
  dullDark: ColorRGBA;
  dullMid: ColorRGBA;
  dullLight: ColorRGBA;
  dullSilver: ColorRGBA;
  dullPale: ColorRGBA;
  dullBright: ColorRGBA;
  sheetBlack: ColorRGBA;
}

export interface GameUiDiscardStateDef {
  faction: BenchFaction;
  state: DiscardState;
  key: string;
  index: number; // 1..3
  name: string;
  shortLabel: string;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  accentHex: string;
  summary: string;
  details: string;
  drawFn: (bgMode?: UiSheetBgMode) => HTMLCanvasElement;
}

function drawPixelSparkle(
  g: PixelGrid,
  cx: number,
  cy: number,
  coreCol: ColorRGBA,
  rayCol: ColorRGBA,
  radius: 1 | 2 = 2
): void {
  g.set(cx, cy, coreCol);
  g.set(cx - 1, cy, rayCol);
  g.set(cx + 1, cy, rayCol);
  g.set(cx, cy - 1, rayCol);
  g.set(cx, cy + 1, rayCol);
  if (radius === 2) {
    g.set(cx - 2, cy, rayCol);
    g.set(cx + 2, cy, rayCol);
    g.set(cx, cy - 2, rayCol);
    g.set(cx, cy + 2, rayCol);
  }
}

function drawCrumpledPaper(
  g: PixelGrid,
  ox: number,
  oy: number,
  outlineCol: ColorRGBA,
  lightCol: ColorRGBA,
  foldCol: ColorRGBA
): void {
  // 5x5 lumpy crumpled paper wad
  g.rect(ox + 1, oy, 3, 5, outlineCol);
  g.rect(ox, oy + 1, 5, 3, outlineCol);
  g.rect(ox + 1, oy + 1, 3, 3, lightCol);
  g.set(ox + 2, oy + 2, foldCol);
  g.set(ox + 3, oy + 3, foldCol);
}

function drawScrapBolt(
  g: PixelGrid,
  ox: number,
  oy: number,
  outlineCol: ColorRGBA,
  bodyCol: ColorRGBA,
  shineCol: ColorRGBA
): void {
  // Cute 5x5 T-shaped hex bolt
  g.rect(ox, oy, 5, 3, outlineCol);
  g.rect(ox + 1, oy + 2, 3, 3, outlineCol);
  g.rect(ox + 1, oy + 1, 3, 1, shineCol);
  g.rect(ox + 2, oy + 2, 1, 2, bodyCol);
}

/* ============================================================================
 *  HUMANITY DULL BENCH-MATCHED PALETTE (11 flat asset colors + #000000 = 12)
 *  Muted desaturated warm taupe-umber derived from #52352A / #7C523D wood bench
 * ============================================================================ */

export const HUMANITY_DISCARD_PAL: DiscardPalette = {
  outline: hex('#1B1830'),     // 1. Dark navy outline (NOT pure black)
  abyss: hex('#14102A'),       // 2. Deep bin interior cavity
  panelNormal: hex('#332928'), // 3. Dull muted wood-taupe panel (~91% alpha)
  panelHover: hex('#423533'),  // 4. Lifted dull wood-taupe panel on hover
  dullDeep: hex('#4B3E3B'),    // 5. Dull bark shadow stave & subtle inner rim
  dullDark: hex('#5E4E4A'),    // 6. Dull umber border, mid-dark timber & corner studs
  dullMid: hex('#73615B'),     // 7. Muted weathered barrel body midtone
  dullLight: hex('#8B7870'),   // 8. Dull wood left stave highlight & outer halo
  dullSilver: hex('#A3948B'),  // 9. Dull pewter-tan iron hoops, handle & mid halo
  dullPale: hex('#BDB0A6'),    // 10. Dull parchment paper, hover rim & soft sparkles
  dullBright: hex('#D4CAC0'),  // 11. Warm-ash absorb flash core & sparkle stars
  sheetBlack: hex('#000000'),  // 12. Pure black sheet background ONLY
} as const;

export const HUMANITY_DISCARD_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Bin perimeter outlines & plank seams' },
  { name: 'Bin Cavity', hex: '#14102A', role: 'Deep open barrel interior' },
  { name: 'Dull Bark Panel', hex: '#332928', role: 'Muted wooden camp cover (#332928)' },
  { name: 'Hover Taupe', hex: '#423533', role: 'Drop-ready lifted wood-taupe fill' },
  { name: 'Muted Umber', hex: '#4B3E3B', role: 'Barrel shadow stave & subtle inner rim' },
  { name: 'Weathered Wood', hex: '#5E4E4A', role: 'Normal frame border, hoops & corner studs' },
  { name: 'Dusty Timber', hex: '#73615B', role: 'Barrel primary muted wood midtone' },
  { name: 'Faded Plank', hex: '#8B7870', role: 'Left barrel bevel highlight & outer halo' },
  { name: 'Dull Pewter', hex: '#A3948B', role: 'Iron bands, handle, fold & mid halo' },
  { name: 'Parchment Ash', hex: '#BDB0A6', role: 'Hover border, paper wad & soft sparkles' },
  { name: 'Warm Mist', hex: '#D4CAC0', role: 'Absorb center flash & sparkle cores' },
];

/* ============================================================================
 *  MACHINES DULL BENCH-MATCHED PALETTE (11 flat asset colors + #000000 = 12)
 *  Muted desaturated steel-slate derived from #22303C / #2C5258 steel-teal bench
 * ============================================================================ */

export const MACHINES_DISCARD_PAL: DiscardPalette = {
  outline: hex('#1B1830'),     // 1. Dark navy outline (NOT pure black)
  abyss: hex('#14102A'),       // 2. Deep scrap bin interior cavity
  panelNormal: hex('#242D35'), // 3. Dull muted steel-slate panel (~91% alpha)
  panelHover: hex('#2F3B45'),  // 4. Lifted dull steel-slate panel on hover
  dullDeep: hex('#36444E'),    // 5. Dull steel-teal shadow & subtle inner rim
  dullDark: hex('#445561'),    // 6. Dull steel border, bin shade & corner rivets
  dullMid: hex('#566875'),     // 7. Muted scrap bin armor midtone
  dullLight: hex('#6D808E'),   // 8. Dull steel bevel highlight & outer halo
  dullSilver: hex('#8697A4'),  // 9. Dull chrome ribs, handle, bolts & mid halo
  dullPale: hex('#A5B4BF'),    // 10. Dull frost-steel hover edge & soft sparkles
  dullBright: hex('#C3CFD6'),  // 11. Mist-steel absorb flash core & sparkle stars
  sheetBlack: hex('#000000'),  // 12. Pure black sheet background ONLY
} as const;

export const MACHINES_DISCARD_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Bin perimeter outlines & metal seams' },
  { name: 'Bin Cavity', hex: '#14102A', role: 'Deep open scrap bin interior' },
  { name: 'Dull Steel Panel', hex: '#242D35', role: 'Muted steel-teal dock cover (#242D35)' },
  { name: 'Hover Slate', hex: '#2F3B45', role: 'Drop-ready lifted steel-slate fill' },
  { name: 'Muted Teal-Slate', hex: '#36444E', role: 'Scrap chassis shadow & subtle inner rim' },
  { name: 'Weathered Steel', hex: '#445561', role: 'Normal frame border, collar & rivets' },
  { name: 'Dusty Armor', hex: '#566875', role: 'Metal scrap bin & lid muted midtone' },
  { name: 'Faded Chrome', hex: '#6D808E', role: 'Bin bevel highlight & outer halo' },
  { name: 'Dull Alloy', hex: '#8697A4', role: 'Side handles, bolts, indicator & mid halo' },
  { name: 'Steel Mist', hex: '#A5B4BF', role: 'Hover border, bolt glint & soft sparkles' },
  { name: 'Cloud Alloy', hex: '#C3CFD6', role: 'Absorb center flash & sparkle cores' },
];

function defaultLidPoseForState(state: DiscardState): DiscardLidPose {
  return state === 'normal' ? 'closed' : 'open';
}

function drawHumanityDiscardGrid(
  state: DiscardState,
  mostlyOpaqueAlpha: boolean,
  lidPose: DiscardLidPose = defaultLidPoseForState(state)
): PixelGrid {
  const g = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  const P = HUMANITY_DISCARD_PAL;
  const panelAlpha = mostlyOpaqueAlpha ? 232 : 255;

  const baseFill = state === 'hover' ? P.panelHover : P.panelNormal;
  const fillCol: ColorRGBA = [baseFill[0], baseFill[1], baseFill[2], panelAlpha];
  const borderCol =
    state === 'hover' ? P.dullPale : state === 'refund' ? P.dullBright : P.dullDark;
  const borderHi =
    state === 'hover' ? P.dullBright : state === 'refund' ? P.dullBright : P.dullLight;

  // 1. Panel silhouette + thin muted bench-matched border + mostly-opaque dull body
  g.rect(0, 0, UI_DISCARD_W, UI_DISCARD_H, P.outline);
  g.rect(1, 1, UI_DISCARD_W - 2, UI_DISCARD_H - 2, borderCol);
  g.rect(2, 1, UI_DISCARD_W - 4, 1, borderHi);
  g.rect(2, 2, UI_DISCARD_W - 4, UI_DISCARD_H - 4, fillCol);

  if (state !== 'normal') {
    const innerRimCol = state === 'hover' ? P.dullLight : P.dullSilver;
    for (let x = 10; x < UI_DISCARD_W - 10; x += 6) {
      g.rect(x, 2, 3, 1, innerRimCol);
      g.rect(x, UI_DISCARD_H - 3, 3, 1, innerRimCol);
    }
  }

  // Stepped flat-pixel halo behind center bin for Hover & Absorb
  const cx = 108;
  const cy = 28;
  if (state === 'hover') {
    g.ellipse(cx, cy + 1, 31, 20, P.dullDeep);
    g.ellipse(cx, cy + 1, 22, 15, P.dullLight);
    g.ellipse(cx, cy - 2, 14, 10, P.dullPale);
  } else if (state === 'refund') {
    g.ellipse(cx, cy, 32, 21, P.dullMid);
    g.ellipse(cx, cy - 1, 23, 16, P.dullSilver);
    g.ellipse(cx, cy - 3, 14, 10, P.dullBright);
  }

  // Chamfered 1px outer corners
  for (const [x0, y0] of [
    [0, 0],
    [UI_DISCARD_W - 1, 0],
    [0, UI_DISCARD_H - 1],
    [UI_DISCARD_W - 1, UI_DISCARD_H - 1],
  ] as const) {
    g.set(x0, y0, [0, 0, 0, 0]);
  }
  g.set(1, 1, P.outline);
  g.set(UI_DISCARD_W - 2, 1, P.outline);
  g.set(1, UI_DISCARD_H - 2, P.outline);
  g.set(UI_DISCARD_W - 2, UI_DISCARD_H - 2, P.outline);

  // 2. Small corner studs (4x4 outlined 2x2 studs at all 4 corners)
  const studBody =
    state === 'hover' ? P.dullLight : state === 'refund' ? P.dullSilver : P.dullDeep;
  const studShine =
    state === 'hover' ? P.dullPale : state === 'refund' ? P.dullBright : P.dullSilver;
  for (const [sx, sy] of [
    [4, 4],
    [UI_DISCARD_W - 8, 4],
    [4, UI_DISCARD_H - 8],
    [UI_DISCARD_W - 8, UI_DISCARD_H - 8],
  ] as const) {
    g.rect(sx, sy, 4, 4, P.outline);
    g.rect(sx + 1, sy + 1, 2, 2, studBody);
    g.set(sx + 1, sy + 1, studShine);
  }

  for (const ax of [36, 72, 144, 180]) {
    g.set(ax, 3, borderCol);
    g.set(ax, UI_DISCARD_H - 4, borderCol);
  }

  // 3. Cute Dull Weathered Wooden Barrel Bin in Center (cx = 108, y = 25..48)
  g.ellipse(cx, 48, 12, 2.2, P.outline);

  // Side handles at barrel waist (y = 35..38)
  g.rect(cx - 14, 35, 3, 4, P.outline);
  g.rect(cx - 13, 36, 1, 2, P.dullSilver);
  g.rect(cx + 12, 35, 3, 4, P.outline);
  g.rect(cx + 13, 36, 1, 2, P.dullDark);

  // Barrel stave body (dull weathered taupe-wood)
  for (let y = 25; y <= 48; y++) {
    const t = (y - 25) / 23;
    const hw = Math.round(10 + 2 * Math.sin(t * Math.PI));
    g.rect(cx - hw, y, hw * 2 + 1, 1, P.outline);
    if (y >= 26 && y <= 47) {
      for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
        if (x === cx - 4 || x === cx + 4) {
          g.set(x, y, P.outline);
        } else if (x < cx - 4) {
          g.set(x, y, P.dullLight);
        } else if (x < cx + 4) {
          g.set(x, y, P.dullMid);
        } else {
          g.set(x, y, P.dullDeep);
        }
      }
    }
  }

  // Two horizontal dull pewter hoops (y = 30..32 and y = 42..44)
  for (const hy of [30, 42]) {
    const hw = Math.round(10 + 2 * Math.sin(((hy + 1 - 25) / 23) * Math.PI));
    g.rect(cx - hw, hy, hw * 2 + 1, 3, P.outline);
    for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
      g.set(x, hy + 1, x < cx + 1 ? P.dullSilver : P.dullDark);
    }
    g.set(cx - hw + 3, hy + 1, P.dullPale);
    g.set(cx + hw - 3, hy + 1, P.dullSilver);
  }

  // Barrel mouth oval
  g.ellipse(cx, 25, 10.5, 3.0, P.outline);
  g.ellipse(cx, 25, 8.8, 1.9, lidPose !== 'closed' ? P.abyss : P.dullDeep);
  g.rect(cx - 8, 27, 17, 1, P.dullLight);
  g.rect(cx - 8, 28, 17, 1, P.outline);

  if (lidPose !== 'closed') {
    if (state === 'hover') {
      g.rect(cx - 6, 24, 13, 2, P.dullLight);
      g.rect(cx - 4, 24, 9, 1, P.dullPale);
    } else if (state === 'refund') {
      g.rect(cx - 6, 24, 13, 2, P.dullSilver);
      g.rect(cx - 4, 24, 9, 1, P.dullBright);
    }
  }

  // 4. Crumpled paper peeking only when lid is ajar or open
  if (lidPose === 'ajar') {
    drawCrumpledPaper(g, cx + 2, 20, P.outline, P.dullPale, P.dullSilver);
  } else if (lidPose === 'open' && state !== 'refund') {
    drawCrumpledPaper(g, cx + 3, 18, P.outline, P.dullPale, P.dullSilver);
    g.rect(cx - 5, 20, 4, 4, P.outline);
    g.rect(cx - 4, 21, 2, 2, P.dullPale);
    g.set(cx - 3, 22, P.dullSilver);
  }

  // 5. Hinged Barrel Lid + Top Handle ('closed' | 'ajar' | 'open')
  if (lidPose === 'closed') {
    g.rect(cx - 11, 22, 23, 5, P.outline);
    g.rect(cx - 10, 23, 15, 1, P.dullPale);
    g.rect(cx + 5, 23, 6, 1, P.dullSilver);
    g.rect(cx - 10, 24, 14, 1, P.dullMid);
    g.rect(cx + 4, 24, 7, 1, P.dullDeep);
    g.rect(cx - 9, 25, 19, 1, P.dullDark);
    g.rect(cx - 4, 18, 9, 4, P.outline);
    g.rect(cx - 3, 19, 7, 1, P.dullSilver);
    g.rect(cx - 2, 20, 5, 2, P.dullDeep);
    g.set(cx - 2, 19, P.dullBright);
    g.rect(cx - 11, 23, 3, 3, P.outline);
    g.set(cx - 10, 24, P.dullSilver);
  } else if (lidPose === 'ajar') {
    for (let i = 0; i <= 20; i++) {
      const lx = cx - 10 + i;
      const ly = Math.round(23 - i * 0.28);
      g.rect(lx, ly - 1, 1, 4, P.outline);
      g.set(lx, ly, i < 12 ? P.dullLight : P.dullMid);
      g.set(lx, ly + 1, i === 0 || i === 20 ? P.dullDark : P.dullDeep);
    }
    g.rect(cx - 3, 14, 7, 4, P.outline);
    g.rect(cx - 2, 15, 5, 1, P.dullSilver);
    g.rect(cx - 2, 16, 5, 2, P.dullLight);
    g.rect(cx - 11, 23, 3, 3, P.outline);
    g.set(cx - 10, 24, P.dullSilver);
  } else {
    for (let step = 0; step <= 17; step++) {
      const lx = Math.round(cx - 10 - step * 0.42);
      const ly = 24 - step;
      g.rect(lx - 2, ly, 5, 1, P.outline);
      g.set(lx - 1, ly, P.dullDeep);
      g.set(lx, ly, step === 2 || step === 15 ? P.dullDark : P.dullMid);
      g.set(lx + 1, ly, P.dullLight);
    }
    g.rect(cx - 17, 13, 3, 6, P.outline);
    g.rect(cx - 16, 14, 1, 4, P.dullSilver);
    g.rect(cx - 11, 23, 3, 3, P.outline);
    g.set(cx - 10, 24, P.dullSilver);
  }

  // 6. Soft dull taupe-mist sparkles
  if (state === 'hover') {
    drawPixelSparkle(g, cx + 1, 10, P.dullBright, P.dullPale, 2);
    drawPixelSparkle(g, cx + 11, 13, P.dullPale, P.dullLight, 1);
    drawPixelSparkle(g, cx - 6, 14, P.dullPale, P.dullSilver, 1);
    g.set(cx + 18, 19, P.dullPale);
    g.set(cx - 14, 29, P.dullLight);
    g.set(cx + 22, 31, P.dullLight);
  } else if (state === 'refund') {
    drawPixelSparkle(g, cx + 1, 9, P.dullBright, P.dullPale, 2);
    drawPixelSparkle(g, cx + 12, 13, P.dullBright, P.dullSilver, 2);
    drawPixelSparkle(g, cx - 6, 14, P.dullBright, P.dullLight, 1);
    drawPixelSparkle(g, cx + 22, 22, P.dullPale, P.dullLight, 1);
    drawPixelSparkle(g, cx - 22, 22, P.dullPale, P.dullLight, 1);
    g.set(cx + 30, 14, P.dullBright);
    g.set(cx - 30, 15, P.dullBright);
    g.set(cx + 36, 36, P.dullSilver);
    g.set(cx - 36, 35, P.dullSilver);
  } else if (lidPose !== 'closed') {
    drawPixelSparkle(g, cx + 8, 12, P.dullPale, P.dullSilver, 1);
    g.set(cx + 14, 16, P.dullSilver);
  }

  return g;
}

function drawMachinesDiscardGrid(
  state: DiscardState,
  mostlyOpaqueAlpha: boolean,
  lidPose: DiscardLidPose = defaultLidPoseForState(state)
): PixelGrid {
  const g = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  const P = MACHINES_DISCARD_PAL;
  const panelAlpha = mostlyOpaqueAlpha ? 232 : 255;

  const baseFill = state === 'hover' ? P.panelHover : P.panelNormal;
  const fillCol: ColorRGBA = [baseFill[0], baseFill[1], baseFill[2], panelAlpha];
  const borderCol =
    state === 'hover' ? P.dullPale : state === 'refund' ? P.dullBright : P.dullDark;
  const borderHi =
    state === 'hover' ? P.dullBright : state === 'refund' ? P.dullBright : P.dullLight;

  // 1. Panel silhouette + border + mostly-opaque dull steel-slate body
  g.rect(0, 0, UI_DISCARD_W, UI_DISCARD_H, P.outline);
  g.rect(1, 1, UI_DISCARD_W - 2, UI_DISCARD_H - 2, borderCol);
  g.rect(2, 1, UI_DISCARD_W - 4, 1, borderHi);
  g.rect(2, 2, UI_DISCARD_W - 4, UI_DISCARD_H - 4, fillCol);

  if (state !== 'normal') {
    const innerRimCol = state === 'hover' ? P.dullLight : P.dullSilver;
    for (let x = 10; x < UI_DISCARD_W - 10; x += 6) {
      g.rect(x, 2, 3, 1, innerRimCol);
      g.rect(x, UI_DISCARD_H - 3, 3, 1, innerRimCol);
    }
  }

  // Stepped flat-pixel halo behind scrap bin
  const cx = 108;
  const cy = 28;
  if (state === 'hover') {
    g.ellipse(cx, cy + 1, 31, 20, P.dullDeep);
    g.ellipse(cx, cy + 1, 22, 15, P.dullLight);
    g.ellipse(cx, cy - 2, 14, 10, P.dullPale);
  } else if (state === 'refund') {
    g.ellipse(cx, cy, 32, 21, P.dullMid);
    g.ellipse(cx, cy - 1, 23, 16, P.dullSilver);
    g.ellipse(cx, cy - 3, 14, 10, P.dullBright);
  }

  // Chamfered 1px outer corners
  for (const [x0, y0] of [
    [0, 0],
    [UI_DISCARD_W - 1, 0],
    [0, UI_DISCARD_H - 1],
    [UI_DISCARD_W - 1, UI_DISCARD_H - 1],
  ] as const) {
    g.set(x0, y0, [0, 0, 0, 0]);
  }
  g.set(1, 1, P.outline);
  g.set(UI_DISCARD_W - 2, 1, P.outline);
  g.set(1, UI_DISCARD_H - 2, P.outline);
  g.set(UI_DISCARD_W - 2, UI_DISCARD_H - 2, P.outline);

  // 2. Corner steel rivets (4x4 outlined + rail rivets)
  const rivetBody =
    state === 'hover' ? P.dullLight : state === 'refund' ? P.dullSilver : P.dullDark;
  const rivetShine =
    state === 'hover' ? P.dullPale : state === 'refund' ? P.dullBright : P.dullSilver;
  for (const [rx, ry] of [
    [4, 4],
    [UI_DISCARD_W - 8, 4],
    [4, UI_DISCARD_H - 8],
    [UI_DISCARD_W - 8, UI_DISCARD_H - 8],
  ] as const) {
    g.rect(rx, ry, 4, 4, P.outline);
    g.rect(rx + 1, ry + 1, 2, 2, rivetBody);
    g.set(rx + 1, ry + 1, rivetShine);
  }
  for (const ax of [44, 86, 128, 170]) {
    g.set(ax, 3, rivetShine);
    g.set(ax, UI_DISCARD_H - 4, rivetShine);
  }

  // 3. Cute Pixel Dull Steel-Slate Metal Scrap Bin in Center (cx = 108, y = 25..48)
  g.ellipse(cx, 48, 12, 2.0, P.outline);

  // Side metal handles (y = 32..36)
  g.rect(cx - 14, 32, 3, 5, P.outline);
  g.rect(cx - 13, 33, 1, 3, P.dullSilver);
  g.rect(cx + 12, 32, 3, 5, P.outline);
  g.rect(cx + 13, 33, 1, 3, P.dullDark);

  // Tapered armored scrap bin body (y = 26..48)
  for (let y = 26; y <= 48; y++) {
    const t = (y - 26) / 22;
    const hw = Math.round(11 - 2 * t);
    g.rect(cx - hw, y, hw * 2 + 1, 1, P.outline);
    if (y >= 27 && y <= 47) {
      for (let x = cx - hw + 1; x <= cx + hw - 1; x++) {
        if (y <= 28) {
          g.set(x, y, x < cx + 3 ? P.dullSilver : P.dullLight);
        } else if (y === 29) {
          g.set(x, y, P.outline);
        } else if (y === 46) {
          g.set(x, y, P.dullDeep);
        } else if (x === cx - 5 || x === cx + 5) {
          g.set(x, y, P.dullDeep);
        } else if (x === cx - 4 || x === cx + 4) {
          g.set(x, y, P.dullLight);
        } else if (x < cx - 5) {
          g.set(x, y, P.dullLight);
        } else if (x < cx + 5) {
          g.set(x, y, P.dullMid);
        } else {
          g.set(x, y, P.dullDeep);
        }
      }
    }
  }

  // Front bin indicator plate
  g.rect(cx - 2, 36, 5, 5, P.outline);
  g.rect(cx - 1, 37, 3, 3, P.dullDeep);
  g.set(cx, 38, state === 'normal' ? P.dullSilver : P.dullPale);
  g.set(cx - 1, 37, state === 'normal' ? P.dullPale : P.dullBright);

  // Bin mouth pocket (y = 23..27)
  g.rect(cx - 10, 23, 21, 5, P.outline);
  g.rect(cx - 9, 24, 19, 3, lidPose === 'closed' ? P.dullDeep : P.abyss);
  g.rect(cx - 10, 27, 21, 1, P.dullSilver);

  if (lidPose !== 'closed') {
    if (state === 'hover') {
      g.rect(cx - 7, 24, 15, 2, P.dullLight);
      g.rect(cx - 4, 24, 9, 1, P.dullPale);
    } else if (state === 'refund') {
      g.rect(cx - 7, 24, 15, 2, P.dullSilver);
      g.rect(cx - 4, 24, 9, 1, P.dullBright);
    }
  }

  // 4. Loose dull alloy scrap bolts peeking when ajar or open
  if (lidPose === 'ajar') {
    drawScrapBolt(g, cx + 2, 20, P.outline, P.dullMid, P.dullPale);
    g.rect(cx - 4, 22, 3, 3, P.outline);
    g.set(cx - 3, 23, P.dullSilver);
  } else if (lidPose === 'open' && state !== 'refund') {
    drawScrapBolt(g, cx + 3, 18, P.outline, P.dullMid, P.dullPale);
    drawScrapBolt(g, cx - 5, 19, P.outline, P.dullLight, P.dullSilver);
  }

  // 5. Hinged Dull Steel-Slate Lid ('closed' | 'ajar' | 'open')
  if (lidPose === 'closed') {
    g.rect(cx - 11, 22, 23, 5, P.outline);
    g.rect(cx - 10, 23, 16, 1, P.dullPale);
    g.rect(cx + 6, 23, 5, 1, P.dullSilver);
    g.rect(cx - 10, 24, 15, 1, P.dullMid);
    g.rect(cx + 5, 24, 6, 1, P.dullDeep);
    g.rect(cx - 10, 25, 21, 1, P.dullDark);
    g.rect(cx - 4, 18, 9, 4, P.outline);
    g.rect(cx - 3, 19, 7, 1, P.dullSilver);
    g.rect(cx - 3, 20, 7, 1, P.dullDeep);
    g.set(cx - 2, 19, P.dullBright);
    g.rect(cx - 12, 22, 3, 4, P.outline);
    g.rect(cx - 11, 23, 1, 2, P.dullSilver);
  } else if (lidPose === 'ajar') {
    for (let i = 0; i <= 21; i++) {
      const lx = cx - 10 + i;
      const ly = Math.round(23 - i * 0.28);
      g.rect(lx, ly - 1, 1, 4, P.outline);
      g.set(lx, ly, i < 14 ? P.dullSilver : P.dullLight);
      g.set(lx, ly + 1, P.dullMid);
    }
    g.rect(cx - 3, 14, 7, 4, P.outline);
    g.rect(cx - 2, 15, 5, 1, P.dullSilver);
    g.rect(cx - 2, 16, 5, 1, P.dullDeep);
    g.rect(cx - 12, 22, 3, 4, P.outline);
    g.rect(cx - 11, 23, 1, 2, P.dullSilver);
  } else {
    for (let step = 0; step <= 17; step++) {
      const lx = Math.round(cx - 10 - step * 0.42);
      const ly = 24 - step;
      g.rect(lx - 2, ly, 5, 1, P.outline);
      g.set(lx - 1, ly, P.dullDeep);
      g.set(lx, ly, P.dullMid);
      g.set(lx + 1, ly, P.dullSilver);
    }
    g.rect(cx - 17, 13, 3, 6, P.outline);
    g.rect(cx - 16, 14, 1, 4, P.dullSilver);
    g.rect(cx - 12, 22, 4, 4, P.outline);
    g.rect(cx - 11, 23, 2, 2, P.dullSilver);
  }

  // 6. Soft dull steel-mist sparks
  if (state === 'hover') {
    drawPixelSparkle(g, cx + 1, 10, P.dullBright, P.dullPale, 2);
    drawPixelSparkle(g, cx + 12, 13, P.dullPale, P.dullLight, 1);
    drawPixelSparkle(g, cx - 6, 14, P.dullPale, P.dullSilver, 1);
    g.set(cx + 18, 19, P.dullPale);
    g.set(cx - 15, 29, P.dullLight);
    g.set(cx + 22, 30, P.dullLight);
  } else if (state === 'refund') {
    drawPixelSparkle(g, cx + 1, 9, P.dullBright, P.dullPale, 2);
    drawPixelSparkle(g, cx + 12, 13, P.dullBright, P.dullSilver, 2);
    drawPixelSparkle(g, cx - 6, 14, P.dullBright, P.dullLight, 1);
    drawPixelSparkle(g, cx + 22, 22, P.dullPale, P.dullLight, 1);
    drawPixelSparkle(g, cx - 22, 22, P.dullPale, P.dullLight, 1);
    g.set(cx + 30, 14, P.dullBright);
    g.set(cx - 30, 15, P.dullBright);
    g.set(cx + 36, 36, P.dullSilver);
    g.set(cx - 36, 35, P.dullSilver);
  } else if (lidPose !== 'closed') {
    drawPixelSparkle(g, cx + 9, 13, P.dullBright, P.dullSilver, 1);
    g.set(cx + 12, 10, P.dullSilver);
  }

  return g;
}

/* ============================================================================
 *  REGISTRIES & SHEET COMPOSITORS
 * ============================================================================ */

const discardGridCache = new Map<string, PixelGrid>();
const discardCanvasCache = new Map<string, HTMLCanvasElement>();

function getDiscardOverlayGrid(
  faction: BenchFaction,
  state: DiscardState,
  mostlyOpaqueAlpha: boolean,
  lidPose: DiscardLidPose = defaultLidPoseForState(state)
): PixelGrid {
  const key = `${faction}:${state}:${lidPose}:${mostlyOpaqueAlpha ? 'alpha' : 'solid'}`;
  const hit = discardGridCache.get(key);
  if (hit) return hit;

  const grid =
    faction === 'machines'
      ? drawMachinesDiscardGrid(state, mostlyOpaqueAlpha, lidPose)
      : drawHumanityDiscardGrid(state, mostlyOpaqueAlpha, lidPose);
  discardGridCache.set(key, grid);
  return grid;
}

export function makeGameUiDiscardFrame(
  faction: BenchFaction = 'machines',
  state: DiscardState = 'normal',
  lidPose: DiscardLidPose = defaultLidPoseForState(state),
  bgMode: UiSheetBgMode = 'transparent'
): HTMLCanvasElement {
  const key = `frame:${faction}:${state}:${lidPose}:${bgMode}`;
  const hit = discardCanvasCache.get(key);
  if (hit) return hit;

  const pal = faction === 'machines' ? MACHINES_DISCARD_PAL : HUMANITY_DISCARD_PAL;
  const out = new PixelGrid(UI_DISCARD_W, UI_DISCARD_H);
  if (bgMode === 'black') {
    out.fill(pal.sheetBlack);
  } else if (bgMode === 'night') {
    out.fill(pal.abyss);
  }

  const mostlyOpaque = bgMode === 'transparent';
  const overlay = getDiscardOverlayGrid(faction, state, mostlyOpaque, lidPose);
  for (let y = 0; y < overlay.h; y++) {
    for (let x = 0; x < overlay.w; x++) {
      const i = (y * overlay.w + x) * 4;
      if (overlay.data[i + 3] > 0) {
        out.set(x, y, [
          overlay.data[i],
          overlay.data[i + 1],
          overlay.data[i + 2],
          overlay.data[i + 3],
        ]);
      }
    }
  }

  const c = out.toCanvas();
  discardCanvasCache.set(key, c);
  return c;
}

export function makeGameUiDiscardOverlay(
  faction: BenchFaction = 'machines',
  state: DiscardState = 'normal',
  bgMode: UiSheetBgMode = 'black'
): HTMLCanvasElement {
  return makeGameUiDiscardFrame(faction, state, defaultLidPoseForState(state), bgMode);
}

const discardSheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates the Dull Bench-Matched Discard Overlay sheet:
 * - 'row': 680 × 72 horizontal row holding Normal, Hover, and Refund (each 216 × 56)
 * - 'normal' | 'hover' | 'refund': standalone 216 × 56 overlay
 */
export function makeGameUiDiscardSheet(
  bgMode: UiSheetBgMode = 'black',
  filter: DiscardSheetFilter = 'row',
  faction: BenchFaction = 'machines'
): HTMLCanvasElement {
  if (filter !== 'row') {
    return makeGameUiDiscardOverlay(faction, filter, bgMode);
  }

  const key = `${faction}:${bgMode}:row`;
  const hit = discardSheetCache.get(key);
  if (hit) return hit;

  const pal = faction === 'machines' ? MACHINES_DISCARD_PAL : HUMANITY_DISCARD_PAL;
  const sheet = new PixelGrid(UI_DISCARD_SHEET_W, UI_DISCARD_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(pal.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(pal.abyss);
  }

  const mostlyOpaque = bgMode === 'transparent';
  const states: DiscardState[] = ['normal', 'hover', 'refund'];

  for (let idx = 0; idx < states.length; idx++) {
    const ox = UI_DISCARD_SHEET_MARGIN + idx * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X);
    const oy = UI_DISCARD_SHEET_MARGIN;
    const overlay = getDiscardOverlayGrid(
      faction,
      states[idx],
      mostlyOpaque,
      defaultLidPoseForState(states[idx])
    );
    for (let y = 0; y < overlay.h; y++) {
      for (let x = 0; x < overlay.w; x++) {
        const i = (y * overlay.w + x) * 4;
        if (overlay.data[i + 3] > 0) {
          sheet.set(ox + x, oy + y, [
            overlay.data[i],
            overlay.data[i + 1],
            overlay.data[i + 2],
            overlay.data[i + 3],
          ]);
        }
      }
    }
  }

  const c = sheet.toCanvas();
  discardSheetCache.set(key, c);
  return c;
}

interface BaseDiscardMeta {
  state: DiscardState;
  index: number;
  shortLabel: string;
  name: string;
  accentHex: string;
  summary: string;
  details: string;
}

const HUMANITY_DISCARD_META: BaseDiscardMeta[] = [
  {
    state: 'normal',
    index: 1,
    shortLabel: 'Normal',
    name: 'Humanity Discard · Closed',
    accentHex: '#8B7870',
    summary: 'Dull taupe-wood #332928 panel · closed barrel bin + top handle',
    details:
      'Muted dull desaturated wooden-taupe #332928 bench cover matching the wooden camp bench, with a 1px #5E4E4A border and corner studs. Appears with the barrel lid neatly closed.',
  },
  {
    state: 'hover',
    index: 2,
    shortLabel: 'Hover',
    name: 'Humanity Discard · Lid Open',
    accentHex: '#BDB0A6',
    summary: 'Lifted #423533 dull taupe panel · parchment halo · lid open',
    details:
      'Drop-ready hover state: panel lifts gently to #423533 with a stepped muted taupe pixel halo around the barrel, hinged lid swung open, and soft parchment sparks.',
  },
  {
    state: 'refund',
    index: 3,
    shortLabel: 'Absorb',
    name: 'Humanity Discard · Absorb',
    accentHex: '#D4CAC0',
    summary: 'Warm mist absorb flash & sparkles · open barrel · before lid closes',
    details:
      'Unit-absorbed confirmation state: muted warm-mist (#D4CAC0) rim and halo pulse as the dropped unit shrinks into the open barrel bin before the lid closes and the overlay vanishes.',
  },
];

const MACHINES_DISCARD_META: BaseDiscardMeta[] = [
  {
    state: 'normal',
    index: 1,
    shortLabel: 'Normal',
    name: 'Machines Discard · Closed',
    accentHex: '#6D808E',
    summary: 'Dull steel-slate #242D35 panel · closed scrap bin + top bar',
    details:
      'Muted dull desaturated steel-slate #242D35 bench cover derived from the steel-teal dock bench, with a 1px #445561 border and corner rivets. Appears with the bin lid shut.',
  },
  {
    state: 'hover',
    index: 2,
    shortLabel: 'Hover',
    name: 'Machines Discard · Lid Open',
    accentHex: '#A5B4BF',
    summary: 'Lifted #2F3B45 dull steel panel · frost-slate halo · lid open',
    details:
      'Drop-ready hover state: panel lifts gently to #2F3B45 with a stepped muted steel-slate halo around the scrap bin, hinged lid swung open, loose bolts, and soft steel sparks.',
  },
  {
    state: 'refund',
    index: 3,
    shortLabel: 'Absorb',
    name: 'Machines Discard · Absorb',
    accentHex: '#C3CFD6',
    summary: 'Mist-steel absorb flash & sparkles · open bin · before lid closes',
    details:
      'Unit-absorbed confirmation state: muted cloud-alloy (#C3CFD6) border and halo radiating from the open scrap bin as the unit absorbs before the lid closes and fades out.',
  },
];

export function getDiscardStates(faction: BenchFaction = 'machines'): GameUiDiscardStateDef[] {
  const list = faction === 'machines' ? MACHINES_DISCARD_META : HUMANITY_DISCARD_META;
  return list.map((m) => ({
    faction,
    state: m.state,
    key: `${faction}_discard_${m.state}`,
    index: m.index,
    name: m.name,
    shortLabel: m.shortLabel,
    sheetX: UI_DISCARD_SHEET_MARGIN + (m.index - 1) * (UI_DISCARD_W + UI_DISCARD_SHEET_GAP_X),
    sheetY: UI_DISCARD_SHEET_MARGIN,
    width: UI_DISCARD_W,
    height: UI_DISCARD_H,
    accentHex: m.accentHex,
    summary: m.summary,
    details: m.details,
    drawFn: (bgMode = 'black') => makeGameUiDiscardOverlay(faction, m.state, bgMode),
  }));
}

export function getDiscardSwatches(faction: BenchFaction = 'machines'): BenchSwatch[] {
  return faction === 'machines' ? MACHINES_DISCARD_SWATCHES : HUMANITY_DISCARD_SWATCHES;
}

export function buildGameUiDiscardMetadata(
  filter: DiscardSheetFilter = 'row',
  faction: BenchFaction = 'machines'
) {
  const states = getDiscardStates(faction);
  const activeList = filter === 'row' ? states : states.filter((s) => s.state === filter);
  return {
    sheet: {
      name:
        filter === 'row'
          ? `magic_and_machines_${faction}_discard_overlay_3inrow`
          : `magic_and_machines_${faction}_discard_overlay_${filter}`,
      faction,
      overlayWidth: UI_DISCARD_W,
      overlayHeight: UI_DISCARD_H,
      sheetWidth: filter === 'row' ? UI_DISCARD_SHEET_W : UI_DISCARD_W,
      sheetHeight: filter === 'row' ? UI_DISCARD_SHEET_H : UI_DISCARD_H,
      panelFill: faction === 'machines' ? '#242D35' : '#332928',
      borderColor: faction === 'machines' ? '#445561' : '#5E4E4A',
      outlineColor: '#1B1830',
      maxColors: 16,
    },
    states: activeList.map((s) => ({
      index: s.index,
      state: s.state,
      x: filter === 'row' ? s.sheetX : 0,
      y: filter === 'row' ? s.sheetY : 0,
      width: s.width,
      height: s.height,
    })),
  };
}
