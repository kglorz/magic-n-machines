/**
 * Procedural Connected 2.5D Battlefield Outer Terrain Engine
 *
 * Renders the compact, continuous non-hex outer landscape surrounding the 7×10 pointy-top hex arena
 * in unified 2.5D top-down perspective (no hexes outside the playable 7×10 grid, no units):
 *
 * - Compact North & South Borders hugging the 7×10 hex board closely (zero hex coverage)
 * - West Zone: Castle Keep courtyard, center sandstone cobble road leading from the East Gatehouse
 *   to row 3, plus olive-moss courtyard gardens with bushes, flowers, stone curbs, and tiny critters
 * - Center Zone: Ashen Clearing outer rim (#3A3A42 ash, pebbles, faint ember specks) bridging biomes
 * - East Zone: Robot Crash Site outer scorched plateau (#1F3A40–#2C5258) packed with machine-unit-inspired
 *   robot scraps lying around the ground (E-403 petals, RZR saw-discs & dormant sirens, Strider leg blades,
 *   Z4P copper coils, UFO/glass shards, cables, and hairline teal sparks)
 */

import { ASH_PAL } from './ashenClearingTiles';
import { ENV_PAL } from './environmentTiles';
import { KEEP_PAL } from './castleKeepPieces';
import { CRASH_PIECE_PAL } from './robotCrashPieces';
import { CRASH_PAL } from './robotCrashSiteTiles';
import { ColorRGBA, PixelGrid, hex } from './pixel';

export const BATTLEFIELD_ORIGIN_X = 96;
export const BATTLEFIELD_ORIGIN_Y = 63;
export const BATTLEFIELD_W = 616;
export const BATTLEFIELD_H = 350;
export const BATTLEFIELD_MIRROR_SUM = 623;

export type MapSideLayout = 'castle_west' | 'machines_west';

const PITCH_X = 36;
const PITCH_Y = 31;

function detHash(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(salt + 1, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (n ^ (n >>> 16)) >>> 0;
}

/** Draws a tiny flat olive-moss shrub / fern cluster */
function drawGardenBush(g: PixelGrid, cx: number, cy: number, radius = 4): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius - 1; dx <= radius + 1; dx++) {
      const dist = (dx / (radius + 1)) ** 2 + (dy / radius) ** 2;
      if (dist > 1.0) continue;
      let col: ColorRGBA = ENV_PAL.oliveDark;
      if (dy < 0 && dx <= 0) col = ENV_PAL.oliveTuft;
      else if (dy <= 1 && dist < 0.72) col = ENV_PAL.oliveLight;
      else if (dy >= radius - 1) col = ENV_PAL.oliveRimDark;
      g.set(cx + dx, cy + dy, col);
    }
  }
}

/** Draws a tiny wildflower patch in cream, lilac, gold, or bluebell */
function drawFlowerCluster(
  g: PixelGrid,
  x: number,
  y: number,
  variant: 'cream' | 'gold' | 'lilac' | 'blue'
): void {
  const petal =
    variant === 'gold'
      ? KEEP_PAL.goldHi
      : variant === 'lilac'
        ? ENV_PAL.flowerCenter
        : variant === 'blue'
          ? KEEP_PAL.blueLight
          : ENV_PAL.flowerPetal;
  const center =
    variant === 'gold'
      ? KEEP_PAL.torchFlame
      : variant === 'cream'
        ? ENV_PAL.flowerCenter
        : KEEP_PAL.goldMid;

  g.set(x, y, ENV_PAL.oliveDark);
  g.set(x - 1, y, petal);
  g.set(x + 1, y, petal);
  g.set(x, y - 1, petal);
  g.set(x, y + 1, ENV_PAL.oliveTuft);
  g.set(x, y, center);
}

/** Tiny static garden critters (NO combat units — ambient 2-4px pixel wildlife) */
function drawGardenFrog(g: PixelGrid, x: number, y: number): void {
  g.rect(x - 2, y + 1, 6, 3, KEEP_PAL.stoneMid);
  g.rect(x - 1, y + 3, 4, 1, KEEP_PAL.stoneShadow);
  g.rect(x, y, 3, 2, ENV_PAL.oliveTuft);
  g.set(x, y - 1, ENV_PAL.oliveLight);
  g.set(x + 2, y - 1, ENV_PAL.oliveLight);
  g.set(x + 1, y + 1, ENV_PAL.flowerPetal);
}

function drawGardenButterfly(g: PixelGrid, x: number, y: number, gold = true): void {
  const wing = gold ? KEEP_PAL.goldHi : KEEP_PAL.blueLight;
  const edge = gold ? KEEP_PAL.goldMid : KEEP_PAL.blueMid;
  g.set(x - 1, y, wing);
  g.set(x - 1, y + 1, edge);
  g.set(x + 1, y, wing);
  g.set(x + 1, y + 1, edge);
  g.set(x, y, KEEP_PAL.outline);
  g.set(x, y + 1, KEEP_PAL.outline);
}

function drawGardenSnail(g: PixelGrid, x: number, y: number): void {
  g.rect(x - 1, y + 1, 4, 1, ENV_PAL.flowerPetal);
  g.rect(x, y - 1, 2, 2, KEEP_PAL.stoneLight);
  g.set(x + 1, y, KEEP_PAL.woodMid);
}

function drawGardenSongbird(g: PixelGrid, x: number, y: number): void {
  g.set(x, y, KEEP_PAL.woodMid);
  g.set(x + 1, y, KEEP_PAL.stoneLight);
  g.set(x + 1, y - 1, ENV_PAL.flowerPetal);
  g.set(x + 2, y - 1, KEEP_PAL.goldHi);
  g.set(x, y + 1, KEEP_PAL.stoneShadow);
}

/** Ground Scrap 1: Fallen E-403 curved armored petal plate */
function drawScrapE403Petal(g: PixelGrid, x: number, y: number, flipped = false): void {
  g.rect(x, y + 4, 9, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 8, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x, y, 6, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + (flipped ? 4 : 1), y, 3, 1, CRASH_PIECE_PAL.shellRim);
  g.rect(x + (flipped ? 1 : 5), y + 2, 3, 2, CRASH_PIECE_PAL.shellDark);
  g.set(x + (flipped ? 5 : 2), y + 2, CRASH_PIECE_PAL.voidCore);
}

/** Ground Scrap 2: Snapped ==> Strider sawblade-steel spider-leg spur */
function drawScrapStriderBlade(g: PixelGrid, x: number, y: number, dir: 1 | -1 = 1): void {
  g.rect(x - 1, y + 3, 11, 2, CRASH_PIECE_PAL.scorchDark);
  for (let i = 0; i < 8; i++) {
    const px = dir === 1 ? x + i : x + 7 - i;
    const py = y + Math.floor(i * 0.45);
    g.set(px, py, i < 3 ? CRASH_PIECE_PAL.sawBright : CRASH_PIECE_PAL.sawSteel);
    g.set(px, py + 1, CRASH_PIECE_PAL.shellDark);
  }
  g.rect(dir === 1 ? x : x + 6, y, 3, 2, CRASH_PIECE_PAL.shellMid);
}

/** Ground Scrap 3: Half-buried RZR saw-tooth disc + optional cracked dormant red siren cap */
function drawScrapRzrDisc(g: PixelGrid, x: number, y: number, withSiren = false): void {
  g.rect(x - 1, y + 3, 11, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y + 1, 9, 3, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 1, y, 7, 1, CRASH_PIECE_PAL.sawBright);
  g.set(x + 3, y, CRASH_PIECE_PAL.shellDark);
  g.set(x + 6, y, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 3, y + 2, 3, 2, CRASH_PIECE_PAL.voidCore);
  if (withSiren) {
    g.rect(x + 10, y + 1, 4, 3, CRASH_PIECE_PAL.sirenDark);
    g.set(x + 10, y + 1, CRASH_PIECE_PAL.shellRim);
  }
}

/** Ground Scrap 4: Fallen Z4P copper-wound induction spool / drone shell */
function drawScrapZ4pSpool(g: PixelGrid, x: number, y: number, sparking = false): void {
  g.rect(x, y + 3, 8, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 7, 3, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 1, y, 2, 3, CRASH_PIECE_PAL.copperLit);
  g.rect(x + 4, y, 2, 3, CRASH_PIECE_PAL.copperMid);
  g.set(x, y, CRASH_PIECE_PAL.shellRim);
  if (sparking) {
    g.set(x + 7, y + 1, CRASH_PIECE_PAL.tealDim);
    g.set(x + 8, y + 1, CRASH_PIECE_PAL.tealGlow);
  }
}

/** Ground Scrap 5: Cracked UFO / .exe glass shard & scattered metallic bolts */
function drawScrapGlassAndBolts(g: PixelGrid, x: number, y: number): void {
  g.rect(x, y + 2, 6, 2, CRASH_PIECE_PAL.scorchDark);
  g.rect(x, y, 5, 2, CRASH_PIECE_PAL.shellMid);
  g.set(x + 1, y, CRASH_PIECE_PAL.tealDim);
  g.set(x + 2, y, CRASH_PIECE_PAL.tealGlow);
  g.set(x + 6, y + 2, CRASH_PIECE_PAL.sawBright);
  g.set(x - 2, y + 3, CRASH_PIECE_PAL.copperLit);
}

/** Ground Scrap 6: Frayed copper wiring & bolt cluster */
function drawScrapCopperCables(g: PixelGrid, x: number, y: number, len = 10): void {
  for (let i = 0; i < len; i++) {
    const yy = y + Math.round(Math.sin(i * 0.7));
    g.set(x + i, yy, i % 2 === 0 ? CRASH_PIECE_PAL.copperLit : CRASH_PIECE_PAL.copperMid);
    if (i % 3 === 0) g.set(x + i, yy + 1, CRASH_PIECE_PAL.scorchDark);
  }
}

/** Broken Unit Wreck 1: Cracked & half-buried E-403 petal-shell knight (dead T-visor, splayed petals) */
function drawBrokenE403Wreck(g: PixelGrid, x: number, y: number): void {
  // Ground contact scorch shadow
  g.rect(x + 1, y + 12, 20, 4, CRASH_PIECE_PAL.scorchDark);
  g.rect(x + 3, y + 14, 16, 2, CRASH_PIECE_PAL.tealGround);

  // Splayed open left & right detached armor petals resting in dark teal dirt
  g.rect(x, y + 9, 6, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x, y + 9, 4, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 16, y + 10, 6, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 17, y + 10, 3, 2, CRASH_PIECE_PAL.shellLit);

  // Tilted rounded orb shell body (E-403 silhouette)
  for (let dy = 0; dy < 12; dy++) {
    const hw = dy < 3 ? 4 + dy : dy > 9 ? 7 - (dy - 9) * 2 : 7;
    for (let dx = -hw; dx <= hw; dx++) {
      // Cracked open top-right crown wedge revealing dark #16142A core
      if (dy <= 4 && dx >= 2) {
        g.set(x + 11 + dx, y + dy + 1, CRASH_PIECE_PAL.voidCore);
        continue;
      }
      let col: ColorRGBA = CRASH_PIECE_PAL.shellLit;
      if (dy <= 2 && dx < 1) col = CRASH_PIECE_PAL.shellRim;
      else if (dy <= 5 && dx < 3) col = CRASH_PIECE_PAL.shellHi;
      else if (dx > 3 || dy >= 10) col = CRASH_PIECE_PAL.shellMid;
      if (dx === -2 || dx === 3) col = CRASH_PIECE_PAL.shellDark; // petal hinge seam
      g.set(x + 11 + dx, y + dy + 1, col);
    }
  }
  // Exposed copper wire dangling out of top-right crack
  g.set(x + 14, y + 2, CRASH_PIECE_PAL.copperLit);
  g.set(x + 15, y + 3, CRASH_PIECE_PAL.copperMid);

  // Signature E-403 T-shaped dark visor with 1 faint dying teal optic
  g.rect(x + 7, y + 6, 7, 2, CRASH_PIECE_PAL.voidCore);
  g.rect(x + 10, y + 8, 2, 4, CRASH_PIECE_PAL.voidCore);
  g.set(x + 8, y + 7, CRASH_PIECE_PAL.tealDim);
  g.set(x + 9, y + 7, CRASH_PIECE_PAL.tealGlow);
}

/** Broken Unit Wreck 2: Slumped RZR saw-core droid with jammed sawblade & cracked dormant red siren */
function drawBrokenRzrWreck(g: PixelGrid, x: number, y: number): void {
  // Scorch contact shadow
  g.rect(x + 1, y + 13, 20, 4, CRASH_PIECE_PAL.scorchDark);

  // Lower slumped chassis thruster base half-buried
  g.rect(x + 5, y + 10, 12, 4, CRASH_PIECE_PAL.shellMid);
  g.rect(x + 12, y + 10, 5, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 6, y + 9, 8, 2, CRASH_PIECE_PAL.shellLit);

  // Jammed tilted RZR circular sawblade steel disc sticking out of middle torso
  g.rect(x + 2, y + 7, 17, 3, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 3, y + 6, 13, 2, CRASH_PIECE_PAL.sawBright);
  g.set(x + 1, y + 8, CRASH_PIECE_PAL.sawBright); // jagged saw teeth
  g.set(x + 5, y + 6, CRASH_PIECE_PAL.shellDark);
  g.set(x + 11, y + 6, CRASH_PIECE_PAL.shellDark);
  g.set(x + 18, y + 9, CRASH_PIECE_PAL.sawSteel);
  g.set(x + 18, y + 12, CRASH_PIECE_PAL.tealGlow); // 1px dying thruster spark

  // Upper chassis tilted left + cracked dormant red police siren dome on top
  g.rect(x + 5, y + 2, 11, 5, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 5, y + 2, 7, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 13, y + 3, 3, 4, CRASH_PIECE_PAL.shellDark);
  // Dormant cracked red siren beacon
  g.rect(x + 8, y, 5, 3, CRASH_PIECE_PAL.sirenDark);
  g.set(x + 9, y, CRASH_PIECE_PAL.shellRim);
  g.set(x + 11, y + 1, CRASH_PIECE_PAL.voidCore); // crack across siren
}

/** Broken Unit Wreck 3: Collapsed ==> Strider spider-tank with snapped steel legs & leaked plasma rig */
function drawBrokenStriderWreck(g: PixelGrid, x: number, y: number): void {
  // Scorch crater beneath collapsed walker
  g.rect(x + 2, y + 11, 24, 5, CRASH_PIECE_PAL.scorchDark);

  // Buckled / snapped sawblade-steel spider legs splayed out (left tall knee broken, right leg bent flat)
  // Left rear tall knee arch snapped mid-air
  g.rect(x + 2, y + 6, 2, 7, CRASH_PIECE_PAL.sawSteel);
  g.rect(x + 3, y + 4, 4, 2, CRASH_PIECE_PAL.sawBright);
  g.set(x + 6, y + 5, CRASH_PIECE_PAL.shellDark);
  // Front-left splayed foot blade
  g.rect(x + 5, y + 12, 5, 2, CRASH_PIECE_PAL.sawSteel);
  // Right buckled/severed spider leg lying in dirt
  g.rect(x + 20, y + 9, 5, 2, CRASH_PIECE_PAL.sawBright);
  g.rect(x + 23, y + 11, 4, 3, CRASH_PIECE_PAL.sawSteel);

  // Low-slung chevron hull belly-down in scorch earth
  g.rect(x + 7, y + 8, 15, 5, CRASH_PIECE_PAL.shellMid);
  g.rect(x + 8, y + 8, 11, 2, CRASH_PIECE_PAL.shellHi);
  g.rect(x + 18, y + 9, 4, 4, CRASH_PIECE_PAL.shellDark);
  g.rect(x + 10, y + 10, 6, 1, CRASH_PIECE_PAL.tealDim); // dim hull stripe

  // Upper turret pylon & cracked landscape plasma glass rig + tilted dark railgun nose
  g.rect(x + 11, y + 4, 8, 4, CRASH_PIECE_PAL.shellLit);
  g.rect(x + 12, y + 5, 5, 2, CRASH_PIECE_PAL.voidCore); // cracked empty plasma glass
  g.set(x + 13, y + 6, CRASH_PIECE_PAL.tealGlow); // leaked plasma droplet
  g.rect(x + 18, y + 5, 7, 2, CRASH_PIECE_PAL.voidCore); // dead dark railgun barrel
  g.set(x + 19, y + 4, CRASH_PIECE_PAL.shellRim);
  g.rect(x + 10, y + 7, 3, 2, CRASH_PIECE_PAL.copperLit); // coil pod
}

const TECH_PAL = {
  concreteDark: hex('#18202A'),
  concreteMid: hex('#24303F'),
  concreteLit: hex('#334358'),
  concreteHi: hex('#475B76'),
  steelDark: hex('#142630'),
  steelMid: hex('#1F3947'),
  steelLit: hex('#2D5063'),
  steelHi: hex('#41738D'),
  steelRim: hex('#6BB2C4'),
  girdSteel: hex('#64748B'),
  girdBright: hex('#94A3B8'),
  hazardAmber: hex('#D97706'),
  hazardDark: hex('#181E24'),
  voidWindow: hex('#10121C'),
  serverLedCyan: hex('#2EE6D0'),
  serverLedTeal: hex('#14B8A6'),
  serverLedDim: hex('#0F766E'),
  beaconRed: hex('#EF4444'),
  beaconDim: hex('#7F1D1D'),
  copperWire: hex('#B45309'),
  copperBright: hex('#F59E0B'),
  pipeDark: hex('#192A33'),
  pipeLit: hex('#3E5A69'),
};

/**
 * 2.5D North-East Tech Building & Factory Bastion
 * Mirrors the Castle NW Corner Tower & North Rampart Wall
 * Footprint: x = 480..594, y = 14..68 with connected concrete blast rampart x = 414..484, y = 34..52
 */
function drawNorthTechBuildingBastion(g: PixelGrid): void {
  // 1. Connected North Concrete Blast Rampart (x = 414..484, y = 36..52, safely north of hexes y >= 65)
  // Mirrors keep_straight_wall & ramparts on castle side
  for (let x = 414; x <= 484; x++) {
    g.rect(x, 48, 1, 4, TECH_PAL.concreteDark);
    g.rect(x, 44, 1, 4, TECH_PAL.concreteMid);
    g.rect(x, 40, 1, 4, TECH_PAL.concreteLit);
    g.set(x, 39, TECH_PAL.concreteHi);
    if (x % 18 < 3) {
      g.rect(x, 38, 2, 13, TECH_PAL.steelDark);
      g.rect(x, 37, 2, 2, TECH_PAL.steelRim);
      g.set(x + 1, 44, TECH_PAL.steelHi);
    } else if (x % 6 === 0) {
      g.set(x, 41, TECH_PAL.girdSteel);
      g.set(x, 46, TECH_PAL.steelDark);
    }
  }

  // 2. Main 2.5D Factory Monolith / Relay Building (x = 484..592, y = 14..68)
  const bx = 484;
  const bw = 108; // spans to 592

  // Ground contact scorch & concrete plinth
  g.rect(bx - 2, 60, bw + 6, 8, CRASH_PIECE_PAL.scorchDark);
  g.rect(bx, 52, bw + 2, 10, TECH_PAL.concreteDark);
  g.rect(bx + 2, 48, bw - 2, 5, TECH_PAL.concreteMid);
  g.rect(bx + 4, 46, bw - 6, 2, TECH_PAL.concreteLit);

  // 2.5D Slanted Industrial Roof Deck (y = 16..30)
  for (let y = 16; y <= 30; y++) {
    const t = (y - 16) / 14;
    const rx0 = Math.round(bx + 8 + t * 4);
    const rx1 = Math.round(bx + bw - 4);
    for (let x = rx0; x <= rx1; x++) {
      let col = TECH_PAL.steelLit;
      if (y === 16 || x === rx0) col = TECH_PAL.steelRim;
      else if (y <= 20) col = TECH_PAL.steelHi;
      else if ((x - bx) % 12 === 0) col = TECH_PAL.steelDark;
      g.set(x, y, col);
    }
  }

  // Industrial Exhaust Turbine Housing on roof (x = 512..532, y = 10..22)
  g.rect(512, 12, 20, 10, TECH_PAL.steelMid);
  g.rect(514, 10, 16, 3, TECH_PAL.steelHi);
  g.rect(516, 14, 12, 6, TECH_PAL.voidWindow);
  g.line(518, 16, 526, 18, TECH_PAL.girdSteel);
  g.line(526, 16, 518, 18, TECH_PAL.girdSteel);
  g.set(522, 17, TECH_PAL.serverLedCyan);

  // Primary Vertical Building Drop Face (y = 30..48, x = 490..590)
  g.rect(bx + 6, 30, bw - 8, 18, TECH_PAL.steelMid);
  g.rect(bx + 8, 30, bw - 12, 3, TECH_PAL.steelLit);

  // Recessed Server Banks & Void Windows with cyan/teal telemetry dots
  const serverBays = [
    { x: bx + 12, w: 14 },
    { x: bx + 32, w: 16 },
    { x: bx + 54, w: 18 },
    { x: bx + 78, w: 18 },
  ];
  for (const bay of serverBays) {
    g.rect(bay.x, 34, bay.w, 10, TECH_PAL.voidWindow);
    g.rect(bay.x + 1, 33, bay.w - 2, 1, TECH_PAL.steelDark);
    for (let colX = bay.x + 2; colX < bay.x + bay.w - 2; colX += 3) {
      g.set(colX, 36, TECH_PAL.serverLedCyan);
      g.set(colX, 39, TECH_PAL.serverLedTeal);
      g.set(colX, 41, TECH_PAL.serverLedDim);
    }
  }

  // Hazard stripe loading bay lintel (x = 556..584, y = 44..47)
  for (let x = 556; x <= 584; x++) {
    const isAmber = (x + 44) % 6 < 3;
    g.rect(x, 44, 1, 3, isAmber ? TECH_PAL.hazardAmber : TECH_PAL.hazardDark);
  }

  // Broken / Sheared Western Wall with dangling copper conduits (x = 482..492, y = 22..46)
  g.rect(482, 26, 6, 18, TECH_PAL.steelDark);
  g.line(484, 28, 478, 36, TECH_PAL.girdSteel);
  g.line(485, 29, 479, 37, TECH_PAL.girdBright);
  g.line(486, 32, 480, 42, TECH_PAL.copperWire);
  g.set(479, 43, TECH_PAL.copperBright);
  g.set(481, 41, TECH_PAL.serverLedCyan);

  // Heavy Communications & Radar Lattice Mast (x = 572..576, y = 4..20)
  g.line(574, 4, 574, 20, TECH_PAL.girdBright);
  g.line(572, 10, 576, 10, TECH_PAL.girdSteel);
  g.line(572, 15, 576, 15, TECH_PAL.girdSteel);
  g.line(572, 10, 576, 15, TECH_PAL.girdSteel);
  g.line(576, 10, 572, 15, TECH_PAL.girdSteel);
  g.rect(573, 2, 3, 3, TECH_PAL.beaconRed);
  g.set(574, 1, TECH_PAL.serverLedCyan);
}

/**
 * 2.5D South-East Heavy Reactor Silo & Power Complex
 * Mirrors the Castle SW Corner Tower & South Rampart Wall
 * Footprint: x = 496..594, y = 264..334 with connected concrete blast rampart x = 414..496, y = 296..322
 */
function drawSouthReactorSiloComplex(g: PixelGrid): void {
  // 1. Connected South Concrete Blast Rampart (x = 414..496, y = 296..322, safely south of hexes y <= 294)
  // Mirrors keep_straight_wall & ramparts on castle side
  for (let x = 414; x <= 496; x++) {
    g.rect(x, 298, 1, 4, TECH_PAL.concreteDark);
    g.rect(x, 302, 1, 4, TECH_PAL.concreteMid);
    g.rect(x, 306, 1, 4, TECH_PAL.concreteLit);
    g.set(x, 297, TECH_PAL.concreteHi);
    if (x % 18 < 3) {
      g.rect(x, 296, 2, 14, TECH_PAL.steelDark);
      g.rect(x, 295, 2, 2, TECH_PAL.steelRim);
      g.set(x + 1, 304, TECH_PAL.steelHi);
    } else if (x % 6 === 0) {
      g.set(x, 300, TECH_PAL.girdSteel);
      g.set(x, 308, TECH_PAL.steelDark);
    }
  }

  // 2. Attached Generator Substation & Crumpled Bulkhead (x = 496..526, y = 278..328)
  g.rect(494, 282, 34, 42, TECH_PAL.steelMid);
  g.rect(496, 280, 30, 3, TECH_PAL.steelHi);
  g.rect(494, 280, 2, 44, TECH_PAL.steelRim);
  g.rect(502, 292, 18, 26, TECH_PAL.voidWindow);
  for (let dy = 0; dy < 20; dy++) {
    const dx = Math.round(dy * 0.4);
    g.rect(500 + dx, 296 + dy, 4, 2, TECH_PAL.steelLit);
    g.set(500 + dx, 296 + dy, TECH_PAL.steelRim);
  }
  g.rect(496, 318, 24, 3, TECH_PAL.pipeDark);
  g.rect(496, 319, 22, 1, TECH_PAL.pipeLit);
  g.set(514, 321, TECH_PAL.serverLedCyan);

  // 3. Massive 2.5D Cylindrical Coolant Reactor Silo (x = 524..588, y = 268..332)
  const scx = 556;
  const srx = 32;

  g.ellipse(scx, 326, srx + 4, 7, CRASH_PIECE_PAL.scorchDark, true);

  for (let y = 278; y <= 324; y++) {
    for (let dx = -srx; dx <= srx; dx++) {
      const rel = dx / srx;
      const x = scx + dx;
      let col = TECH_PAL.steelMid;
      if (rel < -0.85) col = TECH_PAL.steelDark;
      else if (rel < -0.45) col = TECH_PAL.steelLit;
      else if (rel < -0.15) col = TECH_PAL.steelHi;
      else if (rel > 0.45) col = TECH_PAL.steelDark;
      g.set(x, y, col);
    }
  }

  for (const ry of [288, 302, 316]) {
    for (let dx = -srx; dx <= srx; dx++) {
      const x = scx + dx;
      const isRivet = (dx + srx) % 7 === 0;
      g.set(x, ry, isRivet ? TECH_PAL.steelRim : TECH_PAL.steelDark);
      g.set(x, ry + 1, TECH_PAL.steelMid);
    }
  }

  for (let dy = -6; dy <= 4; dy++) {
    for (let dx = -srx + 1; dx <= srx - 1; dx++) {
      const dist = (dx / (srx - 1)) ** 2 + (dy / 5) ** 2;
      if (dist <= 1.0) {
        let col = TECH_PAL.steelLit;
        if (dy < -2) col = TECH_PAL.steelRim;
        else if (dy < 1 && dx < 0) col = TECH_PAL.steelHi;
        else if (dist > 0.8) col = TECH_PAL.steelDark;
        g.set(scx + dx, 274 + dy, col);
      }
    }
  }
  g.ellipse(scx - 4, 273, 7, 3, TECH_PAL.steelDark);
  g.set(scx - 4, 273, TECH_PAL.steelRim);

  for (let x = 522; x <= 590; x++) {
    const isAmber = (x + 294) % 6 < 3;
    g.set(x, 294, TECH_PAL.girdBright);
    g.set(x, 295, TECH_PAL.steelDark);
    g.set(x, 296, isAmber ? TECH_PAL.hazardAmber : TECH_PAL.hazardDark);
    g.set(x, 297, TECH_PAL.steelDark);
  }

  g.rect(532, 304, 12, 10, TECH_PAL.voidWindow);
  g.rect(534, 306, 8, 6, TECH_PAL.serverLedDim);
  g.line(535, 308, 541, 308, TECH_PAL.serverLedCyan);
  g.line(536, 310, 540, 310, TECH_PAL.serverLedTeal);
  g.set(533, 305, TECH_PAL.copperBright);
  g.set(543, 313, TECH_PAL.copperWire);
}

/**
 * Massive Continuous Machine Scraps Dump & Industrial Flank Wall
 * Runs along the entire East flank (x = 528..596, y = 56..276)
 * Frames the Time Portal (x = 475..603, y = 108..236)
 * Creates an unbroken, solid, concrete-like technological fortress flank mirroring the Castle Keep Wall
 */
function drawEastFlankMachineDumpWall(g: PixelGrid): void {
  // 1. Upper Sector Scrap Bastion (y = 54..114, connecting North Building down to Time Portal)
  for (let y = 56; y <= 112; y++) {
    const x0 = 532 + Math.round(Math.sin(y * 0.15) * 4);
    for (let x = x0; x <= 594; x++) {
      const h = detHash(x, y, 99);
      let col = TECH_PAL.concreteMid;
      if (y === 56 || x === x0) col = TECH_PAL.steelRim;
      else if (x < x0 + 4) col = TECH_PAL.steelHi;
      else if ((x + y) % 14 === 0) col = TECH_PAL.steelDark;
      else if (h % 13 === 0) col = TECH_PAL.concreteLit;
      else if (h % 17 === 0) col = TECH_PAL.girdSteel;
      else if (h % 37 === 0) col = TECH_PAL.copperWire;
      g.set(x, y, col);
    }
  }

  // Giant industrial cogwheel in upper scrap dump (x = 546, y = 84, radius 8)
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const dist = dx * dx + dy * dy;
      if (dist <= 64) {
        let col = dist > 45 ? CRASH_PIECE_PAL.sawBright : CRASH_PIECE_PAL.sawSteel;
        if (dist < 12) col = CRASH_PIECE_PAL.voidCore;
        else if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) {
          if (dist > 12 && dist < 45) col = CRASH_PIECE_PAL.sawSteel;
        }
        g.set(546 + dx, 84 + dy, col);
      }
    }
  }

  // Steel retaining I-beams driving into ground
  for (const bx of [534, 552, 574]) {
    g.rect(bx, 62, 3, 44, TECH_PAL.steelDark);
    g.rect(bx + 1, 62, 1, 44, TECH_PAL.girdBright);
    g.rect(bx - 1, 102, 5, 4, TECH_PAL.concreteLit);
  }

  // 2. Retaining Bulkhead Wall behind & flanking the Time Portal (x = 560..596, y = 108..236)
  for (let y = 108; y <= 236; y++) {
    for (let x = 562; x <= 594; x++) {
      const isSeamY = y % 16 === 0;
      const isSeamX = (x - 562) % 12 === 0;
      if (isSeamY || isSeamX) {
        g.set(x, y, TECH_PAL.steelDark);
      } else {
        const h = detHash(x, y, 143);
        let col = TECH_PAL.steelMid;
        if (x === 563) col = TECH_PAL.steelRim;
        else if (x <= 566) col = TECH_PAL.steelHi;
        else if (h % 9 === 0) col = TECH_PAL.steelLit;
        else if (h % 23 === 0) col = TECH_PAL.concreteLit;
        else if (h % 41 === 0) col = TECH_PAL.copperWire;
        g.set(x, y, col);
      }
    }
  }

  // Massive vertical conduit line running down portal retaining wall (x = 568..571, y = 112..232)
  g.rect(568, 112, 4, 120, TECH_PAL.pipeDark);
  g.rect(569, 112, 2, 120, TECH_PAL.pipeLit);
  for (let py = 118; py < 232; py += 18) {
    g.rect(567, py, 6, 2, TECH_PAL.steelRim);
    g.set(570, py + 3, TECH_PAL.serverLedCyan);
  }

  // 3. Lower Sector Scrap Dump (y = 222..278, connecting Time Portal down to South Reactor)
  for (let y = 222; y <= 276; y++) {
    const x0 = 530 + Math.round(Math.cos(y * 0.12) * 4);
    for (let x = x0; x <= 594; x++) {
      const h = detHash(x, y, 187);
      let col = TECH_PAL.steelMid;
      if (y === 276 || x === x0) col = TECH_PAL.steelRim;
      else if (x < x0 + 4) col = TECH_PAL.steelHi;
      else if ((x - y) % 11 === 0) col = TECH_PAL.steelDark;
      else if (h % 11 === 0) col = TECH_PAL.concreteLit;
      else if (h % 19 === 0) col = TECH_PAL.girdSteel;
      else if (h % 29 === 0) col = TECH_PAL.copperWire;
      g.set(x, y, col);
    }
  }

  // Colossal industrial gear in lower dump (x = 544, y = 246, radius 10)
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      const dist = dx * dx + dy * dy;
      if (dist <= 100) {
        let col = dist > 70 ? CRASH_PIECE_PAL.sawBright : CRASH_PIECE_PAL.sawSteel;
        if (dist < 18) col = CRASH_PIECE_PAL.voidCore;
        else if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) {
          if (dist > 18 && dist < 70) col = CRASH_PIECE_PAL.sawSteel;
        }
        g.set(544 + dx, 246 + dy, col);
      }
    }
  }

  // Overturned mech torso shell with exposed void ribcage (x = 556..586, y = 230..254)
  g.rect(556, 232, 28, 20, TECH_PAL.concreteDark);
  g.rect(558, 230, 24, 4, TECH_PAL.steelRim);
  g.rect(560, 234, 20, 14, TECH_PAL.voidWindow);
  for (let ribX = 562; ribX <= 578; ribX += 4) {
    g.line(ribX, 235, ribX, 247, TECH_PAL.girdBright);
    g.set(ribX + 1, 241, TECH_PAL.copperBright);
  }

  for (const bx of [532, 550, 572]) {
    g.rect(bx, 224, 3, 48, TECH_PAL.steelDark);
    g.rect(bx + 1, 224, 1, 48, TECH_PAL.girdBright);
    g.rect(bx - 1, 268, 5, 4, TECH_PAL.concreteLit);
  }
}

/**
 * Renders the unified 616×350 connected outer terrain canvas (behind the 7×10 hex board & keep).
 * Compact north & south borders hug the playable hex board without covering any hexes.
 */
export function buildBattlefieldOuterTerrainGrid(): PixelGrid {
  const g = new PixelGrid(BATTLEFIELD_W, BATTLEFIELD_H);
  g.fill(hex('#0D0E14'));

  // 1. Compact 2.5D Battlefield Ground Slab Bounds (+10px north breathing room, wide enough for 128×128 portal)
  const leftEdge = 24;
  const rightEdge = 598;
  const topEdge = 22;
  const botEdge = 332;

  // Draw outer 2.5D cliff skirt underneath ground plateau (clean rectangular slab perimeter)
  for (let y = topEdge; y <= botEdge + 8; y++) {
    const isSkirt = y > botEdge;
    for (let x = leftEdge; x <= rightEdge; x++) {
      const h = detHash(x, y, 11);

      // Biome horizontal blend zones matching the 7×10 board columns
      // (col 2 fade_ash transitions around x = 199..210; col 7 crash_fade transitions around x = 372..398)
      let biome: 'castle' | 'ash' | 'crash' = 'castle';
      const jitter = ((h & 7) - 3) * 3;
      if (x + jitter >= 398) biome = 'crash';
      else if (x + jitter >= 200) biome = 'ash';

      if (isSkirt) {
        if (y === botEdge + 8) {
          g.set(
            x,
            y,
            biome === 'crash'
              ? CRASH_PAL.scorchRimDark
              : biome === 'ash'
                ? ASH_PAL.sootDark
                : ENV_PAL.oliveRimDark
          );
        } else if (biome === 'castle') {
          g.set(x, y, y < botEdge + 4 ? ENV_PAL.oliveDark : ENV_PAL.oliveRimDark);
        } else if (biome === 'ash') {
          g.set(x, y, y < botEdge + 4 ? ASH_PAL.ashDark : ASH_PAL.sootDark);
        } else {
          g.set(x, y, y < botEdge + 4 ? CRASH_PAL.tealDark : CRASH_PAL.scorchRimDark);
        }
        continue;
      }

      // Soft outline-free outer 1px bevel along flat rectangular edges
      const isTopRim = y === topEdge;
      const isSideRim = x === leftEdge || x === rightEdge;
      if (isTopRim || isSideRim) {
        g.set(
          x,
          y,
          biome === 'crash'
            ? CRASH_PAL.scorchRimDark
            : biome === 'ash'
              ? ASH_PAL.sootDark
              : ENV_PAL.oliveRimDark
        );
        continue;
      }

      // Interior non-hex surface texture by biome
      if (biome === 'castle') {
        let col: ColorRGBA = ENV_PAL.oliveMid;
        if (y <= topEdge + 3) col = ENV_PAL.oliveDark;
        else if (h % 19 === 0) col = ENV_PAL.oliveLight;
        else if (h % 13 === 0) col = ENV_PAL.oliveDark;
        else if (h % 47 === 0) col = ENV_PAL.oliveTuft;
        g.set(x, y, col);
      } else if (biome === 'ash') {
        let col: ColorRGBA = ASH_PAL.ashMid;
        if (y <= topEdge + 3) col = ASH_PAL.ashDark;
        else if (h % 11 === 0) col = ASH_PAL.ashSoftDark;
        else if (h % 17 === 0) col = ASH_PAL.ashLight;
        else if (h % 31 === 0) col = ASH_PAL.ashPale;
        else if (h % 53 === 0) col = ASH_PAL.sootDark;
        else if (h % 211 === 0 && y < 53) col = ASH_PAL.emberDim;
        else if (h % 337 === 0 && y > 286) col = ASH_PAL.emberDot;
        g.set(x, y, col);
      } else {
        let col: ColorRGBA = CRASH_PAL.tealMid;
        if (y <= topEdge + 3 || x >= rightEdge - 3) col = CRASH_PAL.tealDark;
        else if (h % 15 === 0) col = CRASH_PAL.tealLight;
        else if (h % 13 === 0) col = CRASH_PAL.tealDark;
        else if (h % 41 === 0) col = CRASH_PAL.scorchRimDark;
        g.set(x, y, col);
      }
    }
  }

  // 2. Center Cobblestone Gatehouse Road (row 3 center y = 179: y = 165..194)
  const roadTop = 165;
  const roadBot = 194;
  for (let y = roadTop; y <= roadBot; y++) {
    for (let x = 58; x <= 122; x++) {
      if (y === roadTop || y === roadBot) {
        g.set(x, y, KEEP_PAL.stoneShadow);
      } else if (y === roadTop + 1 || y === roadBot - 1) {
        g.set(x, y, x % 6 === 0 ? KEEP_PAL.stoneShadow : KEEP_PAL.stoneLight);
      } else if (y === roadTop + 2 || y === roadBot - 2) {
        g.set(x, y, KEEP_PAL.stoneShadow);
      } else {
        const rowBlock = Math.floor((y - roadTop) / 5);
        const isHSeam = (y - roadTop) % 5 === 0;
        const isVSeam = (x + rowBlock * 4) % 8 === 0;
        if (isHSeam || isVSeam) {
          g.set(x, y, KEEP_PAL.stoneShadow);
        } else {
          const h = detHash(x, y, 77);
          let col: ColorRGBA = KEEP_PAL.stoneMid;
          if (h % 7 === 0) col = KEEP_PAL.stoneLight;
          else if (h % 11 === 0) col = KEEP_PAL.stoneShadow;
          g.set(x, y, col);
        }
      }
    }
  }
  // Gold road lantern/curb studs framing entrance to row 3
  for (const bx of [70, 92]) {
    for (const by of [roadTop - 1, roadBot - 1]) {
      g.rect(bx, by, 3, 3, KEEP_PAL.goldMid);
      g.set(bx, by, KEEP_PAL.goldHi);
    }
  }

  // 3. Castle Courtyard Gardens (tucked cleanly between left keep wall & col 0 hexes + north/south terraces)
  for (let y = 56; y <= 161; y += 6) {
    g.rect(65, y, 2, 4, KEEP_PAL.stoneShadow);
    g.set(65, y, KEEP_PAL.stoneMid);
  }
  for (let y = 199; y <= 293; y += 6) {
    g.rect(65, y, 2, 4, KEEP_PAL.stoneShadow);
    g.set(65, y, KEEP_PAL.stoneMid);
  }

  const bushCoords: Array<[number, number, number]> = [
    [76, 62, 4],
    [82, 95, 5],
    [75, 126, 4],
    [90, 152, 4],
    [136, 56, 3],
    [174, 57, 3],
    [79, 208, 4],
    [75, 238, 5],
    [86, 268, 4],
    [76, 289, 3],
  ];
  for (const [bx, by, br] of bushCoords) {
    drawGardenBush(g, bx, by, br);
  }

  const flowers: Array<[number, number, 'cream' | 'gold' | 'lilac' | 'blue']> = [
    [91, 59, 'cream'],
    [77, 81, 'gold'],
    [92, 108, 'lilac'],
    [87, 134, 'blue'],
    [77, 152, 'cream'],
    [118, 57, 'gold'],
    [156, 57, 'lilac'],
    [186, 58, 'cream'],
    [92, 206, 'blue'],
    [78, 224, 'cream'],
    [90, 248, 'gold'],
    [77, 260, 'lilac'],
    [90, 284, 'cream'],
    [164, 306, 'gold'],
    [180, 312, 'blue'],
  ];
  for (const [fx, fy, fcol] of flowers) {
    drawFlowerCluster(g, fx, fy, fcol);
  }

  for (const [px, py] of [
    [84, 73],
    [88, 118],
    [83, 144],
    [85, 231],
    [89, 257],
    [156, 310],
  ]) {
    g.rect(px, py, 3, 2, KEEP_PAL.stoneMid);
    g.set(px, py, KEEP_PAL.stoneLight);
    g.set(px + 2, py + 1, KEEP_PAL.stoneShadow);
  }

  drawGardenFrog(g, 82, 217);
  drawGardenButterfly(g, 86, 114, true);
  drawGardenButterfly(g, 174, 303, false);
  drawGardenSnail(g, 87, 277);
  drawGardenSongbird(g, 154, 300);

  // 4. Ashen Clearing Outer Ground Details (north y=38..56 & south y=304..322)
  for (const [ax, ay] of [
    [222, 46],
    [256, 44],
    [292, 38],
    [328, 49],
    [364, 43],
    [226, 310],
    [264, 308],
    [304, 316],
    [336, 305],
    [372, 314],
  ]) {
    g.rect(ax, ay, 4, 3, ASH_PAL.stoneMid);
    g.rect(ax, ay, 2, 1, ASH_PAL.stoneLight);
    g.rect(ax + 1, ay + 2, 3, 1, ASH_PAL.stoneDark);
    g.set(ax + 6, ay + 1, ASH_PAL.emberDot);
  }

  // 5. Massive Machine Scraps Dump, Broken Tech Buildings & Concrete Industrial Bastions
  // Frames the entire East Crash Site edge, mirroring the West Castle Keep Walls in scale & concrete permanence
  drawNorthTechBuildingBastion(g);
  drawSouthReactorSiloComplex(g);
  drawEastFlankMachineDumpWall(g);

  // Scattered Machine-Unit Robot Scraps lying around the Crash Site ground (north, east, south banks)
  // North crash ground scraps (y = 34..56, safely north of row 0 top hex y = 65)
  drawScrapE403Petal(g, 402, 44, false);
  drawScrapStriderBlade(g, 448, 42, 1);
  drawScrapZ4pSpool(g, 542, 42, true);
  drawScrapCopperCables(g, 428, 52, 10);

  // East crash ground scraps surrounding the closer-to-board 128×128 West-facing Time Portal
  drawScrapRzrDisc(g, 492, 88, true);
  drawScrapE403Petal(g, 574, 118, true);
  drawScrapStriderBlade(g, 490, 116, -1);
  drawScrapGlassAndBolts(g, 490, 248);
  drawScrapZ4pSpool(g, 576, 224, true);
  drawScrapStriderBlade(g, 570, 244, 1);
  drawScrapCopperCables(g, 492, 236, 10);
  drawScrapE403Petal(g, 472, 266, false);
  drawScrapRzrDisc(g, 572, 260, false);

  // South crash ground scraps (y = 300..324, safely south of row 6 bottom hex y = 294)
  drawScrapGlassAndBolts(g, 406, 304);
  drawScrapZ4pSpool(g, 540, 312, false);
  drawScrapE403Petal(g, 568, 302, true);
  drawScrapCopperCables(g, 434, 317, 11);

  // 3 Broken Versions of Machine Units around the Crash Site (E-403, RZR, and ==> Strider — NOT all units!)
  drawBrokenE403Wreck(g, 474, 68);
  drawBrokenRzrWreck(g, 574, 204);
  drawBrokenStriderWreck(g, 464, 298);

  // Tiny calm hairline teal sparks & scorch bolts across outer crash bank
  for (const [tx, ty] of [
    [490, 112],
    [578, 148],
    [490, 222],
    [472, 49],
    [426, 318],
  ]) {
    g.set(tx, ty, CRASH_PAL.glowTealDim);
    g.set(tx + 1, ty, CRASH_PAL.glowTeal);
    g.set(tx + 2, ty + 1, CRASH_PAL.glowTealDim);
  }

  return g;
}

export function mirrorCanvasHorizontal(source: HTMLCanvasElement): HTMLCanvasElement {
  const flipped = document.createElement('canvas');
  flipped.width = source.width;
  flipped.height = source.height;
  const ctx = flipped.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(source.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0);
  }
  return flipped;
}

export function makeBattlefieldOuterTerrainCanvas(
  layout: MapSideLayout = 'castle_west'
): HTMLCanvasElement {
  const base = buildBattlefieldOuterTerrainGrid().toCanvas();
  if (layout === 'castle_west') return base;

  const mirrored = document.createElement('canvas');
  mirrored.width = BATTLEFIELD_W;
  mirrored.height = BATTLEFIELD_H;
  const ctx = mirrored.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(0, 0, BATTLEFIELD_W, BATTLEFIELD_H);
    ctx.save();
    // Mirror the inner [24..598] rectangular slab onto itself around 622 (24 + 598)
    ctx.translate(BATTLEFIELD_MIRROR_SUM, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(base, 0, 0);
    ctx.restore();
  }
  return mirrored;
}
