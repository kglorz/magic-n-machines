import assert from 'node:assert/strict';
import test from 'node:test';
import { ablations, condition, displayArm, displayReport, mainArms } from './ui/conditions';
import { checkBrowserJournal } from './ui/browserJournal';
import transition from './ui/browserLabels.json';
import { arms, budgets, caps, development, manifest, primary } from './v4/design';
import { report } from './v4/report';

const runtime = { revision: 'same', node: 'browser', hardware: 'host', concurrency: 1, digest: transition.before };
const old = manifest(runtime, {}, [], development, 'pilot');

test('PSO integrates weighted scoring in the four primary groups and stays off for ablations', () => {
  assert.deepEqual(mainArms, ['R', 'G', 'P', 'H']);
  assert.deepEqual(new Set(mainArms), new Set(primary));
  assert.deepEqual(ablations('equal_total'), ['D']);
  assert.deepEqual(ablations('equal_component'), ['D', 'F']);
  for (const budget of budgets) {
    for (const id of [...mainArms, ...ablations(budget)]) {
      const row = displayArm(id);
      assert.equal(row.controllerId, arms[id].controllerId);
      assert.equal(row.weightSource, arms[id].weightSource);
      assert.equal(row.formation === 'GA', caps(id, budget).ga > 0);
      assert.equal(row.combat === 'PSO tactics', caps(id, budget).pso > 0);
      assert.equal(row.group === 'Supplementary', ['D', 'F'].includes(id));
      assert.equal(row.combat === 'Default weights', ['D', 'F'].includes(id));
    }
  }
  assert.deepEqual(condition('rule_based', 'diagnostic'), displayArm('D'));
  assert.deepEqual(condition('pso_only'), displayArm('P'));
});

test('browser report groups and labels never mutate the sealed study or raw report', () => {
  const raw = report([], old);
  const before = JSON.stringify([old, raw]);
  const shown = displayReport(raw);
  assert.equal(JSON.stringify([old, raw]), before);
  assert.doesNotMatch(JSON.stringify(shown), /WTC|Weighted Tactical Controller/);
  for (const e of shown.estimates) {
    assert.deepEqual(e.diagnostic.map(x => x.arm), ablations(e.budget));
    assert.deepEqual(e.main.map(x => x.arm), [...primary]);
    assert.ok(e.main.every(x => x.group === 'Primary' && x.rate === null));
    assert.ok(e.reserve.every(x => x.group === 'Primary'));
  }
});

test('same-checkout browser labels preserve the original checksum root and strict compatibility', () => {
  const updated = { ...old, runtime: { ...runtime, digest: transition.after } };
  checkBrowserJournal(old, updated);
  checkBrowserJournal(updated, updated);
  assert.equal(old.runtime.digest, transition.before);
  for (const change of [{ digest: 'unknown' }, { revision: 'different' }, { hardware: 'other' }, { concurrency: 2 }]) {
    assert.throws(() => checkBrowserJournal(old, { ...updated, runtime: { ...updated.runtime, ...change } }));
  }
  assert.throws(() => checkBrowserJournal(old, { ...updated, hashes: { altered: 'value' } }));
});
