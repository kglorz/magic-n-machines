/**
 * Procedural Pixel Art Game UI Synergy Emblem Icons Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky 24×24 square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing
 * - Dark navy outlines (#1B1830), NEVER pure black on assets
 * - Strictly <= 15 flat asset colors per faction (+ #000000 pure black sheet bg = <= 16 unique colors max)
 * - Two Factions, each with 5 Synergy Emblems in order:
 *     1. Vanguard   — shield + glowing mana/energy drop
 *     2. Skirmisher — winged/thruster boot + three speed streaks
 *     3. Precision  — crosshair/targeting reticle + bright center spark
 *     4. Artillery  — three arrows/laser bolts flying right + glowing tail orb/core
 *     5. Dominion   — hourglass + wrapped chain link
 * - 3 Synergy Tiers (5 equal 24×24 cells per row on black):
 *     Row 1 (inactive): Muted gray version of each emblem
 *     Row 2 (lv1):      Normal faction color + '1' suffix at bottom right
 *     Row 3 (lv2):      Brighter, more robust color + '2' suffix at bottom right
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_SYN_SIZE = 24;
export const UI_SYN_MARGIN = 6;
export const UI_SYN_GAP_X = 6;
export const UI_SYN_GAP_Y = 6;
export const UI_SYN_COLS = 5;
export const UI_SYN_ROWS = 3;

export const UI_SYN_SHEET_W =
  UI_SYN_MARGIN * 2 + UI_SYN_SIZE * UI_SYN_COLS + UI_SYN_GAP_X * (UI_SYN_COLS - 1); // 156px
export const UI_SYN_SHEET_H =
  UI_SYN_MARGIN * 2 + UI_SYN_SIZE * UI_SYN_ROWS + UI_SYN_GAP_Y * (UI_SYN_ROWS - 1); // 96px
export const UI_SYN_ROW_SHEET_H = UI_SYN_MARGIN * 2 + UI_SYN_SIZE; // 36px

export type SynergyFaction = 'humanity' | 'machines';
export type SynergyId = 'vanguard' | 'skirmisher' | 'precision' | 'artillery' | 'dominion';
export type SynergyTier = 'inactive' | 'lv1' | 'lv2';
export type SynergySheetFilter = 'all' | SynergyTier;

/* ============================================================================
 *  HUMANITY PALETTE (15 flat asset colors + #000000 black sheet bg = 16 max)
 * ============================================================================ */

export const GAME_UI_SYNERGY_PAL = {
  outline: hex('#1B1830'),     // 1. O — Dark navy outline
  purpleDark: hex('#2A2347'),  // 2. P — Round dark-purple badge interior
  purpleMid: hex('#3B3360'),   // 3. M — Subtle upper inner badge ring / deep shadow
  grayDark: hex('#5B5675'),    // 4. S — Muted dark gray (inactive shade / chain shadow)
  lilac: hex('#8A84A8'),       // 5. L — Thin lighter badge border (Lv1) / inactive mid / chain mid
  grayLight: hex('#B8B4C8'),   // 6. C — Muted light gray (inactive highlight / chain highlight)
  bronze: hex('#B57C36'),      // 7. B — Warm gold/peach deep shadow
  amber: hex('#E89E4A'),       // 8. A — Warm amber mid-shadow
  peach: hex('#F2C28D'),       // 9. H — Warm peach primary symbol body
  gold: hex('#F6CA4E'),        // 10. Y — Warm gold symbol trim & Lv2 border
  goldBright: hex('#FFE885'),  // 11. G — Bright luminous gold (Lv2 highlight/rim)
  cream: hex('#FFF4DC'),       // 12. W — Radiant cream-white specular & sparks
  manaDark: hex('#1D6FD8'),    // 13. D — Deep mana blue shadow
  manaBlue: hex('#42B6FF'),    // 14. U — Glowing mana blue body
  manaIce: hex('#9EE8FF'),     // 15. I — Bright ice-blue mana core gleam
  sheetBlack: hex('#000000'),  // 16. Solid pure black sheet background ONLY
} as const;

const HUMANITY_CHAR_COLOR: Record<string, ColorRGBA> = {
  O: GAME_UI_SYNERGY_PAL.outline,
  P: GAME_UI_SYNERGY_PAL.purpleDark,
  M: GAME_UI_SYNERGY_PAL.purpleMid,
  S: GAME_UI_SYNERGY_PAL.grayDark,
  L: GAME_UI_SYNERGY_PAL.lilac,
  C: GAME_UI_SYNERGY_PAL.grayLight,
  B: GAME_UI_SYNERGY_PAL.bronze,
  A: GAME_UI_SYNERGY_PAL.amber,
  H: GAME_UI_SYNERGY_PAL.peach,
  Y: GAME_UI_SYNERGY_PAL.gold,
  G: GAME_UI_SYNERGY_PAL.goldBright,
  W: GAME_UI_SYNERGY_PAL.cream,
  D: GAME_UI_SYNERGY_PAL.manaDark,
  U: GAME_UI_SYNERGY_PAL.manaBlue,
  I: GAME_UI_SYNERGY_PAL.manaIce,
};

export const GAME_UI_SYNERGY_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Icon & badge outline' },
  { name: 'Badge Purple', hex: '#2A2347', role: 'Round badge interior' },
  { name: 'Inner Purple', hex: '#3B3360', role: 'Lv2 inner glow rim' },
  { name: 'Muted Slate', hex: '#5B5675', role: 'Inactive / chain shadow' },
  { name: 'Border Lilac', hex: '#8A84A8', role: 'Lv1 border / inactive mid' },
  { name: 'Steel Silver', hex: '#B8B4C8', role: 'Inactive light / chain' },
  { name: 'Deep Bronze', hex: '#B57C36', role: 'Gold / peach shadow' },
  { name: 'Warm Amber', hex: '#E89E4A', role: 'Mid warm gold shade' },
  { name: 'Warm Peach', hex: '#F2C28D', role: 'Primary emblem body' },
  { name: 'Medieval Gold', hex: '#F6CA4E', role: 'Gold trim & Lv2 rim' },
  { name: 'Radiant Gold', hex: '#FFE885', role: 'Lv2 bright robust gold' },
  { name: 'Spark Cream', hex: '#FFF4DC', role: 'Star spark / numeral gleam' },
  { name: 'Mana Deep', hex: '#1D6FD8', role: 'Mana drop shadow' },
  { name: 'Mana Glow', hex: '#42B6FF', role: 'Vanguard glowing mana' },
  { name: 'Mana Ice', hex: '#9EE8FF', role: 'Mana core specular' },
];

/* ============================================================================
 *  MACHINES PALETTE (15 flat asset colors + #000000 black sheet bg = 16 max)
 * ============================================================================ */

export const MACHINE_SYNERGY_PAL = {
  outline: hex('#1B1830'),     // 1. O — Dark navy outline
  steelDark: hex('#1C283C'),   // 2. P — Round dark steel-blue badge interior
  steelMid: hex('#2A3B56'),    // 3. M — Armored steel midtone / Lv2 upper glow ring
  inactiveBg: hex('#252938'),  // 4. N — Muted charcoal-gray inactive badge interior
  slateDark: hex('#53627A'),   // 5. S — Muted gray (inactive shade / armor shadow)
  slateMid: hex('#8092AB'),    // 6. L — Cool steel-gray (chain / inactive mid / armor plate)
  silverLight: hex('#B8C7D9'), // 7. C — Silver-steel highlight (armor trim / inactive light)
  tealDeep: hex('#126E70'),    // 8. D — Deep circuit teal shadow
  tealDark: hex('#188C84'),    // 9. K — Teal border shade / energy shadow
  teal: hex('#2EE6D0'),        // 10. T — Glowing Machines teal-cyan (#2EE6D0)
  tealBright: hex('#6DF5E6'),  // 11. B — Bright robust Lv2 cyan-teal highlight
  ice: hex('#9EE8FF'),         // 12. I — Electric ice-cyan core rim
  energyBlue: hex('#218EEB'),  // 13. U — Blue-teal energy drop midtone
  energyDeep: hex('#175BB5'),  // 14. E — Deep blue-teal drop shadow
  sparkWhite: hex('#ECFCFF'),  // 15. W — Radiant cool white-cyan spark & numeral gleam
  sheetBlack: hex('#000000'),  // 16. Solid pure black sheet background ONLY
} as const;

const MACHINE_CHAR_COLOR: Record<string, ColorRGBA> = {
  O: MACHINE_SYNERGY_PAL.outline,
  P: MACHINE_SYNERGY_PAL.steelDark,
  M: MACHINE_SYNERGY_PAL.steelMid,
  N: MACHINE_SYNERGY_PAL.inactiveBg,
  S: MACHINE_SYNERGY_PAL.slateDark,
  L: MACHINE_SYNERGY_PAL.slateMid,
  C: MACHINE_SYNERGY_PAL.silverLight,
  D: MACHINE_SYNERGY_PAL.tealDeep,
  K: MACHINE_SYNERGY_PAL.tealDark,
  T: MACHINE_SYNERGY_PAL.teal,
  B: MACHINE_SYNERGY_PAL.tealBright,
  I: MACHINE_SYNERGY_PAL.ice,
  U: MACHINE_SYNERGY_PAL.energyBlue,
  E: MACHINE_SYNERGY_PAL.energyDeep,
  W: MACHINE_SYNERGY_PAL.sparkWhite,
};

export const MACHINE_SYNERGY_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Icon & badge outline' },
  { name: 'Steel Badge', hex: '#1C283C', role: 'Dark steel-blue interior' },
  { name: 'Armor Mid', hex: '#2A3B56', role: 'Armor plate / Lv2 inner rim' },
  { name: 'Muted Charcoal', hex: '#252938', role: 'Inactive badge interior' },
  { name: 'Slate Shadow', hex: '#53627A', role: 'Inactive / armor shadow' },
  { name: 'Steel Gray', hex: '#8092AB', role: 'Armor plate / inactive mid' },
  { name: 'Silver Trim', hex: '#B8C7D9', role: 'Armor gleam / chain / inactive' },
  { name: 'Circuit Deep', hex: '#126E70', role: 'Circuit channel shadow' },
  { name: 'Teal Shade', hex: '#188C84', role: 'Teal border shadow' },
  { name: 'Machines Teal', hex: '#2EE6D0', role: 'Primary glowing teal-cyan' },
  { name: 'Luminous Teal', hex: '#6DF5E6', role: 'Lv2 bright robust teal' },
  { name: 'Ice Cyan', hex: '#9EE8FF', role: 'Core rim & thruster flare' },
  { name: 'Charge Blue', hex: '#218EEB', role: 'Blue-teal energy drop' },
  { name: 'Deep Charge', hex: '#175BB5', role: 'Energy drop shadow' },
  { name: 'Spark Cyan', hex: '#ECFCFF', role: 'Center spark & numeral gleam' },
];

export interface SynergyArchetype {
  faction: SynergyFaction;
  id: SynergyId;
  col: number;
  name: string;
  effect: string;
  motif: string;
  details: string;
  accentHex: string;
  bitmap: readonly string[];
  lv2Boost?: readonly string[];
}

export interface GameUiSynergyIconDef {
  id: string;
  faction: SynergyFaction;
  synergyId: SynergyId;
  tier: SynergyTier;
  tierLabel: string;
  index: number;
  name: string;
  fullName: string;
  effect: string;
  motif: string;
  details: string;
  row: number;
  col: number;
  sheetX: number;
  sheetY: number;
  width: number;
  height: number;
  accentHex: string;
  drawFn: () => HTMLCanvasElement;
}

/* ============================================================================
 *  24×24 ROUND BADGE BASES (1px border + 1px #1B1830 outline)
 * ============================================================================ */

const BADGE_HUMANITY_LV1: readonly string[] = [
  '........................',
  '........YYYYYYYY........',
  '......YYPPPPPPPPYY......',
  '....YYPPPPPPPPPPPPYY....',
  '...YPPPPPPPPPPPPPPPPY...',
  '..YPPPPPPPPPPPPPPPPPPY..',
  '..YPPPPPPPPPPPPPPPPPPY..',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPY.',
  '.YPPPPPPPPPPPPPPPPPPPPA.',
  '..YPPPPPPPPPPPPPPPPPPA..',
  '..YPPPPPPPPPPPPPPPPPPA..',
  '...YPPPPPPPPPPPPPPPPA...',
  '....YYPPPPPPPPPPPPAA....',
  '......YYPPPPPPPPAA......',
  '........AAAAAAAA........',
  '........................',
];

const BADGE_HUMANITY_INACTIVE: readonly string[] = [
  '........................',
  '........SSSSSSSS........',
  '......SSPPPPPPPPSS......',
  '....SSPPPPPPPPPPPPSS....',
  '...SPPPPPPPPPPPPPPPPS...',
  '..SPPPPPPPPPPPPPPPPPPS..',
  '..SPPPPPPPPPPPPPPPPPPS..',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '.SPPPPPPPPPPPPPPPPPPPPS.',
  '..SPPPPPPPPPPPPPPPPPPS..',
  '..SPPPPPPPPPPPPPPPPPPS..',
  '...SPPPPPPPPPPPPPPPPS...',
  '....SSPPPPPPPPPPPPSS....',
  '......SSPPPPPPPPSS......',
  '........SSSSSSSS........',
  '........................',
];

const BADGE_HUMANITY_LV2: readonly string[] = [
  '........................',
  '........GGYYYYYY........',
  '......GGMMMMMMMMYY......',
  '....GGMMPPPPPPPPMMYY....',
  '...GMMPPPPPPPPPPPPMMY...',
  '..GMPPPPPPPPPPPPPPPPMY..',
  '..YMPPPPPPPPPPPPPPPPMY..',
  '.YMPPPPPPPPPPPPPPPPPPMB.',
  '.YMPPPPPPPPPPPPPPPPPPMB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '.YPPPPPPPPPPPPPPPPPPPPB.',
  '..YPPPPPPPPPPPPPPPPPPB..',
  '..YPPPPPPPPPPPPPPPPPPB..',
  '...YPPPPPPPPPPPPPPPPB...',
  '....YYPPPPPPPPPPPPBB....',
  '......YYPPPPPPPPBB......',
  '........BBBBBBBB........',
  '........................',
];

// Machines round dark steel-blue badges (thin teal border, #2EE6D0)
const BADGE_MACHINE_LV1: readonly string[] = [
  '........................',
  '........BBTTTTTT........',
  '......BBPPPPPPPPTT......',
  '....BBPPPPPPPPPPPPTT....',
  '...BPPPPPPPPPPPPPPPPT...',
  '..BPPPPPPPPPPPPPPPPPPT..',
  '..TPPPPPPPPPPPPPPPPPPT..',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPT.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '..TPPPPPPPPPPPPPPPPPPK..',
  '..TPPPPPPPPPPPPPPPPPPK..',
  '...TPPPPPPPPPPPPPPPPK...',
  '....TTPPPPPPPPPPPPKK....',
  '......TTPPPPPPPPKK......',
  '........KKKKKKKK........',
  '........................',
];

const BADGE_MACHINE_INACTIVE: readonly string[] = [
  '........................',
  '........SSSSSSSS........',
  '......SSNNNNNNNNSS......',
  '....SSNNNNNNNNNNNNSS....',
  '...SNNNNNNNNNNNNNNNNS...',
  '..SNNNNNNNNNNNNNNNNNNS..',
  '..SNNNNNNNNNNNNNNNNNNS..',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '.SNNNNNNNNNNNNNNNNNNNNS.',
  '..SNNNNNNNNNNNNNNNNNNS..',
  '..SNNNNNNNNNNNNNNNNNNS..',
  '...SNNNNNNNNNNNNNNNNS...',
  '....SSNNNNNNNNNNNNSS....',
  '......SSNNNNNNNNSS......',
  '........SSSSSSSS........',
  '........................',
];

const BADGE_MACHINE_LV2: readonly string[] = [
  '........................',
  '........WWBBBBBB........',
  '......WWMMMMMMMMBB......',
  '....WWMMTTTTTTTTMMBB....',
  '...WMMPPPPPPPPPPPPMMB...',
  '..WMPPPPPPPPPPPPPPPPMB..',
  '..BMPPPPPPPPPPPPPPPPMB..',
  '.BMPPPPPPPPPPPPPPPPPPMK.',
  '.BMPPPPPPPPPPPPPPPPPPMK.',
  '.BPPPPPPPPPPPPPPPPPPPPK.',
  '.BPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '.TPPPPPPPPPPPPPPPPPPPPK.',
  '..TPPPPPPPPPPPPPPPPPPK..',
  '..TPPPPPPPPPPPPPPPPPPK..',
  '...TPPPPPPPPPPPPPPPPK...',
  '....TTPPPPPPPPPPPPKK....',
  '......TTPPPPPPPPKK......',
  '........DDDDDDDD........',
  '........................',
];

/* ============================================================================
 *  HUMANITY 5 SYNERGY SYMBOL BITMAPS (24×24, Warm Gold & Peach)
 * ============================================================================ */

const BM_HUM_VANGUARD: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '......WWWWYYYYYYBB......',
  '......WHHHHHYYYYAB......',
  '......WHHHOOOOYYAB......',
  '......WHHHOIIOYYAB......',
  '......WHHOIWUUOYAB......',
  '......WHHOIUUDOYAB......',
  '......WHHOUUDDOAAB......',
  '......WHHHOUDOAAAB......',
  '......WHHHOOOOAAAB......',
  '.......WHHHAAAABB.......',
  '.......WHHAAAAABB.......',
  '........WHAAAABB........',
  '.........WAAABB.........',
  '..........BBBB..........',
  '...........BB...........',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_BOOST_VANGUARD: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '......WWWWWWWWGGGY......',
  '......WGGGGGGGGGGY......',
  '........................',
  '...........WW...........',
  '..........WWI...........',
  '..........WIIU..........',
  '..........IIUU..........',
  '...........IU...........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_SKIRMISHER: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WWW..............',
  '.......WYYW.............',
  '......WWYYYW............',
  '...WWY..WYYW.WYYHB......',
  '.........WYYWHHHHB......',
  '..........WYOHHHB.......',
  '...WWYYH.....WHHB.......',
  '.............WHHB.......',
  '............WHHHAB......',
  '....WWYY....WHHHYYB.....',
  '............WYYAAAB.....',
  '............BBBBBB......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_BOOST_SKIRMISHER: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WWW..............',
  '.......WGGW.............',
  '......WWGGGW............',
  '..WWWG..WGGW.WGGGY......',
  '.........WGGWGGGGY......',
  '........................',
  '..WWWGGH................',
  '........................',
  '........................',
  '...WWGG.................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_PRECISION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '...........WY...........',
  '...........WY...........',
  '.........WWWWYB.........',
  '.......WH..WY..YB.......',
  '.......H........B.......',
  '......H....YY....B......',
  '......H....WW....B......',
  '....WWYY.YWWWWY.YYBB....',
  '....HHAA.YWWWWY.AABB....',
  '......A....WW....B......',
  '......A....YY....B......',
  '.......A........B.......',
  '.......AB..AB..BB.......',
  '.........AAABBB.........',
  '...........AB...........',
  '...........AB...........',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_BOOST_PRECISION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '...........WW...........',
  '...........WG...........',
  '...........WG...........',
  '.........WWWWGG.........',
  '........................',
  '........................',
  '..........GWWG..........',
  '..........WWWW..........',
  '...WWWGG.WWWWWW.GGYY....',
  '...GGGYY.WWWWWW.YYAA....',
  '..........WWWW..........',
  '..........GWWG..........',
  '........................',
  '........................',
  '........................',
  '........................',
  '...........GG...........',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_ARTILLERY: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.........H.....Y........',
  '........YHHHHHHYWW......',
  '.........A.....B........',
  '.....YY.................',
  '....YWWY..H.....Y.......',
  '....YWWY.YHHHHHHYWW.....',
  '....YAAY..A.....B.......',
  '.....AA.................',
  '.........H.....Y........',
  '........YHHHHHHYWW......',
  '.........A.....B........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_BOOST_ARTILLERY: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '...............G........',
  '........GYYYYYYGWW......',
  '.....GG.................',
  '....GWWG................',
  '....WWWW..G.....G.......',
  '....WWWW.GYYYYYYGWW.....',
  '....GWWG................',
  '.....GG.................',
  '...............G........',
  '........GYYYYYYGWW......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_DOMINION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WWYYYYYYAB.......',
  '........WHHHHHAB........',
  '........WPHYYHPB........',
  '.........WPYYPB.........',
  '.........OWYYBO.........',
  '......CCLOOOOLCC........',
  '......COCWWCCCLS........',
  '......LLSOSSSOLS........',
  '.........OWYYBO.........',
  '.........WPYYPB.........',
  '........WPHYYHPB........',
  '........WHYYYYAB........',
  '.......HHYYYYAAAB.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_HUM_BOOST_DOMINION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WWGGGGGGGY.......',
  '........WGGGGGGY........',
  '........WPGGGGPY........',
  '........................',
  '........................',
  '......WWC....CWW........',
  '......W..WWWWW..C.......',
  '........................',
  '........................',
  '........................',
  '........WPGGGGPY........',
  '........WGGGGGGY........',
  '.......GGGGGYYYYY.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

/* ============================================================================
 *  MACHINES 5 SYNERGY SYMBOL BITMAPS (24×24, Glowing Teal-Cyan #2EE6D0 + Tech)
 * ============================================================================ */

// 1. Vanguard: Thick armored plate shield + glowing blue-teal energy drop + tiny circuit channels
const BM_MAC_VANGUARD: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......CCTTTTTTCC.......',
  '.....CCLLMTTTTMLLSS.....',
  '.....CLTTMMMMMMTTSS.....',
  '.....CLMMOOOOOOMMSS.....',
  '.....CLMMOITTOOMMSS.....',
  '.....CMMOIWUTUOMMSS.....',
  '.....CMMOIUUUEOMMSS.....',
  '.....CMMMOUUEEOMMSS.....',
  '.....CCMMOOTEOOMMSS.....',
  '......CMMOOOOOOMSS......',
  '......CTTMMMMMMTTS......',
  '.......CTMTTTTMTS.......',
  '........CMMMMMMS........',
  '.........SSSSSS.........',
  '..........SSSS..........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_MAC_BOOST_VANGUARD: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WWBBBBBBWW.......',
  '.....WWCCBTTTTBCCLL.....',
  '.....WCBBMMMMMMBBLL.....',
  '........................',
  '...........WW...........',
  '..........WWI...........',
  '..........WITT..........',
  '...........IUU..........',
  '...........IT...........',
  '........................',
  '......CBBMMMMMMBBC......',
  '.......CBWBBBBWBC.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 2. Skirmisher: Mechanical thruster boot + circuit joint + three speed streaks behind it
const BM_MAC_SKIRMISHER: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '............CCLLS.......',
  '............CTMLS.......',
  '...........CCMMLLS......',
  '...WTT.....CMTTMLS......',
  '...........CMMMLLS......',
  '...........CLMMLS.......',
  '..WTTT....WWCLLLS.......',
  '..........TTCMMMLLS.....',
  '...........CCMMMTTLS....',
  '...WTT...WTCCMLLLLLLS...',
  '...........CSMMMMMMSS...',
  '...........SSSSSSSSS....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_MAC_BOOST_SKIRMISHER: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '............WWCCC.......',
  '............CWBLC.......',
  '........................',
  '..WWBB..................',
  '.............BB.........',
  '........................',
  '.WWBBB....WW............',
  '..........BB............',
  '................BB......',
  '..WWBB...WW.............',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 3. Precision: Targeting reticle with circuit bracket ticks + small bright center spark
const BM_MAC_PRECISION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '...........WT...........',
  '......TT...WT...TK......',
  '.....T..TT.KK.TT..K.....',
  '.....T............K.....',
  '......T..........K......',
  '...........TT...........',
  '....TT.....WW.....KK....',
  '...WWT..TWWWWWT..TKK....',
  '...KKD..TWWWWWT..KDD....',
  '....KK.....WW.....DD....',
  '...........TT...........',
  '......K..........D......',
  '.....K............D.....',
  '.....K..KK.DD.KK..D.....',
  '......KK...KD...DD......',
  '...........KD...........',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_MAC_BOOST_PRECISION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '...........WW...........',
  '...........WB...........',
  '......BB...WB...BT......',
  '.....B..BB....BB..T.....',
  '........................',
  '........................',
  '..........BWWB..........',
  '..........WWWW..........',
  '...WWBB.WWWWWWWW.BBTT...',
  '...BBTT.WWWWWWWW.TTKK...',
  '..........WWWW..........',
  '..........BWWB..........',
  '........................',
  '........................',
  '.....T..TT....TT..T.....',
  '......TT...TB...TT......',
  '...........TB...........',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 4. Artillery: Three laser bolts in a row flying right + glowing energy core at the tail
const BM_MAC_ARTILLERY: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.........KTTTTWT........',
  '........KTTWWWWWWT......',
  '.........DKKKKKKD.......',
  '.....TT.................',
  '....TWWTT.KTTTTWT.......',
  '....TWWTKTWWWWWWTW......',
  '....TDDTT.DKKKKKKD......',
  '.....DD.................',
  '.........KTTTTWT........',
  '........KTTWWWWWWT......',
  '.........DKKKKKKD.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_MAC_BOOST_ARTILLERY: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.........TBBBBWB........',
  '........BBWWWWWWWWB.....',
  '.....BB.................',
  '....BWWB................',
  '....WWWWB.TBBBBWB.......',
  '....WWWWB.BWWWWWWWWB....',
  '....BWWB................',
  '.....BB.................',
  '.........TBBBBWB........',
  '........BBWWWWWWWWB.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

// 5. Dominion: Armored hourglass with glowing teal glass + metallic chain link wrapped around waist
const BM_MAC_DOMINION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......CTMMMMMMTC.......',
  '........CWWTTTKS........',
  '........CWTTTTKS........',
  '.........CKTTKS.........',
  '.........OKTKKO.........',
  '......CCLOOOOLCC........',
  '......COCWWCCCLS........',
  '......LLSOSSSOLS........',
  '.........OWTTKO.........',
  '.........CWTTKS.........',
  '........CWTTTTKS........',
  '........CTTTTTKS........',
  '.......CTMMMMMMTC.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const BM_MAC_BOOST_DOMINION: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......WBCCCCCCBW.......',
  '........CWWBBBBT........',
  '........CWWBBBBT........',
  '.........CWBBBT.........',
  '........................',
  '......WWC....CWW........',
  '......W..WWWWW..C.......',
  '........................',
  '.........OWBWT..........',
  '.........CWBBBT.........',
  '........CWWBBBBT........',
  '........CBBBBBBT........',
  '.......WBCCCCCCBW.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

/* ============================================================================
 *  BOTTOM-RIGHT TIER SUFFIXES ('1' and '2') WITH #1B1830 BACKING
 * ============================================================================ */

const SUFFIX_1: readonly string[] = [
  '.WW.',
  '..W.',
  '..Y.',
  '..Y.',
  '.YYY',
];

const SUFFIX_2: readonly string[] = [
  '.WW.',
  'W..W',
  '..W.',
  '.Y..',
  'YYYY',
];

const REMAP_HUMANITY_INACTIVE: Record<string, string> = {
  W: 'C',
  G: 'C',
  Y: 'L',
  H: 'L',
  I: 'C',
  U: 'L',
  D: 'S',
  A: 'S',
  B: 'S',
  C: 'C',
  L: 'L',
  S: 'S',
  P: 'P',
  O: 'O',
};

const REMAP_HUMANITY_LV2: Record<string, string> = {
  B: 'A',
  A: 'H',
  H: 'Y',
  Y: 'G',
  G: 'G',
  W: 'W',
  D: 'U',
  U: 'I',
  I: 'W',
  C: 'W',
  L: 'C',
  S: 'L',
  P: 'P',
  O: 'O',
};

const REMAP_MACHINE_INACTIVE: Record<string, string> = {
  W: 'C',
  B: 'C',
  I: 'C',
  T: 'L',
  U: 'L',
  K: 'S',
  D: 'S',
  E: 'S',
  C: 'C',
  L: 'L',
  S: 'S',
  M: 'S',
  P: 'N',
  N: 'N',
  O: 'O',
};

const REMAP_MACHINE_LV2: Record<string, string> = {
  D: 'K',
  K: 'T',
  T: 'B',
  B: 'I',
  I: 'W',
  E: 'U',
  U: 'T',
  S: 'L',
  L: 'C',
  C: 'W',
  M: 'L',
  W: 'W',
  P: 'P',
  O: 'O',
};

function applyOutlineAroundOpaque(g: PixelGrid, outlineColor: ColorRGBA): void {
  const copy = new Uint8ClampedArray(g.data);
  const w = g.w;
  const h = g.h;
  const isLit = (xx: number, yy: number) =>
    xx >= 0 && yy >= 0 && xx < w && yy < h && copy[(yy * w + xx) * 4 + 3] > 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (copy[(y * w + x) * 4 + 3] > 0) continue;
      if (isLit(x - 1, y) || isLit(x + 1, y) || isLit(x, y - 1) || isLit(x, y + 1)) {
        g.set(x, y, outlineColor);
      }
    }
  }
}

function buildSynergyGrid(arch: SynergyArchetype, tier: SynergyTier): PixelGrid {
  const isMachine = arch.faction === 'machines';
  const charMap = isMachine ? MACHINE_CHAR_COLOR : HUMANITY_CHAR_COLOR;
  const outlineCol = isMachine ? MACHINE_SYNERGY_PAL.outline : GAME_UI_SYNERGY_PAL.outline;
  const g = new PixelGrid(UI_SYN_SIZE, UI_SYN_SIZE);

  // 1. Round badge + 1px #1B1830 outline
  const badgeRows = isMachine
    ? tier === 'inactive'
      ? BADGE_MACHINE_INACTIVE
      : tier === 'lv2'
        ? BADGE_MACHINE_LV2
        : BADGE_MACHINE_LV1
    : tier === 'inactive'
      ? BADGE_HUMANITY_INACTIVE
      : tier === 'lv2'
        ? BADGE_HUMANITY_LV2
        : BADGE_HUMANITY_LV1;

  for (let y = 0; y < UI_SYN_SIZE; y++) {
    const row = badgeRows[y] ?? '';
    for (let x = 0; x < UI_SYN_SIZE; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = charMap[ch];
      if (col) g.set(x, y, col);
    }
  }
  applyOutlineAroundOpaque(g, outlineCol);

  // 2. Symbol layer
  const remapInactive = isMachine ? REMAP_MACHINE_INACTIVE : REMAP_HUMANITY_INACTIVE;
  const remapLv2 = isMachine ? REMAP_MACHINE_LV2 : REMAP_HUMANITY_LV2;

  const sym = new PixelGrid(UI_SYN_SIZE, UI_SYN_SIZE);
  for (let y = 0; y < UI_SYN_SIZE; y++) {
    const row = arch.bitmap[y] ?? '';
    for (let x = 0; x < UI_SYN_SIZE; x++) {
      let ch = row[x];
      if (!ch || ch === '.') continue;
      if (tier === 'inactive') {
        ch = remapInactive[ch] ?? ch;
      } else if (tier === 'lv2') {
        ch = remapLv2[ch] ?? ch;
      }
      const col = charMap[ch];
      if (col) sym.set(x, y, col);
    }
  }

  if (tier === 'lv2' && arch.lv2Boost) {
    for (let y = 0; y < UI_SYN_SIZE; y++) {
      const row = arch.lv2Boost[y] ?? '';
      for (let x = 0; x < UI_SYN_SIZE; x++) {
        const ch = row[x];
        if (!ch || ch === '.') continue;
        const col = charMap[ch];
        if (col) sym.set(x, y, col);
      }
    }
  }

  // Wrap non-outline symbol pixels with 1px #1B1830 outline
  const symCopy = new Uint8ClampedArray(sym.data);
  const symIsColored = (xx: number, yy: number) => {
    if (xx < 0 || yy < 0 || xx >= UI_SYN_SIZE || yy >= UI_SYN_SIZE) return false;
    const i = (yy * UI_SYN_SIZE + xx) * 4;
    if (symCopy[i + 3] === 0) return false;
    return !(
      symCopy[i] === outlineCol[0] &&
      symCopy[i + 1] === outlineCol[1] &&
      symCopy[i + 2] === outlineCol[2]
    );
  };

  for (let y = 0; y < UI_SYN_SIZE; y++) {
    for (let x = 0; x < UI_SYN_SIZE; x++) {
      const i = (y * UI_SYN_SIZE + x) * 4;
      if (symCopy[i + 3] > 0) continue;
      if (
        symIsColored(x - 1, y) ||
        symIsColored(x + 1, y) ||
        symIsColored(x, y - 1) ||
        symIsColored(x, y + 1)
      ) {
        sym.set(x, y, outlineCol);
      }
    }
  }

  for (let y = 0; y < UI_SYN_SIZE; y++) {
    for (let x = 0; x < UI_SYN_SIZE; x++) {
      const i = (y * UI_SYN_SIZE + x) * 4;
      if (sym.data[i + 3] > 0) {
        g.set(x, y, [sym.data[i], sym.data[i + 1], sym.data[i + 2], sym.data[i + 3]]);
      }
    }
  }

  // 3. Bottom-right level suffix ('1' for lv1, '2' for lv2)
  if (tier === 'lv1' || tier === 'lv2') {
    const glyph = tier === 'lv1' ? SUFFIX_1 : SUFFIX_2;
    const gx0 = 18;
    const gy0 = 17;

    for (let ry = 0; ry < glyph.length; ry++) {
      for (let rx = 0; rx < glyph[ry].length; rx++) {
        if (glyph[ry][rx] === '.') continue;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const px = gx0 + rx + ox;
            const py = gy0 + ry + oy;
            if (px >= 0 && px < UI_SYN_SIZE && py >= 0 && py < UI_SYN_SIZE) {
              g.set(px, py, outlineCol);
            }
          }
        }
      }
    }

    for (let ry = 0; ry < glyph.length; ry++) {
      for (let rx = 0; rx < glyph[ry].length; rx++) {
        const ch = glyph[ry][rx];
        if (ch === '.') continue;
        const px = gx0 + rx;
        const py = gy0 + ry;
        const col = isMachine
          ? tier === 'lv2'
            ? ch === 'W'
              ? MACHINE_SYNERGY_PAL.sparkWhite
              : MACHINE_SYNERGY_PAL.tealBright
            : ch === 'W'
              ? MACHINE_SYNERGY_PAL.sparkWhite
              : MACHINE_SYNERGY_PAL.teal
          : tier === 'lv2'
            ? ch === 'W'
              ? GAME_UI_SYNERGY_PAL.cream
              : GAME_UI_SYNERGY_PAL.goldBright
            : ch === 'W'
              ? GAME_UI_SYNERGY_PAL.cream
              : GAME_UI_SYNERGY_PAL.gold;
        g.set(px, py, col);
      }
    }
  }

  return g;
}

export const HUMANITY_SYNERGY_ARCHETYPES: SynergyArchetype[] = [
  {
    faction: 'humanity',
    id: 'vanguard',
    col: 0,
    name: 'Vanguard',
    effect: 'Taking damage turns into mana',
    motif: 'Shield + glowing blue mana drop',
    details:
      'Sturdy warm gold-and-peach medieval heater shield with a glowing blue mana droplet centered inside.',
    accentHex: '#42B6FF',
    bitmap: BM_HUM_VANGUARD,
    lv2Boost: BM_HUM_BOOST_VANGUARD,
  },
  {
    faction: 'humanity',
    id: 'skirmisher',
    col: 1,
    name: 'Skirmisher',
    effect: 'Fast movement',
    motif: 'Winged boot + three speed streaks',
    details:
      'Cuffed medieval boot with a swept wing in warm gold and peach, trailed by three horizontal speed streaks.',
    accentHex: '#F2C28D',
    bitmap: BM_HUM_SKIRMISHER,
    lv2Boost: BM_HUM_BOOST_SKIRMISHER,
  },
  {
    faction: 'humanity',
    id: 'precision',
    col: 2,
    name: 'Precision',
    effect: 'Critical hits',
    motif: 'Crosshair + bright star spark',
    details:
      'Symmetrical warm gold crosshair reticle framing a sharp, radiant four-point star spark at dead center.',
    accentHex: '#FFE885',
    bitmap: BM_HUM_PRECISION,
    lv2Boost: BM_HUM_BOOST_PRECISION,
  },
  {
    faction: 'humanity',
    id: 'artillery',
    col: 3,
    name: 'Artillery',
    effect: 'Fast sustained fire',
    motif: 'Three arrows + glowing tail orb',
    details:
      'Three bold warm peach-and-gold arrows flying right in tight volley formation, launched by a glowing tail orb.',
    accentHex: '#F6CA4E',
    bitmap: BM_HUM_ARTILLERY,
    lv2Boost: BM_HUM_BOOST_ARTILLERY,
  },
  {
    faction: 'humanity',
    id: 'dominion',
    col: 4,
    name: 'Dominion',
    effect: 'Crowd control lasts longer',
    motif: 'Hourglass + wrapped chain link',
    details:
      'Medieval warm gold-and-peach hourglass bound across the waist by interlocking metallic chain links.',
    accentHex: '#B8B4C8',
    bitmap: BM_HUM_DOMINION,
    lv2Boost: BM_HUM_BOOST_DOMINION,
  },
];

export const MACHINE_SYNERGY_ARCHETYPES: SynergyArchetype[] = [
  {
    faction: 'machines',
    id: 'vanguard',
    col: 0,
    name: 'Vanguard',
    effect: 'Taking damage turns into charge',
    motif: 'Armored shield + blue-teal drop',
    details:
      'Thick steel-blue armored plate shield with glowing #2EE6D0 circuit channels and a blue-teal energy drop in the center.',
    accentHex: '#2EE6D0',
    bitmap: BM_MAC_VANGUARD,
    lv2Boost: BM_MAC_BOOST_VANGUARD,
  },
  {
    faction: 'machines',
    id: 'skirmisher',
    col: 1,
    name: 'Skirmisher',
    effect: 'Fast movement',
    motif: 'Thruster boot + three streaks',
    details:
      'Armored mechanical thruster boot with teal knee/ankle circuit vents and three glowing cyan-teal speed streaks behind it.',
    accentHex: '#2EE6D0',
    bitmap: BM_MAC_SKIRMISHER,
    lv2Boost: BM_MAC_BOOST_SKIRMISHER,
  },
  {
    faction: 'machines',
    id: 'precision',
    col: 2,
    name: 'Precision',
    effect: 'Critical hits',
    motif: 'Targeting reticle + bright spark',
    details:
      'Glowing teal-cyan targeting reticle with corner circuit brackets locking onto a sharp white-cyan center spark.',
    accentHex: '#9EE8FF',
    bitmap: BM_MAC_PRECISION,
    lv2Boost: BM_MAC_BOOST_PRECISION,
  },
  {
    faction: 'machines',
    id: 'artillery',
    col: 3,
    name: 'Artillery',
    effect: 'Fast sustained fire',
    motif: 'Three laser bolts + glowing core',
    details:
      'Three high-velocity teal-cyan laser bolts flying right in formation, powered by a small glowing core at the tail.',
    accentHex: '#2EE6D0',
    bitmap: BM_MAC_ARTILLERY,
    lv2Boost: BM_MAC_BOOST_ARTILLERY,
  },
  {
    faction: 'machines',
    id: 'dominion',
    col: 4,
    name: 'Dominion',
    effect: 'Crowd control lasts longer',
    motif: 'Teal hourglass + wrapped chain',
    details:
      'Steel-capped hourglass with glowing #2EE6D0 glass interior, bound around the waist by interlocking metallic chain links.',
    accentHex: '#2EE6D0',
    bitmap: BM_MAC_DOMINION,
    lv2Boost: BM_MAC_BOOST_DOMINION,
  },
];

// Keep alias export for existing references
export const GAME_UI_SYNERGIES = HUMANITY_SYNERGY_ARCHETYPES;

const TIER_META: Record<
  SynergyFaction,
  Array<{ tier: SynergyTier; row: number; label: string; suffixDesc: string }>
> = {
  humanity: [
    {
      tier: 'inactive',
      row: 0,
      label: 'Inactive (Gray)',
      suffixDesc: 'Muted cool-gray inactive synergy emblem.',
    },
    {
      tier: 'lv1',
      row: 1,
      label: 'Level 1 (Normal · 1)',
      suffixDesc: 'Normal warm gold & peach colors with a crisp "1" suffix at bottom right.',
    },
    {
      tier: 'lv2',
      row: 2,
      label: 'Level 2 (Bright · 2)',
      suffixDesc: 'Brighter, more robust gold rim & highlights with a crisp "2" suffix at bottom right.',
    },
  ],
  machines: [
    {
      tier: 'inactive',
      row: 0,
      label: 'Inactive (Gray)',
      suffixDesc: 'Muted cool-gray inactive synergy emblem.',
    },
    {
      tier: 'lv1',
      row: 1,
      label: 'Level 1 (Teal · 1)',
      suffixDesc: 'Normal glowing teal-cyan (#2EE6D0) on steel-blue with a crisp "1" suffix at bottom right.',
    },
    {
      tier: 'lv2',
      row: 2,
      label: 'Level 2 (Bright · 2)',
      suffixDesc: 'Brighter, more robust cyan-teal glow & rim with a crisp "2" suffix at bottom right.',
    },
  ],
};

const synergyIconCache = new Map<string, HTMLCanvasElement>();

function renderCachedSynergyIcon(arch: SynergyArchetype, tier: SynergyTier): HTMLCanvasElement {
  const key = `${arch.faction}_${arch.id}_${tier}`;
  const hit = synergyIconCache.get(key);
  if (hit) return hit;
  const c = buildSynergyGrid(arch, tier).toCanvas();
  synergyIconCache.set(key, c);
  return c;
}

function buildFactionIcons(faction: SynergyFaction): GameUiSynergyIconDef[] {
  const archetypes =
    faction === 'machines' ? MACHINE_SYNERGY_ARCHETYPES : HUMANITY_SYNERGY_ARCHETYPES;
  return TIER_META[faction].flatMap((tm) =>
    archetypes.map((arch) => {
      const index = tm.row * UI_SYN_COLS + arch.col + 1;
      const sheetX = UI_SYN_MARGIN + arch.col * (UI_SYN_SIZE + UI_SYN_GAP_X);
      const sheetY = UI_SYN_MARGIN + tm.row * (UI_SYN_SIZE + UI_SYN_GAP_Y);
      const id = `synergy_${faction}_${arch.id}_${tm.tier}`;
      return {
        id,
        faction,
        synergyId: arch.id,
        tier: tm.tier,
        tierLabel: tm.label,
        index,
        name: arch.name,
        fullName: `${arch.name} · ${tm.label}`,
        effect: arch.effect,
        motif: arch.motif,
        details: `${arch.details} ${tm.suffixDesc}`,
        row: tm.row,
        col: arch.col,
        sheetX,
        sheetY,
        width: UI_SYN_SIZE,
        height: UI_SYN_SIZE,
        accentHex: tm.tier === 'inactive' ? '#8A84A8' : arch.accentHex,
        drawFn: () => renderCachedSynergyIcon(arch, tm.tier),
      };
    })
  );
}

export const HUMANITY_SYNERGY_ICONS: GameUiSynergyIconDef[] = buildFactionIcons('humanity');
export const MACHINE_SYNERGY_ICONS: GameUiSynergyIconDef[] = buildFactionIcons('machines');
export const GAME_UI_SYNERGY_ICONS: GameUiSynergyIconDef[] = HUMANITY_SYNERGY_ICONS;

export function getSynergyIcons(faction: SynergyFaction): GameUiSynergyIconDef[] {
  return faction === 'machines' ? MACHINE_SYNERGY_ICONS : HUMANITY_SYNERGY_ICONS;
}

export function getSynergySwatches(faction: SynergyFaction) {
  return faction === 'machines' ? MACHINE_SYNERGY_SWATCHES : GAME_UI_SYNERGY_SWATCHES;
}

const synergySheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates either the complete 5×3 Synergy Emblem sheet (156×96, all 3 tiers)
 * or a single-row 5×1 Synergy Emblem sheet (156×36, equal 24×24 cells on black)
 * for either the Humanity or Machines faction.
 */
export function makeGameUiSynergySheet(
  bgMode: UiSheetBgMode = 'black',
  tierFilter: SynergySheetFilter = 'all',
  faction: SynergyFaction = 'humanity'
): HTMLCanvasElement {
  const key = `${faction}_${bgMode}_${tierFilter}`;
  const hit = synergySheetCache.get(key);
  if (hit) return hit;

  const isSingleRow = tierFilter !== 'all';
  const sheetW = UI_SYN_SHEET_W;
  const sheetH = isSingleRow ? UI_SYN_ROW_SHEET_H : UI_SYN_SHEET_H;

  const sheet = new PixelGrid(sheetW, sheetH);
  if (bgMode === 'black') {
    sheet.fill(GAME_UI_SYNERGY_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  const archetypes =
    faction === 'machines' ? MACHINE_SYNERGY_ARCHETYPES : HUMANITY_SYNERGY_ARCHETYPES;
  const allFactionIcons = getSynergyIcons(faction);
  const iconsToDraw = isSingleRow
    ? allFactionIcons.filter((ic) => ic.tier === tierFilter)
    : allFactionIcons;

  for (const ic of iconsToDraw) {
    const arch = archetypes.find((a) => a.id === ic.synergyId)!;
    const pg = buildSynergyGrid(arch, ic.tier);
    const dstX = ic.sheetX;
    const dstY = isSingleRow ? UI_SYN_MARGIN : ic.sheetY;

    for (let y = 0; y < pg.h; y++) {
      for (let x = 0; x < pg.w; x++) {
        const si = (y * pg.w + x) * 4;
        if (pg.data[si + 3] > 0) {
          sheet.set(dstX + x, dstY + y, [
            pg.data[si],
            pg.data[si + 1],
            pg.data[si + 2],
            pg.data[si + 3],
          ]);
        }
      }
    }
  }

  const canvas = sheet.toCanvas();
  synergySheetCache.set(key, canvas);
  return canvas;
}

export function buildGameUiSynergyMetadata(
  tierFilter: SynergySheetFilter = 'all',
  faction: SynergyFaction = 'humanity'
) {
  const isSingleRow = tierFilter !== 'all';
  const allFactionIcons = getSynergyIcons(faction);
  const icons = isSingleRow
    ? allFactionIcons.filter((ic) => ic.tier === tierFilter)
    : allFactionIcons;

  return {
    sheet: {
      name: `magic_and_machines_${faction}_synergy_emblems_${tierFilter}`,
      faction,
      cellSize: { width: UI_SYN_SIZE, height: UI_SYN_SIZE },
      columns: UI_SYN_COLS,
      rows: isSingleRow ? 1 : UI_SYN_ROWS,
      gapX: UI_SYN_GAP_X,
      gapY: UI_SYN_GAP_Y,
      margin: UI_SYN_MARGIN,
      sheetWidth: UI_SYN_SHEET_W,
      sheetHeight: isSingleRow ? UI_SYN_ROW_SHEET_H : UI_SYN_SHEET_H,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    icons: icons.map((ic) => ({
      index: ic.index,
      id: ic.id,
      faction: ic.faction,
      synergy: ic.synergyId,
      tier: ic.tier,
      name: ic.name,
      effect: ic.effect,
      motif: ic.motif,
      x: ic.sheetX,
      y: isSingleRow ? UI_SYN_MARGIN : ic.sheetY,
      width: ic.width,
      height: ic.height,
    })),
  };
}
