import { clonePSOProfile, getDefaultPSOProfile } from './classes';
import { getDifficultyParams } from './ga';
import { SeededRNG, makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import {
  ClassPSOProfile,
  Difficulty,
  PSOProgress,
  PSOResultPayload,
  PlacedUnit,
  Team,
  UnitClassId,
} from './types';

export interface DualPSOOptions {
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  previousAiWeights: ClassPSOProfile;
  previousPlayerWeights: ClassPSOProfile;
  autoTunePlayer: boolean;
  difficulty: Difficulty;
  isOverclock: boolean;
  seed: number;
  onProgress?: (progress: PSOProgress) => void;
}

const WEIGHT_KEYS = ['w_nearest', 'w_lowestHP', 'w_threat', 'd_kite', 'p_super'] as const;

function getDeployedClasses(formation: readonly PlacedUnit[]): UnitClassId[] {
  const set = new Set<UnitClassId>();
  for (const u of formation) set.add(u.classId);
  return Array.from(set).sort();
}

function vectorToProfile(vec: number[], classes: UnitClassId[], base: ClassPSOProfile): ClassPSOProfile {
  const profile = clonePSOProfile(base);
  for (let i = 0; i < classes.length; i++) {
    const cls = classes[i];
    const offset = i * 5;
    profile[cls] = {
      w_nearest: clamp01(vec[offset]),
      w_lowestHP: clamp01(vec[offset + 1]),
      w_threat: clamp01(vec[offset + 2]),
      d_kite: clamp01(vec[offset + 3]),
      p_super: clamp01(vec[offset + 4]),
    };
  }
  return profile;
}

function profileToVector(profile: ClassPSOProfile, classes: UnitClassId[]): number[] {
  const vec: number[] = [];
  for (const cls of classes) {
    const w = profile[cls];
    for (const k of WEIGHT_KEYS) {
      vec.push(clamp01(w[k]));
    }
  }
  return vec;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function clampVel(v: number): number {
  return Math.max(-0.2, Math.min(0.2, v));
}

interface Particle {
  pos: number[];
  vel: number[];
  pBestPos: number[];
  pBestFit: number;
}

function runSingleSidePSO(params: {
  team: Team;
  stageLabel: 'AI' | 'PLAYER';
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  opponentWeights: ClassPSOProfile;
  warmStartProfile: ClassPSOProfile;
  iterations: number;
  isOverclock: boolean;
  seed: number;
  onProgress?: (progress: PSOProgress) => void;
}): {
  weights: ClassPSOProfile;
  validated: boolean;
  defaultFitness: number;
  tunedFitness: number;
  battlesSimulated: number;
} {
  const startTime = performance.now();
  const rng = new SeededRNG(params.seed);
  const swarmSize = 12;
  const deployedClasses = getDeployedClasses(params.team === 'ai' ? params.aiFormation : params.playerFormation);
  const dim = deployedClasses.length * 5;
  const defaultProfile = getDefaultPSOProfile();

  if (dim === 0 || params.iterations <= 0) {
    return {
      weights: defaultProfile,
      validated: false,
      defaultFitness: 0,
      tunedFitness: 0,
      battlesSimulated: 0,
    };
  }

  let battlesSimulated = 0;

  const evaluateVector = (vec: number[], seeds: number[]): number => {
    const candProfile = vectorToProfile(vec, deployedClasses, defaultProfile);
    let scoreSum = 0;
    for (const s of seeds) {
      const res = runBattleSimulation({
        playerFormation: params.playerFormation,
        aiFormation: params.aiFormation,
        playerWeights: params.team === 'player' ? candProfile : params.opponentWeights,
        aiWeights: params.team === 'ai' ? candProfile : params.opponentWeights,
        seed: s,
        isOverclock: params.isOverclock,
        recordSnapshots: false,
        recordLogs: false,
      });
      battlesSimulated++;
      const won = res.winner === params.team ? 1 : 0;
      const myHp = params.team === 'ai' ? res.aiRemainingHpPct : res.playerRemainingHpPct;
      const oppHp = params.team === 'ai' ? res.playerRemainingHpPct : res.aiRemainingHpPct;
      const speedBonus = won ? Math.max(0, 1 - res.durationMs / 60000) * 0.1 : 0;
      scoreSum += won + myHp * 0.25 - oppHp * 0.1 + speedBonus;
    }
    return +(scoreSum / seeds.length).toFixed(5);
  };

  // Initialize 12 particles
  const particles: Particle[] = [];
  const warmVec = profileToVector(params.warmStartProfile, deployedClasses);
  const defaultVec = new Array(dim).fill(0.5);

  for (let i = 0; i < swarmSize; i++) {
    const pos: number[] = [];
    const vel: number[] = [];
    for (let d = 0; d < dim; d++) {
      if (i === 0) pos.push(warmVec[d]);
      else if (i === 1) pos.push(defaultVec[d]);
      else pos.push(rng.next());
      vel.push((rng.next() - 0.5) * 0.2);
    }
    particles.push({
      pos,
      vel,
      pBestPos: [...pos],
      pBestFit: -Infinity,
    });
  }

  let gBestPos = [...defaultVec];
  let gBestFit = -Infinity;
  const fitnessHistory: number[] = [];

  for (let iter = 1; iter <= params.iterations; iter++) {
    const iterSeeds = makeSeedList(params.seed + iter * 4099, 4);
    const wInertia = 0.9 - ((iter - 1) / Math.max(1, params.iterations - 1)) * 0.5; // 0.9 -> 0.4
    const c1 = 1.5;
    const c2 = 1.5;

    for (const p of particles) {
      const fit = evaluateVector(p.pos, iterSeeds);
      if (fit > p.pBestFit) {
        p.pBestFit = fit;
        p.pBestPos = [...p.pos];
      }
      if (fit > gBestFit) {
        gBestFit = fit;
        gBestPos = [...p.pos];
      }
    }

    fitnessHistory.push(gBestFit);

    params.onProgress?.({
      stage: params.stageLabel,
      iteration: iter,
      totalIterations: params.iterations,
      bestFitness: gBestFit,
      fitnessHistory: [...fitnessHistory],
      battlesSimulated,
      elapsedMs: Math.round(performance.now() - startTime),
      done: false,
    });

    if (iter < params.iterations) {
      // Ring topology update (neighbors i-1, i, i+1)
      for (let i = 0; i < swarmSize; i++) {
        const left = particles[(i - 1 + swarmSize) % swarmSize];
        const self = particles[i];
        const right = particles[(i + 1) % swarmSize];
        let lBest = self;
        if (left.pBestFit > lBest.pBestFit) lBest = left;
        if (right.pBestFit > lBest.pBestFit) lBest = right;

        for (let d = 0; d < dim; d++) {
          const r1 = rng.next();
          const r2 = rng.next();
          const nextV =
            wInertia * self.vel[d] +
            c1 * r1 * (self.pBestPos[d] - self.pos[d]) +
            c2 * r2 * (lBest.pBestPos[d] - self.pos[d]);
          self.vel[d] = clampVel(nextV);
          self.pos[d] = clamp01(self.pos[d] + self.vel[d]);
        }
      }
    }
  }

  // Held-out validation on 30 fresh seeds against 0.5-default vector
  const validationSeeds = makeSeedList(params.seed + 99991, 30);
  const tunedFitness = evaluateVector(gBestPos, validationSeeds);
  const defaultFitness = evaluateVector(defaultVec, validationSeeds);

  const validated = tunedFitness > defaultFitness + 1e-4;
  const finalProfile = validated
    ? vectorToProfile(gBestPos, deployedClasses, defaultProfile)
    : defaultProfile;

  params.onProgress?.({
    stage: params.stageLabel,
    iteration: params.iterations,
    totalIterations: params.iterations,
    bestFitness: gBestFit,
    fitnessHistory: [...fitnessHistory],
    battlesSimulated,
    elapsedMs: Math.round(performance.now() - startTime),
    done: true,
  });

  return {
    weights: finalProfile,
    validated,
    defaultFitness,
    tunedFitness,
    battlesSimulated,
  };
}

export function runDualPSO(options: DualPSOOptions): PSOResultPayload {
  const start = performance.now();
  const diffParams = getDifficultyParams(options.difficulty);

  if (!diffParams.runPso) {
    return {
      aiWeights: getDefaultPSOProfile(),
      playerWeights: options.autoTunePlayer ? getDefaultPSOProfile() : clonePSOProfile(options.previousPlayerWeights),
      aiValidated: false,
      playerValidated: false,
      aiDefaultFitness: 0,
      aiTunedFitness: 0,
      playerDefaultFitness: 0,
      playerTunedFitness: 0,
      battlesSimulated: 0,
      elapsedMs: 0,
    };
  }

  const aiResult = runSingleSidePSO({
    team: 'ai',
    stageLabel: 'AI',
    playerFormation: options.playerFormation,
    aiFormation: options.aiFormation,
    opponentWeights: options.previousPlayerWeights,
    warmStartProfile: options.previousAiWeights,
    iterations: diffParams.psoIterations,
    isOverclock: options.isOverclock,
    seed: options.seed + 11,
    onProgress: options.onProgress,
  });

  let playerResult = {
    weights: clonePSOProfile(options.previousPlayerWeights),
    validated: false,
    defaultFitness: 0,
    tunedFitness: 0,
    battlesSimulated: 0,
  };

  if (options.autoTunePlayer) {
    playerResult = runSingleSidePSO({
      team: 'player',
      stageLabel: 'PLAYER',
      playerFormation: options.playerFormation,
      aiFormation: options.aiFormation,
      opponentWeights: aiResult.weights,
      warmStartProfile: options.previousPlayerWeights,
      iterations: diffParams.psoIterations,
      isOverclock: options.isOverclock,
      seed: options.seed + 503,
      onProgress: options.onProgress,
    });
  }

  return {
    aiWeights: aiResult.weights,
    playerWeights: playerResult.weights,
    aiValidated: aiResult.validated,
    playerValidated: playerResult.validated,
    aiDefaultFitness: aiResult.defaultFitness,
    aiTunedFitness: aiResult.tunedFitness,
    playerDefaultFitness: playerResult.defaultFitness,
    playerTunedFitness: playerResult.tunedFitness,
    battlesSimulated: aiResult.battlesSimulated + playerResult.battlesSimulated,
    elapsedMs: Math.round(performance.now() - start),
  };
}
