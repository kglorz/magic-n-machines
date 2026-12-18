import test from 'node:test';
import assert from 'node:assert/strict';
import { runBattleSimulation } from '../game/engine/simulator';
import { offsetToAxial, deploymentHex } from '../game/engine/hex';
import { fixedArmy, order, manifest } from './core/protocol';
import { createExperimentPreset, validateExperimentConfig } from './core/presets';
import { createTsFramework } from '../game/engine/framework/tsFramework';
import { orderedOptions } from '../game/engine/framework/runtime';
test('halt on tick 601 drains one actual HP, final fitness and Humanity tie', () => {
  const passive = { allowBasicAttack: false, allowMove: false, allowSuper: false };
  for (const hp of [1, 2]) {
    const opts = {
      seed: 1,
      isOverclock: false,
      playerFormation: [{ ...fixedArmy(3, 0)[0], id: 'p', ...deploymentHex('player', 0, 3) }],
      aiFormation: [{ ...fixedArmy(3, 0)[0], id: 'a' }],
      trainingDemo: { unitOverrides: { p: { ...passive, hp: 1 }, a: { ...passive, hp } } },
      recordSnapshots: true,
    };
    const r = runBattleSimulation(opts);
    assert.equal(r.winner, hp === 2 ? 'ai' : 'player');
    assert.equal(r.fitnessSnapshot.ai.remainingHp, hp - 1);
    assert.equal(r.durationMs, 30050);
    const live = new (createTsFramework().LiveBattle)(orderedOptions(opts));
    live.advance(9999);
    assert.deepEqual(live.result().tsProjected!.finalUnits, r.finalUnits);
  }
});
test('protocol, schedule, fixed prefix and official gate', () => {
  const p = createExperimentPreset('pilot');
  assert.equal(manifest(p).assignments[0].blocks[1].startEpoch, 7);
  assert(Object.isFrozen(manifest(p).config.budget));
  assert.equal(new Set(Array.from({ length: 8 }, (_, i) => order(i).join())).size, 8);
  for (let n = 3; n <= 7; n++)
    assert.deepEqual(
      fixedArmy(n, 2 * (n - 3)).map((u) => u.classId),
      ['knight', 'archer', 'barbarian', 'mage', 'assassin', 'knight', 'archer'].slice(0, n),
    );
  assert(validateExperimentConfig(createExperimentPreset('A_competitive')).length);
});

test('tick 601 cancels a traveling shard and drains HP through an intact self shield', () => {
  const result = runBattleSimulation({
    seed: 7,
    isOverclock: false,
    recordSnapshots: true,
    recordTelemetry: true,
    playerFormation: [{ id: 'k', classId: 'knight', tier: 3, ...offsetToAxial(2, 3) }],
    aiFormation: [{ id: 'a', classId: 'archer', tier: 3, ...offsetToAxial(6, 3) }],
    trainingDemo: {
      unitOverrides: {
        k: {
          energy: 5,
          allowMove: false,
          allowBasicAttack: false,
          allowSuper: true,
          initialActionCooldownTicks: 591,
        },
        a: { allowMove: false, allowBasicAttack: true, allowSuper: false, initialActionCooldownTicks: 600 },
      },
    },
  });
  const end = result.snapshots![600],
    halt = result.snapshots![601];
  assert(end.retaliationProjectiles?.some((p) => p.status === 'traveling'));
  assert(!halt.retaliationProjectiles?.some((p) => p.status === 'traveling'));
  const knight = end.units.find((u) => u.id === 'k')!;
  assert(knight.shield > 0);
  assert.equal(halt.units.find((u) => u.id === 'k')!.shield, knight.shield);
  for (const u of end.units) assert.equal(halt.units.find((v) => v.id === u.id)!.hp, u.hp - 1);
});
