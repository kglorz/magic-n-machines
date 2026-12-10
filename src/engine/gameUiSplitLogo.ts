/**
 * Procedural Pixel Art Split Game Logo Icon (Arcane Orb | Void Crimson Eye)
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly 15 flat asset colors (+ #000000 black sheet bg = 16 max!)
 * - 3 versions arranged in one horizontal row on black (148×80 native):
 *     1. 64×64 Main Game Icon (thick navy outline, gold/violet left ring + arcane orb & rune star | charcoal right ring + void & crimson eye + seam sparks)
 *     2. 32×32 Medium Icon
 *     3. 16×16 Micro Icon (hand-crafted pixel-by-pixel for 16px readability)
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_SPLIT_MARGIN = 8;
export const UI_SPLIT_GAP = 10;
export const UI_SPLIT_MAX_H = 64;
export const UI_SPLIT_SHEET_W = UI_SPLIT_MARGIN * 2 + (64 + 32 + 16) + UI_SPLIT_GAP * 2; // 148px
export const UI_SPLIT_SHEET_H = UI_SPLIT_MARGIN * 2 + UI_SPLIT_MAX_H; // 80px

export type SplitLogoVariantId = 'icon_64' | 'icon_32' | 'icon_16';

export interface SplitLogoVariantDef {
  id: SplitLogoVariantId;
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

export interface SplitLogoSwatch {
  name: string;
  hex: string;
  role: string;
}

const x64 = UI_SPLIT_MARGIN;
const x32 = x64 + 64 + UI_SPLIT_GAP;
const x16 = x32 + 32 + UI_SPLIT_GAP;

/* ============================================================================
 *  PALETTE (Strictly 15 asset colors + #000000 sheet black = 16 max!)
 * ============================================================================ */

export const SPLIT_LOGO_PAL = {
  outline: hex('#1B1830'),     // 1. O — Dark navy perimeter outline & center split line
  voidLeft: hex('#14102A'),    // 2. V — Deep violet interior background (left)
  voidRight: hex('#16142A'),   // 3. A — Black-void interior background (right)
  violet: hex('#3B3360'),      // 4. U — Deep violet left ring
  gold: hex('#E0B050'),        // 5. G — Gold trim & rune star (left)
  goldBright: hex('#FFE699'),  // 6. Y — Bright gold star arms & seam sparks
  orbRim: hex('#6E56C4'),      // 7. E — Lavender-indigo orb edge
  orbBody: hex('#B8A0FF'),     // 8. B — Glowing lavender-blue arcane orb
  whiteGold: hex('#FFF4D2'),   // 9. W — Warm white-gold star core, orb highlight & bright sparks
  charDark: hex('#22222C'),    // 10. D — Near-black charcoal right ring
  charLight: hex('#3A3A48'),   // 11. C — Charcoal upper/plate bevel (right)
  crimsonDark: hex('#9E1324'), // 12. K — Deep crimson outer eye rim
  crimson: hex('#FF2A3A'),     // 13. R — Glowing crimson-red eye
  crimsonGlow: hex('#FF6E7A'), // 14. F — Crimson inner pupil flare & red seam spark
  pupil: hex('#FFD6DC'),       // 15. P — White-pink vertical pupil slit & eye highlight
  sheetBlack: hex('#000000'),  // 16. Pure black sheet background ONLY
} as const;

export const SPLIT_LOGO_SWATCHES: SplitLogoSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Outer ring outline & vertical split seam' },
  { name: 'Violet Void', hex: '#14102A', role: 'Left arcane interior background' },
  { name: 'Abyss Void', hex: '#16142A', role: 'Right crimson-eye void' },
  { name: 'Deep Violet', hex: '#3B3360', role: 'Left badge ring body' },
  { name: 'Arcane Gold', hex: '#E0B050', role: 'Left gold trim & rune star' },
  { name: 'Gold Spark', hex: '#FFE699', role: 'Rune star inner & seam sparks' },
  { name: 'Orb Rim', hex: '#6E56C4', role: 'Arcane orb perimeter rim' },
  { name: 'Arcane Orb', hex: '#B8A0FF', role: 'Glowing lavender-blue orb' },
  { name: 'Warm Core', hex: '#FFF4D2', role: 'Orb highlight, star core & spark core' },
  { name: 'Charcoal Deep', hex: '#22222C', role: 'Right charcoal ring fill' },
  { name: 'Charcoal Light', hex: '#3A3A48', role: 'Right charcoal rim & plate bevel' },
  { name: 'Crimson Rim', hex: '#9E1324', role: 'Crimson eye outer lid' },
  { name: 'Crimson Eye', hex: '#FF2A3A', role: 'Glowing crimson eye iris' },
  { name: 'Eye Flare', hex: '#FF6E7A', role: 'Inner pupil glow & red spark' },
  { name: 'White-Pink Pupil', hex: '#FFD6DC', role: 'Vertical eye slit & catchlight' },
];

const CHAR_COLOR: Record<string, ColorRGBA> = {
  O: SPLIT_LOGO_PAL.outline,
  V: SPLIT_LOGO_PAL.voidLeft,
  A: SPLIT_LOGO_PAL.voidRight,
  U: SPLIT_LOGO_PAL.violet,
  G: SPLIT_LOGO_PAL.gold,
  Y: SPLIT_LOGO_PAL.goldBright,
  E: SPLIT_LOGO_PAL.orbRim,
  B: SPLIT_LOGO_PAL.orbBody,
  W: SPLIT_LOGO_PAL.whiteGold,
  D: SPLIT_LOGO_PAL.charDark,
  C: SPLIT_LOGO_PAL.charLight,
  K: SPLIT_LOGO_PAL.crimsonDark,
  R: SPLIT_LOGO_PAL.crimson,
  F: SPLIT_LOGO_PAL.crimsonGlow,
  P: SPLIT_LOGO_PAL.pupil,
};

/* ============================================================================
 *  1. 64 × 64 SPLIT GAME ICON (Chunky square-pixel badge)
 * ============================================================================ */

function buildSplitLogo64(): PixelGrid {
  const size = 64;
  const g = new PixelGrid(size, size);
  const P = SPLIT_LOGO_PAL;

  const cx = 31.5;
  const cy = 31.5;
  const rOutline = 30.2; // Thick 2px dark navy perimeter (#1B1830)
  const rOut = 28.0;
  const rIn = 18.6;

  // Step 1: Base round badge split cleanly left (x <= 30) vs right (x >= 33) + center seam (x = 31..32)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > rOutline) continue;

      // Thick dark navy perimeter outline
      if (dist > rOut) {
        g.set(x, y, P.outline);
        continue;
      }

      // Clean vertical split line down the exact middle (x = 31, 32)
      if (x === 31 || x === 32) {
        g.set(x, y, P.outline);
        continue;
      }

      const isLeft = x < 31;

      if (isLeft) {
        // LEFT HALF: Gold & Deep Violet Ring + Deep Violet Interior Void
        if (dist <= rIn) {
          if (rIn - dist < 1.8) {
            g.set(x, y, P.gold);
          } else {
            g.set(x, y, P.voidLeft);
          }
        } else {
          if (rOut - dist < 2.2) {
            g.set(x, y, P.gold);
          } else {
            // Chunky stepped gold rune accents on left ring (10 o'clock & 8 o'clock)
            const ang = Math.atan2(-dx, -dy); // radians clockwise from top-left
            if (Math.abs(ang - Math.PI * 0.35) < 0.09 || Math.abs(ang - Math.PI * 0.68) < 0.09) {
              g.set(x, y, dist > rIn + 3.5 && dist < rOut - 3.5 ? P.gold : P.violet);
            } else {
              g.set(x, y, P.violet);
            }
          }
        }
      } else {
        // RIGHT HALF: Near-Black Charcoal Ring + Black Abyss Void
        if (dist <= rIn) {
          if (rIn - dist < 1.5) {
            g.set(x, y, P.outline);
          } else {
            g.set(x, y, P.voidRight);
          }
        } else {
          const diag = dx + dy;
          if (rOut - dist < 2.0) {
            g.set(x, y, diag < 8 ? P.charLight : P.charDark);
          } else if (dist - rIn < 1.6) {
            g.set(x, y, P.charDark);
          } else {
            // Subtle charcoal armored plate cuts at 2 o'clock & 4 o'clock
            const ang = Math.atan2(dx, -dy);
            if (Math.abs(ang - Math.PI * 0.35) < 0.06 || Math.abs(ang - Math.PI * 0.68) < 0.06) {
              g.set(x, y, P.outline);
            } else {
              g.set(x, y, diag < 0 ? P.charLight : P.charDark);
            }
          }
        }
      }
    }
  }

  // Step 2: Left Half — Glowing Lavender-Blue Arcane Orb with Gold Rune Star
  const rOrb = 13.6;
  for (let y = 16; y <= 47; y++) {
    for (let x = 16; x <= 30; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > rOrb) continue;

      if (rOrb - dist < 2.1) {
        g.set(x, y, P.orbRim);
      } else {
        g.set(x, y, P.orbBody);
      }
    }
  }

  // Gold 8-point rune star on the left half of the orb
  for (let y = 19; y <= 44; y++) {
    for (let x = 18; x <= 30; x++) {
      const adx = Math.abs(x - cx);
      const ady = Math.abs(y - cy);
      const dist = Math.hypot(adx, ady);

      const onCardinal = (ady <= 1.1 && adx <= 10.2) || (adx <= 1.8 && ady <= 10.2);
      const onDiag = Math.abs(adx - ady) <= 1.15 && adx <= 7.2 && ady <= 7.2;

      if (dist <= 3.6) {
        g.set(x, y, P.whiteGold);
      } else if (onCardinal || onDiag) {
        g.set(x, y, dist <= 6.8 ? P.goldBright : P.gold);
      }
    }
  }

  // Crisp 3×3 top-left orb specular highlight + 2 crisp void sparkles on left background
  g.rect(22, 23, 3, 3, P.whiteGold);
  g.set(24, 25, P.orbBody); // notched corner for round pixel highlight
  g.rect(18, 18, 2, 2, P.goldBright);
  g.rect(19, 43, 2, 2, P.orbBody);

  // Step 3: Right Half — Glowing Crimson-Red Eye with White-Pink Pupil
  const rx = 15.8;
  const ry = 10.4;
  for (let y = 19; y <= 44; y++) {
    for (let x = 33; x <= 49; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const nx = Math.abs(dx) / rx;
      if (nx > 1) continue;
      const maxDy = ry * (1 - nx * nx);
      const ady = Math.abs(dy);
      if (ady > maxDy) continue;

      const edgeDist = maxDy - ady;
      if (edgeDist < 1.8) {
        g.set(x, y, P.crimsonDark);
      } else if (Math.abs(dx) <= 4.2 && ady <= 6.8) {
        g.set(x, y, P.crimsonGlow);
      } else {
        g.set(x, y, P.crimson);
      }
    }
  }

  // Vertical white-pink slit pupil right along the right edge of center seam (x = 33..34, y = 24..39)
  for (let y = 24; y <= 39; y++) {
    const t = Math.abs(y - cy) / 7.5;
    const maxX = t > 0.72 ? 33 : 34;
    for (let x = 33; x <= maxX; x++) {
      g.set(x, y, P.pupil);
    }
  }
  // Crisp highlight on right eye iris
  g.rect(36, 26, 2, 2, P.pupil);

  // Step 4: Crisp square spark pixels crackling along the clean vertical split seam (x = 31..32)
  g.rect(31, 9, 2, 2, P.goldBright);
  g.rect(31, 17, 2, 2, P.orbBody);
  g.rect(31, 30, 2, 4, P.whiteGold);
  g.set(30, 31, P.whiteGold);
  g.set(33, 31, P.crimsonGlow);
  g.rect(31, 45, 2, 2, P.crimsonGlow);
  g.rect(31, 53, 2, 2, P.goldBright);

  return g;
}

/* ============================================================================
 *  2. 32 × 32 SPLIT GAME ICON
 * ============================================================================ */

function buildSplitLogo32(): PixelGrid {
  const size = 32;
  const g = new PixelGrid(size, size);
  const P = SPLIT_LOGO_PAL;

  const cx = 15.5;
  const cy = 15.5;
  const rOutline = 15.0;
  const rOut = 13.7;
  const rIn = 9.3;

  // Step 1: Badge silhouette + split rings + split voids
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > rOutline) continue;

      if (dist > rOut) {
        g.set(x, y, P.outline);
        continue;
      }

      if (x === 15 || x === 16) {
        g.set(x, y, P.outline);
        continue;
      }

      if (x < 15) {
        if (dist <= rIn) {
          g.set(x, y, rIn - dist < 1.1 ? P.gold : P.voidLeft);
        } else {
          g.set(x, y, rOut - dist < 1.3 ? P.gold : P.violet);
        }
      } else {
        if (dist <= rIn) {
          g.set(x, y, rIn - dist < 1.0 ? P.outline : P.voidRight);
        } else {
          const diag = dx + dy;
          if (rOut - dist < 1.2) {
            g.set(x, y, diag < 4 ? P.charLight : P.charDark);
          } else {
            g.set(x, y, diag < 0 ? P.charLight : P.charDark);
          }
        }
      }
    }
  }

  // Step 2: Left Arcane Orb + Gold Rune Star
  const rOrb = 6.7;
  for (let y = 8; y <= 23; y++) {
    for (let x = 8; x <= 14; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > rOrb) continue;
      g.set(x, y, rOrb - dist < 1.2 ? P.orbRim : P.orbBody);
    }
  }

  // Gold rune star inside left half of orb
  for (let y = 10; y <= 21; y++) {
    for (let x = 9; x <= 14; x++) {
      const adx = Math.abs(x - cx);
      const ady = Math.abs(y - cy);
      const dist = Math.hypot(adx, ady);
      const onCard = (ady <= 0.65 && adx <= 4.8) || (adx <= 1.6 && ady <= 4.8);
      const onDiag = Math.abs(adx - ady) <= 0.7 && adx <= 3.6 && ady <= 3.6;
      if (dist <= 2.2) {
        g.set(x, y, P.whiteGold);
      } else if (onCard || onDiag) {
        g.set(x, y, dist <= 3.4 ? P.goldBright : P.gold);
      }
    }
  }
  // Top-left orb highlight & tiny void sparkle
  g.rect(10, 11, 2, 2, P.whiteGold);
  g.set(9, 9, P.goldBright);

  // Step 3: Right Crimson Eye + White-Pink Pupil
  const rx = 8.1;
  const ry = 5.3;
  for (let y = 10; y <= 21; y++) {
    for (let x = 17; x <= 24; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const nx = Math.abs(dx) / rx;
      if (nx > 1) continue;
      const maxDy = ry * (1 - nx * nx);
      const ady = Math.abs(dy);
      if (ady > maxDy) continue;

      if (maxDy - ady < 1.05) {
        g.set(x, y, P.crimsonDark);
      } else if (Math.abs(dx) <= 2.6 && ady <= 3.6) {
        g.set(x, y, P.crimsonGlow);
      } else {
        g.set(x, y, P.crimson);
      }
    }
  }
  // White-pink pupil slit + highlight
  g.rect(17, 13, 1, 6, P.pupil);
  g.set(19, 13, P.pupil);

  // Step 4: Small sparks along vertical split line (x = 15..16)
  g.set(15, 5, P.goldBright);
  g.set(16, 9, P.orbBody);
  g.rect(15, 15, 2, 2, P.whiteGold);
  g.set(15, 22, P.crimsonGlow);
  g.set(16, 26, P.goldBright);

  return g;
}

/* ============================================================================
 *  3. 16 × 16 SPLIT GAME ICON (Hand-crafted pixel-by-pixel for 16px readability)
 * ============================================================================ */

const BM_SPLIT_16: readonly string[] = [
  '.....OOOOOO.....',
  '...OOGGOOCCOO...',
  '..OGUUUOOCCDDO..',
  '.OGUVVVYOAAADCO.',
  '.OGUVBEOAAKRDDO.',
  'OGUVBGBOPRRRKDDO',
  'OGUVWBGOPRWRRDCO',
  'OGUBBGGWWPRRRDCO',
  'OGUBBGGWWPRRRDCO',
  'OGUVBBGOPRRRKDDO',
  'OGUVBGBOKRRRKDDO',
  '.OGUVBEOAAKKDDO.',
  '.OGUVVVYOAAADCO.',
  '..OGUUUOOCCDDO..',
  '...OOGGOOCCOO...',
  '.....OOOOOO.....',
];

function buildSplitLogo16(): PixelGrid {
  const g = new PixelGrid(16, 16);
  for (let y = 0; y < 16; y++) {
    const row = BM_SPLIT_16[y];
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
 *  REGISTRY, CACHING & SHEET BUILDER (3 versions in a row: 64×64, 32×32, 16×16)
 * ============================================================================ */

const splitVariantCache = new Map<SplitLogoVariantId, HTMLCanvasElement>();

function renderSplitVariant(id: SplitLogoVariantId): HTMLCanvasElement {
  const hit = splitVariantCache.get(id);
  if (hit) return hit;

  const pg =
    id === 'icon_64'
      ? buildSplitLogo64()
      : id === 'icon_32'
        ? buildSplitLogo32()
        : buildSplitLogo16();

  const c = pg.toCanvas();
  splitVariantCache.set(id, c);
  return c;
}

export const GAME_UI_SPLIT_LOGO_VARIANTS: SplitLogoVariantDef[] = [
  {
    id: 'icon_64',
    index: 1,
    name: '64×64 Split Game Icon',
    shortLabel: '64×64 Main',
    width: 64,
    height: 64,
    sheetX: x64,
    sheetY: UI_SPLIT_MARGIN,
    details:
      'Primary 64×64 split round emblem: left glowing lavender-blue arcane orb & gold rune star in a gold-trimmed deep violet ring | right glowing crimson-red eye with white-pink pupil in a near-black charcoal ring, joined by a crisp vertical seam with bright sparks.',
    drawFn: () => renderSplitVariant('icon_64'),
  },
  {
    id: 'icon_32',
    index: 2,
    name: '32×32 Split Game Icon',
    shortLabel: '32×32 Medium',
    width: 32,
    height: 32,
    sheetX: x32,
    sheetY: UI_SPLIT_MARGIN + (UI_SPLIT_MAX_H - 32) / 2,
    details:
      'Medium 32×32 version preserving the split gold/violet & charcoal rings, lavender-blue arcane orb + gold star, crimson eye + vertical pupil, and seam sparks.',
    drawFn: () => renderSplitVariant('icon_32'),
  },
  {
    id: 'icon_16',
    index: 3,
    name: '16×16 Split Game Icon',
    shortLabel: '16×16 Micro',
    width: 16,
    height: 16,
    sheetX: x16,
    sheetY: UI_SPLIT_MARGIN + (UI_SPLIT_MAX_H - 16) / 2,
    details:
      'Hand-crafted 16×16 micro icon engineered for razor-sharp native favicon/taskbar readability with split gold/violet and charcoal halves, glowing orb, crimson eye, and spark seam.',
    drawFn: () => renderSplitVariant('icon_16'),
  },
];

const splitSheetCache = new Map<string, HTMLCanvasElement>();

export function makeGameUiSplitLogoSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const hit = splitSheetCache.get(bgMode);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_SPLIT_SHEET_W, UI_SPLIT_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(SPLIT_LOGO_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(SPLIT_LOGO_PAL.voidLeft);
  }

  for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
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
  splitSheetCache.set(bgMode, canvas);
  return canvas;
}

export function buildGameUiSplitLogoMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_split_game_icon',
      layout: 'horizontal_3_sizes',
      sheetWidth: UI_SPLIT_SHEET_W,
      sheetHeight: UI_SPLIT_SHEET_H,
      margin: UI_SPLIT_MARGIN,
      gapX: UI_SPLIT_GAP,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    variants: GAME_UI_SPLIT_LOGO_VARIANTS.map((v) => ({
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
