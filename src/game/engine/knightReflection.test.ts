import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLASS_BALANCE,
  COMBAT_RULES_VERSION,
  computeReflectionDamageBudget,
  getKnightReflectionCoeff,
  getKnightReflectionPresentation,
  isReflectEligibleDamageSource,
} from './classes';
import { offsetToAxial } from './hex';
import { runBattleSimulation } from './simulator';
import type { DamageSourceKind, PlacedUnit, Team, Tier } from './types';

function unit(
  id: string,
  classId: PlacedUnit['classId'],
  tier: Tier,
  col: number,
  row: number
): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

test('Knight / E-403 reflection rules, eligibility, and faction presentation match current combat rules', () => {
  assert.equal(COMBAT_RULES_VERSION, 10);
  assert.equal(getKnightReflectionCoeff(1), CLASS_BALANCE.knightReflectPctT1);
  assert.equal(getKnightReflectionCoeff(2), CLASS_BALANCE.knightReflectPctT2);
  assert.equal(getKnightReflectionCoeff(3), CLASS_BALANCE.knightReflectPctT3);
  assert.equal(computeReflectionDamageBudget(10, 0.3), 3);
  assert.equal(computeReflectionDamageBudget(10, 0.5), 5);

  const eligible: DamageSourceKind[] = ['ranged_basic', 'ranged_super_direct'];
  const ineligible: DamageSourceKind[] = [
    'melee_basic',
    'melee_super',
    'mage_splash',
    'mage_super_aoe',
    'indirect_aoe',
    'mage_shatter',
    'assassin_super',
    'sudden_death',
    'reflection',
  ];
  for (const kind of eligible) assert.equal(isReflectEligibleDamageSource(kind), true);
  for (const kind of ineligible) assert.equal(isReflectEligibleDamageSource(kind), false);

  assert.deepEqual(getKnightReflectionPresentation('player'), {
    mechanicName: 'Reprisal',
    projectileLabel: 'blue shield fragments',
    visualStyle: 'knight_blue_shards',
  });
  assert.deepEqual(getKnightReflectionPresentation('ai'), {
    mechanicName: 'Reactive Defense',
    projectileLabel: 'red energy fragments',
    visualStyle: 'e403_red_shards',
  });
});

test('Knight and E-403 self-shields reflect direct ranged attacks via delayed traveling shards with T1/T3 symmetry', () => {
  for (const tier of [1, 3] as const) {
    for (const team of ['player', 'ai'] as const) {
      const defenderCol = team === 'player' ? 2 : 7;
      const attackerCol = team === 'player' ? 6 : 3;
      const defender = unit('k_def', 'knight', tier, defenderCol, 3);
      const attacker = unit('r_atk', 'archer', 3, attackerCol, 3);

      const res = runBattleSimulation({
        playerFormation: team === 'player' ? [defender] : [attacker],
        aiFormation: team === 'ai' ? [defender] : [attacker],
        seed: 7,
        isOverclock: false,
        recordSnapshots: true,
        recordLogs: true,
        recordTelemetry: true,
        trainingDemo: {
          unitOverrides: {
            k_def: {
              energy: 5,
              allowMove: false,
              allowBasicAttack: false,
              allowSuper: true,
              initialActionCooldownTicks: 1,
            },
            r_atk: {
              allowMove: false,
              allowBasicAttack: true,
              allowSuper: false,
              initialActionCooldownTicks: 10,
            },
          },
          maxTicks: 40,
        },
      });

      const snaps = res.snapshots!;
      const launchSnap = snaps.find(
        (s) => (s.retaliationProjectiles ?? []).some((p) => p.status === 'traveling')
      );
      assert.ok(launchSnap, `Expected traveling retaliation projectile for ${team} T${tier}`);
      const proj = launchSnap.retaliationProjectiles![0];
      assert.equal(proj.sourceId, 'k_def');
      assert.equal(proj.targetId, 'r_atk');
      assert.equal(proj.shardCount, tier === 3 ? 5 : 3);
      assert.equal(
        proj.visualStyle,
        team === 'player' ? 'knight_blue_shards' : 'e403_red_shards'
      );
      assert.equal(proj.reflectionPct, tier === 3 ? 0.5 : 0.3);

      // Reflection damage must NOT happen immediately on launch tick
      const attackerAtLaunch = launchSnap.units.find((u) => u.id === 'r_atk')!;
      assert.equal(attackerAtLaunch.damageTaken, 0, 'Retaliation damage must wait for projectile arrival');

      // Arrival deals exact reflected budget
      const impactTick = snaps.findIndex((s) =>
        s.effects.some((e) => e.type === 'retaliation_burst' && e.projectileId === proj.id)
      );
      assert.ok(impactTick > launchSnap.tick, 'Retaliation impact must occur after travel ticks');
      const attackerAfterImpact = snaps[impactTick].units.find((u) => u.id === 'r_atk')!;
      assert.ok(Math.abs(attackerAfterImpact.damageTaken - proj.damageBudget) < 1e-6);

      const tel = res.telemetry!.units.find((u) => u.id === 'k_def')!;
      assert.ok((tel.retaliationProjectilesLaunched ?? 0) >= 1);
      assert.ok((tel.retaliationImpacts ?? 0) >= 1);
      assert.ok((tel.reflectedHpDamageDealt ?? 0) > 0);
    }
  }
});

test('Melee strikes and Tier III adjacent ally shields never launch retaliation projectiles', () => {
  // 1. Melee strikes absorbed by Knight self-shield do not trigger reflection
  const meleeRes = runBattleSimulation({
    playerFormation: [unit('k_self', 'knight', 3, 2, 3)],
    aiFormation: [unit('b_melee', 'barbarian', 3, 3, 3)],
    seed: 1,
    isOverclock: false,
    recordSnapshots: true,
    recordTelemetry: true,
    trainingDemo: {
      unitOverrides: {
        k_self: { energy: 5, allowMove: false, allowBasicAttack: false, allowSuper: true, initialActionCooldownTicks: 1 },
        b_melee: { allowMove: false, allowBasicAttack: true, allowSuper: false, initialActionCooldownTicks: 10 },
      },
      maxTicks: 40,
    },
  });
  const selfTel = meleeRes.telemetry!.units.find((u) => u.id === 'k_self')!;
  assert.ok(selfTel.shieldAbsorbed > 0);
  assert.equal(selfTel.retaliationProjectilesLaunched ?? 0, 0);
  assert.equal(meleeRes.snapshots!.some((s) => (s.retaliationProjectiles?.length ?? 0) > 0), false);

  // 2. Tier III adjacent ally shield absorbs ranged damage without triggering reflection
  const allyShieldRes = runBattleSimulation({
    playerFormation: [
      unit('k_t3', 'knight', 3, 1, 3),
      unit('a_ally', 'archer', 1, 2, 3),
    ],
    aiFormation: [unit('r_enemy', 'archer', 3, 6, 3)],
    seed: 3,
    isOverclock: false,
    recordSnapshots: true,
    recordTelemetry: true,
    trainingDemo: {
      unitOverrides: {
        k_t3: { energy: 5, allowMove: false, allowBasicAttack: false, allowSuper: true, initialActionCooldownTicks: 1 },
        a_ally: { allowMove: false, allowBasicAttack: false, allowSuper: false },
        r_enemy: { allowMove: false, allowBasicAttack: true, allowSuper: false, initialActionCooldownTicks: 10 },
      },
      maxTicks: 45,
    },
  });
  const allyTel = allyShieldRes.telemetry!.units.find((u) => u.id === 'a_ally')!;
  const knightTel = allyShieldRes.telemetry!.units.find((u) => u.id === 'k_t3')!;
  assert.ok(allyTel.shieldAbsorbed > 0, 'Adjacent ally must absorb ranged attack with T3 granted shield');
  assert.equal(knightTel.retaliationProjectilesLaunched ?? 0, 0, 'Ally shield must never reflect damage');
  assert.equal(allyShieldRes.snapshots!.some((s) => (s.retaliationProjectiles?.length ?? 0) > 0), false);
});

test('Retaliation projectile cancels cleanly if the original ranged attacker is eliminated in flight', () => {
  const res = runBattleSimulation({
    playerFormation: [
      unit('k_def', 'knight', 3, 2, 3),
      unit('p_sniper', 'assassin', 3, 5, 3),
    ],
    aiFormation: [unit('r_fragile', 'archer', 3, 6, 3)],
    seed: 7,
    isOverclock: false,
    recordSnapshots: true,
    recordTelemetry: true,
    trainingDemo: {
      unitOverrides: {
        k_def: { energy: 5, allowMove: false, allowBasicAttack: false, allowSuper: true, initialActionCooldownTicks: 1 },
        r_fragile: { hp: 8, maxHp: 8, allowMove: false, allowBasicAttack: true, allowSuper: false, initialActionCooldownTicks: 65 },
        p_sniper: { allowMove: false, allowBasicAttack: true, allowSuper: false, initialVanishTicks: 80, initialActionCooldownTicks: 66 },
      },
      maxTicks: 90,
      tailTicksAfterTeamWipe: 4,
    },
  });
  const tel = res.telemetry!.units.find((u) => u.id === 'k_def')!;
  assert.equal(tel.retaliationProjectilesLaunched, 1);
  assert.equal(tel.retaliationCancelled, 1);
  assert.equal(tel.retaliationImpacts, 0);
});
