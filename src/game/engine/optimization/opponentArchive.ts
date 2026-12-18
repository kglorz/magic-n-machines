import { activeCombatRulesVersion, UNIT_CLASS_IDS, getDefaultPSOProfile } from '../classes';
import { CAMPAIGN_CONTROLLERS, replayControllers, supportsCombatPolicy, type CombatControllers } from '../combat/controllerPolicy';
import { getSpaceCapForYear } from '../economy';
import { BATTLEFIELD_CONFIG } from '../hex';
import { benchmarkScenario } from './benchmarkScenarios';
import { ARCHETYPES, type LearningMode, type PlayerBehaviorProfile } from './intelligenceTypes';
import { archetypeFor, compositionDistance, deployPattern, extractPattern, legalDeployment, uniqueBattleRecords } from './strategy';
import type { SeededRNG } from '../rng';
import type { ClassPSOProfile, PlacedUnit, UnitClassId, YearLog } from '../types';
import { canonicalPlayerFormation, isLegalFormation, syntheticPlayerFormation, TEMPLATES } from './formationOperators';
import { hashFormation } from './shared';

export interface OpponentSample {
  formation: PlacedUnit[];
  weights: ClassPSOProfile;
  weight: number;
  isOverclock: boolean;
  source?: 'recent' | 'difficult' | 'diverse' | 'predicted' | 'synthetic';
}

export interface OpponentArchiveOptions {
  controllers?: CombatControllers;
  year: number;
  spaceCap: number;
  valorCap: number;
  currentEpochLogs: readonly YearLog[];
  trainingHistory: readonly YearLog[];
}

export function isCurrentOutcome(log: YearLog, controllers: CombatControllers = CAMPAIGN_CONTROLLERS): boolean {
  const recorded = replayControllers(log.combatPolicy);
  return log.battlefieldVersion === BATTLEFIELD_CONFIG.version && log.rulesVersion === activeCombatRulesVersion() &&
    supportsCombatPolicy(log.combatPolicy) && recorded.player === controllers.player && recorded.ai === controllers.ai;
}

export function opponentCategoryWeights(predictability = 0) {
  const value = Math.max(0, Math.min(1, Number.isFinite(predictability) ? predictability : 0));
  const lower = value <= 0.5;
  const offset = lower ? value * 2 : (value - 0.5) * 2;
  const blend = (low: number, mid: number, high: number) =>
    lower ? low + (mid - low) * offset : mid + (high - mid) * offset;
  return {
    recent: blend(0.30, 0.55, 0.75),
    difficult: blend(0.30, 0.20, 0.15),
    diverse: blend(0.25, 0.15, 0.05),
    synthetic: blend(0.15, 0.10, 0.05),
  };
}

export function buildOpponentArchive(options: OpponentArchiveOptions, rng: SeededRNG, limit: number): OpponentSample[] {
  const all=[...options.trainingHistory,...options.currentEpochLogs].filter(l=>
    l.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version &&
    isLegalFormation(l.playerFormation,'player',options.spaceCap,options.valorCap)
  );
  const recent=options.currentEpochLogs.filter(l=>all.includes(l)).slice(-limit);
  const historical=all.filter(l=>!recent.includes(l));
  const difficult=historical.filter(l=>isCurrentOutcome(l,options.controllers)&&l.winner==='player').sort((a,b)=>b.playerRemainingHpPct-a.playerRemainingHpPct).slice(0,limit);
  const diverse:YearLog[]=[]; const signatures=new Set<string>();
  for(const l of [...historical].reverse()) {
    const sig=[...new Set(l.playerFormation.map(u=>u.classId))].sort().join(',');
    if(!signatures.has(sig)){signatures.add(sig);diverse.push(l);}
    if(diverse.length>=limit)break;
  }
  const seen=new Set<string>();
  const unique=(group:YearLog[], source: OpponentSample['source'])=>group.filter(log=>{
    const key=hashFormation(log.playerFormation);if(seen.has(key))return false;seen.add(key);return true;
  }).slice(0,limit).map(log=>({formation:canonicalPlayerFormation(log.playerFormation),
    weights:isCurrentOutcome(log,options.controllers)?log.playerWeights:getDefaultPSOProfile(),weight:0,isOverclock:log.year===5,source}));
  const syntheticCount=Math.max(1,Math.round(limit*0.15));
  const synthetic:OpponentSample[]=[];
  for(let i=0,attempt=0;i<syntheticCount&&attempt<syntheticCount*8;attempt++){
    const formation=syntheticPlayerFormation(i%2===0?TEMPLATES[i%TEMPLATES.length]:Array.from({length:options.spaceCap},()=>rng.pick(UNIT_CLASS_IDS)),options.spaceCap,options.valorCap,rng,i);
    if(seen.has(hashFormation(formation)))continue;
    seen.add(hashFormation(formation));
    synthetic.push({formation,weights:getDefaultPSOProfile(),weight:0,isOverclock:options.year===5,source:'synthetic'});i++;
  }
  const groups=[{samples:unique(recent,'recent'),weight:0.45},{samples:unique(difficult,'difficult'),weight:0.20},{samples:unique(diverse,'diverse'),weight:0.20},{samples:synthetic,weight:0.15}]
    .filter(group=>group.samples.length>0);
  const activeWeight=groups.reduce((sum,group)=>sum+group.weight,0);
  const samples:OpponentSample[]=[];
  for(const group of groups) {
    const categoryWeight=group.weight/activeWeight;
    const take=Math.max(1,Math.round(limit*categoryWeight));
    for(const sample of group.samples.slice(0,take)) samples.push({...sample,weight:categoryWeight/Math.min(take,group.samples.length)});
  }
  if(!samples.length) samples.push({formation:syntheticPlayerFormation(TEMPLATES[5],options.spaceCap,options.valorCap,rng,0),weights:getDefaultPSOProfile(),weight:1,isOverclock:options.year===5});
  const sum=samples.reduce((total,item)=>total+item.weight,0); samples.forEach(item=>item.weight/=sum);
  return samples.slice(0,Math.max(1,limit));
}

export function sampleIntelligenceOpponents(
  options: OpponentArchiveOptions & { observedHistory?: readonly YearLog[]; opponentValorCap?: number; behavior?: PlayerBehaviorProfile; mode: LearningMode; improvedOpponentModel?: boolean },
  rng: SeededRNG,
  limit: number,
): OpponentSample[] {
  const valor = options.opponentValorCap ?? options.valorCap;
  const improved = options.improvedOpponentModel !== false;
  const recent = uniqueBattleRecords(improved ? [...options.trainingHistory, ...options.currentEpochLogs] : options.trainingHistory)
    .filter((log) => log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version && log.playerFormation.length > 0)
    .reverse();
  const difficult = recent.filter((log) => isCurrentOutcome(log, options.controllers) && log.winner === 'player')
    .sort((a, b) => b.playerRemainingHpPct - b.aiRemainingHpPct - (a.playerRemainingHpPct - a.aiRemainingHpPct));
  const diversity = new Map<string, YearLog>();
  for (const log of recent) {
    const archetype = archetypeFor(extractPattern(log.playerFormation, 'player'));
    if (!diversity.has(archetype)) diversity.set(archetype, log);
  }
  const sampled: OpponentSample[] = [];
  const seen = new Set<string>();
  const toSample = (log: YearLog, source: OpponentSample['source']): OpponentSample => ({
    formation: legalDeployment(log.playerFormation, 'player', options.spaceCap, valor)
      && (!improved || log.playerFormation.length >= options.spaceCap || log.playerFormation.length < (log.budget?.armyCapacity ?? getSpaceCapForYear(log.year)))
      ? canonicalPlayerFormation(log.playerFormation)
      : deployPattern(extractPattern(log.playerFormation, 'player'), 'player', options.spaceCap, valor, rng, log.year, improved),
    weights: isCurrentOutcome(log, options.controllers) ? log.playerWeights : getDefaultPSOProfile(),
    weight: 0,
    isOverclock: options.year === 5,
    source,
  });
  const accept = (sample: OpponentSample) => {
    const hash = hashFormation(sample.formation);
    if (seen.has(hash) || !legalDeployment(sample.formation, 'player', options.spaceCap, valor)) return false;
    sampled.push(sample);
    seen.add(hash);
    return true;
  };
  const historyGroup = (logs: YearLog[], source: OpponentSample['source'], weight: number) => ({
    weight, next: () => {
      const log = logs.shift();
      return log && toSample(log, source);
    },
  });
  const behavior = options.behavior;
  let stability = Math.max(0, Math.min(1, behavior?.predictability ?? 0));
  const diverse = [...diversity.values()];
  if (improved && recent.length) {
    const latest = extractPattern(recent[0].playerFormation, 'player');
    if (behavior && recent.length >= 2) {
      const shift = compositionDistance(latest, extractPattern(recent[1].playerFormation, 'player'));
      if (shift >= 0.5) stability *= 0.5;
      else if (shift <= 0.15) stability = Math.min(0.85, stability + 0.15);
    }
    const novelty = (log: YearLog) => {
      const pattern = extractPattern(log.playerFormation, 'player');
      return compositionDistance(latest, pattern) + 0.25 * Math.abs(latest.spread - pattern.spread);
    };
    diverse.sort((a, b) => novelty(b) - novelty(a));
  }
  const predict = options.mode === 'progression' && behavior && (improved
    ? behavior.sampleCount >= 2 && stability >= 0.25
    : behavior.confidence >= 0.55 && behavior.compositionChangeRate <= 0.6);
  const categoryWeights = opponentCategoryWeights(stability);
  if (improved && behavior) {
    categoryWeights.difficult *= 1 + 0.5 * Math.max(0, Math.min(1, behavior.difficultMatchupRate));
    categoryWeights.synthetic = Math.max(0.10, categoryWeights.synthetic);
  }
  const predictedWeight = improved ? (predict ? categoryWeights.recent * 0.25 : 0) : 0.15;
  const weights = improved
    ? { ...categoryWeights, recent: categoryWeights.recent - predictedWeight, predicted: predictedWeight }
    : { recent: 0.35, difficult: 0.25, predicted: 0.15, diverse: 0.15, synthetic: behavior && behavior.compositionChangeRate > 0.6 ? 0.30 : 0.10 };
  let prediction = 0;
  let synthetic = 0;
  const trainingOffset = rng.int(0, ARCHETYPES.length);
  const syntheticGroup = { weight: weights.synthetic,
    next: (): OpponentSample | undefined => {
      if (synthetic >= ARCHETYPES.length * 2) return undefined;
      if (improved && synthetic % 3 === 1) {
        const cls = UNIT_CLASS_IDS[(trainingOffset + Math.floor(synthetic++ / 3)) % UNIT_CLASS_IDS.length];
        const formation = syntheticPlayerFormation(Array<UnitClassId>(options.spaceCap).fill(cls), options.spaceCap, valor, rng, synthetic);
        return { formation, weights: getDefaultPSOProfile(), weight: 0, isOverclock: options.year === 5, source: 'synthetic' };
      }
      const fixture = benchmarkScenario('training', options.year, ARCHETYPES[(trainingOffset + synthetic) % ARCHETYPES.length], synthetic++);
      const formation = legalDeployment(fixture.playerFormation, 'player', options.spaceCap, valor)
        && fixture.playerFormation.length === options.spaceCap
        ? fixture.playerFormation : deployPattern(extractPattern(fixture.playerFormation, 'player'), 'player', options.spaceCap, valor, rng, synthetic);
      return { formation, weights: getDefaultPSOProfile(), weight: 0, isOverclock: fixture.isOverclock, source: 'synthetic' };
    } };
  const groups = [
    historyGroup([...recent], 'recent', weights.recent),
    historyGroup([...difficult], 'difficult', weights.difficult),
    { weight: weights.predicted, next: (): OpponentSample | undefined => predict && prediction < 2 && behavior ? {
      formation: deployPattern(behavior, 'player', options.spaceCap, valor, rng, prediction++, improved),
      weights: getDefaultPSOProfile(), weight: 0, isOverclock: options.year === 5, source: 'predicted',
    } : undefined },
    historyGroup(diverse, 'diverse', weights.diverse),
    syntheticGroup,
  ].map((group) => ({ ...group, chosen: 0 }));
  const initial = syntheticGroup.next();
  if (initial) accept(initial);
  groups[4].chosen = sampled.length;
  while (sampled.length < limit && groups.length) {
    groups.sort((a, b) => b.weight / (b.chosen + 1) - a.weight / (a.chosen + 1));
    const group = groups[0];
    const sample = group.next();
    if (!sample) groups.shift();
    else if (accept(sample)) group.chosen++;
  }
  const counts = new Map<OpponentSample['source'], number>();
  for (const row of sampled) counts.set(row.source, (counts.get(row.source) ?? 0) + 1);
  if (improved && counts.has('recent') && !counts.has('predicted')) weights.recent += weights.predicted;
  if (improved && counts.has('predicted') && !counts.has('recent')) weights.predicted += weights.recent;
  if (improved && options.observedHistory && counts.has('synthetic')) {
    const observed = [...counts.keys()].reduce((sum, source) => source === 'synthetic' ? sum : sum + weights[source!], 0);
    weights.synthetic = Math.max(weights.synthetic, observed);
  }
  const total = [...counts.keys()].reduce((sum, source) => sum + weights[source!], 0);
  for (const row of sampled) row.weight = weights[row.source!] / (total * counts.get(row.source)!);
  return sampled;
}

export function equalCategoryWeights(samples: OpponentSample[]){
  const counts = new Map<string|undefined,number>();
  for(const s of samples) counts.set(s.source,1+(counts.get(s.source)??0));
  return samples.map(s=>({...s,weight:1/(counts.size*counts.get(s.source)!)}));
}
