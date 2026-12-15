process.env.AUDIT_SIZES='1'
const {execute,config,write,hash,presets}=require('./probe.cjs')
async function main(){
 const results=[]
 for(const design of ['equal_total','equal_component']){
   for(const cid of config().controllers){
     const cfg=config('C_year_specific',{controllers:[cid],yearConditions:[1],evaluationMatchesPerEpoch:0,budget:presets.buildBudgetAllocation(design)})
     cfg.gaParams.populationSizeOverride=cfg.psoParams.swarmSizeOverride=8
     const {bundle:b,calls,elapsed,actual}=await execute(cfg)
     const x=b.battles[0],g=b.gaGenerations,p=b.psoIterations
     const row={design,cid,elapsed,actual,calls,reported:b.experiment.stats.totalSimulatedBattles,formation:x.aiFormation,weights:hash(x.aiWeights),player:hash(x.playerFormation),winner:x.winner,
       split:[x.gaBattlesConsumed,x.psoBattlesConsumed,x.validationBattlesConsumed],
       generations:g.map(t=>[t.populationSize,t.bestFitness,t.meanFitness,t.candidateEvaluations,t.battlesSimulated,t.repairedFormations,t.rejectedFormations,t.validationStatus,t.compositionDiversity,t.formationDiversity]),
       iterations:p.map(t=>[t.swarmSize,t.globalBestFitness,t.meanSwarmFitness,t.battlesSimulated,t.inertiaWeight,t.validationStatus,t.particles[0].currentFitness])}
     console.log(design,cid,actual,elapsed)
     results.push(row);write('budget',results)
   }
 }
 const cfg=config('C_year_specific',{controllers:['ga_pso'],yearConditions:[1],evaluationMatchesPerEpoch:0,budget:presets.buildBudgetAllocation('equal_total')})
 cfg.gaParams.populationSizeOverride=cfg.psoParams.swarmSizeOverride=8
 cfg.psoParams.iterationsOverride=30
 const stress=await execute(cfg)
 write('stress',{actual:stress.actual,calls:stress.calls,reported:stress.bundle.experiment.stats})
}
main()