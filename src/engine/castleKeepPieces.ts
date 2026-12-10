/**
 * Procedural Pixel Art Environment Pieces Engine (2.5D Grand Castle Keep · 4×3 Sheet)
 *
 * True 2.5D 3/4 top-down castle architecture built to wrap the NW, Left, and SW perimeter
 * of the 7×9 landscape pointy-top hex board (48×48 tiles) WITHOUT covering any playable hexes:
 *
 * - 12 pieces spaced apart on pure black (#000000) in a 4×3 grid (64×64 cells, 296×216 native)
 * - Row 1 (01–04): NW Corner Tower, SW Corner Tower, East-Facing Gatehouse, Straight Wall
 * - Row 2 (05–08): Vertical Left-Flank Wall, Round Turret, Rampart Edge, Two Royal Blue Banners
 * - Row 3 (09–12): Dedicated Ground-Only Hex-Gap Connectors (just ground, sculpted to exact
 *   48×48 pointy-top hex contours so gaps between hexes & walls seal with zero hex coverage!)
 */

import {
  ENV_SHEET_GAP,
  ENV_SHEET_MARGIN,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
} from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export interface KeepJointOpenings {
  top?: boolean;
  bottom?: boolean;
  left?: boolean;
  right?: boolean;
}

export const KEEP_PIECE_SIZE = 64;
export const KEEP_COLS = 4;
export const KEEP_ROWS = 3;

export const KEEP_SHEET_W =
  ENV_SHEET_MARGIN * 2 + KEEP_PIECE_SIZE * KEEP_COLS + ENV_SHEET_GAP * (KEEP_COLS - 1); // 296px
export const KEEP_SHEET_H =
  ENV_SHEET_MARGIN * 2 + KEEP_PIECE_SIZE * KEEP_ROWS + ENV_SHEET_GAP * (KEEP_ROWS - 1); // 216px

export const GATEHOUSE_FRAMES = 8;
export const GATEHOUSE_SHEET_W = KEEP_PIECE_SIZE * GATEHOUSE_FRAMES; // 512px
export const GATEHOUSE_SHEET_H = KEEP_PIECE_SIZE; // 64px

export type GatehouseAnimMode = 'closed' | 'opening' | 'open' | 'closing';

// Shared horizontal-wall elevation inside 64x64 cells (used by NW/SW towers, straight wall, turret, rampart)
const H_TOP_Y = 18;    // Top of 2.5D walkway deck
const H_BROW_Y = 29;   // Front parapet brow
const H_WALL_Y = 34;   // Front masonry face top
const H_BASE_Y = 53;   // Ground plinth baseline (never protrudes over hexes)

// Shared vertical-wall band inside 64x64 cells (used by NW/SW towers, vertical wall, gatehouse)
const V_OUTER_X = 9;   // Left outer parapet edge
const V_WALK_X = 15;   // Left edge of 2.5D top walkway
const V_CREST_X = 27;  // Board-facing parapet crest
const V_FACE_X = 33;   // East-facing sloped masonry face start
const V_EDGE_X = 46;   // Base masonry right edge (touches x = 68 hex boundary cleanly)

// Exact 48x48 pointy-top hex radius matching environmentTiles.ts (OUTER_HALF_W=19.3, OUTER_HALF_H=22.3)
const HEX_HALF_W = 19.3;
const HEX_HALF_H = 22.3;

// Exact 15-color 2.5D Castle Keep Wall palette (+ #000000 sheet background = 16 max)
export const KEEP_PAL = {
  outline: hex('#1B1830'),      // 1. Crisp dark navy pixel-art outline (NEVER pure black)
  stoneRecess: hex('#433D33'),  // 2. Corbel overhangs, deep arches & arrow embrasures
  stoneShadow: hex('#5E5648'),  // 3. Sandstone shadow, battered plinths & shaded masonry
  stoneMid: hex('#8A7F6A'),     // 4. Primary warm sandstone gray stone
  stoneLight: hex('#A69B84'),   // 5. 2.5D top stone walkways, roof decks & NW highlights
  mossDark: hex('#3D3F2F'),     // 6. Dark olive-moss rim blending into Castle Grounds
  mossMid: hex('#464935'),      // 7. Primary olive-moss hex-wrapping ground turf
  woodDark: hex('#4A321F'),     // 8. Wood gate planks & deep timber shade
  woodMid: hex('#6B4A2E'),      // 9. Warm brown wooden double gate & banner poles
  goldMid: hex('#E0B050'),      // 10. Gold arch trim, belt bands, hinges & finials
  goldHi: hex('#FFD95A'),       // 11. Bright gold speculars & torch flame core
  blueDark: hex('#273F73'),     // 12. Royal blue banner & spire shadow fold
  blueMid: hex('#3A5BA0'),      // 13. Primary royal blue banners & spire
  blueLight: hex('#567AC4'),    // 14. Royal blue top-left highlight edge
  torchFlame: hex('#F08A24'),   // 15. Warm orange torch flame glow
  sheetBlack: hex('#000000'),   // 16. Pure black background between pieces ONLY
} as const;

export const KEEP_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Crisp outer pixel-art outline' },
  { name: 'Deep Stone Recess', hex: '#433D33', role: 'Corbel overhangs, gate arch & arrow slits' },
  { name: 'Sandstone Shadow', hex: '#5E5648', role: '2.5D wall shadows & battered stone plinths' },
  { name: 'Warm Sandstone', hex: '#8A7F6A', role: 'Primary castle keep stone & courtyard slabs' },
  { name: 'Sandstone Light', hex: '#A69B84', role: '2.5D top walkways, roof decks & NW bevels' },
  { name: 'Olive Moss Dark', hex: '#3D3F2F', role: 'Ground seam blending into Castle Grounds' },
  { name: 'Olive Moss Mid', hex: '#464935', role: 'Hex-gap ground turf matching Castle Grounds' },
  { name: 'Dark Wood Seam', hex: '#4A321F', role: 'Gate plank grooves & wood shade' },
  { name: 'Warm Wood', hex: '#6B4A2E', role: 'Closed double gate & banner poles' },
  { name: 'Keep Gold', hex: '#E0B050', role: 'Gate trim, belt bands & banner finials' },
  { name: 'Bright Gold / Flame', hex: '#FFD95A', role: 'Gold speculars & torch flame core' },
  { name: 'Royal Blue Shadow', hex: '#273F73', role: 'Banner cloth & turret spire shadow' },
  { name: 'Royal Blue', hex: '#3A5BA0', role: 'Banners, pennants & turret roof' },
  { name: 'Royal Blue Light', hex: '#567AC4', role: 'Banner & roof top-left catchlight' },
  { name: 'Torch Ember', hex: '#F08A24', role: 'Gatehouse torch flame glow' },
];

function insideHexAt(x: number, y: number, hcx: number, hcy: number, margin = 0): boolean {
  const hw = HEX_HALF_W + margin;
  const hh = HEX_HALF_H + margin;
  const dx = Math.abs(x - hcx);
  const dy = Math.abs(y - hcy);
  return Math.max(dx / hw, dx / (2 * hw) + dy / hh) <= 1.0;
}

function drawStoneCourses(
  g: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  courseH = 5,
  lineCol: ColorRGBA = KEEP_PAL.stoneShadow
): void {
  let rowIdx = 0;
  for (let y = y0; y <= y1; y += courseH) {
    for (let x = x0; x <= x1; x++) {
      g.set(x, y, lineCol);
    }
    const offset = (rowIdx % 2) * 5;
    for (let x = x0 + 3 + offset; x < x1 - 1; x += 10) {
      for (let yy = y + 1; yy < Math.min(y1 + 1, y + courseH); yy++) {
        g.set(x, yy, lineCol);
      }
    }
    rowIdx++;
  }
}

/** 2.5D raised merlon block with bright top horizontal plane, medium front face & shaded depth edge */
function drawMerlon25D(g: PixelGrid, x: number, y: number, w: number, h: number): void {
  g.rect(x, y, w, 2, KEEP_PAL.stoneLight);
  g.rect(x, y + 2, w, Math.max(1, h - 2), KEEP_PAL.stoneMid);
  g.rect(x + w - 2, y + 1, 2, Math.max(1, h - 1), KEEP_PAL.stoneShadow);
}

/** Clean horizontal battered stone plinth + soft outline-free olive-moss ground trim (stops at H_BASE_Y) */
function drawHorizontalMossApron(
  g: PixelGrid,
  x0: number,
  x1: number,
  y = H_BASE_Y,
  openLeft = false,
  openRight = false
): void {
  g.rect(x0, y - 3, x1 - x0 + 1, 2, KEEP_PAL.stoneShadow);
  g.rect(x0, y - 1, x1 - x0 + 1, 1, KEEP_PAL.mossDark);
  const mx0 = openLeft ? x0 : x0 + 1;
  const mx1 = openRight ? x1 : x1 - 1;
  g.rect(mx0, y, Math.max(1, mx1 - mx0 + 1), 1, KEEP_PAL.mossMid);
  g.rect(mx0 + 1, y + 1, Math.max(1, mx1 - mx0 - 1), 1, KEEP_PAL.mossDark);
}

/** Draws the shared 2.5D Horizontal Wall segment across [x0..x1] at standard H_TOP_Y..H_BASE_Y */
function drawHorizontalWallBand(
  g: PixelGrid,
  x0: number,
  x1: number,
  options: {
    merlons?: boolean;
    crestStud?: boolean;
    openLeft?: boolean;
    openRight?: boolean;
    merlonStepStart?: number;
  } = {}
): void {
  const {
    merlons = true,
    crestStud = false,
    openLeft = false,
    openRight = false,
    merlonStepStart,
  } = options;
  const w = x1 - x0 + 1;

  // Rear parapet wall shadow & wide 2.5D flagged top walkway (y = 18..29)
  g.rect(x0, H_TOP_Y - 1, w, 3, KEEP_PAL.stoneShadow);
  g.rect(x0, H_TOP_Y + 2, w, H_BROW_Y - H_TOP_Y - 1, KEEP_PAL.stoneLight);
  for (let x = x0 + 4; x <= x1 - 3; x += 8) {
    g.rect(x, H_TOP_Y + 3, 1, 5, KEEP_PAL.stoneMid);
  }

  const firstMerlon = merlonStepStart ?? x0 + 2;
  const maxMerlonRight = openRight ? x1 : x1 - 1;
  if (merlons) {
    for (let mx = firstMerlon; mx + 6 <= maxMerlonRight; mx += 14) {
      drawMerlon25D(g, mx, H_TOP_Y - 5, 7, 5);
      g.rect(mx + 1, H_TOP_Y, 6, 2, KEEP_PAL.stoneMid);
    }
  }

  // Front parapet brow + overhanging corbels (y = 29..34)
  g.rect(x0, H_BROW_Y, w, 3, KEEP_PAL.stoneLight);
  g.rect(x0, H_BROW_Y + 3, w, 2, KEEP_PAL.stoneRecess);
  if (merlons) {
    for (let mx = firstMerlon; mx + 7 <= maxMerlonRight; mx += 14) {
      drawMerlon25D(g, mx, H_BROW_Y - 4, 8, 5);
    }
  }
  for (let cx = x0 + 2; cx <= x1 - 2; cx += 5) {
    g.rect(cx, H_WALL_Y, 3, 2, KEEP_PAL.stoneShadow);
  }

  // Front 2.5D vertical masonry wall (y = 34..49)
  g.rect(x0, H_WALL_Y + 2, w, H_BASE_Y - H_WALL_Y - 4, KEEP_PAL.stoneMid);
  drawStoneCourses(g, x0, H_WALL_Y + 5, x1, H_BASE_Y - 4, 5);
  if (w > 24) {
    if (!openLeft) {
      g.rect(x0, H_WALL_Y + 2, 2, H_BASE_Y - H_WALL_Y - 4, KEEP_PAL.stoneLight);
    }
    if (!openRight) {
      g.rect(x1 - 2, H_WALL_Y + 2, 3, H_BASE_Y - H_WALL_Y - 4, KEEP_PAL.stoneShadow);
    }
  }

  if (crestStud) {
    const cx = Math.floor((x0 + x1) / 2) - 2;
    g.rect(cx, H_WALL_Y + 7, 4, 5, KEEP_PAL.goldMid);
    g.rect(cx, H_WALL_Y + 7, 2, 2, KEEP_PAL.goldHi);
    for (const sx of [cx - 14, cx + 16]) {
      if (sx > x0 + 3 && sx < x1 - 4) {
        g.rect(sx, H_WALL_Y + 7, 2, 7, KEEP_PAL.stoneRecess);
      }
    }
  }

  drawHorizontalMossApron(g, x0, x1, H_BASE_Y, openLeft, openRight);
}

/**
 * Draws the shared 2.5D Vertical Left-Flank Wall band across [y0..y1] facing EAST onto the board.
 * Cleanly terminates at V_EDGE_X=46 with flush olive-moss edge so it meets col=0 hexes without covering them.
 */
function drawVerticalWallBand(
  g: PixelGrid,
  y0: number,
  y1: number,
  options: { archNiche?: boolean; maxMerlonBottom?: number } = {}
): void {
  const { archNiche = true, maxMerlonBottom = y1 - 2 } = options;
  const h = y1 - y0 + 1;

  // Left outer parapet edge & shadowed west drop
  g.rect(V_OUTER_X, y0, 3, h, KEEP_PAL.stoneShadow);
  g.rect(V_OUTER_X + 3, y0, 3, h, KEEP_PAL.stoneMid);
  for (let my = y0 + 3; my + 7 <= maxMerlonBottom; my += 15) {
    drawMerlon25D(g, V_OUTER_X + 1, my, 5, 7);
  }

  // Wide 2.5D elevated stone walkway deck (x = 15..26)
  g.rect(V_WALK_X, y0, V_CREST_X - V_WALK_X, h, KEEP_PAL.stoneLight);
  for (let y = y0 + 5; y <= y1 - 3; y += 7) {
    g.rect(V_WALK_X, y, V_CREST_X - V_WALK_X - 1, 1, KEEP_PAL.stoneMid);
  }
  g.rect(V_WALK_X, y0, 2, h, KEEP_PAL.stoneMid);

  // Inner (east / board-facing) battlement crest & chunky 2.5D merlons (x = 27..33)
  g.rect(V_CREST_X, y0, 4, h, KEEP_PAL.stoneLight);
  g.rect(V_CREST_X + 4, y0, 2, h, KEEP_PAL.stoneRecess);
  for (let my = y0 + 4; my + 8 <= maxMerlonBottom; my += 15) {
    drawMerlon25D(g, V_CREST_X - 1, my, 6, 8);
  }

  // East-facing 2.5D fortress wall slope facing the hex board (x = 33..45)
  g.rect(V_FACE_X, y0, V_EDGE_X - V_FACE_X, h, KEEP_PAL.stoneMid);
  drawStoneCourses(g, V_FACE_X + 1, y0 + 4, V_EDGE_X - 2, y1 - 3, 6);
  g.rect(V_EDGE_X - 4, y0, 4, h, KEEP_PAL.stoneShadow);
  g.rect(V_EDGE_X - 1, y0, 1, h, KEEP_PAL.mossDark);

  if (archNiche && h >= 36) {
    const midY = Math.floor((y0 + y1) / 2);
    g.rect(V_FACE_X + 2, midY - 6, 6, 12, KEEP_PAL.stoneShadow);
    g.rect(V_FACE_X + 3, midY - 4, 4, 8, KEEP_PAL.stoneRecess);
    g.rect(V_FACE_X + 3, midY - 7, 4, 2, KEEP_PAL.goldMid);
    g.set(V_FACE_X + 3, midY - 7, KEEP_PAL.goldHi);
  }
}

/** Draws a chunky royal blue banner hanging cleanly on a wall or pole */
function drawRoyalBlueBanner(
  g: PixelGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  withPoleTip = false,
  animFrame = 0
): void {
  const cx = x + Math.floor(w / 2);
  const f = ((animFrame % 4) + 4) % 4;

  if (withPoleTip) {
    g.rect(cx - 1, y - 4, 2, 4, KEEP_PAL.goldMid);
    g.set(cx - 1, y - 5, KEEP_PAL.goldHi);
    g.set(cx, y - 5, KEEP_PAL.goldMid);
  }

  g.rect(x - 1, y, w + 2, 2, KEEP_PAL.goldMid);
  g.rect(x - 1, y, Math.max(2, Math.floor(w / 2)), 1, KEEP_PAL.goldHi);
  g.set(x + w, y + 1, KEEP_PAL.stoneShadow);

  const clothTop = y + 2;
  const clothBot = y + h;
  for (let yy = clothTop; yy <= clothBot; yy++) {
    const t = (yy - clothTop) / Math.max(1, clothBot - clothTop);
    // Subtle wind sway on lower half of hanging banner
    const sway =
      f === 0
        ? 0
        : t > 0.45
          ? f === 1
            ? 1
            : f === 3 && t > 0.72
              ? -1
              : 0
          : 0;
    for (let xx = x; xx < x + w; xx++) {
      const distCenter = Math.abs(xx - (x + (w - 1) / 2));
      if (t > 0.72 && distCenter < (t - 0.72) * (w * 1.4)) continue;

      let col: ColorRGBA = KEEP_PAL.blueMid;
      if (xx <= x + 1) col = KEEP_PAL.blueLight;
      else if (xx >= x + w - 2) col = KEEP_PAL.blueDark;
      else if (yy === clothTop) col = KEEP_PAL.blueDark;
      else if (f > 0 && Math.abs((yy - clothTop + f * 2) % 6 - 2) === 0 && t > 0.25) {
        col = xx < cx ? KEEP_PAL.blueLight : KEEP_PAL.blueDark;
      }
      g.set(xx + sway, yy, col);
    }
  }

  const midY = clothTop + Math.floor((clothBot - clothTop) * 0.42);
  const crestSway = f === 1 ? 1 : 0;
  g.rect(cx - 1 + crestSway, midY - 1, 2, 2, KEEP_PAL.goldMid);
  g.set(cx - 1 + crestSway, midY - 1, KEEP_PAL.goldHi);
  g.rect(x + 1 + crestSway, clothTop + Math.floor((clothBot - clothTop) * 0.68), w - 2, 1, KEEP_PAL.goldMid);
}

/** Draws a glowing wall-sconce torch facing the board */
function drawWallTorch(g: PixelGrid, x: number, y: number, animFrame = 0): void {
  const f = ((animFrame % 4) + 4) % 4;
  g.rect(x - 1, y + 5, 4, 2, KEEP_PAL.stoneRecess);
  g.rect(x, y + 1, 2, 5, KEEP_PAL.woodMid);
  g.rect(x - 1, y, 4, 2, KEEP_PAL.goldMid);
  // Flickering orange flame body & dancing gold core
  const shiftX = f === 1 ? 1 : f === 3 ? -1 : 0;
  const tall = f === 1 || f === 2 ? 1 : 0;
  g.rect(x - 1, y - 4, 4, 4, KEEP_PAL.torchFlame);
  g.rect(x + (f === 3 ? 0 : 0), y - 5 - tall, 2, 1 + tall, KEEP_PAL.torchFlame);
  g.rect(x + Math.max(0, shiftX), y - 3 - (f === 2 ? 1 : 0), 2, 2, KEEP_PAL.goldHi);
  if (f === 1) {
    g.set(x + 1, y - 7, KEEP_PAL.goldHi);
  } else if (f === 3) {
    g.set(x, y - 6, KEEP_PAL.torchFlame);
  }
}

/**
 * Pieces 1 & 2: Grand 2.5D NW & SW Corner Keep Towers.
 * Cleanly connect East & South (NW) or North & East (SW) without overlapping playable hexes.
 */
function drawCornerTower25D(
  corner: 'nw' | 'sw',
  joints: KeepJointOpenings = {},
  animFrame = 0
): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);

  // Connecting East arm + Vertical arm matching Straight Wall & Vertical Wall bands
  const hEnd = joints.right ? 63 : 61;
  if (corner === 'nw') {
    const vEnd = joints.bottom ? 63 : 61;
    // Connect the vertical castle wall directly up to the top part of the NW corner tower (y = 25)
    drawVerticalWallBand(g, 25, vEnd, {
      archNiche: false,
      maxMerlonBottom: joints.bottom ? 51 : vEnd - 2,
    });
    // Seamlessly join the vertical walkway into the horizontal wall walkway below the roof deck
    g.rect(27, 26, 6, 3, KEEP_PAL.stoneLight);

    // Draw East horizontal wall arm and miter-blend at the inner L-corner (x = 33..45, y = 34..54)
    const hg = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
    drawHorizontalWallBand(hg, 33, hEnd, {
      merlons: true,
      crestStud: false,
      openLeft: true,
      openRight: Boolean(joints.right),
      merlonStepStart: 46,
    });
    for (let y = 0; y < KEEP_PIECE_SIZE; y++) {
      const startX = y < 34 ? 33 : Math.min(45, 33 + Math.round(((y - 34) / 19) * 12));
      for (let x = startX; x <= hEnd; x++) {
        const idx = (y * KEEP_PIECE_SIZE + x) * 4;
        if (hg.data[idx + 3] === 0) continue;
        g.set(x, y, [hg.data[idx], hg.data[idx + 1], hg.data[idx + 2], hg.data[idx + 3]]);
      }
      if (y >= 34 && y <= 50) {
        g.set(startX, y, KEEP_PAL.stoneShadow);
      }
    }
  } else {
    drawHorizontalWallBand(g, 34, hEnd, {
      merlons: true,
      crestStud: false,
      openRight: Boolean(joints.right),
      merlonStepStart: 46,
    });
    const vStart = joints.top ? 0 : 2;
    drawVerticalWallBand(g, vStart, 28, { archNiche: false });
  }

  // Main 2.5D Corner Bastion Keep (x = 7..42)
  const bx0 = 7;
  const bx1 = 42;
  const bw = bx1 - bx0 + 1;
  const deckTop = corner === 'nw' ? 9 : 14;
  const deckBot = deckTop + 13;
  const wallBot = corner === 'nw' ? 53 : 56;

  // For the SW corner tower, draw the front tower body; for the NW corner tower, keep the body hidden
  // so the castle wall connects directly up to the top battlement deck.
  if (corner === 'sw') {
    g.rect(bx0, deckBot, bw, wallBot - deckBot + 1, KEEP_PAL.stoneMid);
    drawStoneCourses(g, bx0 + 1, deckBot + 4, bx1 - 1, wallBot - 4, 5);
    g.rect(bx0, deckBot, 4, wallBot - deckBot + 1, KEEP_PAL.stoneLight);
    g.rect(bx1 - 7, deckBot, 8, wallBot - deckBot + 1, KEEP_PAL.stoneShadow);
    g.rect(bx1 - 2, deckBot, 3, wallBot - deckBot + 1, KEEP_PAL.stoneRecess);
    drawHorizontalMossApron(g, bx0, bx1, wallBot);
  }

  // 2.5D Foreshortened Top Battlement Roof Deck
  g.rect(bx0 - 1, deckTop, bw + 2, deckBot - deckTop + 1, KEEP_PAL.stoneShadow);
  g.rect(bx0 + 2, deckTop + 2, bw - 4, deckBot - deckTop - 3, KEEP_PAL.stoneMid);
  g.rect(bx0 + 2, deckTop + 2, 16, 4, KEEP_PAL.stoneLight);
  g.rect(bx0 + 14, deckTop + 4, 8, 5, KEEP_PAL.stoneShadow);
  g.rect(bx0 + 15, deckTop + 5, 6, 3, KEEP_PAL.stoneRecess);

  for (const mx of [bx0, bx0 + 14, bx1 - 6]) {
    drawMerlon25D(g, mx, deckTop - 3, 7, 4);
  }
  g.rect(bx0 - 1, deckBot - 2, bw + 2, 3, KEEP_PAL.stoneLight);
  g.rect(bx0 - 1, deckBot + 1, bw + 2, 2, KEEP_PAL.goldMid);
  g.rect(bx0 - 1, deckBot + 1, 14, 1, KEEP_PAL.goldHi);
  g.rect(bx1 - 7, deckBot + 1, 8, 2, KEEP_PAL.stoneShadow);
  g.rect(bx0 - 1, deckBot + 3, bw + 2, 1, KEEP_PAL.stoneRecess);

  for (const mx of [bx0 - 1, bx0 + 14, bx1 - 6]) {
    drawMerlon25D(g, mx, deckBot - 6, 7, 5);
  }

  if (corner === 'sw') {
    g.rect(bx0 + 16, deckBot + 9, 3, 9, KEEP_PAL.stoneRecess);
    g.rect(bx0 + 15, deckBot + 8, 5, 1, KEEP_PAL.goldMid);
    g.rect(bx1 - 5, deckBot + 10, 2, 8, KEEP_PAL.stoneRecess);
  }

  // Tall Royal Blue Banner Pennant Flag (subtle 4-frame wind flutter when animated)
  const poleX = bx0 + 10;
  const poleTop = Math.max(2, deckTop - 7);
  const f = ((animFrame % 4) + 4) % 4;
  g.rect(poleX, poleTop + 1, 2, deckTop - poleTop + 3, KEEP_PAL.woodMid);
  g.rect(poleX, poleTop - 1, 2, 2, KEEP_PAL.goldMid);
  g.set(poleX, poleTop - 1, KEEP_PAL.goldHi);
  for (let i = 0; i < 11; i++) {
    const fx = poleX + 2 + i;
    const waveY =
      f === 0
        ? 0
        : f === 1
          ? i >= 5
            ? 1
            : 0
          : f === 2
            ? i >= 3 && i <= 7
              ? -1
              : i >= 8
                ? 1
                : 0
            : i >= 7
              ? -1
              : 0;
    const rippleLight = f !== 0 && ((i + f * 3) % 5 === 0);
    g.set(fx, poleTop + 1 + waveY, i < 4 || rippleLight ? KEEP_PAL.blueLight : KEEP_PAL.blueMid);
    g.set(fx, poleTop + 2 + waveY, KEEP_PAL.blueMid);
    if (i < 8) g.set(fx, poleTop + 3 + waveY, i > 5 ? KEEP_PAL.blueDark : KEEP_PAL.blueMid);
    if (i < 5) g.set(fx, poleTop + 4 + waveY, KEEP_PAL.blueDark);
  }
  g.set(poleX + 2, poleTop + 2, KEEP_PAL.goldMid);

  return g;
}

/**
 * Piece 3: 2.5D Grand Middle Gatehouse facing EAST onto the middle hex row (row 3).
 * Connects into Vertical Wall at top & bottom; double wooden gate & torches face right onto
 * the cobble gate road without covering adjacent hexes.
 */
function drawGatehouse25D(
  joints: KeepJointOpenings = {},
  animFrame = 0,
  gateMode: GatehouseAnimMode = 'closed'
): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
  const gf = ((animFrame % GATEHOUSE_FRAMES) + GATEHOUSE_FRAMES) % GATEHOUSE_FRAMES;

  drawVerticalWallBand(g, joints.top ? 0 : 2, 12, { archNiche: false });
  drawVerticalWallBand(g, 52, joints.bottom ? 63 : 61, { archNiche: false });

  // Determine door openness (0 = closed, 1 = wide open) & dust/glow factors
  let openAmt = 0;
  let warmGlow = 0;
  let dustBurst = 0;
  let portcullisY = 0; // 0 = raised hidden, >0 = bars visible
  if (gateMode === 'open') {
    openAmt = 1;
    warmGlow = 0.85 + 0.15 * Math.sin((gf / GATEHOUSE_FRAMES) * Math.PI * 2);
  } else if (gateMode === 'opening') {
    const curve = [0, 0.04, 0.22, 0.48, 0.76, 0.92, 1.0, 1.0][gf];
    openAmt = curve;
    warmGlow = [0, 0.25, 0.45, 0.68, 0.85, 0.95, 1.0, 0.88][gf];
    portcullisY = gf >= 1 && gf <= 4 ? 5 - gf : 0;
  } else if (gateMode === 'closing') {
    const curve = [1.0, 0.84, 0.58, 0.28, 0.08, 0, 0, 0][gf];
    openAmt = curve;
    warmGlow = [0.85, 0.65, 0.42, 0.2, 0.08, 0, 0, 0][gf];
    portcullisY = gf >= 1 && gf <= 4 ? gf + 1 : 0;
    dustBurst = gf === 5 ? 2 : gf === 6 ? 1 : 0;
  }

  // Short stone causeway apron stepping out onto the gatehouse road (x = 42..57, y = 24..41)
  g.rect(42, 24, 15, 18, KEEP_PAL.mossDark);
  g.rect(42, 25, 14, 16, KEEP_PAL.mossMid);
  g.rect(42, 27, 14, 12, KEEP_PAL.stoneMid);
  g.rect(42, 27, 13, 2, KEEP_PAL.stoneLight);
  g.rect(42, 37, 14, 2, KEEP_PAL.stoneShadow);
  g.rect(54, 28, 2, 11, KEEP_PAL.stoneShadow);
  for (let cx = 45; cx <= 53; cx += 4) {
    g.rect(cx, 29, 1, 8, KEEP_PAL.stoneShadow);
  }
  g.rect(43, 33, 12, 1, KEEP_PAL.stoneShadow);

  // Warm golden courtyard torchlight spilling across the causeway apron when gate is open/opening
  if (warmGlow > 0.3) {
    const spillLen = Math.round(3 + warmGlow * 10);
    for (let x = 43; x <= Math.min(55, 43 + spillLen); x++) {
      const fade = (x - 43) / Math.max(1, spillLen);
      for (let y = 29; y <= 36; y++) {
        if (fade > 0.72 && (y === 29 || y === 36)) continue;
        g.set(x, y, fade < 0.42 ? KEEP_PAL.goldHi : KEEP_PAL.goldMid);
      }
    }
  }

  // Recessed Central Gatehouse Bridge & EAST-FACING Double Wooden Gate (y = 18..47)
  g.rect(12, 18, 22, 27, KEEP_PAL.stoneLight);
  for (let y = 22; y <= 41; y += 6) {
    g.rect(13, y, 19, 1, KEEP_PAL.stoneMid);
  }
  g.rect(12, 18, 3, 27, KEEP_PAL.stoneShadow);

  g.rect(32, 18, 7, 27, KEEP_PAL.stoneMid);
  g.rect(31, 18, 2, 27, KEEP_PAL.stoneLight);
  for (const my of [20, 30, 39]) {
    drawMerlon25D(g, 30, my, 6, 6);
  }

  // East-facing Grand Arch Frame & Gold Trim (x = 37..48, y = 21..45)
  g.rect(37, 21, 10, 24, KEEP_PAL.stoneMid);
  g.rect(44, 22, 4, 23, KEEP_PAL.stoneShadow);
  g.rect(38, 23, 8, 20, KEEP_PAL.goldMid);
  g.rect(38, 23, 3, 20, KEEP_PAL.goldHi);
  g.rect(44, 24, 2, 19, KEEP_PAL.stoneShadow);

  // Doorway Aperture (`x = 39..45, y = 24..41`)
  g.rect(39, 24, 6, 18, KEEP_PAL.stoneRecess);

  if (openAmt > 0.02) {
    // Glowing golden interior passage inside open gatehouse
    const gapHalf = Math.max(1, Math.round(openAmt * 7));
    const yMidTop = Math.max(25, 33 - gapHalf);
    const yMidBot = Math.min(40, 33 + gapHalf);
    for (let y = yMidTop; y <= yMidBot; y++) {
      for (let x = 39; x <= 44; x++) {
        const isCore = Math.abs(y - 33) <= Math.max(1, gapHalf - 2) && x <= 42;
        g.set(
          x,
          y,
          warmGlow > 0.65 && isCore
            ? KEEP_PAL.torchFlame
            : warmGlow > 0.35
              ? KEEP_PAL.goldHi
              : KEEP_PAL.goldMid
        );
      }
    }

    // Iron portcullis spikes raising/lowering at top edge of opening
    if (portcullisY > 0 || openAmt > 0.75) {
      const teethRow = 24 + portcullisY;
      for (let px = 40; px <= 44; px += 2) {
        g.rect(px, 24, 1, Math.max(1, teethRow - 23), KEEP_PAL.stoneShadow);
        g.set(px, teethRow, KEEP_PAL.stoneLight);
      }
    }

    // Retracted / angled oak door leaves tucked against North & South jambs
    const leafThick = Math.max(1, Math.round((1 - openAmt) * 5) + 1);
    const wingOut = Math.round(openAmt * 4);
    // North wing
    g.rect(40, 24, 5 + Math.floor(wingOut / 2), leafThick, KEEP_PAL.woodMid);
    g.rect(40, 24, 5 + Math.floor(wingOut / 2), 1, KEEP_PAL.woodDark);
    if (wingOut >= 2) g.set(44 + Math.floor(wingOut / 2), 25, KEEP_PAL.goldMid);
    // South wing
    g.rect(40, 42 - leafThick, 5 + Math.floor(wingOut / 2), leafThick, KEEP_PAL.woodMid);
    g.rect(40, 41, 5 + Math.floor(wingOut / 2), 1, KEEP_PAL.woodDark);
    if (wingOut >= 2) g.set(44 + Math.floor(wingOut / 2), 40, KEEP_PAL.goldMid);
  } else {
    // Closed Warm Brown Wooden Double Gate facing East
    for (let dy = 0; dy < 16; dy++) {
      const y = 25 + dy;
      const xStart = dy < 2 || dy > 13 ? 41 : 40;
      g.rect(xStart, y, 6, 1, KEEP_PAL.woodMid);
      g.set(xStart + 2, y, KEEP_PAL.woodDark);
      g.set(xStart + 4, y, KEEP_PAL.woodDark);
    }
    if (warmGlow > 0.15) {
      // Frame 2 opening crack glow before doors separate
      g.rect(40, 32, 5, 2, KEEP_PAL.goldHi);
    } else {
      g.rect(40, 33, 6, 1, KEEP_PAL.stoneRecess);
    }
    g.rect(40, 28, 5, 1, KEEP_PAL.goldMid);
    g.rect(40, 38, 5, 1, KEEP_PAL.goldMid);
    if (warmGlow < 0.15) {
      g.rect(42, 31, 2, 2, KEEP_PAL.goldHi);
      g.rect(42, 34, 2, 2, KEEP_PAL.goldMid);
    } else {
      g.set(41, 31, KEEP_PAL.goldHi);
      g.set(41, 35, KEEP_PAL.goldMid);
    }
  }

  // Closing slam stone-dust puffs & open shimmer motes
  if (dustBurst > 0) {
    const dxOff = dustBurst === 1 ? 2 : 0;
    for (const [px, py, col] of [
      [47 + dxOff, 27, KEEP_PAL.stoneLight],
      [49 + dxOff, 30, KEEP_PAL.stoneMid],
      [48 + dxOff, 36, KEEP_PAL.stoneLight],
      [50 + dxOff, 39, KEEP_PAL.stoneMid],
    ] as const) {
      g.rect(px, py, 2, 2, col);
    }
  } else if (gateMode === 'open') {
    const moteX = 45 + (gf % 5) * 2;
    const moteY = 30 + ((gf * 3) % 7);
    g.set(moteX, moteY, KEEP_PAL.torchFlame);
    g.set(47 + ((gf + 2) % 4) * 2, 35 - (gf % 4), KEEP_PAL.goldHi);
  }

  // Royal Blue Banner above gate (flutters faster when open)
  drawRoyalBlueBanner(g, 22, 25, 11, 13, false, gateMode === 'closed' ? animFrame : animFrame * 2);

  // Twin 2.5D Flanking Bastion Towers + 2 Torches
  for (const isSouth of [false, true]) {
    const topY = isSouth ? 41 : 6;
    const deckH = 9;
    const frontTop = topY + deckH;
    const frontH = 9;

    g.rect(8, frontTop, 37, frontH, KEEP_PAL.stoneMid);
    drawStoneCourses(g, 9, frontTop + 3, 43, frontTop + frontH - 2, 4);
    g.rect(8, frontTop, 3, frontH, KEEP_PAL.stoneLight);
    g.rect(38, frontTop, 7, frontH, KEEP_PAL.stoneShadow);
    g.rect(43, frontTop, 2, frontH, KEEP_PAL.stoneRecess);

    g.rect(8, frontTop + frontH, 37, 2, KEEP_PAL.mossDark);
    g.rect(9, frontTop + frontH + 1, 35, 1, KEEP_PAL.mossMid);

    g.rect(7, topY, 39, deckH, KEEP_PAL.stoneShadow);
    g.rect(9, topY + 2, 35, deckH - 3, KEEP_PAL.stoneMid);
    g.rect(9, topY + 2, 16, 3, KEEP_PAL.stoneLight);
    g.rect(7, frontTop - 1, 39, 2, KEEP_PAL.goldMid);
    g.rect(7, frontTop - 1, 14, 1, KEEP_PAL.goldHi);
    g.rect(39, frontTop - 1, 7, 2, KEEP_PAL.stoneShadow);

    for (const mx of [7, 19, 31, 40]) {
      drawMerlon25D(g, mx, topY - 2, 6, 4);
      drawMerlon25D(g, mx, frontTop - 4, 6, 4);
    }

    drawWallTorch(g, 46, isSouth ? 47 : 18, (animFrame + (isSouth ? 2 : 0)) % 4);
  }

  return g;
}

export function drawGatehouseStateGrid(
  mode: GatehouseAnimMode,
  frameIdx: number,
  joints: KeepJointOpenings = { top: true, bottom: true }
): PixelGrid {
  return drawGatehouse25D(joints, frameIdx, mode);
}

export function drawGatehouseStateCanvas(
  mode: GatehouseAnimMode,
  frameIdx: number,
  joints: KeepJointOpenings = { top: true, bottom: true }
): HTMLCanvasElement {
  return drawGatehouseStateGrid(mode, frameIdx, joints).toCanvas();
}

/** Piece 4: 2.5D Straight Horizontal Wall Segment with Crenellations */
function drawStraightWall25D(joints: KeepJointOpenings = {}): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
  drawHorizontalWallBand(g, joints.left ? 0 : 2, joints.right ? 63 : 61, {
    merlons: true,
    crestStud: true,
    openLeft: Boolean(joints.left),
    openRight: Boolean(joints.right),
  });
  return g;
}

/** Piece 5: 2.5D Vertical Left-Flank Wall Segment */
function drawVerticalWall25D(joints: KeepJointOpenings = {}): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
  drawVerticalWallBand(g, joints.top ? 0 : 2, joints.bottom ? 63 : 61, { archNiche: true });
  return g;
}

/** Piece 6: 2.5D Small Round Turret with horizontal wall wings & royal blue spire */
function drawRoundTurret25D(joints: KeepJointOpenings = {}, animFrame = 0): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
  const cx = 31.5;

  drawHorizontalWallBand(g, joints.left ? 0 : 2, 18, {
    merlons: true,
    crestStud: false,
    openLeft: Boolean(joints.left),
    openRight: true,
  });
  drawHorizontalWallBand(g, 45, joints.right ? 63 : 61, {
    merlons: true,
    crestStud: false,
    openLeft: true,
    openRight: Boolean(joints.right),
  });

  for (let y = 20; y <= H_BASE_Y + 1; y++) {
    const botFlare = y >= H_BASE_Y - 2 ? 1 : 0;
    for (let x = 16 - botFlare; x <= 47 + botFlare; x++) {
      const nx = (x - cx) / 15.5;
      let col: ColorRGBA = KEEP_PAL.stoneMid;
      if (nx < -0.45) col = KEEP_PAL.stoneLight;
      else if (nx > 0.58) col = KEEP_PAL.stoneRecess;
      else if (nx > 0.22) col = KEEP_PAL.stoneShadow;
      g.set(x, y, col);
    }
  }

  for (const cy of [29, 36, 43, 50]) {
    for (let x = 17; x <= 46; x++) {
      const nx = (x - cx) / 15;
      const dy = Math.round((1 - nx * nx) * 1.5);
      g.set(x, cy + dy, KEEP_PAL.stoneShadow);
    }
  }

  for (let x = 15; x <= 48; x++) {
    const nx = (x - cx) / 16.5;
    const dy = Math.round((1 - nx * nx) * 1.5);
    const col = nx < -0.3 ? KEEP_PAL.goldHi : nx > 0.35 ? KEEP_PAL.stoneShadow : KEEP_PAL.goldMid;
    g.set(x, 22 + dy, col);
    g.set(x, 23 + dy, KEEP_PAL.stoneRecess);
  }

  for (let y = 11; y <= 23; y++) {
    for (let x = 14; x <= 49; x++) {
      const d = ((x - cx) / 17) ** 2 + ((y - 17) / 5.5) ** 2;
      if (d <= 1.0) {
        g.set(x, y, d > 0.62 ? KEEP_PAL.stoneLight : KEEP_PAL.stoneShadow);
      }
    }
  }

  for (const mx of [15, 24, 34, 43]) {
    drawMerlon25D(g, mx, 12, 6, 4);
  }
  for (const mx of [17, 28, 39]) {
    drawMerlon25D(g, mx, 18, 6, 4);
  }

  for (let dy = 0; dy < 10; dy++) {
    const hw = Math.max(1, 9 - dy * 0.85);
    const y = 14 - dy;
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      let col: ColorRGBA = KEEP_PAL.blueMid;
      if (x < cx - 2) col = KEEP_PAL.blueLight;
      else if (x > cx + 2) col = KEEP_PAL.blueDark;
      g.set(x, y, col);
    }
  }
  g.rect(31, 3, 2, 2, KEEP_PAL.goldMid);
  g.set(31, 2, KEEP_PAL.goldHi);

  g.rect(30, 33, 3, 8, KEEP_PAL.stoneRecess);
  g.rect(29, 32, 5, 1, KEEP_PAL.goldMid);
  // Subtle warm torchlight flicker inside turret arrow-slit during ambient animation
  if (animFrame > 0) {
    const f = ((animFrame % 4) + 4) % 4;
    if (f === 1 || f === 2) {
      g.set(31, 36, KEEP_PAL.torchFlame);
      if (f === 2) g.set(31, 37, KEEP_PAL.goldHi);
    } else if (f === 3) {
      g.set(31, 37, KEEP_PAL.torchFlame);
    }
  }

  drawHorizontalMossApron(g, 16, 47, H_BASE_Y + 1);
  return g;
}

/** Piece 7: 2.5D Stepped Rampart Edge Piece with flat squared terrace termination */
function drawRampartEdge25D(joints: KeepJointOpenings = {}): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);
  const leftStart = joints.left ? 0 : 2;

  // Full-height connecting left wall band (x = leftStart..20)
  drawHorizontalWallBand(g, leftStart, 20, {
    merlons: true,
    crestStud: false,
    openLeft: Boolean(joints.left),
    openRight: true,
  });

  // Middle flat-stepped terrace bastion (x = 21..38)
  const midWalkY = 26;
  const midBrowY = 34;
  const midFrontY = 37;
  g.rect(21, midWalkY - 1, 18, 2, KEEP_PAL.stoneShadow);
  g.rect(21, midWalkY + 1, 18, midBrowY - midWalkY - 1, KEEP_PAL.stoneLight);
  for (let x = 25; x <= 35; x += 6) {
    g.rect(x, midWalkY + 2, 1, 4, KEEP_PAL.stoneMid);
  }
  drawMerlon25D(g, 25, midWalkY - 4, 8, 4);
  drawMerlon25D(g, 25, midBrowY - 3, 8, 4);
  g.rect(21, midBrowY, 18, 2, KEEP_PAL.stoneLight);
  g.rect(21, midBrowY + 2, 18, 2, KEEP_PAL.stoneRecess);
  g.rect(21, midFrontY + 1, 18, H_BASE_Y - midFrontY - 2, KEEP_PAL.stoneMid);
  drawStoneCourses(g, 21, midFrontY + 3, 38, H_BASE_Y - 4, 5);
  g.rect(36, midFrontY + 1, 3, H_BASE_Y - midFrontY - 2, KEEP_PAL.stoneShadow);
  // Gold finial post on upper step transition
  g.rect(19, H_TOP_Y + 3, 4, 5, KEEP_PAL.goldMid);
  g.rect(19, H_TOP_Y + 3, 2, 2, KEEP_PAL.goldHi);

  // Lower flat-topped squared rampart pier (x = 39..55) — flat squared end, NOT pointy
  const lowTopY = 35;
  const lowBrowY = 41;
  g.rect(39, lowTopY - 1, 17, 2, KEEP_PAL.stoneShadow);
  g.rect(39, lowTopY + 1, 16, lowBrowY - lowTopY - 1, KEEP_PAL.stoneLight);
  g.rect(45, lowTopY + 2, 1, 3, KEEP_PAL.stoneMid);
  g.rect(39, lowBrowY, 17, 2, KEEP_PAL.stoneLight);
  g.rect(39, lowBrowY + 2, 17, 2, KEEP_PAL.stoneRecess);
  g.rect(39, lowBrowY + 4, 17, H_BASE_Y - lowBrowY - 5, KEEP_PAL.stoneMid);
  drawStoneCourses(g, 39, lowBrowY + 5, 53, H_BASE_Y - 4, 4);
  // Crisp squared vertical end face & coping at x = 52..55
  g.rect(52, lowBrowY + 1, 4, H_BASE_Y - lowBrowY - 2, KEEP_PAL.stoneShadow);
  g.rect(54, lowBrowY + 2, 2, H_BASE_Y - lowBrowY - 3, KEEP_PAL.stoneRecess);
  // Gold finial stud on step corner
  g.rect(37, 32, 4, 5, KEEP_PAL.goldMid);
  g.rect(37, 32, 2, 2, KEEP_PAL.goldHi);

  drawHorizontalMossApron(g, leftStart, 56, H_BASE_Y, Boolean(joints.left), false);
  return g;
}

/** Piece 8: Two Royal Blue Banners on wooden poles in octagonal stone plinths */
function drawTwoBlueBanners25D(): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);

  for (const bx of [13, 39]) {
    g.rect(bx - 1, H_BASE_Y, 14, 3, KEEP_PAL.mossDark);
    g.rect(bx, H_BASE_Y + 1, 12, 2, KEEP_PAL.mossMid);
    g.rect(bx + 1, H_BASE_Y - 4, 10, 5, KEEP_PAL.stoneMid);
    g.rect(bx + 1, H_BASE_Y - 4, 4, 2, KEEP_PAL.stoneLight);
    g.rect(bx + 8, H_BASE_Y - 3, 3, 4, KEEP_PAL.stoneShadow);
    g.rect(bx + 3, H_BASE_Y - 6, 6, 2, KEEP_PAL.goldMid);
    g.rect(bx + 3, H_BASE_Y - 6, 3, 1, KEEP_PAL.goldHi);

    const poleX = bx + 5;
    g.rect(poleX, 13, 2, H_BASE_Y - 19, KEEP_PAL.woodMid);
    g.rect(poleX + 1, 13, 1, H_BASE_Y - 19, KEEP_PAL.woodDark);

    drawRoyalBlueBanner(g, bx, 14, 12, 25, true);
  }

  return g;
}

/**
 * Piece 9 (GROUND ONLY): Left Odd-Row Hex Pocket Ground.
 * Sculpted to the exact 48×48 pointy-top hex contours of an even -> odd -> even left edge
 * (wall anchor x=14..18, even hexes centered at (37.5, 0.5) & (37.5, 62.5), odd hex at (55.5, 31.5)).
 * Fills the 18px gap between the left keep wall and indented odd rows with zero hex coverage!
 */
function drawGroundLeftPocket(cobbleCauseway = false): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);

  for (let y = 4; y <= 59; y++) {
    for (let x = 14; x <= 44; x++) {
      // Stop right at the outer border of adjacent even & odd hexes (margin = -1.2 tucks cleanly under hex outline)
      if (insideHexAt(x, y, 37.5, 0.5, -1.2)) continue;
      if (insideHexAt(x, y, 37.5, 62.5, -1.2)) continue;
      if (insideHexAt(x, y, 55.5, 31.5, -1.2)) continue;

      // Trim unused far-right overhang outside the odd-row pocket
      if (x > 38 && (y < 14 || y > 49)) continue;

      if (cobbleCauseway && y >= 18 && y <= 45) {
        // Grand Gatehouse sandstone cobble landing bordered by olive-moss
        if (y === 18 || y === 45) {
          g.set(x, y, KEEP_PAL.mossDark);
        } else if (y === 19 || y === 44) {
          g.set(x, y, KEEP_PAL.mossMid);
        } else {
          const isSeam = (y % 6 === 0) || ((x + Math.floor(y / 6) * 4) % 8 === 0);
          let col: ColorRGBA = isSeam ? KEEP_PAL.stoneShadow : KEEP_PAL.stoneMid;
          if (!isSeam && y >= 27 && y <= 36 && x >= 20 && x <= 35) {
            col = (x + y) % 5 === 0 ? KEEP_PAL.stoneLight : KEEP_PAL.stoneMid;
          }
          if (y === 21 || y === 42) {
            col = x % 4 === 0 ? KEEP_PAL.goldMid : KEEP_PAL.stoneLight;
          }
          g.set(x, y, col);
        }
      } else {
        // Calm olive-moss garden turf with shrub/flower patches, stepping stones & tiny butterfly
        let col: ColorRGBA = KEEP_PAL.mossMid;
        if (x <= 18) col = KEEP_PAL.mossDark;
        else if ((x === 25 || x === 26) && (y === 28 || y === 29)) col = KEEP_PAL.stoneShadow;
        else if ((x === 29 || x === 30) && (y === 34 || y === 35)) col = KEEP_PAL.stoneMid;
        else if ((x + y * 3) % 19 === 0) col = KEEP_PAL.mossDark;
        g.set(x, y, col);
      }
    }
  }

  if (!cobbleCauseway) {
    // Garden flower tufts & tiny golden butterfly in pocket turf
    g.set(27, 21, KEEP_PAL.goldHi);
    g.set(28, 21, KEEP_PAL.goldMid);
    g.set(27, 22, KEEP_PAL.mossDark);
    g.set(24, 38, KEEP_PAL.blueLight);
    g.set(25, 38, KEEP_PAL.goldHi);
    g.set(26, 38, KEEP_PAL.blueLight);
    // Tiny butterfly on flower bed
    g.set(31, 24, KEEP_PAL.goldHi);
    g.set(32, 24, KEEP_PAL.stoneRecess);
    g.set(33, 24, KEEP_PAL.goldHi);
  }

  return g;
}

/**
 * Piece 11 (GROUND ONLY): North Hex-Valley Ground Edge (2-span).
 * Pure ground strip matching row 0 hex peaks (centers at x = -13.5, 22.5, 58.5, y = 53.5),
 * filling the 30° triangular valleys between row 0 hexes right up to the North Keep Wall.
 */
function drawGroundNorthValleys(): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);

  for (let y = 24; y <= 46; y++) {
    for (let x = 2; x <= 61; x++) {
      // Stop right under the top border of row 0 hexes without covering them
      if (insideHexAt(x, y, -13.5, 53.5, -1.2)) continue;
      if (insideHexAt(x, y, 22.5, 53.5, -1.2)) continue;
      if (insideHexAt(x, y, 58.5, 53.5, -1.2)) continue;

      let col: ColorRGBA = KEEP_PAL.mossMid;
      if (y <= 28) col = KEEP_PAL.mossDark;
      else if (y === 29 || y === 30) col = x % 5 === 0 ? KEEP_PAL.stoneShadow : KEEP_PAL.mossDark;
      else if ((x === 10 || x === 41) && y === 35) col = KEEP_PAL.stoneShadow;
      else if ((x * 5 + y * 3) % 23 === 0) col = KEEP_PAL.mossDark;
      g.set(x, y, col);
    }
  }

  return g;
}

/**
 * Piece 12 (GROUND ONLY): South Hex-Valley Ground Edge (2-span).
 * Pure ground strip matching row 6 hex bottoms (centers at x = -13.5, 22.5, 58.5, y = 10.5),
 * filling the 30° triangular valleys between row 6 hexes down to the South Keep Wall.
 */
function drawGroundSouthValleys(): PixelGrid {
  const g = new PixelGrid(KEEP_PIECE_SIZE, KEEP_PIECE_SIZE);

  for (let y = 18; y <= 46; y++) {
    for (let x = 2; x <= 61; x++) {
      if (insideHexAt(x, y, -13.5, 10.5, -1.2)) continue;
      if (insideHexAt(x, y, 22.5, 10.5, -1.2)) continue;
      if (insideHexAt(x, y, 58.5, 10.5, -1.2)) continue;

      let col: ColorRGBA = KEEP_PAL.mossMid;
      if (y >= 40) col = KEEP_PAL.mossDark;
      else if (y === 37 || y === 38) col = x % 5 === 0 ? KEEP_PAL.stoneShadow : KEEP_PAL.mossDark;
      else if ((x === 12 || x === 43) && y === 31) col = KEEP_PAL.stoneShadow;
      else if ((x * 5 + y * 3) % 23 === 0) col = KEEP_PAL.mossDark;
      g.set(x, y, col);
    }
  }

  return g;
}

function drawKeepPieceById(
  id: string,
  joints: KeepJointOpenings = {},
  animFrame = 0,
  gateMode: GatehouseAnimMode = 'closed'
): PixelGrid {
  switch (id) {
    case 'keep_corner_tower_a':
      return drawCornerTower25D('nw', joints, animFrame);
    case 'keep_corner_tower_b':
      return drawCornerTower25D('sw', joints, animFrame);
    case 'keep_gatehouse':
      return drawGatehouse25D(joints, animFrame, gateMode);
    case 'keep_straight_wall':
      return drawStraightWall25D(joints);
    case 'keep_vertical_wall':
      return drawVerticalWall25D(joints);
    case 'keep_round_turret':
      return drawRoundTurret25D(joints, animFrame);
    case 'keep_rampart_edge':
      return drawRampartEdge25D(joints);
    case 'keep_blue_banners':
      return drawTwoBlueBanners25D();
    case 'keep_ground_left_pocket':
      return drawGroundLeftPocket(false);
    case 'keep_ground_gate_apron':
      return drawGroundLeftPocket(true);
    case 'keep_ground_north_valleys':
      return drawGroundNorthValleys();
    case 'keep_ground_south_valleys':
    default:
      return drawGroundSouthValleys();
  }
}

export function drawKeepPieceForBoard(
  id: string,
  joints: KeepJointOpenings = {},
  animFrame = 0,
  gateMode: GatehouseAnimMode = 'closed'
): HTMLCanvasElement {
  return drawKeepPieceById(id, joints, animFrame, gateMode).toCanvas();
}

const RAW_KEEP_PIECES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 (01–04)
  {
    id: 'keep_corner_tower_a',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Corner Towers, East Gatehouse & Straight Wall',
    name: '01 · 2.5D NW Corner Tower',
    shortLabel: 'NW Corner Tower',
    ashRatio: 0,
    accentHex: '#8A7F6A',
    description:
      'Grand 2.5D NW corner tower with 3/4 battlement roof deck, royal blue pennant, gold cornice (#E0B050), and continuous East & South wall arms sitting flush outside the NW hex corner.',
  },
  {
    id: 'keep_corner_tower_b',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Corner Towers, East Gatehouse & Straight Wall',
    name: '02 · 2.5D SW Corner Tower (Mirrored)',
    shortLabel: 'SW Corner Tower',
    ashRatio: 0,
    accentHex: '#8A7F6A',
    description:
      'Mirrored 2.5D SW companion corner tower connecting North into Vertical Wall and East below row 6 without covering any playable hexes.',
  },
  {
    id: 'keep_gatehouse',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Corner Towers, East Gatehouse & Straight Wall',
    name: '03 · 2.5D East-Facing Middle Gatehouse',
    shortLabel: 'East Gatehouse',
    ashRatio: 0,
    accentHex: '#E0B050',
    description:
      '2.5D twin-bastion fortress gatehouse facing EAST onto the hex board: closed warm brown double wooden gate (#6B4A2E) with gold archway, two glowing torches, royal blue banner, and landing apron.',
  },
  {
    id: 'keep_straight_wall',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Corner Towers, East Gatehouse & Straight Wall',
    name: '04 · 2.5D Straight Crenellated Wall',
    shortLabel: 'Straight Wall',
    ashRatio: 0,
    accentHex: '#8A7F6A',
    description:
      'Modular 2.5D horizontal keep wall with wide flagged walkway, machicolation corbels, gold crest, and flush olive-moss base.',
  },

  // Row 2 (05–08)
  {
    id: 'keep_vertical_wall',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D Flank Wall, Turret, Rampart & Banners',
    name: '05 · 2.5D Vertical Left-Flank Wall',
    shortLabel: 'Vertical Wall',
    ashRatio: 0,
    accentHex: '#5E5648',
    description:
      '2.5D curtain wall facing EAST toward the board with elevated walkway, board-facing crenellations, recessed niche, and flush edge meeting col 0 hexes.',
  },
  {
    id: 'keep_round_turret',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D Flank Wall, Turret, Rampart & Banners',
    name: '06 · 2.5D Small Round Turret',
    shortLabel: 'Round Turret',
    ashRatio: 0,
    accentHex: '#3A5BA0',
    description:
      '2.5D cylindrical bastion integrated with flanking wall wings, elliptical battlement deck, royal blue conical spire, and stone base.',
  },
  {
    id: 'keep_rampart_edge',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D Flank Wall, Turret, Rampart & Banners',
    name: '07 · 2.5D Rampart Edge Piece',
    shortLabel: 'Rampart Edge',
    ashRatio: 0,
    accentHex: '#A69B84',
    description:
      '2.5D stepped sandstone rampart descending smoothly from wall height down to olive-moss ground level.',
  },
  {
    id: 'keep_blue_banners',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D Flank Wall, Turret, Rampart & Banners',
    name: '08 · Two Royal Blue Banners',
    shortLabel: 'Blue Banners',
    ashRatio: 0,
    accentHex: '#3A5BA0',
    description:
      'Pair of 2.5D royal blue banners (#3A5BA0) on wooden poles (#6B4A2E) mounted in octagonal sandstone plinths on olive-moss pads.',
  },

  // Row 3 (09–12): Dedicated Ground-Only Hex-Gap Connectors
  {
    id: 'keep_ground_left_pocket',
    group: 'ash_fade',
    groupLabel: 'Row 3 · Hex-Gap Ground Connectors (Zero Hex Cover)',
    name: '09 · Left Odd-Row Hex Pocket Ground',
    shortLabel: 'Left Pocket Ground',
    ashRatio: 0,
    accentHex: '#464935',
    description:
      'Ground-only olive-moss & stepping-stone connector sculpted to exact pointy-top hex contours, filling the 18px pockets between the left keep wall and indented odd rows (1 & 5) without covering any hex.',
  },
  {
    id: 'keep_ground_gate_apron',
    group: 'ash_fade',
    groupLabel: 'Row 3 · Hex-Gap Ground Connectors (Zero Hex Cover)',
    name: '10 · Gatehouse Cobble Threshold Ground',
    shortLabel: 'Gate Ground Apron',
    ashRatio: 0,
    accentHex: '#8A7F6A',
    description:
      'Ground-only sandstone cobble landing & olive-moss border filling the exact hex gap between the East Gatehouse doors and row 3 without covering adjacent hexes.',
  },
  {
    id: 'keep_ground_north_valleys',
    group: 'ash_fade',
    groupLabel: 'Row 3 · Hex-Gap Ground Connectors (Zero Hex Cover)',
    name: '11 · North Hex-Valley Ground Edge',
    shortLabel: 'North Valley Ground',
    ashRatio: 0,
    accentHex: '#464935',
    description:
      'Ground-only olive-moss edge piece with 30° downward wedges filling the triangular gaps between row 0 hex peaks and the North Keep Wall with zero hex overlap.',
  },
  {
    id: 'keep_ground_south_valleys',
    group: 'ash_fade',
    groupLabel: 'Row 3 · Hex-Gap Ground Connectors (Zero Hex Cover)',
    name: '12 · South Hex-Valley Ground Edge',
    shortLabel: 'South Valley Ground',
    ashRatio: 0,
    accentHex: '#464935',
    description:
      'Ground-only olive-moss edge piece with 30° upward wedges filling the triangular gaps between row 6 hex bottoms and the South Keep Wall with zero hex overlap.',
  },
];

export const ENV_KEEP_PIECES: EnvTileDef[] = RAW_KEEP_PIECES.map((item, idx) => {
  const col = idx % KEEP_COLS;
  const row = Math.floor(idx / KEEP_COLS);
  const sheetX = ENV_SHEET_MARGIN + col * (KEEP_PIECE_SIZE + ENV_SHEET_GAP);
  const sheetY = ENV_SHEET_MARGIN + row * (KEEP_PIECE_SIZE + ENV_SHEET_GAP);

  return {
    ...item,
    index: idx + 1,
    row,
    col,
    sheetX,
    sheetY,
    width: KEEP_PIECE_SIZE,
    height: KEEP_PIECE_SIZE,
    drawFn: () => drawKeepPieceById(item.id).toCanvas(),
  };
});

export function buildKeepPieceGrid(id: string): PixelGrid {
  return drawKeepPieceById(id);
}

export function buildKeepPiecesSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(KEEP_SHEET_W, KEEP_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(KEEP_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const piece of ENV_KEEP_PIECES) {
    const pg = drawKeepPieceById(piece.id);
    for (let y = 0; y < KEEP_PIECE_SIZE; y++) {
      for (let x = 0; x < KEEP_PIECE_SIZE; x++) {
        const i = (y * KEEP_PIECE_SIZE + x) * 4;
        if (pg.data[i + 3] === 0) continue;
        sheet.set(piece.sheetX + x, piece.sheetY + y, [
          pg.data[i],
          pg.data[i + 1],
          pg.data[i + 2],
          pg.data[i + 3],
        ]);
      }
    }
  }
  return sheet;
}

export function makeKeepPiecesSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildKeepPiecesSheetGrid(bgMode).toCanvas();
}

export function buildKeepPiecesMetadata() {
  return {
    pack: 'MAGIC & MACHINES — 2.5D Environment Pieces & Ground Connectors (Castle Keep Wall)',
    version: '4.0.0',
    theme: '2.5D Board-Facing Castle Keep Architecture + Hex-Gap Ground Fillers',
    boardTarget: {
      rows: 7,
      cols: 9,
      orientation: 'landscape',
      hexOrientation: 'pointy-top',
      facing: 'east onto board',
      hexOverlap: 'none — ground-only pieces fill gaps beneath/between hexes without covering tiles',
    },
    style: {
      projection: '2.5D 3/4 top-down oblique, light from top-left, gatehouse facing east',
      outlines: 'none — integrated directly into olive-moss terrain',
      sandstoneHex: ['#5E5648', '#8A7F6A', '#A69B84'],
      oliveBlendHex: ['#3D3F2F', '#464935'],
      goldAccentHex: '#E0B050',
      bannerBlueHex: '#3A5BA0',
      woodHex: '#6B4A2E',
      units: 'none',
      text: 'none',
      maxColors: 16,
      paletteCount: KEEP_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: KEEP_SHEET_W,
      height: KEEP_SHEET_H,
      layout: `${KEEP_COLS}x${KEEP_ROWS}`,
      cellSize: { width: KEEP_PIECE_SIZE, height: KEEP_PIECE_SIZE },
      margin: ENV_SHEET_MARGIN,
      gap: ENV_SHEET_GAP,
      backgroundHex: '#000000',
    },
    frames: undefined,
    pieces: ENV_KEEP_PIECES.map((t) => ({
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

export function getGatehouseFramesForMode(mode: GatehouseAnimMode): EnvTileDef[] {
  const effMode: GatehouseAnimMode = mode === 'closed' ? 'opening' : mode;
  const labelMap: Record<Exclude<GatehouseAnimMode, 'closed'>, string> = {
    opening: 'Gate Opening',
    open: 'Open Active Loop',
    closing: 'Gate Closing',
  };
  const descMap: Record<Exclude<GatehouseAnimMode, 'closed'>, string[]> = {
    opening: [
      'Frame 1/8: Closed warm brown double oak gate before units muster.',
      'Frame 2/8: Iron-gold gate bolts retract as warm amber torchlight leaks through the seam.',
      'Frame 3/8: Double oak doors part slightly and the iron portcullis starts lifting.',
      'Frame 4/8: Gate wings swing open halfway, pouring golden courtyard glow onto the cobble road.',
      'Frame 5/8: Oak leaves tuck wide (~75% open), illuminating the causeway cobblestones.',
      'Frame 6/8: Doors ~92% open; banner snaps upward in the draft across the lit threshold.',
      'Frame 7/8: Gatehouse wide open with raised portcullis tips and blazing amber entryway.',
      'Frame 8/8: Fully open ready state for allied units to march out into formation.',
    ],
    open: Array.from(
      { length: 8 },
      (_, i) =>
        `Frame ${i + 1}/8: Open Gate Loop — retracted oak doors, raised portcullis teeth, pulsing golden interior hall, spilling threshold light & shimmering embers.`
    ),
    closing: [
      'Frame 1/8: Fully open gatehouse with glowing golden courtyard threshold.',
      'Frame 2/8: Iron portcullis begins lowering as oak doors swing inward.',
      'Frame 3/8: Double doors ~40% closed, portcullis teeth descending across arch.',
      'Frame 4/8: Doors ~70% closed, narrowing golden hall light to a thin corridor strip.',
      'Frame 5/8: Doors ~90% shut with a final hairline amber gleam at the center seam.',
      'Frame 6/8: Slam impact! Oak doors lock shut as sandstone dust puffs rise off the step.',
      'Frame 7/8: Dust puffs drift over the causeway road as twin wall torches settle.',
      'Frame 8/8: Back to the closed dormant gatehouse with locked gold cross-latch.',
    ],
  };

  return Array.from({ length: GATEHOUSE_FRAMES }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `castle_gate_${effMode}_f0${num}`,
      index: num,
      row: 0,
      col: idx,
      sheetX: idx * KEEP_PIECE_SIZE,
      sheetY: 0,
      width: KEEP_PIECE_SIZE,
      height: KEEP_PIECE_SIZE,
      group: 'plain',
      groupLabel: `Row 1 · Castle Gatehouse ${labelMap[effMode]} (Frames 1–8)`,
      name: `0${num} · Castle Gatehouse (${labelMap[effMode]}) ${num}/8`,
      shortLabel: `Frame ${num}`,
      ashRatio: 0,
      accentHex: '#E0B050',
      description: descMap[effMode][idx],
      drawFn: () => drawGatehouseStateCanvas(effMode, idx),
    };
  });
}

export function makeGatehouseStateSheet(
  mode: GatehouseAnimMode,
  bgMode: EnvSheetBgMode = 'black'
): HTMLCanvasElement {
  const effMode: GatehouseAnimMode = mode === 'closed' ? 'opening' : mode;
  const sheet = new PixelGrid(GATEHOUSE_SHEET_W, GATEHOUSE_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(KEEP_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (let idx = 0; idx < GATEHOUSE_FRAMES; idx++) {
    const pg = drawGatehouseStateGrid(effMode, idx);
    const ox = idx * KEEP_PIECE_SIZE;
    for (let y = 0; y < KEEP_PIECE_SIZE; y++) {
      for (let x = 0; x < KEEP_PIECE_SIZE; x++) {
        const i = (y * KEEP_PIECE_SIZE + x) * 4;
        if (pg.data[i + 3] === 0) continue;
        sheet.set(ox + x, y, [pg.data[i], pg.data[i + 1], pg.data[i + 2], pg.data[i + 3]]);
      }
    }
  }
  return sheet.toCanvas();
}

export function buildGatehouseMetadata(mode: GatehouseAnimMode = 'opening') {
  const effMode: GatehouseAnimMode = mode === 'closed' ? 'opening' : mode;
  const frames = getGatehouseFramesForMode(effMode);
  return {
    pack: `MAGIC & MACHINES — Castle Keep Gatehouse Animation Sheet (${effMode} · 8×1)`,
    version: '1.0.0',
    object: `2.5D East-Facing Castle Gatehouse (${effMode})`,
    animation: {
      mode: effMode,
      loopType: effMode === 'open' ? 'seamless open loop' : `${effMode} transition`,
      frames: GATEHOUSE_FRAMES,
      layout: '8x1 single row left-to-right',
      fpsRecommended: 8,
    },
    sheet: {
      width: GATEHOUSE_SHEET_W,
      height: GATEHOUSE_SHEET_H,
      layout: '8x1',
      cellSize: { width: KEEP_PIECE_SIZE, height: KEEP_PIECE_SIZE },
      margin: 0,
      gap: 0,
      backgroundHex: '#000000',
    },
    frames: frames.map((f) => ({
      index: f.index,
      id: f.id,
      name: f.name,
      x: f.sheetX,
      y: f.sheetY,
      width: f.width,
      height: f.height,
    })),
  };
}
