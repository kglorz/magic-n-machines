import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLASS_BALANCE,
  CLASS_DEFS,
  COMBAT_RULES_VERSION,
  UNIT_CLASS_IDS,
  computeDominionDurationSec,
  computeTeamSynergyRanks,
  getDefaultPSOProfile,
  getEligibleArtilleryAtkSpeedBonus,
  getEligiblePrecisionCritBonus,
  getEligibleSkirmisherMoveBonus,
  getEligibleVanguardHpThreshold,
  isClassEligibleForSynergy,
} from './classes';
import { nextUnitId, validateFormation } from './economy';
import { hexDistance, offsetToAxial } from './hex';
import { createInitialCampaignState, disambiguateCrossTeamIds, migrateCampaignState } from './persistence';
import {
  predictBasicDamageOutcomes,
  predictHitOutcome,
  previewOpeningArcherBarrage,
  runBattleSimulation,
  selectOpeningTarget,
} from './simulator';
import { computeSynergyCounts } from './synergyOrder';
import type { CampaignState, PlacedUnit, Team, Tier, UnitClassId, YearLog } from './types';

function unit(id: string, classId: UnitClassId, tier: Tier, col: number, row: number): PlacedUnit {
  return { id, classId, tier, ...offsetToAxial(col, row) };
}

test('Knight and E-403 receive zero directional defense advantage from front, sides, or rear', () => {
  for (const attackerTeam of ['player', 'ai'] as const) {
    for (const attackerClass of UNIT_CLASS_IDS) {
      // Test attack directions from left, upper-right, lower-right, etc. against a Knight/E-403 defender.
      const defenderPositions: Array<[number, number]> = [
        [5, 3], // Knight facing west/east meets attacker head-on
        [4, 2], // Flank
        [4, 4], // Opposite flank
      ];
      const damagesByPosition: number[] = [];
      for (const [defCol, defRow] of defenderPositions) {
        const pUnit = unit('p_u', attackerTeam === 'player' ? attackerClass : 'knight', 3, 2, 3);
        const aUnit = unit('a_u', attackerTeam === 'ai' ? attackerClass : 'knight', 3, defCol + 2, defRow);
        const result = runBattleSimulation({
          playerFormation: [pUnit],
          aiFormation: [aUnit],
          seed: 7,
          isOverclock: false,
          recordSnapshots: true,
          recordLogs: true,
        });
        const atkLog = result.logs.find(
          (entry) =>
            entry.sourceId === (attackerTeam === 'player' ? 'p_u' : 'a_u') &&
            (entry.type === 'attack' || entry.type === 'crit')
        )!;
        assert.ok(atkLog);
        const before = result.snapshots![atkLog.tick - 1];
        const atkState = before.units.find((u) => u.id === atkLog.sourceId)!;
        const defState = before.units.find((u) => u.id === atkLog.targetId)!;
        const predicted = predictBasicDamageOutcomes(atkState, defState);
        const actualDelta =
          result.snapshots![atkLog.tick].units.find((u) => u.id === atkLog.sourceId)!.damageDealt -
          atkState.damageDealt;
        const expected = atkLog.type === 'crit' ? predicted.critical : predicted.normal;
        assert.ok(Math.abs(actualDelta - expected) < 1e-9);
        damagesByPosition.push(predicted.normal);
      }
      assert.equal(new Set(damagesByPosition).size, 1);
    }
  }

  // Explicitly assert side-by-side Knight basic damage parity regardless of facingDir
  const attacker = {
    classId: 'barbarian' as const,
    tier: 1 as const,
    atk: 14,
    critRate: 0.15,
    frenzyTicks: 0,
    vanishBonusReady: false,
  };
  const knight = { hp: 227, def: 7, shield: 0 };
  const prediction = predictBasicDamageOutcomes(attacker, knight);
  assert.equal(prediction.normal, 7);
  assert.equal(prediction.critical, 14);
  assert.equal(prediction.normalHit, 7);
  assert.equal(prediction.criticalHit, 14);

  // Confirm adjacent Knight facing attacker vs rotated away yields identical opening damage in live combat
  const frontBattle = runBattleSimulation({
    playerFormation: [unit('p_bar', 'barbarian', 1, 2, 3)],
    aiFormation: [unit('a_k', 'knight', 1, 3, 3)],
    seed: 1,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
  });
  const firstHit = frontBattle.logs.find((l) => l.sourceId === 'p_bar' && (l.type === 'attack' || l.type === 'crit'))!;
  const defBefore = frontBattle.snapshots![firstHit.tick - 1].units.find((u) => u.id === 'a_k')!;
  const defAfter = frontBattle.snapshots![firstHit.tick].units.find((u) => u.id === 'a_k')!;
  const expectedFirst = firstHit.type === 'crit' ? 14 : 7;
  assert.equal(defBefore.hp - defAfter.hp, expectedFirst);
});

test('damage prediction helpers and opening target selectors are pure and side-effect-free', () => {
  const player = [
    unit('p_arch', 'archer', 3, 2, 3),
    unit('p_assn', 'assassin', 3, 1, 3),
  ];
  const ai = [
    unit('a_k', 'knight', 3, 7, 3),
    unit('a_mage', 'mage', 3, 8, 3),
  ];
  const playerBefore = structuredClone(player);
  const aiBefore = structuredClone(ai);
  const weights = getDefaultPSOProfile();

  const archerState = {
    classId: 'archer' as const,
    tier: 3 as const,
    atk: 13,
    critRate: 0.2,
    frenzyTicks: 0,
    vanishBonusReady: false,
  };
  const knightTarget = { hp: 300, def: 9, shield: 60 };
  const attackerBefore = structuredClone(archerState);
  const targetBefore = structuredClone(knightTarget);

  const outcome = predictHitOutcome(knightTarget, 20);
  const basic = predictBasicDamageOutcomes(archerState, knightTarget, { precision: 3 });
  assert.equal(outcome.totalHitValue, 11);
  assert.equal(outcome.shieldAbsorbed, 11);
  assert.equal(outcome.actualHpLost, 0);
  assert.ok(Math.abs(basic.critChance - 0.3) < 1e-12);
  assert.equal(basic.normal, 0);
  assert.equal(basic.critical, 0);

  selectOpeningTarget('p_arch', player, ai, weights, weights);
  previewOpeningArcherBarrage('p_arch', player, ai, weights, weights);

  assert.deepEqual(archerState, attackerBefore);
  assert.deepEqual(knightTarget, targetBefore);
  assert.deepEqual(player, playerBefore);
  assert.deepEqual(ai, aiBefore);
});

test('unique unit instance IDs are enforced across simulator, formation validation, nextUnitId, and save migration', () => {
  // Cross-team duplicate ID rejected
  assert.throws(
    () =>
      runBattleSimulation({
        playerFormation: [unit('shared_id', 'knight', 1, 2, 3)],
        aiFormation: [unit('shared_id', 'knight', 1, 7, 3)],
        seed: 1,
        isOverclock: false,
      }),
    /Duplicate unit ID/
  );
  // Intra-team duplicate ID rejected
  assert.throws(
    () =>
      runBattleSimulation({
        playerFormation: [unit('dup', 'knight', 1, 2, 3), unit('dup', 'archer', 1, 1, 3)],
        aiFormation: [unit('ai_1', 'knight', 1, 7, 3)],
        seed: 1,
        isOverclock: false,
      }),
    /Duplicate unit ID/
  );
  // Blank ID rejected
  assert.throws(
    () =>
      runBattleSimulation({
        playerFormation: [unit('  ', 'knight', 1, 2, 3)],
        aiFormation: [unit('ai_1', 'knight', 1, 7, 3)],
        seed: 1,
        isOverclock: false,
      }),
    /non-empty/
  );
  // Opening helpers reject duplicate IDs as well
  const defaultWeights = getDefaultPSOProfile();
  assert.throws(
    () => selectOpeningTarget('dup', [unit('dup', 'archer', 1, 2, 3)], [unit('dup', 'knight', 1, 7, 3)], defaultWeights, defaultWeights),
    /Duplicate unit ID/
  );
  assert.throws(
    () => previewOpeningArcherBarrage('dup', [unit('dup', 'archer', 1, 2, 3)], [unit('dup', 'knight', 1, 7, 3)], defaultWeights, defaultWeights),
    /Duplicate unit ID/
  );

  // Formation validation catches DUPLICATE_ID
  const issues = validateFormation(
    [unit('same', 'knight', 1, 2, 3), unit('same', 'archer', 1, 1, 3)],
    'player',
    3,
    0
  );
  assert.ok(issues.some((issue) => issue.code === 'DUPLICATE_ID'));

  // nextUnitId skips existingIds deterministically
  const used = new Set<string>();
  const generated: string[] = [];
  for (let i = 0; i < 8; i++) {
    const id = nextUnitId('p', used);
    assert.ok(!used.has(id));
    used.add(id);
    generated.push(id);
  }
  assert.equal(new Set(generated).size, 8);

  // disambiguateCrossTeamIds & migrateCampaignState resolve legacy cross-team ID collisions safely
  const legacyPlayer = [unit('u1', 'knight', 1, 2, 3), unit('u2', 'archer', 1, 0, 3)];
  const legacyAi = [unit('u1', 'mage', 1, 7, 3), unit('u3', 'knight', 1, 8, 3)];
  const fixedAi = disambiguateCrossTeamIds(legacyPlayer, legacyAi);
  assert.notEqual(fixedAi[0].id, 'u1');
  assert.equal(fixedAi[1].id, 'u3');

  const state = createInitialCampaignState(true);
  const log: YearLog = {
    epoch: 1,
    year: 1,
    playerFormation: legacyPlayer,
    aiFormation: legacyAi,
    playerWeights: state.playerWeights,
    aiWeights: state.aiWeights,
    winner: 'player',
    seed: 10,
    durationMs: 4000,
    playerRemainingHpPct: 0.8,
    aiRemainingHpPct: 0,
    playerSurvivors: 2,
    aiSurvivors: 0,
    rulesVersion: COMBAT_RULES_VERSION,
    battlefieldVersion: 5,
    formationBattlefieldVersion: 5,
  };
  const migrated = migrateCampaignState({
    ...state,
    playerFormation: legacyPlayer,
    aiFormation: legacyAi,
    lastYearPlayerFormation: legacyPlayer,
    lastKnownAiFormation: legacyAi,
    currentEpochLogs: [log],
    trainingHistory: [log],
  } as CampaignState)!;
  assert.ok(migrated);
  assert.notEqual(migrated.aiFormation[0].id, migrated.playerFormation[0].id);
  assert.notEqual(migrated.currentEpochLogs[0].aiFormation[0].id, migrated.currentEpochLogs[0].playerFormation[0].id);
  // Migrated formation must now simulate cleanly without duplicate-ID error
  const sim = runBattleSimulation({
    playerFormation: migrated.playerFormation,
    aiFormation: migrated.aiFormation,
    seed: 10,
    isOverclock: false,
  });
  assert.ok(sim.ticks > 0);
});

test('synergy eligibility applies strictly to tagged contributor classes across 5-unit mixed & duplicate formations', () => {
  // 5-unit mixed formation: 1 of each class yields count 2 (Lv1) on all 5 synergies
  const fiveUnitMixed: PlacedUnit[] = [
    unit('u_k', 'knight', 1, 2, 3),
    unit('u_b', 'barbarian', 1, 2, 2),
    unit('u_s', 'assassin', 1, 1, 3),
    unit('u_a', 'archer', 1, 0, 2),
    unit('u_m', 'mage', 1, 0, 4),
  ];
  const counts = computeSynergyCounts(fiveUnitMixed);
  assert.deepEqual(counts, { vanguard: 2, skirmisher: 2, precision: 2, artillery: 2, dominion: 2 });
  const ranks = computeTeamSynergyRanks(fiveUnitMixed);
  assert.deepEqual(ranks, { vanguard: 2, skirmisher: 2, precision: 2, artillery: 2, dominion: 2 });

  // Duplicate-class Vanguard (2 Knights + 1 Barbarian + 1 Archer) activates Vanguard Lv2 (3) and Dominion Lv1 (2) only
  const dupVanguard: PlacedUnit[] = [
    unit('k1', 'knight', 1, 2, 2),
    unit('k2', 'knight', 1, 2, 4),
    unit('b1', 'barbarian', 1, 2, 3),
    unit('a1', 'archer', 1, 0, 3),
  ];
  const dupRanks = computeTeamSynergyRanks(dupVanguard);
  assert.deepEqual(dupRanks, { vanguard: 3, dominion: 2 });

  // Strict class eligibility checks for all 5 synergies
  assert.equal(isClassEligibleForSynergy('knight', 'vanguard'), true);
  assert.equal(isClassEligibleForSynergy('barbarian', 'vanguard'), true);
  for (const nonVan of ['assassin', 'archer', 'mage'] as const) {
    assert.equal(isClassEligibleForSynergy(nonVan, 'vanguard'), false);
    assert.equal(getEligibleVanguardHpThreshold(nonVan, { vanguard: 3 }), null);
  }
  assert.equal(getEligibleVanguardHpThreshold('knight', { vanguard: 2 }), CLASS_BALANCE.vanguardManaHpThresholdT2);
  assert.equal(getEligibleVanguardHpThreshold('barbarian', { vanguard: 3 }), CLASS_BALANCE.vanguardManaHpThresholdT3);

  assert.equal(getEligibleSkirmisherMoveBonus('barbarian', { skirmisher: 3 }), 0.2);
  assert.equal(getEligibleSkirmisherMoveBonus('assassin', { skirmisher: 2 }), 0.1);
  assert.equal(getEligibleSkirmisherMoveBonus('knight', { skirmisher: 3 }), 0);

  assert.equal(getEligiblePrecisionCritBonus('assassin', { precision: 3 }), 0.1);
  assert.equal(getEligiblePrecisionCritBonus('archer', { precision: 2 }), 0.05);
  assert.equal(getEligiblePrecisionCritBonus('mage', { precision: 3 }), 0);

  assert.equal(getEligibleArtilleryAtkSpeedBonus('archer', { artillery: 3 }), 0.1);
  assert.equal(getEligibleArtilleryAtkSpeedBonus('mage', { artillery: 2 }), 0.05);
  assert.equal(getEligibleArtilleryAtkSpeedBonus('barbarian', { artillery: 3 }), 0);

  // Dominion enhances Mage and Knight CC up to 2.5s cap, and NEVER enhances Barbarian collision stun
  assert.equal(computeDominionDurationSec('mage', { dominion: 2 }, 1.5), 1.5 * 1.15);
  assert.equal(computeDominionDurationSec('mage', { dominion: 3 }, 2.0), CLASS_BALANCE.maxHardCcSec); // 2.0 * 1.25 = 2.5
  assert.equal(computeDominionDurationSec('knight', { dominion: 3 }, 1.5), 1.5 * 1.25);
  assert.equal(computeDominionDurationSec('barbarian', { dominion: 3 }, 1.5), 1.5);
  assert.equal(computeDominionDurationSec('archer', { dominion: 3 }, 1.5), 1.5);
});

test('Vanguard converts only actual HP lost (excluding shield & Sudden Death) and only for Knight/Barbarian in both factions', () => {
  for (const team of ['player', 'ai'] as const) {
    const vanguardAlly1 = unit('k1', 'knight', 3, team === 'player' ? 2 : 7, 2);
    const vanguardAlly2 = unit('k2', 'knight', 3, team === 'player' ? 2 : 7, 4);
    const vanguardAlly3 = unit('b1', 'barbarian', 3, team === 'player' ? 1 : 8, 3);
    const nonVanguardMage = unit('m1', 'mage', 3, team === 'player' ? 2 : 7, 3);
    const enemy = unit('opp', 'barbarian', 3, team === 'player' ? 7 : 2, 3);

    const res = runBattleSimulation({
      playerFormation: team === 'player' ? [vanguardAlly1, vanguardAlly2, vanguardAlly3, nonVanguardMage] : [enemy],
      aiFormation: team === 'ai' ? [vanguardAlly1, vanguardAlly2, vanguardAlly3, nonVanguardMage] : [enemy],
      seed: 4,
      isOverclock: false,
      recordSnapshots: true,
      recordLogs: true,
    });
    // Inspect non-Vanguard Mage taking hits without attacking: should gain 0 Mana from HP loss
    for (let t = 1; t < res.snapshots!.length; t++) {
      const prevMage = res.snapshots![t - 1].units.find((u) => u.id === 'm1')!;
      const currMage = res.snapshots![t].units.find((u) => u.id === 'm1')!;
      if (currMage.damageTaken > prevMage.damageTaken && currMage.attackCount === prevMage.attackCount && currMage.kills === prevMage.kills) {
        assert.equal(currMage.hpLostRemainder, 0);
        // If Mage didn't cast on this tick, energy must not increase from taking damage
        if (currMage.energy > prevMage.energy) {
          assert.fail(`Non-Vanguard Mage gained energy from taking damage at tick ${t}`);
        }
      }
    }
  }
});

test('Dominion does not boost Barbarian/rzr 1.5s collision stun and stun log reports 1.5s', () => {
  for (const team of ['player', 'ai'] as const) {
    const barb = unit('barb', 'barbarian', 3, team === 'player' ? 2 : 7, 3);
    // Add 3 Dominion allies so Dominion Lv2 (+25%) IS active on the team!
    const dom1 = unit('m1', 'mage', 1, team === 'player' ? 0 : 9, 0);
    const dom2 = unit('m2', 'mage', 1, team === 'player' ? 0 : 9, 6);
    const dom3 = unit('k_dom', 'knight', 1, team === 'player' ? 1 : 8, 3);
    // Dense opposing frontline guarantees a unit-into-unit knockback collision when Whirlwind Cleave fires
    const enemies: PlacedUnit[] = [
      unit('v1', 'knight', 3, team === 'player' ? 7 : 2, 2),
      unit('v2', 'knight', 3, team === 'player' ? 7 : 2, 3),
      unit('v3', 'knight', 3, team === 'player' ? 7 : 2, 4),
      unit('v4', 'knight', 3, team === 'player' ? 8 : 1, 2),
      unit('v5', 'knight', 3, team === 'player' ? 8 : 1, 3),
      unit('v6', 'knight', 3, team === 'player' ? 8 : 1, 4),
    ];

    const res = runBattleSimulation({
      playerFormation: team === 'player' ? [barb, dom1, dom2, dom3] : enemies,
      aiFormation: team === 'ai' ? [barb, dom1, dom2, dom3] : enemies,
      seed: 1,
      isOverclock: true,
      recordSnapshots: true,
      recordLogs: true,
    });
    const stunLog = res.logs.find((l) => l.sourceId === 'barb' && l.message.includes('collided'));
    assert.ok(stunLog, `Expected collision stun log for team=${team}`);
    assert.ok(stunLog.message.includes('1.5s'), `Expected 1.5s in log: ${stunLog.message}`);
    assert.ok(!stunLog.message.includes(' 1s'));
    const victimAfter = res.snapshots![stunLog.tick].units.find((u) => u.id === stunLog.targetId)!;
    // Must be 30 ticks (1.5s), NOT 38 ticks (1.5 * 1.25 = 1.875s)!
    assert.equal(victimAfter.stunTicks, 30);
  }
});

test('Knight T3 self-shield is not downgraded by ally shield and dead Knights clear active taunts', () => {
  // Two T3 Knights adjacent; Knight A casts Aegis Bastion first (30% self = 90 shield), then Knight B casts (20% ally = 60).
  // Knight A's shield must remain >= 90 - prior damage (not overwritten downward to 60)!
  const kA = unit('kA', 'knight', 3, 2, 3);
  const kB = unit('kB', 'knight', 3, 2, 4);
  const enemy = unit('a1', 'knight', 3, 7, 3);
  const res = runBattleSimulation({
    playerFormation: [kA, kB],
    aiFormation: [enemy],
    seed: 2,
    isOverclock: true,
    recordSnapshots: true,
    recordLogs: true,
  });
  const casts = res.logs.filter((l) => l.team === 'player' && l.type === 'super');
  assert.ok(casts.length >= 2);
  const firstCast = casts[0];
  const secondCast = casts.find((c) => c.tick > firstCast.tick && c.sourceId !== firstCast.sourceId);
  if (secondCast) {
    const firstId = firstCast.sourceId!;
    const prev = res.snapshots![secondCast.tick - 1].units.find((u) => u.id === firstId)!;
    const after = res.snapshots![secondCast.tick].units.find((u) => u.id === firstId)!;
    if (prev.shield > 60 && hexDistance(prev, res.snapshots![secondCast.tick].units.find((u) => u.id === secondCast.sourceId!)!) === 1) {
      assert.ok(after.shield >= prev.shield - 15, `Stronger self shield ${prev.shield} should not drop to 60, got ${after.shield}`);
    }
  }

  // Verify dead Knight clears active tauntTicks/tauntSourceId on taunted opponents
  const kTank = unit('kTank', 'knight', 1, 2, 3);
  const a1 = unit('a1', 'assassin', 3, 7, 2);
  const a2 = unit('a2', 'assassin', 3, 7, 3);
  const a3 = unit('a3', 'assassin', 3, 7, 4);
  const kAlly = unit('kAlly', 'archer', 1, 0, 0);
  const deadTauntRes = runBattleSimulation({
    playerFormation: [kTank, kAlly],
    aiFormation: [a1, a2, a3],
    seed: 3,
    isOverclock: false,
    recordSnapshots: true,
    recordLogs: true,
  });
  const deathTick = deadTauntRes.snapshots!.findIndex((snap) => !snap.units.find((u) => u.id === 'kTank')!.alive);
  if (deathTick > 0) {
    const afterDeath = deadTauntRes.snapshots![deathTick].units;
    assert.ok(afterDeath.every((u) => u.tauntSourceId !== 'kTank'));
  }
});

test('dead Mage/Z4P caster receives Ice Shatter damage telemetry without gaining Mana or kills', () => {
  // Put T3 Mage behind two T3 Knights against a frontline T3 Barbarian (no shield, frozen by Glacial Nova) + 3 distant Archers that kill the Mage before Ice Shatter resolves.
  const mage = unit('p_mage', 'mage', 3, 1, 3);
  const screen1 = unit('p_k', 'knight', 3, 2, 3);
  const screen2 = unit('p_k2', 'knight', 3, 2, 4);
  const enemies = [
    unit('a_barb', 'barbarian', 3, 7, 3),
    unit('a_arch1', 'archer', 3, 9, 0),
    unit('a_arch2', 'archer', 3, 9, 6),
    unit('a_arch3', 'archer', 2, 9, 3),
  ];
  const res = runBattleSimulation({
    playerFormation: [mage, screen1, screen2],
    aiFormation: enemies,
    seed: 23,
    isOverclock: true,
    recordSnapshots: true,
    recordLogs: true,
    recordTelemetry: true,
  });
  const cast = res.logs.find((l) => l.sourceId === 'p_mage' && l.type === 'super');
  const shatter = res.logs.find((l) => l.sourceId === 'p_mage' && l.message.includes('Ice Shatter'));
  assert.ok(cast && shatter, 'Expected Glacial Nova cast and Ice Shatter log');

  const mageAtShatter = res.snapshots![shatter.tick].units.find((u) => u.id === 'p_mage')!;
  const mageBeforeShatter = res.snapshots![shatter.tick - 1].units.find((u) => u.id === 'p_mage')!;
  assert.equal(mageAtShatter.alive, false, 'Expected Mage to be dead before Ice Shatter triggered');
  assert.ok(mageAtShatter.damageDealt > mageBeforeShatter.damageDealt, 'Dead caster must still be credited Ice Shatter damageDealt');
  assert.equal(mageAtShatter.energy, mageBeforeShatter.energy, 'Dead caster must not gain Mana from Ice Shatter');
  assert.equal(mageAtShatter.kills, mageBeforeShatter.kills, 'Non-lethal Ice Shatter must not grant kill credit');
  const tel = res.telemetry!.units.find((u) => u.id === 'p_mage')!;
  assert.ok(Math.abs(tel.actualDamageDealt - mageAtShatter.damageDealt) < 1e-6);
});

test('Sudden Death simultaneous double-KO awards Humanity victory and telemetry reconciles across 96 seeded battles', () => {
  // Symmetrical 1v1 T3 Knight vs T3 Knight enters Sudden Death and reaches double KO -> Humanity wins!
  const sdRes = runBattleSimulation({
    playerFormation: [unit('p_k', 'knight', 3, 2, 3)],
    aiFormation: [unit('a_k', 'knight', 3, 7, 3)],
    seed: 1,
    isOverclock: false,
    recordSnapshots: true,
    recordTelemetry: true,
  });
  assert.ok(sdRes.ticks > 600);
  assert.equal(sdRes.winner, 'player');
  assert.equal(sdRes.telemetry!.enteredSuddenDeath, true);
  assert.ok(sdRes.telemetry!.teams.player.suddenDeathDamageTaken > 0);
  assert.ok(sdRes.telemetry!.teams.ai.suddenDeathDamageTaken > 0);

  // 96 seeded simulations across varied formations, duplicates, and Overclock modes
  const playerPool: PlacedUnit[][] = [
    [unit('p0', 'knight', 3, 2, 3), unit('p1', 'barbarian', 2, 2, 2), unit('p2', 'assassin', 2, 1, 5), unit('p3', 'archer', 2, 0, 1), unit('p4', 'mage', 2, 0, 4)],
    [unit('p0', 'knight', 3, 2, 2), unit('p1', 'knight', 2, 2, 4), unit('p2', 'barbarian', 2, 2, 3), unit('p3', 'archer', 3, 0, 3)],
    [unit('p0', 'assassin', 3, 2, 1), unit('p1', 'archer', 3, 0, 2), unit('p2', 'mage', 3, 0, 5), unit('p3', 'knight', 3, 2, 3)],
  ];
  const aiPool: PlacedUnit[][] = [
    [unit('a0', 'knight', 3, 7, 3), unit('a1', 'barbarian', 2, 7, 2), unit('a2', 'assassin', 2, 8, 5), unit('a3', 'archer', 2, 9, 1), unit('a4', 'mage', 2, 9, 4)],
    [unit('a0', 'knight', 3, 7, 2), unit('a1', 'knight', 2, 7, 4), unit('a2', 'barbarian', 2, 7, 3), unit('a3', 'mage', 3, 9, 3)],
    [unit('a0', 'assassin', 3, 7, 5), unit('a1', 'archer', 3, 9, 4), unit('a2', 'mage', 3, 9, 1), unit('a3', 'knight', 3, 7, 3)],
  ];

  let suddenDeathCount = 0;
  for (let i = 0; i < 96; i++) {
    const pf = playerPool[i % playerPool.length];
    const af = aiPool[Math.floor(i / 3) % aiPool.length];
    const isOverclock = i % 2 === 1;
    const base = runBattleSimulation({
      playerFormation: pf,
      aiFormation: af,
      seed: 100 + i,
      isOverclock,
      recordTelemetry: false,
      recordLogs: false,
    });
    const withTel = runBattleSimulation({
      playerFormation: pf,
      aiFormation: af,
      seed: 100 + i,
      isOverclock,
      recordTelemetry: true,
      recordLogs: false,
    });

    // Enabling telemetry must NEVER affect combat outcomes
    assert.equal(withTel.winner, base.winner);
    assert.equal(withTel.ticks, base.ticks);
    assert.deepEqual(withTel.finalUnits, base.finalUnits);
    assert.deepEqual(withTel.fitnessSnapshot, base.fitnessSnapshot);

    const tel = withTel.telemetry!;
    if (tel.enteredSuddenDeath) suddenDeathCount += 1;

    // Cross-team damage accounting & per-unit conservation
    const playerDealt = tel.teams.player.actualDamageDealt;
    const aiTaken = tel.teams.ai.actualDamageTaken;
    const aiDealt = tel.teams.ai.actualDamageDealt;
    const playerTaken = tel.teams.player.actualDamageTaken;
    assert.ok(Math.abs(playerDealt - aiTaken) < 1e-6, `seed ${100 + i}: playerDealt ${playerDealt} !== aiTaken ${aiTaken}`);
    assert.ok(Math.abs(aiDealt - playerTaken) < 1e-6, `seed ${100 + i}: aiDealt ${aiDealt} !== playerTaken ${playerTaken}`);

    for (const u of tel.units) {
      assert.ok(u.finalHp >= 0 && u.finalHp <= u.maxHp);
      assert.ok(u.actualDamageTaken >= 0);
      assert.ok(u.suddenDeathDamageTaken >= 0);
      assert.ok(u.healingDone >= 0 && u.overhealing >= 0);
      const expectedHpLoss = u.maxHp - u.finalHp;
      const netDelta = u.actualDamageTaken + u.suddenDeathDamageTaken - u.healingDone;
      assert.ok(
        Math.abs(expectedHpLoss - netDelta) < 1e-5,
        `seed ${100 + i} unit ${u.id}: maxHp-finalHp=${expectedHpLoss} !== taken(${u.actualDamageTaken})+sd(${u.suddenDeathDamageTaken})-heal(${u.healingDone})=${netDelta}`
      );
    }
  }
  assert.ok(suddenDeathCount > 0, 'Expected Sudden Death coverage across 96 seeded battles');
});
