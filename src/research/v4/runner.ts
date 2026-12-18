import { getDefaultPSOProfile, COMBAT_RULES_VERSION } from '../../game/engine/classes';
import { BATTLEFIELD_CONFIG } from '../../game/engine/hex';
import { YEAR_SCHEDULE } from '../../game/engine/economy';
import { runBattleSimulation } from '../../game/engine/simulator';
import type { YearLog } from '../../game/engine/types';
import type { ControllerRunState, Policy } from '../core/types';
import { assertArmy, fixedArmy, seedFor } from '../core/protocol';
import { prepare, type Evidence } from '../runner/prepare';
import { arms, budgets, caps, check, plan, requirePilot, settings, type Arm, type Budget, type Role } from './design';
import { multiset, type Study } from './kit';

type Slot=ReturnType<typeof plan>[number];
type Histories=Record<string,ControllerRunState>;
export type State={live:Histories; locked:Histories};
export const empty=():State=>({live:{},locked:{}});
const fresh=():ControllerRunState=>({history:[],deployed:{},memory:{}});
export const stream=(namespace:string,runSeed:number,cp:number,role:Role,index:number,year:number)=>
  seedFor(namespace,runSeed,'prepare',cp,role,index,year);
export function controllersFor(arm:Arm) {
  return {player:'basic',ai:arms[arm].combat==='Basic'?'basic':'advanced'} as const;
}
const isSwitch=(cp:number)=>cp>1 && cp%25===1;
export function matchId(study:string,budget:Budget,run:number,cp:number,s:Slot) {
  return [study,budget,run,s.arm,cp,s.role,s.branch,s.index].join('/');
}
function select(study:Study,run:number,cp:number,budget:Budget,s:Slot,year:number,yearId:string,source:ControllerRunState) {
  const {spaceCap:size,winValorTotal:valor}=YEAR_SCHEDULE[year-1];
  const seed=stream(study.m.namespace,study.m.orders[run-1].runSeed,cp,s.role,s.index,year);
  const rows:Evidence={searches:[],trials:[],gaGenerations:[],psoIterations:[]};
  const screened:string[]=[];
  const arm=s.arm, meta=arms[arm];
  const state=structuredClone(source);
  check(state.history.every(h=>h.epoch<cp && study.allowed(h.year,h.playerFormation)),'Leaked history or reserve overlap');
  check(meta.weightSource==='PSO-tuned'||Object.keys(state.memory).length===0,'Unexpected tactical memory');
  const allowed=caps(arm,budget,s.branch);
  const start=performance.now();
  const {policy,memory}=prepare({
    controllerId:meta.controllerId,runIndex:run,epoch:cp,year,yearId,seed,size,valor,state,
    branchId:s.branch==='updating'?'adaptive':s.branch,controllers:controllersFor(arm),
    settings:{...settings,budget:study.m.configuration.budgets.find(b=>b.design===budget)!},
    panelGuard(army,source,stage) {
      const ok=study.allowed(year,army);
      if (!ok && source==='pool') screened.push(stage+'/'+multiset(army));
      return ok;
    },
  },rows);
  const searches=rows.searches.map(search=>{
    const trials=rows.trials.filter(t=>t.searchId===search.id);
    const mirrored=trials.filter(t=>t.side==='player').length;
    check(allowed[search.stage]===search.cap && search.used===trials.length && search.used<=search.cap &&
      search.validation<=32 && search.validation===trials.filter(t=>t.validation).length,'Stage cap or count mismatch');
    const rosters=new Set<string>();
    for (const t of trials) {
      const c=t.input.controllers!;
      check(c.player===(t.side==='player'?'advanced':'basic') &&
        c.ai===(t.side==='player'?'basic':controllersFor(arm).ai),'Incorrect controller in search');
      rosters.add(t.phase+'/'+multiset(t.input.playerFormation));
    }
    const result=search.outcome as {reason?:string;diagnostics?:{promotionAttempts?:{stage:string;reason:string;status:string}[]}};
    return {id:search.id,stage:search.stage,seed:search.seed,allowed:search.cap,consumed:search.used,
      validation:search.validation,validationCap:search.validationCap,cacheHits:search.cacheHits,mirrored,
      termination:search.termination,abandoned:!search.used||['deadline','cancelled','insufficient'].includes(search.termination??''),
      outcome:result.reason??result.diagnostics?.promotionAttempts??[],rosters:[...rosters],
      trialMs:trials.reduce((n,t)=>n+t.ms,0)};
  });
  check(searches.length===Number(!!allowed.ga)+Number(!!allowed.pso),'Missing optimizer stage');
  assertArmy(policy.formation,'ai',size,valor);
  return {policy, memory:meta.weightSource==='PSO-tuned'?memory:undefined,searches,screened,allowed,
    preparationSeed:seed,preparationMs:performance.now()-start,
    fallback:s.branch==='frozen'&&!state.deployed[year]?'No saved policy for this Year. Used the legal fixed army and default weights.':null};
}

export type Year=YearLog & {id:string;policy:Policy;memory?:ControllerRunState['memory'][number]} &
  Omit<ReturnType<typeof select>,'memory'|'policy'> & {combatMs:number};
export type Match=Slot & {id:string;run:number;sequence:number;budget:Budget;checkpoint:number;block:number;
  caseKey:string;profile:string;roster:string;strategy:string;years:Year[];score:string;win:boolean};
export type Part={study:string;run:number;checkpoint:number;matches:Match[];elapsedMs:number};
export function sourceFor(state:State,cp:number,budget:Budget,s:Slot) {
  const slot=budget+'/'+s.arm;
  if(s.branch==='updating'||isSwitch(cp)) return state.live[slot]??fresh();
  check(state.locked[slot],'Missing pre-switch snapshot');
  return state.locked[slot];
}
// Replaying the committed observations reconstructs both snapshots. Tests never
// mutate either snapshot, including when an observation finished earlier.
export function advance(state:State,part:Part):State {
  const live={...state.live};
  for(const match of part.matches) {
    if(match.role!=='observation') continue;
    check(match.branch==='updating' && match.arm!=='D','Illegal observation');
    const slot=match.budget+'/'+match.arm;
    const next=structuredClone(live[slot]??fresh());
    for (const y of match.years) {
      const {policy,memory,searches,allowed,screened,preparationSeed,preparationMs,combatMs,fallback,id,...log}=y;
      next.history.push(log);
      next.deployed[y.year]=policy;
      if (memory) next.memory[y.year]=memory;
    }
    live[slot]=next;
  }
  return {live,locked:isSwitch(part.checkpoint)?structuredClone(state.live):state.locked};
}

function play(study:Study,run:number,cp:number,budget:Budget,s:Slot,source:ControllerRunState):Match {
  const {m}=study;
  const id=matchId(m.namespace,budget,run,cp,s);
  const years:Year[]=[];
  let a=0,p=0,caseKey='',profile='';
  for(const {year,spaceCap,winValorTotal:valor,isOverclock} of YEAR_SCHEDULE) {
    const yearId=id+'/Y'+year;
    // Only the Year, abstract slot and prior observations go into preparation.
    const {memory,policy,...costs}=select(study,run,cp,budget,s,year,yearId,source);
    const external=study.resolve(run,cp,s.role,s.index,year);
    const {formation:playerFormation,seed}=external;
    caseKey=external.key;profile=external.profile;
    assertArmy(playerFormation,'player',spaceCap,valor);
    const playerWeights=getDefaultPSOProfile();
    const start=performance.now();
    const battle=runBattleSimulation({playerFormation,playerWeights,seed,isOverclock,
      aiFormation:policy.formation,aiWeights:policy.weights,controllers:controllersFor(s.arm),
      recordLogs:false,recordSnapshots:false,recordTelemetry:false});
    years.push({id:yearId,battleId:yearId,epoch:cp,year,seed,policy,...costs,combatMs:performance.now()-start,
      memory:s.role==='observation'?memory:undefined,
      budget:{armyCapacity:spaceCap,playerValor:valor,aiChips:valor},playerWeights,playerFormation,
      aiFormation:policy.formation,aiWeights:policy.weights,winner:battle.winner,durationMs:battle.durationMs,
      playerRemainingHpPct:battle.playerRemainingHpPct,aiRemainingHpPct:battle.aiRemainingHpPct,
      playerSurvivors:battle.playerSurvivors,aiSurvivors:battle.aiSurvivors,
      rulesVersion:COMBAT_RULES_VERSION,battlefieldVersion:BATTLEFIELD_CONFIG.version,
      formationBattlefieldVersion:BATTLEFIELD_CONFIG.version,combatPolicy:battle.combatPolicy});
    if(battle.winner==='ai') a++; else p++;
    if(a===3||p===3) break;
  }
  const roster=profile.split('-')[0];
  return {...s,id,budget,run,checkpoint:cp,sequence:m.orders[run-1].sequence,block:Math.ceil(cp/25),caseKey,
    profile,roster,strategy:roster[0],years,score:a+'-'+p,win:a===3};
}
export function checkpoint(study:Study,run:number,cp:number,state:State,onProgress?:(completed:number,total:number)=>void) {
  requirePilot(study.m);
  check(study.m.checkpoints.includes(cp)&&study.m.orders[run-1]?.run===run,'Outside manifest');
  const start=performance.now();
  const matches:Match[]=[];
  const jobs=budgets.flatMap(budget=>plan(budget,cp).map(s=>({budget,s})));
  for(const {budget,s} of jobs) {
    matches.push(play(study,run,cp,budget,s,sourceFor(state,cp,budget,s)));
    onProgress?.(matches.length,jobs.length);
  }
  const part={study:study.m.namespace,run,checkpoint:cp,matches,elapsedMs:performance.now()-start};
  validate(part,study,state);
  return part;
}
export function validate(part:Part,study:Study,state:State) {
  const {run,checkpoint:cp,matches}=part;
  check(part.study===study.m.namespace && study.m.orders[run-1]?.run===run && study.m.checkpoints.includes(cp),'Partition mismatch');
  let n=0;
  const pairs=new Map<string,string>();
  for(const budget of budgets) for(const s of plan(budget,cp)) {
    const m=matches[n++];
    const id=matchId(part.study,budget,run,cp,s);
    check(m?.id===id && m.budget===budget && m.run===run && m.checkpoint===cp && m.block===Math.ceil(cp/25) &&
      m.sequence===study.m.orders[run-1].sequence && m.arm===s.arm && m.role===s.role && m.index===s.index && m.branch===s.branch,'Missing or duplicate match '+id);
    let a=0,p=0;
    for(const [i,y] of m.years.entries()){
      const year=i+1;
      check(year<=5 && a<3 && p<3 && y.year===year && y.id===id+'/Y'+year && y.battleId===y.id && y.epoch===cp,'Invalid Year path');
      const c=study.resolve(run,cp,s.role,s.index,year);
      check(y.seed===c.seed && m.caseKey===c.key && m.profile===c.profile && m.roster===c.profile.split('-')[0] &&
        m.strategy===m.roster[0] && JSON.stringify(y.playerFormation)===JSON.stringify(c.formation),'External case mismatch');
      const {spaceCap,winValorTotal}=YEAR_SCHEDULE[i];
      assertArmy(y.aiFormation,'ai',spaceCap,winValorTotal);
      const same=(x:unknown,z:unknown)=>JSON.stringify(x)===JSON.stringify(z);
      const defaultWeights=getDefaultPSOProfile();
      check(same(y.combatPolicy?.controllers,controllersFor(m.arm)) && same(y.playerWeights,defaultWeights) &&
        same(y.policy,{formation:y.aiFormation,weights:y.aiWeights}) &&
        (arms[m.arm].weightSource==='PSO-tuned'||same(y.aiWeights,defaultWeights)) &&
        (!y.memory||s.role==='observation' && arms[m.arm].weightSource==='PSO-tuned'),'Policy mismatch');
      if(['R','D','P'].includes(s.arm)) check(same(y.aiFormation,fixedArmy(spaceCap,winValorTotal)),'Wrong fixed army');
      if(s.branch==='frozen'){
        const prior=sourceFor(state,cp,budget,s).deployed[year];
        check(Boolean(y.fallback)===!prior && same(y.policy,prior??{formation:fixedArmy(spaceCap,winValorTotal),weights:defaultWeights}),'Frozen policy mismatch');
      }
      const cap=caps(s.arm,budget,s.branch);
      check(same(y.allowed,cap) && y.preparationSeed===stream(part.study,study.m.orders[run-1].runSeed,cp,s.role,s.index,year),'Wrong cap or stream');
      check(y.searches.map(x=>x.stage).join()===Object.keys(cap).filter(k=>cap[k as keyof typeof cap]).join(),'Missing stage');
      for(const x of y.searches) check(x.id===y.id+'/'+x.stage && x.seed===seedFor(y.preparationSeed,x.stage) &&
        x.allowed===cap[x.stage] && x.consumed<=x.allowed && x.consumed>=x.validation && x.validation<=32 &&
        x.consumed-x.validation<=x.allowed-32 && x.validation>=0 && x.validationCap===32 &&
        x.mirrored<=x.consumed,'Invalid search ledger');
      check(y.winner==='ai'||y.winner==='player','Missing Year winner');
      if(y.winner==='ai') a++;else p++;
    }
    check((a===3||p===3)&&m.win===(a===3)&&m.score===a+'-'+p,'Invalid first-to-three score');
    if(m.role==='test'&&(m.arm==='R'||isSwitch(cp)&&m.branch!=='frozen')){
      const key=[budget,m.arm,m.index].join('/');
      const trace=JSON.stringify(m.years.map(y=>[y.policy,y.seed,y.winner,y.durationMs]));
      check(!pairs.has(key)||pairs.get(key)===trace,'Branch discrepancy '+id);
      pairs.set(key,trace);
    }
  }
  check(n===matches.length,'Extra match records');
}
