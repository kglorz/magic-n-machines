import assert from 'node:assert/strict';
import test from 'node:test';
import { getDefaultPSOProfile } from '../engine/classes';
import { runBattleSimulation } from '../engine/framework/combat';
import { framework } from '../engine/framework/runtime';
import { benchmarkScenario } from '../engine/optimization/benchmarkScenarios';
import { tacticalProfileIdentity } from '../engine/optimization/sharedTacticalMemory';
import { createInitialCampaignState } from '../engine/persistence';
import { runCampaignSearch } from './combinedSearch';

function opening(kind: 'infiltration' | 'area') {
  const field = benchmarkScenario('training', 1, kind);
  return { ...createInitialCampaignState(true), epoch: 5, playerFormation: field.playerFormation, battleSeed: field.seed };
}

for (const applyToPlayer of [true, false]) {
  test(`combined campaign uses one GA and one shared search with player tactics ${applyToPlayer}`, async () => {
    const state = opening(applyToPlayer ? 'infiltration' : 'area');
    const before = structuredClone(state.sharedTactics);
    const stages: string[] = [];
    const controllers = { player: applyToPlayer ? 'advanced' : 'basic', ai: 'advanced' };
    const result = await runCampaignSearch(state, {
      difficulty: 'normal', applyToPlayer, signal: new AbortController().signal,
      async deploy(options) {
        stages.push('ga');
        assert.equal('playerFormation' in options, false);
        assert.deepEqual(options.controllers, controllers);
        assert.deepEqual(options.aiWeights, before!.incumbent);
        assert.deepEqual(options.fixedOpponentWeights, getDefaultPSOProfile());
        assert.equal(options.seed, state.battleSeed + 5077);
        return framework().runGA({ ...options, deterministicSearch: true, maxBattles: 120 }, undefined);
      },
      async tune(options, deployment) {
        stages.push('pso');
        assert.deepEqual(options.memory, before);
        assert.equal(options.aiFormation, deployment.formation);
        assert.equal(options.playerFormation, state.playerFormation);
        assert.equal(options.seed, state.battleSeed + 313);
        assert.equal(options.application!.applyTo.player, applyToPlayer);
        return framework().runPSO({ ...options, deterministicSearch: true, maxBattles: 128 }, undefined);
      },
    });
    assert.deepEqual(stages, ['ga', 'pso']);
    assert.deepEqual(state.sharedTactics, before);
    const { ga, pso, battle } = result;
    assert.equal(pso.shared.matchValidation?.status, 'accepted');
    assert.equal(ga.diagnostics?.tacticsChanged, true);
    assert.equal(ga.diagnostics?.tacticalRevision, 0);
    assert.equal(battle.seed, state.battleSeed);
    assert.equal(battle.aiFormation, ga.formation);
    assert.equal(battle.aiWeights, pso.sharedProfile);
    assert.deepEqual(battle.playerWeights, applyToPlayer ? pso.sharedProfile : getDefaultPSOProfile());
    const played = runBattleSimulation({ ...battle, recordLogs: false, recordSnapshots: false });
    assert.deepEqual(played.combatPolicy?.controllers, controllers);
  });
}

test('a short swarm budget preserves the GA profile and an unvalidated replacement cannot reach combat', async () => {
  const state = opening('area');
  state.sharedTactics!.incumbent.mage.p_freeze = 0.83;
  state.sharedTactics!.revision = 3;
  const settings = { difficulty: 'normal' as const, applyToPlayer: true, signal: new AbortController().signal };
  const { ga, pso, battle } = await runCampaignSearch(state, {
    ...settings,
    async deploy(options) {
      assert.equal(options.aiWeights.mage.p_freeze, 0.83);
      assert.equal(options.fixedOpponentWeights, options.aiWeights);
      return framework().runGA({ ...options, deterministicSearch: true, maxBattles: 24 }, undefined);
    },
    async tune(options) {
      return framework().runPSO({ ...options, deterministicSearch: true, maxBattles: 0 }, undefined);
    },
  });
  assert.equal(ga.diagnostics?.tacticalRevision, 3);
  assert.equal(ga.diagnostics?.tacticsChanged, false);
  assert.equal(tacticalProfileIdentity(battle.aiWeights), tacticalProfileIdentity(state.sharedTactics!.incumbent));
  assert.equal(battle.playerWeights, battle.aiWeights);
  await assert.rejects(runCampaignSearch(state, {
    ...settings, deploy: async () => ga, tune: async () => ({ ...pso, sharedProfile: getDefaultPSOProfile() }),
  }), /no validated profile/);
  const controller = new AbortController();
  await assert.rejects(runCampaignSearch(state, {
    ...settings, signal: controller.signal, deploy: async () => { controller.abort(); return ga; },
    tune: async () => assert.fail('cancelled GA started PSO'),
  }), { name: 'AbortError' });
});
