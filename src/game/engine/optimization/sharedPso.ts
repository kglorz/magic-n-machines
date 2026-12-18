import { COMBAT_RULES_VERSION, CLASS_DEFS, getDefaultPSOProfile, getUnitStatsForTier, UNIT_CLASS_IDS } from '../classes';
import { scoreBattleForTeam } from '../fitness';
import { BATTLEFIELD_CONFIG, deploymentDepth, deploymentHex, hexDistance } from '../hex';
import { advanceRingSwarm } from './particleSwarm';
import { SeededRNG, makeSeedList } from '../rng';
import { runBattleSimulation } from '../simulator';
import type { ClassPSOProfile, Difficulty, PlacedUnit, PSOProgress, PSOResultPayload, Team, UnitClassId, YearLog } from '../types';
import { benchmarkScenario } from './benchmarkScenarios';
import { alternativeProfile, clamp01, getDeployedClasses, profileToVector, vectorToProfile, searchCoordinates } from './tacticalProfile';
import {
  MAX_TACTICAL_ALTERNATIVES, SHARED_TACTICAL_APPLICATION, recoverSharedTacticalMemory,
  tacticalProfileIdentity, type SharedTacticalAlternative, type SharedTacticalMemory,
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

export interface PSOResearchIterationTrace {
  parameterKeys: string[];
  iteration: number;
  swarmSize: number;
  inertiaWeight: number;
  cognitiveCoeff: number;
  socialCoeff: number;
  globalBestFitness: number;
  meanSwarmFitness: number;
  swarmDiversity: number;
  activeClasses: UnitClassId[];
  bestProfile: ClassPSOProfile;
  previousProfile: ClassPSOProfile;
  particles: Array<{
    index: number;
    position: number[];
    velocity: number[];
    pBestPosition: number[];
    pBestFitness: number;
    pBestWins: number;
    currentFitness: number;
  }>;
  executionMs: number;
  battlesSimulated: number;
}

export interface SharedPSOOptions extends Omit<SharedScenario, 'id'> {
  referenceController?: 'advanced' | 'basic';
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
  researchOverrides?: {
    stage?: import('../combat/state').TacticalStage;
    proposal?: 'random' | 'local';
    reduced?: boolean;
    classBlock?: boolean;
    explore?: boolean;
    swarmSize?: number;
    iterations?: number;
    inertiaStart?: number;
    inertiaEnd?: number;
    cognitiveCoeff?: number;
    socialCoeff?: number;
  };
  panel?: {
    match:SharedScenario[];persistent:SharedScenario[];context:SharedScenario[];
    seed:(stage:string)=>number;
    dispatch:(input:Parameters<typeof runBattleSimulation>[0],phase:string,trial:SharedTrial)=>ReturnType<typeof runBattleSimulation>;
  };
  researchTrace?: {
    onIteration?: (trace: PSOResearchIterationTrace) => void;
  };
}

type StopReason = 'completed' | 'deadline' | 'evaluation_budget' | 'stagnation' | 'insufficient' | 'disabled' | 'cancelled';

interface PromotionAttempt {
  stage: 'match' | 'persistent' | 'migration' | 'context';
  status: SharedTacticalValidation['status'];
  reason: string;
  battles: number;
  extended: boolean;
  samples?: number;
  gain?: number;
}

export interface SharedPSODiagnostics {
  parameterKeys?: string[];
  stageMs?: Record<string, number>;
  recoveryImproved?: boolean;
  promotionAttempts: PromotionAttempt[];
  application: TacticalApplication;
  termination: StopReason;
  profileSource: 'searched' | 'incumbent' | 'migrated' | 'disabled';
  budgetMs: number | null;
  initialEvaluations: number;
  recoveries: number;
  recoveryEvaluations: number;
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

export function evaluateSharedTrial(trial: SharedTrial, candidate: ClassPSOProfile, dispatch=runBattleSimulation) {
  const { candidateSide, scenario, reference } = trial;
  return scoreBattleForTeam(dispatch({
    ...scenario, seed: trial.seed,
    playerWeights: candidateSide === 'player' ? candidate : reference,
    aiWeights: candidateSide === 'ai' ? candidate : reference,
    recordSnapshots: false, recordLogs: false, recordTelemetry: false,
  }), candidateSide);
}

export function sharedPromotion(
  incumbent: SharedTacticalScore, challenger: SharedTacticalScore, thresholds = SHARED_PROMOTION_THRESHOLDS,
): SharedTacticalValidation['status'] {
  return verdict(incumbent, challenger, thresholds).status;
}

function verdict(incumbent: SharedTacticalScore, challenger: SharedTacticalScore,
  thresholds: SharedPromotionThresholds): Pick<PromotionAttempt, 'status' | 'reason'> {
  const retain = (reason: string) => ({ status: 'retained' as const, reason });
  const sides = ['player', 'ai'] as const;
  if (incumbent.samples < thresholds.minimumSamples || challenger.samples !== incumbent.samples ||
    sides.some(side => !incumbent.sides[side].samples || incumbent.sides[side].samples !== challenger.sides[side].samples)) {
    return { status: 'insufficient', reason: 'samples' };
  }
  for (const side of sides) {
    if (challenger.sides[side].wins < incumbent.sides[side].wins) return retain('side_wins');
    if (incumbent.sides[side].fitness - challenger.sides[side].fitness > thresholds.maxSideFitnessLoss) return retain('side_fitness');
  }
  for (const [key, value] of Object.entries(incumbent.contexts)) {
    const candidate = challenger.contexts[key];
    if (!candidate || candidate.samples !== value.samples ||
      value.fitness - candidate.fitness > thresholds.maxContextFitnessLoss) return retain('context_fitness');
  }
  if (challenger.wins < incumbent.wins) return retain('wins');
  if (challenger.fitness - incumbent.fitness < thresholds.fitnessGain) return retain('gain');
  return { status: 'accepted', reason: 'accepted' };
}

export function mirroredScenario(scene: SharedScenario): SharedScenario {
  const swap = (from: Team, to: Team, units: readonly PlacedUnit[]) =>
    units.map(u => ({ ...u, ...deploymentHex(to, deploymentDepth(from, u), u.r) }));
  return { id: 'mirrored', isOverclock: scene.isOverclock,
    playerFormation: swap('ai', 'player', scene.aiFormation), aiFormation: swap('player', 'ai', scene.playerFormation) };
}

const emptyScore = () => ({ samples: 0, wins: 0, fitness: 0 });

const unitCount = (scene: SharedScenario) => scene.playerFormation.length + scene.aiFormation.length;

function legacyContext(scene: SharedScenario) {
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

const armyFeatures = 20;

export function contextOf(scene: SharedScenario) {
  return (['player', 'ai'] as const).flatMap(side => {
    const own = side === 'player' ? scene.playerFormation : scene.aiFormation;
    const enemy = side === 'player' ? scene.aiFormation : scene.playerFormation;
    const count = Math.max(1, own.length);
    const armor = enemy.reduce((sum, u) => sum + getUnitStatsForTier(u.classId, u.tier).def, 0) / Math.max(1, enemy.length);
    const values = Array<number>(armyFeatures).fill(0);
    for (const unit of own) {
      const stats = getUnitStatsForTier(unit.classId, unit.tier);
      values[UNIT_CLASS_IDS.indexOf(unit.classId)]++;
      values[5] += deploymentDepth(side, unit) / 2;
      for (const other of own) values[6] += Math.abs(unit.r - other.r) / (6 * Math.max(1, count - 1));
      values[7] += stats.moveSpeed / 2;
      values[8] += stats.hp / 300;
      values[9] += stats.range / 4;
      values[10] += Math.max(1, stats.atk - armor) * stats.atkSpeed / 30;
      const reach = Math.min(10, ...enemy.map(other =>
        Math.max(0, hexDistance(unit, other) - CLASS_DEFS[other.classId].range)));
      const screen = own.some(other => other.classId === 'knight' &&
        deploymentDepth(side, other) < deploymentDepth(side, unit) && hexDistance(unit, other) <= 3);
      values[12] += Number(unit.tier === 2);
      values[13] += Number(unit.tier === 3);
      values[14] += stats.range === 1 ? stats.hp / 300 : 0;
      values[15] += Number(stats.range > 1 && !screen) / (1 + reach);
      values[16] += stats.atkSpeed / Math.max(1, stats.energyCost);
      values[17] += Number(screen);
      values[18] += reach / 10;
      values[19] += own.filter(other => other !== unit && hexDistance(unit, other) === 1).length / 6;
    }
    return values.map((value, i) => i === 11 ? own.length / 7 : value / count);
  });
}

export function contextDistance(a: readonly number[], b: readonly number[]) {
  // Prior per-army descriptors are the first twelve entries of each half.
  if (a.length === 40 && b.length === 24) return contextDistance([...a.slice(0,12), ...a.slice(20,32)], b);
  if (a.length === 24 && b.length === 40) return contextDistance(b, a);
  if (a.length !== b.length) return Infinity;
  if (a.length === 7) return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);
  const half = a.length / 2;
  const distance = (offset: number) => a.reduce((sum, v, i) =>
    sum + (i % half < 5 ? 0.5 : i % half < 12 ? 0.25 : 0.125) * Math.abs(v - b[(i + offset) % b.length]), 0);
  return Math.min(distance(0), distance(half));
}

function historicalScenarios(options: SharedPSOOptions, context: number[]): SharedScenario[] {
  if (options.historicalLearning === false) return [];
  return (options.history ?? []).slice(-24).filter((log) =>
    log.rulesVersion === COMBAT_RULES_VERSION && log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version &&
    log.playerFormation.length && log.aiFormation.length)
    .map(log => {
      const scene = { id: `history-${log.epoch}-${log.year}-${log.seed}`, playerFormation: log.playerFormation,
        aiFormation: log.aiFormation, isOverclock: log.year === 5 };
      return { scene, distance: contextDistance(context, contextOf(scene)) };
    })
    .sort((a, b) => a.distance - b.distance || unitCount(a.scene) - unitCount(b.scene))
    .slice(0, 2).map(({ scene }) => scene);
}

function evidence(entry: SharedTacticalAlternative) {
  const { incumbent, challenger } = entry.validation;
  const samples = challenger?.samples ?? 0;
  const gain = samples && incumbent && challenger ? challenger.fitness - incumbent.fitness +
    (challenger.wins - incumbent.wins) / samples : 0;
  return gain * samples / (samples + 8) + 0.02 * Math.max(0, Math.min(5, entry.uses ?? 0));
}

export function updateAlternatives(memory: SharedTacticalMemory, alternatives: SharedTacticalAlternative[], context: number[]) {
  const seen = new Set([tacticalProfileIdentity(memory.incumbent)]);
  const candidates = [...alternatives, ...memory.alternatives];
  const kept: SharedTacticalAlternative[] = [];
  const rank = (entry: SharedTacticalAlternative) => {
    const novelty = Math.min(1, ...kept.map(other => contextDistance(entry.context, other.context)));
    return evidence(entry) + 0.1 * novelty + 0.1 / (1 + contextDistance(context, entry.context));
  };
  while (candidates.length && kept.length < MAX_TACTICAL_ALTERNATIVES) {
    const best = candidates.reduce((a, b) => rank(b) > rank(a) ? b : a);
    candidates.splice(candidates.indexOf(best), 1);
    const key = tacticalProfileIdentity(best.profile);
    if (!seen.has(key)) kept.push(best);
    seen.add(key);
  }
  return kept;
}

export function sharedBudget(difficulty: Difficulty, application: TacticalApplication) {
  const sides = Number(application.applyTo.player) + Number(application.applyTo.ai);
  return sides * (difficulty === 'hard' ? 2000 : difficulty === 'normal' ? 1000 : 750);
}

export function runSharedPSO(options: SharedPSOOptions): PSOResultPayload {
  const panel=options.panel;
  const compare = (a: SharedTacticalScore, b: SharedTacticalScore) => b.wins - a.wins || b.fitness - a.fitness;
  let phase='training';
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
  const current: SharedScenario = {playerFormation:options.playerFormation,aiFormation:options.aiFormation,isOverclock:options.isOverclock, id: 'current' };
  const context = contextOf(current);
  const history = panel?[]:historicalScenarios(options, context);
  const activeClasses = getDeployedClasses([...current.playerFormation, ...current.aiFormation]);
  const synthetic = (index: number) => benchmarkScenario('tactical', year,
    (['infiltration', 'ranged', 'aggressive', 'compact'] as const)[(year + index) % 4], (options.seed >>> 0) % 2);
  const validationScenarios = panel?.match??[current, history[0] ?? synthetic(0)];
  const persistentScenarios = panel?.persistent??[current, history[1] ?? synthetic(1), synthetic(2), synthetic(3)];
  const trainingSeeds = makeSeedList((panel?.seed('training')??options.seed + 4099), 1);
  const matchSeeds = makeSeedList((panel?.seed('match')??options.seed + 99991), validationScenarios.length);
  const persistentSeeds = makeSeedList((panel?.seed('persistent')??options.seed + 200003), persistentScenarios.length);
  const diagnostics: SharedPSODiagnostics = {
    application, termination: 'completed', profileSource: 'incumbent', budgetMs: options.deterministicSearch ? null : budgetMs,
    promotionAttempts: [], initialEvaluations: 0, recoveries: 0, recoveryEvaluations: 0,
    completedIterations: 0, advancedSwarmIterations: 0, evaluatedUpdates: 0, candidateEvaluations: 0, distinctProfilesEvaluated: 0,
    battles: 0, initialFitness: null, bestFitness: null, meanFitness: null, diversity: 0, stagnantIterations: 0,
    trainingMs: 0, validationMs: 0, activeClasses, historyScenarios: history.length, warmAlternatives: 0,
    incumbentAge: memory.validatedEpoch ? Math.max(0, epoch - memory.validatedEpoch) : 0,
    trainingSeeds, matchSeeds, persistentSeeds,
  };
  const cache = new Map<string, ReturnType<typeof evaluateSharedTrial>>();
  const times = diagnostics.stageMs = {} as Record<string, number>;
  const record = (name: string, start: number) => {
    times[name] = (times[name] ?? 0) + performance.now() - start;
  };
  const evaluatedProfiles = new Set<string>();
  let cacheHits = 0;
  let profile = memory.incumbent;
  const finish = (): PSOResultPayload => {
    if (diagnostics.termination === 'cancelled') {
      memory = recoverSharedTacticalMemory(historicalLearning ? options.memory : undefined);
      profile = memory.incumbent;
      diagnostics.profileSource = 'incumbent';
    }
    diagnostics.distinctProfilesEvaluated = evaluatedProfiles.size;
    return {
      shared: diagnostics, sharedMemory: memory, sharedProfile: profile,
      cacheHits, cacheMisses: diagnostics.battles, battlesSimulated: diagnostics.battles,
      elapsedMs: performance.now() - started,
      cutoffReason: diagnostics.termination === 'deadline' || diagnostics.termination === 'evaluation_budget' ||
        diagnostics.termination === 'cancelled' ? 'deadline' : diagnostics.advancedSwarmIterations ? 'completed' : 'none',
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
        result = evaluateSharedTrial(trial, candidate, input => {
          const reference = options.referenceController ?? 'advanced';
          const request = { ...input, tacticalStage: options.researchOverrides?.stage, controllers: {
            ai: trial.candidateSide === 'ai' ? 'advanced' as const : reference,
            player: trial.candidateSide === 'player' ? 'advanced' as const : reference,
          } };
          return panel ? panel.dispatch(request, phase, trial) : runBattleSimulation(request);
        });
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
  const validate = (stage: PromotionAttempt['stage'], incumbent: ClassPSOProfile, challenger: ClassPSOProfile,
    trials: SharedTrial[], time: number, thresholds: SharedPromotionThresholds, extra: SharedTrial[] = []): SharedTacticalValidation => {
    const start = performance.now();
    const initialBattles = diagnostics.battles;
    phase=stage;
    let before = evaluate(incumbent, trials, time, maxBattles);
    let after = before && evaluate(challenger, trials, time, maxBattles);
    const average = (performance.now() - start) / Math.max(1, diagnostics.battles - initialBattles);
    let extended = false;
    if (extra.length && before && after && before.wins === after.wins && after.fitness > before.fitness &&
      diagnostics.battles + 2 * extra.length <= maxBattles && performance.now() + average * 2 * extra.length < time) {
      extended = true;
      if (!matchSeeds.includes(extra[0].seed)) matchSeeds.push(extra[0].seed);
      const combined = [...trials, ...extra];
      before = evaluate(incumbent, combined, time, maxBattles);
      after = before && evaluate(challenger, combined, time, maxBattles);
    }
    const milliseconds = performance.now() - start;
    const battles = diagnostics.battles - initialBattles;
    diagnostics.validationMs += milliseconds;
    record(stage, start);
    const decision = before && after ? verdict(before, after, thresholds) :
      { status: 'deadline' as const, reason: diagnostics.termination };
    diagnostics.promotionAttempts.push({ stage, ...decision, extended, battles,
      ...(before && after ? { samples: before.samples, gain: after.fitness - before.fitness } : {}) });
    phase="training";
    return { status: decision.status, incumbent: before ?? undefined, challenger: after ?? undefined, battles, milliseconds };
  };
  const thresholds = { ...SHARED_PROMOTION_THRESHOLDS, ...options.promotion };

  if (memory.migrationCandidates.length) {
    const trials = sharedTrials(persistentScenarios, options.seed + 290011, [fixed]);
    const results = memory.migrationCandidates
      .map(saved => vectorToProfile(profileToVector(saved, activeClasses), activeClasses, memory.incumbent))
      .map((candidate) => ({
      candidate, validation: validate('migration', memory.incumbent, candidate, trials, deadline, thresholds),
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
        ({ profile: candidate, epoch, context, validation })), context);
      profile = memory.incumbent;
      diagnostics.profileSource = 'migrated';
    }
  }

  const incumbent = memory.incumbent;
  const incumbentKey = tacticalProfileIdentity(incumbent);
  const rng = new SeededRNG(options.seed);
  const { dimensions, encode, decode: expand } = searchCoordinates(activeClasses, incumbent,
    [current.playerFormation, current.aiFormation], options.researchOverrides?.reduced ?? false);
  diagnostics.parameterKeys = dimensions.map(({ cls, key }) => cls + '.' + key);
  const base = encode(incumbent);
  const distance = (entry: SharedTacticalAlternative) =>
    contextDistance(entry.context.length === 7 ? legacyContext(current) : context, entry.context);
  const warm = memory.alternatives.filter(entry => distance(entry) < 1.1 &&
    encode(entry.profile).some((value, i) => value !== base[i]))
    .sort((a, b) => (evidence(b) - distance(b)) - (evidence(a) - distance(a)))[0];
  const uniquePositions = new Set<string>();
  const positions: number[][] = [];
  const add = (position: number[]) => {
    const key = position.map((value) => value.toFixed(3)).join(',');
    if (!uniquePositions.has(key)) positions.push(position);
    uniquePositions.add(key);
  };
  // Basic controllers ignore the reference weights. Counting both profiles would
  // duplicate a paired observation once a non-default incumbent is inherited.
  const trainingReference = panel || options.referenceController === 'basic' ? fixed : incumbent;
  const references = trainingReference === fixed ? [fixed] : [incumbent, fixed];
  let training = sharedTrials([current], panel?.seed('training') ?? options.seed + 4099, [trainingReference]);
  const match = sharedTrials(validationScenarios, panel?.seed('match') ?? options.seed + 99991, references);
  const persistentCost = 4 * match.length;
  const reserveReview = historicalLearning && (options.persistentBudgetMs ?? 0) > 0 &&
    maxBattles - diagnostics.battles >= persistentCost + 2 * match.length + 4 * training.length;
  // Two challengers share the incumbent panel and its optional mirrored extension.
  const reserveMatch = reserveReview ? Math.min(maxBattles - diagnostics.battles - persistentCost - 4 * training.length,
    3 * (match.length + match.length / 2)) : 2 * match.length;
  const trainingLimit = panel?maxBattles-32:Math.max(diagnostics.battles, maxBattles - reserveMatch - (reserveReview ? persistentCost : 0));
  const beforeTraining = diagnostics.battles;
  const swarmSize = options.researchOverrides?.swarmSize != null
    ? Math.max(2, Math.min(options.researchOverrides.swarmSize, Math.max(2, Math.floor((trainingLimit - beforeTraining) / (2 * training.length)))))
    : Math.max(2, Math.min(options.difficulty === 'hard' ? 5 : 4, Math.floor((trainingLimit - beforeTraining) / (2 * training.length))));
  add(base);
  if (warm) add(encode(warm.profile));
  add(encode(fixed));
  add(base.map((value) => clamp01(value + (rng.next() * 2 - 1) * 0.28)));
  if (options.researchOverrides?.explore) {
    // Antithetic sample spans both sides of the local perturbation.
    add(positions.at(-1)!.map(value => 1 - value));
  }
  add(encode(alternativeProfile(incumbent, activeClasses, options.seed % 3)));
  while (positions.length < swarmSize) add(base.map(() => rng.next()));
  const swarm = positions.slice(0, swarmSize).map((pos) => ({
    pos: [...pos], vel: pos.map(() => (rng.next() - 0.5) * 0.28),
    pBestPos: [...pos], pBestFit: -Infinity, pBestWins: -1,
  }));
  const proposal = options.researchOverrides?.proposal;
  const proposals = new SeededRNG(options.seed);
  const draw = (particle: typeof swarm[number]) => {
    particle.pos = base.map(value => proposal === 'local' ? clamp01(value + (proposals.next() - 0.5) * 0.4) : proposals.next());
  };
  if (proposal) swarm.slice(1).forEach(draw);
  const iterations = options.researchOverrides?.iterations != null
    ? Math.max(1, Math.floor(options.researchOverrides.iterations))
    : (options.compactSearch ? 3 : options.difficulty === 'hard' ? 7 : 5);
  const inertiaStart = options.researchOverrides?.inertiaStart ?? 0.86;
  const inertiaEnd = options.researchOverrides?.inertiaEnd ?? 0.44;
  const cognitiveCoeff = options.researchOverrides?.cognitiveCoeff ?? 1.5;
  const socialCoeff = options.researchOverrides?.socialCoeff ?? 1.5;
  const decode = (position: number[]) => {
    const profile = expand(position);
    const limit = 0.6;
    const competing = new Set<PlacedUnit['classId']>();
    const key = (cls: PlacedUnit['classId']) => cls === 'knight' ? 'w_allyProtection' : 'w_assistance';
    for (const army of [current.playerFormation, current.aiFormation]) {
      for (const ally of army) {
        if (CLASS_DEFS[ally.classId].range === 1) continue;
        const eager = army.filter(u => u !== ally && (profile[u.classId][key(u.classId)] ?? 0.5) > limit);
        if (eager.length >= 2) for (const u of eager) competing.add(u.classId);
      }
    }
    for (const cls of competing) {
      const field = key(cls);
      profile[cls][field] = Math.min(profile[cls][field]!, Math.max(limit, incumbent[cls][field] ?? 0.5));
    }
    return profile;
  };
  const shortlist = new Map<string, { profile: ClassPSOProfile; score: SharedTacticalScore }>();
  const matchThresholds = { ...thresholds, minimumSamples: Math.min(thresholds.minimumSamples, match.length), fitnessGain: 0.01 };
  const trainingTime = started + (deadline - started) * 0.70;
  const trainingStarted = performance.now();
  const fits = (cost: number) => {
    const average = (performance.now() - trainingStarted) / Math.max(1, diagnostics.battles - beforeTraining);
    return diagnostics.battles + cost <= trainingLimit && performance.now() + average * cost < trainingTime;
  };
  let globalBest: SharedTacticalScore | undefined;
  let globalBestProfile: ClassPSOProfile = incumbent;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const iterStarted = performance.now();
    const iterBattlesBefore = diagnostics.battles;
    let evaluated = 0;
    let improved = false;
    let scoreSum = 0;
    const currentFitnesses = new Array<number>(swarm.length).fill(0);
    const priorUpdates = diagnostics.evaluatedUpdates;
    for (let i = 0; i < swarm.length; ++i) {
      if (!iteration && i === 2) {
        while (swarm.length > 2 && !fits((2 * swarm.length - i) * training.length)) swarm.pop();
        if (i === swarm.length) break;
      }
      const particle = swarm[i];
      const before = diagnostics.battles;
      const candidate = decode(particle.pos);
      const evaluationStart = performance.now();
      const recovering = iteration > 0 && particle.pBestWins < 0;
      const score = evaluate(candidate, training, trainingTime, trainingLimit);
      record(!iteration ? 'initial' : recovering ? 'recovery' : 'update', evaluationStart);
      if (!score) break;
      if (recovering) diagnostics.recoveryImproved = !globalBest || compare(score, globalBest) < 0;
      if (!iteration && i === 1 && warm && tacticalProfileIdentity(candidate) !== incumbentKey &&
          encode(warm.profile).every((value, d) => particle.pos[d] === value)) {
        diagnostics.warmAlternatives = 1;
        memory = { ...memory, alternatives: memory.alternatives.map(entry =>
          entry === warm ? { ...entry, uses: (entry.uses ?? 0) + 1 } : entry) };
      }
      evaluated++;
      currentFitnesses[i] = score.fitness;
      scoreSum += score.fitness;
      if (!iteration) diagnostics.initialEvaluations++;
      else if (particle.pBestWins < 0) diagnostics.recoveryEvaluations++;
      else if (diagnostics.battles > before) diagnostics.evaluatedUpdates++;
      diagnostics.initialFitness ??= score.fitness;
      if (score.wins > particle.pBestWins || score.wins === particle.pBestWins && score.fitness > particle.pBestFit) {
        particle.pBestPos = [...particle.pos];
        particle.pBestWins = score.wins;
        particle.pBestFit = score.fitness;
      }
      if (!globalBest || compare(score, globalBest) < 0) {
        globalBest = score;
        globalBestProfile = candidate;
        improved = true;
      }
      const key = tacticalProfileIdentity(candidate);
      if (key !== incumbentKey) shortlist.set(key, { profile: candidate, score });
    }
    if (evaluated !== swarm.length) break;
    if (iteration > 0 && diagnostics.evaluatedUpdates > priorUpdates) diagnostics.advancedSwarmIterations++;
    diagnostics.completedIterations = diagnostics.advancedSwarmIterations;
    diagnostics.meanFitness = scoreSum / swarm.length;
    diagnostics.bestFitness = globalBest!.fitness;
    diagnostics.stagnantIterations = improved ? 0 : diagnostics.stagnantIterations + 1;
    const center = base.map((_, d) => swarm.reduce((sum, particle) => sum + particle.pos[d], 0) / swarm.length);
    diagnostics.diversity = swarm.reduce((sum, particle) =>
      sum + particle.pos.reduce((total, value, d) => total + Math.abs(value - center[d]), 0) / base.length, 0) / swarm.length;
    const inertiaWeight = inertiaStart - (inertiaStart - inertiaEnd) * iteration / Math.max(1, iterations - 1);
    options.researchTrace?.onIteration?.({
      parameterKeys: diagnostics.parameterKeys,
      iteration,
      swarmSize: swarm.length,
      inertiaWeight,
      cognitiveCoeff,
      socialCoeff,
      globalBestFitness: globalBest!.fitness,
      meanSwarmFitness: diagnostics.meanFitness,
      swarmDiversity: diagnostics.diversity,
      activeClasses: [...activeClasses],
      bestProfile: globalBestProfile,
      previousProfile: incumbent,
      particles: swarm.slice(0, evaluated).map((p, idx) => ({
        index: idx,
        position: [...p.pos],
        velocity: [...p.vel],
        pBestPosition: [...p.pBestPos],
        pBestFitness: p.pBestFit,
        pBestWins: p.pBestWins,
        currentFitness: currentFitnesses[idx] ?? 0,
      })),
      executionMs: performance.now() - iterStarted,
      battlesSimulated: diagnostics.battles - iterBattlesBefore,
    });
    if (iteration > 0) options.onProgress?.({
      iteration: diagnostics.completedIterations, totalIterations: iterations - 1,
      bestFitness: globalBest!.fitness, fitnessHistory: [], battlesSimulated: diagnostics.battles,
      elapsedMs: performance.now() - started, done: false,
    });
    const stalled = !proposal && diagnostics.stagnantIterations >= 2;
    const recover = stalled && !diagnostics.recoveries && iteration + 1 < iterations && fits(swarm.length * training.length);
    if (stalled && !recover && iteration + 1 < iterations) {
      diagnostics.termination = 'stagnation';
      break;
    }
    if (!panel && iteration === 1 && iterations > 2) {
      const wider = sharedTrials([current, history[0] ?? synthetic(0)], options.seed + 4099, [trainingReference]);
      const cost = swarm.length * wider.length;
      if (fits(cost * 2)) {
        const wideningStart = performance.now();
        const rescored = swarm.map((particle) => {
          const candidate = decode(particle.pBestPos);
          return { candidate, score: evaluate(candidate, wider, trainingTime, trainingLimit) };
        });
        record('widening', wideningStart);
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
            if (!globalBest || compare(score!, globalBest) < 0) {
              globalBest = score!;
              globalBestProfile = candidate;
            }
            const key = tacticalProfileIdentity(candidate);
            if (key !== incumbentKey) shortlist.set(key, { profile: candidate, score: score! });
          }
        } else break;
      }
    }
    if (iteration + 1 < iterations) {
      if (proposal) swarm.forEach(draw);
      else {
        advanceRingSwarm(swarm, inertiaWeight, rng, cognitiveCoeff, socialCoeff);
        if (options.researchOverrides?.classBlock && iteration > 0) {
          const start = performance.now();
          const leader = encode(globalBestProfile);
          swarm.forEach((particle, i) => {
            const selected = activeClasses[(i + iteration) % activeClasses.length];
            dimensions.forEach(({ cls }, d) => {
              if (cls === selected) return;
              particle.pos[d] = leader[d];
              particle.vel[d] = 0;
            });
          });
          record('blockProjection', start);
        }
      }
    }
    if (recover) {
      const ranked = [...swarm].sort((a, b) => b.pBestWins - a.pBestWins || b.pBestFit - a.pBestFit);
      const weak = ranked[ranked.length - 1];
      weak.pos = ranked[0].pBestPos.map(value => clamp01(value + 0.5 * (2 * rng.next() - 1)));
      weak.vel.fill(0);
      weak.pBestPos = [...weak.pos];
      weak.pBestWins = -1;
      weak.pBestFit = -Infinity;
      diagnostics.recoveries++;
      diagnostics.stagnantIterations = 0;
    }
  }
  diagnostics.trainingMs = performance.now() - trainingStarted;
  if (diagnostics.advancedSwarmIterations && diagnostics.termination !== 'cancelled') {
    const extra = panel?[]:sharedTrials([mirroredScenario(current)], options.seed + 180001, references);
    const candidates = [...shortlist.values()].sort((a, b) => compare(a.score, b.score)).slice(0, panel?1:2);
    for (const challenger of candidates) {
      if (diagnostics.matchValidation && diagnostics.battles + match.length > maxBattles) {
        diagnostics.termination = 'evaluation_budget';
        break;
      }
      const validation = validate('match', incumbent, challenger.profile, match, deadline, matchThresholds, extra);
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
    ? expand(encode(fixed)) : null;
  let local: SharedTacticalValidation | undefined;
  if (maintenance && tacticalProfileIdentity(maintenance) !== incumbentKey && historicalLearning &&
      diagnostics.termination !== 'cancelled' && (options.persistentBudgetMs ?? 0) > 0) {
    const trials = sharedTrials(persistentScenarios, (panel?.seed('persistent')??options.seed + 200003), references);
    const maintenanceDeadline = Math.min(options.deadline ?? Infinity,
      options.deterministicSearch ? Infinity : performance.now() + (options.persistentBudgetMs ?? 0));
    const validation = validate('persistent', incumbent, maintenance, trials, maintenanceDeadline, thresholds);
    diagnostics.persistentValidation = validation;
    if (periodic && validation.status !== 'deadline') memory = { ...memory, reviewedEpoch: epoch };
    if (validation.status === 'accepted') {
      const prior = memory;
      memory = { ...prior, incumbent: maintenance, revision: prior.revision + 1, validatedEpoch: epoch, reviewedEpoch: epoch,
        incumbentContext: context, validation };
      memory.alternatives = updateAlternatives(memory, prior.validation?.status === 'accepted' ? [{
        profile: incumbent, context: prior.incumbentContext ?? context, epoch: prior.validatedEpoch, validation: prior.validation,
      }] : [], context);
    } else if (validation.status === 'retained' && diagnostics.profileSource === 'searched') {
      const swapped = mirroredScenario(current);
      const localTrials = panel?sharedTrials(panel.context,panel.seed('context'),[fixed]):sharedTrials([current, swapped, current, swapped], options.seed + 310013, [trainingReference]);
      if (diagnostics.battles + 2 * localTrials.length <= maxBattles && performance.now() < maintenanceDeadline) {
        local = validate('context', incumbent, profile, localTrials, maintenanceDeadline, panel?{...thresholds,minimumSamples:4}:thresholds);
      }
    }
  }
  if (local?.status === 'accepted' && diagnostics.termination !== 'cancelled') {
    memory = { ...memory, alternatives: updateAlternatives(memory, [{ profile, epoch, context, validation: local }], context) };
    diagnostics.contextualProfileAccepted = memory.alternatives.some(entry =>
      tacticalProfileIdentity(entry.profile) === tacticalProfileIdentity(profile));
  }
  options.onProgress?.({
    iteration: diagnostics.completedIterations, totalIterations: iterations - 1,
    bestFitness: diagnostics.bestFitness ?? 0, fitnessHistory: [], battlesSimulated: diagnostics.battles,
    elapsedMs: performance.now() - started, done: true,
  });
  return finish();
}
