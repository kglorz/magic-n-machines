// Independent GA runs with a genuine prior incumbent, before seeing the new board.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { initializeFramework, orderedOptions } from '../../src/game/engine/framework/runtime.ts';
import { getDefaultPSOProfile } from '../../src/game/engine/classes.ts';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes.ts';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios.ts';
import { tacticalProfileIdentity } from '../../src/game/engine/optimization/sharedTacticalMemory.ts';
import { legalDeployment } from '../../src/game/engine/optimization/strategy.ts';

const native = await initializeFramework(false, pathToFileURL(resolve('public/framework') + '/'));
const prior = benchmarkScenario('training', 1, 'infiltration');
const common = { difficulty: 'normal', deterministicSearch: true };
const first = native.runPSO({ ...common, ...prior, seed: prior.seed + 84191, epoch: 1,
  maxBattles: 128, persistentBudgetMs: 850 }, undefined);
assert.equal(first.shared.persistentValidation?.status, 'accepted');
const memory = first.sharedMemory;
const fixed = getDefaultPSOProfile();
const key = profile => createHash('sha256').update(tacticalProfileIdentity(profile)).digest('hex');
const [offset = 0, count = 20] = process.argv.slice(2).map(Number);
for (let id = offset; id < offset + count; id++) {
  const year = id < 10 ? 1 : 3;
  const field = benchmarkScenario('holdout', year, ARCHETYPES[id % 10], 99 + Math.floor(id / 10));
  const seed = 2614501 + 13757 * id;
  for (const arm of ['A', 'incumbent', 'B', 'C', 'D', 'E', 'fresh']) {
    const control = arm === 'E' ? 'basic' : 'advanced';
    const controllers = { player: control, ai: control };
    const use = arm === 'B' || arm === 'C' || arm === 'D' || arm === 'incumbent';
    const sides = profile => ({
      playerWeights: arm === 'C' ? fixed : profile,
      aiWeights: arm === 'D' ? fixed : profile,
    });
    const initial = sides(use ? memory.incumbent : fixed);
    const ga = native.runGA({ ...common, controllers, epoch: 2, year, learningMode: 'progression',
      trainingHistory: [], currentEpochLogs: [], spaceCap: field.spaceCap, valorCap: field.aiValor,
      opponentValorCap: field.playerValor, aiWeights: initial.aiWeights, fixedOpponentWeights: initial.playerWeights,
      seed: seed + 2000 + 77 * year, maxBattles: 96 }, undefined);
    assert.ok(legalDeployment(ga.formation, 'ai', field.spaceCap, field.aiValor));
    const scene = { playerFormation: field.playerFormation, aiFormation: ga.formation, isOverclock: field.isOverclock };
    const p = ['B','C','D','fresh'].includes(arm) && native.runPSO({
      ...common, ...scene, epoch: 2, year, seed: seed + 313 * year, maxBattles: 128, persistentBudgetMs: 850,
      memory: use ? memory : undefined, application: { enabled: true, applyTo: { player: true, ai: true } },
    }, undefined);
    const applied = p ? sides(p.sharedProfile) : initial;
    const scores = Array.from({ length: 4 }, (_, i) => native.simulate(orderedOptions({ ...scene, controllers,
      ...applied, seed: seed + i, recordLogs: false, recordSnapshots: false })).nativeFitness.ai);
    const mean = name => scores.reduce((sum, x) => sum + x[name], 0) / scores.length;
    console.log(JSON.stringify({ id, arm, seed, scenario: field.id, year, army: ga.formation, control,
      ga: ga.battlesSimulated, gaMs: ga.elapsedMs, generations: ga.generationsRun, predicted: ga.winRate,
      prediction: ga.fitness, gaPlayer: key(initial.playerWeights), gaMachine: key(initial.aiWeights),
      playerProfile: key(applied.playerWeights), machineProfile: key(applied.aiWeights),
      pso: p ? p.battlesSimulated : 0, psoMs: p ? p.elapsedMs : 0, advanced: p ? p.shared.advancedSwarmIterations : 0,
      attempts: p ? p.shared.promotionAttempts : [], wins: scores.filter(x => x.won).length,
      fitness: mean('fitness'), hp: mean('hpMargin'), unitMargin: mean('unitMargin') }));
  }
}
