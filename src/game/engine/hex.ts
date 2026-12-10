import { AxialCoord, Team } from './types';
import { CLASS_BALANCE } from './classes';

export const BATTLEFIELD_CONFIG = {
  version: 5,
  rows: 7,
  columns: 10,
  zones: {
    player: { minColumn: 0, maxColumn: 2 },
    neutral: { minColumn: 3, maxColumn: 6 },
    ai: { minColumn: 7, maxColumn: 9 },
  },
} as const;

export const GRID_ROWS = BATTLEFIELD_CONFIG.rows;
export const GRID_COLS = BATTLEFIELD_CONFIG.columns;
export const CENTER_ROW = (GRID_ROWS - 1) / 2;

// East, northeast, northwest, west, southwest, southeast in screen space.
export const HEX_DIRS: readonly AxialCoord[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export const DIR_ANGLES_RAD: readonly number[] = [
  0,
  -Math.PI / 3,
  (-2 * Math.PI) / 3,
  Math.PI,
  (2 * Math.PI) / 3,
  Math.PI / 3,
];

export function offsetToAxial(col: number, row: number): AxialCoord {
  return {
    q: col - Math.floor(row / 2),
    r: row,
  };
}

export function axialToOffset(q: number, r: number): { col: number; row: number } {
  return {
    col: q + Math.floor(r / 2),
    row: r,
  };
}

export function isValidHex(q: number, r: number): boolean {
  if (!Number.isInteger(q) || !Number.isInteger(r) || r < 0 || r >= GRID_ROWS) return false;
  const col = q + Math.floor(r / 2);
  return col >= 0 && col < GRID_COLS;
}

export function isNeutralHex(q: number, r: number): boolean {
  const { minColumn, maxColumn } = BATTLEFIELD_CONFIG.zones.neutral;
  const { col } = axialToOffset(q, r);
  return isValidHex(q, r) && col >= minColumn && col <= maxColumn;
}

export function getZoneForHex(q: number, r: number): Team | null {
  if (!isValidHex(q, r)) return null;
  const { col } = axialToOffset(q, r);
  if (col <= BATTLEFIELD_CONFIG.zones.player.maxColumn) return 'player';
  if (col >= BATTLEFIELD_CONFIG.zones.ai.minColumn) return 'ai';
  return null;
}

export function isHexInTeamZone(q: number, r: number, team: Team): boolean {
  return getZoneForHex(q, r) === team;
}

function buildHexes(minColumn: number, maxColumn: number): AxialCoord[] {
  const hexes: AxialCoord[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let col = minColumn; col <= maxColumn; col++) {
      hexes.push(offsetToAxial(col, r));
    }
  }
  return hexes;
}

const boardHexes = buildHexes(0, GRID_COLS - 1);
const boardCenters = boardHexes.map((hex) => ({ hex, ...axialToUnitXY(hex.q, hex.r) }));
const directionVectors = HEX_DIRS.map(({ q, r }) => {
  const { x, y } = axialToUnitXY(q, r);
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
});
const deploymentHexes = {
  player: buildHexes(BATTLEFIELD_CONFIG.zones.player.minColumn, BATTLEFIELD_CONFIG.zones.player.maxColumn),
  ai: buildHexes(BATTLEFIELD_CONFIG.zones.ai.minColumn, BATTLEFIELD_CONFIG.zones.ai.maxColumn),
};

export function getAllHexes(): readonly AxialCoord[] {
  return boardHexes;
}

export function getTeamHexes(team: Team): readonly AxialCoord[] {
  return deploymentHexes[team];
}

export function deploymentHex(team: Team, depth: number, row: number): AxialCoord {
  const { minColumn, maxColumn } = BATTLEFIELD_CONFIG.zones[team];
  return offsetToAxial(team === 'player' ? maxColumn - depth : minColumn + depth, row);
}

export function deploymentDepth(team: Team, hex: AxialCoord): number {
  const { minColumn, maxColumn } = BATTLEFIELD_CONFIG.zones[team];
  const { col } = axialToOffset(hex.q, hex.r);
  return team === 'player' ? maxColumn - col : col - minColumn;
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

export function hexNeighbors(q: number, r: number): AxialCoord[] {
  const res: AxialCoord[] = [];
  for (const dir of HEX_DIRS) {
    const nq = q + dir.q;
    const nr = r + dir.r;
    if (isValidHex(nq, nr)) {
      res.push({ q: nq, r: nr });
    }
  }
  return res;
}

// Unit screen position in normalized radius=1 space (r=0 at bottom, r increasing upward)
export function axialToUnitXY(q: number, r: number): { x: number; y: number } {
  return {
    x: Math.sqrt(3) * (q + r / 2),
    y: -1.5 * r,
  };
}

export function axialToPixel(
  q: number,
  r: number,
  radius: number,
  originX: number,
  originY: number
): { x: number; y: number } {
  const { x, y } = axialToUnitXY(q, r);
  return {
    x: originX + x * radius,
    y: originY + y * radius,
  };
}

export function pixelToAxial(
  px: number,
  py: number,
  radius: number,
  originX: number,
  originY: number
): AxialCoord | null {
  const x = (px - originX) / radius;
  const y = -(py - originY) / radius;
  const qf = (Math.sqrt(3) / 3) * x - (1 / 3) * y;
  const rf = (2 / 3) * y;
  const rounded = axialRound(qf, rf);
  return isValidHex(rounded.q, rounded.r) ? rounded : null;
}

function axialRound(qf: number, rf: number): AxialCoord {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  let s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q: q || 0, r: r || 0 };
}

export function defaultFacingDir(team: Team): number {
  return team === 'player' ? 0 : 3;
}

export function closestHexDir(from: AxialCoord, to: AxialCoord, fallbackDir: number): number {
  if (from.q === to.q && from.r === to.r) return fallbackDir;
  const a = axialToUnitXY(from.q, from.r);
  const b = axialToUnitXY(to.q, to.r);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return fallbackDir;
  const ux = dx / len;
  const uy = dy / len;

  let bestDir = fallbackDir;
  let bestDot = -Infinity;
  for (let d = 0; d < 6; d++) {
    const dirVec = directionVectors[d];
    const dot = dirVec.x * ux + dirVec.y * uy;
    if (dot > bestDot) {
      bestDot = dot;
      bestDir = d;
    }
  }
  return bestDir;
}

export function getRearDirs(facingDir: number): [number, number] {
  const norm = ((facingDir % 6) + 6) % 6;
  const opp = (norm + 3) % 6;
  const backYSign = norm === 4 || norm === 5 ? 1 : norm === 1 || norm === 2 ? -1 : 0;
  let secondDir = (norm + 2) % 6;
  if (backYSign !== 0) {
    const d2 = (norm + 2) % 6;
    const d4 = (norm + 4) % 6;
    if (HEX_DIRS[d4].r * backYSign > HEX_DIRS[d2].r * backYSign) {
      secondDir = d4;
    }
  }
  return [opp, secondDir];
}

export function getFrontDirs(facingDir: number): [number, number, number, number] {
  const rear = getRearDirs(facingDir);
  const front: number[] = [];
  for (let d = 0; d < 6; d++) {
    if (d !== rear[0] && d !== rear[1]) {
      front.push(d);
    }
  }
  return front as [number, number, number, number];
}

// Two rear-most adjacent hexes behind a unit
export function getTwoRearHexes(q: number, r: number, facingDir: number): AxialCoord[] {
  return getRearDirs(facingDir)
    .map((d) => ({ q: q + HEX_DIRS[d].q, r: r + HEX_DIRS[d].r }))
    .filter((c) => isValidHex(c.q, c.r));
}

export function isAttackFromFront(defender: AxialCoord, defenderFacing: number, attacker: AxialCoord): boolean {
  const attackIncomingDir = closestHexDir(defender, attacker, defenderFacing);
  const front = getFrontDirs(defenderFacing);
  return front.includes(attackIncomingDir);
}

export function isAttackFromRear(defender: AxialCoord, defenderFacing: number, attacker: AxialCoord): boolean {
  const attackIncomingDir = closestHexDir(defender, attacker, defenderFacing);
  const rear = getRearDirs(defenderFacing);
  return rear.includes(attackIncomingDir);
}

export function getFlowerCluster(center: AxialCoord): AxialCoord[] {
  const result: AxialCoord[] = [];
  if (isValidHex(center.q, center.r)) {
    result.push({ q: center.q, r: center.r });
  }
  for (const n of hexNeighbors(center.q, center.r)) {
    result.push(n);
  }
  return result;
}

export const ARCHER_SUPER_SPREAD_RAD = (14 * Math.PI) / 180;

export function getArcherVolleyAngles(
  origin: AxialCoord,
  facingDir: number,
  target?: AxialCoord,
  projectileCount = 3
): number[] {
  let baseAngle = DIR_ANGLES_RAD[facingDir] ?? 0;
  if (target && (target.q !== origin.q || target.r !== origin.r)) {
    const a = axialToUnitXY(origin.q, origin.r);
    const b = axialToUnitXY(target.q, target.r);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.hypot(dx, dy) > 1e-6) {
      baseAngle = Math.atan2(dy, dx);
    }
  }
  const count = Math.max(1, Math.floor(projectileCount));
  if (count === 1) return [baseAngle];
  return Array.from({ length: count }, (_, i) =>
    baseAngle - ARCHER_SUPER_SPREAD_RAD + (2 * ARCHER_SUPER_SPREAD_RAD * i) / (count - 1)
  );
}

const ARCHER_RAY_HIT_RADIUS = 0.68;

export function getThreeRayArrowHexes(
  origin: AxialCoord,
  facingDir: number,
  target?: AxialCoord
): [AxialCoord[], AxialCoord[], AxialCoord[]] {
  return getVolleyArrowHexes(origin, facingDir, target, 3) as [AxialCoord[], AxialCoord[], AxialCoord[]];
}

export function getVolleyArrowHexes(
  origin: AxialCoord,
  facingDir: number,
  target: AxialCoord | undefined,
  projectileCount: number
): AxialCoord[][] {
  return getArcherBarrageRays(origin, facingDir, target, projectileCount).map((ray) => [...ray.hexes]);
}

interface BarrageRay {
  readonly angle: number;
  readonly length: number;
  readonly hexes: readonly AxialCoord[];
}

const barrageCache = new Map<string, readonly BarrageRay[]>();
const CELL_APOTHEM = Math.sqrt(3) / 2;
const RAY_EPSILON = 1e-8;
const cellAxes = [{ x: 1, y: 0 }, { x: 0.5, y: CELL_APOTHEM }, { x: -0.5, y: CELL_APOTHEM }];

export function getArcherBarrageRays(
  origin: AxialCoord,
  facingDir: number,
  target: AxialCoord | undefined,
  projectileCount: number,
): readonly BarrageRay[] {
  if (!isValidHex(origin.q, origin.r) || (target && (!isValidHex(target.q, target.r) ||
      (target.q === origin.q && target.r === origin.r) ||
      hexDistance(origin, target) > CLASS_BALANCE.archerSuperRange))) return [];
  const key = `${hexKey(origin.q, origin.r)}:${target ? hexKey(target.q, target.r) : facingDir}:${projectileCount}`;
  const cached = barrageCache.get(key);
  if (cached) return cached;
  const angles = getArcherVolleyAngles(origin, facingDir, target, projectileCount);
  const o = axialToUnitXY(origin.q, origin.r);
  const cells = boardCenters.filter(({ hex }) => hexDistance(origin, hex) <= CLASS_BALANCE.archerSuperRange);
  const rays = angles.map((angle) => {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const axes = cellAxes.map(({ x, y }) => ({ x, y, rate: x * ux + y * uy }));
    const intervals: { start: number; end: number }[] = [];
    const hits: { hex: AxialCoord; distance: number }[] = [];
    for (const { hex, x, y } of cells) {
      const dx = x - o.x;
      const dy = y - o.y;
      let start = 0;
      let end = Infinity;
      for (const axis of axes) {
        const center = dx * axis.x + dy * axis.y;
        if (Math.abs(axis.rate) < RAY_EPSILON) {
          if (Math.abs(center) > CELL_APOTHEM + RAY_EPSILON) end = -1;
          continue;
        }
        const near = (center - CELL_APOTHEM) / axis.rate;
        const far = (center + CELL_APOTHEM) / axis.rate;
        start = Math.max(start, Math.min(near, far));
        end = Math.min(end, Math.max(near, far));
      }
      if (end + RAY_EPSILON < start) continue;
      intervals.push({ start, end });
      const distance = dx * ux + dy * uy;
      if (distance > 0.1 && Math.abs(dx * -uy + dy * ux) <= ARCHER_RAY_HIT_RADIUS) hits.push({ hex, distance });
    }
    // Clip to the continuous union of playable hexes in range, starting at the caster.
    intervals.sort((a, b) => a.start - b.start);
    let length = 0;
    for (const interval of intervals) {
      if (interval.start > length + RAY_EPSILON) break;
      length = Math.max(length, interval.end);
    }
    return { angle, length, hexes: hits.filter(({ distance }) => distance <= length + RAY_EPSILON).map(({ hex }) => hex) };
  });
  barrageCache.set(key, rays);
  return rays;
}

export function getThreeRayHexes(
  origin: AxialCoord,
  facingDir: number,
  target?: AxialCoord
): AxialCoord[] {
  const perRay = getThreeRayArrowHexes(origin, facingDir, target);
  const seen = new Set<string>();
  const hits: AxialCoord[] = [];
  for (const rayHits of perRay) {
    for (const h of rayHits) {
      const k = hexKey(h.q, h.r);
      if (!seen.has(k)) {
        seen.add(k);
        hits.push(h);
      }
    }
  }
  return hits;
}
