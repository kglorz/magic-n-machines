import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreBattleForTeam } from '../game/engine/fitness';
import { selectTournamentIndex } from '../game/engine/ga';
import { equalCategoryWeights } from '../game/engine/optimization/opponentArchive';
import { prepare, verdict, type Evidence } from './runner/prepare';
import { createExperimentPreset, buildBudgetAllocation } from './core/presets';
test('independent objective, category weights, conflicting ranks and complete validation', () => {
  const r = {
    winner: 'ai',
    fitnessSnapshot: {
      ai: {
        initialHp: 100,
        remainingHp: 50,
        maxRemainingUnitHp: 50,
        maxInitialUnitHp: 100,
        initialCount: 1,
        aliveCount: 1,
      },
      player: {
        initialHp: 200,
        remainingHp: 0,
        maxRemainingUnitHp: 0,
        maxInitialUnitHp: 200,
        initialCount: 1,
        aliveCount: 0,
      },
    },
  };
  assert.equal(scoreBattleForTeam(r as any, 'ai').fitness, 1.175);
  assert.deepEqual(
    equalCategoryWeights(['recent', 'recent', 'synthetic'].map((source) => ({ source })) as any).map(
      (x) => x.weight,
    ),
    [0.25, 0.25, 0.5],
  );
  let i = 0;
  assert.equal(
    selectTournamentIndex(
      [
        { fitness: 0.5, winRate: 0.6 },
        { fitness: 0.58, winRate: 0.5 },
      ],
      { int: () => i++ } as any,
      2,
      true,
    ),
    1,
  );
  const a = Array(16).fill(1),
    b = Array(16).fill(0);
  assert.deepEqual(
    [verdict(a, b), verdict(b, a), verdict(a, a), verdict(a, [])],
    ['inferior', 'accepted', 'tie', 'incomplete'],
  );
});
test('14 particles inside 256 and legal hybrid training on approved formation', () => {
  const c = createExperimentPreset('custom');
  c.psoParams.swarmSizeOverride = 14;
  const rows: Evidence = { searches: [], trials: [], gaGenerations: [], psoIterations: [] };
  const r = prepare(
    {
      year: 5,
      size: 3,
      valor: 0,
      seed: 55,
      yearId: 'test/1',
      epoch: 1,
      runIndex: 1,
      controllerId: 'ga_pso',
      branchId: 'adaptive',
      state: { memory: {}, deployed: {}, history: [] },
      controllers: { ai: 'advanced', player: 'basic' },
      settings: {
        budget: buildBudgetAllocation('equal_component'),
        ga: c.gaParams,
        pso: c.psoParams,
        difficulty: 'normal',
      },
    },
    rows,
  );
  assert.equal(rows.searches.length, 2);
  for (const s of rows.searches) {
    assert(s.used <= 256 && s.used > 32 && s.validation <= 32);
    assert.equal(s.used, rows.trials.filter((t) => t.searchId === s.id).length);
    console.log(s.stage, s.used, s.validation, s.cacheHits);
  }
  assert.equal(rows.psoIterations[0].swarmSize, 14);
  assert.equal(rows.psoIterations[0].parameterKeys.length, rows.psoIterations[0].particles[0].position.length);
  assert(rows.gaGenerations.length > 0);
  for (const t of rows.trials.filter((t) => t.searchId.endsWith('pso'))) {
    assert.equal(t.input.controllers?.[t.side], 'advanced');
    assert.equal(t.input.controllers?.[t.side === 'ai' ? 'player' : 'ai'], 'basic');
    assert.deepEqual(t.input.aiFormation, r.policy.formation);
  }
});

test('all internal D trials use the declared tier-one size including both validation panels', () => {
  const c = createExperimentPreset('D_scalability');
  for (const size of [3, 5, 7]) {
    const rows: Evidence = { searches: [], trials: [], gaGenerations: [], psoIterations: [] };
    prepare(
      {
        year: 5,
        size,
        valor: 0,
        seed: 55,
        yearId: 'scale/1/' + size,
        epoch: 1,
        runIndex: 1,
        controllerId: 'ga_pso',
        branchId: 'adaptive',
        state: { memory: {}, deployed: {}, history: [] },
        controllers: { ai: 'advanced', player: 'basic' },
        settings: { budget: c.budget, ga: c.gaParams, pso: c.psoParams, difficulty: c.difficulty },
      },
      rows,
    );
    for (const s of rows.searches) assert(s.validation > 0 && s.used <= 256);
    for (const { input } of rows.trials) {
      assert.equal(input.isOverclock, true);
      for (const army of [input.playerFormation, input.aiFormation]) {
        assert.equal(army.length, size);
        assert(army.every((u) => u.tier === 1));
      }
    }
    console.log('D', size, rows.trials.length, 'calls');
  }
});
