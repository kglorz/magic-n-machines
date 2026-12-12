import assert from 'node:assert/strict';
import test from 'node:test';
import { AbilityDemoScenarioFactory, runAbilityDemoScenario } from '../../codex/abilityDemoScenarios';
import { clonePSOProfile, getDefaultPSOProfile } from '../classes';
import { hexDistance, offsetToAxial } from '../hex';
import { profileToVector, vectorToProfile } from '../optimization/tacticalProfile';
import { runBattleSimulation } from '../simulator';
import { runBattleSimulation as runNativeBattle } from '../framework/combat';
import type { PlacedUnit, UnitClassId } from '../types';
import { LEGACY_CONTROLLERS, replayControllers, type CombatControllers } from './controllerPolicy';
import type { SimulationOptions } from './state';

const advanced: CombatControllers = { player: 'advanced', ai: 'basic' };
const basic: CombatControllers = { player: 'basic', ai: 'basic' };
const unit = (id: string, classId: UnitClassId, col: number, row = 3): PlacedUnit =>
  ({ id, classId, tier: 1, ...offsetToAxial(col, row) });

function fixture(classId: UnitClassId, assistance: number, controllers = advanced): SimulationOptions {
  const playerWeights = getDefaultPSOProfile();
  if (classId === 'knight') playerWeights.knight.w_allyProtection = assistance;
  else playerWeights[classId].w_assistance = assistance;
  return {
    playerFormation: [unit('actor', classId, 4), unit('ally', 'mage', 2)],
    aiFormation: [unit('front', 'knight', 6), unit('diver', 'barbarian', 2, 4)],
    controllers, playerWeights, seed: 9, isOverclock: false,
    recordTacticalDecisions: true, recordLogs: true, recordSnapshots: true,
    trainingDemo: { maxTicks: 35, unitOverrides: {
      actor: { initialActionCooldownTicks: 2, allowSuper: false, maxHp: 600 },
      ally: { allowMove: false, allowBasicAttack: false, allowSuper: false, hp: 18, maxHp: 250 },
      front: { allowMove: false, allowBasicAttack: false, allowSuper: false, maxHp: 500 },
      diver: { allowMove: false, allowSuper: false, atk: 1, maxHp: 250 },
    } },
  };
}

const actorAt = (result: ReturnType<typeof runBattleSimulation>, tick: number) =>
  result.snapshots![tick].units.find(({ id }) => id === 'actor')!;

for (const cls of ['knight', 'barbarian', 'assassin', 'archer', 'mage'] as const) {
  test(`${cls} compares assistance against engagement using the active PSO profile`, () => {
    const low = fixture(cls, 0);
    const high = fixture(cls, 1);
    if (cls === 'assassin') {
      low.trainingDemo!.unitOverrides!.actor.initialVanishTicks = 0;
      high.trainingDemo!.unitOverrides!.actor.initialVanishTicks = 0;
    }
    const engage = runBattleSimulation(low);
    const assist = runBattleSimulation(high);
    const selected = (result: typeof assist) => result.tacticalDecisions!.find(({ tick, unitId }) => tick === 2 && unitId === 'actor');
    assert.equal(selected(engage)?.action, 'engage');
    assert.equal(selected(assist)?.action, 'assist');
    const diver = high.aiFormation[1];
    assert.equal(selected(assist)?.targetId, diver.id);
    assert.equal(selected(assist)?.allyId, 'ally');
    const candidate = selected(assist)!.assistance.find(({ targetId }) => targetId === diver.id)!;
    assert.ok(candidate.score > selected(assist)!.engagementScore);
    assert.ok(candidate.preference > selected(engage)!.assistance[0].preference);
    assert.ok(assist.logs.some((entry) => (entry.type === 'attack' || entry.type === 'crit') &&
      entry.sourceId === 'actor' && entry.targetId === diver.id));
    if (cls === 'archer' || cls === 'mage') {
      assert.equal(hexDistance(actorAt(assist, 2), high.playerFormation[0]), 0);
    }
    if (cls === 'barbarian') assert.ok(assist.snapshots!.every((snapshot) =>
      snapshot.units.every((target) => target.tauntSourceId !== 'actor')));
  });
}

test('C++ basic control ignores every PSO preference and leaves intervention to advanced control', () => {
  const classes = ['knight', 'barbarian', 'assassin', 'archer', 'mage'] as const;
  const extremes = [0, 1].map(value => vectorToProfile(Array(19).fill(value), [...classes], getDefaultPSOProfile()));
  for (const cls of classes) {
    const setup = fixture(cls, 1, basic);
    if (cls === 'assassin') setup.trainingDemo!.unitOverrides!.actor.initialVanishTicks = 0;
    const [low, high] = extremes.map(profile => runNativeBattle({ ...setup, playerWeights: profile, aiWeights: profile }));
    assert.deepEqual(low, high, cls);
    assert.ok(low.snapshots!.every(frame => frame.units.every(u => !u.protectionTargetId && !u.protectionAllyId)));
    const assisted = runNativeBattle({ ...setup, controllers: advanced });
    assert.equal(actorAt(assisted, 2).targetId, 'diver', cls);
    assert.equal(actorAt(low, 2).targetId, 'front', cls);
  }
});

test('fixed control ignores tactical preferences and the decision recorder is observational', () => {
  assert.deepEqual(runBattleSimulation(fixture('knight', 0, basic)), runBattleSimulation(fixture('knight', 1, basic)));
  const options = fixture('knight', 1);
  const { tacticalDecisions, ...recorded } = runBattleSimulation(options);
  assert.ok(tacticalDecisions?.length);
  assert.deepEqual(recorded, runBattleSimulation({ ...options, recordTacticalDecisions: false }));
  assert.deepEqual(replayControllers(recorded.combatPolicy), advanced);
  const saved = JSON.parse(JSON.stringify({ policy: recorded.combatPolicy, profile: options.playerWeights }));
  assert.deepEqual(recorded, runBattleSimulation({
    ...options, playerWeights: clonePSOProfile(saved.profile), controllers: replayControllers(saved.policy),
    recordTacticalDecisions: false,
  }));
  assert.deepEqual(replayControllers(), LEGACY_CONTROLLERS);
});

for (const [name, simulate] of [['reference', runBattleSimulation], ['wasm', runNativeBattle]] as const) {
  test(`${name} spacing and cast thresholds affect advanced control only`, () => {
    const stage = (classId: UnitClassId, preference: number, controllers = advanced) => {
      const weights = getDefaultPSOProfile();
      weights.archer.d_kite = preference;
      weights.mage.p_freeze = preference;
      return simulate({
        playerFormation: [unit('actor', classId, 4)],
        aiFormation: [unit('front', 'knight', classId === 'mage' ? 7 : 5)],
        playerWeights: weights, controllers, seed: 9, isOverclock: false, recordSnapshots: true, recordLogs: true,
        trainingDemo: { maxTicks: 8, unitOverrides: {
          actor: { energy: classId === 'mage' ? 6 : 0, initialActionCooldownTicks: 2, allowMove: classId === 'archer' },
          front: { allowMove: false, allowBasicAttack: false, allowSuper: false, maxHp: 500 },
        } },
      });
    };
    assert.equal(hexDistance(actorAt(stage('archer', 0), 2), unit('actor', 'archer', 4)), 0);
    assert.equal(hexDistance(actorAt(stage('archer', 1), 2), unit('actor', 'archer', 4)), 1);
    assert.equal(hexDistance(actorAt(stage('archer', 1, basic), 2), unit('actor', 'archer', 4)), 0);
    assert.deepEqual(stage('archer', 0, basic), stage('archer', 1, basic));
    assert.ok(stage('mage', 0).logs.some((entry) => entry.type === 'super' && entry.tick === 2));
    assert.ok(!stage('mage', 1).logs.some((entry) => entry.type === 'super'));
    assert.ok(stage('mage', 1, basic).logs.some((entry) => entry.type === 'super' && entry.tick === 2));
  });
}

test('hidden enemies and redundant cover do not pull a helper off the frontline', () => {
  const hidden = fixture('barbarian', 1);
  hidden.aiFormation = [hidden.aiFormation[0], { ...hidden.aiFormation[1], classId: 'assassin' }];
  assert.equal(actorAt(runBattleSimulation(hidden), 2).targetId, 'front');
  const covered = fixture('archer', 1);
  covered.playerFormation = [...covered.playerFormation, unit('cover-a', 'knight', 3, 4), unit('cover-b', 'knight', 1, 4)];
  const overrides = covered.trainingDemo!.unitOverrides!;
  overrides['cover-a'] = overrides['cover-b'] = { allowMove: false, allowSuper: false };
  const result = runBattleSimulation(covered);
  const decision = result.tacticalDecisions!.find(({ tick, unitId }) => tick === 2 && unitId === 'actor');
  assert.equal(decision?.action, 'engage');
  assert.ok((decision?.assistance[0].duplicationCost ?? 0) > 0);
});

test('tactical vectors grow by class and preserve older saved preferences', () => {
  const old = getDefaultPSOProfile(2);
  old.archer.d_kite = 0.9;
  const migrated = clonePSOProfile(old);
  assert.equal(migrated.archer.d_kite, 0.9);
  assert.equal(migrated.archer.w_assistance, 0.5);
  const classes = ['knight', 'archer', 'barbarian'] as const;
  const keys = [...classes];
  const coordinates = Array.from({ length: 11 }, (_, index) => index / 10);
  assert.equal(profileToVector(old, keys).length, 9);
  const restored = vectorToProfile(coordinates, keys, migrated);
  assert.deepEqual(profileToVector(restored, keys), coordinates);
  assert.equal(restored.archer.w_assistance, 0.6);
  assert.equal(restored.barbarian.w_assistance, 1);
});

test('both controllers execute the same staged class abilities', () => {
  for (const classId of ['knight', 'assassin', 'barbarian', 'archer', 'mage'] as const) {
    for (const abilityId of ['passive', 'super'] as const) {
      const scenario = AbilityDemoScenarioFactory.create({ team: 'player', classId, tier: 3, abilityId });
      const authored = runAbilityDemoScenario(scenario, advanced);
      const fixed = runAbilityDemoScenario(scenario, basic);
      assert.ok(authored.completed && fixed.completed, scenario.id);
      assert.equal(authored.summaryMetric, fixed.summaryMetric, scenario.id);
      const atStart = fixed.result.snapshots![0].units.find(({ id }) => id === scenario.demonstratedUnitId)!;
      const advancedStart = authored.result.snapshots![0].units.find(({ id }) => id === scenario.demonstratedUnitId)!;
      assert.deepEqual(atStart, advancedStart, scenario.id);
    }
  }
});
