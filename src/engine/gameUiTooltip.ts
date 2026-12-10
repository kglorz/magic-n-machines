/**
 * Procedural Pixel Art Game UI Tooltip Pieces Sheet (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text, zero letters/numbers
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly 15 flat asset colors (+ #000000 black sheet bg = 16 max across entire sheet!)
 * - Sheet dimensions: 216 × 192 native pixels holding:
 *   1. Stat icons (12 × 12) in one row:
 *      Attack (sword), Defense (shield), Health (heart), Attack Speed (sword + streaks),
 *      Move Speed (wing), Range (arrow), Mana (Humanity bright blue droplet),
 *      Energy (Machines teal lightning cell), Crit (gold star)
 *   2. Empty ability row frames (200 × 36) with left 24 × 24 icon slot + empty text box
 *      and empty colored top-left label tabs:
 *      Basic Attack (Silver), Passive (Green), Super (Gold)
 *   3. Thin divider line with small diamond studs at both ends (200 × 7)
 *   4. Small down-pointing tooltip arrow (13 × 9)
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_TOOLTIP_SHEET_W = 216;
export const UI_TOOLTIP_SHEET_H = 192;

export type TooltipPieceCategory = 'stat' | 'ability' | 'divider' | 'arrow';
export type TooltipSheetFilter = 'all' | 'stats' | 'abilities' | 'chrome';

export interface TooltipSwatch {
  name: string;
  hex: string;
  role: string;
}

export interface GameUiTooltipPieceDef {
  id: string;
  index: number;
  category: TooltipPieceCategory;
  name: string;
  shortLabel: string;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  accentHex: string;
  summary: string;
  details: string;
  slot24?: { x: number; y: number; w: number; h: number };
  drawFn: () => HTMLCanvasElement;
}

/* ============================================================================
 *  PALETTE (15 flat asset colors + #000000 black bg = 16 max!)
 * ============================================================================ */

export const TOOLTIP_PAL = {
  outline: hex('#1B1830'),      // 1. Dark navy outline
  abyss: hex('#14102A'),        // 2. Deep inset panel & 24x24 slot cavity
  panelDark: hex('#2A2347'),    // 3. Row bezel, arrow fill & dark body
  panelBorder: hex('#3B3360'),  // 4. Inner bezel, divider bar & bevel
  silverDark: hex('#6E7494'),   // 5. Blade shadow, cell cap & silver tab shade
  silverLight: hex('#C8D0E4'),  // 6. Silver tab, sword blade, shield & wing
  cream: hex('#F4E8D4'),        // 7. Bright glint, wing tips, fletching & star core
  redDark: hex('#9A2236'),      // 8. Heart lower-right shade
  crimson: hex('#E84654'),      // 9. Health heart & arrow fletching
  greenDark: hex('#267A48'),    // 10. Passive green tab shade
  emerald: hex('#4ADE80'),      // 11. Passive green tab fill
  goldDark: hex('#B87828'),     // 12. Super gold tab shade & hilt shadow
  gold: hex('#F5C451'),         // 13. Super gold tab, crit star, diamond studs & hilt
  manaBlue: hex('#3888FF'),     // 14. Humanity bright blue mana droplet
  teal: hex('#2EE6D0'),         // 15. Machines teal lightning cell & speed streaks
  sheetBlack: hex('#000000'),   // 16. Pure black sheet background ONLY
} as const;

export const TOOLTIP_SWATCHES: TooltipSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Icon & frame outlines' },
  { name: 'Inset Abyss', hex: '#14102A', role: '24×24 icon slot & empty text area' },
  { name: 'Frame Purple', hex: '#2A2347', role: 'Ability bezel & tooltip arrow fill' },
  { name: 'Bevel Violet', hex: '#3B3360', role: 'Panel rim, divider & arrow bevel' },
  { name: 'Steel Shadow', hex: '#6E7494', role: 'Blade edge, cell cap & silver shade' },
  { name: 'Bright Silver', hex: '#C8D0E4', role: 'Basic Attack tab, blade & shield' },
  { name: 'Highlight Cream', hex: '#F4E8D4', role: 'Spec glints, wing & star core' },
  { name: 'Heart Shade', hex: '#9A2236', role: 'Heart shadow' },
  { name: 'Health Crimson', hex: '#E84654', role: 'Health heart & arrow fletching' },
  { name: 'Passive Shade', hex: '#267A48', role: 'Green tab bevel' },
  { name: 'Passive Green', hex: '#4ADE80', role: 'Passive label tab' },
  { name: 'Super Shade', hex: '#B87828', role: 'Gold tab bevel & sword hilt' },
  { name: 'Radiant Gold', hex: '#F5C451', role: 'Super tab, Crit star & studs' },
  { name: 'Mana Blue', hex: '#3888FF', role: 'Humanity blue mana drop' },
  { name: 'Energy Teal', hex: '#2EE6D0', role: 'Machines lightning cell & streaks' },
];

/* ============================================================================
 *  1. STAT ICONS (12 × 12 each, bold & readable at native size)
 * ============================================================================ */

function drawStatAttack(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Diagonal sword pointing up-right (pommel bottom-left, tip top-right)
  const rows = [
    '.........ooo',
    '........oCCo',
    '.......oCLSo',
    '..oo..oCLSo.',
    '.oGo.oCLSo..',
    '.oGGoCLSo...',
    '..oGGGLo....',
    '..oDGGGo....',
    '.oDo.oGGo...',
    'oGDo..oo....',
    'oGo.........',
    '.o..........',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y, P.outline);
      else if (ch === 'C') g.set(x, y, P.cream);
      else if (ch === 'L') g.set(x, y, P.silverLight);
      else if (ch === 'S') g.set(x, y, P.silverDark);
      else if (ch === 'G') g.set(x, y, P.gold);
      else if (ch === 'D') g.set(x, y, P.goldDark);
    }
  }
  return g;
}

export function drawSimpleShieldGrid(variant: 'blue' | 'red' = 'blue'): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  const hi = variant === 'red' ? hex('#FCA5A5') : hex('#8FC8FF');
  const mid = variant === 'red' ? hex('#EF4444') : P.manaBlue;
  const dark = variant === 'red' ? hex('#991B1B') : hex('#1E4EB8');
  const rows = [
    '..oooooooo..',
    '.oHHHHHHHHo.',
    '.oHBBBBDDDo.',
    '.oHBBBBDDDo.',
    '.oHBBBBDDDo.',
    '.oBBBBBDDDo.',
    '.oBBBBBDDDo.',
    '..oBBBDDDo..',
    '...oBBDDo...',
    '....oBDo....',
    '.....oo.....',
    '............',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y, P.outline);
      else if (ch === 'H') g.set(x, y, hi);
      else if (ch === 'B') g.set(x, y, mid);
      else if (ch === 'D') g.set(x, y, dark);
    }
  }
  return g;
}

function drawStatDefense(): PixelGrid {
  return drawSimpleShieldGrid('blue');
}

function drawStatHealth(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  const rows = [
    '..ooo..ooo..',
    '.oRRRoORRR.',
    'oRCRRRRRRRRo',
    'oRRRRRRRRRRo',
    'oRRRRRRRRDRo',
    '.oRRRRRRDRo.',
    '..oRRRRDRo..',
    '...oRRDRo...',
    '....oRDo....',
    '.....oo.....',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o' || ch === 'O') g.set(x, y + 1, P.outline);
      else if (ch === 'R') g.set(x, y + 1, P.crimson);
      else if (ch === 'D') g.set(x, y + 1, P.redDark);
      else if (ch === 'C') g.set(x, y + 1, P.cream);
    }
  }
  return g;
}

function drawStatAttackSpeed(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Three motion streaks on left (y = 3, 6, 8)
  g.rect(1, 2, 3, 1, P.teal);
  g.rect(0, 5, 4, 1, P.teal);
  g.rect(1, 8, 3, 1, P.silverLight);

  // Small upright-tilted fast sword on right (x = 5..10)
  // Blade
  g.rect(7, 1, 3, 6, P.outline);
  g.rect(8, 2, 1, 4, P.silverLight);
  g.set(8, 2, P.cream);
  // Gold crossguard
  g.rect(5, 6, 7, 3, P.outline);
  g.rect(6, 7, 5, 1, P.gold);
  // Handle + pommel
  g.rect(7, 9, 3, 2, P.outline);
  g.set(8, 9, P.goldDark);
  g.set(8, 10, P.gold);
  return g;
}

function drawStatMoveSpeed(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Crisp fast feathered wing with two tiny wind ticks
  const rows = [
    '......oooo..',
    '....ooCCCLo.',
    '..ooCCCCLLo.',
    '.oCCCCLLo...',
    '.oCCCLLooo..',
    '..ooLLLCCLo.',
    '...oLLLoo...',
    '..oLLSooo...',
    '.oSSoT......',
    '.ooo........',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y + 1, P.outline);
      else if (ch === 'C') g.set(x, y + 1, P.cream);
      else if (ch === 'L') g.set(x, y + 1, P.silverLight);
      else if (ch === 'S') g.set(x, y + 1, P.silverDark);
      else if (ch === 'T') g.set(x, y + 1, P.teal);
    }
  }
  // Extra speed dash on left
  g.rect(1, 2, 2, 1, P.teal);
  return g;
}

function drawStatRange(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Crisp diagonal bow-arrow flying up-right (x = 1..10, y = 1..10)
  // Outlined diagonal gold shaft + steel broadhead tip + crimson fletching
  for (let i = 2; i <= 8; i++) {
    const px = i;
    const py = 11 - i;
    g.rect(px - 1, py - 1, 3, 3, P.outline);
  }
  // Arrowhead (top-right at (9, 2))
  g.rect(7, 1, 4, 4, P.outline);
  g.set(10, 1, P.outline);
  g.set(9, 2, P.cream);
  g.set(8, 2, P.silverLight);
  g.set(9, 3, P.silverLight);
  g.set(8, 3, P.silverDark);
  // Shaft
  for (let i = 3; i <= 7; i++) {
    g.set(i, 11 - i, P.gold);
  }
  // Crimson fletching tail (bottom-left)
  g.rect(1, 7, 3, 4, P.outline);
  g.rect(1, 8, 4, 3, P.outline);
  g.set(2, 8, P.crimson);
  g.set(3, 9, P.crimson);
  g.set(2, 9, P.cream);
  return g;
}

function drawStatMana(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Crisp Humanity vibrant blue teardrop mana droplet
  const rows = [
    '.....oo.....',
    '....oMMo....',
    '....oMMo....',
    '...oTMMMo...',
    '..oCTMMMMo..',
    '..oCTMMMMo..',
    '..oMMMMMMo..',
    '..oMMMMMMo..',
    '...oMMMMo...',
    '....oooo....',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y + 1, P.outline);
      else if (ch === 'M') g.set(x, y + 1, P.manaBlue);
      else if (ch === 'T') g.set(x, y + 1, P.teal);
      else if (ch === 'C') g.set(x, y + 1, P.cream);
    }
  }
  return g;
}

function drawStatEnergy(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Cute Machines armored battery cell with glowing teal lightning bolt inside
  g.rect(4, 0, 4, 2, P.outline);
  g.rect(5, 1, 2, 1, P.silverLight); // Top terminal cap
  g.rect(2, 2, 8, 9, P.outline);
  g.rect(3, 3, 6, 7, P.abyss);
  // Metallic bottom base band
  g.rect(3, 9, 6, 1, P.silverDark);
  g.rect(3, 3, 6, 1, P.silverDark);
  // Glowing teal lightning zigzag inside cell
  g.set(6, 4, P.teal);
  g.set(5, 5, P.cream);
  g.set(6, 5, P.teal);
  g.set(5, 6, P.teal);
  g.set(6, 6, P.cream);
  g.set(5, 7, P.teal);
  g.set(5, 8, P.teal);
  return g;
}

function drawStatCrit(): PixelGrid {
  const g = new PixelGrid(12, 12);
  const P = TOOLTIP_PAL;
  // Crisp golden 5-point pixel star
  const rows = [
    '.....oo.....',
    '....oGGo....',
    '....oCGo....',
    '.ooooGGoooo.',
    'oGGGGCCGGGGo',
    '.oGGGGGGGGDo',
    '..oGGGGGGDo.',
    '..oGGGDoGDo.',
    '.oGGDoo.oDDo',
    '.ooo.....ooo',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 12; x++) {
      const ch = rows[y][x];
      if (ch === 'o') g.set(x, y + 1, P.outline);
      else if (ch === 'G') g.set(x, y + 1, P.gold);
      else if (ch === 'D') g.set(x, y + 1, P.goldDark);
      else if (ch === 'C') g.set(x, y + 1, P.cream);
    }
  }
  return g;
}

/* ============================================================================
 *  2. ABILITY ROW FRAME (200 × 36, empty, 24 × 24 icon slot + empty colored label tab)
 * ============================================================================ */

type AbilityTabVariant = 'basic' | 'passive' | 'super';

function drawAbilityRowFrame(variant: AbilityTabVariant): PixelGrid {
  const w = 200;
  const h = 36;
  const g = new PixelGrid(w, h);
  const P = TOOLTIP_PAL;

  const tabLight =
    variant === 'super'
      ? P.gold
      : variant === 'passive'
        ? P.emerald
        : P.silverLight;
  const tabDark =
    variant === 'super'
      ? P.goldDark
      : variant === 'passive'
        ? P.greenDark
        : P.silverDark;

  // 1. Main dark inset frame body (y = 4..35, height 32)
  g.rect(0, 4, w, h - 4, P.outline);
  g.rect(1, 5, w - 2, h - 6, P.panelBorder);
  g.rect(2, 6, w - 4, h - 8, P.panelDark);
  // Crisp interior empty dark inset area (x = 3..196, y = 7..32)
  g.rect(3, 7, w - 6, 26, P.abyss);
  g.rect(3, 7, w - 6, 1, P.outline); // Upper inner recess shadow

  // Chamfered 1px outer corners of main panel
  for (const [cx, cy] of [
    [0, 4],
    [w - 1, 4],
    [0, h - 1],
    [w - 1, h - 1],
  ] as const) {
    g.set(cx, cy, [0, 0, 0, 0]);
  }
  g.set(1, 5, P.outline);
  g.set(w - 2, 5, P.outline);
  g.set(1, h - 2, P.outline);
  g.set(w - 2, h - 2, P.outline);

  // 2. Top-left empty colored label tab (x = 5..42, y = 0..6 — docked cleanly onto frame top)
  const tabX = 5;
  const tabW = 38;
  g.rect(tabX, 0, tabW, 6, P.outline);
  g.set(tabX, 0, [0, 0, 0, 0]);
  g.set(tabX + tabW - 1, 0, [0, 0, 0, 0]);
  g.set(tabX + 1, 1, P.outline);
  g.set(tabX + tabW - 2, 1, P.outline);

  // Colored empty tab fill (y = 1..4)
  g.rect(tabX + 1, 1, tabW - 2, 4, tabLight);
  g.rect(tabX + 1, 4, tabW - 2, 1, tabDark);
  // Subtle corner glint inside empty tab (zero text)
  g.rect(tabX + 2, 1, 2, 1, P.cream);
  g.set(tabX + 2, 2, P.cream);
  // Bottom docking rim connecting tab smoothly into bezel
  g.rect(tabX + 1, 5, tabW - 2, 1, tabDark);

  // 3. Left 24 × 24 empty ability icon socket (inner well x = 6..29, y = 8..31)
  // Outer socket frame around the 24×24 opening: x = 5..30, y = 7..32
  g.rect(5, 7, 26, 26, P.panelBorder);
  g.rect(6, 8, 24, 24, P.abyss);
  // Crisp inner corner accent brackets on the 24×24 slot (matching tab accent)
  g.set(5, 7, tabLight);
  g.set(6, 7, tabLight);
  g.set(5, 8, tabLight);
  g.set(30, 7, tabLight);
  g.set(29, 7, tabLight);
  g.set(30, 8, tabLight);
  g.set(5, 32, tabDark);
  g.set(30, 32, tabDark);

  // Subtle vertical separator ridge between 24x24 icon socket and empty text area (x = 32)
  g.rect(32, 8, 1, 24, P.panelDark);
  g.set(32, 8, P.panelBorder);
  g.set(32, 31, P.panelBorder);

  // Tiny matching corner rivet on far right edge to balance the tab
  g.rect(w - 6, 8, 2, 2, tabDark);
  g.set(w - 6, 8, tabLight);

  return g;
}

/* ============================================================================
 *  3. THIN DIVIDER LINE WITH SMALL DIAMOND STUDS AT BOTH ENDS (200 × 7)
 * ============================================================================ */

function drawTooltipDivider(): PixelGrid {
  const w = 200;
  const h = 7;
  const g = new PixelGrid(w, h);
  const P = TOOLTIP_PAL;

  // Thin horizontal divider line across center (y = 2..4)
  g.rect(5, 2, w - 10, 3, P.outline);
  g.rect(5, 3, w - 10, 1, P.panelBorder);
  g.rect(24, 3, w - 48, 1, P.silverDark);
  g.rect(80, 3, 40, 1, P.silverLight);
  // Subtle tiny center pip
  g.set(99, 3, P.gold);
  g.set(100, 3, P.gold);

  // Helper for crisp 7x7 outlined diamond stud at both ends
  const drawDiamond = (cx: number, cy: number) => {
    for (let dy = -3; dy <= 3; dy++) {
      const span = 3 - Math.abs(dy);
      for (let dx = -span; dx <= span; dx++) {
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist === 3) {
          g.set(cx + dx, cy + dy, P.outline);
        } else if (dist === 2) {
          g.set(cx + dx, cy + dy, dy > 0 || dx > 0 ? P.goldDark : P.gold);
        } else if (dist === 1) {
          g.set(cx + dx, cy + dy, P.gold);
        } else {
          g.set(cx, cy, P.cream);
        }
      }
    }
  };

  drawDiamond(3, 3);
  drawDiamond(w - 4, 3);

  return g;
}

/* ============================================================================
 *  4. SMALL DOWN-POINTING TOOLTIP ARROW (13 × 9)
 * ============================================================================ */

function drawTooltipArrow(): PixelGrid {
  const w = 13;
  const h = 9;
  const g = new PixelGrid(w, h);
  const P = TOOLTIP_PAL;

  // Flat pixel-stepped down-pointing tail triangle (tip at x = 6, y = 8)
  for (let y = 0; y < h; y++) {
    const hw = Math.max(0, 6 - Math.floor(y * 0.78));
    const cx = 6;
    for (let x = cx - hw; x <= cx + hw; x++) {
      const isEdge =
        y === 0 ||
        y === h - 1 ||
        x === cx - hw ||
        x === cx + hw;
      if (isEdge) {
        g.set(x, y, P.outline);
      } else if (y === 1 || x === cx - hw + 1 || x === cx + hw - 1) {
        g.set(x, y, y === 1 || x < cx ? P.silverDark : P.panelBorder);
      } else {
        g.set(x, y, P.panelDark);
      }
    }
  }
  // Crisp highlight on top-left inner slope
  g.rect(2, 1, 9, 1, P.panelBorder);
  g.set(3, 2, P.silverLight);
  g.set(6, 7, P.panelBorder);

  return g;
}

/* ============================================================================
 *  REGISTRY & SHEET BUILDERS
 * ============================================================================ */

const pieceGridCache = new Map<string, PixelGrid>();
const pieceCanvasCache = new Map<string, HTMLCanvasElement>();

function buildPieceGrid(id: string): PixelGrid {
  const hit = pieceGridCache.get(id);
  if (hit) return hit;

  let grid: PixelGrid;
  switch (id) {
    case 'stat_attack':
      grid = drawStatAttack();
      break;
    case 'stat_defense':
      grid = drawStatDefense();
      break;
    case 'stat_health':
      grid = drawStatHealth();
      break;
    case 'stat_attack_speed':
      grid = drawStatAttackSpeed();
      break;
    case 'stat_move_speed':
      grid = drawStatMoveSpeed();
      break;
    case 'stat_range':
      grid = drawStatRange();
      break;
    case 'stat_mana':
      grid = drawStatMana();
      break;
    case 'stat_energy':
      grid = drawStatEnergy();
      break;
    case 'stat_crit':
      grid = drawStatCrit();
      break;
    case 'ability_basic':
      grid = drawAbilityRowFrame('basic');
      break;
    case 'ability_passive':
      grid = drawAbilityRowFrame('passive');
      break;
    case 'ability_super':
      grid = drawAbilityRowFrame('super');
      break;
    case 'tooltip_divider':
      grid = drawTooltipDivider();
      break;
    default:
      grid = drawTooltipArrow();
      break;
  }
  pieceGridCache.set(id, grid);
  return grid;
}

function getPieceCanvas(id: string): HTMLCanvasElement {
  const hit = pieceCanvasCache.get(id);
  if (hit) return hit;
  const c = buildPieceGrid(id).toCanvas();
  pieceCanvasCache.set(id, c);
  return c;
}

export const GAME_UI_TOOLTIP_PIECES: GameUiTooltipPieceDef[] = [
  // Row 1: 9 Stat Icons (12x12) at y = 8, x = 8 + i * 20
  {
    id: 'stat_attack',
    index: 1,
    category: 'stat',
    name: 'Attack Icon (Sword)',
    shortLabel: 'Attack',
    sheetX: 8,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#C8D0E4',
    summary: '12×12 silver blade & gold hilt',
    details: 'Diagonal steel broadsword with bright silver cutting edge and gold crossguard.',
    drawFn: () => getPieceCanvas('stat_attack'),
  },
  {
    id: 'stat_defense',
    index: 2,
    category: 'stat',
    name: 'Defense Icon (Blue Shield)',
    shortLabel: 'Defense',
    sheetX: 28,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#3888FF',
    summary: '12×12 simple blue shield',
    details: 'Simple royal blue pixel shield with light blue rim highlight and deep cobalt shadow bevel.',
    drawFn: () => getPieceCanvas('stat_defense'),
  },
  {
    id: 'stat_health',
    index: 3,
    category: 'stat',
    name: 'Health Icon (Heart)',
    shortLabel: 'Health',
    sheetX: 48,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#E84654',
    summary: '12×12 crimson heart + shine dot',
    details: 'Bold crimson pixel heart with deep red right bevel and crisp top-left highlight.',
    drawFn: () => getPieceCanvas('stat_health'),
  },
  {
    id: 'stat_attack_speed',
    index: 4,
    category: 'stat',
    name: 'Attack Speed Icon (Swift Sword)',
    shortLabel: 'Atk Spd',
    sheetX: 68,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#2EE6D0',
    summary: '12×12 small sword + motion streaks',
    details: 'Compact upright blade trailing three crisp motion speed streaks.',
    drawFn: () => getPieceCanvas('stat_attack_speed'),
  },
  {
    id: 'stat_move_speed',
    index: 5,
    category: 'stat',
    name: 'Move Speed Icon (Swift Wing)',
    shortLabel: 'Move Spd',
    sheetX: 88,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#F4E8D4',
    summary: '12×12 feathered speed wing',
    details: 'Clean three-feather cream & silver wing with tiny teal wind streaks.',
    drawFn: () => getPieceCanvas('stat_move_speed'),
  },
  {
    id: 'stat_range',
    index: 6,
    category: 'stat',
    name: 'Range Icon (Arrow)',
    shortLabel: 'Range',
    sheetX: 108,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#E84654',
    summary: '12×12 flying arrow',
    details: 'Sharp broadhead arrow with gold shaft and crimson fletching.',
    drawFn: () => getPieceCanvas('stat_range'),
  },
  {
    id: 'stat_mana',
    index: 7,
    category: 'stat',
    name: 'Mana Icon (Humanity)',
    shortLabel: 'Mana',
    sheetX: 128,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#3888FF',
    summary: '12×12 bright blue mana droplet',
    details: 'Glowing sapphire-blue teardrop mana icon with crisp highlight for Humanity units.',
    drawFn: () => getPieceCanvas('stat_mana'),
  },
  {
    id: 'stat_energy',
    index: 8,
    category: 'stat',
    name: 'Energy Icon (Machines)',
    shortLabel: 'Energy',
    sheetX: 148,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#2EE6D0',
    summary: '12×12 teal lightning cell',
    details: 'Compact armored power cell with a bright glowing teal lightning spark for Machines.',
    drawFn: () => getPieceCanvas('stat_energy'),
  },
  {
    id: 'stat_crit',
    index: 9,
    category: 'stat',
    name: 'Crit Icon (Star)',
    shortLabel: 'Crit',
    sheetX: 168,
    sheetY: 8,
    width: 12,
    height: 12,
    accentHex: '#F5C451',
    summary: '12×12 radiant gold star',
    details: 'Bold five-point gold star with bright cream center glint.',
    drawFn: () => getPieceCanvas('stat_crit'),
  },

  // Rows 2-4: Empty Ability Row Frames (200x36) at x = 8, y = 28, 72, 116
  {
    id: 'ability_basic',
    index: 10,
    category: 'ability',
    name: 'Ability Row · Basic Attack Tab (Silver)',
    shortLabel: 'Basic Tab',
    sheetX: 8,
    sheetY: 28,
    width: 200,
    height: 36,
    accentHex: '#C8D0E4',
    summary: '200×36 empty frame · 24×24 icon slot · silver tab',
    details: 'Dark inset ability row with an empty 24×24 left icon socket, empty text cavity, and an empty silver top-left label tab for Basic Attack.',
    slot24: { x: 6, y: 8, w: 24, h: 24 },
    drawFn: () => getPieceCanvas('ability_basic'),
  },
  {
    id: 'ability_passive',
    index: 11,
    category: 'ability',
    name: 'Ability Row · Passive Tab (Green)',
    shortLabel: 'Passive Tab',
    sheetX: 8,
    sheetY: 72,
    width: 200,
    height: 36,
    accentHex: '#4ADE80',
    summary: '200×36 empty frame · 24×24 icon slot · green tab',
    details: 'Dark inset ability row with an empty 24×24 left icon socket, empty text cavity, and an empty emerald green top-left label tab for Passive.',
    slot24: { x: 6, y: 8, w: 24, h: 24 },
    drawFn: () => getPieceCanvas('ability_passive'),
  },
  {
    id: 'ability_super',
    index: 12,
    category: 'ability',
    name: 'Ability Row · Super Tab (Gold)',
    shortLabel: 'Super Tab',
    sheetX: 8,
    sheetY: 116,
    width: 200,
    height: 36,
    accentHex: '#F5C451',
    summary: '200×36 empty frame · 24×24 icon slot · gold tab',
    details: 'Dark inset ability row with an empty 24×24 left icon socket, empty text cavity, and an empty radiant gold top-left label tab for Super.',
    slot24: { x: 6, y: 8, w: 24, h: 24 },
    drawFn: () => getPieceCanvas('ability_super'),
  },

  // Row 5: Thin Divider Line with Diamond Studs (200x7) at x = 8, y = 160
  {
    id: 'tooltip_divider',
    index: 13,
    category: 'divider',
    name: 'Tooltip Divider Line',
    shortLabel: 'Divider',
    sheetX: 8,
    sheetY: 160,
    width: 200,
    height: 7,
    accentHex: '#F5C451',
    summary: '200×7 thin rule · gold diamond end studs',
    details: 'Slender outlined horizontal separator rule anchored by small gold diamond studs at both ends.',
    drawFn: () => getPieceCanvas('tooltip_divider'),
  },

  // Row 6: Small Down-Pointing Tooltip Arrow (13x9) at x = 101, y = 175
  {
    id: 'tooltip_arrow',
    index: 14,
    category: 'arrow',
    name: 'Down-Pointing Tooltip Arrow',
    shortLabel: 'Arrow',
    sheetX: 101,
    sheetY: 175,
    width: 13,
    height: 9,
    accentHex: '#3B3360',
    summary: '13×9 down-pointing tail pointer',
    details: 'Compact pixel-stepped down-pointing tooltip pointer with #2A2347 core, #3B3360 bevel, and #1B1830 outline.',
    drawFn: () => getPieceCanvas('tooltip_arrow'),
  },
];

const tooltipSheetCache = new Map<string, HTMLCanvasElement>();

export function getTooltipSheetDimensions(filter: TooltipSheetFilter): { w: number; h: number } {
  if (filter === 'stats') return { w: 188, h: 28 };
  if (filter === 'abilities') return { w: UI_TOOLTIP_SHEET_W, h: 140 };
  if (filter === 'chrome') return { w: UI_TOOLTIP_SHEET_W, h: 38 };
  return { w: UI_TOOLTIP_SHEET_W, h: UI_TOOLTIP_SHEET_H };
}

export function getFilteredTooltipPieces(
  filter: TooltipSheetFilter = 'all'
): Array<GameUiTooltipPieceDef & { drawX: number; drawY: number }> {
  if (filter === 'stats') {
    return GAME_UI_TOOLTIP_PIECES.filter((p) => p.category === 'stat').map((p) => ({
      ...p,
      drawX: p.sheetX,
      drawY: 8,
    }));
  }
  if (filter === 'abilities') {
    return GAME_UI_TOOLTIP_PIECES.filter((p) => p.category === 'ability').map((p) => ({
      ...p,
      drawX: p.sheetX,
      drawY: p.sheetY - 20,
    }));
  }
  if (filter === 'chrome') {
    return GAME_UI_TOOLTIP_PIECES.filter(
      (p) => p.category === 'divider' || p.category === 'arrow'
    ).map((p) => ({
      ...p,
      drawX: p.sheetX,
      drawY: p.sheetY - 152,
    }));
  }
  return GAME_UI_TOOLTIP_PIECES.map((p) => ({
    ...p,
    drawX: p.sheetX,
    drawY: p.sheetY,
  }));
}

export function makeGameUiTooltipSheet(
  bgMode: UiSheetBgMode = 'black',
  filter: TooltipSheetFilter = 'all'
): HTMLCanvasElement {
  const key = `${bgMode}:${filter}`;
  const hit = tooltipSheetCache.get(key);
  if (hit) return hit;

  const { w, h } = getTooltipSheetDimensions(filter);
  const sheet = new PixelGrid(w, h);
  if (bgMode === 'black') {
    sheet.fill(TOOLTIP_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(TOOLTIP_PAL.abyss);
  }

  const items = getFilteredTooltipPieces(filter);
  for (const piece of items) {
    const g = buildPieceGrid(piece.id);
    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < g.w; x++) {
        const i = (y * g.w + x) * 4;
        if (g.data[i + 3] > 0) {
          sheet.set(piece.drawX + x, piece.drawY + y, [
            g.data[i],
            g.data[i + 1],
            g.data[i + 2],
            g.data[i + 3],
          ]);
        }
      }
    }
  }

  const c = sheet.toCanvas();
  tooltipSheetCache.set(key, c);
  return c;
}

export function buildGameUiTooltipMetadata(filter: TooltipSheetFilter = 'all') {
  const { w, h } = getTooltipSheetDimensions(filter);
  const items = getFilteredTooltipPieces(filter);
  return {
    sheet: {
      name:
        filter === 'all'
          ? 'magic_and_machines_tooltip_pieces'
          : `magic_and_machines_tooltip_${filter}`,
      width: w,
      height: h,
      outlineColor: '#1B1830',
      maxColors: 16,
      statIconSize: '12x12',
      abilityRowSize: '200x36',
      abilityIconSlotSize: '24x24',
    },
    pieces: items.map((p) => ({
      index: p.index,
      id: p.id,
      category: p.category,
      name: p.name,
      x: p.drawX,
      y: p.drawY,
      width: p.width,
      height: p.height,
      ...(p.slot24 ? { iconSlot24x24: p.slot24 } : {}),
    })),
  };
}
