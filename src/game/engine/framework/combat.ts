import type { SimulationOptions } from '../combat/state';
import { projectBattle } from './combatPresentation';
import { describeFrameworkError, framework, FrameworkError, orderedOptions, publishDiagnostics } from './runtime';

export function runBattleSimulation(options: SimulationOptions) {
  const native = framework();
  try {
    const packet = native.simulate(orderedOptions(options));
    publishDiagnostics();
    return projectBattle(packet, options.recordLogs === true);
  } catch (error) {
    throw new FrameworkError(`WebAssembly combat failed. ${describeFrameworkError(error, native)}`, { cause: error });
  }
}

export function runHeadlessBattleBatch(options: SimulationOptions[]) {
  const native = framework();
  try {
    const results = native.simulateBatch(options.map(orderedOptions));
    publishDiagnostics();
    return results.map(result => projectBattle(result, false));
  } catch (error) {
    throw new FrameworkError(`WebAssembly combat batch failed. ${describeFrameworkError(error, native)}`, { cause: error });
  }
}
