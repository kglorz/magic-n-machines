import { getDefaultPSOProfile, RULES_12_CHANGES, withGameplayChanges } from '../../src/game/engine/classes';
import { findAdvanceHex } from '../../src/game/engine/combat/pathfinding';
import { isUnitInvisible } from '../../src/game/engine/combat/state';
import { LEGACY_CONTROLLERS } from '../../src/game/engine/combat/controllerPolicy';
import { hexDistance, offsetToAxial } from '../../src/game/engine/hex';
import { runBattleSimulation, type TrainingDemoUnitOverride } from '../../src/game/engine/simulator';
import type { PlacedUnit, Tier, UnitClassId } from '../../src/game/engine/types';

const unit = (id: string, classId: UnitClassId, col: number, row = 3, tier: Tier = 1): PlacedUnit =>
  ({ id, classId, tier, ...offsetToAxial(col, row) });
const stationary = { allowMove: false, allowSuper: false, maxHp: 500, atk: 8 };
const fixtures: Record<string, { player: PlacedUnit[]; ai: PlacedUnit[]; overrides: Record<string, TrainingDemoUnitOverride> }> = {
  frontal: {
    player: [unit('knight', 'knight', 3), unit('archer', 'archer', 2), unit('mage', 'mage', 2, 4)],
    ai: [unit('front', 'knight', 7)],
    overrides: { front: stationary },
  },
  assassin: {
    player: [unit('knight', 'knight', 4), unit('archer', 'archer', 2)],
    ai: [unit('diver', 'assassin', 2, 4), unit('front', 'barbarian', 8)],
    overrides: { archer: { allowMove: false }, diver: { ...stationary, maxHp: 80, initialActionCooldownTicks: 1 }, front: stationary },
  },
  taunt: {
    player: [unit('knight', 'knight', 3), unit('mage', 'mage', 1, 0)],
    ai: [unit('shooter', 'archer', 4, 2), unit('diver', 'barbarian', 2, 0)],
    overrides: { knight: { incomingAttackCount: 4 }, mage: { allowMove: false },
      shooter: { ...stationary, initialActionCooldownTicks: 6 }, diver: stationary },
  },
  'barbarian-pressure': {
    player: [unit('knight', 'knight', 3), unit('archer', 'archer', 2), unit('mage', 'mage', 2, 4)],
    ai: [unit('first', 'barbarian', 7), unit('second', 'barbarian', 7, 4)],
    overrides: {},
  },
  'two-knights': {
    player: [unit('knight', 'knight', 3), unit('second', 'knight', 3, 4), unit('archer', 'archer', 2)],
    ai: [unit('diver', 'barbarian', 1), unit('front', 'barbarian', 7)],
    overrides: { archer: { allowMove: false }, diver: stationary, front: stationary },
  },
  'no-ranged-ally': {
    player: [unit('knight', 'knight', 3)], ai: [unit('front', 'knight', 7)], overrides: { front: stationary },
  },
  bubble: {
    player: [unit('knight', 'knight', 3, 3, 3), unit('archer', 'archer', 2), unit('mage', 'mage', 1, 5)],
    ai: [unit('front', 'archer', 7)],
    overrides: { knight: { energy: 5, initialActionCooldownTicks: 1 }, mage: { hp: 60 }, front: stationary },
  },
};

function runFixture(fixture: typeof fixtures[string], seed: number, extreme: boolean, playerFaction: 'magic' | 'machine') {
  const playerWeights = getDefaultPSOProfile();
  if (extreme) Object.assign(playerWeights.knight, { w_allyProtection: 1, w_engagement: 0 });
  const result = runBattleSimulation({
    controllers: LEGACY_CONTROLLERS,
    playerFormation: fixture.player, aiFormation: fixture.ai, seed, playerFaction, playerWeights,
    isOverclock: false, recordSnapshots: true, recordLogs: true,
    trainingDemo: { maxTicks: 160, unitOverrides: fixture.overrides },
  });
  const snapshots = result.snapshots!;
  const knights = fixture.player.filter((unit) => unit.classId === 'knight');
  const ranged = result.telemetry!.units.filter((unit) => unit.team === 'player' &&
    (unit.classId === 'archer' || unit.classId === 'mage'));
  const rangedIds = new Set(ranged.map((unit) => unit.id));
  let availableIdleMs = 0;
  let rangedHitWhileKnightIdle = 0;
  const firstBasicMs = new Map<string, number>();
  const firstIncomingMs = new Map<string, number>();
  let diverTauntedMs: number | null = null;
  let diverDeathMs: number | null = null;
  let advanceAfterDiverMs: number | null = null;
  for (let i = 1; i < snapshots.length; i++) {
    const previous = snapshots[i - 1];
    const current = snapshots[i];
    const visible = previous.units.filter((unit) => unit.alive && unit.team === 'ai' && !isUnitInvisible(unit));
    const diver = current.units.find((unit) => unit.id === 'diver');
    if (diver?.tauntTicks && knights.some((knight) => knight.id === diver.tauntSourceId)) {
      diverTauntedMs ??= current.elapsedMs;
    }
    if (diver && !diver.alive) diverDeathMs ??= current.elapsedMs;
    const front = visible.find((unit) => unit.id === 'front');
    for (const knight of knights) {
      const start = previous.units.find((unit) => unit.id === knight.id)!;
      const end = current.units.find((unit) => unit.id === knight.id)!;
      if (end.attackCount > start.attackCount && !firstBasicMs.has(knight.id)) firstBasicMs.set(knight.id, current.elapsedMs);
      if (end.incomingAttackCount > start.incomingAttackCount && !firstIncomingMs.has(knight.id)) firstIncomingMs.set(knight.id, current.elapsedMs);
      if (front && diverDeathMs !== null && current.elapsedMs > diverDeathMs && start.alive && end.alive &&
        end.targetId === front.id && hexDistance(end, front) < hexDistance(start, front)) {
        advanceAfterDiverMs ??= current.elapsedMs - diverDeathMs;
      }
      if (!start.alive || !end.alive || current.isSuddenDeath || start.freezeTicks || start.stunTicks ||
        end.freezeTicks || end.stunTicks || start.activeCast || end.activeCast) continue;
      const inMelee = visible.some((enemy) => hexDistance(start, enemy) <= start.range);
      const readyHit = start.actionCooldownTicks <= 1 && inMelee;
      const readyMove = !inMelee && start.moveCooldownTicks <= 1 && visible.some((enemy) =>
        hexDistance(start, enemy) > start.range && findAdvanceHex(previous.units, start, enemy, hexDistance(start, enemy)));
      if ((readyHit || readyMove) && hexDistance(start, end) === 0 && start.attackCount === end.attackCount) {
        availableIdleMs += current.elapsedMs - previous.elapsedMs;
        if (current.units.some((unit) => rangedIds.has(unit.id) &&
          unit.damageTaken > previous.units.find((prior) => prior.id === unit.id)!.damageTaken)) {
          rangedHitWhileKnightIdle++;
        }
      }
    }
  }
  const stats = result.telemetry!.units.filter((unit) => knights.some((knight) => knight.id === unit.id));
  const firstAttackOnDiver = result.logs.find((log) => (log.type === 'attack' || log.type === 'crit') &&
    log.targetId === 'diver' && knights.some((knight) => knight.id === log.sourceId));
  return {
    rulesVersion: result.rulesVersion, seed, playerFaction, extreme,
    firstBasicMs: knights.map((knight) => firstBasicMs.get(knight.id) ?? null),
    firstIncomingMs: knights.map((knight) => firstIncomingMs.get(knight.id) ?? null),
    knightAttacks: stats.reduce((total, unit) => total + unit.basicAttacks, 0),
    shieldGranted: stats.reduce((total, unit) => total + unit.shieldGrantedAllies, 0),
    diverTauntedMs, diverDeathMs, advanceAfterDiverMs, availableIdleMs, rangedHitWhileKnightIdle,
    firstAttackOnDiverMs: firstAttackOnDiver ? snapshots[firstAttackOnDiver.tick].elapsedMs : null,
    rangedDamage: ranged.reduce((total, unit) => total + unit.actualDamageDealt, 0),
    rangedSurvivors: ranged.filter((unit) => unit.survived).length,
  };
}

const run = () => Object.fromEntries(Object.entries(fixtures).map(([name, fixture]) => [
  name, [9, 41, 97, 131].flatMap((seed) => [false, true].map((extreme) =>
    runFixture(fixture, seed, extreme, seed % 3 === 1 ? 'machine' : 'magic'))),
]));
console.log(JSON.stringify(process.argv.includes('--rules-12') ? withGameplayChanges(RULES_12_CHANGES, run) : run(), null, 2));
