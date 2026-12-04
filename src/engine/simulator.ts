import { CLASS_BALANCE, CLASS_DEFS, getDefaultPSOProfile, getUnitStatsForTier } from './classes';
import {
  GRID_COLS,
  GRID_ROWS,
  HEX_DIRS,
  axialToOffset,
  closestHexDir,
  defaultFacingDir,
  getArcherVolleyAngles,
  getFlowerCluster,
  getFrontDirs,
  getThreeRayArrowHexes,
  getTwoRearHexes,
  hexDistance,
  hexKey,
  hexNeighbors,
  isAttackFromFront,
  isAttackFromRear,
  isValidHex,
  offsetToAxial,
} from './hex';
import { SeededRNG } from './rng';
import {
  AxialCoord,
  BattleResult,
  BattleSnapshot,
  BattleUnitState,
  ClassPSOProfile,
  CombatLogEntry,
  PSOWeights,
  PlacedUnit,
  Team,
  VisualEffect,
} from './types';

export interface SimulationOptions {
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  playerWeights?: ClassPSOProfile;
  aiWeights?: ClassPSOProfile;
  seed: number;
  isOverclock: boolean;
  recordSnapshots?: boolean;
  recordLogs?: boolean;
}

interface SimContext {
  tick: number;
  units: BattleUnitState[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  rng: SeededRNG;
  isOverclock: boolean;
  recordSnapshots: boolean;
  recordLogs: boolean;
  logs: CombatLogEntry[];
  effects: VisualEffect[];
  effectSeq: number;
  initialPlayerMaxHp: number;
  initialAiMaxHp: number;
}

const MAX_TICKS = Math.round((CLASS_BALANCE.maxBattleSec * 1000) / CLASS_BALANCE.tickMs); // 600 (30.0s)
const SUDDEN_DEATH_HARD_CAP = MAX_TICKS + 400;
const OVERCLOCK_TICKS = Math.round((CLASS_BALANCE.overclockIntervalSec * 1000) / CLASS_BALANCE.tickMs); // 40
const SUPER_WAIT_TICKS = Math.round((CLASS_BALANCE.superWaitFallbackSec * 1000) / CLASS_BALANCE.tickMs); // 60
const ASSASSIN_STEALTH_TICKS = Math.round((CLASS_BALANCE.assassinStealthSec * 1000) / CLASS_BALANCE.tickMs); // 20 (1.0s)

function getMoveTicks(unit: BattleUnitState): number {
  return Math.max(1, Math.round(1000 / unit.moveSpeed / CLASS_BALANCE.tickMs));
}

function toBattleUnit(placed: PlacedUnit, team: Team): BattleUnitState {
  const stats = getUnitStatsForTier(placed.classId, placed.tier);
  return {
    id: placed.id,
    team,
    classId: placed.classId,
    tier: placed.tier,
    q: placed.q,
    r: placed.r,
    hp: stats.hp,
    maxHp: stats.hp,
    atk: stats.atk,
    def: stats.def,
    baseAtkSpeed: stats.atkSpeed,
    moveSpeed: stats.moveSpeed,
    range: stats.range,
    critRate: stats.critRate,
    maxEnergy: stats.energyCost,
    energy: 0,
    shield: 0,
    shieldTicks: 0,
    tauntTicks: 0,
    tauntSourceId: null,
    freezeTicks: 0,
    stunTicks: 0,
    slowTicks: 0,
    attackCount: 0,
    atkSpeedStacks: 0,
    hpLostRemainder: 0,
    actionCooldownTicks: 2, // slight initial cadence
    moveCooldownTicks: 2,
    superWaitTicks: 0,
    facingDir: defaultFacingDir(team),
    targetId: null,
    alive: true,
    hitFlashTicks: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
  };
}

function unitLabel(u: BattleUnitState): string {
  const name = u.team === 'player' ? CLASS_DEFS[u.classId].playerName : CLASS_DEFS[u.classId].aiName;
  return `${name} T${u.tier}`;
}

function addLog(ctx: SimContext, team: Team | 'system', type: CombatLogEntry['type'], message: string, sourceId?: string, targetId?: string) {
  if (!ctx.recordLogs) return;
  ctx.logs.push({
    tick: ctx.tick,
    timeSec: +(ctx.tick * (CLASS_BALANCE.tickMs / 1000)).toFixed(2),
    team,
    type,
    message,
    sourceId,
    targetId,
  });
}

function addEffect(ctx: SimContext, eff: Omit<VisualEffect, 'id' | 'maxTtlTicks'>) {
  if (!ctx.recordSnapshots) return;
  ctx.effectSeq += 1;
  ctx.effects.push({
    ...eff,
    id: `fx_${ctx.tick}_${ctx.effectSeq}`,
    maxTtlTicks: eff.ttlTicks,
  });
}

function gainEnergy(unit: BattleUnitState, amount: number) {
  if (!unit.alive) return;
  unit.energy = Math.min(unit.maxEnergy, unit.energy + amount);
}

function getWeightsForUnit(ctx: SimContext, unit: BattleUnitState): PSOWeights {
  return unit.team === 'player' ? ctx.playerWeights[unit.classId] : ctx.aiWeights[unit.classId];
}

function getEffectiveAtkSpeed(unit: BattleUnitState): number {
  const rampMult = 1 + unit.atkSpeedStacks * CLASS_BALANCE.archerRampPctPerStack;
  const slowMult = unit.slowTicks > 0 ? 1 - CLASS_BALANCE.archerSuperSlowPctT3 : 1;
  return Math.max(0.2, unit.baseAtkSpeed * rampMult * slowMult);
}

function getEffectiveAtk(unit: BattleUnitState): number {
  let atk = unit.atk;
  if (unit.classId === 'barbarian' && unit.hp < unit.maxHp * CLASS_BALANCE.barbarianFrenzyHpThreshold) {
    atk += CLASS_BALANCE.barbarianFrenzyAtkBonus;
  }
  return atk;
}

function getActionIntervalTicks(unit: BattleUnitState): number {
  return Math.max(2, Math.round(20 / getEffectiveAtkSpeed(unit)));
}

function getOccupiedSet(ctx: SimContext, excludeId?: string): Set<string> {
  const set = new Set<string>();
  for (const u of ctx.units) {
    if (u.alive && u.id !== excludeId) {
      set.add(hexKey(u.q, u.r));
    }
  }
  return set;
}

function getUnitAtHex(ctx: SimContext, q: number, r: number): BattleUnitState | undefined {
  return ctx.units.find((u) => u.alive && u.q === q && u.r === r);
}

const BOARD_CELLS = GRID_ROWS * GRID_COLS;
const CELL_Q = new Int8Array(BOARD_CELLS);
const CELL_R = new Int8Array(BOARD_CELLS);
const CELL_COL = new Uint8Array(BOARD_CELLS);
const CELL_NEIGHBORS: number[][] = Array.from({ length: BOARD_CELLS }, () => []);

for (let row = 0; row < GRID_ROWS; row++) {
  for (let col = 0; col < GRID_COLS; col++) {
    const idx = row * GRID_COLS + col;
    const { q, r } = offsetToAxial(col, row);
    CELL_Q[idx] = q;
    CELL_R[idx] = r;
    CELL_COL[idx] = col;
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

function hexIndex(q: number, r: number): number {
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
const bfsFirstStep = new Int8Array(BOARD_CELLS);
const bfsQueue = new Int8Array(BOARD_CELLS);
const bfsStartNeighbors = new Int8Array(6);

function runBfsFromUnit(
  ctx: SimContext,
  unit: BattleUnitState,
  preferredTarget?: AxialCoord
): number {
  bfsOccupied.fill(0);
  for (const u of ctx.units) {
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
    if (!bfsOccupied[nIdx]) {
      bfsStartNeighbors[snLen++] = nIdx;
    }
  }

  if (preferredTarget && snLen > 1) {
    const centerCol = (GRID_COLS - 1) / 2;
    for (let i = 1; i < snLen; i++) {
      const key = bfsStartNeighbors[i];
      const keyDist = axialDistByIdx(key, preferredTarget.q, preferredTarget.r);
      const keyCenter = Math.abs(CELL_COL[key] - centerCol);
      let j = i - 1;
      while (j >= 0) {
        const cur = bfsStartNeighbors[j];
        const curDist = axialDistByIdx(cur, preferredTarget.q, preferredTarget.r);
        const curCenter = Math.abs(CELL_COL[cur] - centerCol);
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
    const fs = bfsFirstStep[currIdx];
    const neighbors = CELL_NEIGHBORS[currIdx];
    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      if (bfsOccupied[nIdx] || bfsVisited[nIdx]) continue;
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

function scoreTargetPool(
  unit: BattleUnitState,
  pool: BattleUnitState[],
  weights: PSOWeights
): BattleUnitState {
  let candidates = pool;
  if (unit.attackCount === 0 && candidates.length > 1) {
    let minFirstDist = Infinity;
    for (const e of candidates) {
      const d = hexDistance(unit, e);
      if (d < minFirstDist) minFirstDist = d;
    }
    candidates = candidates.filter((e) => hexDistance(unit, e) === minFirstDist);
  }
  if (candidates.length === 1) return candidates[0];

  let minDist = Infinity;
  let maxDist = -Infinity;
  let minHpRatio = Infinity;
  let maxHpRatio = -Infinity;
  let minThreat = Infinity;
  let maxThreat = -Infinity;

  const entries = candidates.map((e) => {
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

function selectTarget(ctx: SimContext, unit: BattleUnitState, weights: PSOWeights): BattleUnitState | null {
  const aliveEnemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  if (aliveEnemies.length === 0) return null;

  if (unit.tauntTicks > 0 && unit.tauntSourceId) {
    const taunter = aliveEnemies.find((e) => e.id === unit.tauntSourceId);
    if (taunter) return taunter;
  }

  // Assassins are invisible for the first 1 second of the match so they cannot be targeted
  // until revealed. If all remaining enemies are invisible assassins, units do nothing until reveal.
  const isStealthWindow = ctx.tick <= ASSASSIN_STEALTH_TICKS;
  const visibleEnemies = isStealthWindow
    ? aliveEnemies.filter((e) => e.classId !== 'assassin')
    : aliveEnemies;
  if (visibleEnemies.length === 0) return null;

  const initialPick = scoreTargetPool(unit, visibleEnemies, weights);
  if (hexDistance(unit, initialPick) <= unit.range || visibleEnemies.length === 1) {
    return initialPick;
  }

  // Only check BFS reachability when the preferred target is currently out of range
  const qLen = runBfsFromUnit(ctx, unit);
  if (isEnemyReachableFromBfs(unit, initialPick, qLen)) {
    return initialPick;
  }

  const reachableEnemies = visibleEnemies.filter((e) => isEnemyReachableFromBfs(unit, e, qLen));
  if (reachableEnemies.length === 0) {
    return initialPick;
  }
  return scoreTargetPool(unit, reachableEnemies, weights);
}

function applyDamage(
  ctx: SimContext,
  attacker: BattleUnitState | null,
  defender: BattleUnitState,
  rawDamage: number,
  opts: {
    isRanged: boolean;
    isCrit: boolean;
    ignoreDef?: number;
    allowReflect?: boolean;
    label?: string;
    sourceHex?: AxialCoord;
  }
): { dealt: number; killed: boolean } {
  if (!defender.alive) return { dealt: 0, killed: false };

  const effectiveDef = Math.max(0, defender.def - (opts.ignoreDef ?? 0));
  let dmg = Math.max(1, rawDamage - effectiveDef);

  // Knight / Aegis Passive: front-3-hex damage reduction
  const srcCoord = opts.sourceHex ?? (attacker ? { q: attacker.q, r: attacker.r } : null);
  if (defender.classId === 'knight' && srcCoord && isAttackFromFront(defender, defender.facingDir, srcCoord)) {
    dmg = Math.max(1, dmg - CLASS_BALANCE.knightFrontReduction);
  }

  // Knight / Aegis Tier 2 Passive: rear-2-hex allies take 1 less damage from ranged attacks
  if (opts.isRanged) {
    const protectedByKnight = ctx.units.some((ally) => {
      if (!ally.alive || ally.team !== defender.team || ally.classId !== 'knight' || ally.tier < 2 || ally.id === defender.id) {
        return false;
      }
      const rearHexes = getTwoRearHexes(ally.q, ally.r, ally.facingDir);
      return rearHexes.some((h) => h.q === defender.q && h.r === defender.r);
    });
    if (protectedByKnight) {
      dmg = Math.max(1, dmg - CLASS_BALANCE.knightRearRangedReduction);
    }
  }

  let totalHitValue = dmg;
  let hpLoss = dmg;

  if (defender.shield > 0) {
    const absorbed = Math.min(defender.shield, dmg);
    defender.shield -= absorbed;
    hpLoss -= absorbed;
    if (
      opts.allowReflect !== false &&
      defender.classId === 'knight' &&
      defender.tier === 3 &&
      attacker &&
      attacker.alive &&
      absorbed > 0
    ) {
      applyDamage(ctx, defender, attacker, CLASS_BALANCE.knightReflectDamage, {
        isRanged: false,
        isCrit: false,
        allowReflect: false,
        label: 'Shield Reflect',
      });
    }
  }

  const actualHpLost = Math.min(defender.hp, hpLoss);
  defender.hp -= actualHpLost;
  defender.damageTaken += totalHitValue;
  defender.hitFlashTicks = 3;

  if (attacker) {
    attacker.damageDealt += totalHitValue;
  }

  // Tank / Bruiser energy on 4 HP lost
  if (actualHpLost > 0 && CLASS_DEFS[defender.classId].isTankOrBruiser) {
    defender.hpLostRemainder += actualHpLost;
    while (defender.hpLostRemainder >= 4) {
      defender.hpLostRemainder -= 4;
      gainEnergy(defender, 1);
    }
  }

  addEffect(ctx, {
    type: 'damage',
    team: attacker?.team ?? (defender.team === 'player' ? 'ai' : 'player'),
    q: defender.q,
    r: defender.r,
    text: opts.isCrit ? `${totalHitValue}!` : `${totalHitValue}`,
    isCrit: opts.isCrit,
    ttlTicks: 14,
  });

  if (opts.isCrit && attacker) {
    addLog(ctx, attacker.team, 'crit', `${unitLabel(attacker)} crits ${unitLabel(defender)} for ${totalHitValue}`, attacker.id, defender.id);
  } else if (opts.label && attacker) {
    addLog(ctx, attacker.team, 'attack', `${unitLabel(attacker)} hits ${unitLabel(defender)} (${opts.label}) for ${totalHitValue}`, attacker.id, defender.id);
  }

  let killed = false;
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    killed = true;
    if (attacker && attacker.alive) {
      attacker.kills += 1;
      gainEnergy(attacker, 1);
      addLog(ctx, attacker.team, 'kill', `${unitLabel(attacker)} eliminated ${unitLabel(defender)}`, attacker.id, defender.id);
    } else {
      addLog(ctx, defender.team === 'player' ? 'ai' : 'player', 'kill', `${unitLabel(defender)} was eliminated`, undefined, defender.id);
    }
  }

  return { dealt: totalHitValue, killed };
}

function countPotentialSuperTargets(ctx: SimContext, unit: BattleUnitState, primaryTarget: BattleUnitState): number {
  const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  switch (unit.classId) {
    case 'knight': {
      // adjacent enemies taunted
      return enemies.filter((e) => hexDistance(unit, e) === 1).length;
    }
    case 'barbarian': {
      return enemies.filter((e) => hexDistance(unit, e) === 1).length;
    }
    case 'assassin': {
      const radius = unit.tier === 3 ? CLASS_BALANCE.assassinSuperRadiusT3 : CLASS_BALANCE.assassinSuperRadiusT1;
      const occupied = getOccupiedSet(ctx, unit.id);
      const candidates = enemies.filter((e) => {
        if (hexDistance(unit, e) > radius) return false;
        return hexNeighbors(e.q, e.r).some((h) => !occupied.has(hexKey(h.q, h.r)));
      });
      return candidates.length > 0 ? 1 : 0;
    }
    case 'archer': {
      const dir = closestHexDir(unit, primaryTarget, unit.facingDir);
      const perRay = getThreeRayArrowHexes(unit, dir, primaryTarget);
      let hitCount = 0;
      for (const rayHexes of perRay) {
        const raySet = new Set(rayHexes.map((h) => hexKey(h.q, h.r)));
        for (const e of enemies) {
          if (raySet.has(hexKey(e.q, e.r))) hitCount += 1;
        }
      }
      return hitCount;
    }
    case 'mage': {
      const clusterSet = new Set(getFlowerCluster(primaryTarget).map((h) => hexKey(h.q, h.r)));
      return enemies.filter((e) => clusterSet.has(hexKey(e.q, e.r))).length;
    }
  }
}

function castSuper(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): boolean {
  const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  const superName = unit.team === 'player' ? CLASS_DEFS[unit.classId].superName.player : CLASS_DEFS[unit.classId].superName.ai;

  switch (unit.classId) {
    case 'knight': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      unit.shield = CLASS_BALANCE.knightShieldHp;
      unit.shieldTicks = Math.round(CLASS_BALANCE.knightShieldDurationSec * 20);
      const tauntDuration = Math.round(CLASS_BALANCE.knightTauntDurationSec * 20);
      let taunted = 0;
      for (const e of enemies) {
        if (hexDistance(unit, e) <= 1) {
          e.tauntTicks = tauntDuration;
          e.tauntSourceId = unit.id;
          taunted++;
        }
      }
      addEffect(ctx, { type: 'taunt_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} (+9 Shield, taunted ${taunted})`, unit.id);
      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'barbarian': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const neighbors = hexNeighbors(unit.q, unit.r);
      const occupied = getOccupiedSet(ctx);
      addEffect(ctx, {
        type: 'barbarian_cleave',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        directions: [unit.facingDir],
        ttlTicks: 10,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName}!`, unit.id);
      const hitList: BattleUnitState[] = [];
      for (const n of neighbors) {
        const enemy = enemies.find((e) => e.q === n.q && e.r === n.r);
        if (enemy) hitList.push(enemy);
      }
      for (const enemy of hitList) {
        const { killed } = applyDamage(ctx, unit, enemy, CLASS_BALANCE.barbarianSuperRaw, {
          isRanged: false,
          isCrit: false,
          sourceHex: { q: unit.q, r: unit.r },
        });
        if (!killed && unit.tier === 3 && enemy.alive) {
          // Radial knockback 1 hex away from Barbarian
          const dq = enemy.q - unit.q;
          const dr = enemy.r - unit.r;
          const pushQ = enemy.q + dq;
          const pushR = enemy.r + dr;
          if (!isValidHex(pushQ, pushR) || occupied.has(hexKey(pushQ, pushR))) {
            enemy.stunTicks = Math.max(enemy.stunTicks, Math.round(CLASS_BALANCE.barbarianStunSec * 20));
            addLog(ctx, unit.team, 'status', `${unitLabel(enemy)} collided and is stunned for 1s`, unit.id, enemy.id);
          } else {
            occupied.delete(hexKey(enemy.q, enemy.r));
            enemy.q = pushQ;
            enemy.r = pushR;
            occupied.add(hexKey(enemy.q, enemy.r));
          }
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'assassin': {
      const radius = unit.tier === 3 ? CLASS_BALANCE.assassinSuperRadiusT3 : CLASS_BALANCE.assassinSuperRadiusT1;
      const occupied = getOccupiedSet(ctx, unit.id);
      const sorted = enemies
        .filter((e) => hexDistance(unit, e) <= radius)
        .sort(
          (a, b) =>
            hexDistance(unit, b) - hexDistance(unit, a) ||
            a.hp - b.hp ||
            a.id.localeCompare(b.id)
        );

      let chosenEnemy: BattleUnitState | null = null;
      let destHex: AxialCoord | null = null;

      for (const cand of sorted) {
        const freeAdj = hexNeighbors(cand.q, cand.r).filter((h) => !occupied.has(hexKey(h.q, h.r)));
        if (freeAdj.length > 0) {
          // Prefer rear hex of target if available
          const rearFree = freeAdj.filter((h) => isAttackFromRear(cand, cand.facingDir, h));
          chosenEnemy = cand;
          destHex = rearFree.length > 0 ? rearFree[0] : freeAdj[0];
          break;
        }
      }

      if (!chosenEnemy || !destHex) return false;

      const oldQ = unit.q;
      const oldR = unit.r;
      unit.q = destHex.q;
      unit.r = destHex.r;
      unit.facingDir = closestHexDir(unit, chosenEnemy, unit.facingDir);
      unit.targetId = chosenEnemy.id;

      addEffect(ctx, {
        type: 'teleport',
        team: unit.team,
        q: oldQ,
        r: oldR,
        targetQ: unit.q,
        targetR: unit.r,
        ttlTicks: 10,
      });

      const critRaw = Math.ceil(unit.atk * 1.5); // 11 at Tier 1, 12 at T2, 14 at T3
      const fromRear = isAttackFromRear(chosenEnemy, chosenEnemy.facingDir, unit);
      const ignoreDef = unit.tier >= 2 && fromRear ? CLASS_BALANCE.assassinTier2IgnoreDef : 0;

      addEffect(ctx, {
        type: 'melee_swipe',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        targetQ: chosenEnemy.q,
        targetR: chosenEnemy.r,
        isCrit: true,
        ttlTicks: 6,
      });

      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} blinks to ${unitLabel(chosenEnemy)} with ${superName}!`, unit.id, chosenEnemy.id);
      const { killed } = applyDamage(ctx, unit, chosenEnemy, critRaw, {
        isRanged: false,
        isCrit: true,
        ignoreDef,
        sourceHex: { q: unit.q, r: unit.r },
      });

      unit.energy = 0;
      unit.superWaitTicks = 0;
      if (killed && unit.tier === 3) {
        gainEnergy(unit, CLASS_BALANCE.assassinSuperKillRefundPips);
      }
      return true;
    }
    case 'archer': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const dirs = getFrontDirs(unit.facingDir);
      const rayAnglesRad = getArcherVolleyAngles(unit, unit.facingDir, target);
      const perRay = getThreeRayArrowHexes(unit, unit.facingDir, target);

      addEffect(ctx, {
        type: 'cone_rays',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        directions: dirs,
        rayAnglesRad,
        ttlTicks: 10,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} fires ${superName}!`, unit.id);

      const ignoreDef = unit.tier === 3 ? CLASS_BALANCE.archerSuperIgnoreDefT3 : 0;
      const slowTicks = Math.round(CLASS_BALANCE.archerSuperSlowSecT3 * 20);

      for (const rayHexes of perRay) {
        const raySet = new Set(rayHexes.map((h) => hexKey(h.q, h.r)));
        for (const e of enemies) {
          if (!e.alive) continue;
          if (raySet.has(hexKey(e.q, e.r))) {
            const { killed } = applyDamage(ctx, unit, e, CLASS_BALANCE.archerSuperRaw, {
              isRanged: true,
              isCrit: false,
              ignoreDef,
              sourceHex: { q: unit.q, r: unit.r },
            });
            if (!killed && unit.tier === 3 && e.alive) {
              e.slowTicks = Math.max(e.slowTicks, slowTicks);
            }
          }
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'mage': {
      // Pick target (or best cluster center among enemies in range)
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const cluster = getFlowerCluster(target);
      const clusterSet = new Set(cluster.map((h) => hexKey(h.q, h.r)));

      addEffect(ctx, {
        type: 'projectile',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        targetQ: target.q,
        targetR: target.r,
        projectileStyle: 'super_orb',
        ttlTicks: 5,
      });
      addEffect(ctx, {
        type: 'flower_aoe',
        team: unit.team,
        q: target.q,
        r: target.r,
        ttlTicks: 14,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} at (${target.q},${target.r})!`, unit.id);

      const freezeDuration = Math.round(CLASS_BALANCE.mageSuperFreezeSec * 20); // 35 ticks
      for (const e of enemies) {
        if (clusterSet.has(hexKey(e.q, e.r))) {
          const { killed } = applyDamage(ctx, unit, e, CLASS_BALANCE.mageSuperRaw, {
            isRanged: true,
            isCrit: false,
            sourceHex: { q: unit.q, r: unit.r },
          });
          if (!killed && e.alive) {
            e.freezeTicks = Math.max(e.freezeTicks, freezeDuration);
            if (unit.tier === 3) {
              // Mark pending shatter bonus by storing on unit/tag? Let's store via negative? No, add field or track via map!
              shatterMap.set(e.id, unit.id);
            }
          }
        }
      }
      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
  }
}

// Track Tier 3 Mage shatter sources per battle
let shatterMap = new Map<string, string>();

function performBasicAttack(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState) {
  unit.facingDir = closestHexDir(unit, target, unit.facingDir);
  unit.attackCount += 1;

  const isRanged = unit.range > 1;
  const fromRear = isAttackFromRear(target, target.facingDir, unit);

  let critChance = unit.critRate;
  let ignoreDef = 0;
  if (unit.classId === 'assassin' && fromRear) {
    if (unit.tier >= 2) {
      critChance = 1.0;
      ignoreDef = CLASS_BALANCE.assassinTier2IgnoreDef;
    } else {
      critChance = Math.min(1.0, critChance + CLASS_BALANCE.assassinRearCritBonus);
    }
  }

  const isCrit = ctx.rng.chance(critChance);
  const effectiveAtk = getEffectiveAtk(unit);
  const rawDamage = isCrit ? Math.ceil(effectiveAtk * 1.5) : effectiveAtk;

  if (isRanged) {
    addEffect(ctx, {
      type: 'projectile',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      projectileStyle: unit.classId === 'mage' ? 'orb' : 'arrow',
      isCrit,
      ttlTicks: 5,
    });
  } else {
    addEffect(ctx, {
      type: 'melee_swipe',
      team: unit.team,
      q: unit.q,
      r: unit.r,
      targetQ: target.q,
      targetR: target.r,
      isCrit,
      ttlTicks: 5,
    });
  }

  applyDamage(ctx, unit, target, rawDamage, {
    isRanged,
    isCrit,
    ignoreDef,
    sourceHex: { q: unit.q, r: unit.r },
  });

  // Gain +1 Energy per basic attack
  gainEnergy(unit, 1);

  // Barbarian / Crusher Passive: heal 2 HP every 3rd basic attack; Tier 2 cleave 2 adjacent hexes for 3 dmg
  if (unit.classId === 'barbarian') {
    if (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks === 0 && unit.alive) {
      const healed = Math.min(unit.maxHp - unit.hp, CLASS_BALANCE.barbarianHealAmount);
      if (healed > 0) {
        unit.hp += healed;
        addEffect(ctx, { type: 'heal', team: unit.team, q: unit.q, r: unit.r, text: `+${healed}`, ttlTicks: 12 });
      }
    }
    if (unit.tier >= 2) {
      // 2 hexes adjacent to primary target (prefer enemies adjacent to both attacker & target, then any enemies adjacent to target)
      const targetNeighbors = hexNeighbors(target.q, target.r);
      const cleaveCandidates = ctx.units
        .filter(
          (e) =>
            e.alive &&
            e.team !== unit.team &&
            e.id !== target.id &&
            targetNeighbors.some((n) => n.q === e.q && n.r === e.r)
        )
        .sort((a, b) => hexDistance(unit, a) - hexDistance(unit, b) || a.id.localeCompare(b.id))
        .slice(0, 2);

      for (const c of cleaveCandidates) {
        addEffect(ctx, {
          type: 'cleave_arc',
          team: unit.team,
          q: unit.q,
          r: unit.r,
          targetQ: c.q,
          targetR: c.r,
          ttlTicks: 6,
        });
        applyDamage(ctx, unit, c, CLASS_BALANCE.barbarianCleaveDamage, {
          isRanged: false,
          isCrit: false,
          label: 'Cleave',
          sourceHex: { q: unit.q, r: unit.r },
        });
      }
    }
  }

  // Archer / Bolt Passive: attack speed ramp
  if (unit.classId === 'archer') {
    const interval = unit.tier >= 2 ? CLASS_BALANCE.archerRampIntervalT2 : CLASS_BALANCE.archerRampIntervalT1;
    const maxStacks = unit.tier >= 2 ? CLASS_BALANCE.archerRampMaxStacksT2 : CLASS_BALANCE.archerRampMaxStacksT1;
    if (unit.attackCount % interval === 0 && unit.atkSpeedStacks < maxStacks) {
      unit.atkSpeedStacks += 1;
    }
  }

  // Mage / Tesla Passive: splash to 6 hexes adjacent to primary target
  if (unit.classId === 'mage') {
    const splashPct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
    const splashRaw = Math.ceil(effectiveAtk * splashPct);
    const targetAdj = hexNeighbors(target.q, target.r);
    const splashTargets = ctx.units.filter(
      (e) =>
        e.alive &&
        e.team !== unit.team &&
        e.id !== target.id &&
        targetAdj.some((h) => h.q === e.q && h.r === e.r)
    );
    for (const s of splashTargets) {
      addEffect(ctx, {
        type: 'splash_arc',
        team: unit.team,
        q: target.q,
        r: target.r,
        targetQ: s.q,
        targetR: s.r,
        ttlTicks: 6,
      });
      applyDamage(ctx, unit, s, splashRaw, {
        isRanged: true,
        isCrit: false,
        label: 'Splash',
        sourceHex: { q: unit.q, r: unit.r },
      });
    }
    if (unit.tier >= 2 && splashTargets.length >= 2) {
      gainEnergy(unit, 1);
    }
  }
}

function moveUnit(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights) {
  const occupied = getOccupiedSet(ctx, unit.id);
  const neighbors = hexNeighbors(unit.q, unit.r).filter((h) => !occupied.has(hexKey(h.q, h.r)));
  if (neighbors.length === 0) return;

  const dist = hexDistance(unit, target);

  // Ranged kiting check
  if (unit.range > 1) {
    const desiredDist = unit.range + (1 - unit.range) * (1 - weights.d_kite);
    if (dist < desiredDist && dist < unit.range) {
      // Find nearest enemy to kite away from
      const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
      let nearestEnemy = target;
      let nearestD = dist;
      for (const e of enemies) {
        const d = hexDistance(unit, e);
        if (d < nearestD) {
          nearestD = d;
          nearestEnemy = e;
        }
      }
      let bestKite: AxialCoord | null = null;
      let bestKiteScore = -Infinity;
      for (const n of neighbors) {
        const dEnemy = hexDistance(n, nearestEnemy);
        const dTarget = hexDistance(n, target);
        if (dEnemy > nearestD && dTarget <= unit.range) {
          const score = dEnemy * 10 - dTarget;
          if (score > bestKiteScore) {
            bestKiteScore = score;
            bestKite = n;
          }
        }
      }
      if (bestKite) {
        unit.q = bestKite.q;
        unit.r = bestKite.r;
        unit.facingDir = closestHexDir(unit, target, unit.facingDir);
        unit.moveCooldownTicks = getMoveTicks(unit);
        return;
      }
    }
  }

  // Advance toward target if out of range (BFS around allies, enemies, and invisible blockers)
  if (dist > unit.range) {
    const qLen = runBfsFromUnit(ctx, unit, target);
    if (qLen === 0) return;

    const centerCol = (GRID_COLS - 1) / 2;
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
        const cDiff = Math.abs(CELL_COL[fsIdx] - centerCol);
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
    if (bestFirstIdx === -1) {
      let minReachDist = dist;
      let minSteps = Infinity;
      for (let i = 0; i < qLen; i++) {
        const idx = bfsQueue[i];
        const hd = axialDistByIdx(idx, target.q, target.r);
        if (hd >= dist) continue;
        const s = bfsSteps[idx];
        const fsIdx = bfsFirstStep[idx];
        const cDiff = Math.abs(CELL_COL[fsIdx] - centerCol);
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

    if (bestFirstIdx !== -1) {
      unit.q = CELL_Q[bestFirstIdx];
      unit.r = CELL_R[bestFirstIdx];
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      unit.moveCooldownTicks = getMoveTicks(unit);
    }
  }
}

function captureSnapshot(ctx: SimContext): BattleSnapshot {
  const isSuddenDeath = ctx.tick > MAX_TICKS;
  const overclockCountdownMs =
    ctx.isOverclock && !isSuddenDeath
      ? (OVERCLOCK_TICKS - (ctx.tick % OVERCLOCK_TICKS)) * CLASS_BALANCE.tickMs
      : null;

  return {
    tick: ctx.tick,
    elapsedMs: ctx.tick * CLASS_BALANCE.tickMs,
    units: ctx.units.map((u) => ({ ...u })),
    effects: ctx.effects.map((e) => ({ ...e })),
    overclockCountdownMs,
    isSuddenDeath,
  };
}

export function runBattleSimulation(options: SimulationOptions): BattleResult {
  const rng = new SeededRNG(options.seed);
  const playerWeights = options.playerWeights ?? getDefaultPSOProfile();
  const aiWeights = options.aiWeights ?? getDefaultPSOProfile();

  const units: BattleUnitState[] = [
    ...options.playerFormation.map((u) => toBattleUnit(u, 'player')),
    ...options.aiFormation.map((u) => toBattleUnit(u, 'ai')),
  ];

  // Deterministic turn-order tie breaking via id
  units.sort((a, b) => a.id.localeCompare(b.id));

  const initialPlayerMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'player').reduce((s, u) => s + u.maxHp, 0)
  );
  const initialAiMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.maxHp, 0)
  );

  shatterMap = new Map<string, string>();

  const ctx: SimContext = {
    tick: 0,
    units,
    playerWeights,
    aiWeights,
    rng,
    isOverclock: options.isOverclock,
    recordSnapshots: !!options.recordSnapshots,
    recordLogs: !!options.recordLogs,
    logs: [],
    effects: [],
    effectSeq: 0,
    initialPlayerMaxHp,
    initialAiMaxHp,
  };

  const snapshots: BattleSnapshot[] = [];
  if (ctx.recordSnapshots) {
    snapshots.push(captureSnapshot(ctx));
  }

  while (ctx.tick < SUDDEN_DEATH_HARD_CAP) {
    const playerAlive = ctx.units.some((u) => u.alive && u.team === 'player');
    const aiAlive = ctx.units.some((u) => u.alive && u.team === 'ai');
    if (!playerAlive || !aiAlive) break;

    ctx.tick += 1;

    // Decay visual effects
    if (ctx.recordSnapshots && ctx.effects.length > 0) {
      ctx.effects = ctx.effects
        .map((e) => ({ ...e, ttlTicks: e.ttlTicks - 1 }))
        .filter((e) => e.ttlTicks > 0);
    }

    // Time Up (30.0s): Sudden Death — all units pause in place and rapidly lose HP until last unit stands
    if (ctx.tick > MAX_TICKS) {
      if (ctx.tick === MAX_TICKS + 1) {
        addLog(
          ctx,
          'system',
          'overclock',
          'Time Up (30.0s): Sudden Death! All units halt and HP rapidly drains.'
        );
      }

      const sdStep = ctx.tick - MAX_TICKS;
      for (const u of ctx.units) {
        if (!u.alive) continue;
        if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
        u.hp = Math.max(0, u.hp - 1);
        if (sdStep % 4 === 1 && u.hp > 0) {
          u.hitFlashTicks = 1;
        }
        if (u.hp <= 0) {
          u.hp = 0;
          u.alive = false;
          addLog(
            ctx,
            u.team === 'player' ? 'ai' : 'player',
            'kill',
            `${unitLabel(u)} fell to Time-Up HP drain`,
            undefined,
            u.id
          );
        }
      }

      if (ctx.recordSnapshots) {
        snapshots.push(captureSnapshot(ctx));
      }
      continue;
    }

    // Singularity Overclock (Year 5): +1 Energy Pip every 2 seconds
    if (ctx.isOverclock && ctx.tick % OVERCLOCK_TICKS === 0) {
      for (const u of ctx.units) {
        if (u.alive) gainEnergy(u, 1);
      }
      addLog(ctx, 'system', 'overclock', 'Singularity Overclock: +1 Mana to all units');
    }

    // Tick down status timers & cooldowns
    for (const u of ctx.units) {
      if (!u.alive) continue;
      if (u.hitFlashTicks > 0) u.hitFlashTicks -= 1;
      if (u.shieldTicks > 0) {
        u.shieldTicks -= 1;
        if (u.shieldTicks === 0) u.shield = 0;
      }
      if (u.tauntTicks > 0) {
        u.tauntTicks -= 1;
        if (u.tauntTicks === 0) u.tauntSourceId = null;
      }
      if (u.slowTicks > 0) u.slowTicks -= 1;
      if (u.stunTicks > 0) u.stunTicks -= 1;

      if (u.freezeTicks > 0) {
        u.freezeTicks -= 1;
        if (u.freezeTicks === 0 && shatterMap.has(u.id)) {
          const casterId = shatterMap.get(u.id)!;
          shatterMap.delete(u.id);
          const caster = ctx.units.find((c) => c.id === casterId) ?? null;
          addEffect(ctx, { type: 'shatter', team: caster?.team ?? 'player', q: u.q, r: u.r, ttlTicks: 10 });
          applyDamage(ctx, caster, u, CLASS_BALANCE.mageSuperShatterBonus, {
            isRanged: true,
            isCrit: false,
            label: 'Freeze Shatter',
          });
        }
      }

      if (u.alive && u.freezeTicks <= 0 && u.stunTicks <= 0) {
        if (u.actionCooldownTicks > 0) u.actionCooldownTicks -= 1;
        if (u.moveCooldownTicks > 0) u.moveCooldownTicks -= 1;
        if (u.energy >= u.maxEnergy) u.superWaitTicks += 1;
      }
    }

    // Deterministic shuffled unit order per tick to avoid persistent index bias
    const order = [...ctx.units].filter((u) => u.alive);
    if (order.length > 1) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng.next() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
    }

    for (const u of order) {
      if (!u.alive) continue;
      if (u.freezeTicks > 0 || u.stunTicks > 0) continue;

      const weights = getWeightsForUnit(ctx, u);
      const target = selectTarget(ctx, u, weights);
      if (!target) {
        u.targetId = null;
        continue;
      }

      u.targetId = target.id;

      // Movement phase (step toward or kite)
      if (u.moveCooldownTicks <= 0) {
        moveUnit(ctx, u, target, weights);
      }

      // Action phase
      const distAfterMove = hexDistance(u, target);
      if (u.actionCooldownTicks <= 0) {
        if (u.energy >= u.maxEnergy) {
          const minTargets = u.classId === 'assassin' ? 1 : 1 + Math.round(weights.p_super * 2);
          const potential = countPotentialSuperTargets(ctx, u, target);
          const canCastNow = potential >= minTargets || u.superWaitTicks >= SUPER_WAIT_TICKS;
          if (canCastNow && (u.classId === 'knight' || u.classId === 'assassin' || distAfterMove <= u.range || u.classId === 'archer')) {
            const casted = castSuper(ctx, u, target);
            if (casted) {
              u.actionCooldownTicks = getActionIntervalTicks(u);
              continue;
            }
          }
        }

        if (distAfterMove <= u.range) {
          performBasicAttack(ctx, u, target);
          u.actionCooldownTicks = getActionIntervalTicks(u);
        }
      }
    }

    if (ctx.recordSnapshots) {
      snapshots.push(captureSnapshot(ctx));
    }
  }

  const livingPlayer = ctx.units.filter((u) => u.alive && u.team === 'player');
  const livingAi = ctx.units.filter((u) => u.alive && u.team === 'ai');

  const playerHpSum = livingPlayer.reduce((s, u) => s + u.hp, 0);
  const aiHpSum = livingAi.reduce((s, u) => s + u.hp, 0);

  const playerRemainingHpPct = +(playerHpSum / initialPlayerMaxHp).toFixed(4);
  const aiRemainingHpPct = +(aiHpSum / initialAiMaxHp).toFixed(4);

  let winner: Team;
  if (livingPlayer.length > 0 && livingAi.length === 0) {
    winner = 'player';
  } else if (livingAi.length > 0 && livingPlayer.length === 0) {
    winner = 'ai';
  } else if (Math.abs(playerRemainingHpPct - aiRemainingHpPct) > 1e-6) {
    winner = playerRemainingHpPct > aiRemainingHpPct ? 'player' : 'ai';
  } else if (livingPlayer.length !== livingAi.length) {
    winner = livingPlayer.length > livingAi.length ? 'player' : 'ai';
  } else {
    winner = 'player';
  }

  const playerTotalDamage = ctx.units.filter((u) => u.team === 'player').reduce((s, u) => s + u.damageDealt, 0);
  const aiTotalDamage = ctx.units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.damageDealt, 0);

  return {
    winner,
    ticks: ctx.tick,
    durationMs: ctx.tick * CLASS_BALANCE.tickMs,
    seed: options.seed,
    playerRemainingHpPct,
    aiRemainingHpPct,
    playerSurvivors: livingPlayer.length,
    aiSurvivors: livingAi.length,
    playerTotalDamage,
    aiTotalDamage,
    finalUnits: ctx.units.map((u) => ({ ...u })),
    logs: ctx.logs,
    snapshots: ctx.recordSnapshots ? snapshots : undefined,
  };
}
