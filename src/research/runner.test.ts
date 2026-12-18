import test from 'node:test';
import assert from 'node:assert/strict';
import { ExperimentRunnerController, score } from './runner/experimentRunner';
import { createExperimentPreset } from './core/presets';
import type { ExperimentConfig } from './core/types';
import { prepare } from './runner/prepare';
export function fixture(): ExperimentConfig {
  return {
    ...createExperimentPreset('custom'),
    classification: 'fixture',
    independentRuns: 1,
    epochsPerRun: 2,
    controllers: ['rule_based'],
    switchingSchedule: [
      { startEpoch: 1, endEpoch: 1, strategyId: 'tank_heavy' },
      { startEpoch: 2, endEpoch: 2, strategyId: 'dispersed' },
    ],
  };
}
test('all terminal scores and no partial or extra Years', () => {
  for (const s of ['WWW', 'LWWW', 'WLWLW', 'LLL', 'WLLL', 'WWLLL']) {
    const a = s.split('W').length - 1;
    assert.equal(score([...s].map((c) => (c === 'W' ? 'ai' : 'player'))), a + '-' + (s.length - a));
  }
  assert.equal(score(['ai', 'ai']), undefined);
  assert.throws(() => score(Array(4).fill('ai')));
});
test('independent heldouts, transfer controls, matched rule and deterministic restore', async () => {
  const c = fixture(),
    runner = new ExperimentRunnerController();
  const all = await runner.run(c);
  assert.equal(all.matches.length, 18);
  for (const m of all.matches.filter((m) => m.branchId === 'frozen')) {
    const a = all.matches.find((x) => x.caseKey === m.caseKey && x.branchId === 'adaptive')!;
    assert.deepEqual(a.yearResults, m.yearResults);
  }
  const one = await runner.run(c, [], { onCheckpoint: () => runner.stop() });
  const tail = await runner.run(c, [], {}, one.checkpoint);
  assert.deepEqual(tail.checkpoint.controllerStates, all.checkpoint.controllerStates);
  assert.deepEqual(
    [...one.battles, ...tail.battles].map((b) => [b.id, b.seed, b.winner]),
    all.battles.map((b) => [b.id, b.seed, b.winner]),
  );
  const fewer = await runner.run({ ...c, evaluationMatchesPerEpoch: 1 });
  assert.deepEqual(fewer.checkpoint.controllerStates, all.checkpoint.controllerStates);
  assert(all.checkpoint.branchStates['rule_based/0'].history.every((l) => l.epoch === 1));
  const x = prepare(
    {
      year: 5,
      controllerId: 'ga_pso',
      size: 7,
      valor: 8,
      branchId: 'frozen',
      state: one.checkpoint.controllerStates['rule_based/0'],
    } as any,
    {} as any,
  );
  assert.equal(x.policy.formation.length, 7);
  assert.equal(x.metrics.gaBattlesConsumed + x.metrics.psoBattlesConsumed, 0);
});

test('PSO comparison branches, checkpoint order, transfer and fresh information', async () => {
  const c = fixture();
  c.epochsPerRun = 3;
  c.switchingSchedule[1].endEpoch = 3;
  c.evaluationMatchesPerEpoch = 1;
  c.controllers = ['rule_based', 'pso_only'];
  c.diagnostic = true;
  c.psoParams.swarmSizeOverride = 2;
  c.psoParams.iterationsOverride = 2;
  c.loggingLevel = 'DETAILED';
  const runner = new ExperimentRunnerController();
  const main = await runner.run(c);
  const previous = main.searches.filter((x) => x.id.includes('/previous_history/'));
  assert(previous.length >= 6);
  for (const x of previous)
    assert(x.history.every((id) => id.startsWith(c.id + '/1/1/') && id.includes('/observation/')));
  assert(!main.searches.some((x) => x.id.includes('/frozen/')));
  assert(main.searches.some((x) => x.id.includes('/1/3/') && x.history.some((id) => id.includes('/1/2/'))));
  assert.equal(main.matches.filter((x) => x.role === 'diagnostic').length, 3);
  const transfer = main.battles.filter((b) => b.epoch === 2 && b.controllerId === 'pso_only' && b.role === 'test');
  for (const b of transfer.filter((b) => b.branchId === 'previous_history')) {
    const a = transfer.find((a) => a.branchId === 'adaptive' && a.caseKey === b.caseKey)!;
    assert.deepEqual(a.aiWeights, b.aiWeights);
    assert.deepEqual(a.tacticalDecisions, b.tacticalDecisions);
  }
  const reversed = { ...c, controllers: [...c.controllers].reverse() };
  const first = await runner.run(reversed, [], { onCheckpoint: () => runner.stop() });
  const tail = await runner.run(reversed, [], {}, JSON.parse(JSON.stringify(first.checkpoint)));
  const stable = (rows: typeof main.battles) =>
    rows
      .map((b) => [b.id, b.winner, b.seed, b.aiFormation, b.aiWeights, b.tacticalDecisions])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  assert.deepEqual(stable(main.battles), stable([...first.battles, ...tail.battles]));
});
