import { CENTER_ROW, GRID_COLS, GRID_ROWS, HEX_DIRS, axialToOffset, hexDistance, isValidHex, offsetToAxial } from '../hex';
import type { AxialCoord, BattleUnitState } from '../types';

const BOARD_CELLS = GRID_ROWS * GRID_COLS;
const CELL_Q = new Int8Array(BOARD_CELLS);
const CELL_R = new Int8Array(BOARD_CELLS);
const CELL_COORDS: Readonly<AxialCoord>[] = [];
const CELL_NEIGHBORS: number[][] = Array.from({ length: BOARD_CELLS }, () => []);

for (let row = 0; row < GRID_ROWS; row++) {
  for (let col = 0; col < GRID_COLS; col++) {
    const idx = row * GRID_COLS + col;
    const { q, r } = offsetToAxial(col, row);
    CELL_Q[idx] = q;
    CELL_R[idx] = r;
    CELL_COORDS[idx] = { q, r };
    for (const dir of HEX_DIRS) {
      const nq = q + dir.q;
      const nr = r + dir.r;
      if (isValidHex(nq, nr)) {
        const off = axialToOffset(nq, nr);
        CELL_NEIGHBORS[idx].push(off.row * GRID_COLS + off.col);
      }
    }
  }
}

export function hexIndex(q: number, r: number): number {
  const { col, row } = axialToOffset(q, r);
  return row * GRID_COLS + col;
}

function axialDistByIdx(idxA: number, qB: number, rB: number): number {
  const dq = CELL_Q[idxA] - qB;
  const dr = CELL_R[idxA] - rB;
  const ds = -CELL_Q[idxA] - CELL_R[idxA] - (-qB - rB);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

// Reusable scratch buffers (safe for single-threaded sync battle sim)
const bfsOccupied = new Uint8Array(BOARD_CELLS);
const bfsVisited = new Uint8Array(BOARD_CELLS);
const bfsSteps = new Uint8Array(BOARD_CELLS);
const bfsFirstStep = new Uint16Array(BOARD_CELLS);
const bfsQueue = new Uint16Array(BOARD_CELLS);
const bfsStartNeighbors = new Uint16Array(6);

function runBfsFromUnit(
  units: readonly BattleUnitState[],
  unit: BattleUnitState,
  preferredTarget?: AxialCoord,
  leash?: { center: AxialCoord; radius: number },
  maxSteps = Infinity,
): number {
  bfsOccupied.fill(0);
  for (const u of units) {
    if (u.alive && u.id !== unit.id) {
      bfsOccupied[hexIndex(u.q, u.r)] = 1;
    }
  }

  bfsVisited.fill(0);
  const startIdx = hexIndex(unit.q, unit.r);
  bfsVisited[startIdx] = 1;
  bfsSteps[startIdx] = 0;

  let snLen = 0;
  const startNeighbors = CELL_NEIGHBORS[startIdx];
  for (let i = 0; i < startNeighbors.length; i++) {
    const nIdx = startNeighbors[i];
    if (!bfsOccupied[nIdx] && (!leash || axialDistByIdx(nIdx, leash.center.q, leash.center.r) <= leash.radius)) {
      bfsStartNeighbors[snLen++] = nIdx;
    }
  }

  if (preferredTarget && snLen > 1) {
    for (let i = 1; i < snLen; i++) {
      const key = bfsStartNeighbors[i];
      const keyDist = axialDistByIdx(key, preferredTarget.q, preferredTarget.r);
      const keyCenter = Math.abs(CELL_R[key] - CENTER_ROW);
      let j = i - 1;
      while (j >= 0) {
        const cur = bfsStartNeighbors[j];
        const curDist = axialDistByIdx(cur, preferredTarget.q, preferredTarget.r);
        const curCenter = Math.abs(CELL_R[cur] - CENTER_ROW);
        if (curDist < keyDist || (curDist === keyDist && curCenter <= keyCenter)) break;
        bfsStartNeighbors[j + 1] = cur;
        j--;
      }
      bfsStartNeighbors[j + 1] = key;
    }
  }

  let qLen = 0;
  for (let i = 0; i < snLen; i++) {
    const nIdx = bfsStartNeighbors[i];
    bfsVisited[nIdx] = 1;
    bfsSteps[nIdx] = 1;
    bfsFirstStep[nIdx] = nIdx;
    bfsQueue[qLen++] = nIdx;
  }

  let head = 0;
  while (head < qLen) {
    const currIdx = bfsQueue[head++];
    const nextStepCount = bfsSteps[currIdx] + 1;
    if (nextStepCount > maxSteps) break;
    const fs = bfsFirstStep[currIdx];
    const neighbors = CELL_NEIGHBORS[currIdx];
    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      if (bfsOccupied[nIdx] || bfsVisited[nIdx] ||
        (leash && axialDistByIdx(nIdx, leash.center.q, leash.center.r) > leash.radius)) continue;
      bfsVisited[nIdx] = 1;
      bfsSteps[nIdx] = nextStepCount;
      bfsFirstStep[nIdx] = fs;
      bfsQueue[qLen++] = nIdx;
    }
  }

  return qLen;
}

function isEnemyReachableFromBfs(
  unit: BattleUnitState,
  enemy: BattleUnitState,
  qLen: number
): boolean {
  if (hexDistance(unit, enemy) <= unit.range) return true;
  if (unit.range === 1) {
    const eNeighbors = CELL_NEIGHBORS[hexIndex(enemy.q, enemy.r)];
    for (let i = 0; i < eNeighbors.length; i++) {
      if (bfsVisited[eNeighbors[i]]) return true;
    }
    return false;
  }
  for (let i = 0; i < qLen; i++) {
    if (axialDistByIdx(bfsQueue[i], enemy.q, enemy.r) <= unit.range) return true;
  }
  return false;
}

export function findReachableAlternatives(
  units: readonly BattleUnitState[],
  unit: BattleUnitState,
  preferred: BattleUnitState,
  candidates: readonly BattleUnitState[]
): BattleUnitState[] | null {
  // Most targets have a clear route. A monotone path proves reachability without flooding the board.
  let cell = hexIndex(unit.q, unit.r);
  let distance = axialDistByIdx(cell, preferred.q, preferred.r);
  while (distance > unit.range) {
    const next = CELL_NEIGHBORS[cell].find((index) =>
      axialDistByIdx(index, preferred.q, preferred.r) < distance
      && !units.some((other) => other.alive && CELL_Q[index] === other.q && CELL_R[index] === other.r));
    if (next === undefined) break;
    cell = next;
    distance--;
  }
  if (distance <= unit.range) return null;
  const reachableCount = runBfsFromUnit(units, unit);
  if (isEnemyReachableFromBfs(unit, preferred, reachableCount)) return null;
  return candidates.filter((candidate) => isEnemyReachableFromBfs(unit, candidate, reachableCount));
}

export function findAdvanceHex(
  units: readonly BattleUnitState[],
  unit: BattleUnitState,
  target: BattleUnitState,
  dist: number,
  leash?: { center: AxialCoord; radius: number }
): Readonly<AxialCoord> | null {
  const qLen = runBfsFromUnit(units, unit, target, leash);
  let bestFirstIdx = -1;
  let bestGoalSteps = Infinity;
  let bestFirstDist = Infinity;
  let bestCenterDiff = Infinity;

  for (let i = 0; i < qLen; i++) {
    const idx = bfsQueue[i];
    const s = bfsSteps[idx];
    if (s > bestGoalSteps) break;
    if (axialDistByIdx(idx, target.q, target.r) <= unit.range) {
      const fsIdx = bfsFirstStep[idx];
      const fDist = axialDistByIdx(fsIdx, target.q, target.r);
      const cDiff = Math.abs(CELL_R[fsIdx] - CENTER_ROW);
      if (
        s < bestGoalSteps ||
        fDist < bestFirstDist ||
        (fDist === bestFirstDist && cDiff < bestCenterDiff)
      ) {
        bestGoalSteps = s;
        bestFirstDist = fDist;
        bestCenterDiff = cDiff;
        bestFirstIdx = fsIdx;
      }
    }
  }

  // Fallback if target is completely walled off: advance toward the closest reachable hex
  if (bestFirstIdx === -1 && !leash) {
    let minReachDist = dist;
    let minSteps = Infinity;
    for (let i = 0; i < qLen; i++) {
      const idx = bfsQueue[i];
      const hd = axialDistByIdx(idx, target.q, target.r);
      if (hd >= dist) continue;
      const s = bfsSteps[idx];
      const fsIdx = bfsFirstStep[idx];
      const cDiff = Math.abs(CELL_R[fsIdx] - CENTER_ROW);
      if (
        hd < minReachDist ||
        (hd === minReachDist &&
          (s < minSteps || (s === minSteps && cDiff < bestCenterDiff)))
      ) {
        minReachDist = hd;
        minSteps = s;
        bestCenterDiff = cDiff;
        bestFirstIdx = fsIdx;
      }
    }
  }

  return bestFirstIdx === -1 ? null : CELL_COORDS[bestFirstIdx];
}

export function findGuardPath(
  units: readonly BattleUnitState[], knight: BattleUnitState, allies: readonly BattleUnitState[],
): { ally: BattleUnitState; step: Readonly<AxialCoord> | null } | null {
  let searched = false;
  for (const ally of allies) {
    if (hexDistance(knight, ally) === 1) return { ally, step: null };
    if (!searched) {
      runBfsFromUnit(units, knight);
      searched = true;
    }
    let goal = -1;
    for (const cell of CELL_NEIGHBORS[hexIndex(ally.q, ally.r)]) {
      if (bfsVisited[cell] && (goal < 0 || bfsSteps[cell] < bfsSteps[goal])) goal = cell;
    }
    if (goal >= 0) return { ally, step: CELL_COORDS[bfsFirstStep[goal]] };
  }
  return null;
}

/** Shortest legal one- or two-step routes to melee range on the supplied board. */
export function findLocalMeleeRoutes(
  units: readonly BattleUnitState[], unit: BattleUnitState, targets: readonly BattleUnitState[], maxSteps: number,
) {
  const start = hexIndex(unit.q, unit.r);
  const routes = new Map<string, { steps: number; step: Readonly<AxialCoord> | null }>();
  if (!targets.length) return routes;
  runBfsFromUnit(units, unit, undefined, undefined, maxSteps);
  for (const target of targets) {
    let goal = -1;
    for (const cell of CELL_NEIGHBORS[hexIndex(target.q, target.r)]) {
      if (!bfsVisited[cell]) continue;
      if (goal < 0 || bfsSteps[cell] < bfsSteps[goal] ||
        (bfsSteps[cell] === bfsSteps[goal] && cell !== start && goal !== start &&
          axialDistByIdx(bfsFirstStep[cell], target.q, target.r) < axialDistByIdx(bfsFirstStep[goal], target.q, target.r))) {
        goal = cell;
      }
    }
    if (goal >= 0) routes.set(target.id, { steps: bfsSteps[goal], step: goal === start ? null : CELL_COORDS[bfsFirstStep[goal]] });
  }
  return routes;
}
