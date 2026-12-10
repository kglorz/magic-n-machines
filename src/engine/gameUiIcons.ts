/**
 * Procedural Pixel Art Game UI Rank Badges & Status Icons Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky 16×16 square-pixel art matching the MAGIC& MACHINES style block:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text/letters/numbers
 * - Very dark navy outlines (#1B1830), NEVER pure black on assets
 * - Strictly 15 asset colors (+ optional #000000 pure black sheet bg = 16 unique colors max)
 * - Sheet layout (186×82 native pixels):
 *   Top row (6 in a row, 16×16, centered above columns 1..6):
 *     Humanity Proficiency Ranks (gold & peach): Novice, Elite, Master
 *     Machine Generation Ranks (teal):           Gen 1, Gen 2, Gen 3
 *   Bottom grid (8 columns × 2 rows = 16 status icons, 16×16):
 *     Row 1: Frozen, Stunned, Taunt, Shield, Rage, Vanish, Burning, Electrified
 *     Row 2: Healing, Buff Up, Debuff Down, Plasma Charge, Overdrive, Poisoned, Slowed, Invulnerable
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_ICON_SIZE = 16;
export const UI_ICON_MARGIN = 8;
export const UI_ICON_GAP_X = 6;
export const UI_ICON_GAP_Y = 6;
export const UI_ICON_SECTION_GAP = 12;

export const RANK_BADGE_OUTLINE = hex('#14121D');
export const RANK_BADGE_ANIM_FRAMES = 4;
export const RANK_BADGE_ANIM_FRAME_MS = 150;

export const UI_ICON_SHEET_COLS = 8;
export const UI_ICON_SHEET_W =
  UI_ICON_MARGIN * 2 + UI_ICON_SIZE * UI_ICON_SHEET_COLS + UI_ICON_GAP_X * (UI_ICON_SHEET_COLS - 1); // 186px
export const UI_ICON_SHEET_H =
  UI_ICON_MARGIN * 2 + UI_ICON_SIZE * 3 + UI_ICON_SECTION_GAP + UI_ICON_GAP_Y; // 82px

/**
 * Strictly 15 flat asset colors (+ #000000 pure black sheet background ONLY = 16 unique colors total).
 */
export const GAME_UI_ICON_PAL = {
  outline: hex('#1B1830'),      // 1. O — Very dark navy outline (NEVER pure black)
  purpleDark: hex('#2A2347'),   // 2. P — Flat panel purple backing / interior
  purpleMid: hex('#3B3360'),    // 3. M — Border purple / dark steel midtone
  lilac: hex('#8A84A8'),        // 4. L — Muted gray-purple / light steel / mist
  cream: hex('#E8E0D0'),        // 5. W — Warm moon cream specular highlight
  peach: hex('#F2C28D'),        // 6. H — Warm peach (Humanity ranks / warm gleam)
  gold: hex('#F6CA4E'),         // 7. Y — Bright gold / yellow (crown, stars, overdrive)
  bronze: hex('#B57C36'),       // 8. B — Bronze / dark shade for gold & peach
  teal: hex('#2EE6D0'),         // 9. T — Machines bright teal
  tealDark: hex('#188C84'),     // 10. D — Dark shade for teal & ice
  ice: hex('#8EE8F8'),          // 11. I — Bright ice cyan (frozen / electric / core rim)
  red: hex('#E64852'),          // 12. R — Bright crimson red (flame / rage / debuff)
  redDark: hex('#8E2434'),      // 13. K — Dark shade for crimson red
  green: hex('#4CD97B'),        // 14. G — Bright emerald green (heal / buff / poison)
  greenDark: hex('#258A4E'),    // 15. E — Dark shade for green
  sheetBlack: hex('#000000'),   // 16. Solid pure black sheet background ONLY
} as const;

const CHAR_COLOR: Record<string, ColorRGBA> = {
  O: GAME_UI_ICON_PAL.outline,
  P: GAME_UI_ICON_PAL.purpleDark,
  M: GAME_UI_ICON_PAL.purpleMid,
  L: GAME_UI_ICON_PAL.lilac,
  W: GAME_UI_ICON_PAL.cream,
  H: GAME_UI_ICON_PAL.peach,
  Y: GAME_UI_ICON_PAL.gold,
  B: GAME_UI_ICON_PAL.bronze,
  T: GAME_UI_ICON_PAL.teal,
  D: GAME_UI_ICON_PAL.tealDark,
  I: GAME_UI_ICON_PAL.ice,
  R: GAME_UI_ICON_PAL.red,
  K: GAME_UI_ICON_PAL.redDark,
  G: GAME_UI_ICON_PAL.green,
  E: GAME_UI_ICON_PAL.greenDark,
};

export const GAME_UI_ICON_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Icon outline' },
  { name: 'Panel Purple', hex: '#2A2347', role: 'Badge interior' },
  { name: 'Border Purple', hex: '#3B3360', role: 'Steel / shadow' },
  { name: 'Muted Lilac', hex: '#8A84A8', role: 'Steel / ghost mist' },
  { name: 'Moon Cream', hex: '#E8E0D0', role: 'Specular gleam' },
  { name: 'Warm Peach', hex: '#F2C28D', role: 'Humanity rank / fire' },
  { name: 'Bright Gold', hex: '#F6CA4E', role: 'Crown / star / surge' },
  { name: 'Bronze Shade', hex: '#B57C36', role: 'Gold / peach shadow' },
  { name: 'Machines Teal', hex: '#2EE6D0', role: 'Gen pips / plasma' },
  { name: 'Teal Shade', hex: '#188C84', role: 'Teal / ice shadow' },
  { name: 'Ice Cyan', hex: '#8EE8F8', role: 'Snowflake / bolt' },
  { name: 'Crimson Red', hex: '#E64852', role: 'Flame / rage / down' },
  { name: 'Red Shade', hex: '#8E2434', role: 'Red shadow' },
  { name: 'Bright Green', hex: '#4CD97B', role: 'Heal / buff / poison' },
  { name: 'Green Shade', hex: '#258A4E', role: 'Green shadow' },
];

export type UiIconCategory = 'rank_humanity' | 'rank_machine' | 'status';

export interface GameUiIconDef {
  id: string;
  index: number;
  name: string;
  category: UiIconCategory;
  categoryLabel: string;
  row: number;
  col: number;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  accentHex: string;
  motif: string;
  details: string;
  bitmap: readonly string[];
  drawFn: () => HTMLCanvasElement;
}

const RANK_CHAR_COLOR: Record<string, ColorRGBA> = {
  O: RANK_BADGE_OUTLINE,
  K: hex('#1E182D'), // Dark recessed shield interior
  D: hex('#171C26'), // Dark microchip die cavity
  // Humanity Tier 1: Weathered Bronze
  '1': hex('#E5A96C'),
  '2': hex('#CD7F32'),
  '3': hex('#7A4419'),
  // Humanity Tier 2 (Silver) & Machine Tier 2 (Titanium/Chrome)
  '4': hex('#D0DAE5'),
  '5': hex('#8E9BAE'),
  '6': hex('#4B5563'),
  // Humanity Tier 3 (Radiant Gold) & Machine Tier 3 core
  '7': hex('#FFF2B2'),
  '8': hex('#F5B041'),
  '9': hex('#B9770E'),
  // Machine Tier 1: Industrial Dark Steel & Dim Teal/Cyan
  E: hex('#6C7A89'),
  F: hex('#434D59'),
  C: hex('#2CE8F5'),
  B: hex('#198D9C'),
  // Machine Tier 2: Vivid Electric Cyan-Blue
  Q: hex('#00F0FF'),
  // Machine Tier 3: Obsidian & Crimson Overdrive
  V: hex('#2B2638'),
  M: hex('#FF2A54'),
  R: hex('#FF3B30'),
};

/**
 * Renders a 16×16 character bitmap onto a PixelGrid, optionally auto-wrapping
 * any exposed interior pixel edge with a crisp 1px outline (4-connected).
 */
function buildIconGrid(
  rows: readonly string[],
  autoOutline = true,
  palette: Record<string, ColorRGBA> = CHAR_COLOR,
  outlineColor: ColorRGBA = GAME_UI_ICON_PAL.outline
): PixelGrid {
  const g = new PixelGrid(UI_ICON_SIZE, UI_ICON_SIZE);
  for (let y = 0; y < UI_ICON_SIZE; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < UI_ICON_SIZE; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = palette[ch];
      if (col) g.set(x, y, col);
    }
  }
  if (autoOutline) {
    const copy = new Uint8ClampedArray(g.data);
    const isOpaque = (xx: number, yy: number) =>
      xx >= 0 && yy >= 0 && xx < UI_ICON_SIZE && yy < UI_ICON_SIZE && copy[(yy * UI_ICON_SIZE + xx) * 4 + 3] > 0;
    for (let y = 0; y < UI_ICON_SIZE; y++) {
      for (let x = 0; x < UI_ICON_SIZE; x++) {
        if (isOpaque(x, y)) continue;
        if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
          g.set(x, y, outlineColor);
        }
      }
    }
  }
  return g;
}

/* ============================================================================
 *  16×16 HAND-CRAFTED PIXEL ART BITMAPS (auto-outlined in #1B1830 dark navy)
 *  Keep lit pixels within x=1..14, y=1..14 so the 1px #1B1830 outline fits cleanly!
 * ============================================================================ */

// --- RANK BADGES: HUMANITY (Shields with 1, 2, 3 Chevrons; #14121D outlines) ---

// Tier 1: Weathered Bronze shield border and single bold chevron (#E5A96C / #CD7F32 / #7A4419)
const BM_RANK_NOVICE = [
  '................',
  '................',
  '................',
  '...1111111223...',
  '...1KKKKKKKK3...',
  '...1KKK11KKK3...',
  '...1KK1122KK3...',
  '...2K12KK23K3...',
  '...2K23KK33K3...',
  '...2KKKKKKKK3...',
  '....2KKKKKK3....',
  '.....2KKKK3.....',
  '......2333......',
  '................',
  '................',
  '................',
];

// Tier 2: Polished Silver horned Knight shield & double chevrons (#D0DAE5 / #8E9BAE / #4B5563)
const BM_RANK_ELITE = [
  '................',
  '................',
  '..44........56..',
  '..444444445566..',
  '..4KKKKKKKKKK6..',
  '..4KKKK44KKKK6..',
  '..4KKK4455KKK6..',
  '..5KK45KK56KK6..',
  '..5KKKKKKKKKK6..',
  '..5KKKK44KKKK6..',
  '...5KK4455KK6...',
  '...5K45KK56K6...',
  '....55KKKK66....',
  '......5566......',
  '................',
  '................',
];

// Tier 3: Radiant Gold shield, triple chevrons, and 4-frame animated golden flame aura off top corners
const BM_RANK_MASTER_FRAMES: readonly (readonly string[])[] = [
  [
    '................',
    '..78........87..',
    '.87777777788998.',
    '.97KKKKKKKKKK99.',
    '..7KKKK77KKKK9..',
    '..7KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '...8K8KKKK9K9...',
    '....88KKKK99....',
    '.....889999.....',
    '................',
  ],
  [
    '................',
    '.78.........79..',
    '.87777777788997.',
    '.77KKKKKKKKKK98.',
    '.97KKKK77KKKK9..',
    '..7KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '...8K8KKKK9K9...',
    '....88KKKK99....',
    '.....889999.....',
    '................',
  ],
  [
    '................',
    '..97........87..',
    '.77777777788998.',
    '.87KKKKKKKKKK97.',
    '..7KKKK77KKKK99.',
    '..7KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '...8K8KKKK9K9...',
    '....88KKKK99....',
    '.....889999.....',
    '................',
  ],
  [
    '................',
    '..77........77..',
    '.97777777788999.',
    '.87KKKKKKKKKK98.',
    '..7KKKK77KKKK9..',
    '..7KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '..8KK8KKKK9KK9..',
    '..8KKKK77KKKK9..',
    '..8KKK7KK8KKK9..',
    '...8K8KKKK9K9...',
    '....88KKKK99....',
    '.....889999.....',
    '................',
  ],
];
const BM_RANK_MASTER = BM_RANK_MASTER_FRAMES[0];

// --- RANK BADGES: MACHINES (Microchips with 1, 2, 3 Energy Bars; #14121D outlines) ---

// Tier 1: Industrial Dark Steel (#6C7A89) casing with 1 dim Teal/Cyan bar (#2CE8F5)
const BM_RANK_GEN1 = [
  '................',
  '................',
  '.....E....F.....',
  '...EEEEEEEEEF...',
  '...EEDDDDDDFF...',
  '..FEDDDDDDDDEF..',
  '...EDDDCCDDDF...',
  '...EDDDCCDDDF...',
  '...EDDDCCDDDF...',
  '...EDDDBBDDDF...',
  '..FEDDDDDDDDEF..',
  '...EFDDDDDDFF...',
  '...EFFFFFFFFF...',
  '.....F....F.....',
  '................',
  '................',
];

// Tier 2: Bright Titanium/Chrome (#D0DAE5) casing, thicker corner pins, 2 Electric Cyan bars (#00F0FF)
const BM_RANK_GEN2 = [
  '................',
  '...44......56...',
  '..444444444456..',
  '.444DDDDDDDD566.',
  '.44DDDDDDDDDD56.',
  '..4DDQQDDQQDD5..',
  '..4DDQQDDQQDD5..',
  '..4DDQQDDQQDD5..',
  '..4DDQQDDQQDD5..',
  '..4DDQQDDQQDD5..',
  '..5DDDDDDDDDD6..',
  '.55DDDDDDDDDD66.',
  '.566DDDDDDDD666.',
  '..566666666666..',
  '...56......66...',
  '................',
];

// Tier 3: Obsidian (#2B2638) & Crimson (#FF2A54) casing, 3 white-hot/crimson bars, 4-frame crackling corner arcs
const BM_RANK_GEN3_FRAMES: readonly (readonly string[])[] = [
  [
    '................',
    '.7RMV......VM7R.',
    '.RVMMVVMMVVMMVR.',
    '.MMVDDDDDDDDVMM.',
    '.VVVDDDDDDDDVVV.',
    '..VVRRDRRDRRVV..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..VVRRDRRDRRVV..',
    '.VVVDDDDDDDDVVV.',
    '.MMVDDDDDDDDVMM.',
    '.RVMMVVMMVVMMVR.',
    '.R7MV......VM7R.',
    '................',
  ],
  [
    '................',
    '.R7MVR....VM7R..',
    '..VMMVVMMVVMMVR.',
    '.MMVDDDDDDDDVMM.',
    '.VVVDDDDDDDDVVV.',
    '..VVRRDRRDRRVV..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..VVRRDRRDRRVV..',
    '.VVVDDDDDDDDVVV.',
    '.MMVDDDDDDDDVMM.',
    '.RVMMVVMMVVMMV..',
    '.7RMV....RVM7R..',
    '................',
  ],
  [
    '................',
    '.7.MV.....RVM7..',
    '..VMMVVMMVVMMV..',
    '.MMVDDDDDDDDVMM.',
    '.VVVDDDDDDDDVVV.',
    '.RVVRRDRRDRRVV..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..VVRRDRRDRRVVR.',
    '.VVVDDDDDDDDVVV.',
    '.MMVDDDDDDDDVMM.',
    '..VMMVVMMVVMMVR.',
    '..7MVR.....VM.7.',
    '................',
  ],
  [
    '................',
    '..RMV7....7VM...',
    '.7VMMVVMMVVMMV7.',
    '.MMVDDDDDDDDVMM.',
    '.VVVDDDDDDDDVVV.',
    '..VVRRDRRDRRVVR.',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '..MV7RD7RD7RVM..',
    '.RVVRRDRRDRRVV..',
    '.VVVDDDDDDDDVVV.',
    '.MMVDDDDDDDDVMM.',
    '.7VMMVVMMVVMMV..',
    '..RMV.....RVM7..',
    '................',
  ],
];
const BM_RANK_GEN3 = BM_RANK_GEN3_FRAMES[0];

// --- STATUS ICONS ROW 1 (1..8) ---

// 1. Frozen (snowflake)
const BM_ST_FROZEN = [
  '................',
  '.......WW.......',
  '.....W.II.I.....',
  '..W...WIIT...I..',
  '...I..PIIP..T...',
  '..WII..WW..TTD..',
  '....IW.WW.TI....',
  '.WIIIWWWWWWTTTD.',
  '.DTTTWWIIWWTTTD.',
  '....IT.II.TD....',
  '..DTT..TT..TTD..',
  '...T..PDDP..D...',
  '..I...IDDD...D..',
  '.....D.DD.D.....',
  '.......DD.......',
  '................',
];

// 2. Stagger / Stunned (twinkling stars arc)
const BM_ST_STUNNED = [
  '................',
  '....W...........',
  '...WYY.....W....',
  '..WWYYB...WYY...',
  '...YYB...WWYYB..',
  '....B.....YYB...',
  '...........B....',
  '................',
  '.......W........',
  '......WYY.......',
  '....WWYYYYB.....',
  '.....WYYYYB.....',
  '......YYBY......',
  '.....YY..BB.....',
  '................',
  '................',
];

// 3. Taunt (chunky megaphone + red shout waves)
const BM_ST_TAUNT = [
  '................',
  '................',
  '........WH..R...',
  '.......WHH...R..',
  '......WLLH......',
  '...WWLLLLH..RR..',
  '..WLLLLMMH...RR.',
  '..LMMMMMMH......',
  '..LMMMMMMB..RR..',
  '...MMMMMMB..R...',
  '....LM.BMB......',
  '....LM..BB..R...',
  '....MM..........',
  '....PP..........',
  '................',
  '................',
];

// 4. Shield (chunky heater shield)
const BM_ST_SHIELD = [
  '................',
  '....WWWWYYYY....',
  '..WWLLLLMMBBBB..',
  '..WLWWWWMMMMMB..',
  '..WLWLLLMMMMMB..',
  '..WLLLLLMMMMMB..',
  '..WLLLLLMMMMMB..',
  '..WLLLLLMMMPMB..',
  '..WLLLLLMMMPMB..',
  '...LLLLLMMMPB...',
  '...HLLLLMMMPB...',
  '....HLLLMMMB....',
  '.....HLLMMB.....',
  '......HLMB......',
  '.......BB.......',
  '................',
];

// 5. Rage (classic 4-corner curved anger symbol)
const BM_ST_RAGE = [
  '................',
  '................',
  '.....H....R.....',
  '.....RR..RR.....',
  '.....RR..RK.....',
  '..HRRR....RRRK..',
  '..KKKK....KKKK..',
  '................',
  '................',
  '..HRRR....RRRK..',
  '..KRRR....RRKK..',
  '.....RK..RK.....',
  '.....RK..KK.....',
  '.....K....K.....',
  '................',
  '................',
];

// 6. Vanish (cute ghost swirl / misty wisp)
const BM_ST_VANISH = [
  '................',
  '.....WWWWL......',
  '...WWLLLLLLM....',
  '..WLLWWWWLLMM...',
  '..WLWWPPLLMMM...',
  '..WLWP..WLLMM...',
  '..WLLP..WWLMM...',
  '..MLLLWWLLLMM...',
  '...MLLLLLLMM....',
  '....MMMMMMM.....',
  '......MMM..L....',
  '.....LLMM.......',
  '...MLLMM........',
  '..MMM...........',
  '................',
  '................',
];

// 7. Burning (chunky flame)
const BM_ST_BURNING = [
  '................',
  '.......R........',
  '......RRR.......',
  '......RRR..R....',
  '.....RRHR.RR....',
  '....RRHHRRRR....',
  '...RRHHYYRRRR...',
  '...RHHYYYRRRR...',
  '..RRHYYWYYRRKR..',
  '..RRHYWWYYRRKK..',
  '..RRHYYYYRRRKK..',
  '..RKKHYYRRRKKK..',
  '...KKKRRRRKKK...',
  '....KKKKKKKK....',
  '.....KKKKKK.....',
  '................',
];

// 8. Electrified (electric cyan lightning bolt + sparks)
const BM_ST_ELECTRIFIED = [
  '................',
  '........WWII....',
  '.......WWII.....',
  '..I...WWITD.....',
  '.....WWITD......',
  '....WWITD.......',
  '...WWIITTTT.....',
  '...WWIITTTTD....',
  '.......IITD.....',
  '......IITD...T..',
  '.....IITD.......',
  '....IITD........',
  '...IITD.........',
  '...IDD..........',
  '...D............',
  '................',
];

// --- STATUS ICONS ROW 2 (9..16) ---

// 9. Healing (chunky green plus)
const BM_ST_HEALING = [
  '................',
  '.....WWWWGG.....',
  '.....WGGGGE.....',
  '.....WGGGGE.....',
  '.....WGGGGE.....',
  '.WWWWWGGGGGGGG..',
  '.WGGGGGGGGGGGE..',
  '.WGGGGGGGGGGGE..',
  '.WGGGGGGGGGGGE..',
  '.GGGGGGGGGGGGE..',
  '.EEEEEGGGGEEEE..',
  '.....WGGGGE.....',
  '.....GGGGGE.....',
  '.....GGGGGE.....',
  '.....EEEEEE.....',
  '................',
];

// 10. Buff Up (chunky green arrow up)
const BM_ST_BUFF_UP = [
  '................',
  '.......WW.......',
  '......WGGG......',
  '.....WGGGGE.....',
  '....WGGGGGGE....',
  '...WGGGGGGGGE...',
  '..WGGGGGGGGGGE..',
  '.WGGGGGGGGGGGGE.',
  '.EEEEWGGGGEEEEE.',
  '.....WGGGGE.....',
  '.....WGGGGE.....',
  '.....WGGGGE.....',
  '.....GGGGGE.....',
  '.....GGGGGE.....',
  '.....EEEEEE.....',
  '................',
];

// 11. Debuff Down (chunky red arrow down)
const BM_ST_DEBUFF_DOWN = [
  '................',
  '.....HHHHRR.....',
  '.....HRRRRK.....',
  '.....HRRRRK.....',
  '.....HRRRRK.....',
  '.....RRRRRK.....',
  '.....RRRRRK.....',
  '.HHHHRRRRRKKKK..',
  '.HRRRRRRRRRRRK..',
  '..KRRRRRRRRRK...',
  '...KRRRRRRRK....',
  '....KRRRRRK.....',
  '.....KRRRK......',
  '......KRK.......',
  '.......K........',
  '................',
];

// 12. Plasma Charge (armored teal charge bar with 3 glowing segments)
const BM_ST_PLASMA = [
  '................',
  '................',
  '................',
  '................',
  '..LLLLLLLLLLLL..',
  '.LMPPPPPPPPPPMD.',
  '.LMPIIPIIPWWPMD.',
  '.LMPTIPTIPIIPMD.',
  '.LMPTTPTTPTTPMD.',
  '.LMPDDPDDPDDPMD.',
  '.LMPPPPPPPPPPMD.',
  '..MMMMMMMMMMMM..',
  '................',
  '................',
  '................',
  '................',
];

// 13. Overdrive (bold yellow power bolt + speed sparks)
const BM_ST_OVERDRIVE = [
  '................',
  '.......WWYY.....',
  '..Y...WWYYB.....',
  '.....WWYYB......',
  '....WWYYB...Y...',
  '...WWYYYYYYB....',
  '..WWYYYYYYYB....',
  '..BBBBBYYYB.....',
  '......WYYB..H...',
  '..H..WYYB.......',
  '....WYYB........',
  '...WYYB.........',
  '...YYB..........',
  '..YBB...........',
  '..B.............',
  '................',
];

// 14. Poisoned (plump green venom drop + bubble)
const BM_ST_POISONED = [
  '................',
  '.......G........',
  '......WGG.......',
  '......WGG...W...',
  '.....WGGGG..G...',
  '....WWGGGG......',
  '...WWGGGGGG.....',
  '...WWGGGGGG.....',
  '..WGWGGGGGGE....',
  '..WGGGGGGGGE....',
  '..WGGGGGGGGE....',
  '..GGGGGGGGEE....',
  '...GGGGGGEE.....',
  '....GEEEEE......',
  '.....EEEE.......',
  '................',
];

// 15. Slowed (cute chunky pixel snail with coiled peach/gold shell)
const BM_ST_SLOWED = [
  '................',
  '................',
  '................',
  '............W.W.',
  '....WHHHHB..L.L.',
  '...WHYYYYHB..L..',
  '..WHYYBBYYHB.LL.',
  '..HYYBYYBYYB.LM.',
  '..HYBYBBYYBBLLM.',
  '..HYYBYYYYBWWLM.',
  '...HBBBBBBBLLLM.',
  '..WLLLLLLLLLLMM.',
  '.WLLLLLLLLLLMMM.',
  '..MMMMMMMMMMMM..',
  '................',
  '................',
];

// 16. Invulnerable (gleaming 5-point gold star)
const BM_ST_INVULN = [
  '................',
  '.......WW.......',
  '......WYYB......',
  '......WYYB......',
  '.....WWYYYB.....',
  '.WWWWYYYYYYYYB..',
  '..WWYYYYYYYYB...',
  '...WYYYYYYYB....',
  '....WYYYYYB.....',
  '....WYYYYYB.....',
  '...WWYYBYYYB....',
  '...WYYB.BYYB....',
  '..WYYB...BYYB...',
  '..BBB.....BBB...',
  '................',
  '................',
];

const colX = (col: number) => UI_ICON_MARGIN + col * (UI_ICON_SIZE + UI_ICON_GAP_X);
const RANK_ROW_Y = UI_ICON_MARGIN; // 8
const STATUS_ROW1_Y = UI_ICON_MARGIN + UI_ICON_SIZE + UI_ICON_SECTION_GAP; // 36
const STATUS_ROW2_Y = STATUS_ROW1_Y + UI_ICON_SIZE + UI_ICON_GAP_Y; // 58

const iconCanvasCache = new Map<string, HTMLCanvasElement>();

export function isRankBadgeId(id: string): boolean {
  return id.startsWith('rank_humanity_') || id.startsWith('rank_machine_');
}

export function buildRankBadgeGrid(id: string, animFrame = 0): PixelGrid {
  const f = ((animFrame % RANK_BADGE_ANIM_FRAMES) + RANK_BADGE_ANIM_FRAMES) % RANK_BADGE_ANIM_FRAMES;
  let bitmap: readonly string[];
  switch (id) {
    case 'rank_humanity_novice':
      bitmap = BM_RANK_NOVICE;
      break;
    case 'rank_humanity_elite':
      bitmap = BM_RANK_ELITE;
      break;
    case 'rank_humanity_master':
      bitmap = BM_RANK_MASTER_FRAMES[f];
      break;
    case 'rank_machine_gen1':
      bitmap = BM_RANK_GEN1;
      break;
    case 'rank_machine_gen2':
      bitmap = BM_RANK_GEN2;
      break;
    case 'rank_machine_gen3':
      bitmap = BM_RANK_GEN3_FRAMES[f];
      break;
    default:
      bitmap = BM_RANK_NOVICE;
      break;
  }
  return buildIconGrid(bitmap, true, RANK_CHAR_COLOR, RANK_BADGE_OUTLINE);
}

export function getRankBadgeCanvas(id: string, animFrame = 0): HTMLCanvasElement {
  const f =
    id === 'rank_humanity_master' || id === 'rank_machine_gen3'
      ? ((animFrame % RANK_BADGE_ANIM_FRAMES) + RANK_BADGE_ANIM_FRAMES) % RANK_BADGE_ANIM_FRAMES
      : 0;
  const key = `${id}:f${f}`;
  const hit = iconCanvasCache.get(key);
  if (hit) return hit;
  const c = buildRankBadgeGrid(id, f).toCanvas();
  iconCanvasCache.set(key, c);
  return c;
}

function renderCachedIcon(id: string, bitmap: readonly string[]): HTMLCanvasElement {
  if (isRankBadgeId(id)) {
    return getRankBadgeCanvas(id, 0);
  }
  const hit = iconCanvasCache.get(id);
  if (hit) return hit;
  const c = buildIconGrid(bitmap, true).toCanvas();
  iconCanvasCache.set(id, c);
  return c;
}

interface RawIconSpec {
  id: string;
  name: string;
  category: UiIconCategory;
  categoryLabel: string;
  row: number;
  col: number;
  sheetX: number;
  sheetY: number;
  accentHex: string;
  motif: string;
  details: string;
  bitmap: readonly string[];
}

const RAW_SPECS: RawIconSpec[] = [
  // Top Row: 6 Rank Badges (centered over columns 1..6 for exact pixel column alignment)
  {
    id: 'rank_humanity_novice',
    name: 'Novice',
    category: 'rank_humanity',
    categoryLabel: 'Humanity Rank',
    row: 0,
    col: 0,
    sheetX: colX(1),
    sheetY: RANK_ROW_Y,
    accentHex: '#CD7F32',
    motif: 'Bronze · 1 chevron',
    details: 'Humanity tier 1: weathered bronze shield border (#E5A96C/#CD7F32/#7A4419) with a bold single chevron.',
    bitmap: BM_RANK_NOVICE,
  },
  {
    id: 'rank_humanity_elite',
    name: 'Elite',
    category: 'rank_humanity',
    categoryLabel: 'Humanity Rank',
    row: 0,
    col: 1,
    sheetX: colX(2),
    sheetY: RANK_ROW_Y,
    accentHex: '#D0DAE5',
    motif: 'Silver · 2 chevrons',
    details: 'Humanity tier 2: horned polished silver shield (#D0DAE5/#8E9BAE/#4B5563) with stacked double chevrons.',
    bitmap: BM_RANK_ELITE,
  },
  {
    id: 'rank_humanity_master',
    name: 'Master',
    category: 'rank_humanity',
    categoryLabel: 'Humanity Rank',
    row: 0,
    col: 2,
    sheetX: colX(3),
    sheetY: RANK_ROW_Y,
    accentHex: '#F5B041',
    motif: 'Gold + flames · 3 chevrons',
    details: 'Humanity tier 3: radiant gold shield (#FFF2B2/#F5B041/#B9770E) with triple chevrons and animated corner flame aura.',
    bitmap: BM_RANK_MASTER,
  },
  {
    id: 'rank_machine_gen1',
    name: 'Gen 1',
    category: 'rank_machine',
    categoryLabel: 'Machine Rank',
    row: 0,
    col: 3,
    sheetX: colX(4),
    sheetY: RANK_ROW_Y,
    accentHex: '#2CE8F5',
    motif: 'Steel · 1 energy bar',
    details: 'Machine tier 1: industrial dark steel casing (#6C7A89) with thin pins and 1 dim teal-cyan energy bar (#2CE8F5).',
    bitmap: BM_RANK_GEN1,
  },
  {
    id: 'rank_machine_gen2',
    name: 'Gen 2',
    category: 'rank_machine',
    categoryLabel: 'Machine Rank',
    row: 0,
    col: 4,
    sheetX: colX(5),
    sheetY: RANK_ROW_Y,
    accentHex: '#00F0FF',
    motif: 'Chrome · 2 energy bars',
    details: 'Machine tier 2: bright titanium casing (#D0DAE5), thicker corner pins, and 2 electric cyan bars (#00F0FF).',
    bitmap: BM_RANK_GEN2,
  },
  {
    id: 'rank_machine_gen3',
    name: 'Gen 3',
    category: 'rank_machine',
    categoryLabel: 'Machine Rank',
    row: 0,
    col: 5,
    sheetX: colX(6),
    sheetY: RANK_ROW_Y,
    accentHex: '#FF2A54',
    motif: 'Overdrive · 3 energy bars',
    details: 'Machine tier 3: obsidian & crimson casing (#2B2638/#FF2A54), 3 white-hot/crimson bars (#FFF2B2/#FF3B30), and crackling corner plasma arcs.',
    bitmap: BM_RANK_GEN3,
  },

  // Bottom Grid Row 1: 8 Status Icons
  {
    id: 'status_frozen',
    name: 'Frozen',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 0,
    sheetX: colX(0),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#8EE8F8',
    motif: 'Snowflake',
    details: 'Symmetrical ice-cyan snowflake crystal with cream specular center and teal shadow tips.',
    bitmap: BM_ST_FROZEN,
  },
  {
    id: 'status_stunned',
    name: 'Stagger / Stunned',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 1,
    sheetX: colX(1),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#F6CA4E',
    motif: 'Dizzy stars',
    details: 'Cluster of three twinkling chunky gold-and-cream stars evoking stagger or stun.',
    bitmap: BM_ST_STUNNED,
  },
  {
    id: 'status_taunt',
    name: 'Taunt',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 2,
    sheetX: colX(2),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#F2C28D',
    motif: 'Megaphone',
    details: 'Steel megaphone with warm peach rim blasting crisp crimson sound-wave bursts.',
    bitmap: BM_ST_TAUNT,
  },
  {
    id: 'status_shield',
    name: 'Shield',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 3,
    sheetX: colX(3),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#8A84A8',
    motif: 'Small shield',
    details: 'Chunky medieval heater shield with lit lilac left face, dark purple shadow, and gold top trim.',
    bitmap: BM_ST_SHIELD,
  },
  {
    id: 'status_rage',
    name: 'Rage',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 4,
    sheetX: colX(4),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#E64852',
    motif: 'Angry symbol',
    details: 'Classic four-corner crimson anger vein emblem with warm peach top catch-lights.',
    bitmap: BM_ST_RAGE,
  },
  {
    id: 'status_vanish',
    name: 'Vanish',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 5,
    sheetX: colX(5),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#E8E0D0',
    motif: 'Ghost swirl',
    details: 'Soft curling moon-cream and muted-lilac spectral swirl tapering into a misty tail.',
    bitmap: BM_ST_VANISH,
  },
  {
    id: 'status_burning',
    name: 'Burning',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 6,
    sheetX: colX(6),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#E64852',
    motif: 'Flame',
    details: 'Leaping crimson flame layered with warm peach, bright gold core, and cream hot center.',
    bitmap: BM_ST_BURNING,
  },
  {
    id: 'status_electrified',
    name: 'Electrified',
    category: 'status',
    categoryLabel: 'Status · Row 1',
    row: 1,
    col: 7,
    sheetX: colX(7),
    sheetY: STATUS_ROW1_Y,
    accentHex: '#2EE6D0',
    motif: 'Cyan bolt',
    details: 'Jagged electric cyan-and-teal lightning bolt with cream highlights and flanking static sparks.',
    bitmap: BM_ST_ELECTRIFIED,
  },

  // Bottom Grid Row 2: 8 Status Icons
  {
    id: 'status_healing',
    name: 'Healing',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 0,
    sheetX: colX(0),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#4CD97B',
    motif: 'Green plus',
    details: 'Bold symmetrical emerald green medical plus with cream highlight rim and deep green bevel.',
    bitmap: BM_ST_HEALING,
  },
  {
    id: 'status_buff_up',
    name: 'Buff Up',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 1,
    sheetX: colX(1),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#4CD97B',
    motif: 'Green arrow up',
    details: 'Chunky upward emerald arrow with bright cream leading edge and shaded dark green side.',
    bitmap: BM_ST_BUFF_UP,
  },
  {
    id: 'status_debuff_down',
    name: 'Debuff Down',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 2,
    sheetX: colX(2),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#E64852',
    motif: 'Red arrow down',
    details: 'Chunky downward crimson arrow matching Buff Up proportions with warm peach top lip.',
    bitmap: BM_ST_DEBUFF_DOWN,
  },
  {
    id: 'status_plasma_charge',
    name: 'Plasma Charge',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 3,
    sheetX: colX(3),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#2EE6D0',
    motif: 'Teal bar',
    details: 'Armored mini horizontal energy bar packed with three segmented glowing teal plasma cells.',
    bitmap: BM_ST_PLASMA,
  },
  {
    id: 'status_overdrive',
    name: 'Overdrive',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 4,
    sheetX: colX(4),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#F6CA4E',
    motif: 'Yellow bolt',
    details: 'High-voltage gold-yellow surge bolt with white-cream core and warm orbiting charge sparks.',
    bitmap: BM_ST_OVERDRIVE,
  },
  {
    id: 'status_poisoned',
    name: 'Poisoned',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 5,
    sheetX: colX(5),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#4CD97B',
    motif: 'Green drop',
    details: 'Plump emerald venom droplet with glossy cream catch-light and a tiny rising toxic bubble.',
    bitmap: BM_ST_POISONED,
  },
  {
    id: 'status_slowed',
    name: 'Slowed',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 6,
    sheetX: colX(6),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#F2C28D',
    motif: 'Snail',
    details: 'Cute chunky pixel snail with a coiled peach-and-gold spiral shell and tiny lilac eye stalks.',
    bitmap: BM_ST_SLOWED,
  },
  {
    id: 'status_invulnerable',
    name: 'Invulnerable',
    category: 'status',
    categoryLabel: 'Status · Row 2',
    row: 2,
    col: 7,
    sheetX: colX(7),
    sheetY: STATUS_ROW2_Y,
    accentHex: '#F6CA4E',
    motif: 'Gold star',
    details: 'Gleaming chunky 5-point gold star with cream top-left gleam and bronze lower-right bevel.',
    bitmap: BM_ST_INVULN,
  },
];

export const GAME_UI_ICONS: GameUiIconDef[] = RAW_SPECS.map((spec, i) => ({
  ...spec,
  index: i + 1,
  width: UI_ICON_SIZE,
  height: UI_ICON_SIZE,
  drawFn: () => renderCachedIcon(spec.id, spec.bitmap),
}));

const iconSheetCache = new Map<UiSheetBgMode, HTMLCanvasElement>();

export function buildGameUiIconSheetGrid(bgMode: UiSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(UI_ICON_SHEET_W, UI_ICON_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(GAME_UI_ICON_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const icon of GAME_UI_ICONS) {
    const pg = isRankBadgeId(icon.id)
      ? buildRankBadgeGrid(icon.id, 0)
      : buildIconGrid(icon.bitmap, true);
    for (let y = 0; y < pg.h; y++) {
      for (let x = 0; x < pg.w; x++) {
        const si = (y * pg.w + x) * 4;
        if (pg.data[si + 3] > 0) {
          sheet.set(icon.sheetX + x, icon.sheetY + y, [
            pg.data[si],
            pg.data[si + 1],
            pg.data[si + 2],
            pg.data[si + 3],
          ]);
        }
      }
    }
  }

  return sheet;
}

/**
 * Generates the complete Rank Badges (6 in a row) + Status Icons (8×2) sheet (186×82 native pixels).
 * Contains ZERO text, ZERO letters, ZERO numbers.
 */
export function makeGameUiIconSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const hit = iconSheetCache.get(bgMode);
  if (hit) return hit;

  const canvas = buildGameUiIconSheetGrid(bgMode).toCanvas();
  iconSheetCache.set(bgMode, canvas);
  return canvas;
}

export function buildGameUiIconMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_ui_badges_and_icons',
      iconSize: { width: UI_ICON_SIZE, height: UI_ICON_SIZE },
      rankRowCount: 6,
      statusGrid: { columns: 8, rows: 2 },
      gapX: UI_ICON_GAP_X,
      gapY: UI_ICON_GAP_Y,
      sectionGap: UI_ICON_SECTION_GAP,
      margin: UI_ICON_MARGIN,
      sheetWidth: UI_ICON_SHEET_W,
      sheetHeight: UI_ICON_SHEET_H,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    icons: GAME_UI_ICONS.map((ic) => ({
      index: ic.index,
      id: ic.id,
      name: ic.name,
      category: ic.category,
      motif: ic.motif,
      x: ic.sheetX,
      y: ic.sheetY,
      width: ic.width,
      height: ic.height,
    })),
  };
}
