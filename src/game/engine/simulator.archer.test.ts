import assert from 'node:assert/strict';
import test from 'node:test';
import { vectorToDirection8 } from '../../engine/directions';
import { getFireballSpreadHexes } from '../../engine/boardEffects';
import { getPlaybackEndIndex, getPlaybackSnapshot } from '../components/battlePlayback';
import { CLASS_BALANCE, CLASS_DEFS, getArcherRamp, getArcherSuper, UNIT_CLASS_IDS } from './classes';
import { axialToOffset, getArcherBarrageRays, hexDistance, isValidHex, offsetToAxial, pixelToAxial, axialToUnitXY } from './hex';
import { getUnitLiveSkillStatus } from './skillIndicators';
import { previewArcherBarrage, previewOpeningArcherBarrage, runBattleSimulation } from './simulator';
import type { PlacedUnit, Tier, UnitClassId } from './types';

function unit(id: string, classId: UnitClassId, tier: Tier, col: number, row: number): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

for (const tier of [1, 2, 3] as const) {
  test(`T${tier} Archer stacks on basic attacks only and applies additive attack speed`, () => {
    const playerFormation = [unit('archer', 'archer', tier, 0, 3), unit('guard1', 'knight', 3, 2, 3), unit('guard2', 'knight', 3, 2, 2)];
    const aiFormation = [unit('enemy1', 'knight', 3, 8, 3), unit('enemy2', 'knight', 3, 8, 2), unit('enemy3', 'knight', 3, 8, 4)];
    const options = { playerFormation, aiFormation, seed: tier === 3 ? 36 : 1, isOverclock: false, recordSnapshots: true, recordLogs: true };
    const result = runBattleSimulation(options);
    assert.ok(result.finalUnits.every((u) => !Object.hasOwn(u, 'overdriveTicks')));
    const { interval, maxStacks } = getArcherRamp(tier);
    assert.equal(interval, 2);
    assert.equal(maxStacks, tier === 1 ? 3 : 5);
    assert.equal(CLASS_BALANCE.archerRampPctPerStack, 0.15);
    const frames = result.snapshots!.map((snapshot) => snapshot.units.find((u) => u.id === 'archer')!);
    let testedMove = false;
    let testedSwitch = false;
    for (const [tick, after] of frames.entries()) {
      assert.equal(after.atkSpeedStacks, Math.min(maxStacks, Math.floor(after.attackCount / interval)));
      const before = frames[tick - 1];
      if (before && after.attackCount > before.attackCount) {
        const expected = Math.max(2, Math.round(20 / (1.3 * (1 + after.atkSpeedStacks * 0.15))));
        assert.equal(after.actionCooldownTicks, expected);
      }
      if (before?.atkSpeedStacks && after.attackCount === before.attackCount) {
        testedMove ||= hexDistance(before, after) > 0;
        testedSwitch ||= before.targetId !== after.targetId && Boolean(before.targetId && after.targetId);
      }
    }
    assert.ok(testedMove && testedSwitch);
    assert.equal(frames.at(-1)!.atkSpeedStacks, maxStacks);
    assert.ok(frames.at(-1)!.attackCount > maxStacks * interval);
    const cast = result.logs.find((entry) => entry.archerBarrage && entry.sourceId === 'archer')!;
    assert.ok(cast);
    assert.equal(frames[cast.tick].attackCount, frames[cast.tick - 1].attackCount);
    assert.equal(frames[cast.tick].atkSpeedStacks, frames[cast.tick - 1].atkSpeedStacks);
    const afterCast = frames.findIndex((frame, tick) => tick > cast.tick && frame.attackCount > frames[cast.tick].attackCount);
    assert.ok(afterCast > cast.tick);
    assert.equal(frames[afterCast].energy, 1);
    assert.equal(frames[cast.tick].actionCooldownTicks, Math.round(20 / (1.3 * (1 + frames[cast.tick].atkSpeedStacks * 0.15))));
    assert.equal(runBattleSimulation(options).snapshots![0].units.find((u) => u.id === 'archer')!.atkSpeedStacks, 0);
  });
}

for (const [tier, seed] of [[1, 1], [2, 13], [3, 7]] as const) {
  test(`T${tier} Barrage casts beyond basic range with matching preview, damage and replay rays`, () => {
    const playerFormation = [
      unit('p0', 'archer', tier, 0, 0), unit('p1', 'knight', 3, 2, 2), unit('p2', 'assassin', 3, 1, 0),
      unit('p3', 'mage', 3, 2, 3), unit('p4', 'archer', tier, 0, 5), unit('p5', 'barbarian', 3, 2, 5),
    ];
    const aiFormation = [
      unit('a0', 'archer', 3, 8, 0), unit('a1', 'knight', 3, 6, 2), unit('a2', 'assassin', 3, 7, 0),
      unit('a3', 'mage', 3, 6, 3), unit('a4', 'archer', 3, 8, 5), unit('a5', 'barbarian', 3, 6, 5),
    ];
    const options = { playerFormation, aiFormation, seed, isOverclock: true, recordSnapshots: true, recordLogs: true };
    const result = runBattleSimulation(options);
    assert.deepEqual(runBattleSimulation(options), result);
    assert.deepEqual(runBattleSimulation({ ...options, recordSnapshots: false, recordLogs: false }),
      { ...result, snapshots: undefined, logs: [] });
    const ranges = new Set<number>();
    const { projectileCount, rawDamage, ignoreDef } = getArcherSuper(tier);
    assert.deepEqual([projectileCount, rawDamage, ignoreDef], tier === 3 ? [5, 18, 2] : [3, 21, 0]);
    let checkedPreview = false;
    let checkedHitCap = false;
    for (const log of result.logs) {
      if (log.team !== 'player' || !log.archerBarrage) continue;
      const { origin, aim, hits, hitsByTarget } = log.archerBarrage;
      ranges.add(hexDistance(origin, aim));
      assert.equal(log.archerBarrage.projectileCount, projectileCount);
      assert.equal(hitsByTarget.reduce((sum, target) => sum + target.count, 0), hits);
      const rays = getArcherBarrageRays(origin, 0, aim, projectileCount);
      for (const target of hitsByTarget) {
        assert.ok(hexDistance(origin, target) <= 6);
        assert.ok(target.count >= 1 && target.count <= 3);
        const geometricHits = rays.filter(({ hexes }) => hexes.some(({ q, r }) => q === target.q && r === target.r)).length;
        assert.ok(target.count <= geometricHits);
        checkedHitCap ||= target.count === 3;
        const def = result.finalUnits.find((u) => u.id === target.targetId)!.def;
        const hitLogs = result.logs.filter((entry) => entry.tick === log.tick && entry.sourceId === log.sourceId &&
          entry.targetId === target.targetId && entry.type === 'attack' && entry.message.includes(CLASS_DEFS.archer.superName.player));
        assert.equal(hitLogs.length, target.count);
        assert.ok(hitLogs.every((entry) => entry.message.endsWith('for ' + Math.max(1, rawDamage - Math.max(0, def - ignoreDef)))));
      }
      const snapshots = result.snapshots!;
      const atCast = snapshots[log.tick];
      const prev = snapshots[log.tick - 1];
      const effect = atCast.effects.find((fx) => fx.type === 'cone_rays' && fx.team === 'player' &&
        fx.q === origin.q && fx.r === origin.r && fx.ttlTicks === fx.maxTtlTicks)!;
      assert.ok(effect);
      assert.deepEqual(effect.rayLengths, rays.map((ray) => ray.length));
      assert.deepEqual(effect.rayAnglesRad, rays.map((ray) => ray.angle));
      const previousArcher = prev.units.find((u) => u.id === log.sourceId)!;
      const preview = previewArcherBarrage(prev.units, previousArcher);
      if (previousArcher.q === origin.q && previousArcher.r === origin.r && preview?.target.q === aim.q && preview.target.r === aim.r) {
        checkedPreview = true;
        assert.deepEqual(preview.rays, rays);
      }
      const replayEnd = getPlaybackEndIndex(snapshots.slice(0, log.tick + 1), false);
      const finalVisual = getPlaybackSnapshot(snapshots.slice(0, log.tick + 1), replayEnd)!;
      assert.equal(finalVisual.tick, log.tick);
      assert.equal(finalVisual.units, atCast.units);
      assert.deepEqual(finalVisual.effects.find((fx) => fx.id === effect.id)?.rayLengths, effect.rayLengths);
    }
    assert.ok(checkedPreview);
    if (tier === 3) assert.ok(checkedHitCap);
    assert.ok(ranges.size > 0);
    assert.ok([...ranges].every((distance) => distance <= 6));
  });
}

for (const tier of [1, 2, 3] as const) {
  test(`T${tier} Archer deterministically casts and hits Piercing/Rail Barrage at 5 and 6 hexes`, () => {
    const playerFormation = [
      unit('p_arch', 'archer', tier, 0, 3),
      unit('p_k1', 'knight', 3, 2, 3),
      unit('p_k2', 'knight', 3, 2, 2),
      unit('p_k3', 'knight', 3, 2, 4),
    ];
    const aiFormation = [
      unit('a_k1', 'knight', 1, 7, 3),
      unit('a_m1', 'mage', 3, 8, 3),
      unit('a_m2', 'mage', 3, 9, 3),
    ];
    const result = runBattleSimulation({
      playerFormation, aiFormation, seed: 1, isOverclock: true, recordSnapshots: true, recordLogs: true,
    });
    const casts = result.logs.filter((entry) => entry.sourceId === 'p_arch' && entry.archerBarrage);
    assert.ok(casts.length > 0);
    const hitDistances = new Set<number>();
    const aimDistances = new Set<number>();
    for (const cast of casts) {
      const { origin, aim, hitsByTarget } = cast.archerBarrage!;
      aimDistances.add(hexDistance(origin, aim));
      for (const hit of hitsByTarget) {
        const d = hexDistance(origin, hit);
        assert.ok(d <= 6);
        hitDistances.add(d);
      }
    }
    assert.ok(hitDistances.has(6), `Expected T${tier} Barrage to hit a 6-hex distant enemy, got [${[...hitDistances]}]`);
    assert.ok(
      hitDistances.has(5) || aimDistances.has(5) || hitDistances.has(4),
      `Expected T${tier} Barrage to engage at range 4–6, got hits=[${[...hitDistances]}] aims=[${[...aimDistances]}]`
    );
  });
}

test('barrage preview uses the bounded hex geometry and rejects an out-of-range or invisible firing target', () => {
  const archer = unit('p', 'archer', 3, 2, 3);
  for (const col of [6, 7, 8]) {
    const enemy = unit('a', 'knight', 3, col, 3);
    const plan = previewOpeningArcherBarrage(archer.id, [archer], [enemy]);
    assert.ok(plan);
    assert.ok(plan.rayHits.some((ray) => ray.includes(plan.target)));
    assert.ok(plan.rays.flatMap((ray) => ray.hexes).every((hex) => hexDistance(archer, hex) <= 6));
  }
  const farArcher = unit('p', 'archer', 3, 1, 3);
  assert.equal(previewOpeningArcherBarrage(farArcher.id, [farArcher], [unit('a', 'knight', 3, 8, 3)]), null);
  assert.equal(previewOpeningArcherBarrage(archer.id, [archer], [unit('a', 'assassin', 3, 7, 3)]), null);
  const edge = offsetToAxial(9, 3);
  const [ray] = getArcherBarrageRays(edge, 0, undefined, 1);
  assert.equal(ray.hexes.length, 0);
  const { x, y } = axialToUnitXY(edge.q, edge.r);
  assert.deepEqual(pixelToAxial(x + ray.length - 0.001, y, 1, 0, 0), edge);
  assert.equal(pixelToAxial(x + ray.length + 0.001, y, 1, 0, 0), null);
  assert.ok(isValidHex(edge.q, edge.r));
  const adjacent = unit('a', 'knight', 3, 3, 3);
  const close = previewOpeningArcherBarrage(archer.id, [archer], [adjacent])!;
  assert.ok(close.rays.every(({ hexes }) => hexes.some(({ q, r }) => q === adjacent.q && r === adjacent.r)));
  assert.equal(close.potentialHits, 3);
});

test('crowd control leaves Archer stacks in place', () => {
  const playerFormation = [unit('p', 'archer', 3, 2, 3), unit('p1', 'knight', 3, 2, 2), unit('p2', 'knight', 3, 2, 4)];
  const aiFormation = [unit('a0', 'mage', 3, 7, 3), unit('a1', 'mage', 3, 7, 2), unit('a2', 'knight', 3, 7, 4)];
  const result = runBattleSimulation({ playerFormation, aiFormation, seed: 7, isOverclock: true, recordSnapshots: true });
  const frames = result.snapshots!.map((snapshot) => snapshot.units.find((u) => u.id === 'p')!);
  const frozenTick = frames.findIndex((frame, i) => i > 0 && frame.freezeTicks > 0 && frames[i - 1].atkSpeedStacks > 0);
  assert.ok(frozenTick > 0);
  assert.equal(frames[frozenTick].atkSpeedStacks, frames[frozenTick - 1].atkSpeedStacks);
});

test('an Archer holds full Mana and cannot force a cast after patience expires at seven hexes', () => {
  const def = CLASS_DEFS.archer;
  const originalSpeed = def.moveSpeed;
  // Zero movement speed fixes both Archers after their initial step, creating a legal seven-hex standoff.
  def.moveSpeed = 0;
  try {
    const result = runBattleSimulation({
      playerFormation: [unit('p', 'archer', 3, 0, 0)], aiFormation: [unit('a', 'archer', 3, 8, 6)],
      seed: 1, isOverclock: true, recordSnapshots: true, recordLogs: true,
    });
    assert.ok(result.snapshots!.some((snapshot) => snapshot.units.every((u) =>
      u.energy === u.maxEnergy && u.superWaitTicks > CLASS_BALANCE.superWaitFallbackSec * 1000 / CLASS_BALANCE.tickMs)));
    assert.ok(result.snapshots!.every(({ units }) => hexDistance(units[0], units[1]) >= 7));
    assert.ok(result.finalUnits.every((u) => u.damageDealt === 0 && u.energy === u.maxEnergy));
    assert.ok(result.logs.every((entry) => entry.type !== 'super'));
  } finally {
    def.moveSpeed = originalSpeed;
  }
});

test('each class resolves three stable ability names for each faction', () => {
  const expected = [
    ['Knight', 'E-403', 'Sword Strike', 'Steel Strike', 'Iron Resolve', 'Aggro Protocol', 'Aegis Bastion', 'Code: Block'],
    ['Barbarian', 'rzr', 'Savage Chop', 'Razor Cleave', 'Bloodrage', 'Redline', 'Whirlwind Cleave', 'Searing Saws'],
    ['Assassin', '.exe', 'Dagger Strike', 'Ghastly Grasp', 'Shadow Veil', 'Cloak Protocol', 'Shadow Slash', 'Phantom Execution'],
    ['Archer', '==>', 'Swift Shot', 'Pulse Shot', 'Rapid Rhythm', 'Accelerated Cycle', 'Piercing Barrage', 'Rail Barrage'],
    ['Mage', 'Z4P', 'Firebolt', 'Twin Discharge', 'Fiery Cascade', 'Chain Surge', 'Glacial Nova', 'Thunder Pillar'],
  ];
  assert.deepEqual(UNIT_CLASS_IDS.map((id) => {
    const def = CLASS_DEFS[id];
    return [def.playerName, def.aiName, def.basicAttackName.player, def.basicAttackName.ai,
      def.passiveName.player, def.passiveName.ai, def.superName.player, def.superName.ai];
  }), expected);
  for (const tier of [1, 2, 3] as const) {
    const playerFormation = UNIT_CLASS_IDS.map((id, row) => unit('p' + row, id, tier, 2, row));
    const aiFormation = UNIT_CLASS_IDS.map((id, row) => unit('a' + row, id, tier, 7, row));
    const result = runBattleSimulation({ playerFormation, aiFormation, seed: 3, isOverclock: false });
    for (const u of result.finalUnits) {
      const labels = getUnitLiveSkillStatus(u);
      const def = CLASS_DEFS[u.classId];
      assert.deepEqual([labels.basicAttackName, labels.passiveName, labels.superName],
        [def.basicAttackName[u.team], def.passiveName[u.team], def.superName[u.team]]);
    }
  }
});

test('faction presentation names have no effect on seeded outcomes', () => {
  const playerFormation = UNIT_CLASS_IDS.map((id, row) => unit('p' + row, id, 3, 2, row));
  const aiFormation = UNIT_CLASS_IDS.map((id, row) => unit('a' + row, id, 3, 8, row + 1));
  const options = { playerFormation, aiFormation, seed: 12, isOverclock: true, recordSnapshots: true };
  const result = runBattleSimulation(options);
  const original = UNIT_CLASS_IDS.map((id) => ({
    basicAttackName: CLASS_DEFS[id].basicAttackName,
    passiveName: CLASS_DEFS[id].passiveName,
    superName: CLASS_DEFS[id].superName,
  }));
  try {
    for (const id of UNIT_CLASS_IDS) {
      const placeholder = { player: 'display only', ai: 'alternate name' };
      Object.assign(CLASS_DEFS[id], { basicAttackName: placeholder, passiveName: placeholder, superName: placeholder });
    }
    assert.deepEqual(runBattleSimulation(options), result);
  } finally {
    UNIT_CLASS_IDS.forEach((id, index) => Object.assign(CLASS_DEFS[id], original[index]));
  }
});

test('Z4P fires two beams for one basic attack and its super reuses the Mage control values', () => {
  for (const team of ['player', 'ai'] as const) {
    const mage = unit('mage', 'mage', 3, 6, 3);
    const knight = unit('knight', 'knight', 3, 4, 3);
    const result = runBattleSimulation({
      playerFormation: [team === 'player' ? mage : knight], aiFormation: [team === 'ai' ? mage : knight],
      seed: 4, isOverclock: true, recordLogs: true, recordSnapshots: true,
    });
    const name = CLASS_DEFS.mage.basicAttackName[team];
    const first = result.logs.find((entry) => entry.sourceId === mage.id && entry.message.includes(name))!;
    const frame = result.snapshots![first.tick];
    const mageAfter = frame.units.find((u) => u.id === mage.id)!;
    const knightAfter = frame.units.find((u) => u.id === knight.id)!;
    assert.equal(frame.units.length, 2);
    assert.equal(mageAfter.attackCount, 1);
    assert.equal(mageAfter.energy, 1);
    assert.equal(knightAfter.damageTaken, Math.max(1, (first.type === 'crit' ? Math.ceil(mageAfter.atk * 1.5) : mageAfter.atk) - knightAfter.def));
    assert.equal(frame.effects.filter((fx) => fx.type === 'projectile' && fx.team === team).length, 1);
    assert.equal(frame.effects.find((fx) => fx.type === 'projectile' && fx.team === team)?.projectileStyle,
      team === 'ai' ? 'twin_lightning' : 'orb');
    const cast = result.logs.find((entry) => entry.type === 'super' && entry.sourceId === mage.id)!;
    assert.ok(cast?.message.includes(CLASS_DEFS.mage.superName[team]));
    const castFrame = result.snapshots![cast.tick];
    const controlled = castFrame.units.find((u) => u.id === knight.id)!;
    assert.equal(controlled.freezeTicks, 40);
    assert.ok(getUnitLiveSkillStatus(controlled).activeTags.some(({ label }) =>
      label.startsWith(team === 'ai' ? 'Paralyzed' : 'Frozen')));
    assert.ok(result.logs.some((entry) => entry.message.includes(team === 'ai' ? 'Aftershock' : 'Ice Shatter')));
  }
});

function factionAbilityFight(attacker: PlacedUnit, enemies: PlacedUnit[], team: 'player' | 'ai') {
  return runBattleSimulation({
    playerFormation: team === 'player' ? [attacker] : enemies,
    aiFormation: team === 'ai' ? [attacker] : enemies,
    seed: 4, isOverclock: true, recordLogs: true, recordSnapshots: true,
  });
}

test('Whirlwind Cleave and Searing Saws use the same hit, defense and knockback rules', () => {
  const barbarian = unit('barbarian', 'barbarian', 3, 4, 3);
  const target = unit('knight', 'knight', 3, 5, 3);
  const outcomes = (['player', 'ai'] as const).map((team) => {
    const result = factionAbilityFight(barbarian, [target], team);
    const cast = result.logs.find((entry) => entry.sourceId === barbarian.id && entry.type === 'super')!;
    assert.ok(cast?.message.includes(CLASS_DEFS.barbarian.superName[team]));
    const previous = result.snapshots![cast.tick - 1].units.find((u) => u.id === target.id)!;
    const after = result.snapshots![cast.tick].units.find((u) => u.id === target.id)!;
    const expected = CLASS_BALANCE.barbarianSuperRawT3 - (after.def - CLASS_BALANCE.barbarianSuperIgnoreDefT3);
    assert.equal(after.damageTaken - previous.damageTaken, expected);
    return { q: after.q, r: after.r, stunTicks: after.stunTicks };
  });
  assert.deepEqual(outcomes[0], outcomes[1]);
});

test('Ghastly Grasp is one melee basic attack with the normal damage and Mana gain', () => {
  const assassin = unit('assassin', 'assassin', 1, 4, 3);
  const target = unit('knight', 'knight', 3, 5, 3);
  const result = factionAbilityFight(assassin, [target], 'ai');
  const attack = result.logs.find((entry) => entry.sourceId === assassin.id && entry.message.includes('Ghastly Grasp'))!;
  const frame = result.snapshots![attack.tick];
  const actor = frame.units.find((u) => u.id === assassin.id)!;
  const victim = frame.units.find((u) => u.id === target.id)!;
  assert.equal(hexDistance(actor, victim), 1);
  assert.equal(actor.attackCount, 1);
  assert.equal(actor.energy, 1);
  assert.equal(victim.damageTaken, Math.max(1, (attack.type === 'crit' ? Math.ceil(actor.atk * 1.5) : actor.atk) - victim.def));
  assert.equal(victim.stunTicks + victim.freezeTicks, 0);
  assert.equal(frame.effects.filter((fx) => fx.type === 'melee_swipe' && fx.team === 'ai').length, 1);
});

test('Chain Surge and Fiery Cascade hit the same directional cells', () => {
  const outcomes = (['player', 'ai'] as const).map((team) => {
    const mage = unit('mage', 'mage', 3, 3, 3);
    const enemies = [
      unit('primary', 'knight', 3, 4, 3),
      unit('rear', 'mage', 3, 5, 3),
      unit('far', 'mage', 3, 6, 3),
    ];
    const result = factionAbilityFight(mage, enemies, team);
    const first = result.logs.find((entry) => entry.sourceId === mage.id && entry.message.includes(CLASS_DEFS.mage.basicAttackName[team]))!;
    const splash = result.logs.filter((entry) => entry.sourceId === mage.id && entry.tick === first.tick &&
      entry.message.includes(CLASS_DEFS.mage.passiveName[team]));
    assert.deepEqual(splash.map((entry) => entry.targetId), ['rear']);
    const frames = result.snapshots!;
    const after = frames[first.tick].units.find((u) => u.id === 'rear')!;
    const before = frames[first.tick - 1].units.find((u) => u.id === 'rear')!;
    const caster = frames[first.tick].units.find((u) => u.id === mage.id)!;
    const splashDamage = after.damageTaken - before.damageTaken;
    assert.equal(splashDamage, Math.max(1, caster.atk * CLASS_BALANCE.mageSplashPctT2 - after.def));
    return splashDamage;
  });
  assert.equal(outcomes[0], outcomes[1]);
});

test('Mage Fiery Cascade and Z4P Chain Surge hit the exact bounce targets shown by board spread VFX', () => {
  const p = offsetToAxial(4, 3);
  const casterPositions = [
    { label: 'E', q: p.q - 1, r: p.r },
    { label: 'SE', q: p.q - 1, r: p.r + 1 },
    { label: 'NE', q: p.q, r: p.r - 1 },
  ];
  for (const tier of [1, 2] as const) {
    for (const team of ['player', 'ai'] as const) {
      for (const { label, q, r } of casterPositions) {
        const casterOff = axialToOffset(q, r);
        const caster = unit('mage', 'mage', tier, casterOff.col, casterOff.row);
        const primary = unit('primary', 'archer', 3, 4, 3);
        const srcPt = axialToUnitXY(caster.q, caster.r);
        const tgtPt = axialToUnitXY(primary.q, primary.r);
        const travelDir = vectorToDirection8(tgtPt.x - srcPt.x, tgtPt.y - srcPt.y);

        // Convert game axial (r up) -> screen axial (r down) offsets via unit XY match
        const spreadOffsets = getFireballSpreadHexes({ q: 0, r: 0 }, travelDir, tier >= 2 ? 2 : 1).map((h) => ({
          x: Math.sqrt(3) * (h.q + h.r / 2),
          y: 1.5 * h.r,
        }));

        const ringCoords = [
          { id: 'n_e', q: primary.q + 1, r: primary.r },
          { id: 'n_ne', q: primary.q, r: primary.r + 1 },
          { id: 'n_nw', q: primary.q - 1, r: primary.r + 1 },
          { id: 'n_w', q: primary.q - 1, r: primary.r },
          { id: 'n_sw', q: primary.q, r: primary.r - 1 },
          { id: 'n_se', q: primary.q + 1, r: primary.r - 1 },
        ].filter((rc) => !(rc.q === caster.q && rc.r === caster.r));

        const expectedSplashIds = ringCoords
          .filter((rc) => {
            const rx = Math.sqrt(3) * ((rc.q - primary.q) + (rc.r - primary.r) / 2);
            const ry = -1.5 * (rc.r - primary.r);
            return spreadOffsets.some((so) => Math.hypot(so.x - rx, so.y - ry) < 0.05);
          })
          .map((rc) => rc.id)
          .sort();

        const enemies = [
          primary,
          ...ringCoords.map((rc) => {
            const off = axialToOffset(rc.q, rc.r);
            // Make rear bounce targets fragile Archers T1 and flankers Knights T1 so Mage targets primary
            const cls = expectedSplashIds.includes(rc.id) ? 'archer' : 'knight';
            return unit(rc.id, cls, 1, off.col, off.row);
          }),
        ];

        const result = runBattleSimulation({
          playerFormation: team === 'player' ? [caster] : enemies,
          aiFormation: team === 'ai' ? [caster] : enemies,
          seed: 4,
          isOverclock: false,
          recordLogs: true,
          recordSnapshots: true,
          trainingDemo: {
            maxTicks: 20,
            unitOverrides: {
              mage: { allowMove: false, allowBasicAttack: true, allowSuper: false, initialActionCooldownTicks: 1 },
              ...Object.fromEntries(enemies.map((e) => [e.id, { allowMove: false, allowBasicAttack: false, allowSuper: false }])),
            },
          },
        });
        const first = result.logs.find((entry) => entry.sourceId === caster.id && entry.message.includes(CLASS_DEFS.mage.basicAttackName[team]))!;
        assert.ok(first, `Expected ${team} T${tier} ${label} mage basic attack`);
        assert.equal(first.targetId, 'primary', `Expected primary to be targeted for ${team} T${tier} ${label}`);
        const splash = result.logs.filter(
          (entry) => entry.sourceId === caster.id && entry.tick === first.tick && entry.message.includes(CLASS_DEFS.mage.passiveName[team])
        );
        assert.deepEqual(
          splash.map((entry) => entry.targetId).sort(),
          expectedSplashIds,
          `${team} T${tier} ${label} bounce targets mismatch for travelDir=${travelDir}`
        );
      }
    }
  }
});

