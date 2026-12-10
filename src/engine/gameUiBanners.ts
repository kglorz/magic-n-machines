/**
 * Procedural Pixel Art Wide Banner Frames Sheet (4 Vertical Stacked Banners)
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text/letters/numbers
 * - Very dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly 15 asset colors (+ #000000 black sheet background = 16 max)
 * - 4 wide empty ribbon frames (each 160×40 px), stacked vertically on flat black (184×214 native):
 *     1. Victory — warm gold & peach ribbon with small laurel leaves at both ends
 *     2. Defeat — dark purple & muted red ribbon with a torn end & cracks
 *     3. Draw — neutral gray-purple ribbon
 *     4. Epoch Complete — gold ribbon with a small star & tiny sun at each end
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_BANNER_W = 160;
export const UI_BANNER_H = 40;
export const UI_BANNER_MARGIN = 12;
export const UI_BANNER_GAP = 10;
export const UI_BANNER_COUNT = 4;

export const UI_BANNER_SHEET_W = UI_BANNER_MARGIN * 2 + UI_BANNER_W; // 184px
export const UI_BANNER_SHEET_H =
  UI_BANNER_MARGIN * 2 +
  UI_BANNER_H * UI_BANNER_COUNT +
  UI_BANNER_GAP * (UI_BANNER_COUNT - 1); // 214px

export type BannerId = 'victory' | 'defeat' | 'draw' | 'epoch_complete';

export interface GameUiBannerDef {
  id: BannerId;
  index: number;
  name: string;
  shortLabel: string;
  accentHex: string;
  width: number;
  height: number;
  sheetX: number;
  sheetY: number;
  innerBox: { x: number; y: number; w: number; h: number };
  details: string;
  drawFn: () => HTMLCanvasElement;
}

export interface BannerSwatch {
  name: string;
  hex: string;
  role: string;
}

/* ============================================================================
 *  PALETTE (15 flat asset colors + #000000 black sheet bg = 16 colors max)
 * ============================================================================ */

export const BANNER_PAL = {
  outline: hex('#1B1830'),     // 1. Dark navy perimeter & crack outline
  purpleDeep: hex('#181C22'),  // 2. Deep iron fold pocket / crack recess
  purpleDark: hex('#262B34'),  // 3. Defeat dark iron ribbon fill
  purpleMid: hex('#38404D'),   // 4. Draw lower bevel / Defeat steel trim
  grayMid: hex('#565D6D'),     // 5. Draw neutral slate ribbon fill
  grayLight: hex('#8890A4'),   // 6. Draw highlight bevel & trim
  redMuted: hex('#AC3E4B'),    // 7. Defeat muted crimson trim & tail stripe
  redDark: hex('#6E232E'),     // 8. Defeat muted crimson shadow / torn fold
  goldBright: hex('#FFE588'),  // 9. Bright gold bevel / sun & star core
  gold: hex('#F5C451'),        // 10. Warm gold ribbon & emblem base
  goldDark: hex('#B87E22'),    // 11. Warm gold shadow fold & rim
  peach: hex('#EFE0C0'),       // 12. Warm parchment Victory body & Epoch piping
  peachDark: hex('#C09A66'),   // 13. Warm parchment-bronze lower fold & shadow
  laurelLight: hex('#7EE882'), // 14. Victory laurel leaf highlight
  laurelDark: hex('#3A9A56'),  // 15. Victory laurel leaf shadow
  sheetBlack: hex('#000000'),  // 16. Solid pure black sheet background ONLY
} as const;

export const BANNER_SWATCHES: BannerSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Ribbon & emblem outline' },
  { name: 'Deep Iron Fold', hex: '#181C22', role: 'Tucked ribbon pocket' },
  { name: 'Dark Iron', hex: '#262B34', role: 'Defeat ribbon body' },
  { name: 'Forged Steel', hex: '#38404D', role: 'Defeat inner rim & Draw shade' },
  { name: 'Draw Slate', hex: '#565D6D', role: 'Draw main ribbon fill' },
  { name: 'Steel Highlight', hex: '#8890A4', role: 'Draw top bevel trim' },
  { name: 'Muted Crimson', hex: '#AC3E4B', role: 'Defeat muted crimson trim' },
  { name: 'Crimson Shade', hex: '#6E232E', role: 'Defeat torn tail shade' },
  { name: 'Sunlit Gold', hex: '#FFE588', role: 'Gold rim / sun & star core' },
  { name: 'Warm Gold', hex: '#F5C451', role: 'Victory rim / Epoch fill' },
  { name: 'Gold Shadow', hex: '#B87E22', role: 'Gold fold & lower shade' },
  { name: 'Warm Parchment', hex: '#EFE0C0', role: 'Victory main parchment body' },
  { name: 'Bronze Parchment', hex: '#C09A66', role: 'Victory fold shadow' },
  { name: 'Laurel Bright', hex: '#7EE882', role: 'Victory laurel highlight' },
  { name: 'Laurel Shade', hex: '#3A9A56', role: 'Victory laurel leaf base' },
];

/* ============================================================================
 *  PIXEL OUTLINE & COMPOSITING HELPERS
 * ============================================================================ */

function isOpaque(g: PixelGrid, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return false;
  return g.data[(y * g.w + x) * 4 + 3] > 0;
}

function getPixel(g: PixelGrid, x: number, y: number): ColorRGBA {
  const i = (y * g.w + x) * 4;
  return [g.data[i], g.data[i + 1], g.data[i + 2], g.data[i + 3]];
}

/** Stamps `src` onto `dst` with an outer 4-neighbor `#1B1830` outline behind it. */
function compositeWithOutline(dst: PixelGrid, src: PixelGrid, outlineCol: ColorRGBA): void {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      if (isOpaque(src, x, y)) continue;
      if (
        isOpaque(src, x - 1, y) ||
        isOpaque(src, x + 1, y) ||
        isOpaque(src, x, y - 1) ||
        isOpaque(src, x, y + 1)
      ) {
        dst.set(x, y, outlineCol);
      }
    }
  }
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      if (isOpaque(src, x, y)) {
        dst.set(x, y, getPixel(src, x, y));
      }
    }
  }
}

/** Deterministic swallowtail ribbon tail painter. */
interface RibbonTailStyle {
  topEdge: ColorRGBA;
  upper: ColorRGBA;
  center: ColorRGBA;
  lower: ColorRGBA;
  foldShadow: ColorRGBA;
}

function drawCleanTail(
  layer: PixelGrid,
  side: 'left' | 'right',
  style: RibbonTailStyle
): void {
  // Tail sits lower than main body: y = 12 .. 34 (23px tall)
  // Left tail spans x = 3 .. 30, notch cuts inward from x = 3..10 around y = 23
  // Right tail mirrors across x = 159 - x (spans x = 129 .. 156)
  for (let y = 12; y <= 34; y++) {
    const dyCenter = Math.abs(y - 23);
    // Swallowtail V-cutout depth: at y=23 notch reaches xOffset=8 (x=11), at y=12/34 xOffset=0 (x=3)
    const notchInset = Math.max(0, Math.round(8 - (dyCenter / 11) * 8));
    const startX = 3 + notchInset;
    const endX = 30;

    let col: ColorRGBA;
    if (y === 12) col = style.topEdge;
    else if (y <= 15) col = style.upper;
    else if (y <= 29) col = style.center;
    else if (y <= 32) col = style.lower;
    else col = style.foldShadow;

    for (let lx = startX; lx <= endX; lx++) {
      const px = side === 'left' ? lx : UI_BANNER_W - 1 - lx;
      // Darken inside fold shadow near junction x = 25..30
      const isTuck = lx >= 24 && y <= 31;
      const paintCol = isTuck ? style.foldShadow : col;
      layer.set(px, y, paintCol);
    }
  }

  // Under-ribbon diagonal fold pocket connecting front bottom corner (x=23, y=31) into tail (x=29, y=34)
  for (let i = 0; i < 6; i++) {
    const fx = 23 + i;
    const fyBot = 31 + Math.floor(i * 0.65);
    for (let y = 29; y <= fyBot; y++) {
      const px = side === 'left' ? fx : UI_BANNER_W - 1 - fx;
      layer.set(px, y, BANNER_PAL.purpleDeep);
    }
  }
}

/** Paints the clean raised center ribbon body (x = 22 .. 137, y = 6 .. 31). */
interface MainBodyStyle {
  topBevel: ColorRGBA;
  upperTrim: ColorRGBA;
  innerPipe: ColorRGBA;
  fill: ColorRGBA;
  lowerTrim: ColorRGBA;
  bottomBevel: ColorRGBA;
  endCapShade: ColorRGBA;
}

function drawMainRibbonBody(layer: PixelGrid, style: MainBodyStyle): void {
  const x0 = 22;
  const x1 = 137;
  const y0 = 6;
  const y1 = 31;

  for (let y = y0; y <= y1; y++) {
    // Subtle 1px chamfered corners at top/bottom outer edges
    const edgeInset = y === y0 || y === y1 ? 1 : 0;
    let col: ColorRGBA;
    if (y === y0) col = style.topBevel;
    else if (y <= y0 + 2) col = style.upperTrim;
    else if (y === y0 + 3) col = style.innerPipe;
    else if (y <= y1 - 4) col = style.fill;
    else if (y === y1 - 3) col = style.innerPipe;
    else if (y <= y1 - 1) col = style.lowerTrim;
    else col = style.bottomBevel;

    for (let x = x0 + edgeInset; x <= x1 - edgeInset; x++) {
      // 2px crisp fold pillar shade at far left & right ends (x=22..23, 136..137)
      const isShoulderCap =
        (x <= x0 + 2 || x >= x1 - 2) && y > y0 + 1 && y < y1 - 1;
      layer.set(x, y, isShoulderCap ? style.endCapShade : col);
    }
  }
}

/* ============================================================================
 *  1. VICTORY BANNER (Warm gold & peach ribbon with small laurel leaves)
 * ============================================================================ */

function drawLaurelSprig(layer: PixelGrid, cx: number, cy: number, side: 'left' | 'right'): void {
  const P = BANNER_PAL;
  const dir = side === 'left' ? -1 : 1;

  // Curved vertical-diagonal stem
  const stemPts: Array<[number, number]> = [
    [0, 7],
    [0, 6],
    [-1, 5],
    [-1, 4],
    [-2, 3],
    [-2, 2],
    [-2, 1],
    [-2, 0],
    [-1, -1],
    [-1, -2],
    [0, -3],
    [1, -4],
  ];
  for (const [dx, dy] of stemPts) {
    layer.set(cx + dx * dir, cy + dy, P.goldDark);
  }

  // Helper to stamp a 4x3 angled pixel laurel leaf
  const stampLeaf = (ox: number, oy: number, tilt: 'up' | 'out') => {
    const px = cx + ox * dir;
    const py = cy + oy;
    if (tilt === 'out') {
      layer.rect(px - (dir < 0 ? 3 : 0), py, 4, 2, P.laurelDark);
      layer.rect(px - (dir < 0 ? 2 : -1), py - 1, 3, 2, P.laurelLight);
      layer.set(px + 2 * dir, py, P.laurelLight);
    } else {
      layer.rect(px - 1, py - 2, 3, 3, P.laurelDark);
      layer.set(px, py - 3, P.laurelLight);
      layer.set(px + dir, py - 2, P.laurelLight);
      layer.set(px, py - 1, P.laurelLight);
    }
  };

  // Lower pair + mid pair + upper pair + crown leaf
  stampLeaf(1, 4, 'out');
  stampLeaf(-1, 5, 'up');
  stampLeaf(0, 1, 'out');
  stampLeaf(-3, 1, 'up');
  stampLeaf(0, -3, 'out');
  stampLeaf(-2, -3, 'up');
  stampLeaf(1, -6, 'up');
}

function buildVictoryBanner(): PixelGrid {
  const P = BANNER_PAL;
  const g = new PixelGrid(UI_BANNER_W, UI_BANNER_H);

  // Layer 1: Rear swallowtail tails
  const tails = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  const tailStyle: RibbonTailStyle = {
    topEdge: P.goldBright,
    upper: P.gold,
    center: P.peach,
    lower: P.goldDark,
    foldShadow: P.peachDark,
  };
  drawCleanTail(tails, 'left', tailStyle);
  drawCleanTail(tails, 'right', tailStyle);
  compositeWithOutline(g, tails, P.outline);

  // Layer 2: Raised main body (warm peach center + warm gold borders)
  const body = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawMainRibbonBody(body, {
    topBevel: P.goldBright,
    upperTrim: P.gold,
    innerPipe: P.goldDark,
    fill: P.peach,
    lowerTrim: P.gold,
    bottomBevel: P.goldDark,
    endCapShade: P.peachDark,
  });
  // Crisp gold inner corner pips on main banner
  for (const px of [26, 133]) {
    for (const py of [11, 26]) {
      body.set(px, py, P.goldBright);
    }
  }
  compositeWithOutline(g, body, P.outline);

  // Layer 3: Small pixel laurel leaves at both ends
  const laurels = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawLaurelSprig(laurels, 20, 19, 'left');
  drawLaurelSprig(laurels, 139, 19, 'right');
  compositeWithOutline(g, laurels, P.outline);

  return g;
}

/* ============================================================================
 *  2. DEFEAT BANNER (Dark purple & muted red ribbon, torn right end, cracked)
 * ============================================================================ */

function buildDefeatBanner(): PixelGrid {
  const P = BANNER_PAL;
  const g = new PixelGrid(UI_BANNER_W, UI_BANNER_H);

  // Layer 1: Left weathered swallowtail + Right torn shredded tail
  const tails = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  const leftTailStyle: RibbonTailStyle = {
    topEdge: P.redMuted,
    upper: P.redMuted,
    center: P.purpleDark,
    lower: P.redDark,
    foldShadow: P.purpleDeep,
  };
  drawCleanTail(tails, 'left', leftTailStyle);
  // Subtle small nick in left upper tail corner
  tails.rect(4, 15, 2, 2, [0, 0, 0, 0]);

  // Right torn tail (x = 129 .. 157, ragged asymmetric torn lengths per row)
  const tornRightEndByRow: Record<number, number> = {
    12: 152,
    13: 155,
    14: 157,
    15: 154,
    16: 149,
    17: 146,
    18: 151,
    19: 153,
    20: 148,
    21: 142,
    22: 145,
    23: 149,
    24: 144,
    25: 139,
    26: 144,
    27: 150,
    28: 154,
    29: 156,
    30: 151,
    31: 147,
    32: 150,
    33: 153,
    34: 148,
  };
  for (let y = 12; y <= 34; y++) {
    const maxX = tornRightEndByRow[y] ?? 148;
    let col: ColorRGBA;
    if (y <= 14) col = P.redMuted;
    else if (y <= 29) col = P.purpleDark;
    else if (y <= 32) col = P.redDark;
    else col = P.purpleDeep;

    for (let x = 129; x <= maxX; x++) {
      const isTuck = x <= 135 && y <= 31;
      tails.set(x, y, isTuck ? P.purpleDeep : col);
    }
  }
  // Under-ribbon right fold shadow
  for (let i = 0; i < 6; i++) {
    const fx = UI_BANNER_W - 1 - (23 + i);
    const fyBot = 31 + Math.floor(i * 0.65);
    for (let y = 29; y <= fyBot; y++) {
      tails.set(fx, y, P.purpleDeep);
    }
  }
  // Tiny detached frayed ribbon shred near torn right tip
  tails.rect(155, 22, 2, 2, P.redDark);
  tails.rect(152, 25, 2, 1, P.purpleDark);

  compositeWithOutline(g, tails, P.outline);

  // Layer 2: Raised main body (dark purple fill + muted red border bands) with torn right edge
  const body = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawMainRibbonBody(body, {
    topBevel: P.redMuted,
    upperTrim: P.redDark,
    innerPipe: P.purpleMid,
    fill: P.purpleDark,
    lowerTrim: P.redDark,
    bottomBevel: P.redMuted,
    endCapShade: P.purpleDeep,
  });

  // Tear jagged bites into the right shoulder of the main body (x = 132..137)
  const rightMainCut: Array<[number, number, number]> = [
    [136, 6, 3],
    [135, 9, 2],
    [134, 15, 4],
    [135, 19, 3],
    [133, 25, 5],
    [136, 30, 2],
  ];
  for (const [cx, cy, cw] of rightMainCut) {
    body.rect(cx, cy, cw, 2, [0, 0, 0, 0]);
  }
  // Small chip notches on top/bottom edges for cracked wear
  body.rect(42, 6, 3, 2, [0, 0, 0, 0]);
  body.rect(43, 8, 2, 1, [0, 0, 0, 0]);
  body.rect(114, 30, 3, 2, [0, 0, 0, 0]);
  body.rect(115, 29, 2, 1, [0, 0, 0, 0]);

  compositeWithOutline(g, body, P.outline);

  // Layer 3: Crisp pixel cracks etched across left-shoulder & right-end faces
  const leftCrack: Array<[number, number]> = [
    [43, 9],
    [44, 10],
    [44, 11],
    [43, 12],
    [42, 13],
    [42, 14],
    [43, 15],
    [45, 13],
    [46, 14],
  ];
  for (const [x, y] of leftCrack) {
    g.set(x, y, P.outline);
    g.set(x + 1, y, P.purpleMid);
  }

  const rightCrack: Array<[number, number]> = [
    [115, 28],
    [114, 27],
    [114, 26],
    [115, 25],
    [116, 24],
    [116, 23],
    [115, 22],
    [113, 25],
    [112, 24],
    // Secondary hairline crack near torn right shoulder
    [131, 14],
    [130, 15],
    [129, 16],
    [129, 17],
    [128, 18],
    [129, 19],
  ];
  for (const [x, y] of rightCrack) {
    g.set(x, y, P.outline);
    g.set(x - 1, y, P.redDark);
  }

  return g;
}

/* ============================================================================
 *  3. DRAW BANNER (Neutral gray-purple ribbon, symmetric tails)
 * ============================================================================ */

function buildDrawBanner(): PixelGrid {
  const P = BANNER_PAL;
  const g = new PixelGrid(UI_BANNER_W, UI_BANNER_H);

  // Layer 1: Symmetric gray-purple swallowtail tails
  const tails = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  const tailStyle: RibbonTailStyle = {
    topEdge: P.grayLight,
    upper: P.grayMid,
    center: P.grayMid,
    lower: P.purpleMid,
    foldShadow: P.purpleDeep,
  };
  drawCleanTail(tails, 'left', tailStyle);
  drawCleanTail(tails, 'right', tailStyle);
  compositeWithOutline(g, tails, P.outline);

  // Layer 2: Clean neutral gray-purple main ribbon body
  const body = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawMainRibbonBody(body, {
    topBevel: P.grayLight,
    upperTrim: P.grayMid,
    innerPipe: P.purpleMid,
    fill: P.grayMid,
    lowerTrim: P.purpleMid,
    bottomBevel: P.purpleDark,
    endCapShade: P.purpleMid,
  });

  // Subtle balanced side-bar accents on left & right shoulders (neutral slate-lilac)
  for (const x of [26, 133]) {
    body.rect(x, 12, 1, 14, P.grayLight);
  }

  compositeWithOutline(g, body, P.outline);
  return g;
}

/* ============================================================================
 *  4. EPOCH COMPLETE BANNER (Gold ribbon + small star & tiny sun at each end)
 * ============================================================================ */

/** Stamps a tiny 9×9 pixel sun (disc + rays) into `layer` centered at (cx, cy). */
function drawTinySun(layer: PixelGrid, cx: number, cy: number): void {
  const P = BANNER_PAL;
  // Center warm disc (5×5 rounded)
  layer.rect(cx - 2, cy - 1, 5, 3, P.gold);
  layer.rect(cx - 1, cy - 2, 3, 5, P.gold);
  layer.rect(cx - 1, cy - 1, 3, 3, P.goldBright);

  // Cardinal & diagonal rays
  const rays: Array<[number, number]> = [
    [0, -4],
    [0, -3],
    [0, 3],
    [0, 4],
    [-4, 0],
    [-3, 0],
    [3, 0],
    [4, 0],
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ];
  for (const [dx, dy] of rays) {
    layer.set(cx + dx, cy + dy, P.goldBright);
  }
}

/** Stamps a small crisp 7×7 4-point pixel star into `layer` centered at (cx, cy). */
function drawSmallStar(layer: PixelGrid, cx: number, cy: number): void {
  const P = BANNER_PAL;
  // Core 3×3
  layer.rect(cx - 1, cy - 1, 3, 3, P.gold);
  layer.set(cx, cy, P.goldBright);
  // Crisp star spikes
  layer.set(cx, cy - 2, P.goldBright);
  layer.set(cx, cy - 3, P.goldBright);
  layer.set(cx, cy + 2, P.gold);
  layer.set(cx, cy + 3, P.goldDark);
  layer.set(cx - 2, cy, P.goldBright);
  layer.set(cx - 3, cy, P.goldBright);
  layer.set(cx + 2, cy, P.gold);
  layer.set(cx + 3, cy, P.goldDark);
}

function buildEpochCompleteBanner(): PixelGrid {
  const P = BANNER_PAL;
  const g = new PixelGrid(UI_BANNER_W, UI_BANNER_H);

  // Layer 1: Radiant gold swallowtail tails
  const tails = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  const tailStyle: RibbonTailStyle = {
    topEdge: P.goldBright,
    upper: P.gold,
    center: P.gold,
    lower: P.goldDark,
    foldShadow: P.peachDark,
  };
  drawCleanTail(tails, 'left', tailStyle);
  drawCleanTail(tails, 'right', tailStyle);
  compositeWithOutline(g, tails, P.outline);

  // Layer 2: Rich gold main ribbon body with peach inner piping
  const body = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawMainRibbonBody(body, {
    topBevel: P.goldBright,
    upperTrim: P.gold,
    innerPipe: P.peach,
    fill: P.gold,
    lowerTrim: P.goldDark,
    bottomBevel: P.peachDark,
    endCapShade: P.goldDark,
  });
  compositeWithOutline(g, body, P.outline);

  // Layer 3: Tiny sun (upper end shoulder) + small star (outer-lower tail corner) at EACH end
  const celestial = new PixelGrid(UI_BANNER_W, UI_BANNER_H);
  drawTinySun(celestial, 21, 14);
  drawSmallStar(celestial, 14, 27);

  drawTinySun(celestial, UI_BANNER_W - 1 - 21, 14);
  drawSmallStar(celestial, UI_BANNER_W - 1 - 14, 27);
  compositeWithOutline(g, celestial, P.outline);

  return g;
}

/* ============================================================================
 *  REGISTRY, CACHING & VERTICAL STACKED SHEET BUILDER
 * ============================================================================ */

const bannerCache = new Map<BannerId, HTMLCanvasElement>();

export function buildBannerGrid(id: BannerId): PixelGrid {
  return id === 'victory'
    ? buildVictoryBanner()
    : id === 'defeat'
      ? buildDefeatBanner()
      : id === 'draw'
        ? buildDrawBanner()
        : buildEpochCompleteBanner();
}

function renderBanner(id: BannerId): HTMLCanvasElement {
  const hit = bannerCache.get(id);
  if (hit) return hit;

  const pg = buildBannerGrid(id);
  const canvas = pg.toCanvas();
  bannerCache.set(id, canvas);
  return canvas;
}

const yPos = (row: number) => UI_BANNER_MARGIN + row * (UI_BANNER_H + UI_BANNER_GAP);

export const GAME_UI_BANNERS: GameUiBannerDef[] = [
  {
    id: 'victory',
    index: 1,
    name: 'Victory Banner',
    shortLabel: 'Victory',
    accentHex: '#F5C451',
    width: UI_BANNER_W,
    height: UI_BANNER_H,
    sheetX: UI_BANNER_MARGIN,
    sheetY: yPos(0),
    innerBox: { x: 29, y: 10, w: 102, h: 18 },
    details:
      'Warm parchment center ribbon framed by bright gold borders, swallowtail ends, and mirrored green pixel laurel leaf sprigs tucked at both ends.',
    drawFn: () => renderBanner('victory'),
  },
  {
    id: 'defeat',
    index: 2,
    name: 'Defeat Banner',
    shortLabel: 'Defeat',
    accentHex: '#AC3E4B',
    width: UI_BANNER_W,
    height: UI_BANNER_H,
    sheetX: UI_BANNER_MARGIN,
    sheetY: yPos(1),
    innerBox: { x: 29, y: 10, w: 100, h: 18 },
    details:
      'Dark iron ribbon with muted crimson edge trim, a ragged torn right end with frayed pixel shreds, and crisp cracks etched across the borders.',
    drawFn: () => renderBanner('defeat'),
  },
  {
    id: 'draw',
    index: 3,
    name: 'Draw Banner',
    shortLabel: 'Draw',
    accentHex: '#8890A4',
    width: UI_BANNER_W,
    height: UI_BANNER_H,
    sheetX: UI_BANNER_MARGIN,
    sheetY: yPos(2),
    innerBox: { x: 29, y: 10, w: 102, h: 18 },
    details:
      'Balanced neutral gray-purple ribbon with crisp lilac top bevel, slate-purple fold shadows, and symmetric swallowtail ends.',
    drawFn: () => renderBanner('draw'),
  },
  {
    id: 'epoch_complete',
    index: 4,
    name: 'Epoch Complete Banner',
    shortLabel: 'Epoch Complete',
    accentHex: '#FFE588',
    width: UI_BANNER_W,
    height: UI_BANNER_H,
    sheetX: UI_BANNER_MARGIN,
    sheetY: yPos(3),
    innerBox: { x: 29, y: 10, w: 102, h: 18 },
    details:
      'Radiant gold ribbon with warm peach inner piping, symmetric swallowtails, and both a tiny sunlit disc and a small 4-point pixel star at each end.',
    drawFn: () => renderBanner('epoch_complete'),
  },
];

const bannerSheetCache = new Map<string, HTMLCanvasElement>();

export function makeGameUiBannersSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const hit = bannerSheetCache.get(bgMode);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_BANNER_SHEET_W, UI_BANNER_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(BANNER_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const b of GAME_UI_BANNERS) {
    const src = b.drawFn();
    const sctx = src.getContext('2d');
    if (!sctx) continue;
    const img = sctx.getImageData(0, 0, b.width, b.height);
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        const si = (y * b.width + x) * 4;
        if (img.data[si + 3] > 0) {
          sheet.set(b.sheetX + x, b.sheetY + y, [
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
  bannerSheetCache.set(bgMode, canvas);
  return canvas;
}

export function buildGameUiBannersMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_wide_banners',
      layout: 'vertical_stack_4',
      sheetWidth: UI_BANNER_SHEET_W,
      sheetHeight: UI_BANNER_SHEET_H,
      margin: UI_BANNER_MARGIN,
      gapY: UI_BANNER_GAP,
      bannerWidth: UI_BANNER_W,
      bannerHeight: UI_BANNER_H,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    banners: GAME_UI_BANNERS.map((b) => ({
      index: b.index,
      id: b.id,
      name: b.name,
      x: b.sheetX,
      y: b.sheetY,
      width: b.width,
      height: b.height,
      safeTextRegion: b.innerBox,
    })),
  };
}
