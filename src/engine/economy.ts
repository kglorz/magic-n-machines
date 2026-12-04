import { CLASS_DEFS, TIER_BONUSES, UNIT_CLASS_IDS } from './classes';
import { hexKey, isHexInTeamZone, isValidHex, offsetToAxial } from './hex';
import { PlacedUnit, Team, Tier, UnitClassId, ValidationIssue } from './types';

export interface YearScheduleEntry {
  year: number;
  spaceCap: number;
  winValorTotal: number;
  lossValorTotal: number;
  isOverclock: boolean;
}

export const YEAR_SCHEDULE: readonly YearScheduleEntry[] = [
  { year: 1, spaceCap: 3, winValorTotal: 0, lossValorTotal: 0, isOverclock: false },
  { year: 2, spaceCap: 4, winValorTotal: 2, lossValorTotal: 3, isOverclock: false },
  { year: 3, spaceCap: 5, winValorTotal: 4, lossValorTotal: 6, isOverclock: false },
  { year: 4, spaceCap: 6, winValorTotal: 6, lossValorTotal: 9, isOverclock: false },
  { year: 5, spaceCap: 7, winValorTotal: 8, lossValorTotal: 12, isOverclock: true },
];

export function getSpaceCapForYear(year: number): number {
  const entry = YEAR_SCHEDULE.find((y) => y.year === year);
  return entry ? entry.spaceCap : 7;
}

export function getUsedSpace(formation: readonly PlacedUnit[]): number {
  return formation.reduce((sum, u) => sum + CLASS_DEFS[u.classId].space, 0);
}

export function getInvestedValor(formation: readonly PlacedUnit[]): number {
  return formation.reduce((sum, u) => sum + TIER_BONUSES[u.tier].valorTotal, 0);
}

export function getUpgradeCostToNextTier(tier: Tier): number {
  if (tier === 1) return 2;
  if (tier === 2) return 3;
  return 0;
}

export function validateFormation(
  formation: readonly PlacedUnit[],
  team: Team,
  spaceCap: number,
  totalValorEarned: number
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (formation.length === 0) {
    issues.push({
      code: 'EMPTY_BOARD',
      message: 'Deploy at least 1 unit onto the board.',
      unitIds: [],
    });
  }

  const usedSpace = getUsedSpace(formation);
  if (usedSpace > spaceCap) {
    issues.push({
      code: 'OVER_SPACE',
      message: `Over Army Size by ${usedSpace - spaceCap}`,
      unitIds: formation.map((u) => u.id),
    });
  }

  const investedValor = getInvestedValor(formation);
  if (investedValor > totalValorEarned) {
    const short = investedValor - totalValorEarned;
    issues.push({
      code: 'OVER_VALOR',
      message: `Not enough Valor (short by ${short})`,
      unitIds: formation.filter((u) => u.tier > 1).map((u) => u.id),
    });
  }

  const byHex = new Map<string, PlacedUnit[]>();
  const invalidZoneIds: string[] = [];
  for (const unit of formation) {
    if (!isValidHex(unit.q, unit.r) || !isHexInTeamZone(unit.q, unit.r, team)) {
      invalidZoneIds.push(unit.id);
    }
    const key = hexKey(unit.q, unit.r);
    const list = byHex.get(key) ?? [];
    list.push(unit);
    byHex.set(key, list);
  }

  if (invalidZoneIds.length > 0) {
    issues.push({
      code: 'INVALID_ZONE',
      message: `${invalidZoneIds.length} unit(s) outside valid zone`,
      unitIds: invalidZoneIds,
    });
  }

  for (const [, units] of byHex.entries()) {
    if (units.length > 1) {
      issues.push({
        code: 'SHARED_HEX',
        message: `${units.length} units share a hex`,
        unitIds: units.map((u) => u.id),
      });
    }
  }

  return issues;
}

let idCounter = 1;
export function nextUnitId(prefix = 'u'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function cloneFormation(formation: readonly PlacedUnit[]): PlacedUnit[] {
  return formation.map((u) => ({ ...u }));
}

export function autoFillFormation(
  spaceCap: number,
  availableValor: number,
  team: Team
): PlacedUnit[] {
  // Deterministic sensible heuristic squad: prioritize 1 tank, backline DPS, mage/bruiser/assassin
  const frontRow = team === 'player' ? 2 : 5;
  const midRow = team === 'player' ? 1 : 6;
  const backRow = team === 'player' ? 0 : 7;

  const slots: Array<{ classId: UnitClassId; col: number; row: number }> = [
    { classId: 'knight', col: 3, row: frontRow },
    { classId: 'archer', col: 1, row: backRow },
    { classId: 'mage', col: 3, row: midRow },
    { classId: 'barbarian', col: 2, row: frontRow },
    { classId: 'assassin', col: 5, row: frontRow },
    { classId: 'archer', col: 5, row: backRow },
    { classId: 'mage', col: 4, row: midRow },
    { classId: 'barbarian', col: 4, row: frontRow },
    { classId: 'assassin', col: 1, row: frontRow },
    { classId: 'archer', col: 3, row: backRow },
  ];

  const chosen: PlacedUnit[] = [];
  const usedHexes = new Set<string>();
  let spaceLeft = spaceCap;

  for (const s of slots) {
    const cost = CLASS_DEFS[s.classId].space;
    if (cost <= spaceLeft) {
      const coord = offsetToAxial(s.col, s.row);
      const k = hexKey(coord.q, coord.r);
      if (!usedHexes.has(k)) {
        usedHexes.add(k);
        chosen.push({
          id: nextUnitId(team === 'player' ? 'p' : 'ai'),
          classId: s.classId,
          tier: 1,
          q: coord.q,
          r: coord.r,
        });
        spaceLeft -= cost;
      }
    }
  }

  // Upgrade priority: carries (archer, mage, assassin, barbarian) then knight
  const priorityOrder: UnitClassId[] = ['archer', 'mage', 'assassin', 'barbarian', 'knight'];
  let valorLeft = availableValor;

  // First pass: upgrade to Tier 2 (2 Valor)
  for (const cls of priorityOrder) {
    for (const u of chosen) {
      if (u.classId === cls && u.tier === 1 && valorLeft >= 2) {
        u.tier = 2;
        valorLeft -= 2;
      }
    }
  }
  // Second pass: upgrade to Tier 3 (3 more Valor)
  for (const cls of priorityOrder) {
    for (const u of chosen) {
      if (u.classId === cls && u.tier === 2 && valorLeft >= 3) {
        u.tier = 3;
        valorLeft -= 3;
      }
    }
  }

  return chosen;
}

export function getClassNameForTeam(classId: UnitClassId, team: Team): string {
  return team === 'player' ? CLASS_DEFS[classId].playerName : CLASS_DEFS[classId].aiName;
}

export function isValidClassId(val: string): val is UnitClassId {
  return (UNIT_CLASS_IDS as string[]).includes(val);
}

let activeBenchDragClass: UnitClassId | null = null;

export function setActiveBenchDragClass(cls: UnitClassId | null): void {
  activeBenchDragClass = cls;
}

export function getActiveBenchDragClass(): UnitClassId | null {
  return activeBenchDragClass;
}
