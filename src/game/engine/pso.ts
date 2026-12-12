import { activeCombatRulesVersion, clonePSOProfile, COMBAT_RULES_VERSION, getDefaultPSOProfile } from './classes';
import { getDifficultyParams, getEpochSearchParams, hashFormation } from './optimization/shared';
import { BENCHMARK_VERSION, FITNESS_VERSION, type TacticalRevision } from './optimization/intelligenceTypes';
import { validateCampaignTactics, type PromotionCriteria } from './optimization/intelligenceEvaluation';
import { addToProfile, alternativeProfile, clamp01, getDeployedClasses, profileKey, profileToVector, vectorToProfile } from './optimization/tacticalProfile';
import { scoreBattleForTeam } from './fitness';
import { BATTLEFIELD_CONFIG } from './hex';
import { SeededRNG, makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import { CAMPAIGN_CONTROLLERS, TACTICAL_POLICY_VERSION, TACTICAL_PROFILE_SCHEMA, type CombatControllers } from './combat/controllerPolicy';
import {
  ClassPSOProfile,
  Difficulty,
  PSOProgress,
  PSOResultPayload,
  PSOSearchDiagnostics,
  PlacedUnit,
  Team,
  UnitClassId,
} from './types';

export interface DualPSOOptions {
  controllers?: CombatControllers;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  previousAiWeights: ClassPSOProfile;
  previousPlayerWeights: ClassPSOProfile;
  previousAiFormation?: readonly PlacedUnit[];
  previousPlayerFormation?: readonly PlacedUnit[];
  epoch?: number;
  year?: number;
  autoTunePlayer: boolean;
  tuneAi?: boolean;
  difficulty: Difficulty;
  isOverclock: boolean;
  seed: number;
  searchEpoch?: number;
  compactSearch?: boolean;
  deterministicSearch?: boolean;
  improvedExecution?: boolean;
  deadline?: number;
  campaignValidation?: { budgetMs: number; revision: number; previousProfileId?: string; timestamp: number; criteria?: PromotionCriteria };
  onProgress?: (progress: PSOProgress) => void;
}

function clampVel(v: number): number {
  return Math.max(-0.2, Math.min(0.2, v));
}

interface Particle {
  pos: number[];
  vel: number[];
  pBestPos: number[];
  pBestFit: number;
  pBestWins: number;
}

export function advanceRingSwarm(particles: Particle[], inertia: number, rng: SeededRNG): void {
  for (let i = 0; i < particles.length; i++) {
    const left = particles[(i - 1 + particles.length) % particles.length];
    const self = particles[i];
    const right = particles[(i + 1) % particles.length];
    let localBest = self;
    if (left.pBestWins > localBest.pBestWins || (left.pBestWins === localBest.pBestWins && left.pBestFit > localBest.pBestFit)) localBest = left;
    if (right.pBestWins > localBest.pBestWins || (right.pBestWins === localBest.pBestWins && right.pBestFit > localBest.pBestFit)) localBest = right;
    for (let d = 0; d < self.pos.length; d++) {
      self.vel[d] = clampVel(
        inertia * self.vel[d] + 1.5 * rng.next() * (self.pBestPos[d] - self.pos[d]) +
        1.5 * rng.next() * (localBest.pBestPos[d] - self.pos[d])
      );
      self.pos[d] = clamp01(self.pos[d] + self.vel[d]);
    }
  }
}

interface Evaluation {
  fitness: number;
  winRate: number;
  wins: number;
}

interface SideResult {
  battleWeights: ClassPSOProfile;
  campaignWeights: ClassPSOProfile;
  challengerValidated: boolean;
  defaultFitness: number;
  incumbentFitness: number;
  tunedFitness: number;
  battlesSimulated: number;
  cacheHits: number;
  cacheMisses: number;
  validationSeeds: number;
  cutoff: boolean;
  diagnostics?: PSOSearchDiagnostics;
}

function formationsSimilar(a: readonly PlacedUnit[] | undefined, b: readonly PlacedUnit[]): boolean {
  if (!a?.length || a.length !== b.length) return false;
  const counts = (formation: readonly PlacedUnit[]) => {
    const result: Partial<Record<UnitClassId, number>> = {};
    for (const u of formation) result[u.classId] = (result[u.classId] ?? 0) + 1;
    return result;
  };
  const left = counts(a);
  const right = counts(b);
  return (Object.keys(left) as UnitClassId[]).every((cls) => left[cls] === right[cls]);
}

function compareEvaluation(a: Evaluation, b: Evaluation): number {
  return b.winRate - a.winRate || b.fitness - a.fitness;
}

function keepProfile(profile: ClassPSOProfile): SideResult {
  return {
    battleWeights: profile, campaignWeights: profile, challengerValidated: false,
    defaultFitness: 0, incumbentFitness: 0, tunedFitness: 0,
    battlesSimulated: 0, cacheHits: 0, cacheMisses: 0, validationSeeds: 0, cutoff: false,
  };
}

function runSingleSidePSO(params: {
  controllers: CombatControllers;
  team: Team;
  stageLabel: 'AI' | 'PLAYER';
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  opponentWeights: ClassPSOProfile;
  incumbentProfile: ClassPSOProfile;
  difficulty: Difficulty;
  iterations: number;
  swarmSize: number;
  trainingSeeds: number;
  validationSeeds: number;
  timeBudgetMs: number;
  explorationScale: number;
  deadline?: number;
  preferIncumbent?: boolean;
  improved?: boolean;
  isOverclock: boolean;
  seed: number;
  onProgress?: (progress: PSOProgress) => void;
}): SideResult {
  const startTime = performance.now();
  const fullDeadline = Math.min(startTime + params.timeBudgetMs, params.deadline ?? Infinity);
  const trainDeadline = startTime + (fullDeadline - startTime) * 0.7;
  const rng = new SeededRNG(params.seed);
  const deployedClasses = getDeployedClasses(params.team === 'ai' ? params.aiFormation : params.playerFormation);
  const schema = params.controllers[params.team] === 'legacy' ? 2 : TACTICAL_PROFILE_SCHEMA;
  const defaultProfile = getDefaultPSOProfile(schema);
  const incumbent = clonePSOProfile(params.incumbentProfile, schema);
  const dimensions = profileToVector(defaultProfile, deployedClasses).length;
  if (dimensions === 0 || params.iterations <= 0) {
    return {
      battleWeights: defaultProfile,
      campaignWeights: incumbent,
      challengerValidated: false,
      defaultFitness: 0,
      incumbentFitness: 0,
      tunedFitness: 0,
      battlesSimulated: 0,
      cacheHits: 0,
      cacheMisses: 0,
      validationSeeds: 0,
      cutoff: false,
    };
  }

  const trainingSeedList = makeSeedList(params.seed + 4099, params.trainingSeeds);
  const cache = new Map<string, Evaluation>();
  const keyFor = (profile: ClassPSOProfile) => params.preferIncumbent
    ? profileToVector(profile, deployedClasses).join(',')
    : profileKey(profile, deployedClasses);
  const formationKey = (formation: readonly PlacedUnit[]) => params.preferIncumbent
    ? JSON.stringify(formation) : hashFormation(formation);
  const matchupKey = `${params.team}/${formationKey(params.playerFormation)}/${formationKey(params.aiFormation)}/${JSON.stringify(params.opponentWeights)}`;
  let battlesSimulated = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  const seedScores = new Map<string, ReturnType<typeof scoreBattleForTeam>>();
  let particlesEvaluated = 0;
  let initialFitness: number | null = null;
  const evalVector = (vec: number[], seeds: number[], deadline: number): Evaluation | null => {
    const profile = vectorToProfile(vec, deployedClasses, incumbent);
    const key = `${matchupKey}/${keyFor(profile)}/${params.controllers.player},${params.controllers.ai}/${TACTICAL_POLICY_VERSION}/${schema}/${params.isOverclock}/${BATTLEFIELD_CONFIG.version}/${activeCombatRulesVersion()}/${FITNESS_VERSION}/${seeds.join(',')}`;
    const cached = cache.get(key);
    if (cached) {
      cacheHits += 1;
      return cached;
    }
    cacheMisses += 1;
    let fitness = 0;
    let wins = 0;
    for (const seed of seeds) {
      const seedKey = `${keyFor(profile)}/${seed}`;
      const reused = params.improved ? seedScores.get(seedKey) : undefined;
      if (reused) {
        fitness += reused.fitness;
        wins += Number(reused.won);
        cacheHits++;
        continue;
      }
      if (performance.now() >= deadline) return null;
      const result = runBattleSimulation({
        playerFormation: params.playerFormation,
        aiFormation: params.aiFormation,
        playerWeights: params.team === 'player' ? profile : params.opponentWeights,
        aiWeights: params.team === 'ai' ? profile : params.opponentWeights,
        controllers: params.controllers,
        seed,
        isOverclock: params.isOverclock,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
      });
      battlesSimulated += 1;
      const score = scoreBattleForTeam(result, params.team);
      if (params.improved) seedScores.set(seedKey, score);
      fitness += score.fitness;
      if (score.won) wins += 1;
    }
    const evaluation = { fitness: fitness / seeds.length, winRate: wins / seeds.length, wins };
    cache.set(key, evaluation);
    if (cache.size > 2048) cache.delete(cache.keys().next().value as string);
    return evaluation;
  };

  const warmProfile = incumbent;
  const defaultVec = profileToVector(defaultProfile, deployedClasses);
  const matchDefaultProfile = vectorToProfile(defaultVec, deployedClasses, incumbent);
  const warmVec = profileToVector(warmProfile, deployedClasses);
  const perturbationScale = params.explorationScale;
  const particles: Particle[] = [];
  const sourcePositions: number[][] = [warmVec, defaultVec];
  const perturbationCount = params.difficulty === 'hard' ? 4 : 3;
  const alternativeCount = params.difficulty === 'hard' ? 3 : 1;
  for (let i = 0; i < perturbationCount; i++) {
    sourcePositions.push(warmVec.map(() => (rng.next() * 2 - 1) * perturbationScale));
  }
  const perturbations = sourcePositions.slice(2).map((delta) => addToProfile(warmProfile, deployedClasses, delta));
  sourcePositions.splice(2, perturbations.length, ...perturbations.map((profile) => profileToVector(profile, deployedClasses)));
  for (let i = 0; i < alternativeCount; i++) {
    sourcePositions.push(profileToVector(alternativeProfile(defaultProfile, deployedClasses, i), deployedClasses));
  }
  while (sourcePositions.length < params.swarmSize) {
    sourcePositions.push(Array.from({ length: dimensions }, () => rng.next()));
  }
  for (let i = 0; i < params.swarmSize; i++) {
    const pos = sourcePositions[i] ?? Array.from({ length: dimensions }, () => rng.next());
    particles.push({
      pos: [...pos],
      vel: Array.from({ length: dimensions }, () => (rng.next() - 0.5) * 0.2),
      pBestPos: [...pos],
      pBestFit: -Infinity,
      pBestWins: 0,
    });
  }

  let gBestPos = [...warmVec];
  let gBestFit = -Infinity;
  let gBestWins = -1;
  const fitnessHistory: number[] = [];
  let completedIterations = 0;
  let cutoff = false;

  for (let iteration = 1; iteration <= params.iterations; iteration++) {
    const evaluated: Array<{ particle: Particle; result: Evaluation }> = [];
    for (const particle of particles) {
      const result = evalVector(particle.pos, trainingSeedList, trainDeadline);
      if (!result) {
        cutoff = true;
        break;
      }
      evaluated.push({ particle, result });
      if (initialFitness === null) initialFitness = result.fitness;
      particlesEvaluated++;
      if (result.winRate > particle.pBestWins / Math.max(1, params.trainingSeeds) ||
          (result.winRate === particle.pBestWins / Math.max(1, params.trainingSeeds) && result.fitness > particle.pBestFit)) {
        particle.pBestFit = result.fitness;
        particle.pBestWins = result.wins;
        particle.pBestPos = [...particle.pos];
      }
      if (result.winRate > gBestWins / Math.max(1, params.trainingSeeds) ||
          (result.winRate === gBestWins / Math.max(1, params.trainingSeeds) && result.fitness > gBestFit)) {
        gBestWins = result.wins;
        gBestFit = result.fitness;
        gBestPos = [...particle.pos];
      }
    }
    if (cutoff || evaluated.length !== particles.length) break;
    completedIterations = iteration;
    fitnessHistory.push(gBestFit);
    params.onProgress?.({
      stage: params.stageLabel,
      iteration,
      totalIterations: params.iterations,
      bestFitness: gBestFit,
      fitnessHistory: [...fitnessHistory],
      battlesSimulated,
      elapsedMs: Math.round(performance.now() - startTime),
      done: false,
    });

    if (iteration < params.iterations) {
      const inertia = 0.9 - ((iteration - 1) / Math.max(1, params.iterations - 1)) * 0.5;
      advanceRingSwarm(particles, inertia, rng);
    }
  }

  const challenger = vectorToProfile(gBestPos, deployedClasses, incumbent);
  const validationSeedList = makeSeedList(params.seed + 99991, params.validationSeeds);
  const candidates = params.preferIncumbent ? [incumbent, matchDefaultProfile, challenger] : [matchDefaultProfile, incumbent, challenger];
  const validationByKey = new Map<string, Evaluation>();
  const shortlistByKey = new Map<string, Evaluation>();
  const shortlist = [incumbent, challenger, matchDefaultProfile];
  const shortlistSeeds = validationSeedList.slice(0, 3);
  if (params.improved) {
    for (const profile of shortlist) {
      const key = keyFor(profile);
      if (shortlistByKey.has(key)) continue;
      const evaluation = evalVector(profileToVector(profile, deployedClasses), shortlistSeeds, fullDeadline);
      if (!evaluation) break;
      shortlistByKey.set(key, evaluation);
    }
  }
  let validationComplete = true;
  for (const profile of params.improved ? shortlist : candidates) {
    const key = keyFor(profile);
    if (validationByKey.has(key)) continue;
    const validation = evalVector(profileToVector(profile, deployedClasses), validationSeedList, fullDeadline);
    if (!validation) {
      validationComplete = false;
      cutoff = true;
      break;
    }
    validationByKey.set(key, validation);
  }

  const defaultScore = validationByKey.get(keyFor(defaultProfile));
  const incumbentScore = validationByKey.get(keyFor(incumbent));
  const challengerScore = validationByKey.get(keyFor(challenger));
  const incumbentBetterThanDefault = Boolean(incumbentScore && defaultScore && compareEvaluation(incumbentScore, defaultScore) <= 0);
  const challengerValidated = Boolean(
    validationComplete && challengerScore && incumbentScore &&
    challengerScore.wins >= incumbentScore.wins && challengerScore.fitness > incumbentScore.fitness + 0.01
  );
  let battleWeights = incumbent;
  let selectedScore: Evaluation | undefined;
  let comparisonIncumbent: Evaluation | undefined;
  let validationSamples = 0;
  if (params.improved) {
    // Compare each candidate against the incumbent on the same holdout seeds. A completed
    // smaller holdout remains usable if the full validation runs out of time.
    const scores = validationByKey.has(keyFor(incumbent)) && [...validationByKey.keys()].some((key) => key !== keyFor(incumbent))
      ? validationByKey : shortlistByKey;
    comparisonIncumbent = scores.get(keyFor(incumbent));
    selectedScore = comparisonIncumbent;
    if (comparisonIncumbent) validationSamples = scores === validationByKey ? params.validationSeeds : shortlistSeeds.length;
    if (comparisonIncumbent) {
      for (const profile of shortlist.slice(1)) {
        const score = scores.get(keyFor(profile));
        if (score && score.wins >= comparisonIncumbent.wins
          && score.fitness > comparisonIncumbent.fitness + 0.01 && compareEvaluation(score, selectedScore!) < 0) {
          selectedScore = score;
          battleWeights = profile;
        }
      }
    }
  } else if (validationComplete) {
    const evaluatedCandidates = candidates
      .map((profile) => ({ profile, evaluation: validationByKey.get(keyFor(profile)) }))
      .filter((entry): entry is { profile: ClassPSOProfile; evaluation: Evaluation } => Boolean(entry.evaluation));
    evaluatedCandidates.sort((a, b) => compareEvaluation(a.evaluation, b.evaluation));
    battleWeights = evaluatedCandidates[0]?.profile ?? (incumbentBetterThanDefault ? incumbent : defaultProfile);
    selectedScore = evaluatedCandidates[0]?.evaluation;
    comparisonIncumbent = incumbentScore;
    validationSamples = params.validationSeeds;
  }
  const bestFitness = Number.isFinite(gBestFit) ? gBestFit : 0;
  if (performance.now() >= fullDeadline) cutoff = true;
  params.onProgress?.({
    stage: params.stageLabel,
    iteration: completedIterations,
    totalIterations: params.iterations,
    bestFitness,
    fitnessHistory: [...fitnessHistory],
    battlesSimulated,
    elapsedMs: Math.round(performance.now() - startTime),
    done: true,
  });

  return {
    battleWeights,
    campaignWeights: incumbent,
    challengerValidated: challengerValidated && (!params.preferIncumbent
      || keyFor(battleWeights) === keyFor(challenger)),
    defaultFitness: defaultScore?.fitness ?? 0,
    incumbentFitness: incumbentScore?.fitness ?? 0,
    tunedFitness: challengerScore?.fitness ?? 0,
    battlesSimulated,
    cacheHits,
    cacheMisses,
    validationSeeds: validationComplete ? params.validationSeeds : 0,
    cutoff,
    diagnostics: {
      profileSource: keyFor(battleWeights) === keyFor(incumbent) ? (selectedScore ? 'reused' : 'fallback') :
        keyFor(battleWeights) === keyFor(defaultProfile) ? 'fixed' : 'searched',
      trainingSeedList,
      validationSeedList: validationSeedList.slice(0, validationSamples),
      configuredParticles: params.swarmSize,
      particlesEvaluated,
      configuredIterations: params.iterations,
      completedIterations,
      initialFitness,
      bestTrainingFitness: Number.isFinite(gBestFit) ? gBestFit : null,
      finalFitness: selectedScore?.fitness ?? null,
      fitnessImprovement: selectedScore && comparisonIncumbent ? selectedScore.fitness - comparisonIncumbent.fitness : null,
      validationSamples,
      optimizedParameters: Object.fromEntries(deployedClasses.map((classId) => [classId, battleWeights[classId]])),
    },
  };
}

export function runDualPSO(options: DualPSOOptions): PSOResultPayload {
  const start = performance.now();
  const difficulty = getDifficultyParams(options.difficulty);
  const controllers = options.controllers ?? CAMPAIGN_CONTROLLERS;
  const previousAi = clonePSOProfile(options.previousAiWeights, controllers.ai === 'legacy' ? 2 : TACTICAL_PROFILE_SCHEMA);
  const previousPlayer = clonePSOProfile(options.previousPlayerWeights, controllers.player === 'legacy' ? 2 : TACTICAL_PROFILE_SCHEMA);
  if (!difficulty.runPso) {
    return {
      aiWeights: getDefaultPSOProfile(previousAi.schemaVersion),
      playerWeights: options.autoTunePlayer ? getDefaultPSOProfile(previousPlayer.schemaVersion) : previousPlayer,
      aiCampaignWeights: previousAi,
      playerCampaignWeights: previousPlayer,
      aiValidated: false,
      playerValidated: false,
      aiCampaignValidated: false,
      playerCampaignValidated: false,
      aiDefaultFitness: 0,
      aiIncumbentFitness: 0,
      aiTunedFitness: 0,
      playerDefaultFitness: 0,
      playerIncumbentFitness: 0,
      playerTunedFitness: 0,
      validationSeeds: 0,
      cacheHits: 0,
      cacheMisses: 0,
      cutoffReason: 'none',
      battlesSimulated: 0,
      elapsedMs: 0,
    };
  }

  const isHard = options.difficulty === 'hard';
  const search = getEpochSearchParams(options.difficulty, options.searchEpoch ?? 1, options.searchEpoch !== undefined, options.compactSearch);
  const swarmSize = search.particles;
  const validationSeeds = options.compactSearch ? 3 : isHard ? 20 : 12;
  const preferIncumbent = options.searchEpoch !== undefined || options.compactSearch || options.campaignValidation !== undefined;
  const sideBudget = options.deterministicSearch ? Infinity : isHard ? 2000 : 1000;
  const aiExploration = options.year === 1 ? 0.3 : formationsSimilar(options.previousAiFormation, options.aiFormation) ? 0.12 : 0.25;
  const aiResult = options.tuneAi === false || controllers.ai === 'basic' ? keepProfile(previousAi) : runSingleSidePSO({
    controllers,
    team: 'ai',
    stageLabel: 'AI',
    playerFormation: options.playerFormation,
    aiFormation: options.aiFormation,
    opponentWeights: previousPlayer,
    incumbentProfile: previousAi,
    difficulty: options.difficulty,
    iterations: search.psoIterations,
    swarmSize,
    trainingSeeds: options.compactSearch ? 1 : isHard ? 4 : 3,
    validationSeeds,
    timeBudgetMs: sideBudget,
    explorationScale: aiExploration,
    isOverclock: options.isOverclock,
    seed: options.seed + 11,
    deadline: options.deadline,
    improved: options.improvedExecution !== false,
    preferIncumbent,
    onProgress: options.onProgress,
  });

  const playerResult = options.autoTunePlayer && controllers.player !== 'basic'
    ? runSingleSidePSO({
      controllers,
      team: 'player',
      stageLabel: 'PLAYER',
      playerFormation: options.playerFormation,
      aiFormation: options.aiFormation,
      opponentWeights: aiResult.battleWeights,
      incumbentProfile: previousPlayer,
      difficulty: options.difficulty,
      iterations: difficulty.psoIterations,
      swarmSize: isHard ? 12 : 8,
      trainingSeeds: isHard ? 4 : 3,
      validationSeeds: isHard ? 20 : 12,
      timeBudgetMs: sideBudget,
      explorationScale: options.year === 1 ? 0.3 : formationsSimilar(options.previousPlayerFormation, options.playerFormation) ? 0.12 : 0.25,
      isOverclock: options.isOverclock,
      seed: options.seed + 503,
      deadline: options.improvedExecution !== false ? options.deadline : undefined,
      improved: options.improvedExecution !== false,
      onProgress: options.onProgress,
    })
    : keepProfile(previousPlayer);

  const cutoff = aiResult.cutoff || playerResult.cutoff;
  let aiTacticalChallenger: TacticalRevision | undefined;
  let validationMs: number | undefined;
  let validationBattles: number | undefined;
  const request = options.campaignValidation;
  if (request && aiResult.challengerValidated && aiResult.validationSeeds > 0) {
    const validation = validateCampaignTactics(previousAi, aiResult.battleWeights, performance.now() + request.budgetMs, request.criteria, controllers);
    validationMs = validation.runtimeMs;
    validationBattles = validation.simulations;
    if (validation.status === 'accepted') {
      aiTacticalChallenger = {
        id: `tactics-${options.epoch ?? 1}-${options.year ?? 1}-${options.seed}`,
        revision: request.revision + 1,
        sourceEpoch: options.epoch ?? 1,
        sourceYear: options.year ?? 1,
        weights: aiResult.battleWeights,
        validation,
        rulesVersion: COMBAT_RULES_VERSION,
        battlefieldVersion: BATTLEFIELD_CONFIG.version,
        benchmarkVersion: BENCHMARK_VERSION,
        promotedAt: request.timestamp,
        previousProfileId: request.previousProfileId,
      };
    }
  }
  return {
    aiWeights: aiResult.battleWeights,
    playerWeights: playerResult.battleWeights,
    aiCampaignWeights: aiTacticalChallenger?.weights ?? aiResult.campaignWeights,
    playerCampaignWeights: playerResult.campaignWeights,
    aiValidated: aiResult.challengerValidated,
    playerValidated: playerResult.challengerValidated,
    aiCampaignValidated: Boolean(aiTacticalChallenger),
    playerCampaignValidated: false,
    aiDefaultFitness: aiResult.defaultFitness,
    aiIncumbentFitness: aiResult.incumbentFitness,
    aiTunedFitness: aiResult.tunedFitness,
    playerDefaultFitness: playerResult.defaultFitness,
    playerIncumbentFitness: playerResult.incumbentFitness,
    playerTunedFitness: playerResult.tunedFitness,
    validationSeeds: Math.max(aiResult.validationSeeds, playerResult.validationSeeds),
    cacheHits: aiResult.cacheHits + playerResult.cacheHits,
    cacheMisses: aiResult.cacheMisses + playerResult.cacheMisses,
    cutoffReason: cutoff ? 'deadline' : 'completed',
    battlesSimulated: aiResult.battlesSimulated + playerResult.battlesSimulated,
    elapsedMs: Math.round(performance.now() - start),
    diagnostics: { ai: aiResult.diagnostics, player: playerResult.diagnostics },
    ...(validationMs === undefined ? {} : { aiCampaignValidationMs: validationMs, aiCampaignValidationBattles: validationBattles }),
    ...(aiTacticalChallenger ? { aiTacticalChallenger } : {}),
  };
}
