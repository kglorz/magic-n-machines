/**
 * Procedural Pixel Art Sprite Sheet Engine: Monumental Half-Broken Time Portal (Dormant Loop · 8×1)
 *
 * Inspired directly by the monumental shattered Time Portal reference artwork while preserving
 * the exact West-facing 2.5D board orientation, Machines faction palette, and Dormant Loop spec:
 * - 8 equal 128×128 square cells in a single horizontal row (1024×128 native, left to right)
 * - Towering asymmetric broken double-arch monolith half sunken into #1F3A40 crash terrain:
 *   * Shorter left broken crescent arch with radial stepped ribs & recessed crack channel
 *   * Taller looming right arch overhanging at the top breach with jagged inward broken teeth & sheared conduits
 *   * Secondary tilted broken outer crescent ring on the lower-left flank + diagonal east conduit spire
 *   * Stepped Machines anchor buttresses with copper induction coils & West-facing threshold ramp toward hexes
 * - NO outer sticker outlines — integrates directly into #1F3A40 crash earth via contact AO shadows
 * - DORMANT LOOP: Interior is switched off (dead dark navy-gray #16142A, ZERO swirl). Completely still except:
 *   1) Faint teal spark crawls along the carved left arch crack cleanly from Frame 1 to Frame 8
 *   2) Tiny blink of teal light pulses at the jagged top broken edge ONLY on Frame 5 (index 4)
 * - Seamless loop. Only the portal. No units, no text.
 */

import { EnvPaletteSwatch, EnvSheetBgMode, EnvTileDef } from './environmentTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const PORTAL_FRAME_SIZE = 128;
export const PORTAL_FRAMES = 8;
export const PORTAL_COLS = 8;
export const PORTAL_ROWS = 1;
export const PORTAL_SHEET_W = PORTAL_FRAME_SIZE * PORTAL_COLS; // 1024px (8 equal 128×128 cells)
export const PORTAL_SHEET_H = PORTAL_FRAME_SIZE; // 128px

// Exact 14-color Machines-inspired calm Time Portal palette (+ #000000 background = 15 <= 16)
export const PORTAL_PAL = {
  deadNavy: hex('#16142A'),    // 1. Dead inner portal void (dark navy-gray, NO swirl)
  deadSlate: hex('#1C2536'),   // 2. Deep recessed inner gateway tunnel wall (switched off)
  scorchDark: hex('#16272C'),  // 3. Soft ground contact AO shadow, scorch & dormant crack grooves
  tealGround: hex('#1F3A40'),  // 4. Flat dark teal ground skirt blending seamlessly into terrain
  tealMoss: hex('#264A4B'),    // 5. Dark teal moss creeping over sunken stones & base mounds
  shellDark: hex('#16313E'),   // 6. Machines deep slate-teal underside & extruded back wall
  shellMid: hex('#234C5D'),    // 7. Machines primary slate-teal gateway stone-metal body
  shellLit: hex('#32677C'),    // 8. Machines 2.5D lit face & radial armor collar ribs
  shellHi: hex('#4F8FA3'),     // 9. Top-left 2.5D bevel plane & chamfered rim
  shellRim: hex('#73B7C4'),    // 10. Crisp 2.5D upper ridge catchlight & sheared teeth highlight
  sawSteel: hex('#64748B'),    // 11. Exposed steel rebar, jagged inward teeth & spire core
  copperMid: hex('#92400E'),   // 12. Shaded copper induction coil sleeve
  copperLit: hex('#D97706'),   // 13. Amber-copper coil bands & snapped conduits at breach
  tealSparkDim: hex('#14B8A6'),// 14a. Faint trailing teal spark glow along crack
  tealSpark: hex('#2EE6D0'),   // 14b. Crawling crack spark & Frame 5 broken-edge blink
  tealBright: hex('#5EEAD4'),  // Vortex outer plasma ribbon
  whiteCyan: hex('#E2FFFC'),   // Blazing white-cyan vortex core & ignition flash
  smokeDark: hex('#334155'),   // Deactivation / misfire rising ash-smoke shade
  smokeMid: hex('#64748B'),    // Deactivation / misfire rising smoke wisp
  himDark: hex('#9E1324'),     // H.I.M. crimson eye deep rim
  himMid: hex('#D81E32'),      // H.I.M. crimson outer iris
  himRed: hex('#FF2A3A'),      // H.I.M. glowing crimson eye core
  himGlow: hex('#FF6E7A'),     // H.I.M. inner pupil flare
  himPupil: hex('#FFD6DC'),    // H.I.M. vertical slit pupil
  himSpec: hex('#FFF2F5'),     // H.I.M. specular gleam
  sheetBlack: hex('#000000'),  // 15. Pure black background between frames ONLY
} as const;

export type PortalAnimMode =
  | 'dormant'
  | 'misfire'
  | 'him_eyes'
  | 'activating'
  | 'active'
  | 'deactivating';

export const PORTAL_PALETTE_SWATCHES: EnvPaletteSwatch[] = [
  { name: 'Dead Portal Void', hex: '#16142A', role: 'Switched-off dead dark navy-gray interior (zero swirl)' },
  { name: 'Dead Arch Barrel', hex: '#1C2536', role: 'Recessed inner gateway tunnel wall (dead)' },
  { name: 'Scorch Contact AO', hex: '#16272C', role: 'Soft ground AO shadow & dormant energy channels' },
  { name: 'Dark Teal Ground', hex: '#1F3A40', role: 'Embedded base blending into crash floor (no outline)' },
  { name: 'Dark Teal Moss', hex: '#264A4B', role: 'Ancient moss patches along sunken plinths' },
  { name: 'Chassis Deep', hex: '#16313E', role: '2.5D extruded side depth & deep masonry seams' },
  { name: 'Chassis Mid', hex: '#234C5D', role: 'Primary Machines slate-teal stone-metal arch body' },
  { name: 'Chassis Lit', hex: '#32677C', role: 'West-facing lit arch face & stepped buttresses' },
  { name: 'Chassis Highlight', hex: '#4F8FA3', role: 'Top-left 2.5D horizontal bevel & collar' },
  { name: 'Chassis Specular Rim', hex: '#73B7C4', role: 'Crisp upper gateway rim catchlight & teeth' },
  { name: 'Sheared Steel', hex: '#64748B', role: 'Jagged inward broken teeth & turret spire' },
  { name: 'Copper Coil Shade', hex: '#92400E', role: 'Copper induction coil shadow' },
  { name: 'Copper Coil Band', hex: '#D97706', role: 'Induction coils & snapped conduits at crown break' },
  { name: 'Faint Spark Dim', hex: '#14B8A6', role: 'Soft trailing pixel behind crack spark' },
  { name: 'Teal Spark Glow', hex: '#2EE6D0', role: 'Crawling crack spark & Frame 5 broken-edge blink' },
];

// Continuous crack pixel path crawling up the left broken arch's recessed seam from Frame 1 to Frame 8
const CRACK_CRAWL_PATH: Array<[number, number]> = [
  [33, 83],
  [32, 78],
  [31, 73],
  [30, 67],
  [30, 61],
  [31, 55],
  [32, 50],
  [34, 44],
  [36, 39],
  [38, 35],
  [40, 31],
  [43, 28],
  [45, 26],
  [47, 24],
  [49, 23],
  [51, 22],
];

// Secondary subtle hairline fracture on towering right arch
const RIGHT_CRACK_PIXELS: Array<[number, number]> = [
  [79, 80],
  [81, 75],
  [82, 70],
  [82, 65],
];

/**
 * Evaluates foreshortened 3/4 West-Facing ellipse coordinates.
 * Turns the monumental circular gateway directly LEFT (West) toward the hex board.
 */
function westFacingRingPolar(
  x: number,
  y: number,
  cx: number,
  cy: number,
  xSquash = 0.62
): { r: number; ang: number; dx: number; dy: number } {
  const rawDx = x - cx;
  const rawDy = y - cy;
  const dx = rawDx / xSquash;
  const dy = rawDy + rawDx * 0.08;
  return {
    r: Math.hypot(dx, dy),
    ang: Math.atan2(dy, dx),
    dx,
    dy,
  };
}

function fillRoundedEllipseRim(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: ColorRGBA
): void {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(g.w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(g.h - 1, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        g.set(x, y, col);
      }
    }
  }
}

function buildImposingPortalBase25D(): PixelGrid {
  const g = new PixelGrid(PORTAL_FRAME_SIZE, PORTAL_FRAME_SIZE);

  const frontCx = 55;
  const frontCy = 62;
  const backCx = 71;
  const backCy = 60;
  const baseCx = 57;
  const baseCy = 94;

  // 0. Organic crash-earth berm & ground-merged footing (no oval/circle ring outline around the base)
  for (let y = 74; y <= 112; y++) {
    for (let x = 12; x <= 104; x++) {
      const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      const nx = (x - (baseCx - 1)) / 42;
      const ny = (y - (baseCy + 2)) / 15.0;
      const d = nx * nx + ny * ny;
      const wobble = ((h % 11) - 5) * 0.045;
      if (d + wobble > 1.0) continue;
      if (d > 0.7) {
        if ((h & 3) === 0 || (h % 5) === 0) continue; // feathered ground transition into #1F3A40
        g.set(x, y, h % 3 === 0 ? PORTAL_PAL.tealGround : PORTAL_PAL.tealMoss);
      } else {
        let earthCol: ColorRGBA = PORTAL_PAL.tealMoss;
        if (h % 9 === 0) earthCol = PORTAL_PAL.tealGround;
        else if (h % 19 === 0) earthCol = PORTAL_PAL.shellDark;
        g.set(x, y, earthCol);
      }
    }
  }

  // Sunken stone-metal arch anchor footings & inner floor (replaces sharp concentric ring outline)
  for (let y = 80; y <= 104; y++) {
    for (let x = 22; x <= 93; x++) {
      const h = ((x * 2654435761) ^ (y * 2246822519)) >>> 0;
      const nx = (x - baseCx) / 34.5;
      const ny = (y - (baseCy - 2)) / 10.5;
      const d = nx * nx + ny * ny;
      const edgeNoise = ((h % 7) - 3) * 0.038;
      if (d + edgeNoise > 0.96) continue;
      if (d > 0.72) {
        // Sunken stone edge fades unevenly into moss/earth instead of a crisp oval ring border
        if ((h & 1) === 0) g.set(x, y, PORTAL_PAL.shellMid);
        else g.set(x, y, PORTAL_PAL.tealMoss);
      } else {
        let col: ColorRGBA = PORTAL_PAL.shellMid;
        if (ny < -0.1 && nx < 0.25) col = PORTAL_PAL.shellLit;
        if ((x + y) % 11 === 0 && d < 0.65) col = PORTAL_PAL.shellDark;
        g.set(x, y, col);
      }
    }
  }

  // West-facing weathered stepping flagstones leading West toward col 8 hexes (no circular ring rim)
  for (const [sx, sy, sw, sh, lit] of [
    [15, 88, 7, 4, true],
    [22, 85, 9, 5, true],
    [20, 92, 10, 4, false],
    [30, 83, 12, 6, true],
    [29, 90, 12, 5, false],
    [39, 86, 13, 6, true],
    [13, 94, 5, 2, false],
    [22, 97, 6, 2, true],
  ] as const) {
    g.rect(sx, sy, sw, sh, lit ? PORTAL_PAL.shellLit : PORTAL_PAL.shellMid);
    g.rect(sx, sy, Math.max(1, sw - 2), 1, PORTAL_PAL.shellHi);
    g.rect(sx + 1, sy + sh - 1, Math.max(1, sw - 1), 1, PORTAL_PAL.shellDark);
  }

  // 1. Dead dark navy-gray portal interior (#16142A, ZERO swirl) kept recessed inside the open doorway sill
  for (let y = 16; y <= 96; y++) {
    for (let x = 22; x <= 102; x++) {
      const f = westFacingRingPolar(x, y, frontCx, frontCy);
      const b = westFacingRingPolar(x, y, backCx, backCy);
      // Open top crown breach between the two split arches
      const inCrownBreach = f.ang > -1.72 && f.ang < -1.18 && y < 44;
      if (inCrownBreach) continue;

      // Upper arch interior + open lower-west doorway sill (stops cleanly at the stone threshold lip)
      const inUpperPortal = f.r < 35.5 && b.r < 41.0;
      const mouthNx = (x - 53) / 16;
      const mouthNy = (y - 86) / 8.5;
      const inOpenMouthSill = mouthNx * mouthNx + mouthNy * mouthNy <= 1.0 && x >= 38 && x <= 69;

      if (inUpperPortal || inOpenMouthSill) {
        const isInnerWall =
          (b.r > 29.5 && !inOpenMouthSill) ||
          f.dx > 10 ||
          (inOpenMouthSill && mouthNx * mouthNx + mouthNy * mouthNy > 0.72 && x < 45);
        g.set(x, y, isInnerWall ? PORTAL_PAL.deadSlate : PORTAL_PAL.deadNavy);
      }
    }
  }

  // 2. Tilted Secondary Broken Outer Crescent Arch on Upper/Mid-Left Flank
  for (let y = 52; y <= 94; y++) {
    for (let x = 11; x <= 42; x++) {
      const p = westFacingRingPolar(x, y, 41, 78, 0.72);
      if (p.ang < -3.02 || p.ang > -1.85) continue;
      const rib = Math.cos(p.ang * 10) > 0.65 ? 2.0 : 0;
      if (p.r >= 20 && p.r <= 30 + rib) {
        let col: ColorRGBA = PORTAL_PAL.shellMid;
        if (p.r > 27) col = PORTAL_PAL.shellHi;
        else if (p.r < 23) col = PORTAL_PAL.shellDark;
        if (Math.abs(Math.sin(p.ang * 8)) < 0.08) col = PORTAL_PAL.scorchDark;
        g.set(x, y, col);
      }
    }
  }

  // 3. Diagonal Conduit Turret-Spire jutting up-right on the East Flank
  for (let i = 0; i <= 34; i++) {
    const sx = Math.round(89 + i * 0.42);
    const sy = Math.round(82 - i * 1.15);
    const halfW = i > 28 ? 4 : i > 24 ? 6 : 5;
    g.rect(sx - halfW, sy, halfW * 2, 3, PORTAL_PAL.shellMid);
    g.rect(sx - halfW, sy, halfW, 2, PORTAL_PAL.shellHi);
    g.rect(sx + halfW - 2, sy, 2, 3, PORTAL_PAL.shellDark);
    if (i % 9 === 0) {
      g.rect(sx - halfW - 1, sy, halfW * 2 + 2, 2, PORTAL_PAL.shellLit);
    }
  }
  g.rect(101, 40, 7, 3, PORTAL_PAL.shellRim);
  g.rect(102, 43, 5, 2, PORTAL_PAL.copperLit);

  // 4. MONUMENTAL 2.5D SPLIT DOUBLE-ARCH GATEWAY (curved smoothly into rounded base, West mouth open!)
  for (let pass = 0; pass < 2; pass++) {
    const isFront = pass === 1;
    const ox = isFront ? frontCx : backCx;
    const oy = isFront ? frontCy : backCy;

    for (let y = 6; y <= 106; y++) {
      for (let x = 18; x <= 112; x++) {
        const { r, ang, dx, dy } = westFacingRingPolar(x, y, ox, oy);

        // Clip bottom seamlessly along the rounded elliptical base curve instead of a flat line
        const baseClip = ((x - baseCx) / 41) ** 2 + ((y - baseCy) / 14.5) ** 2;
        if (y > baseCy && baseClip > 1.0) continue;

        // Left arch terminates cleanly at ang = 2.52 (NW/West shoulder) so the West mouth opens wide!
        // Right arch wraps around the East & South-East horseshoe curve up to ang = 1.48!
        const isLeftArch = ang <= -1.68 || ang > 2.52;
        const isRightArch = ang >= -1.24 && ang <= 1.48;
        if (!isLeftArch && !isRightArch) continue;

        const baseInner = isRightArch ? 34.0 : 33.0;
        const collarRib = Math.cos(ang * 9) > 0.68 ? 4.0 : 0;
        const baseOuter = (isRightArch ? 52.0 : 47.0) + collarRib;

        // Jagged fractured top tips around the crown breach
        const breakJitter = ((x * 7 + y * 5) % 5) * 0.03;
        if (isLeftArch && ang > -1.72 + breakJitter && ang < -1.58) continue;
        if (isRightArch && ang < -1.20 - breakJitter && ang > -1.32) continue;

        if (r >= baseInner && r <= baseOuter) {
          if (!isFront) {
            let col: ColorRGBA = PORTAL_PAL.shellDark;
            if (dy < -22 && r > baseOuter - 5) col = PORTAL_PAL.shellMid;
            else if (r < baseInner + 5.5 && dx > -6) col = PORTAL_PAL.shellMid; // West-visible inner barrel
            g.set(x, y, col);
            continue;
          }

          let col: ColorRGBA = PORTAL_PAL.shellLit;
          if (r > baseOuter - 3.5 && dx < 10 && dy < 12) {
            col = PORTAL_PAL.shellRim;
          } else if (dy < -14 && dx < 16) {
            col = PORTAL_PAL.shellHi;
          } else if (dx > 18 || dy > 16) {
            col = PORTAL_PAL.shellMid;
          } else if (r < baseInner + 3.0) {
            col = PORTAL_PAL.shellHi;
          }

          // Stepped masonry block joint seams
          if (Math.abs(Math.sin(ang * 7)) < 0.068) {
            col = PORTAL_PAL.shellDark;
          }
          // Recessed dormant circumferential energy conduit channel (switched off!)
          if (r > baseInner + 6.5 && r < baseInner + 8.3) {
            col = PORTAL_PAL.scorchDark;
          }
          // Radial dormant branch grooves at block ribs
          if (Math.abs(Math.sin(ang * 7 - 0.35)) < 0.035 && r > baseInner + 3 && r < baseOuter - 3) {
            col = PORTAL_PAL.scorchDark;
          }

          g.set(x, y, col);
        }
      }
    }
  }

  // 5. Jagged Broken Teeth, Exposed Steel & Snapped Conduits at Top Crown Breach
  // Left arch fractured crown cap
  g.rect(45, 19, 8, 7, PORTAL_PAL.shellHi);
  g.rect(47, 18, 5, 3, PORTAL_PAL.shellRim);
  g.rect(51, 22, 5, 4, PORTAL_PAL.shellDark);
  g.rect(54, 23, 3, 2, PORTAL_PAL.sawSteel);
  g.set(56, 23, PORTAL_PAL.copperLit);

  // Towering right arch overhanging crown + jagged inward-pointing teeth
  g.rect(63, 10, 10, 12, PORTAL_PAL.shellHi);
  g.rect(63, 10, 6, 4, PORTAL_PAL.shellRim);
  g.rect(61, 17, 5, 6, PORTAL_PAL.shellDark);
  for (const [tx, ty, tw, th] of [
    [59, 16, 4, 3],
    [58, 22, 5, 3],
    [60, 28, 4, 3],
  ]) {
    g.rect(tx, ty, tw, th, PORTAL_PAL.sawSteel);
    g.rect(tx, ty, tw - 1, 1, PORTAL_PAL.shellRim);
  }
  g.rect(63, 18, 3, 2, PORTAL_PAL.copperMid);
  g.set(62, 19, PORTAL_PAL.copperLit);
  g.set(61, 19, PORTAL_PAL.copperLit);

  // 6. Rounded Curved Anchor Pods with Copper Coils (tucked on outer flanks — zero mouth obstruction!)
  // NW curved shoulder pod (x = 22..35, y = 74..89)
  fillRoundedEllipseRim(g, 29, 82, 7.5, 6.5, PORTAL_PAL.shellDark);
  fillRoundedEllipseRim(g, 28, 81, 6.5, 5.5, PORTAL_PAL.shellLit);
  fillRoundedEllipseRim(g, 27, 79, 4.5, 2.5, PORTAL_PAL.shellHi);
  g.rect(25, 81, 6, 3, PORTAL_PAL.copperMid);
  g.rect(25, 81, 6, 1, PORTAL_PAL.copperLit);

  // SE curved flank pod (x = 76..97, y = 76..96)
  fillRoundedEllipseRim(g, 87, 86, 10.5, 8.5, PORTAL_PAL.shellDark);
  fillRoundedEllipseRim(g, 86, 85, 9.5, 7.5, PORTAL_PAL.shellMid);
  fillRoundedEllipseRim(g, 84, 82, 6.5, 3.0, PORTAL_PAL.shellHi);
  g.rect(81, 85, 9, 4, PORTAL_PAL.copperMid);
  g.rect(81, 85, 9, 2, PORTAL_PAL.copperLit);

  // 7. Curved Teal Moss Tufts & Ground-Connected Stone Chips (zero boxy rectangles!)
  fillRoundedEllipseRim(g, 24, 97, 6, 2.5, PORTAL_PAL.tealMoss);
  fillRoundedEllipseRim(g, 44, 104, 7, 2.5, PORTAL_PAL.tealMoss);
  fillRoundedEllipseRim(g, 71, 103, 8, 2.5, PORTAL_PAL.tealMoss);
  fillRoundedEllipseRim(g, 89, 96, 6.5, 3, PORTAL_PAL.tealMoss);
  g.rect(65, 11, 5, 2, PORTAL_PAL.tealMoss);
  g.rect(47, 19, 4, 2, PORTAL_PAL.tealMoss);

  // Embedded small pebbles, irregular moss tufts & broken slate chips anchoring arch base (no circular outline)
  for (const [px, py, pw] of [
    [29, 102, 3],
    [54, 103, 4],
    [80, 100, 3],
    [93, 91, 3],
  ]) {
    g.rect(px, py, pw, 2, PORTAL_PAL.shellLit);
    g.rect(px, py, Math.max(1, pw - 1), 1, PORTAL_PAL.shellHi);
  }

  // 9. Carve dark hairline fracture crack along left arch for crawling spark
  for (const [cxp, cyp] of CRACK_CRAWL_PATH) {
    g.set(cxp, cyp, PORTAL_PAL.scorchDark);
  }
  for (const [cxp, cyp] of RIGHT_CRACK_PIXELS) {
    g.set(cxp, cyp, PORTAL_PAL.scorchDark);
  }

  return g;
}

let cachedPortalBase: PixelGrid | null = null;
function getStaticPortalBase(): PixelGrid {
  if (!cachedPortalBase) {
    cachedPortalBase = buildImposingPortalBase25D();
  }
  return cachedPortalBase;
}

/**
 * Draws a single frame (0..7) of the Dormant Loop Half-Broken Time Portal.
 * - Identical static 128×128 2.5D monument across all 8 frames (no outer outline)
 * - Faint teal spark crawls up the left arch crack from Frame 1 (idx 0) to Frame 8 (idx 7)
 * - Tiny blink of teal light at the jagged crown broken edge ONLY on Frame 5 (idx 4)
 */
export function drawTimePortalFrameGrid(frameIdx: number): PixelGrid {
  const f = ((frameIdx % PORTAL_FRAMES) + PORTAL_FRAMES) % PORTAL_FRAMES;
  const base = getStaticPortalBase();
  const g = new PixelGrid(PORTAL_FRAME_SIZE, PORTAL_FRAME_SIZE);
  g.data.set(base.data);

  // 1. Faint teal spark crawling along crack path from Frame 1 to Frame 8
  const sparkHeadIdx = f * 2 + 1;
  const sparkTailIdx = sparkHeadIdx - 1;
  const tailPt = CRACK_CRAWL_PATH[sparkTailIdx];
  const headPt = CRACK_CRAWL_PATH[sparkHeadIdx];
  if (tailPt) g.set(tailPt[0], tailPt[1], PORTAL_PAL.tealSparkDim);
  if (headPt) g.set(headPt[0], headPt[1], PORTAL_PAL.tealSpark);

  // Synchronized subtle right arch hairline pulse
  const rightIdx = Math.floor(f / 2) % RIGHT_CRACK_PIXELS.length;
  const rPt = RIGHT_CRACK_PIXELS[rightIdx];
  g.set(rPt[0], rPt[1], f % 2 === 0 ? PORTAL_PAL.tealSparkDim : PORTAL_PAL.tealSpark);

  // 2. Tiny blink of teal light at the jagged upper broken edge strictly on Frame 5 (f === 4)
  if (f === 4) {
    g.set(60, 19, PORTAL_PAL.tealSparkDim);
    g.set(61, 19, PORTAL_PAL.tealSpark);
    g.set(61, 18, PORTAL_PAL.tealSparkDim);
    g.set(62, 19, PORTAL_PAL.tealSparkDim);
  }

  return g;
}

export function drawTimePortalFrameCanvas(frameIdx: number): HTMLCanvasElement {
  return drawTimePortalFrameGrid(frameIdx).toCanvas();
}

function rgbaEq(
  data: Uint8ClampedArray,
  idx: number,
  col: readonly [number, number, number, number]
): boolean {
  return (
    data[idx] === col[0] &&
    data[idx + 1] === col[1] &&
    data[idx + 2] === col[2] &&
    data[idx + 3] === col[3]
  );
}

/** Builds base monument with optional horizontal/vertical shake on the upper broken ring (y < 90) */
function clonePortalBaseWithShake(shakeX: number, shakeY: number): {
  grid: PixelGrid;
  voidMask: Uint8Array;
  apertureMask: Uint8Array;
} {
  const base = getStaticPortalBase();
  const g = new PixelGrid(PORTAL_FRAME_SIZE, PORTAL_FRAME_SIZE);
  const voidMask = new Uint8Array(PORTAL_FRAME_SIZE * PORTAL_FRAME_SIZE);
  const apertureMask = new Uint8Array(PORTAL_FRAME_SIZE * PORTAL_FRAME_SIZE);

  for (let y = 0; y < PORTAL_FRAME_SIZE; y++) {
    for (let x = 0; x < PORTAL_FRAME_SIZE; x++) {
      const si = (y * PORTAL_FRAME_SIZE + x) * 4;
      if (base.data[si + 3] === 0) continue;
      const dx = y < 90 ? x + shakeX : x;
      const dy = y < 90 ? y + shakeY : y;
      if (dx < 0 || dx >= PORTAL_FRAME_SIZE || dy < 0 || dy >= PORTAL_FRAME_SIZE) continue;
      g.set(dx, dy, [base.data[si], base.data[si + 1], base.data[si + 2], base.data[si + 3]]);

      const isVoid =
        rgbaEq(base.data, si, PORTAL_PAL.deadNavy) || rgbaEq(base.data, si, PORTAL_PAL.deadSlate);
      if (isVoid) {
        voidMask[dy * PORTAL_FRAME_SIZE + dx] = 1;
        apertureMask[dy * PORTAL_FRAME_SIZE + dx] = 1;
        continue;
      }

      // Full circular doorway interior bounded only by the front arch ring & crown teeth (prevents left-side slice cutoff)
      const f = westFacingRingPolar(x, y, 55, 62);
      const inCrownBreach = f.ang > -1.72 && f.ang < -1.18 && y < 44;
      const inCrownTeeth = x >= 57 && x <= 66 && y <= 31;
      if (f.r < 33.4 && y <= 86 && !inCrownBreach && !inCrownTeeth) {
        apertureMask[dy * PORTAL_FRAME_SIZE + dx] = 1;
      }
    }
  }
  return { grid: g, voidMask, apertureMask };
}

/** Lights up the ring's carved cracks, conduit groove, or traveling ring sparks */
function applyRingEnergy(
  g: PixelGrid,
  opts: {
    cracksGlow?: 'dim' | 'bright' | 'hot';
    fullConduit?: 'dim' | 'bright';
    sparkAngle?: number | null;
    sparkCount?: number;
    crownGlow?: boolean;
    shakeX?: number;
    shakeY?: number;
  }
): void {
  const sx = opts.shakeX ?? 0;
  const sy = opts.shakeY ?? 0;
  const frontCx = 55 + sx;
  const frontCy = 62 + sy;

  if (opts.cracksGlow) {
    const col =
      opts.cracksGlow === 'hot'
        ? PORTAL_PAL.whiteCyan
        : opts.cracksGlow === 'bright'
          ? PORTAL_PAL.tealSpark
          : PORTAL_PAL.tealSparkDim;
    for (const [cx, cy] of CRACK_CRAWL_PATH) {
      g.set(cx + sx, cy + sy, col);
      if (opts.cracksGlow !== 'dim') g.set(cx + sx + 1, cy + sy, PORTAL_PAL.tealSparkDim);
    }
    for (const [cx, cy] of RIGHT_CRACK_PIXELS) {
      g.set(cx + sx, cy + sy, col);
    }
  }

  if (opts.crownGlow) {
    for (const [gx, gy] of [
      [56, 23],
      [60, 19],
      [61, 19],
      [62, 19],
      [58, 22],
      [60, 28],
    ]) {
      g.set(gx + sx, gy + sy, PORTAL_PAL.tealSpark);
    }
    g.set(61 + sx, 19 + sy, PORTAL_PAL.whiteCyan);
  }

  if (opts.fullConduit || opts.sparkAngle !== undefined) {
    const base = getStaticPortalBase();
    for (let y = 10; y <= 92; y++) {
      for (let x = 18; x <= 108; x++) {
        const si = (y * PORTAL_FRAME_SIZE + x) * 4;
        if (!rgbaEq(base.data, si, PORTAL_PAL.scorchDark)) continue;
        const p = westFacingRingPolar(x, y, 55, 62);
        if (p.r < 36 || p.r > 55) continue;

        if (opts.fullConduit) {
          g.set(
            x + sx,
            y + sy,
            opts.fullConduit === 'bright' ? PORTAL_PAL.tealSpark : PORTAL_PAL.tealSparkDim
          );
        }

        if (opts.sparkAngle !== undefined && opts.sparkAngle !== null) {
          const count = opts.sparkCount ?? 3;
          for (let k = 0; k < count; k++) {
            const targetAng = opts.sparkAngle + (k * Math.PI * 2) / count;
            const dAng = Math.abs(Math.atan2(Math.sin(p.ang - targetAng), Math.cos(p.ang - targetAng)));
            if (dAng < 0.24) {
              g.set(x + sx, y + sy, dAng < 0.09 ? PORTAL_PAL.whiteCyan : PORTAL_PAL.tealSpark);
            }
          }
        }
      }
    }

    // Also add bright pinpoint sparks racing around the ring perimeter
    if (opts.sparkAngle !== undefined && opts.sparkAngle !== null) {
      const count = opts.sparkCount ?? 4;
      for (let k = 0; k < count; k++) {
        const a = opts.sparkAngle + (k * Math.PI * 2) / count;
        const rMid = 40;
        const px = Math.round(frontCx + Math.cos(a) * rMid * 0.62);
        const py = Math.round(frontCy + Math.sin(a) * rMid - Math.cos(a) * rMid * 0.05);
        g.rect(px - 1, py - 1, 2, 2, PORTAL_PAL.tealSpark);
        g.set(px, py, PORTAL_PAL.whiteCyan);
      }
    }
  }
}

/**
 * Paints full swirling foreshortened teal vortex across the complete doorway `apertureMask`
 * (never sliced at the back inner wall) while sitting above the darker lower inner threshold.
 */
function renderPortalSwirlVortex(
  g: PixelGrid,
  apertureMask: Uint8Array,
  voidMask: Uint8Array,
  opts: {
    cx: number;
    cy: number;
    radiusRatio: number; // 0..1
    spinAngle: number;
    coreBrightness: number; // 0..1
    flickerSeed?: number; // optional asymmetric blackout phase
    flashAmount?: number; // 0..1 bright white-cyan burst
    innerRimGlow?: boolean;
  }
): void {
  const maxR = Math.max(2, 35.0 * opts.radiusRatio);
  const coreR = Math.max(1.5, maxR * 0.29 * (0.6 + opts.coreBrightness * 0.72));

  for (let y = 18; y <= 94; y++) {
    for (let x = 24; x <= 98; x++) {
      const idx = y * PORTAL_FRAME_SIZE + x;
      const isAperture = apertureMask[idx] === 1;
      const p = westFacingRingPolar(x, y, opts.cx, opts.cy, 0.62);

      // Soft inner-rim teal illumination strictly on dark arch stone right around the doorway edge
      if (!isAperture) {
        if (opts.innerRimGlow && opts.coreBrightness > 0.42 && p.r <= maxR + 4.5) {
          const i = idx * 4;
          const isDarkInnerRim =
            rgbaEq(g.data, i, PORTAL_PAL.shellDark) ||
            rgbaEq(g.data, i, PORTAL_PAL.scorchDark) ||
            rgbaEq(g.data, i, PORTAL_PAL.shellMid);
          if (isDarkInnerRim) {
            const adjAperture =
              apertureMask[y * PORTAL_FRAME_SIZE + Math.max(0, x - 1)] === 1 ||
              apertureMask[y * PORTAL_FRAME_SIZE + Math.min(PORTAL_FRAME_SIZE - 1, x + 1)] === 1 ||
              apertureMask[Math.max(0, y - 1) * PORTAL_FRAME_SIZE + x] === 1 ||
              apertureMask[Math.min(PORTAL_FRAME_SIZE - 1, y + 1) * PORTAL_FRAME_SIZE + x] === 1;
            if (adjAperture) {
              g.set(
                x,
                y,
                opts.coreBrightness > 0.75 && (x + y) % 2 === 0
                  ? PORTAL_PAL.tealSpark
                  : PORTAL_PAL.tealSparkDim
              );
            }
          }
        }
        continue;
      }

      if (p.r > maxR + 2) continue;

      const rn = p.r / maxR; // 0 at center -> 1 at outer rim
      if (opts.flickerSeed !== undefined) {
        const flickBand = Math.sin(p.ang * 3 + rn * 7 + opts.flickerSeed);
        if (flickBand < -0.25 && rn > 0.25) {
          g.set(x, y, PORTAL_PAL.deadNavy);
          continue;
        }
      }

      // 3-arm logarithmic spiral wave in foreshortened plane
      const swirlVal = Math.sin(p.ang * 3 - rn * 7.0 + opts.spinAngle);
      const secondaryWave = Math.cos(p.ang * 2 + rn * 4.8 - opts.spinAngle * 0.85);
      const isDeepVoid = voidMask[idx] === 1;

      let col: ColorRGBA | null = null;
      if (opts.flashAmount && opts.flashAmount > 0.65 && rn < 0.88) {
        col = rn < 0.52 || swirlVal > -0.25 ? PORTAL_PAL.whiteCyan : PORTAL_PAL.tealBright;
      } else if (p.r <= coreR) {
        col =
          opts.coreBrightness > 0.68
            ? PORTAL_PAL.whiteCyan
            : opts.coreBrightness > 0.35
              ? PORTAL_PAL.tealBright
              : PORTAL_PAL.tealSpark;
      } else if (rn < 0.96) {
        if (swirlVal > 0.42 && opts.coreBrightness > 0.52) {
          col = rn < 0.48 ? PORTAL_PAL.whiteCyan : PORTAL_PAL.tealBright;
        } else if (swirlVal > -0.04 || (rn < 0.58 && opts.coreBrightness > 0.45)) {
          col = opts.coreBrightness > 0.3 ? PORTAL_PAL.tealSpark : PORTAL_PAL.tealSparkDim;
        } else if (secondaryWave > -0.22) {
          col = PORTAL_PAL.tealSparkDim;
        } else if (!isDeepVoid && opts.radiusRatio >= 0.55) {
          // Fill west-half aperture valleys seamlessly so the swirl never shows a vertical step at x=50
          col = PORTAL_PAL.deadSlate;
        }
      } else if (swirlVal > 0.1 || opts.coreBrightness > 0.78) {
        col = PORTAL_PAL.tealSparkDim;
      }

      if (col) {
        g.set(x, y, col);
      }
    }
  }

  // Soft cyan ground bounce glow along threshold opening when portal is active
  if (opts.radiusRatio > 0.55 && opts.coreBrightness > 0.42) {
    for (const [tx, ty, c] of [
      [35, 88, PORTAL_PAL.tealSparkDim],
      [38, 86, PORTAL_PAL.tealSpark],
      [42, 85, PORTAL_PAL.tealBright],
      [46, 86, PORTAL_PAL.tealSpark],
      [33, 91, PORTAL_PAL.tealSparkDim],
      [49, 86, PORTAL_PAL.tealSparkDim],
    ] as const) {
      g.set(tx, ty, c);
    }
  }
}

/** Turns every dormant crack, conduit groove, and spark pixel solid black during H.I.M. eye peering */
function blackenPortalTealLights(g: PixelGrid): void {
  const base = getStaticPortalBase();
  for (let y = 0; y < PORTAL_FRAME_SIZE; y++) {
    for (let x = 0; x < PORTAL_FRAME_SIZE; x++) {
      const i = (y * PORTAL_FRAME_SIZE + x) * 4;
      if (rgbaEq(g.data, i, PORTAL_PAL.scorchDark)) {
        g.set(x, y, PORTAL_PAL.sheetBlack);
      }
    }
  }
  for (const [cxp, cyp] of CRACK_CRAWL_PATH) {
    g.set(cxp, cyp, PORTAL_PAL.sheetBlack);
  }
  for (const [cxp, cyp] of RIGHT_CRACK_PIXELS) {
    g.set(cxp, cyp, PORTAL_PAL.sheetBlack);
  }
  for (const [bx, by] of [
    [56, 23],
    [60, 19],
    [61, 19],
    [61, 18],
    [62, 19],
  ] as const) {
    const bi = (by * PORTAL_FRAME_SIZE + bx) * 4;
    if (base.data[bi + 3] > 0) {
      g.set(bx, by, PORTAL_PAL.sheetBlack);
    }
  }
}

/** Paints swirling black void vortex during H.I.M. activation before & around his giant red eye */
function renderBlackSwirlVortex(
  g: PixelGrid,
  apertureMask: Uint8Array,
  opts: {
    cx: number;
    cy: number;
    radiusRatio: number;
    spinAngle: number;
    crimsonTint?: boolean;
  }
): void {
  const maxR = Math.max(2, 34.5 * opts.radiusRatio);
  const voidEdgeSlate: ColorRGBA = hex('#253145');
  const shadowCore: ColorRGBA = PORTAL_PAL.sheetBlack;

  for (let y = 20; y <= 92; y++) {
    for (let x = 28; x <= 90; x++) {
      if (apertureMask[y * PORTAL_FRAME_SIZE + x] !== 1) continue;
      const p = westFacingRingPolar(x, y, opts.cx, opts.cy, 0.62);
      if (p.r > maxR + 1.5) continue;

      const rn = p.r / maxR;
      const swirlVal = Math.sin(p.ang * 3 - rn * 7.2 + opts.spinAngle);
      const secWave = Math.cos(p.ang * 2 + rn * 4.5 - opts.spinAngle * 0.8);

      if (rn < 0.28 || swirlVal > -0.05) {
        g.set(x, y, shadowCore);
      } else if (secWave > 0.15) {
        g.set(x, y, PORTAL_PAL.deadNavy);
      } else {
        g.set(x, y, opts.crimsonTint && rn < 0.65 ? PORTAL_PAL.himDark : voidEdgeSlate);
      }
    }
  }
}

/** Paints ONE giant peering crimson almond eye of H.I.M. centered inside full `apertureMask` */
function renderSingleGiantHimEyeInVoid(
  g: PixelGrid,
  apertureMask: Uint8Array,
  opts: {
    cx: number;
    cy: number;
    openRy: number; // ~1.6..10.2
    pupilShiftX: number; // -2..2
    dimLevel: number; // 0.45..1.0
  }
): void {
  const cx = opts.cx;
  const cy = opts.cy;
  const rx = 16.5;
  const ry = opts.openRy;
  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minY = Math.floor(cy - ry - 1);
  const maxY = Math.ceil(cy + ry + 1);
  const pupilHalfH = Math.max(1.2, ry * 0.74);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x < 0 || x >= PORTAL_FRAME_SIZE || y < 0 || y >= PORTAL_FRAME_SIZE) continue;
      if (apertureMask[y * PORTAL_FRAME_SIZE + x] !== 1) continue;

      const nx = Math.abs(x - cx) / rx;
      if (nx > 1) continue;
      const maxDy = ry * (1 - nx * nx);
      const ady = Math.abs(y - cy);
      if (ady > maxDy) continue;

      const edgeDist = maxDy - ady;
      const pdx = Math.abs(x - (cx + opts.pupilShiftX));
      const pdy = Math.abs(y - cy);
      const tSlit = pdy / pupilHalfH;
      const pupilHalfW = tSlit > 0.72 ? 0.55 : ry >= 7 ? 1.25 : 0.85;

      let col: ColorRGBA;
      if (opts.dimLevel < 0.6) {
        col = edgeDist < 0.85 ? PORTAL_PAL.himDark : PORTAL_PAL.himMid;
        if (pdx <= 0.85 && pdy <= ry * 0.65) col = PORTAL_PAL.himRed;
      } else if (pdx <= pupilHalfW && pdy <= pupilHalfH) {
        col = pdy < 0.8 && x <= cx + opts.pupilShiftX ? PORTAL_PAL.himSpec : PORTAL_PAL.himPupil;
      } else if (pdx <= pupilHalfW + 1.4 && pdy <= pupilHalfH + 0.9) {
        col = PORTAL_PAL.himGlow;
      } else if (edgeDist < 1.1) {
        col = PORTAL_PAL.himDark;
      } else if (edgeDist < 2.2) {
        col = PORTAL_PAL.himMid;
      } else {
        col = PORTAL_PAL.himRed;
      }
      g.set(x, y, col);
    }
  }

  // Crisp 2x2 upper-left specular gleam when giant eye is open
  if (opts.dimLevel >= 0.78 && ry >= 4.0) {
    const gx = Math.round(cx - 5 + opts.pupilShiftX * 0.5);
    const gy = Math.round(cy - ry * 0.34);
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const px = gx + dx;
        const py = gy + dy;
        if (
          px >= 0 &&
          px < PORTAL_FRAME_SIZE &&
          py >= 0 &&
          py < PORTAL_FRAME_SIZE &&
          apertureMask[py * PORTAL_FRAME_SIZE + px] === 1
        ) {
          g.set(px, py, PORTAL_PAL.himSpec);
        }
      }
    }
  }
}

/**
 * Draws a frame (0..7) for any Time Portal animation state:
 * - 'dormant': Default switched-off loop
 * - 'misfire': Battle-idle flicker & failed ignition sputter
 * - 'him_eyes': Rare battle-idle crimson H.I.M. eyes peering through the dark void
 * - 'activating': F1 dormant -> F2 cracks glow -> F3 ring sparks -> F4 dim swirl -> F5 spin + shake -> F6 teal-white core -> F7 flash -> F8 active vortex
 * - 'active': Seamless 8-frame active swirling vortex + sparks/streaks flowing left + slight ring shake
 * - 'deactivating': F1 active -> F2 flicker -> F3 shrink -> F4 sparks fly -> F5 bright point -> F6 last flash -> F7 dark ring + smoke -> F8 dormant
 */
export function drawTimePortalStateFrameGrid(mode: PortalAnimMode, frameIdx: number): PixelGrid {
  const f = ((frameIdx % PORTAL_FRAMES) + PORTAL_FRAMES) % PORTAL_FRAMES;
  if (mode === 'dormant') {
    return drawTimePortalFrameGrid(f);
  }

  // 0a. MISFIRE (8 frames: flickers and tries to turn on during battle, then fails)
  if (mode === 'misfire') {
    if (f === 7) return drawTimePortalFrameGrid(0);
    const shakeX = f === 1 ? -1 : f === 2 ? 1 : f === 3 ? -1 : f === 4 ? 1 : 0;
    const shakeY = f === 3 ? -1 : 0;
    const { grid: g, apertureMask } = clonePortalBaseWithShake(shakeX, shakeY);
    const cx = 55 + shakeX;
    const cy = 57 + shakeY;

    if (f === 0) {
      // Cracks suddenly flare bright teal
      applyRingEnergy(g, { cracksGlow: 'bright', crownGlow: true, shakeX, shakeY });
    } else if (f === 1) {
      // Ring sparks misfire asymmetrically + dim central spark tries to catch
      applyRingEnergy(g, {
        cracksGlow: 'bright',
        fullConduit: 'dim',
        sparkAngle: -1.4,
        sparkCount: 4,
        crownGlow: true,
        shakeX,
        shakeY,
      });
      g.rect(cx - 2, cy - 1, 4, 3, PORTAL_PAL.tealSparkDim);
      g.set(cx, cy, PORTAL_PAL.tealSpark);
    } else if (f === 2) {
      // Sputtering mini-vortex tries to spin open
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'dim',
        sparkAngle: 0.7,
        sparkCount: 3,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, apertureMask, {
        cx,
        cy,
        radiusRatio: 0.44,
        spinAngle: 1.3,
        coreBrightness: 0.48,
        flickerSeed: 1.7,
      });
    } else if (f === 3) {
      // Unstable overload sputter flash before failing
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'bright',
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, apertureMask, {
        cx,
        cy,
        radiusRatio: 0.58,
        spinAngle: 2.5,
        coreBrightness: 0.72,
        flickerSeed: 4.1,
      });
    } else if (f === 4) {
      // Ignition fails — vortex breaks apart & sparks shoot out
      applyRingEnergy(g, { cracksGlow: 'dim', sparkAngle: 2.2, sparkCount: 2, shakeX, shakeY });
      renderPortalSwirlVortex(g, apertureMask, apertureMask, {
        cx,
        cy,
        radiusRatio: 0.25,
        spinAngle: 3.1,
        coreBrightness: 0.35,
        flickerSeed: 5.5,
      });
      for (const [sx, sy, col] of [
        [27, 42, PORTAL_PAL.tealSpark],
        [48, 56, PORTAL_PAL.whiteCyan],
        [63, 46, PORTAL_PAL.copperLit],
        [41, 70, PORTAL_PAL.tealSparkDim],
        [64, 71, PORTAL_PAL.copperLit],
      ] as const) {
        g.set(sx, sy, col);
        g.set(sx + 1, sy - 1, PORTAL_PAL.tealSparkDim);
      }
    } else if (f === 5) {
      // Dying fizzle — last dim ember dot inside the void
      applyRingEnergy(g, { cracksGlow: 'dim', shakeX, shakeY });
      g.set(cx, cy, PORTAL_PAL.tealSpark);
      g.set(cx + 1, cy, PORTAL_PAL.tealSparkDim);
      g.set(57, 48, PORTAL_PAL.smokeDark);
    } else {
      // Frame 7: Dead ring, faint gray smoke wisps curling up from failed startup
      for (const [sx, sy, w, h, col] of [
        [52, 54, 4, 2, PORTAL_PAL.smokeDark],
        [50, 44, 5, 3, PORTAL_PAL.smokeMid],
        [54, 34, 4, 2, PORTAL_PAL.smokeDark],
        [44, 62, 3, 2, PORTAL_PAL.smokeDark],
      ] as const) {
        g.rect(sx, sy, w, h, col);
      }
    }
    return g;
  }

  // 0b. H.I.M. EYE (8 frames: swirling black activation -> ONE giant crimson eye peers through blackened portal -> shuts)
  if (mode === 'him_eyes') {
    const shakeX = f === 1 ? -1 : f === 2 ? 1 : f === 3 ? -1 : f === 4 ? 1 : f === 5 ? -1 : 0;
    const shakeY = f === 3 ? -1 : f === 5 ? -1 : 0;
    const { grid: g, apertureMask } = clonePortalBaseWithShake(shakeX, shakeY);
    blackenPortalTealLights(g);
    if (f === 7) {
      // Frame 8: Giant eye shuts & black swirl subsides into blackened dead portal
      return g;
    }

    const cx = 55 + shakeX;
    const cy = 57 + shakeY;

    // Swirling black activation builds (frames 1-2) before eye opens, then scanning gaze across frames 3-6, closing frame 7
    const swirlRatios = [0.35, 0.65, 0.95, 1.0, 1.0, 1.0, 0.8, 0.3];
    renderBlackSwirlVortex(g, apertureMask, {
      cx,
      cy,
      radiusRatio: swirlRatios[f] ?? 0.6,
      spinAngle: f * 0.85,
      crimsonTint: f >= 1 && f <= 6,
    });

    // Black ring sparks racing along perimeter during swirling black activation
    if (f <= 2) {
      const sparkBase = -1.6 + f * 1.1;
      for (let k = 0; k < 4; k++) {
        const a = sparkBase + (k * Math.PI * 2) / 4;
        const px = Math.round(cx + Math.cos(a) * 40 * 0.62);
        const py = Math.round(cy + 5 + Math.sin(a) * 40 - Math.cos(a) * 40 * 0.05);
        g.rect(px - 1, py - 1, 2, 2, PORTAL_PAL.sheetBlack);
      }
    }

    // One giant crimson eye slowly appears, scans left and right in no hurry, then narrows/disappears
    if (f >= 2) {
      const eyeRyMap: Record<number, number> = { 2: 4.5, 3: 8.5, 4: 10.2, 5: 10.2, 6: 7.5, 7: 3.0 };
      const pupilMap: Record<number, number> = { 2: 0, 3: -4, 4: 0, 5: 4, 6: -2, 7: 0 };
      const dimMap: Record<number, number> = { 2: 0.8, 3: 0.95, 4: 1.0, 5: 1.0, 6: 0.9, 7: 0.6 };
      renderSingleGiantHimEyeInVoid(g, apertureMask, {
        cx,
        cy,
        openRy: eyeRyMap[f] ?? 2.0,
        pupilShiftX: pupilMap[f] ?? 0,
        dimLevel: dimMap[f] ?? 0.9,
      });

      // Subtle crimson reflection along the dark lower inner threshold when eye is open
      if (f >= 3 && f <= 6) {
        for (const [rx, ry, col] of [
          [49, 82, PORTAL_PAL.himDark],
          [55, 83, PORTAL_PAL.himMid],
          [61, 82, PORTAL_PAL.himDark],
        ] as const) {
          if (apertureMask[ry * PORTAL_FRAME_SIZE + rx] === 1) {
            g.set(rx, ry, col);
          }
        }
      }
    }
    return g;
  }

  // 1. ACTIVATING (8 frames — full circular teal light above the darker lower inner portal threshold)
  if (mode === 'activating') {
    if (f === 0) return drawTimePortalFrameGrid(0);

    const shakeX = f === 4 ? -1 : f === 5 ? 1 : f === 6 ? -1 : f === 7 ? 1 : 0;
    const shakeY = f === 6 ? -1 : 0;
    const { grid: g, voidMask, apertureMask } = clonePortalBaseWithShake(shakeX, shakeY);
    const cx = 55 + shakeX;
    const cyByFrame = [54, 54, 54, 54, 55, 56, 56, 56];
    const cy = (cyByFrame[f] ?? 56) + shakeY;

    if (f === 1) {
      // Frame 2: Cracks glow teal + faint upper teal glow gathers above darker inner pit
      applyRingEnergy(g, { cracksGlow: 'bright', crownGlow: true, shakeX, shakeY });
      for (const [gx, gy, col] of [
        [54, 49, PORTAL_PAL.tealSparkDim],
        [56, 49, PORTAL_PAL.tealSparkDim],
        [55, 52, PORTAL_PAL.tealSparkDim],
        [53, 54, PORTAL_PAL.tealSpark],
        [55, 54, PORTAL_PAL.tealSpark],
        [57, 54, PORTAL_PAL.tealSparkDim],
      ] as const) {
        if (apertureMask[(gy + shakeY) * PORTAL_FRAME_SIZE + (gx + shakeX)] === 1) {
          g.set(gx + shakeX, gy + shakeY, col);
        }
      }
    } else if (f === 2) {
      // Frame 3: Sparks run around the whole ring + teal energy arcs across upper interior
      applyRingEnergy(g, {
        cracksGlow: 'bright',
        fullConduit: 'dim',
        sparkAngle: -1.9 + f * 0.9,
        sparkCount: 5,
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 0.28,
        spinAngle: 0.2,
        coreBrightness: 0.3,
      });
    } else if (f === 3) {
      // Frame 4: Dim teal swirl begins in the upper center above the dark inner basin
      applyRingEnergy(g, {
        cracksGlow: 'bright',
        fullConduit: 'dim',
        sparkAngle: 0.8,
        sparkCount: 3,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 0.45,
        spinAngle: 0.6,
        coreBrightness: 0.4,
        innerRimGlow: true,
      });
    } else if (f === 4) {
      // Frame 5: Swirl grows and spins fully above dark interior while ring shakes
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'bright',
        sparkAngle: 2.1,
        sparkCount: 4,
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 0.74,
        spinAngle: 1.8,
        coreBrightness: 0.68,
        innerRimGlow: true,
      });
    } else if (f === 5) {
      // Frame 6: Swirl is full and bright across ring, teal-white core
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'bright',
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 0.96,
        spinAngle: 3.1,
        coreBrightness: 0.9,
        innerRimGlow: true,
      });
    } else if (f === 6) {
      // Frame 7: Flash!
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'bright',
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 1.0,
        spinAngle: 4.3,
        coreBrightness: 1.0,
        flashAmount: 0.95,
        innerRimGlow: true,
      });
      // Radial flash spikes bursting cleanly above & left from the full portal core
      for (const [fx, fy, fw] of [
        [33, cy, 20],
        [38, cy - 6, 14],
        [37, cy + 6, 15],
        [cx - 3, cy - 19, 6],
        [cx - 2, cy + 15, 8],
      ] as const) {
        g.rect(fx, fy, fw, 1, PORTAL_PAL.whiteCyan);
      }
      g.rect(cx - 7, cy - 7, 14, 14, PORTAL_PAL.whiteCyan);
    } else {
      // Frame 8: Fully active full vortex filling ring with white-cyan center
      applyRingEnergy(g, {
        cracksGlow: 'hot',
        fullConduit: 'bright',
        crownGlow: true,
        shakeX,
        shakeY,
      });
      renderPortalSwirlVortex(g, apertureMask, voidMask, {
        cx,
        cy,
        radiusRatio: 1.0,
        spinAngle: 5.5,
        coreBrightness: 0.94,
        innerRimGlow: true,
      });
    }
    return g;
  }

  // 2. ACTIVE LOOP (8 frames, seamless)
  if (mode === 'active') {
    const shakeX = f === 1 ? 1 : f === 3 ? -1 : f === 5 ? 1 : 0;
    const shakeY = f === 2 || f === 6 ? -1 : 0;
    const { grid: g, voidMask, apertureMask } = clonePortalBaseWithShake(shakeX, shakeY);
    const cx = 55 + shakeX;
    const cy = 56 + shakeY;

    applyRingEnergy(g, {
      cracksGlow: f % 2 === 0 ? 'hot' : 'bright',
      fullConduit: 'bright',
      sparkAngle: (f / PORTAL_FRAMES) * Math.PI * 2,
      sparkCount: 2,
      crownGlow: true,
      shakeX,
      shakeY,
    });

    renderPortalSwirlVortex(g, apertureMask, voidMask, {
      cx,
      cy,
      radiusRatio: 1.0,
      spinAngle: (f / PORTAL_FRAMES) * Math.PI * 2,
      coreBrightness: 0.94,
      innerRimGlow: true,
    });

    // Small sparks and light streaks flowing out of center toward the LEFT (West)
    const streams = [
      { yOff: -9, speed: 1, phase: 0, len: 6 },
      { yOff: 0, speed: 1, phase: 3, len: 8 },
      { yOff: 8, speed: 1, phase: 5, len: 6 },
      { yOff: -4, speed: 1, phase: 6, len: 5 },
      { yOff: 14, speed: 1, phase: 2, len: 5 },
    ];
    for (const st of streams) {
      const step = (f + st.phase) % PORTAL_FRAMES;
      const headX = Math.round(cx - 4 - step * 5.2);
      const driftY = Math.round(cy + st.yOff + Math.sin(step * 0.9 + st.phase) * 1.5);
      if (headX < 6 || headX > 80) continue;
      for (let i = 0; i < st.len; i++) {
        const px = headX + i;
        if (px < 5 || px >= PORTAL_FRAME_SIZE) continue;
        g.set(
          px,
          driftY,
          i === 0 ? PORTAL_PAL.whiteCyan : i < 3 ? PORTAL_PAL.tealSpark : PORTAL_PAL.tealSparkDim
        );
      }
      if (step % 2 === 0 && headX > 8) {
        g.set(headX - 1, driftY - 1, PORTAL_PAL.tealSpark);
      }
    }
    return g;
  }

  // 3. DEACTIVATING (8 frames)
  const shakeX = f === 3 ? 1 : f === 4 ? -1 : 0;
  const { grid: g, voidMask, apertureMask } = clonePortalBaseWithShake(shakeX, 0);
  const cx = 55 + shakeX;
  const cy = 56;

  if (f === 0) {
    // Frame 1: Fully active
    applyRingEnergy(g, { cracksGlow: 'hot', fullConduit: 'bright', crownGlow: true, shakeX });
    renderPortalSwirlVortex(g, apertureMask, voidMask, {
      cx,
      cy,
      radiusRatio: 1.0,
      spinAngle: 0,
      coreBrightness: 0.94,
      innerRimGlow: true,
    });
  } else if (f === 1) {
    // Frame 2: Swirl flickers
    applyRingEnergy(g, { cracksGlow: 'bright', fullConduit: 'dim', shakeX });
    renderPortalSwirlVortex(g, apertureMask, voidMask, {
      cx,
      cy,
      radiusRatio: 0.88,
      spinAngle: 1.0,
      coreBrightness: 0.65,
      flickerSeed: 2.3,
    });
  } else if (f === 2) {
    // Frame 3: Swirl shrinks
    applyRingEnergy(g, { cracksGlow: 'dim', fullConduit: 'dim', shakeX });
    renderPortalSwirlVortex(g, apertureMask, voidMask, {
      cx,
      cy,
      radiusRatio: 0.52,
      spinAngle: 2.2,
      coreBrightness: 0.52,
    });
  } else if (f === 3) {
    // Frame 4: Sparks fly from the ring + shrinking swirl
    applyRingEnergy(g, { cracksGlow: 'bright', sparkAngle: 1.4, sparkCount: 5, shakeX });
    renderPortalSwirlVortex(g, apertureMask, voidMask, {
      cx,
      cy,
      radiusRatio: 0.28,
      spinAngle: 3.4,
      coreBrightness: 0.68,
    });
    for (const [sx, sy, col] of [
      [25, 36, PORTAL_PAL.tealSpark],
      [21, 52, PORTAL_PAL.whiteCyan],
      [30, 22, PORTAL_PAL.copperLit],
      [78, 25, PORTAL_PAL.tealSpark],
      [94, 44, PORTAL_PAL.copperLit],
      [92, 66, PORTAL_PAL.tealSpark],
      [24, 72, PORTAL_PAL.tealSparkDim],
    ] as const) {
      g.rect(sx, sy, 2, 1, col);
      g.set(sx, sy - 1, col);
    }
  } else if (f === 4) {
    // Frame 5: Swirl collapses into a bright point
    applyRingEnergy(g, { cracksGlow: 'dim', shakeX });
    g.rect(cx - 2, cy - 2, 5, 5, PORTAL_PAL.tealSparkDim);
    g.rect(cx - 1, cy - 1, 3, 3, PORTAL_PAL.tealSpark);
    g.set(cx, cy, PORTAL_PAL.whiteCyan);
  } else if (f === 5) {
    // Frame 6: A last flash!
    g.rect(cx - 10, cy, 21, 1, PORTAL_PAL.tealSpark);
    g.rect(cx - 5, cy - 1, 11, 3, PORTAL_PAL.tealBright);
    g.rect(cx, cy - 8, 1, 17, PORTAL_PAL.tealSpark);
    g.rect(cx - 2, cy - 2, 5, 5, PORTAL_PAL.whiteCyan);
    g.set(cx - 3, cy - 3, PORTAL_PAL.tealSpark);
    g.set(cx + 3, cy - 3, PORTAL_PAL.tealSpark);
    g.set(cx - 3, cy + 3, PORTAL_PAL.tealSpark);
    g.set(cx + 3, cy + 3, PORTAL_PAL.tealSpark);
  } else if (f === 6) {
    // Frame 7: Ring goes dark, smoke rising
    for (const [sx, sy, w, h, col] of [
      [51, 52, 5, 3, PORTAL_PAL.smokeDark],
      [53, 44, 6, 4, PORTAL_PAL.smokeMid],
      [48, 36, 5, 3, PORTAL_PAL.smokeMid],
      [55, 29, 4, 3, PORTAL_PAL.smokeDark],
      [52, 20, 5, 3, PORTAL_PAL.smokeMid],
      [56, 12, 4, 2, PORTAL_PAL.smokeDark],
      [40, 62, 4, 3, PORTAL_PAL.smokeDark],
      [37, 55, 3, 2, PORTAL_PAL.smokeMid],
    ] as const) {
      g.rect(sx, sy, w, h, col);
    }
  } else {
    // Frame 8: Back to dormant, half-broken dead state with faint teal spark on cracks
    return drawTimePortalFrameGrid(0);
  }

  return g;
}

export function drawTimePortalStateFrameCanvas(
  mode: PortalAnimMode,
  frameIdx: number
): HTMLCanvasElement {
  return drawTimePortalStateFrameGrid(mode, frameIdx).toCanvas();
}

export const TIME_PORTAL_FRAMES: EnvTileDef[] = Array.from({ length: PORTAL_FRAMES }, (_, idx) => {
  const num = idx + 1;
  return {
    id: `time_portal_f0${num}`,
    index: num,
    row: 0,
    col: idx,
    sheetX: idx * PORTAL_FRAME_SIZE,
    sheetY: 0,
    width: PORTAL_FRAME_SIZE,
    height: PORTAL_FRAME_SIZE,
    group: idx === 4 ? 'edge' : 'plain',
    groupLabel: 'Row 1 · Monumental Broken Double-Arch Time Portal Dormant Loop (Frames 1–8)',
    name: `0${num} · Time Portal Frame ${num}/8${idx === 4 ? ' (Broken-Edge Blink)' : ''}`,
    shortLabel: `Frame ${num}${idx === 4 ? ' ★' : ''}`,
    ashRatio: 0,
    accentHex: idx === 4 ? '#2EE6D0' : '#4F8FA3',
    description:
      idx === 4
        ? 'Frame 5/8: Monumental 128×128 West-facing split double-arch portal — crawling teal spark nears the crown break while a tiny teal blink pulses once at the jagged broken edge.'
        : `Frame ${num}/8: Monumental 128×128 outline-free broken double-arch Time Portal half sunken into #1F3A40 crash earth with dead interior and faint crawling crack spark.`,
    drawFn: () => drawTimePortalFrameCanvas(idx),
  };
});

export function buildTimePortalSheetGrid(bgMode: EnvSheetBgMode = 'black'): PixelGrid {
  const sheet = new PixelGrid(PORTAL_SHEET_W, PORTAL_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(PORTAL_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (let idx = 0; idx < PORTAL_FRAMES; idx++) {
    const pg = drawTimePortalFrameGrid(idx);
    const ox = idx * PORTAL_FRAME_SIZE;
    for (let y = 0; y < PORTAL_FRAME_SIZE; y++) {
      for (let x = 0; x < PORTAL_FRAME_SIZE; x++) {
        const i = (y * PORTAL_FRAME_SIZE + x) * 4;
        if (pg.data[i + 3] === 0) continue;
        sheet.set(ox + x, y, [pg.data[i], pg.data[i + 1], pg.data[i + 2], pg.data[i + 3]]);
      }
    }
  }
  return sheet;
}

export function makeTimePortalSheet(bgMode: EnvSheetBgMode = 'black'): HTMLCanvasElement {
  return buildTimePortalSheetGrid(bgMode).toCanvas();
}

export function getTimePortalFramesForMode(mode: PortalAnimMode): EnvTileDef[] {
  if (mode === 'dormant') return TIME_PORTAL_FRAMES;
  const labelMap: Record<Exclude<PortalAnimMode, 'dormant'>, string> = {
    misfire: 'Misfire Flicker',
    him_eyes: 'H.I.M. Peering',
    activating: 'Activating Sequence',
    active: 'Active Vortex Loop',
    deactivating: 'Deactivating Sequence',
  };
  const descMap: Record<Exclude<PortalAnimMode, 'dormant'>, string[]> = {
    misfire: [
      'Frame 1/8: Hairline fractures along the broken ring suddenly flare bright teal.',
      'Frame 2/8: Unstable sparks pop along the conduit while a faint point tries to form.',
      'Frame 3/8: A jagged, sputtering mini-vortex attempts to open as the ring shudders.',
      'Frame 4/8: Overloaded conduit crackles around the choking core before collapsing.',
      'Frame 5/8: Ignition fails — the mini-swirl shatters and copper/teal sparks scatter.',
      'Frame 6/8: One dying teal ember point fades inside the dead dark void.',
      'Frame 7/8: Ring goes dark with thin wisps of ash smoke curling out.',
      'Frame 8/8: Back to dormant state after the failed startup.',
    ],
    him_eyes: [
      'Frame 1/8: Portal goes dark as a swirling dark vortex slowly begins to form.',
      'Frame 2/8: The dark vortex widens as H.I.M.\'s giant crimson eye slowly opens.',
      'Frame 3/8: The giant crimson eye opens fully, glancing deliberately to the left.',
      'Frame 4/8: In no hurry, the crimson pupil sweeps across center, scanning the terrain.',
      'Frame 5/8: The giant eye scans further right, thoroughly inspecting the battlefield.',
      'Frame 6/8: Finishing its slow scan, the massive crimson eye holds its gaze before narrowing.',
      'Frame 7/8: The glowing eye slowly dims and shuts as the vortex contracts.',
      'Frame 8/8: H.I.M. disappears into the dark void with portal lights extinguished black.',
    ],
    activating: [
      'Frame 1/8: Dormant switched-off broken portal before ignition.',
      'Frame 2/8: Cracks glow teal while soft light gathers above the darker inner portal pit.',
      'Frame 3/8: Electric teal sparks race around the ring and arc across the upper inner cavity.',
      'Frame 4/8: A dim teal swirl begins spinning above the darker lower inner threshold.',
      'Frame 5/8: Vortex swirl grows above the dark interior as the monumental ring shudders.',
      'Frame 6/8: Swirl brightens over the inner rim around a blazing teal-white singularity core.',
      'Frame 7/8: Ignition flash bursts brightly across the archway above the dark portal base.',
      'Frame 8/8: Fully active swirling teal vortex with white-cyan center ready to spawn.',
    ],
    active: Array.from(
      { length: 8 },
      (_, i) =>
        `Frame ${i + 1}/8: Active Loop — steady spinning teal vortex with white-cyan center, sparks & light streaks streaming left into the arena, subtle ring tremor.`
    ),
    deactivating: [
      'Frame 1/8: Fully active swirling teal vortex prior to shutdown.',
      'Frame 2/8: Vortex swirl flickers unevenly as ring conduits lose charge.',
      'Frame 3/8: Swirling vortex shrinks rapidly toward the center.',
      'Frame 4/8: Loose sparks fly outward from the broken arch ring.',
      'Frame 5/8: Vortex collapses into a single bright white-cyan pinprick.',
      'Frame 6/8: Final flare flash before the portal shuts down.',
      'Frame 7/8: Ring goes dark with wisps of smoke rising out of the mouth and crown.',
      'Frame 8/8: Back to the dormant, half-broken dead state with a faint crack spark.',
    ],
  };

  return Array.from({ length: PORTAL_FRAMES }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `time_portal_${mode}_f0${num}`,
      index: num,
      row: 0,
      col: idx,
      sheetX: idx * PORTAL_FRAME_SIZE,
      sheetY: 0,
      width: PORTAL_FRAME_SIZE,
      height: PORTAL_FRAME_SIZE,
      group: 'plain',
      groupLabel: `Row 1 · Time Portal ${labelMap[mode]} (Frames 1–8)`,
      name: `0${num} · Time Portal (${labelMap[mode]}) ${num}/8`,
      shortLabel: `Frame ${num}`,
      ashRatio: 0,
      accentHex: mode === 'him_eyes' ? '#FF2A3A' : '#2EE6D0',
      description: descMap[mode][idx],
      drawFn: () => drawTimePortalStateFrameCanvas(mode, idx),
    };
  });
}

export function buildTimePortalStateSheetGrid(
  mode: PortalAnimMode,
  bgMode: EnvSheetBgMode = 'black'
): PixelGrid {
  if (mode === 'dormant') return buildTimePortalSheetGrid(bgMode);
  const sheet = new PixelGrid(PORTAL_SHEET_W, PORTAL_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(PORTAL_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (let idx = 0; idx < PORTAL_FRAMES; idx++) {
    const pg = drawTimePortalStateFrameGrid(mode, idx);
    const ox = idx * PORTAL_FRAME_SIZE;
    for (let y = 0; y < PORTAL_FRAME_SIZE; y++) {
      for (let x = 0; x < PORTAL_FRAME_SIZE; x++) {
        const i = (y * PORTAL_FRAME_SIZE + x) * 4;
        if (pg.data[i + 3] === 0) continue;
        sheet.set(ox + x, y, [pg.data[i], pg.data[i + 1], pg.data[i + 2], pg.data[i + 3]]);
      }
    }
  }
  return sheet;
}

export function makeTimePortalStateSheet(
  mode: PortalAnimMode,
  bgMode: EnvSheetBgMode = 'black'
): HTMLCanvasElement {
  return buildTimePortalStateSheetGrid(mode, bgMode).toCanvas();
}

export function buildTimePortalMetadata(mode: PortalAnimMode = 'dormant') {
  const frames = getTimePortalFramesForMode(mode);
  const titleSuffix =
    mode === 'dormant'
      ? 'Dormant Loop · 8×1'
      : mode === 'misfire'
        ? 'Misfire Flicker · 8×1'
        : mode === 'him_eyes'
          ? 'H.I.M. Eyes · 8×1'
          : mode === 'activating'
            ? 'Activating · 8×1'
            : mode === 'active'
              ? 'Active Loop · 8×1'
              : 'Deactivating · 8×1';
  return {
    pack: `MAGIC & MACHINES — Monumental Half-Broken Time Portal Sprite Sheet (${titleSuffix})`,
    version: '4.1.0',
    object: `Monumental 2.5D Shattered Double-Arch Time Portal (${mode})`,
    animation: {
      mode,
      loopType: mode === 'dormant' || mode === 'active' ? `seamless ${mode} loop` : `${mode} transition`,
      frames: PORTAL_FRAMES,
      layout: '8x1 single row left-to-right',
      fpsRecommended: mode === 'dormant' || mode === 'him_eyes' ? 6 : 8,
    },
    style: {
      projection: '2.5D 3/4 oblique facing West toward the hex board (shattered double-arch silhouette)',
      outlines: 'none — integrated directly into #1F3A40 crash earth via contact AO shadows',
      chassisHex: ['#16313E', '#234C5D', '#32677C', '#4F8FA3', '#73B7C4'],
      copperAndSteelHex: ['#92400E', '#D97706', '#64748B'],
      mossAndGroundHex: ['#1F3A40', '#264A4B', '#16272C'],
      tealSparkHex: ['#14B8A6', '#2EE6D0', '#5EEAD4', '#E2FFFC'],
      units: 'none',
      text: 'none',
      paletteCount: PORTAL_PALETTE_SWATCHES.length,
    },
    sheet: {
      width: PORTAL_SHEET_W,
      height: PORTAL_SHEET_H,
      layout: `${PORTAL_COLS}x${PORTAL_ROWS}`,
      cellSize: { width: PORTAL_FRAME_SIZE, height: PORTAL_FRAME_SIZE },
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

export type PortalAnalysisKind = 'ga' | 'pso';

const PORTAL_ANALYSIS_TIMING = {
  eyeIntroDur: 0.62,
  iconDur: 0.98,
  loadingMinDur: 1.15,
  badgeDur: 1.06,
  eyeReappearDur: 0.28,
  eyeVanishDur: 0.42,
} as const;

const ANALYSIS_GLYPHS_3X5: Record<string, string[]> = {
  G: ['###', '#..', '#.#', '#.#', '###'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  check: ['....#', '...#.', '#.#..', '.#...'],
};

function renderCrimsonEyeballShell(
  g: PixelGrid,
  apertureMask: Uint8Array,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minY = Math.floor(cy - ry - 1);
  const maxY = Math.ceil(cy + ry + 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x < 0 || x >= PORTAL_FRAME_SIZE || y < 0 || y >= PORTAL_FRAME_SIZE) continue;
      if (apertureMask[y * PORTAL_FRAME_SIZE + x] !== 1) continue;

      const nx = Math.abs(x - cx) / rx;
      if (nx > 1) continue;
      const maxDy = ry * (1 - nx * nx);
      const ady = Math.abs(y - cy);
      if (ady > maxDy) continue;

      const edgeDist = maxDy - ady;
      let col: ColorRGBA = PORTAL_PAL.himRed;
      if (edgeDist < 1.1) col = PORTAL_PAL.himDark;
      else if (edgeDist < 2.2) col = PORTAL_PAL.himMid;
      g.set(x, y, col);
    }
  }
}

function setIfInEyeball(
  g: PixelGrid,
  apertureMask: Uint8Array,
  x: number,
  y: number,
  cx: number,
  cy: number,
  col: ColorRGBA
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || px >= PORTAL_FRAME_SIZE || py < 0 || py >= PORTAL_FRAME_SIZE) return;
  if (apertureMask[py * PORTAL_FRAME_SIZE + px] !== 1) return;
  const nx = Math.abs(px - cx) / 16.5;
  if (nx >= 0.94) return;
  const maxDy = 10.2 * (1 - nx * nx) - 1.3;
  if (Math.abs(py - cy) > maxDy) return;
  g.set(px, py, col);
}

function drawDoubleHelixInEyeball(
  g: PixelGrid,
  apertureMask: Uint8Array,
  cx: number,
  cy: number,
  iconT: number
): void {
  const spin = iconT * Math.PI * 2.1;
  const amp = 3.35;
  for (let dy = -6; dy <= 6; dy++) {
    const angle = dy * 0.56 + spin;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const x1 = Math.round(cx + s * amp);
    const x2 = Math.round(cx - s * amp);

    // Base-pair horizontal rungs every 3 rows
    if ((dy + 6) % 3 === 1 && Math.abs(x1 - x2) >= 2) {
      const lo = Math.min(x1, x2) + 1;
      const hi = Math.max(x1, x2) - 1;
      for (let rx = lo; rx <= hi; rx++) {
        setIfInEyeball(
          g,
          apertureMask,
          rx,
          cy + dy,
          cx,
          cy,
          rx === cx ? PORTAL_PAL.himPupil : PORTAL_PAL.himGlow
        );
      }
    }

    // Back strand first, front strand second for clean 3D depth
    const backX = c >= 0 ? x2 : x1;
    const frontX = c >= 0 ? x1 : x2;
    setIfInEyeball(g, apertureMask, backX, cy + dy, cx, cy, PORTAL_PAL.himGlow);
    if (Math.abs(s) < 0.72) {
      setIfInEyeball(
        g,
        apertureMask,
        backX + (c >= 0 ? -1 : 1),
        cy + dy,
        cx,
        cy,
        PORTAL_PAL.himMid
      );
    }
    setIfInEyeball(g, apertureMask, frontX, cy + dy, cx, cy, PORTAL_PAL.himSpec);
    setIfInEyeball(
      g,
      apertureMask,
      frontX + (frontX >= cx ? -1 : 1),
      cy + dy,
      cx,
      cy,
      PORTAL_PAL.himPupil
    );
  }
}

function drawScatteredParticlesInEyeball(
  g: PixelGrid,
  apertureMask: Uint8Array,
  cx: number,
  cy: number,
  iconT: number
): void {
  const swarmPhase = iconT * Math.PI * 2;
  const particleCount = 9;
  for (let i = 0; i < particleCount; i++) {
    const baseA = i * 2.39996;
    const radFrac = 0.3 + ((i * 37) % 10) / 14;
    const orbitSpeed = 0.65 + (i % 3) * 0.25;
    const px =
      cx +
      Math.cos(baseA + swarmPhase * orbitSpeed) * 9.5 * radFrac +
      Math.sin(swarmPhase * 1.8 + i) * 1.1;
    const py =
      cy +
      Math.sin(baseA + swarmPhase * (0.7 + (i % 2) * 0.28)) * 4.8 * radFrac;
    const ix = Math.round(px);
    const iy = Math.round(py);

    if (i % 3 === 0) {
      // Larger circular pixel particle (3x3 rounded cross + bright center)
      setIfInEyeball(g, apertureMask, ix, iy, cx, cy, PORTAL_PAL.himSpec);
      setIfInEyeball(g, apertureMask, ix - 1, iy, cx, cy, PORTAL_PAL.himPupil);
      setIfInEyeball(g, apertureMask, ix + 1, iy, cx, cy, PORTAL_PAL.himPupil);
      setIfInEyeball(g, apertureMask, ix, iy - 1, cx, cy, PORTAL_PAL.himPupil);
      setIfInEyeball(g, apertureMask, ix, iy + 1, cx, cy, PORTAL_PAL.himPupil);
    } else if (i % 3 === 1) {
      // Medium glowing orb particle
      setIfInEyeball(g, apertureMask, ix, iy, cx, cy, PORTAL_PAL.himSpec);
      setIfInEyeball(g, apertureMask, ix + 1, iy, cx, cy, PORTAL_PAL.himGlow);
      setIfInEyeball(g, apertureMask, ix, iy + 1, cx, cy, PORTAL_PAL.himGlow);
    } else {
      // Crisp micro-orb
      setIfInEyeball(g, apertureMask, ix, iy, cx, cy, PORTAL_PAL.himPupil);
      setIfInEyeball(g, apertureMask, ix - 1, iy, cx, cy, PORTAL_PAL.himGlow);
    }
  }
}

function drawBrokenLoadingCircleInEyeball(
  g: PixelGrid,
  apertureMask: Uint8Array,
  cx: number,
  cy: number,
  loadSec: number
): void {
  const morphT = Math.min(1, loadSec / 0.16);
  const rx = 3.8 + 2.4 * morphT;
  const ry = 3.4 + 2.1 * morphT;
  const spin = loadSec * 1.85; // Slow broken-line rotation
  const totalSteps = 48;
  const activeHeadSeg = Math.floor((loadSec * 2.2) % 6);

  for (let i = 0; i < totalSteps; i++) {
    const segIdx = Math.floor(i / 8);
    const stepInSeg = i % 8;
    // 5 pixels drawn, 3 pixels blank => unmistakable broken-line loading circle
    if (stepInSeg >= 5) continue;

    const a = spin + (i / totalSteps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    const isHotSeg = segIdx === activeHeadSeg;

    const col =
      stepInSeg >= 4 || (isHotSeg && stepInSeg >= 2)
        ? PORTAL_PAL.himSpec
        : stepInSeg >= 2 || isHotSeg
          ? PORTAL_PAL.himPupil
          : PORTAL_PAL.himGlow;
    setIfInEyeball(g, apertureMask, px, py, cx, cy, col);
  }
}

function drawPixelBadgeGlyph(
  g: PixelGrid,
  apertureMask: Uint8Array,
  glyph: string[],
  gx: number,
  gy: number,
  cx: number,
  cy: number,
  col: ColorRGBA,
  shadowCol?: ColorRGBA
): void {
  if (shadowCol) {
    for (let r = 0; r < glyph.length; r++) {
      const row = glyph[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '#') {
          setIfInEyeball(g, apertureMask, gx + c + 1, gy + r + 1, cx, cy, shadowCol);
        }
      }
    }
  }
  for (let r = 0; r < glyph.length; r++) {
    const row = glyph[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') {
        setIfInEyeball(g, apertureMask, gx + c, gy + r, cx, cy, col);
      }
    }
  }
}

function drawEyeballResultBadge(
  g: PixelGrid,
  apertureMask: Uint8Array,
  cx: number,
  cy: number,
  kind: PortalAnalysisKind,
  doneSec: number
): void {
  const letters = kind === 'ga' ? ['G', 'A'] : ['P', 'S', 'O'];
  const checkGlyph = ANALYSIS_GLYPHS_3X5.check;
  const textWidth = letters.length * 3 + (letters.length - 1) * 1;
  const checkWidth = 5;
  const gapBetweenTextAndCheck = 2;
  const totalW = textWidth + gapBetweenTextAndCheck + checkWidth;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(cy - 2);

  // Clean blink cadence inside red eyeball:
  // GA: blinking "GA" beside blinking check mark
  // PSO: "PSO" appears briefly then "PSO" beside blinking check mark
  const blinkCycle = doneSec % 0.34;
  const showLabel = blinkCycle < 0.21;
  const showCheck =
    kind === 'ga'
      ? blinkCycle < 0.21
      : doneSec >= 0.18 && (doneSec < 0.34 || blinkCycle < 0.21);

  if (showLabel) {
    let cursorX = startX;
    for (const ch of letters) {
      const glyph = ANALYSIS_GLYPHS_3X5[ch];
      if (glyph) {
        drawPixelBadgeGlyph(
          g,
          apertureMask,
          glyph,
          cursorX,
          startY,
          cx,
          cy,
          PORTAL_PAL.himSpec,
          PORTAL_PAL.himDark
        );
      }
      cursorX += 4;
    }
  }

  if (showCheck) {
    const checkX = startX + textWidth + gapBetweenTextAndCheck;
    drawPixelBadgeGlyph(
      g,
      apertureMask,
      checkGlyph,
      checkX,
      startY + 1,
      cx,
      cy,
      PORTAL_PAL.himSpec,
      PORTAL_PAL.himDark
    );
  }
}

let cachedPortalAnalysisKey = '';
let cachedPortalAnalysisCanvas: HTMLCanvasElement | null = null;

export interface PortalAnalysisRenderResult {
  canvas: HTMLCanvasElement;
  readyToLatchDone: boolean;
  finished: boolean;
}

export function drawTimePortalAnalysisCanvas(
  kind: PortalAnalysisKind,
  elapsedSec: number,
  workerDone: boolean,
  doneElapsedSec: number
): PortalAnalysisRenderResult {
  const t = Math.max(0, elapsedSec);
  const T = PORTAL_ANALYSIS_TIMING;
  const minDoneTime = T.eyeIntroDur + T.iconDur + T.loadingMinDur;
  const readyToLatchDone = t >= minDoneTime;
  const totalDoneSequence = T.badgeDur + T.eyeReappearDur + T.eyeVanishDur;
  const inDonePhase = workerDone && readyToLatchDone && doneElapsedSec >= 0;
  const doneT = inDonePhase ? Math.min(totalDoneSequence, Math.max(0, doneElapsedSec)) : 0;
  const finished = inDonePhase && doneElapsedSec >= totalDoneSequence;

  // Return cleanly to normal dormant frame at the very end
  if (finished || (inDonePhase && doneT >= totalDoneSequence - 0.08)) {
    return {
      canvas: drawTimePortalFrameCanvas(0),
      readyToLatchDone,
      finished,
    };
  }

  const quantT = Math.floor(t * 18);
  const quantDoneT = inDonePhase ? Math.floor(doneT * 18) : -1;
  const key = `${kind}_${quantT}_${quantDoneT}`;
  if (key === cachedPortalAnalysisKey && cachedPortalAnalysisCanvas) {
    return {
      canvas: cachedPortalAnalysisCanvas,
      readyToLatchDone,
      finished,
    };
  }

  const stepIdx = inDonePhase ? quantDoneT : quantT;
  const shakeX =
    !inDonePhase || doneT < T.badgeDur + T.eyeReappearDur
      ? stepIdx % 11 === 3
        ? -1
        : stepIdx % 11 === 8
          ? 1
          : 0
      : 0;
  const shakeY = 0;

  const { grid: g, apertureMask } = clonePortalBaseWithShake(shakeX, shakeY);
  blackenPortalTealLights(g);
  const cx = 55 + shakeX;
  const cy = 57 + shakeY;

  let swirlRatio = 1.0;
  if (t < 0.24) {
    swirlRatio = 0.4 + (t / 0.24) * 0.6;
  } else if (inDonePhase && doneT > T.badgeDur + T.eyeReappearDur) {
    const closeFrac = (doneT - (T.badgeDur + T.eyeReappearDur)) / T.eyeVanishDur;
    swirlRatio = Math.max(0.15, 1.0 - closeFrac * 0.85);
  }

  renderBlackSwirlVortex(g, apertureMask, {
    cx,
    cy,
    radiusRatio: swirlRatio,
    spinAngle: (t + (inDonePhase ? doneT * 0.4 : 0)) * 2.6,
    crimsonTint: swirlRatio > 0.35,
  });

  if (!inDonePhase) {
    if (t < T.eyeIntroDur) {
      // 1. Same H.I.M. eye appears briefly & scans
      const p = t / T.eyeIntroDur;
      const openRy = p < 0.28 ? 3.5 + (p / 0.28) * 6.7 : 10.2;
      const pupilShiftX = p < 0.35 ? 0 : p < 0.62 ? -3 : p < 0.85 ? 3 : 0;
      renderSingleGiantHimEyeInVoid(g, apertureMask, {
        cx,
        cy,
        openRy,
        pupilShiftX,
        dimLevel: p < 0.18 ? 0.78 : 1.0,
      });
    } else if (t < T.eyeIntroDur + T.iconDur) {
      // 2. Iris transforms into double helix (GA) or scattered circular particles (PSO)
      const iconSec = t - T.eyeIntroDur;
      const iconT = iconSec / T.iconDur;
      renderCrimsonEyeballShell(g, apertureMask, cx, cy, 16.5, 10.2);
      if (kind === 'ga') {
        drawDoubleHelixInEyeball(g, apertureMask, cx, cy, iconT);
      } else {
        drawScatteredParticlesInEyeball(g, apertureMask, cx, cy, iconT);
      }
    } else {
      // 3. Transforms into slow broken-line loading circle inside the red eyeball
      const loadSec = t - (T.eyeIntroDur + T.iconDur);
      renderCrimsonEyeballShell(g, apertureMask, cx, cy, 16.5, 10.2);
      drawBrokenLoadingCircleInEyeball(g, apertureMask, cx, cy, loadSec);
    }
  } else if (doneT < T.badgeDur) {
    // 4. Finished loading: blinking "GA" + check mark OR "PSO" + check mark inside red eyeball
    renderCrimsonEyeballShell(g, apertureMask, cx, cy, 16.5, 10.2);
    drawEyeballResultBadge(g, apertureMask, cx, cy, kind, doneT);
  } else {
    // 5. H.I.M. eye reappears briefly and vanishes turning the portal back to normal
    const closeElapsed = doneT - T.badgeDur;
    if (closeElapsed < T.eyeReappearDur) {
      renderSingleGiantHimEyeInVoid(g, apertureMask, {
        cx,
        cy,
        openRy: 10.2,
        pupilShiftX: 0,
        dimLevel: 1.0,
      });
    } else {
      const vanishFrac = Math.min(1, (closeElapsed - T.eyeReappearDur) / T.eyeVanishDur);
      if (vanishFrac < 0.78) {
        renderSingleGiantHimEyeInVoid(g, apertureMask, {
          cx,
          cy,
          openRy: Math.max(1.8, 10.2 * (1 - vanishFrac * 0.95)),
          pupilShiftX: 0,
          dimLevel: Math.max(0.45, 0.95 - vanishFrac * 0.5),
        });
      }
    }
  }

  // Subtle crimson reflection along the dark lower inner threshold while eye is open
  if (swirlRatio > 0.55) {
    for (const [rx, ry, col] of [
      [49, 82, PORTAL_PAL.himDark],
      [55, 83, PORTAL_PAL.himMid],
      [61, 82, PORTAL_PAL.himDark],
    ] as const) {
      if (apertureMask[ry * PORTAL_FRAME_SIZE + rx] === 1) {
        g.set(rx, ry, col);
      }
    }
  }

  const outCanvas = g.toCanvas();
  cachedPortalAnalysisKey = key;
  cachedPortalAnalysisCanvas = outCanvas;
  return {
    canvas: outCanvas,
    readyToLatchDone,
    finished,
  };
}

