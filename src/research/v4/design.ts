import { COMBAT_RULES_VERSION } from '../../game/engine/classes';
import { TACTICAL_POLICY_VERSION, TACTICAL_PROFILE_SCHEMA } from '../../game/engine/combat/controllerPolicy';
import { BATTLEFIELD_CONFIG } from '../../game/engine/hex';
import { YEAR_SCHEDULE } from '../../game/engine/economy';
import { buildBudgetAllocation, createExperimentPreset } from '../core/presets';
import { freeze } from '../core/protocol';
import type { ControllerConfigId } from '../core/types';

export const VERSION = 'mnm-experiment-v4-draft4';
export const BLOCKERS = ['Valor table approval pending', 'Reference backend qualification pending'] as const;
export const budgets = ['equal_total', 'equal_component'] as const;
export type Budget = typeof budgets[number];
export const primary = ['R','P','G','H'] as const;
export type Arm = typeof primary[number] | 'D' | 'F';
export type Role = 'observation' | 'test' | 'reserve';
export type Branch = 'updating' | 'frozen' | 'previous_history';
export const terms = 'Weighted Tactical Controller (WTC) scores decisions with class-specific weights. PSO tunes them before battle. During combat the weights stay fixed while decisions respond to the board.';
export const arms = freeze({
  R: { name:'Rule-based', combat:'Basic', weightSource:'N/A', controllerId:'rule_based' },
  D: { name:'WTC (default)', combat:'WTC', weightSource:'Default', controllerId:'rule_based' },
  P: { name:'PSO only', combat:'WTC', weightSource:'PSO-tuned', controllerId:'pso_only' },
  G: { name:'GA only', combat:'Basic', weightSource:'N/A', controllerId:'ga_only' },
  F: { name:'GA + WTC (default)', combat:'WTC', weightSource:'Default', controllerId:'ga_only' },
  H: { name:'GA–PSO', combat:'WTC', weightSource:'PSO-tuned', controllerId:'ga_pso' },
} as const);
export function condition(id:ControllerConfigId, role?:string) {
  if (role === 'diagnostic') return arms.D;
  return arms[({rule_based:'R',ga_only:'G',pso_only:'P',ga_pso:'H'} as const)[id]];
}
export function check(value:unknown, reason:string): asserts value {
  if (!value) throw Error(reason);
}
export const isPrimary = (arm:Arm) => arm !== 'D' && arm !== 'F';
export function caps(arm:Arm, budget:Budget, branch:Branch='updating') {
  check(arm !== 'F' || budget === 'equal_component', 'F requires equal component caps');
  const active = branch !== 'frozen';
  const b = buildBudgetAllocation(budget);
  return {
    ga: active ? arm === 'G' ? b.gaOnlyGa : arm === 'F' || arm === 'H' ? b.gaPsoGa : 0 : 0,
    pso: active ? arm === 'P' ? b.psoOnlyPso : arm === 'H' ? b.gaPsoPso : 0 : 0,
  };
}
export function plan(budget:Budget, checkpoint:number) {
  check(Number.isInteger(checkpoint) && checkpoint>=1 && checkpoint<=100,'Invalid checkpoint');
  const rows: {arm:Arm; role:Role; branch:Branch; index:number}[] = [];
  const active:Arm[] = [...primary,'D'];
  if(budget==='equal_component') active.push('F');
  for (const arm of active) {
    const add = (role:Role,index:number,branch:Branch='updating') => rows.push({arm,role,branch,index});
    if (arm!=='D') add('observation',1);
    for(let i=1;i<=4;i++) {
      add('test',i);
      if (isPrimary(arm) && checkpoint>25) {
        add('test',i,'frozen');
        add('test',i,'previous_history');
      }
      if (isPrimary(arm) && checkpoint%25===0) add('reserve',i);
    }
  }
  return rows;
}
export function accounting(budget:Budget) {
  const counts={observations:0,tests:0,controls:0,D:0,reserves:0,Fobservations:0,Ftests:0,total:0};
  for(let cp=1;cp<=100;cp++) for(const {arm,role,branch} of plan(budget,cp)) {
    counts.total+=32;
    counts[arm==='D'?'D':arm==='F'?role==='observation'?'Fobservations':'Ftests':
      role==='reserve'?'reserves':role==='observation'?'observations':branch==='updating'?'tests':'controls']+=32;
  }
  const comp = budget==='equal_component';
  check(Object.values(counts).join() === [12800,51200,76800,12800,2048,comp?3200:0,comp?12800:0,comp?171648:155648].join(),
    'Match count preflight failed');
  return counts;
}
const preset=createExperimentPreset('A_competitive');
export const settings=freeze({ga:preset.gaParams,pso:preset.psoParams,difficulty:preset.difficulty});
export type Runtime = { revision:string; digest:string; node:string; hardware:string; concurrency:number };
export type Order = {run:number; sequence:number; runSeed:number; order:string; blocks:string[]};
export const development='mnm-draft4-mock-v1';
export function manifest(runtime:Runtime, hashes:Record<string,string>, orders:Order[], namespace:string,
  mode:'pilot'|'proposal', runs=1) {
  check(Number.isInteger(runs) && runs>=1 && runs<=32,'Invalid matched run count');
  const pilot=mode==='pilot';
  check(pilot ? namespace===development : namespace!==development,'Wrong seed namespace');
  return freeze({protocol:VERSION, mode, excluded:pilot, namespace, runtime,
    backend:'typescript/reference', rules:COMBAT_RULES_VERSION, field:BATTLEFIELD_CONFIG.version,
    tacticalPolicy:TACTICAL_POLICY_VERSION, profile:TACTICAL_PROFILE_SCHEMA, tacticalRevision:3,
    hashes, orders:orders.slice(0,pilot?runs:32), checkpoints:pilot?[25,26]:Array.from({length:100},(_,i)=>i+1),
    configuration:{arms,settings,valor:YEAR_SCHEDULE.map(y=>y.winValorTotal),validationCap:32,
      bootstrap:10000,tests:4,blockLength:25, budgets:budgets.map(buildBudgetAllocation)},
    expected:budgets.map(accounting), blockers:BLOCKERS});
}
export type Manifest=ReturnType<typeof manifest>;
export function compatible(saved:Manifest, current:Manifest) {
  check(saved?.protocol===VERSION && current.protocol===VERSION,'Incompatible protocol. Open v3 archives with the v3 runner.');
  for (const key of Object.keys(current) as (keyof Manifest)[])
    check(JSON.stringify(saved[key])===JSON.stringify(current[key]),'Incompatible v4 '+key+'. Start a separate study.');
  check(Object.keys(saved).length===Object.keys(current).length,'Unknown manifest fields');
}
export function requirePilot(m:Manifest) {
  check(m.protocol===VERSION && m.excluded && m.mode==='pilot' && m.namespace===development,
    'Official collection blocked. '+BLOCKERS.join('. '));
}
