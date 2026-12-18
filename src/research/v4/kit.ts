import { YEAR_SCHEDULE, getInvestedValor } from '../../game/engine/economy';
import { deploymentHex } from '../../game/engine/hex';
import type { PlacedUnit,UnitClassId } from '../../game/engine/types';
import { assertArmy, freeze, seedFor, scripts } from '../core/protocol';
import { generateOpponentFormation } from '../opponents/strategies';
import { check, development, manifest, type Runtime, type Order, type Role } from './design';

export const pinned = {
  'schedule.csv':'dd71b1f5ca9c1ec5d330bb67948714980909d5f6d9522ef20483caa387524129',
  'cases.csv':'1787bec33bba564e3616659701d211b86d7d6a84cac65605291e88f66de72bec',
  'lineups.json':'68a37d3424ff9943a6a7d583068b782556202a991b224ae4608b430088bc8012',
  'rules.json':'a5cd582ad31b19d4d1652630b9b18e4523bc3822593043e34cb47ddc25986ed5',
  'audit.json':'1b93174ead0e6ab1c267c5d4389f8600e3facecb373db7db453563b9c6e05103',
};
export type Files = Record<keyof typeof pinned,string>;
export async function sha(text:string) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export type Profile = {id:string;name:string;layout:number;policy:string;years:PlacedUnit[][]};
export type Case = {key:string; profile:string; seeds:number[]};
export const multiset = (units:readonly Pick<PlacedUnit,'classId'>[])=>units.map(u=>u.classId).sort().join('/');
const uint=(s:string)=>{const n=Number(s);check(String(n)===s && n===(n>>>0),'Invalid unsigned seed');return n};
const csv=(text:string)=>text.trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
export const keyFor=(run:number,cp:number,role:Role,index:number)=>[run,cp,role,index].join('/');
export function auditOrders(orders:Order[]) {
  const counts = new Map<string,number>();
  const count=(k:string)=>counts.set(k,1+(counts.get(k)??0));
  check(orders.length===32 && new Set(orders.map(o=>o.runSeed)).size===32,'Expected 32 distinct runs');
  const groups=new Map<number,string>();
  for(const [i,o] of orders.entries()) {
    check(o.run===i+1 && o.blocks.length===4 && o.blocks.every(s=>/^[ABCD][12]$/.test(s)) &&
      o.order===o.blocks.map(s=>s[0]).join('') && new Set(o.order).size===4,'Invalid block assignment');
    check((groups.get(o.sequence)??o.order)===o.order,'Inconsistent order group');
    groups.set(o.sequence,o.order);
    count('s'+o.sequence);
    for(const [j,s] of o.blocks.entries()) {
      count('p'+j+s);
      if(j) {count('f'+o.blocks[j-1][0]+s[0]);count('r'+o.blocks[j-1]+s);}
    }
  }
  check(new Set(groups.values()).size===8,'Expected eight orders');
  for(const [prefix,n,repeats] of [['s',8,4],['p',32,4],['f',12,8],['r',48,2]] as const) {
    const rows=[...counts].filter(([k])=>k.startsWith(prefix));
    check(rows.length===n && rows.every(([,v])=>v===repeats),'Unbalanced schedule '+prefix);
  }
}
export async function auditKit(files:Files) {
  for(const file of Object.keys(pinned) as (keyof Files)[])
    check(await sha(files[file])===pinned[file],'Kit SHA-256 mismatch for '+file);
  const audit=JSON.parse(files['audit.json']), rules=JSON.parse(files['rules.json']);
  check(audit.source==='8cf9a88191113028fbe4c3f9c910e54b858d792d' && audit.proposed &&
    audit.namespace===rules.namespace && JSON.stringify(rules.valor)===JSON.stringify(YEAR_SCHEDULE.map(y=>y.winValorTotal)),
    'Proposed resource rules mismatch');
  const orders=csv(files['schedule.csv']).map(([r,s,g,order,...blocks])=>({run:+r,runSeed:uint(s),sequence:+g,order,blocks}));
  auditOrders(orders);
  for(const o of orders) check(o.order===rules.orders[o.sequence-1],'Unknown order');
  const profiles:Record<string,Profile>=JSON.parse(files['lineups.json']);
  const reserve=YEAR_SCHEDULE.map(()=>new Set<string>());
  const unique=new Set<string>(), plans=new Set<string>();
  let legal=0;
  for(const [key,p] of Object.entries(profiles)) {
    check(key===[p.id,p.layout,p.policy].join('-') && rules.rosters[p.id]?.[0]===p.name && p.years.length===5,'Unknown profile');
    const signatures=p.years.map((army,i)=>{
      const {year,spaceCap,winValorTotal}=YEAR_SCHEDULE[i];
      assertArmy(army,'player',spaceCap,winValorTotal);
      check(getInvestedValor(army)===winValorTotal && army.every((u,j)=>u.tier<=2 &&
        u.classId===rules.classes[rules.rosters[p.id][1][j]] && (!i || !p.years[i-1][j] ||
        p.years[i-1][j].tier<=u.tier)),'Roster or spend mismatch '+key+'/'+year);
      if(p.id.endsWith('X')) reserve[i].add(multiset(army));
      const signature=JSON.stringify(army.map(u=>[u.classId,u.tier,u.q,u.r]).sort());
      unique.add(signature);legal++;return signature;
    });
    plans.add(JSON.stringify(signatures));
  }
  check(legal===720 && plans.size===144 && unique.size===624,'Unexpected lineup inventory');
  const permitted=(year:number,army:readonly PlacedUnit[])=>!reserve[year-1].has(multiset(army));
  const ordinary=Object.entries(profiles).filter(([,p])=>!p.id.endsWith('X'));
  for (const [,p] of ordinary) p.years.forEach((army,i)=>check(permitted(i+1,army),'Ordinary roster overlaps reserve'));
  for(const {year,spaceCap,winValorTotal} of YEAR_SCHEDULE) for(const strategyId of scripts)
    check(permitted(year,generateOpponentFormation({strategyId,year,spaceCap,team:'player',valorCap:winValorTotal,variantSeed:0})),
      'Training script overlaps reserve');
  const cases=new Map<string,Case>(), seeds=new Set<number>();
  const counts={observation:0,test:0,reserve:0};
  for(const [key,r,c,b,role,i,profile,...values] of csv(files['cases.csv'])) {
    const cp=+c, block=Math.ceil(cp/25), roster=orders[+r-1]?.blocks[block-1];
    check(role==='test'||role==='observation'||role==='reserve','Unknown role');
    check(!!roster && cp>=1 && cp<=100 && Number.isInteger(cp) && block===+b &&
      key===keyFor(+r,cp,role,+i) && !cases.has(key) && values.length===5 &&
      Number.isInteger(+i) && +i>=1 && +i<=(role==='observation'?1:4) &&
      (role!=='reserve'||cp%25===0) && profiles[profile]?.id===(role==='reserve'?roster[0]+'X':roster),
      'Invalid or duplicate case '+key);
    counts[role]++;
    const inputs=values.map(uint);
    inputs.forEach(s=>seeds.add(s));
    cases.set(key,{key,profile,seeds:inputs});
  }
  check(seeds.size===82560 && counts.observation===3200 && counts.test===12800 && counts.reserve===512,'Incomplete cases');
  const summary={legal,distinct:unique.size,plans:plans.size,cases:counts,seeds:seeds.size,orders:orders.length};
  freeze(profiles);
  // This lookup is for the proposed protocol. It is never supplied to a development runner.
  function lookup(run:number,cp:number,role:Role,index:number,year:number) {
    const c=cases.get(keyFor(run,cp,role,index));
    check(c && c.seeds[year-1]!==undefined,'Missing case or Year');
    return {key:c.key,profile:c.profile,seed:c.seeds[year-1],formation:profiles[c.profile].years[year-1]};
  }
  function proposal(runtime:Runtime){return manifest(runtime,pinned,orders,rules.namespace,'proposal')}
  function pilot(runtime:Runtime,runs=1) {
    const devOrders=orders.map(o=>({...o, runSeed:seedFor(development,'run',o.run)}));
    const m=manifest(runtime,pinned,devOrders,development,'pilot',runs);
    const mock=YEAR_SCHEDULE.map(()=>new Set<string>());
    const mockProfiles:Record<string,PlacedUnit[][]>={};
    // A deliberately artificial panel, independent of the four sealed families.
    for(let i=1;i<=4;i++) {
      const cls:UnitClassId='mage';
      mockProfiles['mock-'+i]=YEAR_SCHEDULE.map(({year,spaceCap,winValorTotal})=>{
        const army=Array.from({length:spaceCap},(_,slot):PlacedUnit=>({
          id:'mock-'+i+'-'+slot,classId:cls,tier:slot<year-1?2:1,...deploymentHex('player',i%3,(slot+i)%7)}));
        assertArmy(army,'player',spaceCap,winValorTotal);
        check(permitted(year,army),'Invalid mock reserve');
        mock[year-1].add(multiset(army));
        return army;
      });
    }
    const allowed=(year:number,army:readonly PlacedUnit[])=>permitted(year,army)&&!mock[year-1].has(multiset(army));
    for(const [,p] of ordinary) p.years.forEach((a,i)=>check(allowed(i+1,a),'Mock overlap'));
    const generated=new Map<string,Case>(), seen=new Set<number>();
    for(const o of m.orders) {
      check(!seeds.has(o.runSeed),'Development seed collision');
      for(const cp of m.checkpoints) for(const role of ['observation','test','reserve'] as const) {
        if (role==='reserve' && cp%25) continue;
        for(let i=1;i<=(role==='observation'?1:4);i++){
          const key=development+'/'+keyFor(o.run,cp,role,i);
          const pool=ordinary.filter(([,p])=>p.id===o.blocks[Math.floor((cp-1)/25)]);
          const profile=role==='reserve'?'mock-'+i:pool[seedFor(key,'placement')%pool.length][0];
          const inputs=YEAR_SCHEDULE.map(({year})=>seedFor(key,'combat',year));
          for(const s of inputs){check(!seeds.has(s)&&!seen.has(s),'Development seed collision');seen.add(s)}
          generated.set(key,{key,profile,seeds:inputs});
        }
      }
    }
    return {m,allowed,resolve(run:number,cp:number,role:Role,index:number,year:number){
      const c=generated.get(development+'/'+keyFor(run,cp,role,index));
      check(c && c.seeds[year-1]!==undefined,'Unknown development case');
      const formation=role==='reserve'?mockProfiles[c.profile][year-1]:profiles[c.profile].years[year-1];
      check(role==='reserve'||allowed(year,formation),'Unseen-roster claim withheld');
      return {key:c.key,profile:c.profile,formation,seed:c.seeds[year-1]};
    }};
  }
  return {summary,proposal,pilot,lookup,permitted};
}
export type Study=ReturnType<Awaited<ReturnType<typeof auditKit>>['pilot']>;
