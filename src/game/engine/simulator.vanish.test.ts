import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlaybackEndIndex, getPlaybackSnapshot } from '../components/battlePlayback';
import { predictFirstTarget } from '../components/targetingPreview';
import { CLASS_BALANCE, CLASS_DEFS, COMBAT_RULES_VERSION, getDefaultPSOProfile } from './classes';
import { runGeneticAlgorithm } from './ga';
import { BATTLEFIELD_CONFIG, hexDistance, hexKey, hexNeighbors, offsetToAxial } from './hex';
import { runDualPSO } from './pso';
import { runBattleSimulation, type TrainingDemoUnitOverride } from './simulator';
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

function stagedFight(player: PlacedUnit[], ai: PlacedUnit[], overrides: Record<string, TrainingDemoUnitOverride>,
  seed = 3, maxTicks = 70, snapshots = true, logs = true) {
  const weights = getDefaultPSOProfile();
  weights.assassin.p_shadowSlash = 0;
  weights.barbarian.p_cleave = 0;
  return runBattleSimulation({
    playerFormation: player, aiFormation: ai, seed, isOverclock: false, playerWeights: weights, aiWeights: weights,
    recordSnapshots: snapshots, recordLogs: logs,
    trainingDemo: { maxTicks, unitOverrides: Object.fromEntries([...player, ...ai].map(({ id }) => [id, {
      allowMove: false, allowBasicAttack: false, allowSuper: false, ...overrides[id],
    }])) },
  });
}

const chargedAssassin = { energy: 5, allowSuper: true, initialActionCooldownTicks: 3 };

for (const tier of [1, 2, 3] as const) {
  test(`T${tier} Assassin begins with the exact opening Vanish duration and zero Mana`, () => {
    const durationTicks = Math.round(
      (tier === 1 ? CLASS_BALANCE.assassinOpenStealthSecT1 : CLASS_BALANCE.assassinOpenStealthSecT2) * 20
    );
    const assassin = unit('p_assassin', 'assassin', tier, 2, 3);
    const result = stagedFight([assassin], [unit('ai_knight', 'knight', 3, 3, 3)],
      { [assassin.id]: { allowBasicAttack: true, initialActionCooldownTicks: durationTicks + 4 } });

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
    const effects = result.snapshots!.flatMap((snapshot) => snapshot.effects);
    assert.equal(new Set(effects.filter((effect) => effect.type === 'stealth_end').map((effect) => effect.id)).size, 1);
    assert.ok(result.logs.some((entry) => entry.tick > durationTicks && entry.targetId === 'ai_knight'));
  });
}

test('the first basic hit reveals after damage and consumes its T2 Ambush bonus once', () => {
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
  assert.equal(state.initialVanishTicks, 0);
  assert.equal(state.vanishBonusReady, false, 'the first successful basic attack consumes the T2 bonus');
  assert.equal(state.vanishTicks, 0);
  const events = result.logs.filter((entry) => entry.tick === firstAttack.tick && entry.sourceId === assassinId);
  assert.ok(events[0].type === 'attack' || events[0].type === 'crit');
  assert.match(events[1].message, /initial invisibility ends after a hit/);
  assert.ok(firstAttack.effects.some((effect) => effect.type === 'stealth_end' && effect.sourceId === assassinId));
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
    const expected = Math.max(1, raw * multiplier - target.def);
    assert.ok(Math.abs((after.damageDealt - before.damageDealt) - expected) < 1e-9);
  }
});

test('a fully absorbed basic hit reveals and spends the opening Ambush', () => {
  const result = stagedFight([unit('assassin', 'assassin', 2, 2, 3)], [unit('shield', 'knight', 3, 3, 3)], {
    assassin: { allowBasicAttack: true, initialActionCooldownTicks: 3 },
    shield: { energy: 5, allowSuper: true, initialActionCooldownTicks: 1 },
  });
  const before = unitAtTick(result, 'shield', 2);
  const hit = unitAtTick(result, 'shield', 3);
  assert.equal(hit.hp, before.hp);
  assert.ok(hit.shield < before.shield);
  const assassin = unitAtTick(result, 'assassin', 3);
  assert.equal(assassin.initialVanishTicks, 0);
  assert.equal(assassin.vanishBonusReady, false);
});

for (const tier of [1, 2] as const) {
  test(`T${tier} single Shadow Slash reveals on resolution and a kill preserves fresh stealth`, () => {
    for (const hp of [150, 1]) {
      const result = stagedFight([unit('assassin', 'assassin', tier, 2, 3)],
        [unit('victim', 'mage', 1, 5, 3), unit('reserve', 'archer', 1, 9, 6)],
        { assassin: chargedAssassin, victim: { hp, maxHp: 150, def: 0 } });
      const cast = result.logs.find((log) => log.type === 'super' && log.sourceId === 'assassin')!;
      assert.ok(cast);
      const assassin = unitAtTick(result, 'assassin', cast.tick);
      assert.equal(assassin.initialVanishTicks, 0);
      assert.equal(assassin.killVanishTicks, hp === 1 ? (tier === 1 ? 20 : 30) : 0);
      assert.equal(assassin.vanishBonusReady, tier === 2);
      assert.equal(result.snapshots![cast.tick].effects.some((effect) => effect.type === 'stealth_end'), hp !== 1);
    }
  });
}

test('revealing on a movement tick rescales cooldown unless a kill preserves the speed boost', () => {
  for (const hp of [150, 1]) {
    const result = stagedFight([unit('assassin', 'assassin', 2, 2, 3)],
      [unit('victim', 'mage', 1, 4, 3), unit('reserve', 'knight', 1, 9, 6)],
      { assassin: { allowMove: true, allowBasicAttack: true }, victim: { maxHp: 150, hp } });
    const snapshot = result.snapshots!.find((snap) => snap.units.some((entry) => entry.id === 'assassin' && entry.attackCount === 1))!;
    const assassin = unitAtTick(result, 'assassin', snapshot.tick);
    const previous = unitAtTick(result, 'assassin', snapshot.tick - 1);
    const originalCooldown = hexDistance(assassin, previous) === 1 ? 5 : previous.moveCooldownTicks - 1;
    assert.ok(originalCooldown > 0);
    assert.equal(assassin.moveCooldownTicks, originalCooldown * (hp === 1 ? 1 : 2));
    assert.equal(assassin.initialVanishTicks, 0);
  }
});

test('an attempted super without a landing retains the opening timer', () => {
  const target = unit('corner', 'knight', 1, 0, 0);
  const result = stagedFight([unit('assassin', 'assassin', 3, 2, 0),
    ...hexNeighbors(target.q, target.r).map((hex, index) => ({ ...unit(`block${index}`, 'knight', 1, 0, 0), ...hex }))],
    [target], { assassin: chargedAssassin }, 2, 10);
  assert.equal(result.logs.some((entry) => entry.type === 'super'), false);
  assert.equal(unitAtTick(result, 'assassin', 5).initialVanishTicks, 45);
  assert.equal(unitAtTick(result, 'assassin', 5).energy, 5);
});

test('invisible Assassins are skipped as direct targets but remain vulnerable to Mage splash', () => {
  const assassinId = 'ai_0';
  const result = fight({
    player: [
      unit('player_2', 'mage', 3, 2, 1),
      unit('player_3', 'knight', 3, 2, 6),
    ],
    ai: [
      unit('ai_1', 'knight', 3, 5, 1),
      unit('ai_0', 'assassin', 3, 6, 1),
    ],
    seed: 1,
  });

  const splash = result.logs.find((log) => log.targetId === assassinId && log.message.includes('(Fiery Cascade)'));
  assert.ok(splash?.sourceId);
  assert.ok(unitAtTick(result, assassinId, splash.tick).initialVanishTicks > 0);
  assert.ok(unitAtTick(result, assassinId, splash.tick).damageTaken > 0);
  assert.notEqual(unitAtTick(result, splash.sourceId, splash.tick).targetId, assassinId);
});

test('kill-triggered Vanish activates on kills and is independently cancelled by a later basic attack', () => {
  const assassinId = 'player_0';
  const result = stagedFight([unit(assassinId, 'assassin', 3, 2, 3)],
    [unit('a_fragile', 'archer', 1, 3, 3), unit('a_tank', 'knight', 1, 1, 3)],
    { a_fragile: { hp: 1 }, player_0: { allowBasicAttack: true, basicAttackIntervalTicks: 5 } });
  const kill = result.logs.find((log) => log.type === 'kill' && log.sourceId === assassinId)!;
  const revealed = unitAtTick(result, assassinId, kill.tick);
  assert.equal(revealed.initialVanishTicks, 0);
  assert.equal(revealed.killVanishTicks, 30);
  assert.equal(revealed.vanishBonusReady, true);
  assert.ok(!result.snapshots![kill.tick].effects.some((effect) => effect.type === 'stealth_end'));
  const cancellation = result.logs.find((log) => log.sourceId === assassinId &&
    log.message.includes('loses kill-triggered invisibility after basic attack'));
  assert.ok(cancellation);
  const before = unitAtTick(result, assassinId, cancellation.tick - 1);
  const after = unitAtTick(result, assassinId, cancellation.tick);
  assert.ok(before.killVanishTicks > 1);
  assert.equal(after.killVanishTicks, 0);
  assert.equal(after.attackCount, before.attackCount + 1);
});

test('Shadow Slash cancels existing kill Vanish and preserves the unused Ambush bonus', () => {
  const assassinId = 'p_1';
  const result = runBattleSimulation({
    playerFormation: [unit(assassinId, 'assassin', 3, 2, 3)],
    aiFormation: [unit('bait', 'archer', 1, 3, 3), unit('guard', 'knight', 1, 5, 3)],
    seed: 3,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    trainingDemo: {
      maxTicks: 65,
      unitOverrides: {
        [assassinId]: { energy: CLASS_DEFS.assassin.energyCost - 2, allowMove: false },
        bait: { hp: 1, allowMove: false, allowBasicAttack: false, allowSuper: false },
        guard: { maxHp: 75, hp: 75, def: 0, allowMove: false, allowBasicAttack: false, allowSuper: false },
      },
    },
  });
  const cast = result.logs.find((log) => log.type === 'super' && log.sourceId === assassinId);
  assert.ok(cast?.shadowSlash);
  assert.ok(cast.tick < 50);
  const before = unitAtTick(result, assassinId, cast.tick - 1);
  const after = unitAtTick(result, assassinId, cast.tick);
  assert.ok(before.killVanishTicks > 1);
  assert.equal(before.energy, before.maxEnergy);
  assert.equal(before.initialVanishTicks, 0);
  assert.equal(after.initialVanishTicks, 0);
  assert.equal(cast.shadowSlash.initialVanishActive, false);
  assert.ok(result.logs.some((log) => log.tick === cast.tick && log.sourceId === assassinId && log.message.includes('loses kill-triggered invisibility after Shadow Slash')));
  assert.equal(cast.shadowSlash.vanishTriggered, false);
  assert.equal(after.killVanishTicks, 0);
  assert.equal(after.energy, 0);
  assert.equal(after.vanishBonusReady, true);

  const openingExpiry = unitAtTick(result, assassinId, 50);
  assert.equal(openingExpiry.initialVanishTicks, 0);
  assert.equal(openingExpiry.vanishTicks, 0);
  for (const snapshot of result.snapshots!) {
    assert.ok(snapshot.units.every((entry) => entry.vanishTicks === Math.max(entry.initialVanishTicks, entry.killVanishTicks)));
  }
  assert.ok(result.finalUnits.every((entry) => entry.vanishTicks === 0 && !entry.vanishBonusReady));
});

test('kill Vanish expires on its own timer and leaves ambush ready', () => {
  const assassinId = 'player_0';
  const result = stagedFight([unit(assassinId, 'assassin', 3, 2, 3)],
    [unit('a_fragile', 'archer', 1, 3, 3), unit('a_tank', 'knight', 1, 1, 3)],
    { a_fragile: { hp: 1 }, player_0: { allowBasicAttack: true, basicAttackIntervalTicks: 60 } });
  const expiry = result.logs.find((log) => log.sourceId === assassinId && log.message.includes('kill-triggered invisibility ends'));
  assert.ok(expiry);
  const activation = [...result.logs].reverse().find((log) =>
    log.sourceId === assassinId && log.tick < expiry.tick && log.message.includes('activates kill-triggered'));
  assert.ok(activation);
  assert.equal(expiry.tick - activation.tick, 30);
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
      unit('player_0', 'assassin', 3, 2, 3),
      unit('p_k', 'knight', 3, 0, 6),
    ],
    ai: [
      unit('ai_w', 'archer', 1, 7, 3),
      unit('ai_k1', 'knight', 3, 7, 4),
      unit('ai_k2', 'knight', 3, 8, 3),
    ],
    seed: 3,
  });
  const activation = result.logs.find((log) => log.sourceId === assassinId && log.message.includes('activates kill-triggered'));
  assert.ok(activation);
  const { tick } = activation;
  const before = result.snapshots?.[tick - 1].units ?? [];
  const after = result.snapshots?.[tick].units ?? [];
  assert.equal(unitAtTick(result, assassinId, tick - 1).vanishTicks, 0);
  assert.equal(unitAtTick(result, assassinId, tick).killVanishTicks, 30);
  const survivingPursuers = before.filter((entry) => entry.team === 'ai' && entry.targetId === assassinId &&
    after.some((candidate) => candidate.id === entry.id && candidate.alive));
  assert.ok(survivingPursuers.length > 0);
  assert.ok(after.every((entry) => !entry.alive || entry.team !== 'ai' || entry.targetId !== assassinId));
});

function fightAgainstAssassins(seed: number, snapshots = true, logs = true, overclock = false) {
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
    seed, snapshots, logs, overclock,
  });
}

test('Shadow Slash skips an invisible enemy within blink range', () => {
  const result = stagedFight([unit('player_0', 'assassin', 3, 2, 3)],
    [unit('ai_0', 'assassin', 3, 5, 3), unit('ai_1', 'barbarian', 3, 6, 3)],
    { player_0: chargedAssassin });
  const invisibleId = 'ai_0';
  const cast = result.logs.find((log) =>
    log.sourceId === 'player_0' &&
    log.shadowSlash &&
    unitAtTick(result, invisibleId, log.tick - 1).vanishTicks > 1 &&
    unitAtTick(result, invisibleId, log.tick).vanishTicks > 0 &&
    hexDistance(unitAtTick(result, invisibleId, log.tick - 1), log.shadowSlash.origin) <= 5
  );
  assert.ok(cast?.shadowSlash);
  assert.ok(!cast.shadowSlash.clones.some((clone) => clone.targetId === invisibleId));
  assert.ok(cast.shadowSlash.clones.length >= 1);
});

test('a blocked landing leaves full Mana available and the Assassin can still attack', () => {
  const assassin = unit('p_0', 'assassin', 3, 1, 0);
  const ally = unit('p_1', 'knight', 3, 0, 1);
  const enemy = unit('a_0', 'knight', 3, 0, 0);
  const result = fight({ player: [assassin, ally], ai: [enemy], seed: 1 });
  const charged = result.snapshots!.find((snapshot) =>
    snapshot.units.some((entry) => entry.id === assassin.id && entry.energy === entry.maxEnergy)
  );
  assert.ok(charged);
  const target = unitAtTick(result, enemy.id, charged.tick);
  const openNeighbors = hexNeighbors(target.q, target.r).filter((hex) =>
    !charged.units.some((entry) => entry.alive && entry.q === hex.q && entry.r === hex.r));
  assert.deepEqual(openNeighbors, []);
  const before = unitAtTick(result, assassin.id, charged.tick);
  const nextAttack = result.snapshots!.find((snapshot) =>
    snapshot.units.some((entry) => entry.id === assassin.id && entry.attackCount > before.attackCount)
  );
  assert.ok(nextAttack);
  assert.equal(unitAtTick(result, assassin.id, nextAttack.tick).energy, before.maxEnergy);
  assert.ok(!result.logs.some((entry) => entry.sourceId === assassin.id && entry.type === 'super'));
});

test('three simultaneous Shadow Slash strikes reserve distinct landings, relocate by HP removed, and refund once', () => {
  const run = (snapshots: boolean, logs: boolean) => stagedFight(
    [unit('player_0', 'assassin', 3, 2, 3), unit('p_archer', 'archer', 1, 0, 6)],
    [unit('a1', 'archer', 1, 5, 3), unit('a2', 'mage', 1, 5, 4), unit('a3', 'barbarian', 1, 4, 2),
      unit('reserve', 'knight', 1, 9, 6)],
    { player_0: chargedAssassin, a1: { hp: 5 }, a2: { hp: 20 }, a3: { hp: 25 } },
    7, 15, snapshots, logs);
  const result = run(true, true);
  const log = result.logs.find((entry) =>
    entry.sourceId === 'player_0' &&
    entry.shadowSlash &&
    entry.shadowSlash.clones.length === 3 &&
    entry.shadowSlash.clones.filter((clone) => clone.killed).length >= 2
  );
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const before = unitAtTick(result, cast.assassinId, log.tick - 1);
  const after = unitAtTick(result, cast.assassinId, log.tick);
  assert.equal(cast.clones.length, 3);
  assert.equal(cast.initialVanishActive, true);
  assert.equal(after.initialVanishTicks, 0);
  assert.ok(!result.snapshots![log.tick].effects.some((effect) => effect.type === 'stealth_end'));
  assert.equal(cast.criticalChance, 0.25);
  assert.equal(new Set(cast.clones.map(({ landingHex }) => hexKey(landingHex.q, landingHex.r))).size, 3);
  for (const clone of cast.clones) {
    assert.equal(hexDistance(cast.origin, clone.targetHex), clone.targetDistance);
    assert.equal(hexDistance(clone.landingHex, clone.targetHex), 1);
    assert.notDeepEqual(clone.landingHex, cast.origin);
  }
  const expectedWinnerIdx = cast.clones.reduce((best, clone, idx, arr) =>
    clone.actualHPDamage > arr[best].actualHPDamage ? idx : best, 0);
  assert.equal(cast.winningCloneIndex, expectedWinnerIdx);
  assert.deepEqual(cast.finalPosition, cast.clones[cast.winningCloneIndex].landingHex);
  assert.deepEqual({ q: after.q, r: after.r }, cast.finalPosition);
  assert.equal(after.id, before.id);
  assert.equal(after.facingDir, cast.clones[cast.winningCloneIndex].facingDir);
  assert.equal(after.hp, before.hp);
  assert.equal(after.atk, before.atk);
  assert.equal(after.tier, before.tier);
  assert.equal(after.attackCount, before.attackCount);
  assert.equal(after.kills - before.kills, cast.clones.filter((clone) => clone.killed).length);
  assert.equal(after.energy, 1);
  assert.equal(cast.manaRefund, 1);
  assert.equal(cast.vanishTriggered, true);
  assert.equal(after.killVanishTicks, 30);
  assert.equal(after.vanishBonusReady, true);
  const events = result.logs.filter((entry) => entry.sourceId === after.id && entry.tick === log.tick);
  const firstKill = events.findIndex((entry) => entry.type === 'kill');
  assert.match(events[firstKill + 1].message, /initial invisibility ends after a hit/);
  assert.ok(events.slice(firstKill + 2).some((entry) => entry.type === 'kill'));
  assert.equal(events.filter((entry) => entry.type === 'kill').length, cast.clones.filter((clone) => clone.killed).length);
  assert.ok(events.at(-1)?.message.includes('activates kill-triggered Shadow Veil'));
  assert.equal(events.filter((entry) => entry.message.includes('activates kill-triggered Shadow Veil')).length, 1);
  assert.deepEqual(result.snapshots![log.tick].effects.find((effect) => effect.shadowSlash?.assassinId === after.id)?.shadowSlash, cast);
  assert.ok(result.snapshots!.every((snapshot) => snapshot.units.length === 6));
  const headless = run(false, false);
  assert.deepEqual(headless, { ...result, logs: [], snapshots: undefined });
});

test('a fully absorbed critical strike loses to a clone that removed HP', () => {
  const trial = (seed: number) => stagedFight([unit('player_0', 'assassin', 3, 2, 3)],
    [unit('ai_0', 'knight', 3, 7, 3), unit('ai_1', 'barbarian', 3, 0, 3)],
    { player_0: chargedAssassin, ai_0: { energy: 5, allowSuper: true, initialActionCooldownTicks: 1 } }, seed, 10);
  // Screen a small fixed seed set for the critical branch. The nearer target
  // is outside the opposing Knight's bubble range.
  const result = Array.from({ length: 16 }, (_, i) => trial(i + 1)).find((battle) =>
    battle.logs.some((entry) => entry.shadowSlash?.clones[0]?.critical))!;
  assert.ok(result);
  const log = result.logs.find((entry) =>
    entry.sourceId === 'player_0' &&
    entry.shadowSlash &&
    entry.shadowSlash.clones.length >= 2 &&
    entry.shadowSlash.clones[0].critical &&
    entry.shadowSlash.clones[0].actualHPDamage === 0 &&
    entry.shadowSlash.clones[1].actualHPDamage > 0
  );
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const [shielded, winner] = cast.clones;
  assert.ok(unitAtTick(result, shielded.targetId, log.tick - 1).shield > 0);
  assert.equal(shielded.critical, true);
  assert.equal(shielded.actualHPDamage, 0);
  assert.ok(shielded.targetDistance > winner.targetDistance);
  assert.ok(winner.actualHPDamage > 0);
  assert.equal(cast.winningCloneIndex, 1);
  assert.deepEqual(cast.finalPosition, winner.landingHex);
});

test('a lethal revealing clone keeps the Assassin hidden from later clone hit reactions', () => {
  const result = stagedFight([unit('assassin', 'assassin', 3, 2, 3)],
    [unit('victim', 'mage', 1, 5, 3), unit('knight', 'knight', 3, 4, 3)], {
      assassin: chargedAssassin, victim: { hp: 1 }, knight: { incomingAttackCount: 4 },
    }, 2, 6);
  const log = result.logs.find((entry) => entry.shadowSlash)!;
  assert.deepEqual(log.shadowSlash!.clones.map(({ targetId }) => targetId), ['victim', 'knight']);
  assert.equal(log.shadowSlash!.clones[0].killed, true);
  assert.equal(atHit('knight').incomingAttackCount, 5);
  assert.equal(atHit('assassin').initialVanishTicks, 0);
  assert.equal(atHit('assassin').killVanishTicks, 30);
  assert.equal(atHit('assassin').tauntTicks, 0);
  assert.equal(result.logs.filter((entry) => entry.message.includes('activates kill-triggered')).length, 1);

  function atHit(id: string) {
    return unitAtTick(result, id, log.tick);
  }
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
    seed: 2, overclock: true,
  });
  const log = result.logs.find((entry) => entry.sourceId === 'player_0' && entry.shadowSlash && entry.shadowSlash.clones.length === 3);
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const previous = result.snapshots![log.tick - 1];
  const casterBefore = unitAtTick(result, cast.assassinId, log.tick - 1);
  const occupied = new Set(
    previous.units
      .filter((entry) => entry.alive && entry.id !== cast.assassinId)
      .map((entry) => hexKey(entry.q, entry.r))
  );
  const eligible = previous.units
    .filter((entry) =>
      entry.team === 'ai' &&
      entry.alive &&
      entry.vanishTicks === 0 &&
      hexDistance(casterBefore, entry) <= CLASS_BALANCE.assassinSuperRadiusT3 &&
      hexNeighbors(entry.q, entry.r).some((hex) => !occupied.has(hexKey(hex.q, hex.r)))
    )
    .sort((a, b) => hexDistance(casterBefore, b) - hexDistance(casterBefore, a) || a.id.localeCompare(b.id));
  assert.equal(cast.availableTargets, eligible.length);
  assert.deepEqual(
    cast.clones.map(({ targetId, targetDistance }) => [targetId, targetDistance]),
    eligible.slice(0, 3).map((entry) => [entry.id, hexDistance(casterBefore, entry)])
  );
  for (const clone of cast.clones) {
    const target = unitAtTick(result, clone.targetId, log.tick - 1);
    assert.ok(!previous.units.some((entry) => entry.alive && entry.q === clone.landingHex.q && entry.r === clone.landingHex.r));
    const raw = CLASS_BALANCE.assassinSuperRawT3 + (target.maxHp - target.hp) * CLASS_BALANCE.assassinSuperMissingHpPct;
    const damage = clone.critical ? Math.ceil(raw * 1.5) : raw;
    const expected = Math.min(target.hp, Math.max(0, Math.max(1, damage - Math.max(0, target.def - CLASS_BALANCE.assassinSuperIgnoreDefT3)) - target.shield));
    assert.ok(Math.abs(clone.actualHPDamage - expected) < 1e-9);
  }
});

test('a visible enemy six hexes from the cast origin is outside Shadow Slash range', () => {
  const result = stagedFight([unit('player_0', 'assassin', 3, 2, 3)],
    [unit('inside', 'knight', 3, 7, 3), unit('outside', 'mage', 3, 8, 3)], { player_0: chargedAssassin });
  const log = result.logs.find((entry) =>
    entry.sourceId === 'player_0' &&
    entry.shadowSlash &&
    result.snapshots![entry.tick - 1].units.some((entryUnit) =>
      entryUnit.team === 'ai' &&
      entryUnit.alive &&
      entryUnit.vanishTicks === 0 &&
      hexDistance(entryUnit, entry.shadowSlash!.origin) === 6
    )
  );
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  const outside = result.snapshots![log.tick - 1].units.find((entryUnit) =>
    entryUnit.team === 'ai' && entryUnit.alive && entryUnit.vanishTicks === 0 && hexDistance(entryUnit, cast.origin) === 6
  )!;
  assert.ok(!cast.clones.some((clone) => clone.targetId === outside.id));
  assert.ok(cast.clones.every((clone) => clone.targetDistance <= 5));
});

test('a blocked enemy is skipped when another enemy has a free landing', () => {
  const blocked = unit('blocked', 'knight', 1, 0, 0);
  const result = stagedFight([unit('player_0', 'assassin', 3, 2, 0),
    ...hexNeighbors(blocked.q, blocked.r).map((hex, index) => ({ ...unit(`p_${index}`, 'barbarian', 1, 0, 0), ...hex }))],
  [blocked, unit('open', 'mage', 1, 5, 0)], { player_0: chargedAssassin });
  let blockedId: string | null = null;
  const log = result.logs.find((entry) => {
    if (entry.sourceId !== 'player_0' || !entry.shadowSlash) return false;
    const prevUnits = result.snapshots![entry.tick - 1].units;
    const occupied = prevUnits.filter((entryUnit) => entryUnit.alive && entryUnit.id !== entry.shadowSlash!.assassinId);
    const candidate = prevUnits.find((entryUnit) =>
      entryUnit.team === 'ai' &&
      entryUnit.alive &&
      entryUnit.vanishTicks === 0 &&
      hexDistance(entryUnit, entry.shadowSlash!.origin) <= 5 &&
      hexNeighbors(entryUnit.q, entryUnit.r).every((hex) =>
        hexKey(hex.q, hex.r) === hexKey(entry.shadowSlash!.origin.q, entry.shadowSlash!.origin.r) ||
        occupied.some((occ) => occ.q === hex.q && occ.r === hex.r)
      )
    );
    if (candidate) {
      blockedId = candidate.id;
      return true;
    }
    return false;
  });
  assert.ok(log?.shadowSlash && blockedId);
  assert.ok(log.shadowSlash.clones.length >= 1);
  assert.ok(!log.shadowSlash.clones.some((clone) => clone.targetId === blockedId));
});

test('all shielded Shadow Slash strikes relocate to the first clone without granting Mana or Vanish', () => {
  const shield = { energy: 5, allowSuper: true, initialActionCooldownTicks: 1 };
  const result = stagedFight([unit('player_0', 'assassin', 3, 2, 3)],
    [unit('ai_0', 'knight', 3, 6, 3), unit('ai_1', 'knight', 3, 5, 3)],
    { player_0: chargedAssassin, ai_0: shield, ai_1: shield });
  const log = result.logs.find((entry) =>
    entry.sourceId === 'player_0' &&
    entry.shadowSlash &&
    entry.shadowSlash.clones.length >= 2 &&
    entry.shadowSlash.clones.every((clone) => clone.actualHPDamage === 0)
  );
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  assert.equal(Math.round(cast.criticalChance * 100), 20);
  assert.ok(cast.clones.every((clone) => clone.actualHPDamage === 0));
  assert.equal(cast.winningCloneIndex, 0);
  assert.deepEqual(cast.finalPosition, cast.clones[0].landingHex);
  assert.equal(cast.manaRefund, 0);
  assert.equal(cast.vanishTriggered, false);
  const after = unitAtTick(result, cast.assassinId, log.tick);
  assert.equal(after.initialVanishTicks, 0);
  assert.equal(after.energy, 0);
  assert.equal(after.killVanishTicks, 0);
});

test('an equal-damage, equal-distance tie uses target ID even when only the other clone kills', () => {
  const result = runBattleSimulation({
    playerFormation: [unit('player_0', 'assassin', 3, 4, 3)],
    aiFormation: [
      unit('ai_2', 'archer', 3, 6, 3),
      unit('ai_3', 'mage', 1, 5, 5),
    ],
    playerWeights: getDefaultPSOProfile(),
    aiWeights: getDefaultPSOProfile(),
    seed: 1,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
    trainingDemo: {
      unitOverrides: {
        player_0: { energy: CLASS_DEFS.assassin.energyCost, allowMove: false, allowBasicAttack: false, allowSuper: true, initialActionCooldownTicks: 1 },
        ai_2: { hp: 150, maxHp: 150, allowMove: false, allowBasicAttack: false, allowSuper: false },
        ai_3: { hp: 25, maxHp: 25, allowMove: false, allowBasicAttack: false, allowSuper: false },
      },
      maxTicks: 10,
    },
  });
  const log = result.logs.find((entry) => entry.sourceId === 'player_0' && entry.shadowSlash?.clones.some((a, i) =>
    entry.shadowSlash!.clones.some((b, j) =>
      j > i && a.targetDistance === b.targetDistance && Math.abs(a.actualHPDamage - b.actualHPDamage) < 1e-9 && !a.killed && b.killed
    )
  ));
  assert.ok(log?.shadowSlash);
  const cast = log.shadowSlash;
  assert.deepEqual(
    cast.clones.map(({ targetId, targetDistance, actualHPDamage, killed }) =>
      [targetId, targetDistance, actualHPDamage, killed]),
    [['ai_2', 2, 25, false], ['ai_3', 2, 25, true]]
  );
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
  // The visible Knight gives the Barbarian a reason to cast toward the board edge.
  const result = stagedFight([unit(assassinId, 'assassin', 3, 1, 0), unit('p_k', 'knight', 1, 2, 0)],
    [unit('ai_1', 'barbarian', 3, 1, 1)],
    { ai_1: { energy: 6, allowSuper: true, initialActionCooldownTicks: 1 } });
  const stun = result.logs.find((log) =>
    log.targetId === assassinId &&
    log.message.includes('collided') &&
    unitAtTick(result, assassinId, log.tick).vanishTicks > 0
  );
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
  const result = stagedFight([unit('p_1', 'archer', 3, 2, 2), unit(assassinId, 'assassin', 3, 2, 3)],
    [unit(knightId, 'knight', 3, 4, 3)],
    { p_1: { allowBasicAttack: true }, ai_0: { incomingAttackCount: 4 } });
  const taunt = result.logs.find((log) => log.sourceId === knightId && log.message.includes('provokes'));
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

test('Sudden Death starts after 30 seconds and drains exactly 3 HP per tick', () => {
  const playerId = 'p_knight';
  const result = fight({
    player: [unit(playerId, 'knight', 3, 2, 3)],
    ai: [unit('ai_knight', 'knight', 3, 6, 3)],
  });
  const normalEnd = unitAtTick(result, playerId, 600);
  const suddenDeath = unitAtTick(result, playerId, 601);
  assert.equal(result.snapshots?.[600].isSuddenDeath, false);
  assert.equal(result.snapshots?.[601].isSuddenDeath, true);
  assert.equal(suddenDeath.hp, normalEnd.hp - CLASS_BALANCE.suddenDeathDamagePerTick);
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
    seed: 5, overclock: true,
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
    playerFormation: [player[0], { ...player[1], tier: 3 }],
    aiFormation: ai.map((placed) => ({ ...placed, q: placed.q + 1 })),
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

