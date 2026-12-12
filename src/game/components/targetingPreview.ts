import { CLASS_DEFS, getDefaultPSOProfile } from '../engine/classes';
import { selectOpeningTarget } from '../engine/framework/previews';
import type { CombatControllers } from '../engine/combat/controllerPolicy';
import { AxialCoord, ClassPSOProfile, PlacedUnit, Team, UnitClassId } from '../engine/types';

export interface FirstTargetPrediction {
  unitId: string;
  unitTeam: Team;
  targetId: string;
  targetTeam: Team;
  targetClassId: UnitClassId;
  targetTier: 1 | 2 | 3;
  targetQ: number;
  targetR: number;
  blinkTo?: AxialCoord;
}

/**
 * Uses the simulator's target selection on the opening board state.
 */
export function predictFirstTarget(
  selectedUnitId: string,
  playerUnits: readonly PlacedUnit[],
  aiUnits: readonly PlacedUnit[],
  playerWeights: ClassPSOProfile = getDefaultPSOProfile(),
  aiWeights: ClassPSOProfile = getDefaultPSOProfile(),
  controllers?: CombatControllers,
): FirstTargetPrediction | null {
  const picked = selectOpeningTarget(selectedUnitId, playerUnits, aiUnits, playerWeights, aiWeights, controllers);
  if (!picked) return null;

  return {
    unitId: selectedUnitId,
    unitTeam: picked.team === 'ai' ? 'player' : 'ai',
    targetId: picked.id,
    targetTeam: picked.team,
    targetClassId: picked.classId,
    targetTier: picked.tier,
    targetQ: picked.q,
    targetR: picked.r,
  };
}

export function formatUnitShortName(classId: UnitClassId, team: Team, tier: 1 | 2 | 3): string {
  const def = CLASS_DEFS[classId];
  return `${team === 'player' ? def.playerName : def.aiName} T${tier}`;
}
