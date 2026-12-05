import assert from 'node:assert/strict';
import test from 'node:test';
import { predictFirstTarget } from '../components/targetingPreview';
import { getDefaultPSOProfile } from './classes';
import { runGeneticAlgorithm } from './ga';
import { hexDistance, offsetToAxial } from './hex';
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

test('Shadow Slash cancels kill Vanish, preserves opening Vanish, and refreshes on a kill', () => {
  const assassinId = 'player_0';
  const otherAssassinId = 'player_1';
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
  assert.ok(cast);
  assert.ok(cast.tick < 40);
  const before = unitAtTick(result, assassinId, cast.tick - 1);
  const after = unitAtTick(result, assassinId, cast.tick);
  assert.ok(before.killVanishTicks > 1);
  assert.equal(before.energy, before.maxEnergy);
  assert.equal(after.initialVanishTicks, before.initialVanishTicks - 1);
  assert.deepEqual(
    result.logs.filter((log) => log.tick === cast.tick && log.sourceId === assassinId && log.type !== 'crit').map((log) => log.type),
    ['status', 'super', 'status', 'kill']
  );
  assert.ok(result.logs.some((log) => log.tick === cast.tick && log.message.includes('loses kill-triggered invisibility after Shadow Slash')));
  assert.equal(after.killVanishTicks, 40);
  assert.equal(after.vanishBonusReady, true);
  assert.equal(unitAtTick(result, otherAssassinId, cast.tick).killVanishTicks, 0);

  const openingExpiry = unitAtTick(result, assassinId, 40);
  assert.equal(openingExpiry.initialVanishTicks, 0);
  assert.equal(openingExpiry.vanishTicks, 40 - (40 - cast.tick));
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

test('Shadow Slash skips a lower-HP invisible target within blink range', () => {
  const casterId = 'player_0';
  const invisibleId = 'ai_0';
  const result = fight({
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
    seed: 17,
  });
  const cast = result.logs.find((log) => log.sourceId === casterId && log.type === 'super' && log.tick === 68);
  assert.ok(cast?.targetId);
  const before = unitAtTick(result, invisibleId, cast.tick - 1);
  const after = unitAtTick(result, invisibleId, cast.tick);
  const visibleTarget = unitAtTick(result, cast.targetId, cast.tick - 1);
  assert.ok(before.vanishTicks > 1 && after.vanishTicks > 0);
  assert.ok(hexDistance(before, unitAtTick(result, casterId, cast.tick - 1)) <= 5);
  assert.ok(before.hp < visibleTarget.hp);
  assert.notEqual(cast.targetId, invisibleId);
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
      unit('player_0', 'assassin', 3, 2, 0),
      unit('player_1', 'assassin', 2, 0, 2),
      unit('player_2', 'archer', 3, 2, 6),
      unit('player_3', 'knight', 3, 2, 4),
    ],
    ai: [
      unit('ai_0', 'knight', 3, 6, 6),
      unit('ai_1', 'barbarian', 3, 7, 2),
      unit('ai_2', 'archer', 1, 6, 1),
      unit('ai_3', 'archer', 1, 8, 4),
    ],
    seed: 3,
  });
  const taunt = result.logs.find((log) => log.tick === 111 && log.sourceId === knightId && log.message.includes('provokes'));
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

test('seeded GA and dual PSO return the same results against a fixed clock', (context) => {
  context.mock.method(performance, 'now', () => 0);
  const weights = getDefaultPSOProfile();
  weights.mage.w_splash = 0.82;
  const player = [unit('p_assassin', 'assassin', 2, 2, 3), unit('p_archer', 'archer', 1, 1, 4)];
  const ga = () => runGeneticAlgorithm({
    epoch: 1, year: 2, spaceCap: 2, valorCap: 2, difficulty: 'easy',
    currentEpochLogs: [], trainingHistory: [], aiWeights: weights, seed: 90210,
  });
  const formation = ga();
  assert.ok(formation.battlesSimulated > 0);
  assert.deepEqual(ga(), formation);

  const pso = () => runDualPSO({
    playerFormation: player,
    aiFormation: [unit('ai_assassin', 'assassin', 2, 6, 3), unit('ai_knight', 'knight', 1, 6, 4)],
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

