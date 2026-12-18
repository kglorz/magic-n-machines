import test from 'node:test';
import assert from 'node:assert/strict';
import { checkpointSize, type RunnerProgress } from './runner/progress';
import { createExperimentPreset } from './core/presets';
import { ExperimentRunnerController, type Part } from './runner/experimentRunner';
import type { ExperimentConfig, LiveRunnerStats } from './core/types';

test('pilot counts comparison branches only after switching', () => {
  const pilot = createExperimentPreset('pilot');
  assert.equal(checkpointSize(pilot, false), 20);
  assert.equal(checkpointSize(pilot, true), 52);
  assert.equal(checkpointSize({ ...pilot, diagnostic: true }, true), 56);
  const scale = createExperimentPreset('D_scalability');
  assert.equal(
    checkpointSize(scale, false),
    scale.scalabilityArmySizes.length * scale.controllers.length * (1 + scale.evaluationMatchesPerEpoch),
  );
});

function small(): ExperimentConfig {
  return {
    ...createExperimentPreset('custom'),
    classification: 'fixture',
    controllers: ['rule_based'],
    independentRuns: 1,
    epochsPerRun: 2,
    evaluationMatchesPerEpoch: 1,
    diagnostic: true,
    switchingSchedule: [
      { startEpoch: 1, endEpoch: 1, strategyId: 'balanced' },
      { startEpoch: 2, endEpoch: 2, strategyId: 'dispersed' },
    ],
  };
}

test('live progress is independent of committed data, including stop, failure and resume', async () => {
  const c = small();
  const runner = new ExperimentRunnerController();
  const events: RunnerProgress[] = [];
  const saved: Part[] = [];
  const stopped = await runner.run(c, [], {
    onProgress(p) {
      events.push(p);
      if (p.stats.currentEpoch === 2 && p.completed === 1) runner.stop();
    },
    async commit(part) {
      assert.equal(events.at(-1)!.stage, 'saving');
      assert.equal(events.at(-1)!.stats.completedEpochs, 0);
      saved.push(part);
    },
  });
  assert.equal(saved.length, 1);
  const [first] = saved;
  assert.equal(events[0].stats.totalSimulatedBattles, 0);
  assert(
    events.some(
      (p) =>
        p.stats.currentYear === 2 &&
        p.completed === 0 &&
        p.stats.totalSimulatedBattles === 1 &&
        p.aiWins + p.playerWins === 1,
    ),
  );
  assert(events.some((p) => p.role === 'diagnostic' && p.total === 3));
  assert.equal(stopped.record.status, 'stopped');
  assert.equal(stopped.record.stats.completedEpochs, 1);
  assert.equal(stopped.record.stats.completedMatches, 3);
  assert.equal(stopped.record.stats.totalSimulatedBattles, first.battles.length);
  assert(events.at(-1)!.stats.totalSimulatedBattles > first.battles.length);
  const resume = first.checkpoint;
  const errors: LiveRunnerStats[] = [];
  await assert.rejects(
    runner.run(
      c,
      [],
      {
        onProgress(p) {
          p.stats.completedMatches = -1;
        },
        onStats(s) {
          if (s.status === 'error') errors.push(s);
        },
        async commit() {
          throw Error('quota');
        },
      },
      resume,
    ),
    /quota/,
  );
  assert.equal(errors.length, 1);
  const [errorStats] = errors;
  assert.equal(errorStats.completedMatches, 3);
  assert.equal(errorStats.totalSimulatedBattles, first.battles.length);
  const resumed: RunnerProgress[] = [];
  const final = await runner.run(c, [], { onProgress: (p) => resumed.push(p) }, resume);
  assert.equal(resumed[0].stats.totalSimulatedBattles, first.battles.length);
  assert((resumed[0].stats.estimatedRemainingMs ?? 0) > 0);
  assert.deepEqual(new Set(resumed.map((p) => p.branchId)), new Set(['adaptive', 'frozen', 'previous_history']));
  const last = resumed.at(-1);
  assert(last);
  assert.equal(last.total, 5);
  assert.equal(last.completed, 5);
  assert.equal(last.stats.completedEpochs, 1);
  assert.equal(last.stats.totalSimulatedBattles, final.record.stats.totalSimulatedBattles);
  assert.equal(final.record.stats.completedMatches, 8);
  assert.equal(final.record.stats.completedEpochs, 2);
  const invalid = structuredClone(resume);
  invalid.manifest.source.runtime = 'changed';
  await assert.rejects(runner.run(c, [], {}, invalid), /Runtime source or protocol mismatch/);
});
