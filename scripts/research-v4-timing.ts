// Standalone, development-only latency check. No training, state updates or match inference.
import { cpus, arch, platform, totalmem } from 'node:os';
import { readFileSync } from 'node:fs';
import { researchSource } from './research-source.mjs';
import { runBattleSimulation } from '../src/game/engine/simulator';
import { getDefaultPSOProfile } from '../src/game/engine/classes';
import { assertArmy, fixedArmy, seedFor } from '../src/research/core/protocol';
import { generateOpponentFormation } from '../src/research/opponents/strategies';
import { arms, check, terms } from '../src/research/v4/design';
import { auditKit, pinned, type Files } from '../src/research/v4/kit';
import { controllersFor } from '../src/research/v4/runner';
import { quantile } from '../src/research/v4/stats';

const namespace = 'mnm-v4-isolated-timing-development';
const kit = await auditKit(
  Object.fromEntries(
    Object.keys(pinned).map((f) => [f, readFileSync('src/research/v4/kit/' + f, 'utf8')]),
  ) as Files,
);
const conditions = [3, 5, 7].flatMap((size) => (['R', 'D'] as const).map((arm) => ({ size, arm })));
const repeats = 24,
  warmup = 6;
const trials: Array<
  (typeof conditions)[number] & { repeat: number; seed: number; combatMs: number; decisions: number[] }
> = [];
for (let i = -warmup; i < repeats; i++) {
  const offset = (i + warmup) % conditions.length;
  for (const { size, arm } of [...conditions.slice(offset), ...conditions.slice(0, offset)]) {
    const aiFormation = fixedArmy(size, 0);
    const playerFormation = generateOpponentFormation({
      strategyId: 'dispersed',
      spaceCap: size,
      year: 5,
      team: 'player',
      variantSeed: seedFor(namespace, i, 'layout'),
      valorCap: 0,
      allowUpgrades: false,
    });
    assertArmy(aiFormation, 'ai', size, 0);
    assertArmy(playerFormation, 'player', size, 0);
    check(
      kit.permitted(5, playerFormation) && [...aiFormation, ...playerFormation].every((u) => u.tier === 1),
      'Invalid timing panel',
    );
    const decisions: number[] = [];
    const seed = seedFor(namespace, i, 'combat');
    const input = {
      aiFormation,
      playerFormation,
      seed,
      isOverclock: true,
      controllers: controllersFor(arm),
      aiWeights: getDefaultPSOProfile(),
      playerWeights: getDefaultPSOProfile(),
      recordLogs: false,
      recordTelemetry: false,
      recordSnapshots: false,
      onMachineDecisionMs: (ms: number) => decisions.push(ms),
    };
    const start = performance.now();
    runBattleSimulation(input);
    const combatMs = performance.now() - start;
    if (i >= 0) trials.push({ arm, size, repeat: i, seed, combatMs, decisions });
  }
}
const summary = conditions.map(({ size, arm }) => {
  const batch = trials.filter((t) => t.arm === arm && t.size === size);
  const decisions = batch.flatMap((t) => t.decisions);
  check(batch.length === repeats && decisions.length, 'Incomplete timing samples');
  const stats = (values: number[]) => ({
    n: values.length,
    median: quantile(values, 0.5),
    p95: quantile(values, 0.95),
  });
  return {
    size,
    arm,
    ...arms[arm],
    combatMs: stats(batch.map((t) => t.combatMs)),
    decisionMs: stats(decisions),
  };
});
console.log(
  JSON.stringify({
    terms,
    excluded: true,
    namespace,
    year: 5,
    tier: 1,
    valor: 0,
    source: researchSource(),
    warmup,
    repeats,
    concurrency: 1,
    hardware: [platform(), arch(), cpus()[0].model, cpus().length, totalmem()],
    node: process.version,
    summary,
    trials,
  }),
);
