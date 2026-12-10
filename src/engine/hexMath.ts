/**
 * Hexagonal Grid Mathematics for Autobattler
 * Pointy-topped axial coordinates (q, r)
 */
import { Direction8, vectorToDirection8 } from './directions';

export interface HexCoord {
  q: number;
  r: number;
}

export interface PixelPoint {
  x: number;
  y: number;
}

// 6 Axial directions on a pointy-topped hex grid
export const HEX_DIRECTIONS: HexCoord[] = [
  { q: 1, r: 0 }, // E
  { q: 1, r: -1 }, // NE
  { q: 0, r: -1 }, // NW
  { q: -1, r: 0 }, // W
  { q: -1, r: 1 }, // SW
  { q: 0, r: 1 }, // SE
];

export function hexAdd(a: HexCoord, b: HexCoord): HexCoord {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function hexSubtract(a: HexCoord, b: HexCoord): HexCoord {
  return { q: a.q - b.q, r: a.r - b.r };
}

export function hexEquals(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexKey(h: HexCoord): string {
  return `${h.q},${h.r}`;
}

export function hexFromKey(k: string): HexCoord {
  const [q, r] = k.split(',').map(Number);
  return { q, r };
}

/**
 * Cube coordinate distance: (|dq| + |dr| + |ds|) / 2
 */
export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

export function getHexNeighbors(h: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((dir) => hexAdd(h, dir));
}

/**
 * Converts axial hex coord (q, r) to 2D canvas pixel coordinates
 * for pointy-topped hexagons
 */
export function hexToPixel(
  h: HexCoord,
  radius: number,
  origin: PixelPoint = { x: 0, y: 0 }
): PixelPoint {
  const x = radius * Math.sqrt(3) * (h.q + h.r / 2) + origin.x;
  const y = radius * (3 / 2) * h.r + origin.y;
  return { x, y };
}

/**
 * Converts 2D pixel coordinates to closest axial hex coord
 */
export function pixelToHex(
  p: PixelPoint,
  radius: number,
  origin: PixelPoint = { x: 0, y: 0 }
): HexCoord {
  const ptX = p.x - origin.x;
  const ptY = p.y - origin.y;

  const q = ((Math.sqrt(3) / 3) * ptX - (1 / 3) * ptY) / radius;
  const r = ((2 / 3) * ptY) / radius;
  return hexRound({ q, r });
}

export function hexRound(h: { q: number; r: number }): HexCoord {
  let q = Math.round(h.q);
  let r = Math.round(h.r);
  let s = Math.round(-h.q - h.r);

  const qDiff = Math.abs(q - h.q);
  const rDiff = Math.abs(r - h.r);
  const sDiff = Math.abs(s - (-h.q - h.r));

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q, r };
}

/**
 * Returns the 6 polygon vertices of a pointy-topped hexagon
 */
export function getHexPolygonPoints(
  center: PixelPoint,
  radius: number
): PixelPoint[] {
  const points: PixelPoint[] = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30; // Pointy-top has vertices at -30, 30, 90, 150, 210, 270 deg
    const angleRad = (Math.PI / 180) * angleDeg;
    points.push({
      x: center.x + radius * Math.cos(angleRad),
      y: center.y + radius * Math.sin(angleRad),
    });
  }
  return points;
}

export function polygonToSvgPath(points: PixelPoint[]): string {
  return (
    points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ') +
    ' Z'
  );
}

/**
 * Finds direction from hex A to hex B in 8-direction space
 */
export function getHexFacingDirection(
  from: HexCoord,
  to: HexCoord,
  radius: number
): Direction8 {
  const p1 = hexToPixel(from, radius);
  const p2 = hexToPixel(to, radius);
  return vectorToDirection8(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Breadth-First-Search pathfinding on hex board avoiding blocked hexes
 */
export function findHexPath(
  start: HexCoord,
  goal: HexCoord,
  isBlocked: (h: HexCoord) => boolean,
  isValidHex: (h: HexCoord) => boolean,
  maxSteps = 20
): HexCoord[] {
  if (hexEquals(start, goal)) return [];

  const queue: HexCoord[] = [start];
  const cameFrom = new Map<string, HexCoord | null>();
  const visited = new Set<string>();

  cameFrom.set(hexKey(start), null);
  visited.add(hexKey(start));

  let steps = 0;
  let reached = false;

  while (queue.length > 0 && steps < maxSteps * 10) {
    steps++;
    const current = queue.shift()!;

    if (hexEquals(current, goal)) {
      reached = true;
      break;
    }

    for (const next of getHexNeighbors(current)) {
      if (!isValidHex(next)) continue;
      const key = hexKey(next);
      if (visited.has(key)) continue;

      // Allow stepping into goal even if goal has a target enemy
      if (!hexEquals(next, goal) && isBlocked(next)) continue;

      visited.add(key);
      cameFrom.set(key, current);
      queue.push(next);
    }
  }

  if (!reached) {
    // If exact goal unreachable, pick neighbor closest to goal
    let bestDist = Infinity;
    let bestHex: HexCoord | null = null;
    for (const vKey of visited) {
      const h = hexFromKey(vKey);
      if (hexEquals(h, start)) continue;
      const d = hexDistance(h, goal);
      if (d < bestDist) {
        bestDist = d;
        bestHex = h;
      }
    }
    if (!bestHex) return [];
    goal = bestHex;
  }

  // Reconstruct path
  const path: HexCoord[] = [];
  let curr: HexCoord | null = goal;
  while (curr && !hexEquals(curr, start)) {
    path.unshift(curr);
    curr = cameFrom.get(hexKey(curr)) || null;
  }
  return path;
}

/**
 * Finds the best unoccupied hex directly behind `targetHex` relative to `attackerHex`.
 * Falls back to empty flanking neighbors if the exact rear hex is blocked or out of bounds.
 */
export function findEmptyHexBehindTarget(
  targetHex: HexCoord,
  attackerHex: HexCoord,
  isOccupied: (h: HexCoord) => boolean,
  isValidHex: (h: HexCoord) => boolean
): HexCoord | null {
  const attackerPt = hexToPixel(attackerHex, 1);
  const targetPt = hexToPixel(targetHex, 1);
  const dx = targetPt.x - attackerPt.x;
  const dy = targetPt.y - attackerPt.y;
  const behindAngle = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);

  const candidates = getHexNeighbors(targetHex)
    .filter((n) => isValidHex(n) && !isOccupied(n))
    .map((n) => {
      const nPt = hexToPixel(n, 1);
      const nAngle = Math.atan2(nPt.y - targetPt.y, nPt.x - targetPt.x);
      const diff = Math.abs(
        Math.atan2(Math.sin(nAngle - behindAngle), Math.cos(nAngle - behindAngle))
      );
      const isSameHexPenalty = hexEquals(n, attackerHex) ? 10 : 0;
      return { hex: n, score: diff + isSameHexPenalty };
    })
    .sort((a, b) => a.score - b.score);

  return candidates.length > 0 ? candidates[0].hex : null;
}

