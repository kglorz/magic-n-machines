import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ABILITY_CAST_CONFIGS,
  CLASS_BALANCE,
  CLASS_DEFS,
  COMBAT_RULES_VERSION,
  getClassAbilityCastConfig,
  getDefaultPSOProfile,
  getUnitStatsForTier,
  msToCastTicks,
  resolveCastPhase,
} from './classes';
import { offsetToAxial } from './hex';
import { getEffectiveAttackSpeedForUnit } from './combat/damage';
import { computeBattleMvp } from './mvp';
import { evaluateTacticalObservations } from './narrative/TacticalObservationEngine';
import { analyzeBattleObservations } from './narrative/BattleObservationAnalyzer';
import { createEmptyNarrativeHistory } from './narrative/NarrativeHistory';
import { determineHimPersonality } from './narrative/HIMPersonalityEngine';
import { runBattleSimulation } from './simulator';
import type { BattleResult, BattleSnapshot, PlacedUnit, Tier, UnitClassId } from './types';

function unit(id: string, classId: UnitClassId, tier: Tier, col: number, row: number): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

function findSnapshotUnit(snap: BattleSnapshot, unitId: string) {
  return snap.units.find((u) => u.id === unitId)!;
}

test('centralized casting config enforces exact table durations, phases, and Humanity/Machines parity', () => {
  const expected: Record<
    string,
    { locksMovement: boolean; locksBasicAttack: boolean; durationMs: number; ticks: number }
  > = {
    knight_passive_taunt: { locksMovement: true, locksBasicAttack: false, durationMs: 250, ticks: 5 },
    knight_super_aegis: { locksMovement: true, locksBasicAttack: true, durationMs: 400, ticks: 8 },
    barbarian_passive_frenzy: { locksMovement: true, locksBasicAttack: false, durationMs: 300, ticks: 6 },
    barbarian_super_cleave: { locksMovement: true, locksBasicAttack: true, durationMs: 500, ticks: 10 },
    assassin_passive_stealth: { locksMovement: false, locksBasicAttack: false, durationMs: 0, ticks: 0 },
    assassin_super_shadow_slash: { locksMovement: false, locksBasicAttack: false, durationMs: 0, ticks: 0 },
    archer_passive_ramp: { locksMovement: false, locksBasicAttack: false, durationMs: 0, ticks: 0 },
    archer_super_barrage: { locksMovement: true, locksBasicAttack: true, durationMs: 450, ticks: 9 },
    mage_passive_splash: { locksMovement: false, locksBasicAttack: false, durationMs: 0, ticks: 0 },
    mage_super_nova: { locksMovement: true, locksBasicAttack: true, durationMs: 600, ticks: 12 },
  };

  for (const [id, spec] of Object.entries(expected)) {
    const cfg = ABILITY_CAST_CONFIGS[id as keyof typeof ABILITY_CAST_CONFIGS];
    assert.ok(cfg, `Missing config for ${id}`);
    assert.equal(cfg.locksMovement, spec.locksMovement);
    assert.equal(cfg.locksBasicAttack, spec.locksBasicAttack);
    assert.equal(cfg.movementLockDurationMs, spec.durationMs);
    assert.equal(cfg.windupMs + cfg.releaseMs + cfg.recoveryMs, spec.durationMs);
    assert.equal(msToCastTicks(cfg.movementLockDurationMs, CLASS_BALANCE.tickMs), spec.ticks);

    if (spec.durationMs > 0) {
      assert.equal(resolveCastPhase(cfg, 0), 'windup');
      assert.equal(resolveCastPhase(cfg, cfg.windupMs), 'release');
      assert.equal(resolveCastPhase(cfg, cfg.windupMs + cfg.releaseMs), 'recovery');
    }
  }

  // Class mapping resolves identically regardless of Humanity/Machine faction
  assert.equal(getClassAbilityCastConfig('knight', 'passive').movementLockDurationMs, 250);
  assert.equal(getClassAbilityCastConfig('knight', 'super').movementLockDurationMs, 400);
  assert.equal(getClassAbilityCastConfig('barbarian', 'passive').movementLockDurationMs, 300);
  assert.equal(getClassAbilityCastConfig('barbarian', 'super').movementLockDurationMs, 500);
  assert.equal(getClassAbilityCastConfig('assassin', 'passive').locksMovement, false);
  assert.equal(getClassAbilityCastConfig('assassin', 'super').locksMovement, false);
  assert.equal(getClassAbilityCastConfig('archer', 'passive').locksMovement, false);
  assert.equal(getClassAbilityCastConfig('archer', 'super').movementLockDurationMs, 450);
  assert.equal(getClassAbilityCastConfig('mage', 'passive').locksMovement, false);
  assert.equal(getClassAbilityCastConfig('mage', 'super').movementLockDurationMs, 600);
  assert.equal(COMBAT_RULES_VERSION, 13);
});

test('stationary supers lock movement & basic attacks cleanly across all stationary classes, tiers, and both factions', () => {
  const weights = getDefaultPSOProfile();
  weights.barbarian.p_cleave = 0;
  weights.archer.p_volley = 0;
  weights.mage.p_freeze = 0;
  const cases: Array<{ classId: UnitClassId; expectedTicks: number; tier: Tier }> = [
    { classId: 'knight', expectedTicks: 8, tier: 1 },
    { classId: 'knight', expectedTicks: 8, tier: 2 },
    { classId: 'knight', expectedTicks: 8, tier: 3 },
    { classId: 'barbarian', expectedTicks: 10, tier: 1 },
    { classId: 'barbarian', expectedTicks: 10, tier: 2 },
    { classId: 'barbarian', expectedTicks: 10, tier: 3 },
    { classId: 'archer', expectedTicks: 9, tier: 1 },
    { classId: 'archer', expectedTicks: 9, tier: 2 },
    { classId: 'archer', expectedTicks: 9, tier: 3 },
    { classId: 'mage', expectedTicks: 12, tier: 1 },
    { classId: 'mage', expectedTicks: 12, tier: 2 },
    { classId: 'mage', expectedTicks: 12, tier: 3 },
  ];

  for (const { classId, expectedTicks, tier } of cases) {
    // Each caster starts charged with its own stationary enemy in range.
    const player = [
      unit('p_caster', classId, tier, 2, 3),
      unit('p_target', 'knight', 3, 6, 3),
      unit('p_target2', 'knight', 3, 7, 2),
      unit('p_target3', 'knight', 3, 7, 4),
    ];
    const ai = [
      unit('a_caster', classId, tier, 7, 3),
      unit('a_target', 'knight', 3, 3, 3),
      unit('a_target2', 'knight', 3, 2, 2),
      unit('a_target3', 'knight', 3, 2, 4),
    ];
    const res = runBattleSimulation({
      playerFormation: player,
      aiFormation: ai,
      seed: 42 + tier,
      playerWeights: weights,
      aiWeights: weights,
      isOverclock: false,
      recordSnapshots: true,
      recordLogs: true,
      recordTelemetry: true,
      trainingDemo: { maxTicks: 45, unitOverrides: {
        ...Object.fromEntries([...player, ...ai].filter(({ id }) => id.includes('_target'))
          .map(({ id }) => [id, { def: 0, allowMove: false, allowBasicAttack: false, allowSuper: false }])),
        p_caster: { energy: CLASS_DEFS[classId].energyCost, initialActionCooldownTicks: 1 },
        a_caster: { energy: CLASS_DEFS[classId].energyCost, initialActionCooldownTicks: 1 },
      } },
    });

    const snaps = res.snapshots!;
    for (const unitId of ['p_caster', 'a_caster']) {
      const firstCastIdx = snaps.findIndex((s) => {
        const u = findSnapshotUnit(s, unitId);
        return u.alive && u.activeCast?.kind === 'super';
      });
      assert.ok(firstCastIdx > 0, `Expected ${unitId} (${classId} T${tier}) to begin a stationary super`);

      const castStartSnap = snaps[firstCastIdx];
      const castUnit = findSnapshotUnit(castStartSnap, unitId);
      const cast = castUnit.activeCast!;
      assert.equal(cast.durationTicks, expectedTicks);
      assert.equal(cast.locksMovement, true);
      assert.equal(cast.locksBasicAttack, true);

      // Should NOT have moved on the exact tick a stationary super initiated
      const prevUnit = findSnapshotUnit(snaps[firstCastIdx - 1], unitId);
      assert.equal(castUnit.q, prevUnit.q, `${unitId} must not move on stationary super start tick`);
      assert.equal(castUnit.r, prevUnit.r);

      const startAttackCount = castUnit.attackCount;
      let sawWindup = false;
      let sawReleaseOrRecovery = false;

      // Check every tick throughout the active cast window
      for (let offset = 0; offset < expectedTicks; offset++) {
        const snap = snaps[firstCastIdx + offset];
        if (!snap || snap.isSuddenDeath) break;
        const u = findSnapshotUnit(snap, unitId);
        if (!u.alive) break;
        assert.ok(u.activeCast, `${unitId} should still have activeCast at offset ${offset}/${expectedTicks}`);
        assert.equal(u.activeCast!.remainingTicks, expectedTicks - offset);
        if (u.activeCast!.phase === 'windup') sawWindup = true;
        if (u.activeCast!.phase === 'release' || u.activeCast!.phase === 'recovery') sawReleaseOrRecovery = true;
        assert.equal(u.q, cast.lockedHex.q, `${unitId} slid during stationary cast at offset ${offset}`);
        assert.equal(u.r, cast.lockedHex.r);
        assert.equal(u.attackCount, startAttackCount, `${unitId} fired a basic attack during stationary super lock`);
      }

      assert.ok(sawWindup, `Expected windup phase for ${unitId}`);
      assert.ok(sawReleaseOrRecovery, `Expected release/recovery phase for ${unitId}`);

      // Verify lock expires cleanly at firstCastIdx + expectedTicks (unless interrupted by another cast)
      const unlockSnap = snaps[firstCastIdx + expectedTicks];
      if (unlockSnap && !unlockSnap.isSuddenDeath) {
        const unlockedUnit = findSnapshotUnit(unlockSnap, unitId);
        if (unlockedUnit.alive && unlockedUnit.activeCast) {
          assert.notEqual(
            unlockedUnit.activeCast.startedTick,
            cast.startedTick,
            `${unitId} original cast lock should have expired at +${expectedTicks} ticks`
          );
        }
        // Must never burst-queue multiple basic attacks on unlock tick
        if (unlockedUnit.alive) {
          const prevAttackCount = findSnapshotUnit(snaps[firstCastIdx + expectedTicks - 1], unitId).attackCount;
          assert.ok(
            unlockedUnit.attackCount - prevAttackCount <= 1,
            `${unitId} burst-queued basic attacks on unlock`
          );
        }
      }
    }
  }
});

test('Knight Iron Resolve / E-403 Aggro Protocol locks 250ms only on taunt activation without delaying taunt', () => {
  for (const tier of [1, 2, 3] as Tier[]) {
    const res = runBattleSimulation({
      playerFormation: [unit('p_k', 'knight', tier, 2, 3)],
      aiFormation: [
        unit('a_k', 'knight', tier, 7, 3),
        unit('a_b1', 'barbarian', 1, 7, 2),
        unit('a_b2', 'barbarian', 1, 7, 4),
        unit('a_b3', 'barbarian', 1, 8, 3),
      ],
      seed: 100 + tier,
      isOverclock: false,
      recordSnapshots: true,
      recordLogs: true,
      recordTelemetry: true,
    });

    const snaps = res.snapshots!;
    const pPassiveIdx = snaps.findIndex((s) => {
      const u = findSnapshotUnit(s, 'p_k');
      return u.alive && u.activeCast?.abilityId === 'knight_passive_taunt';
    });
    assert.ok(pPassiveIdx > 0, `Expected Knight T${tier} Iron Resolve passive cast lock`);

    const snapAtTrigger = snaps[pPassiveIdx];
    const kUnit = findSnapshotUnit(snapAtTrigger, 'p_k');
    assert.equal(kUnit.activeCast!.durationTicks, 5); // 250ms
    assert.equal(kUnit.activeCast!.locksMovement, true);
    assert.equal(kUnit.activeCast!.locksBasicAttack, false);

    // Authoritative taunt was applied immediately on enemies, not delayed by the 250ms animation
    const tauntedEnemies = snapAtTrigger.units.filter(
      (u) => u.alive && u.team === 'ai' && u.tauntSourceId === 'p_k' && u.tauntTicks > 0
    );
    assert.ok(tauntedEnemies.length > 0, 'Taunt must apply immediately on Iron Resolve trigger');

    // Lock ends after 5 ticks (250ms), NOT lasting for the full 1.0s-1.5s taunt duration
    const afterLock = snaps[pPassiveIdx + 5];
    if (afterLock && !afterLock.isSuddenDeath) {
      const kAfter = findSnapshotUnit(afterLock, 'p_k');
      if (kAfter.alive) {
        assert.ok(
          !kAfter.activeCast || kAfter.activeCast.abilityId !== 'knight_passive_taunt' || kAfter.activeCast.startedTick !== snapAtTrigger.tick
        );
      }
      const stillTauntedAfterLock = afterLock.units.some(
        (u) => u.alive && u.team === 'ai' && u.tauntSourceId === 'p_k' && u.tauntTicks > 0
      );
      assert.ok(stillTauntedAfterLock, 'Taunt on enemies should outlast the 250ms initial cast lock');
    }
  }
});

test('Barbarian Bloodrage / rzr Redline locks 300ms on activation only, preserves 7s frenzy mobility afterward, and never locks on heal', () => {
  const cases = [
    {
      barbId: 'p_unit',
      player: [unit('p_unit', 'barbarian', 2, 2, 3)],
      ai: [unit('a_unit', 'knight', 2, 7, 3), unit('a_arch', 'archer', 2, 9, 3)],
    },
    {
      barbId: 'a_unit',
      player: [unit('p_unit', 'knight', 2, 2, 3), unit('p_arch', 'archer', 2, 0, 3)],
      ai: [unit('a_unit', 'barbarian', 2, 7, 3)],
    },
  ];
  for (const { barbId, player, ai } of cases) {
    const res = runBattleSimulation({
      playerFormation: player,
      aiFormation: ai,
      seed: 77,
      isOverclock: false,
      recordSnapshots: true,
      recordLogs: true,
    });
    const snaps = res.snapshots!;
    const frenzyIdx = snaps.findIndex((s) => {
      const u = findSnapshotUnit(s, barbId);
      return u.alive && u.activeCast?.abilityId === 'barbarian_passive_frenzy';
    });
    assert.ok(frenzyIdx > 0, `Expected ${barbId} to trigger Bloodrage/Redline passive lock`);

    const startUnit = findSnapshotUnit(snaps[frenzyIdx], barbId);
    assert.equal(startUnit.activeCast!.durationTicks, 6); // 300ms
    assert.equal(startUnit.activeCast!.locksMovement, true);
    assert.equal(startUnit.activeCast!.locksBasicAttack, false);
    assert.ok(startUnit.frenzyTicks > 100, 'Frenzy 7s buff must apply immediately');

    // Held stationary during the 6-tick lock
    for (let t = 0; t < 6; t++) {
      const u = findSnapshotUnit(snaps[frenzyIdx + t], barbId);
      if (!u.alive) break;
      assert.equal(u.q, startUnit.q);
      assert.equal(u.r, startUnit.r);
    }

    // Expires at +6 ticks while frenzy buff still has > 6 seconds left
    const postIdx = frenzyIdx + 6;
    const postUnit = findSnapshotUnit(snaps[postIdx], barbId);
    if (postUnit.alive) {
      assert.equal(postUnit.activeCast, null);
      assert.ok(postUnit.frenzyTicks > 100, 'Barbarian should still be frenzied after 300ms lock expires');
    }
  }

  // Passive healing every 3rd hit must NOT trigger any cast movement lock
  const healBattle = runBattleSimulation({
    playerFormation: [unit('p_barb', 'barbarian', 1, 2, 3)],
    aiFormation: [unit('a_k', 'knight', 3, 7, 3)],
    seed: 55,
    isOverclock: false,
    recordSnapshots: true,
  });
  const healTicks = healBattle.snapshots!.filter((s) => {
    const b = findSnapshotUnit(s, 'p_barb');
    return b.alive && b.hp > b.maxHp * 0.6 && b.attackCount > 0 && b.attackCount % 3 === 0;
  });
  assert.ok(healTicks.length > 0);
  for (const s of healTicks) {
    const b = findSnapshotUnit(s, 'p_barb');
    assert.equal(b.activeCast?.abilityId === 'barbarian_passive_frenzy', false);
  }
});

test('Frenzy multiplies Barbarian attack speed by 1.5 at Tier 1 and 1.75 at Tiers 2 and 3', () => {
  for (const [tier, multiplier] of [[1, 1.5], [2, 1.75], [3, 1.75]] as const) {
    const unit = {
      classId: 'barbarian' as const, tier, baseAtkSpeed: getUnitStatsForTier('barbarian', tier).atkSpeed,
      atkSpeedStacks: 0, frenzyTicks: 0, slowTicks: 0, atkSlowTicks: 0,
    };
    assert.equal(getEffectiveAttackSpeedForUnit(unit, {}), unit.baseAtkSpeed);
    assert.equal(getEffectiveAttackSpeedForUnit({ ...unit, frenzyTicks: 1 }, {}), unit.baseAtkSpeed * multiplier);
  }
});

test('Archer Rapid Rhythm and Mage Fiery Cascade / Z4P Chain Surge introduce zero movement locks', () => {
  const archerRes = runBattleSimulation({
    playerFormation: [unit('p_arch', 'archer', 2, 0, 3)],
    aiFormation: [unit('a_k', 'knight', 3, 7, 3)],
    seed: 19,
    isOverclock: false,
    recordSnapshots: true,
  });
  for (const snap of archerRes.snapshots!) {
    const a = findSnapshotUnit(snap, 'p_arch');
    if (a.activeCast) {
      assert.equal(a.activeCast.kind, 'super', 'Archer passive must never create a cast lock');
    }
  }

  const mageRes = runBattleSimulation({
    playerFormation: [unit('p_mage', 'mage', 2, 0, 3)],
    aiFormation: [unit('a_k1', 'knight', 3, 7, 3), unit('a_k2', 'knight', 3, 8, 3)],
    seed: 21,
    isOverclock: false,
    recordSnapshots: true,
  });
  for (const snap of mageRes.snapshots!) {
    const m = findSnapshotUnit(snap, 'p_mage');
    if (m.activeCast) {
      assert.equal(m.activeCast.kind, 'super', 'Mage passive splash must never create a cast lock');
    }
  }
});

test('Assassin & .exe receive zero cast movement locks across Tiers 1-3 and preserve vanish, blink, and clone execution', () => {
  for (const tier of [1, 2, 3] as Tier[]) {
    const res = runBattleSimulation({
      playerFormation: [
        unit('p_assn', 'assassin', tier, 2, 1),
        unit('p_k', 'knight', 3, 2, 3),
        unit('p_k2', 'knight', 3, 2, 5),
      ],
      aiFormation: [
        unit('a_exe', 'assassin', tier, 7, 5),
        unit('a_k', 'knight', 3, 7, 3),
        unit('a_k2', 'knight', 3, 7, 1),
      ],
      seed: 33 + tier,
      isOverclock: true,
      recordSnapshots: true,
      recordLogs: true,
      recordTelemetry: true,
    });

    for (const snap of res.snapshots!) {
      for (const id of ['p_assn', 'a_exe']) {
        const u = findSnapshotUnit(snap, id);
        assert.equal(u.activeCast ?? null, null, `${id} (T${tier}) must never receive a cast movement lock`);
      }
    }

    for (const id of ['p_assn', 'a_exe']) {
      const ut = res.telemetry!.units.find((u) => u.id === id)!;
      assert.equal(ut.castLockMs ?? 0, 0);
      assert.equal(ut.stationaryCasts ?? 0, 0);
      assert.ok(ut.supersCast >= 1, `Expected ${id} T${tier} to cast super normally`);
    }
  }
});

test('Dominion does not extend cast locks, cast lock is not counted as CC/MVP, and death & Sudden Death clear activeCast', () => {
  // 2 Dominion allies (Knight + Mage = rank 2 Dominion -> +15% CC duration)
  const weights = getDefaultPSOProfile();
  weights.mage.p_freeze = 0;
  const domRes = runBattleSimulation({
    playerFormation: [
      unit('p_mage', 'mage', 2, 1, 3),
      unit('p_knight', 'knight', 2, 0, 5),
    ],
    aiFormation: [
      unit('a_knight', 'knight', 3, 4, 3),
      unit('a_arch1', 'archer', 2, 4, 0),
    ],
    seed: 14,
    playerWeights: weights,
    isOverclock: true,
    recordSnapshots: true,
    recordTelemetry: true,
    trainingDemo: { maxTicks: 60, unitOverrides: {
      p_mage: { energy: 6, hp: 10, allowMove: false, initialActionCooldownTicks: 1 },
      p_knight: { allowMove: false, allowBasicAttack: false },
      a_knight: { allowMove: false, allowBasicAttack: false },
      a_arch1: { allowMove: false, atk: 100, initialActionCooldownTicks: 4 },
    } },
  });

  // Mage super lock stays 12 ticks (600ms), NOT extended by Dominion +15%
  const mageCastSnap = domRes.snapshots!.find((s) => findSnapshotUnit(s, 'p_mage').activeCast?.kind === 'super');
  assert.ok(mageCastSnap);
  assert.equal(findSnapshotUnit(mageCastSnap!, 'p_mage').activeCast!.durationTicks, 12);

  // An Archer casting Piercing Barrage (no CC on enemies) must record ccInflictedMs === 0 even while cast-locked
  const archerOnlyRes = runBattleSimulation({
    playerFormation: [unit('p_arch', 'archer', 1, 0, 3)],
    aiFormation: [unit('a_k', 'knight', 3, 7, 3)],
    seed: 10,
    isOverclock: true,
    recordTelemetry: true,
  });
  const archTel = archerOnlyRes.telemetry!.units.find((u) => u.id === 'p_arch')!;
  assert.ok((archTel.castLockMs ?? 0) > 0);
  assert.equal(archTel.ccInflictedMs, 0, 'Self cast-lock must never count toward ccInflictedMs');

  // MVP calculation runs cleanly without inflating control score from self cast-locks
  const mvp = computeBattleMvp(archerOnlyRes);
  if (mvp && mvp.unitId === 'p_arch') {
    assert.equal(mvp.telemetry.ccInflictedMs, 0);
  }

  // Death clears activeCast
  const deadUnitCastStillSet = domRes.snapshots!.some((s) =>
    s.units.some((u) => !u.alive && Boolean(u.activeCast))
  );
  assert.equal(deadUnitCastStillSet, false, 'Dead units must never retain activeCast');

  // Sudden Death clears activeCast immediately at tick 601
  const sdRes = runBattleSimulation({
    playerFormation: [unit('p_k1', 'knight', 3, 2, 2), unit('p_k2', 'knight', 3, 2, 4)],
    aiFormation: [unit('a_k1', 'knight', 3, 7, 2), unit('a_k2', 'knight', 3, 7, 4)],
    seed: 500,
    isOverclock: false,
    recordSnapshots: true,
  });
  const sdSnap = sdRes.snapshots!.find((s) => s.isSuddenDeath);
  assert.ok(sdSnap, 'Expected stall knights to reach Sudden Death');
  for (const u of sdSnap!.units) {
    assert.equal(u.activeCast ?? null, null, 'Sudden Death must clear all active cast locks');
  }
});

test('forced knockback displaces a casting unit cleanly without snapping back', () => {
  const weights = getDefaultPSOProfile();
  weights.barbarian.p_cleave = 0;
  const result = runBattleSimulation({
    playerFormation: [unit('barbarian', 'barbarian', 3, 3, 3)],
    aiFormation: [unit('knight', 'knight', 3, 4, 3)],
    playerWeights: weights,
    seed: 7,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    trainingDemo: {
      maxTicks: 20,
      unitOverrides: {
        barbarian: { energy: CLASS_DEFS.barbarian.energyCost, allowMove: false, allowBasicAttack: false, initialActionCooldownTicks: 4 },
        knight: { maxHp: 90, hp: 90, energy: CLASS_DEFS.knight.energyCost, allowMove: false, allowBasicAttack: false },
      },
    },
  });
  const knockback = result.logs.find((log) => log.targetId === 'knight' && log.message.includes('knocked back'));
  assert.ok(knockback);
  const before = findSnapshotUnit(result.snapshots![knockback.tick - 1], 'knight');
  const after = findSnapshotUnit(result.snapshots![knockback.tick], 'knight');
  const next = findSnapshotUnit(result.snapshots![knockback.tick + 1], 'knight');
  assert.ok(before.activeCast?.locksMovement);
  assert.equal(after.activeCast?.startedTick, before.activeCast.startedTick);
  assert.notDeepEqual([after.q, after.r], [before.q, before.r]);
  assert.deepEqual(after.activeCast?.lockedHex, { q: after.q, r: after.r });
  assert.deepEqual([next.q, next.r], [after.q, after.r]);
});

test('overlapping Cleaves each hit once and share the same stun expiry', () => {
  const stationary = { allowMove: false, allowBasicAttack: false };
  const result = runBattleSimulation({
    playerFormation: [
      { id: 'left', classId: 'barbarian', tier: 3, q: 2, r: 3 },
      { id: 'top', classId: 'barbarian', tier: 3, q: 3, r: 2 },
    ],
    aiFormation: [
      { id: 'victim', classId: 'knight', tier: 1, q: 3, r: 3 },
      { id: 'right', classId: 'knight', tier: 1, q: 4, r: 3 },
      { id: 'bottom', classId: 'knight', tier: 1, q: 3, r: 4 },
    ],
    seed: 17,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    trainingDemo: {
      maxTicks: 27,
      unitOverrides: {
        left: { ...stationary, energy: CLASS_DEFS.barbarian.energyCost },
        top: { ...stationary, energy: CLASS_DEFS.barbarian.energyCost },
        victim: { ...stationary, maxHp: 200, hp: 200, def: 0, allowSuper: false },
        right: { ...stationary, allowSuper: false },
        bottom: { ...stationary, allowSuper: false },
      },
    },
  });
  const hits = result.logs.filter((log) => log.targetId === 'victim' && log.message.includes('collided'));
  assert.deepEqual(hits.map((log) => log.sourceId).sort(), ['left', 'top']);
  assert.equal(hits[0].tick, hits[1].tick);
  const after = findSnapshotUnit(result.snapshots![hits[0].tick], 'victim');
  assert.deepEqual([after.q, after.r, after.hp, after.stunTicks], [3, 3, 124, 20]);
  assert.equal(findSnapshotUnit(result.snapshots![hits[0].tick + 20], 'victim').stunTicks, 0);
});

test('determinism parity holds and stationary casts do not trigger false H.I.M. poor_kiting observations', () => {
  const player = [
    unit('p_k', 'knight', 2, 2, 2),
    unit('p_b', 'barbarian', 2, 2, 4),
    unit('p_a', 'archer', 2, 0, 1),
    unit('p_m', 'mage', 2, 0, 5),
  ];
  const ai = [
    unit('a_k', 'knight', 2, 7, 2),
    unit('a_b', 'barbarian', 2, 7, 4),
    unit('a_a', 'archer', 2, 9, 1),
    unit('a_m', 'mage', 2, 9, 5),
  ];
  const base = runBattleSimulation({
    playerFormation: player,
    aiFormation: ai,
    seed: 909,
    isOverclock: false,
    recordSnapshots: false,
    recordLogs: false,
    recordTelemetry: false,
  });
  const full = runBattleSimulation({
    playerFormation: player,
    aiFormation: ai,
    seed: 909,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    recordTelemetry: true,
  });
  assert.equal(full.winner, base.winner);
  assert.equal(full.ticks, base.ticks);
  assert.deepEqual(full.finalUnits, base.finalUnits);

  // Construct an observation report where AI ranged units were cast-locked without missing kite opportunities
  const defaultWeights = getDefaultPSOProfile();
  const mockCastLockedResult: BattleResult = {
    ...full,
    telemetry: {
      ...full.telemetry!,
      tactical: {
        byTeam: {
          player: { ...full.telemetry!.tactical!.byTeam.player },
          ai: {
            ...full.telemetry!.tactical!.byTeam.ai,
            rangedKiteMoves: 0,
            rangedKiteBlocked: 0,
            rangedKiteOpportunitiesMissed: 0,
            castLockedTicks: 30,
            moveBlockedByCastLock: 8,
          },
        },
      },
    },
  };
  const history = createEmptyNarrativeHistory();
  const report = analyzeBattleObservations({
    epoch: 1,
    year: 2,
    seed: 909,
    winner: mockCastLockedResult.winner,
    playerFormation: player,
    aiFormation: ai,
    playerWeights: defaultWeights,
    aiWeights: defaultWeights,
    currentEpochLogs: [],
    trainingHistory: [],
    ablations: [],
    battleResult: mockCastLockedResult,
    narrativeHistory: history,
  });
  const candidates = evaluateTacticalObservations(
    report,
    history,
    determineHimPersonality(report)
  );
  assert.equal(
    candidates.some((c) => c.id === 'poor_kiting' || c.id === 'ineffective_positioning'),
    false,
    'Legitimate stationary casts must never be classified as poor_kiting or ineffective_positioning'
  );
});
