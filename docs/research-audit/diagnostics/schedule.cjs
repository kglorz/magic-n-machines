// Enumerate public schedule inputs only. No matches or learning.
const {read,E,R,write,presets,hash}=require('./probe.cjs')
const {validateFormation}=read(E+'economy')
const {generateOpponentFormation,resolveScheduledStrategy}=read(R+'opponents/strategies')
const cfg=presets.createExperimentPreset('B_adaptive',42001)
const ids=['tank_heavy','protected_backline','flank_oriented','dispersed','frontline_heavy','assassin_heavy','ranged_heavy']
const errors=[],cases=[]
const {deploymentDepth}=read(E+'hex')
for(let year=1;year<=5;year++)for(let variantSeed=1;variantSeed<=32;variantSeed++){
 const seen=new Set()
 for(const strategyId of ids){
  const f=generateOpponentFormation({year,strategyId,variantSeed,valorCap:2*(year-1)})
  const issues=validateFormation(f,'player',year+2,2*(year-1))
  const id=hash(f.map(u=>[u.classId,u.tier,u.q,u.r].join(':')).sort())
  if(seen.has(id)||issues.length||f.length!==year+2)errors.push({year,strategyId,variantSeed,issues,duplicate:seen.has(id)})
  seen.add(id)
  if(variantSeed===1)cases.push({year,strategyId,slots:f.map(u=>[u.classId,u.tier,deploymentDepth('player',u),u.r])})
 }
}
const sequences={},roots=new Set()
for(let run=1;run<=cfg.independentRuns;run++){
 const order=[]
 for(let i=1;i<=cfg.epochsPerRun;i++){
  const s=resolveScheduledStrategy(i,cfg.opponentStrategy,cfg.switchingSchedule)
  if(order.at(-1)?.[1]!==s.strategyId)order.push([i,s.strategyId])
  for(let y=1;y<=5;y++)roots.add(cfg.baseSeed+run*100000+i*1000+y*77)
 }
 sequences[JSON.stringify(order)]=(sequences[JSON.stringify(order)]||0)+1
}
write('schedule',{tested:ids.length*5*32,errors,sequences,distinctBo5YearSeeds:roots.size,cases})