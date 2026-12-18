import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleIntelligenceOpponents } from '../engine/optimization/opponentArchive';
import { SeededRNG } from '../engine/rng';
import { runGeneticAlgorithm } from '../engine/ga';
import { getDefaultPSOProfile } from '../engine/classes';
import { runBattleSimulation } from '../engine/framework/combat';
import { framework } from '../engine/framework/runtime';
import { benchmarkScenario } from '../engine/optimization/benchmarkScenarios';
import { tacticalProfileIdentity } from '../engine/optimization/sharedTacticalMemory';
import { createInitialCampaignState } from '../engine/persistence';
import { runCampaignSearch } from './combinedSearch';
import { createYearLog } from './progression';

function opening(kind: 'infiltration' | 'area') {
  const field = benchmarkScenario('training', 1, kind);
  return { ...createInitialCampaignState(true), epoch: 5, playerFormation: field.playerFormation, battleSeed: field.seed };
}

test('only corroborated prior openings reach an empty GA panel and a change stops reuse', async () => {
  const state = opening('area');
  const prior = benchmarkScenario('archive', 1, 'ranged');
  const record = (epoch: number) => {
    const seed = prior.seed + epoch;
    return createYearLog({ ...state, ...prior, epoch, battleSeed: seed }, runBattleSimulation({ ...prior, seed }));
  };
  const a = record(3);
  const b = record(4);
  b.playerFormation.reverse();
  const check = async (history: typeof state.trainingHistory, expected: number) => {
    const stop = new Error('captured deployment input');
    await assert.rejects(runCampaignSearch({ ...state, trainingHistory: history }, {
      difficulty: 'normal', applyToPlayer: true, signal: new AbortController().signal,
      async deploy(options) {
        assert.equal('playerFormation' in options, false);
        assert.equal(options.eliteStrategies?.length, 0);
        assert.equal(options.observedHistory?.length ?? 0, expected);
        if (expected) {
          const trial = { ...options, deterministicSearch: true, maxBattles: 96 };
          const result = framework().runGA(trial, undefined);
          const panel = sampleIntelligenceOpponents({ ...trial, mode: 'progression', trainingHistory: history },
            new SeededRNG(trial.seed), 6);
          const independent = panel.reduce((s, row) => s + (row.source === 'synthetic' ? row.weight : 0), 0);
          assert.ok(independent >= 0.5 - 1e-12 && independent < 1);
          const reference = runGeneticAlgorithm(trial);
          assert.deepEqual(result.formation, reference.formation);
          assert.equal(result.winRate, reference.winRate);
          assert.equal(result.intelligence?.observationCount, 2);
          assert.ok(result.intelligence!.historicalOpponents > 0);
          assert.equal(result.diagnostics?.historicalStarts, 0);
        }
        throw stop;
      },
      tune: async () => assert.fail('deployment was stopped'),
    }), error => error === stop);
  };
  await check([a, b], 2);
  await check([a, { ...b, playerFormation: state.playerFormation }], 0);
  await check([a, { ...b, formationBattlefieldVersion: 0 }], 0);
  await check([a, a], 0);
  await check([a, record(5)], 0);
});

for (const applyToPlayer of [true, false]) {
  test(`combined campaign uses one GA and one shared search with player tactics ${applyToPlayer}`, async () => {
    const state = opening(applyToPlayer ? 'infiltration' : 'area');
    // Exercise a promotion in the shared campaign and a paired rejection in the single-side control.
    if (applyToPlayer) state.battleSeed += 2;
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
    assert.equal(pso.shared.matchValidation?.status, applyToPlayer ? 'accepted' : 'retained');
    assert.equal(ga.diagnostics?.tacticsChanged, applyToPlayer);
    assert.equal(tacticalProfileIdentity(pso.sharedProfile) !== tacticalProfileIdentity(before!.incumbent), applyToPlayer);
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
