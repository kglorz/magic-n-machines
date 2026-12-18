import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [dir, destination, partition = 'confirmation'] = process.argv.slice(2);
const mean = (rows, fn) => rows.length ? rows.reduce((sum, row) => sum + Number(fn(row)), 0) / rows.length : null;
const sum = (rows, key) => rows.reduce((s, x) => s + (x[key] ?? 0), 0);
function by(rows, key, summarize) {
  return Object.fromEntries([...Map.groupBy(rows, key)].map(([k,v]) => [k, summarize(v)]));
}
function battles(rows) {
  return { n: rows.length, wins: sum(rows, 'won'), fitness: mean(rows, r => r.fitness),
    hp: mean(rows, r => r.hpMargin), survivors: mean(rows, r => r.survivors),
    attacksPerSecond: 1000 * sum(rows,'attacks') / sum(rows,'aliveMs'),
    inRangeWhenReady: sum(rows,'inRange') / sum(rows,'ready'),
    utilization: sum(rows,'supers') / sum(rows,'superReady'),
    idleFraction: sum(rows,'idleMs') / sum(rows,'aliveMs'),
    moves: mean(rows,r=>r.moves), switches: mean(rows,r=>r.switches), reversals: mean(rows,r=>r.reversals),
    seconds: mean(rows,r=>r.duration / 1000), machineMs: mean(rows,r=>r.decisionMs) };
}
function matches(rows) {
  let wins = 0, sweeps = 0;
  const used = [];
  const groups = Map.groupBy(rows, x => [x.run, x.epoch, x.strategy].join('/'));
  for (const group of groups.values()) {
    if (group.length !== 5) throw Error('Incomplete paired match');
    let w = 0, l = 0;
    for (const r of group) {
      used.push(r);
      r.won ? w++ : l++;
      if (w === 3 || l === 3) break;
    }
    wins += w === 3;
    sweeps += l === 0;
  }
  return { n: groups.size, wins, sweeps, matchRate: wins / groups.size, sweepRate: sweeps / groups.size,
    observed: battles(used), atRisk: by(used, r=>r.year, ys=>[ys.length,sum(ys,'won')]) };
}
function searchStats(searches) {
  const attempts = searches.flatMap(s=>s.promotionAttempts);
  const panels = searches.filter(s=>s.initialFitness != null);
  return { count: searches.length, simulations: sum(searches,'battles'),
    advanced: sum(searches,'advancedSwarmIterations'), updates: sum(searches,'evaluatedUpdates'),
    distinct: sum(searches,'distinctProfilesEvaluated'), diversity: mean(searches,s=>s.diversity),
    recovered: sum(searches,'recoveryEvaluations'), improved: sum(searches,'recoveryImproved'),
    warm: sum(searches,'warmAlternatives'), initial: mean(panels,s=>s.initialFitness),
    promoted: searches.filter(s=>s.profileSource==='searched').length,
    decisions: by(attempts,a=>a.stage+'/'+a.reason,x=>x.length),
    termination: by(searches,s=>s.termination,x=>x.length),
    timings: Object.fromEntries([...new Set(searches.flatMap(s=>Object.keys(s.stageMs ?? {})))]
      .map(k=>[k,mean(searches,s=>s.stageMs?.[k]??0)])) };
}

const arms = {};
const traces = {};
const perRun = {};
for (const name of readdirSync(dir).filter(n=>n.endsWith('-' + partition + '.json'))) {
  const {arm: nameOfArm,rows,searches,cap} = JSON.parse(readFileSync(join(dir,name)));
  const arm = partition === 'replication' ? nameOfArm.replace(/mana$/, 'improved') : nameOfArm;
  const keys = rows.map(r=>[r.run,r.epoch,r.strategy,r.year,r.combatSeed].join('/'));
  if (Object.keys(traces).length && JSON.stringify(keys) !== JSON.stringify(Object.values(traces)[0]))
    throw Error('Unpaired stream ' + arm);
  traces[arm] = keys;
  if (searches.some(s=>s.battles > cap)) throw Error('Exceeded cap');
  perRun[arm] = by(rows,r=>r.run,matches);
  const compact = rows => [rows.length,sum(rows,'won'),mean(rows,r=>r.fitness)];
  arms[arm] = { ...matches(rows), all: battles(rows), byYear: by(rows,r=>r.year,compact),
    byOpponent: by(rows,r=>r.strategy,compact), byRun: by(rows,r=>r.run,compact),
    byEpoch: by(rows,r=>r.epoch,compact), search: searchStats(searches),
    learning: by(searches,r=>r.epoch,searchStats),
    classTotals: Array.from({length:5},(_,i)=>Array.from({length:9},(_,j)=>
      rows.flatMap(r=>r.classes[i]).reduce((s,u)=>s+u[j],0))) };
  const a = arms[arm];
  console.log(arm,a.wins,a.sweeps,a.observed.n,a.observed.wins,a.all.wins,a.all.fitness.toFixed(4),a.search.promoted);
}
const factorial = {};
if (['basic','improved','ga-basic','ga-improved'].every(a=>a in arms)) {
  for (const metric of ['matchRate','sweepRate']) {
    factorial[metric] = Object.keys(perRun.basic).map(run => {
      const rate = arm => perRun[arm][run][metric];
      const standalone = rate('improved') - rate('basic');
      const hybrid = rate('ga-improved') - rate('ga-basic');
      return {run, standalone, hybrid, interaction: hybrid - standalone};
    });
  }
}
const sensitivity = JSON.parse(readFileSync(join(dir, partition === 'replication' ? 'sensitivity-mana.json' : 'sensitivity.json')));
const contrast = x => x.high.delta - x.low.delta;
const dimensions = by(sensitivity,x=>x.name,rows=>({n:rows.length,
  actions:rows.filter(x=>x.low.changed || x.high.changed).length,
  flips:rows.filter(x=>x.low.flip || x.high.flip).length,
  meanAbsoluteEffect:mean(rows,x=>Math.abs(contrast(x))) }));
const correlations = [];
for(const [a,A] of Map.groupBy(sensitivity,x=>x.name)) for(const [b,B] of Map.groupBy(sensitivity,x=>x.name)) {
  if (a>=b) continue;
  const pairs = A.flatMap(x=>B.filter(y=>x.id===y.id).map(y=>[contrast(x),contrast(y)]));
  if (pairs.length<10) continue;
  const mx=mean(pairs,p=>p[0]),my=mean(pairs,p=>p[1]);
  const r=mean(pairs,([x,y])=>(x-mx)*(y-my))/Math.sqrt(mean(pairs,([x])=>(x-mx)**2)*mean(pairs,([,y])=>(y-my)**2));
  if(Math.abs(r)>=0.7) correlations.push({a,b,n:pairs.length,r});
}
writeFileSync(destination,JSON.stringify({version:partition === 'replication' ? 3 : 2,partition,dimensions,correlations,factorial,arms},
  (_,x)=>typeof x==='number'?Number(x.toFixed(6)):x,2)+'\n');
