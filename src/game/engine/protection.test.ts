import assert from 'node:assert/strict';
import test from 'node:test';
import { getDefaultPSOProfile, UNIT_CLASS_IDS } from './classes';
import { hitsUntilKnightTaunt, planKnightProtection, selectKnightBubble } from './combat/knight';
import { createBattleUnits, syncVanishTicks } from './combat/units';
import { hexDistance, hexNeighbors, offsetToAxial } from './hex';
import { runBattleSimulation, selectTarget, type TrainingDemoUnitOverride } from './simulator';
import type { BattleResult, PlacedUnit, PlayerFaction, PSOWeights, Tier, UnitClassId } from './types';

function unit(id: string, classId: UnitClassId, tier: Tier, col: number, row = 3): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

function stage(player: PlacedUnit[], ai: PlacedUnit[], overrides: Record<string, TrainingDemoUnitOverride>,
  maxTicks?: number, playerFaction: PlayerFaction = 'magic', knightWeights?: PSOWeights) {
  const weights = getDefaultPSOProfile();
  weights.mage.p_freeze = 0;
  weights.barbarian.p_cleave = 0;
  Object.assign(weights.knight, knightWeights);
  return runBattleSimulation({ playerFormation: player, aiFormation: ai, seed: 9, isOverclock: false, playerFaction,
    playerWeights: weights, aiWeights: weights, recordLogs: true, recordSnapshots: true, recordResearch: true,
    trainingDemo: { maxTicks, unitOverrides: Object.fromEntries([...player, ...ai].map(({ id }) => [id, {
      allowMove: false, allowBasicAttack: false, allowSuper: false, ...overrides[id],
    }])) },
  });
}

const at = (battle: BattleResult, tick: number, id: string) => battle.snapshots![tick].units.find((entry) => entry.id === id)!;
const charged = { energy: 5, allowSuper: true, initialActionCooldownTicks: 1 };
const castOf = (battle: BattleResult, id: string) => battle.logs.find((log) => log.type === 'super' && log.sourceId === id);
const telemetry = (battle: BattleResult, id: string) => battle.telemetry!.units.find((entry) => entry.id === id)!;

test('Mage starts at 2/6 on both sides at all tiers. All other classes start at zero', () => {
  for (const faction of ['magic', 'machine'] as const) {
    for (const tier of [1, 2, 3] as const) {
      const sides = ['p', 'a'].map((side, col) => UNIT_CLASS_IDS.map((classId, index) =>
        unit(`${side}-${classId}`, classId, tier, col * 9, index)));
      const result = stage(sides[0], sides[1], {}, 1, faction);
      for (const state of result.snapshots![0].units) {
        assert.equal(state.energy, state.classId === 'mage' ? 2 : 0);
        if (state.classId === 'mage') assert.equal(state.maxEnergy, 6);
      }
    }
  }
});

test('explicit Mage Mana overrides take effect and a cast spends the whole bar', () => {
  const result = stage([unit('cast', 'mage', 3, 2), unit('override', 'mage', 1, 0, 0)],
    [unit('target', 'knight', 1, 5)],
    { cast: { energy: 6, allowSuper: true, initialActionCooldownTicks: 1 }, override: { energy: 0 } }, 20);
  assert.equal(at(result, 0, 'override').energy, 0);
  assert.equal(at(result, 0, 'cast').energy, 6);
  assert.ok(castOf(result, 'cast'));
  assert.equal(at(result, 1, 'cast').energy, 0);
  assert.equal(at(result, 20, 'cast').energy, 0);
});

test('the Knight advances past the backline under both default and extreme tactical preferences', () => {
  const knight = unit('knight', 'knight', 1, 3);
  const ally = unit('mage', 'mage', 1, 2);
  const foe = unit('front', 'knight', 3, 7);
  for (const [faction, preferences] of [
    ['magic', undefined], ['machine', { w_allyProtection: 1, w_engagement: 0 }],
  ] as const) {
    const battle = stage([knight, ally], [foe], { knight: { allowMove: true, allowBasicAttack: true } }, 35, faction, preferences);
    assert.equal(hexDistance(at(battle, 2, knight.id), foe), 3);
    assert.equal(at(battle, 2, knight.id).protectionTargetId, undefined);
    assert.ok(at(battle, 31, knight.id).attackCount > 0);
    assert.ok(hexDistance(at(battle, 31, knight.id), ally) > 2);
  }
  const solo = stage([knight], [foe], { knight: { allowMove: true, allowBasicAttack: true } }, 35);
  assert.ok(at(solo, 31, knight.id).attackCount > 0);
  assert.ok(Number.isFinite(telemetry(solo, knight.id).idleMs!));
});

test('the Knight intercepts a visible diver before its first attack and moves on after the diver dies', () => {
  const knight = unit('knight', 'knight', 1, 4);
  const ally = unit('ally', 'archer', 1, 2);
  const diver = unit('diver', 'assassin', 1, 2, 4);
  const front = unit('front', 'barbarian', 1, 8);
  const play = () => stage([knight, ally], [diver, front], {
    knight: { allowMove: true, allowBasicAttack: true },
    diver: { hp: 1, allowBasicAttack: true, initialActionCooldownTicks: 1 },
  }, 65);
  const battle = play();
  assert.deepEqual(battle, play());
  assert.ok(battle.logs.some((entry) => entry.sourceId === diver.id && entry.targetId === ally.id));
  const first = battle.logs.find((entry) => entry.sourceId === knight.id && (entry.type === 'attack' || entry.type === 'crit'))!;
  assert.equal(first.targetId, diver.id);
  assert.equal(at(battle, first.tick - 1, knight.id).attackCount, 0);
  assert.equal(at(battle, first.tick - 1, knight.id).protectionTargetId, diver.id);
  assert.equal(at(battle, first.tick + 1, knight.id).targetId, front.id);
  assert.equal(at(battle, first.tick + 1, knight.id).protectionTargetId, null);
  assert.equal(at(battle, first.tick, knight.id).incomingAttackCount, 0);
  for (let tick = 1; tick < battle.snapshots!.length; tick++) {
    const snapshot = battle.snapshots![tick];
    assert.ok(hexDistance(at(battle, tick - 1, knight.id), at(battle, tick, knight.id)) <= 1);
    const occupied = snapshot.units.filter((entry) => entry.alive).map((entry) => `${entry.q},${entry.r}`);
    assert.equal(occupied.length, new Set(occupied).size);
  }
});

test('a blocked or distant intervention leaves useful frontline movement available', () => {
  const knight = unit('knight', 'knight', 1, 4);
  const ally = unit('ally', 'archer', 1, 2);
  const diver = unit('diver', 'barbarian', 1, 1);
  const front = unit('front', 'barbarian', 1, 8);
  // The Archer occupies the only shortest route to melee from this position.
  const battle = stage([knight, ally], [diver, front], { knight: { allowMove: true, allowBasicAttack: true } }, 35);
  assert.equal(at(battle, 2, knight.id).protectionTargetId ?? null, null);
  assert.equal(hexDistance(at(battle, 2, knight.id), knight), 1);

  const distant = stage([unit('knight', 'knight', 1, 6), { ...ally, ...offsetToAxial(1, 3) }],
    [{ ...diver, ...offsetToAxial(2, 3) }, front], { knight: { allowMove: true, allowBasicAttack: true } }, 30);
  assert.equal(at(distant, 2, knight.id).targetId, front.id);
  assert.ok(at(distant, 25, knight.id).attackCount > 0);
});

test('an invisible diver cannot attract protection, and the last Knight continues toward visible enemies', () => {
  const knight = unit('knight', 'knight', 1, 4);
  const ally = unit('ally', 'archer', 1, 1);
  const diver = unit('diver', 'assassin', 1, 2);
  const front = unit('front', 'knight', 1, 7);
  const result = stage([knight, ally], [diver, front], {
    knight: { allowMove: true, allowBasicAttack: true },
    ally: { hp: 1 }, diver: { allowBasicAttack: true, initialActionCooldownTicks: 8 },
  }, 45);
  assert.equal(at(result, 2, knight.id).targetId, front.id);
  assert.equal(at(result, 8, ally.id).alive, false);
  assert.equal(at(result, 9, knight.id).protectionTargetId ?? null, null);
  assert.ok(at(result, 35, knight.id).attackCount > 0);
});

test('protection keeps an equivalent threat and clears on concealment, disengagement or ally death', () => {
  const units = createBattleUnits(
    [unit('knight', 'knight', 1, 4), unit('a_ally', 'archer', 1, 4, 2), unit('b_ally', 'mage', 1, 4, 4)],
    [unit('a_diver', 'assassin', 1, 5, 2), unit('b_diver', 'barbarian', 1, 5, 4)],
  );
  const get = (id: string) => units.find((entry) => entry.id === id)!;
  const knight = get('knight');
  const a = get('a_diver');
  const b = get('b_diver');
  a.initialVanishTicks = 0;
  syncVanishTicks(a);
  a.targetId = 'a_ally';
  b.targetId = 'b_ally';
  const plan = () => planKnightProtection(units, knight, 2, true);
  assert.equal(plan()?.target.id, a.id);
  knight.protectionTargetId = b.id;
  knight.protectionAllyId = 'b_ally';
  get('a_ally').hp = 20;
  assert.equal(plan()?.target.id, b.id);
  b.targetId = knight.id;
  assert.equal(plan()?.target.id, a.id);
  a.killVanishTicks = 10;
  syncVanishTicks(a);
  assert.equal(plan()?.target.id, b.id);
  get('b_ally').alive = false;
  assert.equal(plan(), null);
  a.killVanishTicks = 0;
  syncVanishTicks(a);
  Object.assign(a, offsetToAxial(9, 2));
  assert.equal(plan(), null);
  a.alive = false;
  assert.equal(plan(), null);
});

test('a ranged enemy requires an actual target before it can redirect the Knight', () => {
  const units = createBattleUnits([unit('knight', 'knight', 1, 4), unit('ally', 'mage', 1, 2)],
    [unit('shooter', 'archer', 1, 6)]);
  const knight = units.find((entry) => entry.id === 'knight')!;
  const shooter = units.find((entry) => entry.id === 'shooter')!;
  assert.equal(planKnightProtection(units, knight, 2, true), null);
  shooter.targetId = 'ally';
  assert.equal(planKnightProtection(units, knight, 2, true)?.target.id, shooter.id);
});

test('ordinary targeting does not turn back for hypothetical ranged pressure after the first hit', () => {
  const units = createBattleUnits([unit('knight', 'knight', 1, 4), unit('ally', 'archer', 1, 2)],
    [unit('front', 'barbarian', 1, 6), unit('shooter', 'archer', 1, 0)]);
  const knight = units.find((unit) => unit.id === 'knight')!;
  const ally = units.find((unit) => unit.id === 'ally')!;
  knight.attackCount = 1;
  ally.hp = 1;
  const ctx = { units, synergyRanks: { player: {}, ai: {} } };
  const weights = { ...getDefaultPSOProfile().knight, w_allyProtection: 1, w_engagement: 0 };
  assert.equal(selectTarget(ctx, knight, weights)?.id, 'front');
  units.find((unit) => unit.id === 'shooter')!.targetId = ally.id;
  assert.equal(planKnightProtection(units, knight, 2, true), null);
  assert.equal(selectTarget(ctx, knight, weights)?.id, 'front');
});

test('a real fifth hit taunts the backline threat after a one-step improvement in coverage', () => {
  const knight = unit('knight', 'knight', 1, 3);
  const ally = unit('mage', 'mage', 1, 6, 4);
  const diver = unit('diver', 'barbarian', 1, 6);
  const shooter = unit('shooter', 'archer', 1, 0);
  const battle = stage([knight, ally], [diver, shooter], {
    knight: { incomingAttackCount: 4, allowMove: true, allowBasicAttack: true },
    diver: { allowBasicAttack: true },
    shooter: { allowBasicAttack: true, initialActionCooldownTicks: 6 },
  }, 30);
  const taunt = battle.logs.find((entry) => entry.sourceId === knight.id && entry.message.includes('provokes'))!;
  assert.ok(taunt);
  assert.equal(taunt.tick, 6);
  assert.equal(hexDistance(knight, diver), 3);
  assert.equal(hexDistance(at(battle, 2, knight.id), diver), 2);
  assert.equal(hexDistance(at(battle, 2, knight.id), at(battle, 5, knight.id)), 0);
  assert.equal(at(battle, 5, knight.id).incomingAttackCount, 4);
  assert.equal(at(battle, 6, knight.id).incomingAttackCount, 5);
  assert.equal(at(battle, 6, diver.id).tauntSourceId, knight.id);
  assert.deepEqual([0, 3, 4, 5, 9].map(hitsUntilKnightTaunt), [5, 2, 1, 5, 1]);

  const covered = unit('diver', 'barbarian', 1, 5);
  const attacker = unit('shooter', 'barbarian', 1, 2);
  const hold = stage([knight, unit('mage', 'mage', 1, 5, 4)], [covered, attacker], {
    knight: { incomingAttackCount: 4, allowMove: true, allowBasicAttack: true, initialActionCooldownTicks: 2 },
    diver: { allowBasicAttack: true },
    shooter: { allowBasicAttack: true, initialActionCooldownTicks: 6 },
  }, 6);
  const holdingKnight = at(hold, 2, knight.id);
  assert.equal(holdingKnight.protectionTargetId, covered.id);
  assert.equal(hexDistance(holdingKnight, knight), 0);
  assert.equal(holdingKnight.attackCount, 1);
  assert.equal(holdingKnight.targetId, attacker.id);
});

test('a charged taunt without an incoming attack still allows interception and a melee hit', () => {
  const knight = unit('knight', 'knight', 1, 3);
  const ally = unit('mage', 'mage', 1, 6, 4);
  const diver = unit('diver', 'barbarian', 1, 5);
  const battle = stage([knight, ally], [diver], {
    knight: { incomingAttackCount: 4, allowMove: true, allowBasicAttack: true },
    diver: { allowBasicAttack: false },
  }, 25);
  assert.equal(hexDistance(knight, at(battle, 2, knight.id)), 1);
  assert.ok(at(battle, 2, knight.id).attackCount > 0);
  assert.equal(at(battle, 2, knight.id).incomingAttackCount, 4);
});

test('a valid hostile taunt overrides protection and frontline combat resumes afterwards', () => {
  const knight = unit('p_knight', 'knight', 1, 3);
  const ally = unit('p_ally', 'mage', 1, 2);
  const taunter = unit('a_taunt', 'knight', 1, 5);
  const battle = stage([knight, ally, unit('p_archer', 'archer', 1, 5, 0)],
    [taunter, unit('a_close', 'barbarian', 1, 3, 4)], {
    p_knight: { allowBasicAttack: true, allowMove: true, basicAttackIntervalTicks: 7 },
    p_archer: { allowBasicAttack: true, initialActionCooldownTicks: 1 },
    a_taunt: { incomingAttackCount: 4 },
  }, 35);
  assert.ok(battle.logs.some((log) => log.sourceId === taunter.id && log.message.includes('provokes')));
  assert.equal(at(battle, 3, knight.id).tauntSourceId, taunter.id);
  assert.equal(at(battle, 3, knight.id).targetId, taunter.id);
  assert.equal(at(battle, 25, knight.id).tauntTicks, 0);
  assert.ok(at(battle, 25, knight.id).attackCount > 0);
});

test('cast locks, freeze and stun prevent frontline and protective movement', () => {
  const knight = unit('knight', 'knight', 1, 2);
  const ally = unit('ally', 'archer', 1, 5);
  const cast = stage([knight, ally], [unit('visible', 'archer', 1, 9, 0)],
    { knight: { ...charged, allowMove: true } }, 20);
  assert.equal(at(cast, 1, knight.id).activeCast?.kind, 'super');
  for (let tick = 1; tick < 9; tick++) assert.equal(hexDistance(at(cast, tick, knight.id), knight), 0);
  assert.ok(hexDistance(at(cast, 12, knight.id), knight) > 0);

  const frozen = stage([knight, ally], [unit('enemy', 'mage', 3, 0)],
    { knight: { allowMove: true }, enemy: { energy: 6, allowSuper: true, initialActionCooldownTicks: 1 } }, 25);
  assert.ok(at(frozen, 2, knight.id).freezeTicks > 0);
  assert.equal(hexDistance(at(frozen, 20, knight.id), knight), 0);

  const corner = unit('knight', 'knight', 1, 0);
  const stunned = stage([corner, ally], [unit('enemy', 'barbarian', 3, 1)],
    { knight: { allowMove: true }, enemy: { energy: 6, allowSuper: true, initialActionCooldownTicks: 1 } }, 15);
  assert.ok(at(stunned, 2, corner.id).stunTicks > 0);
  assert.equal(hexDistance(at(stunned, 15, corner.id), corner), 0);
});

test('bubble eligibility precedes effective HP, current HP and stable ID ranking', () => {
  const caster = unit('knight', 'knight', 3, 2);
  const units = createBattleUnits([caster,
    unit('a_far', 'mage', 1, 8), unit('b_large', 'archer', 1, 4), unit('c_five', 'barbarian', 1, 7),
    unit('d_tie', 'mage', 1, 6), unit('e_full_shield', 'assassin', 1, 3)], []);
  const byId = (id: string) => units.find((entry) => entry.id === id)!;
  const knight = byId(caster.id);
  Object.assign(knight, { maxHp: 300 });
  Object.assign(byId('a_far'), { hp: 1 });
  Object.assign(byId('e_full_shield'), { hp: 1, maxHp: 900, shield: 60, shieldTicks: 7 });
  Object.assign(byId('b_large'), { hp: 100, maxHp: 200 });
  Object.assign(byId('c_five'), { hp: 50, maxHp: 100 });
  Object.assign(byId('d_tie'), { hp: 50, maxHp: 100 });
  assert.equal(selectKnightBubble(units, knight)?.recipient.id, 'c_five');
  byId('c_five').shield = 25;
  assert.equal(selectKnightBubble(units, knight)?.recipient.id, 'd_tie');
  byId('d_tie').shield = 70;
  byId('b_large').shield = 70;
  const target = selectKnightBubble(units, knight)!;
  assert.equal(target.recipient.id, 'c_five');
  assert.equal(target.amount, 60);
  assert.equal(target.granted, 35);
  assert.equal(byId('e_full_shield').shieldTicks, 7);
});

test('sequential no-target casts immediately shield distinct eligible allies and hold their facing', () => {
  const player = [unit('p_k1', 'knight', 3, 2), unit('p_k2', 'knight', 3, 3, 4),
    unit('p_mage', 'mage', 1, 7), unit('p_archer', 'archer', 1, 3)];
  for (const faction of ['magic', 'machine'] as const) {
    const battle = stage(player, [unit('hidden', 'assassin', 1, 9, 0)], {
      p_k1: { ...charged, maxHp: 300, facingDir: 4 },
      p_k2: { ...charged, maxHp: 300, initialActionCooldownTicks: 2 },
      p_mage: { maxHp: 100, hp: 10 }, p_archer: { maxHp: 100, hp: 20 },
    }, 9, faction);
    assert.equal(castOf(battle, 'p_k1')!.targetId, 'p_mage');
    assert.equal(castOf(battle, 'p_k2')!.targetId, 'p_archer');
    assert.equal(at(battle, 1, 'p_k1').shield, 90);
    assert.equal(at(battle, 1, 'p_k1').facingDir, 4);
    assert.equal(at(battle, 1, 'p_mage').shield, 60);
    assert.equal(at(battle, 1, 'p_archer').shield, 0);
    assert.equal(at(battle, 2, 'p_archer').shield, 60);
    assert.equal(at(battle, 1, 'p_mage').reflectiveShield, 0);
    assert.equal(at(battle, 2, 'p_mage').shieldTicks, 99);
    assert.equal(telemetry(battle, 'p_k1').shieldGrantedAllies, 60);
    assert.equal(telemetry(battle, 'p_k2').shieldGrantedAllies, 60);
  }
});

test('an ally bubble grants only the increment and preserves the recipient’s reflection expiry', () => {
  const battle = stage([unit('caster', 'knight', 3, 0), unit('recipient', 'knight', 1, 5)],
    [unit('enemy', 'archer', 1, 8)], {
      caster: { ...charged, maxHp: 300, initialActionCooldownTicks: 20 },
      recipient: { ...charged, hp: 60, maxHp: 200 },
    }, 125);
  assert.equal(at(battle, 19, 'recipient').shield, 40);
  assert.equal(at(battle, 20, 'recipient').shield, 60);
  assert.equal(at(battle, 20, 'recipient').reflectiveShield, 40);
  assert.equal(at(battle, 20, 'recipient').reflectiveShieldOwnerId, 'recipient');
  assert.equal(at(battle, 20, 'recipient').reflectiveShieldTicks, 81);
  assert.equal(telemetry(battle, 'caster').shieldGrantedAllies, 20);
  assert.equal(at(battle, 100, 'recipient').reflectiveShield, 40);
  assert.equal(at(battle, 101, 'recipient').reflectiveShield, 0);
  assert.equal(at(battle, 101, 'recipient').shield, 20);
  assert.equal(at(battle, 120, 'recipient').shield, 0);
});

test('reflection and ordinary shield absorption are attributed to their respective casters', () => {
  const battle = stage([unit('caster', 'knight', 3, 0), unit('recipient', 'knight', 1, 5)],
    [unit('enemy', 'archer', 1, 8)], {
      caster: { ...charged, maxHp: 300, initialActionCooldownTicks: 20 },
      recipient: { ...charged, hp: 60, maxHp: 200, def: 0 },
      enemy: { allowBasicAttack: true, initialActionCooldownTicks: 21, atk: 35 },
    }, 45);
  assert.equal(telemetry(battle, 'caster').shieldGrantedAllies, 20);
  assert.equal(telemetry(battle, 'caster').shieldAbsorbedForAllies, 20);
  assert.ok(telemetry(battle, 'recipient').eligibleShieldAbsorbed! > 0);
  assert.equal(telemetry(battle, 'caster').retaliationProjectilesLaunched ?? 0, 0);
  assert.ok(telemetry(battle, 'recipient').reflectedHpDamageDealt! > 0);
});

test('a Knight can shield itself alone, and guarding and casts stop in Sudden Death', () => {
  const selfOnly = stage([unit('caster', 'knight', 3, 0)], [unit('hidden', 'assassin', 1, 9)], { caster: charged }, 10);
  assert.ok(castOf(selfOnly, 'caster'));
  assert.equal(castOf(selfOnly, 'caster')!.targetId, undefined);
  assert.equal(telemetry(selfOnly, 'caster').shieldGrantedAllies, 0);
  const battle = stage([unit('caster', 'knight', 3, 0), unit('mage', 'mage', 3, 5)],
    [unit('enemy', 'knight', 3, 9)], { caster: { ...charged, allowMove: true, initialActionCooldownTicks: 601 } });
  const sd = battle.snapshots!.filter((snapshot) => snapshot.isSuddenDeath);
  assert.ok(sd.length > 0);
  const knight = at(battle, 600, 'caster');
  for (const snapshot of sd) {
    const current = at(battle, snapshot.tick, 'caster');
    assert.equal(hexDistance(current, knight), 0);
    assert.equal(current.energy, 5);
  }
  assert.equal(castOf(battle, 'caster'), undefined);
});

test('a full-strength bubble leaves a fully charged Knight without a useful self-shield cast', () => {
  const battle = stage([unit('giver', 'knight', 3, 2), unit('receiver', 'knight', 1, 4)],
    [unit('hidden', 'assassin', 3, 9)], {
      giver: { ...charged, maxHp: 300 },
      receiver: { ...charged, hp: 100, initialActionCooldownTicks: 2 },
    }, 45);
  assert.equal(castOf(battle, 'giver')!.targetId, 'receiver');
  assert.equal(at(battle, 2, 'receiver').shield, 60);
  assert.equal(at(battle, 45, 'receiver').energy, 5);
  assert.equal(castOf(battle, 'receiver'), undefined);
});
