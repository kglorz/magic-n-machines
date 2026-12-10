import fs from 'node:fs';
import path from 'node:path';
import { hex, PixelGrid, type ColorRGBA } from '../src/engine/pixel';
import { encodePng, installProceduralCanvas } from '../tools/asset-forge/processing/proceduralCanvas';

installProceduralCanvas();

const OUTLINE = hex('#302c2e');
const OUT_DIR = path.resolve(process.cwd(), 'tools/asset-forge/workspace/head-icons');

interface UnitIconSpec {
  id: string;
  label: string;
  faction: 'humanity' | 'machines';
  badgeBase: string;
  draw: () => PixelGrid;
}

function rgbKey(r: number, g: number, b: number): string {
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  ).toLowerCase();
}

function shiftHex(hexColor: string, delta: number): ColorRGBA {
  const [r, g, b] = hex(hexColor);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return [clamp(r + delta), clamp(g + delta), clamp(b + delta), 255];
}

function createGrid32(): PixelGrid {
  return new PixelGrid(32, 32);
}

/**
 * Applies a strict 1px #302c2e outline (4-connected + crisp diagonal corners where adjacent)
 * or 8-connected silhouette outline around opaque pixels.
 * Uses 4-connected outline for crisp chunky chibi silhouettes (avoids blocky square corners
 * on circles while keeping 100% continuous 4-connected border around every opaque edge).
 */
function applyOutline4(g: PixelGrid, col: ColorRGBA = OUTLINE): void {
  const copy = new Uint8ClampedArray(g.data);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const i = (y * g.w + x) * 4;
      if (copy[i + 3] !== 0) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < g.w && ny >= 0 && ny < g.h) {
          if (copy[(ny * g.w + nx) * 4 + 3] === 255) {
            g.set(x, y, col);
            break;
          }
        }
      }
    }
  }
}

/** Fill integer pixel circle/ellipse cleanly with zero AA or semi-alpha */
function fillEllipseHard(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: ColorRGBA
): void {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) {
        g.set(x, y, col);
      }
    }
  }
}

/** Draw tiny crisp 3x5 / 3x4 pixel glyphs for robot faceplates */
const MICRO_GLYPHS: Record<string, string[]> = {
  R: ['110', '101', '110', '101', '101'],
  Z: ['111', '001', '010', '100', '111'],
  E: ['111', '100', '110', '100', '111'],
  X: ['101', '101', '010', '101', '101'],
  '.': ['0', '0', '0', '0', '1'],
  '>': ['100', '010', '001', '010', '100'],
};

function drawGlyphText(
  g: PixelGrid,
  startX: number,
  startY: number,
  text: string,
  col: ColorRGBA,
  gap = 1
): void {
  let cx = startX;
  for (const ch of text) {
    const rows = MICRO_GLYPHS[ch];
    if (!rows) continue;
    const gw = rows[0].length;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < gw; x++) {
        if (rows[y][x] === '1') {
          g.set(cx + x, startY + y, col);
        }
      }
    }
    cx += gw + gap;
  }
}

// =============================================================================
// HEROES (Humanity)
// =============================================================================

function drawKnight(): PixelGrid {
  const g = createGrid32();
  const HELM_HI = hex('#eef2f8');
  const HELM_MID = hex('#c4cfdf');
  const HELM_SH = hex('#b0bbce');
  const VISOR_DK = hex('#252d39');
  const VISOR_FR = hex('#4b5366');
  const WHITE = hex('#ffffff');
  const PLUME_LT = hex('#2563eb');
  const PLUME_DK = hex('#1d4ed8');

  // Blue plume leaning to the upper left (x: 8..17, y: 3..8)
  g.rect(10, 4, 5, 2, PLUME_LT);
  g.rect(8, 5, 3, 2, PLUME_LT);
  g.rect(9, 7, 7, 2, PLUME_DK);
  g.rect(14, 5, 3, 3, PLUME_DK);
  g.set(11, 3, PLUME_LT);
  g.set(12, 3, PLUME_LT);
  g.set(13, 3, PLUME_LT);
  g.set(15, 4, PLUME_DK);

  // Rounded silver helmet (x: 6..25, y: 8..26) -> 20x19 base + outline = 22x21, with plume y:2..27 (26px tall)
  fillEllipseHard(g, 15.5, 16, 9.5, 8.5, HELM_MID);
  g.rect(7, 17, 18, 7, HELM_MID);
  g.rect(8, 24, 16, 2, HELM_MID);
  g.rect(10, 26, 12, 1, HELM_MID);

  // Top-left helmet highlight (#eef2f8)
  g.rect(10, 8, 7, 2, HELM_HI);
  g.rect(8, 10, 5, 2, HELM_HI);
  g.rect(7, 12, 3, 2, HELM_HI);
  g.set(17, 9, HELM_HI);

  // Bottom-right helmet shade (#b0bbce)
  g.rect(22, 11, 2, 3, HELM_SH);
  g.rect(23, 14, 2, 9, HELM_SH);
  g.rect(20, 22, 4, 3, HELM_SH);
  g.rect(10, 25, 12, 2, HELM_SH);
  g.rect(7, 22, 3, 2, HELM_SH);

  // T-shaped visor frame (#4b5366)
  g.rect(8, 14, 16, 6, VISOR_FR);
  g.rect(13, 19, 6, 8, VISOR_FR);

  // T-shaped dark visor interior (#252d39): horizontal bar + vertical stem down to chin
  g.rect(9, 15, 14, 4, VISOR_DK);
  g.rect(14, 19, 4, 8, VISOR_DK);

  // Two small white eyes inside horizontal bar, one each side of stem
  g.rect(11, 16, 2, 2, WHITE);
  g.rect(19, 16, 2, 2, WHITE);

  // Small rivets on lower cheeks (no vent lines)
  g.set(9, 22, VISOR_FR);
  g.set(11, 24, VISOR_FR);
  g.set(22, 22, VISOR_FR);
  g.set(20, 24, VISOR_FR);
  g.set(9, 21, HELM_HI);
  g.set(22, 21, HELM_HI);

  applyOutline4(g);
  return g;
}

function drawBarbarian(): PixelGrid {
  const g = createGrid32();
  const FUR_LT = hex('#a66742');
  const FUR_MID = hex('#8a5230');
  const FUR_DK = hex('#66391e');
  const FUR_DEEP = hex('#452411');
  const SKIN = hex('#dc9e72');
  const FANG_WH = hex('#eef2f6');
  const FANG_SH = hex('#b0bbce');
  const WAR_RED = hex('#dc2626');
  const BEARD_LT = hex('#94a3b8');
  const BEARD_DK = hex('#64748b');

  // Wolf-eared all-brown fur hood (two pointed ears + shaggy pelt dome)
  // Left pointed wolf ear (x: 6..10, y: 3..8)
  g.set(7, 3, FUR_LT);
  g.rect(6, 4, 3, 2, FUR_LT);
  g.rect(6, 6, 4, 3, FUR_MID);
  g.set(8, 5, FUR_DEEP);
  g.set(8, 6, FUR_DK);
  g.set(9, 7, FUR_DK);

  // Right pointed wolf ear (x: 21..25, y: 3..8)
  g.set(24, 3, FUR_MID);
  g.rect(23, 4, 3, 2, FUR_MID);
  g.rect(22, 6, 4, 3, FUR_DK);
  g.set(23, 4, FUR_LT);
  g.set(23, 5, FUR_DEEP);
  g.set(22, 6, FUR_DK);

  // Shaggy brown fur hood body
  fillEllipseHard(g, 15.5, 12.5, 9.5, 6.2, FUR_MID);
  g.rect(6, 11, 20, 7, FUR_MID);
  // Top-left fur highlight & arched hood crown
  g.rect(9, 6, 9, 2, FUR_LT);
  g.rect(7, 8, 4, 3, FUR_LT);
  g.rect(6, 11, 2, 5, FUR_LT);
  // Right & lower fur shadow
  g.rect(21, 7, 3, 3, FUR_DK);
  g.rect(23, 10, 3, 8, FUR_DK);
  g.rect(7, 16, 2, 3, FUR_DK);

  // Sculpted brown wolf snout & brow ridge covering the eyes (NO white on hood)
  g.rect(8, 12, 16, 2, FUR_DK);
  g.rect(9, 14, 14, 1, FUR_DEEP);
  // Central brown wolf muzzle bridge & dark nose tip
  g.rect(13, 9, 6, 5, FUR_LT);
  g.rect(14, 10, 4, 4, FUR_MID);
  g.rect(14, 14, 4, 2, FUR_DK);
  g.rect(15, 14, 2, 2, FUR_DEEP);
  g.set(14, 13, FUR_LT);

  // Red X scar on upper-left wolf pelt + small cheek scar (matching sprite)
  g.set(9, 8, WAR_RED);
  g.set(11, 8, WAR_RED);
  g.set(10, 9, WAR_RED);
  g.set(9, 10, WAR_RED);
  g.set(11, 10, WAR_RED);

  // Thin strip of tan skin (#dc9e72) under the overhanging wolf snout (eyes hidden in shadow)
  g.rect(10, 15, 12, 4, SKIN);
  g.rect(11, 15, 10, 1, FUR_DEEP); // brow cast shadow
  g.rect(14, 15, 4, 1, FUR_DK);
  // Tiny cheek scar beneath left fang
  g.set(11, 17, WAR_RED);
  g.set(12, 18, WAR_RED);

  // Strictly TWO white fangs hanging from the mouth rim of the brown hood
  g.rect(9, 14, 2, 3, FANG_WH);
  g.set(9, 14, FANG_SH);
  g.set(10, 17, FANG_WH);
  g.rect(21, 14, 2, 3, FANG_WH);
  g.set(22, 14, FANG_SH);
  g.set(21, 17, FANG_WH);

  // Sculpted chunky chibi gray beard (#94a3b8 / #64748b) covering lower jaw & chin
  g.rect(9, 19, 14, 3, BEARD_LT);
  g.rect(10, 22, 12, 2, BEARD_LT);
  g.rect(11, 24, 10, 2, BEARD_LT);
  g.rect(13, 26, 6, 1, BEARD_LT);
  // Beard tuft shading
  g.rect(19, 19, 4, 3, BEARD_DK);
  g.rect(18, 22, 4, 2, BEARD_DK);
  g.rect(15, 24, 6, 2, BEARD_DK);
  g.rect(14, 26, 5, 1, BEARD_DK);
  g.rect(10, 22, 2, 2, BEARD_DK);
  g.set(14, 20, BEARD_DK);
  g.set(17, 21, BEARD_DK);

  applyOutline4(g);
  return g;
}

function drawAssassin(): PixelGrid {
  const g = createGrid32();
  const HOOD_HI = hex('#47517e');
  const HOOD_MID = hex('#343d63');
  const HOOD_DK = hex('#232842');
  const PEACH = hex('#f4cca1');
  const PEACH_SH = hex('#d9aa7e');
  const BLUSH = hex('#e58b8b');
  const WHITE = hex('#ffffff');
  const RED_LT = hex('#d62d2d');
  const RED_DK = hex('#941c1c');

  // Dark navy ninja hood (x: 6..25, y: 5..25)
  fillEllipseHard(g, 15.5, 15.0, 9.5, 9.0, HOOD_MID);
  g.rect(7, 17, 18, 7, HOOD_MID);
  g.rect(10, 24, 12, 2, HOOD_MID);
  // Subtle ninja hood top crease
  g.rect(13, 5, 6, 2, HOOD_MID);

  // Top-left hood highlight
  g.rect(10, 6, 7, 2, HOOD_HI);
  g.rect(8, 8, 4, 2, HOOD_HI);
  g.rect(7, 10, 2, 4, HOOD_HI);
  // Right & lower hood shadow
  g.rect(22, 9, 2, 3, HOOD_DK);
  g.rect(23, 12, 2, 10, HOOD_DK);
  g.rect(10, 24, 12, 2, HOOD_DK);

  // Peach face window (#f4cca1)
  g.rect(9, 12, 14, 6, PEACH);
  g.rect(9, 12, 14, 1, PEACH_SH);

  // Sly narrowed eyes with 1px white highlight & angled ninja brow
  // Left eye
  g.set(10, 13, OUTLINE);
  g.rect(11, 14, 3, 1, OUTLINE);
  g.rect(10, 15, 3, 2, OUTLINE);
  g.set(10, 15, WHITE); // 1px white highlight
  // Right eye
  g.set(21, 13, OUTLINE);
  g.rect(18, 14, 3, 1, OUTLINE);
  g.rect(19, 15, 3, 2, OUTLINE);
  g.set(19, 15, WHITE); // 1px white highlight

  // Tiny pink blush marks on cheeks right above mask rim
  g.rect(9, 17, 2, 1, BLUSH);
  g.rect(21, 17, 2, 1, BLUSH);

  // Red mask (#d62d2d, #941c1c) covering lower face with rounded chin
  g.rect(8, 18, 16, 6, RED_LT);
  g.rect(10, 24, 12, 2, RED_LT);
  g.rect(14, 17, 4, 1, RED_LT); // peak over nose bridge
  g.rect(19, 18, 5, 6, RED_DK);
  g.rect(10, 24, 12, 2, RED_DK);
  g.rect(11, 22, 8, 1, RED_DK);

  // Red scarf tail trailing off to the lower right (x: 23..28, y: 20..26)
  g.rect(23, 20, 3, 2, RED_LT);
  g.rect(25, 22, 3, 2, RED_LT);
  g.rect(25, 24, 3, 2, RED_DK);
  g.set(28, 25, RED_LT);
  g.set(26, 26, RED_DK);

  applyOutline4(g);
  return g;
}

function drawArcher(): PixelGrid {
  const g = createGrid32();
  const LEAF_LT = hex('#22c55e');
  const LEAF_MID = hex('#15803d');
  const LEAF_DK = hex('#11562d');
  const BLOND_HI = hex('#fef3a0');
  const BLOND_LT = hex('#fde356');
  const BLOND_SH = hex('#e0c742');
  const HAIR_DK = hex('#b48a14');
  const PEACH = hex('#fcd9b0');
  const PEACH_SH = hex('#deb48a');
  const BLUSH = hex('#e58b8b');
  const WHITE = hex('#ffffff');

  // High swept blond ponytail top puff (y: 3..8, slightly offset left like sprite)
  fillEllipseHard(g, 15.0, 6.2, 4.4, 3.0, BLOND_LT);
  g.rect(12, 4, 5, 2, BLOND_HI);
  g.set(13, 3, BLOND_HI);
  g.rect(17, 5, 2, 3, BLOND_SH);
  g.rect(11, 8, 8, 1, HAIR_DK); // ponytail tie band crease

  // Two pointed green leaves tucked at the upper-left base of the ponytail (matching sprite)
  // Upper leaf fanning up-left
  g.set(7, 3, LEAF_LT);
  g.rect(7, 4, 2, 2, LEAF_LT);
  g.rect(8, 5, 2, 2, LEAF_MID);
  g.rect(9, 6, 2, 2, LEAF_DK);
  // Lower leaf fanning left-outward
  g.rect(6, 7, 3, 2, LEAF_LT);
  g.rect(7, 8, 4, 1, LEAF_MID);
  g.rect(8, 9, 3, 1, LEAF_DK);
  g.set(10, 7, LEAF_DK);

  // Small pointed elf ears poking out left & right
  g.rect(5, 16, 2, 2, PEACH);
  g.rect(5, 18, 2, 1, PEACH_SH);
  g.set(4, 16, PEACH);
  g.rect(25, 16, 2, 2, PEACH);
  g.rect(25, 18, 2, 1, PEACH_SH);
  g.set(27, 16, PEACH);

  // Rounded golden-blond hair crown
  fillEllipseHard(g, 15.5, 15.0, 8.8, 6.8, BLOND_LT);
  g.rect(11, 9, 9, 2, BLOND_HI);
  g.rect(20, 10, 4, 5, BLOND_SH);
  g.rect(8, 13, 16, 9, BLOND_LT);
  // Subtle forehead braid / headband wave matching sprite
  g.rect(11, 10, 2, 1, HAIR_DK);
  g.rect(14, 11, 3, 1, HAIR_DK);
  g.rect(18, 10, 2, 1, HAIR_DK);

  // Peach face with soft rounded chibi chin
  g.rect(10, 13, 12, 11, PEACH);
  g.rect(11, 24, 10, 1, PEACH);
  g.rect(12, 25, 8, 1, PEACH);
  g.rect(11, 25, 10, 1, PEACH_SH);
  g.rect(12, 24, 8, 1, PEACH);

  // Swept blond bangs & cheek side locks framing face (#fde356, #e0c742)
  g.rect(9, 11, 14, 3, BLOND_LT);
  g.rect(10, 14, 3, 2, BLOND_LT);
  g.rect(14, 14, 3, 2, BLOND_LT);
  g.rect(19, 14, 3, 2, BLOND_LT);
  g.rect(18, 12, 5, 2, BLOND_SH);
  g.rect(8, 14, 2, 9, BLOND_LT);
  g.rect(22, 14, 2, 9, BLOND_SH);
  g.set(9, 22, BLOND_SH);
  g.set(22, 14, BLOND_LT);

  // Cute big green eyes with 1px white highlight
  g.rect(11, 17, 2, 3, OUTLINE);
  g.rect(11, 19, 2, 1, LEAF_MID);
  g.set(12, 18, LEAF_MID);
  g.set(11, 17, WHITE);

  g.rect(19, 17, 2, 3, OUTLINE);
  g.rect(19, 19, 2, 1, LEAF_MID);
  g.set(20, 18, LEAF_MID);
  g.set(19, 17, WHITE);

  // Tiny pink blush marks on cheeks
  g.rect(10, 21, 2, 1, BLUSH);
  g.rect(20, 21, 2, 1, BLUSH);

  // Small simple cute mouth
  g.rect(15, 23, 2, 1, OUTLINE);

  applyOutline4(g);
  return g;
}

function drawMage(): PixelGrid {
  const g = createGrid32();
  const HAT_HI = hex('#c084fc');
  const HAT_MID = hex('#9333ea');
  const HAT_DK1 = hex('#7e22ce');
  const HAT_DK2 = hex('#581c87');
  const BAND_PK = hex('#f5d0e8');
  const STAR_GD = hex('#fde356');
  const HAIR_LT = hex('#e33131');
  const HAIR_DK = hex('#b91c1c');
  const PEACH = hex('#fcd9b0');
  const BLUSH = hex('#e58b8b');
  const WHITE = hex('#ffffff');

  // Purple witch hat pointed cone (y: 3..11)
  g.rect(17, 3, 2, 2, HAT_MID);
  g.rect(15, 4, 4, 2, HAT_MID);
  g.rect(13, 6, 7, 2, HAT_MID);
  g.rect(11, 8, 10, 2, HAT_MID);
  // Cone highlight & shading
  g.set(15, 4, HAT_HI);
  g.rect(13, 6, 2, 2, HAT_HI);
  g.rect(11, 8, 3, 2, HAT_HI);
  g.rect(18, 5, 2, 3, HAT_DK1);
  g.rect(19, 8, 2, 2, HAT_DK2);

  // Pale pink band (#f5d0e8) + tiny gold star (#fde356)
  g.rect(10, 10, 12, 2, BAND_PK);

  // Wide curved witch-hat brim (x: 4..27, y: 11..14)
  g.rect(4, 12, 24, 2, HAT_MID);
  g.set(5, 11, HAT_HI);
  g.set(26, 11, HAT_DK1);
  g.rect(6, 12, 7, 1, HAT_HI);
  g.rect(20, 12, 7, 2, HAT_DK1);
  g.rect(5, 13, 22, 1, HAT_DK2);

  // Crisp 3x3 '+' gold star spanning across hat band & top brim for sharp contrast
  g.set(15, 9, STAR_GD);
  g.rect(14, 10, 3, 1, STAR_GD);
  g.set(15, 11, STAR_GD);

  // Red hair framing rounded face
  g.rect(7, 14, 18, 9, HAIR_LT);
  g.rect(8, 23, 3, 1, HAIR_DK);
  g.rect(21, 23, 3, 1, HAIR_DK);
  g.rect(22, 15, 3, 8, HAIR_DK);

  // Peach face (#fcd9b0) with cute rounded chin
  g.rect(9, 14, 14, 10, PEACH);
  g.rect(10, 24, 12, 1, PEACH);
  g.rect(12, 25, 8, 1, PEACH);
  // Red hair bangs peeking under brim
  g.rect(9, 14, 3, 2, HAIR_LT);
  g.rect(14, 14, 2, 1, HAIR_LT);
  g.rect(20, 14, 3, 2, HAIR_DK);

  // Big violet eyes (#7e22ce) with 1px white highlight
  g.rect(11, 17, 2, 3, OUTLINE);
  g.rect(11, 19, 2, 1, HAT_DK1);
  g.set(12, 18, HAT_DK1);
  g.set(11, 17, WHITE);

  g.rect(19, 17, 2, 3, OUTLINE);
  g.rect(19, 19, 2, 1, HAT_DK1);
  g.set(20, 18, HAT_DK1);
  g.set(19, 17, WHITE);

  // Pink blush marks (#e58b8b)
  g.rect(10, 21, 2, 1, BLUSH);
  g.rect(20, 21, 2, 1, BLUSH);

  // Small simple mouth
  g.rect(15, 23, 2, 1, OUTLINE);

  applyOutline4(g);
  return g;
}

// =============================================================================
// ROBOTS (Machines)
// =============================================================================

function drawE403(): PixelGrid {
  const g = createGrid32();
  const TEAL_HI = hex('#a5d6df');
  const TEAL_MID = hex('#32677c');
  const TEAL_SH1 = hex('#234c5d');
  const TEAL_SH2 = hex('#1b3d4c');
  const VISOR_FR = hex('#4b7984');
  const VISOR_DK = hex('#132833');
  const EYE_CY = hex('#5eead4');
  const WHITE = hex('#ffffff');

  // Plain round ball head (radius 11 centered at 15.5, 15.5 -> 24x24 with outline)
  // No legs, no segments, no shell plates
  fillEllipseHard(g, 15.5, 15.5, 11.0, 11.0, TEAL_MID);

  // Smooth bottom-right shade layers
  for (let y = 4; y <= 27; y++) {
    for (let x = 4; x <= 27; x++) {
      const dx = (x - 15.5) / 11.0;
      const dy = (y - 15.5) / 11.0;
      if (dx * dx + dy * dy > 1.0) continue;
      if (dx * 0.65 + dy * 0.75 > 0.58) {
        g.set(x, y, TEAL_SH2);
      } else if (dx * 0.65 + dy * 0.75 > 0.25) {
        g.set(x, y, TEAL_SH1);
      }
    }
  }

  // Glossy highlight on upper left (#a5d6df)
  g.rect(10, 6, 5, 2, TEAL_HI);
  g.rect(8, 8, 4, 2, TEAL_HI);
  g.set(7, 10, TEAL_HI);
  g.set(15, 6, TEAL_HI);

  // Dark T-shaped visor (#132833, frame #4b7984)
  g.rect(7, 12, 18, 6, VISOR_FR);
  g.rect(13, 18, 6, 8, VISOR_FR);
  g.rect(8, 13, 16, 4, VISOR_DK);
  g.rect(14, 17, 4, 9, VISOR_DK);

  // Two glowing cyan eyes (#5eead4) with 1px white highlight inside horizontal bar
  g.rect(10, 14, 3, 2, EYE_CY);
  g.set(10, 14, WHITE);
  g.rect(19, 14, 3, 2, EYE_CY);
  g.set(19, 14, WHITE);

  applyOutline4(g);
  return g;
}

function drawRzr(): PixelGrid {
  const g = createGrid32();
  const TEAL_LT = hex('#4f8fa3');
  const TEAL_MID = hex('#32677c');
  const TEAL_DK = hex('#234c5d');
  const RED_LT = hex('#ef4444');
  const RED_DK = hex('#b91c1c');
  const RED_HI = hex('#fca5a5');
  const STEEL_LT = hex('#94a3b8');
  const STEEL_DK = hex('#425263');

  // Rounded red dome alarm light on top (x: 13..18, y: 5..8)
  g.rect(14, 5, 4, 1, RED_LT);
  g.rect(16, 5, 2, 1, RED_DK);
  g.rect(13, 6, 6, 3, RED_LT);
  g.rect(16, 6, 3, 3, RED_DK);
  g.set(14, 5, RED_HI);
  g.set(14, 6, RED_HI);
  g.set(15, 5, RED_LT);

  // Round teal sphere head centered with dome (x: 6..25, y: 9..26)
  fillEllipseHard(g, 15.5, 18, 9.5, 8.5, TEAL_MID);
  for (let y = 9; y <= 27; y++) {
    for (let x = 6; x <= 25; x++) {
      const dx = (x - 15.5) / 9.5;
      const dy = (y - 18) / 8.5;
      if (dx * dx + dy * dy > 1.0) continue;
      if (dx * 0.6 + dy * 0.7 < -0.25) {
        g.set(x, y, TEAL_LT);
      } else if (dx * 0.6 + dy * 0.7 > 0.35) {
        g.set(x, y, TEAL_DK);
      }
    }
  }
  // Smooth neck collar under alarm dome
  g.rect(12, 9, 4, 1, TEAL_LT);
  g.rect(16, 9, 4, 1, TEAL_MID);

  // Slightly curved 3D steel band (#94a3b8, #425263) around lower middle
  for (let x = 5; x <= 26; x++) {
    const curve = x >= 9 && x <= 22 ? 1 : 0;
    const yTop = 19 + curve;
    g.rect(x, yTop, 1, 2, STEEL_LT);
    g.rect(x, yTop + 2, 1, 2, STEEL_DK);
  }
  // Collar notches/teeth along the lower edge
  g.rect(10, 22, 3, 1, STEEL_LT);
  g.rect(19, 22, 3, 1, STEEL_LT);
  g.rect(25, 19, 2, 3, STEEL_DK);

  applyOutline4(g);
  return g;
}

function drawExe(): PixelGrid {
  const g = createGrid32();
  const FRAME_LT = hex('#69617a');
  const FRAME_DK = hex('#473f57');
  const MON_MID = hex('#976183');
  const MON_HI = hex('#b77ea1');
  const GLITCH = hex('#5eead4');
  const BAR_BLK = hex('#131219');
  const TEAL = hex('#2dd4bf');
  const WHITE = hex('#ffffff');

  // Rounder domed head silhouette centered vertically without tendrils (outer frame x: 6..25, y: 6..19)
  fillEllipseHard(g, 15.5, 15.5, 9.2, 9.2, FRAME_LT);
  for (let y = 6; y <= 19; y++) {
    for (let x = 6; x <= 25; x++) {
      const dx = (x - 15.5) / 9.2;
      const dy = (y - 15.5) / 9.2;
      if (dx * dx + dy * dy <= 1.0 && (dx > 0.42 || y >= 17)) {
        g.set(x, y, FRAME_DK);
      }
    }
  }

  // Rounded pink-purple core / visor interior (#976183, #b77ea1)
  for (let y = 8; y <= 18; y++) {
    for (let x = 8; x <= 23; x++) {
      const dx = (x - 15.5) / 7.2;
      const dy = (y - 15.5) / 7.0;
      if (dx * dx + dy * dy <= 1.0) {
        const isHi = dx * 0.6 + dy * 0.7 < -0.25;
        g.set(x, y, isHi ? MON_HI : MON_MID);
      }
    }
  }

  // Cute glowing cyan eyes + subtle dome glitch pixels
  g.rect(11, 13, 3, 3, GLITCH);
  g.set(11, 13, WHITE);
  g.rect(18, 13, 3, 3, GLITCH);
  g.set(18, 13, WHITE);
  // Glitch pixels tucked inside round dome
  g.rect(10, 10, 2, 1, GLITCH);
  g.set(21, 11, GLITCH);
  g.rect(21, 16, 2, 2, GLITCH);
  g.set(9, 17, GLITCH);

  // Sleek rounded-edge black collar bar under dome (x: 5..26, y: 19..25)
  g.rect(6, 19, 20, 7, BAR_BLK);
  g.rect(5, 20, 22, 5, BAR_BLK);
  // Pixel text ".EXE" in teal (#2dd4bf) centered cleanly in label bar
  drawGlyphText(g, 9, 20, '.EXE', TEAL, 1);

  applyOutline4(g);
  return g;
}

function drawStrider(): PixelGrid {
  const g = createGrid32();
  const TEAL_HI = hex('#4a92a6');
  const TEAL_MID = hex('#32677c');
  const TEAL_DK = hex('#1e495a');
  const GUN_HI = hex('#3e5263');
  const GUN_EDGE = hex('#263340');
  const GUN_CHARCOAL = hex('#0d1218');
  const GUN_BLACK = hex('#05070a');
  const LEG_LT = hex('#94a3b8');
  const LEG_DK = hex('#64748b');

  // Six arched, simple pointy mini-spider legs (upper rear legs arched high, mid and front legs stepped down)
  // Upper-left spider leg: shoulder (10,10) -> high knee (7,6) -> pointy tip (5,11)
  g.set(10, 10, LEG_LT);
  g.set(10, 11, LEG_DK);
  g.set(9, 9, LEG_LT);
  g.set(9, 10, LEG_DK);
  g.set(8, 8, LEG_LT);
  g.set(8, 9, LEG_DK);
  g.set(7, 6, LEG_LT);
  g.set(7, 7, LEG_LT);
  g.set(7, 8, LEG_DK);
  g.set(6, 7, LEG_LT);
  g.set(6, 8, LEG_LT);
  g.set(6, 9, LEG_DK);
  g.set(5, 9, LEG_LT);
  g.set(5, 10, LEG_DK);
  g.set(5, 11, LEG_DK);

  // Upper-right spider leg: shoulder (21,10) -> high knee (24,6) -> pointy tip (26,11)
  g.set(21, 10, LEG_LT);
  g.set(21, 11, LEG_DK);
  g.set(22, 9, LEG_LT);
  g.set(22, 10, LEG_DK);
  g.set(23, 8, LEG_LT);
  g.set(23, 9, LEG_DK);
  g.set(24, 6, LEG_LT);
  g.set(24, 7, LEG_LT);
  g.set(24, 8, LEG_DK);
  g.set(25, 7, LEG_LT);
  g.set(25, 8, LEG_DK);
  g.set(25, 9, LEG_DK);
  g.set(26, 9, LEG_DK);
  g.set(26, 10, LEG_DK);
  g.set(26, 11, LEG_DK);

  // Mid-left spider leg: hip (9,15) -> knee (6,14) -> pointy tip (4,20)
  g.set(9, 14, LEG_LT);
  g.set(9, 15, LEG_DK);
  g.set(8, 14, LEG_LT);
  g.set(8, 15, LEG_DK);
  g.set(7, 14, LEG_LT);
  g.set(7, 15, LEG_DK);
  g.set(6, 14, LEG_LT);
  g.set(6, 15, LEG_DK);
  g.set(5, 15, LEG_LT);
  g.set(5, 16, LEG_LT);
  g.set(5, 17, LEG_DK);
  g.set(4, 17, LEG_LT);
  g.set(4, 18, LEG_DK);
  g.set(4, 19, LEG_DK);
  g.set(4, 20, LEG_DK);

  // Mid-right spider leg: hip (22,15) -> knee (25,14) -> pointy tip (27,20)
  g.set(22, 14, LEG_LT);
  g.set(22, 15, LEG_DK);
  g.set(23, 14, LEG_LT);
  g.set(23, 15, LEG_DK);
  g.set(24, 14, LEG_LT);
  g.set(24, 15, LEG_DK);
  g.set(25, 14, LEG_LT);
  g.set(25, 15, LEG_DK);
  g.set(26, 15, LEG_LT);
  g.set(26, 16, LEG_DK);
  g.set(26, 17, LEG_DK);
  g.set(27, 17, LEG_DK);
  g.set(27, 18, LEG_DK);
  g.set(27, 19, LEG_DK);
  g.set(27, 20, LEG_DK);

  // Lower-left front spider leg: hip (11,19) -> knee (8,20) -> pointy tip (8,25)
  g.set(11, 18, LEG_LT);
  g.set(10, 19, LEG_LT);
  g.set(10, 20, LEG_DK);
  g.set(9, 19, LEG_LT);
  g.set(9, 20, LEG_DK);
  g.set(8, 20, LEG_LT);
  g.set(8, 21, LEG_LT);
  g.set(8, 22, LEG_DK);
  g.set(8, 23, LEG_DK);
  g.set(8, 24, LEG_DK);
  g.set(8, 25, LEG_DK);

  // Lower-right front spider leg: hip (20,19) -> knee (23,20) -> pointy tip (23,25)
  g.set(20, 18, LEG_DK);
  g.set(21, 19, LEG_DK);
  g.set(21, 20, LEG_DK);
  g.set(22, 19, LEG_LT);
  g.set(22, 20, LEG_DK);
  g.set(23, 20, LEG_LT);
  g.set(23, 21, LEG_DK);
  g.set(23, 22, LEG_DK);
  g.set(23, 23, LEG_DK);
  g.set(23, 24, LEG_DK);
  g.set(23, 25, LEG_DK);

  // Teal round spider hull body (#4a92a6, #32677c, #1e495a)
  fillEllipseHard(g, 15.5, 14.5, 7.0, 6.5, TEAL_MID);
  for (let y = 8; y <= 21; y++) {
    for (let x = 8; x <= 23; x++) {
      const dx = (x - 15.5) / 7.0;
      const dy = (y - 14.5) / 6.5;
      if (dx * dx + dy * dy > 1.0) continue;
      if (dx * 0.6 + dy * 0.7 < -0.3) {
        g.set(x, y, TEAL_HI);
      } else if (dx * 0.6 + dy * 0.7 > 0.25) {
        g.set(x, y, TEAL_DK);
      }
    }
  }

  // Singular circular eye in ==> plasma gun colors (#05070a, #0d1218, #263340, #3e5263)
  fillEllipseHard(g, 15.5, 14.5, 3.2, 3.2, GUN_CHARCOAL);
  for (let y = 11; y <= 18; y++) {
    for (let x = 12; x <= 19; x++) {
      const dx = x - 15.5;
      const dy = y - 14.5;
      const distSq = dx * dx + dy * dy;
      if (distSq > 10.24) continue;
      if (distSq > 5.0) {
        // Outer metallic rail-bezel ring
        g.set(x, y, dx * 0.6 + dy * 0.7 < 0.1 ? GUN_HI : GUN_EDGE);
      } else if (dx * 0.6 + dy * 0.7 > 0.7) {
        g.set(x, y, GUN_BLACK);
      }
    }
  }
  // Crisp gun-steel bevel glint on top-left of eye aperture
  g.set(14, 13, LEG_LT);
  g.set(14, 14, GUN_HI);

  applyOutline4(g);
  return g;
}

function drawZ4p(): PixelGrid {
  const g = createGrid32();
  const STEEL_LT = hex('#475569');
  const STEEL_MID = hex('#334155');
  const STEEL_DK = hex('#1e293b');
  const ORG_LT = hex('#f59e0b');
  const ORG_DK = hex('#d97706');
  const WHITE = hex('#ffffff');
  const STEM_SH = hex('#cbd5e1');
  const CYAN_BR = hex('#5eead4');
  const CYAN_DK = hex('#0d9488');

  // Thin white stems connecting two smaller diamond side pods cleanly into body
  g.rect(7, 18, 4, 2, WHITE);
  g.rect(7, 19, 4, 1, STEM_SH);
  g.rect(21, 18, 4, 2, WHITE);
  g.rect(21, 19, 4, 1, STEM_SH);

  // Two smaller diamond side pods with orange tops (5x5 at cx=6 and cx=25 -> 26x25 total with outline)
  const drawPod = (cx: number, cy: number) => {
    for (let dy = -2; dy <= 2; dy++) {
      const w = 2 - Math.abs(dy);
      for (let dx = -w; dx <= w; dx++) {
        let col = STEEL_MID;
        if (dy <= -1) col = dx <= 0 ? ORG_LT : ORG_DK;
        else if (dx > 0 || dy > 1) col = STEEL_DK;
        else if (dx < 0) col = STEEL_LT;
        g.set(cx + dx, cy + dy, col);
      }
    }
  };
  drawPod(6, 18);
  drawPod(25, 18);

  // White antenna with cyan tip at top (x: 15..16, y: 3..7)
  g.rect(15, 3, 2, 2, CYAN_BR);
  g.rect(15, 5, 2, 3, WHITE);
  g.set(16, 6, STEM_SH);

  // Central tower with orange stripes (x: 13..18, y: 8..13)
  g.rect(13, 8, 6, 6, STEEL_DK);
  g.rect(13, 8, 4, 1, STEEL_LT);
  g.rect(13, 9, 4, 1, ORG_LT);
  g.rect(17, 9, 2, 1, ORG_DK);
  g.rect(13, 11, 4, 1, ORG_LT);
  g.rect(17, 11, 2, 1, ORG_DK);

  // Dark steel diamond body centered on 15..16 (x: 9..22, y: 13..25)
  for (let dy = -6; dy <= 6; dy++) {
    const hw = 6 - Math.abs(dy);
    for (let dx = -hw; dx <= hw + 1; dx++) {
      const px = 15 + dx;
      const py = 19 + dy;
      let col = STEEL_MID;
      if (dx + dy < -1) col = STEEL_LT;
      else if (dx + dy > 1) col = STEEL_DK;
      g.set(px, py, col);
    }
  }
  // Center horizontal diamond ridge
  g.rect(10, 19, 12, 1, STEEL_LT);
  g.rect(16, 19, 6, 1, STEEL_DK);

  // Cyan glowing orb framed cleanly inside lower right facet (x: 16..18, y: 20..22)
  g.rect(16, 20, 3, 3, CYAN_DK);
  g.rect(16, 20, 2, 2, CYAN_BR);
  g.set(16, 20, WHITE);

  applyOutline4(g);
  return g;
}

// =============================================================================
// BADGE GENERATOR (40x40 rounded-square corner radius 4, bevel + outline)
// =============================================================================

function makeBadge40(icon: PixelGrid, badgeBaseHex: string): PixelGrid {
  const badge = new PixelGrid(40, 40);
  const baseCol = hex(badgeBaseHex);
  const lightEdge = shiftHex(badgeBaseHex, 28);
  const darkEdge = shiftHex(badgeBaseHex, -22);

  // Rounded-square mask for 40x40 with corner radius r = 4
  const inShape = (x: number, y: number): boolean => {
    if (x < 0 || x >= 40 || y < 0 || y >= 40) return false;
    const cx = x < 4 ? 4 : x > 35 ? 35 : x;
    const cy = y < 4 ? 4 : y > 35 ? 35 : y;
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= 16;
  };

  const isOutline = (x: number, y: number): boolean => {
    if (!inShape(x, y)) return false;
    return (
      !inShape(x - 1, y) ||
      !inShape(x + 1, y) ||
      !inShape(x, y - 1) ||
      !inShape(x, y + 1)
    );
  };

  const distToOutline = (x: number, y: number, dx: number, dy: number, maxSteps: number): number => {
    for (let s = 1; s <= maxSteps; s++) {
      if (!inShape(x + dx * s, y + dy * s) || isOutline(x + dx * s, y + dy * s)) {
        return s;
      }
    }
    return 99;
  };

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      if (!inShape(x, y)) continue;
      if (isOutline(x, y)) {
        badge.set(x, y, OUTLINE);
        continue;
      }

      const dTop = distToOutline(x, y, 0, -1, 3);
      const dLeft = distToOutline(x, y, -1, 0, 3);
      const dBottom = distToOutline(x, y, 0, 1, 4);
      const dRight = distToOutline(x, y, 1, 0, 4);

      const minTL = Math.min(dTop, dLeft);
      const minBR = Math.min(dBottom, dRight);

      // Lighter 2px top-left edge, darker 3px bottom-right edge
      if (minTL <= 2 && minBR <= 3) {
        // Diagonal bevel split at corners
        badge.set(x, y, minTL <= minBR - 1 ? lightEdge : darkEdge);
      } else if (minTL <= 2) {
        badge.set(x, y, lightEdge);
      } else if (minBR <= 3) {
        badge.set(x, y, darkEdge);
      } else {
        badge.set(x, y, baseCol);
      }
    }
  }

  // Centre 32x32 icon at (4, 4) with hard pixel copy
  for (let iy = 0; iy < 32; iy++) {
    for (let ix = 0; ix < 32; ix++) {
      const si = (iy * 32 + ix) * 4;
      if (icon.data[si + 3] === 255) {
        badge.set(ix + 4, iy + 4, [
          icon.data[si],
          icon.data[si + 1],
          icon.data[si + 2],
          255,
        ]);
      }
    }
  }

  return badge;
}

// =============================================================================
// AUDIT + 6x NEAREST-NEIGHBOR REVIEW SHEET
// =============================================================================

function saveGridPng(grid: PixelGrid, filePath: string): void {
  const canvas = grid.toCanvas();
  const buf = encodePng(canvas);
  fs.writeFileSync(filePath, buf);
}

interface AuditResult {
  id: string;
  colorCount: number;
  colors: string[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  semiAlphaCount: number;
  unoutlinedOpaquePixels: number;
}

function auditIcon(id: string, g: PixelGrid): AuditResult {
  const colors = new Set<string>();
  let minX = g.w;
  let maxX = -1;
  let minY = g.h;
  let maxY = -1;
  let semiAlphaCount = 0;
  let unoutlinedOpaquePixels = 0;

  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const i = (y * g.w + x) * 4;
      const a = g.data[i + 3];
      if (a !== 0 && a !== 255) semiAlphaCount++;
      if (a === 255) {
        const key = rgbKey(g.data[i], g.data[i + 1], g.data[i + 2]);
        colors.add(key);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        // Check that any opaque edge bordering transparency IS #302c2e
        if (key !== '#302c2e') {
          const neighbors = [
            [x - 1, y],
            [x + 1, y],
            [x, y - 1],
            [x, y + 1],
          ];
          for (const [nx, ny] of neighbors) {
            if (nx < 0 || nx >= g.w || ny < 0 || ny >= g.h) {
              unoutlinedOpaquePixels++;
              break;
            }
            if (g.data[(ny * g.w + nx) * 4 + 3] === 0) {
              unoutlinedOpaquePixels++;
              break;
            }
          }
        }
      }
    }
  }

  return {
    id,
    colorCount: colors.size,
    colors: Array.from(colors),
    minX,
    maxX,
    minY,
    maxY,
    width: maxX >= minX ? maxX - minX + 1 : 0,
    height: maxY >= minY ? maxY - minY + 1 : 0,
    semiAlphaCount,
    unoutlinedOpaquePixels,
  };
}

function buildReviewSheet6x(
  entries: Array<{ spec: UnitIconSpec; icon: PixelGrid; badge: PixelGrid }>
): PixelGrid {
  // Layout: 5 columns (Humanity top two rows, Machines bottom two rows)
  // Each cell is 40x40 at 1x -> 240x240 at 6x; 5 cols with 16px gaps -> 5*240 + 6*16 = 1296px wide
  // 4 sprite rows:
  //   Row 0: Humanity 32x32 icons (centred in 240x240 tile with dark subtle checkerboard)
  //   Row 1: Humanity 40x40 badges (240x240)
  //   Row 2: Machine 32x32 icons (centred in 240x240 tile)
  //   Row 3: Machine 40x40 badges (240x240)
  const SCALE = 6;
  const CELL = 40 * SCALE; // 240
  const GAP_X = 24;
  const GAP_Y = 24;
  const PAD = 30;
  const GROUP_GAP = 36;

  const width = PAD * 2 + 5 * CELL + 4 * GAP_X;
  const height = PAD * 2 + 4 * CELL + 2 * GAP_Y + GROUP_GAP;
  const sheet = new PixelGrid(width, height);
  sheet.fill(hex('#14161d'));

  const drawChecker = (ox: number, oy: number, wPx: number, hPx: number) => {
    const c1 = hex('#1d202a');
    const c2 = hex('#252936');
    for (let py = 0; py < hPx; py++) {
      for (let px = 0; px < wPx; px++) {
        const col = ((px >> 1) + (py >> 1)) % 2 === 0 ? c1 : c2;
        sheet.rect(ox + px * SCALE, oy + py * SCALE, SCALE, SCALE, col);
      }
    }
  };

  const blitScaled = (src: PixelGrid, ox: number, oy: number) => {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3] === 255) {
          sheet.rect(ox + x * SCALE, oy + y * SCALE, SCALE, SCALE, [
            src.data[i],
            src.data[i + 1],
            src.data[i + 2],
            255,
          ]);
        }
      }
    }
  };

  const groups: Array<{ items: typeof entries; baseY: number }> = [
    { items: entries.filter((e) => e.spec.faction === 'humanity'), baseY: PAD },
    {
      items: entries.filter((e) => e.spec.faction === 'machines'),
      baseY: PAD + 2 * CELL + GAP_Y + GROUP_GAP,
    },
  ];

  for (const grp of groups) {
    grp.items.forEach((item, colIdx) => {
      const cellX = PAD + colIdx * (CELL + GAP_X);
      const iconY = grp.baseY;
      const badgeY = grp.baseY + CELL + GAP_Y;

      // Checkerboard under both icon (32x32 centered at +4*6) and badge (40x40)
      drawChecker(cellX + 4 * SCALE, iconY + 4 * SCALE, 32, 32);
      blitScaled(item.icon, cellX + 4 * SCALE, iconY + 4 * SCALE);

      drawChecker(cellX, badgeY, 40, 40);
      blitScaled(item.badge, cellX, badgeY);
    });
  }

  return sheet;
}

const SPECS: UnitIconSpec[] = [
  { id: 'knight', label: 'Knight', faction: 'humanity', badgeBase: '#2f4a8a', draw: drawKnight },
  {
    id: 'barbarian',
    label: 'Barbarian',
    faction: 'humanity',
    badgeBase: '#6b3a22',
    draw: drawBarbarian,
  },
  {
    id: 'assassin',
    label: 'Assassin',
    faction: 'humanity',
    badgeBase: '#2a2f55',
    draw: drawAssassin,
  },
  { id: 'archer', label: 'Archer', faction: 'humanity', badgeBase: '#1f6b3a', draw: drawArcher },
  { id: 'mage', label: 'Mage', faction: 'humanity', badgeBase: '#5b2a8a', draw: drawMage },
  { id: 'e403', label: 'E-403', faction: 'machines', badgeBase: '#1c4350', draw: drawE403 },
  { id: 'rzr', label: 'RZR', faction: 'machines', badgeBase: '#1c4350', draw: drawRzr },
  { id: 'exe', label: '.EXE', faction: 'machines', badgeBase: '#3d3350', draw: drawExe },
  { id: 'strider', label: '==>', faction: 'machines', badgeBase: '#1e2a38', draw: drawStrider },
  { id: 'z4p', label: 'Z4P', faction: 'machines', badgeBase: '#1c4350', draw: drawZ4p },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

const built = SPECS.map((spec) => {
  const icon = spec.draw();
  const badge = makeBadge40(icon, spec.badgeBase);
  const iconFile = `icon_${spec.id}_32.png`;
  const badgeFile = `badge_${spec.id}_40.png`;
  saveGridPng(icon, path.join(OUT_DIR, iconFile));
  saveGridPng(badge, path.join(OUT_DIR, badgeFile));
  const audit = auditIcon(spec.id, icon);
  return { spec, icon, badge, audit, iconFile, badgeFile };
});

const reviewSheet = buildReviewSheet6x(built);
saveGridPng(reviewSheet, path.join(OUT_DIR, 'review_sheet_6x.png'));

const summary = built.map((b) => ({
  id: b.spec.id,
  label: b.spec.label,
  iconFile: b.iconFile,
  badgeFile: b.badgeFile,
  badgeBase: b.spec.badgeBase,
  colors: b.audit.colorCount,
  palette: b.audit.colors,
  bounds: `${b.audit.width}x${b.audit.height} (x:${b.audit.minX}..${b.audit.maxX}, y:${b.audit.minY}..${b.audit.maxY})`,
  semiAlphaCount: b.audit.semiAlphaCount,
  unoutlinedOpaquePixels: b.audit.unoutlinedOpaquePixels,
}));

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(summary, null, 2));

console.table(
  summary.map((s) => ({
    id: s.id,
    colors: s.colors,
    bounds: s.bounds,
    semiAlpha: s.semiAlphaCount,
    unoutlined: s.unoutlinedOpaquePixels,
  }))
);

for (const s of summary) {
  if (s.colors > 12) throw new Error(`${s.id} exceeds 12 colors (${s.colors})`);
  if (s.semiAlphaCount > 0) throw new Error(`${s.id} has semi-transparent pixels`);
  if (s.unoutlinedOpaquePixels > 0) {
    throw new Error(`${s.id} has ${s.unoutlinedOpaquePixels} unoutlined opaque edge pixels`);
  }
}

console.log(`Generated ${built.length} icons, ${built.length} badges, and review_sheet_6x.png in ${OUT_DIR}`);
