// Independent cross-artifact checks. No application data.
const {execute,config,read,E,write,hash,presets,stats}=require('./probe.cjs')
const {SeededRNG}=read(E+'rng'),{validateFormation}=read(E+'economy')
const {repairFormation}=read(E+'optimization/formationOperators')
const {advanceRingSwarm}=read(E+'optimization/particleSwarm')
async function main(){
 const a=require('./pilot-rows.json'),b=require('./repeat-pilot-rows.json'),c=require('./pilot-search.json'),d=require('./repeat-pilot-search.json')
 const report={mismatchRows:a.filter((x,i)=>hash(x.slice(0,11))!==hash(b[i].slice(0,11))).length,
  nonReviewMismatchByColumn:c[0].map((_,j)=>c.filter((x,i)=>x[1]!=='review'&&hash(x[j])!==hash(d[i][j])).length),
  reviewBattles:[c,d].map(k=>k.filter(r=>r[1]==='review').reduce((s,r)=>s+r[2],0)),
  mismatchedOpponents:c.filter(x=>x[1]==='pso'&&x[7]!==a.find(r=>r[0]===x[0])[10]).length,
  overs:a.filter(r=>r[6]+r[7]>48).length}
 const bad=Array.from({length:6},()=>({classId:'knight',id:'x',tier:3,q:-100,r:-2}))
 const repaired=repairFormation(bad,4,2,new SeededRNG(7))
 report.repair={before:validateFormation(bad,'ai',4,2).map(e=>e.code),after:validateFormation(repaired,'ai',4,2),repaired}
 let draws=0
 const swarm=[1,.4,.7,.3,.1].map((x,i)=>({pos:[x],vel:[0],pBestPos:[x],pBestFit:i===2?10:i,pBestWins:0}))
 advanceRingSwarm(swarm,.5,{next:()=>{draws++;return 1}})
 report.swarm={draws,positions:swarm.map(p=>p.pos[0]),velocities:swarm.map(p=>p.vel[0])}
 const fixed=config('C_year_specific',{controllers:['ga_only'],yearConditions:[1],evaluationMatchesPerEpoch:1})
 fixed.gaParams.populationSizeOverride=8
 fixed.gaParams.generationsOverride=2
 const lhs=await execute(fixed)
 const rhs=await execute({...fixed,gaParams:{...fixed.gaParams,mutationRate:.05,crossoverRate:.05}})
 report.gaOverrides=[lhs,rhs].map(o=>({calls:o.calls.map(c=>c.n),rows:o.bundle.gaGenerations.map(g=>[g.id,g.mutationRate,g.crossoverRate,g.bestFitness,hash(g.topCandidates)])}))
 const rule=config('pilot',{controllers:['rule_based'],epochsPerRun:6,switchingSchedule:[{startEpoch:1,endEpoch:1,strategyId:'balanced'},{startEpoch:2,endEpoch:6,strategyId:'ranged_heavy'}]})
 let q
 for(const strategyId of ['tank_heavy','balanced','dispersed','assassin_heavy','ranged_heavy']){
   rule.switchingSchedule[1].strategyId=strategyId
   q=await execute(rule)
   report.rulePostStrategy=strategyId
   if(q.bundle.adaptationSnapshots.some(r=>r.adaptiveWinRate!==r.frozenWinRate))break
 }
 report.rule=q.bundle.adaptationSnapshots.map(r=>[r.epoch,r.adaptiveWinRate,r.frozenWinRate,r.previousHistoryWinRate])
 report.zeroConf=stats.summarizeValues([])
 const x=[0,.25,.5,.75],y=[.25,.5,.75,1]
 report.unpaired=[y,y.toReversed()].map(z=>({pairedDifferences:x.map((v,i)=>z[i]-v),hub:stats.compareControllerMetrics({rule_based:x,ga_only:z})}))
 report.workload=presets.estimateExperimentWorkload(require('./pilot.json').cfg)
 write('checks',report)
}
main()