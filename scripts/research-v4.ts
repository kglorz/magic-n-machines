import { fork } from 'node:child_process';
import { cpus, arch, platform, totalmem } from 'node:os';
import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, readdirSync,
  renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { researchSource } from './research-source.mjs';
import { auditKit, pinned, sha, type Files } from '../src/research/v4/kit';
import { compatible, check, requirePilot, type Manifest } from '../src/research/v4/design';
import { open, progress, restore, seal, slot, type Envelope } from '../src/research/v4/journal';
import { advance, checkpoint, type Part } from '../src/research/v4/runner';

const script=fileURLToPath(import.meta.url);
const [command,...args]=process.argv.slice(2);
function flag(key:string,defaultValue:string) {
  const i=args.indexOf('--'+key);
  return i<0?defaultValue:args[i+1];
}
const root=resolve(flag('out','build/draft4-smoke'));
const at=(key:string)=>join(root,key);
const read=<T>(name:string):T=>JSON.parse(readFileSync(at(name),'utf8'));
const filename=(key:string)=>key+'.json.gz';
function load(key:string):Envelope<Part>|undefined {
  const path=at(filename(key));
  return existsSync(path)?JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')):undefined;
}
// Write and flush a sibling temporary file. Link publishes without replacing
// another writer's immutable checkpoint. Only derived reports can be replaced.
export function writeAtomic(path:string,bytes:Uint8Array|string,replace=false) {
  const tmp=path+'.'+process.pid+'.partial';
  const fd=openSync(tmp,'w');
  try { writeFileSync(fd,bytes);fsyncSync(fd) } finally {closeSync(fd)}
  if(replace) renameSync(tmp,path);
  else {
    try { linkSync(tmp,path) } finally { unlinkSync(tmp) }
  }
}
async function main(){
  check(['dry-run','pilot','resume','verify'].includes(command),'Use dry-run, pilot, resume or verify. Official collection is blocked.');
  for(let i=0;i<args.length;i+=2) check(['--runs','--jobs','--out','--stop-after'].includes(args[i]) &&
    args[i+1]&&!args[i+1].startsWith('--'),'Invalid option '+args[i]);
  const files=Object.fromEntries(Object.keys(pinned).map(f=>[f,readFileSync('src/research/v4/kit/'+f,'utf8')])) as Files;
  const kit=await auditKit(files);
  const source=researchSource();
  const digest=await sha(JSON.stringify([source.runtime,...['design','kit','runner','journal'].map(f=>
    readFileSync('src/research/v4/'+f+'.ts','utf8')),readFileSync(script,'utf8')]));
  const saved=command==='resume'||command==='verify'||process.send
    ? await open(read<Envelope<Manifest>>('manifest.json')):undefined;
  const count=Number(flag('runs',String(saved?.orders.length??1)));
  const concurrency=Number(flag('jobs',String(saved?.runtime.concurrency??1)));
  const stop=Number(flag('stop-after','100'));
  check(Number.isInteger(concurrency)&&concurrency>0&&concurrency<=count && Number.isInteger(stop)&&stop>0,'Invalid concurrency or stop limit');
  const runtime={revision:source.revision,digest,node:process.version,
    hardware:[platform(),arch(),cpus()[0]?.model,cpus().length,totalmem()].join('/'),concurrency};
  const proposal=kit.proposal(runtime);
  if(command==='dry-run') {
    console.log(JSON.stringify({audit:kit.summary,manifest:proposal},null,2));return;
  }
  const study=kit.pilot(runtime,count);
  const {m}=study;
  requirePilot(m);
  if(saved) compatible(saved,m);
  else {
    mkdirSync(root,{recursive:true});
    check(readdirSync(root).every(s=>s.endsWith('.partial')),'Use resume or select an empty output directory');
    writeAtomic(at('manifest.json'),JSON.stringify(await seal(m)));
  }
  async function collect(run:number){
    let {state,parent,completed}=await restore(study,run,async key=>load(key));
    for(const cp of m.checkpoints.slice(completed,stop)) {
      const part=checkpoint(study,run,cp,state,(done,total)=>{
        if(done%5===0)console.log('Excluded pilot',run,cp,done+'/'+total,'uncommitted');
      });
      const entry=await seal(part,parent);
      writeAtomic(at(filename(slot(run,cp))),gzipSync(JSON.stringify(entry)));
      state=advance(state,part);
      parent=entry.digest;
      console.log('Committed',run,cp,part.matches.length,'matches',Math.round(part.elapsedMs),'ms');
    }
  }
  if(process.send) {
    const run=Number(process.env.MNM_DRAFT4_RUN);
    check(m.orders.some(o=>o.run===run)&&command!=='verify','Invalid run worker');
    await collect(run);return;
  }
  if(command!=='verify') {
    for(const name of readdirSync(root)) if(/^(manifest\.json|run-\d+-checkpoint-\d+\.json\.gz|report\.json)\.\d+\.partial$/.test(name))
      unlinkSync(at(name));
    const queue=m.orders.map(o=>o.run);
    await Promise.all(Array.from({length:concurrency},async()=>{
      while(queue.length) {
        const run=queue.shift()!;
        if(concurrency===1) await collect(run);
        else await new Promise<void>((done,fail)=>{
          const child=fork(script,[command,...args],{env:{...process.env,MNM_DRAFT4_RUN:String(run)}});
          child.once('error',fail);
          child.once('exit',code=>code===0?done():fail(Error('Run '+run+' exited '+code)));
        });
      }
    }));
  }
  const parts:Part[]=[];
  let bytes=0;
  for(const o of m.orders) await restore(study,o.run,async key=>{
    const entry=load(key);
    if(entry) bytes+=statSync(at(filename(key))).size;
    return entry;
  },p=>parts.push(p));
  check(readdirSync(root).filter(n=>n.endsWith('.json.gz')).length===parts.length,'Unexpected partition');
  const {report,independentCheck}=await import('../src/research/v4/report');
  const status=progress(m,parts.length,parts.reduce((n,p)=>n+p.elapsedMs,0),bytes);
  const result={manifest:await sha(JSON.stringify(m)),status,report:report(parts,m)};
  independentCheck(result.report,parts);
  if(command==='verify') {
    check(parts.length===status.total,'Incomplete pilot. Resume before verification.');
    check(JSON.stringify(read('report.json'))===JSON.stringify(result),'Report differs from committed checkpoint evidence');
    console.log('Verified checkpoint chain, matched inputs, outcome counts and exported summaries');
  } else writeAtomic(at('report.json'),JSON.stringify(result,null,2),true);
  console.log(JSON.stringify(status));
}
main().catch(e=>{console.error(e);process.exitCode=1});
