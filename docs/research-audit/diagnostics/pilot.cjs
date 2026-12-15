// Run with node --require tsx/cjs. No real browser data is accessed.
const {execute,config,write,hash,presets,storage,stats,read,E}=require('./probe.cjs')
const os=require('node:os'),fs=require('node:fs'),JSZip=require('jszip')
const {validateFormation}=read(E+'economy')
const tally=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,v])=>[k,v.length]))
const sum=(a,f)=>a.reduce((s,x)=>s+Number(f(x)),0)
const mem=new Map()
global.localStorage={setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k)}
async function main(){
 const cfg=config('pilot',{epochsPerRun:3,evaluationMatchesPerEpoch:4,switchingSchedule:[{startEpoch:1,endEpoch:1,strategyId:'balanced'},{startEpoch:2,endEpoch:3,strategyId:'assassin_heavy'}]})
 Object.assign(cfg.budget,{gaOnlyGa:48,psoOnlyPso:48,gaPsoGa:48,gaPsoPso:48})
 cfg.gaParams.populationSizeOverride=8
 cfg.psoParams.swarmSizeOverride=8
 const {bundle,calls,checkpoints,elapsed,actual}=await execute(cfg)
 const {matches,battles,gaGenerations,psoIterations,adaptationSnapshots,experiment}=bundle
 const preExport=process.memoryUsage()
 await storage.saveExperimentBundle(bundle)
 const stored=await storage.loadExperimentBundle(cfg.id)
 const blob=await storage.exportBundleZip(stored)
 const bytes=Buffer.from(await blob.arrayBuffer())
 const zip=await JSZip.loadAsync(bytes,{checkCRC32:true})
 const json=await zip.file('experiment.json').async('string'), data=JSON.parse(json)
 const csv={}
 for(const [name,key] of Object.entries({matches:'matches',battles:'battles',adaptation_snapshots:'adaptationSnapshots',ga_generations:'gaGenerations',pso_iterations:'psoIterations'})){
   const s=await zip.file(name+'.csv').async('string')
   // These generated fields contain no embedded line breaks.
   const [headers,...rows]=s.split('\n').map(line=>line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x=>x.replace(/^"|"$/g,'').replaceAll('""','"')))
   const ref=data[key]
   csv[name]={rows:rows.length,fields:headers.length,widthErrors:rows.filter(r=>r.length!==headers.length).length,duplicates:rows.length-new Set(rows.map(r=>r[0])).size,
     mismatchedRows:rows.filter((r,i)=>r.some((v,j)=>{const x=ref[i][headers[j]];return typeof x==='number'?Math.abs(x-Number(v))>0.00501:String(x??'')!==v})).length}
 }
 const metrics={}
 for(const cid of cfg.controllers){
   const a=data.matches.filter(m=>m.controllerId===cid&&m.branchId==='adaptive'&&m.complete)
   const b=data.battles.filter(b=>b.controllerId===cid&&b.branchId==='adaptive')
   const post=data.matches.filter(m=>m.controllerId===cid&&m.epoch>1)
   const wr=branch=>sum(post.filter(m=>m.branchId===branch),m=>m.aiWins===3)/2
  
   metrics[cid]={wins:sum(a,m=>m.aiWins===3),n:a.length,hub:stats.runWinRatesFromRecords(matches,battles,cid),year:[1,2,3,4,5].map(y=>[sum(a,m=>m.yearResults[y-1]==='ai'),a.filter(m=>m.yearsPlayed>=y).length]),
   gainsPP:[100*(wr('adaptive')-wr('frozen')),100*(wr('adaptive')-wr('previous_history'))],summary:stats.computeAdaptationSummary(adaptationSnapshots,cid,cfg.recoveryThreshold)}
 }
 const invalid=battles.flatMap(b=>['player','ai'].flatMap(t=>validateFormation(b[t+'Formation'],t,b.year+2,b[t+'ValorBudget']).map(i=>[b.id,t,i.code])))
 const f=checkpoints[0].branchStates
 const result={hardware:[os.cpus()[0].model,os.cpus().length,os.totalmem(),os.release(),process.version],cfg,elapsed,actual,simsPerSecond:actual*1000/elapsed,preExport,maxRSSKiB:process.resourceUsage().maxRSS,
 compactBytes:Buffer.byteLength(JSON.stringify(bundle)),zipBytes:blob.size,jsonBytes:Buffer.byteLength(json),hashes:[bundle,stored,data].map(hash),csv,metrics,invalid,
 stats:experiment.stats,matches:tally(matches,m=>m.branchId),kinds:tally(battles,b=>b.battleKind),counts:tally(calls,c=>c.type),mismatchedCalls:calls.filter(c=>c.n!==c.reported).length,
 reviews:calls.filter(c=>c.type==='review').map(c=>[c.n,c.reported,c.verdict]),wrongSize:battles.filter(b=>[b.playerFormation,b.aiFormation].some(a=>a.length!==b.year+2)).length,
 branches:Object.fromEntries(Object.entries(f).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([br,s])=>[br,{history:s.trainingHistory.map(l=>l.epoch),intel:hash(s.intelligence),tactics:hash(s.sharedTactics),previous:hash(s.previousFormationsByYear),frozen:Object.keys(s.frozenPolicyByYear||{})}]))])),
 gaRows:gaGenerations.length,psoRows:psoIterations.length,psoUpdates:battles.filter(b=>b.psoAcceptedUpdate).length,gaChanged:battles.filter(b=>b.gaAcceptedChange).length}
 write((process.env.REPEAT?'repeat-':'')+'pilot',result)
 write((process.env.REPEAT?'repeat-':'')+'pilot-rows',battles.map(b=>[b.id,b.seed,b.winner,b.aiValorBudget,b.aiValorSpent,b.gaBattlesConsumed,b.psoBattlesConsumed,b.validationBattlesConsumed,hash(b.aiFormation),hash(b.aiWeights),hash(b.playerFormation),b.preparationMs,b.combatSimulationMs]))
 write((process.env.REPEAT?'repeat-':'')+'pilot-search',calls.map(c=>[c.id,c.type,c.n,c.reported,c.history?.slice(-2),c.current?.slice(-2),c.memory,c.opponent,c.weights,c.candidates,c.initial,c.best,c.fitness,c.validation?.map(v=>[v.stage,v.status,v.battles])]))
 if(process.env.AUDIT_ZIP)fs.writeFileSync(process.env.AUDIT_ZIP,bytes,{flag:'wx'})
 require('./independent.cjs')(data,calls,process.env.REPEAT?'repeat-metrics':'metrics')
 console.log(result.stats,actual,elapsed)
}
main()