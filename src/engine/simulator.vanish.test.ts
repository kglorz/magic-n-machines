import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlaybackEndIndex, getPlaybackSnapshot } from '../components/battlePlayback';
import { predictFirstTarget } from '../components/targetingPreview';
import { COMBAT_RULES_VERSION, getDefaultPSOProfile } from './classes';
import { runGeneticAlgorithm } from './ga';
import { BATTLEFIELD_CONFIG, hexDistance, hexKey, hexNeighbors, offsetToAxial } from './hex';
import { runDualPSO } from './pso';
import { runBattleSimulation } from './simulator';
import type { BattleResult, PlacedUnit, Tier } from './types';

function unit(id: string, classId: PlacedUnit['classId'], tier: Tier, col: number, row: number): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

function fight(params: {
  player: PlacedUnit[];
  ai: PlacedUnit[];
  seed?: number;
  snapshots?: boolean;
  logs?: boolean;
  overclock?: boolean;
}): BattleResult {
  return runBattleSimulation({
    playerFormation: params.player,
    aiFormation: params.ai,
    playerWeights: getDefaultPSOProfile(),
    aiWeights: getDefaultPSOProfile(),
    seed: params.seed ?? 17,
    isOverclock: params.overclock ?? false,
    recordSnapshots: params.snapshots ?? true,
    recordLogs: params.logs ?? true,
  });
}

function unitAtTick(result: BattleResult, id: string, tick: number) {
  const snapshot = result.snapshots?.find((entry) => entry.tick === tick);
  assert.ok(snapshot, `missing snapshot at tick ${tick}`);
  const state = snapshot.units.find((entry) => entry.id === id);
  assert.ok(state, `missing unit ${id} at tick ${tick}`);
  return state;
}

for (const tier of [1, 2, 3] as const) {
  test(`T${tier} Assassin begins with the exact opening Vanish duration and zero Mana`, () => {
    const durationTicks = tier === 1 ? 20 : 40;
    const assassin = unit('p_assassin', 'assassin', tier, 2, 3);
    const result = fight({
      player: [assassin],
      ai: [unit('ai_knight', 'knight', 3, 6, 3)],
    });

    const start = unitAtTick(result, assassin.id, 0);
    assert.equal(start.energy, 0);
    assert.equal(start.initialVanishTicks, durationTicks);
    assert.equal(start.killVanishTicks, 0);
    assert.equal(start.vanishTicks, durationTicks);
    assert.equal(start.vanishBonusReady, tier >= 2);
    assert.ok(result.snapshots?.[0].effects.some((effect) => effect.type === 'aoe_ring'));
    assert.ok(result.logs.some((entry) => entry.tick === 0 && entry.sourceId === assassin.id));
    assert.equal(unitAtTick(result, assassin.id, durationTicks - 1).initialVanishTicks, 1);
    assert.equal(unitAtTick(result, assassin.id, durationTicks).initialVanishTicks, 0);
  });
}

test('basic attacks do not cancel opening invisibility, and its T2 ambush bonus is consumed once', () => {
  const assassinId = 'p_assassin';
  const result = fight({
    player: [unit(assassinId, 'assassin', 2, 2, 3)],
    ai: [unit('ai_knight', 'knight', 3, 6, 3)],
    seed: 5,
  });
  const firstAttack = result.snapshots?.find((snapshot) =>
    (snapshot.units.find((entry) => entry.id === assassinId)?.attackCount ?? 0) > 0
  );
  assert.ok(firstAttack, 'Assassin should perform a basic attack');
  const state = firstAttack.units.find((entry) => entry.id === assassinId)!;
  assert.ok(state.initialVanishTicks > 0, 'opening invisibility must survive a basic attack');
  assert.equal(state.vanishBonusReady, false, 'the first successful basic attack consumes the T2 bonus');
  assert.equal(state.vanishTicks, state.initialVanishTicks);
  const secondAttack = result.snapshots?.find((snapshot) =>
    snapshot.units.some((entry) => entry.id === assassinId && entry.attackCount === 2)
  );
  assert.ok(secondAttack);
  for (const [snapshot, multiplier] of [[firstAttack, 1.3], [secondAttack, 1]] as const) {
    const before = unitAtTick(result, assassinId, snapshot.tick - 1);
    const after = unitAtTick(result, assassinId, snapshot.tick);
    const target = unitAtTick(result, 'ai_knight', snapshot.tick - 1);
    const crit = result.logs.some((log) => log.tick === snapshot.tick && log.sourceId === assassinId && log.type === 'crit');
    const raw = crit ? Math.ceil(after.atk * 1.5) : after.atk;
    assert.equal(after.damageDealt - before.damageDealt, Math.max(1, raw * multiplier - target.def));
  }
});

test('invisible Assassins are skipped as direct targets but remain vulnerable to Mage splash', () => {
  const assassinId = 'ai_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 4),
      unit('player_1', 'assassin', 2, 1, 2),
      unit('player_2', 'mage', 3, 1, 0),
      unit('player_3', 'knight', 3, 2, 6),
    ],
    ai: [
      unit('ai_0', 'assassin', 3, 6, 1),
      unit('ai_1', 'barbarian', 3, 7, 0),
      unit('ai_2', 'archer', 1, 6, 6),
      unit('ai_3', 'archer', 1, 7, 5),
    ],
    seed: 5,
  });

  const splash = result.logs.find((log) => log.targetId === assassinId && log.message.includes('(Splash)'));
  assert.ok(splash?.sourceId);
  assert.ok(unitAtTick(result, assassinId, splash.tick).initialVanishTicks > 0);
  assert.ok(unitAtTick(result, assassinId, splash.tick).damageTaken > 0);
  assert.notEqual(unitAtTick(result, splash.sourceId, splash.tick).targetId, assassinId);
});

test('kill-triggered Vanish activates on kills and is independently cancelled by a later basic attack', () => {
  const assassinId = 'player_0';
  const result = fight({
    player: [
      unit(assassinId, 'assassin', 3, 2, 3),
      unit('player_1', 'assassin', 2, 0, 3),
      unit('player_2', 'mage', 3, 2, 5),
      unit('player_3', 'knight', 3, 1, 6),
    ],
    ai: [
      unit('ai_0', 'assassin', 3, 6, 3),
      unit('ai_1', 'barbarian', 3, 7, 6),
      unit('ai_2', 'archer', 1, 7, 2),
      unit('ai_3', 'assassin', 1, 6, 6),
    ],
    seed: 1,
  });
  const cancellation = result.logs.find((log) => log.tick === 61 && log.sourceId === assassinId &&
    log.message.includes('loses kill-triggered invisibility after basic attack'));
  assert.ok(cancellation);
  const before = unitAtTick(result, assassinId, cancellation.tick - 1);
  const after = unitAtTick(result, assassinId, cancellation.tick);
  assert.ok(before.killVanishTicks > 1);
  assert.equal(after.killVanishTicks, 0);
  assert.equal(after.attackCount, before.attackCount + 1);
});

test('Shadow Slash cancels kill Vanish and preserves opening Vanish and Ambush', () => {
  const assassinId = 'player_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 3),
      unit('player_1', 'assassin', 2, 2, 5),
      unit('player_2', 'archer', 3, 2, 2),
      unit('player_3', 'barbarian', 3, 1, 5),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 6),
      unit('ai_1', 'mage', 3, 8, 2),
      unit('ai_2', 'archer', 1, 6, 3),
      unit('ai_3', 'archer', 1, 7, 3),
    ],
    seed: 14,
  });
  const cast = result.logs.find((log) => log.type === 'super' && log.sourceId === assassinId);
  assert.ok(cast?.shadowSlash);
  assert.ok(cast.tick < 40);
  const before = unitAtTick(result, assassinId, cast.tick - 1);
  const after = unitAtTick(result, assassinId, cast.tick);
  assert.ok(before.killVanishTicks > 1);
  assert.equal(before.energy, before.maxEnergy);
  assert.equal(after.initialVanishTicks, before.initialVanishTicks - 1);
  assert.ok(result.logs.some((log) => log.tick === cast.tick && log.message.includes('loses kill-triggered invisibility after Shadow Slash')));
  assert.equal(cast.shadowSlash.vanishTriggered, false);
  assert.equal(after.killVanishTicks, 0);
  assert.equal(after.energy, 0);
  assert.equal(after.vanishBonusReady, true);

  const openingExpiry = unitAtTick(result, assassinId, 40);
  assert.equal(openingExpiry.initialVanishTicks, 0);
  assert.equal(openingExpiry.vanishTicks, 0);
  for (const snapshot of result.snapshots!) {
    assert.ok(snapshot.units.every((entry) => entry.vanishTicks === Math.max(entry.initialVanishTicks, entry.killVanishTicks)));
  }
  assert.ok(result.finalUnits.every((entry) => entry.vanishTicks === 0 && !entry.vanishBonusReady));
});

test('kill Vanish expires on its own timer and leaves ambush ready', () => {
  const assassinId = 'player_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 6),
      unit('player_1', 'assassin', 2, 2, 4),
      unit('player_2', 'archer', 3, 0, 5),
      unit('player_3', 'knight', 3, 2, 0),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 0),
      unit('ai_1', 'barbarian', 3, 8, 0),
      unit('ai_2', 'archer', 1, 6, 2),
      unit('ai_3', 'archer', 1, 8, 6),
    ],
    seed: 23,
  });
  const activation = result.logs.find((log) => log.sourceId === assassinId && log.message.includes('activates kill-triggered'));
  const expiry = result.logs.find((log) => log.sourceId === assassinId && log.message.includes('kill-triggered invisibility ends'));
  assert.ok(activation && expiry);
  assert.ok(activation.tick < 40);
  assert.equal(unitAtTick(result, assassinId, 40).killVanishTicks, activation.tick);
  assert.equal(expiry.tick - activation.tick, 40);
  const before = unitAtTick(result, assassinId, expiry.tick - 1);
  const after = unitAtTick(result, assassinId, expiry.tick);
  assert.equal(before.killVanishTicks, 1);
  assert.equal(after.killVanishTicks, 0);
  assert.equal(after.vanishBonusReady, true);
});

test('enemies drop a direct target as soon as its kill Vanish activates', () => {
  const assassinId = 'player_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 1),
      unit('player_1', 'assassin', 2, 0, 4),
      unit('player_2', 'archer', 3, 2, 2),
      unit('player_3', 'barbarian', 3, 0, 3),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 4),
      unit('ai_1', 'mage', 3, 8, 1),
      unit('ai_2', 'archer', 1, 7, 4),
      unit('ai_3', 'archer', 1, 8, 3),
    ],
    seed: 2,
  });
  const activation = result.logs.find((log) => log.tick === 52 && log.sourceId === assassinId && log.message.includes('activates kill-triggered'));
  assert.ok(activation);
  const { tick } = activation;
  const before = result.snapshots?.[tick - 1].units ?? [];
  const after = result.snapshots?.[tick].units ?? [];
  assert.equal(unitAtTick(result, assassinId, tick - 1).vanishTicks, 0);
  assert.equal(unitAtTick(result, assassinId, tick).killVanishTicks, 40);
  const survivingPursuers = before.filter((entry) => entry.team === 'ai' && entry.targetId === assassinId &&
    after.some((candidate) => candidate.id === entry.id && candidate.alive));
  assert.ok(survivingPursuers.length > 0);
  assert.ok(after.every((entry) => !entry.alive || entry.team !== 'ai' || entry.targetId !== assassinId));
});

function fightAgainstAssassins(seed: number, snapshots = true, logs = true) {
  return fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 1),
      unit('player_1', 'assassin', 2, 0, 0),
      unit('player_2', 'mage', 3, 1, 6),
      unit('player_3', 'knight', 3, 2, 5),
    ],
    ai: [
      unit('ai_0', 'assassin', 3, 6, 1),
      unit('ai_1', 'barbarian', 3, 7, 1),
      unit('ai_2', 'archer', 1, 8, 2),
      unit('ai_3', 'archer', 1, 7, 2),
    ],
    seed, snapshots, logs,
  });
}

test('Shadow Slash skips an invisible enemy within blink range', () => {
  const result = fightAgainstAssassins(1);
  const invisibleId = 'ai_0';
  const cast = result.logs.find((log) => log.sourceId === 'player_0' && log.shadowSlash);
  assert.ok(cast?.shadowSlash);
  const before = unitAtTick(result, invisibleId, cast.tick - 1);
  const after = unitAtTick(result, invisibleId, cast.tick);
  assert.ok(before.vanishTicks > 1 && after.vanishTicks > 0);
  assert.ok(hexDistance(before, cast.shadowSlash.origin) <= 5);
  assert.deepEqual(cast.shadowSlash.clones.map((clone) => [clone.targetId, clone.targetDistance]), [['ai_1', 1], ['ai_2', 1]]);
});

test('a blocked landing leaves full Mana available and the Assassin can still attack', () => {
  const assassin = unit('p_0', 'assassin', 3, 1, 0);
  const ally = unit('p_1', 'knight', 3, 0, 1);
  const enemy = unit('a_0', 'knight', 3, 0, 0);
  const result = fight({ player: [assassin, ally], ai: [enemy], seed: 1 });
  const charged = result.snapshots!.find((snapshot) => snapshot.units.some((entry) => entry.id === assassin.id && entry.energy === 3));
  assert.ok(charged);
  const target = unitAtTick(result, enemy.id, charged.tick);
  const openNeighbors = hexNeighbors(target.q, target.r).filter((hex) =>
    !charged.units.some((entry) => entry.alive && entry.q === hex.q && entry.r === hex.r));
  assert.deepEqual(openNeighbors, []);
  const before = unitAtTick(result, assassin.id, charged.tick);
  const nextAttack = result.snapshots!.find((snapshot) => snapshot.units.some((entry) => entry.id === assassin.id && entry.attackCount > before.attackCount));
  assert.ok(nextAttack);
  assert.equal(unitAtTick(result, assassin.id, nextAttack.tick).energy, 3);
  assert.ok(!result.logs.some((entry) => entry.sourceId === assassin.id && entry.type === 'super'));
});

test('three simultaneous Shadow Slash strikes reserve distinct landings, relocate by HP removed, and refund once', () => {
  const result = fightAgainstAssassins(5);
  const log = result.logs.find((entry) => entry.sourceId === 'player_0' && entry.shadowSlash?.clones.filter((clone) => clone.killed).length === 2);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const before = unitAtTick(result, cast.assassinId, log.tick - 1);
  const after = unitAtTick(result, cast.assassinId, log.tick);
  assert.equal(cast.clones.length, 3);
  assert.equal(cast.criticalChance, 0.30);
  assert.deepEqual(cast.clones.map((clone) => clone.targetDistance), [5, 3, 1]);
  assert.equal(new Set(cast.clones.map(({ landingHex }) => hexKey(landingHex.q, landingHex.r))).size, 3);
  for (const clone of cast.clones) {
    assert.equal(hexDistance(cast.origin, clone.targetHex), clone.targetDistance);
    assert.equal(hexDistance(clone.landingHex, clone.targetHex), 1);
    assert.notDeepEqual(clone.landingHex, cast.origin);
  }
  assert.deepEqual(cast.clones.map((clone) => clone.critical), [true, false, true]);
  assert.equal(cast.winningCloneIndex, 1);
  assert.deepEqual(cast.clones.map((clone) => Math.round(clone.actualHPDamage * 10) / 10), [1.3, 12, 6.2]);
  assert.deepEqual(cast.finalPosition, cast.clones[cast.winningCloneIndex].landingHex);
  assert.deepEqual({ q: after.q, r: after.r }, cast.finalPosition);
  assert.equal(after.id, before.id);
  assert.equal(after.facingDir, cast.clones[cast.winningCloneIndex].facingDir);
  assert.equal(after.hp, before.hp);
  assert.equal(after.atk, before.atk);
  assert.equal(after.tier, before.tier);
  assert.equal(after.attackCount, before.attackCount);
  assert.equal(after.kills - before.kills, 2);
  assert.equal(after.energy, 1);
  assert.equal(cast.manaRefund, 1);
  assert.equal(cast.vanishTriggered, true);
  assert.equal(after.killVanishTicks, 40);
  assert.equal(after.vanishBonusReady, true);
  const events = result.logs.filter((entry) => entry.sourceId === after.id && entry.tick === log.tick);
  assert.equal(events.filter((entry) => entry.type === 'kill').length, 2);
  assert.ok(events.at(-1)?.message.includes('activates kill-triggered Vanish'));
  assert.equal(events.filter((entry) => entry.message.includes('activates kill-triggered Vanish')).length, 1);
  assert.deepEqual(result.snapshots![log.tick].effects.find((effect) => effect.shadowSlash?.assassinId === after.id)?.shadowSlash, cast);
  assert.ok(result.snapshots!.every((snapshot) => snapshot.units.length === 8));
  const headless = fightAgainstAssassins(5, false, false);
  assert.deepEqual(headless, { ...result, logs: [], snapshots: undefined });
});

test('a fully absorbed critical strike loses to a clone that removed HP', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 0), unit('player_1', 'assassin', 2, 0, 2),
      unit('player_2', 'archer', 3, 2, 6), unit('player_3', 'knight', 3, 2, 4),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 6), unit('ai_1', 'barbarian', 3, 7, 2),
      unit('ai_2', 'archer', 1, 6, 1), unit('ai_3', 'archer', 1, 8, 4),
    ],
    seed: 3,
  });
  const log = result.logs.find((entry) => entry.tick === 102 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const [shielded, winner] = cast.clones;
  assert.ok(unitAtTick(result, shielded.targetId, log.tick - 1).shield > 0);
  assert.equal(shielded.critical, true);
  assert.equal(shielded.actualHPDamage, 0);
  assert.ok(shielded.targetDistance > winner.targetDistance);
  assert.ok(winner.actualHPDamage > 0 && winner.killed);
  assert.equal(cast.winningCloneIndex, 1);
  assert.deepEqual(cast.finalPosition, winner.landingHex);
});

test('Shadow Slash takes the three furthest eligible enemies and orders equal distances by ID', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 0, 2), unit('player_1', 'knight', 3, 0, 3),
      unit('player_2', 'barbarian', 3, 1, 1), unit('player_3', 'assassin', 1, 1, 6),
      unit('player_4', 'knight', 3, 0, 5), unit('player_5', 'archer', 2, 1, 0),
    ],
    ai: [
      unit('ai_0', 'knight', 2, 8, 6), unit('ai_1', 'barbarian', 3, 6, 4), unit('ai_2', 'archer', 2, 6, 1),
      unit('ai_3', 'mage', 2, 6, 6), unit('ai_4', 'knight', 2, 7, 6), unit('ai_5', 'knight', 1, 7, 1),
    ],
    seed: 6, overclock: true,
  });
  const log = result.logs.find((entry) => entry.tick === 79 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  assert.equal(cast.availableTargets, 4);
  assert.deepEqual(cast.clones.map(({ targetId, targetDistance }) => [targetId, targetDistance]), [['ai_0', 3], ['ai_4', 2], ['ai_5', 2]]);
  const previous = result.snapshots![log.tick - 1];
  assert.ok(previous.units.find(({ id }) => id === 'ai_3')?.alive);
  assert.ok(previous.units.filter(({ id }) => id === 'ai_1' || id === 'ai_2').every(({ alive }) => !alive));
  for (const clone of cast.clones) {
    const target = unitAtTick(result, clone.targetId, log.tick - 1);
    assert.ok(!previous.units.some((unit) => unit.alive && unit.q === clone.landingHex.q && unit.r === clone.landingHex.r));
    const raw = 12 + (target.maxHp - target.hp) * 0.1;
    const damage = clone.critical ? Math.ceil(raw * 1.5) : raw;
    const expected = Math.min(target.hp, Math.max(0, Math.max(1, damage - Math.max(0, target.def - 3)) - target.shield));
    assert.ok(Math.abs(clone.actualHPDamage - expected) < 1e-9);
  }
});

test('a visible enemy six hexes from the cast origin is outside Shadow Slash range', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 5), unit('player_1', 'mage', 3, 0, 5), unit('player_2', 'mage', 3, 1, 3),
      unit('player_3', 'knight', 3, 1, 2), unit('player_4', 'mage', 3, 0, 0), unit('player_5', 'knight', 3, 1, 1),
    ],
    ai: [
      unit('ai_0', 'assassin', 3, 6, 2), unit('ai_1', 'knight', 3, 6, 3), unit('ai_2', 'assassin', 3, 8, 1),
      unit('ai_3', 'mage', 3, 7, 4), unit('ai_4', 'knight', 3, 6, 6), unit('ai_5', 'knight', 3, 8, 0),
    ],
    seed: 41, overclock: true,
  });
  const log = result.logs.find((entry) => entry.tick === 95 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const outside = unitAtTick(result, 'ai_4', log.tick);
  assert.ok(outside.alive && outside.vanishTicks === 0);
  assert.equal(hexDistance(outside, cast.origin), 6);
  assert.equal(cast.availableTargets, 3);
  assert.deepEqual(cast.clones.map(({ targetId, targetDistance }) => [targetId, targetDistance]), [['ai_0', 5], ['ai_5', 5], ['ai_1', 4]]);
});

test('a blocked enemy is skipped when another enemy has a free landing', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 1, 1), unit('player_1', 'assassin', 1, 0, 5), unit('player_2', 'barbarian', 2, 0, 0),
      unit('player_3', 'knight', 1, 2, 2), unit('player_4', 'knight', 1, 0, 4), unit('player_5', 'knight', 1, 2, 5),
    ],
    ai: [
      unit('ai_0', 'archer', 1, 6, 1), unit('ai_1', 'assassin', 1, 8, 2), unit('ai_2', 'knight', 1, 8, 1),
      unit('ai_3', 'archer', 2, 7, 4), unit('ai_4', 'knight', 3, 7, 2), unit('ai_5', 'mage', 2, 7, 0),
    ],
    seed: 50, overclock: true,
  });
  const log = result.logs.find((entry) => entry.tick === 150 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const blocked = unitAtTick(result, 'ai_4', log.tick - 1);
  assert.ok(blocked.alive);
  assert.equal(hexDistance(blocked, cast.origin), 1);
  const occupied = result.snapshots![log.tick - 1].units.filter((unit) => unit.alive && unit.id !== cast.assassinId);
  assert.ok(hexNeighbors(blocked.q, blocked.r).every((hex) =>
    hexKey(hex.q, hex.r) === hexKey(cast.origin.q, cast.origin.r) || occupied.some((unit) => unit.q === hex.q && unit.r === hex.r)));
  assert.equal(cast.availableTargets, 1);
  assert.deepEqual(cast.clones.map(({ targetId }) => targetId), ['ai_2']);
});

test('all shielded Shadow Slash strikes relocate to the first clone without granting Mana or Vanish', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 1), unit('player_1', 'barbarian', 3, 1, 2),
      unit('player_2', 'assassin', 3, 1, 5), unit('player_3', 'archer', 3, 2, 4),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 8, 4), unit('ai_1', 'assassin', 3, 6, 1),
      unit('ai_2', 'barbarian', 3, 7, 6), unit('ai_3', 'barbarian', 3, 8, 5),
    ],
    seed: 13, overclock: true,
  });
  const log = result.logs.find((entry) => entry.tick === 66 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  assert.equal(cast.criticalChance, 0.35);
  assert.deepEqual(cast.clones.map(({ targetDistance, actualHPDamage }) => [targetDistance, actualHPDamage]), [[2, 0], [1, 0]]);
  assert.equal(cast.winningCloneIndex, 0);
  assert.deepEqual(cast.finalPosition, cast.clones[0].landingHex);
  assert.equal(cast.manaRefund, 0);
  assert.equal(cast.vanishTriggered, false);
  const after = unitAtTick(result, cast.assassinId, log.tick);
  assert.equal(after.energy, 0);
  assert.equal(after.killVanishTicks, 0);
});

test('an equal-damage, equal-distance tie uses target ID even when only the other clone kills', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 0, 1), unit('player_1', 'knight', 2, 1, 0),
      unit('player_2', 'barbarian', 1, 0, 5), unit('player_3', 'archer', 2, 2, 6),
      unit('player_4', 'archer', 1, 1, 4), unit('player_5', 'knight', 3, 1, 5),
    ],
    ai: [
      unit('ai_0', 'assassin', 2, 6, 0), unit('ai_1', 'archer', 3, 6, 6), unit('ai_2', 'mage', 3, 7, 4),
      unit('ai_3', 'knight', 2, 8, 5), unit('ai_4', 'knight', 1, 8, 2), unit('ai_5', 'archer', 3, 7, 3),
    ],
    seed: 48, overclock: true,
  });
  const log = result.logs.find((entry) => entry.tick === 95 && entry.sourceId === 'player_0' && entry.shadowSlash);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  assert.deepEqual(cast.clones.slice(0, 2).map(({ targetId, targetDistance, actualHPDamage, killed }) =>
    [targetId, targetDistance, actualHPDamage, killed]), [['ai_3', 3, 11, false], ['ai_5', 3, 11, true]]);
  assert.equal(cast.winningCloneIndex, 0);
});

test('the terminal clone animation advances without advancing combat state or changing unit counts', () => {
  const result = fightAgainstAssassins(5);
  const cast = result.logs.find((entry) => entry.shadowSlash);
  assert.ok(cast?.shadowSlash);
  const snapshots = result.snapshots!.slice(0, cast.tick + 1);
  const last = snapshots[cast.tick];
  const displayEnd = getPlaybackEndIndex(snapshots, false);
  assert.equal(displayEnd, cast.tick + 7);
  assert.equal(getPlaybackEndIndex(snapshots, true), cast.tick);
  const finalFrame = getPlaybackSnapshot(snapshots, displayEnd);
  assert.ok(finalFrame);
  assert.equal(finalFrame.tick, last.tick);
  assert.equal(finalFrame.elapsedMs, last.elapsedMs);
  assert.equal(finalFrame.units, last.units);
  assert.equal(finalFrame.effects.find((effect) => effect.shadowSlash?.assassinId === cast.sourceId)?.ttlTicks, 1);
  assert.equal(last.effects.find((effect) => effect.shadowSlash?.assassinId === cast.sourceId)?.ttlTicks, 8);
});

test('invisible Assassins can take area damage and collision stuns', () => {
  const assassinId = 'player_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 6),
      unit('player_1', 'assassin', 2, 0, 3),
      unit('player_2', 'archer', 3, 1, 1),
      unit('player_3', 'knight', 3, 1, 2),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 5),
      unit('ai_1', 'barbarian', 3, 6, 4),
      unit('ai_2', 'archer', 1, 6, 1),
      unit('ai_3', 'archer', 1, 8, 2),
    ],
    seed: 24,
  });
  const stun = result.logs.find((log) => log.targetId === assassinId && log.message.includes('collided'));
  assert.ok(stun);
  const before = unitAtTick(result, assassinId, stun.tick - 1);
  const after = unitAtTick(result, assassinId, stun.tick);
  assert.ok(after.vanishTicks > 0);
  assert.ok(after.stunTicks > 0);
  assert.ok(after.hp < before.hp);
});

test('Provocation skips an invisible Assassin within taunt range', () => {
  const assassinId = 'player_0';
  const knightId = 'ai_0';
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 2, 3),
      unit('player_1', 'assassin', 2, 2, 5),
      unit('player_2', 'archer', 3, 2, 2),
      unit('player_3', 'barbarian', 3, 1, 5),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 6),
      unit('ai_1', 'mage', 3, 8, 2),
      unit('ai_2', 'archer', 1, 6, 3),
      unit('ai_3', 'archer', 1, 7, 3),
    ],
    seed: 8,
  });
  const taunt = result.logs.find((log) => log.tick === 81 && log.sourceId === knightId && log.message.includes('provokes'));
  assert.ok(taunt);
  const assassin = unitAtTick(result, assassinId, taunt.tick);
  const knight = unitAtTick(result, knightId, taunt.tick);
  assert.ok(hexDistance(assassin, knight) <= 2);
  assert.ok(assassin.vanishTicks > 0);
  assert.equal(assassin.tauntTicks, 0);
  assert.ok(result.snapshots?.[taunt.tick].units.some((entry) => entry.tauntSourceId === knightId));
});

test('the opening preview and combat both prioritize a reachable backline target', () => {
  const player = [unit('p_assassin', 'assassin', 2, 2, 3)];
  const ai = [
    unit('ai_knight', 'knight', 3, 6, 3),
    unit('ai_archer', 'archer', 1, 8, 3),
    unit('ai_assassin', 'assassin', 3, 6, 4),
  ];
  const prediction = predictFirstTarget('p_assassin', player, ai);
  const result = fight({ player, ai });
  assert.equal(prediction?.targetId, 'ai_archer');
  assert.equal(unitAtTick(result, 'p_assassin', 1).targetId, prediction?.targetId);
  assert.equal(unitAtTick(result, 'ai_assassin', 1).targetId, null);
});

test('identical seeds produce identical Vanish states, logs, and outcomes', () => {
  const params = {
    player: [unit('p_assassin', 'assassin', 3, 2, 3)],
    ai: [unit('ai_knight', 'knight', 3, 6, 3)],
    seed: 90210,
    snapshots: true,
  };
  const first = fight(params);
  const second = fight(params);
  assert.equal(first.winner, second.winner);
  assert.equal(first.ticks, second.ticks);
  assert.deepEqual(first.logs, second.logs);
  assert.deepEqual(first.snapshots, second.snapshots);
  const headless = fight({ ...params, snapshots: false, logs: false });
  assert.deepEqual(headless, { ...first, snapshots: undefined, logs: [] });
});

test('Sudden Death starts after 30 seconds and drains exactly 1 HP per tick', () => {
  const playerId = 'p_knight';
  const result = fight({
    player: [unit(playerId, 'knight', 3, 2, 3)],
    ai: [unit('ai_knight', 'knight', 3, 6, 3)],
  });
  const normalEnd = unitAtTick(result, playerId, 600);
  const suddenDeath = unitAtTick(result, playerId, 601);
  assert.equal(result.snapshots?.[600].isSuddenDeath, false);
  assert.equal(result.snapshots?.[601].isSuddenDeath, true);
  assert.equal(suddenDeath.hp, normalEnd.hp - 1);
  assert.equal(suddenDeath.shield, normalEnd.shield);
  assert.equal(suddenDeath.attackCount, normalEnd.attackCount);
  assert.equal(result.fitnessSnapshot.player.remainingHp, normalEnd.hp);
});

test('Tier 3 Assassins stop casting during Sudden Death', () => {
  const result = fight({
    player: [
      unit('player_0', 'assassin', 3, 0, 2), unit('player_1', 'assassin', 3, 1, 3), unit('player_2', 'barbarian', 3, 1, 2),
      unit('player_3', 'knight', 3, 2, 0), unit('player_4', 'knight', 3, 1, 0), unit('player_5', 'knight', 3, 0, 3),
    ],
    ai: [
      unit('ai_0', 'archer', 3, 8, 5), unit('ai_1', 'knight', 3, 7, 3), unit('ai_2', 'archer', 3, 8, 1),
      unit('ai_3', 'knight', 3, 6, 5), unit('ai_4', 'assassin', 3, 6, 1), unit('ai_5', 'knight', 3, 8, 4),
    ],
    seed: 11, overclock: true,
  });
  assert.ok(result.ticks > 600);
  const casts = result.logs.filter((entry) => entry.shadowSlash);
  assert.ok(casts.length > 0);
  assert.ok(casts.every(({ tick }) => tick <= 600));
});

test('seeded GA and dual PSO return the same results against a fixed clock', (context) => {
  context.mock.method(performance, 'now', () => 0);
  const weights = getDefaultPSOProfile();
  weights.mage.w_splash = 0.82;
  const player = [unit('p_assassin', 'assassin', 3, 2, 3), unit('p_archer', 'archer', 1, 1, 4)];
  const ai = [unit('ai_assassin', 'assassin', 3, 6, 3), unit('ai_knight', 'knight', 1, 6, 4)];
  const historicalBattle = {
    epoch: 1, year: 3, playerFormation: player, aiFormation: ai, playerWeights: weights, aiWeights: weights,
    winner: 'player' as const, seed: 90210, durationMs: 5000,
    playerRemainingHpPct: 0.5, aiRemainingHpPct: 0, playerSurvivors: 1, aiSurvivors: 0,
    rulesVersion: COMBAT_RULES_VERSION - 1, battlefieldVersion: BATTLEFIELD_CONFIG.version,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
  };
  const ga = () => runGeneticAlgorithm({
    epoch: 1, year: 3, spaceCap: 2, valorCap: 5, difficulty: 'easy',
    currentEpochLogs: [historicalBattle], trainingHistory: [], aiWeights: weights, seed: 90210,
  });
  const formation = ga();
  assert.ok(formation.battlesSimulated > 0);
  assert.deepEqual(ga(), formation);

  const pso = () => runDualPSO({
    playerFormation: player,
    aiFormation: ai,
    previousAiWeights: weights, previousPlayerWeights: weights,
    autoTunePlayer: true, difficulty: 'normal', isOverclock: false, seed: 90210,
  });
  const optimized = pso();
  assert.ok(optimized.battlesSimulated > 0);
  assert.ok(optimized.validationSeeds > 0);
  assert.deepEqual(optimized.aiWeights.mage, weights.mage);
  assert.deepEqual(optimized.playerWeights.mage, weights.mage);
  assert.deepEqual(pso(), optimized);
});

