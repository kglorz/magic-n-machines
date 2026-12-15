// Synthetic and diagnostic counterexamples. No saved game or Hub database.
const {execute,config,write,hash,presets,read,E}=require('./probe.cjs')
const {runBattleSimulation:sim}=read(E+'simulator'),{getDefaultPSOProfile:defaults}=read(E+'classes')
const {offsetToAxial}=read(E+'hex'),{SeededRNG}=read(E+'rng')
const {sampleIntelligenceOpponents}=read(E+'optimization/opponentArchive')
const {policyScenarios}=read(E+'optimization/benchmarkScenarios')
const {createTsFramework}=read(E+'framework/tsFramework'),{orderedOptions}=read(E+'framework/runtime')
const project=b=>[b.winner,b.durationMs,b.aiRemainingHpPct,b.playerRemainingHpPct,b.finalUnits.map(u=>[u.id,u.hp,u.alive])]
const withoutTiming=m=>JSON.parse(JSON.stringify(m,(k,v)=>k==='milliseconds'?undefined:v))
async function main(){
 const report={promotionScenarios:policyScenarios('promotion').length}
 const passive={allowBasicAttack:false,allowSuper:false,allowMove:false}
 const x=sim({seed:1,isOverclock:false,playerFormation:[{id:'p',classId:'knight',tier:1,...offsetToAxial(2,3)}],aiFormation:[{id:'a',classId:'knight',tier:1,...offsetToAxial(7,3)}],trainingDemo:{unitOverrides:{a:passive,p:passive}},recordSnapshots:true})
 report.doubleKO=project(x)
 const cfg=config('C_year_specific',{controllers:['pso_only'],yearConditions:[1],evaluationMatchesPerEpoch:2,budget:presets.buildBudgetAllocation('equal_total')})
 cfg.psoParams.swarmSizeOverride=8
 const {bundle,calls,checkpoints}=await execute(cfg)
 report.inspect=calls.map((c,i)=>({id:c.id,memory:c.memory,opponent:c.opponent,shown:hash(bundle.battles[i].playerFormation),validation:c.validation,history:c.history,deployed:hash(bundle.battles[i].aiWeights),revisions:bundle.battles[i].memoryAfter}))
 const battle=bundle.battles[0]
 const {playerFormation,aiFormation,playerWeights,aiWeights,controllers,seed}=battle
 const setup={playerFormation,aiFormation,playerWeights,aiWeights,controllers,seed,isOverclock:false,recordSnapshots:true,recordLogs:true,recordTacticalDecisions:true}
 const tested=sim(setup),session=new (createTsFramework().LiveBattle)(orderedOptions(setup))
 session.advance(9999)
 const live=session.result().tsProjected
 report.parity={sameOutcome:hash(project(tested))===hash(project(live)),sameLogs:hash(tested.logs)===hash(live.logs),sameDecisions:hash(tested.tacticalDecisions)===hash(live.tacticalDecisions),runnerWinner:battle.winner,runnerDuration:battle.durationMs,rerun:project(tested),controllers}
 const trace=[]
 for(let i=0;i<60;i++){
   const o={...setup,seed:seed+i},a=i===0?tested:sim(o),b=sim({...o,aiWeights:defaults()})
   const diff=field=>{const r=a.snapshots.find((f,j)=>b.snapshots[j]&&f.units.some((u,k)=>u.team==='ai'&&field(u)!==field(b.snapshots[j].units[k])));return r?.tick}
   const target=diff(u=>u.targetId),position=diff(u=>u.q+','+u.r),protection=diff(u=>u.protectionAllyId),cast=diff(u=>u.activeCast?.abilityId)
   trace.push({seed:o.seed,tuned:project(a).slice(0,4),default:project(b).slice(0,4),target,position,protection,cast})
   if(a.winner!==b.winner&&i>0)break
 }
 report.weightTrace=trace
 const hist=checkpoints[0].controllerStates.pso_only.trainingHistory
 const samples=sampleIntelligenceOpponents({trainingHistory:hist,currentEpochLogs:[],controllers,epoch:2,year:1,valorCap:0,spaceCap:3,mode:'progression'},new SeededRNG(13),8)
 report.weights=samples.map(s=>[s.source,s.weight])
 const no=await execute({...cfg,evaluationMatchesPerEpoch:0})
 report.tacticalMemory=[no.checkpoints[0],checkpoints[0]].map(c=>{const m=c.controllerStates.pso_only.sharedTactics;return [m.revision,hash(m.incumbent),hash(withoutTiming(m))]})
 write('counterexamples',report)
 const ac=config('pilot',{controllers:['ga_only'],epochsPerRun:2,switchingSchedule:[{startEpoch:1,endEpoch:1,strategyId:'balanced'},{startEpoch:2,endEpoch:2,strategyId:'dispersed'}]})
 ac.budget.gaOnlyGa=16
 const forced=await execute(ac,{force:'WWWWWWLWWWLWWW'})
 report.missingYear={frozen:forced.bundle.battles.filter(b=>b.branchId==='frozen').map(b=>[b.year,b.gaBattlesConsumed]),calls:forced.calls.map(c=>[c.id,c.history,c.current,c.n]),entries:Object.keys(forced.checkpoints[0].branchStates['1_ga_only'].frozen.frozenPolicyByYear)}
 write('counterexamples',report)
 const high={...cfg,evaluationMatchesPerEpoch:0,budget:presets.buildBudgetAllocation('equal_component')}
 for(const n of [14,13,15,12]){
   high.psoParams.swarmSizeOverride=n
   const a=await execute(high);(report.high??=[]).push([n,a.calls[0].n,a.calls[0].validation])
   if(a.calls[0].n>256)break
 }
 write('counterexamples',report)
}
main()