import { getUpgradeCostToNextTier, YEAR_SCHEDULE } from '../../game/engine/economy';
import {
  BATTLEFIELD_CONFIG,
  CENTER_ROW,
  deploymentDepth,
  deploymentHex,
  getTeamHexes,
  hexKey,
  isHexInTeamZone,
} from '../../game/engine/hex';
import { legalDeployment } from '../../game/engine/optimization/strategy';
import { SeededRNG } from '../../game/engine/rng';
import type { AxialCoord, PlacedUnit, Team, Tier, UnitClassId } from '../../game/engine/types';
import type { CustomOpponentStrategy, OpponentStrategyId, StrategySwitchBlock } from '../core/types';

export interface BuiltInStrategyMeta {
  id: Exclude<OpponentStrategyId, `custom_${string}`>;
  name: string;
  description: string;
  archetypeTag: string;
}

export const BUILT_IN_OPPONENT_STRATEGIES: readonly BuiltInStrategyMeta[] = [
  {
    id: 'balanced',
    name: 'Balanced Composition',
    description: 'Mixed frontline knights/barbarians paired with backline archers, mages, and flank assassin.',
    archetypeTag: 'balanced',
  },
  {
    id: 'tank_heavy',
    name: 'Tank-Heavy Composition',
    description: 'Knight-dominated frontline wall maximizing Vanguard shields and Provocation coverage.',
    archetypeTag: 'defensive',
  },
  {
    id: 'assassin_heavy',
    name: 'Assassin-Heavy Composition',
    description: 'Stealth infiltration squad prioritizing opening ambush and backline Shadow Slash dives.',
    archetypeTag: 'infiltration',
  },
  {
    id: 'ranged_heavy',
    name: 'Ranged-Heavy Composition',
    description: 'Precision archer volley line protected behind minimal vanguard screen.',
    archetypeTag: 'ranged',
  },
  {
    id: 'mage_heavy',
    name: 'Mage-Heavy Composition',
    description: 'Artillery and chain-lightning mages stacking Frost Field area control.',
    archetypeTag: 'area',
  },
  {
    id: 'aggressive_melee',
    name: 'Aggressive Melee',
    description: 'Barbarian-led frontline rush emphasizing cleave, Frenzy spikes, and melee pressure.',
    archetypeTag: 'aggressive',
  },
  {
    id: 'frontline_heavy',
    name: 'Frontline-Heavy Formation',
    description: 'Deploys all units along column depth 0 to maximize immediate engagement contact.',
    archetypeTag: 'frontline',
  },
  {
    id: 'protected_backline',
    name: 'Protected Backline Formation',
    description: 'Tightly guards ranged carries behind adjacent Knights at mid-center.',
    archetypeTag: 'protection',
  },
  {
    id: 'clustered',
    name: 'Clustered Formation',
    description: 'Dense central cluster around middle rows for concentrated focus-fire and aura overlap.',
    archetypeTag: 'compact',
  },
  {
    id: 'dispersed',
    name: 'Dispersed Formation',
    description: 'Maximizes inter-unit spacing across top and bottom flanks to resist AoE splash/cleave.',
    archetypeTag: 'spread',
  },
  {
    id: 'flank_oriented',
    name: 'Flank-Oriented Formation',
    description: 'Splits force onto extreme upper and lower edge lanes to bypass central tank walls.',
    archetypeTag: 'flank',
  },
];

export function getOpponentStrategyName(
  id: OpponentStrategyId,
  customStrategies: readonly CustomOpponentStrategy[] = []
): string {
  const builtIn = BUILT_IN_OPPONENT_STRATEGIES.find((s) => s.id === id);
  if (builtIn) return builtIn.name;
  const custom = customStrategies.find((c) => `custom_${c.id}` === id || c.id === id);
  return custom ? custom.name : id;
}

export function resolveScheduledStrategy(
  epoch: number,
  defaultStrategy: OpponentStrategyId,
  schedule: readonly StrategySwitchBlock[]
): { strategyId: OpponentStrategyId; blockIndex: number } {
  for (let i = 0; i < schedule.length; i++) {
    const block = schedule[i];
    if (epoch >= block.startEpoch && epoch <= block.endEpoch) {
      return { strategyId: block.strategyId, blockIndex: i };
    }
  }
  return { strategyId: defaultStrategy, blockIndex: -1 };
}

interface SlotBlueprint {
  classId: UnitClassId;
  depth: number;
  row: number;
}

const BLUEPRINTS: Record<Exclude<OpponentStrategyId, `custom_${string}`>, SlotBlueprint[]> = {
  balanced: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'archer', depth: 2, row: 1 },
    { classId: 'mage', depth: 1, row: 4 },
    { classId: 'barbarian', depth: 0, row: 2 },
    { classId: 'assassin', depth: 0, row: 6 },
    { classId: 'archer', depth: 2, row: 5 },
    { classId: 'knight', depth: 0, row: 4 },
  ],
  tank_heavy: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'knight', depth: 0, row: 2 },
    { classId: 'archer', depth: 2, row: 3 },
    { classId: 'knight', depth: 0, row: 4 },
    { classId: 'mage', depth: 1, row: 3 },
    { classId: 'knight', depth: 1, row: 2 },
    { classId: 'barbarian', depth: 0, row: 1 },
  ],
  assassin_heavy: [
    { classId: 'assassin', depth: 0, row: 0 },
    { classId: 'assassin', depth: 0, row: 6 },
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'assassin', depth: 1, row: 1 },
    { classId: 'mage', depth: 2, row: 3 },
    { classId: 'assassin', depth: 1, row: 5 },
    { classId: 'archer', depth: 2, row: 4 },
  ],
  ranged_heavy: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'archer', depth: 2, row: 1 },
    { classId: 'archer', depth: 2, row: 5 },
    { classId: 'archer', depth: 2, row: 3 },
    { classId: 'mage', depth: 1, row: 2 },
    { classId: 'archer', depth: 2, row: 0 },
    { classId: 'knight', depth: 0, row: 2 },
  ],
  mage_heavy: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'mage', depth: 1, row: 2 },
    { classId: 'mage', depth: 1, row: 4 },
    { classId: 'mage', depth: 2, row: 3 },
    { classId: 'knight', depth: 0, row: 2 },
    { classId: 'mage', depth: 2, row: 1 },
    { classId: 'archer', depth: 2, row: 5 },
  ],
  aggressive_melee: [
    { classId: 'barbarian', depth: 0, row: 3 },
    { classId: 'barbarian', depth: 0, row: 2 },
    { classId: 'knight', depth: 0, row: 4 },
    { classId: 'barbarian', depth: 0, row: 1 },
    { classId: 'assassin', depth: 0, row: 5 },
    { classId: 'barbarian', depth: 1, row: 3 },
    { classId: 'mage', depth: 2, row: 3 },
  ],
  frontline_heavy: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'barbarian', depth: 0, row: 2 },
    { classId: 'barbarian', depth: 0, row: 4 },
    { classId: 'knight', depth: 0, row: 1 },
    { classId: 'assassin', depth: 0, row: 5 },
    { classId: 'knight', depth: 0, row: 0 },
    { classId: 'barbarian', depth: 0, row: 6 },
  ],
  protected_backline: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'archer', depth: 2, row: 3 },
    { classId: 'mage', depth: 2, row: 2 },
    { classId: 'knight', depth: 1, row: 2 },
    { classId: 'archer', depth: 2, row: 4 },
    { classId: 'knight', depth: 1, row: 4 },
    { classId: 'barbarian', depth: 0, row: 2 },
  ],
  clustered: [
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'barbarian', depth: 0, row: 2 },
    { classId: 'mage', depth: 1, row: 3 },
    { classId: 'archer', depth: 1, row: 2 },
    { classId: 'knight', depth: 1, row: 4 },
    { classId: 'assassin', depth: 0, row: 4 },
    { classId: 'archer', depth: 2, row: 3 },
  ],
  dispersed: [
    { classId: 'archer', depth: 2, row: 0 },
    { classId: 'knight', depth: 0, row: 3 },
    { classId: 'mage', depth: 2, row: 6 },
    { classId: 'assassin', depth: 0, row: 0 },
    { classId: 'barbarian', depth: 0, row: 6 },
    { classId: 'archer', depth: 2, row: 2 },
    { classId: 'mage', depth: 1, row: 4 },
  ],
  flank_oriented: [
    { classId: 'assassin', depth: 0, row: 0 },
    { classId: 'barbarian', depth: 0, row: 6 },
    { classId: 'archer', depth: 2, row: 0 },
    { classId: 'mage', depth: 2, row: 6 },
    { classId: 'assassin', depth: 1, row: 1 },
    { classId: 'knight', depth: 0, row: 5 },
    { classId: 'archer', depth: 2, row: 5 },
  ],
};

function findNearestLegalSpot(
  team: Team,
  desiredDepth: number,
  desiredRow: number,
  occupied: Set<string>
): AxialCoord {
  const candidates = [...getTeamHexes(team)].filter((h) => !occupied.has(hexKey(h.q, h.r)));
  candidates.sort((a, b) => {
    const da = 2 * Math.abs(deploymentDepth(team, a) - desiredDepth) + Math.abs(a.r - desiredRow);
    const db = 2 * Math.abs(deploymentDepth(team, b) - desiredDepth) + Math.abs(b.r - desiredRow);
    return da - db || a.r - b.r || a.q - b.q;
  });
  return candidates[0];
}

function applyDeterministicUpgrades(
  units: PlacedUnit[],
  valorCap: number,
  priority: readonly UnitClassId[],
  allowUpgrades = true
): void {
  if (!allowUpgrades || valorCap < getUpgradeCostToNextTier(1)) return;
  let remaining = valorCap;
  for (const targetTier of [2, 3] as const) {
    const cost = getUpgradeCostToNextTier((targetTier - 1) as Tier);
    for (const cls of priority) {
      for (const u of units) {
        if (u.classId === cls && u.tier === targetTier - 1 && remaining >= cost) {
          u.tier = targetTier;
          remaining -= cost;
        }
      }
    }
  }
}

export function generateOpponentFormation(options: {
  strategyId: OpponentStrategyId;
  year: number;
  spaceCap?: number;
  valorCap?: number;
  variantSeed: number;
  team?: Team;
  allowUpgrades?: boolean;
  customStrategies?: readonly CustomOpponentStrategy[];
}): PlacedUnit[] {
  const team = options.team ?? 'player';
  const schedule = YEAR_SCHEDULE[Math.min(YEAR_SCHEDULE.length - 1, Math.max(0, options.year - 1))];
  const spaceCap = Math.min(options.spaceCap ?? schedule.spaceCap, getTeamHexes(team).length);
  const valorCap = options.valorCap ?? 0;
  const allowUpgrades = options.allowUpgrades !== false;

  const custom = options.customStrategies?.find(
    (c) => `custom_${c.id}` === options.strategyId || c.id === options.strategyId
  );

  if (custom && custom.units.length > 0) {
    const occupied = new Set<string>();
    const adapted: PlacedUnit[] = [];
    for (let i = 0; i < Math.min(spaceCap, custom.units.length); i++) {
      const src = custom.units[i];
      let spot: AxialCoord = { q: src.q, r: src.r };
      if (!isHexInTeamZone(spot.q, spot.r, team) || occupied.has(hexKey(spot.q, spot.r))) {
        spot = findNearestLegalSpot(team, 1, CENTER_ROW, occupied);
      }
      occupied.add(hexKey(spot.q, spot.r));
      adapted.push({
        id: `${team}_opp_${i + 1}`,
        classId: src.classId,
        tier: allowUpgrades ? src.tier : 1,
        q: spot.q,
        r: spot.r,
      });
    }
    // Enforce valor cap legally
    while (adapted.reduce((s, u) => s + (u.tier === 3 ? 5 : u.tier === 2 ? 2 : 0), 0) > valorCap) {
      const upgraded = adapted.filter((u) => u.tier > 1);
      if (!upgraded.length) break;
      upgraded[upgraded.length - 1].tier = (upgraded[upgraded.length - 1].tier - 1) as Tier;
    }
    if (legalDeployment(adapted, team, spaceCap, valorCap)) {
      return adapted;
    }
  }

  const key = options.strategyId.startsWith('custom_')
    ? 'balanced'
    : (options.strategyId as Exclude<OpponentStrategyId, `custom_${string}`>);
  const blueprint = BLUEPRINTS[key] ?? BLUEPRINTS.balanced;

  // Deterministic slight lane mirror/shift by variantSeed mod 2 (keeps matchup structured & reproducible)
  const rng = new SeededRNG(options.variantSeed + BATTLEFIELD_CONFIG.version * 31);
  const mirrorRows = rng.int(0, 2) === 1;
  const occupied = new Set<string>();
  const units: PlacedUnit[] = [];

  for (let i = 0; i < spaceCap; i++) {
    const slot = blueprint[i % blueprint.length];
    const desiredRow = mirrorRows ? BATTLEFIELD_CONFIG.rows - 1 - slot.row : slot.row;
    const spot = findNearestLegalSpot(team, slot.depth, desiredRow, occupied);
    occupied.add(hexKey(spot.q, spot.r));
    units.push({
      id: `${team}_opp_${i + 1}`,
      classId: slot.classId,
      tier: 1,
      q: spot.q,
      r: spot.r,
    });
  }

  const upgradePriorityByStrategy: Record<string, readonly UnitClassId[]> = {
    tank_heavy: ['knight', 'archer', 'mage', 'barbarian', 'assassin'],
    assassin_heavy: ['assassin', 'mage', 'archer', 'knight', 'barbarian'],
    ranged_heavy: ['archer', 'mage', 'knight', 'barbarian', 'assassin'],
    mage_heavy: ['mage', 'archer', 'knight', 'barbarian', 'assassin'],
    aggressive_melee: ['barbarian', 'assassin', 'knight', 'mage', 'archer'],
  };
  applyDeterministicUpgrades(
    units,
    valorCap,
    upgradePriorityByStrategy[key] ?? ['archer', 'mage', 'assassin', 'barbarian', 'knight'],
    allowUpgrades
  );

  return units;
}
