import { CLASS_DEFS, getDefaultPSOProfile, getUnitStatsForTier } from '../engine/classes';
import { hexDistance, hexKey, hexNeighbors } from '../engine/hex';
import {
  AxialCoord,
  ClassPSOProfile,
  PSOWeights,
  PlacedUnit,
  Team,
  UnitClassId,
} from '../engine/types';

interface PreviewUnit {
  id: string;
  team: Team;
  classId: UnitClassId;
  tier: 1 | 2 | 3;
  q: number;
  r: number;
  range: number;
  hp: number;
  maxHp: number;
  atk: number;
  baseAtkSpeed: number;
}

export interface FirstTargetPrediction {
  unitId: string;
  unitTeam: Team;
  targetId: string;
  targetTeam: Team;
  targetClassId: UnitClassId;
  targetTier: 1 | 2 | 3;
  targetQ: number;
  targetR: number;
  blinkTo?: AxialCoord;
}

function scoreAndPickTarget(
  unit: PreviewUnit,
  enemies: PreviewUnit[],
  weights: PSOWeights
): PreviewUnit | null {
  if (enemies.length === 0) return null;

  let minDist = Infinity;
  let maxDist = -Infinity;
  let minHpRatio = Infinity;
  let maxHpRatio = -Infinity;
  let minThreat = Infinity;
  let maxThreat = -Infinity;

  const entries = enemies.map((e) => {
    const dist = hexDistance(unit, e);
    const hpRatio = e.hp / e.maxHp;
    const threat = e.atk * e.baseAtkSpeed + (e.tier - 1) * 0.5;
    if (dist < minDist) minDist = dist;
    if (dist > maxDist) maxDist = dist;
    if (hpRatio < minHpRatio) minHpRatio = hpRatio;
    if (hpRatio > maxHpRatio) maxHpRatio = hpRatio;
    if (threat < minThreat) minThreat = threat;
    if (threat > maxThreat) maxThreat = threat;
    return { e, dist, hpRatio, threat };
  });

  const distSpan = Math.max(1, maxDist - minDist);
  const hpSpan = Math.max(1e-6, maxHpRatio - minHpRatio);
  const threatSpan = Math.max(1e-6, maxThreat - minThreat);

  let best = entries[0].e;
  let bestScore = -Infinity;

  for (const item of entries) {
    const nearNorm = maxDist === minDist ? 1 : 1 - (item.dist - minDist) / distSpan;
    const lowNorm = maxHpRatio === minHpRatio ? 1 : 1 - (item.hpRatio - minHpRatio) / hpSpan;
    const threatNorm = maxThreat === minThreat ? 0.5 : (item.threat - minThreat) / threatSpan;

    const score =
      weights.w_nearest * nearNorm +
      weights.w_lowestHP * lowNorm +
      weights.w_threat * threatNorm;

    if (
      score > bestScore + 1e-6 ||
      (Math.abs(score - bestScore) <= 1e-6 &&
        (item.dist < hexDistance(unit, best) ||
          (item.dist === hexDistance(unit, best) && item.e.id < best.id)))
    ) {
      bestScore = score;
      best = item.e;
    }
  }

  return best;
}

/**
 * Predicts which enemy unit `selectedUnitId` will target first at tick 1,
 * matching Assassin 1-second opening stealth and nearest-enemy-first selection from `simulator.ts`.
 */
export function predictFirstTarget(
  selectedUnitId: string,
  playerUnits: readonly PlacedUnit[],
  aiUnits: readonly PlacedUnit[],
  playerWeights: ClassPSOProfile = getDefaultPSOProfile(),
  aiWeights: ClassPSOProfile = getDefaultPSOProfile()
): FirstTargetPrediction | null {
  if (playerUnits.length === 0 || aiUnits.length === 0) return null;

  const toPreview = (u: PlacedUnit, team: Team): PreviewUnit => {
    const stats = getUnitStatsForTier(u.classId, u.tier);
    return {
      id: u.id,
      team,
      classId: u.classId,
      tier: u.tier,
      q: u.q,
      r: u.r,
      range: stats.range,
      hp: stats.hp,
      maxHp: stats.hp,
      atk: stats.atk,
      baseAtkSpeed: stats.atkSpeed,
    };
  };

  const units: PreviewUnit[] = [
    ...playerUnits.map((u) => toPreview(u, 'player')),
    ...aiUnits.map((u) => toPreview(u, 'ai')),
  ].sort((a, b) => a.id.localeCompare(b.id));

  const selectedInitial = units.find((u) => u.id === selectedUnitId);
  if (!selectedInitial) return null;

  // Assassins are invisible for the first 1 second of combat, so they cannot be targeted
  // until revealed. If all opposing units are assassins, return null.
  const aliveEnemies = units.filter((u) => u.team !== selectedInitial.team);
  const visibleEnemies = aliveEnemies.filter((u) => u.classId !== 'assassin');
  if (visibleEnemies.length === 0) return null;

  const occupied = new Set(
    units.filter((u) => u.id !== selectedInitial.id).map((u) => hexKey(u.q, u.r))
  );
  const visited = new Set<string>([hexKey(selectedInitial.q, selectedInitial.r)]);
  const reached: AxialCoord[] = [];
  const queue: AxialCoord[] = [{ q: selectedInitial.q, r: selectedInitial.r }];
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    for (const n of hexNeighbors(curr.q, curr.r)) {
      const k = hexKey(n.q, n.r);
      if (occupied.has(k) || visited.has(k)) continue;
      visited.add(k);
      reached.push(n);
      queue.push(n);
    }
  }

  const reachableEnemies = visibleEnemies.filter((e) => {
    if (hexDistance(selectedInitial, e) <= selectedInitial.range) return true;
    if (selectedInitial.range === 1) {
      return hexNeighbors(e.q, e.r).some((n) => visited.has(hexKey(n.q, n.r)));
    }
    return reached.some((h) => hexDistance(h, e) <= selectedInitial.range);
  });
  const pool = reachableEnemies.length > 0 ? reachableEnemies : visibleEnemies;

  let minFirstDist = Infinity;
  for (const e of pool) {
    const d = hexDistance(selectedInitial, e);
    if (d < minFirstDist) minFirstDist = d;
  }
  const enemies = pool.filter((e) => hexDistance(selectedInitial, e) === minFirstDist);
  const weights =
    selectedInitial.team === 'player'
      ? playerWeights[selectedInitial.classId]
      : aiWeights[selectedInitial.classId];

  const picked = scoreAndPickTarget(selectedInitial, enemies, weights);
  if (!picked) return null;

  return {
    unitId: selectedInitial.id,
    unitTeam: selectedInitial.team,
    targetId: picked.id,
    targetTeam: picked.team,
    targetClassId: picked.classId,
    targetTier: picked.tier,
    targetQ: picked.q,
    targetR: picked.r,
  };
}

export function formatUnitShortName(classId: UnitClassId, team: Team, tier: 1 | 2 | 3): string {
  const def = CLASS_DEFS[classId];
  return `${team === 'player' ? def.playerName : def.aiName} T${tier}`;
}
