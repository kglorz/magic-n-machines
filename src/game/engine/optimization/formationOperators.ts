import { CLASS_DEFS, UNIT_CLASS_IDS, type SynergyTag } from '../classes';
import { getInvestedValor, getUpgradeCostToNextTier } from '../economy';
import { CENTER_ROW, deploymentDepth, deploymentHex, getTeamHexes, hexDistance, hexKey, isHexInTeamZone } from '../hex';
import type { SeededRNG } from '../rng';
import type { AxialCoord, PlacedUnit, Team, Tier, UnitClassId } from '../types';
import { compareFormationUnits } from './shared';

export function isLegalFormation(units:readonly PlacedUnit[],team: Team,spaceCap:number,valorCap:number):boolean {
  const cells=new Set(units.map(unit=>hexKey(unit.q,unit.r)));
  return units.length>0&&units.length<=spaceCap&&cells.size===units.length&&getInvestedValor(units)<=valorCap&&
    units.every(unit=>isHexInTeamZone(unit.q,unit.r,team));
}

const aiHexes = getTeamHexes('ai');
const playerHexes = getTeamHexes('player');
const aiDeploymentCenter = deploymentHex('ai', 1, CENTER_ROW);

function nearestFree(origin: AxialCoord, occupied: Set<string>): AxialCoord | undefined {
  const free = aiHexes.filter(h => !occupied.has(hexKey(h.q,h.r)));
  free.sort((a,b) => hexDistance(a, origin) - hexDistance(b, origin) ||
    Math.abs(a.r - origin.r) - Math.abs(b.r - origin.r) || a.r - b.r || a.q - b.q);
  return free[0];
}

export function repairFormation(raw: readonly PlacedUnit[], spaceCap: number, valorCap: number, rng: SeededRNG, onRepaired?: () => void): PlacedUnit[] {
  const cap = Math.max(0, Math.min(spaceCap, aiHexes.length));
  const units = raw.slice(0, cap).map(u=>({...u}));
  let repaired = units.length !== raw.length;
  const used = new Set<string>();
  const relocate: PlacedUnit[] = [];
  for (const u of units) {
    const key = hexKey(u.q, u.r);
    if (isHexInTeamZone(u.q, u.r, 'ai') && !used.has(key)) {
      used.add(key);
    } else {
      relocate.push(u);
    }
  }
  for (const u of relocate) {
    const spot = nearestFree(u, used);
    if (!spot) break;
    u.q = spot.q;
    u.r = spot.r;
    used.add(hexKey(u.q, u.r));
    repaired = true;
  }
  while(units.length<cap) {
    const spot=nearestFree(aiDeploymentCenter,used); if(!spot) break;
    used.add(hexKey(spot.q,spot.r));
    const affinity = units.length && rng.chance(0.45) ? CLASS_DEFS[units[units.length-1].classId].tags : [];
    const matches=UNIT_CLASS_IDS.filter(c=>affinity.some(t=>CLASS_DEFS[c].tags.includes(t)));
    units.push({id:'',classId:matches.length?rng.pick(matches):rng.pick(UNIT_CLASS_IDS),tier:1,q:spot.q,r:spot.r});
    repaired = true;
  }
  while(getInvestedValor(units)>valorCap) {
    const upgraded=units.filter(u=>u.tier>1);
    if(!upgraded.length) break;
    // Downgrade least-supported units first; deterministic tie by ID/position.
    upgraded.sort((a,b)=>a.tier-b.tier || a.r-b.r || a.q-b.q);
    upgraded[0].tier=(upgraded[0].tier-1) as Tier;
    repaired = true;
  }
  if (repaired) onRepaired?.();
  return units.sort(compareFormationUnits)
    .map((u,i)=>({...u,id:`ai_u_${i+1}`}));
}

function placeTemplate(classes: UnitClassId[], team: Team, spaceCap: number, valorCap: number, rng: SeededRNG, variant: number): PlacedUnit[] {
  const hexes = getTeamHexes(team);
  const count = Math.min(spaceCap, classes.length, hexes.length);
  const occupied = new Set<string>();
  const laneOrder = variant % 2 === 0 ? 1 : -1;
  const laneAnchor = variant % 3 === 0 ? CENTER_ROW : variant % 3 === 1 ? CENTER_ROW - 2 : CENTER_ROW + 2;
  const units = classes.slice(0, count).map((classId, index) => {
    const depth = classId === 'knight' || classId === 'barbarian' ? 0
      : classId === 'assassin' || classId === 'mage' ? 1 : 2;
    const lane = variant % 4 === 3 ? (index * 3) % (CENTER_ROW * 2 + 1) : laneAnchor;
    const spots = hexes.filter((hex) => !occupied.has(hexKey(hex.q, hex.r)));
    spots.sort((a, b) => Math.abs(deploymentDepth(team, a) - depth) - Math.abs(deploymentDepth(team, b) - depth) ||
      Math.abs(a.r - lane) - Math.abs(b.r - lane) || laneOrder * (a.r - b.r) || a.q - b.q);
    const spot = spots[0];
    occupied.add(hexKey(spot.q, spot.r));
    return { id: '', classId, tier: 1 as Tier, ...spot };
  });
  let remaining=valorCap;
  while (remaining >= getUpgradeCostToNextTier(1)) {
    const options = units.filter((unit) => unit.tier < 3 && remaining >= getUpgradeCostToNextTier(unit.tier));
    if (!options.length) break;
    const target = rng.pick(options);
    remaining -= getUpgradeCostToNextTier(target.tier);
    target.tier = (target.tier + 1) as Tier;
  }
  return units;
}

export function placeClasses(classes: UnitClassId[], spaceCap: number, valorCap: number, rng: SeededRNG, variant = 0): PlacedUnit[] {
  return repairFormation(placeTemplate(classes, 'ai', spaceCap, valorCap, rng, variant), spaceCap, valorCap, rng);
}

export function explorationFormation(space: number, valor: number, rng: SeededRNG, index: number): PlacedUnit[] {
  const mono = UNIT_CLASS_IDS[index % UNIT_CLASS_IDS.length];
  const complement = UNIT_CLASS_IDS[(index + 2) % UNIT_CLASS_IDS.length];
  const classes = index < UNIT_CLASS_IDS.length
    ? Array<UnitClassId>(space).fill(mono)
    : Array.from({ length: space }, (_, slot) => slot % 2 === 0 ? mono : complement);
  const formation = placeClasses(classes, space, 0, rng, index);
  const ordered = [...formation].sort((a, b) => (CLASS_DEFS[b.classId].range - CLASS_DEFS[a.classId].range) || a.id.localeCompare(b.id));
  const concentrate = index % 2 === 0;
  if (concentrate) {
    for (const unit of ordered) {
      const cost = getUpgradeCostToNextTier(1) + getUpgradeCostToNextTier(2);
      if (valor < cost) break;
      unit.tier = 3;
      valor -= cost;
    }
  }
  for (const unit of ordered) {
    if (valor < getUpgradeCostToNextTier(1)) break;
    if (unit.tier !== 1) continue;
    unit.tier = 2;
    valor -= getUpgradeCostToNextTier(1);
  }
  return formation;
}

export const TEMPLATES: UnitClassId[][] = [
  ['knight','knight','barbarian'], ['knight','mage','mage'], ['barbarian','assassin','archer'],
  ['archer','archer','mage'], ['knight','barbarian','archer','mage'], ['knight','barbarian','assassin','archer','mage'],
];
const tags: SynergyTag[]=['vanguard','dominion','skirmisher','precision','artillery'];
export function synergyFormation(space:number,valor:number,rng:SeededRNG,variant:number):PlacedUnit[] {
  const tag=tags[variant%tags.length];
  const matching=UNIT_CLASS_IDS.filter(c=>CLASS_DEFS[c].tags.includes(tag));
  const classes:UnitClassId[]=[];
  while(classes.length<Math.min(3,space)) classes.push(matching[classes.length%matching.length]);
  while(classes.length<space) classes.push(rng.pick(UNIT_CLASS_IDS));
  return placeClasses(classes,space,valor,rng,variant);
}
export function randomFormation(space:number,valor:number,rng:SeededRNG):PlacedUnit[] {
  const classes=Array.from({length:space},()=>rng.pick(UNIT_CLASS_IDS));
  return placeClasses(classes,space,valor,rng,rng.int(0,12));
}
export function canonicalPlayerFormation(units:readonly PlacedUnit[]):PlacedUnit[] {
  return [...units].sort(compareFormationUnits)
    .map((unit,index)=>({...unit,id:`p_archive_${index+1}`}));
}
export function syntheticPlayerFormation(classes:UnitClassId[],spaceCap:number,valorCap:number,rng:SeededRNG,variant:number):PlacedUnit[] {
  const roster = [...classes];
  while (roster.length < Math.min(spaceCap, playerHexes.length)) roster.push(rng.pick(UNIT_CLASS_IDS));
  return canonicalPlayerFormation(placeTemplate(roster, 'player', spaceCap, valorCap, rng, variant));
}

export function crossoverFormations(a:PlacedUnit[],b:PlacedUnit[],space:number,valor:number,rng:SeededRNG,onRepaired?:()=>void):PlacedUnit[] {
  const mode=rng.next(); let units:PlacedUnit[];
  if(mode<0.4) {
    const split = rng.int(0, 2);
    units=[...a.filter(u=>deploymentDepth('ai',u)<=split),...b.filter(u=>deploymentDepth('ai',u)>split)];
  } else if(mode<0.65) {
    units=[...a.filter(u=>u.r<=CENTER_ROW),...b.filter(u=>u.r>CENTER_ROW)];
  } else if(mode<0.9) {
    const tag=tags[rng.int(0,tags.length)];
    units=[...a.filter(u=>CLASS_DEFS[u.classId].tags.includes(tag)),...b.filter(u=>!CLASS_DEFS[u.classId].tags.includes(tag))];
  } else {
    const cut=rng.int(1,Math.max(2,Math.min(a.length,b.length)));
    units=[...a.slice(0,cut),...b.slice(cut)];
  }
  const unique=new Map<string,PlacedUnit>();
  units.forEach(u=>{const k=`${u.classId}:${u.q},${u.r}`;if(!unique.has(k))unique.set(k,{...u});});
  return repairFormation([...unique.values()],space,valor,rng,onRepaired);
}

export function mutateFormation(input:PlacedUnit[],space:number,valor:number,rng:SeededRNG,onRepaired?:()=>void):PlacedUnit[] {
  const a=input.map(u=>({...u})); if(!a.length)return randomFormation(space,valor,rng);
  const roll=rng.next(); const target=rng.pick(a);
  if(roll<.20) {
    const used=new Set(a.map(u=>hexKey(u.q,u.r))); const n=nearestFree(target,used); if(n){target.q=n.q;target.r=n.r;}
  } else if(roll<.35) {
    if(a.length>1){const other=rng.pick(a.filter(u=>u!==target));[target.q,other.q]=[other.q,target.q];[target.r,other.r]=[other.r,target.r];}
  } else if(roll<.50) {
    target.classId=rng.pick(UNIT_CLASS_IDS.filter(c=>c!==target.classId));
  } else if(roll<.65) {
    const transfers=a.flatMap(d=>a.filter(r=>r!==d&&d.tier>1&&r.tier<3&&
      getUpgradeCostToNextTier((d.tier - 1) as Tier) === getUpgradeCostToNextTier(r.tier)).map(r=>({donor:d,recipient:r})));
    if(transfers.length){const {donor,recipient}=rng.pick(transfers);donor.tier=(donor.tier-1) as Tier;recipient.tier=(recipient.tier+1) as Tier;}
  } else if(roll<.80) {
    const missing=tags.find(t=>a.filter(u=>CLASS_DEFS[u.classId].tags.includes(t)).length<2);
    if(missing){
      const recipients=a.filter(unit=>!CLASS_DEFS[unit.classId].tags.includes(missing));
      const pool=UNIT_CLASS_IDS.filter(c=>CLASS_DEFS[c].tags.includes(missing));
      if(recipients.length)rng.pick(recipients).classId=rng.pick(pool);
    }
  } else if(roll<.90) {
    const group=a.filter(unit=>hexDistance(unit,target)<=1);
    const groupSet=new Set(group);
    const occupied=new Set(a.filter(unit=>!groupSet.has(unit)).map(unit=>hexKey(unit.q,unit.r)));
    const dq=rng.int(-1,2),dr=rng.int(-1,2);
    const canMove=group.every(unit=>isHexInTeamZone(unit.q+dq,unit.r+dr,'ai')&&!occupied.has(hexKey(unit.q+dq,unit.r+dr)));
    if(canMove)group.forEach(unit=>{unit.q+=dq;unit.r+=dr;});
  } else target.tier=(target.tier===3?1:target.tier+1) as Tier;
  return repairFormation(a,space,valor,rng,onRepaired);
}
