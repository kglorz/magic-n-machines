import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initializeFramework } from '../../src/game/engine/framework/runtime';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { getDefaultPSOProfile } from '../../src/game/engine/classes';
import { createInitialCampaignState } from '../../src/game/engine/persistence';
import { createYearLog } from '../../src/game/campaign/progression';
import { runBattleSimulation } from '../../src/game/engine/framework/combat';

const native = await initializeFramework(false, pathToFileURL(resolve(process.argv[2] ?? 'public/framework') + '/'));
const fixed = getDefaultPSOProfile();
for (const epoch of [1, 4]) {
  for (const year of [1, 3, 5]) {
    const field = benchmarkScenario('training', year, 'balanced', 1);
    const history = Array.from({ length: (epoch - 1) * 5 + year - 1 }, (_, i) => {
      const scene = benchmarkScenario('training', i % 5 + 1, i % 3 ? 'ranged' : 'balanced', i % 2);
      const state = { ...createInitialCampaignState(), ...scene, epoch: 1 + Math.floor(i / 5),
        aiValorEarned: scene.aiValor, playerValorEarned: scene.playerValor, battleSeed: scene.seed };
      return createYearLog(state, runBattleSimulation({ ...scene, playerWeights: fixed, aiWeights: fixed }));
    });
    const result = native.runGA({ difficulty: 'normal', epoch, year, learningMode: 'progression', searchEpoch: epoch,
      spaceCap: field.spaceCap, valorCap: field.aiValor, opponentValorCap: field.playerValor,
      seed: field.seed + 3019, aiWeights: fixed, fixedOpponentWeights: fixed,
      currentEpochLogs: history.filter(r => r.epoch === epoch), trainingHistory: history.filter(r => r.epoch < epoch),
    }, undefined);
    const { generationsRun, uniqueFormationsEvaluated, battlesSimulated, cutoffReason, elapsedMs, diagnostics } = result;
    console.log(JSON.stringify({ epoch, year, generationsRun, uniqueFormationsEvaluated, battlesSimulated,
      cutoffReason, elapsedMs, ...diagnostics }));
  }
}
