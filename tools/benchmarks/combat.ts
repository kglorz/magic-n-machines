import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { runBattleSimulation as simulateReference } from '../../src/game/engine/simulator';
import { runBattleSimulation as simulateBrowser } from '../../src/game/engine/framework/combat';
import { framework, initializeFramework } from '../../src/game/engine/framework/runtime';
import { deploymentHex } from '../../src/game/engine/hex';
import { getDefaultPSOProfile, RULES_11_CHANGES, RULES_12_CHANGES, RULES_13_CHANGES, withGameplayChanges } from '../../src/game/engine/classes';
import { runGeneticAlgorithm } from '../../src/game/engine/ga';
import { runSharedPSO } from '../../src/game/engine/optimization/sharedPso';
import { CAMPAIGN_CONTROLLERS, LEGACY_CONTROLLERS } from '../../src/game/engine/combat/controllerPolicy';
import type { Team, UnitClassId } from '../../src/game/engine/types';

const tiers = [1, 2, 3] as const;
const placements = (team: Team, classes: readonly UnitClassId[], tierOffset: number) =>
  classes.map((classId, index) => ({
    id: team + '-' + index,
    classId,
    tier: tiers[(index + tierOffset) % tiers.length],
    ...deploymentHex(team, index % 3, index % 5 + 1),
  }));

const sampleFormations = [
  [['knight','archer','barbarian','assassin','mage'], ['assassin','knight','mage','archer','barbarian']],
  [['knight','knight','mage','mage','assassin'], ['barbarian','barbarian','archer','archer','knight']],
  [['archer','mage','archer','mage'], ['knight','assassin','assassin','knight']],
  [['knight'], ['knight']],
] as const;
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const cases = sampleFormations.flatMap(([left,right], index) =>
  [101, 239, 449, 823].map((seed, offset) => ({
    playerFormation: placements('player', left, index+offset),
    aiFormation: placements('ai', right, index+offset+1),
    seed,
    isOverclock: offset % 2 === 1,
  })),
);

function runBenchmark(original: boolean, legacy: boolean, wasm: boolean) {
  const runBattleSimulation = wasm ? simulateBrowser : simulateReference;
  const controllers = legacy ? LEGACY_CONTROLLERS : CAMPAIGN_CONTROLLERS;
  const profile = getDefaultPSOProfile(legacy ? 2 : 3);
  const control = { controllers, playerWeights: profile, aiWeights: profile };
  const results = cases.map(options => runBattleSimulation({ ...options, ...control, recordSnapshots: true, recordLogs: true, recordTelemetry: true }));
  const records = results.map((result, i) => ({
    seed: cases[i].seed,
    case: Math.floor(i / 4) + 1,
    winner: result.winner,
    durationMs: result.durationMs,
    survivors: [result.playerSurvivors,result.aiSurvivors],
    events: result.logs.length,
    suddenDeath: result.telemetry?.enteredSuddenDeath,
    resultSha256: hash(withoutNativeFitness(result)),
  }));

  const fastOptions = { ...control, recordSnapshots: false, recordLogs: false, recordTelemetry: false };
  for (let pass = 0; pass < 4; pass++) for (const scenario of cases) runBattleSimulation({...scenario, ...fastOptions});
  const durationSamples = Array.from({length: 5}, () => {
    const start = performance.now();
    for (let pass = 0; pass < 5; pass++) for (const scenario of cases) runBattleSimulation({...scenario, ...fastOptions});
    return (performance.now() - start) / (5 * cases.length);
  }).sort((a,b) => a-b);

  const gaOptions = {epoch: 1, year: 1, spaceCap: 3, valorCap: 5, difficulty: 'easy' as const, currentEpochLogs: [], trainingHistory: [], aiWeights: profile, controllers, seed: 593, improvedExecution: !original, improvedOpponentModel: !original};
  const psoOptions = { ...cases[12], difficulty: 'normal' as const, seed: 593 };
  const ga = wasm ? framework().runGA(gaOptions, undefined) : runGeneticAlgorithm(gaOptions);
  const pso = legacy ? null : wasm ? framework().runPSO(psoOptions, undefined) : runSharedPSO(psoOptions);
  const withoutElapsed = <T extends { elapsedMs: number; diagnostics?: unknown }>({ elapsedMs, diagnostics, ...result }: T) => result;
  return {
    records,
    aggregateSha256: hash(records),
    simulationMsPerBattle: durationSamples,
    medianMsPerBattle: durationSamples[2],
    ga: { sha256: hash(withoutElapsed(ga)), battles: ga.battlesSimulated, generations: ga.generationsRun, cutoff: ga.cutoffReason },
    pso: pso ? { sha256: hash({ profile: pso.sharedProfile, revision: pso.sharedMemory.revision, source: pso.shared.profileSource }),
      battles: pso.battlesSimulated, cutoff: pso.cutoffReason, updatedIterations: pso.shared.advancedSwarmIterations } : null,
  };
}

function withoutNativeFitness(result: ReturnType<typeof simulateReference> | ReturnType<typeof simulateBrowser>) {
  if (!('nativeFitness' in result)) return result;
  const { nativeFitness, ...presentation } = result;
  return presentation;
}

const args = process.argv.slice(2);
const original = args.includes('--original');
const rules11 = args.includes('--rules-11');
const rules12 = args.includes('--rules-12');
const rules13 = args.includes('--rules-13');
const legacy = args.includes('--legacy-controller');
const wasm = args.includes('--wasm');
const [flag, referencePath, ...extra] = args.filter((arg) => !['--original', '--rules-11', '--rules-12', '--rules-13', '--legacy-controller', '--wasm'].includes(arg));
if (Number(original) + Number(rules11) + Number(rules12) + Number(rules13) + Number(legacy) > 1 || extra.length ||
  (wasm && (original || rules11 || rules12 || rules13 || legacy)) ||
  (flag !== undefined && (flag !== '--compare' || !referencePath))) {
  throw new Error('Usage: npm run benchmark:combat -- [--original | --rules-11 | --rules-12 | --rules-13 | --legacy-controller | --wasm] [--compare path/to/report.json]');
}
if (wasm) await initializeFramework(false, new URL('../../public/framework/', import.meta.url));
const historical = original ? [] : rules11 ? RULES_11_CHANGES : rules12 ? RULES_12_CHANGES : rules13 || legacy ? RULES_13_CHANGES : null;
const report = historical ? withGameplayChanges(historical, () => runBenchmark(original, !rules13, false)) : runBenchmark(false, legacy, wasm);
console.log(JSON.stringify(report, null, 2));
if (referencePath) {
  const reference = JSON.parse(readFileSync(referencePath, 'utf8').replace(/^\uFEFF/, '')) as typeof report;
  if (report.aggregateSha256 !== reference.aggregateSha256) {
    console.error('Recorded battle outputs differ from the reference.');
    process.exitCode = 1;
  }
  for (const optimizer of ['ga', 'pso'] as const) {
    const current = report[optimizer];
    const previous = reference[optimizer];
    if (!current || !previous || current.sha256 === previous.sha256) continue;
    if (current.cutoff === 'deadline' || previous.cutoff === 'deadline') {
      console.error(optimizer.toUpperCase() + ' reached its wall-clock deadline. Compare completed runs or use the fixed-clock optimizer regression test.');
    } else {
      console.error(optimizer.toUpperCase() + ' completed with a different result.');
      process.exitCode = 1;
    }
  }
}
