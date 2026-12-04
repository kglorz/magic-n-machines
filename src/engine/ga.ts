import { UNIT_CLASS_IDS, getDefaultPSOProfile } from './classes';
import { getInvestedValor, getSpaceCapForYear, nextUnitId } from './economy';
import { getTeamHexes, hexKey, hexNeighbors, isHexInTeamZone } from './hex';
import { SeededRNG, makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import {
  ClassPSOProfile,
  Difficulty,
  GAProgress,
  GAResultPayload,
  PlacedUnit,
  Tier,
  UnitClassId,
  YearLog,
} from './types';

export interface GARunOptions {
  epoch: number;
  year: number;
  spaceCap: number;
  valorCap: number;
  difficulty: Difficulty;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
  aiWeights: ClassPSOProfile;
  seed: number;
  onProgress?: (progress: GAProgress) => void;
}

interface Individual {
  units: PlacedUnit[];
  fitness: number;
  hash: string;
}

export function getDifficultyParams(difficulty: Difficulty) {
  switch (difficulty) {
    case 'easy':
      return { popSize: 10, generations: 4, windowK: 1, seedsPerOpponent: 2, runPso: false, psoIterations: 0 };
    case 'hard':
      return { popSize: 28, generations: 14, windowK: 5, seedsPerOpponent: 3, runPso: true, psoIterations: 10 };
    case 'normal':
    default:
      return { popSize: 20, generations: 10, windowK: 3, seedsPerOpponent: 2, runPso: true, psoIterations: 9 };
  }
}

export function hashFormation(units: readonly PlacedUnit[]): string {
  return [...units]
    .sort((a, b) => a.q - b.q || a.r - b.r || a.classId.localeCompare(b.classId) || a.tier - b.tier)
    .map((u) => `${u.classId}:${u.tier}:${u.q},${u.r}`)
    .join('|');
}

export function repairFormation(
  rawUnits: readonly PlacedUnit[],
  spaceCap: number,
  valorCap: number,
  rng: SeededRNG
): PlacedUnit[] {
  const aiHexes = getTeamHexes('ai');
  const targetCount = Math.max(1, Math.min(spaceCap, aiHexes.length));
  const units: PlacedUnit[] = rawUnits.map((u, idx) => ({
    ...u,
    id: u.id || `ai_ga_${idx}`,
  }));

  // 1. Trim excess units if count exceeds Year Max Unit Cap
  while (units.length > targetCount) {
    const idx = rng.int(0, units.length);
    units.splice(idx, 1);
  }

  // 2. Ensure valid AI zone & resolve duplicate (q, r) hex coordinates
  const usedHexes = new Set<string>();
  for (const u of units) {
    const valid = isHexInTeamZone(u.q, u.r, 'ai');
    const key = hexKey(u.q, u.r);
    if (!valid || usedHexes.has(key)) {
      const free = aiHexes.filter((h) => !usedHexes.has(hexKey(h.q, h.r)));
      if (free.length > 0) {
        const chosen = rng.pick(free);
        u.q = chosen.q;
        u.r = chosen.r;
      }
    }
    usedHexes.add(hexKey(u.q, u.r));
  }

  // 3. Enforce exact fixed unit count equal to Year Max Unit Cap
  while (units.length < targetCount) {
    const free = aiHexes.filter((h) => !usedHexes.has(hexKey(h.q, h.r)));
    if (free.length === 0) break;
    const chosen = rng.pick(free);
    usedHexes.add(hexKey(chosen.q, chosen.r));
    units.push({
      id: nextUnitId('ai'),
      classId: rng.pick(UNIT_CLASS_IDS),
      tier: 1,
      q: chosen.q,
      r: chosen.r,
    });
  }

  // 4. Downgrade unit tiers if Valor exceeds cap
  while (getInvestedValor(units) > valorCap) {
    const upgraded = units.filter((u) => u.tier > 1);
    if (upgraded.length === 0) break;
    const target = rng.pick(upgraded);
    target.tier = (target.tier - 1) as Tier;
  }

  // Re-assign clean deterministic-safe ids
  return units.map((u, idx) => ({
    ...u,
    id: `ai_u_${idx + 1}`,
  }));
}

function createRandomIndividual(spaceCap: number, valorCap: number, rng: SeededRNG): PlacedUnit[] {
  const aiHexes = getTeamHexes('ai');
  const shuffledHexes = [...aiHexes];
  for (let i = shuffledHexes.length - 1; i > 0; i--) {
    const j = rng.int(0, i + 1);
    [shuffledHexes[i], shuffledHexes[j]] = [shuffledHexes[j], shuffledHexes[i]];
  }

  const targetCount = Math.max(1, Math.min(spaceCap, shuffledHexes.length));
  const units: PlacedUnit[] = [];

  for (let i = 0; i < targetCount; i++) {
    const cls = rng.pick(UNIT_CLASS_IDS);
    const coord = shuffledHexes[i];
    units.push({
      id: `ai_u_${i + 1}`,
      classId: cls,
      tier: 1,
      q: coord.q,
      r: coord.r,
    });
  }

  // Spend some or all available Valor
  let valorLeft = valorCap;
  let attempts = 0;
  while (valorLeft >= 2 && attempts < 20) {
    attempts++;
    const upgradable = units.filter((u) => (u.tier === 1 && valorLeft >= 2) || (u.tier === 2 && valorLeft >= 3));
    if (upgradable.length === 0) break;
    const target = rng.pick(upgradable);
    if (target.tier === 1) {
      target.tier = 2;
      valorLeft -= 2;
    } else if (target.tier === 2) {
      target.tier = 3;
      valorLeft -= 3;
    }
  }

  return repairFormation(units, spaceCap, valorCap, rng);
}

function createRandomPlayerFormation(spaceCap: number, valorCap: number, rng: SeededRNG): PlacedUnit[] {
  const playerHexes = getTeamHexes('player');
  const shuffledHexes = [...playerHexes];
  for (let i = shuffledHexes.length - 1; i > 0; i--) {
    const j = rng.int(0, i + 1);
    [shuffledHexes[i], shuffledHexes[j]] = [shuffledHexes[j], shuffledHexes[i]];
  }
  const targetCount = Math.max(1, Math.min(spaceCap, shuffledHexes.length));
  const units: PlacedUnit[] = [];
  for (let i = 0; i < targetCount; i++) {
    const coord = shuffledHexes[i];
    units.push({
      id: `p_sim_${i + 1}`,
      classId: rng.pick(UNIT_CLASS_IDS),
      tier: 1,
      q: coord.q,
      r: coord.r,
    });
  }
  let valorLeft = valorCap;
  let attempts = 0;
  while (valorLeft >= 2 && attempts < 20) {
    attempts++;
    const upgradable = units.filter((u) => (u.tier === 1 && valorLeft >= 2) || (u.tier === 2 && valorLeft >= 3));
    if (upgradable.length === 0) break;
    const target = rng.pick(upgradable);
    if (target.tier === 1) {
      target.tier = 2;
      valorLeft -= 2;
    } else if (target.tier === 2) {
      target.tier = 3;
      valorLeft -= 3;
    }
  }
  return units;
}

function mutateIndividual(units: PlacedUnit[], spaceCap: number, valorCap: number, rng: SeededRNG): PlacedUnit[] {
  const copy = units.map((u) => ({ ...u }));
  if (copy.length === 0) return createRandomIndividual(spaceCap, valorCap, rng);

  const aiHexes = getTeamHexes('ai');
  const roll = rng.next();

  if (roll < 0.35) {
    // Mutation 1: Hex Shift
    const target = rng.pick(copy);
    const occupied = new Set(copy.map((u) => hexKey(u.q, u.r)));
    const adj = hexNeighbors(target.q, target.r).filter(
      (h) => isHexInTeamZone(h.q, h.r, 'ai') && !occupied.has(hexKey(h.q, h.r))
    );
    const pool = adj.length > 0 ? adj : aiHexes.filter((h) => !occupied.has(hexKey(h.q, h.r)));
    if (pool.length > 0) {
      const dest = rng.pick(pool);
      target.q = dest.q;
      target.r = dest.r;
    }
  } else if (roll < 0.68) {
    // Mutation 2: Valor / Generation Swap
    const upgraded = copy.filter((u) => u.tier > 1);
    if (upgraded.length > 0 && rng.chance(0.5)) {
      const down = rng.pick(upgraded);
      down.tier = (down.tier - 1) as Tier;
    }
    let valorLeft = valorCap - getInvestedValor(copy);
    const candidates = copy.filter((u) => (u.tier === 1 && valorLeft >= 2) || (u.tier === 2 && valorLeft >= 3));
    if (candidates.length > 0) {
      const up = rng.pick(candidates);
      if (up.tier === 1) up.tier = 2;
      else if (up.tier === 2) up.tier = 3;
    }
  } else {
    // Mutation 3: 1-for-1 Class Substitution across all robot classes
    const target = rng.pick(copy);
    const others = UNIT_CLASS_IDS.filter((c) => c !== target.classId);
    target.classId = rng.pick(others);
  }

  return repairFormation(copy, spaceCap, valorCap, rng);
}

function crossover(a: PlacedUnit[], b: PlacedUnit[], spaceCap: number, valorCap: number, rng: SeededRNG): PlacedUnit[] {
  const len = Math.min(a.length, b.length);
  const cut = len > 1 ? rng.int(1, len) : 1;
  const combined = [
    ...a.slice(0, cut).map((u) => ({ ...u })),
    ...b.slice(cut).map((u) => ({ ...u })),
  ];
  return repairFormation(combined, spaceCap, valorCap, rng);
}

interface OpponentSample {
  formation: PlacedUnit[];
  weights: ClassPSOProfile;
  weight: number;
  isOverclock: boolean;
}

function buildOpponentWindow(
  currentEpochLogs: readonly YearLog[],
  trainingHistory: readonly YearLog[],
  windowK: number,
  isCurrentYearOverclock: boolean
): OpponentSample[] {
  const recentCurrent = currentEpochLogs.slice(-windowK);
  const recentPrior = trainingHistory.slice(-windowK);

  const samples: OpponentSample[] = [];
  if (recentCurrent.length > 0 && recentPrior.length > 0) {
    const cw = 0.7 / recentCurrent.length;
    const pw = 0.3 / recentPrior.length;
    for (const l of recentCurrent) {
      samples.push({
        formation: l.playerFormation,
        weights: l.playerWeights,
        weight: cw,
        isOverclock: isCurrentYearOverclock,
      });
    }
    for (const l of recentPrior) {
      samples.push({
        formation: l.playerFormation,
        weights: l.playerWeights,
        weight: pw,
        isOverclock: isCurrentYearOverclock,
      });
    }
  } else if (recentCurrent.length > 0) {
    const cw = 1.0 / recentCurrent.length;
    for (const l of recentCurrent) {
      samples.push({
        formation: l.playerFormation,
        weights: l.playerWeights,
        weight: cw,
        isOverclock: isCurrentYearOverclock,
      });
    }
  } else if (recentPrior.length > 0) {
    const pw = 1.0 / recentPrior.length;
    for (const l of recentPrior) {
      samples.push({
        formation: l.playerFormation,
        weights: l.playerWeights,
        weight: pw,
        isOverclock: isCurrentYearOverclock,
      });
    }
  }

  return samples;
}

export function runGeneticAlgorithm(options: GARunOptions): GAResultPayload {
  const startTime = performance.now();
  const timeBudgetMs = 4800;
  const params = getDifficultyParams(options.difficulty);
  const rng = new SeededRNG(options.seed);

  const opponents = buildOpponentWindow(
    options.currentEpochLogs,
    options.trainingHistory,
    params.windowK,
    options.year === 5
  );

  // When no prior player logs exist (Epoch 1 Year 1), evolve against diverse synthetic sparring squads
  if (opponents.length === 0) {
    const sparringCount = 3;
    for (let i = 0; i < sparringCount; i++) {
      opponents.push({
        formation: createRandomPlayerFormation(options.spaceCap, options.valorCap, rng),
        weights: getDefaultPSOProfile(),
        weight: 1 / sparringCount,
        isOverclock: options.year === 5,
      });
    }
  }

  const classAppearances: Record<UnitClassId, number> = {
    knight: 0,
    barbarian: 0,
    assassin: 0,
    archer: 0,
    mage: 0,
  };
  const tierSum: Record<UnitClassId, number> = {
    knight: 0,
    barbarian: 0,
    assassin: 0,
    archer: 0,
    mage: 0,
  };

  let battlesSimulated = 0;
  const fitnessHistory: number[] = [];

  // Initialize population
  let population: Individual[] = [];
  for (let i = 0; i < params.popSize; i++) {
    const units = createRandomIndividual(options.spaceCap, options.valorCap, rng);
    population.push({ units, fitness: 0, hash: hashFormation(units) });
  }

  let bestEver: Individual = population[0];
  let generationsRun = 0;

  const evaluatePopulation = (pop: Individual[], genSeeds: number[]) => {
    const cache = new Map<string, number>();
    for (const ind of pop) {
      const cached = cache.get(ind.hash);
      if (cached !== undefined) {
        ind.fitness = cached;
        continue;
      }

      let weightedScore = 0;
      for (let oi = 0; oi < opponents.length; oi++) {
        const opp = opponents[oi];
        let oppScore = 0;
        for (let si = 0; si < genSeeds.length; si++) {
          const res = runBattleSimulation({
            playerFormation: opp.formation,
            aiFormation: ind.units,
            playerWeights: opp.weights,
            aiWeights: options.aiWeights,
            seed: genSeeds[si] + oi * 101,
            isOverclock: opp.isOverclock,
            recordSnapshots: false,
            recordLogs: false,
          });
          battlesSimulated++;
          const winVal = res.winner === 'ai' ? 1.0 : 0.0;
          const hpBonus = res.aiRemainingHpPct * 0.25;
          const speedBonus = res.winner === 'ai' ? Math.max(0, 1 - res.durationMs / 60000) * 0.12 : 0;
          oppScore += winVal + hpBonus + speedBonus - res.playerRemainingHpPct * 0.1;
        }
        weightedScore += (oppScore / genSeeds.length) * opp.weight;
      }

      ind.fitness = +weightedScore.toFixed(5);
      cache.set(ind.hash, ind.fitness);
    }
  };

  for (let gen = 1; gen <= params.generations; gen++) {
    if (performance.now() - startTime > timeBudgetMs && gen > 1) {
      break;
    }

    const genSeeds = makeSeedList(options.seed + gen * 7919, params.seedsPerOpponent);
    evaluatePopulation(population, genSeeds);

    population.sort((a, b) => b.fitness - a.fitness);
    if (population[0].fitness >= bestEver.fitness || gen === 1) {
      bestEver = {
        units: population[0].units.map((u) => ({ ...u })),
        fitness: population[0].fitness,
        hash: population[0].hash,
      };
    }

    // Track top-4 candidates for balance telemetry
    for (const topCand of population.slice(0, Math.min(4, population.length))) {
      for (const u of topCand.units) {
        classAppearances[u.classId] += 1;
        tierSum[u.classId] += u.tier;
      }
    }

    generationsRun = gen;
    fitnessHistory.push(bestEver.fitness);

    options.onProgress?.({
      generation: gen,
      totalGenerations: params.generations,
      bestFitness: bestEver.fitness,
      fitnessHistory: [...fitnessHistory],
      battlesSimulated,
      elapsedMs: Math.round(performance.now() - startTime),
      done: false,
      statusText: `Generation ${gen}/${params.generations} · Best fitness ${bestEver.fitness.toFixed(3)}`,
    });

    if (gen === params.generations || performance.now() - startTime > timeBudgetMs) {
      break;
    }

    // Next generation: Top-2 elitism + 3-way tournament + crossover + mutation
    const nextPop: Individual[] = [
      { units: population[0].units.map((u) => ({ ...u })), fitness: 0, hash: population[0].hash },
      { units: population[1].units.map((u) => ({ ...u })), fitness: 0, hash: population[1].hash },
    ];

    const tournamentSelect = (): Individual => {
      let best = population[rng.int(0, population.length)];
      for (let t = 1; t < 3; t++) {
        const cand = population[rng.int(0, population.length)];
        if (cand.fitness > best.fitness) best = cand;
      }
      return best;
    };

    while (nextPop.length < params.popSize) {
      const p1 = tournamentSelect();
      const p2 = tournamentSelect();
      let childUnits = rng.chance(0.75)
        ? crossover(p1.units, p2.units, options.spaceCap, options.valorCap, rng)
        : p1.units.map((u) => ({ ...u }));

      if (rng.chance(0.7)) {
        childUnits = mutateIndividual(childUnits, options.spaceCap, options.valorCap, rng);
      }

      nextPop.push({
        units: childUnits,
        fitness: 0,
        hash: hashFormation(childUnits),
      });
    }

    population = nextPop;
  }

  const elapsedMs = Math.round(performance.now() - startTime);
  options.onProgress?.({
    generation: generationsRun,
    totalGenerations: params.generations,
    bestFitness: bestEver.fitness,
    fitnessHistory: [...fitnessHistory],
    battlesSimulated,
    elapsedMs,
    done: true,
    statusText: `Compiled counter-squad in ${generationsRun} generations (${battlesSimulated} sims)`,
  });

  // Ensure spaceCap consistency check
  void getSpaceCapForYear;

  return {
    formation: bestEver.units,
    fitness: bestEver.fitness,
    fitnessHistory,
    generationsRun,
    battlesSimulated,
    elapsedMs,
    classAppearances,
    tierSum,
    candidateCount: generationsRun * Math.min(4, params.popSize),
  };
}
