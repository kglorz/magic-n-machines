import assert from 'node:assert/strict';
import test from 'node:test';
import { DIRECTIONS_8 } from '../../engine/directions';
import {
  ANGRY_TARGET_DUMMY_ACTIONS,
  TARGET_DUMMY_ACTIONS,
  auditTargetDummyFrameGrid,
  buildTargetDummyFrameGrid,
  buildTargetDummyShadowGrid,
} from '../../engine/targetDummySprites';
import {
  CLASS_BALANCE,
  UNIT_CLASS_IDS,
  getArcherRamp,
  getArcherSuper,
  getDefaultPSOProfile,
} from '../engine/classes';
import { hexDistance, isValidHex } from '../engine/hex';
import type { Team, Tier } from '../engine/types';
import {
  AbilityDemoScenarioFactory,
  runAbilityDemoScenario,
  type AbilityDemoId,
} from './abilityDemoScenarios';

const TEAMS: readonly Team[] = ['player', 'ai'];
const TIERS: readonly Tier[] = [1, 2, 3];
const ABILITIES: readonly AbilityDemoId[] = ['basic', 'passive', 'super'];

test('Target Dummy remains isolated from playable unit roster and PSO schema', () => {
  assert.equal(UNIT_CLASS_IDS.length, 5);
  assert.ok(!UNIT_CLASS_IDS.includes('dummy' as never));
  assert.ok(!UNIT_CLASS_IDS.includes('target_dummy' as never));

  const pso = getDefaultPSOProfile();
  assert.deepEqual(Object.keys(pso).filter((k) => k !== 'schemaVersion').sort(), [
    'archer',
    'assassin',
    'barbarian',
    'knight',
    'mage',
  ]);
});

test('All 90 Ability Demo Scenarios build legal hexes, deterministic playback, and complete cleanly', () => {
  for (const team of TEAMS) {
    for (const classId of UNIT_CLASS_IDS) {
      for (const tier of TIERS) {
        for (const abilityId of ABILITIES) {
          const scenario = AbilityDemoScenarioFactory.create({
            team,
            classId,
            tier,
            abilityId,
          });

          // Verify all placed units & dummies occupy legal campaign hexes
          for (const unit of [...scenario.playerFormation, ...scenario.aiFormation]) {
            assert.ok(
              isValidHex(unit.q, unit.r),
              `Invalid hex (${unit.q},${unit.r}) in ${scenario.id}`
            );
          }

          // Demonstrated units in the Ability Inspector always start facing SE (dir 5)
          assert.equal(
            scenario.trainingDemo.unitOverrides?.[scenario.demonstratedUnitId]?.facingDir,
            5,
            `Demonstrated unit should face SE in ${scenario.id}`
          );

          const runA = runAbilityDemoScenario(scenario);
          const runB = runAbilityDemoScenario(scenario);

          assert.ok(
            runA.completed,
            `Scenario ${scenario.id} failed completion check (${runA.summaryMetric})`
          );
          assert.ok(
            runA.playbackSnapshots.length >= 2,
            `Scenario ${scenario.id} returned too few snapshots`
          );
          assert.ok(
            !runA.playbackSnapshots.at(-1)?.retaliationProjectiles?.some((projectile) => projectile.status === 'traveling'),
            `Scenario ${scenario.id} must finish retaliation before resetting`
          );
          assert.equal(
            runA.playbackSnapshots.length,
            runB.playbackSnapshots.length,
            `Scenario ${scenario.id} should be deterministic`
          );
          assert.equal(
            runA.summaryMetric,
            runB.summaryMetric,
            `Scenario ${scenario.id} metric should be deterministic`
          );
        }
      }
    }
  }
});

test('Knight / E-403 Passive (2-hex at T1) & Super (T3-only pulse) enforce real taunt, shield, and ally shielding', () => {
  for (const team of TEAMS) {
    const dummySide: Team = team === 'player' ? 'ai' : 'player';

    // Passive T1: 2-hex taunt radius pulls flank dummy onto Knight
    const kPassT1 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'knight', tier: 1, abilityId: 'passive' })
    );
    assert.ok(kPassT1.completed);
    const knightT1Tel = kPassT1.result.telemetry?.units.find(
      (u) => u.id === kPassT1.scenario.demonstratedUnitId
    );
    assert.ok((knightT1Tel?.passiveActivations ?? 0) >= 1);
    assert.ok(
      (kPassT1.result.telemetry?.tactical?.byTeam[dummySide].attacksForcedByTaunt ?? 0) >= 1,
      `T1 Knight / E-403 must redirect 2-hex flank dummy (${team})`
    );

    // Passive T2: 2-hex taunt radius pulls flank dummy onto Knight
    const kPassT2 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'knight', tier: 2, abilityId: 'passive' })
    );
    assert.ok(kPassT2.completed);
    assert.ok(
      (kPassT2.result.telemetry?.tactical?.byTeam[dummySide].attacksForcedByTaunt ?? 0) >= 1
    );

    for (const [run, seconds, radius] of [
      [kPassT1, CLASS_BALANCE.knightProvocationDurationT1Sec, CLASS_BALANCE.knightProvocationRadiusT1],
      [kPassT2, CLASS_BALANCE.knightProvocationDurationT2Sec, CLASS_BALANCE.knightProvocationRadiusT2],
    ] as const) {
      const taunt = run.playbackSnapshots.flatMap((snapshot) => snapshot.effects)
        .find((effect) => effect.type === 'taunt_ring' && effect.team === team);
      assert.equal(taunt?.radiusHexes, radius);
      const sourceId = run.scenario.demonstratedUnitId;
      const index = run.playbackSnapshots.findIndex((snapshot) => snapshot.units.some((unit) => unit.tauntSourceId === sourceId));
      const applied = run.playbackSnapshots[index]?.units.find((unit) => unit.tauntSourceId === sourceId);
      assert.ok(applied, `${run.scenario.id} must show a taunted unit`);
      const next = run.playbackSnapshots[index + 1].units.find((unit) => unit.id === applied.id);
      assert.ok(next);
      const duration = Math.round(seconds * 1000 / CLASS_BALANCE.tickMs);
      assert.equal(applied.tauntDurationTicks, duration);
      assert.equal(applied.tauntTicks, duration);
      assert.equal(next.tauntDurationTicks, duration);
      assert.equal(next.tauntTicks, duration - 1);
    }

    // Super T1: self shield only, no ally present, and NO pulsing aoe_ring
    const kSupT1 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'knight', tier: 1, abilityId: 'super' })
    );
    const supT1Tel = kSupT1.result.telemetry?.units.find(
      (u) => u.id === kSupT1.scenario.demonstratedUnitId
    );
    assert.ok((supT1Tel?.shieldGrantedSelf ?? 0) > 0);
    assert.equal(supT1Tel?.shieldGrantedAllies ?? 0, 0);
    assert.ok((supT1Tel?.shieldAbsorbed ?? 0) > 0);
    assert.equal(
      kSupT1.playbackSnapshots.some((s) => s.effects.some((e) => e.type === 'aoe_ring')),
      false,
      'T1 Knight / E-403 Super must not emit an outer pulse ring'
    );

    // Super T3 grants the distant wounded ally a bubble and leaves the adjacent ally unshielded.
    const kSupT3 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'knight', tier: 3, abilityId: 'super' })
    );
    const supT3Tel = kSupT3.result.telemetry?.units.find(
      (u) => u.id === kSupT3.scenario.demonstratedUnitId
    );
    assert.ok((supT3Tel?.shieldGrantedSelf ?? 0) > 0);
    assert.ok((supT3Tel?.shieldGrantedAllies ?? 0) > 0);
    assert.ok((supT3Tel?.shieldAbsorbed ?? 0) > 0);
    assert.ok((supT3Tel?.shieldAbsorbedForAllies ?? 0) > 0);
    const shieldPulse = kSupT3.playbackSnapshots.flatMap((snapshot) => snapshot.effects)
      .find((effect) => effect.type === 'aoe_ring' && effect.classId === 'knight');
    assert.equal(shieldPulse?.radiusHexes, 0);
    const shieldFrame = kSupT3.playbackSnapshots.find((snapshot) => snapshot.effects.includes(shieldPulse!))!;
    const caster = shieldFrame.units.find((unit) => unit.id === kSupT3.scenario.demonstratedUnitId)!;
    const recipient = shieldFrame.units.find((unit) => unit.id === 'demo_ally_shield')!;
    assert.equal(hexDistance(caster, recipient), CLASS_BALANCE.knightAllyShieldRadiusT3);
    assert.equal(recipient.shield, Math.round(caster.maxHp * CLASS_BALANCE.knightAllyShieldPctT3));
    assert.equal(shieldFrame.units.find((unit) => unit.id === 'demo_ally_unshielded')?.shield, 0);
    // Explicitly confirm allied unit is a real allied unit, not mislabeled dummy
    assert.equal(kSupT3.scenario.entityMeta['demo_ally_shield']?.role, 'ally');
  }
});

test('Barbarian / rzr Passive heals via real attacks and Super surrounds with 6 dummies (T3 knocks back & stuns all 6)', () => {
  for (const team of TEAMS) {
    const dummySide: Team = team === 'player' ? 'ai' : 'player';

    const bPass = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'barbarian', tier: 2, abilityId: 'passive' })
    );
    const bPassTel = bPass.result.telemetry?.units.find(
      (u) => u.id === bPass.scenario.demonstratedUnitId
    );
    assert.ok((bPassTel?.passiveActivations ?? 0) >= 2);
    assert.ok((bPassTel?.healingDone ?? 0) > 0);

    const bSupT3 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'barbarian', tier: 3, abilityId: 'super' })
    );
    assert.ok(bSupT3.completed);
    const enemyDummies = bSupT3.result.finalUnits.filter((u) => u.team === dummySide);
    assert.equal(enemyDummies.length, 6, 'Barbarian Super demo must surround unit with 6 dummies');

    const casterStart = (team === 'player' ? bSupT3.scenario.playerFormation : bSupT3.scenario.aiFormation).find(
      (u) => u.id === bSupT3.scenario.demonstratedUnitId
    )!;
    for (const d of enemyDummies) {
      assert.equal(
        hexDistance(casterStart, d),
        2,
        `T3 Barbarian / rzr must knock back dummy ${d.id} to 2-hex distance`
      );
    }

    let maxStunnedAtOnce = 0;
    let maxStunSeen = 0;
    for (const snap of bSupT3.playbackSnapshots) {
      let stunnedNow = 0;
      for (const u of snap.units) {
        if (u.team === dummySide && u.stunTicks > 0) {
          stunnedNow++;
          if (u.stunTicks > maxStunSeen) maxStunSeen = u.stunTicks;
        }
      }
      if (stunnedNow > maxStunnedAtOnce) maxStunnedAtOnce = stunnedNow;
    }
    assert.equal(maxStunnedAtOnce, 6, 'All 6 dummies must be stunned after T3 knockback');
    assert.equal(maxStunSeen, CLASS_BALANCE.barbarianStunSec * 20);
  }
});

test('Assassin / .exe Passive cloaks + ambush and Super strikes adjacent dummy then blinks behind far dummy', () => {
  for (const team of TEAMS) {
    const aPassT1 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'assassin', tier: 1, abilityId: 'passive' })
    );
    assert.equal(
      aPassT1.playbackSnapshots[0]?.units.find((u) => u.id === aPassT1.scenario.demonstratedUnitId)?.vanishTicks,
      Math.round(CLASS_BALANCE.assassinOpenStealthSecT1 * 20)
    );

    const aPassT2 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'assassin', tier: 2, abilityId: 'passive' })
    );
    assert.equal(
      aPassT2.playbackSnapshots[0]?.units.find((u) => u.id === aPassT2.scenario.demonstratedUnitId)?.vanishTicks,
      Math.round(CLASS_BALANCE.assassinOpenStealthSecT2 * 20)
    );

    const aSupT1 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'assassin', tier: 1, abilityId: 'super' })
    );
    assert.ok(aSupT1.completed);
    const aSupT1Tel = aSupT1.result.telemetry?.units.find(
      (u) => u.id === aSupT1.scenario.demonstratedUnitId
    );
    assert.ok((aSupT1Tel?.basicAttacks ?? 0) >= 1, 'T1 Assassin/.exe Super must open with basic attack');
    assert.ok((aSupT1Tel?.supersCast ?? 0) >= 1);
    const tpFx = aSupT1.playbackSnapshots
      .flatMap((s) => s.effects)
      .find((e) => e.type === 'teleport');
    assert.ok(tpFx, 'T1 Assassin/.exe Super must emit teleport effect');
    const farDummy = aSupT1.result.finalUnits.find((u) => u.id === 'demo_dummy_far');
    if (farDummy) {
      assert.equal(tpFx.victimQ, farDummy.q);
      assert.equal(tpFx.victimR, farDummy.r);
    }

    const aSupT3 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'assassin', tier: 3, abilityId: 'super' })
    );
    assert.ok(aSupT3.completed);
    const aSupT3Tel = aSupT3.result.telemetry?.units.find(
      (u) => u.id === aSupT3.scenario.demonstratedUnitId
    );
    assert.ok((aSupT3Tel?.basicAttacks ?? 0) >= 1, 'T3 Assassin/.exe Super must open with basic attack');
    const cloneCast = aSupT3.result.logs.find((l) => l.shadowSlash)?.shadowSlash;
    assert.equal(cloneCast?.clones.length, 3);
    assert.ok(
      cloneCast?.clones.every((c) => c.targetDistance >= 3),
      `Expected all 3 T3 clones to teleport to farther dummies (${team})`
    );
    assert.ok(
      aSupT3.playbackSnapshots.some((s) =>
        s.effects.some((e) => e.type === 'shadow_slash' || e.type === 'teleport')
      )
    );
  }
});

test('Archer / ==> Passive ramps stacks accurately and Super scales 3→5 piercing rays', () => {
  for (const team of TEAMS) {
    for (const tier of TIERS) {
      const ramp = getArcherRamp(tier);
      const arPass = runAbilityDemoScenario(
        AbilityDemoScenarioFactory.create({ team, classId: 'archer', tier, abilityId: 'passive' })
      );
      assert.ok(arPass.completed);
      const peakStacks = Math.max(
        0,
        ...arPass.playbackSnapshots.map(
          (s) => s.units.find((u) => u.id === arPass.scenario.demonstratedUnitId)?.atkSpeedStacks ?? 0
        )
      );
      assert.equal(peakStacks, ramp.maxStacks);

      const superCfg = getArcherSuper(tier);
      const arSup = runAbilityDemoScenario(
        AbilityDemoScenarioFactory.create({ team, classId: 'archer', tier, abilityId: 'super' })
      );
      // Archer super places dummies along all rays (hits >= projectileCount)
      const barrage = arSup.result.logs.find((l) => l.archerBarrage)?.archerBarrage;
      assert.equal(barrage?.projectileCount, superCfg.projectileCount);
      assert.ok(
        (barrage?.hits ?? 0) >= superCfg.projectileCount,
        `Expected dummies along all ${superCfg.projectileCount} rays (${team} T${tier})`
      );
    }
  }
});

test('Mage / Z4P Passive scales 2→4 splash arcs and Super T3 triggers shatter + persistent slow field', () => {
  for (const team of TEAMS) {
    const mPassT1 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'mage', tier: 1, abilityId: 'passive' })
    );
    const t1Attacks = mPassT1.result.telemetry?.units.find(
      (u) => u.id === mPassT1.scenario.demonstratedUnitId
    )?.basicAttacks ?? 0;
    assert.ok(t1Attacks >= 1);
    assert.equal(mPassT1.result.telemetry?.tactical?.byTeam[team].mageSplashHits, t1Attacks * 2);

    const mPassT2 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'mage', tier: 2, abilityId: 'passive' })
    );
    const t2Attacks = mPassT2.result.telemetry?.units.find(
      (u) => u.id === mPassT2.scenario.demonstratedUnitId
    )?.basicAttacks ?? 0;
    assert.ok(t2Attacks >= 1);
    assert.equal(mPassT2.result.telemetry?.tactical?.byTeam[team].mageSplashHits, t2Attacks * 4);

    const mSupT3 = runAbilityDemoScenario(
      AbilityDemoScenarioFactory.create({ team, classId: 'mage', tier: 3, abilityId: 'super' })
    );
    assert.ok(mSupT3.completed);
    const dummySide: Team = team === 'player' ? 'ai' : 'player';
    assert.ok(
      mSupT3.playbackSnapshots.some((s) =>
        s.units.some((u) => u.team === dummySide && u.atkSlowTicks > 0 && u.moveSlowTicks > 0)
      )
    );
    assert.equal(
      mSupT3.playbackSnapshots.some((s) =>
        s.effects.some((e) => e.type === 'projectile')
      ),
      false,
      'Mage / Z4P Super should not emit horizontal projectile sprites'
    );
  }
});

test('Enlarged Sad and Angry Target Dummy sprites pass palette/alpha audit, spin across 8 attack frames, jump across 8 move frames, and match attacking demo scenarios', () => {
  for (const variant of ['sad', 'angry'] as const) {
    const actionList = variant === 'sad' ? TARGET_DUMMY_ACTIONS : ANGRY_TARGET_DUMMY_ACTIONS;
    assert.equal(actionList.find((a) => a.action === 'move')?.frames, 8);
  }

  for (const dirInfo of DIRECTIONS_8) {
    const dir = dirInfo.id;
    const sadIdle = buildTargetDummyFrameGrid(dir, 'idle', 0, 'sad');
    const angryIdle = buildTargetDummyFrameGrid(dir, 'idle', 0, 'angry');

    for (const grid of [sadIdle, angryIdle]) {
      const audit = auditTargetDummyFrameGrid(grid);
      assert.equal(audit.semiTransparentPixels, 0, `Semi-transparent pixel in ${dir}`);
      assert.deepEqual(audit.disallowedColors, [], `Disallowed colors in ${dir}`);
      assert.equal(audit.maxY, 60, `Dummy base bottom must rest on row 60 for ${dir}`);
      assert.ok(audit.maxY - audit.minY + 1 >= 34, `Dummy must be enlarged >= 34px tall for ${dir}`);
      if (dir === 'S' || dir === 'N') {
        assert.ok(audit.maxX - audit.minX + 1 >= 30, `Dummy crossbar span must be >= 30px for ${dir}`);
      }
    }

    if (dir === 'S' || dir === 'SE' || dir === 'SW' || dir === 'E' || dir === 'W') {
      assert.ok(
        Buffer.compare(Buffer.from(sadIdle.data), Buffer.from(angryIdle.data)) !== 0,
        `Sad and Angry dummy expressions must differ visually in direction ${dir}`
      );
    }

    // Audit all 8 frames of the jumping move animation (both sad and angry)
    for (const variant of ['sad', 'angry'] as const) {
      let minTopYAtApex = 999;
      for (let f = 0; f < 8; f++) {
        const moveGrid = buildTargetDummyFrameGrid(dir, 'move', f, variant);
        const audit = auditTargetDummyFrameGrid(moveGrid);
        assert.equal(audit.semiTransparentPixels, 0);
        assert.deepEqual(audit.disallowedColors, []);
        if (f === 3) minTopYAtApex = audit.minY;
      }
      const restAudit = auditTargetDummyFrameGrid(buildTargetDummyFrameGrid(dir, 'move', 0, variant));
      assert.ok(
        minTopYAtApex < restAudit.minY,
        `Target dummy jump move frame 3 should rise higher than crouch frame 0 (${variant} ${dir})`
      );
    }

    // Audit all 8 frames of the angry spinning-arm attack animation
    const attackMeta = ANGRY_TARGET_DUMMY_ACTIONS.find((a) => a.action === 'attack');
    assert.equal(attackMeta?.frames, 8);
    for (let f = 0; f < 8; f++) {
      const atkGrid = buildTargetDummyFrameGrid(dir, 'attack', f, 'angry');
      const audit = auditTargetDummyFrameGrid(atkGrid);
      assert.equal(audit.semiTransparentPixels, 0);
      assert.deepEqual(audit.disallowedColors, []);
    }
    const atkF1 = buildTargetDummyFrameGrid(dir, 'attack', 1, 'angry');
    const atkF3 = buildTargetDummyFrameGrid(dir, 'attack', 3, 'angry');
    assert.ok(
      Buffer.compare(Buffer.from(atkF1.data), Buffer.from(atkF3.data)) !== 0,
      `Angry dummy spinning arms must animate across attack frames in ${dir}`
    );
  }

  // Enlarged 20x7 shadow check
  const shadow = buildTargetDummyShadowGrid();
  let shadowWMin = 100;
  let shadowWMax = -1;
  for (let y = 0; y < shadow.h; y++) {
    for (let x = 0; x < shadow.w; x++) {
      const a = shadow.data[(y * shadow.w + x) * 4 + 3];
      if (a > 0) {
        assert.equal(a, 191);
        if (x < shadowWMin) shadowWMin = x;
        if (x > shadowWMax) shadowWMax = x;
      }
    }
  }
  assert.ok(shadowWMax - shadowWMin + 1 >= 18, 'Shadow ellipse should widen proportionally to enlarged base');

  // Verify Training Grounds scenario variant selection
  const kPass = AbilityDemoScenarioFactory.create({ team: 'player', classId: 'knight', tier: 2, abilityId: 'passive' });
  assert.equal(kPass.entityMeta['demo_dummy_redirect']?.dummyVariant, 'angry');
  assert.equal(kPass.entityMeta['demo_dummy_trigger']?.dummyVariant, 'angry');

  const kSup = AbilityDemoScenarioFactory.create({ team: 'player', classId: 'knight', tier: 3, abilityId: 'super' });
  assert.equal(kSup.entityMeta['demo_dummy_front']?.dummyVariant, 'angry');
  assert.equal(kSup.entityMeta['demo_dummy_flank']?.dummyVariant, 'angry');

  const bPass = AbilityDemoScenarioFactory.create({ team: 'ai', classId: 'barbarian', tier: 1, abilityId: 'passive' });
  assert.equal(bPass.entityMeta['demo_dummy_main']?.dummyVariant, 'angry');

  const aPass = AbilityDemoScenarioFactory.create({ team: 'player', classId: 'assassin', tier: 2, abilityId: 'passive' });
  assert.equal(aPass.entityMeta['demo_dummy_fragile']?.dummyVariant, 'sad');
  assert.equal(aPass.entityMeta['demo_dummy_ambush']?.dummyVariant, 'angry');

  const kBasic = AbilityDemoScenarioFactory.create({ team: 'player', classId: 'knight', tier: 1, abilityId: 'basic' });
  assert.equal(kBasic.entityMeta['demo_dummy_main']?.dummyVariant, 'sad');
});
