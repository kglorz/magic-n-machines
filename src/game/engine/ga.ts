import { activeCombatRulesVersion, UNIT_CLASS_IDS } from './classes';
import { BATTLEFIELD_CONFIG, getTeamHexes } from './hex';
import { scoreBattleForTeam } from './fitness';
import { SeededRNG, makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import { CAMPAIGN_CONTROLLERS } from './combat/controllerPolicy';
import type { ClassPSOProfile, Difficulty, GAProgress, GAResultPayload, PlacedUnit, UnitClassId, YearLog } from './types';
import {
  crossoverFormations, explorationFormation, isLegalFormation, mutateFormation, placeClasses, randomFormation, repairFormation, synergyFormation, TEMPLATES,
} from './optimization/formationOperators';
import { equalCategoryWeights, type OpponentSample, buildOpponentArchive, isCurrentOutcome, sampleIntelligenceOpponents, type OpponentArchiveOptions } from './optimization/opponentArchive';
import { allocateQuotas, getEpochSearchParams, hashFormation } from './optimization/shared';
import { archetypeFor, deployPattern, legalDeployment, modelPlayer } from './optimization/strategy';
import { BENCHMARK_VERSION, type EliteStrategy, type LearningMode, type PlayerBehaviorProfile } from './optimization/intelligenceTypes';

export { crossoverFormations, mutateFormation, repairFormation } from './optimization/formationOperators';
export { getDifficultyParams, hashFormation } from './optimization/shared';

export interface GAResearchGenerationTrace {
  generation: number;
  populationSize: number;
  bestFitness: number;
  meanFitness: number;
  worstFitness: number;
  fitnessStdDev: number;
  mutationRate: number;
  crossoverRate: number;
  selectionMethod: string;
  compositionDiversity: number;
  formationDiversity: number;
  candidateEvaluations: number;
  repairedFormations: number;
  rejectedFormations: number;
  executionMs: number;
  battlesSimulated: number;
  topCandidates: Array<{
    units: PlacedUnit[];
    fitness: number;
    winRate: number;
    source?: string;
  }>;
}

export interface GARunOptions extends OpponentArchiveOptions {
  fixedOpponentWeights?: ClassPSOProfile;
  epoch: number;
  difficulty: Difficulty;
  aiWeights: ClassPSOProfile;
  seed: number;
  learningMode?: LearningMode;
  eliteStrategies?: readonly EliteStrategy[];
  behavior?: PlayerBehaviorProfile;
  searchEpoch?: number;
  opponentValorCap?: number;
  compactSearch?: boolean;
  deterministicSearch?: boolean;
  improvedExecution?: boolean;
  improvedOpponentModel?: boolean;
  observedHistory?: readonly YearLog[];
  deadline?: number;
  maxBattles?: number;
  onProgress?: (progress: GAProgress) => void;
  researchOverrides?: {
    populationSize?: number;
    generations?: number;
    mutationRate?: number;
    crossoverRate?: number;
  };
  panel?: {
    incumbent: PlacedUnit[];
    opponents: OpponentSample[];
    seed:(opponent:number,index:number)=>number;
    dispatch:(input:Parameters<typeof runBattleSimulation>[0],phase:string,source:string,weight:number)=>ReturnType<typeof runBattleSimulation>;
  };
  researchTrace?: {
    onGeneration?: (trace: GAResearchGenerationTrace) => void;
  };
}

interface Individual {
  units: PlacedUnit[];
  fitness: number;
  winRate: number;
  hash: string;
  source?: 'elite' | 'pattern';
  random?: boolean;
}

const composition = (c: Pick<Individual, 'units'>) => c.units.map(u => u.classId).sort().join(',');

function diversityOf(population: Individual[]) {
  const counts = new Map<string, number>();
  for (const c of population) {
    const key = composition(c);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return { compositions: counts.size, formations: new Set(population.map(c => c.hash)).size,
    largestComposition: Math.max(0, ...counts.values()) };
}

export const POPULATION_MIX = [
  { elite: 0, pattern: 0, synergy: 40, template: 35, random: 25 },
  { elite: 20, pattern: 15, synergy: 30, template: 15, random: 20 },
] as const;

function seedLearnedPopulation(options: GARunOptions, rng: SeededRNG, count: number): Individual[] {
  const { spaceCap, valorCap } = options;
  const rulesVersion = activeCombatRulesVersion();
  const compatible = (options.eliteStrategies ?? []).filter((entry) =>
    entry.rulesVersion === rulesVersion && entry.battlefieldVersion === BATTLEFIELD_CONFIG.version
    && entry.evaluationVersion === BENCHMARK_VERSION);
  const legal = compatible.filter((entry) => entry.sourceYear <= options.year && legalDeployment(entry.formation, 'ai', spaceCap, valorCap));
  const mix = POPULATION_MIX[compatible.length ? 1 : 0];
  const transfer = options.learningMode === 'progression';
  const random = Math.ceil(count * mix.random / 100);
  const quotas = allocateQuotas(count - random, [legal.length ? mix.elite : 0, transfer && compatible.length ? mix.pattern : 0, mix.synergy, mix.template]);
  const result: Individual[] = [];
  const seen = new Set<string>();
  const push = (units: PlacedUnit[], source?: Individual['source'], allowDuplicate = false) => {
    const hash = hashFormation(units);
    if ((!allowDuplicate && seen.has(hash)) || !legalDeployment(units, 'ai', spaceCap, valorCap)) return;
    seen.add(hash);
    result.push({ units, fitness: 0, winRate: 0, hash, source });
  };
  for (const entry of legal.slice(0, quotas[0])) push(entry.formation, 'elite');
  for (let i = 0; i < quotas[1]; i++) {
    const entry = compatible[i % compatible.length];
    push(deployPattern(entry.pattern, 'ai', spaceCap, valorCap, rng, i), 'pattern');
  }
  for (let i = 0; i < quotas[2]; i++) push(synergyFormation(spaceCap, valorCap, rng, i));
  for (let i = 0; i < quotas[3]; i++) push(placeClasses(TEMPLATES[i % TEMPLATES.length], spaceCap, valorCap, rng, i));
  for (let attempt = 0; result.length < count && attempt < count * 10; attempt++) {
    push(randomFormation(spaceCap, valorCap, rng), undefined, attempt >= count * 8);
  }
  return result;
}

// Match the native source order even when calibration shortens the first generation.
function seedAdaptive(options: GARunOptions, rng: SeededRNG, count: number): Individual[] {
  const { spaceCap, valorCap, behavior } = options;
  const stable = behavior && (behavior.predictability ?? 0) >= 0.45 && behavior.compositionChangeRate < 0.5;
  const matchup = behavior && archetypeFor(behavior);
  const candidates = (options.eliteStrategies ?? [])
    .filter(e => e.rulesVersion === activeCombatRulesVersion() && e.battlefieldVersion === BATTLEFIELD_CONFIG.version
      && e.evaluationVersion === BENCHMARK_VERSION)
    .map(e => ({
      e, direct: e.sourceYear <= options.year && e.formation.length === spaceCap && legalDeployment(e.formation, 'ai', spaceCap, valorCap),
      relevance: matchup ? Number(e.successfulMatchupTags.includes(matchup)) - Number(e.weakMatchupTags.includes(matchup)) : 0,
    }))
    .filter(c => c.direct || options.learningMode === 'progression')
    .sort((a, b) => b.relevance - a.relevance || Number(b.direct) - Number(a.direct)
      || Math.abs(a.e.sourceYear - options.year) - Math.abs(b.e.sourceYear - options.year)
      || b.e.validation.winRate - a.e.validation.winRate || b.e.sourceEpoch - a.e.sourceEpoch);
  const types = new Set<string>();
  const archive = candidates.filter(({ e, relevance }) => {
    if (relevance < 0 || (types.size && (e.validation.samples && e.validation.winRate < 0.5))) return false;
    const type = archetypeFor(e.pattern);
    if (types.has(type)) return false;
    types.add(type);
    return true;
  });
  const result: Individual[] = [];
  const seen = new Set<string>();
  const exploration = new SeededRNG(options.seed + 3109);
  const offset = exploration.int(0, UNIT_CLASS_IDS.length);
  const individual = (units: PlacedUnit[], source?: Individual['source'], random = false): Individual =>
    ({ units, source, random, hash: hashFormation(units), winRate: 0, fitness: 0 });
  const random = () => individual(randomFormation(spaceCap, valorCap, rng), undefined, true);
  let historical = 0, variant = 0, pairIndex = 0;
  for (let i = 0; i < count; i++) {
    let candidate: Individual;
    if (i % 5 === 2) candidate = random();
    else if (i % (stable ? 4 : 8) === 0 && historical < archive.length) {
      const { e, direct } = archive[historical++];
      candidate = direct ? individual(e.formation, 'elite')
        : individual(deployPattern(e.pattern, 'ai', spaceCap, valorCap, rng, i), 'pattern');
    } else if (i % 2) {
      const n = pairIndex++;
      candidate = individual(explorationFormation(spaceCap, valorCap, exploration, (n + offset) % 5 + (n < 5 ? 5 : 0)));
    } else {
      const n = variant < 5 ? (variant + offset) % 5 : variant;
      variant++;
      candidate = individual(n < 5 ? synergyFormation(spaceCap, valorCap, rng, n)
        : placeClasses(TEMPLATES[n % TEMPLATES.length], spaceCap, valorCap, rng, n));
    }
    for (let retry = 0; retry < 8 && seen.has(candidate.hash); retry++) candidate = random();
    if (!seen.has(candidate.hash)) {
      seen.add(candidate.hash);
      result.push(candidate);
    }
  }
  return result;
}

export function selectTournamentIndex(pool: readonly { winRate: number; fitness: number }[], rng: SeededRNG, draws = 3, objectiveOnly=false): number {
  let selected = rng.int(0, pool.length);
  for (let draw = 1; draw < draws; draw++) {
    const index = rng.int(0, pool.length);
    const candidate = pool[index];
    const incumbent = pool[selected];
    if (objectiveOnly ? candidate.fitness > incumbent.fitness : candidate.winRate > incumbent.winRate ||
      (candidate.winRate === incumbent.winRate && candidate.fitness > incumbent.fitness)) selected = index;
  }
  return selected;
}

export function runGeneticAlgorithm(input:GARunOptions):GAResultPayload {
  const options = { ...input, spaceCap: Math.max(0, Math.min(input.spaceCap, getTeamHexes('ai').length)) };
  const improved = options.improvedExecution !== false;
  const modern = Boolean(options.learningMode && options.learningMode !== 'baseline');
  const start=performance.now();
  const params=getEpochSearchParams(options.difficulty,options.searchEpoch ?? options.epoch,options.learningMode==='progression',options.compactSearch);
  if (options.researchOverrides?.populationSize != null) {
    params.popSize = Math.max(4, Math.floor(options.researchOverrides.populationSize));
  }
  if (options.researchOverrides?.generations != null) {
    params.generations = Math.max(1, Math.floor(options.researchOverrides.generations));
  }
  const rng=new SeededRNG(options.seed);
  if (options.learningMode === 'progression' && options.improvedOpponentModel !== false) {
    options.currentEpochLogs = options.currentEpochLogs.filter((log) => log.epoch === options.epoch && log.year < options.year);
    if (options.observedHistory) options.trainingHistory = options.observedHistory.filter((log) => log.epoch < options.epoch);
    const observed = [...options.trainingHistory, ...options.currentEpochLogs];
    options.behavior = modelPlayer(observed, (log) => isCurrentOutcome(log, options.controllers)) ?? options.behavior;
  }
  const opponents=options.panel?.opponents ?? (options.learningMode === 'progression'
    ? sampleIntelligenceOpponents({...options,mode:options.learningMode},rng,params.opponents)
    : buildOpponentArchive({...options,valorCap:options.opponentValorCap ?? options.valorCap},rng,params.opponents));
  const classAppearances:Record<UnitClassId,number>={knight:0,barbarian:0,assassin:0,archer:0,mage:0};
  const tierSum:Record<UnitClassId,number>={knight:0,barbarian:0,assassin:0,archer:0,mage:0};
  let battlesSimulated=0,evaluationRequests=0,cacheHits=0,cacheMisses=0,uniqueFormationsEvaluated=0;
  let finalistEvaluations=0;
  let simulationTime = 0;
  let evaluatedInitialPopulation = 0;
  const cache=new Map<string,{fitness:number;won:boolean}>(); const fitnessHistory:number[]=[];
  const evaluatedFormations=new Set<string>();
  const evaluatedOpponents = new Set<number>();
  const evaluatedCompositions = new Set<string>();
  const diversity: ReturnType<typeof diversityOf>[] = [];
  let duplicateRetries = 0, mutationBoosts = 0, randomStarts = 0, historicalStarts = 0, eliteEvaluations = 0;
  const maxBattles = Math.max(0, Math.floor(options.maxBattles ?? Infinity));
  const rememberEvaluation = (individual: Individual) => {
    evaluatedFormations.add(individual.hash);
    evaluatedCompositions.add(composition(individual));
    uniqueFormationsEvaluated = evaluatedFormations.size;
  };
  const seedSet=makeSeedList(options.seed+4049,3);
  const opponentKeys = opponents.map((opponent) => [
    JSON.stringify(opponent.formation), JSON.stringify(options.fixedOpponentWeights ?? opponent.weights), opponent.isOverclock,
  ].join('~'));
  const deadline=Math.min(options.deterministicSearch ? Infinity : start+params.timeBudgetMs,options.deadline ?? Infinity); let cutoff=false;
  let exhausted = false;
  let phase='screen';
  const trialSeed=(oi:number,si:number)=>options.panel?.seed(oi,si)??(seedSet[si]+oi*1009);
  const evaluate=(ind:Individual,opponentIndices:number[],seedsPerOpponent:number):{fitness:number;winRate:number}|null=>{
    let f=0,w=0,weightTotal=0;
    const candidateKey = modern || improved ? JSON.stringify(ind.units) : ind.hash;
    // Candidate ordering and IDs participate in simulator tie-breaking.
    const trialKey = (oi: number, seed: number) => `${candidateKey}~${opponentKeys[oi]}~${seed}`;
    const remaining = maxBattles - battlesSimulated;
    if (remaining < opponentIndices.length * seedsPerOpponent) {
      if (performance.now() >= deadline) { cutoff = true; return null; }
      let missing = 0;
      for (const oi of opponentIndices) {
        for (let si = 0; si < seedsPerOpponent; si++) {
          if (!cache.has(trialKey(oi, trialSeed(oi,si))) && ++missing > remaining) {
            exhausted = cutoff = true;
            return null;
          }
        }
      }
    }
    const panel=opponentIndices.map(i=>opponents[i]);
    const matched=options.panel?equalCategoryWeights(panel):panel;
    for(const [idx,oi] of opponentIndices.entries()) {
      const opp=matched[idx]; weightTotal+=opp.weight;
      for(let si=0;si<seedsPerOpponent;si++) {
        if(performance.now()>=deadline){cutoff=true;return null;}
        const seed=trialSeed(oi,si);
        const key = trialKey(oi, seed);
        let outcome=cache.get(key);
        if(outcome){cacheHits++;}else{
          if (battlesSimulated >= maxBattles) { exhausted = cutoff = true; return null; }
          cacheMisses++;
          const simulationStart = performance.now();
          const input={playerFormation:opp.formation,aiFormation:ind.units,playerWeights:options.fixedOpponentWeights ?? opp.weights,aiWeights:options.aiWeights,controllers:options.controllers ?? CAMPAIGN_CONTROLLERS,seed,isOverclock:opp.isOverclock,recordSnapshots:false,recordLogs:false,recordTelemetry:false};
          const result=options.panel?options.panel.dispatch(input,phase,opp.source!,opp.weight/seedsPerOpponent):runBattleSimulation(input);
          simulationTime += performance.now() - simulationStart;
          battlesSimulated++;outcome=scoreBattleForTeam(result,'ai');cache.set(key,outcome);if(cache.size>12000)cache.delete(cache.keys().next().value as string);
        }
        evaluationRequests++;
        f+=outcome.fitness*opp.weight/seedsPerOpponent;w+=outcome.won?opp.weight/seedsPerOpponent:0;
        evaluatedOpponents.add(oi);
      }
    }
    if(weightTotal>0){f/=weightTotal;w/=weightTotal;}
    return {fitness:f,winRate:w};
  };
  const evaluateBatch=(batch:Individual[],opponentIndices:number[],seedsPerOpponent:number):boolean=>{
    const scores:Array<{individual:Individual;score:{fitness:number;winRate:number}}>=[];
    for(const individual of batch){const score=evaluate(individual,opponentIndices,seedsPerOpponent);if(!score)return false;scores.push({individual,score});}
    scores.forEach(({individual,score})=>{Object.assign(individual, score);rememberEvaluation(individual);});
    return true;
  };
  let count=params.popSize;
  const quotas=[count*.35,count*.25,count*.20,count*.20];
  const sourceCounts=quotas.map(Math.floor);
  const unassigned=count-sourceCounts.reduce((sum,n)=>sum+n,0);
  const remainders=quotas.map((quota,index)=>({index,remainder:quota-sourceCounts[index]})).sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for(let i=0;i<unassigned;i++)sourceCounts[remainders[i].index]++;
  const [nSynergy,nTemplate,nElite,nRandom]=sourceCounts;
  const learned = modern && improved && options.spaceCap > 0;
  const population: Individual[] = learned ? seedAdaptive(options, rng, count) : modern ? seedLearnedPopulation(options,rng,count) : [];
  if (!modern) {
  const push=(units:PlacedUnit[])=>population.push({units,fitness:0,winRate:0,hash:hashFormation(units)});
  for(let i=0;i<nSynergy&&population.length<count;i++)push(synergyFormation(options.spaceCap,options.valorCap,rng,i));
  for(let i=0;i<nTemplate&&population.length<count;i++)push(placeClasses(TEMPLATES[i%TEMPLATES.length],options.spaceCap,options.valorCap,rng,i));
  const elites=options.trainingHistory.filter(l=>isCurrentOutcome(l,options.controllers)&&
    l.formationBattlefieldVersion===BATTLEFIELD_CONFIG.version&&l.winner==='ai'&&
    isLegalFormation(l.aiFormation,'ai',options.spaceCap,options.valorCap))
    .slice(-20).reverse();
  const usedElites=Math.min(nElite,elites.length);
  for(const log of elites.slice(0,usedElites))push(repairFormation(log.aiFormation,options.spaceCap,options.valorCap,rng));
  let fallbackIndex=0;
  const remainingEliteSlots=nElite-usedElites;
  for(let i=0;i<remainingEliteSlots;i++){
    const roll=rng.next();
    if(roll<0.4375)push(synergyFormation(options.spaceCap,options.valorCap,rng,fallbackIndex++));
    else if(roll<0.75)push(placeClasses(TEMPLATES[fallbackIndex++%TEMPLATES.length],options.spaceCap,options.valorCap,rng,fallbackIndex));
    else push(randomFormation(options.spaceCap,options.valorCap,rng));
  }
  for(let i=0;i<nRandom;i++)push(randomFormation(options.spaceCap,options.valorCap,rng));
  while(population.length<count)push(randomFormation(options.spaceCap,options.valorCap,rng));
  }
  if (improved && !learned && options.spaceCap > 0) {
    // Interleave conventional, mono-class and two-class candidates before optional generations.
    const exploration = new SeededRNG(options.seed + 3109);
    const starts = Math.floor(count / 2);
    const offset = exploration.int(0, UNIT_CLASS_IDS.length);
    const pool = new Map<string, Individual>();
    const add = (individual: Individual) => { if (!pool.has(individual.hash)) pool.set(individual.hash, individual); };
    for (let i = 0; i < starts; i++) {
      if (population[i]) add(population[i]);
      const index = i % 2 === 0 ? (i + offset) % UNIT_CLASS_IDS.length
        : UNIT_CLASS_IDS.length + (i + offset) % UNIT_CLASS_IDS.length;
      const units = explorationFormation(options.spaceCap, options.valorCap, exploration, index);
      add({ units, fitness: 0, winRate: 0, hash: hashFormation(units) });
    }
    for (const individual of population) add(individual);
    const original = [...population];
    population.splice(0, population.length, ...[...pool.values(), ...original].slice(0, count));
  }
  if(options.panel){
    const units=options.panel.incumbent;
    population[0]={units,hash:hashFormation(units),source:'elite',fitness:0,winRate:0};
  }
  const better = (candidate: Individual, incumbent: Individual | undefined) =>
    !incumbent || rank(candidate,incumbent)<0;
  const rank=(a:Individual,b:Individual)=>(options.panel?0:b.winRate-a.winRate)||b.fitness-a.fitness;
  let best:Individual|undefined;let generationsRun=0;let parentPool:Individual[]=[];
  let screened: Individual | undefined;
  let refined: Individual | undefined;
  const rankedOpponents = opponents.map((_, index) => index).sort((a, b) => opponents[b].weight - opponents[a].weight);
  const screenIndices = rankedOpponents.slice(0, 2);
  const refinementIndices = rankedOpponents.slice(0, 4);
  count = population.length;
  const adaptive = improved && !options.compactSearch && options.spaceCap > 0;
  let refinementLimit = options.difficulty === 'hard' ? 12 : options.difficulty === 'normal' ? 8 : 4;
  let finalistLimit = options.difficulty === 'hard' ? 4 : options.difficulty === 'normal' ? 3 : 2;
  let refinementSeeds = Math.min(2, params.seedsPerOpponent);
  const plan = () => {
    const now = performance.now();
    const budget = Math.min(maxBattles, Number.isFinite(deadline)
      ? battlesSimulated * (1 + Math.max(0, deadline - now) / Math.max(0.001, now - start)) : Infinity);
    if (options.researchOverrides?.populationSize == null) {
      count = Math.min(count, Math.max(6, Math.min(18, Math.floor(budget / 10))));
      population.length = count;
    } else {
      count = Math.min(count, Math.max(4, Math.floor(budget / 4)));
      population.length = count;
    }
    refinementLimit = Math.min(refinementLimit, Math.ceil(count / 3));
    if (budget < 240) finalistLimit = 2;
    if (budget < 480) refinementSeeds = 1;
    const cost = count * screenIndices.length +
      refinementLimit * (refinementIndices.length * refinementSeeds - screenIndices.length) +
      finalistLimit * (opponents.length * params.seedsPerOpponent - refinementIndices.length * refinementSeeds);
    if (options.researchOverrides?.generations == null) {
      params.generations = Math.max(1, Math.min(params.generations, Math.ceil(budget / Math.max(1, cost - 2 * opponents.length))));
    }
  };
  const spreadOpponentIndices=(requested:number)=>{
    const amount=Math.min(requested,opponents.length);
    if(amount<=1)return amount ? [0] : [];
    return Array.from({length:amount},(_,index)=>Math.round(index*(opponents.length-1)/(amount-1)));
  };
  let prevGenRepaired = 0;
  let prevGenRejected = 0;
  for(let gen=1;gen<=params.generations;gen++){
    if (!population.length || !opponents.length) break;
    phase='screen';
    const genStartMs = performance.now();
    const genEvalBefore = evaluationRequests;
    const genBattlesBefore = battlesSimulated;
    if (improved) {
      for (let i = 0; i < population.length; i++) {
        if (adaptive && gen === 1 && i === 4) plan();
        const individual = population[i];
        const score = evaluate(individual, screenIndices, 1);
        if (!score) break;
        Object.assign(individual, score);
        rememberEvaluation(individual);
        if (gen === 1) {
          evaluatedInitialPopulation++;
          randomStarts += Number(!!individual.random);
          historicalStarts += Number(!!individual.source);
          eliteEvaluations += Number(individual.source === 'elite');
        }
        if (better(individual, screened)) screened = { ...individual };
      }
      if (cutoff) break;
    } else {
      if(!evaluateBatch(population,spreadOpponentIndices(2),1))break;
      if (gen === 1) evaluatedInitialPopulation = population.length;
    }
    population.sort(rank);
    phase='refinement';
    const refineCount = Math.min(population.length, refinementLimit);
    const refinement=population.slice(0,refineCount);
    if (improved) {
      for (const individual of refinement) {
        const score = evaluate(individual, refinementIndices, refinementSeeds);
        if (!score) break;
        Object.assign(individual, score);
        if (better(individual, refined)) refined = { ...individual };
      }
      if (cutoff) break;
    } else if(!evaluateBatch(refinement,spreadOpponentIndices(4),Math.min(2,params.seedsPerOpponent)))break;
    refinement.sort(rank);
    phase='finalist';
    const finalCount = Math.min(refinement.length, finalistLimit);
    parentPool=refinement.map(c=>({...c,units:c.units.map(u=>({...u}))}));
    const finalists=refinement.slice(0,finalCount);
    if (modern || improved) {
      for (const finalist of finalists) {
        const score = evaluate(finalist, opponents.map((_, index) => index), params.seedsPerOpponent);
        if (!score) break;
        Object.assign(finalist, score);
        finalistEvaluations++;
        const candidate = { ...finalist, units: finalist.units.map((unit) => ({ ...unit })) };
        if (better(candidate,best)) best = candidate;
      }
      if (cutoff) break;
    } else if(!evaluateBatch(finalists,opponents.map((_,index)=>index),params.seedsPerOpponent))break;
    finalists.sort(rank);
    const generationBest={...finalists[0],units:finalists[0].units.map(u=>({...u}))};
    if(!best||better(generationBest,best))best=generationBest;
    const genDiv = diversityOf(population);
    diversity.push(genDiv);
    generationsRun=gen;fitnessHistory.push(best.fitness);
    if (!modern && !improved) finalistEvaluations+=finalists.length;
    finalists.forEach(c=>c.units.forEach(u=>{classAppearances[u.classId]++;tierSum[u.classId]+=u.tier;}));
    options.onProgress?.({generation:gen,totalGenerations:params.generations,bestFitness:best.fitness,fitnessHistory:[...fitnessHistory],battlesSimulated,elapsedMs:Math.round(performance.now()-start),done:false,statusText:`Generation ${gen}/${params.generations} · ${battlesSimulated} trial battles`});
    const stats = diversity[diversity.length - 1];
    const collapsed = adaptive && (stats.compositions * 2 < population.length || stats.largestComposition * 3 > population.length);
    const crossoverProb = options.researchOverrides?.crossoverRate ?? 0.75;
    const baseMut = options.researchOverrides?.mutationRate ?? 0.70;
    const mutationProb = collapsed && !(options.panel && baseMut===0) ? Math.max(0.95, baseMut) : baseMut;
    const traceNow = performance.now();
    let genRepaired = 0;
    let genRejected = 0;
    const evaluatedFits = (options.panel?finalists:population).map((ind) => ind.fitness);
    const meanFit = evaluatedFits.reduce((s, v) => s + v, 0) / Math.max(1, evaluatedFits.length);
    const worstFit = evaluatedFits.length ? Math.min(...evaluatedFits) : 0;
    const variance = evaluatedFits.reduce((s, v) => s + (v - meanFit) ** 2, 0) / Math.max(1, evaluatedFits.length);
    const next:Individual[]=[...finalists.slice(0,2).map(c=>({...c,units:c.units.map(u=>({...u}))}))];
    const willContinue = gen < params.generations && traceNow < deadline;
    if (willContinue) {
      if (collapsed) mutationBoosts++;
      const select = () => parentPool[selectTournamentIndex(parentPool, rng, 3, !!options.panel)];
      const nextHashes = new Set(next.map((entry) => entry.hash));
      const copies = new Map<string, number>();
      for (const c of next) copies.set(composition(c), (copies.get(composition(c)) ?? 0) + 1);
      let duplicateAttempts = 0;
      const trackRepair = options.researchTrace?.onGeneration ? () => { genRepaired++; } : undefined;
      while(next.length<count){
        if (adaptive && duplicateAttempts >= count * 8) break;
        const a=select(),b=select();
        let units=rng.chance(crossoverProb)?crossoverFormations(a.units,b.units,options.spaceCap,options.valorCap,rng,trackRepair):a.units.map(u=>({...u}));
        if(rng.chance(mutationProb))units=mutateFormation(units,options.spaceCap,options.valorCap,rng,trackRepair);
        if (adaptive && (duplicateAttempts >= count * 2 || (collapsed && next.length === 2))) {
          units = randomFormation(options.spaceCap, options.valorCap, rng);
        }
        const hash = hashFormation(units);
        if (adaptive) {
          const key = composition({ units });
          const peers = copies.get(key) ?? 0;
          if (nextHashes.has(hash) || (peers >= Math.max(2, Math.floor(count / 4)) && duplicateAttempts < count * 2)) {
            duplicateAttempts++;
            duplicateRetries++;
            genRejected++;
            continue;
          }
          copies.set(key, peers + 1);
        } else if ((modern || improved) && nextHashes.has(hash) && duplicateAttempts++ < count * 4) {
          genRejected++;
          continue;
        }
        nextHashes.add(hash);
        next.push({units,fitness:0,winRate:0,hash,source:hash === a.hash ? a.source : undefined});
      }
      population.splice(0,population.length,...next);
    }
    if (options.researchTrace?.onGeneration) {
      options.researchTrace.onGeneration({
        generation: gen,
        populationSize: count,
        bestFitness: generationBest.fitness,
        meanFitness: meanFit,
        worstFitness: worstFit,
        fitnessStdDev: Math.sqrt(variance),
        mutationRate: mutationProb,
        crossoverRate: crossoverProb,
        selectionMethod: 'Tournament (k=3) + Elitism (2)',
        compositionDiversity: genDiv.compositions,
        formationDiversity: genDiv.formations,
        candidateEvaluations: evaluationRequests - genEvalBefore,
        repairedFormations: options.panel?genRepaired:willContinue ? genRepaired : prevGenRepaired,
        rejectedFormations: options.panel?genRejected:willContinue ? genRejected : prevGenRejected,
        executionMs: performance.now() - genStartMs,
        battlesSimulated: battlesSimulated - genBattlesBefore,
        topCandidates: finalists.slice(0, 4).map((cand) => ({
          units: cand.units.map((u) => ({ ...u })),
          fitness: cand.fitness,
          winRate: cand.winRate,
          source: cand.source,
        })),
      });
      prevGenRepaired = genRepaired;
      prevGenRejected = genRejected;
    }
    if (!willContinue) {
      if (gen < params.generations && traceNow >= deadline) cutoff = true;
      break;
    }
  }
  const selectionStage = best ? 'finalist' : refined ? 'refinement' : screened ? 'screen' : 'fallback';
  best ??= refined ?? screened;
  // A caller can supply a deadline that expires before the first complete trial.
  if(!best){const fallback=population[0]??{units:randomFormation(options.spaceCap,options.valorCap,rng),fitness:0,winRate:0,hash:''};best={...fallback,fitness:0,winRate:0};}
  if(generationsRun<params.generations&&performance.now()>=deadline)cutoff=true;
  const elapsedMs=Math.round(performance.now()-start);
  options.onProgress?.({generation:generationsRun,totalGenerations:params.generations,bestFitness:best.fitness,fitnessHistory:[...fitnessHistory],battlesSimulated,elapsedMs,done:true,statusText:`Compiled legal formation after ${generationsRun} generations`});
  const profile = options.behavior;
  const observedClass = profile && (profile.confidence >= 0.55 || (profile.predictability ?? 0) >= 0.25)
    ? [...UNIT_CLASS_IDS].sort((a, b) => profile.proportions[b] - profile.proportions[a])
      .find((cls) => profile.appearances[cls] >= 0.65 && profile.proportions[cls] >= 0.3)
    : undefined;
  const intelligence = modern ? {
    source: best.source ?? 'search' as const,
    historicalOpponents: opponents.filter((row, index) => evaluatedOpponents.has(index) && row.source && row.source !== 'synthetic' && row.source !== 'predicted').length,
    predictedOpponents: opponents.filter((row, index) => evaluatedOpponents.has(index) && row.source === 'predicted').length,
    observedClass,
    predictability: profile?.predictability,
    observationCount: observedClass ? profile?.sampleCount : undefined,
  } : undefined;
  return {formation:best.units,fitness:best.fitness,winRate:best.winRate,fitnessHistory,generationsRun,battlesSimulated,elapsedMs,classAppearances,tierSum,candidateCount:finalistEvaluations,uniqueFormationsEvaluated,evaluationRequests,cacheHits,cacheMisses,cutoffReason:cutoff?'deadline':'completed',
    diagnostics: { configuredPopulation: count, evaluatedInitialPopulation, configuredGenerations: params.generations,
      averageSimulationMs: battlesSimulated ? simulationTime / battlesSimulated : 0, selectionStage, compositionDiversity: evaluatedCompositions.size,
      stopReason: exhausted ? 'evaluation_budget' : cutoff ? 'deadline' : 'completed',
      diversity, duplicateRetries, mutationBoosts, randomStarts, historicalStarts, eliteEvaluations },
    ...(intelligence ? { intelligence } : {})};
}
