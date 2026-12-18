import test from 'node:test';
import assert from 'node:assert/strict';
import { blockCollector, interval, rates, recovery, inference, deployments, adaptation } from './core/stats';
import { createExperimentPreset } from './core/presets';
import { ExperimentRunnerController } from './runner/experimentRunner';
test('3/4, 9/15, Year 5 1/1, partial, empty and controls', () => {
  const rows = ['WWW', 'LWWW', 'WLWLW', 'LLL'].map((s) => ({
    complete: true,
    role: 'test',
    branchId: 'adaptive',
    aiWonMatch: s.endsWith('W'),
    yearResults: [...s].map((c) => (c === 'W' ? 'ai' : 'player')),
  }));
  const r = rates([
    ...rows,
    { ...rows[0], complete: false },
    { ...rows[0], branchId: 'frozen' },
    { ...rows[0], role: 'observation' },
  ] as any);
  assert.equal(r.mwr.rate, 0.75);
  assert.equal(
    r.ywr.reduce((s, x) => s + x.wins, 0),
    9,
  );
  assert.equal(
    r.ywr.reduce((s, x) => s + x.total, 0),
    15,
  );
  assert.deepEqual(r.ywr[4], { wins: 1, total: 1, rate: 1 });
  assert.equal(rates([]).mwr.rate, null);
});
test('recovery, right censoring and keyed whole-run intervals', () => {
  const pre = Array(5).fill(1);
  assert.equal(recovery(pre, [0, 0.9, 0.9, 0.9])?.checkpoint, 4);
  assert(recovery(pre, [1, 1, 0, 1, 1])?.censored);
  assert.equal(recovery(Array(5).fill(0), [1]), null);
  const x = [1, 2, 3, 4].map((run) => ({ run, sequence: run % 2, value: run % 2 }));
  assert.deepEqual(interval(x, 42), { mean: 0.5, lower: 0.5, upper: 0.5 });
  assert.equal(interval(x.slice(0, 1), 42), null);
  const c = createExperimentPreset('A_competitive');
  c.epochsPerRun = 1;
  c.evaluationMatchesPerEpoch = 1;
  const rows = Array.from({ length: 32 }, (_, i) =>
    c.controllers.map((controllerId) => ({
      controllerId,
      runIndex: i + 1,
      experimentId: c.id,
      epoch: 1,
      evalIndex: 1,
      caseKey: String(i),
      id: i + controllerId,
      complete: true,
      role: 'test',
      branchId: 'adaptive',
      aiWonMatch: controllerId === 'ga_pso',
      yearResults: [],
    })),
  ).flat() as any;
  assert.equal(inference(rows, c)?.hybridMinusGaPP?.mean, 100);
  assert.equal(inference(rows.slice(1), c), null);
  assert.equal(inference([...rows.slice(1), rows[2]], c), null);
  c.budget.design = 'equal_component';
  assert.equal(inference(rows, c)?.interactionPP?.lower, 100);
});
test('D matched conditions, per-decision samples and isolated state', async () => {
  const c = createExperimentPreset('D_scalability');
  c.classification = 'fixture';
  c.controllers = ['rule_based'];
  c.independentRuns = 1;
  c.epochsPerRun = 1;
  c.switchingSchedule = [{ startEpoch: 1, endEpoch: 1, strategyId: 'protected_backline' }];
  const r = await new ExperimentRunnerController().run(c);
  assert.equal(r.matches.length, 0);
  assert.equal(Object.keys(r.checkpoint.controllerStates).length, 3);
  assert.deepEqual(
    deployments(r.battles).map((d) => d.n),
    [4, 4, 4],
  );
  for (const b of r.battles) {
    assert(b.decisionMs.length > 0);
    assert([...b.playerFormation, ...b.aiFormation].every((u) => u.tier === 1));
  }
});

test('paired switch differences use percentage points and all three switches', () => {
  const c = createExperimentPreset('B_adaptive');
  c.controllers = ['rule_based'];
  const rows = [];
  for (let epoch = 1; epoch <= 100; epoch++) {
    for (let i = 1; i <= 4; i++) {
      for (const branchId of ['adaptive', 'previous_history', 'frozen']) {
        rows.push({
          controllerId: 'rule_based',
          runIndex: 1,
          epoch,
          role: 'test',
          complete: true,
          caseKey: epoch + '/' + i,
          branchId,
          aiWonMatch: i <= (branchId === 'adaptive' ? 3 : branchId === 'frozen' ? 1 : 2),
        });
      }
    }
  }
  const a = adaptation(rows as any, c);
  assert.equal(a.switches.length, 3);
  assert.equal(a.recovered.rate, 1);
  assert.equal(a.differences.filter((d) => d.transfer).length, 3);
  assert(a.differences.every((d) => d.updatingPP === 50 && d.freshPP === 25));
  rows.pop();
  assert.equal(adaptation(rows as any, c).differences.at(-1)?.updatingPP, null);
});

test('cohort diversity preserves duplicates and position across partition boundaries', () => {
  const army = [
    { classId: 'knight', tier: 1, q: 5, r: 1 },
    { classId: 'knight', tier: 1, q: 6, r: 3 },
  ];
  const entry = {
    role: 'test',
    branchId: 'adaptive',
    controllerId: 'rule_based',
    runIndex: 1,
    block: 0,
    armySizeCondition: 2,
    aiFormation: army,
    decisionMs: [1, 2],
    preparationMs: 8,
  };
  const collector = blockCollector();
  collector.add([entry] as any);
  collector.add([
    { ...entry, aiFormation: [...army].reverse() },
    { ...entry, aiFormation: [army[0], { ...army[1], q: 7 }] },
    { ...entry, block: 1 },
  ] as any);
  const [first, next] = collector.finish();
  assert.equal(first.composition, 1 / 3);
  assert.equal(first.position, 2 / 3);
  assert.equal(first.decisions, 6);
  assert.equal(next.composition, 1);
});
