import { check, type Manifest } from './design';
import { sha } from './kit';
import { advance, empty, validate, type Part } from './runner';
import type { Study } from './kit';

export type Envelope<T>={digest:string;parent:string;data:T};
export async function seal<T>(data:T,parent=''):Promise<Envelope<T>>{
  return {digest:await sha(JSON.stringify([parent,data])),parent,data};
}
export async function open<T>(entry:Envelope<T>,parent=''){
  check(entry.parent===parent && (await seal(entry.data,parent)).digest===entry.digest,'Broken checkpoint chain or checksum');
  return entry.data;
}
export function slot(run:number,cp:number){return 'run-'+run+'-checkpoint-'+cp}
export async function restore(study:Study,run:number,read:(key:string)=>Promise<Envelope<Part>|undefined>,
  visit:(p:Part)=>void=()=>{}) {
  let parent=(await seal(study.m)).digest, state=empty(), completed=0,missing=false;
  for(const cp of study.m.checkpoints) {
    const entry=await read(slot(run,cp));
    if(!entry){missing=true;continue}
    check(!missing,'Checkpoint gap');
    const p=await open(entry,parent);
    check(p.run===run && p.checkpoint===cp,'Wrong checkpoint location');
    validate(p,study,state);
    state=advance(state,p);
    parent=entry.digest;completed++;
    visit(p);
  }
  return {state,parent,completed};
}
export function progress(m:Manifest,completed:number,ms:number,bytes:number) {
  const total=m.orders.length*m.checkpoints.length;
  const remaining=total-completed;
  return {completed,total,bytes,remainingBytes:completed?Math.ceil(bytes*remaining/completed):null,
    etaMs:completed?ms*remaining/completed/m.runtime.concurrency:null};
}
