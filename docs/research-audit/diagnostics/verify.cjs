// All forced outcomes and illustrative metrics below are artificial fixtures.
const {execute,config,write,hash,presets,storage,stats,read,E,R}=require('./probe.cjs')
const {validateFormation}=read(E+'economy'),{generateOpponentFormation:formation}=read(R+'opponents/strategies')
const {runBattleSimulation:sim}=read(E+'simulator'),{orderedOptions}=read(E+'framework/runtime')
const framework=read(E+'framework/tsFramework').createTsFramework()
const {offsetToAxial}=read(E+'hex'),{scoreBattleForTeam}=read(E+'fitness')
const {getDefaultPSOProfile:defaults}=read(E+'classes')
const sides=['player','ai']
const basic={player:'basic',ai:'basic'}
function measure(o){
 const full={...o,recordLogs:true,recordSnapshots:true,recordTelemetry:true}
 const h=sim(full), bare=sim({...full,recordLogs:false,recordTelemetry:false,recordSnapshots:false})
 const live=new framework.LiveBattle(orderedOptions(full)); let n=0
 while(!live.advance(11).done)n++
 const game=live.result().tsProjected
 const result=r=>[r.winner,r.durationMs,r.playerRemainingHpPct,r.aiRemainingHpPct,r.playerSurvivors,r.aiSurvivors,r.finalUnits.map(u=>[u.id,u.hp,u.alive])]
 const events=r=>r.logs.map(x=>[x.tick,x.type,x.sourceId,x.targetId,x.message])
 return {seed:o.seed,result:result(h),sameLive:hash(result(h))===hash(result(game)),sameBare:hash(result(h))===hash(result(bare)),sameEvents:hash(events(game))===hash(events(h)),eventCount:h.logs.length,events:hash(events(h)),sameFrames:hash(h.snapshots)===hash(game.snapshots),firstDifferentFrame:h.snapshots.findIndex((v,i)=>hash(v)!==hash(game.snapshots[i])),n}
}
async function main(){
 const report={},cid='rule_based',cfg=config('A_competitive',{controllers:[cid],evaluationMatchesPerEpoch:4})
 const forced={}
 for(const force of ['WWW','LWWW','WLWLW','LWLWL','WLLL','LLL']){
   const {bundle:b,checkpoints}=await execute(cfg,{force}),m=b.matches[0]
   forced[force]=[m.scoreCode,m.winner,m.yearsPlayed,b.battles.length,checkpoints[0].controllerStates[cid].trainingHistory.length,m.yearResults]
 }
 report.forced=forced
 const known=(await execute({...cfg,epochsPerRun:4},{force:'WWWLWWWWLWLWLLL'})).bundle
 report.known={matches:known.matches.length,wins:known.matches.filter(m=>m.aiWonMatch).length,years:known.battles.length,yearWins:known.battles.filter(b=>b.aiWon).length,y5:known.battles.filter(b=>b.year===5).map(b=>b.winner),hub:stats.runWinRatesFromRecords(known.matches,known.battles,cid)}
 const first=await execute(cfg), paused=await execute(cfg,{pause:true}), stopped=await execute(cfg,{stop:1})
 const resumed=await execute(cfg,{resume:JSON.parse(JSON.stringify(stopped.bundle.checkpoint))})
 const combined=[...stopped.bundle.matches,...resumed.bundle.matches]
 const key=b=>hash(b.battles.map(x=>[x.seed,x.aiFormation,x.aiWeights,x.winner,x.durationMs,x.aiRemainingHpPct,x.playerRemainingHpPct]))
 report.resume={normal:key(first.bundle),paused:key(paused.bundle),resumedSuffix:key(resumed.bundle),interrupted:stopped.bundle.matches[0],stats:resumed.bundle.experiment.stats,matchIds:combined.map(m=>m.id),hub:stats.runWinRatesFromRecords(combined,[],cid),historyAtStop:stopped.bundle.checkpoint.controllerStates[cid].trainingHistory.length}
 const seeds=new Set(),strategies=[]
 for(const strategyId of ['tank_heavy','ranged_heavy','assassin_heavy','dispersed']){
   for(let year=1;year<=5;year++){
     const f=formation({strategyId,year,variantSeed:71,valorCap:(year-1)*2})
     strategies.push({strategyId,year,units:f.map(u=>[u.classId,u.tier,u.q,u.r]),errors:validateFormation(f,'player',year+2,2*(year-1))})
   }
 }
 report.strategies=strategies
 const y5=known.battles.filter(x=>x.epoch===3)
 report.parity=y5.map(b=>measure({...Object.fromEntries(['aiFormation','playerFormation','playerWeights','aiWeights','controllers','seed'].map(k=>[k,b[k]])),isOverclock:b.year===5}))
 const knight=(id,col)=>({id,classId:'knight',tier:3,...offsetToAxial(col,3)})
 const tie={playerFormation:[knight('p_k',2)],aiFormation:[knight('a_k',7)],isOverclock:false,seed:1}
 const sd=sim({...tie,recordSnapshots:true,recordLogs:true})
 report.parity.push(measure(tie))
 report.tie={frames:sd.snapshots.filter(f=>[600,601,602,sd.ticks].includes(f.tick)).map(f=>[f.tick,f.units.map(u=>[u.hp,u.shield,u.q,u.r])]),after600:[...new Set(sd.logs.filter(x=>x.tick>600).map(x=>x.type))],fitnessSnapshot:sd.fitnessSnapshot,winner:sd.winner}
 const artificial={winner:'ai',fitnessSnapshot:{ai:{initialHp:100,remainingHp:50,maxRemainingUnitHp:50,maxInitialUnitHp:100,aliveCount:1,initialCount:1},player:{initialHp:200,remainingHp:0,maxRemainingUnitHp:0,maxInitialUnitHp:200,aliveCount:0,initialCount:1}}}
 report.fitness={expected:1+.15*.5+.1*.5+.05,actual:scoreBattleForTeam(artificial,'ai')}
 report.recovery=[[0,0,0,0,0,0,0,0],[1,1,1,1,1,0,1,1,1],[1,1,1,1,1,0,0,0]].map(input=>({input,hub:stats.computeAdaptationSummary(input.map((v,i)=>({controllerId:cid,epoch:i+1,isSwitchPoint:i===5,adaptiveWinRate:v,frozenWinRate:0,previousHistoryWinRate:0})),cid,cfg.recoveryThreshold)}))
 const z=first.bundle,mem=new Map()
 global.localStorage={setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k)}
 await storage.saveExperimentBundle({...z,battles:Array.from({length:401},(_,i)=>({...z.battles[0],id:String(i)}))})
 const restored=await storage.loadExperimentBundle(z.experiment.id)
 global.localStorage.setItem=()=>{throw Error('simulated quota')}
 report.fallback={count:restored.battles.length,first:restored.battles[0].id,quotaResolved:await storage.saveExperimentBundle(z).then(()=>true,()=>false)}
 report.validator=await read(R+'core/validationSuite').runValidationChecks()
 write('verification',report)
 const base=config('C_year_specific',{yearConditions:[1],evaluationMatchesPerEpoch:1})
 Object.assign(base.budget,{gaOnlyGa:20,psoOnlyPso:32,gaPsoGa:20,gaPsoPso:32})
 const all=await execute(base), repeat=await execute(base), noeval=await execute({...base,evaluationMatchesPerEpoch:0})
 const decisionHash=o=>hash([key(o.bundle),o.bundle.gaGenerations.map(g=>[g.bestFitness,g.topCandidates]),o.bundle.psoIterations.map(p=>[p.particles,p.bestProfile])])
 report.repeat={hashes:[all,repeat].map(decisionHash),actual:[all.actual,repeat.actual],ids:all.bundle.battles.map(b=>[b.id,b.battleKind,b.seed]),calls:all.calls.map(c=>[c.id,c.type,c.history,c.memory,c.opponent,c.n]),traceDuplicates:['gaGenerations','psoIterations'].map(k=>[k,all.bundle[k].length,new Set(all.bundle[k].map(x=>x.id)).size])}
 report.isolation={}
 for(const id of base.controllers){
   const extract=r=>r.checkpoints[0].controllerStates[id]
   const repr=s=>[hash(s.sharedTactics),hash(s.previousFormationsByYear),hash(s.intelligence),hash(s.trainingHistory.map(x=>x.battleId))]
   report.isolation[id]=[repr(extract(noeval)),repr(extract(all))]
 }
 write('verification',report)
 const two=await execute({...base,independentRuns:2,controllers:['pso_only'],evaluationMatchesPerEpoch:0})
 const next=await execute({...base,independentRuns:2,controllers:['pso_only'],evaluationMatchesPerEpoch:0},{resume:two.checkpoints[0]})
 report.boundary={fresh:two.calls.at(-1).history,resumed:next.calls[0].history}
 const scale=await execute({...base,experimentType:'D_scalability',controllers:['rule_based','pso_only','ga_pso']})
 report.scale={matches:scale.bundle.matches.length,hub:stats.runWinRatesFromRecords([],scale.bundle.battles,cid),rows:scale.bundle.battles.map(b=>[b.controllerId,b.year,b.armySizeCondition,b.playerFormation.length,b.aiFormation.length,Math.max(...b.aiFormation.concat(b.playerFormation).map(u=>u.tier)),b.aiValorSpent,b.battleKind,b.preparationMs,b.combatSimulationMs,b.winner]),calls:scale.calls.map(c=>[c.id,c.memory,c.sizes])}
 write('verification',report)
 console.log(report.known,report.resume.matchIds,report.repeat.hashes,report.boundary)
}
main()