/**
 * Procedural Pixel Art Round-Win Node Assets (MAGIC & MACHINES)
 *
 * Strictly flat, chunky pixel art matching gameUiFactions.ts:
 * - Zero gradients, zero blur, zero anti-aliasing
 * - Crisp 1px #1B1830 dark navy outline
 * - Humanity ('humanity'): Gold curved container with sun-ray protrusions & 3 purple mana sockets
 * - Machines ('machines'): Black armored curved container with sharp spike protrusions & 3 red sockets
 */

import { type ColorRGBA, PixelGrid, hex } from './pixel';

export const ROUND_NODES_W = 34;
export const ROUND_NODES_H = 64;

export type RoundNodeFaction = 'humanity' | 'machines';

const PAL = {
  outline: hex('#1B1830'),
  // Humanity gold & purple mana
  goldDeep: hex('#8F6320'),
  goldShadow: hex('#A87B2C'),
  gold: hex('#E0B050'),
  goldBright: hex('#FFE699'),
  goldSpec: hex('#FFF4D2'),
  voidArcane: hex('#14102A'),
  manaRimEmpty: hex('#3B3360'),
  manaDeep: hex('#6E56C4'),
  manaMid: hex('#9378EA'),
  manaBody: hex('#B8A0FF'),
  manaHalo: hex('#D8C8FF'),
  manaSpec: hex('#FFFFFF'),
  // Machines black container & red cores
  blkCore: hex('#0E0D15'),
  blkDark: hex('#1A1924'),
  blkMid: hex('#262632'),
  blkLight: hex('#3A3A48'),
  blkEdge: hex('#525268'),
  voidMachine: hex('#16142A'),
  redDeep: hex('#7A0D1B'),
  redDark: hex('#9E1324'),
  redMid: hex('#D81E32'),
  redBright: hex('#FF2A3A'),
  redFlare: hex('#FF6E7A'),
  redSpec: hex('#FFD6DC'),
} as const;

function applyOutline(g: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(g.data);
  const isOpaque = (xx: number, yy: number) =>
    xx >= 0 && yy >= 0 && xx < g.w && yy < g.h && copy[(yy * g.w + xx) * 4 + 3] > 0;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (isOpaque(x, y)) continue;
      if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        g.set(x, y, outlineCol);
      }
    }
  }
}

interface SocketCenter {
  cx: number;
  cy: number;
}

const HUMANITY_SOCKETS: readonly SocketCenter[] = [
  { cx: 23.5, cy: 13.5 },
  { cx: 17.5, cy: 33.0 },
  { cx: 23.5, cy: 52.5 },
];

const MACHINES_SOCKETS: readonly SocketCenter[] = [
  { cx: ROUND_NODES_W - 1 - 23.5, cy: 13.5 },
  { cx: ROUND_NODES_W - 1 - 17.5, cy: 33.0 },
  { cx: ROUND_NODES_W - 1 - 23.5, cy: 52.5 },
];

/**
 * Draws an outward triangular sun ray or sharp mechanical spike along a direction vector.
 */
function drawProtrusion(
  g: PixelGrid,
  baseX: number,
  baseY: number,
  dirX: number,
  dirY: number,
  length: number,
  halfBaseWidth: number,
  colorFn: (u: number, vSigned: number) => ColorRGBA
): void {
  const perpX = -dirY;
  const perpY = dirX;
  const minX = Math.max(1, Math.floor(Math.min(baseX, baseX + dirX * length) - halfBaseWidth - 1));
  const maxX = Math.min(g.w - 2, Math.ceil(Math.max(baseX, baseX + dirX * length) + halfBaseWidth + 1));
  const minY = Math.max(1, Math.floor(Math.min(baseY, baseY + dirY * length) - halfBaseWidth - 1));
  const maxY = Math.min(g.h - 2, Math.ceil(Math.max(baseY, baseY + dirY * length) + halfBaseWidth + 1));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - baseX;
      const dy = y - baseY;
      const along = dx * dirX + dy * dirY;
      if (along < -0.5 || along > length) continue;
      const u = Math.max(0, Math.min(1, along / length));
      const perp = dx * perpX + dy * perpY;
      // Sharp concave/tapered ray or spike profile
      const maxHalf = halfBaseWidth * (1 - u * 0.92);
      if (Math.abs(perp) <= maxHalf) {
        g.set(x, y, colorFn(u, perp));
      }
    }
  }
}

function buildHumanityRoundNodesGrid(wins: number): PixelGrid {
  const clampedWins = Math.max(0, Math.min(3, Math.floor(wins)));
  const g = new PixelGrid(ROUND_NODES_W, ROUND_NODES_H);

  // Orbit center sits off the right edge so the curve hugs the 64x64 Humanity crest cleanly
  const orbitCx = 56.5;
  const orbitCy = 33.0;

  // 1. Sun-ray protrusions fanning outward to the left from the gold container spine
  const sunRays: Array<{
    angleDeg: number;
    length: number;
    halfWidth: number;
    isMajor: boolean;
  }> = [
    { angleDeg: 132, length: 9.5, halfWidth: 2.3, isMajor: true },   // top socket sun ray
    { angleDeg: 156, length: 6.5, halfWidth: 1.5, isMajor: false },  // upper-mid minor ray
    { angleDeg: 180, length: 11.5, halfWidth: 2.7, isMajor: true },  // central major sun ray
    { angleDeg: 204, length: 6.5, halfWidth: 1.5, isMajor: false },  // lower-mid minor ray
    { angleDeg: 228, length: 9.5, halfWidth: 2.3, isMajor: true },   // bottom socket sun ray
  ];

  for (const ray of sunRays) {
    const rad = (ray.angleDeg * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    // Anchor slightly inside the curved spine so rays fuse seamlessly into the gold frame
    const anchorR = 39.2;
    const baseX = orbitCx + dirX * anchorR;
    const baseY = orbitCy + dirY * anchorR;
    drawProtrusion(g, baseX, baseY, dirX, dirY, ray.length, ray.halfWidth, (u, perp) => {
      if (u > 0.72) return ray.isMajor ? PAL.goldSpec : PAL.goldBright;
      if (perp < -0.25) return PAL.goldBright;
      if (perp > 0.75) return PAL.goldShadow;
      return PAL.gold;
    });
  }

  // 2. Gold curved spine & circular socket housings
  for (let y = 2; y < ROUND_NODES_H - 2; y++) {
    for (let x = 2; x < ROUND_NODES_W - 1; x++) {
      const dx = x - orbitCx;
      const dy = y - orbitCy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, -dx); // 0 is directly left, + is down, - is up

      const onArc = Math.abs(ang) <= 0.62 && dist >= 34.5 && dist <= 40.5;
      // Check proximity to each of the 3 socket medallions
      let minSockDist = 99;
      for (const s of HUMANITY_SOCKETS) {
        const sd = Math.hypot(x - s.cx, y - s.cy);
        if (sd < minSockDist) minSockDist = sd;
      }
      const onMedallion = minSockDist <= 6.2;

      if (!onArc && !onMedallion) continue;

      if (onMedallion) {
        const upperBias = (y - 33) * 0.03 + (x - 20) * 0.03;
        if (minSockDist >= 5.15) {
          g.set(x, y, upperBias < 0.15 ? PAL.goldBright : PAL.goldShadow);
        } else if (minSockDist >= 4.0) {
          g.set(x, y, PAL.gold);
        } else {
          g.set(x, y, PAL.goldDeep);
        }
      } else {
        // Spine shading
        const edgeDist = Math.min(dist - 34.5, 40.5 - dist);
        if (edgeDist < 1.1) {
          g.set(x, y, dy < 0 ? PAL.goldBright : PAL.goldShadow);
        } else {
          g.set(x, y, dy < -6 ? PAL.gold : dy > 10 ? PAL.goldShadow : PAL.gold);
        }
      }
    }
  }

  // Subtle decorative gold dots at upper/lower tips of the arc
  g.set(27, 7, PAL.goldSpec);
  g.set(27, 58, PAL.gold);

  // 3. Apply crisp 1px dark navy outline around gold container + sun rays
  applyOutline(g, PAL.outline);

  // 4. Carve the 3 circular sockets & fill earned wins with purple mana
  HUMANITY_SOCKETS.forEach((sock, idx) => {
    const won = idx < clampedWins;
    const rVoid = 3.85;
    for (let y = Math.floor(sock.cy - 5); y <= Math.ceil(sock.cy + 5); y++) {
      for (let x = Math.floor(sock.cx - 5); x <= Math.ceil(sock.cx + 5); x++) {
        const ddx = x - sock.cx;
        const ddy = y - sock.cy;
        const dist = Math.hypot(ddx, ddy);
        if (dist > rVoid) continue;

        if (!won) {
          if (rVoid - dist < 0.9) {
            g.set(x, y, PAL.manaRimEmpty);
          } else {
            g.set(x, y, PAL.voidArcane);
          }
        } else {
          // Luminous purple mana pool
          if (rVoid - dist < 0.95) {
            g.set(x, y, PAL.manaDeep);
          } else if (ddy < -1.1 && ddx < 0.8 && dist <= 2.3) {
            g.set(x, y, PAL.manaHalo);
          } else if (dist <= 1.75) {
            g.set(x, y, PAL.manaHalo);
          } else if (ddy > 1.2) {
            g.set(x, y, PAL.manaMid);
          } else {
            g.set(x, y, PAL.manaBody);
          }
        }
      }
    }
    if (won) {
      // Crisp mana bubble specular highlights
      const sx = Math.round(sock.cx - 1.5);
      const sy = Math.round(sock.cy - 1.5);
      g.set(sx, sy, PAL.manaSpec);
      g.set(sx + 1, sy, PAL.goldSpec);
      g.set(Math.round(sock.cx + 1.5), Math.round(sock.cy + 1.5), PAL.manaDeep);
    }
  });

  return g;
}

function buildMachinesRoundNodesGrid(wins: number): PixelGrid {
  const clampedWins = Math.max(0, Math.min(3, Math.floor(wins)));
  const g = new PixelGrid(ROUND_NODES_W, ROUND_NODES_H);

  // Orbit center sits off the left edge so the armored wing hugs the 64x64 Machines crest
  const orbitCx = ROUND_NODES_W - 1 - 56.5;
  const orbitCy = 33.0;

  // 1. Sharp metallic black spike protrusions jutting rightwards
  const spikes: Array<{
    angleDeg: number;
    length: number;
    halfWidth: number;
    isMajor: boolean;
  }> = [
    { angleDeg: -48, length: 9.8, halfWidth: 2.3, isMajor: true },   // top spike
    { angleDeg: -24, length: 6.8, halfWidth: 1.4, isMajor: false },  // upper mid tooth
    { angleDeg: 0, length: 12.0, halfWidth: 2.8, isMajor: true },    // center heavy spike
    { angleDeg: 24, length: 6.8, halfWidth: 1.4, isMajor: false },   // lower mid tooth
    { angleDeg: 48, length: 9.8, halfWidth: 2.3, isMajor: true },    // bottom spike
  ];

  for (const sp of spikes) {
    const rad = (sp.angleDeg * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    const anchorR = 39.2;
    const baseX = orbitCx + dirX * anchorR;
    const baseY = orbitCy + dirY * anchorR;
    drawProtrusion(g, baseX, baseY, dirX, dirY, sp.length, sp.halfWidth, (u, perp) => {
      if (u > 0.78) return sp.isMajor ? PAL.blkEdge : PAL.blkLight;
      if (perp < -0.25) return PAL.blkLight;
      if (perp > 0.6) return PAL.blkCore;
      return PAL.blkDark;
    });
  }

  // 2. Black armored curved chassis & chamfered angular housings
  for (let y = 2; y < ROUND_NODES_H - 2; y++) {
    for (let x = 1; x < ROUND_NODES_W - 2; x++) {
      const dx = x - orbitCx;
      const dy = y - orbitCy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx); // 0 is directly right

      const onArc = Math.abs(ang) <= 0.62 && dist >= 34.5 && dist <= 40.5;
      let minOctDist = 99;
      for (const s of MACHINES_SOCKETS) {
        // Chamfered octagon / diamond-box metric for sharp machine feel
        const sx = Math.abs(x - s.cx);
        const sy = Math.abs(y - s.cy);
        const octD = Math.max(sx, sy, (sx + sy) * 0.74);
        if (octD < minOctDist) minOctDist = octD;
      }
      const onHousing = minOctDist <= 5.8;

      if (!onArc && !onHousing) continue;

      if (onHousing) {
        const edge = (x - orbitCx) * 0.02 + (y - 33) * 0.02;
        if (minOctDist >= 4.9) {
          g.set(x, y, y < 35 ? PAL.blkLight : PAL.blkCore);
        } else if (minOctDist >= 3.9) {
          g.set(x, y, edge < 0.7 ? PAL.blkMid : PAL.blkDark);
        } else {
          g.set(x, y, PAL.blkCore);
        }
      } else {
        const edgeDist = Math.min(dist - 34.5, 40.5 - dist);
        if (edgeDist < 1.1) {
          g.set(x, y, dy < 0 ? PAL.blkLight : PAL.blkCore);
        } else {
          g.set(x, y, dy > 10 ? PAL.blkDark : PAL.blkMid);
        }
      }
    }
  }

  // Subtle machined rivet glints on housing corners
  g.set(ROUND_NODES_W - 1 - 27, 7, PAL.blkEdge);
  g.set(ROUND_NODES_W - 1 - 27, 58, PAL.blkLight);

  // 3. Dark navy/charcoal perimeter outline
  applyOutline(g, PAL.outline);

  // 4. Carve the 3 angular machine sockets & fill earned wins with glowing crimson red
  MACHINES_SOCKETS.forEach((sock, idx) => {
    const won = idx < clampedWins;
    const rVoid = 3.75;
    for (let y = Math.floor(sock.cy - 5); y <= Math.ceil(sock.cy + 5); y++) {
      for (let x = Math.floor(sock.cx - 5); x <= Math.ceil(sock.cx + 5); x++) {
        const ddx = x - sock.cx;
        const ddy = y - sock.cy;
        const octD = Math.max(Math.abs(ddx), Math.abs(ddy), (Math.abs(ddx) + Math.abs(ddy)) * 0.74);
        if (octD > rVoid) continue;

        if (!won) {
          if (rVoid - octD < 0.85) {
            g.set(x, y, PAL.blkMid);
          } else {
            g.set(x, y, PAL.voidMachine);
          }
        } else {
          if (rVoid - octD < 0.85) {
            g.set(x, y, PAL.redDark);
          } else if (octD <= 1.2) {
            g.set(x, y, PAL.redFlare);
          } else if (ddy > 1.2) {
            g.set(x, y, PAL.redMid);
          } else {
            g.set(x, y, PAL.redBright);
          }
        }
      }
    }
    if (won) {
      // Crisp hot red core slit & specular pip
      const cx = Math.round(sock.cx);
      const cy = Math.round(sock.cy);
      g.set(cx, cy - 1, PAL.redSpec);
      g.set(cx, cy, PAL.redSpec);
      g.set(cx, cy + 1, PAL.redFlare);
      g.set(cx - 1, cy - 1, PAL.redFlare);
    }
  });

  return g;
}

export function buildFactionRoundNodesGrid(
  faction: RoundNodeFaction,
  wins: number
): PixelGrid {
  return faction === 'humanity'
    ? buildHumanityRoundNodesGrid(wins)
    : buildMachinesRoundNodesGrid(wins);
}

const cachedRoundNodeCanvases = new Map<string, HTMLCanvasElement>();
const cachedRoundNodeUrls = new Map<string, string>();

export function drawFactionRoundNodesCanvas(
  faction: RoundNodeFaction,
  wins: number
): HTMLCanvasElement {
  const clampedWins = Math.max(0, Math.min(3, Math.floor(wins)));
  const key = `${faction}:${clampedWins}`;
  const hit = cachedRoundNodeCanvases.get(key);
  if (hit) return hit;

  const canvas = buildFactionRoundNodesGrid(faction, clampedWins).toCanvas();
  cachedRoundNodeCanvases.set(key, canvas);
  return canvas;
}

export function getFactionRoundNodesDataUrl(
  faction: RoundNodeFaction,
  wins: number
): string | null {
  if (typeof document === 'undefined') return null;
  const clampedWins = Math.max(0, Math.min(3, Math.floor(wins)));
  const key = `${faction}:${clampedWins}`;
  const hit = cachedRoundNodeUrls.get(key);
  if (hit) return hit;

  const url = drawFactionRoundNodesCanvas(faction, clampedWins).toDataURL('image/png');
  cachedRoundNodeUrls.set(key, url);
  return url;
}
