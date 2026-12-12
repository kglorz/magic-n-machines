import { COMBAT_RULES_VERSION, getDefaultPSOProfile, UNIT_CLASS_IDS } from '../classes';
import { scoreBattleForTeam } from '../fitness';
import { BATTLEFIELD_CONFIG, hexDistance } from '../hex';
import { advanceRingSwarm } from './particleSwarm';
import { SeededRNG, makeSeedList } from '../rng';
import { runBattleSimulation } from '../simulator';
import type { ClassPSOProfile, Difficulty, PlacedUnit, PSOProgress, PSOResultPayload, Team, YearLog } from '../types';
import { benchmarkScenario } from './benchmarkScenarios';
import { alternativeProfile, clamp01, getDeployedClasses, profileToVector, vectorToProfile } from './tacticalProfile';
import {
  MAX_TACTICAL_ALTERNATIVES, SHARED_TACTICAL_APPLICATION, recoverSharedTacticalMemory,
  sharedBattleInputs, tacticalProfileIdentity, type SharedTacticalAlternative, type SharedTacticalMemory,
  type SharedTacticalScore, type SharedTacticalValidation, type TacticalApplication,
} from './sharedTacticalMemory';

export interface SharedScenario {
  id: string;
  playerFormation: readonly PlacedUnit[];
  aiFormation: readonly PlacedUnit[];
  isOverclock: boolean;
}

export interface SharedTrial {
  scenario: SharedScenario;
  seed: number;
  candidateSide: Team;
  reference: ClassPSOProfile;
}

export interface SharedPromotionThresholds {
  minimumSamples: number;
  fitnessGain: number;
  maxSideFitnessLoss: number;
  maxContextFitnessLoss: number;
}

export const SHARED_PROMOTION_THRESHOLDS: SharedPromotionThresholds = {
  minimumSamples: 8, fitnessGain: 0.02, maxSideFitnessLoss: 0.16, maxContextFitnessLoss: 0.28,
};

export interface SharedPSOOptions extends Omit<SharedScenario, 'id'> {
  seed: number;
  difficulty: Difficulty;
  epoch?: number;
  year?: number;
  application?: TacticalApplication;
  memory?: SharedTacticalMemory;
  history?: readonly YearLog[];
  historicalLearning?: boolean;
  compactSearch?: boolean;
  deterministicSearch?: boolean;
  budgetMs?: number;
  maxBattles?: number;
  deadline?: number;
  persistentBudgetMs?: number;
  promotion?: Partial<SharedPromotionThresholds>;
  shouldCancel?: () => boolean;
  onProgress?: (progress: PSOProgress) => void;
}

type StopReason = 'completed' | 'deadline' | 'evaluation_budget' | 'stagnation' | 'insufficient' | 'disabled' | 'cancelled';

export interface SharedPSODiagnostics {
  application: TacticalApplication;
  termination: StopReason;
  profileSource: 'searched' | 'incumbent' | 'migrated' | 'disabled';
  budgetMs: number | null;
  completedIterations: number;
  advancedSwarmIterations: number;
  evaluatedUpdates: number;
  candidateEvaluations: number;
  distinctProfilesEvaluated: number;
  battles: number;
  initialFitness: number | null;
  bestFitness: number | null;
  meanFitness: number | null;
  diversity: number;
  stagnantIterations: number;
  trainingMs: number;
  validationMs: number;
  matchValidation?: SharedTacticalValidation;
  persistentValidation?: SharedTacticalValidation;
  migrationValidation?: SharedTacticalValidation;
  contextualProfileAccepted?: boolean;
  activeClasses: ReturnType<typeof getDeployedClasses>;
  historyScenarios: number;
  warmAlternatives: number;
  incumbentAge: number;
  trainingSeeds: number[];
  matchSeeds: number[];
  persistentSeeds: number[];
}

export function sharedTrials(scenarios: readonly SharedScenario[], seed: number,
  references: readonly ClassPSOProfile[],
): SharedTrial[] {
  const unique = [...new Map(references.map((profile) => [tacticalProfileIdentity(profile), profile])).values()];
  const seeds = makeSeedList(seed, scenarios.length);
  // Both candidates and incumbents face the same armies, references and random streams.
  return scenarios.flatMap((scenario, index) => unique.flatMap((reference) =>
    (['ai', 'player'] as const).map((candidateSide) => ({ scenario, seed: seeds[index], candidateSide, reference }))));
}

export function evaluateSharedTrial(trial: SharedTrial, candidate: ClassPSOProfile) {
  const { candidateSide, scenario, reference } = trial;
  return scoreBattleForTeam(runBattleSimulation({
    ...scenario, seed: trial.seed,
    playerWeights: candidateSide === 'player' ? candidate : reference,
    aiWeights: candidateSide === 'ai' ? candidate : reference,
    recordSnapshots: false, recordLogs: false, recordTelemetry: false,
  }), candidateSide);
}

export function sharedPromotion(
  incumbent: SharedTacticalScore, challenger: SharedTacticalScore, thresholds = SHARED_PROMOTION_THRESHOLDS,
): SharedTacticalValidation['status'] {
  if (incumbent.samples < thresholds.minimumSamples || challenger.samples !== incumbent.samples ||
    (['player', 'ai'] as const).some((side) => !incumbent.sides[side].samples ||
      incumbent.sides[side].samples !== challenger.sides[side].samples)) return 'insufficient';
  const sideRegression = (['player', 'ai'] as const).some((side) =>
    challenger.sides[side].wins < incumbent.sides[side].wins ||
    incumbent.sides[side].fitness - challenger.sides[side].fitness > thresholds.maxSideFitnessLoss);
  const contextRegression = Object.entries(incumbent.contexts).some(([key, value]) => {
    const candidate = challenger.contexts[key];
    return !candidate || candidate.samples !== value.samples || value.fitness - candidate.fitness > thresholds.maxContextFitnessLoss;
  });
  return challenger.wins >= incumbent.wins && !sideRegression && !contextRegression &&
    challenger.fitness - incumbent.fitness >= thresholds.fitnessGain ? 'accepted' : 'retained';
}

const emptyScore = () => ({ samples: 0, wins: 0, fitness: 0 });
const compare = (a: SharedTacticalScore, b: SharedTacticalScore) => b.wins - a.wins || b.fitness - a.fitness;
const unitCount = (scene: SharedScenario) => scene.playerFormation.length + scene.aiFormation.length;

function contextOf(scene: SharedScenario) {
  const units = [...scene.playerFormation, ...scene.aiFormation];
  const spread = (formation: readonly PlacedUnit[]) => formation.reduce((sum, unit, index) =>
    sum + formation.slice(index + 1).reduce((distances, other) => distances + hexDistance(unit, other), 0), 0) /
    Math.max(1, formation.length * (formation.length - 1) * 4);
  return [
    ...UNIT_CLASS_IDS.map((cls) => units.filter((unit) => unit.classId === cls).length / Math.max(1, units.length)),
    units.reduce((sum, unit) => sum + unit.tier - 1, 0) / Math.max(1, units.length * 2),
    (spread(scene.playerFormation) + spread(scene.aiFormation)) / 2,
  ];
}

function contextDistance(a: readonly number[], b: readonly number[]) {
  return a.reduce((sum, value, index) => sum + Math.abs(value - (b[index] ?? 0)), 0);
}

function historicalScenarios(options: SharedPSOOptions, current: SharedScenario): SharedScenario[] {
  if (options.historicalLearning === false) return [];
  const context = contextOf(current);
  return (options.history ?? []).slice(-24).filter((log) =>
    log.rulesVersion === COMBAT_RULES_VERSION && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version &&
    log.playerFormation.length && log.aiFormation.length)
    .map((log) => ({
      scene: { id: `history-${log.epoch}-${log.year}-${log.seed}`, playerFormation: log.playerFormation,
        aiFormation: log.aiFormation, isOverclock: log.year === 5 },
      difficulty: log.winner === 'player' ? log.playerRemainingHpPct : 0,
    }))
    .sort((a, b) => contextDistance(context, contextOf(a.scene)) - contextDistance(context, contextOf(b.scene)) ||
      b.difficulty - a.difficulty || unitCount(a.scene) - unitCount(b.scene))
    .slice(0, 2).map(({ scene }) => scene);
}

function updateAlternatives(memory: SharedTacticalMemory, alternatives: SharedTacticalAlternative[], epoch: number) {
  const seen = new Set([tacticalProfileIdentity(memory.incumbent)]);
  return [...alternatives, ...memory.alternatives].filter((entry) => {
    const key = tacticalProfileIdentity(entry.profile);
    if (seen.has(key) || epoch - entry.epoch > 8) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_TACTICAL_ALTERNATIVES);
}

export function sharedBudget(difficulty: Difficulty, application: TacticalApplication) {
  const sides = Number(application.applyTo.player) + Number(application.applyTo.ai);
  return sides * (difficulty === 'hard' ? 2000 : difficulty === 'normal' ? 1000 : 750);
}

export function runSharedPSO(options: SharedPSOOptions): PSOResultPayload {
  const started = performance.now();
  const application = options.application ?? SHARED_TACTICAL_APPLICATION;
  const budgetMs = options.budgetMs ?? sharedBudget(options.difficulty, application);
  const deadline = Math.min(options.deadline ?? Infinity, options.deterministicSearch ? Infinity : started + budgetMs);
  const maxBattles = options.maxBattles ?? Infinity;
  const epoch = options.epoch ?? 1;
  const year = Math.min(5, Math.max(1, options.year ?? 1));
  const historicalLearning = options.historicalLearning !== false;
  let memory = recoverSharedTacticalMemory(historicalLearning ? options.memory : undefined);
  const fixed = getDefaultPSOProfile();
  const current: SharedScenario = { ...options, id: 'current' };
  const context = contextOf(current);
  const history = historicalScenarios(options, current);
  const activeClasses = getDeployedClasses([...current.playerFormation, ...current.aiFormation]);
  const synthetic = (index: number) => benchmarkScenario('tactical', year,
    (['infiltration', 'ranged', 'aggressive', 'compact'] as const)[(year + index) % 4], (options.seed >>> 0) % 2);
  const validationScenarios = [current, history[0] ?? synthetic(0)];
  const persistentScenarios = [current, history[1] ?? synthetic(1), synthetic(2), synthetic(3)];
  const trainingSeeds = makeSeedList(options.seed + 4099, 1);
  const matchSeeds = makeSeedList(options.seed + 99991, validationScenarios.length);
  const persistentSeeds = makeSeedList(options.seed + 200003, persistentScenarios.length);
  const diagnostics: SharedPSODiagnostics = {
    application, termination: 'completed', profileSource: 'incumbent', budgetMs: options.deterministicSearch ? null : budgetMs,
    completedIterations: 0, advancedSwarmIterations: 0, evaluatedUpdates: 0, candidateEvaluations: 0, distinctProfilesEvaluated: 0,
    battles: 0, initialFitness: null, bestFitness: null, meanFitness: null, diversity: 0, stagnantIterations: 0,
    trainingMs: 0, validationMs: 0, activeClasses, historyScenarios: history.length, warmAlternatives: 0,
    incumbentAge: memory.validatedEpoch ? Math.max(0, epoch - memory.validatedEpoch) : 0,
    trainingSeeds, matchSeeds, persistentSeeds,
  };
  const cache = new Map<string, ReturnType<typeof evaluateSharedTrial>>();
  const evaluatedProfiles = new Set<string>();
  let cacheHits = 0;
  let profile = memory.incumbent;
  const finish = (): PSOResultPayload => {
    diagnostics.distinctProfilesEvaluated = evaluatedProfiles.size;
    const { playerWeights, aiWeights } = sharedBattleInputs(profile, application);
    const validated = diagnostics.profileSource === 'searched';
    const validation = diagnostics.matchValidation;
    return {
      shared: diagnostics, sharedMemory: memory, sharedProfile: profile, aiWeights, playerWeights,
      aiCampaignWeights: memory.incumbent, playerCampaignWeights: memory.incumbent,
      aiValidated: validated && application.applyTo.ai, playerValidated: validated && application.applyTo.player,
      aiCampaignValidated: diagnostics.persistentValidation?.status === 'accepted',
      playerCampaignValidated: diagnostics.persistentValidation?.status === 'accepted',
      aiDefaultFitness: 0, aiIncumbentFitness: validation?.incumbent?.fitness ?? 0,
      aiTunedFitness: validation?.challenger?.fitness ?? 0, playerDefaultFitness: 0,
      playerIncumbentFitness: validation?.incumbent?.fitness ?? 0, playerTunedFitness: validation?.challenger?.fitness ?? 0,
      cacheHits, cacheMisses: diagnostics.battles, battlesSimulated: diagnostics.battles,
      validationSeeds: validation?.challenger ? matchSeeds.length : 0,
      elapsedMs: performance.now() - started,
      cutoffReason: diagnostics.termination === 'disabled' ? 'none' :
        diagnostics.termination === 'deadline' || diagnostics.termination === 'evaluation_budget' ||
        diagnostics.termination === 'cancelled' ? 'deadline' : 'completed',
    };
  };
  if (!application.enabled || (!application.applyTo.player && !application.applyTo.ai)) {
    diagnostics.termination = 'disabled';
    diagnostics.profileSource = 'disabled';
    return finish();
  }
  if (!activeClasses.length || !current.playerFormation.length || !current.aiFormation.length) {
    diagnostics.termination = 'insufficient';
    return finish();
  }

  const stopAt = (time: number, battles: number): StopReason | undefined =>
    options.shouldCancel?.() ? 'cancelled' : performance.now() >= time ? 'deadline' :
      diagnostics.battles >= battles ? 'evaluation_budget' : undefined;
  const evaluate = (candidate: ClassPSOProfile, trials: SharedTrial[], time: number, battles: number): SharedTacticalScore | null => {
    const score: SharedTacticalScore = { ...emptyScore(), sides: { player: emptyScore(), ai: emptyScore() }, contexts: {} };
    const key = tacticalProfileIdentity(candidate);
    for (const trial of trials) {
      if (options.shouldCancel?.()) {
        diagnostics.termination = 'cancelled';
        return null;
      }
      const trialKey = `${key}/${trial.scenario.id}/${trial.seed}/${trial.candidateSide}/${tacticalProfileIdentity(trial.reference)}`;
      let result = cache.get(trialKey);
      if (!result) {
        const stop = stopAt(time, battles);
        if (stop) {
          diagnostics.termination = stop;
          return null;
        }
        result = evaluateSharedTrial(trial, candidate);
        cache.set(trialKey, result);
        diagnostics.battles++;
      } else cacheHits++;
      const groups = [score, score.sides[trial.candidateSide], score.contexts[trial.scenario.id] ??= emptyScore()];
      for (const group of groups) {
        group.samples++;
        group.wins += Number(result.won);
        group.fitness += result.fitness;
      }
    }
    for (const group of [score, ...Object.values(score.sides), ...Object.values(score.contexts)]) {
      group.fitness /= Math.max(1, group.samples);
    }
    diagnostics.candidateEvaluations++;
    evaluatedProfiles.add(key);
    return score;
  };
  const validate = (incumbent: ClassPSOProfile, challenger: ClassPSOProfile, trials: SharedTrial[],
    time: number, thresholds: SharedPromotionThresholds): SharedTacticalValidation => {
    const start = performance.now();
    const initialBattles = diagnostics.battles;
    const before = evaluate(incumbent, trials, time, maxBattles);
    const after = before && evaluate(challenger, trials, time, maxBattles);
    const milliseconds = performance.now() - start;
    diagnostics.validationMs += milliseconds;
    return { status: before && after ? sharedPromotion(before, after, thresholds) : 'deadline',
      incumbent: before ?? undefined, challenger: after ?? undefined,
      battles: diagnostics.battles - initialBattles, milliseconds };
  };
  const thresholds = { ...SHARED_PROMOTION_THRESHOLDS, ...options.promotion };

  if (memory.migrationCandidates.length) {
    const trials = sharedTrials(persistentScenarios, options.seed + 290011, [fixed]);
    const results = memory.migrationCandidates.map((candidate) => ({
      candidate, validation: validate(memory.incumbent, candidate, trials, deadline, thresholds),
    }));
    const interrupted = results.find(({ validation }) => validation.status === 'deadline');
    if (interrupted) {
      diagnostics.migrationValidation = interrupted.validation;
      return finish();
    }
    const useful = results.filter(({ validation }) => validation.status === 'accepted')
      .sort((a, b) => compare(a.validation.challenger!, b.validation.challenger!));
    const best = useful[0];
    diagnostics.migrationValidation = best?.validation ?? results[0]?.validation;
    memory = { ...memory, migrationCandidates: [] };
    if (best) {
      memory = { ...memory, incumbent: best.candidate, revision: memory.revision + 1, validatedEpoch: epoch, incumbentContext: context,
        validation: best.validation };
      memory.alternatives = updateAlternatives(memory, useful.slice(1).map(({ candidate, validation }) =>
        ({ profile: candidate, epoch, context, validation })), epoch);
      profile = memory.incumbent;
      diagnostics.profileSource = 'migrated';
    }
  }

  const incumbent = memory.incumbent;
  const incumbentKey = tacticalProfileIdentity(incumbent);
  const rng = new SeededRNG(options.seed);
  const base = profileToVector(incumbent, activeClasses);
  const warm = memory.alternatives.filter((entry) => epoch - entry.epoch <= 8 && contextDistance(context, entry.context) < 1.1)
    .sort((a, b) => contextDistance(context, a.context) - contextDistance(context, b.context))[0];
  diagnostics.warmAlternatives = Number(Boolean(warm));
  const uniquePositions = new Set<string>();
  const positions: number[][] = [];
  const add = (position: number[]) => {
    const key = position.map((value) => value.toFixed(3)).join(',');
    if (!uniquePositions.has(key)) positions.push(position);
    uniquePositions.add(key);
  };
  const swarmSize = options.difficulty === 'hard' ? 5 : 4;
  add(base);
  add(profileToVector(fixed, activeClasses));
  if (warm) add(profileToVector(warm.profile, activeClasses));
  add(base.map((value) => clamp01(value + (rng.next() * 2 - 1) * 0.28)));
  add(profileToVector(alternativeProfile(incumbent, activeClasses, options.seed % 3), activeClasses));
  while (positions.length < swarmSize) add(base.map(() => rng.next()));
  const swarm = positions.slice(0, swarmSize).map((pos) => ({
    pos: [...pos], vel: pos.map(() => (rng.next() - 0.5) * 0.28),
    pBestPos: [...pos], pBestFit: -Infinity, pBestWins: -1,
  }));
  const iterations = options.compactSearch ? 3 : options.difficulty === 'hard' ? 7 : 5;
  const shortlist = new Map<string, { profile: ClassPSOProfile; score: SharedTacticalScore }>();
  let training = sharedTrials([current], options.seed + 4099, [incumbent]);
  const match = sharedTrials(validationScenarios, options.seed + 99991, [incumbent, fixed]);
  const matchThresholds = { ...thresholds, minimumSamples: Math.min(thresholds.minimumSamples, match.length), fitnessGain: 0.01 };
  const trainingTime = started + (deadline - started) * 0.70;
  const trainingLimit = Math.max(diagnostics.battles, maxBattles - match.length * 2);
  const trainingStarted = performance.now();
  let globalBest: SharedTacticalScore | undefined;
  for (let iteration = 0; iteration < iterations; iteration++) {
    let evaluated = 0;
    let improved = false;
    let scoreSum = 0;
    for (const particle of swarm) {
      const candidate = vectorToProfile(particle.pos, activeClasses, incumbent);
      const score = evaluate(candidate, training, trainingTime, trainingLimit);
      if (!score) break;
      evaluated++;
      scoreSum += score.fitness;
      if (iteration > 0) diagnostics.evaluatedUpdates++;
      diagnostics.initialFitness ??= score.fitness;
      if (score.wins > particle.pBestWins || score.wins === particle.pBestWins && score.fitness > particle.pBestFit) {
        particle.pBestPos = [...particle.pos];
        particle.pBestWins = score.wins;
        particle.pBestFit = score.fitness;
      }
      if (!globalBest || compare(score, globalBest) < 0) {
        globalBest = score;
        improved = true;
      }
      const key = tacticalProfileIdentity(candidate);
      if (key !== incumbentKey) shortlist.set(key, { profile: candidate, score });
    }
    if (evaluated !== swarm.length) break;
    diagnostics.completedIterations++;
    if (iteration > 0) diagnostics.advancedSwarmIterations++;
    diagnostics.meanFitness = scoreSum / swarm.length;
    diagnostics.bestFitness = globalBest!.fitness;
    diagnostics.stagnantIterations = improved ? 0 : diagnostics.stagnantIterations + 1;
    const center = base.map((_, d) => swarm.reduce((sum, particle) => sum + particle.pos[d], 0) / swarm.length);
    diagnostics.diversity = swarm.reduce((sum, particle) =>
      sum + particle.pos.reduce((total, value, d) => total + Math.abs(value - center[d]), 0) / base.length, 0) / swarm.length;
    options.onProgress?.({
      stage: 'SHARED', iteration: diagnostics.completedIterations, totalIterations: iterations,
      bestFitness: globalBest!.fitness, fitnessHistory: [], battlesSimulated: diagnostics.battles,
      elapsedMs: performance.now() - started, done: false,
    });
    if (diagnostics.stagnantIterations >= 2) {
      diagnostics.termination = 'stagnation';
      break;
    }
    if (iteration === 1 && iterations > 2) {
      const wider = sharedTrials([current, history[0] ?? synthetic(0)], options.seed + 4099, [incumbent]);
      const cost = swarm.length * wider.length;
      const msPerBattle = (performance.now() - trainingStarted) / Math.max(1, diagnostics.battles);
      if (diagnostics.battles + cost * 2 <= trainingLimit && performance.now() + msPerBattle * cost * 2 < trainingTime) {
        const rescored = swarm.map((particle) => {
          const candidate = vectorToProfile(particle.pBestPos, activeClasses, incumbent);
          return { candidate, score: evaluate(candidate, wider, trainingTime, trainingLimit) };
        });
        if (rescored.every(({ score }) => score)) {
          training = wider;
          diagnostics.trainingSeeds = [...new Set(wider.map(({ seed }) => seed))];
          shortlist.clear();
          globalBest = undefined;
          diagnostics.stagnantIterations = 0;
          for (let i = 0; i < swarm.length; i++) {
            const { candidate, score } = rescored[i];
            swarm[i].pBestFit = score!.fitness;
            swarm[i].pBestWins = score!.wins;
            if (!globalBest || compare(score!, globalBest) < 0) globalBest = score!;
            const key = tacticalProfileIdentity(candidate);
            if (key !== incumbentKey) shortlist.set(key, { profile: candidate, score: score! });
          }
        } else break;
      }
    }
    if (iteration + 1 < iterations) advanceRingSwarm(swarm, 0.86 - 0.42 * iteration / (iterations - 1), rng);
  }
  diagnostics.trainingMs = performance.now() - trainingStarted;
  if (diagnostics.advancedSwarmIterations && diagnostics.termination !== 'cancelled') {
    const candidates = [...shortlist.values()].sort((a, b) => compare(a.score, b.score)).slice(0, 2);
    for (const challenger of candidates) {
      const validation = validate(incumbent, challenger.profile, match, deadline, matchThresholds);
      diagnostics.matchValidation = validation;
      if (validation.status === 'accepted') {
        profile = challenger.profile;
        diagnostics.profileSource = 'searched';
        break;
      }
      if (validation.status === 'deadline') break;
    }
  }
  const periodic = memory.validatedEpoch > 0 && epoch - (memory.reviewedEpoch ?? memory.validatedEpoch) >= 2;
  const maintenance = diagnostics.profileSource === 'searched' ? profile : periodic
    ? vectorToProfile(profileToVector(fixed, activeClasses), activeClasses, incumbent) : null;
  if (maintenance && tacticalProfileIdentity(maintenance) !== incumbentKey && historicalLearning &&
      diagnostics.termination !== 'cancelled' && (options.persistentBudgetMs ?? 0) > 0) {
    const trials = sharedTrials(persistentScenarios, options.seed + 200003, [incumbent, fixed]);
    const maintenanceDeadline = Math.min(options.deadline ?? Infinity,
      options.deterministicSearch ? Infinity : performance.now() + (options.persistentBudgetMs ?? 0));
    const validation = validate(incumbent, maintenance, trials, maintenanceDeadline, thresholds);
    diagnostics.persistentValidation = validation;
    if (periodic && validation.status !== 'deadline') memory = { ...memory, reviewedEpoch: epoch };
    if (validation.status === 'accepted') {
      const prior = memory;
      memory = { ...prior, incumbent: maintenance, revision: prior.revision + 1, validatedEpoch: epoch, reviewedEpoch: epoch,
        incumbentContext: context, validation };
      memory.alternatives = updateAlternatives(memory, prior.validation?.status === 'accepted' ? [{
        profile: incumbent, context: prior.incumbentContext ?? context, epoch: prior.validatedEpoch, validation: prior.validation,
      }] : [], epoch);
    }
  }
  const local = diagnostics.matchValidation;
  if (historicalLearning && diagnostics.profileSource === 'searched' && diagnostics.persistentValidation?.status !== 'accepted' &&
    local?.incumbent && local.challenger && sharedPromotion(local.incumbent, local.challenger, thresholds) === 'accepted') {
    diagnostics.contextualProfileAccepted = true;
    memory = { ...memory, alternatives: updateAlternatives(memory, [{ profile, epoch, context, validation: local }], epoch) };
  }
  options.onProgress?.({
    stage: 'SHARED', iteration: diagnostics.completedIterations, totalIterations: iterations,
    bestFitness: diagnostics.bestFitness ?? 0, fitnessHistory: [], battlesSimulated: diagnostics.battles,
    elapsedMs: performance.now() - started, done: true,
  });
  return finish();
}
