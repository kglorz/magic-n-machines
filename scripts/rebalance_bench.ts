import fs from 'node:fs';
import { CLASS_BALANCE, CLASS_DEFS, getDefaultPSOProfile } from '../src/game/engine/classes';
import { deploymentHex, CENTER_ROW, BATTLEFIELD_CONFIG } from '../src/game/engine/hex';
import { runBattleSimulation } from '../src/game/engine/simulator';
import { runGeneticAlgorithm } from '../src/game/engine/ga';
import { runDualPSO } from '../src/game/engine/pso';
import { PlacedUnit, Team, Tier, UnitClassId, YearLog } from '../src/game/engine/types';

function makeUnit(id: string, team: Team, classId: UnitClassId, tier: Tier, depth: number, laneOffset: number): PlacedUnit {
  const { q, r } = deploymentHex(team, depth, CENTER_ROW + laneOffset);
  return { id, classId, tier, q, r };
}

interface Scenario {
  name: string;
  player: PlacedUnit[];
  ai: PlacedUnit[];
  isOverclock: boolean;
  seeds: number[];
}

const SEEDS = [101, 202, 303, 404, 505, 606, 707, 808, 909, 1010];

const SCENARIOS: Scenario[] = [
  {
    name: '1_early_y1_3v3_T1',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 1, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 1, 0, -1),
      makeUnit('p3', 'player', 'archer', 1, 2, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 1, 0, 0),
      makeUnit('a2', 'ai', 'assassin', 1, 0, 1),
      makeUnit('a3', 'ai', 'mage', 1, 1, -1),
    ],
  },
  {
    name: '2_mid_y3_5v5_T1T2',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 2, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 2, 0, -1),
      makeUnit('p3', 'player', 'assassin', 1, 0, 2),
      makeUnit('p4', 'player', 'archer', 2, 2, -1),
      makeUnit('p5', 'player', 'mage', 1, 1, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 2, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 1, 0, 1),
      makeUnit('a3', 'ai', 'assassin', 2, 0, -2),
      makeUnit('a4', 'ai', 'archer', 2, 2, 1),
      makeUnit('a5', 'ai', 'mage', 2, 1, -1),
    ],
  },
  {
    name: '3_late_y5_overclock_7v7_T2T3',
    isOverclock: true,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, 0),
      makeUnit('p2', 'player', 'knight', 2, 0, -2),
      makeUnit('p3', 'player', 'barbarian', 3, 0, 1),
      makeUnit('p4', 'player', 'assassin', 3, 0, 2),
      makeUnit('p5', 'player', 'archer', 3, 2, -2),
      makeUnit('p6', 'player', 'archer', 2, 2, 2),
      makeUnit('p7', 'player', 'mage', 3, 1, 0),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 3, 0, -1),
      makeUnit('a3', 'ai', 'barbarian', 2, 0, 2),
      makeUnit('a4', 'ai', 'assassin', 3, 0, -2),
      makeUnit('a5', 'ai', 'archer', 3, 2, 1),
      makeUnit('a6', 'ai', 'mage', 3, 1, -1),
      makeUnit('a7', 'ai', 'mage', 2, 1, 2),
    ],
  },
  {
    name: '4_pure_T1_5v5',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 1, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 1, 0, -1),
      makeUnit('p3', 'player', 'assassin', 1, 0, 2),
      makeUnit('p4', 'player', 'archer', 1, 2, -2),
      makeUnit('p5', 'player', 'mage', 1, 1, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 1, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 1, 0, 1),
      makeUnit('a3', 'ai', 'assassin', 1, 0, -2),
      makeUnit('a4', 'ai', 'archer', 1, 2, 2),
      makeUnit('a5', 'ai', 'mage', 1, 1, -1),
    ],
  },
  {
    name: '5_pure_T2_5v5',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 2, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 2, 0, -1),
      makeUnit('p3', 'player', 'assassin', 2, 0, 2),
      makeUnit('p4', 'player', 'archer', 2, 2, -2),
      makeUnit('p5', 'player', 'mage', 2, 1, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 2, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 2, 0, 1),
      makeUnit('a3', 'ai', 'assassin', 2, 0, -2),
      makeUnit('a4', 'ai', 'archer', 2, 2, 2),
      makeUnit('a5', 'ai', 'mage', 2, 1, -1),
    ],
  },
  {
    name: '6_pure_T3_5v5',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 3, 0, -1),
      makeUnit('p3', 'player', 'assassin', 3, 0, 2),
      makeUnit('p4', 'player', 'archer', 3, 2, -2),
      makeUnit('p5', 'player', 'mage', 3, 1, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 3, 0, 1),
      makeUnit('a3', 'ai', 'assassin', 3, 0, -2),
      makeUnit('a4', 'ai', 'archer', 3, 2, 2),
      makeUnit('a5', 'ai', 'mage', 3, 1, -1),
    ],
  },
  {
    name: '7_mirror_equal_T3_7v7',
    isOverclock: true,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, -1),
      makeUnit('p2', 'player', 'knight', 3, 0, 1),
      makeUnit('p3', 'player', 'barbarian', 3, 0, -2),
      makeUnit('p4', 'player', 'assassin', 3, 0, 2),
      makeUnit('p5', 'player', 'archer', 3, 2, -1),
      makeUnit('p6', 'player', 'archer', 3, 2, 1),
      makeUnit('p7', 'player', 'mage', 3, 1, 0),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, -1),
      makeUnit('a2', 'ai', 'knight', 3, 0, 1),
      makeUnit('a3', 'ai', 'barbarian', 3, 0, -2),
      makeUnit('a4', 'ai', 'assassin', 3, 0, 2),
      makeUnit('a5', 'ai', 'archer', 3, 2, -1),
      makeUnit('a6', 'ai', 'archer', 3, 2, 1),
      makeUnit('a7', 'ai', 'mage', 3, 1, 0),
    ],
  },
  {
    name: '8_uneven_6T3_vs_5T2',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, 0),
      makeUnit('p2', 'player', 'barbarian', 3, 0, -1),
      makeUnit('p3', 'player', 'barbarian', 3, 0, 1),
      makeUnit('p4', 'player', 'archer', 3, 2, -2),
      makeUnit('p5', 'player', 'archer', 3, 2, 2),
      makeUnit('p6', 'player', 'mage', 3, 1, 0),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 2, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 2, 0, -1),
      makeUnit('a3', 'ai', 'assassin', 2, 0, 2),
      makeUnit('a4', 'ai', 'archer', 2, 2, 1),
      makeUnit('a5', 'ai', 'mage', 2, 1, -1),
    ],
  },
  {
    name: '9_knight_vanguard_heavy_T3',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, -2),
      makeUnit('p2', 'player', 'knight', 3, 0, -1),
      makeUnit('p3', 'player', 'knight', 3, 0, 0),
      makeUnit('p4', 'player', 'knight', 3, 0, 1),
      makeUnit('p5', 'player', 'archer', 3, 2, -1),
      makeUnit('p6', 'player', 'archer', 3, 2, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, -1),
      makeUnit('a2', 'ai', 'knight', 3, 0, 0),
      makeUnit('a3', 'ai', 'knight', 3, 0, 1),
      makeUnit('a4', 'ai', 'barbarian', 3, 0, 2),
      makeUnit('a5', 'ai', 'barbarian', 3, 0, -2),
      makeUnit('a6', 'ai', 'mage', 3, 1, 0),
    ],
  },
  {
    name: '10_barbarian_heavy_T3',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'barbarian', 3, 0, -2),
      makeUnit('p2', 'player', 'barbarian', 3, 0, -1),
      makeUnit('p3', 'player', 'barbarian', 3, 0, 1),
      makeUnit('p4', 'player', 'barbarian', 3, 0, 2),
      makeUnit('p5', 'player', 'knight', 3, 0, 0),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'knight', 3, 0, -1),
      makeUnit('a3', 'ai', 'barbarian', 3, 0, 1),
      makeUnit('a4', 'ai', 'archer', 3, 2, -1),
      makeUnit('a5', 'ai', 'mage', 3, 1, 1),
    ],
  },
  {
    name: '11_assassin_heavy_T3',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'assassin', 3, 0, -2),
      makeUnit('p2', 'player', 'assassin', 3, 0, -1),
      makeUnit('p3', 'player', 'assassin', 3, 0, 1),
      makeUnit('p4', 'player', 'assassin', 3, 0, 2),
      makeUnit('p5', 'player', 'knight', 3, 0, 0),
      makeUnit('p6', 'player', 'knight', 3, 1, 0),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'knight', 3, 0, -1),
      makeUnit('a3', 'ai', 'archer', 3, 2, -2),
      makeUnit('a4', 'ai', 'archer', 3, 2, 2),
      makeUnit('a5', 'ai', 'mage', 3, 1, -1),
      makeUnit('a6', 'ai', 'mage', 3, 1, 1),
    ],
  },
  {
    name: '12_archer_heavy_T3',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'archer', 3, 2, -2),
      makeUnit('p2', 'player', 'archer', 3, 2, -1),
      makeUnit('p3', 'player', 'archer', 3, 2, 1),
      makeUnit('p4', 'player', 'archer', 3, 2, 2),
      makeUnit('p5', 'player', 'knight', 3, 0, 0),
      makeUnit('p6', 'player', 'knight', 3, 0, 1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 3, 0, -1),
      makeUnit('a3', 'ai', 'barbarian', 3, 0, 1),
      makeUnit('a4', 'ai', 'assassin', 3, 0, 2),
      makeUnit('a5', 'ai', 'mage', 3, 1, -1),
      makeUnit('a6', 'ai', 'mage', 3, 1, 1),
    ],
  },
  {
    name: '13_mage_heavy_T3',
    isOverclock: false,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'mage', 3, 1, -2),
      makeUnit('p2', 'player', 'mage', 3, 1, -1),
      makeUnit('p3', 'player', 'mage', 3, 1, 1),
      makeUnit('p4', 'player', 'mage', 3, 1, 2),
      makeUnit('p5', 'player', 'knight', 3, 0, 0),
      makeUnit('p6', 'player', 'knight', 3, 0, -1),
    ],
    ai: [
      makeUnit('a1', 'ai', 'knight', 3, 0, 0),
      makeUnit('a2', 'ai', 'barbarian', 3, 0, -1),
      makeUnit('a3', 'ai', 'barbarian', 3, 0, 1),
      makeUnit('a4', 'ai', 'archer', 3, 2, -2),
      makeUnit('a5', 'ai', 'archer', 3, 2, 2),
      makeUnit('a6', 'ai', 'assassin', 3, 0, 2),
    ],
  },
  {
    name: '14_synergy_combos_T2T3',
    isOverclock: true,
    seeds: SEEDS,
    player: [
      makeUnit('p1', 'player', 'knight', 3, 0, 0),
      makeUnit('p2', 'player', 'knight', 2, 0, -1),
      makeUnit('p3', 'player', 'barbarian', 3, 0, 1),
      makeUnit('p4', 'player', 'mage', 3, 1, 0),
      makeUnit('p5', 'player', 'mage', 2, 1, -2),
      makeUnit('p6', 'player', 'archer', 2, 2, 2),
    ],
    ai: [
      makeUnit('a1', 'ai', 'barbarian', 3, 0, 0),
      makeUnit('a2', 'ai', 'assassin', 3, 0, -1),
      makeUnit('a3', 'ai', 'assassin', 2, 0, 1),
      makeUnit('a4', 'ai', 'archer', 3, 2, -2),
      makeUnit('a5', 'ai', 'archer', 3, 2, 2),
      makeUnit('a6', 'ai', 'mage', 3, 1, 0),
    ],
  },
];

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function summarizeScenario(sc: Scenario) {
  const durationsSec: number[] = [];
  const firstDeathSec: number[] = [];
  let suddenDeathCount = 0;
  const suddenDeathDurSec: number[] = [];
  let totalBasicAttacks = 0;
  let totalUnitSlots = 0;
  let playerWins = 0;
  let totalSurvivors = 0;
  let totalDamageDealt = 0;
  let totalHealing = 0;
  let totalShieldGranted = 0;
  let knightProvokes = 0;
  let barbFrenzies = 0;
  let barbHealProcs = 0;
  let assassinKillVanishes = 0;
  let mageSplashes = 0;
  let archerMaxStacksSum = 0;
  let archerCount = 0;
  let vanguardUnits = 0;
  let vanguardHpLost = 0;
  const supersByClass: Record<UnitClassId, number> = { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 };

  for (const seed of sc.seeds) {
    const res = runBattleSimulation({
      playerFormation: sc.player,
      aiFormation: sc.ai,
      seed,
      isOverclock: sc.isOverclock,
      recordSnapshots: true,
      recordLogs: true,
    });
    durationsSec.push(res.durationMs / 1000);
    if (res.winner === 'player') playerWins += 1;
    if (res.ticks > 600) {
      suddenDeathCount += 1;
      suddenDeathDurSec.push(((res.ticks - 600) * CLASS_BALANCE.tickMs) / 1000);
    }

    // First casualty tick
    const snaps = res.snapshots!;
    const initialCount = snaps[0].units.length;
    const deathSnap = snaps.find((s) => s.units.filter((u) => u.alive).length < initialCount);
    firstDeathSec.push(deathSnap ? deathSnap.elapsedMs / 1000 : res.durationMs / 1000);

    // Shield granted & healing from effects/logs
    for (const s of snaps) {
      for (const eff of s.effects) {
        if (eff.ttlTicks === eff.maxTtlTicks && eff.type === 'heal') {
          const val = Number(eff.text?.replace('+', '') ?? 0);
          if (Number.isFinite(val)) totalHealing += val;
        }
      }
    }

    const unitClassMap = new Map<string, UnitClassId>();
    for (const u of res.finalUnits) {
      unitClassMap.set(u.id, u.classId);
      totalUnitSlots += 1;
      totalBasicAttacks += u.attackCount;
      totalDamageDealt += u.damageDealt;
      if (u.alive) totalSurvivors += 1;
      if (u.classId === 'barbarian') barbHealProcs += Math.floor(u.attackCount / CLASS_BALANCE.barbarianHealEveryAttacks);
      if (u.classId === 'archer') {
        archerCount += 1;
        archerMaxStacksSum += u.atkSpeedStacks;
      }
      if (CLASS_DEFS[u.classId].tags.includes('vanguard')) {
        vanguardUnits += 1;
        // Estimate HP actually lost (not shield) via maxHp - hp if died or current loss? Better: track per tick hp drops
      }
    }

    // Track Vanguard HP lost & shields granted accurately from snapshots
    for (let i = 1; i < snaps.length; i++) {
      const prev = snaps[i - 1].units;
      const curr = snaps[i].units;
      for (let j = 0; j < curr.length; j++) {
        const pu = prev[j];
        const cu = curr[j];
        if (cu.shield > pu.shield) {
          totalShieldGranted += cu.shield - pu.shield;
        }
        if (CLASS_DEFS[cu.classId].tags.includes('vanguard') && snaps[i].tick <= 600 && cu.hp < pu.hp) {
          vanguardHpLost += pu.hp - cu.hp;
        }
      }
    }

    for (const log of res.logs) {
      if (log.type === 'super' && log.sourceId) {
        const cls = unitClassMap.get(log.sourceId);
        if (cls) supersByClass[cls] += 1;
      }
      if (log.message.includes('provokes')) knightProvokes += 1;
      if (log.message.includes('activates Bloodrage') || log.message.includes('activates Redline')) barbFrenzies += 1;
      if (log.message.includes('activates kill-triggered')) assassinKillVanishes += 1;
      if (log.message.includes('Fiery Cascade') || log.message.includes('Chain Surge')) mageSplashes += 1;
    }
  }

  const n = sc.seeds.length;
  return {
    name: sc.name,
    battles: n,
    avgDurationSec: +(durationsSec.reduce((a, b) => a + b, 0) / n).toFixed(2),
    medianDurationSec: +median(durationsSec).toFixed(2),
    avgFirstDeathSec: +(firstDeathSec.reduce((a, b) => a + b, 0) / n).toFixed(2),
    suddenDeathRate: +(suddenDeathCount / n).toFixed(2),
    avgSuddenDeathDurSec: suddenDeathDurSec.length ? +(suddenDeathDurSec.reduce((a, b) => a + b, 0) / suddenDeathDurSec.length).toFixed(2) : 0,
    avgAttacksPerUnit: +(totalBasicAttacks / totalUnitSlots).toFixed(2),
    playerWinRate: +(playerWins / n).toFixed(2),
    survivalRate: +(totalSurvivors / totalUnitSlots).toFixed(3),
    avgTotalDamagePerBattle: +(totalDamageDealt / n).toFixed(1),
    avgHealingPerBattle: +(totalHealing / n).toFixed(1),
    avgShieldPerBattle: +(totalShieldGranted / n).toFixed(1),
    passivesPerBattle: {
      knightProvokes: +(knightProvokes / n).toFixed(2),
      barbFrenzies: +(barbFrenzies / n).toFixed(2),
      barbHeals: +(barbHealProcs / n).toFixed(2),
      assassinKillVanishes: +(assassinKillVanishes / n).toFixed(2),
      archerAvgFinalStacks: archerCount ? +(archerMaxStacksSum / archerCount).toFixed(2) : 0,
      mageSplashes: +(mageSplashes / n).toFixed(2),
    },
    supersPerBattle: Object.fromEntries(
      Object.entries(supersByClass).map(([k, v]) => [k, +(v / n).toFixed(2)])
    ),
    vanguardAvgHpLostPerUnit: vanguardUnits ? +(vanguardHpLost / vanguardUnits).toFixed(1) : 0,
  };
}

function benchmarkGaPso() {
  const weights = getDefaultPSOProfile();
  const sampleHistory: YearLog[] = [
    {
      epoch: 1,
      year: 1,
      playerFormation: SCENARIOS[0].player,
      aiFormation: SCENARIOS[0].ai,
      playerWeights: weights,
      aiWeights: weights,
      winner: 'player',
      seed: 101,
      durationMs: 10000,
      playerRemainingHpPct: 0.4,
      aiRemainingHpPct: 0,
      playerSurvivors: 2,
      aiSurvivors: 0,
      battlefieldVersion: BATTLEFIELD_CONFIG.version,
      formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
      rulesVersion: 5,
    },
    {
      epoch: 1,
      year: 2,
      playerFormation: SCENARIOS[1].player.slice(0, 4),
      aiFormation: SCENARIOS[1].ai.slice(0, 4),
      playerWeights: weights,
      aiWeights: weights,
      winner: 'ai',
      seed: 202,
      durationMs: 12000,
      playerRemainingHpPct: 0,
      aiRemainingHpPct: 0.3,
      playerSurvivors: 0,
      aiSurvivors: 2,
      battlefieldVersion: BATTLEFIELD_CONFIG.version,
      formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
      rulesVersion: 5,
    },
  ];

  const gaRuns = (['easy', 'normal', 'hard'] as const).map((difficulty) => {
    const t0 = performance.now();
    const res = runGeneticAlgorithm({
      epoch: 2,
      year: 5,
      spaceCap: 7,
      valorCap: 10,
      difficulty,
      currentEpochLogs: sampleHistory,
      trainingHistory: sampleHistory,
      aiWeights: weights,
      seed: 777,
    });
    const wallMs = Math.round(performance.now() - t0);
    return {
      difficulty,
      wallMs,
      generationsRun: res.generationsRun,
      battlesSimulated: res.battlesSimulated,
      cutoffReason: res.cutoffReason,
      bestFitness: +res.fitness.toFixed(3),
    };
  });

  const psoRuns = (['normal', 'hard'] as const).map((difficulty) => {
    const t0 = performance.now();
    const res = runDualPSO({
      playerFormation: SCENARIOS[2].player,
      aiFormation: SCENARIOS[2].ai,
      previousAiWeights: weights,
      previousPlayerWeights: weights,
      epoch: 2,
      year: 5,
      autoTunePlayer: true,
      difficulty,
      isOverclock: true,
      seed: 777,
    });
    const wallMs = Math.round(performance.now() - t0);
    return {
      difficulty,
      wallMs,
      battlesSimulated: res.battlesSimulated,
      cutoffReason: res.cutoffReason,
      aiValidated: res.aiValidated,
      playerValidated: res.playerValidated,
    };
  });

  return { gaRuns, psoRuns };
}

const outPath = process.argv[2];
const scenarios = SCENARIOS.map(summarizeScenario);
const gaPso = benchmarkGaPso();
const report = {
  timestamp: new Date().toISOString(),
  knightHpT1: CLASS_DEFS.knight.hp,
  knightAtkT1: CLASS_DEFS.knight.atk,
  energyCosts: Object.fromEntries(Object.entries(CLASS_DEFS).map(([k, v]) => [k, v.energyCost])),
  scenarios,
  gaPso,
};
if (outPath) {
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 2));
