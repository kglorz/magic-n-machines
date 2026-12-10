/**
 * Procedural Pixel Art Environment Pieces Engine (2.5D Robot Crash Site · 4×2 Sheet)
 *
 * True 2.5D 3/4 top-down wreckage directly styled after & inspired by the Machines Faction units
 * (E-403 petal-shell armor, RZR saw-core & dormant red siren, Z4P copper tesla coils, ==> Strider
 * chevron hull & steel spider blades, and the Machines UFO saucer droid):
 * - 8 pieces spaced apart on pure black (#000000) in a 4×2 grid (64×64 cells, 296×152 native)
 * - NO outer dark sticker outlines — volumes are defined by 2.5D top planes, front drop faces,
 *   and soft ground-contact scorch shadows (#16272C) + #1F3A40 dirt skirts that blend directly
 *   into the dark teal crash environment
 * - Machines slate-teal chassis (#16313E–#73B7C4), sawblade steel (#64748B/#94A3B8), copper coils
 *   (#92400E/#D97706), dormant red sensor (#7F1D1D), and calm teal-cyan (#2EE6D0) sparks
 * - No units, no text
 */

import {
  ENV_SHEET_GAP,
  ENV_SHEET_MARGIN,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
} from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const CRASH_PIECE_SIZE = 64;
export const CRASH_PIECE_COLS = 4;
export const CRASH_PIECE_ROWS = 2;

export const CRASH_PIECE_SHEET_W =
  ENV_SHEET_MARGIN * 2 + CRASH_PIECE_SIZE * CRASH_PIECE_COLS + ENV_SHEET_GAP * (CRASH_PIECE_COLS - 1); // 296px
export const CRASH_PIECE_SHEET_H =
  ENV_SHEET_MARGIN * 2 + CRASH_PIECE_SIZE * CRASH_PIECE_ROWS + ENV_SHEET_GAP * (CRASH_PIECE_ROWS - 1); // 152px

// Flat ground-level baseline shared across all 2.5D crash site debris pieces
const BASE_Y = 53;

// Exact 15-color Machines-inspired 2.5D Crash Site palette (+ #000000 sheet background = 16 max)
export const CRASH_PIECE_PAL = {
  voidCore: hex('#16142A'),   // 1. E-403 / Z4P dark navy-black core & T-visor hollow
  scorchDark: hex('#16272C'), // 2. Ground contact AO shadow & blast scorch (outline-free)
  tealGround: hex('#1F3A40'), // 3. Flat dark teal ground skirt blending seamlessly into tiles
  shellDark: hex('#16313E'),  // 4. Machines faction deep slate-teal shadow & seams
  shellMid: hex('#234C5D'),   // 5. Machines primary slate-teal chassis armor
  shellLit: hex('#32677C'),   // 6. Machines 2.5D lit armor slope
  shellHi: hex('#4F8FA3'),    // 7. Machines 2.5D top bevel plane highlight
  shellRim: hex('#73B7C4'),   // 8. Machines crisp specular edge rim
  sawSteel: hex('#64748B'),   // 9. RZR sawblade & Strider leg cool steel
  sawBright: hex('#94A3B8'),  // 10. RZR tooth & Strider blade edge glint
  copperMid: hex('#92400E'),  // 11. Z4P / Strider copper coil winding shade
  copperLit: hex('#D97706'),  // 12. Z4P / Strider warm copper coil wrap
  sirenDark: hex('#7F1D1D'),  // 13. RZR dormant cracked red siren/rotor accent
  tealDim: hex('#14B8A6'),    // 14. Subdued machine teal-cyan conduit glow
  tealGlow: hex('#2EE6D0'),   // 15. Tiny calm teal-cyan spark / beacon pixel
  sheetBlack: hex('#000000'), // 16. Pure black background between pieces ONLY
} as const;

export const CRASH_PIECE_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Void Core Navy', hex: '#16142A', role: 'E-403 visor recess & hollow chassis voids' },
  { name: 'Scorch Contact AO', hex: '#16272C', role: 'Soft ground contact shadow (outline-free)' },
  { name: 'Dark Teal Ground', hex: '#1F3A40', role: 'Embedded base blending into crash tiles' },
  { name: 'Chassis Deep', hex: '#16313E', role: 'Machines deep slate-teal shadow & seam grooves' },
  { name: 'Chassis Mid', hex: '#234C5D', role: 'Machines primary slate-teal armor plating' },
  { name: 'Chassis Lit', hex: '#32677C', role: '2.5D vertical/sloped machine armor face' },
  { name: 'Chassis Highlight', hex: '#4F8FA3', role: '2.5D foreshortened top armor deck' },
  { name: 'Chassis Specular Rim', hex: '#73B7C4', role: 'Top-left 2.5D bevel catchlight & rivets' },
  { name: 'Sawblade Steel', hex: '#64748B', role: 'RZR saw-disc & Strider leg steel' },
  { name: 'Sawblade Glint', hex: '#94A3B8', role: 'Serrated steel edge & blade highlight' },
  { name: 'Copper Winding', hex: '#92400E', role: 'Shaded copper tesla coil & wiring' },
  { name: 'Copper Core', hex: '#D97706', role: 'Z4P / Strider amber-copper coil bands' },
  { name: 'Dormant Siren Red', hex: '#7F1D1D', role: 'Cracked dormant RZR beacon & rotor ring' },
  { name: 'Machine Teal Dim', hex: '#14B8A6', role: 'Subdued spark halo & chemical conduit' },
  { name: 'Teal Spark', hex: '#2EE6D0', role: 'Small calm teal-cyan spark / beacon light' },
];

/** Soft outline-free 2.5D ground contact & embedded soil skirt fading into dark teal tiles */
function drawEmbeddedTealSkirt(g: PixelGrid, x0: number, x1: number, y = BASE_Y): void {
  const w = x1 - x0 + 1;
  g.rect(x0 + 1, y - 3, Math.max(1, w - 2), 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x0, y - 1, w, 2, CRASH_PIECE_PAL.tealGround);
  for (let x = x0 + 2; x <= x1 - 3; x += 5) {
    g.rect(x, y - 1, 2, 1, CRASH_PIECE_PAL.shellDark);
  }
  g.rect(x0 + 2, y + 1, Math.max(1, w - 4), 1, CRASH_PIECE_PAL.tealGround);
}

/** Piece 1 (2.5D): E-403-inspired half-buried broken robot hull shell with curved petal seam & T-visor notch */
function drawBrokenHullPlate25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // Embedded soil berm at ground entry
  g.rect(10, BASE_Y - 5, 45, 5, CRASH_PIECE_PAL.tealGround);
  g.rect(12, BASE_Y - 6, 40, 2, CRASH_PIECE_PAL.scorchDark);

  // 2.5D Curved E-403 armored petal-shell slab rising toward NW (top-left)
  for (let y = 18; y <= 46; y++) {
    const t = (y - 18) / 28;
    const curve = Math.sin(t * Math.PI) * 3;
    const leftX = Math.round(12 + t * 4 - curve);
    let rightX = Math.round(37 + t * 14);
    if (y < 30) {
      rightX = Math.round(33 + (y - 18) * 0.75);
      if (y >= 22 && y <= 26) rightX -= 3; // sheared fracture notch
    }

    for (let x = leftX; x <= rightX; x++) {
      let col: ColorRGBA = CRASH_PIECE_PAL.shellHi;
      if (y <= 20 || x <= leftX + 1) col = CRASH_PIECE_PAL.shellRim;
      else if (x >= rightX - 2) col = CRASH_PIECE_PAL.shellMid;
      else if (y > 30 && x > 26) col = CRASH_PIECE_PAL.shellLit;

      // E-403 curved petal hinge seams
      const seamX = Math.round(25 + t * 5);
      if (y === 29 || y === 38) col = CRASH_PIECE_PAL.shellDark;
      if (x === seamX && y > 20) col = CRASH_PIECE_PAL.shellDark;
      g.set(x, y, col);
    }
  }

  // 2.5D Vertical armor thickness lip along front edge
  for (let y = 44; y <= BASE_Y - 2; y++) {
    for (let x = 14; x <= 51; x++) {
      const slopeEdge = Math.round(47 - (51 - x) * 0.08);
      if (y >= slopeEdge && y <= slopeEdge + 5 && y <= BASE_Y - 2) {
        g.set(x, y, x > 37 ? CRASH_PIECE_PAL.shellDark : CRASH_PIECE_PAL.shellMid);
      }
    }
  }

  // Half of a dark E-403 T-visor recess on upper petal with single faint teal optic
  g.rect(18, 25, 9, 3, CRASH_PIECE_PAL.voidCore);
  g.rect(21, 28, 3, 6, CRASH_PIECE_PAL.voidCore);
  g.set(19, 26, CRASH_PIECE_PAL.tealDim);
  g.set(20, 26, CRASH_PIECE_PAL.tealGlow);

  // Exposed dark core rib cavity at upper-right shear
  g.rect(32, 25, 6, 5, CRASH_PIECE_PAL.voidCore);
  g.rect(33, 26, 2, 3, CRASH_PIECE_PAL.sawSteel);

  // Specular bolts
  for (const [rx, ry] of [
    [15, 22],
    [17, 34],
    [35, 34],
    [41, 41],
  ]) {
    g.set(rx, ry, CRASH_PIECE_PAL.shellRim);
  }

  drawEmbeddedTealSkirt(g, 10, 55, BASE_Y);
  return g;
}

/** Piece 2 (2.5D): RZR-inspired smashed sawblade gear rotor half sunk in earth with dormant red inner ring */
function drawSmashedGear25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);
  const cx = 31.5;
  const cy = BASE_Y - 5;

  // Two-pass 3/4 oblique extruded thickness (bottom-right depth cylinder + bright saw-steel top rim)
  for (let pass = 0; pass < 2; pass++) {
    const isTopFace = pass === 1;
    const oy = isTopFace ? cy - 4 : cy;
    for (let y = 14; y <= BASE_Y - 2; y++) {
      for (let x = 8; x <= 55; x++) {
        const dx = x - cx;
        const dy = (y - oy) * 1.32;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        if (dy > 3) continue; // Half sunk into ground

        const isSmashedTooth = ang > -0.7 && ang < -0.2;
        const toothWave = Math.sin(ang * 9);
        const outerR = !isSmashedTooth && toothWave > 0.28 ? 25.0 : 20.4;

        if (r <= outerR && r >= 5.5) {
          if (r > 9.4 && r < 14.0 && Math.abs(Math.sin(ang * 4)) > 0.45) {
            if (!isTopFace) g.set(x, y, CRASH_PIECE_PAL.voidCore);
            continue;
          }
          if (isTopFace) {
            let col: ColorRGBA = CRASH_PIECE_PAL.shellLit;
            if (r > 20.0) {
              // RZR serrated saw-steel outer teeth
              col = dx < 4 ? CRASH_PIECE_PAL.sawBright : CRASH_PIECE_PAL.sawSteel;
            } else if (r > 14.8 && r < 17.0) {
              // RZR dormant cracked red inner rotor ring
              col = dx > 6 ? CRASH_PIECE_PAL.shellDark : CRASH_PIECE_PAL.sirenDark;
            } else if (dx < 2) {
              col = CRASH_PIECE_PAL.shellHi;
            } else if (dx > 10) {
              col = CRASH_PIECE_PAL.shellMid;
            }
            g.set(x, y, col);
          } else {
            g.set(x, y, dx > 6 ? CRASH_PIECE_PAL.shellDark : CRASH_PIECE_PAL.shellMid);
          }
        } else if (r < 5.5 && r >= 2.5) {
          g.set(
            x,
            y,
            isTopFace
              ? dx < 0
                ? CRASH_PIECE_PAL.shellRim
                : CRASH_PIECE_PAL.shellHi
              : CRASH_PIECE_PAL.shellDark
          );
        } else if (r < 2.5) {
          g.set(x, y, CRASH_PIECE_PAL.voidCore);
        }
      }
    }
  }

  // Crack & tiny teal spark at smashed tooth
  g.set(43, 31, CRASH_PIECE_PAL.scorchDark);
  g.set(44, 32, CRASH_PIECE_PAL.tealDim);
  g.set(45, 32, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 8, 55, BASE_Y);
  return g;
}

/** Piece 3 (2.5D): ==> Strider-inspired crumpled chevron armor wall panel with teal trim slit */
function drawCrumpledWallPanel25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // Buckled 2.5D top armor deck (y = 18..25)
  for (let x = 14; x <= 48; x++) {
    const bend = x > 31 ? Math.round((x - 31) * 0.25) : 0;
    const topY = 18 + bend;
    const depth = 6;
    if (x > 41 && bend > 2) {
      g.rect(x, topY + 2, 1, depth - 1, CRASH_PIECE_PAL.shellLit);
      continue;
    }
    g.rect(x, topY, 1, 2, x < 31 ? CRASH_PIECE_PAL.shellRim : CRASH_PIECE_PAL.shellHi);
    g.rect(x, topY + 2, 1, depth - 2, x < 31 ? CRASH_PIECE_PAL.shellHi : CRASH_PIECE_PAL.shellLit);
  }

  // Vertical 2.5D buckled front bulkhead face
  for (let y = 24; y <= BASE_Y - 2; y++) {
    const foldWave = Math.round(Math.sin((y - 24) * 0.26) * 2);
    const leftX = 14 + (y > 38 ? -1 : 0);
    const rightX = Math.round(48 + foldWave - (y < 29 ? (29 - y) * 0.6 : 0));
    const creaseX = 28 + (y - 24) * 0.28;

    for (let x = leftX; x <= rightX; x++) {
      let col: ColorRGBA = CRASH_PIECE_PAL.shellLit;
      if (x < leftX + 2) col = CRASH_PIECE_PAL.shellHi;
      else if (Math.abs(x - creaseX) <= 1) col = CRASH_PIECE_PAL.shellDark;
      else if (x > creaseX + 2) col = x > 43 ? CRASH_PIECE_PAL.shellDark : CRASH_PIECE_PAL.shellMid;

      if (y === 33 || y === 42) col = CRASH_PIECE_PAL.shellDark;
      g.set(x, y, col);
    }
  }

  // Strider-style dorsal fin vents & bent glowing cyan trim line
  for (const vy of [35, 38]) {
    g.rect(18, vy, 7, 2, CRASH_PIECE_PAL.voidCore);
    g.rect(18, vy, 6, 1, CRASH_PIECE_PAL.shellDark);
  }
  g.rect(15, 29, 9, 1, CRASH_PIECE_PAL.tealDim);
  g.rect(36, 30, 5, 1, CRASH_PIECE_PAL.tealDim);
  g.set(38, 30, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 11, 52, BASE_Y);
  return g;
}

/** Piece 4 (2.5D): Z4P / Strider-inspired broken tesla coil, plasma pipes & sparking copper cables */
function drawPipesAndCables25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  g.rect(12, BASE_Y - 6, 42, 6, CRASH_PIECE_PAL.scorchDark);

  // Rear angled Strider plasma conduit rising in 2.5D oblique projection
  for (let i = 0; i <= 20; i++) {
    const px = 16 + Math.round(i * 0.52);
    const py = 46 - i;
    g.rect(px, py, 7, 5, CRASH_PIECE_PAL.shellMid);
    g.rect(px, py, 4, 2, CRASH_PIECE_PAL.shellHi);
    g.set(px + 1, py, CRASH_PIECE_PAL.shellRim);
  }
  g.rect(27, 24, 5, 4, CRASH_PIECE_PAL.voidCore);
  g.rect(26, 24, 2, 3, CRASH_PIECE_PAL.shellRim);

  // Center heavy cylindrical copper-wound Z4P coil manifold resting on ground
  g.rect(19, 37, 24, 10, CRASH_PIECE_PAL.shellLit);
  g.rect(19, 37, 22, 3, CRASH_PIECE_PAL.shellHi);
  g.rect(19, 37, 14, 1, CRASH_PIECE_PAL.shellRim);
  g.rect(19, 44, 24, 3, CRASH_PIECE_PAL.shellDark);
  // Copper coil rings wrapped around manifold (matched to Z4P/Strider coils!)
  for (const cx of [23, 27, 31, 35]) {
    g.rect(cx, 37, 2, 10, CRASH_PIECE_PAL.copperMid);
    g.rect(cx, 37, 2, 4, CRASH_PIECE_PAL.copperLit);
  }
  g.rect(41, 38, 3, 8, CRASH_PIECE_PAL.voidCore);

  // Right vertical broken glass chemical cell riser (inspired by .exe / Strider rig)
  g.rect(37, 28, 7, 17, CRASH_PIECE_PAL.shellMid);
  g.rect(38, 30, 5, 9, CRASH_PIECE_PAL.tealDim);
  g.rect(38, 30, 2, 6, CRASH_PIECE_PAL.tealGlow);
  g.rect(37, 27, 7, 2, CRASH_PIECE_PAL.shellDark);

  // Frayed copper wires spilling over ground skirt
  for (const [cx, cy] of [
    [13, 49], [14, 48], [16, 47], [18, 48], [20, 49], [22, 50],
    [43, 42], [45, 43], [47, 45], [48, 47], [50, 48], [52, 49],
  ]) {
    g.set(cx, cy, CRASH_PIECE_PAL.copperLit);
    g.set(cx, cy + 1, CRASH_PIECE_PAL.copperMid);
  }

  // Calm small teal sparks
  g.set(29, 25, CRASH_PIECE_PAL.tealGlow);
  g.set(43, 41, CRASH_PIECE_PAL.tealDim);
  g.set(44, 41, CRASH_PIECE_PAL.tealGlow);
  g.set(52, 48, CRASH_PIECE_PAL.tealGlow);
  g.set(52, 49, CRASH_PIECE_PAL.tealDim);

  drawEmbeddedTealSkirt(g, 11, 55, BASE_Y);
  return g;
}

/** Piece 5 (2.5D): Crashed Machines UFO saucer fragment with shattered dark glass dome cockpit */
function drawCrashedCockpitFragment25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // Sloped 2.5D slate-teal saucer deck (inspired by machineUfo.ts flying saucer)
  for (let y = 20; y <= 40; y++) {
    const t = (y - 20) / 20;
    const x0 = Math.round(13 + (1 - t) * 9);
    const x1 = Math.round(49 - (1 - t) * 7);
    for (let x = x0; x <= x1; x++) {
      let col: ColorRGBA = CRASH_PIECE_PAL.shellHi;
      if (y <= 22 || x <= x0 + 2) col = CRASH_PIECE_PAL.shellRim;
      else if (x >= x1 - 4) col = CRASH_PIECE_PAL.shellLit;
      g.set(x, y, col);
    }
  }

  // 2.5D Vertical saucer hull wall plunging into ground
  for (let y = 40; y <= BASE_Y - 2; y++) {
    const x0 = Math.round(10 + (y - 40) * 0.25);
    const x1 = Math.round(52 - (y - 40) * 0.2);
    for (let x = x0; x <= x1; x++) {
      let col: ColorRGBA = CRASH_PIECE_PAL.shellMid;
      if (x < 22) col = CRASH_PIECE_PAL.shellLit;
      else if (x > 42 || y >= BASE_Y - 4) col = CRASH_PIECE_PAL.shellDark;
      g.set(x, y, col);
    }
  }

  // Dormant chasing UFO rim light studs along front bevel
  for (const lx of [16, 24, 38, 45]) {
    g.rect(lx, 43, 2, 2, lx === 24 ? CRASH_PIECE_PAL.tealGlow : CRASH_PIECE_PAL.tealDim);
  }

  // Recessed 2.5D shattered UFO glass-dome cockpit hole (#16142A void + jagged teal glass rim)
  for (let y = 25; y <= 36; y++) {
    const hw = y < 28 ? 5 + (y - 25) : y > 33 ? 7 - (y - 33) : 8;
    for (let x = Math.round(31 - hw); x <= Math.round(31 + hw); x++) {
      g.set(
        x,
        y,
        y <= 26 ? CRASH_PIECE_PAL.shellDark : CRASH_PIECE_PAL.voidCore
      );
    }
  }
  // Broken cyan dome glass teeth around rim
  g.rect(23, 26, 2, 7, CRASH_PIECE_PAL.shellRim);
  g.set(24, 28, CRASH_PIECE_PAL.tealGlow);
  g.set(25, 27, CRASH_PIECE_PAL.tealDim);
  g.rect(38, 27, 2, 7, CRASH_PIECE_PAL.shellDark);
  g.set(28, 33, CRASH_PIECE_PAL.tealDim);
  g.set(29, 33, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 9, 54, BASE_Y);
  return g;
}

/** Piece 6 (2.5D): Pile of recognizable machine unit scraps (E-403 petal, RZR blade & siren, Strider leg, Z4P coil) */
function drawScrapMetalPile25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // Rear E-403 curved armor petal wedge
  g.rect(18, 26, 17, 4, CRASH_PIECE_PAL.shellHi);
  g.rect(18, 26, 11, 2, CRASH_PIECE_PAL.shellRim);
  g.rect(18, 30, 17, 13, CRASH_PIECE_PAL.shellMid);
  g.rect(22, 33, 6, 4, CRASH_PIECE_PAL.voidCore);

  // Diagonal snapped Strider sawblade-steel spider leg protruding right
  for (let i = 0; i < 15; i++) {
    g.rect(34 + i, 31 + Math.floor(i * 0.72), 5, 2, CRASH_PIECE_PAL.sawBright);
    g.rect(34 + i, 33 + Math.floor(i * 0.72), 5, 3, CRASH_PIECE_PAL.sawSteel);
  }

  // Front-left Z4P diamond shell casing chunk + copper coil band
  g.rect(12, 38, 16, 3, CRASH_PIECE_PAL.shellHi);
  g.rect(12, 41, 16, 9, CRASH_PIECE_PAL.shellLit);
  g.rect(23, 41, 5, 9, CRASH_PIECE_PAL.shellDark);
  g.rect(15, 43, 5, 2, CRASH_PIECE_PAL.copperLit);

  // Front-center RZR half-disc & cracked dormant red siren dome
  g.rect(27, 36, 15, 3, CRASH_PIECE_PAL.sawBright);
  g.rect(27, 39, 15, 10, CRASH_PIECE_PAL.shellMid);
  g.rect(31, 34, 6, 3, CRASH_PIECE_PAL.sirenDark);
  g.rect(38, 39, 4, 10, CRASH_PIECE_PAL.shellDark);

  g.set(17, 41, CRASH_PIECE_PAL.shellRim);
  g.rect(43, 47, 5, 2, CRASH_PIECE_PAL.copperLit);
  g.set(34, 41, CRASH_PIECE_PAL.tealDim);
  g.set(35, 41, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 11, 54, BASE_Y);
  return g;
}

/** Piece 7 (2.5D): Z4P-inspired broken tesla antenna pylon with copper-wound coil & tiny blinking light */
function drawBrokenAntenna25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // 2.5D Stepped octagonal slate-teal relay pad (top bevel plane + vertical front face)
  g.rect(19, 39, 24, 4, CRASH_PIECE_PAL.shellHi);
  g.rect(20, 39, 14, 2, CRASH_PIECE_PAL.shellRim);
  g.rect(19, 43, 24, 8, CRASH_PIECE_PAL.shellLit);
  g.rect(37, 43, 6, 8, CRASH_PIECE_PAL.shellDark);
  g.rect(28, 45, 5, 4, CRASH_PIECE_PAL.voidCore);

  // Copper-wound Z4P induction collar drum
  g.rect(24, 34, 14, 3, CRASH_PIECE_PAL.copperLit);
  g.rect(24, 37, 14, 3, CRASH_PIECE_PAL.copperMid);
  g.rect(24, 34, 6, 2, CRASH_PIECE_PAL.shellRim);

  // Mast base & snapped angled upper spire
  g.rect(29, 23, 4, 11, CRASH_PIECE_PAL.shellLit);
  g.rect(29, 23, 2, 11, CRASH_PIECE_PAL.shellHi);
  for (let i = 0; i < 13; i++) {
    const mx = 31 + Math.round(i * 0.75);
    const my = 23 - i;
    g.rect(mx, my, 3, 2, i > 8 ? CRASH_PIECE_PAL.shellRim : CRASH_PIECE_PAL.sawSteel);
    g.set(mx + 2, my + 1, CRASH_PIECE_PAL.shellDark);
  }
  g.rect(23, 27, 13, 2, CRASH_PIECE_PAL.shellMid);
  g.rect(33, 19, 11, 2, CRASH_PIECE_PAL.shellHi);
  g.set(30, 22, CRASH_PIECE_PAL.copperLit);
  g.set(29, 21, CRASH_PIECE_PAL.copperLit);

  // Tiny calm blinking teal beacon light at tip
  g.rect(40, 10, 3, 3, CRASH_PIECE_PAL.tealDim);
  g.set(41, 11, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 16, 47, BASE_Y);
  return g;
}

/** Piece 8 (2.5D): Cracked crater rim ridge with protruding Strider armor ribs & saw-steel spur */
function drawCrackedCraterRim25D(): PixelGrid {
  const g = new PixelGrid(CRASH_PIECE_SIZE, CRASH_PIECE_SIZE);

  // 2.5D Berm top ridge (slate-teal earth) + front sloped crater wall
  for (let x = 7; x <= 56; x++) {
    const arch = Math.sin(((x - 7) / 49) * Math.PI);
    const topY = Math.round(44 - arch * 14);
    const crestBot = topY + 5;
    for (let y = topY; y <= BASE_Y; y++) {
      let col: ColorRGBA = CRASH_PIECE_PAL.tealGround;
      if (y <= topY + 1) col = CRASH_PIECE_PAL.shellLit;
      else if (y <= crestBot) col = CRASH_PIECE_PAL.shellMid;
      else if (y <= crestBot + 5) col = CRASH_PIECE_PAL.scorchDark;
      g.set(x, y, col);
    }
  }

  // Embedded 2.5D Machines chassis rib & snapped sawblade-steel leg spur protruding from crater crest
  g.rect(18, 31, 12, 3, CRASH_PIECE_PAL.shellRim);
  g.rect(18, 34, 12, 6, CRASH_PIECE_PAL.shellMid);
  g.rect(27, 34, 3, 6, CRASH_PIECE_PAL.shellDark);

  g.rect(35, 34, 8, 2, CRASH_PIECE_PAL.sawBright);
  g.rect(35, 36, 8, 5, CRASH_PIECE_PAL.sawSteel);

  // Deep fissure crack & tiny hairline teal glow
  for (const [fx, fy] of [
    [28, 39], [29, 40], [30, 41], [31, 42], [32, 42], [33, 43], [35, 44],
  ]) {
    g.set(fx, fy, CRASH_PIECE_PAL.voidCore);
    if (fx >= 30 && fx <= 33) g.set(fx, fy + 1, CRASH_PIECE_PAL.tealDim);
  }
  g.set(31, 43, CRASH_PIECE_PAL.tealGlow);
  g.set(32, 43, CRASH_PIECE_PAL.tealGlow);

  drawEmbeddedTealSkirt(g, 7, 56, BASE_Y);
  return g;
}

function applyCrashPieceAmbientFlicker(g: PixelGrid, id: string, animFrame: number): void {
  const f = ((animFrame % 8) + 8) % 8;
  if (f === 0) return;

  switch (id) {
    case 'crash_hull_plate': {
      // E-403 T-visor optic sputters weakly
      if (f === 2 || f === 5) {
        g.set(19, 26, CRASH_PIECE_PAL.voidCore);
        g.set(20, 26, CRASH_PIECE_PAL.voidCore);
      } else if (f === 3 || f === 6) {
        g.set(19, 26, CRASH_PIECE_PAL.tealDim);
        g.set(20, 26, CRASH_PIECE_PAL.tealDim);
      } else if (f === 4) {
        g.set(19, 26, CRASH_PIECE_PAL.tealGlow);
        g.set(20, 26, CRASH_PIECE_PAL.tealGlow);
        g.set(21, 26, CRASH_PIECE_PAL.tealDim);
      }
      break;
    }
    case 'crash_smashed_gear': {
      // Crack spark sputter + subtle RZR red rotor glint
      if (f === 2 || f === 6) {
        g.set(44, 32, CRASH_PIECE_PAL.scorchDark);
        g.set(45, 32, CRASH_PIECE_PAL.tealDim);
      } else if (f === 4) {
        g.set(44, 32, CRASH_PIECE_PAL.tealGlow);
        g.set(45, 32, CRASH_PIECE_PAL.tealGlow);
        g.set(46, 31, CRASH_PIECE_PAL.tealDim);
      }
      if (f === 3 || f === 7) {
        g.set(21, 41, CRASH_PIECE_PAL.sirenDark);
        g.set(22, 41, CRASH_PIECE_PAL.copperLit);
      }
      break;
    }
    case 'crash_wall_panel': {
      // Buckled cyan trim seam flickers weakly
      if (f === 2 || f === 5) {
        g.rect(15, 29, 9, 1, CRASH_PIECE_PAL.shellDark);
        g.set(38, 30, CRASH_PIECE_PAL.tealDim);
      } else if (f === 4) {
        g.rect(18, 29, 4, 1, CRASH_PIECE_PAL.tealGlow);
        g.rect(37, 30, 3, 1, CRASH_PIECE_PAL.tealGlow);
      }
      break;
    }
    case 'crash_pipes_cables': {
      // Chemical cell bubble rise + intermittent copper cable sparks
      const bubbleY = 38 - (f % 7);
      g.set(40, bubbleY, CRASH_PIECE_PAL.tealGlow);
      if (f === 1 || f === 5) {
        g.set(29, 25, CRASH_PIECE_PAL.voidCore);
        g.set(44, 41, CRASH_PIECE_PAL.tealDim);
      } else if (f === 3 || f === 7) {
        g.set(30, 24, CRASH_PIECE_PAL.tealGlow);
        g.set(53, 48, CRASH_PIECE_PAL.tealGlow);
      }
      break;
    }
    case 'crash_cockpit_fragment': {
      // 4 UFO rim lights chase / sputter sequentially along bevel + glass dome spark
      const studs = [16, 24, 38, 45];
      const activeIdx = f % 4;
      studs.forEach((lx, idx) => {
        const col =
          idx === activeIdx
            ? CRASH_PIECE_PAL.tealGlow
            : idx === (activeIdx + 3) % 4
              ? CRASH_PIECE_PAL.tealDim
              : CRASH_PIECE_PAL.shellDark;
        g.rect(lx, 43, 2, 2, col);
      });
      if (f % 3 === 0) {
        g.set(24, 28, CRASH_PIECE_PAL.tealDim);
        g.set(29, 33, CRASH_PIECE_PAL.voidCore);
      } else if (f === 4) {
        g.set(25, 27, CRASH_PIECE_PAL.tealGlow);
      }
      break;
    }
    case 'crash_scrap_pile': {
      // RZR siren dome subtle dim blink & copper spark crackle
      if (f === 2 || f === 5) {
        g.rect(33, 35, 2, 1, CRASH_PIECE_PAL.copperLit);
      }
      if (f === 3 || f === 7) {
        g.set(34, 41, CRASH_PIECE_PAL.shellDark);
        g.set(35, 41, CRASH_PIECE_PAL.tealDim);
      } else if (f === 4) {
        g.set(36, 40, CRASH_PIECE_PAL.tealGlow);
      }
      break;
    }
    case 'crash_broken_antenna': {
      // Damaged relay beacon light blinks in irregular cadence
      if (f === 2 || f === 3 || f === 6) {
        g.rect(40, 10, 3, 3, CRASH_PIECE_PAL.shellDark);
      } else if (f === 4 || f === 7) {
        g.rect(40, 10, 3, 3, CRASH_PIECE_PAL.tealGlow);
        g.set(41, 11, CRASH_PIECE_PAL.shellRim);
      }
      break;
    }
    case 'crash_crater_rim':
    default: {
      // Hairline ground fissure glow breathes gently
      if (f === 2 || f === 6) {
        g.set(31, 43, CRASH_PIECE_PAL.tealDim);
        g.set(32, 43, CRASH_PIECE_PAL.tealDim);
      } else if (f === 4) {
        g.set(30, 42, CRASH_PIECE_PAL.tealGlow);
        g.set(33, 43, CRASH_PIECE_PAL.tealGlow);
      }
      break;
    }
  }
}

export function drawCrashPieceById(id: string, animFrame = 0): PixelGrid {
  let g: PixelGrid;
  switch (id) {
    case 'crash_hull_plate':
      g = drawBrokenHullPlate25D();
      break;
    case 'crash_smashed_gear':
      g = drawSmashedGear25D();
      break;
    case 'crash_wall_panel':
      g = drawCrumpledWallPanel25D();
      break;
    case 'crash_pipes_cables':
      g = drawPipesAndCables25D();
      break;
    case 'crash_cockpit_fragment':
      g = drawCrashedCockpitFragment25D();
      break;
    case 'crash_scrap_pile':
      g = drawScrapMetalPile25D();
      break;
    case 'crash_broken_antenna':
      g = drawBrokenAntenna25D();
      break;
    case 'crash_crater_rim':
    default:
      g = drawCrackedCraterRim25D();
      break;
  }
  if (animFrame !== 0) {
    applyCrashPieceAmbientFlicker(g, id, animFrame);
  }
  return g;
}

export function drawCrashPieceForBoard(id: string, animFrame = 0): HTMLCanvasElement {
  return drawCrashPieceById(id, animFrame).toCanvas();
}

const RAW_CRASH_PIECES: Array<
  Omit<EnvTileDef, 'index' | 'row' | 'col' | 'sheetX' | 'sheetY' | 'width' | 'height' | 'drawFn'>
> = [
  // Row 1 (01–04)
  {
    id: 'crash_hull_plate',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Unit-Styled Hull, Saw Rotor, Bulkhead & Tesla Conduits',
    name: '01 · 2.5D E-403 Petal-Shell Hull Plate',
    shortLabel: 'Broken Hull Plate',
    ashRatio: 0,
    accentHex: '#4F8FA3',
    description:
      '2.5D curved slate-teal armor plate styled after E-403 with petal hinge seams, T-visor notch, vertical depth edge, and outline-free #1F3A40 ground skirt.',
  },
  {
    id: 'crash_smashed_gear',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Unit-Styled Hull, Saw Rotor, Bulkhead & Tesla Conduits',
    name: '02 · 2.5D RZR Saw-Rotor Gear (Half Sunk)',
    shortLabel: 'Smashed Gear',
    ashRatio: 0,
    accentHex: '#64748B',
    description:
      '3/4 foreshortened extruded RZR sawblade rotor half sunk into #1F3A40 earth with serrated steel teeth, dormant red inner ring, and tiny teal crack.',
  },
  {
    id: 'crash_wall_panel',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Unit-Styled Hull, Saw Rotor, Bulkhead & Tesla Conduits',
    name: '03 · 2.5D Strider Chevron Wall Panel',
    shortLabel: 'Crumpled Panel',
    ashRatio: 0,
    accentHex: '#4F8FA3',
    description:
      '2.5D buckled Strider-inspired slate-teal bulkhead with bent top bevel, dorsal louver vents, cyan trim seam, and seamless ground skirt.',
  },
  {
    id: 'crash_pipes_cables',
    group: 'plain',
    groupLabel: 'Row 1 · 2.5D Unit-Styled Hull, Saw Rotor, Bulkhead & Tesla Conduits',
    name: '04 · 2.5D Tesla Coils, Glass Cell & Cables',
    shortLabel: 'Pipes & Cables',
    ashRatio: 0,
    accentHex: '#2EE6D0',
    description:
      'Z4P copper-wound manifold coils, cracked teal chemical conduit, sheared steel bore, copper wires, and tiny calm teal-cyan (#2EE6D0) sparks.',
  },
  // Row 2 (05–08)
  {
    id: 'crash_cockpit_fragment',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D UFO Cockpit, Robot Scraps, Tesla Relay & Crater Rim',
    name: '05 · 2.5D Crashed UFO Saucer Cockpit',
    shortLabel: 'Cockpit Fragment',
    ashRatio: 0,
    accentHex: '#234C5D',
    description:
      '2.5D Machines UFO saucer fragment with rim lights, dark shattered glass-dome cockpit cavity (#16142A), and outline-free ground skirt.',
  },
  {
    id: 'crash_scrap_pile',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D UFO Cockpit, Robot Scraps, Tesla Relay & Crater Rim',
    name: '06 · 2.5D Robot Scraps Pile',
    shortLabel: 'Robot Scraps',
    ashRatio: 0,
    accentHex: '#64748B',
    description:
      'Scattered heap of E-403 armor petals, snapped Strider spider-blade leg, RZR siren cap, and Z4P copper coil shards blending into #1F3A40 ground.',
  },
  {
    id: 'crash_broken_antenna',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D UFO Cockpit, Robot Scraps, Tesla Relay & Crater Rim',
    name: '07 · 2.5D Broken Tesla Relay Antenna',
    shortLabel: 'Broken Antenna',
    ashRatio: 0,
    accentHex: '#2EE6D0',
    description:
      '2.5D stepped slate-teal plinth with Z4P copper-wound induction collar, snapped spire, dangling wire, and tiny teal-cyan beacon (#2EE6D0).',
  },
  {
    id: 'crash_crater_rim',
    group: 'edge',
    groupLabel: 'Row 2 · 2.5D UFO Cockpit, Robot Scraps, Tesla Relay & Crater Rim',
    name: '08 · 2.5D Cracked Crater Rim Piece',
    shortLabel: 'Crater Rim',
    ashRatio: 0,
    accentHex: '#1F3A40',
    description:
      '2.5D crater ridge with beveled berm, scorched slope, protruding Strider steel spur, and hairline teal energy crack.',
  },
];

export const ENV_CRASH_PIECES: EnvTileDef[] = RAW_CRASH_PIECES.map((item, idx) => {
  const col = idx % CRASH_PIECE_COLS;
  const row = Math.floor(idx / CRASH_PIECE_COLS);
  const sheetX = ENV_SHEET_MARGIN + col * (CRASH_PIECE_SIZE + ENV_SHEET_GAP);
  const sheetY = ENV_SHEET_MARGIN + row * (CRASH_PIECE_SIZE + ENV_SHEET_GAP);

  return {
    ...item,
    index: idx + 1,
    row,
    col,
    sheetX,
    sheetY,
    width: CRASH_PIECE_SIZE,
    height: CRASH_PIECE_SIZE,
    drawFn: () => drawCrashPieceById(item.id).toCanvas(),
  };
});

export function buildCrashPiecesSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(CRASH_PIECE_SHEET_W, CRASH_PIECE_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(CRASH_PIECE_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const piece of ENV_CRASH_PIECES) {
    const pg = drawCrashPieceById(piece.id);
    for (let y = 0; y < CRASH_PIECE_SIZE; y++) {
      for (let x = 0; x < CRASH_PIECE_SIZE; x++) {
        const i = (y * CRASH_PIECE_SIZE + x) * 4;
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

export function makeCrashPiecesSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildCrashPiecesSheetGrid(bgMode).toCanvas();
}

export function buildCrashPiecesMetadata() {
  return {
    pack: 'MAGIC & MACHINES — 2.5D Machine-Styled Environment Pieces (Robot Crash Site · 4×2)',
    version: '3.0.0',
    theme: '2.5D Outline-Free Machine-Unit-Inspired Crash Site Wreckage (Right Board Edge)',
    style: {
      projection: '2.5D 3/4 top-down matching castle keep & Machines units, light from top-left',
      outlines: 'none — integrated directly into #1F3A40 crash terrain via contact AO shadows',
      chassisHex: ['#16313E', '#234C5D', '#32677C', '#4F8FA3', '#73B7C4'],
      steelAndCopperHex: ['#64748B', '#94A3B8', '#92400E', '#D97706'],
      groundContactHex: '#1F3A40',
      tealAccentHex: ['#14B8A6', '#2EE6D0'],
      units: 'none',
      text: 'none',
      maxColors: 16,
      paletteCount: CRASH_PIECE_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: CRASH_PIECE_SHEET_W,
      height: CRASH_PIECE_SHEET_H,
      layout: `${CRASH_PIECE_COLS}x${CRASH_PIECE_ROWS}`,
      cellSize: { width: CRASH_PIECE_SIZE, height: CRASH_PIECE_SIZE },
      margin: ENV_SHEET_MARGIN,
      gap: ENV_SHEET_GAP,
      backgroundHex: '#000000',
    },
    pieces: ENV_CRASH_PIECES.map((p) => ({
      index: p.index,
      id: p.id,
      name: p.name,
      group: p.group,
      row: p.row,
      col: p.col,
      x: p.sheetX,
      y: p.sheetY,
      width: p.width,
      height: p.height,
      accentHex: p.accentHex,
    })),
  };
}
