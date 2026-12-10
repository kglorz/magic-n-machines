import { YEAR_SCHEDULE } from '../economy';
import { SeededRNG } from '../rng';
import type { PlacedUnit, UnitClassId } from '../types';
import { ARCHETYPES, type Archetype } from './intelligenceTypes';
import { placeClasses, syntheticPlayerFormation } from './formationOperators';

const ROSTERS: Record<Archetype, UnitClassId[]> = {
  defensive: ['knight', 'knight', 'mage', 'knight', 'archer', 'knight', 'barbarian'],
  aggressive: ['barbarian', 'barbarian', 'knight', 'barbarian', 'assassin', 'barbarian', 'mage'],
  infiltration: ['assassin', 'assassin', 'knight', 'assassin', 'archer', 'assassin', 'mage'],
  ranged: ['archer', 'archer', 'knight', 'archer', 'mage', 'archer', 'barbarian'],
  area: ['mage', 'mage', 'knight', 'mage', 'archer', 'mage', 'assassin'],
  balanced: ['knight', 'archer', 'barbarian', 'mage', 'assassin', 'knight', 'archer'],
  synergy: ['knight', 'barbarian', 'knight', 'assassin', 'barbarian', 'knight', 'archer'],
  spread: ['barbarian', 'archer', 'mage', 'assassin', 'archer', 'knight', 'mage'],
  compact: ['knight', 'mage', 'archer', 'knight', 'mage', 'archer', 'barbarian'],
  unconventional: ['mage', 'assassin', 'mage', 'assassin', 'mage', 'assassin', 'barbarian'],
};
const PARTITION_SEEDS = { training: 307_003, tactical: 611_953, archive: 1_031_213, promotion: 1_517_173, holdout: 2_369_881 };
type Partition = keyof typeof PARTITION_SEEDS;

export interface BenchmarkScenario {
  id: string;
  year: number;
  spaceCap: number;
  aiValor: number;
  playerValor: number;
  isOverclock: boolean;
  archetype: Archetype;
  playerFormation: PlacedUnit[];
  aiFormation: PlacedUnit[];
  seed: number;
}

export function benchmarkScenario(partition: Partition, year: number, archetype: Archetype, variant = 0): BenchmarkScenario {
  const schedule = YEAR_SCHEDULE[year - 1];
  const slot = ARCHETYPES.indexOf(archetype);
  const root = PARTITION_SEEDS[partition];
  const isHighInvestment = variant % 2 === 1;
  const aiValor = isHighInvestment ? schedule.lossValorTotal : schedule.winValorTotal;
  const playerValor = isHighInvestment ? schedule.winValorTotal : schedule.lossValorTotal;
  const seed = root + year * 613 + slot * 3719 + variant * 12503;
  const rng = new SeededRNG(seed + 11);
  const placement = archetype === 'spread' ? 3 + 4 * (variant % 3)
    : archetype === 'compact' ? (root + variant) % 3
      : (root + variant + slot) % 8;
  const machineRoster = ROSTERS[ARCHETYPES[(slot + variant + year + 3) % ARCHETYPES.length]];
  return {
    id: `${partition}-${year}-${archetype}-${variant}`,
    year, spaceCap: schedule.spaceCap, aiValor, playerValor, isOverclock: schedule.isOverclock, archetype,
    playerFormation: syntheticPlayerFormation(ROSTERS[archetype], schedule.spaceCap, playerValor, rng, placement),
    aiFormation: placeClasses(machineRoster, schedule.spaceCap, aiValor, rng, placement + 2),
    seed: seed + 40009,
  };
}

export function policyScenarios(partition: 'promotion' | 'holdout', full = false): BenchmarkScenario[] {
  return YEAR_SCHEDULE.flatMap(({ year }) => {
    const offset = partition === 'holdout' ? 3 : 0;
    const archetypes = full ? ARCHETYPES : [ARCHETYPES[(2 * (year - 1) + offset) % 10], ARCHETYPES[(2 * year - 1 + offset) % 10]];
    return archetypes.map((archetype, index) => benchmarkScenario(partition, year, archetype, full ? index % 2 : index));
  });
}
