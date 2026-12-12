import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { initializeFramework } from '../../src/game/engine/framework/runtime';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes';

const native = await initializeFramework(false, pathToFileURL(resolve(process.argv[2] ?? 'public/framework') + '/'));
for (const sides of [2, 1]) {
  for (const [i, kind] of ARCHETYPES.entries()) {
    const year = 1 + i % 5;
    const scene = benchmarkScenario('training', year, kind, i % 2);
    const { shared: d, elapsedMs } = native.runPSO({
      ...scene, seed: scene.seed + 84191, difficulty: 'normal', epoch: 1, persistentBudgetMs: 850,
      application: { enabled: true, applyTo: { player: sides === 2, ai: true } },
    }, undefined);
    console.log(JSON.stringify({ id: scene.id, sides, elapsedMs, ...d }));
  }
}
