import { CLASS_BALANCE, CLASS_DEFS, COMBAT_RULES_VERSION, SynergyTag, getDefaultPSOProfile, getUnitStatsForTier } from './classes';
import {
  BATTLEFIELD_CONFIG,
  CENTER_ROW,
  GRID_COLS,
  GRID_ROWS,
  HEX_DIRS,
  axialToOffset,
  closestHexDir,
  defaultFacingDir,
  getArcherVolleyAngles,
  getFlowerCluster,
  getFrontDirs,
  getVolleyArrowHexes,
  hexDistance,
  hexKey,
  hexNeighbors,
  isAttackFromRear,
  isAttackFromFront,
  isHexInTeamZone,
  isValidHex,
  offsetToAxial,
} from './hex';
import { SeededRNG } from './rng';
import {
  AxialCoord,
  BattleResult,
  BattleSnapshot,
  BattleUnitState,
  BattleFitnessSnapshot,
  BattleFitnessSideSnapshot,
  ClassPSOProfile,
  CombatLogEntry,
  PSOWeights,
  PlacedUnit,
  ShadowSlashTier3Event,
  Team,
  UnitClassId,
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
  assassinExperiment?: 'opening-stealth' | 'teleport-reach' | 'opening-mobility';
}

interface SimContext {
  tick: number;
  units: BattleUnitState[];
  playerWeights: ClassPSOProfile;
  aiWeights: ClassPSOProfile;
  rng: SeededRNG;
  isOverclock: boolean;
  assassinExperiment?: SimulationOptions['assassinExperiment'];
  recordSnapshots: boolean;
  recordLogs: boolean;
  logs: CombatLogEntry[];
  effects: VisualEffect[];
  effectSeq: number;
  initialPlayerMaxHp: number;
  initialAiMaxHp: number;
  synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>>;
  frostFields: { ownerId: string; hexes: AxialCoord[]; ticks: number }[];
}

type TargetingContext = Pick<SimContext, 'units' | 'synergyRanks'>;

const MAX_TICKS = Math.round((CLASS_BALANCE.maxBattleSec * 1000) / CLASS_BALANCE.tickMs); // 600 (30.0s)
const SUDDEN_DEATH_HARD_CAP = MAX_TICKS + 400;
const OVERCLOCK_TICKS = Math.round((CLASS_BALANCE.overclockIntervalSec * 1000) / CLASS_BALANCE.tickMs); // 40
const SUPER_WAIT_TICKS = Math.round((CLASS_BALANCE.superWaitFallbackSec * 1000) / CLASS_BALANCE.tickMs); // 60
const TICKS_PER_SECOND = 1000 / CLASS_BALANCE.tickMs;
const VANISH_TICKS = Math.round(CLASS_BALANCE.assassinStealthSec * TICKS_PER_SECOND);
const AMBUSH_MULTIPLIER = 1.3;
const SHADOW_SLASH_EFFECT_TICKS = 8;

function getMoveTicks(ctx: SimContext, unit: BattleUnitState): number {
  const frenzy = unit.frenzyTicks > 0
    ? (unit.tier >= 2 ? CLASS_BALANCE.barbarianFrenzyMovePctT2 : CLASS_BALANCE.barbarianFrenzyMovePctT1)
    : 0;
  const hasSkirmisher = CLASS_DEFS[unit.classId].tags.includes('skirmisher');
  const skirmisherRank = hasSkirmisher ? ctx.synergyRanks[unit.team].skirmisher ?? 0 : 0;
  const skirmisher = skirmisherRank === 3 ? 0.2 : skirmisherRank === 2 ? 0.1 : 0;
  const frost = unit.moveSlowTicks > 0 ? 1 - CLASS_BALANCE.mageFrostMoveSlowPct : 1;
  const openingMobility = ctx.assassinExperiment === 'opening-mobility' && unit.initialVanishTicks > 0 ? 1.25 : 1;
  return Math.max(1, Math.round(1000 / (unit.moveSpeed * (1 + frenzy + skirmisher) * frost * openingMobility) / CLASS_BALANCE.tickMs));
}

function toBattleUnit(placed: PlacedUnit, team: Team, experiment?: SimulationOptions['assassinExperiment']): BattleUnitState {
  const stats = getUnitStatsForTier(placed.classId, placed.tier);
  const initialVanishTicks = placed.classId === 'assassin'
    ? VANISH_TICKS * ((placed.tier >= 2 ? 2 : 1) + Number(experiment === 'opening-stealth'))
    : 0;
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
    atkSlowTicks: 0,
    moveSlowTicks: 0,
    attackCount: 0,
    incomingAttackCount: 0,
    atkSpeedStacks: 0,
    hpLostRemainder: 0,
    frenzyTicks: 0,
    frenzyUsed: false,
    initialVanishTicks,
    killVanishTicks: 0,
    vanishTicks: initialVanishTicks,
    vanishBonusReady: placed.classId === 'assassin' && placed.tier >= 2,
    overdriveTicks: 0,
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

function isUnitInvisible(unit: BattleUnitState): boolean {
  return unit.classId === 'assassin' && (unit.initialVanishTicks > 0 || unit.killVanishTicks > 0);
}

function syncVanishTicks(unit: BattleUnitState): void {
  unit.vanishTicks = Math.max(unit.initialVanishTicks, unit.killVanishTicks);
}

function clearVanish(unit: BattleUnitState): void {
  unit.initialVanishTicks = 0;
  unit.killVanishTicks = 0;
  unit.vanishTicks = 0;
  unit.vanishBonusReady = false;
}

function cancelKillVanish(ctx: SimContext, unit: BattleUnitState, action: 'basic attack' | 'Shadow Slash'): void {
  if (unit.killVanishTicks <= 0) return;
  unit.killVanishTicks = 0;
  syncVanishTicks(unit);
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit)} loses kill-triggered invisibility after ${action}`, unit.id);
  }
}

function activateKillVanish(ctx: SimContext, unit: BattleUnitState): void {
  unit.killVanishTicks = VANISH_TICKS * (unit.tier >= 2 ? 2 : 1);
  unit.vanishBonusReady = unit.tier >= 2;
  syncVanishTicks(unit);
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = null;
    }
  }
  if (ctx.recordLogs) {
    addLog(ctx, unit.team, 'status', `${unitLabel(unit)} activates kill-triggered Vanish`, unit.id);
  }
  addEffect(ctx, { type: 'aoe_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
}

function endVanish(ctx: SimContext, reason: 'Sudden Death' | 'combat end'): void {
  for (const unit of ctx.units) {
    if (unit.classId !== 'assassin') continue;
    if (ctx.recordLogs && isUnitInvisible(unit)) {
      addLog(ctx, unit.team, 'status', `${unitLabel(unit)}'s Vanish ends at ${reason}`, unit.id);
    }
    clearVanish(unit);
  }
}

function unitLabel(u: BattleUnitState): string {
  const name = u.team === 'player' ? CLASS_DEFS[u.classId].playerName : CLASS_DEFS[u.classId].aiName;
  return `${name} T${u.tier}`;
}

function addLog(ctx: SimContext, team: Team | 'system', type: CombatLogEntry['type'], message: string, sourceId?: string, targetId?: string): CombatLogEntry | undefined {
  if (!ctx.recordLogs) return;
  const entry = {
    tick: ctx.tick,
    timeSec: +(ctx.tick * (CLASS_BALANCE.tickMs / 1000)).toFixed(2),
    team,
    type,
    message,
    sourceId,
    targetId,
  } satisfies CombatLogEntry;
  ctx.logs.push(entry);
  return entry;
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

function buildSynergyRanks(formation: readonly PlacedUnit[]): Partial<Record<SynergyTag, 2 | 3>> {
  const counts: Partial<Record<SynergyTag, number>> = {};
  for (const unit of formation) {
    for (const tag of CLASS_DEFS[unit.classId].tags) counts[tag] = (counts[tag] ?? 0) + 1;
  }
  const ranks: Partial<Record<SynergyTag, 2 | 3>> = {};
  for (const tag of Object.keys(counts) as SynergyTag[]) {
    const count = counts[tag] ?? 0;
    if (count >= 3) ranks[tag] = 3;
    else if (count >= 2) ranks[tag] = 2;
  }
  return ranks;
}

function getDominionTicks(ctx: SimContext, source: BattleUnitState, durationSec: number): number {
  const rank = ctx.synergyRanks[source.team].dominion ?? 0;
  const bonus = rank === 3 ? CLASS_BALANCE.dominionDurationPctT3 : rank === 2 ? CLASS_BALANCE.dominionDurationPctT2 : 0;
  const duration = Math.min(CLASS_BALANCE.maxHardCcSec, durationSec * (1 + bonus));
  return Math.round(duration * TICKS_PER_SECOND);
}

function getVanguardThreshold(ctx: SimContext, unit: BattleUnitState): number | null {
  if (!CLASS_DEFS[unit.classId].tags.includes('vanguard')) return null;
  const rank = ctx.synergyRanks[unit.team].vanguard ?? 0;
  if (rank === 3) return CLASS_BALANCE.vanguardManaHpThresholdT3;
  if (rank === 2) return CLASS_BALANCE.vanguardManaHpThresholdT2;
  return null;
}

function applyProvocation(ctx: SimContext, knight: BattleUnitState) {
  knight.incomingAttackCount += 1;
  if (knight.incomingAttackCount % CLASS_BALANCE.knightProvocationEveryAttacks !== 0) return;
  const radius = knight.tier >= 2 ? CLASS_BALANCE.knightProvocationRadiusT2 : CLASS_BALANCE.knightProvocationRadiusT1;
  const baseDuration = knight.tier >= 2
    ? CLASS_BALANCE.knightProvocationDurationT2Sec
    : CLASS_BALANCE.knightProvocationDurationT1Sec;
  const duration = getDominionTicks(ctx, knight, baseDuration);
  let affected = 0;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== knight.team && !isUnitInvisible(enemy) && hexDistance(knight, enemy) <= radius) {
      enemy.tauntTicks = Math.max(enemy.tauntTicks, duration);
      enemy.tauntSourceId = knight.id;
      affected += 1;
    }
  }
  if (affected > 0) {
    addEffect(ctx, { type: 'taunt_ring', team: knight.team, q: knight.q, r: knight.r, ttlTicks: 12 });
    addLog(ctx, knight.team, 'status', `${unitLabel(knight)} provokes ${affected} nearby enemy${affected === 1 ? '' : 'ies'}`, knight.id);
  }
}

function getWeightsForUnit(ctx: SimContext, unit: BattleUnitState): PSOWeights {
  return unit.team === 'player' ? ctx.playerWeights[unit.classId] : ctx.aiWeights[unit.classId];
}

function getEffectiveAtkSpeed(ctx: SimContext, unit: BattleUnitState): number {
  const rampBonus = unit.atkSpeedStacks * CLASS_BALANCE.archerRampPctPerStack;
  const artilleryRank = CLASS_DEFS[unit.classId].tags.includes('artillery') ? ctx.synergyRanks[unit.team].artillery ?? 0 : 0;
  const artilleryMult = 1 + (artilleryRank === 3 ? 0.1 : artilleryRank === 2 ? 0.05 : 0);
  const frenzyMult = unit.frenzyTicks > 0
    ? 1 + (unit.tier >= 2 ? CLASS_BALANCE.barbarianFrenzySpeedPctT2 : CLASS_BALANCE.barbarianFrenzySpeedPctT1)
    : 1;
  const overdriveBonus = unit.overdriveTicks > 0 ? CLASS_BALANCE.archerOverdriveSpeedPct : 0;
  const slowMult = (unit.slowTicks > 0 ? 0.75 : 1) * (unit.atkSlowTicks > 0 ? 1 - CLASS_BALANCE.mageFrostAttackSlowPct : 1);
  return Math.max(0.2, unit.baseAtkSpeed * artilleryMult * (1 + rampBonus + overdriveBonus) * frenzyMult * slowMult);
}

function getEffectiveAtk(unit: BattleUnitState): number {
  let atk = unit.atk;
  if (unit.classId === 'barbarian' && unit.frenzyTicks > 0) {
    atk *= unit.tier >= 2 ? 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT2 : 1 + CLASS_BALANCE.barbarianFrenzyAtkPctT1;
  }
  return atk;
}

function getActionIntervalTicks(ctx: SimContext, unit: BattleUnitState): number {
  return Math.max(2, Math.round(20 / getEffectiveAtkSpeed(ctx, unit)));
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
const CELL_NEIGHBORS: number[][] = Array.from({ length: BOARD_CELLS }, () => []);

for (let row = 0; row < GRID_ROWS; row++) {
  for (let col = 0; col < GRID_COLS; col++) {
    const idx = row * GRID_COLS + col;
    const { q, r } = offsetToAxial(col, row);
    CELL_Q[idx] = q;
    CELL_R[idx] = r;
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
const bfsFirstStep = new Uint16Array(BOARD_CELLS);
const bfsQueue = new Uint16Array(BOARD_CELLS);
const bfsStartNeighbors = new Uint16Array(6);

function runBfsFromUnit(
  ctx: TargetingContext,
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

function getMageSplashTargets(ctx: TargetingContext, unit: BattleUnitState, target: BattleUnitState): BattleUnitState[] {
  const incomingDir = closestHexDir(target, unit, target.facingDir);
  const splashDirs = unit.tier >= 2
    ? [(incomingDir + 2) % 6, (incomingDir + 3) % 6, (incomingDir + 4) % 6, (incomingDir + 5) % 6]
    : [(incomingDir + 2) % 6, (incomingDir + 3) % 6];
  const splashHexes = splashDirs.map((dir) => ({ q: target.q + HEX_DIRS[dir].q, r: target.r + HEX_DIRS[dir].r }));
  return ctx.units.filter((enemy) =>
    enemy.alive && enemy.team !== unit.team && enemy.id !== target.id &&
    splashHexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
  );
}

function getEffectiveCritChance(ctx: TargetingContext, attacker: BattleUnitState): number {
  const precisionRank = CLASS_DEFS[attacker.classId].tags.includes('precision') ? ctx.synergyRanks[attacker.team].precision ?? 0 : 0;
  const critBonus = precisionRank === 3 ? 0.1 : precisionRank === 2 ? 0.05 : 0;
  return Math.min(1, attacker.critRate + critBonus);
}

function getBasicDamageOutcomes(ctx: TargetingContext, attacker: BattleUnitState, target: BattleUnitState): { normal: number; critical: number; critChance: number } {
  const baseRaw = getEffectiveAtk(attacker);
  const ambushReady = attacker.classId === 'assassin' && attacker.vanishBonusReady;
  const damageMultiplier = ambushReady ? AMBUSH_MULTIPLIER : 1;
  const normalRaw = baseRaw * damageMultiplier;
  const criticalRaw = Math.ceil(baseRaw * 1.5) * damageMultiplier;
  const adjustedDamage = (damage: number) => {
    let dealt = Math.max(1, damage - Math.max(0, target.def));
    if (target.classId === 'knight' && isAttackFromFront(target, target.facingDir, attacker)) dealt = Math.max(1, dealt - 1);
    const shieldAbsorbed = Math.min(target.shield, dealt);
    return Math.min(target.hp, Math.max(0, dealt - shieldAbsorbed));
  };
  return {
    normal: adjustedDamage(normalRaw),
    critical: adjustedDamage(criticalRaw),
    critChance: getEffectiveCritChance(ctx, attacker),
  };
}

function preference(weights: PSOWeights, key: keyof PSOWeights): number {
  const value = weights[key];
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) : 0.5;
}

function scoreTargetPool(
  ctx: TargetingContext,
  unit: BattleUnitState,
  pool: BattleUnitState[],
  weights: PSOWeights
): BattleUnitState {
  let candidates = pool;
  const invisible = isUnitInvisible(unit);
  if (unit.attackCount === 0 && candidates.length > 1 && !invisible) {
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

  const alliedUnits = unit.classId === 'knight'
    ? ctx.units.filter((ally) => ally.alive && ally.team === unit.team)
    : [];
  const weakestAlly = Math.max(0, ...alliedUnits.map((ally) => 1 - ally.hp / ally.maxHp));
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

    const nearestWeight = invisible ? 0.05 : 0.2;
    let score = nearestWeight * nearNorm + 0.1 * lowNorm + 0.1 * threatNorm;
    switch (unit.classId) {
      case 'knight': {
        const alliesThreatened = alliedUnits.filter((ally) => hexDistance(ally, item.e) <= Math.max(1, item.e.range)).length;
        const allyProtection = (alliesThreatened / Math.max(1, alliedUnits.length)) * (0.5 + 0.5 * weakestAlly);
        score += (0.2 + 0.6 * preference(weights, 'w_allyProtection')) * allyProtection;
        score += (0.2 + 0.6 * preference(weights, 'w_engagement')) * nearNorm;
        break;
      }
      case 'barbarian': {
        const clusteredEnemies = ctx.units.filter((other) => other.alive && other.team !== unit.team && hexDistance(item.e, other) <= 1).length;
        const cluster = Math.min(1, Math.max(0, clusteredEnemies - 1) / 3);
        score += (0.2 + 0.6 * preference(weights, 'w_cluster')) * cluster;
        score += (0.2 + 0.6 * preference(weights, 'w_nearest')) * nearNorm;
        break;
      }
      case 'assassin': {
        const { normal, critical, critChance } = getBasicDamageOutcomes(ctx, unit, item.e);
        const execution = critChance * Number(critical >= item.e.hp) + (1 - critChance) * Number(normal >= item.e.hp);
        const backline = item.e.range > 1 ? 1 : 0.15;
        score += (0.2 + 0.6 * preference(weights, 'w_execute')) * execution;
        score += (0.2 + 0.6 * preference(weights, 'w_backline')) * backline;
        break;
      }
      case 'archer': {
        const { normal, critical, critChance } = getBasicDamageOutcomes(ctx, unit, item.e);
        const maxHp = Math.max(1, item.e.maxHp);
        const effectiveDamage = Math.min(1, (normal / maxHp) * (1 - critChance) + (critical / maxHp) * critChance);
        score += (0.2 + 0.6 * preference(weights, 'w_effectiveDamage')) * effectiveDamage;
        break;
      }
      case 'mage': {
        const ratio = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
        const raw = getEffectiveAtk(unit) * ratio;
        const splashDamage = getMageSplashTargets(ctx, unit, item.e).reduce((sum, splashTarget) => {
          const effective = Math.max(1, raw - splashTarget.def);
          const dealt = Math.min(splashTarget.hp, Math.max(0, effective - Math.min(splashTarget.shield, effective)));
          return sum + dealt / Math.max(1, splashTarget.maxHp);
        }, 0);
        score += (0.2 + 0.6 * preference(weights, 'w_splash')) * Math.min(1, splashDamage / 2);
        break;
      }
    }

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

function selectTarget(ctx: TargetingContext, unit: BattleUnitState, weights: PSOWeights): BattleUnitState | null {
  const aliveEnemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  if (aliveEnemies.length === 0) return null;

  const visibleEnemies = aliveEnemies.filter((enemy) => !isUnitInvisible(enemy));
  if (unit.tauntTicks > 0 && unit.tauntSourceId) {
    const taunter = visibleEnemies.find((e) => e.id === unit.tauntSourceId);
    if (taunter) return taunter;
  }

  // Invisible Assassins cannot be direct targets. Area attacks still use all living enemies.
  if (visibleEnemies.length === 0) return null;

  const initialPick = scoreTargetPool(ctx, unit, visibleEnemies, weights);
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
  return scoreTargetPool(ctx, unit, reachableEnemies, weights);
}

export function selectOpeningTarget(
  unitId: string,
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  playerWeights: ClassPSOProfile,
  aiWeights: ClassPSOProfile
): BattleUnitState | null {
  const units = createBattleUnits(playerFormation, aiFormation);
  const unit = units.find((candidate) => candidate.id === unitId);
  if (!unit) return null;

  const synergyRanks = {
    player: buildSynergyRanks(playerFormation),
    ai: buildSynergyRanks(aiFormation),
  };
  const weights = unit.team === 'player' ? playerWeights : aiWeights;
  return selectTarget({ units, synergyRanks }, unit, weights[unit.classId]);
}

function damageAfterDefense(defender: BattleUnitState, rawDamage: number, ignoreDef = 0): number {
  return Math.max(1, rawDamage - Math.max(0, defender.def - ignoreDef));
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
    label?: string;
    sourceHex?: AxialCoord;
    batchedStrike?: boolean;
  }
): { actualHPDamage: number; killed: boolean } {
  if (!defender.alive) return { actualHPDamage: 0, killed: false };

  const totalHitValue = damageAfterDefense(defender, rawDamage, opts.ignoreDef);
  let hpLoss = totalHitValue;

  if (defender.shield > 0) {
    const absorbed = Math.min(defender.shield, totalHitValue);
    defender.shield -= absorbed;
    hpLoss -= absorbed;
  }

  const actualHpLost = Math.min(defender.hp, hpLoss);
  defender.hp -= actualHpLost;
  defender.damageTaken += totalHitValue;
  defender.hitFlashTicks = 3;

  if (attacker) {
    attacker.damageDealt += totalHitValue;
  }

  // Vanguard converts actual HP lost (not shield absorption) into Mana.
  const vanguardThreshold = getVanguardThreshold(ctx, defender);
  if (actualHpLost > 0 && vanguardThreshold !== null) {
    defender.hpLostRemainder += actualHpLost;
    while (defender.hpLostRemainder >= vanguardThreshold) {
      defender.hpLostRemainder -= vanguardThreshold;
      gainEnergy(defender, 1);
    }
  }

  if (defender.classId === 'knight' && attacker && opts.label !== 'Freeze Shatter') applyProvocation(ctx, defender);

  if (ctx.recordSnapshots && !opts.batchedStrike) {
    addEffect(ctx, {
      type: 'damage',
      team: attacker?.team ?? (defender.team === 'player' ? 'ai' : 'player'),
      q: defender.q,
      r: defender.r,
      text: opts.isCrit ? `${totalHitValue}!` : `${totalHitValue}`,
      isCrit: opts.isCrit,
      ttlTicks: 14,
    });
  }

  if (ctx.recordLogs && attacker) {
    if (opts.isCrit) {
      addLog(ctx, attacker.team, 'crit', `${unitLabel(attacker)} crits ${unitLabel(defender)} for ${totalHitValue}`, attacker.id, defender.id);
    } else if (opts.label) {
      addLog(ctx, attacker.team, 'attack', `${unitLabel(attacker)} hits ${unitLabel(defender)} (${opts.label}) for ${totalHitValue}`, attacker.id, defender.id);
    }
  }

  let killed = false;
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    killed = true;
    if (defender.classId === 'assassin') clearVanish(defender);
    if (attacker && attacker.alive) {
      attacker.kills += 1;
      if (!opts.batchedStrike) {
        gainEnergy(attacker, 1);
        if (attacker.classId === 'assassin') activateKillVanish(ctx, attacker);
      }
      addLog(ctx, attacker.team, 'kill', `${unitLabel(attacker)} eliminated ${unitLabel(defender)}`, attacker.id, defender.id);
    } else {
      addLog(ctx, defender.team === 'player' ? 'ai' : 'player', 'kill', `${unitLabel(defender)} was eliminated`, undefined, defender.id);
    }
  }

  return { actualHPDamage: actualHpLost, killed };
}

function singleShadowSlashRadius(ctx: SimContext): number {
  return CLASS_BALANCE.assassinSuperRadiusT1 + Number(ctx.assassinExperiment === 'teleport-reach');
}

function getShadowSlashLandings(target: BattleUnitState, occupied: Set<string>): AxialCoord[] {
  const free = hexNeighbors(target.q, target.r).filter((hex) => !occupied.has(hexKey(hex.q, hex.r)));
  return free.sort((a, b) => Number(isAttackFromRear(target, target.facingDir, b)) - Number(isAttackFromRear(target, target.facingDir, a)));
}

function shadowSlashRawDamage(target: BattleUnitState, base: number): number {
  return base + (target.maxHp - target.hp) * CLASS_BALANCE.assassinSuperMissingHpPct;
}

interface ShadowSlashCandidate {
  target: BattleUnitState;
  distance: number;
  landings: AxialCoord[];
}

function planTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, origin: AxialCoord) {
  // The caster occupies its origin until every strike resolves.
  const occupied = getOccupiedSet(ctx);
  const candidates: ShadowSlashCandidate[] = [];
  for (const target of ctx.units) {
    if (!target.alive || target.team === unit.team || isUnitInvisible(target)) continue;
    const distance = hexDistance(origin, target);
    if (distance > CLASS_BALANCE.assassinSuperRadiusT3) continue;
    const landings = getShadowSlashLandings(target, occupied);
    if (landings.length > 0) candidates.push({ target, distance, landings });
  }
  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return b.distance - a.distance;
    if (a.target.id === b.target.id) return 0;
    return a.target.id < b.target.id ? -1 : 1;
  });

  const assigned = new Map<ShadowSlashCandidate, AxialCoord>();
  const reservations = new Map<string, ShadowSlashCandidate>();
  function reserve(candidate: ShadowSlashCandidate, visited: Set<string>): boolean {
    // Move an earlier reservation only when a new target has no free landing of its own.
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key) || reservations.has(key)) continue;
      reservations.set(key, candidate);
      assigned.set(candidate, landing);
      return true;
    }
    for (const landing of candidate.landings) {
      const key = hexKey(landing.q, landing.r);
      if (visited.has(key)) continue;
      visited.add(key);
      const reservedBy = reservations.get(key);
      if (reservedBy && reserve(reservedBy, visited)) {
        reservations.set(key, candidate);
        assigned.set(candidate, landing);
        return true;
      }
    }
    return false;
  }

  const selected: ShadowSlashCandidate[] = [];
  for (const candidate of candidates) {
    if (reserve(candidate, new Set())) selected.push(candidate);
    if (selected.length === CLASS_BALANCE.assassinSuperMaxClones) break;
  }
  return {
    availableTargets: candidates.length,
    clones: selected.map((candidate) => {
      // A candidate enters selected only after a successful reservation.
      const landing = assigned.get(candidate)!;
      return {
        target: candidate.target,
        distance: candidate.distance,
        landing,
        facingDir: closestHexDir(landing, candidate.target, unit.facingDir),
        rawDamage: shadowSlashRawDamage(candidate.target, CLASS_BALANCE.assassinSuperRawT3),
      };
    }),
  };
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
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const candidates = enemies.filter((e) => {
        if (isUnitInvisible(e)) return false;
        if (hexDistance(unit, e) > radius) return false;
        return hexNeighbors(e.q, e.r).some((h) => !occupied.has(hexKey(h.q, h.r)));
      });
      return candidates.length > 0 ? 1 : 0;
    }
    case 'archer': {
      const dir = closestHexDir(unit, primaryTarget, unit.facingDir);
      const rayCount = unit.tier === 3 ? CLASS_BALANCE.archerSuperProjectilesT3 : CLASS_BALANCE.archerSuperProjectilesT1;
      const perRay = getVolleyArrowHexes(unit, dir, primaryTarget, rayCount);
      let hitCount = 0;
      const targetHits = new Map<string, number>();
      for (const rayHexes of perRay) {
        const raySet = new Set(rayHexes.map((h) => hexKey(h.q, h.r)));
        for (const e of enemies) {
          const key = e.id;
          const hits = targetHits.get(key) ?? 0;
          if (raySet.has(hexKey(e.q, e.r)) && hits < CLASS_BALANCE.archerSuperMaxHitsPerEnemy) {
            hitCount += 1;
            targetHits.set(key, hits + 1);
          }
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

function getBasicActionUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): number {
  const damage = getBasicDamageOutcomes(ctx, unit, target);
  let utility = (damage.normal * (1 - damage.critChance) + damage.critical * damage.critChance) / Math.max(1, target.maxHp);
  if (unit.classId === 'mage') {
    utility += getMageSplashTargets(ctx, unit, target).reduce((sum, enemy) => {
      const pct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
      const raw = getEffectiveAtk(unit) * pct;
      return sum + Math.min(enemy.hp, Math.max(1, raw - enemy.def)) / Math.max(1, enemy.maxHp);
    }, 0);
  }
  return Math.max(0, Math.min(1, utility));
}

function getSuperUtility(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): number {
  const enemies = ctx.units.filter((enemy) => enemy.alive && enemy.team !== unit.team);
  switch (unit.classId) {
    case 'knight': {
      const selfNeed = 1 - unit.shield / Math.max(1, Math.round(unit.maxHp * (unit.tier === 3 ? CLASS_BALANCE.knightShieldPctT3 : CLASS_BALANCE.knightShieldPctT1)));
      const allies = ctx.units.filter((ally) => ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === 1);
      const allyNeed = unit.tier === 3 && allies.length > 0
        ? allies.reduce((sum, ally) => sum + (1 - ally.shield / Math.max(1, ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3)), 0) / allies.length
        : 0;
      const threat = enemies.filter((enemy) => hexDistance(unit, enemy) <= Math.max(2, enemy.range)).length / Math.max(1, enemies.length);
      return Math.max(0, Math.min(1, 0.45 * selfNeed + 0.4 * allyNeed + 0.15 * threat));
    }
    case 'barbarian': {
      const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
      const hits = enemies.filter((enemy) => hexDistance(unit, enemy) === 1);
      const damage = hits.reduce((sum, enemy) => {
        const effective = Math.max(1, raw - Math.max(0, enemy.def - (unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0)));
        return sum + Math.min(enemy.hp + enemy.shield, effective) / Math.max(1, enemy.maxHp);
      }, 0);
      const collisions = unit.tier === 3 ? hits.filter((enemy) => {
        const dq = enemy.q - unit.q;
        const dr = enemy.r - unit.r;
        return !isValidHex(enemy.q + dq, enemy.r + dr) || Boolean(getUnitAtHex(ctx, enemy.q + dq, enemy.r + dr));
      }).length * 0.12 : 0;
      return Math.max(0, Math.min(1, damage * 0.45 + collisions));
    }
    case 'assassin': {
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const candidates = enemies.filter((enemy) => !isUnitInvisible(enemy) && hexDistance(unit, enemy) <= radius &&
        hexNeighbors(enemy.q, enemy.r).some((hex) => !occupied.has(hexKey(hex.q, hex.r))));
      candidates.sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));
      const victim = candidates[0];
      if (!victim) return 0;
      const raw = shadowSlashRawDamage(victim, CLASS_BALANCE.assassinSuperRawT1);
      const critChance = getEffectiveCritChance(ctx, unit);
      const normal = damageAfterDefense(victim, raw);
      const critical = damageAfterDefense(victim, Math.ceil(raw * 1.5));
      const killProbability = (1 - critChance) * Number(normal >= victim.hp + victim.shield) + critChance * Number(critical >= victim.hp + victim.shield);
      return Math.max(0, Math.min(1, 0.45 * killProbability + 0.35 * Math.min(1, (normal * (1 - critChance) + critical * critChance) / victim.maxHp) + 0.2));
    }
    case 'archer': {
      const hits = countPotentialSuperTargets(ctx, unit, target);
      const secondsLeft = Math.max(0, CLASS_BALANCE.maxBattleSec - ctx.tick * CLASS_BALANCE.tickMs / 1000);
      const overdriveTime = Math.min(CLASS_BALANCE.archerOverdriveDurationSec, secondsLeft);
      const overdrive = unit.tier === 3 ? CLASS_BALANCE.archerOverdriveSpeedPct * Math.min(1, overdriveTime * unit.baseAtkSpeed / 4) : 0;
      return Math.max(0, Math.min(1, hits * 0.12 + overdrive));
    }
    case 'mage': {
      const cluster = getFlowerCluster(target);
      const affected = enemies.filter((enemy) => cluster.some((hex) => hex.q === enemy.q && hex.r === enemy.r));
      const raw = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
      const damageValue = affected.reduce((sum, enemy) => {
        const effective = Math.max(1, raw - enemy.def);
        return sum + Math.min(enemy.hp + enemy.shield, effective) / Math.max(1, enemy.maxHp);
      }, 0);
      const controlValue = affected.filter((enemy) => enemy.freezeTicks <= 0 && enemy.stunTicks <= 0).length * 0.08;
      const uncovered = affected.filter((enemy) => !ctx.frostFields.some((field) =>
        field.ticks > 0 && field.hexes.some((hex) => hex.q === enemy.q && hex.r === enemy.r)
      )).length;
      const fieldValue = unit.tier === 3 ? uncovered * 0.025 : 0;
      return Math.max(0, Math.min(1, damageValue * 0.25 + controlValue + fieldValue));
    }
  }
}

function getSuperThreshold(weights: PSOWeights, classId: UnitClassId): number {
  const key: keyof PSOWeights = classId === 'knight' ? 'p_shield'
    : classId === 'barbarian' ? 'p_cleave'
      : classId === 'assassin' ? 'p_shadowSlash'
        : classId === 'archer' ? 'p_volley' : 'p_freeze';
  return 0.03 + preference(weights, key) * 0.15;
}

function tryCastTier3ShadowSlash(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights): boolean {
  const origin = { q: unit.q, r: unit.r };
  const plan = planTier3ShadowSlash(ctx, unit, origin);
  if (plan.clones.length === 0) return false;

  const critChance = getEffectiveCritChance(ctx, unit);
  const executionWeight = 0.2 + 0.25 * preference(weights, 'w_execute');
  const backlineWeight = 0.03 + 0.09 * preference(weights, 'w_backline');
  const ignoreDef = CLASS_BALANCE.assassinSuperIgnoreDefT3;
  let utility = 0.12;
  for (const { target: victim, rawDamage: raw } of plan.clones) {
    const normal = Math.max(0, damageAfterDefense(victim, raw, ignoreDef) - victim.shield);
    const critical = Math.max(0, damageAfterDefense(victim, Math.ceil(raw * 1.5), ignoreDef) - victim.shield);
    const expectedDamage = Math.min(victim.hp, normal) * (1 - critChance) + Math.min(victim.hp, critical) * critChance;
    const killChance = Number(normal >= victim.hp) * (1 - critChance) + Number(critical >= victim.hp) * critChance;
    utility += 0.5 * expectedDamage / victim.maxHp + executionWeight * killChance;
    if (victim.range > 1) utility += backlineWeight * expectedDamage / victim.hp;
  }
  const basicUtility = hexDistance(unit, target) <= unit.range ? getBasicActionUtility(ctx, unit, target) : 0;
  const meetsThreshold = Math.min(1, utility) - basicUtility >= getSuperThreshold(weights, unit.classId);
  if (!meetsThreshold && unit.superWaitTicks < SUPER_WAIT_TICKS) return false;

  // The plan is fixed before any strike can change HP, occupancy, or visibility.
  unit.energy -= unit.maxEnergy;
  unit.superWaitTicks = 0;
  cancelKillVanish(ctx, unit, 'Shadow Slash');
  const castLog = ctx.recordLogs
    ? addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${CLASS_DEFS.assassin.superName[unit.team]} with ${plan.clones.length} ${plan.clones.length === 1 ? 'clone' : 'clones'}!`, unit.id)
    : undefined;
  const originFacingDir = unit.facingDir;
  const results: ShadowSlashTier3Event['clones'] | undefined = ctx.recordSnapshots || castLog ? [] : undefined;
  let winningCloneIndex = 0;
  let highestDamage = -Infinity;
  let killedAny = false;

  for (const [index, { target: victim, landing, distance, facingDir, rawDamage: raw }] of plan.clones.entries()) {
    const critical = ctx.rng.chance(critChance);
    const { actualHPDamage, killed } = applyDamage(ctx, unit, victim, critical ? Math.ceil(raw * 1.5) : raw, {
      isRanged: false,
      isCrit: critical,
      ignoreDef,
      label: 'Shadow Slash',
      batchedStrike: true,
    });
    // The plan is already ordered by distance and ID. Keep the first result on a tie.
    if (actualHPDamage > highestDamage + 1e-9) {
      winningCloneIndex = index;
      highestDamage = actualHPDamage;
    }
    killedAny ||= killed;
    results?.push({
      targetId: victim.id,
      targetHex: { q: victim.q, r: victim.r },
      landingHex: landing,
      facingDir,
      targetDistance: distance,
      actualHPDamage,
      critical,
      killed,
    });
  }

  const winner = plan.clones[winningCloneIndex];
  unit.q = winner.landing.q;
  unit.r = winner.landing.r;
  unit.facingDir = winner.facingDir;
  const energyBeforeRefund = unit.energy;
  if (killedAny) {
    gainEnergy(unit, 1);
    activateKillVanish(ctx, unit);
  }
  // Occupancy and pathfinding read current unit coordinates. Refresh any targets displaced by the blink.
  unit.targetId = selectTarget(ctx, unit, weights)?.id ?? null;
  for (const enemy of ctx.units) {
    if (enemy.alive && enemy.team !== unit.team && enemy.targetId === unit.id) {
      enemy.targetId = selectTarget(ctx, enemy, getWeightsForUnit(ctx, enemy))?.id ?? null;
    }
  }

  if (results) {
    const opposingTeam = unit.team === 'player' ? 'ai' : 'player';
    const shadowSlash: ShadowSlashTier3Event = {
      assassinId: unit.id,
      timestampMs: ctx.tick * CLASS_BALANCE.tickMs,
      origin,
      originFacingDir,
      initialVanishActive: unit.initialVanishTicks > 0,
      criticalChance: critChance,
      availableTargets: plan.availableTargets,
      clones: results,
      winningCloneIndex,
      finalPosition: winner.landing,
      manaRefund: unit.energy - energyBeforeRefund,
      vanishTriggered: killedAny,
      activationReason: meetsThreshold ? 'utility' : 'patience',
      superPatience: preference(weights, 'p_shadowSlash'),
      backlineInfiltration: !isHexInTeamZone(origin.q, origin.r, opposingTeam) && isHexInTeamZone(unit.q, unit.r, opposingTeam),
    };
    if (castLog) castLog.shadowSlash = shadowSlash;
    addEffect(ctx, { type: 'shadow_slash', team: unit.team, ...origin, shadowSlash, ttlTicks: SHADOW_SLASH_EFFECT_TICKS });
  }
  return true;
}

function castSuper(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState): boolean {
  const enemies = ctx.units.filter((u) => u.alive && u.team !== unit.team);
  const superName = unit.team === 'player' ? CLASS_DEFS[unit.classId].superName.player : CLASS_DEFS[unit.classId].superName.ai;

  switch (unit.classId) {
    case 'knight': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const ownPct = unit.tier === 3 ? CLASS_BALANCE.knightShieldPctT3 : CLASS_BALANCE.knightShieldPctT1;
      unit.shield = Math.round(unit.maxHp * ownPct);
      unit.shieldTicks = Math.round(CLASS_BALANCE.knightShieldDurationSec * 20);
      if (unit.tier === 3) {
        for (const ally of ctx.units) {
          if (ally.alive && ally.team === unit.team && ally.id !== unit.id && hexDistance(unit, ally) === 1) {
            ally.shield = Math.round(ally.maxHp * CLASS_BALANCE.knightAllyShieldPctT3);
            ally.shieldTicks = unit.shieldTicks;
          }
        }
      }
      addEffect(ctx, { type: 'taunt_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} (+${unit.shield} shield)`, unit.id);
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
        const raw = unit.tier === 3 ? CLASS_BALANCE.barbarianSuperRawT3 : CLASS_BALANCE.barbarianSuperRawT1;
        const { killed } = applyDamage(ctx, unit, enemy, raw, {
          isRanged: false,
          isCrit: false,
          ignoreDef: unit.tier === 3 ? CLASS_BALANCE.barbarianSuperIgnoreDefT3 : 0,
          sourceHex: { q: unit.q, r: unit.r },
        });
        if (killed) occupied.delete(hexKey(enemy.q, enemy.r));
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
      const radius = singleShadowSlashRadius(ctx);
      const occupied = getOccupiedSet(ctx, unit.id);
      const sorted = enemies
        .filter((e) => !isUnitInvisible(e) && hexDistance(unit, e) <= radius)
        .sort((a, b) => hexDistance(unit, b) - hexDistance(unit, a) || a.id.localeCompare(b.id));

      let chosenEnemy: BattleUnitState | null = null;
      let destHex: AxialCoord | null = null;

      for (const cand of sorted) {
        const freeAdj = getShadowSlashLandings(cand, occupied);
        if (freeAdj.length > 0) {
          chosenEnemy = cand;
          destHex = freeAdj[0];
          break;
        }
      }

      if (!chosenEnemy || !destHex) return false;

      cancelKillVanish(ctx, unit, 'Shadow Slash');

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

      const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
      const uncritDamage = shadowSlashRawDamage(chosenEnemy, CLASS_BALANCE.assassinSuperRawT1);
      const rawDamage = isCrit ? Math.ceil(uncritDamage * 1.5) : uncritDamage;

      addEffect(ctx, {
        type: 'melee_swipe',
        team: unit.team,
        q: unit.q,
        r: unit.r,
        targetQ: chosenEnemy.q,
        targetR: chosenEnemy.r,
        isCrit,
        ttlTicks: 6,
      });

      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} blinks to ${unitLabel(chosenEnemy)} with ${superName}!`, unit.id, chosenEnemy.id);
      applyDamage(ctx, unit, chosenEnemy, rawDamage, {
        isRanged: false,
        isCrit,
        sourceHex: { q: unit.q, r: unit.r },
      });

      unit.energy = 0;
      unit.superWaitTicks = 0;
      return true;
    }
    case 'archer': {
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      const dirs = getFrontDirs(unit.facingDir);
      const projectileCount = unit.tier === 3 ? CLASS_BALANCE.archerSuperProjectilesT3 : CLASS_BALANCE.archerSuperProjectilesT1;
      const perRay = getVolleyArrowHexes(unit, unit.facingDir, target, projectileCount);
      const rayAnglesRad = getArcherVolleyAngles(unit, unit.facingDir, target, projectileCount);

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
      const rawDamage = unit.tier === 3 ? CLASS_BALANCE.archerSuperRawT3 : CLASS_BALANCE.archerSuperRawT1;
      const hitCounts = new Map<string, number>();

      for (const rayHexes of perRay) {
        const raySet = new Set(rayHexes.map((h) => hexKey(h.q, h.r)));
        for (const e of enemies) {
          if (!e.alive) continue;
          const hits = hitCounts.get(e.id) ?? 0;
          if (raySet.has(hexKey(e.q, e.r)) && hits < CLASS_BALANCE.archerSuperMaxHitsPerEnemy) {
            hitCounts.set(e.id, hits + 1);
            applyDamage(ctx, unit, e, rawDamage, {
              isRanged: true,
              isCrit: false,
              ignoreDef,
              sourceHex: { q: unit.q, r: unit.r },
            });
          }
        }
      }
      if (unit.tier === 3 && unit.overdriveTicks <= 0) {
        unit.overdriveTicks = Math.round(CLASS_BALANCE.archerOverdriveDurationSec * TICKS_PER_SECOND);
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
        ttlTicks: unit.tier === 3 ? Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND) : 14,
      });
      addLog(ctx, unit.team, 'super', `${unitLabel(unit)} casts ${superName} at (${target.q},${target.r})!`, unit.id);

      const freezeBase = unit.tier === 3 ? CLASS_BALANCE.mageSuperFreezeSecT3 : CLASS_BALANCE.mageSuperFreezeSecT1;
      const freezeDuration = getDominionTicks(ctx, unit, freezeBase);
      if (unit.tier === 3) {
        ctx.frostFields.push({
          ownerId: unit.id,
          hexes: cluster.map((h) => ({ ...h })),
          ticks: Math.round(CLASS_BALANCE.mageFrostFieldSec * TICKS_PER_SECOND),
        });
      }
      for (const e of enemies) {
        if (clusterSet.has(hexKey(e.q, e.r))) {
          const rawDamage = unit.tier === 3 ? CLASS_BALANCE.mageSuperRawT3 : CLASS_BALANCE.mageSuperRawT1;
          const { killed } = applyDamage(ctx, unit, e, rawDamage, {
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
  if (unit.classId === 'assassin') cancelKillVanish(ctx, unit, 'basic attack');
  unit.facingDir = closestHexDir(unit, target, unit.facingDir);
  unit.attackCount += 1;

  const isRanged = unit.range > 1;
  const isCrit = ctx.rng.chance(getEffectiveCritChance(ctx, unit));
  const effectiveAtk = getEffectiveAtk(unit);
  let rawDamage = isCrit ? Math.ceil(effectiveAtk * 1.5) : effectiveAtk;
  if (unit.classId === 'assassin' && unit.vanishBonusReady) {
    rawDamage *= AMBUSH_MULTIPLIER;
    unit.vanishBonusReady = false;
  }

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
    sourceHex: { q: unit.q, r: unit.r },
  });

  // Basic attacks generate Mana unless an Archer is in Overdrive.
  if (!(unit.classId === 'archer' && unit.overdriveTicks > 0)) gainEnergy(unit, 1);

  // Barbarian / rzr Passive: heal 2 HP every 3rd basic attack; Tier 2 cleave 2 adjacent hexes for 3 dmg
  if (unit.classId === 'barbarian') {
    if (unit.attackCount % CLASS_BALANCE.barbarianHealEveryAttacks === 0 && unit.alive) {
      const healed = Math.min(unit.maxHp - unit.hp, Math.ceil(unit.maxHp * CLASS_BALANCE.barbarianHealPctMaxHp));
      if (healed > 0) {
        unit.hp += healed;
        addEffect(ctx, { type: 'heal', team: unit.team, q: unit.q, r: unit.r, text: `+${healed}`, ttlTicks: 12 });
      }
    }
  }

  // Archer / ==> Passive: attack speed ramp
  if (unit.classId === 'archer') {
    const interval = unit.tier >= 2 ? CLASS_BALANCE.archerRampIntervalT2 : CLASS_BALANCE.archerRampIntervalT1;
    const maxStacks = unit.tier >= 2 ? CLASS_BALANCE.archerRampMaxStacksT2 : CLASS_BALANCE.archerRampMaxStacksT1;
    if (unit.attackCount % interval === 0 && unit.atkSpeedStacks < maxStacks) {
      unit.atkSpeedStacks += 1;
    }
  }

  // Mage passive splashes to two or four cells on the far side of its target.
  if (unit.classId === 'mage') {
    const splashPct = unit.tier >= 2 ? CLASS_BALANCE.mageSplashPctT2 : CLASS_BALANCE.mageSplashPctT1;
    const splashRaw = effectiveAtk * splashPct;
    const splashTargets = getMageSplashTargets(ctx, unit, target);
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
  }
}

function moveUnit(ctx: SimContext, unit: BattleUnitState, target: BattleUnitState, weights: PSOWeights) {
  const occupied = getOccupiedSet(ctx, unit.id);
  const neighbors = hexNeighbors(unit.q, unit.r).filter((h) => !occupied.has(hexKey(h.q, h.r)));
  if (neighbors.length === 0) return;

  const dist = hexDistance(unit, target);

  // Ranged kiting check
  if (unit.range > 1) {
    const desiredDist = unit.range + (1 - unit.range) * (1 - preference(weights, 'd_kite'));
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
        unit.moveCooldownTicks = getMoveTicks(ctx, unit);
        return;
      }
    }
  }

  // Advance toward target if out of range (BFS around allies, enemies, and invisible blockers)
  if (dist > unit.range) {
    const qLen = runBfsFromUnit(ctx, unit, target);
    if (qLen === 0) return;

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
    if (bestFirstIdx === -1) {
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

    if (bestFirstIdx !== -1) {
      unit.q = CELL_Q[bestFirstIdx];
      unit.r = CELL_R[bestFirstIdx];
      unit.facingDir = closestHexDir(unit, target, unit.facingDir);
      unit.moveCooldownTicks = getMoveTicks(ctx, unit);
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

function captureFitnessSide(ctx: SimContext, team: Team): BattleFitnessSideSnapshot {
  const side = ctx.units.filter((u) => u.team === team);
  const living = side.filter((u) => u.alive);
  return {
    initialHp: side.reduce((sum, unit) => sum + unit.maxHp, 0),
    remainingHp: living.reduce((sum, unit) => sum + unit.hp, 0),
    maxInitialUnitHp: Math.max(0, ...side.map((unit) => unit.maxHp)),
    maxRemainingUnitHp: Math.max(0, ...living.map((unit) => unit.hp)),
    initialCount: side.length,
    aliveCount: living.length,
  };
}

function captureFitnessSnapshot(ctx: SimContext): BattleFitnessSnapshot {
  return {
    player: captureFitnessSide(ctx, 'player'),
    ai: captureFitnessSide(ctx, 'ai'),
  };
}

function createBattleUnits(
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[],
  experiment?: SimulationOptions['assassinExperiment']
): BattleUnitState[] {
  const units = [
    ...playerFormation.map((u) => toBattleUnit(u, 'player', experiment)),
    ...aiFormation.map((u) => toBattleUnit(u, 'ai', experiment)),
  ];
  const cells = new Set<number>();
  for (const unit of units) {
    if (!isValidHex(unit.q, unit.r)) throw new RangeError(`Unit ${unit.id} is outside the battlefield`);
    const cell = hexIndex(unit.q, unit.r);
    if (cells.has(cell)) throw new RangeError(`Multiple units occupy hex ${unit.q},${unit.r}`);
    cells.add(cell);
  }
  return units.sort((a, b) => a.id.localeCompare(b.id));
}

export function runBattleSimulation(options: SimulationOptions): BattleResult {
  const rng = new SeededRNG(options.seed);
  const playerWeights = options.playerWeights ?? getDefaultPSOProfile();
  const aiWeights = options.aiWeights ?? getDefaultPSOProfile();
  const units = createBattleUnits(options.playerFormation, options.aiFormation, options.assassinExperiment);

  const initialPlayerMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'player').reduce((s, u) => s + u.maxHp, 0)
  );
  const initialAiMaxHp = Math.max(
    1,
    units.filter((u) => u.team === 'ai').reduce((s, u) => s + u.maxHp, 0)
  );

  shatterMap = new Map<string, string>();
  const synergyRanks: Record<Team, Partial<Record<SynergyTag, 2 | 3>>> = {
    player: buildSynergyRanks(options.playerFormation),
    ai: buildSynergyRanks(options.aiFormation),
  };

  const ctx: SimContext = {
    tick: 0,
    units,
    playerWeights,
    aiWeights,
    rng,
    isOverclock: options.isOverclock,
    assassinExperiment: options.assassinExperiment,
    recordSnapshots: !!options.recordSnapshots,
    recordLogs: !!options.recordLogs,
    logs: [],
    effects: [],
    effectSeq: 0,
    initialPlayerMaxHp,
    initialAiMaxHp,
    synergyRanks,
    frostFields: [],
  };

  const snapshots: BattleSnapshot[] = [];
  let fitnessSnapshot: BattleFitnessSnapshot | null = null;
  if (ctx.recordLogs || ctx.recordSnapshots) {
    for (const unit of ctx.units) {
      if (!isUnitInvisible(unit)) continue;
      if (ctx.recordLogs) {
        addLog(ctx, unit.team, 'status', `${unitLabel(unit)} begins combat with ${unit.initialVanishTicks / TICKS_PER_SECOND}s initial invisibility`, unit.id);
      }
      addEffect(ctx, { type: 'aoe_ring', team: unit.team, q: unit.q, r: unit.r, ttlTicks: 12 });
    }
  }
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
        fitnessSnapshot = captureFitnessSnapshot(ctx);
        endVanish(ctx, 'Sudden Death');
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
      if (u.classId === 'barbarian' && !u.frenzyUsed && u.hp < u.maxHp * CLASS_BALANCE.barbarianFrenzyHpThreshold) {
        u.frenzyUsed = true;
        u.frenzyTicks = Math.round(CLASS_BALANCE.barbarianFrenzyDurationSec * TICKS_PER_SECOND);
        addLog(ctx, u.team, 'status', `${unitLabel(u)} enters Frenzy`, u.id);
      }
      if (u.frenzyTicks > 0) u.frenzyTicks -= 1;
      if (u.initialVanishTicks > 0) {
        u.initialVanishTicks -= 1;
        if (u.initialVanishTicks === 0 && ctx.assassinExperiment === 'opening-mobility') {
          u.moveCooldownTicks = Math.ceil(u.moveCooldownTicks * 1.25);
        }
        if (ctx.recordLogs && u.initialVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u)}'s initial invisibility ends`, u.id);
        }
      }
      if (u.killVanishTicks > 0) {
        u.killVanishTicks -= 1;
        if (ctx.recordLogs && u.killVanishTicks === 0) {
          addLog(ctx, u.team, 'status', `${unitLabel(u)}'s kill-triggered invisibility ends`, u.id);
        }
      }
      syncVanishTicks(u);
      if (u.overdriveTicks > 0) u.overdriveTicks -= 1;
      if (u.atkSlowTicks > 0) u.atkSlowTicks -= 1;
      if (u.moveSlowTicks > 0) u.moveSlowTicks -= 1;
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

    for (const field of ctx.frostFields) {
      field.ticks -= 1;
      for (const u of ctx.units) {
        if (!u.alive || u.team === ctx.units.find((c) => c.id === field.ownerId)?.team) continue;
        if (u.freezeTicks <= 0 && field.hexes.some((h) => h.q === u.q && h.r === u.r)) {
          u.atkSlowTicks = Math.max(u.atkSlowTicks, 2);
          u.moveSlowTicks = Math.max(u.moveSlowTicks, 2);
        }
      }
    }
    ctx.frostFields = ctx.frostFields.filter((field) => field.ticks > 0);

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
        if (u.energy >= u.maxEnergy && !(u.classId === 'archer' && u.overdriveTicks > 0)) {
          if (u.classId === 'assassin' && u.tier === 3) {
            if (tryCastTier3ShadowSlash(ctx, u, target, weights)) {
              u.actionCooldownTicks = getActionIntervalTicks(ctx, u);
              continue;
            }
          } else {
            const superUtility = getSuperUtility(ctx, u, target);
            const normalUtility = getBasicActionUtility(ctx, u, target);
            const canCastNow = superUtility > 0.02 && (
              superUtility - normalUtility >= getSuperThreshold(weights, u.classId) ||
              u.superWaitTicks >= SUPER_WAIT_TICKS
            );
            if (canCastNow && (u.classId === 'knight' || u.classId === 'assassin' || distAfterMove <= u.range || u.classId === 'archer') &&
                castSuper(ctx, u, target)) {
              u.actionCooldownTicks = getActionIntervalTicks(ctx, u);
              continue;
            }
          }
        }

        if (distAfterMove <= u.range) {
          performBasicAttack(ctx, u, target);
          u.actionCooldownTicks = getActionIntervalTicks(ctx, u);
        }
      }
    }

    if (ctx.recordSnapshots) {
      snapshots.push(captureSnapshot(ctx));
    }
  }

  endVanish(ctx, 'combat end');
  if (ctx.recordSnapshots && snapshots.length > 0 && snapshots[snapshots.length - 1].tick === ctx.tick) {
    snapshots[snapshots.length - 1] = captureSnapshot(ctx);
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
  fitnessSnapshot ??= captureFitnessSnapshot(ctx);

  return {
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: COMBAT_RULES_VERSION,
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
    fitnessSnapshot,
  };
}
