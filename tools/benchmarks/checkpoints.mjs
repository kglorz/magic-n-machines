// Run with node --import tsx. Old optimizers live only in a temporary Git export.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initializeFramework } from '../../src/game/engine/framework/runtime.ts';
import { benchmarkScenario } from '../../src/game/engine/optimization/benchmarkScenarios.ts';
import { ARCHETYPES } from '../../src/game/engine/optimization/intelligenceTypes.ts';
import { legalDeployment } from '../../src/game/engine/optimization/strategy.ts';
import { getDefaultPSOProfile } from '../../src/game/engine/classes.ts';

const [version, count = '30', start = '0'] = process.argv.slice(2);
const legacy = version === 'a605589';
const native = await initializeFramework(false, pathToFileURL(resolve(process.env.MNM_CHECKPOINT_FRAMEWORK ?? 'public/framework') + '/'));
const fixed = getDefaultPSOProfile();
const temp = mkdtempSync(resolve('build/checkpoint-'));
const edit = (file, pattern, replacement) => {
  const path = resolve(temp, 'src/game/engine', file);
  const code = readFileSync(path, 'utf8');
  if (!code.includes(pattern)) throw Error('Unknown cutoff at ' + path);
  writeFileSync(path, code.replace(pattern, replacement));
};
const load = file => import(pathToFileURL(resolve(temp, 'src/game/engine', file)).href);
try {
  let deploy = native.runGA, tune = native.runPSO;
  if (legacy || version === '965fe62') {
    const archive = resolve(temp, 'source.tar');
    execFileSync('git', ['archive', '-o', archive, version, 'src/game/engine', 'src/engine']);
    execFileSync('tar', ['-xf', archive, '-C', temp]);
    // Impose identical simulation ceilings at existing cancellation points.
    edit('ga.ts', 'if(performance.now()>=deadline){cutoff=true;return null;}',
      'if(battlesSimulated >= 192){cutoff=true;return null;}');
    if (legacy) edit('pso.ts', 'const trainDeadline = startTime + (fullDeadline - startTime) * 0.7;', 'const trainDeadline = Number.MAX_VALUE;');
    if (legacy) edit('pso.ts', 'if (performance.now() >= deadline) return null;',
      'if (battlesSimulated >= (deadline === trainDeadline ? 84 : 120)) return null;');
    deploy = (await load('ga.ts')).runGeneticAlgorithm;
    tune = legacy ? (await load('pso.ts')).runDualPSO : (await load('optimization/sharedPso.ts')).runSharedPSO;
  } else if (version !== 'live' && version !== 'corrected') throw Error('Expected a605589, 965fe62, live or corrected');
  for (let i = +start; i < +start + +count; i++) {
    const year = 1 + (i + Math.floor(i / 10)) % 5;
    const scene = benchmarkScenario('holdout', year, ARCHETYPES[i % 10], 40 + Math.floor(i / 10));
    const seed = 137821 + i * 120011;
    const common = { year, epoch: 1, searchEpoch: 1, difficulty: 'normal', deterministicSearch: true };
    const ga = deploy({ ...common, seed: seed + 1077 + 77 * (year - 1), maxBattles: 192,
      spaceCap: scene.spaceCap, valorCap: scene.aiValor, opponentValorCap: scene.playerValor,
      learningMode: 'progression', aiWeights: fixed, fixedOpponentWeights: fixed, trainingHistory: [], currentEpochLogs: [] }, undefined);
    if (!legalDeployment(ga.formation, 'ai', scene.spaceCap, scene.aiValor)) throw Error(scene.id);
    const field = { playerFormation: scene.playerFormation, aiFormation: ga.formation, isOverclock: scene.isOverclock };
    const pso = tune({ ...common, ...field, seed: seed + year * 313, previousAiWeights: fixed, previousPlayerWeights: fixed,
      autoTunePlayer: true, application: { enabled: true, applyTo: { player: true, ai: true } }, maxBattles: 240 }, undefined);
    if (pso.battlesSimulated > 240 || ga.battlesSimulated > 192) throw Error('Budget exceeded');
    const play = (playerWeights, aiWeights) => Array.from({ length: 4 }, (_, stream) =>
      native.simulate({ ...field, playerWeights, aiWeights, controllers: { player: 'advanced', ai: 'advanced' },
        seed: seed + 400003 + stream, recordSnapshots: false, recordLogs: false }).nativeFitness.ai);
    console.log(JSON.stringify({ version, i, seed, scene: scene.id, ga: ga.battlesSimulated, generations: ga.generationsRun,
      gaMs: ga.elapsedMs, pso: pso.battlesSimulated, psoMs: pso.elapsedMs, stage: ga.diagnostics?.selectionStage,
      predicted: ga.winRate, ...field, fixed: play(fixed, fixed), hybrid: play(pso.playerWeights, pso.aiWeights) }));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
