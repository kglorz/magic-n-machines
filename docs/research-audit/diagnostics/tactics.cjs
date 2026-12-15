// Diagnostic comparisons of actual deployed profiles against default advanced.
const {execute,config,write,hash,read,E,R}=require('./probe.cjs')
const {runBattleSimulation:sim}=read(E+'simulator'),{getDefaultPSOProfile:defaults}=read(E+'classes')
const {generateOpponentFormation:formation}=read(R+'opponents/strategies')
const report=[]
async function main(){
 for(const year of [3,2,4,1]){
   const cfg=config('C_year_specific',{controllers:['pso_only'],yearConditions:[year],evaluationMatchesPerEpoch:4,opponentStrategy:'assassin_heavy'})
   cfg.budget.psoOnlyPso=64
   const {calls,bundle:b,checkpoints}=await execute(cfg)
   const row={year,decisions:b.battles.map((x,i)=>[x.seed,x.psoAcceptedUpdate,x.memoryAfter.tacticalRevision,hash(x.aiWeights),calls[i].memory,calls[i].validation.map(t=>[t.stage,t.status])]),finalRevision:checkpoints[0].controllerStates.pso_only.sharedTactics.revision,comparisons:[]}
   report.push(row)
   for(const battle of b.battles.filter(b=>b.psoAcceptedUpdate)){
     const {playerFormation,aiFormation,aiWeights,controllers,seed}=battle
     const setup={playerFormation,aiFormation,aiWeights,controllers,seed,isOverclock:false,recordSnapshots:true,recordLogs:true,recordTacticalDecisions:true}
     for(let i=0;i<20;i++){
       const o={...setup,seed:seed+i}
       if(i>9)o.playerFormation=formation({strategyId:'ranged_heavy',year,variantSeed:i,valorCap:2*(year-1)})
       const t=sim(o),d=sim({...o,aiWeights:defaults()})
       const diff=fn=>t.snapshots.find((f,j)=>d.snapshots[j]&&f.units.some((u,k)=>u.team==='ai'&&fn(u)!==fn(d.snapshots[j].units[k])))?.tick
       const describe=x=>[x.winner,x.durationMs,x.aiRemainingHpPct,x.playerRemainingHpPct]
       const which=fn=>t.snapshots.flatMap((f,j)=>!d.snapshots[j]?[]:f.units.flatMap((u,k)=>u.team==='ai'&&fn(u)!==fn(d.snapshots[j].units[k])?[[f.tick,u.id,fn(u),fn(d.snapshots[j].units[k])]]:[]))[0]
       const hit={profile:hash(aiWeights),source:seed,index:i,tuned:describe(t),default:describe(d),target:which(u=>u.targetId),position:which(u=>[u.q,u.r].join()),protection:diff(u=>u.protectionAllyId),ability:diff(u=>u.activeCast?.abilityId)}
       if(i===0||t.winner!==d.winner)row.comparisons.push(hit)
       if(t.winner!==d.winner)break
     }
   }
   write('tactics',report)
   if(report.some(r=>r.comparisons.some(c=>c.tuned[0]!==c.default[0]))&&report.some(r=>r.decisions[0][2]!==r.finalRevision))break
 }
}
main()