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
import { buildOpponentArchive, isCurrentOutcome, sampleIntelligenceOpponents, type OpponentArchiveOptions } from './optimization/opponentArchive';
import { allocateQuotas, getEpochSearchParams, hashFormation } from './optimization/shared';
import { deployPattern, legalDeployment, modelPlayer } from './optimization/strategy';
import { BENCHMARK_VERSION, type EliteStrategy, type LearningMode, type PlayerBehaviorProfile } from './optimization/intelligenceTypes';

export { crossoverFormations, mutateFormation, repairFormation } from './optimization/formationOperators';
export { getDifficultyParams, hashFormation } from './optimization/shared';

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
  onProgress?: (progress: GAProgress) => void;
}

interface Individual {
  units: PlacedUnit[];
  fitness: number;
  winRate: number;
  hash: string;
  source?: 'elite' | 'pattern';
}

export const POPULATION_MIX = [
  { elite: 0, pattern: 0, synergy: 40, template: 35, random: 25 },
  { elite: 20, pattern: 15, synergy: 30, template: 15, random: 20 },
  { elite: 25, pattern: 20, synergy: 25, template: 10, random: 20 },
] as const;

function seedLearnedPopulation(options: GARunOptions, rng: SeededRNG, count: number): Individual[] {
  const { spaceCap, valorCap } = options;
  const rulesVersion = activeCombatRulesVersion();
  const compatible = (options.eliteStrategies ?? []).filter((entry) =>
    entry.rulesVersion === rulesVersion && entry.battlefieldVersion === BATTLEFIELD_CONFIG.version
    && entry.evaluationVersion === BENCHMARK_VERSION);
  const legal = compatible.filter((entry) => entry.sourceYear <= options.year && legalDeployment(entry.formation, 'ai', spaceCap, valorCap));
  const mix = POPULATION_MIX[Math.min(2, Math.max(0, (options.searchEpoch ?? options.epoch) - 1))];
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

export function selectTournamentIndex(pool: readonly { winRate: number; fitness: number }[], rng: SeededRNG, draws = 3): number {
  let selected = rng.int(0, pool.length);
  for (let draw = 1; draw < draws; draw++) {
    const index = rng.int(0, pool.length);
    const candidate = pool[index];
    const incumbent = pool[selected];
    if (candidate.winRate > incumbent.winRate ||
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
  const rng=new SeededRNG(options.seed);
  if (options.learningMode === 'progression' && options.improvedOpponentModel !== false) {
    options.currentEpochLogs = options.currentEpochLogs.filter((log) => log.epoch === options.epoch && log.year < options.year);
    if (options.observedHistory) options.trainingHistory = options.observedHistory.filter((log) => log.epoch < options.epoch);
    const observed = [...options.trainingHistory, ...options.currentEpochLogs];
    options.behavior = modelPlayer(observed, (log) => isCurrentOutcome(log, options.controllers)) ?? options.behavior;
  }
  const opponents=options.learningMode === 'progression'
    ? sampleIntelligenceOpponents({...options,mode:options.learningMode},rng,params.opponents)
    : buildOpponentArchive({...options,valorCap:options.opponentValorCap ?? options.valorCap},rng,params.opponents);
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
  const rememberEvaluation = (individual: Individual) => {
    evaluatedFormations.add(individual.hash);
    evaluatedCompositions.add(individual.units.map((unit) => unit.classId).sort().join(','));
    uniqueFormationsEvaluated = evaluatedFormations.size;
  };
  const seedSet=makeSeedList(options.seed+4049,3);
  const opponentKeys = opponents.map((opponent) => [
    JSON.stringify(opponent.formation), JSON.stringify(options.fixedOpponentWeights ?? opponent.weights), opponent.isOverclock,
  ].join('~'));
  const deadline=Math.min(options.deterministicSearch ? Infinity : start+params.timeBudgetMs,options.deadline ?? Infinity); let cutoff=false;
  const evaluate=(ind:Individual,opponentIndices:number[],seedsPerOpponent:number):{fitness:number;winRate:number}|null=>{
    let f=0,w=0,weightTotal=0;
    const candidateKey = modern || improved ? JSON.stringify(ind.units) : ind.hash;
    for(const oi of opponentIndices) {
      const opp=opponents[oi]; weightTotal+=opp.weight;
      for(let si=0;si<seedsPerOpponent;si++) {
        if(performance.now()>=deadline){cutoff=true;return null;}
        const seed=seedSet[si]+oi*1009; evaluationRequests++;
        // Candidate ordering and IDs participate in simulator tie-breaking.
        const key = `${candidateKey}~${opponentKeys[oi]}~${seed}`;
        let outcome=cache.get(key);
        if(outcome){cacheHits++;}else{
          cacheMisses++;
          const simulationStart = performance.now();
          const result=runBattleSimulation({playerFormation:opp.formation,aiFormation:ind.units,playerWeights:options.fixedOpponentWeights ?? opp.weights,aiWeights:options.aiWeights,controllers:options.controllers ?? CAMPAIGN_CONTROLLERS,seed,isOverclock:opp.isOverclock,recordSnapshots:false,recordLogs:false,recordTelemetry:false});
          simulationTime += performance.now() - simulationStart;
          battlesSimulated++;outcome=scoreBattleForTeam(result,'ai');cache.set(key,outcome);if(cache.size>12000)cache.delete(cache.keys().next().value as string);
        }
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
  const count=params.popSize;
  const quotas=[count*.35,count*.25,count*.20,count*.20];
  const sourceCounts=quotas.map(Math.floor);
  const unassigned=count-sourceCounts.reduce((sum,n)=>sum+n,0);
  const remainders=quotas.map((quota,index)=>({index,remainder:quota-sourceCounts[index]})).sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for(let i=0;i<unassigned;i++)sourceCounts[remainders[i].index]++;
  const [nSynergy,nTemplate,nElite,nRandom]=sourceCounts;
  const population:Individual[]=modern ? seedLearnedPopulation(options,rng,count) : [];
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
  if (improved && options.spaceCap > 0) {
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
  const better = (candidate: Individual, incumbent: Individual | undefined) =>
    !incumbent || candidate.winRate > incumbent.winRate || (candidate.winRate === incumbent.winRate && candidate.fitness > incumbent.fitness);
  let best:Individual|undefined;let generationsRun=0;let parentPool:Individual[]=[];
  let screened: Individual | undefined;
  let refined: Individual | undefined;
  const rankedOpponents = opponents.map((_, index) => index).sort((a, b) => opponents[b].weight - opponents[a].weight);
  const screenIndices = rankedOpponents.slice(0, 2);
  const refinementIndices = rankedOpponents.slice(0, 4);
  const spreadOpponentIndices=(requested:number)=>{
    const amount=Math.min(requested,opponents.length);
    if(amount<=1)return amount ? [0] : [];
    return Array.from({length:amount},(_,index)=>Math.round(index*(opponents.length-1)/(amount-1)));
  };
  for(let gen=1;gen<=params.generations;gen++){
    if (!population.length || !opponents.length) break;
    if (improved) {
      for (const individual of population) {
        const score = evaluate(individual, screenIndices, 1);
        if (!score) break;
        Object.assign(individual, score);
        rememberEvaluation(individual);
        if (gen === 1) evaluatedInitialPopulation++;
        if (better(individual, screened)) screened = { ...individual };
      }
      if (cutoff) break;
    } else {
      if(!evaluateBatch(population,spreadOpponentIndices(2),1))break;
      if (gen === 1) evaluatedInitialPopulation = population.length;
    }
    population.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const refineCount=Math.min(population.length,options.difficulty==='hard'?12:options.difficulty==='normal'?8:4);
    const refinement=population.slice(0,refineCount);
    if (improved) {
      for (const individual of refinement) {
        const score = evaluate(individual, refinementIndices, Math.min(2, params.seedsPerOpponent));
        if (!score) break;
        Object.assign(individual, score);
        if (better(individual, refined)) refined = { ...individual };
      }
      if (cutoff) break;
    } else if(!evaluateBatch(refinement,spreadOpponentIndices(4),Math.min(2,params.seedsPerOpponent)))break;
    refinement.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const finalCount=Math.min(refinement.length,options.difficulty==='hard'?4:options.difficulty==='normal'?3:2);
    parentPool=refinement.map(c=>({...c,units:c.units.map(u=>({...u}))}));
    const finalists=refinement.slice(0,finalCount);
    if (modern || improved) {
      for (const finalist of finalists) {
        const score = evaluate(finalist, opponents.map((_, index) => index), params.seedsPerOpponent);
        if (!score) break;
        Object.assign(finalist, score);
        finalistEvaluations++;
        const candidate = { ...finalist, units: finalist.units.map((unit) => ({ ...unit })) };
        if (!best || candidate.winRate > best.winRate || (candidate.winRate === best.winRate && candidate.fitness > best.fitness)) best = candidate;
      }
      if (cutoff) break;
    } else if(!evaluateBatch(finalists,opponents.map((_,index)=>index),params.seedsPerOpponent))break;
    finalists.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const generationBest={...finalists[0],units:finalists[0].units.map(u=>({...u}))};
    if(!best||generationBest.winRate>best.winRate||(generationBest.winRate===best.winRate&&generationBest.fitness>best.fitness))best=generationBest;
    generationsRun=gen;fitnessHistory.push(best.fitness);
    if (!modern && !improved) finalistEvaluations+=finalists.length;
    finalists.forEach(c=>c.units.forEach(u=>{classAppearances[u.classId]++;tierSum[u.classId]+=u.tier;}));
    options.onProgress?.({generation:gen,totalGenerations:params.generations,bestFitness:best.fitness,fitnessHistory:[...fitnessHistory],battlesSimulated,elapsedMs:Math.round(performance.now()-start),done:false,statusText:`Generation ${gen}/${params.generations} · ${battlesSimulated} trial battles`});
    if(gen>=params.generations)break;
    if(performance.now()>=deadline){cutoff=true;break;}
    const next:Individual[]=[...finalists.slice(0,2).map(c=>({...c,units:c.units.map(u=>({...u}))}))];
    const select = () => parentPool[selectTournamentIndex(parentPool, rng)];
    const nextHashes = new Set(next.map((entry) => entry.hash));
    let duplicateAttempts = 0;
    while(next.length<count){
      const a=select(),b=select();
      let units=rng.chance(.75)?crossoverFormations(a.units,b.units,options.spaceCap,options.valorCap,rng):a.units.map(u=>({...u}));
      if(rng.chance(.70))units=mutateFormation(units,options.spaceCap,options.valorCap,rng);
      const hash = hashFormation(units);
      if ((modern || improved) && nextHashes.has(hash) && duplicateAttempts++ < count * 4) continue;
      nextHashes.add(hash);
      next.push({units,fitness:0,winRate:0,hash,source:hash === a.hash ? a.source : undefined});
    }
    population.splice(0,population.length,...next);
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
      averageSimulationMs: battlesSimulated ? simulationTime / battlesSimulated : 0, selectionStage, compositionDiversity: evaluatedCompositions.size },
    ...(intelligence ? { intelligence } : {})};
}
