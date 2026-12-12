import type { CombatControllers } from '../combat/controllerPolicy';
import type { BattleUnitState, ClassPSOProfile, PlacedUnit } from '../types';
import { describeFrameworkError, framework, FrameworkError, orderedOptions } from './runtime';

function plan(
  id: string, playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[],
  playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile, controllers?: CombatControllers,
  barrage = false, snapshot?: BattleUnitState[],
) {
  const native = framework();
  try {
    return native.preview(orderedOptions({ playerFormation, aiFormation, playerWeights, aiWeights, controllers,
      seed: 0, isOverclock: false }), id, barrage, snapshot);
  } catch (error) {
    throw new FrameworkError(`WebAssembly targeting preview failed. ${describeFrameworkError(error, native)}`, { cause: error });
  }
}

export function selectOpeningTarget(
  id: string, playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[],
  playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile, controllers?: CombatControllers,
) {
  const result = plan(id, playerFormation, aiFormation, playerWeights, aiWeights, controllers);
  return result && 'id' in result ? result : null;
}

export function previewOpeningArcherBarrage(
  id: string, playerFormation: readonly PlacedUnit[], aiFormation: readonly PlacedUnit[],
  playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile, controllers?: CombatControllers,
) {
  const result = plan(id, playerFormation, aiFormation, playerWeights, aiWeights, controllers, true);
  return result && 'rays' in result ? result : null;
}

export function previewArcherBarrage(
  units: BattleUnitState[], actor: BattleUnitState, playerWeights?: ClassPSOProfile, aiWeights?: ClassPSOProfile,
  controllers?: CombatControllers,
) {
  const result = plan(actor.id, units.filter(unit => unit.team === 'player'), units.filter(unit => unit.team === 'ai'),
    playerWeights, aiWeights, controllers, true, units);
  return result && 'rays' in result ? result : null;
}
