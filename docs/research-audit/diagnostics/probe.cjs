// Diagnostic only. Install counters in this Node process before loading consumers.
const path=require('node:path'), fs=require('node:fs'), crypto=require('node:crypto')
global.window={setTimeout}
const root=path.resolve(__dirname,'../../../src'), E=root+'/game/engine/', R=root+'/research/'
const read=s=>require(s+'.ts'), hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,16)
const write=(name,data)=>fs.writeFileSync(path.join(__dirname,name+'.json'),JSON.stringify(data,null,2))
let scope, calls=[], forced
const typeCount=!!process.env.AUDIT_SIZES
function hook(file,key,fn){
 const p=require.resolve(E+file+'.ts'), lib=require(p)
 require.cache[p].exports={...lib,[key]:o=>fn(o,lib[key])}
}
hook('simulator','runBattleSimulation',(o,sim)=>{
 const result=sim(o)
 if(scope){
   scope.n++
   if(typeCount) { const k=[o.playerFormation.length,o.aiFormation.length,Math.max(...o.playerFormation.concat(o.aiFormation).map(u=>u.tier))].join('/'); scope.sizes??={};scope.sizes[k]=(scope.sizes[k]||0)+1 }
   if(scope.sample.length<4)scope.sample.push([o.seed,hash(o.playerWeights??null),hash(o.aiWeights??null),o.controllers])
 }else if(forced?.length) result.winner=forced.shift()==='W'?'ai':'player'
 return result
})
for(const [file,key,type] of [['ga','runGeneticAlgorithm','ga'],['optimization/sharedPso','runSharedPSO','pso'],['optimization/epochValidation','evaluateEpochIntelligence','review']]){
 hook(file,key,(o,run)=>{
   if(scope){scope.subcalls=(scope.subcalls||0)+1;return run(o)}
   const c=scope={type,n:0,limit:o.maxBattles,year:o.year,epoch:o.epoch,seed:o.seed,sample:[],
     history:(o.history??o.trainingHistory)?.map(l=>l.battleId),current:(o.currentEpochLogs||o.epochLogs)?.map(l=>l.battleId),
     opponent:o.playerFormation&&hash(o.playerFormation),memory:o.memory&&hash(o.memory),weights:o.aiWeights&&hash(o.aiWeights)}
   try{
     const r=run(o)
     Object.assign(c,{reported:r.battlesSimulated??r.decision?.simulations,verdict:r.decision?.status,validation:r.shared?.promotionAttempts,stop:r.shared?.termination,archive:r.archiveSimulations,recoveries:r.shared?.recoveries,stage:r.intelligence?.selectionStage,iterations:r.shared?.completedIterations,fitness:r.fitnessHistory?.slice(0,5),candidates:r.shared?.candidateEvaluations??r.candidateCount,initial:r.shared?.initialFitness,best:r.shared?.bestFitness})
     calls.push(c)
     return r
   }finally{scope=null}
 })
}
const {ExperimentRunnerController:Runner}=read(R+'runner/experimentRunner')
const presets=read(R+'core/presets'),storage=read(R+'core/storage'),stats=read(R+'core/stats')
const config=(type='pilot',extra={})=>({...presets.createExperimentPreset(type,42001),independentRuns:1,epochsPerRun:1,id:'DIAGNOSTIC',...extra})
async function execute(cfg,{stop,force,resume,pause=false}={}){
 calls=[];forced=force?.split('')
 const runner=new Runner(), checkpoints=[]
 const start=performance.now()
 let n=0
 const out=await runner.run(cfg,[],{onCheckpoint(cp){checkpoints.push(structuredClone(cp))},onBattle(b){
   const last=calls.at(-1)
   if(last&&last.type!=='review')for(const c of calls.slice(-2))if(c.type!=='review'&&!c.id)c.id=b.id
   if(++n===stop)runner.stop()
   if(n===1&&pause){runner.pause();setTimeout(()=>runner.resume(),110)}
 }},resume)
 const elapsed=performance.now()-start
 const {record,...parts}=out
 const bundle={experiment:record,...parts}
 const actual=n+calls.reduce((s,c)=>s+c.n,0)
 return {bundle,calls,checkpoints,elapsed,actual}
}
module.exports={execute,config,read,E,R,write,hash,presets,storage,stats}
