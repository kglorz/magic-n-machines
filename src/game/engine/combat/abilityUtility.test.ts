import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_BALANCE, getDefaultPSOProfile, UNIT_CLASS_IDS } from '../classes';
import { offsetToAxial } from '../hex';
import { benchmarkScenario } from '../optimization/benchmarkScenarios';
import { runSharedPSO } from '../optimization/sharedPso';
import { searchCoordinates } from '../optimization/tacticalProfile';
import { runBattleSimulation } from '../simulator';
import { createBattleUnits } from './units';
import { focusValue, offensiveOpportunity, prevention, freezeOpportunity } from './abilityUtility';

function fixture() {
  const units = createBattleUnits([
    { id: 'a', classId: 'barbarian', tier: 2, ...offsetToAxial(4, 3) },
    { id: 'b', classId: 'mage', tier: 3, ...offsetToAxial(3, 3) },
  ], [{ id: 'c', classId: 'assassin', tier: 3, ...offsetToAxial(5, 3) }]);
  return { units, synergyRanks: { player: {}, ai: {} } };
}

test('ability forecasts cap healing, HP loss and execution, and never mutate combat state', () => {
  const ctx = fixture();
  const [actor, ally, victim] = ctx.units;
  actor.attackCount = CLASS_BALANCE.barbarianHealEveryAttacks - 1;
  actor.hp--;
  victim.hp = 1;
  victim.initialVanishTicks = 0;
  ally.targetId = victim.id;
  const before = structuredClone(ctx);
  const forecast = offensiveOpportunity(ctx, actor, victim, 0);
  assert.equal(forecast.healing, 1 / actor.maxHp);
  assert.equal(forecast.execution, 1);
  assert.equal(forecast.direct, 1 / victim.maxHp);
  assert.equal(focusValue(ctx, actor, victim, forecast.direct), -1);
  assert.ok(offensiveOpportunity(ctx, actor, victim, 50).uptime < forecast.uptime);
  assert.deepEqual(ctx, before);
  victim.shield = actor.atk * 10;
  assert.equal(offensiveOpportunity(ctx, actor, victim, 0).execution, 0);
  ally.stunTicks = 1;
  assert.equal(focusValue(ctx, actor, victim, 0), 0);
});

test('control and protection discount lethal hits, existing locks and invisible threats', () => {
  const ctx = fixture();
  const [actor, mage, enemy] = ctx.units;
  assert.equal(prevention(ctx, actor, 20), 0);
  enemy.initialVanishTicks = 0;
  assert.ok(prevention(ctx, actor, 20) > 0);
  assert.ok(freezeOpportunity(ctx, mage, enemy, CLASS_BALANCE.mageSuperRawT3) > 0);
  enemy.freezeTicks = 100;
  assert.equal(freezeOpportunity(ctx, mage, enemy, CLASS_BALANCE.mageSuperRawT3), 0);
  enemy.freezeTicks = 0;
  enemy.hp = 1;
  assert.equal(freezeOpportunity(ctx, mage, enemy, CLASS_BALANCE.mageSuperRawT3), 0);
});

test('research action traces are observational and contain active weights and scored alternatives', () => {
  const scene = benchmarkScenario('training', 3, 'ranged');
  const input = { ...scene, controllers: { ai: 'advanced', player: 'basic' } as const,
    recordSnapshots: false, recordLogs: false, recordResearch: true };
  const { tacticalDecisions, ...traced } = runBattleSimulation({ ...input, recordTacticalDecisions: true });
  assert.deepEqual(traced, runBattleSimulation(input));
  assert.ok(tacticalDecisions!.some(d => d.executed && d.weights && d.alternatives?.some(x => x.features)));
  assert.ok(tacticalDecisions!.some(d => d.executed === 'super' && d.comparison &&
    Number.isFinite(d.comparison.superUtility - d.comparison.basicUtility - d.comparison.threshold)));
  assert.ok(tacticalDecisions!.every(d => scene.aiFormation.some(u => u.id === d.unitId)));
});

test('coordinate projection leaves absent and frozen weights in the shared profile', () => {
  const base = getDefaultPSOProfile();
  base.knight.p_shield = 0.91;
  base.archer.w_assistance = 0.82;
  base.assassin.w_execute = 0.81;
  assert.equal(searchCoordinates([...UNIT_CLASS_IDS], base, [], false).dimensions.length, 19);
  const field = fixture().units;
  const layout = searchCoordinates(['knight', 'archer'], base, [field], true);
  const profile = layout.decode(layout.encode(base).map(() => 0.25));
  assert.equal(layout.dimensions.length, 5);
  assert.equal(profile.knight.p_shield, 0.91);
  assert.equal(profile.archer.w_assistance, 0.82);
  assert.deepEqual(profile.assassin, base.assassin);
  assert.equal(profile.archer.d_kite, 0.25);
});

test('only evaluated movement completes a swarm round, with paired evidence under the cap', () => {
  const scene = benchmarkScenario('training', 1, 'balanced');
  const input = { ...scene, deterministicSearch: true, maxBattles: 40, difficulty: 'normal' as const };
  const { shared } = runSharedPSO(input);
  assert.ok(shared.battles <= input.maxBattles);
  assert.ok(shared.initialEvaluations > 0 && shared.advancedSwarmIterations > 0 && shared.evaluatedUpdates > 0);
  assert.equal(shared.matchValidation!.challenger!.sides.ai.samples, shared.matchValidation!.challenger!.sides.player.samples);
  assert.equal(runSharedPSO({ ...input, researchOverrides: { iterations: 1 } }).shared.advancedSwarmIterations, 0);
});
