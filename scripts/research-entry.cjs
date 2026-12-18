// Install the independent counter before the TS modules capture their imports.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require.resolve('../src/game/engine/simulator.ts'),
  original = require(path);
let count = 0,
  flip = false,
  actual = 0;
require.cache[path].exports = {
  ...original,
  runBattleSimulation(input) {
    count++;
    const r = original.runBattleSimulation(input);
    if (input.recordResearch) {
      actual++;
      if (flip && actual > 1) r.winner = r.winner === 'ai' ? 'player' : 'ai';
    }
    return r;
  },
};
const { ExperimentRunnerController } = require('../src/research/runner/experimentRunner.ts');
const { createExperimentPreset } = require('../src/research/core/presets.ts');
const { validatePart } = require('../src/research/core/storage.ts');
const hash = (x) =>
  createHash('sha256')
    .update(JSON.stringify(x, (k, v) => (['milliseconds', 'battleId', 'recordedAt'].includes(k) ? undefined : v)))
    .digest('hex');
async function main() {
  const c = createExperimentPreset('C_year_specific');
  Object.assign(c, {
    classification: 'fixture',
    controllers: ['ga_pso'],
    independentRuns: 1,
    epochsPerRun: 1,
    yearConditions: [1],
    evaluationMatchesPerEpoch: 1,
    switchingSchedule: [{ startEpoch: 1, endEpoch: 1, strategyId: 'dispersed' }],
  });
  c.psoParams.swarmSizeOverride = 14;
  const run = async () => {
    count = actual = 0;
    let part, live;
    const stages = new Set();
    const out = await new ExperimentRunnerController().run(c, [], {
      onProgress(p) {
        assert.equal(p.stats.totalSimulatedBattles, count);
        assert.equal(p.stats.completedEpochs, 0);
        assert.equal(p.stats.completedMatches, 0);
        assert.equal(p.total, 2);
        assert(p.isolated);
        stages.add(p.validation ? 'validation' : p.stage);
        live = p;
      },
      commit: async (p) => {
        assert.equal(live.stage, 'saving');
        assert.equal(live.completed, 2);
        for (const key of [
          'gaTrainingSimulations',
          'psoTrainingSimulations',
          'validationSimulations',
          'observationSimulations',
          'evaluationSimulations',
          'completedYearBattles',
          'totalSimulatedBattles',
        ])
          assert.equal(live.stats[key], p.record.stats[key]);
        for (const stage of ['ga', 'pso', 'validation', 'battle']) assert(stages.has(stage));
        validatePart(p);
        part = p;
      },
    });
    assert.equal(count, part.trials.length + part.battles.length);
    assert.equal(count, out.record.stats.totalSimulatedBattles);
    for (const s of part.searches) assert(s.used <= 256 && s.validation <= 32);
    const state = hash(out.checkpoint.controllerStates),
      policy = hash(part.battles.map((b) => [b.aiFormation, b.aiWeights]));
    const winners = part.battles.map((b) => b.winner);
    console.log(
      JSON.stringify({
        count,
        stages: part.searches.map((s) => [s.stage, s.used, s.validation]),
        state,
        policy,
        winners,
      }),
    );
    return { state, policy, winners };
  };
  const a = await run();
  flip = true;
  const b = await run();
  assert.notDeepEqual(a.winners, b.winners);
  assert.equal(a.state, b.state);
  assert.equal(a.policy, b.policy);
  flip = false;
  c.switchingSchedule[0].strategyId = 'protected_backline';
  const d = await run();
  assert.equal(d.policy, a.policy);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
