/**
 * Procedural Pixel Art Game UI 5-Slot Bench Strip Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky square-pixel art:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text
 * - Dark navy outline (#1B1830), NEVER pure black on assets
 * - Strictly 15 flat asset colors per faction (+ #000000 black sheet bg = 16 max across Active & Dim combined!)
 * - Strip dimensions: 216 × 56 native pixels holding 5 equal 40px-wide empty slots side by side
 * - Aligned flat character-standing top at y = 30 (slot ly = 26)
 * - Two factions:
 *   1. 'machines' — Dark steel-blue panel (#22303C) with #2C5258 teal border & tiny rivets:
 *        1 E-403 : thick padded charging pad, two small teal lights, soft cushion edges
 *        2 ==>   : tall thin docking rack, two long leg clamps, small lens target on back wall
 *        3 Z4P   : tesla charging cradle, 3 dock ports (big center + 2 side) + little spark
 *        4 .exe  : flickering hologram pad with scanlines + faint ghost outline above
 *        5 rzr   : scrap pit with small grinder wheel, loose bolts + tiny red warning light
 *   2. 'humanity' — Warm wooden camp bench (#52352A / #7C523D / #AD7956 timber frame & planks):
 *        1 Knight, 2 Archer, 3 Mage, 4 Assassin, 5 Barbarian
 * - Each faction includes BOTH an Active strip and a Dim & Desaturated copy (for units on the board).
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { UiSheetBgMode } from './gameUiSprites';

export const UI_BENCH_W = 216;
export const UI_BENCH_H = 56;
export const UI_BENCH_MARGIN_X = 4;
export const UI_BENCH_MARGIN_Y = 4;
export const UI_BENCH_SLOT_W = 40;
export const UI_BENCH_SLOT_H = 48;
export const UI_BENCH_SLOT_GAP = 2;
export const UI_BENCH_STANDING_Y = 30;

export const UI_BENCH_SHEET_MARGIN = 8;
export const UI_BENCH_SHEET_GAP_Y = 8;
export const UI_BENCH_SHEET_W = UI_BENCH_W + UI_BENCH_SHEET_MARGIN * 2; // 232px
export const UI_BENCH_SHEET_H =
  UI_BENCH_H * 2 + UI_BENCH_SHEET_GAP_Y + UI_BENCH_SHEET_MARGIN * 2; // 136px

export type BenchFaction = 'machines' | 'humanity';
export type HumanityBenchSlotId = 'knight' | 'archer' | 'mage' | 'assassin' | 'barbarian';
export type MachineBenchSlotId = 'e403' | 'arrow_bot' | 'z4p' | 'dot_exe' | 'rzr';
export type BenchSlotId = HumanityBenchSlotId | MachineBenchSlotId;
export type BenchState = 'active' | 'dim';
export type BenchSheetFilter = 'both' | BenchState;

export interface BenchSwatch {
  name: string;
  hex: string;
  role: string;
}

export interface GameUiBenchSlotDef {
  faction: BenchFaction;
  id: BenchSlotId;
  state: BenchState;
  key: string;
  index: number; // 1..5
  name: string;
  unitLabel: string;
  stripX: number;
  stripY: number;
  width: number;
  height: number;
  standingOffsetY: number;
  accentHex: string;
  propsSummary: string;
  details: string;
  drawFn: () => HTMLCanvasElement;
}

function hexKey(c: ColorRGBA): string {
  return `${c[0]},${c[1]},${c[2]}`;
}

/* ============================================================================
 *  MACHINES PALETTE (15 flat asset colors + #000000 black bg = 16 max!)
 * ============================================================================ */

export const MACHINE_BENCH_PAL = {
  outline: hex('#1B1830'),      // 1. Dark navy outline
  abyss: hex('#14102A'),        // 2. Deep pit & night recess backdrop
  steelDeep: hex('#1A232E'),    // 3. Dark metal under-shadow & dim shadow
  steelPanel: hex('#22303C'),   // 4. Flat dark steel-blue panel (#22303C)
  tealBorder: hex('#2C5258'),   // 5. Strip border (#2C5258) & faint holo line
  slateDim: hex('#3B4454'),     // 6. Desaturated cool gray-steel (for Dim strip)
  steelMid: hex('#3A495C'),     // 7. Steel chassis, rack & padded base
  steelLight: hex('#586A80'),   // 8. Cushion bevel, rivets, bolts & dim highlight
  chrome: hex('#869AB0'),       // 9. Grinder wheel glint, clamps & bright rivets
  tealDeep: hex('#177D7A'),     // 10. Cables, scanline shadow & dim teal ring
  teal: hex('#2EE6D0'),         // 11. Small teal lights, ports & scanlines
  ice: hex('#9EE8FF'),          // 12. Electric spark, holo eyes & LED core
  redDeep: hex('#8A1E2B'),      // 13. Beacon base & deep lens shade
  redAlert: hex('#FF2A3A'),     // 14. Tiny red warning light & lens bullseye
  copper: hex('#E89E4A'),       // 15. Copper coil rings, cable band & spark core
  sheetBlack: hex('#000000'),   // 16. Pure black sheet background ONLY
} as const;

export const MACHINE_BENCH_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset outlines & bolts' },
  { name: 'Pit Shadow', hex: '#14102A', role: 'Slot recess & scrap pit' },
  { name: 'Deep Chassis', hex: '#1A232E', role: 'Under-shadow & floor' },
  { name: 'Steel Panel', hex: '#22303C', role: 'Bench panel body (#22303C)' },
  { name: 'Teal Frame', hex: '#2C5258', role: 'Bench border (#2C5258) & holo' },
  { name: 'Dim Slate', hex: '#3B4454', role: 'Desaturated midtone' },
  { name: 'Armor Steel', hex: '#3A495C', role: 'Dock racks & metal pads' },
  { name: 'Rivet Steel', hex: '#586A80', role: 'Rivets, bolts & dim light' },
  { name: 'Chrome Edge', hex: '#869AB0', role: 'Clamps & grinder teeth' },
  { name: 'Cable Teal', hex: '#177D7A', role: 'Scanlines & teal halo' },
  { name: 'Glowing Teal', hex: '#2EE6D0', role: 'Teal LEDs & dock ports' },
  { name: 'Arcane Cyan', hex: '#9EE8FF', role: 'Tesla sparks & LED core' },
  { name: 'Alert Shadow', hex: '#8A1E2B', role: 'Beacon housing & lens' },
  { name: 'Warning Red', hex: '#FF2A3A', role: 'Warning LED & lens target' },
  { name: 'Copper Coil', hex: '#E89E4A', role: 'Coils & power cables' },
];

const MACHINE_DIM_MAP = new Map<string, ColorRGBA>([
  [hexKey(MACHINE_BENCH_PAL.outline), MACHINE_BENCH_PAL.outline],
  [hexKey(MACHINE_BENCH_PAL.abyss), MACHINE_BENCH_PAL.abyss],
  [hexKey(MACHINE_BENCH_PAL.steelDeep), MACHINE_BENCH_PAL.steelDeep],
  [hexKey(MACHINE_BENCH_PAL.steelPanel), MACHINE_BENCH_PAL.steelPanel],
  [hexKey(MACHINE_BENCH_PAL.tealBorder), MACHINE_BENCH_PAL.slateDim],
  [hexKey(MACHINE_BENCH_PAL.slateDim), MACHINE_BENCH_PAL.slateDim],
  [hexKey(MACHINE_BENCH_PAL.steelMid), MACHINE_BENCH_PAL.slateDim],
  [hexKey(MACHINE_BENCH_PAL.steelLight), MACHINE_BENCH_PAL.steelLight],
  [hexKey(MACHINE_BENCH_PAL.chrome), MACHINE_BENCH_PAL.steelLight],
  [hexKey(MACHINE_BENCH_PAL.tealDeep), MACHINE_BENCH_PAL.slateDim],
  [hexKey(MACHINE_BENCH_PAL.teal), MACHINE_BENCH_PAL.steelLight],
  [hexKey(MACHINE_BENCH_PAL.ice), MACHINE_BENCH_PAL.steelLight],
  [hexKey(MACHINE_BENCH_PAL.redDeep), MACHINE_BENCH_PAL.slateDim],
  [hexKey(MACHINE_BENCH_PAL.redAlert), MACHINE_BENCH_PAL.steelLight],
  [hexKey(MACHINE_BENCH_PAL.copper), MACHINE_BENCH_PAL.steelLight],
]);

function createMachineSlotBase(): PixelGrid {
  const g = new PixelGrid(UI_BENCH_SLOT_W, UI_BENCH_SLOT_H);
  const P = MACHINE_BENCH_PAL;

  // Recessed steel-blue bay wall
  g.rect(0, 0, UI_BENCH_SLOT_W, UI_BENCH_SLOT_H, P.abyss);
  // Subtle recessed vertical wall seams + upper corner bolts
  g.rect(1, 1, UI_BENCH_SLOT_W - 2, 36, P.steelDeep);
  g.rect(10, 1, 1, 35, P.abyss);
  g.rect(29, 1, 1, 35, P.abyss);
  g.set(3, 3, P.steelMid);
  g.set(36, 3, P.steelMid);

  // Dark steel deck floor band at bottom (ly = 37..46)
  g.rect(1, 37, UI_BENCH_SLOT_W - 2, 10, P.steelPanel);
  g.rect(1, 37, UI_BENCH_SLOT_W - 2, 1, P.outline);
  // Subtle floor rivets & cable conduit groove
  g.set(4, 43, P.steelLight);
  g.set(35, 43, P.steelLight);
  g.rect(1, 41, 6, 1, P.tealDeep);
  g.rect(33, 41, 6, 1, P.tealDeep);

  // Outer slot recess frame
  for (let x = 0; x < UI_BENCH_SLOT_W; x++) {
    g.set(x, 0, P.outline);
    g.set(x, UI_BENCH_SLOT_H - 1, P.tealBorder);
  }
  for (let y = 0; y < UI_BENCH_SLOT_H; y++) {
    g.set(0, y, P.outline);
    g.set(UI_BENCH_SLOT_W - 1, y, P.tealBorder);
  }
  g.set(0, 0, P.outline);
  g.set(UI_BENCH_SLOT_W - 1, 0, P.outline);
  g.set(0, UI_BENCH_SLOT_H - 1, P.outline);

  return g;
}

/* 1. E-403 — Thick padded charging pad with two small teal lights & soft cushion edges */
function drawMachineE403Slot(): PixelGrid {
  const g = createMachineSlotBase();
  const P = MACHINE_BENCH_PAL;

  // Power cables leading into floor ports on left & right
  g.rect(3, 38, 4, 2, P.outline);
  g.rect(3, 38, 3, 1, P.copper);
  g.rect(33, 38, 4, 2, P.outline);
  g.rect(34, 38, 3, 1, P.tealDeep);

  // Heavy lower steel dock base (lx = 6..33, ly = 35..43)
  g.rect(6, 35, 28, 9, P.outline);
  g.rect(7, 36, 26, 7, P.steelPanel);
  g.rect(8, 37, 24, 2, P.steelMid);
  // Bolts on steel skirt
  g.set(8, 41, P.steelLight);
  g.set(31, 41, P.steelLight);
  g.rect(15, 39, 10, 2, P.steelDeep);
  g.rect(16, 39, 8, 1, P.copper);

  // Thick soft padded cushion top (rounded pillow silhouette, flat standing top at ly = 26!)
  g.rect(6, 25, 28, 12, P.outline);
  // Rounded cushion corners (trimmed 1px outer pixels)
  for (const [cx, cy] of [
    [6, 25],
    [33, 25],
    [6, 36],
    [33, 36],
  ] as const) {
    g.set(cx, cy, cy < 30 ? P.steelDeep : P.steelPanel);
  }
  g.rect(7, 26, 26, 1, P.chrome);     // Crisp flat standing rim (y=30)
  g.rect(6, 27, 28, 7, P.steelMid);   // Soft thick cushion body
  g.rect(7, 27, 26, 3, P.steelLight); // Plush upper cushion highlight
  // Soft vertical cushion quilt seams
  g.rect(14, 27, 1, 8, P.steelDeep);
  g.rect(25, 27, 1, 8, P.steelDeep);
  g.rect(7, 34, 26, 2, P.steelPanel); // Lower cushion tuck shadow

  // Two small glowing teal lights inset on the cushion front (lx = 10..12 & 27..29, ly = 30..31)
  g.rect(9, 29, 4, 4, P.outline);
  g.rect(10, 30, 2, 2, P.teal);
  g.set(10, 30, P.ice);

  g.rect(27, 29, 4, 4, P.outline);
  g.rect(28, 30, 2, 2, P.teal);
  g.set(28, 30, P.ice);

  return g;
}

/* 2. ==> — Tall thin docking rack, two long leg clamps, small lens target on back wall */
function drawMachineArrowSlot(): PixelGrid {
  const g = createMachineSlotBase();
  const P = MACHINE_BENCH_PAL;

  // 1. Tall thin rear vertical docking column (lx = 15..24, ly = 7..36)
  g.rect(15, 7, 10, 22, P.outline);
  g.rect(16, 8, 8, 20, P.steelPanel);
  g.rect(17, 9, 6, 18, P.steelMid);
  g.set(16, 9, P.steelLight);
  g.set(23, 9, P.steelLight);

  // Small optical lens target on back wall (lx = 17..22, ly = 11..16)
  g.rect(17, 11, 6, 6, P.outline);
  g.rect(18, 12, 4, 4, P.chrome);
  g.rect(19, 13, 2, 2, P.redAlert);
  g.set(19, 13, P.ice); // Tiny optical glint

  // Small teal status bar beneath lens
  g.rect(18, 19, 4, 1, P.teal);

  // 2. Two tall thin vertical side clamp rails + long leg clamps (lx = 7..11 & 28..32)
  // Left rail post
  g.rect(7, 13, 4, 28, P.outline);
  g.rect(8, 14, 2, 26, P.steelMid);
  g.set(8, 14, P.chrome);
  // Long articulated leg clamp arm reaching inward near ly = 21..24
  g.rect(9, 20, 5, 4, P.outline);
  g.rect(10, 21, 3, 2, P.chrome);
  g.set(12, 21, P.teal); // Clamp tip sensor

  // Right rail post
  g.rect(29, 13, 4, 28, P.outline);
  g.rect(30, 14, 2, 26, P.steelMid);
  g.set(30, 14, P.chrome);
  // Long articulated right leg clamp arm
  g.rect(26, 20, 5, 4, P.outline);
  g.rect(27, 21, 3, 2, P.chrome);
  g.set(27, 21, P.teal);

  // 3. Flat steel docking footplate at ly = 26..43 (flat top for standing!)
  g.rect(8, 25, 24, 18, P.outline);
  g.rect(9, 26, 22, 1, P.chrome);     // Flat standing deck (y=30)
  g.rect(9, 27, 22, 3, P.steelLight);
  g.rect(9, 30, 22, 12, P.steelPanel);
  // Recessed clamp track & bolts
  g.rect(13, 32, 14, 7, P.steelDeep);
  g.rect(15, 34, 10, 3, P.outline);
  g.rect(16, 35, 8, 1, P.tealDeep);
  g.set(10, 39, P.steelLight);
  g.set(29, 39, P.steelLight);

  return g;
}

/* 3. Z4P — Tesla charging cradle with 3 dock ports (1 big center, 2 small side) + spark */
function drawMachineZ4PSlot(): PixelGrid {
  const g = createMachineSlotBase();
  const P = MACHINE_BENCH_PAL;

  // 1. Two small side tesla dock ports rising on outer cradle shoulders (lx=5..10 & 29..34, ly=21..32)
  // Left small port
  g.rect(5, 22, 6, 12, P.outline);
  g.rect(6, 23, 4, 9, P.steelMid);
  g.rect(6, 25, 4, 1, P.copper); // Copper coil turn
  g.rect(6, 28, 4, 1, P.copper);
  g.rect(7, 21, 2, 2, P.teal);   // Teal emitter nub
  g.set(7, 21, P.ice);

  // Right small port
  g.rect(29, 22, 6, 12, P.outline);
  g.rect(30, 23, 4, 9, P.steelMid);
  g.rect(30, 25, 4, 1, P.copper);
  g.rect(30, 28, 4, 1, P.copper);
  g.rect(31, 21, 2, 2, P.teal);
  g.set(32, 21, P.ice);

  // 2. Main tesla cradle platform (flat standing top at ly = 26!)
  g.rect(7, 25, 26, 18, P.outline);
  g.rect(8, 26, 24, 1, P.chrome);     // Flat standing deck (y=30)
  g.rect(8, 27, 24, 3, P.steelLight);
  g.rect(8, 30, 24, 12, P.steelPanel);
  // Bolts & power cables
  g.set(9, 40, P.steelLight);
  g.set(30, 40, P.steelLight);
  g.rect(4, 39, 4, 1, P.copper);
  g.rect(32, 39, 4, 1, P.copper);

  // 3. One BIG center dock port on the front face (lx = 15..24, ly = 30..40)
  g.rect(15, 30, 10, 10, P.outline);
  g.rect(16, 31, 8, 8, P.steelMid);
  g.rect(17, 32, 6, 6, P.tealDeep);
  g.rect(18, 33, 4, 4, P.teal);
  g.rect(19, 34, 2, 2, P.ice);

  // 4. Crisp crackling spark arcing between side ports and big center port!
  g.line(9, 24, 15, 32, P.teal);
  g.set(11, 27, P.ice);
  g.set(13, 29, P.ice);
  g.line(30, 24, 24, 32, P.teal);
  g.set(28, 27, P.ice);
  g.set(26, 29, P.copper);

  return g;
}

/* 4. .exe — Flickering hologram pad with scanlines and faint ghost outline above it */
function drawMachineExeSlot(): PixelGrid {
  const g = createMachineSlotBase();
  const P = MACHINE_BENCH_PAL;

  // 1. Faint ghost outline above pad (ly = 8..24, hollow broken silhouette — unit not present!)
  // Head & shoulder faint ghost perimeter in #2C5258 / #177D7A
  for (const [gx, gy] of [
    // Faint ghost head ring
    [18, 8], [19, 8], [20, 8], [21, 8],
    [16, 9], [23, 9],
    [16, 11], [23, 11],
    [17, 13], [22, 13],
    // Faint ghost torso/cloak outline
    [14, 15], [25, 15],
    [13, 17], [26, 17],
    [13, 19], [26, 19],
    [14, 21], [25, 21],
    [15, 23], [18, 23], [21, 23], [24, 23],
  ] as const) {
    g.set(gx, gy, P.tealBorder);
  }
  // Tiny flickering ghost eyes inside the faint silhouette
  g.set(18, 11, P.tealDeep);
  g.set(21, 11, P.ice);

  // 2. Horizontal hologram scanlines flickering above the pad (ly = 10..24)
  g.rect(13, 10, 3, 1, P.tealDeep);
  g.rect(24, 12, 4, 1, P.tealDeep);
  g.rect(11, 16, 5, 1, P.teal);
  g.rect(22, 18, 7, 1, P.tealDeep);
  g.rect(12, 20, 6, 1, P.tealDeep);
  g.rect(18, 22, 8, 1, P.teal);
  g.rect(10, 24, 20, 1, P.tealDeep);

  // 3. Sleek hologram projector pad (flat emitter surface at ly = 26!)
  g.rect(6, 25, 28, 17, P.outline);
  g.rect(7, 26, 26, 1, P.teal);       // Flat glowing emitter top (y=30)
  g.rect(13, 26, 14, 1, P.ice);       // Bright central emitter scan line
  g.rect(7, 27, 26, 3, P.steelMid);
  g.rect(8, 28, 24, 1, P.tealBorder);
  // Lower dark projector housing
  g.rect(7, 30, 26, 11, P.steelPanel);
  g.rect(10, 32, 20, 6, P.abyss);
  // Side teal status diodes & bolts
  g.set(8, 34, P.teal);
  g.set(31, 34, P.teal);
  g.set(8, 39, P.steelLight);
  g.set(31, 39, P.steelLight);
  // Digital projector core bars
  g.rect(13, 34, 4, 2, P.tealDeep);
  g.rect(18, 34, 4, 2, P.teal);
  g.rect(23, 34, 4, 2, P.tealDeep);
  // Braided cables out left & right
  g.rect(3, 38, 3, 1, P.teal);
  g.rect(34, 38, 3, 1, P.tealDeep);

  return g;
}

/* 5. rzr — Scrap pit with small grinder wheel, loose bolts & tiny red warning light */
function drawMachineRzrSlot(): PixelGrid {
  const g = createMachineSlotBase();
  const P = MACHINE_BENCH_PAL;

  // 1. Heavy steel scrap-pit framing with flat grate deck across top at ly = 26!
  g.rect(6, 25, 28, 18, P.outline);
  g.rect(7, 26, 26, 1, P.chrome);     // Flat standing steel catwalk deck (y=30)
  g.rect(7, 27, 26, 2, P.steelLight);
  // Steel grating holes along flat rim
  for (const gx of [10, 14, 18, 22, 26, 30]) {
    g.set(gx, 27, P.steelDeep);
  }
  g.rect(7, 29, 26, 13, P.steelPanel);
  // Side caution posts & bolts
  g.set(8, 31, P.copper);
  g.set(8, 35, P.steelMid);
  g.set(8, 39, P.copper);
  g.set(31, 31, P.copper);
  g.set(31, 35, P.steelMid);
  g.set(31, 39, P.copper);

  // 2. Dark recessed scrap pit interior (lx = 10..29, ly = 30..41)
  g.rect(10, 30, 20, 11, P.abyss);
  g.rect(10, 30, 20, 1, P.outline);

  // Small toothed steel grinder wheel inside pit (center lx = 15, ly = 36)
  const gcx = 15;
  const gcy = 36;
  for (let y = gcy - 4; y <= gcy + 4; y++) {
    for (let x = gcx - 4; x <= gcx + 4; x++) {
      const d = Math.hypot(x - gcx, y - gcy);
      if (d <= 4.3) {
        if (d > 3.2) {
          // Saw-tooth notches on perimeter
          const tooth = (Math.abs(x - gcx) + Math.abs(y - gcy)) % 2 === 0;
          g.set(x, y, tooth ? P.chrome : P.outline);
        } else if (d > 1.3) {
          g.set(x, y, P.steelLight);
        } else {
          g.set(x, y, P.steelDeep);
        }
      }
    }
  }
  g.set(15, 36, P.copper); // Center axle bolt
  g.set(20, 34, P.copper); // Tiny grinder spark!

  // Loose bolts & scrap metal pieces on pit floor + outer front sill
  // Bolt 1 inside right pit
  g.rect(23, 38, 3, 1, P.chrome);
  g.set(24, 39, P.steelLight);
  // Bolt 2 tilted inside pit
  g.rect(26, 35, 2, 1, P.copper);
  g.rect(27, 36, 1, 2, P.steelLight);
  // Loose bolt outside front-left
  g.rect(3, 41, 3, 1, P.chrome);
  g.set(4, 42, P.steelLight);
  g.set(29, 43, P.chrome);

  // 3. Tiny red warning light beacon on top-right corner post (lx = 31..35, ly = 20..26)
  g.rect(31, 22, 4, 4, P.outline);
  g.rect(32, 23, 2, 2, P.redAlert);
  g.set(32, 23, P.copper); // Glowing core pip
  g.rect(31, 25, 4, 1, P.redDeep);

  return g;
}

/* ============================================================================
 *  HUMANITY PALETTE (15 flat asset colors + #000000 black bg = 16 max!)
 * ============================================================================ */

export const GAME_UI_BENCH_PAL = {
  outline: hex('#1B1830'),      // 1. Dark navy outline
  abyss: hex('#14102A'),        // 2. Deep shadow recess / slot backdrop
  panel: hex('#2A2347'),        // 3. Bench strip flat purple fill (#2A2347)
  border: hex('#3B3360'),       // 4. Strip border (#3B3360) & dark purple rug rim
  violetMid: hex('#584E82'),    // 5. Purple rug body & cool slate stone shade
  mutedSlate: hex('#5A5770'),   // 6. Stone / dim-desaturated midtone gray
  lilac: hex('#8A84A8'),        // 7. Steel blade / stone trim / dim-desaturated light gray
  woodDark: hex('#52352A'),     // 8. Dark bark / shadowed crate planks / sill
  woodMid: hex('#7C523D'),      // 9. Camp logs / stump / crate brace
  woodLight: hex('#AD7956'),    // 10. Cut wood top / plank bevel / fur tan / shafts
  cream: hex('#E8D4B4'),        // 11. Bone / fur top / target white / book pages / candle wax
  gold: hex('#F2C28D'),         // 12. Warm gold trim / bullseye / candle & lantern flame / rug tassels
  crimson: hex('#D84A52'),      // 13. Target red ring / tome cover / feather / flame ember
  royalBlue: hex('#3E7CE0'),    // 14. Knight blue banner / shield heraldry / spellbook accent
  arcaneGlow: hex('#9E7BFF'),   // 15. Mage glowing rune circle
  sheetBlack: hex('#000000'),   // 16. Pure black sheet background ONLY
} as const;

export const GAME_UI_BENCH_SWATCHES: BenchSwatch[] = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset outlines & plank seams' },
  { name: 'Camp Night', hex: '#14102A', role: 'Recess shadow & night backdrop' },
  { name: 'Dim Shadow', hex: '#2A2347', role: 'Desaturated timber shadow' },
  { name: 'Dim Timber', hex: '#3B3360', role: 'Desaturated midtone & rug rim' },
  { name: 'Arcane Velvet', hex: '#584E82', role: 'Purple rug & stone base' },
  { name: 'Stone Slate', hex: '#5A5770', role: 'Stone blocks & dim highlight' },
  { name: 'Muted Lilac', hex: '#8A84A8', role: 'Steel blade & dim trim' },
  { name: 'Bark Shadow', hex: '#52352A', role: 'Inner wooden wall, planks & bark' },
  { name: 'Timber Log', hex: '#7C523D', role: 'Bench frame, stumps & planks' },
  { name: 'Warm Plank', hex: '#AD7956', role: 'Wood bevels, deck & shafts' },
  { name: 'Camp Cream', hex: '#E8D4B4', role: 'Bone, fur, wax & pages' },
  { name: 'Lantern Gold', hex: '#F2C28D', role: 'Brass nails, flames & tassels' },
  { name: 'Banner Crimson', hex: '#D84A52', role: 'Target rings & tome' },
  { name: 'Knight Blue', hex: '#3E7CE0', role: 'Knight banner & crest' },
  { name: 'Rune Violet', hex: '#9E7BFF', role: 'Glowing rune circle' },
];

const HUMANITY_DIM_MAP = new Map<string, ColorRGBA>([
  [hexKey(GAME_UI_BENCH_PAL.outline), GAME_UI_BENCH_PAL.outline],
  [hexKey(GAME_UI_BENCH_PAL.abyss), GAME_UI_BENCH_PAL.abyss],
  [hexKey(GAME_UI_BENCH_PAL.panel), GAME_UI_BENCH_PAL.panel],
  [hexKey(GAME_UI_BENCH_PAL.border), GAME_UI_BENCH_PAL.border],
  [hexKey(GAME_UI_BENCH_PAL.violetMid), GAME_UI_BENCH_PAL.border],
  [hexKey(GAME_UI_BENCH_PAL.mutedSlate), GAME_UI_BENCH_PAL.border],
  [hexKey(GAME_UI_BENCH_PAL.lilac), GAME_UI_BENCH_PAL.mutedSlate],
  [hexKey(GAME_UI_BENCH_PAL.woodDark), GAME_UI_BENCH_PAL.panel],
  [hexKey(GAME_UI_BENCH_PAL.woodMid), GAME_UI_BENCH_PAL.border],
  [hexKey(GAME_UI_BENCH_PAL.woodLight), GAME_UI_BENCH_PAL.mutedSlate],
  [hexKey(GAME_UI_BENCH_PAL.cream), GAME_UI_BENCH_PAL.lilac],
  [hexKey(GAME_UI_BENCH_PAL.gold), GAME_UI_BENCH_PAL.lilac],
  [hexKey(GAME_UI_BENCH_PAL.crimson), GAME_UI_BENCH_PAL.mutedSlate],
  [hexKey(GAME_UI_BENCH_PAL.royalBlue), GAME_UI_BENCH_PAL.mutedSlate],
  [hexKey(GAME_UI_BENCH_PAL.arcaneGlow), GAME_UI_BENCH_PAL.mutedSlate],
]);

function createHumanitySlotBase(): PixelGrid {
  const g = new PixelGrid(UI_BENCH_SLOT_W, UI_BENCH_SLOT_H);
  const P = GAME_UI_BENCH_PAL;

  // Wooden vertical tongue-and-groove plank back wall (x = 1..38, y = 1..36)
  g.rect(0, 0, UI_BENCH_SLOT_W, UI_BENCH_SLOT_H, P.woodDark);
  g.rect(1, 1, UI_BENCH_SLOT_W - 2, 1, P.abyss); // Recessed under-rail top shadow
  for (const sx of [7, 13, 20, 26, 33]) {
    g.rect(sx, 2, 1, 35, P.outline); // Vertical plank seam
  }
  // Subtle left-lit board highlights, grain streaks & wooden pegs
  for (const [gx, gy, gh] of [
    [3, 9, 3],
    [10, 14, 4],
    [16, 6, 3],
    [22, 11, 3],
    [29, 7, 4],
    [35, 13, 3],
  ] as const) {
    g.rect(gx, gy, 1, gh, P.woodMid);
  }
  for (const [kx, ky] of [
    [4, 4],
    [10, 4],
    [16, 4],
    [23, 4],
    [29, 4],
    [36, 4],
  ] as const) {
    g.set(kx, ky, P.woodMid);
  }
  g.set(9, 20, P.abyss);
  g.set(28, 17, P.abyss);

  // Wooden deck floorboards at bottom of slot (ly = 37..46)
  g.rect(1, 37, UI_BENCH_SLOT_W - 2, 10, P.woodDark);
  g.rect(1, 37, UI_BENCH_SLOT_W - 2, 1, P.outline);
  g.rect(1, 38, UI_BENCH_SLOT_W - 2, 3, P.woodMid);
  g.rect(1, 38, UI_BENCH_SLOT_W - 2, 1, P.woodLight);
  g.rect(1, 41, UI_BENCH_SLOT_W - 2, 1, P.outline); // Horizontal plank seam
  g.rect(1, 42, UI_BENCH_SLOT_W - 2, 4, P.woodDark);
  // Vertical plank joints & tiny wood pegs
  for (const px of [12, 27]) {
    g.rect(px, 38, 1, 3, P.outline);
  }
  for (const px of [7, 20, 33]) {
    g.rect(px, 42, 1, 4, P.outline);
  }
  for (const px of [4, 15, 29, 36]) {
    g.set(px, 44, P.woodMid);
  }

  // Wooden slot inner bezel frame
  for (let x = 0; x < UI_BENCH_SLOT_W; x++) {
    g.set(x, 0, P.outline);
    g.set(x, UI_BENCH_SLOT_H - 1, P.woodMid);
  }
  for (let y = 0; y < UI_BENCH_SLOT_H; y++) {
    g.set(0, y, P.outline);
    g.set(UI_BENCH_SLOT_W - 1, y, P.woodMid);
  }
  g.set(0, 0, P.outline);
  g.set(UI_BENCH_SLOT_W - 1, 0, P.outline);
  g.set(0, UI_BENCH_SLOT_H - 1, P.outline);
  g.set(UI_BENCH_SLOT_W - 1, UI_BENCH_SLOT_H - 1, P.woodDark);

  return g;
}

function drawKnightSlot(): PixelGrid {
  const g = createHumanitySlotBase();
  const P = GAME_UI_BENCH_PAL;

  g.rect(4, 10, 1, 29, P.outline);
  g.rect(5, 11, 1, 28, P.woodMid);
  g.set(5, 9, P.gold);
  g.set(4, 10, P.gold);
  g.set(6, 10, P.gold);
  g.rect(2, 12, 7, 1, P.woodLight);
  g.set(2, 12, P.outline);
  g.set(8, 12, P.outline);
  g.rect(2, 13, 7, 10, P.outline);
  g.rect(3, 13, 5, 9, P.royalBlue);
  g.rect(5, 14, 1, 6, P.gold);
  g.set(4, 16, P.gold);
  g.set(6, 16, P.gold);
  g.set(5, 21, P.woodDark);
  g.set(5, 22, P.woodDark);

  g.rect(8, 30, 24, 14, P.outline);
  g.rect(7, 41, 26, 4, P.outline);
  g.rect(8, 42, 24, 2, P.woodDark);
  g.rect(9, 42, 22, 1, P.woodMid);

  g.rect(9, 31, 22, 10, P.mutedSlate);
  g.rect(9, 31, 10, 4, P.lilac);
  g.rect(20, 31, 11, 4, P.mutedSlate);
  g.rect(9, 36, 14, 5, P.border);
  g.rect(24, 36, 7, 5, P.border);
  g.rect(9, 35, 22, 1, P.outline);
  g.rect(19, 31, 1, 4, P.outline);
  g.rect(15, 36, 1, 5, P.outline);
  g.rect(25, 36, 1, 5, P.outline);

  g.rect(7, 25, 26, 6, P.outline);
  g.rect(8, 26, 24, 1, P.cream);
  g.rect(8, 27, 24, 2, P.woodLight);
  g.rect(8, 29, 24, 1, P.woodDark);
  g.set(10, 28, P.gold);
  g.set(29, 28, P.gold);
  g.set(19, 28, P.woodMid);

  g.rect(23, 31, 10, 12, P.outline);
  g.rect(24, 32, 8, 9, P.lilac);
  g.rect(25, 33, 6, 7, P.royalBlue);
  g.rect(27, 34, 2, 5, P.gold);
  g.rect(26, 36, 4, 1, P.gold);
  g.rect(25, 41, 6, 1, P.mutedSlate);
  g.rect(26, 42, 4, 1, P.border);
  g.set(23, 41, P.outline);
  g.set(23, 42, P.woodDark);
  g.set(32, 41, P.outline);
  g.set(32, 42, P.woodDark);
  g.set(24, 42, P.outline);
  g.set(31, 42, P.outline);

  return g;
}

function drawArcherSlot(): PixelGrid {
  const g = createHumanitySlotBase();
  const P = GAME_UI_BENCH_PAL;

  const arrows: Array<{ bx: number; by: number; tx: number; ty: number; fletch: ColorRGBA }> = [
    { bx: 31, by: 43, tx: 33, ty: 27, fletch: P.crimson },
    { bx: 33, by: 42, tx: 35, ty: 24, fletch: P.cream },
    { bx: 34, by: 43, tx: 37, ty: 29, fletch: P.crimson },
  ];
  for (const ar of arrows) {
    g.set(ar.bx, ar.by, P.outline);
    g.line(ar.bx, ar.by - 1, ar.tx, ar.ty, P.woodLight);
    g.set(ar.tx, ar.ty, ar.fletch);
    g.set(ar.tx - 1, ar.ty + 1, ar.fletch);
    g.set(ar.tx + 1, ar.ty + 1, P.cream);
  }

  g.rect(9, 25, 22, 18, P.outline);
  g.rect(7, 40, 26, 4, P.outline);
  g.rect(8, 41, 24, 2, P.woodDark);
  g.rect(10, 41, 4, 2, P.woodMid);
  g.rect(25, 41, 5, 2, P.woodDark);

  g.rect(10, 29, 20, 12, P.woodMid);
  for (const bx of [12, 16, 21, 25, 28]) {
    g.rect(bx, 30, 1, 11, P.woodDark);
  }
  g.rect(11, 30, 2, 10, P.woodLight);

  g.rect(10, 33, 20, 2, P.cream);
  g.rect(10, 34, 20, 1, P.woodLight);
  g.set(22, 33, P.gold);
  g.set(22, 34, P.gold);

  g.rect(9, 25, 22, 5, P.outline);
  g.rect(10, 26, 20, 1, P.cream);
  g.rect(10, 27, 20, 2, P.woodLight);
  g.rect(14, 27, 11, 1, P.cream);
  g.rect(10, 29, 20, 1, P.woodDark);

  const tcx = 9;
  const tcy = 37;
  g.set(5, 43, P.outline);
  g.set(13, 43, P.outline);
  for (let y = tcy - 6; y <= tcy + 6; y++) {
    for (let x = tcx - 6; x <= tcx + 6; x++) {
      const d = Math.hypot(x - tcx, y - tcy);
      if (d <= 5.8) {
        if (d > 4.9) {
          g.set(x, y, P.outline);
        } else if (d > 3.6) {
          g.set(x, y, P.cream);
        } else if (d > 2.1) {
          g.set(x, y, P.crimson);
        } else if (d > 1.0) {
          g.set(x, y, P.cream);
        } else {
          g.set(x, y, P.gold);
        }
      }
    }
  }

  return g;
}

function drawMageSlot(): PixelGrid {
  const g = createHumanitySlotBase();
  const P = GAME_UI_BENCH_PAL;

  g.rect(6, 36, 28, 7, P.outline);
  g.rect(7, 37, 26, 5, P.woodDark);
  g.rect(8, 37, 24, 3, P.woodMid);
  g.rect(8, 37, 24, 1, P.woodLight);
  for (const sx of [13, 19, 26]) {
    g.rect(sx, 38, 1, 4, P.outline);
  }

  const rcx = 19.5;
  const rcy = 32.0;
  for (let y = 25; y <= 39; y++) {
    for (let x = 5; x <= 34; x++) {
      const dx = (x - rcx) / 14.0;
      const dy = (y - rcy) / 6.8;
      const dist = dx * dx + dy * dy;
      if (dist <= 1.08) {
        if (y < 26) continue;
        if (y === 26 && Math.abs(x - rcx) <= 10.5) {
          g.set(x, y, P.outline);
        } else if (dist > 0.88) {
          g.set(x, y, P.outline);
        } else if (dist > 0.72) {
          g.set(x, y, P.border);
        } else {
          g.set(x, y, P.violetMid);
        }
      }
    }
  }
  g.rect(9, 26, 22, 1, P.lilac);
  g.rect(9, 25, 22, 1, P.outline);

  g.set(5, 31, P.gold);
  g.set(5, 33, P.gold);
  g.set(34, 31, P.gold);
  g.set(34, 33, P.gold);

  for (let y = 28; y <= 37; y++) {
    for (let x = 11; x <= 28; x++) {
      const dx = (x - rcx) / 7.5;
      const dy = (y - 32.5) / 3.8;
      const d = Math.hypot(dx, dy);
      if (d >= 0.74 && d <= 1.02) {
        g.set(x, y, P.arcaneGlow);
      }
    }
  }
  g.set(19, 32, P.gold);
  g.set(20, 32, P.gold);
  g.set(19, 31, P.arcaneGlow);
  g.set(20, 33, P.arcaneGlow);
  g.set(16, 32, P.arcaneGlow);
  g.set(23, 32, P.arcaneGlow);

  g.rect(3, 37, 9, 5, P.outline);
  g.rect(4, 38, 7, 3, P.crimson);
  g.rect(5, 39, 5, 1, P.cream);
  g.set(4, 38, P.gold);
  g.rect(4, 33, 8, 5, P.outline);
  g.rect(5, 34, 6, 3, P.royalBlue);
  g.rect(6, 35, 4, 1, P.cream);
  g.set(5, 34, P.gold);

  g.rect(30, 38, 7, 3, P.outline);
  g.rect(31, 39, 5, 1, P.gold);
  g.rect(31, 31, 5, 8, P.outline);
  g.rect(32, 32, 3, 6, P.cream);
  g.set(34, 33, P.woodLight);
  g.set(33, 30, P.outline);
  g.set(33, 29, P.crimson);
  g.rect(32, 26, 3, 3, P.gold);
  g.set(33, 25, P.gold);
  g.set(33, 27, P.cream);

  return g;
}

function drawAssassinSlot(): PixelGrid {
  const g = createHumanitySlotBase();
  const P = GAME_UI_BENCH_PAL;

  g.rect(5, 41, 30, 4, P.abyss);
  g.rect(8, 25, 24, 19, P.outline);
  g.rect(9, 30, 22, 13, P.woodDark);
  g.rect(9, 34, 22, 1, P.outline);
  g.rect(9, 38, 22, 1, P.outline);
  for (let i = 0; i <= 11; i++) {
    const px = 11 + Math.round(i * 1.55);
    const py = 31 + i;
    if (px < 30 && py < 42) {
      g.set(px, py, P.woodMid);
      g.set(px + 1, py, P.woodDark);
    }
  }
  g.rect(9, 30, 2, 13, P.border);
  g.rect(29, 30, 2, 13, P.abyss);
  g.set(10, 31, P.mutedSlate);
  g.set(10, 41, P.mutedSlate);
  g.set(29, 31, P.mutedSlate);
  g.set(29, 41, P.mutedSlate);

  g.rect(25, 30, 5, 13, P.abyss);
  g.rect(25, 31, 4, 11, P.woodDark);

  g.rect(7, 25, 26, 5, P.outline);
  g.rect(8, 26, 24, 1, P.woodMid);
  g.rect(8, 27, 24, 2, P.woodDark);
  g.rect(8, 27, 13, 1, P.woodMid);
  g.rect(8, 29, 24, 1, P.outline);

  g.rect(4, 16, 1, 14, P.outline);
  g.rect(5, 17, 1, 13, P.mutedSlate);
  g.rect(4, 16, 5, 1, P.lilac);
  g.set(8, 17, P.outline);
  g.rect(5, 18, 5, 8, P.outline);
  g.rect(6, 19, 3, 1, P.mutedSlate);
  g.rect(6, 20, 3, 4, P.gold);
  g.set(7, 21, P.cream);
  g.rect(6, 24, 3, 1, P.mutedSlate);

  g.rect(32, 40, 3, 3, P.outline);
  g.set(33, 41, P.crimson);
  g.ellipse(34, 34, 2.6, 2.4, P.outline);
  g.ellipse(34, 34, 1.8, 1.6, P.border);
  g.set(33, 33, P.mutedSlate);

  g.ellipse(35, 28, 3.0, 2.6, P.outline);
  g.ellipse(35, 28, 2.1, 1.8, P.border);
  g.set(34, 27, P.mutedSlate);

  g.ellipse(33, 22, 2.2, 2.0, P.outline);
  g.ellipse(33, 22, 1.3, 1.1, P.mutedSlate);
  g.set(33, 21, P.lilac);

  return g;
}

function drawBarbarianSlot(): PixelGrid {
  const g = createHumanitySlotBase();
  const P = GAME_UI_BENCH_PAL;

  g.rect(7, 25, 25, 19, P.outline);
  g.rect(6, 40, 27, 4, P.outline);
  g.rect(7, 41, 25, 2, P.woodDark);
  g.rect(8, 28, 23, 13, P.woodMid);
  for (const bx of [10, 14, 19, 24, 28]) {
    g.rect(bx, 29, 1, 12, P.woodDark);
  }
  g.rect(9, 29, 2, 11, P.woodLight);
  g.rect(8, 38, 23, 2, P.woodDark);
  g.rect(8, 38, 23, 1, P.mutedSlate);

  g.rect(6, 25, 27, 6, P.outline);
  g.rect(7, 26, 25, 1, P.cream);
  g.rect(7, 27, 25, 3, P.woodLight);
  g.rect(9, 27, 19, 2, P.cream);
  for (const fx of [8, 12, 16, 21, 25, 29]) {
    g.rect(fx, 29, 3, 4, P.outline);
    g.rect(fx + 1, 29, 1, 3, P.cream);
    if (fx === 16 || fx === 25) {
      g.set(fx + 1, 33, P.outline);
      g.set(fx + 1, 32, P.woodLight);
    }
  }

  g.line(29, 33, 36, 21, P.outline);
  g.line(30, 33, 37, 21, P.outline);
  g.line(29, 32, 36, 21, P.woodLight);
  g.set(36, 21, P.woodDark);
  g.rect(27, 29, 6, 7, P.outline);
  g.rect(28, 30, 4, 5, P.mutedSlate);
  g.rect(28, 30, 2, 5, P.lilac);
  g.set(27, 31, P.woodDark);

  g.rect(4, 36, 6, 7, P.outline);
  g.rect(3, 38, 2, 3, P.outline);
  g.set(3, 39, P.woodLight);
  g.rect(5, 37, 4, 5, P.woodMid);
  g.rect(5, 38, 4, 1, P.lilac);
  g.rect(5, 40, 4, 1, P.lilac);
  g.rect(5, 36, 4, 1, P.cream);
  g.set(6, 35, P.cream);

  g.rect(12, 40, 9, 4, P.outline);
  g.rect(13, 41, 7, 2, P.cream);
  g.set(12, 41, P.cream);
  g.set(12, 42, P.lilac);
  g.set(20, 41, P.cream);
  g.set(20, 42, P.lilac);
  g.rect(14, 42, 5, 1, P.lilac);

  return g;
}

/* ============================================================================
 *  SLOT METADATA REGISTRIES & DIM REMAPPER
 * ============================================================================ */

function toDimAndDesaturated(src: PixelGrid, faction: BenchFaction): PixelGrid {
  const map = faction === 'machines' ? MACHINE_DIM_MAP : HUMANITY_DIM_MAP;
  const fallback =
    faction === 'machines' ? MACHINE_BENCH_PAL.slateDim : GAME_UI_BENCH_PAL.mutedSlate;
  const out = new PixelGrid(src.w, src.h);
  for (let i = 0; i < src.data.length; i += 4) {
    const a = src.data[i + 3];
    if (a === 0) continue;
    const key = `${src.data[i]},${src.data[i + 1]},${src.data[i + 2]}`;
    const mapped = map.get(key) ?? fallback;
    out.data[i] = mapped[0];
    out.data[i + 1] = mapped[1];
    out.data[i + 2] = mapped[2];
    out.data[i + 3] = a;
  }
  return out;
}

const slotGridCache = new Map<string, PixelGrid>();
const slotCanvasCache = new Map<string, HTMLCanvasElement>();

function getSlotPixelGrid(
  faction: BenchFaction,
  id: BenchSlotId,
  state: BenchState
): PixelGrid {
  const key = `${faction}:${id}:${state}`;
  const hit = slotGridCache.get(key);
  if (hit) return hit;

  let activeGrid: PixelGrid;
  if (faction === 'machines') {
    if (id === 'e403') activeGrid = drawMachineE403Slot();
    else if (id === 'arrow_bot') activeGrid = drawMachineArrowSlot();
    else if (id === 'z4p') activeGrid = drawMachineZ4PSlot();
    else if (id === 'dot_exe') activeGrid = drawMachineExeSlot();
    else activeGrid = drawMachineRzrSlot();
  } else {
    if (id === 'knight') activeGrid = drawKnightSlot();
    else if (id === 'archer') activeGrid = drawArcherSlot();
    else if (id === 'mage') activeGrid = drawMageSlot();
    else if (id === 'assassin') activeGrid = drawAssassinSlot();
    else activeGrid = drawBarbarianSlot();
  }

  slotGridCache.set(`${faction}:${id}:active`, activeGrid);
  if (state === 'active') return activeGrid;

  const dimGrid = toDimAndDesaturated(activeGrid, faction);
  slotGridCache.set(key, dimGrid);
  return dimGrid;
}

function getSlotCanvas(
  faction: BenchFaction,
  id: BenchSlotId,
  state: BenchState
): HTMLCanvasElement {
  const key = `${faction}:${id}:${state}`;
  const hit = slotCanvasCache.get(key);
  if (hit) return hit;
  const c = getSlotPixelGrid(faction, id, state).toCanvas();
  slotCanvasCache.set(key, c);
  return c;
}

interface BaseSlotMeta {
  id: BenchSlotId;
  index: number;
  name: string;
  unitLabel: string;
  accentHex: string;
  propsSummary: string;
  details: string;
}

const MACHINE_SLOT_META: BaseSlotMeta[] = [
  {
    id: 'e403',
    index: 1,
    name: 'E-403 Charging Pad',
    unitLabel: 'E-403',
    accentHex: '#2EE6D0',
    propsSummary: 'Thick padded charging pad · 2 small teal lights · soft cushion edges',
    details:
      'Dark steel-blue charging bay topped with a cushioned beveled pad (flat top at y=30), two glowing #2EE6D0 indicator LEDs on front, and side power cables.',
  },
  {
    id: 'arrow_bot',
    index: 2,
    name: '==> Docking Rack',
    unitLabel: '==>',
    accentHex: '#FF2A3A',
    propsSummary: 'Tall thin docking rack · 2 long leg clamps · back-wall lens target',
    details:
      'Slender rear steel gantry holding an optical red lens target on the back wall, twin side clamp rails with articulated leg clamps, and a flat docking plate.',
  },
  {
    id: 'z4p',
    index: 3,
    name: 'Z4P Tesla Cradle',
    unitLabel: 'Z4P',
    accentHex: '#9EE8FF',
    propsSummary: 'Tesla charging cradle · 3 dock ports (1 big + 2 side) · electric spark',
    details:
      'Industrial tesla cradle with two copper-coiled side dock ports flanking one big central socket and a crackling cyan-teal spark arcing between them.',
  },
  {
    id: 'dot_exe',
    index: 4,
    name: '.exe Hologram Pad',
    unitLabel: '.exe',
    accentHex: '#2EE6D0',
    propsSummary: 'Flickering hologram pad · horizontal scanlines · faint ghost outline',
    details:
      'Flat teal-edged projector deck casting horizontal scanlines and a faint hollowed ghost outline hovering above the empty pad.',
  },
  {
    id: 'rzr',
    index: 5,
    name: 'rzr Scrap Pit',
    unitLabel: 'rzr',
    accentHex: '#FF2A3A',
    propsSummary: 'Recessed scrap pit · small grinder wheel · loose bolts · red warning light',
    details:
      'Flat steel grating deck over an open scrap pit housing a toothed grinder wheel, loose hex bolts, and a tiny glowing red warning beacon on the top-right post.',
  },
];

const HUMANITY_SLOT_META: BaseSlotMeta[] = [
  {
    id: 'knight',
    index: 1,
    name: 'Knight Camp Pedestal',
    unitLabel: 'Knight',
    accentHex: '#3E7CE0',
    propsSummary: 'Stone & wood pedestal · propped shield · tiny blue banner',
    details:
      'Sturdy stone masonry pedestal with a flat timber top (y=30), a small royal-blue camp banner on the left post, and a steel-rimmed shield propped in front.',
  },
  {
    id: 'archer',
    index: 2,
    name: 'Archer Stump & Target',
    unitLabel: 'Archer',
    accentHex: '#D84A52',
    propsSummary: 'Cut tree stump · leaning round target · 3 arrows in ground',
    details:
      'Flat-topped tree stump lashed with camp rope, a small round archery target leaning against the roots on the left, and three feathered arrows planted in the turf.',
  },
  {
    id: 'mage',
    index: 3,
    name: 'Mage Rune Rug Dais',
    unitLabel: 'Mage',
    accentHex: '#9E7BFF',
    propsSummary: 'Purple rug & rune circle · tiny book stack · lit candle',
    details:
      'Round deep-purple rug with gold fringe and a glowing arcane rune circle on a low camp dais, paired with a tiny book stack and a warm burning candle.',
  },
  {
    id: 'assassin',
    index: 4,
    name: 'Assassin Shadow Crate',
    unitLabel: 'Assassin',
    accentHex: '#F2C28D',
    propsSummary: 'Dark wooden crate · tiny hanging lantern · dark smoke puff',
    details:
      'Shadowed timber supply crate with flat plank lid, a tiny glowing lantern hanging on the left hook post, and a small puff of dark smoke rising on the right.',
  },
  {
    id: 'barbarian',
    index: 5,
    name: 'Barbarian Fur Stump',
    unitLabel: 'Barbarian',
    accentHex: '#E8D4B4',
    propsSummary: 'Big log stump · fur rug · mug & bone · axe in log side',
    details:
      'Broad log stump draped with a shaggy cream fur pelt across its flat top, a frothy mug and camp bone in front, and a steel axe wedged into the right bark.',
  },
];

function buildSlotsFor(faction: BenchFaction, state: BenchState): GameUiBenchSlotDef[] {
  const baseList = faction === 'machines' ? MACHINE_SLOT_META : HUMANITY_SLOT_META;
  const dimAccent = faction === 'machines' ? '#586A80' : '#5A5770';
  return baseList.map((base) => {
    const stripX = UI_BENCH_MARGIN_X + (base.index - 1) * (UI_BENCH_SLOT_W + UI_BENCH_SLOT_GAP);
    return {
      faction,
      id: base.id,
      state,
      key: `${faction}_${base.id}_${state}`,
      index: base.index,
      name: state === 'dim' ? `${base.name} (Dim)` : base.name,
      unitLabel: base.unitLabel,
      stripX,
      stripY: UI_BENCH_MARGIN_Y,
      width: UI_BENCH_SLOT_W,
      height: UI_BENCH_SLOT_H,
      standingOffsetY: UI_BENCH_STANDING_Y - UI_BENCH_MARGIN_Y,
      accentHex: state === 'dim' ? dimAccent : base.accentHex,
      propsSummary: base.propsSummary,
      details:
        state === 'dim'
          ? `${base.details} Dimmed and desaturated to indicate the unit is deployed on the board.`
          : base.details,
      drawFn: () => getSlotCanvas(faction, base.id, state),
    };
  });
}

const MACHINE_ACTIVE_SLOTS = buildSlotsFor('machines', 'active');
const MACHINE_DIM_SLOTS = buildSlotsFor('machines', 'dim');
const HUMANITY_ACTIVE_SLOTS = buildSlotsFor('humanity', 'active');
const HUMANITY_DIM_SLOTS = buildSlotsFor('humanity', 'dim');

export const GAME_UI_BENCH_ACTIVE_SLOTS = MACHINE_ACTIVE_SLOTS;
export const GAME_UI_BENCH_DIM_SLOTS = MACHINE_DIM_SLOTS;
export const GAME_UI_BENCH_ALL_SLOTS: GameUiBenchSlotDef[] = [
  ...MACHINE_ACTIVE_SLOTS,
  ...MACHINE_DIM_SLOTS,
  ...HUMANITY_ACTIVE_SLOTS,
  ...HUMANITY_DIM_SLOTS,
];

export function getBenchSlots(
  faction: BenchFaction = 'machines',
  state?: BenchState
): GameUiBenchSlotDef[] {
  if (faction === 'machines') {
    if (state === 'active') return MACHINE_ACTIVE_SLOTS;
    if (state === 'dim') return MACHINE_DIM_SLOTS;
    return [...MACHINE_ACTIVE_SLOTS, ...MACHINE_DIM_SLOTS];
  }
  if (state === 'active') return HUMANITY_ACTIVE_SLOTS;
  if (state === 'dim') return HUMANITY_DIM_SLOTS;
  return [...HUMANITY_ACTIVE_SLOTS, ...HUMANITY_DIM_SLOTS];
}

export function getBenchSwatches(faction: BenchFaction = 'machines'): BenchSwatch[] {
  return faction === 'machines' ? MACHINE_BENCH_SWATCHES : GAME_UI_BENCH_SWATCHES;
}

/* ============================================================================
 *  STRIP & COMBINED SHEET BUILDERS
 * ============================================================================ */

function buildStripPixelGrid(faction: BenchFaction, state: BenchState): PixelGrid {
  const g = new PixelGrid(UI_BENCH_W, UI_BENCH_H);

  if (faction === 'machines') {
    const P = MACHINE_BENCH_PAL;
    // Flat dark steel-blue panel (#22303C) with #2C5258 teal border & tiny steel rivets
    g.rect(0, 0, UI_BENCH_W, UI_BENCH_H, P.outline);
    g.rect(1, 1, UI_BENCH_W - 2, UI_BENCH_H - 2, state === 'dim' ? P.slateDim : P.tealBorder);
    g.rect(3, 3, UI_BENCH_W - 6, UI_BENCH_H - 6, P.steelPanel);
    g.rect(3, 3, UI_BENCH_W - 6, 1, state === 'dim' ? P.steelLight : P.steelLight);

    for (const [cx, cy] of [
      [0, 0],
      [UI_BENCH_W - 1, 0],
      [0, UI_BENCH_H - 1],
      [UI_BENCH_W - 1, UI_BENCH_H - 1],
    ] as const) {
      g.set(cx, cy, [0, 0, 0, 0]);
    }
    g.set(1, 1, P.outline);
    g.set(UI_BENCH_W - 2, 1, P.outline);
    g.set(1, UI_BENCH_H - 2, P.outline);
    g.set(UI_BENCH_W - 2, UI_BENCH_H - 2, P.outline);

    // Tiny rivets at corners & equally spaced between slots along top/bottom bezel
    const rivetCol = state === 'dim' ? P.steelLight : P.chrome;
    const rivetXs = [2, 44, 86, 128, 170, 213];
    for (const rx of rivetXs) {
      g.set(rx, 2, rivetCol);
      g.set(rx, UI_BENCH_H - 3, rivetCol);
    }
  } else {
    const P = GAME_UI_BENCH_PAL;
    // Warm wooden timber bench frame (#7C523D / #52352A / #AD7956) with plank grain & brass nails
    const frame = new PixelGrid(UI_BENCH_W, UI_BENCH_H);
    frame.rect(0, 0, UI_BENCH_W, UI_BENCH_H, P.outline);
    frame.rect(1, 1, UI_BENCH_W - 2, UI_BENCH_H - 2, P.woodMid);
    frame.rect(3, 3, UI_BENCH_W - 6, UI_BENCH_H - 6, P.woodDark);

    // Top & bottom timber rail bevels and grain notches
    frame.rect(2, 1, UI_BENCH_W - 4, 1, P.woodLight);
    frame.rect(2, UI_BENCH_H - 2, UI_BENCH_W - 4, 1, P.woodDark);
    frame.rect(3, UI_BENCH_H - 4, UI_BENCH_W - 6, 1, P.woodLight);
    frame.rect(3, UI_BENCH_H - 3, UI_BENCH_W - 6, 1, P.woodMid);

    // Left & right side timber grain shading
    frame.rect(1, 2, 1, UI_BENCH_H - 4, P.woodLight);
    frame.rect(2, 2, 1, UI_BENCH_H - 4, P.woodMid);
    frame.rect(UI_BENCH_W - 3, 2, 1, UI_BENCH_H - 4, P.woodMid);
    frame.rect(UI_BENCH_W - 2, 2, 1, UI_BENCH_H - 4, P.woodDark);

    // Subtle horizontal plank grain notches along top & bottom wooden rails
    for (let gx = 10; gx < UI_BENCH_W - 10; gx += 16) {
      frame.rect(gx, 2, 5, 1, P.woodDark);
      frame.rect(gx + 6, UI_BENCH_H - 3, 5, 1, P.woodDark);
    }

    // Vertical wooden beam dividers between the 5 slots
    for (const dx of [44, 86, 128, 170]) {
      frame.rect(dx, 3, 1, UI_BENCH_H - 6, P.woodMid);
      frame.rect(dx + 1, 3, 1, UI_BENCH_H - 6, P.woodDark);
      for (let py = 8; py < UI_BENCH_H - 6; py += 9) {
        frame.set(dx, py, P.woodLight);
        frame.set(dx + 1, py + 3, P.outline);
      }
    }

    // Clipped 1px chamfered corners
    for (const [cx, cy] of [
      [0, 0],
      [UI_BENCH_W - 1, 0],
      [0, UI_BENCH_H - 1],
      [UI_BENCH_W - 1, UI_BENCH_H - 1],
    ] as const) {
      frame.set(cx, cy, [0, 0, 0, 0]);
    }
    frame.set(1, 1, P.outline);
    frame.set(UI_BENCH_W - 2, 1, P.outline);
    frame.set(1, UI_BENCH_H - 2, P.outline);
    frame.set(UI_BENCH_W - 2, UI_BENCH_H - 2, P.outline);

    // Brass / iron corner & beam nails along top and bottom rails
    const nailXs = [2, 44, 86, 128, 170, 213];
    for (const rx of nailXs) {
      frame.set(rx, 2, P.gold);
      frame.set(rx, UI_BENCH_H - 3, P.gold);
    }

    const finalFrame = state === 'dim' ? toDimAndDesaturated(frame, 'humanity') : frame;
    for (let i = 0; i < finalFrame.data.length; i++) {
      g.data[i] = finalFrame.data[i];
    }
  }

  const slots = getBenchSlots(faction, state);
  for (const slot of slots) {
    const sg = getSlotPixelGrid(faction, slot.id, state);
    for (let y = 0; y < sg.h; y++) {
      for (let x = 0; x < sg.w; x++) {
        const si = (y * sg.w + x) * 4;
        if (sg.data[si + 3] > 0) {
          g.set(slot.stripX + x, slot.stripY + y, [
            sg.data[si],
            sg.data[si + 1],
            sg.data[si + 2],
            sg.data[si + 3],
          ]);
        }
      }
    }
  }

  return g;
}

const stripCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates an exact 216 × 56 native bench strip canvas (Active or Dim/Desaturated).
 */
export function makeGameUiBenchStrip(
  state: BenchState = 'active',
  bgMode: UiSheetBgMode = 'black',
  faction: BenchFaction = 'machines'
): HTMLCanvasElement {
  const key = `${faction}:${state}:${bgMode}`;
  const hit = stripCanvasCache.get(key);
  if (hit) return hit;

  const out = new PixelGrid(UI_BENCH_W, UI_BENCH_H);
  if (bgMode === 'black') {
    out.fill(GAME_UI_BENCH_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    out.fill(GAME_UI_BENCH_PAL.abyss);
  }

  const strip = buildStripPixelGrid(faction, state);
  for (let y = 0; y < strip.h; y++) {
    for (let x = 0; x < strip.w; x++) {
      const i = (y * strip.w + x) * 4;
      if (strip.data[i + 3] > 0) {
        out.set(x, y, [strip.data[i], strip.data[i + 1], strip.data[i + 2], strip.data[i + 3]]);
      }
    }
  }

  const c = out.toCanvas();
  stripCanvasCache.set(key, c);
  return c;
}

const benchSheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates the Bench sheet:
 * - 'both': 232×136 stacked sheet containing Active Strip (top) and Dim/Desaturated Strip (bottom)
 * - 'active' | 'dim': exact 216×56 standalone bench strip
 */
export function makeGameUiBenchSheet(
  bgMode: UiSheetBgMode = 'black',
  filter: BenchSheetFilter = 'both',
  faction: BenchFaction = 'machines'
): HTMLCanvasElement {
  if (filter !== 'both') {
    return makeGameUiBenchStrip(filter, bgMode, faction);
  }

  const key = `${faction}:${bgMode}:both`;
  const hit = benchSheetCache.get(key);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_BENCH_SHEET_W, UI_BENCH_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(GAME_UI_BENCH_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(GAME_UI_BENCH_PAL.abyss);
  }

  const activeStrip = buildStripPixelGrid(faction, 'active');
  const dimStrip = buildStripPixelGrid(faction, 'dim');

  const blit = (src: PixelGrid, ox: number, oy: number) => {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3] > 0) {
          sheet.set(ox + x, oy + y, [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]]);
        }
      }
    }
  };

  blit(activeStrip, UI_BENCH_SHEET_MARGIN, UI_BENCH_SHEET_MARGIN);
  blit(
    dimStrip,
    UI_BENCH_SHEET_MARGIN,
    UI_BENCH_SHEET_MARGIN + UI_BENCH_H + UI_BENCH_SHEET_GAP_Y
  );

  const c = sheet.toCanvas();
  benchSheetCache.set(key, c);
  return c;
}

export function buildGameUiBenchMetadata(
  filter: BenchSheetFilter = 'both',
  faction: BenchFaction = 'machines'
) {
  return {
    sheet: {
      name:
        filter === 'both'
          ? `magic_and_machines_${faction}_bench_strips_active_and_dim`
          : `magic_and_machines_${faction}_bench_strip_${filter}`,
      faction,
      stripWidth: UI_BENCH_W,
      stripHeight: UI_BENCH_H,
      sheetWidth: filter === 'both' ? UI_BENCH_SHEET_W : UI_BENCH_W,
      sheetHeight: filter === 'both' ? UI_BENCH_SHEET_H : UI_BENCH_H,
      slotWidth: UI_BENCH_SLOT_W,
      slotHeight: UI_BENCH_SLOT_H,
      slotGap: UI_BENCH_SLOT_GAP,
      standingBaselineY: UI_BENCH_STANDING_Y,
      panelFill: faction === 'machines' ? '#22303C' : '#52352A',
      borderColor: faction === 'machines' ? '#2C5258' : '#7C523D',
      outlineColor: '#1B1830',
      maxColors: 16,
    },
    strips: (filter === 'both' ? (['active', 'dim'] as const) : [filter]).map((state, row) => ({
      state,
      x: filter === 'both' ? UI_BENCH_SHEET_MARGIN : 0,
      y:
        filter === 'both'
          ? UI_BENCH_SHEET_MARGIN + row * (UI_BENCH_H + UI_BENCH_SHEET_GAP_Y)
          : 0,
      width: UI_BENCH_W,
      height: UI_BENCH_H,
    })),
    slots: getBenchSlots(faction, 'active').map((s) => ({
      index: s.index,
      id: s.id,
      unit: s.unitLabel,
      xInStrip: s.stripX,
      yInStrip: s.stripY,
      width: s.width,
      height: s.height,
      standingTopYInStrip: UI_BENCH_STANDING_Y,
    })),
  };
}
