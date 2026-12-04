import { AxialCoord, Team } from './types';

export const GRID_ROWS = 8;
export const GRID_COLS = 7;
export const NEUTRAL_ROW_START = 3;
export const NEUTRAL_ROW_END = 4;

// 6 axial direction vectors ordered clockwise in screen space (y down, x right):
// 0: East (1, 0), 1: SE (0, 1), 2: SW (-1, 1), 3: West (-1, 0), 4: NW (0, -1), 5: NE (1, -1)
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
  if (r < 0 || r >= GRID_ROWS) return false;
  const { col } = axialToOffset(q, r);
  return col >= 0 && col < GRID_COLS;
}

export function isNeutralHex(q: number, r: number): boolean {
  return isValidHex(q, r) && r >= NEUTRAL_ROW_START && r <= NEUTRAL_ROW_END;
}

export function getZoneForHex(q: number, r: number): Team | null {
  if (!isValidHex(q, r)) return null;
  if (r < NEUTRAL_ROW_START) return 'player';
  if (r > NEUTRAL_ROW_END) return 'ai';
  return null;
}

export function isHexInTeamZone(q: number, r: number, team: Team): boolean {
  return getZoneForHex(q, r) === team;
}

export function getAllHexes(): AxialCoord[] {
  const hexes: AxialCoord[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let col = 0; col < GRID_COLS; col++) {
      hexes.push(offsetToAxial(col, r));
    }
  }
  return hexes;
}

export function getTeamHexes(team: Team): AxialCoord[] {
  const startRow = team === 'player' ? 0 : NEUTRAL_ROW_END + 1;
  const endRow = team === 'player' ? NEUTRAL_ROW_START : GRID_ROWS;
  const hexes: AxialCoord[] = [];
  for (let r = startRow; r < endRow; r++) {
    for (let col = 0; col < GRID_COLS; col++) {
      hexes.push(offsetToAxial(col, r));
    }
  }
  return hexes;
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
  // Player units (rows 0-2) face upward toward AI (dir 1 NE); AI units (rows 5-7) face downward toward Player (dir 4 SW)
  return team === 'player' ? 1 : 4;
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
    const dirVec = axialToUnitXY(HEX_DIRS[d].q, HEX_DIRS[d].r);
    const dLen = Math.hypot(dirVec.x, dirVec.y);
    const dot = (dirVec.x / dLen) * ux + (dirVec.y / dLen) * uy;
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
  const angles = getArcherVolleyAngles(origin, facingDir, target, projectileCount);
  const o = axialToUnitXY(origin.q, origin.r);
  const allHexes = getAllHexes();

  const perRay = angles.map((a) => {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const hits: AxialCoord[] = [];
    for (const h of allHexes) {
      if (h.q === origin.q && h.r === origin.r) continue;
      const p = axialToUnitXY(h.q, h.r);
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const proj = dx * ux + dy * uy;
      if (proj <= 0.1) continue;
      const perp = Math.abs(dx * -uy + dy * ux);
      if (perp <= ARCHER_RAY_HIT_RADIUS) {
        hits.push(h);
      }
    }
    return hits;
  });

  return perRay;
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
