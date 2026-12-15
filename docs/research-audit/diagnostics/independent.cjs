// Independent arithmetic over parsed ZIP JSON. No Hub aggregation code.
const {write,hash}=require('./probe.cjs')
module.exports=(data,calls,file)=>{
 const sum=(xs,f)=>xs.reduce((s,x)=>s+Number(f(x)),0)
 const tally=xs=>Object.fromEntries(Object.entries(Object.groupBy(xs,x=>x)).map(([k,v])=>[k,v.length]))
 const median=xs=>{const a=xs.toSorted((x,y)=>x-y);return (a[Math.floor(a.length/2)]+a[Math.ceil(a.length/2)-1])/2}
 const canonical=(units,position)=>units.map(u=>[u.classId,u.tier,...(position?[u.q,u.r]:[])].join(':')).sort().join('|')
 const summarize=xs=>{
   const n=xs.length,mean=f=>sum(xs,f)/n
   return {n,rosters:new Set(xs.map(b=>canonical(b.aiFormation,false))).size,layouts:new Set(xs.map(b=>canonical(b.aiFormation,true))).size,
    reversedSame:xs.every(b=>canonical(b.aiFormation,true)===canonical([...b.aiFormation].reverse(),true)),
    meanHP:mean(b=>b.aiRemainingHpPct),survivors:sum(xs,b=>b.aiSurvivors),damage:sum(xs,b=>b.aiTotalDamage),heal:sum(xs,b=>b.telemetry.teams.ai.healingDone),sudden:sum(xs,b=>b.enteredSuddenDeath),kiteMoves:sum(xs,b=>b.telemetry.tactical.byTeam.ai.rangedKiteMoves),
    classes:tally(xs.flatMap(b=>b.aiFormation.map(u=>u.classId))),synergies:tally(xs.flatMap(b=>Object.keys(b.activeSynergies.ai))),meanSpent:mean(b=>b.aiValorSpent),medianPrep:median(xs.map(b=>b.preparationMs)),meanGA:mean(b=>b.gaExecutionMs),meanPSO:mean(b=>b.psoExecutionMs),meanTotal:mean(b=>b.preparationMs+b.combatSimulationMs)}
 }
 const out={}
 for(const cid of data.experiment.config.controllers){
   const a=data.matches.filter(m=>m.controllerId===cid&&m.branchId==='adaptive'&&m.complete)
   const b=data.battles.filter(b=>b.controllerId===cid&&b.branchId==='adaptive')
   const ahead=m=>m.yearResults.filter(Boolean).map((_,i)=>sum(m.yearResults.slice(0,i+1),t=>t==='ai'?1:-1))
   out[cid]={all:summarize(b),post:summarize(b.filter(r=>r.epoch>1)),postY1:summarize(b.filter(r=>r.epoch>1&&r.year===1)),scores:tally(a.map(m=>m.scoreCode)),comebacks:sum(a,m=>m.aiWins===3&&Math.min(...ahead(m))<0),reverseSweeps:sum(a,m=>m.aiWins===3&&ahead(m)[1]===-2)}
 }
 const validation=calls.flatMap(c=>c.validation??[])
 out.checks={attempts:validation.length,psoActualValidation:sum(validation,v=>v.battles),psoRecordedValidation:sum(data.battles,b=>b.validationBattlesConsumed),gaTraceBattles:sum(data.gaGenerations,g=>g.battlesSimulated),psoTraceBattles:sum(data.psoIterations,p=>p.battlesSimulated),psoParticleMeansOK:data.psoIterations.every(p=>Math.abs(p.meanSwarmFitness-sum(p.particles,t=>t.currentFitness)/p.particles.length)<1e-8),gaTopOK:data.gaGenerations.every(g=>g.bestFitness===g.topCandidates[0].fitness),incompleteLinks:data.matches.filter(m=>m.yearBattleIds.filter(Boolean).some(id=>!data.battles.some(b=>b.id===id))).length,hash:hash(data.battles.map(b=>[b.id,b.seed,b.aiFormation,b.aiWeights,b.winner,b.durationMs,b.aiRemainingHpPct,b.playerRemainingHpPct]))}
 write(file,out)
}