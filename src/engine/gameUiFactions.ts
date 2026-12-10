/**
 * Procedural Pixel Art Faction Emblem Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly <= 16 flat colors per sheet (including #000000 black bg)
 * - 4 versions arranged in one horizontal row on black (182×80 native):
 *     1. 32×32 Standard Badge
 *     2. 16×16 Compact Badge (hand-crafted for 16px readability)
 *     3. 64×64 Detailed Badge (ring plates / engraved runes)
 *     4. 24×24 Core Symbol Only (no ring)
 *
 * Supports two faction crests:
 *   - 'arcane'   : Deep-violet (#3B3360) & gold (#E0B050) ring, 4-pt star, #14102A void, #B8A0FF arcane orb + 8-pt rune star
 *   - 'void_eye' : Charcoal ring (#22222C..#3A3A48), crown spike, #16142A void, #FF2A3A crimson eye
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_FAC_MARGIN = 8;
export const UI_FAC_GAP = 10;
export const UI_FAC_MAX_H = 64;
export const UI_FAC_SHEET_W = UI_FAC_MARGIN * 2 + (32 + 16 + 64 + 24) + UI_FAC_GAP * 3; // 182px
export const UI_FAC_SHEET_H = UI_FAC_MARGIN * 2 + UI_FAC_MAX_H; // 80px

export type FactionEmblemFaction = 'arcane' | 'void_eye';
export type FactionEmblemVariantId = 'badge_32' | 'badge_16' | 'badge_64' | 'core_24';

export interface FactionEmblemVariantDef {
  faction: FactionEmblemFaction;
  id: FactionEmblemVariantId;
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

export interface FactionSwatch {
  name: string;
  hex: string;
  role: string;
}

const x32 = UI_FAC_MARGIN;
const x16 = x32 + 32 + UI_FAC_GAP;
const x64 = x16 + 16 + UI_FAC_GAP;
const x24 = x64 + 64 + UI_FAC_GAP;

/* ============================================================================
 *  SHARED PIXEL HELPERS
 * ============================================================================ */

function applyOutline(g: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(g.data);
  const isOpaque = (xx: number, yy: number) =>
    xx >= 0 && yy >= 0 && xx < g.w && yy < g.h && copy[(yy * g.w + xx) * 4 + 3] > 0;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (isOpaque(x, y)) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        g.set(x, y, outlineCol);
      }
    }
  }
}

function buildFromBitmap(
  rows: readonly string[],
  w: number,
  h: number,
  charMap: Record<string, ColorRGBA>,
  outlineCol: ColorRGBA
): PixelGrid {
  const g = new PixelGrid(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = charMap[ch];
      if (col) g.set(x, y, col);
    }
  }
  applyOutline(g, outlineCol);
  return g;
}

/* ============================================================================
 *  FACTION 1: ARCANE ORB (#3B3360 + #E0B050 ring, #14102A void, #B8A0FF orb)
 * ============================================================================ */

export const ARCANE_EMBLEM_PAL = {
  outline: hex('#1B1830'),       // 1. O — Dark navy outline
  void: hex('#14102A'),          // 2. V — Deep navy-purple void
  violetShadow: hex('#2A2246'),  // 3. S — Violet ring shadow & rune groove
  violet: hex('#3B3360'),        // 4. U — Deep violet ring body (#3B3360)
  violetLight: hex('#524782'),   // 5. L — Violet upper bevel
  goldShadow: hex('#A87B2C'),    // 6. D — Antique gold trim shadow
  gold: hex('#E0B050'),          // 7. G — Arcane gold trim & 4-pt star (#E0B050)
  goldBright: hex('#FFE699'),    // 8. Y — Star core & warm gold sparkle
  orbDeep: hex('#6E56C4'),       // 9. E — Lavender outer orb rim
  orbBody: hex('#B8A0FF'),       // 10. B — Bright lavender-blue orb (#B8A0FF)
  orbHalo: hex('#D8C8FF'),       // 11. H — Inner halo around rune star
  whiteGold: hex('#FFF4D2'),     // 12. C — Warm white-gold center & 8-pt star
  highlight: hex('#FFFFFF'),     // 13. W — Top-left highlight & crisp sparkles
  sheetBlack: hex('#000000'),    // 14. Sheet black bg only
} as const;

const ARCANE_CHAR_COLOR: Record<string, ColorRGBA> = {
  O: ARCANE_EMBLEM_PAL.outline,
  V: ARCANE_EMBLEM_PAL.void,
  S: ARCANE_EMBLEM_PAL.violetShadow,
  U: ARCANE_EMBLEM_PAL.violet,
  L: ARCANE_EMBLEM_PAL.violetLight,
  D: ARCANE_EMBLEM_PAL.goldShadow,
  G: ARCANE_EMBLEM_PAL.gold,
  Y: ARCANE_EMBLEM_PAL.goldBright,
  E: ARCANE_EMBLEM_PAL.orbDeep,
  B: ARCANE_EMBLEM_PAL.orbBody,
  H: ARCANE_EMBLEM_PAL.orbHalo,
  C: ARCANE_EMBLEM_PAL.whiteGold,
  W: ARCANE_EMBLEM_PAL.highlight,
};

export const ARCANE_EMBLEM_SWATCHES: FactionSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset perimeter outline' },
  { name: 'Abyssal Void', hex: '#14102A', role: 'Deep navy-purple interior' },
  { name: 'Violet Shadow', hex: '#2A2246', role: 'Ring shade & rune carvings' },
  { name: 'Deep Violet', hex: '#3B3360', role: 'Primary ring body' },
  { name: 'Violet Bevel', hex: '#524782', role: 'Upper ring catch-light' },
  { name: 'Gold Shadow', hex: '#A87B2C', role: 'Lower gold trim' },
  { name: 'Arcane Gold', hex: '#E0B050', role: 'Ring trim & 4-point star' },
  { name: 'Light Gold', hex: '#FFE699', role: 'Star glint & void sparks' },
  { name: 'Orb Rim', hex: '#6E56C4', role: 'Lavender orb edge' },
  { name: 'Arcane Lavender', hex: '#B8A0FF', role: 'Glowing orb body' },
  { name: 'Inner Halo', hex: '#D8C8FF', role: 'Core glow transition' },
  { name: 'Warm White-Gold', hex: '#FFF4D2', role: '8-point star & orb center' },
  { name: 'Pure Specular', hex: '#FFFFFF', role: 'Top-left highlight' },
];

// 2. 16×16 Compact Arcane Badge (hand-crafted for crisp 16px readability)
const BM_ARCANE_16: readonly string[] = [
  '.......YY.......',
  '......GYYG......',
  '....GGGGGGGG....',
  '...GLLUUUUUDG...',
  '..GLVVVVVVVVDG..',
  '.GUVVVEEEEVVVDG.',
  '.GUVVEWBBEVVVDG.',
  '.GUVVEBCCEBYVDG.',
  '.GUVVEBCCEBYVDG.',
  '.DUVVVEBBEVVVDG.',
  '.DUVVYEEEEVVVDG.',
  '..DUVVVVVVVVDG..',
  '...DSSSSSSSSG...',
  '....DDDDDDDD....',
  '................',
  '................',
];

// 4. 24×24 Arcane Orb Only (no ring, 8-pt rune star inside, top-left highlight, sparkles around orb)
const BM_ARCANE_ORB_24: readonly string[] = [
  '........................',
  '........................',
  '.........EEEEEE.........',
  '.......EEBBBBBBEE.......',
  '.....EEBBBBBBBBBBEE.....',
  '....EBWWBBBBHHBBBBBE....',
  '...EBWWWBBBHHCHBBBYYE...',
  '...EBBBBHBBHCHBBBHYYE...',
  '..EBBBBBCHHHCHHHCBBBBE..',
  '..EBBBBHHCCCHCCCHHBBBE..',
  '..EBBBBHCCCCCCCCCHBBBE..',
  '..EBBBHCCCCCCCCCCCHBBE..',
  '..EBBBHCCCCCCCCCCCHBBE..',
  '..EBBBBHCCCCCCCCCHBBBE..',
  '..EBBBBHHCCCHCCCHHBBBE..',
  '..EBBBBBCHHHCHHHCBBBBE..',
  '...EBBBBHBBHCHBBBHBBEE..',
  '...EBBBBBBBHHCHBBBBBE...',
  '....EBBBBBBBHHBBBBBE....',
  '.....EEBBBBBBBBBBEE.....',
  '.......EEBBBBBBEE.......',
  '.........EEEEEE.........',
  '........................',
  '........................',
];

function drawFourPointStar(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  const minX = Math.floor(cx - rx);
  const maxX = Math.ceil(cx + rx);
  const minY = Math.floor(cy - ry);
  const maxY = Math.ceil(cy + ry);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const nx = Math.abs(x - cx) / rx;
      const ny = Math.abs(y - cy) / ry;
      // Concave astroid diamond silhouette
      if (Math.sqrt(nx) + Math.sqrt(ny) <= 1.05 || (nx + ny <= 0.45)) {
        const distC = Math.hypot(x - cx, y - cy);
        if (distC <= 0.95) {
          g.set(x, y, ARCANE_EMBLEM_PAL.whiteGold);
        } else if (distC <= Math.min(rx, ry) * 0.45) {
          g.set(x, y, ARCANE_EMBLEM_PAL.goldBright);
        } else if (x - cx + (y - cy) > 1.2) {
          g.set(x, y, ARCANE_EMBLEM_PAL.goldShadow);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.gold);
        }
      }
    }
  }
}

function drawArcaneOrb(
  g: PixelGrid,
  cx: number,
  cy: number,
  radius: number,
  starLong: number,
  starDiag: number,
  hlOffsetX: number,
  hlOffsetY: number,
  hlSize: number
): void {
  const minX = Math.floor(cx - radius - 1);
  const maxX = Math.ceil(cx + radius + 1);
  const minY = Math.floor(cy - radius - 1);
  const maxY = Math.ceil(cy + radius + 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;

      if (radius - dist < 1.15) {
        g.set(x, y, ARCANE_EMBLEM_PAL.orbDeep);
      } else if (dist <= radius * 0.46) {
        g.set(x, y, ARCANE_EMBLEM_PAL.orbHalo);
      } else {
        g.set(x, y, ARCANE_EMBLEM_PAL.orbBody);
      }
    }
  }

  // Glowing 8-point rune star inside the orb (4 cardinal + 4 diagonal arms)
  const coreR = radius >= 9 ? 2.1 : 1.3;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const adx = Math.abs(x - cx);
      const ady = Math.abs(y - cy);
      const dist = Math.hypot(adx, ady);

      const onCardinal =
        (adx <= 0.65 && ady <= starLong) || (ady <= 0.65 && adx <= starLong);
      const onDiagonal =
        Math.abs(adx - ady) <= 0.7 && adx <= starDiag && ady <= starDiag;

      if (dist <= coreR) {
        g.set(x, y, ARCANE_EMBLEM_PAL.whiteGold);
      } else if (onCardinal || onDiagonal) {
        if (dist <= Math.max(starLong, starDiag) * 0.55) {
          g.set(x, y, ARCANE_EMBLEM_PAL.whiteGold);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.goldBright);
        }
      }
    }
  }

  // Crisp top-left specular highlight
  const hx0 = Math.round(cx + hlOffsetX);
  const hy0 = Math.round(cy + hlOffsetY);
  for (let dy = 0; dy < hlSize; dy++) {
    for (let dx = 0; dx < hlSize; dx++) {
      if (hlSize >= 3 && dx === hlSize - 1 && dy === hlSize - 1) continue;
      g.set(hx0 + dx, hy0 + dy, ARCANE_EMBLEM_PAL.highlight);
    }
  }
}

function buildArcaneBadge32(): PixelGrid {
  const size = 32;
  const g = new PixelGrid(size, size);
  const cx = 15.5;
  const cy = 18.0;
  const rOut = 12.4;
  const rIn = 8.4;

  // 1. Deep-violet & gold ring + #14102A void
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= rIn) {
        if (rIn - dist < 0.9) {
          g.set(x, y, dx + dy < 2 ? ARCANE_EMBLEM_PAL.gold : ARCANE_EMBLEM_PAL.goldShadow);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.void);
        }
      } else if (dist <= rOut) {
        const diag = dx + dy;
        if (rOut - dist < 1.1) {
          g.set(x, y, diag < 4 ? ARCANE_EMBLEM_PAL.gold : ARCANE_EMBLEM_PAL.goldShadow);
        } else if (diag < -6) {
          g.set(x, y, ARCANE_EMBLEM_PAL.violetLight);
        } else if (diag > 6) {
          g.set(x, y, ARCANE_EMBLEM_PAL.violetShadow);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.violet);
        }
      }
    }
  }

  // 2. Tiny 4-point gold star on top (y=1..7, centered at cx=15.5, cy=4)
  drawFourPointStar(g, cx, 4.0, 3.3, 3.0);

  // 3. Dark navy outline
  applyOutline(g, ARCANE_EMBLEM_PAL.outline);

  // 4. Large glowing arcane orb + 8-point rune star + top-left highlight
  drawArcaneOrb(g, cx, cy, 5.2, 3.3, 2.2, -3.2, -3.2, 2);

  // 5. Three tiny sparkles around the orb inside the #14102A void
  g.set(10, 13, ARCANE_EMBLEM_PAL.goldBright);
  g.set(22, 16, ARCANE_EMBLEM_PAL.whiteGold);
  g.set(11, 22, ARCANE_EMBLEM_PAL.orbHalo);

  return g;
}

function buildArcaneBadge64(): PixelGrid {
  const size = 64;
  const g = new PixelGrid(size, size);
  const cx = 31.5;
  const cy = 35.5;
  const rOut = 25.8;
  const rIn = 17.4;

  // 1. Thick deep-violet & double gold trim ring + #14102A void
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist <= rIn) {
        if (rIn - dist < 1.3) {
          g.set(x, y, dx + dy < 4 ? ARCANE_EMBLEM_PAL.gold : ARCANE_EMBLEM_PAL.goldShadow);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.void);
        }
      } else if (dist <= rOut) {
        const diag = dx + dy;
        if (rOut - dist < 1.55) {
          g.set(
            x,
            y,
            diag < -12
              ? ARCANE_EMBLEM_PAL.goldBright
              : diag > 12
                ? ARCANE_EMBLEM_PAL.goldShadow
                : ARCANE_EMBLEM_PAL.gold
          );
        } else if (rOut - dist < 2.3) {
          g.set(x, y, ARCANE_EMBLEM_PAL.violetShadow);
        } else if (diag < -14) {
          g.set(x, y, ARCANE_EMBLEM_PAL.violetLight);
        } else if (diag > 14) {
          g.set(x, y, ARCANE_EMBLEM_PAL.violetShadow);
        } else {
          g.set(x, y, ARCANE_EMBLEM_PAL.violet);
        }
      }
    }
  }

  // 2. Engraved arcane runes carved into 6 positions along the deep-violet ring
  const runeAngles = [
    Math.PI / 4,        // NE-ish
    Math.PI / 2,        // E
    (3 * Math.PI) / 4,  // SE
    -(3 * Math.PI) / 4, // SW
    -Math.PI / 2,       // W
    -Math.PI / 4,       // NW
  ];
  const rRune = (rOut + rIn) * 0.5;
  runeAngles.forEach((ang, idx) => {
    const rx = Math.round(cx + Math.sin(ang) * rRune);
    const ry = Math.round(cy - Math.cos(ang) * rRune);
    // Recessed rune glyph with gold/lavender inlay pixels
    g.set(rx, ry - 2, ARCANE_EMBLEM_PAL.gold);
    g.set(rx, ry - 1, ARCANE_EMBLEM_PAL.violetShadow);
    g.set(rx, ry, ARCANE_EMBLEM_PAL.goldBright);
    g.set(rx, ry + 1, ARCANE_EMBLEM_PAL.violetShadow);
    g.set(rx, ry + 2, ARCANE_EMBLEM_PAL.gold);
    if (idx % 2 === 0) {
      g.set(rx - 1, ry - 1, ARCANE_EMBLEM_PAL.gold);
      g.set(rx + 1, ry + 1, ARCANE_EMBLEM_PAL.gold);
    } else {
      g.set(rx - 1, ry, ARCANE_EMBLEM_PAL.gold);
      g.set(rx + 1, ry, ARCANE_EMBLEM_PAL.gold);
    }
  });

  // 3. Sculpted 4-point star crest on top (y=1..12, centered at cx=31.5)
  drawFourPointStar(g, cx, 6.5, 5.8, 5.4);

  // 4. Dark navy outline
  applyOutline(g, ARCANE_EMBLEM_PAL.outline);

  // 5. Large glowing arcane orb + bold 8-point rune star + top-left highlight
  drawArcaneOrb(g, cx, cy, 11.4, 7.6, 5.0, -6.5, -6.5, 3);

  // 6. Three crisp sparkles in the void around the orb
  // Top-left cross sparkle
  g.set(20, 24, ARCANE_EMBLEM_PAL.whiteGold);
  g.set(19, 24, ARCANE_EMBLEM_PAL.goldBright);
  g.set(21, 24, ARCANE_EMBLEM_PAL.goldBright);
  g.set(20, 23, ARCANE_EMBLEM_PAL.goldBright);
  g.set(20, 25, ARCANE_EMBLEM_PAL.goldBright);
  // Right sparkle
  g.set(45, 32, ARCANE_EMBLEM_PAL.whiteGold);
  g.set(45, 31, ARCANE_EMBLEM_PAL.orbHalo);
  g.set(45, 33, ARCANE_EMBLEM_PAL.orbHalo);
  // Bottom-left sparkle
  g.set(22, 46, ARCANE_EMBLEM_PAL.goldBright);
  g.set(23, 46, ARCANE_EMBLEM_PAL.orbHalo);

  return g;
}

function buildArcaneOrb24(): PixelGrid {
  const g = buildFromBitmap(
    BM_ARCANE_ORB_24,
    24,
    24,
    ARCANE_CHAR_COLOR,
    ARCANE_EMBLEM_PAL.outline
  );
  // Add 3 crisp tiny sparkles around the orb outside the dark navy outline
  // Sparkle 1: upper-right small cross
  g.set(20, 4, ARCANE_EMBLEM_PAL.whiteGold);
  g.set(19, 4, ARCANE_EMBLEM_PAL.goldBright);
  g.set(21, 4, ARCANE_EMBLEM_PAL.goldBright);
  g.set(20, 3, ARCANE_EMBLEM_PAL.goldBright);
  g.set(20, 5, ARCANE_EMBLEM_PAL.goldBright);
  // Sparkle 2: left edge glint
  g.set(1, 13, ARCANE_EMBLEM_PAL.whiteGold);
  g.set(1, 12, ARCANE_EMBLEM_PAL.orbHalo);
  // Sparkle 3: lower-right glint
  g.set(20, 19, ARCANE_EMBLEM_PAL.goldBright);
  g.set(21, 19, ARCANE_EMBLEM_PAL.orbHalo);
  return g;
}

/* ============================================================================
 *  FACTION 2: VOID-EYE (#22222C..#3A3A48 ring, crown spike, #16142A, #FF2A3A)
 * ============================================================================ */

export const FACTION_EMBLEM_PAL = {
  outline: hex('#1B1830'),      // 1. O — Dark navy outline
  void: hex('#16142A'),         // 2. V — Solid dark void interior
  charDark: hex('#22222C'),     // 3. D — Charcoal deep shadow
  charMid: hex('#2D2D3A'),      // 4. M — Charcoal midtone ring
  charLight: hex('#3A3A48'),    // 5. L — Charcoal light bevel
  charEdge: hex('#4D4D60'),     // 6. H — Subtle plate/crown edge specular
  crimsonDark: hex('#9E1324'),  // 7. K — Deep crimson outer iris rim
  crimsonMid: hex('#D81E32'),   // 8. C — Crimson iris transition
  crimson: hex('#FF2A3A'),      // 9. R — Glowing crimson-red eye (#FF2A3A)
  crimsonGlow: hex('#FF6E7A'),  // 10. G — Bright crimson inner flare
  pupil: hex('#FFD6DC'),        // 11. P — White-pink vertical pupil
  highlight: hex('#FFF2F5'),    // 12. W — Small top-left specular highlight
  sheetBlack: hex('#000000'),   // 13. Sheet black background ONLY
} as const;

const VOID_CHAR_COLOR: Record<string, ColorRGBA> = {
  O: FACTION_EMBLEM_PAL.outline,
  V: FACTION_EMBLEM_PAL.void,
  D: FACTION_EMBLEM_PAL.charDark,
  M: FACTION_EMBLEM_PAL.charMid,
  L: FACTION_EMBLEM_PAL.charLight,
  H: FACTION_EMBLEM_PAL.charEdge,
  K: FACTION_EMBLEM_PAL.crimsonDark,
  C: FACTION_EMBLEM_PAL.crimsonMid,
  R: FACTION_EMBLEM_PAL.crimson,
  G: FACTION_EMBLEM_PAL.crimsonGlow,
  P: FACTION_EMBLEM_PAL.pupil,
  W: FACTION_EMBLEM_PAL.highlight,
};

export const FACTION_EMBLEM_SWATCHES: FactionSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset perimeter outline' },
  { name: 'Abyss Void', hex: '#16142A', role: 'Solid inner void' },
  { name: 'Charcoal Deep', hex: '#22222C', role: 'Ring shadow & seam' },
  { name: 'Charcoal Mid', hex: '#2D2D3A', role: 'Ring body fill' },
  { name: 'Charcoal Light', hex: '#3A3A48', role: 'Ring upper bevel' },
  { name: 'Plate Edge', hex: '#4D4D60', role: 'Crown & plate glint' },
  { name: 'Crimson Deep', hex: '#9E1324', role: 'Eye shadow lid' },
  { name: 'Crimson Mid', hex: '#D81E32', role: 'Outer iris tone' },
  { name: 'Glowing Crimson', hex: '#FF2A3A', role: 'Primary glowing eye' },
  { name: 'Crimson Flare', hex: '#FF6E7A', role: 'Inner pupil halo' },
  { name: 'White-Pink Pupil', hex: '#FFD6DC', role: 'Vertical eye slit' },
  { name: 'Eye Specular', hex: '#FFF2F5', role: 'Top-left highlight' },
];

const BM_VOID_BADGE_16: readonly string[] = [
  '................',
  '.......HH.......',
  '.....LHMMML.....',
  '...LLLLMMMMDD...',
  '..LLVVVVVVVVDD..',
  '.LLVVVVVVVVVVDD.',
  '.LVVVVWRRRVVVVD.',
  '.LVVVRRPPRRVVVD.',
  '.LVVVRRPPRRVVVD.',
  '.LVVVVKPPKVVVVD.',
  '.MMVVVVVVVVVVDD.',
  '..MMVVVVVVVVDD..',
  '...MMDDDDDDDD...',
  '.....DDDDDD.....',
  '................',
  '................',
];

const BM_VOID_EYE_24: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.........KKKKKK.........',
  '......KKKRRRRRRKKK......',
  '....KKRRRRGPPRRRRKK.....',
  '...KRRRRGGPPPPGRRRRK....',
  '..KRRWWWGPPPPPPGRRRRK...',
  '.KRRRWWWGPPPPPPGRRRRRK..',
  '.KRRRRRRGPPPPPPGRRRRRK..',
  '.KRRRRRRGPPPPPPGRRRRRK..',
  '..KRRRRRGGPPPPGRRRRRK...',
  '...KRRRRRGGPPGRRRRRK....',
  '....KKRRRRRRRRRRRKK.....',
  '......KKKRRRRRRKKK......',
  '.........KKKKKK.........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

function drawAlmondEye(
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
        g.set(x, y, FACTION_EMBLEM_PAL.crimsonDark);
      } else if (edgeDist < 1.85 && rx > 10) {
        g.set(x, y, FACTION_EMBLEM_PAL.crimsonMid);
      } else {
        g.set(x, y, FACTION_EMBLEM_PAL.crimson);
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
          g.data[idx] === FACTION_EMBLEM_PAL.crimson[0] &&
          g.data[idx + 1] === FACTION_EMBLEM_PAL.crimson[1]
        ) {
          g.set(px, py, FACTION_EMBLEM_PAL.crimsonGlow);
        }
      }
    }
  }

  for (let y = Math.floor(cy - pupilHalfH); y <= Math.ceil(cy + pupilHalfH); y++) {
    const t = Math.abs(y - cy) / pupilHalfH;
    const hw = t > 0.72 ? Math.max(0.5, pupilHalfW * 0.5) : pupilHalfW;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      if (Math.abs(x - cx) <= hw && Math.abs(y - cy) <= pupilHalfH) {
        g.set(x, y, FACTION_EMBLEM_PAL.pupil);
      }
    }
  }

  const hx0 = Math.round(cx + hlOffsetX);
  const hy0 = Math.round(cy + hlOffsetY);
  for (let dy = 0; dy < hlSize; dy++) {
    for (let dx = 0; dx < hlSize; dx++) {
      if (hlSize >= 3 && dx === hlSize - 1 && dy === hlSize - 1) continue;
      g.set(hx0 + dx, hy0 + dy, FACTION_EMBLEM_PAL.highlight);
    }
  }
}

function buildVoidBadge32(): PixelGrid {
  const size = 32;
  const g = new PixelGrid(size, size);
  const cx = 15.5;
  const cy = 17.5;
  const rOut = 12.6;
  const rIn = 8.4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= rIn) {
        if (rIn - dist < 0.9) {
          g.set(x, y, FACTION_EMBLEM_PAL.outline);
        } else {
          g.set(x, y, FACTION_EMBLEM_PAL.void);
        }
      } else if (dist <= rOut) {
        const diag = dx + dy;
        if (diag < -6.5 || (rOut - dist < 1.1 && diag < 4)) {
          g.set(x, y, FACTION_EMBLEM_PAL.charLight);
        } else if (diag > 6.5) {
          g.set(x, y, FACTION_EMBLEM_PAL.charDark);
        } else {
          g.set(x, y, FACTION_EMBLEM_PAL.charMid);
        }
      }
    }
  }

  const crownRows: Array<{ y: number; pixels: Array<[number, ColorRGBA]> }> = [
    {
      y: 1,
      pixels: [
        [15, FACTION_EMBLEM_PAL.charEdge],
        [16, FACTION_EMBLEM_PAL.charLight],
      ],
    },
    {
      y: 2,
      pixels: [
        [14, FACTION_EMBLEM_PAL.charLight],
        [15, FACTION_EMBLEM_PAL.charEdge],
        [16, FACTION_EMBLEM_PAL.charMid],
        [17, FACTION_EMBLEM_PAL.charDark],
      ],
    },
    {
      y: 3,
      pixels: [
        [12, FACTION_EMBLEM_PAL.charLight],
        [13, FACTION_EMBLEM_PAL.charMid],
        [14, FACTION_EMBLEM_PAL.charLight],
        [15, FACTION_EMBLEM_PAL.charLight],
        [16, FACTION_EMBLEM_PAL.charMid],
        [17, FACTION_EMBLEM_PAL.charMid],
        [18, FACTION_EMBLEM_PAL.charDark],
        [19, FACTION_EMBLEM_PAL.charDark],
      ],
    },
    {
      y: 4,
      pixels: [
        [12, FACTION_EMBLEM_PAL.charLight],
        [13, FACTION_EMBLEM_PAL.charMid],
        [14, FACTION_EMBLEM_PAL.charMid],
        [15, FACTION_EMBLEM_PAL.charMid],
        [16, FACTION_EMBLEM_PAL.charMid],
        [17, FACTION_EMBLEM_PAL.charDark],
        [18, FACTION_EMBLEM_PAL.charDark],
        [19, FACTION_EMBLEM_PAL.charDark],
      ],
    },
  ];
  for (const row of crownRows) {
    for (const [x, col] of row.pixels) {
      g.set(x, row.y, col);
    }
  }

  applyOutline(g, FACTION_EMBLEM_PAL.outline);
  drawAlmondEye(g, cx, cy, 6.9, 4.4, 1.0, 2.7, -3.5, -2.0, 2);
  return g;
}

function buildVoidBadge64(): PixelGrid {
  const size = 64;
  const g = new PixelGrid(size, size);
  const cx = 31.5;
  const cy = 35.0;
  const rOut = 26.2;
  const rIn = 17.6;

  const seamAngles = [
    Math.PI / 6,
    Math.PI / 2,
    (5 * Math.PI) / 6,
    -(5 * Math.PI) / 6,
    -Math.PI / 2,
    -Math.PI / 6,
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist <= rIn) {
        if (rIn - dist < 1.15) {
          g.set(x, y, FACTION_EMBLEM_PAL.outline);
        } else {
          g.set(x, y, FACTION_EMBLEM_PAL.void);
        }
      } else if (dist <= rOut) {
        const diag = dx + dy;
        let col: ColorRGBA =
          diag < -14
            ? FACTION_EMBLEM_PAL.charLight
            : diag > 14
              ? FACTION_EMBLEM_PAL.charDark
              : FACTION_EMBLEM_PAL.charMid;

        if (rOut - dist < 1.25) {
          col =
            diag < -8
              ? FACTION_EMBLEM_PAL.charEdge
              : diag > 10
                ? FACTION_EMBLEM_PAL.charDark
                : FACTION_EMBLEM_PAL.charLight;
        } else if (dist - rIn < 1.2) {
          col = FACTION_EMBLEM_PAL.charDark;
        }

        const angle = Math.atan2(dx, -dy);
        for (const sa of seamAngles) {
          let diff = angle - sa;
          if (diff > Math.PI) diff -= 2 * Math.PI;
          if (diff < -Math.PI) diff += 2 * Math.PI;
          const arcDist = Math.abs(diff) * dist;
          if (arcDist < 0.72) {
            col = FACTION_EMBLEM_PAL.outline;
            break;
          } else if (diff > 0 && arcDist < 1.55) {
            col = FACTION_EMBLEM_PAL.charEdge;
            break;
          } else if (diff < 0 && arcDist < 1.55) {
            col = FACTION_EMBLEM_PAL.charDark;
            break;
          }
        }

        g.set(x, y, col);
      }
    }
  }

  const rivetAngles = [
    Math.PI / 3,
    (2 * Math.PI) / 3,
    -(2 * Math.PI) / 3,
    -Math.PI / 3,
  ];
  const rMid = (rOut + rIn) * 0.5;
  for (const ra of rivetAngles) {
    const rx = Math.round(cx + Math.sin(ra) * rMid - 0.5);
    const ry = Math.round(cy - Math.cos(ra) * rMid - 0.5);
    g.set(rx, ry, FACTION_EMBLEM_PAL.charEdge);
    g.set(rx + 1, ry, FACTION_EMBLEM_PAL.charLight);
    g.set(rx, ry + 1, FACTION_EMBLEM_PAL.charDark);
    g.set(rx + 1, ry + 1, FACTION_EMBLEM_PAL.charDark);
  }

  for (let y = 2; y <= 9; y++) {
    const halfW = y <= 5 ? Math.floor((y - 1) * 0.85) : 3 + Math.floor((y - 5) * 0.9);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const px = Math.round(cx + dx);
      if (dx <= -halfW + 1) {
        g.set(px, y, FACTION_EMBLEM_PAL.charEdge);
      } else if (dx <= 0) {
        g.set(px, y, FACTION_EMBLEM_PAL.charLight);
      } else if (dx >= halfW) {
        g.set(px, y, FACTION_EMBLEM_PAL.charDark);
      } else {
        g.set(px, y, FACTION_EMBLEM_PAL.charMid);
      }
    }
    if (y >= 5) {
      const wingHalf = Math.floor((y - 4) * 0.65);
      for (const side of [-1, 1] as const) {
        const scx = cx + side * 6.5;
        for (let dx = -wingHalf; dx <= wingHalf; dx++) {
          const px = Math.round(scx + dx);
          g.set(
            px,
            y,
            side < 0
              ? dx <= 0
                ? FACTION_EMBLEM_PAL.charEdge
                : FACTION_EMBLEM_PAL.charMid
              : dx <= 0
                ? FACTION_EMBLEM_PAL.charMid
                : FACTION_EMBLEM_PAL.charDark
          );
        }
      }
    }
  }

  applyOutline(g, FACTION_EMBLEM_PAL.outline);
  drawAlmondEye(g, cx, cy, 14.2, 9.0, 1.8, 5.5, -7.2, -4.0, 3);
  return g;
}

/* ============================================================================
 *  VARIANT REGISTRIES, CACHING & SHEET BUILDER
 * ============================================================================ */

const variantCanvasCache = new Map<string, HTMLCanvasElement>();

function renderCachedVariant(
  faction: FactionEmblemFaction,
  id: FactionEmblemVariantId
): HTMLCanvasElement {
  const key = `${faction}:${id}`;
  const hit = variantCanvasCache.get(key);
  if (hit) return hit;

  let pg: PixelGrid;
  if (faction === 'arcane') {
    if (id === 'badge_32') {
      pg = buildArcaneBadge32();
    } else if (id === 'badge_16') {
      pg = buildFromBitmap(
        BM_ARCANE_16,
        16,
        16,
        ARCANE_CHAR_COLOR,
        ARCANE_EMBLEM_PAL.outline
      );
    } else if (id === 'badge_64') {
      pg = buildArcaneBadge64();
    } else {
      pg = buildArcaneOrb24();
    }
  } else {
    if (id === 'badge_32') {
      pg = buildVoidBadge32();
    } else if (id === 'badge_16') {
      pg = buildFromBitmap(
        BM_VOID_BADGE_16,
        16,
        16,
        VOID_CHAR_COLOR,
        FACTION_EMBLEM_PAL.outline
      );
    } else if (id === 'badge_64') {
      pg = buildVoidBadge64();
    } else {
      pg = buildFromBitmap(
        BM_VOID_EYE_24,
        24,
        24,
        VOID_CHAR_COLOR,
        FACTION_EMBLEM_PAL.outline
      );
    }
  }

  const c = pg.toCanvas();
  variantCanvasCache.set(key, c);
  return c;
}

const ARCANE_VARIANTS: FactionEmblemVariantDef[] = [
  {
    faction: 'arcane',
    id: 'badge_32',
    index: 1,
    name: '32×32 Standard Emblem',
    shortLabel: '32×32 Badge',
    width: 32,
    height: 32,
    sheetX: x32,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 32) / 2,
    details:
      'Primary 32×32 arcane crest: deep-violet (#3B3360) & gold (#E0B050) ring, 4-point gold star on top, #14102A void with glowing #B8A0FF orb, 8-point rune star, top-left highlight, and 3 void sparkles.',
    drawFn: () => renderCachedVariant('arcane', 'badge_32'),
  },
  {
    faction: 'arcane',
    id: 'badge_16',
    index: 2,
    name: '16×16 Compact Emblem',
    shortLabel: '16×16 Mini',
    width: 16,
    height: 16,
    sheetX: x16,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 16) / 2,
    details:
      'Hand-crafted 16×16 micro badge preserving the top 4-point star, violet & gold ring, dark void, bright lavender-blue orb, warm white-gold star center, and void glint.',
    drawFn: () => renderCachedVariant('arcane', 'badge_16'),
  },
  {
    faction: 'arcane',
    id: 'badge_64',
    index: 3,
    name: '64×64 Runed Ring Emblem',
    shortLabel: '64×64 Runed',
    width: 64,
    height: 64,
    sheetX: x64,
    sheetY: UI_FAC_MARGIN,
    details:
      'Large 64×64 arcane crest adding 6 engraved runes carved into the deep-violet ring, sculpted 4-point star crest, glowing #B8A0FF orb with crisp 8-point rune star, and void sparkles.',
    drawFn: () => renderCachedVariant('arcane', 'badge_64'),
  },
  {
    faction: 'arcane',
    id: 'core_24',
    index: 4,
    name: '24×24 Orb Only (No Ring)',
    shortLabel: '24×24 Orb',
    width: 24,
    height: 24,
    sheetX: x24,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 24) / 2,
    details:
      'Standalone 24×24 glowing #B8A0FF arcane orb with warm white-gold 8-point rune star, top-left highlight, 3 tiny sparkles around the perimeter, and dark navy outline — no ring.',
    drawFn: () => renderCachedVariant('arcane', 'core_24'),
  },
];

const VOID_EYE_VARIANTS: FactionEmblemVariantDef[] = [
  {
    faction: 'void_eye',
    id: 'badge_32',
    index: 1,
    name: '32×32 Standard Emblem',
    shortLabel: '32×32 Badge',
    width: 32,
    height: 32,
    sheetX: x32,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 32) / 2,
    details:
      'Primary 32×32 faction crest: thick charcoal ring (#22222C–#3A3A48), tiny crown spike, solid #16142A void, and glowing #FF2A3A crimson eye.',
    drawFn: () => renderCachedVariant('void_eye', 'badge_32'),
  },
  {
    faction: 'void_eye',
    id: 'badge_16',
    index: 2,
    name: '16×16 Compact Emblem',
    shortLabel: '16×16 Mini',
    width: 16,
    height: 16,
    sheetX: x16,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 16) / 2,
    details:
      'Hand-crafted 16×16 micro badge keeping the crown spike, charcoal ring, dark void, crimson eye, and white-pink pupil razor-sharp at native 16px.',
    drawFn: () => renderCachedVariant('void_eye', 'badge_16'),
  },
  {
    faction: 'void_eye',
    id: 'badge_64',
    index: 3,
    name: '64×64 Detailed Plated Emblem',
    shortLabel: '64×64 Plated',
    width: 64,
    height: 64,
    sheetX: x64,
    sheetY: UI_FAC_MARGIN,
    details:
      'Large 64×64 emblem adding segmented armored plates and rivets on the charcoal ring, sculpted 3-prong crown crest, and layered glowing crimson eye.',
    drawFn: () => renderCachedVariant('void_eye', 'badge_64'),
  },
  {
    faction: 'void_eye',
    id: 'core_24',
    index: 4,
    name: '24×24 Eye Only (No Ring)',
    shortLabel: '24×24 Eye',
    width: 24,
    height: 24,
    sheetX: x24,
    sheetY: UI_FAC_MARGIN + (UI_FAC_MAX_H - 24) / 2,
    details:
      'Standalone 24×24 glowing crimson-red eye icon with white-pink pupil, top-left highlight, and dark navy outline — no ring or crown.',
    drawFn: () => renderCachedVariant('void_eye', 'core_24'),
  },
];

export const FACTION_EMBLEM_VARIANTS = ARCANE_VARIANTS;

export function getFactionEmblemVariants(
  faction: FactionEmblemFaction = 'arcane'
): FactionEmblemVariantDef[] {
  return faction === 'void_eye' ? VOID_EYE_VARIANTS : ARCANE_VARIANTS;
}

export function getFactionEmblemSwatches(
  faction: FactionEmblemFaction = 'arcane'
): FactionSwatch[] {
  return faction === 'void_eye' ? FACTION_EMBLEM_SWATCHES : ARCANE_EMBLEM_SWATCHES;
}

const factionSheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates a 4-version-in-a-row Faction Emblem sprite sheet (182×80 native pixels).
 * Contains ZERO text and strictly <= 14 flat colors.
 */
export function makeFactionEmblemSheet(
  bgMode: UiSheetBgMode = 'black',
  faction: FactionEmblemFaction = 'arcane'
): HTMLCanvasElement {
  const key = `${faction}:${bgMode}`;
  const hit = factionSheetCache.get(key);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_FAC_SHEET_W, UI_FAC_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(ARCANE_EMBLEM_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const v of getFactionEmblemVariants(faction)) {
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
  factionSheetCache.set(key, canvas);
  return canvas;
}

export function buildFactionEmblemMetadata(
  faction: FactionEmblemFaction = 'arcane'
) {
  return {
    sheet: {
      name:
        faction === 'void_eye'
          ? 'magic_and_machines_void_faction_emblem'
          : 'magic_and_machines_arcane_faction_emblem',
      faction,
      layout: 'horizontal_4_variants',
      sheetWidth: UI_FAC_SHEET_W,
      sheetHeight: UI_FAC_SHEET_H,
      margin: UI_FAC_MARGIN,
      gapX: UI_FAC_GAP,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    variants: getFactionEmblemVariants(faction).map((v) => ({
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
