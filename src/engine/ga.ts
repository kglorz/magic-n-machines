import { CLASS_DEFS, COMBAT_RULES_VERSION, UNIT_CLASS_IDS, getDefaultPSOProfile, type SynergyTag } from './classes';
import { getInvestedValor } from './economy';
import { getTeamHexes, hexDistance, hexKey, hexNeighbors, isHexInTeamZone } from './hex';
import { scoreBattleForTeam } from './fitness';
import { SeededRNG, makeSeedList } from './rng';
import { runBattleSimulation } from './simulator';
import { AxialCoord, ClassPSOProfile, Difficulty, GAProgress, GAResultPayload, PlacedUnit, Tier, UnitClassId, YearLog } from './types';

export interface GARunOptions {
  epoch: number; year: number; spaceCap: number; valorCap: number; difficulty: Difficulty;
  currentEpochLogs: readonly YearLog[]; trainingHistory: readonly YearLog[]; aiWeights: ClassPSOProfile;
  seed: number; onProgress?: (progress: GAProgress) => void;
}

interface Individual { units: PlacedUnit[]; fitness: number; winRate: number; hash: string; }
interface OpponentSample { formation: PlacedUnit[]; weights: ClassPSOProfile; weight: number; isOverclock: boolean; }
function isLegalFormation(units:readonly PlacedUnit[],team:'player'|'ai',spaceCap:number,valorCap:number):boolean {
  const cells=new Set(units.map(unit=>hexKey(unit.q,unit.r)));
  return units.length>0&&units.length<=spaceCap&&cells.size===units.length&&getInvestedValor(units)<=valorCap&&
    units.every(unit=>isHexInTeamZone(unit.q,unit.r,team));
}

export function getDifficultyParams(difficulty: Difficulty) {
  if (difficulty === 'easy') return { popSize: 10, generations: 4, seedsPerOpponent: 2, runPso: false, psoIterations: 0, timeBudgetMs: 2000 };
  if (difficulty === 'hard') return { popSize: 28, generations: 14, seedsPerOpponent: 3, runPso: true, psoIterations: 8, timeBudgetMs: 4800 };
  return { popSize: 20, generations: 10, seedsPerOpponent: 2, runPso: true, psoIterations: 5, timeBudgetMs: 3000 };
}

export function hashFormation(units: readonly PlacedUnit[]): string {
  return [...units].sort((a,b) => a.q-b.q || a.r-b.r || a.classId.localeCompare(b.classId) || a.tier-b.tier)
    .map(u => `${u.classId}:${u.tier}:${u.q},${u.r}`).join('|');
}

const aiHexes = getTeamHexes('ai');
const playerHexes = getTeamHexes('player');
const frontBack = (h: AxialCoord) => h.r;
const AI_FRONT_BACK_SPLIT=(Math.min(...aiHexes.map(h=>h.r))+Math.max(...aiHexes.map(h=>h.r)))/2;
const AI_FLANK_SPLIT=(Math.min(...aiHexes.map(h=>h.q))+Math.max(...aiHexes.map(h=>h.q)))/2;
const PLAYER_FRONT_BACK_SPLIT=(Math.min(...playerHexes.map(h=>h.r))+Math.max(...playerHexes.map(h=>h.r)))/2;
function nearestFree(q: number, r: number, occupied: Set<string>, rng: SeededRNG): {q:number;r:number} | undefined {
  const free = aiHexes.filter(h => !occupied.has(hexKey(h.q,h.r)));
  free.sort((a,b) => hexDistance(a,{q,r})-hexDistance(b,{q,r}) || a.r-b.r || a.q-b.q);
  if (!free.length) return undefined;
  const d = hexDistance(free[0],{q,r});
  const tied = free.filter(h=>hexDistance(h,{q,r})===d);
  return tied.length > 1 ? rng.pick(tied) : free[0];
}

export function repairFormation(raw: readonly PlacedUnit[], spaceCap: number, valorCap: number, rng: SeededRNG): PlacedUnit[] {
  const cap = Math.max(1, Math.min(spaceCap, aiHexes.length));
  const units = raw.slice(0, cap).map(u=>({...u}));
  const used = new Set<string>();
  for (const u of units) {
    const key=hexKey(u.q,u.r);
    if (!isHexInTeamZone(u.q,u.r,'ai') || used.has(key)) {
      const spot=nearestFree(u.q,u.r,used,rng);
      if (spot) {u.q=spot.q;u.r=spot.r;}
    }
    used.add(hexKey(u.q,u.r));
  }
  while(units.length<cap) {
    const spot=nearestFree(4,4,used,rng); if(!spot) break;
    used.add(hexKey(spot.q,spot.r));
    const affinity = units.length && rng.chance(0.45) ? CLASS_DEFS[units[units.length-1].classId].tags : [];
    const matches=UNIT_CLASS_IDS.filter(c=>affinity.some(t=>CLASS_DEFS[c].tags.includes(t)));
    units.push({id:'',classId:matches.length?rng.pick(matches):rng.pick(UNIT_CLASS_IDS),tier:1,q:spot.q,r:spot.r});
  }
  while(getInvestedValor(units)>valorCap) {
    const upgraded=units.filter(u=>u.tier>1);
    if(!upgraded.length) break;
    // Downgrade least-supported units first; deterministic tie by ID/position.
    upgraded.sort((a,b)=>a.tier-b.tier || a.r-b.r || a.q-b.q);
    upgraded[0].tier=(upgraded[0].tier-1) as Tier;
  }
  return units.sort((a,b)=>a.q-b.q||a.r-b.r||a.classId.localeCompare(b.classId)||a.tier-b.tier)
    .map((u,i)=>({...u,id:`ai_u_${i+1}`}));
}

function placeClasses(classes: UnitClassId[], spaceCap: number, valorCap: number, rng: SeededRNG, variant=0): PlacedUnit[] {
  const count=Math.max(1,Math.min(spaceCap,classes.length,aiHexes.length));
  const hexes=[...aiHexes].sort((a,b)=>frontBack(a)-frontBack(b)||a.q-b.q||a.r-b.r);
  if(variant%2) hexes.reverse();
  const occupied=new Set<string>();
  const units=classes.slice(0,count).map((cls,i)=>{
    // Tanks forward, fragile/ranged units behind; alternate sides to preserve spatial diversity.
    const isFront=cls==='knight'||cls==='barbarian';
    const roleHexes=hexes.filter(h=>isFront?h.r<=AI_FRONT_BACK_SPLIT:h.r>AI_FRONT_BACK_SPLIT);
    const candidates=roleHexes.filter(h=>!occupied.has(hexKey(h.q,h.r)));
    const available=candidates.length?candidates:hexes.filter(h=>!occupied.has(hexKey(h.q,h.r)));
    const spot=available[(i*3+variant)%Math.max(1,available.length)]??hexes[i];
    occupied.add(hexKey(spot.q,spot.r));
    return {id:'',classId:cls,tier:1 as Tier,q:spot.q,r:spot.r};
  });
  let remaining=valorCap;
  while(remaining>=2) {
    const options=units.filter(u=>(u.tier===1&&remaining>=2)||(u.tier===2&&remaining>=3));
    if(!options.length) break;
    const target=rng.pick(options); const cost=target.tier===1?2:3;
    target.tier=(target.tier+1) as Tier; remaining-=cost;
  }
  return repairFormation(units,spaceCap,valorCap,rng);
}

const TEMPLATES: UnitClassId[][] = [
  ['knight','knight','barbarian'], ['knight','mage','mage'], ['barbarian','assassin','archer'],
  ['archer','archer','mage'], ['knight','barbarian','archer','mage'], ['knight','barbarian','assassin','archer','mage'],
];
const tags: SynergyTag[]=['vanguard','dominion','skirmisher','precision','artillery'];
function synergyFormation(space:number,valor:number,rng:SeededRNG,variant:number):PlacedUnit[] {
  const tag=tags[variant%tags.length];
  const matching=UNIT_CLASS_IDS.filter(c=>CLASS_DEFS[c].tags.includes(tag));
  const classes:UnitClassId[]=[];
  while(classes.length<Math.min(3,space)) classes.push(matching[classes.length%matching.length]);
  while(classes.length<space) classes.push(rng.pick(UNIT_CLASS_IDS));
  return placeClasses(classes,space,valor,rng,variant);
}
function randomFormation(space:number,valor:number,rng:SeededRNG):PlacedUnit[] {
  const classes=Array.from({length:space},()=>rng.pick(UNIT_CLASS_IDS));
  return placeClasses(classes,space,valor,rng,rng.int(0,12));
}
function canonicalPlayerFormation(units:readonly PlacedUnit[]):PlacedUnit[] {
  return [...units].sort((a,b)=>a.q-b.q||a.r-b.r||a.classId.localeCompare(b.classId)||a.tier-b.tier)
    .map((unit,index)=>({...unit,id:`p_archive_${index+1}`}));
}
function syntheticPlayerFormation(classes:UnitClassId[],spaceCap:number,valorCap:number,rng:SeededRNG,variant:number):PlacedUnit[] {
  const count=Math.max(1,Math.min(spaceCap,classes.length,playerHexes.length));
  const hexes=[...playerHexes].sort((a,b)=>b.r-a.r||a.q-b.q||a.r-b.r);
  if(variant%2)hexes.reverse();
  const used=new Set<string>();
  const units=classes.slice(0,count).map((classId,index)=>{
    const front=classId==='knight'||classId==='barbarian';
    const candidates=hexes.filter(h=>front?h.r>=PLAYER_FRONT_BACK_SPLIT:h.r<PLAYER_FRONT_BACK_SPLIT);
    const ordered=candidates.length?candidates:hexes;
    const available=ordered.filter(h=>!used.has(hexKey(h.q,h.r)));
    const spot=available[(index*2+variant)%Math.max(1,available.length)]??hexes.find(h=>!used.has(hexKey(h.q,h.r)))!;
    used.add(hexKey(spot.q,spot.r));
    return {id:'',classId,tier:1 as Tier,q:spot.q,r:spot.r};
  });
  let remaining=valorCap;
  while(remaining>=2){const candidates=units.filter(u=>(u.tier===1&&remaining>=2)||(u.tier===2&&remaining>=3));if(!candidates.length)break;const unit=rng.pick(candidates);const cost=unit.tier===1?2:3;unit.tier=(unit.tier+1) as Tier;remaining-=cost;}
  // Fill any slots not covered by the template and guarantee distinct legal player-side hexes.
  while(units.length<count){const spot=playerHexes.find(h=>!used.has(hexKey(h.q,h.r)));if(!spot)break;used.add(hexKey(spot.q,spot.r));units.push({id:'',classId:rng.pick(UNIT_CLASS_IDS),tier:1,q:spot.q,r:spot.r});}
  let index=0;
  return units.sort((a,b)=>a.q-b.q||a.r-b.r||a.classId.localeCompare(b.classId)||a.tier-b.tier).map(unit=>({...unit,id:`p_spar_${++index}`}));
}

function buildOpponentArchive(options:GARunOptions, rng:SeededRNG, limit:number):OpponentSample[] {
  const all=[...options.trainingHistory,...options.currentEpochLogs].filter(l=>
    l.rulesVersion===COMBAT_RULES_VERSION&&isLegalFormation(l.playerFormation,'player',options.spaceCap,options.valorCap)
  );
  const recent=options.currentEpochLogs.filter(l=>all.includes(l)).slice(-limit);
  const historical=all.filter(l=>!recent.includes(l));
  const difficult=historical.filter(l=>l.winner==='player').sort((a,b)=>b.playerRemainingHpPct-a.playerRemainingHpPct).slice(0,limit);
  const diverse:YearLog[]=[]; const signatures=new Set<string>();
  for(const l of [...historical].reverse()) {
    const sig=[...new Set(l.playerFormation.map(u=>u.classId))].sort().join(',');
    if(!signatures.has(sig)){signatures.add(sig);diverse.push(l);}
    if(diverse.length>=limit)break;
  }
  const seen=new Set<string>();
  const unique=(group:YearLog[])=>group.filter(log=>{
    const key=hashFormation(log.playerFormation);if(seen.has(key))return false;seen.add(key);return true;
  }).slice(0,limit).map(log=>({formation:canonicalPlayerFormation(log.playerFormation),weights:log.playerWeights,weight:0,isOverclock:log.year===5}));
  const syntheticCount=Math.max(1,Math.round(limit*0.15));
  const synthetic:OpponentSample[]=[];
  for(let i=0,attempt=0;i<syntheticCount&&attempt<syntheticCount*8;attempt++){
    const formation=syntheticPlayerFormation(i%2===0?TEMPLATES[i%TEMPLATES.length]:Array.from({length:options.spaceCap},()=>rng.pick(UNIT_CLASS_IDS)),options.spaceCap,options.valorCap,rng,i);
    if(seen.has(hashFormation(formation)))continue;
    seen.add(hashFormation(formation));
    synthetic.push({formation,weights:getDefaultPSOProfile(),weight:0,isOverclock:options.year===5});i++;
  }
  const groups=[{samples:unique(recent),weight:0.45},{samples:unique(difficult),weight:0.20},{samples:unique(diverse),weight:0.20},{samples:synthetic,weight:0.15}]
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

function crossover(a:PlacedUnit[],b:PlacedUnit[],space:number,valor:number,rng:SeededRNG):PlacedUnit[] {
  const mode=rng.next(); let units:PlacedUnit[];
  if(mode<0.4) {
    units=[...a.filter(u=>u.r<=AI_FRONT_BACK_SPLIT),...b.filter(u=>u.r>AI_FRONT_BACK_SPLIT)];
  } else if(mode<0.65) {
    units=[...a.filter(u=>u.q<=AI_FLANK_SPLIT),...b.filter(u=>u.q>AI_FLANK_SPLIT)];
  } else if(mode<0.9) {
    const tag=tags[rng.int(0,tags.length)];
    units=[...a.filter(u=>CLASS_DEFS[u.classId].tags.includes(tag)),...b.filter(u=>!CLASS_DEFS[u.classId].tags.includes(tag))];
  } else {
    const cut=rng.int(1,Math.max(2,Math.min(a.length,b.length)));
    units=[...a.slice(0,cut),...b.slice(cut)];
  }
  const unique=new Map<string,PlacedUnit>();
  units.forEach(u=>{const k=`${u.classId}:${u.q},${u.r}`;if(!unique.has(k))unique.set(k,{...u});});
  return repairFormation([...unique.values()],space,valor,rng);
}

function mutate(input:PlacedUnit[],space:number,valor:number,rng:SeededRNG):PlacedUnit[] {
  const a=input.map(u=>({...u})); if(!a.length)return randomFormation(space,valor,rng);
  const roll=rng.next(); const target=rng.pick(a);
  if(roll<.20) {
    const used=new Set(a.filter(u=>u!==target).map(u=>hexKey(u.q,u.r))); const n=nearestFree(target.q,target.r,used,rng); if(n){target.q=n.q;target.r=n.r;}
  } else if(roll<.35) {
    if(a.length>1){const other=rng.pick(a.filter(u=>u!==target));[target.q,other.q]=[other.q,target.q];[target.r,other.r]=[other.r,target.r];}
  } else if(roll<.50) {
    target.classId=rng.pick(UNIT_CLASS_IDS.filter(c=>c!==target.classId));
  } else if(roll<.65) {
    const transfers=a.flatMap(d=>a.filter(r=>r!==d&&d.tier>1&&r.tier<3&&
      (d.tier===3?3:2)===(r.tier===2?3:2)).map(r=>({donor:d,recipient:r})));
    if(transfers.length){const {donor,recipient}=rng.pick(transfers);donor.tier=(donor.tier-1) as Tier;recipient.tier=(recipient.tier+1) as Tier;}
  } else if(roll<.80) {
    const missing=tags.find(t=>a.filter(u=>CLASS_DEFS[u.classId].tags.includes(t)).length<2);
    if(missing){
      const recipients=a.filter(unit=>!CLASS_DEFS[unit.classId].tags.includes(missing));
      const pool=UNIT_CLASS_IDS.filter(c=>CLASS_DEFS[c].tags.includes(missing));
      if(recipients.length)rng.pick(recipients).classId=rng.pick(pool);
    }
  } else if(roll<.90) {
    const group=a.filter(unit=>hexDistance(unit,target)<=1);
    const groupSet=new Set(group);
    const occupied=new Set(a.filter(unit=>!groupSet.has(unit)).map(unit=>hexKey(unit.q,unit.r)));
    const dq=rng.int(-1,2),dr=rng.int(-1,2);
    const canMove=group.every(unit=>isHexInTeamZone(unit.q+dq,unit.r+dr,'ai')&&!occupied.has(hexKey(unit.q+dq,unit.r+dr)));
    if(canMove)group.forEach(unit=>{unit.q+=dq;unit.r+=dr;});
  } else target.tier=(target.tier===3?1:target.tier+1) as Tier;
  return repairFormation(a,space,valor,rng);
}

export function runGeneticAlgorithm(options:GARunOptions):GAResultPayload {
  const start=performance.now(); const params=getDifficultyParams(options.difficulty); const rng=new SeededRNG(options.seed);
  const opponents=buildOpponentArchive(options,rng,options.difficulty==='hard'?10:options.difficulty==='normal'?6:3);
  const classAppearances:Record<UnitClassId,number>={knight:0,barbarian:0,assassin:0,archer:0,mage:0};
  const tierSum:Record<UnitClassId,number>={knight:0,barbarian:0,assassin:0,archer:0,mage:0};
  let battlesSimulated=0,evaluationRequests=0,cacheHits=0,cacheMisses=0,uniqueFormationsEvaluated=0;
  let finalistEvaluations=0;
  const cache=new Map<string,{fitness:number;won:boolean}>(); const fitnessHistory:number[]=[];
  const evaluatedFormations=new Set<string>();
  const seedSet=makeSeedList(options.seed+4049,3);
  const deadline=start+params.timeBudgetMs; let cutoff=false;
  const evaluate=(ind:Individual,opponentIndices:number[],seedsPerOpponent:number):{fitness:number;winRate:number}|null=>{
    let f=0,w=0,weightTotal=0;
    for(const oi of opponentIndices) {
      const opp=opponents[oi]; weightTotal+=opp.weight;
      for(let si=0;si<seedsPerOpponent;si++) {
        if(performance.now()>=deadline){cutoff=true;return null;}
        const seed=seedSet[si]+oi*1009; evaluationRequests++;
        const key=[ind.hash,hashFormation(opp.formation),JSON.stringify(opp.weights),JSON.stringify(options.aiWeights),seed,opp.isOverclock,COMBAT_RULES_VERSION].join('~');
        let outcome=cache.get(key);
        if(outcome){cacheHits++;}else{
          cacheMisses++;const result=runBattleSimulation({playerFormation:opp.formation,aiFormation:ind.units,playerWeights:opp.weights,aiWeights:options.aiWeights,seed,isOverclock:opp.isOverclock,recordSnapshots:false,recordLogs:false});
          battlesSimulated++;outcome=scoreBattleForTeam(result,'ai');cache.set(key,outcome);if(cache.size>12000)cache.delete(cache.keys().next().value as string);
        }
        f+=outcome.fitness*opp.weight/seedsPerOpponent;w+=outcome.won?opp.weight/seedsPerOpponent:0;
      }
    }
    if(opponentIndices.length>0){f/=weightTotal;w/=weightTotal;}
    return {fitness:f,winRate:w};
  };
  const evaluateBatch=(batch:Individual[],opponentIndices:number[],seedsPerOpponent:number):boolean=>{
    const scores:Array<{individual:Individual;score:{fitness:number;winRate:number}}>=[];
    for(const individual of batch){const score=evaluate(individual,opponentIndices,seedsPerOpponent);if(!score)return false;scores.push({individual,score});}
    scores.forEach(({individual,score})=>{individual.fitness=score.fitness;individual.winRate=score.winRate;evaluatedFormations.add(individual.hash);});
    uniqueFormationsEvaluated=evaluatedFormations.size;return true;
  };
  const count=params.popSize;
  const quotas=[count*.35,count*.25,count*.20,count*.20];
  const sourceCounts=quotas.map(Math.floor);
  let unassigned=count-sourceCounts.reduce((sum,n)=>sum+n,0);
  const remainders=quotas.map((quota,index)=>({index,remainder:quota-sourceCounts[index]})).sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for(let i=0;i<unassigned;i++)sourceCounts[remainders[i].index]++;
  const [nSynergy,nTemplate,nElite,nRandom]=sourceCounts;
  const population:Individual[]=[];
  const push=(units:PlacedUnit[])=>population.push({units,fitness:0,winRate:0,hash:hashFormation(units)});
  for(let i=0;i<nSynergy&&population.length<count;i++)push(synergyFormation(options.spaceCap,options.valorCap,rng,i));
  for(let i=0;i<nTemplate&&population.length<count;i++)push(placeClasses(TEMPLATES[i%TEMPLATES.length],options.spaceCap,options.valorCap,rng,i));
  const elites=options.trainingHistory.filter(l=>l.rulesVersion===COMBAT_RULES_VERSION&&l.winner==='ai'&&isLegalFormation(l.aiFormation,'ai',options.spaceCap,options.valorCap))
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
  let best:Individual|undefined;let generationsRun=0;let parentPool:Individual[]=[];
  const spreadOpponentIndices=(requested:number)=>{
    const amount=Math.min(requested,opponents.length);
    if(amount<=1)return [0];
    return Array.from({length:amount},(_,index)=>Math.round(index*(opponents.length-1)/(amount-1)));
  };
  for(let gen=1;gen<=params.generations;gen++){
    const screenOpponents=spreadOpponentIndices(2);
    if(!evaluateBatch(population,screenOpponents,1))break;
    population.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const refineCount=Math.min(population.length,options.difficulty==='hard'?12:options.difficulty==='normal'?8:4);
    const refinement=population.slice(0,refineCount);
    if(!evaluateBatch(refinement,spreadOpponentIndices(4),Math.min(2,params.seedsPerOpponent)))break;
    refinement.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const finalCount=Math.min(refinement.length,options.difficulty==='hard'?4:options.difficulty==='normal'?3:2);
    parentPool=refinement.map(c=>({...c,units:c.units.map(u=>({...u}))}));
    const finalists=refinement.slice(0,finalCount);
    if(!evaluateBatch(finalists,opponents.map((_,index)=>index),params.seedsPerOpponent))break;
    finalists.sort((a,b)=>b.winRate-a.winRate||b.fitness-a.fitness);
    const generationBest={...finalists[0],units:finalists[0].units.map(u=>({...u}))};
    if(!best||generationBest.winRate>best.winRate||(generationBest.winRate===best.winRate&&generationBest.fitness>best.fitness))best=generationBest;
    generationsRun=gen;fitnessHistory.push(best.fitness);
    finalistEvaluations+=finalists.length;
    finalists.forEach(c=>c.units.forEach(u=>{classAppearances[u.classId]++;tierSum[u.classId]+=u.tier;}));
    options.onProgress?.({generation:gen,totalGenerations:params.generations,bestFitness:best.fitness,fitnessHistory:[...fitnessHistory],battlesSimulated,elapsedMs:Math.round(performance.now()-start),done:false,statusText:`Generation ${gen}/${params.generations} · ${battlesSimulated} trial battles`});
    if(gen>=params.generations)break;
    if(performance.now()>=deadline){cutoff=true;break;}
    const next:Individual[]=[...finalists.slice(0,2).map(c=>({...c,units:c.units.map(u=>({...u}))}))];
    const select=()=>{let chosen=parentPool[rng.int(0,parentPool.length)];for(let t=1;t<3;t++){const c=parentPool[rng.int(0,parentPool.length)];if(c.winRate>chosen.winRate||(c.winRate===chosen.winRate&&c.fitness>chosen.fitness))chosen=c;}return chosen;};
    while(next.length<count){const a=select(),b=select();let units=rng.chance(.75)?crossover(a.units,b.units,options.spaceCap,options.valorCap,rng):a.units.map(u=>({...u}));if(rng.chance(.70))units=mutate(units,options.spaceCap,options.valorCap,rng);next.push({units,fitness:0,winRate:0,hash:hashFormation(units)});}
    population.splice(0,population.length,...next);
  }
  // If no generation completed, return a legal fallback and mark that there was no comparable evaluation.
  if(!best){const fallback=population[0]??{units:randomFormation(options.spaceCap,options.valorCap,rng),fitness:0,winRate:0,hash:''};best={...fallback,fitness:0,winRate:0};}
  if(generationsRun<params.generations&&performance.now()>=deadline)cutoff=true;
  const elapsedMs=Math.round(performance.now()-start);
  options.onProgress?.({generation:generationsRun,totalGenerations:params.generations,bestFitness:best.fitness,fitnessHistory:[...fitnessHistory],battlesSimulated,elapsedMs,done:true,statusText:`Compiled legal formation after ${generationsRun} generations`});
  return {formation:best.units,fitness:best.fitness,winRate:best.winRate,fitnessHistory,generationsRun,battlesSimulated,elapsedMs,classAppearances,tierSum,candidateCount:finalistEvaluations,uniqueFormationsEvaluated,evaluationRequests,cacheHits,cacheMisses,cutoffReason:cutoff?'deadline':'completed'};
}
