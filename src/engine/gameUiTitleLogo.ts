/**
 * Procedural Pixel Art Game Title Logo ("MAGIC & MACHINES")
 * Faithfully inspired by the reference artwork:
 * - Line 1: "MAGIC &" in warm golden-orange stone with engraved ancient runes, plus ampersand containing purple orb & H.I.M. red mechanical eye.
 * - Top Crown: Glowing purple magical arc wire with sparkling nodes and a radiant 4-point star centered above.
 * - Line 2: "MACHINES" in steel-blue armored metal plates with corner rivets, panel seams, and glowing cyan circuit traces.
 * - Bottom Bar: Sleek mechanical tech underline with central vents.
 * - Thick #1B1830 outlines, drop shadows, flat retro pixel art style on transparent background.
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_LOGO_W = 280;
export const UI_LOGO_H = 112;
export const LOGO_BLOCK_SIZE = 4; // Each display font square pixel = 4×4 canvas pixels

export type TitleLogoPieceId = 'full_logo' | 'line1_magic_and' | 'line2_machines';

export interface TitleLogoSwatch {
  name: string;
  hex: string;
  role: string;
}

export interface GameUiTitleLogoPartDef {
  id: TitleLogoPieceId;
  index: number;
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

/* ============================================================================
 *  PALETTE (Authentic Retro Pixel Art Palette)
 * ============================================================================ */

export const TITLE_LOGO_PAL = {
  outline: hex('#1B1830'),       // Thick 2px outline & flat 2px drop shadow
  goldFace: hex('#F2C28D'),      // MAGIC & main warm golden stone face
  goldShade: hex('#C28852'),     // MAGIC & bottom bevel shade
  runeCol: hex('#78350F'),       // Ancient engraved runes (deep warm brown)
  magicArc: hex('#C084FC'),      // Magical purple arc wire
  magicStar: hex('#F3E8FF'),     // Radiant magical star core (bright white-purple)
  orbCore: hex('#F3E8FF'),       // Upper ampersand magical orb core
  orbMid: hex('#C084FC'),        // Upper ampersand magical orb body
  himCasing: hex('#1E293B'),     // H.I.M. mechanical eye dark charcoal casing
  himEye: hex('#EF4444'),        // H.I.M. bright red almond eye
  himPupil: hex('#FCA5A5'),      // H.I.M. vertical pale-red pupil
  steelFace: hex('#8EC0F0'),     // MACHINES main steel-blue plate face
  steelShade: hex('#5285C4'),    // MACHINES bottom bevel shade
  rivetCol: hex('#CBD5E1'),      // Mechanical bolts & rivets
  seamCol: hex('#1E3A5F'),       // Metal panel seams
  circuitCol: hex('#22D3EE'),    // Cyan circuit-board traces
  barDark: hex('#1E293B'),       // Bottom mechanical underline dark casing
  barLit: hex('#475569'),        // Bottom mechanical underline lit bevel
  abyss: hex('#14102A'),         // Night sky preview backdrop
  sheetBlack: hex('#000000'),    // Flat pure black background
} as const;

export const TITLE_LOGO_SWATCHES: TitleLogoSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Thick 2px outline & 2px flat drop shadow' },
  { name: 'Gold Face', hex: '#F2C28D', role: 'MAGIC & main golden stone fill' },
  { name: 'Gold Shade', hex: '#C28852', role: 'MAGIC & bottom bevel shade' },
  { name: 'Engraved Rune', hex: '#78350F', role: 'Ancient magical runes embedded in letters' },
  { name: 'Magic Arc', hex: '#C084FC', role: 'Glowing purple magical arc wire & star' },
  { name: 'Orb Purple', hex: '#C084FC', role: 'Upper ampersand magical orb' },
  { name: 'H.I.M. Eye Red', hex: '#EF4444', role: 'Lower ampersand mechanical optic' },
  { name: 'Steel Blue', hex: '#8EC0F0', role: 'MACHINES robotic armor plate face' },
  { name: 'Steel Shade', hex: '#5285C4', role: 'MACHINES bottom bevel shade' },
  { name: 'Circuit Cyan', hex: '#22D3EE', role: 'Embedded circuit-board traces' },
];

/* ============================================================================
 *  CHUNKY DISPLAY PIXEL FONT GLYPHS WITH EMBEDDED DETAILS
 *  '.' = empty, '#' = face, 's' = shade, 'r' = rune, 'b' = bolt/rivet,
 *  'm' = seam, 'c' = circuit, 'O' = orb, 'E' = mechanical eye
 * ============================================================================ */

const GLYPHS: Record<string, string[]> = {
  M1: [ // MAGIC M (Trident rune)
    '#.....#',
    '##...##',
    '#.r.#.#',
    '#.#r#.#',
    '#.#.#.#',
    '#.#.#.#',
    '#.#.#.#',
  ],
  A1: [ // MAGIC A (Vertical staff rune)
    '.#####.',
    '##...##',
    '##.r.##',
    '#######',
    '##...##',
    '##...##',
    '##...##',
  ],
  G1: [ // MAGIC G (Diamond/eye rune)
    '.#####.',
    '##.....',
    '##.####',
    '##.r.##',
    '##...##',
    '##...##',
    '.#####.',
  ],
  I1: [ // MAGIC I (Staff/scroll rune)
    '#####',
    '.###.',
    '.r.#.',
    '.###.',
    '.###.',
    '.###.',
    '#####',
  ],
  C1: [ // MAGIC C (Crescent rune)
    '.#####.',
    '##.....',
    '##.....',
    '##.r...',
    '##.....',
    '##.....',
    '.#####.',
  ],
  AMP: [ // Ampersand & with Upper Orb (O) and Lower H.I.M. Eye (E)
    '..###..',
    '.#.O.#.',
    '##...##',
    '.###...',
    '##.E.##',
    '##...##',
    '.#####.',
  ],
  M2: [ // MACHINES M
    'b#...#b',
    '###.###',
    'm#m#m#m',
    '#.###.#',
    '#.#.#.#',
    '#.#.#.#',
    'b#...#b',
  ],
  A2: [ // MACHINES A
    '.b###b.',
    '##...##',
    'm#####m',
    '##...##',
    '##...##',
    '##...##',
    'b##.##b',
  ],
  C2: [ // MACHINES C
    '.b###b.',
    '##.....',
    'm##....',
    '##.....',
    '##.....',
    'm##....',
    '.b###b.',
  ],
  H2: [ // MACHINES H
    'b#...#b',
    '#.#.#.#',
    'm#####m',
    '#.#.#.#',
    '#.#.#.#',
    '#.#.#.#',
    'b#...#b',
  ],
  I2: [ // MACHINES I
    'b###b',
    '.###.',
    'm###m',
    '.###.',
    '.###.',
    '.###.',
    'b###b',
  ],
  N2: [ // MACHINES N
    'b#...#b',
    '##...##',
    'm###.##',
    '##.####',
    '##..###',
    '##...##',
    'b#...#b',
  ],
  E2: [ // MACHINES E
    'b#####b',
    '##.....',
    'm#####m',
    '#####..',
    '##.....',
    '##.....',
    'b#####b',
  ],
  S2: [ // MACHINES S
    '.b#####',
    '######.',
    'm##....',
    '.####..',
    'c...##.',
    '######.',
    '#####b.',
  ],
};

const LETTER_GAP_PX = 6;
const WORD_SPACE_PX = 14;
const OUTLINE_R = 2;
const DROP_SHADOW_PX = 2;

function getGlyphForChar(ch: string, isLine1: boolean): string[] | undefined {
  if (ch === '&') return GLYPHS['AMP'];
  const key = ch + (isLine1 ? '1' : '2');
  return GLYPHS[key];
}

function measureLineWidth(text: string, isLine1: boolean): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      w += WORD_SPACE_PX;
      continue;
    }
    const glyph = getGlyphForChar(ch, isLine1);
    if (!glyph) continue;
    w += glyph[0].length * LOGO_BLOCK_SIZE;
    if (i < text.length - 1 && text[i + 1] !== ' ') {
      w += LETTER_GAP_PX;
    }
  }
  return w;
}

interface RenderPixel {
  x: number;
  y: number;
  color: ColorRGBA;
}

/**
 * Stamps a chunky display word/line onto `grid` starting at `(startX, startY)`.
 */
function renderChunkyLineWithDetails(
  grid: PixelGrid,
  text: string,
  startX: number,
  startY: number,
  isLine1: boolean,
  faceCol: ColorRGBA,
  shadeCol: ColorRGBA
): void {
  const outlineCol = TITLE_LOGO_PAL.outline;
  const fgPixels: RenderPixel[] = [];

  let cursorX = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      cursorX += WORD_SPACE_PX;
      continue;
    }
    const glyph = getGlyphForChar(ch, isLine1);
    if (!glyph) continue;

    const cols = glyph[0].length;
    const rows = glyph.length;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const code = glyph[gy][gx];
        if (code === '.') continue;

        const hasBelow = gy + 1 < rows && glyph[gy + 1][gx] !== '.';
        const bx = cursorX + gx * LOGO_BLOCK_SIZE;
        const by = startY + gy * LOGO_BLOCK_SIZE;

        for (let ly = 0; ly < LOGO_BLOCK_SIZE; ly++) {
          const isBottomShade = !hasBelow && ly >= LOGO_BLOCK_SIZE - 2;
          for (let lx = 0; lx < LOGO_BLOCK_SIZE; lx++) {
            let pxCol = isBottomShade ? shadeCol : faceCol;

            if (code === 'r') {
              pxCol = TITLE_LOGO_PAL.runeCol;
            } else if (code === 'b') {
              if (lx === 1 && ly === 1) pxCol = TITLE_LOGO_PAL.rivetCol;
            } else if (code === 'm') {
              if (ly === 1) pxCol = TITLE_LOGO_PAL.seamCol;
            } else if (code === 'c') {
              if (lx + ly === 3 || lx === 1) pxCol = TITLE_LOGO_PAL.circuitCol;
            } else if (code === 'O') {
              const distCenter = Math.hypot(lx - 1.5, ly - 1.5);
              if (distCenter <= 1.0) pxCol = TITLE_LOGO_PAL.orbCore;
              else pxCol = TITLE_LOGO_PAL.orbMid;
            } else if (code === 'E') {
              if (lx >= 1 && lx <= 2 && ly >= 1 && ly <= 2) {
                pxCol = lx === 1 && ly === 1 ? TITLE_LOGO_PAL.himPupil : TITLE_LOGO_PAL.himEye;
              } else {
                pxCol = TITLE_LOGO_PAL.himCasing;
              }
            }

            fgPixels.push({
              x: bx + lx,
              y: by + ly,
              color: pxCol,
            });
          }
        }
      }
    }

    cursorX += cols * LOGO_BLOCK_SIZE;
    if (i < text.length - 1 && text[i + 1] !== ' ') {
      cursorX += LETTER_GAP_PX;
    }
  }

  // Pass 1: Thick 2px dark navy outline + flat 2px vertical drop shadow
  for (const p of fgPixels) {
    for (let dy = -OUTLINE_R; dy <= OUTLINE_R + DROP_SHADOW_PX; dy++) {
      for (let dx = -OUTLINE_R; dx <= OUTLINE_R; dx++) {
        grid.set(p.x + dx, p.y + dy, outlineCol);
      }
    }
  }

  // Pass 2: Exact colored pixel faces & details
  for (const p of fgPixels) {
    grid.set(p.x, p.y, p.color);
  }
}

/** Renders the magical purple arc wire with sparkle nodes and center 4-point star */
function renderMagicalArcAndStar(grid: PixelGrid, centerX: number, topY: number): void {
  const arcCol = TITLE_LOGO_PAL.magicArc;
  const starCol = TITLE_LOGO_PAL.magicStar;
  const outlineCol = TITLE_LOGO_PAL.outline;

  // Center 4-point radiant star at (centerX, topY)
  const starPixels: Array<[number, number, ColorRGBA]> = [
    [0, 0, starCol],
    [0, -1, starCol], [0, 1, starCol], [-1, 0, starCol], [1, 0, starCol],
    [0, -2, arcCol], [0, 2, arcCol], [-2, 0, arcCol], [2, 0, arcCol],
  ];

  // Draw drop shadows and outlines for star
  for (const [dx, dy] of [[-1,1], [0,1], [1,1], [-1,0], [1,0], [0,-1]]) {
    const px = centerX + dx;
    const py = topY + dy + 2;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        grid.set(px + ox, py + oy, outlineCol);
      }
    }
  }

  for (const [dx, dy, col] of starPixels) {
    const px = centerX + dx;
    const py = topY + dy;
    grid.set(px, py, col);
  }

  // Purple magical arc wire bridging out from center star to left & right terminals
  const leftStartX = 28;
  const rightStartX = UI_LOGO_W - 28;
  const arcY = topY + 6;

  for (let x = leftStartX; x <= rightStartX; x++) {
    const distFromCenter = Math.abs(x - centerX);
    const curveY = Math.round(arcY - Math.max(0, 10 - distFromCenter * 0.08));
    
    // Outline pass
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        grid.set(x + ox, curveY + oy + DROP_SHADOW_PX, outlineCol);
      }
    }
  }

  for (let x = leftStartX; x <= rightStartX; x++) {
    const distFromCenter = Math.abs(x - centerX);
    const curveY = Math.round(arcY - Math.max(0, 10 - distFromCenter * 0.08));
    grid.set(x, curveY, arcCol);
    if (x % 32 === 0) {
      grid.set(x, curveY - 1, starCol);
      grid.set(x, curveY + 1, starCol);
    }
  }

  // Left & right spiral curl terminals
  grid.set(leftStartX - 2, arcY + 2, arcCol);
  grid.set(leftStartX - 3, arcY + 3, arcCol);
  grid.set(rightStartX + 2, arcY + 2, arcCol);
  grid.set(rightStartX + 3, arcY + 3, arcCol);
}

/** Renders sleek mechanical underline / tech bar beneath MACHINES */
function renderMechanicalUnderline(grid: PixelGrid, startX: number, endX: number, yPos: number): void {
  const barDark = TITLE_LOGO_PAL.barDark;
  const barLit = TITLE_LOGO_PAL.barLit;
  const outlineCol = TITLE_LOGO_PAL.outline;

  // Drop shadow & outline pass
  for (let x = startX - 4; x <= endX + 4; x++) {
    for (let dy = 0; dy <= 4 + DROP_SHADOW_PX; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        grid.set(x + dx, yPos + dy, outlineCol);
      }
    }
  }

  // Main metallic bar structure
  for (let x = startX; x <= endX; x++) {
    grid.set(x, yPos, barLit);
    grid.set(x, yPos + 1, barDark);
    grid.set(x, yPos + 2, barDark);
    grid.set(x, yPos + 3, barLit);
  }

  // Center grill vents (|||)
  const midX = Math.round((startX + endX) / 2);
  for (const vx of [midX - 4, midX, midX + 4]) {
    grid.set(vx, yPos + 1, TITLE_LOGO_PAL.circuitCol);
    grid.set(vx, yPos + 2, TITLE_LOGO_PAL.circuitCol);
  }

  // Side housing blocks & angled end caps
  grid.rect(startX - 4, yPos - 1, 8, 5, barDark);
  grid.rect(endX - 4, yPos - 1, 8, 5, barDark);
  grid.set(startX - 4, yPos, barLit);
  grid.set(endX + 3, yPos, barLit);
}

/* ============================================================================
 *  CANVAS BUILDERS & EXPORTS
 * ============================================================================ */

const line1W = measureLineWidth('MAGIC &', true);
const line2W = measureLineWidth('MACHINES', false);

// Horizontally centered within 280px width
const LINE1_X = Math.round((UI_LOGO_W - line1W) / 2);
const LINE1_Y = 22;
const LINE2_X = Math.round((UI_LOGO_W - line2W) / 2);
const LINE2_Y = 66;

const logoSheetCache = new Map<string, HTMLCanvasElement>();

function applyBg(grid: PixelGrid, bgMode: UiSheetBgMode): void {
  if (bgMode === 'black') grid.fill(TITLE_LOGO_PAL.sheetBlack);
  else if (bgMode === 'night') grid.fill(TITLE_LOGO_PAL.abyss);
}

export function makeGameUiTitleLogo(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const key = `full:${bgMode}`;
  const hit = logoSheetCache.get(key);
  if (hit) return hit;

  const grid = new PixelGrid(UI_LOGO_W, UI_LOGO_H);
  applyBg(grid, bgMode);

  // 1. Magical arc wire & top star
  renderMagicalArcAndStar(grid, Math.round(UI_LOGO_W / 2), 10);

  // 2. Line 1: MAGIC &
  renderChunkyLineWithDetails(
    grid,
    'MAGIC &',
    LINE1_X,
    LINE1_Y,
    true,
    TITLE_LOGO_PAL.goldFace,
    TITLE_LOGO_PAL.goldShade
  );

  // 3. Line 2: MACHINES
  renderChunkyLineWithDetails(
    grid,
    'MACHINES',
    LINE2_X,
    LINE2_Y,
    false,
    TITLE_LOGO_PAL.steelFace,
    TITLE_LOGO_PAL.steelShade
  );

  // 4. Bottom mechanical underline bar
  renderMechanicalUnderline(grid, LINE2_X - 6, LINE2_X + line2W + 6, 102);

  const c = grid.toCanvas();
  logoSheetCache.set(key, c);
  return c;
}

export function makeTitleLogoPart(
  part: 'line1_magic_and' | 'line2_machines',
  bgMode: UiSheetBgMode = 'transparent'
): HTMLCanvasElement {
  const key = `${part}:${bgMode}`;
  const hit = logoSheetCache.get(key);
  if (hit) return hit;

  const isLine1 = part === 'line1_magic_and';
  const text = isLine1 ? 'MAGIC &' : 'MACHINES';
  const rawW = isLine1 ? line1W : line2W;
  const w = rawW + OUTLINE_R * 2 + 12;
  const h = 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX + 12;

  const grid = new PixelGrid(w, h);
  applyBg(grid, bgMode);

  if (isLine1) {
    renderMagicalArcAndStar(grid, Math.round(w / 2), 6);
  }

  renderChunkyLineWithDetails(
    grid,
    text,
    OUTLINE_R + 6,
    isLine1 ? 18 : OUTLINE_R + 4,
    isLine1,
    isLine1 ? TITLE_LOGO_PAL.goldFace : TITLE_LOGO_PAL.steelFace,
    isLine1 ? TITLE_LOGO_PAL.goldShade : TITLE_LOGO_PAL.steelShade
  );

  if (!isLine1) {
    renderMechanicalUnderline(grid, 6, w - 6, h - 8);
  }

  const c = grid.toCanvas();
  logoSheetCache.set(key, c);
  return c;
}

export const GAME_UI_TITLE_LOGO_PARTS: GameUiTitleLogoPartDef[] = [
  {
    id: 'full_logo',
    index: 1,
    name: 'Full Game Title Logo (MAGIC & MACHINES)',
    shortLabel: 'Full Logo',
    sheetX: 0,
    sheetY: 0,
    width: UI_LOGO_W,
    height: UI_LOGO_H,
    accentHex: '#F2C28D',
    summary: '280×112 stacked pixel display wordmark · Magical Arc & Underline',
    details:
      'Two-line balanced wordmark inspired directly by the reference artwork, featuring golden rune-engraved MAGIC & with magical purple arc wire and star on Line 1, ampersand with purple orb and H.I.M. red mechanical eye, and steel-blue armored MACHINES with circuits and rivets on Line 2 over a sleek mechanical underline bar.',
    drawFn: (bgMode = 'black') => makeGameUiTitleLogo(bgMode),
  },
  {
    id: 'line1_magic_and',
    index: 2,
    name: 'Line 1 · MAGIC & (Golden Stone, Runes & Magical Arc)',
    shortLabel: 'MAGIC &',
    sheetX: LINE1_X - OUTLINE_R - 6,
    sheetY: LINE1_Y - OUTLINE_R - 6,
    width: line1W + OUTLINE_R * 2 + 12,
    height: 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX + 12,
    accentHex: '#F2C28D',
    summary: 'Golden stone fill, engraved runes, ampersand orb/optic & glowing purple magical arc',
    details:
      'Top title line reading MAGIC & in warm golden-orange stone with embedded ancient runes, ampersand containing purple orb and red mechanical eye, crowned by a glowing purple magical wire arc and radiant 4-point star.',
    drawFn: (bgMode = 'black') => makeTitleLogoPart('line1_magic_and', bgMode),
  },
  {
    id: 'line2_machines',
    index: 3,
    name: 'Line 2 · MACHINES (Steel Armor, Circuits & Tech Bar)',
    shortLabel: 'MACHINES',
    sheetX: LINE2_X - OUTLINE_R - 6,
    sheetY: LINE2_Y - OUTLINE_R - 6,
    width: line2W + OUTLINE_R * 2 + 12,
    height: 7 * LOGO_BLOCK_SIZE + OUTLINE_R * 2 + DROP_SHADOW_PX + 12,
    accentHex: '#8EC0F0',
    summary: 'Steel-blue armor plates, rivets, panel seams, cyan circuits & mechanical underline',
    details:
      'Second title line reading MACHINES in steel-blue robotic armor plating with rivets, panel seams, cyan circuit-board traces, and a bottom mechanical tech underline bar.',
    drawFn: (bgMode = 'black') => makeTitleLogoPart('line2_machines', bgMode),
  },
];

export function buildGameUiTitleLogoMetadata() {
  return {
    logo: {
      name: 'magic_and_machines_title_logo',
      exactText: ['MAGIC &', 'MACHINES'],
      width: UI_LOGO_W,
      height: UI_LOGO_H,
      fontBlockPx: LOGO_BLOCK_SIZE,
      outlinePx: OUTLINE_R,
      dropShadowPx: DROP_SHADOW_PX,
      outlineColor: '#1B1830',
      line1Color: '#F2C28D',
      line1ShadeColor: '#C28852',
      line2Color: '#8EC0F0',
      line2ShadeColor: '#5285C4',
    },
    parts: GAME_UI_TITLE_LOGO_PARTS.map((p) => ({
      index: p.index,
      id: p.id,
      name: p.name,
      x: p.sheetX,
      y: p.sheetY,
      width: p.width,
      height: p.height,
    })),
  };
}
