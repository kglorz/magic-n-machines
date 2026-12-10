/**
 * Procedural Pixel Art Square Machine Faction Logo (3 Variants in a Row)
 * Replaces the previous H.I.M. character icon with the Machine / Void-Eye faction crest in square:
 * - Strictly flat, front-facing, chunky square-pixel art
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly 12 flat asset colors (+ #000000 black sheet bg = 13 total, <= 16 max)
 * - 3 square versions arranged in one horizontal row on flat black (112×48 native):
 *     1. 32×32 Square Machine Faction Crest (charcoal armor bezel, crown crest & corner rivets, #16142A void, #FF2A3A crimson eye)
 *     2. 32×32 Plain Black Square (bold crimson Machine Faction eye centered on #16142A square void)
 *     3. 16×16 Tiny Square Badge (hand-crafted bitmap for crisp 16px readability)
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';
import { FACTION_EMBLEM_PAL } from './gameUiFactions';

export const UI_HIM_MARGIN = 8;
export const UI_HIM_GAP = 8;
export const UI_HIM_MAX_H = 32;
export const UI_HIM_SHEET_W = UI_HIM_MARGIN * 2 + (32 + 32 + 16) + UI_HIM_GAP * 2; // 112px
export const UI_HIM_SHEET_H = UI_HIM_MARGIN * 2 + UI_HIM_MAX_H; // 48px

export type HimLogoVariantId = 'badge_32' | 'square_32' | 'mini_16';

export interface HimLogoVariantDef {
  id: HimLogoVariantId;
  index: number;
  name: string;
  shortLabel: string;
  width: number;
  height: number;
  sheetX: number;
  sheetY: number;
  details: string;
  drawFn: () => HTMLCanvasElement;
}

export interface HimLogoSwatch {
  name: string;
  hex: string;
  role: string;
}

const xBadge32 = UI_HIM_MARGIN;
const xSquare32 = xBadge32 + 32 + UI_HIM_GAP;
const xMini16 = xSquare32 + 32 + UI_HIM_GAP;

/* ============================================================================
 *  PALETTE (Matches Void-Eye / Machine Faction Emblem — 12 colors + #000 bg)
 * ============================================================================ */

export const HIM_LOGO_PAL = {
  outline: FACTION_EMBLEM_PAL.outline,         // O — #1B1830 Dark navy outline
  void: FACTION_EMBLEM_PAL.void,               // V — #16142A Abyss void interior
  charDark: FACTION_EMBLEM_PAL.charDark,       // D — #22222C Charcoal deep shadow
  charMid: FACTION_EMBLEM_PAL.charMid,         // M — #2D2D3A Charcoal midtone bezel
  charLight: FACTION_EMBLEM_PAL.charLight,     // L — #3A3A48 Charcoal upper bevel
  charEdge: FACTION_EMBLEM_PAL.charEdge,       // H — #4D4D60 Plate edge & crown glint
  crimsonDark: FACTION_EMBLEM_PAL.crimsonDark, // K — #9E1324 Deep crimson eye rim
  crimsonMid: FACTION_EMBLEM_PAL.crimsonMid,   // C — #D81E32 Crimson transition
  crimson: FACTION_EMBLEM_PAL.crimson,         // R — #FF2A3A Glowing crimson eye
  crimsonGlow: FACTION_EMBLEM_PAL.crimsonGlow, // G — #FF6E7A Inner pupil flare
  pupil: FACTION_EMBLEM_PAL.pupil,             // P — #FFD6DC White-pink vertical pupil
  highlight: FACTION_EMBLEM_PAL.highlight,     // W — #FFF2F5 Specular highlight
  sheetBlack: hex('#000000'),                  // Pure black sheet background ONLY
} as const;

export const HIM_LOGO_SWATCHES: HimLogoSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Square frame & seam outline' },
  { name: 'Abyss Void', hex: '#16142A', role: 'Square interior void' },
  { name: 'Charcoal Deep', hex: '#22222C', role: 'Lower-right armor shade' },
  { name: 'Charcoal Mid', hex: '#2D2D3A', role: 'Square armor frame fill' },
  { name: 'Charcoal Light', hex: '#3A3A48', role: 'Upper-left armor bevel' },
  { name: 'Plate Edge', hex: '#4D4D60', role: 'Crown crest & corner rivets' },
  { name: 'Crimson Deep', hex: '#9E1324', role: 'Eye shadow lid' },
  { name: 'Crimson Mid', hex: '#D81E32', role: 'Outer iris tone' },
  { name: 'Glowing Crimson', hex: '#FF2A3A', role: 'Primary crimson eye' },
  { name: 'Crimson Flare', hex: '#FF6E7A', role: 'Inner pupil halo' },
  { name: 'White-Pink Pupil', hex: '#FFD6DC', role: 'Vertical eye slit' },
  { name: 'Eye Specular', hex: '#FFF2F5', role: 'Top-left specular gleam' },
];

const CHAR_COLOR: Record<string, ColorRGBA> = {
  O: HIM_LOGO_PAL.outline,
  V: HIM_LOGO_PAL.void,
  D: HIM_LOGO_PAL.charDark,
  M: HIM_LOGO_PAL.charMid,
  L: HIM_LOGO_PAL.charLight,
  H: HIM_LOGO_PAL.charEdge,
  K: HIM_LOGO_PAL.crimsonDark,
  C: HIM_LOGO_PAL.crimsonMid,
  R: HIM_LOGO_PAL.crimson,
  G: HIM_LOGO_PAL.crimsonGlow,
  P: HIM_LOGO_PAL.pupil,
  W: HIM_LOGO_PAL.highlight,
};

/* ============================================================================
 *  SHARED ALMOND CRIMSON EYE RENDERER
 * ============================================================================ */

function drawMachineCrimsonEye(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  pupilHalfW: number,
  pupilHalfH: number,
  hlOffsetX: number,
  hlOffsetY: number,
  hlSize: number
): void {
  const P = HIM_LOGO_PAL;
  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minY = Math.floor(cy - ry - 1);
  const maxY = Math.ceil(cy + ry + 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const nx = Math.abs(dx) / rx;
      if (nx > 1) continue;
      const maxDy = ry * (1 - nx * nx);
      const ady = Math.abs(dy);
      if (ady > maxDy) continue;

      const edgeDist = maxDy - ady;
      if (edgeDist < 0.95) {
        g.set(x, y, P.crimsonDark);
      } else if (edgeDist < 1.85 && rx > 8.5) {
        g.set(x, y, P.crimsonMid);
      } else {
        g.set(x, y, P.crimson);
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      if (dx <= pupilHalfW + 1.2 && dy <= pupilHalfH + 1.0) {
        const px = Math.round(x);
        const py = Math.round(y);
        if (px < 0 || py < 0 || px >= g.w || py >= g.h) continue;
        const idx = (py * g.w + px) * 4;
        if (
          g.data[idx + 3] > 0 &&
          g.data[idx] === P.crimson[0] &&
          g.data[idx + 1] === P.crimson[1]
        ) {
          g.set(px, py, P.crimsonGlow);
        }
      }
    }
  }

  for (let y = Math.floor(cy - pupilHalfH); y <= Math.ceil(cy + pupilHalfH); y++) {
    const t = Math.abs(y - cy) / pupilHalfH;
    const hw = t > 0.72 ? Math.max(0.5, pupilHalfW * 0.5) : pupilHalfW;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      if (Math.abs(x - cx) <= hw && Math.abs(y - cy) <= pupilHalfH) {
        g.set(x, y, P.pupil);
      }
    }
  }

  const hx0 = Math.round(cx + hlOffsetX);
  const hy0 = Math.round(cy + hlOffsetY);
  for (let dy = 0; dy < hlSize; dy++) {
    for (let dx = 0; dx < hlSize; dx++) {
      if (hlSize >= 3 && dx === hlSize - 1 && dy === hlSize - 1) continue;
      g.set(hx0 + dx, hy0 + dy, P.highlight);
    }
  }
}

/* ============================================================================
 *  1. 32 × 32 SQUARE MACHINE FACTION CREST (Charcoal plate frame + crimson eye)
 * ============================================================================ */

function buildMachineSquareBadge32(): PixelGrid {
  const size = 32;
  const g = new PixelGrid(size, size);
  const P = HIM_LOGO_PAL;

  // Square chassis (x=1..30, y=1..30) with 1px crisp chamfered outer corners
  for (let y = 1; y <= 30; y++) {
    for (let x = 1; x <= 30; x++) {
      const lx = Math.min(x - 1, 30 - x);
      const ly = Math.min(y - 1, 30 - y);
      if (lx + ly < 1) continue; // sharp 1px chamfered square corner

      const isOuterOutline = lx === 0 || ly === 0 || lx + ly === 1;
      if (isOuterOutline) {
        g.set(x, y, P.outline);
        continue;
      }

      // Inner void box: x = 7..24, y = 7..24 (18×18 cavity)
      if (x >= 7 && x <= 24 && y >= 7 && y <= 24) {
        g.set(x, y, P.void);
        continue;
      }

      // 1px dark navy inner recess lip separating armor plate from void (x=6..25, y=6..25)
      if (x >= 6 && x <= 25 && y >= 6 && y <= 25) {
        g.set(x, y, P.outline);
        continue;
      }

      // Charcoal armored square plate bevel
      if (lx === 1 && y <= 27) {
        g.set(x, y, P.charLight);
      } else if (ly === 1 && x <= 27) {
        g.set(x, y, P.charLight);
      } else if (x >= 27 || y >= 27) {
        g.set(x, y, P.charDark);
      } else {
        g.set(x, y, P.charMid);
      }
    }
  }

  // Subtle corner armor rivets (2×2 plates in each corner)
  const corners: Array<[number, number]> = [
    [3, 3],
    [27, 3],
    [3, 27],
    [27, 27],
  ];
  for (const [rx, ry] of corners) {
    g.set(rx, ry, P.charEdge);
    g.set(rx + 1, ry, P.charLight);
    g.set(rx, ry + 1, P.charDark);
    g.set(rx + 1, ry + 1, P.charDark);
  }

  // Side armored plate seam cuts (left, right, bottom midpoints)
  g.rect(2, 15, 4, 2, P.outline);
  g.rect(26, 15, 4, 2, P.outline);
  g.rect(15, 26, 2, 4, P.outline);

  // Subtle integrated top crown crest plate in upper frame (x = 12..19, y = 1..5)
  g.rect(12, 1, 8, 5, P.outline);
  g.rect(13, 2, 6, 3, P.charLight);
  g.rect(14, 1, 4, 2, P.charEdge);
  g.rect(15, 1, 2, 1, P.charEdge);
  g.rect(17, 3, 2, 2, P.charDark);

  // Centered glowing crimson Machine Faction eye inside the 18×18 square void
  drawMachineCrimsonEye(g, 15.5, 15.5, 7.2, 4.6, 1.0, 2.8, -3.6, -2.1, 2);
  return g;
}

/* ============================================================================
 *  2. 32 × 32 PLAIN BLACK SQUARE (Bold crimson eye on dark void square)
 * ============================================================================ */

function buildMachinePlainSquare32(): PixelGrid {
  const size = 32;
  const g = new PixelGrid(size, size);
  const P = HIM_LOGO_PAL;

  for (let y = 1; y <= 30; y++) {
    for (let x = 1; x <= 30; x++) {
      const lx = Math.min(x - 1, 30 - x);
      const ly = Math.min(y - 1, 30 - y);
      if (lx + ly < 1) continue;

      if (lx === 0 || ly === 0 || lx + ly === 1) {
        g.set(x, y, P.outline);
      } else if (lx === 1 || ly === 1) {
        g.set(x, y, P.charDark);
      } else {
        g.set(x, y, P.void);
      }
    }
  }

  drawMachineCrimsonEye(g, 15.5, 15.5, 9.2, 5.8, 1.2, 3.6, -4.6, -2.6, 2);
  return g;
}

/* ============================================================================
 *  3. 16 × 16 TINY SQUARE BADGE (Hand-crafted for 16px readability)
 * ============================================================================ */

const BM_MACHINE_SQUARE_16: readonly string[] = [
  '.OOOOOOOOOOOOOO.',
  'OLLLLLHHHHMMMMDO',
  'OLMMMMDDDDDDDDDO',
  'OLMVVVVVVVVVVMDO',
  'OLMVVVVVVVVVVMDO',
  'OLMVVVRRRRVVVMDO',
  'OLMVVWRPPRRVVMDO',
  'OLMVWRRPPRRRVMDO',
  'OLMVRRRPPRRRVMDO',
  'OLMVVRRPPRRVVMDO',
  'OLMVVVKPPKVVVMDO',
  'OLMVVVVVVVVVVMDO',
  'OMMVVVVVVVVVVDDO',
  'OMMDDDDDDDDDDDDO',
  'ODDDDDDDDDDDDDDO',
  '.OOOOOOOOOOOOOO.',
];

function buildMachineSquareMini16(): PixelGrid {
  const g = new PixelGrid(16, 16);
  for (let y = 0; y < 16; y++) {
    const row = BM_MACHINE_SQUARE_16[y];
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = CHAR_COLOR[ch];
      if (col) g.set(x, y, col);
    }
  }
  return g;
}

/* ============================================================================
 *  REGISTRY, CACHING & SHEET BUILDER (3 square versions in a row)
 * ============================================================================ */

const himVariantCache = new Map<HimLogoVariantId, HTMLCanvasElement>();

function renderHimVariant(id: HimLogoVariantId): HTMLCanvasElement {
  const hit = himVariantCache.get(id);
  if (hit) return hit;

  const pg =
    id === 'badge_32'
      ? buildMachineSquareBadge32()
      : id === 'square_32'
        ? buildMachinePlainSquare32()
        : buildMachineSquareMini16();

  const c = pg.toCanvas();
  himVariantCache.set(id, c);
  return c;
}

export const GAME_UI_HIM_LOGO_VARIANTS: HimLogoVariantDef[] = [
  {
    id: 'badge_32',
    index: 1,
    name: '32×32 Square Machine Crest',
    shortLabel: '32×32 Square',
    width: 32,
    height: 32,
    sheetX: xBadge32,
    sheetY: UI_HIM_MARGIN,
    details:
      'Square version of the Machine / Void-Eye faction emblem: armored charcoal bezel (#22222C–#4D4D60) with integrated top crown crest and corner rivets framing the #16142A void and glowing #FF2A3A crimson eye.',
    drawFn: () => renderHimVariant('badge_32'),
  },
  {
    id: 'square_32',
    index: 2,
    name: '32×32 Plain Black Square',
    shortLabel: '32×32 Void',
    width: 32,
    height: 32,
    sheetX: xSquare32,
    sheetY: UI_HIM_MARGIN,
    details:
      'Clean dark void square (#16142A interior, thin #22222C rim, #1B1830 outline) spotlighting the bold glowing crimson-red Machine Faction eye with white-pink vertical pupil.',
    drawFn: () => renderHimVariant('square_32'),
  },
  {
    id: 'mini_16',
    index: 3,
    name: '16×16 Tiny Square Badge',
    shortLabel: '16×16 Tiny',
    width: 16,
    height: 16,
    sheetX: xMini16,
    sheetY: UI_HIM_MARGIN + (UI_HIM_MAX_H - 16) / 2,
    details:
      'Hand-crafted 16×16 micro square badge preserving the charcoal armor frame, crown highlight, dark void, glowing crimson eye, and crisp white-pink pupil.',
    drawFn: () => renderHimVariant('mini_16'),
  },
];

const himSheetCache = new Map<string, HTMLCanvasElement>();

export function makeGameUiHimLogoSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const hit = himSheetCache.get(bgMode);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_HIM_SHEET_W, UI_HIM_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(HIM_LOGO_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
    const src = v.drawFn();
    const sctx = src.getContext('2d');
    if (!sctx) continue;
    const img = sctx.getImageData(0, 0, v.width, v.height);
    for (let y = 0; y < v.height; y++) {
      for (let x = 0; x < v.width; x++) {
        const si = (y * v.width + x) * 4;
        if (img.data[si + 3] > 0) {
          sheet.set(v.sheetX + x, v.sheetY + y, [
            img.data[si],
            img.data[si + 1],
            img.data[si + 2],
            img.data[si + 3],
          ]);
        }
      }
    }
  }

  const canvas = sheet.toCanvas();
  himSheetCache.set(bgMode, canvas);
  return canvas;
}

const himAnimEyeCache = new Map<number, HTMLCanvasElement>();

/**
 * Renders an 8-frame looping pixel-art animated sprite of H.I.M.'s crimson mechanical eye
 * inside the 32x32 armored square frame (gaze scan, crimson core pulse, and slit blink).
 */
export function renderHimAnimatedEyeFrame(frameIndex: number): HTMLCanvasElement {
  const f = ((Math.floor(frameIndex) % 8) + 8) % 8;
  const hit = himAnimEyeCache.get(f);
  if (hit) return hit;

  const size = 32;
  const g = new PixelGrid(size, size);
  const P = HIM_LOGO_PAL;

  // Base armored square chassis with void interior (matches buildMachineSquareBadge32)
  for (let y = 1; y <= 30; y++) {
    for (let x = 1; x <= 30; x++) {
      const lx = Math.min(x - 1, 30 - x);
      const ly = Math.min(y - 1, 30 - y);
      if (lx + ly < 1) continue;
      if (lx === 0 || ly === 0 || lx + ly === 1) {
        g.set(x, y, P.outline);
        continue;
      }
      if (x >= 7 && x <= 24 && y >= 7 && y <= 24) {
        g.set(x, y, P.void);
        continue;
      }
      if (x >= 6 && x <= 25 && y >= 6 && y <= 25) {
        g.set(x, y, P.outline);
        continue;
      }
      if ((lx === 1 && y <= 27) || (ly === 1 && x <= 27)) {
        g.set(x, y, P.charLight);
      } else if (x >= 27 || y >= 27) {
        g.set(x, y, P.charDark);
      } else {
        g.set(x, y, P.charMid);
      }
    }
  }

  for (const [rx, ry] of [
    [3, 3],
    [27, 3],
    [3, 27],
    [27, 27],
  ] as const) {
    g.set(rx, ry, P.charEdge);
    g.set(rx + 1, ry, P.charLight);
    g.set(rx, ry + 1, P.charDark);
    g.set(rx + 1, ry + 1, P.charDark);
  }
  g.rect(2, 15, 4, 2, P.outline);
  g.rect(26, 15, 4, 2, P.outline);
  g.rect(15, 26, 2, 4, P.outline);
  g.rect(12, 1, 8, 5, P.outline);
  g.rect(13, 2, 6, 3, P.charLight);
  g.rect(14, 1, 4, 2, P.charEdge);
  g.rect(15, 1, 2, 1, P.charEdge);
  g.rect(17, 3, 2, 2, P.charDark);

  // Per-frame eye motion: subtle scan, iris pulse, and brief shutter blink on frame 6
  const cxOffset = f === 2 ? -0.9 : f === 4 ? 0.9 : 0;
  const ry = f === 6 ? 1.6 : f === 7 ? 3.2 : f === 3 ? 5.0 : 4.6;
  const pupilHalfH = f === 6 ? 1.0 : f === 7 ? 2.1 : 2.9;
  const pupilHalfW = f === 3 ? 1.2 : 1.0;

  if (f === 6) {
    // Narrow armored blink slit with glowing red seam
    drawMachineCrimsonEye(g, 15.5, 15.5, 7.6, ry, pupilHalfW, pupilHalfH, -2.5, -0.5, 1);
  } else {
    drawMachineCrimsonEye(g, 15.5 + cxOffset, 15.5, 7.4, ry, pupilHalfW, pupilHalfH, -3.5, -2.0, 2);
  }

  // Status crown LED pulse synced to eye cycle
  if (f === 3 || f === 4) {
    g.rect(15, 3, 2, 1, P.crimson);
  }

  const canvas = g.toCanvas();
  himAnimEyeCache.set(f, canvas);
  return canvas;
}

export function buildGameUiHimLogoMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_machine_faction_square_logo',
      layout: 'horizontal_3_square_variants',
      sheetWidth: UI_HIM_SHEET_W,
      sheetHeight: UI_HIM_SHEET_H,
      margin: UI_HIM_MARGIN,
      gapX: UI_HIM_GAP,
      maxColors: 13,
      outlineColor: '#1B1830',
    },
    variants: GAME_UI_HIM_LOGO_VARIANTS.map((v) => ({
      index: v.index,
      id: v.id,
      name: v.name,
      x: v.sheetX,
      y: v.sheetY,
      width: v.width,
      height: v.height,
    })),
  };
}
