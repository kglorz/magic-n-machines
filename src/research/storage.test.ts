import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createExperimentPreset,
  validateExperimentConfig,
  plannedCounts,
  buildBudgetAllocation,
} from './core/presets';
import { encode, decode, validatePart } from './core/storage';
import { ExperimentRunnerController, type Part } from './runner/experimentRunner';
import { manifest } from './core/protocol';
test('registered plans and invalid settings', () => {
  for (const design of ['equal_total', 'equal_component'] as const) {
    const c = createExperimentPreset('A_competitive');
    c.budget = buildBudgetAllocation(design);
    const m = manifest(c);
    for (let i = 0; i < 8; i++) assert.equal(m.assignments.filter((a) => a.sequence === i).length, 4);
    assert.deepEqual(plannedCounts(c), {
      observations: 12800,
      primary: 51200,
      perControllerRun: 400,
      isolated: 0,
      controls: 0,
      diagnostics: 0,
    });
  }
  const c = createExperimentPreset('pilot');
  assert.deepEqual(validateExperimentConfig(c), []);
  assert.deepEqual(plannedCounts(c), {
    observations: 96,
    primary: 384,
    perControllerRun: 48,
    isolated: 0,
    controls: 384,
    diagnostics: 0,
  });
  for (const patch of [
    { switchingSchedule: [] },
    { budget: { ...c.budget, validationReserve: 16 } },
    { concurrency: 2 },
    { executionMode: 'visual' },
    { switchingSchedule: [{ startEpoch: 1, endEpoch: 12, strategyId: 'custom_missing' }] },
    { valor: [1] },
    { evaluationMatchesPerEpoch: 0 },
  ]) {
    assert(validateExperimentConfig({ ...c, classification: 'custom', ...patch } as any).length);
  }
});
test('atomic publication, archive integrity and replay of uncommitted work', async () => {
  const c = createExperimentPreset('custom');
  c.epochsPerRun = 1;
  c.independentRuns = 2;
  c.controllers = ['rule_based'];
  c.evaluationMatchesPerEpoch = 1;
  c.switchingSchedule = [{ startEpoch: 1, endEpoch: 1, strategyId: 'tank_heavy' }];
  const runner = new ExperimentRunnerController();
  let first!: Part;
  await assert.rejects(
    runner.run(c, [], {
      commit: async (p) => {
        if (first) throw Error('quota');
        first = p;
      },
    }),
    /quota/,
  );
  assert.equal(first.checkpoint.cursor, 1);
  const { bytes } = await encode(first);
  const restored = await decode(bytes);
  assert.equal(restored.record.engineVersion, first.record.engineVersion);
  await assert.rejects(decode(bytes.slice(0, -30)));
  const tail = await runner.run(c, [], {}, restored.checkpoint);
  assert.equal(tail.checkpoint.controllerStates['rule_based/0'].history.length, tail.matches[0].yearsPlayed);
  assert.throws(() => validatePart({ ...first, battles: first.battles.slice(1) }));
  assert.throws(() => validatePart({ ...first, matches: [...first.matches, first.matches[0]] }));
});
