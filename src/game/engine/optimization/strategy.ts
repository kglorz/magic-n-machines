import { CLASS_DEFS, TIER_BONUSES, UNIT_CLASS_IDS, computeTeamSynergyRanks, type SynergyTag } from '../classes';
import { getInvestedValor, getUpgradeCostToNextTier, validateFormation } from '../economy';
import { BATTLEFIELD_CONFIG, CENTER_ROW, deploymentDepth, getTeamHexes, hexKey } from '../hex';
import type { SeededRNG } from '../rng';
import type { PlacedUnit, Team, Tier, UnitClassId, YearLog } from '../types';
import type { Archetype, PlayerBehaviorProfile, StrategicPattern } from './intelligenceTypes';
import { compareFormationUnits } from './shared';

export function battleIdentity(log: YearLog): string {
  return log.battleId ?? `epoch-${log.epoch}-year-${log.year}`;
}

export function uniqueBattleRecords(logs: readonly YearLog[]): YearLog[] {
  const unique = new Map<string, YearLog>();
  for (const log of logs) {
    const slot = `${log.epoch}/${log.year}`;
    if (!unique.has(slot)) unique.set(slot, log);
  }
  return [...unique.values()];
}

export function legalDeployment(units: readonly PlacedUnit[], team: Team, space: number, valor: number): boolean {
  return units.every((unit) => UNIT_CLASS_IDS.includes(unit.classId) && [1, 2, 3].includes(unit.tier))
    && validateFormation(units, team, space, valor).length === 0;
}

function classRecord(value: number): Record<UnitClassId, number> {
  return { knight: value, barbarian: value, assassin: value, archer: value, mage: value };
}

export function extractPattern(units: readonly PlacedUnit[], team: Team): StrategicPattern {
  const proportions = classRecord(0);
  const tierInvestment = classRecord(0);
  const depthByClass = classRecord(0);
  const laneByClass = classRecord(0);
  const counts = classRecord(0);
  const tierDistribution = { 1: 0, 2: 0, 3: 0 };
  const maxDepth = Math.max(1, ...getTeamHexes(team).map((hex) => deploymentDepth(team, hex)));
  const rows = units.map((unit) => unit.r);
  let frontline = 0;
  let protectedRanged = 0;
  const rangedUnits = units.filter((unit) => unit.classId === 'archer' || unit.classId === 'mage');
  const upgrades = getInvestedValor(units);
  for (const unit of units) {
    const depth = deploymentDepth(team, unit);
    counts[unit.classId]++;
    proportions[unit.classId] += 1 / Math.max(1, units.length);
    tierInvestment[unit.classId] += TIER_BONUSES[unit.tier].valorTotal / Math.max(1, upgrades);
    depthByClass[unit.classId] += depth / maxDepth;
    laneByClass[unit.classId] += unit.r / (CENTER_ROW * 2);
    tierDistribution[unit.tier] += 1 / units.length;
    if (depth === 0) frontline++;
  }
  for (const unit of rangedUnits) {
    if (units.some((ally) => (ally.classId === 'knight' || ally.classId === 'barbarian')
      && Math.abs(unit.r - ally.r) <= 1 && deploymentDepth(team, ally) < deploymentDepth(team, unit))) protectedRanged++;
  }
  for (const cls of UNIT_CLASS_IDS) {
    depthByClass[cls] = counts[cls] ? depthByClass[cls] / counts[cls] : 0.5;
    laneByClass[cls] = counts[cls] ? laneByClass[cls] / counts[cls] : 0.5;
  }
  const ranks = computeTeamSynergyRanks(units);
  const carryClass = [...UNIT_CLASS_IDS].sort((a, b) => tierInvestment[b] - tierInvestment[a] || proportions[b] - proportions[a])[0];
  return {
    proportions,
    tierInvestment,
    depthByClass,
    laneByClass,
    tierDistribution,
    synergyRanks: ranks,
    synergies: (Object.keys(ranks) as SynergyTag[]).filter((tag) => (ranks[tag] ?? 0) > 0),
    frontline: frontline / Math.max(1, units.length),
    ranged: rangedUnits.length / Math.max(1, units.length),
    spread: rows.length ? (Math.max(...rows) - Math.min(...rows)) / (CENTER_ROW * 2) : 0,
    protection: protectedRanged / Math.max(1, rangedUnits.length),
    carryClass,
  };
}

export function compositionDistance(left: StrategicPattern, right: StrategicPattern): number {
  return UNIT_CLASS_IDS.reduce((sum, cls) => sum + Math.abs(left.proportions[cls] - right.proportions[cls]), 0) / 2;
}

export function archetypeFor(pattern: StrategicPattern): Archetype {
  const primary = [...UNIT_CLASS_IDS].sort((a, b) => pattern.proportions[b] - pattern.proportions[a])[0];
  const heavy: Record<UnitClassId, Archetype> = {
    knight: 'defensive', barbarian: 'aggressive', assassin: 'infiltration', archer: 'ranged', mage: 'area',
  };
  if (pattern.proportions[primary] >= 0.5) return heavy[primary];
  if (pattern.spread >= 0.55) return 'spread';
  if (pattern.synergies.length >= 2) return 'synergy';
  if (pattern.spread <= 0.15) return 'compact';
  return 'balanced';
}

export function modelPlayer(history: readonly YearLog[], outcomesAvailable: (log: YearLog) => boolean): PlayerBehaviorProfile | undefined {
  const observations = uniqueBattleRecords(history)
    .filter((log) => log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version && log.playerFormation.length)
    .slice(-40);
  if (!observations.length) return undefined;

  const proportions = classRecord(0);
  const appearances = classRecord(0);
  const averageCopies = classRecord(0);
  const tierInvestment = classRecord(0);
  const depthByClass = classRecord(0);
  const laneByClass = classRecord(0);
  const synergies = new Map<SynergyTag, number>();
  const tierDistribution = { 1: 0, 2: 0, 3: 0 };
  const rankThree = new Map<SynergyTag, number>();
  let weightTotal = 0;
  let changed = 0;
  let repeated = 0;
  let transitionWeight = 0;
  let strategyContinuity = 0;
  let frontline = 0;
  let ranged = 0;
  let spread = 0;
  let protection = 0;
  let knownOutcomes = 0;
  let difficult = 0;
  let infiltrationLosses = 0;
  let infiltrationEvidence = 0;
  let previous: StrategicPattern | undefined;
  observations.forEach((log, index) => {
    const weight = Math.max(0.08, 0.86 ** (observations.length - index - 1));
    const pattern = extractPattern(log.playerFormation, 'player');
    for (const tier of [1, 2, 3] as const) tierDistribution[tier] += weight * pattern.tierDistribution![tier];
    weightTotal += weight;
    frontline += weight * pattern.frontline;
    ranged += weight * pattern.ranged;
    spread += weight * pattern.spread;
    protection += weight * pattern.protection;
    if (outcomesAvailable(log)) {
      knownOutcomes += weight;
      if (log.telemetry?.tactical) infiltrationEvidence += weight;
      if (log.winner === 'player') {
        difficult += weight;
        if (log.telemetry?.tactical && log.telemetry.tactical.byTeam.player.assassinBacklineAttacks > 0
          && log.telemetry.tactical.byTeam.ai.backlineDeathsWithoutProtection > 0) infiltrationLosses += weight;
      }
    }
    if (previous) {
      const distance = compositionDistance(previous, pattern);
      transitionWeight += weight;
      changed += weight * Number(distance >= 0.25);
      repeated += weight * Number(distance <= 0.15 && Math.abs(previous.spread - pattern.spread) <= 0.2);
      const deploymentDistance = UNIT_CLASS_IDS.reduce((sum, cls) => {
        const common = Math.min(previous!.proportions[cls], pattern.proportions[cls]);
        return sum + common * (Math.abs(previous!.depthByClass[cls] - pattern.depthByClass[cls])
          + Math.abs(previous!.laneByClass![cls] - pattern.laneByClass![cls])) / 2;
      }, 0);
      const formationDistance = (deploymentDistance + Math.abs(previous.spread - pattern.spread)) / 2;
      strategyContinuity += weight * Math.max(0, 1 - 0.8 * distance - 0.2 * formationDistance);
    }
    previous = pattern;
    for (const cls of UNIT_CLASS_IDS) {
      const share = pattern.proportions[cls];
      appearances[cls] += weight * Number(share > 0);
      averageCopies[cls] += weight * share * log.playerFormation.length;
      proportions[cls] += weight * share;
      tierInvestment[cls] += weight * pattern.tierInvestment[cls];
      depthByClass[cls] += weight * Number(share > 0) * pattern.depthByClass[cls];
      laneByClass[cls] += weight * Number(share > 0) * pattern.laneByClass![cls];
    }
    for (const tag of pattern.synergies) {
      synergies.set(tag, (synergies.get(tag) ?? 0) + weight);
      if (pattern.synergyRanks?.[tag] === 3) rankThree.set(tag, (rankThree.get(tag) ?? 0) + weight);
    }
  });
  for (const cls of UNIT_CLASS_IDS) {
    depthByClass[cls] = appearances[cls] ? depthByClass[cls] / appearances[cls] : 0.5;
    laneByClass[cls] = appearances[cls] ? laneByClass[cls] / appearances[cls] : 0.5;
    appearances[cls] /= weightTotal;
    averageCopies[cls] /= weightTotal;
    proportions[cls] /= weightTotal;
    tierInvestment[cls] /= weightTotal;
  }
  const recurringSynergies = [...synergies].filter(([, weight]) => weight / weightTotal >= 0.35).map(([tag]) => tag);
  for (const tier of [1, 2, 3] as const) tierDistribution[tier] /= weightTotal;
  return {
    proportions, appearances, averageCopies, tierInvestment, depthByClass, laneByClass, tierDistribution,
    synergies: recurringSynergies,
    synergyRanks: Object.fromEntries(recurringSynergies.map((tag) => [tag, (rankThree.get(tag) ?? 0) / weightTotal >= 0.35 ? 3 : 2])),
    carryClass: [...UNIT_CLASS_IDS].sort((a, b) => tierInvestment[b] - tierInvestment[a] || proportions[b] - proportions[a])[0],
    frontline: frontline / weightTotal,
    ranged: ranged / weightTotal,
    spread: spread / weightTotal,
    protection: protection / weightTotal,
    compositionChangeRate: changed / (transitionWeight || 1),
    repeatedRate: repeated / (transitionWeight || 1),
    difficultMatchupRate: difficult / (knownOutcomes || 1),
    infiltrationLossRate: infiltrationEvidence ? infiltrationLosses / infiltrationEvidence : undefined,
    sampleCount: observations.length,
    confidence: 1 - 0.82 ** observations.length,
    predictability: strategyContinuity / (transitionWeight + 0.75),
  };
}

export function deployPattern(pattern: StrategicPattern, team: Team, space: number, valor: number, rng: SeededRNG, variant: number, useObservedLanes = false): PlacedUnit[] {
  const available = [...getTeamHexes(team)];
  const capacity = Math.min(space, available.length);
  const maxDepth = Math.max(1, ...available.map((hex) => deploymentDepth(team, hex)));
  const occupied = new Set<string>();
  const counts = classRecord(0);
  const spent = classRecord(0);
  const center = CENTER_ROW + (variant % 3 - 1);
  const units: PlacedUnit[] = [];
  const pivot = rng.int(0, UNIT_CLASS_IDS.length);
  const order = [...UNIT_CLASS_IDS.slice(pivot), ...UNIT_CLASS_IDS.slice(0, pivot)];
  for (let index = 0; index < capacity; index++) {
    const priority = (cls: UnitClassId) => pattern.proportions[cls] * capacity - counts[cls]
      + 0.1 * Number(CLASS_DEFS[cls].tags.some((tag) => pattern.synergies.includes(tag)));
    const cls = [...order].sort((a, b) => priority(b) - priority(a))[0];
    const depth = Math.round(pattern.depthByClass[cls] * maxDepth);
    const grouped = pattern.protection >= 0.5 && (cls === 'knight' || cls === 'archer' || cls === 'mage');
    const spread = grouped ? pattern.spread / 2 : pattern.spread;
    const laneAnchor = useObservedLanes && pattern.laneByClass ? Math.round(pattern.laneByClass[cls] * CENTER_ROW * 2) : center;
    const lane = laneAnchor + Math.round(spread * CENTER_ROW * (index % 2 ? -1 : 1) * index / capacity);
    const distance = (hex: PlacedUnit | (typeof available)[number]) =>
      2 * Math.abs(deploymentDepth(team, hex) - depth) + Math.abs(hex.r - lane);
    const spot = available.filter((hex) => !occupied.has(hexKey(hex.q, hex.r)))
      .sort((a, b) => distance(a) - distance(b) || a.r - b.r || a.q - b.q)[0];
    occupied.add(hexKey(spot.q, spot.r));
    counts[cls]++;
    units.push({ id: '', classId: cls, tier: 1, q: spot.q, r: spot.r });
  }
  let remaining = valor;
  while (remaining >= getUpgradeCostToNextTier(1)) {
    const priority = (cls: UnitClassId) => pattern.tierInvestment[cls] * valor - spent[cls] + Number(cls === pattern.carryClass);
    const target = units.filter((unit) => unit.tier < 3 && getUpgradeCostToNextTier(unit.tier) <= remaining)
      .sort((a, b) => priority(b.classId) - priority(a.classId) || b.tier - a.tier)[0];
    if (!target) break;
    const cost = getUpgradeCostToNextTier(target.tier);
    remaining -= cost;
    spent[target.classId] += cost;
    target.tier = (target.tier + 1) as Tier;
  }
  return units.sort(compareFormationUnits).map((unit, index) => ({ ...unit, id: `${team}_pattern_${index + 1}` }));
}
